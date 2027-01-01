// Pictures of the places the player asked about, and the rules of the telephone call: node views.mjs <url> <name> <out>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', NAME = 'yangi', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`${URL}/?q=medium#/ichki-maktab-debug`);
await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
await p.waitForTimeout(3000);
await p.evaluate(() => {
  const g = window.__km;
  cancelAnimationFrame(g.raf);
  g.loop = () => {};
  g.requestLock = () => {};
  g.startInCorridor(3);
  g.stairLoop = () => {};
  g.updateBarriers = () => {};
});
const F1 = 0.75, F2 = 4.25;
const views = [
  ['lobby-west', -2, F1, 4.5, Math.PI / 2, -0.15],
  ['lobby-flags', 2, F1, 3, Math.PI * 0.75, -0.2],
  ['lobby-floor', 0, F1, 6.5, Math.PI, -0.9],
  ['lobby-from-door', 0, F1, 6.2, 0, -0.12],
  ['floor1-front-west', -12, F1, 4.5, Math.PI / 2, -0.1],
  ['stairs-top', 5.3, F2, -2.4, Math.PI, -0.05],
  ['stairs-top-left', 5.3, F2, -2.0, -Math.PI / 2, -0.05],
  ['balcony-down', 0, F2, 0.6, Math.PI, -0.5],
  ['door-204', 4.5, F2, -1.2, Math.PI * 0.82, -0.05],
  ['start-east', 27.5, F2, 0, Math.PI / 2, -0.02],
  ['end-west', -20, F2, 0, Math.PI / 2, -0.02],
  // down the west stairs, looking over to the other flight, step by step
  ['west-down-1', -28.5, F2 - 0.12, -3.2, 0.5, -0.35],
  ['west-down-2', -28.5, F2 - 0.6, -4.0, 0.7, -0.4],
  ['west-down-3', -28.5, F2 - 1.2, -5.0, 0.9, -0.3],
  ['west-landing', -29.9, F2 - 1.75, -6.6, Math.PI, -0.2],
  // up the east stairs
  ['east-up-1', 28.5, F2 + 0.3, -3.5, -0.4, 0.3],
  ['east-up-2', 28.5, F2 + 1.0, -4.7, -0.7, 0.35],
  ['look-down', 10, F2, 0, Math.PI / 2, -1.35],
  ['corridor-far', 20, F2, 0, Math.PI / 2, -0.02],
  // the locked doors out of the ground floor
  ['door-back', 0, F1, -15.5, 0, -0.05],
  ['door-east-link', 36.5, F1, -0.6, Math.PI, -0.05],
  // the way round through the left block, to the library and the hall, and back
  ['lib-bridge', -36, F2, 0, Math.PI / 2, -0.02],
  ['lib-turn', -47.8, F2, 2.5, 0, -0.02],
  ['lib-way-back', -47.8, F2, -8, Math.PI, -0.02],
  ['lib-inside-back', -56, F2, -16.9, -Math.PI / 2, -0.02],
  ['hall-inside-back', -56, F2, 0.2, -Math.PI / 2, -0.02],
  ['lib-bridge-back', -45, F2, 0, -Math.PI / 2, -0.02],
];
for (const [name, x, y, z, yaw, pitch] of views) {
  const routes = name.startsWith('lobby') || name.startsWith('floor1') ? ['K', 'H'] : name.startsWith('lib') ? ['L', 'Z'] : name.startsWith('hall') ? ['Z'] : ['K'];
  for (const route of routes) {
    await p.evaluate(([x, y, z, yaw, pitch, route]) => {
      const g = window.__km;
      g.setRoute(route);
      g.debugView(x, y, z, yaw, pitch);
      g.eyeY = y;
      for (let i = 0; i < 4; i++) g.step(0.02);
      g.debugView(x, y, z, yaw, pitch);
      g.eyeY = y;
      g.applyCamera();
      g.camera.updateMatrixWorld();
      g.school.cull(g.camera, g.pos, 0.02);
      g.renderer.render(g.scene, g.camera);
    }, [x, y, z, yaw, pitch, route]);
    await p.screenshot({ path: `${OUT}/view-${NAME}-${name}-${route}.jpg`, quality: 78 });
  }
}
// the telephone: something said during the call waits; hanging up ends it
console.log(NAME, await p.evaluate(() => {
  const g = window.__km;
  if (!g.hangUp) return 'no hang up on this build';
  const o = [];
  g.ring([{ who: 'friend', via: 'phone', text: 'Birinchi gap' }, { who: 'friend', via: 'phone', text: 'Ikkinchi gap' }]);
  g.answerPhone();
  o.push(`in call ${g.callStart >= 0}`);
  g.say([{ who: 'me', via: 'thought', text: 'Boshqa gap' }]);
  o.push(`line now "${g.line?.text}" (Birinchi gap)`);
  g.hangUp();
  o.push(`after hang up: in call ${g.callStart >= 0} (false)`);
  for (let i = 0; i < 200; i++) g.step(0.05);
  o.push(`then the waiting line came: ${g.told !== undefined}`);
  return o.join(' | ');
}));
// the question before leaving to the start page
try {
  await p.evaluate(() => window.__km.pause());
  await p.waitForTimeout(800);
  await p.getByText('Bosh sahifa').first().click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/view-${NAME}-leave-ask.jpg`, quality: 80 });
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/view-${NAME}-leave-ask-2.jpg`, quality: 80 });
} catch (e) { console.log('leave ask', e.message); }
await b.close();
