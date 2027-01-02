import { CREEPY_CANTEEN, CREEPY_CORRIDOR, CREEPY_GYM, CREEPY_HALL, CREEPY_LIBRARY } from './creepy';
import * as THREE from 'three';
import { gone, matOf, none, real, spin, thing, tint, type Change, type Level } from './changes';
import { F2 } from './levels';
import { CANTEEN } from './canteenChanges';
import { YARD } from './yardChanges';
import { GYM } from './gymChanges';
import { HALL } from './hallChanges';
import { LIBRARY } from './libraryChanges';
import type { MaktabGame } from './MaktabGame';
import type { Piece } from './regions';

export type { Change };

const lamps = (id: string, level: Level, which: number[], value: number): Change => {
  const was: number[] = [];
  return {
    id,
    level,
    on: (g) =>
      which.forEach((i, k) => {
        was[k] = g.school.night.lamp.value[i];
        g.school.night.lamp.value[i] = value;
      }),
    off: (g) => which.forEach((i, k) => (g.school.night.lamp.value[i] = was[k])),
  };
};
const tinted = (id: string, level: Level, which: number[], r: number, gr: number, b: number): Change => ({
  id,
  level,
  on: (g) => which.forEach((i) => g.school.night.tint.value[i].set(r, gr, b)),
  off: (g) => which.forEach((i) => g.school.night.tint.value[i].set(1, 1, 1)),
});

/** A closed door's leaf in the hand. */
const leaf = (id: string, level: Level, x: number, z: number, fn: (o: THREE.Group, g: MaktabGame) => void): Change => {
  let held: { put: () => void } | null = null;
  return {
    id,
    level,
    on: (g) => {
      const d = g.school.doors.take(x, F2, z);
      held = d;
      if (d) fn(d.leaf, g);
    },
    off: () => held?.put(),
  };
};

const clock = (id: string, level: Level, on: (g: MaktabGame) => void, off: (g: MaktabGame) => void): Change => ({ id, level, on, off });

const m4 = new THREE.Matrix4();
const turnY = new THREE.Matrix4();
/** Swing the hinged copies `ids` of an instanced piece. */
const swing = (o: THREE.Object3D, a: number, ids?: number[]) => {
  const i = o as THREE.InstancedMesh;
  for (const k of ids ?? Array.from({ length: i.count }, (_, n) => n)) {
    i.getMatrixAt(k, m4);
    i.setMatrixAt(k, m4.multiply(turnY.makeRotationY(a)));
  }
  i.instanceMatrix.needsUpdate = true;
};

const doors = (g: MaktabGame, list: [number, number][], open: boolean) => {
  for (const [x, z] of list) {
    const d = g.school.shell.interactables.doorAt(x, F2, z);
    if (d) d.open = open;
  }
};

let steps = 0;
let walked = 0;
let rung = false;
const last = new THREE.Vector3();

