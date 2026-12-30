// Gives a car's rear lamps a red lens that lights up as a whole: what covers them (dark or clear glass, bare reflectors)
// moves to the tail-light material. node docs/tools/car-lamps.mjs public/models/<car>.glb, once per file, then
// car-lod-pipeline.mjs. Needs @gltf-transform/core, /extensions, /functions and meshoptimizer.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const file = process.argv[2]; const B = 'Chevrolet_Beat_2010_';
// near: which end of the long axis is the back. from: what covers the lamps. low: the bumper reflector missing on one side.
const JOBS = {
  sedan_cobalt: { near: 'max', from: ['escape.008', 'bump_front_ok.014'], to: 'left_rear_light', h: [0.45, 0.68], side: 0.3, deep: 0.1 },
  sedan_compact: { near: 'max', from: ['glass', 'material_0'], to: 'right_rear_light', h: [0.47, 0.62], side: 0.15, deep: 0.16 },
  sedan_premier19: { near: 'min', from: ['glass', 'glass_norm'], to: 'red_metal', h: [0.52, 0.65], side: 0.13, deep: 0.12 },
  hatch_compact: { near: 'min', from: [`${B}clearglass`, `${B}orangeglass`], to: `${B}redglass`, h: [0.44, 0.72], side: 0.2, deep: 0.16, low: 0.32 },
};
const JOB = JOBS[file.split('/').pop().replace('.glb', '')];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file); const root = doc.getRoot(); const { min, max } = getBounds(root.listScenes()[0]);
const L = max[0] - min[0] > max[2] - min[2] ? 0 : 2, W = 2 - L; const red = root.listMaterials().find((m) => m.getName() === JOB.to); let moved = 0; const copy = [];
for (const node of root.listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
  const name = prim.getMaterial()?.getName(); const twin = JOB.low && name === JOB.to;
  if (!twin && !JOB.from.includes(name)) continue;
  const P = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), M = node.getWorldMatrix(), stay = [], go = [];
  for (let i = 0; i < I.length; i += 3) {
    const c = [0, 0, 0], tri = []; for (let j = 0; j < 3; j++) { const v = P.getElement(I[i + j], []); const q = [0, 1, 2].map((d) => M[d] * v[0] + M[4 + d] * v[1] + M[8 + d] * v[2] + M[12 + d]); tri.push(q); for (let d = 0; d < 3; d++) c[d] += (M[d] * v[0] + M[4 + d] * v[1] + M[8 + d] * v[2] + M[12 + d]) / 3; }
    const [l0, h, w] = [L, 1, W].map((d) => (c[d] - min[d]) / (max[d] - min[d])); const l = JOB.near === 'max' ? 1 - l0 : l0;
    if (twin) {
      const back = (max[L] - min[L]) * (JOB.near === 'max' ? 0.002 : -0.002);
      if (l < 0.16 && h < JOB.low && Math.abs(w - 0.5) > 0.05) copy.push(...tri.reverse().flatMap((q) => q.map((x, d) => (d === W ? min[W] + max[W] - x : d === L ? x + back : x))));
      continue;
    }
    (l < JOB.deep && h > JOB.h[0] && h < JOB.h[1] && Math.abs(w - 0.5) > JOB.side ? go : stay).push(I[i], I[i + 1], I[i + 2]);
  }
  if (twin || !go.length) continue;
  moved += go.length / 3; const buf = root.listBuffers()[0]; const idx = (a) => doc.createAccessor().setType('SCALAR').setArray(new I.constructor(a)).setBuffer(buf);
  node.getMesh().addPrimitive(prim.clone().setMaterial(red).setIndices(idx(go))); prim.setIndices(idx(stay));
}
if (copy.length) {
  const buf = root.listBuffers()[0], nor = [];
  for (let i = 0; i < copy.length; i += 9) {
    const u = [0, 1, 2].map((d) => copy[i + 3 + d] - copy[i + d]), v = [0, 1, 2].map((d) => copy[i + 6 + d] - copy[i + d]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = Math.hypot(...n) || 1; for (let j = 0; j < 3; j++) nor.push(...n.map((x) => x / k));
  }
  const vec = (a) => doc.createAccessor().setType('VEC3').setArray(new Float32Array(a)).setBuffer(buf);
  const prim = doc.createPrimitive().setMaterial(red).setAttribute('POSITION', vec(copy)).setAttribute('NORMAL', vec(nor)).setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from({ length: copy.length / 3 }, (_, i) => i)).setBuffer(buf));
  root.listScenes()[0].addChild(doc.createNode('lamp_copy').setMesh(doc.createMesh('lamp_copy').addPrimitive(prim))); moved += copy.length / 9;
}
await doc.transform(prune()); await io.write(file, doc); console.log('moved', moved);
