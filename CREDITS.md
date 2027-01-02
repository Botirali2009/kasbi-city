# Credits / Mualliflar

## 3D mashina modellari (public/models)

Barcha modellar Sketchfab'dan olingan, glTF-Transform bilan siqilgan va soddalashtirilgan.

| Fayl | Model | Muallif | Litsenziya |
|---|---|---|---|
| sedan_cobalt.glb | chevrolet Cobalt ltz — https://sketchfab.com/3d-models/chevrolet-cobalt-ltz-6bbacfcb4c224acda978f5ee74554b58 | uzb_rx7 (https://sketchfab.com/uzbek_supra) | CC-BY-4.0 |
| sedan_compact.glb | chevrolet onix — https://sketchfab.com/3d-models/chevrolet-onix-bfd798c2695847b28ab681d42abc7056 | uzb_rx7 (https://sketchfab.com/uzbek_supra) | CC-BY-4.0 |
| minivan_city.glb | Chevrolet Damas — https://sketchfab.com/3d-models/chevrolet-damas-70f8556e4b3840e7b975f0e000b54757 | own.guest (https://sketchfab.com/own.guest) | CC-BY-4.0 |
| sedan_premier19.glb | 2019 Chevrolet Malibu Premier — https://sketchfab.com/3d-models/2019-chevrolet-malibu-premier-507a7761496748bb933cf7863f49a991 | Ddiaz Design (https://sketchfab.com/ddiaz-design) | CC-BY-NC-SA-4.0 (tijoriy bo'lmagan foydalanish) |
| hatch_compact.glb | Chevrolet Spark — https://sketchfab.com/3d-models/chevrolet-spark-3833436502494906a2ea9c3975f4de94 | Q.SARDOR (https://sketchfab.com/qsardor57913) | Sketchfab Standard — ochiq saytda tarqatish uchun muallif ruxsati kerak |
| sedan_classic13.glb | Chevrolet Malibu 2013 — https://sketchfab.com/3d-models/chevrolet-malibu-2013-54f54a00c222499085c314b6ce22ca4a | Q.SARDOR (https://sketchfab.com/qsardor57913) | Sketchfab Standard — ochiq saytda tarqatish uchun muallif ruxsati kerak |

CC-BY modellar uchun muallif nomi o'yin ichida ham ko'rsatilishi kerak.

O'zgartirishlar (26-dekabr): har bir model asl fayldan qayta siqildi (kuzov bo'yog'i deyarli soddalashtirilmagan, g'ildirak, salon va mayda detallar soddalashtirilgan), old va orqadagi ishlab chiqaruvchi belgilari olib tashlangan, to'rtta g'ildirak aylanishi va burilishi uchun alohida tugunlarga ajratilgan (`kc_wheel_*`). Skript: `docs/tools/car-pipeline.mjs`.

## Oxirgi qo'ng'iroq: people and sounds (story mode)

All of these are CC0 1.0 (public domain); credit is optional, given here with thanks.

