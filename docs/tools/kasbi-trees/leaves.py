"""Leaf, bark and far pictures for the town trees: python3 leaves.py <ez-tree/src/lib/assets>, run in the folder with far0..2.png from bake.mjs."""
import sys, cv2, numpy as np
from PIL import Image
A = sys.argv[1]

def green(a):  # the aspen of the set is yellow in autumn; here poplars are green
    l = (a[..., :3] @ np.array([.4, .5, .1])) / 255
    o = a.copy(); o[..., :3] = np.clip(l[..., None] * np.array([.46, .68, .22]) * 255 * 1.15, 0, 255); return o

def bleed(a):  # leaf colour spreads under the transparent part, so far mip levels get no dark rim
    a = a.astype(np.float32); m = a[..., 3] / 255; c = a[..., :3] * m[..., None]
    acc = np.zeros_like(c); w = np.zeros_like(m)
    for r in (2, 6, 18, 60):
        cc = cv2.GaussianBlur(c, (0, 0), r); mm = cv2.GaussianBlur(m, (0, 0), r)
        t = np.clip(mm * 50, 0, 1) * (1 - np.clip(w, 0, 1)); acc += cc / np.maximum(mm, 1e-4)[..., None] * t[..., None]; w += t
    acc = np.where(w[..., None] > .5, acc / np.maximum(w, 1e-3)[..., None], [70, 95, 40])
    a[..., :3] = np.where(m[..., None] > .95, a[..., :3], acc)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

for k, n in enumerate(['ash', 'aspen', 'oak']):
    a = np.asarray(Image.open(f'{A}/leaves/{n}_color.png').convert('RGBA').resize((512, 512), Image.LANCZOS)).astype(np.float32)
    bleed(green(a) if n == 'aspen' else a).save(f'leaf{k}.png')
for k, n in enumerate(['oak', 'willow']):
    Image.open(f'{A}/bark/{n}_color_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'bark{k}.png')
atlas = Image.new('RGBA', (1024, 512))
for i in range(3):
    a = np.asarray(Image.open(f'far{i}.png').convert('RGBA')).astype(np.float32)
    if i == 1: a = np.where((a[..., 0] - a[..., 2] > 40)[..., None], green(a), a)
    atlas.paste(Image.fromarray(a.astype(np.uint8)).resize((256, 512), Image.LANCZOS), (i * 256, 0))
bleed(np.asarray(atlas)).save('far.png')
