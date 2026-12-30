import * as THREE from 'three';
import { BUILDING, GROUND, WALL, type Building, type TownTile, type Wall } from './kasbiData';
import { BULB, MeshBuffer, TEX, WHITE, piece, type Prop, type RGB } from './meshBuffer';
import { WARM, type Lamp } from './nightLight';
import { TRADES, box, bulb, face, outside, shopFace } from './stalls';

/** Every surface of the town is flat at this height, like the other maps. */
export const GROUND_Y = 0.06;
const WALK_Y = 0.15;
const WATER_Y = -0.42;

type P3 = [number, number, number];

const GROUND_LOOK: Record<number, { y: number; layer: number; size: number; color: RGB }> = {
  [GROUND.paved]: { y: GROUND_Y, layer: TEX.asphalt, size: 6, color: WHITE },
  [GROUND.dirt]: { y: GROUND_Y, layer: TEX.soil, size: 5, color: [0.86, 0.84, 0.82] },
  [GROUND.walk]: { y: WALK_Y, layer: TEX.paving, size: 3, color: WHITE },
  [GROUND.field]: { y: GROUND_Y, layer: TEX.field, size: 7, color: WHITE },
  [GROUND.orchard]: { y: GROUND_Y, layer: TEX.grass, size: 6, color: [0.86, 0.95, 0.76] },
  [GROUND.pitch]: { y: GROUND_Y, layer: TEX.field, size: 5, color: [0.92, 1.12, 0.92] },
  [GROUND.lawn]: { y: GROUND_Y, layer: TEX.field, size: 6, color: [0.98, 1.24, 0.86] },
  [GROUND.soil]: { y: GROUND_Y, layer: TEX.soil, size: 7, color: WHITE },
  [GROUND.apron]: { y: GROUND_Y, layer: TEX.paving, size: 4, color: [0.94, 0.92, 0.88] },
  [GROUND.water]: { y: WATER_Y, layer: TEX.water, size: 5, color: WHITE },
};

const PLASTER: RGB[] = [
  [1.0, 0.98, 0.93],
  [1.0, 0.94, 0.80],
  [0.98, 0.98, 0.98],
  [0.98, 0.88, 0.72],
  [0.82, 0.90, 0.95],
  [0.86, 0.93, 0.84],
  [0.96, 0.86, 0.80],
  [0.92, 0.89, 0.82],
];
const ROOF_PAINT: RGB[] = [
  [0.62, 0.30, 0.24],
  [0.42, 0.52, 0.44],
  [0.44, 0.56, 0.70],
  [0.88, 0.89, 0.90],
  [0.56, 0.38, 0.30],
];
const STEEL: RGB = [0.62, 0.64, 0.66];
const GAS_YELLOW: RGB = [1.15, 0.86, 0.22];

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

/** Places local (u, y, v) points of a building into the world. */
function frameOf(b: { x: number; z: number; angle: number }) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return (u: number, y: number, v: number): P3 => [b.x + u * c - v * s, y, b.z + u * s + v * c];
}

/** The four walls as seen from outside: left and right ends in local (u, v), and the outward direction. */
function sidesOf(w: number, d: number) {
  return [
    { a: [w, d], b: [w, -d], n: [1, 0], len: 2 * d },
    { a: [-w, -d], b: [-w, d], n: [-1, 0], len: 2 * d },
    { a: [-w, d], b: [w, d], n: [0, 1], len: 2 * w },
    { a: [w, -d], b: [-w, -d], n: [0, -1], len: 2 * w },
  ] as const;
}

function wallLook(b: Building, r: () => number): { layer: number; size: number; color: RGB } {
  const k = r();
  const shade = 0.88 + r() * 0.14;
  const tint = (c: RGB): RGB => [c[0] * shade, c[1] * shade, c[2] * shade];
  if (b.kind === BUILDING.shed) return k < 0.45 ? { layer: TEX.clay, size: 2.6, color: tint(WHITE) } : k < 0.8 ? { layer: TEX.brick, size: 2.2, color: tint(WHITE) } : { layer: TEX.plaster, size: 3, color: tint(PLASTER[7]) };
  if (b.kind === BUILDING.hall) return k < 0.5 ? { layer: TEX.plaster, size: 3, color: tint(PLASTER[7]) } : { layer: TEX.brick, size: 2.2, color: tint(WHITE) };
  if (b.kind === BUILDING.house && k < 0.24) return { layer: TEX.brick, size: 2.2, color: tint(WHITE) };
  if (b.kind === BUILDING.house && k < 0.38) return { layer: TEX.clay, size: 2.6, color: tint(WHITE) };
  return { layer: TEX.plaster, size: 3, color: tint(PLASTER[Math.floor(r() * PLASTER.length)]) };
}

function roofLook(kind: number, r: () => number): { layer: number; size: number; color: RGB } {
  if (kind !== BUILDING.hall && r() < 0.56) {
    const s = 0.8 + r() * 0.25;
    return { layer: TEX.slate, size: 4, color: [s, s, s * 0.98] };
  }
  const c = ROOF_PAINT[Math.floor(r() * ROOF_PAINT.length)];
  const s = 1 + r() * 0.35;
  return { layer: TEX.metalRoof, size: 3, color: [c[0] * s, c[1] * s, c[2] * s] };
}

