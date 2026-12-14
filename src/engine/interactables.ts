import * as THREE from 'three';
import { clamp } from './constants';
import type {
  CollisionBox,
  GeometryBuilder,
  InteractiveDoorSpec,
  PcStationSpec,
  WaterCoolerSpec,
} from './geometryBuilder';
import type { InteractionPrompt, MonitorScreenRect } from '../types/scene';

interface DynamicDoor {
  spec: InteractiveDoorSpec;
  pivot: THREE.Group;
  centerX: number;
  centerY: number;
  centerZ: number;
  closedBox: CollisionBox;
  openSign: number;
  open: boolean;
  progress: number;
  label: string;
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

export type TriggerResult =
  | { kind: 'door'; opening: boolean; label: string }
  | { kind: 'cooler'; cooler: WaterCoolerSpec }
  | { kind: 'pc'; pc: PcStationSpec; alreadyOn: boolean }
  | null;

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
  private root = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  // 3D Drinking Animation Rig
  private cupGroup!: THREE.Group;
  private cupWaterMesh!: THREE.Mesh;
  private streamMesh!: THREE.Mesh;
  private jugBubbles: THREE.Mesh[] = [];
  private activeDrink: { cooler: WaterCoolerSpec; elapsed: number } | null = null;

  // Physical 3D Powered PC Monitors
  private monitors = new Map<string, PoweredMonitor>();
  private pcLight!: THREE.PointLight;
  private screenPlaneGeo!: THREE.PlaneGeometry;
  private ledGeo!: THREE.BoxGeometry;

  private activeTarget:
    | { kind: 'door'; index: number; prompt: InteractionPrompt }
    | { kind: 'cooler'; index: number; prompt: InteractionPrompt }
    | { kind: 'pc'; index: number; prompt: InteractionPrompt }
    | null = null;

