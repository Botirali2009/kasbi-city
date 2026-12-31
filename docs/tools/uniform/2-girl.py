"""Schoolgirls' uniform, step 2: python 2-girl.py <work dir> <waistcoat|blouse> [lo]

White blouse with gathered sleeves and a round collar, burgundy bow, navy waistcoat with adras piping (or none),
plain navy skirt with wide pressed pleats, knee length, dark tights, Mary Jane shoes. Cut from the unfolded T-shirt of the Rocketbox pupil
(its uv chart is a real sewing pattern), so the weights come from the same cloth. Metres, y up, z forward, x+ her left.
"""
import json
import sys
import numpy as np
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.spatial import cKDTree

W, KIND = sys.argv[1:3]
LO = 'lo' in sys.argv[3:]  # the far copy: fewer pleat steps, no blouse hidden under the waistcoat
VEST = KIND == 'waistcoat'
d = json.load(open(f'{W}/geo.json'))
NI = {n: i for i, n in enumerate(d['names'])}
NJ = len(NI)
J = {k: np.array(v) for k, v in d['joints'].items()}
b = d['prims']['cf001_body']
P, U, T = np.array(b['pos']), np.array(b['uv']), np.array(b['idx']).reshape(-1, 3)
FULL = np.zeros((len(P), NJ))
for k in range(4):
    np.add.at(FULL, (np.arange(len(P)), np.array(b['j'])[:, k]), np.array(b['w'], float)[:, k])
FULL /= FULL.sum(1, keepdims=True)
REG = json.load(open(__file__.rsplit('/', 1)[0] + '/regions.json'))  # x, y, w, h in the 1024 px picture
lerp = np.interp


def sm(x, a, c):
    t = np.clip((np.asarray(x, float) - a) / (c - a), 0, 1)
    return t * t * (3 - 2 * t)


parts = []


def add(v, f, uv, w, reg, crease=60, name='', nor=None):
    """uv 0..1 inside a region of the picture."""
    x, y, a, c = REG[reg]
    uv = np.asarray(uv, float)
    uv = np.c_[(x + 1.5 + uv[:, 0] * (a - 3)) / 1024, (y + 1.5 + uv[:, 1] * (c - 3)) / 1024]
    w = np.asarray(w, float)
    parts.append((np.asarray(v, float), np.asarray(f, int).reshape(-1, 3), uv, w / w.sum(1, keepdims=True), crease, name or reg, nor))


def nearest(ix, k=8):
    tree = cKDTree(P[ix])

    def f(v):
        dd, i = tree.query(v, k)
        q = 1 / (dd + 0.004) ** 2
        return (FULL[ix[i]] * q[..., None]).sum(1) / q.sum(1)[:, None]
    return f


def quads(rows, cols, closed=False):
    f = []
    for j in range(rows - 1):
        for i in range(cols - (0 if closed else 1)):
            a, c = j * cols + i, j * cols + (i + 1) % cols
            f += [[a, c, c + cols], [a, c + cols, a + cols]]
    return np.array(f)


def outward(v, f, c=None):
    """Turn a piece so its faces look away from its axis (or the point c)."""
    t = v[f]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    m = t.mean(1)
    o = m - (c if c is not None else np.c_[np.zeros(len(m)), m[:, 1], np.full(len(m), -0.02)])
    return f if (n * o).sum() > 0 else f[:, ::-1]


# ---------------------------------------------------------------- skirt profile, needed by everything above it
SY = [0.30, 0.39, 0.48, 0.57, 0.66, 0.74, 0.80, 0.86, 0.90]
SX, SF, SB = [0.212, 0.203, 0.192, 0.178, 0.161, 0.150, 0.139, 0.121, 0.113], [0.124, 0.122, 0.116, 0.104, 0.088, 0.086, 0.084, 0.081, 0.077], [0.160, 0.154, 0.147, 0.140, 0.132, 0.126, 0.119, 0.101, 0.094]


def oval(a, y, e=2.2):
    s, c = np.sin(a), np.cos(a)
    return (np.abs(s / lerp(y, SY, SX)) ** e + np.abs(c / np.where(c > 0, lerp(y, SY, SF), lerp(y, SY, SB))) ** e) ** (-1 / e)


# ---------------------------------------------------------------- the torso chart: s across (-1..1), v from the back hem over the shoulders to the front hem
tor = np.unique(T[(abs(U[T][:, :, 0] - 0.5) < 0.14).all(1) & (U[T][:, :, 1] > 0.05).all(1) & (U[T][:, :, 1] < 0.752).all(1)])
data = np.c_[P, FULL]
_, one = np.unique(U[tor].round(4), axis=0, return_index=True)
LIN, NEA = LinearNDInterpolator(U[tor[one]], data[tor[one]]), NearestNDInterpolator(U[tor[one]], data[tor[one]])
VB, VF = 0.284, 0.4925  # the armhole between back and front
SIDE_Y = [0.768, 0.802, 0.835, 0.871, 0.924, 0.976, 1.005, 1.039, 1.073, 1.0868]
back_v = lambda y: lerp(y, SIDE_Y, [0.0615, 0.087, 0.106, 0.131, 0.172, 0.206, 0.227, 0.247, 0.274, VB])
front_v = lambda y: lerp(y, SIDE_Y, [0.744, 0.712, 0.687, 0.662, 0.618, 0.582, 0.560, 0.538, 0.512, VF])
edge = lambda v: 0.1312 - 0.0112 * sm(v, VB - 0.002, VB + 0.012) * (1 - sm(v, VF - 0.02, VF - 0.002))


def chart(s, v):
    q = np.c_[0.5 + s * edge(v), v]
    o = LIN(q)
    m = np.isnan(o[:, 0])
    o[m] = NEA(q[m])
    return o


