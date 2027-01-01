"""Graduates' dress, step 3: python 3-textures.py <work dir with student_f1_cf001_body_*.png> <GreatVibes-Regular.ttf (OFL, Google Fonts)>

One 1024 px picture set for every piece: uniform_base.png, uniform_orm.png, uniform_normal.png.
Folds of the blouse come from the normal map of the original T-shirt, which lies on the same chart.
"""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, zoom

W, SCRIPT = sys.argv[1:3]
BOLD = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
REG = json.load(open(__file__.rsplit('/', 1)[0] + '/regions.json'))
rng = np.random.default_rng(11)
N = 1024
C, R, M, A = np.full((N, N, 3), 0.5), np.full((N, N), 0.8), np.zeros((N, N)), np.ones((N, N))
NX, NY = np.zeros((N, N)), np.zeros((N, N))
hexc = lambda s: (np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255)
NAVY, WINE, WHITE, CREAM = hexc('1c2439'), hexc('74182b'), hexc('f5f5f3'), hexc('ede3cf')


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def noise(h, w, s):
    n = blur(rng.random((h, w)), s, mode='wrap')
    return (n - n.mean()) / n.std()


def draw(w, h, f, k=4):
    im = Image.new('L', (w * k, h * k), 0)
    f(ImageDraw.Draw(im), k)
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


def put(name, c, r, hg, m=0.0, k=0.5, extra=None, a=1.0):
    x, y, w, h = REG[name]
    s = np.s_[y:y + h, x:x + w]
    C[s], R[s], M[s], A[s] = c, r, m, a
    gy, gx = np.gradient(blur(hg, 0.5) if np.ndim(hg) else np.zeros((h, w)))
    NX[s], NY[s] = -gx * k, gy * k
    if extra is not None:
        NX[s] += extra[0]; NY[s] += extra[1]


def grid(name):
    x, y, w, h = REG[name]
    return (*np.mgrid[0:h, 0:w].astype(float), w, h)


def cloth(h, w, col, fine=0.05, cloud=0.03):
    yy, xx = np.mgrid[0:h, 0:w]
    k = 1 + fine * np.sin((xx + yy) * 2 * np.pi / 3.3) + (0.010 * noise(h, w, 0.6) if col.mean() > 0.5 else 0) + cloud * noise(h, w, 22)
    return col * k[..., None], k


old_n = np.asarray(Image.open(f'{W}/student_f1_cf001_body_normalMap.png').convert('RGB'), float) / 255 * 2 - 1


def folds(name, u0, u1, v0, v1, gain):
    """The original shirt's folds under this part of the chart."""
    _, _, w, h = REG[name]
    a = old_n[int(v0 * N):int(v1 * N), int(u0 * N):int(u1 * N)]
    a = np.stack([zoom(blur(a[..., i], 0.8), (h / a.shape[0], w / a.shape[1]), order=1)[:h, :w] for i in (0, 1)])
    a -= blur(a, (0, 40, 40))
    lit = np.clip(1 + (a[1] * 0.5 + abs(a).sum(0) * -0.28) * gain, 0.6, 1.15)
    return a * gain, lit


def stitch(d, along, step=8.0):
    return (1 - smooth(abs(d), 0.4, 1.3)) * smooth(np.sin(along * 2 * np.pi / step), -0.4, 0.1)


