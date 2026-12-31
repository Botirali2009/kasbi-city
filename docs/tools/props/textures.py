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
