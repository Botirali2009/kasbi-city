# Kasbi-city: o'yin rejasi va Gemini promptlari

Dec 15, 2026 · @Botirali

## O'yin g'oyasi

Kasbi-city: brauzerda ishlaydigan, GTA 4 uslubidagi hayot simulyatori. O'yinchi Kasbi tumanidagi maktab o'quvchisi, dunyo maktabdan boshlanib butun tumanga kengayadi.

- **Janr:** hayot simulyatori (Sims va GTA aralashmasi), qat'iy syujet yo'q, jinoyat yo'q, oddiy o'zbek hayoti.
- **Boshlanish:** avval bitta maktab realdek va mayda detallarigacha, keyin atrofdagi ko'chalar, oxirida butun tuman.
- **Sifat chegarasi:** korzinka.visage.my darajasi eng past chegara, GTA 4 darajasi yetarli.
- **Asosiy sikl:** maktab kuni, ehtiyojlar, pul uchun ishlar, maqsadlar (velosiped, telefon, mashina, xona, uy), baholar yangi ishlarni ochadi.
- **Vaqt:** bir o'yin kuni 20-30 real daqiqa.
- **Vazifalar:** GTA uslubida, lekin jinoyatsiz, asta-sekin qo'shiladi. Ko'p o'yinchi ancha keyin.

## Hozirgi holat

O'yin kasbi-city.duckdns.org manzilida ishlab turibdi, server GitHub'dagi main shoxchasini har 2 daqiqada tekshirib, o'zi yangilanadi.

| Narsa | Holati |
| --- | --- |
| Kod | Botirali2009/kasbi-city (yopiq repo), React + TypeScript + Vite, Three.js 0.187 |
| Oxirgi commit | 7fa639a, 15-dekabr: optimizatsiya va yuklanish holatlari |
| Server | Contabo VPS, /opt/kasbi-city, SIELTA nginx orqali HTTPS |
| Tayyor bosqichlar | teksturalar va osmon, interyer, kutubxona va faollar zali, ko'cha va hovli, basketbol fizikasi |
| Hozir | optimizatsiya davom etmoqda |

Kodda allaqachon bor narsalar, keyingi bosqichlar shularga tayanadi:

