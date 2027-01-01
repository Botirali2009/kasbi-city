// How long the story game takes to load, part by part: node time.mjs <url> <q>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', Q = 'medium'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// one browser profile for both runs: the second one finds the pictures the first one kept
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
for (let run = 0; run < 3; run++) {
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'warning' && !m.text().includes('willReadFrequently') && console.log('  page:', m.text()));
  const t0 = Date.now();
  await p.goto(`${URL}/?q=${Q}#/ichki-maktab-debug`);
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 300000 });
  const all = Date.now() - t0;
  const m = await p.evaluate(() => performance.getEntriesByType('measure').filter((e) => /^k[cmnt]:/.test(e.name)).map((e) => [e.name, Math.round(e.duration)]));
  const info = await p.evaluate(() => { const r = window.__km.renderer.info; return `geometries ${r.memory.geometries} textures ${r.memory.textures} programs ${r.programs?.length}`; });
  console.log(`run ${run} q=${Q}: ready after ${all} ms | ${info} | ${await p.evaluate(() => window.__keptTextures)}`);
  for (const [n, d] of m.sort((a, b) => b[1] - a[1])) console.log(`  ${n} ${d} ms`);
  // the same two views on every run: kept pictures must look like drawn ones
  for (const [name, x, y, z, yaw, pitch] of [['lobby', 0, 0.75, 4.5, 0, -0.1], ['corridor', 20, 4.25, 0, Math.PI / 2, -0.05]]) {
    await p.evaluate(([x, y, z, yaw, pitch]) => {
      const g = window.__km;
      cancelAnimationFrame(g.raf);
      g.loop = () => {};
      g.startInCorridor(3);
      g.debugView(x, y, z, yaw, pitch);
      g.eyeY = y;
      g.applyCamera();
      g.camera.updateMatrixWorld();
      g.school.cull(g.camera, g.pos, 0.02);
      g.renderer.render(g.scene, g.camera);
    }, [x, y, z, yaw, pitch]);
    await p.screenshot({ path: `out/time-${run}-${name}.jpg`, quality: 85 });
  }
  if (run === 0) {
    // wait until the pictures are kept
    const t = Date.now();
    const has = () => p.evaluate(() => new Promise((ok) => {
      const r = indexedDB.open('kasbi-textures');
      // never make the database here: that would get in the way of the game's own
      r.onupgradeneeded = () => r.transaction.abort();
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('pixels')) { db.close(); return ok(false); }
        const q = db.transaction('pixels').objectStore('pixels').getAllKeys();
        q.onsuccess = () => { db.close(); ok(q.result.length > 0); };
        q.onerror = () => { db.close(); ok(false); };
      };
      r.onerror = () => ok(false);
    }));
    let kept = false;
    while (!kept && Date.now() - t < 90000) {
      await p.waitForTimeout(2000);
      kept = await has();
    }
    const size = await p.evaluate(() => navigator.storage?.estimate?.().then((e) => Math.round(e.usage / 1e6)));
    console.log(`  pictures kept: ${kept} after ${Date.now() - t} ms, storage used ${size} MB`);
    console.log('  ', await p.evaluate(() => performance.getEntriesByType('mark').filter((e) => e.name.startsWith('kt:')).map((e) => e.name).join(' | ')));
    console.log('  keys', await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('kasbi-textures'); r.onsuccess = () => { const db = r.result; const q = db.transaction('pixels').objectStore('pixels').getAllKeys(); q.onsuccess = () => { db.close(); ok(JSON.stringify(q.result)); }; }; })));
  }
  await p.close();
}
await b.close();
