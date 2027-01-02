// Story props built from code: node build.mjs <dir with the PNGs of textures.py> <out dir>
// Metres, Y up, front +Z. locker_block / museum_showcase: origin at the bottom centre; phone_dilnoza: at its middle.
// Then pack each file with ../prop-pipeline.mjs.
import { Document, NodeIO } from '@gltf-transform/core';
import { weld, dedup, prune } from '@gltf-transform/functions';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
      if (o.pick && !o.pick(F)) continue;
      const f = [Math.abs(F.x), Math.abs(F.y), Math.abs(F.z)], ax = o.axis ?? (f[2] >= f[0] && f[2] >= f[1] ? 2 : f[0] >= f[1] ? 0 : 1);
      [A, B, C].forEach((p, k) => {
        // o.post places the part after its texture has been laid on
        const w = p.clone(), v = new THREE.Vector3().fromBufferAttribute(N, i + k);
        if (o.post) w.applyMatrix4(o.post), v.transformDirection(o.post);
        this.pos.push(w.x, w.y, w.z);
        this.nor.push(v.x, v.y, v.z);
        this.uv.push(...(o.keepUv ? [(reg[0] + g.attributes.uv.getX(i + k) * reg[2]) / n, (reg[1] + (1 - g.attributes.uv.getY(i + k)) * reg[3]) / n] : uvOf(o.flipBack && F.z < -0.1 ? new THREE.Vector3(bb.min.x + bb.max.x - p.x, p.y, p.z) : p, ax)));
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

/** Skin over rows of points; uv.x along a row, uv.y by row (v[j]); `flip` turns it inside out. */
const loft = (rows, v, closed, flip) => {
  const n = rows[0].length, pos = rows.flat(2), uv = rows.flatMap((r, j) => r.map((_, i) => [i / (n - 1), v[j]])).flat(), idx = [];
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(...(flip ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const M = g.attributes.normal;
  if (closed) for (let j = 0; j < rows.length; j++) { const a = j * n, b = a + n - 1, u = new THREE.Vector3().fromBufferAttribute(M, a).add(new THREE.Vector3().fromBufferAttribute(M, b)).normalize(); M.setXYZ(a, u.x, u.y, u.z); M.setXYZ(b, u.x, u.y, u.z); }
  return g;
};

async function write(name, atlas, nodes, extra = {}) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  const mats = {};
  const mat = (m) => {
    if (mats[m]) return mats[m];
    const x = (mats[m] = doc.createMaterial(m));
    if (m.endsWith('_2s')) x.setDoubleSided(true);
    if (m.includes('_clip')) x.setAlphaMode('MASK').setAlphaCutoff(0.5);
    if (extra[m]) return extra[m](x, doc), x;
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

// ================================================================ books: one half = board, paper block and a page that swells near the gutter
/** Page surface height over the block, x from the gutter (0) to the fore edge (w). */
const swell = (x, w, b) => b * (Math.pow(Math.max(0, 1 - x / w), 1.4) * 1.55 * (1 - Math.exp((-x / w) * 14)) - 0.9 * Math.exp((-x / w) * 22));
/** Adds the right (s = 1) or left (s = -1) half of an open book facing +Z: gutter at x = 0, outside of the board at z = 0. */
function half(P, s, { w, h, bt, t, b, over, atlas: n, cover, sheets, fore, page, pagePart, back }) {
  const cw = w + over, ch = h + 2 * over, X = 10;
  const board = slab(cw, ch, bt, Math.min(0.0008, bt / 3));
  P.add(board, cover, n, { fit: true, axis: 2, at: [s * (cw / 2 + 0.001), 0, bt / 2], shade: 1 });
  if (back) back(s);
  const strip = (part, reg, m, quads, o) => {
    const g = new THREE.BufferGeometry(), v = [], u = [];
    for (const [a, q, c, d] of quads) for (const k of s > 0 ? [a, q, c, a, c, d] : [a, c, q, a, d, c]) { v.push(k[0] * s, k[1], k[2]); u.push(k[3] ?? 0, k[4] ?? 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals();
    if (o.smooth) { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const x = Math.abs(v[i * 3]), e = w * 0.01, sl = (swell(x + e, w, b) - swell(Math.max(0, x - e), w, b)) / (x < e ? e + x : 2 * e); const q = new THREE.Vector3(-sl * s, 0, 1).normalize(); N.setXYZ(i, q.x, q.y, q.z); } }
    part.add(g, reg, m, { keepUv: true, ...o });
  };
  const xs = Array.from({ length: X + 1 }, (_, i) => w * Math.pow(i / X, 1.7)), z = (x) => bt + t + swell(x, w, b), y = h / 2, top = [], ends = [];
  for (let i = 0; i < X; i++) {
    const [a, c] = [xs[i], xs[i + 1]], u = (x) => (s > 0 ? x / w : 1 - x / w);
    top.push([[a, -y, z(a), u(a), 0], [c, -y, z(c), u(c), 0], [c, y, z(c), u(c), 1], [a, y, z(a), u(a), 1]]);
    ends.push([[a, -y, bt, a / w, 0], [c, -y, bt, c / w, 0], [c, -y, z(c), c / w, 1], [a, -y, z(a), a / w, 1]], [[c, y, bt, c / w, 0], [a, y, bt, a / w, 0], [a, y, z(a), a / w, 1], [c, y, z(c), c / w, 1]]);
  }
  strip(pagePart ?? P, pagePart ? [0, 0, 1, 1] : page, pagePart ? 1 : n, top, { smooth: true, shade: (p) => 0.62 + 0.38 * Math.min(1, Math.abs(p.x) / (w * 0.13)) });
  strip(P, sheets, n, ends, {});
  strip(P, fore, n, [[[w, -y, bt, 0, 0], [w, y, bt, 0, 1], [w, y, z(w), 1, 1], [w, -y, z(w), 1, 0]]], {});
}
const pageMat = (m, doc) => m.setBaseColorTexture(doc.createTexture('page').setImage(readFileSync(`${TEX}/page_base.png`)).setMimeType('image/png')).setRoughnessFactor(0.88).setMetallicFactor(0);

// ================================================================ class journal: turn "front" by 180 degrees about Y (pivot in the page plane) to shut it
{
  const N = 1024, COVER = [4, 4, 492, 660], SPINE = [504, 4, 80, 660], SHEETS = [592, 4, 428, 60], FORE = [592, 70, 60, 594], PAPER = [660, 70, 300, 300], RED = [660, 380, 40, 284];
  const bt = 0.003, t = 0.012, Z = bt + t, o = { w: 0.19, h: 0.2533, bt, t, b: 0.0035, over: 0.006, atlas: N, cover: COVER, sheets: SHEETS, fore: FORE };
  const front = new Part(), back = new Part(), pl = new Part(), pr = new Part(), so = new Part(), sc = new Part();
  half(front, -1, { ...o, pagePart: pl });
  half(back, 1, { ...o, pagePart: pr });
  // ribbon: down the gutter and out at the bottom
  const pts = [[0.004, 0.126, 0.0135], [0.0035, 0.0, 0.0140], [0.006, -0.1, 0.0150], [0.0085, -0.127, 0.0158], [0.011, -0.135, 0.0125], [0.0125, -0.15, 0.0075], [0.017, -0.166, 0.006]], v = [], u = [];
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], q = [[a[0] - 0.003, a[1], a[2]], [b[0] - 0.003, b[1], b[2]], [b[0] + 0.003, b[1], b[2] + 0.0004], [a[0] + 0.003, a[1], a[2] + 0.0004]]; for (const f of [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]]) for (const k of f) v.push(...q[k].map((x, j) => x + (j === 2 && f[1] === 2 ? -0.0002 : 0))); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); rg.computeVertexNormals();
  back.add(rg, RED, N);
  so.add(slab(0.034, 0.2653, 0.003, 0.0008), SPINE, N, { fit: true, axis: 2, at: [0, 0, 0.0008] });
  // shut: a rounded spine on the hinge side
  const R = 8, sv = [];
  const arc = (i) => { const a = -Math.PI / 2 - (i / R) * Math.PI; return [Math.cos(a) * 0.0065 + 0.0015, Z + Math.sin(a) * (Z + 0.0002)]; };
  for (let i = 0; i < R; i++) { const [x0, z0] = arc(i), [x1, z1] = arc(i + 1), y = 0.13265; for (const p of [[x0, -y, z0], [x1, y, z1], [x1, -y, z1], [x0, -y, z0], [x0, y, z0], [x1, y, z1]]) sv.push(...p); for (const s of [-1, 1]) for (const p of s < 0 ? [[x0, -y, z0], [x1, -y, z1], [0.0015, -y, Z]] : [[x0, y, z0], [0.0015, y, Z], [x1, y, z1]]) sv.push(...p); }
  for (let i = 0; i < sv.length; i += 9) for (let k = 0; k < 3; k++) [sv[i + 3 + k], sv[i + 6 + k]] = [sv[i + 6 + k], sv[i + 3 + k]];
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sg.computeVertexNormals();
  for (let i = 0; i < sv.length / 3; i++) if (Math.abs(sg.attributes.normal.getY(i)) < 0.5) { const q = new THREE.Vector3((sv[i * 3] - 0.0015) / 0.0065, 0, (sv[i * 3 + 2] - Z) / Z).normalize(); sg.attributes.normal.setXYZ(i, q.x, 0, q.z); }
  sc.add(sg, SPINE, N, { fit: true, axis: 0 });
  for (const p of [front, pl]) for (let i = 2; i < p.pos.length; i += 3) p.pos[i] -= Z;
  await write('class_journal', 'journal', [['back', 'journal', back], ['page_right', 'page_right', pr, [0, 0, 0], 'back'], ['front', 'journal', front, [0, 0, Z]], ['page_left', 'page_left', pl, [0, 0, 0], 'front'], ['spine_open', 'journal', so], ['spine_shut', 'journal', sc]], { page_left: pageMat, page_right: pageMat });
}

// ================================================================ museum exhibits, each standing on its own origin
{
  const N = 1024, VELVET = [4, 4, 300, 250], WOOD = [310, 4, 400, 250], DARKW = [716, 4, 300, 120], C1 = [4, 260, 220, 300], C2 = [230, 260, 220, 300], C3 = [456, 260, 220, 300], SHEETS = [682, 260, 338, 60], PRINT = [682, 326, 220, 300], STEEL = [906, 326, 100, 100], BLACK = [906, 430, 100, 100], BROWN = [906, 534, 100, 60], CHINA = [4, 566, 220, 150], INK = [230, 566, 60, 60], RIB = (i) => [300 + i * 66, 566, 60, 100], FACE = (i) => [4 + i * 186, 724, 180, 180], BADGE = [4, 910, 110, 110];
  const nodes = [], M4 = THREE.Matrix4;
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  {
    // medals pinned to a sloped velvet cushion
    const p = new Part(), W = 0.5, L = 0.17, sl = 0.62, T = M(0, 0.016, 0.075, -Math.PI / 2 + sl).multiply(M(0, L / 2, 0));
    const c = new THREE.BoxGeometry(W, L, 0.024, 10, 6, 1), q = c.attributes.position;
    for (let i = 0; i < q.count; i++) if (q.getZ(i) > 0) { const a = Math.max(Math.abs(q.getX(i)) / (W / 2) * 1.0, 0), b = Math.abs(q.getY(i)) / (L / 2); q.setZ(i, 0.012 - 0.012 * Math.max(Math.pow(a, 14), Math.pow(b, 8))); }
    c.computeVertexNormals();
    p.add(c, VELVET, N, { m: T, ppm: 520 });
    p.add(box(W - 0.06, 0.09, 0.01), DARKW, N, { m: M(0, 0.045, -0.052, -0.12), grain: true });
    p.add(slab(W + 0.01, 0.012, 0.19, 0.002), DARKW, N, { at: [0, 0.006, -0.005], grain: true });
    for (let i = 0; i < 5; i++) {
      const at = (x, y, z, rz = 0) => T.clone().multiply(M((i - 2) * 0.092 + x, y + (i % 2 ? -0.004 : 0.004), 0.0125 + z, 0, 0, rz));
      const r = 0.0185 + (i === 2 ? 0.002 : 0);
      const s = new THREE.Shape([[-0.016, 0.026], [0.016, 0.026], [0.016, -0.006], [0, -0.02], [-0.016, -0.006]].map((v) => new THREE.Vector2(...v)));
      p.add(new THREE.ExtrudeGeometry(s, { depth: 0.0014, bevelEnabled: false }), RIB(i), N, { fit: true, axis: 2, m: at(0, 0.035, 0) });
      p.add(slab(0.034, 0.005, 0.003, 0.001), STEEL, N, { m: at(0, 0.061, 0.0012) });
      p.add(new THREE.TorusGeometry(0.0042, 0.0008, 5, 12), STEEL, N, { m: at(0, 0.0125, 0.0016) });
      const tilt = [0.06, -0.09, 0.03, 0.1, -0.05][i];
      const disc = new THREE.LatheGeometry([[0, 0.0034], [r * 0.9, 0.0034], [r, 0.0028], [r, 0.0004], [r * 0.95, 0]].map((v) => new THREE.Vector2(...v)).reverse(), 28).applyMatrix4(rot(Math.PI / 2));
      p.add(disc, FACE(i), N, { fit: true, axis: 2, m: at(0, 0.0095 - r, 0, tilt) });
    }
    nodes.push(['medals', 'exhibits', p]);
  }
  const book = { bt: 0.0025, over: 0.004, atlas: N, sheets: SHEETS, fore: [682, 260, 60, 60], page: PRINT };
  {
    const p = new Part(), q = new Part();
    for (const s of [-1, 1]) half(q, s, { ...book, w: 0.142, h: 0.212, t: s < 0 ? 0.009 : 0.015, b: 0.005, cover: C3 });
    // the two sides are not equally thick: lay it flat on the felt
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(q.nor, 3)); f.applyMatrix4(rot(-Math.PI / 2));
    p.pos = [...f.attributes.position.array]; p.nor = [...f.attributes.normal.array]; p.uv = q.uv; p.col = q.col;
    nodes.push(['book_open', 'exhibits', p]);
  }
  {
    // two shut books, one on the other
    const p = new Part();
    for (const [cover, w, h, th, y, a, x] of [[C2, 0.16, 0.225, 0.036, 0, 0.12, 0], [C1, 0.142, 0.205, 0.028, 0.0365, -0.2, 0.004]]) {
      const m = (dx, dy, dz) => M(x, y, 0, 0, a).multiply(M(dx, dy, dz));
      for (const k of [0, 1]) p.add(slab(w, h, 0.0028, 0.0008).applyMatrix4(rot(k ? -Math.PI / 2 : Math.PI / 2)), cover, N, { fit: true, axis: 1, m: m(0, k ? th - 0.0014 : 0.0014, 0) });
      p.add(box(w - 0.006, th - 0.005, h - 0.01), SHEETS, N, { m: m(-0.002, th / 2, 0), fit: true, turn: false });
      const sp = new THREE.CylinderGeometry(th / 2, th / 2, h, 10, 1, false, Math.PI, Math.PI).applyMatrix4(new M4().makeScale(0.42, 1, 1)).applyMatrix4(rot(Math.PI / 2));
      p.add(sp, [cover[0] + 60, cover[1] + 40, 60, 220], N, { m: m(-w / 2 + 0.001, th / 2, 0), axis: 0, fit: true, turn: true });
    }
    nodes.push(['book_stack', 'exhibits', p]);
  }
  {
    // school abacus leaning on its foot
    const p = new Part(), W = 0.36, H = 0.27, T = M(0, 0.004, 0.03, -0.24), w = (g, x, y, z) => p.add(g, WOOD, N, { grain: true, m: T.clone().multiply(M(x, y, z)), ppm: 900 });
    for (const s of [-1, 1]) { w(slab(0.02, H, 0.024, 0.003), s * (W / 2 - 0.01), H / 2, 0); w(slab(W - 0.04, 0.02, 0.022, 0.003), 0, H / 2 + s * (H / 2 - 0.01), 0); }
    p.add(slab(0.05, 0.2, 0.008, 0.002), WOOD, N, { grain: true, m: M(0, 0.094, -0.085, 0.36) });
    const bead = [[0.002, -0.0052], [0.0088, -0.0026], [0.0088, 0.0026], [0.002, 0.0052]].map((v) => new THREE.Vector2(...v));
    for (let i = 0; i < 9; i++) {
      const y = 0.034 + i * 0.0252, n = i === 2 ? 4 : 10, out = [0, 3, 1, 0, 6, 0, 2, 0, 1][i];
      p.add(new THREE.CylinderGeometry(0.0011, 0.0011, W - 0.04, 5, 1, true).applyMatrix4(rot(0, 0, Math.PI / 2)), STEEL, N, { m: T.clone().multiply(M(0, y, 0)) });
      for (let k = 0; k < n; k++) {
        const x = k < n - out ? 0.152 - k * 0.0112 : -0.152 + (n - 1 - k) * 0.0112;
        p.add(new THREE.LatheGeometry(bead, 8).applyMatrix4(rot(0, 0, Math.PI / 2)), n === 10 && (k === 4 || k === 5) ? BLACK : BROWN, N, { m: T.clone().multiply(M(x, y, 0)), ppm: 1500 });
      }
    }
    nodes.push(['abacus', 'exhibits', p]);
  }
  {
    // porcelain inkwell with dry ink and a dip pen on a small stand
    const p = new Part();
    p.add(slab(0.2, 0.12, 0.016, 0.003).applyMatrix4(rot(-Math.PI / 2)), DARKW, N, { at: [0, 0.008, 0], grain: true });
    const pot = [[0.0, 0.0], [0.028, 0.0], [0.032, 0.004], [0.033, 0.02], [0.029, 0.036], [0.022, 0.043], [0.0165, 0.045], [0.0135, 0.043], [0.0095, 0.03], [0.0088, 0.024]].map((v) => new THREE.Vector2(...v));
    p.add(new THREE.LatheGeometry(pot, 24), CHINA, N, { keepUv: true, at: [-0.045, 0.016, -0.012], shade: (v) => 0.75 + 0.25 * Math.min(1, (v.y - 0.016) / 0.012) });
    p.add(new THREE.CircleGeometry(0.0125, 14).applyMatrix4(rot(-Math.PI / 2)), INK, N, { at: [-0.045, 0.0165 + 0.036, -0.012] });
    for (const x of [0.01, 0.07]) p.add(slab(0.008, 0.016, 0.03, 0.002), DARKW, N, { at: [x, 0.023, 0.018] });
    const lie = M(0.04, 0.0345, 0.018, 0, 0.0, -Math.PI / 2 - 0.03);
    p.add(new THREE.LatheGeometry([[0.0, -0.078], [0.0018, -0.077], [0.003, -0.05], [0.0036, 0.03], [0.0042, 0.05], [0.0034, 0.052]].map((v) => new THREE.Vector2(...v)), 10), WOOD, N, { m: lie, grain: true });
    p.add(new THREE.CylinderGeometry(0.0034, 0.0036, 0.012, 10, 1, true), STEEL, N, { m: lie.clone().multiply(M(0, 0.057, 0)) });
    p.add(new THREE.CylinderGeometry(0.0003, 0.0026, 0.026, 6, 1, true).applyMatrix4(new M4().makeScale(1, 1, 0.45)), STEEL, N, { m: lie.clone().multiply(M(0, 0.075, 0)), shade: 0.7 });
    nodes.push(['inkwell', 'exhibits', p]);
  }
  {
    const p = new Part(), T = M(0, 0.0, 0.0);
    p.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.03, 0], [0.03, 0], [0.012, 0.07], [-0.02, 0.07]].map((v) => new THREE.Vector2(...v))), { depth: 0.08, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }).translate(0, 0.002, -0.04).applyMatrix4(rot(0, -Math.PI / 2)), WOOD, N, { m: T, ppm: 900 });
    const a = Math.atan2(0.018, 0.07);
    const d = new THREE.LatheGeometry([[0, 0.0032], [0.019, 0.0032], [0.021, 0.0022], [0.021, 0]].map((v) => new THREE.Vector2(...v)).reverse(), 26).applyMatrix4(rot(Math.PI / 2));
    p.add(d, BADGE, N, { fit: true, axis: 2, m: M(0, 0.04, 0.0232, -a) });
    nodes.push(['school_badge', 'exhibits', p]);
  }
  {
    const p = new Part(), q = new Part(), T = M(0, 0.002, 0.03, -0.22), W = 0.24, H = 0.18, f = 0.02;
    const at = (x, y, z) => T.clone().multiply(M(x, y + H / 2, z));
    for (const s of [-1, 1]) { p.add(slab(f, H, 0.014, 0.004), DARKW, N, { m: at(s * (W - f) / 2, 0, 0), grain: true }); p.add(slab(W - 2 * f, f, 0.014, 0.004), DARKW, N, { m: at(0, s * (H - f) / 2, 0), grain: true }); }
    p.add(box(W - 0.01, H - 0.01, 0.003), DARKW, N, { m: at(0, 0, -0.006), shade: 0.6 });
    p.add(slab(0.05, 0.15, 0.004, 0.001), DARKW, N, { m: M(0, 0.0705, -0.05, 0.36), shade: 0.7 });
    q.add(plane(W - 2 * f, H - 2 * f), [0, 0, 1, 1], 1, { keepUv: true, m: at(0, 0, 0.001) });
    nodes.push(['photo_frame', 'exhibits', p], ['photo', 'photo', q, [0, 0, 0], 'photo_frame']);
  }
  await write('museum_exhibits', 'exhibits', nodes, { photo: pageMat });
}

