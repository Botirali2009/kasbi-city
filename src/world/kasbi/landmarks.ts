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

/** Two-sided roof on posts: `along` is the direction of the ridge. */
function canopy(base: MeshBuffer, at: (u: number, y: number, v: number) => P3, along: 'u' | 'v', c: [number, number], half: number, wide: number, eave: number, rise: number, color: RGB): void {
  const p = (l: number, y: number, w: number): P3 => (along === 'u' ? at(c[0] + l, y, c[1] + w) : at(c[0] - w, y, c[1] + l));
  const slope = Math.hypot(wide, rise) / 3;
  for (const s of [1, -1]) {
    base.quad(p(-s * half, eave, s * wide), p(s * half, eave, s * wide), p(s * half, eave + rise, 0), p(-s * half, eave + rise, 0), [0, (2 * half) / 3, 0, slope], color, TEX.metalRoof);
    // Light sheets below, so that the shade under the roof stays bright.
    base.quad(p(s * half, eave - 0.05, s * wide), p(-s * half, eave - 0.05, s * wide), p(-s * half, eave + rise - 0.06, 0), p(s * half, eave + rise - 0.06, 0), [0, (2 * half) / 3, 0, slope], [2.1, 2.15, 2.1], TEX.metalRoof);
    base.tri(p(s * half, eave, s * wide), p(s * half, eave, -s * wide), p(s * half, eave + rise, 0), [[0, 0], [wide / 1.5, 0], [wide / 3, rise / 3]], color, TEX.metalRoof);
    base.bar(p(-half, eave, s * wide), p(half, eave, s * wide), 0.09, [0.8, 0.82, 0.82], TEX.metalRoof, 4);
  }
}

/** Entrance arch with a name board, readable from both sides. */
function portal(base: MeshBuffer, at: (u: number, y: number, v: number) => P3, u: number, v: number, wide: number, high: number, row: number, layer: number, facing: 'u' | 'v', angle: number, block: Block): void {
  const p = (l: number, y: number, o: number): P3 => (facing === 'v' ? at(u + l, y, v + o) : at(u + o, y, v - l));
  const box = (l: number, hl: number, ho: number, y0: number, y1: number) => {
    const q = (a: number, b: number, e: number, f: number) => base.quad(p(a, y0, b), p(e, y0, f), p(e, y1, f), p(a, y1, b), [0, Math.hypot(e - a, f - b) / 3, 0, (y1 - y0) / 3], LIGHT, TEX.plaster);
    q(l - hl, ho, l + hl, ho);
    q(l + hl, ho, l + hl, -ho);
    q(l + hl, -ho, l - hl, -ho);
    q(l - hl, -ho, l - hl, ho);
    base.quad(p(l - hl, y1, ho), p(l + hl, y1, ho), p(l + hl, y1, -ho), p(l - hl, y1, -ho), [0, hl, 0, ho], LIGHT, TEX.plaster);
  };
  for (const s of [-1, 1]) {
    box(s * wide, 0.5, 0.5, GROUND_Y, high);
    const c = p(s * wide, 0, 0);
    block(c[0], c[2], 0.5, 0.5, high, angle);
  }
  box(0, wide + 0.8, 0.42, high - 0.2, high + 1.9);
  const hw = Math.min(wide * 0.92, 6.2);
  for (const s of [1, -1])
    base.quad(p(-hw * s, high + 0.85 - hw / 8, s * 0.46), p(hw * s, high + 0.85 - hw / 8, s * 0.46), p(hw * s, high + 0.85 + hw / 8, s * 0.46), p(-hw * s, high + 0.85 + hw / 8, s * 0.46), [0, 1, (7 - row) / 8, (8 - row) / 8], WHITE, layer, 1);
}

/** Metal letters, tinted glass and windows of the front layer, 1024 px: x, y from the top. */
const cell = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => [x0 / 1024, x1 / 1024, 1 - y1 / 1024, 1 - y0 / 1024];
const BLUE_GLASS = cell(0, 768, 256, 1024);
const SCHOOL_WINDOW = cell(257, 769, 511, 1023);
const EMBLEM = cell(516, 772, 764, 1020);
const DARK_GLASS = cell(770, 770, 1022, 1022);

