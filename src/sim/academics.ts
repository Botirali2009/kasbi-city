import { ECONOMY_CONFIG } from './economy';

export interface GradeRecord {
  subject: string;
  score: 2 | 3 | 4 | 5;
  day: number;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  correctIdx: number;
}

export interface LessonQuiz {
  subject: string;
  questions: QuizQuestion[];
}

export interface AcademicsSaveData {
  grades: GradeRecord[];
  reputation: number;
  quizzesDoneToday: string[];
  lastDayTracked: number;
}

const WEEKDAYS = [
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
  'Yakshanba',
] as const;

export function getWeekdayName(dayIndex: number): string {
  const idx = (Math.max(1, Math.floor(dayIndex)) - 1) % 7;
  return WEEKDAYS[idx];
}

export function isSchoolDay(dayIndex: number): boolean {
  const idx = (Math.max(1, Math.floor(dayIndex)) - 1) % 7;
  return idx < 5;
}

const QUIZ_BANK: Record<string, QuizQuestion[]> = {
  'Matematika / Fizika': [
    { q: '12 × 8 nechaga teng?', options: ['86', '96', '104'], correctIdx: 1 },
    { q: 'To‘g‘ri burchak necha gradus?', options: ['60°', '90°', '120°'], correctIdx: 1 },
    { q: 'Tezlik formulasi qaysi?', options: ['v = s / t', 'v = s × t', 'v = t / s'], correctIdx: 0 },
  ],
  'Informatika va AT': [
    { q: '1 bayt nechta bitdan iborat?', options: ['4', '8', '16'], correctIdx: 1 },
    { q: 'HTML qaysi maqsadda ishlatiladi?', options: ['Sahifa tuzilmasi', 'Ma’lumotlar bazasi', 'Video montaj'], correctIdx: 0 },
    { q: 'CPU nimaning qisqartmasi?', options: ['Markaziy protsessor', 'Tezkor xotira', 'Grafik karta'], correctIdx: 0 },
  ],
  'Ingliz tili / IELTS': [
    { q: '"Library" so‘zining tarjimasi?', options: ['Oshxona', 'Kutubxona', 'Sinfxona'], correctIdx: 1 },
    { q: '"I ___ to school every day."', options: ['go', 'went', 'going'], correctIdx: 0 },
    { q: '"Quick" so‘zining sinonimi?', options: ['Slow', 'Fast', 'Cold'], correctIdx: 1 },
  ],
  'Kimyo / Biologiya': [
    { q: 'Suvning kimyoviy formulasi?', options: ['CO₂', 'H₂O', 'NaCl'], correctIdx: 1 },
    { q: 'O‘simliklar nima orqali oziqlanadi?', options: ['Fotosintez', 'Bug‘lanish', 'Qaynash'], correctIdx: 0 },
    { q: 'Kislorodning kimyoviy belgisi?', options: ['C', 'N', 'O'], correctIdx: 2 },
  ],
  'Ona tili va Adabiyot': [
    { q: '"Xamsa" asari muallifi kim?', options: ['Alisher Navoiy', 'Abdulla Qodiriy', 'Bobur'], correctIdx: 0 },
    { q: '"O‘tkan kunlar" kimning romani?', options: ['Fitrat', 'Cho‘lpon', 'Abdulla Qodiriy'], correctIdx: 2 },
    { q: 'Qaysi so‘z ot turkumiga kiradi?', options: ['Yugurdi', 'Chiroyli', 'Maktab'], correctIdx: 2 },
  ],
  "To'garak / Olimpiada": [
    { q: '2, 4, 8, 16, ... keyingi son?', options: ['24', '30', '32'], correctIdx: 2 },
    { q: 'Qaysi sayyora Quyoshga eng yaqin?', options: ['Merkuriy', 'Venera', 'Mars'], correctIdx: 0 },
    { q: 'O‘zbekiston poytaxti qaysi shahar?', options: ['Samarqand', 'Toshkent', 'Buxoro'], correctIdx: 1 },
  ],
};

export function getQuizForLesson(subject: string): LessonQuiz {
  const qs = QUIZ_BANK[subject] ?? QUIZ_BANK["To'garak / Olimpiada"];
  return { subject, questions: qs };
}

