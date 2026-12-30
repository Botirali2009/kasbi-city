// Drives every car model without a browser and prints how it behaves.
// Usage: node docs/tools/car-physics-test.mjs
import { build } from 'vite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = mkdtempSync(join(tmpdir(), 'car-'));
await build({
  logLevel: 'error',
  configFile: false,
  publicDir: false,
  build: { outDir: out, lib: { entry: { p: 'src/world/carPhysics.ts', c: 'src/world/carCatalog.ts' }, formats: ['es'], fileName: (_, n) => `${n}.mjs` } },
});
const { CarPhysics } = await import(join(out, 'p.mjs'));
const { CAR_CATALOG } = await import(join(out, 'c.mjs'));

const FAR = { minX: -9e3, maxX: 9e3, minZ: -9e3, maxZ: 9e3 };
const F = 1 / 60;
const idle = { gas: 0, brake: 0, steer: 0, handbrake: false, burnout: false };
const rows = [];
let failed = 0;
const check = (ok, text) => {
  if (!ok) {
    failed++;
    console.log('FAIL', text);
  }
};
const tilt = (c) => {
  const q = c.quaternion;
  return Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z)))) * 57.3;
};

for (const [id, spec] of Object.entries(CAR_CATALOG)) {
  const make = (bounds = FAR, yaw = 0) => new CarPhysics(id, 0.072, 0, 0, yaw, bounds);
  const run = (c, sec, input, each, walls = []) => {
    for (let t = 0; t < sec; t += F) {
      c.update(F, typeof input === 'function' ? input(t, c) : { ...idle, ...input }, walls);
      if (each?.(t + F, c) === false) return t;
    }
    return sec;
  };
  const row = { id };

  // Standing still.
  let c = make();
  run(c, 3, {});
  row.standY = +(c.position.y - 0.072).toFixed(3);
  row.standTilt = +tilt(c).toFixed(2);
  check(Math.hypot(c.position.x, c.position.z) < 0.03 && Math.abs(row.standY) < 0.02 && row.standTilt < 0.5, `${id} does not stand still`);

  // 0-100 and top speed.
  row.t100 = +run(c, 40, { gas: 1 }, (_, k) => k.speed < 100 / 3.6).toFixed(1);
  row.want100 = spec.specs.zeroToHundred;
  run(c, 120, { gas: 1 });
  row.top = Math.round(c.speed * 3.6);
  row.wantTop = spec.specs.topSpeedKmh;
  row.gear = c.gear;

  // Braking from 80.
  c = make();
  run(c, 60, { gas: 1 }, (_, k) => k.speed < 80 / 3.6);
  let z0 = c.position.z;
  run(c, 12, (_, k) => ({ ...idle, brake: k.speed > 0.7 ? 1 : 0 }), (_, k) => k.speed > 0.7);
  row.stop80 = +(c.position.z - z0).toFixed(1);

  // Full steering at 60 km/h.
  c = make();
  const hold = (v, extra) => (_, k) => ({ ...idle, gas: k.speed < v / 3.6 ? 0.6 : 0.1, ...extra });
  run(c, 14, hold(60, {}));
  let g = 0;
  let lean = 0;
  let last = c.yaw;
  let y60 = 0;
  run(c, 3, hold(60, { steer: 1 }), (t, k) => {
    let d = k.yaw - last;
    if (d < -Math.PI) d += 2 * Math.PI;
    last = k.yaw;
    if (t > 1) {
      g = Math.max(g, ((d / F) * k.speed) / 9.81);
      y60 = Math.max(y60, d / F);
    }
    lean = Math.max(lean, tilt(k));
  });
  row.cornerG = +g.toFixed(2);
  row.lean = +lean.toFixed(1);
  row.drift = +(Math.abs(c.drift) * 57.3).toFixed(1);
  check(row.lean < 14, `${id} leans too much`);
  check(row.drift < 20, `${id} spins out in a plain corner`);

  // Tightest turn at walking pace.
  c = make();
  run(c, 3, hold(12, { steer: 1 }));
  let xs = [];
  run(c, 12, hold(12, { steer: 1 }), (_, k) => void xs.push(k.position.x));
  row.circle = +(Math.max(...xs) - Math.min(...xs)).toFixed(1);

  // Handbrake turn from 55.
  c = make();
  run(c, 14, hold(55, {}));
  last = c.yaw;
  let turned = 0;
  let slide = 0;
  run(c, 3.5, (t) => ({ ...idle, steer: 1, handbrake: t < 2 }), (_, k) => {
    let d = k.yaw - last;
    if (d < -Math.PI) d += 2 * Math.PI;
    if (d > Math.PI) d -= 2 * Math.PI;
    turned += d;
    last = k.yaw;
    slide = Math.max(slide, Math.abs(k.drift));
  });
  row.hbTurn = Math.round(turned * 57.3);
  row.hbSlide = Math.round(slide * 57.3);
  check(turned > 0.9 && slide > 0.35, `${id} handbrake does not slide`);

  // Reverse.
  c = make();
  run(c, 4, { brake: 1 });
  row.reverse = Math.round(c.speed * 3.6);
  check(row.reverse < -10, `${id} does not reverse`);

  // Burnout: wheels spin, the car stays put.
  c = make();
  run(c, 3, { burnout: true });
  row.burnMove = +Math.hypot(c.position.x, c.position.z).toFixed(2);
  check(row.burnMove < 0.4 && c.squeal > 0.6 && c.wheels.filter((w) => w.surface > 8).length === 2, `${id} burnout`);

  // A thin wall at full speed, straight and at an angle, at 20 frames a second.
  for (const yaw of [0, 0.5]) {
    c = make(FAR, yaw);
    const wall = [[-400, 260, 400, 260.15, 0, 3]];
    for (let t = 0; t < 30; t += 0.05) c.update(0.05, { ...idle, gas: 1 }, wall);
    check(c.position.z < 261, `${id} went through a wall (${c.position.z.toFixed(1)})`);
    check(tilt(c) < 12, `${id} tipped over at a wall`);
    row[yaw ? 'wallAng' : 'wall'] = +c.position.z.toFixed(1);
  }

  // Another car in the way.
  c = make();
  run(c, 4, { gas: 1 });
  const other = { key: 1, x: c.position.x + 0.3, z: c.position.z + 12, yaw: Math.PI / 2, speed: 0, mass: 1100, halfL: 2.2, halfW: 0.9 };
  let crash = null;
  run(c, 2.5, (_, k) => (k.setOthers([other]), { ...idle, gas: crash ? 0 : 0.5 }), (_, k) => {
    crash ??= k.takeCrash();
  });
  const s = c.struck(1);
  const hitZ = crash?.at[2] ?? 0;
  check(hitZ > 1.2 && crash.push[2] < -0.7, `${id} dent is not on the nose ${crash?.at} ${crash?.push}`);
  row.push = s ? +(s.z - other.z).toFixed(1) : null;
  row.crash = crash ? +crash.speed.toFixed(1) : null;
  check(crash?.car && s && s.z > other.z + 0.3, `${id} does not push another car`);
  rows.push(row);
}
console.table(rows);
let c = new CarPhysics('onix', 0.072, 0, 0, 0, FAR);
let t0 = performance.now();
for (let i = 0; i < 6000; i++) c.update(1 / 60, { ...idle, gas: 1, steer: Math.sin(i / 60) }, []);
console.log('ms per frame', ((performance.now() - t0) / 6000).toFixed(3));
console.log(failed ? `${failed} checks failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
