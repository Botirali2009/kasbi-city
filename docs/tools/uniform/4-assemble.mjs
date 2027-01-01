// Graduates' dress, step 4: node 4-assemble.mjs <dir with the pupils' .glb> <work dir> <out dir>
// Puts the sewn clothes in place of the painted ones: student_f1 with a plain round neck, student_f2 with frilled shoulders; .lo.glb is the far and phone copy.
import { statSync, readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsSpecular, KHRTextureBasisu } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, meshopt, joinPrimitives, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { toKtx2 } from '../ktx2.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , src, dir, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await Promise.all([['student_f1', 'plain', '08'], ['student_f2', 'frill', '05']].flatMap(([name, kind, face]) => [false, true].map(async (lo) => {
  const file = `${name}${lo ? '.lo' : ''}.glb`, doc = await io.read(`${src}/${file}`), root = doc.getRoot(), buf = root.listBuffers()[0];
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dequantize());
  const g = JSON.parse(readFileSync(`${dir}/${kind}${lo ? '.lo' : ''}.json`)), skin = root.listSkins()[0], joint = skin.listJoints()[0];
  const bind = new THREE.Matrix4().fromArray(joint.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, []))).invert();
  const turn = new THREE.Matrix3().setFromMatrix4(bind);
  const mesh = root.listMeshes()[0], mat = mesh.listPrimitives().find((p) => /body$/.test(p.getMaterial().getName())).getMaterial();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const piece = (idx) => doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(g.pos.flatMap((p) => new THREE.Vector3(...p).applyMatrix4(bind).toArray()))))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(g.nor.flatMap((p) => new THREE.Vector3(...p).applyMatrix3(turn).normalize().toArray()))))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(g.uv.flat())))
    .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(g.joints.flat()))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(g.weights.flat())));
  // head and hair of a grown girl on the same bones, in place of the child's
  const made = JSON.parse(readFileSync(`${dir}/head_${face}.json`));
  const build = (q, m) => doc.createPrimitive().setMaterial(m).setIndices(acc('SCALAR', new Uint32Array(q.idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(q.pos.flatMap((p) => new THREE.Vector3(...p).applyMatrix4(bind).toArray()))))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(q.nor.flatMap((p) => new THREE.Vector3(...p).applyMatrix3(turn).normalize().toArray()))))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(q.uv.flat())))
    .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(q.joints.flat()))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(q.weights.flat())));
  const soft = doc.createExtension(KHRMaterialsSpecular).createSpecular().setSpecularFactor(0.35); // same dull shine on scalp and locks
  const face_ = doc.createMaterial('cf001_head').setRoughnessFactor(0.62).setMetallicFactor(0).setExtension('KHR_materials_specular', soft), hair = doc.createMaterial('hair').setRoughnessFactor(0.72).setMetallicFactor(0).setDoubleSided(true).setExtension('KHR_materials_specular', soft).setAlphaMode('MASK').setAlphaCutoff(0.35);
  mesh.listPrimitives().forEach((p) => mesh.removePrimitive(p));
  // hair, skirt and the blouse over the waistband would be torn: those stay as they were made
  const kept = (_, i) => g.keep.some(([from, to]) => i >= from && i < to);
  const skirt = piece(g.idx.filter(kept)), rest = piece(g.idx.filter((v, i) => !kept(v, i)));
  weldPrimitive(rest, {}); compactPrimitive(skirt);
  simplifyPrimitive(rest, { simplifier: MeshoptSimplifier, ratio: lo ? 0.3 : 0.7, error: lo ? 0.005 : 0.0009 });
  mesh.addPrimitive(joinPrimitives([rest, skirt]));
  // the face keeps every triangle in the light copy too: fewer of them twist the mouth and the nose
  const face3 = (k) => { const c = [0, 1, 2].map((a) => (made.head.pos[made.head.idx[k]][a] + made.head.pos[made.head.idx[k + 1]][a] + made.head.pos[made.head.idx[k + 2]][a]) / 3); return c[2] > 0.0 && c[1] > 1.205 && c[1] < 1.365; };
  const half = (front) => build({ ...made.head, idx: made.head.idx.filter((_, i) => face3(i - i % 3) === front) }, face_);
  let skull = build(made.head, face_);
  weldPrimitive(skull, {});
  if (lo) {
    const back = half(false);
    weldPrimitive(back, {}); compactPrimitive(back);
    simplifyPrimitive(back, { simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.004, lockBorder: true });
    const front = half(true);
    compactPrimitive(front);
    skull = joinPrimitives([front, back]);
  }
  mesh.addPrimitive(skull).addPrimitive(joinPrimitives([build(made.opacity, hair), build(lo ? made.locks_lo : made.locks, hair)]));
  const tex = async (f, srgb, size) => doc.createTexture(f).setMimeType('image/ktx2').setImage(await toKtx2(readFileSync(`${dir}/${f}.png`), { size, srgb, quality: lo ? 200 : 255 }));
  face_.setBaseColorTexture(await tex(`head_${face}_map`, true, lo ? 512 : 1024)).setNormalTexture(await tex(`head_${face}_nor`, false, lo ? 256 : 1024));
  hair.setBaseColorTexture(await tex(`head_${face}_hair`, true, lo ? 512 : 1024));
  if (!lo) hair.setNormalTexture(await tex(`head_${face}_hairnor`, false, 512));
  mat.setAlphaMode('MASK').setAlphaCutoff(0.5).setBaseColorTexture(await tex('uniform_base', true, lo ? 512 : 1024)).setNormalTexture(await tex('uniform_normal', false, lo ? 512 : 1024)).setNormalScale(1)
    .setMetallicRoughnessTexture(await tex('uniform_orm', false, lo ? 256 : 512)).setRoughnessFactor(1).setMetallicFactor(1).setDoubleSided(true);
  await doc.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${dst}/${file}`, doc);
  console.log(file, 'triangles', root.listMeshes()[0].listPrimitives().map((p) => p.getIndices().getCount() / 3).join('+'), 'KB', Math.round(statSync(`${dst}/${file}`).size / 1024));
})));
