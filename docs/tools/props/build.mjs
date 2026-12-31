// Story props built from code: node build.mjs <dir with the PNGs of textures.py> <out dir>
// Metres, Y up, front +Z. locker_block / museum_showcase: origin at the bottom centre; phone_dilnoza: at its middle.
// Then pack each file with ../prop-pipeline.mjs.
import { Document, NodeIO } from '@gltf-transform/core';
import { weld, dedup, prune } from '@gltf-transform/functions';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const [, , TEX, OUT] = process.argv;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** A list of triangles that share one material, with colours for baked shade. */
class Part {
  pos = []; nor = []; uv = []; col = [];
  /** reg: [x, y, w, h] px in an atlas of n px; o.ppm px per metre, o.fit stretch over the region, o.turn swaps the axes. */
  add(geo, reg, n, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (o.m) g.applyMatrix4(o.m);
    if (o.at) g.translate(...o.at);
    const P = g.attributes.position, N = g.attributes.normal, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), F = new THREE.Vector3();
    g.computeBoundingBox();
    const bb = g.boundingBox, S = bb.getSize(new THREE.Vector3()), ppm = o.ppm ?? 600, j = [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()];
    const uvOf = (p, ax) => {
      const [a, b] = ax === 0 ? ['z', 'y'] : ax === 1 ? ['x', 'z'] : ['x', 'y'];
      let s = p[a] - bb.min[a], t = bb.max[b] - p[b], sw = S[a], sh = S[b];
      if (o.turn ?? (o.grain && sh > sw)) [s, t, sw, sh] = [t, s, sh, sw];
      const [x, y, w, h] = reg;
      if (o.fit) return [(x + (s / (sw || 1)) * w) / n, (y + (t / (sh || 1)) * h) / n];
      const kw = Math.min(ppm, (w - 2) / (sw || 1e-6)), kh = Math.min(ppm, (h - 2) / (sh || 1e-6));
      return [(x + 1 + (w - 2 - sw * kw) * j[ax] + s * kw) / n, (y + 1 + (h - 2 - sh * kh) * j[ax + 3] + t * kh) / n];
    };
    const first = this.pos.length / 3;
    for (let i = 0; i < P.count; i += 3) {
      A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2);
      F.copy(B).sub(A).cross(C.clone().sub(A));
      if (F.length() < 1e-12) continue;
      F.normalize();
      const f = [Math.abs(F.x), Math.abs(F.y), Math.abs(F.z)], ax = o.axis ?? (f[2] >= f[0] && f[2] >= f[1] ? 2 : f[0] >= f[1] ? 0 : 1);
      [A, B, C].forEach((p, k) => {
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k));
        this.uv.push(...(o.keepUv ? [(reg[0] + g.attributes.uv.getX(i + k) * reg[2]) / n, (reg[1] + (1 - g.attributes.uv.getY(i + k)) * reg[3]) / n] : uvOf(p, ax)));
        const s = typeof o.shade === 'function' ? o.shade(p, F) : (o.shade ?? 1);
        this.col.push(s, s, s);
      });
    }
    return first;
  }
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Slab with a chamfer round the front and back, front at +d/2. */
const slab = (w, h, d, b) => {
  const s = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * (w / 2 - b), y * (h / 2 - b))));
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 1 }).translate(0, 0, -d / 2 + b);
};
const round = (w, h, r, hole) => {
  const p = hole ? new THREE.Path() : new THREE.Shape(), x = w / 2, y = h / 2;
  p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -Math.PI / 2, 0); p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, Math.PI / 2);
  p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return p;
};
const plane = (w, h) => new THREE.PlaneGeometry(w, h);
const rot = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));

