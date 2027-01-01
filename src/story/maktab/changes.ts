import * as THREE from 'three';
import type { MaktabGame } from './MaktabGame';
import type { Piece } from './regions';
import type { Blocker } from './walker';

export interface Change {
  id: string;
  /** 1 plain, 2 middling, 3 small. */
  level: 1 | 2 | 3;
  on: (g: MaktabGame) => void;
  off: (g: MaktabGame) => void;
  /** Runs while it is on. */
  tick?: (g: MaktabGame, dt: number) => void;
  /** Needs a model that may still be on its way. */
  ready?: (g: MaktabGame) => boolean;
}
export type Level = Change['level'];

/** How loud something at (x, z) is where the player stands. */
export const near = (g: MaktabGame, at: { x: number; z: number }, reach: number): number => Math.max(0, 1 - Math.hypot(g.pos.x - at.x, g.pos.z - at.z) / reach) ** 2;

const heard = { tap: 0, fridge: 0, crickets: 0, musicbox: 0 };
/** Follow the player's distance, without a new order to the mixer in every frame. */
export function sound(g: MaktabGame, name: keyof typeof heard, vol: number): void {
  if (Math.abs(vol - heard[name]) < 0.012 && (vol > 0 || heard[name] === 0)) return;
  heard[name] = vol;
  g.audio.setLoop(name, vol, 0.15);
}

export const none = () => undefined;

/** Turn `o` in the plane of the wall about a point `c` metres above its foot. */
export const spin = (o: THREE.Object3D, a: number, c: number) => {
  o.rotation.z = a;
  o.position.x += c * Math.sin(a);
  o.position.y += c * (1 - Math.cos(a));
};

export const matOf = (o: THREE.Object3D) => (o as THREE.Mesh).material as THREE.MeshStandardMaterial;

const tints = new WeakMap<THREE.Material, Map<number, THREE.Material>>();
/** The same material in another colour. */
export function tint(g: MaktabGame, o: THREE.Object3D, hex: number, glow = false, paint = false) {
  const from = matOf(o);
  let set = tints.get(from);
  if (!set) tints.set(from, (set = new Map()));
  let to = set.get(hex);
  if (!to) {
    const m = from.clone();
    // the night light is taught to the copy anew
    m.onBeforeCompile = none;
    m.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey;
    (glow ? m.emissive : m.color).setHex(hex);
    if (paint) m.map = null;
    set.set(hex, (to = m));
  }
  (o as THREE.Mesh).material = to;
  g.school.night.patch(o);
}

/** A change made of real pieces lifted out of the school. */
export const real = (id: string, level: Level, names: Piece[], fn: (o: THREE.Group, g: MaktabGame, i: number) => void, extra: Partial<Change> = {}): Change => ({
  id,
  level,
  on: (g) => names.forEach((n, i) => fn(g.school.loose.take(n), g, i)),
  off: (g) => names.forEach((n) => g.school.loose.put(n)),
  ...extra,
});
export const gone = (id: string, level: Level, ...names: Piece[]) => real(id, level, names, (o) => (o.visible = false));

/** Something that is not there on an ordinary night. */
export const thing = (id: string, level: Level, get: (g: MaktabGame) => THREE.Object3D | null, extra: Partial<Change> = {}, box?: Blocker): Change => ({
  id,
  level,
  on: (g) => {
    get(g)!.visible = true;
    if (box) g.school.walker.blockers.push(box);
  },
  off: (g) => {
    get(g)!.visible = false;
    if (box) g.school.walker.blockers.splice(g.school.walker.blockers.indexOf(box), 1);
  },
  ...extra,
});

/** Something that stands one way on an ordinary night and another way now. */
export const flip = (id: string, level: Level, set: (g: MaktabGame, normal: boolean) => void): Change => ({ id, level, on: (g) => set(g, false), off: (g) => set(g, true) });
