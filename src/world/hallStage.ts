import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cushion } from './schoolKit';
import type { AssemblyHallZoneSpec, GeometryBuilder } from '../engine/geometryBuilder';

type V3 = [number, number, number];
type Pt = [number, number];

const MID = -57.4;
/** Half the width of the stage opening. */
const OPEN = 6.75;

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const rod = (a: V3, b: V3, r: number, n = 8) => {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const g = new THREE.CylinderGeometry(r, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
const lathe = (p: Pt[], n: number) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
const fract = (v: number) => v - Math.floor(v);
const rnd = (n: number) => fract(Math.sin(n * 127.1 + 3.7) * 43758.5453);
const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** A grid of points with texture places and a shade for every point; its front looks at -z. */
function sheet(nu: number, nv: number, at: (u: number, v: number) => { p: V3; shade?: number }): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const { p, shade = 1 } = at(i / nu, j / nv);
      pos.push(...p);
      uv.push(i / nu, 1 - j / nv);
      col.push(shade, shade, shade);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        const b = a + nu + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** How far a fold of cloth stands out at t (one fold per unit), 0 in the valley and 1 on the ridge; folds differ in width. */
const fold = (t: number, seed: number) => Math.abs(Math.sin(Math.PI * (t + 0.16 * Math.sin(t * 1.7 + seed) + 0.09 * Math.sin(t * 4.1 + seed * 2)))) ** 0.72;

/** A hanging curtain round x = 0, y = 0 its middle. */
function drape(w: number, h: number, folds: number, depth: number, seed: number, fine: number, dim = 1): THREE.BufferGeometry {
  return sheet(folds * fine, 4, (u, v) => {
    const k = fold(u * folds, seed);
    const d = depth * (0.6 + 0.4 * v);
    return { p: [(u - 0.5) * w * (0.97 + 0.03 * v), h / 2 - v * h, d * (1 - 2 * k) + 0.02 * v * Math.sin(u * 9 + seed)], shade: dim * (0.3 + 0.7 * k) * (0.82 + 0.18 * Math.min(1, v * 5)) };
  });
}

/** A curtain drawn to the side: wide at the rail, caught by a cord, loose again below it. s = 1 for the side of larger x. */
function swept(x: number, s: number, yTop: number, h: number, z: number, fine: number): THREE.BufferGeometry {
  const tie = 0.62;
  const width = (v: number) => (v < tie ? 2.45 - 1.97 * ease(v / tie) ** 1.35 : 0.48 + 0.5 * ease((v - tie) / (1 - tie)) ** 0.8);
  const folds = 9;
  return sheet(folds * fine, 16, (u0, v) => {
    const u = s > 0 ? 1 - u0 : u0;
    const k = fold(u * folds, 2.3);
    const w = width(v);
    const near = Math.exp(-(((v - tie) / 0.05) ** 2));
    const sag = v < tie ? 0.34 * u * Math.sin((v / tie) * Math.PI) : 0;
    return { p: [x - s * u * w, yTop - v * h - sag, z + (0.045 + 0.035 * (1 - w / 2.45)) * (1 - 2 * k) * (1 - 0.45 * near)], shade: (0.3 + 0.7 * k) * (1 - 0.25 * near) };
  });
}

/** One loop of the festoon over the stage, its bottom edge given back for the fringe. */
function swag(x: number, w: number, y: number, drop: number, z: number, fine: number) {
  const at = (u: number, v: number): { p: V3; shade: number } => {
    const s = Math.sin(Math.PI * u) ** 0.75;
    const k = 0.5 + 0.5 * Math.cos(v * Math.PI * 2 * 5);
    return { p: [x + (u - 0.5) * w, y - v * (drop * s + 0.1), z - 0.02 - 0.09 * s * Math.sin(Math.PI * (0.12 + 0.72 * v)) - 0.026 * k * (0.3 + 0.7 * s)], shade: (0.4 + 0.6 * k) * (0.72 + 0.28 * s) };
  };
  return {
    cloth: sheet(fine * 3, fine * 5, at),
    fringe: sheet(fine * 3, 1, (u, v) => {
      const { p } = at(u, 1);
      return { p: [p[0], p[1] + 0.012 - v * 0.085, p[2] - 0.006] };
    }),
  };
}

/** A pleated tail between two loops. */
function tail(x: number, w: number, y: number, len: number, z: number, fine: number) {
  const at = (u: number, v: number): { p: V3; shade: number } => {
    const k = fold(u * 4 + 0.02, 0.4);
    const l = len * (0.58 + 0.42 * (1 - Math.abs(2 * u - 1)));
    return { p: [x + (u - 0.5) * w * (0.8 + 0.35 * v), y - v * l, z + 0.022 * (1 - 2 * k)], shade: 0.38 + 0.62 * k };
  };
  return {
    cloth: sheet(4 * fine, 2, at),
    fringe: sheet(4 * fine, 1, (u, v) => {
      const { p } = at(u, 1);
      return { p: [p[0], p[1] + 0.012 - v * 0.085, p[2] - 0.005] };
    }),
  };
}

/** Lays a texture on by the direction each face looks, in metres; `along` is the way the grain runs. */
function grain(src: THREE.BufferGeometry, along: 'x' | 'y' | 'z', k = 0.8): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const P = g.getAttribute('position');
  const N = g.getAttribute('normal');
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const n = { x: Math.abs(N.getX(i)), y: Math.abs(N.getY(i)), z: Math.abs(N.getZ(i)) };
    const p = { x: P.getX(i), y: P.getY(i), z: P.getZ(i) };
    const face = n.x > n.y && n.x > n.z ? 'x' : n.y > n.z ? 'y' : 'z';
    const [a, b] = (['x', 'y', 'z'] as const).filter((q) => q !== face);
    const long = a === along ? a : b === along ? b : a;
    const wide = long === a ? b : a;
    uv[i * 2] = p[wide] * k * 1.6;
    uv[i * 2 + 1] = p[long] * k * 0.6;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** An upright block over a plan, its top and bottom scaled about the middle. */
function prism(plan: Pt[], y0: number, y1: number, k0 = 1, k1 = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = plan.length;
  const v = (i: number, top: boolean): V3 => [plan[i % n][0] * (top ? k1 : k0), top ? y1 : y0, plan[i % n][1] * (top ? k1 : k0)];
  for (let i = 0; i < n; i++) {
    pos.push(...v(i, false), ...v(i, true), ...v(i + 1, false), ...v(i + 1, false), ...v(i, true), ...v(i + 1, true));
    if (i > 0 && i < n - 1) pos.push(...v(0, true), ...v(i + 1, true), ...v(i, true), ...v(0, false), ...v(i, false), ...v(i + 1, false));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The eight-pointed star of Uzbek carving as a flat ring. */
function star(r: number, line: number, depth: number): THREE.BufferGeometry {
  const ring = (k: number) => Array.from({ length: 16 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 8) * (i % 2 ? k * 0.765 : k), Math.sin((i * Math.PI) / 8) * (i % 2 ? k * 0.765 : k)));
  const s = new THREE.Shape(ring(r));
  s.holes.push(new THREE.Path(ring(r - line)));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Walnut, its grain along v. */
const walnut = () =>
  canvas(512, 512, (g) => {
    g.fillStyle = '#8a5833';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const x = rnd(i) * 512;
      const a = 4 + rnd(i + 0.3) * 9;
      g.strokeStyle = rnd(i + 0.5) > 0.42 ? `rgba(58,30,14,${0.08 + rnd(i + 0.7) * 0.2})` : `rgba(190,134,86,${0.06 + rnd(i + 0.7) * 0.14})`;
      g.lineWidth = 0.6 + rnd(i + 0.9) * 2.4;
      g.beginPath();
      for (let y = 0; y <= 512; y += 32) g.lineTo(x + a * Math.sin((y / 512) * Math.PI * 2 + x * 0.02), y);
      g.stroke();
    }
  });

/** Gold fringe: a woven band with threads hanging from it, cut out between them. */
const fringeTex = () =>
  canvas(256, 64, (g) => {
    g.clearRect(0, 0, 256, 64);
    for (let x = 0; x < 256; x += 4) {
      g.fillStyle = ['#c9952f', '#e6bb55', '#a87420', '#d8a840'][(x / 4) % 4];
      g.fillRect(x, 12, 3, 46 + 6 * rnd(x));
    }
    g.fillStyle = '#b07f26';
    g.fillRect(0, 0, 256, 18);
    g.fillStyle = '#edc766';
    for (let x = 0; x < 256; x += 8) g.fillRect(x + 1, 4, 5, 9);
  });

/** Red runner with a gold border; v runs along it. */
const runnerTex = () =>
  canvas(256, 256, (g) => {
    g.fillStyle = '#7a1322';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = rnd(i) > 0.5 ? 'rgba(160,40,56,0.22)' : 'rgba(50,4,12,0.22)';
      g.fillRect(rnd(i + 0.2) * 256, rnd(i + 0.4) * 256, 2, 3);
    }
    for (const s of [0, 1]) {
      const x = (v: number) => (s ? 256 - v : v);
      g.fillStyle = '#c79a3c';
      g.fillRect(Math.min(x(12), x(16)), 0, 4, 256);
      g.fillRect(Math.min(x(40), x(44)), 0, 4, 256);
      for (let y = 0; y < 256; y += 32) {
        g.beginPath();
        g.moveTo(x(28), y + 5);
        g.lineTo(x(36), y + 16);
        g.lineTo(x(28), y + 27);
        g.lineTo(x(20), y + 16);
        g.fill();
      }
    }
  });

/** Warm light that a wall lamp throws on the wall, upwards and downwards. */
const washTex = () =>
  canvas(128, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 256);
    g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1])
      for (let i = 0; i < 26; i++) {
        const t = i / 26;
        const r = 12 + 50 * t;
        const y = 128 + s * (22 + 78 * t);
        const a = g.createRadialGradient(64, y, 0, 64, y, r);
        a.addColorStop(0, `rgba(255,196,120,${0.1 * (1 - t) ** 1.4})`);
        a.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = a;
        g.fillRect(0, 0, 128, 256);
      }
  });

