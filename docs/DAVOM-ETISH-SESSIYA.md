# Topshirish: hikoya o'yini sessiyasi (2027-01-01)

Bu sessiyaning ishi vaqtincha boshqa joyga o'tadi va **9-yanvarga o'tar kechasi** qaytib olinadi. Qaytarishda shu faylning 1–4-bo'limlarini yangilang.

Avval o'qing: `CLAUDE.md`, `docs/HANDOFF.md`, `docs/DAVOM-ETISH.md` (qarorlar, ziddiyatda shu ustun), `docs/1-BOB-HALQALAR.md` (1-bob rejasi), `docs/SSENARIY.md` (7 bob).

## 1. Nima tayyor

Hammasi `main`da va saytda. Ish branch'i `claude/upbeat-babbage-o1wvvo` `main` bilan bir xil. Yo'li: `/#/ichki-maktab` (eski 1-bob `/#/ichki` o'zgarmagan).

| Qism | Kod | Commit |
|---|---|---|
| Haqiqiy maktabda 20 halqa, saqlash 7 va 14, koridor, kutubxona (L), faollar zali (Z), oshxona (O) o'zgarishlari | `src/story/maktab/` | oldingi commitlar |
| Hovli (H) va sport zali (S) | `yard.ts`, `yardChanges.ts`, `cat.ts`, `gym.ts`, `gymChanges.ts` | `10de0b9` |
| Dilnozaning 10 ta yashirin izi, telefonda suratga olish, suratlar daftari | `traces.ts`, `ui/Photos.tsx`, `MaktabGame.photograph()` | `81b00d0` |
| Interfeys: plitali tugmalar, to'liq sozlamalar, yorug'lik, Sardorning rasmi, pauzada suratlar | `src/story/ui/`, `PhoneOverlay.tsx` (`poster`) | `c8dc652` |

## 2. Yarim qolgan

- Kodda yarim qolgan ish yo'q.
- 5-bosqichdan faqat izlar qilindi. Voqealar, qo'rqinchli qatlam va yakun boshlanmagan.
- Hozir 20-halqada faqat oddiy tugash sahifasi chiqadi (`finish()`), 202-xona yakuni yo'q. Topilgan izlar soni hali yakunga ta'sir qilmaydi.
- Kirish zalida mudrayotgan Ergash aka yo'q (o'tirish animatsiyasi yo'q).
- Yangi gaplarning ovozi yo'q, faqat yozuvi chiqadi (5-bo'lim).

## 3. Merge kutayotgan branch'lar

Yo'q. Eski `origin/docs-reja` va `origin/postfx-gta-look` (2026-yil 14–15-dekabr) `main`ga qo'shilmagan, bu sessiyaniki emas. Botiralidan so'ramasdan merge qilmang yoki o'chirmang.

## 4. Keyingi ishlar (tartib bilan)

Katta yangi hikoya qismi avval branch'da, `main`ga faqat Botiralining "ha"sidan keyin.

1. **4 ta katta voqea** (`1-BOB-HALQALAR.md`, 4-bo'lim). Har biri bir o'yinda bir marta.
   - A, 4-halqa: Ergash aka koridorni aylanadi va 204-xonaga kirib yo'qoladi. Oldinga = +1, orqaga = hisob o'zgarmaydi. Diqqat: 204 endi izlar uchun doim ochiq, u kirgandan keyin xona bo'sh ko'rinishi kerak.
   - B, 9-halqa: kutubxonada chiroq o'chadi, faqat telefon nuri. Oddiy baholanadi.
   - C, 13-halqa: doskada "ERTAGA KELMASIN" o'zi yoziladi. Bu anomaliya, orqaga qaytiladi. 204 doskasida `clue_chalk` izi ham bor, to'qnashmasin.
   - D, 17-halqa: Dilnozaning ovozli xabari, keyin kontakt "Noma'lum raqam"ga aylanadi.
2. **10 ta qo'rqinchli anomaliya** `x_*` (5a-bo'lim).
3. **Yakun:** 202-xona eshigi, sumka, ikki xat, ertalab. 8 va undan ko'p iz = to'liq yakun.
4. **6-bosqich:** `/#/ichki` o'rniga yangi o'yin, boshdan oxir o'tish, haqiqiy telefonda tezlik.
5. **2-bob** haqiqiy maktabda, marosim old hovlida.

