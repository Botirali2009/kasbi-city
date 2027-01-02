// The end of chapter 1: the last walk, room 202 and the morning, with most traces found or few: node fin.mjs <url> <out>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const traces of [9, 2]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`${URL}/?q=medium#/ichki-maktab-debug`);
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
  await p.waitForFunction(() => !!window.__km.things.bag, null, { timeout: 60000 }).catch(() => console.log('no bag model'));
  console.log(`== ${traces} traces`, await p.evaluate((n) => {
    const g = window.__km;
    cancelAnimationFrame(g.raf);
    g.loop = () => {};
    g.requestLock = () => {};
    g.startInCorridor(20);
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 240;
    const x = c.getContext('2d');
    x.fillStyle = '#345';
    x.fillRect(0, 0, 320, 240);
    x.fillStyle = '#fff';
    x.font = '28px sans-serif';
    x.fillText('iz', 140, 130);
    const shot = c.toDataURL('image/jpeg');
    g.traces.found = {};
    for (let i = 0; i < n; i++) g.traces.found[i ? `clue_${i}` : 'clue_ticket'] = shot;
    return `finale ${g.finale} stairs shut ${g.school.barriers.westDown.on} bag ${!!g.things.bag?.visible}`;
  }, traces));
  let t = 0;
  const run = async (until, name) => {
    const info = await p.evaluate(([from, to]) => {
      const g = window.__km;
      for (let s = from; s < to; s += 1 / 30) g.step(1 / 30);
      g.renderer.render(g.scene, g.camera);
      return `${g.finale} t=${g.finT.toFixed(1)} step=${g.finStep} phase=${g.phase} line="${g.line?.text?.slice(0, 40) ?? ''}" pos=${g.pos.x.toFixed(1)},${g.pos.z.toFixed(1)}`;
    }, [t, until]);
    t = until;
    console.log(`  ${name}: ${info}`);
    if (name) await p.screenshot({ path: `${OUT}/fin-${traces}-${name}.jpg`, quality: 80 });
  };
  // the last walk: light under the door of 202
  await p.evaluate(() => window.__km.debugView(-17.5, 4.25, 0.3, Math.PI * 0.62, -0.15));
  await run(0.5, 'a-corridor');
  // walk up to the door
  await p.evaluate(() => window.__km.debugView(-21.75, 4.25, 0.55, Math.PI, -0.1));
  await run(1.5, 'b-door');
  await run(5.5, 'c-room');
  await run(9.5, 'd-notes');
  await run(15.2, 'e-white');
  await run(17.5, 'f-wake');
  await run(23, 'g-sms');
  await run(28.5, 'h-list');
  await run(34.5, 'i-note');
  await run(40.5, 'j-traces');
  await run(50, 'k-end');
  await p.close();
}
await b.close();
