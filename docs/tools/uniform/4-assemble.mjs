// Graduates' dress, step 4: node 4-assemble.mjs <dir with the pupils' .glb> <work dir> <out dir>
// Puts the sewn clothes in place of the painted ones: student_f1 with a plain round neck, student_f2 with frilled shoulders; .lo.glb is the far and phone copy.
import { statSync, readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, meshopt, joinPrimitives, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { toKtx2 } from '../ktx2.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , src, dir, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await Promise.all([['student_f1', 'plain'], ['student_f2', 'frill']].flatMap(([name, kind]) => [false, true].map(async (lo) => {
  const file = `${name}${lo ? '.lo' : ''}.glb`, doc = await io.read(`${src}/${file}`), root = doc.getRoot(), buf = root.listBuffers()[0];
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dequantize());
  const g = JSON.parse(readFileSync(`${dir}/${kind}${lo ? '.lo' : ''}.json`)), skin = root.listSkins()[0], joint = skin.listJoints()[0];
  const bind = new THREE.Matrix4().fromArray(joint.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, []))).invert();
  const turn = new THREE.Matrix3().setFromMatrix4(bind);
  const mesh = root.listMeshes()[0], old = mesh.listPrimitives().find((p) => /body$/.test(p.getMaterial().getName())), mat = old.getMaterial();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const piece = (idx) => doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(g.pos.flatMap((p) => new THREE.Vector3(...p).applyMatrix4(bind).toArray()))))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(g.nor.flatMap((p) => new THREE.Vector3(...p).applyMatrix3(turn).normalize().toArray()))))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(g.uv.flat())))
    .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(g.joints.flat()))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(g.weights.flat())));
  // the neck picks up a scrap of hair from the edge of its picture: point those corners at the skin beside them
  const head = mesh.listPrimitives().find((p) => /head$/.test(p.getMaterial().getName())), uv = head.getAttribute('TEXCOORD_0'), hp = head.getAttribute('POSITION');
  const { data, info } = await sharp(`${dir}/${name}_${head.getMaterial().getName()}_map.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const back = bind.clone().invert(), at = Array.from({ length: hp.getCount() }, (_, i) => new THREE.Vector3(...hp.getElement(i, [])).applyMatrix4(back));
  const light = at.map((_, i) => { const [u, v] = uv.getElement(i, []), o = (Math.min(info.height - 1, Math.floor(v * info.height)) * info.width + Math.min(info.width - 1, Math.floor(u * info.width))) * 3; return data[o] + data[o + 1] + data[o + 2]; });
  const neck = at.map((p, i) => i).filter((i) => at[i].y < 1.235 && at[i].z > -0.075 && Math.abs(at[i].x) < 0.07);
  for (const i of neck) if (light[i] < 120) { const [u, v] = uv.getElement(i, []); uv.setElement(i, [1 - u, v]); } // the other side is clean
  // the pony-tail and its band give way to the long hair
  const tail = (i) => { const [u, v] = uv.getElement(i, []); return u > 0.52 && v > 0.6 && at[i].z < -0.10; }, hi = [...head.getIndices().getArray()], left = [];
  for (let i = 0; i < hi.length; i += 3) if (![0, 1, 2].every((k) => tail(hi[i + k]))) left.push(hi[i], hi[i + 1], hi[i + 2]);
  head.setIndices(acc('SCALAR', new Uint32Array(left))); compactPrimitive(head);
  mesh.removePrimitive(old);
  // hair, skirt and the blouse over the waistband would be torn: those stay as they were made
  const kept = (_, i) => g.keep.some(([from, to]) => i >= from && i < to);
  const skirt = piece(g.idx.filter(kept)), rest = piece(g.idx.filter((v, i) => !kept(v, i)));
  weldPrimitive(rest, {}); compactPrimitive(skirt);
  simplifyPrimitive(rest, { simplifier: MeshoptSimplifier, ratio: lo ? 0.3 : 0.7, error: lo ? 0.005 : 0.0009 });
  mesh.addPrimitive(joinPrimitives([rest, skirt]));
  const tex = async (f, srgb, size) => doc.createTexture(f).setMimeType('image/ktx2').setImage(await toKtx2(readFileSync(`${dir}/${f}.png`), { size, srgb, quality: lo ? 200 : 255 }));
  mat.setBaseColorTexture(await tex('uniform_base', true, lo ? 512 : 1024)).setNormalTexture(await tex('uniform_normal', false, lo ? 512 : 1024)).setNormalScale(1)
    .setMetallicRoughnessTexture(await tex('uniform_orm', false, lo ? 256 : 512)).setRoughnessFactor(1).setMetallicFactor(1).setDoubleSided(true);
  await doc.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${dst}/${file}`, doc);
  console.log(file, 'triangles', root.listMeshes()[0].listPrimitives().map((p) => p.getIndices().getCount() / 3).join('+'), 'KB', Math.round(statSync(`${dst}/${file}`).size / 1024));
})));
