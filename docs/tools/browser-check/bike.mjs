// The view from the school bicycle, head turned every way: node bike.mjs <url> <name> <out dir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4173', NAME = 'local', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 960, height: 540 } });
await c.addInitScript(() => localStorage.setItem('kasbi3d_settings_v3', JSON.stringify({ quality: 'medium', qualityChosen: true })));
const p = await c.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`${URL}/?kcdebug`);
await p.waitForFunction(() => window.__kc && !window.__kc.isPreloading && window.__sayr, null, { timeout: 240000 });
await p.evaluate(() => {
  const kc = window.__kc;
  kc.menuGarage = false;
  kc.showroomActive && kc.exitShowroom();
  kc.started = true;
  window.__sayr.teleport(-4.25, 0.1, 45, Math.PI, 0);
});
await p.waitForTimeout(1500);
const on = await p.evaluate(() => {
  const kc = window.__kc;
  const bike = kc.interactionRegistry.byId.get('vehicle_bike');
  bike.use();
  return kc.transport.getActiveVehicle()?.kind;
});
console.log(NAME, 'on', on);
await p.waitForTimeout(6000);
for (const [turn, pitch] of [[0, -0.47], [0.9, -0.47], [1.5, -0.47], [2.1, -0.9], [-0.9, -0.47], [-1.5, -0.47], [-2.1, -0.9], [1.5, -1.2], [-1.5, -1.2], [0, -1.2]]) {
  await p.evaluate(([t, pt]) => {
    const kc = window.__kc;
    kc.riderHead.turn = t;
    kc.targetPitch = pt;
    kc.pitch = pt;
  }, [turn, pitch]);
  await p.waitForTimeout(1200);
  const got = await p.evaluate(() => [window.__kc.riderHead.turn.toFixed(2), window.__kc.pitch.toFixed(2)]);
  await p.screenshot({ path: `${OUT}/bike-${NAME}-${turn}_${pitch}.jpg`, quality: 75 });
  console.log(NAME, 'asked', turn, pitch, 'got', got.join(' '));
}
await b.close();
