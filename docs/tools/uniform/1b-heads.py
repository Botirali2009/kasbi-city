"""Graduates' dress, step 1b: python 1b-heads.py <dir with Rocketbox Female_Adult_08/05 .fbx and their head/opacity .tga> <work dir>

Heads of two young women (Microsoft Rocketbox, MIT) for the pupils' skeleton, which is the grown-up one at 0.8205.
Made younger and given long wavy locks, hair and eyes darkened; writes head_<n>.json and head_<n>_{map,nor,hair}.png.
"""
import json
import sys
import bpy
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
from scipy.spatial import cKDTree

SRC, W = sys.argv[1:3]
K = 0.8205
names = json.load(open(f'{W}/geo.json'))['names']
NI = {n: i for i, n in enumerate(names)}
EYE = {'08': (0.2622, 0.9320), '05': (0.2622, 0.9320)}
sm = lambda x, a, c: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))
G = json.load(open(f'{W}/plain.json'))  # the blouse, for the locks to lie on
BODY = np.array([p for p, w, j in zip(G['pos'], G['weights'], G['joints']) if p[1] > 0.93 and not any(x > 0.3 and ('Forearm' in names[q] or 'Hand' in names[q]) for x, q in zip(w, j))])
# strands on the card pictures: u0, u1, v0, v1 from root to tip
STRANDS = {'08': [(0.034, 0.108, 0.03, 0.50), (0.136, 0.205, 0.19, 0.66), (0.246, 0.306, 0.40, 0.84)],
           '05': [(0.07, 0.23, 0.25, 0.49), (0.24, 0.40, 0.235, 0.50), (0.41, 0.56, 0.235, 0.50), (0.55, 0.70, 0.25, 0.50), (0.07, 0.29, 0.54, 0.76)]}


def tint(L, n):
    """Natural dark brown hair."""
    return np.stack([L * (0.95 if n == '08' else 1.15) * c for c in (1.12, 0.94, 0.82)], -1)


def young(p):
    """A girl of seventeen: softer narrower jaw, larger eyes, smaller nose, fuller mouth with a hint of a smile."""
    p = p.copy()
    x, y, z = p.T
    front = sm(z, -0.045, 0.02)
    jaw = np.exp(-((y - 1.235) / 0.030) ** 2)
    x *= 1 - 0.045 * jaw * sm(z, -0.06, -0.01) * (y > 1.19)
    y += 0.075 * (1.302 - np.clip(y, 1.216, 1.302)) * sm(y, 1.180, 1.216) * front  # shorter lower face
    for sg in (-1, 1):  # round cheeks in place of hollow ones
        c = np.exp(-(((x - sg * 0.043) / 0.018) ** 2 + ((y - 1.268) / 0.022) ** 2)) * sm(z, -0.02, 0.02)
        x += sg * 0.0022 * c
        z += 0.0022 * c
    for sg in (-1, 1):
        c = np.array([sg * 0.0253, 1.3235, 0.036])
        d = np.sqrt((((p - c) / [0.021, 0.0135, 0.030]) ** 2).sum(1))
        k = (0.085 * (1 - sm(d, 0.75, 1.5)))[:, None]
        p += (p - c) * k * [0.75, 1.0, 0.35]
    nose = np.exp(-((x / 0.017) ** 2 + ((y - 1.293) / 0.016) ** 2)) * sm(z, 0.03, 0.06)
    x *= 1 - 0.17 * nose
    z -= 0.0032 * nose
    y += 0.0014 * nose
    lips = np.exp(-((x / 0.030) ** 4 + ((y - 1.2655) / 0.011) ** 2)) * sm(z, 0.02, 0.045)
    z += 0.0012 * lips
    x *= 1 - 0.07 * lips
    y += 0.0058 * lips * (np.clip(abs(x) / 0.021, 0, 1.3) ** 2) - 0.0004 * lips
    y += 0.0018 * np.exp(-(((abs(x) - 0.013) / 0.012) ** 2 + ((y - 1.3385) / 0.008) ** 2)) * sm(z, 0.02, 0.045)  # no frown
    cheek = np.exp(-(((abs(x) - 0.036) / 0.016) ** 2 + ((y - 1.287) / 0.018) ** 2)) * sm(z, 0.0, 0.03)
    z += 0.0016 * cheek
    return p


