import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bakeStatic, type SharedMaterials } from './corridorModule';

/** The player's bedroom. Origin in the middle of the floor; window to the east (+x), door to the south (+z). */
export interface HomeRoom {
  group: THREE.Group;
  phone: THREE.MeshBasicMaterial;
  obstacles: { minX: number; maxX: number; minZ: number; maxZ: number }[];
}

const RW = 3.4, RD = 4.0, RH = 2.7;
const E = RW / 2, S = RD / 2;

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Repeatable random numbers, so the room looks the same every morning (the day repeats). */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function woodTex(base: string, dark: string, seed: number) {
  const r = rng(seed);
  return canvasTex(256, 512, (x) => {
    x.fillStyle = base;
    x.fillRect(0, 0, 256, 512);
    x.strokeStyle = dark;
    for (let i = 0; i < 90; i++) {
      x.globalAlpha = 0.05 + r() * 0.16;
      x.lineWidth = 0.6 + r() * 2;
      const px = r() * 256, bend = (r() - 0.5) * 16;
      x.beginPath();
      x.moveTo(px, 0);
      x.bezierCurveTo(px + bend, 170, px - bend, 340, px, 512);
      x.stroke();
    }
  }, true);
}

/** Turned or cast shape from a few profile points, smoothed between them. */
function turned(points: [number, number][], smooth = 48): THREE.LatheGeometry {
  const c = new THREE.SplineCurve(points.map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.LatheGeometry(c.getPoints(smooth).map((v) => v.setX(Math.max(0, v.x))), 36);
}

function rugTex() {
  return canvasTex(512, 768, (x) => {
    const W = 512, H = 768;
    const frame = (i: number, c: string) => {
      x.fillStyle = c;
      x.fillRect(i, i, W - 2 * i, H - 2 * i);
    };
    frame(0, '#2a1512');
    frame(14, '#7c1f1c');
    frame(62, '#e0c79a');
    frame(70, '#22324f');
    frame(86, '#8c2520');
    const gul = (cx: number, cy: number, r: number, a: string, b: string, c: string) => {
      ([[1, a], [0.72, b], [0.4, c], [0.18, a]] as const).forEach(([k, col]) => {
        x.fillStyle = col;
        x.beginPath();
        for (let i = 0; i < 8; i++) {
          const t = (i / 8) * Math.PI * 2 + Math.PI / 8;
          x.lineTo(cx + Math.cos(t) * r * k * 0.92, cy + Math.sin(t) * r * k);
        }
        x.fill();
      });
    };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) gul(174 + i * 164, 171 + j * 142, 58, '#e0c79a', '#22324f', '#b8482c');
    for (let j = 0; j < 3; j++) gul(256, 242 + j * 142, 22, '#22324f', '#e0c79a', '#7c1f1c');
    const edge = (cx: number, cy: number, i: number) => {
      x.fillStyle = i % 2 ? '#e0c79a' : '#c98a3c';
      x.beginPath();
      x.moveTo(cx, cy - 13);
      x.lineTo(cx + 11, cy);
      x.lineTo(cx, cy + 13);
      x.lineTo(cx - 11, cy);
      x.fill();
    };
    for (let i = 0; i < 16; i++) for (const y of [38, H - 38]) edge(38 + i * 29.07, y, i);
    for (let i = 1; i < 24; i++) for (const px of [38, W - 38]) edge(px, 38 + i * 28.83, i);
    // the knots of the pile
    const r = rng(9);
    for (let i = 0; i < 26000; i++) {
      x.fillStyle = r() > 0.5 ? 'rgba(255,240,215,0.07)' : 'rgba(0,0,0,0.12)';
      x.fillRect(r() * W, r() * H, 1, 3);
    }
  });
}

/** Morning over the neighbourhood: sky, far blocks, tree tops. */
function viewTex() {
  const r = rng(31);
  return canvasTex(1024, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 330);
    g.addColorStop(0, '#7fb2de');
    g.addColorStop(1, '#fbe7c4');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);
    x.filter = 'blur(1.2px)';
    for (const [bx, by, bw, c] of [[60, 190, 210, '#cdbda4'], [330, 215, 150, '#d9cbb2'], [520, 170, 230, '#c9b8a0'], [800, 205, 190, '#d6c6ac']] as const) {
      x.fillStyle = c;
      x.fillRect(bx, by, bw, 300);
      x.fillStyle = 'rgba(90,75,60,0.5)';
      x.fillRect(bx - 2, by - 4, bw + 4, 5);
      for (let j = 0; j < 8; j++) for (let i = 0; i < Math.floor(bw / 17) - 1; i++) {
        x.fillStyle = r() > 0.8 ? '#fff0c8' : '#7f8f9e';
        x.fillRect(bx + 10 + i * 17, by + 9 + j * 19, 8, 10);
      }
    }
    x.filter = 'blur(2px)';
    for (let i = 0; i < 900; i++) {
      const d = r();
      x.fillStyle = ['#5d7c3c', '#6f9148', '#87a65a', '#4d6b35', '#3f5c2c'][Math.floor(r() * 5)];
      const px = r() * 1024;
      x.beginPath();
      x.arc(px, 318 + Math.sin(px * 0.045) * 13 + d * 190, 6 + r() * 11, 0, 7);
      x.fill();
    }
  });
}

