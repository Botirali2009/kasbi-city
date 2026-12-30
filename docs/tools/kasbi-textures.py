"""The one texture set of the Kasbi town map: tileable surfaces plus drawn windows, gates, shop fronts and signs.

  python3 kasbi-textures.py <folder with Poly Haven *_diff 1k jpg files> <out folder> <folder of market-pictures.mjs>
Writes 00.png .. NN.png (512 px, RGBA; alpha is what shines at night). kasbi-textures.mjs packs them into one KTX2 array.
Surfaces: polyhaven.com, CC0 (plastered_wall, red_brick, clay_block_wall, corrugated_iron_02, clean_asphalt, dirt,
brown_mud_dry, grass_path_2, farm_soil, sparse_grass, concrete_pavement). Everything else is drawn here.
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, OUT, SHOPS = sys.argv[1:4]
N, S = 512, 2  # drawn pieces are made twice as large and scaled down
rng = np.random.default_rng(5)
os.makedirs(OUT, exist_ok=True)
layers = []


def add(im, glow=None):
    im = im.convert('RGB').resize((N, N), Image.LANCZOS)
    a = Image.new('L', (N, N), 0) if glow is None else glow.convert('L').resize((N, N), Image.LANCZOS)
    im.putalpha(a)
    im.save(f'{OUT}/{len(layers):02d}.png')
    layers.append(im)


def photo(name):
    return np.asarray(Image.open(f'{SRC}/{name}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)).astype(np.float32) / 255


def lum(a):
    return a @ np.array([0.3, 0.59, 0.11], np.float32)


def flat(a, mean, contrast=1.0, colour=0.0):
    """Evens a photo out so that it repeats quietly: big stains go, the grain stays."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    big = Image.fromarray(np.tile(np.asarray(im), (3, 3, 1))).filter(ImageFilter.GaussianBlur(50)).crop((N, N, 2 * N, 2 * N))
    g = np.asarray(big).astype(np.float32) / 255
    d = lum(a) / np.maximum(lum(g), 0.02)
    out = np.array(mean, np.float32) * (1 + (d - 1) * contrast)[..., None]
    if colour:
        tint = a / np.maximum(lum(a)[..., None], 0.02)
        out = out * (1 - colour) + out * tint / tint.mean(axis=(0, 1)) * colour
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def font(size, bold=True):
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if bold else ''}.ttf", size)


def grain(im, k=5):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    return Image.fromarray(np.clip(a + rng.normal(0, k, a.shape[:2])[..., None], 0, 255).astype(np.uint8))


# ---- surfaces that repeat. Walls and roofs are nearly white: the colour of each house comes from the mesh.
add(flat(photo('plastered_wall'), (0.80, 0.79, 0.77), 2.2))  # 0 plaster
add(flat(photo('red_brick'), (0.60, 0.40, 0.29), 0.9, 0.7))  # 1 brick
add(flat(photo('clay_block_wall'), (0.66, 0.54, 0.40), 0.9, 0.4))  # 2 clay
add(flat(photo('corrugated_iron_02'), (0.72, 0.73, 0.74), 1.5))  # 3 metal roof


def slate():
    """Wavy asbestos sheets, the grey roof of every village: sheets of six waves with dark laps and moss."""
    y, x = np.mgrid[0:N, 0:N] / N
    wave = np.sin(x * 2 * math.pi * 16)
    v = 0.60 + 0.13 * wave
    row = (y * 2) % 1
    v *= 1 - 0.45 * np.clip(1 - row / 0.035, 0, 1)
    v *= 1 - 0.18 * np.clip(1 - np.abs(((x * 16 / 8) % 1) - 0.02) / 0.03, 0, 1)
    n = lum(photo('plastered_wall')); m = lum(photo('dirt')); m = (m - m.mean()) / m.std()
    v *= n / n.mean()
    v *= 1 - 0.05 * np.clip(m, -1, 2.5)
    c = np.stack([v * 0.98, v, v * 0.98], -1)
    return Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8))


