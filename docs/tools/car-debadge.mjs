// Removes maker and model lettering from the car GLBs in public/models: node car-debadge.mjs <in.glb> <out.glb> <modelId> [texIndex=file.webp ...]
// Runs on the packed files (after car-pipeline.mjs). Needs @gltf-transform/core, /extensions and meshoptimizer.
import { readFileSync } from 'node:fs';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [, , inp, outp, model, ...textures] = process.argv;
// nose direction, and boxes [side min, side max, height min, height max, length min, length max] in car lengths;
// without the last two a box is on the tail. hubs: also drop the emblem in the middle of each wheel;
// cut: drop single triangles inside this box (an emblem welded to the grille); caps: cover the emblem cut into the rims with a plain centre cap
const CFG = {
  spark: { nose: [0, 0, 1], boxes: [[-0.124, -0.075, 0.25, 0.257], [0.089, 0.114, 0.25, 0.257]], hubs: true },
  cobalt: { nose: [0, 0, -1], boxes: [[0.07, 0.117, 0.188, 0.196], [-0.071, -0.057, 0.196, 0.201, 0.145, 0.15]], hubs: true, caps: 'escape.008' },
  onix: { nose: [0, 0, -1], boxes: [[-0.098, -0.071, 0.153, 0.161], [0.07, 0.11, 0.153, 0.161], [-0.092, -0.073, 0.196, 0.204, 0.116, 0.12]], cut: [-0.0225, 0.0225, 0.1365, 0.1535, 0.465, 0.51] },
  malibu13: { nose: [1, 0, 0], boxes: [[0.055, 0.092, 0.156, 0.162], [-0.1, -0.082, 0.179, 0.186, 0.114, 0.121]], hubs: true },
  malibu19: { nose: [0, 0, 1], boxes: [[-0.114, -0.061, 0.1935, 0.2005], [0.08, 0.117, 0.1945, 0.2005], [-0.084, -0.072, 0.182, 0.188, 0.121, 0.125], [-0.19, -0.18, 0.126, 0.133, 0.1, 0.18], [0.18, 0.19, 0.126, 0.133, 0.1, 0.18]], hubs: true },
}[model];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const scene = doc.getRoot().listScenes()[0];
const b = getBounds(scene);
const c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
const L = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
const n = CFG.nose;
let removed = 0;
const boxes = CFG.boxes.map((q) => (q.length === 6 ? q : [...q, -1, -0.4]));
if (CFG.hubs) {
  scene.traverse((node) => {
    if (!node.getName().startsWith('kc_wheel_')) return;
    const w = node.getWorldTranslation();
    const x = w[0] - c[0], z = w[2] - c[2];
    const h = (w[1] - b.min[1]) / L, l = (x * n[0] + z * n[2]) / L;
    const side = (z * n[0] - x * n[2]) / L;
    // only the outer face, not the axle behind it
    boxes.push([side > 0 ? side + 0.008 : -1, side > 0 ? 1 : side - 0.008, h - 0.0045, h + 0.0045, l - 0.0085, l + 0.0085]);
  });
}
scene.traverse((node) => {
  const mesh = node.getMesh();
  if (!mesh) return;
  const M = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    const I = p.getIndices().getArray();
    const t = [0, 0, 0], P = [], par = [], first = new Map();
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, t);
      const w = [0, 1, 2].map((r) => M[r] * t[0] + M[4 + r] * t[1] + M[8 + r] * t[2] + M[12 + r]);
      const x = w[0] - c[0], z = w[2] - c[2];
      P.push([(z * n[0] - x * n[2]) / L, (w[1] - b.min[1]) / L, (x * n[0] + z * n[2]) / L]);
      const k = P[i].map((v) => Math.round(v * 20000)).join();
      if (!first.has(k)) first.set(k, i);
      par.push(first.get(k));
    }
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < I.length; i += 3) for (const j of [1, 2]) par[find(I[i + j])] = find(I[i]);
    // a connected piece goes when it fits one box as a whole, so body panels are never cut
    const fits = new Map();
    for (const v of I) {
      const r = find(v), [u, h, l] = P[v];
      const m = boxes.map(([a, z, lo, hi, back, front]) => l > back && l < front && u > a && u < z && h > lo && h < hi);
      const f = fits.get(r);
      fits.set(r, f ? f.map((q, i) => q && m[i]) : m);
    }
    const keep = [];
    const cut = (v) => { const q = CFG.cut, [u, h, l] = P[v]; return u > q[0] && u < q[1] && h > q[2] && h < q[3] && l > q[4] && l < q[5]; };
    for (let i = 0; i < I.length; i += 3) if (!fits.get(find(I[i])).some(Boolean) && !(CFG.cut && [0, 1, 2].every((j) => cut(I[i + j])))) keep.push(I[i], I[i + 1], I[i + 2]);
    if (keep.length !== I.length) {
      console.log(p.getMaterial().getName(), (I.length - keep.length) / 3);
      removed += (I.length - keep.length) / 3;
      p.getIndices().setArray(new I.constructor(keep));
    }
  }
});
if (CFG.caps) {
  const R = 0.0098 * L, SEG = 28;
  const material = doc.getRoot().listMaterials().find((m) => m.getName() === CFG.caps);
  const buffer = doc.getRoot().listBuffers()[0];
  scene.traverse((node) => {
    if (!node.getName().startsWith('kc_wheel_')) return;
    const mesh = node.listChildren()[0].getMesh();
    const side = Math.sign(node.getWorldTranslation()[0] - c[0]);
    let face = 0;
    const t = [0, 0, 0];
    for (const p of mesh.listPrimitives()) {
      const a = p.getAttribute('POSITION');
      for (const i of p.getIndices().getArray()) {
        a.getElement(i, t);
        if (Math.hypot(t[1], t[2]) < R) face = Math.max(face, side * t[0]);
      }
    }
    // rings of a shallow dome: [radius, height above the rim face], the outermost one sunk into the rim
    const rings = [[1, -0.003], [1, 0.0004], [0.93, 0.0012], [0.5, 0.0017], [0, 0.0019]];
    const pos = [], nor = [], idx = [];
    rings.forEach(([r, h], k) => {
      const [r2, h2] = rings[Math.min(k + 1, rings.length - 1)], [r1, h1] = rings[Math.max(k - 1, 0)];
      const dr = (r1 - r2) * R, dh = (h2 - h1) * L, len = Math.hypot(dr, dh) || 1;
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        pos.push(side * (face + h * L), Math.sin(a) * r * R, Math.cos(a) * r * R);
        nor.push((side * dr) / len, (Math.sin(a) * dh) / len, (Math.cos(a) * dh) / len);
        if (k === rings.length - 1) continue;
        const j = (i + 1) % SEG, q = [k * SEG + i, k * SEG + j, (k + 1) * SEG + i, (k + 1) * SEG + j];
        idx.push(...(side > 0 ? [q[0], q[2], q[1], q[1], q[2], q[3]] : [q[0], q[1], q[2], q[1], q[3], q[2]]));
      }
    });
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(
      doc.createPrimitive().setMaterial(material)
        .setAttribute('POSITION', acc('VEC3', new Float32Array(pos)))
        .setAttribute('NORMAL', acc('VEC3', new Float32Array(nor)))
        .setIndices(acc('SCALAR', new Uint16Array(idx))),
    );
  });
}
for (const s of textures) {
  const [i, file] = s.split('=');
  doc.getRoot().listTextures()[Number(i)].setImage(new Uint8Array(readFileSync(file)));
}
await io.write(outp, doc);
console.log(model, 'removed', removed, 'triangles');
