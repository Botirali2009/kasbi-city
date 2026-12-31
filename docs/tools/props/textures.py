# Baked PBR atlases for the story props: python textures.py <out dir>   (numpy, scipy, pillow)
# Writes <name>_base.png, <name>_orm.png (G roughness, B metal) and <name>_normal.png for locker, showcase and phone.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter as blur, zoom, distance_transform_edt as edt

out = sys.argv[1]
rng = np.random.default_rng(1961)


def noise(h, w, cy, cx, octaves=4, gain=0.5):
    """Smooth 0..1 noise with cy x cx cells across the region."""
    a, k, s = np.zeros((h, w)), 1.0, 0.0
    for o in range(octaves):
        ny, nx = int(cy * 2**o) + 2, int(cx * 2**o) + 2
        if ny > h or nx > w:
            break
        z = zoom(rng.random((ny, nx)), (h / (ny - 1), w / (nx - 1)), order=1)[:h, :w]
        a += k * blur(z, (h / ny * 0.25, w / nx * 0.25))
        s += k
        k *= gain
    a /= s
    return np.clip((a - a.mean()) / (a.std() * 5 + 1e-9) + 0.5, 0, 1)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b, float) - a) * t[..., None]


def strokes(h, w, n, lmin, lmax, width=1, ang=None):
    im = Image.new('L', (w * 2, h * 2), 0)
    d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y, l = rng.uniform(0, w * 2), rng.uniform(0, h * 2), rng.uniform(lmin, lmax) * 2
        t = rng.uniform(0, np.pi) if ang is None else rng.normal(ang, 0.25)
        d.line([x, y, x + np.cos(t) * l, y + np.sin(t) * l], fill=int(rng.uniform(70, 255)), width=width)
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


