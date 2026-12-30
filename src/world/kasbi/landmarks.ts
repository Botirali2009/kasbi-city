import type { CollisionBox } from '../../engine/geometryBuilder';
import { TILE, type TownData } from './kasbiData';
import { MeshBuffer, TEX, WHITE, type RGB } from './meshBuffer';
import { GROUND_Y, addRoadSign } from './tileBuilder';

type P3 = [number, number, number];
type Draw = (base: MeshBuffer, detail: MeshBuffer) => void;
type Block = (x: number, z: number, hx: number, hz: number, h: number, angle: number) => void;

const LIGHT: RGB = [1.02, 1.0, 0.95];
const TURQUOISE: RGB = [0.16, 0.62, 0.66];
const WOOD: RGB = [0.52, 0.34, 0.2];

/** Local drawing helpers in the turned frame of one place: u to the right, v towards the viewer. */
function site(x: number, z: number, angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const at = (u: number, y: number, v: number): P3 => [x + u * c - v * s, y, z + u * s + v * c];
  const boxed = (m: MeshBuffer, u: number, v: number, w: number, d: number, y0: number, y1: number, color: RGB, layer: number, size = 3, top = true) => {
    const q = (a: number, b: number, e: number, f: number) => {
      const len = Math.hypot(e - a, f - b);
      m.quad(at(a, y0, b), at(e, y0, f), at(e, y1, f), at(a, y1, b), [0, len / size, 0, (y1 - y0) / size], color, layer, 0, y0 < 0.3 ? 0.8 : 1);
    };
    q(u - w, v + d, u + w, v + d);
    q(u + w, v + d, u + w, v - d);
    q(u + w, v - d, u - w, v - d);
    q(u - w, v - d, u - w, v + d);
    if (top) m.quad(at(u - w, y1, v + d), at(u + w, y1, v + d), at(u + w, y1, v - d), at(u - w, y1, v - d), [0, (2 * w) / size, 0, (2 * d) / size], color, layer);
  };
  return { at, boxed };
}

/** Surface of revolution: domes, minarets. Profile is [radius, height] from bottom to top. */
function lathe(m: MeshBuffer, c: P3, profile: Array<[number, number]>, sides: number, color: RGB, layer: number, turns = 1): void {
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    const slope = Math.hypot(r1 - r0, y1 - y0) || 1;
    const ny = (r0 - r1) / slope;
    const nr = (y1 - y0) / slope;
    const row: number[] = [];
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      const n: P3 = [Math.sin(t) * nr, ny, Math.cos(t) * nr];
      const u = (k / sides) * turns;
      row.push(m.vertex([c[0] + Math.sin(t) * r0, c[1] + y0, c[2] + Math.cos(t) * r0], n, u, y0 / 3, color, layer));
      m.vertex([c[0] + Math.sin(t) * r1, c[1] + y1, c[2] + Math.cos(t) * r1], n, u, y1 / 3, color, layer);
      if (k > 0) {
        m.triangle(row[k - 1], row[k], row[k - 1] + 1);
        m.triangle(row[k], row[k] + 1, row[k - 1] + 1);
      }
    }
  }
}

function dome(m: MeshBuffer, c: P3, r: number): void {
  const p: Array<[number, number]> = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // Slightly pointed, wider above its foot, like the domes of Qashqadaryo.
    p.push([r * Math.cos((t * Math.PI) / 2) * (1 + 0.12 * Math.sin(t * Math.PI)), r * (0.06 + 1.12 * Math.sin((t * Math.PI) / 2))]);
  }
  lathe(m, c, [[r * 0.98, -0.2], [r * 0.98, 0], ...p], 28, TURQUOISE, TEX.metalRoof, 14);
  lathe(m, [c[0], c[1] + r * 1.16, c[2]], [[0.05, 0], [0.05, 0.6], [0.16, 0.75], [0.16, 0.9], [0.03, 1.1], [0.03, 1.5]], 8, [1.1, 0.85, 0.35], TEX.metalRoof);
}

