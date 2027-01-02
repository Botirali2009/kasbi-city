import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initAssetLoaders } from '../../engine/assetLoaders';
import { F1, F2, F3 } from './levels';
import { detectTier } from '../../engine/deviceTier';
import { createMaterialLibrary, type MaterialLibrary } from '../../engine/materials';
import { SceneOptimizer } from '../../engine/optimizer';
import { buildSchoolShell, registerSchoolCulling, type SchoolShell } from '../../engine/schoolShell';
import type { QualityPreset } from '../../types/scene';
import { lockedDoors, makeBarrier, makeNumberBoard, type Barrier, type NumberBoard } from './dressing';
import { bakeStatic, DoorBatch } from './batch';
import { Loose } from './loose';
import { Hall } from './hall';
import { Canteen } from './canteen';
import { Library } from './library';
import { clearGym, Gym } from './gym';
import { Yard } from './yard';
import { NightLight, REAR } from './night';
import { REGIONS } from './regions';
import { alignStairTextures, EAST, equalizeStairs, leftPart, mainPart, rightPart, splitMainBuilding, STOREY, WEST } from './shaft';
import { type Blocker, EYE, RADIUS, Walker } from './walker';

export { F1, F2, F3 };

const QUALITY: Record<QualityPreset, { dpr: number; aniso: number }> = {
  low: { dpr: 1, aniso: 2 },
  medium: { dpr: 1.25, aniso: 4 },
  high: { dpr: 1.5, aniso: 8 },
};

/** The real school at night, without the town, traffic, pupils or the open game's rules. */
/** Layers of small things indoors, and of those just behind the front door. */
const INNER = 1;
const LOBBY = 2;

/** Draw the whole school all the time, with no hiding at all (for checking). */
const SHOW_ALL = false;

export class NightSchool {
  readonly quality: QualityPreset;
  readonly dpr: number;
  readonly night = new NightLight();
  readonly shell: SchoolShell;
  readonly walker: Walker;
  readonly board: NumberBoard;
  readonly barriers: Record<'bridge' | 'westDown' | 'westUp' | 'spine' | 'eastDown' | 'centralUp' | 'centralDown' | 'lobbyWest' | 'foyerWest' | 'foyerEast' | 'eastUp' | 'mess', Barrier>;
  private matLib: MaterialLibrary;
  private optimizer = new SceneOptimizer();
  private env: THREE.WebGLRenderTarget;
  private sky = new THREE.Mesh();
  private parts: { mesh: THREE.Object3D; part: string; floor: number }[] = [];
  readonly doors: DoorBatch;
  readonly loose: Loose;
  readonly library: Library;
  /** The library is on tonight's way. */
  libraryOpen = false;
  readonly hall: Hall;
  hallOpen = false;
  readonly canteen: Canteen;
  canteenOpen = false;
  readonly yard: Yard;
  yardOpen = false;
  readonly gym: Gym;
  gymOpen = false;
  private canteenChairs: THREE.Object3D;
  private outside: THREE.Object3D[] = [];
  private roomGroups: THREE.Object3D[] = [];
  /** Pieces of the building that are seen from the yard. */
  private shellParts = new Set<THREE.Object3D>();
  /** Furniture of the story's corridor. */
  private corridor: THREE.Object3D[] = [];
  /** A room that can be looked into (its door is open); others are not drawn. */
  openRoom: number | null = null;


