import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DOOR_X, H, HP, LC, LIGHT_X, W, WINDOW_X } from './layout';
import {
  buildCctv,
  buildExitSign,
  buildFireCabinet,
  buildLightSwitch,
  buildLockers,
  buildPlant,
  buildPvcWindow,
  buildRadiator,
  buildWaterCooler,
  type PropMaterials,
} from './props';
import {
  makeExitSignFace,
  makeHalo,
  makeClockFace,
  makeCounterSign,
  makeNightWindow,
  makePaper,
  makePrints,
  makeRoomPlate,
  makeRulesPoster,
  makeClassPhoto,
  makeChalkText,
  makeCallScreen,
  makeLockerTag,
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

export interface ExteriorMaterials {
  asphalt: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  paving: THREE.MeshStandardMaterial;
  facade: THREE.MeshStandardMaterial;
}
export function createExteriorMaterials(): ExteriorMaterials {
  return {
    asphalt: pbrSet('asphalt', 0x8a8a8a, 1, 0.8),
    grass: pbrSet('grass', 0x5d6b48, 1, 0.8),
    paving: pbrSet('paving', 0xb8b2a6, 1, 0.8),
    facade: pbrSet('facade', 0xd8cdb8, 1, 0.6),
  };
}

let exitFace: THREE.CanvasTexture | null = null;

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
    rules: (() => { const t = makeRulesPoster(); return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.6 }); })(),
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

/**
 * Merge every mesh that never changes into one mesh per material, so a module costs a few
 * dozen draw calls instead of hundreds (matters on phones). Objects in `keep` stay live.
 */
function bakeStatic(group: THREE.Group, keep: THREE.Object3D[]): void {
  const keepSet = new Set(keep);
  const isKept = (o: THREE.Object3D): boolean => {
    for (let p: THREE.Object3D | null = o; p && p !== group; p = p.parent) if (keepSet.has(p)) return true;
    return false;
  };
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const order = new Map<THREE.Material, number>();
  const victims: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || isKept(o) || Array.isArray(o.material)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const list = byMat.get(o.material) ?? [];
    list.push(g);
    byMat.set(o.material, list);
    order.set(o.material, Math.max(order.get(o.material) ?? 0, o.renderOrder));
    victims.push(o);
  });
  for (const v of victims) v.removeFromParent();
  byMat.forEach((geos, mat) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.renderOrder = order.get(mat) ?? 0;
    group.add(mesh);
  });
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
  /** Dark plane behind the door leaf (what you see when it opens). */
  voidMesh: THREE.Mesh;
}

export interface ClueProps {
  photo: THREE.Mesh;
  photoNormal: THREE.Material;
  photoBlur: THREE.Material;
  locker: THREE.Group;
  chalk: THREE.Mesh;
  musicGlow: THREE.Group;
  phone: THREE.Group;
  phoneScreen: THREE.MeshBasicMaterial;
}

/** World-free positions of the sound sources, module-local. */
export const CLUE_POS = {
  music: new THREE.Vector3(DOOR_X[2], 1.2, W / 2 + 0.6),
  phone: new THREE.Vector3(25.6, 0.05, -0.55),
};

let clueTex: { normal: THREE.CanvasTexture; blur: THREE.CanvasTexture; chalk: THREE.CanvasTexture; call: THREE.CanvasTexture; tag: THREE.CanvasTexture } | null = null;

