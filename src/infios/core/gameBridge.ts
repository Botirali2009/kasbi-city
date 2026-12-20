import { SPOTS } from '../../engine/constants';
import { gameClock } from '../../sim/gameClock';
import { BELL_SCHEDULE, getActiveLesson, getSchedulePhase } from '../../sim/schedule';
import type { Spot } from '../../types/scene';

export interface SchoolLiveStatus {
  time: string;
  dayIndex: number;
  minutes: number;
  phase: string;
  activeLesson: { lesson: string; time: string; note: string; remainingMin: number } | null;
  nextLesson: { lesson: string; time: string; note: string; startsInMin: number } | null;
}

export function getSchoolLiveStatus(): SchoolLiveStatus {
  const minutes = gameClock.now();
  const active = getActiveLesson(minutes);
  const next = BELL_SCHEDULE.find((b) => b.startMin > minutes) ?? null;

  return {
    time: gameClock.getFormattedTime(),
    dayIndex: gameClock.dayIndex(),
    minutes,
    phase: getSchedulePhase(minutes),
    activeLesson: active
      ? {
          lesson: active.lesson,
          time: active.time,
          note: active.note,
          remainingMin: Math.max(0, Math.ceil(active.endMin - minutes)),
        }
      : null,
    nextLesson: next
      ? {
          lesson: next.lesson,
          time: next.time,
          note: next.note,
          startsInMin: Math.max(0, Math.ceil(next.startMin - minutes)),
        }
      : null,
  };
}

export function getCityLocations(): Spot[] {
  return SPOTS;
}

export const FLOOR_DIRECTORY = [
  {
    floor: '1-qavat',
    rooms:
      '101 Matematika · 102 Ona tili · 103 Xorijiy til · 104 Kimyo lab · 105 Geografiya · 106 Fizika · 107-109 Gumanitar · 111 Fizika lab · 113 Hamshira · 116-121 Ma’muriyat',
  },
  {
    floor: '2-qavat',
    rooms:
      '201-203 Aniq va chet tillari · 204 Fizika · 205 Biologiya · 206 va 209 Informatika · 210 Psixolog · 211 Biologiya lab · 212 Kimyo lab',
  },
  {
    floor: '3-qavat',
    rooms:
      '301 Oliy matematika · 302 Astronomiya · 303-306 San’at va iqtisodiyot · 309 Kimyo lab · 310 O‘qituvchilar xonasi · 311 Fizika lab · 312 Biologiya lab',
  },
  {
    floor: 'Chap blok',
    rooms:
      '1-qavat: Oshxona · 2-qavat: Faollar zali, Kutubxona, Robototexnika, Katta Informatika',
  },
  {
    floor: 'O‘ng blok',
    rooms: 'Sport zali, Boks ringi, Shtanga zali, Shaxmat va Tennis, Kiyinish xonalari',
  },
];

export const EXTERNAL_SHORTCUTS = {
  infinityGames: {
    id: 'infinity-games',
    title: 'INFINITY GAMES',
    url: 'https://infinity-games.duckdns.org/',
    subtitle: 'Tashqi o‘yin portali va PWA',
  },
  sielta: {
    id: 'sielta',
    title: 'SIELTA',
    url: 'https://sielta.uz/',
    subtitle: 'Ta’lim platformasi',
  },
} as const;
