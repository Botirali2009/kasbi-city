import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PostFx, DEFAULT_POSTFX_TUNING } from '../../engine/postFx';
import { buildModule, CLUE_POS, createExteriorMaterials, createSharedMaterials, type ModuleHandle, type SharedMaterials } from './corridorModule';
import { clueThumbs, makeClassPhoto } from './canvasArt';
import type { StudentChairSpec, StudentDeskSpec } from '../../engine/geometryBuilder';
import { buildClassroomFurniture } from '../../world/classroomFurniture';
import { buildTeacherAndBoards } from '../../world/teacherAndBoards';
import { drawOn, loadProp } from './models';
import { createPropMaterials } from './props';
import { buildExterior, type ExteriorHandle } from './exterior';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DOOR_X, H, HP, LC, LIGHT_X, MODULE_DX, MODULE_DZ, W } from './layout';
import {
  ANOMALIES,
  AnomalyBag,
  CLUES,
  FIGURE_VANISH_X,
  normalLoopState,
  NORMAL_LIGHT,
  resetModule,
  type Anomaly,
  type LoopState,
} from './anomalies';
import { NavbatchiAudio } from './audio';
import { isVoiced, voiceId } from './voice';
import { createGuard, createPlayerBody, createShadowGirl, createWoman, makeHerPhone, type Person, type PlayerBody } from './people';
import { buildGuardRoom, ROOM_ORIGIN, type GuardRoomHandle } from './guardRoom';
import {
  H_BELL,
  H_BELL_AT,
  H_FAST,
  H_GUARD_1,
  H_GUARD_2,
  H_INTERCOM,
  H_JOURNAL_AGAIN,
  H_JOURNAL_FIRST,
  H_MOM,
  H_MOM_2,
  H_RATE,
  H_SCHOOL,
  H_START,
  H_TEACHER_1,
  H_TEACHER_2,
  H_UNKNOWN,
  H_WAKE_THOUGHT,
  H_ALL_FOUND,
  H_ANSWER_NAME,
  H_ANSWER_WHO,
  H_BREAK,
  H_DPHONE_CHAT,
  H_DPHONE_CODE,
  H_DPHONE_LOCKED,
  H_DPHONE_THOUGHT,
  H_GUARD_ASK,
  H_GUARD_BOX,
  H_GUARD_BUSY,
  H_GUARD_BYE,
  H_GUARD_DONE,
  H_GUARD_DUNNO,
  H_GUARD_GIVE,
  H_GUARD_LATER,
  H_GUARD_LIE,
  H_GUARD_MINE,
  H_GUARD_NAME,
  H_GUARD_NOTHING,
  H_LOCKER_AGAIN,
  H_LOCKER_FIRST,
  H_MUSEUM_UNTIL,
  H_REPLY_NAME,
  H_REPLY_WHO,
  H_REVEAL_THOUGHT,
  H_SHELF,
  H_TURSUNOY_BELL,
  H_TURSUNOY_BELL_AGAIN,
  H_TURSUNOY_BYE,
  H_TURSUNOY_HI,
  H_TURSUNOY_LATER,
  H_TURSUNOY_LEGEND,
  H_TURSUNOY_LEGEND_2,
  H_TURSUNOY_THINGS,
  H_TURSUNOY_WHAT,
  H_UNKNOWN_KNOWN,
} from './halqaStory';
import { chatThumb, journalImage, journalThumb, makeJournalCover, makeJournalSpread, scarfLabelImage, scarfThumb, shelfImage, shelfThumb } from './canvasArt';
import { BAG_LINES, CLASS_LIST, CLUE_THOUGHTS, LIST_THOUGHT, NOTE_THOUGHT, NOTEBOOK_THOUGHT } from './story';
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
  /** The classroom key the guard hands you: shown as an icon while you carry it. */
  onKey?: (has: boolean) => void;
  /** Pictures of the missing girl's traces you have found so far (ids in the order found). */
  onClues?: (found: string[], thumbs: Record<string, string>) => void;
  /** Chapter 2: the game clock (HH:MM), null hides it. */
  onClock?: (text: string | null) => void;
  /** Chapter 2: something within reach can be used (E or the on-screen button): read, look at, or talk to. */
  onPrompt?: (kind: PromptKind | null) => void;
  /** Chapter 2: what you can say now (null hides the choices). Keys 1..n or a tap pick one. */
  onChoices?: (opts: string[] | null) => void;
  /** Chapter 2: you carry her phone from the lost-property box (tap it, or Q, to look at it). */
  onItem?: (has: boolean) => void;
  /** Where the phone in your hand shows its screen (px in the game view), null while it is lowered. */
  onPhoneRect?: (r: { x: number; y: number; w: number; h: number } | null) => void;
  /** The player's body and hand have loaded: from now on the phone is held in the hand. */
  onHand?: () => void;
}

export type PromptKind = 'read' | 'look' | 'talk';

