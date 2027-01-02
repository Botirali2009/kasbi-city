// How the hand holds the phone, for a list of grip settings (?grip=c0,c1,c2,a,y,z,s,tx,ty,tz): node grip.mjs <url> <out>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const base = [0.2, 1.25, 0.95, 0.5, -0.03, 0.004, 1, 0, -0.4, 0];
const set = (o) => base.map((v, i) => (o[i] ?? v));
const cases = {
  base: set({}),
  ty09: set({ 8: -0.9 }),
  ty13: set({ 8: -1.3 }),
  tzp: set({ 9: 0.5 }),
  tzm: set({ 9: -0.5 }),
  txp: set({ 7: 0.6 }),
  txm: set({ 7: -0.6 }),
  txp_ty09: set({ 7: 0.6, 8: -0.9 }),
  txm_ty09: set({ 7: -0.6, 8: -0.9 }),
  c0: set({ 0: 0.45 }),
  curl: set({ 1: 1.5, 2: 1.2 }),
  a03: set({ 3: 0.3 }),
  a07: set({ 3: 0.7 }),
  ylow: set({ 4: -0.045 }),
};
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
for (const [name, g] of Object.entries(cases)) {
  await p.goto(`${URL}/?q=medium&grip=${g.join(',')}#/ichki-maktab-debug`);
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
  await p.waitForFunction(() => !!window.__km.player, null, { timeout: 60000 }).catch(() => console.log('no hand'));
  await p.evaluate(() => {
    const g = window.__km;
    g.requestLock = () => {};
    g.startInCorridor(8);
    g.debugView(10, 4.25, 0, Math.PI / 2, -0.02);
    g.setPhone({ mode: 'sms', who: 'friend', text: 'Oxirgi qo\u2018ng\u2018iroq, kechikma! Soat 07:30 da maktab oldida.', time: '07:00' });
  });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/grip-${name}.jpg`, quality: 85, clip: { x: 380, y: 160, width: 560, height: 560 } });
  console.log(name, g.join(','));
}
await b.close();
