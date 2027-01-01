// The graduate girls made in Astra: one raw GLB in, the near copy and the light copy (.lo) out, same skeleton and clips.
// Meant for the files Astra exports (Mixamo bones, Y up, metres). Needs sharp and basisu (see ktx2.mjs).
// node docs/tools/graduate-pipeline.mjs <raw.glb> <out dir> <name> [wires]   ("wires": drop the thin loose strands in front of the ears and the spiky lash cards)
// ONLY=near or ONLY=lo makes one of the two.
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, joinPrimitives, meshopt, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { toKtx2 } from './ktx2.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [src, out, name, wires] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** Triangles of the primitive in connected pieces, by position. */
function pieces(prim) {
  const P = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), at = new Map(), up = [];
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const id = Array.from({ length: P.getCount() }, (_, i) => { const k = P.getElement(i, []).map((v) => Math.round(v * 2e4)).join(); if (!at.has(k)) { at.set(k, up.length); up.push(up.length); } return at.get(k); });
  for (let t = 0; t < I.length; t += 3) { const r = find(id[I[t]]); up[find(id[I[t + 1]])] = r; up[find(id[I[t + 2]])] = r; }
  const g = new Map();
  for (let t = 0; t < I.length; t += 3) { const r = find(id[I[t]]); if (!g.has(r)) g.set(r, []); g.get(r).push(I[t], I[t + 1], I[t + 2]); }
  return [...g.values()].map((idx) => {
    const lo = [9, 9, 9], hi = [-9, -9, -9], mid = [0, 0, 0];
    for (const i of idx) P.getElement(i, []).forEach((v, a) => { lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); mid[a] += v / idx.length; });
    return { idx, lo, hi, mid };
  });
}

for (const lo of [false, true]) {
  if (process.env.ONLY && (process.env.ONLY === 'lo') !== lo) continue;
  const doc = await io.read(src), root = doc.getRoot();
  await doc.transform(dequantize());
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  const buf = root.listBuffers()[0], mesh = root.listMeshes()[0];
  const withIndices = (p, idx) => { const q = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buf)); compactPrimitive(q); return q; };
  for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial(), k = m.getName();
    p.setAttribute('TANGENT', null);
    if (m.getAlphaMode() === 'BLEND') m.setAlphaMode('OPAQUE').setBaseColorFactor([...m.getBaseColorFactor().slice(0, 3), 1]);
    let prim = p;
    if (k === 'hair' && wires) {
      const all = pieces(p), loose = (c) => c.idx.length <= 24 && c.hi[1] - c.lo[1] < 0.015 || c.mid[2] > 0.055 && c.hi[1] - c.lo[1] > 0.06 && c.hi[1] < 1.6 && c.lo[1] > 1.15;
      if (process.env.LIST) all.forEach((c) => console.log(c.idx.length / 3, ...[c.lo, c.hi, c.mid].map((v) => v.map((x) => x.toFixed(3)).join())));
      prim = withIndices(p, all.filter((c) => !loose(c)).flatMap((c) => c.idx));
      if (!lo) console.log('loose strands left out:', all.filter(loose).length);
    }
    if (lo) {
      const go = (q, ratio, error, lockBorder = false) => { weldPrimitive(q, {}); simplifyPrimitive(q, { simplifier: MeshoptSimplifier, ratio, error, lockBorder }); return q; };
      if (k === 'skin') {
        // the front of the face keeps every triangle: fewer of them twist the mouth and the nose
        const P = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), face = [], rest = [];
        for (let t = 0; t < I.length; t += 3) { const [y, z] = [1, 2].map((a) => (P.getElement(I[t], [])[a] + P.getElement(I[t + 1], [])[a] + P.getElement(I[t + 2], [])[a]) / 3); (y > 1.38 && y < 1.56 && z > 0.035 ? face : rest).push(I[t], I[t + 1], I[t + 2]); }
        prim = joinPrimitives([withIndices(prim, face), go(withIndices(prim, rest), 0.3, 0.004, true)]);
      } else if (k === 'hair') prim = go(prim, 0.5, 0.01);
      else if (k !== 'eyes' && k !== 'brow fibres') prim = go(prim, k === 'sash' ? 0.5 : 0.55, 0.002);
      m.setNormalTexture(k === 'skin' || k === 'sash' ? m.getNormalTexture() : null);
      if (k !== 'sash') m.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor({ skin: 0.6, eyes: 0.25, hair: 0.7, shoes: 0.35 }[k] ?? 0.85);
    }
    if (prim !== p) mesh.swap(p, prim);
  }
  await doc.transform(prune({ keepLeaves: true }));
  const srgb = new Set(root.listMaterials().map((m) => m.getBaseColorTexture()));
  for (const t of root.listTextures()) {
    const was = t.getSize()[0], face = /skin/i.test(t.getName()), size = Math.min(was, lo ? (face || srgb.has(t) ? 512 : 256) : face && srgb.has(t) ? 2048 : 1024);
    t.setImage(await toKtx2(Buffer.from(t.getImage()), { size, srgb: srgb.has(t), quality: lo ? 200 : 255 })).setMimeType('image/ktx2').setURI('');
  }
  // the clips live in the light copy, which is always there
  if (!lo) root.listAnimations().forEach((a) => a.dispose());
  await doc.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const f = `${out}/${name}${lo ? '.lo' : ''}.glb`;
  await io.write(f, doc);
  console.log(f.split('/').pop(), 'triangles', mesh.listPrimitives().map((p) => `${p.getMaterial().getName()} ${p.getIndices().getCount() / 3}`).join(', '), 'KB', Math.round(statSync(f).size / 1024));
}
