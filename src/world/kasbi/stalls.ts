import { BULB, MeshBuffer, TEX, WHITE, piece, type RGB } from './meshBuffer';
import { SHOP_LIGHT, WARM } from './nightLight';

type P3 = [number, number, number];
/** Local frame: along, up, towards the customer. */
export type At = (l: number, y: number, o: number) => P3;

const CRATES = ['apple', 'apple2', 'pomegranate', 'lemon', 'pear', 'onion', 'potato', 'orange', 'tomato', 'cucumber', 'carrot', 'pepper', 'egg', 'grape', 'herb'];
export const FRUIT = [0, 1, 2, 3, 4, 7, 13, 0, 7, 2];
export const VEGETABLES = [5, 6, 8, 9, 10, 11, 14, 8, 6, 5];
export const SACKS = ['rice', 'chickpea', 'raisin', 'mung', 'paprika', 'turmeric', 'cumin', 'flour'];
const SACK_TOP: Record<string, RGB> = { rice: [1.2, 1.18, 1.05], chickpea: [1.05, 0.84, 0.52], raisin: [0.3, 0.16, 0.12], mung: [0.4, 0.46, 0.2], paprika: [0.78, 0.16, 0.08], turmeric: [1.0, 0.68, 0.14], cumin: [0.55, 0.42, 0.25], flour: [1.25, 1.25, 1.22] };
const TIMBER: RGB = [0.86, 0.7, 0.52];
const PLANKS = piece(0, 3);

/** Turns a place on a wall or a table into its own frame; `out` is one of the four directions of `at`. */
export function face(at: At, u: number, v: number, out: readonly [number, number]): At {
  const [ou, ov] = out;
  return (l, y, o) => at(u + l * ov + o * ou, y, v - l * ou + o * ov);
}

const facing = (at: At): [number, number] => {
  const a = at(0, 0, 0);
  const b = at(0, 0, 1);
  return [b[0] - a[0], b[2] - a[2]];
};

export function box(m: MeshBuffer, at: At, l: number, o: number, hl: number, ho: number, y0: number, y1: number, color: RGB, layer: number, uv?: [number, number, number, number], glow = 0): void {
  const side = (a: P3, b: P3, c: P3, d: P3, w: number, h: number) => m.quad(a, b, c, d, uv ?? [0, w / 2.4, 0, h / 2.4], color, layer, glow);
  side(at(l - hl, y0, o + ho), at(l + hl, y0, o + ho), at(l + hl, y1, o + ho), at(l - hl, y1, o + ho), 2 * hl, y1 - y0);
  side(at(l + hl, y0, o + ho), at(l + hl, y0, o - ho), at(l + hl, y1, o - ho), at(l + hl, y1, o + ho), 2 * ho, y1 - y0);
  side(at(l - hl, y0, o - ho), at(l - hl, y0, o + ho), at(l - hl, y1, o + ho), at(l - hl, y1, o - ho), 2 * ho, y1 - y0);
  side(at(l + hl, y0, o - ho), at(l - hl, y0, o - ho), at(l - hl, y1, o - ho), at(l + hl, y1, o - ho), 2 * hl, y1 - y0);
  side(at(l - hl, y1, o + ho), at(l + hl, y1, o + ho), at(l + hl, y1, o - ho), at(l - hl, y1, o - ho), 2 * hl, 2 * ho);
  if (y0 > 0.3) side(at(l - hl, y0, o - ho), at(l + hl, y0, o - ho), at(l + hl, y0, o + ho), at(l - hl, y0, o + ho), 2 * hl, 2 * ho);
}

/** A crate of goods: a painted box from afar, the real model fits round it close by. */
export function crate(m: MeshBuffer, at: At, l: number, y: number, o: number, kind: number): void {
  box(m, at, l, o, 0.28, 0.18, y, y + 0.1, [0.9, 0.78, 0.6], TEX.cloth, PLANKS);
  m.quad(at(l - 0.28, y + 0.115, o + 0.18), at(l + 0.28, y + 0.115, o + 0.18), at(l + 0.28, y + 0.115, o - 0.18), at(l - 0.28, y + 0.115, o - 0.18), piece(kind % 4, Math.floor(kind / 4)), WHITE, TEX.goods);
  m.prop(`crate_${CRATES[kind]}`, at(l, y, o), facing(at));
}