def torso(offset, cols=17, ys=np.linspace(0.768, 1.0868, 11)):
    vs = np.r_[back_v(ys), np.linspace(VB, VF, 17)[1:-1], front_v(ys)[::-1]]
    s = np.linspace(-1, 1, cols)
    S, V = np.meshgrid(s, vs)
    o = chart(S.ravel(), V.ravel())
    v, w = o[:, :3], o[:, 3:]
    f = quads(len(vs), cols)
    # sew the sides: the same point on back and front
    key = np.arange(len(v)).reshape(len(vs), cols)
    for j in range(11):
        for c in (0, cols - 1):
            key[len(vs) - 1 - j, c] = key[j, c]
    key = key.ravel()
    nb = [set() for _ in v]
    for t in key[f]:
        for i in range(3):
            nb[t[i]].add(t[(i + 1) % 3]); nb[t[(i + 1) % 3]].add(t[i])
    hem = set(key.reshape(len(vs), cols)[[0, -1]].ravel())
    arm = set(key.reshape(len(vs), cols)[11:-11][:, [0, -1]].ravel())
    for it in range(8):
        n = v.copy()
        for i in set(key):
            l = [q for q in nb[i] if (i not in hem or q in hem) and (i not in arm or q in arm)]
            n[i] = v[i] * 0.5 + v[l].mean(0) * 0.5
        v = n[key]
    n = vnormal(v, outward(v, f), key)
    v = v + n * offset
    return v, outward(v, f), np.c_[S.ravel(), V.ravel()], w, key


def vnormal(v, f, key):
    t = v[f]
    fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    n = np.zeros_like(v)
    for i in range(3):
        np.add.at(n, key[f[:, i]], fn)
    n = n[key]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def loosen(v, y0, gap, straight):
    """Hang straight from the chest and stay outside the skirt."""
    v = v.copy()
    zc = -0.02
    a, r = np.arctan2(v[:, 0], v[:, 2] - zc), np.hypot(v[:, 0], v[:, 2] - zc)
    s, c = np.sin(a), np.cos(a)
    y = v[:, 1]
    rx, rf, rb = (lerp(y, [0.76, 0.86, 0.95, 1.04, 1.09], q) for q in ([0.150, 0.133, 0.126, 0.122, 0.118], [0.112, 0.104, 0.099, 0.092, 0.075], [0.112, 0.092, 0.084, 0.092, 0.098]))
    col = (np.abs(s / rx) ** 2.4 + np.abs(c / np.where(c > 0, rf, rb)) ** 2.4) ** (-1 / 2.4)
    k = straight * (1 - sm(y, 1.02, 1.09))
    r2 = np.where(col > r, r + (col - r) * k, r)
    sk = np.hypot(oval(np.arctan2(s * r2, zc + c * r2), y) * 1.0, 0)
    now = np.hypot(s * r2, zc + c * r2)
    r2 = r2 + np.clip(sk + gap - now, 0, 1) * (y < y0)
    v[:, 0], v[:, 2] = s * r2, zc + c * r2
    return v


def clip(v, f, val):
    """Keep val > 0, cut exactly on the line. Rows of v carry every attribute."""
    v, val, out, cache = list(v), np.asarray(val), [], {}

    def cut(a, c):
        k = (min(a, c), max(a, c))
        if k not in cache:
            t = np.clip(val[k[0]] / (val[k[0]] - val[k[1]]), 0, 1)
            v.append(v[k[0]] + (v[k[1]] - v[k[0]]) * t)
            cache[k] = len(v) - 1
        return cache[k]
    for t in f:
        o = [val[i] > 0 for i in t]
        poly = []
        for i in range(3):
            a, c = t[i], t[(i + 1) % 3]
            if o[i]:
                poly.append(a)
            if o[i] != o[(i + 1) % 3]:
                poly.append(cut(a, c))
        out += [[poly[0], poly[i], poly[i + 1]] for i in range(1, len(poly) - 1)]
    out = np.array(out)
    used, inv = np.unique(out, return_inverse=True)
    return np.array(v)[used], inv.reshape(-1, 3)


def weld(v, tol=2e-5):
    return np.unique(np.round(v / tol), axis=0, return_index=True, return_inverse=True)[2].ravel()


def loops(v, f):
    """Closed borders of a piece as ordered lists of vertices."""
    k = weld(v)
    first = {}
    for i, q in enumerate(k):
        first.setdefault(q, i)
    e = {}
    for t in f:
        for i in range(3):
            e[(k[t[i]], k[t[(i + 1) % 3]])] = 1
    nxt = {a: c for a, c in e if (c, a) not in e and a != c}
    out = []
    while nxt:
        s = next(iter(nxt))
        l = [s]
        while l[-1] in nxt:
            l.append(nxt.pop(l[-1]))
        out.append([first[q] for q in l[:-1]])
    return [l for l in out if len(l) > 6]


def binding(v, f, w, reg, width, lift, per, pick=lambda c: True, under=0.004, step=0.016, hide=lambda q: np.zeros(len(q), bool)):
    """A ribbon sewn round the borders: over the edge and a little inside."""
    k = weld(v)
    n = vnormal(v, f, np.array([np.flatnonzero(k == q)[0] for q in range(k.max() + 1)])[k])
    for l in loops(v, f):
        p = v[l]
        if not pick(p):
            continue
        L = np.r_[0, np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))]
        m = max(12, int(L[-1] / step))
        t = np.linspace(0, L[-1], m, endpoint=False)
        at = lambda q: np.stack([lerp(t, L, np.r_[q[l][:, i], q[l][:1, i]]) for i in range(q.shape[1])], 1)
        c, nn, ww = at(v), at(n), at(w)
        for k_ in (0.5, -0.53) * 3:  # smooth without shrinking
            c = c + ((np.roll(c, 1, 0) + np.roll(c, -1, 0)) / 2 - c) * k_
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        tg = np.roll(c, -1, 0) - np.roll(c, 1, 0)
        tg /= np.linalg.norm(tg, axis=1, keepdims=True)
        ins = np.cross(nn, tg)
        rows = [c - nn * under + ins * 0.002, c - ins * 0.0028, c - ins * 0.0014 + nn * lift, c + ins * width + nn * 0.0003]
        q = np.array([np.vstack([r, r[:1]]) for r in rows])
        reps = max(1, round(L[-1] / per))
        uu = np.r_[t, L[-1]] / L[-1] * reps
        # the picture is one repeat long: cut the ribbon at every repeat
        for r in range(reps):
            i0, i1 = round(r * m / reps), round((r + 1) * m / reps)
            g = q[:, i0:i1 + 1]
            uv = [[(uu[i] - r), e] for e in (0.02, 0.12, 0.25, 0.98) for i in range(i0, i1 + 1)]
            fs = quads(4, i1 - i0 + 1)
            seen_ = ~hide(g.reshape(-1, 3))[fs].all(1)
            fs = fs[seen_]
            if not len(fs):
                continue
            vv = g.reshape(-1, 3)
            t0 = vv[fs]
            fn = np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0])
            ref = np.tile(np.vstack([nn, nn[:1]])[i0:i1 + 1], (4, 1))
            if (fn * ref[fs[:, 0]]).sum() < 0:
                fs = fs[:, ::-1]
            add(vv, fs, np.clip(uv, 0, 1), np.tile(np.vstack([ww, ww[:1]])[i0:i1 + 1], (4, 1)), reg, 70, 'binding')


