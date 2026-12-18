import {
  collectBellCrossings,
  getSchedulePhase,
  NIGHT_START_MIN,
  SCHOOL_END_MIN,
  SCHOOL_MORNING_MIN,
  SCHOOL_START_MIN,
  type BellEventPayload,
  type SchedulePhase,
} from './schedule';

/**
 * Tunable real-time pacing constants for one in-game day (~25 real minutes total waking day):
 * - 07:00–08:30 (90 game min)  -> 5 real minutes
 * - 08:30–13:45 (315 game min) -> 9 real minutes
 * - 13:45–22:00 (495 game min) -> 11 real minutes
 * - 22:00–07:00 (awake at night) -> same rate as 13:45–22:00
 */
export const CLOCK_RATES = {
  MORNING_DURATION_MIN: SCHOOL_START_MIN - SCHOOL_MORNING_MIN, // 90
  MORNING_REAL_SEC: 5 * 60, // 300s -> 0.30 game min / real sec
  SCHOOL_DURATION_MIN: SCHOOL_END_MIN - SCHOOL_START_MIN, // 315
  SCHOOL_REAL_SEC: 9 * 60, // 540s -> ~0.5833 game min / real sec
  EVENING_DURATION_MIN: NIGHT_START_MIN - SCHOOL_END_MIN, // 495
  EVENING_REAL_SEC: 11 * 60, // 660s -> 0.75 game min / real sec
} as const;

export type ClockEventMap = {
  bell: BellEventPayload;
  hour: { hour: number; dayIndex: number };
  day: { dayIndex: number };
  phase: { phase: SchedulePhase; prevPhase: SchedulePhase };
  change: { minutes: number; dayIndex: number };
};

export type ClockEventName = keyof ClockEventMap;
type ClockListener<K extends ClockEventName> = (payload: ClockEventMap[K]) => void;

export interface SerializedClock {
  dayIndex: number;
  minutes: number;
}

class GameClock {
  private _day = 1;
  private _minutes = SCHOOL_MORNING_MIN; // 07:00
  private _scales = new Map<string, number>();
  private _listeners: { [K in ClockEventName]: Set<ClockListener<K>> } = {
    bell: new Set(),
    hour: new Set(),
    day: new Set(),
    phase: new Set(),
    change: new Set(),
  };

  /** Current time of day in minutes `[0, 1440)`. */
  public now(): number {
    return this._minutes;
  }

  public dayIndex(): number {
    return this._day;
  }

  public phase(): SchedulePhase {
    return getSchedulePhase(this._minutes);
  }

  public getHour(): number {
    return Math.floor(this._minutes / 60) % 24;
  }

  public getMinute(): number {
    return Math.floor(this._minutes) % 60;
  }

  public getSecond(): number {
    const frac = this._minutes - Math.floor(this._minutes);
    return Math.floor(frac * 60) % 60;
  }

  public getFormattedTime(): string {
    const h = String(this.getHour()).padStart(2, '0');
    const m = String(this.getMinute()).padStart(2, '0');
    return `${h}:${m}`;
  }

  /** Game minutes per real second at the specified minute of day (before time-scale multipliers). */
  public getBaseRatePerSec(minutes = this._minutes): number {
    if (minutes >= SCHOOL_MORNING_MIN && minutes < SCHOOL_START_MIN) {
      return CLOCK_RATES.MORNING_DURATION_MIN / CLOCK_RATES.MORNING_REAL_SEC;
    }
    if (minutes >= SCHOOL_START_MIN && minutes < SCHOOL_END_MIN) {
      return CLOCK_RATES.SCHOOL_DURATION_MIN / CLOCK_RATES.SCHOOL_REAL_SEC;
    }
    return CLOCK_RATES.EVENING_DURATION_MIN / CLOCK_RATES.EVENING_REAL_SEC;
  }

  public getTimeScale(): number {
    let total = 1;
    this._scales.forEach((v) => {
      total *= v;
    });
    return total;
  }

  public getReasonScale(reason: string): number {
    return this._scales.get(reason) ?? 1;
  }

  public setTimeScale(multiplier: number, reason: string): void {
    const safe = Number.isFinite(multiplier) ? Math.max(0, multiplier) : 1;
    if (Math.abs(safe - 1) < 1e-4) {
      this._scales.delete(reason);
    } else {
      this._scales.set(reason, safe);
    }
  }