export class AcademicsManager {
  private grades: GradeRecord[] = [
    { subject: 'Matematika / Fizika', score: 4, day: 1 },
    { subject: 'Ona tili va Adabiyot', score: 5, day: 1 },
  ];
  private reputation = 55;
  private quizzesDoneToday = new Set<string>();
  private lastDayTracked = 1;

  public ensureDay(day: number): void {
    if (this.lastDayTracked !== day) {
      this.lastDayTracked = day;
      this.quizzesDoneToday.clear();
    }
  }

  public hasDoneQuizToday(subject: string, day: number): boolean {
    this.ensureDay(day);
    return this.quizzesDoneToday.has(subject);
  }

  public recordQuizResult(subject: string, correctCount: number, day: number): 2 | 3 | 4 | 5 {
    this.ensureDay(day);
    const score: 2 | 3 | 4 | 5 =
      correctCount >= 3 ? 5 : correctCount === 2 ? 4 : correctCount === 1 ? 3 : 2;
    this.grades.unshift({ subject, score, day });
    if (this.grades.length > 30) {
      this.grades.length = 30;
    }
    this.quizzesDoneToday.add(subject);
    if (score >= 4) {
      this.adjustReputation(score === 5 ? 6 : 3);
    } else if (score === 2) {
      this.adjustReputation(-3);
    }
    return score;
  }

  public adjustReputation(delta: number): void {
    this.reputation = Math.max(0, Math.min(100, Math.round(this.reputation + delta)));
  }

  public getGpa(): number {
    if (this.grades.length === 0) return 4.0;
    let sum = 0;
    for (let i = 0; i < this.grades.length; i++) {
      sum += this.grades[i].score;
    }
    return Number((sum / this.grades.length).toFixed(2));
  }

  public getReputation(): number {
    return this.reputation;
  }

  public getGrades(): GradeRecord[] {
    return this.grades;
  }

  public getGradesToday(day: number): GradeRecord[] {
    return this.grades.filter((g) => g.day === day);
  }

  public getMorningStipend(): number {
    const gpa = this.getGpa();
    if (gpa >= 4.5) return ECONOMY_CONFIG.GPA_STIPEND_45;
    if (gpa >= 4.0) return ECONOMY_CONFIG.GPA_STIPEND_40;
    return 0;
  }

  public resetDayCountersOnly(nextDay: number): void {
    this.lastDayTracked = nextDay;
    this.quizzesDoneToday.clear();
  }

  public resetFull(): void {
    this.grades = [
      { subject: 'Matematika / Fizika', score: 4, day: 1 },
      { subject: 'Ona tili va Adabiyot', score: 5, day: 1 },
    ];
    this.reputation = 55;
    this.quizzesDoneToday.clear();
    this.lastDayTracked = 1;
  }

  public serialize(): AcademicsSaveData {
    return {
      grades: this.grades.slice(0, 30),
      reputation: this.reputation,
      quizzesDoneToday: Array.from(this.quizzesDoneToday),
      lastDayTracked: this.lastDayTracked,
    };
  }

  public restore(data?: Partial<AcademicsSaveData> | null): void {
    if (!data) return;
    if (Array.isArray(data.grades) && data.grades.length > 0) {
      this.grades = data.grades
        .filter(
          (g) =>
            g &&
            typeof g.subject === 'string' &&
            (g.score === 2 || g.score === 3 || g.score === 4 || g.score === 5) &&
            typeof g.day === 'number',
        )
        .slice(0, 30);
    }
    if (typeof data.reputation === 'number' && Number.isFinite(data.reputation)) {
      this.reputation = Math.max(0, Math.min(100, Math.round(data.reputation)));
    }
    if (Array.isArray(data.quizzesDoneToday)) {
      this.quizzesDoneToday = new Set(data.quizzesDoneToday.filter((s) => typeof s === 'string'));
    }
    if (typeof data.lastDayTracked === 'number' && Number.isFinite(data.lastDayTracked)) {
      this.lastDayTracked = Math.max(1, Math.floor(data.lastDayTracked));
    }
  }
}
