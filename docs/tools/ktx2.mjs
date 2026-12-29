// KTX2 (ETC1S) encoding shared by the texture and people pipelines.
// Needs sharp and the native encoder from the npm package "basisu" (BASISU=path to its bin/linux/x64_sse/basisu).
// UASTC normal maps were tried and rejected: 4.6 MB for one 2k map against 0.8 MB here.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
export async function toKtx2(input, { size, srgb, normal = false, flip = false, quality = 192 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ktx2-'));
  try {
    let img = sharp(input);
    if (flip) img = img.flip();
    await img.resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toFile(`${dir}/in.png`);
    execFileSync(process.env.BASISU ?? 'basisu', ['-ktx2', '-mipmap', '-q', String(quality), ...(srgb ? [] : ['-linear', '-mip_linear']), ...(normal ? ['-no_selector_rdo', '-no_endpoint_rdo'] : []), '-file', `${dir}/in.png`, '-output_file', `${dir}/out.ktx2`], { stdio: 'pipe' });
    return fs.readFileSync(`${dir}/out.ktx2`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
