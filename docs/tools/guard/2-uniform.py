"""Ergash aka's uniform, step 2: python 2-uniform.py <work dir>

The Rocketbox clothes keep their folds, seams and pockets (they come from photos) but get the colours of a guard's
uniform; what a uniform needs on top is modelled here and laid on the body with rays: shirt collar and placket,
shoulder tabs, belt with a buckle, a blank name patch and a sleeve patch. Skin weights come from the cloth below.
Units: the file's own grid, 0.0001106 m; here metres, z up, front -y, x+ is his left.
"""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

W = sys.argv[1]
K, O = 0.0001106, np.array([6093.5, 1950.0, 0.0])
rng = np.random.default_rng(5)
body = json.load(open(f'{W}/geo.json'))['prims']['m009_body']
P = (np.array(body['POSITION'], float) - O) * K
U = np.array(body['TEXCOORD_0'], float) * 16  # the file stores uv / 16
I = np.array(body['idx']).reshape(-1, 3)
J, G = np.array(body['JOINTS_0'], int), np.array(body['WEIGHTS_0'], float)
NJ = J.max() + 1
FULL = np.zeros((len(P), NJ))
for k in range(4):
    np.add.at(FULL, (np.arange(len(P)), J[:, k]), G[:, k])

# ---------------------------------------------------------------- uv islands, largest first, are the pieces of clothing
par = list(range(len(P)))


def find(a):
    while par[a] != a:
        par[a] = par[par[a]]
        a = par[a]
    return a


for a, b, c in I:
    par[find(a)] = find(b)
    par[find(b)] = find(c)
r = np.array([find(i) for i in range(len(P))])
ids = sorted(set(r), key=lambda q: (-(r == q).sum(), U[r == q].min(0).tolist()))
isl = np.array([ids.index(q) for q in r])[I[:, 0]]


def kind(t):
    """Class of an island from where it lies in the picture and on the body."""
    v = np.unique(I[isl == t])
    (u0, v0), (u1, v1), lo, hi = U[v].min(0), U[v].max(0), P[v].min(0), P[v].max(0)
    if lo[0] > 0.55 or hi[0] < -0.55:
        return 'skin'
    if hi[2] < 0.13:
        return 'shoes'
    if v0 > 0.5 and (u1 < 0.3 or u0 > 0.7):
        return 'trousers'
    if u1 < 0.3 or u0 > 0.7:
        return 'sleeve'
    if hi[2] < 1.005 and lo[2] > 0.94:
        return 'trousers'
    if hi[2] > 1.58 or (lo[2] > 1.39 and len(v) < 20):
        return 'collar'
    if len(v) in (127, 138):
        return 'vest'
    return 'shirt' if len(v) == 102 else 'lining'


CL = ['skin', 'shoes', 'trousers', 'sleeve', 'collar', 'vest', 'shirt', 'lining']
tk = np.array([CL.index(kind(t)) for t in range(isl.max() + 1)])[isl]
print({c: int((tk == i).sum()) for i, c in enumerate(CL)})

# ---------------------------------------------------------------- body picture: class and height of every pixel
N = 1024
cls, zed = np.full((N, N), -1), np.zeros((N, N))
for t, k in zip(I, tk):
    q = U[t] * N
    x0, y0 = np.floor(q.min(0)).astype(int).clip(0, N - 1)
    x1, y1 = np.ceil(q.max(0)).astype(int).clip(0, N - 1)
    xx, yy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    d = np.linalg.det(np.array([q[1] - q[0], q[2] - q[0]]))
    if abs(d) < 1e-9:
        continue
    b = ((xx - q[0, 0]) * (q[2, 1] - q[0, 1]) - (yy - q[0, 1]) * (q[2, 0] - q[0, 0])) / d
    c = ((yy - q[0, 1]) * (q[1, 0] - q[0, 0]) - (xx - q[0, 0]) * (q[1, 1] - q[0, 1])) / d
    m = (b >= -0.02) & (c >= -0.02) & (b + c <= 1.02)
    cls[y0:y1 + 1, x0:x1 + 1][m] = k
    zed[y0:y1 + 1, x0:x1 + 1][m] = ((1 - b - c) * P[t[0], 2] + b * P[t[1], 2] + c * P[t[2], 2])[m]
