# Baked PBR atlases for the story props: python textures.py <out dir>   (numpy, scipy, pillow; land.png beside it)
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

# ---------------------------------------------------------------- keys of room 202: outlines in metres, the ring's wire at the origin
def arc(cx, cy, rx, ry, a0, a1, n):
    return [(cx + rx * np.cos(t), cy + ry * np.sin(t)) for t in np.radians(np.linspace(a0, a1, n))]


yale = arc(0, -0.0085, 0.0112, 0.0105, -62, 242, 20)
yale += [(-0.0052, -0.0205), (-0.0040, -0.0215), (-0.0040, -0.0475), (-0.0012, -0.0500), (0.0008, -0.0500)]
yale += [(0.0022, -0.0482), (0.0010, -0.0462), (0.0028, -0.0436), (0.0004, -0.0408), (0.0022, -0.0384), (0.0012, -0.0362), (0.0032, -0.0336), (0.0008, -0.0308), (0.0024, -0.0286), (0.0040, -0.0262), (0.0040, -0.0215), (0.0052, -0.0205)]
lever = arc(0, -0.0072, 0.0128, 0.0100, -100 + 30, 250, 22) + [(-0.0030, -0.0180), (0.0030, -0.0180)]
bit = [(0.0, -0.0400), (0.0100, -0.0400), (0.0100, -0.0428), (0.0072, -0.0428), (0.0072, -0.0444), (0.0110, -0.0444), (0.0110, -0.0470), (0.0056, -0.0470), (0.0056, -0.0484), (0.0098, -0.0484), (0.0098, -0.0510), (0.0, -0.0510)]
w, h, q = 0.0135, 0.0225, 0.004
tag = arc(w - q, -h + q, q, q, -90, 0, 4) + arc(w - 0.007, h - 0.007, 0.007, 0.007, 0, 90, 5) + arc(-w + 0.007, h - 0.007, 0.007, 0.007, 90, 180, 5) + arc(-w + q, -h + q, q, q, 180, 270, 4)
tag = [(x, y - h + 0.0052) for x, y in tag]
SHAPES = {
    'yale': dict(outline=yale, hole=arc(0, -0.0022, 0.0034, 0.0032, 0, 330, 12), reg=[4, 4, 150, 330]),
    'lever': dict(outline=lever, hole=arc(0, -0.0050, 0.0068, 0.0060, 0, 330, 12), reg=[162, 4, 200, 150]),
    'bit': dict(outline=bit, hole=[], reg=[162, 162, 120, 120]),
    'tag': dict(outline=tag, hole=arc(0, -0.0012, 0.0028, 0.0026, 0, 330, 10), reg=[366, 4, 140, 236]),
}
__import__('json').dump(SHAPES, open(f'{out}/keys.json', 'w'))
a = Atlas(512)
for name, s in SHAPES.items():
    x, y, w, h = s['reg']
    P = np.array(s['outline'])
    lo, hi = P.min(0), P.max(0)
    px = lambda pts: [tuple(v) for v in np.stack([(np.array(pts)[:, 0] - lo[0]) / (hi[0] - lo[0]) * w * 4, (hi[1] - np.array(pts)[:, 1]) / (hi[1] - lo[1]) * h * 4], 1)]
    im = Image.new('L', (w * 4, h * 4), 0)
    d = ImageDraw.Draw(im)
    d.polygon(px(s['outline']), fill=255)
    if s['hole']:
        d.polygon(px(s['hole']), fill=0)
    inside = np.pad(np.asarray(im.resize((w, h), Image.LANCZOS)) > 127, 1)
    e = edt(inside)[1:-1, 1:-1]
    n, n2 = noise(h, w, 9, 6), noise(h, w, 26, 16, 3)
    sc = strokes(h, w, 60, 6, 40) * 0.6 + strokes(h, w, 90, 3, 12) * 0.4
    if name == 'tag':
        c = mix(np.ones((h, w, 3)) * hexc('2a5fa8'), hexc('4d7fbd'), n * 0.5)
        hg = np.zeros((h, w))
        big = Image.new('L', (w * 4, h * 4), 0)
        font = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if __import__('os').path.exists(f)), None)
        ImageDraw.Draw(big).text((w * 2, h * 2.45), '202', font=ImageFont.truetype(font, 212) if font else ImageFont.load_default(212), fill=255, anchor='mm')
        ink = np.asarray(big.resize((w, h), Image.LANCZOS), float) / 255
        ink *= 1 - 0.55 * smooth(n2, 0.62, 0.85)
        frame = np.exp(-(((e - 11) / 1.6) ** 2))
        c = mix(c, hexc('16345f'), frame * 0.45)
        c = mix(c, hexc('eef0ea'), ink)
        c = mix(c, hexc('8fb0d8'), np.exp(-e / 2.5) * 0.7 + sc * 0.35)
        c = mix(c, hexc('241f19'), smooth(n, 0.6, 1) * 0.35)
        a.put(x, y, c, 0.42 + 0.2 * n + 0.15 * sc, 0.0, -frame * 1.2 - ink * 0.5)
        continue
    c = mix(np.ones((h, w, 3)) * hexc('a08048'), hexc('6b4a20'), smooth(n, 0.35, 0.9) * 0.75)
    c = mix(c, hexc('3a2a16'), smooth(n2, 0.6, 0.95) * 0.45)
    c = mix(c, hexc('e2c88e'), np.clip(np.exp(-e / 3.2) * 0.8 + sc * 0.45, 0, 1))
    hg = np.zeros((h, w))
    yy, xx = np.mgrid[0:h, 0:w]
    if name == 'yale':  # two milled grooves down the blade, a pressed border on the bow
        t = yy / h
        g = sum(k * np.exp(-(((xx - w * u) / 3.2) ** 2)) for u, k in ((0.415, 1), (0.52, 0.8))) * smooth(t, 0.30, 0.34)
        b = np.exp(-(((e - 9) / 2) ** 2)) * (t < 0.36)
        hg -= g * 4 + b * 2.2
        c = mix(c, hexc('2b1f12'), np.clip(g * 0.7 + b * 0.5, 0, 0.8))
    elif name == 'lever':
        b = np.exp(-(((e - 6) / 2.2) ** 2))
        hg -= b * 2
        c = mix(c, hexc('2b1f12'), b * 0.45)
    a.put(x, y, c, np.clip(0.30 + 0.24 * n + 0.1 * sc, 0, 1), 0.95, hg - n2 * 0.5)
c, r, m, hg = plain(170, 160, 'a08048', 0.25, 0.34, 0.95)
s = strokes(170, 160, 60, 10, 60, ang=0.0)
a.put(4, 338, mix(c, hexc('e2c88e'), s * 0.5), r, m, hg)  # shank
c, r, m, hg = plain(170, 160, 'b4b8ba', 0.16, 0.28, 0.95)
s = strokes(170, 160, 80, 6, 40)
a.put(170, 338, mix(c, hexc('55504a'), noise(170, 160, 12, 12) * 0.4 + s * 0.2), r + s * 0.1, m, hg)  # ring
a.save('key', 0.9)

# ---------------------------------------------------------------- wall intercom: front 0.16 x 0.24 m
a = Atlas(1024)
h, w = 720, 480
yy, xx = np.mgrid[0:h, 0:w]
X, Y = (xx + 0.5) / w * 0.16 - 0.08, 0.12 - (yy + 0.5) / h * 0.24
c = mix(np.ones((h, w, 3)) * hexc('d8cda9'), hexc('bfa974'), noise(h, w, 4, 3) * 0.55 + 0.12)
r = 0.40 + 0.12 * noise(h, w, 20, 14)
hg = noise(h, w, h / 4, w / 4, 1) * 0.35
D = np.hypot(X, Y - 0.05)
# punched grille: rings of holes in a shallow dish
holes = np.zeros((h, w))
for k in range(0, 6):
    for j in range(max(1, 6 * k)):
        t = 2 * np.pi * j / max(1, 6 * k) + k * 0.26
        holes = np.maximum(holes, 1 - smooth(np.hypot(X - 0.0086 * k * np.cos(t), Y - 0.05 - 0.0086 * k * np.sin(t)), 0.0021, 0.0027))
groove = np.exp(-(((D - 0.0515) / 0.0012) ** 2))
c = mix(c, hexc('6e6040'), smooth(-D, -0.052, -0.047) * 0.22 + groove * 0.6)
c = mix(c, hexc('0a0908'), holes)
hg -= holes * 9 + groove * 5
r += holes * 0.4
# seat of the button, dark seam round the front, lamp seat
B = np.maximum(np.abs(X), np.abs(Y + 0.047))
seat = np.exp(-(((B - 0.0215) / 0.0011) ** 2))
c = mix(c, hexc('1a1712'), np.clip(seat * 0.9 + (B < 0.0205) * 0.85, 0, 1))
hg -= seat * 4
# dirt: hands around the button, runs under the screws, dust along the top, scratches
c = mix(c, hexc('5b4c30'), np.exp(-((np.maximum(B - 0.02, 0) / 0.014) ** 2)) * (0.18 + 0.5 * noise(h, w, 12, 8)) * (B > 0.0205))
e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
c = mix(c, hexc('6b5a38'), np.exp(-e / 14) * 0.4 * noise(h, w, 16, 11) + smooth(noise(h, w, 7, 5), 0.6, 1) * 0.18)
for sx in (-0.064, 0.064):
    c = mix(c, hexc('6a3d1c'), np.exp(-(((X - sx) / 0.0035) ** 2)) * smooth(-Y, 0.104, 0.107) * (1 - smooth(-Y, 0.108, 0.12)) * 0.5)
s = strokes(h, w, 40, 10, 70) * 0.5 + strokes(h, w, 80, 4, 16) * 0.4
c = mix(c, hexc('f0e8cf'), s * 0.5)
a.put(4, 4, c, np.clip(r + s * 0.1, 0, 1), 0.0, hg)
c, r, m, hg = plain(300, 300, 'cbbd92', 0.1, 0.45)
a.put(500, 4, mix(c, hexc('6b5a38'), smooth(noise(300, 300, 8, 8), 0.55, 1) * 0.3), r, m, hg)  # sides
c, r, m, hg = plain(200, 200, '2b2926', 0.2, 0.32)  # button: worn lighter in the middle
yy, xx = np.mgrid[0:200, 0:200] / 199 - 0.5
g = np.exp(-((np.hypot(xx, yy) / 0.24) ** 2))
s = strokes(200, 200, 50, 5, 40)
a.put(810, 4, mix(c, hexc('6d675c'), g * 0.35 + s * 0.25), r + g * 0.12, m, hg - g * 6)
c, r, m, hg = plain(120, 120, '9a9a94', 0.15, 0.36, 0.9)  # screw head with a slot
yy, xx = np.mgrid[0:120, 0:120] / 119 - 0.5
sl = 1 - smooth(np.abs(yy * 0.9 + xx * 0.43), 0.05, 0.075)
rust = noise(120, 120, 7, 7)
c = mix(c, hexc('6a3d1c'), smooth(rust, 0.5, 0.9) * 0.5 + smooth(np.hypot(xx, yy), 0.38, 0.5) * 0.4)
a.put(810, 210, mix(c, hexc('0d0b09'), sl * 0.92), r + rust * 0.15, 0.9 - sl * 0.8, -sl * 7)
a.put(500, 310, *plain(200, 200, '8b8d8a', 0.14, 0.55))  # cable
a.put(710, 340, *plain(120, 120, 'c9c9c4', 0.1, 0.25, 0.95))  # lamp bezel
a.put(500, 520, *plain(120, 200, 'dcd8cb', 0.08, 0.42))  # clips
a.save('intercom', 0.9)