async function write(name, atlas, nodes, extra = {}) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const mats = {};
  const mat = (m) => {
    if (mats[m]) return mats[m];
    const x = (mats[m] = doc.createMaterial(m));
    if (extra[m]) return extra[m](x), x;
    const t = (k) => doc.createTexture(`${atlas}_${k}`).setImage(readFileSync(`${TEX}/${atlas}_${k}.png`)).setMimeType('image/png');
    return x.setBaseColorTexture(t('base')).setMetallicRoughnessTexture(t('orm')).setNormalTexture(t('normal')).setRoughnessFactor(1).setMetallicFactor(1);
  };
  let tris = 0;
  for (const [n, m, part, at = [0, 0, 0], parent] of nodes) {
    const acc = (a, t) => doc.createAccessor().setType(t).setArray(new Float32Array(a)).setBuffer(buf);
    const prim = doc.createPrimitive().setMaterial(mat(m)).setAttribute('POSITION', acc(part.pos, 'VEC3')).setAttribute('NORMAL', acc(part.nor, 'VEC3')).setAttribute('TEXCOORD_0', acc(part.uv, 'VEC2'));
    if (!extra[m]) prim.setAttribute('COLOR_0', acc(part.col, 'VEC3'));
    const node = doc.createNode(n).setTranslation(at).setMesh(doc.createMesh(n).addPrimitive(prim));
    (parent ? doc.getRoot().listNodes().find((q) => q.getName() === parent) : scene).addChild(node);
    tris += part.pos.length / 9;
  }
  await doc.transform(weld(), dedup(), prune());
  await new NodeIO().write(`${OUT}/${name}.glb`, doc);
  console.log(name, 'triangles', tris, nodes.map((x) => `${x[0]}:${x[2].pos.length / 9}`).join(' '));
}