near = distance_transform_edt(cls < 0, return_distances=False, return_indices=True)
cls, zed = cls[tuple(near)], zed[tuple(near)]


def hexc(s):
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def noise(h, w, s):
    n = gaussian_filter(rng.random((h, w)), s, mode='wrap')
    return np.clip((n - n.mean()) / n.std() * 0.2 + 0.5, 0, 1)


def weave(h, w, k=1.0):
    yy, xx = np.mgrid[0:h, 0:w]
    return 1 + k * (0.05 * np.sin((xx + yy) * 2 * np.pi / 3.1) + 0.16 * (noise(h, w, 0.6) - 0.5) + 0.14 * (noise(h, w, 28) - 0.5))


src = np.asarray(Image.open(f'{W}/body.jpeg').convert('RGB'), float) / 255
lum, sat = src @ [0.3, 0.55, 0.15], src.max(2) - src.min(2)
SHIRT, NAVY = hexc('52677f'), hexc('1b2336')
out, rough, metal = src.copy(), np.full((N, N), 0.86), np.zeros((N, N))
is_ = lambda *c: np.isin(cls, [CL.index(x) for x in c])


def dye(m, col, gain, base=None, rgh=0.86):
    b = np.median(lum[m]) if base is None else base
    k = np.clip(lum / b, 0.12, 1.9) ** gain * weave(N, N)
    c = np.clip(col * k[..., None], 0, 1)
    out[m], rough[m] = c[m], rgh


beige = np.median(lum[is_('vest')])
dye(is_('vest'), NAVY, 1.5, beige)
dark = is_('collar') & ((lum < 0.24) & (sat < 0.12))
dye(is_('collar'), NAVY, 1.5, beige)
dye(dark, hexc('0f131d'), 0.8)
for x, q in (('sleeve', 72), ('shirt', 90)):  # the lit cloth, not its dark ribs, gets the shirt's own colour
    dye(is_(x), SHIRT, 0.8, np.percentile(lum[is_(x)], q))