# chart regions: x 0..w is s -1..1; front y is v 0.385..0.755, back y is v 0.05..0.41
for name, col in (('blouse_f', WHITE), ('blouse_b', WHITE)):
    yy, xx, w, h = grid(name)
    front = name.endswith('f')
    fo, lit = folds(name, 0.369, 0.631, 0.385 if front else 0.05, 0.755 if front else 0.41, 0.85 if col is WHITE else 0.6)
    c, k = cloth(h, w, col, 0.012 if col is WHITE else 0.05)
    hg = k * (1.5 if col is WHITE else 4)
    mid = xx - w / 2 + 0.5
    if col is WHITE:
        lit = 1 - (1 - lit) * 0.75
        if front:  # hidden placket, a strip of lace and pin tucks on both sides
            pl = abs(mid) - 9
            c = c * (1 - 0.10 * np.exp(-(np.clip(pl, 0, 99) / 2.0)) * (pl > -0.5))[..., None]
            hg = hg + 3 * (1 - smooth(pl, -1, 1))
            e = abs(mid) - 62
            on = 1 - smooth(abs(e), 6.5, 7.5)
            hole = np.exp(-(np.sin(yy * np.pi / 9) / 0.5) ** 2) * np.exp(-(e / 3.0) ** 2)
            c = c * (1 - 0.05 * on - 0.26 * on * hole - 0.16 * np.exp(-((abs(e) - 7) / 1.1) ** 2))[..., None]
            hg = hg + 3 * on * (1 - hole)
            for q in (40, 48, 76, 84):
                e = (abs(mid) - q)
                c = c * (1 - 0.10 * np.exp(-(e / 1.3) ** 2))[..., None]
                hg = hg + 2.5 * np.exp(-((e + 2.0) / 2.0) ** 2)
        put(name, np.clip(c * lit[..., None], 0, 1), 0.52, hg, k=0.35, extra=fo)
# sleeve: gathers at the shoulder and above the cuff, soft folds at the elbow
yy, xx, w, h = grid('sleeve')
c, k = cloth(h, w, WHITE, 0.012)
u, v = xx / w, yy / h
ga = np.sin(u * 2 * np.pi * 21 + 1.6 * np.sin(u * 2 * np.pi * 3)) * 0.6 + np.sin(u * 2 * np.pi * 34 + 2) * 0.4
hg = 7 * ga * (0.55 * np.exp(-v / 0.055) + np.exp(-(1 - v) / 0.10))
fold = np.zeros((h, w))
for _ in range(26):
    cy, cx, a, l, s = rng.normal(0.52, 0.17), rng.random(), rng.normal(0, 0.28), rng.uniform(0.08, 0.2), rng.uniform(4, 7)
    dx = (u - cx + 0.5) % 1 - 0.5
    p, q = dx * np.cos(a) + (v - cy) * 0.9 * np.sin(a), (-dx * np.sin(a) + (v - cy) * 0.9 * np.cos(a)) * h
    fold += np.exp(-(p / l) ** 2) * np.exp(-(q / s) ** 2)