def chart_uv(sv, front):
    s, v = sv[:, 0], sv[:, 1]
    return np.c_[0.5 + s / 2 * 0.98, (v - 0.385) / 0.37 if front else (v - 0.05) / 0.36]


def halves(v, f, sv, w, regs, crease=60):
    """Front and back have their own pictures; the join is hidden on top of the shoulder."""
    m = sv[f][:, :, 1].mean(1) > 0.39
    k = weld(v)
    n = vnormal(v, f, np.unique(k, return_index=True)[1][k])
    for side, reg in ((m, regs[0]), (~m, regs[1])):
        if side.any():
            used, inv = np.unique(f[side], return_inverse=True)
            add(v[used], inv.reshape(-1, 3), np.clip(chart_uv(sv[used], reg == regs[0]), 0, 1), w[used], reg, crease, 'torso', n[used])


NECK = np.array([0, -0.056])
radial = lambda v, rx, rz: np.hypot(v[:, 0] / rx, (v[:, 2] - NECK[1]) / np.where(v[:, 2] > NECK[1], rz, 0.043)) - 1
# ---------------------------------------------------------------- blouse
bv, bf, bs, bw, _ = torso(0.0045, ys=np.array([0.855, 0.885, 0.899, 0.909, 0.921, 0.940, 0.970, 1.0, 1.03, 1.06, 1.0868]) if not VEST else np.linspace(0.768, 1.0868, 11))
bv = loosen(bv, 0.0, 0, 0.9)
if not VEST:  # soft cloth pushed up over the waistband
    a, y = np.arctan2(bv[:, 0], bv[:, 2] + 0.02), bv[:, 1]
    puff = 0.010 * np.exp(-((y - 0.935) / 0.035) ** 2) * (1 + 0.35 * np.sin(a * 9 + 1) + 0.25 * np.sin(a * 5))
    target = oval(np.arctan2(bv[:, 0], bv[:, 2]), 0.895) + 0.002
    r = np.hypot(bv[:, 0], bv[:, 2])
    k = 1 - sm(y, 0.901, 0.916)
    bv[:, [0, 2]] *= ((r + puff) * (1 - k) + np.minimum(target, r + puff) * k)[:, None] / r[:, None]
blouse_all = bv.copy()
al = np.c_[bv, bs, bw]
al, bf = clip(al, bf, np.maximum(radial(bv, 0.064, 0.0605), 1.12 - bv[:, 1]))
al, bf = clip(al, bf, al[:, 1] - 0.872)
NL = max(loops(al[:, :3], bf), key=lambda l: al[l, 1].mean())  # neckline
neckline, neck_w = al[NL, :3].copy(), al[NL, 5:].copy()
if VEST:  # only what the waistcoat leaves free
    y, x, z = al[:, 1], abs(al[:, 0]), al[:, 2]
    v_open = np.where(z > -0.06, lerp(y, [0.99, 1.19], [-0.004, 0.082]) - x + (0.012 if LO else 0.022), 0.103 - np.hypot(x, z + 0.06))
    v_open = np.minimum(v_open, np.where(z > -0.06, y - (1.008 if LO else 0.988), y - 1.125))
    rim = abs(al[:, 3]) - 0.74
    rim = np.where((al[:, 4] > VB - 0.01) & (al[:, 4] < VF + 0.01), rim, -0.1)
    al, bf = clip(al, bf, np.maximum(v_open / 0.1, rim))
halves(al[:, :3], bf, al[:, 3:5], al[:, 5:], ('blouse_f', 'blouse_b'))


