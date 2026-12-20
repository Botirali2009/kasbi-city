import type { NeedsState } from '../sim/needs';
import type { SchedulePhase } from '../sim/schedule';

export type QualityPreset = 'low' | 'medium' | 'high';

export type RoomKind =
  | 'class'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'informatics'
  | 'robotics'
  | 'ielts'
  | 'library'
  | 'medical'
  | 'psychologist'
  | 'teachers'
  | 'server'
  | 'toiletBoys'
  | 'toiletGirls'
  | 'office'
  | 'director'
  | 'store';

export interface Spot {
  id: string;
  label: string;
  group: 'tashqi' | 'asosiy' | 'bloklar';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fly: boolean;
}

export interface RoomInfo {
  id: number;
  f: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  kind: RoomKind;
  name?: string;
}

export interface DevInfo {
  code: string;
  coords: string;
  heading: string;
  raw: string;
}

export type PlayerGender = 'boy' | 'girl';

export interface UserSettings {
  quality: QualityPreset;
  chunkDistance: number;
  fov: number;
  shadows: boolean;
  shaderEffects: boolean;
  sensitivity: number;
  invertY: boolean;
  headBob: boolean;
  sound: boolean;
  playerGender: PlayerGender;
  showNpcs: boolean;
}

export type InteractionKind =
  | 'door'
  | 'stallDoor'
  | 'toilet'
  | 'soap'
  | 'dryer'
  | 'window'
  | 'lightSwitch'
  | 'trashBin'
  | 'faucet'
  | 'cooler'
  | 'pc'
  | 'smartboard'
  | 'stageScreen'
  | 'stageLights'
  | 'basketball'
  | 'locker'
  | 'fireCabinet'
  | 'extinguisher'
  | 'buffet'
  | 'goHome'
  | 'libraryShelf'
  | 'readingSeat';

export type InteractionIconName =
  | 'door-open'
  | 'door-closed'
  | 'lock'
  | 'clock'
  | 'wind'
  | 'wind-off'
  | 'lightbulb'
  | 'lightbulb-off'
  | 'trash'
  | 'droplets'
  | 'droplets-off'
  | 'droplet'
  | 'cup-soda'
  | 'monitor'
  | 'tv'
  | 'circle-dot'
  | 'archive'
  | 'archive-restore'
  | 'fire-extinguisher'
  | 'flame'
  | 'utensils'
  | 'house'
  | 'croissant'
  | 'cookie'
  | 'coffee'
  | 'book-open'
  | 'armchair';

export interface InteractionPrompt {
  id: string;
  kind: InteractionKind;
  icon: InteractionIconName;
  state?: string;
  disabled?: boolean;
  action: string;
  label: string;
}

export interface BasketballHudSnapshot {
  nearCourt: boolean;
  canPickup: boolean;
  holding: boolean;
  charge: number;
  score: number;
  lastPoints: number;
}

export interface MonitorScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PcSession {
  id: string;
  label: string;
  booted: boolean;
  rect: MonitorScreenRect;
}

export interface PerfStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  textures: number;
  geometries: number;
  gpuMemMb: number;
  renderScalePct: number;
  culledGroups: number;
  activeZone: string;
}

export interface LoadingProgress {
  active: boolean;
  ready: boolean;
  percent: number;
  stage: string;
  detail: string;
}

export interface ClockHudSnapshot {
  formatted: string;
  minutes: number;
  dayIndex: number;
  phase: SchedulePhase;
  timeScale: number;
  debug10x: boolean;
}

export interface HudSnapshot {
  started: boolean;
  paused: boolean;
  hasSave: boolean;
  location: string;
  dev: DevInfo;
  fly: boolean;
  run: boolean;
  devMode: boolean;
  quality: QualityPreset;
  rendererLabel: string;
  inElevator: boolean;
  currentFloor: number;
  interaction: InteractionPrompt | null;
  heldItem: 'cup' | 'extinguisher' | 'book' | null;
  extinguisherSpraying?: boolean;
  toast: string | null;
  busy: boolean;
  basketball: BasketballHudSnapshot;
  perfOverlay: boolean;
  perfStats: PerfStats | null;
  clock: ClockHudSnapshot;
  needs: NeedsState;
  buffetOpen: boolean;
  sleepFadeOpacity: number;
  toiletFadeOpacity: number;
  toiletBlackoutActive: boolean;
  tiredVignette: number;
  libraryShelfOpen: boolean;
  libraryShelfIndex: number;
  heldBookId: string | null;
  bookReaderOpen: boolean;
  readerBellAlert: boolean;
  seatedReading: boolean;
}

export interface JoystickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}
