// Load weight and per-frame cost of the open site: node docs/tools/perf-bench.mjs [low|medium|high|auto ...] [--shots dir] [--url http://localhost:4173]
// Start `npx vite build && npx vite preview --port 4173` first. Needs Playwright (NODE_PATH=$(npm root -g) in the cloud container).
// No GPU here: draw calls, triangles, megabytes and memory are exact; frame times are only good for comparing two builds.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i < 0 ? def : args.splice(i, 2)[1]; };
const shots = opt('--shots', '');
const url = opt('--url', 'http://localhost:4173');
const gpu = opt('--gpu', 'ANGLE (NVIDIA GeForce GTX 1660)');
const phone = opt('--phone', '');
const tiers = args.length ? args : ['low', 'medium', 'high'];
const SPOTS = ['facade', 'hall', 'street'];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const tier of tiers) {
  const ctx = await browser.newContext(phone ? devices[phone] : { viewport: shots ? { width: 1280, height: 720 } : { width: 480, height: 270 } });
  await ctx.addInitScript(([tier, gpu]) => {
    if (tier !== 'auto') localStorage.setItem('kasbi3d_settings_v2', JSON.stringify({ quality: tier }));
    if (tier !== 'auto') localStorage.setItem('kasbi3d_settings_v3', JSON.stringify({ quality: tier, qualityChosen: true }));
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      const get = C.prototype.getParameter;
      C.prototype.getParameter = function (p) { return p === 37446 ? gpu : get.call(this, p); };
    }
  }, [tier, gpu]);
  const page = await ctx.newPage();
  const bytes = {}; let total = 0; const errors = [];
  // Sizes come from the built files: the browser misreports streamed downloads.
  page.on('response', (r) => {
    if (!r.url().startsWith('http')) return;
    const p = new URL(r.url()).pathname; const ext = p.split('.').pop(); const file = `dist${p === '/' ? '/index.html' : decodeURIComponent(p)}`;
    if (!fs.existsSync(file)) return;
    const n = fs.statSync(file).size;
    const k = ext === 'glb' ? (p.includes('npc') ? 'people' : 'cars') : /webp|ktx2/.test(ext) ? 'textures' : ext === 'hdr' ? 'sky' : /js|css|wasm/.test(ext) ? 'code' : 'other';
    bytes[k] = (bytes[k] ?? 0) + n; total += n;
  });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const t0 = Date.now();
  await page.goto(`${url}/?kcdebug`);
  await page.waitForFunction(() => window.__kc && !window.__kc.isPreloading && window.__sayr, null, { timeout: 240000 });
  const ready = Date.now() - t0;
  await page.waitForLoadState('networkidle', { timeout: 120000 }).catch(() => {});
  const mb = (n) => +(n / 1048576).toFixed(2);
  console.log(`\n== ${tier} -> ${await page.evaluate(() => window.__kc.settings.quality)}: ${mb(total)} MB`, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, mb(v)])), `ready ${ready} ms`);
  await page.evaluate(() => {
    const kc = window.__kc; const info = kc.renderer.info; info.autoReset = false;
    kc.fpsGuardActive = false; kc.optimizer.sampleFrame = () => null; kc.lowPolishDenied = true;
    window.__f = [];
    const next = kc.scheduleNextFrame.bind(kc);
    const tick = kc.tick; let start = 0;
    kc.tick = (t) => { start = performance.now(); info.reset(); tick(t); };
    kc.scheduleNextFrame = () => { if (start) window.__f.push({ cpu: performance.now() - start, at: start, calls: info.render.calls, tris: info.render.triangles }); next(); };
    kc.menuGarage = false; kc.showroomActive && kc.exitShowroom();
  });
  for (const s of SPOTS) {
    await page.evaluate((s) => {
      if (s === 'facade') window.__sayr.goSpot('facade');
      else if (s === 'hall') window.__sayr.teleport(0, 0.6, 4, 0, 0);
      else window.__sayr.teleport(-20, 0.1, 49.5, Math.PI * 1.25, 0);
      window.__kc.started = true; window.__f.length = 0;
    }, s);
    await page.waitForTimeout(700); await page.evaluate(() => { window.__f.length = 0; });
    await page.waitForFunction(() => window.__f.length > 6, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const f = window.__f; const med = (k) => f.map((x) => x[k]).sort((a, b) => a - b)[f.length >> 1];
      const kc = window.__kc; const seen = new Set(); let tex = 0;
      const add = (t) => { const i = t?.image; if (!i || seen.has(t.source.uuid)) return; seen.add(t.source.uuid); tex += t.isCompressedTexture ? t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0) : (i.width ?? 0) * (i.height ?? 0) * 4 * 1.33 * (t.type === 1016 ? 2 : 1); };
      kc.scene.traverse((o) => [o.material].flat().forEach((m) => m && Object.values(m).forEach((v) => v?.isTexture && add(v)))); add(kc.scene.background?.isTexture ? kc.scene.background : null);
      return { calls: med('calls'), tris: Math.round(med('tris') / 1000), cpuMs: +med('cpu').toFixed(1), frameMs: Math.round((f.at(-1).at - f[0].at) / (f.length - 1)), textures: kc.renderer.info.memory.textures, texMB: Math.round(tex / 1048576) };
    });
    console.log(s.padEnd(7), JSON.stringify(r));
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${tier}-${s}.png` }); }
  }
  if (errors.length) console.log('errors', [...new Set(errors)].slice(0, 5));
  await ctx.close();
}
await browser.close();