def locks(n, head, lo):
    """Long wavy locks from under the hair at the temples and the nape, over the left shoulder and down the back."""
    rng = np.random.default_rng(5)
    q = dict(pos=[], nor=[], uv=[], joints=[], weights=[], idx=[])
    near = cKDTree(BODY[:, :2])

    def skin(x, y, side):
        b = BODY[(BODY[:, 2] + 0.03) * side > 0]
        d = np.hypot(b[:, 0] - x, (b[:, 1] - y) * 0.8)
        k = d < 0.022
        return (b[k, 2] * side).max() * side if k.any() else side * 0.03 - 0.03
    hs = head[(head[:, 1] > 1.20)]

    def hair_r(a, y):
        d = abs((np.arctan2(hs[:, 0], hs[:, 2] + 0.045) - a + np.pi) % (2 * np.pi) - np.pi)
        k = (d < 0.16) & (abs(hs[:, 1] - y) < 0.014)
        return np.hypot(hs[k, 0], hs[k, 2] + 0.045).max() if k.any() else 0.075
    plan = []  # root angle, root height, end x, end y, front or back
    for i in range(10):
        plan.append((1.40 + 0.065 * i, 1.345 - 0.012 * (i % 3), 0.052 + 0.0062 * i, 1.118 + 0.008 * (i * 7 % 4) + 0.0015 * i, 1))
    for i in range(6):
        plan.append((-1.48 - 0.075 * i, 1.340 - 0.012 * (i % 3), -0.056 - 0.0062 * i, 1.135 + 0.008 * (i * 7 % 4), 1))
    for i in range(18):
        t = i / 17 * 2 - 1
        plan.append((np.pi - t * 1.15, 1.315 + 0.018 * (i % 2), t * 0.095, 1.035 + 0.022 * abs(t) + 0.012 * (i % 3), -1))
    m = 8 if lo else 15
    for i, (a, y0, x1, y1, side) in enumerate(plan):
        t = np.linspace(0, 1, m)
        y = y0 + (y1 - y0) * t
        ph, amp = rng.uniform(0, 6.28), rng.uniform(0.0035, 0.0065)
        turn = sm(y, 1.245, 1.185)  # from hanging off the head to lying on the body
        r0 = np.array([hair_r(a, max(yy, 1.235)) for yy in y]) + 0.0015 + 0.0015 * (i % 3)
        r0 = np.convolve(np.pad(r0, 2, 'edge'), np.ones(5) / 5, 'valid') - 0.014 * (1 - sm(t, 0, 0.22))  # grows from under the hair above
        xh, zh = np.sin(a) * r0, np.cos(a) * r0 - 0.045
        xb = np.linspace(np.sin(a) * r0[0], x1, m)
        x = xh * (1 - turn) + (x1 + (xh[-1] - x1) * 0.15 * (1 - t)) * turn
        zb = np.array([skin(xx, yy, side) for xx, yy in zip(x, y)]) + side * (0.007 + 0.0025 * (i % 3))
        zb = np.convolve(np.pad(zb, 2, 'edge'), np.ones(5) / 5, 'valid')
        zb = np.convolve(np.pad(zb, 2, 'edge'), np.ones(5) / 5, 'valid') + side * 0.002
        if side < 0:
            zb = np.minimum(zb, zh + 0.25 * (zb - zh))
        z = zh * (1 - turn) + zb * turn
        grow = sm(t, 0.15, 0.6)
        x = x + amp * grow * np.sin(y * 2 * np.pi / 0.115 + ph)
        z = z + side * 0.0022 * grow * (1 + np.cos(y * 2 * np.pi / 0.115 + ph))
        c = np.c_[x, y, z]
        tan = np.gradient(c, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        out = np.c_[np.sin(a) * (1 - turn), 0 * t, np.cos(a) * (1 - turn) + side * turn]
        wid = np.cross(out, tan)
        wid /= np.linalg.norm(wid, axis=1)[:, None]
        out = np.cross(tan, wid)
        out *= np.sign((out[:, 2] * side + 0.2 * out[:, 0] * np.sin(a)).sum())
        hw = (0.0165 if side > 0 else 0.0190) * np.interp(t, [0, 0.12, 0.6, 1], [0.45, 1, 1.0, 0.55]) * rng.uniform(0.9, 1.1)
        u0, u1, v0, v1 = STRANDS[n][i % len(STRANDS[n])]
        base = len(q['pos'])
        for k in range(m):
            h = sm(y[k], 1.17, 1.255)
            g = [(h, 'Bip01_Head'), ((1 - h) * 0.45 * sm(y[k], 1.08, 1.2), 'Bip01_Neck')]
            g.append((1 - g[0][0] - g[1][0], 'Bip01_Spine2'))
            for e in (-1, 0, 1):
                p = c[k] + wid[k] * hw[k] * e + out[k] * (0.0020 * (1 - e * e) - 0.0008)
                nn = out[k] + wid[k] * e * 0.18
                q['pos'].append([round(float(f), 5) for f in p])
                q['nor'].append([round(float(f), 4) for f in nn / np.linalg.norm(nn)])
                q['uv'].append([round((u0 + u1) / 2 + (u1 - u0) / 2 * e, 5), round(v0 + (v1 - v0) * t[k], 5)])
                q['joints'].append([NI[f] for _, f in g] + [0])
                q['weights'].append([round(float(f), 4) for f, _ in g] + [0])
        for k in range(m - 1):
            for e in range(2):
                o = base + k * 3 + e
                q['idx'] += [o, o + 1, o + 4, o, o + 4, o + 3]
    return q


def face_out(q):
    """Wind every triangle to agree with its normals: a hair card seen from the wrong side shines grey."""
    p, nn, i = np.array(q['pos']), np.array(q['nor']), np.array(q['idx']).reshape(-1, 3)
    back = (np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]) * nn[i].sum(1)).sum(1) < 0
    i[back] = i[back][:, ::-1]
    q['idx'] = i.ravel().tolist()


