import * as THREE from 'three';
import type { Person } from '../navbatchi/people';
import { UNKNOWN_SMS } from '../navbatchi/story';
import type { Change } from './changes';
import { F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { A_ASLEEP_NOT, A_DOOR, A_PASS, A_SEEN, B_BACK, B_DARK, D_HEARD, D_THOUGHT, DILNOZA_OLD } from './script';

/**
 * The four big moments of chapter 1. Each comes once in a run, kept with the lines already told, so a mistake
 * never brings one back:
 *  A, loop 4:  Ergash aka walks the corridor and goes into 204. Nothing else is changed; going back is no mistake.
 *  B, loop 9:  in the library the lights of the whole floor go out. Only the telephone's lamp is left. Judged as usual.
 *  C, loop 13: in the empty 203 a sentence writes itself on the board. That is the change: the way is back.
 *  D, loop 17: on the stairs, a voice message from Dilnoza; then her name on the telephone turns into the unknown number.
 */
export const EVENT_AT = { A: 4, B: 9, C: 13, D: 17 } as const;
export type EventName = keyof typeof EVENT_AT;
/** Marks kept with the lines already told. */
export const EVENT_TOLD: Record<EventName, number> = { A: 110, B: 111, C: 112, D: 113 };

/** Doors he tries on his way, then the open door of 204. Corridor side of each door; which way the door faces. */
const ROUND: { x: number; z: number; face: number; try: boolean }[] = [
  { x: -11.65, z: 0.85, face: 0, try: true },
  { x: -7.95, z: -0.85, face: Math.PI, try: true },
  { x: 7.1, z: 0.8, face: 0, try: false },
];
const GUARD_SPEED = 0.95;
/** Inside 204, where the door hides him. */
const INSIDE: [number, number][] = [
  [7.1, 2.35],
  [7.75, 3.6],
];

// ---------------------------------------------------------------- pieces drawn for the events

function tex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The beam of his torch in the dusty dark, and the pool it leaves on the floor: drawn, so the lights of the scene stay as they are. */
function torchBeam(): THREE.Group {
  const g = new THREE.Group();
  const along = tex(16, 256, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    gr.addColorStop(0.92, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0.6)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 16, 256);
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.62, 2.6, 24, 1, true).translate(0, -1.3, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff0d2, alphaMap: along, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  // from the belt, pointing ahead and down
  beam.position.set(0.19, 0.93, 0.12);
  beam.rotation.x = -1.05;
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.2),
    new THREE.MeshBasicMaterial({
      color: 0xffe9c2,
      map: tex(128, 128, (c) => {
        const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)');
        gr.addColorStop(0.45, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, 128, 128);
      }),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0.15, 0.012, 2.1);
  g.add(beam, pool);
  g.visible = false;
  return g;
}

/** Hand-drawn capitals, as strokes in a box one high: x right, y down. */
const GLYPHS: Record<string, { w: number; s: number[][][] }> = {
  E: { w: 0.62, s: [[[0.62, 0], [0, 0.02], [0.02, 1], [0.64, 0.98]], [[0.02, 0.5], [0.5, 0.49]]] },
  R: { w: 0.68, s: [[[0, 1], [0, 0], [0.45, 0], [0.62, 0.1], [0.64, 0.3], [0.5, 0.46], [0.02, 0.5]], [[0.3, 0.5], [0.7, 1]]] },
  T: { w: 0.7, s: [[[0, 0.02], [0.72, 0]], [[0.36, 0.01], [0.37, 1]]] },
  A: { w: 0.74, s: [[[0, 1], [0.37, 0], [0.74, 1]], [[0.15, 0.62], [0.6, 0.6]]] },
  G: { w: 0.74, s: [[[0.7, 0.14], [0.52, 0], [0.24, 0.02], [0.04, 0.24], [0, 0.52], [0.06, 0.8], [0.28, 0.99], [0.56, 0.98], [0.74, 0.82], [0.74, 0.56], [0.42, 0.56]]] },
  K: { w: 0.66, s: [[[0, 0], [0.01, 1]], [[0.64, 0], [0.02, 0.6]], [[0.24, 0.44], [0.68, 1]]] },
  L: { w: 0.56, s: [[[0, 0], [0.01, 1], [0.58, 0.98]]] },
  M: { w: 0.86, s: [[[0, 1], [0.02, 0], [0.43, 0.62], [0.84, 0], [0.86, 1]]] },
  S: { w: 0.62, s: [[[0.6, 0.12], [0.42, 0], [0.16, 0.02], [0.02, 0.16], [0.04, 0.36], [0.24, 0.48], [0.44, 0.52], [0.62, 0.66], [0.62, 0.86], [0.46, 1], [0.18, 1], [0, 0.86]]] },
  I: { w: 0.12, s: [[[0.06, 0], [0.06, 1]]] },
  N: { w: 0.7, s: [[[0, 1], [0.01, 0], [0.68, 1], [0.7, 0]]] },
};

