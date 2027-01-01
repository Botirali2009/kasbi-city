"""Graduates' dress, step 2: python 2-girl.py <work dir> <plain|frill> [lo]

White airy blouse with full gathered sleeves (plain round neck, or a high neck and frilled shoulders), black knee-length
A-line skirt with soft folds, long loose hair in place of the pony-tail, burgundy graduate's sash with a gold epaulette and chains, a pin with a little bell,
Mary Jane shoes. Cut from the unfolded T-shirt of the Rocketbox pupil (its uv chart is a real sewing pattern), so the
weights come from the same cloth. Metres, y up, z forward, x+ her left.
"""
import json
import sys
import numpy as np
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.spatial import ConvexHull, cKDTree

W, KIND = sys.argv[1:3]
LO = 'lo' in sys.argv[3:]  # the far copy: fewer pleat steps, no chains
FRILL = KIND == 'frill'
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
SX, SF, SB = [0.194, 0.187, 0.178, 0.168, 0.157, 0.147, 0.137, 0.120, 0.113], [0.132, 0.129, 0.121, 0.107, 0.090, 0.086, 0.084, 0.081, 0.077], [0.160, 0.154, 0.147, 0.140, 0.132, 0.126, 0.119, 0.101, 0.094]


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
bv, bf, bs, bw, _ = torso(0.0045, ys=np.array([0.855, 0.885, 0.899, 0.909, 0.921, 0.940, 0.970, 1.0, 1.03, 1.06, 1.0868]))
bv = loosen(bv, 0.0, 0, 0.9)
if True:  # soft cloth pushed up over the waistband
    a, y = np.arctan2(bv[:, 0], bv[:, 2] + 0.02), bv[:, 1]
    puff = 0.010 * np.exp(-((y - 0.935) / 0.035) ** 2) * (1 + 0.35 * np.sin(a * 9 + 1) + 0.25 * np.sin(a * 5))
    target = oval(np.arctan2(bv[:, 0], bv[:, 2]), 0.895) + 0.002
    r = np.hypot(bv[:, 0], bv[:, 2])
    k = 1 - sm(y, 0.901, 0.916)
    bv[:, [0, 2]] *= ((r + puff) * (1 - k) + np.minimum(target, r + puff) * k)[:, None] / r[:, None]
blouse_all, bf0 = bv.copy(), bf.copy()
q_ = blouse_all[(blouse_all[:, 2] > -0.02) & (blouse_all[:, 1] < 1.15)]
fz_all = LinearNDInterpolator(q_[:, :2], q_[:, 2])
al = np.c_[bv, bs, bw]
al, bf = clip(al, bf, np.maximum(radial(bv, 0.064, 0.0605), 1.12 - bv[:, 1]))
al, bf = clip(al, bf, al[:, 1] - 0.872)
NL = max(loops(al[:, :3], bf), key=lambda l: al[l, 1].mean())  # neckline
neckline, neck_w = al[NL, :3].copy(), al[NL, 5:].copy()
halves(al[:, :3], bf, al[:, 3:5], al[:, 5:], ('blouse_f', 'blouse_b'))
ARM = {}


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
    ARM[sg] = (g, L, bw[grid_edge][np.argsort(bs[grid_edge, 1])])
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
    rad = lambda t: lerp(t, [0.2, 0.45, 0.8, 1.0, 1.3, 1.6, 1.77, 1.86], [0.0490, 0.0465, 0.0470, 0.051, 0.059, 0.064, 0.058, 0.0285])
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


if True:  # little pearl buttons
    front = blouse_all[(blouse_all[:, 2] > 0) & (abs(blouse_all[:, 0]) < 0.03)]
    fz = LinearNDInterpolator(front[:, :2], front[:, 2])
    wt = cKDTree(blouse_all)
    for y in (1.075, 1.03, 0.985, 0.94):
        z = float(fz(0.0, y))
        c = np.array([0.0, y, z])
        dy = float(fz(0.0, y + 0.01)) - float(fz(0.0, y - 0.01))
        stud(c + [0, 0, 0.0004], [0, -dy / 0.02, 1], 0.0052, 0.0022, bw[wt.query(c)[1]], 'pearl', 8)