/** The four traces that, together, tell what happened to her. */
const H_KEY_CLUES = ['journal', 'dphone', 'museum', 'unknown'];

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
  private area: 'prologue' | 'corridor' | 'home' = 'corridor';
  private home!: THREE.Group;
  private homePhone!: THREE.MeshBasicMaterial;
  private homeEyeY = 0.8;
  private room!: GuardRoomHandle;
  private exterior!: THREE.Object3D;
  private exteriorH!: ExteriorHandle;
  private backDoor!: THREE.Group;
  private upstairsT = -1;
  private guard: Person | null = null;
  private guardTorch: THREE.SpotLight | null = null;
  private guardKey: THREE.Object3D | null = null;
  private guardHand: THREE.Object3D | null = null;
  /** Seconds since the key handover started (-1 = not happening). */
  private keyT = -1;
  private keyV = new THREE.Vector3();
  private keyW = new THREE.Vector3();
  private guardState: 'hidden' | 'talk' | 'room' = 'hidden';
  private inputLocked = false;
  private hasKey = false;
  /** Her traces you turned back from; kept through mistakes, cleared only on a new run. */
  private found: string[] = [];
  private thumbs: Record<string, string> = {};
  private finalRoom!: THREE.Group;
  private finalNotebook!: THREE.Object3D;
  private fullEnding = false;
  private listThought = false;
  /** After the eighth corridor: door 202 waits for the key, then opens onto the finale. */
  private finalState: 'none' | 'wait' | 'open' = 'none';
  private finalT = 0;
  private finalFromZ = 0;
  private nightFog = new THREE.FogExp2(0x030405, 0.022);
  private finalRoomLights: THREE.PointLight[] = [];
  private notebookShown = false;
  private wakeFade: 'black' | 'white' = 'black';
  private hemi!: THREE.HemisphereLight;
  private dayFog = new THREE.FogExp2(0xd8dde2, 0.006);
  // ---- chapter 2 "Halqa": the 25 May loop
  private chapter: 1 | 2 = 1;
  private hDay = 0;
  private hClock = H_START;
  private hWakeT = -1;
  private hTravelT = -1;
  private hBellT = -1;
  private hDoorOpen = false;
  private hDoorT = 0;
  private hGuardSaid = false;
  private hIntercomSaid = false;
  private hJournalOpen = false;
  private hJournalToday = false;
  private hPrompt: PromptKind | null = null;
  /** What the prompt is for: 'journal', 'locker', 'guard', 'tursunoy' or 'shelf'. */
  private hTarget: string | null = null;
  /** A scene with a person or a thing is running: no other prompt until it ends. */
  private hBusy = false;
  private hChoiceFn: ((i: number) => void) | null = null;
  private hChoiceN = 0;
  /** How many mornings the unknown number has written (kept across loops, like the notebook). */
  private hSmsSeen = 0;
  /** The morning text waits for your answer (or for you to put the phone down). */
  private hSmsWait = false;
  private hThread: { me: boolean; text: string; time?: string }[] = [];
  private hHasDPhone = false;
  private hDPhone: 'lock' | 'chat' | null = null;
  private hCode = '';
  private hCodeWrong = 0;
  private hLockHinted = false;
  private hGuardGave = false;
  private hTursunoySaid = false;
  private hTursunoyGone = 0;
  private hLockerT = -1;
  private hAllSaid = false;
  private giveItem: 'key' | 'dphone' = 'key';
  private herPhone: THREE.Object3D | null = null;
  private tursunoy: Person | null = null;
  private lockerPos = new THREE.Vector3();
  private hImgs: Record<string, string> = {};
  private hScene: string | null = null;
  /** Debug only (tests): run game time faster than real time. */
  timeScale = 1;
  /** The class journal on the desk, and the open copy you hold up to read (attached to the camera). */
  private journalDesk: THREE.Object3D | null = null;
  private journalHeld: THREE.Group | null = null;
  private journalK = 0;
  private journalWant = 0;
  private hClockText = '';
  private hFast = false;
  private hNotebook: string[] = [];
  private hJournalImg = '';
  private shadowGirls: Person[] = [];
  private journalPos = new THREE.Vector3();
  private finalObstacles: Rect[] = [];
  private homeObstacles: Rect[] = [];
  private teacher: Person | null = null;
  private guardGiveUntil = 0;
  private player: PlayerBody | null = null;
  private phoneUp = false;
  private phoneRaise = 0;
  private phoneRectKey = '';
  private mom: Person | null = null;
  private hTeacherSaid = false;
  private hTeacherT = -1;
  private hMomT = -1;
  private hMomSaid = false;
  private hMomBye = -1;
  private finalGlow!: THREE.Group;
  private finalLight!: THREE.PointLight;
  private finalInside!: THREE.Mesh;
  private marker!: HTMLDivElement;
  private markerArrow!: HTMLDivElement;
  private markerV = new THREE.Vector3();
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
    // the phone in your hand goes up whenever something is on its screen
    this.cb = {
      ...cb,
      onPhone: (p) => {
        this.phoneUp = p !== null;
        cb.onPhone?.(p);
      },
    };
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.25 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.localClippingEnabled = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x020304);
    this.scene.fog = this.nightFog;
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
    this.exteriorH = buildExterior(ext);
    this.exterior = this.exteriorH.group;
    this.scene.add(this.exterior);
    this.room = buildGuardRoom(this.mats, props);
    this.room.group.visible = false;
    this.scene.add(this.room.group);
    this.backDoor = this.buildBackDoor();
    this.backDoor.visible = false;
    this.m0.group.add(this.backDoor);
    this.buildFinalDoor();
    this.buildFinalRoom();
    this.buildHome();
    this.thumbs = clueThumbs();
    this.thumbs.journal = journalThumb();
    this.thumbs.scarf = scarfThumb();
    this.thumbs.dphone = chatThumb('dphone');
    this.thumbs.museum = shelfThumb();
    this.thumbs.unknown = chatThumb('unknown');
    this.lockerPos.set((DOOR_X[1] + DOOR_X[2]) / 2 + 0.2, 1.4, W / 2 - 0.45);
    this.herPhone = makeHerPhone();
    this.scene.add(this.herPhone);
    this.buildMarker(container);
    // soft reflections for metal, glass and plastic
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.12;
    pmrem.dispose();
    this.mNext.group.position.set(MODULE_DX, 0, MODULE_DZ);
    this.mPrev.group.position.set(-MODULE_DX, 0, -MODULE_DZ);
    this.scene.add(this.m0.group, this.mNext.group, this.mPrev.group);

    this.hemi = new THREE.HemisphereLight(0x8a96a8, 0x2a2620, 0.5);
    this.scene.add(this.hemi);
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
      .then(({ person, torch, key, hand }) => {
        if (this.disposed) return;
        this.guard = person;
        this.guardTorch = torch;
        this.guardKey = key;
        this.guardHand = hand;
        this.scene.add(key);
        person.root.visible = false;
        this.scene.add(person.root);
      })
      .catch(() => undefined);

    this.scene.add(this.camera);
    void createPlayerBody()
      .then((pb) => {
        if (this.disposed) return;
        this.player = pb;
        pb.body.root.visible = false;
        this.scene.add(pb.body.root);
        this.camera.add(pb.arm);
        this.camera.updateMatrixWorld(true);
        pb.pose();
        pb.arm.visible = false;
        if (this.chapter === 2) pb.setOutfit('shirt');
        this.cb.onHand?.();
      })
      .catch(() => undefined);
    for (const dark of [true, false])
      void createShadowGirl(dark)
        .then((p) => {
          if (this.disposed) return;
          (dark ? this.m0.figure : this.exteriorH.figure).add(p.root);
          this.shadowGirls.push(p);
        })
        .catch(() => undefined);
    void createWoman('teacher')
      .then((p) => {
        if (this.disposed) return;
        this.teacher = p;
        p.root.visible = false;
        this.scene.add(p.root);
      })
      .catch(() => undefined);
    void createWoman('tursunoy')
      .then((p) => {
        if (this.disposed) return;
        this.tursunoy = p;
        p.root.visible = false;
        this.scene.add(p.root);
      })
      .catch(() => undefined);
    void createWoman('mom')
      .then((p) => {
        if (this.disposed) return;
        this.mom = p;
        p.root.visible = false;
        this.scene.add(p.root);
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
    if (!this.introDone) {
      // #/ichki-yakun opens the chapter at corridor 7 (…-toliq: with all five traces found), to see the ending
      const h = window.location.hash;
      if (h.startsWith('#/ichki-yakun')) this.beginAtEnd(h.includes('toliq'));
      else if (h.startsWith('#/ichki-halqa')) this.startHalqa();
      else this.beginIntro();
    }
  }

  /** Straight to the seventh corridor with the key in hand: one more correct pass reaches door 202. */
  private beginAtEnd(full: boolean) {
    this.beginIntro();
    this.resetStory();
    this.inputLocked = false;
    this.guardState = 'room';
    this.keyT = -1;
    this.hasKey = true;
    this.cb.onKey?.(true);
    this.found = full ? CLUES.map((c) => c.id) : [];
    this.cb.onClues?.(this.found.slice(), this.thumbs);
    for (let i = 1; i <= 7; i++) this.playedCounts.add(i);
    this.count = 7;
    this.loops = 7;
    this.setArea('corridor');
    this.backDoor.visible = false;
    this.px = -W / 2;
    this.pz = -HP / 2 + 0.75;
    this.yaw = Math.PI;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.visitedCorridor = false;
    this.setAnomaly(null);
    this.updateSigns();
  }

  /** Skip the subtitle on screen (tap, Space or Enter). */
  skipLine(): void {
    // a line can't be skipped in its first second, so a stray tap doesn't swallow the dialogue
    if (this.curLine && this.lineT > 1.0) this.lineT = lineDur(this.curLine);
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
    if (this.chapter === 2) {
      this.hDay = Math.max(0, this.hDay - 1);
      this.resume();
      this.hBeginDay();
      return;
    }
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
    this.marker?.remove();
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
      const a = [...ANOMALIES, ...CLUES].find((q) => q.id === anomalyId) ?? null;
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
    // the pause menu stops the whole world: clocks, people, scripted scenes and every sound
    this.audio.pause(p === 'paused');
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
    if (e.code === 'KeyE' && this.phase === 'playing') {
      if (this.chapter === 2) {
        if (this.hSmsWait && this.hThreadReplies().length) this.dismissSms();
        else this.interact();
      } else this.answerPhone();
    }
    if (this.chapter === 2 && this.phase === 'playing') {
      const d = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2];
      if (d !== undefined) {
        const n = Number(d);
        if (this.hDPhone === 'lock') this.phoneDigit(d);
        else if (this.hChoiceFn && n >= 1 && n <= this.hChoiceN) this.choose(n - 1);
        else if (this.hSmsWait && n >= 1) this.smsReply(n - 1);
      }
      if (e.code === 'Backspace') this.phoneBack();
      if (e.code === 'KeyQ') this.openHerPhone();
    }
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || document.pointerLockElement !== this.renderer.domElement) return;
    this.yaw -= e.movementX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.3, 1.3);
  };
  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked) this.cursorFree = false;
    else if (this.phase === 'playing' && !this.cursorFree) this.setPhase('paused');
  };
  /** On a computer the mouse is captured for looking around: let it go while there is something to click
   *  (answers in a talk, the reply under a text), without pausing the game. */
  private cursorFree = false;
  private freeCursor() {
    if (document.pointerLockElement !== this.renderer.domElement) return;
    this.cursorFree = true;
    document.exitPointerLock?.();
  }
  /** Take the mouse back once the answer is picked (a click or a key press lets the browser do it). */
  private takeCursor() {
    if (!this.cursorFree) return;
    this.requestLock();
  }
  /** A click on the scene while the mouse is free takes it back for looking around. */
  private onCanvasDown = () => {
    if (this.phase !== 'playing' || document.pointerLockElement === this.renderer.domElement) return;
    if (this.hChoiceFn || this.hSmsWait) return;
    this.requestLock();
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
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasDown);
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
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasDown);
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
    const real = Math.min(0.05, (now - this.last) / 1000) * this.timeScale;
    this.last = now;
    const dt = this.phase === 'paused' ? 0 : real;
    this.time += dt;
    this.gameClock += dt;

    if (this.phase === 'playing') this.updatePlayer(dt);
    if (this.phase === 'finale') this.updateFinale(dt);
    if (this.phase === 'playing' || this.phase === 'finale') this.updateStory(dt);
    if (this.phase === 'playing') this.updateUpstairs(dt);
    if (this.phase === 'finished') this.updateEpilogue(dt);
    if (this.chapter === 2) this.updateHalqa(dt);
    if (this.guard?.root.visible) this.updateGuard(dt);
    this.updateKeyHandover(dt);
    this.updateWorld(dt);
    if (this.phase === 'playing') this.updateFinalDoor(dt);
    this.applyCamera();
    this.updatePlayerBody(dt);
    this.updateMarker();

    if (this.usePostFx && this.phase !== 'loading') this.ensurePostFx();
    if (this.postFx) this.postFx.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  private applyCamera() {
    const y =
      this.area === 'home'
        ? this.homeEyeY + (this.chapter === 2 && this.hWakeT < 0 ? Math.sin(this.bob) * 0.028 : 0)
        : EYE + Math.sin(this.bob) * 0.028;
    this.camera.position.set(this.px, y, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private inside(x: number, z: number): boolean {
    const r = RADIUS;
    let ok = false;
    if (this.area === 'home') return this.insideHome(x, z);
    if (this.chapter === 2 && this.area === 'corridor') {
      // no way round the far bend today; 202 is open once you reach it
      if (x > LC && z > W / 2 + 0.3) return false;
      if (this.hDoorOpen && z > W / 2 - r) return this.insideRoom202(x, z);
    }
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

  private insideHome(x: number, z: number): boolean {
    const r = RADIUS;
    const lx = x - this.home.position.x;
    const lz = z - this.home.position.z;
    if (lx < -1.7 + r || lx > 1.7 - r || lz < -2 + r || lz > 2 - r) return false;
    for (const o of this.homeObstacles) if (lx > o.minX - r && lx < o.maxX + r && lz > o.minZ - r && lz < o.maxZ + r) return false;
    return true;
  }

  private insideRoom202(x: number, z: number): boolean {
    const r = RADIUS;
    const hw = W / 2;
    const dx = DOOR_X[1];
    // the doorway is narrow: let the body squeeze through it (smaller radius between the jambs)
    const inDoor = x > dx - 0.5 + 0.1 && x < dx + 0.5 - 0.1 && z < hw + 0.4;
    const inRoom = x > dx - 3.2 + 0.25 + r && x < dx + 3.2 - 0.25 - r && z > hw + 0.15 && z < hw + 6.6 - 0.2 - r;
    if (!inDoor && !inRoom) return false;
    for (const o of this.finalObstacles) if (x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r) return false;
    const t = this.teacher;
    if (t?.root.visible && Math.hypot(x - t.root.position.x, z - t.root.position.z) < 0.25 + r) return false;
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

    // walking at the open door of 202: slide towards the middle of the doorway instead of stopping at the jamb
    if (this.chapter === 2 && this.area === 'corridor' && this.hDoorOpen) {
      const dxr = DOOR_X[1] - this.px;
      const nearDoor = Math.abs(dxr) < 1.1 && this.pz > W / 2 - 0.9 && this.pz < W / 2 + 0.5;
      if (nearDoor && this.vz > 0.05) this.vx += (dxr * 4 - this.vx) * Math.min(1, dt * 6) * Math.min(1, this.vz / 0.6);
    }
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

    if (this.area === 'home') {
      const lx = this.px - this.home.position.x;
      const lz = this.pz - this.home.position.z;
      if (!this.inputLocked && lz > 1.4 && Math.abs(lx + 0.05) < 0.5 && this.hTravelT < 0) this.hGoSchool();
      return;
    }
    if (this.area === 'prologue') {
      if (this.room.onStairs(this.px, this.pz) && this.upstairsT < 0) this.goUpstairs();
      return;
    }
    if (this.chapter === 2) return;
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
    if (this.finalState !== 'none') {
      // already on the last corridor: door 202 stays where it is
      this.updateSigns();
      return;
    }
    this.loops++;
    this.backDoor.visible = false;
    const hadAnomaly = this.anomaly !== null;
    const correct = forward ? !hadAnomaly : hadAnomaly;
    if (correct) this.count++;
    else {
      this.count = 0;
      this.mistakes++;
    }
    const clueLine = correct && this.anomaly && this.anomaly.id.startsWith('clue_') ? this.foundClue(this.anomaly.id) : null;
    this.storyOnLoop(correct, clueLine);
    if (this.count >= TARGET) {
      this.setAnomaly(null);
      this.updateSigns();
      this.finalState = 'wait';
      this.finalT = 0;
      this.finalGlow.visible = true;
      return;
    }
    // After a mistake (or at the start) show one normal loop so the player can relearn the corridor.
    // About two loops in three change something. From the third correct loop on most changes are small ones,
    // and from the sixth only small ones, so the end of the night asks for a careful look.
    const subtle = this.count >= 6 || (this.count >= 3 && Math.random() < 0.7);
    let next: Anomaly | null =
      !correct || this.count === 0 ? null : Math.random() < 0.66 ? (subtle ? this.bag.nextSubtle() : this.bag.next()) : null;
    // Her traces turn up now and then among the other changes, in any order and never on a schedule.
    // Finding all five (for the notebook in 202) takes a longer, more careful night.
    if (correct && this.count > 0) {
      const open = CLUES.filter((c) => c.from <= this.count && !this.found.includes(c.id) && c.id !== this.anomaly?.id);
      const clue = open.length ? open[Math.floor(Math.random() * open.length)] : undefined;
      if (clue && Math.random() < 0.3) next = clue;
    }
    this.setAnomaly(next);
    this.updateSigns();
  }

  private setAnomaly(a: Anomaly | null) {
    resetModule(this.m0, this.mats);
    this.st = normalLoopState();
    this.anomaly = a;
    a?.apply(this.m0, this.mats, this.st);
    this.exteriorH.figure.visible = this.st.yardFigure;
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
    if (this.chapter === 2) {
      for (const m of [this.m0, this.mNext, this.mPrev]) m.signBoards.a.visible = m.signBoards.b.visible = false;
      return;
    }
    const fwd = this.anomaly ? 0 : this.count + 1;
    const back = this.anomaly ? this.count + 1 : 0;
    const show = (n: number): number | 'exit' => (n >= TARGET ? 'exit' : n);
    this.m0.signA.set(show(this.count));
    this.m0.signB.set(show(this.count));
    this.mNext.signA.set(show(fwd));
    this.mPrev.signB.set(show(back));
    // one board per corridor: going forward you see the next corridor's start board,
    // turning back you see the previous corridor's end board; never two at once
    this.m0.signBoards.b.visible = false;
    this.mNext.signBoards.b.visible = false;
    this.mPrev.signBoards.a.visible = false;
    this.m0.signBoards.a.visible = true;
    this.mNext.signBoards.a.visible = true;
    this.mPrev.signBoards.b.visible = true;
  }

  private beginFinale() {
    this.setPhase('finale');
    this.finaleT = 0;
  }

  private updateFinale(dt: number) {
    this.finaleT += dt;
    const t = this.finaleT;
    // corridor lights go out one by one behind you, then everything fades to dark
    const off = Math.floor(t / 0.45);
    this.lights.forEach((l, i) => {
      if (i < off) l.intensity = 0;
    });
    this.m0.lightPanels.forEach((p, i) => {
      if (i < off) p.emissiveIntensity = 0.02;
    });
    if (off > 0 && off <= this.lights.length && Math.abs(t - off * 0.45) < dt) this.audio.switchOff();
    if (Math.abs(t - 3.0) < dt) this.audio.thump(0.3);
    // keep walking towards the light in 202 while it swells, then everything goes dark
    const hw = W / 2;
    this.pz = Math.min(hw + 0.85, this.pz + dt * 0.2);
    this.pitch += (-0.8 - this.pitch) * (1 - Math.exp(-1.5 * dt));
    const swell = 1 + Math.min(9, Math.max(0, t - 0.6) * 4);
    this.finalRoomLights[0].intensity = 3.2 * swell;
    this.finalRoomLights[1].intensity = 2.2 * swell;
    this.finalLight.intensity = Math.max(this.finalLight.intensity, 2 * swell);
    if (t > 2.8) this.cb.onFade(Math.min(1, (t - 2.8) / 1.6), 'black');
    if (t > 5.2 && this.phase === 'finale') {
      this.audio.setHum(0);
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.lines = [];
      this.curLine = null;
      this.cb.onLine?.(null);
      this.setPhase('finished');
      this.epiT = 0;
      this.epiStep = 0;
      this.listThought = false;
      this.notebookShown = false;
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
    // fetch the recordings of the coming lines while the first one plays
    for (const l of this.lines) if (isVoiced(l)) void this.audio.loadVoice(voiceId(l));
    // a recording that isn't decoded yet (the very first line of the game) is worth a short wait,
    // so the line is heard and not only read
    const first = this.lines[0];
    if (first && isVoiced(first) && this.audio.voiceLength(voiceId(first)) === null && this.audio.ready) {
      const token = ++this.sayToken;
      let started = false;
      const go = () => {
        if (started || token !== this.sayToken) return;
        started = true;
        this.nextLine();
      };
      void this.audio.loadVoice(voiceId(first)).then(go);
      this.after(1.5, go);
      return;
    }
    this.sayToken++;
    this.nextLine();
  }
  private sayToken = 0;

  private nextLine() {
    if (this.curLine?.via === 'intercom' && this.lines[0]?.via !== 'intercom') this.audio.intercom(false);
    this.audio.stopVoice();
    let l = this.lines.shift() ?? null;
    this.curVoiced = false;
    // a recorded line stays on screen as long as it is spoken
    if (l && isVoiced(l)) {
      const id = voiceId(l);
      if (this.audio.speak(id, l.via === 'thought' ? 'voice' : l.via)) {
        const len = this.audio.voiceLength(id) ?? 0;
        l = { ...l, dur: Math.max(lineDur(l), len + 0.35) };
        this.curVoiced = true;
      }
    }
    const prev = this.curLine;
    this.curLine = l;
    this.lineT = 0;
    if (l?.act === 'give' && this.guard) {
      this.giveItem = this.chapter === 2 ? 'dphone' : 'key';
      this.guard.play('Give', 0.3, true);
      this.guardGiveUntil = this.time + 1.8;
      this.keyT = 0;
      this.audio.play('intercom_click', { vol: 0.25, rate: 1.6, delay: 0.7 });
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

  /** Is this person speaking right now? With a recording, only while it plays; without, while the line is shown. */
  private speaking(who: string, via: Line['via'] = 'voice'): boolean {
    const l = this.curLine;
    if (!l || l.who !== who || l.via !== via) return false;
    return this.curVoiced ? this.audio.voicePlaying : true;
  }
  private curVoiced = false;

  private clock(offset = 0): string {
    const t = Math.floor(this.gameClock + offset);
    const h = Math.floor(t / 3600) % 24;
    const m = Math.floor(t / 60) % 60;
    return `${h}:${String(m).padStart(2, '0')}`;
  }

  private setArea(a: 'prologue' | 'corridor' | 'home') {
    this.area = a;
    const pro = a === 'prologue';
    const cor = a === 'corridor';
    this.room.group.visible = pro;
    this.m0.group.visible = this.mNext.group.visible = this.mPrev.group.visible = cor;
    this.exterior.visible = cor;
    this.lights.forEach((l) => (l.visible = cor));
    if (this.home) this.home.visible = a === 'home';
    const day = this.chapter === 2;
    this.exteriorH.setDay(day);
    this.scene.fog = a === 'home' ? null : day ? this.dayFog : this.nightFog;
    this.scene.background = new THREE.Color(day && a !== 'home' ? 0xc9d0d6 : 0x020304);
    if (this.hemi) this.hemi.intensity = day ? 1.1 : 0.5;
    this.room.lights.forEach((l) => {
      l.userData.base ??= l.intensity;
      l.intensity = l.userData.base * (day ? 2.3 : 1);
    });
    if (this.guard) this.guard.root.visible = pro;
    this.room.museum.setOpen(day);
  }

  private beginIntro() {
    this.introDone = true;
    this.player?.setOutfit('hoodie');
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
    this.resetFinalDoor();
    this.found = [];
    this.clueSaid.clear();
    this.fullEnding = false;
    this.cb.onClues?.([], this.thumbs);
    this.keyT = -1;
    this.hasKey = false;
    this.cb.onKey?.(false);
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

  /** The guard holds the key out in his palm, then it comes to you and shows up on screen. */
  private updateKeyHandover(dt: number) {
    const key = this.giveItem === 'dphone' ? this.herPhone : this.guardKey;
    if (!key) return;
    if (this.keyT < 0) {
      key.visible = false;
      return;
    }
    this.keyT += dt;
    const t = this.keyT;
    const cam = this.camera.position;
    // palm: from the wrist a hand's length towards you, a little lower
    if (this.guardHand) this.guardHand.getWorldPosition(this.keyV);
    else this.keyV.set(this.room.guardSpot.x, 1.1, this.room.guardSpot.z);
    this.keyW.copy(cam).sub(this.keyV).setY(0).normalize();
    this.keyV.addScaledVector(this.keyW, 0.09).add(new THREE.Vector3(0, -0.035, 0));
    const fly = THREE.MathUtils.clamp((t - 2.2) / 0.45, 0, 1);
    if (fly > 0) {
      // towards the bottom of your view, as if you took it
      const target = new THREE.Vector3(0, -0.32, -0.45).applyEuler(this.camera.rotation).add(cam);
      this.keyV.lerp(target, fly * fly);
    }
    key.visible = t > 0.45 && fly < 1;
    key.position.copy(this.keyV);
    key.lookAt(cam);
    key.rotation.z += Math.sin(t * 5) * 0.12;
    if (fly >= 1) {
      this.keyT = -1;
      key.visible = false;
      this.audio.play('intercom_click', { vol: 0.35, rate: 2.2 });
      if (this.giveItem === 'dphone') {
        this.hHasDPhone = true;
        this.cb.onItem?.(true);
      } else {
        this.hasKey = true;
        this.cb.onKey?.(true);
      }
    }
  }

  // ---------------------------------------------------------------- door 202 (the end of the chapter)
  private buildFinalDoor() {
    const hw = W / 2;
    const x = DOOR_X[1];
    const g = new THREE.Group();
    // warm light leaking under the door
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8 }),
    );
    strip.position.set(x, 0.0125, hw - 0.075);
    strip.rotation.y = Math.PI;
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.7),
      new THREE.MeshBasicMaterial({ map: this.spillTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(x, 0.006, hw - 0.42);
    const l = new THREE.PointLight(0xffd59a, 0.9, 3.2, 2);
    l.position.set(x, 0.25, hw - 0.35);
    g.add(strip, spill, l);
    g.visible = false;
    this.m0.group.add(g);
    this.finalGlow = g;
    // what you see through the opened door: a room full of white morning light
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    inside.position.set(x, 1.07, hw + 0.01);
    inside.rotation.y = Math.PI;
    inside.visible = false;
    this.m0.group.add(inside);
    this.finalInside = inside;
    const fl = new THREE.PointLight(0xfff4e0, 0, 9, 1.6);
    fl.position.set(x, 1.3, hw - 0.6);
    fl.visible = false; // an unlit light still costs every pixel its shading, so it stays out until the door opens
    this.m0.group.add(fl);
    this.finalLight = fl;
  }

  /** Room 202 in the morning: desks, your bag, the class photo with one place empty, and (full ending) her notebook. */
  private buildFinalRoom() {
    const hw = W / 2;
    const g = new THREE.Group();
    const x0 = DOOR_X[1] - 3.2, x1 = DOOR_X[1] + 3.2;
    const z0 = hw + 0.03, z1 = hw + 6.6;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const wall = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.8, side: THREE.BackSide });
    const floorM = this.mats.wood.clone();
    floorM.side = THREE.BackSide;
    const ceil = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.9, side: THREE.BackSide });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, H, z1 - z0), [wall, wall, ceil, floorM, wall, wall]);
    shell.position.set(cx, H / 2, cz);
    g.add(shell);
    const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      g.add(b);
      return b;
    };
    // morning windows on the east side, sun pouring in
    const sun = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    for (let i = 0; i < 3; i++) {
      const wz = z0 + 1.2 + i * 1.9;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.5), sun);
      win.position.set(x1 - 0.01, 1.75, wz);
      win.rotation.y = -Math.PI / 2;
      g.add(win);
    }
    // blackboard on the far wall with the class photo pinned to it
    const board = B(2.6, 1.15, 0.04, new THREE.MeshStandardMaterial({ color: 0x23392f, roughness: 0.9 }), cx, 1.6, z1 - 0.03);
    board.castShadow = false;
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.672), new THREE.MeshStandardMaterial({ map: makeClassPhoto('empty'), roughness: 0.4 }));
    photo.position.set(cx, 1.62, z1 - 0.055);
    photo.rotation.y = Math.PI;
    g.add(photo);
    // desks in three rows, chairs tucked in
    const deskM = new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 0.55 });
    const legM = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4, metalness: 0.6 });
    const deskAt: THREE.Vector3[] = [];
    const desks: StudentDeskSpec[] = [];
    const chairs: StudentChairSpec[] = [];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        const dx = cx - 1.9 + c * 1.9;
        const dz = z0 + 1.6 + r * 1.45;
        const seat = (sx: number) => ({ x: dx + sx, y: 0, z: dz - 0.45, yaw: -Math.PI / 2, colorHex: 0x2f5d8a, scale: 1 });
        desks.push({ x: dx, y: 0, z: dz, yaw: -Math.PI / 2, accentHex: 0xc9a77a, seed: r * 3 + c });
        chairs.push(seat(-0.3), seat(0.3));
        deskAt.push(new THREE.Vector3(dx, 0.746, dz));
        this.finalObstacles.push({ minX: dx - 0.62, maxX: dx + 0.62, minZ: dz - 0.68, maxZ: dz + 0.3 });
      }
    // the same furniture as the school's own classrooms; 'low' leaves the desks clear of stationery
    g.add(buildClassroomFurniture({ rooms: [], studentDesks: desks, studentChairs: chairs }, { desk: deskM }, 'low').group);
    // teacher's desk by the board with the class journal on it (chapter 2)
    {
      const tx = cx + 1.75, tz = z1 - 1.05;
      const station = { x: tx, y: 0, z: tz, yaw: Math.PI / 2, seed: 2 };
      g.add(buildTeacherAndBoards({ rooms: [], teacherStations: [station], smartBoards: [], liveClocks: [] }, { desk: deskM }, 'low').group);
      this.finalObstacles.push({ minX: tx - 0.76, maxX: tx + 0.76, minZ: tz - 0.38, maxZ: z1 });
      const cover = makeJournalCover();
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.03, 0.34),
        [legM, legM, new THREE.MeshStandardMaterial({ map: cover, roughness: 0.7 }), legM, legM, legM],
      );
      book.position.set(tx - 0.52, 0.773, tz - 0.02);
      book.rotation.y = Math.PI + 0.15;
      g.add(book);
      this.journalDesk = book;
      this.journalPos.set(tx - 0.52, 0.773, tz - 0.02);
    }
    // your backpack on the first desk by the door
    {
      const bag = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.16), new THREE.MeshStandardMaterial({ color: 0x1f3554, roughness: 0.8 }));
      body.position.y = 0.2;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: 0x2a4a74, roughness: 0.8 }));
      pocket.position.set(0, 0.13, -0.1);
      bag.add(body, pocket);
      bag.position.copy(deskAt[1]).add(new THREE.Vector3(0.34, 0, 0.08));
      bag.rotation.y = 0.3;
      g.add(bag);
      // pulled out of it: the red graduate ribbon, the class teacher's note and, under it, hers
      const paper = (lines: string[], sign: string, w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = Math.round(320 * (h / w));
        const x = c.getContext('2d')!;
        x.fillStyle = '#f6f1e4';
        x.fillRect(0, 0, c.width, c.height);
        x.strokeStyle = 'rgba(0,0,0,0.12)';
        x.beginPath();
        x.moveTo(c.width / 2, 0);
        x.lineTo(c.width / 2, c.height);
        x.stroke();
        x.fillStyle = '#25336b';
        x.font = 'italic 600 26px "Segoe Print", cursive';
        lines.forEach((t, i) => x.fillText(t, 22, 52 + i * 34));
        x.font = 'italic 500 20px "Segoe Print", cursive';
        x.fillText(sign, c.width - 30 - x.measureText(sign).width, c.height - 22);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
        m.rotation.x = -Math.PI / 2;
        return m;
      };
      const notes = new THREE.Group();
      const teacher = paper(['Ertaga oxirgi', "qo'ng'iroqni", 'sen chalasan.'], 'Ustoz', 0.3, 0.21);
      teacher.position.set(-0.05, 0.004, 0);
      const hers = paper(['Iltimos,', 'chalma.'], 'D.', 0.19, 0.14);
      hers.position.set(-0.24, 0.002, 0.11);
      hers.rotation.z = 0.25;
      const rc = document.createElement('canvas');
      rc.width = 512;
      rc.height = 64;
      const rx = rc.getContext('2d')!;
      rx.fillStyle = '#b3141c';
      rx.fillRect(0, 0, 512, 64);
      rx.fillStyle = '#e9c35a';
      rx.fillRect(0, 4, 512, 3);
      rx.fillRect(0, 57, 512, 3);
      rx.font = '600 34px Georgia, serif';
      rx.textAlign = 'center';
      rx.fillText('BITIRUVCHI', 256, 44);
      const rtex = new THREE.CanvasTexture(rc);
      rtex.colorSpace = THREE.SRGBColorSpace;
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.078), new THREE.MeshStandardMaterial({ map: rtex, roughness: 0.55 }));
      ribbon.rotation.x = -Math.PI / 2;
      ribbon.rotation.z = 0.55;
      ribbon.position.set(0.0, 0.006, -0.12);
      notes.add(teacher, hers, ribbon);
      notes.position.copy(deskAt[1]).add(new THREE.Vector3(-0.18, 0, -0.04));
      notes.rotation.y = Math.PI;
      g.add(notes);
    }
    // her desk, by the window: the notebook lies open on it in the full ending
    {
      const nb = new THREE.Group();
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 180;
      const x = c.getContext('2d')!;
      x.fillStyle = '#f4efe0';
      x.fillRect(0, 0, 256, 180);
      x.strokeStyle = '#a9bfd8';
      for (let y = 24; y < 180; y += 16) {
        x.beginPath();
        x.moveTo(0, y);
        x.lineTo(256, y);
        x.stroke();
      }
      x.fillStyle = '#25336b';
      x.font = 'italic 600 20px "Segoe Print", cursive';
      x.fillText('Oxirgi qo\u2019ng\u2019iroq', 140, 70);
      x.fillText('chalinmasin', 140, 98);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      page.rotation.x = -Math.PI / 2;
      page.position.y = 0.006;
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.008, 0.31), new THREE.MeshStandardMaterial({ color: 0x3b7fd1, roughness: 0.6 }));
      nb.add(cover, page);
      nb.position.copy(deskAt[5]);
      nb.rotation.y = Math.PI + 0.25;
      g.add(nb);
      this.finalNotebook = nb;
      // the real notebook takes its place once it has loaded
      void loadProp('dilnoza_notebook.glb')
        .then((book) => {
          if (this.disposed) return;
          drawOn(book, 'page_right', (ctx, w, h) => {
            ctx.fillStyle = '#25336b';
            ctx.font = `italic 600 ${Math.round(w * 0.098)}px "Segoe Print", cursive`;
            // letters are drawn for a square texture on a page that is taller than wide
            ctx.scale(1, 0.165 / 0.204);
            ctx.fillText('Oxirgi qo\u2019ng\u2019iroq', w * 0.1, h * 0.42);
            ctx.fillText('chalinmasin', w * 0.1, h * 0.58);
          });
          nb.clear();
          nb.add(book);
        })
        .catch(() => undefined);
    }
    const l1 = new THREE.PointLight(0xfff1d6, 3.2, 10, 1.6);
    l1.position.set(cx + 1.6, 2.4, cz);
    const l2 = new THREE.PointLight(0xfff6e8, 2.2, 9, 1.6);
    l2.position.set(cx - 1.5, 2.6, cz + 1.5);
    g.add(l1, l2);
    this.finalRoomLights = [l1, l2];
    g.visible = false;
    this.m0.group.add(g);
    this.finalRoom = g;
  }

  /** Your bedroom on the morning of 25 May: you wake on the pillow, sit up and reach for the phone. */
  private buildHome() {
    const g = new THREE.Group();
    g.position.set(200, 0, 0);
    const wall = new THREE.MeshStandardMaterial({ color: 0xe9dcc4, roughness: 0.85, side: THREE.BackSide });
    const ceil = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.9, side: THREE.BackSide });
    const floorM = this.mats.wood.clone();
    floorM.side = THREE.BackSide;
    const RW = 3.4, RD = 4.0, RH = 2.7;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(RW, RH, RD), [wall, wall, ceil, floorM, wall, wall]);
    shell.position.y = RH / 2;
    g.add(shell);
    const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      g.add(b);
      return b;
    };
    // window on the east wall: morning sun behind light curtains
    const sun = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.3), sun);
    win.position.set(RW / 2 - 0.01, 1.55, -0.4);
    win.rotation.y = -Math.PI / 2;
    g.add(win);
    const curtain = new THREE.MeshStandardMaterial({ color: 0xf0e2c6, roughness: 0.9, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (const dz of [-0.95, 0.15]) {
      const cg = new THREE.PlaneGeometry(0.6, 1.9, 12, 1);
      const pos = cg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 26) * 0.03);
      cg.computeVertexNormals();
      const c = new THREE.Mesh(cg, curtain);
      c.position.set(RW / 2 - 0.08, 1.55, dz);
      c.rotation.y = -Math.PI / 2;
      g.add(c);
    }
    // bed along the west wall, head at the north wall
    const frame = new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 0.6 });
    const sheet = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.95 });
    const blanket = new THREE.MeshStandardMaterial({ color: 0x3c5d86, roughness: 0.95 });
    B(1.0, 0.3, 2.05, frame, -RW / 2 + 0.55, 0.15, -RD / 2 + 1.1);
    B(0.94, 0.2, 2.0, sheet, -RW / 2 + 0.55, 0.4, -RD / 2 + 1.1);
    B(1.0, 0.75, 0.06, frame, -RW / 2 + 0.55, 0.45, -RD / 2 + 0.06);
    const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.14, 0.38, 3, 0.06), sheet);
    pillow.position.set(-RW / 2 + 0.55, 0.56, -RD / 2 + 0.32);
    g.add(pillow);
    const bl = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.08, 1.35, 3, 0.035), blanket);
    bl.position.set(-RW / 2 + 0.56, 0.53, -RD / 2 + 1.38);
    g.add(bl);
    // nightstand with a lamp and the phone (screen glows with the alarm)
    const ns = new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.55 });
    B(0.42, 0.5, 0.38, ns, -RW / 2 + 1.33, 0.25, -RD / 2 + 0.3);
    const phoneBody = B(0.075, 0.009, 0.155, new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.3, metalness: 0.5 }), -RW / 2 + 1.28, 0.505, -RD / 2 + 0.28);
    phoneBody.rotation.y = 0.4;
    this.homePhone = new THREE.MeshBasicMaterial({ color: 0x9fc3ff, side: THREE.DoubleSide });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), this.homePhone);
    scr.rotation.x = -Math.PI / 2;
    scr.position.y = 0.0051;
    phoneBody.add(scr);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.03, 18), this.mats.metal);
    lampBase.position.set(-RW / 2 + 1.42, 0.515, -RD / 2 + 0.22);
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0xf3e4c8, roughness: 0.9, side: THREE.DoubleSide }));
    lampShade.position.set(-RW / 2 + 1.42, 0.78, -RD / 2 + 0.22);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 8), this.mats.metal);
    lampPole.position.set(-RW / 2 + 1.42, 0.64, -RD / 2 + 0.22);
    g.add(lampBase, lampShade, lampPole);
    // desk, chair with the white shirt and graduate sash ready for today, wardrobe
    B(1.1, 0.04, 0.55, frame, RW / 2 - 0.6, 0.74, RD / 2 - 0.4);
    for (const lx of [-0.5, 0.5]) B(0.04, 0.72, 0.5, frame, RW / 2 - 0.6 + lx, 0.36, RD / 2 - 0.4);
    B(0.42, 0.04, 0.42, frame, RW / 2 - 0.6, 0.46, RD / 2 - 0.95);
    B(0.42, 0.5, 0.04, frame, RW / 2 - 0.6, 0.72, RD / 2 - 1.15);
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.04), new THREE.MeshStandardMaterial({ color: 0xfafaf6, roughness: 0.9 }));
    shirt.position.set(RW / 2 - 0.6, 0.78, RD / 2 - 1.18);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.045), new THREE.MeshStandardMaterial({ color: 0xb3141c, roughness: 0.45 }));
    sash.position.set(RW / 2 - 0.62, 0.78, RD / 2 - 1.19);
    sash.rotation.z = 0.6;
    g.add(shirt, sash);
    B(0.9, 2.0, 0.55, new THREE.MeshStandardMaterial({ color: 0xd8c8ac, roughness: 0.7 }), -RW / 2 + 0.5, 1.0, RD / 2 - 0.3);
    // the bedroom door (south wall), the way out to school
    const doorM = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 0.6 });
    B(0.86, 2.02, 0.05, doorM, -0.05, 1.01, RD / 2 - 0.03);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), this.mats.metal);
    knob.position.set(0.28, 1.0, RD / 2 - 0.08);
    g.add(knob);
    this.homeObstacles = [
      { minX: -RW / 2, maxX: -RW / 2 + 1.06, minZ: -RD / 2, maxZ: -RD / 2 + 2.15 }, // bed
      { minX: -RW / 2 + 1.12, maxX: -RW / 2 + 1.54, minZ: -RD / 2, maxZ: -RD / 2 + 0.5 }, // nightstand
      { minX: RW / 2 - 1.16, maxX: RW / 2, minZ: RD / 2 - 0.68, maxZ: RD / 2 }, // desk
      { minX: RW / 2 - 0.82, maxX: RW / 2 - 0.38, minZ: RD / 2 - 1.2, maxZ: RD / 2 - 0.74 }, // chair
      { minX: -RW / 2, maxX: -RW / 2 + 0.95, minZ: RD / 2 - 0.58, maxZ: RD / 2 }, // wardrobe
    ];
    // sunlight and soft room fill
    const sunL = new THREE.PointLight(0xffe7bd, 5, 7, 1.4);
    sunL.position.set(RW / 2 - 0.4, 1.8, -0.4);
    const fill = new THREE.PointLight(0xfff4e4, 2.6, 6, 1.4);
    fill.position.set(-0.4, 2.3, 0.6);
    g.add(sunL, fill);
    g.visible = false;
    this.scene.add(g);
    this.home = g;
  }

  /** Waking up: lying with the ceiling above, then sitting up and turning to the phone on the nightstand. */
  private updateWakeUp(t: number) {
    if (this.area !== 'home') return;
    const o = this.home.position;
    const fadeIn = THREE.MathUtils.clamp((t - 0.6) / 1.6, 0, 1);
    this.cb.onFade(1 - fadeIn, this.wakeFade);
    const k = THREE.MathUtils.smoothstep(t, 1.8, 4.2);
    // lying on the pillow looking up, then sitting on the edge of the bed
    this.px = o.x - 1.7 + 0.55 + k * 0.25;
    this.pz = o.z - 2 + 0.38 + k * 0.35;
    this.homeEyeY = 0.72 + k * 0.42;
    this.pitch = THREE.MathUtils.lerp(1.45, -0.82, k);
    this.yaw = THREE.MathUtils.lerp(0.0, -0.8, k);
    // the phone screen pulses with the alarm until it is picked up
    const pulse = t < 5.6 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 5)) : 1;
    this.homePhone.color.setRGB(0.62 * pulse, 0.76 * pulse, 1.0 * pulse);
  }

  // ================================================================ chapter 2: "Halqa"
  /** From the chapter-end card (or #/ichki-halqa): 25 May, 07:00, again and again until 10:45. */
  startHalqa(): void {
    this.chapter = 2;
    this.introDone = true;
    this.hDay = 0;
    try {
      this.hNotebook = JSON.parse(localStorage.getItem('kn_halqa_notebook') ?? '[]');
    } catch {
      this.hNotebook = [];
    }
    if (!this.hNotebook.includes('dil_note')) this.hNotebook.unshift('dil_note');
    try {
      this.hSmsSeen = Number(localStorage.getItem('kn_halqa_sms') ?? '0') || 0;
      this.hAllSaid = localStorage.getItem('kn_halqa_all') === '1';
    } catch {
      this.hSmsSeen = 0;
    }
    if (!this.hJournalImg) this.hJournalImg = journalImage();
    this.audio.unlock();
    this.startTime = performance.now();
    this.found = [];
    this.clueSaid.clear();
    this.wakeFade = 'black';
    this.requestLock();
    this.setPhase('playing');
    this.hBeginDay();
  }

  /** Hold to let time run faster (the on-screen button; T on a keyboard). */
  setFast(on: boolean): void {
    this.hFast = on;
  }

  /** Use what is within reach: the journal, her locker, the guard, Tursunoy opa or the empty shelf. */
  interact(): void {
    if (this.chapter !== 2 || !this.hPrompt || this.hBusy || this.hJournalOpen) return;
    const t = this.hTarget;
    this.setPrompt(null);
    if (t === 'locker') return this.hLocker();
    if (t === 'guard') return this.hTalkGuard();
    if (t === 'tursunoy') return this.hTalkTursunoy();
    if (t === 'shelf') return this.hLookShelf();
    // pick the journal up from the desk and open it in front of you
    this.hJournalOpen = true;
    this.hJournalToday = true;
    this.inputLocked = true;
    this.journalWant = 1;
    this.audio.play('intercom_click', { vol: 0.25, rate: 0.55 });
    const first = !this.hNotebook.includes('journal');
    const lines = first ? H_JOURNAL_FIRST : H_JOURNAL_AGAIN;
    if (first) {
      // a quick photo of the page with your phone: a flash and the shutter
      this.after(0.9 + lineDur(lines[0]) + 0.8, () => {
        this.audio.play('intercom_click', { vol: 0.35, rate: 3.2 });
        this.cb.onFade(0.55, 'white');
        this.after(0.12, () => this.cb.onFade(0, 'white'));
        this.hAddClue('journal');
      });
    }
    this.after(0.9, () =>
      this.say(lines, () => {
        this.journalWant = 0;
        this.audio.play('intercom_click', { vol: 0.2, rate: 0.5 });
        this.after(0.7, () => {
          this.hJournalOpen = false;
          this.inputLocked = false;
          this.hCheckAll();
        });
      }),
    );
  }

  /** The open journal rises into view, or goes back down to the desk. */
  private hUpdateJournal(dt: number) {
    if (this.journalWant === 0 && this.journalK === 0) return;
    if (!this.journalHeld) {
      const { left, right } = makeJournalSpread();
      const g = new THREE.Group();
      const pw = 0.19, ph = 0.253;
      const coverM = new THREE.MeshStandardMaterial({ color: 0x1f4a3a, roughness: 0.7 });
      for (const [tex, sx] of [
        [left, -1],
        [right, 1],
      ] as const) {
        const half = new THREE.Group();
        const page = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
        page.position.x = (sx * pw) / 2;
        const board = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.01, ph + 0.012, 0.004), coverM);
        board.position.set((sx * (pw + 0.01)) / 2, 0, -0.004);
        half.add(page, board);
        half.rotation.y = -sx * 0.16;
        g.add(half);
      }
      g.traverse((o) => ((o as THREE.Mesh).renderOrder = 12));
      g.visible = false;
      this.camera.add(g);
      this.journalHeld = g;
    }
    const g = this.journalHeld;
    const speed = 1 / 0.6;
    this.journalK = this.journalWant ? Math.min(1, this.journalK + dt * speed) : Math.max(0, this.journalK - dt * speed);
    const k = this.journalK;
    const e = k * k * (3 - 2 * k);
    // far enough that both pages fit across a tall phone screen
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const fitW = 0.43 / (2 * Math.tan(fov / 2) * this.camera.aspect);
    const dist = Math.max(0.31, fitW);
    // held a little above the subtitles
    const y = this.camera.aspect < 0.8 ? -0.005 : 0.022;
    g.position.set(0.12 * (1 - e), y - 0.42 * (1 - e), -dist - 0.05 * (1 - e));
    g.rotation.set(-0.2 - 0.9 * (1 - e), 0.25 * (1 - e), 0.15 * (1 - e));
    g.visible = k > 0.01;
    if (this.journalDesk) this.journalDesk.visible = k < 0.05;
  }

  // ---------------------------------------------------------------- chapter 2: the investigation paths
  private setPrompt(kind: PromptKind | null, target: string | null = null) {
    if (kind === this.hPrompt && target === this.hTarget) return;
    this.hPrompt = kind;
    this.hTarget = target;
    this.cb.onPrompt?.(kind);
  }

  /** Offer what you can say; `fn` gets the index picked (keys 1..n or a tap). */
  private ask(opts: string[], fn: (i: number) => void) {
    this.hChoiceFn = fn;
    this.hChoiceN = opts.length;
    this.cb.onChoices?.(opts);
    this.freeCursor();
  }

  /** Pick one of the choices on screen. */
  choose(i: number): void {
    const fn = this.hChoiceFn;
    if (!fn || i < 0 || i >= this.hChoiceN) return;
    this.hChoiceFn = null;
    this.hChoiceN = 0;
    this.cb.onChoices?.(null);
    this.audio.play('intercom_click', { vol: 0.12, rate: 1.8 });
    this.takeCursor();
    fn(i);
  }

  private hSave() {
    try {
      localStorage.setItem('kn_halqa_notebook', JSON.stringify(this.hNotebook));
      localStorage.setItem('kn_halqa_sms', String(this.hSmsSeen));
    } catch {
      /* private mode */
    }
  }

  /** A new trace in the phone notebook: kept through every loop. */
  private hAddClue(id: string) {
    if (this.hNotebook.includes(id)) return;
    this.hNotebook.push(id);
    this.hSave();
    this.cb.onClues?.(this.hNotebook.slice(), this.thumbs);
    this.audio.play('intercom_click', { vol: 0.3, rate: 2.4 });
  }

  /** Once all four traces are in the notebook, you put them together (once). */
  private hCheckAll() {
    if (this.hAllSaid || !H_KEY_CLUES.every((c) => this.hNotebook.includes(c))) return;
    this.hAllSaid = true;
    try {
      localStorage.setItem('kn_halqa_all', '1');
    } catch {
      /* private mode */
    }
    this.after(0.6, () => this.say(H_ALL_FOUND));
  }

  private hImg(id: 'scarf' | 'shelf'): string {
    this.hImgs[id] ??= id === 'scarf' ? scarfLabelImage() : shelfImage();
    return this.hImgs[id];
  }

  private me(text: string): Line {
    return { who: 'me', via: 'voice', text };
  }

  /** Things within reach this moment: the nearest one gets the on-screen prompt. */
  private hUpdatePrompt() {
    if (this.inputLocked || this.hBusy || this.hJournalOpen || this.hChoiceFn || this.phase !== 'playing') {
      this.setPrompt(null);
      return;
    }
    let best: { kind: PromptKind; id: string; d: number } | null = null;
    const consider = (id: string, kind: PromptKind, x: number, z: number, r: number) => {
      const d = Math.hypot(this.px - x, this.pz - z);
      if (d < r && (!best || d < best.d)) best = { kind, id, d };
    };
    if (this.area === 'corridor') {
      if (this.hDoorOpen) consider('journal', 'read', this.journalPos.x, this.journalPos.z, 1.5);
      if (this.pz < W / 2) consider('locker', 'look', this.lockerPos.x, this.lockerPos.z, 1.35);
    }
    if (this.area === 'prologue') {
      const g = this.guard;
      if (g && this.hGuardSaid && this.guardState === 'room') consider('guard', 'talk', g.root.position.x, g.root.position.z, 2.4);
      const t = this.tursunoy;
      // only from inside the museum, not through its wall
      const inMuseum = this.pz < ROOM_ORIGIN.z - 1.75;
      if (t?.root.visible && this.hTursunoyGone === 0 && inMuseum) consider('tursunoy', 'talk', t.root.position.x, t.root.position.z, 2.2);
      const sh = this.room.museum.shelf;
      consider('shelf', 'look', sh.x, sh.z + 0.6, 1.1);
    }
    const b = best as { kind: PromptKind; id: string } | null;
    this.setPrompt(b?.kind ?? null, b?.id ?? null);
  }

  // ---- her locker on the 2nd floor: the scarf and the date on its label
  private hLocker() {
    this.hBusy = true;
    this.inputLocked = true;
    const first = !this.hNotebook.includes('scarf');
    const lk = this.m0.clues.locker;
    if (!lk.visible) {
      lk.visible = true;
      this.hLockerT = 0;
      this.audio.play('lock', { vol: 0.35, rate: 1.3 });
    }
    this.after(0.9, () => {
      this.cb.onPhone?.({ mode: 'photo', image: this.hImg('scarf'), time: this.hFmt(this.hClock) });
      if (first) this.hAddClue('scarf');
      this.say(first ? H_LOCKER_FIRST : H_LOCKER_AGAIN, () => {
        this.cb.onPhone?.(null);
        this.hBusy = false;
        this.inputLocked = false;
      });
    });
  }

  private hUpdateLocker(dt: number) {
    if (this.hLockerT < 0) return;
    this.hLockerT += dt;
    const k = Math.min(1, this.hLockerT / 0.8);
    const piv = this.m0.clues.locker.children[2];
    if (piv) piv.rotation.y = -1.75 * (1 - Math.pow(1 - k, 3));
    if (k >= 1) this.hLockerT = -1;
  }

  // ---- the guard: his lost-property box opens at the 09:40 break
  private hTalkGuard() {
    const g = this.guard;
    if (!g) return;
    this.hBusy = true;
    this.inputLocked = true;
    this.guardState = 'talk';
    const end = () => {
      this.guardState = 'room';
      g.lookAt(null);
      this.hBusy = false;
      this.inputLocked = false;
    };
    if (this.hGuardGave) return this.say(H_GUARD_DONE, end);
    if (this.hClock < H_BREAK) return this.say(H_GUARD_BUSY, end);
    const opts = [H_GUARD_ASK, H_GUARD_NOTHING];
    this.ask(opts, (i) => {
      if (i === 1) return this.say([this.me(H_GUARD_NOTHING), ...H_GUARD_BYE], end);
      this.say([this.me(H_GUARD_ASK), ...H_GUARD_BOX], () => {
        const who = [H_GUARD_MINE];
        if (this.hNotebook.includes('journal')) who.push(H_GUARD_NAME);
        who.push(H_GUARD_DUNNO);
        this.ask(who, (j) => {
          const pick = who[j];
          if (pick === H_GUARD_NAME) {
            this.hGuardGave = true;
            this.say([this.me(pick), ...H_GUARD_GIVE], end);
          } else this.say([this.me(pick), ...(pick === H_GUARD_MINE ? H_GUARD_LIE : H_GUARD_LATER)], end);
        });
      });
    });
  }

  // ---- her phone: the date on the scarf opens it
  /** Take out her phone, or put it away (the on-screen phone or Q). */
  openHerPhone(): void {
    if (this.chapter !== 2 || this.phase !== 'playing' || !this.hHasDPhone) return;
    if (this.hDPhone) return this.closeHerPhone();
    if (this.hBusy || this.hJournalOpen || this.hChoiceFn || this.hSmsWait) return;
    this.hBusy = true;
    this.inputLocked = true;
    this.setPrompt(null);
    this.freeCursor();
    this.audio.play('intercom_click', { vol: 0.2, rate: 1.4 });
    if (this.hNotebook.includes('dphone')) {
      this.hDPhone = 'chat';
      this.cb.onPhone?.({ mode: 'thread', who: 'dmom', time: this.hFmt(this.hClock), msgs: H_DPHONE_CHAT });
      return;
    }
    this.hDPhone = 'lock';
    this.hCode = '';
    this.hLockView();
    if (!this.hNotebook.includes('scarf') && !this.hLockHinted) {
      this.hLockHinted = true;
      this.say([H_DPHONE_LOCKED]);
    }
  }

  closeHerPhone(): void {
    if (!this.hDPhone) return;
    this.hDPhone = null;
    this.cb.onPhone?.(null);
    this.hBusy = false;
    this.inputLocked = false;
    this.takeCursor();
  }

  private hLockView() {
    this.cb.onPhone?.({ mode: 'lock', time: this.hFmt(this.hClock), entered: this.hCode, wrong: this.hCodeWrong });
  }

  /** A digit on her lock screen (tap or the number keys). */
  phoneDigit(d: string): void {
    if (this.hDPhone !== 'lock' || this.hCode.length >= 4) return;
    this.hCode += d;
    this.audio.play('intercom_click', { vol: 0.1, rate: 2.6 });
    this.hLockView();
    if (this.hCode.length < 4) return;
    if (this.hCode === H_DPHONE_CODE) {
      this.after(0.35, () => {
        if (this.hDPhone !== 'lock') return;
        this.hDPhone = 'chat';
        this.audio.sms();
        this.cb.onPhone?.({ mode: 'thread', who: 'dmom', time: this.hFmt(this.hClock), msgs: H_DPHONE_CHAT });
        this.after(3.2, () =>
          this.say(H_DPHONE_THOUGHT, () => {
            this.hAddClue('dphone');
            this.after(0.8, () => {
              this.closeHerPhone();
              this.hCheckAll();
            });
          }),
        );
      });
    } else {
      this.after(0.4, () => {
        this.hCodeWrong++;
        this.hCode = '';
        if (this.hDPhone === 'lock') this.hLockView();
      });
    }
  }

  phoneBack(): void {
    if (this.hDPhone !== 'lock' || !this.hCode) return;
    this.hCode = this.hCode.slice(0, -1);
    this.hLockView();
  }

  // ---- the unknown number: you can answer her morning text
  private hThreadReplies(): string[] {
    if (this.hNotebook.includes('unknown')) return [];
    return this.hNotebook.includes('journal') ? [H_REPLY_WHO, H_REPLY_NAME] : [H_REPLY_WHO];
  }

  private hShowMorningText() {
    const idx = Math.min(this.hSmsSeen, H_UNKNOWN.length - 1);
    this.hSmsSeen++;
    this.hSave();
    const known = this.hNotebook.includes('unknown');
    this.hThread = [{ me: false, text: known ? H_UNKNOWN_KNOWN : H_UNKNOWN[idx], time: '07:01' }];
    const replies = this.hThreadReplies();
    this.cb.onPhone?.({ mode: 'thread', who: 'unknown', time: '07:01', msgs: this.hThread.slice(), replies });
    this.hSmsWait = replies.length > 0;
    if (this.hSmsWait) {
      this.freeCursor();
      // nobody answers: after a while the phone goes back in the pocket and the morning carries on
      this.hSmsIdle = 0;
    }
  }
  private hSmsIdle = 0;

  /** Answer the unknown number with one of the chips under her text. */
  smsReply(i: number): void {
    const replies = this.hThreadReplies();
    if (!this.hSmsWait || i < 0 || i >= replies.length) return;
    const pick = replies[i];
    this.takeCursor();
    this.hThread.push({ me: true, text: pick });
    this.cb.onPhone?.({ mode: 'thread', who: 'unknown', time: '07:01', msgs: this.hThread.slice() });
    this.audio.play('intercom_click', { vol: 0.15, rate: 2 });
    const name = pick === H_REPLY_NAME;
    this.after(2.2, () => {
      this.audio.sms();
      this.hThread.push({ me: false, text: name ? H_ANSWER_NAME : H_ANSWER_WHO, time: '07:02' });
      this.cb.onPhone?.({ mode: 'thread', who: 'unknown', time: '07:02', msgs: this.hThread.slice() });
      if (name) {
        this.hAddClue('unknown');
        this.after(2.6, () =>
          this.say([H_REVEAL_THOUGHT], () => {
            this.hSmsWait = false;
            this.hCheckAll();
          }),
        );
      } else this.after(3.2, () => (this.hSmsWait = false));
    });
  }

  /** The phone's close button: put her phone away, or the morning text. */
  phoneClose(): void {
    if (this.hDPhone) this.closeHerPhone();
    else this.dismissSms();
  }

  /** Put the morning text away without answering. */
  dismissSms(): void {
    if (!this.hSmsWait || this.hThread.length > 1) return;
    this.hSmsWait = false;
    this.takeCursor();
  }

  // ---- Tursunoy opa in the museum, until the rehearsal at 09:15
  private hTalkTursunoy() {
    const t = this.tursunoy;
    if (!t) return;
    this.hBusy = true;
    this.hScene = 'tursunoy';
    this.inputLocked = true;
    const end = () => {
      this.hScene = null;
      this.hBusy = false;
      this.inputLocked = false;
    };
    const menu = () => {
      const opts = [H_TURSUNOY_WHAT];
      const heard = this.hSmsSeen >= 3 || this.hNotebook.includes('museum');
      if (heard) opts.push(this.hNotebook.includes('museum') ? H_TURSUNOY_BELL_AGAIN : H_TURSUNOY_BELL);
      opts.push(H_TURSUNOY_LATER);
      this.ask(opts, (i) => {
        const pick = opts[i];
        if (pick === H_TURSUNOY_WHAT) return this.say([this.me(pick), ...H_TURSUNOY_THINGS], end);
        if (pick === H_TURSUNOY_LATER) return this.say([this.me(pick), ...H_TURSUNOY_BYE], end);
        if (pick === H_TURSUNOY_BELL_AGAIN) return this.say([this.me(pick), ...H_TURSUNOY_LEGEND_2], end);
        const last = H_TURSUNOY_LEGEND[H_TURSUNOY_LEGEND.length - 1];
        this.say([this.me(pick), ...H_TURSUNOY_LEGEND.slice(0, -1)], () => {
          this.cb.onPhone?.({ mode: 'photo', image: this.hImg('shelf'), time: this.hFmt(this.hClock) });
          this.hAddClue('museum');
          this.say([last], () => {
            this.cb.onPhone?.(null);
            end();
            this.hCheckAll();
          });
        });
      });
    };
    if (!this.hTursunoySaid) {
      this.hTursunoySaid = true;
      this.say(H_TURSUNOY_HI, menu);
    } else menu();
  }

  private hLookShelf() {
    this.hBusy = true;
    this.inputLocked = true;
    this.cb.onPhone?.({ mode: 'photo', image: this.hImg('shelf'), time: this.hFmt(this.hClock) });
    this.say(H_SHELF, () => {
      this.cb.onPhone?.(null);
      this.hBusy = false;
      this.inputLocked = false;
    });
  }

  private hUpdateTursunoy(dt: number) {
    const t = this.tursunoy;
    if (!t) return;
    const here = this.chapter === 2 && this.area === 'prologue';
    // she leaves for the rehearsal at 09:15, once she isn't talking to you
    if (here && this.hClock >= H_MUSEUM_UNTIL && this.hTursunoyGone === 0 && this.hScene !== 'tursunoy') this.hTursunoyGone = 0.001;
    if (this.hTursunoyGone > 0 && this.hTursunoyGone < 1) {
      this.hTursunoyGone = Math.min(1, this.hTursunoyGone + dt / 1.2);
      t.setOpacity(1 - this.hTursunoyGone);
    }
    t.root.visible = here && this.hTursunoyGone < 1;
    if (!t.root.visible) return;
    const cam = this.camera.position;
    const close = Math.hypot(cam.x - t.root.position.x, cam.z - t.root.position.z) < 4.5;
    t.lookAt(close ? new THREE.Vector3(cam.x, cam.y, cam.z) : null);
    t.talking = this.speaking('tursunoy');
    t.play(t.talking ? 'Talk' : 'Idle', 0.4);
    t.update(dt);
  }


  private hFmt(sec: number): string {
    const m = Math.floor(sec / 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  /** A new loop: everything back as it was at 07:00, only your phone notebook stays. */
  private hBeginDay() {
    this.hDay++;
    this.player?.setOutfit('shirt');
    this.resetStory();
    this.resetFinalDoor();
    this.finalState = 'none';
    this.hDoorOpen = false;
    this.hGuardSaid = false;
    this.hIntercomSaid = false;
    this.hJournalOpen = false;
    this.hJournalToday = false;
    this.hTeacherSaid = false;
    this.hTeacherT = -1;
    this.hMomT = -1;
    if (this.teacher) {
      const tp = this.teacherSpot();
      this.teacher.root.position.set(tp.x, 0, tp.z);
      this.teacher.root.rotation.y = Math.PI;
      this.teacher.setOpacity(1);
      this.teacher.play('Idle', 0.01);
      this.teacher.lookAt(null);
    }
    if (this.mom) {
      // in the doorway, calling you to breakfast
      const o = this.home.position;
      this.mom.root.position.set(o.x - 0.05, 0, o.z + 1.55);
      this.mom.root.rotation.y = Math.PI + 0.35;
      this.mom.setOpacity(1);
      this.mom.play('Idle', 0.01);
    }
    this.hBellT = -1;
    this.hTravelT = -1;
    this.upstairsT = -1;
    this.hClock = H_START;
    this.gameClock = H_START;
    this.hClockText = '';
    this.setAnomaly(null);
    this.updateSigns();
    this.backDoor.visible = true;
    this.hasKey = false;
    this.cb.onKey?.(false);
    this.setArea('home');
    this.audio.morning(true);
    this.hWakeT = 0;
    this.inputLocked = true;
    this.vx = this.vz = 0;
    this.cb.onClues?.(this.hNotebook.slice(), this.thumbs);
    this.cb.onClock?.(this.hFmt(H_START));
    this.setPrompt(null);
    // what you held or opened yesterday is gone; what you learned stays in the notebook
    this.hBusy = false;
    this.hScene = null;
    this.hChoiceFn = null;
    this.hChoiceN = 0;
    this.cb.onChoices?.(null);
    this.hSmsWait = false;
    this.hThread = [];
    this.hHasDPhone = false;
    this.hDPhone = null;
    this.hCode = '';
    this.cb.onItem?.(false);
    this.hGuardGave = false;
    this.hTursunoySaid = false;
    this.hTursunoyGone = 0;
    this.giveItem = 'key';
    this.keyT = -1;
    if (this.herPhone) this.herPhone.visible = false;
    this.hLockerT = -1;
    this.journalWant = 0;
    this.journalK = 0;
    if (this.journalHeld) this.journalHeld.visible = false;
    if (this.journalDesk) this.journalDesk.visible = true;
    {
      const lk = this.m0.clues.locker;
      lk.visible = false;
      const piv = lk.children[2];
      if (piv) piv.rotation.y = -1.75;
    }
    const tu = this.tursunoy;
    if (tu) {
      const sp = this.room.museum.spot;
      tu.root.position.set(sp.x, 0, sp.z);
      tu.root.rotation.y = sp.rotY;
      tu.setOpacity(1);
      tu.play('Idle', 0.01);
      tu.lookAt(null);
    }
    const g = this.guard;
    if (g) {
      g.root.position.set(this.room.guardSpot.x, 0, this.room.guardSpot.z);
      g.root.rotation.y = 0.05;
      g.setOpacity(1);
      if (this.guardTorch) this.guardTorch.visible = false;
      g.play('Idle', 0.01);
      g.lookAt(null);
      this.guardState = 'room';
    }
  }

  private hGoSchool() {
    this.hTravelT = 0;
    this.inputLocked = true;
    this.audio.door(true);
  }

  private hBeginBell() {
    this.hBellT = 0;
    this.inputLocked = true;
    this.say(H_BELL);
    this.setPrompt(null);
    this.hChoiceFn = null;
    this.cb.onChoices?.(null);
    if (this.hDPhone) this.closeHerPhone();
    this.inputLocked = true;
  }

  /** Your own body under the camera, and the arm that raises the phone. */
  private updatePlayerBody(dt: number) {
    const pb = this.player;
    if (!pb) return;
    const active = this.phase === 'playing' || this.phase === 'paused' || this.phase === 'finale';
    const waking = this.area === 'home' && (this.phase === 'finished' || this.hWakeT >= 0);
    const b = pb.body;
    b.root.visible = active && !waking;
    if (b.root.visible) {
      // stand a little behind the eye, so looking down shows legs and feet, not the inside of the chest
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      b.root.position.set(this.px - fx * 0.2, 0, this.pz - fz * 0.2);
      b.root.rotation.y = this.yaw + Math.PI;
      const sp = Math.hypot(this.vx, this.vz);
      b.play(sp > 0.4 ? 'Walk' : 'Idle', 0.25);
      b.update(dt);
    }
    const want = this.phoneUp ? 1 : 0;
    this.phoneRaise += (want - this.phoneRaise) * (1 - Math.exp(-9 * dt));
    if (Math.abs(want - this.phoneRaise) < 0.002) this.phoneRaise = want;
    const e = this.phoneRaise;
    pb.arm.visible = e > 0.01;
    if (pb.arm.visible) pb.pose();
    // on a tall phone screen hold it a little higher, clear of the subtitles
    // on a tall phone screen hold it a little higher and further off, so the hand holding it shows too
    const tall = this.camera.aspect < 0.8;
    const lift = tall ? 0.026 : 0;
    const back = tall ? -0.075 : 0;
    pb.arm.position.set(0, lift - 0.32 * (1 - e), back + 0.04 * (1 - e));
    pb.arm.rotation.x = 0;
    // tell the screen where the phone's display is, once it is up
    let key = '';
    let rect: { x: number; y: number; w: number; h: number } | null = null;
    if (e > 0.97) {
      this.camera.updateMatrixWorld(true);
      const w = this.container.clientWidth, h = this.container.clientHeight;
      const pts = pb.screenWorld().map((p) => {
        const v = p.clone().project(this.camera);
        return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
      });
      const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
      const y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
      rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      key = [x0, y0, x1, y1].map((n) => Math.round(n)).join(',');
    }
    if (key !== this.phoneRectKey) {
      this.phoneRectKey = key;
      this.cb.onPhoneRect?.(rect);
    }
  }

  private teacherSpot(): { x: number; z: number } {
    return { x: DOOR_X[1] + 3.2 - 1.05, z: W / 2 + 6.6 - 0.62 };
  }

  private updateWomen(dt: number) {
    const cam = this.camera.position;
    const t = this.teacher;
    if (t) {
      t.root.visible = this.chapter === 2 && this.area === 'corridor' && this.hDoorOpen;
      if (t.root.visible) {
        const close = Math.hypot(cam.x - t.root.position.x, cam.z - t.root.position.z) < 5.5;
        t.lookAt(close ? new THREE.Vector3(cam.x, cam.y, cam.z) : null);
        t.talking = this.speaking('teacher');
        if (this.hTeacherT < 0) t.play(t.talking ? 'Talk' : 'Idle', 0.4);
        // after her lines she goes down to the hall: walks to the door and is gone
        if (this.hTeacherT >= 0) {
          this.hTeacherT += dt;
          const tp = this.teacherSpot();
          const door = new THREE.Vector3(DOOR_X[1], 0, W / 2 + 0.2);
          const k = Math.min(1, this.hTeacherT / 6);
          t.play('Walk', 0.3);
          const from = new THREE.Vector3(tp.x, 0, tp.z);
          const mid = new THREE.Vector3(DOOR_X[1] + 2.2, 0, W / 2 + 1.2);
          const pos = k < 0.5 ? from.clone().lerp(mid, k * 2) : mid.clone().lerp(door, (k - 0.5) * 2);
          const dir = pos.clone().sub(t.root.position);
          if (dir.lengthSq() > 1e-6) t.root.rotation.y = Math.atan2(dir.x, dir.z);
          t.root.position.copy(pos);
          t.setOpacity(k > 0.85 ? Math.max(0, 1 - (k - 0.85) / 0.15) : 1);
          if (k >= 1) {
            this.hTeacherT = -1;
            t.root.position.set(0, -50, 0);
          }
        }
      }
      t.update(dt);
    }
    const m = this.mom;
    if (m) {
      m.root.visible = this.chapter === 2 && this.area === 'home' && this.hMomT >= 0;
      if (m.root.visible) {
        this.hMomT += dt;
        m.talking = this.speaking('mom');
        m.play(m.talking ? 'Talk' : 'Idle', 0.4);
        m.lookAt(new THREE.Vector3(cam.x, cam.y, cam.z));
        // she steps into the doorway first, then speaks (voice, words and lips together), then goes back to the kitchen
        if (this.hMomBye < 0) m.setOpacity(Math.min(1, this.hMomT / 0.35));
        if (!this.hMomSaid && this.hMomT > 0.6) {
          this.hMomSaid = true;
          this.say([H_MOM, H_MOM_2], () => (this.hMomBye = this.hMomT + 0.5));
        }
        if (this.hMomBye >= 0 && this.hMomT > this.hMomBye) {
          m.setOpacity(Math.max(0, 1 - (this.hMomT - this.hMomBye) / 0.8));
          if (this.hMomT > this.hMomBye + 0.8) this.hMomT = -1;
        }
      }
      m.update(dt);
    }
  }

  private updateHalqa(dt: number) {
    const at = (t: number, prev: number, x: number) => prev < x && t >= x;
    this.updateWomen(dt);
    // ---- Gulnora opa speaks as you step into 202, then leaves for the hall
    if (this.area === 'corridor' && this.hDoorOpen && !this.hTeacherSaid && this.pz > W / 2 + 0.6 && !this.inputLocked) {
      this.hTeacherSaid = true;
      this.say(this.hDay > 1 ? H_TEACHER_2 : H_TEACHER_1, () => {
        this.hTeacherT = 0;
      });
    }
    // ---- waking up at 07:00
    if (this.hWakeT >= 0 && this.phase === 'playing') {
      const prev = this.hWakeT;
      // her morning text waits on the screen until you answer it or put it away
      if (!this.hSmsWait) this.hWakeT += dt;
      else if (this.hThread.length === 1 && (this.hSmsIdle += dt) > 20) this.dismissSms();
      const t = this.hWakeT;
      this.updateWakeUp(t);
      if (at(t, prev, 0.5)) this.alarm = this.audio.alarm();
      if (at(t, prev, 4.8)) {
        try {
          this.alarm?.stop();
        } catch {
          /* ignore */
        }
        this.alarm = null;
        this.audio.sms();
        this.cb.onPhone?.({ mode: 'sms', who: 'friend', text: MORNING_SMS, time: '07:00' });
      }
      if (at(t, prev, 7.6)) this.say([H_WAKE_THOUGHT(this.hDay)]);
      if (at(t, prev, 12.6)) {
        this.audio.sms();
        this.hShowMorningText();
      }
      if (at(t, prev, 17.2)) {
        this.cb.onPhone?.(null);
        this.hWakeT = -1;
        this.inputLocked = false;
        const o = this.home.position;
        this.px = o.x - 0.35;
        this.pz = o.z - 0.9;
        this.yaw = Math.PI - 0.1;
        this.pitch = 0;
        this.homeEyeY = EYE;
        this.wakeFade = 'white';
        // mum looks in at the door on her way back to the kitchen
        this.hMomT = 0;
        this.hMomSaid = false;
        this.hMomBye = -1;
      }
    }
    // ---- out of the door: fade, then the school entrance at 07:50
    if (this.hTravelT >= 0) {
      const prev = this.hTravelT;
      this.hTravelT += dt;
      const t = this.hTravelT;
      if (t < 0.8) this.cb.onFade(t / 0.8, 'black');
      if (at(t, prev, 1.3)) {
        this.setArea('prologue');
        this.hClock = Math.max(this.hClock, H_SCHOOL);
        // just inside the entrance doors, facing into the lobby
        this.px = ROOM_ORIGIN.x + 1.2;
        this.pz = ROOM_ORIGIN.z + 5.1;
        this.yaw = 0;
        this.pitch = -0.05;
        this.vx = this.vz = 0;
        this.audio.door(false);
      }
      if (t > 1.3 && t < 2.3) this.cb.onFade(1 - (t - 1.3), 'black');
      if (t >= 2.3) {
        this.cb.onFade(0, 'black');
        this.hTravelT = -1;
        this.inputLocked = false;
      }
    }
    // ---- the guard at his window remembers nothing of last night
    if (this.area === 'prologue' && !this.hGuardSaid && !this.inputLocked && this.guard) {
      const gp = this.guard.root.position;
      if (Math.hypot(this.px - gp.x, this.pz - gp.z) < 3.6) {
        this.hGuardSaid = true;
        this.guardState = 'talk';
        this.say(this.hDay > 1 ? H_GUARD_2 : H_GUARD_1, () => {
          this.guardState = 'room';
          this.guard?.lookAt(null);
        });
      }
    }
    // ---- game clock: runs while you are free; hold to make it run faster
    if (this.phase === 'playing' && this.hWakeT < 0 && this.hBellT < 0 && this.hTravelT < 0) {
      const fast = (this.hFast || this.keys.has('KeyT')) && !this.curLine;
      this.hClock = Math.min(H_BELL_AT, this.hClock + dt * H_RATE * (fast ? H_FAST : 1));
      if (this.hClock >= H_BELL_AT) this.hBeginBell();
    }
    this.gameClock = this.hClock;
    const txt = this.hFmt(this.hClock);
    if (txt !== this.hClockText) {
      this.hClockText = txt;
      this.cb.onClock?.(txt);
    }
    // ---- things and people within reach
    this.hUpdatePrompt();
    this.hUpdateLocker(dt);
    this.hUpdateTursunoy(dt);
    this.hUpdateJournal(dt);
    // ---- 10:45: the bell should ring and makes no sound; the day goes white and starts again
    if (this.hBellT >= 0) {
      this.hBellT += dt;
      const t = this.hBellT;
      if (t > 3.2) this.cb.onFade(Math.min(1, (t - 3.2) / 2.2), 'white');
      if (t > 6.2) {
        this.wakeFade = 'white';
        this.hBeginDay();
      }
    }
  }

  /** 202 stands unlocked in the morning: it swings open as you come up to it. */
  private updateHalqaDoor(dt: number) {
    const hw = W / 2;
    const x = DOOR_X[1];
    if (!this.hDoorOpen) {
      if (Math.hypot(this.px - x, this.pz - (hw - 0.6)) < 1.6) {
        this.hDoorOpen = true;
        this.hDoorT = 0;
        this.audio.door(true);
        this.finalRoom.visible = true;
        this.finalNotebook.visible = false;
        this.m0.doors[1].voidMesh.visible = false;
        this.finalGlow.visible = false;
        this.finalLight.visible = true;
        this.finalLight.intensity = 5;
        this.finalRoomLights[0].intensity = 6;
        this.finalRoomLights[1].intensity = 4.5;
      }
      return;
    }
    this.hDoorT += dt;
    const k = Math.min(1, this.hDoorT / 1.1);
    this.m0.doors[1].pivot.rotation.y = -1.35 * (1 - Math.pow(1 - k, 3));
  }

  private spillTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,214,150,0.55)');
    gr.addColorStop(1, 'rgba(255,214,150,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private resetFinalDoor() {
    this.finalState = 'none';
    this.finalT = 0;
    if (this.finalGlow) this.finalGlow.visible = false;
    if (this.finalInside) this.finalInside.visible = false;
    if (this.finalRoom) this.finalRoom.visible = false;
    if (this.finalRoomLights.length) { this.finalRoomLights[0].intensity = 3.2; this.finalRoomLights[1].intensity = 2.2; }
    this.m0.doors[1].voidMesh.visible = true;
    if (this.finalLight) {
      this.finalLight.intensity = 0;
      this.finalLight.visible = false;
    }
    this.m0.doors[1].pivot.rotation.y = 0;
  }

  private updateFinalDoor(dt: number) {
    if (this.chapter === 2) {
      if (this.area === 'corridor') this.updateHalqaDoor(dt);
      return;
    }
    if (this.area !== 'corridor' || this.finalState === 'none') return;
    const hw = W / 2;
    const x = DOOR_X[1];
    if (this.finalState === 'wait') {
      if (Math.hypot(this.px - x, this.pz - (hw - 0.6)) < 1.35) {
        // the key turns, the door swings open on white light
        this.finalState = 'open';
        this.finalT = 0;
        this.inputLocked = true;
        this.audio.play('lock', { vol: 0.9 });
        this.hasKey = false;
        this.cb.onKey?.(false);
        this.after(0.9, () => {
          this.say(BAG_LINES);
          this.cb.onClues?.([...this.found, 'dil_note'], this.thumbs);
        });
      }
      return;
    }
    this.finalT += dt;
    const t = this.finalT;
    // face the door
    const want = Math.atan2(-(x - this.px), -(hw + 5 - this.pz));
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * (1 - Math.exp(-4 * dt));
    this.pitch += (0 - this.pitch) * (1 - Math.exp(-4 * dt));
    if (t > 0.7) {
      if (!this.finalRoom.visible) {
        this.fullEnding = this.found.length >= CLUES.length;
        this.finalNotebook.visible = this.fullEnding;
        this.finalRoom.visible = true;
        this.finalLight.visible = true;
        this.m0.doors[1].voidMesh.visible = false;
        this.audio.door(true);
        this.finalGlow.visible = false;
      }
      const k = Math.min(1, (t - 0.7) / 1.4);
      this.m0.doors[1].pivot.rotation.y = -1.35 * (1 - Math.pow(1 - k, 3));
      this.finalLight.intensity = 9 * k;
    }
    // step into the doorway and look at the class photo on the far wall
    if (t > 2.0) {
      const k = Math.min(1, (t - 2.0) / 1.8);
      const e = k * k * (3 - 2 * k);
      this.px += (x - this.px) * Math.min(1, dt * 2.5);
      this.pz = THREE.MathUtils.lerp(this.finalFromZ, hw + 0.35, e);
      this.pitch += (-0.36 - this.pitch) * (1 - Math.exp(-2 * dt));
    } else this.finalFromZ = this.pz;
    if (t > 4.2 && this.phase === 'playing') {
      this.inputLocked = false;
      this.beginFinale();
    }
  }

  // ---------------------------------------------------------------- objective marker
  private buildMarker(container: HTMLElement) {
    const m = document.createElement('div');
    m.style.cssText =
      'position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:15;display:none;transition:opacity .4s';
    m.innerHTML =
      '<svg viewBox="0 0 34 34" width="34" height="34" style="filter:drop-shadow(0 0 6px rgba(255,200,110,.7))">' +
      '<circle cx="17" cy="17" r="12" fill="rgba(20,16,10,.35)" stroke="#ffd27a" stroke-width="2"/>' +
      '<path d="M17 9 L23 17 L17 25 L11 17 Z" fill="#ffd27a"/></svg>';
    const a = document.createElement('div');
    a.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;';
    a.innerHTML =
      '<svg viewBox="0 0 14 14" width="14" height="14" style="position:absolute;left:-7px;top:-33px"><path d="M7 1 L13 12 L1 12 Z" fill="#ffd27a"/></svg>';
    m.appendChild(a);
    container.appendChild(m);
    this.marker = m;
    this.markerArrow = a;
  }

  /** Where the player should head now, or null: the stairs after the guard's talk, door 202 at the end. */
  private objective(): THREE.Vector3 | null {
    if (this.phase !== 'playing' || this.inputLocked) return null;
    if (this.chapter === 2) {
      if (this.area === 'home') return this.markerV.set(this.home.position.x - 0.05, 1.2, this.home.position.z + 1.95);
      if (this.area === 'prologue' && this.upstairsT < 0)
        return this.markerV.set(this.room.stairsMark.x, 1.25, this.room.stairsMark.z);
      if (this.area === 'corridor' && !this.hJournalToday)
        return this.hDoorOpen ? this.markerV.copy(this.journalPos).setY(1.05) : this.markerV.set(DOOR_X[1], 1.5, W / 2 - 0.05);
      return null;
    }
    if (this.area === 'prologue' && this.guardState === 'room' && this.upstairsT < 0)
      return this.markerV.set(this.room.stairsMark.x, 1.25, this.room.stairsMark.z);
    if (this.area === 'corridor' && this.finalState === 'wait') return this.markerV.set(DOOR_X[1], 1.5, W / 2 - 0.05);
    return null;
  }

  private updateMarker() {
    const m = this.marker;
    if (!m) return;
    const o = this.objective();
    if (!o) {
      m.style.display = 'none';
      return;
    }
    const dist = Math.hypot(o.x - this.px, o.z - this.pz);
    if (dist < 1.1) {
      m.style.display = 'none';
      return;
    }
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const v = o.clone().project(this.camera);
    const behind = v.z > 1;
    let sx = (v.x * 0.5 + 0.5) * w;
    let sy = (-v.y * 0.5 + 0.5) * h;
    if (behind) {
      sx = w - sx;
      sy = h - sy;
    }
    const pad = 40;
    const off = behind || sx < pad || sx > w - pad || sy < pad || sy > h - pad;
    if (off) {
      // pin to the screen edge, pointing the way
      const cx = w / 2, cy = h / 2;
      let dx = sx - cx, dy = sy - cy;
      if (behind && Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 1;
      const s = Math.min((cx - pad) / Math.max(1e-3, Math.abs(dx)), (cy - pad) / Math.max(1e-3, Math.abs(dy)));
      sx = cx + dx * s;
      sy = cy + dy * s;
      this.markerArrow.style.display = 'block';
      this.markerArrow.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`;
    } else this.markerArrow.style.display = 'none';
    m.style.display = 'block';
    m.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    m.style.opacity = dist < 2.5 ? String(Math.max(0, (dist - 1.1) / 1.4)) : '1';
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
      if (this.chapter === 2)
        this.after(1.6, () => {
          if (this.hIntercomSaid) return;
          this.hIntercomSaid = true;
          this.audio.play('intercom_click', { vol: 0.3 });
          this.say(H_INTERCOM);
        });
      else this.after(3.0, () => this.ring());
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
    // he gestures while he speaks
    g.talking = this.speaking('guard');
    if (this.time > this.guardGiveUntil) g.play(g.talking ? 'Talk' : 'Idle', 0.5);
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
      const want = 0.05;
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

  /** A trace of her you turned back from: keep its picture and remember it. */
  private foundClue(id: string): Line | null {
    if (this.found.includes(id)) return null;
    this.found.push(id);
    this.audio.play('intercom_click', { vol: 0.3, rate: 2.6 });
    this.cb.onClues?.(this.found.slice(), this.thumbs);
    // the thought came when you saw it; don't say it again in the next corridor
    if (this.clueSaid.has(id)) return null;
    return CLUE_THOUGHTS[id] ?? null;
  }

  /** Her traces: you think about one the moment you look at it, not after you have turned back. */
  private clueSaid = new Set<string>();
  private clueTmp = new THREE.Vector3();
  private updateClueSight() {
    const a = this.anomaly;
    if (!a || !a.id.startsWith('clue_') || this.clueSaid.has(a.id) || this.found.includes(a.id)) return;
    if (this.curLine || this.callActive || this.phoneRinging || this.area !== 'corridor') return;
    const c = this.m0.clues;
    const p = this.clueTmp;
    if (a.id === 'clue_music') this.m0.group.localToWorld(p.copy(CLUE_POS.music));
    else if (a.id === 'clue_phone') this.m0.group.localToWorld(p.copy(CLUE_POS.phone));
    else (a.id === 'clue_photo' ? c.photo : a.id === 'clue_locker' ? c.locker : c.chalk).getWorldPosition(p);
    const dx = p.x - this.px;
    const dz = p.z - this.pz;
    const dist = Math.hypot(dx, dz);
    if (dist > 4.5) return;
    // in front of you: within ~35 degrees of where you look
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    if ((dx * fx + dz * fz) / Math.max(0.001, dist) < 0.82 && dist > 1.4) return;
    const line = CLUE_THOUGHTS[a.id];
    if (!line) return;
    this.clueSaid.add(a.id);
    this.say([line]);
  }

  private storyOnLoop(correct: boolean, clueLine: Line | null = null) {
    this.audio.eerie(this.count >= 5 ? 0.7 : this.count >= 3 ? 0.35 : 0);
    if (this.curLine || this.callActive || this.phoneRinging) return;
    let delay = 1.4;
    if (clueLine) {
      this.after(1.2, () => this.say([clueLine]));
      delay = 1.2 + lineDur(clueLine) + 0.8;
    }
    if (correct) {
      const ev = BY_COUNT[this.count];
      if (!ev || this.playedCounts.has(this.count)) return;
      this.playedCounts.add(this.count);
      if (ev === 'sms') {
        this.after(delay + 0.1, () => {
          this.audio.sms();
          this.cb.onPhone?.({ mode: 'sms', who: 'unknown', text: UNKNOWN_SMS, time: this.clock() });
          this.after(5.5, () => this.cb.onPhone?.(null));
        });
      } else this.after(delay, () => this.say(ev));
    } else if (this.mistakes > 0) {
      const l = ON_MISTAKE[this.mistakeLine++ % ON_MISTAKE.length];
      this.after(1.0, () => this.say([l]));
    }
  }

  private updateStory(dt: number) {
    if (this.chapter === 1 && this.phase === 'playing') this.updateClueSight();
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
    this.updateWakeUp(t);
    // 1 alarm, 2 Sardor's text, 3 "I heard this yesterday", 4 the class chat without her,
    // 5 her note from the bag (then her notebook in the full ending), 6 end card
    const full = this.fullEnding;
    const step = t > (full ? 31 : 26.5) ? 6 : t > 22 ? 5 : t > 14.5 ? 4 : t > 10.5 ? 3 : t > 5.6 ? 2 : t > 0.6 ? 1 : 0;
    if (step === 5 && full && t > 26.5 && !this.notebookShown) {
      this.notebookShown = true;
      this.cb.onPhone?.({ mode: 'photo', image: this.thumbs.notebook, time: '07:03' });
      this.cb.onLine?.(NOTEBOOK_THOUGHT);
    }
    if (step === 4 && t > 17.7 && !this.listThought) {
      this.listThought = true;
      this.cb.onLine?.(LIST_THOUGHT);
    }
    if (step === this.epiStep) return;
    this.epiStep = step;
    if (step === 1) {
      this.audio.morning(true);
      this.alarm = this.audio.alarm();
      this.setArea('home');
    }
    if (step === 2) {
      try {
        this.alarm?.stop();
      } catch {
        /* ignore */
      }
      this.alarm = null;
      this.audio.sms();
      this.cb.onPhone?.({ mode: 'sms', who: 'friend', text: MORNING_SMS, time: '07:00' });
    }
    if (step === 3) this.cb.onLine?.(MORNING_THOUGHT);
    if (step === 4) {
      this.cb.onLine?.(null);
      this.audio.play('intercom_click', { vol: 0.25, rate: 2 });
      this.cb.onPhone?.({ mode: 'list', title: '11-B', members: CLASS_LIST, time: '07:01' });
    }
    if (step === 5) {
      this.cb.onPhone?.({ mode: 'photo', image: this.thumbs.dil_note, time: '07:02' });
      this.cb.onLine?.(NOTE_THOUGHT);
    }
    if (step === 6) {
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

  /** Music box from room 203 and the phone on the floor: loudness follows how far you are. */
  private updateClueSounds() {
    const on = this.area === 'corridor' && (this.phase === 'playing' || this.phase === 'paused');
    const vol = (p: THREE.Vector3, k: number) => {
      const d = Math.hypot(this.px - p.x, this.pz - p.z);
      return (k / (1 + d * d * 0.06)) * (this.phase === 'paused' ? 0 : 1);
    };
    if (on && this.st.musicBox) this.audio.setLoop('musicbox', vol(CLUE_POS.music, 0.55));
    else this.audio.stopLoop('musicbox', 0.6);
    if (on && this.st.floorPhone) {
      this.audio.setLoop('floor_ring', vol(CLUE_POS.phone, 0.5), 0.1);
      // screen pulses like an incoming call
      this.m0.clues.phoneScreen.color.setScalar(0.75 + 0.25 * Math.sin(this.time * 6));
    } else this.audio.stopLoop('floor_ring', 0.3);
  }

  private updateWorld(dt: number) {
    this.updateClueSounds();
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

    if (st.camWatch) {
      // the corner camera turns after you
      const h = this.m0.small.camHead;
      h.getWorldPosition(this.clueTmp);
      const dx = this.px - this.clueTmp.x;
      const dz = this.pz - this.clueTmp.z;
      const yaw = Math.atan2(-dx, -dz);
      const pitch = -Math.atan2(this.clueTmp.y - EYE, Math.hypot(dx, dz));
      let d = yaw - h.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      h.rotation.y += d * Math.min(1, dt * 2.5);
      h.rotation.x += (pitch - h.rotation.x) * Math.min(1, dt * 2.5);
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

    for (const p of this.shadowGirls) if (p.root.parent?.visible) p.update(dt);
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