/** Strokes of the whole sentence on a 1024 x 608 screen, with the hand's wobble in them; long strokes take longer. */
function sentence(lines: string[]): { pts: [number, number][]; len: number }[] {
  const out: { pts: [number, number][]; len: number }[] = [];
  const H = 160;
  const jit = () => (Math.random() - 0.5) * 6;
  lines.forEach((word, row) => {
    const gap = 0.15;
    const width = [...word].reduce((n, ch) => n + (GLYPHS[ch]?.w ?? 0.5) + gap, -gap) * H;
    let x = (1024 - width) / 2 + (row ? 10 : -20);
    // the line climbs a little, as a hand writes when nobody holds it
    const y0 = 70 + row * 262;
    for (const ch of word) {
      const gl = GLYPHS[ch];
      if (!gl) continue;
      const k = 0.94 + Math.random() * 0.12;
      for (const s of gl.s) {
        const pts = s.map(([u, v]) => [x + u * H * k + jit() + v * 10, y0 + v * H * k + jit() - (x / 1024) * 20] as [number, number]);
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        out.push({ pts, len });
      }
      x += (gl.w + gap) * H;
    }
  });
  return out;
}

/**
 * The interactive board of 203 wakes up by itself in the dark: the blank page of its pen programme, and then a hand
 * nobody holds writes on it, stroke by stroke. It glows, so the room and the doorway take its cold light.
 */
/** The four marker strokes in pen.mp3, in seconds. */
const PEN: [number, number][] = [
  [0.05, 1.28],
  [1.37, 3.24],
  [3.33, 4.58],
  [4.67, 6.1],
];

class BoardWriting {
  readonly group = new THREE.Group();
  private ctx: CanvasRenderingContext2D;
  private map: THREE.CanvasTexture;
  private screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private spill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private strokes = sentence(['ERTAGA', 'KELMASIN']);
  private total = this.strokes.reduce((n, s) => n + s.len, 0);
  /** 0..1 of the ink laid so far. */
  done = 0;