add(slate())  # 4 slate
add(flat(photo('plastered_wall'), (0.62, 0.62, 0.61), 3.2))  # 5 concrete
add(flat(photo('clean_asphalt'), (0.235, 0.238, 0.245), 2.4))  # 6 asphalt
soil = photo('dirt') * 0.5 + photo('brown_mud_dry') * 0.5
add(flat(soil, (0.60, 0.51, 0.385), 0.75, 0.3))  # 7 soil
add(flat(photo('farm_soil') * .5 + photo('sparse_grass') * .5, (0.36, 0.39, 0.20), 0.7, 0.35))  # 8 field
add(flat(photo('grass_path_2'), (0.50, 0.50, 0.33), 0.8, 0.6))  # 9 grass and dust
add(flat(photo('concrete_pavement'), (0.63, 0.61, 0.58), 1.1))  # 10 paving


# ---- drawn pieces
def canvas(c):
    im = Image.new('RGB', (N * S, N * S), c)
    return im, ImageDraw.Draw(im)


def glass(d, im, box, curtain=None):
    """Window glass: sky at the top, dark room below, a soft curtain."""
    x0, y0, x1, y1 = [int(v) for v in box]
    h, w = y1 - y0, x1 - x0
    t = np.linspace(0, 1, h)[:, None]
    base = np.array([[0.44, 0.55, 0.66]]) * (1 - t) + np.array([[0.13, 0.17, 0.21]]) * t
    a = np.repeat(base[:, None, :], w, 1)
    x = np.linspace(0, 1, w)[None, :]
    a += (0.10 * np.exp(-((x + t * 0.6 - 0.75) / 0.12) ** 2))[..., None]
    if curtain is not None:
        folds = 0.80 + 0.13 * np.sin(x * 60 + 2 * np.sin(x * 9))
        side = np.clip((np.abs(x - 0.5) - 0.24 - 0.05 * t) / 0.03, 0, 1)
        a = a * (1 - 0.7 * side[..., None]) + np.array(curtain) * folds[..., None] * 0.7 * side[..., None]
    im.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), (x0, y0))


def frame(d, box, w, c):
    x0, y0, x1, y1 = box
    dark = tuple(int(v * 0.62) for v in c)
    d.rectangle(box, outline=c, width=w)
    d.line([(x0 + w, y1 - w), (x0 + w, y0 + w), (x1 - w, y0 + w)], fill=dark, width=4)
    d.line([(x0, y1), (x1, y1), (x1, y0)], fill=dark, width=3)


def window(colour, curtain, panes, sill):
    im, d = canvas((90, 92, 95))
    g = Image.new('L', im.size, 0); gd = ImageDraw.Draw(g)
    M, B = 1024, 940
    glass(d, im, (30, 30, M - 30, B - 30), curtain)
    gd.rectangle((60, 60, M - 60, B - 60), fill=235)
    frame(d, (8, 8, M - 8, B), 56, colour)
    for p in panes:
        x = int(p * M)
        d.rectangle((x - 26, 40, x + 26, B - 40), fill=colour); d.line((x + 27, 60, x + 27, B - 56), fill=tuple(int(v * .6) for v in colour), width=4)
        gd.rectangle((x - 30, 0, x + 30, M), fill=0)
    y = 250
    d.rectangle((50, y - 20, M - 50, y + 20), fill=colour); d.line((50, y + 21, M - 50, y + 21), fill=tuple(int(v * .6) for v in colour), width=4)
    gd.rectangle((0, y - 24, M, y + 24), fill=0)
    d.rectangle((0, B, M, M), fill=sill); d.rectangle((0, B + 46, M, M), fill=tuple(int(v * .62) for v in sill))
    return grain(im, 3), g.filter(ImageFilter.GaussianBlur(3))


add(*window((238, 239, 240), (0.86, 0.80, 0.70), (0.5,), (225, 225, 222)))  # 11 plastic window
add(*window((92, 138, 164), (0.90, 0.88, 0.84), (0.34, 0.67), (176, 172, 164)))  # 12 old wooden window


