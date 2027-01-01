// The four big moments of chapter 1: the rules, then pictures of each. node ev.mjs <w> <h> <touch 0|1> <name>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , W = '1280', H = '720', touch = '0', name = 'pc'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 320, height: 200 }, hasTouch: touch === '1', isMobile: touch === '1' });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
p.setDefaultTimeout(20000);
await p.goto('http://localhost:4205/?q=low#/ichki-maktab-debug');
await p.waitForFunction(() => window.__km?.phase === 'ready' && window.__km.player && window.__km.guard && window.__km.girl, null, { timeout: 90000 });
await p.setViewportSize({ width: +W, height: +H });
await p.waitForTimeout(400);

// run the game by hand: no wraps, no wandering, time only when we say
console.log(
  await p.evaluate(() => {
    const g = window.__km;
    cancelAnimationFrame(g.raf);
    g.loop = () => {};
    g.requestLock = () => {};
    g.startInCorridor(3);
    g.stairLoop = () => {};
    const o = [];
    const F2 = 4.25;
    // ---- the rules
    const at = (n, rooms) => {
      g.events.reset(g);
      g.force(null);
      g.count = n;
      g.rooms = rooms;
      g.told = [0];
      g.plain = 1;
      g.farX = 0;
      g.setRoute(n < 6 ? 'K' : 'L');
    };
    at(3, []);
    g.judge(true);
    o.push(`A: 3 -> ${g.count} (4), change ${g.change?.id ?? 'none'} (none), guard walking ${g.events.guardBusy}, back spares ${g.events.spares}`);
    let s = g.events.spares;
    g.events.end(g);
    g.judge(false, s);
    o.push(`A: back from the round -> ${g.count} (4), guard walking again ${g.events.guardBusy} (false), mistakes ${g.mistakes} (0)`);
    at(8, ['L']);
    g.judge(true);
    o.push(`B: 8 -> ${g.count} (9), route ${g.route} (L), lights due ${g.events.lightsDue}, change ${g.change?.id ?? 'none'}`);
    at(12, ['L', 'Z']);
    g.judge(true);
    o.push(`C: 12 -> ${g.count} (13), route ${g.route} (K), change ${g.change?.id} (c_board)`);
    g.writingDone = true;
    s = g.events.spares;
    g.events.end(g);
    g.judge(false, s);
    o.push(`C: back -> ${g.count} (14), told the thought ${g.told.includes(212)}`);
    g.count = 12;
    g.judge(true);
    o.push(`C: loop 13 again -> change ${g.change?.id ?? 'none'} (not c_board)`);
    at(16, ['L', 'Z', 'O', 'H']);
    g.judge(true);
    o.push(`D: 16 -> ${g.count} (17), message coming ${g.events.busy}`);
    g.events.reset(g);
    g.force(null);
    // nothing said in the rules carries over into the pictures
    g.timers = [];
    g.lines = [];
    g.nextLine();
    return o.join('\n');
  }),
);

const shot = (k) => p.screenshot({ path: `gy/ev-${name}-${k}.png`, timeout: 60000 });
/** Move the game on by `sec` seconds, then draw one frame. */
const run = (sec, setup) =>
  p.evaluate(
    ([sec, setup]) => {
      const g = window.__km;
      if (setup) new Function('g', setup)(g);
      for (let t = 0; t < sec; t += 0.05) g.step(0.05);
      g.renderer.render(g.scene, g.camera);
    },
    [sec, setup],
  );
const view = (x, z, yaw, pitch = -0.04) => `g.debugView(${x},4.25,${z},${yaw},${pitch});g.eyeY=4.25;g.vx=g.vz=0;`;

// ---- A: the night round
await run(0.2, `g.count=4;g.rooms=[];g.setRoute('K');g.told=[0];g.events.reset(g);g.runEvent('A');${view(16, 0.2, Math.PI / 2)}`);
await run(3, view(16, 0.2, Math.PI / 2));
await shot('a1-far');
// you stand at the balcony; he comes along
for (let i = 0; i < 40; i++) {
  await run(0.5, view(1.5, -0.6, Math.PI / 2 - 0.08));
  if (await p.evaluate(() => window.__km.events.said > 0)) break;
}
await run(1.2, view(1.5, -0.6, Math.PI / 2 - 0.08));
await shot('a2-meet');
// turn round and watch him go into 204
for (let i = 0; i < 60; i++) {
  await run(0.5, view(3.0, -1.0, -2.14));
  if (await p.evaluate(() => window.__km.events.g === 'enter')) break;
}
await run(0.5, view(3.0, -1.0, -2.14));
await shot('a3-door');
await run(3, view(3.0, -1.0, -2.14));
await shot('a4-shut');
console.log('A state', await p.evaluate(() => window.__km.events.g));

// ---- B: the lights go out in the library
await run(0.2, `g.events.end(g);g.events.reset(g);g.force(null);g.count=9;g.rooms=['L'];g.setRoute('L');g.told=[0];g.runEvent('B');${view(-50.2, -16.9, Math.PI / 2)}`);
await run(0.4, `g.debugView(-52.5,4.25,-17.2,Math.PI/2+0.35,-0.05);g.eyeY=4.25;`);
await run(4.6, `g.debugView(-52.5,4.25,-17.2,Math.PI/2+0.35,-0.05);g.eyeY=4.25;`);
await shot('b1-dark');
await run(0.3, view(-35, 0.1, -Math.PI / 2));
await shot('b2-figure');
console.log('B dark', await p.evaluate(() => window.__km.events.dark));
await run(2.2, `g.lines=[];g.nextLine();g.events.end(g);${view(-24, 0.1, -Math.PI / 2)}`);
await run(1.8, view(-24, 0.1, -Math.PI / 2));
await shot('b3-back');

// ---- C: the board of 203
await run(0.2, `g.events.reset(g);g.force(null);g.count=13;g.rooms=['L','Z'];g.setRoute('K');g.told=[0];g.runEvent('C');${view(-4.5, -0.6, 1.9, -0.02)}`);
await run(1.6, view(-4.5, -0.6, 1.9, -0.02));
await shot('c0-glow');
await run(4.0, view(-11.0, -0.5, 2.92, 0.02));
await shot('c1-writing');
await run(5.0, view(-11.0, -0.5, 2.92, 0.02));
await shot('c2-written');
await run(0.1, view(-11.6, 0.9, 2.98, 0.04));
await shot('c3-close');

// ---- D: her voice message
await run(0.2, `g.events.reset(g);g.force(null);g.count=17;g.setRoute('K');g.told=[0];g.runEvent('D');${view(24, 0.2, Math.PI / 2)}`);
for (const [t, k] of [[3.4, 'd1-message'], [2.4, 'd2-playing'], [4.0, 'd3-glitch'], [0.9, 'd4-unknown'], [1.4, 'd5-thought']]) {
  await run(t, view(24, 0.2, Math.PI / 2));
  await p.waitForTimeout(700);
  await shot(k);
}
await b.close();
