export type SchedulePhase = 'ertalab' | 'dars' | 'tanaffus' | 'maktabdan keyin' | 'tun';

export interface BellLesson {
  lesson: string;
  time: string;
  note: string;
  startMin: number;
  endMin: number;
}

export const BELL_SCHEDULE: BellLesson[] = [
  { lesson: '1-dars', time: '08:30 – 09:15', note: 'Matematika / Fizika', startMin: 8 * 60 + 30, endMin: 9 * 60 + 15 },
  { lesson: '2-dars', time: '09:20 – 10:05', note: 'Informatika va AT', startMin: 9 * 60 + 20, endMin: 10 * 60 + 5 },
  { lesson: '3-dars', time: '10:15 – 11:00', note: 'Ingliz tili / IELTS', startMin: 10 * 60 + 15, endMin: 11 * 60 },
  { lesson: '4-dars', time: '11:10 – 11:55', note: 'Kimyo / Biologiya', startMin: 11 * 60 + 10, endMin: 11 * 60 + 55 },
  { lesson: '5-dars', time: '12:05 – 12:50', note: 'Ona tili va Adabiyot', startMin: 12 * 60 + 5, endMin: 12 * 60 + 50 },
  { lesson: '6-dars', time: '13:00 – 13:45', note: "To'garak / Olimpiada", startMin: 13 * 60, endMin: 13 * 60 + 45 },
];

export const SCHOOL_MORNING_MIN = 7 * 60; // 07:00
export const SCHOOL_START_MIN = BELL_SCHEDULE[0].startMin; // 08:30
export const SCHOOL_END_MIN = BELL_SCHEDULE[BELL_SCHEDULE.length - 1].endMin; // 13:45
export const NIGHT_START_MIN = 22 * 60; // 22:00

export function getActiveLesson(minutes: number): BellLesson | null {
  for (let i = 0; i < BELL_SCHEDULE.length; i++) {
    const b = BELL_SCHEDULE[i];
    if (minutes >= b.startMin && minutes < b.endMin) {
      return b;
    }
  }
  return null;
}

export function getSchedulePhase(minutes: number): SchedulePhase {
  if (minutes >= NIGHT_START_MIN || minutes < SCHOOL_MORNING_MIN) {
    return 'tun';
  }
  if (minutes < SCHOOL_START_MIN) {
    return 'ertalab';
  }
  if (minutes < SCHOOL_END_MIN) {
    return getActiveLesson(minutes) ? 'dars' : 'tanaffus';
  }
  return 'maktabdan keyin';
}

export interface BellEventPayload {
  kind: 'start' | 'end';
  lesson: BellLesson;
  minute: number;
}

/** Finds all bell crossings in `(prevMin, nextMin]` (strictly after prevMin up to and including nextMin). */
export function collectBellCrossings(prevMin: number, nextMin: number): BellEventPayload[] {
  if (nextMin <= prevMin) return [];
  const hits: BellEventPayload[] = [];
  for (let i = 0; i < BELL_SCHEDULE.length; i++) {
    const b = BELL_SCHEDULE[i];
    if (prevMin < b.startMin && nextMin >= b.startMin) {
      hits.push({ kind: 'start', lesson: b, minute: b.startMin });
    }
    if (prevMin < b.endMin && nextMin >= b.endMin) {
      hits.push({ kind: 'end', lesson: b, minute: b.endMin });
    }
  }
  hits.sort((a, b) => a.minute - b.minute);
  return hits;
}
