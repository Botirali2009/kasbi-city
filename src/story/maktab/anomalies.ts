import type { MaktabGame } from './MaktabGame';

export interface Change {
  id: string;
  /** 1 plain, 2 middling, 3 small. */
  level: 1 | 2 | 3;
  on: (g: MaktabGame) => void;
  off: (g: MaktabGame) => void;
  /** Runs while it is on. */
  tick?: (g: MaktabGame, dt: number) => void;
}

const door = (g: MaktabGame, x: number, z: number) =>
  g.school.shell.interactables.doorAt(x, g.pos.y, z);

/** First changes of the corridor, enough to try the loop with. The full set comes with the corridor stage. */
export const CORRIDOR: Change[] = [
  {
    id: 'lamp_red',
    level: 1,
    on: (g) => g.school.night.tint.value[4].set(1.15, 0.1, 0.06),
    off: (g) => g.school.night.tint.value[4].set(1, 1, 1),
  },
  {
    id: 'lamps_extra',
    level: 2,
    on: (g) => {
      g.school.night.lamp.value[3] = 1;
    },
    off: (g) => {
      g.school.night.lamp.value[3] = 0;
    },
  },
  {
    id: 'lamps_gone',
    level: 1,
    on: (g) => {
      for (const i of [2, 4, 6]) g.school.night.lamp.value[i] = 0;
    },
    off: (g) => {
      for (const i of [2, 4, 6]) g.school.night.lamp.value[i] = 1;
    },
  },
  {
    id: 'lamp_flicker',
    level: 2,
    on: () => undefined,
    off: (g) => {
      g.school.night.lamp.value[6] = 1;
    },
    tick: (g) => {
      const t = g.time;
      g.school.night.lamp.value[6] = Math.sin(t * 31) + Math.sin(t * 17.3) + Math.sin(t * 5.1) > 0.4 ? 1 : 0.12;
    },
  },
  {
    id: 'sign_moved',
    level: 2,
    on: (g) => {
      g.looseSign.visible = true;
    },
    off: (g) => {
      g.looseSign.visible = false;
    },
  },
  {
    id: 'door_203',
    level: 2,
    on: (g) => {
      const d = door(g, -11.65, 1.6);
      if (d) d.open = true;
      g.school.openRoom = 203;
    },
    off: (g) => {
      const d = door(g, -11.65, 1.6);
      if (d) d.open = false;
      g.school.openRoom = null;
    },
  },
  {
    id: 'girl_end',
    level: 2,
    on: (g) => g.showGirl(true),
    off: (g) => g.showGirl(false),
  },
];

/** What comes next: nothing changed, or a change this run hasn't shown yet. */
export function pickChange(seen: string[], count: number, plainStreak: number, rnd = Math.random): Change | null {
  if (count === 0) return null;
  // about 7 in 10 corridors are changed, and never more than two plain ones in a row
  if (plainStreak < 2 && rnd() < 0.32) return null;
  const left = CORRIDOR.filter((c) => !seen.includes(c.id));
  if (!left.length) return null;
  const easy = count < 3 ? left.filter((c) => c.level < 3) : left;
  const pool = easy.length ? easy : left;
  return pool[Math.floor(rnd() * pool.length)];
}
