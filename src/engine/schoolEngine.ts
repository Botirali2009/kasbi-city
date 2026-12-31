import * as THREE from 'three';
import { BikeBell } from './bikeBell';
import { CarAudio } from './carAudio';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { BIG_PITCH, clamp, FH, floorY, L1, NF, REAR_WC, SMALL_PITCH, SPOTS, within } from './constants';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { GeometryBuilder, intoBox, outOfBox, type CollisionBox, type SurfaceEntry } from './geometryBuilder';
import { buildMainBuilding, buildRoomPlateAtlas, buildSideBlocks } from './interiorBuilder';
import { buildExteriorDynamic, buildExteriorStatic, type AnimatedFlag } from './exteriorBuilder';
import { createDevZoneGroup, formatDevInfo, resolveLocationName } from './devZones';
import { FootstepSynth, type SurfaceType } from './footsteps';
import { capAfterCrash, clearCrashCap, detectTier, lowerTier, readGpuName, rememberSlowDevice, watchForCrash } from './deviceTier';
import { initAssetLoaders } from './assetLoaders';
import { disposeBicycleTemplate } from '../world/bicycle';
import { disposeCarTemplates, updateCarLods } from '../world/carLod';
import { DEFAULT_POSTFX_TUNING, PostFx, type PostFxLevel, type PostFxTuning } from './postFx';
import { DRINK_DURATION, InteractableManager, PC_BOOT_DURATION } from './interactables';
import {
  InteractionRegistry,
  buildAllRoomZones,
  resolveArchitecturalZone,
  type ArchitecturalZone,
  type InteractableContext,
} from './interaction';
import { buildArchitecturalDetails, type ArchDetailsHandle } from '../world/archDetails';
import { buildClassroomFurniture, type Stage2ModuleHandle } from '../world/classroomFurniture';
import { buildTeacherAndBoards, type TeacherBoardsHandle } from '../world/teacherAndBoards';
import { buildComputerLabStations } from '../world/computerLab';
import { buildCorridorFurniture, type CorridorFurnitureHandle } from '../world/corridorFurniture';
import { buildRestroomFixtures, type RestroomsHandle } from '../world/restrooms';
import { buildLibraryInterior, type LibraryHandle } from '../world/library';
import { buildAssemblyHall, type AssemblyHallHandle } from '../world/assemblyHall';
import { buildElevatorSystem, type ElevatorHandle } from '../world/elevator';
import { buildStreetAndYard, type StreetYardHandle } from '../world/streetAndYard';
import { buildBasketballPhysics, type BasketballCourtHandle } from '../world/basketballPhysics';
import { buildInteractiveWindows, type InteractiveWindowsHandle } from '../world/interactiveWindows';
import { createHeldItemsManager, type HeldItemsHandle } from '../world/heldItems';
import { DayNightController } from '../world/dayNightCycle';
import { buildCanteenBuffetAndGate, type CanteenBuffetHandle } from '../world/canteenBuffet';
import { buildTransportSystem, type TransportHandle } from '../world/transportSystem';
import { buildYardSwitch, depthInYard, yardColliders } from '../world/schoolYard';
import { buildKasbiDistrict, type KasbiDistrictHandle } from '../world/kasbiDistrict';
import { buildHighwayCityMap, type HighwayCityHandle } from '../world/highwayCityMap';
import type { KasbiTown } from '../world/kasbi/town';
import {
  buildShowroomStage,
  type GarageEnvironmentState,
  type ShowroomHandle,
} from '../world/showroomStage';
import {
  DEFAULT_CAR_CONFIG,
  type CarCustomConfig,
  type CarModelId,
  type GarageCameraPreset,
} from '../world/carCatalog';
import { buildNpcSystem, type NpcSystemHandle } from './npcSystem';
import { dailyTasks } from '../sim/dailyTasks';
import { DIALOGUE, type DialogueLine } from '../sim/dialogue';
import { gameClock } from '../sim/gameClock';
import { PlayerNeeds, type BuffetFoodId } from '../sim/needs';
import { clearSavedGame, hasSavedGame, loadSavedGame, saveGameState } from '../sim/persistence';
import { getActiveLesson } from '../sim/schedule';
import { NpcTaskManager } from '../sim/tasks';
import {
  BUFFET_PRICES,
  ECONOMY_CONFIG,
  EconomyManager,
  formatSom,
  type ShopItemId,
} from '../sim/economy';
import { AcademicsManager, getWeekdayName, isSchoolDay } from '../sim/academics';
import { JobManager, type JobId } from '../sim/jobs';
import { SceneOptimizer, type ZoneCullingTargets } from './optimizer';
import type { PcStationSpec, WaterCoolerSpec } from './geometryBuilder';
import type {
  HudSnapshot,
  JoystickState,
  LoadingProgress,
  PcSession,
  PerfStats,
  QualityPreset,
  RoomInfo,
  Spot,
  UserSettings,
} from '../types/scene';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onJoystickUpdate: (joy: JoystickState) => void;
  onPointerLockChange: (locked: boolean) => void;
  onSettingsChange: (settings: UserSettings) => void;
  onPcSessionChange: (session: PcSession | null) => void;
  onLoadingChange: (loading: LoadingProgress) => void;
  onError: (message: string) => void;
}

interface QualitySettings {
  pixelRatioMax: number;
  shadows: boolean;
  shadowMapSize: number;
  anisotropy: number;
  fogFar: number;
  interiorLightCount: number;
  /** Post-processing level (AO + bloom + colour grade); null = render directly */
  postFx: PostFxLevel | null;
}

const QUALITY_CONFIG: Record<QualityPreset, QualitySettings> = {
  low: {
    pixelRatioMax: 1.0,
    shadows: false,
    shadowMapSize: 512,
    anisotropy: 2,
    fogFar: 320,
    interiorLightCount: 0,
    postFx: null,
  },
  medium: {
    pixelRatioMax: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    anisotropy: 4,
    fogFar: 440,
    interiorLightCount: 3,
    // Keep Medium crisp (1K PBR + 1K HDRI + shadows) without multi-pass GTAO/Bloom so laptops without a dGPU stay smooth
    postFx: null,
  },
  high: {
    pixelRatioMax: 1.75,
    shadows: true,
    shadowMapSize: 2048,
    anisotropy: 8,
    fogFar: 560,
    interiorLightCount: 7,
    postFx: 'high',
  },
};

const CALIBRATED_POSTFX_TUNING: PostFxTuning = {
  ...DEFAULT_POSTFX_TUNING,
  bloom: 0.07,
  bloomThreshold: 1.35,
  bloomRadius: 0.24,
  saturation: 0.93,
  contrast: 1.04,
  vignette: 0.28,
  grain: 0.016,
  highlightTint: [0.014, 0.008, -0.008],
};

// Lightweight bloom-only post-FX for Part 5 Low Polish (ao = 0 disables GTAOPass completely inside postFx.ts)
const LOW_POLISH_POSTFX_TUNING: PostFxTuning = {
  ...CALIBRATED_POSTFX_TUNING,
  ao: 0,
  bloom: 0.075,
  bloomThreshold: 1.3,
  bloomRadius: 0.24,
  grain: 0,
  vignette: 0.14,
};

// v2 always stored 'low' without asking; its other settings are kept, the level is measured again.
const SETTINGS_KEY = 'kasbi3d_settings_v3';
const OLD_SETTINGS_KEY = 'kasbi3d_settings_v2';

function detectSoftwareWebGL(): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(readGpuName());
}

function readSavedSettings(): Partial<UserSettings> | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw) as Partial<UserSettings>;
    const old = window.localStorage.getItem(OLD_SETTINGS_KEY);
    if (!old) return null;
    const { quality: _q, shadows: _s, shaderEffects: _e, ...rest } = JSON.parse(old) as Partial<UserSettings>;
    return rest;
  } catch {
    return null;
  }
}

function loadSavedSettings(): UserSettings {
  const saved = readSavedSettings();
  const chosen = saved?.qualityChosen === true && Boolean(saved.quality);
  // Measuring takes a few milliseconds, so it is skipped when the player has already decided.
  const wanted = chosen ? saved!.quality! : detectTier();
  const defaultQuality = capAfterCrash(wanted);
  const qDefaults = QUALITY_CONFIG[defaultQuality];
  const fallback: UserSettings = {
    quality: defaultQuality,
    chunkDistance: 1.0,
    fov: 62,
    shadows: qDefaults.shadows,
    shaderEffects: qDefaults.postFx !== null,
    sensitivity: 1.0,
    invertY: false,
    headBob: true,
    sound: true,
    playerGender: 'boy',
    showNpcs: true,
  };
  if (!saved) return fallback;
  const parsed = saved;
  // Shadow and effect switches belong to the level they were set on.
  const sameTier = parsed.quality === defaultQuality;
  return {
      quality: defaultQuality,
      qualityChosen: chosen,
      chunkDistance:
        typeof parsed.chunkDistance === 'number' ? clamp(parsed.chunkDistance, 0.6, 1.4) : fallback.chunkDistance,
      fov: typeof parsed.fov === 'number' ? clamp(Math.round(parsed.fov), 55, 85) : fallback.fov,
      shadows: sameTier && typeof parsed.shadows === 'boolean' ? parsed.shadows : fallback.shadows,
      shaderEffects: sameTier && typeof parsed.shaderEffects === 'boolean' ? parsed.shaderEffects : fallback.shaderEffects,
      sensitivity: typeof parsed.sensitivity === 'number' ? clamp(parsed.sensitivity, 0.35, 2.5) : fallback.sensitivity,
      invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : fallback.invertY,
      headBob: typeof parsed.headBob === 'boolean' ? parsed.headBob : fallback.headBob,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : fallback.sound,
      playerGender: parsed.playerGender === 'girl' ? 'girl' : 'boy',
      showNpcs: typeof parsed.showNpcs === 'boolean' ? parsed.showNpcs : fallback.showNpcs,
  };
}

function saveSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

declare global {
  interface Window {
    __sayr?: {
      teleport: (x: number, y: number, z: number, yaw?: number, pitch?: number, fly?: boolean) => void;
      goSpot: (id: string) => void;
      setQuality: (q: QualityPreset) => void;
      toggleDev: () => void;
      postFx: (partial?: Partial<PostFxTuning>) => PostFxTuning | null;
      getState: () => { x: number; y: number; z: number; yaw: number; pitch: number; fly: boolean; zone: string };
    };
  }
}

type MapMode = 'school' | 'highway' | 'kasbi';

/** From the bicycle the eyes rest on the road a little ahead, with the handlebar at the bottom of the picture. */
const RIDER_PITCH = -0.47;