class Atlas:
    def __init__(self, n):
        self.n = n
        self.c, self.r, self.m, self.hgt = np.zeros((n, n, 3)), np.full((n, n), 0.6), np.zeros((n, n)), np.zeros((n, n))

    def put(self, x, y, c, r, m=0.0, hgt=0.0):
        h, w = c.shape[:2]
        s = np.s_[y : y + h, x : x + w]
        self.c[s], self.r[s], self.m[s], self.hgt[s] = c, r, m, hgt

    def save(self, name, bump):
        gy, gx = np.gradient(self.hgt)
        n = np.dstack([-gx * bump, gy * bump, np.ones_like(gx)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        rgb = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('uint8'))
        rgb(self.c).save(f'{out}/{name}_base.png')
        rgb(n * 0.5 + 0.5).save(f'{out}/{name}_normal.png')
        rgb(np.dstack([np.ones_like(self.r), self.r, self.m])).save(f'{out}/{name}_orm.png')


hexc = lambda s: np.array([int(s[i : i + 2], 16) for i in (0, 2, 4)]) / 255


def paint(h, w, wear=1.0, edges=True, panel=False, dark=1.0):
    """Old enamel on sheet steel: faded, scratched, chipped to primer and rust near the edges."""
    c = np.ones((h, w, 3)) * hexc('2f5d8a') * dark
    c = mix(c, hexc('5d7d99') * dark, noise(h, w, 4, 3) * 0.7)
    c = mix(c, hexc('1f3f60') * dark, noise(h, w, 9, 6) * 0.35)
    r = 0.42 + 0.16 * noise(h, w, 14, 9)
    hg = noise(h, w, h / 5, w / 5, 2) * 0.10 + noise(h, w, 3, 2, 2) * 2.2
    yy, xx = np.mgrid[0:h, 0:w]
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
    if panel:  # a shallow pressed panel
        hg += smooth(e, 17, 25) * 1.5
        g = np.exp(-(((e - 20) / 5) ** 2))
        c = mix(c, hexc('16304a') * dark, g * 0.35)
    # grime runs down and gathers at the bottom
    st = noise(h, w, 3, w / 6, 3)
    c = mix(c, hexc('2b2a26') * dark, smooth(yy / h, 0.55, 1) * st * 0.45)
    # fine scratches: lighter paint
    s = strokes(h, w, int(26 * wear), 8, 60) * 0.5 + strokes(h, w, int(60 * wear), 4, 18) * 0.35
    c = mix(c, hexc('8aa6bf') * dark, np.clip(s, 0, 1) * 0.55)
    r += s * 0.12
    # chips
    nz = noise(h, w, h / 13, w / 13, 3)
    lim = 0.95 - 0.03 * wear - (0.27 * np.exp(-e / 3.5) + 0.05 * np.exp(-e / 22) if edges else 0)
    chip = smooth(nz, lim, lim + 0.025)
    halo = np.clip(blur(chip, 1.6) * 1.5 - chip, 0, 1)
    steel = mix(np.ones((h, w, 3)) * hexc('77787a') * dark, hexc('6a3d22') * dark, smooth(noise(h, w, h / 9, w / 9, 3), 0.45, 0.65))
    c = mix(c, hexc('9fb0bd') * dark, halo * 0.45)
    c = c + (steel - c) * chip[..., None]
    return c, np.clip(r + chip * 0.18, 0, 1), chip * 0.45, hg - chip * 1.2


def plain(h, w, col, v=0.12, r=0.5, m=0.0, cells=10):
    n = noise(h, w, cells, cells)
    return np.ones((h, w, 3)) * hexc(col) * (1 - v + 2 * v * n)[..., None], r + 0.12 * (n - 0.5), m, n * 0.3


def wood(h, w, dark='2a140b', mid='5a2f1a', light='7d4a2b', cells=7):
    """Varnished wood, grain along x."""
    warp = noise(h, w, 3, 2, 3) * 0.9 + noise(h, w, cells, 1, 2) * 0.6
    yy = np.linspace(0, cells, h)[:, None]
    ring = 0.5 + 0.5 * np.sin((yy + warp * 2.2) * 2 * np.pi)
    fib = noise(h, w, h / 2.2, 5, 1) * 0.6 + noise(h, w, h / 5, 3, 2) * 0.4
    c = mix(np.ones((h, w, 3)) * hexc(mid), hexc(light), ring * 0.4)
    c = mix(c, hexc(dark), smooth(fib, 0.48, 0.85) * 0.75)
    c = mix(c, hexc(dark), noise(h, w, 3, 4) * 0.35)
    s = strokes(h, w, 60, 10, 70, ang=0.0)
    c = mix(c, hexc('a87a55'), s * 0.16)
    return c, 0.30 + 0.16 * fib + 0.1 * s, 0.0, -fib * 0.7


def felt(h, w, col='1f4a32'):
    n = rng.random((h, w))
    f = blur(n, 0.7)
    f = (f - f.mean()) / f.std() * 0.12 + 0.5
    return np.ones((h, w, 3)) * hexc(col) * (0.72 + 0.4 * f + 0.22 * noise(h, w, 5, 5))[..., None], np.full((h, w), 0.96), 0.0, f * 1.6


# ---------------------------------------------------------------- locker: 4 doors of 248 x 580, the rest below
a = Atlas(1024)
for i in range(4):
    a.put(4 + i * 256, 4, *paint(580, 248, wear=0.8 + 0.35 * i, panel=True))
a.put(4, 596, *paint(424, 500, wear=1.0, edges=False))  # sides, top
a.put(516, 596, *paint(200, 248, wear=0.5, edges=False, dark=0.55))  # inside
c, r, m, hg = plain(200, 100, 'b9bcc0', 0.10, 0.30, 0.95)
s = strokes(200, 100, 60, 5, 40)
a.put(772, 596, mix(c, hexc('6d6f72'), s * 0.6), r + s * 0.2, m, hg - s)  # handles
a.put(880, 596, *plain(200, 140, '15171a', 0.2, 0.75))  # plinth, slots
c, r, m, hg = plain(100, 248, 'd9cfb4', 0.08, 0.85)
a.put(516, 804, mix(c, hexc('8d7a55'), smooth(noise(100, 248, 4, 8), 0.55, 0.9) * 0.5), r, m, hg)  # blank cards
# her blue scarf: knitted
h, w = 216, 248
yy, xx = np.mgrid[0:h, 0:w]
k = np.abs(np.sin(xx * np.pi / 6)) * (0.6 + 0.4 * np.abs(np.sin((yy + 3 * np.abs((xx % 12) - 6) / 6) * np.pi / 5)))
a.put(772, 804, np.ones((h, w, 3)) * hexc('4d8fd0') * (0.62 + 0.42 * k + 0.12 * noise(h, w, 6, 6))[..., None], np.full((h, w), 0.93), 0.0, k * 1.6)
a.save('locker', 1.0)

# ---------------------------------------------------------------- showcase
a = Atlas(1024)
a.put(4, 4, *wood(500, 1016))
a.put(4, 512, *felt(508, 508))
a.put(520, 512, *wood(250, 500, cells=4))
c, r, m, hg = plain(120, 120, 'b8893a', 0.14, 0.32, 0.95)
a.put(520, 772, mix(c, hexc('4c3a1c'), smooth(noise(120, 120, 6, 6), 0.55, 0.9) * 0.6), r, m, hg)
a.put(650, 772, *plain(120, 120, '0d0906', 0.2, 0.8))
a.save('showcase', 1.0)

# ---------------------------------------------------------------- phone
a = Atlas(512)
c, r, m, hg = plain(380, 190, '5d8fd6', 0.05, 0.62)
yy, xx = np.mgrid[0:380, 0:190]
e = np.minimum(np.minimum(xx, 189 - xx), np.minimum(yy, 379 - yy))
co = np.hypot(np.maximum(0, 60 - np.minimum(xx, 189 - xx)), np.maximum(0, 60 - np.minimum(yy, 379 - yy))) / 84
n = noise(380, 190, 24, 12)
c = mix(c, hexc('4c5560'), np.clip(smooth(co, 0.45, 1.0) * (0.25 + 0.6 * n) + np.exp(-e / 5) * 0.22 * n, 0, 1))
s = strokes(380, 190, 40, 4, 26)
a.put(2, 2, mix(c, hexc('a9c4ec'), s * 0.25), r + 0.1 * s, m, hg + rng.random((380, 190)) * 0.12)
# sticker, 3 px per 0.5 mm
im = Image.new('RGB', (480, 240), (246, 241, 226))
d = ImageDraw.Draw(im)
font = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf') if __import__('os').path.exists(f)), None)
ink = Image.new('L', (480, 240), 0)
ImageDraw.Draw(ink).text((240, 122), 'D.K.', font=ImageFont.truetype(font, 150) if font else ImageFont.load_default(150), fill=255, anchor='mm')
ink = ink.transform((480, 240), Image.AFFINE, (1, 0.12, -14, 0.03, 1, -7), Image.BICUBIC)
im.paste((31, 60, 110), (0, 0), ink)
c = np.asarray(im.resize((160, 80), Image.LANCZOS), float) / 255
e = np.minimum(np.minimum(*np.mgrid[0:80, 0:160][::-1]), np.minimum(159 - np.mgrid[0:80, 0:160][1], 79 - np.mgrid[0:80, 0:160][0]))
a.put(200, 2, mix(c, hexc('a39674'), np.exp(-e / 4) * 0.55 + 0.15 * noise(80, 160, 5, 9)), 0.72)
a.put(200, 90, *plain(80, 80, '0a0b0d', 0.1, 0.16))  # glass
a.put(290, 90, *plain(80, 80, '8f959c', 0.1, 0.3, 0.9))  # metal
a.put(380, 90, *plain(80, 80, '06070a', 0.1, 0.08))  # lenses
h, w = 40, 300  # woven strap
yy, xx = np.mgrid[0:h, 0:w]
k = ((xx // 4 + yy // 4) % 2) * 0.5 + 0.5 * np.abs(np.sin(yy * np.pi / 4)) * np.abs(np.sin(xx * np.pi / 4))
c = np.ones((h, w, 3)) * hexc('2c4f8f')
c[abs(yy - 20) < 5] = hexc('e4dcc6')
a.put(200, 180, c * (0.65 + 0.4 * k)[..., None], np.full((h, w), 0.9), 0.0, k)
a.save('phone', 1.0)


# ---------------------------------------------------------------- paper, book cloth, reliefs
def paper(h, w, col='efe6cf', age=0.5):
    yy, xx = np.mgrid[0:h, 0:w]
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
    c = np.ones((h, w, 3)) * hexc(col) * (0.97 + 0.05 * noise(h, w, h / 4, w / 4, 2))[..., None]
    return mix(c, hexc('a8854e'), age * (0.55 * np.exp(-e / (w * 0.05)) + 0.45 * smooth(noise(h, w, 6, 5), 0.6, 1))), 0.9, 0.0, 0.0


def layers(h, w, along_x=True):
    """The edge of a paper block: sheets run along x."""
    n = blur(rng.random((h if along_x else w, 1)), (0.8, 0)) * np.ones((1, w if along_x else h))
    n = (n - n.min()) / (n.max() - n.min()) + 0.15 * noise(*n.shape, 20, 6)
    n = n if along_x else n.T
    return np.ones((h, w, 3)) * hexc('dccfae') * (0.62 + 0.42 * n)[..., None], 0.92, 0.0, n * 0.8


def cloth(h, w, col, gold=None, wear=1.0, gap=16):
    """Book cloth with a stamped gold frame, rubbed through to grey board at the edges."""
    yy, xx = np.mgrid[0:h, 0:w]
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
    k = 0.5 + 0.25 * np.sin(xx * np.pi / 1.5) + 0.25 * np.sin(yy * np.pi / 1.5)
    c = np.ones((h, w, 3)) * hexc(col) * (0.80 + 0.12 * k + 0.32 * noise(h, w, 5, 4))[..., None]
    r, m, hg = np.full((h, w), 0.82), np.zeros((h, w)), k * 0.5
    if gold:
        g = ((abs(e - gap) < 1.6) | (abs(e - gap - 6) < 0.8)) * smooth(noise(h, w, h / 10, w / 10), 0.22, 0.4)
        c, r, m, hg = mix(c, hexc('c9a24a'), g), r - 0.45 * g, g * 0.85, hg - g
    co = np.hypot(np.maximum(0, 40 - np.minimum(xx, w - 1 - xx)), np.maximum(0, 40 - np.minimum(yy, h - 1 - yy))) / 56
    rub = smooth(noise(h, w, h / 9, w / 9, 3) + 0.30 * np.exp(-e / 2) + 0.42 * co**2, 0.92, 1.12) * wear
    s = strokes(h, w, 40, 5, 40)
    c = mix(mix(c, hexc('8f8a78'), rub * 0.65), hexc('c9c4b0'), s * 0.12)
    return c, r, m, hg - rub


def relief(n, kind):
    """Round medal face: rim, dots and a simple figure as a height map."""
    im = Image.new('L', (n * 4, n * 4), 0)
    d = ImageDraw.Draw(im)
    C, R = n * 2, n * 2
    P = lambda a, r: (C + np.cos(a) * r * R, C + np.sin(a) * r * R)
    ring = lambda r, wd, v: d.ellipse([C - r * R, C - r * R, C + r * R, C + r * R], outline=v, width=int(wd * R))
    ring(0.97, 0.09, 255)
    ring(0.82, 0.02, 150)
    if kind == 'star':
        for i in range(10):
            a = i * np.pi / 5 - np.pi / 2
            d.polygon([P(a, 0.62 if i % 2 == 0 else 0.26), P(a + np.pi / 5, 0.26 if i % 2 == 0 else 0.62), (C, C)], fill=250 if i % 2 else 170)
    if kind == 'sun':
        for i in range(16):
            a = i * np.pi / 8
            d.polygon([P(a - 0.10, 0.34), P(a, 0.70), P(a + 0.10, 0.34)], fill=200)
        d.ellipse([C - 0.3 * R, C - 0.3 * R, C + 0.3 * R, C + 0.3 * R], fill=250)
    if kind in ('book', 'laurel'):
        for s in (-1, 1):
            for i in range(9):
                a = np.pi / 2 + s * (0.25 + i * 0.27)
                x, y = P(a, 0.62)
                t = a + s * 0.9
                u, v = np.cos(t) * 0.13 * R, np.sin(t) * 0.13 * R
                d.polygon([(x - u, y - v), (x - v * 0.35, y + u * 0.35), (x + u, y + v), (x + v * 0.35, y - u * 0.35)], fill=200)
        for s in (-1, 1):
            q = lambda x, y: (C + s * x * R, C + y * R)
            d.polygon([q(0.02, -0.12), q(0.2, -0.2), q(0.4, -0.14), q(0.4, 0.2), q(0.2, 0.14), q(0.02, 0.24)], fill=235)
            for j in range(3):
                d.line([q(0.08, 0.0 + j * 0.06), q(0.2, -0.07 + j * 0.06), q(0.35, -0.04 + j * 0.06)], fill=150, width=int(0.02 * R))
    return blur(np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255, 0.7)


# ---------------------------------------------------------------- class journal
a = Atlas(1024)
a.put(4, 4, *cloth(660, 492, '1f4a3a', gold=True, wear=0.9, gap=22))
a.put(504, 4, *cloth(660, 80, '1b4032', wear=0.9))
a.put(592, 4, *layers(60, 428))
a.put(592, 70, *layers(594, 60, False))
a.put(660, 70, *paper(300, 300))
a.put(660, 380, *plain(284, 40, 'a3202a', 0.12, 0.55))
a.save('journal', 0.8)
pg = Atlas(256)
pg.put(0, 0, *paper(256, 256, age=0.35))
pg.save('page', 1.0)

# ---------------------------------------------------------------- museum exhibits
a = Atlas(1024)
velvet = felt(250, 300, '4a1018')
a.put(4, 4, *velvet)
a.put(310, 4, *wood(250, 400, '2a160c', '6b3f22', '8d5a34', cells=5))
a.put(716, 4, *wood(120, 300, '1c1009', '2a1810', '3a2418', cells=3))
a.put(4, 260, *cloth(300, 220, '6b2b20', gold=True, gap=14))
a.put(230, 260, *cloth(300, 220, '2a4a6b', gold=True, gap=14))
a.put(456, 260, *cloth(300, 220, '4e5a2a', gold=True, gap=14))
a.put(682, 260, *layers(60, 338))
c, r, m, hg = paper(300, 220, 'e6d8b4', 1.0)
ln = np.zeros((300, 220))
for y in range(34, 270, 9):  # printed lines, too small to read
    x = 20
    while x < 196:
        w = int(rng.integers(5, 17))
        ln[y : y + 3, x : min(x + w, 200)] = 1
        x += w + 4
    if rng.random() < 0.18:
        ln[y : y + 3, int(rng.integers(60, 150)) :] = 0
a.put(682, 326, mix(c, hexc('3a3128'), blur(ln, 0.5) * 0.7), r)
a.put(906, 326, *plain(100, 100, 'b9bcc0', 0.12, 0.35, 0.95))
a.put(906, 430, *plain(100, 100, '15100d', 0.2, 0.3))  # black lacquer
a.put(906, 534, *plain(60, 100, '7a4322', 0.16, 0.35))  # brown beads
c, r, m, hg = plain(150, 220, 'ece8dc', 0.05, 0.16)  # porcelain with ink stains
st = smooth(noise(150, 220, 7, 6, 3) + np.linspace(0.18, -0.2, 150)[:, None], 0.66, 0.8)
a.put(4, 566, mix(c, hexc('2b1a5e'), st * 0.8), r + st * 0.2, m, hg)
a.put(230, 566, *plain(60, 60, '1a1038', 0.2, 0.5))  # dry ink
# ribbons: 5 generic stripes
rb = [('2a4fa0', 'e8e4d8'), ('b3262b', 'e3b44a'), ('2e7d4f', 'e8e4d8'), ('d8a43a', '2a4fa0'), ('6a2a6e', 'e3b44a')]
for i, (p, q) in enumerate(rb):
    c = np.ones((100, 60, 3)) * hexc(p)
    s = [np.s_[:, 26:34], np.s_[:, 8:14], np.s_[:, 18:42], np.s_[:, 40:52], np.s_[:, 28:32]][i]
    c[s] = hexc(q)
    if i in (1, 3):
        c[:, ::-1][s] = hexc(q)
    k = 0.5 + 0.5 * np.sin(np.arange(100) * np.pi / 1.5)[:, None] * np.ones((1, 60))
    a.put(300 + i * 66, 566, c * (0.82 + 0.16 * k)[..., None], 0.7, 0.0, k)
for i, (kind, col) in enumerate([('star', 'c79a3c'), ('laurel', 'b9bcc0'), ('sun', 'a8683a'), ('book', 'c79a3c'), ('star', 'b9bcc0')]):
    h = relief(180, kind)
    n = noise(180, 180, 9, 9)
    c = np.ones((180, 180, 3)) * hexc(col) * (0.55 + 0.5 * h + 0.1 * n)[..., None]
    a.put(4 + i * 186, 724, mix(c, hexc('2a2118'), np.clip(blur(h, 3) - h, 0, 1) * 1.6), 0.36 + 0.2 * (1 - h) * n, 0.92, h * 5)
h = relief(110, 'book')
yy, xx = np.mgrid[0:110, 0:110]
en = (h < 0.25)[..., None]
c = np.where(en, hexc('1f4d8c') * (0.85 + 0.25 * noise(110, 110, 6, 6))[..., None], hexc('d0a64a') * (0.7 + 0.4 * h)[..., None])
a.put(4, 910, c, np.where(en[..., 0], 0.12, 0.3), np.where(en[..., 0], 0.0, 0.92), h * 3)
a.save('exhibits', 0.9)
