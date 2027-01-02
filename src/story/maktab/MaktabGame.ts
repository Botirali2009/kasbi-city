import * as THREE from 'three';
import { NavbatchiAudio } from '../navbatchi/audio';
import { createGuard, createPlayerBody, createShadowGirl, type Person, type PlayerBody } from '../navbatchi/people';
import { BAG_LINES, CALL, CLASS_LIST, CLUE_THOUGHTS, LIST_THOUGHT, lineDur, MORNING_SMS, MORNING_THOUGHT, NOTE_THOUGHT, UNKNOWN_SMS, type Line, type PhoneState } from '../navbatchi/story';
import { isVoiced, voiceId } from '../navbatchi/voice';
import { ALL, pickChange, routeFor, type Change, type Room, type Route } from './anomalies';
import { sound } from './changes';
import { hum } from './canteenChanges';
import { Dread } from './dread';
import { Clocks } from './clocks';
import { Events, type EventName } from './events';
import { Things } from './things';
import { Traces } from './traces';
import { wetFloorSign } from './dressing';
import { drawnTextures, releaseKeptTextures } from '../../engine/pbrTextures';
import { saveTextures, textureKey } from '../../engine/textureCache';
import { BAG_AT, buildHome, DOOR_202, doorSpill, FINAL_THOUGHT, FULL_THOUGHT, HOME_AT, notesPicture, THIN_THOUGHT, type Home } from './finale';
import { balconyBanner, routeSigns, rulePlates, waySigns, wellWalls } from './signs';
import { checkpointFor, clearStory, loadStory, saveStory, TARGET, type StorySave } from './save';
import { C_THOUGHT, COUNT_LINES, HALL_BELLS, HALL_IN, HALL_SHUT, BREATH, CALL_AGAIN, CAT_LOOK, GYM_IN, GYM_WAY, CANTEEN_IN, CANTEEN_WAY, ELSEWHERE, LIBRARY_IN, LIBRARY_LIST, WEST_SHUT, YARD_GUARD, YARD_IN, YARD_WAY, MARK_LINE, MISTAKE_LINES, START, TRACE_TOLD, WAY_BACK } from './script';
import { EAST, SHAFT_DX, STOREY, WEST } from './shaft';
import { EYE, type Blocker } from './walker';
import { F1, F2, NightSchool } from './world';

export type Phase = 'loading' | 'ready' | 'playing' | 'paused' | 'finished';
export interface Joystick {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}

export interface MaktabCallbacks {
  onPhase: (p: Phase) => void;
  onProgress: (ratio: number) => void;
  onLine: (l: Line | null) => void;
  onPhone: (p: PhoneState) => void;
  onPhoneRect: (r: { x: number; y: number; w: number; h: number } | null) => void;
  onHand: () => void;
  onKey: (has: boolean) => void;
  onTorch: (on: boolean) => void;
  onJoystick: (j: Joystick | null) => void;
  /** Which way is which, shown the first time you stand at a side stair. */
  onGuide: (on: boolean) => void;
  /** A save point was reached. */
  onSaved: () => void;
  /** A trace is before the camera. */
  onCamera: (on: boolean) => void;
  /** All photographs so far; `fresh` was taken just now. */
  onPhotos: (all: Record<string, string>, fresh: string | null) => void;
}

export const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
const JOY_R = 56;
const WALK = 2.3;
const RUN = 3.9;
const TORCH = 1.5;

/** Ergash aka's place in his room off the lobby: on his feet at the end of his desk. */
const GUARD = new THREE.Vector3(-7.95, F1, 6.0);
/** Which way he looks when nobody is near: at the door from the lobby. */
const GUARD_RY = Math.atan2(-6.1 - GUARD.x, 2.25 - GUARD.z);
/** His chair behind the desk, under the window, facing the room. */
const CHAIR = new THREE.Vector3(-9.45, F1, 6.72);

/** Changes you find by ear. */
const SOUNDS = new Set(['echo_steps', 'bell_rings', 'l_page_turn', 'z_mic_breath', 'z_applause', 'o_tap_running', 'o_fridge_silent', 'h_sprinkler', 'g_ball_bounce', 'g_whistle']);
/** Kept with the lines already told: the breath behind you has been explained. */
const BREATH_TOLD = 100;
const ELSEWHERE_TOLD = 101;
const CALLED_AGAIN = 102;
const CAT_SEEN = 103;
const GUARD_ASKED = 104;
const TRACE_SEEN = 105;
const WRONG_WAY = 120;

/** The lit screen shines on the fingers that hold it; the beam of the torch passes them by. */
function glowArm(arm: THREE.Object3D) {
  const own = (m: THREE.Material) => {
    const c = m.clone() as THREE.MeshStandardMaterial;
    if (!c.emissive) return c;
    c.emissiveMap = c.map;
    c.emissive.set(0xb9c8e0);
    c.emissiveIntensity = 0.3;
    return c;
  };
  arm.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) m.material = Array.isArray(m.material) ? m.material.map(own) : own(m.material);
  });
}

