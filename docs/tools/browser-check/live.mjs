// The live site as a player meets it: load times, console errors, the home page, the first minute,
// save points kept over a reload, and a phone-sized screen. node live.mjs <url> <out dir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const [, , URL = 'https://kasbi-city.duckdns.org', OUT = 'out'] = process.argv;
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const watch = (p, tag) => {
  p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${tag} console: ${m.text().slice(0, 240)}`));
  p.on('response', (r) => r.status() >= 400 && errors.push(`${tag} HTTP ${r.status()}: ${r.url()}`));
  p.on('requestfailed', (r) => errors.push(`${tag} failed: ${r.url()} ${r.failure()?.errorText}`));
};
const voice = [];
// ---- pc: home page and the first minute, as a player starts
{
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  watch(p, 'pc');
  p.on('response', (r) => r.url().includes('/audio/voice/') && voice.push(`${r.status()} ${r.url().split('/').pop()}`));
  let t = Date.now();
  await p.goto(`${URL}/#/ichki-maktab`);
  await p.getByRole('button', { name: 'Boshlash' }).waitFor({ timeout: 60000 });
  console.log('home page shown after', Date.now() - t, 'ms');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/live-pc-0-home.jpg`, quality: 75 });
  t = Date.now();
  await p.getByRole('button', { name: 'Boshlash' }).click();
  await p.waitForFunction(() => !document.body.innerText.includes('Yuklanmoqda') && document.querySelector('canvas'), null, { timeout: 240000 }).catch(() => {});
  // the game is ready when the loading screen has gone and a line or the hall shows
  for (let i = 0; i < 240; i++) {
    const loading = await p.evaluate(() => !!document.querySelector('[class*=load], [role=progressbar]'));
    if (!loading) break;
    await p.waitForTimeout(500);
  }
  console.log('game shown after Boshlash', Date.now() - t, 'ms');
  let prev = 0;
  for (const s of [2, 6, 12, 20, 35, 50]) {
    await p.waitForTimeout((s - prev) * 1000);
    prev = s;
    await p.screenshot({ path: `${OUT}/live-pc-1-after-${s}s.jpg`, quality: 75 });
    const line = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
    console.log(`  at ${s}s text: ${line}`);
    await p.keyboard.press('Space').catch(() => {});
  }
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else res(n / 5); }; requestAnimationFrame(f); }));
  console.log('frames a second here (software drawing, no GPU):', fps.toFixed(1));
  await c.close();
}
// ---- save points over a reload
{
  const c = await b.newContext({ viewport: { width: 640, height: 360 } });
  const p = await c.newPage();
  watch(p, 'save');
  await p.goto(`${URL}/?q=low#/ichki-maktab-debug`);
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
  const step = async (code) => p.evaluate(code);
  console.log(await step(() => {
    const g = window.__km;
    cancelAnimationFrame(g.raf); g.loop = () => {}; g.requestLock = () => {}; g.stairLoop = () => {};
    g.start(true);
    const o = [];
    const fwd = (from) => { g.events.reset(g); g.force(null); g.count = from; g.change = null; g.traces.noticed = false; g.judge(true); };
    fwd(6);
    o.push(`6 -> ${g.count} (7), saved ${JSON.parse(localStorage.getItem('kasbi_story_v1') ?? 'null')?.checkpoint} (7)`);
    g.events.reset(g); g.force(null); g.count = 9; g.change = null; g.traces.noticed = false; g.judge(false);
    o.push(`mistake at 9 -> ${g.count} (7)`);
    return o.join('\n');
  }));
  await p.goto(`${URL}/#/ichki-maktab`);
  await p.reload();
  const cont = await p.getByRole('button', { name: 'Davom etish' }).isVisible({ timeout: 30000 }).catch(() => false);
  const again = await p.getByRole('button', { name: 'Yangidan boshlash' }).isVisible().catch(() => false);
  console.log(`after reload at 7: "Davom etish" ${cont}, "Yangidan boshlash" ${again}`);
  await p.screenshot({ path: `${OUT}/live-save-7-home.jpg`, quality: 75 });
  await p.goto(`${URL}/?q=low#/ichki-maktab-debug`);
  await p.reload();
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
  console.log(await step(() => {
    const g = window.__km;
    cancelAnimationFrame(g.raf); g.loop = () => {}; g.requestLock = () => {}; g.stairLoop = () => {};
    g.start(false);
    const o = [`resumed at ${g.count} (7)`];
    g.events.reset(g); g.force(null); g.count = 13; g.change = null; g.traces.noticed = false; g.judge(true);
    o.push(`13 -> ${g.count} (14), saved ${JSON.parse(localStorage.getItem('kasbi_story_v1') ?? 'null')?.checkpoint} (14)`);
    return o.join('\n');
  }));
  await p.reload();
  await p.waitForFunction(() => window.__km?.phase === 'ready', null, { timeout: 240000 });
  console.log(await step(() => {
    const g = window.__km;
    cancelAnimationFrame(g.raf); g.loop = () => {}; g.requestLock = () => {}; g.stairLoop = () => {};
    g.start(false);
    const o = [`resumed at ${g.count} (14)`];
    g.events.reset(g); g.force(null); g.count = 16; g.change = null; g.traces.noticed = false; g.judge(false);
    o.push(`mistake at 16 -> ${g.count} (14)`);
    g.start(true);
    o.push(`new game: count ${g.count} (0), save ${localStorage.getItem('kasbi_story_v1')} (null)`);
    return o.join('\n');
  }));
  await c.close();
}
// ---- phone lying on its side
{
  const c = await b.newContext({ ...devices['Pixel 7 landscape'] });
  const p = await c.newPage();
  watch(p, 'tel');
  const t = Date.now();
  await p.goto(`${URL}/#/ichki-maktab`);
  await p.getByRole('button', { name: 'Boshlash' }).waitFor({ timeout: 60000 });
  console.log('phone: home page after', Date.now() - t, 'ms');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/live-tel-0-home.jpg`, quality: 75 });
  await p.getByRole('button', { name: 'Boshlash' }).click();
  await p.waitForTimeout(40000);
  await p.screenshot({ path: `${OUT}/live-tel-1-game.jpg`, quality: 75 });
  await c.close();
}
console.log('voice files asked for:', voice.join(', ') || 'none');
console.log(errors.length ? `ERRORS (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 60).join('\n  ') : 'no console errors');
await b.close();
