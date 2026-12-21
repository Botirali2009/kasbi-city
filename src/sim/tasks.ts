export type SchoolTaskId = 'gate_pass' | 'deliver_journal' | 'room_message';

export type TaskIconKind = 'id-card' | 'book' | 'clipboard';

export interface SchoolTaskStep {
  text: string;
  anchor: 'guard' | 'teacher1' | 'teachersRoom' | 'teacher2' | 'reception';
  actionIcon: 'check' | 'book' | 'bell';
}

export interface SchoolTaskDef {
  id: SchoolTaskId;
  title: string;
  icon: TaskIconKind;
  moodReward: number;
  steps: SchoolTaskStep[];
}

export interface ActiveTaskHud {
  id: SchoolTaskId;
  title: string;
  stepText: string;
  icon: TaskIconKind;
  stepIndex: number;
  totalSteps: number;
  completedToday: number;
  totalToday: number;
}

const ALL_TASKS: Record<SchoolTaskId, SchoolTaskDef> = {
  gate_pass: {
    id: 'gate_pass',
    title: 'Kirish kartasi',
    icon: 'id-card',
    moodReward: 6,
    steps: [
      { text: 'Qorovulga kartani ko‘rsat', anchor: 'guard', actionIcon: 'check' },
    ],
  },
  deliver_journal: {
    id: 'deliver_journal',
    title: 'Sinf jurnali',
    icon: 'book',
    moodReward: 10,
    steps: [
      { text: '101-xonadan jurnalni ol', anchor: 'teacher1', actionIcon: 'book' },
      { text: '310-xonaga olib bor', anchor: 'teachersRoom', actionIcon: 'check' },
    ],
  },
  room_message: {
    id: 'room_message',
    title: 'Xabar yetkazish',
    icon: 'clipboard',
    moodReward: 8,
    steps: [
      { text: '201-xona o‘qituvchisiga bor', anchor: 'teacher2', actionIcon: 'bell' },
      { text: 'Qabulxonaga xabar ber', anchor: 'reception', actionIcon: 'check' },
    ],
  },
};

export interface TaskEngineState {
  dayIndex: number;
  queue: SchoolTaskId[];
  currentIdx: number;
  stepIndex: number;
  completedCount: number;
}

/**
 * Resilient daily NPC errand manager (Stage 7).
 * Assigns 2–3 lightweight tasks per game day; never soft-locks if skipped or reset.
 */
export class NpcTaskManager {
  private dayIndex = -1;
  private queue: SchoolTaskId[] = [];
  private currentIdx = 0;
  private stepIndex = 0;
  private completedCount = 0;

  public ensureDay(dayIndex: number): void {
    if (this.dayIndex === dayIndex && this.queue.length > 0) return;
    this.dayIndex = dayIndex;
    this.currentIdx = 0;
    this.stepIndex = 0;
    this.completedCount = 0;

    // Deterministic variety per game day: always start with gate_pass + 1 or 2 errands
    const variant = Math.abs(dayIndex) % 3;
    if (variant === 0) {
      this.queue = ['gate_pass', 'deliver_journal', 'room_message'];
    } else if (variant === 1) {
      this.queue = ['gate_pass', 'deliver_journal'];
    } else {
      this.queue = ['gate_pass', 'room_message', 'deliver_journal'];
    }
  }

  public resetForNewDay(dayIndex: number): void {
    this.dayIndex = -1;
    this.ensureDay(dayIndex);
  }

  public getCurrentDef(): SchoolTaskDef | null {
    if (this.currentIdx >= this.queue.length) return null;
    return ALL_TASKS[this.queue[this.currentIdx]] ?? null;
  }

  public getCurrentStep(): SchoolTaskStep | null {
    const def = this.getCurrentDef();
    if (!def) return null;
    return def.steps[this.stepIndex] ?? null;
  }

  public getHud(): ActiveTaskHud | null {
    const def = this.getCurrentDef();
    const step = this.getCurrentStep();
    if (!def || !step) return null;
    return {
      id: def.id,
      title: def.title,
      stepText: step.text,
      icon: def.icon,
      stepIndex: this.stepIndex,
      totalSteps: def.steps.length,
      completedToday: this.completedCount,
      totalToday: this.queue.length,
    };
  }

  /**
   * Advances the current task step. Returns outcome flags so the engine can
   * attach/remove held journal, reward mood, and display subtitles cleanly.
   */
  public advanceCurrentStep(): {
    taskId: SchoolTaskId;
    finished: boolean;
    moodReward: number;
    pickupJournal: boolean;
    dropJournal: boolean;
    stepBefore: number;
  } | null {
    const def = this.getCurrentDef();
    if (!def) return null;
    const stepBefore = this.stepIndex;
    const isLast = this.stepIndex + 1 >= def.steps.length;

    const pickupJournal = def.id === 'deliver_journal' && stepBefore === 0;
    const dropJournal = def.id === 'deliver_journal' && isLast;

    if (isLast) {
      this.completedCount++;
      this.currentIdx++;
      this.stepIndex = 0;
      return {
        taskId: def.id,
        finished: true,
        moodReward: def.moodReward,
        pickupJournal: false,
        dropJournal,
        stepBefore,
      };
    }

    this.stepIndex++;
    return {
      taskId: def.id,
      finished: false,
      moodReward: 0,
      pickupJournal,
      dropJournal: false,
      stepBefore,
    };
  }

  public isHoldingJournal(): boolean {
    const def = this.getCurrentDef();
    return Boolean(def && def.id === 'deliver_journal' && this.stepIndex === 1);
  }
}
