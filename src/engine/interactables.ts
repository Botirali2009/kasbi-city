import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './constants';
import type {
  AssemblyHallZoneSpec,
  CollisionBox,
  GeometryBuilder,
  InteractiveDoorSpec,
  PcStationSpec,
  SmartBoardSpec,
  WaterCoolerSpec,
} from './geometryBuilder';
import type { AssemblyHallHandle } from '../world/assemblyHall';
import type { BasketballCourtHandle } from '../world/basketballPhysics';
import type { MonitorScreenRect, PlayerGender } from '../types/scene';
import {
  resolveArchitecturalZone,
  resolveSpatialBucketId,
  resolveWallMountBuckets,
  type ArchitecturalZone,
  type Interactable,
  type InteractionRegistry,
} from './interaction';

interface DynamicDoor {
  spec: InteractiveDoorSpec;
  pivot: THREE.Group;
  handlePivot: THREE.Group | null;
  handleTilt: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  worldBox: THREE.Box3;
  closedBox: CollisionBox;
  openSign: number;
  open: boolean;
  autoOpened: boolean;
  manualCooldown: number;
  progress: number;
  label: string;
  item: Interactable | null;
}

interface InteractiveSmartBoard {
  spec: SmartBoardSpec;
  screenMesh: THREE.Mesh;
  ledMesh: THREE.Mesh;
  ledMat: THREE.MeshBasicMaterial;
  onMat: THREE.MeshStandardMaterial;
  isOn: boolean;
}

interface PoweredMonitor {
  spec: PcStationSpec;
  mesh: THREE.Mesh;
  ledMesh: THREE.Mesh;
  ledMat: THREE.MeshBasicMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  mat: THREE.MeshBasicMaterial;
  state: 'off' | 'booting' | 'on';
  bootTime: number;
}

export interface InteractableCallbacks {
  onDoor: (opening: boolean, blockedToast?: string) => void;
  onCooler: (cooler: WaterCoolerSpec, mode: 'cold' | 'hot', spoutX: number, spoutZ: number) => void;
  onPc: (pc: PcStationSpec, alreadyOn: boolean) => void;
  onSmartBoard: (isOn: boolean) => void;
  onStageScreen: (isOn: boolean) => void;
  onStageLights: (isOn: boolean) => void;
  onBasketball: () => void;
}

const MAX_SWING_RAD = (96 * Math.PI) / 180;
export const DRINK_DURATION = 3.45;
export const PC_BOOT_DURATION = 0.85;

// Pre-allocated vectors for zero-GC animation ticks
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vCorner = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalizeGeoForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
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

function mergeNormalizedGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0];
  const norm = geos.map(normalizeGeoForMerge);
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

function makePositionedBox(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  return g;
}

/**
 * Manages:
 * 1. Interactive pivoted doors with live collision & smooth swing
 * 2. Real-time 3D water cooler drinking animation (cup, pouring stream, rising water, jug bubbles, lift-to-mouth sip)
 * 3. Physical 3D school PC monitor power-on / BIOS boot / live desktop screens & pixel projection
 */
export class InteractableManager {
  private doors: DynamicDoor[] = [];
  private coolers: WaterCoolerSpec[] = [];
  private pcs: PcStationSpec[] = [];
  private smartBoards: InteractiveSmartBoard[] = [];
  private smartBoardOffMat!: THREE.MeshStandardMaterial;
  private root = new THREE.Group();
  private coolersGroup = Object.assign(new THREE.Group(), { name: 'coolers' });
  private disposables: Array<{ dispose: () => void }> = [];

  // 3D Drinking Animation Rig (supports BOTH Cold blue tap & Hot red tap with rising 3D steam!)
  private cupGroup!: THREE.Group;
  private cupStripeMat!: THREE.MeshStandardMaterial;
  private cupWaterMat!: THREE.MeshPhysicalMaterial;
  private streamMat!: THREE.MeshPhysicalMaterial;
  private cupWaterMesh!: THREE.Mesh;
  private streamMesh!: THREE.Mesh;
  private jugBubbles: THREE.Mesh[] = [];
  private steamPuffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private activeDrink: {
    cooler: WaterCoolerSpec;
    mode: 'cold' | 'hot';
    spoutX: number;
    spoutZ: number;
    elapsed: number;
  } | null = null;

  // Physical 3D Powered PC Monitors
  private monitors = new Map<string, PoweredMonitor>();
  private pcItems = new Map<string, Interactable>();
  private pcLight!: THREE.PointLight;
  private screenPlaneGeo!: THREE.PlaneGeometry;
  private ledGeo!: THREE.BoxGeometry;

  private assemblyHall: AssemblyHallHandle | null = null;
  private assemblySpec: AssemblyHallZoneSpec | null = null;
  private getPlayerGender: () => PlayerGender = () => 'boy';

  constructor(scene: THREE.Scene, gb: GeometryBuilder, mats: Record<string, THREE.Material>) {
    this.coolers = gb.coolers.slice();
    this.pcs = gb.pcs.slice();
    this.assemblySpec = gb.assemblyHallZone;

    this.buildDoors(gb, mats);
    this.buildSmartBoards(gb);
    this.buildCoolers();
    this.buildDrinkRig();
    this.initMonitorSystem();

    scene.add(this.root);
  }

