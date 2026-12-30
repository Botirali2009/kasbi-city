// Market goods in one light file: node market-build.mjs <folder of Poly Haven models> <atlas.png> <out.glb>
// Every node is one ready thing (a crate of apples, a sack of rice ...), a few hundred to two thousand triangles, all on one atlas.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const [, , SRC, ATLAS, OUT] = process.argv;
const NAMES = ['apple', 'pomegranate', 'lemon', 'pear', 'onion', 'potato', 'orange', 'tomato', 'cucumber', 'carrot', 'watermelon', 'melon', 'non', 'wood', 'sack', 'grain', 'box', 'white', 'chair', 'brass', 'aircon', 'apple2', 'grape', 'lamp', 'pcrate', 'pepper', 'herb', 'egg'];
const cell = (n, u, v) => { const k = NAMES.indexOf(n); const f = (t) => 0.012 + 0.976 * Math.min(1, Math.max(0, t)); return [((k % 8) + f(u)) / 8, (Math.floor(k / 8) + f(v)) / 4]; };
let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
class Piece {
  p = []; n = []; t = []; c = []; i = [];
  add(g, m = (v) => v, turn = (v) => v, tint = [1, 1, 1], shade = () => 1) {
    const o = this.p.length / 3;
    for (let k = 0; k < g.p.length; k += 3) {
      const q = m([g.p[k], g.p[k + 1], g.p[k + 2]]); this.p.push(...q);
      const r = turn([g.n[k], g.n[k + 1], g.n[k + 2]]); const l = Math.hypot(...r) || 1; this.n.push(...r.map((v) => v / l));
      const s = shade(q); this.c.push(...(g.c ? [g.c[k], g.c[k + 1], g.c[k + 2]] : [1, 1, 1]).map((v, j) => Math.min(1, v * tint[j] * s)));
    }
    this.t.push(...g.t); for (const v of g.i) this.i.push(v + o);
    return this;
  }
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
/** A Poly Haven model cut down to about `tris` triangles, standing at the origin. */
async function scan(name, tex, tris, only) {
  const doc = await io.read(`${SRC}/${name}/${name}.gltf`); const g = new Piece();
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh() || (only && !only(node.getName()))) continue;
    const w = node.getWorldMatrix();
    for (const pr of node.getMesh().listPrimitives()) {
      const P = pr.getAttribute('POSITION').getArray(), N = pr.getAttribute('NORMAL').getArray(), T = pr.getAttribute('TEXCOORD_0').getArray(); const o = g.p.length / 3;
      for (let k = 0; k < P.length; k += 3) { const [x, y, z] = [P[k], P[k + 1], P[k + 2]]; g.p.push(w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]); g.n.push(w[0] * N[k] + w[4] * N[k + 1] + w[8] * N[k + 2], w[1] * N[k] + w[5] * N[k + 1] + w[9] * N[k + 2], w[2] * N[k] + w[6] * N[k + 1] + w[10] * N[k + 2]); }
      for (let k = 0; k < T.length; k += 2) g.t.push(...cell(tex, T[k] - Math.floor(T[k] - 1e-6), T[k + 1] - Math.floor(T[k + 1] - 1e-6)));
      for (const v of pr.getIndices().getArray()) g.i.push(v + o);
    }
  }
  const [idx] = MeshoptSimplifier.simplify(new Uint32Array(g.i), new Float32Array(g.p), 3, tris * 3, 0.6, ['Prune']);
  const map = new Map(); const r = new Piece(); const at = (v) => { if (!map.has(v)) { map.set(v, r.p.length / 3); r.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); r.n.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]); r.t.push(g.t[v * 2], g.t[v * 2 + 1]); } return map.get(v); };
  for (const v of idx) r.i.push(at(v));
  const lo = [0, 1, 2].map((k) => Math.min(...r.p.filter((_, j) => j % 3 === k))), hi = [0, 1, 2].map((k) => Math.max(...r.p.filter((_, j) => j % 3 === k)));
  for (let k = 0; k < r.p.length; k += 3) { r.p[k] -= (lo[0] + hi[0]) / 2; r.p[k + 1] -= lo[1]; r.p[k + 2] -= (lo[2] + hi[2]) / 2; }
  r.size = hi.map((v, k) => v - lo[k]); console.log(name, idx.length / 3, r.size.map((v) => v.toFixed(2)).join()); return r;
}
function box(x, y, z, a, b, c, tex, tint = [1, 1, 1]) {
  const g = new Piece(); const L = Math.max(a, b, c);
  for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) {
    const h = [a / 2, b / 2, c / 2], o = g.p.length / 3, e = (d) => Math.abs(d[0]) * a + Math.abs(d[1]) * b + Math.abs(d[2]) * c, s = rnd() * 0.5;
    const flip = e(v) > e(u);
    for (const [q, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.p.push(...[0, 1, 2].map((k) => [x, y, z][k] + (n[k] + u[k] * q + v[k] * r) * h[k])); g.n.push(...n); const U = ((q + 1) / 2) * e(u) / L, V = ((r + 1) / 2) * e(v) / L; g.t.push(...(flip ? cell(tex, V, s + U * 0.5) : cell(tex, U, s + V * 0.5))); g.c.push(...tint); }
    g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return g;
}
/** Body of revolution, profile [radius, height] from the bottom up. */
function lathe(prof, sides, tex, { top = false, tint = [1, 1, 1], wob = 0 } = {}) {
  const g = new Piece(); const R = Math.max(...prof.map((q) => q[0])); const total = prof.length - 1;
  for (let j = 0; j <= total; j++) for (let k = 0; k <= sides; k++) {
    const a = (k / sides) * Math.PI * 2, [r0, y] = prof[j], r = r0 * (1 + wob * Math.sin(a * 5 + j)); const [pa, pb] = [prof[Math.max(0, j - 1)], prof[Math.min(total, j + 1)]]; const dr = pb[0] - pa[0], dy = pb[1] - pa[1], l = Math.hypot(dr, dy) || 1;
    g.p.push(Math.sin(a) * r, y, Math.cos(a) * r); g.n.push(Math.sin(a) * dy / l, -dr / l, Math.cos(a) * dy / l); g.t.push(...(top ? cell(tex, 0.5 + Math.sin(a) * r0 / R / 2, 0.5 + Math.cos(a) * r0 / R / 2) : cell(tex, k / sides, j / total))); g.c.push(...tint);
    if (j && k) { const q = j * (sides + 1) + k, w = q - sides - 1; g.i.push(w - 1, w, q, w - 1, q, q - 1); }
  }
  return g;
}
const ball = (a, h, sides, rings, tex, o) => lathe(Array.from({ length: rings + 1 }, (_, j) => { const t = (j / rings) * Math.PI; return [Math.max(0.0001, Math.sin(t) * a), -Math.cos(t) * h]; }), sides, tex, o);
function turned() {  // a random turn
  const [a, b, c] = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28]; const r = ([x, y, z]) => { [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)]; return [x * Math.cos(c) + z * Math.sin(c), y, -x * Math.sin(c) + z * Math.cos(c)]; }; return r;
}
const yaw = (a) => ([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const move = (dx, dy, dz, r = (v) => v, s = [1, 1, 1]) => (v) => { const q = r([v[0] * s[0], v[1] * s[1], v[2] * s[2]]); return [q[0] + dx, q[1] + dy, q[2] + dz]; };
const W = 0.6, D = 0.4, H = 0.15;
/** Slatted wooden crate of the bazaar. */
function crate() {
  const g = new Piece(); const tone = () => { const v = 0.8 + rnd() * 0.2; return [v, v * 0.98, v * 0.95]; };
  g.add(box(0, 0.012, 0, W, 0.012, D, 'wood', [0.6, 0.57, 0.52]));
  for (const y of [0.045, 0.112]) { for (const s of [-1, 1]) { g.add(box(0, y, s * D / 2, W, 0.05, 0.01, 'wood', tone())); g.add(box(s * W / 2, y, 0, 0.012, 0.05, D, 'wood', tone())); } }
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(box(a * (W / 2 - 0.018), H / 2 + 0.01, b * (D / 2 - 0.018), 0.028, H + 0.02, 0.028, 'wood', tone()));
  return g;
}
/** Fruit heaped in a crate: only the ones that can be seen. */
function heap(fruit, tex, r, { flat = 1, count = 1, long = 1, lie = false, tint = () => 1, w = W, d = D, base = 0.1, hump = 0.075, fill = true } = {}) {
  const g = new Piece();
  if (fill) { const f = box(0, base - r * 0.7, 0, w - 0.02, 0.01, d - 0.02, tex, [0.35, 0.33, 0.3]); g.add(f); }
  const sx = r * 1.72 * long, sz = r * 1.6;
  const nx = Math.max(1, Math.floor((w - 0.03 - sx * 0.3) / sx)), nz = Math.max(1, Math.floor((d - 0.03) / sz));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = ((i + 0.5 + (j % 2 ? 0.2 : -0.2)) / nx - 0.5) * (w - 0.05 - r * 0.6), z = ((j + 0.5) / nz - 0.5) * (d - 0.05 - r * 0.6);
    const u = (2 * x) / w, v = (2 * z) / d; const y = base + hump * Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v) + (rnd() - 0.5) * r * 0.5;
    const k = tint(); const s = 0.92 + rnd() * 0.16; const q = lie ? yaw((rnd() - 0.5) * 0.4) : turned(); const col = Array.isArray(k) ? k : [k, k, k];
    g.add(fruit, move(x + (rnd() - 0.5) * r * 0.3, y, z + (rnd() - 0.5) * r * 0.3, q, [s, s * flat, s]), q, col, (p) => 0.45 + 0.55 * Math.min(1, Math.max(0, (p[1] - y + r) / (1.3 * r))));
  }
  return g;
}
const out = {};
const outline = JSON.parse(fs.readFileSync(ATLAS.replace('.png', '.json'), 'utf8'));
const round = (scanned, tex, sides = 6) => { const g = lathe([0, 1, 3, 5, 6].map((k) => outline[scanned][k]), sides, tex); g.r = Math.max(...outline[scanned].map((q) => q[0])); return g; };
const fr = { apple: round('food_apple_01', 'apple'), apple2: round('food_apple_01', 'apple2'), pomegranate: round('food_pomegranate_01', 'pomegranate', 7), lemon: round('lemon', 'lemon'), pear: round('food_apple_01', 'pear'), onion: round('yellow_onion', 'onion'), potato: round('sweet_potato', 'potato'), orange: round('food_lime_01', 'orange'), tomato: round('food_apple_01', 'tomato'), pepper: round('food_apple_01', 'pepper') };
const crated = (name, g) => { out[name] = new Piece().add(crate()).add(g); };
const vary = (a, b) => () => a + rnd() * (b - a);
crated('crate_apple', heap(fr.apple, 'apple', 0.046, { tint: vary(0.8, 1) })); crated('crate_apple2', heap(fr.apple2, 'apple2', 0.046, { tint: vary(0.8, 1) }));
crated('crate_pomegranate', heap(fr.pomegranate, 'pomegranate', 0.056, { tint: vary(0.75, 1) })); crated('crate_lemon', heap(fr.lemon, 'lemon', 0.038, { tint: vary(0.85, 1) }));
crated('crate_pear', heap(fr.pear, 'pear', 0.045, { tint: vary(0.85, 1) })); crated('crate_onion', heap(fr.onion, 'onion', 0.039, { tint: vary(0.8, 1) })); crated('crate_potato', heap(fr.potato, 'potato', 0.04, { tint: vary(0.75, 1) }));
crated('crate_orange', heap(fr.orange, 'orange', 0.038, { tint: vary(0.88, 1) })); crated('crate_tomato', heap(fr.tomato, 'tomato', 0.042, { flat: 0.82, tint: vary(0.8, 1) }));
const cuke = ball(0.019, 0.075, 5, 4, 'cucumber'); for (let k = 0; k < cuke.p.length; k += 3) { [cuke.p[k], cuke.p[k + 1]] = [cuke.p[k + 1], -cuke.p[k]]; [cuke.n[k], cuke.n[k + 1]] = [cuke.n[k + 1], -cuke.n[k]]; }
crated('crate_cucumber', heap(cuke, 'cucumber', 0.025, { lie: true, long: 3.1, tint: vary(0.75, 1) }));
const carrot = lathe([[0.001, -0.09], [0.008, -0.06], [0.016, 0.02], [0.021, 0.075], [0.012, 0.085], [0.001, 0.084]], 6, 'carrot'); for (let k = 0; k < carrot.p.length; k += 3) { [carrot.p[k], carrot.p[k + 1]] = [carrot.p[k + 1], -carrot.p[k]]; [carrot.n[k], carrot.n[k + 1]] = [carrot.n[k + 1], -carrot.n[k]]; }
crated('crate_carrot', heap(carrot, 'carrot', 0.026, { lie: true, long: 3.4, tint: () => (rnd() < 0.5 ? [1, 1, 1] : [1, 0.95, 0.75]) }));
crated('crate_pepper', heap(fr.pepper, 'pepper', 0.042, { flat: 1.15, tint: vary(0.75, 1) }));
crated('crate_egg', heap(ball(0.027, 0.034, 5, 4, 'egg'), 'egg', 0.031, { hump: 0.02, base: 0.12, tint: vary(0.88, 1) }));
crated('crate_grape', heap(ball(0.036, 0.05, 6, 3, 'grape', { wob: 0.12 }), 'grape', 0.038, { tint: vary(0.8, 1) }));
// Herbs in bunches: flat leaves standing up
{ const b = new Piece(); for (let k = 0; k < 5; k++) { const a = rnd() * 3.14, o = b.p.length / 3, h = 0.09; for (const [q, y] of [[-0.012, 0], [0.012, 0], [0.05, h], [-0.05, h]]) { b.p.push(Math.cos(a) * q, y, Math.sin(a) * q); b.n.push(0, 1, 0); b.t.push(...cell('herb', 0.5 + q * 9, y / h)); b.c.push(...(y ? [1, 1, 1] : [0.6, 0.7, 0.5])); } b.i.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 2, o + 1, o, o + 3, o + 2, o); } crated('crate_herb', heap(b, 'herb', 0.036, { lie: true, base: 0.08, hump: 0.02, tint: vary(0.7, 1) })); }
// Melons and watermelons lie on the ground or on a cart
const pile = (one, n, r, h, lie) => { const g = new Piece(); for (let l = 0; l < 3; l++) { const a = n - l, b = 3 - l; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const s = 0.88 + rnd() * 0.2, v = 0.82 + rnd() * 0.18; const t = lie ? yaw((rnd() - 0.5) * 0.3) : turned(); const y = r * 0.95 + l * r * 1.45; g.add(one, move((i - (a - 1) / 2) * r * 2.02, y, (j - (b - 1) / 2) * h * 2.05, t, [s, s, s]), t, [v, v, v], (p) => 0.4 + 0.6 * Math.min(1, Math.max(0, (p[1] - y + r) / (1.1 * r)))); } } return g; };
out.watermelons = pile(ball(0.135, 0.15, 10, 6, 'watermelon'), 5, 0.14, 0.14, false);
const melon = ball(0.105, 0.19, 9, 6, 'melon'); for (let k = 0; k < melon.p.length; k += 3) { [melon.p[k + 1], melon.p[k + 2]] = [-melon.p[k + 2], melon.p[k + 1]]; [melon.n[k + 1], melon.n[k + 2]] = [-melon.n[k + 2], melon.n[k + 1]]; }
out.melons = pile(melon, 6, 0.112, 0.19, true);
// Flatbread, stacked in rows
{ const non = lathe([[0.11, 0], [0.125, 0.008], [0.122, 0.024], [0.1, 0.036], [0.075, 0.026], [0.055, 0.012], [0.001, 0.012]], 10, 'non', { top: true }); const g = new Piece();
  const cloth = box(0, 0.01, 0, 0.95, 0.02, 0.62, 'white'); g.add(cloth);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 3; l++) { const q = yaw(rnd() * 6); const s = 1 + rnd() * 0.12, v = 0.86 + rnd() * 0.14; g.add(non, move((i - 1) * 0.29 + (rnd() - 0.5) * 0.03, 0.02 + l * 0.034, (j - 0.5) * 0.29 + (rnd() - 0.5) * 0.03, q, [s, 1, s]), q, [v, v, v]); } out.non = g; }