# ---------------------------------------------------------------- museum niche: wood, a carved girih frieze, faded velvet, a keel-arched valance
a = Atlas(1024)
a.put(4, 4, *wood(300, 1016))
a.put(512, 464, *wood(250, 508, cells=4))
h, w = 144, 1016  # 7 tiles of eight-pointed stars and crosses in one row
c, r, m, hg = wood(h, w, cells=3)
k = np.linspace(0, 1, 60)[None, :]  # the two halves of the frieze meet end to end
c[:, -60:] = c[:, -60:] * (1 - k)[..., None] + c[:, 59::-1] * k[..., None]
yy, xx = np.mgrid[0:h, 0:w]
p = w / 7
x, y = (xx % p) - p / 2, (yy - h / 2) * (p / 126.0)


def star(x, y, q):
    return np.minimum(np.maximum(abs(x), abs(y)), (abs(x) + abs(y)) / 2**0.5) - q


d = star(x, y, p / 2**1.5)
strap = 1 - smooth(abs(d), 3.2, 6.0)
inner = 1 - smooth(abs(star(x, y, p * 0.17)), 1.6, 3.6)
boss = 1 - smooth(np.hypot(x, y), 5, 10)
frame = smooth(abs(yy - h / 2), 62, 65)
up = np.maximum.reduce([strap, inner * 0.7, boss * 0.8, frame])
up = blur(up, 0.8)
low = 1 - up
c = mix(c, hexc('150a05'), low * (0.55 + 0.2 * noise(h, w, 8, 50)))
c = mix(c, hexc('9a6a42'), np.clip(up - blur(up, 3), 0, 1) * 0.9)
a.put(4, 312, c, np.clip(r + low * 0.25, 0, 1), m, hg * 0.5 + up * 6)
# velvet 0.96 x 1.02 m: faded by years of light, still deep red where the bell stood and under the cornice
h, w = 530, 500
c, r, m, hg = felt(h, w, '7a1c22')
yy, xx = np.mgrid[0:h, 0:w]
X, Y = (xx + 0.5) / w * 0.96 - 0.48, (1 - (yy + 0.5) / h) * 1.02
nap = noise(h, w, 9, 7)
fade = smooth(Y, 0.98, 0.62) * smooth(abs(X), 0.5, 0.3)
c = mix(c, hexc('96504a'), fade * (0.34 + 0.22 * nap))
prof = np.interp(Y, [0, 0.012, 0.03, 0.07, 0.11, 0.128, 0.14, 0.15, 0.17, 0.2, 0.235, 0.255, 0.262], [0.071, 0.07, 0.062, 0.049, 0.042, 0.03, 0.014, 0.011, 0.015, 0.018, 0.015, 0.009, 0.0])
ghost = blur((abs(X) < prof).astype(float), 4)
c = mix(c, hexc('4c0d13') * (0.85 + 0.3 * nap[..., None]), ghost * 0.7)
edge = np.minimum(np.minimum(0.48 - abs(X), Y), 1.02 - Y)
c = c * (1 - 0.5 * np.exp(-np.maximum(edge, 0) / 0.035))[..., None]
c = mix(c, hexc('8d7c68'), np.exp(-Y / 0.02) * 0.25 * nap)
a.put(4, 464, c, r, 0.0, hg * 0.35)
c, r, m, hg = plain(120, 120, 'b8893a', 0.14, 0.32, 0.95)
a.put(512, 722, mix(c, hexc('4c3a1c'), smooth(noise(120, 120, 6, 6), 0.55, 0.9) * 0.6), r, m, hg)
u = np.linspace(-1, 1, 41)
top = 0.115 * np.clip(1 - np.abs(u) ** 2.6, 0, 1) ** 0.55 + 0.022 * np.exp(-np.abs(u) / 0.07)
valance = [(-0.48, 0.0), *[(0.44 * q, t) for q, t in zip(u, top)], (0.48, 0.0), (0.48, 0.17), (-0.48, 0.17)]
reg = [512, 850, 508, 150]
__import__('json').dump(dict(outline=[(float(x), float(y)) for x, y in valance], reg=reg), open(f'{out}/valance.json', 'w'))
w, h = reg[2:]
im = Image.new('L', (w * 4, h * 4), 0)
ImageDraw.Draw(im).polygon([((x + 0.48) / 0.96 * w * 4, (0.17 - y) / 0.17 * h * 4) for x, y in valance], fill=255)
e = edt(np.pad(np.asarray(im) > 127, ((0, 1), (0, 0))), sampling=(0.17 / h / 4, 0.96 / w / 4))[: h * 4]
e = blur(e.reshape(h, 4, w, 4).mean((1, 3)), 0.8)
c, r, m, hg = wood(h, w, cells=2)
g = np.exp(-(((e - 0.011) / 0.0022) ** 2))
c = mix(c, hexc('150a05'), g * 0.7)
c = mix(c, hexc('8a5c38'), np.exp(-e / 0.003) * 0.45)
a.put(reg[0], reg[1], c, r, m, hg * 0.5 - g * 4)
a.save('niche', 0.9)
Image.fromarray((np.clip(plain(32, 128, 'b8893a', 0.1)[0], 0, 1) * 255).astype('uint8')).save(f'{out}/plaque_base.png')  # blank: the game writes on it

# ---------------------------------------------------------------- old school desk (parta): many coats of paint, worn to the wood
def painted(h, w, col, under, wear, cells=6):
    """Oil paint over an older coat over wood, brushed along x; wear is 0..1, a number or a map."""
    c, r, _, hg = wood(h, w, '4e3825', '7a5b3e', '93714f', cells=cells)
    c = mix(c, hexc('4a3826'), noise(h, w, 6, 6) * 0.4)
    n = noise(h, w, h / 30, w / 70, 4) * 0.45 + noise(h, w, h / 5, w / 45, 2) * 0.55
    t = n + np.asarray(wear) * 1.15 - 0.86
    old, bare = smooth(t, 0.10, 0.14), smooth(t, 0.17, 0.23)
    brush = noise(h, w, h / 3, 5, 1)
    p = mix(np.ones((h, w, 3)) * hexc(col), hexc('0d0d0a'), noise(h, w, 5, 7) * 0.35)
    p = p * (0.9 + 0.2 * brush)[..., None]
    q = np.ones((h, w, 3)) * hexc(under) * (0.88 + 0.24 * brush)[..., None]
    p = p * (1 - old)[..., None] + q * old[..., None]
    c = p * (1 - bare)[..., None] + c * bare[..., None]
    s = strokes(h, w, 60, 10, 80) * 0.5 + strokes(h, w, 120, 4, 20) * 0.4
    c = mix(c, hexc('c9b48c'), s * 0.3 * (1 - bare))
    c = mix(c, hexc('1c1712'), smooth(noise(h, w, 9, 14), 0.62, 0.95) * 0.35)
    return c, np.clip(0.36 + 0.1 * brush + 0.3 * bare + 0.1 * s, 0, 1), 0.0, (1 - bare) * 0.7 + (1 - old) * 0.4 + brush * 0.5 + hg * 0.4 * bare


a = Atlas(1024)
# the whole writing side, 1.16 m wide: level strip 0.12, fixed board 0.22, two flaps 0.17 (m)
h, w = 447, 1016
yy, xx = np.mgrid[0:h, 0:w]
X, D = (xx + 0.5) / w * 1.16 - 0.58, (yy + 0.5) / h * 0.51
wear = np.full((h, w), 0.10)
for q in (0.12, 0.34, 0.51):  # edges of the boards
    wear += 0.55 * np.exp(-abs(D - q) / 0.006)
wear += 0.4 * np.exp(-(0.58 - abs(X)) / 0.008)
for s in (-0.29, 0.29):  # where two pupils laid their arms
    wear += 0.42 * np.exp(-((X - s) / 0.17) ** 2 - ((D - 0.44) / 0.07) ** 2)
c, r, m, hg = painted(h, w, '2b4a33', '4d6660', wear)
im = Image.new('L', (w * 4, h * 4), 0)
d = ImageDraw.Draw(im)
K = 4 * w / 1.16


def cut(pts, x, y, k, rot=0.0, width=5):
    ca, sa = np.cos(rot), np.sin(rot)
    q = [((x + 0.58 + k * (u * ca - v * sa)) * K, (y + k * (u * sa + v * ca)) * K) for u, v in pts]
    for i in range(3):  # gone over a few times by hand
        d.line([(u + rng.normal(0, 3), v + rng.normal(0, 3)) for u, v in q], fill=int(rng.uniform(150, 255)), width=width, joint='curve')


t = np.linspace(0, 2 * np.pi, 26)
heart = list(zip(np.sin(t) ** 3, -(13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) / 16))
cut(heart, 0.41, 0.225, 0.026, 0.12)
cut([(-1.7, 0.7), (1.8, -0.8)], 0.41, 0.225, 0.026, 0.12, 4)
cut([(1.3, -0.9), (1.8, -0.8), (1.55, -0.35)], 0.41, 0.225, 0.026, 0.12, 4)
cut(heart, -0.12, 0.40, 0.013, -0.25, 4)
for u in (-0.33, 0.33):  # noughts and crosses
    cut([(u, -1), (u, 1)], -0.42, 0.24, 0.032, 0.08, 4)
    cut([(-1, u), (1, u)], -0.42, 0.24, 0.032, 0.08, 4)
for u, v in ((-0.66, -0.66), (0, 0), (0.66, 0.0)):
    cut([(u - 0.2, v - 0.2), (u + 0.2, v + 0.2)], -0.42, 0.24, 0.032, 0.08, 4)
    cut([(u + 0.2, v - 0.2), (u - 0.2, v + 0.2)], -0.42, 0.24, 0.032, 0.08, 4)
for u, v in ((0.0, -0.66), (0.66, -0.66)):
    cut([(u + 0.22 * np.cos(q), v + 0.22 * np.sin(q)) for q in np.linspace(0, 6.6, 14)], -0.42, 0.24, 0.032, 0.08, 4)
cut([(np.cos(q), np.sin(q)) for q in np.pi / 2 + np.arange(6) * 4 * np.pi / 5], 0.12, 0.27, 0.017, 0.3, 4)
for i in range(7):
    cut([(0, -1), (0.1, 1)], 0.2 + i * 0.009, 0.435, 0.011, rng.normal(0, 0.1), 4)
g = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
c = mix(c, hexc('a88a62'), g * 0.75)
hg = hg - g * 3
# pen grooves and inkwell holes in the level strip, ink stains round the holes
for s in (-0.30, 0.30):
    q = np.hypot(np.maximum(abs(X - s) - 0.13, 0), (D - 0.062))
    k = 1 - smooth(q, 0.007, 0.0105)
    c = mix(c, hexc('17150f'), k * 0.75)
    hg -= k * 7
for s in (-0.08, 0.08):
    q = np.hypot(X - s, D - 0.062)
    c = mix(c, hexc('241a4a'), (1 - smooth(q, 0.024, 0.055)) * smooth(noise(h, w, 24, 50), 0.4, 0.6) * 0.75)
    c = mix(c, hexc('8a6a45'), (1 - smooth(q, 0.0245, 0.0275)) * 0.8)
    k = 1 - smooth(q, 0.0225, 0.0245)
    c = mix(c, hexc('060505'), k)
    hg -= k * 9