/** Everything that can be different in the corridor. Each comes once in a run. */
export const CORRIDOR: Change[] = [
  // ---- lamps
  tinted('lamp_red', 1, [4], 1.15, 0.1, 0.06),
  tinted('lights_red', 1, [0, 2, 4, 6, 8, 10], 1.05, 0.13, 0.08),
  tinted('lamp_cold', 3, [6], 0.42, 0.72, 1.25),
  lamps('lamps_extra', 2, [3, 5, 7], 1),
  lamps('lamps_gone', 1, [2, 4, 6], 0),
  lamps('one_light_off', 3, [4], 0),
  lamps('lights_off_end', 2, [0, 1, 2], 0),
  {
    id: 'lamp_flicker',
    level: 2,
    on: none,
    off: (g) => {
      g.school.night.lamp.value[6] = 1;
    },
    tick: (g) => {
      const t = g.time;
      g.school.night.lamp.value[6] = Math.sin(t * 31) + Math.sin(t * 17.3) + Math.sin(t * 5.1) > 0.4 ? 1 : 0.12;
    },
  },
  real('lamp_hanging', 2, ['lampPanel'], (o) => {
    o.rotation.z = 0.62;
    o.position.y -= 0.2;
  }),

  // ---- clocks
  clock('clock_backward', 3, (g) => (g.clocks.rate = -6), (g) => g.clocks.reset()),
  clock('clock_stopped', 3, (g) => (g.clocks.rate = 0), (g) => g.clocks.reset()),
  clock('clock_fast', 2, (g) => (g.clocks.rate = 240), (g) => g.clocks.reset()),
  clock('clock_wrong', 3, (g) => (g.clocks.ahead = 4 * 3600 + 25 * 60), (g) => g.clocks.reset()),
  clock('clock_tilted', 3, (g) => (g.clocks.east.rotation.z = 0.42), (g) => g.clocks.reset()),
  clock('clock_gone', 3, (g) => (g.clocks.east.visible = false), (g) => g.clocks.reset()),
  clock('k_two_clocks', 1, (g) => (g.clocks.second.visible = true), (g) => g.clocks.reset()),

  // ---- walls
  thing('board_eyes', 2, (g) => g.things.eyes),
  real('board_flipped', 2, ['boardE'], (o) => spin(o, Math.PI, 0.7)),
  gone('board_gone', 2, 'boardW'),
  real('certs_tilted', 3, ['certsE'], (o) => spin(o, 0.13, 0.675)),
  gone('certs_gone', 3, 'certsW'),
  real('art_tilted', 3, ['artE'], (o) => spin(o, -0.16, 0.56)),
  gone('art_gone', 3, 'artW'),
  real('evac_flipped', 3, ['evacM'], (o) => spin(o, Math.PI, 0.55)),
  gone('evac_gone', 3, 'evacM'),
  { id: 'k_poster_date', level: 3, on: (g) => g.things.setPosterDay(false), off: (g) => g.things.setPosterDay(true) },
  real('exit_upside_down', 3, ['exitM'], (o, g) => {
    for (const k of o.children) if (matOf(k) === g.school.mats.exitSign) spin(k, Math.PI, 0.16);
  }),
  gone('exit_gone', 3, 'exitM'),
  real('exit_red', 2, ['exitM', 'exitW'], (o, g) => {
    for (const k of o.children) if (matOf(k) === g.school.mats.exitSign) {
      tint(g, k, 0xff2a18, true);
      matOf(k).color.setHex(0xff4030);
    }
  }),
  real('plates_swapped', 3, ['plate203', 'plate204'], (o, _g, i) => (o.position.x = i ? -11.65 : 7.1)),
  real('plates_same', 2, ['plate202', 'plate203', 'plate204', 'plate205'], (o, g, i) => {
    if (!i) return;
    o.visible = false;
    const c = g.school.loose.take('plate202').clone();
    c.position.x = [0, -11.65, 7.1, 13.85][i];
    g.extra.add(c);
  }),
  gone('plate_gone', 3, 'plate205'),

  // ---- furniture
  real('bench_float', 1, ['benchE'], (_o, g) => g.block(15.95, 0.95, 18.45, 1.5), {
    tick: (g) => {
      const o = g.school.loose.copy('benchE');
      o.position.y += 0.62 + Math.sin(g.time * 0.8) * 0.05;
      o.rotation.z = Math.sin(g.time * 0.5) * 0.03;
    },
  }),
  real('bench_turned', 2, ['benchW'], (o, g) => {
    o.rotation.y = 0.3;
    o.position.z -= 0.36;
    g.block(-18, 0.45, -15.6, 1.25);
  }),
  gone('bench_gone', 2, 'benchW'),
  // turned round where it stands, its seat to the wall
  real('bench_across', 1, ['benchE'], (o, g) => {
    o.rotation.y += Math.PI;
    g.block(15.95, 0.95, 18.45, 1.5);
  }),
  gone('cooler_gone', 2, 'coolerE'),
  real('cooler_dark', 2, ['coolerE'], (o, g) => {
    for (const k of o.children) if (matOf(k).color.getHex() === 0x2aa8ec) tint(g, k, 0x0b0a08);
      else if (matOf(k).transparent) tint(g, k, 0x3c3a30);
  }),
  thing('cooler_overflow', 2, (g) => g.things.puddle),
  gone('bin_gone', 3, 'binE'),
  real('bin_flipped', 1, ['binE'], (o, g) => {
    o.rotation.x = -Math.PI / 2;
    o.position.y += 0.13;
    g.block(11.05, 0.4, 12.05, 1.5);
  }),
  real('bin_moved', 3, ['binE'], (o, g) => {
    o.position.x = 9.05;
    g.block(8.55, 1, 9.55, 1.5);
  }),
  {
    id: 'bin_extra',
    level: 3,
    on: (g) => {
      const c = g.school.loose.take('binE').clone();
      c.position.x += 1.02;
      g.extra.add(c);
      g.block(11.05, 1, 13.1, 1.5);
    },
    off: (g) => g.school.loose.put('binE'),
  },
  real('cabinet_blue', 2, ['fireM'], (o, g) => {
    for (const k of o.children) if (matOf(k) === g.school.mats.fireRed) tint(g, k, 0x1f56c4);
  }),
  gone('cabinet_gone', 3, 'fireM'),
  real('k_cabinet_open', 2, ['fireM'], (o) => {
    o.children.forEach((k, i) => {
      if (i === 4 || i === 5) k.visible = false;
      if (i >= 1 && i <= 3) {
        k.userData.shut ??= (k as THREE.InstancedMesh).instanceMatrix.array.slice();
        swing(k, -1.9);
      }
    });
  }, { off: (g) => shut(g, 'fireM') }),
  { id: 'k_locker_numbers', level: 3, on: (g) => g.things.setNumbers(false), off: (g) => g.things.setNumbers(true) },
  real('lockers_open', 1, ['lockersE'], (o, g) => {
    g.things.numbersE.visible = false;
    o.children.slice(1).forEach((k) => {
      k.userData.shut ??= (k as THREE.InstancedMesh).instanceMatrix.array.slice();
      for (let i = 0; i < 16; i++) swing(k, -(0.5 + ((i * 37) % 11) * 0.11), [i]);
    });
  }, {
    off: (g) => {
      g.things.numbersE.visible = true;
      shut(g, 'lockersE');
    },
  }),
  {
    id: 'locker_red',
    level: 3,
    on: (g) => paintLocker(g, 0xb3261c),
    off: (g) => {
      paintLocker(g, null);
      g.school.loose.put('lockersE');
    },
  },
  gone('radiator_gone', 3, 'radiator'),
  real('cctv_led', 3, ['cctvA'], (o, g) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), g.redLed);
    s.position.set(o.position.x, F2 + 3.075, 1.08);
    g.extra.add(s);
  }),
  gone('cctv_gone', 3, 'cctvA'),
  {
    id: 'cctv_many',
    level: 2,
    on: (g) => {
      const o = g.school.loose.take('cctvA');
      for (let i = 0; i < 9; i++) {
        const c = o.clone();
        c.position.x += ((i % 3) - 1) * 0.42 - 0.6;
        c.position.z -= 0.35 + Math.floor(i / 3) * 0.42;
        g.extra.add(c);
      }
    },
    off: (g) => g.school.loose.put('cctvA'),
  },

  // ---- doors
  {
    id: 'door_203',
    level: 2,
    on: (g) => {
      doors(g, [[-11.65, 1.6]], true);
      g.school.openRoom = 203;
    },
    off: (g) => {
      doors(g, [[-11.65, 1.6]], false);
      g.school.openRoom = null;
    },
  },
  leaf('door_blue', 2, 17.95, -1.6, (o, g) => {
    for (const k of o.children) if (matOf(k) === g.school.mats.doorWood) tint(g, k, 0x2c56b4, false, true);
  }),
  leaf('k_handle_side', 3, 13.85, 1.6, (o) => (o.rotation.y = Math.PI)),
  {
    id: 'extra_door',
    level: 2,
    on: (g) => {
      const d = g.school.doors.take(13.85, F2, 1.6);
      if (d) {
        const c = d.leaf.clone();
        c.position.x += 9.7;
        c.position.z -= 0.13;
        g.extra.add(c);
        d.put();
      }
      const f = g.school.loose.take('frame205').clone();
      g.school.loose.put('frame205');
      f.visible = true;
      f.position.x += 9.7;
      f.position.z -= 0.05;
      g.extra.add(f);
    },
    off: none,
  },
  thing('door_shadow', 3, (g) => g.things.watcher),
  thing('handprints', 2, (g) => g.things.hands),

  // ---- window, floor, ceiling
  thing('window_day', 1, (g) => g.things.day),
  thing('k_window_open', 2, (g) => g.things.curtain, { tick: (g) => g.things.blow(g.time) }),
  thing('footprints', 2, (g) => g.things.feet),
  thing('k_floor_tile', 3, (g) => g.things.tile),
  thing('papers', 2, (g) => g.things.papers),
  thing('sign_moved', 2, (g) => g.looseSign),
  thing('plant_extra', 2, (g) => g.things.plant, {}, [3.0, -1.4, 3.4, -0.98, F2, F2 + 0.9]),
  thing('k_balloon', 2, (g) => g.things.balloon, { tick: (g) => (g.things.balloon.position.y = F2 + 3.05 + Math.sin(g.time * 1.1) * 0.012) }),
  thing('k_ceiling_drip', 2, (g) => g.things.bucket, { tick: (g) => g.things.drip(g.time) }, [-7.06, 0.19, -6.74, 0.51, F2, F2 + 0.6]),
  thing('desk_alone', 1, (g) => g.things.desk, { ready: (g) => !!g.things.desk }, [-9.3, 0.5, -7.9, 1.62, F2, F2 + 0.9]),
  thing('globe', 2, (g) => g.things.globe, { ready: (g) => !!g.things.globe }),
  thing('bag_left', 2, (g) => g.things.bag, { ready: (g) => !!g.things.bag }),

  // ---- heard, not seen
  {
    id: 'echo_steps',
    level: 3,
    on: (g) => {
      steps = walked = 0;
      last.copy(g.pos);
    },
    off: none,
    tick: (g, dt) => {
      const d = Math.min(0.2, Math.hypot(g.pos.x - last.x, g.pos.z - last.z));
      last.copy(g.pos);
      walked += d;
      if (walked > 0.86) {
        walked = 0;
        steps = 0.34;
      }
      if (steps > 0 && (steps -= dt) <= 0) g.audio.echoStep(Math.sin(g.yaw) * 0.3);
    },
  },
  {
    id: 'bell_rings',
    level: 1,
    on: () => (rung = false),
    off: none,
    tick: (g) => {
      if (rung || g.pos.x > 9 || Math.abs(g.pos.z) > 1.6) return;
      rung = true;
      g.audio.play('bell', { vol: 0.4, lowpass: 2600, duration: 3 });
    },
  },
  {
    id: 'girl_end',
    level: 2,
    on: (g) => g.showGirl(true),
    off: (g) => g.showGirl(false),
  },
];