// Open sacks with rice, beans and spices
const sack = lathe([[0.17, 0], [0.215, 0.03], [0.225, 0.2], [0.21, 0.36], [0.225, 0.42], [0.245, 0.4], [0.235, 0.36]], 14, 'sack', { wob: 0.02 });
for (const [n, c] of Object.entries({ rice: [1, 0.97, 0.88], chickpea: [0.93, 0.76, 0.48], paprika: [0.72, 0.13, 0.05], turmeric: [0.9, 0.6, 0.08], raisin: [0.3, 0.15, 0.1], mung: [0.36, 0.42, 0.16], cumin: [0.5, 0.38, 0.2], flour: [1, 1, 0.98] })) out[`sack_${n}`] = new Piece().add(sack, undefined, undefined, [0.95, 0.93, 0.88], (p) => 0.6 + p[1]).add(lathe([[0.215, 0.36], [0.17, 0.4], [0.1, 0.45], [0.02, 0.475], [0.001, 0.476]], 14, 'grain', { tint: c, top: true }));
out.box = await scan('cardboard_box_01', 'box', 420); out.chair = await scan('plastic_monobloc_chair_01', 'chair', 700); out.pot = await scan('brass_pot_01', 'brass', 300); out.pcrate = await scan('plastic_crate_02', 'pcrate', 450);
// Outdoor part of a split air conditioner
{ const g = new Piece().add(box(0, 0.28, 0, 0.8, 0.55, 0.28, 'white')); const up = ([x, y, z]) => [x, -z, y];
  for (const [r, c, y] of [[0.215, 0.62, 0.142], [0.2, 0.12, 0.144], [0.17, 0.3, 0.146], [0.14, 0.12, 0.148], [0.11, 0.3, 0.15], [0.05, 0.75, 0.152]]) g.add(lathe([[r, 0], [0.001, 0.0005]], 14, 'white'), move(-0.13, 0.28, y, up), up, [c, c, c]);
  for (let k = 0; k < 7; k++) g.add(box(0.26, 0.12 + k * 0.05, 0.142, 0.16, 0.012, 0.004, 'white', [0.55, 0.55, 0.56])); for (const x of [-0.3, 0.3]) g.add(box(x, -0.02, 0.02, 0.04, 0.04, 0.36, 'white', [0.5, 0.5, 0.5])); out.aircon = g; }