// ================================================================ keys of room 202: the ring's middle is the origin, everything hangs below
{
  const N = 512, SH = JSON.parse(readFileSync(`${TEX}/keys.json`)), SHANK = [4, 338, 160, 170], STEEL = [170, 338, 160, 170], p = new Part(), R = 0.0141;
  const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
  const flat = (k, d, b) => {
    const s = new THREE.Shape(V(SH[k].outline));
    if (SH[k].hole.length) s.holes.push(new THREE.Path(V(SH[k].hole)));
    return new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 }).translate(0, 0, -d / 2 + b);
  };
  // the ring stands across the keys, so its wire goes through their holes
  const YAW = 1.12, wire = (t) => new THREE.Vector3(R * Math.sin(t), -R * Math.cos(t), 0).applyMatrix4(rot(0, YAW));
  class Coil extends THREE.Curve {
    getPoint(t) {
      const a = t * Math.PI * 2 * 1.82;
      return new THREE.Vector3(R * Math.sin(a), -R * Math.cos(a), (t - 0.5) * 0.0021);
    }
  }
  p.add(new THREE.TubeGeometry(new Coil(), 44, 0.00095, 5), STEEL, N, { m: rot(0, YAW), ppm: 3000 });
  const hang = (t, ry, rz) => new THREE.Matrix4().setPosition(wire(t)).multiply(rot(0, ry, rz));
  const A = hang(0.44, 0.18, -0.66), B = hang(0.02, -0.12, -0.2), C = hang(-0.44, -0.1, 0.4);
  p.add(flat('lever', 0.0026, 0.0005), SH.lever.reg, N, { fit: true, axis: 2, post: A });
  p.add(new THREE.LatheGeometry(V([[0.0001, -0.0545], [0.0019, -0.0538], [0.0024, -0.052], [0.0024, -0.0222], [0.0034, -0.0212], [0.0034, -0.0196], [0.0026, -0.0186], [0.003, -0.0168]]), 9), SHANK, N, { post: A, ppm: 3000 });
  p.add(flat('bit', 0.0022, 0.0003), SH.bit.reg, N, { fit: true, axis: 2, post: A });
  p.add(flat('yale', 0.0021, 0.0003), SH.yale.reg, N, { fit: true, axis: 2, post: B });
  p.add(flat('tag', 0.003, 0.0006), SH.tag.reg, N, { fit: true, axis: 2, post: C, flipBack: true });
  await write('key_202', 'key', [['keys', 'key', p]]);
}

// ================================================================ wall intercom: origin at the middle of the back, the cable goes up to the ceiling
{
  const N = 1024, FRONT = [4, 4, 480, 720], SIDE = [500, 4, 300, 300], BTN = [810, 4, 200, 200], SCREW = [810, 210, 120, 120], CABLE = [500, 310, 200, 200], METAL = [710, 340, 120, 120], CLIP = [500, 520, 200, 120];
  const p = new Part(), led = new Part(), TOP = 1.55, V = (a) => a.map((v) => new THREE.Vector2(...v));
  const body = () => new THREE.ExtrudeGeometry(round(0.148, 0.228, 0.01), { depth: 0.042, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, 0.002);
  const ao = (v) => 0.55 + 0.45 * Math.min(1, v.z / 0.02);
  p.add(body(), FRONT, N, { fit: true, axis: 2, pick: (f) => f.z > 0.35 });
  p.add(body(), SIDE, N, { shade: ao, pick: (f) => f.z <= 0.35 && f.z > -0.2 });
  p.add(slab(0.0385, 0.0385, 0.012, 0.0025), BTN, N, { fit: true, axis: 2, at: [0, -0.047, 0.051] });
  for (const x of [-0.064, 0.064]) p.add(new THREE.LatheGeometry(V([[0.0046, 0], [0.0042, 0.0014], [0.0001, 0.0021]]), 12).applyMatrix4(rot(Math.PI / 2)), SCREW, N, { fit: true, axis: 2, at: [x, -0.104, 0.0498] });
  p.add(new THREE.LatheGeometry(V([[0.0082, 0], [0.0078, 0.0022], [0.0062, 0.0026], [0.0055, 0.0008]]), 14).applyMatrix4(rot(Math.PI / 2)), METAL, N, { at: [0, -0.088, 0.0498] });
  led.add(new THREE.SphereGeometry(0.0054, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(rot(Math.PI / 2)), [0, 0, 1, 1], 1, { at: [0, -0.088, 0.0502] });
  // cable: out of the top, back to the wall, up
  const path = new THREE.CatmullRomCurve3([[0.03, 0.112, 0.02], [0.03, 0.13, 0.018], [0.031, 0.16, 0.0055], [0.029, 0.2, 0.0045], [0.031, 0.7, 0.0045], [0.029, 1.15, 0.0045], [0.03, TOP, 0.0045]].map((v) => new THREE.Vector3(...v)));
  p.add(new THREE.TubeGeometry(path, 26, 0.0034, 6), CABLE, N, { ppm: 1500 });
  p.add(new THREE.CylinderGeometry(0.0062, 0.0068, 0.008, 10), METAL, N, { at: [0.03, 0.122, 0.0195], shade: 0.5 });
  for (const y of [0.2, 0.62, 1.04, 1.46]) p.add(slab(0.018, 0.009, 0.0095, 0.002), CLIP, N, { at: [0.0315, y, 0.0048] });
  await write('intercom_wall', 'intercom', [['intercom', 'intercom', p], ['led', 'led', led]], { led: (x) => x.setBaseColorFactor([0.09, 0.005, 0.004, 1]).setEmissiveFactor([1, 0.06, 0.03]).setRoughnessFactor(0.2).setMetallicFactor(0) });
}

// ================================================================ museum niche of the old bell: origin at the bottom of the back; the shelf's top is at 0.22
{
  const N = 1024, W1 = [4, 4, 1016, 300], W2 = [512, 464, 508, 250], FRIEZE = [4, 312, 1016, 144], VELVET = [4, 464, 500, 530], BRASS = [512, 722, 120, 120], VAL = JSON.parse(readFileSync(`${TEX}/valance.json`));
  const p = new Part(), plq = new Part(), lamp = new Part(), Q = Math.PI / 2, V = (a) => a.map((v) => new THREE.Vector2(...v));
  const w = (g, at, o = {}) => p.add(g, o.r ?? W1, N, { grain: true, ppm: 750, at, ...o });
  const lying = (W, D, T, b) => slab(W, D, T, b).applyMatrix4(rot(-Q));
  // sides: straight above the shelf, a curved bracket below it
  const prof = [[0, 0], [0.24, 0], [0.262, 0.012], [0.272, 0.04], [0.3, 0.07], [0.352, 0.09], [0.395, 0.112], [0.4, 0.13], [0.4, 1.25], [0, 1.25]];
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(V(prof)), { depth: 0.032, bevelThickness: 0.004, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 }).translate(0, 0, -0.016).applyMatrix4(rot(0, -Q));
    w(g, [s * 0.5, 0, 0], { r: s < 0 ? W1 : W2, shade: (q, f) => (f.x * s < -0.5 ? 0.55 + 0.45 * Math.min(1, q.z / 0.3) : 0.6 + 0.4 * Math.min(1, q.z / 0.06)) });
    // raised bead down the front edge
    w(slab(0.014, 1.0, 0.012, 0.004), [s * 0.5, 0.74, 0.402], { r: W2 });
  }
  p.add(plane(0.96, 1.02), VELVET, N, { fit: true, axis: 2, at: [0, 0.73, 0.05] });
  // shelf, its deep front edge, the closed panel below
  w(lying(0.96, 0.4, 0.03, 0.002), [0, 0.205, 0.21], { r: W2, shade: (q, f) => (f.y < 0 ? 0.4 : 0.38 + 0.2 * Math.min(1, q.z / 0.2)) });
  w(slab(1.06, 0.106, 0.024, 0.004), [0, 0.167, 0.41]);
  w(slab(1.076, 0.016, 0.034, 0.005), [0, 0.108, 0.41], { r: W2 });
  w(slab(0.97, 0.09, 0.016, 0.003), [0, 0.06, 0.245], { shade: 0.6 });
  w(slab(0.84, 0.05, 0.014, 0.006), [0, 0.056, 0.258], { r: W2, shade: 0.75 });
  w(lying(0.97, 0.25, 0.016, 0.003), [0, 0.012, 0.127], { shade: 0.6 });
  // brass plate
  p.add(slab(0.356, 0.099, 0.004, 0.0015), BRASS, N, { at: [0, 0.168, 0.4235], shade: 0.75 });
  plq.add(plane(0.34, 0.085), [0, 0, 1, 1], 1, { keepUv: true, at: [0, 0.168, 0.4262] });
  // valance with a keel arch
  const val = new THREE.ExtrudeGeometry(new THREE.Shape(V(VAL.outline)), { depth: 0.014, bevelThickness: 0.002, bevelSize: 0.002, bevelOffset: -0.002, bevelSegments: 1 });
  p.add(val, VAL.reg, N, { fit: true, axis: 2, at: [0, 1.075, 0.372] });
  // roof, carved frieze in two halves, stepped cornice
  w(lying(0.97, 0.38, 0.02, 0.002), [0, 1.24, 0.19], { shade: 0.4 });
  for (const s of [-1, 1]) {
    p.add(plane(0.525, 0.074), FRIEZE, N, { fit: true, axis: 2, at: [s * 0.2625, 1.283, 0.418] });
    w(plane(0.41, 0.074).applyMatrix4(rot(0, s * Q)), [s * 0.525, 1.283, 0.213], { shade: 0.85 });
    w(slab(0.012, 0.074, 0.012, 0.003), [s * 0.523, 1.283, 0.416], { r: W2 });
  }
  w(lying(1.07, 0.43, 0.018, 0.005), [0, 1.24, 0.215], { r: W2 });
  w(lying(1.075, 0.434, 0.014, 0.004), [0, 1.325, 0.217], { r: W2, shade: 0.9 });
  w(lying(1.1, 0.458, 0.028, 0.009), [0, 1.346, 0.229]);
  // brass picture light behind the arch
  const shade = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 14).applyMatrix4(rot(0, 0, Q));
  p.add(shade, BRASS, N, { at: [0, 1.196, 0.3], ppm: 400 });
  for (const s of [-1, 1]) p.add(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 7, 1, true), BRASS, N, { at: [s * 0.1, 1.222, 0.3], shade: 0.7 });
  lamp.add(plane(0.27, 0.022).applyMatrix4(rot(Q)), [0, 0, 1, 1], 1, { at: [0, 1.1745, 0.3] });
  await write('bell_niche', 'niche', [['niche', 'niche', p], ['plaque', 'plaque', plq], ['lamp', 'lamp', lamp]], {
    plaque: (m, d) => m.setBaseColorTexture(d.createTexture('plaque').setImage(readFileSync(`${TEX}/plaque_base.png`)).setMimeType('image/png')).setRoughnessFactor(0.3).setMetallicFactor(0.6),
    lamp: (m) => m.setBaseColorFactor([1, 0.9, 0.7, 1]).setEmissiveFactor([1, 0.8, 0.5]).setRoughnessFactor(0.5).setMetallicFactor(0),
  });
}