function shut(g: MaktabGame, name: Piece) {
  for (const k of g.school.loose.copy(name).children) {
    const i = k as THREE.InstancedMesh;
    if (!k.userData.shut) continue;
    i.instanceMatrix.array.set(k.userData.shut as Float32Array);
    i.instanceMatrix.needsUpdate = true;
  }
  g.school.loose.put(name);
}

const own = new THREE.Color();
function paintLocker(g: MaktabGame, hex: number | null) {
  const leaves = g.school.loose.take('lockersE').children[1] as THREE.InstancedMesh;
  if (hex !== null) leaves.getColorAt(9, own);
  leaves.setColorAt(9, hex === null ? own : new THREE.Color(hex));
  leaves.instanceColor!.needsUpdate = true;
}

/** Rooms beyond the corridor that a loop can lead through. */
export type Room = 'L' | 'Z' | 'O' | 'H' | 'S';
export type Route = 'K' | Room;
const ROOM: Record<Room, Change[]> = { L: LIBRARY, Z: HALL, O: CANTEEN, H: YARD, S: GYM };
CORRIDOR.push(...CREEPY_CORRIDOR);
LIBRARY.push(...CREEPY_LIBRARY);
HALL.push(...CREEPY_HALL);
CANTEEN.push(...CREEPY_CANTEEN);
GYM.push(...CREEPY_GYM);