def door():
    im, d = canvas((104, 66, 40))
    y, x = np.mgrid[0:1024, 0:1024]
    a = np.array([104, 66, 40]) * (1 + 0.10 * np.sin(x / 9 + 3 * np.sin(y / 160)) + 0.05 * np.sin(x / 2.7))[..., None]
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1023, 1023), outline=(70, 44, 27), width=54)
    d.line((512, 40, 512, 1010), fill=(48, 29, 17), width=12)
    for x0 in (90, 560):
        for y0, y1 in ((90, 420), (480, 940)):
            d.rectangle((x0, y0, x0 + 370, y1), outline=(66, 41, 25), width=12)
            d.rectangle((x0 + 26, y0 + 26, x0 + 344, y1 - 26), outline=(136, 92, 58), width=6)
            c = (x0 + 185, (y0 + y1) // 2)
            for k in range(8):
                t = k * math.pi / 4; r = 100
                d.polygon([c, (c[0] + r * math.cos(t - .22), c[1] + r * math.sin(t - .22)), (c[0] + 1.35 * r * math.cos(t), c[1] + 1.35 * r * math.sin(t)), (c[0] + r * math.cos(t + .22), c[1] + r * math.sin(t + .22))], outline=(72, 45, 27), fill=(118, 77, 48))
    d.ellipse((478, 500, 502, 560), fill=(196, 170, 100)); d.ellipse((522, 500, 546, 560), fill=(196, 170, 100))
    return grain(im, 4)


add(door())  # 13 carved door


def shopfront():
    im, d = canvas((205, 206, 208)); g = Image.new('L', im.size, 0); gd = ImageDraw.Draw(g)
    goods = np.random.default_rng(3)
    for x0, x1, isdoor in ((24, 372, 0), (396, 628, 1), (652, 1000, 0)):
        y1 = 990 if isdoor else 860
        glass(d, im, (x0, 40, x1, y1)); gd.rectangle((x0, 40, x1, y1), fill=255)
        if not isdoor:  # shelves with goods behind the glass
            for y in range(330, 850, 128):
                xx = x0 + 14
                while xx < x1 - 40:
                    w = int(goods.integers(16, 40)); h = int(goods.integers(40, 96))
                    c = [(178, 62, 48), (214, 164, 58), (70, 118, 78), (196, 190, 176), (62, 98, 152), (150, 98, 58)][goods.integers(6)]
                    d.rectangle((xx, y - h, xx + w, y), fill=tuple(int(v * .72) for v in c)); d.rectangle((xx, y - h, xx + w, y - h + 9), fill=tuple(int(v * .5) for v in c)); xx += w + 5
                d.rectangle((x0, y, x1, y + 10), fill=(92, 88, 82))
        frame(d, (x0 - 14, 26, x1 + 14, y1 + 12), 20, (236, 236, 236))
    d.rectangle((604, 470, 616, 600), fill=(60, 62, 66))
    d.rectangle((0, 884, 380, 1023), fill=(150, 148, 144)); d.rectangle((644, 884, 1023, 1023), fill=(150, 148, 144))
    return grain(im, 3), g


add(*shopfront())  # 14 shop front


def gate(base, trim, ornament):
    im, d = canvas(base)
    hi, lo = tuple(min(255, int(v * 1.28)) for v in base), tuple(int(v * .68) for v in base)
    for x in range(0, 1024, 32):
        d.line((x, 0, x, 1023), fill=lo, width=5); d.line((x + 6, 0, x + 6, 1023), fill=hi, width=3)
    d.rectangle((0, 0, 1023, 1023), outline=lo, width=30)
    for x0, x1 in ((40, 500), (524, 984)):
        d.rectangle((x0, 40, x1, 984), outline=trim, width=14)
        for y0, y1 in ((80, 360), (400, 940)):
            d.rectangle((x0 + 40, y0, x1 - 40, y1), outline=lo, width=10); d.rectangle((x0 + 46, y0 + 6, x1 - 46, y1 - 6), outline=hi, width=4)
        cx, cy = (x0 + x1) // 2, 670
        if ornament:  # forged rosette
            for r in (170, 118, 62): d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=trim, width=12)
            for k in range(8):
                t = k * math.pi / 4; d.line((cx, cy, cx + 168 * math.cos(t), cy + 168 * math.sin(t)), fill=trim, width=9)
        else:
            d.polygon([(cx, cy - 210), (cx + 130, cy), (cx, cy + 210), (cx - 130, cy)], outline=trim, width=14)
            d.polygon([(cx, cy - 110), (cx + 66, cy), (cx, cy + 110), (cx - 66, cy)], fill=trim)
    d.rectangle((503, 0, 521, 1023), fill=lo)
    d.rectangle((470, 520, 496, 600), fill=(200, 196, 180))
    # dust from the street on the lower edge
    a = np.asarray(im).astype(np.float32); t = np.clip((np.linspace(0, 1, 1024) - 0.72) / 0.28, 0, 1)[:, None, None] * 0.38
    return grain(Image.fromarray((a * (1 - t) + np.array([164, 146, 118]) * t).astype(np.uint8)), 4)


