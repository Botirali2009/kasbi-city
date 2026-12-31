import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initAssetLoaders } from '../../engine/assetLoaders';
import { F1, F2, F3 } from './levels';
import { detectTier } from '../../engine/deviceTier';
import { createMaterialLibrary, type MaterialLibrary } from '../../engine/materials';
import { SceneOptimizer } from '../../engine/optimizer';
import { buildSchoolShell, registerSchoolCulling, type SchoolShell } from '../../engine/schoolShell';
import type { QualityPreset } from '../../types/scene';
import { makeBarrier, makeNumberBoard, type Barrier, type NumberBoard } from './dressing';
import { bakeStatic, DoorBatch } from './batch';
import { Loose } from './loose';
import { Hall } from './hall';
import { Canteen } from './canteen';
import { Library } from './library';
import { NightLight, REAR } from './night';
import { REGIONS } from './regions';
import { alignStairTextures, EAST, equalizeStairs, leftPart, mainPart, splitMainBuilding, STOREY, WEST } from './shaft';
import { type Blocker, EYE, RADIUS, Walker } from './walker';

export { F1, F2, F3 };

const QUALITY: Record<QualityPreset, { dpr: number; aniso: number }> = {
  low: { dpr: 1, aniso: 2 },
  medium: { dpr: 1.25, aniso: 4 },
  high: { dpr: 1.5, aniso: 8 },
};

/** The real school at night, without the town, traffic, pupils or the open game's rules. */
export class NightSchool {
  readonly quality: QualityPreset;
  readonly dpr: number;
  readonly night = new NightLight();
  readonly shell: SchoolShell;
  readonly walker: Walker;
  readonly board: NumberBoard;
  readonly barriers: Record<'bridge' | 'westDown' | 'westUp' | 'spine' | 'eastDown' | 'centralUp' | 'centralDown' | 'lobbyWest', Barrier>;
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
  private canteenChairs: THREE.Object3D;
  private outside: THREE.Object3D[] = [];
  private roomGroups: THREE.Object3D[] = [];
  /** Furniture of the story's corridor. */
  private corridor: THREE.Object3D[] = [];
  /** A room that can be looked into (its door is open); others are not drawn. */
  openRoom: number | null = null;

