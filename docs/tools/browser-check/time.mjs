// How long the story game takes to load, part by part: node time.mjs <url> <q>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', Q = 'medium'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (let run = 0; run < 2; run++) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const t0 = Date.now();
  await p.goto(`${URL}/?q=${Q}#/ichki-maktab-debug`);
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 300000 });
  const all = Date.now() - t0;
  const m = await p.evaluate(() => performance.getEntriesByType('measure').filter((e) => /^k[cmn]:/.test(e.name)).map((e) => [e.name, Math.round(e.duration)]));
  const info = await p.evaluate(() => { const r = window.__km.renderer.info; return `geometries ${r.memory.geometries} textures ${r.memory.textures} programs ${r.programs?.length}`; });
  console.log(`run ${run} q=${Q}: ready after ${all} ms | ${info}`);
  for (const [n, d] of m.sort((a, b) => b[1] - a[1])) console.log(`  ${n} ${d} ms`);
  await p.close();
}
await b.close();
