// Pictures for the town texture taken from the market goods: tops of the crates and three shop windows with real depth.
//   node market-pictures.mjs <market.glb> <out folder>      -> goods.png, shop0.png .. shop2.png (alpha = shines at night)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , GLB, OUT] = process.argv;
const THREE_DIR = path.join(process.cwd(), 'node_modules/three/');
const page = `<script type=importmap>{"imports":{"three":"/three/build/three.module.js","three/":"/three/"}}</script><script type=module>
import * as T from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
const g = (await l.loadAsync('/market.glb')).scene; const get = (n) => g.getObjectByName(n).clone();
let seed = 5; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 16777216; const pick = (a) => a[Math.floor(rnd() * a.length)];
const shots = {};
{ // 4 x 4 tops of crates, sacks and piles
  r.setSize(1024, 1024); const s = new T.Scene(); s.add(new T.HemisphereLight(0xffffff, 0x887766, 2.4)); const d = new T.DirectionalLight(0xffffff, 1.6); d.position.set(1, 5, 1); s.add(d); s.background = new T.Color(0x3a3026);
  const list = ['crate_apple', 'crate_apple2', 'crate_pomegranate', 'crate_lemon', 'crate_pear', 'crate_onion', 'crate_potato', 'crate_orange', 'crate_tomato', 'crate_cucumber', 'crate_carrot', 'crate_pepper', 'crate_egg', 'crate_grape', 'crate_herb', 'non'];
  list.forEach((n, i) => { const o = get(n); const k = n === 'non' ? [1 / 0.94, 1, 1 / 0.6] : [1 / 0.575, 1, 1 / 0.375]; o.scale.multiply(new T.Vector3(...k)); o.position.set(i % 4 + 0.5, 0, Math.floor(i / 4) + 0.5); s.add(o); });
  const c = new T.OrthographicCamera(0, 4, 0, -4, 0.1, 10); c.position.set(0, 5, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0); r.render(s, c); shots.goods = r.domElement.toDataURL();
}
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
function label(bg, fg, kind) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 64, 64); x.fillStyle = fg; if (kind === 0) x.fillRect(0, 18, 64, 16); else if (kind === 1) { x.beginPath(); x.arc(32, 30, 17, 0, 7); x.fill(); } else { x.fillRect(8, 10, 48, 8); x.fillRect(8, 24, 34, 5); x.fillRect(8, 34, 40, 5); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: t, roughness: 0.6 }); }
const packs = []; for (const [a, b] of [['#c8352b', '#fff2d0'], ['#e9b330', '#8a2f16'], ['#2f7d46', '#f5f1d8'], ['#2b5ea8', '#ffffff'], ['#efe9dc', '#b13a2a'], ['#7a4326', '#f0d9a6'], ['#f28a1e', '#ffffff'], ['#e8f0f4', '#2b6ea8'], ['#6b2f78', '#f3dcf5'], ['#1f9a9a', '#ffffff'], ['#d9d3c4', '#4c7a3c']]) for (const k of [0, 1, 2]) packs.push(label(a, b, k));
const W = 3.4, H = 2.65, D = 2.6;
function room(kind) {
  const s = new T.Scene(); const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); s.add(o); return o; }; const B = (a, b, c) => new T.BoxGeometry(a, b, c);
  const wall = mat([0xe9e2d2, 0xefe7ea, 0xdfe6ea][kind]); add(B(W + 1, H, 0.1), wall, 0, H / 2, -D); add(B(0.1, H, D), wall, -W / 2 - 0.3, H / 2, -D / 2); add(B(0.1, H, D), wall, W / 2 + 0.3, H / 2, -D / 2); add(B(W + 1, 0.05, D), mat([0xb7a78e, 0x9a7b5c, 0xaeb2b4][kind]), 0, 0, -D / 2); add(B(W + 1, 0.05, D), mat(0xf4f2ec), 0, H, -D / 2);
  for (const x of [-0.9, 0.9]) add(B(0.9, 0.03, 0.14), new T.MeshBasicMaterial({ color: 0xffffff }), x, H - 0.05, -1.2);
  const shelf = mat(kind === 2 ? 0xd9dcdf : 0xc79f6a); const row = (x0, x1, y, z, hmax) => { add(B(x1 - x0, 0.025, 0.32), shelf, (x0 + x1) / 2, y, z); let x = x0 + 0.03; while (x < x1 - 0.08) { const m = pick(packs), w = 0.07 + rnd() * 0.12, h = Math.min(hmax, 0.12 + rnd() * 0.2), round = rnd() < 0.4, n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n && x + w < x1; k++) { add(round ? new T.CylinderGeometry(w * 0.42, w * 0.45, h, 12) : B(w * 0.94, h, 0.16), m, x + w / 2, y + h / 2 + 0.012, z + 0.05); x += w; } x += 0.015; } };
  if (kind !== 1) { for (let y = 0.35; y < 2.3; y += 0.4) row(-1.9, 1.9, y, -D + 0.2, 0.33); add(B(1.5, 0.95, 0.5), mat(kind ? 0xf2f4f5 : 0xb98a52), 1.0, 0.47, -1.5); }
  if (kind === 0) { // grocery: fruit and sacks by the glass, bread on the counter
    ['crate_apple', 'crate_orange', 'crate_tomato', 'crate_lemon', 'crate_cucumber', 'crate_pomegranate', 'crate_potato', 'crate_apple2'].forEach((n, i) => { const o = get(n); o.position.set((i % 4 < 2 ? -1.38 : 0.78) + (i % 2) * 0.62, 0.62 + (i > 3 ? 0.28 : 0), -0.3 - (i > 3 ? 0.42 : 0)); o.rotation.x += 0.35; s.add(o); }); add(B(1.3, 0.6, 0.8), shelf, -1.07, 0.3, -0.5); add(B(1.3, 0.6, 0.8), shelf, 1.09, 0.3, -0.5); const n = get('non'); n.position.set(1.0, 0.96, -1.5); s.add(n);
  } else if (kind === 1) { // clothes on rails and folded cloth
    const cloth = ['#8e2433', '#23436f', '#d8c9a8', '#2f5a44', '#c26a2c', '#efe9e0', '#5a3a68', '#1d1f24', '#b98f36', '#a8485c'];
    const dress = (x, y, z, c, long) => { const sh = new T.Shape(); const w = 0.2, L = long; sh.moveTo(-0.06, 0); sh.lineTo(-w, -0.06); sh.lineTo(-w - 0.09, -0.36); sh.lineTo(-w + 0.02, -0.4); sh.lineTo(-w + 0.05, -0.26); sh.lineTo(-w - (L > 0.7 ? 0.08 : 0), -L); sh.lineTo(w + (L > 0.7 ? 0.08 : 0), -L); sh.lineTo(w - 0.05, -0.26); sh.lineTo(w - 0.02, -0.4); sh.lineTo(w + 0.09, -0.36); sh.lineTo(w, -0.06); sh.lineTo(0.06, 0); const o = add(new T.ExtrudeGeometry(sh, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, steps: 1 }), mat(c, { roughness: 0.95 }), x, y, z); o.rotation.y = (rnd() - 0.5) * 0.7; };
    for (const [y, z, n, L] of [[2.3, -D + 0.3, 9, 0.7], [1.42, -D + 0.35, 9, 0.62]]) { add(new T.CylinderGeometry(0.015, 0.015, 3.6, 8), mat(0x999999, { metalness: 0.6 }), 0, y, z).rotation.z = Math.PI / 2; for (let k = 0; k < n; k++) dress(-1.6 + k * 0.4, y - 0.03, z, pick(cloth), L + rnd() * 0.12); }
    dress(-1.12, 1.95, -0.45, '#8e2433', 1.25); dress(1.12, 1.95, -0.45, '#23436f', 1.25); dress(-0.95 - 0.55, 1.95, -0.7, '#d8c9a8', 1.0); dress(0.68, 1.95, -0.75, '#b98f36', 1.15);
    for (const x of [-1.1, 1.1]) { add(B(1.2, 0.35, 0.5), mat(0xf2ede4), x, 0.18, -0.5); for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) add(B(0.25, 0.05, 0.3), mat(pick(cloth)), x - 0.42 + k * 0.28, 0.38 + j * 0.055, -0.5); }
  } else { // household: pots, buckets, boxes
    for (const x of [-1.1, 1.1]) { for (const y of [0.3, 0.85, 1.4]) add(B(1.25, 0.03, 0.4), shelf, x, y, -0.45); for (let k = 0; k < 4; k++) { const p = get('pot'); p.position.set(x - 0.45 + k * 0.3, 0.86, -0.45); p.scale.multiplyScalar(0.85); s.add(p); add(new T.CylinderGeometry(0.13, 0.1, 0.24, 14), mat(pick(['#c8352b', '#2b5ea8', '#2f7d46', '#e9b330'])), x - 0.45 + k * 0.3, 1.54, -0.45); const b = get('box'); b.position.set(x - 0.45 + k * 0.3, 0.32, -0.45); b.scale.multiplyScalar(0.72); s.add(b); } }
  }
  s.add(new T.HemisphereLight(0xffffff, 0xb0a490, 1.5)); for (const x of [-1, 1]) { const p = new T.PointLight(0xfff4e0, 5, 6, 1.6); p.position.set(x, H - 0.3, -0.9); s.add(p); }
  return s;
}
r.setSize(1024, 1024); r.toneMapping = T.ACESFilmicToneMapping;
for (const kind of [0, 1, 2]) {
  const s = room(kind); const cam = new T.PerspectiveCamera(30, 1, 0.1, 30); const dist = 5; // the pane is the picture: an off-axis view through it
  cam.position.set(0, H / 2 + 0.15, dist); const n = 0.5, k = n / dist; cam.projectionMatrix.makePerspective(-W / 2 * k, W / 2 * k, (H - H / 2 - 0.15) * k, (-H / 2 - 0.15) * k, n, 30); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); r.render(s, cam);
  const im = new Image(); im.src = r.domElement.toDataURL(); await im.decode();
  for (const pass of ['color', 'glow']) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); const glow = pass === 'glow'; const fr = ['#eef0f1', '#5b3a26', '#3c4650'][kind], lo = ['#b9bcbf', '#3c2417', '#262d34'][kind];
    if (glow) { x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024); } else { x.drawImage(im, 0, 0); const q = x.createLinearGradient(0, 0, 1024, 700); q.addColorStop(0.2, 'rgba(190,215,235,0.0)'); q.addColorStop(0.34, 'rgba(200,222,240,0.20)'); q.addColorStop(0.42, 'rgba(200,222,240,0.03)'); q.addColorStop(0.62, 'rgba(200,222,240,0.14)'); q.addColorStop(0.7, 'rgba(200,222,240,0)'); x.fillStyle = q; x.fillRect(0, 0, 1024, 1024); }
    const bar = (a, b, w, h) => { x.fillStyle = glow ? '#000' : lo; x.fillRect(a, b, w, h); if (!glow) { x.fillStyle = fr; x.fillRect(a, b, w - 5, h - 5); } };
    bar(0, 0, 1024, 26); bar(0, 0, 26, 1024); bar(998, 0, 26, 1024); bar(384, 0, 26, 1024); bar(614, 0, 26, 1024); bar(0, 900, 398, 124); bar(626, 900, 398, 124); bar(384, 996, 256, 28); bar(0, 190, 1024, 16); bar(410, 560, 204, 14);
    if (!glow) { x.fillStyle = '#c9ccd0'; x.fillRect(588, 470, 10, 170); x.fillStyle = ['#1f7a46', '#7a2f4c', '#22548c'][kind]; x.fillRect(440, 300, 144, 60); x.fillStyle = '#fff'; x.font = 'bold 34px DejaVu Sans'; x.textAlign = 'center'; x.fillText('OCHIQ', 512, 343); }
    shots['shop' + kind + (glow ? 'g' : '')] = c.toDataURL();
  }
}
window.shots = shots;</script>`;
const server = http.createServer((q, res) => {
  const u = q.url.split('?')[0]; if (u === '/') { res.setHeader('content-type', 'text/html'); return res.end(page); }
  const f = u === '/market.glb' ? GLB : u.startsWith('/three/') && !u.includes('..') ? THREE_DIR + u.slice(7) : null;
  try { res.setHeader('content-type', u.endsWith('js') ? 'text/javascript' : 'application/octet-stream'); res.end(fs.readFileSync(f)); } catch { res.statusCode = 404; res.end(); }
}).listen(4198);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log(e.message));
await p.goto('http://localhost:4198/'); await p.waitForFunction('window.shots', null, { timeout: 60000 });
for (const [k, v] of Object.entries(await p.evaluate('window.shots'))) fs.writeFileSync(`${OUT}/${k}.png`, Buffer.from(v.split(',')[1], 'base64'));
await b.close(); server.close();