  constructor(scene: THREE.Scene, gb: GeometryBuilder, mats: Record<string, THREE.Material>) {
    this.coolers = gb.coolers.slice();
    this.pcs = gb.pcs.slice();

    this.buildDoors(gb, mats);
    this.buildCoolers();
    this.buildDrinkRig();
    this.initMonitorSystem();

    scene.add(this.root);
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

    const addBox = (
      parent: THREE.Group,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      cast = true,
    ) => {
      const m = new THREE.Mesh(unitBox, mat);
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
    };

    for (let i = 0; i < this.coolers.length; i++) {
      const c = this.coolers[i];
      const grp = new THREE.Group();
      // Local +Z faces outward toward the corridor (aligned with c.faceDirZ)
      grp.position.set(c.jugX, c.y, c.jugZ);
      grp.rotation.y = c.faceDirZ < 0 ? Math.PI : 0;

      // 4 dark leveling feet grounded at y = 0
      [
        [-0.13, -0.13],
        [0.13, -0.13],
        [-0.13, 0.13],
        [0.13, 0.13],
      ].forEach(([fx, fz]) => {
        const foot = new THREE.Mesh(footGeo, darkMat);
        foot.position.set(fx, 0.012, fz);
        grp.add(foot);
      });

      // Lower storage cabinet base (y = 0.024 .. 0.60)
      addBox(grp, 0, 0.312, 0, 0.34, 0.576, 0.34, bodyMat);
      // Recessed lower storage door front panel + dark shadow seam + brushed chrome handle
      addBox(grp, 0, 0.3, 0.172, 0.305, 0.51, 0.008, bodyMat);
      addBox(grp, 0, 0.558, 0.171, 0.31, 0.006, 0.008, darkMat, false);
      addBox(grp, 0.125, 0.45, 0.18, 0.014, 0.095, 0.012, trimMat, false);

      // Side brushed-aluminum architectural accent strips
      addBox(grp, -0.171, 0.49, 0.02, 0.006, 0.91, 0.3, trimMat, false);
      addBox(grp, 0.171, 0.49, 0.02, 0.006, 0.91, 0.3, trimMat, false);

      // Upper cabinet surrounding the recessed dispensing alcove (y = 0.60 .. 0.955)
      // Rear column behind alcove
      addBox(grp, 0, 0.778, -0.055, 0.34, 0.355, 0.23, bodyMat);
      // Left & right sculpted alcove side cheeks
      addBox(grp, -0.138, 0.725, 0.115, 0.064, 0.25, 0.11, bodyMat);
      addBox(grp, 0.138, 0.725, 0.115, 0.064, 0.25, 0.11, bodyMat);
      // Top brow header above alcove
      addBox(grp, 0, 0.902, 0.115, 0.34, 0.106, 0.11, bodyMat);
      // Sleek top cap plate
      addBox(grp, 0, 0.958, 0, 0.346, 0.012, 0.346, trimMat);

      // Recessed dark dispensing alcove backplate
      addBox(grp, 0, 0.735, 0.065, 0.215, 0.23, 0.014, alcoveMat, false);

      // Drip tray shelf + slotted stainless-steel drip grate (top at y = 0.624 matching cup trayY!)
      addBox(grp, 0, 0.605, 0.12, 0.22, 0.028, 0.125, darkMat);
      addBox(grp, 0, 0.621, 0.125, 0.205, 0.006, 0.105, grateMat, false);
      // Drip grate drainage slots
      for (let s = -3; s <= 3; s++) {
        addBox(grp, s * 0.025, 0.6245, 0.125, 0.007, 0.002, 0.075, darkMat, false);
      }

      // Glossy dark digital LED indicator panel on upper brow (y = 0.865 .. 0.94)
      addBox(grp, 0, 0.902, 0.172, 0.24, 0.072, 0.008, darkMat, false);
      // 3 crisp glowing status LEDs (Power green, Hot red, Cold cyan)
      const leds: Array<[number, THREE.Material]> = [
        [-0.065, ledRedMat],
        [0, ledGreenMat],
        [0.065, ledBlueMat],
      ];
      leds.forEach(([lx, lMat]) => {
        const dot = new THREE.Mesh(ledGeo, lMat);
        dot.rotation.x = Math.PI * 0.5;
        dot.position.set(lx, 0.905, 0.176);
        grp.add(dot);
      });
      // Subtle silver brand bar below LEDs
      addBox(grp, 0, 0.88, 0.177, 0.085, 0.006, 0.003, trimMat, false);

      // Two sculpted push-paddle faucets:
      // Local +X = Cold Blue (matches world spoutX = x + faceDirZ * 0.055 when rotY=PI or 0? Wait:
      // When faceDirZ = -1 (rotY = PI), local (+0.055, y, +0.168) -> world (x - 0.055, y, cz - 0.168) = exact spoutX & spoutZ!
      // When faceDirZ = +1 (rotY = 0), local (+0.055, y, +0.168) -> world (x + 0.055, y, cz + 0.168) = exact spoutX & spoutZ!)
      const taps: Array<{ lx: number; mat: THREE.Material }> = [
        { lx: -0.055, mat: hotTapMat }, // Hot (Red) on user's left
        { lx: 0.055, mat: coldTapMat }, // Cold (Blue) on user's right — exact match to drinking spout!
      ];
      taps.forEach(({ lx, mat }) => {
        // Chrome escutcheon collar mounted to alcove back
        addBox(grp, lx, 0.818, 0.1, 0.044, 0.044, 0.07, trimMat, false);
        // Sculpted colored valve body projecting out
        const body = new THREE.Mesh(valveBodyGeo, mat);
        body.rotation.x = Math.PI * 0.5;
        body.position.set(lx, 0.818, 0.15);
        grp.add(body);
        // Downward dispensing nozzle at exact z = +0.168, bottom at y = 0.785!
        const noz = new THREE.Mesh(nozzleGeo, mat);
        noz.position.set(lx, 0.8, 0.168);
        grp.add(noz);
        // Cup push-paddle lever hanging neatly behind nozzle
        addBox(grp, lx, 0.745, 0.138, 0.038, 0.082, 0.009, mat, false);
        addBox(grp, lx, 0.708, 0.144, 0.042, 0.016, 0.014, trimMat, false);
      });

      // Top beveled bottle-seat collar ring
      const collar = new THREE.Mesh(collarGeo, bodyMat);
      collar.position.set(0, 0.978, 0);
      grp.add(collar);
      const seal = new THREE.Mesh(neckSealGeo, trimMat);
      seal.position.set(0, 0.992, 0);
      grp.add(seal);

      // Internal visible aqua water column (~74% full) + bright top water-level meniscus
      const waterMesh = new THREE.Mesh(innerWaterGeo, innerWaterMat);
      waterMesh.position.set(0, 0.985, 0);
      waterMesh.renderOrder = 5;
      grp.add(waterMesh);

      const meniscus = new THREE.Mesh(meniscusGeo, meniscusMat);
      meniscus.rotation.x = -Math.PI * 0.5;
      meniscus.position.set(0, 0.985 + 0.344, 0);
      meniscus.renderOrder = 5;
      grp.add(meniscus);

      // Outer crystal-clear blue-tinted ribbed 19L polycarbonate bottle
      const bottle = new THREE.Mesh(bottleGeo, bottleShellMat);
      bottle.position.set(0, 0.985, 0);
      bottle.renderOrder = 6;
      grp.add(bottle);

      this.root.add(grp);
    }
  }