  public subscribe<K extends ClockEventName>(event: K, fn: ClockListener<K>): () => void {
    this._listeners[event].add(fn);
    return () => {
      this._listeners[event].delete(fn);
    };
  }

  private emit<K extends ClockEventName>(event: K, payload: ClockEventMap[K]): void {
    this._listeners[event].forEach((fn) => fn(payload));
  }

  /** Advances in-game time by `dt` real seconds unless paused or tab is hidden. Returns delta game minutes. */
  public tick(dt: number, paused: boolean): number {
    if (paused || (typeof document !== 'undefined' && document.hidden) || dt <= 0) {
      return 0;
    }
    const scale = this.getTimeScale();
    if (scale <= 0) return 0;

    const rate = this.getBaseRatePerSec(this._minutes);
    const dMin = Math.min(30, dt * rate * scale);
    this.advanceMinutes(dMin, false);
    return dMin;
  }

  /** Skips forward to `targetTime` (in minutes `0..1440`). Wraps to next day if `nextDay` or target <= now. */
  public skipTo(targetTime: number, opts: { nextDay?: boolean; silent?: boolean } = {}): number {
    const normTarget = ((targetTime % 1440) + 1440) % 1440;
    let delta: number;
    if (opts.nextDay || normTarget <= this._minutes) {
      delta = 1440 - this._minutes + normTarget;
    } else {
      delta = normTarget - this._minutes;
    }
    this.advanceMinutes(delta, Boolean(opts.silent));
    return delta;
  }

  public resetNewDay(startMinutes = SCHOOL_MORNING_MIN, incrementDay = true): void {
    const prevPhase = this.phase();
    if (incrementDay) {
      this._day += 1;
      this.emit('day', { dayIndex: this._day });
    }
    this._minutes = ((startMinutes % 1440) + 1440) % 1440;
    const nextPhase = this.phase();
    if (nextPhase !== prevPhase) {
      this.emit('phase', { phase: nextPhase, prevPhase });
    }
    this.emit('change', { minutes: this._minutes, dayIndex: this._day });
  }

  public serialize(): SerializedClock {
    return { dayIndex: this._day, minutes: Number(this._minutes.toFixed(3)) };
  }

  public restore(data: Partial<SerializedClock>): void {
    if (typeof data.dayIndex === 'number' && Number.isFinite(data.dayIndex) && data.dayIndex >= 1) {
      this._day = Math.floor(data.dayIndex);
    }
    if (typeof data.minutes === 'number' && Number.isFinite(data.minutes)) {
      this._minutes = ((data.minutes % 1440) + 1440) % 1440;
    }
    this.emit('change', { minutes: this._minutes, dayIndex: this._day });
  }

  private advanceMinutes(dMin: number, silent: boolean): void {
    if (dMin <= 0) return;
    let remaining = dMin;

    while (remaining > 0) {
      const prevMin = this._minutes;
      const prevHour = Math.floor(prevMin / 60);
      const prevPhase = getSchedulePhase(prevMin);

      const step = Math.min(remaining, 1440 - prevMin);
      const nextRaw = prevMin + step;
      remaining -= step;

      if (!silent) {
        const bells = collectBellCrossings(prevMin, nextRaw);
        for (let i = 0; i < bells.length; i++) {
          this.emit('bell', bells[i]);
        }
      }

      const wrapped = nextRaw >= 1440 - 1e-9;
      this._minutes = wrapped ? 0 : nextRaw;

      const nextHour = Math.floor(this._minutes / 60);
      if (!silent && !wrapped && nextHour !== prevHour) {
        this.emit('hour', { hour: nextHour, dayIndex: this._day });
      }

      if (wrapped) {
        this._day += 1;
        if (!silent) {
          this.emit('day', { dayIndex: this._day });
          this.emit('hour', { hour: 0, dayIndex: this._day });
        }
      }

      const nextPhase = getSchedulePhase(this._minutes);
      if (nextPhase !== prevPhase) {
        this.emit('phase', { phase: nextPhase, prevPhase });
      }
    }

    this.emit('change', { minutes: this._minutes, dayIndex: this._day });
  }
}

export const gameClock = new GameClock();