/** May 2026 with the 25th circled. */
function calendarTex() {
  return canvasTex(384, 512, (x) => {
    x.fillStyle = '#fbf8f0';
    x.fillRect(0, 0, 384, 512);
    x.fillStyle = '#b3141c';
    x.fillRect(0, 0, 384, 96);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '700 50px Arial';
    x.fillText('MAY 2026', 192, 52);
    ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Ya'].forEach((d, i) => {
      x.fillStyle = i === 6 ? '#b3141c' : '#6a6458';
      x.font = '700 21px Arial';
      x.fillText(d, 42 + i * 50, 130);
    });
    // 1 May 2026 is a Friday
    for (let d = 1; d <= 31; d++) {
      const k = d + 3, cx = 42 + (k % 7) * 50, cy = 180 + Math.floor(k / 7) * 68;
      x.fillStyle = k % 7 === 6 ? '#b3141c' : '#26231f';
      x.font = '500 28px Arial';
      x.fillText(String(d), cx, cy);
      if (d === 25) {
        x.strokeStyle = '#1f4fa8';
        x.lineWidth = 5;
        x.beginPath();
        x.ellipse(cx, cy - 1, 25, 23, -0.2, 0.3, 6.9);
        x.stroke();
      } else if (d < 25) {
        x.strokeStyle = 'rgba(31,79,168,0.55)';
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(cx - 14, cy + 12);
        x.lineTo(cx + 14, cy - 12);
        x.stroke();
      }
    }
  });
}

/** Three book spines in one strip per book, drawn upright. */
function spineTex(title: string, color: string) {
  return canvasTex(48, 256, (x) => {
    x.fillStyle = color;
    x.fillRect(0, 0, 48, 256);
    x.fillStyle = 'rgba(255,255,255,0.75)';
    x.fillRect(0, 18, 48, 4);
    x.fillRect(0, 234, 48, 4);
    x.translate(24, 128);
    x.rotate(Math.PI / 2);
    x.font = '700 25px Arial';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(title, 0, 1, 196);
  });
}

type Surface = (a: number, y: number, out: THREE.Vector3) => void;

