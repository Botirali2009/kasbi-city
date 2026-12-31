import * as THREE from 'three';
import type { CollisionBox } from '../../engine/geometryBuilder';
import type { Walker } from './walker';

/** A place in the school whose furniture can be lifted out: ranges in metres, y from the 2nd floor's floor. */
export interface Region {
  x: [number, number];
  y: [number, number];
  z: [number, number];
  /** Names of the materials to take from the merged walls and furniture. */
  mats?: string[];
  /** Name of the group whose instances belong to it. */
  inst?: string;
}

interface Found {
  /** Merged meshes: which triangles belong here. */
  tris: { mesh: THREE.Mesh; at: number[]; old?: number[] }[];
  /** Instanced meshes: which copies belong here. */
  copies: { mesh: THREE.InstancedMesh; ids: number[]; old: THREE.Matrix4[] }[];
  cols: CollisionBox[];
  box: THREE.Box3;
  out?: THREE.Group;
  shown?: boolean;
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * The school's furniture is merged into a few big meshes. This lifts single pieces out of them while a loop needs
 * one moved, turned or gone, and puts them back exactly as they were. A corridor with nothing changed costs nothing.
 */
export class Loose {
  private found = new Map<string, Found>();

  constructor(
    private scene: THREE.Scene,
    private walker: Walker,
    regions: Record<string, Region>,
    floorY: number,
    statics: THREE.Mesh[],
    nameOf: Map<THREE.Material, string>,
    cols: CollisionBox[],
  ) {
    const all = Object.entries(regions).map(([name, r]) => {
      const box = new THREE.Box3(new THREE.Vector3(r.x[0], floorY + r.y[0], r.z[0]), new THREE.Vector3(r.x[1], floorY + r.y[1], r.z[1]));
      const f: Found = { tris: [], copies: [], cols: [], box };
      this.found.set(name, f);
      return { r, f, box };
    });
    const c = new THREE.Vector3();
    const m4 = new THREE.Matrix4();

    for (const mesh of statics) {
      const name = nameOf.get(mesh.material as THREE.Material);
      const here = all.filter((a) => name && a.r.mats?.includes(name));
      const index = mesh.geometry.index;
      if (!here.length || !index) continue;
      const p = mesh.geometry.getAttribute('position');
      const near = new Map<(typeof here)[number], number[]>();
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i);
        const b = index.getX(i + 1);
        const d = index.getX(i + 2);
        c.set((p.getX(a) + p.getX(b) + p.getX(d)) / 3, (p.getY(a) + p.getY(b) + p.getY(d)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(d)) / 3);
        for (const h of here) if (h.box.containsPoint(c)) near.set(h, [...(near.get(h) ?? []), i]);
      }
      near.forEach((at, h) => h.f.tris.push({ mesh, at }));
    }

    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh) return;
      const above = new Set<string>();
      for (let p: THREE.Object3D | null = mesh; p; p = p.parent) above.add(p.name);
      const here = all.filter((a) => a.r.inst && above.has(a.r.inst));
      if (!here.length) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const near = new Map<(typeof here)[number], number[]>();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4);
        mesh.geometry.boundingBox!.getCenter(c).applyMatrix4(m4).applyMatrix4(mesh.matrixWorld);
        for (const h of here) if (h.box.containsPoint(c)) near.set(h, [...(near.get(h) ?? []), i]);
      }
      near.forEach((ids, h) => h.f.copies.push({ mesh, ids, old: [] }));
    });

    for (const { f, box } of all)
      f.cols = cols.filter((k) => {
        const x = (k[0] + k[2]) / 2;
        const z = (k[1] + k[3]) / 2;
        // furniture only, never a wall
        return k[2] - k[0] < 3 && k[3] - k[1] < 1 && k[4] > floorY - 0.1 && k[4] < floorY + 0.5 && x > box.min.x && x < box.max.x && z > box.min.z && z < box.max.z;
      });
  }

  /** What a region is made of (tests). */
  parts(name: string): number {
    const f = this.found.get(name);
    return f ? f.tris.length + f.copies.length : -1;
  }

  /** The piece as an object of its own; turns about the middle of its foot. */
  copy(name: string): THREE.Group {
    const f = this.found.get(name)!;
    if (f.out) {
      this.reset(f);
      return f.out;
    }
    const g = new THREE.Group();
    const home = new THREE.Vector3((f.box.min.x + f.box.max.x) / 2, f.box.min.y, (f.box.min.z + f.box.max.z) / 2);
    for (const { mesh, at } of f.tris) {
      const src = mesh.geometry;
      const index = src.index!;
      const geo = new THREE.BufferGeometry();
      for (const [key, a] of Object.entries(src.attributes)) {
        const from = a as THREE.BufferAttribute;
        const out = new (from.array.constructor as Float32ArrayConstructor)(at.length * 3 * from.itemSize);
        let n = 0;
        for (const i of at) for (let k = 0; k < 3; k++) for (let j = 0; j < from.itemSize; j++) out[n++] = from.array[index.getX(i + k) * from.itemSize + j];
        geo.setAttribute(key, new THREE.BufferAttribute(out, from.itemSize, from.normalized));
      }
      geo.translate(-home.x, -home.y, -home.z);
      g.add(new THREE.Mesh(geo, mesh.material));
    }
    const m4 = new THREE.Matrix4();
    const colour = new THREE.Color();
    const back = new THREE.Matrix4().makeTranslation(-home.x, -home.y, -home.z);
    for (const { mesh, ids } of f.copies) {
      // instanced as well, so that no new shader has to be built in the middle of the game
      const one = new THREE.InstancedMesh(mesh.geometry, mesh.material, ids.length);
      ids.forEach((id, i) => {
        mesh.getMatrixAt(id, m4);
        one.setMatrixAt(i, m4.premultiply(mesh.matrixWorld).premultiply(back));
        if (mesh.instanceColor) {
          mesh.getColorAt(id, colour);
          one.setColorAt(i, colour);
        }
      });
      one.computeBoundingSphere();
      one.renderOrder = mesh.renderOrder;
      g.add(one);
    }
    g.userData.home = home;
    g.children.forEach((k) => (k.userData.mat = (k as THREE.Mesh).material));
    f.out = g;
    this.scene.add(g);
    this.reset(f);
    return g;
  }

  /** Lift the piece out of the building: the original is gone, the returned object stands in its place. */
  take(name: string): THREE.Group {
    const g = this.copy(name);
    const f = this.found.get(name)!;
    if (f.shown) return g;
    f.shown = true;
    for (const t of f.tris) {
      const index = t.mesh.geometry.index!;
      t.old = [];
      for (const i of t.at)
        for (let k = 0; k < 3; k++) {
          t.old.push(index.getX(i + k));
          index.setX(i + k, 0);
        }
      index.needsUpdate = true;
    }
    for (const c of f.copies) {
      c.old = c.ids.map((id) => {
        const m = new THREE.Matrix4();
        c.mesh.getMatrixAt(id, m);
        c.mesh.setMatrixAt(id, ZERO);
        return m;
      });
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const k of f.cols) this.walker.off.add(k);
    this.walker.refreshSoon();
    return g;
  }

  /** Without the piece altogether. */
  hide(name: string): void {
    this.take(name).visible = false;
  }

  put(name: string): void {
    const f = this.found.get(name)!;
    if (f.out) f.out.visible = false;
    if (!f.shown) return;
    f.shown = false;
    for (const t of f.tris) {
      const index = t.mesh.geometry.index!;
      t.at.forEach((i, n) => {
        for (let k = 0; k < 3; k++) index.setX(i + k, t.old![n * 3 + k]);
      });
      index.needsUpdate = true;
    }
    for (const c of f.copies) {
      c.ids.forEach((id, i) => c.mesh.setMatrixAt(id, c.old[i]));
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const k of f.cols) this.walker.off.delete(k);
    this.walker.refreshSoon();
  }

  private reset(f: Found) {
    const g = f.out!;
    g.visible = true;
    g.position.copy(g.userData.home as THREE.Vector3);
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(1);
    for (const k of g.children) {
      k.visible = true;
      k.position.set(0, 0, 0);
      k.rotation.set(0, 0, 0);
      (k as THREE.Mesh).material = k.userData.mat as THREE.Material;
    }
  }
}