/** Body and roof go to `base` (seen from far away), windows, doors and boards to `detail`. */
function addBuilding(base: MeshBuffer, detail: MeshBuffer, b: Building): void {
  if (b.kind === BUILDING.mosque || b.handmade) return; // built by hand in landmarks.ts
  const r = rng(b.seed + Math.round(b.x * 3 + b.z * 7));
  const at = frameOf(b);
  const look = wallLook(b, r);
  const office = b.kind === BUILDING.public;
  const shop = b.kind === BUILDING.shop;
  const sides = sidesOf(b.w, b.d);
  const h = b.h;
  const floors = Math.max(1, Math.round(h / 3.6));
  const officeTint: RGB = PLASTER[Math.floor(r() * 4)];
  for (const s of sides) {
    const A = at(s.a[0], GROUND_Y - 0.1, s.a[1]);
    const B = at(s.b[0], GROUND_Y - 0.1, s.b[1]);
    const C = at(s.b[0], h, s.b[1]);
    const D = at(s.a[0], h, s.a[1]);
    if (office && s.len > 4) {
      const n = Math.max(1, Math.round(s.len / 6.4));
      base.quad(A, B, C, D, [0, n, 0, floors], officeTint, TEX.office, 0.35 + r() * 0.65, 0.86);
    } else base.quad(A, B, C, D, [0, s.len / look.size, 0, h / look.size], look.color, look.layer, 0, 0.74);
  }

  // Roof
  const roof = b.redRoof ? { layer: TEX.metalRoof, size: 3, color: [0.96, 0.32, 0.26] as RGB } : roofLook(b.kind, r);
  const flat = shop || (b.kind === BUILDING.shed && r() < 0.35);
  if (flat) {
    const o = shop ? 0.12 : 0.25;
    const y = h + 0.02;
    base.quad(at(-b.w - o, y, b.d + o), at(b.w + o, y, b.d + o), at(b.w + o, y, -b.d - o), at(-b.w - o, y, -b.d - o), [0, b.w, 0, b.d], [0.8, 0.79, 0.77], TEX.concrete);
    for (const s of sidesOf(b.w + o, b.d + o)) base.quad(at(s.a[0], h - 0.22, s.a[1]), at(s.b[0], h - 0.22, s.b[1]), at(s.b[0], h + 0.03, s.b[1]), at(s.a[0], h + 0.03, s.a[1]), [0, s.len / 3, 0, 0.1], [0.92, 0.91, 0.89], TEX.concrete);
  } else {
    // Ridge along the longer side. Rotated houses keep their frame, only the roles of u and v swap.
    const long = b.w >= b.d;
    const L = long ? b.w : b.d;
    const W = long ? b.d : b.w;
    const p = (l: number, y: number, w: number): P3 => (long ? at(l, y, w) : at(-w, y, l));
    const o = 0.42;
    const lean = b.kind === BUILDING.shed || (W < 2.2 && b.kind === BUILDING.house);
    const rise = lean ? Math.min(0.7, W * 0.3) : Math.min(2.6, W * (b.kind === BUILDING.hall ? 0.26 : 0.4));
    const drop = (o * rise) / W;
    const hip = !lean && (office || r() < 0.4) ? Math.min(L * 0.8, W * 0.9) : 0;
    const ru = (2 * (L + o)) / roof.size;
    if (lean) {
      const slope = Math.hypot(2 * W + 2 * o, rise) / roof.size;
      base.quad(p(-L - o, h - 0.02, W + o), p(L + o, h - 0.02, W + o), p(L + o, h + rise, -W - o), p(-L - o, h + rise, -W - o), [0, ru, 0, slope], roof.color, roof.layer);
      base.quad(p(L, h, -W), p(-L, h, -W), p(-L, h + rise * 0.92, -W), p(L, h + rise * 0.92, -W), [0, (2 * L) / look.size, 0, 0.2], look.color, look.layer);
      for (const e of [1, -1]) base.tri(p(e * L, h, e * W), p(e * L, h, -e * W), p(e * L, h + rise * 0.9, -W), [[0, 0], [(2 * W) / look.size, 0], [W / look.size, 0.3]], look.color, look.layer);
    } else {
      const slope = Math.hypot(W + o, rise + drop) / roof.size;
      const hu = hip / roof.size;
      for (const e of [1, -1]) {
        const i = base.vertex(p(-e * (L + o), h - drop, e * (W + o)), normalOf(p, e, W, rise), 0, 0, roof.color, roof.layer);
        const n = normalOf(p, e, W, rise);
        base.vertex(p(e * (L + o), h - drop, e * (W + o)), n, ru, 0, roof.color, roof.layer);
        base.vertex(p(e * (L + o - hip), h + rise, 0), n, ru - hu, slope, roof.color, roof.layer);
        base.vertex(p(-e * (L + o - hip), h + rise, 0), n, hu, slope, roof.color, roof.layer);
        base.triangle(i, i + 1, i + 2);
        base.triangle(i, i + 2, i + 3);
        if (hip > 0) base.tri(p(e * (L + o), h - drop, e * (W + o)), p(e * (L + o), h - drop, -e * (W + o)), p(e * (L + o - hip), h + rise, 0), [[0, 0], [(2 * (W + o)) / roof.size, 0], [(W + o) / roof.size, slope]], roof.color, roof.layer);
        else base.tri(p(e * L, h, e * W), p(e * L, h, -e * W), p(e * L, h + rise, 0), [[0, 0], [(2 * W) / look.size, 0], [W / look.size, rise / look.size]], look.color, look.layer);
      }
    }
  }

  // Openings
  const lit = r() < 0.72 ? 0.45 + r() * 0.55 : 0;
  const out = 0.035;
  const place = (side: number, along: number, y0: number, w: number, hh: number, layer: number, uv: [number, number, number, number], color: RGB = WHITE, glow = lit, off = out) => {
    const s = sides[side];
    const len = s.len;
    const dx = (s.b[0] - s.a[0]) / len;
    const dz = (s.b[1] - s.a[1]) / len;
    const q = (t: number, y: number): P3 => at(s.a[0] + dx * t + s.n[0] * off, y, s.a[1] + dz * t + s.n[1] * off);
    detail.quad(q(along - w / 2, y0), q(along + w / 2, y0), q(along + w / 2, y0 + hh), q(along - w / 2, y0 + hh), uv, color, layer, glow);
  };
  const full: [number, number, number, number] = [0, 1, 0, 1];
  const wall = (side: number) => face(at, (sides[side].a[0] + sides[side].b[0]) / 2, (sides[side].a[1] + sides[side].b[1]) / 2, sides[side].n);
  if (shop) {
    shopRow(detail, b);
    return;
  }
  if (office) {
    const len = sides[b.front].len;
    place(b.front, len / 2, GROUND_Y, 2.2, 2.6, TEX.door, full, WHITE, 0, 0.06);
    const p = wall(b.front);
    box(detail, p, 0, 0.7, 1.7, 0.7, 2.85, 3.0, [0.86, 0.86, 0.85], TEX.concrete);
    box(detail, p, 0, 0.7, 1.7, 0.7, 0.04, 0.16, [0.86, 0.86, 0.85], TEX.concrete);
    for (const t of [-1.55, 1.55]) detail.bar(p(t, 0.1, 1.25), p(t, 2.85, 1.25), 0.06, [0.9, 0.9, 0.9], TEX.plaster, 6);
    bulb(detail, p, 0, 2.82, 0.8, 0);
    for (let i = 0; i < 4; i++) {
      const q = wall(i);
      const l = sides[i].len / 2;
      box(detail, q, 0, 0.03, l + 0.06, 0.03, GROUND_Y - 0.05, 0.55, [0.52, 0.48, 0.46], TEX.concrete);
      if (sides[i].len > 7 && r() < 0.6) detail.prop('aircon', q((r() - 0.5) * 2 * (l - 1), 3.55, 0.17), out4(q));
    }
    return;
  }
  if (b.kind === BUILDING.shed) {
    if (sides[b.front].len > 1.6) place(b.front, sides[b.front].len / 2, GROUND_Y, 0.95, 1.95, TEX.gateBrown, [0.52, 0.97, 0, 1], [0.9, 0.86, 0.8], 0);
    return;
  }
  if (b.kind === BUILDING.hall) {
    place(b.front, sides[b.front].len / 2, GROUND_Y, 4, 4, b.seed & 1 ? TEX.gateGreen : TEX.gateBrown, full, WHITE, 0);
    return;
  }
  const win = r() < 0.6 ? TEX.windowNew : TEX.windowOld;
  const facing = b.front ^ 1; // houses look into the yard, the street side has fewer windows
  const trim: RGB = win === TEX.windowOld ? [0.5, 0.74, 0.86] : r() < 0.5 ? [1.12, 1.12, 1.1] : [0.86, 0.74, 0.56];
  const foot: RGB = r() < 0.5 ? [0.46, 0.44, 0.44] : [0.6, 0.42, 0.34];
  const veranda = floors === 1 && sides[facing].len > 6.5 && r() < 0.55;
  sides.forEach((s, i) => {
    const q = wall(i);
    const half = s.len / 2;
    // Foot of the wall and a moulding under the eaves
    box(detail, q, 0, 0.03, half + 0.05, 0.03, GROUND_Y - 0.05, 0.48, foot, TEX.concrete);
    if (look.layer === TEX.plaster) box(detail, q, 0, 0.05, half + 0.08, 0.05, h - 0.3, h - 0.1, trim, TEX.plaster);
    if (s.len < 2.6 || (i !== facing && i !== b.front && s.len < 6)) return;
    const n = Math.max(1, Math.min(7, Math.floor(s.len / (i === facing ? 2.7 : 4))));
    const doorAt = i === facing && n > 1 ? Math.floor(r() * n) : -1;
    for (let fl = 0; fl < floors; fl++)
      for (let k = 0; k < n; k++) {
        const t = ((k + 0.5) * s.len) / n;
        if (fl === 0 && k === doorAt) place(i, t, GROUND_Y, 1.15, 2.15, TEX.door, full, WHITE, 0);
        else {
          // Every room has its own light: bulb, white lamp or a television
          const room = r();
          detail.hue = room < 0.62 ? 0 : room < 0.86 ? 90 : 240;
          place(i, t, 0.95 + fl * 3.2, 1.35, 1.4, win, full, WHITE, r() < 0.62 ? lit * (room < 0.86 ? 1 : 0.6) : 0);
          detail.hue = 0;
          surround(detail, q, t - half, 0.95 + fl * 3.2, 1.35, 1.4, trim);
        }
      }
    if (i === facing && doorAt >= 0 && lit) bulb(detail, q, ((doorAt + 0.5) * s.len) / n - half, 2.5, 0.12, 0);
    if (i === facing && veranda) ayvon(base, detail, q, half - 0.2, Math.min(h, 3.4), roof);
    if (s.len > 6 && r() < 0.35) detail.prop('aircon', q(half - 1.1, 2.0, 0.17), out4(q));
  });
  // Rain pipe, chimney and a dish turned to the south
  const c = wall(b.front);
  const e = sides[b.front].len / 2;
  detail.bar(c(e - 0.06, 0.2, 0.12), c(e - 0.06, h - 0.05, 0.12), 0.045, [0.8, 0.82, 0.84], TEX.metalRoof, 5);
  if (r() < 0.45) {
    const x = (r() - 0.5) * b.w;
    const z = (r() - 0.5) * b.d;
    box(detail, at, x, z, 0.24, 0.24, h - 0.2, h + Math.min(2.6, Math.min(b.w, b.d) * 0.4) + 0.7, WHITE, TEX.brick);
  }
  if (r() < 0.5) dish(detail, at((r() < 0.5 ? -1 : 1) * b.w, h - 0.1, (r() < 0.5 ? -1 : 1) * b.d));
}

