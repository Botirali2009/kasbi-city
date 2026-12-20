import { gameClock } from './gameClock';

export type DailyTaskId =
  | 'open_pc'
  | 'read_book'
  | 'eat_food'
  | 'wash_hands'
  | 'play_basketball';

export interface DailyTaskItem {
  id: DailyTaskId;
  title: string;
  location: string;
  done: boolean;
}

const STORAGE_KEY = 'kasbi_daily_tasks_v1';

const TASK_DEFS: Array<Omit<DailyTaskItem, 'done'>> = [
  { id: 'open_pc', title: 'Kompyuterda INFIOS ni oching', location: 'Informatika / Kutubxona' },
  { id: 'read_book', title: 'Kutubxonada kitob o‘qing', location: '2-qavat · Kutubxona' },
  { id: 'eat_food', title: 'Oshxonada ovqatlaning', location: 'Chap blok · 1-qavat' },
  { id: 'wash_hands', title: 'Qo‘lingizni yuving', location: 'Hojatxona rakovinasi' },
  { id: 'play_basketball', title: 'Basketbol savatiga to‘p tushiring', location: 'O‘ng blok · Sport zali' },
];

type Listener = (tasks: DailyTaskItem[]) => void;

class DailyTaskManager {
  private day = 1;
  private doneSet = new Set<DailyTaskId>();
  private listeners = new Set<Listener>();
  private loaded = false;

  private ensureLoaded(): void {
    const currentDay = gameClock.dayIndex();
    if (!this.loaded) {
      this.loaded = true;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { day?: number; done?: DailyTaskId[] };
          if (parsed.day === currentDay && Array.isArray(parsed.done)) {
            this.day = currentDay;
            this.doneSet = new Set(parsed.done);
            return;
          }
        }
      } catch {
        // Ignore storage error
      }
      this.day = currentDay;
      this.doneSet.clear();
      return;
    }

    if (this.day !== currentDay) {
      this.day = currentDay;
      this.doneSet.clear();
      this.persist();
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ day: this.day, done: Array.from(this.doneSet) }),
      );
    } catch {
      // Ignore quota error
    }
  }

  public getTasks(): DailyTaskItem[] {
    this.ensureLoaded();
    return TASK_DEFS.map((t) => ({ ...t, done: this.doneSet.has(t.id) }));
  }

  /** Marks a task completed; returns the task title if it was newly completed. */
  public complete(id: DailyTaskId): string | null {
    this.ensureLoaded();
    if (this.doneSet.has(id)) return null;
    this.doneSet.add(id);
    this.persist();
    const snapshot = this.getTasks();
    this.listeners.forEach((fn) => fn(snapshot));
    const found = TASK_DEFS.find((t) => t.id === id);
    return found ? found.title : null;
  }

  public resetForNewDay(): void {
    this.day = gameClock.dayIndex();
    this.doneSet.clear();
    this.persist();
    const snapshot = this.getTasks();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const dailyTasks = new DailyTaskManager();