// ================================================================ old two-seat school desk: origin at the middle of the floor, the pupils sit on the +Z side facing -Z
{
  const N = 1024, TOP = (y, h, x = 0, w = 1016) => [4 + x, 4 + y, w, h], BROWN = [4, 459, 1016, 250], SEAT = [4, 717, 1016, 180], EDGE = [4, 905, 400, 112], GEDGE = [412, 905, 300, 112], IRON = [720, 905, 100, 112], GLASS = [828, 905, 90, 112], DARK = [926, 905, 94, 112];
  const p = new Part(), Q = Math.PI / 2, V = (a) => a.map((v) => new THREE.Vector2(...v)), flatFace = (f) => Math.max(Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)) > 0.97;
  const T = (x, y, z, rx = 0) => rot(rx).setPosition(x, y, z);
  /** A board whose chamfers are worn to the wood; laid flat first, so the grain follows it, then placed by m. */
  const board = (make, m, o = {}) => {
    const r = o.r ?? BROWN, opt = { grain: true, ppm: 880, post: m, shade: o.shade };
    p.add(make(), r, N, { ...opt, fit: o.fit, axis: o.fit ? 2 : undefined, pick: (f) => flatFace(f) && (!o.fit || f.z > 0.5) });
    if (o.fit) p.add(make(), o.side ?? EDGE, N, { ...opt, pick: (f) => flatFace(f) && f.z <= 0.5 });
    p.add(make(), o.side ?? EDGE, N, { ...opt, pick: (f) => !flatFace(f) });
  };
  const S = 0.2, back = -0.33, yb = 0.77; // slope, where it starts, its height there
  const on = (s, up = 0) => [yb - Math.sin(S) * s + Math.cos(S) * up, back + Math.cos(S) * s + Math.sin(S) * up];
  const sloped = (x, s, up) => { const [y, z] = on(s, up); return T(x, y, z, -Q + S); };
  const green = { fit: true, side: GEDGE };
  board(() => slab(1.16, 0.12, 0.024, 0.003), T(0, yb - 0.012, back - 0.06, -Q), { ...green, r: TOP(0, 105) });
  board(() => slab(1.16, 0.218, 0.022, 0.003), sloped(0, 0.11, -0.011), { ...green, r: TOP(105, 193) });
  for (const s of [-1, 1]) {
    board(() => slab(0.577, 0.168, 0.022, 0.003), sloped(s * 0.29, 0.306, -0.011), { ...green, r: TOP(298, 149, s < 0 ? 0 : 511, 505) });
    for (const x of [0.13, 0.45]) {
      const [y, z] = on(0.221, 0.001);
      p.add(slab(0.045, 0.05, 0.003, 0.0008), IRON, N, { post: T(s * x, y, z, -Q + S) });
      p.add(new THREE.CylinderGeometry(0.0038, 0.0038, 0.046, 7).applyMatrix4(rot(0, 0, Q)), IRON, N, { post: T(s * x, y + 0.002, z), shade: 0.8 });
      for (const [a, b] of [[-0.014, -0.016], [0.014, -0.016], [-0.014, 0.016], [0.014, 0.016]]) p.add(new THREE.CircleGeometry(0.0032, 6), DARK, N, { post: T(s * x, y, z, -Q + S).multiply(T(a, b, 0.0018)) });
    }
  }
  // inkwell of dark glass in the right hole
  p.add(new THREE.LatheGeometry(V([[0.0275, 0], [0.0275, 0.0035], [0.022, 0.005], [0.0125, 0.0042], [0.0105, 0.001], [0.0105, -0.006], [0.0001, -0.006]]), 18), GLASS, N, { at: [0.08, yb + 0.0004, back - 0.0585] });
  // sides: desk part and bench part on one runner
  const desk = [[0.13, 0.065], [0.385, 0.065], [0.36, 0.2], [0.345, 0.34], [0.37, 0.46], [0.42, 0.55], [0.435, yb - 0.026], [0.33, yb - 0.026], [-0.03, yb - 0.1], [-0.03, 0.62], [0.02, 0.56], [0.1, 0.47], [0.145, 0.34], [0.15, 0.2]];
  const bench = [[-0.42, 0.065], [-0.17, 0.065], [-0.19, 0.17], [-0.16, 0.29], [-0.1, 0.36], [-0.09, 0.405], [-0.375, 0.405], [-0.41, 0.6], [-0.425, 0.79], [-0.448, 0.79], [-0.448, 0.6], [-0.43, 0.4], [-0.4, 0.25]];
  /** Cuts the blunt corners once more, keeps the sharp ones. */
  const ease = (o) => o.flatMap((b, i) => {
    const a = o.at(i - 1), c = o[(i + 1) % o.length], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
    return cos > 0.995 || cos < 0.6 ? [b] : [[b[0] - u[0] / 4, b[1] - u[1] / 4], [b[0] + v[0] / 4, b[1] + v[1] / 4]];
  });
  for (const s of [-1, 1]) {
    for (const o of [desk, bench]) {
      // drawn in (-z, y), then turned so that it stands along z
      const shape = new THREE.Shape(V(ease(ease(o))));
      board(() => new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelThickness: 0.004, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 }).translate(0, 0, -0.011), rot(0, Q).setPosition(s * 0.545, 0, 0), { shade: (q) => 0.62 + 0.38 * Math.min(1, q.y / 0.3) });
    }
    board(() => slab(0.9, 0.07, 0.05, 0.008), rot(0, Q).setPosition(s * 0.545, 0.035, 0), { shade: 0.62 });
    // bolts through the side
    for (const [y, z] of [[0.13, -0.25], [0.13, 0.29], [0.37, 0.27], [0.5, -0.2], [0.7, 0.432]]) p.add(new THREE.LatheGeometry(V([[0.009, 0], [0.0075, 0.003], [0.0001, 0.0045]]), 8).applyMatrix4(rot(0, 0, -s * Q)), IRON, N, { at: [s * 0.56, y, z] });
  }
  // book shelf under the top, front board, foot rest
  board(() => slab(1.066, 0.37, 0.014, 0.002), T(0, 0.575, -0.2, -Q), { shade: 0.5 });
  board(() => slab(1.066, 0.2, 0.016, 0.003), T(0, 0.65, -0.4), { shade: 0.8 });
  board(() => slab(1.066, 0.11, 0.018, 0.003), T(0, 0.42, -0.352), { shade: 0.8 });
  p.add(plane(1.05, 0.13), DARK, N, { at: [0, 0.645, -0.389], shade: 0.8 });
  for (const z of [-0.29, -0.19]) board(() => slab(1.066, 0.075, 0.02, 0.004), T(0, 0.15 - (z + 0.24) * 0.35, z, -Q + 0.33), { shade: 0.72 });
  board(() => slab(1.066, 0.05, 0.03, 0.004), T(0, 0.1, 0.29), { shade: 0.6 });
  // seat of two boards, back rest of two
  board(() => slab(1.13, 0.155, 0.024, 0.005), T(0, 0.417, 0.165, -Q), { fit: true, r: [SEAT[0], SEAT[1] + 90, 1016, 90] });
  board(() => slab(1.13, 0.125, 0.024, 0.005), T(0, 0.417, 0.309, -Q), { fit: true, r: [SEAT[0], SEAT[1], 1016, 90] });
  board(() => slab(1.13, 0.1, 0.018, 0.005), T(0, 0.765, 0.416, Math.PI + 0.06), { r: SEAT });
  board(() => slab(1.13, 0.075, 0.018, 0.005), T(0, 0.61, 0.398, Math.PI + 0.1), { r: BROWN });
  await write('old_parta', 'parta', [['parta', 'parta', p]]);
}

// ================================================================ old floor-standing globe: origin on the floor. "axis" is tilted; turn "ball" about its own Y
{
  const N = 512, WOOD = [4, 4, 504, 300], SCALE = [4, 312, 504, 56], BRASS = [4, 376, 200, 120], Q = Math.PI / 2, V = (a) => a.map((v) => new THREE.Vector2(...v)), CY = 1.135, R = 0.2, tilt = -0.409;
  const stand = new Part(), ball = new Part(), axis = new Part();
  // Asia looks at +Z
  ball.add(new THREE.SphereGeometry(R, 34, 18).applyMatrix4(rot(0, -2.7)), [0, 0, 1, 1], 1, { keepUv: true });
  // half ring from pole to pole on the right side, a flat band with degrees on its faces
  {
    const seg = 30, r0 = 0.211, r1 = 0.234, h = 0.0035, pos = [], uv = [], nor = [];
    const P = (a, r, z) => [Math.sin(a) * r, Math.cos(a) * r, z];
    const quad = (a, b, f, n) => { for (const [t, k] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) { const [r, z, v] = f[k]; pos.push(...P(t, r, z)); nor.push(...n(t)); uv.push(t / Math.PI, v); } };
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI, b = ((i + 1) / seg) * Math.PI;
      quad(a, b, [[r0, h, 0], [r1, h, 1]], () => [0, 0, 1]);
      quad(a, b, [[r1, -h, 1], [r0, -h, 0]], () => [0, 0, -1]);
      quad(a, b, [[r1, h, 0.93], [r1, -h, 0.99]], (t) => [Math.sin(t), Math.cos(t), 0]);
      quad(a, b, [[r0, -h, 0.02], [r0, h, 0.08]], (t) => [-Math.sin(t), -Math.cos(t), 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    axis.add(g, SCALE, N, { keepUv: true });
  }
  // pins, their caps and little nuts
  for (const s of [1, -1]) {
    const pin = new THREE.LatheGeometry(V([[0.017, 0.1975], [0.013, 0.2025], [0.004, 0.204], [0.004, 0.208], [0.0085, 0.209], [0.0085, 0.236], [0.0045, 0.244], [0.0001, 0.245]]), 10);
    axis.add(s > 0 ? pin : pin.applyMatrix4(rot(Math.PI)), BRASS, N, { ppm: 900 });
  }
  // turned pedestal
  const turn = (prof, reg, seg, o = {}) => {
    const g = new THREE.LatheGeometry(V(prof), seg), U = g.attributes.uv, P = g.attributes.position;
    // grain runs up the post
    for (let i = 0; i < U.count; i++) U.setXY(i, (P.getY(i) - prof[0][1]) / (prof.at(-1)[1] - prof[0][1]), U.getX(i));
    stand.add(g, reg, N, { keepUv: true, ...o });
  };
  const dim = (q) => 0.55 + 0.45 * Math.min(1, q.y / 0.4);
  turn([[0.0001, 0.115], [0.03, 0.118], [0.046, 0.128], [0.05, 0.14], [0.05, 0.27], [0.045, 0.283], [0.032, 0.292], [0.03, 0.305], [0.04, 0.318], [0.04, 0.33], [0.028, 0.345], [0.03, 0.4], [0.041, 0.47], [0.043, 0.51], [0.036, 0.57], [0.025, 0.65], [0.021, 0.71], [0.03, 0.722], [0.034, 0.735], [0.03, 0.748], [0.021, 0.758], [0.022, 0.79], [0.034, 0.83], [0.043, 0.848], [0.043, 0.86], [0.034, 0.868], [0.0001, 0.87]], WOOD, 16, { shade: dim });
  // brass socket that grips the ring
  stand.add(new THREE.LatheGeometry(V([[0.026, 0.866], [0.026, 0.874], [0.015, 0.88], [0.012, 0.888], [0.012, 0.9]]), 14), BRASS, N, { ppm: 900 });
  stand.add(slab(0.036, 0.032, 0.02, 0.003), BRASS, N, { at: [0, 0.908, 0], ppm: 900 });
  stand.add(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 8).applyMatrix4(rot(Q)), BRASS, N, { at: [0, 0.906, 0], ppm: 900 });
  // three curved feet
  const foot = new THREE.Shape();
  foot.moveTo(0.035, 0.265); foot.bezierCurveTo(0.1, 0.262, 0.14, 0.2, 0.165, 0.11); foot.bezierCurveTo(0.18, 0.055, 0.2, 0.04, 0.236, 0.034); foot.lineTo(0.238, 0.008); foot.lineTo(0.226, 0); foot.lineTo(0.196, 0);
  foot.bezierCurveTo(0.155, 0.012, 0.142, 0.05, 0.128, 0.095); foot.bezierCurveTo(0.112, 0.145, 0.08, 0.165, 0.035, 0.168);
  for (let i = 0; i < 3; i++) stand.add(toCreasedNormals(new THREE.ExtrudeGeometry(foot, { depth: 0.022, bevelThickness: 0.005, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.011), 0.6), WOOD, N, { ppm: 900, grain: true, post: rot(0, Q + (i * 2 * Math.PI) / 3), shade: (q) => 0.6 + 0.4 * Math.min(1, q.y / 0.2) });
  await write('old_globe', 'globestand', [['stand', 'stand', stand], ['axis', 'stand', axis, [0, CY, 0]], ['ball', 'globe', ball, [0, 0, 0], 'axis']], {
    globe: (m, d) => {
      const t = (k) => d.createTexture(`globe_${k}`).setImage(readFileSync(`${TEX}/globe_${k}.png`)).setMimeType('image/png');
      m.setBaseColorTexture(t('base')).setMetallicRoughnessTexture(t('orm')).setNormalTexture(t('normal')).setRoughnessFactor(1).setMetallicFactor(1);
      d.getRoot().listNodes().find((n) => n.getName() === 'axis').setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt).toArray());
    },
  });
}

