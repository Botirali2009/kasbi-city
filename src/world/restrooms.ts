import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CollisionBox, GeometryBuilder, RestroomStallSpec } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import {
  resolveArchitecturalZone,
  resolveSpatialBucketId,
  type ArchitecturalZone,
  type Interactable,
  type InteractableContext,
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

export interface RestroomCallbacks {
  getBladder: () => number;
  onFaucetToggle: (running: boolean, autoOff?: boolean) => void;
  onBinUse: (thrownCup: boolean, binTargetPos: THREE.Vector3) => void;
  onStallDoor: (opening: boolean, latched: boolean, blockedToast?: string) => void;
  onUseToilet: () => void;
  onSoapUse: () => void;
  onDryerChange: (running: boolean) => void;
}

export interface RestroomsHandle extends Stage2ModuleHandle {
  registerFaucets: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    callbacks: RestroomCallbacks,
  ) => void;
  resolveCollisions: (nx: number, nz: number, py: number, r: number, eyeH: number) => [number, number];
  update: (dt: number, px?: number, py?: number, pz?: number) => void;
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

/**
 * Sculpted ceramic toilet (origin at wall floor center, local +Z projects forward into stall):
 * - LatheGeometry tapered pedestal + rounded oval bowl
 * - Sculpted seat ring & raised rim
 * - Back ceramic cistern tank with rounded lid
 */
function createToiletCeramicGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.14, 0.05),
    new THREE.Vector2(0.105, 0.16),
    new THREE.Vector2(0.125, 0.25),
    new THREE.Vector2(0.185, 0.34),
    new THREE.Vector2(0.195, 0.405),
    new THREE.Vector2(0.17, 0.41),
    new THREE.Vector2(0.135, 0.36),
    new THREE.Vector2(0.08, 0.26),
    new THREE.Vector2(0.0, 0.24),
  ];
  const bowl = new THREE.LatheGeometry(pts, 20);
  bowl.scale(0.92, 1.0, 1.24);
  bowl.translate(0, 0, 0.38);
  parts.push(bowl);

  const seat = new THREE.TorusGeometry(0.165, 0.022, 8, 20);
  seat.rotateX(Math.PI * 0.5);
  seat.scale(0.95, 0.72, 1.22);
  seat.translate(0, 0.422, 0.385);
  parts.push(seat);

  const bridge = new THREE.BoxGeometry(0.28, 0.38, 0.24);
  bridge.translate(0, 0.2, 0.16);
  parts.push(bridge);

  const tank = new THREE.BoxGeometry(0.36, 0.4, 0.18);
  tank.translate(0, 0.61, 0.11);
  parts.push(tank);

  const lid = new THREE.BoxGeometry(0.38, 0.032, 0.2);
  lid.translate(0, 0.822, 0.11);
  parts.push(lid);

  return safeMerge(parts);
}

/** Chrome dual-flush button on top of cistern tank. */
function createToiletChromeGeo(): THREE.BufferGeometry {
  const btn = new THREE.CylinderGeometry(0.024, 0.024, 0.016, 12);
  btn.translate(0, 0.844, 0.11);
  return normalizeGeo(btn);
}

/** Realistic wall-mounted ceramic urinal (origin at wall floor, +Z projects forward). */
function createUrinalCeramicGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Rear flat wall-mounting wing plate
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.16, 0.56);
  backShape.quadraticCurveTo(-0.185, 0.85, -0.155, 1.12);
  backShape.quadraticCurveTo(0, 1.18, 0.155, 1.12);
  backShape.quadraticCurveTo(0.185, 0.85, 0.16, 0.56);
  backShape.quadraticCurveTo(0, 0.48, -0.16, 0.56);
  const backPlate = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 6,
  });
  backPlate.translate(0, 0, 0.01);
  parts.push(backPlate);

  // Curved projecting side cheeks framing the recessed open hollow front basin
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(0.0, 0.58);
  cheekShape.lineTo(0.11, 0.54);
  cheekShape.quadraticCurveTo(0.31, 0.56, 0.30, 0.72);
  cheekShape.quadraticCurveTo(0.24, 0.84, 0.12, 0.94);
  cheekShape.quadraticCurveTo(0.08, 1.06, 0.0, 1.1);
  cheekShape.closePath();
  for (const side of [-1, 1]) {
    const cheek = new THREE.ExtrudeGeometry(cheekShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 8,
    });
    cheek.rotateY(-Math.PI * 0.5);
    cheek.translate(side * 0.145 + 0.018, 0, 0.055);
    parts.push(cheek);
  }

  // Lower projecting scoop bowl (open half-Lathe concave basin facing UP and +Z)
  const bowlPts: THREE.Vector2[] = [
    new THREE.Vector2(0.02, 0.54),
    new THREE.Vector2(0.12, 0.55),
    new THREE.Vector2(0.185, 0.62),
    new THREE.Vector2(0.195, 0.70),
    new THREE.Vector2(0.165, 0.715),
    new THREE.Vector2(0.135, 0.64),
    new THREE.Vector2(0.06, 0.59),
    new THREE.Vector2(0.0, 0.585),
  ];
  const bowl = new THREE.LatheGeometry(bowlPts, 18, Math.PI * 0.5, Math.PI);
  bowl.rotateY(-Math.PI * 0.5);
  bowl.scale(0.95, 1.0, 1.32);
  bowl.translate(0, 0, 0.075);
  parts.push(bowl);

  // Curved inner back basin lip wall so front never shows seams
  const innerWall = new THREE.BoxGeometry(0.27, 0.42, 0.035);
  innerWall.translate(0, 0.86, 0.068);
  parts.push(innerWall);

  // Tapered ceramic underside P-trap shroud
  const shroud = new THREE.CylinderGeometry(0.11, 0.062, 0.19, 14);
  shroud.scale(1.12, 1.0, 0.95);
  shroud.translate(0, 0.48, 0.135);
  parts.push(shroud);

  return safeMerge(parts);
}