  private buildDoors(gb: GeometryBuilder, mats: Record<string, THREE.Material>): void {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    this.disposables.push(unitBox);

    const addPart = (
      parent: THREE.Group,
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      mat: THREE.Material,
      castShadow = true,
    ) => {
      const m = new THREE.Mesh(unitBox, mat);
      m.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
      m.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      parent.add(m);
    };

    gb.doors.forEach((spec) => {
      const w = Math.max(0.65, spec.b - spec.a);
      const H = Math.max(1.9, spec.y1 - spec.y0);
      const D = spec.style === 'glass' ? 0.028 : 0.052;
      const halfD = D * 0.5;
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

      if (spec.style === 'glass') {
        addPart(leafGrp, 0.008, 0.015, -halfD, w - 0.008, H - 0.01, halfD, mats.glass, false);
        addPart(leafGrp, 0.005, 0.01, -halfD - 0.008, 0.16, 0.08, halfD + 0.008, mats.rail);
        addPart(leafGrp, 0.005, H - 0.08, -halfD - 0.008, 0.16, H - 0.01, halfD + 0.008, mats.rail);
        addPart(leafGrp, w - 0.13, 0.84, -halfD - 0.055, w - 0.1, 1.38, -halfD - 0.025, mats.rail);
        addPart(leafGrp, w - 0.13, 0.84, halfD + 0.025, w - 0.1, 1.38, halfD + 0.055, mats.rail);
        addPart(leafGrp, w - 0.125, 0.9, -halfD - 0.03, w - 0.105, 0.93, halfD + 0.03, mats.rail);
        addPart(leafGrp, w - 0.125, 1.29, -halfD - 0.03, w - 0.105, 1.32, halfD + 0.03, mats.rail);
      } else {
        const gLo = w * 0.56;
        const gHi = w * 0.82;
        const gy0 = 0.92;
        const gy1 = H - 0.18;

        addPart(leafGrp, 0.004, 0.006, -halfD, gLo, H, halfD, mats.doorWood);
        addPart(leafGrp, gHi, 0.006, -halfD, w - 0.004, H, halfD, mats.doorWood);
        addPart(leafGrp, gLo, 0.006, -halfD, gHi, gy0, halfD, mats.doorWood);
        addPart(leafGrp, gLo, gy1, -halfD, gHi, H, halfD, mats.doorWood);

        addPart(leafGrp, gLo, gy0, -0.007, gHi, gy1, 0.007, mats.glass, false);
        addPart(leafGrp, gLo, gy0 - 0.016, -halfD + 0.006, gHi, gy0 + 0.014, halfD - 0.006, mats.rail);
        addPart(leafGrp, gLo, gy1 - 0.014, -halfD + 0.006, gHi, gy1 + 0.016, halfD - 0.006, mats.rail);

        addPart(leafGrp, 0.02, 0.012, -halfD - 0.003, w - 0.02, 0.22, halfD + 0.003, mats.rail);

        const hx = w - 0.11;
        addPart(leafGrp, hx - 0.025, 0.96, -halfD - 0.045, hx + 0.025, 1.04, halfD + 0.045, mats.rail);
        addPart(leafGrp, hx - 0.11, 0.985, -halfD - 0.055, hx + 0.02, 1.015, -halfD - 0.032, mats.rail);
        addPart(leafGrp, hx - 0.11, 0.985, halfD + 0.032, hx + 0.02, 1.015, halfD + 0.055, mats.rail);
      }

      pivot.add(leafGrp);
      this.root.add(pivot);

      this.doors.push({
        spec,
        pivot,
        centerX,
        centerY: spec.y0 + H * 0.5,
        centerZ,
        closedBox,
        openSign,
        open: false,
        progress: 0,
        label: spec.label ?? 'Eshik',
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
    const cupStripeMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.55,
      metalness: 0.05,
    });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
    });
    const streamMat = new THREE.MeshPhysicalMaterial({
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
    const bandMesh = new THREE.Mesh(bandGeo, cupStripeMat);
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
    this.cupWaterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.cupWaterMesh.position.y = 0.004;
    this.cupWaterMesh.scale.set(1, 0.01, 1);
    this.cupWaterMesh.visible = false;
    this.cupGroup.add(this.cupWaterMesh);

    // Pouring water stream cylinder (unit height 1, scaled between spout and water surface)
    const streamGeo = new THREE.CylinderGeometry(0.0042, 0.0058, 1, 10);
    this.streamMesh = new THREE.Mesh(streamGeo, streamMat);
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

    this.root.add(this.cupGroup);
    this.root.add(this.streamMesh);

    this.disposables.push(
      cupPaperMat,
      cupStripeMat,
      waterMat,
      streamMat,
      bubbleMat,
      wallGeo,
      bandGeo,
      rimGeo,
      bottomGeo,
      waterGeo,
      streamGeo,
      bubbleGeo,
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
        ctx.fillText('KASBI-UEFI BIOS v3.4  [Kasbi Ixtisoslashtirilgan Maktabi]', 20, 32);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '13px monospace';
        ctx.fillText('CPU : Intel Core i5-12400 @ 4.40 GHz (6 Cores)', 20, 62);
        if (p > 0.1) ctx.fillText('RAM : 16384 MB DDR4-3200  [OK]', 20, 84);
        if (p > 0.2) ctx.fillText('NVMe: 512 GB School-SSD   [OK]', 20, 106);
        if (p > 0.3) ctx.fillText(`HOST: ${spec.label}`, 20, 128);
        if (p > 0.38) {
          ctx.fillStyle = '#4ade80';
          ctx.fillText('Booting KasbiOS 2.5 LTS ...', 20, 166);
        }
      } else {
        // Phase 2: Sleek KasbiOS Boot Splash
        const bp = smoothstep(0.46, 0.96, p);
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#091529');
        grad.addColorStop(1, '#10284c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Emblem circle
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.4, 34, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('KasbiOS', w * 0.5, h * 0.62);
        ctx.font = '12px sans-serif';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText('Tizim yuklanmoqda...', w * 0.5, h * 0.71);

        // Progress bar
        const bw = 200;
        const bx = (w - bw) * 0.5;
        const by = h * 0.78;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(bx, by, bw, 7);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx, by, bw * bp, 7);
        ctx.textAlign = 'left';
      }
      mon.texture.needsUpdate = true;
      return;
    }

    // State === 'on': Live glowing desktop visible right on the 3D monitor in the classroom!
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f2547');
    grad.addColorStop(0.55, '#193b6b');
    grad.addColorStop(1, '#0d1f3a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric desktop wallpaper waves
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.32, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.1)';
    ctx.beginPath();
    ctx.arc(w * 0.24, h * 0.72, 95, 0, Math.PI * 2);
    ctx.fill();

    // Desktop shortcut icons on left column
    const iconColors = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#ec4899'];
    for (let i = 0; i < iconColors.length; i++) {
      const iy = 22 + i * 44;
      ctx.fillStyle = iconColors[i];
      ctx.fillRect(20, iy, 24, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(16, iy + 28, 34, 4);
    }

    // Open sample window on desktop
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(110, 34, 340, 210);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(110, 34, 340, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(spec.label, 122, 50);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '11px monospace';
    ctx.fillText('// KasbiOS 2.5 — Tayyor', 124, 82);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Dars jadvali · Kod Studio · Terminal', 124, 104);

    // Taskbar at bottom
    ctx.fillStyle = 'rgba(8, 13, 24, 0.92)';
    ctx.fillRect(0, h - 30, w, 30);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(8, h - 24, 20, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11px monospace';
    ctx.fillText('KasbiOS', 36, h - 11);
    ctx.fillText('12:30', w - 44, h - 11);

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
    this.pcLight.visible = false;
  }

  public setPcLightActive(active: boolean): void {
    this.pcLight.visible = active;
  }

  public startDrink(cooler: WaterCoolerSpec): void {
    this.activeDrink = { cooler, elapsed: 0 };
    this.cupGroup.visible = true;
    this.cupWaterMesh.visible = false;
    this.cupWaterMesh.scale.set(1, 0.01, 1);
    this.streamMesh.visible = false;
    this.jugBubbles.forEach((b) => {
      b.visible = false;
    });
  }

  public isDrinking(): boolean {
    return this.activeDrink !== null;
  }

  public getDrinkState(): { cooler: WaterCoolerSpec; elapsed: number } | null {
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
    // 1. Animate hinged swinging doors
    const speed = 1 - Math.exp(-9.5 * dt);
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const target = d.open ? 1 : 0;
      if (Math.abs(target - d.progress) > 0.001) {
        d.progress += (target - d.progress) * speed;
        if (Math.abs(target - d.progress) <= 0.002) d.progress = target;
        d.pivot.rotation.y = d.openSign * d.progress * MAX_SWING_RAD;
      }
    }

    // 2. Advance booting 3D monitor screens
    this.monitors.forEach((mon) => {
      if (mon.state === 'booting') {
        mon.bootTime += dt;
        if (mon.bootTime >= PC_BOOT_DURATION) {
          mon.state = 'on';
        }
        this.drawMonitorCanvas(mon);
      }
    });

    // 3. Advance 3D water cooler drinking animation
    if (this.activeDrink) {
      this.activeDrink.elapsed += dt;
      const t = this.activeDrink.elapsed;
      const c = this.activeDrink.cooler;
      const trayY = c.y + 0.625;
      const cupTrayX = c.spoutX;
      const cupTrayZ = c.spoutZ + c.faceDirZ * 0.008;

      if (t < 0.35) {
        // Phase 1: Slide cup smoothly onto drip tray under the cold tap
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
      } else if (t < 1.55) {
        // Phase 2: Pour glistening cold water stream & rise water inside cup + jug air bubbles!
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
        this.streamMesh.position.set(c.spoutX, waterTopY + streamLen * 0.5, c.spoutZ);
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
      } else if (t < 3.05) {
        // Phase 4: Tilt cup toward mouth & drink — water visibly drains down!
        const k = smoothstep(2.15, 3.05, t);
        const sipTilt = Math.sin(clamp(k * 1.15, 0, 1) * Math.PI * 0.5) * 0.92;
        const remain = Math.max(0.02, 0.88 * (1 - smoothstep(0.12, 0.92, k)));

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
      }
    }

    // 4. Detect best nearby interactable in front of player (disabled while flying or busy)
    if (fly || busy) {
      this.activeTarget = null;
      return;
    }

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    let bestScore = Infinity;
    let nextTarget: typeof this.activeTarget = null;

    // Check water coolers
    for (let i = 0; i < this.coolers.length; i++) {
      const c = this.coolers[i];
      if (Math.abs(c.y - py) > 1.4) continue;
      const dx = c.x - px;
      const dz = c.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.2) continue;
      const dot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < 0.05) continue;
      const score = dist - dot * 0.65;
      if (score < bestScore) {
        bestScore = score;
        nextTarget = {
          kind: 'cooler',
          index: i,
          prompt: { kind: 'cooler', action: 'Suv quyib ichish', label: 'Suv kuleri' },
        };
      }
    }

    // Check usable school PCs (look-weighted toward exact monitor screen center!)
    for (let i = 0; i < this.pcs.length; i++) {
      const pc = this.pcs[i];
      if (Math.abs(pc.y - py) > 1.4) continue;
      const dx = pc.screenX - px;
      const dz = pc.screenZ - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.15) continue;
      const dot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < 0.25) continue;
      const score = dist - dot * 0.85;
      if (score < bestScore) {
        bestScore = score;
        const mon = this.monitors.get(pc.id);
        const isOn = mon?.state === 'on';
        nextTarget = {
          kind: 'pc',
          index: i,
          prompt: {
            kind: 'pc',
            action: isOn ? 'Kompyuterga o\'tirish' : 'Kompyuterni yoqish',
            label: pc.label,
          },
        };
      }
    }