/** The specialised school after its photograph: a white drum on four columns over the entrance, blue glass, orange panels. */
function school(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  const cream: RGB = [1.02, 0.98, 0.9];
  const grey: RGB = [0.62, 0.62, 0.63];
  const orange: RGB = [1.0, 0.5, 0.26];
  const plinth: RGB = [0.36, 0.36, 0.38];
  const mid = -5.7;
  const front = 18.7;
  const top = 11.3;
  const line: Array<[number, number]> = [[-65, 19.5], [-46, 19.5], [-46, 13], [-40, 13], [-40, front], [28.6, front], [28.6, 14.5], [44, 14.5], [44, 19.5], [63, 19.5], [63, -12.5], [44, -12.5], [44, 5.5], [28.6, 5.5], [28.6, 1.9], [1.7, 1.9], [1.7, -17], [-14.7, -17], [-14.7, 1.9], [-40, 1.9], [-40, 7], [-46, 7], [-46, -12.5], [-65, -12.5]];
  line.forEach(([u0, v0], i) => {
    const [u1, v1] = line[(i + 1) % line.length];
    const len = Math.hypot(u1 - u0, v1 - v0);
    const du = (u1 - u0) / len;
    const dv = (v1 - v0) / len;
    // t along the wall, o out of it
    const p = (t: number, y: number, o: number): P3 => at(u0 + du * t - dv * o, y, v0 + dv * t + du * o);
    const panel = (m: MeshBuffer, a: number, b: number, y0: number, y1: number, o: number, uv: [number, number, number, number], color: RGB, layer: number, glow = 0) => m.quad(p(a, y0, o), p(b, y0, o), p(b, y1, o), p(a, y1, o), uv, color, layer, glow);
    panel(base, 0, len, GROUND_Y, top, 0, [0, len / 3, 0, top / 3], cream, TEX.plaster);
    panel(base, 0, len, GROUND_Y, 0.85, 0.05, [0, len / 3, 0, 0.3], plinth, TEX.concrete);
    panel(base, -0.18, len + 0.18, top - 0.75, top, 0.18, [0, len / 3, 0, 0.25], [1.12, 1.1, 1.06], TEX.plaster);
    base.quad(p(-0.18, top, 0.18), p(len + 0.18, top, 0.18), p(len, top, -0.3), p(0, top, -0.3), [0, len / 3, 0, 0.2], [1.1, 1.08, 1.04], TEX.plaster);
    base.quad(p(len + 0.18, top - 0.75, 0.18), p(-0.18, top - 0.75, 0.18), p(0, top - 0.75, 0), p(len, top - 0.75, 0), [0, len / 3, 0, 0.1], [0.7, 0.68, 0.64], TEX.plaster);
    if (len < 5) return;
    const n = Math.max(1, Math.floor((len - 1) / 3.15));
    const gap = len / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * gap;
      const off = i === 4 ? Math.abs(u0 + t - mid) : 99;
      if (off < 5.1) continue;
      const by = off < 9;
      // Panels between the floors run down in a stripe behind the windows.
      panel(base, t - 0.95, t + 0.95, 0.95, 10.3, 0.04, [0, 0.6, 0, 3], by ? orange : grey, TEX.plaster);
      for (const y of [1.35, 4.75, 8.1]) {
        panel(base, t - 0.92, t + 0.92, y, y + 1.95, 0.09, SCHOOL_WINDOW, WHITE, TEX.front, 0.9);
        panel(detail, t - 1.05, t + 1.05, y - 0.1, y, 0.2, [0, 0.5, 0, 0.03], WHITE, TEX.plaster);
      }
    }
    // Rain pipes at the corners
    if (i === 4) for (const t of [0.5, len - 0.5]) detail.bar(p(t, 0.2, 0.12), p(t, top - 0.75, 0.12), 0.06, [0.3, 0.3, 0.32], TEX.metalRoof, 5);
  });
  const parts: Array<[number, number, number, number]> = [[-55.5, 3.5, 9.5, 16], [-43, 10, 3, 3], [mid, 10.3, 34.3, 8.4], [-6.5, -7.55, 8.2, 9.45], [36.3, 10, 7.7, 4.5], [53.5, 3.5, 9.5, 16]];
  for (const [u, v, w, d] of parts) {
    base.quad(at(u - w, top - 0.35, v + d), at(u + w, top - 0.35, v + d), at(u + w, top - 0.35, v - d), at(u - w, top - 0.35, v - d), [0, (2 * w) / 3, 0, (2 * d) / 3], [0.86, 0.86, 0.85], TEX.concrete);
    const c = at(u, 0, v);
    block(c[0], c[2], w, d, top, angle);
  }
  // Solar panels on the right-hand side of the roof
  for (let k = 0; k < 8; k++) {
    const u = 8 + k * 2.3;
    detail.quad(at(u, top, 17.2), at(u + 2.15, top, 17.2), at(u + 2.15, top + 1.1, 14.4), at(u, top + 1.1, 14.4), DARK_GLASS, [0.5, 0.62, 0.95], TEX.front);
  }

  // Entrance: grey wall, three tall blue windows, emblem, doors
  const f = front + 0.12;
  const flat = (u0: number, u1: number, y0: number, y1: number, o: number, uv: [number, number, number, number], color: RGB, layer: number, glow = 0) => base.quad(at(u0, y0, f + o), at(u1, y0, f + o), at(u1, y1, f + o), at(u0, y1, f + o), uv, color, layer, glow);
  flat(mid - 5, mid + 5, 0.85, 10.6, 0, [0, 3.3, 0, 3.2], [0.72, 0.73, 0.75], TEX.plaster);
  for (const s of [-1, 0, 1]) {
    const u = mid + s * 3;
    // Upper two floors of glass, one tile per 1.6 m
    for (let k = 0; k < 4; k++) flat(u - 0.85, u + 0.85, 4 + k * 1.6, 5.6 + k * 1.6, 0.05, BLUE_GLASS, WHITE, TEX.front, 0.8);
    flat(u - 0.85, u + 0.85, s ? 1.3 : 0.9, 3.4, 0.05, s ? BLUE_GLASS : SCHOOL_WINDOW, WHITE, TEX.front, 1);
  }
  flat(mid - 0.75, mid + 0.75, 7.6, 9.1, 0.12, EMBLEM, WHITE, TEX.front, 0.3);
  for (const s of [-1, 1]) flat(mid + s * 1.5 - 0.35, mid + s * 1.5 + 0.35, 2, 3, 0.05, [0.1, 0.2, 0.1, 0.2], [0.24, 0.2, 0.14], TEX.plaster);

  // The drum: a wide band round a disc, letters on the half that looks at the yard
  const R = 5.7;
  const cv = front + 1.1;
  const n = 40;
  const ring = (t: number, r: number, y: number): P3 => at(mid + Math.sin(t) * r, y, cv + Math.cos(t) * r);
  const from = -Math.PI * 0.56;
  const span = Math.PI * 1.12;
  const letters = cell(0, 0, 1024, 256);
  for (let k = 0; k < n; k++) {
    const a = from + (span * k) / n;
    const b = from + (span * (k + 1)) / n;
    // The words fill the part of the band that is seen from the yard.
    const u = (q: number) => Math.min(0.995, Math.max(0.005, 0.5 + q / (Math.PI * 0.7)));
    base.quad(ring(a, R, 9.3), ring(b, R, 9.3), ring(b, R, 13.1), ring(a, R, 13.1), [u(a), u(b), letters[2], letters[3]], [1.05, 1.05, 1.05], TEX.front, 1);
    base.quad(ring(a, R + 0.2, 13.1), ring(b, R + 0.2, 13.1), ring(b, R + 0.2, 13.45), ring(a, R + 0.2, 13.45), [0, 0.3, 0, 0.1], [1.15, 1.15, 1.15], TEX.plaster);
    base.tri(ring(b, R + 0.2, 13.1), ring(a, R + 0.2, 13.1), at(mid, 13.1, cv), [[0, 0], [0.3, 0], [0.1, 1]], [0.8, 0.8, 0.8], TEX.plaster);
    base.tri(ring(a, R + 0.2, 13.45), ring(b, R + 0.2, 13.45), at(mid, 13.45, cv), [[0, 0], [0.3, 0], [0.1, 1]], [0.9, 0.9, 0.9], TEX.concrete);
    base.tri(ring(b, R, 9.3), ring(a, R, 9.3), at(mid, 9.3, cv), [[0, 0], [0.3, 0], [0.1, 1]], [0.86, 0.86, 0.87], TEX.plaster);
  }
  boxed(base, mid, 15.5, 5.1, 3.2, top - 0.4, 13.1, [1.05, 1.05, 1.05], TEX.plaster);
  for (const t of [-1.25, -0.62, 0.62, 1.25]) {
    const c = ring(t, R - 0.5, 0.6);
    lathe(base, c, [[0.36, 0], [0.36, 0.12], [0.27, 0.16], [0.27, 8.7]], 14, [1.12, 1.12, 1.12], TEX.plaster, 1);
  }
  // Landing, steps in the middle and a ramp with a rail on both sides
  boxed(base, mid, front + 3.4, 6.4, 3.4, GROUND_Y, 0.6, [0.86, 0.85, 0.83], TEX.paving);
  for (let k = 0; k < 3; k++) boxed(base, mid, front + 6.8 + 0.2 + k * 0.4, 4.2, 0.2, GROUND_Y, 0.45 - k * 0.15, [0.95, 0.94, 0.92], TEX.concrete);
  const deck = at(mid, 0, front + 3.6);
  block(deck[0], deck[2], 6.4, 3.6, 0.6, angle);
  for (const s of [-1, 1]) {
    for (const y of [1.05, 1.5]) detail.bar(at(mid + s * 6.4, y, front + 0.3), at(mid + s * 6.4, y, front + 6.7), 0.03, [0.9, 0.92, 0.95], TEX.metalRoof, 4);
    for (const y of [1.05, 1.5]) detail.bar(at(mid + s * 6.4, y, front + 6.7), at(mid + s * 4.3, y, front + 6.7), 0.03, [0.9, 0.92, 0.95], TEX.metalRoof, 4);
    for (const v of [0.3, 2.4, 4.6, 6.7]) detail.bar(at(mid + s * 6.4, 0.6, front + v), at(mid + s * 6.4, 1.5, front + v), 0.03, [0.9, 0.92, 0.95], TEX.metalRoof, 4);
    // Benches under the trees
    const bu = mid + s * 13;
    boxed(detail, bu, front + 7.5, 1, 0.24, 0.42, 0.5, [0.62, 0.16, 0.14], TEX.plaster);
    for (const e of [-0.8, 0.8]) detail.bar(at(bu + e, 0.05, front + 7.5), at(bu + e, 0.44, front + 7.5), 0.04, [0.2, 0.2, 0.2], TEX.metalRoof, 4);
  }
  // White lines where the classes stand in the morning
  for (const u of [mid - 4.5, mid + 4.5]) detail.quad(at(u - 0.06, 0.1, front + 32), at(u + 0.06, 0.1, front + 32), at(u + 0.06, 0.1, front + 9), at(u - 0.06, 0.1, front + 9), [0, 0.1, 0, 0.1], [1.15, 1.15, 1.15], TEX.plaster);
}

