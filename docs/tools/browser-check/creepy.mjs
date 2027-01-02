// The creepy changes, one by one, at the moment they happen: node creepy.mjs <url> <out>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , URL = 'http://localhost:4205', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.text().startsWith('pos') && console.log(m.text()));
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
// is she drawn at all: three steps ahead in the lit corridor
console.log('girl', await p.evaluate(() => {
  const g = window.__km;
  g.setRoute('K');
  g.showGirlAt(-2, 0, Math.PI / 2, 0.1);
  g.debugView(1.5, 4.25, 0, Math.PI / 2, -0.05);
  g.eyeY = 4.25;
  g.step(1 / 30);
  g.debugView(1.5, 4.25, 0, Math.PI / 2, -0.05);
  g.renderer.render(g.scene, g.camera);
  const h = g.girlHolder;
  let meshes = 0, shown = 0;
  h.traverse((o) => { if (o.isMesh) { meshes++; let v = true; for (let q = o; q; q = q.parent) v &&= q.visible; if (v) shown++; } });
  const w = h.getWorldPosition(h.position.clone());
  return `visible=${h.visible} inScene=${!!h.parent} meshes=${meshes} shown=${shown} at=${w.toArray().map((v) => v.toFixed(2))}`;
}));
await p.screenshot({ path: `${OUT}/creepy-girl-test.jpg`, quality: 80 });
await p.evaluate(() => window.__km.showGirl(false));
// id, route, [x, y, z, yaw, pitch], seconds, then optionally a second look [yaw, pitch, seconds]
const cases = [
  ['desk_alone', 'K', [-4.5, F2, 0, Math.PI / 2, -0.12], 0.3],
  ['bench_across', 'K', [13.2, F2, -0.6, Math.atan2(-4.0, -1.8), -0.15], 0.3],
  ['x_girl_end', 'K', [10, F2, 0, Math.PI / 2, -0.02], 0.4],
  ['x_lobby_watch', 'K', [0.6, F2, 1.45, Math.PI, -0.62], 0.3],
  ['x_door_close', 'K', [3.4, F2, 0, Math.PI / 2, -0.02], 2.2, [-Math.PI / 2, -0.05, 0.3]],
  ['x_lights_follow', 'K', [10, F2, 0, Math.PI / 2, 0.05], 6],
  ['x_intercom_breath', 'K', [10, F2, 0, Math.PI / 2, 0], 4],
  ['x_selfie', 'K', [-3, F2, 0, Math.PI / 2, -0.02], 0.6],
  ['x_books_fall', 'L', [-57.75, F2, -18.6, 0, -0.1], 3.5, [Math.PI + 0.12, -0.38, 0.2]],
  ['x_feet_curtain', 'Z', [-53.6, F2, 3.4, Math.atan2(-2.5, -1.55), -0.3], 0.3],
  ['x_ball_roll', 'S', [56, F1, -4, Math.atan2(-8.2, 10), -0.2], 1.4, [Math.atan2(-8.2, 10), -0.5, 3]],
  ['x_tap_whisper', 'O', [-42, F1, -18.5, Math.atan2(1.4, 1), -0.1], 3],
];
for (const [id, route, [x, y, z, yaw, pitch], sec, again] of cases.filter((c) => process.argv[4] === 'all' || (process.argv[4] ?? '').split(',').includes(c[0]))) {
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
// the selfie picture itself, as the phone gets it
{
  const url = await p.evaluate(() => {
    const g = window.__km;
    g.setRoute('K');
    g.debugView(-3, 4.25, 0, Math.PI / 2, 0);
    g.eyeY = 4.25;
    console.log('pos', g.pos.toArray(), 'eye', g.eyeY, 'yaw', g.yaw);
    return g.snapBehind();
  });
  fs.writeFileSync(`${OUT}/creepy-selfie-picture.jpg`, Buffer.from(url.split(',')[1], 'base64'));
}
{
  const url = await p.evaluate(() => window.__km.debugNotes());
  fs.writeFileSync(`${OUT}/notes-picture.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`, Buffer.from(url.split(',')[1], 'base64'));
}
// the guard's room off the lobby: from the lobby, inside, its camera screen, him asleep and woken
const look = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));
for (const [name, [x, z, tx, tz, pitch], doze, wake] of [
  ['room-door', [-1.8, 3.4, -6, 2.25, -0.05], 0, false],
  ['room-inside', [-8.3, 3.55, -7.6, 6.0, -0.06], 0, false],
  ['room-monitor', [-8.6, 4.75, -6.1, 4.75, 0.02], 0, false],
  ['room-west', [-7.0, 6.5, -12.6, 3.2, -0.18], 0, false],
  ['asleep', [-8.2, 3.9, -9.45, 6.7, -0.2], 1, false],
  ['woken', [-8.2, 3.9, -8.2, 6.0, -0.08], 1, true],
]) {
  console.log('guard', name, await p.evaluate(([x, z, yaw, pitch, doze, wake]) => {
    const g = window.__km;
    g.setRoute('H');
    g.doze = doze;
    g.waking = wake;
    for (let t = 0; t < (wake ? 2.5 : 1); t += 1 / 30) {
      g.debugView(x, 0.75, z, yaw, pitch);
      g.eyeY = 0.75;
      g.updateGuard(1 / 30);
      g.school.cull(g.camera, g.pos, 1 / 30);
      g.applyCamera();
    }
    g.drawMonitor();
    g.renderer.render(g.scene, g.camera);
    return `doze=${g.doze.toFixed(2)} guard at ${g.guard?.root.position.toArray().map((v) => v.toFixed(2))} visible=${g.guard?.root.visible}`;
  }, [x, z, look(x, z, tx, tz), pitch, doze, wake]));
  await p.screenshot({ path: `${OUT}/guard-${name}.jpg`, quality: 80 });
}
await b.close();
