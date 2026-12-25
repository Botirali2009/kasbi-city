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
    this.scene.add(buildExterior(ext.asphalt, ext.grass));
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
    this.audio.setHum(1);
    this.resume();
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
    for (const q of this.walkRects) {
      if (x >= q.minX + r && x <= q.maxX - r && z >= q.minZ + r && z <= q.maxZ - r) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
    for (const o of this.m0.obstacles) {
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
    const touchFull =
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
    const hadAnomaly = this.anomaly !== null;
    const correct = forward ? !hadAnomaly : hadAnomaly;
    if (correct) this.count++;
    else {
      this.count = 0;
      this.mistakes++;
    }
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
    if (off > 0 && Math.abs(t - off * 0.45) < dt) this.audio.thump(0.25);
    if (t > 3.2) this.cb.onFade(Math.min(1, (t - 3.2) / 1.6), 'white');
    if (t > 5.2 && this.phase === 'finale') {
      this.audio.setHum(0);
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.setPhase('finished');
      this.cb.onFinish({
        seconds: Math.round((performance.now() - this.startTime) / 1000),
        loops: this.loops,
        mistakes: this.mistakes,
      });
    }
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
