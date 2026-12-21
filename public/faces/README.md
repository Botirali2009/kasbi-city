# Sinfdoshlar yuzi (8-bosqich)

Bu papka faqat rozilik bergan sinfdoshlarning tayyor 3D boshi (`head.glb`) yoki yuz teksturasi (`face.webp`) uchun mo'ljallangan.

## Maxfiylik qoidalari
- Faqat sinfdoshning o'zi va ota-onasi roziligi bilan qo'shiladi.
- Asl suratlar (old/yon rasmlar) hech qachon loyihaga yuklanmaydi.
- To'liq ism-familiya yozilmaydi: faqat qisqa taxallus (`alias`) yoki `id` ishlatiladi.
- Istalgan odam so'rasa, `src/sim/faces.ts` dagi yozuvni o'chirish (yoki `enabled: false` qilish) va shu yerda tegishli papkani o'chirish kifoya — NPC darhol oddiy tasodifiy yuz bilan chiqadi.

## Papka tuzilmasi
```text
public/faces/
  sinfdosh-1/
    head.glb    (ixtiyoriy: 3 000–5 000 uchburchak, yuz +Z tomonga qaratilgan)
    face.webp   (ixtiyoriy: 512×512 px, Low sifat uchun 256×256 px tavsiya etiladi)
```

## Ulash tartibi
1. Tayyor `head.glb` yoki `face.webp` faylini `public/faces/<id>/` ichiga joylang.
2. `src/sim/faces.ts` dagi `CLASSMATE_FACES` ro'yxatiga qo'shing:
   ```ts
   { id: 'sinfdosh-1', alias: 'Taxallus', role: 'classmate', enabled: true }
   ```
3. `role: 'classmate'` — 101-xona sinfdoshlari (4–8-NPC) orasidan takrorlanmas bitta o'quvchiga biriktiriladi.
4. `role: 'student'` — 201-xona o'quvchilari (9–13-NPC) orasidan bitta o'quvchiga biriktiriladi.

## Optimizatsiya
- `head.glb` bo'lsa, NPC ning oddiy boshi yashiriladi va yaqin masofada (`Low`: 16 m gacha, `Medium/High`: 24 m gacha) maxsus bosh ko'rsatiladi; uzoqda oddiy boshga qaytadi.
- Fayl topilmasa yoki `enabled: false` bo'lsa, xato chiqmasdan oddiy yuz ishlatiladi.
