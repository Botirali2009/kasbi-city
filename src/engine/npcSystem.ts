import * as THREE from 'three';
import { floorY } from './constants';
import type { CollisionBox, StudentChairSpec, TeacherStationSpec } from './geometryBuilder';
import type { QualityPreset, RoomInfo } from '../types/scene';
import { FACE_ASSET_BUDGET, getActiveClassmateFaces } from '../sim/faces';
import type { SchedulePhase } from '../sim/schedule';
import { createNpcAvatarLoader, setAvatarState, type NpcAvatarRig, type NpcAvatarState } from './npcAvatars';

export type NpcRole = 'student' | 'teacher' | 'guard' | 'janitor';

interface GraphNode {
  id: string;
  x: number;
  y: number;
  z: number;
  pauseWeight?: number;
  neighbors: string[];
}

type NpcActivity =
  | { kind: 'sitDesk'; x: number; y: number; z: number; yaw: number; seatH: number }
  | { kind: 'sitBench'; x: number; y: number; z: number; yaw: number; seatH: number }
  | { kind: 'teach'; x: number; y: number; z: number; yaw: number }
  | { kind: 'chat'; x: number; y: number; z: number; yaw: number }
  | { kind: 'guard'; x: number; y: number; z: number; yaw: number }
  | { kind: 'sweep'; graph: Record<string, GraphNode>; startNodeId: string; speed: number }
  | { kind: 'walk'; graph: Record<string, GraphNode>; startNodeId: string; speed: number };

type NpcRoutineMap = Record<Exclude<SchedulePhase, 'tun'>, NpcActivity>;

interface NpcActor {
  id: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  shadow: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  headGroup: THREE.Group;
  defaultHeadGroup: THREE.Group;
  defaultFaceFeaturesGroup: THREE.Group;
  customHeadRoot: THREE.Group | null;
  customFaceMesh: THREE.Mesh | null;
  customHeadLoaded: boolean;
  customFaceLoaded: boolean;
  broomPivot: THREE.Group | null;
  greetSprite: THREE.Sprite;
  role: NpcRole;
  scale: number;
  radius: number;
  routines: NpcRoutineMap;
  appliedPhase: Exclude<SchedulePhase, 'tun'> | null;
  active: NpcActivity;
  currentNodeId: string;
  targetNodeId: string;
  prevNodeId: string | null;
  walkPhase: number;
  pauseTimer: number;
  idlePhase: number;
  stuckTimer: number;
  greetTimer: number;
  waveTimer: number;
  lastGreetDay: number;
  recoilTimer: number;
  recoilDirX: number;
  recoilDirZ: number;
  yaw: number;
  baseY: number;
  distFrameSkip: number;
  transitionQueue: Array<{ x: number; y: number; z: number }>;
  pendingPhase: Exclude<SchedulePhase, 'tun'> | null;
  /** Realistic avatar replacing the block body once loaded. */
  avatar: NpcAvatarRig | null;
  avatarHeight: number;
  lastX: number;
  lastZ: number;
}

export interface NpcWorldData {
  colliders: CollisionBox[];
  rooms: RoomInfo[];
  studentChairs: StudentChairSpec[];
  teacherStations: TeacherStationSpec[];
}

export type NpcReactionKind = 'runWarning' | 'skipClass' | 'lateEntry';

export interface NpcPlayerContext {
  x: number;
  y: number;
  z: number;
  speed: number;
  dayIndex: number;
  quality: QualityPreset;
  /** Minutes elapsed since current active lesson started (null when not in 'dars'). */
  lessonMinutesElapsed?: number | null;
  onReaction?: (kind: NpcReactionKind, speaker: string) => void;
}

export interface NpcSystemHandle {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  getAnchor: (key: 'guard' | 'teacher1' | 'teacher2') => { x: number; y: number; z: number } | null;
  update: (
    dt: number,
    phase: SchedulePhase,
    suspended: boolean,
    enabled?: boolean,
    player?: NpcPlayerContext,
  ) => void;
  dispose: () => void;
  snapToPlaces: () => void;
}

const NPC_RADIUS = 0.34;
const NPC_HEIGHT = 1.65;

function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  return current + angleDiff(current, target) * Math.min(1, Math.max(0, alpha));
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function buildGraph(
  defs: Array<{ id: string; x: number; y: number; z: number; pauseWeight?: number }>,
  edges: Array<[string, string]>,
): Record<string, GraphNode> {
  const graph: Record<string, GraphNode> = {};
  for (const d of defs) {
    graph[d.id] = { id: d.id, x: d.x, y: d.y, z: d.z, pauseWeight: d.pauseWeight ?? 0.35, neighbors: [] };
  }
  for (const [a, b] of edges) {
    if (graph[a] && graph[b]) {
      if (!graph[a].neighbors.includes(b)) graph[a].neighbors.push(b);
      if (!graph[b].neighbors.includes(a)) graph[b].neighbors.push(a);
    }
  }
  return graph;
}

function collidesAt(
  x: number,
  z: number,
  baseY: number,
  radius: number,
  colliders: CollisionBox[],
): boolean {
  const footY = baseY + 0.14;
  const headY = baseY + NPC_HEIGHT;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c[5] <= footY || c[4] >= headY) continue;
    const closestX = Math.max(c[0], Math.min(x, c[2]));
    const closestZ = Math.max(c[1], Math.min(z, c[3]));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