- People (night guard, classmate, class teacher, history teacher, mother, the player's own body and hand) and their animations: Microsoft Rocketbox avatar library (github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) 2020 Microsoft. Avatars Male_Adult_05 (`guard.glb`), Male_Adult_10 (`sardor.glb`), Business_Female_03 (`teacher.glb`), Female_Adult_11 (`mom.glb`), Female_Adult_06 (`tursunoy.glb`), Male_Adult_08 (`player.glb`) in `public/models/story/`, with idle, walk, talk, hand-over and phone animations; converted from FBX, textures resized, meshopt-compressed. Dilnoza (`dilnoza.glb`) is our own model on a MakeHuman/MPFB2 base (CC0), using the Rocketbox skeleton and animations. The guard's clothes were recoloured into a uniform, and its collar, tabs, belt and patches, his cap, torch and key, and the phone are modelled in code.
- Footsteps, door creak, door open/close: Kenney "Impact Sounds" and "RPG Audio" (kenney.nl), CC0.
- Electric hum of the corridor: NazdyNate, "Electromagnetic Sounds" micro pack, CC0.
- Building air vent: "Fans and Drones" pack by Ben (bb), CC0.
- Morning room tone: cMilan via Freesound (sound 426767), CC0.
- Uneasy ambience on later loops: garsipal (Red Eclipse ambience), CC0.
- School bell: built from "Bienenkorbglocke 1133 Hz" (Wikimedia Commons, CC0), struck repeatedly like an electric bell.
- Phone ring, vibration, alarm, intercom click, static, switch, door lock and phone sounds: Wyzowl "sfx-kit" and Soundza "SoundKit", CC0.
- Collected through the "free-sfx-library" (Robj1925), which lists each source and licence.
- Music box tune in room 203: notes cut from Soundza "SoundKit" glockenspiel chime (CC0), arranged for this game.


## Maktabdagi odamlar (public/models/npc)

O'quvchilar, o'qituvchilar, qorovul va farrosh: Microsoft Rocketbox avatarlari (MIT litsenziya, `public/models/npc/ROCKETBOX-LICENSE.txt`), https://github.com/microsoft/Microsoft-Rocketbox. Modellar: Male_Child_01, Female_Child_01, qizlarning yuzi va sochi Female_Adult_08 va Female_Adult_05 dan (o'quvchilar; o'g'il bolalar maktab formasiga bo'yalgan, `docs/tools/pupils-uniform.py`; qizlarning bitiruvchi libosi o'zimizniki, kod bilan yasalgan, `docs/tools/uniform/`, lentadagi yozuv Great Vibes shriftida, SIL OFL 1.1), Business_Female_02/04, Business_Male_02/04 (o'qituvchilar), Security_Male_01, Gardener_Male_01. Harakatlar ham Rocketbox to'plamidan (yurish, turish, partada va stulda o'tirish, gapirish, tinglash, qo'l silkitish, tushuntirish). FBX dan GLB ga o'tkazilgan, teksturalar 1024 px, meshopt bilan siqilgan.

## Voices

Spoken lines of the story in `public/audio/voice/` were made by the project owner with VoiceLab (voicelab.uz) text-to-speech, voices Xurshid, Abdulhay Otaxo'jayev, Safiya, Gulbahor and Nozima.

## Mashina tovushlari (public/audio/car)

Hammasi haqiqiy yozuv, CC0 1.0:

- `skid.mp3`: Freesound mualliflari yozuvi, FSD50K to'plamining CC0 qismidan (`tire_skid-2`), takrorlanadigan qilib kesilgan (`docs/tools/loop-audio.py`); "game-sound-effects" npm to'plami orqali.
- `crash1.mp3`, `crash2.mp3`: OpenGameArt mualliflari yozuvlari (`car_crash-1`, `car_crash-2`), o'sha to'plam orqali.
- `engine_*.mp3`: lovretta, "Renault 19 underhood acceleration" (https://freesound.org/people/lovretta/sounds/141240/). Bitta yozuvdan to'rt xil aylanish bo'lagi kesilgan (`docs/tools/engine-loops.py`).
- `bike_bell1.mp3`, `bike_bell2.mp3`: cabled_mess, "Old school bicycle bell" (https://freesound.org/people/cabled_mess/sounds/758067/), eski velosiped qo'ng'irog'ining ikki jiringlashi (`docs/tools/bike-bell.sh`).

## Shina tutuni (public/textures/fx/smoke.webp)

Tutun shakllari: Kenney, "Smoke Particle Assets" (https://opengameart.org/content/smoke-particle-assets), CC0 1.0. Bitta faylga yig'ilgan (`docs/tools/smoke-atlas.py`).

## Kasbi tumani xaritasi (public/world)

- `kasbi.bin`: yo'llar, binolar, kanal va dalalar chegarasi: © OpenStreetMap contributors (ODbL 1.0, https://www.openstreetmap.org/copyright) va Microsoft ML Buildings, Overture Maps Foundation nashri orqali. `kasbi.bin` shu ma'lumotdan yasalgan baza va u ham ODbL 1.0 bilan tarqatiladi. Devor, darvoza, daraxt, ustun va belgilar o'zimizning `docs/tools/kasbi-map.py` bilan, yetishmagan ko'cha va joylar `kasbi-hand.py` bilan qo'lda qo'shilgan.
- `kasbi.ktx2`: yer, devor va tom suratlari Poly Haven (CC0, https://polyhaven.com). Deraza, eshik, darvoza, peshtaxta va yo'l belgilari o'zimizda chizilgan (`docs/tools/kasbi-textures.py`).
- `trees.glb`, `trees-far.ktx2`: ez-tree (Daniel Greenheck, MIT, https://github.com/dgreenheck/ez-tree) bilan o'stirilgan, `docs/tools/kasbi-trees`.

## Muzey globusi (public/models/story/props/old_globe.glb)

Qit'alar chizig'i: Natural Earth 1:50m (ommaviy mulk, https://www.naturalearthdata.com), world-atlas (Michael Bostock, ISC) to'plami orqali. Ranglar, tog'lar va daryolar o'zimizda chizilgan (`docs/tools/props/textures.py`).

Story, school yard: `crickets.mp3` ("Crickets Ambient Noise - Loopable") and `mew.mp3` ("Cat Purr/Meow") from OpenGameArt, both CC0. The cat model is our own (`docs/tools/cat/sculpt.py`).

Story, sports hall: `ball.mp3` cut from "ball basketball drop" by shakaharu (https://freesound.org/s/88498/) and `whistle.mp3` from "Referee whistle blow, gymnasium" by SpliceSound (https://freesound.org/s/218318/), both CC0 1.0.

Story, photographs: `shutter.mp3` from "Modern Nikon Zf Mirrorles Camera Shutter" by AandGphoto (https://freesound.org/s/831761/) and `drawer.mp3` cut from "Wooden Drawer Opening Closing" by minorain (https://freesound.org/s/714367/), both CC0 1.0.

Open site, graduate girls: `public/models/npc/bitiruvchi_2027.glb` is our own model, made by Botirali in Astra (Mixamo skeleton, its own Idle, Walk, Talk, Sit and Wave clips).

Story, the board of 203: `pen.mp3` cut from "marker-lines" (drawing an S with a permanent marker) by tubbsmedia (https://freesound.org/s/377124/), CC0 1.0, via Wikimedia Commons.