  constructor() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 608;
    this.ctx = c.getContext('2d')!;
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    // over the screen of the smartboard on the front wall of 203 (x0 of the room, facing the desks)
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.02), new THREE.MeshBasicMaterial({ map: this.map, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.screen.position.set(-12.562, F2 + 1.5, 5.77);
    this.screen.rotation.y = Math.PI / 2;
    // its light on the floor and on the wall by the door, where you can see it from the corridor
    const glow = tex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0.85)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    });
    this.spill = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.0),
      new THREE.MeshBasicMaterial({ map: glow, color: 0xbfd6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.spill.rotation.x = -Math.PI / 2;
    this.spill.position.set(-11.2, F2 + 0.012, 5.2);
    this.group.add(this.screen, this.spill);
    this.group.visible = false;
  }

  reset(): void {
    this.done = 0;
    this.light(0);
    this.page();
  }

  /** How bright the screen is, 0..1. */
  light(k: number): void {
    this.screen.material.color.setScalar(0.78 * k);
    this.spill.material.opacity = 0.2 * k;
  }

  /** The blank page of the pen programme, with its faint grid. */
  private page() {
    const c = this.ctx;
    c.fillStyle = '#eef2f6';
    c.fillRect(0, 0, 1024, 608);
    c.strokeStyle = 'rgba(70,110,160,0.08)';
    c.lineWidth = 2;
    for (let x = 32; x < 1024; x += 64) c.strokeRect(x, -2, 0, 612);
    for (let y = 32; y < 608; y += 64) c.strokeRect(-2, y, 1028, 0);
    this.map.needsUpdate = true;
  }

  /** Lay ink up to `k` of the whole; returns how many strokes have been started. */
  draw(k: number): number {
    this.done = k;
    this.page();
    const c = this.ctx;
    c.lineCap = c.lineJoin = 'round';
    let left = k * this.total;
    let started = 0;
    for (const s of this.strokes) {
      if (left <= 0) break;
      started++;
      // the pen of the board: a soft edge under a sharp dark line
      for (const [w, col] of [[24, 'rgba(30,38,60,0.35)'], [16, 'rgba(12,16,28,0.95)']] as const) {
        c.lineWidth = w;
        c.strokeStyle = col;
        c.beginPath();
        c.moveTo(s.pts[0][0], s.pts[0][1]);
        let rest = left;
        for (let i = 1; i < s.pts.length && rest > 0; i++) {
          const [ax, ay] = s.pts[i - 1];
          const [bx, by] = s.pts[i];
          const d = Math.hypot(bx - ax, by - ay);
          const t = Math.min(1, rest / d);
          c.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t);
          rest -= d;
        }
        c.stroke();
      }
      left -= s.len;
    }
    this.map.needsUpdate = true;
    return started;
  }
}

// ---------------------------------------------------------------- the events

type GuardState = 'off' | 'walk' | 'try' | 'wait' | 'enter' | 'gone';

export class Events {
  readonly group = new THREE.Group();
  private beam = torchBeam();
  private writing = new BoardWriting();

  // A
  private g = 'off' as GuardState;
  private stop = 0;
  private waitT = 0;
  private said = 0;
  private insideAt = 0;
  private closeT = -1;
  /** Going back in this loop is no mistake. */
  spares = false;

  // B
  private bArmed = false;
  /** The lights of the floor are out. */
  dark = false;
  private lightsT = -1;
  private girlDue = false;
  private girlOn = 0;

  // C
  private cT = -1;
  /** Seconds since the board woke up. */
  private cWake = -1;
  private cStroke = 0;

  // D
  private dT = -1;
  private dPlayed = -1;

  /** The SMS of loop 5 came at this time. */
  smsAt = '';

  constructor() {
    this.group.add(this.writing.group);
  }

  /** The guard is being walked by an event, not sitting at his desk. */
  get guardBusy() {
    return this.g !== 'off';
  }

  /** Something is going on that the noises of the house keep out of the way of. */
  get busy() {
    return this.g === 'walk' || this.g === 'try' || this.g === 'wait' || this.g === 'enter' || this.cT >= 0 || this.dT >= 0 || this.lightsT >= 0;
  }

  /** Loop 9 is waiting for you in the library. */
  get lightsDue() {
    return this.bArmed;
  }

  /** The tubes are coming back on. */
  get flickering() {
    return this.lightsT >= 0;
  }

  attachBeam(guard: Person): void {
    guard.root.add(this.beam);
  }

  reset(game: MaktabGame): void {
    this.endGuard(game);
    this.bArmed = false;
    this.girlDue = false;
    this.girlOn = 0;
    if (this.dark || this.lightsT >= 0) this.lightsOn(game, false);
    this.cT = -1;
    this.writing.group.visible = false;
    this.dT = -1;
  }