add(gate((44, 92, 74), (196, 178, 110), True))  # 15 green gate
add(gate((104, 62, 44), (204, 186, 140), False))  # 16 brown gate

def boards(rows):
    """Boards over shops and public buildings, eight rows."""
    im, d = canvas((255, 255, 255)); g = Image.new('L', im.size, 0); gd = ImageDraw.Draw(g)
    for i, (text, bg, fg) in enumerate(rows):
        y = i * 128
        d.rectangle((0, y, 1023, y + 127), fill=bg); d.rectangle((6, y + 6, 1017, y + 121), outline=tuple(int(v * .8) for v in bg), width=5)
        s = 84
        while d.textlength(text, font=font(s)) > 940: s -= 2
        for dr, col in ((d, fg), (gd, 255)): dr.text((512, y + 64), text, font=font(s), fill=col, anchor='mm')
        gd.rectangle((0, y, 1023, y + 127), outline=0, width=2)
    return im, Image.fromarray(np.maximum(np.asarray(g), 70).astype(np.uint8))


PALE, NAVY, WHITE = (238, 240, 243), (22, 60, 128), (255, 255, 255)
add(*boards([('OZIQ-OVQAT', (22, 122, 70), WHITE), ('DORIXONA', (246, 250, 247), (18, 138, 74)), ('NON', (150, 74, 28), (255, 232, 180)),
             ('CHOYXONA', (22, 84, 128), WHITE), ('SARTAROSHXONA', (40, 40, 46), (240, 206, 120)), ('BOZOR', (186, 50, 40), WHITE),
             ('KASBI TUMANI HOKIMLIGI', PALE, NAVY), ('MAKTAB', PALE, NAVY)]))  # 17

# (layer 23, added last, is made by front() below)
def front():
    """Name boards and glass of the places that were drawn after their photographs."""
    im, d = canvas((236, 238, 240)); g = Image.new('L', im.size, 0); gd = ImageDraw.Draw(g)
    def words(text, x, y, size, col, glow=140, wide=980):
        while d.textlength(text, font=font(size)) > wide: size -= 2
        d.text((x + 3, y + 4), text, font=font(size), fill=(150, 154, 160), anchor='mm')
        d.text((x, y), text, font=font(size), fill=col, anchor='mm'); gd.text((x, y), text, font=font(size), fill=glow, anchor='mm')
    def pane(box, col):
        glass(d, im, box); part = np.asarray(im.crop(box)).astype(np.float32) / 255
        im.paste(Image.fromarray((np.clip(part * .45 + np.array(col) * .7, 0, 1) * 255).astype(np.uint8)), box[:2])
    for x in range(0, 1024, 64): d.line((x, 0, x, 255), fill=(206, 209, 213), width=2)
    words('KASBI TUMAN', 512, 84, 84, (70, 92, 124)); words('IXTISOSLASHTIRILGAN MAKTABI', 512, 178, 76, (70, 92, 124), wide=900)
    for i, t in enumerate(('DEHQON', 'KASBI', 'BOZORI')): words(t, 170 + i * 341, 320, 84, (34, 50, 128), wide=300)
    d.rectangle((0, 384, 1023, 511), fill=(240, 243, 246)); words('TIBBIYOT BIRLASHMASI', 512, 448, 84, (22, 60, 128))
    d.rectangle((0, 512, 1023, 639), fill=(240, 242, 240)); words('1-MAKTAB', 512, 576, 104, (30, 122, 70))
    d.rectangle((0, 640, 1023, 767), fill=(34, 38, 48)); words('FAROVON SAVDO MAJMUASI', 512, 704, 84, (120, 240, 190), 255)
    pane((0, 768, 256, 1024), (0.10, 0.30, 0.80)); gd.rectangle((0, 768, 255, 1023), fill=130)
    for x in (0, 124, 248): d.rectangle((x, 768, x + 8, 1023), fill=(226, 230, 234))
    for y in (768, 892, 1016): d.rectangle((0, y, 255, y + 7), fill=(226, 230, 234))
    pane((256, 768, 512, 1024), (0.55, 0.68, 0.76)); gd.rectangle((280, 790, 488, 1000), fill=210)
    for y in range(850, 1010, 9): d.line((270, y, 500, y), fill=(168, 184, 194), width=2)
    frame(d, (256, 768, 511, 1023), 16, (246, 247, 248)); d.rectangle((378, 768, 390, 1023), fill=(246, 247, 248)); d.rectangle((256, 838, 511, 848), fill=(246, 247, 248))
    d.rectangle((512, 768, 767, 1023), fill=(150, 153, 157))
    for r, k, col in ((104, 0, (224, 206, 140)), (104, 1, (224, 206, 140)), (66, 0, (70, 130, 170)), (40, 0, (240, 240, 236))):
        d.polygon([(640 + r * math.cos(k * math.pi / 4 + math.pi / 4 + i * math.pi / 2), 896 + r * math.sin(k * math.pi / 4 + math.pi / 4 + i * math.pi / 2)) for i in range(4)], fill=col)
    pane((768, 768, 1024, 1024), (0.16, 0.18, 0.21)); gd.rectangle((768, 768, 1023, 1023), fill=60)
    d.rectangle((768, 768, 773, 1023), fill=(70, 74, 80)); d.rectangle((896, 768, 900, 1023), fill=(70, 74, 80))
    return im, g


