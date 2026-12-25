import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Detailed procedural props for the night corridor. Each builder returns a Group whose
 * local origin sits on the floor against the wall, facing +z (the corridor side).
 * Geometries are built once and shared between the three loop modules.
 */

function norm(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(parts.map(norm), false) ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

function at<T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export interface PropMaterials {
  whitePlastic: THREE.MeshStandardMaterial;
  greyPlastic: THREE.MeshStandardMaterial;
  darkPlastic: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  bottle: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  tapRed: THREE.MeshStandardMaterial;
  tapBlue: THREE.MeshStandardMaterial;
  ledGreen: THREE.MeshStandardMaterial;
  radiator: THREE.MeshStandardMaterial;
  pipe: THREE.MeshStandardMaterial;
  cabinetRed: THREE.MeshStandardMaterial;
  cabinetGlass: THREE.MeshStandardMaterial;
  hose: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  pvc: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  lockerBlue: THREE.MeshStandardMaterial;
  exitSign: THREE.MeshStandardMaterial;
}

export function createPropMaterials(): PropMaterials {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return {
    whitePlastic: std({ color: 0xeeeeea, roughness: 0.35 }),
    greyPlastic: std({ color: 0x9da3a8, roughness: 0.45 }),
    darkPlastic: std({ color: 0x24282d, roughness: 0.5 }),
    chrome: std({ color: 0xd8dde2, roughness: 0.15, metalness: 1 }),
    bottle: std({ color: 0x9fd0f5, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false }),
    water: std({ color: 0x3f8fd6, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }),
    tapRed: std({ color: 0xc0281f, roughness: 0.35 }),
    tapBlue: std({ color: 0x1f5fc0, roughness: 0.35 }),
    ledGreen: std({ color: 0x113311, emissive: 0x39ff5a, emissiveIntensity: 2 }),
    radiator: std({ color: 0xe9e7e0, roughness: 0.38, metalness: 0.2 }),
    pipe: std({ color: 0xdedbd2, roughness: 0.4, metalness: 0.3 }),
    cabinetRed: std({ color: 0xb3201a, roughness: 0.4, metalness: 0.2 }),
    cabinetGlass: std({ color: 0xbcd6e8, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
    hose: std({ color: 0x151515, roughness: 0.6 }),
    brass: std({ color: 0xc9a24a, roughness: 0.3, metalness: 1 }),
    terracotta: std({ color: 0xa4552f, roughness: 0.8 }),
    soil: std({ color: 0x2b1d14, roughness: 1 }),
    leaf: std({ color: 0x3d6b2c, roughness: 0.55, side: THREE.DoubleSide }),
    pvc: std({ color: 0xf1f1ee, roughness: 0.35 }),
    windowGlass: std({ color: 0x8fb0c8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false }),
    lockerBlue: std({ color: 0x2f5d8a, roughness: 0.45, metalness: 0.35 }),
    exitSign: std({ color: 0x0b3d1a, emissive: 0x23d164, emissiveIntensity: 1.6 }),
  };
}

// ------------------------------------------------------------------ water cooler
export interface CoolerParts {
  group: THREE.Group;
  waterLevel: THREE.Mesh;
}

let coolerGeo: { body: THREE.BufferGeometry; niche: THREE.BufferGeometry; tray: THREE.BufferGeometry; bottle: THREE.BufferGeometry; water: THREE.BufferGeometry; red: THREE.BufferGeometry; blue: THREE.BufferGeometry; chrome: THREE.BufferGeometry; led: THREE.BufferGeometry; cups: THREE.BufferGeometry } | null = null;

function buildCoolerGeo() {
  const body = merge([
    at(new RoundedBoxGeometry(0.32, 0.98, 0.33, 3, 0.03), 0, 0.49, 0),
    at(new RoundedBoxGeometry(0.3, 0.06, 0.31, 2, 0.02), 0, 0.99, 0), // top collar
    at(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 20), 0, 1.04, 0), // bottle seat
  ]);
  // dark recessed dispensing niche + vent slots
  const niche = merge([
    at(new THREE.BoxGeometry(0.22, 0.26, 0.012), 0, 0.68, 0.162),
    ...Array.from({ length: 6 }, (_, i) => at(new THREE.BoxGeometry(0.18, 0.008, 0.006), 0, 0.12 + i * 0.03, 0.166)),
  ]);
  // drip tray with grille bars
  const tray = merge([
    at(new THREE.BoxGeometry(0.2, 0.02, 0.07), 0, 0.565, 0.175),
    ...Array.from({ length: 7 }, (_, i) => at(new THREE.BoxGeometry(0.006, 0.006, 0.06), -0.075 + i * 0.025, 0.58, 0.175)),
  ]);
  // 19 L bottle: lathe with shoulder, neck and two ribs
  const p: THREE.Vector2[] = [];
  const pushArc = (pts: [number, number][]) => pts.forEach(([r, y]) => p.push(new THREE.Vector2(r, y)));
  pushArc([
    [0.0, 1.03],
    [0.03, 1.03],
    [0.03, 1.07],
    [0.05, 1.1],
    [0.13, 1.16],
    [0.138, 1.2],
    [0.138, 1.27],
    [0.13, 1.285],
    [0.138, 1.3],
    [0.138, 1.38],
    [0.13, 1.395],
    [0.138, 1.41],
    [0.138, 1.47],
    [0.12, 1.52],
    [0.0, 1.535],
  ]);
  const bottle = new THREE.LatheGeometry(p, 28);
  const water = new THREE.CylinderGeometry(0.128, 0.128, 1, 24);
  water.translate(0, 0.5, 0); // scale.y sets the level
  const red = merge([at(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), -0.05, 0.74, 0.18, Math.PI / 2), at(new RoundedBoxGeometry(0.04, 0.05, 0.02, 2, 0.006), -0.05, 0.775, 0.2)]);
  const blue = merge([at(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), 0.05, 0.74, 0.18, Math.PI / 2), at(new RoundedBoxGeometry(0.04, 0.05, 0.02, 2, 0.006), 0.05, 0.775, 0.2)]);
  const chrome = merge([at(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), -0.05, 0.712, 0.2), at(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), 0.05, 0.712, 0.2)]);
  const led = merge([at(new THREE.SphereGeometry(0.006, 8, 6), 0, 0.88, 0.166)]);
  // cup tube on the side
  const cups = merge([at(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 16, 1, true), 0.2, 0.7, 0.06), at(new THREE.CylinderGeometry(0.042, 0.035, 0.03, 16), 0.2, 0.52, 0.06)]);
  coolerGeo = { body, niche, tray, bottle, water, red, blue, chrome, led, cups };
}

