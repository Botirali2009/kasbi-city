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
  kind: 'door' | 'cooler' | 'pc' | 'smartboard' | 'stageScreen' | 'stageLights';
  action: string;
  label: string;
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
}

export interface JoystickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}
