# kasbi-city — ish topshirish hujjati (Claude Duet → Claude Code)

Yangilangan: 2026-12-29. Bu hujjat Claude Duet'dagi "gta-in-uzbekistan" kanalida qilingan hamma ishni jamlaydi, Claude Code shu yerdan davom ettiradi.

> **2027-01-01:** hikoya o'yini ishi vaqtincha topshirildi, oxirgi holat: `docs/DAVOM-ETISH-SESSIYA.md`.

## 1. Loyiha nima

- Kasbi tumani ixtisoslashtirilgan maktabi (Oqqamish MFY) va keyin butun tuman — brauzerda ishlaydigan, GTA 4 uslubidagi 3D o'yin.
- Sifat chegarasi: korzinka.visage.my darajasi — **eng past** chegara. Detallar muhim.
- Ikki qism:
  1. **Ochiq sayt** — oddiy hayot simulyatori (Sims + GTA), qat'iy syujet yo'q. 1 o'yin kuni = 20–30 real daqiqa. Pul → velosiped → mashina. Har bir buyum ishlatiladigan (ikonka + E, vaqt va ehtiyojlar, hojatxona fade, public-domain kitobli kutubxona, KasbiOS kompyuter). Mashina o'g'irlash qoladi (oqibatlari bilan).
  2. **Yashirin hikoya o'yini "Oxirgi qo'ng'iroq"** — vaqt halqasi. Ochiq saytda ko'rinmaydi.

## 2. Texnik holat

- Repo: `Botirali2009/kasbi-city` (ochiq). React 19 + TypeScript + Vite 8, Three.js 0.187, cannon-es.
- Jonli: https://kasbi-city.duckdns.org — Contabo VPS, `/opt/kasbi-city`, `pm2 serve` 8080 port, SIELTA nginx orqasida (nginx bloki SIELTA repo `deploy/nginx.conf`da), 8080 ufw bilan yopiq. Server GitHub `main`ni **har 2 daqiqada o'zi tortadi**, log: `/var/log/kasbi-city-update.log`.
- Muhim papkalar:
  - `src/engine/` — maktab dvigateli (`schoolEngine.ts`, `postFx.ts`, `optimizer.ts`, `npcSystem.ts`, `npcAvatars.ts`, `interactables.ts`, ...).
  - `src/story/` — hikoya rejimi (`StoryMode.tsx`, `PhoneOverlay.tsx`, `Subtitle.tsx`), `src/story/navbatchi/` — 1–2-bob (`NavbatchiGame.ts`, `anomalies.ts`, `halqaStory.ts`, `people.ts`, `voice.ts`, ...).
  - `public/models/` — mashinalar (~26 MB) va `npc/`, `story/` avatarlar.
  - `scripts/voice-lines.mjs` — ovoz qatorlari ro'yxati, `.github/workflows/voices.yml` — yozuvlarni yuklab oluvchi Action.
- Ochiq sayt bosh sahifada maktab bilan ochiladi, 16 ta maktab NPC'si real 3D.

## 3. Hikoya: "Oxirgi qo'ng'iroq"