# ---------------------------------------------------------------- neckline
near_t = nearest(tor, 10)
na = np.arctan2(neckline[:, 0], neckline[:, 2] - NECK[1])
o = np.argsort(na)
C = 28
g = []
for e, up, out_ in (((0.0, -0.004, 0.001), (0.05, 0.0, 0.0035), (0.35, 0.010, 0.0015), (0.70, 0.021, -0.002), (0.93, 0.030, 0.004), (1.0, 0.029, 0.001)) if FRILL else
                    ((0.0, -0.007, 0.0005), (0.15, -0.006, 0.0032), (0.75, 0.0045, 0.0022), (0.9, 0.0055, 0.0), (1.0, 0.002, -0.003))):
    for a in np.linspace(-np.pi, np.pi, C + 1):
        n0 = np.array([lerp(a, na[o], neckline[o, k], period=2 * np.pi) for k in range(3)])
        w_ = 0.0022 * np.sin(a * 14) * (e > 0.9) if FRILL else 0
        g.append(n0 + np.array([np.sin(a), 0, np.cos(a)]) * (out_ + w_) + [0, up, 0])
v = np.array(g)
f = quads(len(v) // (C + 1), C + 1)
add(v, outward(v, f, np.array([0, 1.0, NECK[1]]) * [1, 0, 1] + v[f][:, :, 1].mean(1)[:, None] * [0, 1, 0]),
    [[abs((i / C * 6 + 1) % 2 - 1), j / (len(v) // (C + 1) - 1)] for j in range(len(v) // (C + 1)) for i in range(C + 1)], near_t(v), 'neck', 80, 'neck')

# ---------------------------------------------------------------- frills standing over the shoulder seam
if FRILL:
    for sg in (1, -1):
        p, L, pw = ARM[sg]
        on = p[:, 1] > 1.045
        lo_, hi_ = L[on].min(), L[on].max()
        m = 29 if LO else 57
        t = np.linspace(lo_, hi_, m)
        c = np.stack([lerp(t, L, p[:, k]) for k in range(3)], 1)
        ww = np.stack([lerp(t, L, pw[:, k]) for k in range(NJ)], 1)
        u = (t - lo_) / (hi_ - lo_)
        full = np.sin(np.pi * u) ** 0.55
        rows = []
        for e in (0.0, 0.35, 0.7, 1.0):  # stands up out of the seam, then falls over the top of the sleeve
            wave = np.sin(np.arange(m) * np.pi / 2 + 0.6) * 0.0055 * e
            fan = np.c_[np.zeros(m), np.zeros(m), np.clip((c[:, 2] - c[:, 2].mean()) / 0.05, -1, 1)] * 0.010 * e
            rows.append(c + np.c_[np.full(m, sg * 0.046 * e), np.full(m, 0.017 * np.sin(np.pi * e * 0.8) - 0.012 * e * e + 0.003), np.zeros(m)] * full[:, None] + np.c_[wave * 0.35 * sg, wave, wave * 0] * full[:, None] + fan * full[:, None] - [sg * 0.004 * (e == 0), 0, 0])
        v = np.concatenate(rows)
        f = quads(4, m)
        add(v, outward(v, f, v[f].mean(1) - [0, 1.0, 0]), [[abs((q * 4 + 1) % 2 - 1), e] for e in (0.02, 0.35, 0.7, 0.99) for q in u], np.tile(ww, (4, 1)), 'lace', 80, 'frill')

# ---------------------------------------------------------------- pleated skirt
# smooth over the hips, soft folds that open towards the hem
M = 36 if LO else 72
ys = [0.893, 0.835, 0.74, 0.61, 0.51, 0.44, 0.380] if LO else [0.893, 0.870, 0.835, 0.78, 0.70, 0.61, 0.54, 0.48, 0.43, 0.380]


def skirt_w(v):
    y = v[:, 1]
    t = sm(-y, -0.80, -0.50) * 0.92
    rear = sm(-v[:, 2], -0.02, 0.09)  # behind, each half goes with its own calf, or the leg would come through
    side = 0.07 * rear + 0.05 * sm(v[:, 2], 0.03, 0.09)
    s = 0.5 + (sm(v[:, 0], -0.15 + side, 0.15 - side) - 0.5) * (1 - 0.3 * sm(-y, -0.62, -0.4) * (1 - rear))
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
uv = []
for y in ys:
    amp = lerp(y, [0.36, 0.55, 0.72, 0.84], [0.0105, 0.0060, 0.0018, 0.0])
    for i in range(M + 1):
        a = i / M * 2 * np.pi
        r = oval(a, y) + amp * (np.cos(a * 9 + 0.5 * np.sin(a * 2)) + 0.35 * np.sin(a * 4 + 1)) + 0.022 * max(0, -np.cos(a)) * sm(-y, -0.6, -0.36)
        sk_v.append([np.sin(a) * r, y, np.cos(a) * r])
        uv.append([0.05 + 0.9 * abs((i / M * 4 + 1) % 2 - 1), (top_y - y) / (top_y - hem_y)])
sk_f = quads(len(ys), M + 1)
sk_v = np.array(sk_v)
sk_f = outward(sk_v, np.array(sk_f), np.c_[np.zeros(len(sk_f)), sk_v[np.array(sk_f)][:, :, 1].mean(1), np.zeros(len(sk_f))])
add(sk_v, sk_f, uv, skirt_w(sk_v), 'plaid', 80)
# a dark lining across the inside, so that nobody looks up it when she sits
for ly_ in (0.455, 0.53):
    a_ = np.arange(24) / 24 * 2 * np.pi
    r_ = oval(a_, ly_) - 0.024
    v = np.vstack([np.c_[np.sin(a_) * r_, np.full(24, ly_), np.cos(a_) * r_], [[0, ly_, 0]]])
    f = np.array([[i, (i + 1) % 24, 24] for i in range(24)])
    add(v, outward(v, f, np.tile([0, 1.0, 0], (24, 1))), np.tile([0.5, 0.5], (25, 1)), skirt_w(v), 'plaid', 60, 'plaid')
if True:  # waistband
    M = 40
    rows = [(0.866, -0.004), (0.8665, 0.0045), (0.870, 0.0058), (0.901, 0.0050), (0.9045, 0.0040), (0.9045, -0.004)]
    g = np.array([[(np.sin(a) * (oval(a, max(y, 0.866)) + e), y, np.cos(a) * (oval(a, max(y, 0.866)) + e)) for a in np.linspace(0, 2 * np.pi, M + 1)] for y, e in rows])
    v = g.reshape(-1, 3)
    add(v, outward(v, quads(6, M + 1)), [[abs((i / M * 4 + 1) % 2 - 1), e] for e in (0, 0.03, 0.12, 0.88, 0.97, 1) for i in range(M + 1)], near_t(v), 'band', 50)

# ---------------------------------------------------------------- legs (dark shorts above the knee) and shoes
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
    add(v, outward(v, f, np.repeat(np.c_[sg * cx, ly, cz], M + 1, 0)[f[:, 0]]), [[0.05 + 0.9 * i / M, j / (len(ly) - 1)] for j in range(len(ly)) for i in range(M + 1)], w, 'leg')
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
    # foot: only the part the shoe leaves open
    v, n = foot(0.0)
    v[:, 1] = np.minimum(v[:, 1], 0.082)
    f = quads(len(v) // n, n)
    q = along(v)[f].mean(1)
    f = f[(q < 0.098) & (v[f][:, :, 1].mean(1) > 0.028)]
    add(v, outward(v, f, axis(v)[f[:, 0]]), np.c_[(v[:, 0] * sg - 0.05) / 0.12, 0.85 + 0.1 * (v[:, 1] / 0.09)].clip(0, 1), foot_w(v), 'leg', 70)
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

# ---------------------------------------------------------------- the sash: right shoulder to left hip and round the back
body_v, body_f = np.vstack([blouse_all, sk_v]), np.vstack([bf0, sk_f + len(blouse_all)])
SH, HP = np.array([-0.094, 1.165, 0]), np.array([0.118, 0.875, 0])
D = (HP - SH) / np.linalg.norm(HP - SH)
UPW = np.array([-D[1], D[0], 0])  # across the ribbon, towards the neck
MID = (SH + HP) / 2


def section(off):
    """Where a taut string would lie round the body in this slanting plane: distance from the middle for every angle."""
    h = (body_v - MID) @ UPW - off
    t = body_f[(h[body_f].min(1) < 0) & (h[body_f].max(1) > 0)]
    q = []
    for i in range(3):
        a, c = t[:, i], t[:, (i + 1) % 3]
        x = h[a] * h[c] < 0
        a, c = a[x], c[x]
        k = (h[a] / (h[a] - h[c]))[:, None]
        q.append(body_v[a] + (body_v[c] - body_v[a]) * k)
    q = np.vstack(q) - MID
    xy = np.c_[-(q @ D), q[:, 2] + 0.02]
    hull = xy[ConvexHull(xy).vertices]
    k = np.linspace(0, 1, 40, endpoint=False)[:, None]
    dense = np.vstack([a + (c - a) * k for a, c in zip(hull, np.roll(hull, -1, 0))])
    an = np.arctan2(dense[:, 1], dense[:, 0])
    o = np.argsort(an)
    return lambda a: lerp(a, an[o], np.hypot(*dense[o].T), period=2 * np.pi)


OFF = np.linspace(-0.04, 0.04, 9)
SEC = [section(q) for q in OFF]
MS = 40 if LO else 52


def on_body(a, off, lift):
    """a: 0 on the shoulder, pi/2 in front, pi at the hip."""
    r = np.array([lerp(o_, OFF, [q(a_) for q in SEC]) for a_, o_ in zip(a, off)]) + lift
    return MID + UPW * off[:, None] - D * (np.cos(a) * r)[:, None] + np.array([0, 0, 1.0]) * (np.sin(a) * r - 0.02)[:, None]


for side in (1, -1):  # front with the words, then the back
    a = np.linspace(0, np.pi, MS // 2 + 1) * side
    half = 0.0335 - 0.0075 * np.exp(-(a / 0.55) ** 2)  # gathered on the shoulder
    puffed = 0.0095 * sm(abs(a), 1.7, 2.5) + 0.004 * LO * np.exp(-(a / 0.6) ** 2)  # clear of the blouse where it is pushed up over the waistband
    rows = [on_body(a, half * q, l + puffed) for q, l in ((-1, 0.0022), (-0.94, 0.0048), (0, 0.0056), (0.94, 0.0048), (1, 0.0022))]
    c = rows[2]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    if side > 0:
        SASH_L = L[-1]
    v = np.concatenate(rows)
    f = quads(5, len(a))
    uv = [[q, x] for q in (0.0, 0.03, 0.5, 0.97, 1.0) for x in L / L[-1]]
    add(v, outward(v, f, np.tile(MID - [0, 0, 0.02], (len(f), 1))), uv, bw[cKDTree(blouse_all).query(v)[1]], 'sash' if side > 0 else 'sash_b', 80, 'sash')
# two loose ends from the hip, one over the other
for q, (a0, ln, lift, tilt) in enumerate(((0.86, 0.135, 0.0170, 0.06), (1.04, 0.105, 0.0140, -0.04))):
    g = []
    for e in np.linspace(0, 1, 8):
        for t in (-1, -0.35, 0.35, 1):
            y = 0.887 - e * (ln + 0.020 * t * (1 if q == 0 else -1))
            aa = a0 + tilt * e + t * 0.030 / 0.16 * (0.75 + 0.25 * min(e * 4, 1))
            r = oval(aa, y) + lift + 0.012 * sm(-y, -0.86, -0.70) + 0.0025 * np.cos(t * 4 + e * 5 + q)
            g.append([np.sin(aa) * r, y, np.cos(aa) * r])
    v = np.array(g)
    f = quads(8, 4)
    add(v, outward(v, f, v[f].mean(1) * [0, 1, 0]), [[(t + 1) / 2, 0.02 + 0.5 * e] for e in np.linspace(0, 1, 8) for t in (-1, -0.35, 0.35, 1)], skirt_w(v), 'sash_b', 80, 'sash')
# ---------------------------------------------------------------- gold epaulette on the shoulder, chains over the sleeve


def box(c, ex, ey, ez, reg, w, name, bev=0.8):
    """A small plate with a sloping rim, picture on its face (+ez)."""
    p = [c + ex * x * k + ey * y * k + ez * z for z, k in ((-1, 1), (0.4, 1), (1, bev)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    uv = [[0.5 + x * k * 0.5, 0.5 - y * k * 0.5] for k in (1, 1, bev) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = quads(3, 4, True).tolist() + [[8, 9, 10], [8, 10, 11]]
    p = np.array(p)
    add(p, outward(p, np.array(f), np.tile(c, (len(f), 1))), uv, np.tile(w, (len(p), 1)), reg, 30, name)


a = np.array([-0.30, 0.0, 0.30])
q = on_body(a, np.zeros(3), 0.009)
top_ = q[1]
ex = np.array([0, 0, 1.0])
ey = np.array([-0.93, -0.36, 0])  # out along the shoulder
ez = np.cross(ey, ex); ez *= np.sign(ez[1])
ew = near_t((top_ + ey * 0.006)[None])[0]
ec = top_ + ey * 0.004 + ez * 0.001
box(ec, ex * 0.019, ey * 0.040, ez * 0.0022, 'gold2', ew, 'pin')
if not LO:
    for k, (sag, out_) in enumerate(((0.030, 0.020), (0.046, 0.028), (0.062, 0.034))):
        t = np.linspace(-1, 1, 15)
        c = ec + ey * 0.036 + np.outer(t, ex) * (0.030 + 0.006 * k) + ex * 0.010
        c = c + np.outer(1 - t ** 2, ey * out_ + [0, -sag, 0]) + np.outer(1 - t ** 2, [-0.006, 0, 0])
        tg = np.gradient(c, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True)
        n1 = np.cross(tg, ey); n1 /= np.linalg.norm(n1, axis=1, keepdims=True)
        n2 = np.cross(tg, n1)
        v = np.concatenate([c + (n1 * np.cos(x) + n2 * np.sin(x)) * 0.0017 for x in np.arange(4) / 3 * 2 * np.pi])
        f = quads(4, 15)
        arm_ = arm_w(c); kk = (0.55 * (1 - t ** 2))[:, None]
        add(v, outward(v, f, np.tile(c, (4, 1))[f[:, 0]]), [[0.1 + 0.8 * j / 14, 0.05 + 0.1 * r] for r in range(4) for j in range(15)], np.tile(ew * (1 - kk) + arm_ * kk, (4, 1)), 'gold2', 80, 'chain')
# ---------------------------------------------------------------- pin where a pocket badge goes: year, bow and a little bell
z_ = lambda x, y: float(fz_all(x, y))
pc = np.array([0.070, 1.075, 0]); pc[2] = z_(pc[0], pc[1])
nz = np.cross([0.01, 0, z_(0.075, 1.075) - z_(0.065, 1.075)], [0, 0.01, z_(0.07, 1.08) - z_(0.07, 1.07)]); nz /= np.linalg.norm(nz)
ux = np.cross([0, 1.0, 0], nz); ux /= np.linalg.norm(ux)
uy = np.cross(nz, ux)
pw_ = near_t(pc[None])[0]
box(pc + nz * 0.0035, ux * 0.0205, uy * 0.0125, nz * 0.0020, 'pin', pw_, 'pin', 0.93)
for sg in (-1, 1):  # bow under it
    c = pc - uy * 0.0155 + nz * 0.004
    v = np.array([c + ux * sg * x + uy * y + nz * z for x, y, z in ((0, 0.002, 0.002), (0, -0.002, 0.002), (0.017, 0.0075, 0.0035), (0.017, -0.0065, 0.0035), (0.009, 0, 0.0065), (0.002, -0.002, 0.001), (0.009, -0.026, 0.002), (0.016, -0.022, 0.002), (0.005, 0.001, 0.001))])
    f = np.array([[0, 4, 2], [0, 1, 4], [1, 3, 4], [2, 4, 3], [5, 6, 7], [5, 7, 8]])
    add(v, outward(v, f, np.tile(c - nz, (len(f), 1))), [[0.5 + 0.2 * (q % 2), 0.3 + 0.04 * q] for q in range(9)], np.tile(pw_, (9, 1)), 'sash_b', 40, 'pin')
bc = pc - uy * 0.023 + nz * 0.0095
pr = [(0.0008, 0.004), (0.0032, 0.0025), (0.0042, -0.001), (0.0052, -0.0055), (0.0075, -0.0085), (0.0070, -0.0092), (0.0005, -0.0070)]
v = np.array([bc + (ux * np.cos(x) + nz * np.sin(x)) * r_ + uy * y for r_, y in pr for x in np.arange(9) / 8 * 2 * np.pi])
f = quads(len(pr), 9)
add(v, outward(v, f, np.tile(bc - uy * 0.003, (len(f), 1))), [[0.3 + 0.3 * j / 8, 0.62 + 0.3 * i / 6] for i in range(len(pr)) for j in range(9)], np.tile(pw_, (len(v), 1)), 'gold2', 50, 'pin')

# ---------------------------------------------------------------- long hair, parted in the middle, falling behind the shoulders
h = d['prims']['cf001_head']
hp, hu = np.array(h['pos']), np.array(h['uv'])
tail = (hu[:, 0] > 0.52) & (hu[:, 1] > 0.6) & (hp[:, 2] < -0.10)
ear = (abs(hp[:, 0]) > 0.068) & (hp[:, 1] < 1.35) & (hp[:, 2] < 0)
HC = np.array([0, 1.335, -0.045])
sc = hp[~tail & ~ear & (hp[:, 1] > 1.27)] - HC
sr = np.linalg.norm(sc, axis=1)
st = cKDTree(sc / sr[:, None])


def scalp(q):
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    dd, i = st.query(q, 8)
    w_ = 1 / (dd + 0.05) ** 2
    return q, (sr[i] * w_).sum(-1) / w_.sum(-1)


bk = bs[:, 1] < VB
back_z = NearestNDInterpolator(blouse_all[bk][:, :2], blouse_all[bk][:, 2])
C_ = 13 if LO else 25
TOP = np.linspace(0, 1, 8)
#        height, x and z of the front edge, z at the middle of the back
LEV = [(1.325, 0.0860, -0.012, -0.140), (1.29, 0.0890, -0.020, -0.141), (1.25, 0.0870, -0.034, -0.137), (1.21, 0.0850, -0.056, -0.134), (1.175, 0.0880, -0.088, -0.136),
       (1.145, 0.0930, -0.108, -0.142), (1.10, 0.0950, -0.118, -0.146), (1.06, 0.0920, -0.12, -0.146), (1.02, 0.0850, -0.12, -0.144), (0.985, 0.0760, -0.12, -0.140)]
for sg in (1, -1):
    u = np.linspace(0, 1, C_)
    ph = u * np.pi / 2
    al_ = sg * (1 - u)  # runs on from one half to the other at the back
    lock = np.sin(al_ * 31 + 1) * 0.6 + np.sin(al_ * 17 + 2) * 0.4
    e = np.radians(37 + 85 * u)
    p0 = np.c_[np.full(C_, sg * 0.004), np.sin(e), np.cos(e)]
    lev = lambda y, xf, zf, zb: np.c_[sg * xf * np.cos(ph) ** 0.75, np.full(C_, y), zf + (zb - zf) * np.sin(ph) ** 0.85]
    p1 = lev(*LEV[0]) - HC
    rows = []
    for t in TOP[:-1]:
        q, r = scalp(p0 / np.linalg.norm(p0, axis=1, keepdims=True) * (1 - t) + p1 / np.linalg.norm(p1, axis=1, keepdims=True) * t)
        want = np.maximum(r + 0.0045 + 0.0095 * sm(t, 0, 0.22), np.linalg.norm(p1, axis=1) * sm(t, 0.55, 1.0))
        rows.append(HC + q * (want + 0.0016 * lock * sm(t, 0.1, 0.6))[:, None])
    for n_, l in enumerate(LEV):
        q = lev(*l)
        y = l[0]
        out_ = np.c_[sg * np.cos(ph), np.zeros(C_), -np.sin(ph)]
        q = q + out_ * ((0.0016 + 0.0030 * sm(-y, -1.3, -1.05)) * lock)[:, None]
        q[:, 0] += 0.0055 * np.sin(y * 42 + al_ * 5) * sm(-y, -1.24, -1.08)
        if n_ == len(LEV) - 1:  # the locks end in points of different length
            q[:, 1] += 0.016 * np.sin(al_ * 23) + 0.020 * (np.arange(C_) % 2) + 0.045 * (1 - u) ** 2
        lim = back_z(np.c_[q[:, 0] * 0.96, q[:, 1]]) - 0.0125
        k_ = 1 - sm(y, 1.15, 1.18)
        q[:, 2] = np.where(q[:, 2] > lim, q[:, 2] * (1 - k_) + lim * k_, q[:, 2])
        rows.append(q)
    g = np.array(rows)
    a_, b_ = len(TOP) - 4, len(TOP) + 3
    for it in range(5):  # no kink where the scalp ends
        g[a_:b_] = g[a_:b_] * 0.5 + (g[a_ - 1:b_ - 1] + g[a_ + 1:b_ + 1]) * 0.25
    turn_ = g[:, :1] * [0.88, 1, 1] + [0, 0, -0.010]  # the front edge is turned under
    turn_[:2] = g[:2, :1] + [0, -0.002, -0.003]
    g = np.concatenate([turn_, g], 1)
    v = g.reshape(-1, 3)
    LL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
    f = quads(len(rows), C_ + 1)
    f = outward(v, f, np.c_[np.zeros(len(f)), v[f][:, :, 1].mean(1), np.full(len(f), -0.06)])
    w = np.zeros((len(v), NJ))
    k_, m_ = sm(v[:, 1], 1.13, 1.28), sm(v[:, 1], 1.06, 1.17)
    w[:, NI['Bip01_Head']], w[:, NI['Bip01_Neck']], w[:, NI['Bip01_Spine2']] = k_, (1 - k_) * m_, (1 - k_) * (1 - m_)
    add(v, f, [[(q_ if sg > 0 else 1 - q_) * 0.5 + (0 if sg > 0 else 0), l / LL[-1]] for l in LL for q_ in np.r_[0, 0.02 + 0.98 * u]], w, 'hair', 80, 'hair')

if not FRILL:  # one lock over her left shoulder, ending above the pin
    fr = bs[:, 1] > VF
    front_z = NearestNDInterpolator(blouse_all[fr][:, :2], blouse_all[fr][:, 2])
    ky = np.array([1.34, 1.30, 1.26, 1.22, 1.19, 1.17, 1.155, 1.14, 1.125, 1.11, 1.097])
    kx = np.array([0.074, 0.0840, 0.083, 0.078, 0.076, 0.079, 0.084, 0.087, 0.086, 0.084, 0.084])
    kz = np.array([-0.020, -0.022, -0.026, -0.022, -0.008, 0.012, 0, 0, 0, 0, 0])
    for i in range(6, len(ky)):
        kz[i] = max(front_z(kx[i], ky[i]) + 0.012, -0.01)
    kz[5] = max(kz[5], kz[6] - 0.006)
    kw = np.array([0.004, 0.018, 0.021, 0.022, 0.022, 0.022, 0.021, 0.019, 0.016, 0.010, 0.001])
    t = np.linspace(0, len(ky) - 1, 12 if LO else 25)
    q = np.stack([lerp(t, np.arange(len(ky)), z_) for z_ in (kx, ky, kz, kw)], 1)
    for it in range(4):
        q[1:-1] = q[1:-1] * 0.5 + (q[:-2] + q[2:]) * 0.25
    q[:, 0] += 0.004 * np.sin(q[:, 1] * 60) * sm(-q[:, 1], -1.2, -1.1)
    A_ = np.linspace(-1, 1, 5 if LO else 9)
    g = np.array([[[x + z_ * k_ * 0.75, y, z + z_ * (-0.55 * k_) * sm(y, 1.10, 1.2) + 0.007 * (1 - k_ * k_) * min(1, z_ / 0.012) + 0.0012 * np.sin(k_ * 9)] for k_ in A_] for x, y, z, z_ in q])
    v = g.reshape(-1, 3)
    f = quads(len(q), len(A_))
    f = outward(v, f, v[f].mean(1) - [0.3, 0, 1.0])
    w = np.zeros((len(v), NJ))
    k_, m_ = sm(v[:, 1], 1.16, 1.29), sm(v[:, 1], 1.09, 1.19)
    w[:, NI['Bip01_Head']], w[:, NI['Bip01_Neck']], w[:, NI['Bip01_Spine2']] = k_, (1 - k_) * m_, (1 - k_) * (1 - m_)
    add(v, f, [[0.55 + 0.17 * (k_ + 1) / 2, 0.25 + 0.7 * i / (len(q) - 1)] for i in range(len(q)) for k_ in A_], w, 'hair', 80, 'hair')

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
    if name in ('plaid', 'hair', 'sash', 'pin', 'chain') or LO and name in ('torso', 'band'):  # not to be simplified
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