# ---------------------------------------------------------------- sleeves, sewn into the armhole, gathered into a cuff
arms = np.unique(T[(abs(U[T][:, :, 0].mean(1) - 0.5) > 0.115) & (U[T][:, :, 1].mean(1) > 0.28) & (U[T][:, :, 1].mean(1) < 0.5)])
arm_w = nearest(arms, 10)
N = 18
cw, sv = 17, None
for sd, sg in (('L', 1), ('R', -1)):
    A, E, H = (J[f'Bip01_{sd}_{q}'] for q in ('UpperArm', 'Forearm', 'Hand'))
    vs = np.linspace(VB, VF, 60)
    o = chart(np.full(60, float(sg)), vs)[:, :3]
    # the border of the finished blouse, not of the old shirt
    tree = cKDTree(blouse_all)
    grid_edge = np.flatnonzero((bs[:, 0] == sg) & (bs[:, 1] >= VB - 1e-6) & (bs[:, 1] <= VF + 1e-6))
    g = blouse_all[grid_edge][np.argsort(bs[grid_edge, 1])]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))]
    hole = np.stack([lerp(np.arange(N) / N * L[-1], L, g[:, i]) for i in range(3)], 1)
    a, c = (E - A) / np.linalg.norm(E - A), (H - E) / np.linalg.norm(H - E)
    la, lb = np.linalg.norm(E - A), np.linalg.norm(H - E)

    def frame(t):
        k = sm(t, 0.86, 1.14)
        ax = a * (1 - k) + c * k
        ax /= np.linalg.norm(ax)
        p = A + a * la * min(t, 1) + (c * lb * (t - 1) if t > 1 else 0)
        e1 = np.cross(ax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1)
        return p, ax, e1, np.cross(ax, e1)
    p0, ax, e1, e2 = frame(0.2)
    ang = np.unwrap(np.arctan2((hole - p0) @ e2, (hole - p0) @ e1))
    turn = np.sign(ang[-1] - ang[0])
    ang = ang.mean() + turn * (np.arange(N) - (N - 1) / 2) / N * 2 * np.pi
    ts = [0.30, 0.45, 0.62, 0.80, 0.93, 1.05, 1.2, 1.38, 1.55, 1.70, 1.80, 1.86]
    rad = lambda t: lerp(t, [0.2, 0.45, 0.8, 1.0, 1.3, 1.6, 1.77, 1.86], [0.0545, 0.0515, 0.0475, 0.046, 0.045, 0.047, 0.044, 0.0285])
    ring = lambda t, r, wob=0.0: (lambda q: q[0] + (q[2] * np.cos(ang)[:, None] + q[3] * np.sin(ang)[:, None]) * (r * (1 + wob * (np.sin(ang * 7 + t * 4) + 0.5 * np.sin(ang * 4 - t * 9))))[:, None] if np.ndim(r) else q[0] + (q[2] * np.cos(ang)[:, None] + q[3] * np.sin(ang)[:, None]) * (r * (1 + wob * (np.sin(ang * 7 + t * 4) + 0.5 * np.sin(ang * 4 - t * 9))))[:, None])(frame(t))
    r1 = ring(0.30, rad(0.30))
    top = sm(hole[:, 1], 1.09, 1.16)[:, None]
    up = (hole - p0) / np.linalg.norm(hole - p0, axis=1, keepdims=True)
    rows = [hole, hole * 0.62 + r1 * 0.38 + up * 0.0065 * top + a * 0.002]
    rows += [ring(t, rad(t), 0.012 + 0.03 * np.exp(-((t - 1.73) / 0.09) ** 2) + 0.02 * np.exp(-((t - 1.0) / 0.12) ** 2)) for t in ts]
    g = np.array([np.vstack([r, r[:1]]) for r in rows])
    v = g.reshape(-1, 3)
    LL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
    uv = np.array([[i / N, l / LL[-1]] for l in LL for i in range(N + 1)])
    cen = np.repeat(g[:, :-1].mean(1), N + 1, 0)
    f = quads(len(rows), N + 1)
    f = outward(v, f, cen[f[:, 0]])
    w = arm_w(v)
    k = np.repeat(np.r_[1.0, 0.45, np.zeros(len(ts))], N + 1)[:, None]
    bn = cKDTree(blouse_all).query(v)[1]
    add(v, f, uv, w * (1 - k) + bw[bn] * k, 'sleeve')
    # cuff: a folded band with a button
    rows = [ring(t, r) for t, r in ((1.835, 0.0265), (1.84, 0.0305), (1.85, 0.0315), (2.03, 0.0300), (2.045, 0.0288), (2.02, 0.0215))]
    g = np.array([np.vstack([r, r[:1]]) for r in rows])
    v = g.reshape(-1, 3)
    uv = np.array([[i / N, e] for e in (0.0, 0.03, 0.1, 0.9, 0.97, 1) for i in range(N + 1)])
    f = quads(6, N + 1)
    f = outward(v, f, np.repeat(g[:, :-1].mean(1), N + 1, 0)[f[:, 0]] * 1.0)
    add(v, f, uv, arm_w(v), 'cuff', 50)
    CUFF = ring(1.88, 0.0312)


def stud(c, n, r, h, w, reg, seg=10):
    n = np.asarray(n, float) / np.linalg.norm(n)
    a = np.cross(n, [0, 1.0, 0]); a /= np.linalg.norm(a)
    e = np.cross(n, a)
    p, uv = [], []
    for q, z in ((1, 0), (1, 0.55), (0.7, 1)):
        for i in range(seg):
            t = i / seg * 2 * np.pi
            p.append(c + (a * np.cos(t) + e * np.sin(t)) * r * q + n * h * z); uv.append((0.5 + 0.49 * q * np.cos(t), 0.5 + 0.49 * q * np.sin(t)))
    p.append(c + n * h * 1.05); uv.append((0.5, 0.5))
    f = quads(3, seg, True).tolist() + [[2 * seg + i, 2 * seg + (i + 1) % seg, 3 * seg] for i in range(seg)]
    p = np.array(p)
    add(p, outward(p, np.array(f), c - n * 0.01), uv, np.tile(w, (len(p), 1)), reg, 50, 'stud')


# ---------------------------------------------------------------- waistcoat
surf = [blouse_all]
if VEST:
    v, f, s, w, _ = torso(0.0105)
    v = loosen(v, 0.9, 0.0085, 0.95)
    hem = lerp(abs(v[:, 0]), [0, 0.045, 0.15], [0.800, 0.783, 0.797])
    al = np.c_[v, s, w]
    # lower rows follow the hem: two soft points in front
    y, x, z = al[:, 1], abs(al[:, 0]), al[:, 2]
    al, f = clip(al, f, np.where(z > -0.02, y - hem, y - 0.795))
    y, x, z = al[:, 1], abs(al[:, 0]), al[:, 2]
    al, f = clip(al, f, np.where(z > -0.06, x - lerp(y, [1.0, 1.02, 1.12, 1.19], [-0.01, 0.0, 0.052, 0.080]), np.maximum(np.hypot(x / 0.079, (z + 0.06) / 0.047) - 1, (1.150 - y) * 10)))
    inside = np.minimum(al[:, 4] - VB, VF - al[:, 4])
    al, f = clip(al, f, 1.004 - 0.13 * sm(inside, -0.004, 0.030) - abs(al[:, 3]))
    v, s, w = al[:, :3], al[:, 3:5], al[:, 5:]
    surf.append(v)
    halves(v, f, s, w, ('vest_f', 'vest_b'))
    binding(v, f, w, 'piping', 0.0075, 0.0022, 0.12, hide=lambda q: (abs(q[:, 0]) < 0.092) & (q[:, 2] < -0.035) & (q[:, 1] > 1.13))
    front = v[(v[:, 2] > 0) & (abs(v[:, 0]) < 0.03)]
    fz = LinearNDInterpolator(front[:, :2], front[:, 2])
    wt = cKDTree(v)
    for y in (0.985, 0.935, 0.885, 0.835):
        z = float(fz(0.0, y))
        c = np.array([0.0, y, z])
        dy = float(fz(0.0, y + 0.01)) - float(fz(0.0, y - 0.01))
        stud(c + [0, 0, 0.0004], [0, -dy / 0.02, 1], 0.0068, 0.0040, w[wt.query(c)[1]], 'gold')
