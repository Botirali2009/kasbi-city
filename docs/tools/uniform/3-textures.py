"""Schoolgirls' uniform, step 3: python 3-textures.py <work dir with student_f1_cf001_body_*.png>

One 1024 px picture set for every piece: uniform_base.png, uniform_orm.png, uniform_normal.png.
Folds of the blouse and waistcoat come from the normal map of the original T-shirt, which lies on the same chart.
"""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, zoom

W = sys.argv[1]
REG = json.load(open(__file__.rsplit('/', 1)[0] + '/regions.json'))
rng = np.random.default_rng(11)
N = 1024
C, R, M = np.full((N, N, 3), 0.5), np.full((N, N), 0.8), np.zeros((N, N))
NX, NY = np.zeros((N, N)), np.zeros((N, N))
hexc = lambda s: (np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255)
NAVY, WINE, WHITE, CREAM = hexc('1c2439'), hexc('74182b'), hexc('f1f1ee'), hexc('ede3cf')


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


def put(name, c, r, hg, m=0.0, k=0.5, extra=None):
    x, y, w, h = REG[name]
    s = np.s_[y:y + h, x:x + w]
    C[s], R[s], M[s] = c, r, m
    gy, gx = np.gradient(blur(hg, 0.5) if np.ndim(hg) else np.zeros((h, w)))
    NX[s], NY[s] = -gx * k, gy * k
    if extra is not None:
        NX[s] += extra[0]; NY[s] += extra[1]


def grid(name):
    x, y, w, h = REG[name]
    return (*np.mgrid[0:h, 0:w].astype(float), w, h)