/** Mesh over a (u, v) grid. */
function gridGeo(nu: number, nv: number, f: (u: number, v: number, p: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    f(i / nu, j / nv, p);
    pos.push(p.x, p.y, p.z);
    uv.push(i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** White school shirt hung over the back of a chair, with the red graduate sash across it. y = 0 is the hem. */
function makeShirt(): THREE.Group {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.92, side: THREE.DoubleSide });
  const H = 0.6;
  // the outline: straight sides, sloping shoulders, a small neck
  const half = (y: number) => {
    const k = THREE.MathUtils.clamp((y - 0.5) / (H - 0.5), 0, 1);
    return THREE.MathUtils.lerp(0.225 + 0.012 * (1 - y / H), 0.068, Math.pow(k, 1.25));
  };
  const surface: Surface = (a, y, out) => {
    const w = half(y), low = 1 - THREE.MathUtils.clamp(y / 0.52, 0, 1);
    const fold = (Math.sin(a * 7 + 0.6) * 0.007 + Math.sin(a * 11 + y * 9) * 0.004) * (0.25 + low) + Math.sin(y * 34 + a * 2) * 0.0018;
    const d = 0.05 + 0.012 * low - 0.012 * THREE.MathUtils.smoothstep(y, 0.52, H);
    const c = Math.cos(a), s = Math.sin(a);
    out.set(Math.sign(c) * Math.pow(Math.abs(c), 0.72) * (w + fold), y + 0.012 * s * low, Math.sign(s) * Math.pow(Math.abs(s), 0.8) * (d + fold));
  };
  g.add(new THREE.Mesh(gridGeo(72, 34, (u, v, p) => surface(u * Math.PI * 2, v * H, p)), cloth));
  // collar: a folded band standing round the neck
  g.add(new THREE.Mesh(gridGeo(40, 6, (u, v, p) => {
    const a = u * Math.PI * 2, k = v < 0.45 ? v / 0.45 : 1 - (v - 0.45) / 0.55;
    const out = v < 0.45 ? 0 : 0.008 + (v - 0.45) * 0.04;
    p.set(Math.cos(a) * (0.066 + out), H - 0.012 + k * 0.03, Math.sin(a) * (0.043 + out));
  }), cloth));
  for (const s of [-1, 1]) {
    // sleeve hanging from the shoulder
    g.add(new THREE.Mesh(gridGeo(22, 26, (u, v, p) => {
      const a = u * Math.PI * 2, r = THREE.MathUtils.lerp(0.062, 0.043, v) * Math.sqrt(Math.min(1, v * 7)); // closed at the shoulder
      const f = Math.sin(v * 21 + a * 2) * 0.004 * (1 - v * 0.4) + Math.sin(a * 5) * 0.003;
      const bend = Math.sin(v * Math.PI * 0.5);
      const cx = s * (0.178 + bend * 0.075), cy = 0.535 - v * 0.493;
      p.set(cx + Math.cos(a) * (r + f) * (0.75 + 0.1 * v), cy + Math.cos(a) * s * 0.035 * (1 - v), Math.sin(a) * (r + f) * 0.85);
    }), cloth));
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.055, 22, 1, true), cloth);
    cuff.scale.set(0.95, 1, 0.98);
    cuff.position.set(s * 0.253, 0.035, 0);
    g.add(cuff);
  }
  const sashM = new THREE.MeshStandardMaterial({
    roughness: 0.38,
    side: THREE.DoubleSide,
    map: canvasTex(1024, 96, (x) => {
      x.fillStyle = '#b3141c';
      x.fillRect(0, 0, 1024, 96);
      x.fillStyle = '#e3bb55';
      x.fillRect(0, 5, 1024, 4);
      x.fillRect(0, 87, 1024, 4);
      x.font = '700 46px Georgia';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      for (const cx of [256, 768]) x.fillText('BITIRUVCHI', cx, 50);
    }, true),
  });
  // the strip runs clockwise seen from outside, so the lettering is laid the other way
  sashM.map!.repeat.x = -1;
  const n = new THREE.Vector3();
  const strip = gridGeo(120, 3, (u, v, p) => {
    const a = u * Math.PI * 2;
    // over one shoulder, under the other arm
    surface(a, 0.315 + 0.175 * Math.cos(a) + (v - 0.5) * 0.1, p);
    n.set(p.x * 0.25, 0, p.z).normalize();
    p.addScaledVector(n, 0.007);
    p.x *= 1.015;
  });
  // letters keep their width: texture runs by real length, not by angle
  const sp = strip.attributes.position, su = strip.attributes.uv as THREE.BufferAttribute;
  const run = [0];
  for (let i = 1; i <= 120; i++) run.push(run[i - 1] + Math.hypot(sp.getX(i) - sp.getX(i - 1), sp.getY(i) - sp.getY(i - 1), sp.getZ(i) - sp.getZ(i - 1)));
  for (let i = 0; i < su.count; i++) su.setX(i, run[i % 121] / run[120]);
  g.add(new THREE.Mesh(strip, sashM));
  return g;
}

