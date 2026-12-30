// Far copies of a car: node docs/tools/car-lod-pipeline.mjs <public/models/x.glb> <modelId>  ->  x.mid.glb and x.lo.glb
// Everything that ends up with the same in-game material (see overhaulCarMaterials) becomes one mesh, so a far car
// costs a dozen draw calls instead of ~40. The kc_wheel_* pivots stay, so wheels still spin and steer.
// Needs @gltf-transform/core, /extensions, /functions and meshoptimizer.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , inp, model] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const B = 'Chevrolet_Beat_2010_';
// class -> material names; the first name represents the class in the output. 'bare' keeps its own colour in the game.
const CLASSES = {
  onix: { paint: ['primary'], glass: ['glass', 'onix_90_8.0'], tail: ['right_rear_light', 'group_6.0'], head: ['onix_90_1.0', 'frontbump.1'], amber: ['onix_90_1.3'], tire: ['wheel.1', 'wheel.2'], rim: ['wheel.0', 'wheel.3'], metal: ['frontbump.2', 'frontbump.3'], trim: ['instance_0.0', 'onix_90_2.0', 'onix_90_4.0'], bare: ['material_0', 'instance_2.2', 'onix_90_1.2', 'frontbump.4'] },
  cobalt: { paint: ['primary'], glass: ['Gravel_-_Gravel'], tail: ['left_rear_light', 'right_rear_light.001'], head: ['left_front_light', 'right_front_light'], tire: ['roda.043'], rim: ['roda.026'], chrome: ['escape.008'], interior: ['painel.1', 'bancos.4', 'steering_ok.0'], trim: ['bump_front_ok.014'] },
  spark: { paint: [`${B}carpaint`], glass: [`${B}clearglass`, `${B}greenglass`, `${B}darkglass`], tail: [`${B}redglass`], amber: [`${B}orangeglass`], tire: [`${B}tire`], rim: [`${B}rim`, `${B}glossymetal`], chrome: [`${B}chrome`, `${B}mirror`], metal: [`${B}brakedisk`], interior: [`${B}interior`], trim: [`${B}black`] },
  damas: { paint: ['material_3'], glass: ['material_5'], tail: ['material_2', 'material_12'], head: ['material_11'], amber: ['material_9'], tire: ['material_15', '.001'], chrome: ['material_13'], interior: ['material_6', 'material_10'], trim: ['material_4', 'material_7', 'material_8', 'material_14'], bare: ['material'] },
  malibu13: { paint: ['carpaint'], glass: ['clearglass', 'Glass.001', 'darkglass', 'windowglass'], tail: ['redglass'], amber: ['orangeglass'], tire: ['Tire'], rim: ['white', 'material', 'material_21'], metal: ['Wheel_Brake_Disk', 'brakedisk', 'blue', 'green'], interior: ['interior_second', 'interior_third', 'interior_fourth', 'interior_fifth'], trim: ['black', 'Car_plastic_dark', 'Car_Textured_Rough_Plastic'] },
  malibu19: { paint: ['carpaint_mat'], glass: ['glass', 'glass_norm', 'black_glass1'], tail: ['red_sq', 'red_metal'], head: ['light_SQ'], amber: ['orange'], tire: ['tyre'], rim: ['material'], chrome: ['chrome_mat', 'chrome_light'], trim: ['black_P', 'chassis1', 'plastic_B', 'phong17', 'tapete', 'speaker', 'interior', 'seatb', 'wood1'], bare: ['cuero_Bei', 'tela', 'manuf'] },
};
const classes = CLASSES[model];
const classOf = (name) => Object.keys(classes).find((k) => classes[k].includes(name)) ?? 'trim';
const src = await io.read(inp);
const scene = src.getRoot().listScenes()[0];
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const trs = (t, q, s) => { const [x, y, z, w] = q; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; };
// ---- collect triangles per wheel (or body) and class, in model space (wheels: relative to their hub) ----
const wheels = []; const parts = new Map();
scene.traverse((node) => {
  if (node.getExtras().kcWheel) wheels.push(node);
});
const wheelOf = (node) => { for (let n = node; n; n = n.getParentNode()) if (wheels.includes(n)) return n; return null; };
scene.traverse((node) => {
  const mesh = node.getMesh(); if (!mesh) return;
  const wheel = wheelOf(node); const hub = wheel ? wheel.getWorldTranslation() : [0, 0, 0];
  const inst = node.getExtension('EXT_mesh_gpu_instancing'); let mats = [node.getWorldMatrix()];
  if (inst) {
    const T = inst.getAttribute('TRANSLATION'), R = inst.getAttribute('ROTATION'), S = inst.getAttribute('SCALE'); const n = (T ?? R ?? S).getCount();
    mats = Array.from({ length: n }, (_, i) => mul(node.getWorldMatrix(), trs(T ? T.getElement(i, []) : [0, 0, 0], R ? R.getElement(i, []) : [0, 0, 0, 1], S ? S.getElement(i, []) : [1, 1, 1])));
  }
  for (const p of mesh.listPrimitives()) {
    const mname = p.getMaterial()?.getName() ?? ''; const cls = classOf(mname); const key = `${wheel ? wheels.indexOf(wheel) : -1}|${cls}`;
    let part = parts.get(key); if (!part) parts.set(key, (part = { wheel, cls, pos: [], nor: [], idx: [] }));
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices()?.getArray(); const n = P.getCount();
    for (const M of mats) {
      const base = part.pos.length / 3; const v = [0, 0, 0], k = [0, 1, 0];
      const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
      for (let i = 0; i < n; i++) {
        P.getElement(i, v); N?.getElement(i, k);
        for (let r = 0; r < 3; r++) part.pos.push(M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r] - hub[r]);
        const q = [0, 1, 2].map((r) => M[r] * k[0] + M[4 + r] * k[1] + M[8 + r] * k[2]); const l = Math.hypot(...q) || 1; part.nor.push(q[0] / l, q[1] / l, q[2] / l);
      }
      const cnt = I ? I.length : n;
      for (let i = 0; i < cnt; i += 3) { const t = [0, 1, 2].map((j) => base + (I ? I[i + j] : i + j)); if (det < 0) t.reverse(); part.idx.push(...t); }
    }
  }
});
let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
for (const p of parts.values()) { const h = p.wheel ? p.wheel.getWorldTranslation() : [0, 0, 0]; for (let i = 0; i < p.pos.length; i++) { const d = i % 3, q = p.pos[i] + h[d]; min[d] = Math.min(min[d], q); max[d] = Math.max(max[d], q); } }
const len = Math.max(max[0] - min[0], max[2] - min[2]);
// ---- merge vertices that share position and (almost) normal ----
function weld({ pos, nor, idx }, normals = true) {
  const map = new Map(), P = [], N = [], R = new Uint32Array(pos.length / 3);
  for (let i = 0; i < R.length; i++) {
    const k = [0, 1, 2].map((d) => Math.round(pos[i * 3 + d] / len * 40000)).join() + (normals ? '|' + [0, 1, 2].map((d) => Math.round(nor[i * 3 + d] * 12)).join() : '');
    let j = map.get(k); if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); } R[i] = j;
  }
  const I = []; for (let i = 0; i < idx.length; i += 3) { const a = R[idx[i]], b = R[idx[i + 1]], c = R[idx[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(I) };
}
// ---- smooth normals from the simplified faces, with a hard edge where faces meet at more than 40 degrees ----
function creaseNormals(P, I) {
  const f = I.length / 3, fn = new Float32Array(I.length), at = new Map();
  for (let t = 0; t < f; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => I[t * 3 + j] * 3); const u = [0, 1, 2].map((d) => P[b + d] - P[a + d]), v = [0, 1, 2].map((d) => P[c + d] - P[a + d]);
    fn.set([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t * 3);
    for (let j = 0; j < 3; j++) { const k = I[t * 3 + j]; if (!at.has(k)) at.set(k, []); at.get(k).push(t); }
  }
  const area = Array.from({ length: f }, (_, t) => Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1e-12); const cos = Math.cos((40 * Math.PI) / 180);
  const pos = [], nor = [], idx = [], seen = new Map();
  for (let t = 0; t < f; t++) for (let j = 0; j < 3; j++) {
    const k = I[t * 3 + j], n = [0, 0, 0];
    for (const o of at.get(k)) { const dot = (fn[t * 3] * fn[o * 3] + fn[t * 3 + 1] * fn[o * 3 + 1] + fn[t * 3 + 2] * fn[o * 3 + 2]) / (area[t] * area[o]); if (Math.abs(dot) > cos) for (let d = 0; d < 3; d++) n[d] += fn[o * 3 + d] * Math.sign(dot); }
    const l = Math.hypot(...n) || 1; const q = n.map((x) => x / l); const key = `${k}|${q.map((x) => Math.round(x * 60)).join()}`;
    let i = seen.get(key); if (i === undefined) { i = pos.length / 3; seen.set(key, i); pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); nor.push(...q); } idx.push(i);
  }
  return { P: new Float32Array(pos), N: new Float32Array(nor), R: new Uint32Array(idx) };
}
const LEVELS = {
  mid: { budget: { paint: 18000, glass: 2500, tail: 1200, head: 1500, amber: 300, trim: 5000, interior: 2200, bare: 2500, chrome: 1500, metal: 800, tire: 2500, rim: 1000 }, wheel: { tire: 500, rim: 900, bare: 900, chrome: 900, other: 250 }, err: 0.004 },
  lo: { budget: { paint: 5000, glass: 400, tail: 160, head: 200, amber: 40, trim: 700, interior: 200, bare: 200, chrome: 160, metal: 80, tire: 400, rim: 160 }, wheel: { tire: 160, rim: 220, bare: 160, chrome: 220, other: 0 }, err: 0.015 },
};
// Cars whose stored body normals are bad in places (see car-normals.mjs).
const FRESH = ['onix', 'malibu13', 'cobalt'];
const total = (l) => l.reduce((s, x) => s + x, 0);
for (const [name, cfg] of Object.entries(LEVELS)) {
  const out = new Document(); const buf = out.createBuffer(); const sc = out.createScene('car'); const matCache = new Map(); const tris = {};
  const body = out.createNode('body'); sc.addChild(body); const pivots = new Map();
  for (const w of wheels) {
    const steer = out.createNode(w.getName()).setTranslation(w.getWorldTranslation()).setExtras(w.getExtras()); const spin = out.createNode(w.listChildren()[0].getName());
    steer.addChild(spin); sc.addChild(steer); pivots.set(w, spin);
  }
  for (const part of parts.values()) {
    let target = part.wheel ? (cfg.wheel[part.cls] ?? cfg.wheel.other) : cfg.budget[part.cls]; if (!target) continue;
    // The big flat boot lid of this one folds when it is cut down as far as the others.
    const fine = model === 'onix' && name === 'mid' && !part.wheel && ['paint', 'bare'].includes(part.cls);
    if (fine) target *= 1.7;
    const err = fine ? 0.0012 : cfg.err;
    const flat = (part.cls === 'paint' && (name === 'lo' || FRESH.includes(model))) || (['glass', 'trim'].includes(part.cls) && model === 'onix') || (part.cls === 'trim' && model === 'cobalt');
    let { P, N, I } = weld(part, !flat); let R = I;
    if (I.length / 3 > target) {
      // Normals weigh in, so the body keeps its highlights and does not look dented. The far body is simplified by
      // shape alone and gets fresh normals: stretched old ones make big panels look bent.
      // The onix body is stored with some panels facing inwards, so it needs fresh normals at both levels;
      // its glass tears into holes unless it is welded by position alone.
      [R] = flat ? MeshoptSimplifier.simplify(I, P, 3, target * 3, err, ['Prune']) : MeshoptSimplifier.simplifyWithAttributes(I, P, 3, N, 3, [0.35, 0.35, 0.35], null, target * 3, err, ['Prune']);
      if (R.length / 3 > target * 1.5) [R] = MeshoptSimplifier.simplifySloppy(R, P, 3, null, target * 3, err * 2);
    }
    if (flat) ({ P, N, R } = creaseNormals(P, R));
    if (!R.length) continue;
    const used = new Map(); const ri = Array.from(R, (v) => { let j = used.get(v); if (j === undefined) used.set(v, (j = used.size)); return j; });
    const p = new Float32Array(used.size * 3), n = new Float32Array(used.size * 3);
    for (const [v, j] of used) for (let d = 0; d < 3; d++) { p[j * 3 + d] = P[v * 3 + d]; n[j * 3 + d] = N[v * 3 + d]; }
    const mname = classes[part.cls]?.[0] ?? classes.trim[0]; let mat = matCache.get(mname); if (!mat) matCache.set(mname, (mat = out.createMaterial(mname)));
    if (part.cls === 'bare') { const m = src.getRoot().listMaterials().find((x) => x.getName() === mname); mat.setBaseColorFactor(m.getBaseColorFactor()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor()); }
    const prim = out.createPrimitive().setMaterial(mat).setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(p).setBuffer(buf)).setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(n).setBuffer(buf)).setIndices(out.createAccessor().setType('SCALAR').setArray(used.size > 65535 ? new Uint32Array(ri) : new Uint16Array(ri)).setBuffer(buf));
    const node = out.createNode(`${part.cls}`).setMesh(out.createMesh(part.cls).addPrimitive(prim)); (part.wheel ? pivots.get(part.wheel) : body).addChild(node);
    tris[part.cls] = (tris[part.cls] ?? 0) + ri.length / 3;
  }
  await out.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = inp.replace(/\.glb$/, `.${name}.glb`); await io.write(file, out);
  console.log(model, name, 'tris', total(Object.values(tris)), JSON.stringify(tris), 'KB', Math.round(fs.statSync(file).size / 1024));
}