# 18 road signs, four by two: give way, main road, crossing, children, 40, stop, bus stop, back of a sign
im, d = canvas((120, 124, 128)); C = 256
RED, BLUE, YEL, WH, BK = (196, 30, 34), (24, 82, 168), (246, 196, 30), (248, 248, 248), (24, 24, 26)
def cell(k): return (k % 4) * C, (k // 4) * C
def person(x, y, s, col):
    d.ellipse((x - 11 * s, y - 62 * s, x + 11 * s, y - 40 * s), fill=col)
    d.line((x, y - 38 * s, x, y + 4 * s), fill=col, width=int(17 * s)); d.line((x, y, x - 22 * s, y + 46 * s), fill=col, width=int(12 * s)); d.line((x, y, x + 24 * s, y + 42 * s), fill=col, width=int(12 * s))
    d.line((x, y - 30 * s, x - 26 * s, y - 4 * s), fill=col, width=int(9 * s)); d.line((x, y - 30 * s, x + 26 * s, y - 10 * s), fill=col, width=int(9 * s))
x, y = cell(0); d.polygon([(x + 6, y + 22), (x + 250, y + 22), (x + 128, y + 236)], fill=RED); d.polygon([(x + 44, y + 46), (x + 212, y + 46), (x + 128, y + 192)], fill=WH)
x, y = cell(1); d.polygon([(x + 128, y + 4), (x + 252, y + 128), (x + 128, y + 252), (x + 4, y + 128)], fill=WH); d.polygon([(x + 128, y + 40), (x + 216, y + 128), (x + 128, y + 216), (x + 40, y + 128)], fill=YEL)
x, y = cell(2); d.rectangle((x + 6, y + 6, x + 250, y + 250), fill=BLUE); d.polygon([(x + 128, y + 30), (x + 230, y + 220), (x + 26, y + 220)], fill=WH); person(x + 128, y + 150, 1.0, BK)
for k in range(4): d.rectangle((x + 60 + k * 38, y + 204, x + 78 + k * 38, y + 214), fill=BK)
x, y = cell(3); d.polygon([(x + 128, y + 14), (x + 252, y + 232), (x + 4, y + 232)], fill=RED); d.polygon([(x + 128, y + 58), (x + 212, y + 208), (x + 44, y + 208)], fill=WH); person(x + 106, y + 158, .78, BK); person(x + 152, y + 164, .68, BK)
x, y = cell(4); d.ellipse((x + 6, y + 6, x + 250, y + 250), fill=RED); d.ellipse((x + 38, y + 38, x + 218, y + 218), fill=WH); d.text((x + 128, y + 128), '40', font=font(104), fill=BK, anchor='mm')
x, y = cell(5); d.polygon([(x + 128 + 126 * math.cos(math.pi / 8 + k * math.pi / 4), y + 128 + 126 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)], fill=RED); d.text((x + 128, y + 128), 'STOP', font=font(70), fill=WH, anchor='mm')
x, y = cell(6); d.rectangle((x + 6, y + 6, x + 250, y + 250), fill=BLUE); d.rounded_rectangle((x + 56, y + 50, x + 200, y + 194), 16, fill=WH); d.rectangle((x + 72, y + 70, x + 184, y + 126), fill=BLUE); d.ellipse((x + 74, y + 176, x + 106, y + 208), fill=WH); d.ellipse((x + 150, y + 176, x + 182, y + 208), fill=WH)
add(im, Image.new('L', im.size, 0))


def office():
    """Window band of a public building."""
    im, d = canvas((214, 208, 196)); g = Image.new('L', im.size, 0); gd = ImageDraw.Draw(g)
    for x0 in (60, 556):
        glass(d, im, (x0, 150, x0 + 408, 800), (0.88, 0.86, 0.80)); gd.rectangle((x0 + 40, 190, x0 + 368, 760), fill=220)
        frame(d, (x0, 150, x0 + 408, 800), 30, (240, 240, 240)); d.rectangle((x0 + 194, 160, x0 + 214, 790), fill=(240, 240, 240)); gd.rectangle((x0 + 190, 150, x0 + 218, 800), fill=0)
        d.rectangle((x0 - 14, 800, x0 + 422, 832), fill=(186, 182, 172)); d.rectangle((x0 - 14, 832, x0 + 422, 842), fill=(140, 136, 128))
    d.rectangle((0, 0, 1023, 46), fill=(196, 189, 176)); d.rectangle((0, 46, 1023, 54), fill=(150, 144, 134))
    a = np.asarray(im).astype(np.float32) * (0.93 + 0.07 * lum(np.asarray(Image.open(f'{SRC}/plastered_wall.jpg').convert('RGB').resize((1024, 1024))) / 255.0) / 0.68)[..., None]
    return grain(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), 3), g


