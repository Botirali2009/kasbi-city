"""The cat of the school yard, sculpted as a distance field: a ginger tabby that sits, with a head that turns.
pip install numpy scipy scikit-image trimesh fast_simplification; python3 sculpt.py out.glb"""
import sys
import numpy as np
import trimesh
from skimage.measure import marching_cubes

V = lambda *a: np.array(a, float)


def ell(p, c, r, rx=0.0, ry=0.0, rz=0.0):
    q = p - V(*c)
    for ang, (i, j) in ((rx, (1, 2)), (ry, (2, 0)), (rz, (0, 1))):
        if ang:
            a, b = q[..., i].copy(), q[..., j].copy()
            q[..., i], q[..., j] = np.cos(ang) * a + np.sin(ang) * b, -np.sin(ang) * a + np.cos(ang) * b
    r = V(*r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def cap(p, a, b, ra, rb):
    a, b = V(*a), V(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[..., None] * ab), axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def curve(p, pts, r0, r1):
    d = None
    pts = np.array(pts, float)
    # Catmull-Rom through the points
    P = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(P) - 2):
        for t in np.linspace(0, 1, 6, endpoint=False):
            a, b, c, e = P[i - 1 : i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t**3))
    out.append(pts[-1])
    n = len(out) - 1
    for i in range(n):
        k = cap(p, out[i], out[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n)
        d = k if d is None else smin(d, k, 0.008)
    return d


def body(p):
    s = p.copy()
    s[..., 0] = np.abs(s[..., 0])
    d = ell(p, (0, 0.108, -0.065), (0.086, 0.104, 0.108), rx=0.25)
    d = smin(d, cap(p, (0, 0.14, -0.05), (0, 0.262, 0.028), 0.082, 0.056), 0.06)
    d = smin(d, ell(p, (0, 0.212, 0.048), (0.053, 0.085, 0.046), rx=-0.15), 0.05)
    d = smin(d, cap(p, (0, 0.262, 0.03), (0, 0.312, 0.052), 0.05, 0.04), 0.05)
    # shoulders and forelegs
    d = smin(d, ell(s, (0.04, 0.2, 0.048), (0.03, 0.062, 0.038)), 0.03)
    d = smin(d, cap(s, (0.036, 0.17, 0.062), (0.029, 0.04, 0.086), 0.0245, 0.0155), 0.022)
    paw = ell(s, (0.029, 0.0165, 0.103), (0.0205, 0.0165, 0.029))
    for tx in (-0.011, 0.0, 0.011):
        paw = smin(paw, ell(s, (0.029 + tx, 0.0125, 0.126 - abs(tx) * 0.35), (0.0068, 0.0105, 0.0095)), 0.005)
    d = smin(d, paw, 0.012)
    # thighs and hind paws
    d = smin(d, ell(s, (0.07, 0.078, -0.028), (0.036, 0.07, 0.082), rx=0.35, rz=0.12), 0.026)
    hind = cap(s, (0.076, 0.017, -0.01), (0.067, 0.015, 0.066), 0.018, 0.0165)
    for tx in (-0.01, 0.0, 0.01):
        hind = smin(hind, ell(s, (0.066 + tx, 0.0115, 0.083 - abs(tx) * 0.35), (0.0064, 0.0098, 0.009)), 0.005)
    d = smin(d, hind, 0.013)
    tail = curve(p, [(0.0, 0.05, -0.15), (0.06, 0.026, -0.178), (0.118, 0.02, -0.12), (0.132, 0.019, -0.03), (0.112, 0.019, 0.06), (0.066, 0.018, 0.118), (0.02, 0.018, 0.148)], 0.021, 0.0125)
    d = smin(d, tail, 0.012)
    return np.maximum(d, 0.001 - p[..., 1])


def head(p):
    """Origin at the nape."""
    s = p.copy()
    s[..., 0] = np.abs(s[..., 0])
    d = ell(p, (0, 0.046, 0.022), (0.0545, 0.0475, 0.056))
    d = smin(d, ell(s, (0.029, 0.026, 0.038), (0.029, 0.026, 0.03)), 0.022)
    d = smin(d, cap(p, (0, -0.012, -0.008), (0, 0.03, 0.01), 0.042, 0.042), 0.03)
    d = smin(d, cap(p, (0, 0.052, 0.062), (0, 0.034, 0.083), 0.014, 0.0082), 0.018)
    d = smin(d, ell(s, (0.0108, 0.0205, 0.0795), (0.0145, 0.0115, 0.0155)), 0.007)
    d = smin(d, ell(p, (0, 0.0075, 0.0715), (0.0125, 0.0085, 0.013)), 0.008)
    d = smin(d, ell(p, (0, 0.0315, 0.0925), (0.0062, 0.0042, 0.0042)), 0.003)
    # sockets
    d = smax(d, -ell(s, (0.0235, 0.0475, 0.0755), (0.0125, 0.0098, 0.0125)), 0.006)
    # mouth line
    d = smax(d, -cap(s, (0.0, 0.0165, 0.0965), (0.0125, 0.0105, 0.088), 0.0011, 0.0009), 0.002)
    # ears: a pointed shell, hollow in front
    q = s - V(0.0335, 0.078, 0.006)
    c, n = np.cos(-0.24), np.sin(-0.24)
    q = np.stack([c * q[..., 0] - n * q[..., 1] * -1, n * q[..., 0] * 1 + c * q[..., 1], q[..., 2]], -1)
    h = np.clip(q[..., 1] / 0.062, -0.3, 1)
    w = 0.0265 * (1 - np.clip(h, 0, 1) ** 1.35) + 0.001
    dep = 0.0135 * (1 - np.clip(h, 0, 1)) + 0.0022
    outer = (np.sqrt((q[..., 0] / w) ** 2 + ((q[..., 2]) / dep) ** 2) - 1) * np.minimum(w, dep) * 0.8
    outer = np.maximum(outer, np.abs(q[..., 1] - 0.022) - 0.04)
    wi, di = w * 0.78, dep * 1.1
    inner = (np.sqrt((q[..., 0] / wi) ** 2 + ((q[..., 2] - dep * 0.75) / di) ** 2) - 1) * np.minimum(wi, di) * 0.8
    inner = np.maximum(inner, 0.004 - q[..., 1])
    ear = smax(outer, -inner, 0.002)
    return smin(d, ear, 0.009)


def surface(f, lo, hi, step, faces):
    ax = [np.arange(a, b, step) for a, b in zip(lo, hi)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    v, t, _, _ = marching_cubes(f(g), 0, spacing=(step,) * 3)
    m = trimesh.Trimesh(v + V(*lo), t[:, ::-1], process=True)
    if m.volume < 0:
        m.invert()
    m = max(m.split(only_watertight=False), key=lambda k: len(k.faces))
    m = m.simplify_quadric_decimation(face_count=faces)
    # smooth normals straight from the field
    e = 6e-4
    n = np.stack([f(m.vertices + V(*d)) - f(m.vertices - V(*d)) for d in np.eye(3) * e], -1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return m, n


def srgb(*c):
    c = np.array(c, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


BASE, DARK, CREAM, PINK = srgb(206, 138, 74), srgb(138, 74, 30), srgb(240, 226, 204), srgb(206, 132, 122)
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[:, None]
step_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
wob = lambda v, k: np.sin(v[:, 0] * k + 1.3) * np.sin(v[:, 1] * k * 1.2 + 0.4) * np.sin(v[:, 2] * k * 0.9 + 2)


def paint_body(v, n):
    along = v[:, 1] * 0.75 - v[:, 2] * 0.62 + 0.012 * wob(v, 60)
    stripe = step_(0.25, 0.75, 0.5 + 0.5 * np.sin(along * 185)) * step_(0.0, 0.035, np.abs(v[:, 0]) + 0.014 - (v[:, 2] > 0.02) * 0.02)
    spine = step_(0.018, 0.006, np.abs(v[:, 0])) * step_(0.02, -0.02, v[:, 2])
    c = mix(np.tile(BASE, (len(v), 1)), DARK, np.maximum(stripe * 0.8, spine * 0.85))
    tail = (v[:, 1] < 0.045) & ((np.abs(v[:, 0]) > 0.094) | (v[:, 2] < -0.13) | ((v[:, 2] > 0.128) & (v[:, 0] > -0.005)))
    a = np.arctan2(v[:, 2] + 0.02, v[:, 0])
    c = np.where(tail[:, None], mix(np.tile(BASE, (len(v), 1)), DARK, step_(0.3, 0.7, 0.5 + 0.5 * np.sin(a * 11))), c)
    bib = step_(0.036, 0.02, np.abs(v[:, 0])) * step_(0.02, 0.05, v[:, 2]) * step_(0.13, 0.17, v[:, 1])
    socks = step_(0.055, 0.03, v[:, 1]) * step_(0.045, 0.06, v[:, 2]) * (~tail)
    return mix(c, CREAM, np.maximum(bib, socks))


def paint_head(v, n):
    ax = np.abs(v[:, 0])
    c = np.tile(BASE, (len(v), 1))
    # the M over the eyes and the bars behind them
    m = step_(0.35, 0.8, 0.5 + 0.5 * np.cos(ax * 420)) * step_(0.056, 0.066, v[:, 1]) * step_(0.034, 0.024, ax)
    bars = step_(0.3, 0.75, 0.5 + 0.5 * np.sin((v[:, 1] - v[:, 2] * 0.35) * 330)) * step_(0.036, 0.046, ax) * step_(0.075, 0.065, v[:, 1])
    c = mix(c, DARK, np.maximum(m, bars) * 0.85)
    muzzle = step_(0.036, 0.029, v[:, 1]) * step_(0.055, 0.068, v[:, 2])
    chin = step_(0.016, 0.006, v[:, 1]) * step_(0.01, 0.04, v[:, 2])
    lids = step_(0.0165, 0.0135, np.hypot((ax - 0.0235), (v[:, 1] - 0.0475) * 1.25)) * step_(0.05, 0.058, v[:, 2])
    c = mix(c, CREAM, np.maximum(np.maximum(muzzle, chin), lids * 0.75))
    rim = step_(0.0135, 0.0115, np.hypot((ax - 0.0235), (v[:, 1] - 0.0475) * 1.25)) * step_(0.05, 0.058, v[:, 2])
    c = mix(c, srgb(52, 28, 18), rim)
    inear = step_(0.082, 0.09, v[:, 1]) * step_(0.2, 0.55, n[:, 2]) * step_(0.02, 0.026, ax)
    c = mix(c, PINK, inear)
    nose = step_(0.0088, 0.0072, np.hypot(ax, (v[:, 1] - 0.032) * 1.3)) * step_(0.0865, 0.089, v[:, 2])
    return mix(c, srgb(196, 104, 96), nose)


def fur_head(v, n):
    """How long the hair is: short on the face, none on the nose and round the eyes."""
    ax = np.abs(v[:, 0])
    face = step_(0.03, 0.075, v[:, 2]) * 0.62
    eye = step_(0.0165, 0.0125, np.hypot(ax - 0.0235, (v[:, 1] - 0.0475) * 1.25)) * step_(0.05, 0.058, v[:, 2])
    nose = step_(0.011, 0.0085, np.hypot(ax, (v[:, 1] - 0.031) * 1.2)) * step_(0.084, 0.087, v[:, 2])
    ear = step_(0.085, 0.1, v[:, 1]) * 0.45
    return np.clip(1 - np.maximum(np.maximum(face, ear), np.maximum(eye, nose)), 0.02, 1)


def node(scene, name, m, n, col, fur):
    k = trimesh.Trimesh(m.vertices, m.faces, vertex_normals=n, process=False)
    k.visual = trimesh.visual.ColorVisuals(k, vertex_colors=(np.hstack([np.clip(col, 0, 1), fur[:, None]]) * 255).round().astype(np.uint8))
    scene.add_geometry(k, node_name=name, geom_name=name)


s = trimesh.Scene()
m, n = surface(body, (-0.13, -0.01, -0.22), (0.17, 0.37, 0.18), 0.0028, 9000)
node(s, 'body', m, n, paint_body(m.vertices, n), 1 - 0.5 * step_(0.05, 0.02, m.vertices[:, 1]))
m, n = surface(head, (-0.08, -0.07, -0.07), (0.08, 0.16, 0.115), 0.0013, 7000)
node(s, 'head', m, n, paint_head(m.vertices, n), fur_head(m.vertices, n))
s.export(sys.argv[1])
print({k: len(g.faces) for k, g in s.geometry.items()})
