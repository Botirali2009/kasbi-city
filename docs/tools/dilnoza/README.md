# Dilnoza: tana va maktab formasi

`dilnoza_body_A/B/C.glb`: boshsiz tana, uch xil kiyimda (A ko'k, B kulrang-to'q qizil, C krem-ko'k), 80 ta suyak, f_idle / f_walk / f_talk.
Yelka eni UpperArm suyagini 0,80 ga qisqartirib toraytirilgan (4- va 5-skriptda bir xil bo'lsin).
Asos: student_f1 (Rocketbox, MIT) yenglari va qo'llari; jilet, yubka, yoqa, bant, kolgotki va tufli shu yerda yasalgan.

Qayta yasash: skriptlar 1 dan 5 gacha ketma-ket, bitta ishchi papkada (fayl yo'llari shu papkaga nisbatan;
Python: numpy, scipy, scikit-image, trimesh, bpy). `node 5-assemble.mjs nohead A chiqish.glb` boshsiz variantni beradi.
Keyingi qadam: V1 boshni Bip01_Head / Neck / Spine2 ga ulash, siqish, `createDilnoza()`.