add(*office())  # 19 public building, one floor and two windows per tile
y, x = np.mgrid[0:N, 0:N] / N * 2 * math.pi
w = np.sin(3 * x + 2 * np.sin(2 * y)) * np.sin(4 * y + 1.5 * np.sin(3 * x)) * 0.5 + 0.3 * np.sin(9 * x + 7 * y) + 0.2 * np.sin(13 * y - 5 * x)
add(Image.fromarray((np.clip(np.array([0.27, 0.335, 0.30]) * (1 + 0.16 * w)[..., None], 0, 1) * 255).astype(np.uint8)))  # 20 canal water


def girih():
    """Eight-pointed star tiles for the mosque."""
    im, d = canvas((26, 104, 150))
    for i in range(-1, 5):
        for j in range(-1, 5):
            cx, cy = i * 256 + 128, j * 256 + 128
            for rot in (0, math.pi / 4):
                d.polygon([(cx + 112 * math.cos(rot + math.pi / 4 + k * math.pi / 2), cy + 112 * math.sin(rot + math.pi / 4 + k * math.pi / 2)) for k in range(4)], fill=(236, 232, 214), outline=(20, 70, 110))
            d.regular_polygon((cx, cy, 52), 8, fill=(30, 150, 156), outline=(20, 70, 110)); d.regular_polygon((cx, cy, 22), 8, fill=(232, 190, 84))
            d.regular_polygon((cx + 128, cy + 128, 44), 4, fill=(232, 190, 84), rotation=45, outline=(20, 70, 110))
    return grain(im, 3)


add(girih())  # 21
add(*boards([('MARKAZIY SHIFOXONA', (246, 250, 248), (176, 30, 36)), ('STADION', (24, 84, 150), WHITE), ("ISTIROHAT BOG'I", (26, 110, 62), WHITE), ('POLIKLINIKA', (246, 250, 248), (176, 30, 36)),
             ('TEZ TIBBIY YORDAM', (190, 34, 38), WHITE), ('SUPERMARKET', (222, 120, 22), WHITE), ('KIYIMLAR', (90, 44, 110), WHITE), ('MEBEL', (92, 58, 36), WHITE)]))  # 22
add(*front())  # 23
add(Image.open(f'{SHOPS}/goods.png'))  # 24 tops of the crates, 4 x 4
for k in range(3): add(Image.open(f'{SHOPS}/shop{k}.png'), Image.open(f'{SHOPS}/shop{k}g.png'))  # 25 groceries, 26 clothes, 27 household