else:
    front = blouse_all[(blouse_all[:, 2] > 0) & (abs(blouse_all[:, 0]) < 0.03)]
    fz = LinearNDInterpolator(front[:, :2], front[:, 2])
    wt = cKDTree(blouse_all)
    for y in (1.075, 1.03, 0.985, 0.94):
        z = float(fz(0.0, y))
        c = np.array([0.0, y, z])
        dy = float(fz(0.0, y + 0.01)) - float(fz(0.0, y - 0.01))
        stud(c + [0, 0, 0.0004], [0, -dy / 0.02, 1], 0.0052, 0.0022, bw[wt.query(c)[1]], 'pearl', 8)

# ---------------------------------------------------------------- round collar, two halves, lying on whatever is under it
top = [LinearNDInterpolator(q[q[:, 1] > 1.03][:, [0, 2]], q[q[:, 1] > 1.03][:, 1]) for q in surf]


def height(x, z):
    h = [float(t(x, z)) for t in top]
    h = [q for q in h if np.isfinite(q)]
    return max(h) if h else np.nan


na = np.arctan2(neckline[:, 0], neckline[:, 2] - NECK[1])
o = np.argsort(na)
near_t = nearest(tor, 10)
for sg in (1, -1):
    C, R = 15, 7
    as_ = np.linspace(0.015, np.pi + 0.012, C)
    g = np.zeros((R, C, 3))
    for i, a in enumerate(as_):
        n0 = np.array([lerp(sg * a, na[o], neckline[o, k], period=2 * np.pi) for k in range(3)])
        dr = np.array([np.sin(sg * a), 0, np.cos(a)])
        wd = 0.043 * (0.45 + 0.55 * np.sqrt(np.clip(1 - (1 - np.clip((a - 0.05) / 0.5, 0, 1)) ** 2, 0, 1))) * (1 - 0.12 * sm(a, 1.6, 3.0))
        # up from the neckline, over a soft fold, then down along the shoulder
        prev, run = None, 0.0
        path = []
        for q in np.linspace(0, 0.08, 60):
            p = n0 + dr * q
            h = height(p[0], p[2])
            if np.isfinite(h):
                p[1] = h + 0.0045 + 0.0065 * sm(a, 1.5, 2.6) + 0.010 * np.exp(-(q / 0.010) ** 2)
            elif prev is None:
                p[1] = n0[1] + 0.0145
            else:  # past the edge of the shoulders: hang straight down
                p = prev + [0, -0.0014, 0] + dr * 0.0003
            if prev is not None:
                run += np.linalg.norm(p - prev)
            path.append((run, p)); prev = p
        rr = np.array([q[0] for q in path]); pp = np.array([q[1] for q in path])
        for j in range(R):
            e = j / (R - 1)
            g[j, i] = [lerp(e * wd, rr, pp[:, k]) for k in range(3)]
        # the inside of the stand, against the neck
    for _ in range(3):  # lay the cloth evenly
        g[1:, 1:-1, 1] = np.maximum(g[1:, 1:-1, 1], (g[1:, :-2, 1] + g[1:, 2:, 1]) / 2)
    inner = g[0] + np.array([[-0.004 * np.sin(sg * a), -0.014, -0.004 * np.cos(a)] for a in as_])
    low = g[-1] - [0, 0.0032, 0]
    G = np.concatenate([inner[None], g, low[None]])
    uv = np.array([[i / (C - 1), e] for e in [0.0] + list(0.04 + 0.92 * np.linspace(0, 1, R)) + [1.0] for i in range(C)])
    v = G.reshape(-1, 3)
    f = quads(R + 2, C)
    t = v[f]
    if np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1].sum() < 0:
        f = f[:, ::-1]
    # the short front edge
    e0 = G[1:-1, 0]
    e1 = e0 - [0.0012 * sg, 0.003, 0]
    add(np.vstack([e0, e1]), quads(2, R), [[0.004, 0.04 + 0.92 * j / (R - 1)] for _ in (0, 1) for j in range(R)], near_t(np.vstack([e0, e1])), 'collar', 60)
    add(v, f, uv, near_t(v), 'collar', 75)

# ---------------------------------------------------------------- bow at the throat
bc = np.array([0.0, 1.158, 0.0])
zf = LinearNDInterpolator(np.vstack(surf)[np.vstack(surf)[:, 2] > -0.01][:, :2], np.vstack(surf)[np.vstack(surf)[:, 2] > -0.01][:, 2])


def chest(x, y):
    q = float(zf(x, y))
    return q if np.isfinite(q) else 0.01


bc[2] = chest(0, 1.148) + 0.015
bw0 = near_t(bc[None])[0]
for sg in (1, -1):
    C, R = 9, 7
    for face in (1, -1):
        g = np.zeros((R, C, 3))
        for i in range(C):
            u = i / (C - 1)
            hw = 0.0065 + 0.0145 * sm(u, 0, 0.62) - 0.0025 * sm(u, 0.8, 1.0)
            for j in range(R):
                t = j / (R - 1) * 2 - 1
                dep = 0.0095 * np.sin(np.pi * min(u * 1.02, 1) ** 0.8) * (1 - abs(t) ** 3) + 0.0012
                fold = 0.0022 * np.cos(t * np.pi * 2.5) * (1 - u) ** 1.2
                x = sg * (0.004 + 0.043 * u + 0.002 * (1 - t * t) * u)
                y = bc[1] + t * hw - 0.005 * u * u
                z = bc[2] + face * dep + (fold if face > 0 else 0) - 0.010 * u * u
                g[j, i] = [x, y, z]
        v = g.reshape(-1, 3)
        f = quads(R, C)
        t0 = v[f]
        if np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0])[:, 2].sum() * face < 0:
            f = f[:, ::-1]
        add(v, f, [[0.1 + 0.8 * i / (C - 1), j / (R - 1)] for j in range(R) for i in range(C)], np.tile(bw0, (len(v), 1)), 'bow', 60)
    # tail with a slanted end
    C, R = 5, 9
    g = np.zeros((R, C, 3))
    for j in range(R):
        e = j / (R - 1)
        for i in range(C):
            t = i / (C - 1) * 2 - 1
            hw = 0.0055 + 0.0085 * sm(e, 0, 0.7)
            x = sg * (0.004 + 0.021 * e) + t * hw
            y = bc[1] - 0.004 - (0.072 + 0.010 * t * sg) * e
            g[j, i] = [x, y, max(chest(x, y) + 0.0075, bc[2] - 0.004 - 0.02 * e * 0) + 0.0022 * np.cos(t * np.pi * 1.5 + e * 2) * (1 - 0.5 * e)]
    v = g.reshape(-1, 3)
    f = quads(R, C)
    t0 = v[f]
    if np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0])[:, 2].sum() < 0:
        f = f[:, ::-1]
    add(v, f, [[0.1 + 0.8 * j / (R - 1), i / (C - 1)] for j in range(R) for i in range(C)], near_t(v), 'bow', 60)