/** Two-storey row of shops along the street side of the market, with the open gate in the middle. */
function bazaarFront(base: MeshBuffer, detail: MeshBuffer, at: (u: number, y: number, v: number) => P3, boxed: ReturnType<typeof site>['boxed'], w: number, d: number, angle: number, block: Block): void {
  const v = d - 6.5;
  const deep = 5.5;
  const f = v + deep;
  const pale: RGB = [1.08, 1.08, 1.08];
  const green: RGB = [0.2, 0.5, 0.4];
  const gate = 5;
  for (const s of [-1, 1]) {
    const c = s * (gate + (w - gate) / 2);
    const h = (w - gate) / 2;
    boxed(base, c, v, h, deep, GROUND_Y, 7.2, pale, TEX.plaster);
    boxed(base, c, v, h + 0.25, deep + 0.5, 7.2, 7.55, green, TEX.metalRoof);
    boxed(base, c, v, h + 0.1, deep + 0.7, 3.35, 3.85, pale, TEX.plaster);
    const p = at(c, 0, v);
    block(p[0], p[2], h, deep, 7.2, angle);
    const n = 9;
    const step = (2 * h) / n;
    for (let k = 0; k < n; k++) {
      const u = c - h + (k + 0.5) * step;
      for (const side of [1, -1]) {
        const o = v + side * (deep + 0.05);
        const quad = (hw: number, y0: number, y1: number, uv: [number, number, number, number], layer: number, glow: number) => base.quad(at(u - side * hw, y0, o), at(u + side * hw, y0, o), at(u + side * hw, y1, o), at(u - side * hw, y1, o), uv, WHITE, layer, glow);
        quad(step / 2 - 0.25, 0.15, 3.1, [0, 1, 0, 1], TEX.shopfront, 1);
        quad(step / 2, 4, 6.2, DARK_GLASS, TEX.front, 0.4);
      }
    }
  }
  // The bridge over the gate and its pairs of columns
  boxed(base, 0, v, gate + 0.4, deep, 6.4, 8.7, pale, TEX.plaster);
  base.quad(at(gate, 6.38, v + deep), at(-gate, 6.38, v + deep), at(-gate, 6.38, v - deep), at(gate, 6.38, v - deep), [0, 3, 0, 3], [0.85, 0.85, 0.85], TEX.plaster);
  boxed(base, 0, v, gate + 0.7, deep + 0.4, 8.7, 9.05, green, TEX.metalRoof);
  for (const u of [-gate + 0.5, -gate + 1.7, gate - 1.7, gate - 0.5]) {
    for (const e of [-1, 1]) {
      boxed(base, u, v + e * (deep - 0.4), 0.22, 0.22, GROUND_Y, 6.4, pale, TEX.plaster);
      const p = at(u, 0, v + e * (deep - 0.4));
      block(p[0], p[2], 0.22, 0.22, 6.4, angle);
    }
  }
  const word = (i: number, u: number, y: number, hw: number, o: number) => detail.quad(at(u - hw, y - hw * 0.375, o), at(u + hw, y - hw * 0.375, o), at(u + hw, y + hw * 0.375, o), at(u - hw, y + hw * 0.375, o), cell(i * 341 + 4, 262, i * 341 + 337, 378), WHITE, TEX.front, 1);
  word(0, -gate - 7, 6.9, 2.4, f + 0.56);
  word(1, 0, 7.6, 2.6, f + 0.08);
  word(2, gate + 7, 6.9, 2.4, f + 0.56);
}

