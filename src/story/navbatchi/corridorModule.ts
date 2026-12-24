import * as THREE from 'three';
import { DOOR_X, H, HP, LC, LIGHT_X, W, WINDOW_X } from './layout';
import {
  makeClockFace,
  makeCounterSign,
  makeNightWindow,
  makePaper,
  makePrints,
  makeRoomPlate,
  makeRulesPoster,
} from './canvasArt';

export interface SharedMaterials {
  floor: THREE.MeshStandardMaterial;
  wallUpper: THREE.MeshStandardMaterial;
  wallLower: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  skirting: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  radiator: THREE.MeshStandardMaterial;
  doorGlass: THREE.MeshStandardMaterial;
  cork: THREE.MeshStandardMaterial;
  plastic: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  plant: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  nightGlass: THREE.MeshBasicMaterial;
  dayGlass: THREE.MeshBasicMaterial;
  rules: THREE.MeshStandardMaterial;
  shoePrints: THREE.MeshStandardMaterial;
  handPrints: THREE.MeshStandardMaterial;
  scaryPaper: THREE.MeshStandardMaterial;
  papers: THREE.MeshStandardMaterial[];
  clockFace: THREE.MeshStandardMaterial;
  portrait: THREE.MeshStandardMaterial;
  figure: THREE.MeshStandardMaterial;
  silhouette: THREE.MeshStandardMaterial;
}

const loader = new THREE.TextureLoader();

function pbrSet(name: string, colorHex: number, roughScale = 1, normalScale = 1): THREE.MeshStandardMaterial {
  const base = `/textures/${name}/`;
  const map = loader.load(`${base}albedo_1k.webp`);
  map.colorSpace = THREE.SRGBColorSpace;
  const normal = loader.load(`${base}normal_1k.webp`);
  const rough = loader.load(`${base}roughness_1k.webp`);
  const ao = loader.load(`${base}ao_1k.webp`);
  for (const t of [map, normal, rough, ao]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    map,
    normalMap: normal,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: rough,
    roughness: roughScale,
    aoMap: ao,
    aoMapIntensity: 0.8,
  });
}

export function createSharedMaterials(): SharedMaterials {
  const portraitTex = loader.load('/faces/navoiy-test/face.webp');
  portraitTex.colorSpace = THREE.SRGBColorSpace;
  return {
    floor: pbrSet('terrazzo', 0xd8d2c6, 0.75, 0.6),
    wallUpper: pbrSet('plaster', 0xe6e1d4, 1.0, 0.5),
    wallLower: pbrSet('plaster', 0x5b8a86, 0.55, 0.35),
    ceiling: pbrSet('ceiling', 0xe9e7e0, 1.0, 0.6),
    wood: pbrSet('laminate', 0x8a5a36, 0.7, 0.5),
    darkWood: pbrSet('laminate', 0x4a2e1c, 0.6, 0.5),
    frame: new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.6 }),
    skirting: new THREE.MeshStandardMaterial({ color: 0x2f3b3a, roughness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.85 }),
    radiator: new THREE.MeshStandardMaterial({ color: 0xece9e1, roughness: 0.45 }),
    doorGlass: new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.08, metalness: 0.2 }),
    cork: new THREE.MeshStandardMaterial({ color: 0x9c7448, roughness: 0.95 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.4 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6a2c, roughness: 0.8 }),
    water: new THREE.MeshPhysicalMaterial({
      color: 0x7fb6e0,
      roughness: 0.05,
      transmission: 0.6,
      transparent: true,
      opacity: 0.55,
    }),
    nightGlass: new THREE.MeshBasicMaterial({ map: makeNightWindow(false) }),
    dayGlass: new THREE.MeshBasicMaterial({ map: makeNightWindow(true) }),
    rules: new THREE.MeshStandardMaterial({ map: makeRulesPoster(), roughness: 0.9 }),
    shoePrints: new THREE.MeshStandardMaterial({
      map: makePrints('shoe'),
      transparent: true,
      depthWrite: false,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    handPrints: new THREE.MeshStandardMaterial({
      map: makePrints('hand'),
      transparent: true,
      depthWrite: false,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    scaryPaper: new THREE.MeshStandardMaterial({ map: makePaper(0, true), roughness: 0.9 }),
    papers: [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial({ map: makePaper(i + 1), roughness: 0.9 })),
    clockFace: new THREE.MeshStandardMaterial({ map: makeClockFace(), roughness: 0.5 }),
    portrait: new THREE.MeshStandardMaterial({ map: portraitTex, roughness: 0.7 }),
    figure: new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 1 }),
    silhouette: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 }),
  };
}