  /** A loop begins, just judged right: does one of the events belong to it? Returns the change the loop must have, or undefined. */
  begin(game: MaktabGame, count: number): Change | null | undefined {
    const due = (e: EventName) => count === EVENT_AT[e] && !game.told.includes(EVENT_TOLD[e]);
    if (due('A')) {
      this.startGuard(game);
      return null;
    }
    if (due('B') && game.route === 'L') {
      this.bArmed = true;
      return undefined;
    }
    if (due('C') && game.route === 'K') return this.boardChange;
    if (due('D')) {
      game.told.push(EVENT_TOLD.D);
      this.dT = 0;
      this.dPlayed = -1;
      return undefined;
    }
    return undefined;
  }

  /** A loop ends on the landing, before it is judged. */
  end(game: MaktabGame): void {
    if (this.g !== 'off') this.endGuard(game);
    this.bArmed = false;
    if (this.dark) {
      this.dark = false;
      this.lightsT = 0;
    }
  }

  /** Change that the empty corridor of loop 9 can have: somebody standing at the end of it, in the beam of the telephone. */
  figureChange(): Change {
    return {
      id: 'b_figure',
      level: 2,
      on: () => {
        this.girlDue = true;
        this.girlOn = 0;
      },
      off: (g) => {
        this.girlDue = false;
        if (this.girlOn > 0) g.showGirl(false);
        this.girlOn = 0;
      },
    };
  }

  /** Once: the sentence in 203. */
  readonly boardChange: Change = {
    id: 'c_board',
    level: 1,
    on: (g) => {
      if (!g.told.includes(EVENT_TOLD.C)) g.told.push(EVENT_TOLD.C);
      const d = g.school.shell.interactables.doorAt(-11.65, F2, 1.6);
      if (d) d.open = true;
      g.school.openRoom = 203;
      this.writing.reset();
      this.writing.group.visible = true;
      this.cT = -1;
      this.cWake = -1;
      this.cStroke = 0;
    },
    off: (g) => {
      const d = g.school.shell.interactables.doorAt(-11.65, F2, 1.6);
      if (d) d.open = false;
      g.school.openRoom = null;
      this.writing.group.visible = false;
      this.cT = -1;
    },
    tick: (g, dt) => this.updateBoard(g, dt),
  };

  update(game: MaktabGame, dt: number): void {
    this.updateGuard(game, dt);
    this.updateLights(game, dt);
    this.updateGirl(game, dt);
    this.updateMessage(game, dt);
  }

  // ---------------------------------------------------------------- A: the night round
  private startGuard(game: MaktabGame) {
    const p = game.guardPerson;
    if (!p) return;
    game.told.push(EVENT_TOLD.A);
    this.g = 'walk';
    this.stop = 0;
    this.said = 0;
    this.waitT = 0;
    this.closeT = -1;
    this.spares = true;
    // he is already in the middle of his round when you come down the stairs
    p.root.position.set(-19, F2, 0.35);
    p.root.rotation.y = Math.PI / 2;
    p.root.visible = true;
    p.lookAt(null);
    p.play('Walk', 0.2);
    this.beam.visible = true;
  }

  private endGuard(game: MaktabGame) {
    const was = this.g;
    this.g = 'off';
    this.spares = false;
    this.beam.visible = false;
    if (was !== 'off') game.guardHome();
    // the physics room is open again, and empty
    const lab = game.school.shell.interactables.doorAt(7.1, F2, 1.6);
    if (lab) lab.open = true;
  }

