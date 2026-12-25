import * as THREE from 'three';
import { PostFx, DEFAULT_POSTFX_TUNING } from '../../engine/postFx';
import { buildModule, createExteriorMaterials, createSharedMaterials, type ModuleHandle, type SharedMaterials } from './corridorModule';
import { createPropMaterials } from './props';
import { buildExterior } from './exterior';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { H, HP, LC, LIGHT_X, MODULE_DX, MODULE_DZ, W } from './layout';
import {
  ANOMALIES,
  AnomalyBag,
  FIGURE_VANISH_X,
  normalLoopState,
  NORMAL_LIGHT,
  resetModule,
  type Anomaly,
  type LoopState,
} from './anomalies';
import { NavbatchiAudio } from './audio';
import { createGuard, type Person } from './people';
import { buildGuardRoom, type GuardRoomHandle } from './guardRoom';
import { BY_COUNT, CALL, INTRO, lineDur, ON_MISTAKE, UNKNOWN_SMS, MORNING_SMS, MORNING_THOUGHT, type Line, type PhoneState } from './story';

/*
 * Loop topology ("Exit 8" style), all in module-local coordinates of the live module M0:
 *   corridor x 0..LC, z -W/2..W/2; start passage at x -W..0 going down to z -HP;
 *   end passage at x LC..LC+W going up to z +HP, where the next module M1 begins.
 * The chain of modules is point-symmetric around the corridor centre (LC/2, 0), so:
 *   forward exit (z > HP/2 in the end passage): p -= (MODULE_DX, MODULE_DZ)
 *   turning back (z < -HP/2 in the start passage): p = (-x - W, -z - HP), yaw += PI
 * Both land the player at the midpoint of M0's start passage with an identical view.
 * Only M0 shows anomalies; M-1 and M1 are always normal and only glimpsed.
 */

export const TARGET = 8;

export type GamePhase = 'loading' | 'ready' | 'playing' | 'paused' | 'finale' | 'finished';

export interface FinishStats {
  seconds: number;
  loops: number;
  mistakes: number;
}

export interface GameCallbacks {
  onPhase: (p: GamePhase) => void;
  onFinish: (s: FinishStats) => void;
  onFade: (opacity: number, color: 'black' | 'white') => void;
  /** Touch joystick for the on-screen visual (null when not touching). */
  onJoystick?: (j: { ox: number; oy: number; dx: number; dy: number } | null) => void;
  /** Subtitle line (null hides it). */
  onLine?: (l: Line | null) => void;
  /** On-screen phone: ringing, call or a text message. */
  onPhone?: (p: PhoneState) => void;
  /** Morning epilogue steps after the finale: 1 time card, 2 text message, 3 thought, 4 results. */
  onEpilogue?: (step: number) => void;
}

interface Timed {
  at: number;
  fn: () => void;
}

export const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const JOY_R = 56;

interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const RADIUS = 0.28;
const LIGHT_I = 9;
const EYE = 1.62;
const WALK = 2.1;
const RUN = 3.5;