/** Plane whose UVs repeat every `tile` metres so shared textures keep their real scale. */
function tiledPlane(w: number, h: number, tile: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (h / tile));
  return g;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export interface DoorHandle {
  pivot: THREE.Group;
  plate: { set: (num: string) => void };
  number: string;
  window: THREE.Mesh;
}

export interface ModuleHandle {
  group: THREE.Group;
  /** Per-module light panel materials (one per fixture). */
  lightPanels: THREE.MeshStandardMaterial[];
  doors: DoorHandle[];
  extraDoor: THREE.Group;
  clockHands: { hour: THREE.Object3D; minute: THREE.Object3D; second: THREE.Object3D };
  portrait: THREE.Group;
  bench: THREE.Group;
  cooler: { group: THREE.Group; waterLevel: THREE.Mesh; puddle: THREE.Mesh };
  extinguisherBody: THREE.MeshStandardMaterial;
  boardPapers: THREE.Mesh[];
  windows: THREE.Mesh[];
  footprints: THREE.Group;
  handprints: THREE.Group;
  figure: THREE.Group;
  doorShadow: THREE.Mesh;
  bin: THREE.Group;
  signA: { set: (n: number | 'exit') => void };
  signB: { set: (n: number | 'exit') => void };
  /** Obstacles in module-local XZ (min/max) for collision. */
  obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
}

/**
 * One loop module: start bend, corridor, end bend, end passage. Module-local frame:
 * corridor runs x 0..LC, z -W/2..W/2. See layout.ts.
 */
