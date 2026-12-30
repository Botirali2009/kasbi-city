# Kasbi-city'ni tashkentdrive.com'dan yaxshiroq qilish rejasi

Yangilangan: 2026-12-29. Avval `docs/HANDOFF.md` va `docs/3D-MODELLAR.md` o'qiladi.

**Qoida:** Tashkent Drive'ning kodi, modellari, teksturalari va musiqasi nusxalanmaydi, faqat g'oyalardan foydalaniladi.

## Ular haqida bilganimiz

29-dekabr: sayt sahifalari va ochiq JS kodi o'qildi, o'yin o'ynab ko'rilmadi.

- three.js r180, fizika kutubxonasi yo'q (o'z raycast-prujina mashinasi), post-processing yo'q.
- Butun shahar 14 ta binar fayl, ~8.8 MB; binolar OSM + Microsoft ma'lumotidan brauzerda yasaladi; mashhur binolar qo'lda.
- 25 mashina, har biri 3 LOD (hi ~1.9 MB, mid ~0.8, lo ~0.3); odamlar Meshopt bilan siqilgan.
- Grafika low/oddiy/ultra avtomatik (CPU sinovi, GPU nomi, xotira, yadrolar, sensorli ekran); qulasa keyingi safar bir daraja pastga.
- Haqiqiy ob-havo (Open-Meteo), Telegram Mini App, onlayn poyga havola bilan, replay ulashish, taksi/yetkazish/avtodrom, hikoya rejimi (faqat prolog ochiq), ichki reklama.
- Zaif joylari: haydash "g'alati", jarimalar juda qattiq, chorrahalar soddalashtirilgan, yuzlar mumdek, binolarning asosan tashqarisi bor, ichkari yo'q.

**Bizning ustunligimiz:** bloom va ekran effektlari, maktab ichi to'liq ishlangan, ovozli anomaliyali hikoya "Oxirgi qo'ng'iroq".

**Strategiya:** kattalik bilan emas, chuqurlik bilan yutamiz. Kichik tuman, lekin har ko'cha, har eshik ochiladi, har odam tirik.

## 1-bosqich. Tezlik va telefonlar

- Qurilmani avtomatik baholash: CPU sinovi, WebGL renderer nomi, deviceMemory, hardwareConcurrency, sensorli ekran -> low/medium/high. Qulasa sessionStorage belgisi bilan keyingi safar bir daraja past.
- Barcha GLB Meshopt yoki Draco; teksturalar KTX2, telefon uchun 4 barobar kichik nusxa.
- Mashinalar va katta modellar uchun 3 LOD.
- Avval hozirgi holatni o'lchab yozish (yuklanish MB, FPS, draw calls), har o'zgarishdan keyin solishtirish. Maqsad: o'rta telefonda 30+ FPS, kompyuterda 60.

## 2-bosqich. Haydash his qilinishi (ularning eng zaif joyi)

- cannon-es RaycastVehicle'ni sozlash yoki Rapier'ga o'tish: og'irlik markazi, prujina, shinalar ishqalanishi, sirpanish, qo'l tormozi, uzatma, haqiqiy yozilgan dvigatel ovozi.
- Telefonda qulay boshqaruv, kamera silliq ergashsin, mashina turiga qarab farqli his.

## 3-bosqich. Kasbi tumani

- OSM'dan Kasbi tumani uchun bitta ixcham binar fayl (yo'llar, binolar, daraxtlar).
- Muhim joylar qo'lda boyitiladi: maktab, bozor, hokimiyat, masjid, do'konlar, bekat, choyxona, mahalla uylari. Haqiqiy suratlar bilan solishtirib tekshiriladi.
- Chorrahalar to'g'ri: svetofor, belgilar, chiziqlar.

## 4-bosqich. Tirik dunyo

- Kirsa bo'ladigan binolar (do'kon, choyxona, uy) va ichida ishlatiladigan buyumlar.
- Odamlar: Rocketbox + o'zbekcha kiyim, kunlik jadval. Yo'l harakati va piyodalar.
- Hayot simulyatori: vaqt, ehtiyojlar, pul, velosiped -> mashina, ishlar (yetkazish, taksi, bozorda savdo).

## 5-bosqich. Hikoya

"Oxirgi qo'ng'iroq" 1-bobini uzaytirish, 2-bob marosimi va oxiri, keyingi boblar. Bu asosiy farqimiz.

## 6-bosqich. Tarqatish

