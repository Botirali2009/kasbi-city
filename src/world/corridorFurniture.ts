import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder, RoomBinSpec } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import {
  resolveArchitecturalZone,
  resolveSpatialBucketId,
  type ArchitecturalZone,
  type Interactable,
  type InteractionRegistry,
} from '../engine/interaction';
import type { Stage2ModuleHandle } from './classroomFurniture';
import {
  buildRoomChunkRecord,
  classifyRoomBucket,
  finalizeInstancedMesh,
  type RoomBucketInfo,
  type RoomCullChunk,
} from './roomPartition';

export interface CorridorFurnitureHandle extends Stage2ModuleHandle {
  registerTrashBins: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onUse: (thrownCup: boolean, binTargetPos: THREE.Vector3) => void,
  ) => void;
  registerLockers: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onToggle: (open: boolean) => void,
  ) => void;
  registerFireCabinets: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    callbacks: {
      onCabinetDoor: (open: boolean) => void;
      onPickupExtinguisher: () => void;
      onReturnExtinguisher: () => void;
    },
  ) => void;
  update: (dt: number) => void;
}

function normalizeGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = g.index ? g.toNonIndexed() : g.clone();
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const posCount = nonIdx.getAttribute('position').count;
  if (!nonIdx.getAttribute('uv')) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key);
    }
  }
  g.dispose();
  return nonIdx;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map(normalizeGeo);
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

/** Creates a crisp green running-person emergency evacuation icon canvas texture (no text clutter). */
function createEvacIconTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#15803d';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 240, 112);

  g.fillStyle = '#ffffff';
  g.fillRect(24, 22, 62, 86);
  g.fillStyle = '#15803d';
  g.fillRect(32, 30, 46, 78);

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(108, 36, 11, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = '#ffffff';
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(106, 48);
  g.lineTo(96, 76);
  g.lineTo(118, 102);
  g.stroke();
  g.beginPath();
  g.moveTo(96, 76);
  g.lineTo(68, 96);
  g.stroke();
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(76, 58);
  g.lineTo(104, 54);
  g.lineTo(126, 68);
  g.stroke();

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(154, 64);
  g.lineTo(188, 36);
  g.lineTo(188, 52);
  g.lineTo(226, 52);
  g.lineTo(226, 76);
  g.lineTo(188, 76);
  g.lineTo(188, 92);
  g.closePath();
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp 3-chamber sorting bin front graphic strip (Paper / Recycle / General symbols, zero small text). */
function createSortingIconsTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.clearRect(0, 0, 512, 128);
  const cols = [
    { cx: 85, bg: '#2563eb' },
    { cx: 256, bg: '#16a34a' },
    { cx: 427, bg: '#eab308' },
  ];

  for (let i = 0; i < cols.length; i++) {
    const { cx, bg } = cols[i];
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(cx - 50, 12, 100, 104, 16);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.65)';
    g.lineWidth = 3;
    g.stroke();
  }

  // Left: Paper sheet icon
  g.fillStyle = '#ffffff';
  g.fillRect(62, 32, 46, 60);
  g.fillStyle = '#2563eb';
  g.fillRect(70, 44, 30, 5);
  g.fillRect(70, 55, 30, 5);
  g.fillRect(70, 66, 22, 5);

  // Middle: Recycling triangle loop
  g.strokeStyle = '#ffffff';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(256, 32);
  g.lineTo(286, 84);
  g.lineTo(226, 84);
  g.closePath();
  g.stroke();

  // Right: Cup silhouette icon
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(405, 40);
  g.lineTo(449, 40);
  g.lineTo(442, 92);
  g.lineTo(412, 92);
  g.closePath();
  g.fill();
  g.fillRect(401, 34, 52, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Locker unit geometry: 30cm wide (0.30m) x 1.84m tall x 0.36m deep, local +Z facing corridor.
 * Recessed dark interior cavity so opening locker doors reveals real shelves inside.
 */
function createLockerBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.3;
  const D = 0.36;
  const plinth = new THREE.BoxGeometry(W, 0.07, D - 0.02);
  plinth.translate(0, 0.035, D * 0.5 - 0.01);
  parts.push(plinth);
  const back = new THREE.BoxGeometry(W, 1.77, 0.025);
  back.translate(0, 0.07 + 0.885, 0.0125);
  parts.push(back);
  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(0.016, 1.77, D);
    side.translate(s * (W * 0.5 - 0.008), 0.07 + 0.885, D * 0.5);
    parts.push(side);
  }
  const topCap = new THREE.BoxGeometry(W, 0.024, D + 0.008);
  topCap.translate(0, 1.84, D * 0.5 + 0.004);
  parts.push(topCap);
  const midShelf = new THREE.BoxGeometry(W - 0.02, 0.02, D - 0.02);
  midShelf.translate(0, 0.96, D * 0.5);
  parts.push(midShelf);
  const botShelf = new THREE.BoxGeometry(W - 0.02, 0.02, D - 0.02);
  botShelf.translate(0, 0.08, D * 0.5);
  parts.push(botShelf);

  return safeMerge(parts);
}

/**
 * Single locker door hinged on its left vertical edge (x = 0 .. 0.272, y = 0 .. 0.84, z = 0 .. 0.018).
 * Pivoted cleanly at (x = 0, z = 0) so rotating around Y opens it outward realistically.
 */
function createLockerDoorGeo(): THREE.BufferGeometry {
  const door = new THREE.BoxGeometry(0.272, 0.84, 0.018);
  door.translate(0.136, 0.42, 0.009);
  return normalizeGeo(door);
}

/** Ventilation louvers + rotary lock + recessed handle mounted on the hinged locker door. */
function createLockerDoorHardwareGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const slotTop = new THREE.BoxGeometry(0.15, 0.008, 0.006);
    slotTop.translate(0.136, 0.72 + i * 0.022, 0.021);
    parts.push(slotTop);
  }
  for (let i = 0; i < 3; i++) {
    const slotBot = new THREE.BoxGeometry(0.15, 0.008, 0.006);
    slotBot.translate(0.136, 0.08 + i * 0.022, 0.021);
    parts.push(slotBot);
  }
  const lock = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10);
  lock.rotateX(Math.PI * 0.5);
  lock.translate(0.232, 0.44, 0.024);
  parts.push(lock);

  const handle = new THREE.BoxGeometry(0.014, 0.095, 0.022);
  handle.translate(0.232, 0.36, 0.028);
  parts.push(handle);

  return safeMerge(parts);
}

