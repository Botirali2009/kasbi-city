import { BY_COUNT, INTRO, ON_MISTAKE, type Line } from '../navbatchi/story';

/** Ergash aka at the reception desk. The rule names the stairs, because here they are the way on and the way back. */
export const START: Line[] = [
  ...INTRO.slice(0, 4),
  { who: 'guard', via: 'voice', text: "Bir gapni eslab qol: kechasi tepada g'alati narsalar bo'lib turadi." },
  INTRO[5],
  { who: 'guard', via: 'voice', text: "Ko'rsang, bilasan. Hech narsa o'zgarmagan bo'lsa, yo'lak oxiridagi zinadan pastga tush." },
  { who: 'guard', via: 'voice', text: "Biror narsa o'zgargan bo'lsa, orqaga qaytib, raqam yozilgan zinadan yuqoriga chiq. Raqam yigirmaga yetsa, xonang o'sha yerda." },
  { who: 'guard', via: 'voice', text: "Zina ro'paramda. Tepaga chiqib o'ngga bur, yo'lakning oxiridagi zinagacha bor. Men shu stolda o'tiraman, kerak bo'lsa interkomdan aytaman." },
];

export const COUNT_LINES: Record<number, Line[] | 'sms'> = {
  1: BY_COUNT[1],
  2: BY_COUNT[2],
  3: BY_COUNT[3],
  5: 'sms',
  7: [{ who: 'me', via: 'thought', text: "Bo'r bilan belgi qo'yaman. Adashsam ham, shu yerdan boshlayman." }],
  10: BY_COUNT[5],
  12: BY_COUNT[6],
  14: [{ who: 'me', via: 'thought', text: "Yana bitta belgi. Endi ortga qaytmayman." }],
  19: BY_COUNT[7],
};

/** On the way to the library for the first time. */
export const WEST_SHUT: Line = { who: 'me', via: 'thought', text: "Zina yopiq... Kutubxona tomondan aylanib o'taman." };
/** The first time something falls in another room. */
export const ELSEWHERE: Line = { who: 'me', via: 'thought', text: "Boshqa xonada nimadir taqirladi... Men faqat shu yo'lakka qarashim kerak." };
/** The first breath behind you: it is not a change of the corridor. */
export const BREATH: Line = { who: 'me', via: 'thought', text: "Orqamda kimdir... Yo'q. Hech kim yo'q. Raqamga aloqasi yo'q bu." };
export const HALL_SHUT: Line = { who: 'me', via: 'thought', text: "Yana yopiq... Bu safar zal orqali o'taman." };
export const HALL_IN: Line[] = [{ who: 'guard', via: 'intercom', text: "Zalga kirdingmi? Sharlarni yorib yuborma, direktor ertalab birma-bir sanaydi." }];
export const HALL_BELLS: Line[] = [{ who: 'me', via: 'thought', text: "Bu qo'ng'iroqlarni Dilnoza bilan osgandik... nega buni endi esladim?" }];
export const CANTEEN_WAY: Line = { who: 'me', via: 'thought', text: "G'arbiy zina yopiq. Kutubxona yo'lagining oxirida orqa zina bor, oshxona orqali o'taman." };
/** Sardor again, on the rear stairs. */
export const CALL_AGAIN: Line[] = [
  { who: 'friend', via: 'phone', text: "Hali ham maktabdamisan? Bitta sumkani olib chiqish shuncha vaqt oladimi?" },
  { who: 'friend', via: 'phone', text: "Dilnozaning oyisi qo'ng'iroq qildi, u uyga bormabdi. Ko'rsang, darrov ayt." },
  { who: 'me', via: 'phone', text: "Bilmadim, Sardor. Bu yerda vaqt boshqacha o'tyapti." },
  { who: 'friend', via: 'phone', text: "Falsafa qilma, tez chiq!" },
];
export const CANTEEN_IN: Line[] = [
  { who: 'guard', via: 'intercom', text: "Osh hidi kelyaptimi? Oshpaz opa ertaga uchun hammasini tayyorlab ketgan. Qozonga tegma." },
  { who: 'guard', via: 'intercom', text: "Hammasi joyida bo'lsa, oshxonadan chiqib, zinadan ko'taril. G'alati narsa ko'rsang, tushgan zinangdan ortga qayt." },
];
export const YARD_WAY: Line = { who: 'me', via: 'thought', text: "G'arbiy zina yana yopiq. O'rtadagi zina ochiq... Hovli orqali aylanib o'taman." };
export const YARD_GUARD: Line[] = [{ who: 'guard', via: 'voice', text: "Hovliga chiqyapsanmi? Darvoza qulf, u yoqqa urinma. Mushukka ham non berma, semirib ketdi." }];
export const YARD_IN: Line[] = [
  { who: 'me', via: 'thought', text: "Ertangi sahna... Hali yarmi ham bitmabdi." },
  { who: 'me', via: 'thought', text: "Oshxona tarafdagi yon eshikning chirog'i yoniq. Hammasi joyida bo'lsa, o'sha yerdan kiraman. Bo'lmasa, kelgan yo'limdan ortga." },
];
export const CAT_LOOK: Line[] = [{ who: 'me', via: 'thought', text: "Bu mushuk menga \"yana sen-a\" degandek qarayapti." }];
export const GYM_WAY: Line = { who: 'me', via: 'thought', text: "G'arbiy zina yopiq, ko'prik ham. Pastga tushib, sport zali tomondan aylanib o'taman." };
export const GYM_IN: Line[] = [
  { who: 'me', via: 'thought', text: "Shu yerda Sardor bilan har kuni to'p o'ynardik. Ertadan keyin bu ham tugaydi." },
  { who: 'guard', via: 'intercom', text: "Sport zalidamisan? To'pni joyiga qo'y, ertalab jismoniy tarbiya o'qituvchisi sanaydi." },
  { who: 'me', via: 'thought', text: "Hammasi joyida bo'lsa, yo'lakdagi yon zinadan ko'tarilaman. Bo'lmasa, tushgan zinamdan ortga." },
];
export const LIBRARY_IN: Line[] = [{ who: 'guard', via: 'intercom', text: "Kutubxonaga kirdingmi? Kitoblarga tegma, kutubxonachi opa ertalab sanaydi." }];
export const LIBRARY_LIST: Line[] = [{ who: 'me', via: 'thought', text: "\"Dilnoza K. — O'tkan kunlar\". Kitobni qaytarmabdi... ertaga ham kelmaydimi?" }];

