import { FRIDGE_AT, TAP } from './canteen';
import { flip, near, none, sound, thing, type Change } from './changes';
import { F1 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { FRIDGE, KITCHEN } from './night';

/** Heard only down in the canteen. */
const here = (g: MaktabGame, at: { x: number; z: number }, reach: number) => (g.pos.x > -33.5 || g.pos.y > F1 + 2.6 || g.outside ? 0 : near(g, at, reach));

let t = 0;

/** Everything that can be different in the canteen. */
export const CANTEEN: Change[] = [
  flip('o_chair_floor', 2, (g, normal) => g.canteen.setChairs(normal ? 'up' : 'one')),
  flip('o_table_set', 1, (g, normal) => g.canteen.setChairs(normal ? 'up' : 'down')),
  {
    id: 'o_kettle_steam',
    level: 3,
    on: () => (t = 0),
    off: (g) => g.canteen.setSteam(null),
    tick: (g, dt) => g.canteen.setSteam((t += dt)),
    ready: (g) => g.canteen.ready,
  },
  flip('o_menu_none', 2, (g, normal) => g.canteen.setMenu(normal)),
  thing('o_tap_running', 2, (g) => g.canteen.water, {
    off: (g) => {
      g.canteen.water.visible = false;
      sound(g, 'tap', 0);
    },
    tick: (g, dt) => {
      g.canteen.flow((t += dt));
      sound(g, 'tap', 0.9 * here(g, TAP, 21));
    },
  }),
  flip('o_lid_open', 2, (g, normal) => g.canteen.setLid(normal)),
  flip('o_plates_lean', 3, (g, normal) => g.canteen.setPlates(normal)),
  flip('o_fridge_silent', 2, (g, normal) => {
    g.fridgeOn = normal;
    g.canteen.setFridge(normal);
    g.school.night.setRoom(FRIDGE, normal ? undefined : 0);
  }),
  thing('o_bread', 3, (g) => g.canteen.loaf),
  { id: 'o_clock_back', level: 3, on: (g) => g.clocks.turnBack(true), off: (g) => g.clocks.turnBack(false), tick: none },
  flip('o_kitchen_light', 2, (g, normal) => {
    g.canteen.setKitchen(!normal);
    g.school.night.setRoom(KITCHEN, normal ? 0 : 1);
  }),
  thing('o_mud_steps', 1, (g) => g.canteen.prints),
];

/** The fridge hums as long as it is on. */
export const hum = (g: MaktabGame) => sound(g, 'fridge', g.fridgeOn ? 0.75 * here(g, FRIDGE_AT, 17) : 0);
