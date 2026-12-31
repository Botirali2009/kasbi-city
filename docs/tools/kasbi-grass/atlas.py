"""Shrinks the baked grass pictures: spreads leaf colour under the cut-out edges and keeps the alpha crisp.
  python3 grass-atlas.py big.png grass.png"""
import sys, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(float) / 255
a = im[..., 3:]; rgb = im[..., :3] * 1.0
def half(x): return (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4
p, w = half(rgb * a), half(a)
out = np.zeros_like(p); left = np.ones(w.shape[:2], bool); q, k = p.copy(), w.copy()
up = lambda x, n: x.repeat(n, 0).repeat(n, 1)
n = 1
while left.any() and min(q.shape[:2]) >= 1:
    c = up(q / np.maximum(k, 1e-6), n); ok = left & (up(k, n)[..., 0] > 1e-4); out[ok] = c[ok]; left &= ~ok
    if min(q.shape[:2]) < 2: break
    q, k, n = half(q), half(k), n * 2
out = np.clip(out, 0, 1) ** .82
al = np.clip(w * 1.9, 0, 1)
Image.fromarray((np.concatenate([out, al], 2) * 255).round().astype('uint8')).save(sys.argv[2])
