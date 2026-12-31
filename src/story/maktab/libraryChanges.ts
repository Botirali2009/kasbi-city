import { gone, matOf, none, real, thing, tint, type Change, type Level } from './changes';
import { F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { BANKER } from './night';

const flip = (id: string, level: Level, set: (g: MaktabGame, normal: boolean) => void): Change => ({ id, level, on: (g) => set(g, false), off: (g) => set(g, true) });

let wait = 0;

/** Everything that can be different in the library. */
export const LIBRARY: Change[] = [
  real('l_spines_in', 2, ['bookRow'], (o, g) => {
    for (const k of o.children) {
      tint(g, k, 0xe6dcc3, false, true);
      (k as unknown as { instanceColor: unknown }).instanceColor = null;
      matOf(k).needsUpdate = true;
    }
  }),
  { id: 'l_globe_spin', level: 1, on: none, off: (g) => g.library.turnGlobe(null), tick: (g, dt) => g.library.turnGlobe(dt * 1.6) },
  flip('l_lamp_on', 2, (g, normal) => {
    g.library.setDeskLamp(!normal);
    g.school.night.setRoom(BANKER, normal ? 0 : 0.2);
  }),
  flip('l_lamps_out', 2, (g, normal) => {
    g.library.setTableLamps(normal);
    for (const i of [6, 7]) g.school.night.setRoom(i, normal ? undefined : 0);
  }),
  thing('l_book_floor', 2, (g) => g.library.openBook),
  real('l_chairs_out', 2, ['chair1', 'chair2', 'chair3', 'chair4', 'chair5'], (o, _g, i) => {
    o.position.z += 0.42 + (i % 2) * 0.1;
    o.rotation.y = [0.5, -0.25, 0.35, -0.6, 0.2][i];
  }),
  thing('l_kiosk_on', 2, (g) => g.library.screen),
  flip('l_portraits_swap', 3, (g) => {
    const [a, , c] = g.library.portraits;
    [a.position.x, c.position.x] = [c.position.x, a.position.x];
  }),
  flip('l_portrait_gone', 3, (g, normal) => {
    g.library.portraits[2].visible = normal;
    g.library.mark.visible = !normal;
  }),
  flip('l_sign_talk', 2, (g, normal) => g.library.setSign(normal)),
  thing('l_stamp_fresh', 3, (g) => g.library.stampPaper),
  gone('l_shelf_gap', 3, 'bookGap'),
  flip('l_cart_moved', 3, (g, normal) => g.library.setCart(normal)),
  {
    id: 'l_page_turn',
    level: 2,
    on: () => (wait = 2.5),
    off: none,
    tick: (g, dt) => {
      if (g.pos.x > -49.2 || Math.abs(g.pos.y - F2) > 0.3 || (wait -= dt) > 0) return;
      wait = 3.4 + (g.time % 2.1);
      // somebody reads behind the shelves
      const dx = -59.5 - g.pos.x;
      const dz = -16.5 - g.pos.z;
      const side = dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw);
      g.audio.play('page', { vol: 0.55, pan: Math.max(-0.9, Math.min(0.9, side / 6)), rate: 0.94 });
    },
  },
  { id: 'l_clock_gone', level: 3, on: (g) => (g.clocks.library.visible = false), off: (g) => g.clocks.reset() },
  thing('l_title_meta', 2, (g) => g.library.titleBook),
  flip('l_ladder_moved', 3, (g, normal) => g.library.setLadder(normal)),
  thing('l_cart_book', 2, (g) => g.library.cartBook),
];