a.put(4, 4, c, r, m, hg)
a.put(4, 459, *painted(250, 1016, '5a3420', '7d6a4a', 0.12))  # brown boards
h, w = 180, 1016
yy, xx = np.mgrid[0:h, 0:w]
X, D = (xx + 0.5) / w * 1.1 - 0.55, (yy + 0.5) / h
wear = 0.12 + 0.35 * np.exp(-np.minimum(D, 1 - D) / 0.04) + sum(0.5 * np.exp(-((X - s) / 0.17) ** 2 - ((D - 0.55) / 0.36) ** 2) for s in (-0.27, 0.27))
a.put(4, 717, *painted(h, w, '5a3420', '7d6a4a', wear))  # seat
a.put(4, 905, *painted(112, 400, '5a3420', '7d6a4a', 0.40, cells=2))  # worn brown edges
a.put(412, 905, *painted(112, 300, '2b4a33', '4d6660', 0.42, cells=2))  # worn green edges
c, r, m, hg = plain(112, 100, '4a4640', 0.25, 0.5, 0.75)
a.put(720, 905, mix(c, hexc('2b4a33'), smooth(noise(112, 100, 8, 8), 0.45, 0.6) * 0.8), r, m, hg)  # hinges, painted over
a.put(828, 905, *plain(112, 90, '100c16', 0.2, 0.08))  # dark glass
a.put(926, 905, *plain(112, 94, '0c0a08', 0.2, 0.8))  # inside the desk
a.save('parta', 0.9)

# ---------------------------------------------------------------- old school globe: physical map (equirectangular, 1024 x 1024) and the stand
# land.png: Natural Earth land 1:50m (public domain) as a 1-bit equirectangular mask
W = 1024
land = np.asarray(Image.open(f'{__file__.rpartition("/")[0] or "."}/land.png').convert('L').resize((W, W), Image.BOX), float) / 255
land = smooth(blur(land, 0.6), 0.2, 0.8)
yy, xx = np.mgrid[0:W, 0:W]
lon, lat = (xx + 0.5) / W * 360 - 180, 90 - (yy + 0.5) / W * 180
cl = np.maximum(np.cos(np.radians(lat)), 0.03)


def spot(x, y, rx, ry, tilt=0.0):
    a = np.radians(tilt)
    u, v = (lon - x) * np.cos(np.radians(y)), lat - y
    return np.sqrt(((u * np.cos(a) + v * np.sin(a)) / rx) ** 2 + ((v * np.cos(a) - u * np.sin(a)) / ry) ** 2)


# lakes; the Aral Sea still at its size of 1960
for x, y, rx, ry, a in [(59.8, 45.0, 1.7, 1.9, 0), (74.5, 46.4, 2.2, 0.35, 5), (107.7, 53.5, 3.2, 0.4, 50), (33, -1.2, 1.5, 1.4, 0), (29.6, -6.2, 0.4, 2.9, 12), (34.5, -12, 0.4, 2.6, 0),
                        (-87, 44, 0.8, 2.3, 0), (-82.5, 45, 1.1, 1.6, 20), (-87.5, 47.6, 2.6, 0.7, 0), (-81, 42.2, 1.7, 0.5, 20), (-78, 43.6, 1.3, 0.5, 0), (-98, 53, 0.7, 2, 15), (-121, 66, 2.2, 1.0, 0), (-114, 61.7, 2.6, 0.6, 10), (31.5, 61, 1.1, 1.0, 0)]:
    land = land * smooth(spot(x, y, rx, ry, a), 0.85, 1.1)


wx, wy = (noise(W, W, 30, 50, 4) - 0.5) * 13, (noise(W, W, 30, 50, 4) - 0.5) * 13  # so that ranges are not straight


def ridge(pts, wide):
    d = np.full((W, W), 1e9)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        k = np.cos(np.radians((y0 + y1) / 2))
        dx, dy = (x1 - x0) * k, y1 - y0
        px, py = (lon + wx - x0) * k, lat + wy - y0
        t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.minimum(d, np.hypot(px - t * dx, py - t * dy))
    return np.exp(-((d / wide) ** 2))


rough = noise(W, W, 34, 60, 4)
fold = noise(W, W, 80, 130, 3)
high = np.zeros((W, W))
for pts, wide, hi in [
    ([(-150, 63), (-135, 60), (-120, 50), (-112, 42), (-106, 36), (-104, 26), (-98, 18)], 6, 0.8), ([(-122, 48), (-119, 37)], 2.5, 0.6), ([(-91, 15), (-84, 10)], 1.5, 0.5),
    ([(-75, 8), (-78, -2), (-76, -11), (-68, -18), (-69, -30), (-72, -45), (-73, -52)], 3.2, 1.0), ([(-82, 35), (-73, 43)], 2, 0.4), ([(-48, -18), (-42, -14)], 5, 0.4), ([(-65, 5), (-60, 4)], 3, 0.35),
    ([(6, 45), (14, 47)], 1.8, 0.8), ([(0, 42.6), (2, 42.4)], 1, 0.6), ([(20, 49), (25, 46)], 1.3, 0.5), ([(7, 60), (17, 68)], 2.2, 0.55), ([(59, 52), (60, 66)], 1.5, 0.5), ([(40, 43.4), (48, 41)], 1.3, 0.9),
    ([(30, 38.5), (42, 38.5), (52, 33), (60, 29)], 3, 0.65), ([(-8, 31), (8, 35)], 2, 0.6), ([(38, 14), (39, 7), (36, -2), (33, -10), (29, -28)], 4, 0.6), ([(16, -15), (18, -26)], 4, 0.35), ([(13, 6), (18, 20)], 3, 0.3),
    ([(68, 36), (74, 38), (80, 42), (88, 43)], 2.5, 0.95), ([(72, 36), (78, 32.5), (86, 28.5), (95, 29)], 2.6, 1.15), ([(80, 34), (88, 34), (98, 33)], 5.5, 0.95), ([(86, 49), (98, 50), (112, 52), (122, 57), (136, 62), (150, 66)], 4, 0.55), ([(98, 28), (104, 25), (100, 18)], 4, 0.5),
    ([(158, 54), (162, 58)], 1.6, 0.6), ([(137, 36), (140, 39)], 1.2, 0.6), ([(135, -4), (146, -6.5)], 1.6, 0.8), ([(102, 1), (98, 4)], 1, 0.4), ([(147, -36), (151, -28), (146, -18)], 2, 0.4), ([(168, -45), (172, -42)], 1.2, 0.7), ([(75, 14), (77, 20)], 3, 0.3), ([(45, 17), (44, 14)], 2.5, 0.5),
]:
    high = np.maximum(high, hi * ridge(pts, wide) * (0.2 + 0.7 * rough + 0.9 * fold))
dry = np.zeros((W, W))
for x, y, rx, ry in [(5, 23, 24, 8), (25, 24, 14, 8), (47, 23, 11, 8), (62, 40, 11, 5), (57, 32, 5, 4), (84, 40, 8, 3), (104, 43, 9, 4), (132, -25, 15, 7), (20, -24, 6, 6), (-111, 32, 7, 5), (-69, -25, 2, 6), (71, 27, 4, 3), (-68, -44, 3, 6)]:
    dry = np.maximum(dry, 1 - smooth(spot(x, y, rx, ry) + (rough - 0.5) * 0.7, 0.6, 1.15))
sea = np.ones((W, W, 3)) * hexc('86aebd')
far = edt(np.hstack([land, land, land]) < 0.5, sampling=(180 / W, 360 / W * 0.8))[:, W : 2 * W]
sea = mix(sea, hexc('6796ae'), smooth(far + (rough - 0.5) * 4, 1.5, 13))
sea = mix(sea, hexc('a9c8c8'), np.exp(-far / 1.1) * 0.8)
g = np.ones((W, W, 3)) * hexc('9aa277')
g = mix(g, hexc('7f9068'), smooth(rough, 0.45, 0.7) * 0.6)
g = mix(g, hexc('cfb878'), dry * 0.9)
g = mix(g, hexc('c0a068'), smooth(high, 0.14, 0.42) * 0.95)
g = mix(g, hexc('9a7048'), smooth(high, 0.4, 0.75) * 0.9)
g = mix(g, hexc('74503a'), smooth(high, 0.8, 1.1) * 0.9)
cold = np.maximum(smooth(-lat, 62, 66), np.maximum(1 - smooth(spot(-41, 73, 13, 12), 0.75, 1.0), 0))
g = mix(g, hexc('dcdcc9'), np.maximum(cold, smooth(lat + rough * 6, 76, 82)) * 0.95)
g *= (0.95 + 0.1 * rough)[..., None]
c = sea + (g - sea) * land[..., None]
coast = np.clip(1 - abs(land - 0.5) * 2, 0, 1)
c = mix(c, hexc('47606a'), coast * 0.55)
# rivers
im = Image.new('L', (W, W * 1), 0)
d = ImageDraw.Draw(im)
for pts in [[(73, 38), (68, 37), (65, 38.5), (62, 41), (60, 43.5)], [(77, 41.5), (71, 40.7), (68, 42), (65, 45), (61.5, 46)], [(33, 0), (32, 5), (32.5, 15), (31, 20), (33, 26), (31, 31)], [(-73, -4), (-65, -3), (-58, -3), (-51, -1)], [(-95, 47), (-90, 40), (-91, 33), (-90, 29.5)],
            [(33, 57), (45, 56), (49, 54), (46, 49), (48, 46)], [(84, 52), (82, 57), (70, 61), (68, 66)], [(95, 52), (92, 60), (87, 67), (83, 71)], [(107, 54), (120, 60), (127, 64), (126, 72)], [(96, 34), (104, 37), (110, 40), (111, 35), (118, 37.5)], [(95, 33), (100, 27), (110, 30), (121, 31.5)],
            [(79, 31), (83, 26), (89, 24)], [(75, 33), (71, 30), (68, 25)], [(27, -11), (25, 0), (18, 1), (13, -6)], [(-9, 10), (-4, 15), (0, 17), (4, 12), (6, 5)], [(9, 48), (17, 48), (19, 45), (29, 45)], [(-120, 61), (-128, 66), (-135, 69)]]:
    d.line([((x + 180) / 360 * W, (90 - y) / 180 * W) for x, y in pts], fill=255, width=1, joint='curve')
c = mix(c, hexc('4f7f96'), np.asarray(im, float) / 255 * land * 0.6)
# grid every 15 degrees, equator and tropics; the paper gores
px = 360 / W
dlon = abs((lon + 7.5) % 15 - 7.5) * cl / px
dlat = abs((lat + 7.5) % 15 - 7.5) / px * 2
line = np.maximum(np.clip(0.75 - dlon, 0, 1) * (abs(lat) < 80), np.clip(1.3 - dlat, 0, 1))
line = np.maximum(line, np.clip(2.2 - abs(lat) / px * 2, 0, 1) * 1.4)
for q in (23.44, 66.56):
    line = np.maximum(line, np.clip(1.4 - abs(abs(lat) - q) / px * 2, 0, 1) * (lon % 3 < 1.6))
c = mix(c, hexc('4a5552'), np.clip(line, 0, 1) * 0.42)
gore = np.clip(1.2 - abs((lon + 15 + 1.1) % 30 - 15) * cl / px, 0, 1)
c = mix(c, hexc('5b4a30'), gore * 0.3)
# yellowed varnish, darker on top with dust, finger-worn over Central Asia, scratches
c = mix(c, np.repeat(c.mean(2, keepdims=True), 3, 2), np.full((W, W), 0.22))
c = c * (1 - 0.24 * np.array([0.25, 0.55, 1.35]))
c = mix(c, hexc('7a5c2e'), noise(W, W, 7, 9) * 0.22 + smooth(noise(W, W, 24, 40), 0.7, 0.95) * 0.3)
worn = (1 - smooth(spot(66, 40.5, 5.5, 4) + (noise(W, W, 60, 90) - 0.5) * 0.9, 0.35, 1.15)) * 0.24
c = mix(c, hexc('d9cba4'), worn)
s = strokes(W, W, 34, 10, 60) * 0.6 + strokes(W, W, 110, 3, 16) * 0.5
c = mix(c, hexc('e4d9b8'), s * 0.6)
a = Atlas(W)
a.put(0, 0, c, np.clip(0.27 + 0.14 * noise(W, W, 9, 12) + s * 0.25 + worn * 0.5, 0, 1), 0.0, high * land * 1.2 - s * 0.8 - gore * 0.5)
a.save('globe', 0.6)

