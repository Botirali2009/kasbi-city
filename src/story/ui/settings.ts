/** Story settings, kept apart from the open game's. */
const KEY = 'kasbi_story_settings';
export interface StorySettings {
  /** 0..100 */
  volume: number;
  /** 0..100, 50 is the normal speed */
  look: number;
  /** 0..100, 50 is as painted */
  light: number;
}
export function loadSettings(): StorySettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<StorySettings>;
    const num = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 100 ? v : d);
    return { volume: num(s.volume, 90), look: num(s.look, 50), light: num(s.light, 50) };
  } catch {
    return { volume: 90, look: 50, light: 50 };
  }
}
export function keepSettings(s: StorySettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* not kept */
  }
}