export class MaktabGame {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 140);
  readonly school: NightSchool;
  readonly audio = new NavbatchiAudio();
  private dread = new Dread(this.audio);
  readonly pos = new THREE.Vector3(-1.5, F1, 4.0);
  readonly looseSign = wetFloorSign();
  readonly things = new Things();
  readonly traces = new Traces();
  /** The four big moments of the chapter. */
  readonly events = new Events();
  /** The sentence in 203 has been written in this run. */
  writingDone = false;
  /** The trace before the camera. */
  private target: ReturnType<Traces['update']> = null;
  private shooting = false;
  readonly clocks: Clocks;
  /** The drinks fridge of the canteen hums. */
  fridgeOn = true;
  /** Copies that live as long as one change. */
  readonly extra = new THREE.Group();
  private blocks: Blocker[] = [];
  route: Route = 'K';
  private rooms: Room[] = [];
  /** The room of this loop has been entered. */
  private through = false;
  private hinted = false;
  /** The librarian's list is still to be noticed. */
  private listDue = false;
  readonly redLed = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff1a08, emissiveIntensity: 3 });
  time = 0;
  private renderer: THREE.WebGLRenderer;
  private phase: Phase = 'loading';
  private raf = 0;
  private last = 0;
  private disposed = false;

  // player
  yaw = Math.PI / 2;
  pitch = -0.04;
  private eyeY = F1;
  private vx = 0;
  private vz = 0;
  private vy = 0;
  private bob = 0;
  private stepDist = 0;
  private keys = new Set<string>();
  private joy = { id: -1, sx: 0, sy: 0, x: 0, y: 0 };
  private look = { id: -1, x: 0, y: 0 };
  private lookSpeed = 1;
  private locked = true;
  private torch = new THREE.SpotLight(0xf2f5ff, 0, 18, 0.6, 0.9, 1);
  private torchOn = true;

  // loop
  count = 0;
  change: Change | null = null;
  private seen: string[] = [];
  /** Story lines and moments already told in this run, by count or mark. */
  told: number[] = [];
  private call = CALL;
  /** Came to the west stairs from the ground floor. */
  private below = false;
  private mistakes = 0;
  private playedBefore = 0;
  private startedAt = 0;
  private plain = 0;
  /** You stand on the second floor and the next side stair counts. */
  private armed = false;
  /** How far along the corridor you have been since you arrived. */
  private farX = Infinity;
  private inLoop = false;
  private guided = false;
  private blink = 0;

  // story
  private guard: Person | null = null;
  private guardKey: THREE.Object3D | null = null;
  private guardHand: THREE.Object3D | null = null;
  private keyT = -1;
  private hasKey = false;
  private girl: Person | null = null;
  private girlHolder = new THREE.Group();
  private girlT = -1;
  private girlNear = 17;
  private player: PlayerBody | null = null;
  private phoneUp = false;
  private raise = 0;
  private rectKey = '';
  private lines: Line[] = [];
  private line: Line | null = null;
  private lineT = 0;
  private lineDone: (() => void) | null = null;
  private foreArms: Record<string, THREE.Object3D | null> = {};
  private drawn: ReturnType<typeof drawnTextures> = null;
  /** How far the guard has nodded off in his chair, 0 awake to 1 asleep; `waking` once he has started up. */
  private doze = 0;
  private waking = false;
  private snore = 0;
  private dozeNear = 0;
  private selfieCam: THREE.PerspectiveCamera | null = null;
  /** The camera screen on the wall of the guard's room: four grey views of the school, drawn when you come near. */
  private monitorCanvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
  private monitorMap = Object.assign(new THREE.CanvasTexture(this.monitorCanvas), { colorSpace: THREE.SRGBColorSpace });
  private monitor = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.73), new THREE.MeshBasicMaterial({ map: this.monitorMap, color: 0x000000, toneMapped: false }));
  private monitorCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 90);
  private monitorT = -1;
  // ---- the end of the chapter: the last walk to 202, the room, the morning after
  private finale: 'none' | 'wait' | 'door' | 'morning' = 'none';
  private finT = 0;
  private finStep = 0;
  private finFrom = new THREE.Vector3();
  private spill = doorSpill();
  private roomLamp = new THREE.PointLight(0xffc890, 0, 7.5, 1.6);
  private home: Home | null = null;
  private alarm: AudioBufferSourceNode | null = null;
  private notes = '';
  private fullEnding = false;
  private fadeEl = document.createElement('div');
  private routeSigns = routeSigns(F2);
  private voiced = false;
  private sayToken = 0;
  private timers: { at: number; fn: () => void }[] = [];
  private ringT = -1;
  private callStart = -1;
  private chalk: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  /** Tests only: run the game faster than real time. */
  timeScale = 1;

  constructor(
    private host: HTMLElement,
    private cb: MaktabCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    Object.assign(this.renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });
    host.appendChild(this.renderer.domElement);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.torch.position.set(0.12, -0.12, 0);
    this.torch.target.position.set(0, -0.12, -4);
    this.camera.add(this.torch, this.torch.target);

    const built = performance.now();
    this.school = new NightSchool(this.renderer, this.scene);
    performance.measure('km:school', { start: built, end: performance.now() });
    // pictures drawn on this visit are kept for the next one, once the game is ready
    this.drawn = drawnTextures();
    releaseKeptTextures();
    this.renderer.setPixelRatio(this.school.dpr);
    this.looseSign.position.set(-13.2, F2, -0.55);
    this.looseSign.rotation.y = 1.2;
    this.looseSign.visible = false;
    this.girlHolder.visible = false;
    this.scene.add(this.looseSign, this.girlHolder, this.things.group, this.traces.group, this.extra, this.events.group);
    this.monitor.position.set(-6.188, F1 + 1.865, 4.75);
    this.monitor.rotation.y = -Math.PI / 2;
    this.scene.add(this.monitor);
    this.clocks = new Clocks(this.school.loose, this.scene);
    this.makeChalk();
    this.school.night.patch(this.scene);
    this.scene.add(this.routeSigns.group, waySigns(F2), balconyBanner(F2), wellWalls([WEST, EAST], F1 - 0.05, F2 + 2 * STOREY + 1.6), rulePlates([WEST, EAST], F2));
    this.school.board.set(0);
    this.spill.visible = false;
    this.roomLamp.position.set(BAG_AT.x + 0.4, F2 + 2.2, BAG_AT.z + 0.6);
    // always in the scene, dark until the end: adding a light later would rebuild every material at once
    this.scene.add(this.spill, this.roomLamp);
    this.fadeEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:5;background:#fff8ec;transition:none';
    host.appendChild(this.fadeEl);

    this.resize();
    this.bind();
    void this.load();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private async load() {
    const people = Promise.all([
      createGuard()
        .then(({ person, torch, key, hand }) => {
          this.guard = person;
          this.guardKey = key;
          this.guardHand = hand;
          torch.visible = false;
          torch.removeFromParent();
          person.root.position.copy(GUARD);
          person.root.rotation.y = GUARD_RY;
          this.scene.add(person.root, key);
          this.events.attachBeam(person);
          this.school.night.patch(person.root);
          this.school.night.patch(key);
        })
        .catch(() => undefined),
      createPlayerBody()
        .then((pb) => {
          this.player = pb;
          pb.setOutfit('hoodie');
          pb.body.root.visible = false;
          this.scene.add(pb.body.root);
          this.camera.add(pb.arm);
          this.camera.updateMatrixWorld(true);
          pb.pose();
          pb.arm.visible = false;
          glowArm(pb.arm);
          this.school.night.patch(pb.body.root);
          this.school.night.patch(pb.arm);
          this.cb.onHand();
        })
        .catch(() => undefined),
      createShadowGirl(true)
        .then((p) => {
          this.girl = p;
          this.girlHolder.add(p.root);
          p.update(0.01);
          this.traces.shadow(this.renderer, p.root);
          this.school.night.patch(p.root);
        })
        .catch(() => undefined),
    ]);
    const t = performance.now();
    await Promise.all([
      this.school.load((r) => this.cb.onProgress(r * 0.92)).then(() => performance.measure('km:textures', { start: t, end: performance.now() })),
      people.then(() => performance.measure('km:people', { start: t, end: performance.now() })),
    ]);
    if (this.disposed) return;
    // props that arrived late
    this.school.night.patch(this.scene);
    this.cb.onProgress(0.95);
    const c = performance.now();
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    performance.measure('km:compile', { start: c, end: performance.now() });
    if (this.disposed) return;
    this.cb.onProgress(1);
    this.setPhase('ready');
    const drawn = this.drawn;
    this.drawn = null;
    performance.mark(`kt:ready ${drawn?.length ?? 'nothing to keep'}`);
    if (drawn) setTimeout(() => void saveTextures(textureKey(), drawn).catch((e) => console.warn('keeping textures', e)), 4000);
    void this.things.letters();
    void this.things.loadLate((o) => {
      this.school.night.patch(o);
      return this.renderer.compileAsync(o, this.camera, this.scene).catch(() => undefined);
    });
  }

  // ---------------------------------------------------------------- public API
  /** `fresh`: from the reception desk; otherwise from the last save point. */
  start(fresh: boolean): void {
    this.audio.unlock();
    this.requestLock();
    this.startedAt = performance.now();
    const save = fresh ? null : loadStory();
    if (fresh) clearStory();
    this.setPhase('playing');
    if (save) this.resumeRun(save);
    else this.beginIntro();
  }

  resume(): void {
    this.audio.unlock();
    this.requestLock();
    this.setPhase('playing');
  }

  pause(): void {
    if (this.phase === 'playing') this.setPhase('paused');
  }

  applySettings(s: { volume: number; look: number; light: number }): void {
    // a school at ten at night: dim, the slider can still lift it
    this.renderer.toneMappingExposure = 0.85 * 1.7 ** ((s.light - 50) / 50);
    this.audio.setVolume(s.volume / 100);
    // 0 is a third of the normal speed, 100 is three times
    this.lookSpeed = 3 ** ((s.look - 50) / 50);
  }

  toggleTorch(): void {
    this.torchOn = !this.torchOn;
    this.audio.play('intercom_click', { vol: 0.3, rate: 1.9 });
    this.cb.onTorch(this.torchOn);
  }

  /** A line can't be skipped in its first second, so a stray tap doesn't swallow it. */
  skipLine(): void {
    if (this.line && this.lineT > 1) this.lineT = this.line.dur ?? lineDur(this.line);
  }

  answerPhone(): void {
    if (this.ringT >= 0) this.answer();
  }

  /** The red button, or E during a call: what is left of it is not said. */
  hangUp(): void {
    if (this.callStart < 0) return;
    this.lines = [];
    this.audio.stopVoice();
    this.line = null;
    this.cb.onLine(null);
    const d = this.lineDone;
    this.lineDone = null;
    d?.();
  }

  /** E or the button: answer the telephone, else photograph what is before the camera. */
  act(): void {
    if (this.ringT >= 0) return this.answer();
    if (this.callStart >= 0) return this.hangUp();
    const t = this.target;
    if (!t || this.shooting || this.phase !== 'playing') return;
    this.shooting = true;
    this.cb.onCamera(false);
    this.after(t.open?.(this) ?? 0, () => this.photograph(t));
  }

  get photos() {
    return this.traces.found;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbind();
    this.audio.dispose();
    this.school.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.fadeEl.remove();
    this.stopAlarm();
  }

  // ---------------------------------------------------------------- runs
  private resetRun() {
    this.endFinale();
    this.doze = 0;
    this.dozeNear = 0;
    this.waking = false;
    this.events.reset(this);
    this.setChange(null);
    this.traces.found = {};
    this.traces.place(this, 'K', false);
    this.target = null;
    this.shooting = false;
    this.cb.onCamera(false);
    this.cb.onPhotos({}, null);
    this.timers = [];
    this.lines = [];
    this.line = null;
    this.lineDone = null;
    this.sayToken++;
    this.audio.stopVoice();
    this.dread.reset();
    this.audio.phoneRing(false);
    this.cb.onLine(null);
    this.setPhone(null);
    this.ringT = -1;
    this.callStart = -1;
    this.keyT = -1;
    this.vx = this.vz = this.vy = 0;
    this.plain = 0;
    this.guided = false;
  }

  private beginIntro() {
    this.resetRun();
    this.count = 0;
    this.seen = [];
    this.told = [];
    this.mistakes = 0;
    this.rooms = [];
    this.writingDone = false;
    this.setRoute('K');
    this.playedBefore = 0;
    this.hasKey = false;
    this.cb.onKey(false);
    this.inLoop = false;
    this.armed = true;
    this.farX = Infinity;
    this.place(-8.3, F1, 3.55, Math.atan2(-(GUARD.x + 0.4 - -8.3), -(GUARD.z - 3.55)), -0.04);
    this.school.board.set(0);
    this.showChalk();
    const b = this.school.barriers;
    b.bridge.set(true);
    b.eastDown.set(true);
    b.centralUp.set(true);
    b.centralDown.set(false);
    this.locked = true;
    this.after(0.9, () => this.say(START, () => (this.locked = false)));
  }

  private resumeRun(s: StorySave) {
    this.resetRun();
    this.count = s.loop;
    this.seen = s.seen.slice();
    this.told = s.told.slice();
    this.mistakes = s.mistakes;
    this.rooms = s.rooms.slice();
    this.writingDone = false;
    this.traces.found = { ...s.photos };
    this.cb.onPhotos(this.traces.found, null);
    this.setRoute(routeFor(this.count, this.rooms));
    this.playedBefore = s.seconds;
    this.hasKey = true;
    this.cb.onKey(true);
    this.guided = true;
    this.locked = false;
    this.traces.place(this, this.route, true);
    this.enterCorridorFromAbove();
    this.place(28.4, F2 + 1.75, -6.7, Math.PI, -0.1);
    // left on the last walk: it begins again
    if (this.count >= TARGET) this.beginFinale();
  }

  private place(x: number, y: number, z: number, yaw: number, pitch = 0) {
    this.pos.set(x, y, z);
    this.eyeY = y;
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** Everything the east stairs hide while you come down them. */
  private enterCorridorFromAbove() {
    this.inLoop = true;
    this.armed = false;
    this.farX = Infinity;
    const b = this.school.barriers;
    b.bridge.set(!this.leftWay);
    b.eastDown.set(true);
    b.centralUp.set(true);
    b.centralDown.set(!this.midWay);
    this.school.board.set(this.count);
    this.showChalk();
  }

  /** This loop leads over the bridge into the left block. */
  private get leftWay() {
    return this.route === 'L' || this.route === 'Z' || this.route === 'O';
  }

  /** This loop leads down the central stairs. */
  private get midWay() {
    return this.route === 'H' || this.route === 'S';
  }

  // ---------------------------------------------------------------- the loop
  private stairLoop() {
    const p = this.pos;
    if (Math.abs(p.x) > 33) return;
    const s = p.x < -26.9 ? WEST : p.x > 26.9 ? EAST : null;
    if (!s || p.z > -1.7) {
      if (Math.abs(p.y - F2) < 0.1) {
        this.armed = true;
        this.farX = Math.min(this.farX, p.x);
      }
      // out of the canteen or the sports hall: from here the stairs lead up
      this.below = (s === WEST || (s === EAST && this.route === 'S')) && Math.abs(p.y - F1) < 0.3;
      return;
    }
    const north = -Math.cos(this.yaw) < -0.3;
    const onLanding = p.z < -5.95;
    const dx = s === WEST ? SHAFT_DX : 0;
    if (this.armed && this.below) {
      const landed = Math.abs(p.y - (F2 - 1.75)) < 0.12;
      if ((onLanding && north && landed) || p.y > F2 - 1.2) this.wrap(dx, 0, true, !north || !landed);
      return;
    }
    if (this.armed) {
      const down = Math.abs(p.y - (F2 - 1.75)) < 0.12;
      const up = Math.abs(p.y - (F2 + 1.75)) < 0.12;
      if (onLanding && north && (down || up)) this.wrap(dx, down ? STOREY : -STOREY, down, false);
      // walking backwards all the way: the lamps blink instead
      else if (p.y < F2 - 2.4) this.wrap(dx, STOREY, true, true);
      else if (p.y > F2 + 2.4) this.wrap(dx, -STOREY, false, true);
      return;
    }
    // turned round on the stairs after arriving: the same corridor, nothing is judged twice
    if (p.y > F2 + 2.9) {
      this.shift(0, -STOREY, true);
      this.school.barriers.eastDown.set(false);
    }
    if (p.y < F2 - 2.9) this.shift(0, STOREY, true);
  }

  private shift(dx: number, dy: number, cover: boolean) {
    this.pos.x += dx;
    this.pos.y += dy;
    this.eyeY += dy;
    if (cover) {
      this.blink = 0.22;
      this.audio.switchOff();
    }
  }

  private wrap(dx: number, dy: number, forward: boolean, cover: boolean) {
    this.shift(dx, dy, cover);
    this.below = false;
    // stepped on the stairs and back without looking at the corridor: no judgement
    const looked = this.farX < 20;
    if (looked) {
      const spare = this.events.spares;
      this.events.end(this);
      this.judge(forward, spare);
    }
    this.enterCorridorFromAbove();
    // you come up the flight where the belt hangs: it returns once you are away from it
    if (!forward || !dy) this.school.barriers.eastDown.set(false);
  }

  private judge(forward: boolean, eventSpare = false) {
    let smsDue = false;
    const afterRound = this.events.roundUntold(this);
    // back from one of her traces, or from the guard's round: nothing is lost, and nothing is won
    const spared = !forward && !this.change && (this.traces.noticed || eventSpare);
    // the sentence in 203 was written: whichever way you went, you think of it afterwards
    const wrote = this.change?.id === 'c_board' && this.events.boardThought(this) ? [C_THOUGHT] : [];
    const right = !spared && forward === !this.change;
    if (this.change && !this.seen.includes(this.change.id)) this.seen.push(this.change.id);
    if (right) {
      this.count++;
      const mark = checkpointFor(this.count);
      if (mark === this.count) this.cb.onSaved();
      if (this.count >= TARGET) {
        this.setChange(null);
        this.beginFinale();
        this.keep();
        return;
      }
      const c = this.count;
      const due = !this.told.includes(c) && COUNT_LINES[c];
      smsDue = due === 'sms';
      if (due) this.told.push(c);
      if (due || wrote.length) {
        const l = due ? COUNT_LINES[c] : [];
        this.after(3.2, () => (wrote.length ? this.say(l === 'sms' ? wrote : [...wrote, ...l]) : this.tell(l)));
      }
      this.setRoute(routeFor(this.count, this.rooms));
      // a room is always as it should be the first time
      const met = this.route === 'K' || this.rooms.includes(this.route);
      // one of the big moments may choose what this loop is
      const ev = this.events.begin(this, c);
      let next = ev !== undefined ? ev : met ? pickChange(this.seen, this.count, this.plain, this.route, this) : null;
      // in the dark library loop the plain way may have somebody at the end of the corridor instead
      if (this.events.lightsDue && !next && Math.random() < 0.5) next = this.events.figureChange();
      this.plain = next ? 0 : this.plain + 1;
      this.setChange(next);
    } else if (spared) {
      this.setRoute(routeFor(this.count, this.rooms));
      this.plain = 1;
    } else {
      this.mistakes++;
      this.count = checkpointFor(this.count);
      // after a mistake the first corridor is always the plain one, to look at again
      this.setChange(null);
      this.setRoute(routeFor(this.count, this.rooms));
      this.plain = 1;
      this.audio.eerie(0.35);
      this.after(6, () => this.audio.eerie(0));
      const l = this.count ? [MARK_LINE] : [MISTAKE_LINES[Math.min(this.mistakes - 1, MISTAKE_LINES.length - 1)]];
      // after the first mistake the two rules are shown once more
      if (this.mistakes === 1) {
        this.after(4, () => this.cb.onGuide(true));
        this.after(11, () => this.cb.onGuide(false));
      }
      this.after(2.4, () => this.say([...wrote, ...l]));
    }
    this.traces.place(this, this.route, !this.change && this.count > 0);
    this.target = null;
    this.keep();
    // the walk right after his round, whichever way you went: he says he never left his desk (with the SMS of loop 5 it comes before it)
    if (afterRound && !smsDue && this.count < TARGET) {
      const round = this.events.intercomAfterRound(this);
      if (round) this.after(2.6, () => this.say(round));
    }
  }

  /** Kept all the time once the key is in hand, so leaving the game never loses the way made. */
  private keep() {
    if (!this.hasKey || this.phase === 'finished' || this.count > TARGET || this.finale === 'door' || this.finale === 'morning') return;
    saveStory({ checkpoint: checkpointFor(this.count), loop: this.count, seen: this.seen, told: this.told, mistakes: this.mistakes, seconds: this.seconds(), rooms: this.rooms, photos: this.traces.found });
  }

  /** Before going back to the home page. */
  save(): void {
    this.keep();
  }

  /** A close picture of the trace from where you stand, lit by the flash of the telephone. */
  private photograph(t: NonNullable<ReturnType<Traces['update']>>) {
    this.shooting = false;
    this.target = null;
    if (t.id in this.traces.found) return;
    const c = this.camera;
    const el = this.renderer.domElement;
    const arm = this.player?.arm.visible ?? false;
    const body = this.player?.body.root.visible ?? false;
    if (this.player) this.player.arm.visible = this.player.body.root.visible = false;
    const { fov, aspect } = c;
    const light = this.torch.intensity;
    const d = c.position.distanceTo(t.at);
    c.lookAt(t.at);
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(t.size / 2 / d));
    c.aspect = 1;
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    this.torch.intensity = d > 6 ? 0 : 1 + d * 0.35;
    this.school.cull(c, this.pos, 0);
    const side = Math.min(el.width, el.height, 480);
    const ratio = this.renderer.getPixelRatio();
    this.renderer.setViewport(0, 0, side / ratio, side / ratio);
    this.renderer.render(this.scene, c);
    const out = document.createElement('canvas');
    out.width = out.height = 300;
    out.getContext('2d')!.drawImage(el, 0, el.height - side, side, side, 0, 0, 300, 300);
    this.renderer.setViewport(0, 0, el.width / ratio, el.height / ratio);
    Object.assign(c, { fov, aspect });
    c.updateProjectionMatrix();
    this.torch.intensity = light;
    if (this.player) {
      this.player.arm.visible = arm;
      this.player.body.root.visible = body;
    }
    this.applyCamera();
    this.audio.play('shutter', { vol: 0.55 });
    this.traces.found[t.id] = out.toDataURL('image/jpeg', 0.82);
    this.cb.onPhotos({ ...this.traces.found }, t.id);
    const lines = [CLUE_THOUGHTS[t.id]];
    if (!this.told.includes(TRACE_SEEN)) {
      this.told.push(TRACE_SEEN);
      lines.push(TRACE_TOLD);
    }
    this.after(1.1, () => this.whenQuiet(() => this.say(lines)));
    this.keep();
  }

  whenQuiet(fn: () => void) {
    if (this.line || this.ringT >= 0 || this.callStart >= 0) this.after(1, () => this.whenQuiet(fn));
    else fn();
  }

  private updateTraces(dt: number) {
    const t = this.traces.update(this, dt);
    if (this.shooting) return;
    if (!!t !== !!this.target) this.cb.onCamera(!!t && this.ringT < 0);
    this.target = t;
  }

  private tell(l: Line[] | 'sms') {
    if (l === 'sms') {
      const sms = () => {
        this.audio.sms();
        this.events.smsAt = this.clock();
        this.setPhone({ mode: 'sms', who: 'unknown', text: UNKNOWN_SMS, time: this.clock() });
        this.after(6, () => this.setPhone(null));
      };
      // after the guard's round he tells you he never left his desk, and then the message comes
      const round = this.events.intercomAfterRound(this);
      if (round) this.say(round, () => this.after(1.4, sms));
      else sms();
    } else this.say(l);
  }

  /** Something that stands in the way as long as this change lasts. */
  block(x0: number, z0: number, x1: number, z1: number): void {
    const b: Blocker = [x0, z0, x1, z1, F2, F2 + 0.9];
    this.blocks.push(b);
    this.school.walker.blockers.push(b);
  }

  get library() {
    return this.school.library;
  }

  get canteen() {
    return this.school.canteen;
  }

  get yard() {
    return this.school.yard;
  }

  get gym() {
    return this.school.gym;
  }

  /** Someone is speaking. */
  get talking() {
    return !!this.line;
  }

  /** Under the open sky. */
  get outside() {
    return this.school.isOutside(this.pos);
  }

  get hall() {
    return this.school.hall;
  }

  /** Lay out the way of a new loop; the player is on the far stairs and sees none of it. */
  private setRoute(r: Route) {
    this.route = r;
    this.through = false;
    this.routeSigns.show(r);
    const b = this.school.barriers;
    const room = r !== 'K';
    b.bridge.set(!this.leftWay);
    b.centralDown.set(!this.midWay);
    b.westDown.set(room);
    b.westUp.set(room);
    this.school.libraryOpen = r === 'L';
    this.school.hallOpen = r === 'Z';
    this.school.setCanteen(r === 'O');
    this.school.setYard(r === 'H');
    this.school.setGym(r === 'S');
    this.hinted = false;
    this.below = false;
    this.listDue = false;
    this.hall.setDoors(r === 'Z');
    const door = this.school.shell.interactables.doorAt(-49, F2, -16.9);
    if (door) door.open = r === 'L';
  }

  /** Down the rear stairs and through the canteen. */
  private updateCanteen() {
    const p = this.pos;
    const first = !this.rooms.includes('O');
    if (first && !this.hinted && this.inLoopArea() && p.x < -24 && p.x > -33 && !this.line) {
      this.hinted = true;
      this.say([CANTEEN_WAY]);
    }
    const down = p.x < -40 && p.y < F2 - 0.6;
    if (down && first && !this.told.includes(CALLED_AGAIN) && !this.line && this.ringT < 0) {
      this.told.push(CALLED_AGAIN);
      this.ring(CALL_AGAIN);
    }
    if (!this.through && down && p.y < F1 + 0.2) {
      this.through = true;
      this.listDue = first;
      this.rooms = first ? [...this.rooms, 'O'] : this.rooms;
      // whoever has seen something goes back up the way they came
      this.school.barriers.westUp.set(false);
    }
    if (this.listDue && !this.line && this.ringT < 0 && this.callStart < 0 && down) {
      this.listDue = false;
      this.say(CANTEEN_IN);
    }
  }

  /** Down the central stairs, out to the front yard and in again by the side door. */
  private updateYard(dt: number) {
    const p = this.pos;
    const first = !this.rooms.includes('H');
    if (first && !this.hinted && this.inLoopArea() && p.x < 14 && !this.line) {
      this.hinted = true;
      this.say([YARD_WAY]);
    }
    // the first night out to the yard he has nodded off in his chair; he wakes with a start as you come near
    if (first && !this.told.includes(GUARD_ASKED) && this.doze === 0 && !this.waking) this.doze = 1;
    if (first && !this.told.includes(GUARD_ASKED) && p.y < F1 + 0.3 && p.z > 0.5 && !this.line && this.guard) {
      const d = p.distanceTo(this.guard.root.position);
      // a few seconds to see him asleep from the lobby; right up at the desk he wakes at once
      this.dozeNear = d < 4.3 ? this.dozeNear + dt : 0;
      // the front door, opened on the way out, wakes him too; he calls after you from his room
      if (this.doze > 0 && (d < 2.4 || this.dozeNear > 2.8 || p.z > 7.6) && !this.waking) {
        this.waking = true;
        this.audio.play('creak', { vol: 0.5, rate: 1.2 });
      }
      if (this.doze === 0 && (this.waking || !this.guard.root.visible)) {
        this.told.push(GUARD_ASKED);
        this.say(YARD_GUARD);
      }
    }
    if (!this.through && p.z > 15.2) {
      this.through = true;
      this.listDue = first;
      if (first) this.rooms.push('H');
      this.school.barriers.westUp.set(false);
    }
    if (this.listDue && !this.line) {
      this.listDue = false;
      this.say(YARD_IN);
    }
    if (this.yard.cats && !this.told.includes(CAT_SEEN) && !this.line && Math.hypot(p.x + 11.4, p.z - 17.2) < 5.6 && this.outside) {
      this.told.push(CAT_SEEN);
      this.audio.play('mew', { vol: 0.5, pan: 0 });
      this.after(1.6, () => !this.line && this.say(CAT_LOOK));
    }
  }

  /** Down the central stairs, along the ground floor to the sports hall, and up the east stairs. */
  private updateGym() {
    const p = this.pos;
    const first = !this.rooms.includes('S');
    if (first && !this.hinted && this.inLoopArea() && p.x < 14 && !this.line) {
      this.hinted = true;
      this.say([GYM_WAY]);
    }
    if (!this.through && p.x > 50.5) {
      this.through = true;
      this.listDue = first;
      if (first) this.rooms.push('S');
      this.school.barriers.eastUp.set(false);
      this.school.barriers.westUp.set(false);
    }
    if (this.listDue && !this.line && p.x > 52.6) {
      this.listDue = false;
      this.say(GYM_IN);
    }
  }

  private updateRoute(dt: number) {
    hum(this);
    sound(this, 'crickets', this.route !== 'H' ? 0 : this.outside ? 0.5 : this.pos.y < F1 + 1 ? 0.1 : 0);
    if (this.route === 'H') return this.updateYard(dt);
    if (this.route === 'S') return this.updateGym();
    if (this.route === 'O') return this.updateCanteen();
    if (this.route === 'K' || !this.inLoopArea()) return;
    const hall = this.route === 'Z';
    const first = !this.rooms.includes(this.route);
    if (first && !this.hinted && this.pos.x < -24 && this.pos.x > -33 && !this.line) {
      this.hinted = true;
      this.say([this.route === 'L' ? WEST_SHUT : HALL_SHUT]);
    }
    if (!this.through && this.pos.x < -50.2) {
      this.through = true;
      // the stairs are free again when you come back
      this.school.barriers.westDown.set(false);
      this.school.barriers.westUp.set(false);
      if (first) {
        this.after(1, () => this.say(hall ? HALL_IN : LIBRARY_IN));
        this.listDue = true;
      }
      if (first) this.rooms.push(this.route);
    }
    if (this.listDue && !this.line && this.pos.x < -50.2 && (hall ? this.pos.z > 2.2 : Math.hypot(this.pos.x + 51.4, this.pos.z + 13.5) < 1.7)) {
      this.listDue = false;
      this.say(hall ? HALL_BELLS : LIBRARY_LIST);
    }
  }

  private setChange(c: Change | null) {
    this.change?.off(this);
    this.extra.clear();
    this.blocks.forEach((b) => this.school.walker.blockers.splice(this.school.walker.blockers.indexOf(b), 1));
    this.blocks = [];
    this.change = c;
    c?.on(this);
  }

  // ---------------------------------------------------------------- the end of the chapter
  /** Twenty: the last walk. No change any more, the stairs at the end stay shut, and light falls under the door of 202. */
  private beginFinale() {
    this.finale = 'wait';
    this.setChange(null);
    this.setRoute('K');
    this.school.barriers.westDown.set(true);
    this.dread.stop();
    this.spill.visible = true;
    this.roomLamp.intensity = 2.4;
    if (this.things.bag) {
      this.things.bag.position.copy(BAG_AT);
      this.things.bag.rotation.y = 2.2;
      this.things.bag.visible = true;
    }
    this.after(3.2, () => this.say([FINAL_THOUGHT]));
  }

  private endFinale() {
    if (this.finale === 'none') return;
    this.finale = 'none';
    this.spill.visible = false;
    this.roomLamp.intensity = 0;
    if (this.home) this.home.group.visible = false;
    this.school.openRoom = null;
    const d = this.school.shell.interactables.doorAt(DOOR_202.x, F2, DOOR_202.z);
    if (d) d.open = false;
    this.stopAlarm();
    this.fade(0);
  }

  private stopAlarm() {
    try {
      this.alarm?.stop();
    } catch {
      /* already over */
    }
    this.alarm = null;
  }

  private fade(k: number, color = '#fff8ec') {
    this.fadeEl.style.background = color;
    this.fadeEl.style.opacity = String(THREE.MathUtils.clamp(k, 0, 1));
  }

  private updateFinale(dt: number) {
    if (this.finale === 'wait') {
      const near = Math.abs(this.pos.y - F2) < 0.4 && Math.hypot(this.pos.x - DOOR_202.x, this.pos.z - (DOOR_202.z - 0.55)) < 1.25;
      if (near && !this.phoneUp) this.openRoom202();
      return;
    }
    this.finT += dt;
    if (this.finale === 'door') return this.updateRoom(dt);
    this.updateMorning();
  }

  /** The key turns, the door swings open on the lamp and your bag. */
  private openRoom202() {
    this.finale = 'door';
    this.finT = 0;
    this.finStep = 0;
    this.locked = true;
    this.finFrom.copy(this.pos);
    this.vx = this.vz = 0;
    this.audio.play('lock', { vol: 0.9 });
    this.hasKey = false;
    this.cb.onKey(false);
    this.school.openRoom = 202;
    if (!this.notes) this.notes = notesPicture();
  }

  private updateRoom(dt: number) {
    const t = this.finT;
    const at = (s: number) => this.finStep < s && t >= [0, 0.9, 3.0, 8.2, 14.6, 16.2][s];
    if (at(1)) {
      this.finStep = 1;
      const d = this.school.shell.interactables.doorAt(DOOR_202.x, F2, DOOR_202.z);
      if (d) d.open = true;
      this.audio.door(true);
      this.spill.visible = false;
    }
    if (at(2)) {
      this.finStep = 2;
      this.say(BAG_LINES);
    }
    if (at(3)) {
      // her note goes into the phone, as everything else tonight
      this.finStep = 3;
      this.audio.play('shutter', { vol: 0.5 });
      this.setPhone({ mode: 'photo', image: this.notes, time: this.clock() });
    }
    if (at(4)) this.finStep = 4;
    if (at(5)) {
      this.finStep = 5;
      this.setPhone(null);
      this.startMorning();
      return;
    }
    if (t > 13) this.fade((t - 13) / 1.6);
    // turn to the room, then step into the doorway and look down at the bag
    const look = t < 2 ? { x: DOOR_202.x, z: DOOR_202.z + 3 } : BAG_AT;
    const want = Math.atan2(-(look.x - this.pos.x), -(look.z - this.pos.z));
    const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += d * (1 - Math.exp(-3.5 * dt));
    if (t > 1.6) {
      const k = THREE.MathUtils.smoothstep(t, 1.6, 4.2);
      this.pos.x = THREE.MathUtils.lerp(this.finFrom.x, DOOR_202.x + 0.1, k);
      this.pos.z = THREE.MathUtils.lerp(this.finFrom.z, DOOR_202.z + 0.85, k);
      this.pitch += (-0.5 - this.pitch) * (1 - Math.exp(-2.2 * dt));
    } else this.pitch += (-0.05 - this.pitch) * (1 - Math.exp(-3 * dt));
  }

  /** White light, then your room on the morning of 25 May: the same day again. */
  private startMorning() {
    if (!this.home) {
      this.home = buildHome();
      this.scene.add(this.home.group);
    }
    this.home.group.visible = true;
    this.finale = 'morning';
    this.finT = 0;
    this.finStep = 0;
    this.fullEnding = Object.keys(this.traces.found).length >= 8;
    this.torchOn = false;
    this.cb.onTorch(false);
    this.spill.visible = false;
    this.roomLamp.intensity = 0;
    if (this.player) this.player.arm.visible = false;
    this.audio.intercom(false);
    this.audio.morning(true);
    this.updateMorning();
  }

  private updateMorning() {
    if (!this.home) return;
    const t = this.finT;
    const o = HOME_AT;
    // lying on the pillow looking up, then sitting on the edge of the bed
    this.fade(1 - THREE.MathUtils.clamp((t - 0.6) / 1.6, 0, 1));
    const k = THREE.MathUtils.smoothstep(t, 1.8, 4.2);
    this.pos.set(o.x - 1.15 + k * 0.25, 0, o.z - 1.62 + k * 0.35);
    this.eyeY = 0.72 + k * 0.42 - EYE;
    this.pitch = THREE.MathUtils.lerp(1.45, -0.82, k);
    this.yaw = THREE.MathUtils.lerp(0, -0.8, k);
    const pulse = t < 4.8 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 5)) : 1;
    this.home.phone.color.setRGB(0.62 * pulse, 0.76 * pulse, pulse);
    const full = this.fullEnding;
    const times = [0, 0.5, 4.8, 7.6, 11, 13.8, 18.6, full ? 24.4 : 23.4, full ? 30 : 28.5];
    const next = this.finStep + 1;
    if (next >= times.length || t < times[next]) {
      if (this.finStep === 8 && t > times[8]) this.fade((t - times[8]) / 1.4, '#05080c');
      if (this.finStep === 8 && t > times[8] + 1.5 && this.phase === 'playing') this.finish();
      return;
    }
    this.finStep = next;
    if (next === 1) this.alarm = this.audio.alarm();
    if (next === 2) {
      this.stopAlarm();
      this.audio.sms();
      this.setPhone({ mode: 'sms', who: 'friend', text: MORNING_SMS, time: '07:00' });
    }
    if (next === 3) this.say([MORNING_THOUGHT]);
    if (next === 4) {
      this.audio.play('intercom_click', { vol: 0.25, rate: 2 });
      this.setPhone({ mode: 'list', title: '11-B', members: CLASS_LIST, time: '07:01' });
    }
    if (next === 5) this.say([LIST_THOUGHT]);
    if (next === 6) {
      this.setPhone({ mode: 'photo', image: this.notes || notesPicture(), time: '07:02' });
      this.say([NOTE_THOUGHT]);
    }
    if (next === 7) {
      // what the night left on the phone decides how sure you are that it happened
      const found = this.traces.found;
      const pick = found.clue_ticket ?? Object.values(found)[0];
      if (full && pick) {
        this.setPhone({ mode: 'photo', image: pick, time: '07:03' });
        this.say([FULL_THOUGHT]);
      } else {
        this.setPhone(null);
        this.say([THIN_THOUGHT]);
      }
    }
    if (next === 8) this.setPhone(null);
  }

  private finish() {
    this.dread.stop();
    this.stopAlarm();
    this.audio.morning(false);
    clearStory();
    this.locked = true;
    this.setPhase('finished');
  }

  private updateDread(dt: number) {
    // the noises of the house keep out of the way of speech and of a change that is itself a sound
    const quiet = !!this.line || SOUNDS.has(this.change?.id ?? '') || this.events.busy;
    const event = this.dread.update(dt, this.count, quiet);
    if (!event) return;
    if (event === 'breath') {
      this.blink = 1.3;
      this.audio.switchOff();
    }
    const [mark, line] = event === 'breath' ? [BREATH_TOLD, BREATH] : [ELSEWHERE_TOLD, ELSEWHERE];
    if (this.told.includes(mark)) return;
    this.told.push(mark);
    this.after(4.5, () => !this.line && this.say([line]));
  }

  seconds(): number {
    return Math.round(this.playedBefore + (performance.now() - this.startedAt) / 1000);
  }

  get stats() {
    return { seconds: this.seconds(), mistakes: this.mistakes, traces: Object.keys(this.traces.found).length, full: this.fullEnding };
  }

  /** Belts are hung or taken down only where the player can't see it happen. */
  private updateBarriers() {
    const b = this.school.barriers;
    const hidden = (k: (typeof b)['bridge'], dist: number) => k.center.distanceTo(this.pos) > dist && !this.frustum.containsPoint(k.center);
    if (this.inLoop) {
      if (!b.eastDown.on && Math.abs(this.pos.y - F2) < 0.2 && hidden(b.eastDown, 6)) b.eastDown.set(true);
      return;
    }
    // first walk: the central stairs close behind you
    if (Math.abs(this.pos.y - F2) < 0.2 && this.pos.z > -1.7) {
      if (!b.centralDown.on && hidden(b.centralDown, 5)) b.centralDown.set(true);
    }
  }

  // ---------------------------------------------------------------- frame
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const real = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.phase === 'loading') return;
    const dt = this.phase === 'paused' ? 0 : real * this.timeScale;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private step(dt: number) {
    this.time += dt;
    if (this.phase === 'playing' && (this.finale === 'door' || this.finale === 'morning')) {
      this.updateFinale(dt);
      this.updateStory(dt);
    } else if (this.phase === 'playing') {
      if (this.finale === 'wait') this.updateFinale(dt);
      this.move(dt);
      this.stairLoop();
      this.updateGuide();
      this.updateRoute(dt);
      this.updateStory(dt);
      this.change?.tick?.(this, dt);
      this.events.update(this, dt);
      this.updateDread(dt);
      this.updateTraces(dt);
    }
    const night = this.school.night;
    if (this.blink > 0) this.blink -= dt;
    // the lights coming back after the outage stutter on their own
    if (!this.events.flickering) night.power.value = this.blink > 0 || this.events.dark ? 0 : 1;
    this.applyCamera();
    this.updateBody(dt);
    this.updateGuard(dt);
    this.updateMonitor(dt);
    this.updateKey(dt);
    this.updateGirl(dt);
    this.clocks.update(dt, this.now);
    this.school.update(dt, this.camera, this.pos, this.yaw);
    this.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    this.updateBarriers();
    this.school.cull(this.camera, this.pos, dt);
    this.torch.intensity += ((this.torchOn && this.blink <= 0 ? TORCH : 0) - this.torch.intensity) * Math.min(1, dt * 18);
  }

  private applyCamera() {
    this.camera.position.set(this.pos.x, this.eyeY + EYE + Math.sin(this.bob) * 0.026, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private move(dt: number) {
    if (dt <= 0) return;
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let run = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.joy.id >= 0) {
      const dx = this.joy.x - this.joy.sx;
      const dy = this.joy.y - this.joy.sy;
      side += THREE.MathUtils.clamp(dx / (JOY_R * 0.8), -1, 1);
      fwd -= THREE.MathUtils.clamp(dy / (JOY_R * 0.8), -1, 1);
      run ||= Math.hypot(dx, dy) > JOY_R * 0.95;
    }
    if (this.locked) fwd = side = 0;
    const len = Math.hypot(fwd, side);
    if (len > 1) {
      fwd /= len;
      side /= len;
    }
    const sp = run ? RUN : WALK;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const a = 1 - Math.exp(-10 * dt);
    this.vx += ((-sin * fwd + cos * side) * sp - this.vx) * a;
    this.vz += ((-cos * fwd - sin * side) * sp - this.vz) * a;
    const ox = this.pos.x;
    const oz = this.pos.z;
    const [nx, nz] = this.school.walker.move(ox + this.vx * dt, oz + this.vz * dt, this.pos.y);
    this.pos.x = nx;
    this.pos.z = nz;
    const real = Math.hypot(nx - ox, nz - oz);
    const g = this.school.walker.ground(nx, nz, this.pos.y);
    this.vy -= 18 * dt;
    this.pos.y += this.vy * dt;
    // feet stay on the steps when walking down
    if (this.pos.y <= g || (this.pos.y - g < 0.3 && this.vy <= 0)) {
      this.pos.y = g;
      this.vy = 0;
    }
    this.eyeY += (this.pos.y - this.eyeY) * (1 - Math.exp(-16 * dt));
    this.bob += real * (run ? 3.4 : 3.9);
    this.stepDist += real;
    if (this.stepDist > (run ? 1.0 : 0.74)) {
      this.stepDist = 0;
      this.audio.step(run);
    }
  }

  private updateGuide() {
    // the very first time up: gone the wrong way along the corridor
    if (!this.inLoop && this.hasKey && this.inLoopArea() && this.pos.x > 15 && this.farX > 0 && !this.told.includes(WRONG_WAY) && !this.line) {
      this.told.push(WRONG_WAY);
      this.say([WAY_BACK]);
    }
    if (this.guided || !this.inLoopArea()) return;
    const atStairs = Math.abs(this.pos.x) > 25.5;
    if (atStairs && this.farX < 20 && !this.line) {
      this.guided = true;
      this.cb.onGuide(true);
      this.after(7, () => this.cb.onGuide(false));
    }
  }

  get loopArea() {
    return this.inLoopArea();
  }

  private inLoopArea() {
    return Math.abs(this.pos.y - F2) < 0.2;
  }

  // ---------------------------------------------------------------- story
  after(sec: number, fn: () => void) {
    this.timers.push({ at: this.time + sec, fn });
  }

  say(lines: Line[], done?: () => void, call = false) {
    // nothing cuts into a telephone call: it is said once the call is over
    if (!call && (this.callStart >= 0 || this.ringT >= 0)) {
      this.whenQuiet(() => this.say(lines, done));
      return;
    }
    this.lines = lines.slice();
    this.lineDone = done ?? null;
    for (const l of lines) if (isVoiced(l)) void this.audio.loadVoice(voiceId(l));
    const token = ++this.sayToken;
    const first = lines[0];
    if (first && isVoiced(first) && this.audio.voiceLength(voiceId(first)) === null) {
      let started = false;
      const go = () => {
        if (started || token !== this.sayToken) return;
        started = true;
        this.nextLine();
      };
      void this.audio.loadVoice(voiceId(first)).then(go);
      this.after(1.5, go);
    } else this.nextLine();
  }

  private nextLine() {
    const prev = this.line;
    let l = this.lines.shift() ?? null;
    // standing by his desk you hear him, not the speakers
    if (l && l.who === 'guard' && l.via === 'intercom' && !l.text.startsWith('Interkom') && this.guardNear()) l = { ...l, via: 'voice' };
    if (prev?.via === 'intercom' && l?.via !== 'intercom') this.audio.intercom(false);
    this.audio.stopVoice();
    this.voiced = false;
    if (l?.via === 'intercom' && prev?.via !== 'intercom') this.audio.intercom(true);
    if (l && isVoiced(l)) {
      const id = voiceId(l);
      if (this.audio.speak(id, l.via === 'thought' ? 'voice' : l.via)) {
        l = { ...l, dur: Math.max(lineDur(l), (this.audio.voiceLength(id) ?? 0) + 0.35) };
        this.voiced = true;
      }
    }
    this.line = l;
    this.lineT = 0;
    if (l?.act === 'give' && this.guard) {
      this.guard.play('Give', 0.3, true);
      this.keyT = 0;
    }
    if (l?.via === 'phone' && l.text.startsWith('...')) this.audio.phoneStatic();
    this.cb.onLine(l);
    if (!l) {
      const d = this.lineDone;
      this.lineDone = null;
      d?.();
    }
  }

  setPhone(p: PhoneState) {
    this.phoneUp = p !== null;
    this.cb.onPhone(p);
  }

  /** Seconds since midnight: the watch begins at four past ten. */
  private get now() {
    return 22 * 3600 + 240 + this.time;
  }

  private clock(): string {
    const t = Math.floor(this.now / 60);
    return `${Math.floor(t / 60) % 24}:${String(t % 60).padStart(2, '0')}`;
  }

  private updateStory(dt: number) {
    if (this.line) {
      this.lineT += dt;
      if (this.lineT > (this.line.dur ?? lineDur(this.line))) this.nextLine();
    }
    for (const t of this.timers.filter((x) => x.at <= this.time)) {
      this.timers.splice(this.timers.indexOf(t), 1);
      t.fn();
    }
    // Sardor rings when you have reached the corridor for the first time
    if (!this.told.includes(0) && this.inLoopArea() && Math.abs(this.pos.x - 4) > 5 && !this.line) {
      this.told.push(0);
      this.ring(CALL);
    }
    if (this.ringT >= 0) {
      this.ringT += dt;
      if (this.ringT > 5) this.answer();
    }
    if (this.callStart >= 0) this.cb.onPhone({ mode: 'call', who: 'friend', seconds: Math.floor(this.time - this.callStart), time: this.clock() });
  }

  private ring(call: Line[]) {
    this.call = call;
    this.ringT = 0;
    this.audio.phoneRing(true);
    this.audio.phoneVibrate();
    this.setPhone({ mode: 'ringing', who: 'friend', time: this.clock() });
  }

  private answer() {
    this.ringT = -1;
    this.audio.phoneRing(false);
    this.callStart = this.time;
    this.setPhone({ mode: 'call', who: 'friend', seconds: 0, time: this.clock() });
    this.say(
      this.call,
      () => {
        const seconds = Math.round(this.time - this.callStart);
        this.callStart = -1;
        this.setPhone({ mode: 'ended', who: 'friend', seconds, time: this.clock() });
        this.after(1.6, () => this.setPhone(null));
      },
      true,
    );
  }

  private updateGuard(dt: number) {
    const g = this.guard;
    if (!g) return;
    // walked by the night round
    if (this.events.guardBusy) {
      if (g.root.visible) g.update(dt);
      return;
    }
    const far = this.pos.distanceTo(g.root.position);
    g.root.visible = far < 26 && (this.pos.y < F2 - 0.5 || (Math.abs(this.pos.x) < 14 && this.pos.z > -1.7));
    if (!g.root.visible) return;
    // on the intercom he talks into the handset at his desk, and from the balcony he is seen doing it
    g.talking = !!this.line && this.line.who === 'guard' && (this.line.via === 'voice' || this.line.via === 'intercom') && (!this.voiced || this.audio.voicePlaying);
    if (this.keyT < 0 || this.keyT > 1.8) g.play(g.talking ? 'Talk' : 'Idle', 0.5);
    const near = far < 4.5 && this.pos.y < F2 - 0.5;
    const cam = this.camera.position;
    g.lookAt(near ? cam : null);
    const want = near ? Math.atan2(cam.x - g.root.position.x, cam.z - g.root.position.z) : GUARD_RY;
    const d = want - g.root.rotation.y;
    if (this.doze > 0) {
      this.updateDoze(g, dt);
      return;
    }
    g.root.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-2 * dt));
    g.update(dt);
  }

  /** Redraw the guard's camera screen now and then while you are near enough to see it. */
  private updateMonitor(dt: number) {
    // with the power cut the screen goes black too
    this.monitor.visible = this.school.night.power.value > 0.5;
    const near = this.pos.y < F1 + 1 && this.pos.x < -1 && this.pos.x > -13 && this.pos.z > 1.2 && this.pos.z < 7.4;
    if (!near || !this.monitor.visible) {
      this.monitorT = -1;
      return;
    }
    if (this.monitorT >= 0 && (this.monitorT -= dt) > 0) return;
    this.monitorT = 12;
    this.drawMonitor();
  }

  private drawMonitor() {
    const el = this.renderer.domElement;
    const x = this.monitorCanvas.getContext('2d')!;
    const ratio = this.renderer.getPixelRatio();
    const w = Math.min(320, Math.floor(el.width / 2));
    const h = Math.round((w * 9) / 16);
    const c = this.monitorCam;
    const light = this.torch.intensity;
    this.torch.intensity = 0;
    const views: [number, number, number, number, number, number, string][] = [
      [28.5, F2 + 2.9, 1.3, 0, F2, 0, 'KAM 1  2-QAVAT'],
      [5.6, F1 + 3.0, 6.9, -2.5, F1, 2.5, 'KAM 2  VESTIBYUL'],
      [0, 3.6, 11.5, 0, 0.4, 32, 'KAM 3  DARVOZA'],
      [-5.2, F1 + 2.9, 1.3, 20, F1, 0, 'KAM 4  1-QAVAT'],
    ];
    x.fillStyle = '#000';
    x.fillRect(0, 0, 640, 360);
    views.forEach(([px, py, pz, tx, ty, tz, label], i) => {
      c.position.set(px, py, pz);
      c.lookAt(tx, ty, tz);
      c.updateMatrixWorld(true);
      this.school.cull(c, c.position, 0);
      this.renderer.setViewport(0, 0, w / ratio, h / ratio);
      this.renderer.render(this.scene, c);
      const ox = (i % 2) * 320;
      const oy = Math.floor(i / 2) * 180;
      x.drawImage(el, 0, el.height - h, w, h, ox + 2, oy + 2, 316, 176);
    });
    this.renderer.setViewport(0, 0, el.width / ratio, el.height / ratio);
    this.torch.intensity = light;
    this.school.cull(this.camera, this.pos, 0);
    // a cheap camera in the dark: grey, a little green, grainy, lifted shadows, and the time in the corner
    const img = x.getImageData(0, 0, 640, 360);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.min(255, 18 + (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 2.1 + (Math.random() - 0.5) * 22);
      d[i] = v * 0.86;
      d[i + 1] = v;
      d[i + 2] = v * 0.9;
    }
    x.putImageData(img, 0, 0);
    x.fillStyle = 'rgba(0,0,0,0.16)';
    for (let yy = 0; yy < 360; yy += 3) x.fillRect(0, yy, 640, 1);
    x.font = '600 13px monospace';
    x.fillStyle = 'rgba(235,245,235,0.85)';
    views.forEach(([, , , , , , label], i) => {
      const ox = (i % 2) * 320;
      const oy = Math.floor(i / 2) * 180;
      x.fillText(label, ox + 10, oy + 20);
      x.fillText(`25.05  ${this.clock()}`, ox + 196, oy + 170);
    });
    x.fillStyle = '#000';
    x.fillRect(318, 0, 4, 360);
    x.fillRect(0, 178, 640, 4);
    this.monitorMap.needsUpdate = true;
    this.monitor.material.color.setHex(0xffffff);
  }

  /** Asleep in his chair, head down, breathing slow; once woken he is on his feet in a second. */
  private updateDoze(g: Person, dt: number) {
    if (this.waking) this.doze = Math.max(0, this.doze - dt * 1.4);
    const k = THREE.MathUtils.smoothstep(this.doze, 0, 1);
    g.play('Idle', 0.5);
    g.lookAt(null);
    g.root.position.set(THREE.MathUtils.lerp(GUARD.x, CHAIR.x, k), GUARD.y - 0.44 * k, THREE.MathUtils.lerp(GUARD.z, CHAIR.z, k));
    g.root.rotation.y = THREE.MathUtils.lerp(GUARD_RY, Math.PI, k);
    g.update(this.waking ? dt : dt * 0.5);
    g.root.updateMatrixWorld(true);
    // bend him round his right-hand axis: thighs forward, shins down, hands on the lap, head on the chest
    const ry = g.root.rotation.y;
    const right = new THREE.Vector3(-Math.cos(ry), 0, Math.sin(ry));
    const breathe = Math.sin(this.time * 1.3) * 0.035;
    const bend: [string, number][] = [
      ['Bip01_Spine1', -0.1],
      ['Bip01_L_Thigh', 1.5],
      ['Bip01_R_Thigh', 1.5],
      ['Bip01_L_Calf', -1.5],
      ['Bip01_R_Calf', -1.5],
      ['Bip01_L_UpperArm', 0.55],
      ['Bip01_R_UpperArm', 0.55],
      ['Bip01_L_Forearm', 0.75],
      ['Bip01_R_Forearm', 0.75],
      ['Bip01_Neck', -0.35 + breathe],
      ['Bip01_Head', -0.45 + breathe],
    ];
    const pq = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    for (const [name, a] of bend) {
      const bone = g.root.getObjectByName(name);
      if (!bone?.parent) continue;
      bone.parent.getWorldQuaternion(pq);
      turn.setFromAxisAngle(right, a * k);
      bone.quaternion.premultiply(pq.clone().invert().multiply(turn).multiply(pq));
      bone.updateMatrixWorld(true);
    }
    // slow breath out, now and then, when you are near enough to hear it
    if (!this.waking && (this.snore -= dt) < 0 && this.pos.distanceTo(g.root.position) < 9) {
      this.snore = 4.2;
      this.audio.play('breath', { vol: 0.22, rate: 0.72, lowpass: 900 });
    }
  }

  /** The key lies in his palm, then comes to you. */
  private updateKey(dt: number) {
    const key = this.guardKey;
    if (!key) return;
    key.visible = false;
    if (this.keyT < 0) return;
    this.keyT += dt;
    const cam = this.camera.position;
    const at = new THREE.Vector3();
    if (this.guardHand) this.guardHand.getWorldPosition(at);
    const dir = cam.clone().sub(at).setY(0).normalize();
    at.addScaledVector(dir, 0.09).y -= 0.035;
    const fly = THREE.MathUtils.clamp((this.keyT - 2.2) / 0.45, 0, 1);
    if (fly > 0) at.lerp(new THREE.Vector3(0, -0.32, -0.45).applyEuler(this.camera.rotation).add(cam), fly * fly);
    key.visible = this.keyT > 0.45 && fly < 1;
    key.position.copy(at);
    key.lookAt(cam);
    if (fly >= 1) {
      this.keyT = -1;
      this.hasKey = true;
      this.cb.onKey(true);
      this.keep();
      this.audio.play('intercom_click', { vol: 0.35, rate: 2.2 });
    }
  }

  /** The girl at the far end: gone as soon as you come nearer. */
  showGirl(on: boolean) {
    this.showGirlAt(-24.5, 0.3, Math.PI / 2, 17, on);
  }

  /** The girl somewhere in the corridor, gone once you are within `vanish` metres of her. */
  showGirlAt(x: number, z: number, ry: number, vanish: number, on = true, y = F2) {
    this.girlHolder.visible = on;
    this.girlHolder.position.set(x, y, z);
    this.girlHolder.rotation.y = ry;
    this.girlNear = vanish;
    this.girlT = on ? 0 : -1;
  }

  private updateGirl(dt: number) {
    if (this.girlT < 0 || !this.girlHolder.visible) return;
    this.girl?.update(dt);
    const d = Math.hypot(this.pos.x - this.girlHolder.position.x, this.pos.z - this.girlHolder.position.z);
    if (this.inLoopArea() && d < this.girlNear) {
      this.girlHolder.visible = false;
      this.blink = 0.3;
      this.audio.switchOff();
    }
  }

  /** Chalk marks beside the board: the save points. */
  private makeChalk() {
    ['VII', 'XIV'].forEach((t, i) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const x = c.getContext('2d')!;
      x.strokeStyle = 'rgba(38,72,168,0.95)';
      x.lineWidth = 9;
      x.lineCap = 'round';
      const seg: Record<string, number[][]> = { V: [[0, 0, 22, 78], [22, 78, 46, 2]], I: [[0, 2, 3, 78]], X: [[0, 0, 44, 80], [45, 1, 2, 78]] };
      let px = 36;
      for (const ch of t) {
        for (const [x0, y0, x1, y1] of seg[ch])
          for (let k = 0; k < 3; k++) {
            x.globalAlpha = 0.7;
            x.beginPath();
            x.moveTo(px + x0 + Math.random() * 3, 24 + y0 + Math.random() * 3);
            x.quadraticCurveTo(px + (x0 + x1) / 2 + Math.random() * 6 - 3, 24 + (y0 + y1) / 2, px + x1 + Math.random() * 3, 24 + y1);
            x.stroke();
          }
        px += ch === 'I' ? 26 : 62;
      }
      // chalk skips over the plaster grain
      x.globalCompositeOperation = 'destination-out';
      x.globalAlpha = 1;
      for (let k = 0; k < 1500; k++) x.fillRect(Math.random() * 256, Math.random() * 128, 1.6, 1.6);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.set(31.35, F2 + 1.5 - i * 0.24, 1.487);
      m.rotation.y = Math.PI;
      m.visible = false;
      this.chalk.push(m);
      this.scene.add(m);
    });
  }

  private showChalk() {
    this.chalk[0].visible = this.count >= 7;
    this.chalk[1].visible = this.count >= 14;
  }

  /** Your own body under the camera, and the arm that raises the phone. */
  private updateBody(dt: number) {
    const pb = this.player;
    if (!pb) return;
    const b = pb.body;
    b.root.visible = (this.phase === 'playing' || this.phase === 'paused') && this.finale !== 'morning';
    b.root.position.set(this.pos.x + Math.sin(this.yaw) * 0.2, this.eyeY, this.pos.z + Math.cos(this.yaw) * 0.2);
    b.root.rotation.y = this.yaw + Math.PI;
    b.play(Math.hypot(this.vx, this.vz) > 0.4 ? 'Walk' : 'Idle', 0.25);
    b.update(dt);
    // looking straight down, the hands hanging by the legs read as bare feet: the lower arms are folded away
    const fold = this.pitch < -0.85 ? 0.0001 : 1;
    for (const n of ['Bip01_L_Forearm', 'Bip01_R_Forearm']) {
      const bone = (this.foreArms[n] ??= b.root.getObjectByName(n) ?? null);
      if (bone) bone.scale.setScalar(fold);
    }
    const want = this.phoneUp ? 1 : 0;
    this.raise += (want - this.raise) * (1 - Math.exp(-9 * dt));
    if (Math.abs(want - this.raise) < 0.002) this.raise = want;
    const e = this.raise;
    pb.arm.visible = e > 0.01;
    if (pb.arm.visible) pb.pose();
    const tall = this.camera.aspect < 0.8;
    pb.arm.position.set(0, (tall ? 0.026 : 0) - 0.32 * (1 - e), (tall ? -0.075 : 0) + 0.04 * (1 - e));
    let key = '';
    let rect = null;
    if (e > 0.97) {
      this.camera.updateMatrixWorld(true);
      const w = this.host.clientWidth;
      const h = this.host.clientHeight;
      const pts = pb.screenWorld().map((p) => p.clone().project(this.camera));
      const xs = pts.map((v) => (v.x * 0.5 + 0.5) * w);
      const ys = pts.map((v) => (-v.y * 0.5 + 0.5) * h);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      rect = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
      key = [rect.x, rect.y, rect.w, rect.h].map(Math.round).join();
    }
    if (key !== this.rectKey) {
      this.rectKey = key;
      this.cb.onPhoneRect(rect);
    }
  }

  // ---------------------------------------------------------------- input and window
  private setPhase(p: Phase) {
    if (p !== 'playing') {
      this.joy.id = this.look.id = -1;
      this.keys.clear();
      this.cb.onJoystick(null);
    }
    this.phase = p;
    this.audio.pause(p === 'paused');
    if (p === 'finished' && document.pointerLockElement) document.exitPointerLock();
    this.cb.onPhase(p);
  }

  private requestLock() {
    if (IS_TOUCH) return;
    try {
      const r = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      r?.catch?.(() => undefined);
    } catch {
      /* the browser refused: the mouse just isn't captured */
    }
  }

  private turn(dx: number, dy: number, k: number) {
    k *= this.lookSpeed;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.3, 1.3);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (this.phase !== 'playing') return;
    if (e.code === 'Escape') this.pause();
    if (e.code === 'Space' || e.code === 'Enter') this.skipLine();
    if (e.code === 'KeyE' && !e.repeat) this.act();
    if (e.code === 'KeyF' && !e.repeat) this.toggleTorch();
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onMouse = (e: MouseEvent) => {
    if (this.phase === 'playing' && document.pointerLockElement === this.renderer.domElement) this.turn(e.movementX, e.movementY, 0.0022);
  };
  private onLock = () => {
    if (document.pointerLockElement !== this.renderer.domElement && this.phase === 'playing') this.pause();
  };
  private onDown = () => {
    if (this.phase === 'playing' && document.pointerLockElement !== this.renderer.domElement) this.requestLock();
  };
  private onTouchStart = (e: TouchEvent) => {
    if (this.phase !== 'playing') return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth / 2 && this.joy.id < 0) {
        this.joy = { id: t.identifier, sx: t.clientX, sy: t.clientY, x: t.clientX, y: t.clientY };
        this.cb.onJoystick({ ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 });
      } else if (this.look.id < 0) this.look = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
  };
  private onTouchMove = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joy.id) {
        const dx = t.clientX - this.joy.sx;
        const dy = t.clientY - this.joy.sy;
        const k = Math.min(1, JOY_R / Math.max(1, Math.hypot(dx, dy)));
        this.joy.x = this.joy.sx + dx * k;
        this.joy.y = this.joy.sy + dy * k;
        this.cb.onJoystick({ ox: this.joy.sx, oy: this.joy.sy, dx: dx * k, dy: dy * k });
      } else if (t.identifier === this.look.id) {
        this.turn(t.clientX - this.look.x, t.clientY - this.look.y, 0.005);
        this.look.x = t.clientX;
        this.look.y = t.clientY;
      }
    }
  };
  private onTouchEnd = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joy.id) {
        this.joy.id = -1;
        this.cb.onJoystick(null);
      }
      if (t.identifier === this.look.id) this.look.id = -1;
    }
  };
  private onBlur = () => this.keys.clear();
  private onHide = () => {
    if (document.hidden) this.pause();
  };
  private resize = () => {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private bind() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouse);
    window.addEventListener('resize', this.resize);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onHide);
    document.addEventListener('pointerlockchange', this.onLock);
    const el = this.renderer.domElement;
    el.addEventListener('mousedown', this.onDown);
    el.addEventListener('touchstart', this.onTouchStart, { passive: true });
    el.addEventListener('touchmove', this.onTouchMove, { passive: true });
    el.addEventListener('touchend', this.onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouse);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onHide);
    document.removeEventListener('pointerlockchange', this.onLock);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
  }

  // ---------------------------------------------------------------- for the big moments
  get currentLine() {
    return this.line;
  }

  get guardPerson() {
    return this.guard;
  }

  /** Close enough to the guard at his desk to hear him without the speakers. */
  private guardNear(): boolean {
    const g = this.guard;
    if (!g || this.events.guardBusy) return false;
    return Math.abs(this.pos.y - g.root.position.y) < 1 && this.pos.distanceTo(g.root.position) < 9;
  }

  /** Back at the reception desk, where he says he has been all along. */
  guardHome(): void {
    const g = this.guard;
    if (!g) return;
    g.root.position.copy(GUARD);
    g.root.rotation.y = GUARD_RY;
    g.lookAt(null);
    g.talking = false;
    g.play('Idle', 0.01);
  }

  /** A recorded sound from a place in the school: louder near, from the side it is on. */
  soundAt(name: Parameters<NavbatchiAudio['play']>[0], x: number, z: number, vol: number, rate = 1, duration?: number, lowpass?: number, offset?: number): void {
    const dx = x - this.pos.x;
    const dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const pan = d > 0.3 ? THREE.MathUtils.clamp((dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / d, -1, 1) * 0.8 : 0;
    const k = Math.max(0.06, 1 - d / 24) ** 1.6;
    this.audio.play(name, { vol: vol * k, rate, pan, duration, offset, lowpass: lowpass ?? (d > 8 ? 1800 : undefined) });
  }

  /** All lights out for a moment, the telephone's lamp too. */
  /** The girl's model has arrived. */
  get hasGirl(): boolean {
    return !!this.girl;
  }

  /** Somebody is saying something just now. */
  get speaking(): boolean {
    return !!this.line || this.ringT >= 0 || this.callStart >= 0;
  }

  /** The telephone is up in the hand. */
  get phoneShown(): boolean {
    return this.phoneUp;
  }

  /**
   * What the phone's front camera sees: the corridor behind you in the dark, and her standing in it, a few steps
   * away. She is put there only for the picture.
   */
  snapBehind(): string {
    const el = this.renderer.domElement;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const was = { visible: this.girlHolder.visible, x: this.girlHolder.position.x, y: this.girlHolder.position.y, z: this.girlHolder.position.z, ry: this.girlHolder.rotation.y };
    this.girlHolder.visible = true;
    this.girlHolder.position.set(this.pos.x - fx * 2.3, this.pos.y, this.pos.z - fz * 2.3);
    this.girlHolder.rotation.y = Math.atan2(fx, fz);
    this.girl?.update(0);
    const arm = this.player?.arm.visible ?? false;
    const body = this.player?.body.root.visible ?? false;
    if (this.player) this.player.arm.visible = this.player.body.root.visible = false;
    // the phone's own camera, held a little below the eyes, looking back past your shoulder
    const c = (this.selfieCam ??= new THREE.PerspectiveCamera(64, 0.75, 0.05, 80));
    c.rotation.order = 'YXZ';
    c.rotation.set(0.04, this.yaw + Math.PI, 0);
    c.position.set(this.pos.x + fx * 0.25, this.eyeY + EYE - 0.15, this.pos.z + fz * 0.25);
    c.updateMatrixWorld(true);
    const light = this.torch.intensity;
    // the glow of the screen, the only light on her
    this.torch.intensity = 0.55;
    this.school.cull(c, this.pos, 0);
    const h = Math.min(el.height, 640);
    const w = Math.round(h * 0.75);
    const ratio = this.renderer.getPixelRatio();
    this.renderer.setViewport(0, 0, w / ratio, h / ratio);
    this.renderer.render(this.scene, c);
    const out = document.createElement('canvas');
    out.width = 300;
    out.height = 400;
    const x = out.getContext('2d')!;
    // a front camera: mirrored, grainy in the dark
    x.translate(300, 0);
    x.scale(-1, 1);
    x.drawImage(el, 0, el.height - h, w, h, 0, 0, 300, 400);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const img = x.getImageData(0, 0, 300, 400);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      img.data[i] = Math.max(0, img.data[i] * 1.5 + n);
      img.data[i + 1] = Math.max(0, img.data[i + 1] * 1.55 + n);
      img.data[i + 2] = Math.max(0, img.data[i + 2] * 1.75 + n);
    }
    x.putImageData(img, 0, 0);
    const v = x.createRadialGradient(150, 190, 80, 150, 200, 260);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.7)');
    x.fillStyle = v;
    x.fillRect(0, 0, 300, 400);
    this.renderer.setViewport(0, 0, el.width / ratio, el.height / ratio);
    this.torch.intensity = light;
    this.girlHolder.visible = was.visible;
    this.girlHolder.position.set(was.x, was.y, was.z);
    this.girlHolder.rotation.y = was.ry;
    if (this.player) {
      this.player.arm.visible = arm;
      this.player.body.root.visible = body;
    }
    this.applyCamera();
    return out.toDataURL('image/jpeg', 0.8);
  }

  blinkOut(sec: number): void {
    this.blink = Math.max(this.blink, sec);
  }

  setTorch(on: boolean): void {
    if (this.torchOn !== on) this.toggleTorch();
  }

  /** The point is on screen. */
  inView(x: number, y: number, z: number): boolean {
    return this.frustum.containsPoint(new THREE.Vector3(x, y, z));
  }

  clockNow(): string {
    return this.clock();
  }

  forceChange(c: Change | null): void {
    this.setChange(c);
  }

  // ---------------------------------------------------------------- tests
  /** Play one of the big moments now (`#/ichki-maktab-debug`). */
  runEvent(e: EventName): void {
    this.events.debug(this, e);
  }

  /** Straight into the corridor (`#/ichki-maktab-koridor`), without the talk at the desk. */
  startInCorridor(count = 0): void {
    this.audio.unlock();
    this.requestLock();
    this.startedAt = performance.now();
    this.setPhase('playing');
    this.resumeRun({ checkpoint: checkpointFor(count), loop: count, seen: [], told: [0], mistakes: 0, seconds: 0, rooms: [], photos: {} });
  }

  force(id: string | null): void {
    this.setChange(ALL.find((c) => c.id === id) ?? null);
  }

  get drawInfo() {
    return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles };
  }

  /** One frame from an exact place. */
  /** The photograph of the two notes, as the phone gets it (for the browser check). */
  debugNotes(): string {
    return notesPicture();
  }

  debugView(x: number, y: number, z: number, yaw: number, pitch = 0): void {
    this.place(x, y, z, yaw, pitch);
    this.vx = this.vz = 0;
  }
}
