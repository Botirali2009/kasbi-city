# Dilnoza: the character used in the game

Source: `full.glb` (Astra, static A-pose, 13 meshes, 12.7 MB; kept by the author, not in git). Output: `public/models/story/dilnoza.glb`.
Put `full.glb` and `dilnoza_ref.glb` (made by `../1-reference.mjs`) in one folder with the scripts and run there:

`refrig.mjs, ex0.mjs, tx.mjs, bw.mjs` (dumps; `ex0` and `mouth.py` also need `faceuv.json`, the face's TEXCOORD_0 as a flat array) →
`mouth.py, brows.py, health.py` → `fix.mjs` (neck, mouth, brows, skin, build) → `hd.mjs`, `hair.py`, `hair.mjs` (new hair locks, sweater folds) → `ex.mjs` → `rig.py` (joints fitted to her body, weights) →
`asm.mjs` (Bip01 skeleton + clips) → `pack.mjs` (6 draw calls, WebP, meshopt).