for n in ('08', '05'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{SRC}/Female_Adult_{n}.fbx')
    o = next(q for q in bpy.data.objects if q.type == 'MESH')
    me = o.data
    me.calc_loop_triangles()
    uv, vg = me.uv_layers[0].data, [g.name.replace(' ', '_') for g in o.vertex_groups]
    M, R3 = np.array(o.matrix_world), np.array(o.matrix_world.to_3x3().normalized())
    out = {}
    for t in me.loop_triangles:
        kind = me.materials[t.material_index].name.split('_')[-1]
        if kind == 'body':
            continue
        q = out.setdefault(kind, dict(pos=[], nor=[], uv=[], joints=[], weights=[], idx=[], seen={}))
        for l in t.loops:
            vi = me.loops[l].vertex_index
            v = me.vertices[vi]
            p = M[:3, :3] @ np.array(v.co) + M[:3, 3]
            nn = R3 @ np.array(me.corner_normals[l].vector)
            u = uv[l].uv
            key = (vi, round(u.x, 4), round(u.y, 4), *np.round(nn * 20).astype(int))
            if key not in q['seen']:
                q['seen'][key] = len(q['seen'])
                g = sorted(((g.weight, NI[vg[g.group]]) for g in v.groups if g.weight > 0.002), reverse=True)[:4]
                s = sum(x for x, _ in g)
                g = [(x / s, j) for x, j in g] + [(0, 0)] * (4 - len(g))
                q['pos'].append([round(float(x) * K, 5) for x in (p[0], p[2], -p[1])])
                q['nor'].append([round(float(x), 4) for x in (nn[0], nn[2], -nn[1])])
                q['uv'].append([round(u.x, 5), round(1 - u.y, 5)])
                q['weights'].append([round(x, 4) for x, _ in g])
                q['joints'].append([j for _, j in g])
            q['idx'].append(q['seen'][key])
    hp, cards = out['head'], out['opacity']
    pos = np.array(hp['pos'])
    uvh = np.array(hp['uv'])
    # what the blouse covers goes, or it would show through the thin cloth
    idx = np.array(hp['idx']).reshape(-1, 3)
    c = pos[idx].mean(1)
    under = (c[:, 1] < 1.205) & (np.hypot(c[:, 0], c[:, 2] + 0.045) > 0.058) | (c[:, 1] < 1.165) | (pos[idx][:, :, 1].min(1) < 1.192) & (np.hypot(pos[idx][:, :, 0], pos[idx][:, :, 2] + 0.045).max(1) > (0.046 if n == '05' else 0.0585))
    hp['idx'] = idx[~under].ravel().tolist()
    hp['pos'] = np.round(young(pos), 5).tolist()
    cp = np.array(cards['pos'])
    top = np.array(hp['nor'])
    d, near = cKDTree(pos).query(cp, k=4)
    nn = (top[near] / (d[..., None] + 0.004)).sum(1)
    lash = d[:, 0] * 0 + ((abs(cp[:, 1] - 1.3235) < 0.016) & (cp[:, 2] > 0.02) & (abs(cp[:, 0]) < 0.05) & (np.array(cards['uv'])[:, 0] > 0.3))
    cards['pos'] = np.round(np.where(lash[:, None] > 0, young(cp), cp + 0.35 * (young(cp) - cp)), 5).tolist()
    cards['nor'] = np.round(nn / np.linalg.norm(nn, axis=1)[:, None], 4).tolist()
    out['locks'], out['locks_lo'] = locks(n, np.r_[pos, cp], False), locks(n, np.r_[pos, cp], True)
    for k, q in out.items():
        q.pop('seen', None)
        k != 'head' and face_out(q)
        print(n, k, len(q['idx']) // 3, 'triangles', len(q['pos']), 'vertices')
    json.dump(out, open(f'{W}/head_{n}.json', 'w'))
    f = f'{SRC}/f0{n}_'
    a = np.asarray(Image.open(f + 'head_color.tga').convert('RGB'), float) / 255
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w] / h
    L = a.mean(2)
    eye = np.hypot(xx - EYE[n][0], yy - EYE[n][1])
    mouth = blur(((xx < 0.33) & (yy > 0.58) & (a[..., 0] > 1.75 * a[..., 1])).astype(float), 4) > 0.3
    # the face itself: brows, lids and nostrils keep their own soft colours
    face = np.exp(-(((xx - 0.5) / 0.130) ** 2 + ((yy - 0.325) / 0.105) ** 2) ** 4)
    dark = (1 - sm(blur(L, 3), 0.26, 0.44)) * ~mouth * (1 - face)
    a = a * (1 - dark[..., None]) + tint(L, n) * dark[..., None]
    # clear young skin: small blotches evened out, shadows lifted, a little rose
    skin = sm(L, 0.36, 0.50) * ~mouth * (1 - dark) * (yy < 0.83)
    sk = blur(skin, 14) + 1e-3
    soft = np.stack([blur(a[..., c] * skin, 14) / sk for c in range(3)], -1)
    wide = np.stack([blur(a[..., c] * skin, 90) / (blur(skin, 90) + 1e-3) for c in range(3)], -1)
    lip = sm(a[..., 0] - a[..., 1], 0.20, 0.30) * np.exp(-(((xx - 0.5) / 0.065) ** 2 + ((yy - 0.405) / 0.030) ** 2) ** 2)
    k = (skin * (1 - lip))[..., None]
    a = a + k * 0.50 * (soft - a) + k * 0.40 * (wide - soft)
    for sg in (-1, 1):  # no tired shadows round the eyes, softly fuller brows
        sh = np.exp(-(((xx - 0.5 - sg * 0.067) / 0.050) ** 2 + ((yy - 0.283) / 0.036) ** 2) ** 2) * sm(L, 0.20, 0.34) * (a[..., 0] < 2.1 * a[..., 1])
        a = a + (sh * 0.50)[..., None] * (wide - a)
        br = np.exp(-(((xx - 0.5 - sg * 0.070) / 0.055) ** 2 + ((yy - 0.245) / 0.020) ** 2) ** 2) * (1 - sm(blur(L, 2), 0.42, 0.58))
        a = a * (1 - 0.28 * br[..., None])
    a = a * (1 + skin[..., None] * np.array([0.10, 0.09, 0.09]))
    a = a * (1 - lip[..., None] * np.array([0.0, 0.10, 0.05]))
    for sg in (-1, 1):
        bl = np.exp(-(((xx - 0.5 - sg * 0.120) / 0.050) ** 2 + ((yy - 0.340) / 0.036) ** 2)) * skin
        a = a * (1 - bl[..., None] * np.array([0.0, 0.055, 0.035]))
    iris = (1 - sm(eye, 0.0195, 0.0225)) * sm(L, 0.05, 0.2)
    a = a * (1 - iris[..., None]) + iris[..., None] * (L[..., None] * np.array([0.78, 0.50, 0.32]))
    save = lambda x, s: Image.fromarray((np.clip(x, 0, 1) * 255).round().astype(np.uint8)).save(f'{W}/head_{n}_{s}.png')
    save(a, 'map')
    Image.open(f + 'head_normal.tga').convert('RGB').save(f'{W}/head_{n}_nor.png')
    b = np.asarray(Image.open(f + 'opacity_color.tga'), float) / 255
    L = b[..., :3].mean(2)
    save(np.dstack([tint(L, n), b[..., 3]]), 'hair')
    gy, gx = np.gradient(blur(L * (b[..., 3] > 0.3), 1.2))
    nx, ny = (np.clip(g * 9, -0.75, 0.75) for g in (-gx, gy))
    save(np.stack([nx, ny, np.sqrt(1 - np.clip(nx ** 2 + ny ** 2, 0, 0.9))], -1) / 2 + 0.5, 'hairnor')
