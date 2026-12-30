import * as THREE from 'three';
import type { CollisionBox } from '../engine/geometryBuilder';

/** Yard of the school as it lies in the real town: the back follows the canal. docs/tools/kasbi-hand.py cuts the same shape out of the map. */
export const YARD: ReadonlyArray<readonly [number, number]> = [
  [-84, 50],
  [-84, -45.5],
  [-49, -68.5],
  [-14, -96.3],
  [21, -124.5],
  [43, -137.5],
  [84, -170.2],
  [116, -190],
  [108, 50],
];
/** Paved ground before the gate, up to the street. */
const GATE = { half: 7, z0: 49, z1: 53.1 };

/** Metres to the fence, negative outside the yard. */
export function depthInYard(x: number, z: number): number {
  let inside = false;
  let near = Infinity;
  for (let i = 0, j = YARD.length - 1; i < YARD.length; j = i++) {
    const [ax, az] = YARD[i];
    const [bx, bz] = YARD[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    near = Math.min(near, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
  }
  return inside ? near : -near;
}

const belongs = (x: number, z: number) => depthInYard(x, z) > -0.7 || (z > GATE.z0 && ((Math.abs(x) < GATE.half && z < 51.8) || (Math.abs(x) < 5.5 && z < GATE.z1)));

/** Colliders of the school without the made-up streets around it. */
export const yardColliders = (all: CollisionBox[]): CollisionBox[] => all.filter((c) => belongs((c[0] + c[2]) / 2, (c[1] + c[3]) / 2));

/**
 * The school was built with made-up streets around it. In the real town only the yard stays: whatever lies outside is
 * sorted to the end of each mesh once, so that switching is only a matter of how much of the mesh is drawn.
 */
export function buildYardSwitch(roots: THREE.Object3D[], grass: THREE.Material): { ground: THREE.Mesh; set: (inTown: boolean) => void; dispose: () => void } {
  const steps: Array<(inTown: boolean) => void> = [];
  const p = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const box = new THREE.Box3();
  const allIn = (b: THREE.Box3) => belongs(b.min.x, b.min.z) && belongs(b.max.x, b.min.z) && belongs(b.min.x, b.max.z) && belongs(b.max.x, b.max.z);

  const instanced = (mesh: THREE.InstancedMesh) => {
    const own = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!);
    const n = mesh.count;
    const inYard: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, m);
      box.copy(own).applyMatrix4(m.premultiply(mesh.matrixWorld));
      const small = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) < 8;
      (allIn(box) || (small && belongs((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2)) ? inYard : out).push(i);
    }
    if (!out.length) return;
    const order = [...inYard, ...out];
    for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!a) continue;
      const old = a.array.slice();
      order.forEach((from, to) => a.array.set(old.subarray(from * a.itemSize, (from + 1) * a.itemSize), to * a.itemSize));
      a.needsUpdate = true;
    }
    steps.push((inTown) => {
      mesh.count = inTown ? inYard.length : n;
    });
  };

  const single = (mesh: THREE.Mesh) => {
    const g = mesh.geometry;
    const pos = g.getAttribute('position');
    if (!pos) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (allIn(box.copy(g.boundingBox!).applyMatrix4(mesh.matrixWorld))) return;
    const n = (g.index?.count ?? pos.count) / 3;
    const at = (k: number) => (g.index ? g.index.getX(k) : k);
    const inYard: number[] = [];
    const out: number[] = [];
    for (let t = 0; t < n; t++) {
      const c = [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)];
      const stays = c.every((k) => belongs(p.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld).x, p.z));
      (stays ? inYard : out).push(...c);
    }
    if (!out.length) return;
    if (!inYard.length || g.groups.length) {
      // Nothing of it belongs to the yard, or it is one thing that stands outside.
      const { layers } = mesh;
      if (inYard.length < out.length) steps.push((inTown) => (inTown ? layers.disableAll() : layers.set(0)));
      return;
    }
    const all = [...inYard, ...out];
    g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(all) : new Uint16Array(all), 1));
    steps.push((inTown) => g.setDrawRange(0, inTown ? inYard.length : Infinity));
  };

  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) instanced(o as THREE.InstancedMesh);
      else if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) single(o as THREE.Mesh);
    });
  }

  // Lawn in the shape of the yard, laid like the big one it stands in for.
  const shape = new THREE.Shape([...YARD, [GATE.half, 50], [GATE.half, 53], [-GATE.half, 53], [-GATE.half, 50]].map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  geo.setAttribute('uv2', geo.getAttribute('uv'));
  const ground = new THREE.Mesh(geo, grass);
  ground.name = 'yard_ground';
  ground.receiveShadow = true;
  ground.visible = false;
  steps.push((inTown) => {
    ground.visible = inTown;
  });
  return { ground, set: (inTown) => steps.forEach((s) => s(inTown)), dispose: () => geo.dispose() };
}