/** Porch of school no. 1: a white gable with a red rim on six columns. */
function porch(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  const red: RGB = [0.72, 0.2, 0.2];
  const w = 7.6;
  boxed(base, 0, 1.7, w, 1.9, GROUND_Y, 0.4, [0.85, 0.84, 0.82], TEX.concrete);
  for (const u of [-6.9, -2.6, 2.6, 6.9]) {
    boxed(base, u, 3, 0.17, 0.17, 0.4, 1, red, TEX.plaster);
    boxed(base, u, 3, 0.16, 0.16, 1, 4, [1.1, 1.1, 1.1], TEX.plaster, 3, false);
    const c = at(u, 0, 3);
    block(c[0], c[2], 0.2, 0.2, 4, angle);
  }
  boxed(base, 0, 1.7, w, 1.9, 4, 4.3, red, TEX.plaster);
  base.quad(at(w, 3.98, 3.6), at(-w, 3.98, 3.6), at(-w, 3.98, -0.2), at(w, 3.98, -0.2), [0, 4, 0, 1], [0.95, 0.95, 0.95], TEX.plaster);
  base.tri(at(-w, 4.3, 3.55), at(w, 4.3, 3.55), at(0, 7, 3.55), [[0, 0], [5, 0], [2.5, 1]], [1.08, 1.09, 1.08], TEX.plaster);
  for (const s of [-1, 1]) {
    base.bar(at(s * (w + 0.3), 4.25, 3.6), at(0, 7.1, 3.6), 0.14, red, TEX.plaster, 5);
    const q = [at(s * (w + 0.3), 4.25, 3.7), at(0, 7.1, 3.7), at(0, 7.1, -0.3), at(s * (w + 0.3), 4.25, -0.3)];
    if (s < 0) base.quad(q[0], q[1], q[2], q[3], [0, 3, 0, 1.3], [0.7, 0.7, 0.7], TEX.slate);
    else base.quad(q[1], q[0], q[3], q[2], [0, 3, 0, 1.3], [0.7, 0.7, 0.7], TEX.slate);
  }
  const word = cell(170, 516, 854, 636);
  detail.quad(at(-2.7, 4.65, 3.62), at(2.7, 4.65, 3.62), at(2.7, 5.6, 3.62), at(-2.7, 5.6, 3.62), word, WHITE, TEX.front, 1);
  detail.quad(at(-0.9, 0.4, 0.06), at(0.9, 0.4, 0.06), at(0.9, 2.7, 0.06), at(-0.9, 2.7, 0.06), [0, 1, 0, 1], [1.2, 1.2, 1.2], TEX.windowNew, 0.8);
  const c = at(0, 0, 1.7);
  block(c[0], c[2], w, 1.9, 0.4, angle);
}

