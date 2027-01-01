// The graduate girl on the open site: how long her file takes, then pictures up close and from a normal distance.
// Start a server of dist on 4173 first. node docs/tools/girl-shots.mjs <out dir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? 'out';
const only = process.argv[3]; // 'pc' or 'tel' alone
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, ctxOpt] of [['pc', { viewport: { width: 1280, height: 720 } }], ['tel', devices['Pixel 7']]]) {
  if (only && only !== name) continue;
  const ctx = await b.newContext(ctxOpt);
  await ctx.addInitScript(() => localStorage.setItem('kasbi3d_settings_v3', JSON.stringify({ quality: 'medium', qualityChosen: true })));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  let t0 = 0;
  let got = 0;
  p.on('request', (r) => r.url().includes('bitiruvchi_2027') && (t0 = Date.now()));
  p.on('requestfinished', (r) => r.url().includes('bitiruvchi_2027') && (got = Date.now()));
  await p.goto('http://localhost:4173/?kcdebug');
  await p.waitForFunction(() => window.__kc && !window.__kc.isPreloading && window.__sayr, null, { timeout: 240000 });
  await p.evaluate(() => {
    window.__kc.menuGarage = false;
    window.__kc.started = true;
  });
  // the people come after the school
  const found = await p
    .waitForFunction(() => {
      const kc = window.__kc;
      const all = [];
      kc.scene.traverse((o) => o.userData.ownRig && all.push(o));
      return all.length;
    }, null, { timeout: 180000 })
    .then((h) => h.jsonValue())
    .catch(() => 0);
  const shown = await p.evaluate(() => performance.now());
  console.log(`${name}: ${found} graduate girls; file ${got && t0 ? got - t0 : '?'} ms to download, all placed at ${Math.round(shown)} ms`);
  if (!found) {
    console.log('errors', errs.slice(0, 5));
    await ctx.close();
    continue;
  }
  const shot = (k) => p.screenshot({ path: `${out}/girl-${name}-${k}.png`, timeout: 60000 });
  /** Stop the people where they are, pose girl `i` in `state` at `t` of its clip, stand `dist` m away at `side` radians round her. */
  const pose = (i, state, t, dist, side, eye = 1.45) =>
    p.evaluate(
      ([i, state, t, dist, side, eye]) => {
        const kc = window.__kc;
        const all = [];
        kc.scene.traverse((o) => o.userData.ownRig && all.push(o));
        const o = all[i % all.length];
        const rig = o.userData.ownRig;
        if (!window.__frozen) {
          window.__frozen = true;
          kc.npcs.update = () => {};
          all.forEach((g) => g.userData.ownRig.setNear(false));
        }
        rig.setNear(dist < 7 && !matchMedia('(pointer: coarse)').matches); // the phone keeps the light copy
        rig.mixer.stopAllAction();
        const a = rig.actions.get(state);
        a.reset().play();
        rig.mixer.update(0);
        a.time = t * a.getClip().duration;
        rig.mixer.update(0.0001);
        const w = new window.__THREE.Vector3();
        o.getWorldPosition(w);
        const q = new window.__THREE.Quaternion();
        o.getWorldQuaternion(q);
        const face = new window.__THREE.Euler().setFromQuaternion(q, 'YXZ').y + side;
        const x = w.x + Math.sin(face) * dist;
        const z = w.z + Math.cos(face) * dist;
        // look back at her: the camera faces -z at yaw 0
        window.__sayr.teleport(x, w.y, z, Math.atan2(x - w.x, z - w.z), Math.atan2(w.y + 1.1 - (w.y + eye), dist) * 0.9);
        return [w.x, w.y, w.z].map((v) => v.toFixed(1)).join();
      },
      [i, state, t, dist, side, eye],
    );
  const settle = () => p.waitForTimeout(1500);
  for (const [k, state, t, dist, side] of [
    ['idle-front', 'idle', 0.3, 1.6, 0],
    ['walk-front-a', 'walk', 0.15, 1.7, 0],
    ['walk-side-b', 'walk', 0.45, 1.8, Math.PI / 2],
    ['walk-back-c', 'walk', 0.7, 1.7, Math.PI],
    ['walk-34-d', 'walk', 0.9, 1.7, Math.PI * 0.75],
    ['sit-side', 'sitChair', 0.4, 1.8, Math.PI / 2],
    ['talk-front', 'talk', 0.5, 1.7, 0.4],
    ['wave-front', 'wave', 0.4, 2.0, 0],
    ['far', 'walk', 0.3, 6.5, 0.5],
  ]) {
    const at = await pose(0, state, t, dist, side);
    await settle();
    await shot(k);
    if (k === 'idle-front') console.log(`${name}: girl 0 at ${at}`);
  }
  // frame cost with every girl as she is, from the normal distance
  const fps = await p.evaluate(async () => {
    const kc = window.__kc;
    const f = [];
    const tick = kc.tick;
    kc.tick = (t) => {
      const s = performance.now();
      tick(t);
      f.push(performance.now() - s);
    };
    await new Promise((r) => setTimeout(r, 4000));
    kc.tick = tick;
    f.sort((a, b) => a - b);
    return { frames: f.length, medianCpuMs: +f[f.length >> 1].toFixed(1), calls: kc.renderer.info.render.calls, tris: kc.renderer.info.render.triangles };
  });
  console.log(`${name}: near girl 0, ${JSON.stringify(fps)}`);
  if (errs.length) console.log('errors', errs.slice(0, 5));
  await ctx.close();
}
await b.close();
