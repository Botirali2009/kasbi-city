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

/** A new message from the unknown number every morning (by how many mornings you have seen). */
export const H_UNKNOWN = [
  'Sen eslaysan. Boshqalar eslamaydi.',
  "Kecha 202-xonaga sen kirding. Men esa o'sha kechadan beri shu kunning ichida qoldim. Jurnalni ko'r.",
  "Tursunoy opadan muzeydagi qo'ng'iroqni so'ra.",
  "Ismimni aytsam ham, ertaga unutasan. O'zing top.",
];
/** After she has told you who she is. */
export const H_UNKNOWN_KNOWN = "Bugun ham chalinmaydi. Iltimos, chalma.";

/** What you can text back to the unknown number (the second only once you've seen the name in the journal). */
export const H_REPLY_WHO = 'Kimsan?';
export const H_REPLY_NAME = 'Dilnoza, bu sensanmi?';
export const H_ANSWER_WHO = "Bilasan. Shunchaki eslamaysan... hali.";
export const H_ANSWER_NAME = "...Ha. Meni faqat sen eslaysan. Iltimos, qo'ng'iroqni chalma.";
export const H_REVEAL_THOUGHT: Line = { who: 'me', via: 'thought', text: "Dilnoza menga yozyapti... Lekin qayerdan? Uni hech kim ko'rmayapti-ku." };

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
  { who: 'me', via: 'thought', text: "Lekin qog'ozda o'chirilgan ism izi bor: Dilnoza Karimova. Telefonimga rasmga olaman." },
  { who: 'me', via: 'thought', dur: 4.2, text: "Kun tartibi... Tursunoy opa muzeyda, tanaffusda qorovulxona ochiq. Kimdir uni eslashi kerak." },
];

export const H_JOURNAL_AGAIN: Line[] = [
  { who: 'me', via: 'thought', text: "Shu bo'sh qator. Har kuni o'chiriladi, har kuni izi qoladi." },
  { who: 'me', via: 'thought', text: "Muzey 09:15 gacha ochiq, qorovulning qutisi tanaffusda. 10:45 gacha ulgurishim kerak." },
];

export const H_BELL: Line[] = [
  { who: 'me', via: 'thought', text: "10:45... Qo'ng'iroq chalinishi kerak edi. Ovozi yo'q.", dur: 3.4 },
];

// ------------------------------------------------------------------ path: her phone
/** Her locker on the 2nd floor, between 202 and 203: not locked today. */
export const H_LOCKER_FIRST: Line[] = [
  { who: 'me', via: 'thought', text: "D.K. ... Dilnozaning shkafi. Qulflanmagan ekan." },
  { who: 'me', via: 'thought', text: "Ko'k ro'moli shu yerda. Yorlig'iga qo'lda yozilgan: 26.05." },
  { who: 'me', via: 'thought', text: "26-may... Ertangi sana. Hech qachon kelmaydigan kun." },
];
export const H_LOCKER_AGAIN: Line[] = [{ who: 'me', via: 'thought', text: "Ro'mol har kuni shu yerda. Yorliqda o'sha sana: 26.05." }];

/** The lost-property box opens at the 09:40 break. */
export const H_BREAK = 9 * 3600 + 40 * 60;
export const H_GUARD_BUSY: Line[] = [
  { who: 'guard', via: 'voice', text: "Hozir ota-onalar kelyapti, bolam, gaplashishga vaqtim yo'q. Tanaffusda kel." },
];
export const H_GUARD_ASK = 'Topilgan narsalar orasida telefon bormi?';
export const H_GUARD_NOTHING = "Hech narsa, aka.";
export const H_GUARD_BOX: Line[] = [
  { who: 'guard', via: 'voice', text: "Bor. Kecha kechqurun ikkinchi qavatda jiringlab yotgan ekan. Kimniki o'zi?" },
];
export const H_GUARD_MINE = 'Meniki.';
export const H_GUARD_NAME = 'Dilnoza Karimovaniki, 11-B.';
export const H_GUARD_DUNNO = 'Bilmayman.';
export const H_GUARD_LIE: Line[] = [
  { who: 'guard', via: 'voice', text: "Seniki? Ekranida boshqa rasm turibdi-ku. Yo'q, bolam, egasiga beraman." },
];
export const H_GUARD_GIVE: Line[] = [
  { who: 'guard', via: 'voice', text: "Karimova... Bunaqa o'quvchi esimda yo'q. Lekin g'ilofida D.K. deb yozilgan ekan." },
  { who: 'guard', via: 'voice', act: 'give', text: "Mayli, ol. Egasini topsang, berib qo'y." },
];
export const H_GUARD_LATER: Line[] = [{ who: 'guard', via: 'voice', text: "Unda bilganingda kelasan." }];
export const H_GUARD_BYE: Line[] = [{ who: 'guard', via: 'voice', text: "Yaxshi, bor, marosimga kechikma." }];
export const H_GUARD_DONE: Line[] = [{ who: 'guard', via: 'voice', text: "Telefonni egasiga berdingmi? Bugun hamma shoshib yuribdi." }];

