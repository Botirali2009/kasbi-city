# 3D modellar rejasi

Yangilangan: 2026-12-29. Asos: `docs/HANDOFF.md` va hozirgi kod. Jami 45 ta fayl.

## 1. Ustuvorlik

| Daraja | Nima | Soni |
|---|---|---|
| 1 | Hikoyaning tayyor sahnalarida ko'rinadigan buyumlar. Hozir ko'pi kodda qutilardan yig'ilgan | 19 |
| 2 | Hikoya odamlarining kiyimi va 2-bob marosimi | 13 |
| 3 | Ochiq sayt: velosiped, mahalla, do'kon, bekat, choyxona, mashina belgilari | 13 |

**Birinchi navbatda yasash uchun beshta:** qo'ng'iroq (1), daftar (2), lenta (3), sumka (4), telefon (5). Ular kichik, yakun sahnalarida yaqindan ko'rinadi. Shu beshtasida ish tartibini sinab, keyin qolganiga o'tamiz.

## 2. Qanday ishlaymiz

1. Modelning promptini to'liq nusxalab Astra'ga berasiz. Har prompt o'zi yetarli, boshqa joydan qo'shish shart emas. Promptlar inglizcha, chunki Blender buyruqlari va atamalari inglizcha.
2. Chiqqan GLB faylni shu chatga yuklaysiz yoki `public/models/` ichidagi ko'rsatilgan papkaga qo'yasiz.
3. Qolgani menda: o'lcham va uchburchaklarni tekshirish, siqish (meshopt, WebP), kodga ulash, telefonda ishlashini ko'rish.

**Kiyimlar (21, 23, 24, 25, 26) uchun avval mendan tayanch fayl kerak bo'ladi.** O'yindagi avatarlar meshopt bilan siqilgan, Blender ularni to'g'ridan-to'g'ri ochmasligi mumkin. Shu modellarga yetganda aytsangiz, `*_ref.glb` fayllarini tayyorlab beraman.

### Umumiy qoidalar (promptlarda bor)

- Birlik metr. GLB'da Y yuqoriga, old tomoni +Z. Blender'da bu Z yuqoriga, old tomoni -Y.
- Nol nuqta pastda markazda. Qo'lda ushlanadigan va devorga osiladigan buyumlarda boshqacha, har birida yozilgan.
- O'yin yozadigan joylar (daftar beti, ekran, peshlavha) bo'sh qoladi va alohida nomlanadi. Yozuvni kod chizadi, shunda imlo xatosi chiqmaydi va matnni almashtirish oson.
- Harakatlanadigan qism alohida obyekt: qo'ng'iroq tili, shkaf eshigi, g'ildirak.
- Draco ishlatilmaydi: hozirgi yuklagichlar faqat meshopt'ni ochadi.

## 3. Umumiy ro'yxat

O'lcham: kenglik x balandlik x chuqurlik, metr. Papka `public/models/` ichida.