export function buildWaterCooler(m: PropMaterials): CoolerParts {
  if (!coolerGeo) buildCoolerGeo();
  const g = coolerGeo!;
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(g.body, m.whitePlastic),
    new THREE.Mesh(g.niche, m.darkPlastic),
    new THREE.Mesh(g.tray, m.greyPlastic),
    new THREE.Mesh(g.red, m.tapRed),
    new THREE.Mesh(g.blue, m.tapBlue),
    new THREE.Mesh(g.chrome, m.chrome),
    new THREE.Mesh(g.led, m.ledGreen),
    new THREE.Mesh(g.cups, m.bottle),
  );
  const waterLevel = new THREE.Mesh(g.water, m.water);
  waterLevel.position.y = 1.16;
  waterLevel.scale.y = 0.18;
  waterLevel.renderOrder = 1;
  const bottle = new THREE.Mesh(g.bottle, m.bottle);
  bottle.renderOrder = 2;
  group.add(waterLevel, bottle);
  return { group, waterLevel };
}

// ------------------------------------------------------------------ radiator
let radiatorGeo: { body: THREE.BufferGeometry; pipe: THREE.BufferGeometry; valve: THREE.BufferGeometry } | null = null;

export function buildRadiator(m: PropMaterials, sections = 10): THREE.Group {
  if (!radiatorGeo) {
    const parts: THREE.BufferGeometry[] = [];
    const pitch = 0.08;
    const w = sections * pitch;
    for (let i = 0; i < sections; i++) {
      const x = -w / 2 + pitch / 2 + i * pitch;
      // cast-iron style section: two rounded columns joined at top and bottom
      for (const dz of [-0.025, 0.025]) parts.push(at(new THREE.CapsuleGeometry(0.017, 0.46, 4, 10), x, 0.42, dz));
      parts.push(at(new RoundedBoxGeometry(0.06, 0.07, 0.085, 2, 0.02), x, 0.66, 0));
      parts.push(at(new RoundedBoxGeometry(0.06, 0.07, 0.085, 2, 0.02), x, 0.18, 0));
      parts.push(at(new THREE.BoxGeometry(0.012, 0.4, 0.05), x, 0.42, 0)); // web
    }
    const body = merge(parts);
    const pipe = merge([
      at(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10), -w / 2 - 0.06, 0.08, -0.01),
      at(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 10), -w / 2 - 0.025, 0.18, -0.01, 0, 0, Math.PI / 2),
      at(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 10), w / 2 + 0.06, 0.33, -0.01),
      at(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 10), w / 2 + 0.025, 0.66, -0.01, 0, 0, Math.PI / 2),
      // wall brackets
      at(new THREE.BoxGeometry(0.02, 0.04, 0.06), -w / 4, 0.62, -0.05),
      at(new THREE.BoxGeometry(0.02, 0.04, 0.06), w / 4, 0.62, -0.05),
    ]);
    const valve = merge([
      at(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 12), w / 2 + 0.06, 0.72, -0.01),
      at(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10), w / 2 + 0.06, 0.76, -0.01),
    ]);
    radiatorGeo = { body, pipe, valve };
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(radiatorGeo.body, m.radiator), new THREE.Mesh(radiatorGeo.pipe, m.pipe), new THREE.Mesh(radiatorGeo.valve, m.whitePlastic));
  g.children.forEach((c) => (c.position.z = 0.09));
  return g;
}