export class NavbatchiGame {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.05, 80);
  private postFx: PostFx | null = null;
  private usePostFx = !IS_TOUCH;
  private mats: SharedMaterials;
  private m0: ModuleHandle;
  private mNext: ModuleHandle;
  private mPrev: ModuleHandle;
  private lights: THREE.PointLight[] = [];
  private audio = new NavbatchiAudio();
  private bag = new AnomalyBag();
  private anomaly: Anomaly | null = null;
  private st: LoopState = normalLoopState();
  private count = 0;
  private loops = 0;
  private mistakes = 0;
  private startTime = 0;
  private phase: GamePhase = 'loading';

  // player
  private px = -W / 2;
  private pz = -HP / 2 + 0.6;
  private yaw = Math.PI;
  private pitch = 0;
  private vx = 0;
  private vz = 0;
  private bob = 0;
  private stepDist = 0;
  private visitedCorridor = false;
  private keys = new Set<string>();
  private touchMove = { id: -1, sx: 0, sy: 0, x: 0, y: 0 };
  private touchLook = { id: -1, x: 0, y: 0 };

  // timers
  private time = 0;
  private gameClock = 21 * 3600 + 40 * 60; // 21:40
  private gurgleT = 0;
  private echoQueue: number[] = [];
  private echoTail = 0;
  private bellDone = false;
  private creakDone = false;
  private finaleT = 0;

  // story
  private area: 'prologue' | 'corridor' = 'corridor';
  private room!: GuardRoomHandle;
  private exterior!: THREE.Object3D;
  private backDoor!: THREE.Group;
  private upstairsT = -1;
  private guard: Person | null = null;
  private guardTorch: THREE.SpotLight | null = null;
  private guardKey: THREE.Object3D | null = null;
  private guardState: 'hidden' | 'talk' | 'room' = 'hidden';
  private inputLocked = false;
  private introDone = false;
  private lines: Line[] = [];
  private lineT = 0;
  private lineOnDone: (() => void) | null = null;
  private curLine: Line | null = null;
  private timers: Timed[] = [];
  private playedCounts = new Set<number>();
  private mistakeLine = 0;
  private callStart = 0;
  private callActive = false;
  private epiT = -1;
  private epiStep = 0;
  private alarm: AudioBufferSourceNode | null = null;

  private walkRects: Rect[] = [
    { minX: -W, maxX: LC + W, minZ: -W / 2, maxZ: W / 2 },
    { minX: -W, maxX: 0, minZ: -HP / 2 - 2, maxZ: W / 2 },
    { minX: LC, maxX: LC + W, minZ: -W / 2, maxZ: HP / 2 + 2 },
  ];

  private raf = 0;
  private last = 0;
  private disposed = false;
  private cb: GameCallbacks;
  private container: HTMLElement;

  constructor(container: HTMLElement, cb: GameCallbacks) {
    this.container = container;
    this.cb = cb;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.25 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x020304);
    this.scene.fog = new THREE.FogExp2(0x030405, 0.022);
    this.camera.rotation.order = 'YXZ';

    THREE.DefaultLoadingManager.onLoad = () => {
      if (this.phase === 'loading') this.setPhase('ready');
    };

    this.mats = createSharedMaterials();
    const props = createPropMaterials();
    this.m0 = buildModule(this.mats, props, true);
    this.mNext = buildModule(this.mats, props, false);
    this.mPrev = buildModule(this.mats, props, false);
    const ext = createExteriorMaterials();
    this.exterior = buildExterior(ext.asphalt, ext.grass);
    this.scene.add(this.exterior);
    this.room = buildGuardRoom(this.mats, props);
    this.room.group.visible = false;
    this.scene.add(this.room.group);
    this.backDoor = this.buildBackDoor();
    this.backDoor.visible = false;
    this.m0.group.add(this.backDoor);
    // soft reflections for metal, glass and plastic
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.12;
    pmrem.dispose();
    this.mNext.group.position.set(MODULE_DX, 0, MODULE_DZ);
    this.mPrev.group.position.set(-MODULE_DX, 0, -MODULE_DZ);
    this.scene.add(this.m0.group, this.mNext.group, this.mPrev.group);

    this.scene.add(new THREE.HemisphereLight(0x8a96a8, 0x2a2620, 0.5));
    const addLight = (x: number, z: number, k = 1) => {
      const l = new THREE.PointLight(NORMAL_LIGHT, LIGHT_I * k, 14, 2);
      l.userData.base = LIGHT_I * k;
      l.position.set(x, H - 0.75, z);
      this.scene.add(l);
      this.lights.push(l);
    };
    for (const x of LIGHT_X) addLight(x, 0);
    addLight(-W / 2, -HP / 2, 2); // start passage
    addLight(LC + W / 2, HP / 2, 2); // end passage

    void createGuard()
      .then(({ person, torch, key }) => {
        if (this.disposed) return;
        this.guard = person;
        this.guardTorch = torch;
        this.guardKey = key;
        person.root.visible = false;
        this.scene.add(person.root);
      })
      .catch(() => undefined);

    this.updateSigns();
    this.resize();
    this.bind();
    this.applyCamera();
    // Fallback in case every texture was already cached and onLoad never fires.
    window.setTimeout(() => {
      if (this.phase === 'loading') this.setPhase('ready');
    }, 6000);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- public API
  start(): void {
    this.audio.unlock();
    if (this.startTime === 0) this.startTime = performance.now();
    this.requestLock();
    this.setPhase('playing');
    if (!this.introDone) this.beginIntro();
  }

  /** Skip the subtitle on screen (tap, Space or Enter). */
  skipLine(): void {
    if (this.curLine) this.lineT = lineDur(this.curLine);
  }

  /** Answer the ringing phone early (tap on the green button or E). */
  answerPhone(): void {
    if (this.phoneRinging) this.answer();
  }

  resume(): void {
    this.audio.unlock();
    this.requestLock();
    this.setPhase('playing');
  }

  pause(): void {
    if (this.phase === 'playing') this.setPhase('paused');
  }

  restart(): void {
    this.resetStory();
    this.count = 0;
    this.loops = 0;
    this.mistakes = 0;
    this.startTime = performance.now();
    this.px = -W / 2;
    this.pz = -HP / 2 + 0.6;
    this.yaw = Math.PI;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.finaleT = 0;
    this.visitedCorridor = false;
    this.setAnomaly(null);
    this.cb.onFade(0, 'black');
    this.audio.morning(false);
    this.audio.setHum(1);
    this.resume();
    this.beginIntro();
  }

  setMuted(m: boolean): void {
    this.audio.setMuted(m);
  }

  setPostFx(on: boolean): void {
    this.usePostFx = on;
    if (!on && this.postFx) {
      this.postFx.dispose();
      this.postFx = null;
    }
    if (on) this.ensurePostFx();
  }

  get postFxOn(): boolean {
    return this.usePostFx;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbind();
    this.audio.dispose();
    this.postFx?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    THREE.DefaultLoadingManager.onLoad = () => undefined;
  }

  /** Test hook: place the camera and force an anomaly. */
  debugSet(x: number, z: number, yaw: number, pitch = 0, anomalyId?: string): void {
    if (this.area === 'prologue') this.setArea('corridor');
    this.px = x;
    this.pz = z;
    this.yaw = yaw;
    this.pitch = pitch;
    if (anomalyId !== undefined) {
      const a = ANOMALIES.find((q) => q.id === anomalyId) ?? null;
      this.setAnomaly(a);
      this.updateSigns();
    }
  }

  debugKeys(codes: string[]): void {
    this.keys = new Set(codes);
  }

  // ---------------------------------------------------------------- setup
  private setPhase(p: GamePhase) {
    if (p !== 'playing') {
      this.touchMove.id = -1;
      this.touchLook.id = -1;
      this.cb.onJoystick?.(null);
    }
    this.phase = p;
    this.cb.onPhase(p);
  }

  private ensurePostFx() {
    if (!this.usePostFx || this.postFx) return;
    try {
      const { clientWidth: w, clientHeight: h } = this.container;
      this.postFx = new PostFx(this.renderer, this.scene, this.camera, 'medium', w, h, {
        ...DEFAULT_POSTFX_TUNING,
        ao: 0.55,
        aoRadius: 0.45,
        bloom: 0.1,
        bloomThreshold: 1.6,
        bloomRadius: 0.25,
        saturation: 0.78,
        contrast: 1.12,
        vignette: 0.45,
        grain: 0.045,
        shadowTint: [-0.006, 0.006, 0.014],
        highlightTint: [0.004, 0.012, 0.006],
      });
    } catch {
      this.postFx = null;
      this.usePostFx = false;
    }
  }

  private requestLock() {
    const el = this.renderer.domElement;
    if (matchMedia('(pointer: coarse)').matches) return;
    try {
      const r = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      r?.catch?.(() => undefined);
    } catch {
      /* ignore */
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'Escape' && this.phase === 'playing') this.setPhase('paused');
    if ((e.code === 'Space' || e.code === 'Enter') && this.phase === 'playing') this.skipLine();
    if (e.code === 'KeyE' && this.phase === 'playing') this.answerPhone();
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || document.pointerLockElement !== this.renderer.domElement) return;
    this.yaw -= e.movementX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.3, 1.3);
  };
  private onLockChange = () => {
    if (document.pointerLockElement !== this.renderer.domElement && this.phase === 'playing') {
      this.setPhase('paused');
    }
  };
  private onTouchStart = (e: TouchEvent) => {
    if (this.phase !== 'playing') return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth / 2 && this.touchMove.id < 0) {
        this.touchMove = { id: t.identifier, sx: t.clientX, sy: t.clientY, x: t.clientX, y: t.clientY };
        this.cb.onJoystick?.({ ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 });
      } else if (this.touchLook.id < 0) {
        this.touchLook = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    }
  };
  private onTouchMove = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.touchMove.id) {
        let dx = t.clientX - this.touchMove.sx;
        let dy = t.clientY - this.touchMove.sy;
        const l = Math.hypot(dx, dy);
        if (l > JOY_R) {
          dx = (dx / l) * JOY_R;
          dy = (dy / l) * JOY_R;
        }
        this.touchMove.x = this.touchMove.sx + dx;
        this.touchMove.y = this.touchMove.sy + dy;
        this.cb.onJoystick?.({ ox: this.touchMove.sx, oy: this.touchMove.sy, dx, dy });
      } else if (t.identifier === this.touchLook.id) {
        this.yaw -= (t.clientX - this.touchLook.x) * 0.005;
        this.pitch = THREE.MathUtils.clamp(this.pitch - (t.clientY - this.touchLook.y) * 0.005, -1.3, 1.3);
        this.touchLook.x = t.clientX;
        this.touchLook.y = t.clientY;
      }
    }
  };
  private onTouchEnd = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.touchMove.id) {
        this.touchMove.id = -1;
        this.cb.onJoystick?.(null);
      }
      if (t.identifier === this.touchLook.id) this.touchLook.id = -1;
    }
  };
  private onResize = () => this.resize();
  private onBlur = () => this.keys.clear();

  private bind() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onLockChange);
    const el = this.renderer.domElement;
    el.addEventListener('touchstart', this.onTouchStart, { passive: true });
    el.addEventListener('touchmove', this.onTouchMove, { passive: true });
    el.addEventListener('touchend', this.onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
  }

  private unbind() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postFx?.setSize(w, h);
  }

  // ---------------------------------------------------------------- loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.gameClock += dt;

    if (this.phase === 'playing') this.updatePlayer(dt);
    if (this.phase === 'finale') this.updateFinale(dt);
    if (this.phase === 'playing' || this.phase === 'finale') this.updateStory(dt);
    if (this.phase === 'playing') this.updateUpstairs(dt);
    if (this.phase === 'finished') this.updateEpilogue(dt);
    if (this.guard?.root.visible) this.updateGuard(dt);
    this.updateWorld(dt);
    this.applyCamera();

    if (this.usePostFx && this.phase !== 'loading') this.ensurePostFx();
    if (this.postFx) this.postFx.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  private applyCamera() {
    this.camera.position.set(this.px, EYE + Math.sin(this.bob) * 0.028, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private inside(x: number, z: number): boolean {
    const r = RADIUS;
    let ok = false;
    const pro = this.area === 'prologue';
    if (!pro && this.backDoor.visible && x < 0 && z < -HP / 2 + 0.12 + r) return false;
    for (const q of pro ? this.room.walkRects : this.walkRects) {
      if (x >= q.minX + r && x <= q.maxX - r && z >= q.minZ + r && z <= q.maxZ - r) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
    for (const o of pro ? this.room.obstacles : this.m0.obstacles) {
      if (x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r) return false;
    }
    return true;
  }

  private updatePlayer(dt: number) {
    let fwd = 0;
    let side = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) side += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) side -= 1;
    if (this.touchMove.id >= 0) {
      const dx = (this.touchMove.x - this.touchMove.sx) / (JOY_R * 0.8);
      const dy = (this.touchMove.y - this.touchMove.sy) / (JOY_R * 0.8);
      side += THREE.MathUtils.clamp(dx, -1, 1);
      fwd -= THREE.MathUtils.clamp(dy, -1, 1);
    }
    if (this.inputLocked) {
      fwd = 0;
      side = 0;
    }
    const touchFull =
      !this.inputLocked &&
      this.touchMove.id >= 0 &&
      Math.hypot(this.touchMove.x - this.touchMove.sx, this.touchMove.y - this.touchMove.sy) > JOY_R * 0.95;
    const running = k.has('ShiftLeft') || k.has('ShiftRight') || touchFull;
    const len = Math.hypot(fwd, side);
    if (len > 1) {
      fwd /= len;
      side /= len;
    }
    const speed = running ? RUN : WALK;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const tx = (fx * fwd + rx * side) * speed;
    const tz = (fz * fwd + rz * side) * speed;
    const a = 1 - Math.exp(-10 * dt);
    this.vx += (tx - this.vx) * a;
    this.vz += (tz - this.vz) * a;

    const nx = this.px + this.vx * dt;
    const nz = this.pz + this.vz * dt;
    if (this.inside(nx, nz)) {
      this.px = nx;
      this.pz = nz;
    } else if (this.inside(nx, this.pz)) {
      this.px = nx;
      this.vz *= 0.5;
    } else if (this.inside(this.px, nz)) {
      this.pz = nz;
      this.vx *= 0.5;
    } else {
      this.vx = this.vz = 0;
    }

    const sp = Math.hypot(this.vx, this.vz);
    this.bob += sp * dt * (running ? 3.4 : 3.9);
    this.stepDist += sp * dt;
    const stride = running ? 0.95 : 0.72;
    if (this.stepDist > stride) {
      this.stepDist = 0;
      this.audio.step(running);
      if (this.st.echoSteps) this.echoQueue.push(this.time + 0.42);
    }
    if (this.st.echoSteps && sp < 0.2 && this.echoTail <= 0 && this.echoQueue.length === 0 && Math.random() < dt * 0.4) {
      // steps keep coming after you stop
      for (let i = 0; i < 4; i++) this.echoQueue.push(this.time + 0.3 + i * 0.62);
      this.echoTail = 6;
    }
    this.echoTail -= dt;

    if (this.px > 2 && this.px < LC - 2) this.visitedCorridor = true;

    if (this.area === 'prologue') {
      if (this.px > this.room.stairsX && this.upstairsT < 0) this.goUpstairs();
      return;
    }
    // ---- loop triggers
    if (this.pz > HP / 2 && this.px > LC - 0.01) {
      this.px -= MODULE_DX;
      this.pz -= MODULE_DZ;
      this.resolveLoop(true);
    } else if (this.pz < -HP / 2 && this.px < 0.01) {
      this.px = -this.px - W;
      this.pz = -this.pz - HP;
      this.yaw += Math.PI;
      this.vx = -this.vx;
      this.vz = -this.vz;
      this.resolveLoop(false);
    }
  }

  private resolveLoop(forward: boolean) {
    if (!this.visitedCorridor) {
      // Turned around before reaching the corridor: nothing to judge.
      this.updateSigns();
      return;
    }
    this.visitedCorridor = false;
    this.loops++;
    this.backDoor.visible = false;
    const hadAnomaly = this.anomaly !== null;
    const correct = forward ? !hadAnomaly : hadAnomaly;
    if (correct) this.count++;
    else {
      this.count = 0;
      this.mistakes++;
    }
    this.storyOnLoop(correct);
    if (this.count >= TARGET) {
      this.setAnomaly(null);
      this.updateSigns();
      this.beginFinale();
      return;
    }
    // After a mistake (or at the start) show one normal loop so the player can relearn the corridor.
    const next = !correct || this.count === 0 ? null : Math.random() < 0.6 ? this.bag.next() : null;
    this.setAnomaly(next);
    this.updateSigns();
  }

  private setAnomaly(a: Anomaly | null) {
    resetModule(this.m0, this.mats);
    this.st = normalLoopState();
    this.anomaly = a;
    a?.apply(this.m0, this.mats, this.st);
    this.bellDone = false;
    this.creakDone = false;
    this.echoQueue = [];
    this.echoTail = 0;
    // lights
    this.lights.forEach((l, i) => {
      l.color.setHex(this.st.lightsColor ?? NORMAL_LIGHT);
      l.intensity = this.st.lightsOff.includes(i) ? 0 : l.userData.base;
    });
    this.m0.lightPanels.forEach((p, i) => {
      if (this.st.lightsColor !== null) p.emissive.setHex(this.st.lightsColor);
      if (this.st.lightsOff.includes(i)) p.emissiveIntensity = 0.02;
    });
    this.audio.setHum(this.st.lightsOff.length ? 0.5 : 1);
  }

  private updateSigns() {
    const fwd = this.anomaly ? 0 : this.count + 1;
    const back = this.anomaly ? this.count + 1 : 0;
    const show = (n: number): number | 'exit' => (n >= TARGET ? 'exit' : n);
    this.m0.signA.set(show(this.count));
    this.m0.signB.set(show(this.count));
    this.mNext.signA.set(show(fwd));
    this.mPrev.signB.set(show(back));
  }

  private beginFinale() {
    this.setPhase('finale');
    this.finaleT = 0;
    this.audio.bell(3.2, 0.14);
  }

  private updateFinale(dt: number) {
    this.finaleT += dt;
    const t = this.finaleT;
    // lights go out one by one, then fade to white
    const off = Math.floor(t / 0.45);
    this.lights.forEach((l, i) => {
      if (i < off) l.intensity = 0;
    });
    this.m0.lightPanels.forEach((p, i) => {
      if (i < off) p.emissiveIntensity = 0.02;
    });
    if (off > 0 && off <= this.lights.length && Math.abs(t - off * 0.45) < dt) this.audio.switchOff();
    if (Math.abs(t - 3.0) < dt) this.audio.thump(0.3);
    if (t > 3.2) this.cb.onFade(Math.min(1, (t - 3.2) / 1.6), 'white');
    if (t > 5.2 && this.phase === 'finale') {
      this.audio.setHum(0);
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.setPhase('finished');
      this.epiT = 0;
      this.epiStep = 0;
      this.cb.onFinish({
        seconds: Math.round((performance.now() - this.startTime) / 1000),
        loops: this.loops,
        mistakes: this.mistakes,
      });
    }
  }

  // ---------------------------------------------------------------- story
  private get phoneRinging(): boolean {
    return this.ringT >= 0;
  }
  private ringT = -1;

  private after(sec: number, fn: () => void) {
    this.timers.push({ at: this.time + sec, fn });
  }

  private say(lines: Line[], onDone?: () => void) {
    this.lines = lines.slice();
    this.lineOnDone = onDone ?? null;
    this.nextLine();
  }

  private nextLine() {
    if (this.curLine?.via === 'intercom' && this.lines[0]?.via !== 'intercom') this.audio.intercom(false);
    const l = this.lines.shift() ?? null;
    const prev = this.curLine;
    this.curLine = l;
    this.lineT = 0;
    if (this.guard) this.guard.talking = l?.who === 'guard' && l.via === 'voice';
    if (l?.act === 'give' && this.guard) {
      this.guard.play('Interact', 0.3, true);
      if (this.guardKey) this.guardKey.visible = true;
      this.audio.play('intercom_click', { vol: 0.25, rate: 1.6, delay: 0.7 });
      this.after(1.6, () => {
        if (this.guardKey) this.guardKey.visible = false;
      });
      this.after(1.8, () => this.guard?.play('Idle', 0.5));
    }
    if (l?.via === 'intercom' && prev?.via !== 'intercom') this.audio.intercom(true);
    if (l?.via === 'phone' && l.text.startsWith('...')) this.audio.phoneStatic();
    this.cb.onLine?.(l);
    if (!l) {
      const d = this.lineOnDone;
      this.lineOnDone = null;
      d?.();
    }
  }

  private clock(offset = 0): string {
    const t = Math.floor(this.gameClock + offset);
    const h = Math.floor(t / 3600) % 24;
    const m = Math.floor(t / 60) % 60;
    return `${h}:${String(m).padStart(2, '0')}`;
  }

  private setArea(a: 'prologue' | 'corridor') {
    this.area = a;
    const pro = a === 'prologue';
    this.room.group.visible = pro;
    this.m0.group.visible = this.mNext.group.visible = this.mPrev.group.visible = !pro;
    this.exterior.visible = !pro;
    this.lights.forEach((l) => (l.visible = !pro));
    if (this.guard) this.guard.root.visible = pro;
  }

  private beginIntro() {
    this.introDone = true;
    this.gameClock = 22 * 3600 + 4 * 60;
    this.setArea('prologue');
    this.px = this.room.start.x;
    this.pz = this.room.start.z;
    this.yaw = this.room.start.yaw;
    this.pitch = -0.08;
    this.vx = this.vz = 0;
    this.upstairsT = -1;
    this.loops = 0;
    this.backDoor.visible = true;
    const g = this.guard;
    this.inputLocked = true;
    if (g) {
      g.root.visible = true;
      g.root.position.set(this.room.guardSpot.x, 0, this.room.guardSpot.z);
      g.root.rotation.y = this.room.guardSpot.rotY;
      g.setOpacity(1);
      if (this.guardTorch) this.guardTorch.visible = false;
      g.play('Idle', 0.01);
      this.guardState = 'talk';
    }
    this.after(0.8, () =>
      this.say(INTRO, () => {
        this.inputLocked = false;
        // back to his monitors
        this.guardState = 'room';
        g?.lookAt(null);
      }),
    );
  }

  /** Walked onto the stairs: short fade, footsteps going up, then the second floor corridor. */
  private goUpstairs() {
    this.upstairsT = 0;
    this.inputLocked = true;
  }

  private updateUpstairs(dt: number) {
    if (this.upstairsT < 0) return;
    const prev = this.upstairsT;
    this.upstairsT += dt;
    const t = this.upstairsT;
    if (t < 0.7) this.cb.onFade(t / 0.7, 'black');
    // eight steps up in the dark, a little faster each time
    for (let i = 0; i < 8; i++) {
      const at = 0.6 + i * 0.36;
      if (prev < at && t >= at) this.audio.step(false, 0.9);
    }
    if (prev < 3.6 && t >= 3.6) {
      this.setArea('corridor');
      this.px = -W / 2;
      this.pz = -HP / 2 + 0.75;
      this.yaw = Math.PI;
      this.pitch = 0;
      this.vx = this.vz = 0;
      this.visitedCorridor = false;
      this.setAnomaly(null);
      this.updateSigns();
      this.audio.door(false);
    }
    if (t >= 3.6 && t < 4.6) this.cb.onFade(1 - (t - 3.6), 'black');
    if (t >= 4.6) {
      this.cb.onFade(0, 'black');
      this.upstairsT = -1;
      this.inputLocked = false;
      this.after(3.0, () => this.ring());
    }
  }

  /** Steel stairwell doors behind you on the first pass: the way down is closed. */
  private buildBackDoor(): THREE.Group {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x8fa39a, roughness: 0.5, metalness: 0.25 });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x2c3230, roughness: 0.5, metalness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0b0f12, roughness: 0.1, metalness: 0.3 });
    const wire = new THREE.MeshBasicMaterial({ color: 0x7f8a8a, transparent: true, opacity: 0.35 });
    const DH = 2.25;
    const z = -HP / 2 + 0.12;
    const b = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, zz: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, zz);
      g.add(mesh);
      return mesh;
    };
    // wall above the doors up to the ceiling
    const over = new THREE.Mesh(new THREE.PlaneGeometry(W, H - DH), this.mats.wallUpper);
    over.position.set(-W / 2, (DH + H) / 2, z);
    g.add(over);
    b(W, 0.08, 0.14, frameM, -W / 2, DH + 0.04, z);
    b(0.08, DH, 0.14, frameM, -W + 0.04, DH / 2, z);
    b(0.08, DH, 0.14, frameM, -0.04, DH / 2, z);
    const leafW = (W - 0.16) / 2;
    for (const side of [-1, 1]) {
      const cx = -W / 2 + side * (leafW / 2);
      b(leafW, DH - 0.03, 0.05, steel, cx, DH / 2, z + 0.02);
      // wired glass window
      b(0.42, 0.62, 0.055, glass, cx, 1.55, z + 0.022);
      for (let i = 0; i < 6; i++) b(0.42, 0.006, 0.058, wire, cx, 1.27 + i * 0.11, z + 0.023);
      for (let i = 0; i < 4; i++) b(0.006, 0.62, 0.058, wire, cx - 0.18 + i * 0.12, 1.55, z + 0.023);
      // push bar
      b(leafW * 0.75, 0.05, 0.06, this.mats.metal, cx, 1.0, z + 0.08);
      b(0.05, 0.12, 0.06, this.mats.metal, cx - side * leafW * 0.37, 1.0, z + 0.07);
      // kick plate
      b(leafW - 0.06, 0.22, 0.052, this.mats.metal, cx, 0.13, z + 0.022);
    }
    // centre strip where the leaves meet
    b(0.05, DH - 0.03, 0.065, frameM, -W / 2, DH / 2, z + 0.03);
    // small emergency lamp above the doors so they read in the dark
    const lampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3dc, emissiveIntensity: 1.0 });
    b(0.32, 0.08, 0.08, lampM, -W / 2, DH + 0.32, z + 0.05);
    const lamp = new THREE.PointLight(0xfff0d8, 1.6, 4, 2);
    lamp.position.set(-W / 2, DH + 0.2, z + 0.4);
    g.add(lamp);
    return g;
  }

  private updateGuard(dt: number) {
    const g = this.guard!;
    const cam = this.camera.position;
    if (this.guardState === 'talk') {
      g.lookAt(new THREE.Vector3(cam.x, cam.y, cam.z));
      const want = Math.atan2(cam.x - g.root.position.x, cam.z - g.root.position.z);
      let d = want - g.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.root.rotation.y += d * (1 - Math.exp(-2 * dt));
    } else if (this.guardState === 'room') {
      // turns back to the CCTV monitor on the south wall, glances at you when you are close
      const dist = Math.hypot(cam.x - g.root.position.x, cam.z - g.root.position.z);
      g.lookAt(dist < 2.2 ? new THREE.Vector3(cam.x, cam.y, cam.z) : null);
      const want = Math.PI * 0.85;
      let d = want - g.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.root.rotation.y += d * (1 - Math.exp(-1.5 * dt));
    }
    g.update(dt);
  }

  private ring() {
    this.ringT = 0;
    this.audio.phoneRing(true);
    this.audio.phoneVibrate();
    this.cb.onPhone?.({ mode: 'ringing', who: 'friend', time: this.clock() });
  }

  private answer() {
    this.ringT = -1;
    this.audio.phoneRing(false);
    this.callActive = true;
    this.callStart = this.time;
    this.cb.onPhone?.({ mode: 'call', who: 'friend', seconds: 0, time: this.clock() });
    this.say(CALL, () => {
      this.callActive = false;
      this.cb.onPhone?.({ mode: 'ended', who: 'friend', seconds: Math.round(this.time - this.callStart), time: this.clock() });
      this.after(1.6, () => this.cb.onPhone?.(null));
    });
  }

  private storyOnLoop(correct: boolean) {
    this.audio.eerie(this.count >= 5 ? 0.7 : this.count >= 3 ? 0.35 : 0);
    if (this.curLine || this.callActive || this.phoneRinging) return;
    if (correct) {
      const ev = BY_COUNT[this.count];
      if (!ev || this.playedCounts.has(this.count)) return;
      this.playedCounts.add(this.count);
      if (ev === 'sms') {
        this.after(1.5, () => {
          this.audio.sms();
          this.cb.onPhone?.({ mode: 'sms', who: 'unknown', text: UNKNOWN_SMS, time: this.clock() });
          this.after(5.5, () => this.cb.onPhone?.(null));
        });
      } else this.after(1.4, () => this.say(ev));
    } else if (this.mistakes > 0) {
      const l = ON_MISTAKE[this.mistakeLine++ % ON_MISTAKE.length];
      this.after(1.0, () => this.say([l]));
    }
  }

  private updateStory(dt: number) {
    // timers
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= this.time);
      this.timers = this.timers.filter((t) => t.at > this.time);
      due.forEach((t) => t.fn());
    }
    if (this.curLine) {
      this.lineT += dt;
      if (this.lineT >= lineDur(this.curLine)) this.nextLine();
    }
    if (this.ringT >= 0) {
      this.ringT += dt;
      if (this.ringT > 4.2) this.answer();
    }
    if (this.callActive) {
      const sec = Math.floor(this.time - this.callStart);
      if (Math.floor(this.time - this.callStart - dt) !== sec)
        this.cb.onPhone?.({ mode: 'call', who: 'friend', seconds: sec, time: this.clock(), glitch: this.curLine?.text.startsWith('...') });
    }
  }

  private updateEpilogue(dt: number) {
    if (this.epiT < 0) return;
    this.epiT += dt;
    const t = this.epiT;
    const step = t > 13 ? 4 : t > 9 ? 3 : t > 4.5 ? 2 : t > 0.6 ? 1 : 0;
    if (step === this.epiStep) return;
    this.epiStep = step;
    if (step === 1) {
      this.audio.morning(true);
      this.alarm = this.audio.alarm();
    }
    if (step === 2) {
      try {
        this.alarm?.stop();
      } catch {
        /* ignore */
      }
      this.alarm = null;
      this.audio.sms();
      this.cb.onPhone?.({ mode: 'sms', who: 'friend', text: MORNING_SMS, time: '07:30' });
    }
    if (step === 3) this.cb.onLine?.(MORNING_THOUGHT);
    if (step === 4) {
      this.cb.onLine?.(null);
      this.cb.onPhone?.(null);
      this.epiT = -1;
    }
    this.cb.onEpilogue?.(step);
  }

  private resetStory() {
    this.timers = [];
    this.lines = [];
    this.curLine = null;
    this.lineOnDone = null;
    this.playedCounts.clear();
    this.mistakeLine = 0;
    this.ringT = -1;
    this.callActive = false;
    this.audio.phoneRing(false);
    this.audio.intercom(false);
    this.audio.eerie(0);
    try {
      this.alarm?.stop();
    } catch {
      /* ignore */
    }
    this.alarm = null;
    this.epiT = -1;
    this.epiStep = 0;
    this.cb.onLine?.(null);
    this.cb.onPhone?.(null);
    this.cb.onEpilogue?.(0);
  }

  private updateWorld(dt: number) {
    const st = this.st;
    // clock hands (all modules run the same normal clock; M0 may run backwards)
    const setClock = (m: ModuleHandle, secs: number) => {
      const s = secs % 60;
      const mi = (secs / 60) % 60;
      const h = (secs / 3600) % 12;
      m.clockHands.second.rotation.z = (s / 60) * Math.PI * 2;
      m.clockHands.minute.rotation.z = (mi / 60) * Math.PI * 2;
      m.clockHands.hour.rotation.z = (h / 12) * Math.PI * 2;
    };
    setClock(this.mNext, this.gameClock);
    setClock(this.mPrev, this.gameClock);
    if (st.clockDir === 1) setClock(this.m0, this.gameClock);
    else {
      const secs = this.gameClock + this.time * (st.clockDir - 1);
      setClock(this.m0, ((secs % 43200) + 43200) % 43200);
    }

    if (st.portraitWatch) {
      const p = this.m0.portrait.position;
      // the portrait faces -z when rotation.y = 0; turn it towards the player, clamped
      const target = THREE.MathUtils.clamp(Math.atan2(-(this.px - p.x), -(this.pz - p.z)), -0.9, 0.9);
      this.m0.portrait.rotation.y += (target - this.m0.portrait.rotation.y) * Math.min(1, dt * 3);
    }

    if (st.flickerIdx >= 0 && this.phase !== 'finale') {
      const on = Math.sin(this.time * 31) > -0.2 && Math.random() > 0.08;
      const p = this.m0.lightPanels[st.flickerIdx];
      p.emissiveIntensity = on ? 1.5 : 0.05;
      this.lights[st.flickerIdx].intensity = on ? LIGHT_I : 0.4;
    }

    if (st.benchFloat) this.m0.bench.position.y = 0.32 + Math.sin(this.time * 1.3) * 0.04;

    if (st.coolerGurgle) {
      this.gurgleT -= dt;
      if (this.gurgleT <= 0) {
        this.gurgleT = 2.2 + Math.random() * 2;
        if (Math.abs(this.px - (LC - 3.4)) < 14) this.audio.gurgle();
      }
    }

    if (st.figureVanish && this.m0.figure.visible) {
      const f = this.m0.figure;
      f.rotation.y = Math.atan2(this.px - f.position.x, this.pz - f.position.z);
      if (this.px > FIGURE_VANISH_X) {
        f.visible = false;
        this.audio.thump(0.18);
      }
    }

    if (st.creepDoor >= 0 && !this.creakDone && this.px > 0.5 && this.px < 4) {
      this.creakDone = true;
      this.audio.creak();
    }
    if (st.creepDoor >= 0) {
      const d = this.m0.doors[st.creepDoor].pivot;
      // slowly closes as you get near
      const dist = Math.abs(this.px - d.position.x);
      const target = dist < 3 ? -0.15 : -1.1;
      d.rotation.y += (target - d.rotation.y) * Math.min(1, dt * 0.8);
    }

    if (st.bellOnce && !this.bellDone && this.px > LC * 0.45) {
      this.bellDone = true;
      this.audio.bell(1.6, 0.05);
    }

    while (this.echoQueue.length && this.echoQueue[0] <= this.time) {
      this.echoQueue.shift();
      this.audio.echoStep(Math.sin(this.time) * 0.3);
    }
  }
}