  constructor(
    private renderer: THREE.WebGLRenderer,
    readonly scene: THREE.Scene,
  ) {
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
    scene.environmentIntensity = 0.035;
    scene.background = new THREE.Color(0x05070c);
    scene.fog = new THREE.FogExp2(0x05070a, 0.016);
    scene.add(new THREE.HemisphereLight(0x7f93b8, 0x3a3630, 0.09));

    const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), QUALITY[q].aniso);
    this.matLib = createMaterialLibrary(aniso, false, q);
    const quiet = () => undefined;
    this.shell = buildSchoolShell(scene, {
      matLib: this.matLib,
      quality: q,
      maxAniso: aniso,
      elevator: { onDoorSlide: quiet, onMotorHum: quiet, onArrivalChime: quiet },
      basketball: { onBounce: quiet, onHit: quiet, onSwish: quiet },
      onBuilder: (gb) => {
        alignStairTextures(gb);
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
      eastDown: makeBarrier(b, 'x', EAST.xm + 0.1, EAST.x1, -2.75, F2, 1),
      westDown: makeBarrier(b, 'x', WEST.xm + 0.1, WEST.x1, -2.75, F2, 1),
      westUp: makeBarrier(b, 'x', WEST.x0, WEST.xm - 0.1, -2.75, F2, 1),
      spine: makeBarrier(b, 'x', -48.9, -46.7, -19.3, F2, 1),
      lobbyWest: makeBarrier(b, 'z', -1.4, 1.4, -26.2, F1, -1),
      centralUp: makeBarrier(b, 'x', 1.7, 3.95, -2.75, F2, 1),
      centralDown: makeBarrier(b, 'x', 4.15, 6.4, -2.75, F2, 1),
    };
    this.barriers.spine.set(true);
    for (const k of Object.values(this.barriers)) scene.add(k.group);

    this.library = new Library(this.shell.zoneTargets.library!, b);
    this.hall = new Hall(this.shell.zoneTargets.assemblyHall!, b, this.mats.doorWood);
    this.canteenChairs = this.shell.classroomFurn.group.getObjectByName('furn-leftwing-f1')!;
    this.canteen = new Canteen(this.canteenChairs, gb.studentChairs, b, this.mats.doorWood);
    this.canteen.onLoad = (o) => this.night.patch(o);
    // nobody has left the screen and the stage lights on
    this.shell.assemblyHall?.setScreenOn(false);
    this.shell.assemblyHall?.setStageLightsOn(false);
    scene.add(this.library.group, this.hall.group, this.canteen.group);
    this.night.reset();
    this.nightMaterials();
    for (const m of this.shell.staticMeshes) {
      const { wing, floorBand } = m.userData.staticChunk as { wing: string; floorBand: number };
      this.parts.push({ mesh: m, part: wing, floor: floorBand });
    }
    // windows and the lift never move at night: a few meshes instead of six hundred
    const partOf = (c: THREE.Vector3) => {
      const f = Math.max(1, Math.min(3, Math.floor((c.y - 0.5) / STOREY) + 1));
      const part = Math.abs(c.x) > 35 || c.z < -8.5 ? (Math.abs(c.x) < 35 ? 'O' : c.x < 0 ? 'L' : 'R') : mainPart(c.x, THREE.MathUtils.clamp(c.z, -7.2, 7.2));
      return part === 'L' && f === 2 ? `${leftPart(c.x, c.x, c.z, c.z)}|2` : `${part}|${f}`;
    };
    for (const g of [windows.group, elevator.group])
      for (const { mesh, key } of bakeStatic(g, partOf)) {
        const [part, f] = key.split('|');
        this.parts.push({ mesh, part, floor: +f });
      }
    this.doors = new DoorBatch(interactables.doorLeaves);
    scene.add(this.doors.group);
    this.loose = new Loose(scene, this.walker, REGIONS, F2, this.shell.staticMeshes, new Map(Object.entries(this.mats).map(([k, m]) => [m, k])), gb.col);
    scene.updateMatrixWorld(true);
    this.corridor = this.shell.corridorFurn.group.children.filter((g) => {
      const y = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()).y;
      return y > F2 && y < F3;
    });
    this.outside = this.shell.exterior.treeCells.map((c) => c.group);
    this.roomGroups = [this.shell.classroomFurn.group, this.shell.teacherBoards.group, this.shell.computerLabs.group, this.shell.restrooms.group];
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
    this.night.patch(this.scene, lamps);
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

  /** Doors, coolers and moving parts. */
  update(dt: number, camera: THREE.PerspectiveCamera, p: THREE.Vector3, yaw: number) {
    this.matLib.tickTextureUploads(this.renderer);
    // busy = true: doors don't open by themselves, at night the rooms are locked
    this.shell.interactables.update(dt, p.x, p.y, p.z, yaw, false, camera, true);
    this.shell.corridorFurn.update(dt);
  }

  cull(camera: THREE.PerspectiveCamera, p: THREE.Vector3, dt: number) {
    const s = this.shell;
    this.optimizer.updateFrameCulling(camera, p.x, p.y, p.z, false, this.quality, s.zoneTargets, s.interactables, dt, s.gb.rooms, false, 1);
    this.doors.update();
    const inside = Math.abs(p.x) < 33.2 && p.z < 7.4 && p.z > -7.6;
    for (const o of this.outside) o.visible = !inside || (Math.abs(p.x) < 13 && p.y < F2 - 1);
    for (const d of this.doors.meshes) d.mesh.visible = true;
    if (!inside) {
      this.canteen.group.visible = false;
      if (p.x < 0 && p.y > F2 - 1) this.cullLeft(p);
      else if (p.x < 0 && p.z > -36 && p.z < 9.5) this.cullCanteen(p);
      return;
    }
    const f = Math.max(1, Math.min(3, Math.floor((p.y - F1 + 0.3) / STOREY) + 1));
    const room = s.gb.rooms.some((r) => r.f === f && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && Math.abs(p.z) > 1.7);
    const roomsShut = !room && this.openRoom === null;
    const inShaft = Math.abs(p.x) > 26.9 && p.z < -1.7;
    for (const c of this.parts) {
      let hide = false;
      if (c.part === 'MR') hide = roomsShut;
      else if (c.part === 'MW') hide = p.x > (c.floor === f ? 40 : -18);
      else if (c.part === 'ME') hide = p.x < (c.floor === f ? -40 : 18);
      // other floors are seen through the open lobby, and from the stairs
      else if (c.part === 'MC') hide = c.floor < 4 && c.floor !== f && (inShaft ? Math.abs(c.floor - f) > 1 : Math.abs(p.x) > 9);
      else if (c.part === 'LH') hide = f !== 2 || p.z < -2.5;
      else if (c.part === 'LL' || c.part === 'LZ' || c.part === 'LX') hide = true;
      else if (c.part === 'L') hide = p.x > -20;
      else if (c.part === 'R') hide = p.x < 20;
      else if (c.part === 'O') hide = Math.abs(p.x) > 13;
      if (hide) c.mesh.visible = false;
      else if (c.mesh.userData.baked) c.mesh.visible = true;
    }
    for (const d of this.doors.meshes) d.mesh.visible = d.wing < 0 ? p.x < -20 : d.wing > 0 ? p.x > 20 : d.floor === f || Math.abs(p.x) < 9 || inShaft;
    // you look for what is different here: nothing may vanish with distance
    if (f === 2) for (const g of this.corridor) g.visible = true;
    // from the corridor the rooms behind closed doors are not drawn at all
    if (roomsShut) for (const g of this.roomGroups) g.visible = false;
    // through the open door of the way to the canteen
    this.canteen.group.visible = f === 1 && p.x < -20;
    if (this.canteen.group.visible) this.onlyCanteenChairs();
    this.library.group.visible = false;
    this.hall.group.visible = p.x < -20;
    s.zoneTargets.library!.visible = s.zoneTargets.assemblyHall!.visible = s.zoneTargets.basketball!.visible = false;
    s.zoneTargets.streetYard!.visible = Math.abs(p.x) < 9 && p.y < F2 - 1;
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