a = Atlas(512)
a.put(4, 4, *wood(300, 504, cells=6))
c, r, m, hg = plain(56, 504, 'b8893a', 0.12, 0.34, 0.95)
xx = np.arange(504) / 504 * 180
yy = np.arange(56)[:, None] / 56
tick = np.maximum((abs((xx + 2.5) % 5 - 2.5) < 0.24) * (yy > 0.68), (abs((xx + 5) % 10 - 5) < 0.3) * (yy > 0.45)) * (yy < 0.9)
rim = np.maximum(abs(yy - 0.9) < 0.02, abs(yy - 0.12) < 0.02)
k = np.maximum(tick, rim * np.ones(504)).astype(float)
c = mix(c, hexc('4c3a1c'), smooth(noise(56, 504, 3, 20), 0.55, 0.9) * 0.55)
a.put(4, 312, mix(c, hexc('2a1d0a'), k * 0.8), r, m, hg - k * 1.5)
c, r, m, hg = plain(120, 200, 'b8893a', 0.14, 0.32, 0.95)
a.put(4, 376, mix(c, hexc('4c3a1c'), smooth(noise(120, 200, 6, 8), 0.55, 0.9) * 0.6), r, m, hg)
a.save('globestand', 0.8)

# ---------------------------------------------------------------- packing boxes: corrugated board, brown tape, newsprint, a rolled suzani
def board(h, w, col='a98254', flutes='x', edge=True, dark=1.0):
    n = noise(h, w, 5, 6)
    c = mix(np.ones((h, w, 3)) * hexc(col) * dark, hexc('8a6438') * dark, n * 0.45)
    c *= (0.95 + 0.1 * noise(h, w, h / 2.5, w / 6, 2))[..., None]
    yy, xx = np.mgrid[0:h, 0:w]
    k = 0.5 + 0.5 * np.sin((xx if flutes == 'x' else yy) * 2 * np.pi / 6.2)
    c *= (0.985 + 0.03 * k)[..., None]
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
    if edge:  # rubbed corners
        c = mix(c, hexc('cdb088') * dark, np.exp(-e / 2.5) * smooth(noise(h, w, h / 12, w / 12, 3), 0.35, 0.6) * 0.8)
        c = mix(c, hexc('5c4022') * dark, np.exp(-e / 16) * n * 0.45)
    c = mix(c, hexc('5e4526') * dark, smooth(noise(h, w, 4, 5), 0.62, 0.78) * 0.17)  # old stains
    dent = noise(h, w, 3, 4, 2) * 5
    fold = strokes(h, w, 7, 30, 120, width=3)
    c = mix(c, hexc('d0b48c') * dark, blur(fold, 0.6) * 0.35)
    s = strokes(h, w, 40, 6, 40)
    c = mix(c, hexc('cbb089') * dark, s * 0.25)
    return c, 0.86 + 0.08 * n, 0.0, dent + k * 0.35 - blur(fold, 1) * 1.2 - s * 0.3


a = Atlas(1024)
h, w = 364, 500
c, r, m, hg = board(h, w)
im = Image.new('L', (w * 3, h * 3), 0)  # "this side up" arrows and a glass, stamped in black ink
d = ImageDraw.Draw(im)
for ox in (1130, 1250):
    d.polygon([(ox, 690), (ox - 44, 760), (ox - 16, 760), (ox - 16, 850), (ox + 16, 850), (ox + 16, 760), (ox + 44, 760)], fill=255)
d.rectangle([1080, 872, 1300, 884], fill=255)
d.polygon([(950, 690), (1050, 690), (1034, 780), (966, 780)], fill=255)
d.rectangle([995, 780, 1005, 860], fill=255)
d.rectangle([960, 860, 1040, 872], fill=255)
d.line([(1010, 690), (992, 722), (1008, 742), (996, 770)], fill=0, width=7)
g = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255 * (0.35 + 0.65 * smooth(noise(h, w, 50, 70), 0.3, 0.55))
a.put(4, 4, mix(c, hexc('2a231c'), g * 0.82), r, m, hg)
a.put(512, 4, *board(364, 500))
a.put(4, 376, *board(364, 384))
a.put(396, 376, *board(192, 500))
h, w = 24, 500  # the cut edge: a wavy sheet between two flat ones
yy, xx = np.mgrid[0:h, 0:w]
wave = abs(yy - 11.5 - 7.5 * np.sin(xx * 2 * np.pi / 14)) < 2.2
k = np.maximum(wave, (yy < 3.5) | (yy > 19.5)).astype(float)
c = np.ones((h, w, 3)) * hexc('2e2113')
c = mix(c, hexc('b9925f'), blur(k, 0.5))
a.put(396, 576, c, np.full((h, w), 0.9), 0.0, k * 2)
h, w = 48, 500
c = np.ones((h, w, 3)) * hexc('8a5a2a') * (0.9 + 0.2 * noise(h, w, 2, 12))[..., None]
yy, xx = np.mgrid[0:h, 0:w]
wr = strokes(h, w, 26, 8, 50, ang=1.3)
c = mix(c, hexc('c08a4c'), wr * 0.4 + np.exp(-np.minimum(yy, h - 1 - yy) / 1.5) * 0.3)
a.put(396, 608, c, 0.22 + 0.2 * noise(h, w, 4, 20) + wr * 0.2, 0.0, wr * 1.2 + noise(h, w, 2, 14) * 1.5)
a.put(4, 748, *board(268, 400, dark=0.8, edge=False))  # inside
h, w = 352, 300  # newsprint: columns of grey lines, nothing to read
im = Image.new('L', (w * 2, h * 2), 0)
d = ImageDraw.Draw(im)
y = 10
while y < h * 2 - 40:
    if rng.random() < 0.22:
        d.rectangle([14 + 196 * rng.integers(0, 2), y, 14 + 196 * 2 + 170, y + 12], fill=230)
        y += 26
        continue
    for col in range(3):
        x0 = 14 + col * 196
        if (y // 130 + col * 2) % 5 == 0:
            d.rectangle([x0, y, x0 + 176, y + 9], fill=int(rng.uniform(90, 190)))
            continue
        x = x0
        while x < x0 + 170:
            q = rng.uniform(8, 30)
            d.rectangle([x, y, min(x + q, x0 + 176), y + 3.4], fill=175)
            x += q + 5
    y += 9
ink = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
crease = np.zeros((h, w))
yy, xx = np.mgrid[0:h, 0:w]
for _ in range(34):  # hard folds: sums of slanted planes
    t, q = rng.uniform(0, np.pi), rng.uniform(-150, 150)
    crease += abs((xx - w / 2) * np.cos(t) + (yy - h / 2) * np.sin(t) - q) * rng.uniform(-0.16, 0.16)
crease -= blur(crease, 25)
c = np.ones((h, w, 3)) * hexc('b7b09c') * (0.9 + 0.2 * noise(h, w, 5, 5))[..., None]
c = mix(c, hexc('3a3a38'), ink * 0.72)
lap = np.clip(crease - blur(crease, 2.5), -1, 1)
c = np.clip(c * (1 + 0.5 * lap[..., None]), 0, 1)
a.put(412, 664, c, np.full((h, w), 0.92), 0.0, crease * 0.9)
h, w = 200, 300  # suzani: red rosettes and leaves on cream
im = Image.new('RGB', (w * 3, h * 3), (214, 200, 168))
d = ImageDraw.Draw(im)
for i in range(4):
    for j in range(3):
        x, y = (i + 0.5 * (j % 2)) * 225 + 60, j * 200 + 100
        for q, col in ((88, (38, 52, 44)), (80, (138, 28, 34)), (52, (214, 200, 168)), (44, (176, 72, 40)), (22, (38, 40, 70))):
            pts = [(x + q * (1 + 0.1 * np.cos(10 * t)) * np.cos(t), y + q * (1 + 0.1 * np.cos(10 * t)) * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 80)]
            d.polygon(pts, fill=col)
        d.ellipse([x + 104, y - 14, x + 122, y + 14], fill=(60, 84, 52))
        d.ellipse([x + 104, y + 70, x + 124, y + 100], fill=(138, 28, 34))
c = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
xx = np.arange(w)
rib = 0.5 + 0.5 * np.sin(xx * 2 * np.pi / 2.7)[None, :] * np.ones((h, 1))
c = c * (0.8 + 0.12 * rib + 0.16 * noise(h, w, 4, 6))[..., None]
a.put(720, 664, c, np.full((h, w), 0.9), 0.0, rib * 0.5 + noise(h, w, 4, 5) * 2)
h = w = 100  # end of the roll
yy, xx = np.mgrid[0:h, 0:w]
q, t = np.hypot(xx - 49.5, yy - 49.5), np.arctan2(yy - 49.5, xx - 49.5)
sp = 0.5 + 0.5 * np.cos((q / 7.5 - t / (2 * np.pi)) * 2 * np.pi)
a.put(720, 872, mix(np.ones((h, w, 3)) * hexc('c9bb98'), hexc('2c1a14'), smooth(sp, 0.55, 1) * 0.85), np.full((h, w), 0.92), 0.0, -smooth(sp, 0.5, 1) * 3)
a.put(828, 872, *wood(100, 192, cells=3))
a.save('boxes', 0.9)

# ---------------------------------------------------------------- bed: quilted ko'rpa (1.27 x 1.57 m, blue satin and plain cotton back), sheet, pillow, wood
a = Atlas(1024)


def quilt(h, w):
    """Diamond stitching every 0.157 m: height of the padding and the stitched line itself."""
    yy, xx = np.mgrid[0:h, 0:w]
    X, Y = (xx + 0.5) / w * 1.27, (yy + 0.5) / h * 1.57
    p, q = (X + Y) / 0.157, (X - Y) / 0.157
    dp, dq = abs(p - np.round(p)), abs(q - np.round(q))
    e = np.minimum(dp, dq)
    puff = (np.sin(np.pi * (p % 1)) * np.sin(np.pi * (q % 1))) ** 0.45
    along = np.where(dp < dq, q, p) * 14
    stitch = (e < 0.018) * (along % 1 < 0.6)
    pucker = np.exp(-e / 0.09) * (noise(h, w, 90, 74, 2) - 0.5)
    return X, Y, puff, stitch.astype(float), pucker, e


h, w = 640, 500
X, Y, puff, stitch, pucker, e = quilt(h, w)
im = Image.new('RGB', (w * 3, h * 3), (40, 70, 116))
d = ImageDraw.Draw(im)
k = 3 * w / 1.27


def petal(x, y, r, l, wd, ang, col):
    t = np.linspace(0, 2 * np.pi, 22)
    u, v = r + l * (0.5 + 0.5 * np.cos(t)), wd * np.sin(t) * (1 + 0.35 * np.cos(t))
    d.polygon([((x + a * np.cos(ang) - b * np.sin(ang)) * k, (y + a * np.sin(ang) + b * np.cos(ang)) * k) for a, b in zip(u, v)], fill=col)


# one flower in every other diamond, a sprig between them
for i in range(-2, 22):
    for j in range(-12, 12):
        x, y = (i + 1 + j) * 0.157 / 2, (i - j) * 0.157 / 2
        if not (-0.1 < x < 1.37 and -0.1 < y < 1.67):
            continue
        if (i + j) % 2 == 0:
            for q in range(8):
                petal(x, y, 0.004, 0.034, 0.0095, q * np.pi / 4 + 0.2, (120, 146, 178))
            for q in range(8):
                petal(x, y, 0.003, 0.021, 0.006, q * np.pi / 4 + 0.2, (204, 206, 204))
            d.ellipse([(x - 0.007) * k, (y - 0.007) * k, (x + 0.007) * k, (y + 0.007) * k], fill=(196, 158, 84))
        else:
            for s in (-1, 1):
                for q in range(3):
                    petal(x, y + (q - 1) * 0.017, 0.003, 0.02, 0.0055, (0.6 if s > 0 else np.pi - 0.6) * (1 if q else 1), (84, 114, 152))
            d.line([(x * k, (y - 0.028) * k), (x * k, (y + 0.034) * k)], fill=(84, 114, 152), width=5)
            petal(x, y - 0.026, 0.0, 0.016, 0.005, -np.pi / 2, (196, 158, 84))
c = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
c = c * (0.78 + 0.26 * puff + 0.1 * noise(h, w, 6, 5))[..., None]
yy, xx = np.mgrid[0:h, 0:w]
rim = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) * 1.27 / w
c = mix(c, hexc('1e3557'), (rim < 0.03) * 0.9)  # border
c = mix(c, hexc('c8b27a'), stitch * 0.5)
a.put(4, 4, c, 0.36 + 0.12 * noise(h, w, 8, 6) + 0.1 * (1 - puff), 0.0, puff * 7 + pucker * 5 - stitch * 1.0)
h, w = 640, 508
X, Y, puff, stitch, pucker, e = quilt(h, w)
c = np.ones((h, w, 3)) * hexc('e2d8c2') * (0.8 + 0.2 * puff + 0.08 * noise(h, w, 5, 5))[..., None]
yy, xx = np.mgrid[0:h, 0:w]
weave = noise(h, w, h / 2.2, w / 2.2, 1)
c = mix(c * (0.96 + 0.08 * weave)[..., None], hexc('4a6a9a'), stitch * 0.7)
a.put(512, 4, c, np.full((h, w), 0.94), 0.0, puff * 6 + pucker * 6 + weave * 0.4)