/** Iron fence posts with round white lamps in front of the hospital. */
function globes(detail: MeshBuffer, x0: number, x1: number, z: number, n: number): void {
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    detail.bar([x, 0.05, z], [x, 2.35, z], 0.05, [0.12, 0.12, 0.13], TEX.metalRoof, 5);
    lathe(detail, [x, 2.55, z], [[0.02, -0.22], [0.15, -0.16], [0.22, 0], [0.15, 0.16], [0.01, 0.22]], 10, [1.3, 1.3, 1.25], TEX.plaster);
  }
}

/** The covered market: a green roof all round, a yard with shops, and a closed hall in the middle. */
function bazaar(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, angle: number, w: number, d: number, block: Block): void {
  const { at, boxed } = site(x, z, angle);
  const green: RGB = [0.3, 0.6, 0.54];
  const steel: RGB = [0.7, 0.72, 0.74];
  const goods: RGB[] = [[1.0, 0.32, 0.2], [1.15, 0.72, 0.16], [0.44, 0.66, 0.22], [0.7, 0.24, 0.4], [1.0, 0.88, 0.62], [0.88, 0.5, 0.2]];
  base.quad(at(-w, 0.075, d), at(w, 0.075, d), at(w, 0.075, -d), at(-w, 0.075, -d), [0, w / 1.5, 0, d / 1.5], [0.92, 0.9, 0.87], TEX.paving);
  const ring = 10;
  const wings: Array<['u' | 'v', number, number, number, number]> = [
    ['v', -(w - ring), 0, d, 0],
    ['v', w - ring, 0, d, 1],
    ['u', 0, -(d - ring), w - 2 * ring, 3],
  ];
  for (const [along, cu, cv, half, i] of wings) {
    canopy(base, at, along, [cu, cv], half, ring, 4.3, 1.9, green);
    const n = Math.round((2 * half) / 7.6);
    const step = (2 * half) / n;
    const spot = (l: number, o: number): [number, number] => (along === 'v' ? [cu - o, cv + l] : [cu + l, cv + o]);
    for (let k = 0; k <= n; k++) {
      const l = -half + 0.2 + ((2 * half - 0.4) * k) / n;
      for (const s of [1, -1]) {
        const [u, v] = spot(l, s * (ring - 0.5));
        base.bar(at(u, GROUND_Y, v), at(u, 4.4, v), 0.09, steel, TEX.metalRoof, 5);
        const c = at(u, 0, v);
        block(c[0], c[2], 0.12, 0.12, 4, angle);
      }
      const [a, b] = [spot(l, ring - 0.5), spot(l, 0.5 - ring)];
      detail.bar(at(a[0], 4.3, a[1]), at(b[0], 4.3, b[1]), 0.06, steel, TEX.metalRoof, 4);
      if (k === n) continue;
      for (const o of [-4.2, 4.2]) {
        // The way in stays free on every side.
        if (Math.abs(-half + (k + 0.5) * step) < step * 0.6) continue;
        const [u, v] = spot(-half + (k + 0.5) * step, o);
        const [hu, hv] = along === 'v' ? [0.55, 2.8] : [2.8, 0.55];
        boxed(detail, u, v, hu, hv, GROUND_Y, 0.86, [0.8, 0.78, 0.74], TEX.concrete);
        const c = at(u, 0, v);
        block(c[0], c[2], hu, hv, 1, angle);
        for (let g = 0; g < 4; g++) {
          const t = -2.1 + g * 1.4;
          lathe(detail, along === 'v' ? at(u, 0.86, v + t) : at(u + t, 0.86, v), [[0.5, 0], [0.46, 0.12], [0.3, 0.27], [0.0, 0.38]], 7, goods[(k * 3 + g * 5 + i * 2 + (o > 0 ? 2 : 0)) % goods.length], TEX.brick, 3);
        }
      }
    }
  }
  const front = (u: number, v: number, s: number, layer: number, wide: number, y1: number, glow: number) =>
    detail.quad(at(u, GROUND_Y, v + (wide / 2) * s), at(u, GROUND_Y, v - (wide / 2) * s), at(u, y1, v - (wide / 2) * s), at(u, y1, v + (wide / 2) * s), [0, 1, 0, 1], WHITE, layer, glow);
  // Shops in the yard, doors towards the hall
  for (const s of [-1, 1]) {
    boxed(base, s * 18.6, -4, 2.6, 46, GROUND_Y, 3.1, [0.95, 0.95, 0.93], TEX.plaster);
    const c = at(s * 18.6, 0, -4);
    block(c[0], c[2], 2.6, 46, 3, angle);
    for (let k = 0; k < 23; k++) front(s * 15.96, -48 + k * 4, -s, k % 3 === 1 ? TEX.shopfront : k % 2 ? TEX.gateGreen : TEX.gateBrown, 3.1, 2.7, k % 3 === 1 ? 0.8 : 0);
  }
  // The hall
  boxed(base, 0, 0, 7.6, 34, GROUND_Y, 4.6, LIGHT, TEX.plaster);
  canopy(base, at, 'v', [0, 0], 34.6, 8.3, 4.6, 2.2, [0.12, 0.36, 0.33]);
  const h = at(0, 0, 0);
  block(h[0], h[2], 7.6, 34, 5, angle);
  for (const s of [-1, 1]) for (let k = 0; k < 15; k++) front(s * 7.66, -30.8 + k * 4.4, s, TEX.shopfront, 3.8, 3, 0.9);
  bazaarFront(base, detail, at, boxed, w, d, angle, block);
  portal(base, at, w + 0.6, 0, 5.4, 6.4, 5, TEX.boards, 'u', angle, block);
}

