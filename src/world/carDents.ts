import * as THREE from 'three';

/** One knock, in the car's own frame (origin on the road, +Z forward, metres). */
export interface Dent {
  at: THREE.Vector3;
  /** Unit direction the metal was pushed in. */
  push: THREE.Vector3;
  depth: number;
  radius: number;
}

const DENT_LIMIT = 9;
const p = new THREE.Vector3();
const n = new THREE.Vector3();
const d = new THREE.Vector3();
const grad = new THREE.Vector3();
const toCar = new THREE.Matrix4();
const toMesh = new THREE.Matrix4();
const nToCar = new THREE.Matrix3();
const nToMesh = new THREE.Matrix3();

/** How far a point of the body gives way, 0..1: deepest at the hit, crumpled rather than smooth. */
function give(dent: Dent, x: number, y: number, z: number): number {
  d.set(x - dent.at.x, y - dent.at.y, z - dent.at.z);
  const along = d.dot(dent.push);
  const inward = 1 - Math.max(0, along) / 0.95;
  if (inward <= 0) return 0;
  d.addScaledVector(dent.push, -along);
  // A bumper is wider than it is tall.
  const r = 1 - (d.x * d.x + d.z * d.z + d.y * d.y * 1.7) / (dent.radius * dent.radius);
  if (r <= 0) return 0;
  const crease = 0.8 + 0.2 * Math.sin(x * 15 + y * 9) * Math.sin(y * 19 - z * 13);
  return r * r * (3 - 2 * r) * Math.min(1, inward * 1.4) * crease;
}

/** Bends the car's own copy of its body meshes. Shared geometry is copied the first time a mesh is hit. */
export class CarDents {
  private readonly dents: Dent[] = [];
  private readonly own = new Map<THREE.Mesh, THREE.BufferGeometry>();

  public get count(): number {
    return this.dents.length;
  }

  /** Returns false once the car is as battered as it can get. */
  public add(dent: Dent, levels: Iterable<THREE.Object3D>, frame: THREE.Object3D, paint: Set<THREE.Material>): boolean {
    if (this.dents.length >= DENT_LIMIT) return false;
    // Hits in one place add up to less and less, so a car never folds up completely.
    for (const o of this.dents) if (o.at.distanceTo(dent.at) < 0.7) dent.depth *= 0.55;
    if (dent.depth < 0.012) return false;
    this.dents.push(dent);
    for (const l of levels) this.apply(l, frame, paint, [dent]);
    return true;
  }

  /** For a level of detail that arrived after the knocks. */
  public applyAll(level: THREE.Object3D, frame: THREE.Object3D, paint: Set<THREE.Material>): void {
    if (this.dents.length) this.apply(level, frame, paint, this.dents);
  }

  private apply(level: THREE.Object3D, frame: THREE.Object3D, paint: Set<THREE.Material>, dents: Dent[]): void {
    frame.updateWorldMatrix(true, true);
    const inv = frame.matrixWorld.clone().invert();
    const visit = (o: THREE.Object3D) => {
      if (o.name.startsWith('kc_wheel')) return;
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) this.bend(o, inv, paint, dents);
      o.children.forEach(visit);
    };
    visit(level);
  }

  private bend(mesh: THREE.Mesh, inv: THREE.Matrix4, paint: Set<THREE.Material>, dents: Dent[]): void {
    toCar.multiplyMatrices(inv, mesh.matrixWorld);
    toMesh.copy(toCar).invert();
    nToCar.getNormalMatrix(toCar);
    nToMesh.getNormalMatrix(toMesh);
    const painted = paint.has(mesh.material as THREE.Material);
    let geo = this.own.get(mesh);
    if (!geo) {
      const src = mesh.geometry;
      const float = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
        const out = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
        return new THREE.BufferAttribute(out, 3);
      };
      geo = new THREE.BufferGeometry();
      geo.setIndex(src.index);
      for (const [name, a] of Object.entries(src.attributes)) {
        geo.setAttribute(name, name === 'position' || name === 'normal' ? float(a) : a);
      }
      geo.boundingSphere = src.boundingSphere?.clone() ?? null;
      if (painted) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 3).fill(1), 3));
      this.own.set(mesh, geo);
      mesh.geometry = geo;
      if (painted) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (!mat.vertexColors) {
          mat.vertexColors = true;
          mat.needsUpdate = true;
        }
      }
    }
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute | undefined;
    const col = geo.attributes.color as THREE.BufferAttribute | undefined;
    for (const dent of dents) {
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(toCar);
        const f = give(dent, p.x, p.y, p.z);
        if (f <= 0) continue;
        if (nor) {
          const e = 0.012;
          grad.set(
            give(dent, p.x + e, p.y, p.z) - give(dent, p.x - e, p.y, p.z),
            give(dent, p.x, p.y + e, p.z) - give(dent, p.x, p.y - e, p.z),
            give(dent, p.x, p.y, p.z + e) - give(dent, p.x, p.y, p.z - e),
          ).multiplyScalar(dent.depth / (2 * e));
          n.fromBufferAttribute(nor, i).applyMatrix3(nToCar).normalize();
          n.addScaledVector(grad, -n.dot(dent.push) / Math.max(0.35, 1 + grad.dot(dent.push)));
          n.applyMatrix3(nToMesh).normalize();
          nor.setXYZ(i, n.x, n.y, n.z);
        }
        if (col) {
          // Paint scraped down to dirty primer where it was hit hardest.
          const scratch = Math.max(0, f - 0.5) * 1.7 * Math.min(1, dent.depth * 9) * (0.55 + 0.45 * Math.sin(p.y * 70 + p.x * 9 + p.z * 6));
          const k = Math.max(0.25, col.getX(i) * (1 - Math.max(0, scratch)));
          col.setXYZ(i, k, k, k);
        }
        p.addScaledVector(dent.push, f * dent.depth).applyMatrix4(toMesh);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
    }
    pos.needsUpdate = true;
    if (nor) nor.needsUpdate = true;
    if (col) col.needsUpdate = true;
  }

  /** Straightens the body; `shared` gives back each mesh's original geometry. */
  public repair(shared: Map<THREE.Mesh, THREE.BufferGeometry>): void {
    this.own.forEach((geo, mesh) => {
      const old = shared.get(mesh);
      if (old) mesh.geometry = old;
      // The index is shared with the original, so only the copied buffers may go.
      geo.setIndex(null);
      geo.dispose();
    });
    this.own.clear();
    this.dents.length = 0;
  }
}