/** Direction in which a wall looks. */
function out4(q: (l: number, y: number, o: number) => P3): [number, number] {
  const a = q(0, 0, 0);
  const b = q(0, 0, 1);
  return [b[0] - a[0], b[2] - a[2]];
}

/** Raised frame and sill round a window, so that the glass lies deep in the wall. */
function surround(m: MeshBuffer, q: (l: number, y: number, o: number) => P3, t: number, y: number, w: number, h: number, color: RGB): void {
  const [x0, x1, y0, y1, e, o] = [t - w / 2, t + w / 2, y, y + h, 0.13, 0.12];
  const uv: [number, number, number, number] = [0, 0.4, 0, 0.05];
  const dim: RGB = [color[0] * 0.72, color[1] * 0.72, color[2] * 0.72];
  m.quad(q(x0 - e, y0, o), q(x0, y0, o), q(x0, y1, o), q(x0 - e, y1, o), uv, color, TEX.plaster);
  m.quad(q(x1, y0, o), q(x1 + e, y0, o), q(x1 + e, y1, o), q(x1, y1, o), uv, color, TEX.plaster);
  m.quad(q(x0 - e, y1, o), q(x1 + e, y1, o), q(x1 + e, y1 + e, o), q(x0 - e, y1 + e, o), uv, color, TEX.plaster);
  m.quad(q(x0, y0, o), q(x0, y0, 0), q(x0, y1, 0), q(x0, y1, o), uv, dim, TEX.plaster);
  m.quad(q(x1, y0, 0), q(x1, y0, o), q(x1, y1, o), q(x1, y1, 0), uv, dim, TEX.plaster);
  m.quad(q(x0, y1, 0), q(x1, y1, 0), q(x1, y1, o), q(x0, y1, o), uv, dim, TEX.plaster);
  box(m, q, t, 0.11, w / 2 + e + 0.05, 0.11, y0 - 0.09, y0, color, TEX.plaster);
}