function buildClues(group: THREE.Group, mats: SharedMaterials): ClueProps {
  const hw = W / 2;
  if (!clueTex)
    clueTex = {
      normal: makeClassPhoto('normal'),
      blur: makeClassPhoto('blur'),
      chalk: makeChalkText("26-may yo'q"),
      call: makeCallScreen('Sardor'),
      tag: makeLockerTag('D.K.'),
    };
  // class photo in a black frame between the notice board and door 202
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.48, 0.025), mats.black);
  frame.position.set(9.78, 1.62, hw - 0.013);
  group.add(frame);
  const photoNormal = new THREE.MeshStandardMaterial({ map: clueTex.normal, roughness: 0.35 });
  const photoBlur = new THREE.MeshStandardMaterial({ map: clueTex.blur, roughness: 0.35 });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.42), photoNormal);
  photo.position.set(9.78, 1.62, hw - 0.027);
  photo.rotation.y = Math.PI;
  group.add(photo);

  // name sticker on the third upper locker, and the same locker standing open
  const lx = (DOOR_X[1] + DOOR_X[2]) / 2 + 0.2;
  const lz = hw - 0.437;
  const tagMat = new THREE.MeshStandardMaterial({ map: clueTex.tag, roughness: 0.6 });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.045), tagMat);
  tag.position.set(lx, 1.83, lz - 0.002);
  tag.rotation.y = Math.PI;
  group.add(tag);
  const locker = new THREE.Group();
  {
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.88), new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.9 }));
    inside.position.set(lx, 1.47, lz - 0.004);
    inside.rotation.y = Math.PI;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.2), new THREE.MeshStandardMaterial({ color: 0x2f5d8a, roughness: 0.5, metalness: 0.3 }));
    shelf.position.set(lx, 1.72, lz - 0.02);
    const piv = new THREE.Group();
    piv.position.set(lx + 0.19, 1.47, lz - 0.01);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.88, 0.015), new THREE.MeshStandardMaterial({ color: 0x2f5d8a, roughness: 0.45, metalness: 0.35 }));
    door.position.x = -0.19;
    const dtag = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.045), tagMat);
    dtag.position.set(-0.19, 0.36, -0.009);
    dtag.rotation.y = Math.PI;
    piv.add(door, dtag);
    piv.rotation.y = -1.75;
    // her blue scarf hanging from the hook, a soft folded strip
    const scarfGeo = new THREE.PlaneGeometry(0.13, 0.62, 4, 16);
    const pos = scarfGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(y * 18) * 0.012 + (0.31 - y) * 0.06);
    }
    scarfGeo.computeVertexNormals();
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x3b7fd1, roughness: 0.85, side: THREE.DoubleSide });
    const scarf = new THREE.Mesh(scarfGeo, scarfMat);
    scarf.position.set(lx + 0.05, 1.5, lz - 0.02);
    scarf.rotation.y = Math.PI;
    const scarf2 = new THREE.Mesh(scarfGeo, scarfMat);
    scarf2.position.set(lx - 0.06, 1.44, lz - 0.03);
    scarf2.rotation.set(0.05, Math.PI, 0.06);
    locker.add(inside, shelf, piv, scarf, scarf2);
  }
  locker.visible = false;
  group.add(locker);

  // chalk words on the wall between doors 203 and 204
  const chalk = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.58),
    new THREE.MeshBasicMaterial({ map: clueTex.chalk, transparent: true, depthWrite: false, color: 0xcfcbc0 }),
  );
  chalk.position.set((DOOR_X[2] + DOOR_X[3]) / 2, 1.62, hw - 0.006);
  chalk.userData.base = chalk.position.clone();
  chalk.rotation.y = Math.PI;
  chalk.visible = false;
  group.add(chalk);

  // warm lamp light under the shut door of room 203
  const musicGlow = new THREE.Group();
  {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,200,130,0.6)');
    gr.addColorStop(1, 'rgba(255,200,130,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 64);
    // soft sides, so the light on the floor has no hard edges
    x.globalCompositeOperation = 'destination-in';
    const side = x.createLinearGradient(0, 0, 128, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(0.3, 'rgba(0,0,0,1)');
    side.addColorStop(0.7, 'rgba(0,0,0,1)');
    side.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = side;
    x.fillRect(0, 0, 128, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.9),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    spill.rotation.x = -Math.PI / 2;
    spill.scale.set(1, 0.55, 1);
    spill.position.set(DOOR_X[2], 0.006, hw - 0.3);
    // a thin bright line in the gap under the shut door
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.012), new THREE.MeshBasicMaterial({ color: 0xffcf96 }));
    gap.position.set(DOOR_X[2], 0.006, hw - 0.066);
    gap.rotation.y = Math.PI;
    const l = new THREE.PointLight(0xffc98a, 0.9, 2.4, 2);
    l.position.set(DOOR_X[2], 0.08, hw - 0.25);
    musicGlow.add(spill, gap, l);
  }
  musicGlow.visible = false;
  group.add(musicGlow);

  // a phone lying on the floor, screen up, ringing
  const phone = new THREE.Group();
  const phoneScreen = new THREE.MeshBasicMaterial({ map: clueTex.call });
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.009, 0.155), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.3, metalness: 0.5 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), phoneScreen);
    scr.rotation.x = -Math.PI / 2;
    scr.position.y = 0.0048;
    const glow = new THREE.PointLight(0x9ff0cf, 0.5, 1.2, 2);
    glow.position.y = 0.12;
    phone.add(body, scr, glow);
  }
  phone.position.copy(CLUE_POS.phone).setY(0.005);
  phone.rotation.y = 0.6;
  phone.visible = false;
  group.add(phone);

  return { photo, photoNormal, photoBlur, locker, chalk, musicGlow, phone, phoneScreen };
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
  /** The two number boards (start bend, end bend): only the one you walk towards is shown. */
  signBoards: { a: THREE.Group; b: THREE.Group };
  /** The missing classmate's traces: normally hidden or plain, shown by the clue anomalies. */
  clues: ClueProps;
  /** Obstacles in module-local XZ (min/max) for collision. */
  obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  /** Small fittings that the subtle anomalies change. */
  small: {
    plants: THREE.Object3D[];
    switches: THREE.Object3D[];
    radiators: THREE.Object3D[];
    exitSigns: THREE.Object3D[];
    dome: THREE.Object3D;
    camHead: THREE.Object3D;
    camLed: THREE.MeshStandardMaterial;
    lockerTop: THREE.Object3D;
    extraBin: THREE.Object3D;
    clock: THREE.Object3D;
    cabinet: THREE.Object3D;
  };
}

