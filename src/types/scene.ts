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

export interface UserSettings {
  quality: QualityPreset;
  sensitivity: number;
  invertY: boolean;
  headBob: boolean;
  sound: boolean;
}

export interface InteractionPrompt {
  kind: 'door' | 'cooler' | 'pc' | 'smartboard' | 'stageScreen' | 'stageLights' | 'basketball';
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

export interface HudSnapshot {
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
  toast: string | null;
  busy: boolean;
  basketball: BasketballHudSnapshot;
  perfOverlay: boolean;
  perfStats: PerfStats | null;
}

export interface JoystickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}
