// Surface textures: node docs/tools/texture-pipeline.mjs <textures dir> [folder ...]
// Reads <channel>_2k.webp and writes <channel>_{2k,1k,512}.ktx2 next to it. Images are stored upside down
// because compressed textures cannot be flipped on upload the way three.js flips webp ones.
import fs from 'node:fs';
import path from 'node:path';
import { toKtx2 } from './ktx2.mjs';
const [, , root, ...only] = process.argv;
for (const dir of only.length ? only : fs.readdirSync(root)) {
  for (const file of fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('_2k.webp'))) {
    const ch = file.replace('_2k.webp', '');
    const src = fs.readFileSync(path.join(root, dir, file));
    for (const [name, size] of [['2k', 2048], ['1k', 1024], ['512', 512]]) {
      const out = await toKtx2(src, { size, srgb: ch === 'albedo', normal: ch === 'normal', flip: true });
      fs.writeFileSync(path.join(root, dir, `${ch}_${name}.ktx2`), out);
      console.log(dir, ch, name, Math.round(out.length / 1024), 'KB');
    }
  }
}