// ================================================================ packing boxes: "box_closed" and "box_open", each with its origin at its own bottom centre
{
  const N = 1024, FRONT = [4, 4, 500, 364], BACK = [512, 4, 500, 364], SHORT = [4, 376, 384, 364], FLAP = [396, 376, 500, 192], CUT = [396, 576, 500, 24], TAPE = [396, 608, 500, 48], IN = [4, 748, 400, 268], NEWS = [412, 664, 300, 352], SUZANI = [720, 664, 300, 200], ROLL = [720, 872, 100, 100], WOOD = [828, 872, 192, 100];
  const Q = Math.PI / 2, T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const warp = (g, f, crease = 0.5) => {
    const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); f(v); P.setXYZ(i, v.x, v.y, v.z); }
    q.computeVertexNormals();
    return toCreasedNormals(q, crease);
  };
  const ground = (q) => 0.62 + 0.38 * Math.min(1, q.y / 0.12);
  // ---- closed: soft walls, two knocked corners, tape over the seam
  const c = new Part(), W = 0.55, H = 0.4, D = 0.42;
  const soft = (v) => {
    const x = v.x / (W / 2), y = v.y / H, z = v.z / (D / 2), b = (s, t) => (1 - s * s) * (1 - t * t);
    const Y = y * 2 - 1;
    if (Math.abs(x) > 0.98) v.x += Math.sign(x) * 0.006 * b(z, Y);
    if (Math.abs(z) > 0.98) v.z += Math.sign(z) * 0.009 * b(x, Y);
    if (y > 0.97) v.y -= 0.007 * b(x, z);
    for (const [cx, cz, k] of [[1, 1, 0.026], [-1, 1, 0.01], [-1, -1, 0.02]]) {
      const d = Math.hypot((x - cx) * 0.275, (z - cz) * 0.21, (y - 1) * H), q = Math.max(0, 1 - d / 0.11) ** 1.5;
      v.x -= cx * k * q * 0.8; v.z -= cz * k * q * 0.8; v.y -= k * q;
    }
  };
  const shell = () => warp(new THREE.BoxGeometry(W, H, D, 8, 6, 6).translate(0, H / 2, 0), soft);
  c.add(shell(), FRONT, N, { fit: true, axis: 2, pick: (f) => f.z > 0.6, shade: ground });
  c.add(shell(), BACK, N, { fit: true, axis: 2, pick: (f) => f.z < -0.6, shade: ground });
  c.add(shell(), SHORT, N, { fit: true, axis: 0, pick: (f) => Math.abs(f.x) > 0.6, shade: ground });
  for (const s of [-1, 1]) {
    // each long flap has its own half of the top; the seam is dark
    c.add(warp(new THREE.BoxGeometry(W, 0.004, D / 2 - 0.0015, 8, 1, 3).translate(0, H + 0.001, (s * (D / 2 + 0.0015)) / 2), soft), FLAP, N, { fit: true, axis: 1, pick: (f) => f.y > 0.6 });
    c.add(warp(new THREE.BoxGeometry(W, 0.004, D / 2 - 0.0015, 8, 1, 3).translate(0, H + 0.001, (s * (D / 2 + 0.0015)) / 2), soft), FLAP, N, { ppm: 900, pick: (f) => Math.abs(f.y) < 0.6, shade: 0.62 });
  }
  c.add(warp(new THREE.PlaneGeometry(W + 0.004, 0.05, 8, 2).rotateX(-Q).translate(0, H + 0.0042, 0), soft), TAPE, N, { fit: true, axis: 1 });
  for (const s of [-1, 1]) c.add(warp(new THREE.PlaneGeometry(0.05, 0.085, 2, 3).rotateY(s * Q).translate(s * (W / 2 + 0.0016), H - 0.0395, 0), (v) => { const x = v.x; v.x = s * (W / 2); soft(v); v.x += x - s * (W / 2); }), TAPE, N, { ppm: 1000, axis: 0, turn: true });
  // ---- open
  const o = new Part(), w = 0.56, h = 0.36, d = 0.42, t = 0.006;
  const wall = (len, m, reg) => {
    const g = () => warp(new THREE.BoxGeometry(len, h, t, 5, 4, 1), (v) => { v.z += 0.008 * (1 - (v.x / (len / 2)) ** 2) * (0.5 + v.y / h); });
    o.add(g(), reg, N, { fit: true, axis: 2, post: m, pick: (f) => f.z > 0.6, shade: (q) => 0.62 + 0.38 * Math.min(1, (q.y + h / 2) / 0.12) });
    o.add(g(), IN, N, { fit: true, axis: 2, post: m, pick: (f) => f.z < -0.6, shade: 0.7 });
    o.add(g(), CUT, N, { ppm: 900, post: m, pick: (f) => Math.abs(f.z) < 0.6 });
  };
  const flap = (len, m, ang, bend) => {
    const F = 0.205, g = () => warp(new THREE.BoxGeometry(len - 0.012, F, 0.005, 5, 4, 1).translate(0, F / 2, 0), (v) => { const q = v.y / F; v.z += bend * q * q + 0.012 * q * Math.sin((v.x / len) * 5 + ang * 7); }), post = m.clone().multiply(T(0, h / 2 - 0.001, 0)).multiply(rot(ang));
    for (const s of [-1, 1]) o.add(g(), FLAP, N, { fit: true, axis: 2, post, pick: (f) => f.z * s > 0.6, shade: s < 0 ? 1 : 0.8 });
    o.add(g(), CUT, N, { fit: true, post, pick: (f) => Math.abs(f.z) < 0.6 });
  };
  for (const [a, off, len, reg, ang, bend] of [[0, d / 2, w, FRONT, 2.25, 0.02], [Math.PI, d / 2, w, BACK, 1.0, 0.03], [Q, w / 2, d, SHORT, 1.7, 0.035], [-Q, w / 2, d, SHORT, 2.5, 0.015]]) {
    const m = rot(0, a).multiply(T(0, h / 2, off - t / 2));
    wall(len, m, reg); flap(len, m, ang, bend);
  }
  // crumpled newsprint
  o.add(warp(new THREE.PlaneGeometry(w - 0.02, d - 0.02, 11, 9).rotateX(-Q), (() => { const seen = new Map(); return (v) => { const k = `${v.x.toFixed(3)},${v.z.toFixed(3)}`; if (!seen.has(k)) seen.set(k, [rnd() - 0.5, rnd(), rnd() - 0.5]); const [a, b, e] = seen.get(k), rim = Math.max(Math.abs(v.x) / (w / 2 - 0.01), Math.abs(v.z) / (d / 2 - 0.01)) > 0.98; if (!rim) { v.x += a * 0.035; v.z += e * 0.035; } v.y = 0.2 + b * 0.065; }; })(), 0.25), NEWS, N, { fit: true, axis: 1, shade: (q) => 0.35 + 0.65 * Math.min(1, Math.max(0, (q.y - 0.19) / 0.07)) });
  for (const [x, y, z, r] of [[-0.19, 0.27, 0.11, 0.062], [0.2, 0.265, 0.12, 0.055], [-0.06, 0.255, 0.14, 0.05]]) {
    const seen = new Map();
    o.add(warp(new THREE.IcosahedronGeometry(r, 1), (v) => { const k = v.toArray().map((q) => q.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, 0.72 + rnd() * 0.5); v.multiplyScalar(seen.get(k)); }, 0.25), NEWS, N, { ppm: 700, at: [x, y, z], shade: (q) => 0.45 + 0.55 * Math.min(1, Math.max(0, (q.y - y + r) / (1.6 * r))) });
  }
  // a framed photo and a rolled suzani looking out
  const F = T(0.06, 0.315, -0.02).multiply(rot(-0.42, 0.12, 0.16)), fw = 0.3, fh = 0.24, b = 0.026;
  for (const s of [-1, 1]) {
    o.add(slab(fw, b, 0.018, 0.004), WOOD, N, { ppm: 640, grain: true, post: F.clone().multiply(T(0, (s * (fh - b)) / 2, 0)) });
    o.add(slab(b, fh - 2 * b, 0.018, 0.004), WOOD, N, { ppm: 640, grain: true, post: F.clone().multiply(T((s * (fw - b)) / 2, 0, 0)) });
  }
  o.add(plane(fw - 0.01, fh - 0.01).applyMatrix4(rot(0, Math.PI)), IN, N, { post: F.clone().multiply(T(0, 0, -0.008)), shade: 0.6 });
  const photo = new Part();
  photo.add(plane(fw - 2 * b + 0.004, fh - 2 * b + 0.004), [0, 0, 1, 1], 1, { keepUv: true, post: F.clone().multiply(T(0, 0, 0.003)) });
  const R = T(-0.17, 0.33, -0.09).multiply(rot(0.25, 0.2, 0.42));
  o.add(warp(new THREE.CylinderGeometry(0.044, 0.044, 0.36, 14, 3, true), (v) => { v.x *= 1.12; v.z *= 0.94 + 0.05 * Math.sin(v.y * 30); }, 1), SUZANI, N, { keepUv: true, post: R });
  o.add(new THREE.CircleGeometry(0.044, 14).rotateX(-Q).scale(1.12, 1, 0.94).translate(0, 0.178, 0), ROLL, N, { fit: true, axis: 1, post: R });
  await write('exhibit_boxes', 'boxes', [['box_closed', 'boxes', c, [-0.4, 0, 0]], ['box_open', 'boxes', o, [0.4, 0, 0]], ['photo', 'photo', photo, [0, 0, 0], 'box_open']], { photo: (m, d) => m.setBaseColorTexture(d.createTexture('photo').setImage(readFileSync(`${TEX}/plaque_base.png`)).setMimeType('image/png')).setRoughnessFactor(0.5).setMetallicFactor(0) });
}

