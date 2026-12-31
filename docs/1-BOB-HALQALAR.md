# 1-bob "Kechki navbatchi" — halqama-halqa reja (1 soatlik versiya)

Yozildi: 2026-12-31. Asos: SSENARIY.md "1-bob" bo'limi, 1-bob Doc'i, repodagi hozirgi kod (`src/story/navbatchi/`, main f82364b).
Bu faqat reja, kod o'zgarmagan. Botirali ko'rib chiqadi, keyin Claude Code sessiyasiga beradi.

**Yangilandi 31-dekabr, 13:50:** Botirali qarori, 1-bob alohida yasalgan maktabda emas, ochiq saytdagi tayyor 3D maktabda o'tadi. Yo'l, xonalar va anomaliyalar shu maktabga moslandi (pastda 2a va 11-bo'lim).

**Yangilandi 31-dekabr, 13:55:** Botirali tuzatishi: to'liq yakun uchun 10 tadan 8 ta iz yetadi; izlar yo'l ustida emas, yashirin joyda (5-bo'lim); 1-bob biroz qo'rqinchli bo'ladi (5a-bo'lim).

**Yangilandi 31-dekabr, kechqurun:** `DAVOM-ETISH.md` qarorlariga moslandi va haqiqiy maktab kodi bilan solishtirildi (main a450453). O'zgargan joylar: 2a (yo'l va halqa usuli), 5 (ikki izning joyi), 6 (maktabda yo'q buyumlar), 7 (sonlar), 9, 10 va yangi 11-bo'lim (ko'chirish rejasi).

## 0. Hozir nima bor (koddan)

- `TARGET = 8`, faqat bitta koridor moduli (32 m, 201–205 eshiklar, kuler, shkaflar, e'lonlar taxtasi, deraza orqali hovli).
- 45 ta anomaliya (`ANOMALIES`), shundan 31 tasi "mayda" (`SUBTLE`), 5 ta Dilnoza izi (`CLUES`, hammasi 1-halqadan, 30% ehtimol, oxirida majburan chiqadi).
- `AnomalyBag` hamma anomaliya tugagach qayta aralashtiradi, ya'ni uzoq o'yinda takrorlanadi.
- Xato qilsang hisob 0 ga tushadi.
- Hikoya gaplari `BY_COUNT` da: 1, 2, 3 (Ergash aka), 4 (SMS), 5 ("Sen kimsan o'zi?"), 6 (noma'lum ovoz), 7, 8 (o'y).
- Raqam taxtasi bitta raqamli (7 segment).
- **Maktab:** `/#/ichki` ochiq saytning maktabini yuklamaydi. `NavbatchiGame.ts` o'z maktabini yasaydi: `corridorModule.ts` (umumiy 32 m koridor), `guardRoom.ts` (1-qavat va qorovulxona, ochiq sayt rejasiga qarab qayta chizilgan), `exterior.ts` (o'zining hovlisi va basketbol maydoni). Ochiq saytdan faqat `postFx`, `classroomFurniture`, `teacherAndBoards` olingan. Ochiq sayt maktabi esa `engine/schoolEngine.ts` + `interiorBuilder.ts` + `src/world/*` (kutubxona, faollar zali, oshxona, sport zali, hovli, kun-tun tsikli).

## 1. Hospital 666 va shunga o'xshash o'yinlardan saboq

- Hospital 666 sharhlarida eng ko'p shikoyat: bir xil anomaliyalar qavatdan qavatga takrorlanadi, farq topish zerikarli bo'lib qoladi. Bitta xato hammasini nolga tushirishi ham asabga tegadi. ([Vaporlens sharhlar xulosasi](https://vaporlens.app/app/2774380/hospital_666), [Steam](https://store.steampowered.com/app/2774380/Hospital_666))
- Bizda javobi: bir o'yinda bir anomaliya bir marta (pastda qoida), har 4–5 halqada yangi joy yoki voqea, 2 ta saqlash nuqtasi.

## 2. Asosiy qoidalar (kod uchun)

1. **Hisob 20 ga yetsa 202-xona.** Taxtada 0 dan 19 gacha raqam ko'rinadi, 20 da 202 eshigi yonadi. Taxtaga ikkinchi raqam kerak.
2. **Zonalar** (hammasi ochiq saytdagi maktabda bor, yo'li 2a-bo'limda): Koridor (K) — asosiy binoning 2-qavat koridori, 201–212. Kutubxona (L) va Faollar zali (Z) — chap blok, 2-qavat, YC ko'prigi orqali. Oshxona (O) — chap blok 1-qavat, orqa zina orqali. Hovli (H) — old hovli (oq ayvon, bayroqlar, skameykalar, chiroqlar, darvoza). Sport zali (S) — 1-qavat, sharqiy qanot, basketbol halqalari shu yerda. Basketbol maydoni haqiqiy maktabda hovlida emas, sport zalida. Yangi xona o'ylab topilmaydi.
3. **Xona birinchi marta chiqqanda doim oddiy.** O'yinchi uning "normal" holatini yod oladi. Anomaliya faqat ikkinchi kirishdan.
4. **Bir o'yinda bir anomaliya bir marta.** `AnomalyBag` o'rniga butun o'yin davomida saqlanadigan "ko'rilganlar" ro'yxati (xatodan keyin ham, saqlash nuqtasidan qaytganda ham). Har zonaning o'z to'plami bor. Topilgan iz qaytib chiqmaydi.
5. **Xatodan keyin:** hisob oxirgi saqlash nuqtasiga tushadi (0, 7 yoki 14). Keyingi bitta halqa oddiy (hozirgidek). Qayta o'tiladigan halqalarda yo'l ochilgan zonalardan tasodifiy tanlanadi, shunda bir xil yo'lni ikki marta yurmaysan.
6. **Qiyinlik:** har zonada birinchi 2 anomaliya aniq yoki o'rtacha, keyin mayda. 16-halqadan keyin (voqealardan tashqari) faqat mayda.
7. **Katta voqealar** qanday baholanishi oldindan aniq, o'yinchi aldanmasin: A (qorovul aylanishi) da oldinga yursang +1, orqaga qaytsang xato hisoblanmaydi, hisob o'zgarmaydi. B (chiroq o'chishi) oddiy baholanadi. C (doskadagi yozuv) anomaliyaning o'zi. D (Dilnozaning xabari) o'tish yo'lagida bo'ladi, keyingi koridor oddiy baholanadi. Har voqea bir o'yinda bir marta, xatodan keyin qaytmaydi.
8. **Saqlash nuqtalari 7 va 14.** Ko'rinishi o'yin ichida: o'yinchi raqam taxtasi yoniga bo'r bilan belgi chizadi ("VII", keyin "XIV"). Xatodan keyin belgi o'z joyida turadi, raqam unga tushadi. Saqlash brauzerga ham yoziladi (`localStorage`: hisob, topilgan izlar, ko'rilgan anomaliyalar, o'tilgan voqealar), sahifa yopilsa ham qoladi (Botirali qarori, 31-dekabr). `/#/ichki` ochilganda saqlash bo'lsa, 1-bob tugmasi ostida ikki tugma chiqadi: "Davom etish" (oxirgi saqlash nuqtasidan) va "Yangidan boshlash" (saqlash o'chadi, 0 dan).
9. **Biroz qo'rqinchli, lekin quvish va qon yo'q** (Botirali so'zi: "sal horror ham bo'lsin"). Qo'rquv tovush, chiroq va bir soniya ko'rinadigan siluetdan keladi (5a-bo'lim). Har bir qo'rqituvchi narsa anomaliya hisoblanadi, ya'ni ko'rsang orqaga qaytasan. Har halqada bo'ladigan fon tovushlari (shamol, bino g'ijirlashi, uzoqdagi itlar) 0-halqada o'rgatiladi va anomaliya emas.
10. **Har halqada hikoyadan yangi narsa:** gap, iz, voqea yoki yangi xona. Bo'sh halqa yo'q.

## 2a. Haqiqiy maktabda yo'l

Koordinatalar `interiorBuilder.ts` va `constants.ts` dan.

- **Boshlanish:** Ergash aka kirish zalidagi qabul (qorovul) stolida o'tiradi (atriumning g'arbiy tomoni, `corridorDetails.ts`). Haqiqiy maktabda alohida qorovulxona yo'q, shuning uchun `guardRoom.ts` dagi xona o'rniga shu stol. U kalitni beradi, o'yinchi markaziy ochiq zinadan (x 1.7..6.4) 2-qavat balkoniga chiqadi.
- **Koridor halqasi (K):** 2-qavat asosiy koridori, sharqiy yon zinadan (x 27.1..32.7) g'arbiy yon zinagacha (x −32.7..−27.1), taxminan 60 m. O'yinchi har doim sharqdan g'arbga yuradi. O'rtada balkon pastdagi kirish zaliga ochiq: qorovul stoli ham ko'rinadi, anomaliya pastda ham chiqishi mumkin. 202-xona 2-qavatda, derazasi old hovliga qaragan.
- **Qoida: pastga = oldinga, yuqoriga = orqaga.** Hammasi joyida bo'lsa, g'arbiy zinadan pastga tushasan. O'zgarish ko'rsang, istalgan yon zinadan yuqoriga chiqasan. Ikkalasida ham yana 2-qavatga chiqib qolasan.
- **Halqa qanday qaytadi:** surish zina oldida emas, ikki qavat orasidagi maydonchada bo'ladi. Zina oldida surib bo'lmaydi: g'arbda ro'parada 201-eshik va YC yo'li, sharqda 206-eshik va deraza turibdi. Marshlar esa hamma qavatda va ikkala tomonda bir xil (`buildStair`).
  - G'arbiy zinadan pastga: 1–2-qavat maydonchasidan sharqiy zinaning 2–3-qavat maydonchasiga (x +59.8, y +3.5). O'yinchi tushishda davom etadi va yana 2-qavatga chiqadi.
  - Yuqoriga: 2–3-qavat maydonchasidan sharqiy zinaning 1–2-qavat maydonchasiga (y −3.5, g'arbdan bo'lsa x +59.8 ham).
  - 1-qavatdan g'arbiy zina orqali yuqoriga (O va H dan qaytish, oldinga hisoblanadi): x +59.8, y o'zgarmaydi.
  - Surish faqat o'yinchi maydoncha devoriga qarab turganda, pastdagi koridor ko'rinmaganda ishlaydi.
- **Maydonchalarni tenglashtirish:** evakuatsiya rejasi faqat 1–2-qavat maydonchasida osilgan, 2–3 da yo'q; tor derazalardan ko'rinish ham boshqa. Hikoyada hamma maydonchaga bir xil reja osiladi, deraza oynasi tunda qorong'i bo'ladi.
- **Raqam taxtasi** bitta: sharqiy zinadan 2-qavatga chiqqan joyda. Bo'r belgilari ham shu yerda.
- **Yo'lni to'sish:** YC ko'prigi, markaziy zina va g'arbiy zinada hozir eshik yo'q, ochiq turibdi. Kerakmas yo'l "Nam pol" belgisi va tasma bilan yopiladi, lift "ishlamaydi". To'siq faqat o'yinchi ko'rmayotganda qo'yiladi yoki olinadi. Xona halqasida g'arbiy zina xonaga kirilgandan keyin ochiladi.
- **Faollar zali (Z):** koridor → YC ko'prigi → ro'paradagi ikki tabaqali eshik → zal → shu eshikdan ortga → g'arbiy zina pastga. Zaldan spine yo'lagiga yon eshik yo'q (yagona eshik z −1.35..1.35).
- **Kutubxona (L):** koridor → YC → spine yo'lagi shimolga → kutubxona eshigi (z ≈ −16.9) → shu yo'l bilan ortga → g'arbiy zina pastga. Orqa zina orqali qaytmaydi: chap blokning 1-qavati butunlay oshxona, o'yinchi uni 15-halqadan oldin ko'rib qo'yardi.
- **Oshxona (O):** spine yo'lagi oxiridagi orqa zina (x −46.6..−40.3, z −34.7..−30.8) pastga → oshxona → YC 1-qavat → g'arbiy zina yuqoriga.
- **Hovli (H):** koridor yarmi → markaziy zina pastga → kirish zali → ayvon → old hovli → YC 1-qavatining yon zinapoyasi → g'arbiy zina yuqoriga.
- **Sport zali (S):** koridor yarmi → markaziy zina pastga → 1-qavat koridori sharqqa → YD → sport zali → YD → sharqiy zina yuqoriga. Shunda 60 m bo'sh yo'l yurilmaydi.
- **Robototexnika va informatika** (spine yo'lagida) alohida zona emas, lekin yo'l yonidagi eshiklar sifatida anomaliya joyi bo'la oladi.
- **Yakun:** 20-halqada koridordagi haqiqiy 202-xona eshigi yonadi.

## 3. Halqalar

Belgilar: **Yo'l** — o'sha halqada yuriladigan zonalar. **A** — aniq, **O'** — o'rtacha, **M** — mayda anomaliya. Vaqt — xatosiz birinchi o'tish.

### I qism. Koridor (0–5): qoidani o'rganish

| Raqam | Yo'l | Anomaliya | Hikoya / voqea | Ovoz | Vaqt |
|---|---|---|---|---|---|
| Kirish | Kirish zali (qorovul stoli), markaziy zina | yo'q | Ergash aka kalit va qoida beradi, Dilnozani so'raydi | Ergash aka: 2 gap qayta yoziladi (7-bo'lim) | 4 daq |
| 0 | K | yo'q (o'rganish) | Sardor qo'ng'iroq qiladi: Dilnoza telefonini olmayapti | bor | 1.5 |
| 1 | K | A (eski ro'yxatdan) | Interkom: "Sumkangni topdingmi? Dilnozani ko'rmadingmi?" | bor | 1 |
| 2 | K | A | Interkom: kuler | bor | 1 |
| 3 | K | A yoki O' | Interkom: soati to'xtagan | bor | 1 |
| 4 | K | yo'q (voqea halqasi) | **VOQEA A: Ergash akaning tungi aylanishi** (pastda) | yangi, 3 gap | 3 |
| 5 | K | O' | Interkom: "Men xonamdan bir qadam ham chiqmadim." Keyin noma'lum raqamdan SMS "25-may · 07:30" | 1 yangi | 1.5 |

### II qism. Kutubxona (6–10)

| Raqam | Yo'l | Anomaliya | Hikoya / voqea | Ovoz | Vaqt |
|---|---|---|---|---|---|
| 6 | K + L (birinchi marta) | yo'q (o'rganish) | Kutubxonachi stolida "Qaytarilmagan kitoblar" varag'i: "Dilnoza K. — O'tkan kunlar". O'y: "Kitobni qaytarmabdi... ertaga ham kelmaydimi?" | Ergash aka interkom (yangi), o'y | 2.5 |
| 7 | K + L | O' | **SAQLASH 1.** O'yinchi bo'r bilan "VII" chizadi | o'y | 2.5 |
| 8 | K | O' yoki M | Interkom: "Kameradan qarayapman. Sen ko'rinmayapsan, faqat eshiklar o'zi ochilyapti." | yangi | 1 |
| 9 | K + L | bor yoki yo'q, chiroq yoqilgach baholanadi | **VOQEA B: Chiroq o'chishi** (pastda) | yangi, 2 gap | 3 |
| 10 | K | O' | Interkom: "Sen kimsan o'zi? Men bugun maktabda hech kimni qoldirmagandim." (hozirgi 5-halqadagi gap, ko'chiriladi) | bor | 1 |

### III qism. Faollar zali (11–14)

| Raqam | Yo'l | Anomaliya | Hikoya / voqea | Ovoz | Vaqt |
|---|---|---|---|---|---|
| 11 | K + Z (birinchi marta) | yo'q (o'rganish) | Kechqurun o'zlari bezagan zal. O'y: "Bu qo'ng'iroqlarni Dilnoza bilan osgandik... nega buni endi esladim?" Ergash aka: sharlar haqida hazil | yangi | 2.5 |
| 12 | K + Z | O' | Noma'lum ovoz interkomda: "...qo'ng'iroq... yana... chalinadi..." (hozirgi 6-halqadagi gap) | bor | 2 |
| 13 | K | **doska yozuvi = anomaliya** | **VOQEA C: Bo'sh sinfda yozuv** (pastda). Orqaga qaytish kerak | o'y | 2.5 |
| 14 | K + Z | M | **SAQLASH 2.** "XIV" belgisi | o'y | 2.5 |

### IV qism. Oshxona, hovli, sport zali (15–19)

| Raqam | Yo'l | Anomaliya | Hikoya / voqea | Ovoz | Vaqt |
|---|---|---|---|---|---|
| 15 | K + O (birinchi marta) | yo'q (o'rganish) | Orqa zinada Sardorning ikkinchi qo'ng'irog'i (kulgili, pastda). Oshxonada ertangi osh qozoni, stullar stol ustida | Sardor yangi, Ergash aka yangi | 2.5 |
| 16 | K + H (birinchi marta) | yo'q (o'rganish) | Kirish zalidan o'tganda Ergash aka stolida mudrab o'tiribdi. Old hovlida ertangi marosim sahnasi yarim qurilgan. Skameykada mushuk o'yinchiga "yana sen-a" degandek qaraydi (keyingi boblardagi bilimdon mushukning birinchi chiqishi). Interkom: osh haqida iliq gap | Ergash aka yangi | 3 |
| 17 | K | M | **VOQEA D: Dilnozadan g'alati xabar** (pastda) | Dilnoza yangi, 1 gap | 2 |
| 18 | K + S (birinchi marta) | yo'q (o'rganish) | Sport zali, basketbol halqalari. O'y: "Shu yerda Sardor bilan har kuni to'p o'ynardik. Ertadan keyin bu ham tugaydi." Interkom: to'p haqida | Ergash aka yangi | 3 |
| 19 | K + O, H yoki S | M | O'y: "Yana bitta. Keyin xonamga yetaman." (hozirgi 7-halqa gapi) | bor | 2.5 |
| 20 | K | — | 202 eshigi yonadi, sumka, ikki xat, ertalab (hozirgidek) | bor | 4 |

## 4. Katta voqealar

**VOQEA A (4-halqa). Ergash akaning tungi aylanishi.**
Balkondan pastga qarasang, qorovul stoli bo'sh. Koridorning narigi uchida chiroq nuri. Ergash aka sekin yurib keladi, eshiklarni tortib ko'radi. Yoningdan o'tayotib:
- "Hali ham shu yerdamisan? Men har kecha shu payt bir aylanaman."
- "Eshiklarni tekshiryapman. Sen yo'lingdan qolma."
U 204-xonaga kiradi: "Bu xona ochiq qolibdi..." Eshik yopiladi va u boshqa chiqmaydi. Halqada boshqa anomaliya yo'q. Oldinga yursang +1. Qo'rqib orqaga qaytsang ham xato emas, hisob joyida qoladi (2-qoida, 7-band). 5-halqada balkondan qarasang, Ergash aka stolida o'tiribdi va interkomdan: "Interkomdan gapiryapman, bolam. Men joyimdan bir qadam ham chiqmadim." Kim edi u, ochiq qoladi (2-bobda Ergash aka bu kechani eslamaydi).

**VOQEA B (9-halqa). Chiroq o'chishi.**
O'yinchi kutubxonaga kirganda butun qavatda chiroq o'chadi, telefon chirog'i o'zi yonadi. Interkom: "Svet o'chdi! Qo'rqma, hozir rubilnikni ko'taraman. Telefoningni yoq." Kutubxonaning qolganini va keyingi koridorni faqat telefon nurida ko'rasan. Anomaliya bo'lishi ham, bo'lmasligi ham mumkin (faqat nur tushgan joyda ko'rinadigan narsa: masalan, javondagi teskari kitoblar). O'tish yo'lagida chiroq yonadi. Interkom: "Yondi... Lekin men hali rubilnikka yetmagandim."

**VOQEA C (13-halqa). Bo'sh sinfda yozuv.**
203 yoki 204-eshik ochiq, ichida bo'sh sinf. O'yinchi yaqinlashganda doskada bo'r harflari birma-bir paydo bo'ladi, chiyillagan ovoz bilan: "ERTAGA KELMASIN". Bu anomaliya, orqaga qaytish kerak. Qaytgandan keyin oldingi koridorda doska o'chirilgan, faqat "26" ning yarmi qolgan. O'y: "Kimdir ertaga kelishini istamayapti... Kim?"

**VOQEA D (17-halqa). Dilnozadan xabar.**
O'tish yo'lagida telefon titraydi. Kontakt "Dilnoza", 3 soniyalik ovozli xabar, shovqinli: "Sen ham eslaysanmi?" O'yinchi qarab turganida kontakt nomi "Noma'lum raqam" ga aylanadi, suhbat tarixi o'chadi, faqat ertalabki "25-may · 07:30" SMS'i qoladi. O'y: "Bu... o'sha raqam edi." Bu 2-bob oxiridagi "SMS'larni Dilnoza yozgan" sirining birinchi ishorasi.

**Sardorning ikkinchi qo'ng'irog'i (15-halqa, zinada).** Kulgili lahza:
- Sardor: "Hali ham maktabdamisan? Bitta sumkani olib chiqish shuncha vaqt oladimi?"
- Sardor: "Dilnozaning oyisi qo'ng'iroq qildi, u uyga bormabdi. Ko'rsang, darrov ayt."
- O'yinchi: "Bilmadim, Sardor. Bu yerda vaqt boshqacha o'tyapti."
- Sardor: "Falsafa qilma, tez chiq!"

## 5. Dilnozaning izlari: 5 tadan 10 taga, hammasi yashirin

Botirali kuzatuvi: hozirgi o'yinda 5 ta izning hammasini ko'rmasdan o'tib bo'lmaydi (yo'l o'rtasida jiringlab yotgan telefonni hamma ko'radi). Endi izlar faqat qidirgan o'yinchiga chiqadi.

**Yangi qoidalar:**
- Iz endi anomaliya emas. U oddiy (anomaliyasiz) halqada chiqadi, oldinga yurish to'g'ri bo'lib qoladi. Ko'rmasdan o'tib ketsang xato emas, faqat izni o'tkazib yuborasan.
- Iz yo'lning chetida, yopiq joyda yoki qarash kerak bo'lgan joyda turadi. Topish uchun yaqin borib telefon bilan suratga olish kerak (ekranda kamera belgisi, E yoki bosish). Shundan keyin galereyaga tushadi va o'y aytiladi (hozirgi `CLUE_THOUGHTS`).
- Topilmagan iz keyingi oddiy halqalarda yana chiqishi mumkin (bu anomaliya takrori emas). 12-halqadan keyin topilmagan izlar yonida juda sekin tovush ishora beradi (masalan, quti kuyi 2–3 nota), lekin joyini ko'rsatmaydi.
- **To'liq yakun uchun 10 tadan 8 ta iz** (Botirali tuzatishi, 31-dekabr). Kami bo'lsa oddiy yakun.

| Iz | Zona | Qayerda yashiringan | Nima ko'rinadi | O'yinchining o'yi |
|---|---|---|---|---|
| `clue_photo` | K | Ochiq sinfda o'qituvchi stolining yarim surilgan tortmasida. Stol ortiga o'tib, tortmani ochish kerak | Sinf suratida bir qizning yuzi xira | hozirgidek |
| `clue_locker` | K | Shkaflar qatorining eng pastki eshigi tirqishida, tizza balandligida. Pastga qaramasang ko'rinmaydi | Ko'k ro'molning uchi, eshikda kichik "D.K." | hozirgidek |
| `clue_music` | K | Yon xonadan xira ovoz: qulflangan sinf eshigi tagidan ozgina yorug'lik. Kuy faqat eshikka 2 m yaqin kelganda eshitiladi | Quti kuyi | hozirgidek |
| `clue_chalk` | K | Bo'sh sinf ichidagi doskaning pastki burchagida, mayda harflar bilan | "26-may yo'q" | hozirgidek |
| `clue_phone` | K | Shkaflar tepasida, ovozsiz. Ekrani har 6 soniyada bir yonib, shiftga xira nur tushiradi. Nurga e'tibor berib, yaqin borish kerak | Ekranda "Sardor qo'ng'iroq qilyapti" | hozirgidek |
| `clue_ticket` | L | Eng orqa javon qatorida, kitob ichidan chiqib turgan xatcho'p. Asosiy yo'ldan ko'rinmaydi | Poyezd chiptasi "Toshkent — Novosibirsk, 26.05" | "Novosibirsk? Ertaga ketyaptimi? Nega hech kimga aytmagan?" |
| `clue_program` | Z | Sahna pardasi orqasida (kulisada), stol ustida | Dasturda "Qo'shiq: D.K." qatori o'chirilgan, ko'k ruchka doirasi qolgan | "Uning qo'shig'i dasturdan o'chib ketibdi..." |
| `clue_bell` | O | Orqa zinaning pastki maydonchasida, zina ostidagi devorda (aylanib o'tib qarash kerak) | Bo'r bilan chizilgan kichik qo'ng'iroq, ustidan chiziq tortilgan | "Qo'ng'iroq... ustidan chizib qo'yibdi." |
| `clue_count` | O | Bufet peshtaxtasi orqasida, oshxona eshigidagi ro'yxat (peshtaxta ortiga o'tish kerak) | "11-B: 27 kishi", 27 yangi bo'r bilan 26 ga tuzatilgan | "Bittasini o'chirishibdi. Kimni?" |
| `clue_window` | H | Faqat bayroq ustunlari yonida turib 2-qavatga qarasang, bir soniya | 202-xona derazasida chiroq va ko'k ro'molli soya (202 hovli tomonda, tekshirildi) | "202... Mening xonam. U o'sha yerdami?" |

Kod uchun: hozir izlar `ANOMALIES` bilan bir qatorda ishlaydi va orqaga qaytganda topiladi (`foundClue` → `resolveLoop`). Endi ular alohida tizim bo'ladi: oddiy halqaga qo'shiladi, suratga olinganda topiladi.

## 5a. Qo'rqinchli qatlam

Ohang: sirli va qo'rqinchli, lekin quvish yo'q, qon yo'q, ekranga baqirib otiladigan yuz yo'q. Qo'rquv kutishdan va "ko'rdimmi, yo'qmi?" hissidan keladi.

**Doimiy muhit (har halqada, anomaliya emas):** chiroqlar g'uvillashi, bino g'ijirlashi, derazalarda shamol, uzoqda it hurishi, 2-qavatdan pastga qaraganda qorong'i kirish zali. 16-halqadan keyin chiroqlar biroz xiralashadi va fon tovushi pastlashadi (sukunat kuchayadi).

**Qo'rqinchli anomaliyalar (10, jami songa qo'shiladi).** Har biri bir o'yinda bir marta, taxminan har 3–4 halqada bittadan ko'p emas:
1. `x_girl_end` (O', K) — koridor oxirida ko'k ro'molli qiz bir soniya turadi, burilishda yo'qoladi (`createShadowGirl` allaqachon bor)
2. `x_lobby_watch` (O', K) — balkondan pastga qarasang, kirish zalida kimdir yuqoriga qarab turibdi; qayta qarasang yo'q
3. `x_door_close` (O', K) — orqangdagi sinf eshigi sekin yopiladi, qulf ovozi
4. `x_lights_follow` (A, K) — chiroqlar uzoqdan birma-bir sen tomonga o'chib keladi va tepangda to'xtaydi
5. `x_intercom_breath` (O', K) — interkomdan Ergash aka o'rniga sekin nafas, keyin quti kuyi
6. `x_books_fall` (O', L) — orqangdagi javondan kitoblar bitta-bitta tushadi
7. `x_feet_curtain` (M, Z) — sahna pardasi tagidan ikki oyoq ko'rinib turibdi
8. `x_ball_roll` (O', S) — qorong'i burchakdan to'p sening oyog'ingga dumalab keladi
9. `x_tap_whisper` (M, O) — jo'mrakdan oqayotgan suv tovushida ism shivirlangandek eshitiladi
10. `x_selfie` (O', K) — telefon o'zi old kamerani yoqadi, ekranda sen va yelkang ortida qorong'i siluet; orqangga qarasang hech kim yo'q

**Voqealarga qo'shimcha:** B (chiroq o'chishi) da telefon nurida koridor oxirida kimdir bir lahza ko'rinadi. C (doska) da harflar yozilayotganda bo'r chiyillashi xonaning orqasidan eshitiladi, doska oldida hech kim yo'q.

## 6. Yangi anomaliyalar (84 ta + 10 ta qo'rqinchli, jami 139)

Hozirgi 45 ta koridor anomaliyasi qoladi, lekin ular endi haqiqiy 2-qavat koridoridagi buyumlarga ulanadi. Haqiqiy koridorda shkaflar, skameykalar, kuler, o't o'chirgichlar, soatlar, o'simliklar, kamera, radiatorlar, chiqish belgilari, axlat qutilari, e'lonlar taxtasi, klyuchatellar bor (`corridorDetails.ts`, `corridorFurniture.ts`, `archDetails.ts`). Portret yo'q: `portrait_*` anomaliyalari koridordagi sertifikatlar yoki plakatlarga o'tadi. Har zonaning to'plami alohida.

**Koridor (+10)**
1. `k_poster_date` (M) — afishada "Oxirgi qo'ng'iroq — 25-may" o'rniga "24-may"
2. `k_locker_numbers` (M) — shkaf raqamlari tartibi buzilgan
3. `k_handle_side` (M) — bitta eshik tutqichi teskari tomonda
4. `k_window_open` (O') — bitta deraza ochiq, parda shamolda
5. `k_cabinet_open` (O') — o't o'chirish shkafi ochiq, shlang yo'q
6. `k_floor_tile` (M) — poldagi bir qator plitka rangi boshqa
7. `k_two_clocks` (O') — devorda ikkita soat
8. `k_ceiling_drip` (O') — shiftdan suv tomchilayapti, tagida chelak
9. `k_balloon` (O') — zaldan qochgan bitta shar shiftga tegib turibdi
10. `k_shoe` (O') — eshik oldida bitta sport poyabzal

**Kutubxona (18).** Normal holat (ochiq saytdagi `library.ts`): javonlar va 3000+ kitob, dam olish joyi, globus, 3 ta katalog kompyuteri, chiroqlar. Hikoya uchun qo'shiladi: kutubxonachi stoli (muhr, "Jimlik saqlang"), yozuvchilar portretlari, aravacha, narvon, soat (bo'lmasa).
1. `l_spines_in` (O') — bir javonda kitoblar orqasi bilan qo'yilgan
2. `l_globe_spin` (A) — globus o'zi aylanib turibdi
3. `l_lamp_on` (O') — bitta yashil lampa yoniq
4. `l_book_floor` (O') — polda ochiq kitob
5. `l_chairs_out` (O') — hamma stullar tortilgan, kimdir hozir turib ketgandek
6. `l_kiosk_on` (O') — katalog kompyuteri yoniq, qidiruvda "26-may", natija 0
7. `l_portraits_swap` (M) — ikki portret joyi almashgan
8. `l_portrait_gone` (M) — bitta portret yo'q, devorda och rangli iz
9. `l_sign_talk` (O') — "Jimlik saqlang" o'rniga "Gapiring" (kulgili)
10. `l_stamp_fresh` (M) — muhr ostida yangi qog'oz, bugungi sana
11. `l_shelf_gap` (M) — javonda bitta kitob o'rni bo'sh
12. `l_cart_moved` (M) — aravacha boshqa joyda
13. `l_window_rain` (O') — derazada yomg'ir tomchilari, tashqarida quruq
14. `l_page_turn` (O') — bo'sh xonada varaq ag'darilish ovozi
15. `l_clock_gone` (M) — devor soati yo'q
16. `l_title_meta` (O') — stoldagi kitob nomi "Kechki navbatchi" (kulgili)
17. `l_ladder_moved` (M) — narvon boshqa javonda
18. `l_cart_book` (O') — aravachada "Maktabda kechasi yolg'iz qolsangiz nima qilish kerak" degan kitob (kulgili)

**Faollar zali (18).** Normal holat (`assemblyHall.ts`): katta ekran, baxmal pardalar va lambrekin, sahna, minbar mikrofoni, 13 qator (234 ta) buklama stul. Hikoya uchun qo'shiladi (kechqurun o'zlari bezagan): "Bitiruvchilar" banneri, oq-ko'k sharlar to'dalari, sintezator, bayroq, qog'oz qo'ng'iroqlar gulchambari, soat, sahna yonida chiqishlar ro'yxati.
1. `z_red_balloon` (M) — bitta shar qizil
2. `z_balloons_down` (A) — sharlar polga tushgan
3. `z_banner_letter` (M) — bannerda bitta harf teskari
4. `z_chair_back` (O') — bitta stul orqaga qaragan (stullar polga mahkamlangan, shuning uchun g'alati)
5. `z_extra_chair` (M) — oxirgi qatorda bitta stul ortiqcha
6. `z_curtain_sway` (O') — parda o'zi tebranadi
7. `z_mic_breath` (O') — mikrofon yoniq, ohista shitirlash
8. `z_piano_note` (O') — sintezatordan bitta nota
9. `z_spotlight` (A) — prozhektor bo'sh sahnaning bir joyini yoritib turibdi
10. `z_garland_cut` (M) — gulchambardan bitta qo'ng'iroq yo'q
11. `z_flag_side` (M) — bayroq boshqa tomonda
12. `z_clock_1045` (M) — zal soati 10:45 da to'xtagan (2-bobga ishora)
13. `z_confetti` (O') — polda konfetti, bayram hali bo'lmagan
14. `z_list_blank` (M) — chiqishlar ro'yxatida bitta qator bo'sh
15. `z_applause` (O') — bo'sh zalda qisqa qarsak
16. `z_tape_down` (M) — bezak lentasi uzilib osilib turibdi
17. `z_bouquet` (O') — sahnada guldasta, ertalab keltirilishi kerak edi
18. `z_extra_door` (O') — zalda bitta eshik ortiqcha

**Orqa zina (6).** Normal holat (chap blokdagi orqa zina): ikki marsh, tutqich, deraza, "2" va "1" qavat raqami, "Yugurmang!" plakati, avtomatik chiroq.
1. `s_floor_three` (O') — qavat raqami "3"
2. `s_extra_step` (M) — bir marshda pog'ona ko'p (birinchi chiqishda pog'onalar soniga o'y bilan ishora qilinadi)
3. `s_rail_gap` (M) — tutqichning bir qismi yo'q
4. `s_steps_above` (O') — yuqoridan qadam tovushi, hech kim yo'q
5. `s_poster_run` (O') — plakatda "Yuguring!" (kulgili)
6. `s_light_blink` (M) — zina chirog'i o'chib-yonadi

**Oshxona (12).** Normal holat (`canteenBuffet.ts` va `interiorBuilder.ts`): uzun stollar, stullar stol ustida oyog'i yuqoriga (kechasi), bufet peshtaxtasi, katta osh qozoni (ertaga uchun), choynak, menyu taxtasi "Ertaga: osh", jo'mraklar, muzlatkich g'uvillashi, soat.
1. `o_chair_floor` (M) — bitta stul polda turibdi
2. `o_table_set` (A) — hamma stullar tushirilgan, dasturxon yozilgan
3. `o_kettle_steam` (O') — choynakdan bug' chiqyapti
4. `o_menu_none` (O') — menyuda "Ertaga: yo'q"
5. `o_tap_running` (O') — jo'mrakdan suv oqyapti
6. `o_lid_open` (M) — qozon qopqog'i ochiq
7. `o_plates_lean` (M) — tarelkalar ustuni og'gan
8. `o_fridge_silent` (M) — muzlatkich ovozi yo'q
9. `o_bread` (O') — stolda bitta non
10. `o_clock_back` (M) — soat orqaga yuradi
11. `o_kitchen_light` (O') — oshxona ichkarisida chiroq yoniq
12. `o_mud_steps` (O') — polda loyli oyoq izlari, xona o'rtasida uziladi (oq polda un ko'rinmaydi)

**Hovli (12).** Normal holat (old hovli, `exteriorBuilder.ts`): oq ayvon va 4 ustun, bayroq ustunlari, skameykali soyabonlar, chiroq ustunlari, chinor va teraklar, gulzorlar, darvoza, maktabning 2-qavat derazalari. Hikoya uchun qo'shiladi: ertangi marosim sahnasi (yarim qurilgan) va skameykadagi mushuk.
1. `h_flag_up` (O') — bayroq tunda ko'tarilgan
2. `h_lamp_off` (M) — bitta chiroq ustuni o'chgan
3. `h_stage_done` (O') — sahna to'liq tayyor, sharlar bilan
4. `h_two_cats` (M) — skameykada ikkita bir xil mushuk (kulgili)
5. `h_bench_moved` (M) — skameyka boshqa joyda
6. `h_windows_lit` (A) — 2-qavatning hamma derazasi yoniq
7. `h_yellow_leaves` (M) — may oyida sariq barg yog'yapti
8. `h_gate_open` (O') — darvoza ochiq
9. `h_canopy_color` (O') — oq ayvon chiroqlari rangli
10. `h_extra_pole` (M) — bayroq ustunlaridan biri ortiqcha
11. `h_tree_gone` (M) — bitta terak yo'q
12. `h_sprinkler` (O') — gulzorda suv sepgich ishlayapti, kechasi

**Sport zali (8).** Normal holat (`basketballPhysics.ts`, `interiorBuilder.ts`): basketbol maydoni, ikki halqa to'r bilan, to'plar, turnik, brusya, shved devori, boks ringi, yonida shaxmat/tennis xonasi. Hikoya uchun qo'shiladi: hisob tablosi.
1. `g_ball_bounce` (A) — to'p o'zi sakrayapti
2. `g_net_gone` (M) — bitta halqaning to'ri yo'q
3. `g_hoop_low` (M) — bitta halqa pastroq
4. `g_court_lines` (M) — maydon chizig'i rangi boshqa
5. `g_scoreboard` (O') — tablo yoniq, hisob "25 : 26" (kulgili ishora)
6. `g_rope_shake` (O') — boks ringining arqonlari o'zi tebranib turibdi
7. `g_chess_moved` (M) — shaxmat taxtasida bitta dona surilgan
8. `g_whistle` (O') — bo'sh zalda hushtak ovozi

**Bir o'yinda yetadimi?** Xatosiz o'yinda ~14 ta anomaliya chiqadi. 5–6 ta xato bilan 30–40 ta. Har zonaning to'plami qayta o'tishlarga yetadi (koridor 55, xonalar 6–18 dan). Agar bitta zona tugab qolsa, o'sha halqa boshqa zonadan o'tadi, takror yo'q.

## 7. Kerakli ovozlar

Ovozlar tanlangan (Ergash aka va interkom — Xurshid, Sardor — Abdulhay Otaxo'jayev, Dilnoza — Nozima). Qahramon ovozi hali tanlanmagan, uning gaplari hozircha faqat yozuv.

**Qayta yozdiriladigan:**
- Ergash aka (kirish): "Ko'rsang, o'zing bilasan. Devordagi raqam yigirmaga yetsa, xonang o'sha yerda bo'ladi."
- Ergash aka (kirish, hozirgi "Zina eshikdan chiqqanda o'ng qo'lda..." o'rniga): "Zina ro'paramda, tepaga chiq. Men shu stolda o'tiraman, kerak bo'lsa interkomdan aytaman."

**Qayta yozdiriladigan: 2 ta.**

**Yangi gaplar:**
| Kim | Qachon | Gap |
|---|---|---|
| Ergash aka | 4, voqea A | "Hali ham shu yerdamisan? Men har kecha shu payt bir aylanaman." |
| Ergash aka | 4, voqea A | "Eshiklarni tekshiryapman. Sen yo'lingdan qolma." |
| Ergash aka | 4, voqea A | "Bu xona ochiq qolibdi..." |
| Ergash aka (interkom) | 5 | "Interkomdan gapiryapman, bolam. Men joyimdan bir qadam ham chiqmadim." |
| Ergash aka (interkom) | 6 | "Kutubxonaga kirdingmi? Kitoblarga tegma, Malika opa ertalab sanaydi." |
| Ergash aka (interkom) | 8 | "Kameradan qarayapman. Sen ko'rinmayapsan, faqat eshiklar o'zi ochilyapti." |
| Ergash aka (interkom) | 9, voqea B | "Svet o'chdi! Qo'rqma, hozir rubilnikni ko'taraman. Telefoningni yoq." |
| Ergash aka (interkom) | 9, voqea B | "Yondi... Lekin men hali rubilnikka yetmagandim." |
| Ergash aka (interkom) | 11 | "Zalga kirdingmi? Sharlarni yorib yuborma, direktor ertalab birma-bir sanaydi." |
| Ergash aka (interkom) | 15 | "Oshxonaga tushyapsanmi? Choynakda choy bor, o'zingga quyib ich." |
| Ergash aka (interkom) | 15 | "Osh hidi kelyaptimi? Oshpaz opa ertaga uchun hammasini tayyorlab ketgan. Qozonga tegma." |
| Ergash aka (interkom) | 16 | "Hovliga chiqdingmi? Darvoza qulf, u yoqqa urinma. Mushukka ham non berma, semirib ketdi." |
| Ergash aka (interkom) | 18 | "Sport zalidamisan? To'pni joyiga qo'y, ertalab jismoniy tarbiya o'qituvchisi sanaydi." |
| Sardor (telefon) | 15 | "Hali ham maktabdamisan? Bitta sumkani olib chiqish shuncha vaqt oladimi?" |
| Sardor (telefon) | 15 | "Dilnozaning oyisi qo'ng'iroq qildi, u uyga bormabdi. Ko'rsang, darrov ayt." |
| Sardor (telefon) | 15 | "Falsafa qilma, tez chiq!" |
| Dilnoza (ovozli xabar, shovqinli) | 17 | "Sen ham eslaysanmi?" |

Ergash aka: 13 ta yangi + 2 ta qayta, Sardor: 3, Dilnoza: 1. Jami 19 ta yozuv, taxminan 1 000 belgi. ("Malika opa" — kutubxonachi uchun vaqtincha ism, haqiqiy o'qituvchi ismi bo'lmasin.)

**Qahramonning o'ylari (ovoz tanlanganda yoziladi):**
- 6: "Kitobni qaytarmabdi... ertaga ham kelmaydimi?"
- 7, saqlash: "Bo'r bilan belgi qo'yaman. Adashsam ham, shu yerdan boshlayman."
- Xato, saqlashdan keyin: "Belgim joyida... raqam nolga emas, belgimga qaytdi."
- 11: "Bu qo'ng'iroqlarni Dilnoza bilan osgandik... nega buni endi esladim?"
- 13, voqea C: "Kimdir ertaga kelishini istamayapti... Kim?"
- 14, saqlash: "Yana bitta belgi. Endi ortga qaytmayman."
- 15, Sardorga: "Bilmadim, Sardor. Bu yerda vaqt boshqacha o'tyapti."
- 17, voqea D: "Bu... o'sha raqam edi."
- 5 ta yangi izning o'ylari (5-bo'limdagi jadvalda).
- 15, orqa zina birinchi marta: "Pog'onalar yigirmata. Eslab qolaman." (`s_extra_step` uchun ishora; haqiqiy orqa zinada ikki marsh, 10 tadan)
- 18, sport zali: "Shu yerda Sardor bilan har kuni to'p o'ynardik. Ertadan keyin bu ham tugaydi."

## 8. Vaqt hisobi

| Qism | Xatosiz | O'rtacha o'yinchi (4–5 xato) |
|---|---|---|
| Kirish + 0-halqa | 5.5 daq | 5.5 |
| I qism (1–5) | 7.5 | 10 |
| II qism (6–10) | 10 | 15 |
| III qism (11–14) | 9.5 | 14 |
| IV qism (15–19) | 13.5 | 18 |
| 202 va ertalab | 4 | 4 |
| **Jami** | **~50 daq** | **~66 daq** |

Hisob asosi: hozirgi o'yinda 32 m koridor halqasi ~1 daqiqa (15 daqiqada kirish, 8 halqa, yakun). Haqiqiy 2-qavat koridori ~60 m, lekin o'rtadagi balkon va zina o'tish yo'llari o'rnini bosadi, shuning uchun K halqasi ~1–1.3 daqiqa deb olindi. Xona qo'shilgan halqa ~2–3 daqiqa. O'rtacha xato 2–3 halqani qayta yurishga olib keladi (saqlash nuqtasigacha). Hammasi 10 ta izni qidirgan o'yinchida 70+ daqiqa.

Vaqt kontentdan keladi: 5 ta yangi zona, 4 ta katta voqea, 94 ta yangi anomaliya (10 tasi qo'rqinchli), 5 ta yangi iz, 19 ta ovozli gap. Bo'sh, faqat yurish uchun qo'shilgan halqa yo'q.

## 9. Claude Code uchun qisqa ish ro'yxati

1. 1-bobni ochiq saytdagi maktabga ko'chirish (11-bo'lim).
2. `TARGET = 20`, taxtaga ikki raqam, taxta sharqiy zina oldida.
3. Zona tizimi: K (2-qavat koridori) va xona yo'llari (L, Z, O, H, S) 2a-bo'limdagidek, surish yon zinalarning maydonchalarida.
3a. Har zonaga anomaliya to'plami va `resetRoom()`. Butun o'yin uchun "ko'rilganlar" ro'yxati (takror yo'q).
4. Xona birinchi kirishda oddiy.
5. Saqlash nuqtalari 7 va 14 (bo'r belgisi + `localStorage`), menyuda "Davom etish" / "Yangidan boshlash".
6. `BY_COUNT` ni yangi jadvalga ko'chirish (eski yozuvlar qayta ishlatiladi: 1, 2, 3; "Sen kimsan" → 10; noma'lum ovoz → 12; "Yana bitta" → 19; "202" o'yi → 20; SMS → 5).
7. 4 ta voqea skripti (A, B, C, D) va Sardorning ikkinchi qo'ng'irog'i.
8. Izlarni anomaliyalardan ajratish (yashirin, suratga olib topiladi), 5 ta yangi iz, to'liq yakun 10 tadan 8 ta bilan.
8a. Qo'rqinchli qatlam (5a-bo'lim): doimiy fon tovushlari va 10 ta qo'rqinchli anomaliya.
9. Ovozlar: VoiceLab krediti bo'lganda 19 ta yozuv.

## 10. Ochiq savollar (Botirali uchun)

- ~~To'liq yakun uchun izlar soni~~ — hal bo'ldi: 10 tadan 8 ta.
- ~~Saqlash sahifa yopilganda~~ — hal bo'ldi: saqlanadi, "Davom etish" va "Yangidan boshlash".
- Kutubxonachi ismi "Malika opa" va Dilnozaning familiyasi uchun "D.K." vaqtincha. Boshqa ism kerakmi?
- 2-bob ham haqiqiy maktabga ko'chirilsinmi (11-bo'lim oxiri)?

## 11. 1-bobni ochiq sayt maktabiga ko'chirish

### Koddan nima ma'lum bo'ldi

1. **Maktab `SchoolEngine` ichida qurilgan.** Bitta `initScene` maktabni ham, shahar, transport, NPC, ehtiyojlar, pul va saqlashni ham yaratadi. Hikoyani shu dvigatelda yurgizish ochiq saytning saqlashi va paneliga aralashadi. Quruvchi funksiyalar (`buildMainBuilding`, `buildSideBlocks`, `buildLibraryInterior`, `buildAssemblyHall` va boshqalar) esa mustaqil, ularni alohida chaqirsa bo'ladi.
2. **Tunda bino ichi qorong'i emas.** Kun-tun tsikli osmon va hovlini qoraytiradi, koridor esa 22:00 da ham yorug'. Hikoyaga alohida tungi yoritish kerak.
3. **Ko'p buyumlar bitta meshga yopishtirilgan** (skameyka, e'lonlar taxtasi, pol, chiqish belgilari). Ularni alohida yashirib yoki surib bo'lmaydi. Anomaliya bo'ladigan buyumlar hikoya nusxasida alohida chiqarilishi kerak. Shkaf, soat, stul kabilarning ko'pi allaqachon alohida nusxalar.
4. **Og'irligi.** Eng past sifatda chizish buyruqlari: hozirgi 1-bob koridori 149, haqiqiy koridor 538, balkon 1100, old hovli 668, kutubxona 199. Telefon uchun kamaytirish shart.
5. Haqiqiy maktabda qorovulxona va 110-muzey yo'q.

### Yechim

- Maktabni quradigan qism `SchoolEngine` dan umumiy faylga ajratiladi (`src/engine/schoolShell.ts`). Ochiq sayt ham, hikoya ham shuni chaqiradi: maktabga keyin qilingan tuzatish ikkalasida ko'rinadi. Ochiq saytning ko'rinishi va ishlashi o'zgarmaydi.
- Hikoya faqat maktab va old hovlini yuklaydi. Shahar, transport, NPC, ehtiyojlar, pul va ochiq sayt saqlashi yuklanmaydi.
- Telefon, subtitr, ovozlar, odamlar va hikoya matni hozirgi `src/story/` dan olinadi. Yangi kod `src/story/maktab/` da: `zones.ts` (yo'llar va to'siqlar), `loop.ts` (surish va hisob), `night.ts` (yoritish), `anomalies/` (har zona alohida), `clues.ts`, `events.ts`, `save.ts`.
- Eski 1-bob yangisi tayyor bo'lguncha o'chirilmaydi.

### Bosqichlar (har biri branch'da, Botirali sinaydi)

1. **Maktabni ajratish.** Umumiy fayl, ochiq sayt oldingi holati bilan solishtiriladi (skrinshot, yurish, chizish soni).
2. **Tungi maktab va halqa.** Yoritish, telefon nuri, qorovul stoli, zina maydonchalarida surish, to'siqlar, ikki raqamli taxta. Test yo'li: `/#/ichki-maktab`. Bu bosqichdan keyin surish sezilmasligi telefonda sinaladi. Sezilsa, davom etilmaydi, avval shu tuzatiladi.
3. **Koridor.** 45 ta eski va 10 ta yangi koridor anomaliyasi haqiqiy buyumlarda, takrorsiz ro'yxat, saqlash nuqtalari, "Davom etish" va "Yangidan boshlash".
4. **Xonalar.** Kutubxona va zal, keyin oshxona, hovli va sport zali. Har birida bezak, oddiy holat, anomaliyalar.
5. **Hikoya.** 10 ta yashirin iz, 4 ta voqea, qo'rqinchli qatlam, haqiqiy 202-xonadagi yakun, ertalab.
6. **Almashtirish.** To'liq o'tib chiqish, telefon tezligi, keyin `/#/ichki` yangi 1-bobni ochadi.

Bosh sahifa va interfeys maketi alohida ish. U 2-bosqichdan keyin boshlanadi, chunki orqa foniga haqiqiy tungi maktab qo'yiladi.

### Telefon uchun chegara

- Koridorda 300 tadan, balkon va hovlida 450 tadan ko'p chizish buyrug'i bo'lmasin (past sifatda).
- Ko'rinmaydigan qavat, yopiq eshik ortidagi xona va hovli chizilmaydi. Xonalar o'yinchi zinada yoki YC da bo'lganda tayyorlanadi.
- Bir vaqtda ko'pi bilan 4 ta haqiqiy chiroq, qolgani yorug' panel ko'rinishida.

### 2-bob

2-bob hozir eski maktabda ishlaydi va shu ishda buzilmaydi. Lekin 1-bob ko'chgach, ikki bobda maktab ikki xil ko'rinadi. Shuning uchun 1-bobdan keyin 2-bob ham ko'chirilsin, marosim esa haqiqiy old hovlida qurilsin. Unda muzey uchun joy tanlash kerak bo'ladi, chunki haqiqiy maktabda 110-xona yo'q.
