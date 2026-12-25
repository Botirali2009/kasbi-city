/**
 * Script of chapter 1 "Kechki navbatchi" (24 May, night before the last bell).
 * Lines are timed; the game plays one sequence at a time and shows lines as subtitles.
 */
export type Speaker = 'guard' | 'friend' | 'me' | 'unknown';
export type Via = 'voice' | 'intercom' | 'phone' | 'thought';

export interface Line {
  /** 'give': the guard hands you the key while saying it. */
  act?: 'give';
  who: Speaker;
  text: string;
  via: Via;
  /** seconds on screen; default from length */
  dur?: number;
}

export type PhoneState =
  | { mode: 'ringing'; who: Speaker; time: string }
  | { mode: 'call' | 'ended'; who: Speaker; seconds: number; time: string; glitch?: boolean }
  | { mode: 'sms'; who: Speaker; text: string; time: string }
  | null;

export const NAMES: Record<Speaker, string> = {
  guard: 'Ergash aka',
  friend: 'Sardor',
  me: 'Siz',
  unknown: "Noma'lum raqam",
};

export const lineDur = (l: Line) => l.dur ?? Math.min(6.5, 1.6 + l.text.length * 0.055);

export const INTRO: Line[] = [
  { who: 'guard', via: 'voice', text: "Hali ketmadingmi? Soat o'ndan oshdi-ku, bolam." },
  { who: 'guard', via: 'voice', text: "Zalni bezab bo'ldinglarmi? Ertaga oxirgi qo'ng'iroq, direktor hammasini tekshiradi." },
  { who: 'guard', via: 'voice', act: 'give', text: "Sumkangni sinfda qoldiribsan. Mana, 202-xonaning kaliti. Olib, keyin uyga ket." },
  { who: 'guard', via: 'voice', text: "Bir gapni eslab qol: koridorda g'alati narsa ko'rsang, orqaga qayt. Hammasi joyida bo'lsa, oldinga yur." },
  { who: 'me', via: 'voice', text: "G'alati narsa? Masalan, nima?" },
  { who: 'guard', via: 'voice', text: "Ko'rsang, o'zing bilasan. Devordagi raqam sakkizga yetsa, xonang o'sha yerda bo'ladi." },
  { who: 'guard', via: 'voice', text: "Zina eshikdan chiqqanda o'ng qo'lda. Men shu yerdaman, kerak bo'lsa interkomdan aytaman.", dur: 4.2 },
];

export const CALL: Line[] = [
  { who: 'friend', via: 'phone', text: "Allo! Hali maktabdamisan?" },
  { who: 'me', via: 'phone', text: "Ha, ikkinchi qavatdaman. Sumkamni olib chiqaman." },
  { who: 'friend', via: 'phone', text: "Tezroq chiq. Ertaga oxirgi qo'ng'iroq, kechikma! Soat 07:30 da maktab oldida." },
  { who: 'friend', via: 'phone', text: "Aytgancha, bolalar ikkinchi qavat kechasi g'alati bo'ladi deyishyapti..." },
  { who: 'friend', via: 'phone', text: "...eshityapsanmi? ...koridor... qayt...", dur: 2.6 },
];

/** Exactly the words Sardor said last night: the player notices the morning repeats. */
export const MORNING_SMS = "Bugun oxirgi qo'ng'iroq, kechikma! Soat 07:30 da maktab oldida.";
export const MORNING_THOUGHT: Line = { who: 'me', via: 'thought', text: "Bu gapni... kecha ham eshitgandim." };

/** One line after reaching each count for the first time. */
export const BY_COUNT: Record<number, Line[] | 'sms'> = {
  1: [{ who: 'guard', via: 'intercom', text: "Sumkangni topdingmi? Shoshilma, yaxshilab qara." }],
  2: [{ who: 'guard', via: 'intercom', text: "Kuler bulduryapti, eshityapsanmi? Men uni kechqurun o'chirib qo'ygandim." }],
  3: [{ who: 'guard', via: 'intercom', text: "Soat nechi bo'ldi? Mening soatim to'xtab qolibdi." }],
  4: 'sms',
  5: [{ who: 'guard', via: 'intercom', text: "Sen kimsan o'zi? Men bugun maktabda hech kimni qoldirmagandim." }],
  6: [{ who: 'unknown', via: 'intercom', text: "...qo'ng'iroq... yana... chalinadi..." }],
  7: [{ who: 'me', via: 'thought', text: "Yana bitta. Keyin xonamga yetaman." }],
  8: [{ who: 'me', via: 'thought', text: "202... Eshik tagidan yorug'lik tushyapti." }],
};

export const UNKNOWN_SMS = '25-may · 07:30';

export const ON_MISTAKE: Line[] = [
  { who: 'guard', via: 'intercom', text: "Nimadir o'zgarganini sezmadingmi? Unda orqaga qaytish kerak edi." },
  { who: 'guard', via: 'intercom', text: "Yana boshidan. Yaxshilab qara." },
  { who: 'me', via: 'thought', text: "Raqam yana nolga tushdi..." },
];
