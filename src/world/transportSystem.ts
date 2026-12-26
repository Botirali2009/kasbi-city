import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp } from '../engine/constants';
import type { CollisionBox } from '../engine/geometryBuilder';
import type { InteractionRegistry } from '../engine/interaction';
import type { QualityPreset } from '../types/scene';
import {
  CAR_CATALOG,
  DEFAULT_CAR_CONFIG,
  type CarCustomConfig,
  type CarModelId,
} from './carCatalog';
import {
  applyGlassTint,
  applyGlassTintLevel,
  applyHeadlightPreset,
  applyRimFinish,
  buildCarSpoilerGroup,
  overhaulCarMaterials,
} from './carMaterials';

export type VehicleKind = 'bike' | 'car';

export interface ActiveVehicleHud {
  kind: VehicleKind;
  name: string;
  speedKmh: number;
  lightState: 'green' | 'yellow' | 'red';
}

export interface TransportCallbacks {
  hasOwnedBicycle: () => boolean;
  onEnterVehicle: (kind: VehicleKind, name: string) => void;
  onExitVehicle: (kind: VehicleKind, exitX: number, exitY: number, exitZ: number, yaw: number) => void;
  onStatusToast: (msg: string) => void;
}

export interface VehicleInput {
  throttle: number; // -1..1
  steer: number; // -1..1 (+left, -right)
  sprint: boolean;
}

export interface TransportHandle {
  group: THREE.Group;
  getActiveVehicle: () => ActiveVehicleHud | null;
  isRiding: () => boolean;
  isAnimatingEnter: () => boolean;
  exitCurrentVehicle: () => void;
  setMapMode: (mode: 'school' | 'highway') => void;
  setColliders: (next: CollisionBox[]) => void;
  setPlayerCarSelection: (modelId: import('./carCatalog').CarModelId, colorHex: number) => void;
  setPlayerCarTint: (tinted: boolean) => void;
  setPlayerCarConfig: (config: CarCustomConfig) => void;
  resolvePlayerCollision: (x: number, z: number, r: number) => [number, number];
  update: (
    dt: number,
    quality: QualityPreset,
    nightLevel: number,
    trafficLight: 'green' | 'yellow' | 'red',
    playerPos: THREE.Vector3,
    input: VehicleInput,
  ) => {
    cameraPos: THREE.Vector3;
    cameraLookAt: THREE.Vector3;
    vehiclePos: THREE.Vector3;
    vehicleYaw: number;
  } | null;
  dispose: () => void;
}

interface CarVisual {
  root: THREE.Group;
  fallbackGroup: THREE.Group;
  glbSlot: THREE.Group;
  glbMeshes: THREE.Mesh[];
  wheels: THREE.Mesh[];
  headMats: THREE.MeshStandardMaterial[];
  tailMats: THREE.MeshStandardMaterial[];
  doorPanel: THREE.Mesh;
  /** Wheel pivots baked into the car GLB (kc_wheel_* nodes): steer around Y, spin around the axle. */
  glbWheels: GlbWheel[];
  /** World metres per GLB unit, to turn road speed into wheel turns. */
  glbScale: number;
  targetLength: number;
  targetWidth: number;
  colorHex: number;
}

interface GlbWheel {
  steer: THREE.Object3D;
  spin: THREE.Object3D;
  front: boolean;
  radius: number;
  axis: THREE.Vector3;
}

/** Collect the wheel pivots that the asset pipeline split out of each car model. */
/** Display name of each model in the game (own names, no real brands). */
const CAR_DISPLAY_NAME: Record<CarModelId, string> = {
  onix: 'Sardor sedan',
  cobalt: 'Qorabek sedan',
  spark: 'Oltin xetchbek',
  damas: 'Uchqun miniven',
  malibu13: 'Lochin sedan',
  malibu19: 'Toshkent sedan',
};

function collectGlbWheels(model: THREE.Object3D): GlbWheel[] {
  const out: GlbWheel[] = [];
  model.traverse((obj) => {
    const ud = obj.userData as { kcWheel?: boolean; front?: boolean; radius?: number; axis?: number[] };
    if (!ud.kcWheel || !obj.children[0]) return;
    out.push({
      steer: obj,
      spin: obj.children[0],
      front: Boolean(ud.front),
      radius: Math.max(0.0001, ud.radius ?? 1),
      axis: new THREE.Vector3(...((ud.axis as [number, number, number]) ?? [1, 0, 0])).normalize(),
    });
  });
  return out;
}

/** Roll the wheels by the distance travelled and turn the front pair with the steering input. */
function animateGlbWheels(cv: CarVisual, speed: number, steer: number, dt: number): void {
  if (cv.glbWheels.length === 0) return;
  for (const w of cv.glbWheels) {
    const r = w.radius * cv.glbScale;
    w.spin.rotateOnAxis(w.axis, (speed * dt) / Math.max(0.05, r));
    if (w.front) w.steer.rotation.y += (steer * 0.5 - w.steer.rotation.y) * Math.min(1, dt * 10);
  }
}

interface TrafficCarState {
  id: string;
  name: string;
  dir: 1 | -1;
  laneZ: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  targetSpeed: number;
  parkedByPlayer: boolean;
  aiActive: boolean;
  visual: CarVisual;
}

interface EjectedDriver {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  carIndex: number; // Car that was stolen from him — he chases THIS car!
  velX: number;
  velZ: number;
  yaw: number;
  age: number;
  walkPhase: number;
  shoutCooldown: number;
}

interface HijackAnim {
  carIndex: number; // -1 = Sardor playerCar, >=0 = trafficCars[idx]
  elapsed: number;
  duration: number;
  startCamPos: THREE.Vector3;
  startPlayerPos: THREE.Vector3;
  driverRef: EjectedDriver | null;
  standIn: {
    root: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
  } | null;
}

function createSimpleHuman(
  shirtHex: number,
  pantsHex: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe7bc98, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1d1714, roughness: 0.82 });
  mats.push(skinMat, shirtMat, pantsMat, hairMat);

  const headGeo = new THREE.SphereGeometry(0.13, 12, 10);
  const hairGeo = new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const torsoGeo = new THREE.CylinderGeometry(0.17, 0.145, 0.46, 10);
  const legGeo = new THREE.CylinderGeometry(0.062, 0.048, 0.74, 8);
  legGeo.translate(0, -0.37, 0);
  const armGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.50, 8);
  armGeo.translate(0, -0.25, 0);
  geos.push(headGeo, hairGeo, torsoGeo, legGeo, armGeo);

  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.y = 1.07;
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.48;
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.set(0, 1.49, -0.01);
  root.add(torso, head, hair);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.09, 0.82, 0);
  leftLeg.add(new THREE.Mesh(legGeo, pantsMat));
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.09, 0.82, 0);
  rightLeg.add(new THREE.Mesh(legGeo, pantsMat));

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.21, 1.26, 0);
  leftArm.add(new THREE.Mesh(armGeo, shirtMat));
  const rightArm = new THREE.Group();
  rightArm.position.set(0.21, 1.26, 0);
  rightArm.add(new THREE.Mesh(armGeo, shirtMat));

  root.add(leftLeg, rightLeg, leftArm, rightArm);
  return { root, leftLeg, rightLeg, leftArm, rightArm };
}