def linen(h, w, wr):
    n = noise(h, w, 4, 5)
    c = np.ones((h, w, 3)) * hexc('f0ede4') * (0.93 + 0.07 * n)[..., None]
    f = np.zeros((h, w))
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(wr):  # soft creases
        t, x0, y0, l = rng.uniform(0, np.pi), rng.uniform(0, w), rng.uniform(0, h), rng.uniform(30, 110)
        u, v = (xx - x0) * np.cos(t) + (yy - y0) * np.sin(t), (yy - y0) * np.cos(t) - (xx - x0) * np.sin(t)
        f += np.exp(-((v + 0.004 * u * u / 3) / rng.uniform(2.5, 6)) ** 2 - (u / l) ** 2) * rng.uniform(0.5, 1.4)
    c = c * (1 - 0.05 * np.clip(blur(f, 4) - f, 0, 1) - 0.03 * f)[..., None]
    return c, np.full((h, w), 0.93), 0.0, f * 2.6 + noise(h, w, h / 2, w / 2, 1) * 0.25


a.put(4, 650, *linen(370, 500, 46))
c, r, m, hg = linen(220, 300, 26)
a.put(512, 650, c, r, m, hg)
a.put(820, 650, *wood(220, 200, '3a2212', '6f4527', '95653d', cells=5))
a.put(512, 880, *wood(140, 508, '3a2212', '6f4527', '95653d', cells=4))
a.save('bed', 0.8)

# ---------------------------------------------------------------- "paxta" tea set: cobalt glaze, white cotton bolls edged with gold
COBALT, GOLD, MILK = (17, 36, 94), (206, 160, 72), (244, 243, 238)


def boll(d, x, y, s, lean=0.0):
    """An open cotton boll with two leaves, s = height in px."""
    ca, sa = np.cos(lean), np.sin(lean)
    P = lambda u, v: (x + s * (u * ca - v * sa), y + s * (u * sa + v * ca))
    t = np.linspace(0, 2 * np.pi, 40)

    def leaf(u, v, l, wd, ang, col, grow=0.0):
        q = l * (0.5 - 0.5 * np.cos(t)) + grow * -np.cos(t), (wd * np.sin(t) * (0.6 + 0.4 * np.sin(t / 2))) + grow * np.sin(t)
        d.polygon([P(u + a * np.cos(ang) - b * np.sin(ang), v + a * np.sin(ang) + b * np.cos(ang)) for a, b in zip(*q)], fill=col)

    d.line([P(0, 0.3), P(0.02, 0.62)], fill=GOLD, width=max(2, int(s * 0.035)))
    for m in (-1, 1):
        leaf(0.02 * m, 0.42, 0.52, 0.12, np.pi / 2 - m * 1.15, GOLD, 0.022)
        leaf(0.02 * m, 0.42, 0.52, 0.12, np.pi / 2 - m * 1.15, MILK)
        d.line([P(0.05 * m, 0.44), P(0.4 * m, 0.6)], fill=COBALT, width=max(1, int(s * 0.014)))
    lobes = [(-0.24, 0.06, 0.2, 0.24), (0.24, 0.06, 0.2, 0.24), (-0.13, -0.2, 0.19, 0.24), (0.13, -0.2, 0.19, 0.24), (0, 0.08, 0.2, 0.27)]
    for grow, col in ((0.028, GOLD), (0, MILK)):
        for u, v, a, b in lobes:
            d.polygon([P(u + (a + grow) * np.cos(q), v + (b + grow) * np.sin(q)) for q in t], fill=col)
    for u, v, a, b in lobes[::-1]:
        d.line([P(u + a * 0.98 * np.cos(q), v + b * 0.98 * np.sin(q)) for q in np.linspace(np.pi * 1.1, np.pi * 1.9, 14)], fill=(120, 138, 190), width=max(2, int(s * 0.016)))
        d.line([P(u, v - b * 0.4), P(u, v + b * 0.35)], fill=(190, 198, 218), width=max(1, int(s * 0.012)))
    for q in (-0.75, -0.38, 0, 0.38, 0.75):  # the dry husk
        leaf(0, 0.38, 0.24, 0.055, -np.pi / 2 + q * 1.35, GOLD)


def porcelain(w, h, draw, k=3):
    im = Image.new('RGB', (w * k, h * k), COBALT)
    draw(ImageDraw.Draw(im), w * k, h * k)
    c = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
    blue = np.clip((c[..., 2] - c[..., 0]) * 3, 0, 1)
    gold = np.clip((c[..., 0] - c[..., 2]) * 3, 0, 1)
    pool = noise(h, w, 5, 9)
    c = c * (1 + (pool - 0.5)[..., None] * 0.35 * blue[..., None])
    c = mix(c, hexc('6d5a30'), gold * smooth(noise(h, w, h / 8, w / 8), 0.6, 0.8) * 0.5)  # gold rubbed off in places
    return c, 0.1 + 0.05 * pool + 0.14 * gold, gold * 0.75, (1 - blue) * 0.5


def band(d, w, y, t, col):
    d.rectangle([0, y - t / 2, w, y + t / 2], fill=col)


def body(d, w, h):
    n = 6
    for i in range(n):
        x = (i + 0.5) * w / n
        boll(d, x, h * 0.45, h * 0.37)
        for m in (0, w):  # the seam
            boll(d, x - w / n / 2 + (m if i == 0 else 0), h * 0.52, h * 0.15, np.pi)
        for u, v in ((-0.5, -0.27), (-0.5, 0.36)):
            for q in range(6):
                a_ = q * np.pi / 3
                cx, cy = x + u * w / n + np.cos(a_) * h * 0.022, h * (0.5 + v) + np.sin(a_) * h * 0.022
                d.ellipse([cx - h * 0.011, cy - h * 0.011, cx + h * 0.011, cy + h * 0.011], fill=MILK)
            cx, cy = x + u * w / n, h * (0.5 + v)
            d.ellipse([cx - h * 0.011, cy - h * 0.011, cx + h * 0.011, cy + h * 0.011], fill=GOLD)
    m = 48
    for i in range(m):  # scallops under the neck
        x = (i + 0.5) * w / m
        d.pieslice([x - w / m * 0.48, h * 0.035, x + w / m * 0.48, h * 0.125], 0, 180, fill=MILK)
        d.ellipse([x - 7, h * 0.135, x + 7, h * 0.135 + 14], fill=GOLD)
    band(d, w, h * 0.075, h * 0.014, GOLD)
    band(d, w, h * 0.012, h * 0.03, GOLD)
    band(d, w, h * 0.9, h * 0.012, GOLD)
    band(d, w, h * 0.925, h * 0.012, MILK)
    band(d, w, h * 0.985, h * 0.03, MILK)


def bowl(d, w, h):
    n = 5
    for i in range(n):
        x = (i + 0.5) * w / n
        boll(d, x, h * 0.46, h * 0.5)
        x -= w / n / 2
        for s in ((x, x + w) if i == 0 else (x,)):
            for q in range(8):
                a_ = q * np.pi / 4
                d.line([(s, h * 0.5), (s + np.cos(a_) * h * 0.13, h * 0.5 + np.sin(a_) * h * 0.13)], fill=MILK if q % 2 else GOLD, width=9)
            d.ellipse([s - 13, h * 0.5 - 13, s + 13, h * 0.5 + 13], fill=GOLD)
    band(d, w, h * 0.02, h * 0.06, GOLD)
    band(d, w, h * 0.085, h * 0.018, MILK)
    band(d, w, h * 0.9, h * 0.02, GOLD)
    band(d, w, h * 0.985, h * 0.05, MILK)


def lid(d, w, h):
    c = w / 2
    for i in range(6):
        a_ = i * np.pi / 3
        boll(d, c + np.cos(a_) * w * 0.29, c + np.sin(a_) * w * 0.29, w * 0.2, a_ + np.pi / 2)
    for q, t, col in ((0.492, 16, GOLD), (0.46, 7, MILK), (0.155, 9, GOLD)):
        d.ellipse([c - w * q, c - w * q, c + w * q, c + w * q], outline=col, width=t)


a = Atlas(1024)
a.put(4, 4, *porcelain(1016, 360, body))
a.put(4, 372, *porcelain(1016, 190, bowl))
a.put(4, 570, *porcelain(300, 300, lid))
c, r, m, hg = plain(200, 200, 'f1f0ea', 0.04, 0.1)
yy, xx = np.mgrid[0:200, 0:200]
c = mix(c, hexc('b98a4e'), (1 - smooth(np.hypot(xx - 100, yy - 100), 10, 60)) * 0.22)  # tea stain at the bottom
a.put(312, 570, c, r, 0.0, 0.0)
c, r, m, hg = plain(120, 120, 'cfa24a', 0.1, 0.2, 0.9)
a.put(520, 570, c, r, m, hg)
c, r, m, hg = plain(120, 200, '13265f', 0.14, 0.11)
a.put(312, 780, c, r, 0.0, 0.0)
yy, xx = np.mgrid[0:120, 0:120]
q = np.hypot(xx - 60, yy - 60) / 60
c = np.ones((120, 120, 3)) * hexc('5e2c0a')
c = mix(c, hexc('a35c1a'), smooth(q, 0.55, 1.0))
a.put(520, 700, c, np.full((120, 120), 0.04))
a.put(520, 830, *plain(60, 120, 'cbb79a', 0.1, 0.9))  # bare clay in the chip and under the foot
# tray: pressed brass-coloured tin, a girih star engraved in the middle
n = 372
yy, xx = np.mgrid[0:n, 0:n]
x, y = xx - n / 2 + 0.5, yy - n / 2 + 0.5
q, t = np.hypot(x, y) / (n / 2), np.arctan2(y, x)
c, r, m, hg = plain(n, n, 'c9b27c', 0.08, 0.27, 0.95)
line = np.zeros((n, n))
for k, R in ((8, 0.62), (8, 0.36), (16, 0.2)):
    for s in range(2 if k == 8 else 1):
        a_ = (t + s * np.pi / k + np.pi / k) % (2 * np.pi / k) - np.pi / k
        line = np.maximum(line, 1 - smooth(abs(q * np.cos(a_) * (1.0 + 0.0) - R * np.cos(np.pi / k)), 0.004, 0.011))
