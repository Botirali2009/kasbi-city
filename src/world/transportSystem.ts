import * as THREE from 'three';
import { clamp } from '../engine/constants';
import { isTouchDevice } from '../engine/deviceTier';
import { intoBox, type CollisionBox } from '../engine/geometryBuilder';
import type { RoadSpot } from './kasbi/roads';
import type { LanePoint } from './kasbi/roads';
import type { KasbiTown } from './kasbi/town';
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
} from './carMaterials';
import { CarLod, type CarLook } from './carLod';
import { CarPhysics, type OtherCar } from './carPhysics';
import { CAR_TUNING } from './carTuning';
import { CrashBits } from './crashBits';
import { SkidMarks } from './skidMarks';
import { TyreSmoke } from './tyreSmoke';

export type VehicleKind = 'bike' | 'car';

export interface ActiveVehicleHud {
  kind: VehicleKind;
  name: string;
  speedKmh: number;
  lightState: 'green' | 'yellow' | 'red';
  /** Cars only: 'R', 'D' while standing, or the gear number. */
  gear?: string;
  /** Cars only: engine speed, 0..1 of the red line in twentieths. */
  revs?: number;
  handbrake?: boolean;
}

/** What the sound system needs to know about the driven car. */
export interface CarSoundState {
  model: CarModelId;
  rpm: number;
  throttle: number;
  speed: number;
  /** 0..1 while the wheels are spun on the spot. */
  burn: number;
  squeal: number;
}

export interface TransportCallbacks {
  hasOwnedBicycle: () => boolean;
  onEnterVehicle: (kind: VehicleKind, name: string) => void;
  onExitVehicle: (kind: VehicleKind, exitX: number, exitY: number, exitZ: number, yaw: number) => void;
  onStatusToast: (msg: string) => void;
  /** A car hit something, at this closing speed (m/s). */
  onCrash?: (speed: number) => void;
}

export interface VehicleInput {
  throttle: number; // -1..1
  steer: number; // -1..1 (+left, -right)
  sprint: boolean;
  /** Pedal pressed all the way; otherwise a key press drives calmly. */
  fullGas: boolean;
  /** Freezes the driven car. */
  paused: boolean;
  handbrake: boolean;
  /** Gas and brake together. */
  burnout: boolean;
}

export interface TransportHandle {
  group: THREE.Group;
  getActiveVehicle: () => ActiveVehicleHud | null;
  /** Where the other cars are: for tests and the map. */
  trafficPositions: () => Array<{ x: number; z: number; yaw: number; speed: number }>;
  getCarSound: () => CarSoundState | null;
  /** The car knocked something light over. */
  slowCar: (share: number) => void;
  isRiding: () => boolean;
  isAnimatingEnter: () => boolean;
  exitCurrentVehicle: () => void;
  /** `parked`: where the player's car waits in the town. */
  setMapMode: (mode: 'school' | 'highway' | 'kasbi', town?: KasbiTown | null, parked?: LanePoint) => void;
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
    /** How fast the camera closes in on cameraPos (1/s). */
    follow: number;
    /** Extra field of view, in degrees. */
    fov: number;
  } | null;
  dispose: () => void;
}

interface CarVisual {
  root: THREE.Group;
  fallbackGroup: THREE.Group;
  glbSlot: THREE.Group;
  lod: CarLod | null;
  wheels: THREE.Mesh[];
  headMats: THREE.MeshStandardMaterial[];
  tailMats: THREE.MeshStandardMaterial[];
  tailLevel: number;
  doorPanel: THREE.Mesh;
  /** Wheel pivots baked into the car GLB (kc_wheel_* nodes): steer around Y, spin around the axle. */
  glbWheels: GlbWheel[];
  /** World metres per GLB unit, to turn road speed into wheel turns. */
  glbScale: number;
  wheelRadius: number;
  targetLength: number;
  targetWidth: number;
  colorHex: number;
}

interface GlbWheel {
  steer: THREE.Object3D;
  spin: THREE.Object3D;
  front: boolean;
  left: boolean;
  baseY: number;
  axis: THREE.Vector3;
}

/** Display name of each model in the game (own names, no real brands). */
const CAR_DISPLAY_NAME: Record<CarModelId, string> = {
  onix: 'Sardor sedan',
  cobalt: 'Qorabek sedan',
  spark: 'Oltin xetchbek',
  damas: 'Uchqun miniven',
  malibu13: 'Lochin sedan',
  malibu19: 'Toshkent sedan',
};