## 5. Botiralining ochiq qarorlari

- 4 ta voqeani boshlash so'ralgan, javob hali yo'q.
- Qahramon va Tursunoy opaning ovozi tanlanmagan. VoiceLab krediti tugagan (19+ yozuv va yangi gaplar kutmoqda). Kirishdagi Ergash akaning 3 ta o'zgargan gapi ham ovozsiz.
- Muzey maktabning qayerida bo'lishi (2-bob uchun).
- Pullik reklamadan oldin litsenziyasi to'g'ri kelmaydigan 3 ta mashina modelini almashtirish.
- Tashkent rejasining 5 va 6-bosqichi (`docs/TASHKENT-DRIVE-DAN-YAXSHIROQ.md`).

Berilgan qoidalar: Tashkent Drive'dan hech narsa nusxalanmaydi, faqat g'oya; ko'chalarda odam kerak emas; qora tanli o'quvchi kerak emas; haqiqiy o'qituvchi ismi ishlatilmaydi; quvish va qon yo'q.

## 6. Texnik eslatmalar

- **Deploy:** `main`ga push, VPS 2 daqiqa ichida o'zi tortadi va yig'adi. Tekshirish: sahifadagi `assets/index-*.js` nomi o'zgaradi. Topilmagan fayl ham 200 va `text/html` (1320 bayt) qaytaradi, shuning uchun `content-type`ga qarang.
- **Yig'ish:** `npx tsc -b && npx vite build`. `tsc -b` `tsconfig.tsbuildinfo`ni o'zgartiradi, committan oldin `git checkout -- tsconfig.tsbuildinfo`.
- **Test:** `sh docs/tools/story-tests/run.sh <fayl> [argument]` (Playwright va Chromium global o'rnatilgan bo'lsin; `NOBUILD=1` qayta yig'maydi; rasmlar `/tmp/story-test/gy`). Server bitta portda, testlar birma-bir yursin.
  - `wt.mjs` 10 ta izga yurib borish va qoidalar; `traces-sim.mjs` izlar soni hisobi
  - `wg wh wo wl wz` sport zali, hovli, oshxona, kutubxona, zal yo'llari. Yopiq yo'llardagi `STUCK` kutilgan natija.
  - `st stz sto sth stg` har o'zgarish o'chganda xona asliga qaytishi
  - `dc.mjs` chizish soni (maqsad 450 atrofida); `ui.mjs 844 390 1 tel home` yoki `game` interfeys rasmlari
- **Sinov yo'li:** `/#/ichki-maktab-debug` `window.__km`ni ochadi: `startInCorridor(n)`, `force(id)`, `debugView(x,y,z,yaw)`, `step(dt)`, `traces.only(g, id)`.
- **O'lchovlar:** 1-qavat 0.75, 2-qavat 4.25. G'arbiy zinadan pastga = oldinga, yon zinadan yuqoriga = orqaga. Yo'llar: `K L Z O H S`.
- **Anomaliya** = `{id, level, on, off, tick?, ready?}`; `off` hamma narsani qaytarishi shart.
- **Lift oynasi** `transmission` 0 bo'lib qolsin, aks holda maktab ikki marta chiziladi.
- **Ovozlar** faqat haqiqiy yozuv (CC0 yoki VoiceLab), manbasi `CREDITS.md`ga. Interfeys rasmlari Magic Patterns'da yasalgan.
- **Tekshirilmagan:** haqiqiy telefonda FPS va ovoz balandligi.