line = line * (q < 0.68)
for R in (0.7, 0.735, 0.86, 0.885):
    line = np.maximum(line, 1 - smooth(abs(q - R), 0.003, 0.009))
petals = (1 - smooth(abs(np.hypot((q - 0.8) / 0.045, ((t + np.pi / 28) % (np.pi / 14) - np.pi / 28) / 0.085) - 1), 0.1, 0.28))
line = np.maximum(line, petals)
c = mix(c, hexc('4a3a1a'), line * 0.65)
c = mix(c, hexc('8d7a4e'), smooth(noise(n, n, 6, 6), 0.55, 0.85) * 0.4)
s = strokes(n, n, 70, 10, 60)
a.put(648, 570, c, np.clip(r + line * 0.2 + s * 0.12, 0, 1), m, -line * 1.2 - s * 0.3)
for b in (a.c, a.r, a.m):  # patterns run round without a seam
    b[:562, :4], b[:562, 1020:] = b[:562, 1016:1020], b[:562, 4:8]
    b[:4], b[364:372] = b[4], b[363]
a.save('tea', 0.8)

# ---------------------------------------------------------------- the guard's cap: worn navy wool, ribbed black band, lacquered peak
def wool(h, w, col='212a3c'):
    yy, xx = np.mgrid[0:h, 0:w]
    twill = 0.5 + 0.5 * np.sin((xx + yy) * 2 * np.pi / 5.0 + noise(h, w, 9, 9) * 3)
    f = blur(rng.random((h, w)), 0.6)
    f = (f - f.mean()) / f.std() * 0.13 + 0.5
    c = np.ones((h, w, 3)) * hexc(col) * (0.66 + 0.2 * twill + 0.3 * f + 0.24 * noise(h, w, 4, 4))[..., None]
    lint = smooth(blur((rng.random((h, w)) > 0.9985).astype(float), 0.7), 0.1, 0.3)
    return mix(c, hexc('77808f'), lint * 0.35), np.full((h, w), 0.93), 0.0, twill * 0.5 + f


def seam(c, hg, d, along):
    """d: signed distance in px from a seam; a groove and a row of stitches on each side of it."""
    hg = hg - 5 * np.exp(-(d / 2.2) ** 2) + 1.6 * np.exp(-((abs(d) - 7) / 5) ** 2)
    st = (1 - smooth(abs(abs(d) - 9), 0.6, 1.8)) * smooth(np.sin(along * 2 * np.pi / 11), -0.5, 0.1)
    c = mix(c, c * 0.45, np.exp(-(d / 2.4) ** 2))
    return mix(c, hexc('3a4862'), st * 0.7), hg - 1.2 * st


a = Atlas(1024)
h, w = 210, 1016
yy, xx = np.mgrid[0:h, 0:w].astype(float)
c, r, m, hg = wool(h, w)
for u in (0.0, 0.25, 0.5, 0.75, 1.0):
    c, hg = seam(c, hg, xx - u * w, yy)
c = mix(c, hexc('5c6578'), smooth(noise(h, w, 3, 14), 0.45, 0.8) * np.exp(-yy / 9) * 0.5)  # rubbed along the top edge
c = c * (1 - 0.35 * np.exp(-(h - yy) / 14))[..., None]
a.put(4, 4, c, r, m, hg)
n = 420
yy, xx = np.mgrid[0:n, 0:n].astype(float)
c, r, m, hg = wool(n, n)
q = np.hypot(xx - n / 2, yy - n / 2) / (n / 2)
c = mix(c, hexc('5c6578'), smooth(noise(n, n, 7, 7), 0.4, 0.8) * smooth(q, 0.86, 1.0) * 0.4)
c = mix(c, hexc('6f7480'), smooth(noise(n, n, 4, 4), 0.5, 0.9) * 0.1)
c, hg = seam(c, hg, (q - 0.95) * n / 2, np.arctan2(yy - n / 2, xx - n / 2) * n / 2)
a.put(4, 222, c, r, m, hg)
h, w = 96, 1016
yy, xx = np.mgrid[0:h, 0:w].astype(float)
rib = 0.5 + 0.5 * np.cos(yy * 2 * np.pi / 6)
wv = 0.5 + 0.5 * np.cos(xx * 2 * np.pi / 4 + np.floor(yy / 6) * np.pi)
c = np.ones((h, w, 3)) * hexc('15161a') * (0.55 + 0.5 * rib + 0.2 * wv + 0.25 * noise(h, w, 2, 10))[..., None]
a.put(4, 650, c, 0.55 + 0.2 * (1 - rib), 0.0, rib * 1.8 + wv * 0.5)
h, w = 180, 580
yy, xx = np.mgrid[0:h, 0:w].astype(float)  # peak, from above: top row is the outer edge
c, r, m, hg = plain(h, w, '0d0e11', 0.2, 0.12)
scr = strokes(h, w, 60, 10, 90)
edge = smooth(-yy, -22, -14)
c = mix(c, hexc('3c3e44'), np.clip(scr * 0.25 + edge * smooth(noise(h, w, 3, 20), 0.55, 0.8) * 0.5, 0, 1))
a.put(436, 222, c, np.clip(r + scr * 0.25 + 0.12 * smooth(noise(h, w, 5, 12), 0.5, 0.9), 0, 1), 0.0, hg * 0.3 + 4 * np.exp(-((yy - 10) / 5) ** 2) - 3 * np.exp(-((yy - 19) / 2.5) ** 2))
h, w = 44, 1016
yy, xx = np.mgrid[0:h, 0:w].astype(float)  # braided gold cord: three strands
best, col = np.zeros((h, w)), np.zeros((h, w))
for k in range(3):
    ph = xx * 2 * np.pi / 48 + k * 2 * np.pi / 3
    d = abs(((yy / h) - 0.5) - 0.27 * np.sin(ph)) / 0.2
    z = np.sqrt(np.clip(1 - d * d, 0, 1)) * (0.75 + 0.25 * np.cos(2 * ph))
    tw = 0.5 + 0.5 * np.sin((xx * np.sign(np.cos(ph)) + yy * 1.6) * 2 * np.pi / 6)
    col = np.where(z > best, z * (0.75 + 0.25 * tw), col)
    best = np.maximum(best, z)
c = np.ones((h, w, 3)) * hexc('d6a849') * (0.12 + 0.95 * col)[..., None]
a.put(4, 754, c, 0.42 - 0.1 * col, 0.75 * smooth(best, 0.1, 0.4), (best + 0.25 * col) * 7)
n = 216
k = 4
im = Image.new('L', (n * k, n * k), 0)
d = ImageDraw.Draw(im)
s_ = lambda *p: [(n * k * (0.5 + x), n * k * (0.5 + y)) for x, y in p]
t = np.linspace(0, 1, 16)
side = [(0.17 * (1 - q ** 2.4) if q else 0.17, -0.04 + 0.25 * q) for q in t]
sh = [(-0.17, -0.18), (-0.08, -0.165), (0, -0.2), (0.08, -0.165), (0.17, -0.18)] + side + [(-x, y) for x, y in side[::-1]]
d.polygon(s_(*sh), fill=255)
d.polygon(s_(*[(x * 0.8, (y - 0.0) * 0.8 + 0.0) for x, y in sh]), fill=150)
for a_ in (0, np.pi / 4):  # eight-pointed star
    d.polygon(s_(*[(0.088 * np.cos(a_ + i * np.pi / 2), -0.03 + 0.088 * np.sin(a_ + i * np.pi / 2)) for i in range(4)]), fill=240)
d.ellipse(s_((-0.028, -0.058), (0.028, -0.002)), fill=150)
sh = blur(np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255, 0.8)
yy, xx = np.mgrid[0:n, 0:n].astype(float)
x, y = xx - n / 2 + 0.5, yy - n / 2 + 0.5
q, t = np.hypot(x, y) / (n / 2), np.arctan2(y, x)
ray = (0.5 + 0.5 * np.cos(t * 36)) * smooth(q, 0.3, 0.45) * (1 - smooth(q, 0.7, 0.76)) * (1 - smooth(sh, 0, 0.1))
rope = np.exp(-((q - 0.86) / 0.06) ** 2) * (0.7 + 0.3 * np.cos(t * 44 + q * 30))
hg = sh * 9 + ray * 2.5 + rope * 9
c, r, m, _ = plain(n, n, 'd3a546', 0.06, 0.24, 0.95)
low = np.clip(1 - (sh + ray * 0.5 + rope), 0, 1)
a.put(436, 410, mix(c, hexc('5a3d12'), low * 0.55), r + 0.25 * low, m, hg)
a.put(660, 410, *plain(100, 160, 'd3a546', 0.08, 0.26, 0.95))
a.put(660, 518, *plain(100, 160, '14161b', 0.15, 0.75))  # underside of the peak
c, r, m, hg = plain(160, 180, '5a3c26', 0.2, 0.6)  # sweatband
a.put(832, 410, c, r, m, hg * 2)
a.save('cap', 0.9)

# ---------------------------------------------------------------- Chust do'ppi: black satin, white embroidery
def satin(h, w):
    yy, xx = np.mgrid[0:h, 0:w]
    f = 0.5 + 0.5 * np.sin((yy + noise(h, w, 6, 6) * 6) * 2 * np.pi / 3.0)
    c = np.ones((h, w, 3)) * hexc('121216') * (0.75 + 0.3 * f + 0.4 * noise(h, w, 8, 8))[..., None]
    return c, 0.42 + 0.14 * f, f * 0.8


def sewn(c, r, hg, mask, k=1.0):
    """White silk on the satin: puffed up in the middle of each stroke, with single threads."""
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w]
    d = edt(mask > 0.5)
    gy, gx = np.gradient(blur(d, 1.5))
    th = 0.5 + 0.5 * np.sin((xx * -gy + yy * gx + noise(h, w, 30, 30) * 2) * 2 * np.pi / 3.4 + (xx + yy) * 0.9)
    puff = np.clip(d / 4.5, 0, 1) ** 0.6 * mask
    shade = np.exp(-edt(mask <= 0.5) / 3.0) * (mask <= 0.5)
    c = c * (1 - 0.4 * shade)[..., None]
    return mix(c, hexc('eeebe0') * (0.72 + 0.28 * (0.6 * puff + 0.4 * th))[..., None], mask), r + (0.62 - r) * mask, hg * (1 - mask) + mask * (puff * 7 + th * 1.6)


def art(h, w, f, k=3):
    im = Image.new('L', (w * k, h * k), 0)
    f(ImageDraw.Draw(im), k)
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