// ------------------------------------------------------------------ fire cabinet + extinguisher
export interface FireCabinetParts {
  group: THREE.Group;
  /** Tank material so an anomaly can recolour it. */
  tank: THREE.MeshStandardMaterial;
}

let cabGeo: { box: THREE.BufferGeometry; frame: THREE.BufferGeometry; glass: THREE.BufferGeometry; tank: THREE.BufferGeometry; parts: THREE.BufferGeometry; hose: THREE.BufferGeometry; brass: THREE.BufferGeometry; latch: THREE.BufferGeometry } | null = null;

export function buildFireCabinet(m: PropMaterials): FireCabinetParts {
  if (!cabGeo) {
    const y0 = 0.72;
    const h = 0.76;
    const w = 0.42;
    const d = 0.22;
    const box = merge([
      at(new THREE.BoxGeometry(w, h, 0.02), 0, y0 + h / 2, 0.01),
      at(new THREE.BoxGeometry(0.025, h, d), -w / 2 + 0.0125, y0 + h / 2, d / 2),
      at(new THREE.BoxGeometry(0.025, h, d), w / 2 - 0.0125, y0 + h / 2, d / 2),
      at(new THREE.BoxGeometry(w, 0.025, d), 0, y0 + h - 0.0125, d / 2),
      at(new THREE.BoxGeometry(w, 0.025, d), 0, y0 + 0.0125, d / 2),
    ]);
    const frame = merge([
      at(new THREE.BoxGeometry(w, 0.07, 0.02), 0, y0 + h - 0.035, d + 0.01),
      at(new THREE.BoxGeometry(w, 0.07, 0.02), 0, y0 + 0.035, d + 0.01),
      at(new THREE.BoxGeometry(0.06, h - 0.14, 0.02), -w / 2 + 0.03, y0 + h / 2, d + 0.01),
      at(new THREE.BoxGeometry(0.06, h - 0.14, 0.02), w / 2 - 0.03, y0 + h / 2, d + 0.01),
    ]);
    const glass = at(new THREE.PlaneGeometry(w - 0.12, h - 0.14), 0, y0 + h / 2, d + 0.012);
    const pts = [
      [0.0, 0.026],
      [0.07, 0.026],
      [0.073, 0.05],
      [0.073, 0.45],
      [0.062, 0.495],
      [0.028, 0.528],
      [0.02, 0.555],
      [0.0, 0.555],
    ].map(([r, y]) => new THREE.Vector2(r, y0 + y));
    const tank = at(new THREE.LatheGeometry(pts, 24), 0, 0, d / 2);
    const parts = merge([
      at(new THREE.BoxGeometry(0.11, 0.014, 0.022), 0.045, y0 + 0.625, d / 2),
      at(new THREE.BoxGeometry(0.1, 0.012, 0.02), 0.04, y0 + 0.6, d / 2, 0, 0, -0.15),
      at(new THREE.CylinderGeometry(0.014, 0.024, 0.07, 10), -0.105, y0 + 0.255, d * 0.52),
      at(new THREE.BoxGeometry(0.16, 0.024, 0.08), 0, y0 + 0.34, 0.055), // cradle
    ]);
    const hose = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, y0 + 0.585, d / 2),
        new THREE.Vector3(-0.095, y0 + 0.535, d / 2),
        new THREE.Vector3(-0.105, y0 + 0.29, d * 0.52),
      ]),
      10,
      0.01,
      8,
      false,
    );
    const brass = merge([
      at(new THREE.CylinderGeometry(0.018, 0.022, 0.075, 12), 0, y0 + 0.585, d / 2),
      at(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 14), 0.035, y0 + 0.57, d / 2 + 0.02, Math.PI / 2),
    ]);
    const latch = at(new THREE.BoxGeometry(0.018, 0.075, 0.02), w / 2 - 0.03, y0 + h / 2, d + 0.025);
    cabGeo = { box, frame, glass, tank, parts, hose, brass, latch };
  }
  const g = cabGeo;
  const tankMat = m.cabinetRed.clone();
  tankMat.metalness = 0.3;
  tankMat.roughness = 0.3;
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(g.box, m.cabinetRed),
    new THREE.Mesh(g.frame, m.cabinetRed),
    new THREE.Mesh(g.tank, tankMat),
    new THREE.Mesh(g.parts, m.darkPlastic),
    new THREE.Mesh(g.hose, m.hose),
    new THREE.Mesh(g.brass, m.brass),
    new THREE.Mesh(g.latch, m.chrome),
  );
  const glass = new THREE.Mesh(g.glass, m.cabinetGlass);
  glass.renderOrder = 2;
  group.add(glass);
  return { group, tank: tankMat };
}

