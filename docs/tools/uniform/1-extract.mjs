// Schoolgirls' uniform, step 1: node 1-extract.mjs <original student_f1.glb> <work dir>
// Bones, rest pose and the painted body to cut the clothes from. Steps 3 and 4 also want the avatar's own pictures there as student_f{1,2}_cf001_{body,head}_{map,normalMap}.png
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const R = (await io.read(process.argv[2])).getRoot(), sk = R.listSkins()[0], J = sk.listJoints();
const W = J.map((j) => new THREE.Matrix4().fromArray(j.getWorldMatrix())), B = W.map((m, i) => m.clone().multiply(new THREE.Matrix4().fromArray(sk.getInverseBindMatrices().getElement(i, []))));
const node = R.listNodes().find((n) => n.getMesh()); console.log('node', node.getName(), node.getWorldMatrix().map((x) => +x.toFixed(4)).join());
const out = { names: J.map((j) => j.getName()), joints: Object.fromEntries(J.map((j, i) => [j.getName(), new THREE.Vector3().setFromMatrixPosition(W[i]).toArray()])), bind0: B[0].toArray(), prims: {} };
for (const m of R.listMeshes()) for (const p of m.listPrimitives()) { const g = (s) => p.getAttribute(s), n = g('POSITION').getCount(), o = { idx: [...p.getIndices().getArray()], pos: [], uv: [], j: [], w: [] }, tf = p.getMaterial().getBaseColorTextureInfo().getExtension('KHR_texture_transform');
  console.log(p.getMaterial().getName(), tf?.getScale(), tf?.getOffset(), 'dev', Math.max(...B.flatMap((b) => b.elements.map((x, i) => Math.abs(x - B[0].elements[i])))));
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3(...g('POSITION').getElement(i, [])), q = new THREE.Vector3(), a = g('JOINTS_0').getElement(i, []), w = g('WEIGHTS_0').getElement(i, []); a.forEach((j, k) => w[k] && q.addScaledVector(v.clone().applyMatrix4(B[j]), w[k])); o.pos.push(q.toArray()); const u = g('TEXCOORD_0').getElement(i, []); o.uv.push(tf ? [u[0] * tf.getScale()[0] + tf.getOffset()[0], u[1] * tf.getScale()[1] + tf.getOffset()[1]] : u); o.j.push(a); o.w.push(w); }
  out.prims[p.getMaterial().getName()] = o; }
writeFileSync(`${process.argv[3]}/geo.json`, JSON.stringify(out));