function minaret(base: MeshBuffer, c: P3, h: number): void {
  lathe(base, c, [[1.55, 0], [1.5, 1.2], [1.25, 1.3], [0.92, h * 0.74]], 16, [0.98, 0.92, 0.82], TEX.brick, 5);
  lathe(base, c, [[0.95, h * 0.3], [1.14, h * 0.302], [1.12, h * 0.335], [0.93, h * 0.337]], 16, WHITE, TEX.girih, 4);
  lathe(base, c, [[0.92, h * 0.735], [1.5, h * 0.775], [1.55, h * 0.8], [1.55, h * 0.835], [1.45, h * 0.836], [0.85, h * 0.81]], 16, LIGHT, TEX.plaster, 4);
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2;
    base.bar([c[0] + Math.sin(t) * 0.95, c[1] + h * 0.81, c[2] + Math.cos(t) * 0.95], [c[0] + Math.sin(t) * 0.95, c[1] + h * 0.925, c[2] + Math.cos(t) * 0.95], 0.1, LIGHT, TEX.plaster, 6);
  }
  lathe(base, c, [[1.2, h * 0.92], [1.22, h * 0.935], [1.05, h * 0.955], [0.6, h * 0.99], [0.05, h * 1.03]], 16, TURQUOISE, TEX.metalRoof, 8);
}

function mosque(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, half: number, big: boolean, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  const w = half;
  const d = half * 0.78;
  const h = big ? 7.4 : 5;
  boxed(base, 0, 0, w, d, GROUND_Y, h, LIGHT, TEX.plaster);
  boxed(base, 0, 0, w + 0.25, d + 0.25, h, h + 0.45, [0.86, 0.8, 0.68], TEX.plaster);
  boxed(base, 0, 0, w + 0.03, d + 0.03, h - 0.9, h - 0.2, WHITE, TEX.girih, 1.6, false);
  // Portal
  const pw = big ? 5 : 3;
  const ph = big ? 10.4 : 6.8;
  boxed(base, 0, d + 0.9, pw, 1, GROUND_Y, ph, LIGHT, TEX.plaster);
  const f = d + 1.93;
  base.quad(at(-pw + 0.35, 0.9, f), at(pw - 0.35, 0.9, f), at(pw - 0.35, ph - 0.4, f), at(-pw + 0.35, ph - 0.4, f), [0, pw * 1.2, 0, ph * 0.6], WHITE, TEX.girih);
  // The pointed arch in front of it, dark inside, with a carved door.
  const aw = pw * 0.62;
  const ah = ph * 0.74;
  const arch: Array<[number, number]> = [[-aw, 0.1]];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const s = t < 0.5 ? -1 : 1;
    const q = 1 - Math.abs(t * 2 - 1);
    arch.push([s * aw * (1 - q ** 1.9), ah * 0.62 + ah * 0.38 * Math.sin((q * Math.PI) / 2)]);
  }
  arch.push([aw, 0.1]);
  const shade: RGB = [0.5, 0.48, 0.45];
  for (let k = 1; k + 1 < arch.length; k++) base.tri(at(0, 0.1, f + 0.03), at(arch[k + 1][0], arch[k + 1][1], f + 0.03), at(arch[k][0], arch[k][1], f + 0.03), [[0, 0], [1, 1], [0, 1]], shade, TEX.plaster);
  for (let k = 0; k + 1 < arch.length; k++) base.bar(at(arch[k][0], arch[k][1], f + 0.05), at(arch[k + 1][0], arch[k + 1][1], f + 0.05), 0.13, [0.95, 0.9, 0.78], TEX.plaster, 5);
  base.quad(at(-1.3, 0.1, f + 0.06), at(1.3, 0.1, f + 0.06), at(1.3, 3.2, f + 0.06), at(-1.3, 3.2, f + 0.06), [0, 1, 0, 1], WHITE, TEX.door);
  // Tall windows round the hall
  const n = big ? 5 : 3;
  for (let k = 0; k < n; k++) {
    const u = (k - (n - 1) / 2) * ((2 * w) / n);
    const v = (k - (n - 1) / 2) * ((2 * d) / n);
    const y0 = 1.1;
    const y1 = big ? 5 : 3.4;
    if (Math.abs(u) > pw + 1) detail.quad(at(u - 0.8, y0, d + 0.05), at(u + 0.8, y0, d + 0.05), at(u + 0.8, y1, d + 0.05), at(u - 0.8, y1, d + 0.05), [0, 1, 0.1, 1], WHITE, TEX.windowNew, 0.8);
    detail.quad(at(w + 0.05, y0, v + 0.8), at(w + 0.05, y0, v - 0.8), at(w + 0.05, y1, v - 0.8), at(w + 0.05, y1, v + 0.8), [0, 1, 0.1, 1], WHITE, TEX.windowNew, 0.8);
    detail.quad(at(-w - 0.05, y0, v - 0.8), at(-w - 0.05, y0, v + 0.8), at(-w - 0.05, y1, v + 0.8), at(-w - 0.05, y1, v - 0.8), [0, 1, 0.1, 1], WHITE, TEX.windowNew, 0.8);
  }
  const R = big ? half * 0.42 : half * 0.46;
  const c = at(0, h + 0.45, -d * 0.1);
  lathe(base, c, [[R * 1.02, 0], [R * 1.02, R * 0.42]], 28, WHITE, TEX.girih, 10);
  dome(base, [c[0], c[1] + R * 0.42, c[2]], R);
  if (big) for (const u of [-1, 1]) dome(base, at(u * w * 0.72, h + 0.45, d * 0.55), R * 0.3);
  const towers = big ? [-1, 1] : [1];
  for (const u of towers) {
    const m = at(u * (w + 3.4), GROUND_Y, d + 1);
    minaret(base, m, big ? 25 : 15);
    block(m[0], m[2], 1.4, 1.4, 20, 0);
  }
  block(x, z, w + 0.2, d + 0.2, h, angle);
  const porch = at(0, 0, d + 1);
  block(porch[0], porch[2], pw, 1, ph, angle);
}

