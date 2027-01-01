/**
 * Script of chapter 1 "Kechki navbatchi" (24 May, night before the last bell).
 * Lines are timed; the game plays one sequence at a time and shows lines as subtitles.
 */
export type Speaker = 'guard' | 'friend' | 'me' | 'unknown' | 'mom' | 'teacher' | 'tursunoy' | 'dmom' | 'dilnoza';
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
  | { mode: 'list'; title: string; members: string[]; time: string }
  | { mode: 'photo'; image: string; time: string }
  /** Chapter 2: a morning text you can answer; `replies` are the chips under it, `answer` her reply once you've sent one. */
  | {
      mode: 'thread';
      who: Speaker;
      time: string;
      /** `voice`: a voice message of that many seconds instead of text. */
      msgs: { me: boolean; text: string; time?: string; voice?: number }[];
      replies?: string[];
      /** How far the voice message has played, 0..1. */
      play?: number;
      /** The screen stutters, as if something is being taken off it. */
      glitch?: boolean;
    }
  /** Chapter 2: her locked phone, asking for a four-digit code. */
  | { mode: 'lock'; time: string; entered: string; wrong: number }
  | null;

export const NAMES: Record<Speaker, string> = {
  guard: 'Ergash aka',
  friend: 'Sardor',
  me: 'Siz',
  unknown: "Noma'lum raqam",
  mom: 'Oyim',
  teacher: 'Gulnora opa',
  tursunoy: 'Tursunoy opa',
  dmom: 'Oyijonim',
  dilnoza: 'Dilnoza',
};

export const lineDur = (l: Line) => l.dur ?? Math.min(6.5, 1.6 + l.text.length * 0.055);

export const INTRO: Line[] = [
  { who: 'guard', via: 'voice', text: "Hali ketmadingmi? Soat o'ndan oshdi-ku, bolam." },
  { who: 'guard', via: 'voice', text: "Zalni bezab bo'ldinglarmi? Ertaga oxirgi qo'ng'iroq, direktor hammasini tekshiradi." },
  { who: 'guard', via: 'voice', act: 'give', text: "Sumkangni sinfda qoldiribsan. Ertaga lentangsiz chiqasanmi? Mana, 202-xonaning kaliti. Olib, keyin uyga ket." },
  { who: 'guard', via: 'voice', text: "Dilnoza qizim ham zaldan chiqmadi shekilli. Ko'rsang, pastga tushsin, deb ayt." },
  { who: 'guard', via: 'voice', text: "Bir gapni eslab qol: ikkinchi qavatda g'alati narsa ko'rsang, orqaga qayt. Hammasi joyida bo'lsa, oldinga yur. Bu eski qorovullarning gapi." },
  { who: 'me', via: 'voice', text: "G'alati narsa? Masalan, nima?" },
  { who: 'guard', via: 'voice', text: "Ko'rsang, o'zing bilasan. Devordagi raqam sakkizga yetsa, xonang o'sha yerda bo'ladi." },
  { who: 'guard', via: 'voice', text: "Zina eshikdan chiqqanda o'ng qo'lda. Men shu yerdaman, kerak bo'lsa interkomdan aytaman.", dur: 4.2 },
];

export const CALL: Line[] = [
  { who: 'friend', via: 'phone', text: "Allo! Hali maktabdamisan? Dilnoza siz bilan emasmi? Telefonini olmayapti." },
  { who: 'me', via: 'phone', text: "Ko'rmadim. Ikkinchi qavatdaman, sumkamni olib chiqaman." },
  { who: 'friend', via: 'phone', text: "Tezroq chiq, ertaga erta turasan. Oxirgi qo'ng'iroq, kechikma! Soat 07:30 da maktab oldida." },
  { who: 'friend', via: 'phone', text: "Aytgancha, bolalar ikkinchi qavat kechasi g'alati bo'ladi deyishyapti..." },
  { who: 'friend', via: 'phone', text: "...eshityapsanmi? ...koridor... qayt...", dur: 2.6 },
];

/** Exactly the words Sardor said last night: the player notices the morning repeats. */
export const MORNING_SMS = "Oxirgi qo'ng'iroq, kechikma! Soat 07:30 da maktab oldida.";
export const MORNING_THOUGHT: Line = { who: 'me', via: 'thought', text: "Kecha telefonda ham aynan shu gapni aytgandi... so'zma-so'z." };

/** One line after reaching each count for the first time. */
export const BY_COUNT: Record<number, Line[] | 'sms'> = {
  1: [{ who: 'guard', via: 'intercom', text: "Sumkangni topdingmi? Dilnozani ko'rmadingmi?" }],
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

/** What you think when you turn back from each of the missing girl's traces (the first time). */
export const CLUE_THOUGHTS: Record<string, Line> = {
  clue_photo: { who: 'me', via: 'thought', text: "Suratdagi qizning yuzi o'chib ketibdi... Bu Dilnoza-ku." },
  clue_locker: { who: 'me', via: 'thought', text: "D.K. ... Dilnozaning shkafi. Ro'moli ham shu yerda qolibdi." },
  clue_music: { who: 'me', via: 'thought', text: "Bu kuyni Dilnoza zalda chalib yurgandi." },
  clue_chalk: { who: 'me', via: 'thought', text: "26-may yo'q? Bu nima degani?" },
  clue_phone: { who: 'me', via: 'thought', text: "Sardor qo'ng'iroq qilyapti... Bu Dilnozaning telefoni." },
  clue_ticket: { who: 'me', via: 'thought', text: "Novosibirsk? Ertaga ketyaptimi? Nega hech kimga aytmagan?" },
  clue_program: { who: 'me', via: 'thought', text: "Uning qo'shig'i dasturdan o'chib ketibdi..." },
  clue_bell: { who: 'me', via: 'thought', text: "Qo'ng'iroq... ustidan chizib qo'yibdi." },
  clue_count: { who: 'me', via: 'thought', text: "Bittasini o'chirishibdi. Kimni?" },
  clue_window: { who: 'me', via: 'thought', text: "202... Mening xonam. U o'sha yerdami?" },
};

/** The class group chat in the morning: everyone is there except her. */
export const CLASS_LIST = ['Aziza', 'Bekzod', 'Javohir', 'Kamola', 'Madina', 'Nodir', 'Sardor', 'Shahzoda', 'Siz', 'Umid'];
export const LIST_THOUGHT: Line = { who: 'me', via: 'thought', text: "Dilnoza... Nega uning ismi yo'q? Hech kim uni eslamaydimi?" };
/** In 202: what was in the bag, and why it matters for the rest of the story. */
export const BAG_LINES: Line[] = [
  { who: 'me', via: 'thought', dur: 4.0, text: "Sumkam... Lentam ham, ustozning xati ham shu yerda: \"Ertaga oxirgi qo'ng'iroqni sen chalasan.\"" },
  { who: 'me', via: 'thought', dur: 4.3, text: "Tagida yana bir qog'oz... \"Iltimos, chalma.\" Bu Dilnozaning qo'li." },
];
export const NOTE_THOUGHT: Line = { who: 'me', via: 'thought', text: "Kechagi xat... rasmini olgan ekanman. \"Iltimos, chalma.\" Nimani chalmay?" };
export const NOTEBOOK_THOUGHT: Line = { who: 'me', via: 'thought', text: "Uning daftaridan olgan suratim... telefonimda qolibdi. Demak, bu tush emas." };