| № | Model | Daraja | O'lcham | Uchburchak | Tekstura | Fayl |
|---|---|---|---|---|---|---|
| 1 | Eski qo'l qo'ng'irog'i, 1961 | 1 | 0,14 x 0,26 x 0,14 | 3 000 | 1024 | `story/props/bell_1961.glb` |
| 2 | Dilnozaning daftari (ochiq) | 1 | 0,34 x 0,02 x 0,21 | 1 200 | 1024 | `story/props/dilnoza_notebook.glb` |
| 3 | Qizil "Bitiruvchi" lentasi (yotgan) | 1 | 0,62 x 0,04 x 0,30 | 1 500 | 1024 | `story/props/sash_desk.glb` |
| 4 | O'yinchining sumkasi | 1 | 0,32 x 0,44 x 0,20 | 3 000 | 1024 | `story/props/backpack.glb` |
| 5 | Dilnozaning telefoni | 1 | 0,0756 x 0,1516 x 0,0105 | 1 500 | 512 | `story/props/phone_dilnoza.glb` |
| 6 | Dilnozaning ko'k ro'moli (ilgichda) | 1 | 0,24 x 0,62 x 0,09 | 2 000 | 1024 | `story/props/scarf_hanging.glb` |
| 7 | Koridor shkaflari, bittasi ochiladigan | 1 | 2,42 x 1,89 x 0,45 | 4 000 | 1024 | `story/props/locker_block.glb` |
| 8 | Sinf jurnali (11-B) | 1 | 0,21 x 0,03 x 0,28 | 1 500 | 1024 | `story/props/class_journal.glb` |
| 9 | 202-xona kaliti | 1 | 0,05 x 0,10 x 0,012 | 1 200 | 512 | `story/props/key_202.glb` |
| 10 | Devordagi interkom | 1 | 0,16 x 0,24 x 0,06 | 900 | 512 | `story/props/intercom_wall.glb` |
| 11 | Qo'ng'iroq tokchasi (muzey nishasi) | 1 | 1,10 x 1,36 x 0,46 | 1 800 | 1024 | `story/props/bell_niche.glb` |
| 12 | Muzey vitrinasi | 1 | 1,52 x 1,95 x 0,66 | 2 500 | 1024 | `story/museum/museum_showcase.glb` |
| 13 | Vitrina ichidagi eksponatlar | 1 | 1,30 x 0,35 x 0,45 | 4 500 | 1024 | `story/museum/museum_exhibits.glb` |
| 14 | Eski parta (1960-yillar) | 1 | 1,20 x 0,82 x 0,90 | 2 500 | 1024 | `story/props/old_parta.glb` |
| 15 | Eski globus | 1 | 0,48 x 1,38 x 0,48 | 1 800 | 1024 | `story/props/old_globe.glb` |
| 16 | Ko'rgazma qutilari | 1 | 1,40 x 0,60 x 0,60 | 1 500 | 1024 | `story/props/exhibit_boxes.glb` |
| 17 | O'yinchining karavoti | 1 | 1,02 x 0,86 x 2,08 | 3 000 | 1024 | `story/props/bedroom_bed.glb` |
| 18 | Yotoqxona mebeli | 1 | 4,00 x 2,00 x 0,60 | 5 000 | 1024 | `story/home/bedroom_furniture.glb` |
| 19 | Paxta gulli choynak va piyolalar | 1 | 0,42 x 0,16 x 0,30 | 2 500 | 1024 | `shared/tea_set.glb` |
| 20 | Qorovul furajkasi | 2 | 0,26 x 0,13 x 0,29 | 1 200 | 512 | `story/clothes/guard_cap.glb` |
| 21 | Qorovul formasi | 2 | 0,60 x 1,45 x 0,35 | 4 500 | 1024 | `story/clothes/guard_uniform.glb` |
| 22 | Do'ppi | 2 | 0,17 x 0,09 x 0,20 | 800 | 1024 | `shared/doppi.glb` |
| 23 | Tursunoy opa, ro'moli bilan (yangi odam) | 2 | bo'yi 1,58 | 30 000 | 2048 | `story/tursunoy.glb` |
| 24 | Dilnoza: qizlar maktab formasi va ko'k ro'mol | 2 | 0,60 x 1,50 x 0,35 | 6 000 | 1024 | `story/clothes/uniform_girl.glb` |
| 25 | O'g'il bolalar maktab formasi | 2 | 0,60 x 1,50 x 0,35 | 4 500 | 1024 | `story/clothes/uniform_boy.glb` |
| 26 | Kiyilgan "Bitiruvchi" lentasi | 2 | 0,50 x 0,75 x 0,35 | 900 | 1024 | `story/clothes/sash_worn.glb` |
| 27 | Marosim qo'ng'irog'i (asl emas) | 2 | 0,13 x 0,24 x 0,13 | 2 500 | 1024 | `story/ceremony/bell_ceremony.glb` |
| 28 | Qo'ng'iroq stolchasi | 2 | 0,55 x 0,86 x 0,55 | 1 500 | 1024 | `story/ceremony/bell_stand.glb` |
| 29 | Sharlardan yasalgan ark | 2 | 4,20 x 2,90 x 0,60 | 6 000 | 512 | `story/ceremony/balloon_arch.glb` |
| 30 | Gulldasta | 2 | 0,32 x 0,46 x 0,32 | 2 000 | 1024 | `story/ceremony/flower_bouquet.glb` |
| 31 | Mikrofon stoykasi | 2 | 0,40 x 1,50 x 0,40 | 900 | 512 | `story/ceremony/mic_stand.glb` |
| 32 | Dilnozaning yo'l sumkasi | 2 | 0,58 x 0,36 x 0,30 | 2 200 | 1024 | `story/props/travel_bag.glb` |
| 33 | Velosiped | 3 | 0,56 x 1,06 x 1,75 | 8 000 | 1024 | `street/bicycle.glb` |
| 34 | Avtobus bekati | 3 | 4,95 x 2,75 x 2,15 | 3 500 | 1024 | `street/bus_stop.glb` |
| 35 | Mahalla uyi A: bir qavatli hovli | 3 | 10,50 x 5,20 x 10,50 | 8 000 | 2048 | `street/mahalla_house_a.glb` |
| 36 | Mahalla uyi B: ikki qavatli | 3 | 10,50 x 7,40 x 10,50 | 8 000 | 2048 | `street/mahalla_house_b.glb` |
| 37 | Uch qavatli panel uy | 3 | 20,00 x 10,80 x 11,00 | 7 000 | 2048 | `street/panel_block.glb` |
| 38 | Mahalla do'koni | 3 | 11,80 x 5,40 x 10,80 | 6 000 | 2048 | `street/shop.glb` |
| 39 | Tandir | 3 | 1,30 x 1,10 x 1,30 | 1 800 | 1024 | `street/tandir.glb` |
| 40 | Meva-sabzavot rastasi | 3 | 2,20 x 2,20 x 1,40 | 4 000 | 1024 | `street/fruit_stall.glb` |
| 41 | Choyxona | 3 | 9,00 x 4,60 x 6,50 | 9 000 | 2048 | `street/tea_house.glb` |
| 42 | Tapchan (ko'rpacha va xontaxta bilan) | 3 | 2,20 x 0,95 x 1,90 | 3 500 | 1024 | `street/tapchan.glb` |
| 43 | Bog' favvorasi | 3 | 5,80 x 2,30 x 5,80 | 3 000 | 1024 | `street/park_fountain.glb` |
| 44 | Tut daraxti | 3 | 5,00 x 6,50 x 5,00 | 5 000 | 1024 | `street/tree_mulberry.glb` |
| 45 | Mashina belgilari | 3 | 1,00 x 0,10 x 0,01 | 3 000 | 512 | `cars/car_badges.glb` |

## 4. 1-daraja: hikoyaning tayyor sahnalari

Kod yo'llarida papka yozilmagan bo'lsa, fayl `src/story/navbatchi/` ichida.

### 1. Eski qo'l qo'ng'irog'i, 1961

- **Fayl:** `public/models/story/props/bell_1961.glb`
- **Holat:** tayyor, siqilgan holda repoda (2026-12-29). Sahnaga marosim va final yozilganda ulanadi.
- **Qayerda:** 110-muzeydagi tokcha (kecha turgan joyi), keyin marosim va final. Hikoyaning eng muhim buyumi.
- **Kod:** `guardRoom.ts` (muzey bloki, `shelf`), `NavbatchiGame.ts` (`hLookShelf`; final sahnasi hali yozilmagan). Hozir modeli yo'q, tokcha bo'sh.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,14 x 0,26 x 0,14 m
- **Chegara:** 3 000 uchburchak, tekstura 1024 px
- **Eslatma:** Tokchadagi chang izi hozir taxminan 28 x 19 sm ellips. Qo'ng'iroq qo'yilganda kodda uni 14 sm doiraga to'g'rilayman.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An old school hand bell from 1961, Uzbekistan. Cast brass bell with a turned dark walnut handle.
Shape: flared bell mouth 0.14 m wide, thick rolled lip, two thin raised rings around the waist, a small brass collar where the handle meets the crown, handle about 0.13 m long with a rounded knob and a slightly narrower grip.
Engraving on the front, shallow and worn: "1961". Nothing else written on it.
Surface: aged brass, darker brown patina in the grooves and near the crown, brighter polished spots on the lip and where fingers touch it, a few small dents and scratches. Wood is worn, varnish rubbed off in the middle of the grip.
Inside must be modelled too (the player sees it from below): hollow, wall 3 mm thick, with an iron clapper on a short leather strap.
Separate objects: "bell_body" (bell and handle) and "clapper", a child of bell_body, its origin at the point where the strap hangs, so the game can swing it.
It stands mouth down.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.14, Y (depth) 0.14, Z (height) 0.26. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bell_1961.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 2. Dilnozaning daftari (ochiq)

- **Fayl:** `public/models/story/props/dilnoza_notebook.glb`
- **Holat:** tayyor va 202-xona yakuniga ulangan (2026-12-29).
- **Qayerda:** 202-xona, deraza yonidagi parta. 1-bobning to'liq yakuni.
- **Kod:** `NavbatchiGame.ts` → `buildFinalRoom()` (`finalNotebook`). Hozir yupqa quti va bitta tekislik.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,34 x 0,02 x 0,21 m
- **Chegara:** 1 200 uchburchak, tekstura 1024 px
- **Eslatma:** Hozirgi quti 44 x 31 sm, haqiqiy daftardan ancha katta. Model haqiqiy o'lchamda, yaqinlashtirishni kodda sozlayman.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A school girl's exercise notebook lying open in the middle, seen from close up.
Soft blue cardboard cover with slightly bent corners, two staples in the fold, about 24 sheets: the paper block is visibly layered at the edges and curves gently up towards the fold. The right side is a little thicker than the left. One page corner is folded.
A flat pressed small flower lies near the lower left corner as part of the model.
The two visible pages are separate curved meshes named "page_left" and "page_right", each with its own material of the same name and UVs filling 0..1 upright. Leave them plain cream paper with faint blue ruled lines and NO writing: the game draws the handwriting there.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.34, Y (depth) 0.21, Z (height) 0.02. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,200 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: dilnoza_notebook.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 3. Qizil "Bitiruvchi" lentasi (yotgan)

- **Fayl:** `public/models/story/props/sash_desk.glb`
- **Holat:** tayyor (Astra), 291 KB ga siqilgan, 202-xonadagi partaga qo'yilgan (2026-12-31).
- **Qayerda:** 202-xona, sumka yonidagi parta ustida.
- **Kod:** `NavbatchiGame.ts` → `buildFinalRoom()` (`ribbon`). Hozir yassi tekislik.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,62 x 0,04 x 0,30 m
- **Chegara:** 1 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A red satin graduate sash lying loosely on a desk, as if just pulled out of a backpack.
The ribbon is 0.10 m wide with a thin gold stripe along each edge. It is folded over itself in two or three soft loops, with natural waves and gentle creases, never intersecting itself. Use a curve or cloth-like modelling, double sided, about 1 mm thick.
The word "BITIRUVCHI" is printed once in gold serif capitals on the top, flattest part, fully readable from above and not mirrored. Spell it exactly: B-I-T-I-R-U-V-C-H-I.
Deep red #B3141C, gold #E9C35A, soft satin sheen (roughness about 0.4) with a fine weave in the normal map.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.62, Y (depth) 0.30, Z (height) 0.04. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: sash_desk.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 4. O'yinchining sumkasi

- **Fayl:** `public/models/story/props/backpack.glb`
- **Holat:** tayyor (Astra), 202-xonaga ulangan (2026-12-31).
- **Qayerda:** 202-xona, eshik yonidagi parta. 1-bobning maqsadi shu sumka.
- **Kod:** `NavbatchiGame.ts` → `buildFinalRoom()` (`bag`). Hozir ikkita ko'k quti.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,32 x 0,44 x 0,20 m
- **Chegara:** 3 000 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A teenager's navy blue school backpack standing upright on a desk, half full, a little slumped.
Main compartment with its zip open at the top so the dark inside and the edge of one book are visible, a smaller front pocket with a closed zip, two padded shoulder straps hanging at the back, a top carry loop, side mesh pocket, plastic buckles.
Fabric looks soft: rounded volumes, wrinkles near the seams, stitched piping. No boxy shapes.
Main colour #1F3554, front pocket #2A4A74, dark grey straps, metal zip pullers. Light wear on the bottom corners.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.32, Y (depth) 0.20, Z (height) 0.44. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: backpack.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 5. Dilnozaning telefoni

- **Fayl:** `public/models/story/props/phone_dilnoza.glb`
- **Holat:** tayyor, kod bilan yasalgan, koridor va qorovul sahnasiga ulangan (2026-12-31). Skriptlar: `docs/tools/props/` (`textures.py`, `build.mjs`), siqish `prop-pipeline.mjs`.
- **Qayerda:** 1-bob: koridor polida jiringlab yotadi. 2-bob: qorovul "topilgan narsalar" qutisidan beradi.
- **Kod:** `people.ts` → `makeHerPhone()`; `corridorModule.ts` → `buildClues()` (`phone`, `phoneScreen`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,0756 x 0,1516 x 0,0105 m
- **Chegara:** 1 500 uchburchak, tekstura 512 px
- **Eslatma:** Hozir poldagi telefon qora, qo'ldagisi ko'k g'ilofli. Bitta model ikkalasini bir xil qiladi. O'yinchining o'z telefoni (`makePhone`) yetarli darajada yaxshi, almashtirilmaydi.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A generic modern smartphone in a soft matte blue silicone case, belonging to a school girl.
Phone body 0.0716 x 0.1476 x 0.0078 m inside the case. The case is #5D8FD6, slightly dirty at the corners, with a raised lip around the screen and cut-outs for the buttons, port and camera. Generic camera bump with three lenses, no maker's logo.
On the back, a small cream sticker with hand-written dark blue letters "D.K.", one corner slightly peeling. A thin woven wrist strap is attached to the lower corner and lies close to the case.
The display is a separate flat mesh named "screen" with its own material "screen", UVs filling 0..1 upright, plain black: the game draws the picture there.
Model it upright: screen facing the front, top of the phone up.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.0756, Y (depth) 0.0105, Z (height) 0.1516. In Blender Z is up and the front faces -Y.
- Origin: geometric centre of the phone (it is held in a hand).
- At most 1,500 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: phone_dilnoza.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 6. Dilnozaning ko'k ro'moli (ilgichda)

- **Fayl:** `public/models/story/props/scarf_hanging.glb`
- **Holat:** ro'mol 7-model ichida yasalgan (`scarf` obyekti), alohida fayl shart emas (2026-12-31).
- **Qayerda:** 2-qavat, "D.K." shkafining ichi. Telefon paroli (26.05) shu ro'molda.
- **Kod:** `corridorModule.ts` → `buildClues()` (`scarf`, `scarf2`); `NavbatchiGame.ts` → `hLocker()`.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,24 x 0,62 x 0,09 m
- **Chegara:** 2 000 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A light blue woman's headscarf hanging from a small metal hook inside a school locker.
The cloth is gathered at the hook and falls in deep natural vertical folds, one corner hanging lower than the other, thin and soft, modelled with real thickness at the hem. Fine woven cotton, colour #3B7FD1, a narrow white embroidered line along the hem.
A small white fabric label is sewn at the lower hem and faces the front. It is a separate flat mesh named "label", 0.05 x 0.025 m, own material "label", UVs 0..1 upright. Leave it plain off-white: the game writes the date there.
Include the hook at the top.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.24, Y (depth) 0.09, Z (height) 0.62. In Blender Z is up and the front faces -Y.
- Origin: the hook, at the top back (the scarf hangs down from it, so the mesh goes below Z = 0).
- At most 2,000 triangles in total and 2 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: scarf_hanging.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 7. Koridor shkaflari, bittasi ochiladigan

- **Fayl:** `public/models/story/props/locker_block.glb`
- **Holat:** tayyor, kod bilan yasalgan, koridorga ulangan; eshik `door_dk`, kodda `clues.locker.open(burchak)` (2026-12-31). Skriptlar: `docs/tools/props/` (`textures.py`, `build.mjs`), siqish `prop-pipeline.mjs`.
- **Qayerda:** 2-qavat koridori, 202 va 203 eshiklari orasi. Koridor uch nusxada chiziladi.
- **Kod:** `props.ts` → `buildLockers()`; `corridorModule.ts` → `buildModule()`, `buildClues()` (`locker`); `anomalies.ts` (eshik burchagi).
- **O'lcham (kenglik x balandlik x chuqurlik):** 2,42 x 1,89 x 0,45 m
- **Chegara:** 4 000 uchburchak, tekstura 1024 px
- **Eslatma:** Hozir ochiq shkaf ichi qora tekislik, chuqurligi yo'q. Kodda eshik `children[2]` raqami bilan topiladi, buni `door_dk` nomiga o'tkazaman.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A block of old metal school lockers: 6 columns, 2 rows, 12 doors. Each door is 0.40 m wide and 0.90 m tall. A 0.08 m dark plinth at the bottom, thin top plate.
Painted steel, colour #2F5D8A, with chipped paint at the edges, light scratches, slightly different wear on each door. Each door has 4 pressed vent slits near the top, a small handle with a lock and a blank card holder.
11 doors are closed and part of one mesh "lockers". Exactly one compartment is real and open inside: UPPER row, THIRD column from the left when you look at the front. It is hollow, 0.38 m deep, dark painted steel inside, with one shelf near the top and a hook under it.
Its door is a separate object "door_dk", closed by default, with its origin on the hinge line at the right edge of that door (seen from the front), so that turning it around the vertical axis opens it outwards. The inner side of that door is modelled too.
On door_dk add a flat mesh "tag", 0.11 x 0.045 m, own material "tag", UVs 0..1 upright, plain cream.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 2.42, Y (depth) 0.45, Z (height) 1.89. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 4,000 triangles in total and 2 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: locker_block.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 8. Sinf jurnali (11-B)

- **Fayl:** `public/models/story/props/class_journal.glb`
- **Holat:** tayyor, kod bilan yasalgan, 202-xonaga ulangan: `front` obyekti burilib ochiladi, kodda `turnJournal()` (2026-12-31). Ochiq saytdagi `heldItems.ts` jurnali hali eski. Skriptlar: `docs/tools/props/`.
- **Qayerda:** 202-xona, o'qituvchi stoli; qo'lda ochib o'qiladi. Ochiq saytda ham qo'lda ushlanadigan jurnalga ishlatsa bo'ladi.
- **Kod:** `NavbatchiGame.ts` → `buildFinalRoom()` (`journalDesk`), `hUpdateJournal()`; `src/world/heldItems.ts` (6-qism).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,21 x 0,03 x 0,28 m
- **Chegara:** 1 500 uchburchak, tekstura 1024 px
- **Eslatma:** Hozir yopiq jurnal 26 x 34 sm, ochilgani esa 19 x 25 sm betli, ya'ni o'lchamlar mos emas. Model bitta o'lchamda.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A thick hardcover school class register (journal), dark green book cloth #1F4A3A with a worn gold frame line, bumped corners and a slightly faded spine.
Paper block of about 100 sheets with visible page layers, a few sheets not perfectly aligned, a thin red ribbon bookmark coming out at the bottom.
It must open, so use this hierarchy, everything closed by default: "spine" (root), "cover_front" and "cover_back" as children with their origins on the spine hinge line, "page_left" attached to cover_front and "page_right" attached to cover_back, each page about 0.20 x 0.27 m.
When both covers are turned 90 degrees around the spine line, the book lies open flat and page_left and page_right are the visible spread.
page_left, page_right and a panel "cover_label" (0.13 x 0.075 m, middle of the front cover) each have their own material with the same name and UVs 0..1 upright, plain cream: the game draws the text.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.21, Y (depth) 0.28, Z (height) 0.03. In Blender Z is up and the front faces -Y.
- Origin: middle of the spine edge at the bottom of the closed book, lying flat.
- At most 1,500 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: class_journal.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 9. 202-xona kaliti

- **Fayl:** `public/models/story/props/key_202.glb`
- **Holat:** tayyor, kod bilan yasalgan, Ergash akaning qo'liga ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** Qorovulxona: Ergash aka kalitni qo'lingizga beradi.
- **Kod:** `people.ts` → `createGuard()` (`keyGroup`); `NavbatchiGame.ts` → `updateKeyHandover()`.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,05 x 0,10 x 0,012 m
- **Chegara:** 1 200 uchburchak, tekstura 512 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A school classroom key on a ring, hanging down as if held by the ring.
One steel split ring 0.03 m wide, two old brass keys of different shape with real cut teeth and a round bow with a hole, and one worn blue plastic tag with the number "202" in white on both sides, readable, not mirrored.
Small scratches, brighter brass on the edges, dirt in the grooves.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.05, Y (depth) 0.012, Z (height) 0.10. In Blender Z is up and the front faces -Y.
- Origin: centre of the ring (the rest hangs below it).
- At most 1,200 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: key_202.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 10. Devordagi interkom

- **Fayl:** `public/models/story/props/intercom_wall.glb`
- **Holat:** tayyor, kod bilan yasalgan, 202-xona eshigi yonidagi devorda (2026-12-31). Chirog'i interkomdan gapirilganda yonadi: `setIntercom()`. Skriptlar: `docs/tools/props/`.
- **Qayerda:** 2-qavat koridori. Ergash aka va Gulnora opa interkomdan gapiradi, lekin devorda hozir hech qanday qurilma yo'q.
- **Kod:** `corridorModule.ts` → `buildModule()`ga yangi buyum; ovoz `audio.ts` va `voice.ts`da bor.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,16 x 0,24 x 0,06 m
- **Chegara:** 900 uchburchak, tekstura 512 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An old school wall intercom from the 1980s: a cream plastic box with rounded edges, slightly yellowed, a round speaker grille with punched holes in the upper half, one square call button and a small round indicator lamp below, two visible screws, a thin grey cable leaving at the top in a plastic clip.
No brand name, no text.
The lamp is a separate mesh "led" with its own small red emissive material "led".

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.16, Y (depth) 0.06, Z (height) 0.24. In Blender Z is up and the front faces -Y.
- Origin: centre of the back face (it hangs on a wall, back flat).
- At most 900 triangles in total and 1 material plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: intercom_wall.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 11. Qo'ng'iroq tokchasi (muzey nishasi)

- **Fayl:** `public/models/story/props/bell_niche.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeyga ulangan (2026-12-31). Lavha yozuvi `makePlaque()`, baxmalda qo'ng'iroqning izi. Skriptlar: `docs/tools/props/`.
- **Qayerda:** 110-muzey, shimoliy devor, balandligi 0,96 m dan boshlanadi. O'yinchi bo'sh tokchaga yaqindan qaraydi.
- **Kod:** `guardRoom.ts` → muzey bloki (`shelfBoard`, `nicheBack`, `plaque`, `dust`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,10 x 1,36 x 0,46 m
- **Chegara:** 1 800 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A museum wall niche for one precious object: an open dark oak cabinet without a door, hanging on a wall.
Two side panels, a top with a simple carved cornice in a quiet Uzbek geometric pattern, a back panel covered in dark red velvet #7A1C22, and one thick shelf whose top surface is exactly 0.22 m above the bottom of the model. Below the shelf, a shallow closed panel.
The velvet is a little faded, with a slightly darker bell-shaped area in the middle where the light did not reach it. The shelf top is empty and clean: the game adds the dust.
On the front edge of the shelf a small brass plate, separate mesh "plaque", 0.34 x 0.085 m, own material "plaque", UVs 0..1 upright, plain brass: the game writes the text. A small brass picture light on top.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.10, Y (depth) 0.46, Z (height) 1.36. In Blender Z is up and the front faces -Y.
- Origin: centre of the back face, at the very bottom.
- At most 1,800 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bell_niche.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 12. Muzey vitrinasi

- **Fayl:** `public/models/story/museum/museum_showcase.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeyga ulangan (2026-12-31). Skriptlar: `docs/tools/props/` (`textures.py`, `build.mjs`), siqish `prop-pipeline.mjs`.
- **Qayerda:** 110-muzey, g'arbiy devor, ikki dona.
- **Kod:** `guardRoom.ts` → muzey bloki (`base`, `glassBox`, `cap`). Hozir uchta quti.
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,52 x 1,95 x 0,66 m
- **Chegara:** 2 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A freestanding glass display case for a small village school museum, made in the 1970s and kept tidy.
Lower part 0.90 m tall: dark varnished wood cabinet with two panel doors and small brass knobs. Upper part: glass box in thin wooden corner posts, with a wooden top. Inside at 0.92 m a display floor covered in dark green felt, one glass shelf at 1.40 m on small brass pins, and a back wall of the same felt.
The WIDE side (1.52 m) is the front. So in Blender it is 1.52 m along X and 0.66 m along Y.
Glass is one separate mesh "glass" with its own transparent material "glass" (alpha about 0.15, roughness 0.05), single layer panes, no refraction. The case is empty: objects are added by the game.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.52, Y (depth) 0.66, Z (height) 1.95. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 2,500 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: museum_showcase.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 13. Vitrina ichidagi eksponatlar

- **Fayl:** `public/models/story/museum/museum_exhibits.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeydagi ikki vitrinaga joylangan, kartochkalari `makeExhibitCard()` (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** 110-muzey vitrinalari ichida.
- **Kod:** `guardRoom.ts` → muzey bloki (`medals`, `bookMats`). Hozir medallar rasm, kitoblar quti.
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,30 x 0,35 x 0,45 m
- **Chegara:** 4 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A set of small exhibits for a school museum that has collected things since 1961. Make each one a separate object, standing on Z = 0 and laid out in a row along X with a little space between them, so the game can place them one by one. Each object's own origin is at its bottom centre.
1. "medals": five generic round medals with coloured ribbons on a sloped dark velvet cushion, simple star and laurel reliefs only, no real state awards and no text.
2. "books": three old hardcover books, one lying open with yellowed blank pages, two stacked.
3. "abacus": a wooden school abacus with metal wires and brown and black beads.
4. "inkwell": a glass inkwell with dried ink and a wooden dip pen on a small stand.
5. "school_badge": an enamel badge with an open book shape on a small wooden block.
6. "photo_frame": a black wooden table frame 0.24 x 0.18 m with a separate flat mesh "photo", own material "photo", UVs 0..1 upright, plain grey: the game puts the picture there.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.30, Y (depth) 0.45, Z (height) 0.35. In Blender Z is up and the front faces -Y.
- Origin: middle of the row, Z = 0 (plus an own origin for each object).
- At most 4,500 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: museum_exhibits.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 14. Eski parta (1960-yillar)

- **Fayl:** `public/models/story/props/old_parta.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeyga ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** 110-muzey o'rtasi. Tursunoy opa "eski parta" deb aytadi.
- **Kod:** `guardRoom.ts` → muzey bloki (`d` guruhi).
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,20 x 0,82 x 0,90 m
- **Chegara:** 2 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An old Soviet-era two-seat wooden school desk where the bench and the desk are one piece.
Slanted desk top with two hinged front flaps, a pen groove and two inkwell holes, one with a dark glass inkwell; a shelf for bags under the top; a joined bench with a low backrest; everything on two wooden runners on the floor.
Paint: top dark green, sides and bench brown, many layers, worn to bare wood on the edges and the seat. A few small scratched marks on the top such as hearts and lines, no readable words.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.20, Y (depth) 0.90, Z (height) 0.82. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 2,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: old_parta.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 15. Eski globus

- **Fayl:** `public/models/story/props/old_globe.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeyga ulangan (2026-12-31). Qit'alar haqiqiy: Natural Earth (ommaviy mulk). `ball` o'z Y o'qi atrofida aylanadi. Skriptlar: `docs/tools/props/`.
- **Qayerda:** 110-muzey burchagi.
- **Kod:** `guardRoom.ts` → muzey bloki (`old_globe.glb`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,48 x 1,38 x 0,48 m
- **Chegara:** 1 800 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An old floor-standing school globe. Turned wooden pedestal with three short curved feet, a brass half-ring that holds the axis, and a 0.40 m globe tilted 23 degrees.
The globe texture shows recognisable continents in the right places, in faded physical-map colours (pale blue sea, green and ochre land), a fine grid of latitude and longitude, yellowed varnish and a few small scratches. No country names, no borders, no text.
The globe ball is a separate object "ball" with its origin at its centre, aligned so the game can spin it around its tilted axis.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.48, Y (depth) 0.48, Z (height) 1.38. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,800 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: old_globe.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 16. Ko'rgazma qutilari

- **Fayl:** `public/models/story/props/exhibit_boxes.glb`
- **Holat:** tayyor, kod bilan yasalgan, 110-muzeyga va koridordagi shkaf tepasiga ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** 110-muzey: Tursunoy opa marosimga tayyorlayotgan qutilar.
- **Kod:** `guardRoom.ts` → muzey bloki (`card`, `open`). Koridordagi shkaf tepasidagi quti (`lockerTop`) uchun ham.
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,40 x 0,60 x 0,60 m
- **Chegara:** 1 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Used cardboard boxes for packing museum things. Two separate objects side by side, each with its own origin at its bottom centre:
1. "box_closed", 0.55 x 0.42 x 0.40 m (X, Y, height): closed with brown tape, slightly crushed corners.
2. "box_open", 0.56 x 0.42 x 0.36 m: four flaps folded outwards at different angles, crumpled newspaper-like grey paper inside without readable text, the wooden corner of a photo frame and a rolled cloth sticking out.
Real corrugated edges visible on the flaps, faint stains, no logos and no text.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.40, Y (depth) 0.60, Z (height) 0.60. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: exhibit_boxes.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 17. O'yinchining karavoti

- **Fayl:** `public/models/story/props/bedroom_bed.glb`
- **Holat:** tayyor, kod bilan yasalgan, yotoqxonaga ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** Uy, yotoqxona. 2-bob har safar shu yerda uyg'onishdan boshlanadi.
- **Kod:** `homeRoom.ts` (`bedroom_bed.glb`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,02 x 0,86 x 2,08 m
- **Chegara:** 3 000 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A teenager's single bed in an Uzbek village home, just woken up in, morning.
Simple dark wooden frame with a taller headboard, mattress with a white sheet, one pillow with a head-shaped dent, and a thick quilted cotton blanket (ko'rpa) thrown back diagonally so half of the sheet is visible. The blanket top is blue satin with a quiet Uzbek floral pattern, its underside plain cotton, with stitched quilting that makes real soft bumps and folds.
Mattress top at 0.50 m. The headboard is at the back (+Y in Blender), the foot of the bed at the front.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.02, Y (depth) 2.08, Z (height) 0.86. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bedroom_bed.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 18. Yotoqxona mebeli

- **Fayl:** `public/models/story/home/bedroom_furniture.glb`
- **Qayerda:** Uy, yotoqxona: tumbochka va chiroq, stol, ko'ylak va lenta osilgan stul, shkaf.
- **Kod:** `NavbatchiGame.ts` → `buildHome()`. Hozir hammasi qutilar.
- **O'lcham (kenglik x balandlik x chuqurlik):** 4,00 x 2,00 x 0,60 m
- **Chegara:** 5 000 uchburchak, tekstura 1024 px
- **Eslatma:** Yotoqxonadagi lenta kodda oltin rang (`0xc9a227`), 202-xonadagisi qizil. Hikoyada bitta lenta, shuning uchun ikkalasi qizil bo'ladi.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Furniture for a teenager's bedroom in an Uzbek village home, warm light wood, used but tidy. Separate objects in a row along X, not touching, each with its own origin at its bottom centre:
1. "nightstand", 0.42 x 0.38 x 0.50 m (X, Y, height), one drawer, with a small table lamp on it as a separate child object "lamp" (metal base, cream fabric shade, 0.34 m tall). Leave the front half of the top empty: the phone lies there.
2. "desk", 1.10 x 0.55 x 0.76 m, with three drawers on one side, a few school books and a pencil cup on it.
3. "chair_shirt", wooden chair 0.44 x 0.46 x 0.92 m with a freshly ironed white school shirt hung over the backrest and a RED satin graduate sash (#B3141C with thin gold edges) laid diagonally over the shirt. No text on the sash.
4. "wardrobe", 0.90 x 0.55 x 2.00 m, two doors, small handles, a folded blanket on top is not needed.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 4.00, Y (depth) 0.60, Z (height) 2.00. In Blender Z is up and the front faces -Y.
- Origin: middle of the row, Z = 0 (plus an own origin for each object).
- At most 5,000 triangles in total and 3 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bedroom_furniture.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 19. Paxta gulli choynak va piyolalar

- **Fayl:** `public/models/shared/tea_set.glb`
- **Holat:** tayyor, kod bilan yasalgan, qorovul stoliga va ochiq o'yindagi oshxonaga ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** Qorovulxona stoli. Keyin oshxona va choyxonada ham.
- **Kod:** `guardRoom.ts` (choynak bloki); `src/world/canteenBuffet.ts` (3-laganda).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,42 x 0,16 x 0,30 m
- **Chegara:** 2 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A traditional Uzbek tea set with the "paxta" pattern: cobalt blue porcelain with white stylised cotton bolls and thin gold lines.
Separate objects, each with its own origin at its bottom centre: "teapot" (round belly, short curved spout, loop handle, lid as a separate child "lid", 0.15 m tall), "piyola_1" and "piyola_2" (handleless tea bowls, 0.09 m wide, 0.05 m tall, white inside), "tray" (round metal tray, 0.30 m wide, with a low rim).
Put a flat disc of dark amber tea inside piyola_1 as a separate mesh "tea". piyola_2 is empty.
Glossy glaze, roughness about 0.15, a tiny chip on the rim of piyola_2.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.42, Y (depth) 0.30, Z (height) 0.16. In Blender Z is up and the front faces -Y.
- Origin: centre of the tray, at the bottom (plus an own origin for each object).
- At most 2,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: tea_set.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

## 5. 2-daraja: odamlar kiyimi va marosim

Odamlarning o'zi Microsoft Rocketbox avatarlari bo'lib qoladi, faqat kiyim qo'shiladi. Marosim zali uchun yangi model kerak emas: stullar, parda, minbar va ekran `src/world/assemblyHall.ts`da tayyor.

### 20. Qorovul furajkasi

- **Fayl:** `public/models/story/clothes/guard_cap.glb`
- **Holat:** tayyor, kod bilan yasalgan va Ergash akaning boshiga moslab ulangan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** Ergash akaning boshida (1- va 2-bob).
- **Kod:** `people.ts` → `createGuard()` (`cap`, `Bip01_Head`ga `attachAt` bilan ulanadi).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,26 x 0,13 x 0,29 m
- **Chegara:** 1 200 uchburchak, tekstura 512 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A security guard's peaked cap, navy blue #1A2332 wool cloth: soft slightly sagging crown, stitched seams, black band, glossy black curved peak with a real thin edge, a braided cord above the peak with two small buttons, and a plain round golden badge with a simple shield relief and no text.
The inside is hollow and closed enough that you never see through it. The opening is an oval about 0.165 m wide and 0.20 m long, to fit an adult man's head. The peak points to the front.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.26, Y (depth) 0.29, Z (height) 0.13. In Blender Z is up and the front faces -Y.
- Origin: centre of the head opening at brow level (the crown is above it, the peak a little below).
- At most 1,200 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: guard_cap.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 21. Qorovul formasi

- **Fayl:** `public/models/story/guard.glb` (alohida fayl emas: forma shu avatarning o'ziga kiydirildi).
- **Holat:** tayyor (2026-12-31). Avatarning o'z kiyimi formaga bo'yaldi; yoqa, tugmalar, pogon, kamar va nishonlar ustiga yasab qo'shildi. Skriptlar: `docs/tools/guard/`.
- **Qayerda:** Ergash aka tanasida.
- **Kod:** `people.ts` → `createGuard()`.
- **O'lcham (kenglik x balandlik x chuqurlik):** avatar gavdasi bo'yicha (taxminan 0,60 x 1,45 x 0,35 m)
- **Chegara:** 4 500 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Before you start I will give you a reference file with the avatar: guard_ref.glb (an adult man, material "m009_body" is his body and clothes). Import it and keep its armature exactly as it is: same bone names, same rest pose, same scale. Do not rename, move, re-orient or delete bones, and do not change the avatar's own mesh.
Make a night guard's uniform that fits over this exact body: dark navy long-sleeve shirt with a collar, two chest pockets with flaps and shoulder tabs, a slightly thicker navy vest over it with a front zip, plain dark trousers, black belt with a simple buckle. No text and no emblem except a small blank patch on the chest.
Build it as a shell around the body, 5 to 10 mm outside the skin so nothing pokes through, with real folds at the elbows, waist and knees. It must cover the old clothes completely; hands, neck and shoes stay visible.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it clears the scene, imports the reference file that lies next to the .blend file, needs no add-ons and saves the file next to the .blend file.
- Size: take it from the reference avatar, do not scale anything. Skin every garment to the reference armature: transfer weights from the avatar's body, at most 4 bones per vertex, normalised. Test it by bending the elbows, knees and spine, then return to the rest pose.
- Export only the garments and the armature. Leave the avatar's own mesh and all animations out.
- At most 4,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: guard_uniform.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 22. Do'ppi

- **Fayl:** `public/models/shared/doppi.glb`
- **Holat:** tayyor, kod bilan yasalgan (2026-12-31). Skriptlar: `docs/tools/props/`.
- **Qayerda:** ochiq saytdagi erkak o'qituvchilar va farrosh amaki. Qorovulning formali shapkasi bor, unga kiydirilmadi. Marosimdagi erkaklar yasalganda ularga ham kiydiriladi.
- **Kod:** `src/engine/npcAvatars.ts` (`DOPPI_FIT`: har bir avatar boshiga moslash); hikoyada `people.ts` (`attachAt`, `Bip01_Head`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,17 x 0,09 x 0,20 m
- **Chegara:** 800 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A traditional Uzbek men's skullcap (Chust do'ppi): four-sided, stiff, black satin with white embroidery. One curved "qalampir" (pepper/almond) motif on each of the four top sections and a row of small arches around the lower band.
The shape is a low folded square pyramid with softly raised ridges between the four sections. The embroidery stands out slightly in the normal map. Hollow inside with a dark lining.
The opening is an oval about 0.16 m wide and 0.19 m long.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.17, Y (depth) 0.20, Z (height) 0.09. In Blender Z is up and the front faces -Y.
- Origin: centre of the head opening at the lower edge.
- At most 800 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: doppi.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 23. Tursunoy opaning ro'moli (yangi Tursunoy opa bilan birga)

- **Fayl:** `tursunoy_full.glb` keladi, siqilgach `public/models/story/tursunoy.glb` o'rniga qo'yiladi.
- **Holat:** kutilmoqda. Hozirgi avatarning oq ro'moli tana bilan bitta: ro'mol olinsa, ensa, bo'yin orqasi, yelka va ko'krak yo'q. Shuning uchun alohida ro'mol kiydirib bo'lmaydi, odamning o'zi yangidan yasaladi.
- **Qayerda:** 110-muzey.
- **Kod:** `people.ts` → `createWoman('tursunoy')`.
- **Namuna fayl:** `tursunoy.glb` dan siqishsiz nusxa (`tursunoy_ref.glb`): 80 suyak, Idle / Walk / Talk.
- **Chegara:** 30 000 uchburchak, tekstura 2048 px (teri), 1024 px (kiyim)

```text
Make a game-ready, rigged 3D character for a realistic browser game (three.js). This is a demanding job: work in stages and show me renders after each stage.

I give you a reference file: tursunoy_ref.glb. It is the avatar the game uses now, with its skeleton (80 bones, Bip01...) and three animations: Idle, Walk, Talk. Use it for the skeleton, the proportions and the hands. Her white shawl is part of the old mesh and there is no neck, chest or shoulders under it, so build a complete new woman on the same skeleton. Do not reuse the old face.

WHO SHE IS
Tursunoy opa, 63, an Uzbek history teacher who has looked after the school museum for decades. Warm, clever, a little tired; this is her last year before she retires. An original face, not based on any real person.
- Central Asian features, soft oval face, natural signs of age: crow's feet, smile lines, fine lines on the forehead, slightly loose skin under the chin, a few age spots. Kind dark brown eyes, grey-streaked brows, no heavy make-up. She must look like a real person, not a caricature and not a young face with wrinkles drawn on it.
- Slightly full, natural figure for her age, upright posture, 1.58 m tall in the game.
- Hands of an older woman, one plain wedding ring.

CLOTHES (all modest, everyday, well kept)
- Headscarf (ro'mol): folded into a triangle, covers the hair and the tops of the ears, tied behind the neck, with the triangle's tip and two short ends hanging at the back. Thin cotton, muted burgundy with small cream flowers. Real folds run towards the knot. A little grey hair shows at the forehead. The face and throat stay free.
- Loose long-sleeved dress to mid-calf in soft Uzbek atlas/adras silk, calm dark blue, burgundy and cream ikat pattern, round neckline closed with one small button.
- Open sleeveless velvet waistcoat (nimcha), dark plum, with a thin line of embroidery along the edges, hip length.
- Reading glasses hanging on a thin cord round her neck, resting on the chest.
- Thick beige stockings, low black leather shoes.

SKELETON AND SKINNING
- Keep the reference armature exactly: same bone names, hierarchy, rest pose, orientation and scale. Do not rename, move or delete bones. Keep the three animations in the file.
- Skin everything to it, at most 4 bones per vertex, weights normalised. The scarf follows Bip01_Head; its hanging tip follows the neck and upper spine softly. The glasses follow the upper spine.
- Weight the jaw, lips, eyelids and eyes to the existing face bones, so the Talk animation opens her mouth. Model simple teeth and a tongue.
- Play Idle, Walk and Talk and check many frames: no skin or dress through the waistcoat, no torn seams at shoulders, elbows, hips and knees, no stretched skirt.

STAGES
1. Head and face without the scarf: front, side, three-quarter. Stop and wait for my OK.
2. Full body with clothes in the rest pose: front, side, back, and a close-up of the scarf knot. Stop and wait for my OK.
3. Skinning: renders from the middle of Idle, Walk and Talk. Then export.

TECHNICAL RULES
- Blender 4.2 or newer. If you control Blender directly, build it there. If not, give me complete Python (bpy) scripts that need no add-ons and read tursunoy_ref.glb from the folder of the .blend file.
- At most 30,000 triangles in total, about 9,000 of them for the head. Delete skin that clothes always hide.
- Materials, named exactly: skin, eyes, hair, scarf, dress, nimcha, shoes, glasses.
- Realistic PBR, not cartoon. Principled BSDF with image textures only (bake procedural nodes): base colour, roughness, normal. Skin 2048 px, scarf, dress and nimcha 1024 px, the rest 512 px. Real fabric and skin detail in the normal maps. Clean UVs. Only the hair may use alpha.
- No brands, logos or text. No lights, cameras or ground in the export.
- glTF Binary, +Y up, with skin and animations, without Draco compression, under 30 MB. File name: tursunoy_full.glb
- At the end print the height, triangle count per material, texture sizes, bone count and animation names. Fix anything over the limit before you finish.
```

### 24. Dilnoza: qizlar maktab formasi va ko'k ro'mol

- **Fayl:** `public/models/npc/student_f1.glb`, `student_f2.glb` va ularning `.lo.glb` yengil nusxalari (kiyim qahramonning o'ziga tikilgan, alohida fayl emas)
- **Holat:** tayyor, kod bilan yasalgan (2026-12-31). Skriptlar: `docs/tools/uniform/`. Quyidagi prompt bilan Astra'da yangi qiz yasalsa (`graduate_girl.glb`), u shu modellar o'rniga skeletga o'tqaziladi.
- **Qayerda:** ochiq saytdagi o'quvchi qizlar; marosimdagi sinfdosh qizlar yasalganda shu modellar ishlatiladi.
- **Dilnozaning o'zi:** alohida tayyor, `public/models/story/dilnoza.glb` (`createDilnoza()`, forma emas).
- **Ko'rinishi:** bitiruvchilar bayram libosi: oq havodor bluzka (keng yig'ma yeng, to'r hoshiya), qora to'g'ri bichim yubka (uchi tizzada), keng qizil atlas "Bitiruvchi 2026" lentasi, tilla pogon va zanjirlar, "2026" nishoni (bant va qo'ng'iroqcha bilan), past poshnali tufli, uzun to'lqinsimon soch. Yuzlar 17 yoshlarga moslangan Rocketbox Female_Adult_08 va 05. `student_f1` yumaloq yoqa; `student_f2` tik yoqa, yelkasi, old tomoni va yeng uchida burma, boshida oq bantli tasma.
- **Natija:** hammasi 13 100-15 100 uchburchak (yengil nusxa 8 800-9 900; yuzi soddalashtirilmaydi, aks holda ogʻzi qiyshayadi), 1,1 MB (yengili 0,40 MB), tekstura 1024 px (yengilida 512). Bosh `1b-heads.py` bilan olinadi.

**Astra qizlari (5 xil, birin-ketin keladi).** 1-qiz saytda vaqtincha turibdi: `public/models/npc/bitiruvchi_2027.glb` (yaqindan) va `bitiruvchi_2027.lo.glb` (uzoqdan va telefonda, harakatlar shu faylda). Yuzini Astra qayta ishlaydi. Yangi fayl kelsa: `node docs/tools/graduate-pipeline.mjs <astra.glb> public/models/npc bitiruvchi_2027 [wires]`; keyin `npcAvatars.ts` dagi `OWN` va `npcSystem.ts` dagi `STUDENT_F` ro'yxatiga qo'shiladi. Oldingi `student_f1/f2` zaxirada.

```text
Make a game-ready 3D character for a realistic browser game (three.js): an Uzbek school graduate, a girl of 17, on her last day of school. She must look like a pretty, friendly, natural real girl, never like a doll, a mannequin, a tired older woman or a wax figure.

Work in three stages and stop after each one. Show me the renders and wait for my "OK" before you go on.
- Stage 1: head and hair only. Renders: front, three-quarter, side, in soft daylight, 50 mm or longer lens.
- Stage 2: whole body with clothes. Renders: front, three-quarter, side, back, and a close-up of the face.
- Stage 3: export of the GLB and a check of it: import the GLB into an empty scene and render it again, so we see what the game will get.

FACE (the most important part)
- An invented person. Do not copy any real person, celebrity or photo.
- Central Asian (Uzbek) features: soft oval face, gently full cheeks, small rounded chin, smooth jaw without hard corners.
- Dark brown almond-shaped eyes of natural size, level with each other, with a small catch light. Upper lids rest slightly on the iris, no white above it, no staring. Thin soft lashes, not thick black lines.
- Natural dark brows with visible fine hairs, relaxed, inner ends not lowered: she must not frown.
- Small straight nose with a soft tip. Natural lips, slightly rosy, closed, corners lifted a little: a calm light smile.
- Clear, smooth, young skin, warm light tone, faint blush, tiny natural variation. No wrinkles, no lines from nose to mouth, no dark circles, no heavy make-up.
- Keep real anatomy: eyeballs are separate spheres with proper lids, ears in the right place, neck joins the head naturally.

HAIR
- Long, thick, very dark brown, soft loose waves, side parting, reaching the middle of the back; a part falls forward over one shoulder.
- Built from layered hair cards with an alpha texture, thin uneven ends, no blocky tips, no helmet look, no gaps showing the scalp. Hairline soft, with fine hairs.

BODY
- Height 1.62 m without shoes, natural healthy proportions of a 17-year-old, straight relaxed back, head about 1/7.5 of the height. Modest and age-appropriate, nothing emphasised.
- Real hands with five separate fingers and short clean nails.

CLOTHES (graduation outfit, separate objects)
- "blouse": white light chiffon blouse, not see-through, closed round neck with a small frill, full long sleeves gathered into narrow cuffs with a small frill, tucked into the skirt. Thin fabric with fine folds, not thick knitwear.
- "skirt": plain black straight skirt, high waist, hem exactly at the knee, not above it and not at mid-calf. Loose enough to walk.
- "sash": dark cherry red satin graduation sash, about 10 cm wide, from her RIGHT shoulder to her LEFT hip, both ends hanging at the left thigh. Thin gold edge lines and large gold script lettering "Bitiruvchi 2026", spelled exactly so and readable from the front. It follows the body and does not float or cut into it.
- "pin": on the left side of the chest, above the sash: small gold "2026" pin with a dark red ribbon bow and a tiny gold bell.
- "epaulette": on the right shoulder: small gold braid with thin hanging gold cords.
- "shoes": plain black closed pumps, low block heel of 3 cm. Bare legs, no tights.
- "headband": thin white satin headband with a small bow. It must be a separate object, because the game switches it off for some girls, so the hair under it must be complete.

TECHNICAL RULES, follow all of them
- Blender 4.2 or newer. If you control Blender directly, build it there. If not, give me one complete Python (bpy) script that needs no paid add-ons and saves its files next to the .blend file.
- Units are metres, transforms applied. Soles of the shoes at Z = 0, centred on X = 0 and Y = 0. In Blender Z is up and she faces -Y.
- Pose: standing straight, A-pose, arms straight and about 45 degrees down from horizontal, palms facing the body, fingers slightly apart, feet 20 cm apart and parallel, mouth closed, looking straight ahead. No skeleton, no animation, no shape keys: I put her on the game's skeleton myself.
- Clean edge loops round eyes, mouth, shoulders, elbows, wrists, hips and knees, so that she bends well. At least 3 loops at every elbow and knee.
- At most 30,000 triangles in total: head 6,000, hair 8,000, body and hands 4,000, clothes and shoes 12,000. Delete skin that the clothes always cover, but leave 3 cm of skin under every edge.
- At most 4 materials: "skin", "hair", "eyes", "clothes". Only Principled BSDF with image textures: base colour, normal, and one occlusion-roughness-metallic image. Skin and clothes 2048 x 2048, hair 1024 x 1024 with alpha, eyes 512 x 512. Bake procedural nodes into images and pack them.
- Base colour without baked light or shadows. Skin roughness about 0.5, no plastic shine. Hair material: alpha clip, threshold 0.4, double sided.
- Nothing pokes through anything: check blouse and sash, skirt and legs, hair and shoulders from all sides.
- No logos, lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, WITHOUT Draco or any other compression. File name: graduate_girl.glb, at most 25 MB. Also give me the four stage 2 renders as PNG.

Before every "ready" check this list yourself and fix what fails: Would people take her for a real 17-year-old girl? Is the face symmetrical but not mechanical? Are the eyes calm and the mouth not turned down? Is the hem exactly at the knee? Is the lettering exactly "Bitiruvchi 2026"?
```

### 25. O'g'il bolalar maktab formasi

- **Fayl:** `public/models/story/clothes/uniform_boy.glb`
- **Qayerda:** Sardor, o'yinchining tanasi, marosimdagi o'g'il bolalar, ochiq saytdagi o'quvchilar.
- **Kod:** `people.ts` → `createPlayerBody()` (`setOutfit` hozir bo'sh), `sardor.glb`; `npcAvatars.ts` (`student_m1`, `student_m2`).
- **O'lcham (kenglik x balandlik x chuqurlik):** avatar gavdasi bo'yicha (taxminan 0,60 x 1,50 x 0,35 m)
- **Chegara:** 4 500 uchburchak, tekstura 1024 px
- **Eslatma:** Har avatarning gavdasi boshqa. Avval Sardorga yasaladi, qolganlariga shu kiyim moslab ko'chiriladi. O'yinchi qo'lining telefon ushlashi buzilmasligi uchun `player.glb` qayta eksport qilinmaydi.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Before you start I will give you a reference file with the avatar: sardor_ref.glb (a young man, material "m024_body" is his body and clothes). Import it and keep its armature exactly as it is: same bone names, same rest pose, same scale. Do not rename, move, re-orient or delete bones, and do not change the avatar's own mesh.
Make a school uniform for a male student that fits over this exact body: white long-sleeve shirt with a collar and buttons, dark navy tie, dark navy trousers with a thin belt. Slightly untucked at one side, sleeves with natural folds.
Build it as a shell 5 to 10 mm outside the body so nothing pokes through. It must cover the old clothes completely; hands, neck and shoes stay visible.
The tie is a separate object "tie", skinned to the same armature.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it clears the scene, imports the reference file that lies next to the .blend file, needs no add-ons and saves the file next to the .blend file.
- Size: take it from the reference avatar, do not scale anything. Skin every garment to the reference armature: transfer weights from the avatar's body, at most 4 bones per vertex, normalised. Test it by bending the elbows, knees and spine, then return to the rest pose.
- Export only the garments and the armature. Leave the avatar's own mesh and all animations out.
- At most 4,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: uniform_boy.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 26. Kiyilgan "Bitiruvchi" lentasi

- **Fayl:** `public/models/story/clothes/sash_worn.glb`
- **Qayerda:** Marosimda bitiruvchilar yelkasida.
- **Kod:** `people.ts` (marosim sahnasi, hali yozilmagan).
- **O'lcham (kenglik x balandlik x chuqurlik):** avatar gavdasi bo'yicha (taxminan 0,50 x 0,75 x 0,35 m)
- **Chegara:** 900 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Before you start I will give you a reference file with the avatar: sardor_ref.glb (a young man). Import it and keep its armature exactly as it is: same bone names, same rest pose, same scale. Do not rename, move, re-orient or delete bones, and do not change the avatar's own mesh.
Make a red satin graduate sash worn diagonally over this body: from the right shoulder to the left hip, joined at the hip with a small gold pin, the two ends hanging about 0.20 m below it. It goes around the back too.
The ribbon is 0.10 m wide, #B3141C with thin gold edges #E9C35A. The word "BITIRUVCHI" runs along the chest part in gold serif capitals, readable from the front and not mirrored. Spell it exactly: B-I-T-I-R-U-V-C-H-I.
It lies 12 to 15 mm outside the body, so it also fits over a shirt.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it clears the scene, imports the reference file that lies next to the .blend file, needs no add-ons and saves the file next to the .blend file.
- Size: take it from the reference avatar, do not scale anything. Skin every garment to the reference armature: transfer weights from the avatar's body, at most 4 bones per vertex, normalised. Test it by bending the elbows, knees and spine, then return to the rest pose.
- Export only the garments and the armature. Leave the avatar's own mesh and all animations out.
- At most 900 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: sash_worn.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 27. Marosim qo'ng'irog'i (asl emas)

- **Fayl:** `public/models/story/ceremony/bell_ceremony.glb`
- **Qayerda:** Marosim sahnasi. Hikoyada 10:45 da chalinadigan qo'ng'iroq asl qo'ng'iroq emas, shuning uchun farqi ko'rinishi kerak.
- **Kod:** 2-bob marosimi (hali yozilmagan), `NavbatchiGame.ts` → `hBeginBell()`.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,13 x 0,24 x 0,13 m
- **Chegara:** 2 500 uchburchak, tekstura 1024 px
- **Holat:** tayyor, kod bilan yasalgan, 66 KB (2027-01-02). `clapper` osilgan joyidan tebranadi. Marosim sahnasi yozilganda ulanadi. Skriptlar: `docs/tools/props/`.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A new, cheap souvenir school hand bell for a graduation ceremony. It must be clearly different from an old antique bell.
Shiny yellow polished metal without any patina, thinner walls, a straight simple shape, a light varnished wooden handle and a big red satin bow with two ribbon ends tied where the handle meets the bell. No engraving, no text.
Hollow inside with a small steel ball clapper.
Separate objects: "bell_body" (bell, handle, bow) and "clapper", a child of bell_body with its origin at the point where it hangs. It stands mouth down.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.13, Y (depth) 0.13, Z (height) 0.24. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 2,500 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bell_ceremony.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 28. Qo'ng'iroq stolchasi

- **Fayl:** `public/models/story/ceremony/bell_stand.glb`
- **Qayerda:** Marosim sahnasi, minbar yonida. Ustida marosim qo'ng'irog'i turadi.
- **Kod:** 2-bob marosimi; zal uchun `src/world/assemblyHall.ts` (sahna va minbar tayyor).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,55 x 0,86 x 0,55 m
- **Chegara:** 1 500 uchburchak, tekstura 1024 px
- **Holat:** tayyor, kod bilan yasalgan, 1 373 uchburchak, 125 KB (2027-01-02). Adrasning oldi +Z ga qaraydi, qo'ng'iroq `y = 0.8535` ga qo'yiladi. Marosim sahnasi yozilganda ulanadi. Skriptlar: `docs/tools/props/`.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A small round ceremony table covered to the floor with a white satin cloth that falls in soft regular folds, with a narrow runner of red and green adras (Uzbek ikat silk) across the top. In the middle of the top lies a small dark red velvet cushion with gold corner tassels and a shallow round dent for a bell.
Table top at 0.76 m, the cushion reaches 0.86 m.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.55, Y (depth) 0.55, Z (height) 0.86. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,500 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bell_stand.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 29. Sharlardan yasalgan ark

- **Fayl:** `public/models/story/ceremony/balloon_arch.glb`
- **Qayerda:** Marosim: zal sahnasining orqasi yoki maktab kirishi.
- **Kod:** 2-bob marosimi; `src/world/assemblyHall.ts`.
- **O'lcham (kenglik x balandlik x chuqurlik):** 4,20 x 2,90 x 0,60 m
- **Chegara:** 6 000 uchburchak, tekstura 512 px
- **Holat:** tayyor, kod bilan yasalgan, 148 shar (2027-01-02). `balloon_arch.glb` (20144 uchburchak, 234 KB) kompyuter uchun, `balloon_arch.lo.glb` (10324) telefon va uzoqdan; ikkalasi chegaradan ko'p, chunki 6 000 da sharlar qirrali chiqdi. Marosim sahnasi yozilganda ulanadi. Skriptlar: `docs/tools/props/`.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A balloon arch for a school graduation: a free-standing arch, inner opening 3.0 m wide and 2.3 m high, made of tightly packed latex balloons in blue, white and light green, sizes mixed from 0.12 to 0.30 m, with a few golden ones. The clusters look natural, with small gaps and different rotations.
Use low-poly balloons: 50 to 70 triangles each with smooth shading, small knots only on the ones in front. No text and no numbers.
Two weighted feet covered with white cloth.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 4.20, Y (depth) 0.60, Z (height) 2.90. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 6,000 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: balloon_arch.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 30. Gulldasta

- **Fayl:** `public/models/story/ceremony/flower_bouquet.glb`
- **Qayerda:** Marosim: o'quvchilar qo'lida va sahna chetida.
- **Kod:** 2-bob marosimi (hali yozilmagan).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,32 x 0,46 x 0,32 m
- **Chegara:** 2 000 uchburchak, tekstura 1024 px
- **Holat:** tayyor, kod bilan yasalgan, 1 999 uchburchak, 188 KB, 1 material (2027-01-02). 3 pion, 5 atirgul, 3 moychechak; markazi qo'l ushlaydigan joyda. Marosim sahnasi yozilganda ulanadi. Skriptlar: `docs/tools/props/`.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A bouquet children give to their teachers on the last school day: about nine flowers (peonies, roses, a few daisies) with green leaves, wrapped in simple cream paper with a red ribbon.
Flower heads are real simple geometry with layered petals, leaves are alpha-cut cards. The paper cone has soft folds.
Use alpha clip, not alpha blend, for the leaf cards.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.32, Y (depth) 0.32, Z (height) 0.46. In Blender Z is up and the front faces -Y.
- Origin: the point where a hand holds the wrapped stems (about 0.10 m above the bottom).
- At most 2,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: flower_bouquet.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 31. Mikrofon stoykasi

- **Fayl:** `public/models/story/ceremony/mic_stand.glb`
- **Qayerda:** Marosim sahnasi, qo'ng'iroq stolchasi yonida.
- **Kod:** 2-bob marosimi (hali yozilmagan).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,40 x 1,50 x 0,40 m
- **Chegara:** 900 uchburchak, tekstura 512 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A simple stage microphone on a straight stand: heavy round black base, chrome pole with a clutch in the middle, a clip and a classic handheld dynamic microphone with a metal mesh ball head, tilted 30 degrees up. The black cable goes from the microphone down along the pole and lies in one loose loop at the base. No brand name.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.40, Y (depth) 0.40, Z (height) 1.50. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 900 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: mic_stand.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 32. Dilnozaning yo'l sumkasi

- **Fayl:** `public/models/story/props/travel_bag.glb`
- **Qayerda:** Keyingi boblar: onasi "Sumkangni bugun yig'ib qo'y" deb yozgan. 26-may poyezdi.
- **Kod:** `halqaStory.ts` (`H_DPHONE_CHAT`); sahnasi hali yo'q, eng oxirida yasaladi.
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,58 x 0,36 x 0,30 m
- **Chegara:** 2 200 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A packed travel bag of a teenage girl whose family is moving away: a soft dark red fabric duffel bag, full and rounded, two carry handles held together by a snap cuff, a shoulder strap lying over it, a closed zip with a sleeve of a knitted sweater caught in it, a blank paper luggage tag on a string.
Worn but clean fabric, real folds and seams, no logos and no text.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.58, Y (depth) 0.30, Z (height) 0.36. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 2,200 triangles in total and 1 material. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: travel_bag.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

## 6. 3-daraja: ochiq sayt

Binolar hozirgi qutilar o'rniga aynan o'sha joyga tushadi, to'qnashuv chegaralari (collider) deyarli o'zgarmaydi. Binolar, daraxt, bekat va velosipedning uzoqdan ko'rinadigan yengil nusxasi (LOD1) ham bor.

### 33. Velosiped

- **Fayl:** `public/models/street/bicycle.glb` (yaqin va uzoq ko'rinishi bitta faylda, 0,4 MB)
- **Holat:** tayyor (Astra), ulangan (2026-12-31). Siqish: `docs/tools/bicycle-pipeline.mjs`, keyin `prop-pipeline.mjs`.
- **Qayerda:** Darvozadan kirganda yo'lak chetida (x -4,25; z 43,2), haydaladi; velosiped turargohida yana ikkitasi.
- **Kod:** `src/world/bicycle.ts` (`Bicycle`), `transportSystem.ts` (`BIKE_HOME`), `streetAndYard.ts` (4-qism).
- **O'lcham (kenglik x balandlik x chuqurlik):** 0,56 x 1,06 x 1,75 m
- **Chegara:** 8 000 uchburchak (LOD1: 1 500), tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A simple solid city bicycle, the kind used in Uzbek villages: steel diamond frame, chrome handlebar with rubber grips and a bell, leather-look saddle with springs, mudguards, rear luggage rack, chain guard, pedals, kickstand, small front lamp and rear reflector. No brand.
It stands upright and rides to the front.
Exact layout, needed by the game: both wheels 0.70 m in diameter, wheel centres 0.35 m above the ground, rear wheel centre 0.52 m behind the middle, front wheel centre 0.52 m in front of it.
Separate objects with correct origins: "frame" (root), "wheel_rear" (origin at its axle), "steer" (fork, handlebar, lamp; origin on the steering axis at the head tube, about 0.72 m high and 0.44 m in front of the middle, rotation 0), "wheel_front" as a child of steer (origin at its axle), "crank" (pedals and chainring, origin at the bottom bracket).
Spokes are thin real geometry with 3-sided cross-section, 24 per wheel. The painted frame uses a material named exactly "paint", plain white base colour: the game tints it.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 0.56, Y (depth) 1.75, Z (height) 1.06. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 8,000 triangles in total and 3 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bicycle.glb
- Also export a simplified copy with at most 1,500 triangles, the same size, origin, object names and materials. File name: bicycle_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 34. Avtobus bekati

- **Fayl:** `public/models/street/bus_stop.glb` va `bus_stop_lod1.glb`
- **Qayerda:** Maktab oldidagi janubiy yo'lka (x -20,5; z 62,45).
- **Kod:** `src/world/streetAndYard.ts` (8-qism).
- **O'lcham (kenglik x balandlik x chuqurlik):** 4,95 x 2,75 x 2,15 m
- **Chegara:** 3 500 uchburchak (LOD1: 500), tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A modern village bus stop in Uzbekistan: four square steel posts in dark grey, a flat roof with a slim blue fascia and a narrow band of Uzbek geometric pattern cut into the metal, tempered glass back wall and two glass side walls, a wooden slat bench along the back, a waste bin and a lit timetable frame on the right side.
Posts stand at 2.10 m left and right of the middle. The open side is the front.
The timetable is a separate flat mesh "info_screen", 0.62 x 0.85 m, own material, UVs 0..1 upright, plain. The roof fascia has a separate flat mesh "sign", 3.0 x 0.18 m, own material, UVs 0..1, plain blue: the game writes the name.
Glass is a separate transparent material "glass", single layer.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 4.95, Y (depth) 2.15, Z (height) 2.75. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,500 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: bus_stop.glb
- Also export a simplified copy with at most 500 triangles, the same size, origin, object names and materials. File name: bus_stop_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 35. Mahalla uyi A: bir qavatli hovli

- **Fayl:** `public/models/street/mahalla_house_a.glb` va `mahalla_house_a_lod1.glb`
- **Qayerda:** Bog' yonidagi mahalla (x ±45,5; z 88,5; har joyga ikkitadan). Hikoyada ko'cha narigi tomonidagi hovli uchun ham.
- **Kod:** `src/world/kasbiDistrict.ts` (4-qism, `bldgSpecs`); `src/story/navbatchi/exterior.ts` (`hovliX`). Hozir derazali qutilar.
- **O'lcham (kenglik x balandlik x chuqurlik):** 10,50 x 5,20 x 10,50 m
- **Chegara:** 8 000 uchburchak (LOD1: 1 000), tekstura 2048 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A one-storey family courtyard house (hovli) in a village in Qashqadaryo, Uzbekistan, on a 10.5 x 10.5 m plot, seen from the street and from above.
Front, along the street: a 2.6 m high plastered wall and a wide two-leaf metal gate painted blue with simple welded ornaments and a small door in one leaf.
Behind it: a small courtyard with a grapevine trellis, a wooden raised porch (ayvon) with two carved columns, then the house with cream plaster walls, white windows and a hipped roof of dark red corrugated metal with a gutter. A satellite dish and a gas pipe along the wall in yellow, as in real mahallas.
Closed from outside, no interior. The back and both sides are finished simply because neighbours stand close.
Use a trim sheet or atlas so that everything shares one texture set. Wall colour uses a material named "wall" so the game can tint it.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 10.50, Y (depth) 10.50, Z (height) 5.20. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 8,000 triangles in total and 3 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 2048 x 2048 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: mahalla_house_a.glb
- Also export a simplified copy with at most 1,000 triangles, the same size, origin, object names and materials. File name: mahalla_house_a_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 36. Mahalla uyi B: ikki qavatli

- **Fayl:** `public/models/street/mahalla_house_b.glb` va `mahalla_house_b_lod1.glb`
- **Qayerda:** Janubiy ko'cha (x ±22; z 117,5) va mahalla chetlari (x ±92; z 91,5).
- **Kod:** `src/world/kasbiDistrict.ts` (4-qism, `bldgSpecs`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 10,50 x 7,40 x 10,50 m
- **Chegara:** 8 000 uchburchak (LOD1: 1 000), tekstura 2048 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A newer two-storey family house in an Uzbek mahalla on a 10.5 x 10.5 m plot: burnt yellow brick on the ground floor, light plaster above, a covered first-floor balcony with a metal railing, large white windows with thin ornamental grilles downstairs, a brown metal garage gate and an entrance door with two steps, dark grey metal-tile hipped roof, one air conditioner unit, a small flower strip in front.
Closed from outside, no interior. All four sides finished.
Use a trim sheet or atlas so that everything shares one texture set. Wall plaster uses a material named "wall" so the game can tint it.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 10.50, Y (depth) 10.50, Z (height) 7.40. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 8,000 triangles in total and 3 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 2048 x 2048 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: mahalla_house_b.glb
- Also export a simplified copy with at most 1,000 triangles, the same size, origin, object names and materials. File name: mahalla_house_b_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 37. Uch qavatli panel uy

- **Fayl:** `public/models/street/panel_block.glb` va `panel_block_lod1.glb`
- **Qayerda:** Mahalla chetlari (x ±92; z 76) va janubiy ko'cha (x ±56; z 117,5). Hikoyadagi deraza ortida ham.
- **Kod:** `src/world/kasbiDistrict.ts` (4-qism); `src/story/navbatchi/exterior.ts` (`makePanelFacade`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 20,00 x 10,80 x 11,00 m
- **Chegara:** 7 000 uchburchak (LOD1: 800), tekstura 2048 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A three-storey residential panel block of the 1980s in a small Uzbek town, 20 m long: visible concrete panel joints, two entrances with small canopies and metal doors, a stairwell with sun-screen blocks in a simple geometric pattern above each entrance, balconies glazed in different ways by different owners, air conditioners, a few satellite dishes, a flat roof with a parapet and vents.
Light beige and faded turquoise panels, realistic dirt under the window sills.
Window glass is one separate material "windows" so the game can light it up at night. Closed from outside, no interior, no text.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 20.00, Y (depth) 11.00, Z (height) 10.80. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 7,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 2048 x 2048 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: panel_block.glb
- Also export a simplified copy with at most 800 triangles, the same size, origin, object names and materials. File name: panel_block_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 38. Mahalla do'koni

- **Fayl:** `public/models/street/shop.glb` va `shop_lod1.glb`
- **Qayerda:** To'rt do'kon bitta modeldan: nonvoyxona, oziq-ovqat, dorixona, kitoblar (x ±39,2 va ±51,5; z 71,5).
- **Kod:** `src/world/kasbiDistrict.ts` (3-qism, `shopSpecs`).
- **O'lcham (kenglik x balandlik x chuqurlik):** 11,80 x 5,40 x 10,80 m
- **Chegara:** 6 000 uchburchak (LOD1: 800), tekstura 2048 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A small one-storey neighbourhood shop building in Uzbekistan. The building body is 11.2 m wide, 9.0 m deep and 4.9 m high with a flat roof; a striped fabric awning reaches 1.6 m out in front.
Front: a double glass door in the middle, large shop windows on both sides with a shallow 0.6 m display space behind the glass and simple generic shelves with coloured goods in it, a tiled step, a low flower box, two wall lamps, a roller shutter box above the door.
Above the awning a sign board: separate flat mesh "sign", 6.8 x 1.45 m, own material "sign", UVs 0..1 upright, plain: the game writes the name.
One model is used for four shops, so awning and door frame use a material "accent" and the plaster uses a material "wall", both plain white so the game can tint them. Sides and back are finished simply. No real brands on the goods.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 11.80, Y (depth) 10.80, Z (height) 5.40. In Blender Z is up and the front faces -Y.
- Origin: centre of the 11.2 x 9.0 m building body (not of the awning), at ground level.
- At most 6,000 triangles in total and 4 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 2048 x 2048 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: shop.glb
- Also export a simplified copy with at most 800 triangles, the same size, origin, object names and materials. File name: shop_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 39. Tandir

- **Fayl:** `public/models/street/tandir.glb`
- **Qayerda:** Nonvoyxona yonida (x -51,5; z taxminan 64).
- **Kod:** `src/world/kasbiDistrict.ts` (3-qism) ga yangi buyum.
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,30 x 1,10 x 1,30 m
- **Chegara:** 1 800 uchburchak, tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An outdoor Uzbek clay bread oven (tandir) built into a low plastered clay base: round opening on top with a thick worn rim, soot-black inside with a faint glow at the bottom, straw visible in the clay, cracks from heat. Next to it on the base: a round bread stamp pillow (rapida), and three golden round obi-non breads on a cloth.
The glow is a separate small mesh "embers" with an orange emissive material.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.30, Y (depth) 1.30, Z (height) 1.10. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 1,800 triangles in total and 1 material plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: tandir.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 40. Meva-sabzavot rastasi

- **Fayl:** `public/models/street/fruit_stall.glb` va `fruit_stall_lod1.glb`
- **Qayerda:** Oziq-ovqat do'koni oldida (x -39,2; z taxminan 65).
- **Kod:** `src/world/kasbiDistrict.ts` (3-qism) ga yangi buyum.
- **O'lcham (kenglik x balandlik x chuqurlik):** 2,20 x 2,20 x 1,40 m
- **Chegara:** 4 000 uchburchak (LOD1: 600), tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A small street fruit stall in front of an Uzbek grocery: a stepped wooden counter with six crates under a simple green fabric canopy on four thin poles. In the crates: melons, tomatoes, apples, onions, grapes and pomegranates. Two big striped watermelons stand on the ground. An old mechanical scale stands on the counter.
Fruit is simple smooth low-poly geometry with a good texture; for grapes and small fruit use bumpy heap shapes, not single pieces. Blank cardboard price cards without text.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 2.20, Y (depth) 1.40, Z (height) 2.20. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 4,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: fruit_stall.glb
- Also export a simplified copy with at most 600 triangles, the same size, origin, object names and materials. File name: fruit_stall_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 41. Choyxona

- **Fayl:** `public/models/street/tea_house.glb` va `tea_house_lod1.glb`
- **Qayerda:** "Kasbi bog'i" ichida, yangi joy (taklif: x -17, z 87; daraxt va yo'lakka tegmasligi tekshiriladi).
- **Kod:** `src/world/kasbiDistrict.ts` (2-qism, bog'). Hozir choyxona umuman yo'q.
- **O'lcham (kenglik x balandlik x chuqurlik):** 9,00 x 4,60 x 6,50 m
- **Chegara:** 9 000 uchburchak (LOD1: 1 200), tekstura 2048 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

An Uzbek tea house (choyxona) for a small park. A raised brick platform 0.45 m high with three wide steps, a deep open veranda with six slender carved wooden columns in Khiva style (narrow neck, round bulb at the base), a painted wooden ceiling with a geometric pattern in blue, red and gold, and at the back a small closed kitchen room with one door, one serving window and a samovar on its counter.
Low-pitched metal roof with a carved wooden edge. Low wooden railings on the sides. The platform is empty: the game puts seating there.
Above the entrance a separate flat mesh "sign", 2.4 x 0.5 m, own material "sign", UVs 0..1 upright, plain wood: the game writes the name.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 9.00, Y (depth) 6.50, Z (height) 4.60. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 9,000 triangles in total and 3 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 2048 x 2048 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: tea_house.glb
- Also export a simplified copy with at most 1,200 triangles, the same size, origin, object names and materials. File name: tea_house_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 42. Tapchan (ko'rpacha va xontaxta bilan)

- **Fayl:** `public/models/street/tapchan.glb` va `tapchan_lod1.glb`
- **Qayerda:** Choyxona ichida 3-4 dona, mahalla hovlilarida.
- **Kod:** `src/world/kasbiDistrict.ts` (2-qism); o'tirish uchun `src/engine/interaction/`.
- **O'lcham (kenglik x balandlik x chuqurlik):** 2,20 x 0,95 x 1,90 m
- **Chegara:** 3 500 uchburchak (LOD1: 500), tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A traditional Uzbek tapchan: a wide wooden platform on four turned legs with low carved rails on three sides, open at the front. Platform top at 0.45 m, rails up to 0.95 m.
On it: long quilted seat mats (ko'rpacha) in striped bekasam fabric around three sides, four bolster cushions, a woven rug and in the middle a low table (xontaxta) 0.80 x 0.60 x 0.28 m with a cloth. The table is empty.
Soft fabric with visible quilting and rounded edges, warm worn wood.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 2.20, Y (depth) 1.90, Z (height) 0.95. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,500 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: tapchan.glb
- Also export a simplified copy with at most 500 triangles, the same size, origin, object names and materials. File name: tapchan_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 43. Bog' favvorasi

- **Fayl:** `public/models/street/park_fountain.glb` va `park_fountain_lod1.glb`
- **Qayerda:** "Kasbi bog'i" markazi (x 0; z 81,5).
- **Kod:** `src/world/kasbiDistrict.ts` (2-qism). Hozir silindrlardan.
- **O'lcham (kenglik x balandlik x chuqurlik):** 5,80 x 2,30 x 5,80 m
- **Chegara:** 3 000 uchburchak (LOD1: 600), tekstura 1024 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A round park fountain for a small Uzbek town: an octagonal basin 5.8 m wide with a 0.62 m high stone rim comfortable to sit on, blue and turquoise majolica tiles with an Uzbek geometric pattern on the inside and in a band on the outside, and a central stone column with one carved bowl at 1.5 m.
The water surface in the basin is a separate flat mesh "water" at 0.55 m and the water in the bowl is "water_bowl", both with own transparent material "water". Do not model water jets: the game makes them.

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 5.80, Y (depth) 5.80, Z (height) 2.30. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 3,000 triangles in total and 2 materials plus the small named ones listed above. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: park_fountain.glb
- Also export a simplified copy with at most 600 triangles, the same size, origin, object names and materials. File name: park_fountain_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

### 44. Tut daraxti

- **Fayl:** `public/models/street/tree_mulberry.glb` va `tree_mulberry_lod1.glb`
- **Qayerda:** Bog' va ko'cha bo'ylab 14 ta daraxt, hikoyada maktab hovlisi.
- **Kod:** `src/world/kasbiDistrict.ts` (`treeCoords`); `src/story/navbatchi/exterior.ts` (daraxtlar).
- **O'lcham (kenglik x balandlik x chuqurlik):** 5,00 x 6,50 x 5,00 m
- **Chegara:** 5 000 uchburchak (LOD1: 500), tekstura 1024 px
- **Eslatma:** Uzoq masofa uchun LOD1 juda muhim: daraxt eng ko'p takrorlanadigan model.

```text
Make a game-ready 3D model for a realistic browser game (three.js).

A mature mulberry tree as planted along village streets in Uzbekistan: a short thick grooved trunk, whitewashed up to 1.0 m, pruned main branches that spread low, and a dense round green crown.
Trunk and big branches are real geometry with bark texture. Leaves are clusters on alpha-cut cards, 250 to 400 cards, with normals bent outwards from the crown centre so the crown is lit as one soft volume.
Use alpha clip, not alpha blend. Two materials only: "bark" and "leaves".

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 5.00, Y (depth) 5.00, Z (height) 6.50. In Blender Z is up and the front faces -Y.
- Origin: centre of the footprint, at the very bottom (Z = 0).
- At most 5,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 1024 x 1024 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: tree_mulberry.glb
- Also export a simplified copy with at most 500 triangles, the same size, origin, object names and materials. File name: tree_mulberry_lod1.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

## 7. Mashinalar: modellar qoladi, nom va logotip almashadi

Kuzov, salon va g'ildiraklarga tegilmaydi. Yangi mashina, jumladan yangi Damas ham yasalmaydi: `HANDOFF.md`dagi model ro'yxatida Damas bor edi, lekin u o'yinda allaqachon "Uchqun" nomi bilan yuribdi.

| Fayl | Asli | O'yindagi nomi |
|---|---|---|
| `sedan_compact.glb` | Onix | Sardor |
| `sedan_cobalt.glb` | Cobalt | Qorabek |
| `hatch_compact.glb` | Spark | Oltin |
| `minivan_city.glb` | Damas | Uchqun |
| `sedan_classic13.glb` | Malibu 2013 | Lochin |
| `sedan_premier19.glb` | Malibu 2019 | Toshkent |

- Nomlar kodda allaqachon o'zbekcha (`transportSystem.ts`, `showroomStage.ts`). Old va orqadagi Chevrolet belgilari ilgari olib tashlangan, o'rni bo'sh.
- **Logotiplar tozalandi (2026-12-29):** hamma mashinadagi Chevrolet, Cobalt, Onix, Malibu, Beat yozuvlari va belgilari (kuzov, panjara, rul, disk, ekran) `docs/tools/car-debadge.mjs` bilan olib tashlangan.
- `CREDITS.md`dagi asl nomlar qoladi, chunki litsenziya muallif va manbani ko'rsatishni talab qiladi.
- **Litsenziya:** `HANDOFF.md`da bitta muammoli model aytilgan, `CREDITS.md` bo'yicha esa uchta. Malibu 2019 tijoriy ishlatishga yopiq (CC-BY-NC-SA). Spark va Malibu 2013 esa Sketchfab Standard: ochiq saytda tarqatish uchun muallif Q.SARDOR ruxsati kerak. Modellar qolsa ham, shu ruxsatni so'rab olish kerak.

### 45. Mashina belgilari

- **Fayl:** `public/models/cars/car_badges.glb`
- **Qayerda:** Olti mashinaning old panjarasi va orqa qopqog'i.
- **Kod:** `src/world/carMaterials.ts`, `src/world/transportSystem.ts`, `src/world/showroomStage.ts`, `src/world/streetAndYard.ts`; ulash nuqtalari `src/world/carCatalog.ts`ga qo'shiladi.
- **O'lcham (kenglik x balandlik x chuqurlik):** 1,00 x 0,10 x 0,01 m
- **Chegara:** 3 000 uchburchak, tekstura 512 px

```text
Make a game-ready 3D model for a realistic browser game (three.js).

Emblems and name letters for a fictional Uzbek car maker. All pieces are flat, stand upright facing the front and lie side by side in a row along X. Every piece is a separate object with its own origin at the centre of its back face.
1. "emblem": the maker's badge, 0.11 m wide and 0.075 m high, 6 mm thick: an upright oval chrome ring with a stylised eight-petal Uzbek geometric star in the middle on dark blue enamel. It must not look like any real car brand: no cross or bow-tie shape, no rings side by side, no lion, no letter.
2. Six name badges in raised chrome capitals, 0.022 m high, 3 mm thick, slightly italic, one object each: "name_sardor" = SARDOR, "name_qorabek" = QORABEK, "name_oltin" = OLTIN, "name_uchqun" = UCHQUN, "name_lochin" = LOCHIN, "name_toshkent" = TOSHKENT. Check the spelling of each one. Make the letters from Blender text objects with a small bevel, converted to mesh.
Two materials only: "chrome" and "enamel".

Technical rules, follow all of them:
- Work in Blender 4.2 or newer. If you control Blender directly, build it there and show me renders from the front, the side and a three-quarter view. If not, give me one complete Python (bpy) script that I run in the Scripting tab: it starts from an empty scene, needs no add-ons and saves the file next to the .blend file.
- Units are metres, all transforms applied. Final size: X (width) 1.00, Y (depth) 0.01, Z (height) 0.10. In Blender Z is up and the front faces -Y.
- Origin: middle of the row; every object also has its own origin at the centre of its back face.
- At most 3,000 triangles in total and 2 materials. Bevel the edges that catch light, use smooth shading with clean normals, delete faces nobody can see.
- Realistic PBR, not cartoon. Principled BSDF with image textures of at most 512 x 512 px: base colour, roughness and metallic, normal. Procedural nodes are lost in GLB, so bake them to images and pack the images into the file. Clean UVs without overlaps where the texture has unique detail.
- No real brands or logos. No lights, cameras or ground plane in the export.
- Export as glTF Binary, +Y up, modifiers applied, without Draco compression. File name: car_badges.glb
- At the end print the size, triangle count, materials and object names. If anything is over the limit, fix it before you finish.
```

## 8. Yasash shart emas

- **Koridordagi sharpa va hovlidagi odam** (`figure`, `yardFigure`): hozir kapsula va shardan. Yangi model emas, mavjud Rocketbox avatarini qora siluet qilib ishlataman.
- **202-xona partalari va stullari:** `classroomFurniture.ts`dagi sinf mebeli ulandi (2026-12-29).
- **Kuler, radiator, o't o'chirgich, gul, deraza, zal jihozlari, kompyuterlar, hojatxona:** kodda yetarlicha batafsil.
- **Musiqa qutichasi:** faqat ovozi eshitiladi, o'zi ko'rinmaydi.

## 9. Modellar kelgach kodda qilinadigan ish

1. Hikoya uchun umumiy GLB yuklagich. Model yuklanguncha yoki yuklanmasa, hozirgi kod varianti turadi.
2. `corridorModule.ts`dagi `bakeStatic()` qo'zg'almas buyumlarni bitta meshga birlashtiradi. Yangi modellar undan keyin qo'shiladi yoki `keep` ro'yxatiga kiritiladi.
3. O'yin chizadigan betlar uchun tekstura yo'nalishi (`flipY = false`) to'g'rilanadi.
4. Telefon galereyasidagi rasmlar (`shelfThumb`, `scarfThumb` va boshqalar) yangi modellar ko'rinishiga moslanadi.
5. `/models/story/` fayllari faqat yashirin yo'l ochilganda yuklanadi, ochiq saytda hikoyaga ishora chiqmaydi.
