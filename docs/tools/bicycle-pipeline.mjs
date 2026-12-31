// Bicycle: node bicycle-pipeline.mjs <bicycle.glb> <bicycle_lod1.glb> <joined.glb>, then prop-pipeline.mjs on the result.
// Puts the full and the far model ("lo_" node names) into one file that shares the textures, and keeps every
// face inside its own strip of the atlas (16 strips): faces lying on a border picked up the next strip's colour.
import { NodeIO } from '@gltf-transform/core';
import { mergeDocuments, unpartition, dedup, prune } from '@gltf-transform/functions';

const [, , hiPath, loPath, out] = process.argv;
const STRIPS = 16;
const INSET = 0.16;
const io = new NodeIO();
const doc = await io.read(hiPath);
const far = await io.read(loPath);
for (const n of far.getRoot().listNodes()) n.setName(`lo_${n.getName()}`);
mergeDocuments(doc, far);
const [scene, ...rest] = doc.getRoot().listScenes();
for (const s of rest) {
  for (const n of s.listChildren()) scene.addChild(n);
  s.dispose();
}
for (const mesh of doc.getRoot().listMeshes()) {
  for (const p of mesh.listPrimitives()) {
    if (p.getMaterial().getName() === 'paint') continue;
    const uv = p.getAttribute('TEXCOORD_0');
    const ix = p.getIndices();
    const t = [0, 0];
    const seen = new Map();
    const tris = [];
    for (let i = 0; i < ix.getCount(); i += 3) {
      const v = [0, 1, 2].map((k) => ix.getScalar(i + k));
      const y = v.map((j) => uv.getElement(j, t)[1] * STRIPS);
      tris.push([v, Math.floor((Math.min(...y) + Math.max(...y)) / 2 + 1e-3)]);
    }
    for (const [v, s] of tris) for (const j of v) {
      if (seen.has(j) && seen.get(j) !== s) console.warn('vertex in two strips', mesh.getName(), seen.get(j), s);
      if (seen.has(j)) continue;
      seen.set(j, s);
      uv.getElement(j, t);
      const f = Math.min(1, Math.max(0, t[1] * STRIPS - s));
      // Plain strips (reflectors, black plastic) sit on tiny parts: a small patch keeps them off the blurred mip levels.
      const plain = s >= 4 && s <= 7;
      uv.setElement(j, plain ? [0.5 + (t[0] % 1) * 0.03, (s + 0.4 + f * 0.2) / STRIPS] : [t[0], (s + INSET + f * (1 - 2 * INSET)) / STRIPS]);
    }
  }
}
await doc.transform(dedup(), prune(), unpartition());
await io.write(out, doc);