/** Chrome top sensor flush valve, feed pipe, and interior drain strainer for wall urinal. */
function createUrinalChromeGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pipe = new THREE.CylinderGeometry(0.013, 0.013, 0.19, 10);
  pipe.translate(0, 1.24, 0.065);
  parts.push(pipe);

  const collar = new THREE.CylinderGeometry(0.024, 0.026, 0.022, 12);
  collar.translate(0, 1.155, 0.065);
  parts.push(collar);

  const sensor = new THREE.BoxGeometry(0.088, 0.088, 0.028);
  sensor.translate(0, 1.36, 0.025);
  parts.push(sensor);

  // Drain strainer seated cleanly inside bottom of open scoop bowl
  const drain = new THREE.CylinderGeometry(0.038, 0.034, 0.009, 12);
  drain.translate(0, 0.594, 0.175);
  parts.push(drain);

  return safeMerge(parts);
}

/** Deep recessed hollow oval ceramic washbasin with rolled rim (origin at sink center on countertop Y, +Z toward user). */
function createSinkBasinGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.155),
    new THREE.Vector2(0.085, -0.148),
    new THREE.Vector2(0.155, -0.11),
    new THREE.Vector2(0.185, -0.025),
    new THREE.Vector2(0.195, 0.016),
    new THREE.Vector2(0.222, 0.018),
    new THREE.Vector2(0.225, -0.018),
    new THREE.Vector2(0.205, -0.022),
    new THREE.Vector2(0.195, -0.12),
    new THREE.Vector2(0.11, -0.168),
    new THREE.Vector2(0.0, -0.17),
  ];
  const basin = new THREE.LatheGeometry(pts, 22);
  basin.scale(1.16, 1.0, 0.88);
  return normalizeGeo(basin);
}

/** Curved chrome automatic sensor faucet, lever cap, deep drain strainer, and under-sink bottle trap. */
function createSensorFaucetGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.CylinderGeometry(0.022, 0.026, 0.034, 12);
  base.translate(0, 0.017, -0.178);
  parts.push(base);

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.028, -0.178),
    new THREE.Vector3(0, 0.135, -0.165),
    new THREE.Vector3(0, 0.165, -0.098),
    new THREE.Vector3(0, 0.132, -0.048),
  ]);
  parts.push(new THREE.TubeGeometry(spoutCurve, 12, 0.012, 8, false));

  // Aerator tip ring
  const tip = new THREE.CylinderGeometry(0.013, 0.012, 0.014, 10);
  tip.translate(0, 0.126, -0.046);
  parts.push(tip);

  // Small mixer handle beside base
  const lever = new THREE.BoxGeometry(0.012, 0.008, 0.048);
  lever.rotateX(-0.35);
  lever.translate(0.022, 0.042, -0.17);
  parts.push(lever);

  // Deep drain strainer inside bottom of hollow basin
  const drain = new THREE.CylinderGeometry(0.028, 0.026, 0.008, 12);
  drain.translate(0, -0.148, 0);
  parts.push(drain);

  // Overflow ring on rear inner wall of sink
  const overflow = new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10);
  overflow.rotateX(Math.PI * 0.5);
  overflow.translate(0, -0.045, -0.156);
  parts.push(overflow);

  // Under-sink chrome bottle trap & drain pipe going toward wall
  const downPipe = new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10);
  downPipe.translate(0, -0.23, 0);
  parts.push(downPipe);
  const trapBody = new THREE.CylinderGeometry(0.032, 0.032, 0.09, 12);
  trapBody.translate(0, -0.31, 0);
  parts.push(trapBody);
  const wallPipe = new THREE.CylinderGeometry(0.017, 0.017, 0.22, 10);
  wallPipe.rotateX(Math.PI * 0.5);
  wallPipe.translate(0, -0.295, -0.11);
  parts.push(wallPipe);

  return safeMerge(parts);
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/** Sculpted stainless-steel automatic wall hand dryer (rounded beveled housing + recessed air nozzle). */
function createHandDryerGeo(): THREE.BufferGeometry {
  const shell = new THREE.ExtrudeGeometry(createRoundedRectShape(0.24, 0.28, 0.036), {
    depth: 0.135,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 4,
  });
  const nozzle = new THREE.CylinderGeometry(0.022, 0.016, 0.024, 12);
  nozzle.translate(0, -0.145, 0.075);
  return safeMerge([shell, nozzle]);
}

/** Sculpted beveled wall liquid soap dispenser with curved push bar. */
function createSoapDispenserGeo(): THREE.BufferGeometry {
  const body = new THREE.ExtrudeGeometry(createRoundedRectShape(0.11, 0.2, 0.022), {
    depth: 0.088,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 4,
  });
  const nozzle = new THREE.CylinderGeometry(0.007, 0.006, 0.026, 8);
  nozzle.translate(0, -0.112, 0.055);
  return safeMerge([body, nozzle]);
}

/** Sculpted paper towel dispenser cabinet with curved lower dispense lip. */
function createTowelBoxGeo(): THREE.BufferGeometry {
  const body = new THREE.ExtrudeGeometry(createRoundedRectShape(0.27, 0.33, 0.024), {
    depth: 0.115,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 4,
  });
  return normalizeGeo(body);
}

/** Tapered stainless restroom pedal bin body (LatheGeometry). */
function createRestroomBinBodyGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.128, 0.004),
    new THREE.Vector2(0.132, 0.03),
    new THREE.Vector2(0.146, 0.415),
    new THREE.Vector2(0.154, 0.425),
    new THREE.Vector2(0.154, 0.44),
    new THREE.Vector2(0.14, 0.44),
    new THREE.Vector2(0.134, 0.4),
    new THREE.Vector2(0.118, 0.03),
    new THREE.Vector2(0.0, 0.03),
  ];
  return normalizeGeo(new THREE.LatheGeometry(pts, 18));
}

/** Dark matte inner liner sleeve for restroom bins so opening the lid shows hollow interior depth. */
function createRestroomBinLinerGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.034),
    new THREE.Vector2(0.114, 0.034),
    new THREE.Vector2(0.13, 0.395),
    new THREE.Vector2(0.125, 0.395),
    new THREE.Vector2(0.11, 0.038),
    new THREE.Vector2(0.0, 0.038),
  ];
  return normalizeGeo(new THREE.LatheGeometry(pts, 16));
}