/** Veranda on wooden columns along the yard side. */
function ayvon(base: MeshBuffer, detail: MeshBuffer, q: (l: number, y: number, o: number) => P3, half: number, h: number, roof: { layer: number; size: number; color: RGB }): void {
  const deep = 2.1;
  const wood: RGB = [0.62, 0.42, 0.26];
  box(base, q, 0, deep / 2, half, deep / 2, GROUND_Y - 0.05, 0.3, [0.86, 0.84, 0.8], TEX.concrete);
  base.quad(q(-half - 0.2, h - 0.62, deep + 0.35), q(half + 0.2, h - 0.62, deep + 0.35), q(half + 0.2, h - 0.06, 0), q(-half - 0.2, h - 0.06, 0), [0, (2 * half) / roof.size, 0, 0.8], roof.color, roof.layer);
  box(detail, q, 0, deep - 0.1, half, 0.08, h - 0.78, h - 0.6, wood, TEX.cloth, piece(0, 3));
  const n = Math.max(2, Math.round((2 * half) / 2.6));
  for (let k = 0; k <= n; k++) {
    const t = -half + 0.12 + ((2 * half - 0.24) * k) / n;
    detail.bar(q(t, 0.3, deep - 0.1), q(t, 0.62, deep - 0.1), 0.13, wood, TEX.plaster, 6, 0.09);
    detail.bar(q(t, 0.62, deep - 0.1), q(t, h - 0.95, deep - 0.1), 0.09, wood, TEX.plaster, 6, 0.065);
    detail.bar(q(t, h - 0.95, deep - 0.1), q(t, h - 0.76, deep - 0.1), 0.07, wood, TEX.plaster, 6, 0.17);
  }
}

function dish(m: MeshBuffer, p: P3): void {
  const c: P3 = [p[0], p[1] + 0.95, p[2]];
  m.bar(p, c, 0.03, STEEL, TEX.metalRoof, 4);
  const ring = (r: number, d: number, k: number): P3 => {
    const a = (k / 10) * Math.PI * 2;
    // Looks to the south-east and a little up
    return [c[0] + Math.cos(a) * r * 0.8 + d * 0.5, c[1] + Math.sin(a) * r * 0.86 + d * 0.5, c[2] - Math.cos(a) * r * 0.6 + d * 0.7];
  };
  for (let k = 0; k < 10; k++) m.quad(ring(0.12, 0.02, k), ring(0.12, 0.02, k + 1), ring(0.48, 0.16, k + 1), ring(0.48, 0.16, k), [0, 0.1, 0, 0.1], [0.92, 0.93, 0.94], TEX.metalRoof);
  m.bar([c[0], c[1] - 0.3, c[2]], [c[0] + 0.25, c[1] + 0.22, c[2] + 0.35], 0.014, STEEL, TEX.metalRoof, 3);
}