// ================================================================ the player's bed, just left: head at -Z, wall on the -X side, the quilt thrown back from the open side
{
  const N = 1024, SATIN = [4, 4, 500, 640], COTTON = [512, 4, 508, 640], SHEET = [4, 650, 500, 370], PIL = [512, 650, 300, 220], W1 = [820, 650, 200, 220], W2 = [512, 880, 508, 140], Q = Math.PI / 2, V = (a) => a.map((v) => new THREE.Vector2(...v));
  const frame = new Part(), beds = new Part(), quilt = new Part();
  const w = (g, at, o = {}) => frame.add(g, o.r ?? W2, N, { grain: true, ppm: 480, at, ...o });
  const low = (q) => 0.5 + 0.5 * Math.min(1, q.y / 0.3);
  // posts, head and foot boards with a gently arched top rail
  const arch = (W, y0, y1, rise) => { const s = new THREE.Shape(); s.moveTo(-W / 2, y0); s.lineTo(W / 2, y0); s.lineTo(W / 2, y1); s.bezierCurveTo(W / 4, y1 + rise * 0.2, W / 6, y1 + rise, 0, y1 + rise); s.bezierCurveTo(-W / 6, y1 + rise, -W / 4, y1 + rise * 0.2, -W / 2, y1); return s; };
  const rail = (s, z, D) => w(toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: D - 0.012, bevelThickness: 0.006, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 2, curveSegments: 7 }).translate(0, 0, -D / 2 + 0.006), 0.5), [0, 0, z]);
  for (const s of [-1, 1]) {
    w(slab(0.06, 0.76, 0.055, 0.008), [s * 0.475, 0.38, -1.01], { r: W1, shade: low });
    w(slab(0.066, 0.02, 0.06, 0.008), [s * 0.475, 0.77, -1.01]);
    w(slab(0.06, 0.46, 0.05, 0.008), [s * 0.475, 0.23, 1.01], { r: W1, shade: low });
    w(slab(0.066, 0.018, 0.056, 0.008), [s * 0.475, 0.468, 1.01]);
    w(slab(1.97, 0.15, 0.026, 0.006).applyMatrix4(rot(0, Q)), [s * 0.488, 0.245, 0], { shade: 0.85 });
  }
  rail(arch(0.89, 0.7, 0.785, 0.07), -1.01, 0.034);
  w(slab(0.89, 0.07, 0.028, 0.005), [0, 0.4, -1.01]);
  for (let i = 0; i < 3; i++) w(slab(0.292, 0.29, 0.016, 0.005), [(i - 1) * 0.296, 0.575, -1.01], { r: i % 2 ? W1 : W2, turn: true, shade: 0.88 });
  w(box(0.89, 0.3, 0.004), [0, 0.575, -1.016], { shade: 0.35 });
  rail(arch(0.89, 0.4, 0.45, 0.025), 1.01, 0.03);
  w(slab(0.89, 0.24, 0.016, 0.004), [0, 0.28, 1.01], { shade: 0.85 });
  // mattress under a sheet
  const MW = 0.94, MD = 1.95, TOP = 0.5;
  const mat = new THREE.BoxGeometry(MW, 0.24, MD, 12, 3, 20), P = mat.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const r = 0.05, f = v.y > 0.11 ? Math.max(0, 1 - (v.x / 0.42) ** 4) * Math.max(0, 1 - (v.z / 0.9) ** 6) : 0;
    c.set(THREE.MathUtils.clamp(v.x, -MW / 2 + r, MW / 2 - r), Math.min(v.y, 0.12 - r), THREE.MathUtils.clamp(v.z, -MD / 2 + r, MD / 2 - r));
    const n = v.clone().sub(c); if (n.length() > r) n.setLength(r);
    v.copy(c).add(n);
    v.y += f * (0.004 * Math.sin(v.x * 17 + v.z * 9) + 0.004 * Math.sin(v.z * 15 - v.x * 7) - 0.014 * Math.exp(-((v.x - 0.08) ** 2) * 14 - ((v.z + 0.15) ** 2) * 5));
    P.setXYZ(i, v.x, v.y + TOP - 0.12, v.z);
  }
  mat.computeVertexNormals();
  const smoothBox = toCreasedNormals(mat, 1.2);
  beds.add(smoothBox.clone(), SHEET, N, { fit: true, axis: 1, turn: true, pick: (f) => f.y > 0.5, shade: (q) => { const a = Math.max(0, Math.abs(q.x - 0.02) - 0.3), b = Math.max(0, Math.abs(q.z + 0.735) - 0.18); return 1 - 0.34 * Math.exp(-((Math.hypot(a, b) / 0.09) ** 2)); } });
  beds.add(smoothBox, SHEET, N, { ppm: 250, pick: (f) => f.y <= 0.5 && f.y > -0.9, shade: 0.85 });
  // pillow, dented by a head; the lower half is only a hint
  const cushion = (up) => {
    const nu = 18, nv = 13, pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const ease = (t) => Math.sin((t - 0.5) * Math.PI) * 0.75 + (t - 0.5) * 0.5, a = ease(i / nu), b = ease(j / nv);
      const puff = Math.max(0, (1 - a ** 4) * (1 - b ** 4)) ** 0.5, dent = Math.exp(-(((a - 0.08) / 0.42) ** 2) - ((b + 0.05) / 0.55) ** 2);
      const crease = Math.sin(Math.atan2(b + 0.05, a - 0.08) * 9) * 0.006 * Math.exp(-((Math.hypot(a - 0.08, b) - 0.62) ** 2) * 14);
      const y = up ? 0.035 + puff * 0.115 - dent * 0.07 + crease * puff : 0.035 - puff * 0.035;
      pos.push(a * 0.33 * (1 - 0.07 * b * b), y, b * 0.215 * (1 - 0.08 * a * a)); uv.push(i / nu, 1 - j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(...(up ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const PM = rot(-0.05, 0.09).setPosition(0.02, 0.497, -0.735);
  beds.add(cushion(true), PIL, N, { keepUv: true, post: PM, shade: (q) => 0.8 + 0.2 * Math.min(1, q.y / 0.07) });
  beds.add(cushion(false), PIL, N, { keepUv: true, post: PM, shade: 0.7 });
  // ---- the quilt: flat rectangle, folded over a slanting line, then laid over the mattress and down its open side
  const x0 = -0.465, x1 = 0.805, z0 = -0.6, z1 = 0.97, th = 0.026, r = 0.02;
  const dir = new THREE.Vector2(1.27, 0.82).normalize(), nn = new THREE.Vector2(dir.y, -dir.x), piv = new THREE.Vector2(x0, z0);
  const D = (x, z) => (x - x0) * nn.x + (z - z0) * nn.y, dMax = D(x1, z0), dFoot = D(x1, z1), dMin = D(x0, z1);
  const rows = []; const span = (a, b, n) => { for (let i = 0; i < n; i++) rows.push(a + ((b - a) * i) / n); };
  span(dMin, dFoot, 13); span(dFoot, 0, 14); rows.push(0); const seam = rows.length - 1; span(1e-6, Math.PI * r, 6); span(Math.PI * r, dMax, 14); rows.push(dMax);
  const cols = 38;
  const lay = (X, Z, h) => {
    const xe = 0.415, R = 0.065, d = X - xe;
    if (d <= 0) return new THREE.Vector3(X, TOP + h, Z);
    const a = Math.min(d / R, Q), down = Math.max(0, d - R * Q), wave = Math.sin(Z * 12 + 0.6) * 0.016 + Math.sin(Z * 23) * 0.006;
    return new THREE.Vector3(xe + Math.sin(a) * (R + h) + 0.024 * Math.min(1, d / 0.1) + wave * Math.min(1, down * 5), TOP - R + Math.cos(a) * (R + h) - down, Z);
  };
  const heap = (x, z) => 0.016 * Math.sin(x * 5.5 + z * 3.2 + 0.4) * Math.sin(z * 4.4 - x * 2.1) + 0.008 * Math.sin(x * 13 - z * 8) + 0.008 * Math.sin(z * 14 + x * 5);
  const pos = [], uv = [], where = [];
  for (const d of rows) {
    // the part of the line at distance d that lies on the rectangle
    let lo = -9, hi = 9;
    for (const [p, q, a, b] of [[piv.x + nn.x * d, dir.x, x0, x1], [piv.y + nn.y * d, dir.y, z0, z1]]) { const s = (a - p) / q, t = (b - p) / q; lo = Math.max(lo, Math.min(s, t)); hi = Math.min(hi, Math.max(s, t)); }
    if (hi < lo) lo = hi = (lo + hi) / 2;
    for (let i = 0; i <= cols; i++) {
      const s = lo + ((hi - lo) * i) / cols, X = piv.x + nn.x * d + dir.x * s, Z = piv.y + nn.y * d + dir.y * s;
      let e = d, h = 0;
      if (d > 0) { const a = Math.min(d / r, Math.PI); e = Math.sin(a) * (r + 0.012) - Math.max(0, d - Math.PI * r); h = (1 - Math.cos(a)) / 2; }
      const fx = X + nn.x * (e - d), fz = Z + nn.y * (e - d), lift = 0.012 * Math.exp(-((e / 0.12) ** 2)), k = Math.min(1, (fx - x0) / 0.12);
      const base = th + 0.014 + (heap(fx, fz) + lift) * k, over = 0.031 + 0.026 * Math.exp(-Math.max(0, d - Math.PI * r) / 0.09) + 0.004 * Math.sin(s * 11 + d * 7) * Math.min(1, Math.max(0, d - Math.PI * r) * 9);
      // the satin lies inside the fold: what shows from d = 0 on is the cotton, coming up from the sheet
      const pt = lay(fx, fz, d > 0 ? 0.004 + (base + over - 0.004) * h : base);
      pos.push(pt.x, pt.y, pt.z); uv.push((X - x0) / (x1 - x0), 1 - (Z - z0) / (z1 - z0)); where.push(d);
    }
  }
  const idx = [], turned = 0;
  for (let j = 0; j < rows.length - 1; j++) if (j !== seam) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push([a, a + 1, b, a + 1, b + 1, b]); }
  const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); all.setIndex(idx.flat()); all.computeVertexNormals();
  // which way is the satin? up, on the part that was not folded
  const up = all.attributes.normal.getY(5 * (cols + 1) + 4) > 0 ? 1 : -1;
  const side = (back) => {
    const g = all.clone(), s = back ? -up : up, keep = idx.filter((q) => ((where[q[0]] + where[q[5]]) / 2 > turned) === back).map((q) => (s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
    if (s < 0) for (let i = 0; i < g.attributes.normal.count; i++) g.attributes.normal.setXYZ(i, -g.attributes.normal.getX(i), -g.attributes.normal.getY(i), -g.attributes.normal.getZ(i));
    g.setIndex(keep.flat()); return g;
  };
  quilt.add(side(false), SATIN, N, { keepUv: true, shade: (q) => 0.62 + 0.38 * Math.min(1, Math.max(0, (q.y - 0.14) / 0.25)) });
  quilt.add(side(true), COTTON, N, { keepUv: true, shade: (q) => 0.7 + 0.3 * Math.min(1, Math.max(0, (q.y - 0.14) / 0.25)) });
  // padded edge
  for (const end of [0, cols]) {
    const ep = [], en = [], eu = [], A = all.attributes, at = (j, i, k = 'position') => new THREE.Vector3().fromBufferAttribute(A[k], j * (cols + 1) + i);
    const ring = rows.map((d, j) => {
      const p = at(j, end), n = at(j, end, 'normal').multiplyScalar(d > turned ? -up : up), o = p.clone().sub(at(j, end ? end - 1 : 1)); if (o.length() < 1e-5) o.set(dir.x, 0, dir.y).multiplyScalar(end ? 1 : -1); o.addScaledVector(n, -o.dot(n)).normalize();
      return [[p, n.clone().multiplyScalar(0.6).add(o)], [p.clone().addScaledVector(o, 0.011).addScaledVector(n, -0.013), o.clone()], [p.clone().addScaledVector(n, -0.028), o.clone().addScaledVector(n, -1)]];
    });
    for (let j = 1; j < rows.length - 1; j++) if (j !== seam) for (let k = 0; k < 2; k++) {
      const q = [ring[j][k], ring[j][k + 1], ring[j + 1][k], ring[j + 1][k], ring[j][k + 1], ring[j + 1][k + 1]], f = q[1][0].clone().sub(q[0][0]).cross(q[2][0].clone().sub(q[0][0]));
      for (const t of [q.slice(0, 3), q.slice(3)]) for (const [p, n] of f.dot(q[1][1]) > 0 ? t : [t[0], t[2], t[1]]) { ep.push(p.x, p.y, p.z); const m = n.clone().normalize(); en.push(m.x, m.y, m.z); eu.push(0.1 + (0.8 * (j + (q.findIndex((z) => z[0] === p) === 2 || p === ring[j + 1][k + 1][0] ? 1 : 0))) / rows.length, 1 - 0.004 - 0.007 * (p === ring[j][k + 1][0] || p === ring[j + 1][k + 1][0] ? k + 1 : k)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(en, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(eu, 2));
    quilt.add(g, SATIN, N, { keepUv: true, shade: 0.9 });
  }
  await write('bedroom_bed', 'bed', [['frame', 'bed', frame], ['bedding', 'bed', beds], ['quilt', 'bed', quilt]]);
}

// ================================================================ "paxta" tea set: every piece has its origin at its own bottom centre; tea is a child of piyola_1
{
  const N = 1024, BODY = [4, 4, 1016, 360], BOWL = [4, 372, 1016, 190], LID = [4, 570, 300, 300], WHITE = [312, 570, 200, 200], GOLD = [520, 570, 120, 120], BLUE = [312, 780, 200, 120], TEA = [520, 700, 120, 120], CLAY = [520, 830, 120, 60], TRAY = [648, 570, 372, 372];
  const v3 = (a) => a.map((v) => new THREE.Vector3(...v));
  /** Turned shape through smooth points; v runs from 0 at the first point to 1 at the last, by length. */
  const turned = (pts, n, seg) => {
    const c = new THREE.SplineCurve(pts.map((q) => new THREE.Vector2(...q))), g = new THREE.LatheGeometry(c.getSpacedPoints(n).map((q) => q.setX(Math.max(0, q.x))), seg);
    return g;
  };
  /** Tube with its own radius at each place. */
  const tube = (pts, rad, n, seg, flat = 1) => {
    const c = new THREE.CatmullRomCurve3(v3(pts)), pos = [], uv = [], idx = [], z = new THREE.Vector3(0, 0, 1);
    for (let j = 0; j <= n; j++) {
      const q = c.getPointAt(j / n), t = c.getTangentAt(j / n), s = new THREE.Vector3().crossVectors(z, t).normalize(), r = rad(j / n);
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(q.x + s.x * Math.cos(a) * r, q.y + s.y * Math.cos(a) * r, Math.sin(a) * r * flat); uv.push(i / seg, j / n); }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // the seam: same normals on both sides
    const M = g.attributes.normal; for (let j = 0; j <= n; j++) { const a = j * (seg + 1), b = a + seg, u = new THREE.Vector3().fromBufferAttribute(M, a).add(new THREE.Vector3().fromBufferAttribute(M, b)).normalize(); M.setXYZ(a, u.x, u.y, u.z); M.setXYZ(b, u.x, u.y, u.z); }
    return g;
  };
  const pot = new Part(), lid = new Part();
  pot.add(turned([[0.034, 0.002], [0.037, 0.006], [0.052, 0.015], [0.0675, 0.034], [0.0735, 0.058], [0.068, 0.083], [0.052, 0.102], [0.038, 0.1105], [0.0355, 0.116]], 13, 30), BODY, N, { keepUv: true, shade: (q) => 0.6 + 0.4 * Math.min(1, q.y / 0.03) });
  pot.add(new THREE.LatheGeometry([[0.0355, 0.116], [0.032, 0.1165], [0.0315, 0.108]].map((q) => new THREE.Vector2(...q)), 24), WHITE, N, { shade: 0.8 });
  pot.add(tube([[0.046, 0.046, 0], [0.079, 0.055, 0], [0.096, 0.085, 0], [0.112, 0.113, 0]], (t) => 0.0155 * (1 - t) ** 1.4 + 0.0075, 11, 12), BLUE, N, { keepUv: true });
  pot.add(new THREE.TorusGeometry(0.0072, 0.0014, 6, 14).applyMatrix4(rot(0, Math.PI / 2, 0)).applyMatrix4(rot(0, 0, 1.05)), GOLD, N, { at: [0.112, 0.113, 0] });
  pot.add(new THREE.CircleGeometry(0.0068, 12).applyMatrix4(rot(0, Math.PI / 2, 0)).applyMatrix4(rot(0, 0, 1.05)), BLUE, N, { at: [0.1116, 0.1125, 0], shade: 0.12 });
  pot.add(tube([[-0.05, 0.1, 0], [-0.082, 0.109, 0], [-0.107, 0.092, 0], [-0.104, 0.06, 0], [-0.084, 0.041, 0], [-0.064, 0.034, 0]], (t) => 0.0062 + 0.0022 * (2 * t - 1) ** 4, 14, 9, 1.35), BLUE, N, { keepUv: true });
  // lid: its texture is a disc seen from above
  const dome = turned([[0.0365, 0], [0.037, 0.003], [0.031, 0.01], [0.018, 0.0165], [0.006, 0.019]], 6, 28), U = dome.attributes.uv, P = dome.attributes.position;
  for (let i = 0; i < U.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), q = 0.495 * (1 - 0.84 * U.getY(i)); U.setXY(i, 0.5 + Math.cos(a) * q, 0.5 - Math.sin(a) * q); }
  lid.add(dome, LID, N, { keepUv: true });
  lid.add(turned([[0.0058, 0.0175], [0.0052, 0.021], [0.0095, 0.0265], [0.0085, 0.032], [0.0001, 0.035]], 7, 14), GOLD, N);
  // bowls: the second one has a chipped rim
  const cup = (chip) => {
    const c = new Part(), seg = 24, knock = (g) => {
      if (!chip) return g;
      const A = g.attributes.position;
      for (let i = 0; i < A.count; i++) { const a = Math.atan2(A.getZ(i), A.getX(i)) - 1.1, k = Math.max(0, 1 - Math.abs(a) / 0.24) * Math.max(0, (A.getY(i) - 0.041) / 0.009); A.setY(i, A.getY(i) - 0.0042 * k); }
      return g;
    };
    c.add(knock(turned([[0.0195, 0.0015], [0.0205, 0.004], [0.0265, 0.011], [0.0365, 0.024], [0.0425, 0.038], [0.0452, 0.0495]], 8, seg)), BOWL, N, { keepUv: true, shade: (q) => 0.6 + 0.4 * Math.min(1, q.y / 0.012) });
    // the gold line, with bare clay where the piece is missing
    const lip = (n, from, len) => knock(new THREE.LatheGeometry([[0.0452, 0.0495], [0.0443, 0.0503], [0.0434, 0.0495]].map((q) => new THREE.Vector2(...q)), n, from, len));
    if (chip) c.add(lip(8, 0.25, 0.44), CLAY, N, { ppm: 900 });
    c.add(chip ? lip(seg, 0.69, 2 * Math.PI - 0.44) : lip(seg, 0, 2 * Math.PI), GOLD, N, { ppm: 900 });
    c.add(knock(turned([[0.0434, 0.0495], [0.0402, 0.037], [0.034, 0.0245], [0.023, 0.0125], [0.0001, 0.0075]], 7, seg)), WHITE, N, { fit: true, axis: 1, shade: (q) => 0.72 + 0.28 * Math.min(1, q.y / 0.04) });
    return c;
  };
  const tea = new Part();
  tea.add(new THREE.CircleGeometry(0.0394, 28).rotateX(-Math.PI / 2), TEA, N, { fit: true, axis: 1 });
  const tray = new Part(), rim = new THREE.LatheGeometry([[0.146, 0], [0.1475, 0.0005], [0.1495, 0.011], [0.1515, 0.0125], [0.1495, 0.0135], [0.1465, 0.0115], [0.138, 0.0025], [0.0001, 0.002]].map((q) => new THREE.Vector2(...q)), 44);
  tray.add(rim, TRAY, N, { fit: true, axis: 1 });
  await write('tea_set', 'tea', [['tray', 'tea', tray], ['teapot', 'tea', pot, [-0.005, 0.0025, -0.048]], ['lid', 'tea', lid, [0, 0.1155, 0], 'teapot'], ['piyola_1', 'tea', cup(false), [-0.055, 0.0025, 0.072]], ['tea', 'tea', tea, [0, 0.036, 0], 'piyola_1'], ['piyola_2', 'tea', cup(true), [0.058, 0.0025, 0.068]]]);
}

// ================================================================ the guard's cap, fitted to guard.glb: origin at the middle of the opening, at the brow
{
  const N = 1024, SIDE = [4, 4, 1016, 210], TOP = [4, 222, 420, 420], RIB = [4, 650, 1016, 96], PEAK = [436, 222, 580, 180], CORD = [4, 754, 1016, 44], BADGE = [436, 410, 216, 216], GOLD = [660, 410, 160, 100], UNDER = [660, 518, 160, 100], SWEAT = [832, 410, 180, 160];
  const S = 44, cap = new Part();
  /** Point of a slightly square oval; a = 0 at the back, PI at the front. */
  const oval = (a, rx, rz, y) => {
    const s = Math.sin(a), c = -Math.cos(a), k = (Math.abs(s) ** 2.25 + Math.abs(c) ** 2.25) ** (-1 / 2.25);
    return [-s * k * rx, y, c * k * rz];
  };
  const ring = (f) => Array.from({ length: S + 1 }, (_, i) => f((i / S) * Math.PI * 2));
  const front = (a) => (1 - Math.cos(a)) / 2, soft = (a) => 0.0022 * Math.sin(3 * a + 0.7) + 0.0016 * Math.sin(5 * a + 2);
  const RX = 0.0905, RZ = 0.1105, BH = 0.04;
  // the crown: t = 0 at the band, 1 at the rim; higher in front, sagging a little at the back and sides
  const crown = (t) => ring((a) => { const h = 0.07 + 0.036 * front(a) ** 1.3 + soft(a), b = Math.sin(t * Math.PI) * 0.0035; return oval(a, RX + 0.039 * t ** 0.85 + b + soft(a) * t, RZ + 0.033 * t ** 0.85 + b, BH + (h - BH) * t); });
  cap.add(loft([0, 0.3, 0.62, 0.9, 1].map(crown), [0, 0.3, 0.62, 0.9, 1], true), SIDE, N, { keepUv: true, shade: (p) => 0.6 + 0.4 * Math.min(1, Math.max(0, (p.y - BH) / 0.03)) });
  // welt round the rim, then the top, with its middle resting just above the head
  const rim = crown(1), at = (k, dy) => rim.map((p) => [p[0] * k, p[1] + dy, p[2] * k]);
  cap.add(loft([at(1, 0), at(1.018, 0.0012), at(1.018, 0.0038), at(0.995, 0.005)], [0.75, 0.83, 0.91, 1], true), SIDE, N, { keepUv: true, shade: 1.15 });
  const deck = [0.995, 0.96, 0.8, 0.5, 0.2].map((k) => rim.map((p, i) => { const e = (1 - k) ** 1.2, y = p[1] + 0.005 + 0.004 * Math.sin(Math.min(1, (0.995 - k) * 5) * Math.PI / 2), m = 0.0965; return [p[0] * k, y + (m - y) * Math.min(1, e * 1.25) * Math.min(1, (0.995 - k) * 20) + soft((i / S) * Math.PI * 2 + 1) * Math.min(1, (0.995 - k) * 5) * k, p[2] * k]; }));
  deck.push(rim.map(() => [0, 0.0965, 0]));
  const lid = loft(deck, [0, 1, 2, 3, 4, 5], true), LP = lid.attributes.position, LU = lid.attributes.uv;
  for (let i = 0; i < LP.count; i++) LU.setXY(i, 0.5 + LP.getX(i) / 0.262, 0.5 - LP.getZ(i) / 0.29);
  cap.add(lid, TOP, N, { keepUv: true });
  // band, sweatband and the dark inside
  cap.add(loft([ring((a) => oval(a, RX + 0.0012, RZ + 0.0012, -0.001)), ring((a) => oval(a, RX + 0.0018, RZ + 0.0018, BH / 2)), ring((a) => oval(a, RX + 0.0012, RZ + 0.0012, BH + 0.001))], [0, 0.5, 1], true), RIB, N, { keepUv: true, shade: (p) => 0.8 + 0.2 * Math.min(1, p.y / 0.02) });
  cap.add(loft([ring((a) => oval(a, RX + 0.0012, RZ + 0.0012, -0.001)), ring((a) => oval(a, RX - 0.0018, RZ - 0.0018, -0.0012)), ring((a) => oval(a, RX - 0.003, RZ - 0.003, 0.03)), ring((a) => oval(a, 0.05, 0.06, 0.09))], [0, 0.1, 0.8, 1], true, true), SWEAT, N, { keepUv: true, shade: (p) => 0.7 - 0.55 * Math.min(1, Math.max(0, p.y) / 0.04) });
  // peak: hugs the band, reaches out and down, its corners tucked back
  const PN = 18, W = 1.12, reach = (u) => 0.053 * Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.62;
  const visor = (v, dy, k = 1) => Array.from({ length: PN + 1 }, (_, i) => {
    const u = (i / PN) * 2 - 1, a = Math.PI + u * W, p = oval(a, RX + 0.0015, RZ + 0.0015, 0.0035), L = reach(u) * v * k, d = new THREE.Vector2(p[0] * 0.55, p[2] * 1.0).normalize();
    return [p[0] + d.x * L * 0.9, p[1] + dy - L * (0.3 + 0.2 * v + 0.16 * u * u), p[2] + d.y * L * 0.9];
  });
  const vs = [0, 0.35, 0.7, 0.93, 1];
  cap.add(loft([...vs.map((v) => visor(v, 0)), visor(1, -0.0014, 1.012), visor(1, -0.003)], [0, 0.33, 0.68, 0.9, 0.95, 0.98, 1], false), PEAK, N, { keepUv: true, shade: (p) => 0.7 + 0.3 * Math.min(1, Math.max(0, Math.hypot(p.x, p.z) - 0.105) / 0.02) });
  cap.add(loft([0, 0.5, 1].map((v) => visor(v, -0.003)), [0, 0.5, 1], false, true), UNDER, N, { keepUv: true, shade: 0.5 });
  // braided cord above the peak and its two buttons
  const CN = 24, CR = 5, cord = Array.from({ length: CR + 1 }, (_, j) => Array.from({ length: CN + 1 }, (_, i) => {
    const u = (i / CN) * 2 - 1, a = Math.PI + u * W * 0.97, b = (j / CR - 0.5) * Math.PI * 1.15, o = Math.cos(b) * 0.0036, p = oval(a, RX + 0.0012 + o, RZ + 0.0012 + o, 0.0105 + Math.sin(b) * 0.0046 + 0.0025 * u * u);
    return p;
  }));
  cap.add(loft(cord, [0, 0.2, 0.4, 0.6, 0.8, 1], false, false), CORD, N, { keepUv: true });
  for (const s of [-1, 1]) {
    const a = Math.PI + s * W * 0.985, p = oval(a, RX + 0.0012, RZ + 0.0012, 0.013), n = new THREE.Vector3(p[0] / RX ** 2, 0, p[2] / RZ ** 2).normalize();
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
    cap.add(new THREE.LatheGeometry([[0.0076, 0], [0.0076, 0.0028], [0.0062, 0.0042], [0.0052, 0.0038], [0.0044, 0.0048], [0.0026, 0.0055], [0.0002, 0.0058]].map((q) => new THREE.Vector2(...q)), 14).applyMatrix4(m), GOLD, N, { at: p });
  }
  // badge on the front seam, leaning with the crown
  const lean = 0.42, B = 0.021, place = new THREE.Matrix4().makeTranslation(0, 0.0585, RZ + 0.0165).multiply(rot(lean));
  cap.add(new THREE.LatheGeometry([[B, -0.004], [B, 0.001], [B * 0.95, 0.0022]].map((q) => new THREE.Vector2(...q)), 28).applyMatrix4(rot(Math.PI / 2)), GOLD, N, { post: place, shade: 0.8 });
  const face = new THREE.SphereGeometry(0.08, 28, 3, 0, Math.PI * 2, 0, Math.asin((B * 0.95) / 0.08)).applyMatrix4(rot(Math.PI / 2)).translate(0, 0, 0.0022 - 0.08 * Math.cos(Math.asin((B * 0.95) / 0.08)));
  cap.add(face, BADGE, N, { fit: true, axis: 2, post: place });
  await write('guard_cap', 'cap', [['guard_cap', 'cap', cap]]);
}

// ================================================================ Chust do'ppi: origin at the middle of the opening; its four ridges run to the corners
{
  const N = 1024, TOP = [4, 4, 640, 640], BAND = [4, 652, 1016, 200], IN = [4, 860, 300, 150], S = 40, cap = new Part();
  const RX = 0.0865, RZ = 0.1, BH = 0.041, H = 0.081;
  /** Oval at the rim, almost a square at the top of the band; a = 0 at the back, PI at the front. */
  const oval = (a, k, sq, y) => {
    const s = Math.sin(a), c = -Math.cos(a), e = 2 + sq, q = (Math.abs(s) ** e + Math.abs(c) ** e) ** (-1 / e);
    return [-s * q * RX * k, y, c * q * RZ * k];
  };
  const ring = (f) => Array.from({ length: S + 1 }, (_, i) => f((i / S) * Math.PI * 2));
  const corner = (a) => Math.abs(Math.sin(2 * a)) ** 3;
  const wall = [0, 0.33, 0.7, 1].map((t) => ring((a) => oval(a, 1 - 0.035 * t + 0.012 * Math.sin(t * Math.PI), 1.1 * t, t * BH)));
  cap.add(loft(wall, [0, 0.33, 0.7, 1], true), BAND, N, { keepUv: true, shade: (p) => 0.75 + 0.25 * Math.min(1, p.y / 0.01) });
  // four soft cushions between raised folds
  const ks = [1, 0.975, 0.86, 0.68, 0.46, 0.22, 0], top = ks.map((k) => ring((a) => { const t = 1 - k; return oval(a, 0.965 * k, 1.1 * k, BH + (H - BH) * (1 - (1 - t) ** 1.75) + Math.min(1, t * 9) * 0.0012 + 0.0065 * corner(a) * Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.8) - 0.003 * (1 - corner(a)) * Math.sin(Math.PI * t)); }));
  const g = loft(top, ks, true), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, 0.5 + P.getX(i) / RX / 2.02, 0.5 - P.getZ(i) / RZ / 2.02);
  cap.add(g, TOP, N, { keepUv: true });
  // rolled edge and lining
  cap.add(loft([ring((a) => oval(a, 1, 0, 0)), ring((a) => oval(a, 0.985, 0, -0.0012)), ring((a) => oval(a, 0.968, 0, 0.0005)), ring((a) => oval(a, 0.93, 0.8, BH)), ring(() => [0, H - 0.006, 0])], [0, 0.1, 0.2, 0.7, 1], true, true), IN, N, { keepUv: true, shade: (p) => 0.9 - 0.6 * Math.min(1, Math.max(0, p.y) / 0.03) });
  await write('doppi', 'doppi', [['doppi', 'doppi', cap]]);
}

// ================================================================ ceremony bell: a new souvenir one, mouth down; origin at the middle of the mouth, clapper at its hook
{
  const N = 1024, BRASS = [6, 6, 496, 556], WOOD = [514, 6, 246, 556], SATIN = [780, 6, 236, 1012], STEEL = [6, 582, 236, 156];
  const lathe = (p, n) => {
    const g = new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), n), U = g.attributes.uv, L = [0];
    // v by true length, so the spun lines keep their width
    for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    for (let i = 0; i < U.count; i++) U.setY(i, L[i % p.length] / L.at(-1));
    return g;
  };
  const bell = new Part(), bow = new Part(), tongue = new Part();
  const outer = [[0.0545, 0.0006], [0.0552, 0.0022], [0.0532, 0.0058], [0.0516, 0.0115], [0.0506, 0.0128], [0.0496, 0.0122], [0.0432, 0.055], [0.0385, 0.086], [0.0352, 0.0965], [0.0285, 0.1035], [0.0185, 0.107], [0.0135, 0.1085], [0.0125, 0.112], [0.0125, 0.131], [0.0148, 0.1322], [0.0148, 0.1352], [0.0115, 0.1362]];
  const inner = [[0, 0.1], [0.018, 0.0992], [0.0315, 0.0925], [0.0368, 0.082], [0.0502, 0.005], [0.0526, 0.0004]];
  bell.add(lathe([...inner, ...outer], 30), BRASS, N, { keepUv: true, shade: (p, f) => (f.x * p.x + f.z * p.z < -1e-7 || (f.y < -0.5 && p.y > 0.05) ? 0.62 - 0.42 * Math.min(1, p.y / 0.085) : p.y > 0.1 && p.y < 0.118 ? 0.75 : 1) });
  bell.add(lathe([[0.0108, 0.1355], [0.0122, 0.141], [0.0108, 0.147], [0.0112, 0.153], [0.0142, 0.17], [0.0166, 0.19], [0.0172, 0.207], [0.016, 0.222], [0.0128, 0.2335], [0.0072, 0.2388], [0, 0.24]], 16), WOOD, N, { keepUv: true, shade: (p) => (p.y < 0.138 ? 0.6 : p.y > 0.144 && p.y < 0.15 ? 0.82 : 1) });

  // ---- the bow
  const wall = (y) => { let i = outer.length - 1; while (i > 0 && outer[i - 1][1] > y) i--; const [a, b] = [outer[Math.max(0, i - 1)], outer[i]], t = (y - a[1]) / (b[1] - a[1] || 1); return a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, t)); };
  const Y = 0.1215, Z = 0.0165, W = 5;
  const strip = (rows, v0, v1, shade) => bow.add(loft(rows, rows.map((_, j) => v0 + ((v1 - v0) * j) / (rows.length - 1)), false), SATIN, N, { keepUv: true, shade });
  const width = (out) => 0.0048 + 0.0132 * Math.sin(Math.min(1, out * 1.15) * Math.PI / 2) - 0.0022 * out ** 6;
  const loop = (s, size, lift, k0) => {
    const M = 12;
    strip(Array.from({ length: M + 1 }, (_, j) => {
      const t = j / M, a = t * Math.PI * 2, out = (1 - Math.cos(a)) / 2; // 0 at the knot, 1 at the far end
      const x = s * size * out ** 0.8, z = Z + 0.001 + Math.sin(a) * 0.0155 * Math.sin(Math.PI * Math.min(1, out * 0.9 + 0.1)) - out * 0.008;
      return Array.from({ length: W + 1 }, (_, i) => {
        const u = (i / W) * 2 - 1, half = width(out), fold = Math.cos(u * Math.PI * 2) * 0.0026 * (1 - out) ** 0.55;
        return [x - s * 0.0045 * out * u * u, Y + lift * out + u * half * (1 + 0.07 * s) - 0.004 * out * out, z + fold * Math.sign(Math.sin(a) || 1) + 0.002 * out * u];
      });
    }), k0, k0 + 0.42, (p) => {
      // gathered at the knot: dark there and in the valleys of the folds
      const out = Math.min(1, Math.abs(p.x) / size) ** 1.25, u = (p.y - Y - lift * out + 0.004 * out * out) / width(out);
      return (0.42 + 0.58 * Math.min(1, out * 2.6)) * (1 - 0.3 * (1 - out) * (0.5 - 0.5 * Math.cos(u * Math.PI * 2)));
    });
  };
  loop(1, 0.0645, 0.006, 0.02);
  loop(-1, 0.0635, 0.0035, 0.5);
  // two ends fall over the shoulder of the bell, cut to a swallowtail
  const end = (s, len, k0) => {
    const M = 9;
    strip(Array.from({ length: M + 1 }, (_, j) => {
      const t = j / M, y = Y - 0.003 - len * t, half = 0.005 + 0.0078 * Math.min(1, t * 2.4) ** 0.7, mid = s * (0.004 + 0.027 * t ** 0.85 + 0.0025 * Math.sin(t * 7));
      return Array.from({ length: 5 }, (_, i) => {
        const u = (i / 4) * 2 - 1, x = mid + u * half, dy = j === M ? -0.0075 * Math.abs(u) + 0.002 : j === M - 1 ? -0.002 * Math.abs(u) : 0, R = wall(y + dy) + 0.0022;
        const rest = Math.sqrt(Math.max(0, R * R - x * x)), free = Z + 0.002 + 0.02 * t;
        return [x, y + dy, Math.max(rest, free * (1 - t)) + 0.0022 * (1 + Math.sin(t * 8 + u * 1.6 + s)) * Math.min(1, t * 3)];
      });
    }), k0, k0 + 0.3, (p) => 0.5 + 0.5 * Math.min(1, Math.max(0, Y - p.y - 0.006) / 0.02));
  };
  end(1, 0.082, 0.1);
  end(-1, 0.07, 0.6);
  // knot, and the ribbon round the neck
  // the knot is a short ribbon drawn over the middle, pleated
  const pleat = (i) => (i % 2 ? 0.0012 : 0);
  strip(Array.from({ length: 8 }, (_, j) => {
    const a = (j / 7 - 0.5) * Math.PI * 1.25;
    return Array.from({ length: 7 }, (_, i) => {
      const u = (i / 6) * 2 - 1, k = 1 - 0.16 * u ** 4;
      return [u * (0.0068 + 0.0012 * Math.sin(a) ** 2), Y - 0.0002 - Math.sin(a) * 0.0092 * k, Z - 0.001 + Math.cos(a) * (0.0078 * k - pleat(i))];
    });
  }), 0.44, 0.58, (p) => 0.72 + 0.28 * Math.min(1, Math.max(0, p.z - Z) / 0.006));
  bow.add(lathe([[0.0126, Y - 0.0068], [0.0141, Y - 0.006], [0.0137, Y - 0.002], [0.0143, Y + 0.002], [0.0139, Y + 0.0062], [0.0126, Y + 0.0068]], 20), [SATIN[0] + 20, SATIN[1] + 500, 190, 60], N, { keepUv: true });

  // ---- clapper, hanging from its hook
  const hook = 0.0975;
  tongue.add(new THREE.TorusGeometry(0.0034, 0.0009, 4, 8).translate(0, -0.0015, 0), STEEL, N, { ppm: 900 });
  tongue.add(new THREE.CylinderGeometry(0.0011, 0.0011, 0.072, 6, 1, true).translate(0, -0.0405, 0), STEEL, N, { ppm: 900, shade: (p) => 0.55 + 4 * Math.max(0, -p.y - 0.03) });
  tongue.add(new THREE.SphereGeometry(0.0095, 12, 7).translate(0, -0.082, 0), STEEL, N, { ppm: 900, shade: 0.9 });
  await write('bell_ceremony', 'ceremony', [['bell_body', 'ceremony', bell], ['bow', 'ceremony_2s', bow, [0, 0, 0], 'bell_body'], ['clapper', 'ceremony', tongue, [0, hook, 0], 'bell_body']]);
}

