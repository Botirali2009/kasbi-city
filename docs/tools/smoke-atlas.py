"""Packs 16 smoke puffs into one 4x4 atlas for src/world/tyreSmoke.ts: RG = surface direction, B = thickness detail, A = density.
python3 -I docs/tools/smoke-atlas.py "<Kenney White puff folder>" public/textures/fx/smoke.webp   (needs Pillow, numpy)"""
import glob, sys
import numpy as np
from PIL import Image, ImageFilter
CELL = 192
out = np.zeros((CELL * 4, CELL * 4, 4), np.uint8)
for i, f in enumerate(sorted(glob.glob(sys.argv[1] + '/*.png'))[:16]):
    im = Image.open(f).convert('RGBA')
    k = (CELL - 12) / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL), (255, 255, 255, 0))
    cell.paste(im, ((CELL - im.width) // 2, (CELL - im.height) // 2))
    a = cell.getchannel('A')
    blur = lambda r: np.asarray(a.filter(ImageFilter.GaussianBlur(r)), float) / 255
    lum = np.asarray(cell.convert('L').filter(ImageFilter.GaussianBlur(1.5)), float) / 255
    al = np.asarray(a, float) / 255
    lo, hi = np.percentile(lum[al > 0.9], [2, 98])
    detail = np.clip((lum - lo) / (hi - lo), 0, 1)
    height = blur(14) * 30 + blur(5) * 9 + detail * al * 7
    gy, gx = np.gradient(height)
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    cy, cx = (i // 4) * CELL, (i % 4) * CELL
    out[cy:cy + CELL, cx:cx + CELL] = np.dstack([n[..., 0] * 127 + 128, n[..., 1] * 127 + 128, detail * 255, al * 255]).clip(0, 255)
Image.fromarray(out).save(sys.argv[2], quality=82, alpha_quality=85, method=6, exact=True)
