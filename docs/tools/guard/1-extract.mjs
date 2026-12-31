// Ergash aka's uniform, step 1: node 1-extract.mjs <guard.glb with the original clothes> <work dir>
// The original: git show 48b48ed:public/models/story/guard.glb > guard_orig.glb
// Geometry to geo.json, body picture to body.jpeg.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { writeFileSync } from 'node:fs';
await MeshoptDecoder.ready;
const [, , inp, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const root = (await io.read(inp)).getRoot(), geo = { joints: root.listSkins()[0].listJoints().map((j) => j.getName()), prims: {} };
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const o = { idx: [...p.getIndices().getArray()] };
  for (const s of p.listSemantics()) { const a = p.getAttribute(s); o[s] = Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])); }
  geo.prims[p.getMaterial().getName()] = o;
  if (p.getMaterial().getName() === 'm009_body') writeFileSync(`${out}/body.jpeg`, p.getMaterial().getBaseColorTexture().getImage());
}
writeFileSync(`${out}/geo.json`, JSON.stringify(geo));
