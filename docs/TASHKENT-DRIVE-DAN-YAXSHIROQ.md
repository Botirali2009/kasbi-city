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
