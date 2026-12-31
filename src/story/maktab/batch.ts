import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const plain = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
  const s = g.index ? g.toNonIndexed() : g.clone();
  const out = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv']) {
    const from = s.getAttribute(a);
    if (from) out.setAttribute(a, from as THREE.BufferAttribute);
    else if (a === 'uv') out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(s.getAttribute('position').count * 2), 2));
  }
  return out.applyMatrix4(m);
};

/** Everything under `root` that never moves again becomes one mesh per material and place. The originals go. */
export function bakeStatic(root: THREE.Object3D, keyOf: (centre: THREE.Vector3) => string): { mesh: THREE.Mesh; key: string }[] {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { mat: THREE.Material; key: string; order: number; geos: THREE.BufferGeometry[] }>();
  const gone: THREE.Mesh[] = [];
  const c = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    m.geometry.computeBoundingBox();
    m.geometry.boundingBox!.getCenter(c).applyMatrix4(m.matrixWorld);
    const key = keyOf(c);
    const id = `${m.material.uuid}|${key}`;
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { mat: m.material, key, order: m.renderOrder, geos: [] }));
    g.geos.push(plain(m.geometry, m.matrixWorld));
    gone.push(m);
  });
  gone.forEach((m) => m.removeFromParent());
  const inv = root.matrixWorld.clone().invert();
  return [...groups.values()].map(({ mat, key, order, geos }) => {
    const mesh = new THREE.Mesh(mergeGeometries(geos)!.applyMatrix4(inv), mat);
    geos.forEach((g) => g.dispose());
    mesh.renderOrder = order;
    mesh.userData.baked = true;
    root.add(mesh);
    return { mesh, key };
  });
}

/** All door leaves of the school in a few instanced meshes; an opened door moves its own copy. */
export class DoorBatch {
  readonly group = new THREE.Group();
  readonly meshes: { mesh: THREE.InstancedMesh; wing: number; floor: number }[] = [];
  private items: { pivot: THREE.Object3D; src: { progress: number }; last: number; parts: { node: THREE.Object3D; mesh: THREE.InstancedMesh; i: number }[] }[] = [];

  constructor(doors: readonly { pivot: THREE.Group; progress: number; centerX: number; centerY: number }[]) {
    const sets = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; place: string; nodes: { node: THREE.Object3D; item: number }[] }>();
    for (const d of doors) {
      const item = this.items.length;
      this.items.push({ pivot: d.pivot, src: d, last: d.progress, parts: [] });
      d.pivot.removeFromParent();
      d.pivot.updateMatrixWorld(true);
      const place = `${Math.abs(d.centerX) > 34 ? Math.sign(d.centerX) : 0}|${Math.floor((d.centerY - 0.5) / 3.5)}`;
      d.pivot.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const id = `${m.geometry.uuid}|${(m.material as THREE.Material).uuid}|${place}`;
        let s = sets.get(id);
        if (!s) sets.set(id, (s = { geo: m.geometry, mat: m.material as THREE.Material, place, nodes: [] }));
        s.nodes.push({ node: m, item });
      });
    }
    for (const s of sets.values()) {
      const mesh = new THREE.InstancedMesh(s.geo, s.mat, s.nodes.length);
      s.nodes.forEach(({ node, item }, i) => {
        mesh.setMatrixAt(i, node.matrixWorld);
        this.items[item].parts.push({ node, mesh, i });
      });
      mesh.computeBoundingSphere();
      const [wing, floor] = s.place.split('|').map(Number);
      this.meshes.push({ mesh, wing, floor: floor + 1 });
      this.group.add(mesh);
    }
  }

  /** One door leaf out of the batch, as an object that turns about its own middle; `put` returns it. */
  take(x: number, y: number, z: number): { leaf: THREE.Group; put: () => void } | null {
    const box = new THREE.Box3();
    const c = new THREE.Vector3();
    const d = this.items.find((k) => {
      box.setFromObject(k.pivot).getCenter(c);
      return Math.abs(c.x - x) < 0.8 && Math.abs(c.z - z) < 0.3 && Math.abs(c.y - y - 1) < 0.8;
    });
    if (!d) return null;
    const leaf = new THREE.Group();
    leaf.position.set(c.x, y, c.z);
    for (const p of d.parts) {
      const one = new THREE.InstancedMesh(p.mesh.geometry, p.mesh.material, 1);
      one.setMatrixAt(0, p.node.matrixWorld.clone().premultiply(new THREE.Matrix4().makeTranslation(-c.x, -y, -c.z)));
      leaf.add(one);
      p.mesh.setMatrixAt(p.i, new THREE.Matrix4().makeScale(0, 0, 0));
      p.mesh.instanceMatrix.needsUpdate = true;
    }
    this.group.add(leaf);
    return {
      leaf,
      put: () => {
        leaf.removeFromParent();
        for (const p of d.parts) {
          p.mesh.setMatrixAt(p.i, p.node.matrixWorld);
          p.mesh.instanceMatrix.needsUpdate = true;
        }
      },
    };
  }

  update(): void {
    for (const d of this.items) {
      if (d.last === d.src.progress) continue;
      d.last = d.src.progress;
      d.pivot.updateMatrixWorld(true);
      for (const p of d.parts) {
        p.mesh.setMatrixAt(p.i, p.node.matrixWorld);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
