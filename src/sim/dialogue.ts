export interface DialogueLine {
  speaker: string;
  text: string;
  /** Optional voice clip URL to attach later (subtitle-only when omitted). */
  audioUrl?: string;
  duration?: number;
}

const RUN_WARNINGS: string[] = [
  'Yugurma! Yo‘lakda sekin yur.',
  'Hey, yo‘lakda yugurish mumkin emas!',
  'Sekinroq yur, yiqilib tushasan.',
  'Tartib saqla, koridorda yugurma.',
];

const SKIP_CLASS_WARNINGS: string[] = [
  'Dars payti yo‘lakda yurma, sinfingga kir!',
  'Qo‘ng‘iroq chalingan, darsga kir!',
  'Tezroq xonangga bor, dars boshlangan.',
];

const LATE_ENTRY_WARNINGS: string[] = [
  'Kechikding, joyingga o‘tir.',
  'Nega kech qolding? Sekin joyingga o‘t.',
];

function pickRandom(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

export const DIALOGUE = {
  runWarning: (speaker = 'O‘qituvchi'): DialogueLine => ({
    speaker,
    text: pickRandom(RUN_WARNINGS),
    duration: 3.2,
  }),
  skipClass: (speaker = 'Navbatchi o‘qituvchi'): DialogueLine => ({
    speaker,
    text: pickRandom(SKIP_CLASS_WARNINGS),
    duration: 3.4,
  }),
  lateEntry: (speaker = 'O‘qituvchi'): DialogueLine => ({
    speaker,
    text: pickRandom(LATE_ENTRY_WARNINGS),
    duration: 3.5,
  }),
  guardAskPass: (): DialogueLine => ({
    speaker: 'Qorovul',
    text: 'Xayrli tong! Kirish kartangni ko‘rsatib o‘t.',
    duration: 3.6,
  }),
  guardPassOk: (): DialogueLine => ({
    speaker: 'Qorovul',
    text: 'Yaxshi, bemalol kir. O‘qishda omad!',
    duration: 3.2,
  }),
  journalPickup: (): DialogueLine => ({
    speaker: 'O‘qituvchi (101)',
    text: 'Sinf jurnalini 3-qavat o‘qituvchilar xonasiga (310) olib bor.',
    duration: 4.0,
  }),
  journalDelivered: (): DialogueLine => ({
    speaker: 'O‘qituvchilar xonasi',
    text: 'Rahmat! Jurnalni joyiga qo‘ydim.',
    duration: 3.4,
  }),
  messagePickup: (): DialogueLine => ({
    speaker: 'O‘qituvchi (201)',
    text: 'Qabulxonaga dars boshlanganini yetkazib qo‘y.',
    duration: 3.8,
  }),
  messageDelivered: (): DialogueLine => ({
    speaker: 'Qabulxona',
    text: 'Tushunarli, rahmat!',
    duration: 3.0,
  }),
};