def rings(mask, steps):
    """Bands of embroidery at these depths from the edge of a shape."""
    d = edt(mask > 0.5)
    return sum(smooth(d, a, a + 1.2) * (1 - smooth(d, b, b + 1.2)) for a, b in steps)


a = Atlas(1024)
n = 640
C_ = n / 2


def pepper(d, k, i):
    """Qalampir on side i, tip towards the top of the cap and bent to one side."""
    rt = i * np.pi / 2
    for s in np.linspace(0, 1, 70):
        rad, side = 212 - 128 * s + 26 * s ** 4, 62 * s ** 2.3 - 14 * np.sin(s * np.pi)
        q = 72 * (1 - s) ** 0.72 + 5
        x, y = C_ + np.cos(rt) * rad - np.sin(rt) * side, C_ + np.sin(rt) * rad + np.cos(rt) * side
        d.ellipse([(x - q) * k, (y - q) * k, (x + q) * k, (y + q) * k], fill=255)


shape = sum(art(n, n, lambda d, k, i=i: pepper(d, k, i)) for i in range(4)).clip(0, 1)
stitches = rings(shape, ((0, 7), (12, 16)))


def extras(d, k):
    dot = lambda x, y, q: d.ellipse([(x - q) * k, (y - q) * k, (x + q) * k, (y + q) * k], fill=255)
    for i in range(4):
        rt = i * np.pi / 2
        P = lambda rad, side: (C_ + np.cos(rt) * rad - np.sin(rt) * side, C_ + np.sin(rt) * rad + np.cos(rt) * side)
        x, y = P(210, 0)  # a flower inside
        dot(x, y, 6)
        for j in range(8):
            dot(x + 17 * np.cos(j * np.pi / 4), y + 17 * np.sin(j * np.pi / 4), 5.2)
        for j, (u, v) in enumerate(((164, -6), (144, -1), (127, 7))):
            dot(*P(u, v), 6 - j)
        for s in np.linspace(-1.9, 1.9, 21):  # lashes round the thick end
            u, v = P(212 + np.cos(s) * 80, np.sin(s) * 80)
            u2, v2 = P(212 + np.cos(s) * 92, np.sin(s) * 92)
            d.line([(u * k, v * k), (u2 * k, v2 * k)], fill=255, width=int(3.2 * k))
        dg = rt + np.pi / 4  # double seam on the ridge with beads between
        for off in (-7, 7):
            p = [((C_ + np.cos(dg) * q - np.sin(dg) * off) * k, (C_ + np.sin(dg) * q + np.cos(dg) * off) * k) for q in (16, 330)]
            d.line(p, fill=255, width=int(3.4 * k))
        for q in np.arange(26, 330, 13):
            dot(C_ + np.cos(dg) * q, C_ + np.sin(dg) * q, 2.8)
    dot(C_, C_, 9)


stitches = np.maximum(stitches, art(n, n, extras))
c, r, hg = satin(n, n)
a.put(4, 4, *(lambda t: (t[0], t[1], 0.0, t[2]))(sewn(c, r, hg, stitches)))
h, w, m = 200, 1016, 16


def arch(d, k):
    p = w / m
    for i in range(m):
        x = (i + 0.5) * p
        d.pieslice([(x - p * 0.44) * k, 52 * k, (x + p * 0.44) * k, (52 + p * 0.88) * k], 180, 360, fill=255)
        d.rectangle([(x - p * 0.44) * k, (52 + p * 0.44) * k, (x + p * 0.44) * k, 158 * k], fill=255)
        d.polygon([((x - 9) * k, 57 * k), ((x + 9) * k, 57 * k), (x * k, 38 * k)], fill=255)


def trim(d, k):
    p = w / m
    for y, t in ((8, 5), (30, 3), (168, 4), (196, 9)):
        d.rectangle([0, (y - t / 2) * k, w * k, (y + t / 2) * k], fill=255)
    for i in range(m * 4):
        x = (i + 0.5) * p / 4
        d.polygon([((x - 5) * k, 19 * k), (x * k, 13 * k), ((x + 5) * k, 19 * k), (x * k, 25 * k)], fill=255)
        d.polygon([((x - 6) * k, 188 * k), (x * k, 173 * k), ((x + 6) * k, 188 * k)], fill=255)
    for i in range(m):
        x = (i + 0.5) * p
        for j in range(6):
            q = j * np.pi / 3 + np.pi / 6
            u, v = x + 8.5 * np.cos(q), 101 + 8.5 * np.sin(q)
            d.ellipse([(u - 4) * k, (v - 4) * k, (u + 4) * k, (v + 4) * k], fill=255)
        d.line([(x * k, 114 * k), (x * k, 152 * k)], fill=255, width=int(3 * k))
        for s in (-1, 1):
            for y in (128, 141):
                d.ellipse([(x + s * 6 - 4.5) * k, (y - 3) * k, (x + s * 6 + 4.5) * k, (y + 3) * k], fill=255)


c, r, hg = satin(h, w)
a.put(4, 652, *(lambda t: (t[0], t[1], 0.0, t[2]))(sewn(c, r, hg, np.maximum(rings(art(h, w, arch), ((0, 5),)), art(h, w, trim)))))
c, r, m, hg = plain(150, 300, '1a1a1e', 0.2, 0.85)
a.put(4, 860, c, r, m, hg)
a.save('doppi', 0.8)


# ================================================================ ceremony bell: new yellow brass, light varnished wood, red satin, steel
def wrap(c, r, hg):
    """Mirror the right half so the strip closes round a turned piece."""
    k = c.shape[1] // 2
    for q in (c, r, hg):
        q[:, c.shape[1] - k :] = q[:, :k][:, ::-1]
    return c, r, hg


a = Atlas(1024)
# polished brass: spun lines round it, a few finger marks, no patina
h, w = 560, 500
c = np.ones((h, w, 3)) * hexc('f0c454')
c = mix(c, hexc('f8d878'), noise(h, w, 5, 2) * 0.5)
spin = np.repeat(rng.random((h, 1)), w, 1)
spin = spin - blur(spin, (3, 0))
c = mix(c, hexc('c08d24'), np.clip(-spin, 0, 1) * 0.1)
marks = smooth(noise(h, w, 9, 8, 2), 0.72, 0.95)
a.put(4, 4, *(lambda t: (t[0], t[1], 1.0, t[2]))(wrap(c, 0.1 + 0.035 * noise(h, w, 8, 6) + marks * 0.1 + np.abs(spin) * 0.03, spin * 0.035)))
# varnished beech, grain along the handle
h, w = 560, 250
yy, xx = np.mgrid[0:h, 0:w]
g = noise(h, w, 3, 26, 3) * 0.7 + noise(h, w, 2, 7, 2) * 0.3
c = mix(np.ones((h, w, 3)) * hexc('dba968'), hexc('a86f34'), smooth(g, 0.45, 0.85) * 0.6)
fleck = blur((rng.random((h, w)) > 0.9965).astype(float), (4.5, 0.6)) * 9
c = mix(c, hexc('8a5526'), np.clip(fleck, 0, 1) * 0.5)
a.put(512, 4, *(lambda t: (t[0], t[1], 0.0, t[2]))(wrap(c, 0.27 + 0.07 * noise(h, w, 6, 4) + np.clip(fleck, 0, 1) * 0.08, g * 0.5)))
# satin ribbon: threads run along it, woven edges
h, w = 1016, 240
yy, xx = np.mgrid[0:h, 0:w]
t = noise(h, w, 2, 60, 2)
c = mix(np.ones((h, w, 3)) * hexc('b3141c'), hexc('d93a3c'), noise(h, w, 9, 3) * 0.3 + t * 0.08)
c = mix(c, hexc('7c0a12'), noise(h, w, 6, 5) * 0.3)
e = np.minimum(xx, w - 1 - xx)
c = mix(c, hexc('8a0d14'), np.exp(-(((e - 9) / 2.5) ** 2)) * 0.6)
a.put(778, 4, c, 0.26 + 0.06 * t + np.exp(-e / 5) * 0.2, 0.0, t * 0.16 + np.exp(-(((e - 5) / 4) ** 2)) * 1.2)
# steel of the clapper
c = np.ones((160, 240, 3)) * hexc('b9bdc0')
a.put(4, 580, mix(c, hexc('85898c'), noise(160, 240, 6, 9) * 0.5), 0.28 + 0.12 * noise(160, 240, 8, 12), 1.0, noise(160, 240, 30, 40, 2) * 0.3)
a.save('ceremony', 0.8)


# ================================================================ ceremony table: white satin, adras silk, dark red velvet, gold thread
a = Atlas(1024)
# satin that falls to the floor, a sewn hem at the bottom; v = 0 is the hem
h, w = 400, 1016
yy, xx = np.mgrid[0:h, 0:w]
t = noise(h, w, 90, 5, 2)
c = mix(np.ones((h, w, 3)) * hexc('f0ede6'), hexc('dcd7cd'), noise(h, w, 2, 22, 3) * 0.45 + t * 0.12)
hem = np.exp(-(((yy - (h - 22)) / 1.6) ** 2)) * (np.sin(xx * 2.1) > -0.2)
c = mix(c, hexc('b9b2a5'), hem * 0.35)
soft_folds = noise(h, w, 2, 34, 2) * 5
c2, r2, hg2 = wrap(c, 0.27 + 0.06 * t, soft_folds - hem * 0.4 + t * 0.15)
a.put(4, 4, c2, r2, 0.0, hg2)
# the flat top
h = w = 300
a.put(4, 412, mix(np.ones((h, w, 3)) * hexc('f0ede6'), hexc('dedad0'), noise(h, w, 4, 4) * 0.4), 0.34 + 0.06 * noise(h, w, 40, 3, 2), 0.0, noise(h, w, 3, 3, 2) * 3)
# adras: every warp thread is dyed on its own, so the edges of the pattern run out like flames along the cloth
h, w, k = 190, 1016, 3
im = Image.new('RGB', (w * k, h * k), '#b01c26')
d = ImageDraw.Draw(im)
p = w / 6
E8 = lambda x, y, rx, ry, f: d.ellipse([(x - rx) * k, (y - ry) * k, (x + rx) * k, (y + ry) * k], fill=f)
R8 = lambda x, y, rx, ry, f: d.polygon([((x - rx) * k, y * k), (x * k, (y - ry) * k), ((x + rx) * k, y * k), (x * k, (y + ry) * k)], fill=f)
for i in range(7):
    x = (i + 0.5) * p
    R8(x, h / 2, 72, 88, '#f2e7cf')
    R8(x, h / 2, 62, 76, '#12694a')
    R8(x, h / 2, 42, 52, '#e8b43a')
    R8(x, h / 2, 32, 40, '#b01c26')
    E8(x, h / 2, 11, 16, '#f2e7cf')
    for y in (0, h):
        E8(i * p, y, 34, 46, '#f2e7cf')
        E8(i * p, y, 26, 37, '#1b2c5e')
        E8(i * p, y, 12, 18, '#e8b43a')
im = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
shift = blur(rng.normal(0, 1, h), 0.7) * 7 + blur(rng.normal(0, 1, h), 5) * 14
c = np.stack([np.roll(im[y], int(round(shift[y])), 0) for y in range(h)])
c = blur(c, (0.5, 2.2, 0))
yy, xx = np.mgrid[0:h, 0:w]
thread = np.repeat(rng.random((h, 1)), w, 1)
c *= (0.9 + 0.14 * thread)[..., None]
e = np.minimum(yy, h - 1 - yy)
c = mix(c, hexc('e0b04a'), (e < 5) * 0.9)
g = np.minimum(xx, w - 1 - xx)
c = mix(c, hexc('e0b04a'), (g < 9) * 0.9)
a.put(4, 720, np.clip(c, 0, 1), 0.38 + 0.1 * thread, 0.0, thread * 0.5 + (e < 5) * 0.8)
# velvet: dark nap, brushed lighter in patches
h = w = 300
v = noise(h, w, 4, 4, 3)
c = mix(np.ones((h, w, 3)) * hexc('6d0c18'), hexc('93182a'), smooth(v, 0.35, 0.8) * 0.7)
c = mix(c, hexc('3c060d'), noise(h, w, 60, 60, 1) * 0.25)
a.put(312, 412, c, 0.82 + 0.1 * noise(h, w, 30, 30, 2), 0.0, noise(h, w, 80, 80, 1) * 0.5 + v * 1.5)
# gold cord and tassel threads, hanging down
h, w = 200, 200
yy, xx = np.mgrid[0:h, 0:w]
s = np.repeat(rng.random((1, w)), h, 0)
s = blur(s, (0, 0.8))
c = mix(np.ones((h, w, 3)) * hexc('d9a63a'), hexc('7d5414'), smooth(1 - s, 0.45, 0.75) * 0.7)
a.put(620, 412, c, 0.42 + 0.1 * s, 0.35, s * 3)
# twisted cord
yy, xx = np.mgrid[0:60, 0:200]
tw = 0.5 + 0.5 * np.sin((xx + yy * 1.2) * 2 * np.pi / 10)
a.put(620, 620, mix(np.ones((60, 200, 3)) * hexc('e0ae42'), hexc('7a5012'), (1 - tw) * 0.8), 0.4, 0.35, tw * 2)
a.save('stand', 0.8)


# ================================================================ balloon arch: latex in four colours (v runs from the neck to the crown), cloth of the feet
a = Atlas(512)
for i, (col, deep, met) in enumerate((('2a5fc4', '0e2f7c', 0.0), ('f4f2ec', 'd8d3c8', 0.0), ('a5dca6', '5fae6b', 0.0), ('dcb25c', '99701f', 0.55))):
    h, w = 372, 120
    yy, xx = np.mgrid[0:h, 0:w]
    v = 1 - yy / h
    # the rubber is thick and dark at the neck, thin and light where it is blown up most
    c = mix(np.ones((h, w, 3)) * hexc(col), hexc(deep), 1 - smooth(v, 0.0, 0.34))
    c = mix(c, hexc('ffffff'), np.exp(-(((v - 0.6) / 0.25) ** 2)) * 0.08)
    a.put(4 + i * 128, 4, c, 0.2 + 0.05 * noise(h, w, 5, 3), met, noise(h, w, 4, 3, 2) * 0.6)
h, w = 120, 504
a.put(4, 388, mix(np.ones((h, w, 3)) * hexc('efece5'), hexc('cfc9bd'), noise(h, w, 2, 18, 3) * 0.6), 0.6, 0.0, noise(h, w, 2, 26, 3) * 4)
a.save('arch', 0.8)


# ================================================================ bouquet: petals, leaves (cut out by alpha), cream paper, red ribbon
a = Atlas(1024)
cut = np.ones((1024, 1024))
cut[:257], cut[257:512, :512] = 0, 0


def grid(n):
    yy, xx = np.mgrid[0:n, 0:n]
    return (xx + 0.5) / n * 2 - 1, 1 - (yy + 0.5) / n


def petal(x, y, deep, body, tip, ruffle, notch):
    """One petal, base at the bottom edge: wide and ruffled at the top, veins fanning out from the base."""
    n = 250
    u, v = grid(n)
    k = noise(n, n, 1, ruffle, 2)[n // 2]
    q = np.abs(np.linspace(-1, 1, n))
    top = 0.58 + 0.39 * np.sqrt(np.clip(1 - q**2.6, 0, 1)) - 0.07 * k - notch * np.exp(-((q / 0.16) ** 2))
    side = 0.62 + 0.36 * smooth(v, 0.0, 0.5)
    cut[y : y + n, x : x + n] = smooth(np.minimum((top[None] - v) * 60, (side - np.abs(u)) * 60), -1, 1)
    fan = np.arctan2(u, v + 0.35)
    line = zoom(rng.random(90), n * 4 / 90, order=1)[:n * 4]
    veins = line[np.clip(((fan + 1.3) / 2.6 * (n * 4 - 1)).astype(int), 0, n * 4 - 1)]
    c = mix(np.ones((n, n, 3)) * hexc(body), hexc(deep), (1 - smooth(v, 0.0, 0.6)) * 0.9)
    c = mix(c, hexc(tip), smooth(v, 0.5, 0.95) * 0.75)
    c = mix(c, hexc(deep), veins * 0.22 * (1 - 0.5 * v))
    a.put(x, y, np.clip(c, 0, 1), 0.56 + 0.08 * veins, 0.0, veins * 1.6 + noise(n, n, 4, 5, 2) * 5)


petal(3, 3, 'b8386a', 'eda0b8', 'fbdde4', 7, 0.10)
petal(259, 3, '5e0614', 'b3122a', 'd0304a', 3, 0.03)
petal(515, 3, 'd9a066', 'f6e3c6', 'fdf6ea', 4, 0.03)
# daisy: a wheel of white petals
n = 250
u, v = grid(n)
v = v * 2 - 1
r, t = np.hypot(u, v), np.arctan2(v, u)
m = 21
i = np.floor((t / (2 * np.pi) + 0.5) * m).astype(int) % m
f = ((t / (2 * np.pi) + 0.5) * m) % 1 - 0.5
ln = 0.97 - 0.13 * rng.random(m)[i]
wid = 0.47 * np.sqrt(np.clip(1 - np.clip((r - 0.62) / (ln - 0.62), 0, 1) ** 2.6, 0, 1))
cut[3:253, 771:1021] = np.maximum(smooth(r * (wid - np.abs(f)) * 40, -0.5, 1.5) * (r < ln), r < 0.3)
c = mix(np.ones((n, n, 3)) * hexc('f8f6ef'), hexc('a9ad98'), (1 - smooth(r, 0.18, 0.5)) * 0.8)
c = mix(c, hexc('b9bbb2'), smooth(np.abs(f), 0.3, 0.5) * 0.6)
a.put(771, 3, c, 0.6, 0.0, np.cos(f * 2 * np.pi) * 3 + np.cos(f * 6 * np.pi) * 0.8)


def leaf(u, v, w, teeth):
    """Distance inside a pointed leaf with its base at v = 0, and its vein pattern."""
    half = w * np.sin(np.pi * np.clip(v, 0, 1) ** 0.75) ** 0.85 * (1 + 0.05 * np.abs(((v * teeth) % 1) - 0.5))
    rib = np.exp(-((u / 0.018) ** 2))
    vein = np.exp(-((((v - np.abs(u) * 0.75) * 8) % 1 - 0.5) / 0.1) ** 2) * (np.abs(u) < half)
    return half - np.abs(u), np.clip(rib + vein * 0.55, 0, 1)


n = 250
u, v = grid(n)
d1, vn = leaf(u, v / 0.97, 0.62, 16)
cut[259:509, 3:253] = smooth(d1 * 60, -1, 1)
c = mix(np.ones((n, n, 3)) * hexc('3c6a30'), hexc('24481f'), noise(n, n, 5, 5) * 0.8)
c = mix(c, hexc('8fae6a'), vn * 0.55)
a.put(3, 259, c, 0.44 + 0.1 * noise(n, n, 9, 9), 0.0, -vn * 3)
# a twig with small round grey-green leaves
yy, xx = np.mgrid[0:n, 0:n]
al, col, hh = np.zeros((n, n)), np.ones((n, n, 3)) * hexc('7f9a82'), np.zeros((n, n))
al = np.maximum(al, (np.abs(u - 0.06 * np.sin(v * 5)) < 0.02) & (v < 0.86))
for k in range(13):
    q = 0.10 + k * 0.068
    s, rad = (1 if k % 2 else -1), 0.23 - 0.009 * k
    cx, cy, an = 0.06 * np.sin(q * 5) + s * rad * 1.12, q + 0.05, s * 0.55
    if k == 12:
        cx, cy = 0.0, 0.9
    dx, dy = u - cx, (v - cy) * 2
    e = ((dx * np.cos(an) + dy * np.sin(an)) / rad) ** 2 + ((-dx * np.sin(an) + dy * np.cos(an)) / (rad * 0.72)) ** 2
    ins = e < 1
    al = np.maximum(al, smooth((1 - e) * 10, -0.5, 0.5))
    tone = rng.uniform(0.8, 1.12)
    col[ins] = hexc('7f9a82') * tone * (0.78 + 0.25 * e[ins])[:, None]
    hh[ins] = (1 - e[ins]) * 2
cut[259:509, 259:509] = al
a.put(259, 259, np.clip(col, 0, 1), 0.62, 0.0, hh)
# the yellow eye of the daisy
u2, v2 = grid(120)
v2 = v2 * 2 - 1
dots = blur((rng.random((120, 120)) > 0.86) * 1.0, 1.1)
dots /= dots.max()
c = mix(np.ones((120, 120, 3)) * hexc('c98a12'), hexc('f4cf3c'), dots)
c = mix(c, hexc('8a6a14'), np.exp(-((np.hypot(u2, v2) / 0.3) ** 2)) * 0.5)
a.put(515, 259, c, 0.75, 0.0, dots * 4)
# stems
c = mix(np.ones((120, 120, 3)) * hexc('567a3a'), hexc('33531f'), noise(120, 120, 1, 14, 2))
a.put(643, 259, c, 0.5, 0.0, 0.0)
# ribbon: satin with a stitched edge
h, w = 120, 250
yy, xx = np.mgrid[0:h, 0:w]
t = noise(h, w, 60, 4, 2)
c = mix(np.ones((h, w, 3)) * hexc('b80f22'), hexc('7c0714'), t * 0.5)
e = np.minimum(yy, h - 1 - yy)
c = mix(c, hexc('d84352'), np.exp(-(((e - 7) / 2.5) ** 2)) * 0.5)
a.put(771, 259, c, 0.3 + 0.08 * t, 0.0, t * 0.6 + np.exp(-(((e - 7) / 2.5) ** 2)) * 1.5)
# wrapping paper: fibres, creases that run down to the knot; top edge cut a little wavy
h, w = 500, 1018
yy, xx = np.mgrid[0:h, 0:w]
fib = strokes(h, w, 2600, 5, 22)
cre = np.zeros((h, w))
for _ in range(34):
    x0, sl, y0, y1 = rng.uniform(0, w), rng.normal(0, 0.10), rng.uniform(0, h * 0.5), rng.uniform(h * 0.55, h * 1.3)
    cre += np.exp(-(((xx - x0 - sl * (yy - h)) / 2.2) ** 2)) * smooth(yy, y0, y0 + 60) * (1 - smooth(yy, y1, y1 + 60)) * rng.uniform(0.3, 1)
cre = np.clip(cre, 0, 1)
c = mix(np.ones((h, w, 3)) * hexc('eadfc6'), hexc('d8c8a6'), noise(h, w, 5, 9) * 0.55)
c = mix(c, hexc('b59f78'), fib * 0.22)
c = mix(c, hexc('c2ad86'), cre * 0.35)
a.put(3, 521, c, 0.78 + 0.08 * fib, 0.0, cre * 2.2 + fib * 0.5 + noise(h, w, 7, 12, 3) * 7)
a.save('bouquet', 0.7)
base = np.dstack([np.asarray(Image.open(f'{out}/bouquet_base.png')), (np.clip(cut, 0, 1) * 255).astype('uint8')])
Image.fromarray(base, 'RGBA').save(f'{out}/bouquet_base.png')