/** Hollow 3-compartment sorting trash bin steel cabinet (open top + 2 inner steel dividers). */
function createSortingBinBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.86;
  const D = 0.34;
  const wallT = 0.022;
  const bodyH = 0.61;
  const baseY = 0.04;

  // Recessed dark plinth
  const base = new THREE.BoxGeometry(0.82, baseY, 0.3);
  base.translate(0, baseY * 0.5, D * 0.5);
  parts.push(base);

  // Chamber floor plate
  const tray = new THREE.BoxGeometry(W - 0.02, 0.024, D - 0.02);
  tray.translate(0, baseY + 0.012, D * 0.5);
  parts.push(tray);

  // Front & back outer panels
  const back = new THREE.BoxGeometry(W, bodyH, wallT);
  back.translate(0, baseY + bodyH * 0.5, wallT * 0.5);
  parts.push(back);

  const front = new THREE.BoxGeometry(W, bodyH, wallT);
  front.translate(0, baseY + bodyH * 0.5, D - wallT * 0.5);
  parts.push(front);

  // Left & right side panels
  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(wallT, bodyH, D - wallT * 2);
    side.translate(s * (W * 0.5 - wallT * 0.5), baseY + bodyH * 0.5, D * 0.5);
    parts.push(side);
  }

  // Two internal partition walls creating 3 distinct hollow compartments
  for (const dx of [-0.143, 0.143]) {
    const div = new THREE.BoxGeometry(0.02, bodyH - 0.03, D - wallT * 2);
    div.translate(dx, baseY + bodyH * 0.5, D * 0.5);
    parts.push(div);
  }

  // Hollow top perimeter rim (4 edge bars + 2 divider caps -> 3 open mouths!)
  const rimBack = new THREE.BoxGeometry(W + 0.018, 0.022, 0.032);
  rimBack.translate(0, baseY + bodyH + 0.011, 0.012);
  parts.push(rimBack);
  const rimFront = new THREE.BoxGeometry(W + 0.018, 0.022, 0.032);
  rimFront.translate(0, baseY + bodyH + 0.011, D - 0.012);
  parts.push(rimFront);
  for (const s of [-1, 1]) {
    const rimSide = new THREE.BoxGeometry(0.032, 0.022, D + 0.014);
    rimSide.translate(s * (W * 0.5 - 0.008), baseY + bodyH + 0.011, D * 0.5);
    parts.push(rimSide);
  }

  return safeMerge(parts);
}

/** Dark charcoal inner compartment liners inside all 3 chambers (gives true dark hollow depth). */
function createSortingBinLinerGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const linerMatY0 = 0.068;
  const linerH = 0.57;
  const cy = linerMatY0 + linerH * 0.5;
  const cz = 0.17;

  for (let c = 0; c < 3; c++) {
    const cx = (c - 1) * 0.28;
    const cw = 0.244;
    const cd = 0.278;

    const bot = new THREE.BoxGeometry(cw, 0.01, cd);
    bot.translate(cx, linerMatY0 + 0.005, cz);
    parts.push(bot);

    const bWall = new THREE.BoxGeometry(cw, linerH, 0.01);
    bWall.translate(cx, cy, cz - cd * 0.5 + 0.005);
    parts.push(bWall);

    const fWall = new THREE.BoxGeometry(cw, linerH, 0.01);
    fWall.translate(cx, cy, cz + cd * 0.5 - 0.005);
    parts.push(fWall);

    for (const s of [-1, 1]) {
      const sWall = new THREE.BoxGeometry(0.01, linerH, cd - 0.02);
      sWall.translate(cx + s * (cw * 0.5 - 0.005), cy, cz);
      parts.push(sWall);
    }
  }
  return safeMerge(parts);
}

/**
 * Beveled sorting bin lid with real punched rectangular drop slot opening,
 * pivoted at rear hinge edge (z = 0 -> front z = 0.32).
 */
function createSortingBinLidGeo(): THREE.BufferGeometry {
  const lw = 0.264;
  const ld = 0.312;
  const r = 0.018;
  const hw = lw * 0.5;

  const outer = new THREE.Shape();
  outer.moveTo(-hw + r, 0);
  outer.lineTo(hw - r, 0);
  outer.quadraticCurveTo(hw, 0, hw, r);
  outer.lineTo(hw, ld - r);
  outer.quadraticCurveTo(hw, ld, hw - r, ld);
  outer.lineTo(-hw + r, ld);
  outer.quadraticCurveTo(-hw, ld, -hw, ld - r);
  outer.lineTo(-hw, r);
  outer.quadraticCurveTo(-hw, 0, -hw + r, 0);

  // Punched drop cutout in lid center
  const sw = 0.156;
  const sd = 0.086;
  const sz0 = ld * 0.5 - sd * 0.5;
  const sz1 = ld * 0.5 + sd * 0.5;
  const hole = new THREE.Path();
  hole.moveTo(-sw * 0.5, sz0);
  hole.lineTo(sw * 0.5, sz0);
  hole.lineTo(sw * 0.5, sz1);
  hole.lineTo(-sw * 0.5, sz1);
  hole.closePath();
  outer.holes.push(hole);

  const lid = new THREE.ExtrudeGeometry(outer, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
    curveSegments: 3,
  });
  // Rotate so 2D +Y maps to world +Z and extrusion depth maps upward (+Y)
  lid.rotateX(-Math.PI * 0.5);
  //Wait: rotateX(-PI/2) sends (x, y, z) -> (x, z, -y) — flip z direction with scale or rotateX(+PI/2)!
  // rotateX(+PI/2) sends (x, y, z) -> (x, -z, y), so y in [0..ld] -> z in [0..ld] and depth z in [0..0.028] -> y in [-0.028..0]!
  lid.rotateX(Math.PI);
  lid.translate(0, 0.006, 0);
  return normalizeGeo(lid);
}

/** Slim rubber collar edging framing the punched drop hole inside each lid (still hollow!). */
function createSortingBinSlotCollarGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cz = 0.156;
  const sw = 0.168;
  const sd = 0.098;
  const t = 0.01;
  const h = 0.016;
  const y = 0.032;

  const front = new THREE.BoxGeometry(sw, h, t);
  front.translate(0, y, cz + sd * 0.5);
  parts.push(front);
  const back = new THREE.BoxGeometry(sw, h, t);
  back.translate(0, y, cz - sd * 0.5);
  parts.push(back);
  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(t, h, sd - t);
    side.translate(s * (sw * 0.5 - t * 0.5), y, cz);
    parts.push(side);
  }
  return safeMerge(parts);
}

/** Sculpted tapered brushed-stainless office/classroom trash bin body (LatheGeometry). */
function createRoomBinBodyGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.005),
    new THREE.Vector2(0.116, 0.006),
    new THREE.Vector2(0.122, 0.04),
    new THREE.Vector2(0.138, 0.365),
    new THREE.Vector2(0.146, 0.382),
    new THREE.Vector2(0.146, 0.396),
    new THREE.Vector2(0.132, 0.396),
    new THREE.Vector2(0.124, 0.35),
    new THREE.Vector2(0.105, 0.03),
    new THREE.Vector2(0.0, 0.03),
  ];
  return normalizeGeo(new THREE.LatheGeometry(pts, 18));
}