/** The shops of one building, side by side. */
function shopRow(detail: MeshBuffer, b: Building): void {
  const at = frameOf(b);
  const s = sidesOf(b.w, b.d)[b.front];
  const front = face(at, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, s.n);
  const n = Math.max(1, Math.floor(s.len / 4.2));
  const step = s.len / n;
  for (let k = 0; k < n; k++) {
    const seed = b.seed * 5 + k * 3 + Math.round(Math.abs(b.x) + Math.abs(b.z));
    const p: typeof front = (l, y, o) => front((k + 0.5) * step - s.len / 2 + l, y, o);
    const trade = TRADES[seed % TRADES.length];
    const half = Math.min(1.75, step / 2 - 0.22);
    shopFace(detail, p, half, b.h, trade, seed);
    outside(detail, p, half, trade, seed);
    if (step > 4.6) detail.prop('aircon', p(half + 0.55, 2.3, 0.17), out4(p));
  }
  for (let k = 0; k <= n; k++) box(detail, front, Math.min(s.len / 2 - 0.12, Math.max(0.12 - s.len / 2, k * step - s.len / 2)), 0.06, 0.12, 0.07, GROUND_Y, b.h, [0.94, 0.93, 0.9], TEX.plaster);
}

function normalOf(p: (l: number, y: number, w: number) => P3, e: number, W: number, rise: number): P3 {
  const o = p(0, 0, 0);
  const q = p(0, 0, e);
  const l = Math.hypot(W, rise);
  return [((q[0] - o[0]) * rise) / l, W / l, ((q[2] - o[2]) * rise) / l];
}

