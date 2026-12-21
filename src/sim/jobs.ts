import { floorY } from '../engine/constants';

export type JobId = 'courier' | 'librarian' | 'cleaner' | 'it_helper';

export interface JobPoint {
  text: string;
  x: number;
  y: number;
  z: number;
  liftY?: number;
}

export interface JobDef {
  id: JobId;
  title: string;
  desc: string;
  basePay: number;
  minGpa: number;
  gpaBonusThreshold?: number;
  gpaBonusPay?: number;
  icon: 'package' | 'book' | 'trash' | 'monitor';
  steps: JobPoint[];
}

export interface ActiveJobState {
  id: JobId;
  title: string;
  stepText: string;
  stepIndex: number;
  totalSteps: number;
  reward: number;
  target: { x: number; y: number; z: number; liftY: number };
}

export interface JobsSaveData {
  completedTotal: number;
  levels: Record<JobId, number>;
}

const extY = 0.06;

export const JOB_DEFS: JobDef[] = [
  {
    id: 'courier',
    title: 'Maktab kuryeri',
    desc: 'Qabulxonadan hujjatni 310-xonaga yetkazing',
    basePay: 12000,
    minGpa: 0,
    icon: 'package',
    steps: [
      { text: 'Qabulxonadan hujjatni ol', x: -3.8, y: floorY(1), z: 4.4, liftY: 1.55 },
      { text: '310-xonaga yetkazib ber', x: -1.4, y: floorY(3), z: -2.4, liftY: 1.55 },
    ],
  },
  {
    id: 'librarian',
    title: 'Kutubxona yordamchisi',
    desc: '2-qavat kutubxonada 3 ta kitobni tartiblang',
    basePay: 12000,
    minGpa: 0,
    gpaBonusThreshold: 4.0,
    gpaBonusPay: 4000,
    icon: 'book',
    steps: [
      { text: 'Shimoliy javonni tartibla', x: -52.8, y: floorY(2), z: -20.2, liftY: 1.55 },
      { text: 'O‘rta javonni tekshir', x: -54.8, y: floorY(2), z: -16.8, liftY: 1.55 },
      { text: 'O‘qish stolini yig‘ishtir', x: -51.4, y: floorY(2), z: -14.8, liftY: 1.45 },
    ],
  },
  {
    id: 'cleaner',
    title: 'Hovli va yo‘lak yordamchisi',
    desc: '3 ta bo‘sh idishni yig‘ib chiqindiga tashlang',
    basePay: 10000,
    minGpa: 0,
    icon: 'trash',
    steps: [
      { text: 'G‘arbiy hovlidan idishni ol', x: -3.2, y: extY, z: 22.0, liftY: 1.1 },
      { text: 'Sharqiy hovlidan idishni ol', x: 3.2, y: extY, z: 22.0, liftY: 1.1 },
      { text: '1-qavat qutisiga tashla', x: -6.5, y: floorY(1), z: 0.2, liftY: 1.35 },
    ],
  },
  {
    id: 'it_helper',
    title: 'Informatika yordamchisi',
    desc: 'Kompyuter sinfini tekshirib hisobot bering',
    basePay: 25000,
    minGpa: 4.2,
    icon: 'monitor',
    steps: [
      { text: 'Informatika xonasini tekshir', x: -23.5, y: floorY(2), z: -4.5, liftY: 1.6 },
      { text: '310-xonaga hisobot topshir', x: -1.4, y: floorY(3), z: -2.4, liftY: 1.55 },
    ],
  },
];

export function computeJobReward(def: JobDef, level: number, gpa: number): number {
  const mult = 1 + Math.min(4, Math.max(0, level - 1)) * 0.1;
  const gpaBonus =
    def.gpaBonusThreshold && def.gpaBonusPay && gpa >= def.gpaBonusThreshold ? def.gpaBonusPay : 0;
  return Math.round((def.basePay + gpaBonus) * mult / 500) * 500;
}

export class JobManager {
  private activeJobId: JobId | null = null;
  private stepIndex = 0;
  private completedTotal = 0;
  private levels: Record<JobId, number> = {
    courier: 1,
    librarian: 1,
    cleaner: 1,
    it_helper: 1,
  };

  public getLevels(): Record<JobId, number> {
    return { ...this.levels };
  }

  public getCompletedTotal(): number {
    return this.completedTotal;
  }

  public getActiveJobDef(): JobDef | null {
    if (!this.activeJobId) return null;
    return JOB_DEFS.find((j) => j.id === this.activeJobId) ?? null;
  }

  public getActiveJobState(gpa: number): ActiveJobState | null {
    const def = this.getActiveJobDef();
    if (!def) return null;
    const step = def.steps[this.stepIndex];
    if (!step) return null;
    return {
      id: def.id,
      title: def.title,
      stepText: step.text,
      stepIndex: this.stepIndex,
      totalSteps: def.steps.length,
      reward: computeJobReward(def, this.levels[def.id] ?? 1, gpa),
      target: { x: step.x, y: step.y, z: step.z, liftY: step.liftY ?? 1.55 },
    };
  }

  public startJob(id: JobId, gpa: number): { ok: boolean; reason?: string } {
    const def = JOB_DEFS.find((j) => j.id === id);
    if (!def) return { ok: false, reason: 'Ish topilmadi' };
    if (gpa < def.minGpa) {
      return { ok: false, reason: `Kamida ${def.minGpa.toFixed(1)} o‘rtacha baho kerak` };
    }
    this.activeJobId = id;
    this.stepIndex = 0;
    return { ok: true };
  }

  public cancelJob(): void {
    this.activeJobId = null;
    this.stepIndex = 0;
  }

  public advanceStep(gpa: number): {
    finished: boolean;
    jobId: JobId;
    title: string;
    reward: number;
    leveledUp: boolean;
  } | null {
    const def = this.getActiveJobDef();
    if (!def) return null;
    const isLast = this.stepIndex + 1 >= def.steps.length;
    if (!isLast) {
      this.stepIndex++;
      return {
        finished: false,
        jobId: def.id,
        title: def.title,
        reward: 0,
        leveledUp: false,
      };
    }

    const level = this.levels[def.id] ?? 1;
    const reward = computeJobReward(def, level, gpa);
    this.completedTotal++;
    const nextLevel = Math.min(5, level + 1);
    const leveledUp = this.completedTotal % 2 === 0 && nextLevel > level;
    if (leveledUp) {
      this.levels[def.id] = nextLevel;
    }
    this.activeJobId = null;
    this.stepIndex = 0;
    return {
      finished: true,
      jobId: def.id,
      title: def.title,
      reward,
      leveledUp,
    };
  }

  public resetFull(): void {
    this.activeJobId = null;
    this.stepIndex = 0;
    this.completedTotal = 0;
    this.levels = { courier: 1, librarian: 1, cleaner: 1, it_helper: 1 };
  }

  public serialize(): JobsSaveData {
    return {
      completedTotal: this.completedTotal,
      levels: { ...this.levels },
    };
  }

  public restore(data?: Partial<JobsSaveData> | null): void {
    if (!data) return;
    if (typeof data.completedTotal === 'number' && Number.isFinite(data.completedTotal)) {
      this.completedTotal = Math.max(0, Math.floor(data.completedTotal));
    }
    if (data.levels && typeof data.levels === 'object') {
      (['courier', 'librarian', 'cleaner', 'it_helper'] as JobId[]).forEach((k) => {
        const v = data.levels?.[k];
        if (typeof v === 'number' && Number.isFinite(v)) {
          this.levels[k] = Math.max(1, Math.min(5, Math.floor(v)));
        }
      });
    }
  }
}