// ================================================================ ceremony table: round, satin to the floor, a runner of adras, a velvet cushion for the bell
{
  const N = 1024, SATIN = [6, 6, 1012, 396], TOP = [6, 414, 296, 296], ADRAS = [6, 722, 1012, 186], VELVET = [314, 414, 296, 296], GOLD = [622, 414, 196, 196], CORD = [622, 622, 196, 56];
  const st = new Part(), S = 65, H = 0.76, RT = 0.226, FOLDS = 13, H0 = 0.746;
  // folds of uneven width; 1 on a ridge, -1 in a valley
  const wave = (a) => { const q = FOLDS * (a + 0.07 * Math.sin(a * 2 + 1) + 0.045 * Math.sin(a * 5 + 0.4)), c = Math.cos(q); return Math.sign(c) * Math.abs(c) ** 0.8; };
  const depth = (a, y) => (0.029 + 0.004 * Math.sin(a * 3 + 2)) * (1 - y / H0) ** 0.62;
  const R = (a, y) => RT + 0.004 + 0.0125 * (1 - y / H0) ** 0.8 + depth(a, y) * wave(a) * (y < H0 ? 1 : 0);
  const ring = (f) => Array.from({ length: S + 1 }, (_, i) => f((i / S) * Math.PI * 2));
  const at = (a, r, y) => [-Math.sin(a) * r, y, -Math.cos(a) * r];
  const ys = [0.001, 0.19, 0.44, 0.66, H0];
  const skirt = loft([...ys.map((y) => ring((a) => at(a, R(a, y), y + (y < 0.01 ? 0.003 * (1 + wave(a)) : 0)))), ring((a) => at(a, RT - 0.004, H))], [...ys.map((y) => (y / H) * 0.97), 1], true);
  st.add(skirt, SATIN, N, { keepUv: true, shade: (p) => {
    const a = Math.atan2(-p.x, -p.z), y = Math.min(p.y, H0), k = (1 - y / H0) ** 0.5;
    return (1 - 0.5 * k * (0.5 - 0.5 * wave(a < 0 ? a + Math.PI * 2 : a))) * (0.82 + 0.18 * Math.min(1, p.y / 0.12));
  } });
  const top = loft([ring((a) => at(a, RT - 0.004, H)), ring(() => [0, H, 0])], [0, 1], true), TP = top.attributes.position;
  for (let i = 0; i < TP.count; i++) top.attributes.uv.setXY(i, 0.5 + TP.getX(i) / 0.46, 0.5 + TP.getZ(i) / 0.46);
  st.add(top, TOP, N, { keepUv: true });

  // ---- the runner lies from front to back and hangs down at both ends, resting on the ridges of the folds
  const drop = 0.235, W = 0.082, across = 4, path = [[1, H0 - drop], [1, H0 - 0.15], [1, H0 - 0.07], [1, H0 - 0.008]];
  const hang = (s, y, x) => {
    const mid = Math.atan2(-x, -s * RT);
    let out = 0;
    for (const e of [-0.16, -0.08, 0, 0.08, 0.16]) out = Math.max(out, R(mid + e, y));
    const own = R(mid, y), r = Math.max(own + 0.004, out * 0.6 + own * 0.4 + 0.003);
    return [x, y, s * Math.sqrt(r * r - x * x)];
  };
  const cols = Array.from({ length: across + 1 }, (_, i) => (i / across) * 2 - 1), rows = [];
  for (const [, y] of path) rows.push(cols.map((u) => hang(-1, y + (y < H0 - 0.2 ? 0.004 * Math.cos(u * 5) : 0), u * W)));
  for (const s of [-1, 1]) rows.push(cols.map((u) => [u * W, H + 0.0028, s * Math.sqrt(0.2235 ** 2 - (u * W) ** 2)]));
  for (const [, y] of [...path].reverse()) rows.push(cols.map((u) => hang(1, y + (y < H0 - 0.2 ? 0.004 * Math.cos(u * 5 + 1) : 0), u * W)));
  const L = [0];
  for (let j = 1; j < rows.length; j++) L.push(L[j - 1] + Math.hypot(...[0, 1, 2].map((q) => rows[j][2][q] - rows[j - 1][2][q])));
  const run = loft(rows, L.map((l) => l / L.at(-1)), false, true), U = run.attributes.uv;
  // threads run along the cloth, the picture lies on its side
  for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i), U.getX(i));
  st.add(run, ADRAS, N, { keepUv: true, shade: (p) => (p.y > H && Math.hypot(p.x, p.z) < 0.1 ? 0.6 : 1) });

  // ---- cushion: thin pinched corners, a shallow round dent where the bell stands
  const G = 10, C = 0.232, Y = 0.801, pil = (top) => {
    const g = [];
    for (let j = 0; j <= G; j++) g.push(Array.from({ length: G + 1 }, (_, i) => {
      const q = (k) => Math.sin(((k / G) * 2 - 1) * Math.PI / 2) * 0.55 + ((k / G) * 2 - 1) * 0.45, u = q(i), v = q(j);
      const x = u * (C / 2) * (1 - 0.085 * (1 - v * v)), z = v * (C / 2) * (1 - 0.085 * (1 - u * u)), f = ((1 - u ** 4) * (1 - v ** 4)) ** 0.5, r = Math.hypot(x, z);
      const dent = 0.011 * (1 - Math.min(1, Math.max(0, (r - 0.052) / 0.03)) ** 1.5);
      return top ? [x, Y + 0.0645 * f - dent * f, z] : [x, Math.max(H + 0.004, Y - 0.06 * f), z];
    }));
    return g;
  };
  const fit = (g) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) g.attributes.uv.setXY(i, 0.5 + P.getX(i) / 0.25, 0.5 - P.getZ(i) / 0.25); return g; };
  st.add(fit(loft(pil(true), Array(G + 1).fill(0), false, true)), VELVET, N, { keepUv: true, shade: (p) => 1 - 0.22 * Math.exp(-(((Math.hypot(p.x, p.z) - 0.05) / 0.02) ** 2)) });
  st.add(fit(loft(pil(false), Array(G + 1).fill(0), false, false)), VELVET, N, { keepUv: true, pick: (f) => f.y > -0.995, shade: (p) => 0.35 + 0.6 * Math.min(1, Math.max(0, p.y - H) / 0.04) });
  // gold cord along the seam, a tassel at each corner
  const edge = pil(true), seam = [];
  for (let i = 0; i < G; i += 2) seam.push(edge[0][i]);
  for (let j = 0; j < G; j += 2) seam.push(edge[j][G]);
  for (let i = G; i > 0; i -= 2) seam.push(edge[G][i]);
  for (let j = G; j > 0; j -= 2) seam.push(edge[j][0]);
  seam.push(seam[0]);
  st.add(loft([[1, -0.0035], [1.026, 0], [1, 0.0035]].map(([k, dy]) => seam.map((p) => [p[0] * k, p[1] + dy, p[2] * k])), [0, 0.5, 1], true, true), CORD, N, { keepUv: true });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const k = C / 2 + 0.0045;
    const t = new THREE.LatheGeometry([[0.0088, -0.0385], [0.0066, -0.017], [0.0042, -0.0135], [0.0066, -0.0085], [0.005, -0.001], [0, 0.0015]].map((q) => new THREE.Vector2(...q)), 6);
    t.applyMatrix4(rot(sz * -0.16, 0, sx * 0.16));
    st.add(t, GOLD, N, { keepUv: true, at: [sx * k, Y + 0.001, sz * k] });
  }
  await write('bell_stand', 'stand', [['bell_stand', 'stand', st]]);
}

