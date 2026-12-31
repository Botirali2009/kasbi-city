import { flip, gone, none, real, thing, type Change } from './changes';
import { F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { HALL_LAMPS, SCREEN, SPOT } from './night';

const inHall = (g: MaktabGame) => g.pos.x < -49.3 && g.pos.z > -11.9 && Math.abs(g.pos.y - F2) < 1.2;
/** Left or right of where the player looks. */
const pan = (g: MaktabGame, x: number, z: number) => {
  const dx = x - g.pos.x;
  const dz = z - g.pos.z;
  return Math.max(-0.9, Math.min(0.9, (dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw)) / 6));
};

let wait = 0;
let sway = 0;
let done = false;

/** The big screen comes to life: seconds, brightness. */
const STUTTER: [number, number][] = [[0, 0.35], [0.06, 0], [0.24, 0.6], [0.31, 0], [0.38, 0.45], [0.43, 0], [0.86, 0.8], [1.0, 0.3], [1.07, 0.7], [1.16, 0], [1.62, 1]];
let lit = 0;
let glitch = 0;
let level = 0;
const showScreen = (g: MaktabGame, to: number, rest = false) => {
  level = to;
  g.hall.setScreen(to);
  g.school.night.setRoom(SCREEN, to * 1.1);
  // the lamps sink while it is on
  for (const i of HALL_LAMPS) g.school.night.setRoom(i, rest ? undefined : 0.75 - 0.4 * to);
};

/** Everything that can be different in the hall. */
export const HALL: Change[] = [
  flip('z_red_balloon', 3, (g, normal) => g.hall.setRed(!normal)),
  flip('z_balloons_down', 1, (g, normal) => g.hall.setBalloons(normal)),
  flip('z_banner_letter', 3, (g, normal) => g.hall.setBanner(normal)),
  real('z_chair_back', 2, ['hallSeat'], (o) => (o.rotation.y = Math.PI)),
  real('z_extra_chair', 3, ['hallSeatBack'], (o, g) => {
    const one = o.clone();
    one.position.x = -57.4;
    g.extra.add(one);
  }),
  gone('z_chair_gone', 3, 'hallSeat'),
  { id: 'z_curtain_sway', level: 2, on: () => (sway = 0), off: (g) => g.hall.sway(null), tick: (g, dt) => g.hall.sway((sway += dt)) },
  thing('z_mic_breath', 2, (g) => g.hall.micLed, {
    tick: (g, dt) => {
      if (!inHall(g) || (wait -= dt) > 0) return;
      wait = 7;
      g.audio.play('breath', { vol: 0.5, pan: pan(g, -53.4, 5.4) });
    },
  }),
  {
    id: 'z_screen_on',
    level: 1,
    on: () => {
      lit = -1.1;
      glitch = 0;
      level = 0;
    },
    off: (g) => showScreen(g, 0, true),
    tick: (g, dt) => {
      // it waits until you are in, then lights up by itself
      if (lit < 0 && !inHall(g)) return;
      const before = lit;
      lit += dt;
      if (lit < 0) return;
      const side = pan(g, -57.4, 8.4);
      if (before < 0) g.audio.play('static_long', { vol: 0.6, pan: side, duration: 1.5 });
      let now = STUTTER.reduce((l, [t, v]) => (lit >= t ? v : l), 0);
      if (lit > 4) {
        // now and then the picture drops out again
        if ((glitch -= dt) < -0.16) glitch = 3.5 + ((g.time * 7.3) % 4);
        if (glitch < 0) now = glitch < -0.1 || glitch > -0.05 ? 0 : 0.6;
      }
      if (now === level) return;
      if (level === 0 && lit < 4) g.audio.play('breaker', { vol: 0.3 + 0.35 * now, pan: side, rate: 0.8 + 0.25 * (1 - now) });
      if (now === 0 && lit > 4) g.audio.play('static_long', { vol: 0.3, pan: side, duration: 0.12 });
      if (now === 1 && lit < 4) {
        g.audio.play('breaker', { vol: 0.9, pan: side, rate: 0.5 });
        g.audio.play('static_long', { vol: 0.22, pan: side, duration: 2.6, lowpass: 2600 });
      }
      showScreen(g, now);
    },
  },
  flip('z_spotlight', 1, (g, normal) => {
    g.hall.beam.visible = !normal;
    g.school.night.setRoom(SPOT, normal ? 0 : 0.5);
  }),
  flip('z_garland_cut', 3, (g, normal) => g.hall.setGarland(normal)),
  flip('z_flag_side', 3, (g, normal) => g.hall.setFlag(normal)),
  flip('z_clock_1045', 3, (g, normal) => (g.clocks.hallStopped = !normal)),
  thing('z_confetti', 2, (g) => g.hall.confetti),
  flip('z_list_blank', 3, (g, normal) => g.hall.setList(normal)),
  {
    id: 'z_applause',
    level: 2,
    on: () => (done = false),
    off: none,
    tick: (g) => {
      if (done || !inHall(g) || g.pos.z < 1) return;
      done = true;
      g.audio.play('applause', { vol: 0.75, pan: pan(g, -57.4, -7) });
    },
  },
  flip('z_tape_down', 3, (g, normal) => g.hall.setSwag(normal)),
  thing('z_bouquet', 2, (g) => g.hall.bouquet),
  {
    id: 'z_extra_door',
    level: 2,
    on: (g) => {
      const d = g.school.doors.take(13.85, F2, 1.6);
      if (d) {
        const c = d.leaf.clone();
        c.position.set(-57.4, F2 + 0.48, -11.86);
        c.rotation.y = Math.PI;
        g.extra.add(c);
        d.put();
      }
      g.hall.extraDoor.visible = true;
    },
    off: (g) => (g.hall.extraDoor.visible = false),
  },
];