- Telegram Mini App, joyga havola, lahzani ulashish, Kasbi uchun haqiqiy ob-havo (server orqali, keshlab).
- Keyinroq ichki reklama joylari mahalliy biznes uchun.

Har bosqich oxirida: 2-3 skrinshot va raqamli qisqa xulosa, keyin keyingi bosqich.

## O'lchovlar

Vosita: `docs/tools/perf-bench.mjs`. Bulutda GPU yo'q, shuning uchun megabayt, draw call, uchburchak va tekstura xotirasi aniq, kadr vaqti esa faqat ikki versiyani solishtirishga yaraydi. Haqiqiy FPS qurilmada `/?fps` manzili bilan ko'riladi.

### 1-bosqich, 2026-12-29

| Daraja | Yuklanish, MB | Teksturalar xotirada, MB (hovli) | Uchburchak, ming (ko'cha) | Draw call (ko'cha) | Draw call (hovli) |
|---|---|---|---|---|---|
| Past, kompyuter | 22,3 -> 7,2 | 408 -> 169 | 1298 -> 169 | 589 -> 305 | 628 -> 700 |
| O'rta, kompyuter | 32,8 -> 15,3 | 624 -> 185 | 3413 -> 836 | 1473 -> 759 | 1971 -> 1437 |
| Yuqori, kompyuter | 52,1 -> 24,3 | 1390 -> 242 | 6828 -> 2493 | 2960 -> 1623 | 3954 -> 2952 |
| O'rta, telefon (Pixel 7 o'lchami) | yangi: 12,9 | 93 | 647 | 498 | 1007 |

Boshlang'ich MB'dan brauzer ichidagi blob manzillar (~8,5 MB, teksturalar ikki marta sanalgan) chiqarib tashlangan.

Qilindi:
- `src/engine/deviceTier.ts`: daraja avtomatik (GPU nomi, CPU sinovi, xotira, yadrolar, sensorli ekran). Qulasa shu varaqda bir daraja past; FPS past bo'lsa qurilma eslab qolinadi. Qo'lda tanlangan daraja ustun.
- `src/world/carLod.ts`: mashinalarda 3 nusxa (hi, ~35-55 ming, ~8 ming uchburchak), masofaga qarab yuklanadi. Garaj modellari faqat garaj ochilganda.
- Odamlar: yengil nusxa va yaqinda to'liq nusxa, bitta skelet. Orqada qolgan odam chizilmaydi.
- Sirt teksturalari KTX2: 2k, 1k va telefon uchun 512. Telefonda kodda chiziladigan teksturalar ham 4 barobar kichik.

Qoldi:
- Haqiqiy telefonda FPS o'lchash (maqsad 30+), kompyuterda 60.
- Hikoya qismining odamlari va yo'lak teksturalari hali KTX2 emas (Meshopt bor).
- Zal va hovlida draw call hali 700-890: lift (~220) va derazalar (~130) birlashtirilsa kamayadi.

### 2-bosqich, 2026-12-30

- Haydash endi haqiqiy fizika: cannon-es `RaycastVehicle` prujina va g'ildirak tegishini hisoblaydi, shinalar, uzatma, tormoz va qo'l tormozi `src/world/carPhysics.ts` da (sekundiga 120 qadam). Har mashinaning sozlamasi: `src/world/carTuning.ts`.
- Urilgan mashina itariladi, 2,4 s turib qoladi, keyin o'z yo'lagiga qaytadi. Haydovchi tushib qolsa mashina o'zi sekin to'xtaydi.
- Tekshirish: `node docs/tools/car-physics-test.mjs` (brauzersiz, taxminan 3 s).

| Mashina | 0-100, s (katalog) | Eng yuqori, km/soat (katalog) | 80 dan to'xtash, m | Burilishda, g | Og'ish | Burilish aylanasi, m |
|---|---|---|---|---|---|---|
| Sardor (onix) | 10,1 (10,6) | 186 (185) | 26,1 | 0,86 | 2,8° | 9,0 |
| Uchqun (damas) | 19,5 (19,5) | 119 (118) | 32,6 | 0,72 | 4,1° | 6,4 |
| Oltin (spark) | 12,2 (12,4) | 163 (162) | 26,8 | 0,88 | 2,8° | 7,8 |
| Qorabek (cobalt) | 11,6 (11,7) | 171 (170) | 28,2 | 0,79 | 5,2° | 9,4 |
| Lochin (malibu13) | 8,8 (8,6) | 211 (210) | 25,9 | 0,87 | 3,2° | 10,3 |
| Toshkent (malibu19) | 6,6 (6,1) | 250 (248) | 23,7 | 0,98 | 1,8° | 10,8 |