export function buildModule(mats: SharedMaterials): ModuleHandle {
  const group = new THREE.Group();
  const hw = W / 2;
  const obstacles: ModuleHandle['obstacles'] = [];

  // ---------- floors and ceilings ----------
  const addFloorCeil = (x0: number, x1: number, z0: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const f = new THREE.Mesh(tiledPlane(w, d, 2.4), mats.floor);
    f.rotation.x = -Math.PI / 2;
    f.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    f.receiveShadow = true;
    group.add(f);
    const c = new THREE.Mesh(tiledPlane(w, d, 1.2), mats.ceiling);
    c.rotation.x = Math.PI / 2;
    c.position.set((x0 + x1) / 2, H, (z0 + z1) / 2);
    group.add(c);
  };
  addFloorCeil(-W, LC + W, -hw, hw); // bends + corridor
  addFloorCeil(LC, LC + W, hw, HP - hw); // end passage straight

  // ---------- walls ----------
  const PANEL = 1.25;
  /** Wall segment from a to b; interior is on the left when walking a->b... we pass the normal explicitly. */
  const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    const rotY = Math.atan2(nx, nz);
    const lower = new THREE.Mesh(tiledPlane(len, PANEL, 2.5), mats.wallLower);
    lower.position.set(cx, PANEL / 2, cz);
    lower.rotation.y = rotY;
    const upper = new THREE.Mesh(tiledPlane(len, H - PANEL, 2.5), mats.wallUpper);
    upper.position.set(cx, PANEL + (H - PANEL) / 2, cz);
    upper.rotation.y = rotY;
    group.add(lower, upper);
    // divider strip and skirting
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.02), mats.skirting);
    strip.position.set(cx + nx * 0.01, PANEL, cz + nz * 0.01);
    strip.rotation.y = rotY;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.02), mats.skirting);
    skirt.position.set(cx + nx * 0.01, 0.05, cz + nz * 0.01);
    skirt.rotation.y = rotY;
    group.add(strip, skirt);
  };
  // start bend B0
  wall(-W, -hw, -W, hw, 1, 0); // west
  wall(-W, hw, 0, hw, 0, -1); // north (sign A)
  // corridor
  wall(0, hw, LC, hw, 0, -1); // north: classroom doors
  wall(0, -hw, LC, -hw, 0, 1); // south: windows
  // end bend B1
  wall(LC + W, -hw, LC + W, hw, -1, 0); // east
  wall(LC, -hw, LC + W, -hw, 0, 1); // south (sign B)
  // end passage S1
  wall(LC, hw, LC, HP - hw, 1, 0); // west side of passage
  wall(LC + W, hw, LC + W, HP - hw, -1, 0); // east side

  // ---------- doorway portals at both corridor ends (point-symmetric) ----------
  const portal = (x: number) => {
    const jambN = box(0.18, H, 0.35, mats.frame, x, H / 2, hw - 0.17);
    const jambS = box(0.18, H, 0.35, mats.frame, x, H / 2, -hw + 0.17);
    const header = box(0.18, 0.5, W, mats.frame, x, H - 0.25, 0);
    group.add(jambN, jambS, header);
  };
  portal(0.1);
  portal(LC - 0.1);

  // ---------- light fixtures ----------
  const lightPanels: THREE.MeshStandardMaterial[] = [];
  const addFixture = (x: number, z: number, alongX: boolean) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf2f6ff,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    });
    lightPanels.push(mat);
    const housing = box(alongX ? 1.3 : 0.34, 0.07, alongX ? 0.34 : 1.3, mats.plastic, x, H - 0.04, z);
    const tube = box(alongX ? 1.2 : 0.26, 0.02, alongX ? 0.26 : 1.2, mat, x, H - 0.085, z);
    group.add(housing, tube);
  };
  for (const x of LIGHT_X) addFixture(x, 0, true);
  addFixture(LC + W / 2, HP / 2, false); // passage light (start passage gets it from the previous module)

  // ---------- classroom doors on the north wall ----------
  const doors: DoorHandle[] = [];
  const makeDoor = (x: number, num: string): DoorHandle => {
    const z = hw;
    const frameL = box(0.08, 2.2, 0.1, mats.frame, x - 0.54, 1.1, z - 0.03);
    const frameR = box(0.08, 2.2, 0.1, mats.frame, x + 0.54, 1.1, z - 0.03);
    const frameT = box(1.16, 0.08, 0.1, mats.frame, x, 2.2, z - 0.03);
    group.add(frameL, frameR, frameT);
    const pivot = new THREE.Group();
    pivot.position.set(x - 0.5, 0, z - 0.04);
    const leaf = box(1.0, 2.14, 0.05, mats.wood, 0.5, 1.07, 0);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.5), mats.doorGlass);
    win.position.set(0.5, 1.6, -0.027);
    win.rotation.y = Math.PI;
    const handle = box(0.14, 0.03, 0.05, mats.metal, 0.86, 1.02, -0.05);
    pivot.add(leaf, win, handle);
    // dark void behind the door when it opens
    const voidM = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.14), mats.figure);
    voidM.position.set(x, 1.07, z + 0.02);
    voidM.rotation.y = Math.PI;
    group.add(pivot, voidM);
    const plate = makeRoomPlate();
    plate.set(num);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.16),
      new THREE.MeshStandardMaterial({ map: plate.texture, roughness: 0.4 }),
    );
    plateMesh.position.set(x + 0.8, 1.75, z - 0.012);
    plateMesh.rotation.y = Math.PI;
    group.add(plateMesh);
    obstacles.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.08, maxZ: z + 1 });
    return { pivot, plate, number: num, window: win };
  };
  DOOR_X.forEach((x, i) => doors.push(makeDoor(x, String(201 + i))));

  // extra door (anomaly): sits between door 3 and 4, hidden by default
  const extraDoor = new THREE.Group();
  {
    const x = (DOOR_X[2] + DOOR_X[3]) / 2;
    const z = hw;
    extraDoor.add(
      box(0.08, 2.2, 0.1, mats.frame, x - 0.54, 1.1, z - 0.03),
      box(0.08, 2.2, 0.1, mats.frame, x + 0.54, 1.1, z - 0.03),
      box(1.16, 0.08, 0.1, mats.frame, x, 2.2, z - 0.03),
      box(1.0, 2.14, 0.05, mats.darkWood, x, 1.07, z - 0.04),
    );
    extraDoor.visible = false;
    group.add(extraDoor);
  }

  // shadow figure behind the glass of door 204 (anomaly)
  const doorShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), mats.figure);
  doorShadow.position.set(DOOR_X[3], 1.62, hw - 0.072);
  doorShadow.rotation.y = Math.PI;
  doorShadow.visible = false;
  group.add(doorShadow);

  // ---------- windows on the south wall ----------
  const windows: THREE.Mesh[] = [];
  for (const x of WINDOW_X) {
    const z = -hw;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.3), mats.nightGlass);
    glass.position.set(x, 1.95, z + 0.015);
    windows.push(glass);
    group.add(glass);
    // frame
    group.add(
      box(1.86, 0.08, 0.12, mats.frame, x, 1.27, z + 0.06),
      box(1.86, 0.08, 0.08, mats.frame, x, 2.63, z + 0.04),
      box(0.08, 1.42, 0.08, mats.frame, x - 0.89, 1.95, z + 0.04),
      box(0.08, 1.42, 0.08, mats.frame, x + 0.89, 1.95, z + 0.04),
      box(0.05, 1.3, 0.06, mats.frame, x, 1.95, z + 0.035),
    );
    // radiator below
    const rad = new THREE.Group();
    for (let i = 0; i < 10; i++) rad.add(box(0.07, 0.55, 0.1, mats.radiator, x - 0.5 + i * 0.11, 0.55, z + 0.1));
    rad.add(box(0.02, 0.02, 0.02, mats.metal, x - 0.62, 0.3, z + 0.08));
    group.add(rad);
    obstacles.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 1, maxZ: z + 0.18 });
  }
  // handprints on the second window (anomaly)
  const handprints = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mats.handPrints);
    p.position.set(WINDOW_X[1] - 0.4 + i * 0.38, 1.7 + (i % 2) * 0.35, -hw + 0.02);
    p.rotation.z = (i - 1) * 0.3;
    handprints.add(p);
  }
  handprints.visible = false;
  group.add(handprints);

  // ---------- notice board + portrait (north wall between doors 1 and 2) ----------
  const boardX = (DOOR_X[0] + DOOR_X[1]) / 2;
  group.add(box(1.5, 1.0, 0.03, mats.cork, boardX, 1.55, hw - 0.015));
  group.add(box(1.58, 0.05, 0.05, mats.darkWood, boardX, 2.07, hw - 0.025));
  group.add(box(1.58, 0.05, 0.05, mats.darkWood, boardX, 1.03, hw - 0.025));
  const boardPapers: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.37), mats.papers[i]);
    p.position.set(boardX - 0.55 + i * 0.275, 1.55 + (i % 2 === 0 ? 0.18 : -0.18), hw - 0.033);
    p.rotation.y = Math.PI;
    p.rotation.z = ((i * 37) % 7) * 0.012 - 0.03;
    boardPapers.push(p);
    group.add(p);
  }
  const portrait = new THREE.Group();
  portrait.position.set(DOOR_X[2] + 2.7, 1.85, hw - 0.04);
  {
    const fr = box(0.6, 0.78, 0.04, mats.darkWood, 0, 0, 0);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66), mats.portrait);
    pic.position.z = -0.022;
    pic.rotation.y = Math.PI;
    portrait.add(fr, pic);
  }
  group.add(portrait);

  // ---------- wall clock above door 203 ----------
  const clock = new THREE.Group();
  clock.position.set(DOOR_X[2], 2.62, hw - 0.03);
  {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), mats.black);
    rim.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), mats.clockFace);
    face.position.z = -0.027;
    face.rotation.y = Math.PI;
    clock.add(rim, face);
  }
  const hand = (len: number, wid: number, color: number, z: number) => {
    const piv = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(wid, len, 0.004),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    m.position.y = len / 2 - 0.02;
    piv.add(m);
    piv.position.z = z;
    clock.add(piv);
    return piv;
  };
  const clockHands = {
    hour: hand(0.1, 0.014, 0x111111, -0.03),
    minute: hand(0.15, 0.009, 0x111111, -0.034),
    second: hand(0.16, 0.004, 0xb3261e, -0.038),
  };
  group.add(clock);

  // ---------- bench between doors 4 and 5 ----------
  const bench = new THREE.Group();
  {
    const bx = (DOOR_X[3] + DOOR_X[4]) / 2;
    bench.position.set(bx, 0, hw - 0.3);
    bench.add(box(1.8, 0.05, 0.38, mats.wood, 0, 0.45, 0));
    bench.add(box(1.8, 0.3, 0.04, mats.wood, 0, 0.7, 0.17));
    for (const lx of [-0.8, 0.8]) {
      bench.add(box(0.05, 0.45, 0.05, mats.metal, lx, 0.225, -0.15));
      bench.add(box(0.05, 0.75, 0.05, mats.metal, lx, 0.375, 0.15));
    }
    obstacles.push({ minX: bx - 0.95, maxX: bx + 0.95, minZ: hw - 0.55, maxZ: hw });
  }
  group.add(bench);

  // ---------- water cooler near the window side ----------
  const coolerGroup = new THREE.Group();
  const cx = LC - 3.4;
  coolerGroup.position.set(cx, 0, -hw + 0.35);
  coolerGroup.add(box(0.34, 0.95, 0.34, mats.plastic, 0, 0.475, 0));
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 24), mats.water);
  bottle.position.y = 1.16;
  const waterLevel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24),
    new THREE.MeshStandardMaterial({ color: 0x4f8fcf, roughness: 0.1, transparent: true, opacity: 0.75 }),
  );
  waterLevel.position.y = 1.05;
  coolerGroup.add(bottle, waterLevel, box(0.06, 0.04, 0.05, mats.metal, 0, 0.75, -0.19));
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 32),
    new THREE.MeshStandardMaterial({ color: 0x1c262e, roughness: 0.03, metalness: 0.7, transparent: true, opacity: 0.4 }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0, 0.004, 0.55);
  puddle.visible = false;
  coolerGroup.add(puddle);
  obstacles.push({ minX: cx - 0.25, maxX: cx + 0.25, minZ: -hw - 1, maxZ: -hw + 0.55 });
  group.add(coolerGroup);

  // ---------- fire extinguisher on the north wall near the end ----------
  const extinguisherBody = new THREE.MeshStandardMaterial({ color: 0xb21d17, roughness: 0.35 });
  {
    const ex = new THREE.Group();
    ex.position.set(LC - 1.6, 0, hw - 0.14);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 20), extinguisherBody);
    body.position.y = 0.6;
    ex.add(body, box(0.06, 0.08, 0.06, mats.black, 0, 0.9, 0), box(0.22, 0.3, 0.02, mats.metal, 0, 0.62, 0.12));
    group.add(ex);
  }

  // ---------- trash bin near door 1 ----------
  const bin = new THREE.Group();
  bin.position.set(DOOR_X[0] - 1.1, 0, hw - 0.25);
  {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.5, 20, 1, true), mats.metal);
    b.position.y = 0.25;
    bin.add(b);
  }
  group.add(bin);
  obstacles.push({ minX: DOOR_X[0] - 1.3, maxX: DOOR_X[0] - 0.9, minZ: hw - 0.45, maxZ: hw });

  // ---------- potted plant at the start of the corridor (point-symmetric pair) ----------
  const plantAt = (x: number, z: number) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 16), mats.darkWood);
    pot.position.set(x, 0.2, z);
    group.add(pot);
    const leafGeo = new THREE.SphereGeometry(0.1, 10, 8);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, mats.plant);
      const tilt = 0.5 + (i % 3) * 0.25;
      leaf.scale.set(0.45, 3.2, 0.18);
      leaf.position.set(x + Math.cos(a) * 0.12, 0.62 + (i % 3) * 0.05, z + Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      group.add(leaf);
    }
    obstacles.push({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25 });
  };
  plantAt(1.0, -hw + 0.35);
  plantAt(LC - 1.0, hw - 0.35);

  // ---------- footprints walking towards the player (anomaly) ----------
  const footprints = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.3), mats.shoePrints);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = Math.PI / 2;
    p.position.set(LC - 4 - i * 0.75, 0.003, (i % 2 === 0 ? 0.14 : -0.14) + 0.2);
    footprints.add(p);
  }
  footprints.visible = false;
  group.add(footprints);

  // ---------- figure at the far end (anomaly) ----------
  const figure = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.2, 6, 12), mats.silhouette);
    body.position.y = 0.95;
    body.scale.set(1, 1, 0.7);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), mats.silhouette);
    head.position.y = 1.78;
    figure.add(body, head);
    figure.position.set(LC - 4.6, 0, -0.35);
    figure.visible = false;
  }
  group.add(figure);

  // ---------- signs and rules poster ----------
  const signA = makeCounterSign();
  const signAMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.45),
    new THREE.MeshStandardMaterial({
      map: signA.texture,
      emissive: 0xffffff,
      emissiveMap: signA.texture,
      emissiveIntensity: 0.55,
    }),
  );
  signAMesh.position.set(-W / 2 + 0.55, 2.2, hw - 0.012);
  signAMesh.rotation.y = Math.PI;
  group.add(signAMesh);
  const rulesA = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), mats.rules);
  rulesA.position.set(-W / 2 - 0.55, 1.45, hw - 0.012);
  rulesA.rotation.y = Math.PI;
  group.add(rulesA);
  // point-reflected counterparts in the end bend
  const signB = makeCounterSign();
  const signBMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.45),
    new THREE.MeshStandardMaterial({
      map: signB.texture,
      emissive: 0xffffff,
      emissiveMap: signB.texture,
      emissiveIntensity: 0.55,
    }),
  );
  signBMesh.position.set(LC + W / 2 - 0.55, 2.2, -hw + 0.012);
  group.add(signBMesh);
  const rulesB = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), mats.rules);
  rulesB.position.set(LC + W / 2 + 0.55, 1.45, -hw + 0.012);
  group.add(rulesB);

  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.receiveShadow = true;
    }
  });

  return {
    group,
    lightPanels,
    doors,
    extraDoor,
    clockHands,
    portrait,
    bench,
    cooler: { group: coolerGroup, waterLevel, puddle },
    extinguisherBody,
    boardPapers,
    windows,
    footprints,
    handprints,
    figure,
    doorShadow,
    bin,
    signA,
    signB,
    obstacles,
  };
}
