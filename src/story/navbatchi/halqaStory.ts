/**
 * Script of chapter 2 "Halqa" (25 May, the last-bell day that repeats 07:00–10:45), first slice:
 * waking at home, the guard at the entrance, the class journal in 202, the silent bell.
 */
import type { Line } from './story';

export const H_START = 7 * 3600;
export const H_SCHOOL = 7 * 3600 + 50 * 60;
export const H_BELL_AT = 10 * 3600 + 45 * 60;
/** Game seconds per real second: 07:00–10:45 takes about 18 real minutes. */
export const H_RATE = 12.5;
export const H_FAST = 10;

export const H_MOM: Line = { who: 'mom', via: 'voice', text: 'Nonushta qil, kechikasan!', dur: 2.6 };
export const H_MOM_2: Line = { who: 'mom', via: 'voice', text: "Choy damladim. Oxirgi qo'ng'iroqqa och borma!", dur: 3.2 };

/** First thought after Sardor's text, by day of the loop. */
export const H_WAKE_THOUGHT = (day: number): Line =>
  day <= 1
    ? { who: 'me', via: 'thought', text: "Yana 25-may... Kecha 202-xonadan keyin nima bo'lganini eslamayman." }
    : day === 2
      ? { who: 'me', via: 'thought', text: "Yana 07:00. Yana shu SMS. Kun qaytadan boshlandi." }
      : { who: 'me', via: 'thought', text: "Uchinchi marta... Har gal 10:45 da hammasi qaytadi." };

/** A new message from the unknown number every loop. */
export const H_UNKNOWN = [
  'Sen eslaysan. Boshqalar eslamaydi.',
  "Jurnalni ko'rdingmi? U yerda mening ismim bor edi.",
  "Tursunoy opadan muzeydagi qo'ng'iroqni so'ra.",
];

export const H_GUARD_1: Line[] = [
  { who: 'guard', via: 'voice', text: 'Assalomu alaykum, bitiruvchi! Bugun katta kun.' },
  { who: 'me', via: 'voice', text: "Aka, kechasi kalitni sizdan olgan edim-ku, 202 ning..." },
  { who: 'guard', via: 'voice', text: "Kechasi? Kechasi maktabda hech kim qolmagan. O'zim qulflab ketganman." },
  { who: 'me', via: 'thought', text: "Eslamaydi... Hech kim eslamaydi." },
];

/** From the second loop: you already know what he will say. */
export const H_GUARD_2: Line[] = [
  { who: 'guard', via: 'voice', text: 'Assalomu alaykum, bitiruvchi! Bugun katta...' },
  { who: 'me', via: 'voice', text: "...katta kun, bilaman. Kechasi hech kim qolmagan, o'zingiz qulflab ketgansiz." },
  { who: 'guard', via: 'voice', text: '...Ha. Qayerdan bilding?' },
];

export const H_INTERCOM: Line[] = [{ who: 'teacher', via: 'intercom', text: "11-B o'quvchilari, sinf soati 202-xonada." }];

/** Gulnora opa in 202, at her desk. */
export const H_TEACHER_1: Line[] = [
  { who: 'teacher', via: 'voice', text: "Keldingmi? Bugun oxirgi qo'ng'iroqni sen chalasan, tayyormisan?" },
  { who: 'me', via: 'voice', text: 'Ha, opa.' },
  { who: 'teacher', via: 'voice', text: "Jurnal stolda, davomatni tekshirib qo'y. Men zalga tushib kelaman." },
];

/** From the second loop: you answer before she asks. */
export const H_TEACHER_2: Line[] = [
  { who: 'teacher', via: 'voice', text: "Keldingmi? Bugun oxirgi qo'ng'iroqni..." },
  { who: 'me', via: 'voice', text: "...men chalaman, tayyorman. Jurnalni ham tekshiraman, siz zalga tushavering." },
  { who: 'teacher', via: 'voice', text: '...Mayli. Bugun negadir hamma gapimni oldindan bilasan.' },
];

export const H_JOURNAL_FIRST: Line[] = [
  { who: 'me', via: 'thought', text: "Davomat ro'yxati... To'rtinchi qator bo'sh." },
  { who: 'me', via: 'thought', text: "Lekin qog'ozda o'chirilgan ism izi bor: D... Dilnoza. Rasmga olib qo'yaman." },
];

export const H_JOURNAL_AGAIN: Line[] = [
  { who: 'me', via: 'thought', text: "Shu bo'sh qator. Har kuni o'chiriladi, har kuni izi qoladi." },
];

export const H_BELL: Line[] = [
  { who: 'me', via: 'thought', text: "10:45... Qo'ng'iroq chalinishi kerak edi. Ovozi yo'q.", dur: 3.4 },
];