function createBicycleVisual(
  frameColor: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
): { root: THREE.Group; frontWheel: THREE.Mesh; rearWheel: THREE.Mesh; steerFork: THREE.Group } {
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.34, metalness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.65, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.28, metalness: 0.85 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  mats.push(frameMat, darkMat, tireMat, rimMat, lightMat);

  const tireGeo = new THREE.TorusGeometry(0.32, 0.032, 8, 20);
  const rimGeo = new THREE.TorusGeometry(0.28, 0.012, 6, 18);
  const hubGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8);
  hubGeo.rotateZ(Math.PI * 0.5);
  const tubeGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
  const saddleGeo = new THREE.BoxGeometry(0.14, 0.045, 0.26);
  const barGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.52, 8);
  barGeo.rotateZ(Math.PI * 0.5);
  const lampGeo = new THREE.BoxGeometry(0.06, 0.045, 0.05);
  geos.push(tireGeo, rimGeo, hubGeo, tubeGeo, saddleGeo, barGeo, lampGeo);

  const makeWheel = () => {
    const w = new THREE.Mesh(tireGeo, tireMat);
    w.rotation.y = Math.PI * 0.5;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.rotation.y = Math.PI * 0.5;
    w.add(rim, hub);
    return w;
  };

  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.35, -0.52);
  root.add(rearWheel);

  const steerFork = new THREE.Group();
  steerFork.position.set(0, 0.72, 0.44);
  const frontWheel = makeWheel();
  frontWheel.position.set(0, -0.37, 0.08);
  steerFork.add(frontWheel);

  const forkTube = new THREE.Mesh(tubeGeo, frameMat);
  forkTube.scale.set(1, 0.48, 1);
  forkTube.position.set(0, -0.14, 0.04);
  forkTube.rotation.x = -0.2;
  const stem = new THREE.Mesh(tubeGeo, darkMat);
  stem.scale.set(1, 0.28, 1);
  stem.position.set(0, 0.14, -0.02);
  const handlebar = new THREE.Mesh(barGeo, darkMat);
  handlebar.position.set(0, 0.27, -0.04);
  const lamp = new THREE.Mesh(lampGeo, lightMat);
  lamp.position.set(0, 0.24, 0.04);
  steerFork.add(forkTube, stem, handlebar, lamp);
  root.add(steerFork);

  const addTube = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const m = new THREE.Mesh(tubeGeo, frameMat);
    m.scale.set(1, len, 1);
    m.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    m.quaternion.setFromUnitVectors(up, dir);
    root.add(m);
  };

  addTube(0, 0.35, -0.52, 0, 0.74, -0.16);
  addTube(0, 0.35, -0.52, 0, 0.34, -0.04);
  addTube(0, 0.34, -0.04, 0, 0.76, -0.16);
  addTube(0, 0.34, -0.04, 0, 0.72, 0.44);
  addTube(0, 0.76, -0.16, 0, 0.78, 0.42);
  addTube(0, 0.76, -0.16, 0, 0.90, -0.18);

  const saddle = new THREE.Mesh(saddleGeo, darkMat);
  saddle.position.set(0, 0.91, -0.19);
  root.add(saddle);

  return { root, frontWheel, rearWheel, steerFork };
}

function buildSculptedSedanFallback(
  colorHex: number,
  length: number,
  width: number,
  height: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
): { fallbackGroup: THREE.Group; wheels: THREE.Mesh[] } {
  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = 'sculpted_sedan_fallback';

  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x162231, roughness: 0.12, metalness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.85 });
  mats.push(bodyMat, glassMat, tireMat, rimMat);

  const halfL = length * 0.5;
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-halfL + 0.14, 0.28);
  sideShape.lineTo(halfL - 0.16, 0.28);
  sideShape.quadraticCurveTo(halfL, 0.30, halfL, 0.52);
  sideShape.lineTo(halfL - 0.08, 0.72);
  sideShape.quadraticCurveTo(halfL - 0.36, 0.84, halfL * 0.42, 0.88);
  sideShape.lineTo(halfL * 0.10, height * 0.98);
  sideShape.quadraticCurveTo(-halfL * 0.18, height * 1.02, -halfL * 0.46, height * 0.95);
  sideShape.lineTo(-halfL * 0.72, 0.90);
  sideShape.quadraticCurveTo(-halfL + 0.08, 0.86, -halfL, 0.62);
  sideShape.lineTo(-halfL + 0.03, 0.34);
  sideShape.closePath();

  const bodyWidth = Math.max(1.2, width - 0.16);
  const bodyGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -bodyWidth * 0.5);
  bodyGeo.rotateY(-Math.PI * 0.5);
  geos.push(bodyGeo);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.receiveShadow = true;
  fallbackGroup.add(bodyMesh);

  const winShape = new THREE.Shape();
  winShape.moveTo(-halfL * 0.58, 0.91);
  winShape.lineTo(halfL * 0.33, 0.90);
  winShape.lineTo(halfL * 0.08, height * 0.93);
  winShape.lineTo(-halfL * 0.42, height * 0.92);
  winShape.closePath();

  const winWidth = bodyWidth + 0.04;
  const winGeo = new THREE.ExtrudeGeometry(winShape, {
    depth: winWidth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  winGeo.translate(0, 0, -winWidth * 0.5);
  winGeo.rotateY(-Math.PI * 0.5);
  geos.push(winGeo);
  fallbackGroup.add(new THREE.Mesh(winGeo, glassMat));

  const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 14);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.235, 10);
  rimGeo.rotateZ(Math.PI * 0.5);
  geos.push(wheelGeo, rimGeo);

  const wheelCoords: Array<[number, number]> = [
    [-width * 0.48, length * 0.31],
    [width * 0.48, length * 0.31],
    [-width * 0.48, -length * 0.31],
    [width * 0.48, -length * 0.31],
  ];
  const wheels: THREE.Mesh[] = [];
  wheelCoords.forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.31, wz);
    tire.add(new THREE.Mesh(rimGeo, rimMat));
    fallbackGroup.add(tire);
    wheels.push(tire);
  });

  return { fallbackGroup, wheels };
}

function createBrandFreeCar(
  colorHex: number,
  length: number,
  width: number,
  height: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
): CarVisual {
  const root = new THREE.Group();
  const { fallbackGroup, wheels } = buildSculptedSedanFallback(colorHex, length, width, height, geos, mats);
  const glbSlot = new THREE.Group();
  glbSlot.name = 'glb_sedan_slot';
  root.add(fallbackGroup, glbSlot);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.25,
    roughness: 0.18,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.12,
    roughness: 0.22,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.26,
    metalness: 0.45,
    transparent: true,
    opacity: 0.92,
  });
  const doorGeo = new THREE.BoxGeometry(0.06, 0.56, 0.88);
  doorGeo.translate(0, 0, -0.44);
  geos.push(doorGeo);
  mats.push(headMat, tailMat, doorMat);

  const doorPanel = new THREE.Mesh(doorGeo, doorMat);
  doorPanel.position.set(width * 0.49, 0.72, 0.34);
  doorPanel.visible = false;

  root.add(doorPanel);

  return {
    root,
    fallbackGroup,
    glbSlot,
    glbMeshes: [],
    glbWheels: [],
    glbScale: 1,
    wheels,
    headMats: [headMat],
    tailMats: [tailMat],
    doorPanel,
    targetLength: length,
    targetWidth: width,
    colorHex,
  };
}