- **Ishlatish tizimi:** src/engine/interactables.ts (InteractableManager): eshiklar, suv kuleri, kompyuter, elektron doska, zal ekrani va chiroqlari. E tugmasi va ekrandagi tugma ishlaydi.
- **Kompyuter:** src/components/SchoolPcModal.tsx: jadval, kod, terminal, bloknot, kalkulyator ilovalari bor.
- **Hojatxona:** src/world/restrooms.ts: unitazlar, kabina qulfi (band/bo'sh), qo'l quritgich, sovun.
- **Kutubxona:** src/world/library.ts: 3000+ kitob bitta InstancedMesh'da, javonlar, o'qish stollari.
- **Derazalar:** geometryBuilder.ts'da WindowOpeningSpec ro'yxati bor, lekin derazalar hali ochilmaydi.

## Yo'l xaritasi

Tartib sen tanlagandek: avval optimizatsiya, keyin buyumlarni ishlatish, keyin odamlar, undan keyin maktabdan tashqariga chiqish.

| Bosqich | Nima qilinadi | Qachon |
| --- | --- | --- |
| 0 | Optimizatsiya: Low sifat tez va chiroyli | Hozir |
| 1 | Umumiy ishlatish tizimi va oddiy buyumlar | Keyin |
| 2 | O'yin vaqti va ehtiyojlar | Keyin |
| 3 | Hojatxona | Keyin |
| 4 | Kutubxona va elektron kutubxona | Keyin |
| 5 | Kompyuter: Windows 11 ga o'xshash ish stoli | Keyin |
| 6 | Odamlar (NPC) A: atrofni jonlantirish | Keyin |
| 7 | Odamlar (NPC) B: o'qituvchi reaksiyalari va oddiy vazifalar | Keyinroq |
| 8 | Sinfdoshlar yuzi | NPC rejasining oxirgi qadami |
| 9 | Hayot simulyatori: pul, ishlar, maqsadlar | Keyinroq |
| 10 | Transport: velosiped, mashina, yo'l harakati | Keyinroq |
| 11 | Butun tuman, ko'p o'yinchi | Ancha keyin |

Har bosqich tugagach, natija GitHub'ga push qilinadi va men ko'rib chiqaman. Keyingi bosqich faqat shundan keyin boshlanadi.

## Gemini bilan ishlash tartibi

Gemini'ga har safar bitta bosqichni bering, oldidan pastdagi umumiy qoidalarni qo'shib yuboring.

1. Umumiy qoidalar va bitta bosqich promptini Google AI Studio'ga yuboring.
2. Katta bosqichni qism-qism yuborsangiz ham bo'ladi: bir qism, previewda tekshiruv, keyingi qism.
3. Preview'da sinab ko'ring: Low sifatda ham silliq ishlashi kerak.
4. GitHub'ga push qiling. Server 2 daqiqada o'zi yangilanadi, men kodni ko'rib chiqaman.
5. Biror narsa buzilsa, keyingi bosqichga o'tmang, avval shuni tuzattiring.

```text
UMUMIY QOIDALAR (har bosqichda amal qil):
- Loyiha: kasbi-city, React + TypeScript + Vite, three 0.187. Fayllar: src/engine (dvigatel), src/world (xonalar va jihozlar), src/components (React UI), src/types/scene.ts (umumiy turlar).
- Faqat shu bosqichda aytilgan ishni qil. Keyingi bosqichlarni boshlama.
- Ishni kichik qismlarga bo'l. Har qismdan keyin `tsc --noEmit` va `vite build` o'tsin. Xato bo'lsa, davom etishdan oldin tuzat.
- Maktab rejasini (devorlar, xonalar, o'lchamlar), collision qutilarini, zinalarni, liftni, basketbol fizikasini va post-processing'ni (src/engine/postFx.ts) buzma. Optimizatsiya tizimini (src/engine/optimizer.ts: chunk, frustum va qavat culling) saqla, yangi obyektlarni ham unga ro'yxatdan o'tkaz.
- Low / Medium / High sifatni hurmat qil: har yangi narsa uchun Low'da yengil variant bo'lsin. Low sifatda o'rtacha telefon va kuchsiz noutbukda 30+ FPS saqlansin.
- Takrorlanadigan obyektlar InstancedMesh yoki birlashtirilgan geometriya bilan. Har yangi narsaga LOD yoki masofa bo'yicha yashirish.
- Faqat CC0 yoki bepul litsenziyali asset (Poly Haven, ambientCG, Kenney, Quaternius, Mixamo animatsiyalari). Manba va litsenziyani public/assets/CREDITS.md'ga yoz. GLB'lar meshopt yoki Draco bilan siqilgan, teksturalar 1k WebP yoki KTX2.
- Har yuklanadigan model va teksturaga zaxira bo'lsin: yuklanmasa, oddiy material chiqsin, sahna bo'sh qolmasin.
- Interfeys: matnli yorliq va emoji ishlatma. Belgilarni chiroyli SVG ikonka bilan ko'rsat (lucide-react bor). Ikonkali tugma yetarli, tushuntirish matni yozma. Ekranda faqat o'yinchiga kerak bo'lgan qisqa so'zlar.
- Brendlar: haqiqiy logotip va nomlar ishlatilmaydi (Microsoft, Windows, Chevrolet va h.k.). O'zimizning nomlar.
- Yangi narsa o'z faylida bo'lsin (masalan src/world/doorsAndWindows.ts). schoolEngine.ts'ni yanada kattalashtirma.
- Oxirida qisqa hisobot: nima qo'shildi, qaysi fayllar o'zgardi, nima qilinmay qoldi va nega, Low'da FPS qancha.
```

## Bosqich 0: optimizatsiya (davom etmoqda)

Maqsad: Low sifatda kuchsiz noutbuk va telefonda 30+ FPS, lekin Low ham chiroyli ko'rinishi kerak. Bino bo'laklarga bo'lingan, lekin eng og'ir qismlar hali qolgan.

Oxirgi tekshiruvdagi raqamlar (7fa639a, Low, bino ichida):

- **Ekranda chiziladigan uchburchaklar:** 1.5-1.76 million, maqsad 300 mingdan kam.
- **Eng og'ir qism:** sinf stullari va partalari, 636 stul bitta InstancedMesh'da, taxminan 1 million uchburchak, ichkaridan ham doim chiziladi.
- **Daraxtlar:** 2213 ta barg sharsi, 300-470 ming uchburchak.

**Tugadi deyish mumkin, qachonki:** bino ichida Low'da 300 mingdan kam uchburchak va 250 dan kam draw call, telefonda 30+ FPS, Low ko'rinishi xunuk emas.

```text
BOSQICH 0: OPTIMIZATSIYANI TUGATISH

Maqsad: Low sifatda kuchsiz noutbuk va o'rtacha telefonda 30+ FPS. Low ham chiroyli qolsin: faqat ko'rinmaydigan va uzoqdagi narsani soddalashtir. Yangi obyekt qo'shma.

1-qism. Sinf mebelini xonalarga bo'lish
- src/world/classroomFurniture.ts: hozir 636 stul va 207 parta butun maktab bo'ylab bitta InstancedMesh. Ularni har xona uchun alohida InstancedMesh'ga bo'l (yoki har xona guruhi uchun), har biriga to'g'ri boundingSphere/boundingBox ber.
- Har xona guruhini optimizer.ts'dagi xona/qavat culling'ga ulab qo'y: o'yinchi boshqa qavatda yoki xona eshigi yopiq bo'lsa, xona mebeli chizilmasin.
- Kitoblar, kompyuterlar, lockerlar va boshqa InstancedMesh'larni ham tekshir: butun maktabni qamraydigan bitta instans bo'lmasin.

2-qism. LOD
- Stul va parta uchun 2 daraja: yaqinda (12 m gacha) hozirgi detalli model, uzoqroqda 50-150 uchburchakli sodda variant. Low'da 20 m dan uzoqdagi mebel yashirin.
- Uzoqdagi mayda narsalar (daftar, ruchka, rozetka, o'chirgich) Low'da 8 m dan, Medium'da 15 m dan uzoqda chizilmasin.

3-qism. Daraxtlar
- Barg sharlari (IcosahedronGeometry detail 2) o'rniga kesishgan barg kartalari (2-3 ta tekislik, alphaTest bilan barg teksturasi) yoki detail 0. Shakli tabiiy qolsin.
- Uzoqdagi daraxtlar billboard (bitta tekis rasm). Low'da daraxt soyasi yo'q.

4-qism. Kamera va material
- camera.far tuman masofasiga teng bo'lsin (Low'da hozir far 1400, fog 320).
- Low'da ichki devor va mebel uchun MeshLambertMaterial yoki yengil MeshStandardMaterial (envMap yo'q, normal map yo'q). Ranglar va yorug'lik Medium'ga yaqin qolsin, xira bo'lib qolmasin.
- Ko'chadagi ~350 ta alohida meshni material bo'yicha birlashtir.

5-qism. Teksturalar va yorug'lik
- Hamma teksturalar Low va Medium uchun 1k WebP (yoki KTX2), High uchun 2k. Mipmap yoqiq.
- Low'da sahna qorong'i ko'rinmasligi uchun HemisphereLight qo'sh (osmon och-ko'k, yer iliq-kulrang).
- Bloom kuchini pasaytir, pol roughness'ini ko'tar: pollar ho'ldek yaltiramasin.

6-qism. Tekshiruv
- F3 panelida bino ichida, hovlida va oshxonada Low'da uchburchak, draw call va FPS raqamlarini oldin va keyin yoz.
- Maqsad: bino ichida 300 mingdan kam uchburchak, 250 dan kam draw call.
```

## Bosqich 1: umumiy ishlatish tizimi va oddiy buyumlar

Maqsad: maktabdagi har bir buyum bitta umumiy tizim orqali ishlasin. Buyumga yaqinlashsang ikonka chiqadi, E ni (telefonda ikonkali tugmani) bosasan va buyum o'z ishini qiladi.

Hozir eshik, kuler, kompyuter va doskalar alohida-alohida yozilgan. Bu bosqichda ular bitta ro'yxatga yig'iladi, shunda keyingi har bir yangi buyum bir necha qatorda qo'shiladi.

**Tugadi deyish mumkin, qachonki:** eshik, deraza, chiroq o'chirgich, chiqindi quti va jo'mrak ishlaydi; eski eshik, kuler, kompyuter va doska avvalgidek ishlaydi; Low'da FPS tushmagan.

```text
BOSQICH 1: UMUMIY ISHLATISH TIZIMI VA ODDIY BUYUMLAR

Maqsad: har qanday buyumni bir xil usulda ishlatish. Yaqinlashganda ikonka, E bosilganda harakat. Vaqt, ehtiyojlar, hojatxona, kutubxona va kompyuter OS'ni hali qilma (ular keyingi bosqichlarda).

1-qism. Umumiy tizim
- src/engine/interaction/ papkasini yarat. Unda Interactable interfeysi:
  id, kind, position (Vector3), radius (ishlatish masofasi, odatda 1.6 m), icon (lucide ikonka nomi), canUse(player) => boolean, use(player) => void, update?(dt), state (ixtiyoriy).
- InteractionRegistry: ro'yxatdan o'tkazish, o'chirish, o'yinchiga eng yaqin va kamera yo'nalishiga qaragan bitta buyumni tanlash (masofa + qarash burchagi, devor orqasidagini tanlamaslik uchun oddiy raycast yoki xona tekshiruvi).
- Tanlash har kadrda emas, sekundiga 10 marta hisoblansin. Faqat o'yinchi turgan va qo'shni xonalardagi buyumlar tekshirilsin (xona bo'yicha bo'lingan ro'yxat).
- Hozirgi InteractableManager'dagi eshik, kuler, kompyuter, elektron doska, zal ekrani va zal chiroqlarini shu registry'ga o'tkaz. Ularning animatsiyasi va mantig'i o'zgarmasin, faqat tanlash va ishga tushirish umumiy tizim orqali bo'lsin. Basketbol to'pini ham shu tizimga ula.
- src/types/scene.ts'dagi InteractionPrompt'ni kengaytir: kind o'rniga icon va ixtiyoriy holat (masalan ochiq/yopiq).

2-qism. Ekrandagi ko'rsatkich
- SchoolWalkthrough.tsx'dagi pastki tugmani yangila: buyum ikonkasi va E belgisi, matn yo'q. Buyum ochiq/yoqiq holatda bo'lsa, ikonka shuni ko'rsatsin (masalan eshik ochiq/yopiq, chiroq yoqiq/o'chiq).
- Ekran markazida kichik nuqta (crosshair), buyumga qaralganda u ozgina kattalashsin.
- Telefonda shu tugmaning o'zi bosiladi.

3-qism. Derazalar
- geometryBuilder.ts'dagi WindowOpeningSpec ro'yxatidan har sinf va koridor derazasining bitta tabaqasini ochiladigan qil: plastik ramka, ichkariga qarab burilib ochiladi (yon tomondan, 0.5 sek silliq).
- Ochiq derazadan tashqari tovushi (qushlar, uzoqdagi mashinalar) biroz balandroq eshitilsin.
- Hamma derazalar emas, har xonada 1-2 tasi. Ochilmaydiganlari oldingidek qoladi.

4-qism. Chiroq o'chirgichlar
- archDetails.ts'dagi o'chirgichlarni har xona chiroqlariga ula. E bosilganda shu xonadagi shift panellari emissive'i o'chadi va xonadagi haqiqiy yorug'lik (bo'lsa) o'chadi, xona sezilarli qorong'iroq bo'ladi. Qayta bosilsa yonadi.
- O'chirgich tugmasi bosilganda ozgina harakat va chiqillagan ovoz.

5-qism. Chiqindi qutilar
- Koridor, sinf va hojatxonadagi qutilar ishlasin: E bosilganda qopqog'i ochilib yopiladi.
- Agar o'yinchi qo'lida biror narsa bo'lsa (masalan kulerdan ichilgan bir martalik stakan), u qutiga tashlanadi. Buning uchun oddiy "qo'ldagi narsa" holati qo'sh: kulerdan ichgandan keyin bo'sh stakan qo'lda qoladi, qutiga tashlanmaguncha.
- Qo'lda narsa yo'q bo'lsa, faqat qopqoq ochiladi.

6-qism. Jo'mraklar
- Hojatxona rakovinalaridagi kranlar: E bosilganda suv oqadi (oddiy tekstura animatsiyali shaffof silindr yoki zarrachalar, Low'da faqat silindr), suv ovozi, 5 sekunddan keyin o'zi yopiladi.
- Bu bosqichda ehtiyojlar hali yo'q, shuning uchun faqat ko'rinish va ovoz.

7-qism. Oddiy shakllarni real modellarga almashtirish
- Butun loyihani ko'rib chiq va oddiy bitta quti yoki silindr bo'lib turgan buyumlar ro'yxatini tuz (hisobotga yoz).
- Ulardan eng ko'zga tashlanadiganlarini (chiqindi quti, kran, rakovina, o'chirgich, deraza tutqichi, eshik tutqichi va boshqalar) CC0 GLB model yoki detalli geometriya bilan almashtir. Har biri InstancedMesh, LOD bilan.

8-qism. Tekshiruv
- Har buyumni 5 martadan ishlatib ko'r. Eshik va deraza ochilganda collision to'g'ri o'zgarsin.
- Low'da FPS 0-bosqichdagidan tushmasin.
- Hisobot: registry'dagi buyumlar soni va turlari, qolgan oddiy shakllar ro'yxati.
```

## Bosqich 2: o'yin vaqti va ehtiyojlar

Maqsad: o'yinda o'z soati paydo bo'ladi va o'yinchining ehtiyojlari asta-sekin kamayadi. Bir o'yin kuni 20-30 real daqiqa.

Kelishilgan kun bo'linishi:

| Kun qismi | O'yin vaqti | Real vaqt |
| --- | --- | --- |
| Ertalab | 07:00 - 08:30 | \~5 daqiqa |
| Maktab | 08:30 - 13:45 | 8-10 daqiqa |
| Tushdan keyin va kechqurun | 13:45 - 22:00 | 10-12 daqiqa |
| Tun | 22:00 - 07:00 | uxlash bilan o'tkazib yuboriladi |

Dars jadvali kompyuterdagi qo'ng'iroq jadvalidan olinadi (1-dars 08:30, 6-dars 13:45 da tugaydi). Ehtiyojlar: ochlik, charchoq, kayfiyat, hojatxona.

Taklifim (sen hali tanlamagansan): uy hali yo'qligi sababli, vaqtincha maktab darvozasida "uyga ketish" nuqtasi bo'lsin. U kunni tugatib, ertangi 07:00 ga o'tkazadi. Ochlikni to'ldirish uchun oshxonada bufet (somsa, choy) qo'shilsin.

**Tugadi deyish mumkin, qachonki:** ekranda soat va 4 ta ehtiyoj ikonkasi bor, vaqt jadvaldagidek o'tadi, devor soatlari o'yin vaqtini ko'rsatadi, sahifa yangilansa holat saqlanib qoladi.

```text
BOSQICH 2: O'YIN VAQTI VA EHTIYOJLAR

Maqsad: o'yin soati va o'yinchi ehtiyojlari. 1-bosqichdagi ishlatish tizimidan foydalan. Hojatxona, kutubxona va kompyuter o'zgarishlarini hali qilma.

1-qism. O'yin soati
- src/sim/gameClock.ts: o'yin vaqtini daqiqalarda saqlaydi (kun raqami + 0..1440). Bir yerdan hamma o'qiydi.
- Tezlik kun qismiga qarab o'zgaradi:
  07:00-08:30 -> 5 real daqiqa
  08:30-13:45 -> 9 real daqiqa
  13:45-22:00 -> 11 real daqiqa
  22:00 dan keyin o'yinchi uxlamasa, soat sekin yuraveradi (13:45-22:00 tezligida), charchoq tez oshadi.
- API: now(), dayIndex(), setTimeScale(multiplier, reason) (keyinchalik o'qish vaqtni sekinlashtiradi), skipTo(time) (uxlash, hojatxona), subscribe(event) (masalan 'bell', 'hour').
- Pauza menyusi ochiq bo'lsa yoki sahifa yashirin bo'lsa, vaqt to'xtaydi.

2-qism. Qo'ng'iroq va dars holati
- SchoolPcModal.tsx'dagi BELL_SCHEDULE'ni src/sim/schedule.ts ga ko'chir va ikkala joy shundan foydalansin.
- Dars boshlanishi va tugashida qo'ng'iroq ovozi (pozitsion emas, butun binoda). gameClock 'bell' hodisasini chiqaradi: keyinroq NPC'lar shunga quloq soladi.
- Joriy holat: 'ertalab' | 'dars' | 'tanaffus' | 'maktabdan keyin' | 'tun'.

3-qism. Kun va tun
- Quyosh yo'nalishi, rangi va osmon yorqinligi vaqtga qarab o'zgarsin: ertalab iliq, kunduz oq, 18:00 dan keyin to'q sariq, 20:00 dan keyin tun (ko'cha chiroqlari yonadi, derazalardan yorug'lik).
- Low'da faqat yorug'lik rangi va kuchi o'zgaradi, soyalar qayta hisoblanmaydi. High'da soya yo'nalishi har 10 o'yin daqiqasida yangilanadi, har kadrda emas.
- Devor soatlari (LiveClockSpec) va kompyuterdagi soat (formatClock) real vaqt o'rniga o'yin vaqtini ko'rsatsin.

4-qism. Ehtiyojlar
- src/sim/needs.ts: 4 ta qiymat 0..100: ochlik, charchoq, kayfiyat, hojatxona. Boshlanishi: hammasi yaxshi holatda.
- O'yin vaqti bo'yicha o'zgarish (taxminiy, oson sozlanadigan konstantalar bilan):
  ochlik: o'yin soatiga -8
  charchoq: o'yin soatiga -5, yugurganda 2 barobar tez
  hojatxona: o'yin soatiga -10, kulerdan ichgandan keyin -15 bir martada
  kayfiyat: boshqa uchtasining o'rtachasiga sekin intiladi; kuler, ochiq deraza, basketbolda ochko uni ozgina ko'taradi
- Past holat ta'siri (yumshoq, jazolamasdan): charchoq 20 dan past bo'lsa yugurish tezligi pasayadi va ekran chetlari biroz qorayadi; ochlik 15 dan past bo'lsa kayfiyat tezroq tushadi. O'yinchi o'lmaydi va hushini yo'qotmaydi.

5-qism. Ekrandagi ko'rsatkich
- Ekran yuqori o'ng burchagida: kichik soat (raqamli, masalan 09:42) va kun qismini bildiruvchi ikonka (quyosh / oy).
- 4 ta ehtiyoj: har biri chiroyli chizilgan ikonka (masalan ovqat, yostiq yoki batareya, tabassum, tomchi yoki eshik belgisi) va ostida ingichka aylana yoki chiziq ko'rsatkich. Matn va emoji yo'q.
- Ko'rsatkich 30 dan past tushsa, ikonka sekin pulsatsiya qiladi. Hammasi yaxshi bo'lsa, panel xira tortib, kamroq joy egallaydi.
- Telefonda kichraytirilgan variant.

6-qism. Uxlash va kunni o'tkazish (vaqtinchalik)
- Maktab darvozasi yonida "uyga ketish" buyumi (1-bosqich registry'si orqali, uy ikonkasi). Faqat 13:45 dan keyin ishlaydi. E bosilganda ekran qorayadi, ertangi 07:00 ga o'tadi, charchoq to'ladi, ochlik va hojatxona yarim to'ladi, o'yinchi maktab darvozasida paydo bo'ladi.

7-qism. Ovqat (taklif, oddiy variant)
- Oshxonadagi bufet peshtaxtasi: E bosilganda kichik tanlov oynasi (somsa, non, choy, ikonkalar bilan). Tanlangan narsa ochlikni to'ldiradi. Pul tizimi hali yo'q, shuning uchun bepul.

8-qism. Saqlash
- O'yin vaqti, kun raqami, ehtiyojlar va o'yinchi joyi localStorage'ga har 10 real sekundda va sahifa yopilayotganda saqlansin. Sozlamalarda "yangi kun boshlash" tugmasi (ikonka bilan).

9-qism. Tekshiruv
- Bir to'liq kunni tezlashtirilgan rejimda (debug: F3 panelida vaqtni 10x qilish) o'tkazib ko'r: qo'ng'iroqlar vaqtida chalinsin, osmon to'g'ri o'zgarsin.
- Hisobot: konstantalar qayerda, qaysi fayllar qo'shildi.
```

## Bosqich 3: hojatxona

Maqsad: o'yinchi kabinaga kirib, E ni bosadi, ekran qisqa vaqt qorayadi va hojatxona ehtiyoji to'ladi. Ichkarida nima bo'lishi ko'rsatilmaydi.

**Tugadi deyish mumkin, qachonki:** kabina eshigi ochilib-yopiladi va qulflanadi, E bilan ehtiyoj to'ladi, keyin rakovinada qo'l yuvish mumkin.

Promptning 4-qismi (o'yinchi hozircha o'g'il bola, qizlar hojatxonasi yopiq) mening taklifim: boshqacha xohlasang, uni o'zgartiramiz.

```text
BOSQICH 3: HOJATXONA

Maqsad: hojatxonani to'liq ishlatish mumkin bo'lsin. 1-bosqichdagi registry va 2-bosqichdagi gameClock va needs'dan foydalan. Ichkarida nima bo'layotgani hech qachon ko'rsatilmaydi.

1-qism. Kabina eshiklari
- src/world/restrooms.ts'dagi kabina eshiklarini ochiladigan qil (1-bosqichdagi eshik mantig'i bilan): yaqinlashib E bossa ochiladi, ichkariga kirib yana E bossa yopiladi va qulflanadi.
- Qulf ko'rsatkichi (stallLatch) holatni ko'rsatsin: qizil band, yashil bo'sh.
- Ichkarida o'yinchi qulflanganda, tashqaridan eshik ochilmaydi (keyinchalik NPC'lar uchun ham).

2-qism. Hojatxonadan foydalanish
- Kabina ichida, eshik qulflangan holda unitazga qaraganda yangi ikonka chiqadi. E bosilganda:
  ekran 0.4 sek ichida qorayadi -> 2 sek qora ekran (markazda faqat kichik soat ikonka animatsiyasi) -> gameClock.skipTo(+5 o'yin daqiqasi) -> hojatxona ehtiyoji 100 ga -> suv tortish ovozi -> ekran 0.4 sek ichida ochiladi.
- Kamera va o'yinchi joyi o'zgarmaydi. Hech qanday animatsiya yoki tafsilot ko'rsatilmaydi.
- Ehtiyoj allaqachon 90 dan yuqori bo'lsa, ikonka xira va harakat bajarilmaydi.

3-qism. Qo'l yuvish
- 1-bosqichdagi kranlar: hojatxonadan keyin qo'l yuvilsa, kayfiyat +5 (kichik mukofot). Yuvilmasa jazo yo'q.
- Suyuq sovun idishi va qo'l quritgich ham registry'da: sovun bosilganda kichik ovoz, quritgich 4 sek ishlaydi (ovoz bilan).

4-qism. O'g'il va qizlar hojatxonasi
- O'yinchi qaysi hojatxonaga kirishi mumkinligi uchun oddiy sozlama: hozircha o'yinchi o'g'il bola deb hisoblanadi, qizlar hojatxonasi eshigida "kirib bo'lmaydi" ikonka (qulf) va eshik ochilmaydi. Keyinchalik personaj tanlash qo'shilsa, shu sozlamadan olinadi.

5-qism. Tekshiruv
- 5 marta kirib-chiqib ko'r: eshik collision to'g'ri, o'yinchi kabinada qolib ketmasin.
- Hisobot.
```

## Bosqich 4: kutubxona va elektron kutubxona

Maqsad: javondan kitob tanlab, stolga o'tirib, ekranda haqiqiy kitob sahifalarini o'qish. O'qish paytida vaqt to'xtamaydi, sekinlashadi: bir bob taxminan 15-20 o'yin daqiqasi.

Kitoblar faqat mualliflik huquqi muddati o'tganlaridan bo'ladi. Hozirgi mualliflar kitoblarini ruxsatsiz qo'yib bo'lmaydi.

| Muallif | Asar misollari | Holati |
| --- | --- | --- |
| Alisher Navoiy | g'azallar, "Mahbub ul-qulub" | XV asr, erkin |
| Zahiriddin Muhammad Bobur | "Boburnoma" | XVI asr, erkin |
| Abdulla Qodiriy | "O'tkan kunlar", "Mehrobdan chayon" | 1938-yilda vafot etgan, erkin |
| Abdulhamid Cho'lpon | "Kecha va kunduz", she'rlar | 1938-yilda vafot etgan, erkin |
| Abdurauf Fitrat | dramalar, maqolalar | 1938-yilda vafot etgan, erkin |

Ochiq savol: matnni qayerdan olish. Asarning o'zi erkin, lekin hozirgi nashrning so'zboshisi, izohlari yoki tarjimasi yangi muallifniki bo'lishi mumkin. Shuning uchun faqat asl matnni olish va manbani CREDITS.md'ga yozish kerak.

**Tugadi deyish mumkin, qachonki:** kamida 3 ta kitob to'liq yoki bir necha bobi bilan bor, javondan tanlab o'qish mumkin, o'qilgan joy saqlanadi, vaqt sekinlashadi.

```text
BOSQICH 4: KUTUBXONA VA ELEKTRON KUTUBXONA

Maqsad: kutubxonada kitob tanlash, o'tirish va o'qish. 1-bosqich registry, 2-bosqich gameClock va needs'dan foydalan. Kompyuterdagi kutubxona ilovasi 5-bosqichda, lekin katalogni hozirdan umumiy qilib yoz.

1-qism. Kitoblar katalogi
- public/books/ papkasi: har kitob uchun papka, ichida meta.json (id, nomi, muallif, yili, janr, muqova ranglari, manba, litsenziya) va boblar alohida fayllarda (chapter-01.md va h.k.). Boblar faqat ochilganda yuklansin (lazy).
- src/sim/library/catalog.ts: katalogni o'qiydi, qidiradi, muallif va janr bo'yicha saralaydi. Kompyuter ilovasi ham shundan foydalanadi.
- Faqat jamoat mulkidagi asarlar: Alisher Navoiy, Bobur, Abdulla Qodiriy, Cho'lpon, Fitrat. Boshlash uchun 3-5 ta kitob. Hozirgi mualliflar kitoblarini qo'shma.
- Matnni men (foydalanuvchi) beraman yoki erkin manbadan (masalan uz.wikisource.org) olinadi. Zamonaviy nashrning so'zboshisi, izohlari va sharhlarini qo'shma, faqat asl matn. Har kitob manbasi CREDITS.md'da.
- Muqovalar matnli rasm emas, procedural: rang, naqsh va nom (kitob nomi muqovada bo'lishi mumkin, chunki bu kitobning o'zi).

2-qism. Javondan tanlash
- src/world/library.ts'dagi javonlarni bo'limlarga bo'l (javon yonidagi bo'lim ikonkalari bilan mos: badiiy, she'riyat, tarix va h.k.). Har bo'lim registry'ga bitta buyum sifatida qo'shiladi (kitob ikonkasi).
- E bosilganda o'yin pauzaga emas, "tanlash" holatiga o'tadi: ekranda shu bo'limning kitoblari muqovalari tokcha ko'rinishida (chiroyli, javon uslubida). Sichqoncha yoki barmoq bilan tanlanadi.
- Tanlangan kitob o'yinchi qo'lida (1-bosqichdagi "qo'ldagi narsa"). Javonda o'sha joy bo'shab qolishi shart emas.
- Kitobni kutubxonadan olib chiqib ketish mumkin emas: eshikka yaqinlashganda kitob javonga o'zi qaytadi (kichik ikonka bilan bildiriladi). Taklif: keyinchalik kutubxonachi orqali olib ketish qo'shiladi.

3-qism. O'tirish
- O'qish stollaridagi stullar registry'da (stul ikonkasi). Qo'lda kitob bo'lsa, E bosilganda kamera silliq ravishda o'tirgan holatga tushadi (ko'z balandligi ~1.15 m), stolga qaraydi, kitob stol ustida ochiladi.
- Qo'lda kitob bo'lmasa ham o'tirish mumkin (dam olish, charchoq ozgina tiklanadi).
- Turish: E yoki Esc, yoki telefonda ikonkali tugma.

4-qism. O'qish oynasi
- React komponent src/components/BookReader.tsx: ikki sahifali kitob ko'rinishi (telefonda bitta sahifa), qog'oz teksturali fon, chiroyli serif shrift, sahifa varag'ini aylantirish animatsiyasi.
- Boshqaruv: chap/o'ng strelka, sichqoncha g'ildiragi, telefonda surish. Shrift o'lchamini o'zgartirish ikonkasi. Mundarija ikonkasi (boblar ro'yxati).
- Matn ekranga qarab avtomatik sahifalarga bo'linsin.
- O'qilgan joy (kitob, bob, sahifa) localStorage'da saqlansin, keyingi safar shu joydan ochilsin.

5-qism. Vaqt
- Reader ochiq bo'lganda gameClock.setTimeScale bilan vaqt sekinlashadi: bir bobni o'qish jami taxminan 15-20 o'yin daqiqasi olishi kerak.
- Hisoblash: har sahifa varag'i o'yin vaqtini (bob uchun 17 daqiqa / bob sahifalari soni) ga suradi, sahifalar orasida soat juda sekin yuradi (real daqiqaga taxminan 1 o'yin daqiqasi). Shunda tez varaqlab vaqtni aldash qiyin, sekin o'qiganda esa vaqt tez ketib qolmaydi.
- O'qish paytida qo'ng'iroq chalinsa, ekranning chetida kichik qo'ng'iroq ikonkasi chiqadi.
- Kayfiyat o'qish paytida sekin ko'tariladi, charchoq oddiydan sekinroq oshadi.

6-qism. Tekshiruv
- 3 ta kitobni ochib, 2 bob o'qib, yopib, qayta ochib ko'r: joy saqlansin.
- Kitoblar katalogi umumiy hajmi va yuklanish vaqtini hisobotga yoz.
```

## Bosqich 5: kompyuter (Windows 11 ga o'xshash)

Maqsad: maktab kompyuterlari ichida Windows 11 ga o'xshash, lekin sodda o'z tizimimiz: Pusk menyusi, oynalar, o'z brauzeri va kutubxona ilovasi. Microsoft logotipi va nomi ishlatilmaydi.

Hozir kompyuterda jadval, kod, terminal, bloknot va kalkulyator bor. Bu bosqichda ular yangi ish stoli ichiga ko'chiriladi.

Ochiq savollar:

- **Tizim nomi:** hali tanlanmagan. Promptda vaqtincha "KasbiOS" deb yozilgan, xohlagan nomingga almashtirasan.
- **Brauzer:** haqiqiy saytlarning ko'pi o'yin ichidagi oynada ochilishga ruxsat bermaydi. Shuning uchun taklifim: avval o'yin ichidagi saytlar (maktab sayti, yangiliklar, kutubxona, ob-havo), haqiqiy internet keyinroq alohida qaror bilan.

**Tugadi deyish mumkin, qachonki:** kompyuter yonganda ish stoli chiqadi, Pusk menyusidan ilovalar ochiladi, oynalarni surish, yig'ish va yopish mumkin, brauzer va kutubxona ilovasi ishlaydi.

```text
BOSQICH 5: KOMPYUTER ICHIDAGI TIZIM (WINDOWS 11 GA O'XSHASH)

Maqsad: src/components/SchoolPcModal.tsx o'rniga sodda, chiroyli ish stoli tizimi. Murakkab OS shart emas. Microsoft, Windows nomi va logotipi ishlatilmaydi. Tizim nomi vaqtincha "KasbiOS" (bitta konstantada, oson almashtiriladigan).

1-qism. Tuzilma
- src/components/pc/ papkasi: Desktop.tsx, Taskbar.tsx, StartMenu.tsx, Window.tsx, apps/ (har ilova alohida fayl), osState.ts (ochiq oynalar, fokus, z-index, saqlanadigan sozlamalar).
- Hozirgi ilovalar (jadval, kod, terminal, bloknot, kalkulyator) apps/ ga ko'chirilsin va ishlashi o'zgarmasin.
- Monitor ichida ko'rsatish usuli (projectMonitorRect) saqlansin: tizim 3D monitorning ekrani ichida ko'rinadi. Kerak bo'lsa, "to'liq ekran" ikonkasi bilan kattalashtirish.

2-qism. Ko'rinish
- O'rtada joylashgan vazifalar paneli (taskbar), yarim shaffof, xira orqa fon (backdrop-blur). Chap tomonda o'z logotipimiz (oddiy geometrik belgi, masalan to'rt rangli emas, o'zimizning shakl).
- Pusk menyusi: mahkamlangan ilovalar ikonkalari to'ri, pastda foydalanuvchi ikonkasi va o'chirish tugmasi. Qidiruv maydoni ilovalarni nomi bo'yicha topadi.
- O'ng tomonda: soat (o'yin vaqti, 2-bosqichdagi gameClock'dan), Wi-Fi va ovoz ikonkalari.
- Ish stoli fon rasmi: Kasbi manzarasi yoki chiroyli gradient; sozlamalarda 3-4 tadan tanlash.
- Yumaloq burchakli oynalar, soya, ochilish va yopilish animatsiyasi.
- Barcha ikonkalar o'zimizning yoki lucide-react, hech qanday Microsoft ikonkasi emas.

3-qism. Oynalar
- Har ilova oynada ochiladi: sarlavha qatorini surib ko'chirish, chetidan o'lchamini o'zgartirish, yig'ish, kattalashtirish, yopish (uchta ikonka).
- Taskbar'da ochiq ilovalar ostida kichik chiziq, bosilganda oyna oldinga chiqadi yoki yig'iladi.
- Bir vaqtda ko'pi bilan 6 ta oyna.

4-qism. Brauzer
- apps/Browser.tsx: manzil qatori, orqaga/oldinga/yangilash ikonkalari, yorliqlar (tabs), sevimlilar qatori.
- Hozircha faqat o'yin ichidagi saytlar (React sahifalari, internetga chiqmaydi). Manzillar o'zimizning domen uslubida, masalan maktab.kasbi, yangiliklar.kasbi, kutubxona.kasbi, obhavo.kasbi.
  maktab.kasbi: maktab haqida, dars jadvali, e'lonlar.
  yangiliklar.kasbi: tuman yangiliklari (o'yin ichidagi uydirma yangiliklar).
  kutubxona.kasbi: kutubxona katalogi (4-bosqichdagi catalog.ts).
  obhavo.kasbi: o'yindagi ob-havo va vaqt.
- Noma'lum manzil kiritilsa, chiroyli "sahifa topilmadi" sahifasi (ikonka bilan).
- Haqiqiy internetga ulanish qo'shma (alohida qaror kerak).

5-qism. Kutubxona ilovasi
- apps/Library.tsx: 4-bosqichdagi katalogdan kitoblar ro'yxati, qidiruv, muallif bo'yicha filtr. Kitob ochilganda 4-bosqichdagi BookReader shu oyna ichida ochiladi va o'qilgan joy umumiy bo'ladi.
- Kompyuterda o'qiganda ham vaqt 4-bosqichdagidek sekinlashadi.

6-qism. Boshqa ilovalar
- Fayllar: sodda fayl boshqaruvchisi (papkalar: Hujjatlar, Rasmlar, Darslar). Bloknotda saqlangan fayllar shu yerda ko'rinadi. Hammasi localStorage'da.
- Sozlamalar: fon rasmi, yorug'lik/qorong'i rejim, ovoz.
- Rasm ko'rish: maktab rasmlari (o'yin ichidagi).

7-qism. Yoqish va o'chirish
- Yoqilganda qisqa yuklanish ekrani o'zimizning logotip bilan (2 sek), kirish ekrani (foydalanuvchi ikonkasi, "kirish" tugmasi, parol yo'q).
- O'chirish Pusk menyusidan: tizim yopiladi, o'yinchi o'rnidan turadi (exitPc). Esc tizimni o'chirmasdan turadi va keyingi safar shu holatdan davom etadi.

8-qism. Tekshiruv
- Kompyuter sinfidagi bir nechta kompyuterda sinab ko'r, har birining ochiq oynalari alohida saqlansin.
- Telefonda: oynalar ekranga sig'sin, tegish bilan boshqarilsin.
- Hisobot.
```

## Bosqich 6-8: odamlar (NPC)

Odamlar optimizatsiyadan va buyumlar ishlay boshlagandan keyin qo'shiladi, chunki ular eng og'ir qism va qo'ng'iroq, vaqt, eshiklarga tayanadi.

| Bosqich | Nima | Asosiy narsa |
| --- | --- | --- |
| 6 (A) | Atrofni jonlantiradigan odamlar | qo'ng'iroq bo'yicha hayot, o'yinchiga reaksiya |
| 7 (B) | O'qituvchi reaksiyalari va oddiy vazifalar | vazifalarning boshlanishi |
| 8 | Sinfdoshlar yuzi | rozilik bilan, oson olib tashlanadi |

Sen taklif qilingan, lekin hali tanlanmagan qo'shimcha g'oyalar: dushanba saf tortish (madhiya va bayroq), navbatchi o'quvchilar, ob-havoga reaksiya, tasodifiy voqealar, somsa bilan bufet, darsdan keyingi to'garaklar va darvozada ota-onalar, obro' tizimi. Ular promptlarga kiritilmagan.

### Bosqich 6: odamlar A

**Tugadi deyish mumkin, qachonki:** dars paytida sinflar to'la, tanaffusda koridor gavjum, odamlar o'yinchiga salom beradi va yo'l beradi, Low'da 30+ FPS.

```text
BOSQICH 6: ODAMLAR A - ATROFNI JONLANTIRISH

Maqsad: maktab tirik ko'rinsin. O'quvchilar, o'qituvchilar, qorovul va farrosh qo'ng'iroq jadvali bo'yicha yashaydi va o'yinchini sezadi. Gaplashish va vazifalar hali yo'q. 2-bosqichdagi gameClock 'bell' hodisasi va schedule.ts'dan foydalan.

1-qism. Modellar va animatsiyalar
- Tayyor animatsiyali modellar (Quaternius, Kenney yoki Mixamo animatsiyalari CC0 modelga ulangan). Rigged GLB, meshopt bilan siqilgan, bitta skelet hammasi uchun.
- Turlar: o'quvchilar maktab formasida (oq ko'ylak, to'q ko'k yoki qora shim/yubka, ba'zilarida jilet), o'qituvchilar (kattalar kiyimi), qorovul, farrosh (supurgi bilan).
- 8-10 xil tashqi ko'rinish: bo'y, soch, kiyim rangi tasodifiy. Bir xil klonlar yonma-yon turmasin.
- Animatsiyalar: turish (2-3 xil), yurish, sekin yurish, partada o'tirish, gaplashish (qo'l harakati), qo'l silkitib salomlashish, chetga chiqish, turtilganda orqaga qalqish, supurish.

2-qism. Qo'ng'iroq bo'yicha hayot
- Har NPC'ning kunlik jadvali: kelish (07:30-08:25 darvozadan), dars (o'z sinfida partada), tanaffus (koridor, hovli, oshxona, kutubxona orasida tasodifiy tanlov), darsdan keyin uyga ketish (darvozadan chiqib, ko'rinmay qoladi).
- O'qituvchi dars paytida doska oldida turadi yoki sinf ichida yuradi, tanaffusda o'qituvchilar xonasiga boradi.
- Qorovul darvoza yonida, farrosh koridorlarda sekin yurib supuradi.
- Yurish uchun xona va koridorlar bo'yicha waypoint grafi (eshiklar orqali). NPC eshikka yaqinlashganda eshik 1-bosqichdagi tizim orqali ochiladi.

3-qism. O'yinchini sezish
- 4 m ichida o'yinchiga boshini buradi (bosh suyagini aylantirish, butun tanani emas).
- Birinchi marta yaqinlashganda ba'zilari "Assalomu alaykum" deydi (ovoz + boshida kichik salom ikonkasi), har NPC kuniga bir marta.
- O'yinchi yo'lida tursa, chetga chiqib aylanib o'tadi.
- O'yinchi yugurib urilib ketsa: NPC qalqiydi, norozi ovoz chiqaradi, o'yinchiga qaraydi.
- Tanaffusda 3-5 kishilik guruhlar bo'lib turib gaplashadi.

4-qism. Optimizatsiya
- Low: o'yinchiga yaqin 20-30 ta to'liq animatsiyali NPC, qolganlari sodda (kam kadrli animatsiya yoki faqat turish pozasi), uzoqdagilar yashirin. Medium va High'da ko'proq.
- Animatsiya yangilanishi masofaga qarab: yaqinda har kadr, o'rtada har 2-4 kadr, uzoqda to'xtatilgan.
- LOD: yaqinda to'liq model, uzoqda soddalashtirilgan. SkeletonUtils.clone, umumiy materiallar va tekstura atlasi.
- NPC soyasi faqat High'da. Optimizer'dagi qavat va xona culling'iga ula.

5-qism. Ovoz
- Koridor va hovlida bolalar shovqini, tanaffusda baland, darsda past. Pozitsion audio.

6-qism. Tekshiruv
- Bir to'liq maktab kunini (10x tezlikda) kuzat: hech kim devorga yopishib qolmasin, havoda yurmasin, eshik oldida tiqilib qolmasin.
- Hisobot: har sifatda NPC soni va FPS.
```

### Bosqich 7: odamlar B

**Tugadi deyish mumkin, qachonki:** o'qituvchilar yugurganda tanbeh beradi, qorovul kirish kartasini so'raydi, sinf jurnalini olib borish vazifasini bajarish mumkin.

```text
BOSQICH 7: ODAMLAR B - O'QITUVCHI REAKSIYALARI VA ODDIY VAZIFALAR

Maqsad: odamlar o'yinchiga javob qaytaradi va birinchi oddiy vazifalar paydo bo'ladi. Jinoyat va zo'ravonlik yo'q.

1-qism. Gap va ovoz tizimi
- src/sim/dialogue/: qisqa gaplar (o'zbekcha matn + ixtiyoriy ovoz fayli). NPC boshi ustida kichik pufakcha yoki ekran pastida subtitr.
- Ovoz hozircha yo'q bo'lsa, faqat subtitr. Ovozlar keyin qo'shiladi.

2-qism. Reaksiyalar
- O'qituvchi yaqinida koridorda yugursa: "Yugurma!" (bir necha variant), o'yinchiga qaraydi. Takrorlansa, kayfiyat ozgina tushadi.
- Dars paytida koridorda yursa, o'qituvchi "Darsga kir" deydi.
- Darsga kechiksa, sinfga kirganda o'qituvchi qisqa tanbeh beradi.

3-qism. Vazifalar tizimi (boshlanishi)
- src/sim/tasks/: vazifa = nomi, ikonka, qadamlar, mukofot. Ekranning chap yuqorisida joriy vazifa ikonkasi va qadami (qisqa). Maqsad joyida kichik marker.
- 1-vazifa: ertalab qorovul darvozada kirish kartasini so'raydi. O'yinchi kartani ko'rsatadi (E), kirishga ruxsat.
- 2-vazifa: o'qituvchi "Sinf jurnalini o'qituvchilar xonasiga olib bor" deydi. Jurnal qo'lda (1-bosqichdagi qo'ldagi narsa), olib borilganda kayfiyat ko'tariladi.
- Vazifalar kuniga 1-3 ta, tasodifiy NPC'lardan.

4-qism. Tekshiruv
- Har vazifani boshidan oxirigacha bajarib ko'r, yarim yo'lda tashlab ketilsa ham o'yin buzilmasin.
- Hisobot.
```

### Bosqich 8: sinfdoshlar yuzi

Sinfdoshlaring rozi bo'lgan, bu NPC rejasining oxirgi qadami. Sayt ochiq bo'lgani uchun ota-onalarning ham roziligini olish yaxshi.

Qoidalar:

- **Ism:** to'liq ism-familiya yozilmaydi, faqat taxallus yoki umuman ismsiz.
- **Olib tashlash:** kimdir so'rasa, uning yuzi bitta qatorni o'chirish bilan olib tashlanadi.
- **Rasm:** faqat o'zi bergan 2-3 ta rasm (old va yon tomondan), rasmlarning o'zi repoda saqlanmaydi, faqat tayyor 3D bosh yoki yuz teksturasi (bu mening taklifim).

```text
BOSQICH 8: SINFDOSHLAR YUZI

Maqsad: rozilik bergan sinfdoshlar yuzini NPC'larga qo'yish. Shaxsiy ma'lumot himoyasi birinchi o'rinda.

1-qism. Tuzilma
- public/faces/<id>/ papkasi: head.glb (rasmdan yasalgan 3D bosh) yoki face.webp (tayyor modelga qo'yiladigan yuz teksturasi). Asl rasmlar repoga qo'shilmaydi.
- src/sim/faces.ts: ro'yxat. Har yozuvda: id, taxallus (ixtiyoriy, to'liq ism emas), qaysi NPC turi (o'quvchi, sinfdosh), enabled (true/false).
- Biror yozuv enabled=false bo'lsa yoki papka yo'q bo'lsa, NPC oddiy tasodifiy yuz bilan chiqadi. Olib tashlash = yozuvni o'chirish va papkani o'chirish.

2-qism. Boshni ulash
- head.glb bo'lsa: NPC modelining boshi yashiriladi va o'rniga yangi bosh bosh suyagiga (Head bone) ulanadi, o'lchami va rangi bo'yin bilan moslashtiriladi.
- face.webp bo'lsa: modelning yuz qismi UV'siga tekstura qo'yiladi.
- Bu NPC'lar faqat o'yinchining sinfida va yaqin atrofda, boshqa joyda takrorlanmaydi.

3-qism. Optimizatsiya
- Har bosh 3-5 ming uchburchakdan ko'p bo'lmasin, tekstura 512 px (Low'da 256).
- Uzoqdan sodda boshga almashadi.

4-qism. Tekshiruv
- Bitta yozuvni o'chirib, o'yinda o'sha odam oddiy yuz bilan chiqqanini tekshir.
- Hisobot.
```

## Keyinroq: hayot simulyatori, transport, tuman

Bu qismlar uchun Gemini promptlari hali yozilmagan: ular oldingi bosqichlar tugagach, o'sha paytdagi kodga qarab yoziladi.

### Hayot simulyatori

- **Kun:** maktab kuni, ehtiyojlar (2-bosqichda boshlanadi), darsdan keyin erkin vaqt.
- **Pul uchun ishlar:** yetkazib berish, do'konda yordam, keyinroq taksi.
- **Maqsadlar:** velosiped, telefon, mashina, o'z xonasi, uy.
- **Baholar:** yaxshi baholar yangi ishlarni ochadi.
- **Vazifalar:** GTA uslubida, jinoyatsiz, asta-sekin qo'shiladi (7-bosqichda boshlanadi).

### Transport

1. **Velosiped:** maktab hovlisi tayyor bo'lgach.
2. **Mashina haydash:** maktab atrofidagi ko'chalar tayyor bo'lgach.
3. **Yo'l harakati:** boshqa mashinalar va svetoforlar, tuman kattalashgach.

Mashinalar Spark, Nexia, Cobalt, Onix, Malibu'ga o'xshaydi, lekin o'z nomlari bilan, Chevrolet nomi va logotipisiz.

### Tuman va ko'p o'yinchi

- **Dunyo:** maktabdan boshlanib, atrofdagi ko'chalar, keyin butun Kasbi tumani.
- **Ko'p o'yinchi:** ancha keyin, SIELTA VPS'ida.
- **Kechiktirilgan:** Blender'da yorug'lik (lightmap) pishirish, chunki AI Studio Blender'ni ishlata olmaydi va noutbuk kuchsiz.