/** Dark inner liner sleeve inside room bins so opening the lid shows deep hollow cavity contrast. */
function createRoomBinLinerGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.034),
    new THREE.Vector2(0.102, 0.034),
    new THREE.Vector2(0.12, 0.345),
    new THREE.Vector2(0.116, 0.345),
    new THREE.Vector2(0.098, 0.038),
    new THREE.Vector2(0.0, 0.038),
  ];
  return normalizeGeo(new THREE.LatheGeometry(pts, 16));
}

/** Sculpted domed flip-top lid pivoted at its rear hinge (z = 0 -> front +0.27). */
function createRoomBinLidGeo(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.142, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  dome.scale(1, 0.46, 1);
  dome.translate(0, 0, 0.135);
  return normalizeGeo(dome);
}

/** Sculpted dome/bullet ceiling CCTV camera (mounted at y = 0 ceiling plane, hanging down). */
function createCctvHousingGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const plate = new THREE.CylinderGeometry(0.088, 0.092, 0.028, 18);
  plate.translate(0, -0.014, 0);
  parts.push(plate);
  const collar = new THREE.CylinderGeometry(0.072, 0.082, 0.036, 18);
  collar.translate(0, -0.045, 0);
  parts.push(collar);
  return safeMerge(parts);
}

function createCctvDomeGeo(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.064, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  dome.translate(0, -0.056, 0);
  return normalizeGeo(dome);
}

/** Open-front wall-mounted red fire cabinet shell (separate from hinged door & extinguisher). */
function createFireCabBoxGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const y0 = 0.72;
  const h = 0.76;
  const w = 0.42;
  const d = 0.22;
  const back = new THREE.BoxGeometry(w, h, 0.02);
  back.translate(0, y0 + h * 0.5, 0.01);
  parts.push(back);
  for (const s of [-1, 1]) {
    const wall = new THREE.BoxGeometry(0.025, h, d);
    wall.translate(s * (w * 0.5 - 0.0125), y0 + h * 0.5, d * 0.5);
    parts.push(wall);
  }
  const top = new THREE.BoxGeometry(w, 0.025, d);
  top.translate(0, y0 + h - 0.0125, d * 0.5);
  parts.push(top);
  const bot = new THREE.BoxGeometry(w, 0.025, d);
  bot.translate(0, y0 + 0.0125, d * 0.5);
  parts.push(bot);
  // Inner cradle bracket ring on back wall
  const bracket = new THREE.BoxGeometry(0.16, 0.024, 0.08);
  bracket.translate(0, y0 + 0.34, 0.055);
  parts.push(bracket);
  return safeMerge(parts);
}

/** Hinged front door frame of the fire cabinet, pivoted cleanly at left edge (x = 0 .. 0.42, y = 0 .. 0.76). */
function createFireCabDoorFrameGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const w = 0.42;
  const h = 0.76;
  const fTop = new THREE.BoxGeometry(w, 0.075, 0.018);
  fTop.translate(w * 0.5, h - 0.038, 0.008);
  parts.push(fTop);
  const fBot = new THREE.BoxGeometry(w, 0.075, 0.018);
  fBot.translate(w * 0.5, 0.038, 0.008);
  parts.push(fBot);
  const fLeft = new THREE.BoxGeometry(0.065, h - 0.15, 0.018);
  fLeft.translate(0.0325, h * 0.5, 0.008);
  parts.push(fLeft);
  const fRight = new THREE.BoxGeometry(0.065, h - 0.15, 0.018);
  fRight.translate(w - 0.0325, h * 0.5, 0.008);
  parts.push(fRight);
  return safeMerge(parts);
}

/** Glass window pane aligned inside the hinged fire cabinet door. */
function createFireCabDoorGlassGeo(): THREE.BufferGeometry {
  const glass = new THREE.PlaneGeometry(0.29, 0.61);
  glass.translate(0.21, 0.38, 0.01);
  return normalizeGeo(glass);
}

/** Chrome cabinet handle latch mounted on right stile of hinged fire cabinet door. */
function createFireCabDoorLatchGeo(): THREE.BufferGeometry {
  const latch = new THREE.BoxGeometry(0.018, 0.075, 0.018);
  latch.translate(0.385, 0.38, 0.022);
  return normalizeGeo(latch);
}

/** Sculpted cylindrical red extinguisher tank resting inside the cabinet. */
function createFireExtTankGeo(): THREE.BufferGeometry {
  const y0 = 0.72;
  const d = 0.22;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, y0 + 0.026),
    new THREE.Vector2(0.072, y0 + 0.026),
    new THREE.Vector2(0.073, y0 + 0.45),
    new THREE.Vector2(0.062, y0 + 0.495),
    new THREE.Vector2(0.028, y0 + 0.528),
    new THREE.Vector2(0.02, y0 + 0.555),
    new THREE.Vector2(0.0, y0 + 0.555),
  ];
  const tank = new THREE.LatheGeometry(pts, 16);
  tank.translate(0, 0, d * 0.5);
  return normalizeGeo(tank);
}

/** Extinguisher brass/black valve, squeeze lever handle, pressure gauge & discharge hose inside cabinet. */
function createFireExtPartsGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const y0 = 0.72;
  const d = 0.22;
  const valve = new THREE.CylinderGeometry(0.018, 0.022, 0.075, 10);
  valve.translate(0, y0 + 0.585, d * 0.5);
  parts.push(valve);
  const lever = new THREE.BoxGeometry(0.11, 0.016, 0.022);
  lever.translate(0.045, y0 + 0.62, d * 0.5);
  parts.push(lever);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, y0 + 0.585, d * 0.5),
    new THREE.Vector3(-0.095, y0 + 0.535, d * 0.5),
    new THREE.Vector3(-0.105, y0 + 0.29, d * 0.52),
  ]);
  parts.push(new THREE.TubeGeometry(hoseCurve, 7, 0.01, 6, false));
  const horn = new THREE.CylinderGeometry(0.014, 0.024, 0.07, 8);
  horn.translate(-0.105, y0 + 0.255, d * 0.52);
  parts.push(horn);
  return safeMerge(parts);
}

/**
 * Builds Stage 2 Part 4 + Interactive Upgrades:
 * - Interactive 2-tier metal student lockers (hinged animated doors + vent louvers + locks)
 * - Corridor coat hook strips & shoe benches
 * - Hollow 3-compartment color-coded sorting trash bins with beveled slotted lids + dark interior liners
 * - Sculpted classroom stainless pedal bins with dark inner liners
 * - Interactive glass-front fire cabinets with swinging doors & removable red fire extinguishers
 * - Sculpted ceiling CCTV dome cameras
 */