// ================================================================ balloon arch: opening 3.0 x 2.3 m, origin on the floor in the middle
{
  const N = 512, LATEX = [0, 1, 2, 3].map((i) => [8 + i * 128, 8, 112, 364]), CLOTH = [6, 390, 500, 116];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // middle line of the garland: up one side, over and down
  const X = 1.795, Y0 = 0.3, YS = 1.25, TOP = 2.595, line = [];
  for (let i = 0; i <= 20; i++) line.push(V(-X, Y0 + ((YS - Y0) * i) / 20, 0));
  for (let i = 1; i < 80; i++) { const a = Math.PI * (1 - i / 80); line.push(V(Math.cos(a) * X, YS + Math.sin(a) ** 0.92 * (TOP - YS), 0)); }
  for (let i = 20; i >= 0; i--) line.push(V(X, Y0 + ((YS - Y0) * i) / 20, 0));
  const path = new THREE.CatmullRomCurve3(line), LEN = path.getLength();
  const near = (p) => { let b = null, d = 9; for (const q of spots) { const e = q.distanceToSquared(p); if (e < d) (d = e), (b = q); } return b; };
  const spots = path.getSpacedPoints(300);

  // ---- fours tied round the line, each turned against the last; small ones pushed into the gaps
  const list = [], put = (t, ang, ring, r, kind) => {
    const c = path.getPointAt(Math.min(1, Math.max(0, t))), T = path.getTangentAt(Math.min(1, Math.max(0, t))), side = V(0, 0, 1), up = side.clone().cross(T).normalize();
    const dir = up.multiplyScalar(Math.cos(ang)).addScaledVector(side, Math.sin(ang));
    list.push({ p: c.clone().addScaledVector(dir, ring), home: c, r, kind });
  };
  const n = 28;
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) put((i + 0.5) / n + (rnd() - 0.5) * 0.008, (k + (i % 2) * 0.5) * (Math.PI / 2) + (rnd() - 0.5) * 0.35, 0.14, [0.15, 0.142, 0.13, 0.112][Math.floor(rnd() * 4)], 0);
  for (let i = 0; i < 36; i++) put((i + 0.5) / 36 + (rnd() - 0.5) * 0.01, (i % 3 ? 1 : -1) * Math.PI / 2 + (rnd() - 0.5) * 2.1, 0.235, 0.06 + rnd() * 0.022, 1);
  for (let step = 0; step < 260; step++) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], d = b.p.clone().sub(a.p), l = d.length() || 1e-6, want = (a.r + b.r) * 0.93;
      if (l >= want) continue;
      const m = b.r ** 2 / (a.r ** 2 + b.r ** 2), push = d.multiplyScalar(((want - l) / l) * 0.4);
      a.p.addScaledVector(push, -m), b.p.addScaledVector(push, 1 - m);
    }
    for (const q of list) {
      // the string holds them: in towards the line, never further out than the tube
      const c = near(q.p), o = q.p.clone().sub(c), l = o.length() || 1e-6, max = 0.298 - q.r;
      q.p.addScaledVector(o, l > max ? (max - l) / l : -0.012);
      q.p.y = Math.max(q.p.y, 0.2 + q.r);
    }
  }
  for (const q of list) q.c = near(q.p), q.axis = q.p.clone().sub(q.c).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.12)).normalize();
  // ---- colours: none beside its own kind if it can be helped
  const share = [0.42, 0.33, 0.25], used = [0, 0, 0];
  list.forEach((q, i) => {
    if (q.kind && i % 4 === 1) return void (q.col = 3);
    const cost = share.map((s, c) => used[c] / (s * (i + 1)) * 1.2 + list.slice(0, i).filter((o) => o.col === c && o.p.distanceTo(q.p) < (o.r + q.r) * 1.15).length * 0.55 + rnd() * 0.5);
    q.col = cost.indexOf(Math.min(...cost)), used[q.col]++;
  });
  // ---- one balloon: a pear, its neck towards the string; v runs from the neck to the crown
  const DIRS = Array.from({ length: 48 }, (_, i) => { const y = 1 - (i + 0.5) / 24, k = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * k, y, Math.sin(a) * k); });
  /** Share of the sky a point of balloon q sees past the others, weighted by how straight it looks there. */
  const sky = (p, dir, q) => {
    let open = 0, all = 0;
    for (const d of DIRS) {
      const w = d.dot(dir);
      if (w <= 0.02) continue;
      all += w;
      let clear = true;
      for (const o of q.round) {
        const x = o.p.x - p.x, y = o.p.y - p.y, z = o.p.z - p.z, t = x * d.x + y * d.y + z * d.z;
        if (t > 0 && x * x + y * y + z * z - t * t < o.r * o.r) { clear = false; break; }
      }
      if (clear) open += w;
    }
    return open / all;
  };
  for (const q of list) q.round = list.filter((o) => o !== q && o.p.distanceTo(q.p) < 0.62);
  // the near copy, and a light one for phones and for far away
  for (const lo of [false, true]) {
  const part = new Part();
  for (const q of list) {
    const g = new THREE.IcosahedronGeometry(1, q.r > 0.09 && !lo ? 2 : 1), P = g.attributes.position, Q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.axis), v = V(), M = V(), at = [], nor = [], uv = [];
    const twist = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, 0));
    for (let t = 0; t < P.count; t += 3) {
      const tri = [0, 1, 2].map((k) => {
        v.fromBufferAttribute(P, t + k).normalize().applyQuaternion(twist);
        const low = Math.max(0, -v.y), o = v.clone().multiply(V(1 - 0.13 * low ** 1.5, 1 + 0.13 * low, 1 - 0.13 * low ** 1.5));
        return { p: o.multiplyScalar(q.r).applyQuaternion(Q).add(q.p), n: v.clone().applyQuaternion(Q), uv: [0.5 + 0.4 * v.x, 0.5 + 0.5 * v.y] };
      });
      M.copy(tri[0].p).add(tri[1].p).add(tri[2].p).divideScalar(3);
      // what hardly any look from outside can reach is left out
      const look = Math.max(...[M, ...tri.map((c) => c.p)].map((p, k) => sky(p, k ? tri[k - 1].n : tri[0].n.clone().add(tri[1].n).add(tri[2].n).normalize(), q)));
      if (look < (lo ? 0.06 : 0.03)) continue;
      for (const c of tri) at.push(...c.p.toArray()), nor.push(...c.n.toArray()), uv.push(...c.uv);
    }
    const o = new THREE.BufferGeometry(), tone = 0.95 + rnd() * 0.1;
    for (const [k, d, z] of [['position', at, 3], ['normal', nor, 3], ['uv', uv, 2]]) o.setAttribute(k, new THREE.Float32BufferAttribute(d, z));
    part.add(o, LATEX[q.col], N, { keepUv: true, shade: (p) => tone * (0.34 + 0.66 * Math.min(1, sky(p, p.clone().sub(q.p).normalize(), q) * 1.25)) });
  }
  // ---- feet: weights under gathered white cloth
  for (const s of [-1, 1]) {
    const S = 26, ring = (r, y, f) => Array.from({ length: S + 1 }, (_, i) => { const a = (i / S) * Math.PI * 2, k = r + f * Math.cos(a * 7 + Math.sin(a * 2 + s)); return [s * X - Math.sin(a) * k, y, -Math.cos(a) * k]; });
    part.add(loft([ring(0.268, 0.001, 0.02), ring(0.255, 0.07, 0.016), ring(0.225, 0.16, 0.011), ring(0.16, 0.235, 0.012), ring(0.08, 0.27, 0.006)], [0, 0.25, 0.55, 0.85, 1], true), CLOTH, N, { keepUv: true, shade: (p) => { const a = Math.atan2(-(p.x - s * X), -p.z); return (0.8 + 0.2 * Math.cos(a * 7 + Math.sin(a * 2 + s))) * (p.y > 0.2 ? 0.7 : 1); } });
  }
  const all = new THREE.Box3().setFromArray(part.pos);
  console.log('arch', list.length, 'balloons', all.min.toArray().map((v) => v.toFixed(2)), all.max.toArray().map((v) => v.toFixed(2)), 'line', LEN.toFixed(2));
  await write(lo ? 'balloon_arch.lo' : 'balloon_arch', 'arch', [['balloon_arch', 'arch', part]]);
  }
}

