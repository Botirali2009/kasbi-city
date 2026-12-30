"""Turns two Rocketbox teenagers into four pupils in school uniform (Female_Child_01, Male_Child_01).

python pupils-uniform.py <folder with the cf001_*/cm001_* .tga colour maps> <out folder>
Writes <pupil>_body.png and <pupil>_head.png; pupils-build.mjs puts them on the models.
"""
import sys
import cv2
import numpy as np

SRC, OUT = sys.argv[1:3]
N = 2048
Q = N / 820  # the coordinates below were read off a 820 px copy


def load(name):
    from PIL import Image
    return np.asarray(Image.open(f'{SRC}/{name}_color.tga').convert('RGB')).astype(np.float32) / 255


def soft(mask, r):
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), r)[..., None]


def poly(*pts):
    m = np.zeros((N, N), np.uint8)
    cv2.fillPoly(m, [np.int32(np.array(pts) * Q)], 1)
    return m > 0


def box(x0, y0, x1, y1):
    return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1))


def light(img, sigma=60):
    """Folds and shading of the cloth without its own colour: about 1 on average."""
    g = img.max(axis=2)
    base = cv2.GaussianBlur(g, (0, 0), sigma)
    return np.clip(g / np.maximum(base, 0.02), 0.45, 1.5)


def cloth(shade, rgb, depth, seed):
    """Dyed woven cloth: colour, folds from the original map and a fine weave."""
    r = np.random.default_rng(seed)
    weave = cv2.GaussianBlur(r.normal(0, 1, (N, N)).astype(np.float32), (0, 0), 0.9)
    s = np.clip(1 + (shade - 1) * depth, 0.3, 1.5) * (1 + weave * 0.035)
    return np.clip(np.array(rgb, np.float32) * s[..., None], 0, 1)


def over(img, new, mask, r=1.2):
    a = soft(mask, r)
    return img * (1 - a) + new * a


def dark_hair(img, mask, rgb):
    g = img @ np.array([0.3, 0.59, 0.11], np.float32)
    base = cv2.GaussianBlur(g, (0, 0), 40)
    d = np.clip(g / np.maximum(base, 0.04), 0.3, 2.2)
    return img * (1 - mask) + np.clip(np.array(rgb, np.float32) * d[..., None], 0, 1) * mask


def brown_eye(img):
    c = (215 * Q, 764 * Q)
    y, x = np.mgrid[0:N, 0:N]
    d = np.hypot(x - c[0], y - c[1]) / Q
    a = soft((d < 14.2), 2.5)
    g = img.mean(axis=2, keepdims=True)
    return img * (1 - a) + np.clip(g * np.array([1.05, 0.62, 0.36], np.float32), 0, 1) * a


def shirt_front(img, cx, neck, hem, half, rgb, buttons):
    """Collar and button strip. neck/hem: rows of the front of the neck hole and of the lower edge."""
    line = np.zeros((N, N), np.float32)
    S = lambda *p: [np.int32(np.array(p) * Q)]
    for x in (cx - 6, cx + 6):
        cv2.polylines(line, S((x, neck + 8), (x, hem)), False, 0.5, 3, cv2.LINE_AA)
    # Two collar leaves with a shadow under them.
    for s in (-1, 1):
        leaf = [(cx + s * 2, neck + 1), (cx + s * half, neck - 17), (cx + s * (half + 6), neck + 1), (cx + s * 22, neck + 30)]
        sh = np.zeros((N, N), np.uint8)
        cv2.fillPoly(sh, S(*[(x, y + 4) for x, y in leaf]), 1)
        img = img * (1 - 0.3 * soft(sh > 0, 6))
        m = np.zeros((N, N), np.uint8)
        cv2.fillPoly(m, S(*leaf), 1)
        img = over(img, np.broadcast_to(np.array(rgb, np.float32), img.shape), m > 0, 1)
        cv2.polylines(line, S(*leaf), True, 0.35, 3, cv2.LINE_AA)
    img = img * (1 - 0.45 * cv2.GaussianBlur(line, (0, 0), 1.2)[..., None])
    for y in np.linspace(neck + 40, hem - 14, buttons):
        c = (int(cx * Q), int(y * Q))
        dot = np.zeros((N, N), np.uint8)
        cv2.circle(dot, c, int(2.4 * Q), 1, -1, cv2.LINE_AA)
        img = over(img, img * 0.72, dot > 0, 0.8)
    return img