/** Running track, steps for the spectators and goals round a pitch that lies in the ground layer. */
function stadium(base: MeshBuffer, detail: MeshBuffer, x: number, z: number, rx: number, rz: number, k: number, steps: number, block: Block): void {
  const n = 64;
  const e = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / k);
  const p = (i: number, grow: number, y: number): P3 => {
    const t = (i / n) * Math.PI * 2;
    return [x + (rx + grow) * e(Math.sin(t)), y, z + (rz + grow) * e(Math.cos(t))];
  };
  const seat: RGB[] = [[0.92, 0.92, 0.9], [0.4, 0.58, 0.82]];
  // The gap for the gate looks north, to the street.
  const open = (i: number) => Math.abs(i + 0.5 - n / 2) < 1.6;
  for (let i = 0; i < n; i++) {
    base.quad(p(i, 0.2, 0.09), p(i, 6.6, 0.09), p(i + 1, 6.6, 0.09), p(i + 1, 0.2, 0.09), [0, 2, 0, 1.4], [0.86, 0.42, 0.33], TEX.concrete);
    for (const g of [0.5, 2.5, 4.5, 6.4]) detail.quad(p(i, g, 0.1), p(i, g + 0.09, 0.1), p(i + 1, g + 0.09, 0.1), p(i + 1, g, 0.1), [0, 0.1, 0, 0.1], [1.2, 1.2, 1.2], TEX.plaster);
    if (open(i)) continue;
    const from = 7.4;
    for (let s = 0; s < steps; s++) {
      const y = 0.45 + s * 0.45;
      const a = from + s * 1.2;
      base.quad(p(i + 1, a, y - 0.45), p(i, a, y - 0.45), p(i, a, y), p(i + 1, a, y), [0, 2, 0, 0.15], [0.8, 0.8, 0.78], TEX.concrete);
      base.quad(p(i, a, y), p(i, a + 1.2, y), p(i + 1, a + 1.2, y), p(i + 1, a, y), [0, 0.4, 0, 2], seat[(s + (i >> 2)) & 1], TEX.concrete);
    }
    const top = from + steps * 1.2;
    base.quad(p(i, top, 0), p(i + 1, top, 0), p(i + 1, top, steps * 0.45 + 0.9), p(i, top, steps * 0.45 + 0.9), [0, 2, 0, 1], [0.9, 0.89, 0.86], TEX.plaster);
    base.quad(p(i + 1, top - 0.02, steps * 0.45), p(i, top - 0.02, steps * 0.45), p(i, top - 0.02, steps * 0.45 + 0.9), p(i + 1, top - 0.02, steps * 0.45 + 0.9), [0, 2, 0, 0.3], [0.9, 0.89, 0.86], TEX.plaster);
    const a = p(i, (from + top) / 2, 0);
    const b = p(i + 1, (from + top) / 2, 0);
    block((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[2] - a[2]) / 2, (steps * 1.2) / 2, steps * 0.45 + 0.9, Math.atan2(b[2] - a[2], b[0] - a[0]));
  }
  // Goals on the short sides and white lines
  const tall = rz > rx;
  const g = (l: number, y: number, o: number): P3 => (tall ? [x + o, y, z + l] : [x + l, y, z + o]);
  const L = (tall ? rz : rx) - 7;
  const W = (tall ? rx : rz) * 0.72;
  for (const s of [-1, 1]) {
    for (const o of [-3.66, 3.66]) detail.bar(g(s * L, GROUND_Y, o), g(s * L, 2.44, o), 0.06, [1.2, 1.2, 1.2], TEX.plaster, 6);
    detail.bar(g(s * L, 2.44, -3.66), g(s * L, 2.44, 3.66), 0.06, [1.2, 1.2, 1.2], TEX.plaster, 6);
  }
  const mark = (l0: number, o0: number, l1: number, o1: number) => {
    const q = [g(l0, 0.085, o0), g(l1, 0.085, o0), g(l1, 0.085, o1), g(l0, 0.085, o1)];
    detail.quad(q[0], q[1], q[2], q[3], [0, 0.1, 0, 0.1], [1.15, 1.15, 1.15], TEX.plaster);
  };
  for (const s of [-1, 1]) {
    mark(-L, s * W - 0.06, L, s * W + 0.06);
    mark(s * L - 0.06, -W, s * L + 0.06, W);
    mark(s * (L - 16) - 0.06, -16, s * (L - 16) + 0.06, 16);
    for (const o of [-16, 16]) mark(Math.min(s * L, s * (L - 16)), o - 0.06, Math.max(s * L, s * (L - 16)), o + 0.06);
  }
  mark(-0.06, -W, 0.06, W);
}

