import * as THREE from 'three';
import type { ModuleHandle, SharedMaterials } from './corridorModule';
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
  const c = m.clues;
  c.photo.material = c.photoNormal;
  c.locker.visible = false;
  c.chalk.visible = false;
  c.musicGlow.visible = false;
  c.phone.visible = false;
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
  { id: 'extinguisher_blue', apply: (m) => m.extinguisherBody.color.setHex(0x1f56c4) },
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
  { id: 'clue_locker', from: 2, apply: (m) => (m.clues.locker.visible = true) },
  {
    id: 'clue_music',
    from: 3,
    apply: (m, _x, st) => {
      // the door stays shut: lamp light under it and the music box behind it
      m.clues.musicGlow.visible = true;
      st.musicBox = true;
    },
  },
  { id: 'clue_chalk', from: 5, apply: (m) => (m.clues.chalk.visible = true) },
  {
    id: 'clue_phone',
    from: 6,
    apply: (m, _x, st) => {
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
}

export const tmpV = new THREE.Vector3();
export const BENCH_BASE_X = (DOOR_X[3] + DOOR_X[4]) / 2;
export const FIGURE_VANISH_X = LC - 14;
