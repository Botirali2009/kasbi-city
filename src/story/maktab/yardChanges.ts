import { flip, near, sound, thing, type Change } from './changes';
import type { MaktabGame } from './MaktabGame';
import { SPRINKLER } from './yard';

let t = 0;
const start = () => (t = 0);

/** Everything that can be different in the front yard. */
export const YARD: Change[] = [
  { id: 'h_flag_up', level: 2, on: (g) => g.yard.setFlag(0), off: (g) => g.yard.setFlag(null), tick: (g, dt) => g.yard.setFlag(dt) },
  flip('h_lamp_off', 3, (g, normal) => g.school.night.setYard(0, normal ? undefined : 0)),
  flip('h_stage_done', 2, (g, normal) => {
    g.yard.half.visible = normal;
    g.yard.done.visible = !normal;
  }),
  thing('h_two_cats', 3, (g) => g.yard.cats?.[1].root ?? null, { ready: (g) => !!g.yard.cats }),
  flip('h_bench_moved', 3, (g, normal) => g.yard.setBench(!normal)),
  flip('h_windows_lit', 1, (g, normal) => (g.school.night.panes.value = normal ? 0 : 1)),
  thing('h_yellow_leaves', 3, (g) => g.yard.leaves, { tick: (g, dt) => g.yard.fall((t += dt)) }),
  flip('h_gate_open', 2, (g, normal) => g.yard.setGate(normal)),
  { id: 'h_canopy_color', level: 2, on: start, off: (g) => g.yard.setCanopy(null), tick: (g, dt) => g.yard.setCanopy((t += dt)) },
  thing('h_extra_pole', 3, (g) => g.yard.pole, {}, [-9, 17.9, -8.2, 18.7, 0, 4]),
  flip('h_tree_gone', 3, (g, normal) => g.yard.setTree(normal)),
  thing('h_sprinkler', 2, (g) => g.yard.drops, {
    off: (g: MaktabGame) => {
      g.yard.drops.visible = false;
      sound(g, 'tap', 0);
    },
    tick: (g, dt) => {
      g.yard.spray((t += dt));
      sound(g, 'tap', g.outside ? 0.8 * near(g, SPRINKLER, 26) : 0);
    },
  }),
];