function fountain(base: MeshBuffer, x: number, z: number, r: number, block: Block): void {
  lathe(base, [x, 0, z], [[r, GROUND_Y], [r, 0.62], [r - 0.45, 0.62], [r - 0.45, 0.4]], 36, LIGHT, TEX.concrete, 14);
  lathe(base, [x, 0, z], [[r - 0.45, 0.48], [0.4, 0.48]], 36, WHITE, TEX.water, 1);
  lathe(base, [x, 0, z], [[0.9, 0.4], [0.5, 0.7], [0.35, 1.5], [r * 0.3, 1.75], [r * 0.32, 1.95], [r * 0.28, 1.85], [0.3, 1.8], [0.24, 2.7], [r * 0.15, 2.85], [r * 0.16, 3.0], [0, 2.95]], 20, LIGHT, TEX.plaster, 3);
  // Two boxes make an eight-cornered block.
  for (const a of [0, Math.PI / 4]) block(x, z, r * 0.93, r * 0.93 * 0.72, 0.7, a);
  for (const a of [Math.PI / 2, -Math.PI / 4]) block(x, z, r * 0.93, r * 0.93 * 0.72, 0.7, a);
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
  add(bx, bz, (b, d, block) => bazaar(b, d, bx, bz, ba, bw, bd, block));
  const [tx, tz, ta] = data.place.hand.teahouse;
  add(tx, tz, (b, d, block) => teahouse(b, d, tx, tz, ta, block));
  const hand = data.place.hand;
  add(hand.stadium[0], hand.stadium[1], (b, d, block) => {
    const [x, z] = hand.stadium;
    stadium(b, d, x, z, 48, 88, 2.6, 6, block);
    portal(b, site(x, z, Math.PI).at, 0, 106, 5, 5.4, 1, TEX.boards2, 'v', 0, block);
  });
  add(hand.stadium2[0], hand.stadium2[1], (b, d, block) => stadium(b, d, hand.stadium2[0], hand.stadium2[1], 52, 33, 3, 2, block));
  const [sx, sz, sa] = hand.school;
  add(sx, sz, (b, d, block) => school(b, d, sx, sz, sa, block));
  add(106.5, 410.3, (b, d, block) => porch(b, d, 106.5, 410.3, Math.PI / 2 + 0.087, block));
  add(1734, 272, (_, d) => globes(d, 1650, 1818, 272, 24));
  add(654, -228, (b, _, block) => fountain(b, 654, -228, 8, block));
  add(-11, 66, (b, _, block) => fountain(b, -11, 66, 5.5, block));
  add(1130, 92, (b, _, block) => fountain(b, 1130, 92, 6, block));
  add(1130, -113, (b, _, block) => portal(b, site(1130, -113, Math.PI).at, 0, 0, 10, 6.6, 2, TEX.boards2, 'v', 0, block));
  return { draw, solids };
}

export { busStop };
