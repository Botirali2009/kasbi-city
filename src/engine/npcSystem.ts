import * as THREE from 'three';
import { floorY } from './constants';
import type { CollisionBox, StudentChairSpec, TeacherStationSpec } from './geometryBuilder';
import type { RoomInfo } from '../types/scene';
import type { SchedulePhase } from '../sim/schedule';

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
  | { kind: 'walk'; graph: Record<string, GraphNode>; startNodeId: string; speed: number };

type NpcRoutineMap = Record<Exclude<SchedulePhase, 'tun'>, NpcActivity>;

interface NpcActor {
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
  role: 'student' | 'teacher';
  scale: number;
  radius: number;
  routines: NpcRoutineMap;
  appliedPhase: Exclude<SchedulePhase, 'tun'> | null;
  active: NpcActivity;
  // Walk state
  currentNodeId: string;
  targetNodeId: string;
  prevNodeId: string | null;
  walkPhase: number;
  pauseTimer: number;
  idlePhase: number;
  stuckTimer: number;
  yaw: number;
  baseY: number;
}

export interface NpcWorldData {
  colliders: CollisionBox[];
  rooms: RoomInfo[];
  studentChairs: StudentChairSpec[];
  teacherStations: TeacherStationSpec[];
}

export interface NpcSystemHandle {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  update: (dt: number, phase: SchedulePhase, suspended: boolean, enabled?: boolean) => void;
  dispose: () => void;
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

/** Converts chair yaw from furnitureHelpers (`atan2(-dirZ, dirX)`) to NPC facing yaw (`+Z` forward) */
function chairYawToNpcYaw(chairYaw: number): number {
  const dirX = Math.cos(chairYaw);
  const dirZ = -Math.sin(chairYaw);
  return Math.atan2(dirX, dirZ);
}

/** Picks up to `count` evenly spaced real chairs inside a classroom facing toward the teacher board (-X) */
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
  // Sort row-by-row from front to back so the front desks feel naturally populated
  inside.sort((a, b) => a.x - b.x || a.z - b.z);
  const out: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  if (inside.length === 0) return out;