hg = hg + 2.0 * fold
gy, gx = np.gradient(blur(hg, 1.2))
c = c * np.clip(1 - 0.10 * np.clip(-gy * 1.6 + abs(gx) * 0.8, -0.2, 2), 0.72, 1.04)[..., None]
# thin cloth: the arm shows through a little where it lies close
HAND = np.asarray(Image.open(f'{W}/student_f1_cf001_body_map.png').convert('RGB').crop((0, 0, int(0.205 * N), int(0.2 * N))), float).reshape(-1, 3) / 255
SKIN = np.median(HAND[HAND.sum(1) > 1.4], 0)
thin = 0.17 * smooth(v, 0.10, 0.22) * (1 - smooth(v, 0.80, 0.92)) * (1 - 0.55 * np.clip(fold, 0, 1)) * (0.8 + 0.2 * np.sin(u * 2 * np.pi * 2 + 1))
c = mix(c, SKIN, thin)
put('sleeve', np.clip(c, 0, 1), 0.50, hg + k, k=0.40)
# cuff and collar with a narrow lace edge
yy, xx, w, h = grid('cuff')
c, k = cloth(h, w, WHITE, 0.012)
s = stitch(yy - 9, xx) + stitch(yy - h + 10, xx)
btn = np.hypot(xx - w * 0.30, yy - h / 2)
slit = np.exp(-((xx - w * 0.30 - 12) / 1.2) ** 2)
c = c * (1 - 0.14 * s - 0.3 * slit - 0.35 * np.exp(-((btn - 9) / 1.4) ** 2))[..., None]
put('cuff', c, 0.74 - 0.4 * (btn < 8), k + s * 2 + 6 * (1 - smooth(btn, 6, 9)) - 3 * slit, k=0.4)
yy, xx, w, h = grid('neck')
c, k = cloth(h, w, WHITE, 0.012)
s = stitch(yy - h * 0.12, xx) + stitch(yy - h * 0.86, xx)
put('neck', c * (1 - 0.10 * s)[..., None], 0.74, k + 2 * s, k=0.4)
# frill: gathers from the seam, scalloped lace along the free edge
yy, xx, w, h = grid('lace')
c, k = cloth(h, w, WHITE, 0.012)
ga = np.sin(xx * 2 * np.pi / 11 + 1.5 * np.sin(xx / 17)) * (1 - 0.7 * yy / h)
e = h - 1 - yy
on = 1 - smooth(e, 58, 61)
hole = np.exp(-(np.sin(xx * np.pi / 8) / 0.5) ** 2) * (np.exp(-((e - 14) / 5) ** 2) + np.exp(-((e - 42) / 7) ** 2))
c = c * (1 - 0.10 * np.clip(ga, 0, 1) - 0.30 * on * hole - 0.12 * np.exp(-((e - 60) / 1.5) ** 2))[..., None]
edge = e - 7 * abs(np.sin(xx * np.pi / 22))  # scalloped
put('lace', np.clip(c, 0, 1), 0.60, k + 4 * ga + 3 * on * (1 - hole), k=0.35, a=np.minimum(smooth(edge, 0, 1.5), 1 - on * smooth(hole, 0.55, 0.8)))

# sash: burgundy satin with gold borders; the words run from the shoulder down to the hip, tops of the letters to the neck
GOLD, SATIN = hexc('d9ad55'), hexc('76101f')


def text(im, k, s, font, size, x, y, sx=1.0):
    """One line of gilded script, centred, stretched sideways by sx."""
    f = ImageFont.truetype(font, int(size * k))
    b = f.getbbox(s)
    t = Image.new('L', (b[2] - b[0] + 8 * k, b[3] - b[1] + 8 * k), 0)
    ImageDraw.Draw(t).text((4 * k - b[0], 4 * k - b[1]), s, 255, font=f)
    t = t.resize((max(1, int(t.width * sx)), t.height), Image.LANCZOS)
    im.paste(255, (int(x * k - t.width / 2), int(y * k - t.height / 2)), t)


def satin(L, wd, words):
    yy, xx = np.mgrid[0:wd, 0:L].astype(float)
    k = 3
    im = Image.new('L', (L * k, wd * k), 0)
    if words:
        text(im, k, 'Bitiruvchi', SCRIPT, 96, 385, wd / 2 + 1, 1.40)
        text(im, k, '2026', SCRIPT, 70, 735, wd / 2, 1.40)
        dr = ImageDraw.Draw(im)  # a small laurel by the shoulder
        for sg in (-1, 1):
            for q in range(7):
                a = np.radians(200 - q * 24) * 1.0
                cx, cy = 112 + 26 * 1.2 * np.cos(a) * 1.0, wd / 2 + sg * 24 * abs(np.sin(a))
                dr.ellipse([(cx - 5) * k, (cy - 3) * k, (cx + 5) * k, (cy + 3) * k], fill=255)
        text(im, k, '11', SCRIPT, 34, 112, wd / 2, 1.2)
    g = np.asarray(im.resize((L, wd), Image.LANCZOS), float) / 255
    d = np.minimum(yy, wd - 1 - yy)
    g = np.maximum(g, np.exp(-((d - 7) / 1.5) ** 4))
    g = np.maximum(g, (1 - smooth(np.hypot((xx % 13) - 6.5, d - 13), 2.0, 3.0)) * 0.9)
    sheen = 1 + 0.10 * np.sin(xx / 71 + 0.8 * np.sin(yy / 40)) + 0.05 * np.sin(xx / 23 + yy / 30) + 0.02 * np.sin(yy * 2 * np.pi / 2.7)
    c = mix(SATIN * sheen[..., None], GOLD * (1 + 0.06 * noise(wd, L, 3))[..., None], g)
    return c, 0.30 - 0.02 * g, g * 0.85, 3 * g + 1.2 * np.sin(xx / 71)