g = []
for th in np.linspace(0, 2 * np.pi, 11):
    for x, k in ((-0.0075, 0.86), (-0.003, 1.0), (0.003, 1.0), (0.0075, 0.86)):
        g.append([x, bc[1] + 0.0098 * k * np.sin(th), bc[2] + 0.003 + 0.0098 * k * np.cos(th)])
g = np.array(g)
add(g, outward(g, quads(11, 4), bc + [0, 0, 0.003]), [[0.42 + 0.05 * i, j / 10] for j in range(11) for i in range(4)], np.tile(bw0, (len(g), 1)), 'bow', 60)

# ---------------------------------------------------------------- pleated skirt
# twelve wide flat panels, one in the middle of the front, with a deep narrow fold between them
PL, SUB = 12, [0.0, 0.055, 0.11, 0.555] if LO else [0.0, 0.055, 0.11, 0.33, 0.555, 0.78]
ys = [0.893, 0.835, 0.74, 0.61, 0.51, 0.44, 0.380] if LO else [0.893, 0.870, 0.835, 0.78, 0.70, 0.61, 0.54, 0.48, 0.43, 0.380]
if VEST:
    ys = ys[1 if LO else 2:]
v, uv = [], []
cols = PL * len(SUB) + 1


def skirt_w(v):
    y = v[:, 1]
    t = sm(-y, -0.80, -0.50) * 0.92
    rear = sm(-v[:, 2], -0.02, 0.09)  # behind, each half goes with its own calf, or the leg would come through
    s = 0.5 + (sm(v[:, 0], -0.15 + 0.07 * rear, 0.15 - 0.07 * rear) - 0.5) * (1 - 0.3 * sm(-y, -0.62, -0.4) * (1 - rear))
    k = sm(-y, -0.50 - 0.07 * rear, -0.385 + 0.025 * rear) * (1 - 0.08 * rear)
    w = np.zeros((len(v), NJ))
    w[:, NI['Bip01_Pelvis']] = 1 - t
    up = sm(y, 0.70, 0.79)[:, None]  # under the waist it moves with the cloth above it
    for n, q in (('L', s), ('R', 1 - s)):
        w[:, NI[f'Bip01_{n}_Thigh']] = t * q * (1 - k)
        w[:, NI[f'Bip01_{n}_Calf']] = t * q * k
    return w * (1 - up) + near_t(v) * up


sk_v, sk_f = [], []
top_y, hem_y = 0.905, 0.380  # the knee is at 0.409: the hem just covers it
for p in range(PL):
    base = len(sk_v)
    for y in ys:
        amp = lerp(y, [0.30, 0.78, 0.86, 0.905], [0.0190, 0.0055, 0.0012, 0.0006])  # stitched down as far as the hips
        for q in SUB + [1.0]:
            h = -1.3 if q == 0.055 else 0.25 + 0.35 * np.sin(np.pi * (q - 0.11) / 0.89) if 0.11 <= q else 0.25
            a = (p + q - 0.555) / PL * 2 * np.pi
            sway = 0.004 * np.sin(a * 3 + 1) * sm(-y, -0.75, -0.3)
            r = oval(a, y) + amp * h + sway + 0.022 * max(0, -np.cos(a)) * sm(-y, -0.6, -0.36)
            sk_v.append([np.sin(a) * r, y + 0.003 * np.sin(a * 2 + 0.7) * sm(-y, -0.6, -0.3), np.cos(a) * r])
            uv.append([(p % 2 + q) / 2, (top_y - y) / (top_y - hem_y)])
    sk_f += (quads(len(ys), len(SUB) + 1) + base).tolist()
sk_v = np.array(sk_v)
sk_f = outward(sk_v, np.array(sk_f), np.c_[np.zeros(len(sk_f)), sk_v[np.array(sk_f)][:, :, 1].mean(1), np.zeros(len(sk_f))])
add(sk_v, sk_f, uv, skirt_w(sk_v), 'plaid', 38)
# a dark lining across the inside, so that nobody looks up it when she sits
for ly_ in (0.455, 0.53):
    a_ = np.arange(24) / 24 * 2 * np.pi
    r_ = oval(a_, ly_) - 0.024
    v = np.vstack([np.c_[np.sin(a_) * r_, np.full(24, ly_), np.cos(a_) * r_], [[0, ly_, 0]]])
    f = np.array([[i, (i + 1) % 24, 24] for i in range(24)])
    add(v, outward(v, f, np.tile([0, 1.0, 0], (24, 1))), np.tile([0.5, 0.5], (25, 1)), skirt_w(v), 'tights', 60, 'plaid')
if not VEST:
    M = 40
    rows = [(0.866, -0.004), (0.8665, 0.0045), (0.870, 0.0058), (0.901, 0.0050), (0.9045, 0.0040), (0.9045, -0.004)]
    g = np.array([[(np.sin(a) * (oval(a, max(y, 0.866)) + e), y, np.cos(a) * (oval(a, max(y, 0.866)) + e)) for a in np.linspace(0, 2 * np.pi, M + 1)] for y, e in rows])
    v = g.reshape(-1, 3)
    add(v, outward(v, quads(6, M + 1)), [[abs((i / M * 4 + 1) % 2 - 1), e] for e in (0, 0.03, 0.12, 0.88, 0.97, 1) for i in range(M + 1)], near_t(v), 'band', 50)