function isBoxBlocked(
  x: number,
  z: number,
  halfSize: number,
  colliders: CollisionBox[],
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const [x0, z0, x1, z1, y0, y1] = colliders[i];
    if (y1 < 0.25 || y0 > 2.2) continue;
    if (x + halfSize > x0 && x - halfSize < x1 && z + halfSize > z0 && z - halfSize < z1) {
      return true;
    }
  }
  return false;
}

/**
 * Push circle (px, pz, pr) outside car oriented box (cx, cz, cyaw, halfL, halfW).
 */
function pushCircleOutOfCar(
  px: number,
  pz: number,
  pr: number,
  cx: number,
  cz: number,
  cyaw: number,
  halfL: number,
  halfW: number,
): [number, number] {
  const dx = px - cx;
  const dz = pz - cz;
  const sin = Math.sin(cyaw);
  const cos = Math.cos(cyaw);
  // Transform into car local space (forward = +Z, right = +X)
  const localZ = dx * sin + dz * cos;
  const localX = dx * cos - dz * sin;
  const clampX = clamp(localX, -halfW, halfW);
  const clampZ = clamp(localZ, -halfL, halfL);
  const rx = localX - clampX;
  const rz = localZ - clampZ;
  const distSq = rx * rx + rz * rz;
  if (distSq >= pr * pr) return [px, pz];
  let nxLocal = localX;
  let nzLocal = localZ;
  if (distSq > 1e-6) {
    const d = Math.sqrt(distSq);
    const push = pr - d;
    nxLocal += (rx / d) * push;
    nzLocal += (rz / d) * push;
  } else {
    const sideDist = halfW - Math.abs(localX);
    const endDist = halfL - Math.abs(localZ);
    if (sideDist < endDist) nxLocal = (localX >= 0 ? 1 : -1) * (halfW + pr);
    else nzLocal = (localZ >= 0 ? 1 : -1) * (halfL + pr);
  }
  return [
    cx + nxLocal * cos + nzLocal * sin,
    cz - nxLocal * sin + nzLocal * cos,
  ];
}