def cloth(h, w, col, fine=0.05, cloud=0.03):
    yy, xx = np.mgrid[0:h, 0:w]
    k = 1 + fine * np.sin((xx + yy) * 2 * np.pi / 3.3) + (0.03 * noise(h, w, 0.6) if col.mean() > 0.5 else 0) + cloud * noise(h, w, 22)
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
for name, col in (('blouse_f', WHITE), ('blouse_b', WHITE), ('vest_f', NAVY), ('vest_b', NAVY)):
    yy, xx, w, h = grid(name)
    front = name.endswith('f')
    fo, lit = folds(name, 0.369, 0.631, 0.385 if front else 0.05, 0.755 if front else 0.41, 0.85 if col is WHITE else 0.6)
    c, k = cloth(h, w, col, 0.012 if col is WHITE else 0.05)
    hg = k * (1.5 if col is WHITE else 4)
    mid = xx - w / 2 + 0.5
    if col is WHITE:
        lit = 1 - (1 - lit) * 0.75
        if front:  # placket, pin tucks beside it
            pl = abs(mid) - 13
            c = c * (1 - 0.22 * np.exp(-(np.clip(pl, 0, 99) / 2.2)) * (pl > -0.5))[..., None]
            hg = hg + 5 * (1 - smooth(pl, -1, 1)) + stitch(abs(mid) - 10.5, yy)
            c = c * (1 - 0.12 * stitch(abs(mid) - 10.5, yy))[..., None]
            for q in (26, 36, 46):
                e = (abs(mid) - q)
                c = c * (1 - 0.16 * np.exp(-(e / 1.3) ** 2))[..., None]
                hg = hg + 3.5 * np.exp(-((e + 2.5) / 2.0) ** 2)
        put(name, np.clip(c * lit[..., None], 0, 1), 0.74, hg, k=0.35, extra=fo)
        continue
    if front:
        c = c * (1 - 0.45 * np.exp(-((mid - 9) / 1.2) ** 2))[..., None]  # overlap of the two fronts
        hg = hg + 4 * (1 - smooth(mid, 8, 10))
        s = stitch(mid - 5.5, yy)
        for sg in (-1, 1):  # princess seams and welt pockets
            sx = sg * mid - (70 + 16 * smooth(yy, 120, 330) - 14 * np.exp(-((yy - 300) / 80) ** 2))
            on = smooth(yy, 105, 130)
            c = c * (1 - 0.4 * np.exp(-(sx / 1.3) ** 2) * on)[..., None]
            hg = hg - 4 * np.exp(-(sx / 1.8) ** 2) * on
            s = s + stitch(sx - 4.5, yy) * on
            px, py = (sg * mid - 110), yy - 352 + (sg * mid - 110) * 0.16
            box = np.minimum(34 - abs(px), 8 - abs(py))
            inb = smooth(box, -0.7, 0.7)
            c = c * (1 - 0.55 * np.exp(-(np.clip(-box, 0, 99) / 2.5)) * (1 - inb))[..., None]
            c = mix(c, c * 1.12, inb)
            hg = hg + 6 * inb
            s = s * (1 - inb) + stitch(box - 2.2, xx + yy)
    else:
        c = c * (1 - 0.45 * np.exp(-(mid / 1.3) ** 2))[..., None]
        hg = hg - 4 * np.exp(-(mid / 1.8) ** 2)
        s = stitch(abs(mid) - 5, yy)
    c = mix(c, NAVY * 2.1, np.clip(s, 0, 1) * 0.55)
    put(name, np.clip(c * lit[..., None], 0, 1), 0.9, hg + 2 * np.clip(s, 0, 1), k=0.35, extra=fo)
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
put('sleeve', np.clip(c, 0, 1), 0.74, hg + k, k=0.40)
# cuff and collar with a narrow lace edge
yy, xx, w, h = grid('cuff')
c, k = cloth(h, w, WHITE, 0.012)
s = stitch(yy - 9, xx) + stitch(yy - h + 10, xx)
btn = np.hypot(xx - w * 0.30, yy - h / 2)
slit = np.exp(-((xx - w * 0.30 - 12) / 1.2) ** 2)
c = c * (1 - 0.14 * s - 0.3 * slit - 0.35 * np.exp(-((btn - 9) / 1.4) ** 2))[..., None]
put('cuff', c, 0.74 - 0.4 * (btn < 8), k + s * 2 + 6 * (1 - smooth(btn, 6, 9)) - 3 * slit, k=0.4)
yy, xx, w, h = grid('collar')
c, k = cloth(h, w, WHITE * 1.02, 0.01)
v = yy / h * 1.0
dd = np.minimum((0.95 - v) * h, xx * 1.6)
lace = 1 - smooth(dd, 15, 16.5)
al = np.where((0.95 - v) * h < xx * 1.6, xx, yy)
hole = np.exp(-((np.sin(al * np.pi / 10)) / 0.42) ** 2) * np.exp(-((dd - 8) / 3.2) ** 2)
s = stitch(dd - 19, al, 7)
c = c * (1 - 0.10 * lace - 0.50 * lace * hole - 0.12 * s - 0.25 * np.exp(-((dd - 16) / 1.2) ** 2))[..., None]
vine = np.exp(-(((dd - 29) - 4.5 * np.sin(al * 2 * np.pi / 44)) / 1.3) ** 2)
leaf = np.zeros((h, w))
for q in range(0, 330, 22):
    sg = 1 if (q // 22) % 2 else -1
    leaf = np.maximum(leaf, np.exp(-(((al - q - 5) / 5.5) ** 2 + ((dd - 29 - sg * 6.5) / 2.6) ** 2) ** 2))
emb = np.clip(vine + leaf, 0, 1) * (dd > 18)
c = mix(c, hexc('cdd3de'), emb * 0.55)
put('collar', np.clip(c, 0, 1), 0.72, k + 5 * emb + 5 * lace * (1 - hole) + 2 * s, k=0.4)


# adras: warp-dyed silk, edges of the pattern run along the thread
def ikat(h, w, cols, base, period):
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    jit = zoom(rng.normal(0, 1, (h // 2 + 2, w // 14 + 2)), (2, 14), order=1)[:h, :w] * 3.2
    x = (xx + jit) / period
    c = np.ones((h, w, 3)) * base
    t = abs((x % 1) - 0.5) * 2
    v = abs(yy / h - 0.5) * 2
    q = t + v * 0.75
    for lim, col in cols:
        c = mix(c, col, 1 - smooth(q, lim - 0.07, lim + 0.07))
    return c, 1 + 0.05 * np.sin(yy * 2 * np.pi / 2.6) + 0.03 * noise(h, w, 0.7)


_, _, w, h = REG['piping']
c, k = ikat(h, w, [(0.80, CREAM), (0.45, WINE)], WINE, w / 6)
put('piping', c * k[..., None], 0.5, k * 5, k=0.3)
yy, xx, w, h = grid('bow')
c, k = ikat(h, w, [(0.62, WINE * 1.35), (0.40, CREAM * 0.95), (0.27, WINE * 0.8)], WINE, w / 3)
v = np.minimum(yy, h - 1 - yy)
c = mix(WINE * np.ones((h, w, 3)), c, smooth(v, 20, 30) * 0.92)
c = mix(c, hexc('c9a254'), np.exp(-((v - 12) / 2.2) ** 2) * 0.9)
sheen = 1 + 0.12 * np.sin(xx / w * 2 * np.pi * 2.5) + 0.05 * noise(h, w, 12)
put('bow', np.clip(c * (k * sheen)[..., None], 0, 1), 0.42, k * 5 + 3 * np.exp(-((v - 12) / 2.2) ** 2), k=0.25)

# plaid: four pleats across, whole length of the skirt; the dark inner fold is painted where the pleat turns in
yy, xx, w, h = grid('plaid')
PW = w / 4
BLUE, LINE = hexc('2f4468'), hexc('d9d5c8')


def sett(t, col, soft=1.2):
    """Stripes at these places of one repeat (0..1)."""
    x = (t % 1) * PW
    c = np.ones((*t.shape, 3)) * NAVY * 0.92
    a = np.zeros(t.shape)
    for lo, hi, cc, o in ((0.30, 0.62, BLUE, 0.85), (0.44, 0.48, WINE * 1.5, 1.0), (0.80, 0.825, LINE, 0.95), (0.86, 0.885, LINE, 0.55)):
        q = smooth(x, lo * PW - soft, lo * PW + soft) * (1 - smooth(x, hi * PW - soft, hi * PW + soft)) * o
        c = mix(c, cc, q)
        a = np.maximum(a, q)
    return c


cv, ch = sett(xx / PW, None), sett(yy / PW + 0.1, None)
tw = 0.5 + 0.5 * np.sin((xx + yy) * 2 * np.pi / 3.2)
c = cv * (0.35 + 0.3 * tw)[..., None] + ch * (0.65 - 0.3 * tw)[..., None]
p = (xx % PW) / PW
dark = 1 - 0.62 * np.exp(-((p - 0.09) / 0.055) ** 2) - 0.30 * smooth(p, 0.09, 0.12) * (1 - smooth(p, 0.12, 0.42)) + 0.10 * smooth(p, 0.7, 0.97)
dark = 1 - (1 - dark) * (0.55 + 0.45 * smooth(yy, 40, 260))
hemd = h - 1 - yy
s = stitch(hemd - 20, xx)
c = c * (dark * (1 + 0.05 * noise(h, w, 25)) * (1 - 0.35 * np.exp(-(hemd / 2.0))) * (1 - 0.15 * np.exp(-((hemd - 20) / 1.4) ** 2)))[..., None]
c = mix(c, NAVY * 2, s * 0.35)
put('plaid', np.clip(c, 0, 1), 0.88, tw * 1.6 + noise(h, w, 0.7) * 0.5 + 6 * np.exp(-((p - 0.985) * PW / 1.6) ** 2), k=0.4)
yy, xx, w, h = grid('band')
c, k = cloth(h, w, NAVY, 0.09)
s = stitch(yy - 4, xx) + stitch(yy - h + 5, xx)
put('band', mix(c, NAVY * 2.1, s * 0.5), 0.88, k * 4 + 2 * s, k=0.35)
yy, xx, w, h = grid('tights')
rib = np.sin(xx * 2 * np.pi / 3.0)
c = np.ones((h, w, 3)) * hexc('20263a') * (1 + 0.10 * rib)[..., None]
put('tights', c, 0.9, rib * 1.2, k=0.3)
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
save(C, 'uniform_base')
save(np.stack([np.ones((N, N)), R, M], -1), 'uniform_orm')
n = np.stack([NX, NY, np.ones((N, N))], -1)
n /= np.linalg.norm(n, axis=2, keepdims=True)
save(n * 0.5 + 0.5, 'uniform_normal')