function bazaar(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, w: number, d: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  base.quad(at(-w, 0.075, d), at(w, 0.075, d), at(w, 0.075, -d), at(-w, 0.075, -d), [0, w / 1.5, 0, d / 1.5], [0.92, 0.9, 0.87], TEX.paving);
  // Four rows of roofed counters
  const rows = [-0.66, -0.22, 0.22, 0.66];
  const roofs: RGB[] = [[0.42, 0.58, 0.78], [0.66, 0.32, 0.26], [0.42, 0.58, 0.78], [0.46, 0.6, 0.46]];
  const goods: RGB[] = [[1.0, 0.32, 0.2], [1.15, 0.72, 0.16], [0.44, 0.66, 0.22], [0.7, 0.24, 0.4], [1.0, 0.88, 0.62], [0.88, 0.5, 0.2]];
  rows.forEach((r, i) => {
    const v = r * d;
    const x0 = -w * 0.86;
    const x1 = w * 0.86;
    const o = 3.1;
    for (const s of [1, -1])
      base.quad(at(s > 0 ? x0 : x1, 3.25, v + s * o), at(s > 0 ? x1 : x0, 3.25, v + s * o), at(s > 0 ? x1 : x0, 4.3, v), at(s > 0 ? x0 : x1, 4.3, v), [0, (x1 - x0) / 3, 0, o / 3], roofs[i], TEX.metalRoof);
    const n = 11;
    for (let k = 0; k <= n; k++) {
      const u = x0 + ((x1 - x0) * k) / n;
      for (const s of [1, -1]) base.bar(at(u, GROUND_Y, v + s * 2.7), at(u, 3.35, v + s * 2.7), 0.06, [0.7, 0.72, 0.74], TEX.metalRoof, 5);
      detail.bar(at(u, 3.32, v - 2.9), at(u, 3.32, v + 2.9), 0.045, [0.7, 0.72, 0.74], TEX.metalRoof, 4);
      if (k === n) continue;
      for (const s of [1, -1]) {
        const cu = u + (x1 - x0) / n / 2;
        const cv = v + s * 1.35;
        boxed(detail, cu, cv, 2.35, 0.5, GROUND_Y, 0.86, [0.8, 0.78, 0.74], TEX.concrete);
        // Heaps of fruit and vegetables
        for (let g = 0; g < 4; g++) {
          const c = goods[(k * 3 + g * 5 + i + (s > 0 ? 2 : 0)) % goods.length];
          const p = at(cu - 1.75 + g * 1.17, 0.86, cv);
          lathe(detail, p, [[0.48, 0], [0.44, 0.12], [0.3, 0.27], [0.1, 0.37], [0.0, 0.38]], 8, c, TEX.brick, 3);
        }
      }
    }
    for (const s of [1, -1]) {
      const c = at(0, 0, v + s * 1.35);
      block(c[0], c[2], (x1 - x0) / 2, 0.55, 1, angle);
    }
  });
  // Entrance arch with the board, on the side of the main road
  for (const u of [-5, 5]) {
    boxed(base, u, d + 0.5, 0.45, 0.45, GROUND_Y, 5.4, LIGHT, TEX.plaster);
    const c = at(u, 0, d + 0.5);
    block(c[0], c[2], 0.45, 0.45, 5, angle);
  }
  boxed(base, 0, d + 0.5, 5.45, 0.35, 4.5, 6.1, LIGHT, TEX.plaster);
  for (const s of [1, -1]) {
    const f = d + 0.5 + s * 0.38;
    base.quad(at(-4 * s, 4.75, f), at(4 * s, 4.75, f), at(4 * s, 5.85, f), at(-4 * s, 5.85, f), [0, 1, 2 / 8, 3 / 8], WHITE, TEX.boards, 1);
  }
}