export function buildTransportSystem(
  colliders: CollisionBox[],
  registry: InteractionRegistry,
  callbacks: TransportCallbacks,
): TransportHandle {
  const group = new THREE.Group();
  group.name = 'stage10_transport';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let activeColliders: CollisionBox[] = colliders;
  let disposedFlag = false;
  let lastShadowCast: boolean | null = null;
  let mapMode: 'school' | 'highway' = 'school';
  let crashToastCooldown = 0;
  let playerModelId: CarModelId = 'onix';
  let playerColorHex = 0x1e40af;
  let playerTint = false;
  let playerConfig: CarCustomConfig = { ...DEFAULT_CAR_CONFIG };
  let playerSpoilerStyle: CarCustomConfig['spoilerStyle'] = 'none';
  const playerPaintMats: THREE.MeshStandardMaterial[] = [];
  const playerGlassMats: THREE.MeshStandardMaterial[] = [];
  const playerRimMats: THREE.MeshStandardMaterial[] = [];

  // 1) Rideable Courtyard Bicycle
  const bike = createBicycleVisual(0x0ea5e9, geos, mats);
  bike.root.position.set(-7.6, 0.06, 43.2);
  bike.root.rotation.y = Math.PI * 0.22;
  group.add(bike.root);

  let bikeSpeed = 0;
  let bikeYaw = Math.PI * 0.22;
  let bikeSteerVis = 0;

  // 2) Drivable Sculpted Sedan ("Sardor")
  const playerCar = createBrandFreeCar(0x1d4ed8, 4.42, 1.78, 1.44, geos, mats);
  let playerCarX = 12.2;
  let playerCarZ = 54.05;
  let playerCarYaw = -Math.PI * 0.5;
  playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
  playerCar.root.rotation.y = playerCarYaw;
  const playerSpoilerSlot = new THREE.Group();
  playerCar.root.add(playerSpoilerSlot);
  group.add(playerCar.root);

  const syncPlayerSpoiler = () => {
    while (playerSpoilerSlot.children.length > 0) {
      playerSpoilerSlot.remove(playerSpoilerSlot.children[0]);
    }
    playerSpoilerStyle = playerConfig.spoilerStyle;
    const sp = buildCarSpoilerGroup(CAR_CATALOG[playerModelId], playerConfig.spoilerStyle, geos, mats);
    if (sp) playerSpoilerSlot.add(sp);
  };

  // 3) 5 Autonomous Road Cars showcasing ALL 6 distinct real 3D vehicle models!
  // Every single one can be stopped, collided with, AND hijacked with E!
  const trafficSpecs: Array<{
    id: string;
    name: string;
    modelId: CarModelId;
    dir: 1 | -1;
    schoolLaneZ: number;
    schoolStartX: number;
    hwyLaneZ: number;
    hwyStartX: number;
    color: number;
    len: number;
    wid: number;
    h: number;
    speed: number;
  }> = [
    { id: 't_w1', name: 'Uchqun', modelId: 'damas', dir: -1, schoolLaneZ: 55.78, schoolStartX: 46, hwyLaneZ: -3.2, hwyStartX: 44, color: 0xf1f5f9, len: 3.48, wid: 1.42, h: 1.92, speed: 8.6 },
    { id: 't_w2', name: 'Qorabek', modelId: 'cobalt', dir: -1, schoolLaneZ: 55.78, schoolStartX: -38, hwyLaneZ: -7.8, hwyStartX: -28, color: 0x334155, len: 4.48, wid: 1.74, h: 1.51, speed: 10.6 },
    { id: 't_e1', name: 'Oltin', modelId: 'spark', dir: 1, schoolLaneZ: 58.22, schoolStartX: -48, hwyLaneZ: 3.2, hwyStartX: -48, color: 0xd97706, len: 3.64, wid: 1.60, h: 1.52, speed: 9.2 },
    { id: 't_e2', name: 'Toshkent', modelId: 'malibu19', dir: 1, schoolLaneZ: 58.22, schoolStartX: 28, hwyLaneZ: 7.8, hwyStartX: 24, color: 0x1e293b, len: 4.92, wid: 1.85, h: 1.46, speed: 11.4 },
    { id: 't_w3', name: 'Lochin', modelId: 'malibu13', dir: -1, schoolLaneZ: 55.78, schoolStartX: 92, hwyLaneZ: -3.2, hwyStartX: -94, color: 0x94a3b8, len: 4.86, wid: 1.85, h: 1.45, speed: 10.2 },
  ];

  const trafficCars: TrafficCarState[] = trafficSpecs.map((spec) => {
    const visual = createBrandFreeCar(spec.color, spec.len, spec.wid, spec.h, geos, mats);
    const yaw = spec.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    visual.root.position.set(spec.schoolStartX, 0.072, spec.schoolLaneZ);
    visual.root.rotation.y = yaw;
    group.add(visual.root);
    return {
      id: spec.id,
      name: spec.name,
      dir: spec.dir,
      laneZ: spec.schoolLaneZ,
      x: spec.schoolStartX,
      z: spec.schoolLaneZ,
      yaw,
      speed: spec.speed,
      targetSpeed: spec.speed,
      parkedByPlayer: false,
      aiActive: true,
      visual,
    };
  });

  const allCarVisuals: CarVisual[] = [playerCar, ...trafficCars.map((t) => t.visual)];

  // Group car visuals by their real GLB model so each file is loaded only once
  const modelAssignments: Array<{ modelId: CarModelId; visual: CarVisual }> = [
    { modelId: 'onix', visual: playerCar },
    ...trafficCars.map((t, i) => ({ modelId: trafficSpecs[i].modelId, visual: t.visual })),
  ];
  const byModel = new Map<CarModelId, CarVisual[]>();
  for (const a of modelAssignments) {
    const list = byModel.get(a.modelId) ?? [];
    list.push(a.visual);
    byModel.set(a.modelId, list);
  }

  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  byModel.forEach((visuals, modelId) => {
    const spec = CAR_CATALOG[modelId];

    gltfLoader.load(
      spec.url,
      (gltf) => {
        if (disposedFlag) return;
        const base = gltf.scene;
        base.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const longAxis = Math.max(size.x, size.z);
        const seenGeos = new Set<THREE.BufferGeometry>();
        const seenMats = new Set<THREE.Material>();

        base.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          if (obj.geometry && !seenGeos.has(obj.geometry)) {
            seenGeos.add(obj.geometry);
            geos.push(obj.geometry);
          }
          const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of arr) {
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              mats.push(m);
            }
          }
        });

        visuals.forEach((cv, idx) => {
          const clone = idx === 0 ? base : base.clone(true);
          const scale = longAxis > 0.001 ? cv.targetLength / longAxis : 1;
          const applied = overhaulCarMaterials(clone, modelId, cv.colorHex, {
            tintLevel: cv === playerCar ? playerConfig.tintLevel : 0,
            headlightPreset: cv === playerCar ? playerConfig.headlightPreset : 'white',
            rimFinish: cv === playerCar ? playerConfig.rimFinish : 'silver',
            castShadow: lastShadowCast === true,
          });
          mats.push(...applied.createdMats);
          cv.headMats = applied.headMats;
          cv.tailMats = applied.tailMats;
          if (cv === playerCar) {
            playerPaintMats.length = 0;
            playerPaintMats.push(...applied.paintMats);
            playerGlassMats.length = 0;
            playerGlassMats.push(...applied.glassMats);
            playerRimMats.length = 0;
            playerRimMats.push(...applied.rimMats);
            syncPlayerSpoiler();
          }
          clone.traverse((obj) => {
            if (obj instanceof THREE.Mesh) cv.glbMeshes.push(obj);
          });

          clone.scale.setScalar(scale);
          clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          cv.glbWheels = collectGlbWheels(clone);
          cv.glbScale = scale;
          cv.glbSlot.rotation.y = spec.forwardZRotY;
          cv.glbSlot.add(clone);
          cv.fallbackGroup.visible = false;
        });
      },
      undefined,
      () => {
        // Fallback remains visible if load fails
      },
    );
  });

  // Active state
  let activeVehicle: VehicleKind | null = null;
  let drivenCarIndex = -1; // -1 = Sardor playerCar, >=0 = trafficCars[idx]
  let carSpeed = 0;
  let lastLightState: 'green' | 'yellow' | 'red' = 'green';
  let hijack: HijackAnim | null = null;
  const ejectedDrivers: EjectedDriver[] = [];

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const vehiclePosOut = new THREE.Vector3();

  const getCarTransform = (idx: number) => {
    if (idx === -1) {
      return {
        x: playerCarX,
        z: playerCarZ,
        yaw: playerCarYaw,
        visual: playerCar,
        name: CAR_DISPLAY_NAME[playerModelId],
        halfL: CAR_CATALOG[playerModelId].defaultLength * 0.5,
        halfW: CAR_CATALOG[playerModelId].defaultWidth * 0.52,
      };
    }
    const tc = trafficCars[idx];
    return {
      x: tc.x,
      z: tc.z,
      yaw: tc.yaw,
      visual: tc.visual,
      name: CAR_DISPLAY_NAME[trafficSpecs[idx].modelId],
      halfL: tc.visual.targetLength * 0.5,
      halfW: tc.visual.targetWidth * 0.52,
    };
  };

  const setCarPos = (idx: number, x: number, z: number, yaw: number) => {
    if (idx === -1) {
      playerCarX = x;
      playerCarZ = z;
      playerCarYaw = yaw;
      playerCar.root.position.set(x, 0.072, z);
      playerCar.root.rotation.y = yaw;
    } else {
      const tc = trafficCars[idx];
      tc.x = x;
      tc.z = z;
      tc.yaw = yaw;
      tc.visual.root.position.set(x, 0.072, z);
      tc.visual.root.rotation.y = yaw;
    }
  };

  const startHijackAnimation = (idx: number) => {
    const info = getCarTransform(idx);
    const isAiCar = idx >= 0 && trafficCars[idx].aiActive;
    if (idx >= 0) {
      trafficCars[idx].speed = 0;
      trafficCars[idx].parkedByPlayer = true;
      trafficCars[idx].aiActive = false;
    }
    carSpeed = 0;
    const doorRightX = Math.cos(info.yaw);
    const doorRightZ = -Math.sin(info.yaw);
    const doorX = info.x + doorRightX * 1.48;
    const doorZ = info.z + doorRightZ * 1.48;

    const standIn = createSimpleHuman(0x1f53bd, 0x1e293b, geos, mats);
    standIn.root.position.set(doorX + doorRightX * 0.6, 0.072, doorZ + doorRightZ * 0.6);
    standIn.root.rotation.y = Math.atan2(info.x - standIn.root.position.x, info.z - standIn.root.position.z);
    group.add(standIn.root);

    let driverRef: EjectedDriver | null = null;
    if (isAiCar) {
      const drv = createSimpleHuman(0x475569, 0x0f172a, geos, mats);
      drv.root.position.set(doorX - doorRightX * 0.25, 0.072, doorZ - doorRightZ * 0.25);
      drv.root.rotation.y = info.yaw + Math.PI * 0.5;
      group.add(drv.root);
      driverRef = {
        ...drv,
        carIndex: idx,
        velX: doorRightX * 3.4,
        velZ: doorRightZ * 3.4,
        yaw: Math.atan2(doorRightX, doorRightZ),
        age: 0,
        walkPhase: 0,
        shoutCooldown: 0.4,
      };
    }

    hijack = {
      carIndex: idx,
      elapsed: 0,
      duration: isAiCar ? 1.55 : 0.78,
      startCamPos: new THREE.Vector3(doorX + doorRightX * 2.35, 1.9, doorZ + doorRightZ * 2.35),
      startPlayerPos: standIn.root.position.clone(),
      driverRef,
      standIn,
    };
    callbacks.onEnterVehicle('car', info.name);
    callbacks.onStatusToast(
      isAiCar ? 'Hoy, to‘xta! Bu mening mashinam!' : `${info.name} · W/S/A/D, E — chiqish`,
    );
  };

  // Register bike
  registry.register(
    {
      id: 'vehicle_bike',
      kind: 'npcTask',
      position: bike.root.position,
      radius: 2.35,
      minDot: 0.2,
      icon: 'clipboard-check',
      action: 'Velosipedga minish',
      label: 'Velosiped',
      getPosition: () => bike.root.position,
      canUse: (ctx) => !ctx.isFly && !ctx.isBusy && activeVehicle === null && hijack === null && mapMode === 'school',
      use: () => {
        activeVehicle = 'bike';
        bikeSpeed = 0;
        const name = callbacks.hasOwnedBicycle() ? 'Shaxsiy velosiped' : 'Maktab velosipedi';
        callbacks.onEnterVehicle('bike', name);
        callbacks.onStatusToast(`${name} · E — tushish`);
      },
    },
    ['global'],
  );

  // Register Sardor player car
  const playerCarItem = {
      id: 'vehicle_car',
      kind: 'npcTask',
      position: playerCar.root.position,
      radius: 3.3,
      minDot: 0.15,
      icon: 'clipboard-check',
      action: 'Mashinaga o‘tirish',
      label: CAR_DISPLAY_NAME[playerModelId],
      getPosition: () => playerCar.root.position,
      canUse: (ctx: { isFly: boolean; isBusy: boolean }) => !ctx.isFly && !ctx.isBusy && activeVehicle === null && hijack === null,
      use: () => startHijackAnimation(-1),
  };
  registry.register(playerCarItem as Parameters<typeof registry.register>[0], ['global']);

  // Register EVERY traffic car so player can stop & hijack ANY car on the road with E!
  trafficCars.forEach((tc, idx) => {
    registry.register(
      {
        id: `vehicle_${tc.id}`,
        kind: 'npcTask',
        position: tc.visual.root.position,
        radius: 3.85,
        minDot: 0.12,
        icon: 'clipboard-check',
        action: tc.aiActive ? 'To‘xtatib minish (E)' : 'Mashinaga o‘tirish',
        label: CAR_DISPLAY_NAME[trafficSpecs[idx].modelId],
        getPosition: () => tc.visual.root.position,
        canUse: (ctx) => !ctx.isFly && !ctx.isBusy && activeVehicle === null && hijack === null,
        use: () => startHijackAnimation(idx),
      },
      ['global'],
    );
  });

  const setMapMode = (mode: 'school' | 'highway') => {
    if (hijack) {
      if (hijack.standIn) group.remove(hijack.standIn.root);
      hijack = null;
    }
    activeVehicle = null;
    drivenCarIndex = -1;
    carSpeed = 0;
    bikeSpeed = 0;
    mapMode = mode;

    if (mode === 'highway') {
      bike.root.visible = false;
      playerCarX = 0;
      playerCarZ = 3.2;
      playerCarYaw = Math.PI * 0.5;
      playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
      playerCar.root.rotation.y = playerCarYaw;
      trafficCars.forEach((tc, i) => {
        const sp = trafficSpecs[i];
        tc.laneZ = sp.hwyLaneZ;
        tc.x = sp.hwyStartX;
        tc.z = sp.hwyLaneZ;
        tc.yaw = sp.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        tc.speed = sp.speed;
        tc.parkedByPlayer = false;
        tc.aiActive = true;
        tc.visual.root.position.set(tc.x, 0.072, tc.z);
        tc.visual.root.rotation.y = tc.yaw;
      });
    } else {
      bike.root.visible = true;
      bike.root.position.set(-7.6, 0.06, 43.2);
      bikeYaw = Math.PI * 0.22;
      bike.root.rotation.set(0, bikeYaw, 0);
      playerCarX = 12.2;
      playerCarZ = 54.05;
      playerCarYaw = -Math.PI * 0.5;
      playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
      playerCar.root.rotation.y = playerCarYaw;
      trafficCars.forEach((tc, i) => {
        const sp = trafficSpecs[i];
        tc.laneZ = sp.schoolLaneZ;
        tc.x = sp.schoolStartX;
        tc.z = sp.schoolLaneZ;
        tc.yaw = sp.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        tc.speed = sp.speed;
        tc.parkedByPlayer = false;
        tc.aiActive = true;
        tc.visual.root.position.set(tc.x, 0.072, tc.z);
        tc.visual.root.rotation.y = tc.yaw;
      });
    }
  };

  const setColliders = (next: CollisionBox[]) => {
    activeColliders = next;
  };

  const setPlayerCarTint = (tinted: boolean) => {
    playerTint = tinted;
    playerConfig = { ...playerConfig, tintLevel: tinted ? 95 : 0 };
    applyGlassTint(playerGlassMats, tinted);
  };

  const setPlayerCarConfig = (config: CarCustomConfig) => {
    playerConfig = { ...config };
    playerTint = config.tintLevel > 0;
    applyGlassTintLevel(playerGlassMats, config.tintLevel);
    applyHeadlightPreset(playerCar.headMats, config.headlightPreset, 0.35);
    applyRimFinish(playerRimMats, config.rimFinish);
    if (playerSpoilerStyle !== config.spoilerStyle) syncPlayerSpoiler();
  };

  const setPlayerCarSelection = (modelId: CarModelId, colorHex: number) => {
    playerColorHex = colorHex;
    playerCar.colorHex = colorHex;
    if (modelId === playerModelId && playerPaintMats.length > 0) {
      const isLight = colorHex === 0xc8d0da || colorHex === 0x8d97a4;
      playerPaintMats.forEach((m) => {
        m.color.setHex(colorHex);
        m.roughness = isLight ? 0.28 : 0.23;
        m.metalness = isLight ? 0.22 : 0.42;
        m.needsUpdate = true;
      });
      return;
    }
    playerModelId = modelId;
    playerCarItem.label = CAR_DISPLAY_NAME[modelId];
    const spec = CAR_CATALOG[modelId];
    playerCar.targetLength = spec.defaultLength;
    playerCar.targetWidth = spec.defaultWidth;

    const swapLoader = new GLTFLoader();
    swapLoader.setMeshoptDecoder(MeshoptDecoder);
    swapLoader.load(
      spec.url,
      (gltf) => {
        if (disposedFlag || playerModelId !== modelId) return;
        const base = gltf.scene;
        base.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const longAxis = Math.max(size.x, size.z);
        const scale = longAxis > 0.001 ? spec.defaultLength / longAxis : 1;

        const applied = overhaulCarMaterials(base, modelId, playerColorHex, {
          tintLevel: playerConfig.tintLevel,
          headlightPreset: playerConfig.headlightPreset,
          rimFinish: playerConfig.rimFinish,
          castShadow: lastShadowCast === true,
        });
        mats.push(...applied.createdMats);
        playerPaintMats.length = 0;
        playerPaintMats.push(...applied.paintMats);
        playerGlassMats.length = 0;
        playerGlassMats.push(...applied.glassMats);
        playerRimMats.length = 0;
        playerRimMats.push(...applied.rimMats);
        playerCar.headMats = applied.headMats;
        playerCar.tailMats = applied.tailMats;
        playerCar.glbMeshes.length = 0;

        base.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            if (obj.geometry) geos.push(obj.geometry);
            playerCar.glbMeshes.push(obj);
          }
        });

        while (playerCar.glbSlot.children.length > 0) {
          playerCar.glbSlot.remove(playerCar.glbSlot.children[0]);
        }
        base.scale.setScalar(scale);
        base.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        playerCar.glbWheels = collectGlbWheels(base);
        playerCar.glbScale = scale;
        playerCar.glbSlot.rotation.y = spec.forwardZRotY;
        playerCar.glbSlot.add(base);
        playerCar.fallbackGroup.visible = false;
        syncPlayerSpoiler();
      },
      undefined,
      () => {},
    );
  };

  /** Solid collision so the walking player NEVER passes through any moving or parked car! */
  const resolvePlayerCollision = (x: number, z: number, r: number): [number, number] => {
    let rx = x;
    let rz = z;
    const allCount = trafficCars.length;
    for (let idx = -1; idx < allCount; idx++) {
      if (idx >= 0 && !trafficCars[idx].visual.root.visible) continue;
      const c = getCarTransform(idx);
      [rx, rz] = pushCircleOutOfCar(rx, rz, r, c.x, c.z, c.yaw, c.halfL + 0.08, c.halfW + 0.08);
    }
    return [rx, rz];
  };

  const exitCurrentVehicle = (): void => {
    if (hijack) return;
    if (!activeVehicle) return;
    const prev = activeVehicle;
    activeVehicle = null;
    if (prev === 'bike') {
      const sideX = bike.root.position.x + Math.cos(bikeYaw) * 0.95;
      const sideZ = bike.root.position.z - Math.sin(bikeYaw) * 0.95;
      bikeSpeed = 0;
      callbacks.onExitVehicle('bike', sideX, 0.06, sideZ, bikeYaw);
    } else {
      const info = getCarTransform(drivenCarIndex);
      const sideX = info.x + Math.cos(info.yaw) * 1.65;
      const sideZ = info.z - Math.sin(info.yaw) * 1.65;
      carSpeed = 0;
      callbacks.onExitVehicle('car', sideX, 0.072, sideZ, info.yaw);
    }
  };

  const getActiveVehicle = (): ActiveVehicleHud | null => {
    if (!activeVehicle && !hijack) return null;
    if (activeVehicle === 'bike') {
      return {
        kind: 'bike',
        name: callbacks.hasOwnedBicycle() ? 'Shaxsiy velosiped' : 'Maktab velosipedi',
        speedKmh: Math.round(Math.abs(bikeSpeed) * 3.6),
        lightState: lastLightState,
      };
    }
    const info = getCarTransform(hijack ? hijack.carIndex : drivenCarIndex);
    return {
      kind: 'car',
      name: info.name,
      speedKmh: Math.round(Math.abs(carSpeed) * 3.6),
      lightState: lastLightState,
    };
  };

  const update = (
    dt: number,
    quality: QualityPreset,
    nightLevel: number,
    trafficLight: 'green' | 'yellow' | 'red',
    playerPos: THREE.Vector3,
    input: VehicleInput,
  ) => {
    lastLightState = trafficLight;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    if (crashToastCooldown > 0) crashToastCooldown -= clampedDt;
    const headIntensity = nightLevel > 0.25 ? 2.2 * nightLevel : 0.25;
    const wantShadow = quality !== 'low';
    if (lastShadowCast !== wantShadow) {
      lastShadowCast = wantShadow;
      for (let i = 0; i < allCarVisuals.length; i++) {
        const meshes = allCarVisuals[i].glbMeshes;
        for (let m = 0; m < meshes.length; m++) {
          meshes[m].castShadow = wantShadow;
        }
      }
    }

    // --- 0) Animate ejected owners stumbling out, getting angry, and CHASING their stolen car! ---
    const angryLines = [
      'Ey, to‘xta! Mening mashinam!',
      'Hoy, qayoqqa haydayapsan?!',
      'Tush pastga, mashinamni qaytar!',
    ];
    for (let i = ejectedDrivers.length - 1; i >= 0; i--) {
      const d = ejectedDrivers[i];
      d.age += clampedDt;
      d.shoutCooldown -= clampedDt;
      const targetCar = getCarTransform(d.carIndex);
      const dx = targetCar.x - d.root.position.x;
      const dz = targetCar.z - d.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (d.age < 0.72) {
        // Phase A: violently shoved out onto the asphalt, stumbling backward!
        d.root.position.x += d.velX * (1 - d.age * 0.7) * clampedDt;
        d.root.position.z += d.velZ * (1 - d.age * 0.7) * clampedDt;
        d.root.rotation.x = Math.sin(d.age * 6.5) * 0.34;
        d.leftArm.rotation.x = -1.65;
        d.rightArm.rotation.x = -1.25;
        d.leftLeg.rotation.x = 0.45;
        d.rightLeg.rotation.x = -0.35;
      } else if (dist > 3.2 && d.age < 18.0 && dist < 44) {
        // Phase B: angry sprint directly toward his stolen car!
        d.root.rotation.x = 0.14;
        const speed = dist > 10 ? 5.6 : 4.4;
        const ux = dx / Math.max(0.01, dist);
        const uz = dz / Math.max(0.01, dist);
        d.root.position.x += ux * speed * clampedDt;
        d.root.position.z += uz * speed * clampedDt;
        d.yaw = Math.atan2(dx, dz);
        d.root.rotation.y = d.yaw;
        d.walkPhase += clampedDt * 13.5;
        const swing = Math.sin(d.walkPhase) * 0.92;
        d.leftLeg.rotation.x = swing;
        d.rightLeg.rotation.x = -swing;
        d.leftArm.rotation.x = -swing * 0.85;
        // Raise right fist angrily while chasing!
        d.rightArm.rotation.x = -1.85 + Math.sin(d.walkPhase * 1.4) * 0.35;
        if (d.shoutCooldown <= 0 && dist < 24) {
          d.shoutCooldown = 4.5;
          callbacks.onStatusToast(angryLines[Math.floor(d.age) % angryLines.length]);
        }
      } else if (dist <= 3.2 && d.age < 18.0) {
        // Phase C: caught up to stopped car — furiously banging/waving at the door!
        d.root.rotation.x = 0.08;
        d.yaw = Math.atan2(dx, dz);
        d.root.rotation.y = d.yaw;
        d.walkPhase += clampedDt * 15;
        d.leftLeg.rotation.x = 0;
        d.rightLeg.rotation.x = 0;
        d.leftArm.rotation.x = -1.4 + Math.sin(d.walkPhase) * 0.65;
        d.rightArm.rotation.x = -1.4 - Math.sin(d.walkPhase) * 0.65;
        if (d.shoutCooldown <= 0) {
          d.shoutCooldown = 3.2;
          callbacks.onStatusToast('Och eshikni! Chiq mashinamdan!');
        }
      } else {
        // Phase D: car escaped far away — slows down panting and shaking fist at the thief
        d.root.rotation.x = 0.2;
        d.yaw = Math.atan2(dx, dz);
        d.root.rotation.y = d.yaw;
        d.leftLeg.rotation.x = 0;
        d.rightLeg.rotation.x = 0;
        d.leftArm.rotation.x = -0.25;
        d.rightArm.rotation.x = -1.9 + Math.sin(d.age * 8) * 0.25;
      }

      if (d.age > 24.0 || dist > 68) {
        group.remove(d.root);
        ejectedDrivers.splice(i, 1);
      }
    }

    // --- 1) Autonomous traffic cars (obeying signals, player standing in lane, and solid car gaps!) ---
    const isLow = quality === 'low';
    const maxLoopX = mapMode === 'highway' ? 226 : 118;
    for (let i = 0; i < trafficCars.length; i++) {
      const tc = trafficCars[i];
      const active = mapMode === 'highway' || !isLow || i % 2 === 0 || !tc.aiActive;
      tc.visual.root.visible = active;
      if (!active || (activeVehicle === 'car' && drivenCarIndex === i)) continue;
      if (hijack && hijack.carIndex === i) continue;

      if (!tc.aiActive || tc.parkedByPlayer) {
        tc.speed = Math.max(0, tc.speed - 12 * clampedDt);
        tc.visual.tailMats.forEach((m) => {
          m.emissiveIntensity = 0.28;
        });
        tc.visual.headMats.forEach((m) => {
          m.emissiveIntensity = headIntensity;
        });
        continue;
      }

      let wantSpeed = tc.targetSpeed;
      if (mapMode === 'school') {
        const stopLineX = tc.dir === 1 ? -8.2 : 8.2;
        const distToStop = (stopLineX - tc.x) * tc.dir;
        if (trafficLight !== 'green' && distToStop > 0 && distToStop < 11.5) {
          wantSpeed = distToStop < 2.2 ? 0 : tc.targetSpeed * (distToStop / 11.5);
        }
      }

      // Stop behind ANY other car (traffic or Sardor!) — ZERO pass-through!
      for (let j = -1; j < trafficCars.length; j++) {
        if (j === i) continue;
        if (j >= 0 && !trafficCars[j].visual.root.visible) continue;
        const other = getCarTransform(j);
        if (Math.abs(other.z - tc.z) < 1.85) {
          const gap = (other.x - tc.x) * tc.dir;
          if (gap > 0 && gap < 11.0) {
            wantSpeed = Math.min(wantSpeed, gap < 5.6 ? 0 : tc.targetSpeed * ((gap - 5.6) / 5.4));
          }
        }
      }

      // Stop firmly when player stands in the road ahead (so player can press E to stop & take the car!)
      if (Math.abs(playerPos.z - tc.z) < 1.85) {
        const gap = (playerPos.x - tc.x) * tc.dir;
        if (gap > -0.5 && gap < 10.0) {
          wantSpeed = Math.min(wantSpeed, gap < 4.2 ? 0 : tc.targetSpeed * 0.25);
        }
      }

      const accel = wantSpeed < tc.speed ? 14.0 : 4.5;
      if (tc.speed < wantSpeed) tc.speed = Math.min(wantSpeed, tc.speed + accel * clampedDt);
      else tc.speed = Math.max(wantSpeed, tc.speed - accel * clampedDt);

      tc.x += tc.dir * tc.speed * clampedDt;
      if (tc.dir === 1 && tc.x > maxLoopX) tc.x = -maxLoopX;
      if (tc.dir === -1 && tc.x < -maxLoopX) tc.x = maxLoopX;

      tc.visual.root.position.set(tc.x, 0.072, tc.z);
      tc.visual.root.rotation.y = tc.yaw;
      animateGlbWheels(tc.visual, tc.speed, 0, clampedDt);
      if (tc.visual.fallbackGroup.visible) {
        tc.visual.wheels.forEach((w) => {
          w.rotation.x += (tc.speed / 0.31) * clampedDt;
        });
      }
      tc.visual.headMats.forEach((m) => {
        m.emissiveIntensity = headIntensity;
      });
      const braking = wantSpeed < tc.speed - 0.5 || tc.speed < 0.5;
      tc.visual.tailMats.forEach((m) => {
        m.emissiveIntensity = braking ? 3.2 : nightLevel > 0.25 ? 0.95 : 0.15;
      });
    }

    // Update headlights on Sardor if not actively driven
    if (drivenCarIndex !== -1 || activeVehicle !== 'car') {
      playerCar.headMats.forEach((m) => {
        m.emissiveIntensity = headIntensity;
      });
      playerCar.tailMats.forEach((m) => {
        m.emissiveIntensity = nightLevel > 0.25 ? 0.75 : 0.12;
      });
    }

    // --- 2) GTA-Style Carjack / Enter Animation Sequence ---
    if (hijack) {
      hijack.elapsed += clampedDt;
      const t = clamp(hijack.elapsed / hijack.duration, 0, 1);
      const info = getCarTransform(hijack.carIndex);
      const doorRightX = Math.cos(info.yaw);
      const doorRightZ = -Math.sin(info.yaw);

      // Door swings open cleanly then closes as player settles inside
      // The GLB cars have no separate door to open, and the stand-in slab looked like a loose box, so it stays hidden.
      info.visual.doorPanel.visible = false;
      const doorOpen = t < 0.25 ? t / 0.25 : t > 0.78 ? (1 - t) / 0.22 : 1;
      info.visual.doorPanel.rotation.y = -doorOpen * 1.15;

      if (hijack.standIn) {
        const moveT = clamp((t - 0.2) / 0.6, 0, 1);
        const startX = hijack.startPlayerPos.x;
        const startZ = hijack.startPlayerPos.z;
        const seatX = info.x + doorRightX * 0.4;
        const seatZ = info.z + doorRightZ * 0.4;
        hijack.standIn.root.position.set(
          startX + (seatX - startX) * moveT,
          0.072,
          startZ + (seatZ - startZ) * moveT,
        );
        hijack.standIn.rightArm.rotation.x = t < 0.5 ? -1.25 : -0.4;
        hijack.standIn.leftArm.rotation.x = t < 0.5 ? -0.9 : -0.4;
      }

      if (hijack.driverRef && t > 0.18) {
        const ejected = hijack.driverRef;
        hijack.driverRef = null;
        ejectedDrivers.push(ejected);
      }

      const idealChaseX = info.x - Math.sin(info.yaw) * 5.9;
      const idealChaseZ = info.z - Math.cos(info.yaw) * 5.9;
      camPos.set(
        hijack.startCamPos.x + (idealChaseX - hijack.startCamPos.x) * t,
        1.85 + (2.55 - 1.85) * t,
        hijack.startCamPos.z + (idealChaseZ - hijack.startCamPos.z) * t,
      );
      camLook.set(info.x, 1.05, info.z);
      vehiclePosOut.set(info.x, 0.072, info.z);

      if (t >= 1) {
        info.visual.doorPanel.visible = false;
        info.visual.doorPanel.rotation.y = 0;
        if (hijack.standIn) group.remove(hijack.standIn.root);
        drivenCarIndex = hijack.carIndex;
        hijack = null;
        activeVehicle = 'car';
        carSpeed = 0;
      }
      return { cameraPos: camPos, cameraLookAt: camLook, vehiclePos: vehiclePosOut, vehicleYaw: info.yaw };
    }

    // --- 3) Active Bicycle Riding ---
    if (activeVehicle === 'bike') {
      const maxFwd = input.sprint ? 14.0 : 10.2;
      const targetSpd = input.throttle > 0 ? input.throttle * maxFwd : input.throttle * 3.8;
      const blend = 1 - Math.exp((input.throttle !== 0 ? -3.4 : -2.2) * clampedDt);
      bikeSpeed += (targetSpd - bikeSpeed) * blend;
      if (Math.abs(bikeSpeed) < 0.05 && input.throttle === 0) bikeSpeed = 0;

      const steerRate = Math.min(1, Math.abs(bikeSpeed) / 3.2) * 1.95 * (bikeSpeed >= 0 ? 1 : -1);
      bikeYaw += input.steer * steerRate * clampedDt;
      bikeSteerVis += (input.steer * 0.42 - bikeSteerVis) * Math.min(1, clampedDt * 9);

      const nx = clamp(bike.root.position.x + Math.sin(bikeYaw) * bikeSpeed * clampedDt, -116, 116);
      const nz = clamp(bike.root.position.z + Math.cos(bikeYaw) * bikeSpeed * clampedDt, 8.5, 108.5);
      if (!isBoxBlocked(nx, nz, 0.52, activeColliders)) {
        bike.root.position.x = nx;
        bike.root.position.z = nz;
      } else {
        bikeSpeed *= -0.25;
      }

      bike.root.rotation.y = bikeYaw;
      bike.root.rotation.z = clamp(-input.steer * Math.min(1, Math.abs(bikeSpeed) / 6) * 0.16, -0.18, 0.18);
      bike.steerFork.rotation.y = bikeSteerVis;
      bike.frontWheel.rotation.x += (bikeSpeed / 0.32) * clampedDt;
      bike.rearWheel.rotation.x += (bikeSpeed / 0.32) * clampedDt;

      camPos.set(bike.root.position.x - Math.sin(bikeYaw) * 3.2, bike.root.position.y + 1.85, bike.root.position.z - Math.cos(bikeYaw) * 3.2);
      camLook.set(bike.root.position.x + Math.sin(bikeYaw) * 2.5, bike.root.position.y + 1.15, bike.root.position.z + Math.cos(bikeYaw) * 2.5);
      vehiclePosOut.copy(bike.root.position);
      return { cameraPos: camPos, cameraLookAt: camLook, vehiclePos: vehiclePosOut, vehicleYaw: bikeYaw };
    }

    // --- 4) Active Car Driving WITH SOLID CAR-TO-CAR BUMPER COLLISIONS! ---
    if (activeVehicle === 'car') {
      const info = getCarTransform(drivenCarIndex);
      info.visual.headMats.forEach((m) => {
        m.emissiveIntensity = Math.max(0.85, headIntensity);
      });
      const isBraking = input.throttle < 0;
      info.visual.tailMats.forEach((m) => {
        m.emissiveIntensity = isBraking ? 3.6 : nightLevel > 0.25 ? 1.1 : 0.2;
      });

      const pSpecs = drivenCarIndex === -1 ? CAR_CATALOG[playerModelId].specs : null;
      const spdMult = pSpecs ? pSpecs.speedMult : 1.0;
      const accMult = pSpecs ? pSpecs.accelMult : 1.0;
      const brkMult = pSpecs ? pSpecs.brakeMult : 1.0;
      const strMult = pSpecs ? pSpecs.steerMult : 1.0;

      const maxFwd = (input.sprint ? (mapMode === 'highway' ? 28.0 : 22.0) : 17.5) * spdMult;
      const targetSpd = input.throttle > 0 ? input.throttle * maxFwd : input.throttle * 6.5 * brkMult;
      const rate = input.throttle > 0 ? 2.8 * accMult : input.throttle < 0 ? 3.2 * brkMult : 1.6;
      carSpeed += (targetSpd - carSpeed) * (1 - Math.exp(-rate * clampedDt));
      if (Math.abs(carSpeed) < 0.08 && input.throttle === 0) carSpeed = 0;

      const steerFactor = clamp(Math.abs(carSpeed) / 5.5, 0, 1) * (carSpeed >= 0 ? 1 : -1);
      const nextYaw = info.yaw + input.steer * steerFactor * 1.48 * strMult * clampedDt;

      const minX = mapMode === 'highway' ? -224 : -116;
      const maxX = mapMode === 'highway' ? 224 : 116;
      const minZ = mapMode === 'highway' ? -72 : 46.5;
      const maxZ = mapMode === 'highway' ? 72 : 108.5;

      let nx = clamp(info.x + Math.sin(nextYaw) * carSpeed * clampedDt, minX, maxX);
      let nz = clamp(info.z + Math.cos(nextYaw) * carSpeed * clampedDt, minZ, maxZ);

      if (isBoxBlocked(nx, nz, 1.0, activeColliders)) {
        if (Math.abs(carSpeed) > 3 && crashToastCooldown <= 0) {
          crashToastCooldown = 1.2;
          callbacks.onStatusToast('To‘qnashuv!');
        }
        nx = info.x;
        nz = info.z;
        carSpeed *= -0.25;
      }

      // Check solid car-to-car bumper collisions against EVERY other car!
      for (let j = -1; j < trafficCars.length; j++) {
        if (j === drivenCarIndex) continue;
        if (j >= 0 && !trafficCars[j].visual.root.visible) continue;
        const other = getCarTransform(j);
        const dx = nx - other.x;
        const dz = nz - other.z;
        const minDist = (info.halfL + other.halfL) * 0.68;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 0.001) {
          const ux = dx / dist;
          const uz = dz / dist;
          const overlap = minDist - dist;
          nx += ux * overlap * 0.72;
          nz += uz * overlap * 0.72;
          // Push struck car slightly along impact vector and halt it briefly!
          setCarPos(j, other.x - ux * overlap * 0.35, other.z - uz * overlap * 0.35, other.yaw);
          if (j >= 0) {
            trafficCars[j].speed = 0;
          }
          if (Math.abs(carSpeed) > 2.2 && crashToastCooldown <= 0) {
            crashToastCooldown = 1.1;
            callbacks.onStatusToast('Avtomobilga urildingiz!');
          }
          carSpeed *= -0.22;
        }
      }

      setCarPos(drivenCarIndex, nx, nz, nextYaw);
      animateGlbWheels(info.visual, carSpeed, input.steer, clampedDt);
      if (info.visual.fallbackGroup.visible) {
        info.visual.wheels.forEach((w) => {
          w.rotation.x += (carSpeed / 0.31) * clampedDt;
        });
      }

      camPos.set(nx - Math.sin(nextYaw) * 5.9, 2.62, nz - Math.cos(nextYaw) * 5.9);
      camLook.set(nx + Math.sin(nextYaw) * 3.5, 1.05, nz + Math.cos(nextYaw) * 3.5);
      vehiclePosOut.set(nx, 0.072, nz);
      return { cameraPos: camPos, cameraLookAt: camLook, vehiclePos: vehiclePosOut, vehicleYaw: nextYaw };
    }

    return null;
  };

  const dispose = (): void => {
    disposedFlag = true;
    registry.unregister('vehicle_bike');
    registry.unregister('vehicle_car');
    trafficCars.forEach((tc) => registry.unregister(`vehicle_${tc.id}`));
    ejectedDrivers.forEach((d) => group.remove(d.root));
    ejectedDrivers.length = 0;
    if (hijack?.standIn) group.remove(hijack.standIn.root);
    hijack = null;
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    getActiveVehicle,
    isRiding: () => activeVehicle !== null || hijack !== null,
    isAnimatingEnter: () => hijack !== null,
    exitCurrentVehicle,
    setMapMode,
    setColliders,
    setPlayerCarSelection,
    setPlayerCarTint,
    setPlayerCarConfig,
    resolvePlayerCollision,
    update,
    dispose,
  };
}
