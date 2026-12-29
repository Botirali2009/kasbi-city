// Rocketbox people: node docs/tools/people-pipeline.mjs <original npc dir> <out dir>
// Originals with plain JPEG/PNG textures are in git history (commit 0541b92, public/models/npc).
// <name>.glb is the near copy (1024 KTX2 textures), <name>.lo.glb the far and phone copy (512 textures, ~40% of the triangles).
// Same skeleton in both, so the game can swap the skin on one animated body.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { joinPrimitives, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { toKtx2 } from './ktx2.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [, , src, dst, ...only] = process.argv;
for (const f of (only.length ? only : fs.readdirSync(src)).filter((f) => f.endsWith('.glb') && !f.includes('.lo.') && f !== 'npc-anims.glb')) {
  for (const lo of [false, true]) {
    const doc = await io.read(path.join(src, f));
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    for (const t of doc.getRoot().listTextures()) {
      const [w] = t.getSize(); const name = doc.getRoot().listMaterials().find((m) => m.getBaseColorTexture() === t)?.getName() ?? '';
      const size = lo ? Math.min(w, name.endsWith('opacity') ? 256 : 512) : w;
      const srgb = !doc.getRoot().listMaterials().some((m) => m.getNormalTexture() === t || m.getMetallicRoughnessTexture() === t);
      t.setImage(await toKtx2(t.getImage(), { size, srgb, quality: lo ? 200 : 255 })).setMimeType('image/ktx2').setURI('');
    }
    // One draw call per material. Vertex colours are dropped only when they are plain white.
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) {
        const c = p.getAttribute('COLOR_0');
        if (c && c.getArray().every((v) => v >= (c.getArray() instanceof Uint8Array ? 255 : c.getArray() instanceof Uint16Array ? 65535 : 1))) p.setAttribute('COLOR_0', null);
        else if (c) console.log('  keeps vertex colours', f, p.getMaterial().getName());
      }
      const groups = Map.groupBy(mesh.listPrimitives(), (p) => p.getMaterial());
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        const one = joinPrimitives(list); list.forEach((p) => mesh.removePrimitive(p)); mesh.addPrimitive(one);
      }
    }
    await doc.transform(weld(), ...(lo ? [simplify({ simplifier: MeshoptSimplifier, ratio: 0.4, error: 0.004 })] : []), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const out = path.join(dst, lo ? f.replace('.glb', '.lo.glb') : f); await io.write(out, doc);
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
    console.log(path.basename(out), 'prims', prims.length, 'tris', Math.round(prims.reduce((s, p) => s + p.getIndices().getCount() / 3, 0)), 'KB', Math.round(fs.statSync(out).size / 1024));
  }
}