    // Check interactive doors
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (Math.abs(d.spec.y0 - py) > 1.4) continue;
      const dx = d.centerX - px;
      const dz = d.centerZ - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.45) continue;
      const dot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < -0.15) continue;
      const score = dist - dot * 0.5;
      if (score < bestScore) {
        bestScore = score;
        nextTarget = {
          kind: 'door',
          index: i,
          prompt: {
            kind: 'door',
            action: d.open ? 'Eshikni yopish' : 'Eshikni ochish',
            label: d.label,
          },
        };
      }
    }

    this.activeTarget = nextTarget;
  }

  public getPrompt(): InteractionPrompt | null {
    return this.activeTarget ? this.activeTarget.prompt : null;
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
    return [clamp(rx, -155, 155), clamp(rz, -155, 155)];
  }

  public trigger(px: number, pz: number): TriggerResult {
    if (!this.activeTarget) return null;

    if (this.activeTarget.kind === 'door') {
      const d = this.doors[this.activeTarget.index];
      if (d.open) {
        const c = d.closedBox;
        if (px > c[0] - 0.28 && px < c[2] + 0.28 && pz > c[1] - 0.28 && pz < c[3] + 0.28) {
          return { kind: 'door', opening: true, label: 'Eshikdan biroz chetlaning' };
        }
      }
      d.open = !d.open;
      return { kind: 'door', opening: d.open, label: d.label };
    }

    if (this.activeTarget.kind === 'cooler') {
      const cooler = this.coolers[this.activeTarget.index];
      this.startDrink(cooler);
      return { kind: 'cooler', cooler };
    }

    const pc = this.pcs[this.activeTarget.index];
    const alreadyOn = this.powerOnPc(pc);
    return { kind: 'pc', pc, alreadyOn };
  }

  public dispose(): void {
    this.monitors.forEach((m) => {
      m.texture.dispose();
      m.mat.dispose();
      m.ledMat.dispose();
    });
    this.monitors.clear();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.doors = [];
  }
}