export function sack(m: MeshBuffer, at: At, l: number, y: number, o: number, kind: string): void {
  m.bar(at(l, y, o), at(l, y + 0.38, o), 0.2, [1.0, 0.96, 0.85], TEX.plaster, 7);
  const [c, r] = [SACK_TOP[kind], 0.19];
  m.quad(at(l - r, y + 0.39, o + r), at(l + r, y + 0.39, o + r), at(l + r, y + 0.39, o - r), at(l - r, y + 0.39, o - r), [0, 0.3, 0, 0.3], c, TEX.plaster);
  m.prop(`sack_${kind}`, at(l, y, o), facing(at));
}

/** Wooden stand of a greengrocer: two steps of crates, a skirt of striped cloth, scales. */
export function stand(m: MeshBuffer, at: At, l: number, o: number, half: number, kinds: readonly number[], seed: number, scales = true): void {
  const stripe = piece(seed % 4, 1, 0.98, 0.9);
  box(m, at, l, o - 0.24, half, 0.22, 0.06, 0.8, TIMBER, TEX.cloth, PLANKS);
  box(m, at, l, o + 0.2, half, 0.22, 0.06, 0.5, TIMBER, TEX.cloth, PLANKS);
  const n = Math.max(1, Math.round(half / 0.65));
  for (let k = 0; k < n; k++) m.quad(at(l - half + (2 * half * k) / n, 0.1, o + 0.435), at(l - half + (2 * half * (k + 1)) / n, 0.1, o + 0.435), at(l - half + (2 * half * (k + 1)) / n, 0.52, o + 0.435), at(l - half + (2 * half * k) / n, 0.52, o + 0.435), stripe, WHITE, TEX.cloth);
  const c = Math.floor((2 * half) / 0.64);
  for (let k = 0; k < c; k++) {
    const t = l + (k - (c - 1) / 2) * 0.64;
    crate(m, at, t, 0.5, o + 0.2, kinds[(seed + k * 3) % kinds.length]);
    if (scales && k === seed % c) m.prop('scale', at(t, 0.8, o - 0.22), facing(at));
    else crate(m, at, t, 0.8, o - 0.24, kinds[(seed + 5 + k * 7) % kinds.length]);
  }
}

/** Table with flat bread, round sacks in front. */
export function breadTable(m: MeshBuffer, at: At, l: number, o: number, half: number): void {
  box(m, at, l, o, half, 0.36, 0.06, 0.82, [1.05, 1.03, 0.98], TEX.plaster);
  const n = Math.max(1, Math.floor((2 * half) / 1.0));
  for (let k = 0; k < n; k++) {
    const t = l + (k - (n - 1) / 2) * 1.0;
    m.quad(at(t - 0.46, 0.84, o + 0.3), at(t + 0.46, 0.84, o + 0.3), at(t + 0.46, 0.84, o - 0.3), at(t - 0.46, 0.84, o - 0.3), piece(3, 3), WHITE, TEX.goods);
    m.prop('non', at(t, 0.825, o), facing(at));
  }
}

/** Carpets and silk on a rail. */
export function hangings(m: MeshBuffer, at: At, l: number, o: number, half: number, seed: number, row = 0, top = 2.35): void {
  const n = Math.max(1, Math.floor((2 * half) / (row ? 0.72 : 1.35)));
  const w = (2 * half) / n;
  m.bar(at(l - half, top, o), at(l + half, top, o), 0.022, [0.5, 0.5, 0.52], TEX.metalRoof, 4);
  for (let k = 0; k < n; k++) {
    const a = l - half + w * k + 0.05;
    const b = a + w - 0.1;
    const y = row ? 1.0 : 0.35 + ((seed + k) % 3) * 0.12;
    const lean = 0.05 * ((k % 3) - 1);
    m.quad(at(a, y, o + 0.03 + lean), at(b, y, o + 0.03 - lean), at(b, top, o + 0.02), at(a, top, o + 0.02), piece((seed + k * 3) % 4, row), WHITE, TEX.cloth);
  }
  for (const s of [-1, 1]) m.bar(at(l + s * half, 0.05, o), at(l + s * half, top, o), 0.025, [0.5, 0.5, 0.52], TEX.metalRoof, 4);
}

