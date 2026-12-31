// Ergash aka's uniform, step 3: node 3-assemble.mjs <guard.glb with the original clothes> <work dir> <out.glb>
// Puts the new pictures on the body and adds the uniform pieces to the same skinned mesh.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [, , inp, dir, outp] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp), root = doc.getRoot(), buf = root.listBuffers()[0];
const jpg = async (f, q) => sharp(`${dir}/${f}.png`).jpeg({ quality: q, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
const tex = async (f, q) => doc.createTexture(f).setMimeType('image/jpeg').setImage(await jpg(f, q));
const mesh = root.listMeshes().find((m) => m.listPrimitives().some((p) => p.getMaterial().getName() === 'm009_body'));
const body = mesh.listPrimitives().find((p) => p.getMaterial().getName() === 'm009_body').getMaterial();
body.getBaseColorTexture().setImage(await jpg('body_base', 88)).setMimeType('image/jpeg');
body.setMetallicRoughnessTexture(await tex('body_orm', 85)).setRoughnessFactor(1).setMetallicFactor(1);
const move = body.getBaseColorTextureInfo().getExtension('KHR_texture_transform');
if (move) body.getMetallicRoughnessTextureInfo().setExtension('KHR_texture_transform', move);
const kit = JSON.parse(readFileSync(`${dir}/kit.json`));
const mat = doc.createMaterial('m009_uniform').setBaseColorTexture(await tex('kit_base', 90)).setMetallicRoughnessTexture(await tex('kit_orm', 88)).setNormalTexture(await tex('kit_normal', 90)).setRoughnessFactor(1).setMetallicFactor(1);
const acc = (type, arr, norm = false) => doc.createAccessor().setType(type).setArray(arr).setNormalized(norm).setBuffer(buf);
const like = mesh.listPrimitives()[0];
console.log('grid', like.getAttribute('POSITION').getArray().constructor.name, like.getAttribute('POSITION').getNormalized(), like.getAttribute('NORMAL').getArray().constructor.name);
const PosArray = like.getAttribute('POSITION').getArray().constructor;
mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(kit.idx)))
  .setAttribute('POSITION', acc('VEC3', new PosArray(kit.pos), like.getAttribute('POSITION').getNormalized())).setAttribute('NORMAL', acc('VEC3', new Int8Array(kit.nor), true)).setAttribute('TEXCOORD_0', acc('VEC2', new Uint16Array(kit.uv), true))
  .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(kit.joints))).setAttribute('WEIGHTS_0', acc('VEC4', new Uint8Array(kit.weights), true)));
await io.write(outp, doc);
