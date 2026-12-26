import * as THREE from 'three';
import { CLUE_POS, type ModuleHandle, type SharedMaterials } from './corridorModule';
import { DOOR_X, LC } from './layout';

/** Per-loop flags read by the game's update loop. */
export interface LoopState {
  clockDir: number;
  portraitWatch: boolean;
  flickerIdx: number;
  benchFloat: boolean;
  coolerGurgle: boolean;
  figureVanish: boolean;
  echoSteps: boolean;
  creepDoor: number;
  bellOnce: boolean;
  lightsColor: number | null;
  lightsOff: number[];
  /** Clue sounds: the music box in room 203, the phone on the floor. */
  musicBox: boolean;
  floorPhone: boolean;
  /** The corner camera turns to follow you. */
  camWatch: boolean;
  /** Someone stands in the yard below, looking up at the windows. */
  yardFigure: boolean;
}

export function normalLoopState(): LoopState {
  return {
    clockDir: 1,
    portraitWatch: false,
    flickerIdx: -1,
    benchFloat: false,
    coolerGurgle: false,
    figureVanish: false,
    echoSteps: false,
    creepDoor: -1,
    bellOnce: false,
    lightsColor: null,
    lightsOff: [],
    musicBox: false,
    floorPhone: false,
    camWatch: false,
    yardFigure: false,
  };
}

export const NORMAL_LIGHT = 0xf2f6ff;

/** Put a module back to its normal look. */
export function resetModule(m: ModuleHandle, mats: SharedMaterials): void {
  m.doors.forEach((d) => {
    d.plate.set(d.number);
    d.pivot.rotation.y = 0;
  });
  m.extraDoor.visible = false;
  m.portrait.rotation.set(0, 0, 0);
  m.bench.position.y = 0;
  m.cooler.puddle.visible = false;
  m.cooler.waterLevel.scale.y = 0.18;
  m.cooler.waterLevel.position.y = 1.16;
  m.extinguisherBody.color.setHex(0xb21d17);
  m.boardPapers.forEach((p, i) => (p.material = mats.papers[i]));
  m.windows.forEach((w) => (w.material = w.userData.base ?? mats.nightGlass));
  m.footprints.visible = false;
  m.handprints.visible = false;
  m.figure.visible = false;
  m.doorShadow.visible = false;
  m.bin.rotation.set(0, 0, 0);
  m.bin.position.y = 0;
  m.lightPanels.forEach((p) => {
    p.emissive.setHex(NORMAL_LIGHT);
    p.emissiveIntensity = 1.5;
  });
  const s = m.small;
  s.plants.forEach((p) => {
    p.visible = true;
    p.scale.setScalar(1);
  });
  s.switches.forEach((w) => {
    w.visible = true;
    w.position.y = 1.35;
  });
  s.radiators.forEach((r) => (r.visible = true));
  s.exitSigns.forEach((e) => (e.rotation.z = 0));
  s.dome.visible = true;
  s.camHead.rotation.copy(s.camHead.userData.base as THREE.Euler);
  s.camLed.emissiveIntensity = 0.25;
  s.lockerTop.visible = false;
  s.extraBin.visible = false;
  s.clock.rotation.z = 0;
  s.cabinet.visible = true;
  m.bench.rotation.y = 0;
  m.bin.visible = true;
  m.bin.position.x = DOOR_X[0] - 1.1;
  m.cooler.group.visible = true;
  m.extinguisherBody.color.setHex(0xb21d17);
  const c = m.clues;
  c.photo.material = c.photoNormal;
  c.locker.visible = false;
  c.chalk.visible = false;
  c.musicGlow.visible = false;
  c.phone.visible = false;
  // her traces turn up in a different spot each time
  c.musicGlow.position.x = 0;
  CLUE_POS.music.x = DOOR_X[2];
  c.chalk.position.copy(c.chalk.userData.base as THREE.Vector3);
  c.chalk.scale.setScalar(1);
  c.locker.children[2].rotation.y = -1.75;
}