  /** Every material of the doors, coolers, boards and computers (the story dims them for the night). */
  public eachMaterial(fn: (m: THREE.Material) => void): void {
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach(fn);
    });
  }

  /** The door whose middle is nearest to a point (within a metre and a half), to be opened from a script. */
  public doorAt(x: number, y: number, z: number): { open: boolean; progress: number } | null {
    return this.doors.find((d) => Math.hypot(d.centerX - x, d.centerZ - z) < 1.5 && Math.abs(d.spec.y0 - y) < 1.5) ?? null;
  }

  /** All door leaves with their hinges (the story draws them in batches). */
  public get doorLeaves(): readonly { pivot: THREE.Group; progress: number; centerX: number; centerY: number }[] {
    return this.doors;
  }

  public attachAssemblyHall(hall: AssemblyHallHandle): void {
    this.assemblyHall = hall;
  }

  public setPlayerGenderGetter(getter: () => PlayerGender): void {
    this.getPlayerGender = getter;
  }

  private isDoorGenderLocked(d: DynamicDoor): boolean {
    return Boolean(d.spec.genderAccess && this.getPlayerGender() !== d.spec.genderAccess);
  }

  /**
   * Builds realistic modern 3D standing water coolers at every WaterCoolerSpec:
   * - Satin-white dispenser body with rubber feet, lower storage cabinet door seam & brushed steel side trim
   * - Glossy dark digital LED status panel (Power green, Hot red, Cold cyan)
   * - Recessed dispensing alcove with slotted stainless drip-tray grate
   * - Sculpted hot (red) & cold (blue) push-paddle faucets with downward nozzles aligned to spoutX/spoutY/spoutZ
   * - LatheGeometry 19L clear-blue polycarbonate jug with authentic indented horizontal ribs
   * - Separate translucent internal water column (~74% full) + bright top water-level meniscus inside the jug!
   */
  private buildCoolers(): void {
    if (this.coolers.length === 0) return;

    // Shared calibrated PBR materials (disposed cleanly on teardown)
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.28, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e0, roughness: 0.24, metalness: 0.78 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.22, metalness: 0.25 });
    const alcoveMat = new THREE.MeshStandardMaterial({ color: 0x252c36, roughness: 0.48, metalness: 0.15 });
    const grateMat = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.2, metalness: 0.88 });
    const hotTapMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.12 });
    const coldTapMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.28, metalness: 0.12 });
    const ledGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const ledRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const ledBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Crystal-clear blue-tinted 19L polycarbonate bottle shell (hollow transparent so water inside shines through!)
    const bottleShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x9bd8ff,
      roughness: 0.07,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Visible internal translucent aqua water volume filling ~74% of the 19L bottle
    const innerWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x2aa8ec,
      roughness: 0.06,
      metalness: 0.02,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    // Bright surface meniscus disc at the water line inside the jug so water level is immediately readable
    const meniscusMat = new THREE.MeshBasicMaterial({
      color: 0xdbf4ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Sculpted 19L ribbed polycarbonate bottle profile (LatheGeometry, local y = 0 at collar -> 0.48 top dome)
    const bottlePts: THREE.Vector2[] = [
      new THREE.Vector2(0.032, 0.0),
      new THREE.Vector2(0.033, 0.042),
      new THREE.Vector2(0.056, 0.062),
      new THREE.Vector2(0.112, 0.092),
      new THREE.Vector2(0.132, 0.12),
      // Rib 1 (indented structural groove)
      new THREE.Vector2(0.134, 0.152),
      new THREE.Vector2(0.121, 0.168),
      new THREE.Vector2(0.121, 0.184),
      new THREE.Vector2(0.134, 0.2),
      // Rib 2 (indented structural groove)
      new THREE.Vector2(0.134, 0.246),
      new THREE.Vector2(0.12, 0.262),
      new THREE.Vector2(0.12, 0.278),
      new THREE.Vector2(0.134, 0.294),
      // Rib 3 (upper structural groove)
      new THREE.Vector2(0.134, 0.342),
      new THREE.Vector2(0.121, 0.358),
      new THREE.Vector2(0.121, 0.372),
      new THREE.Vector2(0.133, 0.388),
      // Upper body & rounded bottle base dome
      new THREE.Vector2(0.132, 0.435),
      new THREE.Vector2(0.118, 0.464),
      new THREE.Vector2(0.088, 0.478),
      new THREE.Vector2(0.0, 0.482),
    ];
    const bottleGeo = new THREE.LatheGeometry(bottlePts, 28);

    // 2. Internal water volume LatheGeometry matching the lower 73% of the ribbed bottle interior
    const waterPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.01),
      new THREE.Vector2(0.026, 0.012),
      new THREE.Vector2(0.028, 0.045),
      new THREE.Vector2(0.052, 0.066),
      new THREE.Vector2(0.104, 0.096),
      new THREE.Vector2(0.117, 0.124),
      new THREE.Vector2(0.117, 0.152),
      new THREE.Vector2(0.112, 0.176),
      new THREE.Vector2(0.117, 0.2),
      new THREE.Vector2(0.117, 0.246),
      new THREE.Vector2(0.111, 0.27),
      new THREE.Vector2(0.117, 0.294),
      new THREE.Vector2(0.117, 0.344),
      new THREE.Vector2(0.0, 0.344),
    ];
    const innerWaterGeo = new THREE.LatheGeometry(waterPts, 24);
    const meniscusGeo = new THREE.CircleGeometry(0.116, 24);

    // 3. Shared cabinet & faucet geometries
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const collarGeo = new THREE.CylinderGeometry(0.095, 0.112, 0.036, 24);
    const neckSealGeo = new THREE.CylinderGeometry(0.052, 0.056, 0.026, 18);
    const nozzleGeo = new THREE.CylinderGeometry(0.0085, 0.007, 0.034, 12);
    const valveBodyGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.044, 14);
    const footGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.024, 12);
    const ledGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 10);

    this.disposables.push(
      bodyMat,
      trimMat,
      darkMat,
      alcoveMat,
      grateMat,
      hotTapMat,
      coldTapMat,
      ledGreenMat,
      ledRedMat,
      ledBlueMat,
      bottleShellMat,
      innerWaterMat,
      meniscusMat,
      bottleGeo,
      innerWaterGeo,
      meniscusGeo,
      unitBox,
      collarGeo,
      neckSealGeo,
      nozzleGeo,
      valveBodyGeo,
      footGeo,
      ledGeo,
    );

    // Merge all static parts per material once, then draw every cooler with 1 InstancedMesh per material!
    // Cuts ~315 draw calls down to 13 total (and 0 when outdoors).
    const buckets: Record<string, THREE.BufferGeometry[]> = {
      body: [],
      trim: [],
      dark: [],
      alcove: [],
      grate: [],
      hotTap: [],
      coldTap: [],
      ledRed: [],
      ledGreen: [],
      ledBlue: [],
    };
    const pushBox = (key: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      buckets[key].push(g);
    };
    const pushClone = (key: string, base: THREE.BufferGeometry, x: number, y: number, z: number, rotX = 0) => {
      const g = base.clone();
      if (rotX !== 0) g.rotateX(rotX);
      g.translate(x, y, z);
      buckets[key].push(g);
    };

    // 4 dark leveling feet grounded at y = 0
    [
      [-0.13, -0.13],
      [0.13, -0.13],
      [-0.13, 0.13],
      [0.13, 0.13],
    ].forEach(([fx, fz]) => pushClone('dark', footGeo, fx, 0.012, fz));

    // Lower storage cabinet base + recessed door panel + handle
    pushBox('body', 0, 0.312, 0, 0.34, 0.576, 0.34);
    pushBox('body', 0, 0.3, 0.172, 0.305, 0.51, 0.008);
    pushBox('dark', 0, 0.558, 0.171, 0.31, 0.006, 0.008);
    pushBox('trim', 0.125, 0.45, 0.18, 0.014, 0.095, 0.012);

    // Side brushed-aluminum architectural accent strips
    pushBox('trim', -0.171, 0.49, 0.02, 0.006, 0.91, 0.3);
    pushBox('trim', 0.171, 0.49, 0.02, 0.006, 0.91, 0.3);

    // Upper cabinet surrounding the recessed dispensing alcove
    pushBox('body', 0, 0.778, -0.055, 0.34, 0.355, 0.23);
    pushBox('body', -0.138, 0.725, 0.115, 0.064, 0.25, 0.11);
    pushBox('body', 0.138, 0.725, 0.115, 0.064, 0.25, 0.11);
    pushBox('body', 0, 0.902, 0.115, 0.34, 0.106, 0.11);
    pushBox('trim', 0, 0.958, 0, 0.346, 0.012, 0.346);

    // Recessed dark dispensing alcove + drip tray & grate
    pushBox('alcove', 0, 0.735, 0.065, 0.215, 0.23, 0.014);
    pushBox('dark', 0, 0.605, 0.12, 0.22, 0.028, 0.125);
    pushBox('grate', 0, 0.621, 0.125, 0.205, 0.006, 0.105);
    for (let s = -3; s <= 3; s++) {
      pushBox('dark', s * 0.025, 0.6245, 0.125, 0.007, 0.002, 0.075);
    }

    // Glossy dark digital LED panel + 3 status LEDs + brand bar
    pushBox('dark', 0, 0.902, 0.172, 0.24, 0.072, 0.008);
    pushClone('ledRed', ledGeo, -0.065, 0.905, 0.176, Math.PI * 0.5);
    pushClone('ledGreen', ledGeo, 0, 0.905, 0.176, Math.PI * 0.5);
    pushClone('ledBlue', ledGeo, 0.065, 0.905, 0.176, Math.PI * 0.5);
    pushBox('trim', 0, 0.88, 0.177, 0.085, 0.006, 0.003);

    // Two sculpted push-paddle faucets (Hot red left, Cold blue right)
    (
      [
        { lx: -0.055, key: 'hotTap' },
        { lx: 0.055, key: 'coldTap' },
      ] as const
    ).forEach(({ lx, key }) => {
      pushBox('trim', lx, 0.818, 0.1, 0.044, 0.044, 0.07);
      pushClone(key, valveBodyGeo, lx, 0.818, 0.15, Math.PI * 0.5);
      pushClone(key, nozzleGeo, lx, 0.8, 0.168);
      pushBox(key, lx, 0.745, 0.138, 0.038, 0.082, 0.009);
      pushBox('trim', lx, 0.708, 0.144, 0.042, 0.016, 0.014);
    });

    // Top collar & seal
    pushClone('body', collarGeo, 0, 0.978, 0);
    pushClone('trim', neckSealGeo, 0, 0.992, 0);

    // Pre-translated bottle, water & meniscus geometries
    const placedWaterGeo = innerWaterGeo.clone();
    placedWaterGeo.translate(0, 0.985, 0);
    const placedMeniscusGeo = meniscusGeo.clone();
    placedMeniscusGeo.rotateX(-Math.PI * 0.5);
    placedMeniscusGeo.translate(0, 0.985 + 0.344, 0);
    const placedBottleGeo = bottleGeo.clone();
    placedBottleGeo.translate(0, 0.985, 0);
    this.disposables.push(placedWaterGeo, placedMeniscusGeo, placedBottleGeo);

    const matLookup: Array<{ key: string; mat: THREE.Material; cast: boolean; order?: number }> = [
      { key: 'body', mat: bodyMat, cast: true },
      { key: 'trim', mat: trimMat, cast: false },
      { key: 'dark', mat: darkMat, cast: true },
      { key: 'alcove', mat: alcoveMat, cast: false },
      { key: 'grate', mat: grateMat, cast: false },
      { key: 'hotTap', mat: hotTapMat, cast: false },
      { key: 'coldTap', mat: coldTapMat, cast: false },
      { key: 'ledRed', mat: ledRedMat, cast: false },
      { key: 'ledGreen', mat: ledGreenMat, cast: false },
      { key: 'ledBlue', mat: ledBlueMat, cast: false },
    ];

    const count = this.coolers.length;
    const dummy = new THREE.Object3D();
    const matrices: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const c = this.coolers[i];
      dummy.position.set(c.jugX, c.y, c.jugZ);
      dummy.rotation.set(0, c.faceDirZ < 0 ? Math.PI : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }

    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean, order = 0) => {
      const inst = new THREE.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) inst.setMatrixAt(i, matrices[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = cast;
      inst.receiveShadow = true;
      if (order > 0) inst.renderOrder = order;
      inst.computeBoundingBox();
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      this.coolersGroup.add(inst);
    };

    for (let i = 0; i < matLookup.length; i++) {
      const { key, mat, cast } = matLookup[i];
      if (buckets[key].length === 0) continue;
      const merged = mergeNormalizedGeos(buckets[key]);
      this.disposables.push(merged);
      addInst(merged, mat, cast);
    }
    addInst(placedWaterGeo, innerWaterMat, false, 5);
    addInst(placedMeniscusGeo, meniscusMat, false, 5);
    addInst(placedBottleGeo, bottleShellMat, false, 6);

    this.root.add(this.coolersGroup);
  }

  private buildDoors(gb: GeometryBuilder, mats: Record<string, THREE.Material>): void {
    const closerMat = new THREE.MeshStandardMaterial({ color: 0xb9c2cd, roughness: 0.28, metalness: 0.76 });
    const frostedMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f0fa,
      roughness: 0.42,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    // Sculpted shared curved stainless lever handle for wood classroom/office doors
    const halfWoodD = 0.024;
    const leverSpindle = new THREE.CylinderGeometry(0.0085, 0.0085, halfWoodD * 2 + 0.096, 10);
    leverSpindle.rotateX(Math.PI * 0.5);
    const frontCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, halfWoodD + 0.036),
      new THREE.Vector3(-0.012, 0, halfWoodD + 0.048),
      new THREE.Vector3(-0.115, 0, halfWoodD + 0.046),
    ]);
    const backCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -halfWoodD - 0.036),
      new THREE.Vector3(-0.012, 0, -halfWoodD - 0.048),
      new THREE.Vector3(-0.115, 0, -halfWoodD - 0.046),
    ]);
    const woodLeverGeo = mergeNormalizedGeos([
      leverSpindle,
      new THREE.TubeGeometry(frontCurve, 8, 0.0095, 8, false),
      new THREE.TubeGeometry(backCurve, 8, 0.0095, 8, false),
    ]);
    this.disposables.push(closerMat, frostedMat, woodLeverGeo);

    const doorMatMap: Record<string, { mat: THREE.Material; cast: boolean }> = {
      doorWood: { mat: mats.doorWood, cast: true },
      rail: { mat: mats.rail, cast: true },
      closer: { mat: closerMat, cast: false },
      glass: { mat: mats.glass, cast: false },
      frosted: { mat: frostedMat, cast: false },
      metal: { mat: mats.metal, cast: false },
    };

    // Share merged BufferGeometries across doors with identical style, width, height & swing direction
    const templateCache = new Map<string, Array<{ matKey: string; geo: THREE.BufferGeometry }>>();

    const getDoorTemplate = (
      style: 'wood' | 'glass' | 'entranceGlass',
      w: number,
      H: number,
      s: number,
    ): Array<{ matKey: string; geo: THREE.BufferGeometry }> => {
      const cSide = s >= 0 ? 1 : -1;
      const key = `${style}|${Math.round(w * 100)}|${Math.round(H * 100)}|${cSide}`;
      const cached = templateCache.get(key);
      if (cached) return cached;

      const D = style === 'glass' ? 0.028 : style === 'entranceGlass' ? 0.056 : 0.048;
      const halfD = D * 0.5;
      const buckets: Record<string, THREE.BufferGeometry[]> = {};
      const push = (matKey: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
        if (!buckets[matKey]) buckets[matKey] = [];
        buckets[matKey].push(makePositionedBox(x0, y0, z0, x1, y1, z1));
      };

      if (style === 'entranceGlass') {
        const frameT = 0.068;
        const botH = 0.16;
        push('rail', 0.004, 0.01, -halfD, frameT, H - 0.006, halfD);
        push('rail', w - frameT, 0.01, -halfD, w - 0.004, H - 0.006, halfD);
        push('rail', frameT, 0.01, -halfD, w - frameT, botH, halfD);
        push('rail', frameT, H - 0.078, -halfD, w - frameT, H - 0.006, halfD);
        push('rail', frameT, 0.96, -halfD + 0.004, w - frameT, 1.03, halfD - 0.004);
        push('glass', frameT, botH, -0.009, w - frameT, 0.96, 0.009);
        push('glass', frameT, 1.03, -0.009, w - frameT, H - 0.078, 0.009);
        const hx = w - 0.115;
        push('closer', hx - 0.014, 0.84, -halfD - 0.056, hx + 0.014, 1.44, -halfD - 0.028);
        push('closer', hx - 0.014, 0.84, halfD + 0.028, hx + 0.014, 1.44, halfD + 0.056);
        push('closer', hx - 0.012, 0.91, -halfD - 0.032, hx + 0.012, 0.94, halfD + 0.032);
        push('closer', hx - 0.012, 1.35, -halfD - 0.032, hx + 0.012, 1.38, halfD + 0.032);
        push('closer', 0.1, H - 0.11, halfD, 0.34, H - 0.045, halfD + 0.042);
      } else if (style === 'glass') {
        push('glass', 0.008, 0.015, -halfD, w - 0.008, H - 0.01, halfD);
        push('rail', 0.005, 0.01, -halfD - 0.008, 0.16, 0.08, halfD + 0.008);
        push('rail', 0.005, H - 0.08, -halfD - 0.008, 0.16, H - 0.01, halfD + 0.008);
        push('rail', w - 0.13, 0.84, -halfD - 0.055, w - 0.1, 1.38, -halfD - 0.025);
        push('rail', w - 0.13, 0.84, halfD + 0.025, w - 0.1, 1.38, halfD + 0.055);
        push('rail', w - 0.125, 0.9, -halfD - 0.03, w - 0.105, 0.93, halfD + 0.03);
        push('rail', w - 0.125, 1.29, -halfD - 0.03, w - 0.105, 1.32, halfD + 0.03);
      } else {
        const gLo = w * 0.62;
        const gHi = w * 0.81;
        const gy0 = 1.08;
        const gy1 = H - 0.18;

        // Laminated wooden door leaf sections around narrow upper frosted vision slot
        push('doorWood', 0.016, 0.008, -halfD, gLo, H - 0.014, halfD);
        push('doorWood', gHi, 0.008, -halfD, w - 0.016, H - 0.014, halfD);
        push('doorWood', gLo, 0.008, -halfD, gHi, gy0, halfD);
        push('doorWood', gLo, gy1, -halfD, gHi, H - 0.014, halfD);

        // Anodized aluminum perimeter trim & glazing beads (offset cleanly off wood leaf to prevent z-fighting)
        push('rail', 0.002, 0.006, -halfD - 0.006, 0.018, H - 0.004, halfD + 0.006);
        push('rail', w - 0.018, 0.006, -halfD - 0.006, w - 0.002, H - 0.004, halfD + 0.006);
        push('rail', 0.002, H - 0.018, -halfD - 0.006, w - 0.002, H - 0.004, halfD + 0.006);
        push('rail', gLo - 0.008, gy0 - 0.014, -halfD - 0.006, gHi + 0.008, gy0 + 0.012, halfD + 0.006);
        push('rail', gLo - 0.008, gy1 - 0.012, -halfD - 0.006, gHi + 0.008, gy1 + 0.014, halfD + 0.006);
        push('rail', gLo - 0.01, gy0, -halfD - 0.006, gLo + 0.006, gy1, halfD + 0.006);
        push('rail', gHi - 0.006, gy0, -halfD - 0.006, gHi + 0.01, gy1, halfD + 0.006);

        // Narrow frosted vision glass
        push('frosted', gLo, gy0, -0.007, gHi, gy1, 0.007);

        // Brushed stainless kickplate, backplate & overhead closer (lever animated separately!)
        push('closer', 0.02, 0.012, -halfD - 0.008, w - 0.02, 0.21, halfD + 0.008);
        const hx = w - 0.095;
        push('closer', hx - 0.022, 0.92, -halfD - 0.011, hx + 0.022, 1.06, halfD + 0.011);
        push('closer', hx - 0.014, 0.992, -halfD - 0.024, hx + 0.014, 1.022, halfD + 0.024);

        const cz0 = cSide > 0 ? halfD : -halfD - 0.044;
        const cz1 = cSide > 0 ? halfD + 0.044 : -halfD;
        push('closer', 0.08, H - 0.115, cz0, 0.3, H - 0.06, cz1);
        push(
          'closer',
          0.18,
          H - 0.062,
          cSide > 0 ? halfD + 0.015 : -halfD - 0.032,
          0.38,
          H - 0.046,
          cSide > 0 ? halfD + 0.032 : -halfD - 0.015,
        );
      }

      const parts: Array<{ matKey: string; geo: THREE.BufferGeometry }> = [];
      for (const matKey of Object.keys(buckets)) {
        const merged = mergeNormalizedGeos(buckets[matKey]);
        merged.computeBoundingBox();
        merged.computeBoundingSphere();
        this.disposables.push(merged);
        parts.push({ matKey, geo: merged });
      }
      templateCache.set(key, parts);
      return parts;
    };

    gb.doors.forEach((spec) => {
      const w = Math.max(0.65, spec.b - spec.a);
      const H = Math.max(1.9, spec.y1 - spec.y0);
      const pivot = new THREE.Group();

      const s = spec.leaf >= 0 ? 1 : -1;
      const hingeAtA = spec.hinge === 'a';

      let baseRotY = 0;
      let openSign = 1;
      let closedBox: CollisionBox;
      let centerX: number;
      let centerZ: number;

      if (spec.ax === 'x') {
        const hx = hingeAtA ? spec.a : spec.b;
        pivot.position.set(hx, spec.y0, spec.c);
        baseRotY = hingeAtA ? 0 : Math.PI;
        openSign = hingeAtA ? -s : s;
        closedBox = [spec.a, spec.c - Math.max(0.08, spec.h), spec.b, spec.c + Math.max(0.08, spec.h), spec.y0, spec.y1];
        centerX = (spec.a + spec.b) * 0.5;
        centerZ = spec.c;
      } else {
        const hz = hingeAtA ? spec.a : spec.b;
        pivot.position.set(spec.c, spec.y0, hz);
        baseRotY = hingeAtA ? -Math.PI * 0.5 : Math.PI * 0.5;
        openSign = hingeAtA ? s : -s;
        closedBox = [spec.c - Math.max(0.08, spec.h), spec.a, spec.c + Math.max(0.08, spec.h), spec.b, spec.y0, spec.y1];
        centerX = spec.c;
        centerZ = (spec.a + spec.b) * 0.5;
      }

      const leafGrp = new THREE.Group();
      leafGrp.rotation.y = baseRotY;

      const style = spec.style ?? 'wood';
      const templateParts = getDoorTemplate(style, w, H, s);
      for (let p = 0; p < templateParts.length; p++) {
        const { matKey, geo } = templateParts[p];
        const cfg = doorMatMap[matKey];
        if (!cfg) continue;
        const m = new THREE.Mesh(geo, cfg.mat);
        m.castShadow = cfg.cast;
        m.receiveShadow = true;
        m.frustumCulled = true;
        leafGrp.add(m);
      }

      let handlePivot: THREE.Group | null = null;
      if (style === 'wood') {
        handlePivot = new THREE.Group();
        handlePivot.position.set(w - 0.095, 1.007, 0);
        const leverMesh = new THREE.Mesh(woodLeverGeo, closerMat);
        leverMesh.receiveShadow = true;
        handlePivot.add(leverMesh);
        leafGrp.add(handlePivot);
      }

      pivot.add(leafGrp);
      this.root.add(pivot);

      const span = w + 0.3;
      const worldBox = new THREE.Box3(
        new THREE.Vector3(centerX - span, spec.y0, centerZ - span),
        new THREE.Vector3(centerX + span, spec.y1, centerZ + span),
      );

      this.doors.push({
        spec,
        pivot,
        handlePivot,
        handleTilt: 0,
        centerX,
        centerY: spec.y0 + H * 0.5,
        centerZ,
        worldBox,
        closedBox,
        openSign,
        open: false,
        autoOpened: false,
        manualCooldown: 0,
        progress: 0,
        label: spec.label ?? 'Eshik',
        item: null,
      });
    });
  }

  /**
   * Generates crisp, commercial-logo-free subject lesson slides for interactive smartboards.
   */
  private createSmartBoardSlideMaterial(subject: SmartBoardSpec['subject']): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    const g = c.getContext('2d')!;

    // Clean modern dark-slate or crisp classroom slide theme
    const themes: Record<SmartBoardSpec['subject'], { bg0: string; bg1: string; accent: string; title: string; sub: string }> = {
      math: { bg0: '#0f1f3a', bg1: '#173056', accent: '#38bdf8', title: 'MATEMATIKA · FUNKSIYALAR', sub: 'y = sin(x) · f\'(x) = cos(x) · ∫₀^π sin(x)dx = 2' },
      physics: { bg0: '#101d35', bg1: '#1a2f52', accent: '#f59e0b', title: 'FIZIKA · ELEKTROMAGNITIZM', sub: 'F = m·a · U = I·R · E = h·ν · λ = v / f' },
      chemistry: { bg0: '#0d2629', bg1: '#143c40', accent: '#2dd4bf', title: 'KIMYO · ELEMENTLAR DAVRIY JADVALI', sub: '2H₂ + O₂ → 2H₂O · NaCl · CH₄ · pH = 7.0' },
      biology: { bg0: '#10291e', bg1: '#19402e', accent: '#4ade80', title: 'BIOLOGIYA · HUJAYRA VA DNK', sub: 'Adenin–Timin · Guanin–Sitozin · Fotosintez' },
      informatics: { bg0: '#0d1526', bg1: '#152238', accent: '#60a5fa', title: 'INFORMATIKA · ALGORITMLAR', sub: 'for i in range(n): dp[i] = dp[i-1] + dp[i-2]' },
      robotics: { bg0: '#1a1b2e', bg1: '#262945', accent: '#a78bfa', title: 'ROBOTOTEXNIKA · SENSOR TIZIMI', sub: 'PID Control · PWM 50Hz · Servo 0°–180°' },
      ielts: { bg0: '#1f1933', bg1: '#2f254d', accent: '#f472b6', title: 'INGLIZ TILI · ACADEMIC MODULE', sub: 'Reading · Listening · Writing · Speaking Band 8.0' },
      general: { bg0: '#11223a', bg1: '#1a3456', accent: '#38bdf8', title: 'INTERAKTIV DARS DOSKASI', sub: 'Kasbi Ixtisoslashtirilgan Maktabi · Dars materiallari' },
    };
    const th = themes[subject] ?? themes.general;

    const grad = g.createLinearGradient(0, 0, 512, 288);
    grad.addColorStop(0, th.bg0);
    grad.addColorStop(1, th.bg1);
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 288);

    // Subtle presentation grid
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 1;
    for (let x = 24; x < 512; x += 28) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 288);
      g.stroke();
    }
    for (let y = 24; y < 288; y += 28) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(512, y);
      g.stroke();
    }

    // Header bar
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 0, 512, 46);
    g.fillStyle = th.accent;
    g.fillRect(0, 44, 512, 3);
    g.fillStyle = '#f8fafc';
    g.font = 'bold 17px sans-serif';
    g.fillText(th.title, 20, 29);

    // Subject-specific vector diagram
    g.save();
    if (subject === 'math' || subject === 'physics') {
      // Coordinate axes + clean sine/parabola plot
      g.strokeStyle = 'rgba(226,232,240,0.45)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(46, 215);
      g.lineTo(310, 215);
      g.moveTo(64, 72);
      g.lineTo(64, 230);
      g.stroke();

      g.strokeStyle = th.accent;
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i <= 90; i++) {
        const px = 64 + i * 2.6;
        const py = 148 - Math.sin(i * 0.14) * 52;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();

      // Right-hand formula card
      g.fillStyle = 'rgba(15,23,42,0.55)';
      g.fillRect(334, 78, 152, 134);
      g.strokeStyle = th.accent;
      g.lineWidth = 1.5;
      g.strokeRect(334, 78, 152, 134);
      g.fillStyle = '#e2e8f0';
      g.font = 'bold 15px monospace';
      g.fillText(subject === 'math' ? 'a² + b² = c²' : 'E = mc²', 350, 114);
      g.fillText(subject === 'math' ? 'Δ = b² - 4ac' : 'F = q(E + v×B)', 350, 148);
      g.fillText(subject === 'math' ? 'lim (1+1/n)ⁿ' : 'PV = nRT', 350, 182);
    } else if (subject === 'chemistry') {
      // Clean miniature periodic tiles + molecule hexagons
      const cellCols = ['#ef4444', '#f59e0b', '#38bdf8', '#2dd4bf', '#a78bfa'];
      for (let r = 0; r < 4; r++) {
        for (let k = 0; k < 8; k++) {
          if (r === 0 && k > 0 && k < 7) continue;
          g.fillStyle = cellCols[(k + r) % cellCols.length];
          g.globalAlpha = 0.78;
          g.fillRect(32 + k * 34, 82 + r * 32, 28, 26);
        }
      }
      g.globalAlpha = 1;
      // Benzene ring diagram on right
      g.strokeStyle = '#2dd4bf';
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const hx = 408 + Math.cos(a) * 44;
        const hy = 148 + Math.sin(a) * 44;
        if (i === 0) g.moveTo(hx, hy);
        else g.lineTo(hx, hy);
      }
      g.closePath();
      g.stroke();
      g.beginPath();
      g.arc(408, 148, 22, 0, Math.PI * 2);
      g.stroke();
    } else if (subject === 'biology') {
      // Double helix DNA diagram
      for (let i = 0; i < 18; i++) {
        const px = 44 + i * 24;
        const y1 = 148 + Math.sin(i * 0.55) * 46;
        const y2 = 148 - Math.sin(i * 0.55) * 46;
        g.strokeStyle = 'rgba(255,255,255,0.45)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(px, y1);
        g.lineTo(px, y2);
        g.stroke();
        g.fillStyle = '#4ade80';
        g.beginPath();
        g.arc(px, y1, 5.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#38bdf8';
        g.beginPath();
        g.arc(px, y2, 5.5, 0, Math.PI * 2);
        g.fill();
      }
    } else if (subject === 'informatics' || subject === 'robotics') {
      // Clean code editor + flowchart blocks
      g.fillStyle = 'rgba(8,13,24,0.72)';
      g.fillRect(28, 72, 250, 152);
      g.font = '13px monospace';
      g.fillStyle = '#60a5fa';
      g.fillText('function solve(arr) {', 42, 100);
      g.fillStyle = '#e2e8f0';
      g.fillText('  let sum = 0;', 42, 124);
      g.fillText('  for (const x of arr)', 42, 148);
      g.fillStyle = '#4ade80';
      g.fillText('    sum += x * 2;', 42, 172);
      g.fillStyle = '#f59e0b';
      g.fillText('  return sum;', 42, 196);
      g.fillStyle = '#60a5fa';
      g.fillText('}', 42, 214);

      // Node flowchart on right
      const nodes: Array<[number, number, string]> = [
        [330, 82, 'INPUT'],
        [330, 134, 'PROCESS'],
        [330, 186, 'OUTPUT'],
      ];
      nodes.forEach(([nx, ny, lbl], idx) => {
        g.fillStyle = 'rgba(56,189,248,0.18)';
        g.fillRect(nx, ny, 140, 32);
        g.strokeStyle = th.accent;
        g.lineWidth = 1.6;
        g.strokeRect(nx, ny, 140, 32);
        g.fillStyle = '#f8fafc';
        g.font = 'bold 13px sans-serif';
        g.fillText(lbl, nx + 38, ny + 21);
        if (idx < 2) {
          g.beginPath();
          g.moveTo(nx + 70, ny + 32);
          g.lineTo(nx + 70, ny + 52);
          g.stroke();
        }
      });
    } else {
      // Structured lesson columns
      for (let col = 0; col < 3; col++) {
        const bx = 28 + col * 158;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(bx, 78, 142, 140);
        g.fillStyle = th.accent;
        g.fillRect(bx, 78, 142, 8);
        g.fillStyle = 'rgba(248,250,252,0.82)';
        g.fillRect(bx + 14, 106, 98, 9);
        g.fillStyle = 'rgba(203,213,225,0.52)';
        g.fillRect(bx + 14, 128, 112, 7);
        g.fillRect(bx + 14, 146, 94, 7);
        g.fillRect(bx + 14, 164, 108, 7);
        g.fillRect(bx + 14, 182, 78, 7);
      }
    }
    g.restore();

    // Footer status strip
    g.fillStyle = 'rgba(8,13,24,0.72)';
    g.fillRect(0, 248, 512, 40);
    g.fillStyle = '#cbd5e1';
    g.font = '13px monospace';
    g.fillText(th.sub, 20, 273);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.05,
    });
    this.disposables.push(tex, mat);
    return mat;
  }

  private buildSmartBoards(gb: GeometryBuilder): void {
    if (gb.smartBoards.length === 0) return;

    this.smartBoardOffMat = new THREE.MeshStandardMaterial({
      color: 0x0b1018,
      roughness: 0.14,
      metalness: 0.12,
    });
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const ledGeo = new THREE.BoxGeometry(0.028, 0.012, 0.012);
    this.disposables.push(this.smartBoardOffMat, planeGeo, ledGeo);

    const slideMats = new Map<SmartBoardSpec['subject'], THREE.MeshStandardMaterial>();
    const getSlideMat = (subj: SmartBoardSpec['subject']) => {
      let m = slideMats.get(subj);
      if (!m) {
        m = this.createSmartBoardSlideMaterial(subj);
        slideMats.set(subj, m);
      }
      return m;
    };

    gb.smartBoards.forEach((spec) => {
      const onMat = getSlideMat(spec.subject);
      const yaw = Math.atan2(spec.nx, spec.nz);
      const rx = spec.nz;
      const rz = -spec.nx;

      const screenMesh = new THREE.Mesh(planeGeo, this.smartBoardOffMat);
      screenMesh.scale.set(spec.w, spec.h, 1);
      // Positioned cleanly 2.5mm in front of smartboard bezel housing (front at 0.0555)
      screenMesh.position.set(
        spec.x + spec.nx * 0.058,
        spec.y,
        spec.z + spec.nz * 0.058,
      );
      screenMesh.rotation.y = yaw;
      this.root.add(screenMesh);

      const ledMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const ledMesh = new THREE.Mesh(ledGeo, ledMat);
      ledMesh.position.set(
        spec.x + spec.nx * 0.06 + rx * (spec.w * 0.45),
        spec.y - spec.h * 0.5 - 0.022,
        spec.z + spec.nz * 0.06 + rz * (spec.w * 0.45),
      );
      ledMesh.rotation.y = yaw;
      this.root.add(ledMesh);
      this.disposables.push(ledMat);

      this.smartBoards.push({
        spec,
        screenMesh,
        ledMesh,
        ledMat,
        onMat,
        isOn: false,
      });
    });
  }

  private buildDrinkRig(): void {
    // Composite 5-part 3D disposable drinking cup (pivot at bottom-center)
    this.cupGroup = new THREE.Group();
    this.cupGroup.visible = false;

    const cupPaperMat = new THREE.MeshStandardMaterial({
      color: 0xf7f9fc,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.cupStripeMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.55,
      metalness: 0.05,
    });
    this.cupWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
    });
    this.streamMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      roughness: 0.05,
      transparent: true,
      opacity: 0.78,
    });
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.85,
    });

    const wallGeo = new THREE.CylinderGeometry(0.041, 0.029, 0.098, 22, 1, true);
    const wallMesh = new THREE.Mesh(wallGeo, cupPaperMat);
    wallMesh.position.y = 0.049;
    this.cupGroup.add(wallMesh);

    const bandGeo = new THREE.CylinderGeometry(0.0365, 0.0335, 0.018, 22, 1, true);
    const bandMesh = new THREE.Mesh(bandGeo, this.cupStripeMat);
    bandMesh.position.y = 0.054;
    this.cupGroup.add(bandMesh);

    const rimGeo = new THREE.TorusGeometry(0.041, 0.0032, 8, 22);
    const rimMesh = new THREE.Mesh(rimGeo, cupPaperMat);
    rimMesh.rotation.x = Math.PI * 0.5;
    rimMesh.position.y = 0.098;
    this.cupGroup.add(rimMesh);

    const bottomGeo = new THREE.CircleGeometry(0.029, 18);
    const bottomMesh = new THREE.Mesh(bottomGeo, cupPaperMat);
    bottomMesh.rotation.x = -Math.PI * 0.5;
    bottomMesh.position.y = 0.002;
    this.cupGroup.add(bottomMesh);

    // Rising/draining internal water volume (unit height 0.085, scaled on Y from bottom)
    const waterGeo = new THREE.CylinderGeometry(0.037, 0.027, 0.084, 20);
    waterGeo.translate(0, 0.042, 0); // pivot at cup floor
    this.cupWaterMesh = new THREE.Mesh(waterGeo, this.cupWaterMat);
    this.cupWaterMesh.position.y = 0.004;
    this.cupWaterMesh.scale.set(1, 0.01, 1);
    this.cupWaterMesh.visible = false;
    this.cupGroup.add(this.cupWaterMesh);

    // Pouring water stream cylinder (unit height 1, scaled between spout and water surface)
    const streamGeo = new THREE.CylinderGeometry(0.0042, 0.0058, 1, 10);
    this.streamMesh = new THREE.Mesh(streamGeo, this.streamMat);
    this.streamMesh.visible = false;
    this.streamMesh.renderOrder = 6;

    // 3 rising air bubbles inside the 19L blue cooler jug
    const bubbleGeo = new THREE.SphereGeometry(0.016, 10, 10);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(bubbleGeo, bubbleMat);
      b.visible = false;
      b.renderOrder = 7;
      this.jugBubbles.push(b);
      this.root.add(b);
    }

    // 5 soft translucent rising steam wisps for HOT water mode
    const steamGeo = new THREE.SphereGeometry(0.014, 8, 8);
    for (let i = 0; i < 5; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const sm = new THREE.Mesh(steamGeo, sMat);
      sm.visible = false;
      sm.renderOrder = 8;
      this.steamPuffs.push({ mesh: sm, mat: sMat });
      this.root.add(sm);
      this.disposables.push(sMat);
    }

    this.root.add(this.cupGroup);
    this.root.add(this.streamMesh);

    this.disposables.push(
      cupPaperMat,
      this.cupStripeMat,
      this.cupWaterMat,
      this.streamMat,
      bubbleMat,
      wallGeo,
      bandGeo,
      rimGeo,
      bottomGeo,
      waterGeo,
      streamGeo,
      bubbleGeo,
      steamGeo,
    );
  }

  private initMonitorSystem(): void {
    this.screenPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.ledGeo = new THREE.BoxGeometry(0.012, 0.008, 0.008);
    this.pcLight = new THREE.PointLight(0x7cc4fa, 0, 2.2, 1.8);
    this.pcLight.visible = false;
    this.root.add(this.pcLight);
    this.disposables.push(this.screenPlaneGeo, this.ledGeo);
  }

  private getOrCreateMonitor(spec: PcStationSpec): PoweredMonitor {
    const existing = this.monitors.get(spec.id);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const mat = new THREE.MeshBasicMaterial({ map: texture });
    const mesh = new THREE.Mesh(this.screenPlaneGeo, mat);
    mesh.scale.set(spec.screenW, spec.screenH, 1);
    // Offset 4mm cleanly in front of baked screen quad so zero Z-fighting ever happens
    mesh.position.set(
      spec.screenX + spec.nx * 0.0045,
      spec.screenY,
      spec.screenZ + spec.nz * 0.0045,
    );
    mesh.rotation.y = Math.atan2(spec.nx, spec.nz);

    // Subtle physical power status LED on bottom-right monitor bezel
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const ledMesh = new THREE.Mesh(this.ledGeo, ledMat);
    const rx = spec.nz;
    const rz = -spec.nx;
    ledMesh.position.set(
      spec.screenX + spec.nx * 0.007 + rx * (spec.screenW * 0.44),
      spec.screenY - spec.screenH * 0.5 - 0.011,
      spec.screenZ + spec.nz * 0.007 + rz * (spec.screenW * 0.44),
    );
    ledMesh.rotation.y = mesh.rotation.y;

    this.root.add(mesh);
    this.root.add(ledMesh);

    const mon: PoweredMonitor = {
      spec,
      mesh,
      ledMesh,
      ledMat,
      canvas,
      ctx,
      texture,
      mat,
      state: 'off',
      bootTime: 0,
    };
    this.monitors.set(spec.id, mon);
    return mon;
  }

  private drawMonitorCanvas(mon: PoweredMonitor): void {
    const { ctx, canvas, spec, state, bootTime } = mon;
    const w = canvas.width;
    const h = canvas.height;

    if (state === 'off') {
      ctx.fillStyle = '#070a10';
      ctx.fillRect(0, 0, w, h);
      mon.texture.needsUpdate = true;
      return;
    }

    if (state === 'booting') {
      const p = clamp(bootTime / PC_BOOT_DURATION, 0, 1);
      if (p < 0.46) {
        // Phase 1: Authentic BIOS POST screen
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, w, h);
        ctx.font = 'bold 14px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('INFIOS-UEFI v1.0  [Kasbi Ixtisoslashtirilgan Maktabi]', 20, 32);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '13px monospace';
        ctx.fillText('CPU : School-CPU 6-Core @ 4.20 GHz', 20, 62);
        if (p > 0.1) ctx.fillText('RAM : 16384 MB DDR4-3200  [OK]', 20, 84);
        if (p > 0.2) ctx.fillText('NVMe: 512 GB School-SSD   [OK]', 20, 106);
        if (p > 0.3) ctx.fillText(`HOST: ${spec.label}`, 20, 128);
        if (p > 0.38) {
          ctx.fillStyle = '#60a5fa';
          ctx.fillText('Booting INFIOS Desktop ...', 20, 166);
        }
      } else {
        // Phase 2: Sleek INFIOS Boot Splash
        const bp = smoothstep(0.46, 0.96, p);
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#050b18');
        grad.addColorStop(1, '#0d1f44');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Emblem rounded rect
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.4, 34, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('INFIOS', w * 0.5, h * 0.62);
        ctx.font = '12px sans-serif';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText('Tizim yuklanmoqda...', w * 0.5, h * 0.71);

        // Progress bar
        const bw = 200;
        const bx = (w - bw) * 0.5;
        const by = h * 0.78;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(bx, by, bw, 7);
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(bx, by, bw * bp, 7);
        ctx.textAlign = 'left';
      }
      mon.texture.needsUpdate = true;
      return;
    }

    // State === 'on': Live glowing INFIOS desktop visible on the 3D monitor in the classroom!
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#050b18');
    grad.addColorStop(0.52, '#0c214a');
    grad.addColorStop(1, '#060f24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle electric blue desktop wallpaper arcs
    ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.36, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(w * 0.28, h * 0.72, 95, 0, Math.PI * 2);
    ctx.fill();

    // Two primary desktop shortcut icons (INFINITY GAMES & SIELTA)
    const iconColors = ['#2563eb', '#0ea5e9'];
    for (let i = 0; i < iconColors.length; i++) {
      const iy = 24 + i * 52;
      ctx.fillStyle = iconColors[i];
      ctx.fillRect(22, iy, 28, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(16, iy + 34, 40, 4);
    }

    // Centered taskbar at bottom
    ctx.fillStyle = 'rgba(5, 11, 24, 0.9)';
    ctx.fillRect(0, h - 32, w, 32);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(w * 0.5 - 42, h - 25, 20, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('INFIOS', w * 0.5 - 16, h - 12);
    ctx.font = '11px monospace';
    ctx.fillText('12:30', w - 44, h - 12);

    mon.texture.needsUpdate = true;
  }

  public powerOnPc(spec: PcStationSpec): boolean {
    const mon = this.getOrCreateMonitor(spec);
    const alreadyOn = mon.state === 'on';
    if (!alreadyOn) {
      mon.state = 'booting';
      mon.bootTime = 0;
      mon.ledMat.color.setHex(0x22c55e);
      this.drawMonitorCanvas(mon);
    }
    this.pcLight.position.set(
      spec.screenX + spec.nx * 0.28,
      spec.screenY + 0.04,
      spec.screenZ + spec.nz * 0.28,
    );
    this.pcLight.intensity = 1.05;
    this.pcLight.visible = true;
    return alreadyOn;
  }

  public powerOffPc(pcId: string): void {
    const mon = this.monitors.get(pcId);
    if (mon) {
      mon.state = 'off';
      mon.bootTime = 0;
      mon.ledMat.color.setHex(0xd97706);
      this.drawMonitorCanvas(mon);
    }
    const item = this.pcItems.get(pcId);
    if (item) {
      item.state = 'off';
      item.action = 'Kompyuterni yoqish';
    }
    this.pcLight.visible = false;
  }

  public setPcLightActive(active: boolean): void {
    this.pcLight.visible = active;
  }

  public startDrink(cooler: WaterCoolerSpec, mode: 'cold' | 'hot' = 'cold', spoutX = cooler.spoutX, spoutZ = cooler.spoutZ): void {
    this.activeDrink = { cooler, mode, spoutX, spoutZ, elapsed: 0 };
    // Keep hot water crystal-clear pure water (NOT coffee/amber!), distinguished by red cup band & rising white steam!
    if (mode === 'hot') {
      this.cupStripeMat.color.setHex(0xdc2626);
      this.cupWaterMat.color.setHex(0xdbeafe);
      this.streamMat.color.setHex(0xe0f2fe);
      this.streamMat.emissive.setHex(0xbae6fd);
      this.streamMat.emissiveIntensity = 0.14;
    } else {
      this.cupStripeMat.color.setHex(0x1d4ed8);
      this.cupWaterMat.color.setHex(0x7dd3fc);
      this.streamMat.color.setHex(0xbae6fd);
      this.streamMat.emissive.setHex(0x38bdf8);
      this.streamMat.emissiveIntensity = 0.2;
    }
    this.cupGroup.visible = true;
    this.cupWaterMesh.visible = false;
    this.cupWaterMesh.scale.set(1, 0.01, 1);
    this.streamMesh.visible = false;
    this.jugBubbles.forEach((b) => {
      b.visible = false;
    });
    this.steamPuffs.forEach((p) => {
      p.mesh.visible = false;
    });
  }

  public isDrinking(): boolean {
    return this.activeDrink !== null;
  }

  public getDrinkState(): { cooler: WaterCoolerSpec; mode: 'cold' | 'hot'; spoutX: number; spoutZ: number; elapsed: number } | null {
    return this.activeDrink;
  }

  /**
   * Projects a 3D PC monitor's physical screen plane into exact 2D viewport pixel coordinates
   * so the interactive KasbiOS desktop sits pixel-for-pixel inside the 3D monitor bezel!
   */
  public projectMonitorRect(
    spec: PcStationSpec,
    camera: THREE.PerspectiveCamera,
    viewW: number,
    viewH: number,
  ): MonitorScreenRect {
    // Monitor local right axis: when facing normal (nx, 0, nz), right = (nz, 0, -nx)
    _vRight.set(spec.nz, 0, -spec.nx).multiplyScalar(spec.screenW * 0.5);
    _vUp.set(0, spec.screenH * 0.5, 0);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        _vCorner.set(
          spec.screenX + spec.nx * 0.005 + _vRight.x * sx,
          spec.screenY + _vUp.y * sy,
          spec.screenZ + spec.nz * 0.005 + _vRight.z * sx,
        );
        _vCorner.project(camera);
        const px = (_vCorner.x * 0.5 + 0.5) * viewW;
        const py = (-_vCorner.y * 0.5 + 0.5) * viewH;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }

    const left = clamp(minX, 8, Math.max(8, viewW - 220));
    const top = clamp(minY, 8, Math.max(8, viewH - 160));
    const width = clamp(maxX - minX, 220, viewW - 16);
    const height = clamp(maxY - minY, 160, viewH - 16);
    return { left, top, width, height };
  }

  public update(
    dt: number,
    px: number,
    py: number,
    pz: number,
    yaw: number,
    fly: boolean,
    camera: THREE.PerspectiveCamera,
    busy: boolean,
  ): void {
    // 1. Proximity auto-open, sculpted lever tilt & smooth ~0.4s animated swing for hinged doors
    const speed = 1 - Math.exp(-9.5 * dt);
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.manualCooldown > 0) d.manualCooldown = Math.max(0, d.manualCooldown - dt);
      const genderLocked = this.isDoorGenderLocked(d);

      if (genderLocked) {
        if (d.open) {
          d.open = false;
          d.autoOpened = false;
        }
        if (d.item && d.item.state !== 'locked') {
          d.item.icon = 'lock';
          d.item.state = 'locked';
          d.item.action = "Kirib bo'lmaydi";
        }
      } else {
        if (d.item && d.item.state === 'locked') {
          d.item.icon = d.open ? 'door-open' : 'door-closed';
          d.item.state = d.open ? 'open' : 'closed';
          d.item.action = d.open ? 'Eshikni yopish' : 'Eshikni ochish';
        }
        if (!fly && !busy && Math.abs(d.spec.y0 - py) < 1.35) {
          const dist = Math.hypot(d.centerX - px, d.centerZ - pz);
          const isEntrance = d.spec.style === 'entranceGlass';
          const openRadius = isEntrance ? 2.25 : 1.32;
          const closeRadius = isEntrance ? 3.15 : 2.35;

          if (!d.open && d.manualCooldown <= 0 && dist < openRadius) {
            d.open = true;
            d.autoOpened = true;
            d.handleTilt = 1.0;
            if (d.item) {
              d.item.icon = 'door-open';
              d.item.state = 'open';
              d.item.action = 'Eshikni yopish';
            }
          } else if (d.open && d.autoOpened && dist > closeRadius) {
            d.open = false;
            d.autoOpened = false;
            if (d.item) {
              d.item.icon = 'door-closed';
              d.item.state = 'closed';
              d.item.action = 'Eshikni ochish';
            }
          }
        }
      }

      const target = d.open ? 1 : 0;
      if (Math.abs(target - d.progress) > 0.001) {
        d.progress += (target - d.progress) * speed;
        if (Math.abs(target - d.progress) <= 0.002) d.progress = target;
        const eased = d.progress * d.progress * (3 - 2 * d.progress);
        d.pivot.rotation.y = d.openSign * eased * MAX_SWING_RAD;
      }

      if (d.handlePivot && d.handleTilt > 0) {
        d.handleTilt = Math.max(0, d.handleTilt - dt * 3.0);
        const press = d.handleTilt > 0.7 ? (1 - d.handleTilt) / 0.3 : d.handleTilt / 0.7;
        d.handlePivot.rotation.z = press * 0.4;
      }
    }

    // 2. Advance booting 3D monitor screens
    this.monitors.forEach((mon) => {
      if (mon.state === 'booting') {
        mon.bootTime += dt;
        if (mon.bootTime >= PC_BOOT_DURATION) {
          mon.state = 'on';
          const item = this.pcItems.get(mon.spec.id);
          if (item) {
            item.state = 'on';
            item.action = "Kompyuterga o'tirish";
          }
        }
        this.drawMonitorCanvas(mon);
      }
    });

    // 3. Advance 3D water cooler drinking animation (Cold blue tap OR Hot red tap with rising steam!)
    if (this.activeDrink) {
      this.activeDrink.elapsed += dt;
      const t = this.activeDrink.elapsed;
      const c = this.activeDrink.cooler;
      const isHot = this.activeDrink.mode === 'hot';
      const trayY = c.y + 0.625;
      const cupTrayX = this.activeDrink.spoutX;
      const cupTrayZ = this.activeDrink.spoutZ + c.faceDirZ * 0.008;

      if (t < 0.35) {
        // Phase 1: Slide cup smoothly onto drip tray under the chosen tap (Hot red or Cold blue)
        const k = smoothstep(0, 0.35, t);
        this.cupGroup.visible = true;
        this.cupGroup.position.set(
          cupTrayX + (1 - k) * 0.14,
          trayY + (1 - k) * 0.06,
          cupTrayZ + c.faceDirZ * (1 - k) * 0.16,
        );
        this.cupGroup.rotation.set(0, 0, 0);
        this.cupWaterMesh.visible = false;
        this.streamMesh.visible = false;
        this.steamPuffs.forEach((p) => {
          p.mesh.visible = false;
        });
      } else if (t < 1.55) {
        // Phase 2: Pour water stream & rise water inside cup + jug air bubbles (+ steam if hot!)
        const fill = smoothstep(0.35, 1.52, t) * 0.88;
        this.cupGroup.visible = true;
        this.cupGroup.position.set(cupTrayX, trayY, cupTrayZ);
        this.cupGroup.rotation.set(0, 0, 0);
        this.cupWaterMesh.visible = fill > 0.015;
        this.cupWaterMesh.scale.set(1, Math.max(0.01, fill), 1);

        const waterTopY = trayY + 0.004 + fill * 0.084;
        const streamTopY = c.spoutY;
        const streamLen = Math.max(0.01, streamTopY - waterTopY);
        const ripple = 1 + Math.sin(t * 42) * 0.14;
        this.streamMesh.visible = true;
        this.streamMesh.position.set(this.activeDrink.spoutX, waterTopY + streamLen * 0.5, this.activeDrink.spoutZ);
        this.streamMesh.scale.set(ripple, streamLen, ripple);

        // Animate 3 air bubbles rising inside the 19L blue water jug
        for (let i = 0; i < this.jugBubbles.length; i++) {
          const bt = ((t - 0.55) * 1.45 - i * 0.34) % 1;
          const b = this.jugBubbles[i];
          if (t > 0.62 && bt > 0 && bt < 0.92) {
            b.visible = true;
            const ang = t * 5 + i * 2.1;
            b.position.set(
              c.jugX + Math.sin(ang) * 0.032,
              c.y + 1.03 + bt * 0.29,
              c.jugZ + Math.cos(ang) * 0.032,
            );
            const bs = 0.75 + bt * 0.55;
            b.scale.setScalar(bs);
          } else {
            b.visible = false;
          }
        }

        // Animate soft white rising steam wisps when pouring HOT crystal-clear water
        for (let i = 0; i < this.steamPuffs.length; i++) {
          const p = this.steamPuffs[i];
          if (isHot && fill > 0.06) {
            const st = ((t - 0.38) * 1.15 + i * 0.2) % 1;
            p.mesh.visible = true;
            const ang = t * 2.5 + i * 1.3;
            p.mesh.position.set(
              cupTrayX + Math.sin(ang) * (0.011 + st * 0.022),
              trayY + 0.095 + st * 0.19,
              cupTrayZ + Math.cos(ang) * (0.011 + st * 0.022),
            );
            p.mesh.scale.setScalar(0.55 + st * 1.5);
            p.mat.opacity = Math.sin(st * Math.PI) * 0.52;
          } else {
            p.mesh.visible = false;
          }
        }
      } else if (t < 2.15) {
        // Phase 3: Lift filled cup from cooler tray up toward player's mouth
        const k = smoothstep(1.55, 2.15, t);
        this.streamMesh.visible = false;
        this.jugBubbles.forEach((b) => {
          b.visible = false;
        });

        camera.updateMatrixWorld();
        _vA.set(cupTrayX, trayY, cupTrayZ);
        _vB.set(0.045, -0.095, -0.22).applyMatrix4(camera.matrixWorld);
        _vC.lerpVectors(_vA, _vB, k);
        _vC.y += Math.sin(k * Math.PI) * 0.06;

        this.cupGroup.position.copy(_vC);
        this.cupGroup.quaternion.copy(camera.quaternion);
        this.cupGroup.rotateX(k * 0.18);
        this.cupWaterMesh.visible = true;
        this.cupWaterMesh.scale.set(1, 0.88, 1);

        // Continue gentle steam wisps rising off hot cup as player lifts it!
        for (let i = 0; i < this.steamPuffs.length; i++) {
          const p = this.steamPuffs[i];
          if (isHot) {
            const st = ((t - 0.4) * 1.15 + i * 0.2) % 1;
            p.mesh.visible = true;
            const ang = t * 2.6 + i * 1.3;
            p.mesh.position.set(
              _vC.x + Math.sin(ang) * (0.01 + st * 0.018),
              _vC.y + 0.09 + st * 0.12,
              _vC.z + Math.cos(ang) * (0.01 + st * 0.018),
            );
            p.mesh.scale.setScalar(0.45 + st * 1.05);
            p.mat.opacity = Math.sin(st * Math.PI) * 0.34;
          } else {
            p.mesh.visible = false;
          }
        }
      } else if (t < 3.05) {
        // Phase 4: Tilt cup toward mouth & drink — water visibly drains down!
        const k = smoothstep(2.15, 3.05, t);
        const sipTilt = Math.sin(clamp(k * 1.15, 0, 1) * Math.PI * 0.5) * 0.92;
        const remain = Math.max(0.02, 0.88 * (1 - smoothstep(0.12, 0.92, k)));
        this.steamPuffs.forEach((p) => {
          p.mesh.visible = false;
        });

        camera.updateMatrixWorld();
        _vB.set(0.015 * (1 - k * 0.5), -0.068 + Math.sin(k * Math.PI) * 0.022, -0.175).applyMatrix4(camera.matrixWorld);
        this.cupGroup.position.copy(_vB);
        this.cupGroup.quaternion.copy(camera.quaternion);
        this.cupGroup.rotateX(0.18 + sipTilt);
        this.cupWaterMesh.visible = remain > 0.04;
        this.cupWaterMesh.scale.set(1, remain, 1);
      } else if (t < DRINK_DURATION) {
        // Phase 5: Lower empty cup out of frame
        const k = smoothstep(3.05, DRINK_DURATION, t);
        camera.updateMatrixWorld();
        _vB.set(0.02 + k * 0.12, -0.068 - k * 0.26, -0.175 - k * 0.08).applyMatrix4(camera.matrixWorld);
        this.cupGroup.position.copy(_vB);
        this.cupGroup.quaternion.copy(camera.quaternion);
        this.cupGroup.rotateX((1 - k) * 0.95);
        this.cupWaterMesh.visible = false;
      } else {
        this.activeDrink = null;
        this.cupGroup.visible = false;
        this.streamMesh.visible = false;
        this.jugBubbles.forEach((b) => {
          b.visible = false;
        });
        this.steamPuffs.forEach((p) => {
          p.mesh.visible = false;
        });
      }
    }

    void yaw;
  }

  public registerIntoRegistry(
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    basketball: BasketballCourtHandle | null,
    callbacks: InteractableCallbacks,
  ): void {
    // 1. Interactive doors (spans both sides of doorway wall)
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const nx = d.spec.ax === 'z' ? 1 : 0;
      const nz = d.spec.ax === 'x' ? 1 : 0;
      const pos = new THREE.Vector3(d.centerX, d.spec.y0 + 1.08, d.centerZ);
      const buckets = resolveWallMountBuckets(zones, pos.x, d.spec.y0 + 0.8, pos.z, nx, nz);
      const genderLocked = this.isDoorGenderLocked(d);
      const item: Interactable = {
        id: `door-${i}`,
        kind: 'door',
        position: pos,
        radius: 2.1,
        icon: genderLocked ? 'lock' : d.open ? 'door-open' : 'door-closed',
        state: genderLocked ? 'locked' : d.open ? 'open' : 'closed',
        action: genderLocked ? "Kirib bo'lmaydi" : d.open ? 'Eshikni yopish' : 'Eshikni ochish',
        label: d.label,
        minDot: 0.66,
        wallMountIgnoreRadius: 0.16,
        canUse: () => true,
        isDisabled: () => this.isDoorGenderLocked(d),
        use: (ctx) => {
          if (this.isDoorGenderLocked(d)) {
            callbacks.onDoor(false, "Kirib bo'lmaydi");
            return;
          }
          if (d.open) {
            const c = d.closedBox;
            if (
              ctx.playerPos.x > c[0] - 0.28 &&
              ctx.playerPos.x < c[2] + 0.28 &&
              ctx.playerPos.z > c[1] - 0.28 &&
              ctx.playerPos.z < c[3] + 0.28
            ) {
              callbacks.onDoor(true, 'Eshikdan biroz chetlaning');
              return;
            }
          }
          d.open = !d.open;
          d.autoOpened = false;
          d.manualCooldown = d.open ? 0 : 2.6;
          d.handleTilt = 1.0;
          item.icon = d.open ? 'door-open' : 'door-closed';
          item.state = d.open ? 'open' : 'closed';
          item.action = d.open ? 'Eshikni yopish' : 'Eshikni ochish';
          callbacks.onDoor(d.open);
        },
      };
      d.item = item;
      registry.register(item, buckets);
    }

    // 2. Water coolers (separate aimable Cold & Hot taps)
    for (let i = 0; i < this.coolers.length; i++) {
      const c = this.coolers[i];
      const zone = resolveArchitecturalZone(zones, c.x, c.y + 0.8, c.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, c.x, c.y, c.z);
      const taps: Array<{ mode: 'cold' | 'hot'; spoutX: number }> = [
        { mode: 'cold', spoutX: c.jugX + c.faceDirZ * 0.055 },
        { mode: 'hot', spoutX: c.jugX - c.faceDirZ * 0.055 },
      ];
      for (const tap of taps) {
        const tapPos = new THREE.Vector3(tap.spoutX, c.spoutY, c.spoutZ);
        registry.register(
          {
            id: `cooler-${i}-${tap.mode}`,
            kind: 'cooler',
            position: tapPos,
            radius: 1.95,
            icon: 'cup-soda',
            state: tap.mode,
            action: tap.mode === 'hot' ? 'Issiq suv quyib ichish' : 'Sovuq suv quyib ichish',
            label: tap.mode === 'hot' ? 'Suv kuleri · Issiq' : 'Suv kuleri · Sovuq',
            minDot: 0.74,
            wallMountIgnoreRadius: 0.08,
            facingX: 0,
            facingZ: c.faceDirZ,
            canUse: () => true,
            use: () => {
              this.startDrink(c, tap.mode, tap.spoutX, c.spoutZ);
              callbacks.onCooler(c, tap.mode, tap.spoutX, c.spoutZ);
            },
          },
          [bucketId],
        );
      }
    }

    // 3. School PC workstations
    for (let i = 0; i < this.pcs.length; i++) {
      const pc = this.pcs[i];
      const zone = resolveArchitecturalZone(zones, pc.screenX, pc.y + 0.8, pc.screenZ);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, pc.screenX, pc.y, pc.screenZ);
      const mon = this.monitors.get(pc.id);
      const isOn = mon?.state === 'on';
      const item: Interactable = {
        id: `pc-${pc.id}`,
        kind: 'pc',
        position: new THREE.Vector3(pc.screenX, pc.screenY, pc.screenZ),
        radius: 1.95,
        icon: 'monitor',
        state: isOn ? 'on' : 'off',
        action: isOn ? "Kompyuterga o'tirish" : 'Kompyuterni yoqish',
        label: pc.label,
        minDot: 0.72,
        wallMountIgnoreRadius: 0.08,
        facingX: pc.nx,
        facingZ: pc.nz,
        canUse: () => true,
        use: () => {
          const alreadyOn = this.powerOnPc(pc);
          item.state = alreadyOn ? 'on' : 'booting';
          item.action = "Kompyuterga o'tirish";
          callbacks.onPc(pc, alreadyOn);
        },
      };
      this.pcItems.set(pc.id, item);
      registry.register(item, [bucketId]);
    }

    // 4. Classroom smartboards
    for (let i = 0; i < this.smartBoards.length; i++) {
      const sb = this.smartBoards[i];
      const zone = resolveArchitecturalZone(zones, sb.spec.x, sb.spec.y, sb.spec.z);
      const bucketId = zone ? zone.id : resolveSpatialBucketId(zones, sb.spec.x, sb.spec.y - 1.4, sb.spec.z);
      const item: Interactable = {
        id: `smartboard-${i}`,
        kind: 'smartboard',
        position: new THREE.Vector3(sb.spec.x, sb.spec.y, sb.spec.z),
        radius: 3.2,
        icon: 'tv',
        state: sb.isOn ? 'on' : 'off',
        action: sb.isOn ? "Doskani o'chirish" : 'Doskani yoqish',
        label: sb.spec.label,
        minDot: 0.7,
        wallMountIgnoreRadius: 0.08,
        facingX: sb.spec.nx,
        facingZ: sb.spec.nz,
        canUse: () => true,
        use: () => {
          sb.isOn = !sb.isOn;
          sb.screenMesh.material = sb.isOn ? sb.onMat : this.smartBoardOffMat;
          sb.ledMat.color.setHex(sb.isOn ? 0x22c55e : 0xf59e0b);
          item.state = sb.isOn ? 'on' : 'off';
          item.action = sb.isOn ? "Doskani o'chirish" : 'Doskani yoqish';
          callbacks.onSmartBoard(sb.isOn);
        },
      };
      registry.register(item, [bucketId]);
    }

    // 5. Assembly Hall lighting panel & giant stage screen
    if (this.assemblyHall && this.assemblySpec) {
      const az = this.assemblySpec;
      const bucketId = 'leftwing-2-hall';
      const panelInit = this.assemblyHall.areStageLightsOn();
      const panelItem: Interactable = {
        id: 'assembly-stage-lights',
        kind: 'stageLights',
        position: new THREE.Vector3(az.panelX, az.floorY + 1.35, az.panelZ),
        radius: 2.25,
        icon: panelInit ? 'lightbulb' : 'lightbulb-off',
        state: panelInit ? 'on' : 'off',
        action: panelInit ? "Sahna chiroqlarini o'chirish" : 'Sahna chiroqlarini yoqish',
        label: 'Sahna yoritish pulti',
        minDot: 0.72,
        wallMountIgnoreRadius: 0.08,
        canUse: () => Boolean(this.assemblyHall),
        use: () => {
          if (!this.assemblyHall) return;
          const next = !this.assemblyHall.areStageLightsOn();
          this.assemblyHall.setStageLightsOn(next);
          panelItem.icon = next ? 'lightbulb' : 'lightbulb-off';
          panelItem.state = next ? 'on' : 'off';
          panelItem.action = next ? "Sahna chiroqlarini o'chirish" : 'Sahna chiroqlarini yoqish';
          callbacks.onStageLights(next);
        },
      };
      registry.register(panelItem, [bucketId]);

      const scrInit = this.assemblyHall.isScreenOn();
      const scrItem: Interactable = {
        id: 'assembly-stage-screen',
        kind: 'stageScreen',
        position: new THREE.Vector3(az.screenX, az.screenY, az.screenZ),
        radius: 6.8,
        icon: 'tv',
        state: scrInit ? 'on' : 'off',
        action: scrInit ? "Ekranni o'chirish" : 'Ekranni yoqish',
        label: 'Faollar zali ekrani',
        minDot: 0.68,
        wallMountIgnoreRadius: 0.08,
        canUse: () => Boolean(this.assemblyHall),
        use: () => {
          if (!this.assemblyHall) return;
          const next = !this.assemblyHall.isScreenOn();
          this.assemblyHall.setScreenOn(next);
          scrItem.state = next ? 'on' : 'off';
          scrItem.action = next ? "Ekranni o'chirish" : 'Ekranni yoqish';
          callbacks.onStageScreen(next);
        },
      };
      registry.register(scrItem, [bucketId]);
    }

    // 6. Basketball ball pickup via central InteractionRegistry
    if (basketball) {
      const fallbackPos = new THREE.Vector3(58.5, 0.9, -8.4);
      registry.register(
        {
          id: 'basketball-ball',
          kind: 'basketball',
          position: fallbackPos,
          radius: 2.35,
          icon: 'circle-dot',
          action: "To'pni olish",
          label: 'Basketbol',
          minDot: 0.62,
          wallMountIgnoreRadius: 0.08,
          getPosition: () => basketball.getBallPosition(),
          canUse: (ctx) => !ctx.basketballHolding && basketball.canPickupBall(),
          use: () => callbacks.onBasketball(),
        },
        ['rightwing'],
      );
    }
  }

  public resolveDoorCollisions(x: number, z: number, py: number, r: number, eyeH: number): [number, number] {
    let rx = x;
    let rz = z;
    const footY = py + 0.48;
    const headY = py + eyeH;

    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.progress >= 0.35) continue;
      const c = d.closedBox;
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
  }

  /**
   * Camera-frustum + distance + floor culling for doors, water coolers & smartboards.
   * Ensures off-camera doors/coolers behind the player cost 0 draw calls.
   */
  public updateCulling(
    frustum: THREE.Frustum,
    px: number,
    py: number,
    pz: number,
    fly: boolean,
    chunkDistance = 1.0,
  ): number {
    let culled = 0;
    const distScaleSq = chunkDistance * chunkDistance;
    const indoors = py >= 0.5 && Math.abs(px) < 68 && pz > -38 && pz < 10;
    const farOutdoors = !fly && (pz > 22 || pz < -40 || Math.abs(px) > 68);
    const maxDoorDistSq = (fly ? 120 * 120 : indoors ? 14 * 14 : 34 * 34) * distScaleSq;

    this.coolersGroup.visible = fly || !farOutdoors;
    if (!this.coolersGroup.visible) culled++;

    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (!fly) {
        const dx = d.centerX - px;
        const dz = d.centerZ - pz;
        const dy = Math.abs(d.centerY - (py + 1.4));
        const isEntrance = d.spec.style === 'entranceGlass';
        const isRearRestroomDoor = d.centerZ < -68.0 && d.centerZ > -81.0;
        if (
          (!isEntrance && !isRearRestroomDoor && farOutdoors) ||
          dx * dx + dz * dz > maxDoorDistSq ||
          (indoors && !isEntrance && dy > 2.2 && Math.abs(d.centerX) > 10.5)
        ) {
          d.pivot.visible = false;
          culled++;
          continue;
        }
      }
      const vis = frustum.intersectsBox(d.worldBox);
      d.pivot.visible = vis;
      if (!vis) culled++;
    }

    const maxBoardDistSq = (fly ? 100 * 100 : indoors ? 16 * 16 : 26 * 26) * distScaleSq;
    for (let i = 0; i < this.smartBoards.length; i++) {
      const sb = this.smartBoards[i];
      const dx = sb.spec.x - px;
      const dz = sb.spec.z - pz;
      const dy = Math.abs(sb.spec.y - (py + 1.4));
      let vis = true;
      if (!fly && (farOutdoors || dx * dx + dz * dz > maxBoardDistSq || (indoors && dy > 2.2))) {
        vis = false;
      } else {
        _vA.set(sb.spec.x, sb.spec.y, sb.spec.z);
        vis = frustum.containsPoint(_vA) || dx * dx + dz * dz < 49 * distScaleSq;
      }
      sb.screenMesh.visible = vis;
      sb.ledMesh.visible = vis;
      if (!vis) culled++;
    }

    return culled;
  }

  public dispose(): void {
    this.monitors.forEach((m) => {
      m.texture.dispose();
      m.mat.dispose();
      m.ledMat.dispose();
    });
    this.monitors.clear();
    this.pcItems.clear();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.doors = [];
    this.smartBoards = [];
  }
}