export const ALL: Change[] = [...CORRIDOR, ...LIBRARY, ...HALL, ...CANTEEN, ...YARD, ...GYM];

/** Which way the next loop goes. A room is met at its own number; later the open ones come back at random. */
export function routeFor(count: number, visited: Room[], rnd = Math.random): Route {
  if (count < 6) return 'K';
  if (!visited.includes('L')) return 'L';
  const hall = visited.includes('Z');
  if (count < 11 && !hall) return count === 7 || count === 9 ? 'L' : 'K';
  if (!hall || count === 12 || count === 14) return 'Z';
  if (count === 13) return 'K';
  if (!visited.includes('O')) return 'O';
  if (count >= 16 && !visited.includes('H')) return 'H';
  if (count === 17) return 'K';
  if (count >= 18 && !visited.includes('S')) return 'S';
  const r = rnd();
  return r < 0.12 ? 'L' : r < 0.24 ? 'Z' : r < 0.42 ? 'O' : r < 0.6 && visited.includes('H') ? 'H' : r > 0.8 && visited.includes('S') ? 'S' : 'K';
}

/** What comes next: nothing changed, or a change this run hasn't shown yet. Clear ones first, only small ones near the end. */
export function pickChange(seen: string[], count: number, plainStreak: number, route: Route, g: MaktabGame, rnd = Math.random): Change | null {
  if (count === 0) return null;
  // about 7 in 10 corridors are changed, and never more than two plain ones in a row
  if (plainStreak < 2 && rnd() < 0.32) return null;
  // a creepy one comes at most once in every four changes, so it keeps its weight
  const lastCreepy = seen.map((id) => id.startsWith('x_')).lastIndexOf(true);
  const creepyOk = lastCreepy < 0 || seen.length - lastCreepy > 3;
  const fresh = (c: Change) => !seen.includes(c.id) && (c.ready?.(g) ?? true) && (creepyOk || !c.id.startsWith('x_'));
  const room = route === 'K' ? [] : ROOM[route];
  // the way through a room is long: mostly it is the room that has changed
  const inRoom = room.some(fresh) && rnd() < 0.7;
  // the first two changes of a room are never the small ones
  const met = room.filter((c) => seen.includes(c.id)).length;
  const left = (inRoom ? room : CORRIDOR).filter(fresh);
  if (!left.length) return null;
  const weight = (l: Level) => (inRoom && met < 2 ? [3, 2, 0] : count < 4 ? [3, 2, 0] : count < 9 ? [1.5, 3, 1.5] : count < 16 ? [0.5, 2, 3] : [0, 0, 1])[l - 1];
  const pool = left.filter((c) => weight(c.level) > 0);
  const from = pool.length ? pool : left;
  let r = rnd() * from.reduce((n, c) => n + (weight(c.level) || 1), 0);
  for (const c of from) if ((r -= weight(c.level) || 1) <= 0) return c;
  return from[from.length - 1];
}