export interface Anomaly {
  id: string;
  apply(m: ModuleHandle, mats: SharedMaterials, st: LoopState): void;
}

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export const ANOMALIES: Anomaly[] = [
  { id: 'clock_backward', apply: (_m, _x, st) => (st.clockDir = -6) },
  {
    id: 'room_number',
    apply: (m) => {
      const d = pick(m.doors.slice(1));
      d.plate.set(d.number.split('').reverse().join(''));
    },
  },
  { id: 'portrait_flipped', apply: (m) => (m.portrait.rotation.z = Math.PI) },
  { id: 'portrait_watches', apply: (_m, _x, st) => (st.portraitWatch = true) },
  { id: 'lights_red', apply: (_m, _x, st) => (st.lightsColor = 0xff3a2a) },
  { id: 'light_flicker', apply: (_m, _x, st) => (st.flickerIdx = 1 + Math.floor(Math.random() * 3)) },
  { id: 'lights_off_end', apply: (_m, _x, st) => (st.lightsOff = [3, 4]) },
  {
    id: 'door_open',
    apply: (m, _x, st) => {
      const i = 1 + Math.floor(Math.random() * 3);
      m.doors[i].pivot.rotation.y = -1.1;
      st.creepDoor = i;
    },
  },
  { id: 'extra_door', apply: (m) => (m.extraDoor.visible = true) },
  { id: 'bench_float', apply: (_m, _x, st) => (st.benchFloat = true) },
  {
    id: 'cooler_overflow',
    apply: (m, _x, st) => {
      m.cooler.puddle.visible = true;
      m.cooler.waterLevel.scale.y = 0.34;
      st.coolerGurgle = true;
    },
  },
  {
    id: 'figure_end',
    apply: (m, _x, st) => {
      m.figure.visible = true;
      st.figureVanish = true;
    },
  },
  { id: 'echo_steps', apply: (_m, _x, st) => (st.echoSteps = true) },
  { id: 'window_day', apply: (m, mats) => (m.windows[2].material = mats.dayGlass) },
  { id: 'board_eyes', apply: (m, mats) => m.boardPapers.forEach((p) => (p.material = mats.scaryPaper)) },
  { id: 'handprints', apply: (m) => (m.handprints.visible = true) },
  { id: 'extinguisher_color', apply: (m) => m.extinguisherBody.color.setHex(pick([0x1f56c4, 0xd9b21c, 0x2e8a3c, 0x222222])) },
  { id: 'footprints', apply: (m) => (m.footprints.visible = true) },
  { id: 'door_shadow', apply: (m) => (m.doorShadow.visible = true) },
  {
    id: 'bin_flipped',
    apply: (m) => {
      m.bin.rotation.x = Math.PI;
      m.bin.position.y = 0.5;
    },
  },
  { id: 'bell_rings', apply: (_m, _x, st) => (st.bellOnce = true) },

  // ---- small ones: easy to walk past
  { id: 'cctv_watch', apply: (_m, _x, st) => (st.camWatch = true) },
  { id: 'cctv_led', apply: (m) => (m.small.camLed.emissiveIntensity = 6) },
  { id: 'cctv_dome_gone', apply: (m) => (m.small.dome.visible = false) },
  { id: 'plant_gone', apply: (m) => (pick(m.small.plants).visible = false) },
  { id: 'plant_small', apply: (m) => pick(m.small.plants).scale.setScalar(0.6) },
  { id: 'switch_high', apply: (m) => (pick(m.small.switches).position.y = 1.9) },
  { id: 'switch_low', apply: (m) => (pick(m.small.switches).position.y = 0.55) },
  { id: 'switch_gone', apply: (m) => (pick(m.small.switches).visible = false) },
  { id: 'locker_top', apply: (m) => (m.small.lockerTop.visible = true) },
  { id: 'bin_extra', apply: (m) => (m.small.extraBin.visible = true) },
  { id: 'bin_gone', apply: (m) => (m.bin.visible = false) },
  { id: 'bin_moved', apply: (m) => (m.bin.position.x = DOOR_X[0] + 1.25) },
  { id: 'cabinet_gone', apply: (m) => (m.small.cabinet.visible = false) },
  { id: 'yard_figure', apply: (_m, _x, st) => (st.yardFigure = true) },
  { id: 'exit_upside_down', apply: (m) => (pick(m.small.exitSigns).rotation.z = Math.PI) },
  { id: 'radiator_gone', apply: (m) => (pick(m.small.radiators).visible = false) },
  { id: 'clock_stopped', apply: (_m, _x, st) => (st.clockDir = 0) },
  { id: 'clock_fast', apply: (_m, _x, st) => (st.clockDir = 45) },
  { id: 'clock_tilted', apply: (m) => (m.small.clock.rotation.z = pick([-0.4, 0.4])) },
  {
    id: 'plates_swapped',
    apply: (m) => {
      const i = 1 + Math.floor(Math.random() * 3);
      m.doors[i].plate.set(m.doors[i + 1].number);
      m.doors[i + 1].plate.set(m.doors[i].number);
    },
  },
  { id: 'portrait_tilted', apply: (m) => (m.portrait.rotation.z = pick([-0.14, 0.14])) },
  { id: 'bench_turned', apply: (m) => (m.bench.rotation.y = pick([-0.3, 0.3])) },
  { id: 'cooler_gone', apply: (m) => (m.cooler.group.visible = false) },
  { id: 'one_light_off', apply: (_m, _x, st) => (st.lightsOff = [1 + Math.floor(Math.random() * 3)]) },
];

