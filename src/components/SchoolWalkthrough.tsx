import { useEffect, useRef, useState } from 'react';
import * as THREE_DEBUG from 'three';
import {
  AppWindow,
  Archive,
  ArchiveRestore,
  Armchair,
  ArrowLeft,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Bell,
  Bike,
  BookOpen,
  Car,
  CircleDot,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coffee,
  Cookie,
  CreditCard,
  Croissant,
  CupSoda,
  DoorClosed,
  DoorOpen,
  Droplet,
  Droplets,
  Eye,
  FastForward,
  FireExtinguisher,
  Flame,
  House,
  Lightbulb,
  LightbulbOff,
  Lock,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Smile,
  Sparkles,
  Sun,
  SunDim,
  Sunset,
  Trash2,
  Tv,
  User,
  Users,
  Utensils,
  Volume2,
  Wallet,
  Wind,
  Wrench,
  X,
  Route,
} from 'lucide-react';
import { RotateHint, goLandscape } from './RotateHint';
import { DrivePads } from './DrivePads';
import { SPOTS, TOWN_SPOTS } from '../engine/constants';
import { SchoolEngine } from '../engine/schoolEngine';
import { gameClock } from '../sim/gameClock';
import { formatSom } from '../sim/economy';
import { NEEDS_CONFIG } from '../sim/needs';
import {
  DEFAULT_GARAGE_ENV,
  SHOWROOM_CARS,
  SHOWROOM_PAINTS,
  type GarageEnvironmentState,
} from '../world/showroomStage';
import {
  DEFAULT_CAR_CONFIG,
  type CarCustomConfig,
  type CarModelId,
  type GarageCameraPreset,
} from '../world/carCatalog';
import {
  GaragePanel,
  GarageSpecsStrip,
  loadSavedBuilds,
  persistSavedBuilds,
  type SavedGarageBuild,
} from './GaragePanel';
import type {
  HudSnapshot,
  InteractionIconName,
  JoystickState,
  LoadingProgress,
  PcSession,
  PlayerGender,
  QualityPreset,
  Spot,
  UserSettings,
} from '../types/scene';
import SchoolPcModal from './SchoolPcModal';
import BookReader, { LibraryShelfPicker } from './BookReader';
import { LifePhoneModal } from './LifePhoneModal';
import { LessonQuizModal } from './LessonQuizModal';
import { DaySummaryModal } from './DaySummaryModal';

function renderInteractionIcon(name: InteractionIconName, state?: string) {
  const cls = 'w-5 h-5 shrink-0';
  switch (name) {
    case 'door-open':
      return <DoorOpen className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'door-closed':
      return <DoorClosed className={`${cls} text-white`} aria-hidden="true" />;
    case 'archive':
      return <Archive className={`${cls} text-slate-200`} aria-hidden="true" />;
    case 'archive-restore':
      return <ArchiveRestore className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'fire-extinguisher':
      return (
        <FireExtinguisher
          className={`${cls} ${state === 'empty' ? 'text-amber-300' : 'text-rose-400'}`}
          aria-hidden="true"
        />
      );
    case 'flame':
      return <Flame className={`${cls} text-rose-400`} aria-hidden="true" />;
    case 'wind':
      return <Wind className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'wind-off':
      return <AppWindow className={`${cls} text-slate-200`} aria-hidden="true" />;
    case 'lightbulb':
      return <Lightbulb className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'lightbulb-off':
      return <LightbulbOff className={`${cls} text-slate-300`} aria-hidden="true" />;
    case 'trash':
      return <Trash2 className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'droplets':
      return <Droplets className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'droplets-off':
      return <Droplet className={`${cls} text-slate-200`} aria-hidden="true" />;
    case 'droplet':
      return <Droplet className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'lock':
      return <Lock className={`${cls} text-rose-400`} aria-hidden="true" />;
    case 'clock':
      return <Clock className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'cup-soda':
      return (
        <CupSoda
          className={`${cls} ${state === 'hot' ? 'text-rose-300' : 'text-sky-300'}`}
          aria-hidden="true"
        />
      );
    case 'monitor':
      return (
        <Monitor
          className={`${cls} ${state === 'on' || state === 'booting' ? 'text-sky-300' : 'text-white'}`}
          aria-hidden="true"
        />
      );
    case 'tv':
      return <Tv className={`${cls} ${state === 'on' ? 'text-sky-300' : 'text-white'}`} aria-hidden="true" />;
    case 'circle-dot':
      return <CircleDot className={`${cls} text-orange-300`} aria-hidden="true" />;
    case 'utensils':
      return <Utensils className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'croissant':
      return <Croissant className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'cookie':
      return <Cookie className={`${cls} text-amber-200`} aria-hidden="true" />;
    case 'coffee':
      return <Coffee className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'book-open':
      return <BookOpen className={`${cls} text-amber-300`} aria-hidden="true" />;
    case 'armchair':
      return <Armchair className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'id-card':
      return <CreditCard className={`${cls} text-sky-300`} aria-hidden="true" />;
    case 'clipboard-check':
      return <ClipboardCheck className={`${cls} text-emerald-300`} aria-hidden="true" />;
    case 'house':
      return <House className={`${cls} text-emerald-300`} aria-hidden="true" />;
    default:
      return <CircleDot className={`${cls} text-white`} aria-hidden="true" />;
  }
}

function renderPhaseIcon(minutes: number) {
  if (minutes >= 20 * 60 || minutes < 6 * 60 + 15) {
    return <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" aria-hidden="true" />;
  }
  if (minutes >= 17 * 60 + 30 || minutes < 7 * 60 + 15) {
    return <Sunset className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" aria-hidden="true" />;
  }
  return <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" aria-hidden="true" />;
}

function needColorClass(val: number): { icon: string; bar: string } {
  if (val < NEEDS_CONFIG.WARNING_THRESHOLD) {
    return { icon: 'text-rose-400', bar: 'bg-rose-400' };
  }
  if (val < 55) {
    return { icon: 'text-amber-300', bar: 'bg-amber-300' };
  }
  return { icon: 'text-emerald-300', bar: 'bg-emerald-400' };
}

function renderEnergyIcon(val: number, cls: string) {
  if (val >= 75) return <BatteryFull className={cls} aria-hidden="true" />;
  if (val >= 40) return <BatteryMedium className={cls} aria-hidden="true" />;
  if (val >= 20) return <BatteryLow className={cls} aria-hidden="true" />;
  return <BatteryWarning className={cls} aria-hidden="true" />;
}

const INITIAL_HUD: HudSnapshot = {
  started: false,
  paused: false,
  hasSave: false,
  location: 'Old hovli',
  dev: {
    code: 'H',
    coords: 'x 0.0 · z 24.5 · y 0.0',
    heading: '0° Sh',
    raw: 'H | x 0.0 z 24.5 y 0.0 | 0° Sh',
  },
  fly: false,
  run: false,
  devMode: false,
  quality: 'low',
  rendererLabel: 'WebGL2 PBR',
  inElevator: false,
  currentFloor: 1,
  interaction: null,
  heldItem: null,
  toast: null,
  busy: false,
  basketball: {
    nearCourt: false,
    canPickup: false,
    holding: false,
    charge: 0,
    score: 0,
    lastPoints: 0,
  },
  perfOverlay: false,
  perfStats: null,
  clock: {
    formatted: '07:00',
    minutes: 420,
    dayIndex: 1,
    phase: 'ertalab',
    timeScale: 1,
    debug10x: false,
  },
  needs: {
    hunger: 92,
    energy: 96,
    mood: 90,
    bladder: 94,
  },
  buffetOpen: false,
  sleepFadeOpacity: 0,
  toiletFadeOpacity: 0,
  toiletBlackoutActive: false,
  tiredVignette: 0,
  libraryShelfOpen: false,
  libraryShelfIndex: -1,
  heldBookId: null,
  bookReaderOpen: false,
  readerBellAlert: false,
  seatedReading: false,
  subtitle: null,
  activeTask: null,
  life: {
    balance: 25000,
    weekday: 'Dushanba',
    isSchoolDay: true,
    gpa: 4.5,
    reputation: 55,
    ownedItems: [],
    transactions: [],
    grades: [],
    gradesToday: [],
    activeJob: null,
    jobLevels: { courier: 1, librarian: 1, cleaner: 1, it_helper: 1 },
    completedJobsTotal: 0,
    earnedToday: 0,
    spentToday: 0,
    jobsDoneToday: 0,
    morningAllowance: 10000,
    morningStipend: 15000,
    activeLessonName: null,
    canTakeQuiz: false,
    distanceToTarget: null,
    playerPos: { x: 0, z: 32, yaw: 0 },
    targetPos: null,
  },
  phoneOpen: false,
  quizSubject: null,
  daySummaryOpen: false,
  vehicle: null,
  mapMode: 'school',
};

const INITIAL_SETTINGS: UserSettings = {
  quality: 'low',
  chunkDistance: 1.0,
  fov: 62,
  shadows: false,
  shaderEffects: false,
  sensitivity: 1.0,
  invertY: false,
  headBob: true,
  sound: true,
  playerGender: 'boy',
  showNpcs: true,
};

const INITIAL_LOADING: LoadingProgress = {
  active: true,
  ready: false,
  percent: 0,
  stage: '3D sahna tayyorlanmoqda...',
  detail: '',
};