// ------------------------------------------------------------------ potted snake plant
let plantGeo: { pot: THREE.BufferGeometry; soil: THREE.BufferGeometry; leaves: THREE.BufferGeometry } | null = null;

export function buildPlant(m: PropMaterials): THREE.Group {
  if (!plantGeo) {
    const potPts = [
      [0.0, 0.0],
      [0.13, 0.0],
      [0.15, 0.02],
      [0.19, 0.36],
      [0.21, 0.37],
      [0.21, 0.42],
      [0.19, 0.42],
      [0.18, 0.38],
      [0.0, 0.38],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const pot = new THREE.LatheGeometry(potPts, 28);
    const soil = at(new THREE.CircleGeometry(0.18, 24), 0, 0.39, 0, -Math.PI / 2);
    // sansevieria leaves: tapered, slightly bent blades
    const leafParts: THREE.BufferGeometry[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) {
      const h = 0.55 + rnd() * 0.45;
      const w = 0.045 + rnd() * 0.025;
      const seg = 6;
      const geo = new THREE.PlaneGeometry(w, h, 1, seg);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const bend = 0.08 + rnd() * 0.12;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v) + h / 2; // 0..h
        const t = y / h;
        pos.setX(v, pos.getX(v) * (1 - t * 0.85)); // taper to a point
        pos.setZ(v, bend * t * t); // bend outward
        pos.setY(v, y);
      }
      geo.computeVertexNormals();
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.4;
      const r = 0.03 + rnd() * 0.09;
      geo.rotateY(a);
      geo.translate(Math.sin(a) * r, 0.38, Math.cos(a) * r);
      leafParts.push(geo);
    }
    plantGeo = { pot, soil, leaves: merge(leafParts) };
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(plantGeo.pot, m.terracotta), new THREE.Mesh(plantGeo.soil, m.soil), new THREE.Mesh(plantGeo.leaves, m.leaf));
  return g;
}

// ------------------------------------------------------------------ PVC window (frame, sashes, handles, sill)
let winGeo: { frame: THREE.BufferGeometry; handles: THREE.BufferGeometry; glass: THREE.BufferGeometry } | null = null;