/**
 * The missing classmate's traces. Each is an anomaly too (turn back when you see it), and each one
 * shows up only from a given count on, so her story comes out in order.
 */
export interface Clue extends Anomaly {
  from: number;
}

export const CLUES: Clue[] = [
  { id: 'clue_photo', from: 1, apply: (m) => (m.clues.photo.material = m.clues.photoBlur) },
  {
    id: 'clue_locker',
    from: 1,
    apply: (m) => {
      m.clues.locker.visible = true;
      // the door stands only a little open: the blue scarf shows in the gap
      m.clues.locker.children[2].rotation.y = pick([-0.45, -0.6, -0.8]);
    },
  },
  {
    id: 'clue_music',
    from: 1,
    apply: (m, _x, st) => {
      // a shut door with lamp light under it and the music box behind it: 203, 204 or 205
      const i = pick([2, 3, 4]);
      m.clues.musicGlow.position.x = DOOR_X[i] - DOOR_X[2];
      CLUE_POS.music.x = DOOR_X[i];
      m.clues.musicGlow.visible = true;
      st.musicBox = true;
    },
  },
  {
    id: 'clue_chalk',
    from: 1,
    apply: (m) => {
      const ch = m.clues.chalk;
      // smaller, lower, a little to one side: written by hand, not a poster
      ch.scale.setScalar(0.62);
      ch.position.x += (Math.random() - 0.5) * 0.9;
      ch.position.y = 1.05 + Math.random() * 0.45;
      ch.visible = true;
    },
  },
  {
    id: 'clue_phone',
    from: 1,
    apply: (m, _x, st) => {
      // anywhere on the floor along the corridor
      CLUE_POS.phone.set(3 + Math.random() * 24, 0.05, (Math.random() - 0.5) * 1.6);
      m.clues.phone.position.copy(CLUE_POS.phone).setY(0.005);
      m.clues.phone.rotation.y = Math.random() * Math.PI * 2;
      m.clues.phone.visible = true;
      st.floorPhone = true;
    },
  },
];

/** Shuffle bag so every anomaly shows up before any repeats. */
export class AnomalyBag {
  private bag: Anomaly[] = [];
  private last: string | null = null;
  next(): Anomaly {
    if (this.bag.length === 0) {
      this.bag = [...ANOMALIES].sort(() => Math.random() - 0.5);
      if (this.bag[this.bag.length - 1].id === this.last) this.bag.unshift(this.bag.pop()!);
    }
    const a = this.bag.pop()!;
    this.last = a.id;
    return a;
  }

  /** Later in the night the changes get small: only the quiet ones, so the last loops need a careful look. */
  nextSubtle(): Anomaly {
    for (let i = 0; i < ANOMALIES.length * 2; i++) {
      const a = this.next();
      if (SUBTLE.has(a.id)) return a;
    }
    return this.next();
  }
}

/** The changes you can walk past without noticing. */
export const SUBTLE = new Set([
  'clock_backward', 'room_number', 'portrait_watches', 'light_flicker', 'extinguisher_color', 'footprints', 'echo_steps',
  'cctv_watch', 'cctv_led', 'cctv_dome_gone', 'plant_gone', 'plant_small', 'switch_high', 'switch_low', 'switch_gone',
  'locker_top', 'bin_extra', 'bin_gone', 'bin_moved', 'cabinet_gone', 'yard_figure', 'exit_upside_down', 'radiator_gone',
  'clock_stopped', 'clock_fast', 'clock_tilted', 'plates_swapped', 'portrait_tilted', 'bench_turned', 'cooler_gone', 'one_light_off',
]);

export const tmpV = new THREE.Vector3();
export const BENCH_BASE_X = (DOOR_X[3] + DOOR_X[4]) / 2;
export const FIGURE_VANISH_X = LC - 14;
