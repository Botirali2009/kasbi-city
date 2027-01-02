// The creepy changes, one by one, at the moment they happen: node creepy.mjs <url> <out>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`${URL}/?q=medium#/ichki-maktab-debug`);
await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
await p.waitForFunction(() => window.__km.hasGirl, null, { timeout: 60000 }).catch(() => console.log('no girl model'));
await p.evaluate(() => {
  const g = window.__km;
  cancelAnimationFrame(g.raf);
  g.loop = () => {};
  g.requestLock = () => {};
  g.startInCorridor(8);
});
const F1 = 0.75, F2 = 4.25;
// id, route, [x, y, z, yaw, pitch], seconds, then optionally a second look [yaw, pitch, seconds]
const cases = [
  ['x_girl_end', 'K', [10, F2, 0, Math.PI / 2, -0.02], 0.4],
  ['x_lobby_watch', 'K', [1.2, F2, 1.0, Math.PI, -0.55], 0.3],
  ['x_door_close', 'K', [3.4, F2, 0, Math.PI / 2, -0.02], 2.2, [-Math.PI / 2, -0.05, 0.3]],
  ['x_lights_follow', 'K', [10, F2, 0, Math.PI / 2, 0.05], 6],
  ['x_intercom_breath', 'K', [10, F2, 0, Math.PI / 2, 0], 4],
  ['x_selfie', 'K', [-3, F2, 0, Math.PI / 2, -0.02], 0.6],
  ['x_books_fall', 'L', [-59.2, F2, -15.6, Math.PI / 2, -0.1], 3.5, [-Math.PI / 2, -0.45, 0.2]],
  ['x_feet_curtain', 'Z', [-54.2, F2, 1.2, Math.atan2(-3.1, -3.8), -0.32], 0.3],
  ['x_ball_roll', 'S', [56, F1, -4, Math.atan2(-8.2, 10), -0.2], 1.4, [Math.atan2(-8.2, 10), -0.5, 3]],
  ['x_tap_whisper', 'O', [-42, F1, -18.5, Math.atan2(1.4, 1), -0.1], 3],
];
for (const [id, route, [x, y, z, yaw, pitch], sec, again] of cases) {
  const info = await p.evaluate(([id, route, x, y, z, yaw, pitch, sec]) => {
    const g = window.__km;
    g.setRoute(route);
    g.force(id);
    g.debugView(x, y, z, yaw, pitch);
    g.eyeY = y;
    for (let t = 0; t < sec; t += 1 / 30) {
      g.debugView(x, y, z, yaw, pitch);
      g.step(1 / 30);
    }
    g.renderer.render(g.scene, g.camera);
    return `change=${g.change?.id} line="${g.line?.text?.slice(0, 30) ?? ''}" phone=${g.phoneShown}`;
  }, [id, route, x, y, z, yaw, pitch, sec]);
  console.log(id, info);
  await p.waitForTimeout(900);
  await p.evaluate(() => window.__km.renderer.render(window.__km.scene, window.__km.camera));
  await p.screenshot({ path: `${OUT}/creepy-${id}.jpg`, quality: 80 });
  if (again) {
    await p.evaluate(([x, y, z, yaw, pitch, sec]) => {
      const g = window.__km;
      for (let t = 0; t < sec; t += 1 / 30) {
        g.debugView(x, y, z, yaw, pitch);
        g.step(1 / 30);
      }
      g.renderer.render(g.scene, g.camera);
    }, [x, y, z, ...again]);
    await p.screenshot({ path: `${OUT}/creepy-${id}-2.jpg`, quality: 80 });
  }
  await p.evaluate(() => window.__km.force(null));
}
await b.close();