# ---------------------------------------------------------------- tights and shoes
for sd, sg in (('L', 1), ('R', -1)):
    ly = [0.56, 0.49, 0.44, 0.40, 0.35, 0.29, 0.23, 0.17, 0.12, 0.085, 0.06]
    cx = lerp(ly, [0.066, 0.409, 0.757], [0.099, 0.086, 0.074])
    cz = lerp(ly, [0.066, 0.12, 0.27, 0.36, 0.41, 0.56], [-0.050, -0.053, -0.052, -0.040, -0.027, -0.012])
    rr = lerp(ly, [0.06, 0.085, 0.12, 0.17, 0.23, 0.29, 0.35, 0.40, 0.44, 0.49, 0.56], [0.029, 0.0265, 0.0270, 0.0325, 0.0400, 0.0440, 0.0430, 0.0425, 0.0445, 0.0490, 0.0560])
    M = 14
    g = np.array([[(sg * x + np.sin(a) * r, y, z + np.cos(a) * r * 1.07) for a in np.linspace(0, 2 * np.pi, M + 1)] for x, y, z, r in zip(cx, ly, cz, rr)])
    v = g.reshape(-1, 3)
    w = np.zeros((len(v), NJ))
    k, a = sm(-v[:, 1], -0.46, -0.36), sm(-v[:, 1], -0.115, -0.065)
    w[:, NI[f'Bip01_{sd}_Thigh']], w[:, NI[f'Bip01_{sd}_Calf']], w[:, NI[f'Bip01_{sd}_Foot']] = 1 - k, k * (1 - a), k * a
    f = quads(len(ly), M + 1)
    add(v, outward(v, f, np.repeat(np.c_[sg * cx, ly, cz], M + 1, 0)[f[:, 0]]), [[i / M, j / (len(ly) - 1)] for j in range(len(ly)) for i in range(M + 1)], w, 'tights')
    K = 0.82
    ank = np.array([sg * 0.099, 0, -0.048])
    dr, sdv = np.array([sg * np.sin(0.24), 0, np.cos(0.24)]), np.array([np.cos(0.24), 0, -sg * np.sin(0.24)])
    ds = np.array([-0.058, -0.052, -0.035, -0.012, 0.015, 0.045, 0.075, 0.105, 0.135, 0.160, 0.178, 0.188, 0.192]) * K
    hw = lerp(ds / K, [-0.058, -0.052, -0.035, 0, 0.04, 0.09, 0.12, 0.145, 0.165, 0.18, 0.188, 0.192], [0.012, 0.022, 0.030, 0.033, 0.034, 0.040, 0.042, 0.041, 0.036, 0.028, 0.019, 0.008]) * K
    tp = lerp(ds / K, [-0.058, -0.05, -0.03, 0, 0.03, 0.065, 0.09, 0.12, 0.15, 0.175, 0.192], [0.066, 0.092, 0.112, 0.114, 0.100, 0.080, 0.067, 0.056, 0.048, 0.040, 0.029]) * K
    bt = lerp(ds / K, [-0.058, -0.03, 0, 0.05, 0.09, 0.12, 0.16, 0.192], [0.030, 0.026, 0.025, 0.022, 0.014, 0.011, 0.012, 0.018]) * K

    def foot(off, M=18):
        v = []
        for D, h, t, q in zip(ds, hw, tp, bt):
            D, h, t = D * (1 + off / 0.1), h + off, t + off
            for i in range(M + 1):
                a = i / M * 2 * np.pi
                s, c = np.sin(a), np.cos(a)
                m, hh, e = (t + q) / 2, (t - q) / 2, 2.0 if c > 0 else 3.2
                yy = np.sign(c) * abs(c) ** (2 / e) * hh
                ww = np.sign(s) * abs(s) ** (2 / e) * h * (1 - 0.32 * np.clip(yy / hh, 0, 1) * (D < 0.09))
                p = ank + dr * D + sdv * ww
                p[1] = m + yy
                v.append(p)
        v = np.array(v).reshape(-1, M + 1, 3)  # round off heel and toe
        end = lambda r, e: r.mean(0) + (r - r.mean(0)) * 0.05 + dr * e
        v = np.concatenate([end(v[0], -0.0015)[None], v, end(v[-1], 0.0015)[None]])
        return v.reshape(-1, 3), M + 1
    along = lambda q: (q - ank) @ dr

    def foot_w(v):
        t = sm(along(v), 0.070, 0.112)
        w = np.zeros((len(v), NJ))
        w[:, NI[f'Bip01_{sd}_Foot']], w[:, NI[f'Bip01_{sd}_Toe0']] = 1 - t, t
        return w
    axis = lambda v: ank + dr * np.clip(along(v), -0.03, 0.14)[:, None] + [0, 0.035, 0]
    # stocking foot: only the part the shoe leaves open
    v, n = foot(0.0)
    v[:, 1] = np.minimum(v[:, 1], 0.082)
    f = quads(len(v) // n, n)
    q = along(v)[f].mean(1)
    f = f[(q < 0.098) & (v[f][:, :, 1].mean(1) > 0.028)]
    add(v, outward(v, f, axis(v)[f[:, 0]]), np.c_[(v[:, 0] * sg - 0.05) / 0.12, 0.85 + 0.1 * (v[:, 1] / 0.09)].clip(0, 1), foot_w(v), 'tights', 70)
    # shoe with a low cut front
    v, n = foot(0.0042)
    line = lambda q: lerp(along(q) / K, [-0.07, -0.045, 0.0, 0.04, 0.075, 0.094, 0.104, 0.116], [0.080, 0.074, 0.060, 0.052, 0.050, 0.056, 0.072, 0.2]) * K
    f = outward(v, quads(len(v) // n, n), axis(v)[quads(len(v) // n, n)[:, 0]])
    at = np.c_[v, (along(v) + 0.05) / 0.22, v[:, 1] / 0.11]
    at, f = clip(at, f, line(v) - v[:, 1])
    v = at[:, :3]
    add(v, f, at[:, 3:5].clip(0, 1), foot_w(v), 'shoe', 60)
    binding(v, f, foot_w(v), 'strap', 0.0022, 0.0009, 0.3, pick=lambda p: p[:, 1].mean() > 0.03, under=0.003, step=0.012)
    # strap over the instep and its buckle
    a = np.linspace(-1.75, 1.75, 15)
    rows = []
    for D, lift in ((0.0400, 0.0025), (0.0405, 0.0048), (0.0500, 0.0048), (0.0505, 0.0025)):
        h, t, q = (lerp(D, ds, z) for z in (hw, tp, bt))
        r = []
        for x in a:
            s, c = np.sin(x), np.cos(x)
            m, hh = (t + q) / 2, (t - q) / 2 + lift
            yy = c * hh if c > 0 else -abs(c) ** (2 / 3.2) * hh
            ww = np.sign(s) * abs(s) ** (1 if c > 0 else 2 / 3.2) * (h + lift) * (1 - 0.32 * np.clip(yy / hh, 0, 1))
            p = ank + dr * D + sdv * ww
            p[1] = m + yy
            r.append(p)
        rows.append(r)
    v = np.array(rows).reshape(-1, 3)
    f = quads(4, 15)
    add(v, outward(v, f, axis(v)[f[:, 0]]), [[i / 14, e] for e in (0, 0.2, 0.8, 1) for i in range(15)], foot_w(v), 'strap', 50)
    c = np.array(rows[1][4 if sg < 0 else 10]) * 0.5 + np.array(rows[2][4 if sg < 0 else 10]) * 0.5
    nn = c - (ank + dr * 0.045 + [0, 0.045, 0])
    stud(c, nn, 0.0052, 0.0022, foot_w(c[None])[0], 'gold', 8)
    # sole and heel
    M = 26
    an = np.arange(M) / M * 2 * np.pi
    D = 0.067 * K - 0.131 * K * np.cos(an)
    hs = (np.interp(D, ds, hw) + 0.0062) * np.clip(abs(np.sin(an)) * 2.4, 0, 1) ** 0.6 * np.where(np.sin(an) >= 0, 1, -1)
    up = lerp(D / K, [-0.06, 0, 0.05, 0.09, 0.12, 0.16, 0.2], [0.036, 0.032, 0.028, 0.019, 0.016, 0.017, 0.024]) * K
    lo = lerp(D / K, [-0.06, 0.018, 0.030, 0.08, 0.12, 0.17, 0.2], [0.0, 0.0, 0.017, 0.008, 0.0, 0.001, 0.008]) * K
    v = np.array([[*(ank + dr * D[i % M] + sdv * hs[i % M])[[0]], y[i % M], (ank + dr * D[i % M] + sdv * hs[i % M])[2]] for y in (up, lo) for i in range(M + 1)])
    f = quads(2, M + 1)
    f = outward(v, f, axis(v)[f[:, 0]])
    add(v, f, [[abs((i / M * 2 + 1) % 2 - 1), e] for e in (0.05, 0.95) for i in range(M + 1)], foot_w(v), 'sole', 40)
    bot = v[M + 1:2 * M + 1]
    f = []
    for i in range(M // 2):
        q = [i, i + 1, (M - i - 1) % M, (M - i) % M]
        f += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    f = np.array([t for t in f if len(set(t)) == 3])
    t0 = bot[f]
    if np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0])[:, 1].sum() > 0:
        f = f[:, ::-1]
    add(bot, f, np.tile([0.5, 0.5], (M, 1)), foot_w(bot), 'sole', 40)

# ---------------------------------------------------------------- her hands stay as they are
for sg in (1, -1):
    m = (U[T][:, :, 1].mean(1) < 0.245) & ((U[T][:, :, 0].mean(1) > 0.82) if sg > 0 else (U[T][:, :, 0].mean(1) < 0.18)) & (P[T][:, :, 1].mean(1) > 0.5)
    used, inv = np.unique(T[m], return_inverse=True)
    q = U[used]
    add(P[used], inv.reshape(-1, 3), np.c_[(1 - q[:, 0] if sg > 0 else q[:, 0]) / 0.205, q[:, 1] / 0.26], FULL[used], 'hand', 180)

# ---------------------------------------------------------------- normals with creases, four weights
out = dict(pos=[], nor=[], uv=[], joints=[], weights=[], idx=[])
count = {}
for v, f, uv, w, crease, name, nor in parts:
    t = v[f]
    fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    ar = np.linalg.norm(fn, axis=1)
    ok = ar > 1e-10
    f, fn, nn = f[ok], fn[ok], fn[ok] / ar[ok][:, None]
    k = weld(v)
    lst = [[] for _ in range(k.max() + 1)]
    for i, t in enumerate(f):
        for x in t:
            lst[k[x]].append(i)
    if name == 'plaid' or LO and not VEST and name in ('torso', 'band'):  # not to be simplified
        out.setdefault('keep', []).append([len(out['idx']), len(out['idx']) + 3 * len(f)])
    cr, seen = np.cos(np.radians(crease)), {}
    base = len(out['pos'])
    order = np.argsort(-w, axis=1)[:, :4]
    w4 = np.take_along_axis(w, order, 1)
    w4 = w4 / w4.sum(1, keepdims=True)
    for i, t in enumerate(f):
        for x in t:
            l = np.array(lst[k[x]])
            l = l[nn[l] @ nn[i] >= cr - 1e-9]
            m = fn[l].sum(0)
            m = m / (np.linalg.norm(m) + 1e-12) if nor is None else nor[x]
            key = (x, *np.round(m * 30).astype(int))
            if key not in seen:
                seen[key] = base + len(seen)
                out['pos'].append(v[x].round(5).tolist()); out['nor'].append(m.round(4).tolist()); out['uv'].append(uv[x].round(5).tolist())
                out['joints'].append(np.where(w4[x] > 0.002, order[x], 0).tolist()); out['weights'].append(np.where(w4[x] > 0.002, w4[x], 0).round(4).tolist())
            out['idx'].append(int(seen[key]))
    count[name] = count.get(name, 0) + len(f)
json.dump(out, open(f"{W}/{KIND}{'.lo' if LO else ''}.json", 'w'))
print(KIND, 'triangles', len(out['idx']) // 3, 'vertices', len(out['pos']), count)