  constructor(
    private renderer: THREE.WebGLRenderer,
    readonly scene: THREE.Scene,
  ) {
    // how long each part of the night school takes (read by the load-time check)
    let t0 = performance.now();
    const mark = (what: string) => {
      const t = performance.now();
      performance.measure(`kn:${what}`, { start: t0, end: t });
      t0 = t;
    };
    let q = detectTier();
    const forced = /[?&#]q=(low|medium|high)/.exec(location.href)?.[1] as QualityPreset | undefined;
    if (forced) q = forced;
    this.quality = q;
    this.dpr = Math.min(window.devicePixelRatio, QUALITY[q].dpr);
    initAssetLoaders(renderer);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = this.env.texture;
    mark('env');
    scene.environmentIntensity = 0.035;
    scene.background = new THREE.Color(0x05070c);
    scene.fog = new THREE.FogExp2(0x05070a, 0.016);
    scene.add(new THREE.HemisphereLight(0x7f93b8, 0x3a3630, 0.09));

    const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), QUALITY[q].aniso);
    this.matLib = createMaterialLibrary(aniso, false, q);
    mark('materials');
    const quiet = () => undefined;
    this.shell = buildSchoolShell(scene, {
      matLib: this.matLib,
      quality: q,
      maxAniso: aniso,
      elevator: { onDoorSlide: quiet, onMotorHum: quiet, onArrivalChime: quiet },
      basketball: { onBounce: quiet, onHit: quiet, onSwish: quiet },
      onBuilder: (gb) => {
        alignStairTextures(gb);
        clearGym(gb);
        splitMainBuilding(gb);
      },
      onBuilt: (gb) => {
        equalizeStairs(gb);
        // the numbers on the lockers need every door shut
        for (const l of gb.lockerUnits) l.lowerAjarRad = l.upperAjarRad = 0;
      },
    });
    const { gb, interactables, windows, elevator, restrooms } = this.shell;
    registerSchoolCulling(this.optimizer, scene, this.sky, this.shell, q, false);
    mark('shell');

    this.walker = new Walker(gb.col, gb.sur, (x, z, y) => {
      [x, z] = interactables.resolveDoorCollisions(x, z, y, RADIUS, EYE);
      [x, z] = windows.resolveCollisions(x, z, y, RADIUS, EYE);
      [x, z] = elevator.resolveCollisions(x, z, y, RADIUS, EYE);
      return restrooms.resolveCollisions(x, z, y, RADIUS, EYE);
    });

    this.board = makeNumberBoard();
    this.board.group.position.set(EAST.xm, F2 + 2.62, 1.455);
    this.board.group.rotation.y = Math.PI;
    scene.add(this.board.group);

    const b = this.walker.blockers;
    this.barriers = {
      bridge: makeBarrier(b, 'z', -1.1, 1.1, -32.35, F2, 1),
      eastDown: makeBarrier(b, 'x', EAST.xm + 0.1, EAST.x1, -2.75, F2, 1, true),
      westDown: makeBarrier(b, 'x', WEST.xm + 0.1, WEST.x1, -2.75, F2, 1, true),
      westUp: makeBarrier(b, 'x', WEST.x0, WEST.xm - 0.1, -2.75, F2, 1, true),
      spine: makeBarrier(b, 'x', -48.9, -46.7, -19.3, F2, 1),
      lobbyWest: makeBarrier(b, 'z', -1.4, 1.4, -26.2, F1, -1),
      foyerWest: makeBarrier(b, 'z', -1.4, 1.4, -8.6, F1, 1),
      foyerEast: makeBarrier(b, 'z', -1.4, 1.4, 8.6, F1, -1),
      eastUp: makeBarrier(b, 'x', EAST.x0, EAST.xm - 0.1, -2.75, F1, 1, true),
      mess: makeBarrier(b, 'z', -1.05, 1.05, -39.45, F1, 1),
      centralUp: makeBarrier(b, 'x', 1.7, 3.95, -2.75, F2, 1),
      centralDown: makeBarrier(b, 'x', 4.15, 6.4, -2.75, F2, 1),
    };
    this.barriers.spine.set(true);
    // at night the guard has locked the way out at the back and both side doors of the way to the sports hall
    for (const [x0, x1, z, h] of [[-1, 1, -21.35, 2.4], [35.75, 37.25, 1.85, 2.3], [35.75, 37.25, -1.85, 2.3]])
      scene.add(lockedDoors(b, x0, x1, z, F1, h, this.mats.doorWood));
    for (const k of Object.values(this.barriers)) scene.add(k.group);