function addWall(base: MeshBuffer, detail: MeshBuffer, w: Wall): void {
  if (w.kind === WALL.canal) return;
  const dx = w.x1 - w.x0;
  const dz = w.z1 - w.z0;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz;
  const nz = ux;
  const p = (t: number, y: number, off: number): P3 => [w.x0 + ux * t + nx * off, y, w.z0 + uz * t + nz * off];
  const y0 = GROUND_Y - 0.05;
  const r = rng(w.style + 11);
  if (w.kind === WALL.fence) {
    base.quad(p(0, y0, 0.1), p(len, y0, 0.1), p(len, 0.5, 0.1), p(0, 0.5, 0.1), [0, len / 3, 0, 0.2], WHITE, TEX.concrete, 0, 0.8);
    base.quad(p(len, y0, -0.1), p(0, y0, -0.1), p(0, 0.5, -0.1), p(len, 0.5, -0.1), [0, len / 3, 0, 0.2], WHITE, TEX.concrete, 0, 0.8);
    base.quad(p(0, 0.5, 0.1), p(len, 0.5, 0.1), p(len, 0.5, -0.1), p(0, 0.5, -0.1), [0, len / 3, 0, 0.1], WHITE, TEX.concrete);
    const blue: RGB = [0.34, 0.5, 0.72];
    for (const y of [0.72, 1.62]) base.bar(p(0, y, 0), p(len, y, 0), 0.028, blue, TEX.metalRoof);
    base.bar(p(0, 0.4, 0), p(0, 1.9, 0), 0.06, blue, TEX.metalRoof);
    const n = Math.max(1, Math.round(len / 0.24));
    for (let k = 1; k < n; k++) {
      const t = (k * len) / n;
      detail.quad(p(t - 0.013, 0.5, 0), p(t + 0.013, 0.5, 0), p(t + 0.013, 1.78, 0), p(t - 0.013, 1.78, 0), [0, 0.1, 0, 0.5], blue, TEX.metalRoof);
    }
    return;
  }
  const paint = PLASTER[Math.floor(r() * PLASTER.length)];
  const k = r();
  if (w.kind === WALL.gate) {
    const layer = w.style & 1 ? TEX.gateGreen : TEX.gateBrown;
    base.quad(p(0.14, GROUND_Y, 0.04), p(len - 0.14, GROUND_Y, 0.04), p(len - 0.14, w.h, 0.04), p(0.14, w.h, 0.04), [0, 1, 0, 1], WHITE, layer);
    base.quad(p(len - 0.14, GROUND_Y, -0.04), p(0.14, GROUND_Y, -0.04), p(0.14, w.h, -0.04), p(len - 0.14, w.h, -0.04), [0, 1, 0, 1], WHITE, layer);
    for (const t of [0.05, len - 0.05]) {
      detail.bar(p(t, y0, 0), p(t, w.h + 0.12, 0), 0.24, paint, TEX.plaster);
      detail.bar(p(t, w.h + 0.12, 0), p(t, w.h + 0.26, 0), 0.3, [0.8, 0.8, 0.78], TEX.concrete, 4, 0.02);
    }
    if (r() < 0.5) detail.bar(p(0, w.h + 0.06, 0), p(len, w.h + 0.06, 0), 0.09, WHITE, TEX.concrete);
    if (w.style % 5 < 2) {
      // Small tin roof over the gate
      const y = w.h + 0.2;
      const tin = ROOF_PAINT[w.style % ROOF_PAINT.length];
      detail.bar(p(-0.1, y, 0), p(len + 0.1, y, 0), 0.08, [0.6, 0.44, 0.3], TEX.plaster);
      for (const e of [1, -1]) detail.quad(p(e > 0 ? -0.25 : len + 0.25, y + 0.02, 0.62 * e), p(e > 0 ? len + 0.25 : -0.25, y + 0.02, 0.62 * e), p(e > 0 ? len + 0.25 : -0.25, y + 0.38, 0), p(e > 0 ? -0.25 : len + 0.25, y + 0.38, 0), [0, len / 3, 0, 0.25], tin, TEX.metalRoof);
    }
    if (hasGateLamp(w)) {
      const g = p(0.05, w.h - 0.08, 0.16);
      detail.bar(p(0.05, w.h, 0.12), p(0.05, w.h, 0.26), 0.03, [0.2, 0.2, 0.22], TEX.metalRoof, 4);
      bulb(detail, (l, y, o) => [g[0] + l, g[1] + y, g[2] + o], 0, 0.05, 0, 0);
    }
    if (w.style % 3 === 0) {
      // Bench where the neighbours sit in the evening
      const l = -1.3;
      for (const t of [l - 0.6, l + 0.6]) detail.bar(p(t, y0, 0.42), p(t, 0.46, 0.42), 0.06, [0.6, 0.6, 0.6], TEX.concrete);
      box(detail, (a, y, o) => p(a, y, o), l, 0.42, 0.85, 0.17, 0.46, 0.51, [0.9, 0.74, 0.56], TEX.cloth, piece(0, 3));
    }
    detail.quad(p(len + 0.32, 1.72, 0.125), p(len + 0.62, 1.72, 0.125), p(len + 0.62, 1.92, 0.125), p(len + 0.32, 1.92, 0.125), [0, 0.1, 0, 0.1], [0.16, 0.3, 0.62], TEX.plaster);
    if (w.style >= 128) addGasPipe(detail, p, len, w.h, true);
    return;
  }
  const layer = k < 0.5 ? TEX.plaster : k < 0.74 ? TEX.brick : k < 0.9 ? TEX.clay : TEX.concrete;
  const size = layer === TEX.brick ? 2.2 : 2.8;
  const color: RGB = layer === TEX.plaster ? paint : [0.95, 0.94, 0.92];
  const uv: [number, number, number, number] = [0, len / size, 0, w.h / size];
  base.quad(p(0, y0, 0.11), p(len, y0, 0.11), p(len, w.h, 0.11), p(0, w.h, 0.11), uv, color, layer, 0, 0.7);
  base.quad(p(len, y0, -0.11), p(0, y0, -0.11), p(0, w.h, -0.11), p(len, w.h, -0.11), uv, color, layer, 0, 0.7);
  for (const [t, e] of [[0, -1], [len, 1]] as const) base.quad(p(t, y0, 0.11 * e), p(t, y0, -0.11 * e), p(t, w.h, -0.11 * e), p(t, w.h, 0.11 * e), [0, 0.1, 0, w.h / size], color, layer, 0, 0.7);
  // Coping: a slate or concrete strip that sheds the rain.
  const cap: RGB = r() < 0.5 ? [0.8, 0.8, 0.78] : [0.62, 0.42, 0.36];
  base.quad(p(0, w.h + 0.03, 0.17), p(len, w.h + 0.03, 0.17), p(len, w.h + 0.1, 0), p(0, w.h + 0.1, 0), [0, len / 3, 0, 0.1], cap, TEX.concrete);
  base.quad(p(len, w.h + 0.03, -0.17), p(0, w.h + 0.03, -0.17), p(0, w.h + 0.1, 0), p(len, w.h + 0.1, 0), [0, len / 3, 0, 0.1], cap, TEX.concrete);
  // Foot, pillars and pressed panels: hardly two walls of a street look the same.
  const foot: RGB = r() < 0.5 ? [0.5, 0.47, 0.46] : [0.62, 0.44, 0.36];
  const front = (t: number, y: number, o: number) => p(t, y, o + 0.11);
  if (len > 1.2 && k < 0.9) box(detail, front, len / 2, 0.02, len / 2, 0.02, y0, 0.42, foot, TEX.concrete);
  const n = Math.round(len / 3.4);
  const style = r();
  if (n > 0 && layer !== TEX.clay && style < 0.75) {
    const post: RGB = layer === TEX.plaster ? [Math.min(1.1, color[0] * 1.12), Math.min(1.1, color[1] * 1.12), Math.min(1.1, color[2] * 1.12)] : [0.92, 0.9, 0.86];
    for (let i = 0; i <= n; i++) box(detail, front, Math.min(len - 0.15, Math.max(0.15, (i * len) / n)), 0.045, 0.15, 0.045, y0, w.h + 0.02, post, TEX.plaster);
    if (style < 0.3 && w.h > 1.7) {
      const m = n * 2;
      for (let i = 0; i < m; i++) {
        const a = (i * len) / m + 0.24;
        const b = ((i + 1) * len) / m - 0.24;
        detail.quad(p(a, 0.56, 0.125), p(b, 0.56, 0.125), p(b, w.h - 0.18, 0.125), p(a, w.h - 0.18, 0.125), piece(style < 0.1 ? 3 : 2, 3), post, TEX.cloth);
      }
    }
  }
  if (w.style >= 128) addGasPipe(detail, p, len, w.h, false);
}

const hasGateLamp = (w: Wall) => w.kind === WALL.gate && w.style % 3 !== 1;

/** A lamp on the power pole of a lane: where it hangs and which way its arm points. */
export interface PoleLamp {
  x: number;
  z: number;
  yaw: number;
}

/** Every light of a tile, known before the tile is built. */
export function lampsOf(t: TownTile, poles: readonly PoleLamp[]): Lamp[] {
  const m = new MeshBuffer();
  for (const l of t.lamps) m.lamp([l.x + Math.sin(l.yaw) * 1.95, 8.25, l.z + Math.cos(l.yaw) * 1.95], 16, [2.3, 1.56, 0.84]);
  for (const l of poles) m.lamp([l.x + Math.sin(l.yaw) * 1.15, 5.7, l.z + Math.cos(l.yaw) * 1.15], 15, [1.0, 0.64, 0.3]);
  for (const w of t.walls) if (hasGateLamp(w)) {
    const l = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
    m.lamp([w.x0 - ((w.z1 - w.z0) / l) * 0.3, w.h - 0.1, w.z0 + ((w.x1 - w.x0) / l) * 0.3], 4.5, WARM);
  }
  for (const b of t.buildings) if (b.kind === BUILDING.shop) shopRow(m, b);
  return m.lamps;
}