export function buildCorridorFurniture(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): CorridorFurnitureHandle {
  const group = new THREE.Group();
  group.name = 'stage2-corridor-furniture';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  interface AnimatedSortingBin {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    cos: number;
    sin: number;
    faceDirZ: number;
    lidInst: THREE.InstancedMesh;
    slotInst: THREE.InstancedMesh;
    baseIndex: number;
    openAmount: number;
    holdTimer: number;
    phase: 'closed' | 'opening' | 'open' | 'closing';
  }
  interface AnimatedRoomBin {
    spec: RoomBinSpec;
    lidInst: THREE.InstancedMesh;
    index: number;
    openAmount: number;
    holdTimer: number;
    phase: 'closed' | 'opening' | 'open' | 'closing';
  }
  interface LockerDoorRuntime {
    id: string;
    wx: number;
    wy: number;
    wz: number;
    baseYaw: number;
    faceDirZ: number;
    restAjarRad: number;
    doorInst: THREE.InstancedMesh;
    hwInst: THREE.InstancedMesh;
    badgeInst: THREE.InstancedMesh;
    idx: number;
    isOpen: boolean;
    openAmount: number;
    targetOpen: number;
    item: Interactable | null;
  }
  interface FireCabinetRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    cos: number;
    sin: number;
    faceDirZ: number;
    hx: number;
    hz: number;
    doorFrameInst: THREE.InstancedMesh;
    doorGlassInst: THREE.InstancedMesh;
    doorLatchInst: THREE.InstancedMesh;
    extTankInst: THREE.InstancedMesh;
    extPartsInst: THREE.InstancedMesh;
    index: number;
    isOpen: boolean;
    hasExtinguisher: boolean;
    openAmount: number;
    targetOpen: number;
    doorPos: THREE.Vector3;
    doorItem: Interactable | null;
    extItem: Interactable | null;
  }

  const animatedSortingBins: AnimatedSortingBin[] = [];
  const animatedRoomBins: AnimatedRoomBin[] = [];
  const lockerDoors: LockerDoorRuntime[] = [];
  const fireCabinets: FireCabinetRuntime[] = [];

  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0xbcc5d0, roughness: 0.42, metalness: 0.48 });
  const lockerDoorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.45 });
  const lockerHwMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.35, metalness: 0.72 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.1 });
  const binBodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.34, metalness: 0.62 });
  const binLinerMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.92, metalness: 0.05 });
  const binLidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.12 });
  const cctvWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.34, metalness: 0.12 });
  const fireGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcf0ff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const evacTex = createEvacIconTexture();
  const evacMat = new THREE.MeshStandardMaterial({
    map: evacTex,
    emissiveMap: evacTex,
    emissive: 0x4ade80,
    emissiveIntensity: 0.45,
    roughness: 0.28,
  });
  const sortIconsTex = createSortingIconsTexture();
  const sortIconsMat = new THREE.MeshStandardMaterial({
    map: sortIconsTex,
    transparent: true,
    alphaTest: 0.12,
    roughness: 0.4,
    metalness: 0.08,
  });

  disposables.push(
    lockerBodyMat,
    lockerDoorMat,
    lockerHwMat,
    badgeMat,
    binBodyMat,
    binLinerMat,
    binLidMat,
    cctvWhiteMat,
    fireGlassMat,
    evacTex,
    evacMat,
    sortIconsTex,
    sortIconsMat,
  );

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const cullChunks: RoomCullChunk[] = [];

  const lockerBodyGeo = createLockerBodyGeo();
  const lockerDoorGeo = createLockerDoorGeo();
  const lockerHwGeo = createLockerDoorHardwareGeo();
  const badgeGeo = new THREE.BoxGeometry(0.058, 0.028, 0.005);
  badgeGeo.translate(0.136, 0.63, 0.02);

  const railGeo = new THREE.BoxGeometry(1, 0.11, 0.028);
  const hookGeo = new THREE.CylinderGeometry(0.008, 0.006, 0.068, 7);
  hookGeo.rotateX(Math.PI * 0.42);
  const slatGeo = new THREE.BoxGeometry(1, 0.036, 0.34);
  const shelfGeo = new THREE.BoxGeometry(1, 0.018, 0.28);
  const legGeo = new THREE.BoxGeometry(0.036, 0.42, 0.3);

  const binBodyGeo = createSortingBinBodyGeo();
  const binLinerGeo = createSortingBinLinerGeo();
  const binIconsGeo = new THREE.PlaneGeometry(0.76, 0.19);
  binIconsGeo.translate(0, 0.44, 0.343);
  const binLidGeo = createSortingBinLidGeo();
  const binSlotCollarGeo = createSortingBinSlotCollarGeo();

  const roomBinBodyGeo = createRoomBinBodyGeo();
  const roomBinLinerGeo = createRoomBinLinerGeo();
  const roomBinLidGeo = createRoomBinLidGeo();

  const fireCabBoxGeo = createFireCabBoxGeo();
  const fireCabDoorFrameGeo = createFireCabDoorFrameGeo();
  const fireCabDoorGlassGeo = createFireCabDoorGlassGeo();
  const fireCabDoorLatchGeo = createFireCabDoorLatchGeo();
  const fireExtTankGeo = createFireExtTankGeo();
  const fireExtPartsGeo = createFireExtPartsGeo();
  const evacGeo = new THREE.PlaneGeometry(0.32, 0.16);

  const cctvHouseGeo = createCctvHousingGeo();
  const cctvDomeGeo = createCctvDomeGeo();

  disposables.push(
    lockerBodyGeo,
    lockerDoorGeo,
    lockerHwGeo,
    badgeGeo,
    railGeo,
    hookGeo,
    slatGeo,
    shelfGeo,
    legGeo,
    binBodyGeo,
    binLinerGeo,
    binIconsGeo,
    binLidGeo,
    binSlotCollarGeo,
    roomBinBodyGeo,
    roomBinLinerGeo,
    roomBinLidGeo,
    fireCabBoxGeo,
    fireCabDoorFrameGeo,
    fireCabDoorGlassGeo,
    fireCabDoorLatchGeo,
    fireExtTankGeo,
    fireExtPartsGeo,
    evacGeo,
    cctvHouseGeo,
    cctvDomeGeo,
  );

  type CorridorBucket = {
    info: RoomBucketInfo;
    lockers: typeof gb.lockerUnits;
    racks: typeof gb.corridorCoatRacks;
    bins: typeof gb.corridorBins;
    roomBins: typeof gb.roomBins;
    fires: typeof gb.fireCabinets;
    cctvs: typeof gb.cctvPositions;
  };
  const buckets = new Map<string, CorridorBucket>();
  const getBucket = (x: number, y: number, z: number): CorridorBucket => {
    const info = classifyRoomBucket(gb.rooms, x, y, z);
    let b = buckets.get(info.id);
    if (!b) {
      b = { info, lockers: [], racks: [], bins: [], roomBins: [], fires: [], cctvs: [] };
      buckets.set(info.id, b);
    }
    return b;
  };

  for (let i = 0; i < gb.lockerUnits.length; i++) {
    const l = gb.lockerUnits[i];
    getBucket(l.x, l.y, l.z).lockers.push(l);
  }
  for (let i = 0; i < gb.corridorCoatRacks.length; i++) {
    const r = gb.corridorCoatRacks[i];
    getBucket((r.x0 + r.x1) * 0.5, r.y, r.wallZ).racks.push(r);
  }
  for (let i = 0; i < gb.corridorBins.length; i++) {
    const b = gb.corridorBins[i];
    getBucket(b.x, b.y, b.z).bins.push(b);
  }
  for (let i = 0; i < gb.roomBins.length; i++) {
    const rb = gb.roomBins[i];
    getBucket(rb.x, rb.y, rb.z).roomBins.push(rb);
  }
  for (let i = 0; i < gb.fireCabinets.length; i++) {
    const f = gb.fireCabinets[i];
    getBucket(f.x, f.y, f.z).fires.push(f);
  }
  for (let i = 0; i < gb.cctvPositions.length; i++) {
    const c = gb.cctvPositions[i];
    getBucket(c.x, Math.max(0.75, c.y - 3.1), c.z).cctvs.push(c);
  }

  const lidColors = [0x2563eb, 0x16a34a, 0xeab308];

  buckets.forEach((bucket) => {
    const zoneGroup = new THREE.Group();
    zoneGroup.name = `corridor-${bucket.info.id}`;

    // 1. Lockers (interactive 2-tier doors)
    if (bucket.lockers.length > 0) {
      const lockers = bucket.lockers;
      const bodyInst = new THREE.InstancedMesh(lockerBodyGeo, lockerBodyMat, lockers.length);
      const doorInst = new THREE.InstancedMesh(lockerDoorGeo, lockerDoorMat, lockers.length * 2);
      const hwInst = new THREE.InstancedMesh(lockerHwGeo, lockerHwMat, lockers.length * 2);
      const badgeInst = new THREE.InstancedMesh(badgeGeo, badgeMat, lockers.length * 2);

      bodyInst.castShadow = true;
      bodyInst.receiveShadow = true;
      doorInst.receiveShadow = true;

      for (let i = 0; i < lockers.length; i++) {
        const l = lockers[i];
        const baseYaw = l.faceDirZ < 0 ? Math.PI : 0;
        const cos = Math.cos(baseYaw);
        const sin = Math.sin(baseYaw);

        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(0, baseYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);

        const tiers: Array<[number, number]> = [
          [0.095, l.lowerAjarRad],
          [0.985, l.upperAjarRad],
        ];
        for (let t = 0; t < 2; t++) {
          const [tierY, ajar] = tiers[t];
          const lx = -0.136;
          const lz = 0.354;
          const wx = l.x + lx * cos + lz * sin;
          const wz = l.z - lx * sin + lz * cos;

          dummy.position.set(wx, l.y + tierY, wz);
          dummy.rotation.set(0, baseYaw - ajar, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();

          const dIdx = i * 2 + t;
          doorInst.setMatrixAt(dIdx, dummy.matrix);
          hwInst.setMatrixAt(dIdx, dummy.matrix);
          badgeInst.setMatrixAt(dIdx, dummy.matrix);

          color.setHex(l.doorHex);
          doorInst.setColorAt(dIdx, color);
          color.setHex(l.badgeHex);
          badgeInst.setColorAt(dIdx, color);

          lockerDoors.push({
            id: `locker-${bucket.info.id}-${i}-${t}`,
            wx,
            wy: l.y + tierY,
            wz,
            baseYaw,
            faceDirZ: l.faceDirZ,
            restAjarRad: ajar,
            doorInst,
            hwInst,
            badgeInst,
            idx: dIdx,
            isOpen: false,
            openAmount: 0,
            targetOpen: 0,
            item: null,
          });
        }
      }

      [bodyInst, doorInst, hwInst, badgeInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
      detailMeshes.push(hwInst, badgeInst);
    }

    // 2. Coat Hook Strips & Shoe Benches
    if (bucket.racks.length > 0) {
      const racks = bucket.racks;
      const railInst = new THREE.InstancedMesh(railGeo, mats.benchWood, racks.length);
      const slatInst = new THREE.InstancedMesh(slatGeo, mats.benchWood, racks.length);
      const shelfInst = new THREE.InstancedMesh(shelfGeo, mats.rail, racks.length);
      const legInst = new THREE.InstancedMesh(legGeo, lockerHwMat, racks.length * 2);

      const hookPositions: Array<{ x: number; y: number; z: number; yaw: number }> = [];
      for (let i = 0; i < racks.length; i++) {
        const r = racks[i];
        const len = Math.max(0.8, r.x1 - r.x0);
        const xm = (r.x0 + r.x1) * 0.5;
        const yaw = r.faceDirZ < 0 ? Math.PI : 0;

        dummy.position.set(xm, r.y + 1.52, r.wallZ + r.faceDirZ * 0.02);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(xm, r.y + 0.44, r.wallZ + r.faceDirZ * 0.22);
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        slatInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(xm, r.y + 0.15, r.wallZ + r.faceDirZ * 0.22);
        dummy.scale.set(len - 0.14, 1, 1);
        dummy.updateMatrix();
        shelfInst.setMatrixAt(i, dummy.matrix);

        [r.x0 + 0.1, r.x1 - 0.1].forEach((lx, k) => {
          dummy.position.set(lx, r.y + 0.21, r.wallZ + r.faceDirZ * 0.22);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          legInst.setMatrixAt(i * 2 + k, dummy.matrix);
        });

        const hCount = Math.max(3, Math.floor(len / 0.22));
        for (let h = 0; h < hCount; h++) {
          const hx = r.x0 + ((h + 0.5) / hCount) * len;
          hookPositions.push({ x: hx, y: r.y + 1.51, z: r.wallZ + r.faceDirZ * 0.056, yaw });
        }
      }

      const hookInst = new THREE.InstancedMesh(hookGeo, mats.rail, Math.max(1, hookPositions.length));
      for (let h = 0; h < hookPositions.length; h++) {
        const hp = hookPositions[h];
        dummy.position.set(hp.x, hp.y, hp.z);
        dummy.rotation.set(0, hp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hookInst.setMatrixAt(h, dummy.matrix);
      }

      [railInst, slatInst, shelfInst, legInst, hookInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
      detailMeshes.push(hookInst);
    }

    // 3. Hollow 3-Chamber Sorting Bins (beveled slotted lids + dark interior liners + waste category icons)
    if (bucket.bins.length > 0) {
      const bins = bucket.bins;
      const bodyInst = new THREE.InstancedMesh(binBodyGeo, binBodyMat, bins.length);
      const linerInst = new THREE.InstancedMesh(binLinerGeo, binLinerMat, bins.length);
      const iconInst = new THREE.InstancedMesh(binIconsGeo, sortIconsMat, bins.length);
      const lidInst = new THREE.InstancedMesh(binLidGeo, binLidMat, bins.length * 3);
      const slotInst = new THREE.InstancedMesh(binSlotCollarGeo, lockerHwMat, bins.length * 3);

      dummy.rotation.order = 'YXZ';
      for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        const yaw = b.faceDirZ < 0 ? Math.PI : 0;
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);

        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);
        linerInst.setMatrixAt(i, dummy.matrix);
        iconInst.setMatrixAt(i, dummy.matrix);

        for (let c = 0; c < 3; c++) {
          const lx = (c - 1) * 0.28;
          const lz = 0.014;
          const wx = b.x + lx * cos + lz * sin;
          const wz = b.z - lx * sin + lz * cos;
          const idx = i * 3 + c;

          dummy.position.set(wx, b.y + 0.672, wz);
          dummy.rotation.set(0, yaw, 0);
          dummy.updateMatrix();
          lidInst.setMatrixAt(idx, dummy.matrix);
          color.setHex(lidColors[c]);
          lidInst.setColorAt(idx, color);
          slotInst.setMatrixAt(idx, dummy.matrix);
        }

        animatedSortingBins.push({
          id: `sortbin-${bucket.info.id}-${i}`,
          x: b.x,
          y: b.y,
          z: b.z,
          yaw,
          cos,
          sin,
          faceDirZ: b.faceDirZ,
          lidInst,
          slotInst,
          baseIndex: i * 3,
          openAmount: 0,
          holdTimer: 0,
          phase: 'closed',
        });
      }

      [bodyInst, linerInst, iconInst, lidInst, slotInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
    }

    // 3b. Sculpted Classroom / Office Stainless Bins (LatheGeometry + dark hollow liner + hinged flip lid)
    if (bucket.roomBins.length > 0) {
      const rbins = bucket.roomBins;
      const rBodyInst = new THREE.InstancedMesh(roomBinBodyGeo, binBodyMat, rbins.length);
      const rLinerInst = new THREE.InstancedMesh(roomBinLinerGeo, binLinerMat, rbins.length);
      const rLidInst = new THREE.InstancedMesh(roomBinLidGeo, lockerHwMat, rbins.length);

      dummy.rotation.order = 'YXZ';
      for (let i = 0; i < rbins.length; i++) {
        const rb = rbins[i];
        const sin = Math.sin(rb.yaw);
        const cos = Math.cos(rb.yaw);

        dummy.position.set(rb.x, rb.y, rb.z);
        dummy.rotation.set(0, rb.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rBodyInst.setMatrixAt(i, dummy.matrix);
        rLinerInst.setMatrixAt(i, dummy.matrix);

        const hx = rb.x - 0.135 * sin;
        const hz = rb.z - 0.135 * cos;
        dummy.position.set(hx, rb.y + 0.39, hz);
        dummy.rotation.set(0, rb.yaw, 0);
        dummy.updateMatrix();
        rLidInst.setMatrixAt(i, dummy.matrix);

        animatedRoomBins.push({
          spec: rb,
          lidInst: rLidInst,
          index: i,
          openAmount: 0,
          holdTimer: 0,
          phase: 'closed',
        });
      }

      [rBodyInst, rLinerInst, rLidInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
    }

    // 4. Interactive Fire Cabinets + Hinged Glass Door + Removable Extinguisher + Evacuation Signs
    if (bucket.fires.length > 0) {
      const fires = bucket.fires;
      const boxInst = new THREE.InstancedMesh(fireCabBoxGeo, mats.fireRed, fires.length);
      const doorFrameInst = new THREE.InstancedMesh(fireCabDoorFrameGeo, mats.fireRed, fires.length);
      const doorGlassInst = new THREE.InstancedMesh(fireCabDoorGlassGeo, fireGlassMat, fires.length);
      const doorLatchInst = new THREE.InstancedMesh(fireCabDoorLatchGeo, lockerHwMat, fires.length);
      const extTankInst = new THREE.InstancedMesh(fireExtTankGeo, mats.fireRed, fires.length);
      const extPartsInst = new THREE.InstancedMesh(fireExtPartsGeo, lockerHwMat, fires.length);
      const evacInst = new THREE.InstancedMesh(evacGeo, evacMat, fires.length);
      doorGlassInst.renderOrder = 4;

      for (let i = 0; i < fires.length; i++) {
        const f = fires[i];
        const yaw = f.faceDirZ < 0 ? Math.PI : 0;
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);

        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        boxInst.setMatrixAt(i, dummy.matrix);
        extTankInst.setMatrixAt(i, dummy.matrix);
        extPartsInst.setMatrixAt(i, dummy.matrix);

        const lx = -0.21;
        const lz = 0.22;
        const hx = f.x + lx * cos + lz * sin;
        const hz = f.z - lx * sin + lz * cos;
        dummy.position.set(hx, f.y + 0.72, hz);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        doorFrameInst.setMatrixAt(i, dummy.matrix);
        doorGlassInst.setMatrixAt(i, dummy.matrix);
        doorLatchInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(f.x, f.y + 1.66, f.z + f.faceDirZ * 0.018);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        evacInst.setMatrixAt(i, dummy.matrix);

        const doorPos = new THREE.Vector3(f.x, f.y + 1.1, f.z + f.faceDirZ * 0.23);
        fireCabinets.push({
          id: `firecab-${bucket.info.id}-${i}`,
          x: f.x,
          y: f.y,
          z: f.z,
          yaw,
          cos,
          sin,
          faceDirZ: f.faceDirZ,
          hx,
          hz,
          doorFrameInst,
          doorGlassInst,
          doorLatchInst,
          extTankInst,
          extPartsInst,
          index: i,
          isOpen: false,
          hasExtinguisher: true,
          openAmount: 0,
          targetOpen: 0,
          doorPos,
          doorItem: null,
          extItem: null,
        });
      }

      [boxInst, doorFrameInst, doorGlassInst, doorLatchInst, extTankInst, extPartsInst, evacInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
    }

    // 5. Ceiling CCTV Dome Cameras
    if (bucket.cctvs.length > 0) {
      const cctvs = bucket.cctvs;
      const houseInst = new THREE.InstancedMesh(cctvHouseGeo, cctvWhiteMat, cctvs.length);
      const domeInst = new THREE.InstancedMesh(cctvDomeGeo, mats.cctvDark, cctvs.length);

      for (let i = 0; i < cctvs.length; i++) {
        const c = cctvs[i];
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        houseInst.setMatrixAt(i, dummy.matrix);
        domeInst.setMatrixAt(i, dummy.matrix);
      }

      [houseInst, domeInst].forEach((m) => {
        finalizeInstancedMesh(m);
        zoneGroup.add(m);
      });
    }

    group.add(zoneGroup);
    cullChunks.push(
      buildRoomChunkRecord(bucket.info.id, bucket.info.floorBand, bucket.info.isOpenArea, zoneGroup),
    );
  });

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
  };
  applyQuality(initialQuality);

  const animDummy = new THREE.Object3D();
  animDummy.rotation.order = 'YXZ';

  const applySortingLidTransform = (bin: AnimatedSortingBin) => {
    const pitch = -1.08 * bin.openAmount;
    animDummy.scale.set(1, 1, 1);
    for (let c = 0; c < 3; c++) {
      const lx = (c - 1) * 0.28;
      const lz = 0.014;
      const wx = bin.x + lx * bin.cos + lz * bin.sin;
      const wz = bin.z - lx * bin.sin + lz * bin.cos;
      animDummy.position.set(wx, bin.y + 0.672, wz);
      animDummy.rotation.set(pitch, bin.yaw, 0);
      animDummy.updateMatrix();
      const idx = bin.baseIndex + c;
      bin.lidInst.setMatrixAt(idx, animDummy.matrix);
      bin.slotInst.setMatrixAt(idx, animDummy.matrix);
    }
    bin.lidInst.instanceMatrix.needsUpdate = true;
    bin.slotInst.instanceMatrix.needsUpdate = true;
  };

  const applyRoomLidTransform = (rb: AnimatedRoomBin) => {
    const s = rb.spec;
    const sin = Math.sin(s.yaw);
    const cos = Math.cos(s.yaw);
    const hx = s.x - 0.135 * sin;
    const hz = s.z - 0.135 * cos;
    animDummy.position.set(hx, s.y + 0.39, hz);
    animDummy.rotation.set(-1.12 * rb.openAmount, s.yaw, 0);
    animDummy.scale.set(1, 1, 1);
    animDummy.updateMatrix();
    rb.lidInst.setMatrixAt(rb.index, animDummy.matrix);
    rb.lidInst.instanceMatrix.needsUpdate = true;
  };

  const applyLockerDoorTransform = (ld: LockerDoorRuntime) => {
    const eased = 1 - Math.pow(1 - ld.openAmount, 2.2);
    const targetOpenRad = Math.max(ld.restAjarRad, 1.56);
    const angle = ld.restAjarRad + (targetOpenRad - ld.restAjarRad) * eased;
    animDummy.position.set(ld.wx, ld.wy, ld.wz);
    animDummy.rotation.set(0, ld.baseYaw - angle, 0);
    animDummy.scale.set(1, 1, 1);
    animDummy.updateMatrix();
    ld.doorInst.setMatrixAt(ld.idx, animDummy.matrix);
    ld.hwInst.setMatrixAt(ld.idx, animDummy.matrix);
    ld.badgeInst.setMatrixAt(ld.idx, animDummy.matrix);
    ld.doorInst.instanceMatrix.needsUpdate = true;
    ld.hwInst.instanceMatrix.needsUpdate = true;
    ld.badgeInst.instanceMatrix.needsUpdate = true;
  };

  const applyFireCabinetDoorTransform = (fc: FireCabinetRuntime) => {
    const eased = 1 - Math.pow(1 - fc.openAmount, 2.2);
    const curYaw = fc.yaw - 1.62 * eased;
    animDummy.position.set(fc.hx, fc.y + 0.72, fc.hz);
    animDummy.rotation.set(0, curYaw, 0);
    animDummy.scale.set(1, 1, 1);
    animDummy.updateMatrix();
    fc.doorFrameInst.setMatrixAt(fc.index, animDummy.matrix);
    fc.doorGlassInst.setMatrixAt(fc.index, animDummy.matrix);
    fc.doorLatchInst.setMatrixAt(fc.index, animDummy.matrix);
    fc.doorFrameInst.instanceMatrix.needsUpdate = true;
    fc.doorGlassInst.instanceMatrix.needsUpdate = true;
    fc.doorLatchInst.instanceMatrix.needsUpdate = true;

    // Update swung door panel center so aiming at open door vs inside extinguisher is clean
    const doorMidX = fc.hx + 0.21 * Math.cos(curYaw);
    const doorMidZ = fc.hz - 0.21 * Math.sin(curYaw);
    fc.doorPos.set(doorMidX, fc.y + 1.1, doorMidZ);
  };

  const applyFireExtinguisherPresence = (fc: FireCabinetRuntime) => {
    animDummy.position.set(fc.x, fc.y, fc.z);
    animDummy.rotation.set(0, fc.yaw, 0);
    if (fc.hasExtinguisher) {
      animDummy.scale.set(1, 1, 1);
    } else {
      animDummy.scale.set(0, 0, 0);
    }
    animDummy.updateMatrix();
    fc.extTankInst.setMatrixAt(fc.index, animDummy.matrix);
    fc.extPartsInst.setMatrixAt(fc.index, animDummy.matrix);
    fc.extTankInst.instanceMatrix.needsUpdate = true;
    fc.extPartsInst.instanceMatrix.needsUpdate = true;
  };

  const advanceBinPhase = (
    item: { openAmount: number; holdTimer: number; phase: 'closed' | 'opening' | 'open' | 'closing' },
    dt: number,
  ): boolean => {
    if (item.phase === 'closed') return false;
    if (item.phase === 'opening') {
      item.openAmount = Math.min(1, item.openAmount + dt / 0.28);
      if (item.openAmount >= 1) {
        item.phase = 'open';
        item.holdTimer = 0.75;
      }
      return true;
    }
    if (item.phase === 'open') {
      item.holdTimer -= dt;
      if (item.holdTimer <= 0) {
        item.phase = 'closing';
      }
      return false;
    }
    item.openAmount = Math.max(0, item.openAmount - dt / 0.38);
    if (item.openAmount <= 0) {
      item.phase = 'closed';
    }
    return true;
  };

  const update = (dt: number) => {
    for (let i = 0; i < animatedSortingBins.length; i++) {
      const b = animatedSortingBins[i];
      if (advanceBinPhase(b, dt)) {
        applySortingLidTransform(b);
      }
    }
    for (let i = 0; i < animatedRoomBins.length; i++) {
      const rb = animatedRoomBins[i];
      if (advanceBinPhase(rb, dt)) {
        applyRoomLidTransform(rb);
      }
    }
    const lockerStep = dt / 0.36;
    for (let i = 0; i < lockerDoors.length; i++) {
      const ld = lockerDoors[i];
      if (Math.abs(ld.openAmount - ld.targetOpen) > 0.001) {
        if (ld.openAmount < ld.targetOpen) ld.openAmount = Math.min(ld.targetOpen, ld.openAmount + lockerStep);
        else ld.openAmount = Math.max(ld.targetOpen, ld.openAmount - lockerStep);
        applyLockerDoorTransform(ld);
      }
    }
    const cabStep = dt / 0.42;
    for (let i = 0; i < fireCabinets.length; i++) {
      const fc = fireCabinets[i];
      if (Math.abs(fc.openAmount - fc.targetOpen) > 0.001) {
        if (fc.openAmount < fc.targetOpen) fc.openAmount = Math.min(fc.targetOpen, fc.openAmount + cabStep);
        else fc.openAmount = Math.max(fc.targetOpen, fc.openAmount - cabStep);
        applyFireCabinetDoorTransform(fc);
      }
    }
  };

  const registerTrashBins = (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onUse: (thrownCup: boolean, binTargetPos: THREE.Vector3) => void,
  ) => {
    for (let i = 0; i < animatedSortingBins.length; i++) {
      const b = animatedSortingBins[i];
      const pos = new THREE.Vector3(b.x + b.sin * 0.17, b.y + 0.56, b.z + b.cos * 0.17);
      const dropTarget = new THREE.Vector3(b.x + b.sin * 0.17, b.y + 0.64, b.z + b.cos * 0.17);
      const zone = resolveArchitecturalZone(zones, pos.x, pos.y, pos.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, pos.x, b.y, pos.z);
      const item: Interactable = {
        id: b.id,
        kind: 'trashBin',
        position: pos,
        radius: 1.85,
        icon: 'trash',
        action: 'Chiqindi qutisi',
        label: 'Chiqindi qutisi',
        minDot: 0.68,
        wallMountIgnoreRadius: 0.06,
        facingX: 0,
        facingZ: b.faceDirZ,
        canUse: () => true,
        use: (ctx) => {
          b.phase = 'opening';
          b.holdTimer = 0.75;
          onUse(ctx.heldItem === 'cup', dropTarget);
        },
      };
      registry.register(item, [bucketId]);
    }

    for (let i = 0; i < animatedRoomBins.length; i++) {
      const rb = animatedRoomBins[i];
      const s = rb.spec;
      const pos = new THREE.Vector3(s.x, s.y + 0.32, s.z);
      const dropTarget = new THREE.Vector3(s.x, s.y + 0.36, s.z);
      const zone = resolveArchitecturalZone(zones, s.x, s.y + 0.5, s.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, s.x, s.y, s.z);
      const item: Interactable = {
        id: s.id,
        kind: 'trashBin',
        position: pos,
        radius: 1.75,
        icon: 'trash',
        action: 'Chiqindi qutisi',
        label: 'Chiqindi qutisi',
        minDot: 0.68,
        wallMountIgnoreRadius: 0.06,
        canUse: () => true,
        use: (ctx) => {
          rb.phase = 'opening';
          rb.holdTimer = 0.75;
          onUse(ctx.heldItem === 'cup', dropTarget);
        },
      };
      registry.register(item, [bucketId]);
    }
  };

  const registerLockers = (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onToggle: (open: boolean) => void,
  ) => {
    for (let i = 0; i < lockerDoors.length; i++) {
      const ld = lockerDoors[i];
      const cos = Math.cos(ld.baseYaw);
      const sin = Math.sin(ld.baseYaw);
      const pos = new THREE.Vector3(
        ld.wx + 0.136 * cos + 0.02 * sin,
        ld.wy + 0.42,
        ld.wz - 0.136 * sin + 0.02 * cos,
      );
      const bucketId = resolveSpatialBucketId(zones, pos.x, pos.y, pos.z + ld.faceDirZ * 0.35);
      const item: Interactable = {
        id: ld.id,
        kind: 'locker',
        position: pos,
        radius: 1.75,
        icon: ld.isOpen ? 'archive-restore' : 'archive',
        state: ld.isOpen ? 'open' : 'closed',
        action: ld.isOpen ? 'Shkafni yopish' : 'Shkafni ochish',
        label: 'Shkaf',
        minDot: 0.74,
        wallMountIgnoreRadius: 0.06,
        facingX: 0,
        facingZ: ld.faceDirZ,
        canUse: () => true,
        use: () => {
          ld.isOpen = !ld.isOpen;
          ld.targetOpen = ld.isOpen ? 1 : 0;
          item.icon = ld.isOpen ? 'archive-restore' : 'archive';
          item.state = ld.isOpen ? 'open' : 'closed';
          item.action = ld.isOpen ? 'Shkafni yopish' : 'Shkafni ochish';
          onToggle(ld.isOpen);
        },
      };
      ld.item = item;
      registry.register(item, [bucketId]);
    }
  };

  const registerFireCabinets = (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    callbacks: {
      onCabinetDoor: (open: boolean) => void;
      onPickupExtinguisher: () => void;
      onReturnExtinguisher: () => void;
    },
  ) => {
    for (let i = 0; i < fireCabinets.length; i++) {
      const fc = fireCabinets[i];
      const bucketId = resolveSpatialBucketId(zones, fc.x, fc.y + 0.8, fc.z + fc.faceDirZ * 0.4);

      const syncLabels = () => {
        if (fc.doorItem) {
          fc.doorItem.icon = fc.isOpen ? 'door-open' : 'door-closed';
          fc.doorItem.state = fc.isOpen ? 'open' : 'closed';
          fc.doorItem.action = fc.isOpen ? 'Shkaf eshigini yopish' : 'Shkaf eshigini ochish';
        }
        if (fc.extItem) {
          fc.extItem.icon = 'fire-extinguisher';
          fc.extItem.state = fc.hasExtinguisher ? 'present' : 'empty';
          fc.extItem.action = fc.hasExtinguisher ? "O't o'chirgichni olish" : "O't o'chirgichni qo'yish";
        }
      };

      const doorItem: Interactable = {
        id: `${fc.id}-door`,
        kind: 'fireCabinet',
        position: fc.doorPos,
        getPosition: () => fc.doorPos,
        radius: 1.85,
        icon: 'door-closed',
        state: 'closed',
        action: 'Shkaf eshigini ochish',
        label: "O't o'chirgich shkafi",
        minDot: 0.72,
        wallMountIgnoreRadius: 0.06,
        facingX: 0,
        facingZ: fc.faceDirZ,
        canUse: () => true,
        use: () => {
          fc.isOpen = !fc.isOpen;
          fc.targetOpen = fc.isOpen ? 1 : 0;
          syncLabels();
          callbacks.onCabinetDoor(fc.isOpen);
        },
      };
      fc.doorItem = doorItem;
      registry.register(doorItem, [bucketId]);

      const extPos = new THREE.Vector3(fc.x, fc.y + 1.04, fc.z + fc.faceDirZ * 0.11);
      const extItem: Interactable = {
        id: `${fc.id}-ext`,
        kind: 'extinguisher',
        position: extPos,
        radius: 1.85,
        icon: 'fire-extinguisher',
        state: 'present',
        action: "O't o'chirgichni olish",
        label: "O't o'chirgich",
        minDot: 0.72,
        wallMountIgnoreRadius: 0.06,
        facingX: 0,
        facingZ: fc.faceDirZ,
        canUse: (ctx) => {
          if (!fc.isOpen || fc.openAmount < 0.6) return false;
          if (fc.hasExtinguisher) return ctx.heldItem === null && !ctx.basketballHolding;
          return ctx.heldItem === 'extinguisher';
        },
        use: (ctx) => {
          if (fc.hasExtinguisher && ctx.heldItem === null) {
            fc.hasExtinguisher = false;
            applyFireExtinguisherPresence(fc);
            syncLabels();
            callbacks.onPickupExtinguisher();
          } else if (!fc.hasExtinguisher && ctx.heldItem === 'extinguisher') {
            fc.hasExtinguisher = true;
            applyFireExtinguisherPresence(fc);
            syncLabels();
            callbacks.onReturnExtinguisher();
          }
        },
      };
      fc.extItem = extItem;
      registry.register(extItem, [bucketId]);
    }
  };

  return {
    group,
    cullChunks,
    setQuality: applyQuality,
    registerTrashBins,
    registerLockers,
    registerFireCabinets,
    update,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