def cloth():
    """4 x 4 pieces: carpets, striped awnings, silk with cloudy ikat stripes, building stuff."""
    im, d = canvas((120, 110, 100)); C = 256
    pal = [((132, 24, 32), (26, 34, 70), (226, 196, 140)), ((28, 52, 98), (150, 34, 36), (232, 214, 170)), ((104, 30, 44), (34, 78, 62), (236, 206, 150)), ((60, 34, 28), (176, 60, 34), (236, 212, 164))]
    for k, (a, b, c) in enumerate(pal):
        x = k * C; d.rectangle((x, 0, x + 255, 255), fill=c)
        for i, col in ((4, b), (12, c), (16, a), (40, c), (44, b)): d.rectangle((x + i, i, x + 255 - i, 255 - i), fill=col)
        for i in range(12):
            t = 22 + i * 19
            for px, py in ((t, 22), (t, 222), (22, t), (222, t)): d.polygon([(x + px, py - 1), (x + px + 6, py + 5), (x + px, py + 12), (x + px - 6, py + 5)], fill=c)
        for r, col in ((80, c), (74, a), (52, c), (46, b), (24, c), (18, a)): d.regular_polygon((x + 128, 128, r), 8 if k % 2 else 4, fill=col)
        for px in (68, 188):
            for py in (68, 188): d.regular_polygon((x + px, py, 18), 4, fill=c); d.regular_polygon((x + px, py, 12), 4, fill=a)
    for k, col in enumerate(((186, 40, 38), (32, 84, 160), (30, 120, 72), (226, 148, 30))):
        for i in range(8): d.rectangle((k * C + i * 32, C, k * C + i * 32 + 31, 2 * C - 1), fill=col if i % 2 else (240, 236, 226))
    a = np.asarray(im).astype(np.float32).copy(); y, x = np.mgrid[0:C, 0:C] / C
    ik = [((214, 40, 60), (246, 206, 60), (30, 110, 80), (248, 244, 232)), ((36, 70, 160), (240, 120, 40), (248, 240, 220), (150, 30, 90)), ((130, 30, 130), (250, 190, 70), (20, 140, 150), (250, 240, 230)), ((200, 60, 30), (30, 60, 110), (246, 226, 170), (40, 130, 90))]
    for k, cs in enumerate(ik):
        v = (x * 2 + .10 * np.abs(((y * 3 + k * .2) % 1) * 2 - 1) * np.sign(np.sin(x * 4 * math.pi)) + rng.normal(0, .012, (C, 1))) % 1
        a[2 * C:3 * C, k * C:(k + 1) * C] = np.array(cs, np.float32)[(v * 4).astype(int) % 4]
    gr = lum(photo('plastered_wall'))[:C, :C]; gr = (gr / gr.mean())[..., None]
    a[3 * C:, 0:C] = np.array([150, 108, 68]) * (.86 + .1 * np.sin(y * 40 + 2 * np.sin(x * 9)) + .05 * np.sin(y * 170))[..., None] * np.where((y * 4) % 1 < .04, .5, 1)[..., None]  # planks
    st = np.asarray(Image.open(f'{SRC}/concrete_block_wall.jpg').convert('RGB').resize((C, C))).astype(np.float32); a[3 * C:, C:2 * C] = st * .8  # blocks
    rel = np.maximum(np.abs(x - .5), np.abs(y - .5)); p = 1 + .16 * np.exp(-((rel - .40) / .015) ** 2) - .22 * np.exp(-((rel - .43) / .012) ** 2) - .12 * np.exp(-((np.abs(x - .5) + np.abs(y - .5) - .30) / .015) ** 2)
    a[3 * C:, 2 * C:3 * C] = np.array([206, 202, 194]) * p[..., None] * gr  # pressed plaster panel
    lat = ((np.abs(((x + y) * 5) % 1 - .5) < .18) | (np.abs(((x - y) * 5) % 1 - .5) < .18))[..., None]; a[3 * C:, 3 * C:] = np.where(lat, np.array([196, 188, 172]), np.array([34, 30, 28]))  # lattice
    return grain(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), 4)


add(cloth())  # 28
add(*boards([('MEVA-SABZAVOT', (34, 120, 52), WHITE), ("XO'JALIK MOLLARI", (30, 78, 140), WHITE), ("GO'SHT", (168, 28, 34), WHITE), ('QANDOLAT', (196, 74, 120), WHITE),
             ('GAZLAMALAR', (92, 40, 104), (250, 220, 150)), ('OSHXONA', (206, 110, 26), WHITE), ('AVTO EHTIYOT QISMLAR', (32, 34, 40), (250, 200, 40)), ('GILAMLAR', (120, 26, 36), (246, 220, 160))]))  # 29
print(len(layers), 'layers')
s = Image.new('RGB', (6 * 256, 5 * 256))
for i, l in enumerate(layers): s.paste(l.convert('RGB').resize((256, 256)), (i % 6 * 256, i // 6 * 256))
s.save(f'{OUT}/sheet.jpg')
