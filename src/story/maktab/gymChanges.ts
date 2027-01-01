import { flip, near, real, type Change } from './changes';
import { BALL_AT, Gym, RING_AT } from './gym';
import { F2 } from './levels';
import type { MaktabGame } from './MaktabGame';

/** In the sports hall itself or on the way to it. */
const here = (g: MaktabGame) => g.pos.x > 33 && g.pos.y < F2 - 1;
const side = (g: MaktabGame, at: { x: number; z: number }) => Math.max(-0.8, Math.min(0.8, Math.cos(g.yaw) * (at.x - g.pos.x) * 0.1 - Math.sin(g.yaw) * (at.z - g.pos.z) * 0.1));

let t = 0;
let last = 0;
const start = () => (t = last = 0);

/** Everything that can be different in the sports hall. */
export const GYM: Change[] = [
  {
    id: 'g_ball_bounce',
    level: 1,
    on: start,
    off: (g) => g.gym.setBall(null),
    tick: (g, dt) => {
      g.gym.setBall((t += dt));
      const n = Gym.hits(t);
      if (n !== last && here(g)) g.audio.play('ball', { vol: 0.12 + 0.75 * near(g, BALL_AT, 32), rate: 0.97 + Math.random() * 0.05, pan: side(g, BALL_AT) });
      last = n;
    },
  },
  flip('g_net_gone', 3, (g, normal) => g.gym.setNet(normal)),
  real('g_hoop_low', 3, ['hoopBoard'], (o, g) => (o.position.y -= g.gym.setHoop(false)), {
    off: (g) => {
      g.gym.setHoop(true);
      g.school.loose.put('hoopBoard');
    },
  }),
  flip('g_court_lines', 3, (g, normal) => g.gym.setLines(normal)),
  flip('g_scoreboard', 2, (g, normal) => g.gym.setScore(!normal)),
  {
    id: 'g_rope_shake',
    level: 2,
    on: start,
    off: (g) => g.gym.shake(null),
    tick: (g, dt) => {
      t += dt;
      if (!here(g)) return;
      g.gym.shake(t);
      const n = Math.floor(t / 2.6);
      if (n !== last) g.audio.play('creak', { vol: 0.3 * near(g, RING_AT, 20), rate: 1.3 + Math.random() * 0.15, lowpass: 2600, pan: side(g, RING_AT) });
      last = n;
    },
  },
  flip('g_chess_moved', 3, (g, normal) => g.gym.setChess(normal)),
  {
    id: 'g_whistle',
    level: 2,
    on: start,
    off: () => undefined,
    // somewhere at the dark end of the hall, whenever you have just begun to forget it
    tick: (g, dt) => {
      if (g.pos.x < 46 || !here(g) || g.talking) return;
      t += dt;
      if (t < last) return;
      last = t + 9 + Math.random() * 4;
      g.audio.play('whistle', { vol: 0.5, rate: 0.96 + Math.random() * 0.06, lowpass: 7000, pan: side(g, { x: 59, z: -26 }) });
    },
  },
];
