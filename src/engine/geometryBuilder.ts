import * as THREE from 'three';
import { REAR_WC, within } from './constants';
import type { RoomInfo, RoomKind } from '../types/scene';

export interface BoxFaceMap {
  px?: string | null;
  nx?: string | null;
  py?: string | null;
  ny?: string | null;
  pz?: string | null;
  nz?: string | null;
  d?: string | null;
}

export interface WallOpening {
  a: number;
  b: number;
  y0: number;
  y1: number;
  k: 'w' | 'bw' | 'd'; // w = regular window, bw = blue reflective curtain glass, d = door
  leaf?: number;
  hinge?: 'a' | 'b';
  genderAccess?: 'boy' | 'girl';
  doorLabel?: string;
}

export interface WallSpec {
  ax: 'x' | 'z';
  c: number;
  t?: number;
  a0: number;
  a1: number;
  y0: number;
  y1: number;
  yb?: number;
  mn: string;
  mp: string;
  md?: string;
  ops?: WallOpening[];
  col?: boolean;
}

export interface PlateQuad {
  id: number | string;
  v: [number[], number[], number[], number[]];
  n: [number, number, number];
}

interface GeomBuf {
  p: number[];
  n: number[];
  u: number[];
  i: number[];
}

export interface InteractiveDoorSpec {
  ax: 'x' | 'z';
  c: number;
  h: number;
  a: number;
  b: number;
  y0: number;
  y1: number;
  leaf: number;
  hinge: 'a' | 'b';
  style?: 'wood' | 'glass' | 'entranceGlass';
  label?: string;
  genderAccess?: 'boy' | 'girl';
}

export interface WaterCoolerSpec {
  x: number;
  y: number;
  z: number;
  spoutX: number;
  spoutY: number;
  spoutZ: number;
  jugX: number;
  jugY: number;
  jugZ: number;
  faceDirZ: number;
}

export interface PcStationSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  screenX: number;
  screenY: number;
  screenZ: number;
  nx: number;
  nz: number;
  screenW: number;
  screenH: number;
  label: string;
}

export interface PcWorkstationVisualSpec {
  sx: number;
  sz: number;
  deskTopY: number;
  floorY: number;
  nx: number;
  nz: number;
  screenW: number;
  screenH: number;
  withTower: boolean;
  towerOnDesk: boolean;
  compact: boolean;
}

export interface StudentDeskSpec {
  x: number;
  y: number;
  z: number;
  /** Direction the seated students face: local +X = forward toward teacher */
  yaw: number;
  accentHex: number;
  seed: number;
}

export interface StudentChairSpec {
  x: number;
  y: number;
  z: number;
  /** Direction the seated person faces */
  yaw: number;
  colorHex: number;
  scale: number;
}

export interface TeacherStationSpec {
  x: number;
  y: number;
  z: number;
  /** Direction teacher faces when seated (toward students) */
  yaw: number;
  seed: number;
}

export interface SmartBoardSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  w: number;
  h: number;
  label: string;
  subject: 'math' | 'physics' | 'chemistry' | 'biology' | 'informatics' | 'robotics' | 'ielts' | 'general';
}

export interface LiveClockSpec {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  radius: number;
}

export interface LockerUnitSpec {
  x: number;
  y: number;
  z: number;
  faceDirZ: number;
  doorHex: number;
  badgeHex: number;
  upperAjarRad: number;
  lowerAjarRad: number;
}

export interface CorridorBinSpec {
  x: number;
  y: number;
  z: number;
  faceDirZ: number;
}

export interface CoatRackSpec {
  x0: number;
  x1: number;
  wallZ: number;
  y: number;
  faceDirZ: number;
}

export interface CctvCameraSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface FireCabinetSpec {
  x: number;
  y: number;
  z: number;
  faceDirZ: number;
}

export interface RestroomFixtureSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface RestroomExtraSpec {
  kind: 'dryer' | 'soap' | 'towel' | 'bin' | 'vent' | 'stallLatch';
  x: number;
  y: number;
  z: number;
  yaw: number;
  occupied?: boolean;
}