export function buildHomeRoom(mats: SharedMaterials): HomeRoom {
  const g = new THREE.Group();
  const std = (color: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const wood = std(0xffffff, 0.5, { map: woodTex('#8f6743', '#4a2f1a', 5) });
  const pale = std(0xffffff, 0.55, { map: woodTex('#dcc7a2', '#8d7047', 12) });
  const doorM = std(0xffffff, 0.5, { map: woodTex('#b98d5f', '#6d4826', 21) });
  const white = std(0xf6f4ee, 0.45);
  const sheet = std(0xf3f0e8, 0.95);
  const metal = mats.metal;

  const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(geo, m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  /** Box with softly rounded edges: catches the light like real furniture. */
  const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.006) =>
    put(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), m, x, y, z);
  const cyl = (r1: number, r2: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 16) =>
    put(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);

  // ---------------- shell, with a real opening for the window
  const wall = std(0xffffff, 0.92, {
    map: canvasTex(256, 256, (x) => {
      x.fillStyle = '#e6dac3';
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = 'rgba(255,250,238,0.35)';
      for (let i = 0; i < 4; i++) x.fillRect(i * 64, 0, 30, 256);
      const r = rng(4);
      for (let i = 0; i < 5000; i++) {
        x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(120,95,60,0.06)';
        x.fillRect(r() * 256, r() * 256, 1, 2);
      }
    }, true),
  });
  const panel = (w: number, h: number, m: THREE.Material, x: number, y: number, z: number, ry: number, tile = 0.6) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((uv.getX(i) - 0.5) * w - z * Math.sin(ry)) / tile, ((uv.getY(i) - 0.5) * h + y) / tile);
    put(geo, m, x, y, z).rotation.y = ry;
  };
  panel(RW, RH, wall, 0, RH / 2, -S, 0);
  panel(RW, RH, wall, 0, RH / 2, S, Math.PI);
  panel(RD, RH, wall, -E, RH / 2, 0, Math.PI / 2);
  const WZ = -0.4, WW = 1.4, WB = 0.9, WT = 2.2;
  panel(RD, WB, wall, E, WB / 2, 0, -Math.PI / 2);
  panel(RD, RH - WT, wall, E, (RH + WT) / 2, 0, -Math.PI / 2);
  panel(WZ - WW / 2 + S, WT - WB, wall, E, (WT + WB) / 2, (-S + WZ - WW / 2) / 2, -Math.PI / 2);
  panel(S - WZ - WW / 2, WT - WB, wall, E, (WT + WB) / 2, (S + WZ + WW / 2) / 2, -Math.PI / 2);
  const ceil = put(new THREE.PlaneGeometry(RW, RD), std(0xf7f3ea, 0.95), 0, RH, 0);
  ceil.rotation.x = Math.PI / 2;
  const fg = new THREE.PlaneGeometry(RW, RD);
  const fuv = fg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * (RW / 2), fuv.getY(i) * (RD / 2));
  put(fg, mats.wood, 0, 0, 0).rotation.x = -Math.PI / 2;
  // skirting (not across the door) and a small cornice
  B(RW, 0.08, 0.016, white, 0, 0.04, -S + 0.008);
  B(0.016, 0.08, RD, white, -E + 0.008, 0.04, 0);
  B(0.016, 0.08, RD, white, E - 0.008, 0.04, 0);
  B(E - 0.53, 0.08, 0.016, white, -(E + 0.53) / 2, 0.04, S - 0.008);
  B(E - 0.43, 0.08, 0.016, white, (E + 0.43) / 2, 0.04, S - 0.008);
  for (const z of [-S + 0.025, S - 0.025]) B(RW, 0.05, 0.05, white, 0, RH - 0.025, z, 0.02);
  for (const x of [-E + 0.025, E - 0.025]) B(0.05, 0.05, RD, white, x, RH - 0.025, 0, 0.02);

  // ---------------- soft contact shadows (the game draws no real ones)
  const blob = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    map: canvasTex(128, 128, (x) => {
      x.filter = 'blur(12px)';
      x.fillStyle = 'rgba(20,10,5,0.62)';
      x.fillRect(24, 24, 80, 80);
    }),
  });
  const shade = (w: number, d: number, x: number, z: number, y = 0.004) => {
    const m = put(new THREE.PlaneGeometry(w * 1.45, d * 1.45), blob, x, y, z);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
  };

  // ---------------- window: view, frame, sill, radiator, curtains
  const view = put(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: viewTex(), fog: false }), E + 1.3, 1.75, WZ);
  view.rotation.y = -Math.PI / 2;
  const wx = E + 0.09;
  for (const z of [-1, 1]) B(0.2, WT - WB, 0.02, white, E + 0.1, (WT + WB) / 2, WZ + z * (WW / 2 + 0.005));
  B(0.2, 0.02, WW, white, E + 0.1, WT + 0.005, WZ);
  for (const z of [-WW / 2 + 0.035, 0, WW / 2 - 0.035]) B(0.06, WT - WB, 0.07, white, wx, (WT + WB) / 2, WZ + z);
  for (const y of [WB + 0.035, WT - 0.035]) B(0.058, 0.07, WW, white, wx, y, WZ);
  B(0.02, 0.12, 0.025, metal, wx - 0.04, 1.5, WZ + 0.012);
  B(0.36, 0.035, WW + 0.16, white, E + 0.02, WB - 0.012, WZ, 0.012);
  for (let i = 0; i < 9; i++) B(0.075, 0.55, 0.066, white, E - 0.07, 0.42, WZ - 0.32 + i * 0.08, 0.028);
  for (const y of [0.2, 0.64]) cyl(0.02, 0.02, 0.76, white, E - 0.07, y, WZ, 10).rotation.x = Math.PI / 2;
  cyl(0.013, 0.013, 2.2, metal, E - 0.12, 2.42, WZ, 12).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) put(new THREE.SphereGeometry(0.026, 14, 10), metal, E - 0.12, 2.42, WZ + s * 1.11);
  const curtain = std(0xd9c49a, 0.95, { side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    // gathered at the top, falling a little wider at the bottom
    put(gridGeo(90, 16, (u, v, p) => {
      const w = 0.4 + 0.08 * (1 - v), z = (u - 0.5) * w;
      const f = Math.sin(u * 44 + s) * 0.032 + Math.sin(u * 19 + v * 1.5) * 0.012;
      p.set(f * (1.1 - 0.35 * v), v * 2.2 - 2.2, z);
    }), curtain, E - 0.12, 2.42, WZ + s * 0.86);
  }

  // ---------------- bed along the west wall, head to the north
  const bx = -E + 0.55, bz = -S + 1.1;
  shade(1.02, 2.1, bx, bz);
  for (const sx of [-0.44, 0.44]) for (const z of [-0.96, 0.96]) B(0.06, 0.16, 0.06, wood, bx + sx, 0.08, bz + z);
  for (const sx of [-0.485, 0.485]) B(0.03, 0.2, 2.04, wood, bx + sx, 0.24, bz, 0.01);
  B(1.0, 0.78, 0.045, wood, bx, 0.5, bz - 1.02, 0.018);
  B(1.0, 0.36, 0.04, wood, bx, 0.32, bz + 1.01, 0.015);
  B(0.94, 0.24, 1.98, sheet, bx, 0.39, bz, 0.05);
  const pillow = put(gridGeo(30, 30, (u, v, p) => {
    // the upper half of a stuffed cushion, dented by the head
    const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
    const puff = Math.pow(Math.max(0, (1 - a ** 4) * (1 - b ** 4)), 0.42);
    p.set(a * 0.32 * (1 - 0.05 * b * b), 0.13 * puff - 0.045 * Math.exp(-(a * a * 5 + b * b * 6)) + Math.sin(a * 9 + b * 5) * 0.002, -b * 0.2 * (1 - 0.05 * a * a));
  }), sheet, bx, 0.505, bz - 0.77);
  pillow.rotation.y = 0.07;
  const plaid = std(0xffffff, 0.96, {
    map: canvasTex(256, 256, (x) => {
      x.fillStyle = '#35567f';
      x.fillRect(0, 0, 256, 256);
      for (const [o, w, c] of [[30, 40, 'rgba(18,34,60,0.55)'], [150, 40, 'rgba(18,34,60,0.55)'], [100, 6, 'rgba(235,222,190,0.6)'], [222, 6, 'rgba(235,222,190,0.6)']] as const) {
        x.fillStyle = c;
        x.fillRect(o, 0, w, 256);
        x.fillRect(0, o, 256, w);
      }
    }, true),
    side: THREE.DoubleSide,
  });
  (plaid.map as THREE.Texture).repeat.set(2.4, 3.2);
  // the blanket lies over the mattress, hangs at the open side and is thrown back at the head
  put(gridGeo(56, 64, (u, v, p) => {
    const over = 0.5, w = 1.24, s = u * w, z = -0.44 + v * 1.425;
    const top = 0.534 + Math.sin(s * 9 + z * 4) * 0.008 + Math.sin(z * 11 - s * 6) * 0.007 + 0.03 * Math.exp(-((z + 0.38) ** 2) * 60);
    const flat = 0.95, r = 0.05, d = s - (flat - r);
    if (d <= 0) p.set(-over + 0.03 + s, top, z);
    else {
      const a = Math.min(d / r, Math.PI / 2), down = Math.max(0, d - (r * Math.PI) / 2);
      p.set(-over + 0.03 + flat - r + Math.sin(a) * r + Math.sin(z * 13) * 0.012 * Math.min(1, down * 6) + 0.006, top - (1 - Math.cos(a)) * r - down, z);
    }
  }), plaid, bx, 0, bz);
  B(0.93, 0.045, 0.24, sheet, bx, 0.562, bz - 0.4, 0.022);

  // ---------------- nightstand, lamp, phone with the alarm
  const nx = -E + 1.33, nz = -S + 0.27;
  shade(0.42, 0.38, nx, nz);
  for (const sx of [-0.17, 0.17]) for (const z of [-0.14, 0.14]) B(0.035, 0.12, 0.035, wood, nx + sx, 0.06, nz + z);
  B(0.4, 0.36, 0.36, wood, nx, 0.29, nz, 0.008);
  B(0.43, 0.025, 0.4, wood, nx, 0.4875, nz, 0.008);
  for (const y of [0.205, 0.375]) {
    B(0.36, 0.15, 0.014, pale, nx, y, nz + 0.183, 0.005);
    put(new THREE.SphereGeometry(0.013, 14, 10), metal, nx, y, nz + 0.2);
  }
  const phoneBody = B(0.075, 0.009, 0.155, std(0x141414, 0.3, { metalness: 0.5 }), -E + 1.28, 0.505, -S + 0.28, 0.004);
  phoneBody.rotation.y = 0.4;
  const phone = new THREE.MeshBasicMaterial({ color: 0x9fc3ff, side: THREE.DoubleSide });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), phone);
  scr.rotation.x = -Math.PI / 2;
  scr.position.y = 0.0051;
  phoneBody.add(scr);
  const lx = -E + 1.44, lz = -S + 0.18;
  put(turned([[0, 0], [0.062, 0], [0.062, 0.012], [0.03, 0.025], [0.022, 0.05], [0.042, 0.1], [0.036, 0.145], [0.012, 0.18], [0.009, 0.25]]), std(0x2f6b74, 0.25), lx, 0.5, lz);
  put(new THREE.CylinderGeometry(0.075, 0.115, 0.15, 32, 1, true), std(0xf3e4c8, 0.9, { side: THREE.DoubleSide, emissive: 0x3a2c18 }), lx, 0.8, lz);

  // ---------------- rug
  const rug = B(1.02, 0.014, 1.5, std(0x6e2420, 0.98), 0.2, 0.008, -0.2, 0.005);
  const rugTop = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.48), std(0xffffff, 0.98, { map: rugTex() }));
  rugTop.rotation.x = -Math.PI / 2;
  rugTop.position.y = 0.0076;
  rug.add(rugTop);

  // ---------------- desk with school things, shelf and calendar above it
  const dx = E - 0.6, dz = S - 0.4;
  shade(1.1, 0.55, dx, dz);
  B(1.12, 0.03, 0.56, pale, dx, 0.745, dz, 0.008);
  B(0.028, 0.73, 0.52, pale, dx - 0.53, 0.365, dz);
  B(0.028, 0.73, 0.52, pale, dx + 0.53, 0.365, dz);
  B(1.03, 0.36, 0.016, pale, dx, 0.55, dz + 0.24);
  B(0.36, 0.7, 0.48, pale, dx + 0.335, 0.37, dz + 0.01);
  for (const y of [0.16, 0.38, 0.6]) {
    B(0.34, 0.2, 0.016, white, dx + 0.335, y, dz - 0.238, 0.005);
    B(0.1, 0.012, 0.018, metal, dx + 0.335, y + 0.05, dz - 0.253, 0.005);
  }
  const page = std(0xfbfaf4, 0.95);
  const book = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, ry: number) => {
    const b = new THREE.Group();
    const cover = std(color, 0.6);
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new RoundedBoxGeometry(w, 0.003, d, 1, 0.0014), cover);
      c.position.y = s * (h / 2 - 0.0015);
      b.add(c);
    }
    const spine = new THREE.Mesh(new RoundedBoxGeometry(0.003, h, d, 1, 0.0014), cover);
    spine.position.x = -w / 2 + 0.0015;
    const paper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.008, h - 0.006, d - 0.008), page);
    b.add(spine, paper);
    b.position.set(x, y + h / 2, z);
    b.rotation.y = ry;
    g.add(b);
  };
  book(0.17, 0.028, 0.24, 0x2f6d4f, dx - 0.36, 0.761, dz + 0.08, 0.08);
  book(0.17, 0.022, 0.24, 0x9a3b2c, dx - 0.355, 0.79, dz + 0.085, -0.1);
  book(0.15, 0.012, 0.21, 0x2b4f8e, dx - 0.36, 0.8125, dz + 0.08, 0.2);
  // open exercise book and a pen
  const open = canvasTex(512, 360, (x) => {
    x.fillStyle = '#fbfaf4';
    x.fillRect(0, 0, 512, 360);
    x.strokeStyle = 'rgba(70,110,180,0.35)';
    for (let y = 30; y < 350; y += 18) x.strokeRect(-2, y, 516, 0.01);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(252, 0, 8, 360);
    const r = rng(77);
    x.strokeStyle = '#27407f';
    x.lineWidth = 1.7;
    for (const px of [22, 280]) for (let y = 44; y < (px < 100 ? 330 : 200); y += 18) {
      x.beginPath();
      const end = px + 120 + r() * 90;
      for (let i = px; i < end; i += 3) x.lineTo(i, y - r() * 8);
      x.stroke();
    }
  });
  const nb = B(0.3, 0.007, 0.21, page, dx - 0.02, 0.7645, dz - 0.1, 0.003);
  nb.rotation.y = 0.12;
  const nbTop = new THREE.Mesh(new THREE.PlaneGeometry(0.296, 0.206), std(0xffffff, 0.95, { map: open }));
  nbTop.rotation.set(-Math.PI / 2, 0, Math.PI);
  nbTop.position.y = 0.0039;
  nb.add(nbTop);
  const pen = cyl(0.004, 0.004, 0.14, std(0x1f3f8c, 0.35), dx + 0.07, 0.773, dz - 0.1, 10);
  pen.rotation.set(Math.PI / 2, 0, 0.7);
  put(new THREE.CylinderGeometry(0.036, 0.032, 0.095, 24, 1, true), std(0x34424f, 0.5, { side: THREE.DoubleSide }), dx - 0.13, 0.808, dz + 0.17);
  [0xd8a020, 0x1f3f8c, 0xb3141c, 0x2c7a4b].forEach((c, i) => {
    const p = cyl(0.0038, 0.0038, 0.15, std(c, 0.45), dx - 0.13 + (i - 1.5) * 0.01, 0.845, dz + 0.17 + (i % 2 ? 0.01 : -0.01), 8);
    p.rotation.set((i % 2 ? 1 : -1) * 0.1, 0, (1.5 - i) * 0.1);
  });
  // desk lamp
  const lampM = std(0xb3352a, 0.35);
  cyl(0.075, 0.08, 0.018, lampM, dx + 0.38, 0.769, dz + 0.12, 28);
  const arm = (x1: number, y1: number, x2: number, y2: number) => {
    const m = cyl(0.007, 0.007, Math.hypot(x2 - x1, y2 - y1), metal, (x1 + x2) / 2, (y1 + y2) / 2, dz + 0.12, 10);
    m.rotation.z = -Math.atan2(x2 - x1, y2 - y1);
  };
  arm(dx + 0.38, 0.775, dx + 0.45, 0.99);
  arm(dx + 0.45, 0.99, dx + 0.27, 1.13);
  put(new THREE.SphereGeometry(0.012, 12, 10), metal, dx + 0.45, 0.99, dz + 0.12);
  const head = put(new THREE.CylinderGeometry(0.028, 0.07, 0.11, 28, 1, true), std(0xb3352a, 0.35, { side: THREE.DoubleSide }), dx + 0.24, 1.1, dz + 0.12);
  head.rotation.z = -0.5;
  // shelf
  B(1.0, 0.025, 0.2, pale, dx, 1.52, S - 0.1, 0.006);
  for (const s of [-0.4, 0.4]) B(0.018, 0.12, 0.15, metal, dx + s, 1.45, S - 0.075, 0.005);
  const spines: [string, string, number, number][] = [
    ['ALGEBRA 11', '#24518f', 0.03, 0.24], ['FIZIKA', '#8f2a24', 0.034, 0.24], ['ONA TILI', '#2f7150', 0.026, 0.235], ['TARIX', '#7a5a22', 0.036, 0.24],
    ['ADABIYOT', '#5b3575', 0.04, 0.245], ['INGLIZ TILI', '#c4761f', 0.024, 0.25], ['KIMYO', '#1f6c74', 0.03, 0.24], ["O'TKAN KUNLAR", '#3a3f49', 0.038, 0.21], ['GEOMETRIYA', '#2d63a8', 0.026, 0.24],
  ];
  let sx = dx + 0.46;
  for (const [title, color, w, h] of spines) {
    const side = std(0xffffff, 0.6, { color: new THREE.Color(color) });
    // the spine faces the room (-z)
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.165), [side, side, page, page, page, std(0xffffff, 0.6, { map: spineTex(title, color) })]);
    b.position.set(sx - w / 2, 1.5325 + h / 2, S - 0.1);
    g.add(b);
    sx -= w + 0.002;
  }
  // a football cup at the free end
  const gold = std(0xd2a33a, 0.25, { metalness: 0.85 });
  B(0.075, 0.035, 0.075, mats.darkWood, dx - 0.3, 1.55, S - 0.1);
  put(turned([[0, 0], [0.026, 0], [0.024, 0.008], [0.007, 0.022], [0.006, 0.05], [0.02, 0.062], [0.042, 0.09], [0.046, 0.14], [0.042, 0.14], [0.036, 0.095], [0, 0.07]]), gold, dx - 0.3, 1.5675, S - 0.1);
  for (const s of [-1, 1]) {
    const h = put(new THREE.TorusGeometry(0.022, 0.0035, 8, 18, Math.PI), gold, dx - 0.3 + s * 0.043, 1.682, S - 0.1);
    h.rotation.z = -s * Math.PI / 2;
  }
  const cal = put(new THREE.PlaneGeometry(0.27, 0.36), std(0xffffff, 0.85, { map: calendarTex() }), dx - 0.16, 1.17, S - 0.006);
  cal.rotation.y = Math.PI;

  // ---------------- chair with today's shirt and sash
  const cx = E - 0.6, cz = S - 0.95;
  shade(0.42, 0.42, cx, cz);
  B(0.42, 0.03, 0.41, wood, cx, 0.45, cz, 0.012);
  for (const s of [-0.18, 0.18]) {
    B(0.034, 0.44, 0.034, wood, cx + s, 0.22, cz + 0.17, 0.008);
    B(0.034, 0.84, 0.034, wood, cx + s, 0.42, cz - 0.185, 0.008);
    B(0.02, 0.028, 0.33, wood, cx + s, 0.2, cz);
  }
  for (const y of [0.4, 0.6, 0.7, 0.8]) B(0.34, y === 0.4 ? 0.04 : 0.06, 0.018, wood, cx, y, cz - 0.185);
  const shirt = makeShirt();
  shirt.position.set(cx, 0.39, cz - 0.185);
  g.add(shirt);

  // ---------------- wardrobe
  const qx = -E + 0.5, qz = S - 0.3;
  shade(0.9, 0.55, qx, qz);
  B(0.86, 0.08, 0.5, wood, qx, 0.04, qz);
  B(0.9, 1.9, 0.54, pale, qx, 1.03, qz);
  B(0.95, 0.035, 0.58, wood, qx, 1.995, qz, 0.012);
  for (const s of [-1, 1]) {
    B(0.437, 1.84, 0.018, pale, qx + s * 0.2215, 1.03, qz - 0.279, 0.006);
    // framed door panels
    for (const [y, h] of [[1.42, 0.86], [0.55, 0.68]]) {
      for (const e of [-1, 1]) {
        B(0.014, h, 0.01, wood, qx + s * 0.2215 + e * 0.155, y, qz - 0.29, 0.004);
        B(0.32, 0.014, 0.01, wood, qx + s * 0.2215, y + (e * h) / 2, qz - 0.29, 0.004);
      }
    }
    B(0.012, 0.16, 0.022, metal, qx + s * 0.035, 1.05, qz - 0.3, 0.005);
  }

  // ---------------- bedroom door: the way out to school
  B(0.86, 2.02, 0.04, doorM, -0.05, 1.01, S - 0.03, 0.004);
  for (const s of [-1, 1]) B(0.07, 2.1, 0.05, white, -0.05 + s * 0.465, 1.05, S - 0.025);
  B(1.0, 0.07, 0.05, white, -0.05, 2.075, S - 0.025);
  for (const [y, h] of [[1.48, 0.8], [0.55, 0.72]]) {
    for (const e of [-1, 1]) {
      B(0.022, h, 0.014, doorM, -0.05 + e * 0.27, y, S - 0.054, 0.006);
      B(0.562, 0.022, 0.014, doorM, -0.05, y + (e * h) / 2, S - 0.054, 0.006);
    }
  }
  B(0.036, 0.15, 0.008, metal, 0.31, 1.0, S - 0.054, 0.003);
  const stem = cyl(0.009, 0.009, 0.04, metal, 0.31, 1.03, S - 0.075, 12);
  stem.rotation.x = Math.PI / 2;
  B(0.12, 0.018, 0.016, metal, 0.26, 1.03, S - 0.095, 0.007);

  // ---------------- ceiling lamp (off in the morning) and light switch
  cyl(0.05, 0.05, 0.02, white, 0, RH - 0.01, 0, 24);
  put(new THREE.SphereGeometry(0.17, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std(0xfffaf0, 0.35), 0, RH - 0.015, 0).scale.y = 0.5;
  B(0.075, 0.075, 0.012, white, 0.52, 1.05, S - 0.006, 0.004);
  B(0.03, 0.045, 0.01, white, 0.52, 1.05, S - 0.014, 0.003);

  bakeStatic(g, []);

  // low sun through the window, sky fill
  const sunL = new THREE.PointLight(0xffe2b0, 4.2, 7, 1.4);
  sunL.position.set(E - 0.35, 1.75, WZ);
  const fill = new THREE.PointLight(0xfff4e4, 2.2, 6, 1.4);
  fill.position.set(-0.3, 2.1, 0.5);
  g.add(sunL, fill);

  return {
    group: g,
    phone,
    obstacles: [
      { minX: -E, maxX: -E + 1.06, minZ: -S, maxZ: -S + 2.15 }, // bed
      { minX: -E + 1.12, maxX: -E + 1.54, minZ: -S, maxZ: -S + 0.5 }, // nightstand
      { minX: E - 1.16, maxX: E, minZ: S - 0.68, maxZ: S }, // desk
      { minX: E - 0.89, maxX: E - 0.31, minZ: S - 1.22, maxZ: S - 0.74 }, // chair and shirt
      { minX: -E, maxX: -E + 0.95, minZ: S - 0.6, maxZ: S }, // wardrobe
    ],
  };
}