/** Window that fills an opening w x h whose bottom sits at y0; wall interior face at z=0, wall depth d (towards -z). */
export function buildPvcWindow(m: PropMaterials, w: number, h: number, y0: number, d: number): { group: THREE.Group; glass: THREE.Mesh } {
  if (!winGeo) {
    const f = 0.06; // frame profile
    const zF = -d * 0.45; // frame sits inside the opening
    const parts: THREE.BufferGeometry[] = [
      at(new THREE.BoxGeometry(w, f, 0.07), 0, y0 + f / 2, zF),
      at(new THREE.BoxGeometry(w, f, 0.07), 0, y0 + h - f / 2, zF),
      at(new THREE.BoxGeometry(f, h, 0.07), -w / 2 + f / 2, y0 + h / 2, zF),
      at(new THREE.BoxGeometry(f, h, 0.07), w / 2 - f / 2, y0 + h / 2, zF),
      at(new THREE.BoxGeometry(0.07, h, 0.075), 0, y0 + h / 2, zF), // mullion
    ];
    // two sashes with their own profile
    for (const s of [-1, 1]) {
      const cx = s * w / 4;
      const sw = w / 2 - f * 1.4;
      const sh = h - f * 2.4;
      parts.push(
        at(new THREE.BoxGeometry(sw, 0.05, 0.06), cx, y0 + f * 1.2 + 0.025, zF + 0.012),
        at(new THREE.BoxGeometry(sw, 0.05, 0.06), cx, y0 + h - f * 1.2 - 0.025, zF + 0.012),
        at(new THREE.BoxGeometry(0.05, sh, 0.06), cx - sw / 2 + 0.025, y0 + h / 2, zF + 0.012),
        at(new THREE.BoxGeometry(0.05, sh, 0.06), cx + sw / 2 - 0.025, y0 + h / 2, zF + 0.012),
      );
    }
    // interior sill (podokonnik) and reveal
    parts.push(at(new RoundedBoxGeometry(w + 0.16, 0.03, d * 0.55 + 0.12, 2, 0.01), 0, y0 - 0.015, -d * 0.275 + 0.06));
    const handles: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const hx = s * (f * 1.4 + 0.03);
      handles.push(
        at(new RoundedBoxGeometry(0.03, 0.07, 0.012, 2, 0.005), hx, y0 + h / 2, zF + 0.05),
        at(new RoundedBoxGeometry(0.018, 0.11, 0.018, 2, 0.008), hx, y0 + h / 2 - 0.05, zF + 0.065),
      );
    }
    const glass = new THREE.PlaneGeometry(w - f * 2, h - f * 2);
    glass.translate(0, y0 + h / 2, zF);
    winGeo = { frame: merge(parts), handles: merge(handles), glass };
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(winGeo.frame, m.pvc), new THREE.Mesh(winGeo.handles, m.whitePlastic));
  const glass = new THREE.Mesh(winGeo.glass, m.windowGlass);
  glass.renderOrder = 3;
  group.add(glass);
  return { group, glass };
}

// ------------------------------------------------------------------ locker bank
let lockerGeo: { body: THREE.BufferGeometry; vents: THREE.BufferGeometry; handles: THREE.BufferGeometry } | null = null;

export function buildLockers(m: PropMaterials, cols = 6): THREE.Group {
  if (!lockerGeo) {
    const cw = 0.4;
    const ch = 0.9;
    const w = cols * cw;
    const body: THREE.BufferGeometry[] = [at(new THREE.BoxGeometry(w, 1.84, 0.42), 0, 0.97, 0.21), at(new THREE.BoxGeometry(w + 0.02, 0.08, 0.44), 0, 0.04, 0.22)];
    const vents: THREE.BufferGeometry[] = [];
    const handles: THREE.BufferGeometry[] = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        const x = -w / 2 + cw / 2 + c * cw;
        const y = 0.1 + ch / 2 + r * (ch + 0.02);
        body.push(at(new THREE.BoxGeometry(cw - 0.02, ch - 0.02, 0.015), x, y, 0.428));
        for (let v = 0; v < 5; v++) vents.push(at(new THREE.BoxGeometry(0.2, 0.008, 0.006), x, y + ch / 2 - 0.1 - v * 0.022, 0.437));
        handles.push(at(new RoundedBoxGeometry(0.03, 0.09, 0.02, 2, 0.008), x + cw / 2 - 0.06, y, 0.442));
        handles.push(at(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 10), x + cw / 2 - 0.06, y - 0.08, 0.44, Math.PI / 2));
      }
    }
    lockerGeo = { body: merge(body), vents: merge(vents), handles: merge(handles) };
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(lockerGeo.body, m.lockerBlue), new THREE.Mesh(lockerGeo.vents, m.darkPlastic), new THREE.Mesh(lockerGeo.handles, m.chrome));
  return g;
}

// ------------------------------------------------------------------ small wall details
export function buildLightSwitch(m: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(at(new RoundedBoxGeometry(0.085, 0.085, 0.012, 2, 0.006), 0, 0, 0.006), m.whitePlastic));
  g.add(new THREE.Mesh(at(new RoundedBoxGeometry(0.04, 0.05, 0.01, 2, 0.004), 0, 0, 0.014), m.pvc));
  return g;
}

export function buildCctv(m: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(at(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 20), 0, -0.015, 0), m.whitePlastic));
  g.add(new THREE.Mesh(at(new THREE.SphereGeometry(0.065, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, -0.03, 0), m.darkPlastic));
  return g;
}

/** Ceiling-hung green exit box with a running-man pictogram. */
export function buildExitSign(m: PropMaterials, face: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.16, 0.06, 2, 0.01), m.whitePlastic));
  const faceMat = new THREE.MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 1.4 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.13), faceMat);
    p.position.z = s * 0.031;
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  g.add(new THREE.Mesh(at(new THREE.CylinderGeometry(0.006, 0.006, 0.25, 6), 0, 0.2, 0), m.chrome));
  return g;
}