export interface RestroomStallSpec {
  id: string;
  ax: 'x' | 'z';
  c: number;
  a: number;
  b: number;
  y0: number;
  y1: number;
  openSign: number;
  colorMat: 'lockerBlue' | 'accentWarm';
  occupied: boolean;
  roomKind: 'toiletBoys' | 'toiletGirls';
  bounds: [number, number, number, number];
  toiletAimX: number;
  toiletAimY: number;
  toiletAimZ: number;
  latchOffsetAlongDoor: number;
  latchY: number;
}

export interface IndoorFlagSpec {
  x: number;
  y: number;
  z: number;
  mat: string;
  yaw: number;
}

export interface WindowOpeningSpec {
  ax: 'x' | 'z';
  c: number;
  h: number;
  a: number;
  b: number;
  y0: number;
  y1: number;
  floorY: number;
  /** Direction (+1 or -1) along the wall normal pointing toward the interior side */
  inwardDir: number;
}

export interface OpenableWindowSpec {
  id: string;
  ax: 'x' | 'z';
  c: number;
  h: number;
  /** Bounds of the openable lower bay pane */
  paneA: number;
  paneB: number;
  y0: number;
  y1: number;
  floorY: number;
  inwardDir: number;
  hinge: 'a' | 'b';
}

export interface RoomBinSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface LibraryZoneSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floorY: number;
  topY: number;
}

export interface AssemblyHallZoneSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floorY: number;
  topY: number;
  stageY: number;
  stageZ0: number;
  stageZ1: number;
  screenX: number;
  screenY: number;
  screenZ: number;
  screenW: number;
  screenH: number;
  panelX: number;
  panelY: number;
  panelZ: number;
}

/** x0,z0,x1,z1,y0,y1 and, for a box turned about its own centre, the angle: world = (u cos - v sin, u sin + v cos). */
export type CollisionBox = [number, number, number, number, number, number, number?];

/** A point (or, with `turnOnly`, a direction) in the straight frame of a collision box. */
export function intoBox(c: CollisionBox, x: number, z: number, turnOnly = false): [number, number] {
  const a = c[6];
  if (!a) return [x, z];
  const cx = turnOnly ? 0 : (c[0] + c[2]) / 2;
  const cz = turnOnly ? 0 : (c[1] + c[3]) / 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [cx + (x - cx) * cos + (z - cz) * sin, cz - (x - cx) * sin + (z - cz) * cos];
}

/** The way back from intoBox. */
export function outOfBox(c: CollisionBox, x: number, z: number): [number, number] {
  const a = c[6];
  if (!a) return [x, z];
  const cx = (c[0] + c[2]) / 2;
  const cz = (c[1] + c[3]) / 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [cx + (x - cx) * cos - (z - cz) * sin, cz + (x - cx) * sin + (z - cz) * cos];
}
export type SurfaceEntry =
  | [number, number, number, number, number]
  | [number, number, number, number, number, number]
  | [number, number, number, number, number, number, 'x'];

const NON_SHADOW_CASTERS = new Set([
  'glass',
  'blueGlass',
  'glassBalustrade',
  'waterBlue',
  'grass',
  'paving',
  'pavingRed',
  'asphalt',
  'field',
  'whiteLine',
  'lamp',
  'lampWarm',
  'exitSign',
  'net',
]);