function teahouse(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  boxed(base, 0, 0, 8.4, 7.4, GROUND_Y, 0.42, [0.95, 0.9, 0.84], TEX.brick, 2);
  boxed(base, 0, -5, 7.6, 2, 0.42, 3.9, [1.0, 0.93, 0.8], TEX.plaster);
  const c = at(0, 0, -5);
  block(c[0], c[2], 7.6, 2, 4, angle);
  for (const u of [-4.6, 4.6]) detail.quad(at(u - 1.4, 1.2, -2.95), at(u + 1.4, 1.2, -2.95), at(u + 1.4, 3, -2.95), at(u - 1.4, 3, -2.95), [0, 1, 0, 1], WHITE, TEX.windowOld, 1);
  detail.quad(at(-0.8, 0.42, -2.95), at(0.8, 0.42, -2.95), at(0.8, 2.8, -2.95), at(-0.8, 2.8, -2.95), [0, 1, 0, 1], WHITE, TEX.door);
  // Carved wooden columns and a deep veranda
  for (const u of [-7.4, -2.5, 2.5, 7.4]) {
    const p = at(u, 0.42, 6.4);
    lathe(base, p, [[0.24, 0], [0.24, 0.25], [0.12, 0.35], [0.2, 0.8], [0.13, 2.6], [0.12, 3.1], [0.3, 3.4]], 10, WOOD, TEX.plaster, 2);
    block(p[0], p[2], 0.2, 0.2, 3, angle);
  }
  boxed(base, 0, 6.4, 8.2, 0.16, 3.8, 4.1, WOOD, TEX.plaster);
  const eave = (s: number, y: number) => at(s * 8.9, y, 7.4);
  base.quad(eave(-1, 3.95), eave(1, 3.95), at(8.9, 5.3, -2), at(-8.9, 5.3, -2), [0, 6, 0, 3.2], [0.66, 0.34, 0.27], TEX.metalRoof);
  base.quad(at(8.9, 3.95, -7.6), at(-8.9, 3.95, -7.6), at(-8.9, 5.3, -2), at(8.9, 5.3, -2), [0, 6, 0, 2], [0.66, 0.34, 0.27], TEX.metalRoof);
  for (const s of [-1, 1]) base.tri(at(s * 7.6, 3.9, 7), at(s * 7.6, 3.9, -7), at(s * 7.6, 5.2, -2), [[0, 0], [4, 0], [2, 1]], [1.0, 0.93, 0.8], TEX.plaster);
  detail.quad(at(-2.6, 4.1, 6.6), at(2.6, 4.1, 6.6), at(2.6, 4.85, 6.6), at(-2.6, 4.85, 6.6), [0, 1, 4 / 8, 5 / 8], WHITE, TEX.boards, 1);
  // Tapchans: low wooden platforms with bright quilts and a small table
  for (const [u, v] of [[-5, 1], [0, 1.4], [5, 1], [-5, 4.4], [5, 4.4]]) {
    boxed(detail, u, v, 1.3, 1.05, 0.78, 0.9, WOOD, TEX.plaster);
    for (const a of [-1.2, 1.2]) for (const b of [-0.95, 0.95]) detail.bar(at(u + a, 0.42, v + b), at(u + a, a < 0 ? 1.35 : 0.8, v + b), 0.05, WOOD, TEX.plaster, 5);
    boxed(detail, u, v, 1.2, 0.95, 0.9, 0.97, (u + v) % 2 < 1 ? [0.86, 0.2, 0.24] : [0.2, 0.36, 0.66], TEX.plaster);
    boxed(detail, u, v, 0.42, 0.34, 1.02, 1.2, [0.62, 0.42, 0.26], TEX.plaster);
    const c1 = at(u, 0, v);
    block(c1[0], c1[2], 1.3, 1.05, 1, angle);
  }
}

