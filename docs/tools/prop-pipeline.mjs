// Prop GLB pipeline for public/models: node prop-pipeline.mjs <original.glb> <out.glb> [max px of normal/roughness maps]
// WebP textures + meshopt. Needs @gltf-transform/core, /extensions, /functions, meshoptimizer and sharp.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [, , inp, outp, surf = 1024] = process.argv.map((v, i) => (i === 4 ? Number(v) : v));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
// Quantization re-centres a mesh by moving its node, which would lose authored pivots (clapper, hinges):
// give every mesh its own child node, so the named node keeps its origin.
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || node.getSkin()) continue;
  node.setMesh(null).addChild(doc.createNode(`${node.getName()}_mesh`).setMesh(mesh));
}
await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, slots: /baseColor|emissive/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, resize: [surf, surf], slots: /^(?!baseColor|emissive)/ }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(outp, doc);
