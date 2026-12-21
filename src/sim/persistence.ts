import type { SerializedClock } from './gameClock';
import type { NeedsState } from './needs';
import type { EconomySaveData } from './economy';
import type { AcademicsSaveData } from './academics';
import type { JobsSaveData } from './jobs';

const SAVE_KEY = 'kasbi3d_save_v1';

export interface SavedPlayerTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fly: boolean;
}

export interface GameSaveData {
  version: 1 | 2;
  savedAt: number;
  clock: SerializedClock;
  needs: NeedsState;
  player: SavedPlayerTransform;
  economy?: EconomySaveData;
  academics?: AcademicsSaveData;
  jobs?: JobsSaveData;
}

function isFiniteRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

export function loadSavedGame(): GameSaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    if (
      !parsed ||
      (parsed.version !== 1 && parsed.version !== 2) ||
      !parsed.clock ||
      !parsed.needs ||
      !parsed.player
    ) {
      return null;
    }
    const p = parsed.player;
    if (
      !isFiniteRange(p.x, -155, 155) ||
      !isFiniteRange(p.y, 0, 88) ||
      !isFiniteRange(p.z, -155, 155) ||
      typeof p.yaw !== 'number' ||
      !Number.isFinite(p.yaw) ||
      !isFiniteRange(p.pitch, -1.5, 1.5)
    ) {
      return null;
    }
    if (!isFiniteRange(parsed.clock.dayIndex, 1, 99999) || !isFiniteRange(parsed.clock.minutes, 0, 1440)) {
      return null;
    }
    return {
      version: parsed.version,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      clock: {
        dayIndex: Math.floor(parsed.clock.dayIndex),
        minutes: parsed.clock.minutes,
      },
      needs: {
        hunger: typeof parsed.needs.hunger === 'number' ? parsed.needs.hunger : 92,
        energy: typeof parsed.needs.energy === 'number' ? parsed.needs.energy : 96,
        mood: typeof parsed.needs.mood === 'number' ? parsed.needs.mood : 90,
        bladder: typeof parsed.needs.bladder === 'number' ? parsed.needs.bladder : 94,
      },
      player: {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        fly: Boolean(p.fly),
      },
      economy: parsed.economy,
      academics: parsed.academics,
      jobs: parsed.jobs,
    };
  } catch {
    return null;
  }
}

export function saveGameState(data: Omit<GameSaveData, 'version' | 'savedAt'>): void {
  try {
    const payload: GameSaveData = {
      version: 2,
      savedAt: Date.now(),
      ...data,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function clearSavedGame(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasSavedGame(): boolean {
  return loadSavedGame() !== null;
}