function busStop(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  const blue: RGB = [0.28, 0.46, 0.7];
  boxed(base, 0, 0, 2.7, 1.1, GROUND_Y, 0.17, WHITE, TEX.paving);
  for (const u of [-2.4, 2.4]) for (const v of [-0.85, 0.7]) base.bar(at(u, 0.17, v), at(u, 2.5, v), 0.05, blue, TEX.metalRoof, 5);
  base.quad(at(-2.8, 2.4, 1.25), at(2.8, 2.4, 1.25), at(2.8, 2.66, -1.1), at(-2.8, 2.66, -1.1), [0, 2, 0, 1], blue, TEX.metalRoof);
  detail.quad(at(-2.4, 0.5, -0.87), at(2.4, 0.5, -0.87), at(2.4, 2.35, -0.87), at(-2.4, 2.35, -0.87), [0.1, 0.45, 0.3, 0.7], [0.9, 1, 1.05], TEX.shopfront);
  boxed(detail, 0, -0.5, 1.9, 0.2, 0.55, 0.62, WOOD, TEX.plaster);
  for (const u of [-1.6, 1.6]) detail.bar(at(u, 0.17, -0.5), at(u, 0.56, -0.5), 0.05, blue, TEX.metalRoof, 4);
  const c = at(0, 0, -0.7);
  block(c[0], c[2], 2.5, 0.35, 2.4, angle);
  const s = at(3.4, 0, 0.8);
  const f = at(1, 0, 0);
  const o = at(0, 0, 0);
  addRoadSign(detail, s[0], s[2], f[0] - o[0], f[2] - o[2], 6);
}

/** Boxes that the hand-made places add to the walls, and what to draw in each tile. */
export function landmarks(data: TownData): { draw: Map<string, Draw[]>; solids: CollisionBox[] } {
  const draw = new Map<string, Draw[]>();
  const solids: CollisionBox[] = [];
  const add = (x: number, z: number, make: (base: MeshBuffer, detail: MeshBuffer, block: Block) => void) => {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    make(new MeshBuffer(), new MeshBuffer(), (bx, bz, hx, hz, h, a) => solids.push([bx - hx, bz - hz, bx + hx, bz + hz, 0, h, a]));
    const list = draw.get(key) ?? [];
    list.push((base, detail) => make(base, detail, () => undefined));
    draw.set(key, list);
  };
  data.place.mosque.forEach(([x, z, area], i) => {
    if (i === 2) return; // two halves of the same building in the open data
    add(x, z, (b, d, block) => mosque(b, d, x, z, i === 0 ? 1.5 : -0.1, Math.sqrt(area) / 2 + (i === 0 ? 0 : 2), i === 0, block));
  });
  const [bx, bz, ba, bw, bd] = data.place.hand.bazaar;
  add(bx, bz, (b, d, block) => bazaar(b, d, bx, bz, ba, bw, bd - 2, block));
  const [tx, tz, ta] = data.place.hand.teahouse;
  add(tx, tz, (b, d, block) => teahouse(b, d, tx, tz, ta, block));
  return { draw, solids };
}

export { busStop };