/** Striped cloth roof over a shop window or a stall. */
export function awning(m: MeshBuffer, at: At, l: number, half: number, y: number, deep: number, color: number, posts = false): void {
  const n = Math.max(1, Math.round(half / 0.9));
  const [u0, u1, v0, v1] = piece(color, 1);
  for (let k = 0; k < n; k++) {
    const a = l - half + (2 * half * k) / n;
    const b = a + (2 * half) / n;
    m.quad(at(a, y - 0.42, deep), at(b, y - 0.42, deep), at(b, y, 0.02), at(a, y, 0.02), [u0, u1, v0, v1], WHITE, TEX.cloth);
    m.quad(at(a, y - 0.62, deep + 0.01), at(b, y - 0.62, deep + 0.01), at(b, y - 0.42, deep), at(a, y - 0.42, deep), [u0, u1, v0, v0 + 0.05], WHITE, TEX.cloth);
  }
  for (const s of [-1, 1]) {
    m.bar(at(l + s * half, y - 0.42, deep), at(l + s * half, y - 0.55, 0.02), 0.02, [0.7, 0.72, 0.74], TEX.metalRoof, 4);
    if (posts) m.bar(at(l + s * half, 0.06, deep), at(l + s * half, y - 0.42, deep), 0.03, [0.7, 0.72, 0.74], TEX.metalRoof, 5);
  }
}

/** A bulb on its wire. */
export function bulb(m: MeshBuffer, at: At, l: number, y: number, o: number, drop = 0.4, reach = 0): void {
  if (drop > 0) m.bar(at(l, y, o), at(l, y + drop, o), 0.008, [0.12, 0.12, 0.12], TEX.metalRoof, 3);
  m.hue = BULB;
  m.bar(at(l, y - 0.11, o), at(l, y, o), 0.045, [1.2, 1.15, 1.0], TEX.plaster, 5, 0.03, 1);
  m.hue = 0;
  if (reach) m.lamp(at(l, y, o), reach, WARM);
}

/** Wire with bulbs across a yard. */
export function garland(m: MeshBuffer, a: P3, b: P3, n: number, reach: number): void {
  const p = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 2.4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let k = 0; k < n * 2; k++) m.bar(p(k / (n * 2)), p((k + 1) / (n * 2)), 0.01, [0.1, 0.1, 0.1], TEX.metalRoof, 3);
  for (let k = 0; k < n; k++) {
    const q = p((k + 0.5) / n);
    bulb(m, (l, y, o) => [q[0] + l, q[1] + y, q[2] + o], 0, -0.02, 0, 0, reach);
  }
}

/** Two-wheeled cart, loaded with melons. */
export function cart(m: MeshBuffer, at: At, l: number, o: number, load: string): void {
  box(m, at, l, o, 0.85, 0.5, 0.55, 0.66, [0.5, 0.75, 0.8], TEX.cloth, PLANKS);
  for (const s of [-1, 1]) {
    m.bar(at(l + s * 0.8, 0.6, o + 0.45), at(l + s * 0.8, 0.06, o + 0.45), 0.03, [0.4, 0.4, 0.42], TEX.metalRoof, 4);
    m.bar(at(l - 0.85, 0.62, o + s * 0.4), at(l - 1.5, 0.95, o + s * 0.4), 0.022, [0.4, 0.4, 0.42], TEX.metalRoof, 4);
    for (let k = 0; k < 10; k++) {
      const [a, b] = [k, k + 1].map((i) => (i / 10) * Math.PI * 2);
      m.bar(at(l + 0.1 + Math.cos(a) * 0.3, 0.37 + Math.sin(a) * 0.3, o + s * 0.56), at(l + 0.1 + Math.cos(b) * 0.3, 0.37 + Math.sin(b) * 0.3, o + s * 0.56), 0.03, [0.12, 0.12, 0.13], TEX.plaster, 4);
    }
  }
  heap(m, at, l, 0.66, o, load);
}

/** Melons on straw; from afar a low striped heap. */
export function heap(m: MeshBuffer, at: At, l: number, y: number, o: number, load: string): void {
  const c: RGB = load === 'melons' ? [0.92, 0.74, 0.3] : [0.24, 0.4, 0.16];
  m.quad(at(l - 0.55, y + 0.02, o + 0.32), at(l + 0.55, y + 0.02, o + 0.32), at(l + 0.4, y + 0.4, o), at(l - 0.4, y + 0.4, o), [0, 0.4, 0, 0.2], c, TEX.plaster);
  m.quad(at(l + 0.55, y + 0.02, o - 0.32), at(l - 0.55, y + 0.02, o - 0.32), at(l - 0.4, y + 0.4, o), at(l + 0.4, y + 0.4, o), [0, 0.4, 0, 0.2], c, TEX.plaster);
  m.prop(load, at(l, y, o), facing(at));
}

export interface Trade {
  /** Layer and row of the board. */
  board: readonly [number, number];
  window: number;
  goods: 'fruit' | 'vegetables' | 'bread' | 'sacks' | 'cloth' | 'carpets' | 'boxes' | 'chairs' | 'none';
}

