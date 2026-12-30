import * as THREE from 'three';
import type { QualityPreset } from '../../types/scene';
import type { Prop } from './meshBuffer';
import { lampLit, type LampUniforms } from './nightLight';

const REACH: Record<QualityPreset, { near: number; far: number; triangles: number }> = {
  low: { near: 11, far: 30, triangles: 34000 },
  medium: { near: 17, far: 48, triangles: 80000 },
  high: { near: 30, far: 80, triangles: 190000 },
};
const MAX = 420;

export interface Goods {
  mesh: THREE.BatchedMesh;
  update: (x: number, z: number, quality: QualityPreset, changed: boolean) => void;
  dispose: () => void;
}

/** Fruit, sacks and shop things as real models close to the player, all in one call. Further away the painted crates of the tiles are enough. */
export function createGoods(file: THREE.Object3D, uniforms: LampUniforms, props: () => Iterable<Prop[]>): Goods {
  file.updateMatrixWorld(true);
  const shapes = new Map<string, { id: number; triangles: number }>();
  const list: Array<{ name: string; geometry: THREE.BufferGeometry }> = [];
  let source: THREE.MeshStandardMaterial | null = null;
  file.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    source = m.material as THREE.MeshStandardMaterial;
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
      const a = m.geometry.getAttribute(name);
      const out = new Float32Array(a.count * size);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
      g.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    g.setIndex(m.geometry.index);
    g.applyMatrix4(m.matrixWorld);
    list.push({ name: m.name || (m.parent?.name ?? ''), geometry: g });
    m.geometry.dispose();
  });
  const vertices = list.reduce((s, l) => s + l.geometry.getAttribute('position').count, 0);
  const indices = list.reduce((s, l) => s + (l.geometry.index?.count ?? 0), 0);
  const map = source!.map;
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.7, envMapIntensity: 1.5 });
  lampLit(material, uniforms, 'kasbi-goods', 0.14);
  const mesh = new THREE.BatchedMesh(MAX, vertices, indices, material);
  mesh.name = 'kasbi_goods';
  mesh.sortObjects = false;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  for (const l of list) {
    shapes.set(l.name, { id: mesh.addGeometry(l.geometry), triangles: (l.geometry.index?.count ?? 0) / 3 });
    l.geometry.dispose();
  }
  const first = shapes.values().next().value!.id;
  const slots = Array.from({ length: MAX }, () => mesh.addInstance(first));
  slots.forEach((s) => mesh.setVisibleAt(s, false));
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const V = new THREE.Vector3();
  const ONE = new THREE.Vector3(1, 1, 1);
  const at = { x: Infinity, z: Infinity };
  let used = 0;
  return {
    mesh,
    update: (x, z, quality, changed) => {
      if (!changed && Math.hypot(x - at.x, z - at.z) < 2.5) return;
      at.x = x;
      at.z = z;
      const { near, far, triangles } = REACH[quality];
      const found: Array<{ p: Prop; d: number; id: number; t: number }> = [];
      for (const some of props())
        for (const p of some) {
          const shape = shapes.get(p.kind);
          if (!shape) continue;
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < (shape.triangles > 1100 ? near : far)) found.push({ p, d, id: shape.id, t: shape.triangles });
        }
      // Light things first: they have no painted stand-in.
      const rank = (f: (typeof found)[number]) => (f.t > 1100 ? f.d : f.d * 0.4);
      found.sort((a, b) => rank(a) - rank(b));
      let n = 0;
      let left = triangles;
      for (const f of found) {
        if (n >= MAX || f.t > left) break;
        left -= f.t;
        const s = slots[n++];
        mesh.setGeometryIdAt(s, f.id);
        mesh.setMatrixAt(s, M.compose(V.set(f.p.x, f.p.y, f.p.z), Q.setFromAxisAngle(UP, f.p.yaw), ONE));
        mesh.setVisibleAt(s, true);
      }
      for (let k = n; k < used; k++) mesh.setVisibleAt(slots[k], false);
      used = n;
      mesh.visible = n > 0;
    },
    dispose: () => {
      mesh.dispose();
      material.dispose();
      map?.dispose();
    },
  };
}