/** Sculpted domed restroom bin lid pivoted at rear hinge (z = 0 -> front +0.28). */
function createRestroomBinLidGeo(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.148, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  dome.scale(1, 0.42, 1);
  dome.translate(0, 0, 0.142);
  return normalizeGeo(dome);
}

/** Brushed chrome stall privacy latch bezel + two-sided pull knob around origin. */
function createStallHardwareGeo(): THREE.BufferGeometry {
  const housing = new THREE.CylinderGeometry(0.028, 0.028, 0.056, 12);
  housing.rotateX(Math.PI * 0.5);
  const knob = new THREE.BoxGeometry(0.022, 0.068, 0.078);
  knob.translate(0, -0.078, 0);
  return safeMerge([housing, knob]);
}

function isPlayerInsideStallBounds(
  px: number,
  pyFloor: number,
  pz: number,
  spec: RestroomStallSpec,
): boolean {
  if (Math.abs(pyFloor - (spec.y0 - 0.14)) > 1.2) return false;
  const [x0, z0, x1, z1] = spec.bounds;
  return px >= x0 && px <= x1 && pz >= z0 && pz <= z1;
}

/**
 * Builds InstancedMesh Restroom Fixtures & Interactive Cubicle Stalls for all indoor & rear restrooms:
 * - Sculpted ceramic toilets, urinals, washbasins, sensor faucets, hand dryers, liquid soap & pedal bins
 * - Interactive swinging HPL stall doors with live occupied/vacant red-green latches, privacy lock & per-stall colliders
 */