/** The yellow gas pipe on posts that runs along every mahalla street and jumps over the gates. */
function addGasPipe(detail: MeshBuffer, p: (t: number, y: number, off: number) => P3, len: number, h: number, gate: boolean): void {
  const y = 2.62;
  const off = 0.3;
  const R = 0.034;
  if (gate) {
    const top = Math.max(3.7, h + 1.1);
    detail.bar(p(0, y, off), p(0, top, off), R, GAS_YELLOW, TEX.metalRoof, 5);
    detail.bar(p(0, top, off), p(len, top, off), R, GAS_YELLOW, TEX.metalRoof, 5);
    detail.bar(p(len, top, off), p(len, y, off), R, GAS_YELLOW, TEX.metalRoof, 5);
    return;
  }
  detail.bar(p(0, y, off), p(len, y, off), R, GAS_YELLOW, TEX.metalRoof, 5);
  const n = Math.floor(len / 5);
  for (let k = 0; k <= n; k++) detail.bar(p((k + 0.5) * (len / (n + 1)), GROUND_Y, off), p((k + 0.5) * (len / (n + 1)), y, off), 0.028, STEEL, TEX.metalRoof, 4);
}

function addGround(out: MeshBuffer, t: TownTile): void {
  for (const piece of t.ground) {
    const look = GROUND_LOOK[piece.kind];
    const rings = piece.rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    if (!THREE.ShapeUtils.isClockWise(rings[0])) rings[0].reverse();
    for (let i = 1; i < rings.length; i++) if (THREE.ShapeUtils.isClockWise(rings[i])) rings[i].reverse();
    const faces = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
    const all = rings.flat();
    const first = all.map((v) => out.vertex([v.x, look.y, v.y], [0, 1, 0], v.x / look.size, v.y / look.size, look.color, look.layer));
    for (const f of faces) {
      const [a, b, c] = f.map((k) => all[k]);
      // Keep every triangle facing the sky.
      const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) > 0;
      out.triangle(first[f[0]], first[up ? f[1] : f[2]], first[up ? f[2] : f[1]]);
    }
    if (piece.kind !== GROUND.walk && piece.kind !== GROUND.water) continue;
    const water = piece.kind === GROUND.water;
    piece.rings.forEach((ring, r) => {
      for (let i = 0; i < ring.length; i++) {
        const [x0, z0] = ring[i];
        const [x1, z1] = ring[(i + 1) % ring.length];
        const l = Math.hypot(x1 - x0, z1 - z0);
        // The straight cuts between tiles are not edges.
        if (piece.cuts[r][i]) continue;
        const y0 = water ? WATER_Y - 0.1 : GROUND_Y - 0.02;
        const y1 = water ? GROUND_Y : WALK_Y;
        out.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [0, l / 3, 0, 0.1], water ? [0.9, 0.88, 0.84] : [1.12, 1.12, 1.1], TEX.concrete);
      }
    });
  }
}

function addMarks(out: MeshBuffer, t: TownTile): void {
  const y = GROUND_Y + 0.012;
  const paint: RGB = [1.02, 1.02, 1.0];
  const strip = (x0: number, z0: number, x1: number, z1: number, half: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.05) return;
    const nx = (-(z1 - z0) / l) * half;
    const nz = ((x1 - x0) / l) * half;
    out.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz], [0, l / 2, 0, (half * 2) / 2], paint, TEX.plaster);
  };
  for (const m of t.marks) {
    const p = m.points;
    if (m.kind === 2) {
      // Zebra: bars along the road, laid side by side across it.
      const [ax, az] = p[0];
      const [bx, bz] = p[p.length - 1];
      const l = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / l;
      const uz = (bz - az) / l;
      for (let s = 0.35; s < l - 0.2; s += 1.0) strip(ax + ux * s + uz * 1.9, az + uz * s - ux * 1.9, ax + ux * s - uz * 1.9, az + uz * s + ux * 1.9, 0.25);
      continue;
    }
    let carry = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i];
      const [bx, bz] = p[i + 1];
      if (m.kind !== 0) {
        strip(ax, az, bx, bz, m.kind === 3 ? 0.2 : 0.075);
        continue;
      }
      const l = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / l;
      const uz = (bz - az) / l;
      for (let s = -carry; s < l; s += 9) {
        const s0 = Math.max(0, s);
        const s1 = Math.min(l, s + 3);
        if (s1 > s0) strip(ax + ux * s0, az + uz * s0, ax + ux * s1, az + uz * s1, 0.07);
      }
      carry = (carry + l) % 9;
    }
  }
}