// ================================================================ bouquet: 3 peonies, 4 roses, 4 daisies; origin where the hand holds it, 0.10 m above the bottom
{
  const N = 1024, PEONY = [3, 3, 250, 250], ROSE = [259, 3, 250, 250], CREAM = [515, 3, 250, 250], DAISY = [771, 3, 250, 250], LEAF = [3, 259, 250, 250], TWIG = [259, 259, 250, 250], EYE = [517, 261, 116, 116], STEM = [645, 261, 116, 116], RIBBON = [772, 260, 248, 118], PAPER = [5, 523, 1014, 496];
  const b = new Part(), V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  /** A flower head at p that looks along d, turned by t. */
  const place = (p, d, t) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, t)), V(1, 1, 1));
  /** A petal is a patch of a bowl: prof is [radius, height] from the base to the rim, wrap its width as an angle. */
  const petal = (reg, prof, wrap, turn, cols, post, o = {}) => {
    const lean = (rnd() - 0.5) * 0.14, size = 0.94 + rnd() * 0.12, wob = rnd() * 6;
    const rows = prof.map(([r, y], j) => {
      const k = j / (prof.length - 1);
      return Array.from({ length: cols + 1 }, (_, i) => {
        const u = (i / cols) * 2 - 1, a = turn + (u * wrap) / 2, q = r * size * (1 + lean * k) - (o.cup ?? 0) * u * u * k + (o.ruffle ?? 0) * k * k * Math.sin(u * 4 + wob);
        return [Math.sin(a) * q, y * size + (o.ruffle ?? 0) * k * k * Math.cos(u * 5 + wob), Math.cos(a) * q];
      });
    });
    const g = loft(rows, prof.map((_, j) => j / (prof.length - 1)), false, false), tone = o.tone ?? 1, v = prof.length, P = g.attributes.position, base = prof[0][1], tall = prof.at(-1)[1] - base;
    b.add(g, reg, N, { keepUv: true, post, shade: (p) => tone * (o.dark ?? 0.55) + (tone - tone * (o.dark ?? 0.55)) * Math.min(1, Math.max(0, (Math.hypot(p.x, p.z) / (o.reach ?? 0.03)) * 0.5 + ((p.y - base) / (Math.abs(tall) + 0.01)) * 0.5)) });
  };
  const ring = (reg, n, prof, wrap, t0, cols, post, o) => { for (let i = 0; i < n; i++) petal(reg, prof.map(([r, y]) => [r + i * 0.0006, y]), wrap, t0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.2, cols, post, { ...o, tone: (o.tone ?? 1) * (0.94 + rnd() * 0.1) }); };
  const peony = (m) => {
    ring(PEONY, 5, [[0.006, -0.022], [0.036, -0.016], [0.053, 0.006]], 1.55, 0.2, 3, m, { ruffle: 0.004, reach: 0.05, dark: 0.5 });
    ring(PEONY, 5, [[0.006, -0.018], [0.036, -0.002], [0.040, 0.021]], 1.5, 0.8, 3, m, { ruffle: 0.004, cup: 0.004, reach: 0.04, dark: 0.5 });
    ring(PEONY, 5, [[0.008, -0.008], [0.029, 0.008], [0.026, 0.03]], 1.6, 0.3, 2, m, { ruffle: 0.003, cup: 0.003, tone: 0.97 });
    ring(PEONY, 4, [[0.004, 0], [0.018, 0.016], [0.013, 0.033]], 1.9, 0.9, 2, m, { ruffle: 0.003, tone: 0.9 });
    ring(PEONY, 3, [[0.002, 0.008], [0.007, 0.03]], 2.3, 0.2, 2, m, { ruffle: 0.003, tone: 0.8, dark: 0.7 });
  };
  const rose = (reg, m) => {
    ring(reg, 5, [[0.006, -0.02], [0.029, -0.006], [0.043, 0.012]], 1.7, 0, 3, m, { ruffle: 0.002, cup: 0.005, reach: 0.045, dark: 0.45 });
    ring(reg, 4, [[0.006, -0.014], [0.026, 0.004], [0.030, 0.024]], 2.0, 0.6, 3, m, { ruffle: 0.0015, cup: 0.002, reach: 0.03, dark: 0.4 });
    ring(reg, 3, [[0.008, 0], [0.019, 0.014], [0.0175, 0.031]], 2.5, 0.2, 2, m, { cup: 0.001, tone: 0.9, dark: 0.45 });
    ring(reg, 2, [[0.008, 0.01], [0.0095, 0.034]], 3.6, 1.1, 4, m, { tone: 0.78, dark: 0.6, reach: 0.01 });
  };
  const daisy = (m) => {
    const S = 8, disc = (r0, r1, y0, y1, y2, t, tone) => {
      const at = (r, y, w) => Array.from({ length: S + 1 }, (_, i) => { const a = (i / S) * Math.PI * 2; return [Math.sin(a) * r, y + w * Math.sin(i * 2.4 + t) * (i % S ? 1 : 1), Math.cos(a) * r]; });
      const g = loft([at(r1, y2, 0.002), at(r0, y1, 0), at(0.0001, y0, 0)], [0, 0.5, 1], true), P = g.attributes.position, U = g.attributes.uv, c = Math.cos(t), s = Math.sin(t);
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) / r1, z = P.getZ(i) / r1; U.setXY(i, 0.5 + (x * c - z * s) * 0.5, 0.5 + (x * s + z * c) * 0.5); }
      b.add(g, DAISY, N, { keepUv: true, post: m, shade: tone });
    };
    disc(0.016, 0.037, 0, 0.001, -0.004, 0, 0.82), disc(0.015, 0.034, 0.003, 0.005, 0.006, 1.4, 1);
    const eye = new THREE.SphereGeometry(0.0095, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.0035, 0);
    b.add(eye, EYE, N, { fit: true, axis: 1, post: m });
  };
  // ---- heads on a dome
  const C = V(0, 0.165, 0), heads = [
    [10, 15, 0.132, 'p', 1.08], [48, -56, 0.124, 'r', 1.15], [45, 48, 0.126, 'r', 1.1], [50, 132, 0.122, 'c', 1.2], [48, 222, 0.124, 'r', 1.15],
    [68, -6, 0.118, 'p', 1.05], [70, 84, 0.12, 'c', 1.1], [78, 38, 0.136, 'd', 0.95], [68, 172, 0.118, 'p', 1.05], [72, 262, 0.126, 'd', 1.1], [78, -48, 0.136, 'd', 0.95],
  ];
  for (const [tilt, az, r, kind, k] of heads) {
    const t = (tilt * Math.PI) / 180, z = (az * Math.PI) / 180, d = V(Math.sin(t) * Math.sin(z), Math.cos(t), Math.sin(t) * Math.cos(z)), p = C.clone().addScaledVector(d, r), m = place(p, d.clone().add(V(0, 0.2, 0)).normalize(), rnd() * 6).scale(V(k, k, k));
    if (kind === 'p') peony(m); else if (kind === 'd') daisy(m); else rose(kind === 'r' ? ROSE : CREAM, m);
  }
  // ---- leaves and twigs between the heads: a card bent along its rib
  const card = (reg, az, tilt, r, len, w, tone) => {
    const t = (tilt * Math.PI) / 180, z = (az * Math.PI) / 180, rows = [0, 0.5, 1].map((k) => { const q = t + k * 0.35, y = Math.cos(q) * len * k, o = Math.sin(q) * len * k; return [-1, 0, 1].map((u) => [(u * w) / 2, y + Math.abs(u) * 0.006, o]); });
    const g = loft(rows, [0, 0.5, 1], false, false).applyMatrix4(rot(0, z, 0)), d = V(Math.sin(t) * Math.sin(z), Math.cos(t), Math.sin(t) * Math.cos(z));
    b.add(g, reg, N, { keepUv: true, at: C.clone().addScaledVector(d, r).toArray(), shade: (p) => tone * (0.5 + 0.5 * Math.min(1, p.distanceTo(C) / 0.15)) });
  };
  for (const [az, tilt, r, len, w] of [[-28, 66, 0.07, 0.1, 0.065], [20, 62, 0.07, 0.105, 0.065], [100, 64, 0.07, 0.1, 0.065], [-78, 66, 0.07, 0.1, 0.065], [202, 64, 0.07, 0.1, 0.065]]) card(LEAF, az, tilt, r, len, w, 1);
  for (const [az, tilt, r, len, w] of [[-20, 34, 0.07, 0.11, 0.07], [88, 34, 0.07, 0.115, 0.075], [176, 36, 0.07, 0.11, 0.075], [-92, 36, 0.07, 0.115, 0.075]]) card(TWIG, az, tilt, r, len, w, 1);
  // ---- dark greenery that closes the view down into the paper
  b.add(loft([Array.from({ length: 10 }, (_, i) => [Math.sin((i / 9) * Math.PI * 2) * 0.1, 0.16 + 0.008 * (i % 2), Math.cos((i / 9) * Math.PI * 2) * 0.1]), Array.from({ length: 10 }, (_, i) => [Math.sin((i / 9) * Math.PI * 2) * 0.05, 0.215, Math.cos((i / 9) * Math.PI * 2) * 0.05]), Array(10).fill([0, 0.222, 0])], [0, 0.6, 1], true), [70, 330, 110, 110], N, { keepUv: true, shade: 0.42 });
  // ---- paper: gathered in the hand, folds opening upwards, one corner higher at the back
  const S = 26, NECK = 0.03, fold = (a) => Math.sin(a * 8 + 0.8 * Math.sin(a * 3)), sheet = (y, r, f, rise) => Array.from({ length: S + 1 }, (_, i) => { const a = (i / S) * Math.PI * 2, k = r + f * fold(a), back = 0.5 - 0.5 * Math.cos(a); return [Math.sin(a) * k, y + rise * (back * 1.3 + 0.25 * fold(a) + 0.3 * Math.sin(a * 5)), Math.cos(a) * k]; });
  b.add(loft([sheet(-0.07, 0.038, 0.007, 0.004), sheet(NECK, 0.0195, 0.0014, 0), sheet(0.1, 0.068, 0.008, 0), sheet(0.172, 0.117, 0.011, 0.022)], [0, 0.34, 0.62, 1], true), PAPER, N, { keepUv: true, shade: (p) => { const a = Math.atan2(p.x, p.z); return (0.82 + 0.18 * fold(a)) * (Math.abs(p.y - NECK) < 0.01 ? 0.72 : 1); } });
  // ---- stems
  for (let i = 0; i < 4; i++) {
    const a = i * 2.1, r = i ? 0.0125 : 0, g = new THREE.CylinderGeometry(0.0034, 0.0034, 0.07, 4, 1, false).toNonIndexed();
    b.add(g, STEM, N, { pick: (f) => f.y < 0.5, at: [Math.sin(a) * r, -0.065 + (i ? 0.004 * (i % 3) : 0), Math.cos(a) * r], shade: 0.85 });
  }
  // ---- ribbon round the neck and a bow
  const band = (y, r) => Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  b.add(loft([band(NECK - 0.011, 0.0247), band(NECK + 0.011, 0.0247)], [0, 1], true), RIBBON, N, { keepUv: true, shade: 0.9 });
  const zf = 0.0275;
  for (const s of [-1, 1]) {
    const path = [[0, 0.004, 0.008], [0.02, 0.014, 0.018], [0.042, 0.016, 0.026], [0.057, 0.006, 0.028], [0.046, -0.005, 0.025], [0.02, -0.004, 0.014], [0, 0, 0.008]];
    const rows = [-1, 0, 1].map((w) => path.map(([x, z, h]) => [s * x, NECK + 0.14 * x + w * h * 0.5, zf + z + (w ? 0 : 0.002) - x * 0.18]));
    b.add(loft(rows, [0, 0.5, 1], false, s < 0), RIBBON, N, { keepUv: true, shade: (p) => 0.55 + 0.45 * Math.min(1, Math.abs(p.x) / 0.03) });
    const tail = [[0.002, 0, 0.004, 0.008], [0.012, -0.03, 0.01, 0.018], [0.018, -0.062, 0.005, 0.02], [0.03, -0.094, 0.01, 0.02]];
    b.add(loft(tail.map(([x, y, z, w], j) => [-1, 1].map((u) => [s * x + (u * w) / 2, NECK + y * (s < 0 ? 1 : 0.86) + (j === 3 ? u * s * 0.007 : 0), zf + z + u * s * 0.002])), [0, 0.33, 0.66, 1], false, true), [RIBBON[0], RIBBON[1] + 20, RIBBON[2], 70], N, { keepUv: true, shade: (p) => 0.7 + 0.3 * Math.min(1, (NECK - p.y) / 0.03) });
  }
  b.add(new THREE.SphereGeometry(0.0085, 6, 3).scale(0.9, 1.1, 0.7), RIBBON, N, { fit: true, axis: 2, at: [0, NECK, zf + 0.006] });
  const box3 = new THREE.Box3().setFromArray(b.pos);
  console.log('bouquet', box3.min.toArray().map((v) => v.toFixed(3)), box3.max.toArray().map((v) => v.toFixed(3)));
  await write('flower_bouquet', 'bouquet', [['flower_bouquet', 'bouquet_clip_2s', b]]);
}