export function buildRestroomFixtures(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): RestroomsHandle {
  const group = new THREE.Group();
  group.name = 'stage2-restroom-fixtures';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f8,
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dfe6,
    roughness: 0.14,
    metalness: 0.94,
    envMapIntensity: 1.35,
  });
  const dispenserMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaef,
    roughness: 0.3,
    metalness: 0.18,
  });
  const latchIndMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.1,
  });
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0xcfd5dc,
    roughness: 0.55,
    metalness: 0.35,
  });
  const waterStreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbf4ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.18,
    roughness: 0.06,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const binLinerMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.92, metalness: 0.05 });

  disposables.push(ceramicMat, chromeMat, dispenserMat, latchIndMat, ventMat, waterStreamMat, binLinerMat);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const cullChunks: RoomCullChunk[] = [];

  interface FaucetRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    streamMesh: THREE.Mesh;
    rippleMesh: THREE.Mesh;
    running: boolean;
    timer: number;
    phase: number;
    item: Interactable | null;
  }
  interface RestroomBinRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    lidInst: THREE.InstancedMesh;
    index: number;
    openAmount: number;
    holdTimer: number;
    phase: 'closed' | 'opening' | 'open' | 'closing';
  }
  interface StallRuntime {
    spec: RestroomStallSpec;
    hx: number;
    hz: number;
    w: number;
    h: number;
    baseYaw: number;
    open: boolean;
    lockedByPlayer: boolean;
    progress: number;
    closedBox: CollisionBox;
    doorInst: THREE.InstancedMesh;
    doorIdx: number;
    hwInst: THREE.InstancedMesh;
    indInst: THREE.InstancedMesh;
    hwIdx: number;
    doorItem: Interactable | null;
    doorPos: THREE.Vector3;
  }
  interface DryerRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    running: boolean;
    timer: number;
    item: Interactable | null;
  }
  interface SoapItemSpec {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }

  interface UrinalRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }

  const faucetRuntimes: FaucetRuntime[] = [];
  const binRuntimes: RestroomBinRuntime[] = [];
  const stallRuntimes: StallRuntime[] = [];
  const dryerRuntimes: DryerRuntime[] = [];
  const soapSpecs: SoapItemSpec[] = [];
  const urinalRuntimes: UrinalRuntime[] = [];

  const toiletGeo = createToiletCeramicGeo();
  const toiletChromeGeo = createToiletChromeGeo();
  const urinalGeo = createUrinalCeramicGeo();
  const urinalChromeGeo = createUrinalChromeGeo();
  const sinkBasinGeo = createSinkBasinGeo();
  const sinkFaucetGeo = createSensorFaucetGeo();
  const dryerGeo = createHandDryerGeo();
  const soapGeo = createSoapDispenserGeo();
  const towelGeo = createTowelBoxGeo();
  const binGeo = createRestroomBinBodyGeo();
  const binLinerGeo = createRestroomBinLinerGeo();
  const binLidGeo = createRestroomBinLidGeo();
  const stallDoorGeo = new THREE.BoxGeometry(1, 1, 0.038);
  stallDoorGeo.translate(0.5, 0.5, 0);
  const stallHardwareGeo = createStallHardwareGeo();
  const waterStreamGeo = new THREE.CylinderGeometry(0.0055, 0.0085, 0.275, 10);
  const waterRippleGeo = new THREE.RingGeometry(0.015, 0.055, 16);
  waterRippleGeo.rotateX(-Math.PI * 0.5);
  const ventGeo = new THREE.BoxGeometry(0.32, 0.02, 0.32);
  const latchHousingGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.056, 12);
  latchHousingGeo.rotateX(Math.PI * 0.5);
  const latchIndGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.06, 10);
  latchIndGeo.rotateX(Math.PI * 0.5);

  disposables.push(
    toiletGeo,
    toiletChromeGeo,
    urinalGeo,
    urinalChromeGeo,
    sinkBasinGeo,
    sinkFaucetGeo,
    dryerGeo,
    soapGeo,
    towelGeo,
    binGeo,
    binLinerGeo,
    binLidGeo,
    stallDoorGeo,
    stallHardwareGeo,
    waterStreamGeo,
    waterRippleGeo,
    ventGeo,
    latchHousingGeo,
    latchIndGeo,
  );

  type RestroomBucket = {
    info: RoomBucketInfo;
    toilets: typeof gb.restroomToilets;
    urinals: typeof gb.restroomUrinals;
    sinks: typeof gb.restroomSinks;
    dryers: typeof gb.restroomExtras;
    soaps: typeof gb.restroomExtras;
    towels: typeof gb.restroomExtras;
    bins: typeof gb.restroomExtras;
    vents: typeof gb.restroomExtras;
    latches: typeof gb.restroomExtras;
    stalls: RestroomStallSpec[];
  };
  const buckets = new Map<string, RestroomBucket>();
  const getBucket = (x: number, y: number, z: number): RestroomBucket => {
    const info = classifyRoomBucket(gb.rooms, x, y, z);
    let b = buckets.get(info.id);
    if (!b) {
      b = {
        info,
        toilets: [],
        urinals: [],
        sinks: [],
        dryers: [],
        soaps: [],
        towels: [],
        bins: [],
        vents: [],
        latches: [],
        stalls: [],
      };
      buckets.set(info.id, b);
    }
    return b;
  };

  for (const t of gb.restroomToilets) getBucket(t.x, t.y, t.z).toilets.push(t);
  for (const u of gb.restroomUrinals) getBucket(u.x, u.y, u.z).urinals.push(u);
  for (const s of gb.restroomSinks) getBucket(s.x, Math.max(0.2, s.y - 0.8), s.z).sinks.push(s);
  for (const e of gb.restroomExtras) {
    const floorRefY = e.kind === 'vent' ? Math.max(0.2, e.y - 3.1) : Math.max(0.2, e.y - 1.1);
    const b = getBucket(e.x, e.y < 0.5 ? e.y : floorRefY, e.z);
    if (e.kind === 'dryer') b.dryers.push(e);
    else if (e.kind === 'soap') b.soaps.push(e);
    else if (e.kind === 'towel') b.towels.push(e);
    else if (e.kind === 'bin') b.bins.push(e);
    else if (e.kind === 'vent') b.vents.push(e);
    else if (e.kind === 'stallLatch') b.latches.push(e);
  }
  for (const st of gb.restroomStalls) {
    const cx = (st.bounds[0] + st.bounds[2]) * 0.5;
    const cz = (st.bounds[1] + st.bounds[3]) * 0.5;
    getBucket(cx, Math.max(0.2, st.y0 - 0.14), cz).stalls.push(st);
  }

  buckets.forEach((bucket) => {
    const roomGroup = new THREE.Group();
    roomGroup.name = `restroom-${bucket.info.id}`;

    if (bucket.toilets.length > 0) {
      const tInst = new THREE.InstancedMesh(toiletGeo, ceramicMat, bucket.toilets.length);
      const cInst = new THREE.InstancedMesh(toiletChromeGeo, chromeMat, bucket.toilets.length);
      tInst.castShadow = true;
      tInst.receiveShadow = true;
      bucket.toilets.forEach((f, i) => {
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, f.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tInst.setMatrixAt(i, dummy.matrix);
        cInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInstancedMesh(tInst);
      finalizeInstancedMesh(cInst);
      roomGroup.add(tInst, cInst);
    }

    if (bucket.urinals.length > 0) {
      const uInst = new THREE.InstancedMesh(urinalGeo, ceramicMat, bucket.urinals.length);
      const ucInst = new THREE.InstancedMesh(urinalChromeGeo, chromeMat, bucket.urinals.length);
      uInst.castShadow = true;
      uInst.receiveShadow = true;
      bucket.urinals.forEach((u, i) => {
        dummy.position.set(u.x, u.y, u.z);
        dummy.rotation.set(0, u.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        uInst.setMatrixAt(i, dummy.matrix);
        ucInst.setMatrixAt(i, dummy.matrix);
        urinalRuntimes.push({
          id: `urinal-${bucket.info.id}-${i}`,
          x: u.x,
          y: u.y,
          z: u.z,
          yaw: u.yaw,
        });
      });
      finalizeInstancedMesh(uInst);
      finalizeInstancedMesh(ucInst);
      roomGroup.add(uInst, ucInst);
    }

    if (bucket.sinks.length > 0) {
      const bInst = new THREE.InstancedMesh(sinkBasinGeo, ceramicMat, bucket.sinks.length);
      const fInst = new THREE.InstancedMesh(sinkFaucetGeo, chromeMat, bucket.sinks.length);
      bInst.receiveShadow = true;
      bucket.sinks.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);
        fInst.setMatrixAt(i, dummy.matrix);

        const sin = Math.sin(s.yaw);
        const cos = Math.cos(s.yaw);
        const sx = s.x - 0.046 * sin;
        const sz = s.z - 0.046 * cos;

        const streamMesh = new THREE.Mesh(waterStreamGeo, waterStreamMat);
        streamMesh.position.set(sx, s.y - 0.012, sz);
        streamMesh.visible = false;
        streamMesh.renderOrder = 6;

        const rippleMesh = new THREE.Mesh(waterRippleGeo, waterStreamMat);
        rippleMesh.position.set(sx, s.y - 0.141, sz);
        rippleMesh.visible = false;
        rippleMesh.renderOrder = 6;

        roomGroup.add(streamMesh, rippleMesh);
        faucetRuntimes.push({
          id: `faucet-${bucket.info.id}-${i}`,
          x: sx,
          y: s.y + 0.12,
          z: sz,
          yaw: s.yaw,
          streamMesh,
          rippleMesh,
          running: false,
          timer: 0,
          phase: i * 1.1,
          item: null,
        });
      });
      finalizeInstancedMesh(bInst);
      finalizeInstancedMesh(fInst);
      roomGroup.add(bInst, fInst);
    }

    const addSimpleInst = (
      items: typeof gb.restroomExtras,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      isDetail: boolean,
    ) => {
      if (items.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((d, i) => {
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, d.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInstancedMesh(inst);
      if (isDetail) detailMeshes.push(inst);
      roomGroup.add(inst);
    };

    addSimpleInst(bucket.dryers, dryerGeo, chromeMat, false);
    addSimpleInst(bucket.soaps, soapGeo, dispenserMat, true);
    addSimpleInst(bucket.towels, towelGeo, dispenserMat, true);
    addSimpleInst(bucket.vents, ventGeo, ventMat, true);

    bucket.dryers.forEach((d, i) => {
      dryerRuntimes.push({
        id: `dryer-${bucket.info.id}-${i}`,
        x: d.x,
        y: d.y,
        z: d.z,
        yaw: d.yaw,
        running: false,
        timer: 0,
        item: null,
      });
    });

    bucket.soaps.forEach((d, i) => {
      soapSpecs.push({
        id: `soap-${bucket.info.id}-${i}`,
        x: d.x,
        y: d.y,
        z: d.z,
        yaw: d.yaw,
      });
    });

    if (bucket.bins.length > 0) {
      const bBody = new THREE.InstancedMesh(binGeo, chromeMat, bucket.bins.length);
      const bLiner = new THREE.InstancedMesh(binLinerGeo, binLinerMat, bucket.bins.length);
      const bLid = new THREE.InstancedMesh(binLidGeo, chromeMat, bucket.bins.length);
      dummy.rotation.order = 'YXZ';
      bucket.bins.forEach((d, i) => {
        const sin = Math.sin(d.yaw);
        const cos = Math.cos(d.yaw);
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, d.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bBody.setMatrixAt(i, dummy.matrix);
        bLiner.setMatrixAt(i, dummy.matrix);

        const hx = d.x - 0.142 * sin;
        const hz = d.z - 0.142 * cos;
        dummy.position.set(hx, d.y + 0.436, hz);
        dummy.rotation.set(0, d.yaw, 0);
        dummy.updateMatrix();
        bLid.setMatrixAt(i, dummy.matrix);

        binRuntimes.push({
          id: `rbin-${bucket.info.id}-${i}`,
          x: d.x,
          y: d.y,
          z: d.z,
          yaw: d.yaw,
          lidInst: bLid,
          index: i,
          openAmount: 0,
          holdTimer: 0,
          phase: 'closed',
        });
      });
      finalizeInstancedMesh(bBody);
      finalizeInstancedMesh(bLiner);
      finalizeInstancedMesh(bLid);
      roomGroup.add(bBody, bLiner, bLid);
    }

    if (bucket.latches.length > 0) {
      const hInst = new THREE.InstancedMesh(latchHousingGeo, chromeMat, bucket.latches.length);
      const iInst = new THREE.InstancedMesh(latchIndGeo, latchIndMat, bucket.latches.length);
      bucket.latches.forEach((d, i) => {
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, d.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hInst.setMatrixAt(i, dummy.matrix);
        iInst.setMatrixAt(i, dummy.matrix);
        color.setHex(d.occupied ? 0xef4444 : 0x22c55e);
        iInst.setColorAt(i, color);
      });
      finalizeInstancedMesh(hInst);
      finalizeInstancedMesh(iInst);
      roomGroup.add(hInst, iInst);
    }

    if (bucket.stalls.length > 0) {
      const stallsByMat = new Map<'lockerBlue' | 'accentWarm', RestroomStallSpec[]>();
      bucket.stalls.forEach((st) => {
        const arr = stallsByMat.get(st.colorMat);
        if (arr) arr.push(st);
        else stallsByMat.set(st.colorMat, [st]);
      });

      const hwInst = new THREE.InstancedMesh(stallHardwareGeo, chromeMat, bucket.stalls.length);
      const indInst = new THREE.InstancedMesh(latchIndGeo, latchIndMat, bucket.stalls.length);
      const doorInstByMat = new Map<string, { inst: THREE.InstancedMesh; nextIdx: number }>();

      stallsByMat.forEach((list, matKey) => {
        const mat = mats[matKey] ?? dispenserMat;
        const dInst = new THREE.InstancedMesh(stallDoorGeo, mat, list.length);
        dInst.castShadow = true;
        dInst.receiveShadow = true;
        doorInstByMat.set(matKey, { inst: dInst, nextIdx: 0 });
        roomGroup.add(dInst);
      });

      dummy.rotation.order = 'YXZ';
      bucket.stalls.forEach((st, hwIdx) => {
        const dEntry = doorInstByMat.get(st.colorMat)!;
        const doorIdx = dEntry.nextIdx++;
        const w = Math.max(0.5, st.b - st.a);
        const h = Math.max(1.5, st.y1 - st.y0);
        const hx = st.ax === 'x' ? st.a : st.c;
        const hz = st.ax === 'x' ? st.c : st.a;
        const baseYaw = st.ax === 'x' ? 0 : -Math.PI * 0.5;
        const closedBox: CollisionBox =
          st.ax === 'x'
            ? [st.a, st.c - 0.022, st.b, st.c + 0.022, st.y0 - 0.14, st.y1 + 0.05]
            : [st.c - 0.022, st.a, st.c + 0.022, st.b, st.y0 - 0.14, st.y1 + 0.05];

        dummy.position.set(hx, st.y0, hz);
        dummy.rotation.set(0, baseYaw, 0);
        dummy.scale.set(w, h, 1);
        dummy.updateMatrix();
        dEntry.inst.setMatrixAt(doorIdx, dummy.matrix);

        const cosY = Math.cos(baseYaw);
        const sinY = Math.sin(baseYaw);
        dummy.position.set(
          hx + st.latchOffsetAlongDoor * cosY,
          st.latchY,
          hz - st.latchOffsetAlongDoor * sinY,
        );
        dummy.rotation.set(0, baseYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hwInst.setMatrixAt(hwIdx, dummy.matrix);
        indInst.setMatrixAt(hwIdx, dummy.matrix);
        color.setHex(st.occupied ? 0xef4444 : 0x22c55e);
        indInst.setColorAt(hwIdx, color);

        const doorPos = new THREE.Vector3(
          hx + w * 0.5 * cosY,
          st.y0 + 0.94,
          hz - w * 0.5 * sinY,
        );

        stallRuntimes.push({
          spec: st,
          hx,
          hz,
          w,
          h,
          baseYaw,
          open: false,
          lockedByPlayer: false,
          progress: 0,
          closedBox,
          doorInst: dEntry.inst,
          doorIdx,
          hwInst,
          indInst,
          hwIdx,
          doorItem: null,
          doorPos,
        });
      });

      doorInstByMat.forEach(({ inst }) => {
        finalizeInstancedMesh(inst);
        if (inst.boundingSphere) inst.boundingSphere.radius += 1.3;
      });
      finalizeInstancedMesh(hwInst);
      finalizeInstancedMesh(indInst);
      if (hwInst.boundingSphere) hwInst.boundingSphere.radius += 1.3;
      if (indInst.boundingSphere) indInst.boundingSphere.radius += 1.3;
      roomGroup.add(hwInst, indInst);
    }

    group.add(roomGroup);
    const chunk = buildRoomChunkRecord(bucket.info.id, bucket.info.floorBand, bucket.info.isOpenArea, roomGroup);
    if (bucket.stalls.length > 0 && !chunk.box.isEmpty()) {
      chunk.box.expandByScalar(0.9);
      chunk.box.getCenter(chunk.center);
    }
    cullChunks.push(chunk);
  });

  const mirrorMat = mats.mirror as THREE.MeshPhysicalMaterial | undefined;

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
    if (mirrorMat) {
      mirrorMat.envMapIntensity = q === 'high' ? 2.6 : q === 'medium' ? 2.1 : 1.5;
      mirrorMat.needsUpdate = true;
    }
  };
  applyQuality(initialQuality);

  let registeredCallbacks: RestroomCallbacks | null = null;
  const binAnimDummy = new THREE.Object3D();
  binAnimDummy.rotation.order = 'YXZ';
  const stallAnimDummy = new THREE.Object3D();
  stallAnimDummy.rotation.order = 'YXZ';
  const latchColorTmp = new THREE.Color();

  const updateStallLatchColor = (s: StallRuntime) => {
    const isRed = s.spec.occupied || s.lockedByPlayer;
    latchColorTmp.setHex(isRed ? 0xef4444 : 0x22c55e);
    s.indInst.setColorAt(s.hwIdx, latchColorTmp);
    if (s.indInst.instanceColor) s.indInst.instanceColor.needsUpdate = true;
  };

  const syncStallItemState = (s: StallRuntime) => {
    if (!s.doorItem) return;
    if (s.spec.occupied) {
      s.doorItem.icon = 'lock';
      s.doorItem.state = 'locked';
      s.doorItem.action = 'Kabina band';
    } else if (s.open) {
      s.doorItem.icon = 'door-open';
      s.doorItem.state = 'open';
      s.doorItem.action = 'Kabinani yopish';
    } else if (s.lockedByPlayer) {
      s.doorItem.icon = 'door-closed';
      s.doorItem.state = 'locked';
      s.doorItem.action = 'Qulfni ochish';
    } else {
      s.doorItem.icon = 'door-closed';
      s.doorItem.state = 'closed';
      s.doorItem.action = 'Kabinani ochish';
    }
  };

  const setFaucetRunning = (f: FaucetRuntime, running: boolean) => {
    f.running = running;
    f.timer = running ? 5.0 : 0;
    f.streamMesh.visible = running;
    f.rippleMesh.visible = running;
    if (f.item) {
      f.item.icon = running ? 'droplets' : 'droplets-off';
      f.item.state = running ? 'on' : 'off';
      f.item.action = running ? "Jo'mrakni yopish" : "Jo'mrakni ochish";
    }
  };

  const update = (dt: number, px?: number, py?: number, pz?: number) => {
    for (let i = 0; i < faucetRuntimes.length; i++) {
      const f = faucetRuntimes[i];
      if (!f.running) continue;
      f.timer -= dt;
      f.phase += dt * 16;
      const pulse = 1 + Math.sin(f.phase) * 0.14;
      f.streamMesh.scale.set(pulse, 1, pulse);
      const rScale = 0.65 + ((f.phase * 0.18) % 0.75);
      f.rippleMesh.scale.setScalar(rScale);
      if (f.timer <= 0) {
        setFaucetRunning(f, false);
        registeredCallbacks?.onFaucetToggle(false, true);
      }
    }

    for (let i = 0; i < dryerRuntimes.length; i++) {
      const dr = dryerRuntimes[i];
      if (!dr.running) continue;
      dr.timer -= dt;
      if (dr.timer <= 0) {
        dr.running = false;
        dr.timer = 0;
        if (dr.item) {
          dr.item.state = 'off';
          dr.item.action = "Qo'l quritgichni yoqish";
        }
        registeredCallbacks?.onDryerChange(false);
      }
    }

    for (let i = 0; i < binRuntimes.length; i++) {
      const rb = binRuntimes[i];
      if (rb.phase === 'closed') continue;
      let changed = false;
      if (rb.phase === 'opening') {
        rb.openAmount = Math.min(1, rb.openAmount + dt / 0.26);
        if (rb.openAmount >= 1) {
          rb.phase = 'open';
          rb.holdTimer = 0.65;
        }
        changed = true;
      } else if (rb.phase === 'open') {
        rb.holdTimer -= dt;
        if (rb.holdTimer <= 0) rb.phase = 'closing';
      } else {
        rb.openAmount = Math.max(0, rb.openAmount - dt / 0.36);
        if (rb.openAmount <= 0) rb.phase = 'closed';
        changed = true;
      }
      if (changed) {
        const sin = Math.sin(rb.yaw);
        const cos = Math.cos(rb.yaw);
        binAnimDummy.position.set(rb.x - 0.142 * sin, rb.y + 0.436, rb.z - 0.142 * cos);
        binAnimDummy.rotation.set(-1.1 * rb.openAmount, rb.yaw, 0);
        binAnimDummy.scale.set(1, 1, 1);
        binAnimDummy.updateMatrix();
        rb.lidInst.setMatrixAt(rb.index, binAnimDummy.matrix);
        rb.lidInst.instanceMatrix.needsUpdate = true;
      }
    }

    const swingSpeed = 1 - Math.exp(-10 * dt);
    for (let i = 0; i < stallRuntimes.length; i++) {
      const s = stallRuntimes[i];
      // Safety unlock if player teleported or moved far away from a self-locked stall
      if (s.lockedByPlayer && px !== undefined && pz !== undefined && py !== undefined) {
        const dist = Math.hypot(s.doorPos.x - px, s.doorPos.z - pz);
        if (dist > 3.5 || !isPlayerInsideStallBounds(px, py, pz, s.spec)) {
          s.lockedByPlayer = false;
          updateStallLatchColor(s);
          syncStallItemState(s);
        }
      }

      const target = s.open ? 1 : 0;
      if (Math.abs(target - s.progress) > 0.001) {
        s.progress += (target - s.progress) * swingSpeed;
        if (Math.abs(target - s.progress) <= 0.002) s.progress = target;
        const eased = s.progress * s.progress * (3 - 2 * s.progress);
        const rotY = s.baseYaw + s.spec.openSign * eased * 1.60;

        stallAnimDummy.position.set(s.hx, s.spec.y0, s.hz);
        stallAnimDummy.rotation.set(0, rotY, 0);
        stallAnimDummy.scale.set(s.w, s.h, 1);
        stallAnimDummy.updateMatrix();
        s.doorInst.setMatrixAt(s.doorIdx, stallAnimDummy.matrix);
        s.doorInst.instanceMatrix.needsUpdate = true;

        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        stallAnimDummy.position.set(
          s.hx + s.spec.latchOffsetAlongDoor * cosY,
          s.spec.latchY,
          s.hz - s.spec.latchOffsetAlongDoor * sinY,
        );
        stallAnimDummy.rotation.set(0, rotY, 0);
        stallAnimDummy.scale.set(1, 1, 1);
        stallAnimDummy.updateMatrix();
        s.hwInst.setMatrixAt(s.hwIdx, stallAnimDummy.matrix);
        s.indInst.setMatrixAt(s.hwIdx, stallAnimDummy.matrix);
        s.hwInst.instanceMatrix.needsUpdate = true;
        s.indInst.instanceMatrix.needsUpdate = true;

        s.doorPos.set(s.hx + s.w * 0.5 * cosY, s.spec.y0 + 0.94, s.hz - s.w * 0.5 * sinY);
      }
    }
  };

  const resolveCollisions = (
    nx: number,
    nz: number,
    py: number,
    r: number,
    eyeH: number,
  ): [number, number] => {
    let rx = nx;
    let rz = nz;
    const footY = py + 0.48;
    const headY = py + eyeH;

    for (let i = 0; i < stallRuntimes.length; i++) {
      const s = stallRuntimes[i];
      if (s.progress >= 0.72) continue;
      const c = s.closedBox;
      if (headY <= c[4] || footY >= c[5]) continue;
      if (rx + r <= c[0] || rx - r >= c[2] || rz + r <= c[1] || rz - r >= c[3]) continue;
      const dxL = rx + r - c[0];
      const dxR = c[2] - (rx - r);
      const dzN = rz + r - c[1];
      const dzS = c[3] - (rz - r);
      const m = Math.min(dxL, dxR, dzN, dzS);
      if (m === dxL) rx = c[0] - r;
      else if (m === dxR) rx = c[2] + r;
      else if (m === dzN) rz = c[1] - r;
      else rz = c[3] + r;
    }

    return [rx, rz];
  };

  const registerFaucets = (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    callbacks: RestroomCallbacks,
  ) => {
    registeredCallbacks = callbacks;

    // 1. Washbasin sensor faucets
    for (let i = 0; i < faucetRuntimes.length; i++) {
      const f = faucetRuntimes[i];
      const pos = new THREE.Vector3(f.x, f.y, f.z);
      const zone = resolveArchitecturalZone(zones, f.x, Math.max(0.2, f.y - 0.4), f.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, f.x, Math.max(0.2, f.y - 0.8), f.z);
      const item: Interactable = {
        id: f.id,
        kind: 'faucet',
        position: pos,
        radius: 1.65,
        icon: 'droplets-off',
        state: 'off',
        action: "Jo'mrakni ochish",
        label: "Jo'mrak",
        minDot: 0.72,
        wallMountIgnoreRadius: 0.06,
        canUse: () => true,
        use: () => {
          const next = !f.running;
          setFaucetRunning(f, next);
          callbacks.onFaucetToggle(next, false);
        },
      };
      f.item = item;
      registry.register(item, [bucketId]);
    }

    // 2. Restroom pedal bins
    for (let i = 0; i < binRuntimes.length; i++) {
      const rb = binRuntimes[i];
      const pos = new THREE.Vector3(rb.x, rb.y + 0.32, rb.z);
      const dropTarget = new THREE.Vector3(rb.x, rb.y + 0.4, rb.z);
      const zone = resolveArchitecturalZone(zones, rb.x, rb.y + 0.4, rb.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, rb.x, rb.y, rb.z);
      const item: Interactable = {
        id: rb.id,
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
          callbacks.onBinUse(ctx.heldItem === 'cup', dropTarget);
        },
      };
      registry.register(item, [bucketId]);
    }

    // 3. Liquid soap dispensers
    for (let i = 0; i < soapSpecs.length; i++) {
      const sp = soapSpecs[i];
      const pos = new THREE.Vector3(sp.x, sp.y - 0.04, sp.z);
      const zone = resolveArchitecturalZone(zones, sp.x, Math.max(0.2, sp.y - 0.5), sp.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, sp.x, Math.max(0.2, sp.y - 0.8), sp.z);
      registry.register(
        {
          id: sp.id,
          kind: 'soap',
          position: pos,
          radius: 1.65,
          icon: 'droplet',
          action: 'Sovun ishlatish',
          label: 'Suyuq sovun',
          minDot: 0.66,
          wallMountIgnoreRadius: 0.08,
          facingX: Math.sin(sp.yaw),
          facingZ: Math.cos(sp.yaw),
          canUse: () => true,
          use: () => callbacks.onSoapUse(),
        },
        [bucketId],
      );
    }

    // 4. Wall hand dryers (4s blower run)
    for (let i = 0; i < dryerRuntimes.length; i++) {
      const dr = dryerRuntimes[i];
      const pos = new THREE.Vector3(dr.x, dr.y - 0.04, dr.z);
      const zone = resolveArchitecturalZone(zones, dr.x, Math.max(0.2, dr.y - 0.5), dr.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, dr.x, Math.max(0.2, dr.y - 0.8), dr.z);
      const item: Interactable = {
        id: dr.id,
        kind: 'dryer',
        position: pos,
        radius: 1.75,
        icon: 'wind',
        state: 'off',
        action: "Qo'l quritgichni yoqish",
        label: "Qo'l quritgich",
        minDot: 0.68,
        wallMountIgnoreRadius: 0.08,
        facingX: Math.sin(dr.yaw),
        facingZ: Math.cos(dr.yaw),
        canUse: () => true,
        isDisabled: () => dr.running,
        use: () => {
          if (dr.running) return;
          dr.running = true;
          dr.timer = 4.0;
          item.state = 'on';
          item.action = "Qo'l quritgich ishlamoqda";
          callbacks.onDryerChange(true);
        },
      };
      dr.item = item;
      registry.register(item, [bucketId]);
    }

    // 5. Interactive cubicle stall doors & inside-locked toilets
    for (let i = 0; i < stallRuntimes.length; i++) {
      const s = stallRuntimes[i];
      const cx = (s.spec.bounds[0] + s.spec.bounds[2]) * 0.5;
      const cz = (s.spec.bounds[1] + s.spec.bounds[3]) * 0.5;
      const floorRefY = Math.max(0.2, s.spec.y0);
      const zone = resolveArchitecturalZone(zones, cx, floorRefY, cz);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, cx, floorRefY, cz);

      const doorItem: Interactable = {
        id: `stall-door-${s.spec.id}`,
        kind: 'stallDoor',
        position: s.doorPos,
        getPosition: () => s.doorPos,
        radius: 1.85,
        icon: s.spec.occupied ? 'lock' : 'door-closed',
        state: s.spec.occupied ? 'locked' : 'closed',
        action: s.spec.occupied ? 'Kabina band' : 'Kabinani ochish',
        label: 'Kabina eshigi',
        minDot: 0.56,
        wallMountIgnoreRadius: 0.16,
        canUse: (ctx: InteractableContext) => {
          if (s.spec.occupied) return true;
          if (s.lockedByPlayer) return isPlayerInsideStallBounds(ctx.playerPos.x, ctx.playerFloorY, ctx.playerPos.z, s.spec);
          return true;
        },
        isDisabled: () => s.spec.occupied,
        use: (ctx: InteractableContext) => {
          if (s.spec.occupied) {
            callbacks.onStallDoor(false, false, 'Kabina band');
            return;
          }
          const inside = isPlayerInsideStallBounds(ctx.playerPos.x, ctx.playerFloorY, ctx.playerPos.z, s.spec);
          if (s.open) {
            const c = s.closedBox;
            if (
              ctx.playerPos.x > c[0] - 0.16 &&
              ctx.playerPos.x < c[2] + 0.16 &&
              ctx.playerPos.z > c[1] - 0.16 &&
              ctx.playerPos.z < c[3] + 0.16
            ) {
              callbacks.onStallDoor(true, false, inside ? 'Kabina ichiga biroz kiring' : 'Eshikdan biroz chetlaning');
              return;
            }
            s.open = false;
            s.lockedByPlayer = inside;
            updateStallLatchColor(s);
            syncStallItemState(s);
            callbacks.onStallDoor(false, inside);
            return;
          }

          if (s.lockedByPlayer && !inside) {
            callbacks.onStallDoor(false, false, 'Kabina band');
            return;
          }

          s.open = true;
          const wasLocked = s.lockedByPlayer;
          s.lockedByPlayer = false;
          updateStallLatchColor(s);
          syncStallItemState(s);
          callbacks.onStallDoor(true, wasLocked);
        },
      };
      s.doorItem = doorItem;
      registry.register(doorItem, [bucketId]);

      if (!s.spec.occupied) {
        const toiletItem: Interactable = {
          id: `toilet-${s.spec.id}`,
          kind: 'toilet',
          position: new THREE.Vector3(s.spec.toiletAimX, s.spec.toiletAimY, s.spec.toiletAimZ),
          radius: 1.75,
          icon: 'clock',
          action: 'Hojatxonadan foydalanish',
          label: 'Unitaz',
          minDot: 0.50,
          wallMountIgnoreRadius: 0.14,
          canUse: (ctx: InteractableContext) =>
            !s.open &&
            s.lockedByPlayer &&
            isPlayerInsideStallBounds(ctx.playerPos.x, ctx.playerFloorY, ctx.playerPos.z, s.spec),
          isDisabled: () => callbacks.getBladder() > 90,
          use: () => {
            if (callbacks.getBladder() > 90) return;
            callbacks.onUseToilet();
          },
        };
        registry.register(toiletItem, [bucketId]);
      }
    }

    // 6. Interactive wall-mounted urinals (boys' restrooms)
    for (let i = 0; i < urinalRuntimes.length; i++) {
      const u = urinalRuntimes[i];
      const sin = Math.sin(u.yaw);
      const cos = Math.cos(u.yaw);
      const pos = new THREE.Vector3(u.x + 0.22 * sin, u.y + 0.85, u.z + 0.22 * cos);
      const zone = resolveArchitecturalZone(zones, pos.x, Math.max(0.2, u.y + 0.2), pos.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, pos.x, Math.max(0.2, u.y), pos.z);
      registry.register(
        {
          id: u.id,
          kind: 'toilet',
          position: pos,
          radius: 1.75,
          icon: 'clock',
          action: 'Pissuardan foydalanish',
          label: 'Pissuar',
          minDot: 0.55,
          wallMountIgnoreRadius: 0.14,
          facingX: sin,
          facingZ: cos,
          canUse: () => true,
          isDisabled: () => callbacks.getBladder() > 90,
          use: () => {
            if (callbacks.getBladder() > 90) return;
            callbacks.onUseToilet();
          },
        },
        [bucketId],
      );
    }
  };

  return {
    group,
    cullChunks,
    setQuality: applyQuality,
    registerFaucets,
    resolveCollisions,
    update,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