  // Spread across available chairs instead of clumping only on one side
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
    thighGeo, kneeCapGeo, calfGeo, shoeGeo, shoeSoleGeo,
    shoulderGeo, upperArmGeo, forearmGeo, handGeo,
    bagBodyGeo, bagPocketGeo, bagStrapGeo, folderGeo, shadowGeo,
  ];
  const allMats: THREE.Material[] = [
    shadowMat, eyeMat, shirtWhiteMat, vestNavyMat, tieMat,
    pantsMat, skirtMat, shoeMat, shoeSoleMat, folderMat,
    ...skinMats, ...hairMats, ...teacherJacketMats, ...bagMats,
  ];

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

  // --- Exact verified courtyard park bench seats (matching src/world/streetAndYard.ts:600-606) ---
  const courtyardBenchSeats: Array<{ x: number; y: number; z: number; yaw: number }> = [
    { x: -11.35, y: extY, z: 16.75, yaw: Math.PI * 0.5 },  // facing +X plaza
    { x: -11.35, y: extY, z: 17.65, yaw: Math.PI * 0.5 },
    { x: 11.35, y: extY, z: 16.75, yaw: -Math.PI * 0.5 },  // facing -X plaza
    { x: 11.35, y: extY, z: 21.3, yaw: -Math.PI * 0.5 },
    { x: -7.15, y: extY, z: 33.5, yaw: Math.PI * 0.5 },    // facing +X avenue
    { x: 7.15, y: extY, z: 33.5, yaw: -Math.PI * 0.5 },    // facing -X avenue
  ];

  // --- Find real active classrooms for live lessons during 'dars' ---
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

  const createNpc = (
    idx: number,
    role: 'student' | 'teacher',
    routines: NpcRoutineMap,
  ) => {
    const isFemale = role === 'student' ? idx % 2 === 1 : idx % 2 === 0;
    const skinMat = skinMats[idx % skinMats.length];
    const hairMat = hairMats[idx % hairMats.length];
    const jacketMat =
      role === 'teacher'
        ? teacherJacketMats[idx % teacherJacketMats.length]
        : idx % 3 === 0
          ? vestNavyMat
          : shirtWhiteMat;
    const sleeveMat = role === 'teacher' ? jacketMat : shirtWhiteMat;

    const root = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.014;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Legs (Hip y=0.84 -> Thigh 0.40 -> Knee -> Calf 0.36 -> Shoe bottom -0.08 => exact y=0.00!)
    const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.095, 0.84, 0);
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.40, 0);
      const kneeCap = new THREE.Mesh(kneeCapGeo, pantsMat);
      const calf = new THREE.Mesh(calfGeo, pantsMat);
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.36, 0);
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      const sole = new THREE.Mesh(shoeSoleGeo, shoeSoleMat);
      shoeGroup.add(shoe, sole);
      knee.add(kneeCap, calf, shoeGroup);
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

    const tie = new THREE.Mesh(tieGeo, role === 'teacher' ? vestNavyMat : tieMat);
    tie.position.set(0, 1.19, 0.125);
    bodyGroup.add(tie);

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

    const makeArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.215, 1.30, 0);
      const cap = new THREE.Mesh(shoulderGeo, jacketMat);
      const upper = new THREE.Mesh(upperArmGeo, sleeveMat);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.26, 0);
      const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
      const hand = new THREE.Mesh(handGeo, skinMat);
      elbow.add(forearm, hand);

      if (role === 'teacher' && side === 1) {
        const folder = new THREE.Mesh(folderGeo, folderMat);
        folder.position.set(0.02, -0.21, 0.08);
        folder.rotation.set(0.35, 0, -0.15);
        elbow.add(folder);
      }

      shoulder.add(cap, upper, elbow);
      return { shoulder, elbow };
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    bodyGroup.add(leftArm.shoulder, rightArm.shoulder);

    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 1.39, 0);
    bodyGroup.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.52, 0);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.scale.set(0.95, 1.06, 0.98);
    headGroup.add(head);

    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.position.set(0, 0.015, -0.012);
    hairCap.scale.set(0.96, 1.04, 1.02);
    headGroup.add(hairCap);

    if (isFemale) {
      const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
      hairBack.position.set(0, -0.02, -0.095);
      headGroup.add(hairBack);
      if (idx % 4 === 1) {
        const pony = new THREE.Mesh(ponytailGeo, hairMat);
        pony.position.set(0, -0.05, -0.165);
        pony.rotation.x = 0.25;
        headGroup.add(pony);
      }
    }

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
    headGroup.add(leftEye, rightEye, leftBrow, rightBrow, nose);

    bodyGroup.add(headGroup);

    const scale = role === 'teacher' ? 1.06 : 0.94 + (idx % 3) * 0.032;
    root.scale.setScalar(scale);
    group.add(root);

    actors.push({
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
      yaw: 0,
      baseY: 0,
    });
  };

  // --- PURPOSEFUL SCHEDULE-DRIVEN ROSTER (14 NPCs) ---
  // Helper: fallback seat if a room wasn't found
  const fallbackDesk = (x: number, y: number, z: number): NpcActivity => ({
    kind: 'sitDesk', x, y, z, yaw: -Math.PI * 0.5, seatH: 0.44,
  });

  // 1) CLASS 1A TEACHER (Room 101): Teaches at board during 'dars', chats/walks atrium otherwise
  createNpc(0, 'teacher', {
    dars: { kind: 'teach', ...teacher1Spot },
    tanaffus: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_w9', speed: 0.92 },
    ertalab: { kind: 'chat', x: -0.9, y: f1, z: 3.4, yaw: Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_atr_n', speed: 0.88 },
  });

  // 2) CLASS 2A TEACHER (Room 201): Teaches at board during 'dars', patrols 2F corridor on breaks
  createNpc(1, 'teacher', {
    dars: { kind: 'teach', ...teacher2Spot },
    tanaffus: { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_w8', speed: 0.94 },
    ertalab: { kind: 'walk', graph: floor2Graph, startNodeId: 'f2_c', speed: 0.86 },
    'maktabdan keyin': { kind: 'chat', x: 0.6, y: f2, z: 0.1, yaw: Math.PI * 0.2 },
  });

  // 3) 1F HALL MONITOR TEACHER: Calmly oversees 1F corridor & atrium
  createNpc(2, 'teacher', {
    dars: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_atr_n', speed: 0.72 },
    tanaffus: { kind: 'walk', graph: floor1Graph, startNodeId: 'f1_e9', speed: 0.96 },
    ertalab: { kind: 'chat', x: 0.9, y: f1, z: 3.4, yaw: -Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: exteriorGraph, startNodeId: 'c_n', speed: 0.92 },
  });

  // 4) 2F LIBRARIAN / CURATOR TEACHER: Outside Library & Robotics in 2F Left Spine
  createNpc(3, 'teacher', {
    dars: { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_2', speed: 0.66 },
    tanaffus: { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_1', speed: 0.84 },
    ertalab: { kind: 'chat', x: -47.8, y: f2, z: -16.9, yaw: -Math.PI * 0.5 },
    'maktabdan keyin': { kind: 'walk', graph: leftSpine2FGraph, startNodeId: 'ls_2', speed: 0.7 },
  });

  // 5–9) CLASS 1A STUDENTS (5 students sitting in real Room 101 chairs during 'dars'!)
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

  // 10–14) CLASS 2A STUDENTS (5 students sitting in real Room 201 chairs during 'dars'!)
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

  const applyActivity = (a: NpcActor, phase: Exclude<SchedulePhase, 'tun'>) => {
    a.appliedPhase = phase;
    const act = a.routines[phase];
    a.active = act;
    a.stuckTimer = 0;
    a.pauseTimer = 0;
    a.headGroup.rotation.set(0, 0, 0);
    a.bodyGroup.rotation.set(0, 0, 0);

    if (act.kind === 'walk') {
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
      // Scale-aware seat drop so hips sit snugly on chair/bench top (0.44m)
      const drop = (act.seatH / a.scale) - 0.84 + 0.04;
      a.bodyGroup.position.set(0, drop, 0);
      a.shadow.visible = true;
      // Bent thighs forward (~-83°), shins straight down (+83°)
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
    } else if (act.kind === 'teach' || act.kind === 'chat') {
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

  const setVisible = (visible: boolean): void => {
    explicitVisible = visible;
    group.visible = visible;
  };

  const update = (
    dt: number,
    phase: SchedulePhase,
    suspended: boolean,
    enabled = explicitVisible,
  ): void => {
    explicitVisible = enabled;
    const isNight = phase === 'tun';
    const shouldShow = enabled && !isNight;
    group.visible = shouldShow;
    if (!shouldShow || suspended || dt <= 0) return;

    const activePhase = phase as Exclude<SchedulePhase, 'tun'>;
    const clampedDt = Math.min(dt, 0.05);

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.appliedPhase !== activePhase) {
        applyActivity(a, activePhase);
      }

      a.idlePhase += clampedDt * 1.45;
      const act = a.active;

      if (act.kind === 'sitDesk') {
        // Subtle attentive classroom animations: looking at teacher / writing notes
        a.headGroup.rotation.y = Math.sin(a.idlePhase * 0.65) * 0.16;
        a.headGroup.rotation.x = 0.08 + Math.sin(a.idlePhase * 0.9) * 0.07;
        a.rightElbowPivot.rotation.x = -0.82 + Math.sin(a.idlePhase * 2.2) * 0.08;
        continue;
      }

      if (act.kind === 'sitBench') {
        // Relaxed bench posture looking around courtyard
        a.headGroup.rotation.y = Math.sin(a.idlePhase * 0.55) * 0.3;
        a.headGroup.rotation.x = Math.sin(a.idlePhase * 0.4) * 0.04;
        continue;
      }

      if (act.kind === 'teach') {
        // Expressive teacher explaining the lesson in front of the smartboard
        const wave = Math.sin(a.idlePhase * 1.25);
        a.headGroup.rotation.y = wave * 0.35;
        a.headGroup.rotation.x = -0.02 + Math.sin(a.idlePhase * 0.7) * 0.05;
        // Left arm gestures toward the board and students
        a.leftArmPivot.rotation.x = -0.45 - Math.max(0, wave) * 0.55;
        a.leftArmPivot.rotation.z = -0.15 - Math.max(0, -wave) * 0.18;
        a.leftElbowPivot.rotation.x = -0.55 - Math.sin(a.idlePhase * 1.6) * 0.22;
        // Right arm holds the lesson folder naturally
        a.rightArmPivot.rotation.x = -0.18;
        a.rightElbowPivot.rotation.x = -0.48;
        a.root.rotation.y = a.yaw + Math.sin(a.idlePhase * 0.45) * 0.28;
        continue;
      }

      if (act.kind === 'chat') {
        // Friendly standing conversation with gentle nods & hand movement
        a.headGroup.rotation.y = Math.sin(a.idlePhase * 0.9) * 0.2;
        a.headGroup.rotation.x = Math.sin(a.idlePhase * 1.8) * 0.06;
        const g = Math.sin(a.idlePhase * 1.1);
        a.leftArmPivot.rotation.x = -0.18 - Math.max(0, g) * 0.28;
        a.leftElbowPivot.rotation.x = -0.45 - Math.max(0, g) * 0.22;
        a.rightArmPivot.rotation.x = -0.12 - Math.max(0, -g) * 0.22;
        a.rightElbowPivot.rotation.x = -0.35;
        continue;
      }

      // --- Purposeful graph walking with real AABB collision & NPC separation ---
      const paceMult = activePhase === 'dars' ? 0.65 : activePhase === 'tanaffus' ? 1.12 : 0.95;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= clampedDt;
        resetWalkPose(a, Math.pow(0.08, clampedDt));
        a.headGroup.rotation.y = Math.sin(a.idlePhase) * 0.22;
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
          a.pauseTimer = a.role === 'teacher' ? 2.0 + Math.random() * 1.8 : 1.0 + Math.random() * 1.5;
        } else {
          a.prevNodeId = a.currentNodeId;
          a.targetNodeId = chooseNextNode(a, act.graph);
          a.stuckTimer = 0;
        }
        continue;
      }

      let dirX = dx / dist;
      let dirZ = dz / dist;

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

      const step = Math.min(dist, act.speed * paceMult * clampedDt);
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
        resetWalkPose(a, Math.pow(0.08, clampedDt));
        continue;
      }

      a.stuckTimer = 0;
      a.root.position.y = a.baseY;
      const desiredYaw = Math.atan2(dirX, dirZ);
      a.yaw = lerpAngle(a.yaw, desiredYaw, clampedDt * 8.5);
      a.root.rotation.y = a.yaw;
      a.headGroup.rotation.y *= Math.pow(0.05, clampedDt);

      const cadence = (4.5 + act.speed * 2.2) * paceMult;
      a.walkPhase += clampedDt * cadence;
      const s = Math.sin(a.walkPhase);
      const legAmp = 0.46;

      a.leftLegPivot.rotation.x = -s * legAmp;
      a.rightLegPivot.rotation.x = s * legAmp;
      a.leftKneePivot.rotation.x = Math.max(0, Math.sin(a.walkPhase - 0.55)) * 0.52;
      a.rightKneePivot.rotation.x = Math.max(0, Math.sin(a.walkPhase + Math.PI - 0.55)) * 0.52;
      a.leftArmPivot.rotation.x = s * legAmp * 0.72;
      a.rightArmPivot.rotation.x = -s * legAmp * 0.72;
      a.leftElbowPivot.rotation.x = -0.18 - Math.max(0, s) * 0.25;
      a.rightElbowPivot.rotation.x =
        a.role === 'teacher' ? -0.45 : -0.18 - Math.max(0, -s) * 0.25;

      a.bodyGroup.position.y = Math.abs(Math.cos(a.walkPhase)) * 0.022;
      a.bodyGroup.rotation.z = s * 0.018;
    }
  };

  const dispose = (): void => {
    allGeos.forEach((g) => g.dispose());
    allMats.forEach((m) => m.dispose());
    shadowTex.dispose();
  };

  return { group, setVisible, update, dispose };
}