/** After the first picture of a trace. */
export const TRACE_TOLD: Line = { who: 'me', via: 'thought', text: "Dilnozadan qolgan iz... Raqamga aloqasi yo'q buning. Suratga olib yuraman, yana bo'lsa kerak." };
export const MISTAKE_LINES: Line[] = ON_MISTAKE;
export const MARK_LINE: Line = { who: 'me', via: 'thought', text: "Belgim joyida... raqam nolga emas, belgimga qaytdi." };

// ---- the four big moments of chapter 1 (events.ts); none of these has a recording yet, they are subtitles
/** A, loop 4: he passes you in the corridor with his torch. */
export const A_PASS: Line[] = [
  { who: 'guard', via: 'voice', text: 'Hali ham shu yerdamisan? Men har kecha shu payt bir aylanaman.' },
  { who: 'guard', via: 'voice', text: "Eshiklarni tekshiryapman. Sen yo'lingdan qolma." },
];
export const A_DOOR: Line = { who: 'guard', via: 'voice', text: 'Bu xona ochiq qolibdi...' };
/** A, loop 5: he was at his desk the whole time. */
export const A_SEEN: Line = { who: 'guard', via: 'intercom', text: 'Interkomdan gapiryapman, bolam. Men joyimdan bir qadam ham chiqmadim.' };
export const A_ASLEEP_NOT: Line = { who: 'me', via: 'thought', text: "Lekin u hozirgina yonimdan o'tdi... 204-ga kirdi." };
/** B, loop 9. */
export const B_DARK: Line[] = [{ who: 'guard', via: 'intercom', text: "Svet o'chdi! Qo'rqma, hozir rubilnikni ko'taraman. Telefoningni yoq." }];
export const B_BACK: Line[] = [{ who: 'guard', via: 'intercom', text: 'Yondi... Lekin men hali rubilnikka yetmagandim.' }];
/** C, loop 13, once the loop is judged. */
export const C_THOUGHT: Line = { who: 'me', via: 'thought', text: 'Kimdir ertaga kelishini istamayapti... Kim?' };
/** D, loop 17: her voice message, then the thought. */
export const D_HEARD: Line = { who: 'dilnoza', via: 'phone', text: 'Sen ham eslaysanmi?' };
export const D_THOUGHT: Line = { who: 'me', via: 'thought', text: "Bu... o'sha raqam edi." };
/** What the chat with her held before it went. */
export const DILNOZA_OLD: { me: boolean; text: string; time?: string }[] = [
  { me: false, text: "Oxirgi qo'ng'iroqqa nima kiyasan?", time: '22-may' },
  { me: true, text: "Bilmadim. Oq ko'ylak bo'lsa kerak" },
  { me: false, text: 'Kechqurun zalni bezaymiz, kelasanmi?', time: '24-may' },
  { me: true, text: 'Kelaman' },
];
/** The first time up, gone east instead of west. */
export const WAY_BACK: Line = { who: 'me', via: 'thought', text: "Ergash aka o'ngga bur degandi... Narigi zina yo'lakning u boshida." };
