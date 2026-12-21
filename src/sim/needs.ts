export type BuffetFoodId = 'somsa' | 'non' | 'choy';

export interface NeedsState {
  hunger: number; // 0..100 (100 = to'q)
  energy: number; // 0..100 (100 = tetik)
  mood: number; // 0..100 (100 = yaxshi kayfiyat)
  bladder: number; // 0..100 (100 = bo'sh / qulay)
}

/**
 * Tunable simulation constants for player needs (per in-game hour & action deltas).
 */
export const NEEDS_CONFIG = {
  HUNGER_PER_GAME_HOUR: -8,
  ENERGY_PER_GAME_HOUR: -5,
  ENERGY_SPRINT_MULT: 2.0,
  ENERGY_NIGHT_AWAKE_MULT: 2.4,
  BLADDER_PER_GAME_HOUR: -10,
  BLADDER_COOLER_DELTA: -15,
  MOOD_COOLER_BONUS: 3,
  MOOD_HANDWASH_BONUS: 5,
  MOOD_BASKETBALL_2PT: 4,
  MOOD_BASKETBALL_3PT: 6,
  MOOD_OPEN_WINDOW_PER_HOUR: 4,
  MOOD_DRIFT_PER_HOUR: 5,
  LOW_ENERGY_THRESHOLD: 20,
  LOW_HUNGER_THRESHOLD: 15,
  LOW_HUNGER_MOOD_PENALTY_PER_HOUR: -10,
  WARNING_THRESHOLD: 30,
  ALL_GOOD_THRESHOLD: 70,
  FOOD_EFFECTS: {
    somsa: { hunger: 42, mood: 4, bladder: -2 },
    non: { hunger: 26, mood: 2, bladder: 0 },
    choy: { hunger: 14, mood: 6, bladder: -8 },
  } as Record<BuffetFoodId, { hunger: number; mood: number; bladder: number }>,
} as const;

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, v));
}

export class PlayerNeeds {
  private hunger = 92;
  private energy = 96;
  private mood = 90;
  private bladder = 94;

  public update(
    deltaGameMinutes: number,
    opts: { sprinting: boolean; isNightAwake: boolean; openAirExposure: number; energyDrainMult?: number },
  ): void {
    if (deltaGameMinutes <= 0) return;
    const hrs = deltaGameMinutes / 60;

    this.hunger = clamp100(this.hunger + NEEDS_CONFIG.HUNGER_PER_GAME_HOUR * hrs);

    const energyMult =
      (opts.sprinting ? NEEDS_CONFIG.ENERGY_SPRINT_MULT : 1) *
      (opts.isNightAwake ? NEEDS_CONFIG.ENERGY_NIGHT_AWAKE_MULT : 1) *
      (opts.energyDrainMult ?? 1);
    this.energy = clamp100(this.energy + NEEDS_CONFIG.ENERGY_PER_GAME_HOUR * energyMult * hrs);

    this.bladder = clamp100(this.bladder + NEEDS_CONFIG.BLADDER_PER_GAME_HOUR * hrs);

    // Mood gently gravitates toward average of the other three needs
    const avg = (this.hunger + this.energy + this.bladder) / 3;
    const alpha = Math.min(1, NEEDS_CONFIG.MOOD_DRIFT_PER_HOUR * 0.08 * hrs);
    let nextMood = this.mood + (avg - this.mood) * alpha;

    if (this.hunger < NEEDS_CONFIG.LOW_HUNGER_THRESHOLD) {
      nextMood += NEEDS_CONFIG.LOW_HUNGER_MOOD_PENALTY_PER_HOUR * hrs;
    }
    if (opts.openAirExposure > 0.25) {
      nextMood += NEEDS_CONFIG.MOOD_OPEN_WINDOW_PER_HOUR * Math.min(1, opts.openAirExposure) * hrs;
    }

    this.mood = clamp100(nextMood);
  }

  public onDrinkWater(): void {
    this.bladder = clamp100(this.bladder + NEEDS_CONFIG.BLADDER_COOLER_DELTA);
    this.mood = clamp100(this.mood + NEEDS_CONFIG.MOOD_COOLER_BONUS);
  }

  public onUseToilet(): void {
    this.bladder = 100;
  }

  public onWashHands(): void {
    this.mood = clamp100(this.mood + NEEDS_CONFIG.MOOD_HANDWASH_BONUS);
  }

  public onBasketballScore(points: 2 | 3): void {
    const bonus = points === 3 ? NEEDS_CONFIG.MOOD_BASKETBALL_3PT : NEEDS_CONFIG.MOOD_BASKETBALL_2PT;
    this.mood = clamp100(this.mood + bonus);
  }

  public onEatFood(food: BuffetFoodId): void {
    const fx = NEEDS_CONFIG.FOOD_EFFECTS[food];
    this.hunger = clamp100(this.hunger + fx.hunger);
    this.mood = clamp100(this.mood + fx.mood);
    this.bladder = clamp100(this.bladder + fx.bladder);
  }

  public onReadPage(): void {
    this.mood = clamp100(this.mood + 1.5);
  }

  public adjustMood(delta: number): void {
    this.mood = clamp100(this.mood + delta);
  }

  public recoverRest(deltaGameMinutes: number): void {
    if (deltaGameMinutes <= 0) return;
    const hrs = deltaGameMinutes / 60;
    this.energy = clamp100(this.energy + 18 * hrs);
    this.mood = clamp100(this.mood + 2 * hrs);
  }

  /** Going home after 13:45: refills energy completely and partially restores hunger & bladder. */
  public onSleepHome(): void {
    this.energy = 100;
    this.hunger = clamp100(Math.max(55, this.hunger + 50));
    this.bladder = clamp100(Math.max(60, this.bladder + 50));
    this.mood = clamp100(Math.max(72, this.mood + 18));
  }

  public resetFull(): void {
    this.hunger = 95;
    this.energy = 98;
    this.mood = 92;
    this.bladder = 96;
  }

  public getSprintSpeedScale(): number {
    if (this.energy >= NEEDS_CONFIG.LOW_ENERGY_THRESHOLD) return 1.0;
    const ratio = this.energy / NEEDS_CONFIG.LOW_ENERGY_THRESHOLD;
    return 0.64 + ratio * 0.36;
  }

  public getTiredVignette(): number {
    if (this.energy >= NEEDS_CONFIG.LOW_ENERGY_THRESHOLD) return 0;
    const t = 1 - this.energy / NEEDS_CONFIG.LOW_ENERGY_THRESHOLD;
    return Math.min(0.42, t * 0.42);
  }

  public getSnapshot(): NeedsState {
    return {
      hunger: Math.round(this.hunger),
      energy: Math.round(this.energy),
      mood: Math.round(this.mood),
      bladder: Math.round(this.bladder),
    };
  }

  public serialize(): NeedsState {
    return {
      hunger: Number(this.hunger.toFixed(2)),
      energy: Number(this.energy.toFixed(2)),
      mood: Number(this.mood.toFixed(2)),
      bladder: Number(this.bladder.toFixed(2)),
    };
  }

  public restore(data: Partial<NeedsState>): void {
    if (typeof data.hunger === 'number' && Number.isFinite(data.hunger)) this.hunger = clamp100(data.hunger);
    if (typeof data.energy === 'number' && Number.isFinite(data.energy)) this.energy = clamp100(data.energy);
    if (typeof data.mood === 'number' && Number.isFinite(data.mood)) this.mood = clamp100(data.mood);
    if (typeof data.bladder === 'number' && Number.isFinite(data.bladder)) this.bladder = clamp100(data.bladder);
  }
}