const GROUP_LABELS: Record<Spot['group'], string> = {
  tuman: 'Kasbi tumani',
  tashqi: 'Maktab hovlisi',
  asosiy: 'Asosiy bino',
  bloklar: 'Yon bloklar',
};

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: 'low', label: 'Past' },
  { id: 'medium', label: "O'rta" },
  { id: 'high', label: 'Yuqori' },
];

const GENDER_OPTIONS: Array<{ id: PlayerGender; label: string }> = [
  { id: 'boy', label: "O'g'il bola" },
  { id: 'girl', label: 'Qiz bola' },
];

export default function SchoolWalkthrough() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SchoolEngine | null>(null);
  const isTouchDevice = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<UserSettings>(INITIAL_SETTINGS);
  const [joy, setJoy] = useState<JoystickState>({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
  const [pointerLocked, setPointerLocked] = useState(false);
  const [openPanel, setOpenPanel] = useState<'none' | 'spots' | 'settings'>('none');
  const [startView, setStartView] = useState<'home' | 'spots' | 'settings'>('home');
  const [pauseView, setPauseView] = useState<'menu' | 'spots' | 'settings'>('menu');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [copiedDev, setCopiedDev] = useState(false);
  const [pcSession, setPcSession] = useState<PcSession | null>(null);
  const [loading, setLoading] = useState<LoadingProgress>(INITIAL_LOADING);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCar, setSelectedCar] = useState<CarModelId>('onix');
  const [selectedPaint, setSelectedPaint] = useState<number>(SHOWROOM_PAINTS[0].hex);
  const [carConfig, setCarConfig] = useState<CarCustomConfig>({ ...DEFAULT_CAR_CONFIG });
  const [cameraPreset, setCameraPreset] = useState<GarageCameraPreset>('orbit');
  const [cameraHeight, setCameraHeight] = useState<number>(0.34);
  const [garageEnv, setGarageEnv] = useState<GarageEnvironmentState>({ ...DEFAULT_GARAGE_ENV });
  const [garagePanelOpen, setGaragePanelOpen] = useState(false);
  const [savedBuilds, setSavedBuilds] = useState<SavedGarageBuild[]>(() =>
    typeof window !== 'undefined' ? loadSavedBuilds() : [],
  );
  // The start screen shows the school; the garage opens only when the player asks for it.
  const [menuScreen, setMenuScreen] = useState<'school' | 'garage'>('school');
  const garageDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const carTint = carConfig.tintLevel > 0;

  const started = hud.started;
  const hudRef = useRef(hud);
  const loadingRef = useRef(loading);
  const pcSessionRef = useRef(pcSession);
  const openPanelRef = useRef(openPanel);
  const startViewRef = useRef(startView);
  const pauseViewRef = useRef(pauseView);
  const prevLockedRef = useRef(false);

  hudRef.current = hud;
  loadingRef.current = loading;
  pcSessionRef.current = pcSession;
  openPanelRef.current = openPanel;
  startViewRef.current = startView;
  pauseViewRef.current = pauseView;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SchoolEngine(el, {
      onHudUpdate: (snap) => setHud(snap),
      onJoystickUpdate: (j) => setJoy(j),
      onPointerLockChange: (locked) => {
        const wasLocked = prevLockedRef.current;
        prevLockedRef.current = locked;
        setPointerLocked(locked);
        if (locked) {
          setOpenPanel('none');
          return;
        }
        // When user presses Esc to exit pointer lock during active gameplay, open the Pause Menu
        const curHud = hudRef.current;
        if (
          wasLocked &&
          curHud.started &&
          !curHud.paused &&
          !curHud.buffetOpen &&
          !curHud.libraryShelfOpen &&
          !curHud.bookReaderOpen &&
          !curHud.seatedReading &&
          !curHud.busy &&
          !pcSessionRef.current &&
          !loadingRef.current.active &&
          openPanelRef.current === 'none'
        ) {
          setPauseView('menu');
          engineRef.current?.setPaused(true);
        }
      },
      onSettingsChange: (next) => setSettings(next),
      onPcSessionChange: (session) => {
        if (session) setOpenPanel('none');
        setPcSession(session);
      },
      onLoadingChange: (next) => {
        setLoading(next);
        if (next.active) setOpenPanel('none');
      },
      onError: (msg) => setErrorMsg(msg),
    });
    engineRef.current = engine;
    // Test hook for automated screenshots only: needs ?kcdebug in the address.
    if (window.location.search.includes('kcdebug')) Object.assign(window, { __kc: engine, __kcSpots: SPOTS, __THREE: THREE_DEBUG, __kcClock: gameClock });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyH' && !e.repeat && hudRef.current.started && !hudRef.current.paused && !pcSessionRef.current) {
        setHudCollapsed((v) => !v);
        setOpenPanel('none');
      } else if (e.code === 'Escape' && !e.repeat) {
        const curHud = hudRef.current;
        if (!curHud.started) {
          if (startViewRef.current !== 'home') setStartView('home');
          return;
        }
        if (
          pcSessionRef.current ||
          curHud.buffetOpen ||
          curHud.libraryShelfOpen ||
          curHud.bookReaderOpen ||
          curHud.seatedReading ||
          curHud.busy ||
          loadingRef.current.active
        ) {
          return;
        }
        if (openPanelRef.current !== 'none') {
          setOpenPanel('none');
          return;
        }
        if (curHud.paused) {
          if (pauseViewRef.current !== 'menu') {
            setPauseView('menu');
          } else {
            engineRef.current?.setPaused(false);
          }
        } else {
          setPauseView('menu');
          engineRef.current?.setPaused(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const requestDesktopPointerLock = () => {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (isTouch) void goLandscape();
    else engineRef.current?.requestPointerLock();
  };

  const handleStartContinue = () => {
    if (loading.active || !loading.ready) return;
    setStartView('home');
    setPauseView('menu');
    setOpenPanel('none');
    engineRef.current?.startWalkthrough();
    requestDesktopPointerLock();
  };

  const handleStartNewGame = () => {
    if (loading.active || !loading.ready) return;
    setStartView('home');
    setPauseView('menu');
    setOpenPanel('none');
    engineRef.current?.startNewGame();
    requestDesktopPointerLock();
  };

  const handleResumeGame = () => {
    setPauseView('menu');
    setOpenPanel('none');
    engineRef.current?.setPaused(false);
    requestDesktopPointerLock();
  };

  const handleReturnToStart = () => {
    setPauseView('menu');
    setStartView('home');
    setMenuScreen('school');
    setOpenPanel('none');
    engineRef.current?.returnToStartMenu();
  };

  const handleSelectSpot = (spot: Spot) => {
    setStartView('home');
    setPauseView('menu');
    setOpenPanel('none');
    engineRef.current?.teleportToSpot(spot);
  };

  const handleUpdateSetting = (partial: Partial<UserSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handleCopyDev = async () => {
    try {
      await navigator.clipboard.writeText(hud.dev.raw);
      setCopiedDev(true);
      window.setTimeout(() => setCopiedDev(false), 1400);
    } catch {
      // Clipboard API may be restricted
    }
  };

  const groupedSpots: Record<Spot['group'], Spot[]> = {
    tuman: TOWN_SPOTS,
    tashqi: SPOTS.filter((s) => s.group === 'tashqi'),
    asosiy: SPOTS.filter((s) => s.group === 'asosiy'),
    bloklar: SPOTS.filter((s) => s.group === 'bloklar'),
  };

  const allNeedsGood =
    hud.needs.hunger >= NEEDS_CONFIG.ALL_GOOD_THRESHOLD &&
    hud.needs.energy >= NEEDS_CONFIG.ALL_GOOD_THRESHOLD &&
    hud.needs.mood >= NEEDS_CONFIG.ALL_GOOD_THRESHOLD &&
    hud.needs.bladder >= NEEDS_CONFIG.ALL_GOOD_THRESHOLD;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#101822] text-white select-none">
      {/* Isolated WebGL canvas container */}
      <div
        ref={mountRef}
        className={`fixed inset-0 w-full h-full ${pointerLocked ? 'cursor-none' : 'cursor-crosshair'}`}
      />

      {/* Gentle edge darkening when energy is below 20 */}
      {started && hud.tiredVignette > 0.01 && (
        <div
          className="fixed inset-0 z-10 pointer-events-none transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at center, transparent 52%, rgba(4, 8, 16, ${hud.tiredVignette.toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* WebGL Error Fallback */}
      {errorMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1722] p-6">
          <div className="max-w-md w-full rounded-xl border border-white/15 bg-[#16202e] p-6 text-center">
            <h2 className="text-lg font-semibold tracking-tight text-white">3D tasvirni ochib bo'lmadi</h2>
            <p className="mt-2 text-sm text-slate-300">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Location & DEV Readout */}
      {started && !errorMsg && (
        <div className="fixed top-4 left-4 z-20 flex flex-col gap-1.5 pointer-events-none">
          <div
            className={`inline-flex items-center gap-2 self-start rounded-lg bg-[#101822]/85 border border-white/12 px-3 py-1.5 text-sm font-medium tracking-tight text-white max-sm:max-w-[calc(100vw-13.5rem)] ${
              hud.vehicle ? 'max-sm:hidden' : ''
            }`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sky-400 shrink-0" aria-hidden="true">
              <path d="M12 22s7-5.6 7-12a7 7 0 1 0-14 0c0 6.4 7 12 7 12Z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <span className="truncate">{hud.location}</span>
          </div>

          {hud.life.activeJob && !pcSession ? (
            <div className="inline-flex items-center gap-2 rounded-lg bg-[#101822]/88 border border-emerald-400/45 px-3 py-1.5 text-xs text-white max-w-[270px]">
              <ClipboardCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-100 truncate">{hud.life.activeJob.title}</span>
                  <span className="font-mono-data text-[10px] text-emerald-300 shrink-0">
                    +{formatSom(hud.life.activeJob.reward)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="truncate">{hud.life.activeJob.stepText}</span>
                  {hud.life.distanceToTarget !== null && (
                    <span className="font-mono-data text-[10px] text-sky-300 shrink-0">
                      {hud.life.distanceToTarget}m
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            hud.activeTask &&
            !pcSession && (
              <div className="inline-flex items-center gap-2 rounded-lg bg-[#101822]/85 border border-sky-400/35 px-3 py-1.5 text-xs text-white max-w-[270px]">
                {hud.activeTask.icon === 'id-card' ? (
                  <CreditCard className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                ) : hud.activeTask.icon === 'book' ? (
                  <BookOpen className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                ) : (
                  <ClipboardList className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-100 truncate">{hud.activeTask.title}</span>
                    <span className="font-mono-data text-[10px] text-sky-300/85 shrink-0">
                      {hud.activeTask.completedToday}/{hud.activeTask.totalToday}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                    <span className="truncate">{hud.activeTask.stepText}</span>
                    {hud.life.distanceToTarget !== null && (
                      <span className="font-mono-data text-[10px] text-sky-300 shrink-0">
                        {hud.life.distanceToTarget}m
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {hud.devMode && (
            <button
              type="button"
              onClick={handleCopyDev}
              title="DEV koordinatalarni nusxalash"
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-[#101822]/90 border border-amber-400/40 px-3 py-1.5 text-xs font-mono-data text-amber-200 hover:bg-[#1a2636] transition-colors text-left"
            >
              <span className="font-semibold text-amber-400">{hud.dev.code}</span>
              <span className="text-slate-300">{hud.dev.coords}</span>
              <span className="text-slate-400">{hud.dev.heading}</span>
              {copiedDev ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-emerald-400 shrink-0" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400 shrink-0" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          )}

          {/* Hidden F3 Performance Profiler Overlay (only visible when toggled via F3 key) */}
          {hud.perfOverlay && hud.perfStats && (
            <div className="pointer-events-auto mt-1 rounded-lg bg-[#0a1019]/92 border border-emerald-400/35 px-3 py-2 text-[11px] font-mono-data text-slate-200 shadow-2xl space-y-0.5 min-w-[215px]">
              <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-1">
                <span className="font-bold text-emerald-400">F3 · PROFILER</span>
                <span className="text-sky-300 uppercase">{hud.quality}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">FPS</span>
                <span className={hud.perfStats.fps >= 45 ? 'text-emerald-400 font-bold' : hud.perfStats.fps >= 28 ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                  {hud.perfStats.fps} ({hud.perfStats.frameMs} ms)
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Draw calls</span>
                <span>{hud.perfStats.drawCalls}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Triangles</span>
                <span>{hud.perfStats.triangles.toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Textures / Geo</span>
                <span>
                  {hud.perfStats.textures} / {hud.perfStats.geometries}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">GPU VRAM ~</span>
                <span>{hud.perfStats.gpuMemMb} MB</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Render scale</span>
                <span>{hud.perfStats.renderScalePct}%</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Zona / Culling</span>
                <span className="text-sky-200">
                  {hud.perfStats.activeZone} (-{hud.perfStats.culledGroups})
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-white/10">
                <span className="text-slate-400">
                  Kun {hud.clock.dayIndex} · {hud.clock.formatted}
                </span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleDebugTimeSpeed()}
                  title="Vaqtni 10x tezlashtirish (T)"
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                    hud.clock.debug10x
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <FastForward className="w-3 h-3" aria-hidden="true" />
                  <span>{hud.clock.debug10x ? '10x' : '1x'} [T]</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contextual Elevator Floor Selector (appears only when standing inside the Lift) */}
      {started && hud.inElevator && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-[#101822]/92 p-2 shadow-2xl">
          {[3, 2, 1].map((fl) => (
            <button
              key={fl}
              type="button"
              onClick={() => engineRef.current?.goToElevatorFloor(fl)}
              title={`${fl}-qavat`}
              aria-label={`${fl}-qavat`}
              className={`w-11 h-11 rounded-lg font-mono-data text-sm font-bold transition-colors ${
                hud.currentFloor === fl ? 'bg-[#1f53bd] text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {fl}
            </button>
          ))}
        </div>
      )}

      {/* Top-Right Digital Clock + Time-of-Day SVG + 4 Needs SVG Bars + Held Item / Score */}
      {started && !errorMsg && !pcSession && (
        <div className="fixed top-3 right-3 sm:top-4 sm:right-4 z-20 pointer-events-none flex flex-col items-end gap-1.5">
          {/* Compact Clock + Needs Panel (dims & tightens when all 4 needs >= 70) */}
          <div
            className={`flex items-center rounded-xl bg-[#101822]/88 border border-white/12 shadow-xl transition-opacity duration-300 ${
              allNeedsGood
                ? 'opacity-70 gap-2 px-2 py-1 sm:gap-2.5 sm:px-2.5 sm:py-1.5'
                : 'opacity-95 gap-2.5 px-2.5 py-1.5 sm:gap-3 sm:px-3 sm:py-2'
            }`}
          >
            {/* Digital Game Clock + Sun/Sunset/Moon Icon */}
            <div className="flex items-center gap-1.5 pr-2 border-r border-white/12">
              {renderPhaseIcon(hud.clock.minutes)}
              <span className="font-mono-data tabular-nums text-xs sm:text-sm font-semibold text-white tracking-tight">
                {hud.clock.formatted}
              </span>
            </div>

            {/* 4 Icon-Only Need Indicators with thin meter underneath */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {(
                [
                  { key: 'hunger', val: hud.needs.hunger },
                  { key: 'energy', val: hud.needs.energy },
                  { key: 'mood', val: hud.needs.mood },
                  { key: 'bladder', val: hud.needs.bladder },
                ] as const
              ).map((item) => {
                const { icon, bar } = needColorClass(item.val);
                const low = item.val < NEEDS_CONFIG.WARNING_THRESHOLD;
                const iconCls = `w-3.5 h-3.5 sm:w-4 sm:h-4 ${icon} ${low ? 'animate-pulse' : ''}`;
                return (
                  <div key={item.key} className="flex flex-col items-center gap-1">
                    {item.key === 'hunger' && <Utensils className={iconCls} aria-hidden="true" />}
                    {item.key === 'energy' && renderEnergyIcon(item.val, iconCls)}
                    {item.key === 'mood' && <Smile className={iconCls} aria-hidden="true" />}
                    {item.key === 'bladder' && <Droplet className={iconCls} aria-hidden="true" />}
                    <div className="w-4 sm:w-5 h-[3px] rounded-full bg-white/15 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${bar}`}
                        style={{ width: `${Math.max(4, Math.min(100, item.val))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact Wallet + Pocket Smartphone Button (Tab) */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engineRef.current?.togglePhone()}
              title="Hamyon va maqsadlar (Tab)"
              className="flex items-center gap-1.5 rounded-xl bg-[#101822]/88 hover:bg-[#192638] border border-white/12 px-2.5 py-1 text-xs font-mono-data font-semibold text-white shadow-xl transition-colors cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">{formatSom(hud.life.balance)}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePhone()}
              title="Telefon (Tab)"
              aria-label="Telefon va maqsadlar"
              className={`w-8 h-7 rounded-xl border inline-flex items-center justify-center shadow-xl transition-colors cursor-pointer ${
                hud.phoneOpen
                  ? 'bg-[#1f53bd] border-sky-400/60 text-white'
                  : 'bg-[#101822]/88 hover:bg-[#192638] border-white/12 text-sky-300'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Held Item Badge + Basketball Score stacked neatly below */}
          {(hud.heldItem !== null || hud.basketball.nearCourt || hud.basketball.score > 0) && (
            <div className="flex items-center gap-2">
              {hud.heldItem === 'cup' && (
                <div
                  className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#101822]/88 border border-sky-400/40 shadow-xl"
                  aria-label="Qo'ldagi bo'sh stakan"
                >
                  <CupSoda className="w-5 h-5 text-sky-300" aria-hidden="true" />
                </div>
              )}
              {hud.heldItem === 'extinguisher' && (
                <div
                  className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#101822]/88 border border-rose-400/50 shadow-xl"
                  aria-label="Qo'ldagi o't o'chirgich"
                >
                  <FireExtinguisher className="w-5 h-5 text-rose-400" aria-hidden="true" />
                </div>
              )}
              {hud.heldItem === 'book' && (
                <div
                  className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#101822]/88 border border-amber-400/50 shadow-xl"
                  aria-label="Qo'ldagi kitob"
                >
                  <BookOpen className="w-5 h-5 text-amber-300" aria-hidden="true" />
                </div>
              )}
              {hud.heldItem === 'journal' && (
                <div
                  className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#101822]/88 border border-rose-400/50 shadow-xl"
                  aria-label="Qo'ldagi sinf jurnali"
                >
                  <ClipboardList className="w-5 h-5 text-rose-300" aria-hidden="true" />
                </div>
              )}
              {(hud.basketball.nearCourt || hud.basketball.score > 0) && (
                <div className="flex items-center gap-2 rounded-xl bg-[#101822]/88 border border-orange-400/35 px-3 py-1.5 shadow-xl">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-orange-400 shrink-0" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                  </svg>
                  <span className="font-mono-data text-base font-bold text-white tabular-nums">
                    {hud.basketball.score}
                  </span>
                  {hud.basketball.lastPoints > 0 && (
                    <span className="font-mono-data text-xs font-bold text-emerald-400">
                      +{hud.basketball.lastPoints}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Fire Extinguisher Hold-to-Spray Icon Button (Touch & Non-Pointer-Lock friendly) */}
      {started && !errorMsg && !pcSession && !hud.busy && !hud.inElevator && !hud.basketball.holding && hud.heldItem === 'extinguisher' && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2">
          <button
            type="button"
            aria-label="O't o'chirgichni purkash"
            title="Purkash (bosib turing)"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              engineRef.current?.setExtinguisherSpraying(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              e.stopPropagation();
              engineRef.current?.setExtinguisherSpraying(false);
            }}
            onPointerCancel={() => engineRef.current?.setExtinguisherSpraying(false)}
            onPointerLeave={() => {
              if (hud.extinguisherSpraying) engineRef.current?.setExtinguisherSpraying(false);
            }}
            className={`w-13 h-13 flex items-center justify-center rounded-full border-2 text-white shadow-2xl transition-transform cursor-pointer touch-none ${
              hud.extinguisherSpraying
                ? 'bg-rose-500 scale-95 border-white/80'
                : 'bg-rose-600/95 hover:bg-rose-500 border-rose-300/70'
            }`}
          >
            <Wind className="w-6 h-6 text-white" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Stage 5 Icon-Only Basketball Controls (Touch & Non-Pointer-Lock friendly: Pickup / Hold-Shoot / Dribble / Drop) */}
      {started && !errorMsg && !pcSession && !hud.busy && !hud.inElevator && (hud.basketball.holding || hud.basketball.canPickup) && (
        <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2">
          {hud.basketball.holding ? (
            <>
              {/* Hold & Release Shoot Button */}
              <button
                type="button"
                aria-label="Otish"
                title="Otish (bosib turing va qo'yib yuboring)"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.startBasketballCharge();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.releaseBasketballShot();
                }}
                onPointerCancel={() => engineRef.current?.releaseBasketballShot()}
                onPointerLeave={() => {
                  if (hud.basketball.charge > 0) engineRef.current?.releaseBasketballShot();
                }}
                className="w-13 h-13 flex items-center justify-center rounded-full bg-orange-600/95 hover:bg-orange-500 active:scale-95 border-2 border-orange-300/70 text-white shadow-2xl transition-transform cursor-pointer touch-none"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5" />
                  <path d="m6 11 6-6 6 6" />
                  <circle cx="12" cy="18" r="2.2" />
                </svg>
              </button>

              {/* Dribble Button (Q) */}
              <button
                type="button"
                aria-label="Dribling"
                title="Dribling (Q)"
                onClick={() => engineRef.current?.dribbleBasketball()}
                className="w-11 h-11 flex items-center justify-center rounded-full bg-[#101822]/90 hover:bg-white/15 border border-white/20 text-orange-300 shadow-xl transition-colors cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="9" r="5" />
                  <path d="M8 19c2-2 6-2 8 0" />
                  <path d="M12 14v4" />
                </svg>
              </button>

              {/* Drop Ball Button (E) */}
              <button
                type="button"
                aria-label="Tashlash"
                title="Tashlash (E)"
                onClick={() => engineRef.current?.toggleBasketballPickup()}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-[#101822]/85 hover:bg-white/15 border border-white/15 text-slate-300 shadow-lg transition-colors cursor-pointer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14" />
                  <path d="m18 13-6 6-6-6" />
                </svg>
              </button>
            </>
          ) : (
            /* Pickup Basketball Icon Button (Touch/Click) */
            <button
              type="button"
              aria-label="To'pni olish"
              title="To'pni olish (E)"
              onClick={() => engineRef.current?.toggleBasketballPickup()}
              className="w-12 h-12 flex items-center justify-center rounded-full bg-orange-600/90 hover:bg-orange-500 border border-orange-300/60 text-white shadow-2xl transition-colors cursor-pointer"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Pointer-lock subtle center reticle + Stage 5 Circular Shot-Power Gauge (icon-only, zero text!) */}
      {started && !pcSession && !hud.busy && (pointerLocked || hud.basketball.charge > 0) && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none flex items-center justify-center">
          {hud.basketball.charge > 0 && (
            <svg width="52" height="52" viewBox="0 0 52 52" className="absolute -rotate-90" aria-hidden="true">
              <circle cx="26" cy="26" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
              <circle
                cx="26"
                cy="26"
                r="20"
                fill="none"
                stroke={hud.basketball.charge > 0.8 ? '#f97316' : hud.basketball.charge > 0.45 ? '#facc15' : '#4ade80'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 20}
                strokeDashoffset={2 * Math.PI * 20 * (1 - hud.basketball.charge)}
              />
            </svg>
          )}
          {pointerLocked && (
            <div
              className={`rounded-full transition-all duration-150 ${
                hud.interaction
                  ? hud.interaction.disabled
                    ? 'w-2 h-2 bg-slate-300/75 ring-1 ring-white/30'
                    : 'w-2.5 h-2.5 bg-sky-300 ring-2 ring-sky-400/50'
                  : 'w-1.5 h-1.5 bg-white/80 ring-1 ring-black/50'
              }`}
            />
          )}
        </div>
      )}

      {/* Subtle Action Feedback Toast */}
      {started && hud.toast && !pcSession && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="rounded-lg bg-[#101822]/90 border border-sky-400/35 px-3.5 py-1.5 text-xs font-medium text-sky-100 shadow-lg">
            {hud.toast}
          </div>
        </div>
      )}

      {/* NPC Dialogue Subtitle Pill */}
      {started && hud.subtitle && !pcSession && !hud.bookReaderOpen && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-[90vw]">
          <div className="rounded-xl bg-[#0d141e]/92 border border-white/15 px-4 py-2 text-center shadow-2xl">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              {hud.subtitle.speaker}
            </div>
            <div className="text-sm font-medium text-white mt-0.5">{hud.subtitle.text}</div>
          </div>
        </div>
      )}

      {started && isTouchDevice && <RotateHint />}

      {/* Stage 10 Active Vehicle Speedometer & Exit Pill */}
      {started && hud.vehicle && !hud.paused && !pcSession && !hud.phoneOpen && (
        <div
          className={`fixed z-30 flex items-center gap-3 whitespace-nowrap rounded-xl bg-[#0d141f]/85 border border-sky-400/40 pl-4 pr-2 py-1.5 text-white shadow-2xl ${
            hud.vehicle.kind === 'bike' && !isTouchDevice ? 'left-4' : 'left-1/2 -translate-x-1/2'
          } ${
            !isTouchDevice ? 'bottom-4' : hud.vehicle.kind === 'bike' ? 'top-1 portrait:top-32' : 'bottom-4 portrait:bottom-auto portrait:top-32'
          }`}
        >
          {hud.vehicle.kind === 'bike' ? (
            <Bike className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
          ) : (
            <Car className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/85 leading-none">
              {hud.vehicle.name}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="font-mono-data text-lg font-bold tabular-nums leading-none">
                {hud.vehicle.speedKmh}
              </span>
              <span className="text-[10px] text-slate-300">km/soat</span>
            </div>
          </div>
          {hud.vehicle.gear && (
            <div className="flex items-center gap-2" title="Uzatma">
              <span
                className={`w-6 text-center font-mono-data text-lg font-bold leading-none ${
                  hud.vehicle.handbrake ? 'text-amber-300' : 'text-sky-200'
                }`}
              >
                {hud.vehicle.gear}
              </span>
              <span className="relative block w-14 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <span
                  className={`absolute inset-y-0 left-0 w-full origin-left ${
                    (hud.vehicle.revs ?? 0) > 0.9 ? 'bg-rose-400' : 'bg-sky-300'
                  }`}
                  style={{ transform: `scaleX(${Math.min(1, hud.vehicle.revs ?? 0)})` }}
                />
              </span>
            </div>
          )}
          <span
            title="Svetofor"
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              hud.vehicle.lightState === 'green'
                ? 'bg-emerald-400'
                : hud.vehicle.lightState === 'yellow'
                  ? 'bg-amber-400'
                  : 'bg-rose-500'
            }`}
          />
          {hud.vehicle.kind === 'bike' && !isTouchDevice && (
            <button
              type="button"
              onClick={() => engineRef.current?.ringBell()}
              aria-label="Qo‘ng‘iroq"
              title="Qo‘ng‘iroq (Q)"
              className="inline-flex items-center gap-1.5 h-10 rounded-lg bg-white/10 hover:bg-white/20 px-3 text-xs font-semibold text-white cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Q</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => engineRef.current?.exitVehicle()}
            aria-label="Tushish"
            title="Tushish (E)"
            className="inline-flex items-center gap-1.5 h-10 rounded-lg bg-white/10 hover:bg-white/20 px-3 text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {!isTouchDevice && <span>E</span>}
          </button>
          <button
            type="button"
            title="Pauza (Esc)"
            aria-label="Pauza"
            onClick={() => {
              setPauseView('menu');
              setOpenPanel('none');
              engineRef.current?.setPaused(true);
            }}
            className="-ml-1 w-10 h-10 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Pause className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Touch driving pads: steering bottom-left, pedals bottom-right */}
      {started && hud.vehicle && isTouchDevice && !hud.paused && !pcSession && !hud.phoneOpen && (
        <DrivePads
          car={hud.vehicle.kind === 'car'}
          onDrive={(...input) => engineRef.current?.setTouchDrive(...input)}
          onBell={() => engineRef.current?.ringBell()}
        />
      )}

      {/* Contextual Icon-Only Action Prompt ([E] + Lucide SVG icon) */}
      {started && hud.interaction && !pcSession && !hud.busy && openPanel === 'none' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            aria-label={hud.interaction.action}
            title={hud.interaction.action}
            onClick={() => engineRef.current?.triggerInteraction()}
            className={`flex items-center gap-2 rounded-xl bg-[#101822]/92 border px-2.5 py-2 text-white shadow-2xl transition-all ${
              hud.interaction.disabled
                ? 'opacity-45 border-white/10 cursor-not-allowed'
                : 'border-white/20 hover:border-sky-400/70 active:scale-95 cursor-pointer'
            }`}
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#1f53bd] font-mono-data text-xs font-bold text-white shrink-0">
              E
            </span>
            {renderInteractionIcon(hud.interaction.icon, hud.interaction.state)}
          </button>
        </div>
      )}

      {/* Fullscreen INFIOS Desktop when sitting at a school PC */}
      {pcSession && (
        <SchoolPcModal
          session={pcSession}
          onStandUp={(shutdown = false) => {
            engineRef.current?.exitPc(shutdown);
          }}
          onTeleport={(spot) => {
            engineRef.current?.teleportToSpot(spot);
          }}
        />
      )}

      {/* Touch Virtual Joystick (Left half) */}
      {started && joy.active && (
        <div
          className="fixed z-20 pointer-events-none"
          style={{ left: joy.ox - 52, top: joy.oy - 52 }}
        >
          <div className="w-[104px] h-[104px] rounded-full border-2 border-white/35 bg-[#101822]/45 relative">
            <div
              className="w-11 h-11 rounded-full bg-white/85 absolute left-1/2 top-1/2"
              style={{
                transform: `translate(calc(-50% + ${joy.dx}px), calc(-50% + ${joy.dy}px))`,
              }}
            />
          </div>
        </div>
      )}

      {/* Spots Popover (from HUD Dock) */}
      {started && !hud.paused && !hudCollapsed && openPanel === 'spots' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,440px)] max-h-[62vh] overflow-y-auto rounded-xl border border-white/15 bg-[#101822]/96 p-3.5 shadow-2xl">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Manzillar</span>
            <button
              type="button"
              onClick={() => setOpenPanel('none')}
              aria-label="Yopish"
              className="w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mb-3 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setMapMode('school');
                setOpenPanel('none');
              }}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hud.mapMode === 'school'
                  ? 'bg-[#1f53bd] text-white'
                  : 'bg-white/8 text-slate-300 hover:bg-white/15'
              }`}
            >
              Kasbi maktabi
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setMapMode('kasbi');
                setOpenPanel('none');
              }}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hud.mapMode === 'kasbi'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white/8 text-slate-300 hover:bg-white/15'
              }`}
            >
              Kasbi tumani
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setMapMode('highway');
                setOpenPanel('none');
              }}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hud.mapMode === 'highway'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/8 text-slate-300 hover:bg-white/15'
              }`}
            >
              Magistral
            </button>
          </div>
          {hud.mapMode === 'kasbi' && (
            <p className="mb-3 text-[11px] text-slate-400">
              Xarita:{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
                © OpenStreetMap
              </a>
              , Overture Maps
            </p>
          )}

          <div className="space-y-3">
            {(['tuman', 'tashqi', 'asosiy', 'bloklar'] as const).map((groupKey) => (
              <div key={groupKey}>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                  {GROUP_LABELS[groupKey]}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {groupedSpots[groupKey].map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => handleSelectSpot(spot)}
                      className="text-left px-2.5 py-2 rounded-lg bg-white/6 hover:bg-[#1f53bd] text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Settings Popover (from HUD Dock) */}
      {started && !hud.paused && !hudCollapsed && openPanel === 'settings' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,340px)] max-h-[70vh] overflow-y-auto rounded-xl border border-white/15 bg-[#101822]/96 p-4 shadow-2xl space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Sozlamalar</span>
            <button
              type="button"
              onClick={() => setOpenPanel('none')}
              aria-label="Yopish"
              className="w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1.5">Tasvir sifati</div>
              <div className="grid grid-cols-3 gap-1">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = settings.quality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUpdateSetting({ quality: opt.id })}
                      className={`py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                <User className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                <span>O'yinchi</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {GENDER_OPTIONS.map((opt) => {
                  const active = settings.playerGender === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUpdateSetting({ playerGender: opt.id })}
                      className={`py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Yuklash masofasi</span>
                <span className="font-mono-data tabular-nums text-slate-200">{settings.chunkDistance.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.4"
                step="0.1"
                value={settings.chunkDistance}
                onChange={(e) => handleUpdateSetting({ chunkDistance: Number(e.target.value) })}
                className="w-full accent-[#1f53bd] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Ko'rish burchagi (FOV)</span>
                <span className="font-mono-data tabular-nums text-slate-200">{settings.fov}°</span>
              </div>
              <input
                type="range"
                min="55"
                max="85"
                step="1"
                value={settings.fov}
                onChange={(e) => handleUpdateSetting({ fov: Number(e.target.value) })}
                className="w-full accent-[#1f53bd] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Sichqoncha sezgirligi</span>
                <span className="font-mono-data tabular-nums text-slate-200">{settings.sensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.4"
                max="2.2"
                step="0.1"
                value={settings.sensitivity}
                onChange={(e) => handleUpdateSetting({ sensitivity: Number(e.target.value) })}
                className="w-full accent-[#1f53bd] cursor-pointer"
              />
            </div>

            <div className="space-y-2 pt-0.5">
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span className="flex items-center gap-2">
                  <SunDim className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>Soyalar</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.shadows}
                  onChange={(e) => handleUpdateSetting({ shadows: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                  <span>Shader effektlari</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.shaderEffects}
                  onChange={(e) => handleUpdateSetting({ shaderEffects: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span>Y o'qini teskari qilish</span>
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => handleUpdateSetting({ invertY: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span>Qadam tebranishi</span>
                <input
                  type="checkbox"
                  checked={settings.headBob}
                  onChange={(e) => handleUpdateSetting({ headBob: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  <span>Tovushlar</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.sound}
                  onChange={(e) => handleUpdateSetting({ sound: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-300" aria-hidden="true" />
                  <span>O'quvchi va o'qituvchilar</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.showNpcs}
                  onChange={(e) => handleUpdateSetting({ showNpcs: e.target.checked })}
                  className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.startNewDay();
                  setOpenPanel('none');
                }}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-lg bg-white/8 hover:bg-[#1f53bd] text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Yangi kun boshlash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seated reading rest controls */}
      {started && hud.seatedReading && !hud.bookReaderOpen && !hud.libraryShelfOpen && !hud.paused && !pcSession && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
          {hud.heldItem === 'book' && hud.heldBookId ? (
            <button
              type="button"
              onClick={() => engineRef.current?.openHeldBookReader()}
              className="flex items-center gap-2 rounded-xl border border-amber-300/40 bg-[#101822]/92 hover:bg-amber-600/80 px-4 py-2 text-xs font-semibold text-white shadow-xl transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>O&apos;qish</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => engineRef.current?.openLibraryShelf(-1)}
              className="flex items-center gap-2 rounded-xl border border-amber-300/40 bg-[#101822]/92 hover:bg-amber-600/80 px-4 py-2 text-xs font-semibold text-white shadow-xl transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>Kitoblar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => engineRef.current?.standUpFromReading()}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#101822]/92 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white shadow-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-slate-300" aria-hidden="true" />
            <span>Turish [E]</span>
          </button>
        </div>
      )}

      {/* Library Shelf Book Picker */}
      {started && hud.libraryShelfOpen && !pcSession && (
        <LibraryShelfPicker
          open={hud.libraryShelfOpen}
          shelfIndex={hud.libraryShelfIndex}
          selectedBookId={hud.heldBookId}
          onSelectBook={(book) => engineRef.current?.selectLibraryBook(book.id)}
          onClose={() => engineRef.current?.closeLibraryShelf()}
        />
      )}

      {/* Digital Book Reader Spread */}
      {started && hud.bookReaderOpen && hud.heldBookId && !pcSession && (
        <BookReader
          open={hud.bookReaderOpen}
          bookId={hud.heldBookId}
          bellAlert={hud.readerBellAlert}
          onPageTurn={(totalPages) => engineRef.current?.onBookPageTurn(totalPages)}
          onClose={() => engineRef.current?.closeBookReader()}
        />
      )}

      {/* Stage 9 Pocket Smartphone (Wallet, Jobs, Goals/Shop, Grades) */}
      {started && hud.phoneOpen && !pcSession && !hud.bookReaderOpen && (
        <LifePhoneModal
          life={hud.life}
          clockFormatted={hud.clock.formatted}
          dayIndex={hud.clock.dayIndex}
          energy={hud.needs.energy}
          onClose={() => engineRef.current?.closePhone()}
          onStartJob={(id) => engineRef.current?.startJob(id)}
          onCancelJob={() => engineRef.current?.cancelJob()}
          onBuyItem={(id) => engineRef.current?.buyShopItem(id)}
          onOpenQuiz={() => engineRef.current?.openLessonQuiz()}
        />
      )}

      {/* Stage 9 3-Question Lesson Quiz */}
      {started && hud.quizSubject && !pcSession && (
        <LessonQuizModal
          subject={hud.quizSubject}
          onSubmit={(subject, correct) => engineRef.current?.submitLessonQuiz(subject, correct)}
          onClose={() => engineRef.current?.closeLessonQuiz()}
        />
      )}

      {/* Stage 9 End-of-Day Summary */}
      {started && hud.daySummaryOpen && !pcSession && (
        <DaySummaryModal
          dayIndex={hud.clock.dayIndex}
          life={hud.life}
          onConfirmSleep={() => engineRef.current?.confirmSleepNextDay()}
          onCancel={() => engineRef.current?.closeDaySummary()}
        />
      )}

      {/* Sleep / Go-Home Fullscreen Fade Transition */}
      {hud.sleepFadeOpacity > 0.005 && (
        <div
          className="fixed inset-0 z-50 pointer-events-none bg-black"
          style={{ opacity: hud.sleepFadeOpacity }}
        />
      )}

      {/* Toilet Blackout Overlay (centered small clock icon only) */}
      {hud.toiletFadeOpacity > 0.005 && (
        <div
          className="fixed inset-0 z-50 pointer-events-none bg-black flex items-center justify-center"
          style={{ opacity: hud.toiletFadeOpacity }}
        >
          {hud.toiletBlackoutActive && <Clock className="w-8 h-8 text-white/85 animate-pulse" aria-hidden="true" />}
        </div>
      )}

      {/* Bottom-Center Icon-Only Collapsible HUD Dock */}
      {started && !hud.paused && !errorMsg && !pcSession && !hud.busy && !hud.vehicle && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#101822]/90 p-1.5 shadow-2xl">
          {!hudCollapsed ? (
            <>
              {/* Pause Menu (Esc) */}
              <button
                type="button"
                title="Pauza (Esc)"
                aria-label="Pauza"
                onClick={() => {
                  setPauseView('menu');
                  setOpenPanel('none');
                  engineRef.current?.setPaused(true);
                }}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Pause className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="w-px h-6 bg-white/15 mx-0.5" />

              {/* Spots Menu */}
              <button
                type="button"
                title="Manzillar"
                aria-label="Manzillar"
                onClick={() => setOpenPanel((p) => (p === 'spots' ? 'none' : 'spots'))}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  openPanel === 'spots' ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                  <line x1="9" y1="3" x2="9" y2="18" />
                  <line x1="15" y1="6" x2="15" y2="21" />
                </svg>
              </button>

              {/* Jump */}
              <button
                type="button"
                title="Sakrash (Space)"
                aria-label="Sakrash"
                onClick={() => engineRef.current?.triggerJump()}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 active:bg-[#1f53bd] transition-colors cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5" />
                  <path d="m6 11 6-6 6 6" />
                  <path d="M5 20h14" />
                </svg>
              </button>

              {/* Run Toggle */}
              <button
                type="button"
                title="Yugurish (Shift / R)"
                aria-label="Yugurish"
                onClick={() => engineRef.current?.toggleRun()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  hud.run ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M13 4v4l4 2" />
                  <path d="m7 21 3-6 4 2 2 4" />
                  <path d="m9 11 4-3 2 3-4 4" />
                  <circle cx="15" cy="4" r="1.5" />
                </svg>
              </button>

              {/* Fly Toggle */}
              <button
                type="button"
                title="Uchish (F)"
                aria-label="Uchish"
                onClick={() => engineRef.current?.toggleFly()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  hud.fly ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4Z" />
                </svg>
              </button>

              {/* Settings */}
              <button
                type="button"
                title="Sozlamalar"
                aria-label="Sozlamalar"
                onClick={() => setOpenPanel((p) => (p === 'settings' ? 'none' : 'settings'))}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  openPanel === 'settings' ? 'bg-[#1f53bd] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="2" y1="14" x2="6" y2="14" />
                  <line x1="10" y1="8" x2="14" y2="8" />
                  <line x1="18" y1="16" x2="22" y2="16" />
                </svg>
              </button>

              {/* DEV Zones Toggle */}
              <button
                type="button"
                title="DEV zonalar (B)"
                aria-label="DEV zonalar"
                onClick={() => engineRef.current?.toggleDevMode()}
                className={`w-11 h-11 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  hud.devMode ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </button>

              <div className="w-px h-6 bg-white/15 mx-0.5" />

              {/* Collapse HUD */}
              <button
                type="button"
                title="Panelni yashirish (H)"
                aria-label="Panelni yashirish"
                onClick={() => {
                  setHudCollapsed(true);
                  setOpenPanel('none');
                }}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </>
          ) : (
            <button
              type="button"
              title="Panelni ochish (H)"
              aria-label="Panelni ochish"
              onClick={() => setHudCollapsed(false)}
              className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m18 15-6-6-6 6" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Minecraft-Style Esc Pause Menu */}
      {started && hud.paused && !pcSession && !hud.buffetOpen && !hud.libraryShelfOpen && !hud.bookReaderOpen && !loading.active && !errorMsg && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070b12]/72">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0d1520]/96 p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                {pauseView !== 'menu' && (
                  <button
                    type="button"
                    aria-label="Orqaga"
                    onClick={() => setPauseView('menu')}
                    className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <div>
                  <h2 className="text-base font-bold tracking-tight text-white">
                    {pauseView === 'menu' ? "O'yin pauzada" : pauseView === 'spots' ? 'Manzillar' : 'Sozlamalar'}
                  </h2>
                  <div className="text-[11px] font-mono-data tabular-nums text-slate-400">
                    Kun {hud.clock.dayIndex} · {hud.clock.formatted} · {hud.location}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="O'yinga qaytish"
                onClick={handleResumeGame}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {pauseView === 'menu' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleResumeGame}
                  className="w-full h-12 flex items-center justify-center gap-2.5 rounded-xl bg-[#1f53bd] hover:bg-[#2563eb] text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>O'yinga qaytish</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPauseView('spots')}
                    className="h-11 flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                    <span>Manzillar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPauseView('settings')}
                    className="h-11 flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>Sozlamalar</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.setMapMode('school');
                      handleResumeGame();
                    }}
                    className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      hud.mapMode === 'school'
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                        : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    Kasbi maktabi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.setMapMode('kasbi');
                      handleResumeGame();
                    }}
                    className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      hud.mapMode === 'kasbi'
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                        : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    Kasbi tumani
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.setMapMode('highway');
                      handleResumeGame();
                    }}
                    className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      hud.mapMode === 'highway'
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    Magistral
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMenuScreen('garage');
                    setStartView('home');
                    engineRef.current?.openGarage();
                  }}
                  className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-semibold text-sky-100 transition-colors cursor-pointer"
                >
                  <Car className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>Garaj · Mashina va kraska</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.startNewDay()}
                  className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/12 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                  <span>Yangi kun boshlash</span>
                </button>

                <button
                  type="button"
                  onClick={handleReturnToStart}
                  className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Bosh sahifaga chiqish</span>
                </button>
              </div>
            )}

            {pauseView === 'spots' && (
              <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
                {(['tuman', 'tashqi', 'asosiy', 'bloklar'] as const).map((groupKey) => (
                  <div key={groupKey}>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                      {GROUP_LABELS[groupKey]}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {groupedSpots[groupKey].map((spot) => (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => handleSelectSpot(spot)}
                          className="text-left px-2.5 py-2.5 rounded-lg bg-white/6 hover:bg-[#1f53bd] text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                        >
                          {spot.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pauseView === 'settings' && (
              <div className="max-h-[58vh] overflow-y-auto space-y-3.5 pr-1">
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">Tasvir sifati</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUALITY_OPTIONS.map((opt) => {
                      const active = settings.quality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateSetting({ quality: opt.id })}
                          className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                    <User className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>O'yinchi</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {GENDER_OPTIONS.map((opt) => {
                      const active = settings.playerGender === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateSetting({ playerGender: opt.id })}
                          className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Yuklash masofasi</span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.chunkDistance.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.6"
                    max="1.4"
                    step="0.1"
                    value={settings.chunkDistance}
                    onChange={(e) => handleUpdateSetting({ chunkDistance: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                      <span>Ko'rish burchagi (FOV)</span>
                    </span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.fov}°</span>
                  </div>
                  <input
                    type="range"
                    min="55"
                    max="85"
                    step="1"
                    value={settings.fov}
                    onChange={(e) => handleUpdateSetting({ fov: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Sichqoncha sezgirligi</span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.sensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="2.2"
                    step="0.1"
                    value={settings.sensitivity}
                    onChange={(e) => handleUpdateSetting({ sensitivity: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div className="space-y-2.5 pt-1 border-t border-white/10">
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <SunDim className="w-4 h-4 text-amber-300" aria-hidden="true" />
                      <span>Soyalar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.shadows}
                      onChange={(e) => handleUpdateSetting({ shadows: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>Shader effektlari</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.shaderEffects}
                      onChange={(e) => handleUpdateSetting({ shaderEffects: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Y o'qini teskari qilish</span>
                    <input
                      type="checkbox"
                      checked={settings.invertY}
                      onChange={(e) => handleUpdateSetting({ invertY: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Qadam tebranishi</span>
                    <input
                      type="checkbox"
                      checked={settings.headBob}
                      onChange={(e) => handleUpdateSetting({ headBob: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                      <span>Tovushlar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.sound}
                      onChange={(e) => handleUpdateSetting({ sound: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>O'quvchi va o'qituvchilar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.showNpcs}
                      onChange={(e) => handleUpdateSetting({ showNpcs: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quality-Switch Asset Preload Overlay (when user changes quality after entering) */}
      {started && loading.active && !errorMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#0b121c]/82">
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#101822]/96 px-6 py-5 shadow-2xl">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">{loading.stage}</span>
              <span className="font-mono-data tabular-nums font-semibold text-sky-400">
                {loading.percent}%
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-sky-400 transition-[width] duration-200 ease-out"
                style={{ width: `${Math.max(4, Math.min(100, loading.percent))}%` }}
              />
            </div>
            {loading.detail && (
              <div className="mt-2 text-right font-mono-data text-[11px] text-slate-400 tabular-nums">
                {loading.detail}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bosh sahifa: school start menu over a slow fly-around of the school; the 3D garage opens from it */}
      {!started && !errorMsg && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-between p-4 sm:p-6 select-none"
          onPointerDown={(e) => {
            if (menuScreen !== 'garage') return;
            if ((e.target as HTMLElement).closest('button, input, label, [data-garage-ui="true"]')) return;
            garageDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!garageDragRef.current.active) return;
            const dx = e.clientX - garageDragRef.current.lastX;
            const dy = e.clientY - garageDragRef.current.lastY;
            garageDragRef.current.lastX = e.clientX;
            garageDragRef.current.lastY = e.clientY;
            engineRef.current?.addShowroomDragYaw(dx * 0.008);
            if (Math.abs(dy) > 0) {
              const nextH = Math.max(0.08, Math.min(1.0, cameraHeight + dy * 0.003));
              setCameraHeight(nextH);
              engineRef.current?.addShowroomDragPitch(dy * 0.003);
            }
          }}
          onPointerUp={() => {
            garageDragRef.current.active = false;
          }}
          onPointerCancel={() => {
            garageDragRef.current.active = false;
          }}
        >
          {/* Top Bar: Minimal Brand Title + Quality/Settings controls */}
          <div className="flex items-start justify-between gap-4 pointer-events-none">
            {menuScreen === 'garage' ? (
            <div className="pointer-events-auto">
              <div data-garage-ui="true" className="flex items-start gap-3 rounded-2xl border border-white/12 bg-[#0d1520]/82 px-3 py-2.5 shadow-2xl backdrop-blur-md">
                <button
                  type="button"
                  aria-label="Maktabga qaytish"
                  title="Maktabga qaytish"
                  onClick={() => {
                    setGaragePanelOpen(false);
                    setStartView('home');
                    setMenuScreen('school');
                    engineRef.current?.closeGarage();
                  }}
                  className="mt-0.5 w-9 h-9 shrink-0 rounded-xl bg-white/8 hover:bg-white/16 text-slate-100 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <div>
                <div className="text-[11px] font-medium text-sky-400">
                  Garaj
                </div>
                <div className="mt-0.5 flex items-baseline gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                    {SHOWROOM_CARS.find((c) => c.id === selectedCar)?.label}
                  </h1>
                  <span className="text-xs font-medium text-slate-300">
                    {SHOWROOM_CARS.find((c) => c.id === selectedCar)?.tag}
                  </span>
                </div>
                </div>
              </div>
              {startView === 'home' && (
                <GarageSpecsStrip modelId={selectedCar} />
              )}
            </div>
            ) : (
              <div />
            )}

            <div data-garage-ui="true" className="pointer-events-auto flex items-center gap-2">
              {startView !== 'home' ? (
                <button
                  type="button"
                  onClick={() => setStartView('home')}
                  className="h-10 px-3.5 flex items-center gap-1.5 rounded-xl border border-white/14 bg-[#0d1520]/88 hover:bg-[#162235] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Orqaga</span>
                </button>
              ) : (
                <>
                  <div className="hidden sm:flex items-center gap-1 rounded-xl border border-white/12 bg-[#0d1520]/82 p-1 backdrop-blur-md">
                    {QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleUpdateSetting({ quality: opt.id })}
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          settings.quality === opt.id
                            ? 'bg-[#1f53bd] text-white'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {menuScreen === 'garage' && (
                  <button
                    type="button"
                    aria-pressed={garagePanelOpen}
                    onClick={() => setGaragePanelOpen((v) => !v)}
                    className={`h-10 px-3 flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      garagePanelOpen
                        ? 'border-sky-400 bg-[#1f53bd] text-white'
                        : 'border-white/12 bg-[#0d1520]/82 hover:bg-[#162235] text-slate-100'
                    }`}
                  >
                    <Wrench className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Sozlash</span>
                  </button>
                  )}
                  <button
                    type="button"
                    disabled={loading.active || !loading.ready}
                    onClick={() => setStartView('spots')}
                    className="h-10 px-3 flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#0d1520]/82 hover:bg-[#162235] text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <MapPin className="w-4 h-4 text-sky-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Manzillar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStartView('settings')}
                    className="h-10 px-3 flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#0d1520]/82 hover:bg-[#162235] text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-amber-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Sozlamalar</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Center area: open canvas for 360° dragging + optional right-side GaragePanel */}
          {menuScreen === 'garage' && startView === 'home' && (
            <div className="flex-1 flex items-end justify-end relative pointer-events-none py-2">
              <div className="w-full flex items-end justify-center pointer-events-none">
                <div className="text-[11px] text-slate-400/80 tracking-wide">
                  {cameraPreset === 'interior'
                    ? 'Salon ichida chapga-o‘ngga suring'
                    : 'Aylantirish va balandlik uchun suring'}
                </div>
              </div>
              <div className="absolute right-0 top-1/2 -translate-y-1/2 z-10">
                <GaragePanel
                  open={garagePanelOpen}
                  onClose={() => setGaragePanelOpen(false)}
                  selectedCar={selectedCar}
                  selectedPaint={selectedPaint}
                  config={carConfig}
                  cameraPreset={cameraPreset}
                  cameraHeight={cameraHeight}
                  env={garageEnv}
                  savedBuilds={savedBuilds}
                  onChangeConfig={(next) => {
                    setCarConfig(next);
                    engineRef.current?.setGarageConfig(next);
                  }}
                  onChangeCamera={(preset) => {
                    setCameraPreset(preset);
                    engineRef.current?.setGarageCamera(preset);
                  }}
                  onChangeHeight={(norm) => {
                    setCameraHeight(norm);
                    engineRef.current?.setGarageHeight(norm);
                  }}
                  onChangeEnv={(next) => {
                    setGarageEnv(next);
                    engineRef.current?.setGarageEnvironment(next);
                  }}
                  onSaveBuild={(name) => {
                    const next: SavedGarageBuild[] = [
                      {
                        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        name,
                        modelId: selectedCar,
                        colorHex: selectedPaint,
                        config: { ...carConfig },
                        favorite: false,
                        createdAt: Date.now(),
                      },
                      ...savedBuilds,
                    ];
                    setSavedBuilds(next);
                    persistSavedBuilds(next);
                  }}
                  onLoadBuild={(b) => {
                    setSelectedCar(b.modelId);
                    setSelectedPaint(b.colorHex);
                    setCarConfig({ ...b.config });
                    engineRef.current?.setGarageCar(b.modelId, b.colorHex);
                    engineRef.current?.setGarageConfig(b.config);
                  }}
                  onToggleFavorite={(id) => {
                    const next = savedBuilds.map((b) =>
                      b.id === id ? { ...b, favorite: !b.favorite } : b,
                    );
                    setSavedBuilds(next);
                    persistSavedBuilds(next);
                  }}
                  onDeleteBuild={(id) => {
                    const next = savedBuilds.filter((b) => b.id !== id);
                    setSavedBuilds(next);
                    persistSavedBuilds(next);
                  }}
                />
              </div>
            </div>
          )}

          {/* School start menu: the school itself is the backdrop (slow camera fly-around) */}
          {menuScreen === 'school' && startView === 'home' && (
            <div className="flex-1 flex items-end pointer-events-none">
              <div
                data-garage-ui="true"
                className="pointer-events-auto w-full max-w-[380px] rounded-2xl border border-white/14 bg-[#0d1520]/84 p-5 shadow-2xl backdrop-blur-md"
              >
                <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-400">Kasbi tumani</div>
                <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Kasbi-city</h1>
                <p className="mt-1 text-sm text-slate-300">Maktab, darslar va tuman hayoti</p>

                {loading.active && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate pr-2">{loading.stage}</span>
                      <span className="font-mono-data tabular-nums text-sky-300">{loading.percent}%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-400 transition-[width] duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, loading.percent))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    disabled={loading.active || !loading.ready}
                    onClick={handleStartContinue}
                    className={`w-full h-12 flex items-center justify-center gap-2 rounded-xl font-bold text-sm tracking-wide transition-colors ${
                      loading.active || !loading.ready
                        ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                        : 'bg-[#1f53bd] hover:bg-[#2563eb] active:bg-[#1a449b] text-white cursor-pointer shadow-lg shadow-blue-900/40'
                    }`}
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {loading.active || !loading.ready ? 'Yuklanmoqda...' : hud.hasSave ? 'Davom etish' : "O'ynash"}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    {hud.hasSave && (
                      <button
                        type="button"
                        disabled={loading.active || !loading.ready}
                        onClick={handleStartNewGame}
                        className="flex-1 h-11 flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0 text-slate-300" aria-hidden="true" />
                        <span>Yangi o'yin</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Garaj"
                      title="Garaj"
                      onClick={() => {
                        setMenuScreen('garage');
                        engineRef.current?.openGarage();
                      }}
                      className={`${hud.hasSave ? 'w-11' : 'flex-1'} h-11 flex items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/12 hover:bg-sky-500/25 text-sky-200 transition-colors cursor-pointer`}
                    >
                      <Car className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Kasbi tumani"
                      title="Kasbi tumani"
                      disabled={loading.active || !loading.ready}
                      onClick={() => {
                        engineRef.current?.launchWithMap('kasbi');
                        requestDesktopPointerLock();
                      }}
                      className={`${hud.hasSave ? 'w-11' : 'flex-1'} h-11 flex items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/12 hover:bg-amber-500/25 text-amber-200 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <MapPin className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Magistral shahar"
                      title="Magistral shahar"
                      disabled={loading.active || !loading.ready}
                      onClick={() => {
                        engineRef.current?.launchWithMap('highway');
                        requestDesktopPointerLock();
                      }}
                      className={`${hud.hasSave ? 'w-11' : 'flex-1'} h-11 flex items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/12 hover:bg-emerald-500/25 text-emerald-200 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <Route className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Garage Controls Bar (Cars + Paint Kraska + O'ynash button) */}
          {menuScreen === 'garage' && startView === 'home' && (
            <div
              data-garage-ui="true"
              className="w-full max-w-5xl mx-auto rounded-2xl border border-white/14 bg-[#0d1520]/88 p-3 sm:p-4 shadow-2xl backdrop-blur-md space-y-3"
            >
              {/* Model Switcher Row */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {SHOWROOM_CARS.map((car) => {
                  const active = selectedCar === car.id;
                  return (
                    <button
                      key={car.id}
                      type="button"
                      onClick={() => {
                        setSelectedCar(car.id);
                        engineRef.current?.setGarageCar(car.id, selectedPaint);
                      }}
                      className={`h-11 rounded-xl border px-2 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/25 text-white'
                          : 'border-white/10 bg-white/5 hover:bg-white/12 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{car.label}</span>
                      <span className="text-[10px] text-slate-400 leading-tight">{car.tag}</span>
                    </button>
                  );
                })}
              </div>

              {/* Paint Swatches (Kraska) + O'ynash Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-white/10">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                    Kraska
                  </span>
                  {SHOWROOM_PAINTS.map((p) => {
                    const active = selectedPaint === p.hex;
                    return (
                      <button
                        key={p.hex}
                        type="button"
                        title={p.name}
                        aria-label={p.name}
                        onClick={() => {
                          setSelectedPaint(p.hex);
                          engineRef.current?.setGaragePaint(p.hex);
                        }}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          active ? 'border-sky-400 scale-115 shadow-lg' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: p.css }}
                      />
                    );
                  })}
                  <span className="hidden sm:inline-block w-px h-5 bg-white/15 mx-1.5" aria-hidden="true" />
                  <button
                    type="button"
                    aria-pressed={carTint}
                    onClick={() => {
                      const next: CarCustomConfig = {
                        ...carConfig,
                        tintLevel: carTint ? 0 : 95,
                      };
                      setCarConfig(next);
                      engineRef.current?.setGarageConfig(next);
                    }}
                    className={`h-8 px-3 rounded-lg border text-[11px] font-semibold tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      carTint
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/15 bg-white/5 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    <SunDim className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{carTint ? `Tanirovka: ${carConfig.tintLevel}%` : 'Tanirovka'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {loading.active && (
                    <div className="flex flex-col items-end min-w-[110px]">
                      <span className="text-[10px] font-mono-data text-sky-300 font-semibold">
                        {loading.percent}%
                      </span>
                      <div className="w-24 h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
                        <div
                          className="h-full rounded-full bg-sky-400 transition-[width] duration-200"
                          style={{ width: `${Math.max(4, Math.min(100, loading.percent))}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={loading.active || !loading.ready}
                    onClick={() => {
                      setGaragePanelOpen(false);
                      engineRef.current?.launchWithMap('school');
                      requestDesktopPointerLock();
                    }}
                    className={`h-12 px-7 flex items-center justify-center gap-2 rounded-xl font-bold text-sm tracking-wide transition-colors ${
                      loading.active || !loading.ready
                        ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                        : 'bg-[#1f53bd] hover:bg-[#2563eb] active:bg-[#1a449b] text-white cursor-pointer shadow-lg shadow-blue-900/40'
                    }`}
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{loading.active || !loading.ready ? 'Yuklanmoqda...' : "O'ynash"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Spots or Settings sub-panel centered over dimmed garage */}
          {startView !== 'home' && (
            <div
              data-garage-ui="true"
              className="mx-auto my-auto w-full max-w-[430px] rounded-2xl border border-white/14 bg-[#0d1520]/94 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white">
                  {startView === 'spots' ? 'Manzillar' : 'Sozlamalar'}
                </h2>
                <button
                  type="button"
                  onClick={() => setStartView('home')}
                  className="h-9 px-3 flex items-center gap-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Orqaga</span>
                </button>
              </div>

              {startView === 'spots' && (
              <div className="mt-4 max-h-[56vh] overflow-y-auto space-y-3 pr-1">
                {(['tuman', 'tashqi', 'asosiy', 'bloklar'] as const).map((groupKey) => (
                  <div key={groupKey}>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                      {GROUP_LABELS[groupKey]}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {groupedSpots[groupKey].map((spot) => (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => handleSelectSpot(spot)}
                          className="text-left px-2.5 py-2.5 rounded-lg bg-white/6 hover:bg-[#1f53bd] text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                        >
                          {spot.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {startView === 'settings' && (
              <div className="mt-4 max-h-[58vh] overflow-y-auto space-y-3.5 pr-1">
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">Tasvir sifati</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUALITY_OPTIONS.map((opt) => {
                      const active = settings.quality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateSetting({ quality: opt.id })}
                          className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                    <User className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>O'yinchi</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {GENDER_OPTIONS.map((opt) => {
                      const active = settings.playerGender === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateSetting({ playerGender: opt.id })}
                          className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active ? 'bg-[#1f53bd] text-white' : 'bg-white/6 text-slate-300 hover:bg-white/12'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Yuklash masofasi</span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.chunkDistance.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.6"
                    max="1.4"
                    step="0.1"
                    value={settings.chunkDistance}
                    onChange={(e) => handleUpdateSetting({ chunkDistance: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                      <span>Ko'rish burchagi (FOV)</span>
                    </span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.fov}°</span>
                  </div>
                  <input
                    type="range"
                    min="55"
                    max="85"
                    step="1"
                    value={settings.fov}
                    onChange={(e) => handleUpdateSetting({ fov: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Sichqoncha sezgirligi</span>
                    <span className="font-mono-data tabular-nums text-slate-200">{settings.sensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="2.2"
                    step="0.1"
                    value={settings.sensitivity}
                    onChange={(e) => handleUpdateSetting({ sensitivity: Number(e.target.value) })}
                    className="w-full accent-[#1f53bd] cursor-pointer"
                  />
                </div>

                <div className="space-y-2.5 pt-1 border-t border-white/10">
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <SunDim className="w-4 h-4 text-amber-300" aria-hidden="true" />
                      <span>Soyalar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.shadows}
                      onChange={(e) => handleUpdateSetting({ shadows: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>Shader effektlari</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.shaderEffects}
                      onChange={(e) => handleUpdateSetting({ shaderEffects: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Y o'qini teskari qilish</span>
                    <input
                      type="checkbox"
                      checked={settings.invertY}
                      onChange={(e) => handleUpdateSetting({ invertY: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span>Qadam tebranishi</span>
                    <input
                      type="checkbox"
                      checked={settings.headBob}
                      onChange={(e) => handleUpdateSetting({ headBob: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                      <span>Tovushlar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.sound}
                      onChange={(e) => handleUpdateSetting({ sound: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-300" aria-hidden="true" />
                      <span>O'quvchi va o'qituvchilar</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.showNpcs}
                      onChange={(e) => handleUpdateSetting({ showNpcs: e.target.checked })}
                      className="w-4 h-4 accent-[#1f53bd] cursor-pointer"
                    />
                  </label>
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