/** Her phone asks for a four-digit code: the date on her scarf. */
export const H_DPHONE_CODE = '2605';
export const H_DPHONE_LOCKED: Line = { who: 'me', via: 'thought', text: "Parol so'rayapti. To'rtta raqam... Qayerdadir yozilgan bo'lishi kerak." };
export const H_DPHONE_CHAT: { me: boolean; text: string; time?: string }[] = [
  { me: false, time: '21:10', text: "Qizim, chiptalarni oldim. 26-may, ertalab soat 6 dagi poyezd." },
  { me: true, text: "Oxirgi qo'ng'iroqdan keyin to'g'ri vokzalgami?" },
  { me: false, text: "Ha. Novosibirskda dadang kutyapti. Sumkangni bugun yig'ib qo'y." },
  { me: true, text: 'Ertaga kelmasa edi...' },
  { me: false, text: 'Nima deding?' },
  { me: false, time: '22:47', text: 'Dilnoza, qayerdasan? Telefonni ol!' },
];
export const H_DPHONE_THOUGHT: Line[] = [
  { who: 'me', via: 'thought', text: "Ular ko'chib ketishyapti... 26-may ertalab, poyezdda." },
  { who: 'me', via: 'thought', text: "\"Ertaga kelmasa edi.\" Shuning uchun ertangi kun kelmayapti." },
];

// ------------------------------------------------------------------ path: the museum bell
/** Tursunoy opa is in the museum until the rehearsal starts. */
export const H_MUSEUM_UNTIL = 9 * 3600 + 15 * 60;
export const H_TURSUNOY_HI: Line[] = [
  { who: 'tursunoy', via: 'voice', text: "Kel, bolam. Bu qutilarni marosimga olib chiqishimiz kerak, yordam berib yubor." },
];
export const H_TURSUNOY_WHAT = 'Qanday narsalar bu?';
export const H_TURSUNOY_BELL = "Muzeydagi eski qo'ng'iroq haqida aytib bering.";
export const H_TURSUNOY_BELL_AGAIN = "Tokcha bo'sh, a, opa?";
export const H_TURSUNOY_LATER = 'Keyinroq kelaman, opa.';
export const H_TURSUNOY_THINGS: Line[] = [
  { who: 'tursunoy', via: 'voice', text: "1961 yildan beri yig'ilgan xotiralar: birinchi bitiruvchilarning surati, medallar, eski parta." },
  { who: 'tursunoy', via: 'voice', text: "Har yili oxirgi qo'ng'iroqda ko'rgazma qilamiz. Bolalar qarab ham qo'ymaydi-yu, baribir." },
];
export const H_TURSUNOY_LEGEND: Line[] = [
  { who: 'tursunoy', via: 'voice', text: "Eski qo'ng'iroqmi? Uni maktab ochilgan yili, 1961 yilda birinchi qo'ng'iroqda chalishgan." },
  { who: 'tursunoy', via: 'voice', text: "Rivoyat ham bor: kim uni ushlab, chin dildan tilak qilsa, kun o'sha tilakka bo'ysunarmish." },
  { who: 'tursunoy', via: 'voice', text: "Mana, shu tokchada turadi... Voy. Qayoqqa ketdi? Kecha shu yerda edi-ku." },
  { who: 'tursunoy', via: 'voice', text: "Kecha kechqurun... ko'k ro'molli bir qiz shu yerda turgandi. Kim edi u? Esimdan chiqibdi." },
  { who: 'me', via: 'thought', text: "Ko'k ro'mol. Dilnoza... Asl qo'ng'iroq yo'q. Unda marosimda chalinadigani qaysi?" },
];
export const H_TURSUNOY_LEGEND_2: Line[] = [
  { who: 'tursunoy', via: 'voice', text: "Ha... qayerdan bilding? Kecha shu yerda edi. Ko'k ro'molli bir qiz qarab turgandi." },
  { who: 'me', via: 'thought', text: "Har gal bir xil. Qo'ng'iroq 24-may kechasi yo'qolgan." },
];
export const H_TURSUNOY_BYE: Line[] = [{ who: 'tursunoy', via: 'voice', text: 'Mayli, bolam. Kechikma.' }];
export const H_SHELF: Line[] = [
  { who: 'me', via: 'thought', text: "Tokcha bo'sh. Yorliqda: \"Birinchi qo'ng'iroq, 1961\". Changda dumaloq iz qolibdi." },
];

/** All four traces are in your notebook. */
export const H_ALL_FOUND: Line[] = [
  { who: 'me', via: 'thought', text: "Jurnal, telefon, qo'ng'iroq, SMS... Hammasi bir joyga tushdi." },
  { who: 'me', via: 'thought', text: "Dilnoza tilak qilgan, asl qo'ng'iroq yo'qolgan. 10:45 da chalinadigani uniki emas." },
];