for name, words in (('sash', True), ('sash_b', False)):
    _, _, w, h = REG[name]
    c, r_, m_, hg = satin(h, w, words)
    turn = lambda a: np.rot90(a, -1)
    put(name, np.clip(turn(c), 0, 1), turn(r_), turn(hg), m=turn(m_), k=0.3)
# pin: the year cut out of gold, a ribbon with the word under it, laurel on both sides
yy, xx, w, h = grid('pin')
k = 4
im, rib, ink = (Image.new('L', (w * k, h * k), 0) for _ in range(3))
text(im, k, '2026', BOLD, 104, w / 2, 62, 1.02)
d = ImageDraw.Draw(im)
for sg in (-1, 1):
    for q in range(8):
        a = np.radians(-62 + q * 17)
        cx, cy = w / 2 + sg * 128 * np.cos(a), 78 - 62 * np.sin(a)
        d.ellipse([(cx - 9) * k, (cy - 6) * k, (cx + 9) * k, (cy + 6) * k], fill=255)
d.rectangle([70 * k, 96 * k, 230 * k, 118 * k], fill=255)
b = [(14 + i * 272 / 40, 112 + 13 * np.sin(np.pi * i / 40)) for i in range(41)]
poly = [(x * k, y * k) for x, y in b] + [(x * k, (y + 42) * k) for x, y in b[::-1]]
ImageDraw.Draw(rib).polygon(poly, fill=255)
text(ink, k, 'BITIRUVCHI', BOLD, 31, w / 2, 145, 1.10)
im, rib, ink = (np.asarray(q.resize((w, h), Image.LANCZOS), float) / 255 for q in (im, rib, ink))
al = np.maximum(im, rib)
inner = blur(al, 2.0)
c = GOLD * (0.80 + 0.35 * smooth(inner, 0.5, 1.0))[..., None]
c = c * (1 - 0.35 * (blur(rib, 1.5) - rib).clip(0, 1) * 2)[..., None]
c = mix(c, hexc('5b1020'), ink * 0.95)
put('pin', np.clip(c, 0, 1), 0.28, 7 * blur(al, 1.5) + 4 * blur(rib, 1.0) - 3 * ink, m=0.8 * (1 - ink), k=0.4, a=al)
yy, xx, w, h = grid('gold2')
br = np.sin((xx + 2 * abs(yy - h / 2)) * 2 * np.pi / 7)
c = GOLD * (1 + 0.16 * br)[..., None]
red = (1 - smooth(abs(xx - w / 2), 9, 11)) * 0
put('gold2', np.clip(c, 0, 1), 0.36, 3 * br, m=0.85, k=0.4)