function addStreetFurniture(base: MeshBuffer, detail: MeshBuffer, t: TownTile, wires: number[], poleLamps: readonly PoleLamp[]): void {
  for (const l of poleLamps) {
    const q = (o: number, y: number): P3 => [l.x + Math.sin(l.yaw) * o, y, l.z + Math.cos(l.yaw) * o];
    detail.bar(q(0, 5.4), q(1.05, 5.85), 0.03, STEEL, TEX.metalRoof, 4);
    detail.bar(q(0.9, 5.82), q(1.4, 5.86), 0.09, [0.55, 0.57, 0.6], TEX.metalRoof, 4);
    detail.hue = BULB;
    detail.bar(q(1.0, 5.77), q(1.32, 5.79), 0.055, WHITE, TEX.plaster, 5, 0.055, 1);
    detail.hue = 0;
  }
  for (const l of t.lamps) {
    const fx = Math.sin(l.yaw);
    const fz = Math.cos(l.yaw);
    const grey: RGB = [0.75, 0.77, 0.8];
    base.bar([l.x, GROUND_Y, l.z], [l.x, 8, l.z], 0.085, grey, TEX.metalRoof, 6, 0.05);
    base.bar([l.x, 7.95, l.z], [l.x + fx * 1.7, 8.35, l.z + fz * 1.7], 0.04, grey, TEX.metalRoof, 4);
    const hx = l.x + fx * 1.95;
    const hz = l.z + fz * 1.95;
    base.bar([hx - fx * 0.35, 8.36, hz - fz * 0.35], [hx + fx * 0.35, 8.42, hz + fz * 0.35], 0.11, [0.4, 0.42, 0.45], TEX.metalRoof, 4);
    base.hue = BULB;
    base.quad([hx - fx * 0.3 + fz * 0.1, 8.27, hz - fz * 0.3 - fx * 0.1], [hx + fx * 0.3 + fz * 0.1, 8.31, hz + fz * 0.3 - fx * 0.1], [hx + fx * 0.3 - fz * 0.1, 8.31, hz + fz * 0.3 + fx * 0.1], [hx - fx * 0.3 - fz * 0.1, 8.27, hz - fz * 0.3 + fx * 0.1], [0, 0.1, 0, 0.1], WHITE, TEX.plaster, 1);
    base.hue = 0;
  }
  for (const span of t.poles) {
    span.slice(0, span.length === 3 ? 2 : 1).forEach(([x, z]) => {
      const [ax, az] = span[0];
      const [bx, bz] = span[1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l;
      const nz = (bx - ax) / l;
      base.bar([x, GROUND_Y - 0.1, z], [x, 8.1, z], 0.13, [0.95, 0.94, 0.92], TEX.concrete, 5, 0.08);
      detail.bar([x - nx * 0.75, 7.72, z - nz * 0.75], [x + nx * 0.75, 7.72, z + nz * 0.75], 0.045, [0.5, 0.5, 0.5], TEX.metalRoof, 4);
    });
    const [ax, az] = span[0];
    const [bx, bz] = span[1];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / l;
    const nz = (bx - ax) / l;
    for (const o of [-0.7, 0, 0.7]) {
      const n = 5;
      for (let k = 0; k < n; k++) {
        const sag = (f: number) => 7.8 - 4 * f * (1 - f) * Math.min(1.1, l * 0.022);
        const f0 = k / n;
        const f1 = (k + 1) / n;
        wires.push(ax + (bx - ax) * f0 + nx * o, sag(f0), az + (bz - az) * f0 + nz * o, ax + (bx - ax) * f1 + nx * o, sag(f1), az + (bz - az) * f1 + nz * o);
      }
    }
  }
  for (const s of t.signs) {
    // Drivers come towards the sign along yaw + 180 degrees; its face looks at them.
    const fx = Math.sin(s.yaw);
    const fz = Math.cos(s.yaw);
    addRoadSign(detail, s.x, s.z, fx, fz, s.kind - 1);
  }
}

/** One traffic sign on its post. `cell` counts the pictures of the sign sheet, left to right from the top. */
export function addRoadSign(out: MeshBuffer, x: number, z: number, fx: number, fz: number, cell: number, y = 2.15, size = 0.72): void {
  out.bar([x, GROUND_Y, z], [x, y + size, z], 0.032, STEEL, TEX.metalRoof, 5);
  const h = size / 2;
  const u = (cell % 4) / 4;
  const v = 1 - (Math.floor(cell / 4) + 1) / 4;
  const q = (t: number, yy: number, o: number): P3 => [x + fz * t + fx * o, yy, z - fx * t + fz * o];
  out.quad(q(-h, y, 0.045), q(h, y, 0.045), q(h, y + size, 0.045), q(-h, y + size, 0.045), [u + 0.004, u + 0.246, v + 0.004, v + 0.246], WHITE, TEX.signs);
}

export interface TileMeshes {
  ground: THREE.BufferGeometry | null;
  marks: THREE.BufferGeometry | null;
  base: THREE.BufferGeometry | null;
  detail: THREE.BufferGeometry | null;
  wires: THREE.BufferGeometry | null;
  props: Prop[];
}

export function buildTile(t: TownTile, poles: readonly PoleLamp[], extra?: (base: MeshBuffer, detail: MeshBuffer) => void): TileMeshes {
  const ground = new MeshBuffer();
  const marks = new MeshBuffer();
  const base = new MeshBuffer();
  const detail = new MeshBuffer();
  const wires: number[] = [];
  addGround(ground, t);
  addMarks(marks, t);
  for (const b of t.buildings) addBuilding(base, detail, b);
  for (const w of t.walls) addWall(base, detail, w);
  addStreetFurniture(base, detail, t, wires, poles);
  extra?.(base, detail);
  let wire: THREE.BufferGeometry | null = null;
  if (wires.length) {
    wire = new THREE.BufferGeometry();
    wire.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wires), 3));
    wire.computeBoundingSphere();
  }
  return { ground: ground.build(), marks: marks.build(), base: base.build(), detail: detail.build(), wires: wire, props: detail.props };
}