/**
 * One loop module: start bend, corridor, end bend, end passage. Module-local frame:
 * corridor runs x 0..LC, z -W/2..W/2. See layout.ts.
 */
export function buildModule(mats: SharedMaterials, props: PropMaterials, live: boolean): ModuleHandle {
  const group = new THREE.Group();
  const hw = W / 2;
  const obstacles: ModuleHandle['obstacles'] = [];
  // small things the anomalies move, hide or change
  const plants: THREE.Object3D[] = [];
  const switches: THREE.Object3D[] = [];
  const radiators: THREE.Object3D[] = [];
  const exitSigns: THREE.Object3D[] = [];
  const cctv: THREE.Object3D[] = [];
  const lockerTop = new THREE.Group();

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
  // north: classroom doors. Each doorway is a real opening, so a door that swings open shows what's behind it.
  {
    let from = 0;
    for (const dx of DOOR_X) {
      wall(from, hw, dx - 0.5, hw, 0, -1);
      const lintel = new THREE.Mesh(tiledPlane(1.0, H - 2.14, 2.5), mats.wallUpper);
      lintel.position.set(dx, 2.14 + (H - 2.14) / 2, hw);
      lintel.rotation.y = Math.PI;
      group.add(lintel);
      from = dx + 0.5;
    }
    wall(from, hw, LC, hw, 0, -1);
  }
  // south wall: full panel below the sills, plaster with window openings above
  {
    const WIN_W = 1.7;
    const WIN_Y0 = PANEL;
    const WIN_Y1 = 2.6;
    const DEPTH = 0.36;
    const z = -hw;
    const lower = new THREE.Mesh(tiledPlane(LC, PANEL, 2.5), mats.wallLower);
    lower.position.set(LC / 2, PANEL / 2, z);
    group.add(lower);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(LC, 0.04, 0.02), mats.skirting);
    strip.position.set(LC / 2, PANEL, z + 0.01);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(LC, 0.1, 0.02), mats.skirting);
    skirt.position.set(LC / 2, 0.05, z + 0.01);
    group.add(strip, skirt);
    const upperSeg = (x0: number, x1: number, y0: number, y1: number) => {
      if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return;
      const pl = new THREE.Mesh(tiledPlane(x1 - x0, y1 - y0, 2.5), mats.wallUpper);
      pl.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
      group.add(pl);
    };
    let x = 0;
    for (const wx of WINDOW_X) {
      upperSeg(x, wx - WIN_W / 2, PANEL, H);
      upperSeg(wx - WIN_W / 2, wx + WIN_W / 2, WIN_Y1, H);
      // reveals (wall thickness around the opening)
      const jamb = (side: number) => {
        const j = new THREE.Mesh(tiledPlane(DEPTH, WIN_Y1 - WIN_Y0, 2.5), mats.wallUpper);
        j.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        j.position.set(wx + side * WIN_W / 2, (WIN_Y0 + WIN_Y1) / 2, z - DEPTH / 2);
        group.add(j);
      };
      jamb(-1);
      jamb(1);
      const top = new THREE.Mesh(tiledPlane(WIN_W, DEPTH, 2.5), mats.wallUpper);
      top.rotation.x = Math.PI / 2;
      top.position.set(wx, WIN_Y1, z - DEPTH / 2);
      group.add(top);
      const outerSill = new THREE.Mesh(new THREE.BoxGeometry(WIN_W + 0.1, 0.04, 0.2), mats.metal);
      outerSill.position.set(wx, WIN_Y0 - 0.03, z - DEPTH - 0.05);
      group.add(outerSill);
      x = wx + WIN_W / 2;
    }
    upperSeg(x, LC, PANEL, H);
  }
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
  const voidMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 1, side: THREE.BackSide });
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
    win.position.set(0.5, 1.6, -0.03);
    win.rotation.y = Math.PI;
    const handle = box(0.14, 0.022, 0.03, mats.metal, 0.83, 1.02, -0.07);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16), mats.metal);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0.9, 1.02, -0.032);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 8), mats.metal);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0.9, 1.02, -0.05);
    const kick = box(0.96, 0.22, 0.006, mats.metal, 0.5, 0.13, -0.028);
    const lockPlate = box(0.03, 0.08, 0.006, mats.metal, 0.9, 0.92, -0.028);
    const beading = box(0.42, 0.56, 0.01, mats.darkWood, 0.5, 1.6, -0.024);
    pivot.add(leaf, beading, win, handle, rose, neck, kick, lockPlate);
    // the dark classroom behind the door: a room-sized hollow, so an open leaf swings into darkness, not into a wall
    const voidM = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, 1.6), voidMat);
    voidM.position.set(x, 1.45, z + 0.12 + 0.8);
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
    return { pivot, plate, number: num, window: win, voidMesh: voidM };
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
    const win = buildPvcWindow(props, 1.7, 2.6 - PANEL, PANEL, 0.36);
    win.group.position.set(x, 0, z);
    const base = live ? props.windowGlass : mats.nightGlass;
    win.glass.material = base;
    win.glass.userData.base = base;
    windows.push(win.glass);
    group.add(win.group);
    const rad = buildRadiator(props);
    rad.position.set(x, 0, z);
    group.add(rad);
    radiators.push(rad);
    obstacles.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 1, maxZ: z + 0.24 });
  }

  // handprints on the second window (anomaly)
  const handprints = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mats.handPrints);
    p.position.set(WINDOW_X[1] - 0.4 + i * 0.38, 1.75 + (i % 2) * 0.3, -hw - 0.15);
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
  portrait.position.set((DOOR_X[3] + DOOR_X[4]) / 2, 1.95, hw - 0.04);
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
  const cx = LC - 3.4;
  const cool = buildWaterCooler(props);
  const coolerGroup = cool.group;
  coolerGroup.position.set(cx, 0, -hw + 0.2);
  const waterLevel = cool.waterLevel;
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 32),
    new THREE.MeshStandardMaterial({ color: 0x1c262e, roughness: 0.03, metalness: 0.7, transparent: true, opacity: 0.4 }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0, 0.004, 0.75);
  puddle.scale.set(1, 0.7, 1);
  puddle.visible = false;
  coolerGroup.add(puddle);
  obstacles.push({ minX: cx - 0.25, maxX: cx + 0.3, minZ: -hw - 1, maxZ: -hw + 0.45 });
  group.add(coolerGroup);

  // ---------- fire cabinet with extinguisher on the north wall near the end ----------
  const cab = buildFireCabinet(props);
  cab.group.position.set(LC - 1.7, 0, hw);
  cab.group.rotation.y = Math.PI;
  group.add(cab.group);
  const extinguisherBody = cab.tank;

  // ---------- trash bin near door 1 ----------
  const bin = new THREE.Group();
  bin.position.set(DOOR_X[0] - 1.1, 0, hw - 0.25);
  {
    const pts = [
      [0, 0.005],
      [0.13, 0.006],
      [0.135, 0.04],
      [0.16, 0.46],
      [0.168, 0.48],
      [0.168, 0.5],
      [0.152, 0.5],
      [0.146, 0.46],
      [0.12, 0.04],
      [0, 0.04],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    bin.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mats.metal));
    const liner = new THREE.Mesh(new THREE.CircleGeometry(0.145, 20), mats.black);
    liner.rotation.x = -Math.PI / 2;
    liner.position.y = 0.42;
    bin.add(liner);
  }
  group.add(bin);
  obstacles.push({ minX: DOOR_X[0] - 1.3, maxX: DOOR_X[0] - 0.9, minZ: hw - 0.45, maxZ: hw });
  // a second bin that is not normally there (anomaly)
  const extraBin = bin.clone();
  extraBin.position.set(DOOR_X[3] + 1.0, 0, hw - 0.25);
  extraBin.visible = false;
  group.add(extraBin);

  // ---------- potted plant at the start of the corridor (point-symmetric pair) ----------
  const plantAt = (x: number, z: number) => {
    const pl = buildPlant(props);
    pl.position.set(x, 0, z);
    group.add(pl);
    plants.push(pl);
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

  // ---------- lockers between doors 202 and 203 ----------
  {
    const lx = (DOOR_X[1] + DOOR_X[2]) / 2;
    const lk = buildLockers(props, 6);
    lk.position.set(lx, 0, hw);
    lk.rotation.y = Math.PI;
    group.add(lk);
    // a cardboard box and a ball left on top of the lockers (anomaly)
    const card = new THREE.MeshStandardMaterial({ color: 0x9c7a4e, roughness: 0.95 });
    const crate = box(0.5, 0.32, 0.36, card, lx - 0.5, 1.89 + 0.16, hw - 0.22);
    crate.rotation.y = 0.12;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshStandardMaterial({ color: 0xc8551d, roughness: 0.7 }));
    ball.position.set(lx + 0.55, 1.89 + 0.12, hw - 0.2);
    lockerTop.add(crate, ball);
    lockerTop.visible = false;
    group.add(lockerTop);
    obstacles.push({ minX: lx - 1.25, maxX: lx + 1.25, minZ: hw - 0.48, maxZ: hw });
  }

  // ---------- light switches beside each door, CCTV dome, exit signs at both ends ----------
  for (const dx of DOOR_X) {
    const sw = buildLightSwitch(props);
    sw.position.set(dx - 0.75, 1.35, hw);
    sw.rotation.y = Math.PI;
    group.add(sw);
    switches.push(sw);
  }
  const cam = buildCctv(props);
  cam.position.set(LC / 2 + 0.8, H, -hw + 0.5);
  group.add(cam);
  // a bullet camera high in the far corner, looking down the corridor towards the end bend
  const camHead = new THREE.Group();
  const camLed = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 0.25 });
  {
    const mount = new THREE.Group();
    mount.position.set(LC - 1.4, H, hw - 0.12);
    mount.add(box(0.05, 0.16, 0.05, props.whitePlastic, 0, -0.08, 0));
    camHead.position.y = -0.18;
    const body = box(0.1, 0.09, 0.24, props.whitePlastic, 0, 0, -0.06);
    const hood = box(0.12, 0.015, 0.26, props.whitePlastic, 0, 0.052, -0.08);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), props.darkPlastic);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0, -0.185);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), camLed);
    led.position.set(0.035, -0.03, -0.18);
    camHead.add(body, hood, lens, led);
    // look along the corridor towards -x (the start), tilted down a little
    camHead.rotation.set(-0.35, Math.PI / 2, 0, 'YXZ');
    camHead.userData.base = camHead.rotation.clone();
    mount.add(camHead);
    group.add(mount);
    cctv.push(mount);
  }
  if (!exitFace) exitFace = makeExitSignFace();
  for (const [x, ry] of [
    [0.9, Math.PI / 2],
    [LC - 0.9, -Math.PI / 2],
  ] as const) {
    const es = buildExitSign(props, exitFace);
    es.position.set(x, H - 0.4, 0);
    es.rotation.y = ry;
    group.add(es);
    exitSigns.push(es);
  }

  // ---------- signs and rules poster ----------
  // Loop counter boards: a lit box with an LED digit on the bend wall you walk towards.
  const SIGN_W = 1.5;
  const haloMat = new THREE.MeshBasicMaterial({ map: makeHalo(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const SIGN_H = SIGN_W * (496 / 1024);
  const makeBoard = (tex: THREE.Texture) => {
    const board = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(SIGN_W + 0.08, SIGN_H + 0.08, 0.09), mats.black);
    housing.position.z = 0.045;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(SIGN_W, SIGN_H),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.25, roughness: 0.75 }),
    );
    face.position.z = 0.092;
    // two small mounting bolts
    for (const sx of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 8), mats.metal);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(sx * (SIGN_W / 2 + 0.02), 0, 0.09);
      board.add(bolt);
    }
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W * 2.2, SIGN_H * 2.6), haloMat);
    halo.position.z = 0.03;
    halo.renderOrder = 4;
    board.add(housing, face, halo);
    return { board, face };
  };
  const signA = makeCounterSign();
  const a = makeBoard(signA.texture);
  a.board.position.set(-1.15, 2.0, hw);
  a.board.rotation.y = Math.PI;
  group.add(a.board);
  const signAMesh = a.face;
  // Rules plaque: framed, raised clear of the wall rail, lit a little so it reads on a phone.
  const RULES_W = 0.64, RULES_H = 0.9;
  const makeRules = () => {
    const plaque = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(RULES_W + 0.05, RULES_H + 0.05, 0.03), mats.metal);
    frame.position.z = 0.015;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(RULES_W, RULES_H), mats.rules);
    face.position.z = 0.032;
    plaque.add(frame, face);
    return plaque;
  };
  const rulesA = makeRules();
  rulesA.position.set(-2.6, 1.78, hw);
  rulesA.rotation.y = Math.PI;
  group.add(rulesA);
  // point-reflected counterparts in the end bend
  const signB = makeCounterSign();
  const b = makeBoard(signB.texture);
  b.board.position.set(LC + 1.15, 2.0, -hw);
  group.add(b.board);
  const signBMesh = b.face;
  const rulesB = makeRules();
  rulesB.position.set(LC + 2.6, 1.78, -hw);
  group.add(rulesB);

  bakeStatic(group, [
    ...doors.map((d) => d.pivot),
    ...doors.map((d) => d.voidMesh),
    extraDoor,
    doorShadow,
    ...windows,
    ...boardPapers,
    handprints,
    portrait,
    clock,
    bench,
    coolerGroup,
    footprints,
    figure,
    bin,
    signAMesh,
    signBMesh,
    a.board,
    b.board,
    ...plants,
    ...switches,
    ...radiators,
    ...exitSigns,
    ...cctv,
    cam,
    lockerTop,
    extraBin,
    clock,
    cab.group,
  ]);
  const clues = buildClues(group, mats);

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
    signBoards: { a: a.board, b: b.board },
    clues,
    obstacles,
    small: { plants, switches, radiators, exitSigns, dome: cam, camHead, camLed, lockerTop, extraBin, clock, cabinet: cab.group },
  };
}