const linen = () =>
  canvas(128, 128, (g) => {
    g.fillStyle = '#c4ab85';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2)
      for (let x = 0; x < 128; x += 2) {
        const v = (x + y) % 4 ? -1 : 1;
        g.fillStyle = v > 0 ? `rgba(255,244,220,${0.1 + 0.16 * rnd(x * 131 + y)})` : `rgba(70,44,18,${0.08 + 0.16 * rnd(x * 71 + y * 3)})`;
        g.fillRect(x, y, 2, 2);
      }
  });

export interface HallStage {
  setLights: (on: boolean) => void;
}

/** The dressing of the assembly hall: the framed stage with its curtains, the lectern, loudspeakers, flag, flowers, runner and wall panelling. */
export function buildHallStage(
  gb: GeometryBuilder,
  zone: AssemblyHallZoneSpec,
  group: THREE.Group,
  keep: Array<{ dispose: () => void }>,
  flagMat: THREE.Material,
  low: boolean,
): HallStage {
  const y = zone.floorY;
  const S = zone.stageY;
  const top = zone.topY;
  const fine = low ? 4 : 7;
  const X0 = zone.x0;
  const X1 = zone.x1;

  const own = <T extends { dispose: () => void }>(o: T): T => (keep.push(o), o);
  const std = (o: THREE.MeshStandardMaterialParameters) => own(new THREE.MeshStandardMaterial(o));
  const mat = {
    velvet: std({ color: 0xa3182e, vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, emissive: 0x6b0c1c, emissiveIntensity: 0.16 }),
    gold: std({ color: 0xd9a944, roughness: 0.32, metalness: 0.72, emissive: 0x5a3c08, emissiveIntensity: 0.25 }),
    wood: std({ map: own(walnut()), roughness: 0.46, metalness: 0.02, envMapIntensity: 0.7 }),
    fringe: std({ map: own(fringeTex()), roughness: 0.5, metalness: 0.3, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x6a4508, emissiveIntensity: 0.3 }),
    runner: std({ map: own(runnerTex()), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    dark: std({ color: 0x181b20, roughness: 0.5, metalness: 0.35 }),
    grille: std({ color: 0x31363e, roughness: 0.6, metalness: 0.45 }),
    linen: std({ map: own(linen()), roughness: 0.94 }),
    // the two walls away from the windows get hardly any daylight; the paint carries the light of the lamps
    paint: std({ color: 0xefe8da, roughness: 0.9, emissive: 0xcdbfa6, emissiveIntensity: 0.42 }),
    lamp: std({ color: 0xfff0d2, emissive: 0xffd08a, emissiveIntensity: 1.5, roughness: 0.4 }),
    strip: std({ color: 0xfff0d2, emissive: 0xffc878, emissiveIntensity: 1.6, roughness: 0.4 }),
    wash: own(new THREE.MeshBasicMaterial({ map: own(washTex()), color: 0x8c8c8c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })),
    pot: std({ color: 0xe8e2d6, roughness: 0.5 }),
    soil: std({ color: 0x2b1d12, roughness: 1 }),
    paper: std({ color: 0xf6f4ee, roughness: 0.8 }),
  };
  // a little of their own colour, for the sides no lamp reaches
  for (const [m, k] of [[mat.wood, 0.3], [mat.linen, 0.3]] as const) {
    m.emissiveMap = m.map;
    m.emissive.set(0xffffff);
    m.emissiveIntensity = k;
  }
  type Name = keyof typeof mat;
  const parts = {} as Record<Name, THREE.BufferGeometry[]>;
  const put = (m: Name, ...g: THREE.BufferGeometry[]) => (parts[m] ??= []).push(...g);
  const wood = (along: 'x' | 'y' | 'z', ...g: THREE.BufferGeometry[]) => put('wood', ...g.map((q) => grain(q, along)));

  // ---------------------------------------------------------------- frame of the stage
  const HEAD = top - 0.34;
  for (const s of [-1, 1]) {
    const c = MID + s * (OPEN + 0.3);
    wood('y', box(c - 0.3, y, 4.64, c + 0.3, HEAD, 4.94));
    // flutes between raised fillets
    for (let i = 0; i < 4; i++) wood('y', box(c - 0.225 + i * 0.13, y + 0.42, 4.618, c - 0.165 + i * 0.13, HEAD - 0.3, 4.645));
    wood('x', box(c - 0.345, y, 4.595, c + 0.345, y + 0.24, 4.95), box(c - 0.33, y + 0.24, 4.61, c + 0.33, y + 0.3, 4.95), box(c - 0.345, HEAD - 0.16, 4.595, c + 0.345, HEAD, 4.95));
    put('gold', box(c - 0.335, y + 0.3, 4.605, c + 0.335, y + 0.325, 4.95), box(c - 0.335, HEAD - 0.2, 4.605, c + 0.335, HEAD - 0.165, 4.95));
    put('gold', star(0.1, 0.022, 0.012).rotateY(Math.PI).translate(c, HEAD - 0.08, 4.6).scale(1, 1, 1));
    // closed from the frame to the wall
    const [a, b] = s < 0 ? [X0, c - 0.3] : [c + 0.3, X1];
    wood('y', box(a, y, 4.72, b, HEAD, 4.78));
    wood('x', box(a, y, 4.69, b, y + 0.16, 4.72), box(a, y + 1.0, 4.69, b, y + 1.06, 4.72));
    gb.addCol(a, 4.6, b, 4.95, y, top);
  }
  wood('x', box(X0, HEAD, 4.62, X1, top, 4.95), box(X0, top - 0.07, 4.55, X1, top, 4.64), box(X0, top - 0.12, 4.585, X1, top - 0.07, 4.64));
  put('gold', box(X0, HEAD + 0.015, 4.606, X1, HEAD + 0.04, 4.63), box(X0, top - 0.145, 4.6, X1, top - 0.122, 4.63));

  // ---------------------------------------------------------------- curtains
  const H = HEAD - S;
  const sway = new THREE.Mesh(own(drape(1.5, H + 0.1, 9, 0.055, 1.1, fine)), mat.velvet);
  // the story finds this one by its place and moves it about its own middle
  sway.position.set(-50.98, S + (H + 0.1) / 2 + 0.004, 4.92);
  group.add(sway);
  put('velvet', drape(1.5, H + 0.1, 9, 0.055, 1.1, fine).translate(-63.82, S + (H + 0.1) / 2 + 0.004, 4.92));
  for (const s of [-1, 1]) {
    const edge = MID + s * (OPEN + 0.12);
    put('velvet', swept(edge, s, HEAD + 0.05, H + 0.03, 5.14, fine));
    // cord with a tassel
    const ty = HEAD + 0.05 - 0.62 * (H + 0.03);
    const tx = edge - s * 0.25;
    put('gold', new THREE.TorusGeometry(0.235, 0.019, 6, 18).rotateX(Math.PI / 2 - 0.16).scale(1.06, 1, 0.5).translate(tx, ty, 5.14));
    for (const [dx, dy] of [[0.06, 0], [-0.03, 0.05]]) put('gold', lathe([[0, 0], [0.03, -0.01], [0.034, -0.045], [0.02, -0.06], [0.034, -0.08], [0.048, -0.24], [0, -0.24]].map(([r, h]) => [r, h - 0.02] as Pt).reverse(), 10).translate(tx + dx, ty + dy - 0.03, 5.0));
    // wings behind, one after the other
    for (const [z, w, x] of [[6.25, 1.7, 6.5], [7.45, 1.6, 6.35]]) put('velvet', drape(w, top - S, 8, 0.055, z + s, fine - 1, 0.72).translate(MID + s * x, S + (top - S) / 2, z));
  }
  // the back of the stage is all cloth, the screen hangs before it
  put('velvet', drape(14.9, top - S - 0.01, 48, 0.03, 0.6, Math.max(3, fine - 3), 0.62).translate(MID, S + (top - S) / 2, 8.6));
  // the sides too, and a dark ceiling above
  for (const s of [-1, 1]) put('velvet', drape(3.7, top - S, 16, 0.045, 2 + s, Math.max(3, fine - 2), 0.55).rotateY((s * Math.PI) / 2).translate(MID + s * 6.93, S + (top - S) / 2, 6.8));
  put('dark', box(X0, top - 0.014, 4.95, X1, top, 8.68));
  // borders across the stage hide the lamps
  for (const z of [6.1, 7.3]) put('velvet', drape(13.8, 0.4, 40, 0.03, z, 3, 0.55).translate(MID, top - 0.2, z));

  // festoon under the head of the frame
  const LOOPS = 6;
  const W = (OPEN * 2) / LOOPS;
  put('velvet', drape(OPEN * 2, 0.56, 44, 0.02, 0.9, 4, 0.5).translate(MID, HEAD - 0.26, 4.935));
  for (let i = 0; i < LOOPS; i++) {
    const g = swag(MID - OPEN + (i + 0.5) * W, W * 1.04, HEAD + 0.03, 0.56, 4.86 - (i % 2) * 0.008, fine);
    put('velvet', g.cloth);
    put('fringe', g.fringe);
  }
  for (let i = 0; i <= LOOPS; i++) {
    const end = i === 0 ? 0.13 : i === LOOPS ? -0.13 : 0;
    const g = tail(MID - OPEN + i * W + end, 0.36, HEAD + 0.03, 0.82, 4.708, fine);
    put('velvet', g.cloth);
    put('fringe', g.fringe);
  }

  // ---------------------------------------------------------------- front of the stage
  const FL = -62.8;
  const FR = -52.0;
  const N = 7;
  const P = (FR - FL) / N;
  wood('x', box(FL, y, 4.6, FR, S - 0.035, 4.655), box(FL, y, 4.58, FR, y + 0.12, 4.6), box(FL, S - 0.14, 4.582, FR, S - 0.05, 4.6));
  for (let i = 0; i <= N; i++) wood('y', box(FL + i * P - (i ? 0.05 : 0), y + 0.12, 4.584, FL + i * P + (i < N ? 0.05 : 0), S - 0.14, 4.6));
  for (let i = 0; i < N; i++) {
    const a = FL + i * P + 0.12;
    const b = FL + (i + 1) * P - 0.12;
    const c0 = y + 0.19;
    const c1 = S - 0.21;
    for (const g of [box(a, c0, 4.59, b, c0 + 0.014, 4.602), box(a, c1 - 0.014, 4.59, b, c1, 4.602), box(a, c0, 4.59, a + 0.014, c1, 4.602), box(b - 0.014, c0, 4.59, b, c1, 4.602)]) put('gold', g);
    wood('x', box(a + 0.07, c0 + 0.07, 4.588, b - 0.07, c1 - 0.07, 4.602));
    put('gold', star(0.115, 0.018, 0.008).rotateY(Math.PI).translate((a + b) / 2, (c0 + c1) / 2, 4.588), star(0.055, 0.014, 0.008).rotateY(Math.PI).rotateZ(Math.PI / 8).translate((a + b) / 2, (c0 + c1) / 2, 4.588));
  }
  // rounded nose of the floor with a line of light under it
  wood('x', rod([-64.44, S - 0.024, 4.6], [-50.36, S - 0.024, 4.6], 0.025, 10));
  put('strip', box(FL, S - 0.058, 4.575, FR, S - 0.048, 4.588));

  // steps at both sides: runner and brass rails
  for (const [a, b] of [[-64.4, -62.8], [-52.0, -50.4]]) {
    const c = (a + b) / 2;
    for (let k = 0; k < 3; k++) {
      const h = S - 0.215 * (k + 1);
      const z1 = 4.65 - k * 0.28;
      wood('x', box(a - 0.004, y, z1 - 0.284, b + 0.004, h - 0.03, z1));
      const u = (g: THREE.BufferGeometry) => {
        const p = g.getAttribute('position');
        const t = g.getAttribute('uv');
        for (let i = 0; i < p.count; i++) t.setXY(i, (p.getX(i) - c) / 1.1 + 0.5, p.getZ(i) + p.getY(i));
        return g;
      };
      put('runner', u(box(c - 0.55, h, z1 - 0.285, c + 0.55, h + 0.009, z1)), u(box(c - 0.55, h - 0.215, z1 - 0.289, c + 0.55, h + 0.009, z1 - 0.28)));
      put('gold', rod([c - 0.62, h + 0.016, z1 - 0.012], [c + 0.62, h + 0.016, z1 - 0.012], 0.008, 6));
    }
    for (const x of [a + 0.07, b - 0.07]) {
      const lo: V3 = [x, S - 0.645 + 0.86, 3.9];
      const hi: V3 = [x, S - 0.215 + 0.86, 4.46];
      put('gold', rod(lo, hi, 0.02, 10), rod([x, S - 0.645, 3.9], lo, 0.015), rod([x, S - 0.215, 4.46], hi, 0.015), rod([x, S - 0.43, 4.18], [x, S - 0.43 + 0.86, 4.18], 0.011));
      for (const q of [lo, hi]) put('gold', new THREE.SphereGeometry(0.036, 12, 8).translate(q[0], q[1] + 0.025, q[2]));
      for (const [qy, qz] of [[S - 0.645, 3.9], [S - 0.215, 4.46]]) put('gold', lathe([[0.045, 0], [0.045, 0.012], [0.018, 0.03]], 12).translate(x, qy, qz));
    }
  }

  // ---------------------------------------------------------------- lectern; the speaker stands at +z
  {
    const px = -53.45;
    const pz = 5.38;
    const plan: Pt[] = [[-0.33, 0.22], [-0.33, -0.06], [-0.19, -0.24], [0.19, -0.24], [0.33, -0.06], [0.33, 0.22]];
    const at = (g: THREE.BufferGeometry) => g.translate(px, S, pz);
    const w = (along: 'x' | 'y', g: THREE.BufferGeometry) => wood(along, at(g));
    w('x', prism(plan, 0, 0.07, 1.2, 1.2));
    w('x', prism(plan, 0.07, 0.13, 1.16, 1.02));
    w('y', prism(plan, 0.13, 0.96));
    w('x', prism(plan, 0.985, 1.07, 1.02, 1.22));
    put('gold', at(prism(plan, 0.13, 0.15, 1.035, 1.035)), at(prism(plan, 0.96, 0.985, 1.045, 1.045)));
    const desk = new THREE.BoxGeometry(0.86, 0.036, 0.58).rotateX(-0.18).translate(0, 1.11, 0);
    w('x', desk);
    w('x', new THREE.BoxGeometry(0.8, 0.03, 0.024).translate(0, 1.082, 0.275));
    put('gold', at(new THREE.BoxGeometry(0.864, 0.012, 0.584).rotateX(-0.18).translate(0, 1.11, 0)));
    // raised panels on the three faces to the hall, the star on the middle one
    const face = (x: number, z: number, turn: number, width: number, withStar: boolean) => {
      const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
      const lay = (g: THREE.BufferGeometry) => g.applyMatrix4(m);
      const a = width / 2 - 0.035;
      for (const g of [box(-a, 0.22, 0, a, 0.232, 0.008), box(-a, 0.878, 0, a, 0.89, 0.008), box(-a, 0.22, 0, -a + 0.012, 0.89, 0.008), box(a - 0.012, 0.22, 0, a, 0.89, 0.008)]) put('gold', at(lay(g)));
      w('y', lay(box(-a + 0.035, 0.255, -0.002, a - 0.035, 0.855, 0.01)));
      if (!withStar) return;
      for (const [r, l, t] of [[0.125, 0.016, 0], [0.085, 0.012, Math.PI / 8], [0.04, 0.039, 0]]) put('gold', at(lay(star(r, l, 0.01).rotateZ(t).translate(0, 0.6, 0.008))));
    };
    face(0, -0.24, Math.PI, 0.38, true);
    const side = Math.atan2(0.14, 0.18);
    for (const s of [-1, 1]) face(s * 0.26, -0.15, Math.PI - s * (Math.PI / 2 - side), 0.228, false);
    // open at the back with a shelf
    put('dark', at(box(-0.27, 0.18, 0.2, 0.27, 0.94, 0.223)));
    w('x', box(-0.27, 0.6, 0.2, 0.27, 0.622, 0.235));
    put('paper', at(new THREE.BoxGeometry(0.21, 0.004, 0.297).rotateX(-0.18).translate(0.08, 1.131, 0.03)), at(new THREE.BoxGeometry(0.21, 0.004, 0.297).rotateY(0.12).rotateX(-0.18).translate(0.11, 1.134, 0.03)));
    gb.addCol(px - 0.42, pz - 0.3, px + 0.42, pz + 0.26, S, S + 1.15);
  }

  // ---------------------------------------------------------------- loudspeakers: a curved row at each side
  for (const s of [-1, 1]) {
    const x = s < 0 ? (X0 + MID - OPEN - 0.6) / 2 : (X1 + MID + OPEN + 0.6) / 2;
    let sy = HEAD - 0.16;
    let sz = 4.46;
    let tilt = 0.02;
    put('dark', box(x - 0.24, HEAD - 0.1, 4.3, x + 0.24, HEAD - 0.06, 4.62), rod([x - 0.2, HEAD - 0.2, 4.44], [x - 0.2, HEAD - 0.06, 4.44], 0.012), rod([x + 0.2, HEAD - 0.2, 4.44], [x + 0.2, HEAD - 0.06, 4.44], 0.012));
    for (let i = 0; i < 6; i++) {
      const lay = (g: THREE.BufferGeometry) => g.rotateX(-tilt).translate(x, sy - 0.125, sz);
      put('dark', lay(cushion(0.58, 0.235, 0.32, { r: 0.014, puff: 0, n: 2 })));
      put('grille', lay(box(-0.265, -0.098, -0.168, 0.265, 0.098, -0.155)));
      put('dark', lay(box(-0.05, -0.1, -0.172, 0.05, 0.1, -0.16)));
      sy -= 0.244 * Math.cos(tilt);
      sz += 0.244 * Math.sin(tilt);
      tilt += 0.045;
    }
  }
  // lamps on the ceiling of the hall that light the stage from the front
  put('dark', rod([MID - 4.6, top - 0.2, 1.4], [MID + 4.6, top - 0.2, 1.4], 0.022));
  for (const dx of [-4.2, 0, 4.2]) put('dark', rod([MID + dx + 0.3, top - 0.2, 1.4], [MID + dx + 0.3, top, 1.4], 0.012));
  for (const dx of [-3.8, -1.3, 1.3, 3.8]) {
    const aim = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2 + 0.42).translate(MID + dx, top - 0.34, 1.44);
    put('dark', aim(new THREE.CylinderGeometry(0.1, 0.075, 0.26, 14)));
    put('strip', aim(new THREE.CylinderGeometry(0.085, 0.085, 0.01, 14).translate(0, 0.131, 0)));
  }

  // ---------------------------------------------------------------- the flag
  {
    const flag = new THREE.Group();
    flag.name = 'hall_flag';
    const cloth = own(new THREE.PlaneGeometry(0.9, 1.36, low ? 16 : 30, 10).translate(0.45, 0, 0));
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.9;
      const v = (0.68 - p.getY(i)) / 1.36;
      p.setXYZ(i, p.getX(i) * (0.62 - 0.12 * v), p.getY(i) - u * 0.34, 0.07 * Math.sin(u * 15 + v) * (0.25 + u));
    }
    cloth.computeVertexNormals();
    const c = new THREE.Mesh(cloth, flagMat);
    c.position.set(0.02, 1.78, 0);
    const pole = own(mergeGeometries([rod([0, 0.04, 0], [0, 2.52, 0], 0.017, 12), lathe([[0, 0], [0.21, 0], [0.21, 0.02], [0.17, 0.045], [0.04, 0.07], [0.024, 0.13]], 24), lathe([[0.017, 2.5], [0.036, 2.53], [0.03, 2.57], [0.012, 2.6], [0, 2.7]], 12)].map((g) => (g.index ? g.toNonIndexed() : g)))!);
    flag.add(c, new THREE.Mesh(pole, mat.gold));
    flag.position.set(-62.35, S, 7.1);
    flag.rotation.y = Math.PI;
    group.add(flag);
  }

  // ---------------------------------------------------------------- flowers: troughs under the screen, a tree in a pot at each side
  const leaves: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const heads: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const leaf = (x: number, ly: number, z: number, yaw: number, pitch: number, size: number, light: number) => {
    e.set(pitch, yaw, 0, 'YXZ');
    leaves.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, ly, z), q.setFromEuler(e).clone(), new THREE.Vector3(size, size, size)), c: new THREE.Color().setHSL(0.29 + 0.03 * rnd(leaves.length), 0.42, light) });
  };
  for (let t = 0; t < 3; t++) {
    const cx = MID + (t - 1) * 3.0;
    wood('x', box(cx - 1.3, S, 8.08, cx + 1.3, S + 0.2, 8.36));
    put('gold', box(cx - 1.305, S + 0.165, 8.074, cx + 1.305, S + 0.18, 8.1), box(cx - 1.305, S + 0.03, 8.074, cx + 1.305, S + 0.042, 8.1));
    put('soil', box(cx - 1.28, S + 0.19, 8.1, cx + 1.28, S + 0.204, 8.34));
    const count = low ? 60 : 110;
    for (let i = 0; i < count; i++) leaf(cx - 1.25 + 2.5 * ((i + rnd(i + t)) / count), S + 0.19, 8.14 + 0.16 * rnd(i * 3.1 + t), rnd(i * 1.7 + t) * 6.28, 0.25 + 0.95 * rnd(i * 2.3), 0.15 + 0.09 * rnd(i * 5.1), 0.2 + 0.12 * rnd(i * 4.7));
    for (let i = 0; i < 34; i++) {
      const fx = cx - 1.22 + 2.44 * ((i + 0.5 * rnd(i + t * 9)) / 34);
      e.set(-0.75 - 0.5 * rnd(i * 7.7 + t), (rnd(i * 2.9 + t) - 0.5) * 1.2, 0, 'YXZ');
      const k = 1.25 + 0.5 * rnd(i * 6.1);
      heads.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(fx, S + 0.29 + 0.09 * rnd(i * 3.3 + t), 8.06 + 0.12 * rnd(i * 8.3)), q.setFromEuler(e).clone(), new THREE.Vector3(k, k, k)), c: new THREE.Color([0xf6f0e6, 0xd03044, 0xf0b73a, 0xe98aa4][(i * 7 + t) % 4]) });
    }
  }
  for (const [x, seed] of [[-65.08, 1], [-49.72, 5]]) {
    const z = 3.95;
    put('pot', lathe([[0, 0], [0.19, 0], [0.2, 0.02], [0.27, 0.46], [0.29, 0.47], [0.29, 0.51], [0.255, 0.51], [0.25, 0.44]], low ? 14 : 24).translate(x, y, z));
    put('soil', new THREE.CircleGeometry(0.255, 16).rotateX(-Math.PI / 2).translate(x, y + 0.455, z));
    const stems = 4;
    for (let k = 0; k < stems; k++) {
      const a = (k / stems) * 6.28 + seed;
      const h = 1.05 + 0.5 * rnd(k + seed);
      const tip: V3 = [x + Math.cos(a) * 0.2, y + 0.45 + h, z + Math.sin(a) * 0.2];
      wood('y', rod([x + Math.cos(a) * 0.05, y + 0.44, z + Math.sin(a) * 0.05], tip, 0.012, 6));
      const n = low ? 16 : 30;
      for (let i = 0; i < n; i++) {
        const f = 0.28 + 0.72 * (i / n);
        leaf(x + Math.cos(a) * (0.05 + 0.15 * f), y + 0.45 + h * f, z + Math.sin(a) * (0.05 + 0.15 * f), i * 2.4 + k, 0.7 + 0.7 * rnd(i + k * 31) - 0.5 * (i / n), 0.2 + 0.09 * rnd(i * 1.3 + k), 0.17 + 0.13 * rnd(i * 2.1 + k));
      }
    }
    gb.addCol(x - 0.3, z - 0.3, x + 0.3, z + 0.3, y, y + 1.2);
  }
  {
    // a leaf a unit long that grows along +y and bends over
    const blade = own(sheet(2, 3, (u, v) => {
      const k = 1 - v;
      const w = 0.17 * Math.sin(Math.PI * Math.min(1, 0.06 + k ** 0.8 * 0.94)) + 0.008;
      return { p: [(u - 0.5) * 2 * w, k, 0.32 * k * k + Math.abs(u - 0.5) * 0.12 * (1 - k)], shade: 0.55 + 0.45 * k + (u === 0.5 ? -0.08 : 0.05) };
    }));
    const petal = (a: number, r: number, lift: number) =>
      sheet(2, 2, (u, v) => {
        const k = 1 - v;
        const w = 0.021 * Math.sin(Math.PI * (0.12 + 0.72 * k));
        const c = Math.cos(a);
        const s = Math.sin(a);
        const x = (u - 0.5) * 2 * w;
        const d = 0.004 + r * k;
        return { p: [x * c - d * s, x * s + d * c, 0.005 + lift * k * k + Math.abs(u - 0.5) * 0.008], shade: 0.55 + 0.45 * k };
      });
    const bloom = own(mergeGeometries([...Array.from({ length: 7 }, (_, i) => petal((i / 7) * 6.283, 0.046, 0.012)), ...Array.from({ length: 5 }, (_, i) => petal((i / 5) * 6.283 + 0.4, 0.03, 0.026)), ...Array.from({ length: 3 }, (_, i) => petal((i / 3) * 6.283, 0.014, 0.03))])!);
    const cast = (geo: THREE.BufferGeometry, list: typeof leaves, rough: number) => {
      const m = new THREE.InstancedMesh(geo, std({ vertexColors: true, side: THREE.DoubleSide, roughness: rough }), list.length);
      list.forEach((o, i) => {
        m.setMatrixAt(i, o.m);
        m.setColorAt(i, o.c);
      });
      m.frustumCulled = false;
      group.add(m);
    };
    cast(blade, leaves, 0.55);
    cast(bloom, heads, 0.7);
  }

  // ---------------------------------------------------------------- runner down the middle aisle, up the slope and along the back
  {
    const line: [number, number][] = [[4.56, y + 0.005], [-3.99, y + 0.005], [-4.0, y + 0.024], [-8.6, y + 0.504], [-11.8, y + 0.486]];
    const pos: number[] = [];
    const uv: number[] = [];
    let run = 0;
    line.forEach(([z, h], i) => {
      if (i) run += Math.hypot(z - line[i - 1][0], h - line[i - 1][1]);
      pos.push(MID - 0.62, h, z, MID + 0.62, h, z);
      uv.push(0, run / 1.2, 1, run / 1.2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(line.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]));
    g.computeVertexNormals();
    put('runner', g);
  }

  // ---------------------------------------------------------------- walls
  const Ew = X1 - 0.022;
  const Nw = zone.z0 + 0.014;
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => put('paint', box(x0, y0, z0, x1, y1, z1));
  // the door wall, in one piece round the door
  const D = 1.48;
  const outline: Pt[] = [[zone.z0, y], [-D, y], [-D, y + 2.48], [D, y + 2.48], [D, y], [4.72, y], [4.72, top], [zone.z0, top]];
  put('paint', new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, h]) => new THREE.Vector2(-z, h))), { depth: X1 - Ew, bevelEnabled: false }).rotateY(Math.PI / 2).translate(Ew, 0, 0));
  wall(X0, y, zone.z0, X1, top, Nw);

  /** Panelling along a wall: `at` turns (distance along the wall, height, distance out of it) into the room. */
  const dado = (a: number, b: number, h: number, at: (u0: number, v0: number, d0: number, u1: number, v1: number, d1: number) => THREE.BufferGeometry, along: 'x' | 'z') => {
    const n = Math.max(1, Math.round((b - a) / 0.95));
    const s = (b - a) / n;
    wood('y', at(a, 0, 0, b, h, 0.02));
    wood(along, at(a, 0, 0.02, b, 0.13, 0.042), at(a, h - 0.13, 0.02, b, h - 0.04, 0.036), at(a, h - 0.04, 0, b, h, 0.062));
    put('gold', at(a, h - 0.052, 0.02, b, h - 0.04, 0.044));
    for (let i = 0; i <= n; i++) wood('y', at(Math.max(a, a + i * s - 0.045), 0.13, 0.02, Math.min(b, a + i * s + 0.045), h - 0.13, 0.036));
  };
  const east = (u0: number, v0: number, d0: number, u1: number, v1: number, d1: number) => box(Ew - d1, y + v0, u0, Ew - d0, y + v1, u1);
  const west = (u0: number, v0: number, d0: number, u1: number, v1: number, d1: number) => box(X0 + d0, y + v0, u0, X0 + d1, y + v1, u1);
  const north = (u0: number, v0: number, d0: number, u1: number, v1: number, d1: number) => box(u0, y + v0, Nw + d0, u1, y + v1, Nw + d1);
  dado(zone.z0, -1.5, 1.25, east, 'z');
  dado(1.5, 4.69, 1.25, east, 'z');
  dado(zone.z0, 4.69, 0.87, west, 'z');
  dado(X0, -58.35, 1.25, north, 'x');
  dado(-56.45, X1, 1.25, north, 'x');

  /** An upholstered panel in a wooden frame. */
  const pad = (c: number, w: number, v0: number, v1: number, at: typeof east, turn: number, along: 'x' | 'z') => {
    const h = v1 - v0;
    const f = 0.055;
    for (let i = 0; i < 2; i++) {
      const cw = (w - 0.02) / 2;
      const o = at(c, (v0 + v1) / 2, 0.02, c, (v0 + v1) / 2, 0.02);
      o.computeBoundingBox();
      const p = o.boundingBox!.getCenter(new THREE.Vector3());
      const g = cushion(cw, h, 0.06, { r: 0.02, puff: 0.014, n: low ? 3 : 5 });
      const P2 = g.getAttribute('position');
      const T = g.getAttribute('uv');
      for (let k = 0; k < P2.count; k++) T.setXY(k, P2.getX(k) * 3, P2.getY(k) * 3);
      put('linen', g.translate((i ? 0.5 : -0.5) * (cw + 0.02), 0, 0).rotateY(turn).translate(p.x, p.y, p.z));
    }
    wood('y', at(c - w / 2 - f, v0 - f, 0, c - w / 2, v1 + f, 0.07), at(c + w / 2, v0 - f, 0, c + w / 2 + f, v1 + f, 0.07));
    wood(along, at(c - w / 2, v0 - f, 0, c + w / 2, v0, 0.07), at(c - w / 2, v1, 0, c + w / 2, v1 + f, 0.07));
  };
  for (const [c, w] of [[-9.9, 2.1], [-6.75, 2.1], [-3.5, 2.1]]) pad(c, w, 1.5, 3.05, east, -Math.PI / 2, 'z');
  for (const c of [-10.6, -5.75, -0.25]) pad(c, 1.4, 1.12, 3.05, west, Math.PI / 2, 'z');
  for (const c of [-63.0, -59.9, -54.9, -51.8]) pad(c, 2.1, 1.5, 3.05, north, 0, 'x');

  // wall lamps: a tube of frosted glass between brass caps, light on the wall above and below
  const lampAt = (x: number, z: number, n: V3) => {
    const c: V3 = [x + n[0] * 0.09, y + 2.3, z + n[2] * 0.09];
    put('lamp', new THREE.CylinderGeometry(0.045, 0.045, 0.3, 12).translate(...c));
    for (const s of [-1, 1]) put('gold', lathe([[0.05, 0], [0.052, 0.03], [0.03, 0.045], [0, 0.05]].map(([r, h]) => [r, h * s] as Pt), 12).translate(c[0], c[1] + s * 0.145, c[2]));
    put('gold', rod([x, c[1], z], c, 0.016), new THREE.CylinderGeometry(0.05, 0.05, 0.014, 14).rotateX(Math.PI / 2).rotateY(Math.atan2(n[0], n[2])).translate(x + n[0] * 0.007, c[1], z + n[2] * 0.007));
    put('wash', new THREE.PlaneGeometry(1.1, 2.1).rotateY(Math.atan2(n[0], n[2])).translate(x + n[0] * 0.006, c[1], z + n[2] * 0.006));
  };
  for (const z of [-8.32, -5.12, -1.95, 2.25]) lampAt(Ew, z, [-1, 0, 0]);
  for (const z of [-9.6, -6.72, -4.78, -1.2, 0.72, 4.15]) lampAt(X0, z, [1, 0, 0]);
  for (const x of [-61.45, -53.35]) lampAt(x, Nw, [0, 0, 1]);

  // cornice
  const rim: [number, number, number, number][] = [[X0, zone.z0, X0 + 0.1, 4.62], [X1 - 0.12, zone.z0, X1, 4.62], [X0, zone.z0, X1, zone.z0 + 0.11]];
  for (const [a, b, c, d] of rim) {
    wall(a, top - 0.13, b, c, top, d);
    const k = 0.014;
    put('gold', box(a - (c - a < 1 ? k : 0), top - 0.15, b - (d - b < 1 ? k : 0), c + (c - a < 1 ? k : 0), top - 0.13, d + (d - b < 1 ? k : 0)));
  }

  for (const name of Object.keys(parts) as Name[]) {
    const list = parts[name].map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      for (const key of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', ...(name === 'velvet' ? ['color'] : [])].includes(key)) n.deleteAttribute(key);
      if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
      return n;
    });
    const mesh = new THREE.Mesh(own(mergeGeometries(list)!), mat[name]);
    mesh.name = `hall_${name}`;
    if (name === 'wood') mesh.castShadow = mesh.receiveShadow = true;
    if (name === 'velvet') mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { setLights: (on) => (mat.strip.emissiveIntensity = on ? 1.6 : 0) };
}