- Tovush: dvigatel (bitta motorning 4 xil aylanishdagi yozuvi, aylanish va gazga qarab aralashadi, har mashinada ohangi boshqa), shina g'iyqillashi va to'qnashuv. Hammasi haqiqiy CC0 yozuv (`public/audio/car`, `src/engine/carAudio.ts`).
- Qolgani: yer hamma joyda tekis (yo'lak cheti va "yotgan politsiyachi" mashinani silkitmaydi).

### 2-bosqich, telefon sinovidan keyingi tuzatishlar (2026-12-30)

- Kuzov: buzilgan normallar tuzatildi (`docs/tools/car-normals.mjs`), uzoq nusxalar qayta yasaldi. Yaqin nusxa 2,6 barobar uzoqroqdan oldindan yuklanadi. Mashina fayli o'zgarsa, `carLod.ts` dagi `FILES` raqamini oshirish shart (kesh).
- Stop-chiroq: sof qizil, yorqinligi 1 atrofida. Undan yuqorisini rang o'tkazgich pushti qiladi. Havoda nur diski yo'q, shishaning o'zi yonadi (`docs/tools/car-lamps.mjs`).
- Joyida tutatish: gaz va tormoz birga. Tutun `tyreSmoke.ts` da.
- Zarba: `carDents.ts` kuzovni urilgan joyidan ezadi, `crashBits.ts` parchalar. Xarita qayta ochilsa yoki garajda tanlansa mashina tiklanadi.
- Telefonda aylanadigan rul (`DrivePads.tsx`).

### 3-bosqich, 2026-12-30

Yangi xarita "Kasbi tumani" (`mapMode: 'kasbi'`), Mug'lon shaharchasi, 3,4 x 3,2 km.

| Nima | Qancha |
|---|---|
| Yo'llar | 69 km, 441 bo'lak |
| Binolar | 5215 ta haqiqiy bino izi (7545 qism) |
| Hovli devorlari, darvozalar | 1135 hovli, 3364 darvoza |
| Daraxtlar | 14 543 |
| Svetofor, belgilar, zebra | 12, 200, 63 |
| Yuklanadigan hajm | 2,3 MB (faqat xarita birinchi ochilganda) |
| Chizish buyrug'i (past / o'rta / yuqori, asosiy ko'cha) | 107 / 242 / 193 |
| Trafik sinovi, 150 s | 0 to'qnashuv, 0 yo'ldan chiqish |

- Manba: Overture Maps (OpenStreetMap va Microsoft binolari). `docs/tools/kasbi-fetch.py` oladi, `kasbi-map.py` bitta binar faylga yig'adi. Fayl o'zgarsa `src/world/kasbi/kasbiFiles.ts` dagi raqamni oshirish shart (kesh).
- Kod: `src/world/kasbi`. `town.ts` 200 m kvadratlarni o'yinchi atrofida quradi, `tileBuilder.ts` ko'rinish, `landmarks.ts` masjid, bozor, choyxona, bekat, `roads.ts` trafik yo'li va svetofor.
- Devorlar burchak ostida ham bo'ladi: `CollisionBox` ning 7-qiymati burchak.
- Sun'iy yo'ldosh suratiga (Esri World Imagery, faqat ko'z bilan qarab) solishtirildi. Ochiq ma'lumotda yo'q narsalar `docs/tools/kasbi-hand.py` da: 108 ko'cha (jami 101 km), yopiq bozor, maydon va favvora, ikki stadion, istirohat bog'i va ko'l, shifoxona hovlisi, 5-9 qavatli uylar.
- Google va Yandex xaritalaridagi nuqtalar bilan tekshirildi: ixtisoslashtirilgan maktab (38.92823, 65.42817), tibbiyot birlashmasi, hokimlik, dehqon bozori, stadion, 1-, 2-, 13-maktab, Farovon savdo majmuasi. Xarita maktab sig'ishi uchun sharqqa 490 m kengaydi (endi 3,9 x 3,2 km).
- Maktab, bozor oldi, 1-maktab ayvoni va shifoxona u yerdagi suratlarga qarab chizildi (`landmarks.ts`: `school`, `bazaarFront`, `porch`; yozuv va oynalar `kasbi-textures.py` `front()`). Suratlarning o'zi o'yinda ishlatilmagan.
- Choyxona (ko'l bo'yi) va bekatlar o'rni taxmin.
- Qolgani: ko'chada odamlar (4-bosqich), kichik xarita.
