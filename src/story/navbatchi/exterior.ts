import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LC, W } from './layout';
import { makeLightPool, makeSky, makeUzFlag } from './canvasArt';
import type { ExteriorMaterials } from './corridorModule';

/**
 * The school yard and the street seen through the live module's south windows (world = M0 coordinates).
 * The corridor floor is on the 2nd storey, so the ground sits at GROUND_Y.
 * Kept within x > 0 / z < -W/2, plus a west wing that hides the neighbouring loop modules.
 * The same street serves the night (chapter 1) and the morning (chapter 2): `setDay` switches it.
 */
export const GROUND_Y = -3.6;

export interface ExteriorHandle {
  group: THREE.Group;
  setDay(day: boolean): void;
  /** A person in the yard below the windows, shown by an anomaly. */
  figure: THREE.Object3D;
}

function m(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Morning sky over Kasbi: clear blue overhead, pale at the horizon, distant hills, a few soft clouds. */
function makeDaySky(): THREE.CanvasTexture {
  const [c, ctx] = canvas(2048, 1024);
  const g = ctx.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, '#3f7fc4');
  g.addColorStop(0.3, '#6fa3d8');
  g.addColorStop(0.47, '#bcd6ec');
  g.addColorStop(0.5, '#dbe6ee');
  g.addColorStop(0.52, '#b9b8ad');
  g.addColorStop(1, '#8d8b80');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2048, 1024);
  const r = rng(77);
  ctx.fillStyle = 'rgba(150,165,180,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  let y = 495;
  for (let x = 0; x <= 2048; x += 16) {
    y = Math.max(470, Math.min(505, y + (r() - 0.5) * 9));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(2048, 512);
  ctx.fill();
  for (let k = 0; k < 34; k++) {
    const cx = r() * 2048;
    const cy = 120 + r() * 330;
    const flat = 0.35 + (cy / 512) * 0.25;
    const size = 40 + r() * 90 * (1 - cy / 700);
    for (let i = 0; i < 14; i++) {
      const bx = cx + (r() - 0.5) * size * 2.6;
      const by = cy + (r() - 0.5) * size * flat;
      const br = size * (0.35 + r() * 0.5);
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      rg.addColorStop(0, 'rgba(255,255,255,0.55)');
      rg.addColorStop(0.6, 'rgba(250,252,255,0.22)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(1, flat * 1.6);
      ctx.translate(-bx, -by);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  const sg = ctx.createRadialGradient(1500, 300, 4, 1500, 300, 220);
  sg.addColorStop(0, 'rgba(255,253,240,1)');
  sg.addColorStop(0.06, 'rgba(255,250,225,0.95)');
  sg.addColorStop(0.2, 'rgba(255,240,200,0.3)');
  sg.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(1200, 0, 600, 600);
  return tex(c);
}

/**
 * Front of a panel block: panel joints, windows with white frames and glass that shows the sky,
 * curtains, a few air conditioners, entrance doors. `lit` marks the windows that glow at night.
 */
function makePanelFacade(cols: number, rows: number, seed: number, wall: string): { map: THREE.CanvasTexture; lit: THREE.CanvasTexture } {
  const CW = 128;
  const RH = 150;
  const [c, ctx] = canvas(CW * cols, RH * rows);
  const [c2, l] = canvas(CW * cols, RH * rows);
  const r = rng(seed);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(70,60,50,${r() * 0.06})`;
    ctx.fillRect(r() * c.width, r() * c.height, 2 + r() * 4, 2 + r() * 8);
  }
  for (let i = 0; i < cols * rows; i++) {
    ctx.fillStyle = 'rgba(60,55,50,0.05)';
    ctx.fillRect((i % cols) * CW + 30 + r() * 60, Math.floor(i / cols) * RH + 110, 3, 30 + r() * 30);
  }
  l.fillStyle = '#000';
  l.fillRect(0, 0, c2.width, c2.height);
  ctx.strokeStyle = 'rgba(40,35,30,0.35)';
  ctx.lineWidth = 2;
  for (let k = 0; k <= cols; k++) {
    ctx.beginPath();
    ctx.moveTo(k * CW, 0);
    ctx.lineTo(k * CW, c.height);
    ctx.stroke();
  }
  for (let rr = 0; rr <= rows; rr++) {
    ctx.beginPath();
    ctx.moveTo(0, rr * RH);
    ctx.lineTo(c.width, rr * RH);
    ctx.stroke();
  }
  const curtains = ['#d9c9a6', '#c7a99a', '#e8e1cf', '#a9b9c2', '#d2b48c', '#f0ece2'];
  for (let rr = 0; rr < rows; rr++) {
    for (let k = 0; k < cols; k++) {
      const x = k * CW + 22;
      const y = rr * RH + 28;
      const w = 84;
      const h = 92;
      ctx.fillStyle = 'rgba(30,25,20,0.25)';
      ctx.fillRect(x - 6, y + h + 2, w + 12, 7);
      ctx.fillStyle = '#eeeeea';
      ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
      const gg = ctx.createLinearGradient(0, y, 0, y + h);
      gg.addColorStop(0, '#9db8cf');
      gg.addColorStop(0.5, '#5e7487');
      gg.addColorStop(1, '#2c3846');
      ctx.fillStyle = gg;
      ctx.fillRect(x, y, w, h);
      if (r() < 0.75) {
        ctx.fillStyle = curtains[Math.floor(r() * curtains.length)];
        ctx.globalAlpha = 0.55;
        const side = r();
        if (side < 0.4) ctx.fillRect(x, y, w * 0.32, h);
        else if (side < 0.8) {
          ctx.fillRect(x, y, w * 0.25, h);
          ctx.fillRect(x + w * 0.75, y, w * 0.25, h);
        } else ctx.fillRect(x, y, w, h * 0.45);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.15, y);
      ctx.lineTo(x + w * 0.35, y);
      ctx.lineTo(x + w * 0.1, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h * 0.6);
      ctx.fill();
      ctx.fillStyle = '#eeeeea';
      ctx.fillRect(x + w / 2 - 2, y, 4, h);
      ctx.fillRect(x, y + 26, w, 4);
      if (r() < 0.18) {
        ctx.fillStyle = '#f4f4f0';
        ctx.fillRect(x + w + 2, y + 50, 18, 26);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + w + 4, y + 54 + i * 5, 14, 1.5);
      }
      if (r() < 0.3) {
        l.fillStyle = r() < 0.5 ? '#ffc27a' : '#ffd9a0';
        l.fillRect(x, y, w, h);
        l.fillStyle = '#000';
        l.fillRect(x + w / 2 - 2, y, 4, h);
      }
    }
  }
  for (let k = 1; k < cols; k += 4) {
    const x = k * CW + 30;
    const y = (rows - 1) * RH + 40;
    ctx.fillStyle = '#5b3b26';
    ctx.fillRect(x, y, 68, RH - 40);
    ctx.fillStyle = '#3b2617';
    ctx.fillRect(x + 33, y, 3, RH - 40);
    l.fillStyle = '#000';
    l.fillRect(x - 10, y - 20, 90, RH);
  }
  return { map: tex(c), lit: tex(c2) };
}

/** A leaf cluster with transparent gaps, for tree crowns made of crossed cards. */
function makeLeaves(seed: number, hue: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  const r = rng(seed);
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 112;
    const x = 128 + Math.cos(a) * d;
    const y = 128 + Math.sin(a) * d * 0.9;
    const s = 7 + r() * 9;
    const light = 22 + r() * 26 - (d / 112) * 6;
    ctx.fillStyle = `hsl(${hue + (r() - 0.5) * 18}, ${42 + r() * 20}%, ${light}%)`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return tex(c);
}

/** Bark: dark grey-brown with vertical cracks. */
function makeBark(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 256);
  const r = rng(5);
  ctx.fillStyle = '#5a4d40';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${30 + r() * 40},${25 + r() * 30},${20 + r() * 20},${0.3 + r() * 0.4})`;
    ctx.fillRect(r() * 128, r() * 256, 1 + r() * 3, 10 + r() * 40);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildExterior(mats: ExteriorMaterials): ExteriorHandle {
  const g = new THREE.Group();
  g.name = 'navbatchi-exterior';
  const hw = W / 2;
  const cx = LC / 2;

  // the parts that change between night and morning
  const nightOnly: THREE.Object3D[] = [];
  const litMats = new Map<THREE.MeshStandardMaterial, number>();
  const sunMats = new Set<THREE.MeshStandardMaterial>();

  // ---------------- sky
  const nightSky = makeSky();
  const daySky = makeDaySky();
  // drawn first and behind everything, centred on the eye, so the camera's far plane never cuts it
  const skyMat = new THREE.MeshBasicMaterial({ map: nightSky, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.onBeforeRender = (_r, _s, cam) => {
    sky.position.set(cam.position.x, cam.position.y - 2.2, cam.position.z);
    sky.updateMatrixWorld();
  };
  g.add(sky);

  // ---------------- ground
  const tile = (w: number, d: number, t: number) => {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / t), uv.getY(i) * (d / t));
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  g.add(m(tile(110, 5, 3), mats.grass, cx + 10, GROUND_Y, -hw - 2.5));
  g.add(m(tile(110, 26, 4), mats.asphalt, cx + 10, GROUND_Y - 0.01, -hw - 18));
  // the street: verge, pavement, kerb, road, kerb, pavement, gardens across
  const ZF = -31;
  const Z_WALK1 = [-31.3, -33.8];
  const Z_ROAD = [-33.8, -41.2];
  const Z_WALK2 = [-41.2, -43.4];
  const span = 140;
  const sx = cx + 10;
  const band = (z0: number, z1: number, mat: THREE.Material, y: number, t: number) =>
    g.add(m(tile(span, Math.abs(z1 - z0), t), mat, sx, y, (z0 + z1) / 2));
  band(ZF + 0.2, Z_WALK1[0], mats.grass, GROUND_Y, 3);
  band(Z_WALK1[0], Z_WALK1[1], mats.paving, GROUND_Y + 0.12, 1.6);
  const road = new THREE.MeshStandardMaterial({ color: 0x55575a, map: mats.asphalt.map, normalMap: mats.asphalt.normalMap, roughness: 0.92 });
  band(Z_ROAD[0], Z_ROAD[1], road, GROUND_Y - 0.02, 3.5);
  band(Z_WALK2[0], Z_WALK2[1], mats.paving, GROUND_Y + 0.12, 1.6);
  band(Z_WALK2[1], -62, mats.grass, GROUND_Y + 0.02, 3);
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 0.85 });
  for (const z of Z_ROAD) g.add(m(new THREE.BoxGeometry(span, 0.16, 0.16), kerbMat, sx, GROUND_Y + 0.06, z));
  for (const z of [Z_WALK1[0], Z_WALK2[1]]) g.add(m(new THREE.BoxGeometry(span, 0.2, 0.1), kerbMat, sx, GROUND_Y + 0.08, z));
  // road markings: dashed middle line, edge lines, a zebra crossing at the school gate
  const paint = new THREE.MeshStandardMaterial({ color: 0xe9e8e1, roughness: 0.7 });
  const marks: THREE.BufferGeometry[] = [];
  const zMid = (Z_ROAD[0] + Z_ROAD[1]) / 2;
  const flat = (w: number, d: number, x: number, z: number) => {
    const p = new THREE.PlaneGeometry(w, d);
    p.rotateX(-Math.PI / 2);
    p.translate(x, GROUND_Y - 0.01, z);
    marks.push(p);
  };
  for (let x = sx - span / 2; x < sx + span / 2; x += 6) if (Math.abs(x - 42) > 3) flat(3, 0.12, x, zMid);
  for (const z of [Z_ROAD[0] - 0.3, Z_ROAD[1] + 0.3]) flat(span, 0.1, sx, z);
  for (let z = Z_ROAD[0] - 0.6; z > Z_ROAD[1] + 0.5; z -= 0.9) flat(3.2, 0.45, 42, z);
  g.add(new THREE.Mesh(mergeGeometries(marks)!, paint));

  // ---------------- school yard: court lines, hoops, flag
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xbfbfb5 });
  const lines: THREE.BufferGeometry[] = [];
  const rectLine = (x0: number, z0: number, w: number, d: number) => {
    for (const [lx, lz, lw, ld] of [
      [x0 + w / 2, z0, w, 0.08],
      [x0 + w / 2, z0 - d, w, 0.08],
      [x0, z0 - d / 2, 0.08, d],
      [x0 + w, z0 - d / 2, 0.08, d],
      [x0 + w / 2, z0 - d / 2, 0.08, d],
    ] as const) {
      const p = new THREE.PlaneGeometry(lw, ld);
      p.rotateX(-Math.PI / 2);
      p.translate(lx, GROUND_Y + 0.005, lz);
      lines.push(p);
    }
  };
  rectLine(8, -10, 18, 11);
  g.add(new THREE.Mesh(mergeGeometries(lines)!, lineMat));
  const pole = new THREE.MeshStandardMaterial({ color: 0x2f3a44, roughness: 0.5, metalness: 0.6 });
  const board = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.4 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xd2501a, roughness: 0.4, metalness: 0.5 });
  sunMats.add(board);
  for (const [x, dir] of [
    [8.6, 1],
    [25.4, -1],
  ] as const) {
    g.add(m(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 10), pole, x - dir * 0.6, GROUND_Y + 1.7, -15.5));
    g.add(m(new THREE.BoxGeometry(0.05, 1.05, 1.8), board, x, GROUND_Y + 3.3, -15.5));
    const r = m(new THREE.TorusGeometry(0.23, 0.015, 6, 20), rim, x + dir * 0.3, GROUND_Y + 3.05, -15.5);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }
  g.add(m(new THREE.CylinderGeometry(0.05, 0.07, 9, 10), pole, 30, GROUND_Y + 4.5, -6));
  const flagMat = new THREE.MeshStandardMaterial({ map: makeUzFlag(), side: THREE.DoubleSide, roughness: 0.8 });
  sunMats.add(flagMat);
  const flag = m(new THREE.PlaneGeometry(1.6, 0.8, 8, 1), flagMat, 30.85, GROUND_Y + 8.4, -6);
  const fp = flag.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.8) * 3) * 0.06 * (fp.getX(i) + 0.8));
  flag.geometry.computeVertexNormals();
  g.add(flag);

  // ---------------- trees: a trunk with branches and a crown of crossed leaf cards
  const barkMat = new THREE.MeshStandardMaterial({ map: makeBark(), roughness: 1 });
  sunMats.add(barkMat);
  const leafMats = [makeLeaves(3, 105), makeLeaves(9, 92), makeLeaves(21, 115)].map((map) => {
    const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
    sunMats.add(mat);
    return mat;
  });
  const wood: THREE.BufferGeometry[] = [];
  const crowns: THREE.BufferGeometry[][] = [[], [], []];
  const tr = rng(11);
  const up = new THREE.Vector3(0, 1, 0);
  const branch = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) => {
    const len = from.distanceTo(to);
    const c = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
    c.translate(0, len / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()));
    c.translate(from.x, from.y, from.z);
    wood.push(c);
  };
  /** kind 0: broad plane tree (chinor), 1: rounder elm, 2: tall poplar (terak) */
  const treeAt = (x: number, z: number, sc: number, kind = 0) => {
    const base = new THREE.Vector3(x, GROUND_Y, z);
    const tall = kind === 2;
    const trunkH = (tall ? 3.2 : 2.6) * sc;
    const top = base.clone().add(new THREE.Vector3((tr() - 0.5) * 0.4, trunkH, (tr() - 0.5) * 0.4));
    branch(base, top, 0.2 * sc, 0.14 * sc);
    const crownC = top.clone().add(new THREE.Vector3(0, (tall ? 3.6 : 2.1) * sc, 0));
    const nb = tall ? 4 : 5;
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + tr();
      const reach = (tall ? 0.6 : 1.6) * sc;
      const end = top.clone().add(new THREE.Vector3(Math.cos(a) * reach, (1.4 + tr() * 1.2) * sc * (tall ? 1.6 : 1), Math.sin(a) * reach));
      branch(top, end, 0.1 * sc, 0.04 * sc);
    }
    const rx = (tall ? 1.3 : kind === 1 ? 2.3 : 2.8) * sc;
    const ry = (tall ? 4.2 : kind === 1 ? 2.2 : 2.1) * sc;
    const cards = tall ? 44 : 58;
    for (let i = 0; i < cards; i++) {
      const u = tr() * Math.PI * 2;
      const v = Math.acos(2 * tr() - 1);
      const k = 0.55 + 0.45 * Math.cbrt(tr());
      const px = crownC.x + Math.sin(v) * Math.cos(u) * rx * k;
      const py = crownC.y + Math.cos(v) * ry * k;
      const pz = crownC.z + Math.sin(v) * Math.sin(u) * rx * k;
      const size = (1.5 + tr() * 0.9) * sc * (tall ? 0.85 : 1);
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateY(tr() * Math.PI);
      card.rotateX((tr() - 0.5) * 1.2);
      card.translate(px, py, pz);
      // normals point out of the crown, so it is lit as one round mass and not as flat cards
      const n = card.attributes.normal as THREE.BufferAttribute;
      const out = new THREE.Vector3(px - crownC.x, (py - crownC.y) * 0.6 + 0.4 * ry, pz - crownC.z).normalize();
      for (let j = 0; j < n.count; j++) n.setXYZ(j, out.x, out.y, out.z);
      crowns[(kind + i) % 3].push(card);
    }
  };
  for (const [x, z, sc, k] of [
    [3, -4.5, 1.05, 1],
    [2.5, -20, 1.2, 0],
    [34, -9, 1.1, 1],
    [38, -20, 1.25, 0],
    [52, -12, 1.4, 0],
    [-1, -27, 1.3, 2],
  ] as const)
    treeAt(x, z, sc, k);
  let alt = 0;
  for (let x = -6; x < 72; x += 7.5) if (Math.abs(x - 42) > 3) treeAt(x + (tr() - 0.5) * 1.5, -32.6, 1.0 + tr() * 0.25, alt++ % 2);
  for (let x = -2; x < 72; x += 9) treeAt(x + (tr() - 0.5) * 2, -44.6, 1.1 + tr() * 0.3, 0);
  for (const x of [8, 30, 58]) treeAt(x, -53, 1.3, 2);
  g.add(new THREE.Mesh(mergeGeometries(wood)!, barkMat));
  crowns.forEach((list, i) => g.add(new THREE.Mesh(mergeGeometries(list)!, leafMats[i])));

  // ---------------- school fence along the street, with the gate opening at the crossing
  const bars: THREE.BufferGeometry[] = [];
  for (let x = -2; x < 70; x += 0.18) {
    if (Math.abs(x - 42) < 2) continue;
    const b = new THREE.BoxGeometry(0.025, 1.8, 0.025);
    b.translate(x, GROUND_Y + 0.9, ZF);
    bars.push(b);
  }
  for (const [x0, x1] of [
    [-2, 40],
    [44, 70],
  ])
    for (const y of [0.15, 1.6]) {
      const r = new THREE.BoxGeometry(x1 - x0, 0.05, 0.04);
      r.translate((x0 + x1) / 2, GROUND_Y + y, ZF);
      bars.push(r);
    }
  for (let x = -2; x < 70; x += 3) {
    if (Math.abs(x - 42) < 2) continue;
    const p = new THREE.BoxGeometry(0.1, 2.1, 0.1);
    p.translate(x, GROUND_Y + 1.05, ZF);
    bars.push(p);
  }
  for (const x of [40, 44]) {
    const p = new THREE.BoxGeometry(0.35, 2.6, 0.35);
    p.translate(x, GROUND_Y + 1.3, ZF);
    bars.push(p);
  }
  g.add(new THREE.Mesh(mergeGeometries(bars)!, new THREE.MeshStandardMaterial({ color: 0x1c2a22, roughness: 0.6, metalness: 0.5 })));

  // ---------------- street lamps: lit at night, dark in the morning
  const lampHead = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, emissive: 0xffa040, emissiveIntensity: 3, roughness: 0.5 });
  const poolMat = new THREE.MeshBasicMaterial({ map: makeLightPool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const x of [2, 16, 30, 44, 58]) {
    g.add(m(new THREE.CylinderGeometry(0.06, 0.09, 6, 8), pole, x, GROUND_Y + 3, -33.5));
    g.add(m(new THREE.BoxGeometry(0.06, 0.06, 1.4), pole, x, GROUND_Y + 6, -34.1));
    g.add(m(new THREE.BoxGeometry(0.3, 0.1, 0.55), lampHead, x, GROUND_Y + 5.93, -34.7));
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, GROUND_Y + 0.03, -34.6);
    g.add(pool);
    nightOnly.push(pool);
  }

  // ---------------- across the street: panel blocks and a courtyard house (hovli) with its gate
  const blocks = [
    { x: -14, cols: 10, rows: 5, wall: '#cdbfa6' },
    { x: 17, cols: 9, rows: 4, wall: '#d8cfbe' },
    { x: 60, cols: 11, rows: 5, wall: '#c9b9a0' },
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 1 });
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0xe4ded2, roughness: 0.8 });
  const balconyGlass = new THREE.MeshStandardMaterial({ color: 0x6f8597, roughness: 0.15, metalness: 0.3 });
  sunMats.add(roofMat).add(balconyMat).add(mats.facade);
  const Z_HOUSE = -48;
  blocks.forEach((b, i) => {
    const w = b.cols * 2.7;
    const h = b.rows * 2.9 + 0.6;
    const d = 11;
    const f = makePanelFacade(b.cols, b.rows, 31 + i * 7, b.wall);
    const front = new THREE.MeshStandardMaterial({ map: f.map, emissive: 0xffffff, emissiveMap: f.lit, emissiveIntensity: 1.2, roughness: 0.85 });
    litMats.set(front, 1.2);
    sunMats.add(front);
    const side = mats.facade;
    // box faces: +x, -x, +y, -y, +z (front, towards the school), -z
    g.add(m(new THREE.BoxGeometry(w, h, d), [side, side, roofMat, roofMat, front, side], b.x, GROUND_Y + h / 2, Z_HOUSE - d / 2));
    g.add(m(new THREE.BoxGeometry(w + 0.2, 0.5, 0.25), roofMat, b.x, GROUND_Y + h + 0.25, Z_HOUSE + 0.1));
    const bal: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const br = rng(50 + i);
    for (let row = 1; row < b.rows; row++) {
      for (let col = 0; col < b.cols; col += 2) {
        const bx = b.x - w / 2 + (col + 0.5) * 2.7;
        const by = GROUND_Y + (b.rows - 1 - row) * 2.9 + 0.8;
        const bz = Z_HOUSE + 0.6;
        const slab = new THREE.BoxGeometry(2.5, 0.15, 1.2);
        slab.translate(bx, by, bz);
        const front2 = new THREE.BoxGeometry(2.5, 1.05, 0.08);
        front2.translate(bx, by + 0.6, bz + 0.56);
        bal.push(slab, front2);
        for (const ox of [-1.21, 1.21]) {
          const s2 = new THREE.BoxGeometry(0.08, 1.05, 1.2);
          s2.translate(bx + ox, by + 0.6, bz);
          bal.push(s2);
        }
        if (br() < 0.55) {
          const gl = new THREE.BoxGeometry(2.42, 1.3, 1.1);
          gl.translate(bx, by + 1.78, bz - 0.02);
          glass.push(gl);
          const lid = new THREE.BoxGeometry(2.5, 0.08, 1.25);
          lid.translate(bx, by + 2.46, bz);
          bal.push(lid);
        }
      }
    }
    if (bal.length) g.add(new THREE.Mesh(mergeGeometries(bal)!, balconyMat));
    if (glass.length) g.add(new THREE.Mesh(mergeGeometries(glass)!, balconyGlass));
    for (let col = 1; col < b.cols; col += 4) {
      const ex = b.x - w / 2 + (col + 0.5) * 2.7;
      g.add(m(new THREE.BoxGeometry(2.2, 0.12, 1.4), balconyMat, ex, GROUND_Y + 2.6, Z_HOUSE + 0.7));
    }
  });
  // a courtyard house: high wall to the street, a painted metal gate, a tin roof over the wall
  const hovliX = 38.5;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6c7ab, map: mats.facade.map, roughness: 0.95 });
  const gateMat = new THREE.MeshStandardMaterial({ color: 0x2f6f8c, roughness: 0.5, metalness: 0.4 });
  const gateTrim = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.4, metalness: 0.7 });
  const tin = new THREE.MeshStandardMaterial({ color: 0x8e3b2c, roughness: 0.55, metalness: 0.5 });
  sunMats.add(wallMat).add(gateMat).add(tin);
  const zw = Z_WALK2[1] - 0.4;
  g.add(m(new THREE.BoxGeometry(16, 2.6, 0.3), wallMat, hovliX, GROUND_Y + 1.3, zw));
  g.add(m(new THREE.BoxGeometry(3.4, 2.4, 0.08), gateMat, hovliX + 3, GROUND_Y + 1.25, zw + 0.18));
  for (const yy of [0.5, 1.25, 2.0]) g.add(m(new THREE.BoxGeometry(3.3, 0.04, 0.02), gateTrim, hovliX + 3, GROUND_Y + yy, zw + 0.23));
  g.add(m(new THREE.BoxGeometry(11, 3.2, 8), wallMat, hovliX, GROUND_Y + 1.6, zw - 6));
  const roofGeo = new THREE.CylinderGeometry(0.01, 5.2, 2.2, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(1.48, 1, 1.08);
  g.add(m(roofGeo, tin, hovliX, GROUND_Y + 4.3, zw - 6));
  // a grapevine trellis peeking over the wall
  g.add(m(new THREE.BoxGeometry(6, 0.3, 3), leafMats[1], hovliX - 3, GROUND_Y + 2.9, zw - 2));

  // ---------------- west wing of the school: hides the neighbouring loop modules
  const wing = makePanelFacade(11, 3, 5, '#cbbfa6');
  const wingMat = new THREE.MeshStandardMaterial({ map: wing.map, emissive: 0xffffff, emissiveMap: wing.lit, emissiveIntensity: 0.9, roughness: 0.9 });
  litMats.set(wingMat, 0.9);
  sunMats.add(wingMat);
  const wingH = 11;
  const east = new THREE.Mesh(new THREE.PlaneGeometry(30, wingH), wingMat);
  east.rotation.y = Math.PI / 2;
  east.position.set(0.05, GROUND_Y + wingH / 2, -hw - 15);
  g.add(east);
  g.add(m(new THREE.BoxGeometry(14, 0.4, 30.4), roofMat, -6.9, GROUND_Y + wingH + 0.2, -hw - 15));

  // The morning sun has no light of its own here (it would shine into the corridor through the walls),
  // so by day the outside surfaces carry a little of their own colour as glow; at night the lit windows glow.
  const all = new Set<THREE.MeshStandardMaterial>([...sunMats, mats.grass, mats.asphalt, mats.paving, road, kerbMat, paint, pole, rim]);
  const base = new Map([...all].map((mat) => [mat, { e: mat.emissive.clone(), map: mat.emissiveMap, i: mat.emissiveIntensity }]));

  const setDay = (day: boolean) => {
    skyMat.map = day ? daySky : nightSky;
    skyMat.needsUpdate = true;
    nightOnly.forEach((o) => (o.visible = !day));
    for (const [mat, b] of base) {
      if (day) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = mat.map ? 0.42 : 0;
        if (!mat.map) mat.emissive.setHex(0x000000);
      } else {
        mat.emissive.copy(b.e);
        mat.emissiveMap = b.map;
        mat.emissiveIntensity = litMats.get(mat) ?? b.i;
      }
      mat.needsUpdate = true;
    }
    lampHead.emissiveIntensity = day ? 0 : 3;
  };
  // someone standing in the yard below, looking up at the corridor windows (an anomaly shows them)
  const figure = new THREE.Group();
  {
    const shirt = new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.9, emissive: 0x3a3936 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.75, 6, 12), shirt);
    body.position.y = 1.2;
    body.scale.set(1, 1, 0.65);
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.7, 6, 10), dark);
    legs.position.y = 0.5;
    legs.scale.set(1, 1, 0.7);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), dark);
    head.position.y = 1.78;
    figure.add(body, legs, head);
    figure.position.set(15.8, GROUND_Y, -hw - 10.5);
    figure.visible = false;
  }
  g.add(figure);
  setDay(false);
  return { group: g, setDay, figure };
}