- **To'liq ssenariy rejasi: [docs/SSENARIY.md](SSENARIY.md).** Boblar tartibi, qahramonlar, kulgili lahzalar va qurish tartibi shu fayldan olinadi (1-2-bob tafsilotlarida Claude Doc'lar ustun). Finalda Dilnoza o'yinchining tanloviga qarab harakat qiladi.
- **Oxirgi qarorlar va tugamagan ishlar: [docs/DAVOM-ETISH.md](DAVOM-ETISH.md)** (avval shuni o'qi). 1-bobning yangi, 1 soatlik rejasi va uni ochiq sayt maktabiga ko'chirish: [docs/1-BOB-HALQALAR.md](1-BOB-HALQALAR.md). Fayllar zid kelsa, DAVOM-ETISH ustun.
- **1-bobni ko'chirish holati** (`claude/upbeat-babbage-o1wvvo` branch): 1-, 2- va 3-bosqich hamda alohida interfeys tayyor, yo'li `#/ichki-maktab`. Kod: `src/story/maktab/` (dunyo, tungi yorug'lik, zina halqasi, saqlash), `src/story/ui/` (bosh sahifa, menyu, ikonalar). Eski `#/ichki` o'zgarmagan. 3-bosqich: koridorda 74 ta o'zgarish (`anomalies.ts`; buyumlarni binodan ajratib oladigan `loose.ts` + `regions.ts`, yo'q narsalar `things.ts`, soatlar `clocks.ts`). 4-bosqich boshlandi: kutubxona tayyor (`library.ts` jihozlari, `libraryChanges.ts` 18 ta o'zgarish, `routeFor` yo'l tanlaydi, chap blok chiroqlari `night.ts` dagi `ROOM_LAMPS`, ko'rinishi `world.cullLeft`). Birinchi kirish doim o'zgarishsiz, xonaga kirmaguncha g'arbiy zina yopiq. Portretlar Magic Patterns'da chizilgan, varaq tovushi Kenney (CC0). Zal ham tayyor (`hall.ts` bezagi va eshigi, `hallChanges.ts` 19 ta o'zgarish; 11-, 12-, 14-aylana, keyin tasodifiy). Rejadagi `z_piano_note` o'rniga `z_screen_on` va `z_chair_gone`: CC0 pianino yozuvi topilmadi. Nafas va qarsak ovozi OpenGameArt (CC0). Tungi fon `dread.ts`: past fon musiqasi halqalar bilan kuchayadi (16 dan keyin pasayadi), 3-halqadan ba'zan fon jim bo'ladi yoki xirgoyi / musiqa qutisi chiroyli boshlanib, buzilib, birdan to'xtaydi, keyin chiroq o'chadi va orqada nafas eshitiladi; orada boshqa xona va qavatlardan taqir-tuqur (yuqorida yugurish, stul ag'darilishi, eshik, taqillash, chelak), sudralish, shitirlash, g'ijirlash; bular o'zgarish hisoblanmaydi va tovushli o'zgarish paytida jim turadi. Yozuvlar OpenGameArt, hammasi CC0. Oshxona (`canteen.ts`, `canteenChanges.ts`, 12 o'zgarish, 15-raqam): spine yo'lagi oxiridagi orqa zinadan pastga, zaldan o'tib 1-qavat yo'lagi orqali g'arbiy zinadan yuqoriga (bu oldinga hisob, `below` belgisi `MaktabGame.stairLoop`da); o'zgarish bo'lsa kelgan zinadan ortga. Sardorning ikkinchi qo'ng'irog'i orqa zinada. Muzlatkich va suv ovozi OpenGameArt CC0. Keyingisi: hovli, sport zal.
  - **Hovli (H, 16-halqa)** `main`da. Kod: `yard.ts`, `yardChanges.ts` (12 ta `h_*`), `cat.ts`; mushuk `docs/tools/cat/sculpt.py` bilan yasalgan. Hovli chiroqlari `night.ts` (`YARD_LAMPS`), bino ichidagi mayda narsalar hovlidan chizilmaydi (`world.ts`, `INNER`/`LOBBY` qatlamlari). Kechasi bayroq tushirilgan, u ko'tarilgan bo'lsa o'zgarish. Hali yo'q: kirish zalida mudrayotgan Ergash aka (o'tirish animatsiyasi yo'q), yangi gaplarning ovozi.
  - **Sport zali (S, 18-halqa)** `main`da. Kod: `gym.ts` (arqonlar, tablo, to'p javoni, shaxmat), `gymChanges.ts` (8 ta `g_*`). Yo'l: markaziy zina pastga, 1-qavat sharqqa, zal, sharqiy zinadan yuqoriga = oldinga (`below` endi sharqda ham ishlaydi). Chiroqlari `night.ts` `ROOM_LAMPS` oxirida, ko'rinishi `world.cullGym`, o'ng blok bo'laklari `rightPart` (RW/RC/RR/RH). 17-halqa endi doim koridor.
  - **Dilnozaning 10 ta izi** `main`da. Kod: `traces.ts` (joylar, soya, 12-halqadan keyingi kuy ishorasi), `ui/Photos.tsx` (daftardagi suratlar). Faqat o'zgarishsiz halqada chiqadi: xonaning hamma izi va bitta koridor izi. Surat o'yinning o'zidan olinadi (`photograph`), saqlashga yoziladi (`photos`). Iz ko'rilgan halqada orqaga qaytilsa raqam joyida qoladi. 204-xona shu izlar uchun doim ochiq. Qolgani: A–D voqealar, `x_*`, yakun (8+ iz = to'liq yakun).
- 25-may qayta-qayta takrorlanadi, faqat o'yinchi eslab qoladi. Maqsad — 26-mayga yetish.
- Sabab: **"Dilnozaning tilagi"** — oilasi ko'chib ketyapti, arxivdagi eski qo'l qo'ng'irog'iga tilak qilgan. Final — qo'ng'iroqni chalish.
- Tuzilish: 1-bob "Kechki navbatchi" → halqani tergov qilish → har yo'qolgan sinfdoshning hikoyasi boshqa janrda → "Katta reja" heist finali → tarmoqlanuvchi yakun. Kulgili lahzalar ham kerak.
- Yashirin yo'llar: `/#/ichki`, test: `/#/ichki-yakun`, `/#/ichki-yakun-toliq`.
- Tayyor:
  - 1-bob: qorovulxona, tungi koridor, 8 ta to'g'ri halqa ("raqam sakkizga yetsa" — Ergash aka ovozida, shuning uchun 8 o'zgarmaydi; ko'proq halqa uchun shu gapni qayta yozdirish kerak). 24+ tasodifiy mayda anomaliya (kamera burilishi, o't o'chirgich rangi, shkaf tepasidagi quti, klyuchatel, soat, hovlidagi odam...). Uch halqadan ikkitasida o'zgarish, 3-halqadan keyin maydalashadi, 6-dan keyin faqat mayda. Dilnozaning izlari tasodifiy halqa/joyda, kichik; 5 ta iz topilsa 202-xonada daftar yakuni.
  - Sumka sababi: qizil "Bitiruvchi" lentasi, o'qituvchi yozuvi "Ertaga oxirgi qo'ng'iroqni sen chalasan", Dilnozaning yozuvi "Iltimos, chalma".
  - 2-bob "Halqa": 3 yo'l (Dilnozaning telefoni, 110-muzey Tursunoy opa bilan, noma'lum raqamdan SMS). Kunduzgi ko'cha.
  - **Hali yo'q:** marosim va 2-bob oxiri.
- Personajlar — hammasi Microsoft Rocketbox avatarlari (MIT): Ergash aka (qorovul), Sardor, Gulnora opa (11-B sinf rahbari, Business_Female_03), oyi, o'yinchi tanasi/qo'li smartfon bilan.
- Ssenariy hujjatlari (Claude artifact): 1-bob https://claude.ai/artifact/NwWAPYpfKg2zaNDxxjnkuL, 2-bob https://claude.ai/artifact/KMLz59de3vg2PpFz1JtbZd, chuqur tahlil va ish tartibi https://claude.ai/artifact/P7s6QBJvv62KZ88HjP499M.

## 4. Ovozlar (VoiceLab)

- Tanlangan ovozlar: Ergash aka + interkom — Xurshid (yoshroq tuyuladi, lekin qolsin), Sardor — Abdulhay Otaxo'jayev, Gulnora opa — Safiya, oyi — Gulbahor, Dilnoza — Nozima. Sirli ovoz uchun Kamola Silk yoqqan.
- 37 tadan 34 qator tayyor va merge qilingan. Kutmoqda (VoiceLab krediti tugagan): `25cd77f4`, `7a6d0d4e`, `2fac3506`, Tursunoy opaning 8 ta gapi (ovoz tanlanmagan), **qahramonning 37 ta gapi** (ovoz tanlanmagan).
- VoiceLab'da yillik tarifga 50% chegirma 31-dekabr 23:59 gacha.
- Ovoz yo'li: signed URL (10 daqiqa) → `voices` branchiga `incoming.json` → GitHub Actions mp3 qiladi.

## 5. Ma'lum muammolar / qarorlar

- **Mashinalar:** modellar qoladi, faqat nomi va logotipi o'zbekcha o'ylab topilgan nomga o'zgaradi (Spark/Nexia/Cobalt/Onix/Malibu o'xshashlari). Diqqat: bitta model CC-BY-NC-SA (tijoriy foydalanish mumkin emas) — reklama qo'shilsa shu bitta almashtiriladi.
- 1-bob 15 daqiqada tugagan edi; 26-dekabrda uzaytirildi va qiyinlashtirildi (commit 375b893). Yana uzaytirish mumkin (Steam 2 soat refund qoidasi).
- Tashkent Drive (tashkentdrive.com) tahlilidan olinadigan g'oyalar: grafikani avtomatik tanlash (past/oddiy/ultra, qulasa bir daraja pastga), har modelning 3 xil LOD nusxasi, Telegram Mini App, haqiqiy ob-havo (Open-Meteo), maktab eshigidan boshlanadigan havola, Telegram ichida "Chrome'da oching" ogohlantirishi. Bloom/ekran effektlari va interyerda kasbi-city oldinda.

## 6. Keyingi ishlar (tartib bilan)

1. Mashinalar nomi va logotipini o'zgartirish.
2. **Birinchi o'rinda:** 1-bobni 1 soatlik qilish va ochiq sayt maktabiga ko'chirish (`docs/1-BOB-HALQALAR.md`, 11-bo'lim), hikoya o'yinining bosh sahifasi.
3. 2-bob: marosim va bob oxiri.
4. Yengillashtirish (1-bosqich, 2026-12-29) va haydash fizikasi (2-bosqich, 2026-12-30) qilindi. Umumiy reja, o'lchovlar va qolgani: **docs/TASHKENT-DRIVE-DAN-YAXSHIROQ.md**.
5. Foydalanuvchi o'zi yasaydigan 3D modellarni qo'shish (GPT-6.3 Astra + Blender bilan yasayapti). To'liq reja va promptlar: **docs/3D-MODELLAR.md**. Dilnozaning o'zi tayyor (`dilnoza.glb`, `createDilnoza()`, skriptlar `docs/tools/dilnoza/full`), hozir soya va hovlidagi qiz o'rnida; finaldagi roli: o'yinchining tanloviga qarab harakat qiladi (`docs/SSENARIY.md`, 7-bob). Ulangan: daftar, sumka, telefon, shkaflar (ko'k ro'mol bilan), muzey vitrinasi va eksponatlari, sinf jurnali; oddiy buyumlar `docs/tools/props` dagi kod bilan yasaladi. Qo'ng'iroq fayli tayyor, hali sahnada yo'q. Qizil "Bitiruvchi" lentasi (`sash_desk.glb`) ham joyida. Navbatda: Rocketbox odamlari uchun o'zbekcha kiyim (forma, do'ppi, qorovul formasi, ro'mol) (Damas kerak emas: u "Uchqun" nomi bilan bor; velosiped tayyor: `src/world/bicycle.ts`, haydovchisi `bikeRider.ts` (qo'l-oyog'i rul va pedalga ergashadi), kamera uning boshida: `turnRiderHead()`, qo'ng'iroq Q tugmasida: `src/engine/bikeBell.ts`), mahalla uylari, do'kon/bekat/choyxona.
   - Byudjet: mashina 15–25k uchburchak + 2–3k LOD, 2048 tekstura; buyum 0.5–3k uchburchak, 512–1024 tekstura; GLB, metr, markaz pastda, Y yuqoriga, g'ildiraklar alohida.
6. VoiceLab krediti bo'lganda: qolgan ovozlar va qahramon ovozi.

## 7. Bulutda Blender

Claude Code bulut sessiyasi Linux konteynerda ishlaydi: Blender'ni ekransiz (`blender -b --python script.py`) o'rnatib ishlatsa bo'ladi — model yasash, GLB eksport, siqish, LOD. GPU yo'q, render faqat CPU (Cycles). Buning uchun sessiyaning tarmoq ro'yxatida `download.blender.org` (yoki `mirror.clarkson.edu`) ochiq bo'lishi kerak.

## Maktab haqiqiy joyida (3-bosqichdan keyin)
- O'yindagi maktab Mug'londagi haqiqiy joyida turadi. Shahar maktab koordinatasiga buriladi: `src/world/kasbi/place.ts`.
- Hovli shakli ikki joyda bir xil bo'lishi shart: `src/world/schoolYard.ts` (YARD) va `docs/tools/kasbi-hand.py` (YARD).
- Orqa hojatxona va ikkita maydon joyi: `src/engine/constants.ts` (REAR_WC, SMALL_PITCH, BIG_PITCH).
- Xarita o'zgarsa: `kasbi-map.py`ni qayta ishlatib, `kasbiFiles.ts`dagi VERSION oshiriladi.

## Kecha, uylar, bozor va do'konlar

- Tungi chiroq: `src/world/kasbi/nightLight.ts` - barcha lampalar (ko'cha, mahalla simyog'ochlari, darvoza, do'kon, bozor) 512x512 m bitta rasmga chiziladi, shader undan bir marta o'qiydi. Yangi lampa: `MeshBuffer.lamp()` yoki `lampsOf`. Lampa soni tezlikka deyarli ta'sir qilmaydi.
- Porlash turi vertexdagi `hue` bilan: 0 iliq, 250 oq/televizor, `BULB` lampaning o'zi.
- Bozor mollari: `goods.ts` (BatchedMesh, `public/world/market.glb`, faqat yaqindagilar, sifatga qarab uchburchak chegarasi). Uzoqda yashiklar bo'yalgan ko'rinishda (`TEX.goods`). Rasta, soyabon, do'kon old qismi: `stalls.ts`; do'kon turlari `TRADES`.
- Modellarni qayta yig'ish: `docs/tools/market-atlas.py` -> `market-build.mjs` -> `market-pictures.mjs` -> `kasbi-textures.py` -> `kasbi-textures.mjs`, keyin `kasbiFiles.ts` VERSION oshiriladi. Meva, yashik, stul, quti, qozon: polyhaven.com, CC0.
- Foydalanuvchi qarori: ko'chalarda odam kerak emas.
- Reklama joylari: `ads.ts` (joylar `town.ts`da), rasm almashtirish kodsiz: `docs/REKLAMA.md`. Farovon savdo majmuasi: `farovon.ts` (rasmga qarab, favvora, yorug' ustunlar).
- Ko'kalamzor: yer rangi `meshBuffer.ts` shaderida (`uGrass`: tuproq/o't chegarasi), o't tutamlari `grass.ts` (Poly Haven CC0, rasmi `docs/tools/kasbi-grass`), daraxtlar 40 ming, `kasbi-map.py` oxirgi daraxt bo'limida.