export class GeometryBuilder {
  private bufs: Record<string, GeomBuf> = {};
  public col: CollisionBox[] = [];
  public sur: SurfaceEntry[] = [];
  public rooms: RoomInfo[] = [];
  public plates: PlateQuad[] = [];
  public labels: Array<number | string> = [];
  public plants: Array<[number, number, number]> = [];
  public excl: Array<[number, number, number, number]> = [];
  public gymHoops: Array<[number, number, number]> = [];
  public gymBalls: Array<[number, number, number]> = [];
  public doors: InteractiveDoorSpec[] = [];
  public coolers: WaterCoolerSpec[] = [];
  public pcs: PcStationSpec[] = [];
  public pcWorkstations: PcWorkstationVisualSpec[] = [];
  public studentDesks: StudentDeskSpec[] = [];
  public studentChairs: StudentChairSpec[] = [];
  public teacherStations: TeacherStationSpec[] = [];
  public smartBoards: SmartBoardSpec[] = [];
  public liveClocks: LiveClockSpec[] = [];
  public lockerUnits: LockerUnitSpec[] = [];
  public corridorBins: CorridorBinSpec[] = [];
  public corridorCoatRacks: CoatRackSpec[] = [];
  public cctvPositions: CctvCameraSpec[] = [];
  public fireCabinets: FireCabinetSpec[] = [];
  public restroomToilets: RestroomFixtureSpec[] = [];
  public restroomUrinals: RestroomFixtureSpec[] = [];
  public restroomSinks: RestroomFixtureSpec[] = [];
  public restroomExtras: RestroomExtraSpec[] = [];
  public restroomStalls: RestroomStallSpec[] = [];
  public indoorFlags: IndoorFlagSpec[] = [];
  public windows: WindowOpeningSpec[] = [];
  public openableWindows: OpenableWindowSpec[] = [];
  public roomBins: RoomBinSpec[] = [];
  private winSeq = 0;
  public lamps: Array<[number, number, number]> = [];
  public libraryZone: LibraryZoneSpec | null = null;
  public assemblyHallZone: AssemblyHallZoneSpec | null = null;

  private getBuf(m: string): GeomBuf {
    let b = this.bufs[m];
    if (!b) {
      b = { p: [], n: [], u: [], i: [] };
      this.bufs[m] = b;
    }
    return b;
  }

  /**
   * Computes a spatial chunk key for real camera frustum & vertical floor culling:
   * - Large spans (e.g. ground grass slab > 48m) stay in a single global bucket
   * - Building quads are merged by material + wing (LW/MW/MC/ME/RW) + floor band (1..4)
   *   and outdoor quads by material + yard sector, reducing draw calls ~4x (~250-300 chunks total)
   *   while preserving crisp frustum & vertical floor-band culling.
   */
  private chunkKeyForQuad(
    m: string,
    a: number[],
    b: number[],
    c: number[],
    d: number[],
  ): string {
    const minX = Math.min(a[0], b[0], c[0], d[0]);
    const maxX = Math.max(a[0], b[0], c[0], d[0]);
    const minY = Math.min(a[1], b[1], c[1], d[1]);
    const maxY = Math.max(a[1], b[1], c[1], d[1]);
    const minZ = Math.min(a[2], b[2], c[2], d[2]);
    const maxZ = Math.max(a[2], b[2], c[2], d[2]);

    // Huge ground/roof slabs stay unsplit to avoid giant overlapping spheres inside small cells
    if (maxX - minX > 48 || maxZ - minZ > 48) {
      return `${m}|G`;
    }

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Inside main building & side wing footprint (x in [-70, 70], z in [-40, 12])
    if (Math.abs(cx) < 70 && cz > -40 && cz < 12) {
      let floorBand = 4;
      if (cy < 4.2) floorBand = 1;
      else if (cy < 7.7) floorBand = 2;
      else if (cy < 11.4) floorBand = 3;

      const wing = cx < -35 ? 'L' : cx > 35 ? 'R' : 'M';
      return `${m}|${wing}|${floorBand}`;
    }

    // Rear outdoor restroom building
    if (within(REAR_WC, cx, cz, 1) && cy < 6.0) {
      return `${m}|W|0`;
    }

    // Outdoor yard, stadium, and street (floorBand = 0)
    return `${m}|O|0`;
  }