    this.library = new Library(this.shell.zoneTargets.library!, b);
    mark('library');
    this.hall = new Hall(this.shell.zoneTargets.assemblyHall!, b, this.mats.doorWood);
    mark('hall');
    this.canteenChairs = this.shell.classroomFurn.group.getObjectByName('furn-leftwing-f1')!;
    this.canteen = new Canteen(this.canteenChairs, gb.studentChairs, b, this.mats.doorWood);
    mark('canteen');
    this.yard = new Yard(this.shell, scene, this.walker, this.night, this.canteen.south);
    mark('yard');
    this.gym = new Gym(this.shell, this.mats.court, b);
    mark('gym');
    scene.add(this.yard.group, this.yard.sky, this.gym.group);
    this.canteen.onLoad = (o) => this.night.patch(o);
    // nobody has left the screen and the stage lights on
    this.shell.assemblyHall?.setScreenOn(false);
    this.shell.assemblyHall?.setStageLightsOn(false);
    scene.add(this.library.group, this.hall.group, this.canteen.group);
    this.night.reset();
    this.nightMaterials();
    mark('nightMaterials');
    for (const m of this.shell.staticMeshes) {
      const { wing, floorBand } = m.userData.staticChunk as { wing: string; floorBand: number };
      this.parts.push({ mesh: m, part: wing, floor: floorBand });
    }
    // windows and the lift never move at night: a few meshes instead of six hundred
    const partOf = (c: THREE.Vector3) => {
      const f = Math.max(1, Math.min(3, Math.floor((c.y - 0.5) / STOREY) + 1));
      const part = Math.abs(c.x) > 35 || c.z < -8.5 ? (Math.abs(c.x) < 35 ? 'O' : c.x < 0 ? 'L' : 'R') : mainPart(c.x, THREE.MathUtils.clamp(c.z, -7.2, 7.2));
      return part === 'L' && f === 2 ? `${leftPart(c.x, c.x, c.z, c.z)}|2` : part === 'R' && f === 1 ? `${rightPart(c.x, c.z)}|1` : `${part}|${f}`;
    };
    for (const g of [windows.group, elevator.group])
      for (const { mesh, key } of bakeStatic(g, partOf)) {
        const [part, f] = key.split('|');
        this.parts.push({ mesh, part, floor: +f });
      }
    this.findShell();
    mark('bake+findShell');
    this.sortInner();
    mark('sortInner');
    this.doors = new DoorBatch(interactables.doorLeaves);
    scene.add(this.doors.group);
    mark('doors');
    this.loose = new Loose(scene, this.walker, REGIONS, F2, this.shell.staticMeshes, new Map(Object.entries(this.mats).map(([k, m]) => [m, k])), gb.col);
    mark('loose');
    scene.updateMatrixWorld(true);
    this.corridor = this.shell.corridorFurn.group.children.filter((g) => {
      const y = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()).y;
      return y > F2 && y < F3;
    });
    this.outside = this.shell.exterior.treeCells.map((c) => c.group);
    // at night no cars stand in the street: they cost more to draw than the whole corridor
    const cars = this.shell.streetYard.group.getObjectByName('sedan-glb-mockups');
    cars?.parent?.remove(cars);
    const lab = interactables.doorAt(7.1, F2, 1.6);
    if (lab) lab.open = true;
    // Ergash aka's room: open to the lobby, its old door to the ground-floor corridor shut and not to be passed
    const guardRoom = interactables.doorAt(-6, F1, 2.25);
    if (guardRoom) guardRoom.open = true;
    const guardBack = interactables.doorAt(-11.65, F1, 1.6);
    if (guardBack) guardBack.open = false;
    this.walker.blockers.push([-12.4, 1.45, -10.9, 1.8, F1, F1 + 2.2]);
    // its benches can be walked round, not through
    for (const x of [8.65, 10.6]) for (const z of [3.25, 5.65]) this.walker.blockers.push([x, z - 0.9, x + 0.78, z + 0.9, F2, F2 + 1]);
    this.walker.blockers.push([12.1, 1.7, 12.65, 7.2, F2, F2 + 2.2]);
    this.roomGroups = [this.shell.classroomFurn.group, this.shell.teacherBoards.group, this.shell.computerLabs.group, this.shell.restrooms.group];
    mark('rest');
  }

  /** Which pieces have a face on the outside of the front: judged once, triangle by triangle. */
  private findShell() {
    const v = new THREE.Vector3();
    for (const { mesh, part } of this.parts) {
      if (part === 'G' || part === 'W') {
        this.shellParts.add(mesh);
        continue;
      }
      const { mats } = this;
      const g = (mesh as THREE.Mesh).geometry;
      if ((mesh as THREE.Mesh).material === mats.glass || (mesh as THREE.Mesh).material === mats.blueGlass) {
        this.shellParts.add(mesh);
        continue;
      }
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const left = part[0] === 'L';
      const right = part[0] === 'R';
      for (let i = 0; i < pos.count; i += 3) {
        const k = g.index ? g.index.getX(i) : i;
        v.fromBufferAttribute(pos, k);
        const nx = nor.getX(k);
        const nz = nor.getZ(k);
        const seen = left ? (nx > 0.5 && v.x > -40.35) || (nz > 0.5 && v.z > 8.8) || v.y > 8.6 : right ? (nx < -0.5 && v.x < 40.35) || (nz > 0.5 && v.z > 8.8) || v.y > 8.7 : (nz > 0.5 && v.z > 7.42) || (nx < -0.5 && v.x < -32.95) || v.y > 11.2;
        if (seen) {
          this.shellParts.add(mesh);
          break;
        }
      }
    }
  }

  get mats(): Record<string, THREE.MeshStandardMaterial> {
    return this.matLib.mats as unknown as Record<string, THREE.MeshStandardMaterial>;
  }

  private nightMaterials() {
    const mats = this.matLib.mats as Record<string, THREE.MeshStandardMaterial>;
    const lamps = new Set<THREE.Material>([mats.lamp, mats.lampWarm]);
    // the ceiling panels have a material of their own
    this.shell.archDetails.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.emissive && m.emissive.getHex() === 0xfff3dc) lamps.add(m);
    });
    mats.infoScreen.emissiveIntensity = 0;
    mats.smartBoard.emissiveIntensity = 0;
    mats.bigScreen.emissiveIntensity = 0;
    mats.menu.emissiveIntensity = 0;
    mats.exitSign.emissiveIntensity = 0.8;
    // the night stands behind every window
    for (const k of ['glass', 'blueGlass']) {
      const g = mats[k];
      if (!g?.isMeshStandardMaterial) continue;
      g.color.setHex(0x070b12);
      g.roughness = 0.12;
      if (g.transparent) g.opacity = 0.72;
    }
    // nothing is seen through the narrow door panes at night, so closed rooms need not be drawn
    this.shell.interactables.eachMaterial((m) => {
      if (m.transparent && m !== mats.glass && (m as THREE.MeshPhysicalMaterial).roughness === 0.42) {
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        (m as THREE.MeshPhysicalMaterial).color.setHex(0x10151c);
      }
      const s = m as THREE.MeshStandardMaterial;
      if (s.emissiveMap) s.emissiveIntensity = 0.02;
    });
    // glass that bends light would have the whole school drawn twice
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (!m?.transmission) return;
      m.transmission = 0;
      m.transparent = true;
      m.opacity = 0.3;
      m.depthWrite = false;
    });
    this.night.patch(this.scene, lamps, new Set([mats.glass, mats.blueGlass]));
    // the school's exit signs point every which way: tonight they show a door and no arrow, only the story's signs show the way
    const door = exitWithoutArrow();
    mats.exitSign.map = mats.exitSign.emissiveMap = door;
    mats.exitSign.needsUpdate = true;
    // and the little running figures with an arrow over the fire cabinets go
    this.shell.corridorFurn.group.traverse((o) => {
      const p = ((o as THREE.Mesh).geometry as THREE.PlaneGeometry | undefined)?.parameters;
      if ((o as THREE.InstancedMesh).isInstancedMesh && p && p.width === 0.32 && p.height === 0.16) o.visible = false;
    });
  }

  async load(onProgress: (ratio: number) => void): Promise<void> {
    await this.matLib.preloadAll(this.renderer, (a, b) => onProgress(b ? a / b : 1));
  }

  /** Whether tonight's way leads down the rear stairs. */
  setCanteen(open: boolean): void {
    this.canteenOpen = open;
    this.barriers.spine.set(!open);
    this.barriers.lobbyWest.set(open);
    this.night.setRoom(REAR, open ? 1 : 0);
  }

  /** Whether tonight's way leads through the front yard. */
  setYard(open: boolean): void {
    this.yardOpen = open;
    this.barriers.foyerWest.set(open);
    this.barriers.foyerEast.set(open);
    this.barriers.mess.set(open);
    if (open) this.barriers.lobbyWest.set(true);
    this.yard.setSide(open);
    const { interactables } = this.shell;
    for (const x of [-0.78, 0.78]) for (const z of [7.34, 5.66]) {
      const d = interactables.doorAt(x, F1, z);
      if (d) d.open = open;
    }
  }

  /** Whether tonight's way leads through the sports hall. Call after `setYard`. */
  setGym(open: boolean): void {
    this.gymOpen = open;
    this.barriers.eastUp.set(open);
    if (open) this.barriers.foyerWest.set(true);
    const d = this.shell.interactables.doorAt(48.85, F1, 1.7);
    if (d) d.open = open;
  }

  /** Outside, under the sky. */
  isOutside(p: THREE.Vector3): boolean {
    return (p.z > 7.4 && !(Math.abs(p.x) > 40.3 && Math.abs(p.x) < 65.8 && p.z < 8.8)) || (p.x < -33.2 && p.x > -40 && p.z > 1.9);
  }

  /** Doors, coolers and moving parts. */
  update(dt: number, camera: THREE.PerspectiveCamera, p: THREE.Vector3, yaw: number) {
    this.matLib.tickTextureUploads(this.renderer);
    // busy = true: doors don't open by themselves, at night the rooms are locked
    this.shell.interactables.update(dt, p.x, p.y, p.z, yaw, false, camera, true);
    this.shell.corridorFurn.update(dt);
    this.yard.update(dt, camera.position);
  }

  cull(camera: THREE.PerspectiveCamera, p: THREE.Vector3, dt: number) {
    const s = this.shell;
    if (SHOW_ALL) return this.showAll(camera, p, dt);
    // Nothing is hidden by where the camera looks (that left holes in floors and walls): every frame starts with
    // everything shown, and the rules below hide only what can't be seen from where the player stands tonight.
    this.showEverything();
    this.doors.update();
    const inside = Math.abs(p.x) < 33.2 && p.z < 7.4 && p.z > -7.6;
    for (const o of this.outside) o.visible = !inside || (Math.abs(p.x) < 13 && p.y < F2 - 1);
    for (const d of this.doors.meshes) d.mesh.visible = true;
    const out = this.isOutside(p);
    this.yard.group.visible = this.yard.sky.visible = out || (this.yardOpen && p.y < F2 - 1 && (Math.abs(p.x) < 9 || p.x < -33));
    this.glazing(out);
    camera.layers.set(0);
    if (!out) camera.layers.enable(INNER);
    if (!out || (Math.abs(p.x) < 9 && p.z < 26)) camera.layers.enable(LOBBY);
    if (out) return this.cullYard(p);
    if (this.yardOpen && p.y < F2 - 1) for (const c of this.shell.exterior.treeCells) if (c.box.distanceToPoint(p) > 45) c.group.visible = false;
    if (!inside) {
      this.canteen.group.visible = false;
      if (p.x < 0 && p.y > F2 - 1) this.cullLeft(p);
      else if (p.x < 0 && p.z > -36 && p.z < 9.5) this.cullCanteen(p);
      else if (p.x > 0) this.cullGym(p);
      if (p.x < 0) this.gym.group.visible = false;
      return;
    }
    const f = Math.max(1, Math.min(3, Math.floor((p.y - F1 + 0.3) / STOREY) + 1));
    const room = s.gb.rooms.some((r) => r.f === f && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && Math.abs(p.z) > 1.7);
    const roomsShut = !room && this.openRoom === null;
    const lab = f === 2 && roomsShut && p.x > -1 && p.x < 15;
    const inLab = f === 2 && p.x > 6.1 && p.x < 12.7 && p.z > 1.6;
    const inShaft = Math.abs(p.x) > 26.9 && p.z < -1.7;
    // The walls round the open lobby and the front hall of the ground floor count as rooms: from the lobby, its
    // stairs and the balcony over it they are in sight on every floor, and on the ground floor they are the hall itself.
    const atrium = Math.abs(p.x) < 16;
    for (const c of this.parts) {
      let hide = false;
      if (c.part === 'MR') hide = !atrium && !(f === 1 && c.floor === 1) && ((roomsShut && !lab) || ((lab || inLab) && c.floor !== 2));
      else if (c.part === 'MW') hide = p.x > (c.floor === f ? 40 : -18);
      else if (c.part === 'ME') hide = p.x < (c.floor === f ? -40 : 18);
      // other floors are seen through the open lobby, and from the stairs
      else if (c.part === 'MC') hide = c.floor < 4 && c.floor !== f && (inShaft ? Math.abs(c.floor - f) > 1 : Math.abs(p.x) > 9);
      else if (c.part === 'LH') hide = f !== 2 || p.z < -2.5;
      else if (c.part === 'LL' || c.part === 'LZ' || c.part === 'LX') hide = true;
      else if (c.part === 'L') hide = p.x > -20;
      else if (c.part[0] === 'R') hide = p.x < 20 || c.part === 'RR' || (c.part !== 'R' && f !== 1);
      else if (c.part === 'O') hide = Math.abs(p.x) > 13;
      if (hide) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = d.wing < 0 ? p.x < -20 : d.wing > 0 ? p.x > 20 : d.floor === f || Math.abs(p.x) < 9 || inShaft;
    // you look for what is different here: nothing may vanish with distance
    if (f === 2) for (const g of this.corridor) g.visible = true;
    // from the corridor the rooms behind closed doors are not drawn at all
    if (roomsShut && !lab) for (const g of this.roomGroups) g.visible = false;
    if (lab || inLab) this.onlyLab();
    // through the open door of the way to the canteen
    this.canteen.group.visible = f === 1 && p.x < -20;
    if (this.canteen.group.visible) this.onlyCanteenChairs();
    this.library.group.visible = false;
    this.hall.group.visible = p.x < -20;
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = false;
    this.gym.group.visible = s.zoneTargets.basketball!.visible = f === 1 && p.x > 20;
    s.zoneTargets.streetYard!.visible = Math.abs(p.x) < 9 && p.y < F2 - 1;
  }

  /**
   * Everything of the school is drawn, wherever the camera is: hiding parts by where the player looks
   * kept leaving holes in the floor and walls. Only the rooms that tonight's story replaces stay hidden.
   */
  private showAll(camera: THREE.PerspectiveCamera, p: THREE.Vector3, dt: number) {
    const s = this.shell;
    // fly = true: the school's own hiding keeps everything but what is off the screen
    this.optimizer.updateFrameCulling(camera, p.x, p.y, p.z, true, this.quality, s.zoneTargets, s.interactables, dt, s.gb.rooms, false, 1.4);
    this.doors.update();
    for (const c of this.parts) c.mesh.visible = true;
    for (const o of this.outside) o.visible = true;
    for (const d of this.doors.meshes) d.mesh.visible = true;
    for (const g of [...this.roomGroups, ...this.corridor]) g.visible = true;
    for (const c of s.exterior.treeCells) c.group.visible = true;
    const out = this.isOutside(p);
    this.glazing(out);
    camera.layers.set(0);
    camera.layers.enable(INNER);
    camera.layers.enable(LOBBY);
    s.corridorFurn.group.visible = s.archDetails.group.visible = true;
    this.yard.group.visible = this.yard.sky.visible = true;
    this.canteen.group.visible = this.library.group.visible = this.hall.group.visible = this.gym.group.visible = true;
    // these two are built again, as they are tonight, by the story
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = false;
    s.zoneTargets.basketball!.visible = s.zoneTargets.streetYard!.visible = true;
  }

  private showEverything() {
    const s = this.shell;
    for (const c of this.parts) c.mesh.visible = true;
    for (const c of s.exterior.treeCells) c.group.visible = true;
    for (const g of this.roomGroups) {
      g.visible = true;
      for (const c of g.children) c.visible = true;
    }
    s.corridorFurn.group.visible = s.archDetails.group.visible = true;
    if (s.zoneTargets.elevator) s.zoneTargets.elevator.visible = true;
  }

  /** From outside a dark window shows the night, not the empty shell behind it. */
  private glazing(out: boolean) {
    const k = out ? 0.965 : 0.72;
    for (const g of [this.mats.glass, this.mats.blueGlass] as THREE.MeshStandardMaterial[]) if (g?.transparent) g.opacity = k;
  }

  /** Small things indoors get a layer of their own: nobody in the yard can see them. */
  private sortInner() {
    const skip = new Set<THREE.Object3D>(this.parts.map((c) => c.mesh));
    for (const g of [this.yard.group, this.yard.sky, this.shell.streetYard.group, ...this.shell.exterior.treeCells.map((c) => c.group)]) g.traverse((o) => skip.add(o));
    const at = new THREE.Sphere();
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || skip.has(m)) return;
      const q = m as THREE.InstancedMesh;
      if (q.isInstancedMesh) {
        if (!q.count) return;
        q.computeBoundingSphere();
        at.copy(q.boundingSphere!);
      } else {
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        at.copy(m.geometry.boundingSphere!);
      }
      at.applyMatrix4(m.matrixWorld);
      const { x, y, z } = at.center;
      if (at.radius > 9 || y > 11 || Math.abs(x) > 72) return;
      if (Math.abs(x) < 9 && y < F2 - 0.6 && z > -7.4 && z < 7.2) m.layers.set(LOBBY);
      else if ((Math.abs(x) < 32.8 && z > -7.4 && z < 7.1) || (Math.abs(x) > 40.6 && z < 8.6 && z > -36) || (Math.abs(x) >= 32.8 && z < 1.6 && z > -2)) m.layers.set(INNER);
    });
  }

  /** In the front yard: the outer walls, and what can be seen through the open doors. */
  private cullYard(p: THREE.Vector3) {
    const s = this.shell;
    const porch = Math.abs(p.x) < 9 && p.z < 26;
    const nook = p.x < -28 && p.z < 16;
    for (const c of this.parts) {
      const see = this.shellParts.has(c.mesh) || (porch && (c.part === 'MA' || c.part === 'MR') && c.floor === 1) || (nook && c.part === 'L' && c.floor === 1);
      if (!see) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = porch && d.floor === 1 && d.wing === 0;
    this.gym.group.visible = false;
    for (const c of s.exterior.treeCells) if (c.box.distanceToPoint(p) > 62) c.group.visible = false;
    for (const g of [...this.roomGroups, ...this.corridor]) g.visible = false;
    s.corridorFurn.group.visible = porch;
    s.archDetails.group.visible = porch;
    this.library.group.visible = this.hall.group.visible = false;
    this.canteen.group.visible = nook;
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = s.zoneTargets.basketball!.visible = false;
    s.zoneTargets.streetYard!.visible = true;
  }

  private onlyLab() {
    for (const g of this.roomGroups) {
      g.visible = g === this.shell.teacherBoards.group;
      if (g.visible) for (const c of g.children) c.visible = c.name === 'teacher_room-204';
    }
  }

  private onlyCanteenChairs() {
    for (const g of this.roomGroups) g.visible = false;
    const all = this.shell.classroomFurn.group;
    all.visible = true;
    for (const c of all.children) c.visible = c === this.canteenChairs;
  }

  /** The canteen, the way back to the main building and the rear stairs. */
  private cullCanteen(p: THREE.Vector3) {
    const s = this.shell;
    const row = Math.abs(p.z) < 2.6 || p.x > -40.5;
    const stairs = p.x > -48 && p.z < -28;
    for (const c of this.parts) {
      let hide = true;
      if (c.part === 'L') hide = c.floor !== 1 && !(stairs && c.floor === 3);
      else if (c.part === 'LH' || c.part === 'G') hide = false;
      else if (c.part === 'MW' || c.part === 'MC' || c.part === 'MA' || c.part === 'ME') hide = c.floor !== 1 || !row;
      if (hide) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = d.floor === 1 && row && d.wing === 0;
    for (const o of this.outside) o.visible = false;
    for (const g of this.corridor) g.visible = false;
    this.library.group.visible = this.hall.group.visible = false;
    this.canteen.group.visible = true;
    this.onlyCanteenChairs();
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = s.zoneTargets.basketball!.visible = s.zoneTargets.streetYard!.visible = false;
  }

  /** The way to the sports hall, the chess room and the hall. */
  private cullGym(p: THREE.Vector3) {
    const s = this.shell;
    const row = Math.abs(p.z) < 2.6;
    for (const c of this.parts) {
      let hide = true;
      if (c.part === 'RW' || c.part === 'RH' || c.part === 'R' || c.part === 'G') hide = false;
      else if (c.part === 'RC') hide = p.x > 52.3 || p.x < 41;
      else if (c.part === 'MW' || c.part === 'MC' || c.part === 'MA' || c.part === 'ME') hide = c.floor !== 1 || !row;
      if (hide) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = d.floor === 1 && (d.wing > 0 || (d.wing === 0 && row));
    for (const o of this.outside) o.visible = false;
    for (const g of [...this.corridor, ...this.roomGroups]) g.visible = false;
    if (p.x > 41 && p.x < 52.3) {
      const all = s.classroomFurn.group;
      all.visible = true;
      for (const c of all.children) c.visible = c.name === 'furn-rightwing-f1';
    }
    this.library.group.visible = this.hall.group.visible = false;
    this.gym.group.visible = s.zoneTargets.basketball!.visible = true;
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = s.zoneTargets.streetYard!.visible = false;
  }

  /** In the left block: its own way and the library, and the long corridor only while you look down it. */
  private cullLeft(p: THREE.Vector3) {
    const s = this.shell;
    const row = Math.abs(p.z) < 2.2;
    const inRoom = p.x < -49;
    const inHall = inRoom && p.z > -11.95;
    const hall = inHall || (this.hallOpen && p.z > -4 && p.z < 4);
    // down the rear stairs one looks into the canteen
    const rear = this.canteenOpen && p.x > -46.9 && p.z < -30.6;
    const near = (inRoom && !inHall) || (this.libraryOpen && p.x < -45.5 && p.z < -7);
    for (const c of this.parts) {
      let hide = c.floor !== 2;
      if (c.part === 'LH' || (c.part === 'L' && c.floor === 3)) hide = false;
      else if (c.part === 'LL') hide = !near && !inHall;
      else if (c.part === 'LZ') hide = !hall;
      else if (c.part === 'G') hide = false;
      else if (c.part === 'L' && c.floor === 1) hide = !rear;
      // the end wall of the main building, seen through the windows of the bridge
      else if (c.part === 'MW' && row && p.x > -41) hide = false;
      else if (c.part === 'MA' || c.part === 'MC' || c.part === 'MW' || c.part === 'ME') hide ||= !row;
      else if (c.part !== 'G') hide = true;
      if (hide) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = d.wing < 0 ? d.floor === 2 : d.wing === 0 && d.floor === 2 && row;
    for (const o of this.outside) o.visible = false;
    for (const g of this.corridor) g.visible = row;
    this.hall.group.visible = hall || row;
    if (!inRoom) for (const g of this.roomGroups) g.visible = false;
    this.canteen.group.visible = rear;
    if (rear) this.onlyCanteenChairs();
    s.zoneTargets.library!.visible = near;
    s.zoneTargets.assemblyHall!.visible = hall;
    this.library.group.visible = near;
    s.zoneTargets.basketball!.visible = s.zoneTargets.streetYard!.visible = false;
  }

  dispose() {
    this.shell.disposables.forEach((d) => d.dispose());
    this.shell.interactables.dispose();
    this.matLib.dispose();
    this.env.dispose();
  }
}

/** A green exit sign with a figure walking into a door, and no arrow. */
function exitWithoutArrow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 288;
  c.height = 104;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f9d52';
  g.fillRect(0, 0, 288, 104);
  g.fillStyle = '#f4fff6';
  g.strokeStyle = '#f4fff6';
  // the door
  g.lineWidth = 8;
  g.strokeRect(170, 14, 64, 78);
  g.fillRect(170, 86, 64, 6);
  // the figure walking into it
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(120, 24, 10, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(116, 38);
  g.lineTo(108, 62);
  g.lineTo(122, 88);
  g.moveTo(108, 62);
  g.lineTo(92, 86);
  g.moveTo(114, 44);
  g.lineTo(134, 56);
  g.moveTo(114, 44);
  g.lineTo(96, 58);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