function segmentClear(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  baseY: number,
  radius: number,
  colliders: CollisionBox[],
): boolean {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(2, Math.ceil(dist / 0.45));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (collidesAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, baseY, radius, colliders)) return false;
  }
  return true;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(10, 18, 32, 0.34)');
    g.addColorStop(0.55, 'rgba(10, 18, 32, 0.14)');
    g.addColorStop(1, 'rgba(10, 18, 32, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp canvas-rendered Uzbek greeting pill (no emoji, pure clean vector text) */
function createGreetingBadgeTexture(text = 'Assalomu alaykum'): THREE.CanvasTexture {
  const w = 320;
  const h = 76;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const r = 18;
    const x = 10;
    const y = 8;
    const bw = w - 20;
    const bh = h - 22;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, r);
    ctx.fillStyle = 'rgba(11, 20, 38, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.65)';
    ctx.stroke();

    // Small tail triangle
    ctx.beginPath();
    ctx.moveTo(w / 2 - 9, y + bh - 1);
    ctx.lineTo(w / 2 + 9, y + bh - 1);
    ctx.lineTo(w / 2, y + bh + 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(11, 20, 38, 0.88)';
    ctx.fill();

    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, y + bh / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function chairYawToNpcYaw(chairYaw: number): number {
  const dirX = Math.cos(chairYaw);
  const dirZ = -Math.sin(chairYaw);
  return Math.atan2(dirX, dirZ);
}

function pickClassroomSeats(
  room: RoomInfo | undefined,
  chairs: StudentChairSpec[],
  count: number,
): Array<{ x: number; y: number; z: number; yaw: number }> {
  if (!room) return [];
  const y = floorY(room.f);
  const inside = chairs.filter(
    (c) =>
      Math.abs(c.y - y) < 0.25 &&
      c.x > room.x0 + 1.8 &&
      c.x < room.x1 - 0.5 &&
      c.z > room.z0 + 0.5 &&
      c.z < room.z1 - 0.5,
  );
  inside.sort((a, b) => a.x - b.x || a.z - b.z);
  const out: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  if (inside.length === 0) return out;

  const picks = [0, 3, 6, 9, 2, 5, 8, 1];
  for (const p of picks) {
    if (out.length >= count) break;
    const c = inside[p];
    if (!c) continue;
    out.push({ x: c.x, y: c.y, z: c.z, yaw: chairYawToNpcYaw(c.yaw) });
  }
  for (const c of inside) {
    if (out.length >= count) break;
    if (out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.3)) continue;
    out.push({ x: c.x, y: c.y, z: c.z, yaw: chairYawToNpcYaw(c.yaw) });
  }
  return out;
}

export function buildNpcSystem(data: NpcWorldData): NpcSystemHandle {
  const group = new THREE.Group();
  group.name = 'school-npcs';

  const colliders = data.colliders.filter((c) => c[5] - c[4] > 0.12);

  // --- Shared high-craft stylized low-poly geometries (lightweight, 0 MB download) ---
  const pelvisGeo = new THREE.CylinderGeometry(0.14, 0.135, 0.14, 12);
  const skirtGeo = new THREE.CylinderGeometry(0.145, 0.215, 0.26, 12);
  const torsoGeo = new THREE.CylinderGeometry(0.185, 0.145, 0.45, 12);
  const collarGeo = new THREE.CylinderGeometry(0.088, 0.125, 0.06, 10);
  const tieGeo = new THREE.BoxGeometry(0.042, 0.22, 0.025);
  const neckGeo = new THREE.CylinderGeometry(0.056, 0.065, 0.11, 10);
  const headGeo = new THREE.SphereGeometry(0.128, 16, 14);
  const hairCapGeo = new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const hairBackGeo = new THREE.BoxGeometry(0.24, 0.14, 0.13);
  const ponytailGeo = new THREE.CylinderGeometry(0.04, 0.025, 0.18, 8);
  const eyeGeo = new THREE.SphereGeometry(0.016, 6, 6);
  const browGeo = new THREE.BoxGeometry(0.042, 0.01, 0.012);
  const noseGeo = new THREE.SphereGeometry(0.015, 6, 6);

  // Guard peaked cap
  const capCrownGeo = new THREE.CylinderGeometry(0.138, 0.132, 0.09, 12);
  const capVisorGeo = new THREE.BoxGeometry(0.16, 0.02, 0.11);

  // Janitor wooden broom
  const broomHandleGeo = new THREE.CylinderGeometry(0.017, 0.017, 1.32, 6);
  broomHandleGeo.translate(0, -0.45, 0);
  const broomHeadGeo = new THREE.BoxGeometry(0.28, 0.055, 0.065);
  broomHeadGeo.translate(0, -1.11, 0);
  const broomBristleGeo = new THREE.BoxGeometry(0.32, 0.11, 0.08);
  broomBristleGeo.translate(0, -1.18, 0);

  // Joint-origin-aligned limbs (pivot at exact top of limb!)
  const thighGeo = new THREE.CylinderGeometry(0.066, 0.055, 0.40, 10);
  thighGeo.translate(0, -0.20, 0);
  const kneeCapGeo = new THREE.SphereGeometry(0.052, 8, 8);
  const calfGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.36, 10);
  calfGeo.translate(0, -0.18, 0);
  const shoeGeo = new THREE.BoxGeometry(0.095, 0.075, 0.20);
  shoeGeo.translate(0, -0.0425, 0.042);
  const shoeSoleGeo = new THREE.BoxGeometry(0.099, 0.018, 0.208);
  shoeSoleGeo.translate(0, -0.071, 0.042);

  const shoulderGeo = new THREE.SphereGeometry(0.054, 8, 8);
  const upperArmGeo = new THREE.CylinderGeometry(0.046, 0.04, 0.26, 8);
  upperArmGeo.translate(0, -0.13, 0);
  const forearmGeo = new THREE.CylinderGeometry(0.039, 0.033, 0.24, 8);
  forearmGeo.translate(0, -0.12, 0);
  const handGeo = new THREE.SphereGeometry(0.036, 8, 8);
  handGeo.translate(0, -0.25, 0);

  const bagBodyGeo = new THREE.BoxGeometry(0.24, 0.31, 0.115);
  const bagPocketGeo = new THREE.BoxGeometry(0.19, 0.13, 0.04);
  const bagStrapGeo = new THREE.BoxGeometry(0.032, 0.34, 0.025);
  const folderGeo = new THREE.BoxGeometry(0.22, 0.28, 0.025);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.CircleGeometry(0.32, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const greetTex = createGreetingBadgeTexture('Assalomu alaykum');
  const guardGreetTex = createGreetingBadgeTexture('Xush kelibsiz');

  const skinMats = [
    new THREE.MeshStandardMaterial({ color: 0xebc3a1, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0xdcaa84, roughness: 0.74 }),
    new THREE.MeshStandardMaterial({ color: 0xf1ccb0, roughness: 0.7 }),
  ];
  const hairMats = [
    new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x2f2119, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x453122, roughness: 0.84 }),
  ];
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x171a21 });
  const shirtWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.75 });
  const vestNavyMat = new THREE.MeshStandardMaterial({ color: 0x1b335c, roughness: 0.78 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
  const guardUniformMat = new THREE.MeshStandardMaterial({ color: 0x172536, roughness: 0.76 });
  const guardBadgeMat = new THREE.MeshStandardMaterial({ color: 0xd4a024, roughness: 0.4, metalness: 0.45 });
  const janitorVestMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.85 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.92 });
  const teacherJacketMats = [
    new THREE.MeshStandardMaterial({ color: 0x1e354d, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x285449, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x5c3742, roughness: 0.8 }),
  ];
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.82 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x1f2b44, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.55 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
  const bagMats = [
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 }),
  ];
  const folderMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.65 });

  const allGeos: THREE.BufferGeometry[] = [
    pelvisGeo, skirtGeo, torsoGeo, collarGeo, tieGeo, neckGeo, headGeo,
    hairCapGeo, hairBackGeo, ponytailGeo, eyeGeo, browGeo, noseGeo,
    capCrownGeo, capVisorGeo, broomHandleGeo, broomHeadGeo, broomBristleGeo,
    thighGeo, kneeCapGeo, calfGeo, shoeGeo, shoeSoleGeo,
    shoulderGeo, upperArmGeo, forearmGeo, handGeo,
    bagBodyGeo, bagPocketGeo, bagStrapGeo, folderGeo, shadowGeo,
  ];
  const allMats: THREE.Material[] = [
    shadowMat, eyeMat, shirtWhiteMat, vestNavyMat, tieMat,
    guardUniformMat, guardBadgeMat, janitorVestMat, woodMat, bristleMat,
    pantsMat, skirtMat, shoeMat, shoeSoleMat, folderMat,
    ...skinMats, ...hairMats, ...teacherJacketMats, ...bagMats,
  ];
  const extraMats: THREE.Material[] = [];

  // --- VERIFIED CONNECTED WALKWAY GRAPHS ---
  const f1 = floorY(1);
  const f2 = floorY(2);
  const extY = 0.06;

  const exteriorGraph = buildGraph(
    [
      { id: 'sw_n', x: -9.2, y: extY, z: 16.5, pauseWeight: 0.3 },
      { id: 'cw_n', x: -2.4, y: extY, z: 16.5, pauseWeight: 0.5 },
      { id: 'c_n', x: 0, y: extY, z: 16.5, pauseWeight: 0.6 },
      { id: 'ce_n', x: 2.4, y: extY, z: 16.5, pauseWeight: 0.5 },
      { id: 'se_n', x: 9.2, y: extY, z: 16.5, pauseWeight: 0.3 },
      { id: 'sw_l', x: -9.2, y: extY, z: 24.15, pauseWeight: 0.4 },
      { id: 'cw_l', x: -2.4, y: extY, z: 24.15, pauseWeight: 0.35 },
      { id: 'ce_l', x: 2.4, y: extY, z: 24.15, pauseWeight: 0.35 },
      { id: 'se_l', x: 9.2, y: extY, z: 24.15, pauseWeight: 0.4 },
      { id: 'sw_m', x: -9.2, y: extY, z: 37.35, pauseWeight: 0.45 },
      { id: 'cw_m', x: -2.4, y: extY, z: 37.35, pauseWeight: 0.4 },
      { id: 'ce_m', x: 2.4, y: extY, z: 37.35, pauseWeight: 0.4 },
      { id: 'se_m', x: 9.2, y: extY, z: 37.35, pauseWeight: 0.45 },
      { id: 'sw_s', x: -9.2, y: extY, z: 45.8, pauseWeight: 0.5 },
      { id: 'cw_s', x: -2.4, y: extY, z: 46.8, pauseWeight: 0.55 },
      { id: 'ce_s', x: 2.4, y: extY, z: 46.8, pauseWeight: 0.55 },
      { id: 'se_s', x: 9.2, y: extY, z: 45.8, pauseWeight: 0.5 },
    ],
    [
      ['sw_n', 'cw_n'], ['cw_n', 'c_n'], ['c_n', 'ce_n'], ['ce_n', 'se_n'],
      ['sw_l', 'cw_l'], ['cw_l', 'ce_l'], ['ce_l', 'se_l'],
      ['sw_m', 'cw_m'], ['cw_m', 'ce_m'], ['ce_m', 'se_m'],
      ['cw_s', 'ce_s'],
      ['sw_n', 'sw_l'], ['sw_l', 'sw_m'], ['sw_m', 'sw_s'],
      ['cw_n', 'cw_l'], ['cw_l', 'cw_m'], ['cw_m', 'cw_s'],
      ['ce_n', 'ce_l'], ['ce_l', 'ce_m'], ['ce_m', 'ce_s'],
      ['se_n', 'se_l'], ['se_l', 'se_m'], ['se_m', 'se_s'],
    ],
  );

  const floor1Graph = buildGraph(
    [
      { id: 'f1_w25', x: -25.0, y: f1, z: -0.1, pauseWeight: 0.45 },
      { id: 'f1_w17', x: -17.0, y: f1, z: -0.1, pauseWeight: 0.35 },
      { id: 'f1_w9', x: -9.0, y: f1, z: -0.1, pauseWeight: 0.45 },
      { id: 'f1_c', x: 0.0, y: f1, z: 0.0, pauseWeight: 0.5 },
      { id: 'f1_e9', x: 9.0, y: f1, z: -0.1, pauseWeight: 0.45 },
      { id: 'f1_e17', x: 17.0, y: f1, z: -0.1, pauseWeight: 0.35 },
      { id: 'f1_e25', x: 25.0, y: f1, z: -0.1, pauseWeight: 0.45 },
      { id: 'f1_atr_n', x: 0.0, y: f1, z: 3.1, pauseWeight: 0.6 },
      { id: 'f1_atr_s', x: 0.0, y: f1, z: 4.5, pauseWeight: 0.55 },
      { id: 'f1_atr_e', x: 2.0, y: f1, z: 3.8, pauseWeight: 0.5 },
      { id: 'f1_atr_w', x: -1.8, y: f1, z: 3.8, pauseWeight: 0.5 },
    ],
    [
      ['f1_w25', 'f1_w17'], ['f1_w17', 'f1_w9'], ['f1_w9', 'f1_c'],
      ['f1_c', 'f1_e9'], ['f1_e9', 'f1_e17'], ['f1_e17', 'f1_e25'],
      ['f1_c', 'f1_atr_n'], ['f1_atr_n', 'f1_atr_s'],
      ['f1_atr_n', 'f1_atr_e'], ['f1_atr_n', 'f1_atr_w'],
    ],
  );

  // Dedicated clean hallway graph for janitor sweeping (1F main corridor only)
  const janitorCorridorGraph = buildGraph(
    [
      { id: 'jc_w', x: -20.0, y: f1, z: -0.2, pauseWeight: 0.45 },
      { id: 'jc_m1', x: -10.5, y: f1, z: -0.2, pauseWeight: 0.55 },
      { id: 'jc_c', x: 0.0, y: f1, z: -0.1, pauseWeight: 0.5 },
      { id: 'jc_m2', x: 10.5, y: f1, z: -0.2, pauseWeight: 0.55 },
      { id: 'jc_e', x: 20.0, y: f1, z: -0.2, pauseWeight: 0.45 },
    ],
    [
      ['jc_w', 'jc_m1'], ['jc_m1', 'jc_c'], ['jc_c', 'jc_m2'], ['jc_m2', 'jc_e'],
    ],
  );

  const floor2Graph = buildGraph(
    [
      { id: 'f2_w25', x: -25.0, y: f2, z: 0.0, pauseWeight: 0.45 },
      { id: 'f2_w16', x: -16.0, y: f2, z: 0.0, pauseWeight: 0.35 },
      { id: 'f2_w8', x: -8.0, y: f2, z: 0.0, pauseWeight: 0.45 },
      { id: 'f2_c', x: 0.0, y: f2, z: 0.0, pauseWeight: 0.5 },
      { id: 'f2_e8', x: 8.0, y: f2, z: 0.0, pauseWeight: 0.45 },
      { id: 'f2_e16', x: 16.0, y: f2, z: 0.0, pauseWeight: 0.35 },
      { id: 'f2_e24', x: 24.0, y: f2, z: 0.0, pauseWeight: 0.45 },
    ],
    [
      ['f2_w25', 'f2_w16'], ['f2_w16', 'f2_w8'], ['f2_w8', 'f2_c'],
      ['f2_c', 'f2_e8'], ['f2_e8', 'f2_e16'], ['f2_e16', 'f2_e24'],
    ],
  );

  const canteenGraph = buildGraph(
    [
      { id: 'cn_a1_s', x: -47.5, y: f1, z: -2.0, pauseWeight: 0.35 },
      { id: 'cn_a1_m', x: -47.5, y: f1, z: -13.0, pauseWeight: 0.3 },
      { id: 'cn_a1_n', x: -47.5, y: f1, z: -27.2, pauseWeight: 0.55 },
      { id: 'cn_a2_n', x: -51.5, y: f1, z: -27.2, pauseWeight: 0.55 },
      { id: 'cn_a2_m', x: -51.5, y: f1, z: -13.0, pauseWeight: 0.3 },
      { id: 'cn_a2_s', x: -51.5, y: f1, z: -1.2, pauseWeight: 0.35 },
      { id: 'cn_a3_n', x: -55.5, y: f1, z: -27.2, pauseWeight: 0.55 },
      { id: 'cn_a3_m', x: -55.5, y: f1, z: -13.0, pauseWeight: 0.3 },
      { id: 'cn_a3_s', x: -55.5, y: f1, z: -1.2, pauseWeight: 0.35 },
    ],
    [
      ['cn_a1_s', 'cn_a1_m'], ['cn_a1_m', 'cn_a1_n'],
      ['cn_a1_n', 'cn_a2_n'], ['cn_a2_n', 'cn_a3_n'],
      ['cn_a2_n', 'cn_a2_m'], ['cn_a2_m', 'cn_a2_s'],
      ['cn_a3_n', 'cn_a3_m'], ['cn_a3_m', 'cn_a3_s'],
      ['cn_a1_s', 'cn_a2_s'], ['cn_a2_s', 'cn_a3_s'],
    ],
  );

  const leftSpine2FGraph = buildGraph(
    [
      { id: 'ls_0', x: -47.8, y: f2, z: -2.0, pauseWeight: 0.45 },
      { id: 'ls_1', x: -47.8, y: f2, z: -10.0, pauseWeight: 0.3 },
      { id: 'ls_2', x: -47.8, y: f2, z: -16.9, pauseWeight: 0.55 },
      { id: 'ls_3', x: -47.8, y: f2, z: -23.5, pauseWeight: 0.5 },
    ],
    [
      ['ls_0', 'ls_1'], ['ls_1', 'ls_2'], ['ls_2', 'ls_3'],
    ],
  );

  const courtyardBenchSeats: Array<{ x: number; y: number; z: number; yaw: number }> = [
    { x: -11.35, y: extY, z: 16.75, yaw: Math.PI * 0.5 },
    { x: -11.35, y: extY, z: 17.65, yaw: Math.PI * 0.5 },
    { x: 11.35, y: extY, z: 16.75, yaw: -Math.PI * 0.5 },
    { x: 11.35, y: extY, z: 21.3, yaw: -Math.PI * 0.5 },
    { x: -7.15, y: extY, z: 33.5, yaw: Math.PI * 0.5 },
    { x: 7.15, y: extY, z: 33.5, yaw: -Math.PI * 0.5 },
  ];

  const room1 =
    data.rooms.find((r) => r.id === 101) ??
    data.rooms.find((r) => r.f === 1 && r.kind === 'class');
  const room2 =
    data.rooms.find((r) => r.id === 201) ??
    data.rooms.find((r) => r.f === 2 && r.kind === 'class');

  const class1Seats = pickClassroomSeats(room1, data.studentChairs, 5);
  const class2Seats = pickClassroomSeats(room2, data.studentChairs, 5);

  const teacher1Spot = room1
    ? { x: room1.x0 + 1.05, y: floorY(room1.f), z: (room1.z0 + room1.z1) * 0.5 + 0.35, yaw: Math.PI * 0.5 }
    : { x: -24.5, y: f1, z: 4.0, yaw: Math.PI * 0.5 };
  const teacher2Spot = room2
    ? { x: room2.x0 + 1.05, y: floorY(room2.f), z: (room2.z0 + room2.z1) * 0.5 + 0.35, yaw: Math.PI * 0.5 }
    : { x: -24.5, y: f2, z: 4.0, yaw: Math.PI * 0.5 };

  const actors: NpcActor[] = [];

  const createNpc = (idx: number, role: NpcRole, routines: NpcRoutineMap) => {
    const isFemale = role === 'student' ? idx % 2 === 1 : role === 'teacher' ? idx % 2 === 0 : false;
    const skinMat = skinMats[idx % skinMats.length];
    const hairMat = hairMats[idx % hairMats.length];
    const jacketMat =
      role === 'guard'
        ? guardUniformMat
        : role === 'janitor'
          ? janitorVestMat
          : role === 'teacher'
            ? teacherJacketMats[idx % teacherJacketMats.length]
            : idx % 3 === 0
              ? vestNavyMat
              : shirtWhiteMat;
    const sleeveMat =
      role === 'teacher' || role === 'guard' ? jacketMat : shirtWhiteMat;

    const root = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.014;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.095, 0.84, 0);
      hip.add(new THREE.Mesh(thighGeo, pantsMat));

      const knee = new THREE.Group();
      knee.position.set(0, -0.40, 0);
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.36, 0);
      shoeGroup.add(new THREE.Mesh(shoeGeo, shoeMat), new THREE.Mesh(shoeSoleGeo, shoeSoleMat));
      knee.add(new THREE.Mesh(kneeCapGeo, pantsMat), new THREE.Mesh(calfGeo, pantsMat), shoeGroup);
      hip.add(knee);
      return { hip, knee };
    };

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    bodyGroup.add(leftLeg.hip, rightLeg.hip);

    const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
    pelvis.position.set(0, 0.84, 0);
    pelvis.scale.set(1.06, 1, 0.78);
    bodyGroup.add(pelvis);

    if (isFemale && role === 'student') {
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.set(0, 0.78, 0);
      skirt.scale.set(1.02, 1, 0.78);
      bodyGroup.add(skirt);
    }

    const torso = new THREE.Mesh(torsoGeo, jacketMat);
    torso.position.set(0, 1.11, 0);
    torso.scale.set(1, 1, 0.72);
    bodyGroup.add(torso);

    const collar = new THREE.Mesh(collarGeo, shirtWhiteMat);
    collar.position.set(0, 1.34, 0);
    collar.scale.set(1, 1, 0.8);
    bodyGroup.add(collar);

    if (role !== 'janitor') {
      const tie = new THREE.Mesh(tieGeo, role === 'teacher' ? vestNavyMat : role === 'guard' ? guardUniformMat : tieMat);
      tie.position.set(0, 1.19, 0.125);
      bodyGroup.add(tie);
    }

    if (role === 'guard') {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.018), guardBadgeMat);
      badge.position.set(-0.08, 1.24, 0.13);
      bodyGroup.add(badge);
      allGeos.push(badge.geometry);
    }

    if (role === 'student') {
      const bagMat = bagMats[idx % bagMats.length];
      const bag = new THREE.Mesh(bagBodyGeo, bagMat);
      bag.position.set(0, 1.13, -0.175);
      const pocket = new THREE.Mesh(bagPocketGeo, bagMat);
      pocket.position.set(0, 1.07, -0.24);
      const strapL = new THREE.Mesh(bagStrapGeo, bagMat);
      strapL.position.set(-0.095, 1.15, 0.12);
      strapL.rotation.x = -0.14;
      const strapR = new THREE.Mesh(bagStrapGeo, bagMat);
      strapR.position.set(0.095, 1.15, 0.12);
      strapR.rotation.x = -0.14;
      bodyGroup.add(bag, pocket, strapL, strapR);
    }

    let broomPivot: THREE.Group | null = null;
    const makeArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.215, 1.30, 0);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.26, 0);
      elbow.add(new THREE.Mesh(forearmGeo, sleeveMat), new THREE.Mesh(handGeo, skinMat));

      if (role === 'teacher' && side === 1) {
        const folder = new THREE.Mesh(folderGeo, folderMat);
        folder.position.set(0.02, -0.21, 0.08);
        folder.rotation.set(0.35, 0, -0.15);
        elbow.add(folder);
      }

      shoulder.add(new THREE.Mesh(shoulderGeo, jacketMat), new THREE.Mesh(upperArmGeo, sleeveMat), elbow);
      return { shoulder, elbow };
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    bodyGroup.add(leftArm.shoulder, rightArm.shoulder);

    if (role === 'janitor') {
      broomPivot = new THREE.Group();
      broomPivot.position.set(0.06, 1.05, 0.28);
      broomPivot.rotation.set(0.28, 0, 0.08);
      const handle = new THREE.Mesh(broomHandleGeo, woodMat);
      const bHead = new THREE.Mesh(broomHeadGeo, woodMat);
      const bristle = new THREE.Mesh(broomBristleGeo, bristleMat);
      broomPivot.add(handle, bHead, bristle);
      bodyGroup.add(broomPivot);
    }

    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 1.39, 0);
    bodyGroup.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.52, 0);
    const defaultHeadGroup = new THREE.Group();
    const head = new THREE.Mesh(headGeo, skinMat);
    head.scale.set(0.95, 1.06, 0.98);
    defaultHeadGroup.add(head);

    if (role === 'guard') {
      const crown = new THREE.Mesh(capCrownGeo, guardUniformMat);
      crown.position.set(0, 0.085, 0);
      const visor = new THREE.Mesh(capVisorGeo, shoeMat);
      visor.position.set(0, 0.048, 0.11);
      visor.rotation.x = 0.08;
      defaultHeadGroup.add(crown, visor);
    } else {
      const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
      hairCap.position.set(0, 0.015, -0.012);
      hairCap.scale.set(0.96, 1.04, 1.02);
      defaultHeadGroup.add(hairCap);
      if (isFemale) {
        const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
        hairBack.position.set(0, -0.02, -0.095);
        defaultHeadGroup.add(hairBack);
        if (idx % 4 === 1) {
          const pony = new THREE.Mesh(ponytailGeo, hairMat);
          pony.position.set(0, -0.05, -0.165);
          pony.rotation.x = 0.25;
          defaultHeadGroup.add(pony);
        }
      }
    }

    const defaultFaceFeaturesGroup = new THREE.Group();
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.042, 0.012, 0.116);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.042, 0.012, 0.116);
    const leftBrow = new THREE.Mesh(browGeo, hairMat);
    leftBrow.position.set(-0.042, 0.044, 0.114);
    const rightBrow = new THREE.Mesh(browGeo, hairMat);
    rightBrow.position.set(0.042, 0.044, 0.114);
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.position.set(0, -0.012, 0.125);
    defaultFaceFeaturesGroup.add(leftEye, rightEye, leftBrow, rightBrow, nose);
    defaultHeadGroup.add(defaultFaceFeaturesGroup);
    headGroup.add(defaultHeadGroup);
    bodyGroup.add(headGroup);

    // Floating greeting badge sprite (hidden until player approaches once per game day)
    const spriteMat = new THREE.SpriteMaterial({
      map: role === 'guard' ? guardGreetTex : greetTex,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
    });
    extraMats.push(spriteMat);
    const greetSprite = new THREE.Sprite(spriteMat);
    greetSprite.scale.set(0.95, 0.23, 1);
    greetSprite.position.set(0, 1.96, 0);
    greetSprite.visible = false;
    root.add(greetSprite);

    const scale =
      role === 'guard' ? 1.09 : role === 'teacher' ? 1.06 : role === 'janitor' ? 1.04 : 0.94 + (idx % 3) * 0.032;
    root.scale.setScalar(scale);
    group.add(root);

    actors.push({
      id: idx,
      root,
      bodyGroup,
      shadow,
      leftLegPivot: leftLeg.hip,
      rightLegPivot: rightLeg.hip,
      leftKneePivot: leftLeg.knee,
      rightKneePivot: rightLeg.knee,
      leftArmPivot: leftArm.shoulder,
      rightArmPivot: rightArm.shoulder,
      leftElbowPivot: leftArm.elbow,
      rightElbowPivot: rightArm.elbow,
      headGroup,
      defaultHeadGroup,
      defaultFaceFeaturesGroup,
      customHeadRoot: null,
      customFaceMesh: null,
      customHeadLoaded: false,
      customFaceLoaded: false,
      broomPivot,
      greetSprite,
      role,
      scale,
      radius: NPC_RADIUS * scale,
      routines,
      appliedPhase: null,
      active: routines.dars,
      currentNodeId: '',
      targetNodeId: '',
      prevNodeId: null,
      walkPhase: idx * 1.37,
      pauseTimer: 0,
      idlePhase: idx * 0.87,
      stuckTimer: 0,
      greetTimer: 0,
      waveTimer: 0,
      lastGreetDay: -1,
      avatar: null,
      avatarHeight:
        role === 'student'
          ? (isFemale ? 1.56 : 1.53) + (idx % 3) * 0.035
          : role === 'teacher'
            ? (isFemale ? 1.66 : 1.76)
            : role === 'guard'
              ? 1.80
              : 1.74,
      lastX: 0,
      lastZ: 0,
      recoilTimer: 0,
      recoilDirX: 0,
      recoilDirZ: 0,
      yaw: 0,
      baseY: 0,
      distFrameSkip: 0,
      transitionQueue: [],
      pendingPhase: null,
    });
  };

  const fallbackDesk = (x: number, y: number, z: number): NpcActivity => ({
    kind: 'sitDesk', x, y, z, yaw: -Math.PI * 0.5, seatH: 0.44,
  });

  // --- PURPOSEFUL SCHEDULE-DRIVEN ROSTER (16 NPCs) ---
  // 0) CLASS 1A TEACHER (Room 101)
  createNpc(0, 'teacher', {
    dars: { kind: 'teach', ...teacher1Spot },
    tanaffus: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_w9', speed: 0.92 },
    ertalab: { kind: 'chat', x: -0.9, y: f1, z: 3.4, yaw: Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_atr_n', speed: 0.88 },
  });

  // 1) CLASS 2A TEACHER (Room 201)
  createNpc(1, 'teacher', {
    dars: { kind: 'teach', ...teacher2Spot },
    tanaffus: { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_w8', speed: 0.94 },
    ertalab: { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_c', speed: 0.86 },
    'maktabdan keyin': { kind: 'chat', x: 0.6, y: f2, z: 0.1, yaw: Math.PI * 0.2 },
  });

  // 2) 1F HALL MONITOR TEACHER
  createNpc(2, 'teacher', {
    dars: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_atr_n', speed: 0.72 },
    tanaffus: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_e9', speed: 0.96 },
    ertalab: { kind: 'chat', x: 0.9, y: f1, z: 3.4, yaw: -Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: exteriorGraph, startNodeId: 'c_n', speed: 0.92 },
  });

  // 3) 2F LIBRARIAN / CURATOR TEACHER
  createNpc(3, 'teacher', {
    dars: { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_2', speed: 0.66 },
    tanaffus: { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_1', speed: 0.84 },
    ertalab: { kind: 'chat', x: -47.8, y: f2, z: -16.9, yaw: -Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_2', speed: 0.7 },
  });

  // 4–8) CLASS 1A STUDENTS (5 real seats in Room 101 during 'dars')
  const s1BreakActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[0], seatH: 0.44 },
    { kind: 'sitBench', ...courtyardBenchSeats[1], seatH: 0.44 },
    { kind: 'chat', x: -1.1, y: extY, z: 24.15, yaw: Math.PI * 0.5 },
    { kind: 'chat', x: 0.35, y: extY, z: 24.15, yaw: -Math.PI * 0.5 },
    { kind: 'walk', graph: canteenGraph, startNodeId: 'cn_a1_m', speed: 1.12 },
  ];
  const s1MorningActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[0], seatH: 0.44 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'cw_s', speed: 1.24 },
    { kind: 'chat', x: -0.7, y: extY, z: 37.35, yaw: Math.PI * 0.5 },
    { kind: 'chat', x: 0.7, y: extY, z: 37.35, yaw: -Math.PI * 0.5 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'se_m', speed: 1.18 },
  ];
  const s1AfterActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[4], seatH: 0.44 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'ce_l', speed: 1.15 },
    { kind: 'sitBench', ...courtyardBenchSeats[2], seatH: 0.44 },
    { kind: 'walk', graph: canteenGraph, startNodeId: 'cn_a2_n', speed: 0.98 },
    { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_w17', speed: 1.05 },
  ];
  for (let k = 0; k < 5; k++) {
    const seat = class1Seats[k];
    createNpc(4 + k, 'student', {
      dars: seat ? { kind: 'sitDesk', ...seat, seatH: 0.44 } : fallbackDesk(-22 + k, f1, 4.0),
      tanaffus: s1BreakActivities[k],
      ertalab: s1MorningActivities[k],
      'maktabdan keyin': s1AfterActivities[k],
    });
  }

  // 9–13) CLASS 2A STUDENTS (5 real seats in Room 201 during 'dars')
  const s2BreakActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[5], seatH: 0.44 },
    { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_w16', speed: 1.18 },
    { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_e17', speed: 1.2 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'sw_m', speed: 1.25 },
    { kind: 'chat', x: 2.0, y: f1, z: 3.8, yaw: -Math.PI * 0.5 },
  ];
  const s2MorningActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[3], seatH: 0.44 },
    { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_e16', speed: 1.12 },
    { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_w17', speed: 1.16 },
    { kind: 'walk', graph: canteenGraph, startNodeId: 'cn_a1_s', speed: 1.05 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'sw_l', speed: 1.22 },
  ];
  const s2AfterActivities: NpcActivity[] = [
    { kind: 'sitBench', ...courtyardBenchSeats[5], seatH: 0.44 },
    { kind: 'walk', graph: exteriorGraph, startNodeId: 'cw_m', speed: 1.16 },
    { kind: 'chat', x: -1.1, y: extY, z: 16.5, yaw: Math.PI * 0.5 },
    { kind: 'chat', x: 0.35, y: extY, z: 16.5, yaw: -Math.PI * 0.5 },
    { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_e8', speed: 1.02 },
  ];
  for (let k = 0; k < 5; k++) {
    const seat = class2Seats[k];
    createNpc(9 + k, 'student', {
      dars: seat ? { kind: 'sitDesk', ...seat, seatH: 0.44 } : fallbackDesk(-22 + k, f2, 4.0),
      tanaffus: s2BreakActivities[k],
      ertalab: s2MorningActivities[k],
      'maktabdan keyin': s2AfterActivities[k],
    });
  }

  // 14) GATE SECURITY GUARD (Qorovul — always stationed cleanly beside the main gate!)
  createNpc(14, 'guard', {
    dars: { kind: 'guard', x: 3.4, y: extY, z: 47.4, yaw: -Math.PI * 0.85 },
    tanaffus: { kind: 'guard', x: 3.4, y: extY, z: 47.4, yaw: -Math.PI * 0.85 },
    ertalab: { kind: 'guard', x: 3.4, y: extY, z: 47.4, yaw: -Math.PI * 0.85 },
    'maktabdan keyin': { kind: 'guard', x: 3.4, y: extY, z: 47.4, yaw: -Math.PI * 0.85 },
  });

  // 15) SCHOOL JANITOR (Farrosh — slowly sweeps the 1F main corridor with broom!)
  createNpc(15, 'janitor', {
    dars: { kind: 'sweep', graph: janitorCorridorGraph, startNodeId: 'jc_m1', speed: 0.58 },
    tanaffus: { kind: 'sweep', graph: janitorCorridorGraph, startNodeId: 'jc_e', speed: 0.52 },
    ertalab: { kind: 'sweep', graph: janitorCorridorGraph, startNodeId: 'jc_w', speed: 0.58 },
    'maktabdan keyin': { kind: 'sweep', graph: janitorCorridorGraph, startNodeId: 'jc_m2', speed: 0.62 },
  });

  // --- Realistic avatars (Rocketbox), streamed in after the school has loaded ---
  let avatarShadows = false;
  const avatarLoader = createNpcAvatarLoader(() => avatarShadows);
  const STUDENT_M = ['student_m1', 'student_m2'];
  // the graduate girls: one model of our own (public/models/npc/bitiruvchi_2027.glb)
  const STUDENT_F = ['graduate'];
  const TEACHER_M = ['teacher_m1', 'teacher_m2'];
  const TEACHER_F = ['teacher_f1', 'teacher_f2'];
  let mCount = 0;
  let fCount = 0;
  let tmCount = 0;
  let tfCount = 0;
  for (const a of actors) {
    const female = a.role === 'student' ? a.id % 2 === 1 : a.role === 'teacher' ? a.id % 2 === 0 : false;
    const model =
      a.role === 'guard'
        ? 'guard'
        : a.role === 'janitor'
          ? 'janitor'
          : a.role === 'teacher'
            ? female
              ? TEACHER_F[tfCount++ % TEACHER_F.length]
              : TEACHER_M[tmCount++ % TEACHER_M.length]
            : female
              ? STUDENT_F[fCount++ % STUDENT_F.length]
              : STUDENT_M[mCount++ % STUDENT_M.length];
    avatarLoader.request({
      model,
      female,
      onReady: (rig) => {
        if (disposed) return;
        // Final height = avatarHeight; the actor root already carries its own scale.
        rig.object.scale.setScalar(a.avatarHeight / (rig.modelHeight * a.scale));
        a.root.add(rig.object);
        a.avatar = rig;
        a.bodyGroup.visible = false;
        a.lastX = a.root.position.x;
        a.lastZ = a.root.position.z;
        setAvatarState(rig, 'idle');
      },
    });
  }

  const avatarStateFor = (a: NpcActor, speed: number): { state: NpcAvatarState; timeScale: number } => {
    const act = a.active;
    if (a.transitionQueue.length > 0 || speed > 0.25) {
      if (act.kind === 'sweep' && speed < 0.25) return { state: 'dust', timeScale: 1 };
      // Match the feet to the ground speed: each walk clip covers its own speed.
      return { state: 'walk', timeScale: THREE.MathUtils.clamp(speed / (a.avatar?.walkSpeed ?? 1.3), 0.55, 1.8) };
    }
    // The wave is a standing motion: people on benches and at desks keep sitting.
    if (a.waveTimer > 0 && act.kind !== 'sitBench' && act.kind !== 'sitDesk') return { state: 'wave', timeScale: 1 };
    switch (act.kind) {
      case 'sitDesk':
        return { state: 'sitTable', timeScale: 1 };
      case 'sitBench':
        return { state: 'sitChair', timeScale: 1 };
      case 'teach':
        return { state: 'present', timeScale: 1 };
      case 'chat':
        return { state: a.id % 2 === 0 ? 'talk' : 'listen', timeScale: 1 };
      case 'guard':
        return { state: 'look', timeScale: 0.8 };
      case 'sweep':
        return { state: 'dust', timeScale: 1 };
      default:
        return { state: 'idle', timeScale: 1 };
    }
  };

  const updateAvatars = (dt: number, player: { x: number; y: number; z: number; quality?: string }) => {
    avatarShadows = player.quality !== 'low';
    // Low stays on the light copies: that is the phone download budget.
    const reach = player.quality === 'high' ? 12 : player.quality === 'medium' ? 7 : 0;
    for (const a of actors) {
      const rig = a.avatar;
      if (!rig) continue;
      const dx = a.root.position.x - a.lastX;
      const dz = a.root.position.z - a.lastZ;
      a.lastX = a.root.position.x;
      a.lastZ = a.root.position.z;
      if (!a.root.visible || dt <= 0) continue;
      const away = Math.hypot(a.root.position.x - player.x, a.root.position.y + 1.6 - player.y, a.root.position.z - player.z);
      if (away < reach) rig.setNear(true);
      else if (away > reach * 1.2) rig.setNear(false);
      const speed = Math.hypot(dx, dz) / dt;
      // The block body moved itself down for sitting; the avatar's sit clips do that on their own.
      a.bodyGroup.position.set(0, 0, 0);
      const { state, timeScale } = avatarStateFor(a, speed > 4 ? 0 : speed);
      setAvatarState(rig, state, timeScale);
      rig.pendingDt += dt;
      // Far people animate at a lower rate to save phones' CPU.
      const far = a.distFrameSkip > 1;
      if (!far || frameCounter % 3 === 0) {
        rig.mixer.update(rig.pendingDt);
        rig.pendingDt = 0;
      }
    }
  };

  const chooseNextNode = (a: NpcActor, graph: Record<string, GraphNode>): string => {
    const cur = graph[a.currentNodeId];
    if (!cur || cur.neighbors.length === 0) return a.currentNodeId;
    const clear = cur.neighbors.filter((nid) => {
      const n = graph[nid];
      return n && segmentClear(a.root.position.x, a.root.position.z, n.x, n.z, a.baseY, a.radius * 0.92, colliders);
    });
    const candidates = clear.length > 0 ? clear : cur.neighbors;
    const forward = candidates.filter((nid) => nid !== a.prevNodeId);
    const pool = forward.length > 0 ? forward : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const getActivityAnchor = (act: NpcActivity): { x: number; y: number; z: number } => {
    if (act.kind === 'walk' || act.kind === 'sweep') {
      const n = act.graph[act.startNodeId];
      return n ? { x: n.x, y: n.y, z: n.z } : { x: 0, y: f1, z: 0 };
    }
    return { x: act.x, y: act.y, z: act.z };
  };

  /** Builds a natural doorway/corridor/stairwell walking route so NPCs never teleport on bells! */
  const buildTransitionPath = (
    cur: { x: number; y: number; z: number },
    dest: { x: number; y: number; z: number },
  ): Array<{ x: number; y: number; z: number }> => {
    const pts: Array<{ x: number; y: number; z: number }> = [];
    const curFloor = cur.y > 2.2 ? 2 : cur.y > 0.4 ? 1 : 0; // 0 = outdoor, 1 = 1F, 2 = 2F
    const dstFloor = dest.y > 2.2 ? 2 : dest.y > 0.4 ? 1 : 0;

    // 1) Step out of deep room (south or north classrooms) into the main hallway (z = 0)
    if (curFloor >= 1 && Math.abs(cur.z) > 2.3 && Math.abs(cur.x) < 38) {
      pts.push({ x: cur.x, y: cur.y, z: 0.0 });
    }

    // 2) Floor / indoor-outdoor routing via real main entrance & central stairwell
    if (curFloor !== dstFloor) {
      if (curFloor === 0 && dstFloor >= 1) {
        pts.push({ x: 0.0, y: extY, z: 16.2 });
        pts.push({ x: 0.0, y: f1, z: 8.6 });
        pts.push({ x: 0.0, y: f1, z: 0.4 });
        if (dstFloor === 2) {
          pts.push({ x: 0.0, y: f1, z: -2.4 });
          pts.push({ x: 0.0, y: f2, z: -2.4 });
          pts.push({ x: 0.0, y: f2, z: 0.0 });
        }
      } else if (curFloor >= 1 && dstFloor === 0) {
        if (curFloor === 2) {
          pts.push({ x: 0.0, y: f2, z: -0.2 });
          pts.push({ x: 0.0, y: f2, z: -2.4 });
          pts.push({ x: 0.0, y: f1, z: -2.4 });
        }
        pts.push({ x: 0.0, y: f1, z: 0.4 });
        pts.push({ x: 0.0, y: f1, z: 8.6 });
        pts.push({ x: 0.0, y: extY, z: 16.2 });
      } else if (curFloor === 1 && dstFloor === 2) {
        pts.push({ x: 0.0, y: f1, z: 0.0 });
        pts.push({ x: 0.0, y: f1, z: -2.4 });
        pts.push({ x: 0.0, y: f2, z: -2.4 });
        pts.push({ x: 0.0, y: f2, z: 0.0 });
      } else if (curFloor === 2 && dstFloor === 1) {
        pts.push({ x: 0.0, y: f2, z: 0.0 });
        pts.push({ x: 0.0, y: f2, z: -2.4 });
        pts.push({ x: 0.0, y: f1, z: -2.4 });
        pts.push({ x: 0.0, y: f1, z: 0.0 });
      }
    }

    // 3) Align along corridor before stepping inside destination classroom
    if (dstFloor >= 1 && Math.abs(dest.z) > 2.3 && Math.abs(dest.x) < 38) {
      pts.push({ x: dest.x, y: dest.y, z: 0.0 });
    }

    pts.push({ x: dest.x, y: dest.y, z: dest.z });
    return pts;
  };

  const applyActivity = (a: NpcActor, phase: Exclude<SchedulePhase, 'tun'>, snapImmediate = false) => {
    const prevPhase = a.appliedPhase;
    a.appliedPhase = phase;
    const act = a.routines[phase];

    // If changing phase during gameplay (not first spawn), WALK naturally instead of teleporting!
    if (!snapImmediate && prevPhase !== null && prevPhase !== phase) {
      const dest = getActivityAnchor(act);
      const dist = Math.hypot(dest.x - a.root.position.x, dest.z - a.root.position.z) + Math.abs(dest.y - a.baseY) * 2;
      if (dist > 1.2) {
        a.pendingPhase = phase;
        a.transitionQueue = buildTransitionPath(
          { x: a.root.position.x, y: a.baseY, z: a.root.position.z },
          dest,
        );
        a.bodyGroup.position.set(0, 0, 0);
        a.bodyGroup.rotation.set(0, 0, 0);
        a.pauseTimer = 0;
        a.stuckTimer = 0;
        return;
      }
    }

    a.pendingPhase = null;
    a.transitionQueue = [];
    a.active = act;
    a.stuckTimer = 0;
    a.pauseTimer = 0;
    a.recoilTimer = 0;
    a.headGroup.rotation.set(0, 0, 0);
    a.bodyGroup.rotation.set(0, 0, 0);

    if (act.kind === 'walk' || act.kind === 'sweep') {
      const start = act.graph[act.startNodeId];
      a.baseY = start.y;
      a.root.position.set(start.x, start.y, start.z);
      a.bodyGroup.position.set(0, 0, 0);
      a.shadow.visible = true;
      a.currentNodeId = act.startNodeId;
      a.prevNodeId = null;
      a.targetNodeId = chooseNextNode(a, act.graph);
      const t = act.graph[a.targetNodeId];
      a.yaw = t ? Math.atan2(t.x - start.x, t.z - start.z) : 0;
      a.root.rotation.y = a.yaw;
    } else if (act.kind === 'sitDesk' || act.kind === 'sitBench') {
      a.baseY = act.y;
      a.root.position.set(act.x, act.y, act.z);
      a.yaw = act.yaw;
      a.root.rotation.y = act.yaw;
      const drop = act.seatH / a.scale - 0.84 + 0.04;
      a.bodyGroup.position.set(0, drop, 0);
      a.shadow.visible = true;
      a.leftLegPivot.rotation.x = -Math.PI * 0.46;
      a.rightLegPivot.rotation.x = -Math.PI * 0.46;
      a.leftKneePivot.rotation.x = Math.PI * 0.46;
      a.rightKneePivot.rotation.x = Math.PI * 0.46;
      if (act.kind === 'sitDesk') {
        a.leftArmPivot.rotation.x = -0.58;
        a.rightArmPivot.rotation.x = -0.58;
        a.leftElbowPivot.rotation.x = -0.82;
        a.rightElbowPivot.rotation.x = -0.82;
      } else {
        a.leftArmPivot.rotation.x = -0.22;
        a.rightArmPivot.rotation.x = -0.22;
        a.leftElbowPivot.rotation.x = -0.95;
        a.rightElbowPivot.rotation.x = -0.95;
      }
    } else {
      a.baseY = act.y;
      a.root.position.set(act.x, act.y, act.z);
      a.bodyGroup.position.set(0, 0, 0);
      a.yaw = act.yaw;
      a.root.rotation.y = act.yaw;
      a.shadow.visible = true;
      a.leftLegPivot.rotation.x = 0;
      a.rightLegPivot.rotation.x = 0;
      a.leftKneePivot.rotation.x = 0;
      a.rightKneePivot.rotation.x = 0;
    }
  };

  const resetWalkPose = (a: NpcActor, blend: number) => {
    a.leftLegPivot.rotation.x *= blend;
    a.rightLegPivot.rotation.x *= blend;
    a.leftKneePivot.rotation.x *= blend;
    a.rightKneePivot.rotation.x *= blend;
    a.leftArmPivot.rotation.x *= blend;
    a.rightArmPivot.rotation.x *= blend;
    a.leftElbowPivot.rotation.x *= blend;
    a.rightElbowPivot.rotation.x *= blend;
    a.bodyGroup.position.y *= blend;
    a.bodyGroup.rotation.z *= blend;
  };

  let explicitVisible = true;
  let disposed = false;
  let frameCounter = 0;
  let runWarnCooldown = 0;
  let skipWarnCooldown = 0;
  let lastLateWarnKey = '';

  const customFaceGeos: THREE.BufferGeometry[] = [];
  const customFaceMats: THREE.Material[] = [];
  const customFaceTextures: THREE.Texture[] = [];

  const disposeObject3D = (root: THREE.Object3D): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        });
      }
    });
  };

  // Stage 8: Load optional consenting classmate faces (public/faces/<id>/head.glb or face.webp)
  const applyClassmateFaces = async (): Promise<void> => {
    const entries = getActiveClassmateFaces();
    if (entries.length === 0) return;

    const class1Slots = [4, 5, 6, 7, 8];
    const class2Slots = [9, 10, 11, 12, 13];
    const usedIds = new Set<number>();

    const pickUniqueActor = (role: 'classmate' | 'student'): NpcActor | null => {
      const pool = role === 'classmate' ? class1Slots : class2Slots;
      for (let i = 0; i < pool.length; i++) {
        const idx = pool[i];
        if (!usedIds.has(idx) && actors[idx]) {
          usedIds.add(idx);
          return actors[idx];
        }
      }
      return null;
    };

    const probeAsset = async (url: string, expectedPrefix: string | null): Promise<boolean> => {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (!res.ok) return false;
        const ct = (res.headers.get('content-type') ?? '').toLowerCase();
        if (ct.includes('text/html')) return false;
        if (expectedPrefix && ct && !ct.startsWith(expectedPrefix)) return false;
        return true;
      } catch {
        return false;
      }
    };

    const buildCurvedFacePatch = (): THREE.BufferGeometry => {
      const geo = new THREE.PlaneGeometry(0.175, 0.195, 10, 10);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const rx = 0.128 * 0.95 + 0.005;
      const ry = 0.128 * 1.06 + 0.005;
      const rz = 0.128 * 0.98 + 0.005;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const nx = Math.min(0.92, Math.abs(x) / rx);
        const ny = Math.min(0.92, Math.abs(y) / ry);
        const radSq = Math.min(0.96, nx * nx + ny * ny);
        const z = rz * Math.sqrt(Math.max(0.04, 1 - radSq));
        pos.setZ(i, z);
      }
      geo.computeVertexNormals();
      return geo;
    };

    for (let i = 0; i < entries.length; i++) {
      if (disposed) return;
      const entry = entries[i];
      const actor = pickUniqueActor(entry.role);
      if (!actor) continue;
      const basePath = `/faces/${encodeURIComponent(entry.id)}`;

      // 1) Try 3D head.glb first
      if (entry.headGlb !== false) {
        const headUrl = `${basePath}/head.glb`;
        const exists = await probeAsset(headUrl, null);
        if (disposed) return;
        if (exists) {
          try {
            const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
            const loader = new GLTFLoader();
            const gltf = await loader.loadAsync(headUrl);
            if (disposed) {
              disposeObject3D(gltf.scene);
              return;
            }
            const wrapper = new THREE.Group();
            const box = new THREE.Box3().setFromObject(gltf.scene);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);
            const maxDim = Math.max(0.001, size.y);
            const normScale = 0.265 / maxDim;
            gltf.scene.scale.setScalar(normScale);
            gltf.scene.position.set(-center.x * normScale, -center.y * normScale + 0.008, -center.z * normScale);
            gltf.scene.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.castShadow = false;
                obj.receiveShadow = false;
                if (obj.geometry) customFaceGeos.push(obj.geometry);
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach((m) => {
                  if (!m) return;
                  customFaceMats.push(m);
                  if ('map' in m && m.map instanceof THREE.Texture) {
                    customFaceTextures.push(m.map);
                  }
                });
              }
            });
            wrapper.add(gltf.scene);
            actor.headGroup.add(wrapper);
            actor.customHeadRoot = wrapper;
            actor.customHeadLoaded = true;
            actor.defaultHeadGroup.visible = false;
            continue;
          } catch {
            // Gracefully fall back to face.webp or default procedural head
          }
        }
      }

      // 2) Fallback: front-facing face.webp texture patch
      if (entry.faceTexture !== false) {
        const texUrl = `${basePath}/face.webp`;
        const exists = await probeAsset(texUrl, 'image/');
        if (disposed) return;
        if (exists) {
          try {
            const loader = new THREE.TextureLoader();
            const tex = await loader.loadAsync(texUrl);
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 2;
            const patchGeo = buildCurvedFacePatch();
            const patchMat = new THREE.MeshStandardMaterial({
              map: tex,
              roughness: 0.78,
              metalness: 0.0,
              transparent: true,
              alphaTest: 0.08,
            });
            const patch = new THREE.Mesh(patchGeo, patchMat);
            patch.position.set(0, -0.004, 0);
            actor.headGroup.add(patch);
            actor.customFaceMesh = patch;
            actor.customFaceLoaded = true;
            actor.defaultFaceFeaturesGroup.visible = false;
            customFaceGeos.push(patchGeo);
            customFaceMats.push(patchMat);
            customFaceTextures.push(tex);
          } catch {
            // Leave default random procedural face untouched
          }
        }
      }
    }
  };
  void applyClassmateFaces();

  const setVisible = (visible: boolean): void => {
    explicitVisible = visible;
    group.visible = visible;
  };

  const getAnchor = (key: 'guard' | 'teacher1' | 'teacher2'): { x: number; y: number; z: number } | null => {
    const idx = key === 'guard' ? 14 : key === 'teacher1' ? 0 : 1;
    const actor = actors[idx];
    if (!actor) return null;
    return {
      x: actor.root.position.x,
      y: actor.root.position.y,
      z: actor.root.position.z,
    };
  };

  const update = (
    dt: number,
    phase: SchedulePhase,
    suspended: boolean,
    enabled = explicitVisible,
    player?: NpcPlayerContext,
  ): void => {
    explicitVisible = enabled;
    const isNight = phase === 'tun';
    const shouldShow = enabled && !isNight;
    group.visible = shouldShow;
    if (!shouldShow || suspended || dt <= 0) return;

    frameCounter++;
    const activePhase = phase as Exclude<SchedulePhase, 'tun'>;
    const clampedDt = Math.min(dt, 0.05);
    const isLow = player?.quality === 'low';
    if (runWarnCooldown > 0) runWarnCooldown -= clampedDt;
    if (skipWarnCooldown > 0) skipWarnCooldown -= clampedDt;

    // --- Stage 7: Teacher reactions (corridor running, skipping class, late classroom arrival) ---
    if (player?.onReaction && sameFloorAnyTeacher(player, actors)) {
      const inMainCorridor = Math.abs(player.z) < 2.2 && Math.abs(player.x) < 30 && player.y > 0.5;
      if (inMainCorridor) {
        const nearTeacher = actors.find(
          (act) =>
            act.role === 'teacher' &&
            Math.abs(player.y - (act.baseY + 1.6)) < 1.9 &&
            Math.hypot(player.x - act.root.position.x, player.z - act.root.position.z) < 6.8,
        );
        if (nearTeacher) {
          if (player.speed > 3.2 && runWarnCooldown <= 0) {
            runWarnCooldown = 12;
            player.onReaction('runWarning', 'O‘qituvchi');
          } else if (activePhase === 'dars' && skipWarnCooldown <= 0 && nearTeacher.id === 2) {
            skipWarnCooldown = 18;
            player.onReaction('skipClass', 'Navbatchi o‘qituvchi');
          }
        }
      }

      // Late entry warning when player enters active Room 101 or 201 > 3 game minutes into class
      if (activePhase === 'dars' && typeof player.lessonMinutesElapsed === 'number' && player.lessonMinutesElapsed >= 3) {
        const activeRooms = [
          { room: room1, key: 'r1', speaker: 'O‘qituvchi (101)' },
          { room: room2, key: 'r2', speaker: 'O‘qituvchi (201)' },
        ];
        for (const item of activeRooms) {
          if (!item.room) continue;
          const ry = floorY(item.room.f);
          const inside =
            Math.abs(player.y - (ry + 1.6)) < 1.8 &&
            player.x > item.room.x0 + 0.3 &&
            player.x < item.room.x1 - 0.3 &&
            player.z > item.room.z0 + 0.3 &&
            player.z < item.room.z1 - 0.3;
          if (inside) {
            const lessonBucket = `${player.dayIndex}-${item.key}-${Math.floor((player.lessonMinutesElapsed ?? 0) / 45)}`;
            if (lastLateWarnKey !== lessonBucket) {
              lastLateWarnKey = lessonBucket;
              player.onReaction('lateEntry', item.speaker);
            }
          }
        }
      }
    }

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.appliedPhase !== activePhase) {
        applyActivity(a, activePhase, a.appliedPhase === null);
      }

      // Smoothly walk along bell transition route (never teleport!) — runs even if far from player
      if (a.transitionQueue.length > 0 && a.pendingPhase) {
        const wp = a.transitionQueue[0];
        const dx = wp.x - a.root.position.x;
        const dy = wp.y - a.baseY;
        const dz = wp.z - a.root.position.z;
        const d = Math.hypot(dx, dz);
        const speed = a.role === 'student' ? 2.25 : 1.75;
        if (d < 0.35) {
          a.root.position.set(wp.x, wp.y, wp.z);
          a.baseY = wp.y;
          a.transitionQueue.shift();
          if (a.transitionQueue.length === 0) {
            applyActivity(a, a.pendingPhase, true);
          }
        } else {
          const step = Math.min(d, speed * clampedDt);
          a.root.position.x += (dx / d) * step;
          a.root.position.z += (dz / d) * step;
          if (Math.abs(dy) > 0.01) {
            const yStep = (Math.abs(dy) / Math.max(0.2, d)) * step;
            a.baseY += Math.sign(dy) * Math.min(Math.abs(dy), yStep);
          }
          a.root.position.y = a.baseY;
          const targetYaw = Math.atan2(dx, dz);
          a.yaw = lerpAngle(a.yaw, targetYaw, clampedDt * 8);
          a.root.rotation.y = a.yaw;
          a.walkPhase += speed * clampedDt * 3.1;
          const swing = Math.sin(a.walkPhase) * 0.56;
          a.leftLegPivot.rotation.x = swing;
          a.rightLegPivot.rotation.x = -swing;
          a.leftKneePivot.rotation.x = Math.max(0, -swing * 0.55);
          a.rightKneePivot.rotation.x = Math.max(0, swing * 0.55);
          a.leftArmPivot.rotation.x = -swing * 0.48;
          a.rightArmPivot.rotation.x = swing * 0.48;
          a.bodyGroup.position.y = Math.abs(Math.cos(a.walkPhase)) * 0.025;
        }
        continue;
      }

      // --- Distance-based LOD visibility & animation throttling ---
      let distToPlayer = 999;
      let horizDist = 999;
      let sameFloor = false;
      if (player) {
        const pdx = player.x - a.root.position.x;
        const pdz = player.z - a.root.position.z;
        horizDist = Math.hypot(pdx, pdz);
        distToPlayer = Math.hypot(pdx, player.y - (a.root.position.y + 1.0), pdz);
        sameFloor = Math.abs(player.y - (a.baseY + 1.6)) < 1.9;
      }

      if (isLow && distToPlayer > 36) {
        a.root.visible = false;
        continue;
      }
      a.root.visible = true;

      // Stage 8: Distance LOD swap for custom classmate heads/faces
      if (a.customHeadLoaded && a.customHeadRoot) {
        const lodDist = isLow
          ? FACE_ASSET_BUDGET.lodSwapDistanceLow
          : FACE_ASSET_BUDGET.lodSwapDistanceHigh;
        const useCustom = distToPlayer <= lodDist;
        a.customHeadRoot.visible = useCustom;
        a.defaultHeadGroup.visible = !useCustom;
      } else if (a.customFaceLoaded && a.customFaceMesh) {
        const lodDist = isLow
          ? FACE_ASSET_BUDGET.lodSwapDistanceLow
          : FACE_ASSET_BUDGET.lodSwapDistanceHigh;
        const useCustom = distToPlayer <= lodDist;
        a.customFaceMesh.visible = useCustom;
        a.defaultFaceFeaturesGroup.visible = !useCustom;
      }

      // Throttle far animations cleanly (zero wasted CPU across distant rooms!)
      if (distToPlayer > 38) {
        continue;
      } else if (distToPlayer > 18) {
        a.distFrameSkip++;
        if ((a.distFrameSkip + a.id) % 3 !== 0) continue;
      }

      a.idlePhase += clampedDt * 1.45;
      const act = a.active;

      // --- Greeting sprite fade timer ---
      if (a.greetTimer > 0) {
        a.greetTimer -= clampedDt;
        const mat = a.greetSprite.material as THREE.SpriteMaterial;
        if (a.greetTimer <= 0) {
          a.greetSprite.visible = false;
          mat.opacity = 0;
        } else {
          a.greetSprite.visible = true;
          const fadeIn = Math.min(1, (2.4 - a.greetTimer) / 0.25);
          const fadeOut = Math.min(1, a.greetTimer / 0.45);
          mat.opacity = Math.min(fadeIn, fadeOut);
          a.greetSprite.position.y = 1.95 + (1 - fadeIn) * 0.08;
        }
      }

      if (a.waveTimer > 0) {
        a.waveTimer -= clampedDt;
      }

      // --- Once-per-day greeting trigger when player enters 3.2m on the same floor ---
      if (
        player &&
        sameFloor &&
        horizDist < 3.2 &&
        horizDist > 0.7 &&
        act.kind !== 'sitDesk' &&
        act.kind !== 'teach' &&
        a.lastGreetDay !== player.dayIndex
      ) {
        a.lastGreetDay = player.dayIndex;
        a.greetTimer = 2.4;
        if (act.kind !== 'sweep') {
          a.waveTimer = 1.4;
        }
      }

      // --- Sprint bump recoil when player runs straight into an NPC ---
      if (
        player &&
        sameFloor &&
        player.speed > 3.2 &&
        horizDist < 0.74 &&
        act.kind !== 'sitDesk' &&
        act.kind !== 'sitBench' &&
        a.recoilTimer <= 0
      ) {
        const inv = horizDist > 0.001 ? 1 / horizDist : 1;
        a.recoilDirX = (a.root.position.x - player.x) * inv;
        a.recoilDirZ = (a.root.position.z - player.z) * inv;
        a.recoilTimer = 0.55;
      }

      if (a.recoilTimer > 0) {
        a.recoilTimer -= clampedDt;
        const p = Math.sin(clamp(a.recoilTimer / 0.55, 0, 1) * Math.PI);
        a.bodyGroup.rotation.x = -p * 0.22;
        if (a.recoilTimer <= 0) {
          a.bodyGroup.rotation.x = 0;
        }
      }

      // Helper: natural head turn toward player within 4m (clamped ±55° so neck never twists!)
      const applyHeadLook = (fallbackYaw: number, fallbackPitch: number) => {
        if (player && sameFloor && horizDist < 4.0 && horizDist > 0.2) {
          const toPlayerYaw = Math.atan2(player.x - a.root.position.x, player.z - a.root.position.z);
          const rel = clamp(angleDiff(a.root.rotation.y, toPlayerYaw), -0.95, 0.95);
          a.headGroup.rotation.y = lerpAngle(a.headGroup.rotation.y, rel, clampedDt * 6.5);
          a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, -0.04, clampedDt * 5);
        } else {
          a.headGroup.rotation.y = lerpAngle(a.headGroup.rotation.y, fallbackYaw, clampedDt * 4.5);
          a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, fallbackPitch, clampedDt * 4);
        }
      };

      // Friendly right-hand wave helper (when idle/walking/guarding)
      const applyWaveIfActive = (): boolean => {
        if (a.waveTimer <= 0) return false;
        const w = Math.sin(a.idlePhase * 7.5);
        a.rightArmPivot.rotation.x = -1.95;
        a.rightArmPivot.rotation.z = -0.35 + w * 0.22;
        a.rightElbowPivot.rotation.x = -0.45 + w * 0.12;
        return true;
      };

      if (act.kind === 'sitDesk') {
        a.headGroup.rotation.y = Math.sin(a.idlePhase * 0.65) * 0.16;
        a.headGroup.rotation.x = 0.08 + Math.sin(a.idlePhase * 0.9) * 0.07;
        a.rightElbowPivot.rotation.x = -0.82 + Math.sin(a.idlePhase * 2.2) * 0.08;
        continue;
      }

      if (act.kind === 'sitBench') {
        applyHeadLook(Math.sin(a.idlePhase * 0.55) * 0.3, Math.sin(a.idlePhase * 0.4) * 0.04);
        if (!applyWaveIfActive()) {
          a.rightArmPivot.rotation.x = -0.22;
          a.rightArmPivot.rotation.z = 0;
          a.rightElbowPivot.rotation.x = -0.95;
        }
        continue;
      }

      if (act.kind === 'teach') {
        const wave = Math.sin(a.idlePhase * 1.25);
        a.headGroup.rotation.y = wave * 0.35;
        a.headGroup.rotation.x = -0.02 + Math.sin(a.idlePhase * 0.7) * 0.05;
        a.leftArmPivot.rotation.x = -0.45 - Math.max(0, wave) * 0.55;
        a.leftArmPivot.rotation.z = -0.15 - Math.max(0, -wave) * 0.18;
        a.leftElbowPivot.rotation.x = -0.55 - Math.sin(a.idlePhase * 1.6) * 0.22;
        a.rightArmPivot.rotation.x = -0.18;
        a.rightElbowPivot.rotation.x = -0.48;
        a.root.rotation.y = a.yaw + Math.sin(a.idlePhase * 0.45) * 0.28;
        continue;
      }

      if (act.kind === 'guard') {
        applyHeadLook(Math.sin(a.idlePhase * 0.35) * 0.38, 0);
        if (!applyWaveIfActive()) {
          a.leftArmPivot.rotation.x = -0.08;
          a.leftElbowPivot.rotation.x = -0.25;
          a.rightArmPivot.rotation.x = -0.08;
          a.rightArmPivot.rotation.z = 0;
          a.rightElbowPivot.rotation.x = -0.25;
        }
        continue;
      }

      if (act.kind === 'chat') {
        applyHeadLook(Math.sin(a.idlePhase * 0.9) * 0.2, Math.sin(a.idlePhase * 1.8) * 0.06);
        const g = Math.sin(a.idlePhase * 1.1);
        a.leftArmPivot.rotation.x = -0.18 - Math.max(0, g) * 0.28;
        a.leftElbowPivot.rotation.x = -0.45 - Math.max(0, g) * 0.22;
        if (!applyWaveIfActive()) {
          a.rightArmPivot.rotation.x = -0.12 - Math.max(0, -g) * 0.22;
          a.rightArmPivot.rotation.z = 0;
          a.rightElbowPivot.rotation.x = -0.35;
        }
        continue;
      }

      // --- Purposeful graph walking & sweeping ---
      const isSweeper = act.kind === 'sweep';
      const paceMult = activePhase === 'dars' ? 0.65 : activePhase === 'tanaffus' ? 1.12 : 0.95;

      if (isSweeper && a.broomPivot) {
        const sweep = Math.sin(a.idlePhase * 3.1);
        a.broomPivot.rotation.z = sweep * 0.24;
        a.broomPivot.rotation.x = 0.28 + Math.abs(sweep) * 0.05;
        a.leftArmPivot.rotation.x = -0.62;
        a.leftElbowPivot.rotation.x = -0.42 + sweep * 0.14;
        a.rightArmPivot.rotation.x = -0.58;
        a.rightElbowPivot.rotation.x = -0.52 - sweep * 0.14;
      }

      if (a.pauseTimer > 0) {
        a.pauseTimer -= clampedDt;
        if (!isSweeper) {
          resetWalkPose(a, Math.pow(0.08, clampedDt));
          applyWaveIfActive();
        } else {
          a.leftLegPivot.rotation.x *= Math.pow(0.08, clampedDt);
          a.rightLegPivot.rotation.x *= Math.pow(0.08, clampedDt);
          a.leftKneePivot.rotation.x *= Math.pow(0.08, clampedDt);
          a.rightKneePivot.rotation.x *= Math.pow(0.08, clampedDt);
        }
        applyHeadLook(Math.sin(a.idlePhase) * 0.22, 0);
        if (a.pauseTimer <= 0) {
          a.prevNodeId = a.currentNodeId;
          a.targetNodeId = chooseNextNode(a, act.graph);
          a.stuckTimer = 0;
        }
        continue;
      }

      const target = act.graph[a.targetNodeId];
      if (!target) {
        a.pauseTimer = 1.0;
        continue;
      }

      const dx = target.x - a.root.position.x;
      const dz = target.z - a.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.22) {
        a.currentNodeId = a.targetNodeId;
        if (Math.random() < (target.pauseWeight ?? 0.35)) {
          a.pauseTimer = a.role === 'teacher' ? 2.0 + Math.random() * 1.8 : isSweeper ? 2.6 : 1.0 + Math.random() * 1.5;
        } else {
          a.prevNodeId = a.currentNodeId;
          a.targetNodeId = chooseNextNode(a, act.graph);
          a.stuckTimer = 0;
        }
        continue;
      }

      let dirX = dx / dist;
      let dirZ = dz / dist;

      // Yield / step gently around the player if player stands right in the path
      if (player && sameFloor && horizDist > 0.01 && horizDist < 1.5) {
        const ox = a.root.position.x - player.x;
        const oz = a.root.position.z - player.z;
        const push = (1.5 - horizDist) / 1.5;
        dirX += (ox / horizDist) * push * 0.95;
        dirZ += (oz / horizDist) * push * 0.95;
        const len = Math.hypot(dirX, dirZ) || 1;
        dirX /= len;
        dirZ /= len;
      }

      // Separation steering from nearby walking NPCs on the same floor
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < actors.length; j++) {
        if (i === j) continue;
        const other = actors[j];
        if (Math.abs(other.baseY - a.baseY) > 1.2) continue;
        const ox = a.root.position.x - other.root.position.x;
        const oz = a.root.position.z - other.root.position.z;
        const od = Math.hypot(ox, oz);
        const minSpace = a.radius + other.radius + 0.35;
        if (od > 0.001 && od < minSpace) {
          const push = (minSpace - od) / minSpace;
          sepX += (ox / od) * push * 0.65;
          sepZ += (oz / od) * push * 0.65;
        }
      }
      if (sepX !== 0 || sepZ !== 0) {
        dirX += sepX;
        dirZ += sepZ;
        const len = Math.hypot(dirX, dirZ) || 1;
        dirX /= len;
        dirZ /= len;
      }

      const step = Math.min(dist, act.speed * (isSweeper ? 1.0 : paceMult) * clampedDt);
      const curX = a.root.position.x;
      const curZ = a.root.position.z;
      const candX = curX + dirX * step;
      const candZ = curZ + dirZ * step;

      let moved = false;
      if (!collidesAt(candX, candZ, a.baseY, a.radius, colliders)) {
        a.root.position.x = candX;
        a.root.position.z = candZ;
        moved = true;
      } else if (!collidesAt(candX, curZ, a.baseY, a.radius, colliders)) {
        a.root.position.x = candX;
        moved = true;
      } else if (!collidesAt(curX, candZ, a.baseY, a.radius, colliders)) {
        a.root.position.z = candZ;
        moved = true;
      }

      if (!moved) {
        a.stuckTimer += clampedDt;
        if (a.stuckTimer > 0.45) {
          const back = a.prevNodeId;
          a.prevNodeId = a.targetNodeId;
          a.targetNodeId = back && act.graph[back] ? back : a.currentNodeId;
          a.pauseTimer = 0.6;
          a.stuckTimer = 0;
        }
        if (!isSweeper) resetWalkPose(a, Math.pow(0.08, clampedDt));
        continue;
      }

      a.stuckTimer = 0;
      a.root.position.y = a.baseY;
      const desiredYaw = Math.atan2(dirX, dirZ);
      a.yaw = lerpAngle(a.yaw, desiredYaw, clampedDt * 8.5);
      a.root.rotation.y = a.yaw;
      applyHeadLook(0, 0);

      const cadence = (4.5 + act.speed * 2.2) * (isSweeper ? 0.95 : paceMult);
      a.walkPhase += clampedDt * cadence;
      const s = Math.sin(a.walkPhase);
      const legAmp = isSweeper ? 0.28 : 0.46;

      a.leftLegPivot.rotation.x = -s * legAmp;
      a.rightLegPivot.rotation.x = s * legAmp;
      a.leftKneePivot.rotation.x = Math.max(0, Math.sin(a.walkPhase - 0.55)) * (isSweeper ? 0.3 : 0.52);
      a.rightKneePivot.rotation.x = Math.max(0, Math.sin(a.walkPhase + Math.PI - 0.55)) * (isSweeper ? 0.3 : 0.52);

      if (!isSweeper) {
        a.leftArmPivot.rotation.x = s * legAmp * 0.72;
        a.leftElbowPivot.rotation.x = -0.18 - Math.max(0, s) * 0.25;
        if (!applyWaveIfActive()) {
          a.rightArmPivot.rotation.x = -s * legAmp * 0.72;
          a.rightArmPivot.rotation.z = 0;
          a.rightElbowPivot.rotation.x =
            a.role === 'teacher' ? -0.45 : -0.18 - Math.max(0, -s) * 0.25;
        }
      }

      a.bodyGroup.position.y = Math.abs(Math.cos(a.walkPhase)) * 0.022;
      a.bodyGroup.rotation.z = s * 0.018;
    }

    if (player) updateAvatars(clampedDt, player);
    else updateAvatars(clampedDt, { x: 1e6, y: 0, z: 1e6, quality: 'medium' });

    // Keep unused variable warning away if linter checks it
    void frameCounter;
  };

  const dispose = (): void => {
    disposed = true;
    avatarLoader.dispose();
    allGeos.forEach((g) => g.dispose());
    allMats.forEach((m) => m.dispose());
    extraMats.forEach((m) => m.dispose());
    customFaceGeos.forEach((g) => g.dispose());
    customFaceMats.forEach((m) => m.dispose());
    customFaceTextures.forEach((t) => t.dispose());
    shadowTex.dispose();
    greetTex.dispose();
    guardGreetTex.dispose();
  };

  /** Put everyone straight at their place for the current phase (used for screenshots and tests). */
  const snapToPlaces = (): void => {
    for (const a of actors) {
      a.transitionQueue.length = 0;
      const ph = a.pendingPhase ?? a.appliedPhase;
      if (ph) applyActivity(a, ph, true);
    }
  };

  return { group, setVisible, getAnchor, update, dispose, snapToPlaces };
}

function sameFloorAnyTeacher(player: NpcPlayerContext, actors: NpcActor[]): boolean {
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (a.role === 'teacher' && Math.abs(player.y - (a.baseY + 1.6)) < 1.9) return true;
  }
  return false;
}
