"""Colour atlas of the market goods (8 x 4 cells of 256 px): python3 market-atlas.py <folder of Poly Haven models, 1k gltf> <out.png>
Photographed skins: polyhaven.com, CC0. The rest is drawn here."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, OUT = sys.argv[1:3]
C = 256
rng = np.random.default_rng(8)
atlas = Image.new('RGB', (8 * C, 4 * C), (128, 128, 128))
NAMES = ['apple', 'pomegranate', 'lemon', 'pear', 'onion', 'potato', 'orange', 'tomato', 'cucumber', 'carrot', 'watermelon', 'melon', 'non', 'wood', 'sack', 'grain',
         'box', 'white', 'chair', 'brass', 'aircon', 'apple2', 'grape', 'lamp', 'pcrate', 'pepper', 'herb', 'egg']


def put(name, im):
    k = NAMES.index(name)
    atlas.paste(im.convert('RGB').resize((C, C), Image.LANCZOS), (k % 8 * C, k // 8 * C))


def skin(n, f=None): return np.asarray(Image.open(f'{SRC}/{n}/textures/{f or n + "_diff"}_1k.jpg').convert('RGB')).astype(np.float32) / 255


def paint(a, dark, light, contrast=1.0, keep=0.0):
    """The same skin in another colour: brightness goes from `dark` to `light`."""
    l = a @ np.array([.3, .59, .11], np.float32)
    lo, hi = np.percentile(l, 3), np.percentile(l, 97)
    t = np.clip(.5 + ((l - lo) / (hi - lo + 1e-3) - .5) * contrast, 0, 1)[..., None]
    o = np.array(dark) * (1 - t) + np.array(light) * t
    return pic(o * (1 - keep) + a * keep)


PROFILES = {}


def bake(n):
    """The skin of a scanned fruit unrolled around its height, and its outline: a seamless texture for a light round model."""
    if n in PROFILES: return PROFILES[n][1]
    g = json.load(open(f'{SRC}/{n}/{n}.gltf')); buf = np.fromfile(f'{SRC}/{n}/' + g['buffers'][0]['uri'], np.uint8)
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        t, w = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return buf[o:o + a['count'] * w * t().itemsize].view(t).reshape(-1, w)
    pr = g['meshes'][0]['primitives'][0]; P, T, I = acc(pr['attributes']['POSITION']).copy(), acc(pr['attributes']['TEXCOORD_0']), acc(pr['indices']).reshape(-1, 3).astype(int)
    img = skin(n, [p for p in os.listdir(f'{SRC}/{n}/textures') if 'diff' in p][0].replace('_1k.jpg', '')); P -= (P.max(0) + P.min(0)) / 2; H = P[:, 1].max()
    k = np.repeat(np.arange(len(I)), 60); u = np.sort(rng.random((len(k), 2)), 1); w = np.stack([u[:, 0], u[:, 1] - u[:, 0], 1 - u[:, 1]], 1)[..., None]
    p = (P[I[k]] * w).sum(1); t = (T[I[k]] * w).sum(1) % 1; col = img[(t[:, 1] * 1023).astype(int), (t[:, 0] * 1023).astype(int)]
    r = np.hypot(p[:, 0], p[:, 2]); lat = np.arctan2(p[:, 1] / H, r / r.max()) / math.pi + .5; lon = np.arctan2(p[:, 0], p[:, 2]) / (2 * math.pi) % 1
    i = (np.clip(lat * C, 0, C - 1).astype(int), (lon * C).astype(int) % C); acc_, cnt = np.zeros((C, C, 3)), np.zeros((C, C)); np.add.at(acc_, i, col); np.add.at(cnt, i, 1)
    for s_ in range(9):  # fill the gaps from the neighbours
        e = cnt == 0
        if not e.any(): break
        A = sum(np.roll(acc_, d, x) for d in (-1, 1) for x in (0, 1)); N = sum(np.roll(cnt, d, x) for d in (-1, 1) for x in (0, 1)); acc_[e], cnt[e] = A[e], N[e]
    out = (acc_ / np.maximum(cnt, 1)[..., None]).astype(np.float32); out[cnt == 0] = col.mean(0)
    prof = []
    for j in range(7):
        q = r[np.abs(lat - j / 6) < .05]; y = math.sin((j / 6 - .5) * math.pi) * H; prof.append([float(np.percentile(q, 80)) if len(q) and 0 < j < 6 else .0005, float(y)])
    PROFILES[n] = (prof, out); return out


def pic(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def noise(n, blur): 
    a = np.asarray(Image.fromarray((np.tile(rng.random((n, n)), (3, 3)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)[n:2 * n, n:2 * n]
    return (a - a.mean()) / (a.std() + 1e-6)


put('apple', pic(bake('food_apple_01'))); put('apple2', paint(bake('food_apple_01'), (.42, .55, .12), (.72, .78, .30), .8))
put('pomegranate', pic(bake('food_pomegranate_01'))); put('lemon', pic(bake('lemon'))); put('pear', paint(bake('food_apple_01'), (.60, .50, .12), (.86, .78, .36), .8))
put('onion', pic(bake('yellow_onion'))); put('potato', paint(bake('sweet_potato'), (.42, .30, .17), (.78, .64, .42), .9))
put('orange', paint(bake('food_lime_01'), (.80, .34, .03), (.98, .60, .12), .7)); put('tomato', paint(bake('food_apple_01'), (.62, .05, .03), (.90, .16, .08), .5))
put('cucumber', paint(bake('food_lime_01'), (.07, .19, .05), (.30, .46, .16), .9)); put('pepper', paint(bake('food_apple_01'), (.10, .32, .05), (.36, .58, .12), .5))
y, x = np.mgrid[0:C, 0:C] / C
n1, n2 = noise(C, 3), noise(C, 12)
t = (.5 + .5 * np.sin(y * 90 + n1 * .8))[..., None] * .25 + .1 * n2[..., None]
put('carrot', pic(np.array([.86, .40, .07]) * (1.05 - t)))
s = np.abs(((x * 10 + .10 * np.sin(y * 50) + .07 * n1) % 1) - .5) * 2; s = np.clip((s - .45) / .22, 0, 1)[..., None]
put('watermelon', pic(np.array([.36, .50, .22]) * (1 + .10 * n1[..., None]) * (1 - s) + np.array([.05, .15, .05]) * s))
net = np.clip(np.abs(noise(C, 4)) / .28, 0, 1)[..., None]; rib = (.9 + .1 * np.cos(x * 20 * math.pi))[..., None]
put('melon', pic((np.array([.80, .62, .24]) * net + np.array([.86, .78, .58]) * (1 - net)) * rib))
# Flatbread seen from above: glossy rim, pale stamped middle with sesame
r = np.hypot(x - .5, y - .5) * 2; a = np.arctan2(y - .5, x - .5)
g = np.exp(-((r - .74) / .20) ** 2)[..., None]
b = np.array([.86, .66, .38]) * (1 - g) + np.array([.70, .36, .11]) * g + .035 * n2[..., None] + .02 * n1[..., None]
st = ((np.abs(r - .16) < .018) | (np.abs(r - .30) < .018) | ((r > .16) & (r < .44) & (np.abs(np.sin(a * 8)) < .12)))[..., None]
im = pic(np.where(st, b * .72, b)); d = ImageDraw.Draw(im)
for _ in range(90):
    q, w = rng.random() * 6.28, rng.random() * .46; px, py = C * (.5 + w * math.cos(q) * .9), C * (.5 + w * math.sin(q) * .9); d.ellipse((px - 2, py - 1.4, px + 2, py + 1.4), fill=(246, 228, 184) if rng.random() < .6 else (40, 32, 26))
put('non', im)
put('wood', pic(skin('wooden_crate_01')[:512, :512] * .55 + np.array([.62, .47, .30]) * (.52 + .06 * np.sin(np.mgrid[0:512, 0:512][0] / 5.0)[..., None])))
w = (.5 + .5 * np.sin(x * C * .8) * np.sin(y * C * .8))[..., None]; put('sack', pic(np.array([.82, .78, .68]) * (.80 + .16 * w + .05 * n2[..., None])))
put('grain', pic(np.repeat((.80 + .13 * noise(C, 1.1))[..., None], 3, 2)))
put('box', pic(skin('cardboard_box_01') * 1.1)); put('white', pic(np.repeat((.90 + .015 * n1)[..., None], 3, 2)))
put('chair', pic(skin('plastic_monobloc_chair_01', [p for p in os.listdir(f'{SRC}/plastic_monobloc_chair_01/textures') if 'diff' in p][0].replace('_1k.jpg', ''))))
put('brass', pic(skin('brass_pot_01') * 1.3)); put('aircon', pic(skin('exterior_aircon_unit', 'exterior_aircon_unit_01_diff')))
put('grape', pic(np.array([.24, .10, .24]) * (1 + .25 * n2[..., None]))); put('lamp', pic(skin('hanging_industrial_lamp'))); put('pcrate', pic(skin('plastic_crate_02') * 1.1))
put('herb', pic(np.array([.22, .48, .12]) * (1 + .5 * n1[..., None]))); put('egg', pic(np.array([.93, .84, .72]) * (1 + .02 * n1[..., None])))
atlas.save(OUT)
json.dump({k: v[0] for k, v in PROFILES.items()}, open(OUT.replace('.png', '.json'), 'w'))