def save(name, img):
    cv2.imwrite(f'{OUT}/{name}.png', cv2.cvtColor((np.clip(img, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2BGR))


WHITE, NAVY, BLACK = (0.86, 0.87, 0.88), (0.075, 0.095, 0.16), (0.06, 0.062, 0.07)


def boy():
    body, head = load('cm001_body'), load('cm001_head')
    hsv = cv2.cvtColor(body, cv2.COLOR_RGB2HSV)
    # The print on the chest goes: fill it from the cloth around it.
    logo = box(364, 443, 456, 562)
    top = box(262, 0, 558, 702) | poly((0, 355), (256, 355), (256, 440), (186, 690), (30, 690), (0, 480)) | poly((564, 355), (820, 355), (820, 480), (790, 690), (634, 690), (564, 440))
    top &= (hsv[..., 0] > 170) & (hsv[..., 0] < 260) & (hsv[..., 1] > 0.25) | box(262, 0, 558, 702)
    clean = body.copy()
    small = cv2.resize((clean * 255).astype(np.uint8), (512, 512), interpolation=cv2.INTER_AREA)
    lm = cv2.resize(logo.astype(np.uint8), (512, 512))
    fill = cv2.resize(cv2.inpaint(small, lm, 6, cv2.INPAINT_TELEA), (N, N), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    clean = over(clean, fill, logo, 5)
    folds = light(clean, 90)
    legs = box(0, 0, 254, 382) | box(568, 0, 820, 382)
    jeans = light(cv2.GaussianBlur(body, (0, 0), 3.5), 70)  # blurred: no denim grain, only the folds
    feet = poly((165, 700), (246, 700), (350, 800), (350, 820), (165, 820)) | poly((655, 700), (574, 700), (470, 800), (470, 820), (655, 820))
    soles = poly((180, 690), (212, 570), (245, 570), (272, 640), (262, 705), (215, 712)) | poly((640, 690), (608, 570), (575, 570), (548, 640), (558, 705), (605, 712))
    out = {}
    for name, colour, trousers in (('student_m1', WHITE, NAVY), ('student_m2', NAVY, BLACK)):
        img = over(body, cloth(jeans, trousers, 0.8, 1), legs)
        img = over(img, cloth(light(body), (0.05, 0.05, 0.055), 0.8, 2), feet | soles)
        white = colour is WHITE
        img = over(img, cloth(folds, colour, 0.42 if white else 0.9, 3), top)
        img = over(img, cloth(folds, WHITE, 0.4, 5), poly((366, 392), (372, 370), (410, 360), (448, 370), (454, 392), (440, 416), (410, 424), (380, 416)))
        img = shirt_front(img, 410, 420, 690, 40, WHITE if white else (0.84, 0.85, 0.87), 7) if white else img
        out[name] = img
    hair = head @ np.array([0.3, 0.59, 0.11], np.float32)
    m = soft((hair < 0.33) & box(0, 0, 820, 420), 3)
    h1 = brown_eye(head)
    return out, {'student_m1': dark_hair(h1, m, (0.045, 0.038, 0.034)), 'student_m2': np.clip(dark_hair(h1, m, (0.10, 0.068, 0.045)), 0, 1)}


def girl():
    body, head = load('cf001_body'), load('cf001_head')
    torso = box(268, 0, 552, 720)
    folds = light(body, 90)
    # The hem band and the lettering are not part of the new cloth.
    folds[int(585 * Q):int(604 * Q), int(465 * Q):int(500 * Q)] = 1
    legs = box(0, 430, 270, 820) | box(550, 430, 820, 820)
    jeans = light(cv2.GaussianBlur(body, (0, 0), 3.5), 70)
    shoes = poly((172, 0), (272, 0), (275, 232), (90, 232), (110, 200), (170, 130)) | poly((648, 0), (546, 0), (545, 232), (730, 232), (710, 200), (650, 130))
    out = {}
    for name, colour, trousers in (('student_f1', NAVY, NAVY), ('student_f2', WHITE, BLACK)):
        img = over(body, cloth(jeans, trousers, 0.8, 1), legs)
        img = over(img, cloth(light(body), (0.05, 0.05, 0.055), 0.8, 2), shoes)
        sleeves = box(0, 215, 270, 425) | box(550, 215, 820, 425)
        img = over(img, cloth(light(body, 50), WHITE, 0.5, 4), sleeves)
        img = over(img, cloth(folds, colour, 0.42 if colour is WHITE else 0.9, 3), torso)
        out[name] = shirt_front(img, 410, 358, 610, 36, WHITE, 6)
    hsv = cv2.cvtColor(cv2.GaussianBlur(head, (0, 0), 4), cv2.COLOR_RGB2HSV)
    face = poly((410, 138), (346, 172), (276, 230), (212, 262), (165, 262), (150, 330), (190, 345), (240, 380), (590, 380), (640, 345), (665, 330), (655, 262), (608, 262), (546, 230), (478, 172))
    scalp = box(0, 0, 820, 345) & ~face | poly((430, 700), (430, 640), (560, 540), (690, 540), (820, 500), (820, 820), (430, 820))
    band = (hsv[..., 0] < 16) | (hsv[..., 0] > 330)
    m = soft(scalp & ~(band & box(430, 690, 820, 820)), 9)
    # Fine hair at the temples: only what is hair-coloured there.
    y = np.mgrid[0:N, 0:N][0] / Q
    fade = np.clip((335 - y) / 60, 0, 1)[..., None]
    m = np.where((y < 400)[..., None], m * fade, m)
    h1 = brown_eye(head)
    # Eyebrows a little darker, as the hair.
    g = head.mean(axis=2)
    rel = cv2.GaussianBlur(g, (0, 0), 28) - cv2.GaussianBlur(g, (0, 0), 2)
    zone = soft(poly((318, 206), (345, 194), (385, 197), (402, 208), (400, 216), (345, 208), (320, 216)) | poly((502, 206), (475, 194), (435, 197), (418, 208), (420, 216), (475, 208), (500, 216)), 6)
    brows = np.clip(rel * 14, 0, 1)[..., None] * zone
    h1 = h1 * (1 - 0.6 * brows)
    return out, {'student_f1': dark_hair(h1, m, (0.075, 0.048, 0.034)), 'student_f2': dark_hair(h1, m, (0.032, 0.028, 0.027))}


for bodies, heads in (boy(), girl()):
    for k, v in bodies.items():
        save(k + '_body', v)
    for k, v in heads.items():
        save(k + '_head', v)