/** Collect the wheel pivots that the asset pipeline split out of each car model. */
function collectGlbWheels(model: THREE.Object3D, carRoot: THREE.Object3D): GlbWheel[] {
  const out: GlbWheel[] = [];
  const at = new THREE.Vector3();
  carRoot.updateWorldMatrix(true, true);
  model.traverse((obj) => {
    const ud = obj.userData as { kcWheel?: boolean; front?: boolean; axis?: number[] };
    if (!ud.kcWheel || !obj.children[0]) return;
    out.push({
      steer: obj,
      spin: obj.children[0],
      front: Boolean(ud.front),
      left: carRoot.worldToLocal(obj.getWorldPosition(at)).x > 0,
      baseY: obj.position.y,
      axis: new THREE.Vector3(...((ud.axis as [number, number, number]) ?? [1, 0, 0])).normalize(),
    });
  });
  return out;
}

/** Roll the wheels by the distance travelled. */
function rollWheels(cv: CarVisual, speed: number, dt: number): void {
  for (const w of cv.glbWheels) {
    w.spin.rotateOnAxis(w.axis, (speed * dt) / cv.wheelRadius);
    if (w.front) w.steer.rotation.y *= Math.max(0, 1 - dt * 6);
  }
  if (cv.fallbackGroup.visible) for (const w of cv.wheels) w.rotation.x += (speed / 0.31) * dt;
}

/** Steering, spinning, locking and spring travel of each wheel, as the physics has them. */
/**
 * 0 dark .. 1 braking. The lens itself lights up, pure red and at a modest brightness: tone mapping turns anything
 * brighter pink.
 */
function setTail(cv: CarVisual, level: number): void {
  if (cv.tailLevel === level) return;
  cv.tailLevel = level;
  for (const m of cv.tailMats) {
    m.emissiveIntensity = 0.06 + level * 0.94;
    m.color.setHex(level === 1 ? 0x2a0000 : 0x6e0a0a);
  }
}

