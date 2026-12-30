// Fresh smooth normals for the painted body of a car whose stored ones make the doors look dented.
// node docs/tools/car-normals.mjs <public/models/x.glb> <paint material name>
// An optional third argument "len0,len1,h0,h1" (shares of the car's length from its -Z/-X end, and of its height) first
// drops the paint in that box on both sides: paint under a black pillar cover flickers through it.
// Run car-lod-pipeline.mjs afterwards. Needs @gltf-transform/core, /extensions, /functions and meshoptimizer.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [, , file, paint, cut] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
const cos = Math.cos((38 * Math.PI) / 180);
let done = 0;
if (cut) {
  const [l0, l1, h0, h1] = cut.split(',').map(Number); const { getBounds } = await import('@gltf-transform/functions');
  const { min, max } = getBounds(doc.getRoot().listScenes()[0]); const long = max[0] - min[0] > max[2] - min[2] ? 0 : 2, wide = 2 - long; let gone = 0;
  for (const node of doc.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    if (prim.getMaterial()?.getName() !== paint) continue;
    const P = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), M = node.getWorldMatrix(), keep = [];
    for (let i = 0; i < I.length; i += 3) {
      const c = [0, 0, 0]; for (let j = 0; j < 3; j++) { const v = P.getElement(I[i + j], []); for (let d = 0; d < 3; d++) c[d] += (M[d] * v[0] + M[4 + d] * v[1] + M[8 + d] * v[2] + M[12 + d]) / 3; }
      const l = (c[long] - min[long]) / (max[long] - min[long]), h = (c[1] - min[1]) / (max[1] - min[1]), w = Math.abs((c[wide] - min[wide]) / (max[wide] - min[wide]) - 0.5);
      if (l > l0 && l < l1 && h > h0 && h < h1 && w > 0.25) gone++; else keep.push(I[i], I[i + 1], I[i + 2]);
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new I.constructor(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
  }
  console.log('dropped', gone);
}
// Primitives of one mesh are treated together, so a seam between two of them stays smooth.
for (const mesh of doc.getRoot().listMeshes()) {
  const prims = mesh.listPrimitives().filter((p) => p.getMaterial()?.getName() === paint);
  if (!prims.length) continue;
  const at = new Map(), faces = [];
  for (const prim of prims) {
    const P = prim.getAttribute('POSITION'); const I = prim.getIndices()?.getArray() ?? Uint32Array.from({ length: P.getCount() }, (_, i) => i);
    const v = Array.from({ length: P.getCount() }, (_, i) => P.getElement(i, []));
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [v[I[i]], v[I[i + 1]], v[I[i + 2]]];
      const u = [0, 1, 2].map((d) => b[d] - a[d]), w = [0, 1, 2].map((d) => c[d] - a[d]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const f = { prim, n, area: Math.hypot(...n) || 1e-20, p: [a, b, c], keys: [a, b, c].map((q) => q.map((x) => Math.round(x * 1e5)).join()) };
      faces.push(f); for (const k of f.keys) (at.get(k) ?? at.set(k, []).get(k)).push(f);
    }
  }
  for (const prim of prims) {
    const pos = [], nor = [], idx = [], seen = new Map();
    for (const f of faces) if (f.prim === prim) for (let j = 0; j < 3; j++) {
      const n = [0, 0, 0];
      for (const o of at.get(f.keys[j])) {
        const dot = (f.n[0] * o.n[0] + f.n[1] * o.n[1] + f.n[2] * o.n[2]) / (f.area * o.area);
        // Panels stored inside out still count towards the same surface.
        if (Math.abs(dot) > cos) for (let d = 0; d < 3; d++) n[d] += o.n[d] * Math.sign(dot);
      }
      const l = Math.hypot(...n) || 1; const q = n.map((x) => x / l); const key = `${f.keys[j]}|${q.map((x) => Math.round(x * 100)).join()}`;
      let i = seen.get(key); if (i === undefined) { i = pos.length / 3; seen.set(key, i); pos.push(...f.p[j]); nor.push(...q); } idx.push(i);
    }
    for (const s of prim.listSemantics()) if (s !== 'POSITION') prim.setAttribute(s, null);
    const buf = doc.getRoot().listBuffers()[0]; const old = prim.getAttribute('POSITION');
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    let P = acc('VEC3', new Float32Array(pos)); if (old.getNormalized() || !(old.getArray() instanceof Float32Array)) {
      const A = old.getArray().constructor; P = doc.createAccessor().setType('VEC3').setArray(new A(pos.length)).setNormalized(old.getNormalized()).setBuffer(buf);
      for (let i = 0; i < pos.length / 3; i++) P.setElement(i, pos.slice(i * 3, i * 3 + 3));
    }
    const N = acc('VEC3', new Int8Array(nor.map((x) => Math.round(x * 127)))).setNormalized(true);
    prim.setAttribute('POSITION', P).setAttribute('NORMAL', N).setIndices(acc('SCALAR', pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx))); done += idx.length / 3;
  }
}
const { prune } = await import('@gltf-transform/functions'); await doc.transform(prune());
await io.write(file, doc);
console.log(file, 'faces', done);
