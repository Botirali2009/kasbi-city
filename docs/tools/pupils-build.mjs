// School pupils: node docs/tools/pupils-build.mjs <dir with Male.glb, Female.glb> <dir with pupils-uniform.py output> <dir with *_normal.tga as png> <out dir>
// Male.glb and Female.glb are Rocketbox Male_Child_01 and Female_Child_01 through FBX2glTF 0.9.7.
// Brings them to the skeleton the game's clips use (Bip01_*, centimetres); run people-pipeline.mjs on the result.
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import sharp from 'sharp';
const [, , src, tex, normals, dst] = process.argv;
const io = new NodeIO();
for (const [name, base, code] of [['student_m1', 'Male', 'cm001'], ['student_m2', 'Male', 'cm001'], ['student_f1', 'Female', 'cf001'], ['student_f2', 'Female', 'cf001']]) {
  const doc = await io.read(path.join(src, `${base}.glb`));
  const root = doc.getRoot();
  root.listAnimations().forEach((a) => a.dispose());
  for (const n of root.listNodes()) {
    n.setName(n.getName().replace('Bip02', 'Bip01').replace(/ /g, '_'));
    n.setTranslation(n.getTranslation().map((v) => v * 100));
    if (n.getName() === 'RootNode') n.setScale([0.01, 0.01, 0.01]);
  }
  for (const skin of root.listSkins()) {
    const ibm = skin.getInverseBindMatrices(); const a = ibm.getArray();
    for (let i = 0; i < a.length; i += 16) for (const k of [12, 13, 14]) a[i + k] *= 100;
    ibm.setArray(a);
  }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'); pos.setArray(pos.getArray().map((v) => v * 100));
    p.setAttribute('COLOR_0', null);
  }
  for (const m of root.listMaterials()) {
    const part = m.getName().endsWith('head') ? 'head' : 'body';
    const t = async (file, q) => doc.createTexture(m.getName()).setMimeType('image/png').setImage(await sharp(file).resize(q, q).png().toBuffer());
    m.setBaseColorTexture(await t(path.join(tex, `${name}_${part}.png`), 1024));
    m.setNormalTexture(await t(path.join(normals, `${code}_${part}_normal.png`), 1024)).setNormalScale(0.8);
    m.setRoughnessFactor(0.78).setMetallicFactor(0).setMetallicRoughnessTexture(null);
  }
  await doc.transform(prune({ keepLeaves: true }));
  await io.write(path.join(dst, `${name}.glb`), doc);
}