  public quad(
    m: string,
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    nx: number,
    ny: number,
    nz: number,
    ua: number[],
    ub: number[],
    uc: number[],
    ud: number[],
  ): void {
    const q = this.getBuf(this.chunkKeyForQuad(m, a, b, c, d));
    const k = q.p.length / 3;
    q.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    q.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    q.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], ud[0], ud[1]);
    q.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }

  public box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: string | BoxFaceMap): void {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    const isStr = typeof m === 'string';
    const face = (k: keyof BoxFaceMap): string | null | undefined =>
      isStr ? m : m[k] !== undefined ? m[k] : m.d;

    let a: string | null | undefined;
    if ((a = face('px')))
      this.quad(a, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, [-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]);
    if ((a = face('nx')))
      this.quad(a, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, [z0, y0], [z1, y0], [z1, y1], [z0, y1]);
    if ((a = face('py')))
      this.quad(a, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, [x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]);
    if ((a = face('ny')))
      this.quad(a, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
    if ((a = face('pz')))
      this.quad(a, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, [x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    if ((a = face('nz')))
      this.quad(a, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, [-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]);
  }

  /** Any geometry in world metres into the merged mesh of material `m`; `flat` gives every triangle its own normal. */
  public shape(m: string, geo: THREE.BufferGeometry, flat = false): void {
    if (flat) geo.computeVertexNormals();
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const q = this.getBuf(this.chunkKeyForQuad(m, [min.x, min.y, min.z], [max.x, min.y, max.z], [max.x, max.y, max.z], [min.x, max.y, min.z]));
    const k = q.p.length / 3;
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      q.p.push(p.getX(i), p.getY(i), p.getZ(i));
      q.n.push(n.getX(i), n.getY(i), n.getZ(i));
      q.u.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    const idx = geo.index;
    if (idx) for (let i = 0; i < idx.count; i++) q.i.push(k + idx.getX(i));
    else for (let i = 0; i < p.count; i++) q.i.push(k + i);
    geo.dispose();
  }

  public addCol(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): void {
    this.col.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y0, y1]);
  }

  public addPlat(x0: number, z0: number, x1: number, z1: number, y: number): void {
    this.sur.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y]);
  }

  public addRamp(x0: number, z0: number, x1: number, z1: number, h0: number, h1: number): void {
    this.sur.push([x0, z0, x1, z1, h0, h1]);
  }

  public addRampX(x0: number, z0: number, x1: number, z1: number, h0: number, h1: number): void {
    this.sur.push([x0, z0, x1, z1, h0, h1, 'x']);
  }

  public addRoom(f: number, n: number, ix0: number, iz0: number, ix1: number, iz1: number, kind: RoomKind): number {
    const id = f * 100 + n;
    this.rooms.push({ id, f, x0: ix0, z0: iz0, x1: ix1, z1: iz1, kind });
    return id;
  }

  public plateX(id: number | string, mid: number, c: number, s: number, y: number): void {
    this.labels.push(id);
    const z = c - s * 0.114;
    const w = 0.5;
    const y0 = y + 2.2;
    const y1 = y + 2.68;
    if (s > 0) {
      this.plates.push({ id, v: [[mid + w, y0, z], [mid - w, y0, z], [mid - w, y1, z], [mid + w, y1, z]], n: [0, 0, -1] });
    } else {
      this.plates.push({ id, v: [[mid - w, y0, z], [mid + w, y0, z], [mid + w, y1, z], [mid - w, y1, z]], n: [0, 0, 1] });
    }
  }

  public plateZ(id: number | string, mid: number, c: number, s: number, y: number): void {
    this.labels.push(id);
    const x = c - s * 0.114;
    const w = 0.5;
    const y0 = y + 2.2;
    const y1 = y + 2.68;
    if (s > 0) {
      this.plates.push({ id, v: [[x, y0, mid - w], [x, y0, mid + w], [x, y1, mid + w], [x, y1, mid - w]], n: [-1, 0, 0] });
    } else {
      this.plates.push({ id, v: [[x, y0, mid + w], [x, y0, mid - w], [x, y1, mid - w], [x, y1, mid + w]], n: [1, 0, 0] });
    }
  }

  public picX(m: string, z: number, xa: number, xb: number, y0: number, y1: number, dir: number, off: number): void {
    if (dir > 0) {
      this.quad(m, [xa, y0, z + off], [xb, y0, z + off], [xb, y1, z + off], [xa, y1, z + off], 0, 0, 1, [0, 0], [1, 0], [1, 1], [0, 1]);
    } else {
      this.quad(m, [xb, y0, z - off], [xa, y0, z - off], [xa, y1, z - off], [xb, y1, z - off], 0, 0, -1, [0, 0], [1, 0], [1, 1], [0, 1]);
    }
  }

  public picZ(m: string, x: number, za: number, zb: number, y0: number, y1: number, dir: number, off: number): void {
    if (dir > 0) {
      this.quad(m, [x + off, y0, zb], [x + off, y0, za], [x + off, y1, za], [x + off, y1, zb], 1, 0, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
    } else {
      this.quad(m, [x - off, y0, za], [x - off, y0, zb], [x - off, y1, zb], [x - off, y1, za], -1, 0, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
    }
  }

  public fwRowX(z: number, x0: number, x1: number, n: number, w: number, y0: number, y1: number, dir: number): void {
    for (let i = 0; i < n; i++) {
      const m = x0 + ((x1 - x0) * (i + 0.5)) / n;
      this.picX('winFake', z, m - w / 2, m + w / 2, y0, y1, dir, 0.03);
    }
  }

  public wall(o: WallSpec): void {
    const t = o.t ?? 0.2;
    const h = t / 2;
    const ax = o.ax;
    const c = o.c;
    const md = o.md ?? o.mp;
    const mats: BoxFaceMap = ax === 'x' ? { nz: o.mn, pz: o.mp, d: md } : { nx: o.mn, px: o.mp, d: md };

    const bx = (a0: number, a1: number, y0: number, y1: number, m: string | BoxFaceMap, hh = h) => {
      if (a1 - a0 < 1e-4 || y1 - y0 < 1e-4) return;
      if (ax === 'x') this.box(a0, y0, c - hh, a1, y1, c + hh, m);
      else this.box(c - hh, y0, a0, c + hh, y1, a1, m);
    };
    const cl = (a0: number, a1: number) => {
      if (o.col === false || a1 - a0 < 1e-4) return;
      if (ax === 'x') this.addCol(a0, c - h, a1, c + h, o.y0, o.y1);
      else this.addCol(c - h, a0, c + h, a1, o.y0, o.y1);
    };

    const ops = (o.ops ?? []).slice().sort((p, q) => p.a - q.a);
    const yb = o.yb !== undefined ? o.yb : o.y0;
    let cur = o.a0;

    ops.forEach((op) => {
      bx(cur, op.a, o.y0, o.y1, mats);
      cl(cur, op.a);
      const y0 = yb + op.y0;
      const y1 = yb + op.y1;
      bx(op.a, op.b, o.y0, y0, mats);
      bx(op.a, op.b, y1, o.y1, mats);

      if (op.k === 'w' || op.k === 'bw') {
        const glassMat = op.k === 'bw' ? 'blueGlass' : 'glass';
        const n = op.k === 'bw' ? Math.max(2, Math.round((op.b - op.a) / 1.05)) : Math.max(2, Math.round((op.b - op.a) / 1.1));
        const yy = y0 + (y1 - y0) * 0.7;

        const interiorNeg = o.mn === 'intWall' || o.mn === 'corWall' || o.mn === 'gymWall';
        const interiorPos = o.mp === 'intWall' || o.mp === 'corWall' || o.mp === 'gymWall';
        const inwardDir = interiorNeg && !interiorPos ? -1 : interiorPos && !interiorNeg ? 1 : c > 0 ? -1 : 1;

        const sillAboveFloor = y0 - yb;
        const winSpan = op.b - op.a;
        const canOpenBay =
          op.k === 'w' &&
          sillAboveFloor >= 0.65 &&
          sillAboveFloor <= 1.25 &&
          winSpan >= 1.1 &&
          n >= 2 &&
          yy - y0 >= 0.85;
        const makeOpenable = canOpenBay && this.winSeq++ % 2 === 0;

        if (makeOpenable) {
          // Leave the rightmost lower bay free of static glass so an interactive PVC casement sash sits here cleanly
          const mLast = op.a + ((op.b - op.a) * (n - 1)) / n;
          const paneA = mLast + 0.032;
          const paneB = op.b - 0.055;
          const paneY0 = y0 + 0.045;
          const paneY1 = yy - 0.032;

          // Static fixed glass for remaining lower bays + full-width upper transom
          bx(op.a, paneA, y0, yy - 0.032, 'glass', 0.015);
          bx(op.a, op.b, yy + 0.032, y1, 'glass', 0.015);

          this.openableWindows.push({
            id: `win-${this.openableWindows.length + 1}`,
            ax,
            c,
            h,
            paneA,
            paneB,
            y0: paneY0,
            y1: paneY1,
            floorY: yb,
            inwardDir,
            hinge: 'b',
          });
        } else {
          bx(op.a, op.b, y0, y1, glassMat, 0.015);
        }

        // Perimeter window frame
        bx(op.a, op.a + 0.055, y0, y1, 'white', 0.045);
        bx(op.b - 0.055, op.b, y0, y1, 'white', 0.045);
        for (let i = 1; i < n; i++) {
          const m = op.a + ((op.b - op.a) * i) / n;
          bx(m - 0.032, m + 0.032, y0, y1, 'white', 0.04);
        }
        if (op.k === 'bw') {
          // Horizontal curtain wall grid mullions matching the real blue glass facade
          const rows = Math.max(2, Math.round((y1 - y0) / 0.92));
          for (let r = 1; r < rows; r++) {
            const yr = y0 + ((y1 - y0) * r) / rows;
            bx(op.a, op.b, yr - 0.032, yr + 0.032, 'white', 0.042);
          }
        } else {
          bx(op.a, op.b, yy - 0.032, yy + 0.032, 'white', 0.04);
        }
        if (op.k === 'w') {
          // Exterior drip sill stays tight on frame; interior 5cm PVC sill (podokonnik) is instanced in archDetails.ts
          bx(op.a - 0.03, op.b + 0.03, y0, y0 + 0.045, 'white', h + 0.015);
          this.windows.push({ ax, c, h, a: op.a, b: op.b, y0, y1, floorY: yb, inwardDir });
        } else {
          bx(op.a - 0.04, op.b + 0.04, y0, y0 + 0.055, 'white', h + 0.06);
        }
        bx(op.a, op.b, y1 - 0.055, y1, 'white', 0.05);
        cl(op.a, op.b);
      } else if (op.k === 'd') {
        // Door jamb trim
        bx(op.a, op.a + 0.04, y0, y1, 'white', h + 0.01);
        bx(op.b - 0.04, op.b, y0, y1, 'white', h + 0.01);
        bx(op.a, op.b, y1 - 0.04, y1, 'white', h + 0.01);
        // Automatically bridge floor platform across the wall thickness so ZERO doorway dips/pits ever occur!
        if (op.y0 <= 0.05) {
          if (ax === 'x') this.addPlat(op.a - 0.06, c - h - 0.16, op.b + 0.06, c + h + 0.16, y0);
          else this.addPlat(c - h - 0.16, op.a - 0.06, c + h + 0.16, op.b + 0.06, y0);
        }
        if (op.leaf) {
          // Emit dynamic pivoted interactive door leaf instead of static baked boxes
          this.doors.push({
            ax,
            c,
            h,
            a: op.a + 0.04,
            b: op.b - 0.04,
            y0,
            y1: y1 - 0.04,
            leaf: op.leaf,
            hinge: op.hinge ?? 'a',
            style: 'wood',
            genderAccess: op.genderAccess,
            label: op.doorLabel,
          });
        }
        if (y0 > o.y0 + 0.3 && o.col !== false) {
          if (ax === 'x') this.addCol(op.a, c - h, op.b, c + h, o.y0, y0 - 0.25);
          else this.addCol(c - h, op.a, c + h, op.b, o.y0, y0 - 0.25);
        }
      }
      cur = op.b;
    });

    bx(cur, o.a1, o.y0, o.y1, mats);
    cl(cur, o.a1);
  }

  public hip(x0: number, z0: number, x1: number, z1: number, y: number, h: number, m: string, openS = false): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    if (dx >= dz) {
      const r = dz / 2;
      const len = Math.sqrt(r * r + h * h);
      const xa = x0 + r;
      const xb = x1 - r;
      const zc = (z0 + z1) / 2;
      const a = r / len;
      const b = h / len;
      this.quad(m, [x0, y, z1], [x1, y, z1], [xb, y + h, zc], [xa, y + h, zc], 0, a, b, [x0, 0], [x1, 0], [xb, len], [xa, len]);
      this.quad(m, [x1, y, z0], [x0, y, z0], [xa, y + h, zc], [xb, y + h, zc], 0, a, -b, [x1, 0], [x0, 0], [xa, len], [xb, len]);
      this.quad(m, [x0, y, z0], [x0, y, z1], [xa, y + h, zc], [xa, y + h, zc], -b, a, 0, [z0, 0], [z1, 0], [zc, len], [zc, len]);
      this.quad(m, [x1, y, z1], [x1, y, z0], [xb, y + h, zc], [xb, y + h, zc], b, a, 0, [z1, 0], [z0, 0], [zc, len], [zc, len]);
    } else {
      const r = dx / 2;
      const len = Math.sqrt(r * r + h * h);
      const za = z0 + r;
      const zb = openS ? z1 : z1 - r;
      const xc = (x0 + x1) / 2;
      const a = r / len;
      const b = h / len;
      this.quad(m, [x1, y, z1], [x1, y, z0], [xc, y + h, za], [xc, y + h, zb], b, a, 0, [z1, 0], [z0, 0], [za, len], [zb, len]);
      this.quad(m, [x0, y, z0], [x0, y, z1], [xc, y + h, zb], [xc, y + h, za], -b, a, 0, [z0, 0], [z1, 0], [zb, len], [za, len]);
      if (!openS) {
        this.quad(m, [x0, y, z1], [x1, y, z1], [xc, y + h, zb], [xc, y + h, zb], 0, a, b, [x0, 0], [x1, 0], [xc, len], [xc, len]);
      }
      this.quad(m, [x1, y, z0], [x0, y, z0], [xc, y + h, za], [xc, y + h, za], 0, a, -b, [x1, 0], [x0, 0], [xc, len], [xc, len]);
    }
  }

  public gable(x0: number, z0: number, x1: number, z1: number, y: number, h: number, m: string): void {
    const r = (z1 - z0) / 2;
    const len = Math.sqrt(r * r + h * h);
    const a = r / len;
    const b = h / len;
    const zc = (z0 + z1) / 2;
    this.quad(m, [x0, y, z1], [x1, y, z1], [x1, y + h, zc], [x0, y + h, zc], 0, a, b, [x0, 0], [x1, 0], [x1, len], [x0, len]);
    this.quad(m, [x1, y, z0], [x0, y, z0], [x0, y + h, zc], [x1, y + h, zc], 0, a, -b, [x1, 0], [x0, 0], [x0, len], [x1, len]);
  }

  public pave(x0: number, z0: number, x1: number, z1: number): void {
    this.box(x0, 0, z0, x1, 0.06, z1, { py: 'paving', d: 'concrete', ny: null });
    this.excl.push([x0 - 1.6, z0 - 1.6, x1 + 1.6, z1 + 1.6]);
  }

  public lampAt(x: number, z: number, y: number): void {
    // Recorded for batched 60x60cm InstancedMesh LED ceiling panels in src/world/archDetails.ts
    this.lamps.push([x, y, z]);
  }

  public hrailX(x0: number, x1: number, z: number, y: number, addCollision = true): void {
    this.box(x0, y + 0.94, z - 0.026, x1, y + 0.99, z + 0.026, 'rail');
    this.box(x0, y + 0.62, z - 0.014, x1, y + 0.65, z + 0.014, 'rail');
    this.box(x0, y + 0.32, z - 0.014, x1, y + 0.35, z + 0.014, 'rail');
    const n = Math.max(1, Math.round((x1 - x0) / 1.0));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      this.box(x - 0.02, y, z - 0.02, x + 0.02, y + 0.96, z + 0.02, 'rail');
    }
    if (addCollision) this.addCol(x0, z - 0.05, x1, z + 0.05, y, y + 1.2);
  }

  public hrailXGlass(x0: number, x1: number, z: number, y: number, addCollision = true): void {
    // Sleek brushed stainless handrail + tempered glass balustrade panels
    this.box(x0, y + 0.96, z - 0.032, x1, y + 1.02, z + 0.032, 'rail');
    this.box(x0, y + 0.02, z - 0.024, x1, y + 0.08, z + 0.024, 'rail');
    this.box(x0 + 0.04, y + 0.09, z - 0.008, x1 - 0.04, y + 0.9, z + 0.008, 'glassBalustrade');
    const n = Math.max(2, Math.round((x1 - x0) / 1.4));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      this.box(x - 0.024, y, z - 0.024, x + 0.024, y + 0.98, z + 0.024, 'rail');
      this.box(x - 0.045, y, z - 0.045, x + 0.045, y + 0.04, z + 0.045, 'rail');
    }
    if (addCollision) this.addCol(x0, z - 0.06, x1, z + 0.06, y, y + 1.25);
  }

  public hrailZ(z0: number, z1: number, x: number, y: number, addCollision = true): void {
    this.box(x - 0.026, y + 0.94, z0, x + 0.026, y + 0.99, z1, 'rail');
    this.box(x - 0.014, y + 0.62, z0, x + 0.014, y + 0.65, z1, 'rail');
    this.box(x - 0.014, y + 0.32, z0, x + 0.014, y + 0.35, z1, 'rail');
    const n = Math.max(1, Math.round((z1 - z0) / 1.0));
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      this.box(x - 0.02, y, z - 0.02, x + 0.02, y + 0.96, z + 0.02, 'rail');
    }
    if (addCollision) this.addCol(x - 0.05, z0, x + 0.05, z1, y, y + 1.2);
  }

  public buildMeshes(scene: THREE.Scene, mats: Record<string, THREE.Material>): THREE.Mesh[] {
    const created: THREE.Mesh[] = [];
    const INTERIOR_ONLY_MATS = new Set([
      'corWall',
      'intWall',
      'ceiling',
      'corTile',
      'floorRoom',
      'canteenFloor',
      'restroomTile',
      'desk',
      'board',
      'gymFloor',
      'gymWall',
      'court',
      'hoopBoard',
      'curtain',
      'chairB',
      'chairG',
      'chairOrange',
      'chairYellow',
      'chairNavy',
      'accentBlue',
      'accentMint',
      'accentWarm',
      'accentSage',
      'accentSlate',
      'serverRack',
      'bookshelf',
      'periodicTable',
      'physicsChart',
      'biologyChart',
      'roboticsChart',
      'ieltsChart',
      'evacPlan',
      'noticeBoard',
      'medCross',
      'menu',
      'chessBoard',
      'ringCanvas',
      'rubberMat',
      'pingPongBlue',
      'mirror',
      'labTop',
      'lockerBlue',
      'lockerGrey',
      'smartBoard',
      'bigScreen',
      'infoScreen',
      'screen',
      'keyboard',
      'pcFront',
      'mousePad',
    ]);

    Object.keys(this.bufs).forEach((chunkKey) => {
      const b = this.bufs[chunkKey];
      const parts = chunkKey.split('|');
      const matKey = parts[0];
      const mat = mats[matKey];
      if (!mat || b.p.length === 0) return;

      const isGlobal = parts[1] === 'G';
      const floorBand = isGlobal ? 0 : Number(parts[2] ?? 0);

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
      const uvAttr = new THREE.BufferAttribute(new Float32Array(b.u), 2);
      g.setAttribute('uv', uvAttr);
      g.setAttribute('uv2', uvAttr);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.i), 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();

      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = true;
      mesh.castShadow = !NON_SHADOW_CASTERS.has(matKey);
      mesh.receiveShadow =
        matKey !== 'lamp' &&
        matKey !== 'lampWarm' &&
        matKey !== 'exitSign' &&
        matKey !== 'glass' &&
        matKey !== 'blueGlass' &&
        matKey !== 'glassBalustrade';
      if (matKey === 'glass' || matKey === 'blueGlass' || matKey === 'glassBalustrade' || matKey === 'waterBlue') {
        mesh.renderOrder = 5;
      }
      if (matKey === 'pavingRed' || matKey === 'trackRed' || matKey === 'field') mesh.renderOrder = 1;
      if (matKey === 'naturalField') mesh.renderOrder = 2;
      if (matKey === 'whiteLine') mesh.renderOrder = 3;

      mesh.userData.staticChunk = {
        box: g.boundingBox ? g.boundingBox.clone() : new THREE.Box3(),
        matKey,
        wing: isGlobal ? 'G' : (parts[1] ?? 'M'),
        floorBand,
        isGlobal,
        interiorOnly: INTERIOR_ONLY_MATS.has(matKey),
      };

      scene.add(mesh);
      created.push(mesh);
    });
    this.bufs = {};
    return created;
  }
}