  private updateGuard(game: MaktabGame, dt: number) {
    if (this.g === 'off' || this.g === 'gone') return;
    const p = game.guardPerson;
    if (!p) return;
    const r = p.root;
    const me = game.pos;
    const far = Math.hypot(me.x - r.position.x, me.z - r.position.z);
    const onFloor = Math.abs(me.y - F2) < 0.6;
    // what he says as you meet, then what he says at the door
    if (onFloor && this.said === 0 && far < 7.5 && !game.talking) {
      this.said = 1;
      game.say(A_PASS);
    }
    if (this.said === 1 && !game.talking) this.said = 2;
    p.talking = !!game.currentLine && game.currentLine.who === 'guard' && game.currentLine.via === 'voice';
    p.lookAt(far < 5.5 && onFloor ? game.camera.position : null);

    const turnTo = (want: number, k = 4) => {
      const d = want - r.rotation.y;
      r.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-k * dt));
    };
    const walkTo = (x: number, z: number) => {
      const dx = x - r.position.x;
      const dz = z - r.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) return true;
      const s = Math.min(d, GUARD_SPEED * dt);
      r.position.x += (dx / d) * s;
      r.position.z += (dz / d) * s;
      turnTo(Math.atan2(dx, dz), 6);
      return false;
    };

    if (this.g === 'walk') {
      const t = ROUND[this.stop];
      p.play('Walk', 0.3);
      if (walkTo(t.x, t.z)) {
        p.play('Idle', 0.4);
        this.waitT = 0;
        this.g = t.try ? 'try' : 'wait';
        if (t.try) game.soundAt('lock', r.position.x, t.z * 1.9, 0.55, 1.15, 0.5);
      }
    } else if (this.g === 'try') {
      const t = ROUND[this.stop];
      turnTo(t.face);
      this.waitT += dt;
      if (this.waitT > 0.9 && this.waitT - dt <= 0.9) game.soundAt('lock', r.position.x, t.z * 1.9, 0.45, 0.95, 0.35);
      if (this.waitT > 2.1) {
        this.stop++;
        this.g = 'walk';
      }
    } else if (this.g === 'wait') {
      // at the open door of 204 he waits until you have come near, and has his say if he hasn't yet
      this.waitT += dt;
      const passed = me.x < r.position.x - 1;
      turnTo(far < 9 ? Math.atan2(me.x - r.position.x, me.z - r.position.z) : ROUND[2].face, 3);
      if (this.said === 0 && this.waitT > 1 && (far < 11 || passed || this.waitT > 22) && !game.talking) {
        this.said = 1;
        game.say(A_PASS);
      }
      if (this.said === 2 && !game.talking && this.waitT > 1.5) {
        game.say([A_DOOR]);
        this.g = 'enter';
        this.stop = 0;
        this.insideAt = 0;
      }
    } else if (this.g === 'enter') {
      const [x, z] = INSIDE[Math.min(this.stop, INSIDE.length - 1)];
      p.play('Walk', 0.3);
      if (walkTo(x, z) && this.stop < INSIDE.length - 1) this.stop++;
      this.insideAt += dt;
      if (this.closeT < 0 && r.position.z > 2.2) {
        this.closeT = 0;
        const lab = game.school.shell.interactables.doorAt(7.1, F2, 1.6);
        if (lab) lab.open = false;
        game.soundAt('door_close', 7.1, 1.6, 0.75, 1, 0.9);
      }
      if (this.closeT >= 0) {
        this.closeT += dt;
        if (this.closeT > 1.15) {
          game.soundAt('lock', 7.1, 1.6, 0.6, 1, 0.7);
          r.visible = false;
          this.beam.visible = false;
          this.g = 'gone';
        }
      }
    }
  }

  // ---------------------------------------------------------------- B: the lights go out
  private updateLights(game: MaktabGame, dt: number) {
    if (this.bArmed && !this.dark) {
      const p = game.pos;
      if (Math.abs(p.y - F2) < 0.4 && p.x < -49.2 && p.z < -12 && p.z > -21.5) {
        this.bArmed = false;
        game.told.push(EVENT_TOLD.B);
        this.dark = true;
        game.audio.play('breaker', { vol: 0.75, lowpass: 2400 });
        game.audio.setHum(0);
        game.blinkOut(0.08);
        // the telephone's lamp comes on by itself
        game.after(0.7, () => game.setTorch(true));
        game.after(2.1, () => game.say(B_DARK));
      }
    }
    if (this.lightsT < 0) return;
    // on the landing the tubes come back, stuttering, as a starter does
    this.lightsT += dt;
    const t = this.lightsT;
    const on = t > 0.25 && !(t > 0.42 && t < 0.56) && !(t > 0.7 && t < 0.78);
    game.school.night.power.value = on ? 1 : 0;
    if (t > 0.25 && t - dt <= 0.25) game.audio.play('breaker', { vol: 0.5, rate: 1.1, lowpass: 2000 });
    if (t > 0.8) {
      this.lightsOn(game, true);
    }
  }

  private lightsOn(game: MaktabGame, tell: boolean) {
    this.dark = false;
    this.lightsT = -1;
    game.audio.setHum(1);
    game.school.night.power.value = 1;
    if (tell) game.after(1.6, () => game.whenQuiet(() => game.say(B_BACK)));
  }

  /** The figure of `b_figure`: only in the dark, at the far end of the corridor, as you come back from the library. */
  private updateGirl(game: MaktabGame, dt: number) {
    if (!this.girlDue) return;
    const p = game.pos;
    const east = -Math.sin(game.yaw) > 0.8;
    if (this.girlOn === 0 && this.dark && Math.abs(p.y - F2) < 0.3 && p.x > -37 && p.x < -30 && Math.abs(p.z) < 1.6 && east) {
      this.girlOn = 0.001;
      game.showGirlAt(-17.5, -0.55, -Math.PI / 2, 9);
    }
    if (this.girlOn > 0) {
      // a moment in the beam, then nobody
      if (game.inView(-17.5, F2 + 1, -0.55)) this.girlOn += dt;
      if (this.girlOn > 0.85) {
        game.showGirl(false);
        game.blinkOut(0.25);
        this.girlDue = false;
      }
    }
  }

  // ---------------------------------------------------------------- C: the board of 203
  private updateBoard(game: MaktabGame, dt: number) {
    const p = game.pos;
    const onFloor = Math.abs(p.y - F2) < 0.3 && Math.abs(p.z) < 1.64;
    // the board wakes as you come near the open door: its light falls out into the corridor
    if (this.cWake < 0) {
      if (onFloor && Math.hypot(p.x + 11.65, p.z - 1.6) < 9.5) {
        this.cWake = 0;
        game.soundAt('intercom_click', -12.4, 5.8, 0.5, 0.62, undefined, 2600);
      }
      return;
    }
    if (this.cWake < 1.2) {
      this.cWake += dt;
      // the backlight stutters on
      const t = this.cWake;
      this.writing.light(t < 0.12 ? 0.25 : t < 0.3 ? 0.05 : t < 0.5 ? 0.6 : Math.min(1, 0.6 + (t - 0.5)));
    }
    if (this.cT < 0) {
      if (game.writingDone) return;
      // you stand at the door and the screen is before you
      if (onFloor && p.x > -12.9 && p.x < -9.9 && game.inView(-12.56, F2 + 1.5, 5.77)) {
        this.cT = 0;
        this.cStroke = 0;
      }
      return;
    }
    this.cT += dt;
    // a second of nothing, then the pen: quick where the letters are short, slower on the long ones
    const k = THREE.MathUtils.clamp((this.cT - 1.1) / 6.2, 0, 1);
    const started = k > 0 ? this.writing.draw(k) : 0;
    while (this.cStroke < started) {
      this.cStroke++;
      // a marker squeaking on the board, a short piece of one of its four strokes each time;
      // it comes from the back of the room, not from the board
      const [a, b] = PEN[Math.floor(Math.random() * PEN.length)];
      const len = 0.2 + Math.random() * 0.25;
      game.soundAt('pen', -7.2, 6.4, 0.55 + Math.random() * 0.15, 0.94 + Math.random() * 0.12, len, undefined, a + Math.random() * Math.max(0, b - a - len));
    }
    if (k >= 1) {
      this.cT = -1;
      game.writingDone = true;
    }
  }

  /** What the player thinks once the loop of the board is judged. */
  boardThought(game: MaktabGame): boolean {
    if (!game.writingDone || game.told.includes(EVENT_TOLD.C + 100)) return false;
    game.told.push(EVENT_TOLD.C + 100);
    return true;
  }

  // ---------------------------------------------------------------- D: her voice message
  private updateMessage(game: MaktabGame, dt: number) {
    if (this.dT < 0) return;
    const prev = this.dT;
    this.dT += dt;
    const t = this.dT;
    const at = (s: number) => t >= s && prev < s;
    const time = game.clockNow();
    const old = DILNOZA_OLD.map((m) => ({ ...m }));
    const voice = { me: false, text: '', time: 'Hozir', voice: 3 };
    // on the landing, after the corridor has been judged
    if (at(2.8)) {
      game.audio.phoneVibrate();
      game.after(0.45, () => game.audio.phoneVibrate());
      game.setPhone({ mode: 'thread', who: 'dilnoza', time, msgs: [...old, voice], play: 0 });
    }
    if (at(4.6)) {
      game.audio.play('static_long', { vol: 0.32, duration: 3.1, lowpass: 1700 });
      game.say([D_HEARD]);
    }
    // the played part of the message moves in small steps: no new picture of the phone in every frame
    const played = Math.round(THREE.MathUtils.clamp((t - 4.6) / 3.1, 0, 1) * 20) / 20;
    if (t > 4.6 && t < 8.2 && played !== this.dPlayed) {
      this.dPlayed = played;
      game.setPhone({ mode: 'thread', who: 'dilnoza', time, msgs: [...old, voice], play: played });
    }
    // her name goes, and with it everything she ever wrote; the morning message is all that is left
    if (at(9.4)) {
      game.audio.staticBurst(0.22);
      game.setPhone({ mode: 'thread', who: 'dilnoza', time, msgs: [...old, voice], play: 1, glitch: true });
    }
    if (at(10.1)) game.setPhone({ mode: 'thread', who: 'unknown', time, msgs: [{ me: false, text: UNKNOWN_SMS, time: this.smsAt || 'Bugun' }] });
    if (at(11.3)) game.say([D_THOUGHT]);
    if (at(15.5)) {
      game.setPhone(null);
      this.dT = -1;
    }
  }

  // ---------------------------------------------------------------- after A, at the desk again
  /** He has walked his round and not yet said he never left the desk. */
  roundUntold(game: MaktabGame): boolean {
    return game.told.includes(EVENT_TOLD.A) && !game.told.includes(EVENT_TOLD.A + 100);
  }

  /** After his round (on loop 5 with the SMS, or on the next walk): he says he never left his desk. */
  intercomAfterRound(game: MaktabGame) {
    return game.told.includes(EVENT_TOLD.A) && !game.told.includes(EVENT_TOLD.A + 100) ? (game.told.push(EVENT_TOLD.A + 100), [A_SEEN, A_ASLEEP_NOT]) : null;
  }

  /** Tests: play one event now, wherever you are. */
  debug(game: MaktabGame, e: EventName): void {
    game.told.splice(0, game.told.length, ...game.told.filter((n) => n !== EVENT_TOLD[e]));
    if (e === 'A') this.startGuard(game);
    if (e === 'B') {
      this.bArmed = true;
      game.forceChange(this.figureChange());
    }
    if (e === 'C') {
      game.writingDone = false;
      game.forceChange(this.boardChange);
    }
    if (e === 'D') {
      game.told.push(EVENT_TOLD.D);
      this.dT = 0;
      this.dPlayed = -1;
    }
  }
}