function poseWheels(cv: CarVisual, car: CarPhysics, dt: number): void {
  for (const w of cv.glbWheels) {
    const st = car.wheels.find((k) => k.front === w.front && k.left === w.left);
    if (!st) continue;
    w.spin.rotateOnAxis(w.axis, (st.surface * dt) / cv.wheelRadius);
    w.steer.position.y = w.baseY + st.lift / cv.glbScale;
    if (w.front) w.steer.rotation.y = car.steerAngle;
  }
  if (cv.fallbackGroup.visible) for (const w of cv.wheels) w.rotation.x += (car.speed / 0.31) * dt;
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
  /** Knocked out of its lane; > 0 counts down until it drives on (s). */
  dazed: number;
  visual: CarVisual;
  /** Lane and next turn on the town map. */
  way?: { now: RoadSpot; next: RoadSpot } | null;
  /** Seconds spent standing behind something. */
  held?: number;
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
    lod: null,
    glbWheels: [],
    glbScale: 1,
    wheelRadius: 0.3,
    wheels,
    headMats: [headMat],
    tailMats: [tailMat],
    tailLevel: -1,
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
    const [lx, lz] = intoBox(colliders[i], x, z);
    if (lx + halfSize > x0 && lx - halfSize < x1 && lz + halfSize > z0 && lz - halfSize < z1) {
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
  const touchScreen = isTouchDevice();

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let activeColliders: CollisionBox[] = colliders;
  let disposedFlag = false;
  let lastShadowCast: boolean | null = null;
  let mapMode: 'school' | 'highway' | 'kasbi' = 'school';
  let town: KasbiTown | null = null;
  let crashToastCooldown = 0;
  let playerModelId: CarModelId = 'onix';
  let playerColorHex = 0x1e40af;
  let playerTint = false;
  let playerConfig: CarCustomConfig = { ...DEFAULT_CAR_CONFIG };
  let playerSpoilerStyle: CarCustomConfig['spoilerStyle'] = 'none';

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
  playerCar.root.rotation.set(0, playerCarYaw, 0);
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
      dazed: 0,
      visual,
    };
  });

  const allCarVisuals: CarVisual[] = [playerCar, ...trafficCars.map((t) => t.visual)];

  /** Puts the real model (with its far copies) into a car; the simple body hides once the first copy is in. */
  const attachModel = (cv: CarVisual, modelId: CarModelId, look: () => CarLook, onLevel?: () => void): CarLod => {
    const lod = new CarLod(modelId, cv.targetLength, look, (level, scale) => {
      cv.headMats = lod.headMats;
      cv.tailMats = lod.tailMats;
      cv.tailLevel = -1;
      cv.glbWheels.push(...collectGlbWheels(level, cv.root));
      cv.glbScale = scale;
      cv.fallbackGroup.visible = false;
      onLevel?.();
    });
    cv.lod?.dispose();
    cv.lod = lod;
    cv.glbWheels.length = 0;
    cv.wheelRadius = CAR_TUNING[modelId].wheelRadius;
    lod.setCastShadow(lastShadowCast === true);
    cv.glbSlot.rotation.y = CAR_CATALOG[modelId].forwardZRotY;
    cv.glbSlot.add(lod.object);
    return lod;
  };

  const applyPlayerPaint = () => {
    const isLight = playerColorHex === 0xc8d0da || playerColorHex === 0x8d97a4;
    playerLod.paintMats.forEach((m) => {
      m.color.setHex(playerColorHex);
      m.roughness = isLight ? 0.28 : 0.23;
      m.metalness = isLight ? 0.22 : 0.42;
      m.needsUpdate = true;
    });
  };
  const attachPlayerModel = () =>
    attachModel(playerCar, playerModelId, () => ({ ...playerConfig, colorHex: playerColorHex }), applyPlayerPaint);
  let playerLod = attachPlayerModel();
  syncPlayerSpoiler();
  trafficCars.forEach((t, i) => attachModel(t.visual, trafficSpecs[i].modelId, () => ({ colorHex: t.visual.colorHex })));

  // Active state
  let activeVehicle: VehicleKind | null = null;
  let drivenCarIndex = -1; // -1 = Sardor playerCar, >=0 = trafficCars[idx]
  /** Physics of the car being driven, or of one still rolling after its driver got out. */
  let car: CarPhysics | null = null;
  let coasting = 0;
  let camYaw = 0;
  let camDist = 5.9;
  let camSettle = 0;
  let camShake = 0;
  let camTime = 0;
  const skids = new SkidMarks(0.079);
  const smoke = new TyreSmoke();
  const bits = new CrashBits(0.085);
  group.add(skids.mesh, smoke.mesh, bits.mesh);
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
      playerCar.root.rotation.set(0, yaw, 0);
    } else {
      const tc = trafficCars[idx];
      tc.x = x;
      tc.z = z;
      tc.yaw = yaw;
      tc.visual.root.position.set(x, 0.072, z);
      tc.visual.root.rotation.set(0, yaw, 0);
    }
  };

  const modelOf = (idx: number): CarModelId => (idx === -1 ? playerModelId : trafficSpecs[idx].modelId);

  const startCar = (idx: number) => {
    const info = getCarTransform(idx);
    const m = 0.9;
    car = new CarPhysics(modelOf(idx), 0.072, info.x, info.z, info.yaw,
      mapMode === 'kasbi' && town
        ? town.edge
        : mapMode === 'highway'
        ? { minX: -224 - m, maxX: 224 + m, minZ: -72 - m, maxZ: 72 + m }
        : { minX: -116 - m, maxX: 116 + m, minZ: 46.5 - m, maxZ: 108.5 + m });
    coasting = 0;
    camYaw = info.yaw;
    camDist = 5.9;
    camSettle = 0;
  };

  /** Ends the simulation and leaves the car standing where it is. */
  const parkCar = () => {
    if (!car) return;
    const { visual } = getCarTransform(drivenCarIndex);
    for (const w of visual.glbWheels) w.steer.position.y = w.baseY;
    setCarPos(drivenCarIndex, car.position.x, car.position.z, car.yaw);
    trafficCars.forEach((tc) => {
      if (tc.dazed > 0) tc.speed = 0;
    });
    car = null;
    coasting = 0;
  };

  /** One frame of the driven (or still rolling) car, with everything around it that it can hit. */
  const stepCar = (dt: number, input: VehicleInput | null) => {
    if (!car) return;
    const info = getCarTransform(drivenCarIndex);
    const near: OtherCar[] = [];
    for (let j = -1; j < trafficCars.length; j++) {
      if (j === drivenCarIndex || (j >= 0 && !trafficCars[j].visual.root.visible)) continue;
      const o = getCarTransform(j);
      if (!car.struck(j) && Math.hypot(o.x - info.x, o.z - info.z) > 45) continue;
      const tc = j >= 0 ? trafficCars[j] : null;
      near.push({ key: j, x: o.x, z: o.z, yaw: o.yaw, speed: tc?.aiActive ? tc.speed : 0, mass: CAR_TUNING[modelOf(j)].mass, halfL: o.halfL, halfW: o.halfW });
    }
    car.setOthers(near);

    const pedal = input ? input.throttle : 0;
    car.update(
      dt,
      input
        ? {
            gas: Math.max(0, pedal) * (input.fullGas ? 1 : 0.72),
            brake: Math.max(0, -pedal),
            steer: input.steer,
            handbrake: input.handbrake,
            burnout: input.burnout,
          }
        : { gas: 0, brake: car.speed > 0.6 ? 0.7 : 0, steer: 0, handbrake: Math.abs(car.speed) < 2, burnout: false },
      activeColliders,
    );

    for (const o of near) {
      const hit = car.struck(o.key);
      if (!hit) continue;
      setCarPos(o.key, hit.x, hit.z, hit.yaw);
      const stopped = hit.speed < 0.15;
      if (o.key >= 0) {
        trafficCars[o.key].speed = 0;
        if (!stopped) trafficCars[o.key].dazed = 2.4;
      }
      if (stopped) car.release(o.key);
    }

    const crash = car.takeCrash();
    if (crash && crash.speed > 0.8) {
      camShake = Math.max(camShake, Math.min(0.28, crash.speed * 0.02));
      callbacks.onCrash?.(crash.speed);
      if (crash.speed > 3) {
        const at = new THREE.Vector3(...crash.at);
        info.visual.lod?.dent(info.visual.root, at.clone(), new THREE.Vector3(...crash.push), crash.speed);
        if (crash.car) {
          const other = getCarTransform(crash.key).visual;
          other.lod?.dent(other.root, new THREE.Vector3(...crash.otherAt), new THREE.Vector3(...crash.otherPush), crash.speed);
        }
        if (crash.speed > 5) {
          info.visual.root.localToWorld(at);
          bits.burst(at.x, Math.max(0.3, at.y), at.z, crash.speed, info.visual.colorHex);
        }
      }
      if (input && crash.speed > 2.5 && crashToastCooldown <= 0) {
        crashToastCooldown = 1.2;
        callbacks.onStatusToast(crash.car ? 'Avtomobilga urildingiz!' : 'To‘qnashuv!');
      }
    }

    setCarPos(drivenCarIndex, car.position.x, car.position.z, car.yaw);
    info.visual.root.position.set(car.position.x, car.position.y, car.position.z);
    info.visual.root.quaternion.set(car.quaternion.x, car.quaternion.y, car.quaternion.z, car.quaternion.w);
    poseWheels(info.visual, car, dt);
    skids.update(car.wheels);
    for (const w of car.wheels) {
      const strength = w.grounded ? clamp((w.slide - 0.4) / 0.6, 0, 1) * Math.max(car.burn, clamp((Math.abs(car.speed) - 3) / 8, 0, 0.75)) : 0;
      if (strength < 0.06) continue;
      // It leaves the back of the tyre: thrown rearwards by a spinning wheel, and out of the arch to the car's side.
      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      const side = Math.sign((w.x - car.position.x) * fz - (w.z - car.position.z) * fx);
      const back = car.burn * 2.6;
      const out = 0.4 + car.burn * 1.3;
      smoke.emit(w.x - fx * 0.22 + fz * side * 0.08, w.z - fz * 0.22 - fx * side * 0.08, -fx * back + fz * side * out, -fz * back - fx * side * out, strength, dt);
    }
  };

  /** One frame of a car that follows the streets of the town. */
  const driveInTown = (tc: TrafficCarState, i: number, map: KasbiTown, playerPos: THREE.Vector3, dt: number, head: number, night: number) => {
    const roads = map.roads;
    if (!tc.way || Math.hypot(tc.x - playerPos.x, tc.z - playerPos.z) > 280) {
      // First ride or left far behind: appear on a street out of sight, further along.
      const spot = roads.around(playerPos.x, playerPos.z, tc.way === undefined ? 35 : 130, 220);
      if (!spot) return;
      const p = roads.point(spot, 0, null);
      for (let j = -1; j < trafficCars.length; j++) {
        if (j === i) continue;
        const o = getCarTransform(j);
        if (Math.hypot(o.x - p.x, o.z - p.z) < 14) return;
      }
      tc.way = { now: spot, next: roads.choose(spot) };
      tc.x = p.x;
      tc.z = p.z;
      tc.yaw = p.yaw;
      tc.speed = roads.speed(spot.edge) * 0.6;
    }
    const way = tc.way;
    const length = roads.edgeLength(way.now.edge);
    // Aim at a point ahead on the lane; the car turns as fast as its wheels allow, so corners come out round.
    const look = 3 + tc.speed * 0.42;
    const goal = roads.point(way.now, look, way.next);
    const far = roads.point(way.now, look + 7 + tc.speed, way.next);
    const err = Math.atan2(Math.sin(Math.atan2(goal.x - tc.x, goal.z - tc.z) - tc.yaw), Math.cos(Math.atan2(goal.x - tc.x, goal.z - tc.z) - tc.yaw));
    const bend = Math.abs(Math.atan2(Math.sin(far.yaw - tc.yaw), Math.cos(far.yaw - tc.yaw)));
    let want = roads.speed(way.now.edge) * (0.62 + (i % 3) * 0.09);
    if (bend > 0.25) want = Math.min(want, bend > 0.9 ? 4.2 : 7.5);
    if (roads.givesWay(way.now) && length - way.now.s < 18) want = Math.min(want, 3.2);
    const line = roads.stopAhead(way.now);
    if (line !== null && line < 26) want = Math.min(want, line < 1.2 ? 0 : line * 0.5);
    const fx = Math.sin(tc.yaw);
    const fz = Math.cos(tc.yaw);
    const mind = (x: number, z: number, stopAt: number, facing = 0) => {
      const ahead = (x - tc.x) * fx + (z - tc.z) * fz;
      const side = Math.abs((x - tc.x) * fz - (z - tc.z) * fx);
      // While it pulls out it looks only at what is straight in its new path.
      if (tc.held !== undefined && tc.held < 0 && side > 0.9) return;
      if (ahead > 0 && ahead < stopAt + 8 + tc.speed * 0.8 && side < (Math.cos(facing - tc.yaw) < -0.5 ? 1.15 : 1.75)) want = Math.min(want, ahead < stopAt ? 0 : (ahead - stopAt) * 0.7);
    };
    for (let j = -1; j < trafficCars.length; j++) {
      if (j === i) continue;
      const o = getCarTransform(j);
      mind(o.x, o.z, 5.8, o.yaw);
    }
    if (activeVehicle !== 'car') mind(playerPos.x, playerPos.z, 4.4, tc.yaw);
    // Something stands in the lane: go round it by the other one, or give up when nobody sees it.
    const playerFar = Math.hypot(tc.x - playerPos.x, tc.z - playerPos.z) > 9;
    const held = tc.held ?? 0;
    tc.held = held < 0 ? Math.min(0, held + dt) : tc.speed < 0.4 && line === null ? held + dt : 0;
    if (tc.held > 1.6 && roads.hasTwoLanes(way.now.edge)) {
      way.now.lane = way.next.lane = 1 - way.now.lane;
      tc.held = -4;
      tc.speed = 2;
    } else if (tc.held > 3 && playerFar) {
      // Two cars wait for each other in a narrow place: one squeezes past.
      tc.held = -3;
    } else if (tc.held > 12 && Math.hypot(tc.x - playerPos.x, tc.z - playerPos.z) > 60) tc.way = null;
    const braking = want < tc.speed - 0.4 || tc.speed < 0.3;
    tc.speed = want < tc.speed ? Math.max(want, tc.speed - 7.5 * dt) : Math.min(want, tc.speed + 2.6 * dt);
    const most = (tc.speed / 4.4) * dt;
    tc.yaw += clamp(err * Math.min(1, dt * 7), -most, most);
    tc.x += Math.sin(tc.yaw) * tc.speed * dt;
    tc.z += Math.cos(tc.yaw) * tc.speed * dt;
    // Progress along the lane, measured where the car really is.
    const here = roads.point(way.now, 0, way.next);
    way.now.s += Math.max(-0.2, (tc.x - here.x) * Math.sin(here.yaw) + (tc.z - here.z) * Math.cos(here.yaw));
    if (way.now.s >= length) {
      const over = way.now.s - length;
      way.now = { ...way.next, s: Math.min(over, 3) };
      way.next = roads.choose(way.now);
    }
    // Lost its lane (hit by the player and pushed away): find the nearest one again.
    if (Math.hypot(tc.x - here.x, tc.z - here.z) > 16) {
      way.now = roads.nearest(tc.x, tc.z, tc.yaw);
      way.next = roads.choose(way.now);
    }
    tc.visual.root.position.set(tc.x, 0.072, tc.z);
    tc.visual.root.rotation.set(0, tc.yaw, 0);
    rollWheels(tc.visual, tc.speed, dt);
    tc.visual.headMats.forEach((m) => {
      m.emissiveIntensity = head;
    });
    setTail(tc.visual, braking ? 1 : night > 0.25 ? 0.4 : 0.05);
  };

  /** Longest clear distance for the chase camera behind the car, so it never sits inside a wall. */
  const clearBehind = (px: number, pz: number, ux: number, uz: number, want: number): number => {
    let best = want;
    for (const box of activeColliders) {
      const [x0, z0, x1, z1, y0, y1] = box;
      if (y1 < 1.7 || y0 > 2.4) continue;
      const [x, z] = intoBox(box, px, pz);
      const [dx, dz] = intoBox(box, ux, uz, true);
      let t0 = 0;
      let t1 = best;
      if (Math.abs(dx) < 1e-5) {
        if (x < x0 || x > x1) continue;
      } else {
        const a = (x0 - x) / dx;
        const b = (x1 - x) / dx;
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (Math.abs(dz) < 1e-5) {
        if (z < z0 || z > z1) continue;
      } else {
        const a = (z0 - z) / dz;
        const b = (z1 - z) / dz;
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 < t1 && t0 > 0.3) best = Math.min(best, t0 - 0.35);
    }
    return Math.max(2.4, best);
  };

  const startHijackAnimation = (idx: number) => {
    const info = getCarTransform(idx);
    const isAiCar = idx >= 0 && trafficCars[idx].aiActive;
    if (idx >= 0) {
      trafficCars[idx].speed = 0;
      trafficCars[idx].parkedByPlayer = true;
      trafficCars[idx].aiActive = false;
    }
    if (car) parkCar();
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
      isAiCar ? 'Hoy, to‘xta! Bu mening mashinam!' : touchScreen ? info.name : `${info.name} · W A S D, Space — qo‘l tormozi, E — chiqish`,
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
      canUse: (ctx) => !ctx.isFly && !ctx.isBusy && activeVehicle === null && hijack === null && mapMode !== 'highway',
      use: () => {
        activeVehicle = 'bike';
        bikeSpeed = 0;
        const name = callbacks.hasOwnedBicycle() ? 'Shaxsiy velosiped' : 'Maktab velosipedi';
        callbacks.onEnterVehicle('bike', name);
        callbacks.onStatusToast(touchScreen ? name : `${name} · E — tushish`);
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

  const setMapMode = (mode: 'school' | 'highway' | 'kasbi', map: KasbiTown | null = null, parked?: LanePoint) => {
    town = map;
    if (hijack) {
      if (hijack.standIn) group.remove(hijack.standIn.root);
      hijack = null;
    }
    activeVehicle = null;
    parkCar();
    skids.clear();
    smoke.clear();
    bits.clear();
    allCarVisuals.forEach((cv) => cv.lod?.repair());
    drivenCarIndex = -1;
    bikeSpeed = 0;
    mapMode = mode;

    if (mode !== 'highway') {
      bike.root.position.set(-7.6, 0.06, 43.2);
      bikeYaw = Math.PI * 0.22;
      bike.root.rotation.set(0, bikeYaw, 0);
    }
    if (mode === 'kasbi' && town) {
      bike.root.visible = true;
      ({ x: playerCarX, z: playerCarZ, yaw: playerCarYaw } = parked ?? town.start);
      playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
      playerCar.root.rotation.set(0, playerCarYaw, 0);
      trafficCars.forEach((tc) => {
        tc.way = undefined;
        tc.parkedByPlayer = false;
        tc.aiActive = true;
        tc.dazed = 0;
        // Out of the way until its first street is found.
        tc.x = playerCarX;
        tc.z = -9000;
      });
    } else if (mode === 'highway') {
      bike.root.visible = false;
      playerCarX = 0;
      playerCarZ = 3.2;
      playerCarYaw = Math.PI * 0.5;
      playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
      playerCar.root.rotation.set(0, playerCarYaw, 0);
      trafficCars.forEach((tc, i) => {
        const sp = trafficSpecs[i];
        tc.laneZ = sp.hwyLaneZ;
        tc.x = sp.hwyStartX;
        tc.z = sp.hwyLaneZ;
        tc.yaw = sp.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        tc.speed = sp.speed;
        tc.parkedByPlayer = false;
        tc.aiActive = true;
        tc.dazed = 0;
        tc.visual.root.position.set(tc.x, 0.072, tc.z);
        tc.visual.root.rotation.set(0, tc.yaw, 0);
      });
    } else {
      bike.root.visible = true;
      playerCarX = 12.2;
      playerCarZ = 54.05;
      playerCarYaw = -Math.PI * 0.5;
      playerCar.root.position.set(playerCarX, 0.072, playerCarZ);
      playerCar.root.rotation.set(0, playerCarYaw, 0);
      trafficCars.forEach((tc, i) => {
        const sp = trafficSpecs[i];
        tc.laneZ = sp.schoolLaneZ;
        tc.x = sp.schoolStartX;
        tc.z = sp.schoolLaneZ;
        tc.yaw = sp.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        tc.speed = sp.speed;
        tc.parkedByPlayer = false;
        tc.aiActive = true;
        tc.dazed = 0;
        tc.visual.root.position.set(tc.x, 0.072, tc.z);
        tc.visual.root.rotation.set(0, tc.yaw, 0);
      });
    }
  };

  const setColliders = (next: CollisionBox[]) => {
    activeColliders = next;
  };

  const setPlayerCarTint = (tinted: boolean) => {
    playerTint = tinted;
    playerConfig = { ...playerConfig, tintLevel: tinted ? 95 : 0 };
    applyGlassTint(playerLod.glassMats, tinted);
  };

  const setPlayerCarConfig = (config: CarCustomConfig) => {
    playerConfig = { ...config };
    playerTint = config.tintLevel > 0;
    applyGlassTintLevel(playerLod.glassMats, config.tintLevel);
    applyHeadlightPreset(playerCar.headMats, config.headlightPreset, 0.35);
    applyRimFinish(playerLod.rimMats, config.rimFinish);
    if (playerSpoilerStyle !== config.spoilerStyle) syncPlayerSpoiler();
  };

  const setPlayerCarSelection = (modelId: CarModelId, colorHex: number) => {
    playerColorHex = colorHex;
    playerCar.colorHex = colorHex;
    playerLod.repair();
    if (modelId === playerModelId) {
      applyPlayerPaint();
      return;
    }
    playerModelId = modelId;
    playerCarItem.label = CAR_DISPLAY_NAME[modelId];
    playerCar.targetLength = CAR_CATALOG[modelId].defaultLength;
    playerCar.targetWidth = CAR_CATALOG[modelId].defaultWidth;
    playerLod = attachPlayerModel();
    syncPlayerSpoiler();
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
      // The driver's door, or the other side when a wall is there.
      const side = isBoxBlocked(info.x + Math.cos(info.yaw) * 1.65, info.z - Math.sin(info.yaw) * 1.65, 0.3, activeColliders) ? -1 : 1;
      const sideX = info.x + Math.cos(info.yaw) * 1.65 * side;
      const sideZ = info.z - Math.sin(info.yaw) * 1.65 * side;
      coasting = 5;
      callbacks.onExitVehicle('car', sideX, 0.072, sideZ, info.yaw);
    }
  };

  const trafficPositions = () => trafficCars.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, speed: t.speed }));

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
      speedKmh: Math.round(Math.abs(car?.speed ?? 0) * 3.6),
      lightState: lastLightState,
      gear: car?.gear === -1 ? 'R' : car && car.speed > 1 ? String(car.gear) : 'D',
      revs: car ? Math.round((car.rpm / CAR_TUNING[car.model].redlineRpm) * 20) / 20 : 0,
      handbrake: car?.handbrake ?? false,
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
    if (!input.paused) {
      smoke.update(clampedDt, nightLevel);
      bits.update(clampedDt);
    }
    const headIntensity = nightLevel > 0.25 ? 2.2 * nightLevel : 0.25;
    const wantShadow = quality !== 'low';
    if (lastShadowCast !== wantShadow) {
      lastShadowCast = wantShadow;
      for (let i = 0; i < allCarVisuals.length; i++) {
        allCarVisuals[i].lod?.setCastShadow(wantShadow);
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
      const active = mapMode !== 'school' || !isLow || i % 2 === 0 || !tc.aiActive;
      tc.visual.root.visible = active;
      if (!active || (activeVehicle === 'car' && drivenCarIndex === i)) continue;
      if (hijack && hijack.carIndex === i) continue;

      if (!tc.aiActive || tc.parkedByPlayer) {
        // In the big town a car left far behind goes back to its rounds.
        if (mapMode === 'kasbi' && Math.hypot(tc.x - playerPos.x, tc.z - playerPos.z) > 260) {
          tc.aiActive = true;
          tc.parkedByPlayer = false;
          tc.way = null;
        }
        tc.speed = Math.max(0, tc.speed - 12 * clampedDt);
        setTail(tc.visual, 0.1);
        tc.visual.headMats.forEach((m) => {
          m.emissiveIntensity = headIntensity;
        });
        continue;
      }

      if (tc.dazed > 0) {
        // Just been hit: lights on, engine stalled, then back to its lane.
        tc.dazed -= clampedDt;
        setTail(tc.visual, 1);
        continue;
      }

      if (mapMode === 'kasbi' && town) {
        driveInTown(tc, i, town, playerPos, clampedDt, headIntensity, nightLevel);
        continue;
      }

      const laneYaw = tc.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const offLane = Math.abs(tc.z - tc.laneZ) > 0.03 || Math.abs(Math.sin(tc.yaw - laneYaw)) > 0.02 || Math.cos(tc.yaw - laneYaw) < 0;
      let wantSpeed = offLane ? Math.min(4.5, tc.targetSpeed) : tc.targetSpeed;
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

      if (offLane) {
        // Steer back to a point ahead in the lane.
        const goal = Math.atan2(tc.dir * 6, tc.laneZ - tc.z);
        const err = Math.atan2(Math.sin(goal - tc.yaw), Math.cos(goal - tc.yaw));
        const most = (tc.speed / 4.2) * clampedDt;
        tc.yaw += clamp(err, -most, most);
        tc.x += Math.sin(tc.yaw) * tc.speed * clampedDt;
        tc.z += Math.cos(tc.yaw) * tc.speed * clampedDt;
      } else {
        tc.z = tc.laneZ;
        tc.yaw = laneYaw;
        tc.x += tc.dir * tc.speed * clampedDt;
      }
      if (tc.dir === 1 && tc.x > maxLoopX) tc.x = -maxLoopX;
      if (tc.dir === -1 && tc.x < -maxLoopX) tc.x = maxLoopX;

      tc.visual.root.position.set(tc.x, 0.072, tc.z);
      tc.visual.root.rotation.set(0, tc.yaw, 0);
      rollWheels(tc.visual, tc.speed, clampedDt);
      tc.visual.headMats.forEach((m) => {
        m.emissiveIntensity = headIntensity;
      });
      const braking = wantSpeed < tc.speed - 0.5 || tc.speed < 0.5;
      setTail(tc.visual, braking ? 1 : nightLevel > 0.25 ? 0.4 : 0.05);
    }

    // Update headlights on Sardor if not actively driven
    if (drivenCarIndex !== -1 || activeVehicle !== 'car') {
      playerCar.headMats.forEach((m) => {
        m.emissiveIntensity = headIntensity;
      });
      setTail(playerCar, nightLevel > 0.25 ? 0.4 : 0.05);
    }

    // A car whose driver just got out rolls to a stop by itself.
    if (car && activeVehicle !== 'car') {
      stepCar(clampedDt, null);
      coasting -= clampedDt;
      if (coasting <= 0 || Math.abs(car.speed) < 0.05) parkCar();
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
        startCar(drivenCarIndex);
      }
      return { cameraPos: camPos, cameraLookAt: camLook, vehiclePos: vehiclePosOut, vehicleYaw: info.yaw, follow: 9, fov: 0 };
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

      const toX = bike.root.position.x + Math.sin(bikeYaw) * bikeSpeed * clampedDt;
      const toZ = bike.root.position.z + Math.cos(bikeYaw) * bikeSpeed * clampedDt;
      const [nx, nz] = town ? town.inside(toX, toZ) : [clamp(toX, -116, 116), clamp(toZ, 8.5, 108.5)];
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
      return { cameraPos: camPos, cameraLookAt: camLook, vehiclePos: vehiclePosOut, vehicleYaw: bikeYaw, follow: 9, fov: 0 };
    }

    // --- 4) Active Car Driving ---
    if (activeVehicle === 'car' && car) {
      const info = getCarTransform(drivenCarIndex);
      if (!input.paused) stepCar(clampedDt, input);
      info.visual.headMats.forEach((m) => {
        m.emissiveIntensity = Math.max(0.85, headIntensity);
      });
      setTail(info.visual, car.braking ? 1 : nightLevel > 0.25 ? 0.4 : 0.05);

      // Chase camera: swings round after the car, looks into slides, and backs off with speed.
      const spec = CAR_CATALOG[car.model];
      const v = Math.abs(car.speed);
      const goal = car.yaw + (car.speed > 3 ? clamp(car.drift, -0.9, 0.9) * 0.5 : 0);
      const turn = Math.atan2(Math.sin(goal - camYaw), Math.cos(goal - camYaw));
      camYaw += turn * (1 - Math.exp(-(3.4 + v * 0.09) * clampedDt));
      const dx = -Math.sin(camYaw);
      const dz = -Math.cos(camYaw);
      const { x: cx, y: cy, z: cz } = car.position;
      const free = clearBehind(cx, cz, dx, dz, 3.7 + spec.defaultLength * 0.5 + v * 0.045);
      camDist += (free - camDist) * (1 - Math.exp(-(free < camDist ? 14 : 2.6) * clampedDt));
      camTime += clampedDt;
      camShake *= Math.exp(-6 * clampedDt);
      camSettle = Math.min(1, camSettle + clampedDt);
      const height = spec.defaultHeight + 1.12;
      camPos.set(cx + dx * camDist + Math.sin(camTime * 61) * camShake, height + Math.sin(camTime * 47) * camShake, cz + dz * camDist);
      camLook.set(cx - dx * 3.2, 1.02 + (cy - 0.072) * 0.5, cz - dz * 3.2);
      vehiclePosOut.set(cx, 0.072, cz);
      return {
        cameraPos: camPos,
        cameraLookAt: camLook,
        vehiclePos: vehiclePosOut,
        vehicleYaw: car.yaw,
        follow: 9 + camSettle * 60,
        fov: Math.min(11, v * 0.3),
      };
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
    allCarVisuals.forEach((cv) => cv.lod?.dispose());
    skids.dispose();
    smoke.dispose();
    bits.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    getActiveVehicle,
    trafficPositions,
    getCarSound: () => {
      if (!car || activeVehicle !== 'car') return null;
      const t = CAR_TUNING[car.model];
      return {
        model: car.model,
        rpm: Math.max(car.rpm, t.idleRpm * 0.9),
        throttle: car.throttle,
        speed: Math.abs(car.speed),
        burn: car.burn,
        squeal: car.squeal,
      };
    },
    slowCar: (share) => car?.slow(share),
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