dye(is_('trousers'), hexc('161b27'), 0.95)
dye(is_('lining'), hexc('0e121b'), 0.8)
dye(is_('shoes'), hexc('17171a'), 1.25, rgh=0.36)
rough[is_('shoes')] += 0.2 * noise(N, N, 5)[is_('shoes')]
rough[is_('skin')] = 0.62
# reflective band round the vest
v = is_('vest')
band = smooth(zed, 1.121, 1.123) * (1 - smooth(zed, 1.155, 1.157)) * v
yy, xx = np.mgrid[0:N, 0:N]
hatch = 0.95 + 0.1 * (noise(N, N, 0.6) - 0.5)
sew = v * np.maximum(np.exp(-((zed - 1.1245) / 0.0009) ** 2), np.exp(-((zed - 1.1535) / 0.0009) ** 2))
fold = np.clip(lum / gaussian_filter(lum, 25), 0.45, 1.2)
c = np.ones((N, N, 3)) * hexc('aab0b4') * (hatch * fold * (0.86 + 0.2 * noise(N, N, 9)))[..., None]
out = mix(mix(out, c, band), hexc('3b4048'), sew * 0.75)
rough = rough * (1 - band) + 0.34 * band
metal = metal + 0.35 * band
edge = v * np.maximum(np.exp(-((zed - 1.1205) / 0.0012) ** 2), np.exp(-((zed - 1.1575) / 0.0012) ** 2))
out = out * (1 - 0.4 * edge)[..., None]
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f'{W}/body_base.png')
orm = np.stack([np.ones((N, N)), np.clip(rough, 0, 1), metal], -1)
Image.fromarray((orm * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{W}/body_orm.png')

# ---------------------------------------------------------------- picture for the added pieces
AW, AH = 1024, 640
A, R, M, H = np.zeros((AH, AW, 3)), np.full((AH, AW), 0.85), np.zeros((AH, AW)), np.zeros((AH, AW))


def put(reg, c, r=0.85, m=0.0, h=0.0):
    x, y, w, hh = reg
    A[y:y + hh, x:x + w], R[y:y + hh, x:x + w], M[y:y + hh, x:x + w], H[y:y + hh, x:x + w] = c, r, m, h


def grid(reg):
    return np.mgrid[0:reg[3], 0:reg[2]].astype(float)


def draw(w, h, f, k=4):
    im = Image.new('L', (w * k, h * k), 0)
    f(ImageDraw.Draw(im), lambda *p: [(x * w * k, y * h * k) for x, y in p])
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


def stitch(d, along, step=9.0):
    return (1 - smooth(abs(d), 0.5, 1.5)) * smooth(np.sin(along * 2 * np.pi / step), -0.5, 0.0)


LEAF, STAND, PLACK, TAB, BELT = [0, 0, 420, 170], [430, 0, 420, 60], [0, 180, 1020, 56], [0, 246, 300, 130], [310, 246, 710, 84]
NAME, PATCH, GOLD, STEEL, PEARL = [310, 340, 330, 110], [0, 386, 220, 250], [660, 340, 90, 90], [760, 340, 90, 90], [860, 340, 60, 60]
for reg in (LEAF, STAND, PLACK):
    yy, xx = grid(reg)
    x, y, w, h = reg
    k = weave(h, w)
    c, hg = np.ones((h, w, 3)) * SHIRT * k[..., None], k * 4
    if reg is LEAF:  # row 0 is the fold, column 0 the front edge
        d = np.minimum(h - 1 - yy, xx * 1.4)
        s = stitch(d - 11, np.where(h - 1 - yy < xx * 1.4, xx, yy))
        c, hg = c * (1 - 0.25 * np.exp(-d / 3))[..., None], hg - 3 * np.exp(-((d - 11) / 2) ** 2) + s
        c = mix(c, SHIRT * 1.35, s * 0.6)
    if reg is PLACK:
        s = stitch(yy - 8, xx) + stitch(yy - h + 9, xx)
        c = mix(c * (1 - 0.3 * np.exp(-np.minimum(yy, h - 1 - yy) / 2.5))[..., None], SHIRT * 1.35, np.clip(s, 0, 1) * 0.6)
        hg = hg - 2.5 * np.exp(-((yy - 8) / 2) ** 2) - 2.5 * np.exp(-((yy - h + 9) / 2) ** 2) + s
    if reg is STAND:
        c = c * 0.8
    put(reg, c, 0.86, 0.0, hg)
# shoulder tab: navy, piped, two gold bars; column 0 is the shoulder end
x, y, w, h = TAB
yy, xx = grid(TAB)
k = weave(h, w)
u, v_ = xx / w, abs(yy - h / 2 + 0.5) / (h / 2)
lim = np.where(u > 0.82, 1 - (u - 0.82) / 0.18 * 0.72, 1.0)
d = np.minimum((lim - v_) * h / 2, xx)
c, hg = np.ones((h, w, 3)) * NAVY * 0.85 * k[..., None], k * 4
pipe = np.exp(-((d - 6) / 4.0) ** 2)
c = mix(c, hexc('b98f3e'), smooth(pipe, 0.35, 0.7) * (0.75 + 0.25 * np.sin((xx + yy) * 1.2)))
bars = sum(smooth(xx, a, a + 2) * (1 - smooth(xx, a + 13, a + 15)) for a in (34, 62)) * smooth(d, 16, 18)
c = mix(c, hexc('c69a45') * 1.0, bars * (0.8 + 0.2 * np.sin(yy * 1.1)))
g_ = np.clip(smooth(pipe, 0.35, 0.7) + bars, 0, 1)
put(TAB, c, 0.88 - 0.4 * g_, 0.6 * g_, hg + 7 * pipe + 6 * bars)
# belt: black leather
x, y, w, h = BELT
yy, xx = grid(BELT)
n = noise(h, w, 1.4)
s = stitch(yy - 9, xx, 11) + stitch(yy - h + 10, xx, 11)
c = np.ones((h, w, 3)) * hexc('17161a') * (0.8 + 0.4 * n)[..., None]
put(BELT, mix(c, hexc('4a4a50'), np.clip(s, 0, 1) * 0.6), 0.42 + 0.2 * n, 0.0, n * 3 + 5 * smooth(np.minimum(yy, h - 1 - yy), 0, 6) - 3 * np.exp(-((yy - 9) / 2.2) ** 2) - 3 * np.exp(-((yy - h + 10) / 2.2) ** 2))
# blank name patch with a sewn border
x, y, w, h = NAME
yy, xx = grid(NAME)
d = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
b = 1 - smooth(d, 8, 11)
thread = 0.8 + 0.2 * np.sin(np.where(np.minimum(xx, w - 1 - xx) < np.minimum(yy, h - 1 - yy), yy, xx) * 1.6)
c = np.ones((h, w, 3)) * hexc('10141f') * weave(h, w, 1.4)[..., None]
put(NAME, mix(c, hexc('8f949c') * 1.0, b * thread), 0.85, 0.0, b * 7 * thread + noise(h, w, 0.7) * 2)
# sleeve patch: a shield with an eight-pointed star and two cotton twigs, no text
x, y, w, h = PATCH


def shield(k):
    t = np.linspace(0, 1, 24)
    s = [(0.5 + 0.5 * k * (1 - q ** 2.6), 0.5 + ((0.30 + 0.70 * q) - 0.5) * k) for q in t]
    return [(0.5 - 0.5 * k, 0.5 - 0.44 * k), (0.5, 0.5 - 0.5 * k), (0.5 + 0.5 * k, 0.5 - 0.44 * k)] + s + [(1 - a, b) for a, b in s[::-1]]


rim = draw(w, h, lambda d, f: (d.rectangle(f((0, 0), (1, 1)), fill=255), d.polygon(f(*shield(0.88)), fill=0)))
line = draw(w, h, lambda d, f: (d.polygon(f(*shield(0.80)), fill=255), d.polygon(f(*shield(0.77)), fill=0)))


def star(d, f):
    for a_ in (0, np.pi / 4):
        d.polygon(f(*[(0.5 + 0.17 * np.cos(a_ + i * np.pi / 2), 0.39 + 0.15 * np.sin(a_ + i * np.pi / 2)) for i in range(4)]), fill=255)
    d.ellipse(f((0.43, 0.33), (0.57, 0.45)), fill=70)


def twigs(d, f):
    for m in (-1, 1):
        q = [(0.5 + m * (0.02 + 0.27 * np.sin(t)), 0.80 - 0.34 * (1 - np.cos(t))) for t in np.linspace(0, 1.45, 14)]
        d.line(f(*q), fill=255, width=9)
        for i, (a_, b_) in enumerate(q[2::3]):
            for e in (-1, 1):
                cx, cy = a_ + 0.035 * e, b_ - 0.012 * e
                d.ellipse(f((cx - 0.03, cy - 0.022), (cx + 0.03, cy + 0.022)), fill=255)


st, tw = draw(w, h, star), draw(w, h, twigs)
yy, xx = grid(PATCH)
thr = 0.82 + 0.18 * np.sin((xx * 1.0 + yy * 0.35) * 1.7)
c = np.ones((h, w, 3)) * hexc('16264f') * weave(h, w, 1.6)[..., None]
gold = np.clip(rim + line + st, 0, 1)
c = mix(mix(c, hexc('c89a42') * 1.0, gold * thr), hexc('d9d8d0'), tw * thr)
put(PATCH, c, 0.8 - 0.2 * gold, 0.25 * gold, (gold + tw) * 6 * thr + rim * 4)
for reg, col, rg, mt in ((GOLD, 'd0a347', 0.27, 0.95), (STEEL, 'b4b7bb', 0.3, 0.95), (PEARL, 'c9ced4', 0.3, 0.0)):
    q = noise(reg[3], reg[2], 6)
    put(reg, np.ones((reg[3], reg[2], 3)) * hexc(col) * (0.92 + 0.16 * q)[..., None], rg + 0.1 * q, mt)
pearl = grid(PEARL) - 30
for a_ in range(4):  # button holes
    dd = np.hypot(pearl[1] - 6.5 * (1 if a_ % 2 else -1), pearl[0] - 6.5 * (1 if a_ > 1 else -1))
    A[340:400, 860:920] *= (1 - 0.8 * (1 - smooth(dd, 2.5, 4)))[..., None]
Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).save(f'{W}/kit_base.png')
Image.fromarray((np.stack([np.ones_like(R), np.clip(R, 0, 1), M], -1) * 255).astype(np.uint8)).save(f'{W}/kit_orm.png')
gy, gx = np.gradient(gaussian_filter(H, 0.6))
nn = np.stack([-gx * 0.35, gy * 0.35, np.ones_like(gx)], -1)
nn /= np.linalg.norm(nn, axis=2, keepdims=True)
Image.fromarray(((nn * 0.5 + 0.5) * 255).round().astype(np.uint8)).save(f'{W}/kit_normal.png')

# ---------------------------------------------------------------- geometry
pos, nor, uvs, wgt, tri = [], [], [], [], []


def ray(o, d, *classes):
    """First point of these pieces of clothing along the ray, and its skin weights."""
    T = I[np.isin(tk, [CL.index(c) for c in classes])]
    d = np.asarray(d, float) / np.linalg.norm(d)
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    e1, e2 = b - a, c - a
    h = np.cross(d, e2)
    det = (e1 * h).sum(1)
    det = np.where(abs(det) < 1e-14, 1e-14, det)
    s = o - a
    u = (s * h).sum(1) / det
    q = np.cross(s, e1)
    v = (q @ d) / det
    t = np.where((u > -1e-6) & (v > -1e-6) & (u + v < 1 + 1e-6), (e2 * q).sum(1) / det, np.inf)
    t[t < 0] = np.inf
    i = t.argmin()
    if not np.isfinite(t[i]):
        return None
    w = np.array([1 - u[i] - v[i], u[i], v[i]])
    return o + d * t[i], w @ FULL[T[i]]


def cloth_weights(*classes, k=6):
    ix = np.unique(I[np.isin(tk, [CL.index(c) for c in classes])])
    tree = cKDTree(P[ix])

    def f(p):
        d, i = tree.query(p, k=k)
        w = 1 / (d + 0.004) ** 2
        return (w[..., None] * FULL[ix[i]]).sum(-2) / w.sum(-1)[..., None]
    return f


def add(p, n, uv, w, faces, reg):
    base = len(pos)
    pos.extend(p); nor.extend(n); wgt.extend(w)
    uvs.extend([((reg[0] + 1 + a * (reg[2] - 2)) / AW, (reg[1] + 1 + b * (reg[3] - 2)) / AH) for a, b in uv])
    tri.extend([[base + i for i in f] for f in faces])


def sheet(p, uv, w, reg, thick, up, edges='lrtb'):
    """A cloth piece from a grid of points [rows][cols], lifted by `thick`, with its cut edges; `up` points outwards."""
    p, uv = np.asarray(p, float), np.asarray(uv, float)
    a, b, _ = p.shape
    gu, gv = np.gradient(p, axis=1), np.gradient(p, axis=0)
    n = np.cross(gu, gv)
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-12
    flip = (n * up).sum() < 0
    n = -n if flip else n
    lift = p + n * thick
    ids_ = np.arange(a * b).reshape(a, b)
    f = []
    for i in range(a - 1):
        for j in range(b - 1):
            q = [ids_[i, j], ids_[i, j + 1], ids_[i + 1, j + 1], ids_[i + 1, j]]
            f += [[q[0], q[2], q[1]], [q[0], q[3], q[2]]] if flip else [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    add(lift.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), np.reshape(w, (a * b, -1)), f, reg)
    w = np.reshape(w, (a, b, -1))
    for e in edges:
        s = {'t': np.s_[0, :], 'b': np.s_[-1, :], 'l': np.s_[:, 0], 'r': np.s_[:, -1]}[e]
        inner = {'t': np.s_[1, :], 'b': np.s_[-2, :], 'l': np.s_[:, 1], 'r': np.s_[:, -2]}[e]
        top, low, side = lift[s], p[s] - n[s] * 0.0015, p[s] - p[inner]
        side = side / (np.linalg.norm(side, axis=1, keepdims=True) + 1e-9)
        m = len(top)
        en = side + n[s] * 0.35
        en /= np.linalg.norm(en, axis=1, keepdims=True)
        fs = []
        for i in range(m - 1):
            q = [i, i + 1, m + i + 1, m + i]
            pp = np.concatenate([top, low])
            if np.cross(pp[q[1]] - pp[q[0]], pp[q[2]] - pp[q[0]]) @ side[i] < 0:
                q = q[::-1]
            fs += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
        add(np.concatenate([top, low]), np.concatenate([en, en]), np.concatenate([uv[s], uv[s]]), np.concatenate([w[s], w[s]]), fs, reg)


def stud(c, n, r, h, w, reg, seg=12, whole=False):
    """A button: a low dome on the surface."""
    n = np.asarray(n, float) / np.linalg.norm(n)
    a = np.cross(n, [0, 0, 1.0])
    a = a / np.linalg.norm(a) if np.linalg.norm(a) > 0.1 else np.array([1.0, 0, 0])
    b = np.cross(n, a)
    p, m, uv, f = [], [], [], []
    for q, z, t in ((1, 0, 0.0), (1, 0.6, 0.35), (0.72, 1, 0.9)):
        for i in range(seg):
            an = i / seg * 2 * np.pi
            e = a * np.cos(an) + b * np.sin(an)
            p.append(c + e * r * q + n * h * z)
            m.append((e * (1 - t) + n * t) / np.linalg.norm(e * (1 - t) + n * t))
            uv.append((0.5 + 0.48 * q * np.cos(an), 0.5 + 0.48 * q * np.sin(an)))
    p.append(c + n * h); m.append(n); uv.append((0.5, 0.5))
    for j in range(2):
        for i in range(seg):
            k, l = (i + 1) % seg, j * seg
            f += [[l + i, l + k, l + seg + k], [l + i, l + seg + k, l + seg + i]]
    f += [[2 * seg + i, 2 * seg + (i + 1) % seg, 3 * seg] for i in range(seg)]
    p = np.array(p)
    if np.cross(p[f[0][1]] - p[f[0][0]], p[f[0][2]] - p[f[0][0]]) @ (p[0] - c) < 0:
        f = [q[::-1] for q in f]
    add(p, m, uv, [w] * len(p), f, reg)


front = np.array([0, -1.0, 0])
polar = lambda a, r, z: np.array([np.sin(a) * r, -np.cos(a) * r, z])
near_shirt = cloth_weights('shirt', 'collar')
# shirt collar: a stand round the throat and two leaves
topz = lambda a: 1.500 + 0.050 * smooth(abs(a), 0.15, 1.35)
topr = lambda a: 0.0835 - 0.003 * smooth(abs(a), 0.6, 1.3)
rs = [np.linspace(-1.36, 1.36, 19)] * 3
g_ = np.array([[polar(a, topr(a) - 0.0015 + e * 0.004, topz(a) + 0.002 - e * 0.034) for a in rs[0]] for e in (0, 0.5, 1)])
sheet(g_, [[(i / 18, e) for i in range(19)] for e in (0, 0.5, 1)], near_shirt(g_), STAND, 0.001, np.zeros(3) + [0, 0, 0] + (g_ - g_.mean((0, 1)) * [1, 0, 1]) * [1, 1, 0], 't')
for m in (-1, 1):
    U_, V_ = 11, 6
    g_, uv = np.zeros((V_, U_, 3)), np.zeros((V_, U_, 2))
    for i in range(U_):
        u = i / (U_ - 1)
        a0, a1 = 0.045 + u * 1.3, 0.40 + u * 0.95
        z1 = 1.432 + 0.082 * u ** 0.8
        r1 = 0.0805 + 0.62 * max(0, 1.48 - z1) + 0.02 * np.sin(a1) ** 1.6 + 0.007
        r1 = r1 + (min(r1, 0.088 + 0.38 * (1.5 - z1)) - r1) * smooth(a1, 0.5, 0.75)
        for j in range(V_):
            v = j / (V_ - 1)
            r = topr(a0) + 0.0015 + (r1 - topr(a0)) * v + 0.0045 * np.sin(np.pi * min(1, v * 1.1)) * (1 - 0.6 * smooth(u, 0.4, 0.9))
            g_[j, i] = polar(m * (a0 + (a1 - a0) * v), r, topz(a0) + 0.003 * np.sin(np.pi * min(v * 3, 1)) + (z1 - topz(a0)) * v)
            uv[j, i] = (u, v)
    sheet(g_, uv, near_shirt(g_), LEAF, 0.0016, g_ * [1, 1, 0], 'lb')
    sheet(g_ - np.array([[polar(np.arctan2(q[0], -q[1]), 0.0002, 0) for q in row] for row in g_]), uv, near_shirt(g_), STAND, 0.0, -g_ * [1, 1, 0], '')
# placket with buttons
zs = np.linspace(1.484, 0.958, 22)
rows = []
for z in zs:
    row = [ray(np.array([x, -1.0, z]), -front, 'shirt') for x in (-0.017, 0, 0.017)]
    rows.append(row)
g_, w_ = np.array([[q[0] for q in r] for r in rows]), np.array([[q[1] for q in r] for r in rows])
g_[1:-1, :, 1] = (g_[:-2, :, 1] + 2 * g_[1:-1, :, 1] + g_[2:, :, 1]) / 4
g_[:, 1, 1] = np.minimum(g_[:, 1, 1], g_[:, [0, 2], 1].mean(1))
sheet(g_, [[(i / 21, e) for e in (0, 0.5, 1)] for i in range(22)], w_, PLACK, 0.0036, front, 'lr')
for z in [1.478] + list(np.arange(1.40, 1.0, -0.083)):
    q, w = ray(np.array([0, -1.0, z]), -front, 'shirt')
    q2, _ = ray(np.array([0, -1.0, z - 0.01]), -front, 'shirt')
    stud(q + front * 0.0037, np.cross([1.0, 0, 0], q2 - q) * (1 if np.cross([1.0, 0, 0], q2 - q)[1] < 0 else -1), 0.0056, 0.0018, w, PEARL)
# belt and buckle, seen in the gap of the vest
xs = np.linspace(-0.115, 0.115, 13)
by = lambda x: -0.1795 + 1.05 * x * x
g_ = np.array([[(x, by(x), z) for x in xs] for z in (0.962, 0.942, 0.922)])
wb = cloth_weights('trousers', 'shirt', k=8)
w_ = np.tile(wb(np.array([[x, by(x), 0.942] for x in xs]))[None], (3, 1, 1))
sheet(g_, [[(i / 12, e) for i in range(13)] for e in (0, 0.5, 1)], w_, BELT, 0.003, front, 'tb')
BX = -0.012
wc = wb(np.array([BX, by(0), 0.942]))


def bar(cx, cz, w, h, y0, d, b=0.0015):
    """A chamfered metal bar facing forward."""
    a = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    s = [(-w / 2 + b, -h / 2 + b), (w / 2 - b, -h / 2 + b), (w / 2 - b, h / 2 - b), (-w / 2 + b, h / 2 - b)]
    p, m, f = [], [], []
    for i in range(4):
        j, k = (i + 1) % 4, len(p)
        e = np.array([(a[i][0] + a[j][0]), 0, (a[i][1] + a[j][1])])
        e = e / np.linalg.norm(e)
        for lo, hi, en in (((a, y0), (a, y0 - d + b), e), ((a, y0 - d + b), (s, y0 - d), (e + front) / 2 ** 0.5)):
            k = len(p)
            p += [(cx + lo[0][i][0], lo[1], cz + lo[0][i][1]), (cx + lo[0][j][0], lo[1], cz + lo[0][j][1]), (cx + hi[0][j][0], hi[1], cz + hi[0][j][1]), (cx + hi[0][i][0], hi[1], cz + hi[0][i][1])]
            m += [en] * 4
            f += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    k = len(p)
    p += [(cx + q[0], y0 - d, cz + q[1]) for q in s]
    m += [front] * 4
    f += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    p = np.array(p)
    f = [q if np.cross(p[q[1]] - p[q[0]], p[q[2]] - p[q[0]]) @ m[q[0]] > 0 else q[::-1] for q in f]
    lo = p.min(0)
    add(p, m, [((q[0] - lo[0]) / 0.07, (q[2] - lo[2]) / 0.07) for q in p], [wc] * len(p), f, STEEL)


y0 = by(0) - 0.0025
for cx, cz, w, h in ((0, 0.9665, 0.056, 0.007), (0, 0.9175, 0.056, 0.007), (-0.0245, 0.942, 0.007, 0.044), (0.0245, 0.942, 0.007, 0.044)):
    bar(cx + BX, cz, w, h, y0, 0.0045)
bar(0.004 + BX, 0.942, 0.036, 0.0045, y0, 0.0055)
bar(0.043 + BX, 0.942, 0.009, 0.047, y0 + 0.001, 0.004)


def patch(c, n, up, w, h, reg, classes, cols, rows_, half, thick=0.0018):
    """A flat piece laid on the clothes: half(v) is its half width from top to bottom, 0..1."""
    n = n / np.linalg.norm(n)
    rt = np.cross(up, n)
    rt /= np.linalg.norm(rt)
    up = np.cross(n, rt)
    g, uv, ws = [], [], []
    for v in rows_:
        for u in cols:
            s = u * half(v)
            q = ray(c + rt * s * w / 2 + up * (0.5 - v) * h + n * 0.15, -n, *classes)
            g.append(q[0]); ws.append(q[1]); uv.append((0.5 + s / 2, v))
    a, b = len(rows_), len(cols)
    g = np.array(g).reshape(a, b, 3)
    d = (g - c) @ n  # bridge folds and pockets below instead of falling into them
    for _ in range(3):
        d2 = d.copy()
        d2[1:-1] = np.maximum(d2[1:-1], (d[:-2] + d[2:]) / 2)
        d2[:, 1:-1] = np.maximum(d2[:, 1:-1], (d[:, :-2] + d[:, 2:]) / 2)
        d = d2
    g = g + ((d - (g - c) @ n))[..., None] * n
    sheet(g, np.array(uv).reshape(a, b, 2), np.array(ws).reshape(a, b, -1), reg, thick, n)


patch(np.array([-0.126, -0.15, 1.357]), np.array([-0.15, -1, 0.12]), np.array([0, 0, 1.0]), 0.096, 0.031, NAME, ['vest'], np.linspace(-1, 1, 7), np.linspace(0, 1, 5), lambda v: 1, 0.0042)
sh = lambda v: 1.0 if v < 0.3 else max(0.02, 1 - ((v - 0.3) / 0.7) ** 2.6)
arm = np.array([0.374, -0.105, -0.382])
arm /= np.linalg.norm(arm)
out_ = np.array([1.0, 0, 0]) - arm * arm[0]
patch(np.array([0.2103, 0.013, 1.428]) + arm * 0.125, out_ + np.array([0, -0.35, 0]), -arm, 0.07, 0.08, PATCH, ['sleeve'], np.linspace(-1, 1, 9), [0, 0.15, 0.3, 0.5, 0.68, 0.82, 0.92, 1], sh)
for m in (-1, 1):
    # along the ridge of the shoulder, point towards the neck
    ends = []
    for x in (0.1, 0.196):
        best = max((ray(np.array([m * x, y, 2.0]), [0, 0, -1.0], 'vest', 'collar') for y in np.linspace(-0.05, 0.08, 27)), key=lambda q: q[0][2] if q else -1)
        ends.append(best[0])
    mid, ax = (ends[0] + ends[1]) / 2, ends[0] - ends[1]
    L = np.linalg.norm(ax)
    ax /= L
    n = np.cross(ax, [0, 1.0, 0])
    n = n if n[2] > 0 else -n
    # patch() runs top to bottom along `up`; the tab runs along x of its picture, so lay it by hand
    g, uv, ws = [], [], []
    cols = [0, 0.2, 0.4, 0.6, 0.82, 0.91, 1]
    side = np.cross(n, ax)
    for t in (-1, -0.5, 0, 0.5, 1):
        for u in cols:
            hw = 1 - max(0, u - 0.82) / 0.18 * 0.72
            q = ray(ends[1] + ax * L * u + side * t * hw * 0.022 + n * 0.12, -n, 'vest', 'collar', 'sleeve')
            g.append(q[0]); ws.append(q[1]); uv.append((u, 0.5 + t * hw / 2))
    g = np.array(g).reshape(5, 7, 3)
    sheet(g, np.array(uv).reshape(5, 7, 2), np.array(ws).reshape(5, 7, -1), TAB, 0.0045, n)
    stud(g[2, 5] + n * 0.0045 - ax * 0.004, n, 0.0065, 0.004, ws[2 * 7 + 5], GOLD)

pos, nor, uvs, wgt = np.array(pos), np.array(nor, float), np.array(uvs), np.array(wgt)
top = np.argsort(-wgt, axis=1)[:, :4]
w4 = np.take_along_axis(wgt, top, 1)
w4 = w4 / w4.sum(1, keepdims=True)
q = np.floor(w4 * 255 + 0.5).astype(int)
q[:, 0] += 255 - q.sum(1)
top[q == 0] = 0
nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
json.dump({'pos': (pos / K + O).round().astype(int).ravel().tolist(), 'nor': (nor * 127).round().astype(int).ravel().tolist(), 'uv': (uvs.clip(0, 1) * 65535).round().astype(int).ravel().tolist(), 'joints': top.ravel().tolist(), 'weights': q.ravel().tolist(), 'idx': np.array(tri).ravel().tolist()}, open(f'{W}/kit.json', 'w'))
print('added triangles', len(tri), 'vertices', len(pos))