export const TRADES: readonly Trade[] = [
  { board: [TEX.boards, 0], window: TEX.shopFood, goods: 'vegetables' },
  { board: [TEX.boards3, 0], window: TEX.shopFood, goods: 'fruit' },
  { board: [TEX.boards2, 6], window: TEX.shopCloth, goods: 'cloth' },
  { board: [TEX.boards3, 1], window: TEX.shopHouse, goods: 'boxes' },
  { board: [TEX.boards, 2], window: TEX.shopFood, goods: 'bread' },
  { board: [TEX.boards3, 7], window: TEX.shopCloth, goods: 'carpets' },
  { board: [TEX.boards, 1], window: TEX.shopHouse, goods: 'none' },
  { board: [TEX.boards3, 3], window: TEX.shopFood, goods: 'none' },
  { board: [TEX.boards3, 4], window: TEX.shopCloth, goods: 'cloth' },
  { board: [TEX.boards2, 5], window: TEX.shopFood, goods: 'fruit' },
  { board: [TEX.boards2, 7], window: TEX.shopHouse, goods: 'chairs' },
];

/** What a shop puts out in front of its window; the doorway in the middle stays free. */
export function outside(m: MeshBuffer, at: At, half: number, trade: Trade, seed: number): void {
  const side = half * 0.63;
  const w = Math.min(0.98, half * 0.36);
  const g = trade.goods;
  if (g === 'fruit' || g === 'vegetables') {
    for (const s of [-1, 1]) stand(m, at, s * side, 0.62, w, g === 'fruit' ? FRUIT : VEGETABLES, seed + s + 1, s > 0);
    if (seed % 3 === 0) heap(m, at, side + w + 0.75, 0.06, 0.6, seed % 2 ? 'melons' : 'watermelons');
  } else if (g === 'bread') {
    breadTable(m, at, -side, 0.55, w);
    for (let k = 0; k < 3; k++) sack(m, at, side - 0.55 + k * 0.52, 0.06, 0.4, SACKS[(seed + k) % 8]);
  } else if (g === 'cloth') for (const s of [-1, 1]) hangings(m, at, s * side, 0.5, w, seed + s, 2, 2.1);
  else if (g === 'carpets') for (const s of [-1, 1]) hangings(m, at, s * side, 0.42, w, seed + s);
  else if (g === 'boxes') {
    for (const [l, y, o] of [[-side, 0.06, 0.4], [-side + 0.45, 0.06, 0.38], [-side + 0.2, 0.41, 0.4], [side, 0.06, 0.4]] as const) m.prop('box', at(l, y, o), facing(at));
    for (let k = 0; k < 3; k++) m.prop('pcrate', at(side + 0.55, 0.06 + k * 0.24, 0.4), facing(at));
  } else if (g === 'chairs') for (const s of [-1, 1]) for (let k = 0; k < 2; k++) m.prop('chair', at(s * side + (k - 0.5) * 0.75, 0.06, 0.6), facing(at));
}

/** One shop: window with its frame, step, pillars, awning and board. `half` is half the width. */
export function shopFace(m: MeshBuffer, at: At, half: number, top: number, trade: Trade, seed: number, light = true): void {
  const h = 2.62;
  m.hue = (seed % 3) * 60;
  m.quad(at(-half, 0.1, 0.03), at(half, 0.1, 0.03), at(half, h, 0.03), at(-half, h, 0.03), [0, 1, 0, 1], WHITE, trade.window, 0.95);
  m.hue = 0;
  box(m, at, 0, 0.25, half, 0.25, 0.04, 0.13, [0.9, 0.89, 0.87], TEX.concrete);
  if (seed % 4) awning(m, at, 0, half, h + 0.12, 1.25, seed % 4);
  const [layer, row] = trade.board;
  const w = Math.min(half * 0.96, 2.6);
  const y = Math.max(h + 0.2, Math.min(top, h + 0.95) - w / 4);
  box(m, at, 0, 0.1, w + 0.04, 0.09, y - 0.04, y + w / 4 + 0.04, [0.32, 0.33, 0.35], TEX.metalRoof);
  m.quad(at(-w, y, 0.2), at(w, y, 0.2), at(w, y + w / 4, 0.2), at(-w, y + w / 4, 0.2), [0, 1, (7 - row) / 8, (8 - row) / 8], WHITE, layer, 1);
  if (light) m.lamp(at(0, 2, 1.7), 6.5, SHOP_LIGHT, false);
}