export class SchoolEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private settings: UserSettings;
  private rendererLabel: string;
  private footsteps: FootstepSynth;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambLight!: THREE.AmbientLight;
  private fillLight!: THREE.DirectionalLight;
  private roomLocalLight!: THREE.PointLight;
  private interiorLights: THREE.PointLight[] = [];
  private interiorBaseIntensities: number[] = [];
  private roomDimAmount = 0;
  private fog!: THREE.Fog;
  private skyMesh!: THREE.Mesh;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envIsRoom = false;
  private hdrTexture: THREE.DataTexture | null = null;
  private hdrLoadedUrl: string | null = null;
  private hdrRequestId = 0;
  private postFx: PostFx | null = null;
  private postFxTuning: PostFxTuning = { ...CALIBRATED_POSTFX_TUNING };
  private matLib!: MaterialLibrary;
  private archDetails: ArchDetailsHandle | null = null;
  private stage2Modules: Stage2ModuleHandle[] = [];
  private teacherBoards: TeacherBoardsHandle | null = null;
  private corridorFurn: CorridorFurnitureHandle | null = null;
  private restrooms: RestroomsHandle | null = null;
  private interactiveWindows: InteractiveWindowsHandle | null = null;
  private assemblyHall: AssemblyHallHandle | null = null;
  private elevator: ElevatorHandle | null = null;
  private streetYard: StreetYardHandle | null = null;
  private basketball: BasketballCourtHandle | null = null;
  private zoneTargets: ZoneCullingTargets = {};
  private optimizer = new SceneOptimizer();
  /** F3, or ?fps in the address for phones. */
  private perfOverlay = /[?&]fps\b/.test(window.location.search);
  private latestPerfStats: PerfStats | null = null;
  private updateTreeWind: ((elapsed: number, quality: QualityPreset) => void) | null = null;
  private devZoneHandle!: { group: THREE.Group; dispose: () => void };

  private staticMeshes: THREE.Mesh[] = [];
  private extraDisposables: Array<{ dispose: () => void }> = [];
  private flags: AnimatedFlag[] = [];
  private interactables!: InteractableManager;
  private interactionRegistry = new InteractionRegistry();
  private archZones: ArchitecturalZone[] = [];
  private heldItem: 'cup' | 'extinguisher' | 'book' | 'journal' | null = null;
  private extinguisherSpraying = false;
  private heldItems: HeldItemsHandle | null = null;
  private canteenBuffet: CanteenBuffetHandle | null = null;
  private library: LibraryHandle | null = null;
  private npcs: NpcSystemHandle | null = null;
  private transport: TransportHandle | null = null;
  private kasbiDistrict: KasbiDistrictHandle | null = null;
  private highwayCity: HighwayCityHandle | null = null;
  /** The real Mug'lon town, downloaded on the first visit. */
  private town: KasbiTown | null = null;
  private showroom: ShowroomHandle | null = null;
  private showroomActive = false;
  /** Start menu shows the school by default; the garage showroom only when the player opens it. */
  private menuGarage = false;
  private endCrashWatch: (() => void) | null = null;
  /** Studio reflections for the garage (built once), and the world lighting to put back on exit. */
  private showroomEnvRT: THREE.WebGLRenderTarget | null = null;
  private showroomSavedEnv: {
    env: THREE.Texture | null;
    envIntensity: number;
    bg: THREE.Color | THREE.Texture | null;
    fog: THREE.Fog | THREE.FogExp2 | null;
  } | null = null;
  private selectedCarModel: CarModelId = 'onix';
  private selectedCarColor = 0x1e40af;
  private selectedCarTint = false;
  private selectedCarConfig: CarCustomConfig = { ...DEFAULT_CAR_CONFIG };
  private schoolCol: CollisionBox[] = [];
  /** The school inside the real town: its walls without the made-up streets, and the switch between the two surroundings. */
  private yardCol: CollisionBox[] = [];
  private townWalls: CollisionBox[] = [];
  private yard: ReturnType<typeof buildYardSwitch> | null = null;
  private yardPieces: THREE.Object3D[] = [];
  /** The map the player asked for; the school and the town are one world once the town is loaded. */
  private chosenMap: MapMode = 'school';
  private townFailed = false;
  /** Drawn at all, and alive (doors, lessons, people). */
  private schoolShown = true;
  private schoolAlive = true;
  /** 1 under the open sky of the town, 0 inside a building. */
  private openSky = 1;
  private mapMode: MapMode = 'school';
  private schoolVisibilityBackups: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
  private showroomVisibilityBackups: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
  private npcTasks = new NpcTaskManager();
  private subtitle: { speaker: string; text: string } | null = null;
  private subtitleTimer = 0;
  private runWarningCountDay = -1;
  private runWarningCount = 0;
  private taskMarker: THREE.Mesh | null = null;
  private taskMarkerAnchor = new THREE.Vector3();
  private taskTargetPos = new THREE.Vector3();
  private taskInteractable: {
    id: string;
    kind: 'npcTask';
    position: THREE.Vector3;
    radius: number;
    minDot: number;
    icon: 'id-card' | 'book-open' | 'clipboard-check';
    action: string;
    label: string;
    getPosition: () => THREE.Vector3;
    canUse: (ctx: InteractableContext) => boolean;
    use: () => void;
  } | null = null;
  private heldBookId: string | null = null;
  private libraryShelfOpen = false;
  private libraryShelfIndex = -1;
  private bookReaderOpen = false;
  private readerBellAlert = false;
  private seatedReading: {
    seatPos: THREE.Vector3;
    lookYaw: number;
    eyeOffset: number;
    prevPos: THREE.Vector3;
    prevYaw: number;
    prevPitch: number;
  } | null = null;
  private needs = new PlayerNeeds();
  private economy = new EconomyManager();
  private academics = new AcademicsManager();
  private jobs = new JobManager();
  private phoneOpen = false;
  private quizSubject: string | null = null;
  private daySummaryOpen = false;
  private dayNight = new DayNightController();
  private bellUnsub: (() => void) | null = null;
  private buffetOpen = false;
  private debug10x = false;
  private restoredSaveOnBoot = false;
  private saveTimer = 0;
  private sleepTransition: { elapsed: number; swapped: boolean } | null = null;
  private sleepFadeOpacity = 0;
  private needsHandwash = false;
  private toiletTransition: { elapsed: number; flushed: boolean } | null = null;
  private toiletFadeOpacity = 0;
  private toiletBlackoutActive = false;
  private lookVec = new THREE.Vector3();
  private interactCtx: InteractableContext = {
    playerPos: new THREE.Vector3(),
    playerFloorY: 0,
    lookDir: new THREE.Vector3(0, 0, -1),
    isFly: false,
    isBusy: false,
    inElevator: false,
    heldItem: null,
    basketballHolding: false,
    currentZoneId: 'global',
  };

  private col: CollisionBox[] = [];
  private sur: SurfaceEntry[] = [];
  private rooms: RoomInfo[] = [];

  // Player kinematic & smooth walking state
  private pos = new THREE.Vector3(0, 0, 41.5);
  private velX = 0;
  private velZ = 0;
  private velY = 0;
  private onGround = true;
  private wasOnGround = true;
  private smoothEyeY = 0;
  private landingDip = 0;
  private landingDipVel = 0;
  private bobPhase = 0;
  private bobBlend = 0;
  private lastStepHalfCycle = 0;
  private currentFov = 62;

  // Smooth camera orientation (small natural turning inertia)
  private yaw = 0;
  private pitch = 0.08;
  private targetYaw = 0;
  private targetPitch = 0.08;
  /** Riding a bicycle: how far the head is turned from straight ahead, and where the look input stood last frame. */
  private riderHead = { turn: 0, seenYaw: 0, seenPitch: 0, still: 0 };

  // Modes & focused 3D interaction sequences
  private fly = false;
  private run = false;
  private devMode = false;
  private started = false;
  private paused = false;
  private introAngle = 0;
  private toastText: string | null = null;
  private toastTimer = 0;

  private drinkFocus: {
    cooler: WaterCoolerSpec;
    savedCamPos: THREE.Vector3;
    savedYaw: number;
    savedPitch: number;
    pourCamPos: THREE.Vector3;
    pourYaw: number;
    pourPitch: number;
  } | null = null;

  private pcFocus: {
    pc: PcStationSpec;
    phase: 'entering' | 'active' | 'exiting';
    elapsed: number;
    alreadyOn: boolean;
    savedCamPos: THREE.Vector3;
    savedYaw: number;
    savedPitch: number;
    targetPos: THREE.Vector3;
    targetYaw: number;
    targetPitch: number;
  } | null = null;

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private ignoreNextLockDelta = false;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private joyTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lastLookTouchX = 0;
  private lastLookTouchY = 0;
  private joy: JoystickState = { active: false, ox: 0, oy: 0, dx: 0, dy: 0 };

  // Loop state
  private disposed = false;
  private rafId = 0;
  private fenceTimerId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private readonly carAudio = new CarAudio();
  private readonly bikeBell = new BikeBell();
  private contextLost = false;
  private isPreloading = false;
  private preloadGen = 0;
  private fpsGuardActive = false;
  private fpsGuardElapsed = 0;
  private fpsGuardFrames = 0;
  // Part 5: Low-quality adaptive polish (following 1024 sun shadow 30m + light bloom when indoor FPS > 45)
  private lowPolishActive = false;
  private lowPolishDenied = false;
  private lowPolishElapsed = 0;
  private lowPolishFrames = 0;
  private lowShadowFrame = 0;
  private manualVisualOverride = false;

  // Constants
  private readonly PLAYER_R = 0.26;
  private readonly EYE_H = 1.52;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.settings = loadSavedSettings();
    this.endCrashWatch = watchForCrash(() => this.settings.quality);
    this.currentFov = this.settings.fov;
    this.rendererLabel = 'WebGL2 PBR';
    this.footsteps = new FootstepSynth();
    this.footsteps.setEnabled(this.settings.sound);
    gameClock.setTimeScale(1, 'debug');
    this.bellUnsub = gameClock.subscribe('bell', ({ kind, lesson }) => {
      if (!this.started || this.isPreloading || this.showroomActive || !this.schoolAlive) return;
      this.footsteps.playSchoolBell(kind);
      if (this.bookReaderOpen) {
        this.readerBellAlert = true;
        this.emitHud();
      }
      this.showToast(kind === 'start' ? `${lesson.lesson} boshlandi` : `${lesson.lesson} tugadi`);
    });

    try {
      this.emitLoading({
        active: true,
        ready: false,
        percent: 5,
        stage: '3D sahna yaratilmoqda...',
        detail: '',
      });
      this.initRenderer();
      this.initScene();
      this.bindEvents();
      this.exposeDebugHandle();
      this.callbacks.onSettingsChange({ ...this.settings });
      this.emitHud();
      this.lastTime = performance.now();
      this.scheduleNextFrame();
      void this.preloadAssetsForQuality(this.settings.quality);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL ishga tushmadi';
      this.callbacks.onError(msg);
    }
  }

  private initRenderer(): void {
    const q = QUALITY_CONFIG[this.settings.quality];
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    initAssetLoaders(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const maxPR = this.isSoftwareGl ? 1 : q.pixelRatioMax;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));
    this.renderer.setSize(width, height);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    // Near plane 0.05 prevents clipping close-up 3D drinking cups & monitor bezels; far matches fogFar (Low 320, Med 440, High 560)
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, width / height, 0.05, q.fogFar);
    this.camera.rotation.order = 'YXZ';
  }

  private initScene(): void {
    const q = QUALITY_CONFIG[this.settings.quality];
    this.scene = new THREE.Scene();
    this.scene.add(this.camera);
    this.heldItems = createHeldItemsManager(this.scene, this.camera, this.settings.quality);
    this.scene.background = new THREE.Color(0xc8dcf0);
    this.fog = new THREE.Fog(0xd4e3f0, 140, q.fogFar);
    this.scene.fog = this.fog;

    this.installRoomEnvironment();

    const hemi = new THREE.HemisphereLight(0xc9e0ff, 0x877f6b, 0.4);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const amb = new THREE.AmbientLight(0xffffff, 0.09);
    this.scene.add(amb);
    this.ambLight = amb;

    // Sun direction aligned directly with Poly Haven kloofendal_43d_clear_puresky HDRI sun peak (elev ~50 deg, az ~30 deg)
    this.sunLight = new THREE.DirectionalLight(0xfff3de, 1.45);
    this.sunLight.position.set(70, 96, 41);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadows;
    this.sunLight.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.camera.left = -82;
    this.sunLight.shadow.camera.right = 82;
    this.sunLight.shadow.camera.top = 78;
    this.sunLight.shadow.camera.bottom = -78;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const fillLight = new THREE.DirectionalLight(0xcfe2ff, 0.22);
    fillLight.position.set(-55, 45, -60);
    this.scene.add(fillLight);
    this.fillLight = fillLight;

    this.roomLocalLight = new THREE.PointLight(0xfff1d8, 0, 14, 1.5);
    this.scene.add(this.roomLocalLight);

    // Warm-white interior ceiling bounce lights (Low: 0, Medium: 3, High: 7)
    const lightSpecs: Array<[number, number, number, number, number]> = [
      [0, 6.8, 4.5, 3.4, 24],
      [-18, 3.7, 0, 2.0, 22],
      [18, 3.7, 0, 2.0, 22],
      [-18, 7.2, 0, 1.9, 22],
      [18, 7.2, 0, 1.9, 22],
      [-18, 10.7, 0, 1.8, 22],
      [18, 10.7, 0, 1.8, 22],
    ];
    this.interiorLights = lightSpecs.map(([lx, ly, lz, intensity, dist], idx) => {
      const pl = new THREE.PointLight(0xfff1d8, intensity, dist, 1.5);
      pl.position.set(lx, ly, lz);
      pl.visible = idx < q.interiorLightCount;
      this.scene.add(pl);
      return pl;
    });
    this.interiorBaseIntensities = this.interiorLights.map((pl) => pl.intensity);

    const maxAniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), q.anisotropy);
    this.matLib = createMaterialLibrary(maxAniso, this.isSoftwareGl, this.settings.quality);
    // Ceilings only face down, so sun, sky and environment light barely reach them and big rooms
    // (canteen, library, halls) rendered them pitch black. A faint emissive stands in for the light
    // that bounces off the floor and walls in a real room.
    {
      const ceil = this.matLib.mats.ceiling as THREE.MeshStandardMaterial | undefined;
      if (ceil) {
        ceil.emissive.setHex(0xf3f1ea);
        ceil.emissiveIntensity = 0.26;
      }
    }

    // Fallback procedural sky dome (scaled inside camera.far so Low far=320 never clips the sky!)
    const skyGeo = new THREE.SphereGeometry(260, 28, 14);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.matLib.textures.sets.sky.map,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.scale.setScalar((q.fogFar * 0.88) / 260);
    this.skyMesh.renderOrder = -2;
    this.scene.add(this.skyMesh);
    this.extraDisposables.push(skyGeo, skyMat);

    const gb = new GeometryBuilder();
    buildMainBuilding(gb);
    buildSideBlocks(gb);
    buildExteriorStatic(gb);

    const plateTex = buildRoomPlateAtlas(gb, this.matLib.mats, maxAniso);
    this.extraDisposables.push(plateTex);

    this.staticMeshes = gb.buildMeshes(this.scene, this.matLib.mats);

    this.archDetails = buildArchitecturalDetails(gb, this.matLib.mats, this.settings.quality);
    this.scene.add(this.archDetails.group);

    // Stage 2 & 3: High-detail instanced interior furniture, equipment, corridors, restrooms, library & assembly hall
    const classroomFurn = buildClassroomFurniture(gb, this.matLib.mats, this.settings.quality);
    this.teacherBoards = buildTeacherAndBoards(gb, this.matLib.mats, this.settings.quality);
    const computerLabs = buildComputerLabStations(gb, this.matLib.mats, this.settings.quality);
    const corridorFurn = buildCorridorFurniture(gb, this.matLib.mats, this.settings.quality);
    const restrooms = buildRestroomFixtures(gb, this.matLib.mats, this.settings.quality);
    const library = buildLibraryInterior(gb, this.matLib.mats, this.settings.quality);
    this.library = library;
    this.assemblyHall = buildAssemblyHall(gb, this.matLib.mats, this.settings.quality);
    this.corridorFurn = corridorFurn;
    this.restrooms = restrooms;
    this.stage2Modules = [classroomFurn, computerLabs, corridorFurn, restrooms, library];
    this.scene.add(this.teacherBoards.group);
    this.scene.add(this.assemblyHall.group);
    this.stage2Modules.forEach((m) => this.scene.add(m.group));

    this.interactiveWindows = buildInteractiveWindows(gb.openableWindows, this.matLib.mats);
    this.scene.add(this.interactiveWindows.group);

    const extras = buildExteriorDynamic(this.scene, gb, this.matLib.mats, maxAniso);
    this.flags = extras.flags;
    this.updateTreeWind = extras.updateWind;
    this.extraDisposables.push(...extras.disposables);

    this.streetYard = buildStreetAndYard(gb, this.matLib.mats, this.settings.quality);
    this.scene.add(this.streetYard.group);

    this.elevator = buildElevatorSystem(this.scene, this.matLib.mats, {
      onDoorSlide: (opening) => this.footsteps.playElevatorDoor(opening),
      onMotorHum: (active, speedRatio) => this.footsteps.setElevatorHum(active, speedRatio),
      onArrivalChime: () => this.footsteps.playElevatorChime(),
    });

    this.basketball = buildBasketballPhysics(this.settings.quality, {
      onBounce: (intensity) => this.footsteps.playBasketballBounce(intensity),
      onHit: (intensity, isRim) => this.footsteps.playBasketballHit(intensity, isRim),
      onSwish: (pts) => {
        this.footsteps.playBasketballSwish();
        this.needs.onBasketballScore(pts === 3 ? 3 : 2);
        const doneTitle = dailyTasks.complete('play_basketball');
        this.showToast(doneTitle ? `+${pts} · Vazifa bajarildi!` : `+${pts}`);
      },
    });
    this.scene.add(this.basketball.group);

    this.interactables = new InteractableManager(this.scene, gb, this.matLib.mats);
    this.interactables.attachAssemblyHall(this.assemblyHall);
    this.interactables.setPlayerGenderGetter(() => this.settings.playerGender);
    this.registerAllInteractables(gb);
    library.registerInteractables(this.interactionRegistry, {
      onOpenShelf: (shelfIndex) => this.openLibraryShelf(shelfIndex),
      onSitReadingChair: (seatPos, lookYaw, eyeOffset) => this.sitAtReadingChair(seatPos, lookYaw, eyeOffset),
    });
    this.canteenBuffet = buildCanteenBuffetAndGate(
      this.scene,
      gb,
      {
        onEatFood: (food) => this.selectBuffetFood(food),
        onGoHome: () => this.openDaySummary(),
      },
      this.interactionRegistry,
    );

    this.col = gb.col;
    this.sur = gb.sur;
    this.rooms = gb.rooms;

    this.npcs = buildNpcSystem({
      colliders: this.col,
      rooms: this.rooms,
      studentChairs: gb.studentChairs,
      teacherStations: gb.teacherStations,
    });
    this.npcs.setVisible(this.settings.showNpcs);
    this.scene.add(this.npcs.group);

    // Stage 11: Surrounding Kasbi neighborhood district (cross-streets, Kasbi bog'i park, shops, mahalla blocks)
    this.kasbiDistrict = buildKasbiDistrict(this.col, this.settings.quality);
    this.scene.add(this.kasbiDistrict.group);
    this.schoolCol = this.col;

    // Lightweight high-FPS Highway City Test Map (toggled via setMapMode('highway'))
    this.highwayCity = buildHighwayCityMap(this.settings.quality);
    this.scene.add(this.highwayCity.group);

    // 3D Garage / Showroom turntable stage for the main screen
    this.showroom = buildShowroomStage();
    this.scene.add(this.showroom.group);
    this.showroom.group.visible = false;

    // Stage 10: Rideable courtyard bicycle, drivable brand-free Sardor sedan, and crosswalk-obeying traffic
    this.transport = buildTransportSystem(this.col, this.interactionRegistry, {
      hasOwnedBicycle: () => this.economy.hasItem('bicycle'),
      onEnterVehicle: () => {
        this.riderHead = { turn: 0, seenYaw: this.targetYaw, seenPitch: RIDER_PITCH, still: 0 };
        if (this.transport?.getActiveVehicle()?.kind === 'bike') {
          this.targetPitch = RIDER_PITCH;
          this.bikeBell.prepare(this.footsteps.getContext());
        }
        this.keys.clear();
        this.velX = 0;
        this.velZ = 0;
        this.velY = 0;
        this.phoneOpen = false;
        this.emitHud();
      },
      onExitVehicle: (_kind, ex, ey, ez, yaw) => {
        this.pos.set(ex, ey, ez);
        this.smoothEyeY = ey;
        this.yaw = yaw + Math.PI;
        this.targetYaw = yaw + Math.PI;
        this.pitch = 0.04;
        this.targetPitch = 0.04;
        this.onGround = true;
        this.wasOnGround = true;
        this.keys.clear();
        this.velX = 0;
        this.velZ = 0;
        this.emitHud();
      },
      onStatusToast: (msg) => this.showToast(msg),
      onCrash: (speed) => this.carAudio.crash(speed),
    });
    this.scene.add(this.transport.group);

    // Stage 7: Lightweight glowing 3D waypoint diamond above active NPC task target
    const markerGeo = new THREE.OctahedronGeometry(0.18, 0);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.taskMarker = new THREE.Mesh(markerGeo, markerMat);
    this.taskMarker.name = 'npc-task-marker';
    this.taskMarker.visible = false;
    this.taskMarker.renderOrder = 6;
    this.scene.add(this.taskMarker);

    this.zoneTargets = {
      archDetails: this.archDetails.group,
      classroomFurn: classroomFurn.group,
      teacherBoards: this.teacherBoards.group,
      computerLabs: computerLabs.group,
      corridorFurn: corridorFurn.group,
      restrooms: restrooms.group,
      library: library.group,
      assemblyHall: this.assemblyHall.group,
      elevator: this.elevator.group,
      basketball: this.basketball.group,
      streetYard: this.streetYard.group,
    };

    // Stage 6+: Precompute exact frustum bounds, register static/room/tree chunks & shadow policy
    const allRoomChunks = [
      ...(classroomFurn.cullChunks ?? []),
      ...(this.teacherBoards.cullChunks ?? []),
      ...(computerLabs.cullChunks ?? []),
      ...(corridorFurn.cullChunks ?? []),
      ...(restrooms.cullChunks ?? []),
      ...(library.cullChunks ?? []),
    ];
    this.optimizer.optimizeSceneBounds(this.scene, this.skyMesh);
    this.optimizer.registerStaticChunks(this.staticMeshes);
    this.optimizer.registerRoomChunks(allRoomChunks);
    this.optimizer.registerTreeCells(extras.treeCells);
    this.optimizer.registerCullingGroups(this.zoneTargets);
    this.optimizer.applyShadowPolicy(
      this.scene,
      this.settings.quality,
      this.settings.quality === 'low' && this.settings.shadows,
    );

    this.devZoneHandle = createDevZoneGroup();
    this.scene.add(this.devZoneHandle.group);

    const startSpot = SPOTS.find((s) => s.id === 'facade') ?? SPOTS[0];
    this.applySpot(startSpot);

    const saved = loadSavedGame();
    if (saved) {
      this.restoredSaveOnBoot = true;
      gameClock.restore(saved.clock);
      this.needs.restore(saved.needs);
      this.economy.restore(saved.economy);
      this.academics.restore(saved.academics);
      this.jobs.restore(saved.jobs);
      this.pos.set(saved.player.x, saved.player.y, saved.player.z);
      this.yaw = saved.player.yaw;
      this.targetYaw = saved.player.yaw;
      this.pitch = saved.player.pitch;
      this.targetPitch = saved.player.pitch;
      this.fly = saved.player.fly;
      this.onGround = !saved.player.fly;
      this.wasOnGround = this.onGround;
      this.elevator?.syncToPlayerFloor(this.pos.y);
      this.smoothEyeY = this.pos.y;
    }

    this.canteenBuffet?.update(gameClock.now(), 0);
    this.dayNight.update(
      {
        minutes: gameClock.now(),
        quality: this.settings.quality,
        isLowPolish: this.lowPolishActive,
        isHdrActive: !this.envIsRoom && this.hdrTexture !== null,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        ambLight: this.ambLight,
        fillLight: this.fillLight,
        fog: this.fog,
        scene: this.scene,
        skyMesh: this.skyMesh,
        mats: this.matLib.mats,
        streetYard: this.streetYard,
      },
      true,
    );
    this.matLib.setLocationHint(this.isPlayerIndoors());

    this.rebuildPostFx();
  }

  private installRoomEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const nextEnvRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    const prevEnvRT = this.envRenderTarget;
    this.envRenderTarget = nextEnvRT;
    this.envIsRoom = true;
    this.scene.environment = nextEnvRT.texture;
    this.scene.environmentIntensity = 0.48;
    prevEnvRT?.dispose();
  }

  private isPlayerIndoors(): boolean {
    return this.pos.y >= 0.5 && Math.abs(this.pos.x) < 68 && this.pos.z > -38 && this.pos.z < 9;
  }

  private startFpsGuard(preset: QualityPreset): void {
    if (this.isSoftwareGl || preset === 'low') {
      this.fpsGuardActive = false;
      this.fpsGuardElapsed = 0;
      this.fpsGuardFrames = 0;
      return;
    }
    this.fpsGuardActive = true;
    this.fpsGuardElapsed = 0;
    this.fpsGuardFrames = 0;
  }

  private emitLoading(state: LoadingProgress): void {
    if (this.disposed) return;
    this.callbacks.onLoadingChange(state);
  }

  private nextFrame(): Promise<void> {
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  /**
   * Preloads all textures, sky HDRI, and GPU shaders for the selected quality tier
   * behind a real 0-100% progress bar so surfaces never pop in while walking.
   */
  private async preloadAssetsForQuality(preset: QualityPreset): Promise<void> {
    const myGen = ++this.preloadGen;
    this.isPreloading = true;
    this.fpsGuardActive = false;

    const qualityName = preset === 'high' ? 'Yuqori (2K)' : preset === 'medium' ? "O'rta (1K)" : 'Past (Tezkor)';
    this.emitLoading({
      active: true,
      ready: false,
      percent: 12,
      stage: 'Bino va xonalar tayyorlanmoqda...',
      detail: qualityName,
    });
    await this.nextFrame();
    if (this.disposed || myGen !== this.preloadGen) return;

    if (preset === 'low') {
      this.emitLoading({
        active: true,
        ready: false,
        percent: 58,
        stage: 'Yengil teksturalar tayyorlanmoqda...',
        detail: qualityName,
      });
      await this.loadSkyHdri('low');
      await this.nextFrame();
      if (this.disposed || myGen !== this.preloadGen) return;
    } else {
      await this.matLib.preloadAll(this.renderer, (loaded, total) => {
        if (this.disposed || myGen !== this.preloadGen) return;
        const pct = 15 + Math.round((loaded / Math.max(1, total)) * 63);
        this.emitLoading({
          active: true,
          ready: false,
          percent: pct,
          stage: 'Teksturalar yuklanmoqda',
          detail: `${loaded} / ${total}`,
        });
      });
      if (this.disposed || myGen !== this.preloadGen) return;

      const hdrLabel = preset === 'high' ? '2K HDRI' : '1K HDRI';
      this.emitLoading({
        active: true,
        ready: false,
        percent: 80,
        stage: 'Osmon va yoritish yuklanmoqda...',
        detail: hdrLabel,
      });
      await this.loadSkyHdri(preset, (ratio) => {
        if (this.disposed || myGen !== this.preloadGen) return;
        const pct = 80 + Math.round(clamp(ratio, 0, 1) * 12);
        this.emitLoading({
          active: true,
          ready: false,
          percent: pct,
          stage: 'Osmon va yoritish yuklanmoqda...',
          detail: hdrLabel,
        });
      });
      if (this.disposed || myGen !== this.preloadGen) return;
    }

    this.emitLoading({
      active: true,
      ready: false,
      percent: 94,
      stage: 'Shaderlar tayyorlanmoqda...',
      detail: '',
    });
    await this.nextFrame();
    if (this.disposed || myGen !== this.preloadGen) return;

    // Pre-compile active shaders so the first step inside the building does not hitch
    if (!this.isSoftwareGl && !this.contextLost) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader warmup errors on restricted drivers
      }
    }
    await this.nextFrame();
    if (this.disposed || myGen !== this.preloadGen) return;

    this.isPreloading = false;
    this.dayNight.resetShadowSchedule();
    this.dayNight.update(
      {
        minutes: gameClock.now(),
        quality: this.settings.quality,
        isLowPolish: this.lowPolishActive,
        isHdrActive: !this.envIsRoom && this.hdrTexture !== null,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        ambLight: this.ambLight,
        fillLight: this.fillLight,
        fog: this.fog,
        scene: this.scene,
        skyMesh: this.skyMesh,
        mats: this.matLib.mats,
        streetYard: this.streetYard,
      },
      true,
    );
    this.emitLoading({
      active: false,
      ready: true,
      percent: 100,
      stage: 'Tayyor',
      detail: '',
    });
    this.startFpsGuard(preset);
  }

  /**
   * Loads the CC0 Poly Haven daylight pure-sky HDRI on Medium (1k) and High (2k).
   * On Low, loads 0 external HDRI files and restores procedural skyMesh + RoomEnvironment.
   */
  private loadSkyHdri(quality: QualityPreset, onProgress?: (ratio: number) => void): Promise<void> {
    if (quality === 'low') {
      this.hdrRequestId++;
      if (this.hdrTexture) {
        this.hdrTexture.dispose();
        this.hdrTexture = null;
      }
      this.hdrLoadedUrl = null;
      if (!this.envIsRoom) {
        this.installRoomEnvironment();
      }
      this.scene.background = new THREE.Color(0xc8dcf0);
      this.scene.backgroundIntensity = 1.0;
      this.skyMesh.visible = true;
      onProgress?.(1);
      return Promise.resolve();
    }

    const url = quality === 'high' ? '/hdr/sky_2k.hdr' : '/hdr/sky_1k.hdr';
    if (this.hdrLoadedUrl === url) {
      onProgress?.(1);
      return Promise.resolve();
    }
    const reqId = ++this.hdrRequestId;
    const loader = new RGBELoader();

    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        onProgress?.(1);
        resolve();
      };
      const timeoutId = window.setTimeout(done, 12000);

      loader.load(
        url,
        (tex) => {
          if (this.disposed || reqId !== this.hdrRequestId) {
            tex.dispose();
            done();
            return;
          }
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          const nextEnvRT = pmrem.fromEquirectangular(tex);
          pmrem.dispose();

          const prevEnvRT = this.envRenderTarget;
          const prevHdr = this.hdrTexture;

          this.envRenderTarget = nextEnvRT;
          this.envIsRoom = false;
          this.hdrTexture = tex;
          this.hdrLoadedUrl = url;

          this.scene.environment = nextEnvRT.texture;
          this.scene.environmentIntensity = 0.48;
          this.scene.background = tex;
          this.scene.backgroundIntensity = 0.86;
          this.skyMesh.visible = false;

          prevEnvRT?.dispose();
          prevHdr?.dispose();
          done();
        },
        (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onProgress?.(evt.loaded / evt.total);
          }
        },
        () => {
          // Fallback: keep procedural skyMesh + RoomEnvironment active
          done();
        },
      );
    });
  }

  /** Runs GTAO at half drawing-buffer resolution on Medium without modifying postFx.ts. */
  private applyMediumHalfResGtao(level: PostFxLevel | null, width: number, height: number): void {
    if (level !== 'medium' || !this.postFx) return;
    const gtao = (this.postFx as unknown as { gtao?: { setSize?: (w: number, h: number) => void } }).gtao;
    if (gtao && typeof gtao.setSize === 'function') {
      const pr = this.renderer.getPixelRatio();
      const halfW = Math.max(1, Math.floor(width * pr * 0.5));
      const halfH = Math.max(1, Math.floor(height * pr * 0.5));
      gtao.setSize(halfW, halfH);
    }
  }

  /** (Re)creates the post-processing chain based on active quality preset & explicit shaderEffects toggle. */
  private rebuildPostFx(): void {
    if (this.postFx) {
      if (!this.lowPolishActive && this.settings.quality === 'high') {
        this.postFxTuning = this.postFx.getTuning();
      }
      this.postFx.dispose();
      this.postFx = null;
    }
    if (this.isSoftwareGl || !this.renderer.capabilities.isWebGL2) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    const shadersWanted = this.settings.shaderEffects || (this.settings.quality === 'low' && this.lowPolishActive);
    if (!shadersWanted) return;

    if (this.settings.quality !== 'high') {
      try {
        // Lightweight crisp bloom & color grade (ao: 0 skips expensive GTAO pass on Low/Medium)
        this.postFx = new PostFx(this.renderer, this.scene, this.camera, 'medium', width, height, LOW_POLISH_POSTFX_TUNING);
      } catch {
        this.postFx = null;
      }
      return;
    }

    const level: PostFxLevel = QUALITY_CONFIG[this.settings.quality].postFx ?? 'high';
    try {
      this.postFx = new PostFx(this.renderer, this.scene, this.camera, level, width, height, this.postFxTuning);
      this.applyMediumHalfResGtao(level, width, height);
    } catch (err) {
      console.warn('PostFx disabled:', err);
      this.postFx = null;
    }
  }

  /** Part 5: Enables 1024x1024 30m following sun shadow (every 2nd frame) + light bloom on Low when indoor FPS > 45. */
  private enableLowPolish(): void {
    if (this.lowPolishActive || this.settings.quality !== 'low' || this.isSoftwareGl) return;
    this.lowPolishActive = true;
    this.lowShadowFrame = 0;

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.sunLight.shadow.camera.left = -15;
    this.sunLight.shadow.camera.right = 15;
    this.sunLight.shadow.camera.top = 15;
    this.sunLight.shadow.camera.bottom = -15;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    this.optimizer.applyShadowPolicy(this.scene, 'low', true);
    this.updateLowFollowingSun(true);
    this.rebuildPostFx();
  }

  private disableLowPolish(denyForSession: boolean): void {
    if (denyForSession) this.lowPolishDenied = true;
    if (!this.lowPolishActive) return;
    this.lowPolishActive = false;

    this.renderer.shadowMap.autoUpdate = true;
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(70, 96, 41);
    this.sunLight.shadow.camera.left = -82;
    this.sunLight.shadow.camera.right = 82;
    this.sunLight.shadow.camera.top = 78;
    this.sunLight.shadow.camera.bottom = -78;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    if (this.settings.quality === 'low') {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.optimizer.applyShadowPolicy(this.scene, 'low', false);
    }
    this.rebuildPostFx();
  }

  /** Snaps the 30m Low-Polish sun shadow frustum around the player and updates every 2nd frame. */
  private updateLowFollowingSun(force = false): void {
    if (!this.lowPolishActive) return;
    this.lowShadowFrame = (this.lowShadowFrame + 1) & 1;
    if (!force && this.lowShadowFrame !== 0) return;

    const texel = 30 / 1024;
    const sx = Math.round(this.pos.x / texel) * texel;
    const sy = Math.round(this.pos.y / texel) * texel;
    const sz = Math.round(this.pos.z / texel) * texel;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(sx + 70, sy + 96, sz + 41);
    this.renderer.shadowMap.needsUpdate = true;
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    el.addEventListener('mousedown', this.onMouseDown);
    el.addEventListener('click', this.onCanvasClick);
    el.addEventListener('touchstart', this.onTouchStart, { passive: false });
    el.addEventListener('touchmove', this.onTouchMove, { passive: false });
    el.addEventListener('touchend', this.onTouchEnd, { passive: false });
    el.addEventListener('touchcancel', this.onTouchEnd, { passive: false });
    el.addEventListener('webglcontextlost', this.onContextLost);
    el.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    const el = this.renderer?.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    if (el) {
      el.removeEventListener('mousedown', this.onMouseDown);
      el.removeEventListener('click', this.onCanvasClick);
      el.removeEventListener('touchstart', this.onTouchStart);
      el.removeEventListener('touchmove', this.onTouchMove);
      el.removeEventListener('touchend', this.onTouchEnd);
      el.removeEventListener('touchcancel', this.onTouchEnd);
      el.removeEventListener('webglcontextlost', this.onContextLost);
      el.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
  }

  private exposeDebugHandle(): void {
    window.__sayr = {
      teleport: (x, y, z, yaw = 0, pitch = 0, fly = false) => {
        this.started = true;
        this.pos.set(x, y, z);
        this.smoothEyeY = y;
        this.yaw = yaw;
        this.targetYaw = yaw;
        this.pitch = pitch;
        this.targetPitch = pitch;
        this.fly = fly;
        this.velX = 0;
        this.velZ = 0;
        this.velY = 0;
        this.elevator?.syncToPlayerFloor(y);
        this.emitHud();
      },
      goSpot: (id) => {
        const s = SPOTS.find((sp) => sp.id === id);
        if (s) this.teleportToSpot(s);
      },
      setQuality: (q) => this.updateSettings({ quality: q }),
      toggleDev: () => this.toggleDevMode(),
      postFx: (partial) => {
        if (!this.postFx) return null;
        return partial ? this.postFx.setTuning(partial) : this.postFx.getTuning();
      },
      getState: () => ({
        x: Number(this.pos.x.toFixed(2)),
        y: Number(this.pos.y.toFixed(2)),
        z: Number(this.pos.z.toFixed(2)),
        yaw: Number(this.yaw.toFixed(3)),
        pitch: Number(this.pitch.toFixed(3)),
        fly: this.fly,
        zone: formatDevInfo(this.pos.x, this.pos.y, this.pos.z, this.yaw, this.fly, this.rooms).code,
      }),
    };
  }

  // --- Public API for React UI ---

  public setGarageCar(modelId: CarModelId, colorHex: number): void {
    this.selectedCarModel = modelId;
    this.selectedCarColor = colorHex;
    this.showroom?.setCar(modelId, colorHex);
    this.transport?.setPlayerCarSelection(modelId, colorHex);
  }

  public setGaragePaint(colorHex: number): void {
    this.selectedCarColor = colorHex;
    this.showroom?.setPaint(colorHex);
    this.transport?.setPlayerCarSelection(this.selectedCarModel, colorHex);
  }

  public setGarageTint(tinted: boolean): void {
    this.selectedCarTint = tinted;
    this.selectedCarConfig = { ...this.selectedCarConfig, tintLevel: tinted ? 95 : 0 };
    this.showroom?.setTint(tinted);
    this.transport?.setPlayerCarTint(tinted);
  }

  public setGarageConfig(config: CarCustomConfig): void {
    this.selectedCarConfig = { ...config };
    this.selectedCarTint = config.tintLevel > 0;
    this.showroom?.setConfig(config);
    this.transport?.setPlayerCarConfig(config);
  }

  public setGarageCamera(preset: GarageCameraPreset): void {
    this.showroom?.setCameraPreset(preset);
  }

  public setGarageHeight(heightNorm: number): void {
    this.showroom?.setCameraHeight(heightNorm);
  }

  public setGarageEnvironment(env: GarageEnvironmentState): void {
    this.showroom?.setEnvironment(env);
  }

  public addShowroomDragYaw(deltaRad: number): void {
    this.showroom?.addDragYaw(deltaRad);
  }

  public addShowroomDragPitch(deltaNorm: number): void {
    this.showroom?.addDragPitch(deltaNorm);
  }

  private enterShowroom(): void {
    if (!this.showroom || this.showroomActive) return;
    this.showroomActive = true;
    this.showroomVisibilityBackups = [];
    for (const child of this.scene.children) {
      if (child === this.showroom.group || child === this.camera) continue;
      if (child.visible) {
        this.showroomVisibilityBackups.push({ obj: child, vis: child.visible });
        child.visible = false;
      }
    }
    this.showroom.group.visible = true;
    // Cars need studio reflections to look like painted metal; the school's sky HDRI or low-quality
    // mode (no environment at all) left them flat and the garage background black.
    if (!this.showroomEnvRT && !this.contextLost) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const room = new RoomEnvironment();
        this.showroomEnvRT = pmrem.fromScene(room, 0.03);
        room.dispose();
        pmrem.dispose();
      } catch {
        this.showroomEnvRT = null;
      }
    }
    this.showroomSavedEnv = {
      env: this.scene.environment,
      envIntensity: this.scene.environmentIntensity,
      bg: this.scene.background as THREE.Color | THREE.Texture | null,
      fog: this.scene.fog as THREE.Fog | THREE.FogExp2 | null,
    };
    if (this.showroomEnvRT) {
      this.scene.environment = this.showroomEnvRT.texture;
      this.scene.environmentIntensity = 0.85;
    }
    this.scene.background = new THREE.Color(0x14181e);
    this.scene.fog = null;
    this.showroom.setCar(this.selectedCarModel, this.selectedCarColor);
    this.showroom.setConfig(this.selectedCarConfig);
    this.footsteps.updateAmbient(0.016, 0, false, 0);
  }

  private exitShowroom(): void {
    if (!this.showroom) return;
    this.showroom.group.visible = false;
    if (!this.showroomActive) return;
    this.showroomActive = false;
    if (this.showroomSavedEnv) {
      this.scene.environment = this.showroomSavedEnv.env;
      this.scene.environmentIntensity = this.showroomSavedEnv.envIntensity;
      this.scene.background = this.showroomSavedEnv.bg;
      this.scene.fog = this.showroomSavedEnv.fog;
      this.showroomSavedEnv = null;
    }
    for (const entry of this.showroomVisibilityBackups) {
      entry.obj.visible = entry.vis;
    }
    this.showroomVisibilityBackups = [];
  }

  public launchWithMap(mode: MapMode): void {
    if (this.isPreloading) return;
    if (this.wantsTown(mode)) {
      void this.loadTown().then((ok) => (ok || mode === 'school') && !this.disposed && this.launchWithMap(mode));
      return;
    }
    this.menuGarage = false;
    this.footsteps.unlock();
    this.exitShowroom();
    this.paused = false;
    this.started = true;
    this.transport?.setPlayerCarSelection(this.selectedCarModel, this.selectedCarColor);
    this.transport?.setPlayerCarConfig(this.selectedCarConfig);
    this.setMapMode(mode);
    if (mode === 'school' && !this.restoredSaveOnBoot) {
      const facade = SPOTS.find((s) => s.id === 'facade') ?? SPOTS[0];
      this.applySpot(facade);
    }
    this.emitHud();
  }

  public openGarage(): void {
    this.transport?.exitCurrentVehicle();
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.paused = false;
    this.started = false;
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.menuGarage = true;
    this.enterShowroom();
    this.emitHud();
  }

  /** Leave the garage showroom and go back to the school start menu. */
  public closeGarage(): void {
    this.menuGarage = false;
    this.exitShowroom();
    this.introAngle = 0;
    this.emitHud();
  }

  public startWalkthrough(): void {
    this.launchWithMap(this.chosenMap);
  }

  /** The town has to be downloaded first. The school can do without it when that has failed. */
  private wantsTown(mode: MapMode): boolean {
    return !this.town && !this.disposed && (mode === 'kasbi' || (mode === 'school' && !this.townFailed));
  }

  public startNewGame(): void {
    if (this.isPreloading) return;
    if (this.wantsTown('school')) {
      void this.loadTown().then(() => !this.disposed && this.startNewGame());
      return;
    }
    this.menuGarage = false;
    this.footsteps.unlock();
    this.exitShowroom();
    this.setMapMode('school');
    this.paused = false;
    this.started = true;
    this.restoredSaveOnBoot = false;
    this.startNewDay();
  }

  public returnToStartMenu(): void {
    this.flushSave();
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    this.setExtinguisherSpraying(false);
    this.buffetOpen = false;
    this.libraryShelfOpen = false;
    this.bookReaderOpen = false;
    this.readerBellAlert = false;
    this.seatedReading = null;
    this.heldBookId = null;
    if (this.heldItem === 'book') {
      this.heldItem = null;
      this.heldItems?.setHeldItem(null);
    }
    gameClock.setTimeScale(1, 'reading');
    this.drinkFocus = null;
    if (this.pcFocus) {
      this.pcFocus = null;
      this.interactables?.setPcLightActive(false);
      this.callbacks.onPcSessionChange(null);
    }
    this.started = false;
    if (this.chosenMap !== 'school' || this.town) this.setMapMode('school');
    this.menuGarage = false;
    this.exitShowroom();
    this.paused = false;
    this.started = false;
    this.restoredSaveOnBoot = hasSavedGame();
    this.introAngle = 0;
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public teleportToSpot(spot: Spot): void {
    if (spot.group === 'tuman') {
      if (this.isPreloading) return;
      if (this.wantsTown('kasbi')) {
        void this.loadTown().then((ok) => ok && !this.disposed && this.teleportToSpot(spot));
        return;
      }
      this.launchWithMap('kasbi');
      if (!this.town) return;
      this.town.fill(spot.x, spot.z, 210);
      this.townWalls = this.town.update(0, spot.x, spot.z) ?? this.townWalls;
      this.updateSchoolReach();
      this.joinWalls();
      this.applySpot(spot);
      this.showToast(spot.label);
      this.emitHud();
      return;
    }
    if (this.wantsTown('school')) {
      void this.loadTown().then(() => this.teleportToSpot(spot));
      return;
    }
    this.menuGarage = false;
    this.footsteps.unlock();
    this.exitShowroom();
    if (this.mapMode !== 'school' || this.town) this.setMapMode('school');
    this.started = true;
    this.paused = false;
    this.applySpot(spot);
    this.emitHud();
  }

  private applySpot(spot: Spot): void {
    if (this.pcFocus) {
      this.pcFocus = null;
      this.paused = false;
      this.interactables?.setPcLightActive(false);
      this.callbacks.onPcSessionChange(null);
    }
    this.drinkFocus = null;
    this.pos.set(spot.x, spot.y, spot.z);
    this.yaw = spot.yaw;
    this.targetYaw = spot.yaw;
    this.pitch = spot.pitch;
    this.targetPitch = spot.pitch;
    this.fly = spot.fly;
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.onGround = !spot.fly;
    this.wasOnGround = this.onGround;
    if (!spot.fly) {
      const g = this.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
      if (g > -50) this.pos.y = g;
    }
    this.elevator?.syncToPlayerFloor(this.pos.y);
    this.smoothEyeY = this.pos.y;
  }

  public updateSettings(partial: Partial<UserSettings>, byPlayer = true): void {
    if (partial.quality && byPlayer) {
      partial = { ...partial, qualityChosen: true };
      clearCrashCap();
    }
    const prevQuality = this.settings.quality;
    const prevShadows = this.settings.shadows;
    const prevShaders = this.settings.shaderEffects;
    const next: UserSettings = { ...this.settings, ...partial };

    if (typeof next.fov === 'number') {
      next.fov = clamp(Math.round(next.fov), 55, 85);
    }

    // Switching quality preset syncs shadows & shaderEffects to that tier's defaults unless explicitly set
    if (partial.quality && partial.quality !== prevQuality) {
      const qCfg = QUALITY_CONFIG[partial.quality];
      if (partial.shadows === undefined) next.shadows = qCfg.shadows;
      if (partial.shaderEffects === undefined) next.shaderEffects = qCfg.postFx !== null;
      this.manualVisualOverride = false;
    } else if (partial.shadows !== undefined || partial.shaderEffects !== undefined) {
      this.manualVisualOverride = true;
    }

    this.settings = next;
    saveSettings(this.settings);
    this.footsteps.setEnabled(this.settings.sound);
    if (this.settings.sound) this.footsteps.unlock();

    if (partial.fov !== undefined && !this.pcFocus) {
      this.currentFov = this.settings.fov;
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }

    if (partial.quality && partial.quality !== prevQuality) {
      this.applyQuality(partial.quality);
    } else if (next.shadows !== prevShadows || next.shaderEffects !== prevShaders) {
      this.applyVisualOverrides();
    }

    if (partial.playerGender !== undefined) {
      this.interactionRegistry.invalidate();
    }
    if (partial.showNpcs !== undefined) {
      this.npcs?.setVisible(this.settings.showNpcs && gameClock.phase() !== 'tun');
    }

    this.callbacks.onSettingsChange({ ...this.settings });
    this.emitHud();
  }

  private applyVisualOverrides(): void {
    const q = QUALITY_CONFIG[this.settings.quality];
    this.disableLowPolish(false);

    const shadowsOn = !this.isSoftwareGl && this.settings.shadows;
    const shadowSize = this.settings.quality === 'low' ? 1024 : q.shadowMapSize;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (!shadowsOn && this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    } else if (shadowsOn && this.sunLight.shadow.mapSize.width !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.optimizer.applyShadowPolicy(
      this.scene,
      this.settings.quality,
      this.settings.quality === 'low' && shadowsOn,
    );
    this.rebuildPostFx();
  }

  private applyRendererResolution(): void {
    const q = QUALITY_CONFIG[this.settings.quality];
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const maxPR = this.isSoftwareGl ? 1 : q.pixelRatioMax;
    const effectivePR = Math.max(0.55, Math.min(window.devicePixelRatio || 1, maxPR) * this.optimizer.getRenderScale());
    this.renderer.setPixelRatio(effectivePR);
    this.renderer.setSize(width, height);
    this.postFx?.setSize(width, height);
    this.applyMediumHalfResGtao(q.postFx, width, height);
  }

  private applyQuality(preset: QualityPreset): void {
    const q = QUALITY_CONFIG[preset];
    this.disableLowPolish(false);
    this.lowPolishDenied = false;
    this.lowPolishElapsed = 0;
    this.lowPolishFrames = 0;

    this.optimizer.resetRenderScale();
    const maxPR = this.isSoftwareGl ? 1 : q.pixelRatioMax;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));

    const shadowsOn = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (!shadowsOn && this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    } else if (shadowsOn && this.sunLight.shadow.mapSize.width !== q.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;

    const maxAniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), q.anisotropy);
    this.matLib.setQuality(preset, maxAniso, this.isPlayerIndoors());
    this.archDetails?.setQuality(preset);
    this.teacherBoards?.setQuality(preset);
    this.assemblyHall?.setQuality(preset);
    this.streetYard?.setQuality(preset);
    this.kasbiDistrict?.setQuality(preset);
    this.highwayCity?.setQuality(preset);
    this.town?.setQuality(preset);
    this.basketball?.setQuality(preset);
    this.heldItems?.setQuality(preset);
    this.stage2Modules.forEach((m) => m.setQuality(preset));
    this.optimizer.applyShadowPolicy(this.scene, preset, preset === 'low' && shadowsOn);
    this.fog.far = q.fogFar;
    this.camera.far = q.fogFar;
    this.camera.updateProjectionMatrix();
    this.skyMesh.scale.setScalar((q.fogFar * 0.88) / 260);
    this.interiorLights.forEach((pl, idx) => {
      pl.visible = idx < q.interiorLightCount;
    });
    this.rebuildPostFx();
    void this.preloadAssetsForQuality(preset);
  }

  public goToElevatorFloor(floorNum: number): void {
    const targetF = clamp(Math.round(floorNum), 1, NF);
    if (!this.isInsideElevator()) return;
    this.footsteps.unlock();
    this.fly = false;
    this.velY = 0;
    this.elevator?.goToFloor(targetF);
    this.emitHud();
  }

  private isInsideElevator(): boolean {
    if (this.elevator) {
      return this.elevator.isPlayerInside(this.pos.x, this.pos.y, this.pos.z, this.fly);
    }
    return this.pos.x > -6.4 && this.pos.x < -4.4 && this.pos.z < -1.65 && this.pos.z > -3.9 && !this.fly;
  }

  public toggleFly(): void {
    this.fly = !this.fly;
    this.velY = 0;
    this.emitHud();
  }

  public toggleRun(): void {
    this.run = !this.run;
    this.emitHud();
  }

  public triggerJump(): void {
    this.footsteps.unlock();
    if (!this.started) this.started = true;
    if (this.fly) {
      this.pos.y = clamp(this.pos.y + 2.2, 0, 88);
      return;
    }
    if (this.onGround && !this.elevator?.isRiding()) {
      this.velY = 7.4;
      this.onGround = false;
    }
  }

  public toggleDevMode(): void {
    this.devMode = !this.devMode;
    this.devZoneHandle.group.visible = this.devMode;
    this.emitHud();
  }

  public togglePerfOverlay(): void {
    this.perfOverlay = !this.perfOverlay;
    if (this.perfOverlay && this.renderer && this.scene) {
      this.latestPerfStats = this.optimizer.readPerfStats(this.renderer, this.scene, 10);
    }
    this.emitHud();
  }

  public toggleDebugTimeSpeed(): void {
    this.debug10x = !this.debug10x;
    gameClock.setTimeScale(this.debug10x ? 10 : 1, 'debug');
    this.showToast(this.debug10x ? 'Vaqt tezligi: 10x' : 'Vaqt tezligi: 1x');
  }

  public selectBuffetFood(food: BuffetFoodId): void {
    this.footsteps.unlock();
    const price = BUFFET_PRICES[food];
    const label = food === 'somsa' ? 'Somsa' : food === 'non' ? 'Non' : 'Choy';
    const day = gameClock.dayIndex();
    const time = gameClock.getFormattedTime();
    let freeHelp = false;

    if (!this.economy.spend(price, `Oshxona · ${label}`, day, time)) {
      if (food === 'non' || food === 'choy') {
        freeHelp = true;
      } else {
        this.showToast(`Mablag‘ yetarli emas (${formatSom(price)} so‘m)`);
        return;
      }
    }

    this.needs.onEatFood(food);
    this.heldItems?.triggerConsumeFood(food);
    this.footsteps.playEatFood(food);
    this.buffetOpen = false;
    this.flushSave();
    const doneFood = dailyTasks.complete('eat_food');
    const msg = freeHelp
      ? `${label} (bepul yordam)`
      : `${label} (-${formatSom(price)} so‘m)`;
    this.showToast(doneFood ? `${msg} · Vazifa bajarildi!` : msg);
  }

  public closeBuffetMenu(): void {
    if (!this.buffetOpen) return;
    this.buffetOpen = false;
    this.emitHud();
  }

  public togglePhone(): void {
    if (!this.started || this.pcFocus || this.bookReaderOpen || this.sleepTransition || this.toiletTransition) return;
    this.phoneOpen = !this.phoneOpen;
    if (this.phoneOpen) {
      this.keys.clear();
      this.velX = 0;
      this.velZ = 0;
      this.mouseDragging = false;
      if (document.pointerLockElement === this.renderer?.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  public closePhone(): void {
    if (!this.phoneOpen) return;
    this.phoneOpen = false;
    this.emitHud();
  }

  public startJob(id: JobId): void {
    const res = this.jobs.startJob(id, this.academics.getGpa());
    if (!res.ok) {
      this.showToast(res.reason ?? 'Ishni boshlab bo‘lmadi');
      return;
    }
    const active = this.jobs.getActiveJobState(this.academics.getGpa());
    this.phoneOpen = false;
    this.showToast(active ? `${active.title} · ${active.stepText}` : 'Ish boshlandi');
  }

  public cancelJob(): void {
    this.jobs.cancelJob();
    this.showToast('Ish bekor qilindi');
  }

  public buyShopItem(id: ShopItemId): void {
    const res = this.economy.buyItem(id, gameClock.dayIndex(), gameClock.getFormattedTime());
    if (!res.ok) {
      this.showToast(res.reason ?? 'Sotib olib bo‘lmadi');
      return;
    }
    this.needs.adjustMood(6);
    this.flushSave();
    this.showToast(`${res.item?.title ?? 'Buyum'} sotib olindi!`);
  }

  public openLessonQuiz(): void {
    const lesson = getActiveLesson(gameClock.now());
    if (!lesson) {
      this.showToast('Hozir dars vaqti emas');
      return;
    }
    if (this.academics.hasDoneQuizToday(lesson.note, gameClock.dayIndex())) {
      this.showToast('Bugungi test topshirilgan');
      return;
    }
    this.phoneOpen = false;
    this.quizSubject = lesson.note;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public submitLessonQuiz(subject: string, correctCount: number): void {
    const score = this.academics.recordQuizResult(subject, correctCount, gameClock.dayIndex());
    this.needs.adjustMood(score >= 4 ? 5 : -1);
    this.flushSave();
    this.showToast(`${subject}: ${score} baho`);
  }

  public closeLessonQuiz(): void {
    if (!this.quizSubject) return;
    this.quizSubject = null;
    this.emitHud();
  }

  public openDaySummary(): void {
    if (this.sleepTransition || this.daySummaryOpen) return;
    this.phoneOpen = false;
    this.daySummaryOpen = true;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public closeDaySummary(): void {
    if (!this.daySummaryOpen) return;
    this.daySummaryOpen = false;
    this.emitHud();
  }

  public confirmSleepNextDay(): void {
    this.daySummaryOpen = false;
    this.startSleepTransition();
  }

  public exitVehicle(): void {
    this.transport?.exitCurrentVehicle();
  }

  /** Rings the bicycle's bell; does nothing off the bicycle. */
  public ringBell(): void {
    if (this.paused || !this.transport?.ringBell()) return;
    if (!this.settings.sound) return;
    this.footsteps.unlock();
    this.bikeBell.ring(this.footsteps.getContext());
  }

  /** On-screen touch pedals and steering buttons (each -1..1, steer +left). */
  private touchDrive = { throttle: 0, steer: 0, handbrake: false, burnout: false };

  public setTouchDrive(throttle: number, steer: number, handbrake = false, burnout = false): void {
    this.touchDrive.handbrake = handbrake;
    this.touchDrive.burnout = burnout;
    this.touchDrive.throttle = throttle;
    this.touchDrive.steer = steer;
  }

  public openLibraryShelf(shelfIndex: number): void {
    if (this.libraryShelfOpen || this.bookReaderOpen) return;
    this.libraryShelfOpen = true;
    this.libraryShelfIndex = shelfIndex;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    this.setExtinguisherSpraying(false);
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public closeLibraryShelf(): void {
    if (!this.libraryShelfOpen) return;
    this.libraryShelfOpen = false;
    this.emitHud();
  }

  public selectLibraryBook(bookId: string): void {
    this.footsteps.unlock();
    this.heldBookId = bookId;
    this.heldItem = 'book';
    this.heldItems?.setHeldItem('book');
    this.libraryShelfOpen = false;
    if (this.seatedReading) {
      this.bookReaderOpen = true;
      this.readerBellAlert = false;
      gameClock.setTimeScale(0.25, 'reading');
      if (document.pointerLockElement === this.renderer?.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.showToast("Kitob olindi — o'qish stuli yoki divanga o'tiring");
    }
    this.emitHud();
  }

  public sitAtReadingChair(seatPos: THREE.Vector3, lookYaw: number, eyeOffset = 1.08): void {
    if (this.seatedReading) return;
    // Normalize current yaw so turning to lookYaw takes the shortest path (never spins 360°)
    const normYaw = Math.atan2(Math.sin(this.yaw - lookYaw), Math.cos(this.yaw - lookYaw)) + lookYaw;
    this.yaw = normYaw;
    this.seatedReading = {
      seatPos: seatPos.clone(),
      lookYaw,
      eyeOffset,
      prevPos: this.pos.clone(),
      prevYaw: normYaw,
      prevPitch: this.pitch,
    };
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    this.targetYaw = lookYaw;
    this.targetPitch = -0.14;
    if (this.heldItem === 'book' && this.heldBookId) {
      this.bookReaderOpen = true;
      this.readerBellAlert = false;
      gameClock.setTimeScale(0.25, 'reading');
      if (document.pointerLockElement === this.renderer?.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.showToast("Dam olish · Kitob olish yoki E — turish");
    }
    this.emitHud();
  }

  public closeBookReader(): void {
    if (!this.bookReaderOpen) return;
    this.bookReaderOpen = false;
    this.readerBellAlert = false;
    gameClock.setTimeScale(1, 'reading');
    this.emitHud();
  }

  public openHeldBookReader(): void {
    if (!this.seatedReading || this.heldItem !== 'book' || !this.heldBookId || this.bookReaderOpen) return;
    this.bookReaderOpen = true;
    this.readerBellAlert = false;
    gameClock.setTimeScale(0.25, 'reading');
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public standUpFromReading(): void {
    if (!this.seatedReading) return;
    this.bookReaderOpen = false;
    this.readerBellAlert = false;
    gameClock.setTimeScale(1, 'reading');
    const prev = this.seatedReading;
    this.pos.copy(prev.prevPos);
    this.smoothEyeY = prev.prevPos.y;
    this.yaw = prev.prevYaw;
    this.targetYaw = prev.prevYaw;
    this.pitch = prev.prevPitch;
    this.targetPitch = prev.prevPitch;
    this.seatedReading = null;
    this.emitHud();
  }

  public onBookPageTurn(totalPages: number): void {
    const safeTotal = Math.max(1, totalPages);
    const deltaMin = 17 / safeTotal;
    const nextMin = gameClock.now() + deltaMin;
    gameClock.skipTo(nextMin % 1440, { nextDay: nextMin >= 1440, silent: false });
    this.needs.onReadPage();
    dailyTasks.complete('read_book');
    this.emitHud();
  }

  public startNewDay(): void {
    clearSavedGame();
    dailyTasks.resetForNewDay();
    this.buffetOpen = false;
    this.libraryShelfOpen = false;
    this.bookReaderOpen = false;
    this.readerBellAlert = false;
    this.seatedReading = null;
    this.heldBookId = null;
    if (this.heldItem === 'book' || this.heldItem === 'journal') {
      this.heldItem = null;
      this.heldItems?.setHeldItem(null);
    }
    this.npcTasks.resetForNewDay(gameClock.dayIndex());
    this.economy.resetFull();
    this.academics.resetFull();
    this.jobs.resetFull();
    this.phoneOpen = false;
    this.quizSubject = null;
    this.daySummaryOpen = false;
    this.transport?.exitCurrentVehicle();
    this.subtitle = null;
    this.subtitleTimer = 0;
    this.runWarningCountDay = -1;
    this.runWarningCount = 0;
    gameClock.setTimeScale(1, 'reading');
    this.sleepTransition = null;
    this.sleepFadeOpacity = 0;
    this.toiletTransition = null;
    this.toiletFadeOpacity = 0;
    this.toiletBlackoutActive = false;
    this.needsHandwash = false;
    this.footsteps.setHandDryer(false);
    this.paused = false;
    gameClock.resetNewDay(7 * 60, true);
    this.needs.resetFull();
    const facade = SPOTS.find((s) => s.id === 'facade') ?? SPOTS[0];
    this.applySpot(facade);
    this.dayNight.resetShadowSchedule();
    this.flushSave();
    this.showToast('Yangi kun · 07:00');
  }

  private startSleepTransition(): void {
    if (this.sleepTransition) return;
    this.sleepTransition = { elapsed: 0, swapped: false };
    this.sleepFadeOpacity = 0;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    this.setExtinguisherSpraying(false);
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  private startToiletTransition(): void {
    if (this.toiletTransition || this.sleepTransition) return;
    this.toiletTransition = { elapsed: 0, flushed: false };
    this.toiletFadeOpacity = 0;
    this.toiletBlackoutActive = false;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.mouseDragging = false;
    this.setExtinguisherSpraying(false);
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  private flushSave(): void {
    if (this.disposed) return;
    if (!this.started && !this.restoredSaveOnBoot) return;
    const keep = this.mapMode === 'school' || (this.mapMode === 'kasbi' && this.inYard());
    saveGameState({
      clock: gameClock.serialize(),
      needs: this.needs.serialize(),
      economy: this.economy.serialize(),
      academics: this.academics.serialize(),
      jobs: this.jobs.serialize(),
      // Saved games start at the school, so a place on another map must not be kept.
      player: {
        x: keep ? Number(this.pos.x.toFixed(3)) : 0,
        y: keep ? Number(this.pos.y.toFixed(3)) : 0.08,
        z: keep ? Number(this.pos.z.toFixed(3)) : 41.5,
        yaw: Number(this.yaw.toFixed(4)),
        pitch: Number(this.pitch.toFixed(4)),
        fly: this.fly,
      },
    });
  }

  private onBeforeUnload = (): void => {
    this.flushSave();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.flushSave();
    }
  };

  public requestPointerLock(): void {
    if (!this.started) this.started = true;
    this.footsteps.unlock();
    try {
      const el = this.renderer.domElement;
      if (document.pointerLockElement !== el && el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Silently ignore if iframe blocks pointer lock
          });
        }
      }
    } catch {
      // Fallback to drag-to-look
    }
  }

  // --- Surface Detection, Collision & Elevation Physics ---

  private detectSurface(): SurfaceType {
    const x = this.pos.x;
    const z = this.pos.z;
    if (this.mapMode === 'kasbi' && this.town && !this.inYard()) return this.town.surfaceAt(x, z);
    const y = this.pos.y;

    // Inside main building or side blocks
    if (y >= 0.5) {
      // Sports complex: 12m west entry wing tile, main sports hall & workout bay wood/court
      if (x > 40 && x < 66 && z > -32 && z < 9) {
        if (x < 52 && z > -10.0) return 'tile';
        return 'wood';
      }
      // Left block (2X:1X north-south): 1F canteen tile, 2F west rooms wood, corridor/IT tile
      if (x > -66 && x < -40 && z > -35 && z < 9) {
        if (y > 3.6 && x < -49.0) return 'wood';
        return 'tile';
      }
      // Check if inside a classroom / lab / office vs corridor/restroom
      const f = clamp(Math.round((y - L1) / FH) + 1, 1, NF);
      for (let i = 0; i < this.rooms.length; i++) {
        const r = this.rooms[i];
        if (r.f === f && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) {
          if (r.kind === 'toiletBoys' || r.kind === 'toiletGirls' || r.kind === 'medical') return 'tile';
          return 'wood';
        }
      }
      return 'tile';
    }

    // Outdoors
    if (within(REAR_WC, x, z)) return 'tile'; // rear restroom building
    if (within(SMALL_PITCH, x, z, 1)) return 'grass'; // mini artificial turf pitch
    if (within(BIG_PITCH, x, z, 1)) return 'grass'; // large north-south natural grass stadium
    if (z > 49.5 && z < 61) return 'concrete'; // asphalt road & sidewalks
    if (z > 7.5 && z < 50 && x > -31 && x < 31) return 'concrete'; // courtyard pavers
    if (x > -14 && x < 22 && z > 7.5 && z < 18) return 'concrete'; // entrance porch / east ramp
    return 'grass';
  }

  private groundAt(x: number, z: number, curY: number): number {
    if (!this.schoolAlive) return 0.06;
    let best = this.mapMode === 'school' || depthInYard(x, z) > 0 ? 0 : 0.06;
    const elevY = this.elevator?.getFloorHeightAt(x, z);
    if (elevY !== null && elevY !== undefined && elevY <= curY + 0.72 && elevY > best) {
      best = elevY;
    }
    for (let i = 0; i < this.sur.length; i++) {
      const s = this.sur[i];
      if (s.length === 5) {
        const [x0, z0, x1, z1, h] = s;
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && h <= curY + 0.72 && h > best) {
          best = h;
        }
      } else if (s.length === 7) {
        const [x0, z0, x1, z1, h0, h1] = s;
        const minX = Math.min(x0, x1);
        const maxX = Math.max(x0, x1);
        const minZ = Math.min(z0, z1);
        const maxZ = Math.max(z0, z1);
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
          const dx = x1 - x0;
          const t = dx === 0 ? 0 : clamp((x - x0) / dx, 0, 1);
          const h = h0 + (h1 - h0) * t;
          if (h <= curY + 0.72 && h > best) {
            best = h;
          }
        }
      } else {
        const [x0, z0, x1, z1, h0, h1] = s;
        const minX = Math.min(x0, x1);
        const maxX = Math.max(x0, x1);
        const minZ = Math.min(z0, z1);
        const maxZ = Math.max(z0, z1);
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
          const dz = z1 - z0;
          const t = dz === 0 ? 0 : clamp((z - z0) / dz, 0, 1);
          const h = h0 + (h1 - h0) * t;
          if (h <= curY + 0.72 && h > best) {
            best = h;
          }
        }
      }
    }
    return best;
  }

  private withinMap(x: number, z: number): [number, number] {
    if (this.mapMode === 'kasbi' && this.town) return this.town.inside(x, z);
    const lim = this.mapMode === 'highway' ? 232 : 155;
    return [clamp(x, -lim, lim), clamp(z, -lim, lim)];
  }

  private collide(nx: number, nz: number, py: number): [number, number] {
    let [x, z] = this.withinMap(nx, nz);
    const r = this.PLAYER_R;
    const footY = py + 0.48;
    const headY = py + this.EYE_H;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.col.length; i++) {
        const c = this.col[i];
        if (headY <= c[4] || footY >= c[5]) continue;
        if (c[6]) [x, z] = intoBox(c, x, z);
        const cx = Math.max(c[0], Math.min(x, c[2]));
        const cz = Math.max(c[1], Math.min(z, c[3]));
        const dx = x - cx;
        const dz = z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq >= r * r) {
          if (c[6]) [x, z] = outOfBox(c, x, z);
          continue;
        }
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          const push = r - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        } else {
          const dxL = x + r - c[0];
          const dxR = c[2] - (x - r);
          const dzN = z + r - c[1];
          const dzS = c[3] - (z - r);
          const m = Math.min(dxL, dxR, dzN, dzS);
          if (m === dxL) x = c[0] - r;
          else if (m === dxR) x = c[2] + r;
          else if (m === dzN) z = c[1] - r;
          else z = c[3] + r;
        }
        if (c[6]) [x, z] = outOfBox(c, x, z);
      }
    }
    // Also resolve closed interactive door & open window collisions + elevator shaft/door safety collisions
    if (this.schoolAlive) {
      if (this.interactables) {
        [x, z] = this.interactables.resolveDoorCollisions(x, z, py, r, this.EYE_H);
      }
      if (this.interactiveWindows) {
        [x, z] = this.interactiveWindows.resolveCollisions(x, z, py, r, this.EYE_H);
      }
      if (this.elevator) {
        [x, z] = this.elevator.resolveCollisions(x, z, py, r, this.EYE_H);
      }
      if (this.restrooms) {
        [x, z] = this.restrooms.resolveCollisions(x, z, py, r, this.EYE_H);
      }
    }
    if (this.transport && py < 2.2) {
      [x, z] = this.transport.resolvePlayerCollision(x, z, r);
    }
    return [x, z];
  }

  /** Downloads the town behind the loading screen. Resolves to false when that fails. */
  private async loadTown(): Promise<boolean> {
    const gen = this.preloadGen;
    this.isPreloading = true;
    const say = (percent: number, detail: string) => this.emitLoading({ active: true, ready: false, percent, stage: 'Kasbi tumani yuklanmoqda...', detail });
    say(15, '');
    try {
      const { createKasbiTown } = await import('../world/kasbi/town');
      say(35, "Yo'llar va uylar");
      const town = await createKasbiTown(this.settings.quality);
      if (this.disposed) {
        town.dispose();
        return false;
      }
      say(75, 'Mahalla');
      await this.nextFrame();
      town.fill(town.start.x, town.start.z, 210);
      town.group.visible = false;
      this.scene.add(town.group);
      this.town = town;
      say(92, '');
      await this.nextFrame();
      if (!this.isSoftwareGl && !this.contextLost) {
        town.group.visible = true;
        const ready = this.renderer.compileAsync(town.group, this.camera, this.scene).catch(() => undefined);
        town.group.visible = false;
        await Promise.race([ready, new Promise((r) => window.setTimeout(r, 6000))]);
      }
      return !this.disposed;
    } catch (e) {
      console.warn('Kasbi town could not be loaded', e);
      this.townFailed = true;
      this.showToast("Xarita yuklanmadi. Internetni tekshiring");
      return false;
    } finally {
      if (gen === this.preloadGen) {
        this.isPreloading = false;
        this.emitLoading({ active: false, ready: true, percent: 100, stage: '', detail: '' });
      }
    }
  }

  private inYard(): boolean {
    return depthInYard(this.pos.x, this.pos.z) > -4;
  }

  /** Cuts the made-up streets off the school the first time it is shown in the real town. */
  private prepareYard(): void {
    if (this.yard) return;
    const outside = new Set<unknown>([this.highwayCity?.group, this.town?.group, this.transport?.group, this.showroom?.group, this.kasbiDistrict?.group, this.skyMesh, this.camera, this.npcs?.group, this.taskMarker, this.devZoneHandle?.group]);
    this.yardPieces = this.scene.children.filter((o) => !outside.has(o) && !(o instanceof THREE.Light) && o !== this.sunLight.target && o.name !== 'sky_dome' && o.name !== 'clouds');
    this.yard = buildYardSwitch(this.yardPieces, this.matLib.mats.grass);
    this.scene.add(this.yard.ground);
    this.yardPieces.push(this.yard.ground);
    this.yardCol = yardColliders(this.schoolCol);
  }

  /** Far from the school it is neither drawn nor alive. Returns whether something changed. */
  private updateSchoolReach(): boolean {
    const away = -depthInYard(this.pos.x, this.pos.z);
    const shown = away < this.fog.far * (this.schoolShown ? 0.96 : 0.9);
    const alive = away < (this.schoolAlive ? 75 : 60);
    if (shown !== this.schoolShown) this.showSchool(shown);
    if (alive === this.schoolAlive) return false;
    this.schoolAlive = alive;
    if (this.npcs) this.npcs.group.visible = alive && this.settings.showNpcs;
    this.interactionRegistry.setOnly(alive ? null : 'vehicle_');
    return true;
  }

  private showSchool(shown: boolean): void {
    this.schoolShown = shown;
    if (shown) {
      for (const { obj, vis } of this.schoolVisibilityBackups) obj.visible = vis;
      this.schoolVisibilityBackups = [];
      return;
    }
    this.schoolVisibilityBackups = this.yardPieces.map((obj) => ({ obj, vis: obj.visible }));
    for (const obj of this.yardPieces) obj.visible = false;
  }

  /** Walls of the streets around the player, and those of the school when it is near. */
  private joinWalls(): void {
    this.col = this.schoolAlive ? [...this.yardCol, ...this.townWalls] : this.townWalls;
    this.transport?.setColliders(this.col);
  }

  public setMapMode(choice: MapMode): void {
    if (!this.highwayCity) return;
    if (this.wantsTown(choice) && (choice === 'kasbi' || this.started)) {
      if (!this.isPreloading) void this.loadTown().then((ok) => (ok || choice === 'school') && !this.disposed && this.setMapMode(choice));
      return;
    }
    this.chosenMap = choice;
    // The school stands in the town, so both are the same world with another place to begin.
    const mode: MapMode = choice === 'school' && this.town ? 'kasbi' : choice;
    this.transport?.exitCurrentVehicle();
    const prevMode = this.mapMode;
    this.mapMode = mode;

    // The town is long and wide: a slightly later near plane keeps far walls from flickering.
    this.camera.near = mode === 'kasbi' ? 0.12 : 0.05;
    this.camera.updateProjectionMatrix();
    if (this.town) this.town.group.visible = mode === 'kasbi';
    this.highwayCity.group.visible = mode === 'highway';
    if (prevMode === 'kasbi' && mode !== 'kasbi') {
      this.sunLight.position.sub(this.sunLight.target.position);
      this.sunLight.target.position.set(0, 0, 0);
      this.sunLight.target.updateMatrixWorld();
      this.town?.sleep();
    }
    this.prepareYard();
    const real = mode === 'kasbi';
    if (!this.schoolShown) this.showSchool(true);
    this.yard?.set(real);
    if (this.kasbiDistrict) this.kasbiDistrict.group.visible = mode === 'school';
    this.schoolAlive = mode !== 'highway';
    if (mode === 'highway') this.showSchool(false);
    if (this.npcs) this.npcs.group.visible = this.schoolAlive && this.settings.showNpcs;
    if (this.taskMarker) this.taskMarker.visible = false;
    this.interactionRegistry.setOnly(this.schoolAlive ? null : 'vehicle_');
    this.pitch = 0;
    if (mode === 'kasbi' && this.town) {
      const atSchool = choice === 'school';
      let px = 0;
      let pz = 41.5;
      this.yaw = 0;
      if (!atSchool) {
        // On the pavement beside the car, looking at it.
        const { x, z, yaw } = this.town.start;
        px = x - Math.cos(yaw) * 2.4 - Math.sin(yaw) * 1.9;
        pz = z + Math.sin(yaw) * 2.4 - Math.cos(yaw) * 1.9;
        this.yaw = Math.atan2(px - x, pz - z) - 0.12;
      }
      this.pitch = atSchool ? 0.18 : 0;
      this.pos.set(px, 0.08, pz);
      this.town.fill(px, pz, 210);
      this.town.sleep();
      this.townWalls = this.town.update(0, px, pz) ?? this.townWalls;
      this.updateSchoolReach();
      this.joinWalls();
      // By the school the car waits at the kerb left of the gate.
      this.transport?.setMapMode('kasbi', this.town, atSchool ? { x: -13, z: 54.9, yaw: -Math.PI / 2 } : undefined);
      this.showToast(atSchool ? 'Ixtisoslashtirilgan maktab' : "Kasbi tumani, Mug'lon");
    } else if (mode === 'highway') {
      this.roomDimAmount = 0;
      this.roomLocalLight.intensity = 0;
      this.footsteps.updateAmbient(0.016, 1.0, false, 0);
      // CRITICAL: swap BOTH player AND transport vehicle colliders to highwayCity.colliders!
      this.col = this.highwayCity.colliders;
      this.transport?.setColliders(this.highwayCity.colliders);
      this.transport?.setMapMode('highway');
      this.pos.set(-4.0, 0.08, 12.8);
      this.yaw = -Math.PI * 0.14;
      this.showToast('Magistral shahar — mashina tanlangan');
    } else {
      this.col = this.schoolCol;
      this.transport?.setColliders(this.schoolCol);
      this.transport?.setMapMode('school');
      this.pos.set(0, 0.08, 41.5);
      this.yaw = 0;
      this.pitch = 0.18;
      this.showToast('Kasbi maktabi xaritasi');
    }
    this.smoothEyeY = 0.08;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.fly = false;
    this.keys.clear();
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.mouseDragging = false;
      this.setExtinguisherSpraying(false);
      this.footsteps.setHandDryer(false);
      if (document.pointerLockElement === this.renderer?.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  public setExtinguisherSpraying(active: boolean): void {
    const next =
      active &&
      this.started &&
      !this.paused &&
      !this.fly &&
      !this.drinkFocus &&
      !this.pcFocus &&
      this.heldItem === 'extinguisher';
    if (this.extinguisherSpraying === next) return;
    this.extinguisherSpraying = next;
    this.heldItems?.setSpraying(next);
    this.footsteps.setExtinguisherSpray(next);
    this.emitHud();
  }

  private computePcCameraTarget(pc: PcStationSpec): THREE.Vector3 {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.settings.fov * 0.5));
    const aspect = Math.max(0.5, this.camera.aspect);
    const dVert = pc.screenH / (0.76 * 2 * tanHalf);
    const dHoriz = pc.screenW / (0.86 * 2 * tanHalf * aspect);
    const dist = Math.max(0.28, dVert, dHoriz);
    return new THREE.Vector3(pc.screenX + pc.nx * dist, pc.screenY, pc.screenZ + pc.nz * dist);
  }

  private emitActivePcSession(): void {
    if (!this.pcFocus || this.pcFocus.phase !== 'active') return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.updateMatrixWorld();
    const rect = this.interactables.projectMonitorRect(this.pcFocus.pc, this.camera, width, height);
    dailyTasks.complete('open_pc');
    this.callbacks.onPcSessionChange({
      id: this.pcFocus.pc.id,
      label: this.pcFocus.pc.label,
      booted: true,
      rect,
    });
  }

  public exitPc(shutdown = false): void {
    if (!this.pcFocus || this.pcFocus.phase === 'exiting') return;
    const pcId = this.pcFocus.pc.id;
    this.callbacks.onPcSessionChange(null);
    if (shutdown) {
      this.interactables.powerOffPc(pcId);
      this.footsteps.playPcShutdown();
    } else {
      this.interactables.setPcLightActive(false);
    }
    this.pcFocus.phase = 'exiting';
    this.pcFocus.elapsed = 0;
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 2.0;
    this.emitHud();
  }

  private showSubtitle(line: DialogueLine): void {
    this.subtitle = { speaker: line.speaker, text: line.text };
    this.subtitleTimer = line.duration ?? 3.4;
    this.emitHud();
  }

  private resolveTaskTargetPos(out: THREE.Vector3): boolean {
    const activeJob = this.jobs.getActiveJobState(this.academics.getGpa());
    if (activeJob) {
      out.set(activeJob.target.x, activeJob.target.y, activeJob.target.z);
      return true;
    }
    const step = this.npcTasks.getCurrentStep();
    if (!step) return false;
    if (step.anchor === 'guard' || step.anchor === 'teacher1' || step.anchor === 'teacher2') {
      const p = this.npcs?.getAnchor(step.anchor);
      if (p) {
        out.set(p.x, p.y, p.z);
        return true;
      }
      if (step.anchor === 'guard') {
        out.set(3.4, 0.06, 47.4);
        return true;
      }
      if (step.anchor === 'teacher1') {
        out.set(-14.2, floorY(1), -5.0);
        return true;
      }
      out.set(-14.2, floorY(2), -5.0);
      return true;
    }
    if (step.anchor === 'teachersRoom') {
      out.set(-1.4, floorY(3), -2.4);
      return true;
    }
    out.set(-3.8, floorY(1), 4.4);
    return true;
  }

  private handleTaskInteract(): void {
    const activeJob = this.jobs.getActiveJobState(this.academics.getGpa());
    if (activeJob) {
      const jobRes = this.jobs.advanceStep(this.academics.getGpa());
      if (!jobRes) return;
      if (jobRes.finished) {
        this.economy.earn(jobRes.reward, jobRes.title, gameClock.dayIndex(), gameClock.getFormattedTime());
        this.economy.recordJobCompleted();
        this.academics.adjustReputation(4);
        this.needs.adjustMood(6);
        this.flushSave();
        this.showToast(
          jobRes.leveledUp
            ? `${jobRes.title}: +${formatSom(jobRes.reward)} so‘m · Yangi daraja!`
            : `${jobRes.title}: +${formatSom(jobRes.reward)} so‘m`,
        );
      } else {
        const nextJob = this.jobs.getActiveJobState(this.academics.getGpa());
        this.showToast(nextJob ? nextJob.stepText : 'Keyingi qadamga boring');
      }
      return;
    }

    const res = this.npcTasks.advanceCurrentStep();
    if (!res) return;
    if (res.pickupJournal) {
      this.heldItem = 'journal';
      this.heldItems?.setHeldItem('journal');
      this.showSubtitle(DIALOGUE.journalPickup());
      this.showToast('Sinf jurnali olindi');
      return;
    }
    if (res.dropJournal && this.heldItem === 'journal') {
      this.heldItem = null;
      this.heldItems?.setHeldItem(null);
    }
    if (res.moodReward > 0) {
      this.needs.adjustMood(res.moodReward);
      this.academics.adjustReputation(2);
    }
    if (res.taskId === 'gate_pass') {
      this.showSubtitle(DIALOGUE.guardPassOk());
      this.showToast(`Kirish tasdiqlandi · Kayfiyat +${res.moodReward}`);
    } else if (res.taskId === 'deliver_journal') {
      this.showSubtitle(DIALOGUE.journalDelivered());
      this.economy.earn(4000, 'Jurnal topshirildi (bonus)', gameClock.dayIndex(), gameClock.getFormattedTime());
      this.flushSave();
      this.showToast('Jurnal topshirildi · +4 000 so‘m');
    } else if (res.taskId === 'room_message') {
      if (!res.finished) {
        this.showSubtitle(DIALOGUE.messagePickup());
        this.showToast('Xabar olindi · Qabulxonaga boring');
      } else {
        this.showSubtitle(DIALOGUE.messageDelivered());
        this.economy.earn(3000, 'Xabar yetkazildi (bonus)', gameClock.dayIndex(), gameClock.getFormattedTime());
        this.flushSave();
        this.showToast('Xabar yetkazildi · +3 000 so‘m');
      }
    }
  }

  public toggleBasketballPickup(): void {
    if (!this.started || this.paused || this.fly || !this.basketball || this.drinkFocus || this.pcFocus) return;
    if (!this.basketball.isHolding() && this.heldItem === 'extinguisher') {
      this.showToast("Avval o't o'chirgichni shkafga qo'ying");
      return;
    }
    this.footsteps.unlock();
    if (this.basketball.togglePickup(this.pos.x, this.pos.y, this.pos.z)) {
      this.emitHud();
    }
  }

  public startBasketballCharge(): void {
    if (!this.started || this.paused || this.fly || !this.basketball || this.drinkFocus || this.pcFocus) return;
    this.footsteps.unlock();
    if (this.basketball.startCharge()) {
      this.emitHud();
    }
  }

  public releaseBasketballShot(): void {
    if (!this.basketball) return;
    if (this.basketball.releaseShot(this.pos.x, this.pos.z, this.camera)) {
      this.emitHud();
    }
  }

  public dribbleBasketball(): void {
    if (!this.started || this.paused || this.fly || !this.basketball || this.drinkFocus || this.pcFocus) return;
    this.footsteps.unlock();
    this.basketball.dribble();
  }

  private registerAllInteractables(gb: GeometryBuilder): void {
    this.archZones = buildAllRoomZones(gb.rooms);
    this.interactionRegistry.setSpatialData(this.archZones, gb.col);

    this.interactiveWindows?.registerInteractions(this.interactionRegistry, this.archZones, (_w, opening) => {
      this.footsteps.playWindowLatch(opening);
    });

    this.archDetails?.registerLightSwitches(this.interactionRegistry, this.archZones, (_zoneId, lit) => {
      this.footsteps.playSwitchClick(lit);
    });

    this.corridorFurn?.registerTrashBins(this.interactionRegistry, this.archZones, (thrownCup, binTargetPos) => {
      this.footsteps.playBinLid(true, thrownCup);
      if (thrownCup) {
        this.heldItem = null;
        this.heldItems?.setHeldItem(null);
        this.heldItems?.triggerCupToss(binTargetPos);
        this.showToast("Stakan qutiga tashlandi");
      }
    });

    this.corridorFurn?.registerLockers(this.interactionRegistry, this.archZones, (open) => {
      this.footsteps.playLockerDoor(open);
    });

    this.corridorFurn?.registerFireCabinets(this.interactionRegistry, this.archZones, {
      onCabinetDoor: (open) => {
        this.footsteps.playCabinetDoor(open);
      },
      onPickupExtinguisher: () => {
        this.heldItem = 'extinguisher';
        this.heldItems?.setHeldItem('extinguisher');
        this.footsteps.playCabinetDoor(true);
        this.showToast("O't o'chirgich olindi");
      },
      onReturnExtinguisher: () => {
        this.setExtinguisherSpraying(false);
        this.heldItem = null;
        this.heldItems?.setHeldItem(null);
        this.footsteps.playCabinetDoor(false);
        this.showToast("O't o'chirgich joyiga qo'yildi");
      },
    });

    this.restrooms?.registerFaucets(this.interactionRegistry, this.archZones, {
      getBladder: () => this.needs.getSnapshot().bladder,
      onFaucetToggle: (running) => {
        this.footsteps.playFaucetWater(running);
        if (running) {
          const doneWash = dailyTasks.complete('wash_hands');
          if (this.needsHandwash) {
            this.needsHandwash = false;
            this.needs.onWashHands();
            this.flushSave();
            this.showToast(doneWash ? "Qo'l yuvildi (+5) · Vazifa bajarildi!" : "Qo'l yuvildi (+5)");
          } else if (doneWash) {
            this.showToast("Qo'l yuvildi · Vazifa bajarildi!");
          }
        }
      },
      onBinUse: (thrownCup, binTargetPos) => {
        this.footsteps.playBinLid(true, thrownCup);
        if (thrownCup) {
          this.heldItem = null;
          this.heldItems?.setHeldItem(null);
          this.heldItems?.triggerCupToss(binTargetPos);
          this.showToast('Stakan qutiga tashlandi');
        }
      },
      onStallDoor: (opening, latched, blockedToast) => {
        if (blockedToast) {
          this.footsteps.playDoorLocked();
          this.showToast(blockedToast);
        } else {
          this.footsteps.playDoor(opening);
          if (latched) {
            this.footsteps.playStallLatch(!opening);
          }
        }
        this.emitHud();
      },
      onUseToilet: () => {
        this.startToiletTransition();
      },
      onSoapUse: () => {
        this.footsteps.playSoapPump();
        this.showToast('Sovun surtildi');
      },
      onDryerChange: (running) => {
        this.footsteps.setHandDryer(running);
        if (running) {
          this.showToast("Qo'l quritgich yoqildi");
        }
      },
    });

    this.interactables.registerIntoRegistry(this.interactionRegistry, this.archZones, this.basketball, {
      onDoor: (opening, blockedToast) => {
        if (blockedToast) {
          this.footsteps.playDoorLocked();
          this.showToast(blockedToast);
        } else {
          this.footsteps.playDoor(opening);
        }
        this.emitHud();
      },
      onCooler: (c, _mode, sx, sz) => {
        this.keys.clear();
        this.velX = 0;
        this.velZ = 0;
        const pourPos = new THREE.Vector3(sx + 0.04, c.y + 1.18, sz + c.faceDirZ * 0.56);
        const dx = sx - pourPos.x;
        const dy = c.y + 0.72 - pourPos.y;
        const dz = sz - pourPos.z;
        const horiz = Math.hypot(dx, dz);
        this.drinkFocus = {
          cooler: c,
          savedCamPos: this.camera.position.clone(),
          savedYaw: this.yaw,
          savedPitch: this.pitch,
          pourCamPos: pourPos,
          pourYaw: Math.atan2(-dx, -dz),
          pourPitch: Math.atan2(dy, horiz),
        };
        this.footsteps.playWaterDrinkSequence();
        this.emitHud();
      },
      onPc: (pc, alreadyOn) => {
        this.keys.clear();
        this.velX = 0;
        this.velZ = 0;
        this.mouseDragging = false;
        if (document.pointerLockElement === this.renderer?.domElement) {
          document.exitPointerLock?.();
        }
        const targetPos = this.computePcCameraTarget(pc);
        const targetYaw = Math.atan2(pc.nx, pc.nz);
        this.pcFocus = {
          pc,
          phase: 'entering',
          elapsed: 0,
          alreadyOn,
          savedCamPos: this.camera.position.clone(),
          savedYaw: this.yaw,
          savedPitch: this.pitch,
          targetPos,
          targetYaw,
          targetPitch: 0,
        };
        this.paused = true;
        this.footsteps.playPcPowerOn();
        this.emitHud();
      },
      onSmartBoard: (isOn) => {
        if (isOn) this.footsteps.playPcPowerOn();
        else this.footsteps.playPcShutdown();
        this.emitHud();
      },
      onStageScreen: (isOn) => {
        if (isOn) this.footsteps.playPcPowerOn();
        else this.footsteps.playPcShutdown();
        this.emitHud();
      },
      onStageLights: (isOn) => {
        if (isOn) this.footsteps.playPcPowerOn();
        else this.footsteps.playPcShutdown();
        this.emitHud();
      },
      onBasketball: () => {
        this.toggleBasketballPickup();
      },
    });

    this.taskInteractable = {
      id: 'npc-task-target',
      kind: 'npcTask',
      position: this.taskTargetPos,
      radius: 2.9,
      minDot: 0.25,
      icon: 'id-card',
      action: 'Vazifani bajarish',
      label: 'Vazifa',
      getPosition: () => {
        this.resolveTaskTargetPos(this.taskTargetPos);
        this.taskTargetPos.y += 1.25;
        return this.taskTargetPos;
      },
      canUse: (ctx) => {
        if (ctx.isFly || ctx.isBusy || ctx.inElevator) return false;
        if (this.jobs.getActiveJobDef()) return true;
        if (!this.settings.showNpcs || gameClock.phase() === 'tun') return false;
        return this.npcTasks.getCurrentStep() !== null;
      },
      use: () => this.handleTaskInteract(),
    };
    this.interactionRegistry.register(this.taskInteractable, ['global']);
  }

  private buildInteractContext(): InteractableContext {
    this.camera.getWorldDirection(this.lookVec);
    this.interactCtx.playerPos.set(this.pos.x, this.smoothEyeY + this.EYE_H, this.pos.z);
    this.interactCtx.playerFloorY = this.pos.y;
    this.interactCtx.lookDir.copy(this.lookVec);
    this.interactCtx.isFly = this.fly;
    this.interactCtx.isBusy = Boolean(
      this.drinkFocus || this.pcFocus || this.toiletTransition || this.transport?.isRiding(),
    );
    this.interactCtx.inElevator = this.isInsideElevator();
    this.interactCtx.heldItem = this.heldItem;
    this.interactCtx.basketballHolding = Boolean(this.basketball?.isHolding());
    const z = resolveArchitecturalZone(this.archZones, this.pos.x, this.pos.y + 0.8, this.pos.z);
    this.interactCtx.currentZoneId = z ? z.id : 'global';
    return this.interactCtx;
  }

  public triggerInteraction(): void {
    if (!this.started || this.paused || this.fly || !this.interactables || this.drinkFocus || this.pcFocus || this.toiletTransition) return;
    this.footsteps.unlock();
    const hit = this.interactionRegistry.trigger(this.buildInteractContext());
    if (!hit) {
      if (this.basketball && this.basketball.isHolding() && this.basketball.togglePickup(this.pos.x, this.pos.y, this.pos.z)) {
        this.emitHud();
      }
      return;
    }
    this.emitHud();
  }

  // --- Event Handlers ---

  private onResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyRendererResolution();
    if (this.pcFocus && this.pcFocus.phase === 'active') {
      this.pcFocus.targetPos = this.computePcCameraTarget(this.pcFocus.pc);
      this.camera.position.copy(this.pcFocus.targetPos);
      this.camera.rotation.y = this.pcFocus.targetYaw;
      this.camera.rotation.x = 0;
      this.emitActivePcSession();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'F3' && !e.repeat) {
      e.preventDefault();
      this.togglePerfOverlay();
      return;
    }
    if (e.code === 'KeyT' && !e.repeat && this.perfOverlay) {
      e.preventDefault();
      this.toggleDebugTimeSpeed();
      return;
    }
    if (this.daySummaryOpen && e.code === 'Escape') {
      e.preventDefault();
      this.closeDaySummary();
      return;
    }
    if (this.quizSubject && e.code === 'Escape') {
      e.preventDefault();
      this.closeLessonQuiz();
      return;
    }
    if (this.phoneOpen && e.code === 'Escape') {
      e.preventDefault();
      this.closePhone();
      return;
    }
    if (e.code === 'Tab' && !e.altKey && !this.pcFocus && this.started && !this.bookReaderOpen) {
      e.preventDefault();
      this.togglePhone();
      return;
    }
    if (this.buffetOpen && e.code === 'Escape') {
      e.preventDefault();
      this.closeBuffetMenu();
      return;
    }
    if (this.libraryShelfOpen && e.code === 'Escape') {
      e.preventDefault();
      this.closeLibraryShelf();
      return;
    }
    if (this.bookReaderOpen && e.code === 'Escape') {
      e.preventDefault();
      this.closeBookReader();
      return;
    }
    if (
      this.transport?.isRiding() &&
      !this.phoneOpen &&
      !this.quizSubject &&
      !this.daySummaryOpen &&
      (e.code === 'KeyE' || e.code === 'Escape') &&
      !e.repeat
    ) {
      e.preventDefault();
      this.transport.exitCurrentVehicle();
      return;
    }
    if (this.seatedReading && !this.bookReaderOpen && (e.code === 'KeyE' || e.code === 'Escape') && !e.repeat) {
      e.preventDefault();
      this.standUpFromReading();
      return;
    }
    if (this.pcFocus && e.code === 'Tab' && !e.altKey) {
      e.preventDefault();
      this.exitPc(false);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      this.paused ||
      this.drinkFocus ||
      this.pcFocus ||
      this.buffetOpen ||
      this.phoneOpen ||
      this.quizSubject ||
      this.daySummaryOpen ||
      this.libraryShelfOpen ||
      this.bookReaderOpen ||
      this.seatedReading ||
      this.sleepTransition ||
      this.toiletTransition
    ) {
      return;
    }

    this.footsteps.unlock();
    this.keys.add(e.code);

    if (e.code === 'Space') {
      if (!this.fly && this.started) {
        e.preventDefault();
        if (!this.transport?.isRiding()) this.triggerJump();
      }
    } else if (e.code === 'KeyE' && !e.repeat && !this.fly) {
      this.triggerInteraction();
    } else if (e.code === 'KeyQ' && this.transport?.isRiding()) {
      if (!e.repeat) this.ringBell();
    } else if (e.code === 'KeyQ' && !e.repeat && !this.fly && this.basketball?.isHolding()) {
      this.dribbleBasketball();
    } else if (e.code === 'KeyF' && !e.repeat) {
      this.toggleFly();
    } else if (e.code === 'KeyR' && !e.repeat) {
      this.toggleRun();
    } else if (e.code === 'KeyB' && !e.repeat) {
      this.toggleDevMode();
    } else if (!e.repeat && this.isInsideElevator()) {
      if (e.code === 'Digit1') this.goToElevatorFloor(1);
      else if (e.code === 'Digit2') this.goToElevatorFloor(2);
      else if (e.code === 'Digit3') this.goToElevatorFloor(3);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onCanvasClick = (): void => {
    if (!this.started) return;
    // Clicking the live 3D room outside the PC monitor cleanly stands you back up!
    if (this.pcFocus && this.pcFocus.phase === 'active') {
      this.exitPc(false);
      return;
    }
    if (this.paused || this.drinkFocus || this.pcFocus || this.libraryShelfOpen || this.bookReaderOpen || this.toiletTransition) return;
    const isTouchOnly = window.matchMedia?.('(pointer: coarse)').matches;
    if (!isTouchOnly && !this.pointerLocked) {
      this.requestPointerLock();
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.started || this.paused || this.drinkFocus || this.pcFocus || this.libraryShelfOpen || this.bookReaderOpen || this.toiletTransition || e.button !== 0) return;
    this.footsteps.unlock();
    if (this.pointerLocked && this.basketball?.isHolding()) {
      this.basketball.startCharge();
      this.emitHud();
      return;
    }
    if (this.pointerLocked && this.heldItem === 'extinguisher') {
      this.setExtinguisherSpraying(true);
      return;
    }
    if (!this.pointerLocked) {
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  /** Looking around from the bicycle: the head turns with the bicycle and eases back to the road when left alone. */
  private turnRiderHead(dt: number, ahead: number): void {
    const h = this.riderHead;
    const moved = this.targetYaw - h.seenYaw;
    h.still = Math.abs(moved) > 1e-5 || Math.abs(this.targetPitch - h.seenPitch) > 1e-5 ? 0 : h.still + dt;
    h.turn = clamp(h.turn + moved, -2.1, 2.1);
    const speed = this.transport?.getActiveVehicle()?.speedKmh ?? 0;
    if (h.still > 1.2 && speed > 4) {
      const back = 1 - Math.exp(-2.2 * dt);
      h.turn -= h.turn * back;
      this.targetPitch += (RIDER_PITCH - this.targetPitch) * back;
    }
    this.targetPitch = clamp(this.targetPitch, -1.25, 1);
    this.pitch += (this.targetPitch - this.pitch) * (1 - Math.exp(-20 * dt));
    this.yaw = ahead + h.turn;
    h.seenYaw = this.targetYaw = this.yaw;
    h.seenPitch = this.targetPitch;
  }

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.started || this.paused) return;
    const ySign = this.settings.invertY ? -1 : 1;
    const sens = this.settings.sensitivity;

    if (this.pointerLocked) {
      // Avoid sudden camera jump on initial pointer lock frame
      if (this.ignoreNextLockDelta) {
        this.ignoreNextLockDelta = false;
        return;
      }
      if (Math.abs(e.movementX) > 260 || Math.abs(e.movementY) > 260) return;
      this.targetYaw -= e.movementX * 0.0021 * sens;
      this.targetPitch = clamp(this.targetPitch - e.movementY * 0.0021 * sens * ySign, -1.42, 1.42);
    } else if (this.mouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.targetYaw -= dx * 0.004 * sens;
      this.targetPitch = clamp(this.targetPitch - dy * 0.004 * sens * ySign, -1.42, 1.42);
    }
  };

  private onMouseUp = (): void => {
    this.mouseDragging = false;
    if (this.extinguisherSpraying) {
      this.setExtinguisherSpraying(false);
    }
    if (this.pointerLocked && this.basketball?.isHolding()) {
      if (this.basketball.releaseShot(this.pos.x, this.pos.z, this.camera)) {
        this.emitHud();
      }
    }
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked && !this.pointerLocked) {
      this.ignoreNextLockDelta = true;
      this.mouseDragging = false;
    }
    if (!locked && this.extinguisherSpraying) {
      this.setExtinguisherSpraying(false);
    }
    this.pointerLocked = locked;
    this.callbacks.onPointerLockChange(this.pointerLocked);
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (!this.started) return;
    this.footsteps.unlock();
    e.preventDefault();
    const halfW = window.innerWidth * 0.48;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX < halfW && this.joyTouchId === null) {
        this.joyTouchId = t.identifier;
        this.joy = { active: true, ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 };
        this.callbacks.onJoystickUpdate({ ...this.joy });
      } else if (this.lookTouchId === null) {
        this.lookTouchId = t.identifier;
        this.lastLookTouchX = t.clientX;
        this.lastLookTouchY = t.clientY;
      }
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (!this.started) return;
    e.preventDefault();
    const maxR = 46;
    const ySign = this.settings.invertY ? -1 : 1;
    const sens = this.settings.sensitivity;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.joyTouchId) {
        let dx = t.clientX - this.joy.ox;
        let dy = t.clientY - this.joy.oy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        this.joy.dx = dx;
        this.joy.dy = dy;
        this.callbacks.onJoystickUpdate({ ...this.joy });
      } else if (t.identifier === this.lookTouchId) {
        const dx = t.clientX - this.lastLookTouchX;
        const dy = t.clientY - this.lastLookTouchY;
        this.lastLookTouchX = t.clientX;
        this.lastLookTouchY = t.clientY;
        this.targetYaw -= dx * 0.0044 * sens;
        this.targetPitch = clamp(this.targetPitch - dy * 0.0044 * sens * ySign, -1.42, 1.42);
      }
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.joyTouchId) {
        this.joyTouchId = null;
        this.joy = { active: false, ox: 0, oy: 0, dx: 0, dy: 0 };
        this.callbacks.onJoystickUpdate({ ...this.joy });
      } else if (t.identifier === this.lookTouchId) {
        this.lookTouchId = null;
      }
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.lastTime = performance.now();
    this.renderer.shadowMap.needsUpdate = true;
    this.rebuildPostFx();
  };

  // --- Frame Update & Realistic Walking Physics ---

  private updatePlayer(dt: number): void {
    if (!this.started) {
      this.introAngle += dt * 0.14;
      // Portrait phones need the camera further back so the whole school front fits on screen.
      const portrait = this.camera.aspect < 0.9;
      const swayX = Math.sin(this.introAngle) * (portrait ? 4.5 : 7.5);
      const swayZ = (portrait ? 44 : 25.5) + Math.cos(this.introAngle * 0.7) * 2.2;
      this.camera.position.set(swayX, portrait ? 4.6 : 3.8, swayZ);
      this.camera.lookAt(0, 5.2, 7.5);
      this.skyMesh.position.set(swayX, 0, swayZ);
      return;
    }

    if (this.pcFocus) {
      this.updatePcCamera(dt);
      return;
    }

    if (this.drinkFocus) {
      this.updateDrinkCamera();
      return;
    }

    if (this.seatedReading) {
      const sr = this.seatedReading;
      const alpha = 1 - Math.exp(-8 * dt);
      const seatEyeY = sr.seatPos.y + sr.eyeOffset;
      this.camera.position.x += (sr.seatPos.x - this.camera.position.x) * alpha;
      this.camera.position.y += (seatEyeY - this.camera.position.y) * alpha;
      this.camera.position.z += (sr.seatPos.z - this.camera.position.z) * alpha;
      if (!this.bookReaderOpen) {
        this.yaw = this.lerpAngle(this.yaw, this.targetYaw, alpha);
        this.pitch += (this.targetPitch - this.pitch) * alpha;
      } else {
        this.yaw = this.lerpAngle(this.yaw, sr.lookYaw, alpha);
        this.pitch += (-0.28 - this.pitch) * alpha;
      }
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.skyMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
      return;
    }

    if (
      this.paused ||
      this.isPreloading ||
      this.buffetOpen ||
      this.libraryShelfOpen ||
      this.bookReaderOpen ||
      this.sleepTransition ||
      this.toiletTransition
    ) {
      return;
    }

    // Small, responsive turning inertia
    const turnAlpha = 1 - Math.exp(-28 * dt);
    this.yaw += (this.targetYaw - this.yaw) * turnAlpha;
    this.pitch += (this.targetPitch - this.pitch) * turnAlpha;

    let fwd = 0;
    let right = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    if (this.joy.active) {
      fwd += -this.joy.dy / 46;
      right += this.joy.dx / 46;
    }

    const inputLen = Math.hypot(fwd, right);
    if (inputLen > 1) {
      fwd /= inputLen;
      right /= inputLen;
    }

    const sprinting = this.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // Advance animated 3D elevator doors & cabin movement (auto-opens on approach, carries player smoothly)
    const liftY = this.elevator
      ? this.elevator.update(dt, this.pos.x, this.pos.y, this.pos.z, this.fly, false)
      : null;

    if (this.fly) {
      const spd = sprinting ? 26 : 12.5;
      const cosP = Math.cos(this.pitch);
      const sinP = Math.sin(this.pitch);
      const targetVx = (-sinY * cosP * fwd + cosY * right) * spd;
      const targetVz = (-cosY * cosP * fwd - sinY * right) * spd;
      const blend = 1 - Math.exp(-10 * dt);
      this.velX += (targetVx - this.velX) * blend;
      this.velZ += (targetVz - this.velZ) * blend;
      let vy = sinP * fwd * spd;
      if (this.keys.has('Space') || this.keys.has('KeyE')) vy += spd * 0.72;
      if (this.keys.has('ControlLeft') || this.keys.has('KeyC') || this.keys.has('KeyQ')) vy -= spd * 0.72;
      [this.pos.x, this.pos.z] = this.withinMap(this.pos.x + this.velX * dt, this.pos.z + this.velZ * dt);
      this.pos.y = clamp(this.pos.y + vy * dt, 0.2, 88);
      this.smoothEyeY = this.pos.y;
      this.bobBlend *= Math.exp(-12 * dt);
    } else if (liftY !== null) {
      // Smooth real elevator cabin travel between floors (player can still freely look around)
      this.velX = 0;
      this.velZ = 0;
      this.velY = 0;
      this.pos.y = liftY;
      this.smoothEyeY = liftY;
      this.onGround = true;
      this.bobBlend *= Math.exp(-12 * dt);
    } else {
      // Smooth ground acceleration & deceleration (walking feel + gentle low-energy sprint reduction + sneakers perk)
      const sneakerMult = this.economy.hasItem('sneakers') ? 1.15 : 1.0;
      const maxSpd = (sprinting ? 9.8 * this.needs.getSprintSpeedScale() : 4.8) * sneakerMult;
      const wishX = (-sinY * fwd + cosY * right) * maxSpd;
      const wishZ = (-cosY * fwd - sinY * right) * maxSpd;
      const hasInput = inputLen > 0.04;
      const rate = this.onGround ? (hasInput ? 16 : 14) : 4.5;
      const blend = 1 - Math.exp(-rate * dt);
      this.velX += (wishX - this.velX) * blend;
      this.velZ += (wishZ - this.velZ) * blend;
      if (!hasInput && Math.hypot(this.velX, this.velZ) < 0.04) {
        this.velX = 0;
        this.velZ = 0;
      }

      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      const [nx, nz] = this.collide(prevX + this.velX * dt, prevZ + this.velZ * dt, this.pos.y);
      this.pos.x = nx;
      this.pos.z = nz;

      // Keep actual wall-sliding velocity aligned with resolved displacement
      const actualSpeed = Math.hypot(nx - prevX, nz - prevZ) / dt;

      const g = this.groundAt(this.pos.x, this.pos.z, this.pos.y);
      this.wasOnGround = this.onGround;
      const prevVelY = this.velY;
      this.velY -= 21 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= g) {
        this.pos.y = g;
        this.velY = 0;
        this.onGround = true;
        // Landing camera dip & soft thud after a jump
        if (!this.wasOnGround && prevVelY < -2.4) {
          this.landingDipVel = Math.max(-1.6, prevVelY * 0.14);
          this.footsteps.playStep(this.detectSurface(), sprinting, true);
        }
      } else {
        this.onGround = false;
      }

      // Smooth stair/ramp vertical interpolation (zero snapping!)
      const eyeFollow = 1 - Math.exp(-18 * dt);
      this.smoothEyeY += (this.pos.y - this.smoothEyeY) * eyeFollow;

      // Spring-damped landing dip recovery
      this.landingDipVel += (-this.landingDip * 85 - this.landingDipVel * 14) * dt;
      this.landingDip = clamp(this.landingDip + this.landingDipVel * dt, -0.14, 0.04);

      // Subtle head bob & stride-synced footsteps
      const moving = this.onGround && actualSpeed > 0.45;
      const targetBobBlend = moving ? clamp(actualSpeed / maxSpd, 0, 1) : 0;
      this.bobBlend += (targetBobBlend - this.bobBlend) * (1 - Math.exp(-10 * dt));

      if (moving) {
        const strideFreq = sprinting ? 11.2 : 8.2;
        this.bobPhase += dt * strideFreq;
        const halfCycle = Math.floor((this.bobPhase + Math.PI * 0.5) / Math.PI);
        if (halfCycle !== this.lastStepHalfCycle) {
          this.lastStepHalfCycle = halfCycle;
          this.footsteps.playStep(this.detectSurface(), sprinting, false);
        }
      }
    }

    // Smooth FOV change when sprinting
    const hSpeed = Math.hypot(this.velX, this.velZ);
    const baseFov = this.settings.fov;
    const sprintFov = Math.min(96, baseFov + 7);
    const targetFov = sprinting && hSpeed > 2.2 ? sprintFov : baseFov;
    if (Math.abs(targetFov - this.currentFov) > 0.02) {
      this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-8 * dt));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Apply gentle vertical head bob + subtle lateral camera sway if enabled
    let bobY = 0;
    let bobSide = 0;
    if (this.settings.headBob && !this.fly && this.bobBlend > 0.01) {
      const ampY = sprinting ? 0.048 : 0.028;
      const ampX = sprinting ? 0.022 : 0.013;
      bobY = Math.sin(this.bobPhase * 2) * ampY * this.bobBlend;
      bobSide = Math.cos(this.bobPhase) * ampX * this.bobBlend;
    }

    const elevCamOffset = this.elevator ? this.elevator.getCameraOffsetY() : 0;
    const camX = this.pos.x + cosY * bobSide;
    const camZ = this.pos.z - sinY * bobSide;
    const camY = this.smoothEyeY + this.EYE_H + bobY + this.landingDip + elevCamOffset;

    this.camera.position.set(camX, camY, camZ);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.skyMesh.position.set(this.pos.x, 0, this.pos.z);
  }

  private lerpAngle(a: number, b: number, t: number): number {
    const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + diff * t;
  }

  private smooth01(t: number): number {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  private updateDrinkCamera(): void {
    const df = this.drinkFocus;
    if (!df) return;
    const st = this.interactables.getDrinkState();
    if (!st) {
      // Sequence finished — empty disposable cup stays in hand until tossed into any trash bin
      if (this.heldItem === null) {
        this.heldItem = 'cup';
        this.heldItems?.setHeldItem('cup');
      }
      this.needs.onDrinkWater();
      this.camera.position.copy(df.savedCamPos);
      this.yaw = df.savedYaw;
      this.targetYaw = df.savedYaw;
      this.pitch = df.savedPitch;
      this.targetPitch = df.savedPitch;
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.drinkFocus = null;
      this.emitHud();
      return;
    }

    const t = st.elapsed;
    if (t < 0.42) {
      const k = this.smooth01(t / 0.42);
      this.camera.position.lerpVectors(df.savedCamPos, df.pourCamPos, k);
      this.camera.rotation.y = this.lerpAngle(df.savedYaw, df.pourYaw, k);
      this.camera.rotation.x = df.savedPitch + (df.pourPitch - df.savedPitch) * k;
    } else if (t < 1.55) {
      // Steady close view of cup filling under the blue tap
      this.camera.position.copy(df.pourCamPos);
      this.camera.rotation.y = df.pourYaw;
      this.camera.rotation.x = df.pourPitch;
    } else if (t < 2.15) {
      // Rise smoothly back toward standing eye level as cup lifts
      const k = this.smooth01((t - 1.55) / 0.6);
      this.camera.position.lerpVectors(df.pourCamPos, df.savedCamPos, k);
      this.camera.rotation.y = this.lerpAngle(df.pourYaw, df.savedYaw, k * 0.4);
      this.camera.rotation.x = df.pourPitch + (0.02 - df.pourPitch) * k;
    } else if (t < 3.05) {
      // Gentle head-tilt back while sipping
      const k = this.smooth01((t - 2.15) / 0.9);
      const tilt = Math.sin(k * Math.PI) * 0.14;
      this.camera.position.copy(df.savedCamPos);
      this.camera.rotation.y = this.lerpAngle(df.pourYaw, df.savedYaw, 0.4 + k * 0.4);
      this.camera.rotation.x = 0.02 + tilt;
    } else {
      const k = this.smooth01((t - 3.05) / Math.max(0.05, DRINK_DURATION - 3.05));
      this.camera.position.copy(df.savedCamPos);
      this.camera.rotation.y = this.lerpAngle(df.pourYaw, df.savedYaw, 0.8 + k * 0.2);
      this.camera.rotation.x = 0.02 + (df.savedPitch - 0.02) * k;
    }
  }

  private updatePcCamera(dt: number): void {
    const pf = this.pcFocus;
    if (!pf) return;
    pf.elapsed += dt;

    if (this.currentFov !== this.settings.fov) {
      this.currentFov = this.settings.fov;
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }

    if (pf.phase === 'entering') {
      const glideDur = 0.52;
      const k = this.smooth01(pf.elapsed / glideDur);
      this.camera.position.lerpVectors(pf.savedCamPos, pf.targetPos, k);
      this.camera.rotation.y = this.lerpAngle(pf.savedYaw, pf.targetYaw, k);
      this.camera.rotation.x = pf.savedPitch + (pf.targetPitch - pf.savedPitch) * k;

      const readyDur = pf.alreadyOn ? glideDur : PC_BOOT_DURATION;
      if (pf.elapsed >= readyDur) {
        pf.phase = 'active';
        this.camera.position.copy(pf.targetPos);
        this.camera.rotation.y = pf.targetYaw;
        this.camera.rotation.x = pf.targetPitch;
        this.emitActivePcSession();
      }
    } else if (pf.phase === 'active') {
      this.camera.position.copy(pf.targetPos);
      this.camera.rotation.y = pf.targetYaw;
      this.camera.rotation.x = pf.targetPitch;
    } else {
      const exitDur = 0.42;
      const k = this.smooth01(pf.elapsed / exitDur);
      this.camera.position.lerpVectors(pf.targetPos, pf.savedCamPos, k);
      this.camera.rotation.y = this.lerpAngle(pf.targetYaw, pf.savedYaw, k);
      this.camera.rotation.x = pf.targetPitch + (pf.savedPitch - pf.targetPitch) * k;
      if (pf.elapsed >= exitDur) {
        this.camera.position.copy(pf.savedCamPos);
        this.yaw = pf.savedYaw;
        this.targetYaw = pf.savedYaw;
        this.pitch = pf.savedPitch;
        this.targetPitch = pf.savedPitch;
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
        this.pcFocus = null;
        this.paused = false;
        this.emitHud();
      }
    }
  }

  private updateFlags(t: number): void {
    for (let f = 0; f < this.flags.length; f++) {
      const fl = this.flags[f];
      const posAttr = fl.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = fl.basePositions;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i];
        const by = base[i + 1];
        const dist = Math.max(0, bx + 1.05);
        const wave = Math.sin(dist * 3.1 - t * 4.2 + fl.phase + by * 1.4) * 0.08 * dist;
        arr[i + 2] = base[i + 2] + wave;
      }
      posAttr.needsUpdate = true;
    }
  }

  private emitHud(): void {
    const isHwy = this.mapMode !== 'school' && !(this.mapMode === 'kasbi' && this.inYard());
    const location = isHwy
      ? this.mapMode === 'kasbi' && this.town
        ? this.town.placeName(this.pos.x, this.pos.z)
        : 'Magistral shahar · Sinov'
      : resolveLocationName(this.pos.x, this.pos.y, this.pos.z, this.fly, this.rooms);
    const dev = formatDevInfo(this.pos.x, this.pos.y, this.pos.z, this.yaw, this.fly, this.rooms);
    const currentFloor = isHwy ? 1 : clamp(Math.round((this.pos.y - L1) / FH) + 1, 1, NF);
    const busy = Boolean(
      this.drinkFocus ||
      this.pcFocus ||
      this.buffetOpen ||
      this.phoneOpen ||
      this.quizSubject ||
      this.daySummaryOpen ||
      this.libraryShelfOpen ||
      this.bookReaderOpen ||
      this.seatedReading ||
      this.sleepTransition ||
      this.toiletTransition,
    );
    const bball = this.basketball
      ? this.basketball.getHudState()
      : { nearCourt: false, canPickup: false, holding: false, charge: 0, score: 0, lastPoints: 0 };
    const rawInteraction =
      this.started && !this.paused && !busy ? this.interactionRegistry.getPrompt() : null;
    const interaction =
      isHwy && rawInteraction && !rawInteraction.id.startsWith('vehicle_') ? null : rawInteraction;
    const dayIdx = gameClock.dayIndex();
    const gpa = this.academics.getGpa();
    const activeLesson = getActiveLesson(gameClock.now());
    const activeJob = this.jobs.getActiveJobState(gpa);
    const hasTarget = this.resolveTaskTargetPos(this.taskMarkerAnchor);
    const distanceToTarget =
      hasTarget && this.economy.hasItem('phone')
        ? Math.round(
            Math.hypot(
              this.taskMarkerAnchor.x - this.pos.x,
              this.taskMarkerAnchor.y - this.pos.y,
              this.taskMarkerAnchor.z - this.pos.z,
            ),
          )
        : null;
    this.callbacks.onHudUpdate({
      started: this.started,
      paused: this.paused,
      hasSave: this.started || this.restoredSaveOnBoot || hasSavedGame(),
      location,
      dev,
      fly: this.fly,
      run: this.run,
      devMode: this.devMode,
      quality: this.settings.quality,
      rendererLabel: this.rendererLabel,
      inElevator: this.isInsideElevator(),
      currentFloor,
      interaction,
      heldItem: this.heldItem,
      extinguisherSpraying: this.extinguisherSpraying,
      toast: this.toastText,
      busy,
      basketball: bball,
      perfOverlay: this.perfOverlay,
      perfStats: this.perfOverlay ? this.latestPerfStats : null,
      clock: {
        formatted: gameClock.getFormattedTime(),
        minutes: gameClock.now(),
        dayIndex: dayIdx,
        phase: gameClock.phase(),
        timeScale: gameClock.getTimeScale(),
        debug10x: this.debug10x,
      },
      needs: this.needs.getSnapshot(),
      buffetOpen: this.buffetOpen,
      sleepFadeOpacity: this.sleepFadeOpacity,
      toiletFadeOpacity: this.toiletFadeOpacity,
      toiletBlackoutActive: this.toiletBlackoutActive,
      tiredVignette: this.needs.getTiredVignette(),
      libraryShelfOpen: this.libraryShelfOpen,
      libraryShelfIndex: this.libraryShelfIndex,
      heldBookId: this.heldBookId,
      bookReaderOpen: this.bookReaderOpen,
      readerBellAlert: this.readerBellAlert,
      seatedReading: Boolean(this.seatedReading),
      subtitle: isHwy ? null : this.subtitle,
      activeTask:
        !isHwy && this.settings.showNpcs && gameClock.phase() !== 'tun'
          ? this.npcTasks.getHud()
          : null,
      life: {
        balance: this.economy.getBalance(),
        weekday: getWeekdayName(dayIdx),
        isSchoolDay: isSchoolDay(dayIdx),
        gpa,
        reputation: this.academics.getReputation(),
        ownedItems: this.economy.getOwnedItems(),
        transactions: this.economy.getTransactions(),
        grades: this.academics.getGrades(),
        gradesToday: this.academics.getGradesToday(dayIdx),
        activeJob,
        jobLevels: this.jobs.getLevels(),
        completedJobsTotal: this.jobs.getCompletedTotal(),
        earnedToday: this.economy.getEarnedToday(),
        spentToday: this.economy.getSpentToday(),
        jobsDoneToday: this.economy.getJobsDoneToday(),
        morningAllowance: ECONOMY_CONFIG.DAILY_ALLOWANCE,
        morningStipend: this.academics.getMorningStipend(),
        activeLessonName: activeLesson ? activeLesson.note : null,
        canTakeQuiz: Boolean(activeLesson && !this.academics.hasDoneQuizToday(activeLesson.note, dayIdx)),
        distanceToTarget,
        playerPos: { x: this.pos.x, z: this.pos.z, yaw: this.yaw },
        targetPos: hasTarget ? { x: this.taskMarkerAnchor.x, z: this.taskMarkerAnchor.z } : null,
      },
      phoneOpen: this.phoneOpen,
      quizSubject: this.quizSubject,
      daySummaryOpen: this.daySummaryOpen,
      vehicle: this.transport?.getActiveVehicle() ?? null,
      mapMode: this.chosenMap,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastTime = now;
    this.elapsed += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastTimer = 0;
        this.toastText = null;
      }
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.subtitleTimer = 0;
        this.subtitle = null;
      }
    }

    if (!this.contextLost) {
      // 3D Garage / Showroom turntable view when not inside a map
      if (!this.started && this.showroomActive && !this.menuGarage) this.exitShowroom();
      if (!this.started && this.showroom && this.menuGarage) {
        if (!this.showroomActive) this.enterShowroom();
        this.showroom.update(dt, this.camera);
        this.renderer.render(this.scene, this.camera);
        this.scheduleNextFrame();
        return;
      }

      // Stagger GPU texture uploads during walkthrough when not actively preloading
      if (!this.isPreloading) {
        this.matLib.tickTextureUploads(this.renderer, 2);
      }

      // Advance sleep/go-home screen fade & next-morning 07:00 skip
      if (this.sleepTransition) {
        this.sleepTransition.elapsed += dt;
        const st = this.sleepTransition;
        if (st.elapsed < 0.45) {
          this.sleepFadeOpacity = clamp(st.elapsed / 0.45, 0, 1);
        } else if (st.elapsed < 1.05) {
          this.sleepFadeOpacity = 1;
          if (!st.swapped) {
            st.swapped = true;
            gameClock.skipTo(7 * 60, { nextDay: true, silent: true });
            const nextDay = gameClock.dayIndex();
            this.economy.resetDayCountersOnly(nextDay);
            this.academics.resetDayCountersOnly(nextDay);
            const stipend = this.academics.getMorningStipend();
            this.economy.earn(ECONOMY_CONFIG.DAILY_ALLOWANCE, 'Ertalabki cho‘ntak puli', nextDay, '07:00');
            if (stipend > 0) {
              this.economy.earn(stipend, `A’lo baho stipendiyasi (GPA ${this.academics.getGpa().toFixed(2)})`, nextDay, '07:00');
            }
            this.jobs.cancelJob();
            this.needs.onSleepHome();
            this.pos.set(0, 0, 53.5);
            this.yaw = 0;
            this.targetYaw = 0;
            this.pitch = 0.05;
            this.targetPitch = 0.05;
            this.fly = false;
            this.velX = 0;
            this.velZ = 0;
            this.velY = 0;
            this.onGround = true;
            this.wasOnGround = true;
            this.smoothEyeY = 0;
            this.elevator?.syncToPlayerFloor(0);
            this.dayNight.resetShadowSchedule();
            this.flushSave();
          }
        } else if (st.elapsed < 1.5) {
          this.sleepFadeOpacity = clamp(1 - (st.elapsed - 1.05) / 0.45, 0, 1);
        } else {
          this.sleepTransition = null;
          this.sleepFadeOpacity = 0;
          const totalMorning = ECONOMY_CONFIG.DAILY_ALLOWANCE + this.academics.getMorningStipend();
          this.showToast(`Yangi kun · +${formatSom(totalMorning)} so‘m`);
        }
      }

      // Advance restroom cubicle blackout (0.4s fade in -> 2.0s black w/ clock icon -> 0.4s fade out)
      if (this.toiletTransition) {
        this.toiletTransition.elapsed += dt;
        const tt = this.toiletTransition;
        if (tt.elapsed < 0.4) {
          this.toiletFadeOpacity = clamp(tt.elapsed / 0.4, 0, 1);
          this.toiletBlackoutActive = false;
        } else if (tt.elapsed < 2.4) {
          this.toiletFadeOpacity = 1;
          this.toiletBlackoutActive = true;
          if (!tt.flushed && tt.elapsed >= 0.45) {
            tt.flushed = true;
            const nextMin = gameClock.now() + 5;
            gameClock.skipTo(nextMin % 1440, { nextDay: nextMin >= 1440, silent: false });
            this.needs.onUseToilet();
            this.needsHandwash = true;
            this.footsteps.playToiletFlush();
            this.dayNight.resetShadowSchedule();
            this.flushSave();
          }
        } else if (tt.elapsed < 2.8) {
          this.toiletFadeOpacity = clamp(1 - (tt.elapsed - 2.4) / 0.4, 0, 1);
          this.toiletBlackoutActive = false;
        } else {
          this.toiletTransition = null;
          this.toiletFadeOpacity = 0;
          this.toiletBlackoutActive = false;
        }
      }

      const ridingNow = Boolean(this.transport?.isRiding());
      if (!ridingNow) {
        this.updatePlayer(dt);
      }
      // Auto-return held library book if player leaves the library
      if (
        this.heldItem === 'book' &&
        !this.seatedReading &&
        this.library &&
        !this.library.isInsideLibrary(this.pos.x, this.pos.y, this.pos.z)
      ) {
        this.heldItem = null;
        this.heldBookId = null;
        this.heldItems?.setHeldItem(null);
        this.showToast('Kitob javonga qaytarildi');
      }

      const busy = Boolean(
        this.drinkFocus ||
        this.pcFocus ||
        this.buffetOpen ||
        this.libraryShelfOpen ||
        this.bookReaderOpen ||
        this.seatedReading ||
        this.sleepTransition ||
        this.toiletTransition,
      );
      const outdoorExp =
        !this.fly && !this.isPlayerIndoors()
          ? 1.0
          : (this.interactiveWindows?.getOpenWindowExposure(this.pos.x, this.pos.y, this.pos.z) ?? 0);

      // Advance simulation gameClock & player needs
      const simPaused =
        !this.started ||
        this.paused ||
        this.isPreloading ||
        this.buffetOpen ||
        Boolean(this.sleepTransition) ||
        Boolean(this.toiletTransition);
      const dGameMin = gameClock.tick(dt, simPaused);
      if (dGameMin > 0) {
        const sprinting = (this.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.fly;
        const movingFast = sprinting && Math.hypot(this.velX, this.velZ) > 0.5;
        const gNow = gameClock.now();
        this.needs.update(dGameMin, {
          sprinting: movingFast,
          isNightAwake: gNow >= 22 * 60 || gNow < 6 * 60,
          openAirExposure: outdoorExp,
          energyDrainMult: this.economy.hasItem('backpack') ? 0.75 : 1.0,
        });
        if (this.seatedReading && !this.bookReaderOpen) {
          this.needs.recoverRest(dGameMin);
        }
      }
      this.canteenBuffet?.update(gameClock.now(), dt);
      const activeDay = gameClock.dayIndex();
      this.npcTasks.ensureDay(activeDay);
      this.economy.ensureDay(activeDay);
      this.academics.ensureDay(activeDay);
      const curJobState = this.jobs.getActiveJobState(this.academics.getGpa());
      if (this.taskInteractable) {
        if (curJobState) {
          this.taskInteractable.action = curJobState.stepText;
          this.taskInteractable.label = curJobState.title;
          this.taskInteractable.icon = 'clipboard-check';
        } else {
          const curTask = this.npcTasks.getCurrentDef();
          const curStep = this.npcTasks.getCurrentStep();
          if (curTask && curStep) {
            this.taskInteractable.action = curStep.text;
            this.taskInteractable.label = curTask.title;
            this.taskInteractable.icon =
              curTask.icon === 'id-card'
                ? 'id-card'
                : curTask.icon === 'book'
                  ? 'book-open'
                  : 'clipboard-check';
          }
        }
      }
      const activeLesson = getActiveLesson(gameClock.now());
      const lessonMinutesElapsed = activeLesson ? gameClock.now() - activeLesson.startMin : null;
      const curPhase = gameClock.phase();
      if (this.schoolAlive) {
        this.npcs?.update(
          dt,
          curPhase,
          this.paused || Boolean(this.pcFocus),
          this.settings.showNpcs,
          {
            x: this.pos.x,
            y: this.pos.y,
            z: this.pos.z,
            speed: Math.hypot(this.velX, this.velZ),
            dayIndex: activeDay,
            quality: this.settings.quality,
            lessonMinutesElapsed,
            onReaction: (kind, speaker) => {
              if (!this.started || this.paused || this.pcFocus || this.bookReaderOpen) return;
              if (kind === 'runWarning') {
                if (this.runWarningCountDay !== activeDay) {
                  this.runWarningCountDay = activeDay;
                  this.runWarningCount = 0;
                }
                this.runWarningCount++;
                if (this.runWarningCount >= 2) {
                  this.needs.adjustMood(-2);
                  this.academics.adjustReputation(-2);
                }
                this.showSubtitle(DIALOGUE.runWarning(speaker));
              } else if (kind === 'skipClass') {
                this.showSubtitle(DIALOGUE.skipClass(speaker));
              } else if (kind === 'lateEntry') {
                this.showSubtitle(DIALOGUE.lateEntry(speaker));
              }
            },
          },
        );

        // Update floating 3D waypoint diamond above active job or NPC task target
        if (this.taskMarker) {
          const showMarker =
            this.started &&
            !this.pcFocus &&
            (Boolean(curJobState) || (this.settings.showNpcs && curPhase !== 'tun')) &&
            this.resolveTaskTargetPos(this.taskMarkerAnchor);
          this.taskMarker.visible = showMarker;
          if (showMarker) {
            const mat = this.taskMarker.material as THREE.MeshBasicMaterial;
            mat.color.setHex(curJobState ? 0x34d399 : 0x38bdf8);
            const step = this.npcTasks.getCurrentStep();
            const liftY = curJobState
              ? curJobState.target.liftY
              : step && (step.anchor === 'teachersRoom' || step.anchor === 'reception')
                ? 1.55
                : 2.35;
            this.taskMarker.position.set(
              this.taskMarkerAnchor.x,
              this.taskMarkerAnchor.y + liftY + Math.sin(this.elapsed * 3.4) * 0.14,
              this.taskMarkerAnchor.z,
            );
            this.taskMarker.rotation.y = this.elapsed * 2.1;
            const dist = this.taskMarker.position.distanceTo(this.pos);
            const s = clamp(0.85 + dist * 0.02, 0.85, 1.9);
            this.taskMarker.scale.setScalar(s);
          }
        }
      } else {
        if (this.npcs) this.npcs.group.visible = false;
        if (this.taskMarker) this.taskMarker.visible = false;
      }

      if (this.started && !this.isPreloading) {
        this.saveTimer += rawDt;
        if (this.saveTimer >= 10) {
          this.saveTimer = 0;
          this.flushSave();
        }
      }

      this.heldItems?.update(dt, busy || this.paused ? 0 : Math.hypot(this.velX, this.velZ));
      if (this.schoolAlive) {
        if (this.interactables) {
          this.interactables.update(dt, this.pos.x, this.pos.y, this.pos.z, this.yaw, this.fly, this.camera, busy);
        }
        this.interactiveWindows?.update(
          dt,
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z,
          this.settings.chunkDistance,
        );
        this.corridorFurn?.update(dt);
        this.restrooms?.update(dt, this.pos.x, this.pos.y, this.pos.z);
      }
      if (
        this.started &&
        !this.paused &&
        !this.buffetOpen &&
        !this.libraryShelfOpen &&
        !this.bookReaderOpen &&
        !this.seatedReading &&
        !this.sleepTransition &&
        !this.toiletTransition
      ) {
        this.interactionRegistry.update(dt, this.buildInteractContext());
      }

      // Dynamic Day-Night Cycle lighting + smooth per-room switch dimming
      const dn = this.dayNight.update({
        minutes: gameClock.now(),
        quality: this.settings.quality,
        isLowPolish: this.lowPolishActive,
        isHdrActive: !this.envIsRoom && this.hdrTexture !== null,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        ambLight: this.ambLight,
        fillLight: this.fillLight,
        fog: this.fog,
        scene: this.scene,
        skyMesh: this.skyMesh,
        mats: this.matLib.mats,
        streetYard: this.streetYard,
      });

      if (this.mapMode === 'kasbi' && !this.lowPolishActive) {
        // The sun's shadow window travels with the player, in steps so that shadow edges stay still.
        const sx = Math.round(this.pos.x / 8) * 8;
        const sz = Math.round(this.pos.z / 8) * 8;
        const t = this.sunLight.target.position;
        if (t.x !== sx || t.z !== sz) {
          this.sunLight.position.x += sx - t.x;
          this.sunLight.position.z += sz - t.z;
          t.set(sx, 0, sz);
          this.sunLight.target.updateMatrixWorld();
        }
      }

      const zLight =
        this.schoolAlive
          ? this.archDetails?.getZoneLightState(this.pos.x, this.pos.y, this.pos.z)
          : null;
      const wantDim = zLight && zLight.zoneId !== null && !zLight.lit ? 1 : 0;
      this.roomDimAmount += (wantDim - this.roomDimAmount) * (1 - Math.exp(-8 * dt));
      const d = this.roomDimAmount;
      // In the open town the sun leads and the sky only fills, so that things cast real shadows.
      // Through a door the eye takes a moment to get used to the light inside.
      const sky = this.mapMode === 'kasbi' ? (this.isPlayerIndoors() ? 0 : 1) : 0;
      this.openSky += (sky - this.openSky) * (1 - Math.exp(-4 * dt));
      const open = this.openSky;
      this.scene.environmentIntensity = dn.envBase * THREE.MathUtils.lerp(1 - 0.78 * d, 0.42, open);
      this.hemiLight.intensity = dn.hemiBase * THREE.MathUtils.lerp(1 - 0.68 * d, 0.7, open);
      this.ambLight.intensity = dn.ambBase * (1 - 0.55 * d);
      this.fillLight.intensity = dn.fillBase * (1 - 0.72 * d);
      this.sunLight.intensity = dn.sunBase * THREE.MathUtils.lerp(1 - 0.58 * d, 2.9, open);
      if (zLight && zLight.zoneId !== null) {
        this.roomLocalLight.position.set(zLight.centerX, zLight.centerY, zLight.centerZ);
        this.roomLocalLight.intensity = 0.52 * (1 - d);
      } else {
        this.roomLocalLight.intensity = 0;
      }
      for (let i = 0; i < this.interiorLights.length; i++) {
        const pl = this.interiorLights[i];
        if (!pl.visible) continue;
        const base = this.interiorBaseIntensities[i] ?? 2.0;
        const distSq =
          zLight && zLight.zoneId !== null
            ? pl.position.distanceToSquared(this.roomLocalLight.position)
            : 9999;
        const localScale = distSq < 18 * 18 ? 1 - 0.85 * d : 1;
        pl.intensity = base * localScale;
      }

      // Isolate audio cleanly on Highway City (zero indoor school crowd murmur / AC hum)
      const isSchoolAudio = this.schoolAlive && (this.mapMode === 'school' || depthInYard(this.pos.x, this.pos.z) > -25);
      const npcPhase = gameClock.phase();
      const crowdLevel =
        !isSchoolAudio || !this.settings.showNpcs || npcPhase === 'tun'
          ? 0
          : npcPhase === 'tanaffus'
            ? 0.58
            : npcPhase === 'ertalab'
              ? 0.24
              : npcPhase === 'maktabdan keyin'
                ? 0.14
                : 0.06;
      this.footsteps.updateAmbient(
        dt,
        isSchoolAudio ? outdoorExp : 1.0,
        this.started && !this.paused && !this.contextLost && !this.isPreloading,
        crowdLevel,
      );

      if (this.schoolAlive) {
        this.basketball?.update(dt, this.pos.x, this.pos.y, this.pos.z, this.camera, this.fly, busy);
        this.teacherBoards?.update();
        this.streetYard?.update(dt, this.elapsed);
      }
      if (this.transport) {
        const gMin = gameClock.now();
        const nightLvl = gMin >= 20 * 60 || gMin < 6 * 60 ? 1 : gMin >= 18.5 * 60 ? (gMin - 18.5 * 60) / 90 : 0;
        if (this.mapMode === 'school') this.kasbiDistrict?.setNightLevel(nightLvl);
        this.highwayCity?.setNightLevel(nightLvl);
        this.town?.setNightLevel(nightLvl);
        const tlPhase = this.streetYard?.getTrafficLightPhase() ?? 'green';
        let throttle = 0;
        let steer = 0;
        let handbrake = false;
        let burnout = false;
        if (this.transport.isRiding() && this.started && !this.paused && !this.phoneOpen) {
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
          if (this.joy.active) {
            throttle += clamp(-this.joy.dy / 46, -1, 1);
            steer += clamp(-this.joy.dx / 46, -1, 1);
          }
          throttle += this.touchDrive.throttle;
          steer += this.touchDrive.steer;
          throttle = clamp(throttle, -1, 1);
          steer = clamp(steer, -1, 1);
          handbrake = this.keys.has('Space') || this.touchDrive.handbrake;
          burnout =
            this.touchDrive.burnout ||
            ((this.keys.has('KeyW') || this.keys.has('ArrowUp')) && (this.keys.has('KeyS') || this.keys.has('ArrowDown')));
        }
        const rideCam = this.transport.update(
          dt,
          this.settings.quality,
          nightLvl,
          tlPhase,
          this.pos,
          {
            throttle,
            steer,
            sprint: this.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
            fullGas: this.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchDrive.throttle > 0,
            handbrake,
            burnout,
            paused: this.paused,
          },
        );
        this.carAudio.update(
          this.footsteps.getContext(),
          this.transport.getCarSound(),
          this.settings.sound && this.started && !this.paused,
        );
        if (this.mapMode === 'highway') this.highwayCity?.update(dt);
        if (this.mapMode === 'kasbi' && this.town) {
          const walls = this.town.update(this.paused ? 0 : dt, this.pos.x, this.pos.z);
          if (walls) this.townWalls = walls;
          if (this.updateSchoolReach() || walls) this.joinWalls();
          this.skyMesh.position.set(this.pos.x, 0, this.pos.z);
        }
        if (rideCam) {
          this.pos.copy(rideCam.vehiclePos);
          if (this.mapMode === 'highway' && this.highwayCity) {
            const vHud = this.transport.getActiveVehicle();
            if (vHud && this.highwayCity.checkPoleImpact(rideCam.vehiclePos.x, rideCam.vehiclePos.z, rideCam.vehicleYaw, vHud.speedKmh)) {
              this.showToast('Ustun urilib quladi!');
              this.transport.slowCar(0.18);
            }
          }
          const ahead = rideCam.vehicleYaw + Math.PI;
          if (rideCam.headRoll !== undefined) this.turnRiderHead(dt, ahead);
          else this.yaw = ahead;
          this.smoothEyeY = rideCam.vehiclePos.y;
          const lerpAmt = 1 - Math.exp(-rideCam.follow * dt);
          const rideFov = this.settings.fov + rideCam.fov;
          if (Math.abs(rideFov - this.currentFov) > 0.02) {
            this.currentFov += (rideFov - this.currentFov) * (1 - Math.exp(-4 * dt));
            this.camera.fov = this.currentFov;
            this.camera.updateProjectionMatrix();
          }
          if (rideCam.headRoll !== undefined) {
            // Looking down or aside brings the face forward, clear of the collar and shoulders.
            const nod = Math.max(0, -this.pitch - 0.5) * 0.16 + Math.min(1, Math.abs(this.riderHead.turn)) * 0.11;
            this.camera.position.copy(rideCam.cameraPos);
            this.camera.position.x += Math.sin(rideCam.vehicleYaw) * nod;
            this.camera.position.z += Math.cos(rideCam.vehicleYaw) * nod;
            this.camera.rotation.set(this.pitch, this.yaw, rideCam.headRoll);
          } else {
            this.camera.position.lerp(rideCam.cameraPos, lerpAmt);
            this.camera.lookAt(rideCam.cameraLookAt);
          }
        }
      }
      if (this.schoolShown) {
        this.updateTreeWind?.(this.elapsed, this.settings.quality);
        if (
          this.settings.quality !== 'low' &&
          (!this.isSoftwareGl || Math.floor(this.elapsed * 12) !== Math.floor((this.elapsed - dt) * 12))
        ) {
          this.updateFlags(this.elapsed);
        }

        // Stage 6+: Real camera-frustum + floor-band + per-room LOD + 30m tree grid & interactable culling before draw pass
        this.optimizer.updateFrameCulling(
          this.camera,
          this.pos.x,
          this.pos.y,
          this.pos.z,
          this.fly,
          this.settings.quality,
          this.zoneTargets,
          this.interactables,
          dt,
          this.rooms,
          this.lowPolishActive,
          this.settings.chunkDistance,
        );
      } else if (this.taskMarker) {
        this.taskMarker.visible = false;
      }

      if (this.lowPolishActive) {
        this.updateLowFollowingSun(false);
      }

      updateCarLods(this.camera.position, this.settings.quality);
      if (this.postFx) this.postFx.render(dt);
      else this.renderer.render(this.scene, this.camera);

      // Part 5: On Low, if indoor FPS stays > 45 (and user hasn't manually toggled visuals), enable 30m shadow + light bloom
      if (
        this.settings.quality === 'low' &&
        !this.manualVisualOverride &&
        this.started &&
        !this.isPreloading &&
        !this.isSoftwareGl &&
        !this.paused &&
        !document.hidden &&
        rawDt < 0.5 &&
        this.isPlayerIndoors()
      ) {
        this.lowPolishElapsed += rawDt;
        this.lowPolishFrames += 1;
        if (this.lowPolishElapsed >= 2.5) {
          const avgFps = this.lowPolishFrames / this.lowPolishElapsed;
          this.lowPolishElapsed = 0;
          this.lowPolishFrames = 0;
          if (!this.lowPolishActive && !this.lowPolishDenied && avgFps > 45) {
            this.enableLowPolish();
          } else if (this.lowPolishActive && avgFps < 42) {
            this.disableLowPolish(true);
          }
        }
      }

      // Stage 6: Dynamic resolution scaling (drops 10% if 3s avg < 28 FPS, restores > 55 FPS)
      const nextScale = this.optimizer.sampleFrame(
        rawDt,
        this.paused || this.isPreloading || !this.started,
        this.isSoftwareGl,
      );
      if (nextScale !== null) {
        this.applyRendererResolution();
      }
      if (this.perfOverlay) {
        this.latestPerfStats = this.optimizer.readPerfStats(this.renderer, this.scene, dt);
      }

      // 5-second FPS guard: auto-drop quality by 1 tier if average FPS stays below 25 after entering
      if (this.fpsGuardActive && this.started && !this.isPreloading && !document.hidden && rawDt < 0.5) {
        this.fpsGuardElapsed += rawDt;
        this.fpsGuardFrames += 1;
        if (this.fpsGuardElapsed >= 5.0) {
          const avgFps = this.fpsGuardFrames / this.fpsGuardElapsed;
          this.fpsGuardActive = false;
          if (avgFps < 25 && this.settings.quality !== 'low') {
            const nextQuality = lowerTier(this.settings.quality);
            this.updateSettings({ quality: nextQuality, qualityChosen: false }, false);
            rememberSlowDevice(nextQuality);
            const label = nextQuality === 'medium' ? "O'rta" : 'Past';
            this.showToast(`FPS past (${Math.round(avgFps)}), sifat ${label} ga tushirildi`);
          }
        }
      }
    }

    this.hudTimer += dt;
    const hudInterval = this.basketball && this.basketball.getHudState().charge > 0 ? 0.032 : 0.14;
    if (this.hudTimer >= hudInterval) {
      this.hudTimer = 0;
      this.matLib.setLocationHint(this.isPlayerIndoors());
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          if (!sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
            if (sync) gl.deleteSync(sync);
            this.fenceTimerId = window.setTimeout(() => {
              if (!this.disposed) this.rafId = requestAnimationFrame(this.tick);
            }, 80);
          } else {
            this.fenceTimerId = window.setTimeout(poll, 4);
          }
        };
        this.fenceTimerId = window.setTimeout(poll, 4);
        return;
      }
      this.fenceTimerId = window.setTimeout(() => {
        if (!this.disposed) this.rafId = requestAnimationFrame(this.tick);
      }, 80);
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  public dispose(): void {
    this.flushSave();
    this.endCrashWatch?.();
    this.bellUnsub?.();
    this.bellUnsub = null;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.fenceTimerId);
    this.unbindEvents();
    this.footsteps.dispose();
    this.carAudio.dispose();

    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }

    this.staticMeshes.forEach((m) => m.geometry.dispose());
    this.extraDisposables.forEach((d) => d.dispose());
    this.archDetails?.dispose();
    this.interactiveWindows?.dispose();
    this.interactiveWindows = null;
    this.corridorFurn = null;
    this.restrooms = null;
    this.teacherBoards?.dispose();
    this.teacherBoards = null;
    this.assemblyHall?.dispose();
    this.assemblyHall = null;
    this.elevator?.dispose();
    this.elevator = null;
    this.streetYard?.dispose();
    this.streetYard = null;
    this.basketball?.dispose();
    this.basketball = null;
    this.heldItems?.dispose();
    this.heldItems = null;
    this.canteenBuffet?.dispose();
    this.canteenBuffet = null;
    this.npcs?.dispose();
    this.npcs = null;
    this.transport?.dispose();
    this.transport = null;
    this.kasbiDistrict?.dispose();
    this.kasbiDistrict = null;
    this.highwayCity?.dispose();
    this.yard?.dispose();
    this.yard = null;
    this.town?.dispose();
    this.town = null;
    this.showroom?.dispose();
    this.showroomEnvRT?.dispose();
    disposeCarTemplates();
    disposeBicycleTemplate();
    this.highwayCity = null;
    if (this.taskMarker) {
      this.taskMarker.geometry.dispose();
      (this.taskMarker.material as THREE.Material).dispose();
      this.taskMarker.removeFromParent();
      this.taskMarker = null;
    }
    this.taskInteractable = null;
    this.library = null;
    gameClock.setTimeScale(1, 'reading');
    this.stage2Modules.forEach((m) => m.dispose());
    this.stage2Modules = [];
    this.interactables?.dispose();
    this.interactionRegistry.dispose();
    this.devZoneHandle?.dispose();
    this.dayNight.dispose();
    this.matLib?.dispose();
    this.envRenderTarget?.dispose();
    this.hdrTexture?.dispose();
    this.postFx?.dispose();
    this.postFx = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }

    delete window.__sayr;
  }
}
