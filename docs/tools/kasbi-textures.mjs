// node docs/tools/kasbi-textures.mjs <folder of NN.png from kasbi-textures.py> <out.ktx2>   (BASISU=path to basisu)
// One ETC1S texture array with mipmaps; rows are stored upside down like the other surface textures.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [, , dir, out] = process.argv;
const files = fs.readdirSync(dir).filter((f) => /^\d\d\.png$/.test(f)).sort().flatMap((f) => ['-file', `${dir}/${f}`]);
execFileSync(process.env.BASISU ?? 'basisu', ['-ktx2', '-tex_type', '2darray', '-mipmap', '-y_flip', '-q', '230', '-max_endpoints', '16128', ...files, '-output_file', out], { stdio: ['ignore', 'pipe', 'inherit'] });
console.log(out, Math.round(fs.statSync(out).size / 1024), 'KB');