# skirt: smooth black crepe
SUIT = hexc('18181b')
yy, xx, w, h = grid('plaid')
soft = noise(h, w, 16) * 0.05 + 0.05 * np.sin(xx / w * 2 * np.pi * 2.2 + 0.6 * np.sin(yy / 90)) * smooth(yy, 120, 420)
hemd = h - 1 - yy
s = stitch(hemd - 22, xx) * 0.5
c = SUIT * ((1 + soft + 0.03 * noise(h, w, 0.7)) * (1 - 0.4 * np.exp(-hemd / 2.0)))[..., None]
put('plaid', np.clip(c, 0, 1), 0.70, noise(h, w, 0.8) * 0.6 - 1.2 * s, k=0.3)
yy, xx, w, h = grid('band')
c, k = cloth(h, w, SUIT * 0.96, 0.05)
s = stitch(yy - 4, xx) + stitch(yy - h + 5, xx)
put('band', mix(c, SUIT * 1.35, s * 0.5), 0.88, k * 4 + 2 * s, k=0.35)
# legs: skin like her hands, dark shorts above the knee
yy, xx, w, h = grid('leg')
knee = np.exp(-((yy / h - 0.32) / 0.05) ** 2) * np.exp(-((abs(xx / w - 0.5) - 0.5) / 0.10) ** 2)
c = SKIN * (1 + 0.015 * noise(h, w, 9) + 0.01 * noise(h, w, 1))[..., None] * (1 - knee[..., None] * np.array([0.03, 0.08, 0.09]))
c = mix(c, SUIT, 1 - smooth(yy / h, 0.205, 0.215))
put('leg', np.clip(c, 0, 1), 0.60, noise(h, w, 1.2) * 0.3, k=0.2)
yy, xx, w, h = grid('shoe')
n = noise(h, w, 1.1)
c = np.ones((h, w, 3)) * hexc('17171b') * (1 + 0.08 * n + 0.12 * noise(h, w, 9))[..., None]
put('shoe', c, np.clip(0.27 + 0.03 * n + 0.05 * noise(h, w, 8), 0.15, 0.5), n * 0.5, k=0.3)
yy, xx, w, h = grid('strap')
s = stitch(yy - 3, xx, 6) + stitch(yy - h + 4, xx, 6)
put('strap', mix(np.ones((h, w, 3)) * hexc('17171b'), hexc('4c4c55'), s * 0.7), 0.32, s * 2, k=0.3)
yy, xx, w, h = grid('sole')
put('sole', np.ones((h, w, 3)) * hexc('101013') * (1 + 0.06 * noise(h, w, 1))[..., None], 0.7, -3 * np.exp(-((yy - 7) / 1.2) ** 2), k=0.4)
for name, col, m, r in (('gold', 'cda352', 0.9, 0.3), ('pearl', 'eceae4', 0.0, 0.25)):
    yy, xx, w, h = grid(name)
    q = np.hypot(xx - w / 2 + 0.5, yy - h / 2 + 0.5)
    an = np.arctan2(yy - h / 2 + 0.5, xx - w / 2 + 0.5)
    c = np.ones((h, w, 3)) * hexc(col)
    if name == 'gold':  # a small eight-petalled flower stamped into the button
        hg = 4 * np.exp(-((q - 16) / 1.4) ** 2) + 5 * (1 - smooth(q, 9 + 2.6 * np.cos(an * 8), 10.5 + 2.6 * np.cos(an * 8))) - 4 * np.exp(-(q / 2.4) ** 2)
        c = c * (0.72 + 0.075 * np.clip(hg, 0, 5))[..., None]
    else:
        hs = sum(np.exp(-(((xx - w / 2 + 0.5 - a) ** 2 + (yy - h / 2 + 0.5 - b) ** 2) / 4.0)) for a in (-4, 4) for b in (-4, 4))
        hg = 3 * np.exp(-((q - 15) / 2) ** 2) - 4 * hs
        c = c * (1 - 0.75 * np.clip(hs, 0, 1))[..., None]
    put(name, c, r, hg, m, k=0.35)
# her own hands
_, _, w, h = REG['hand']
skin = Image.open(f'{W}/student_f1_cf001_body_map.png').convert('RGB')
x, y = REG['hand'][:2]
C[y:y + h, x:x + w] = np.asarray(skin.crop((0, 0, int(0.205 * N), int(0.26 * N))).resize((w, h), Image.LANCZOS), float) / 255
R[y:y + h, x:x + w] = 0.62

save = lambda a, f: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(f'{W}/{f}.png')
save(np.dstack([C, A]), 'uniform_base')
save(np.stack([np.ones((N, N)), R, M], -1), 'uniform_orm')
n = np.stack([NX, NY, np.ones((N, N))], -1)
n /= np.linalg.norm(n, axis=2, keepdims=True)
save(n * 0.5 + 0.5, 'uniform_normal')