// Scale of the seller: a flat pan on a small box with a dial
out.scale = new Piece().add(box(0, 0.06, 0, 0.3, 0.12, 0.26, 'white', [0.85, 0.87, 0.9])).add(box(0, 0.145, 0, 0.36, 0.012, 0.28, 'brass', [0.95, 0.97, 1])).add(box(0, 0.06, 0.131, 0.16, 0.045, 0.002, 'white', [0.12, 0.2, 0.14])).add(box(0, 0.128, 0, 0.1, 0.02, 0.1, 'white', [0.4, 0.4, 0.42]));

const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene();
const tex = doc.createTexture('market').setMimeType('image/webp').setImage(await sharp(ATLAS).webp({ quality: 86 }).toBuffer());
const mat = doc.createMaterial('market').setBaseColorTexture(tex).setRoughnessFactor(0.72).setMetallicFactor(0);
doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
let sum = 0;
for (const [name, g] of Object.entries(out)) {
  const a = (type, arr) => doc.createAccessor().setBuffer(buf).setType(type).setArray(arr);
  const pr = doc.createPrimitive().setMaterial(mat).setIndices(a('SCALAR', new Uint16Array(g.i))).setAttribute('POSITION', a('VEC3', new Float32Array(g.p))).setAttribute('NORMAL', a('VEC3', new Float32Array(g.n))).setAttribute('TEXCOORD_0', a('VEC2', new Float32Array(g.t)))
    .setAttribute('COLOR_0', a('VEC3', new Uint8Array((g.c.length ? g.c : g.p.map(() => 1)).map((v) => Math.max(0, Math.min(255, v ** 2.0 * 255))))).setNormalized(true));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr))); sum += g.i.length / 3; console.log(name.padEnd(20), g.i.length / 3);
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(OUT, doc); console.log('sum', sum);
