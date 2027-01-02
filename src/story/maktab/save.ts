import type { Room } from './anomalies';

/** Progress of the story, kept in the browser. Its own key: the open game's save is never touched. */
const KEY = 'kasbi_story_v1';

export const TARGET = 20;
export const CHECKPOINTS = [7, 14];
export const checkpointFor = (count: number) => CHECKPOINTS.filter((c) => c <= count).pop() ?? 0;

export interface StorySave {
  /** Reached save point: 0, 7 or 14. A mistake goes back to it. */
  checkpoint: number;
  /** The number on the wall when the game was left: play goes on from here. */
  loop: number;
  /** Changes already shown in this run: they never come back. */
  seen: string[];
  /** Story lines already told, by count. */
  told: number[];
  seconds: number;
  mistakes: number;
  /** Rooms already walked through once, plain. */
  rooms: Room[];
  /** Photographs of Dilnoza's traces, by trace. */
  photos: Record<string, string>;
}

export function loadStory(): StorySave | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StorySave | null;
    if (!s || ![0, ...CHECKPOINTS].includes(s.checkpoint) || !Array.isArray(s.seen) || !Array.isArray(s.told)) return null;
    const loop = Number.isInteger(s.loop) && s.loop >= s.checkpoint && s.loop <= TARGET ? s.loop : s.checkpoint;
    return { checkpoint: s.checkpoint, loop, seen: s.seen, told: s.told, seconds: Number(s.seconds) || 0, mistakes: Number(s.mistakes) || 0, rooms: Array.isArray(s.rooms) ? s.rooms : [], photos: s.photos && typeof s.photos === 'object' ? s.photos : {} };
  } catch {
    return null;
  }
}

export function saveStory(s: StorySave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: the run simply isn't kept */
  }
}

export function clearStory(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}
