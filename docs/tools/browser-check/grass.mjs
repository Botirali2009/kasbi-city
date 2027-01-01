// Is the ground grass ever seen from inside the school? node grass.mjs <q> <out dir>
// Walks a grid over floor 1 and 2 for several routes, looks four ways from each spot, and counts pixels of the
// ground grass (painted magenta for the test). Spots under the sky are skipped.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , Q = 'high', OUT = 'out', URL = 'http://localhost:4205'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`${URL}/?q=${Q}#/ichki-maktab-debug`);
await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 180000 });
await p.waitForTimeout(1500);
const res = await p.evaluate(() => {
  const g = window.__km;
  cancelAnimationFrame(g.raf);
  g.loop = () => {};
  g.requestLock = () => {};
  g.startInCorridor(3);
  g.stairLoop = () => {};
  g.updateBarriers = () => {};
  // every mesh drawn with the ground's grass gets a flat magenta of its own, which no texture load can undo
  const grass = g.school.matLib.mats.grass;
  const magenta = new grass.constructor.prototype.constructor({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 4, roughness: 1 });
  let painted = 0;
  g.scene.traverse((o) => {
    if (o.isMesh && o.material === grass) {
      o.material = magenta;
      painted++;
    }
  });
  console.log('painted', painted);
  const gl = g.renderer.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const px = new Uint8Array(W * H * 4);
  const look = (x, y, z, yaw, pitch) => {
    g.debugView(x, y, z, yaw, pitch);
    g.eyeY = y;
    g.applyCamera();
    g.school.update(0.02, g.camera, g.pos, g.yaw);
    g.camera.updateMatrixWorld();
    g.school.cull(g.camera, g.pos, 0.02);
    g.renderer.render(g.scene, g.camera);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 150 && px[i + 1] < 90 && px[i + 2] > 150) n++;
    return n;
  };
  const hits = [];
  let spots = 0;
  const F1 = 0.75, F2 = 4.25;
  const plan = [['K', F2], ['K', F1], ['H', F1]];
  for (const [route, y] of plan) {
    g.setRoute(route);
    for (let x = -30; x <= 30; x += 5)
      for (const z of [-5, -2.5, 0, 2.5, 5]) {
        if (g.school.isOutside({ x, y, z })) continue;
        // only where someone can stand
        const gy = g.school.walker.ground(x, z, y);
        if (gy == null || Math.abs(gy - y) > 0.3) continue;
        spots++;
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const n = look(x, y, z, yaw, -0.25);
          if (n > 40) hits.push({ route, x, y, z, yaw: +yaw.toFixed(2), n, shot: '' });
        }
      }
  }
  hits.sort((a, b) => b.n - a.n);
  // pictures of the worst, with grass in its true colour turned off so the magenta shows
  for (const h of hits.slice(0, 14)) {
    g.setRoute(h.route);
    look(h.x, h.y, h.z, h.yaw, -0.25);
    h.shot = g.renderer.domElement.toDataURL('image/jpeg', 0.8);
  }
  return { spots, hits, painted };
});
console.log(`q=${Q}: ${res.painted} grass meshes, ${res.spots} spots, ${res.hits.length} views with ground grass inside`);
const byRoute = {};
for (const h of res.hits) (byRoute[h.route] ??= []).push(`${h.x},${h.y},${h.z} yaw ${h.yaw}: ${h.n}px`);
for (const [r, l] of Object.entries(byRoute)) console.log(`  route ${r}: ${l.length} views\n    ` + l.slice(0, 25).join('\n    '));
res.hits.forEach((h, i) => h.shot && fs.writeFileSync(`${OUT}/grass-${Q}-${i}-${h.route}-${h.x}_${h.y}_${h.z}_${h.yaw}.jpg`, Buffer.from(h.shot.split(',')[1], 'base64')));
console.log(res.hits.length ? 'GRASS INSIDE: FAIL' : 'GRASS INSIDE: OK');
await b.close();