// ================================================================ lockers: 6 x 2, the upper third door opens
{
  const N = 1024, DOOR = [0, 1, 2, 3].map((i) => [4 + i * 256, 4, 248, 580]), PAINT = [4, 596, 500, 424], IN = [516, 596, 248, 200], STEEL = [772, 596, 100, 200], DARK = [880, 596, 140, 200], CARD = [516, 804, 248, 100], KNIT = [772, 804, 248, 216];
  const cw = 0.4, rh = 0.895, y0 = 0.08, zf = 0.207, dw = 0.388, dh = 0.882, dt = 0.016;
  const body = new Part(), dk = new Part(), dkTag = new Part(), scarf = new Part();
  const door = (p, x, y, v, open) => {
    const o = (dx, dy, dz) => [x + dx, y + dy, zf + dz];
    p.add(slab(dw, dh, dt, 0.0035), DOOR[v], N, { fit: true, axis: 2, at: o(0, 0, dt / 2) });
    // pressed louvres: the slot under each is dark
    for (let i = 0; i < 4; i++) {
      const w = 0.095, h = 0.02, d = 0.007, g = new THREE.BufferGeometry();
      const T = [[-w, h, 0], [w, h, 0], [-w * 0.98, 0, d], [w * 0.98, 0, d], [-w, 0, 0], [w, 0, 0]];
      g.setAttribute('position', new THREE.Float32BufferAttribute([[0, 2, 3], [0, 3, 1], [4, 5, 3], [4, 3, 2], [0, 4, 2], [1, 3, 5]].flat().flatMap((k) => T[k]), 3));
      g.computeVertexNormals();
      p.add(g, PAINT, N, { at: o(0, dh / 2 - 0.09 - i * 0.032, dt), shade: (q, f) => (f.y < -0.5 ? 0.08 : 0.72 + 0.4 * ((q.z - zf - dt) / d)) });
    }
    // card holder, handle plate, lever, lock, hinges
    const holder = round(0.126, 0.058, 0.004);
    holder.holes.push(round(0.106, 0.04, 0.002, true));
    p.add(new THREE.ExtrudeGeometry(holder, { depth: 0.003, bevelEnabled: false, curveSegments: 1 }), STEEL, N, { at: o(0, 0.2, dt) });
    if (!open) p.add(plane(0.11, 0.045), CARD, N, { at: o(0, 0.2, dt + 0.0012), ppm: 900, shade: 0.85 + 0.15 * rnd() });
    const hx = dw / 2 - 0.045;
    p.add(slab(0.042, 0.15, 0.005, 0.0015), STEEL, N, { at: o(hx, -0.03, dt + 0.0025), shade: 0.8 });
    p.add(slab(0.022, 0.075, 0.016, 0.005), STEEL, N, { at: o(hx, 0.0, dt + 0.013) });
    p.add(new THREE.CylinderGeometry(0.0095, 0.0105, 0.006, 12).applyMatrix4(rot(Math.PI / 2)), STEEL, N, { at: o(hx, -0.075, dt + 0.007) });
    p.add(plane(0.0025, 0.009), DARK, N, { at: o(hx, -0.075, dt + 0.0102), shade: 0.4 });
    for (const s of [-1, 1]) p.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 7, 1, true), STEEL, N, { at: o(-dw / 2 - 0.002, s * 0.33, dt - 0.003), shade: 0.6 });
    if (open) {
      // the inner side: a folded tray with a stiffener
      p.add(box(dw - 0.03, dh - 0.03, 0.004), IN, N, { fit: true, axis: 2, at: o(0, 0, -0.002), shade: 1.25 });
      p.add(slab(0.06, dh - 0.1, 0.01, 0.003), IN, N, { at: o(0, 0, -0.008), shade: 1.35 });
    }
  };
  let k = 0;
  for (let c = 0; c < 6; c++)
    for (let r = 0; r < 2; r++) {
      const x = -1 + c * cw, y = y0 + rh * (r + 0.5);
      if (c === 2 && r === 1) continue;
      door(body, x, y, [0, 2, 1, 3, 0, 1, 2, 0, 3, 1, 2][k++], false);
    }
  // carcass: front plate with one opening, sides, back, top, plinth
  const cx = -0.2, cy = y0 + rh * 1.5, ow = 0.368, oh = 0.862, Hh = y0 + 2 * rh;
  const front = new THREE.Shape([[-1.2, y0], [1.2, y0], [1.2, Hh], [-1.2, Hh]].map((p) => new THREE.Vector2(...p)));
  front.holes.push(new THREE.Path([[cx - ow / 2, cy - oh / 2], [cx - ow / 2, cy + oh / 2], [cx + ow / 2, cy + oh / 2], [cx + ow / 2, cy - oh / 2]].map((p) => new THREE.Vector2(...p))));
  body.add(new THREE.ShapeGeometry(front), PAINT, N, { at: [0, 0, zf - 0.001], shade: 0.3, ppm: 200 });
  for (const s of [-1, 1]) body.add(plane(0.432, Hh - y0).applyMatrix4(rot(0, (s * Math.PI) / 2)), PAINT, N, { at: [s * 1.2, (Hh + y0) / 2, -0.009], shade: (p) => 0.55 + 0.45 * Math.min(1, (p.y - y0) / 0.3) });
  body.add(slab(2.42, 0.45, 0.02, 0.003).applyMatrix4(rot(-Math.PI / 2)), PAINT, N, { at: [0, Hh + 0.01, 0], ppm: 200 });
  body.add(box(2.4, y0, 0.41), DARK, N, { at: [0, y0 / 2, -0.02], ppm: 60, shade: 0.8 });
  // the compartment
  const D = 0.4, z0 = zf - 0.002 - D;
  const dim = (p) => 0.35 + 0.65 * Math.pow((p.z - z0) / D, 1.3);
  const wall = (g, at) => body.add(g, IN, N, { at, ppm: 260, shade: (p) => dim(p) * 1.15 });
  wall(plane(ow, oh), [cx, cy, z0]);
  for (const s of [-1, 1]) wall(plane(D, oh).applyMatrix4(rot(0, (-s * Math.PI) / 2)), [cx + (s * ow) / 2, cy, z0 + D / 2]);
  for (const s of [-1, 1]) wall(plane(ow, D).applyMatrix4(rot((s * Math.PI) / 2)), [cx, cy + (s * oh) / 2, z0 + D / 2]);
  const sy = cy + 0.24;
  wall(box(ow, 0.012, 0.34), [cx, sy, z0 + 0.17]);
  const hook = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -0.03, 0], [0, -0.05, 0.012], [0, -0.045, 0.03], [0, -0.03, 0.034]].map((p) => new THREE.Vector3(...p)));
  body.add(new THREE.TubeGeometry(hook, 8, 0.003, 5), STEEL, N, { at: [cx, sy - 0.006, z0 + 0.2] });
  // her scarf over the hook: two soft folded tails, one longer
  const zs = z0 + 0.222, top = sy - 0.045;
  for (const [sx, len, dz, ph] of [[-0.028, 0.56, -0.012, 0.4], [0.03, 0.44, 0.02, 2.1]]) {
    const R = 14, Q = 15, P = [], U = [], I = [];
    for (let i = 0; i <= R; i++) {
      const t = i / R, w = 0.018 + 0.044 * Math.pow(Math.min(1, t * 3), 0.7), th = 0.016 + 0.006 * Math.sin(t * 9 + ph);
      const mx = cx + sx * Math.pow(Math.min(1, t * 2.6), 0.8) + Math.sin(t * 6 + ph) * 0.006, mz = zs + dz * Math.min(1, t * 5) + Math.sin(t * 4 + ph) * 0.006;
      const y = top + 0.012 * Math.sqrt(Math.max(0, 1 - (t * 14) ** 2)) - t * len;
      for (let q = 0; q <= Q; q++) {
        const a = (q / Q) * Math.PI * 2, f = 1 + 0.30 * Math.sin(a * 5 + ph + t * 2.5) * Math.min(1, t * 5);
        P.push(mx + Math.cos(a) * w * (0.92 + 0.08 * f), y - (i === R ? 0.006 * Math.sin(a * 4 + ph) : 0), mz + Math.sin(a) * th * f);
        U.push(q / Q, 1 - t);
        if (i < R && q < Q) { const b = i * (Q + 1) + q; I.push(b, b + 1, b + Q + 1, b + 1, b + Q + 2, b + Q + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    // close the seam of the normals
    const nn = g.attributes.normal;
    for (let i = 0; i <= R; i++) { const a = i * (Q + 1), b = a + Q; const v = new THREE.Vector3().fromBufferAttribute(nn, a).add(new THREE.Vector3().fromBufferAttribute(nn, b)).normalize(); nn.setXYZ(a, v.x, v.y, v.z); nn.setXYZ(b, v.x, v.y, v.z); }
    scarf.add(g, KNIT, N, { keepUv: true, shade: (p) => 0.7 + 0.3 * Math.min(1, Math.max(0, (p.z - zs + 0.02) / 0.04)) });
  }
  const hinge = [cx - dw / 2, cy, zf];
  door(dk, cx, cy, 3, true);
  for (let i = 0; i < dk.pos.length; i++) dk.pos[i] -= hinge[i % 3];
  dkTag.add(plane(0.11, 0.045), [0, 0, 1, 1], 1, { fit: true });
  await write('locker_block', 'locker', [['lockers', 'locker', body], ['scarf', 'locker', scarf], ['door_dk', 'locker', dk, hinge], ['tag', 'tag', dkTag, [dw / 2, 0.2, dt + 0.0012], 'door_dk']], { tag: (m) => m.setBaseColorFactor([0.85, 0.8, 0.68, 1]).setRoughnessFactor(0.7).setMetallicFactor(0) });
}

// ================================================================ museum showcase
{
  const N = 1024, W1 = [4, 4, 1016, 500], W2 = [520, 512, 500, 250], FELT = [4, 512, 508, 508], BRASS = [520, 772, 120, 120], BLACK = [650, 772, 120, 120];
  const p = new Part(), glass = new Part();
  const w = (g, at, o = {}) => p.add(g, o.r ?? W1, N, { grain: true, ppm: 700, at, ...o });
  const W = 1.52, D = 0.66, low = (q) => 0.55 + 0.45 * Math.min(1, q.y / 0.25);
  w(box(1.44, 0.08, 0.58), [0, 0.04, 0], { shade: 0.5 });
  w(slab(1.48, 0.76, 0.6, 0.004), [0, 0.46, 0], { shade: low });
  w(slab(1.52, 0.66, 0.024, 0.006).applyMatrix4(rot(-Math.PI / 2)), [0, 0.852, 0]);
  w(slab(1.49, 0.63, 0.04, 0.004).applyMatrix4(rot(-Math.PI / 2)), [0, 0.884, 0], { shade: 0.9 });
  // two framed doors: stiles and rails round a sunk panel
  for (const s of [-1, 1]) {
    const x = s * 0.355, y = 0.46, z = 0.3, dw = 0.69, dh = 0.7, f = 0.075;
    w(box(dw + 0.012, dh + 0.012, 0.002), [x, y, z + 0.0005], { shade: 0.12 });
    for (const q of [-1, 1]) {
      w(slab(f, dh, 0.02, 0.003), [x + (q * (dw - f)) / 2, y, z + 0.01], { r: q < 0 ? W1 : W2 });
      w(slab(dw - 2 * f, f, 0.02, 0.003), [x, y + (q * (dh - f)) / 2, z + 0.01], { shade: 0.95 });
    }
    const pw = dw - 2 * f, ph = dh - 2 * f;
    w(plane(pw, ph), [x, y, z + 0.003], { shade: 0.42 });
    w(slab(pw - 0.05, ph - 0.05, 0.014, 0.006), [x, y, z + 0.007], { r: s < 0 ? W2 : W1, shade: 0.95 });
    // brass knob and keyhole
    const kx = x - s * (dw / 2 - f / 2), K = [[0, 0.028], [0.009, 0.027], [0.014, 0.021], [0.013, 0.014], [0.006, 0.01], [0.006, 0.003], [0.013, 0.001], [0.013, 0]].reverse().map((v) => new THREE.Vector2(...v));
    p.add(new THREE.LatheGeometry(K, 14).applyMatrix4(rot(Math.PI / 2)), BRASS, N, { at: [kx, 0.5, z + 0.02] });
    if (s > 0) { p.add(new THREE.CylinderGeometry(0.01, 0.01, 0.002, 14).applyMatrix4(rot(Math.PI / 2)), BRASS, N, { at: [kx, 0.42, z + 0.021] }); p.add(plane(0.004, 0.01), BLACK, N, { at: [kx, 0.42, z + 0.0222] }); }
    for (const q of [-1, 1]) p.add(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8), BRASS, N, { at: [x + s * (dw / 2 + 0.005), y + q * 0.24, z + 0.014], shade: 0.8 });
  }
  // glass part: felt floor and back, posts, roof
  const y0 = 0.904, y1 = 1.87, hh = y1 - y0, px = 0.725, pz = 0.295;
  p.add(box(1.43, 0.016, 0.57), FELT, N, { at: [0, 0.912, 0], ppm: 340, shade: (q) => 0.62 + 0.38 * Math.min(1, (q.z + 0.285) / 0.25) });
  p.add(plane(1.43, hh), FELT, N, { at: [0, y0 + hh / 2, -0.28], ppm: 340, shade: 0.85 });
  w(box(1.45, hh, 0.012), [0, y0 + hh / 2, -0.29], { shade: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w(slab(0.032, hh, 0.032, 0.004), [sx * px, y0 + hh / 2, sz * pz]);
  for (const sz of [-1, 1]) w(slab(1.42, 0.02, 0.026, 0.003), [0, y0 + 0.01, sz * pz], { r: W2 });
  for (const sx of [-1, 1]) w(slab(0.56, 0.02, 0.026, 0.003).applyMatrix4(rot(0, Math.PI / 2)), [sx * px, y0 + 0.01, 0], { r: W2 });
  w(slab(1.49, 0.63, 0.04, 0.004).applyMatrix4(rot(-Math.PI / 2)), [0, 1.89, 0], { shade: (q, f) => (f.y < -0.5 ? 0.45 : 0.92) });
  w(slab(1.52, 0.66, 0.026, 0.007).applyMatrix4(rot(-Math.PI / 2)), [0, 1.923, 0]);
  w(slab(1.44, 0.58, 0.016, 0.005).applyMatrix4(rot(-Math.PI / 2)), [0, 1.942, 0], { shade: 0.9 });
  for (const sx of [-1, 1]) for (const z of [-0.23, 0.02]) p.add(new THREE.CylinderGeometry(0.005, 0.005, 0.022, 8).applyMatrix4(rot(0, 0, Math.PI / 2)), BRASS, N, { at: [sx * 0.7, 1.389, z] });
  const gl = (g, at) => glass.add(g, [0, 0, 1, 1], 1, { fit: true, at });
  gl(plane(1.42, hh), [0, y0 + hh / 2, pz]);
  for (const s of [-1, 1]) gl(plane(0.56, hh).applyMatrix4(rot(0, (s * Math.PI) / 2)), [s * px, y0 + hh / 2, 0]);
  gl(box(1.4, 0.007, 0.32), [0, 1.4, -0.11]);
  await write('museum_showcase', 'showcase', [['case', 'showcase', p], ['glass', 'glass', glass]], { glass: (m) => m.setBaseColorFactor([0.78, 0.88, 0.86, 0.15]).setRoughnessFactor(0.05).setMetallicFactor(0).setAlphaMode('BLEND') });
}

// ================================================================ Dilnoza's phone
{
  const N = 512, CASE = [2, 2, 190, 380], STICK = [200, 2, 160, 80], GLASS = [200, 90, 80, 80], METAL = [290, 90, 80, 80], LENS = [380, 90, 80, 80], STRAP = [200, 180, 300, 40];
  const p = new Part(), scr = new Part(), W = 0.0756, H = 0.1516, T = 0.0105, b = 0.0022;
  /** Smooth normals across the rounded rim (Extrude gives flat ones). */
  const soft = (g, c) => {
    const P = g.attributes.position, n = g.attributes.normal, m = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(P.getComponent(i, k) * 1e6)).join();
    for (let i = 0; i < P.count; i++) { if (Math.abs(n.getZ(i)) > 0.999) continue; const k = key(i); m.set(k, (m.get(k) ?? new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(n, i))); }
    for (let i = 0; i < P.count; i++) { const v = m.get(key(i)); if (v && Math.abs(n.getZ(i)) <= 0.999) { const u = v.clone().normalize(); n.setXYZ(i, u.x, u.y, u.z); } }
    return g;
  };
  const shell = new THREE.ExtrudeGeometry(round(W - 2 * b, H - 2 * b, 0.0095), { depth: T - 0.001 - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -T / 2 + b);
  p.add(soft(shell), CASE, N, { fit: true, axis: 2 });
  // raised lip round the screen
  const lip = round(W - 0.0024, H - 0.0024, 0.0105);
  lip.holes.push(round(0.0706, 0.1466, 0.0085, true));
  p.add(soft(new THREE.ExtrudeGeometry(lip, { depth: 0.0006, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1, curveSegments: 5 })), CASE, N, { fit: true, axis: 2, at: [0, 0, T / 2 - 0.0011] });
  const front = (g, z, r, o = {}) => p.add(g, r, N, { at: [o.x ?? 0, o.y ?? 0, z], ppm: 900, ...o });
  front(new THREE.ShapeGeometry(round(0.0712, 0.1472, 0.0088), 5), T / 2 - 0.0009, GLASS);
  front(new THREE.CircleGeometry(0.0014, 10), T / 2 - 0.0006, LENS, { y: 0.0675 });
  const sg = new THREE.ShapeGeometry(round(0.0664, 0.1424, 0.0065), 5);
  scr.add(sg, [0, 0, 1, 1], 1, { fit: true, axis: 2, at: [0, 0, T / 2 - 0.0007] });
  // camera: island with three lenses and a flash, seen from the back at the upper left
  const back = (g, x, y, z, r, o = {}) => p.add(g.applyMatrix4(rot(0, Math.PI, 0)), r, N, { at: [x, y, -T / 2 - z], ppm: 900, ...o });
  const cx = 0.0205, cy = 0.0565;
  back(soft(new THREE.ExtrudeGeometry(round(0.027, 0.029, 0.006), { depth: 0.0008, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 4 })), cx, cy, -0.0002, METAL, { shade: 0.45 });
  for (const [x, y] of [[0.0062, 0.0068], [0.0062, -0.0068], [-0.0066, 0]]) {
    back(new THREE.LatheGeometry([[0.0054, 0], [0.0054, 0.0013], [0.0047, 0.0015], [0.0044, 0.0010]].map((v) => new THREE.Vector2(...v)), 18).applyMatrix4(rot(Math.PI / 2)), cx + x, cy + y, 0.0012, METAL);
    back(new THREE.CircleGeometry(0.0045, 18), cx + x, cy + y, 0.0023, LENS);
    back(new THREE.CircleGeometry(0.0016, 10), cx + x, cy + y, 0.0024, METAL, { shade: 0.12 });
  }
  back(new THREE.CircleGeometry(0.0017, 10), cx - 0.0068, cy + 0.0098, 0.0014, STICK.map((v, i) => (i > 1 ? 12 : v + 12)), { fit: true });
  // buttons, port, speaker holes
  for (const [s, y, h] of [[1, 0.026, 0.012], [-1, 0.034, 0.01], [-1, 0.02, 0.01]]) p.add(slab(h, 0.0026, 0.0012, 0.0004).applyMatrix4(rot(0, 0, Math.PI / 2)).applyMatrix4(rot(0, (s * Math.PI) / 2)), CASE, N, { at: [(s * W) / 2 + s * 0.0003, y, 0], shade: 0.8 });
  const under = (g, x) => p.add(g.applyMatrix4(rot(Math.PI / 2)), LENS, N, { at: [x, -H / 2 - 0.00008, 0], ppm: 900 });
  under(new THREE.ShapeGeometry(round(0.009, 0.0032, 0.0015), 3), 0);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) under(new THREE.CircleGeometry(0.0007, 6), s * (0.012 + i * 0.0032));
  // sticker with one corner lifting
  const st = new THREE.PlaneGeometry(0.034, 0.017, 8, 4), sp = st.attributes.position;
  for (let i = 0; i < sp.count; i++) { const d = Math.max(0, sp.getX(i) / 0.017 + sp.getY(i) / 0.0085 - 1.1); sp.setZ(i, d * d * 0.0035); }
  st.computeVertexNormals();
  back(st, 0, -0.022, 0.00012, STICK, { keepUv: true });
  // woven wrist strap: a loop hanging from the lower corner, flat enough to lie on the floor
  const c = new THREE.CatmullRomCurve3([[0.031, -0.0735], [0.036, -0.088], [0.0445, -0.112], [0.036, -0.139], [0.016, -0.146], [0.004, -0.13], [0.011, -0.107], [0.0245, -0.09], [0.0305, -0.0745]].map(([x, y], i) => new THREE.Vector3(x, y, -0.0032 + (i > 6 ? 0.0014 : 0))));
  const S = 26, P = [], U = [], I = [], q = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i <= S; i++) {
    c.getPoint(i / S, q); c.getTangent(i / S, t);
    const nx = -t.y, ny = t.x, hw = 0.0028 * Math.min(1, 0.55 + 4 * Math.min(i / S, 1 - i / S));
    for (const [a, z] of [[-1, 0.0005], [1, 0.0005], [1, -0.0005], [-1, -0.0005], [-1, 0.0005]]) { P.push(q.x + nx * hw * a, q.y + ny * hw * a, q.z + z); U.push(i / S, a > 0 ? 1 : 0); }
    if (i < S) for (let k = 0; k < 4; k++) { const v = i * 5 + k; I.push(v, v + 5, v + 1, v + 1, v + 5, v + 6); }
  }
  const sgm = new THREE.BufferGeometry();
  sgm.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sgm.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); sgm.setIndex(I);
  const flat = sgm.toNonIndexed(); flat.computeVertexNormals();
  p.add(flat, STRAP, N, { keepUv: true });
  p.add(new THREE.TorusGeometry(0.0022, 0.0006, 5, 10), METAL, N, { at: [0.0312, -0.0762, -0.0026] });
  await write('phone_dilnoza', 'phone', [['phone', 'phone', p], ['screen', 'screen', scr]], { screen: (m) => m.setBaseColorFactor([0, 0, 0, 1]).setRoughnessFactor(0.1).setMetallicFactor(0) });
}
