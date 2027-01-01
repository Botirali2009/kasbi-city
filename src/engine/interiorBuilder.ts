import * as THREE from 'three';
import { FH, floorY, L1, NF, ROOF_Y, ROOM_NAMES } from './constants';
import { GeometryBuilder, type WallOpening } from './geometryBuilder';
import { buildCorridorAndAtriumDetails } from './corridorDetails';
import { addGroundedTable, addLabStool, addPcWorkstation, addStudentChair, addSwivelChair } from './furnitureHelpers';
import { populateRoomInterior } from './roomBuilders';
import type { RoomInfo, RoomKind } from '../types/scene';

const UV0 = [0, 0];

function win2(x0: number, w: number): WallOpening[] {
  return [
    { a: x0 + w * 0.27 - 1.1, b: x0 + w * 0.27 + 1.1, y0: 0.9, y1: 2.7, k: 'w' },
    { a: x0 + w * 0.73 - 1.1, b: x0 + w * 0.73 + 1.1, y0: 0.9, y1: 2.7, k: 'w' },
  ];
}

function beam(gb: GeometryBuilder, x: number, ya: number, za: number, yb: number, zb: number, t: number): void {
  gb.quad('rail', [x - t, ya - t, za], [x - t, yb - t, zb], [x - t, yb + t, zb], [x - t, ya + t, za], -1, 0, 0, UV0, UV0, UV0, UV0);
  gb.quad('rail', [x + t, ya - t, za], [x + t, yb - t, zb], [x + t, yb + t, zb], [x + t, ya + t, za], 1, 0, 0, UV0, UV0, UV0, UV0);
  gb.quad('rail', [x - t, ya + t, za], [x + t, ya + t, za], [x + t, yb + t, zb], [x - t, yb + t, zb], 0, 1, 0, UV0, UV0, UV0, UV0);
}

function beamX(gb: GeometryBuilder, z: number, xa: number, ya: number, xb: number, yb: number, t: number): void {
  gb.quad('rail', [xa, ya - t, z + t], [xb, yb - t, z + t], [xb, yb + t, z + t], [xa, ya + t, z + t], 0, 0, 1, UV0, UV0, UV0, UV0);
  gb.quad('rail', [xb, yb - t, z - t], [xa, ya - t, z - t], [xa, ya + t, z - t], [xb, yb + t, z - t], 0, 0, -1, UV0, UV0, UV0, UV0);
  gb.quad('rail', [xa, ya + t, z + t], [xb, yb + t, z + t], [xb, yb + t, z - t], [xa, ya + t, z - t], 0, 1, 0, UV0, UV0, UV0, UV0);
}

function railSlope(gb: GeometryBuilder, x: number, ya: number, za: number, yb: number, zb: number): void {
  beam(gb, x, ya + 0.95, za, yb + 0.95, zb, 0.028);
  beam(gb, x, ya + 0.6, za, yb + 0.6, zb, 0.014);
  beam(gb, x, ya + 0.3, za, yb + 0.3, zb, 0.014);
  for (let k = 0; k <= 4; k++) {
    const t = k / 4;
    const z = za + (zb - za) * t;
    const yy = ya + (yb - ya) * t;
    gb.box(x - 0.02, yy - 0.1, z - 0.02, x + 0.02, yy + 0.95, z + 0.02, 'rail');
  }
}

function railSlopeX(gb: GeometryBuilder, z: number, xa: number, ya: number, xb: number, yb: number): void {
  beamX(gb, z, xa, ya + 0.92, xb, yb + 0.92, 0.026);
  beamX(gb, z, xa, ya + 0.62, xb, yb + 0.62, 0.015);
  beamX(gb, z, xa, ya + 0.32, xb, yb + 0.32, 0.014);
  for (let k = 0; k <= 5; k++) {
    const t = k / 5;
    const xx = xa + (xb - xa) * t;
    const yy = ya + (yb - ya) * t;
    gb.box(xx - 0.02, Math.max(0, yy - 0.06), z - 0.02, xx + 0.02, yy + 0.94, z + 0.02, 'rail');
  }
}

function railSlopeGlass(gb: GeometryBuilder, x: number, ya: number, za: number, yb: number, zb: number): void {
  // Sleek stainless handrail + tempered glass infill strip for open central staircase
  beam(gb, x, ya + 0.96, za, yb + 0.96, zb, 0.03);
  beam(gb, x, ya + 0.14, za, yb + 0.14, zb, 0.016);
  // Sloped glass infill quad
  gb.quad(
    'glassBalustrade',
    [x, ya + 0.16, za],
    [x, yb + 0.16, zb],
    [x, yb + 0.92, zb],
    [x, ya + 0.92, za],
    1,
    0,
    0,
    UV0,
    UV0,
    UV0,
    UV0,
  );
  for (let k = 0; k <= 4; k++) {
    const t = k / 4;
    const z = za + (zb - za) * t;
    const yy = ya + (yb - ya) * t;
    gb.box(x - 0.022, yy - 0.08, z - 0.022, x + 0.022, yy + 0.96, z + 0.022, 'rail');
  }
}

/** `ghostFloor`: only the visible flights of one more storey (the story hides the top of the stairwell with it). */
export function buildStair(gb: GeometryBuilder, x0: number, x1: number, isOpenCentral = false, ghostFloor = 0): void {
  const xm = (x0 + x1) / 2;
  const N = 11;
  const rise = 1.75 / N;
  const run = 3 / N;
  for (let f = ghostFloor || 1; f < (ghostFloor ? ghostFloor + 1 : NF); f++) {
    const y = floorY(f);
    if (!ghostFloor) gb.addRamp(x0, -6, xm - 0.1, -3, y + 1.75, y);
    for (let i = 0; i < N; i++) {
      const top = y + rise * (i + 1);
      const z = -3 - run * i;
      gb.box(x0, top - 0.42, z - run, xm - 0.1, top, z, { d: 'concrete', py: 'stairTread' });
    }
    gb.box(x0, y + 1.75 - 0.24, -7.2, x1, y + 1.75, -6, { d: 'concrete', py: 'corTile', ny: 'ceiling' });
    // Landing edge trim raised cleanly off slab surface (zero z-fighting)
    gb.box(x0, y + 1.752, -6.06, x1, y + 1.766, -5.995, 'metal');
    if (!ghostFloor) gb.addPlat(x0, -7.5, x1, -6, y + 1.75);
    if (!ghostFloor) gb.addRamp(xm + 0.1, -6, x1, -3, y + 1.75, y + 3.5);
    for (let i = 0; i < N; i++) {
      const top = y + 1.75 + rise * (i + 1);
      const z = -6 + run * i;
      gb.box(xm + 0.1, top - 0.42, z, x1, top, z + run, { d: 'concrete', py: 'stairTread' });
    }
    if (isOpenCentral) {
      railSlopeGlass(gb, xm - 0.13, y, -3, y + 1.75, -6);
      railSlopeGlass(gb, xm + 0.13, y + 1.75, -6, y + 3.5, -3);
    } else {
      railSlope(gb, xm - 0.13, y, -3, y + 1.75, -6);
      railSlope(gb, xm + 0.13, y + 1.75, -6, y + 3.5, -3);
    }
    // Wall-mounted brushed stainless handrails along outer stair walls
    beam(gb, x0 + 0.08, y + 0.94, -3, y + 1.75 + 0.94, -6, 0.022);
    beam(gb, x1 - 0.08, y + 1.75 + 0.94, -6, y + 3.5 + 0.94, -3, 0.022);
  }
  if (ghostFloor) return;
  gb.addCol(xm - 0.1, -6, xm + 0.1, -3, L1, ROOF_Y);
  gb.addCol(xm + 0.1, -6, x1, -3, L1, L1 + 1.6);
  if (isOpenCentral) gb.hrailXGlass(x0, xm - 0.1, -3.05, floorY(NF));
  else gb.hrailX(x0, xm - 0.1, -3.05, floorY(NF));
}

export function buildMainBuilding(gb: GeometryBuilder): void {
  const SW = 6.75;
  const NW = 20.5 / 3;

  for (let f = 1; f <= NF; f++) {
    const y = floorY(f);
    const y0 = f === 1 ? 0 : y - 0.25;
    const y1 = y + 3.25;
    const w0 = y;
    const w1 = y + 3.25;
    const sy = f === 1 ? 0.45 : y - 0.25;
    let n = 0;

    const slab = (a: number, b: number, c2: number, d: number, top: string) => {
      gb.box(a, sy, b, c2, y, d, { d: 'concrete', py: top, ny: 'ceiling' });
      gb.addPlat(a, b, c2, d, y);
    };

    slab(-32.7, -1.7, 32.7, 1.7, 'corTile');
    slab(-32.7, 1.7, -6, 7.2, 'floorRoom');
    if (f !== 2) slab(-6, 1.7, 6, 7.2, 'corTile');
    slab(6, 1.7, 32.7, 7.2, 'floorRoom');
    // Cut clean vertical elevator shaft opening (-6.42 .. -4.4, z = -3.86 .. -1.7) on all floors so upper floor slabs never clip into the lift shaft!
    slab(-27, -7.2, -6.42, -1.7, 'floorRoom');
    slab(-6.42, -7.2, -4.4, -3.86, 'floorRoom');
    if (f === 1) {
      // Recessed concrete shaft pit below 1F elevator cabin
      gb.box(-6.42, 0, -3.86, -4.38, L1 - 0.14, -1.68, 'concrete');
      slab(-4.4, -7.5, -1.6, -1.7, 'corTile');
    } else {
      slab(-4.4, -7.2, -1.6, -1.7, 'floorRoom');
    }
    slab(6.5, -7.2, 27, -1.7, 'floorRoom');
    if (f === 1) slab(-1.6, -7.5, 1.6, -1.7, 'corTile');
    else slab(-1.6, -7.2, 1.6, -1.7, 'floorRoom');

    const sn = f === 1 ? -7.2 : -3;
    slab(-32.7, sn, -27, -1.7, 'corTile');
    slab(1.6, f === 1 ? -7.3 : -3, 6.5, -1.7, 'corTile');
    slab(27, sn, 32.7, -1.7, 'corTile');
    if (f === 1) {
      slab(-1.6, -21.2, 1.6, -7.5, 'corTile');
      slab(-6.2, -21.2, -1.6, -7.2, 'floorRoom');
      slab(1.6, -21.2, 6.2, -7.3, 'floorRoom');
    }

    for (let k = -30; k <= 30; k += 6) gb.lampAt(k, 0, y);
    if (f !== 1) {
      gb.lampAt(-3, 4.4, y);
      gb.lampAt(3, 4.4, y);
    }

    // --- South (Front) exterior facade ---
    let ops: WallOpening[] = [];
    for (let i = 0; i < 4; i++) ops = ops.concat(win2(-33 + SW * i, SW));
    gb.wall({ ax: 'x', c: 7.35, t: 0.3, a0: -33, a1: -6, y0, y1, yb: y, mn: 'intWall', mp: 'plaster', ops });

    ops = [];
    for (let i = 0; i < 4; i++) ops = ops.concat(win2(6 + SW * i, SW));
    gb.wall({ ax: 'x', c: 7.35, t: 0.3, a0: 6, a1: 33, y0, y1, yb: y, mn: 'intWall', mp: 'plaster', ops });

    // Authentic facade color scheme: ONLY horizontal spandrel bands above/below windows are terracotta/grey;
    // vertical piers between paired windows stay clean light plaster wall!
    for (let i = 0; i < 4; i++) {
      const pair: Array<[number, string]> = [
        [-33 + SW * i, i === 3 ? 'terracotta' : 'facadeGrey'],
        [6 + SW * i, i === 0 ? 'terracotta' : 'facadeGrey'],
      ];
      pair.forEach(([xr, panelMat]) => {
        const wa0 = xr + SW * 0.27 - 1.1;
        const wa1 = xr + SW * 0.27 + 1.1;
        const wb0 = xr + SW * 0.73 - 1.1;
        const wb1 = xr + SW * 0.73 + 1.1;
        gb.box(wa0, y + 2.725, 7.508, wa1, y + 3.24, 7.542, panelMat);
        gb.box(wb0, y + 2.725, 7.508, wb1, y + 3.24, 7.542, panelMat);
        if (f > 1) {
          gb.box(wa0, y - 0.24, 7.508, wa1, y + 0.875, 7.542, panelMat);
          gb.box(wb0, y - 0.24, 7.508, wb1, y + 0.875, 7.542, panelMat);
        }
      });
    }

    // Center 3-bay blue reflective glass curtain wall framed by grey composite piers
    gb.wall({
      ax: 'x',
      c: 7.35,
      t: 0.3,
      a0: -6,
      a1: 6,
      y0,
      y1,
      yb: y,
      mn: 'corWall',
      mp: 'facadeTile',
      ops:
        f === 1
          ? [
              { a: -5.3, b: -2.3, y0: 0.35, y1: 2.95, k: 'bw' },
              { a: -1.6, b: 1.6, y0: 0, y1: 2.6, k: 'd' },
              { a: 2.3, b: 5.3, y0: 0.35, y1: 2.95, k: 'bw' },
            ]
          : [
              { a: -5.5, b: -2.2, y0: 0.05, y1: 3.18, k: 'bw' },
              { a: -1.8, b: 1.8, y0: 0.05, y1: 3.18, k: 'bw' },
              { a: 2.2, b: 5.5, y0: 0.05, y1: 3.18, k: 'bw' },
            ],
    });

    // --- North (Back) exterior facade ---
    gb.wall({ ax: 'x', c: -7.35, t: 0.3, a0: -33, a1: -27, y0, y1, yb: y, mn: 'plaster', mp: 'corWall', ops: [{ a: -31.2, b: -28.8, y0: 2.25, y1: 3.1, k: 'w' }] });
    ops = [];
    for (let i = 0; i < 3; i++) ops = ops.concat(win2(-27 + NW * i, NW));
    gb.wall({ ax: 'x', c: -7.35, t: 0.3, a0: -27, a1: -6.5, y0, y1, yb: y, mn: 'plaster', mp: 'intWall', ops });
    ops = [];
    for (let i = 0; i < 3; i++) ops = ops.concat(win2(6.5 + NW * i, NW));
    gb.wall({ ax: 'x', c: -7.35, t: 0.3, a0: 6.5, a1: 27, y0, y1, yb: y, mn: 'plaster', mp: 'intWall', ops });
    gb.wall({ ax: 'x', c: -7.35, t: 0.3, a0: 27, a1: 33, y0, y1, yb: y, mn: 'plaster', mp: 'corWall', ops: [{ a: 28.8, b: 31.2, y0: 2.25, y1: 3.1, k: 'w' }] });
    for (let i = 0; i < 3; i++) {
      [-27 + NW * i, 6.5 + NW * i].forEach((xr) => {
        const wa0 = xr + NW * 0.27 - 1.1;
        const wa1 = xr + NW * 0.27 + 1.1;
        const wb0 = xr + NW * 0.73 - 1.1;
        const wb1 = xr + NW * 0.73 + 1.1;
        gb.box(wa0, y + 2.725, -7.542, wa1, y + 3.24, -7.508, 'facadeGrey');
        gb.box(wb0, y + 2.725, -7.542, wb1, y + 3.24, -7.508, 'facadeGrey');
      });
    }
    if (f > 1) {
      gb.wall({
        ax: 'x',
        c: -7.35,
        t: 0.3,
        a0: -6.5,
        a1: 1.6,
        y0,
        y1,
        yb: y,
        mn: 'plaster',
        mp: 'intWall',
        ops: [
          { a: -5.4, b: -3.2, y0: 0.9, y1: 2.7, k: 'w' },
          { a: -1.7, b: 0.5, y0: 0.9, y1: 2.7, k: 'w' },
        ],
      });
      gb.wall({ ax: 'x', c: -7.35, t: 0.3, a0: 1.6, a1: 6.5, y0, y1, yb: y, mn: 'plaster', mp: 'corWall', ops: [{ a: 2.9, b: 5.3, y0: 2.25, y1: 3.1, k: 'w' }] });
    }

    // --- Side exterior walls (West opens on BOTH 1F and 2F for 2-story YC link; East opens on 1F for YD) ---
    const wop: WallOpening[] = f <= 2 ? [{ a: -1.1, b: 1.1, y0: 0, y1: 2.35, k: 'd' }] : [{ a: -1.1, b: 1.1, y0: 0.9, y1: 2.7, k: 'w' }];
    const eop: WallOpening[] = f === 1 ? [{ a: -1.1, b: 1.1, y0: 0, y1: 2.35, k: 'd' }] : [{ a: -1.1, b: 1.1, y0: 0.9, y1: 2.7, k: 'w' }];
    gb.wall({ ax: 'z', c: -32.85, t: 0.3, a0: -7.2, a1: 1.7, y0, y1, yb: y, mn: 'plaster', mp: 'corWall', ops: wop });
    gb.wall({ ax: 'z', c: -32.85, t: 0.3, a0: 1.7, a1: 7.2, y0, y1, yb: y, mn: 'plaster', mp: 'intWall' });
    gb.wall({ ax: 'z', c: 32.85, t: 0.3, a0: -7.2, a1: 1.7, y0, y1, yb: y, mn: 'corWall', mp: 'plaster', ops: eop });
    gb.wall({ ax: 'z', c: 32.85, t: 0.3, a0: 1.7, a1: 7.2, y0, y1, yb: y, mn: 'intWall', mp: 'plaster' });

    // --- Corridor walls & SanPiN-compliant resized classrooms (54-75 m2) with 1.3m glazed doors ---
    // South-West wing (-32.7 .. -6.0): 3 rooms partitioned on exterior window piers (-22.88, -12.75)
    const swBounds: Array<[number, number, RoomKind]> = [
      [-32.7, -22.88, 'class'], // 54.0 m2 (30 students)
      [-22.88, -12.75, 'class'], // 55.7 m2 (30 students)
      [-12.75, -6.0, 'class'], // 37.1 m2 (15-student language/group room)
    ];
    ops = [];
    swBounds.forEach(([xa, xb, kind], idx) => {
      n++;
      const id = gb.addRoom(f, n, xa + (idx === 0 ? 0 : 0.1), 1.7, xb - 0.1, 7.2, kind);
      ops.push({ a: xa + 0.45, b: xa + 1.75, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' });
      gb.plateX(id, xa + 1.1, 1.6, 1, y);
    });
    gb.wall({ ax: 'x', c: 1.6, a0: -32.7, a1: -6, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall', ops });

    // South-East wing (6.0 .. 32.7):
    // Floor 1: Tiny Nurse room (113) + 104 Chemistry + 105 Geography + 106 Physics
    // Floor 2: 204 Physics + 205 Biology + 206 Informatics (door centered!)
    // Floor 3: 304 Music + 305 Economics + 306 Tarbiya
    ops = [];
    if (f === 1) {
      const idNurse = gb.addRoom(1, 13, 6.1, 1.7, 9.1, 7.2, 'medical');
      ops.push({ a: 6.95, b: 8.1, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' });
      gb.plateX(idNurse, 7.52, 1.6, 1, y);

      const f1SeBounds: Array<[number, number, RoomKind]> = [
        [9.2, 17.6, 'chemistry'], // 104 Kimyo
        [17.6, 25.0, 'class'],    // 105 Geografiya
        [25.0, 32.7, 'physics'],  // 106 Fizika
      ];
      f1SeBounds.forEach(([xa, xb, kind], idx) => {
        n++;
        const id = gb.addRoom(1, n, xa + 0.1, 1.7, xb - (idx === 2 ? 0 : 0.1), 7.2, kind);
        ops.push({ a: xa + 0.55, b: xa + 1.85, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' });
        gb.plateX(id, xa + 1.2, 1.6, 1, y);
      });
    } else {
      const seBounds: Array<[number, number, RoomKind]> = [
        [6.0, 12.75, f === 2 ? 'physics' : 'class'],      // 204 Fizika / 304 Musiqa
        [12.75, 22.88, f === 2 ? 'biology' : 'class'],    // 205 Biologiya / 305 Iqtisodiyot
        [22.88, 32.7, f === 2 ? 'informatics' : 'class'], // 206 Informatika / 306 Tarbiya
      ];
      seBounds.forEach(([xa, xb, kind], idx) => {
        n++;
        const id = gb.addRoom(f, n, xa + 0.1, 1.7, xb - (idx === 2 ? 0 : 0.1), 7.2, kind);
        if (f === 2 && idx === 2) {
          const mid = (xa + xb) / 2;
          ops.push({ a: mid - 0.65, b: mid + 0.65, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' });
          gb.plateX(id, mid, 1.6, 1, y);
        } else {
          ops.push({ a: xa + 0.45, b: xa + 1.75, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' });
          gb.plateX(id, xa + 1.1, 1.6, 1, y);
        }
      });
    }
    gb.wall({ ax: 'x', c: 1.6, a0: 6, a1: 32.7, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall', ops });

    // North-West wing (-27.0 .. -6.5):
    // Floor 1 has NO indoor toilets -> 107 Ona tili, 108 Adabiyot, 109 Tarix (full classrooms!)
    ops = [];
    if (f === 1) {
      const f1NwBounds: Array<[number, number, RoomKind]> = [
        [-27.0, -20.1, 'class'], // 107 Ona tili
        [-20.1, -13.3, 'class'], // 108 Adabiyot
        [-13.3, -6.5, 'class'],  // 109 Tarix
      ];
      f1NwBounds.forEach(([xa, xb, kind]) => {
        n++;
        const id = gb.addRoom(1, n, xa + 0.1, -7.2, xb - 0.1, -1.7, kind);
        ops.push({ a: xa + 0.55, b: xa + 1.85, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' });
        gb.plateX(id, xa + 1.2, -1.6, -1, y);
      });
    } else {
      const nwSpecialKind: RoomKind = f === 2 ? 'informatics' : 'chemistry';
      n++;
      const idBoys = gb.addRoom(f, n, -26.9, -7.2, -23.66, -1.7, 'toiletBoys');
      ops.push({
        a: -25.8,
        b: -24.7,
        y0: 0,
        y1: 2.15,
        k: 'd',
        leaf: -1,
        hinge: 'a',
        genderAccess: 'boy',
        doorLabel: "Hojatxona (O'g'il)",
      });
      gb.plateX(idBoys, -25.25, -1.6, -1, y);

      n++;
      const idGirls = gb.addRoom(f, n, -23.5, -7.2, -20.25, -1.7, 'toiletGirls');
      ops.push({
        a: -22.4,
        b: -21.3,
        y0: 0,
        y1: 2.15,
        k: 'd',
        leaf: -1,
        hinge: 'a',
        genderAccess: 'girl',
        doorLabel: 'Hojatxona (Qiz)',
      });
      gb.plateX(idGirls, -21.85, -1.6, -1, y);

      n++;
      const idBig = gb.addRoom(f, n, -20.07, -7.2, -6.6, -1.7, nwSpecialKind);
      ops.push({ a: -19.5, b: -18.2, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' });
      ops.push({ a: -8.6, b: -7.3, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'b' });
      gb.plateX(idBig, -18.85, -1.6, -1, y);
    }

    // Continuous hollow Elevator Shaft (-6.42 .. -4.38, z = -3.86 .. -1.7) opening to main corridor on every floor.
    // Real animated 3D elevator cabin & sliding landing doors are built in src/world/elevator.ts (ZERO Z-fighting!).
    ops.push({ a: -6.05, b: -4.75, y0: 0, y1: 2.2, k: 'd' });
    gb.plateX('LIFT', -5.4, -1.6, -1, y);
    gb.box(-6.44, y0, -3.9, -4.36, y1, -3.82, 'concrete');
    gb.box(-4.42, y0, -3.84, -4.36, y1, -1.7, 'concrete');
    gb.box(-6.44, y0, -3.84, -6.38, y1, -1.7, 'concrete');
    gb.addCol(-6.45, -3.92, -4.35, -3.76, y0, y1);
    gb.addCol(-4.46, -3.86, -4.35, -1.7, y0, y1);
    gb.addCol(-6.45, -3.86, -6.34, -1.7, y0, y1);

    // Room *10 beside elevator:
    // Floor 1: Open alcove (-4.4 .. -1.6) with clean white wall enclosing lift side & rear cavity!
    // Floor 2: Room 210 Psychologist with FULL FLOOR-TO-CEILING GLASS WALL & GLASS DOOR!
    // Floor 3: Room 310 Teachers' lounge
    n++;
    if (f === 1) {
      gb.wall({ ax: 'x', c: -1.6, a0: -27, a1: -4.4, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall', ops });
      gb.wall({ ax: 'z', c: -4.36, a0: -7.4, a1: -1.6, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });
      gb.lampAt(-3.0, -4.5, y);
    } else if (f === 2) {
      const idPsy = gb.addRoom(2, n, -4.3, -7.2, 1.5, -1.7, 'psychologist');
      gb.wall({ ax: 'x', c: -1.6, a0: -27, a1: -4.4, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall', ops });
      // Full floor-to-ceiling glass storefront wall & clear glass door for Psychologist office (210)
      const gZ = -1.62;
      gb.box(-4.4, y, gZ - 0.04, 1.55, y + 0.08, gZ + 0.04, 'metal');
      gb.box(-4.4, y + 2.98, gZ - 0.04, 1.55, y + 3.25, gZ + 0.04, 'white');
      [-4.38, -2.65, -1.35, 0.1, 1.52].forEach((mx) => {
        gb.box(mx - 0.03, y + 0.08, gZ - 0.035, mx + 0.03, y + 2.98, gZ + 0.035, 'metal');
      });
      gb.box(-2.65, y + 2.18, gZ - 0.035, -1.35, y + 2.24, gZ + 0.035, 'metal');
      gb.box(-4.35, y + 0.08, gZ - 0.012, -2.68, y + 2.98, gZ + 0.012, 'glass');
      gb.box(-2.62, y + 2.24, gZ - 0.012, -1.38, y + 2.98, gZ + 0.012, 'glass');
      gb.box(-1.32, y + 0.08, gZ - 0.012, 0.07, y + 2.98, gZ + 0.012, 'glass');
      gb.box(0.13, y + 0.08, gZ - 0.012, 1.49, y + 2.98, gZ + 0.012, 'glass');
      // Interactive pivoted glass door leaf for Psychologist office (210)
      gb.doors.push({
        ax: 'x',
        c: gZ,
        h: 0.04,
        a: -2.62,
        b: -1.38,
        y0: y,
        y1: y + 2.18,
        leaf: -1,
        hinge: 'a',
        style: 'glass',
        label: '210 Psixolog eshigi',
      });
      gb.addCol(-4.4, gZ - 0.08, -2.65, gZ + 0.08, y, y + 3.2);
      gb.addCol(-1.35, gZ - 0.08, 1.55, gZ + 0.08, y, y + 3.2);
      gb.plateX(idPsy, -2.0, -1.6, -1, y);
    } else {
      const idMid = gb.addRoom(3, n, -4.3, -7.2, 1.5, -1.7, 'teachers');
      ops.push({ a: -3.7, b: -2.4, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' });
      gb.plateX(idMid, -3.05, -1.6, -1, y);
      ops.push({ a: -1.4, b: 1.0, y0: 0.9, y1: 2.5, k: 'w' });
      gb.wall({ ax: 'x', c: -1.6, a0: -27, a1: 1.5, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall', ops });
    }

    // North-East wing (6.5 .. 27.0): 2 spacious 56.4m2 rooms partitioned at x = 16.75
    const neSpecs: Array<[number, number, RoomKind]> = [
      [6.5, 16.75, f === 1 ? 'physics' : f === 2 ? 'biology' : 'physics'],   // 111 Fizika, 211 Biologiya, 311 Fizika
      [16.75, 27.0, f === 1 ? 'class' : f === 2 ? 'chemistry' : 'biology'],  // 112 Matematika, 212 Kimyo, 312 Biologiya
    ];
    ops = [];
    neSpecs.forEach(([xa, xb, kind]) => {
      n++;
      const id = gb.addRoom(f, n, xa + 0.1, -7.2, xb - 0.1, -1.7, kind);
      ops.push({ a: xa + 0.55, b: xa + 1.85, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' });
      gb.plateX(id, xa + 1.2, -1.6, -1, y);
    });
    gb.wall({ ax: 'x', c: -1.6, a0: 6.5, a1: 27, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall', ops });

    // --- Interior partition walls matching per-floor room boundaries ---
    [-22.88, -12.75].forEach((px) => {
      gb.wall({ ax: 'z', c: px, a0: 1.7, a1: 7.2, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    });
    (f === 1 ? [9.2, 17.6, 25.0] : [12.75, 22.88]).forEach((px) => {
      gb.wall({ ax: 'z', c: px, a0: 1.7, a1: 7.2, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    });
    gb.wall({ ax: 'z', c: -6, a0: 1.7, a1: 7.2, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });
    gb.wall({ ax: 'z', c: 6, a0: 1.7, a1: 7.2, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall' });
    gb.wall({ ax: 'z', c: -27, a0: -7.2, a1: -1.5, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall' });
    gb.wall({ ax: 'z', c: 27, a0: -7.2, a1: -1.5, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });
    if (f === 1) {
      gb.wall({ ax: 'z', c: -20.1, a0: -7.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
      gb.wall({ ax: 'z', c: -13.3, a0: -7.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    } else {
      gb.wall({ ax: 'z', c: -23.58, a0: -7.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
      gb.wall({ ax: 'z', c: -20.17, a0: -7.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    }
    gb.wall({ ax: 'z', c: 16.75, a0: -7.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    gb.wall({ ax: 'z', c: -6.5, a0: -7.3, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
    gb.wall({ ax: 'z', c: 6.5, a0: -7.3, a1: -1.5, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall' });

    if (f > 1) {
      gb.wall({ ax: 'z', c: 1.6, a0: -7.2, a1: -1.5, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });
    } else {
      // Back wall behind elevator & open alcove
      gb.wall({ ax: 'x', c: -7.4, a0: -6.6, a1: -1.5, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });
      gb.wall({ ax: 'x', c: -7.4, a0: 1.5, a1: 6.6, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall' });

      // --- Back administrative wing (1st floor) ---
      const WR = 14 / 3;
      const opsW: WallOpening[] = [];
      const opsE: WallOpening[] = [];
      for (let i = 0; i < 3; i++) {
        const zr = -7.5 - WR * (i + 1);
        const kindW: RoomKind = i === 1 ? 'director' : 'office';
        const idW = gb.addRoom(f, 16 + i, -6.2, zr + 0.1, -1.7, zr + WR - 0.1, kindW);
        opsW.push({ a: zr + WR - 1.7, b: zr + WR - 0.5, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'b' });
        gb.plateZ(idW, zr + WR - 1.1, -1.6, -1, y);

        const kindE: RoomKind = i === 2 ? 'server' : 'office';
        const idE = gb.addRoom(f, 19 + i, 1.7, zr + 0.1, 6.2, zr + WR - 0.1, kindE);
        opsE.push({ a: zr + WR - 1.7, b: zr + WR - 0.5, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'b' });
        gb.plateZ(idE, zr + WR - 1.1, 1.6, 1, y);

        if (i < 2) {
          gb.wall({ ax: 'x', c: zr, a0: -6.2, a1: -1.7, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
          gb.wall({ ax: 'x', c: zr, a0: 1.7, a1: 6.2, y0: w0, y1: w1, mn: 'intWall', mp: 'intWall' });
        }
      }
      // B-wing corridor walls + Photo-1 certificate gallery tunnel (stopping before open stair front!)
      gb.wall({ ax: 'z', c: -1.6, a0: -21.2, a1: -2.65, y0: w0, y1: w1, mn: 'intWall', mp: 'corWall', ops: opsW });
      gb.wall({ ax: 'z', c: 1.6, a0: -21.2, a1: -2.95, y0: w0, y1: w1, mn: 'corWall', mp: 'intWall', ops: opsE });
      // Crisp white architectural pillars with warm marble plinth skirts & 5-color directional signs (matching Photo 4!)
      gb.box(-2.06, y, -2.85, -1.52, y + 3.25, -2.55, 'white');
      gb.box(1.52, y, -3.15, 2.06, y + 3.25, -2.85, 'white');
      gb.box(-2.09, y, -2.88, -1.49, y + 0.42, -2.52, 'marbleSteps');
      gb.box(1.49, y, -3.18, 2.09, y + 0.42, -2.82, 'marbleSteps');
      gb.picX('atriumSignL', -2.54, -2.04, -1.54, y + 1.35, y + 2.48, 1, 0.014);
      gb.picX('atriumSignR', -2.84, 1.54, 2.04, y + 1.35, y + 2.48, 1, 0.014);
      gb.box(-4.4, y + 2.58, -2.85, -1.52, y + 3.25, -2.55, 'white');
      gb.box(1.52, y + 2.58, -3.15, 6.45, y + 3.25, -2.85, 'white');
      // Double doorway frame at entrance to Admin Wing B (open leaves looking down corridor)
      gb.box(-1.58, y + 2.32, -7.52, 1.58, y + 3.25, -7.36, 'white');
      gb.box(-1.58, y, -7.52, -1.02, y + 2.34, -7.36, 'white');
      gb.box(1.02, y, -7.52, 1.58, y + 2.34, -7.36, 'white');
      gb.box(-1.04, y, -7.55, -0.96, y + 2.3, -8.38, 'white'); // left open door leaf
      gb.box(0.96, y, -7.55, 1.04, y + 2.3, -8.38, 'white');   // right open door leaf
      // Framed gold certificates mounted in 4 tiers on BOTH gallery walls (exact match to Photo 3!)
      gb.picZ('certs', -1.51, -5.65, -2.95, y + 0.9, y + 2.28, 1, 0.015);
      gb.picZ('certs', 1.51, -5.65, -3.25, y + 0.9, y + 2.28, -1, 0.015);
      [0.94, 1.28, 1.62, 1.96].forEach((syOff) => {
        gb.box(-1.51, y + syOff, -5.7, -1.36, y + syOff + 0.028, -2.92, 'white');
        gb.box(1.36, y + syOff, -5.7, 1.51, y + syOff + 0.028, -3.22, 'white');
      });

      const wo: WallOpening[] = [];
      for (let i = 0; i < 3; i++) {
        const zr = -7.5 - WR * (i + 0.5);
        wo.push({ a: zr - 1.1, b: zr + 1.1, y0: 0.9, y1: 2.7, k: 'w' });
      }
      gb.wall({ ax: 'z', c: -6.35, t: 0.3, a0: -21.5, a1: -7.5, y0, y1, yb: y, mn: 'plaster', mp: 'intWall', ops: wo });
      gb.wall({ ax: 'z', c: 6.35, t: 0.3, a0: -21.5, a1: -7.5, y0, y1, yb: y, mn: 'intWall', mp: 'plaster', ops: wo });
      gb.wall({ ax: 'x', c: -21.35, t: 0.3, a0: -6.2, a1: -1.7, y0, y1, yb: y, mn: 'plaster', mp: 'intWall' });
      gb.wall({ ax: 'x', c: -21.35, t: 0.3, a0: 1.7, a1: 6.2, y0, y1, yb: y, mn: 'plaster', mp: 'intWall' });
      gb.wall({ ax: 'x', c: -21.35, t: 0.3, a0: -1.7, a1: 1.7, y0, y1, yb: y, mn: 'plaster', mp: 'corWall', ops: [{ a: -1.0, b: 1.0, y0: 0, y1: 2.4, k: 'd' }] });
      for (let k = -19; k <= -9; k += 5) gb.lampAt(0, k, y);
      gb.lampAt(0, -3.4, y);
      gb.lampAt(0, -5.8, y);
    }
  }

  // Room interiors (specialized classrooms, labs, 45-PC informatics, robotics, IELTS, library, restrooms, offices)
  gb.rooms.forEach((r) => {
    populateRoomInterior(gb, r, floorY(r.f));
  });

  // Three staircases (center open staircase uses tempered glass + stainless balustrade)
  buildStair(gb, -32.7, -27.1, false);
  buildStair(gb, 1.7, 6.4, true);
  buildStair(gb, 27.1, 32.7, false);

  // --- Two-story entrance atrium (K1/K2) matching real atrium photographs (Photo 3 & Photo 4!) ---
  const y2 = floorY(2);
  const yc = floorY(3) - 0.25;
  // Dark speckled granite-terrazzo radial inlay on atrium floor (clean vertical clearance above slab)
  gb.quad('atriumFloor', [-4.6, L1 + 0.014, 6.8], [4.6, L1 + 0.014, 6.8], [4.6, L1 + 0.014, 2.0], [-4.6, L1 + 0.014, 2.0], 0, 1, 0, [-4.6, -6.8], [4.6, -6.8], [4.6, -2.0], [-4.6, -2.0]);
  // Crisp white 2nd-floor balcony fascia with centered live working 3D wall clock & flanking gold quotes
  gb.box(-6, y2 - 0.86, 1.5, 6, y2, 1.72, 'white');
  gb.picX('atriumFascia', 1.72, -5.85, -3.12, y2 - 0.82, y2 - 0.06, 1, 0.012);
  gb.picX('atriumFasciaR', 1.72, 3.12, 5.85, y2 - 0.82, y2 - 0.06, 1, 0.012);
  gb.liveClocks.push({ x: 0, y: y2 - 0.42, z: 1.73, nx: 0, nz: 1, radius: 0.36 });
  // Authentic stainless steel multi-bar horizontal balcony railing (matching Photo 4!)
  gb.hrailX(-5.95, 5.95, 1.78, y2);
  gb.box(-5.95, y2 + 0.34, 1.765, 5.95, y2 + 0.37, 1.795, 'rail');
  gb.box(-5.95, y2 + 0.62, 1.765, 5.95, y2 + 0.65, 1.795, 'rail');
  // Top horizontal emerald-green Uzbek ikat header beam across entire atrium width (Photo 4!)
  gb.box(-6, yc - 0.5, 1.5, 6, yc, 1.72, 'white');
  gb.picX('ikatG', 1.72, -6, 6, yc - 0.45, yc - 0.05, 1, 0.014);

  // Two tall square white atrium columns inlaid with Khan-Atlas (left) & Blue Adras (right) ikat + marble plinth skirts (Photo 4!)
  [
    [-3.0, 'ikatM'],
    [2.4, 'ikatB'],
  ].forEach(([cx, mat]) => {
    const x = cx as number;
    gb.box(x, L1, 1.74, x + 0.6, yc, 2.34, 'white');
    // Vibrant national ikat strip inlaid on the front south face with crisp white structural column borders
    gb.picX(mat as string, 2.34, x + 0.08, x + 0.52, L1 + 0.44, yc - 0.04, 1, 0.014);
    // Warm beige marble plinth skirt around column base
    gb.box(x - 0.04, L1, 1.7, x + 0.64, L1 + 0.42, 2.38, 'marbleSteps');
    gb.addCol(x - 0.04, 1.7, x + 0.64, 2.38, L1, yc);
  });

  // --- Stage 2: Main Entrance Glazed Double Doors + Interior Aluminum-and-Glass Vestibule (Tambur) ---
  {
    const tz0 = 5.66;
    const tz1 = 7.22;
    const tx = 1.82;
    const tTop = L1 + 2.66;
    // Aluminum-framed tempered glass side walls of vestibule
    [-tx, tx].forEach((sx) => {
      gb.box(sx - 0.035, L1, tz0, sx + 0.035, tTop, tz0 + 0.06, 'rail');
      gb.box(sx - 0.035, L1, tz1 - 0.06, sx + 0.035, tTop, tz1, 'rail');
      gb.box(sx - 0.035, L1, tz0, sx + 0.035, L1 + 0.14, tz1, 'rail');
      gb.box(sx - 0.035, tTop - 0.08, tz0, sx + 0.035, tTop, tz1, 'rail');
      gb.box(sx - 0.012, L1 + 0.14, tz0 + 0.06, sx + 0.012, tTop - 0.08, tz1 - 0.06, 'glass');
      gb.addCol(sx - 0.05, tz0, sx + 0.05, tz1, L1, tTop);
    });
    // Vestibule aluminum transom header + glass skylight ceiling
    gb.box(-tx - 0.04, tTop, tz0 - 0.04, tx + 0.04, tTop + 0.08, tz1 + 0.04, 'rail');
    gb.box(-tx + 0.04, tTop + 0.02, tz0 + 0.04, tx - 0.04, tTop + 0.05, tz1 - 0.04, 'glass');
    // Inner vestibule flanking sidelights beside inner double doors
    gb.box(-tx, L1, tz0 - 0.035, -1.52, tTop, tz0 + 0.035, 'rail');
    gb.box(1.52, L1, tz0 - 0.035, tx, tTop, tz0 + 0.035, 'rail');
    gb.addCol(-tx, tz0 - 0.05, -1.52, tz0 + 0.05, L1, tTop);
    gb.addCol(1.52, tz0 - 0.05, tx, tz0 + 0.05, L1, tTop);
    // Recessed non-slip entrance dirt-trap mat inside vestibule
    gb.box(-1.46, L1 + 0.008, tz0 + 0.18, 1.46, L1 + 0.024, tz1 - 0.18, 'rubberMat');
    // Outer double glazed entrance doors (at z = 7.34, opening smoothly on approach or E)
    gb.doors.push(
      { ax: 'x', c: 7.34, h: 0.06, a: -1.54, b: -0.02, y0: L1, y1: L1 + 2.54, leaf: 1, hinge: 'a', style: 'entranceGlass', label: 'Asosiy kirish eshigi' },
      { ax: 'x', c: 7.34, h: 0.06, a: 0.02, b: 1.54, y0: L1, y1: L1 + 2.54, leaf: 1, hinge: 'b', style: 'entranceGlass', label: 'Asosiy kirish eshigi' },
      // Inner vestibule double glazed doors (at z = 5.66)
      { ax: 'x', c: tz0, h: 0.06, a: -1.5, b: -0.02, y0: L1, y1: L1 + 2.54, leaf: -1, hinge: 'a', style: 'entranceGlass', label: 'Tambur eshigi' },
      { ax: 'x', c: tz0, h: 0.06, a: 0.02, b: 1.5, y0: L1, y1: L1 + 2.54, leaf: -1, hinge: 'b', style: 'entranceGlass', label: 'Tambur eshigi' },
    );
  }

  gb.lampAt(-3, 4.4, y2);
  gb.lampAt(3, 4.4, y2);
  // Tall white tapered Ficus planters directly in front of the two ikat columns (exact match to Photo 4!) + corners
  gb.plants.push([-2.72, L1, 2.68], [2.72, L1, 2.68], [-5.4, L1, 6.4], [5.4, L1, 6.4], [5.4, floorY(3), 6.2]);

  // Sculpted 3D Conical Draped Indoor Ceremonial Flags flanking central gallery entrance (matching Photos 3 & 4!)
  gb.indoorFlags.push(
    { x: -1.78, y: L1, z: -2.28, mat: 'flagSch', yaw: 0.25 },
    { x: 1.78, y: L1, z: -2.55, mat: 'flagUz', yaw: -0.25 },
  );
  // Inspirational quote display on the open left alcove back wall (matching Photo 1 background)
  gb.picX('atriumFascia', -7.28, -4.15, -1.75, L1 + 1.25, L1 + 2.2, 1, 0.015);

  // Step 2: Populate modern corridor fixtures, atrium reception/info screen, lockers, benches & safety signage
  buildCorridorAndAtriumDetails(gb);

  // --- Cornice, main hip roof, and dark granite plinth (offset cleanly proud of outer walls & capped at 0.74m -> ZERO Z-fighting!) ---
  gb.box(-33.4, ROOF_Y, -7.9, 33.4, ROOF_Y + 0.52, 7.9, { d: 'white', ny: 'ceiling' });
  gb.hip(-33.75, -8.25, 33.75, 8.25, ROOF_Y + 0.52, 2.75, 'roof');
  gb.box(-6.85, 4.0, -21.85, 6.85, 4.4, -7.5, { d: 'white', ny: 'ceiling' });
  gb.hip(-7.2, -22.2, 7.2, -7.5, 4.4, 1.9, 'roof', true);

  gb.box(-33.06, 0, 7.508, -7, 0.74, 7.568, 'plinth');
  gb.box(7, 0, 7.508, 33.06, 0.74, 7.568, 'plinth');
  gb.box(-33.06, 0, -7.568, -6.5, 0.74, -7.508, 'plinth');
  gb.box(6.5, 0, -7.568, 33.06, 0.74, -7.508, 'plinth');
  gb.box(-33.06, 0, -7.5, -33.008, 0.74, -2, 'plinth');
  gb.box(-33.06, 0, 2, -33.008, 0.74, 7.5, 'plinth');
  gb.box(33.008, 0, -7.5, 33.06, 0.74, -2, 'plinth');
  gb.box(33.008, 0, 2, 33.06, 0.74, 7.5, 'plinth');
  gb.box(-6.568, 0, -21.5, -6.508, 0.74, -7.5, 'plinth');
  gb.box(6.508, 0, -21.5, 6.568, 0.74, -7.5, 'plinth');

  // Seamless doorway floor threshold slabs bridging exterior walls (no overlap with corridor tiles)
  gb.box(-1.62, 0.45, 7.20, 1.62, L1 - 0.002, 7.50, { d: 'concrete', py: 'marbleSteps' });
  gb.box(-1.02, 0.45, -21.50, 1.02, L1 - 0.002, -21.20, { d: 'concrete', py: 'marbleSteps' });

  // --- Front marble porch, wide terrace wings, stainless railings & 5 marble steps ---
  gb.box(-13.5, 0, 7.5, 13.5, L1, 10.6, { d: 'plinth', py: 'marbleSteps' });
  gb.addPlat(-13.5, 7.15, 13.5, 10.6, L1);
  gb.addCol(-13.5, 7.5, -7, 10.6, 0, 0.6);
  gb.addCol(7, 7.5, 13.5, 10.6, 0, 0.6);

  gb.box(-7, 0, 10.6, 7, L1, 13.0, { d: 'plinth', py: 'marbleSteps' });
  gb.addPlat(-7, 10.6, 7, 13.0, L1);
  gb.addCol(-7, 10.6, 7, 13.0, 0, 0.5);

  // Stainless steel railings along porch terrace wings (open cleanly on the EAST end at x = 13.5 for smooth straight ramp!)
  gb.hrailX(-13.4, -6.4, 10.52, L1);
  gb.hrailX(6.4, 13.45, 10.52, L1);
  gb.hrailZ(7.6, 10.52, -13.42, L1);

  // Smooth straight EAST-facing accessibility ramp (NO steps, NO turn! Exits straight +X from porch x=13.5 down to x=21.0)
  {
    const rxTop = 13.5;
    const rxBot = 21.0;
    const rz0 = 7.72;
    const rz1 = 10.42;
    const dx = rxBot - rxTop;
    const len = Math.hypot(dx, L1);
    const nx = L1 / len;
    const ny = dx / len;
    const baseY = 0.06;

    // Continuous smooth marble sloped riding surface (wheelchair & stroller friendly)
    gb.quad(
      'marbleSteps',
      [rxTop, L1, rz1],
      [rxBot, baseY, rz1],
      [rxBot, baseY, rz0],
      [rxTop, L1, rz0],
      nx,
      ny,
      0,
      [0, 0],
      [len, 0],
      [len, rz1 - rz0],
      [0, rz1 - rz0],
    );
    // Solid sloped side cheek faces (south & north) closing the wedge cleanly down to courtyard paving
    gb.quad(
      'plinth',
      [rxTop, 0, rz1],
      [rxBot, 0, rz1],
      [rxBot, baseY, rz1],
      [rxTop, L1, rz1],
      0,
      0,
      1,
      [rxTop, 0],
      [rxBot, 0],
      [rxBot, baseY],
      [rxTop, L1],
    );
    gb.quad(
      'plinth',
      [rxBot, 0, rz0],
      [rxTop, 0, rz0],
      [rxTop, L1, rz0],
      [rxBot, baseY, rz0],
      0,
      0,
      -1,
      [rxBot, 0],
      [rxTop, 0],
      [rxTop, L1],
      [rxBot, baseY],
    );
    // Smooth low edge safety curbs along north & south ramp borders
    gb.quad(
      'concrete',
      [rxTop, L1 + 0.06, rz1],
      [rxBot, baseY + 0.06, rz1],
      [rxBot, baseY + 0.06, rz1 - 0.1],
      [rxTop, L1 + 0.06, rz1 - 0.1],
      nx,
      ny,
      0,
      [0, 0],
      [len, 0],
      [len, 0.1],
      [0, 0.1],
    );
    gb.quad(
      'concrete',
      [rxTop, L1 + 0.06, rz0 + 0.1],
      [rxBot, baseY + 0.06, rz0 + 0.1],
      [rxBot, baseY + 0.06, rz0],
      [rxTop, L1 + 0.06, rz0],
      nx,
      ny,
      0,
      [0, 0],
      [len, 0],
      [len, 0.1],
      [0, 0.1],
    );
    // Smooth continuous X-axis ramp surface for walking/rolling
    gb.addRampX(rxTop - 0.05, rz0, rxBot + 0.05, rz1, L1, baseY);
    // Brushed stainless steel accessibility handrails flanking north & south sides
    railSlopeX(gb, rz0 + 0.05, rxTop, L1, rxBot, baseY);
    railSlopeX(gb, rz1 - 0.05, rxTop, L1, rxBot, baseY);
    gb.addCol(rxTop, rz0 - 0.05, rxBot, rz0 + 0.12, 0, 1.3);
    gb.addCol(rxTop, rz1 - 0.12, rxBot, rz1 + 0.05, 0, 1.3);
  }

  // Cheek walls flanking front marble stairs
  gb.box(-6.1, 0, 13.0, -5.5, L1 + 0.14, 15.1, { d: 'marbleSteps', py: 'marbleSteps' });
  gb.box(5.5, 0, 13.0, 6.1, L1 + 0.14, 15.1, { d: 'marbleSteps', py: 'marbleSteps' });
  gb.addCol(-6.1, 13.0, -5.5, 15.1, 0, 1.0);
  gb.addCol(5.5, 13.0, 6.1, 15.1, 0, 1.0);

  // 5 marble-tiled front entrance steps
  for (let k = 0; k < 5; k++) {
    const h = L1 - 0.15 * (k + 1);
    if (h > 0.01) {
      gb.box(-5.5, 0, 13 + k * 0.42, 5.5, h, 13 + (k + 1) * 0.42, 'marbleSteps');
    }
  }
  gb.addRamp(-5.5, 13, 5.5, 15.1, L1, 0);

  // Back administrative wing steps
  gb.box(-2.5, 0, -23.6, 2.5, L1, -21.5, { d: 'plinth', py: 'marbleSteps' });
  gb.addPlat(-2.5, -23.6, 2.5, -21.5, L1);
  gb.addCol(-2.5, -23.6, 2.5, -21.5, 0, 0.5);
  for (let k = 0; k < 4; k++) {
    gb.box(-2, 0, -23.6 - (k + 1) * 0.45, 2, L1 - 0.15 * (k + 1), -23.6 - k * 0.45, 'marbleSteps');
  }
  gb.addRamp(-2, -25.85, 2, -23.6, 0, L1);
}

function buildLink(
  gb: GeometryBuilder,
  xa: number,
  xb: number,
  label: string,
  farX: number,
  s: number,
  twoStory = false,
): void {
  const mid = (xa + xb) / 2;
  const dop: WallOpening[] = [{ a: mid - 0.75, b: mid + 0.75, y0: 0, y1: 2.3, k: 'd' }];
  const f2Y = floorY(2); // 4.25m

  // 1st floor enclosed connecting bridge (trimmed cleanly at building walls & steps -> ZERO z-fighting!)
  gb.box(xa + 0.01, 0.45, -1.7, xb - 0.01, L1, 1.7, { d: 'concrete', py: 'corTile' });
  gb.box(xa - 0.28, 0.45, -1.15, xa + 0.01, L1 - 0.003, 1.15, { d: 'concrete', py: 'marbleSteps' });
  gb.box(xb - 0.01, 0.45, -1.15, xb + 0.28, L1 - 0.003, 1.15, { d: 'concrete', py: 'marbleSteps' });
  gb.box(mid - 0.78, 0.45, 1.7, mid + 0.78, L1 - 0.003, 1.99, { d: 'concrete', py: 'marbleSteps' });
  gb.box(mid - 0.78, 0.45, -1.99, mid + 0.78, L1 - 0.003, -1.7, { d: 'concrete', py: 'marbleSteps' });
  gb.addPlat(xa - 0.35, -1.7, xb + 0.35, 1.7, L1);
  gb.wall({ ax: 'x', c: 1.85, t: 0.3, a0: xa, a1: xb, y0: 0, y1: 4.0, yb: L1, mn: 'corWall', mp: 'plaster', ops: dop });
  gb.wall({ ax: 'x', c: -1.85, t: 0.3, a0: xa, a1: xb, y0: 0, y1: 4.0, yb: L1, mn: 'plaster', mp: 'corWall', ops: dop });
  gb.lampAt(mid - 1.6, 0, L1);
  gb.lampAt(mid + 1.6, 0, L1);
  gb.plateZ(label, 0, farX - s * 0.1, s, L1);

  if (twoStory) {
    // 2nd floor enclosed glazed skybridge (YC connects Main Building 2F directly to Left Block 2F!)
    gb.box(xa + 0.01, f2Y - 0.25, -1.7, xb - 0.01, f2Y, 1.7, { d: 'concrete', py: 'corTile', ny: 'ceiling' });
    gb.box(xa - 0.28, f2Y - 0.25, -1.15, xa + 0.01, f2Y - 0.003, 1.15, { d: 'concrete', py: 'marbleSteps', ny: 'ceiling' });
    gb.box(xb - 0.01, f2Y - 0.25, -1.15, xb + 0.28, f2Y - 0.003, 1.15, { d: 'concrete', py: 'marbleSteps', ny: 'ceiling' });
    gb.addPlat(xa - 0.35, -1.7, xb + 0.35, 1.7, f2Y);
    const wops2: WallOpening[] = [
      { a: xa + 0.8, b: mid - 0.35, y0: 0.9, y1: 2.65, k: 'w' },
      { a: mid + 0.35, b: xb - 0.8, y0: 0.9, y1: 2.65, k: 'w' },
    ];
    gb.wall({ ax: 'x', c: 1.85, t: 0.3, a0: xa, a1: xb, y0: f2Y - 0.25, y1: f2Y + 3.5, yb: f2Y, mn: 'corWall', mp: 'plaster', ops: wops2 });
    gb.wall({ ax: 'x', c: -1.85, t: 0.3, a0: xa, a1: xb, y0: f2Y - 0.25, y1: f2Y + 3.5, yb: f2Y, mn: 'plaster', mp: 'corWall', ops: wops2 });
    gb.box(xa, f2Y + 3.5, -2.3, xb, f2Y + 3.78, 2.3, { d: 'white', ny: 'ceiling' });
    gb.gable(xa, -2.45, xb, 2.45, f2Y + 3.78, 0.95, 'roof');
    gb.lampAt(mid - 1.6, 0, f2Y);
    gb.lampAt(mid + 1.6, 0, f2Y);
    gb.plateZ('2-QAVAT · ZAL', 0, farX - s * 0.1, s, f2Y);
  } else {
    gb.box(xa, 4.0, -2.3, xb, 4.25, 2.3, { d: 'white', ny: 'ceiling' });
    gb.gable(xa, -2.45, xb, 2.45, 4.25, 0.95, 'roof');
  }

  // Side courtyard entry steps for 1st floor bridge
  [1, -1].forEach((d) => {
    const za = d * 2.0;
    const zb = d * 3.5;
    gb.box(mid - 1.6, 0, za, mid + 1.6, L1, zb, { d: 'plinth', py: 'marbleSteps' });
    gb.addPlat(mid - 1.6, Math.min(za, zb) - 0.2, mid + 1.6, Math.max(za, zb) + 0.2, L1);
    gb.addCol(mid - 1.6, za, mid + 1.6, zb, 0, 0.5);
    for (let k = 0; k < 4; k++) {
      gb.box(mid - 1.3, 0, zb + d * k * 0.45, mid + 1.3, L1 - 0.15 * (k + 1), zb + d * (k + 1) * 0.45, 'marbleSteps');
    }
    if (d > 0) gb.addRamp(mid - 1.3, 3.5, mid + 1.3, 5.75, L1, 0);
    else gb.addRamp(mid - 1.3, -5.75, mid + 1.3, -3.5, 0, L1);
    gb.box(mid - 1.75, 3.05, za, mid + 1.75, 3.2, d * 3.75, 'white');
    [-1.6, 1.6].forEach((o) => {
      gb.box(mid + o - 0.04, L1, zb - d * 0.12, mid + o + 0.04, 3.05, zb - d * 0.04, 'rail');
    });
    if (d > 0) gb.pave(mid - 1.3, 5.3, mid + 1.3, 9.5);
    else gb.pave(mid - 1.3, -9.5, mid + 1.3, -5.3);
  });
}

function buildGym(gb: GeometryBuilder): void {
  // North-South elongated Sports Complex matching aerial red outline (x: 40..66, z: -32..9 -> 26m x 41m!):
  // - Generous 12m long entry corridor (x: 40..52, z: -1.7..1.7) continuing from YD
  //   * Left (-z, back): spacious Boys' (47 m2) & Girls' (48 m2) Changing Rooms (z = -10.0..-1.7)
  //   * Right (+z, front): PE Teacher's Office (40 m2) & Chess/Ping-Pong Room (41 m2) (z = 1.7..8.7)
  // - Huge open Sports Hall (x: 52..66, z: -32..9 + open north-west fitness bay x: 40..52, z: -32..-10.2)
  //   * Vibrant painted royal-blue/emerald-green/orange multi-sport Basketball & Volleyball Court
  //   * Right (+z): Far-right Boxing Ring + Weightlifting zone with large wall mirror
  //   * Left (-z): Pull-up bars (turnik), parallel bars (brusya), Swedish wall bars, mats & center north exit door!
  const X0 = 40;
  const X_HALL = 52.0;
  const X1 = 66;
  const Z0 = -32;
  const Z1 = 9;
  const Z_ROOMS_N = -10.0;
  const H = 8.6;
  const y = L1;
  const yc = y + 3.25;

  const wins = (a0: number, a1: number, n: number): WallOpening[] => {
    const o: WallOpening[] = [];
    for (let k = 0; k < n; k++) {
      const c = a0 + ((a1 - a0) * (k + 0.5)) / n;
      o.push({ a: c - 1.15, b: c + 1.15, y0: 2.65, y1: 6.65, k: 'w' });
    }
    return o;
  };

  // Floor slabs (plinth ends below L1 so ZERO Z-fighting!)
  gb.box(X0 + 0.3, 0.45, Z_ROOMS_N, X_HALL, y, Z1 - 0.3, { d: 'concrete', py: 'corTile' });
  gb.addPlat(X0 + 0.3, Z_ROOMS_N, X_HALL, Z1 - 0.3, y);
  gb.box(X0 + 0.3, 0.45, Z0 + 0.3, X_HALL, y, Z_ROOMS_N, { d: 'concrete', py: 'gymFloor' });
  gb.addPlat(X0 + 0.3, Z0 + 0.3, X_HALL, Z_ROOMS_N, y);
  gb.box(X_HALL, 0.45, Z0 + 0.3, X1 - 0.3, y, Z1 - 0.3, { d: 'concrete', py: 'gymFloor' });
  gb.addPlat(X_HALL, Z0 + 0.3, X1 - 0.3, Z1 - 0.3, y);

  // Exterior walls of the north-south Sports Complex
  gb.wall({
    ax: 'z',
    c: X0 + 0.15,
    t: 0.3,
    a0: Z0,
    a1: Z1,
    y0: 0,
    y1: H,
    yb: y,
    mn: 'plaster',
    mp: 'corWall',
    ops: [
      { a: -1.1, b: 1.1, y0: 0, y1: 2.35, k: 'd' },
      ...wins(Z0, Z_ROOMS_N, 4),
    ],
  });
  gb.wall({ ax: 'z', c: X1 - 0.15, t: 0.3, a0: Z0, a1: Z1, y0: 0, y1: H, yb: y, mn: 'gymWall', mp: 'plaster', ops: wins(Z0, Z1, 8) });
  gb.wall({
    ax: 'x',
    c: Z1 - 0.15,
    t: 0.3,
    a0: X0 + 0.3,
    a1: X1 - 0.3,
    y0: 0,
    y1: H,
    yb: y,
    mn: 'gymWall',
    mp: 'plaster',
    ops: [
      { a: 41.6, b: 44.2, y0: 0.9, y1: 2.6, k: 'w' },
      { a: 47.4, b: 50.0, y0: 0.9, y1: 2.6, k: 'w' },
      ...wins(X_HALL, X1, 3),
    ],
  });
  // North (-z, back) exterior wall with center exit door leading to backyard!
  gb.wall({
    ax: 'x',
    c: Z0 + 0.15,
    t: 0.3,
    a0: X0 + 0.3,
    a1: X1 - 0.3,
    y0: 0,
    y1: H,
    yb: y,
    mn: 'plaster',
    mp: 'gymWall',
    ops: [
      { a: 52.0, b: 54.0, y0: 0, y1: 2.25, k: 'd' },
      ...wins(X0 + 0.5, X1 - 0.5, 5),
    ],
  });
  // Back exterior exit steps down to rear walkway + threshold floor bridge
  gb.box(51.95, 0.45, Z0 - 0.02, 54.05, y, Z0 + 0.32, { d: 'concrete', py: 'gymFloor' });
  gb.box(51.6, 0, Z0 - 1.6, 54.4, y, Z0, { d: 'plinth', py: 'marbleSteps' });
  gb.addPlat(51.6, Z0 - 1.6, 54.4, Z0 + 0.35, y);
  for (let k = 0; k < 4; k++) {
    gb.box(51.8, 0, Z0 - 1.6 - (k + 1) * 0.42, 54.2, y - 0.16 * (k + 1), Z0 - 1.6 - k * 0.42, 'marbleSteps');
  }
  gb.addRamp(51.8, Z0 - 3.3, 54.2, Z0 - 1.6, 0, y);

  // --- 1. Generous 12m West Entry Corridor + Spacious Changing / PE / Chess Rooms (x = 40.3 .. 52.0) ---
  gb.box(X0 + 0.3, yc, Z_ROOMS_N, X_HALL + 0.1, yc + 0.22, Z1 - 0.3, { d: 'white', ny: 'ceiling' });
  gb.lampAt(42.5, 0, y);
  gb.lampAt(46.0, 0, y);
  gb.lampAt(49.5, 0, y);

  // Partition wall between West Entry Wing and Main Sports Hall (x = X_HALL = 52.0, z = Z_ROOMS_N..Z1) with wide double door
  gb.wall({
    ax: 'z',
    c: X_HALL,
    a0: Z_ROOMS_N,
    a1: Z1 - 0.3,
    y0: y,
    y1: H,
    yb: y,
    mn: 'corWall',
    mp: 'gymWall',
    ops: [{ a: -1.35, b: 1.35, y0: 0, y1: 2.35, k: 'd' }],
  });
  gb.plateZ('SPORT ZALI', 0, X_HALL - 0.12, 1, y);

  // North wall of the changing room block (z = Z_ROOMS_N = -10.0, x = 40.3..52.0) facing into the north workout bay
  gb.wall({ ax: 'x', c: Z_ROOMS_N, a0: X0 + 0.3, a1: X_HALL, y0: y, y1: H, mn: 'gymWall', mp: 'intWall' });

  // Corridor North wall (z = -1.7): Boys' & Girls' Spacious Changing Rooms (each 5.8m x 8.3m = 48 m2!)
  gb.wall({
    ax: 'x',
    c: -1.7,
    a0: X0 + 0.3,
    a1: X_HALL - 0.1,
    y0: y,
    y1: yc,
    yb: y,
    mn: 'intWall',
    mp: 'corWall',
    ops: [
      { a: 42.3, b: 43.6, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' },
      { a: 48.2, b: 49.5, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' },
    ],
  });
  gb.plateX("KIYINISH (O'G'IL)", 42.95, -1.7, -1, y);
  gb.plateX('KIYINISH (QIZ)', 48.85, -1.7, -1, y);
  gb.wall({ ax: 'z', c: 46.1, a0: Z_ROOMS_N, a1: -1.7, y0: y, y1: yc, mn: 'intWall', mp: 'intWall' });

  [
    [40.4, 46.0],
    [46.2, 51.8],
  ].forEach(([cx0, cx1], idx) => {
    const lockerMat = idx === 0 ? 'lockerBlue' : 'lockerGrey';
    gb.box(cx0 + 0.15, y, -9.4, cx0 + 0.65, y + 1.9, -2.5, lockerMat);
    gb.box(cx1 - 0.65, y, -9.4, cx1 - 0.15, y + 1.9, -2.5, lockerMat);
    const mx = (cx0 + cx1) / 2;
    // Two parallel changing benches down the spacious changing room
    [mx - 0.9, mx + 0.9].forEach((bx) => {
      gb.box(bx - 0.24, y + 0.42, -8.8, bx + 0.24, y + 0.47, -3.2, 'benchWood');
      gb.box(bx - 0.18, y, -8.5, bx + 0.18, y + 0.42, -8.44, 'metal');
      gb.box(bx - 0.18, y, -3.56, bx + 0.18, y + 0.42, -3.5, 'metal');
      gb.addCol(bx - 0.25, -8.8, bx + 0.25, -3.2, y, y + 0.6);
    });
    gb.box(mx - 1.3, y + 0.95, Z_ROOMS_N + 0.12, mx + 1.3, y + 2.15, Z_ROOMS_N + 0.17, 'mirror');
    gb.lampAt(mx, -4.4, y);
    gb.lampAt(mx, -7.8, y);
  });

  // Corridor South wall (z = 1.7): PE Teacher's Office & Chess/Table Tennis Room (each 5.8m x 7.0m = 40 m2!)
  gb.wall({
    ax: 'x',
    c: 1.7,
    a0: X0 + 0.3,
    a1: X_HALL - 0.1,
    y0: y,
    y1: yc,
    yb: y,
    mn: 'corWall',
    mp: 'intWall',
    ops: [
      { a: 42.3, b: 43.6, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' },
      { a: 48.2, b: 49.5, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' },
    ],
  });
  gb.plateX('JISM. TARBIYA', 42.95, 1.7, 1, y);
  gb.plateX('SHAXMAT / TENNIS', 48.85, 1.7, 1, y);
  gb.wall({ ax: 'z', c: 46.1, a0: 1.7, a1: Z1 - 0.3, y0: y, y1: yc, mn: 'intWall', mp: 'intWall' });

  // Room 1: PE Teacher's Office (x = 40.4..46.0, z = 1.8..8.7)
  {
    gb.box(41.2, y + 0.72, 5.4, 43.1, y + 0.76, 6.4, 'desk');
    gb.box(41.25, y, 5.45, 41.32, y + 0.72, 6.35, 'metal');
    gb.box(43.0, y, 5.45, 43.07, y + 0.72, 6.35, 'metal');
    addPcWorkstation(gb, {
      id: 'pe-office-pc',
      label: "Jismoniy tarbiya o'qituvchi kompyuteri",
      deskTopY: y + 0.76,
      floorY: y,
      sx: 42.1,
      sz: 5.66,
      nx: 0,
      nz: 1,
      screenW: 0.5,
      screenH: 0.3,
      withTower: true,
    });
    // Grounded 5-star executive swivel chair facing desk (-z)
    addSwivelChair(gb, 42.1, y, 6.72, 0, -1, 'chairNavy', { executive: true });
    gb.box(40.45, y, 2.2, 41.0, y + 2.1, 4.8, { d: 'wood', px: 'bookshelf' });
    gb.box(45.1, y, 2.5, 45.9, y + 1.65, 5.8, 'lockerBlue');
    gb.picZ('certs', 45.96, 5.9, 8.2, y + 1.15, y + 2.25, -1, 0.01);
    gb.lampAt(43.2, 3.8, y);
    gb.lampAt(43.2, 6.8, y);
  }

  // Room 2: Chess & Table Tennis Room (x = 46.2..51.8, z = 1.8..8.7)
  {
    [
      [47.4, 3.2],
      [49.8, 3.2],
      [47.4, 4.8],
      [49.8, 4.8],
    ].forEach(([cx, cz]) => {
      gb.box(cx - 0.44, y + 0.72, cz - 0.44, cx + 0.44, y + 0.76, cz + 0.44, { d: 'desk', py: 'chessBoard' });
      gb.box(cx - 0.045, y + 0.03, cz - 0.045, cx + 0.045, y + 0.72, cz + 0.045, 'metal');
      gb.box(cx - 0.24, y, cz - 0.24, cx + 0.24, y + 0.035, cz + 0.24, 'metal');
      gb.box(cx - 0.25, y + 0.76, cz - 0.28, cx + 0.25, y + 0.83, cz - 0.2, 'white');
      gb.box(cx - 0.25, y + 0.76, cz + 0.2, cx + 0.25, y + 0.83, cz + 0.28, 'metal');
      // Grounded 4-leg chess chairs facing each table
      addStudentChair(gb, cx, y, cz - 0.65, 0, 1, 'chairOrange', 0.92);
      addStudentChair(gb, cx, y, cz + 0.65, 0, -1, 'chairOrange', 0.92);
    });
    // Full regulation Ping-Pong table
    const tx0 = 47.4;
    const tx1 = 50.14;
    const tz0 = 6.2;
    const tz1 = 7.72;
    gb.box(tx0, y + 0.74, tz0, tx1, y + 0.79, tz1, 'pingPongBlue');
    gb.box(tx0 + 0.04, y + 0.792, (tz0 + tz1) / 2 - 0.012, tx1 - 0.04, y + 0.795, (tz0 + tz1) / 2 + 0.012, 'white');
    gb.box((tx0 + tx1) / 2 - 0.01, y + 0.79, tz0 - 0.05, (tx0 + tx1) / 2 + 0.01, y + 0.94, tz1 + 0.05, 'net');
    gb.box((tx0 + tx1) / 2 - 0.015, y + 0.93, tz0 - 0.05, (tx0 + tx1) / 2 + 0.015, y + 0.955, tz1 + 0.05, 'white');
    [tx0 + 0.28, tx1 - 0.28].forEach((lx) => {
      [tz0 + 0.2, tz1 - 0.2].forEach((lz) => {
        gb.box(lx - 0.025, y, lz - 0.025, lx + 0.025, y + 0.74, lz + 0.025, 'metal');
      });
    });
    gb.addCol(tx0, tz0, tx1, tz1, y, y + 0.95);
    gb.lampAt(49.0, 3.8, y);
    gb.lampAt(49.0, 6.8, y);
  }

  // --- 2. Main Open Sports Hall (x = 52.0..66.0, z = -32.0..9.0 + north-west fitness bay x = 40.3..52.0, z = -32.0..-10.1) ---
  // Timber wainscoting along gym walls
  gb.box(X_HALL + 0.1, y, Z_ROOMS_N, X_HALL + 0.14, y + 1.3, -1.35, 'desk');
  gb.box(X_HALL + 0.1, y, 1.35, X_HALL + 0.14, y + 1.3, Z1 - 0.3, 'desk');
  gb.box(X1 - 0.34, y, Z0 + 0.3, X1 - 0.3, y + 1.3, Z1 - 0.3, 'desk');
  gb.box(X_HALL + 0.1, y, Z1 - 0.34, X1 - 0.3, y + 1.3, Z1 - 0.3, 'desk');
  gb.box(X0 + 0.3, y, Z0 + 0.3, 52.0, y + 1.3, Z0 + 0.34, 'desk');
  gb.box(54.0, y, Z0 + 0.3, X1 - 0.3, y + 1.3, Z0 + 0.34, 'desk');

  // Vibrant painted Multi-Sport Court (royal-blue apron, emerald-green field, orange basketball keys, 3-pt arcs & yellow volleyball lines!)
  const CX0 = 52.4;
  const CX1 = 64.6;
  const CZ0 = -29.2;
  const CZ1 = -3.0;
  const CMX = (CX0 + CX1) / 2; // 58.5
  const CMZ = (CZ0 + CZ1) / 2; // -16.1
  gb.quad('court', [CX0, y + 0.018, CZ1], [CX1, y + 0.018, CZ1], [CX1, y + 0.018, CZ0], [CX0, y + 0.018, CZ0], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);

  // Regulation Basketball Backboards & Hoops — 100% STRUCTURALLY ANCHORED (ZERO FLOATING!)
  // 1) North Hoop (z = -29.8, facing south +1): Heavy triangular steel wall-mount truss bolted directly into North Gym Wall (z = -31.7)!
  {
    const zWall = Z0 + 0.3; // -31.7 (inner north wall face)
    const zb = CZ0 - 0.6;   // -29.8
    // Heavy wall anchor plate bolted onto north wall
    gb.box(CMX - 0.72, y + 2.55, zWall, CMX + 0.72, y + 4.35, zWall + 0.06, 'metal');
    // Upper & lower twin horizontal steel booms from wall to backboard
    [-0.56, 0.56].forEach((ox) => {
      gb.box(CMX + ox - 0.055, y + 3.65, zWall + 0.04, CMX + ox + 0.055, y + 3.77, zb + 0.02, 'metal');
      gb.box(CMX + ox - 0.055, y + 2.92, zWall + 0.04, CMX + ox + 0.055, y + 3.04, zb + 0.02, 'metal');
      // Vertical steel brace framing the backboard rear
      gb.box(CMX + ox - 0.045, y + 2.86, zb - 0.06, CMX + ox + 0.045, y + 3.82, zb + 0.02, 'rail');
    });
    // Diagonal truss struts from upper wall anchor down to lower backboard bracket
    for (let s = 0; s < 5; s++) {
      const t = s / 4;
      const sz = zWall + 0.08 + t * (zb - zWall - 0.14);
      const sy = y + 4.2 - t * 1.15;
      gb.box(CMX - 0.58, sy - 0.04, sz - 0.04, CMX - 0.5, sy + 0.04, sz + 0.04, 'rail');
      gb.box(CMX + 0.5, sy - 0.04, sz - 0.04, CMX + 0.58, sy + 0.04, sz + 0.04, 'rail');
    }
    gb.box(CMX - 0.6, y + 3.26, zb - 0.06, CMX + 0.6, y + 3.38, zb + 0.02, 'rail');
    gb.box(CMX - 0.92, y + 2.8, zb, CMX + 0.92, y + 3.86, zb + 0.05, 'white');
    gb.picX('hoopBoard', zb + 0.05, CMX - 0.9, CMX + 0.9, y + 2.82, y + 3.84, 1, 0.005);
    gb.gymHoops.push([CMX, y + 2.95, zb + 0.33]);
  }

  // 2) South Hoop (z = -2.6, facing north -1): Authentic arena ceiling-suspended steel drop-truss rig bolted into roof steel beam!
  {
    const zb = CZ1 + 0.4; // -2.6
    // Overhead east-west roof steel girder spanning across the sports hall ceiling (y = H - 0.34 .. H - 0.02)
    gb.box(X_HALL + 0.08, H - 0.34, zb + 0.18, X1 - 0.28, H - 0.02, zb + 0.46, 'metal');
    // Twin vertical steel suspension masts descending solidly from the roof girder down to the backboard frame
    [-0.56, 0.56].forEach((ox) => {
      gb.box(CMX + ox - 0.055, y + 2.95, zb + 0.22, CMX + ox + 0.055, H - 0.04, zb + 0.36, 'metal');
      // Horizontal standoffs connecting vertical masts forward to backboard rear
      gb.box(CMX + ox - 0.045, y + 3.66, zb - 0.02, CMX + ox + 0.045, y + 3.76, zb + 0.26, 'rail');
      gb.box(CMX + ox - 0.045, y + 2.96, zb - 0.02, CMX + ox + 0.045, y + 3.06, zb + 0.26, 'rail');
    });
    // Crossbars stiffening the drop masts
    [y + 3.35, y + 4.85, y + 6.35].forEach((cy) => {
      gb.box(CMX - 0.58, cy - 0.04, zb + 0.24, CMX + 0.58, cy + 0.04, zb + 0.34, 'rail');
    });
    gb.box(CMX - 0.92, y + 2.8, zb - 0.05, CMX + 0.92, y + 3.86, zb, 'white');
    gb.picX('hoopBoard', zb - 0.05, CMX - 0.9, CMX + 0.9, y + 2.82, y + 3.84, -1, 0.005);
    gb.gymHoops.push([CMX, y + 2.95, zb - 0.33]);
  }

  // Volleyball Net across center of multi-sport court (z = CMZ = -16.1)
  gb.box(CX0 - 0.15, y, CMZ - 0.06, CX0 - 0.03, y + 2.55, CMZ + 0.06, 'rail');
  gb.box(CX1 + 0.03, y, CMZ - 0.06, CX1 + 0.15, y + 2.55, CMZ + 0.06, 'rail');
  gb.addCol(CX0 - 0.15, CMZ - 0.06, CX0 - 0.03, CMZ + 0.06, y, y + 3);
  gb.addCol(CX1 + 0.03, CMZ - 0.06, CX1 + 0.15, CMZ + 0.06, y, y + 3);
  gb.quad('net', [CX0 - 0.03, y + 1.45, CMZ], [CX1 + 0.03, y + 1.45, CMZ], [CX1 + 0.03, y + 2.43, CMZ], [CX0 - 0.03, y + 2.43, CMZ], 0, 0, 1, [0, 0], [24, 0], [24, 2], [0, 2]);
  gb.box(CX0 - 0.03, y + 2.41, CMZ - 0.02, CX1 + 0.03, y + 2.47, CMZ + 0.02, 'white');

  // Continuous long wooden spectator benches on BOTH long sidelines (with gaps — NOT wall-to-wall!)
  gb.box(X1 - 0.95, y + 0.42, -25.0, X1 - 0.46, y + 0.48, -6.0, 'benchWood');
  gb.box(X1 - 0.48, y + 0.48, -25.0, X1 - 0.42, y + 0.86, -6.0, 'benchWood');
  [-24.5, -20.5, -16.5, -12.5, -8.5, -6.4].forEach((bz) => {
    gb.box(X1 - 0.9, y, bz - 0.03, X1 - 0.5, y + 0.42, bz + 0.03, 'metal');
  });
  gb.addCol(X1 - 0.95, -25.0, X1 - 0.42, -6.0, y, y + 0.85);

  // Opposite sideline continuous long bench along west side of court (z = -24.0..-12.0)
  gb.box(50.6, y + 0.42, -24.0, 51.1, y + 0.48, -12.0, 'benchWood');
  gb.box(50.56, y + 0.48, -24.0, 50.62, y + 0.86, -12.0, 'benchWood');
  [-23.5, -20.5, -17.5, -14.5, -12.4].forEach((bz) => {
    gb.box(50.64, y, bz - 0.03, 51.06, y + 0.42, bz + 0.03, 'metal');
  });
  gb.addCol(50.56, -24.0, 51.1, -12.0, y, y + 0.85);

  // --- RIGHT SIDE WHEN ENTERING (+z, South): Far-Right Boxing Ring + Weightlifting Zone & Huge Wall Mirror ---
  // 1) Boxing / Wrestling Ring (x = 59.6..65.4, z = 2.6..8.2)
  {
    const rx0 = 59.6;
    const rx1 = 65.4;
    const rz0 = 2.6;
    const rz1 = 8.2;
    const platH = y + 0.56;
    gb.box(rx0, y, rz0, rx1, platH, rz1, { d: 'chairNavy', py: 'ringCanvas' });
    gb.addPlat(rx0, rz0, rx1, rz1, platH);
    for (let k = 0; k < 3; k++) {
      gb.box(rx0 - 0.25 * (3 - k), y, rz0 + 0.6, rx0, y + 0.18 * (k + 1), rz0 + 1.7, 'wood');
    }
    gb.addRamp(rx0 - 0.75, rz0 + 0.6, rx0, rz0 + 1.7, y, platH);
    const corners: Array<[number, number, string]> = [
      [rx0 + 0.16, rz0 + 0.16, 'fireRed'],
      [rx1 - 0.16, rz1 - 0.16, 'lockerBlue'],
      [rx1 - 0.16, rz0 + 0.16, 'white'],
      [rx0 + 0.16, rz1 - 0.16, 'white'],
    ];
    corners.forEach(([px, pz, mat]) => {
      gb.box(px - 0.08, platH, pz - 0.08, px + 0.08, platH + 1.38, pz + 0.08, mat);
    });
    [0.42, 0.82, 1.22].forEach((rh, idx) => {
      const rMat = idx === 1 ? 'white' : idx === 0 ? 'lockerBlue' : 'fireRed';
      const ry = platH + rh;
      gb.box(rx0 + 0.16, ry - 0.022, rz0 + 0.14, rx1 - 0.16, ry + 0.022, rz0 + 0.18, rMat);
      gb.box(rx0 + 0.16, ry - 0.022, rz1 - 0.18, rx1 - 0.16, ry + 0.022, rz1 - 0.14, rMat);
      gb.box(rx0 + 0.14, ry - 0.022, rz0 + 0.16, rx0 + 0.18, ry + 0.022, rz1 - 0.16, rMat);
      gb.box(rx1 - 0.18, ry - 0.022, rz0 + 0.16, rx1 - 0.14, ry + 0.022, rz1 - 0.16, rMat);
    });
  }

  // 2) Weightlifting Zone & Large Wall Mirror (x = 52.4..58.8, z = 4.2..8.6)
  {
    gb.box(52.4, y + 0.004, 4.2, 58.8, y + 0.034, 8.6, 'rubberMat');
    gb.box(52.6, y + 0.45, Z1 - 0.41, 58.6, y + 2.55, Z1 - 0.34, 'rail');
    gb.box(52.7, y + 0.52, Z1 - 0.44, 58.5, y + 2.48, Z1 - 0.412, 'mirror');

    // Bench press & Olympic loaded barbell
    gb.box(53.2, y + 0.42, 5.2, 54.6, y + 0.5, 5.62, 'fireRed');
    gb.box(53.3, y + 0.03, 5.36, 53.38, y + 0.42, 5.46, 'metal');
    gb.box(54.45, y + 0.03, 5.36, 54.53, y + 0.42, 5.46, 'metal');
    gb.box(53.2, y + 0.03, 4.88, 53.3, y + 1.55, 4.98, 'metal');
    gb.box(53.2, y + 0.03, 5.84, 53.3, y + 1.55, 5.94, 'metal');
    gb.box(53.22, y + 1.12, 4.45, 53.28, y + 1.18, 6.37, 'rail');
    [4.6, 4.7, 6.12, 6.22].forEach((pz, i) => {
      const rad = i === 0 || i === 3 ? 0.19 : 0.24;
      gb.box(53.25 - rad, y + 1.15 - rad, pz - 0.025, 53.25 + rad, y + 1.15 + rad, pz + 0.025, 'metal');
    });

    // Floor deadlift barbell
    gb.box(55.6, y + 0.24, 5.2, 57.8, y + 0.28, 5.26, 'rail');
    [55.8, 55.92, 57.48, 57.6].forEach((px) => {
      gb.box(px - 0.03, y + 0.03, 5.02, px + 0.03, y + 0.47, 5.44, 'metal');
    });

    // Multi-tier Dumbbell Rack (small to heavy weights) facing mirror
    gb.box(53.6, y + 0.03, 7.65, 58.2, y + 0.85, 8.25, 'metal');
    for (let k = 0; k < 8; k++) {
      const dx = 53.9 + k * 0.54;
      const sz = 0.07 + k * 0.008;
      gb.box(dx - sz, y + 0.85, 7.74, dx + sz, y + 0.85 + sz * 1.4, 7.82, 'fireRed');
      gb.box(dx - sz, y + 0.85, 8.06, dx + sz, y + 0.85 + sz * 1.4, 8.14, 'fireRed');
      gb.box(dx - 0.02, y + 0.85 + sz * 0.5, 7.82, dx + 0.02, y + 0.85 + sz * 0.9, 8.06, 'rail');
      gb.box(dx - sz * 1.2, y + 0.36, 7.72, dx + sz * 1.2, y + 0.36 + sz * 1.6, 7.84, 'metal');
      gb.box(dx - sz * 1.2, y + 0.36, 8.04, dx + sz * 1.2, y + 0.36 + sz * 1.6, 8.16, 'metal');
    }
    gb.addCol(53.6, 7.65, 58.2, 8.25, y, y + 1.1);
  }

  // --- LEFT SIDE WHEN ENTERING (-z, North & North-West Bay): Turnik, Brusya, Swedish Wall Bars & Mats ---
  {
    // 1) Multi-height Pull-Up Bar Rig (Turnik)
    const tx = [42.2, 44.2, 46.2, 48.2];
    tx.forEach((px, idx) => {
      const h = idx < 2 ? 2.45 : 2.15;
      gb.box(px - 0.045, y, -29.2, px + 0.045, y + h, -29.11, 'metal');
      if (idx < tx.length - 1) {
        gb.box(px, y + h - 0.05, -29.18, tx[idx + 1], y + h, -29.13, 'rail');
      }
    });
    gb.addCol(42.1, -29.25, 48.3, -29.05, y, y + 2.5);

    // 2) Parallel Bars (Brusya)
    [43.0, 45.8].forEach((px) => {
      gb.box(px - 0.04, y, -24.55, px + 0.04, y + 1.55, -24.47, 'metal');
      gb.box(px - 0.04, y, -23.85, px + 0.04, y + 1.55, -23.77, 'metal');
    });
    gb.box(42.8, y + 1.55, -24.54, 46.0, y + 1.6, -24.48, 'benchWood');
    gb.box(42.8, y + 1.55, -23.84, 46.0, y + 1.6, -23.78, 'benchWood');
    gb.addCol(42.8, -24.6, 46.0, -23.7, y, y + 1.65);

    // 3) Swedish Wall Bars (Shved devori) along west & north walls
    for (let m = 0; m < 3; m++) {
      const za = -21.0 + m * 2.2;
      gb.box(X0 + 0.34, y, za, X0 + 0.44, y + 2.85, za + 0.06, 'desk');
      gb.box(X0 + 0.34, y, za + 1.15, X0 + 0.44, y + 2.85, za + 1.21, 'desk');
      for (let i = 0; i < 11; i++) {
        gb.box(X0 + 0.39, y + 0.25 + i * 0.24, za + 0.06, X0 + 0.43, y + 0.29 + i * 0.24, za + 1.15, 'desk');
      }
    }

    // 4) Stacked gymnastics mats
    for (let i = 0; i < 3; i++) {
      gb.box(43.2, y + i * 0.11, -14.2, 46.2, y + i * 0.11 + 0.1, -12.6, i % 2 ? 'chairB' : 'chairG');
    }
    gb.addCol(43.2, -14.2, 46.2, -12.6, y, y + 0.35);
  }

  // High-bay gym LED ceiling fixtures
  for (let i = 0; i < 3; i++) {
    for (let m = 0; m < 6; m++) {
      const lx = 44.5 + i * 8.5;
      const lz = -28.0 + m * 6.5;
      if (lx < 51 && lz > -10) continue;
      gb.box(lx - 0.55, H - 0.06, lz - 0.3, lx + 0.55, H, lz + 0.3, { d: 'white', ny: 'lamp' });
    }
  }

  gb.gymBalls.push([56.0, y + 0.12, -19.5], [60.8, y + 0.12, -9.5], [55.0, y + 0.12, 1.5]);
}

function buildLeftBlock(gb: GeometryBuilder): void {
  // North-South elongated Left Block matching the user's hand-drawn 2X:1X sketch & aerial red outline!
  // Footprint: x: -66 .. -40 (26m wide), z: -35 .. 9 (44m long extending backward -z!)
  // 1F (F1 = 0.75m): Spacious Modern Canteen (Oshxona) + Rear Staircase (zina) at far north-east (-46.6..-40.3, z:-34.7..-30.8)
  // 2F (F2 = 4.25m, level with 2F YC bridge!):
  //   - Enter from YC (-40, z:-1.7..1.7) going west (-x):
  //     * Left (+z, south): Kichik xona (-46.6..-40.3, z:1.7..8.7)
  //     * Straight ahead (-x, 2X west side): HUGE Faollar zali (-65.7..-49.0, z:-12.0..8.7, stage on south wall z=+8.5!)
  //     * Turn right (-z, north) down spine corridor (x: -49.0..-46.6):
  //       - 2X West side (-65.7..-49.0): Faollar zali (z:-12..8.7), Kutubxona (z:-21.5..-12.0), Robototexnika (z:-34.7..-21.5)
  //       - 1X East side (-46.6..-40.3): Long narrow Informatika (z:-30.8..-1.7, 2 doors, center PC rows, middle open smartboard+teacher, far 10+ self-study PCs) + Zina (z:-34.7..-30.8)
  const X0 = -66;
  const X1 = -40;
  const X_COR_W = -49.0; // West wall of spine corridor (2X side = 17m wide!)
  const X_COR_E = -46.6; // East wall of spine corridor (1X side = 6.6m wide!)
  const Z0 = -35;
  const Z1 = 9;
  const Z_ZINA = -30.8;
  const F1 = L1; // 0.75
  const F2 = floorY(2); // 4.25
  const TOP = 8.4;

  const wn = (list: number[], y0: number, y1: number): WallOpening[] =>
    list.map((c) => ({ a: c - 1.15, b: c + 1.15, y0, y1, k: 'w' }));

  // 1F Canteen slab (plinth stops below F1 -> ZERO Z-fighting!)
  gb.box(X0 + 0.3, 0.45, Z0 + 0.3, X1 - 0.3, F1, Z1 - 0.3, { d: 'concrete', py: 'canteenFloor' });
  gb.addPlat(X0 + 0.3, Z0 + 0.3, X1 - 0.3, Z1 - 0.3, F1);

  // 2F floor slabs (with clean stairwell opening at the far north-east zina corner: x=-46.5..-40.3, z=-34.7..-30.8!)
  gb.box(X0 + 0.3, F2 - 0.25, Z0 + 0.3, X_COR_W, F2, Z1 - 0.3, { d: 'concrete', py: 'floorRoom', ny: 'ceiling' });
  gb.addPlat(X0 + 0.3, Z0 + 0.3, X_COR_W, Z1 - 0.3, F2);
  gb.box(X_COR_W, F2 - 0.25, Z0 + 0.3, X_COR_E, F2, Z1 - 0.3, { d: 'concrete', py: 'corTile', ny: 'ceiling' });
  gb.addPlat(X_COR_W, Z0 + 0.3, X_COR_E, Z1 - 0.3, F2);
  gb.box(X_COR_E, F2 - 0.25, Z_ZINA, X1 - 0.3, F2, Z1 - 0.3, { d: 'concrete', py: 'corTile', ny: 'ceiling' });
  gb.addPlat(X_COR_E, Z_ZINA, X1 - 0.3, Z1 - 0.3, F2);
  // North-east landing slab inside stairwell at 2F entry (x = -46.6..-44.6, z = -34.7..-30.8)
  gb.box(X_COR_E, F2 - 0.25, Z0 + 0.3, -44.6, F2, Z_ZINA, { d: 'concrete', py: 'corTile', ny: 'ceiling' });
  gb.addPlat(X_COR_E, Z0 + 0.3, -44.6, Z_ZINA, F2);

  // Exterior walls (1F and 2F) — East wall opens on BOTH 1F and 2F to 2-story YC bridge!
  [
    [0, F2 - 0.25, F1, 1],
    [F2 - 0.25, TOP, F2, 2],
  ].forEach(([y0, y1, yb, f]) => {
    gb.wall({
      ax: 'z',
      c: X1 - 0.15,
      t: 0.3,
      a0: Z0,
      a1: Z1,
      y0,
      y1,
      yb,
      mn: 'gymWall',
      mp: 'plaster',
      ops: [
        { a: -1.1, b: 1.1, y0: 0, y1: 2.35, k: 'd' },
        ...wn([-27.5, -22.5, -17.5, -12.5, -7.5, 5.2], 0.9, 2.75),
        ...(f === 2 ? [{ a: -33.8, b: -31.8, y0: 1.05, y1: 2.85, k: 'w' as const }] : []),
      ],
    });
    gb.wall({ ax: 'z', c: X0 + 0.15, t: 0.3, a0: Z0, a1: Z1, y0, y1, yb, mn: 'plaster', mp: 'gymWall', ops: wn([-31, -25.5, -19.5, -14.5, -8.5, -3.0, 2.5, 6.2], 0.9, 2.75) });
    gb.wall({ ax: 'x', c: Z1 - 0.15, t: 0.3, a0: X0 + 0.3, a1: X1 - 0.3, y0, y1, yb, mn: 'gymWall', mp: 'plaster', ops: f === 1 ? wn([-61, -55, -49, -43.5], 0.9, 2.75) : wn([-43.5], 0.9, 2.75) });
    gb.wall({ ax: 'x', c: Z0 + 0.15, t: 0.3, a0: X0 + 0.3, a1: X1 - 0.3, y0, y1, yb, mn: 'plaster', mp: 'gymWall', ops: f === 1 ? wn([-62, -56, -51], 0.9, 2.75) : wn([-62, -56, -51, -43.5], 0.9, 2.75) });
  });

  // --- REAR STAIRCASE ("zina" at far north-east corner of 1X: x = -46.5..-40.3, z = -34.7..-30.8, connecting 1F & 2F!) ---
  {
    const midY = (F1 + F2) / 2; // 2.50m
    // Lower flight: rises eastward along south edge of stairwell (z = -32.65..-30.9, x = -45.2 -> -41.4)
    const steps1 = 10;
    const dx1 = 3.8 / steps1;
    const dy1 = (midY - F1) / steps1;
    for (let i = 0; i < steps1; i++) {
      const top = F1 + dy1 * (i + 1);
      const sx = -45.2 + dx1 * i;
      gb.box(sx, Math.max(F1, top - 0.42), -32.65, sx + dx1, top, -30.9, { d: 'concrete', py: 'stairTread' });
    }
    gb.addRampX(-45.2, -32.65, -41.4, -30.9, F1, midY);
    // Mid-landing on east end (x = -41.4..-40.3, z = -34.7..-30.9)
    gb.box(-41.4, midY - 0.24, -34.7, -40.3, midY, -30.9, { d: 'concrete', py: 'corTile' });
    gb.box(-41.42, midY + 0.002, -34.68, -41.36, midY + 0.016, -30.92, 'metal');
    gb.addPlat(-41.4, -34.7, -40.3, -30.9, midY);
    // Upper flight: rises westward back to 2F landing (z = -34.65..-32.85, x = -41.4 -> -44.6)
    const steps2 = 10;
    const dx2 = 3.2 / steps2;
    const dy2 = (F2 - midY) / steps2;
    for (let i = 0; i < steps2; i++) {
      const top = midY + dy2 * (i + 1);
      const sx = -41.4 - dx2 * (i + 1);
      gb.box(sx, Math.max(midY - 0.24, top - 0.42), -34.65, sx + dx2, top, -32.85, { d: 'concrete', py: 'stairTread' });
    }
    gb.addRampX(-44.6, -34.65, -41.4, -32.85, F2, midY);
    // Sloped stainless handrails along both flights + protective handrail at 2F opening
    railSlopeX(gb, -32.72, -45.2, F1, -41.4, midY);
    railSlopeX(gb, -32.78, -41.4, midY, -44.6, F2);
    railSlopeX(gb, -30.92, -45.2, F1, -41.4, midY);
    gb.hrailX(-44.6, -40.4, -30.95, F2);
    gb.hrailZ(-32.8, -30.95, -44.6, F2);
    // Stairwell partition walls ONLY on 2F (y0: F2) so 1F canteen opens directly & cleanly onto the staircase!
    gb.wall({ ax: 'x', c: Z_ZINA, a0: X_COR_E, a1: X1 - 0.3, y0: F2, y1: TOP, mn: 'corWall', mp: 'intWall' });
    gb.wall({
      ax: 'z',
      c: X_COR_E,
      a0: Z0 + 0.3,
      a1: Z_ZINA,
      y0: F2,
      y1: TOP,
      yb: F2,
      mn: 'corWall',
      mp: 'corWall',
      ops: [{ a: -34.4, b: -32.8, y0: 0, y1: 2.35, k: 'd' }], // 2F corridor entrance to zina
    });
    // Support column under the west edge of the 2F stairwell wall
    gb.box(X_COR_E - 0.14, F1, Z_ZINA - 0.14, X_COR_E + 0.14, F2, Z_ZINA + 0.14, 'colWhite');
    gb.addCol(X_COR_E - 0.14, Z_ZINA - 0.14, X_COR_E + 0.14, Z_ZINA + 0.14, F1, F2);
    gb.plateZ('ZINA', -33.6, X_COR_E - 0.08, -1, F2);
    gb.lampAt(-43.0, -32.8, F2 + 0.85);
    gb.lampAt(-43.0, -32.2, F1 + 0.15);
  }

  // --- 1ST FLOOR: Spacious North-South Canteen (Oshxona) ---
  const tx = [-61.5, -57.5, -53.5, -49.5, -45.5];
  const tz = [-25.0, -21.5, -18.0, -14.5, -11.0, -7.5, -4.0, 2.0, 5.5];
  tx.forEach((x, a) => {
    tz.forEach((zc, b) => {
      if (x > -47.5 && Math.abs(zc) < 2.4) return; // keep YC entry aisle clear
      const acc = (a + b) % 2 ? 'white' : 'desk';
      gb.box(x - 0.8, F1 + 0.72, zc - 0.4, x + 0.8, F1 + 0.76, zc + 0.4, 'white');
      // Sturdy T-base canteen dining table legs with floor feet
      gb.box(x - 0.68, F1 + 0.03, zc - 0.03, x - 0.62, F1 + 0.72, zc + 0.03, 'rail');
      gb.box(x - 0.7, F1, zc - 0.26, x - 0.6, F1 + 0.035, zc + 0.26, 'metal');
      gb.box(x + 0.62, F1 + 0.03, zc - 0.03, x + 0.68, F1 + 0.72, zc + 0.03, 'rail');
      gb.box(x + 0.6, F1, zc - 0.26, x + 0.7, F1 + 0.035, zc + 0.26, 'metal');
      gb.box(x - 0.64, F1 + 0.66, zc - 0.025, x + 0.64, F1 + 0.72, zc + 0.025, 'metal');
      gb.addCol(x - 0.8, zc - 0.4, x + 0.8, zc + 0.4, F1, F1 + 0.8);
      // 4 grounded 4-leg canteen dining chairs facing inward
      [-0.4, 0.4].forEach((ox) => {
        addStudentChair(gb, x + ox, F1, zc - 0.68, 0, 1, acc, 0.9);
        addStudentChair(gb, x + ox, F1, zc + 0.68, 0, -1, acc, 0.9);
      });
    });
  });

  // Canteen serving line & kitchen counters along far north wall (z = -30..-34.5)
  gb.box(-64.5, F1, -29.8, -48.5, F1 + 0.92, -29.1, { d: 'white', py: 'rail', pz: 'chairB' });
  gb.addCol(-64.5, -29.8, -48.5, -29.1, F1, F1 + 1.4);
  gb.box(-64.5, F1 + 0.82, -29.1, -48.5, F1 + 0.86, -28.78, 'rail');
  gb.box(-64.3, F1 + 0.95, -29.45, -48.7, F1 + 1.45, -29.43, 'glass');
  gb.box(-60.5, F1 + 2.25, -29.52, -51.5, F1 + 2.95, -29.44, 'metal');
  gb.picX('menu', -29.44, -60.4, -51.6, F1 + 2.3, F1 + 2.9, 1, 0.004);
  gb.box(-64.8, F1, -34.4, -61.0, F1 + 2.05, -33.4, 'rail');
  gb.box(-60.2, F1, -34.4, -51.5, F1 + 0.9, -33.4, 'rail');

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 6; j++) {
      gb.lampAt(-62.5 + i * 5.8, -28.0 + j * 6.5, F1);
    }
  }

  // --- 2ND FLOOR: EXACT MATCH TO HAND-DRAWN 2X:1X PLAN! ---
  const y2 = F2;
  const y2Top = TOP;

  // 1) Entry Hallway from YC (-46.6..-40.3, z = -1.7..1.7) + Kichik xona on LEFT (+z, z = 1.7..8.7)
  gb.wall({
    ax: 'x',
    c: 1.7,
    a0: X_COR_E,
    a1: X1 - 0.3,
    y0: y2,
    y1: y2Top,
    yb: y2,
    mn: 'corWall',
    mp: 'intWall',
    ops: [{ a: -45.6, b: -44.3, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' }],
  });
  gb.plateX('KICHIK XONA', -44.95, 1.7, 1, y2);
  // Divider between Kichik xona and Faollar zali along x = X_COR_W (-49.0), with entry alcove ending at z = 1.7
  gb.wall({ ax: 'x', c: 1.7, a0: X_COR_W, a1: X_COR_E, y0: y2, y1: y2Top, mn: 'corWall', mp: 'intWall' });
  gb.wall({ ax: 'z', c: X_COR_E, a0: 1.7, a1: Z1 - 0.3, y0: y2, y1: y2Top, mn: 'intWall', mp: 'intWall' });

  // Kichik xona interior (-46.5..-40.4, z = 1.8..8.6)
  {
    gb.box(-40.55, y2 + 0.95, 3.2, -40.48, y2 + 2.1, 7.0, { d: 'rail', nx: 'board' });
    for (let row = 0; row < 3; row++) {
      const dx = -42.1 - row * 1.25;
      [3.4, 5.4, 7.4].forEach((dz) => {
        addGroundedTable(gb, dx - 0.5, y2, dz - 0.55, dx, dz + 0.55, 0.76, 'desk', 'rail');
        addStudentChair(gb, dx - 0.78, y2, dz - 0.27, 1, 0, 'chairG');
        addStudentChair(gb, dx - 0.78, y2, dz + 0.27, 1, 0, 'chairG');
      });
    }
    gb.lampAt(-43.4, 4.2, y2 + 0.85);
    gb.lampAt(-43.4, 7.0, y2 + 0.85);
    gb.roomBins.push({ id: 'bin-left-kichik', x: -46.18, y: y2, z: 2.15, yaw: Math.PI * 0.5 });
  }

  // Entry north divider closing between YC (-40.3) and spine corridor (-46.6) at z = -1.7 (south wall of Informatika!)
  gb.wall({ ax: 'x', c: -1.7, a0: X_COR_E, a1: X1 - 0.3, y0: y2, y1: y2Top, mn: 'intWall', mp: 'corWall' });

  // 2) Long North-South Spine Corridor (x = -49.0 .. -46.6, running from z = 1.7 north to z = -34.7!)
  // West corridor wall (x = -49.0 -> 2X side): Doors to Faollar zali (straight from YC + side), Kutubxona, Robototexnika
  gb.wall({
    ax: 'z',
    c: X_COR_W,
    a0: Z0 + 0.3,
    a1: Z1 - 0.3,
    y0: y2,
    y1: y2Top,
    yb: y2,
    mn: 'intWall',
    mp: 'corWall',
    ops: [
      { a: -1.35, b: 1.35, y0: 0, y1: 2.35, k: 'd' },                         // Main double door straight from YC into Faollar zali
      { a: -17.6, b: -16.2, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' },  // Kutubxona door
      { a: -24.2, b: -22.8, y0: 0, y1: 2.15, k: 'd', leaf: -1, hinge: 'a' },  // Robototexnika door
    ],
  });
  gb.plateZ('FAOLLAR ZALI', 0, X_COR_W + 0.12, -1, y2);
  gb.plateZ('KUTUBXONA', -16.9, X_COR_W + 0.12, -1, y2);
  gb.plateZ('ROBOTOTEXNIKA', -23.5, X_COR_W + 0.12, -1, y2);

  // East corridor wall (x = -46.6 -> 1X side): Long Narrow Informatika with 2 DOORS (start & middle!)
  gb.wall({
    ax: 'z',
    c: X_COR_E,
    a0: Z_ZINA,
    a1: -1.7,
    y0: y2,
    y1: y2Top,
    yb: y2,
    mn: 'corWall',
    mp: 'intWall',
    ops: [
      { a: -6.2, b: -4.9, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' },   // 1st door near start
      { a: -17.4, b: -16.1, y0: 0, y1: 2.15, k: 'd', leaf: 1, hinge: 'a' }, // 2nd door in middle
    ],
  });
  gb.plateZ('INFORMATIKA', -5.55, X_COR_E - 0.12, 1, y2);
  gb.plateZ('INFORMATIKA II', -16.75, X_COR_E - 0.12, 1, y2);

  // Corridor ceiling lights running north-south
  for (let lz = -33; lz <= 0; lz += 5.5) gb.lampAt(-47.8, lz, y2 + 0.85);
  gb.lampAt(-43.2, 0, y2 + 0.85);

  // 3) 2X WEST SIDE (x = -65.7 .. -49.0): Faollar Zali | Kutubxona | Robototexnika
  gb.wall({ ax: 'x', c: -12.0, a0: X0 + 0.3, a1: X_COR_W, y0: y2, y1: y2Top, mn: 'intWall', mp: 'intWall' });
  gb.wall({ ax: 'x', c: -21.5, a0: X0 + 0.3, a1: X_COR_W, y0: y2, y1: y2Top, mn: 'intWall', mp: 'intWall' });

  // (a) HUGE Faollar zali (x = -65.7..-49.1, z = -11.9..8.7 -> 16.6m x 20.6m = 342 m2!)
  // Stage placed cleanly on the SOUTH wall (z = 4.65..8.65, height 0.86m) + 3-tier rear seating risers!
  {
    const S = y2 + 0.86;
    // Stage structural deck (matte black fascia, warm varnished wood top, subtle black edge trim)
    gb.box(-64.4, y2, 4.65, -50.4, S - 0.04, 8.65, 'metal');
    gb.box(-64.44, S - 0.04, 4.6, -50.36, S, 8.65, { d: 'metal', py: 'desk' });
    gb.addPlat(-64.4, 4.65, -50.4, 8.65, S);
    gb.addCol(-64.4, 4.65, -50.4, 8.65, y2, y2 + 0.55);

    // Stage access staircases on west & east sides with smooth walkable ramps
    [
      [-64.4, -62.8],
      [-52.0, -50.4],
    ].forEach(([xa, xb]) => {
      for (let k = 0; k < 4; k++) {
        const h = S - 0.215 * (k + 1);
        if (h > y2 + 0.02) {
          gb.box(xa, y2, 4.65 - (k + 1) * 0.28, xb, h, 4.65 - k * 0.28, { d: 'metal', py: 'wood' });
        }
      }
      gb.addRamp(xa, 3.53, xb, 4.65, y2, S);
    });

    // Subtle 3-tier rear audience floor risers (rows 7..12) with smooth center-aisle ramp!
    // Keeps entrance (z = -1.35..1.35) and spawn (z = -1.8) 100% level at y2!
    const risers: Array<[number, number, number]> = [
      [-6.3, -4.0, 0.16],
      [-8.6, -6.3, 0.32],
      [-11.85, -8.6, 0.48],
    ];
    risers.forEach(([rz0, rz1, rh]) => {
      gb.box(-65.65, y2, rz0, -58.2, y2 + rh, rz1, { d: 'metal', py: 'floorRoom' });
      gb.box(-56.6, y2, rz0, -49.15, y2 + rh, rz1, { d: 'metal', py: 'floorRoom' });
      gb.addPlat(-65.65, rz0, -58.2, rz1, y2 + rh);
      gb.addPlat(-56.6, rz0, -49.15, rz1, y2 + rh);
    });
    // Smooth gently-sloped center aisle ramp rising from z = -4.0 (y2) to z = -8.6 (y2 + 0.48) + top landing
    for (let k = 0; k < 12; k++) {
      const t0 = k / 12;
      const t1 = (k + 1) / 12;
      const za = -4.0 - t0 * 4.6;
      const zb = -4.0 - t1 * 4.6;
      const rh = 0.48 * ((t0 + t1) * 0.5);
      gb.box(-58.2, y2, zb, -56.6, y2 + rh, za, { d: 'metal', py: 'carpet' });
    }
    gb.box(-58.2, y2, -11.85, -56.6, y2 + 0.48, -8.6, { d: 'metal', py: 'carpet' });
    gb.addRamp(-58.2, -8.6, -56.6, -4.0, y2 + 0.48, y2);
    gb.addPlat(-58.2, -11.85, -56.6, -8.6, y2 + 0.48);

    // Collision boxes for the 13 instanced seating rows (rendered in src/world/assemblyHall.ts)
    for (let row = 0; row < 13; row++) {
      const sz = 2.6 - row * 1.02;
      const rowY = row >= 11 ? y2 + 0.48 : row >= 9 ? y2 + 0.32 : row >= 7 ? y2 + 0.16 : y2;
      gb.addCol(-64.4, sz - 0.5, -58.46, sz + 0.02, rowY, rowY + 0.95);
      gb.addCol(-56.4, sz - 0.5, -50.46, sz + 0.02, rowY, rowY + 0.95);
    }

    // Ceiling auditorium LED downlights
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 4; j++) {
        gb.box(-63.0 + i * 5.6 - 0.4, TOP - 0.06, -9.5 + j * 5.2 - 0.4, -63.0 + i * 5.6 + 0.4, TOP, -9.5 + j * 5.2 + 0.4, { d: 'white', ny: 'lamp' });
      }
    }

    // Register Stage 3 Assembly Hall zone & interactive screen + wall lighting control panel
    gb.assemblyHallZone = {
      x0: -65.7,
      x1: -49.1,
      z0: -11.9,
      z1: 8.7,
      floorY: y2,
      topY: TOP,
      stageY: S,
      stageZ0: 4.65,
      stageZ1: 8.65,
      screenX: -57.4,
      screenY: S + 1.66,
      screenZ: 8.46,
      screenW: 8.9,
      screenH: 2.55,
      panelX: -49.14,
      panelY: y2 + 1.42,
      panelZ: 3.25,
    };
  }

  // (b) Kutubxona (Library: x = -65.7..-49.1, z = -21.4..-12.1 -> 16.6m x 9.3m = 154 m2!)
  // Detailed shelving, 3,000+ instanced books, lounge, globe, racks & lamp fixtures rendered in src/world/library.ts
  {
    // L-shaped Librarian Circulation Counter near SE corner (clear of doorway z = -17.6..-16.2 and spawn -51.2, -16.8!)
    gb.box(-51.25, y2, -15.45, -50.4, y2 + 0.98, -12.6, { d: 'white', py: 'desk' });
    gb.box(-50.4, y2, -13.25, -49.2, y2 + 0.98, -12.6, { d: 'white', py: 'desk' });
    gb.addCol(-51.25, -15.45, -50.4, -12.6, y2, y2 + 1.15);
    gb.addCol(-50.4, -13.25, -49.2, -12.6, y2, y2 + 1.15);

    addPcWorkstation(gb, {
      id: 'c2-library-pc',
      label: 'Kutubxonachi kompyuteri',
      deskTopY: y2 + 0.98,
      floorY: y2,
      sx: -50.92,
      sz: -14.62,
      nx: 1,
      nz: 0,
      screenW: 0.46,
      screenH: 0.28,
      withTower: true,
      compact: true,
    });
    addSwivelChair(gb, -49.85, y2, -14.55, -1, 0, 'chairNavy');

    // 3 Standing Catalog PC Kiosks along stack entrance (pedestals built in src/world/library.ts)
    [-15.0, -16.4, -17.8].forEach((kz, idx) => {
      addPcWorkstation(gb, {
        id: `c2-catalog-pc-${idx + 1}`,
        label: `Elektron katalog #${idx + 1}`,
        deskTopY: y2 + 1.04,
        floorY: y2,
        sx: -55.46,
        sz: kz,
        nx: 1,
        nz: 0,
        screenW: 0.44,
        screenH: 0.27,
        withTower: false,
        compact: true,
      });
      gb.addCol(-55.72, kz - 0.36, -55.05, kz + 0.36, y2, y2 + 1.45);
    });

    // Collision boxes for the 5 double-sided freestanding book stacks + perimeter shelving
    [-64.0, -62.2, -60.4, -58.6, -56.8].forEach((sx) => {
      gb.addCol(sx - 0.28, -20.12, sx + 0.28, -13.68, y2, y2 + 2.08);
    });
    gb.addCol(-64.8, -21.38, -50.2, -20.98, y2, y2 + 2.1);
    gb.addCol(-64.8, -12.52, -56.4, -12.12, y2, y2 + 2.1);
    // Soft lounge sofa & coffee table collisions
    gb.addCol(-54.8, -13.25, -52.4, -12.35, y2, y2 + 0.9);
    gb.addCol(-54.18, -14.3, -53.02, -13.6, y2, y2 + 0.5);
    // Globe pedestal & magazine rack collisions
    gb.addCol(-55.66, -20.06, -55.14, -19.54, y2, y2 + 1.45);
    gb.addCol(-49.68, -20.32, -49.16, -18.68, y2, y2 + 1.48);

    // 4-6 Person Reading Study Tables with grounded ergonomic chairs in the NE study zone
    // 6-seat study table (-53.2, -19.55)
    addGroundedTable(gb, -54.3, y2, -20.12, -52.1, -18.98, 0.78, 'desk', 'metal');
    gb.addCol(-54.3, -20.12, -52.1, -18.98, y2, y2 + 0.85);
    [-53.9, -53.2, -52.5].forEach((cx, idx) => {
      addStudentChair(gb, cx, y2, -20.34, 0, 1, 'chairB', 0.96, (idx - 1) * 0.06);
      addStudentChair(gb, cx, y2, -18.74, 0, -1, 'chairB', 0.96, (1 - idx) * 0.05);
    });
    // 4-seat study table (-50.65, -19.55)
    addGroundedTable(gb, -51.45, y2, -20.1, -49.85, -19.0, 0.78, 'desk', 'metal');
    gb.addCol(-51.45, -20.1, -49.85, -19.0, y2, y2 + 0.85);
    [-51.02, -50.28].forEach((cx, idx) => {
      addStudentChair(gb, cx, y2, -20.34, 0, 1, 'chairG', 0.96, idx === 0 ? -0.05 : 0.07);
      addStudentChair(gb, cx, y2, -18.74, 0, -1, 'chairG', 0.96, idx === 0 ? 0.06 : -0.04);
    });

    gb.lampAt(-61.8, -16.8, y2 + 0.85);
    gb.lampAt(-57.6, -16.8, y2 + 0.85);
    gb.lampAt(-52.5, -16.8, y2 + 0.85);
    gb.roomBins.push({ id: 'bin-left-library', x: -49.45, y: y2, z: -15.85, yaw: -Math.PI * 0.5 });

    gb.libraryZone = {
      x0: -65.7,
      x1: -49.1,
      z0: -21.4,
      z1: -12.1,
      floorY: y2,
      topY: TOP,
    };
  }

  // (c) Super-Detailed Robototexnika Laboratoriyasi (x = -65.7..-49.1, z = -34.7..-21.6 -> 16.6m x 13.1m = 217 m2!)
  // Includes the internal half-partition drawn inside Robototexnika in the user's sketch!
  {
    // Internal half-partition dividing Maker/3D-Print/Electronics bay from LEGO/Arena bay (like sketch!)
    gb.wall({
      ax: 'z',
      c: -57.8,
      a0: Z0 + 0.3,
      a1: -24.5,
      y0: y2,
      y1: y2Top,
      yb: y2,
      mn: 'intWall',
      mp: 'intWall',
      ops: [{ a: -29.0, b: -27.2, y0: 0, y1: 2.25, k: 'd' }],
    });

    // Robotics wall chart & interactive smart board on south wall (z = -21.6)
    gb.picX('roboticsChart', -21.65, -56.5, -51.5, y2 + 1.2, y2 + 2.4, -1, 0.01);
    gb.box(-64.0, y2 + 1.0, -21.72, -60.5, y2 + 2.1, -21.64, 'metal');
    gb.picX('smartBoard', -21.72, -63.92, -60.58, y2 + 1.06, y2 + 2.04, -1, 0.005);

    // 1) 3D Printer Station + Glass Showcase of 3D-Printed Models (along east wall x = -49.9..-49.1, z = -34.0..-26.0)
    gb.box(-50.0, y2, -33.8, -49.12, y2 + 0.82, -26.4, { d: 'white', py: 'labTop' });
    gb.addCol(-50.0, -33.8, -49.12, -26.4, y2, y2 + 1.6);
    [-27.4, -28.8, -30.2].forEach((pz, pIdx) => {
      gb.box(-49.88, y2 + 0.82, pz - 0.34, -49.2, y2 + 1.54, pz + 0.34, 'metal');
      gb.box(-49.9, y2 + 0.92, pz - 0.28, -49.86, y2 + 1.44, pz + 0.28, 'glass');
      gb.box(-49.76, y2 + 0.94, pz - 0.2, -49.32, y2 + 0.98, pz + 0.2, 'waterBlue');
      gb.box(-49.62, y2 + 0.98, pz - 0.09, -49.46, y2 + 1.24, pz + 0.09, pIdx === 0 ? 'chairOrange' : pIdx === 1 ? 'chairYellow' : 'chairB');
      gb.box(-49.62, y2 + 1.54, pz - 0.14, -49.44, y2 + 1.76, pz + 0.14, pIdx === 0 ? 'fireRed' : pIdx === 1 ? 'chairYellow' : 'lockerBlue');
    });
    // Glass Display Showcase of 3D-printed models (rocket, robotic arm, gears, tower)
    gb.box(-49.96, y2 + 0.82, -33.6, -49.16, y2 + 2.25, -31.6, 'glassBalustrade');
    gb.box(-49.96, y2 + 1.32, -33.58, -49.18, y2 + 1.35, -31.62, 'white');
    gb.box(-49.96, y2 + 1.78, -33.58, -49.18, y2 + 1.81, -31.62, 'white');
    gb.box(-49.66, y2 + 1.35, -33.3, -49.48, y2 + 1.66, -33.12, 'white'); // 3D rocket
    gb.box(-49.72, y2 + 1.35, -33.26, -49.42, y2 + 1.48, -33.16, 'fireRed');
    gb.box(-49.62, y2 + 1.66, -33.26, -49.52, y2 + 1.75, -33.16, 'gold');
    gb.box(-49.68, y2 + 1.35, -32.4, -49.44, y2 + 1.43, -32.15, 'metal'); // robot arm
    gb.box(-49.6, y2 + 1.43, -32.33, -49.52, y2 + 1.7, -32.23, 'chairOrange');
    gb.box(-49.7, y2 + 1.81, -33.2, -49.42, y2 + 2.08, -32.9, 'chairYellow'); // gear
    gb.box(-49.66, y2 + 1.81, -32.35, -49.46, y2 + 2.16, -32.15, 'lockerBlue'); // tower

    // 2) Junior LEGO & Snap-Together Modular Robotics Kits Tables (east bay, -55.6..-51.6, z = -29..-25)
    [
      [-54.4, -26.4],
      [-54.4, -29.2],
    ].forEach(([lx, lz]) => {
      gb.box(lx - 1.0, y2 + 0.72, lz - 0.6, lx + 1.0, y2 + 0.76, lz + 0.6, 'white');
      gb.box(lx - 0.94, y2, lz - 0.54, lx - 0.88, y2 + 0.72, lz - 0.48, 'metal');
      gb.box(lx + 0.88, y2, lz - 0.54, lx + 0.94, y2 + 0.72, lz - 0.48, 'metal');
      gb.box(lx - 0.94, y2, lz + 0.48, lx - 0.88, y2 + 0.72, lz + 0.54, 'metal');
      gb.box(lx + 0.88, y2, lz + 0.48, lx + 0.94, y2 + 0.72, lz + 0.54, 'metal');
      gb.box(lx - 0.8, y2 + 0.76, lz - 0.42, lx - 0.32, y2 + 0.88, lz - 0.08, 'fireRed');
      gb.box(lx - 0.24, y2 + 0.76, lz - 0.42, lx + 0.24, y2 + 0.88, lz - 0.08, 'chairYellow');
      gb.box(lx + 0.32, y2 + 0.76, lz - 0.42, lx + 0.8, y2 + 0.88, lz - 0.08, 'lockerBlue');
      gb.box(lx - 0.45, y2 + 0.76, lz + 0.06, lx - 0.05, y2 + 0.92, lz + 0.38, 'chairB');
      gb.box(lx + 0.15, y2 + 0.76, lz + 0.08, lx + 0.58, y2 + 0.9, lz + 0.38, 'chairOrange');
      [-0.5, 0.5].forEach((ox) => {
        addLabStool(gb, lx + ox, y2, lz - 0.8, 'chairYellow', 0.5);
        addLabStool(gb, lx + ox, y2, lz + 0.8, 'chairOrange', 0.5);
      });
      gb.addCol(lx - 1.0, lz - 0.6, lx + 1.0, lz + 0.6, y2, y2 + 0.95);
    });

    // 3) Robotics Competition Test Arena Table (grounded with 4 sturdy steel legs & frame!)
    addGroundedTable(gb, -55.8, y2, -33.8, -52.2, -31.2, 0.71, 'white', 'metal');
    gb.box(-55.8, y2 + 0.71, -33.8, -52.2, y2 + 0.82, -33.74, 'fireRed');
    gb.box(-55.8, y2 + 0.71, -31.26, -52.2, y2 + 0.82, -31.2, 'fireRed');
    gb.box(-55.8, y2 + 0.71, -33.8, -55.74, y2 + 0.82, -31.2, 'fireRed');
    gb.box(-52.26, y2 + 0.71, -33.8, -52.2, y2 + 0.82, -31.2, 'fireRed');
    gb.box(-55.2, y2 + 0.715, -32.55, -52.8, y2 + 0.72, -32.45, 'metal');
    gb.box(-54.2, y2 + 0.72, -32.7, -53.75, y2 + 0.9, -32.3, 'chairOrange');
    gb.box(-54.08, y2 + 0.9, -32.6, -53.88, y2 + 1.02, -32.4, 'lockerBlue');
    gb.addCol(-55.8, -33.8, -52.2, -31.2, y2, y2 + 0.9);

    // 4) Senior Electronics & Soldering Workbenches (west bay: ESP32, Arduino Uno/Nano/Mega, soldering stations, multimeters!)
    [-25.5, -28.8, -32.0].forEach((ez) => {
      const ex = -61.2;
      gb.box(ex - 1.2, y2 + 0.8, ez - 0.6, ex + 1.2, y2 + 0.85, ez + 0.6, 'labTop');
      gb.box(ex - 1.14, y2, ez - 0.54, ex - 1.08, y2 + 0.8, ez + 0.54, 'metal');
      gb.box(ex + 1.08, y2, ez - 0.54, ex + 1.14, y2 + 0.8, ez + 0.54, 'metal');
      gb.box(ex - 0.96, y2 + 0.85, ez - 0.42, ex - 0.68, y2 + 0.99, ez - 0.22, 'lockerBlue'); // soldering station
      gb.box(ex - 0.6, y2 + 0.85, ez - 0.4, ex - 0.46, y2 + 0.97, ez - 0.24, 'metal');
      gb.box(ex + 0.66, y2 + 0.85, ez - 0.42, ex + 0.86, y2 + 0.92, ez - 0.16, 'chairYellow'); // multimeter
      gb.box(ex - 0.24, y2 + 0.85, ez - 0.28, ex + 0.08, y2 + 0.88, ez - 0.06, 'chairB'); // Arduino Uno/Mega
      gb.box(ex + 0.16, y2 + 0.85, ez - 0.26, ex + 0.4, y2 + 0.88, ez - 0.1, 'metal'); // ESP32
      gb.box(ex - 0.2, y2 + 0.85, ez + 0.06, ex + 0.3, y2 + 0.88, ez + 0.3, 'white'); // Breadboard
      gb.box(ex - 0.98, y2 + 0.85, ez + 0.18, ex - 0.48, y2 + 0.96, ez + 0.44, 'fireRed'); // component kit
      gb.addCol(ex - 1.2, ez - 0.6, ex + 1.2, ez + 0.6, y2, y2 + 1.0);
    });

    // 5) 6 Programming PC Workstations along West Wall (-65.6..-64.82) — grounded desk panels + full PCs + 5-star chairs!
    gb.box(-65.6, y2 + 0.72, -33.6, -64.82, y2 + 0.76, -23.2, 'white');
    for (let legZ = -33.55; legZ <= -23.2; legZ += 1.72) {
      gb.box(-65.56, y2, legZ, -64.88, y2 + 0.72, legZ + 0.055, 'metal');
    }
    gb.addCol(-65.6, -33.6, -64.82, -23.2, y2, y2 + 1.2);
    for (let k = 0; k < 6; k++) {
      const pz = -32.7 + k * 1.65;
      addPcWorkstation(gb, {
        id: `robotics-pc-${k + 1}`,
        label: `Robototexnika dasturlash PC #${k + 1}`,
        deskTopY: y2 + 0.76,
        floorY: y2,
        sx: -65.42,
        sz: pz,
        nx: 1,
        nz: 0,
        screenW: 0.46,
        screenH: 0.28,
        withTower: true,
      });
      addSwivelChair(gb, -64.42, y2, pz, -1, 0, 'chairNavy');
    }
    gb.lampAt(-61.8, -25.0, y2 + 0.85);
    gb.lampAt(-61.8, -31.0, y2 + 0.85);
    gb.lampAt(-53.5, -25.0, y2 + 0.85);
    gb.lampAt(-53.5, -31.0, y2 + 0.85);
    gb.roomBins.push({ id: 'bin-left-robotics', x: -49.45, y: y2, z: -22.25, yaw: -Math.PI * 0.5 });
  }

  // 4) 1X EAST SIDE: Long Narrow Informatics Hall (x = -46.5..-40.3, z = -30.7..-1.8 -> 6.2m x 28.9m = 179 m2!)
  // EXACT match to the user's hand-drawn sketch:
  // - 2 doors along west corridor wall (x = -46.6): Door 1 near south start (z = -5.5), Door 2 in middle (z = -16.8)
  // - South half (z = -14.2 .. -3.2): Double-sided center PC island spine facing BOTH east & west (10 pairs = 20 PCs)
  // - Middle open space around Door 2 (z = -19.8 .. -14.5): NO student PCs! Electronic Smart Board facing south toward class + Teacher's Desk beside it!
  // - North half (z = -29.6 .. -20.6): Independent self-study PC island (6 double-sided pairs = 12 PCs with orange chairs!)
  {
    const xSpine = -43.45; // centerline of the narrow long informatics hall

    const addDoublePcSpineZ = (z0: number, z1: number, chairMat: string, prefix: string, idPrefix: string) => {
      const len = z1 - z0;
      const count = Math.max(1, Math.floor(len / 1.0));
      const step = len / count;
      gb.box(xSpine - 0.68, y2 + 0.72, z0, xSpine + 0.68, y2 + 0.76, z1, 'white');
      gb.box(xSpine - 0.028, y2 + 0.76, z0, xSpine + 0.028, y2 + 1.02, z1, 'lockerGrey');
      // Grounded structural steel desk pedestals spaced cleanly along the entire island
      const panels = Math.max(2, Math.round(len / 2.6));
      for (let p = 0; p <= panels; p++) {
        const lz = z0 + 0.05 + ((len - 0.15) * p) / panels;
        gb.box(xSpine - 0.62, y2, lz, xSpine + 0.62, y2 + 0.72, lz + 0.055, 'metal');
      }
      gb.addCol(xSpine - 0.7, z0, xSpine + 0.7, z1, y2, y2 + 1.1);

      for (let i = 0; i < count; i++) {
        const pz = z0 + (i + 0.5) * step;
        // East-facing grounded PC workstation (+x side)
        addPcWorkstation(gb, {
          id: `${idPrefix}-e-${i + 1}`,
          label: `${prefix} #${i * 2 + 2}`,
          deskTopY: y2 + 0.76,
          floorY: y2,
          sx: xSpine + 0.145,
          sz: pz,
          nx: 1,
          nz: 0,
          screenW: 0.44,
          screenH: 0.27,
          withTower: true,
        });
        addSwivelChair(gb, xSpine + 0.94, y2, pz, -1, 0, chairMat, { armrests: false });

        // West-facing grounded PC workstation (-x side)
        addPcWorkstation(gb, {
          id: `${idPrefix}-w-${i + 1}`,
          label: `${prefix} #${i * 2 + 1}`,
          deskTopY: y2 + 0.76,
          floorY: y2,
          sx: xSpine - 0.145,
          sz: pz,
          nx: -1,
          nz: 0,
          screenW: 0.44,
          screenH: 0.27,
          withTower: true,
        });
        addSwivelChair(gb, xSpine - 0.94, y2, pz, 1, 0, chairMat, { armrests: false });
      }
    };

    // South main class PC rows (10 double-sided pairs = 20 interactive PCs)
    addDoublePcSpineZ(-13.8, -3.4, 'chairNavy', 'Katta Informatika PC', 'c2-main');

    // Middle open space around 2nd door (z = -19.6..-14.2): NO student PCs!
    // Electronic Smart Board on grounded floor stand facing south (+z toward class) + Teacher's Desk beside it
    {
      // Grounded twin steel floor stand legs & feet
      gb.box(xSpine - 0.95, y2, -17.05, xSpine - 0.85, y2 + 0.95, -16.55, 'metal');
      gb.box(xSpine + 0.85, y2, -17.05, xSpine + 0.95, y2 + 0.95, -16.55, 'metal');
      gb.box(xSpine - 1.35, y2 + 0.88, -16.85, xSpine + 1.35, y2 + 2.35, -16.72, 'metal');
      gb.picX('smartBoard', -16.72, xSpine - 1.25, xSpine + 1.25, y2 + 0.95, y2 + 2.25, 1, 0.006);
      gb.addCol(xSpine - 1.35, -16.95, xSpine + 1.35, -16.65, y2, y2 + 2.4);
      // Teacher's workstation desk, full PC & grounded executive swivel chair on east side of the open zone
      gb.box(-42.1, y2 + 0.72, -16.1, -40.7, y2 + 0.76, -15.2, 'desk');
      gb.box(-42.05, y2, -16.05, -42.0, y2 + 0.72, -15.25, 'white');
      gb.box(-40.75, y2, -16.05, -40.7, y2 + 0.72, -15.25, 'white');
      addPcWorkstation(gb, {
        id: 'c2-teacher-pc',
        label: "Informatika o'qituvchi kompyuteri",
        deskTopY: y2 + 0.76,
        floorY: y2,
        sx: -41.4,
        sz: -15.46,
        nx: 0,
        nz: -1,
        screenW: 0.46,
        screenH: 0.28,
        withTower: true,
      });
      addSwivelChair(gb, -41.4, y2, -16.46, 0, 1, 'chairB', { executive: true });
      gb.addCol(-42.1, -16.1, -40.7, -15.2, y2, y2 + 1.0);
    }

    // Glass acoustic divider separating the Independent Self-Study PC section
    gb.box(-44.6, y2, -19.85, -40.4, y2 + 1.65, -19.75, 'glassBalustrade');
    gb.box(-44.6, y2 + 1.62, -19.87, -40.4, y2 + 1.7, -19.73, 'rail');

    // North Independent Practice / Olympiad Zone: 6 double-sided pairs = 12 interactive PCs (orange chairs!)
    addDoublePcSpineZ(-29.2, -21.2, 'chairOrange', 'Olimpiada amaliyot PC', 'c2-olymp');

    // Server rack at north end near stairwell wall
    gb.box(-41.2, y2, -30.55, -40.45, y2 + 2.15, -29.85, { d: 'metal', nz: 'serverRack' });

    for (let lz = -28.5; lz <= -4; lz += 4.8) {
      gb.lampAt(-45.0, lz, y2 + 0.85);
      gb.lampAt(-41.9, lz, y2 + 0.85);
    }
    gb.roomBins.push({ id: 'bin-left-informatics', x: -46.22, y: y2, z: -15.4, yaw: Math.PI * 0.5 });
  }
}

function buildRearRestroomBuilding(gb: GeometryBuilder): void {
  // Walkable outdoor school restroom building behind main school (x = -17 .. 3, z = -80 .. -70)
  // Left half (-17 .. -7): Boys' Restroom (~10-15 capacity: 6 stalls + 5 urinals + 5 sinks)
  // Right half (-7 .. 3): Girls' Restroom (~10-15 capacity: 8 stalls + 6 sinks)
  const X0 = -17;
  const XM = -7;
  const X1 = 3;
  const Z0 = -80;
  const Z1 = -70;
  const y = 0.28;
  const H = 3.5;

  // Elevated tiled floor slab (ny: null skips invisible underside; exterior walls start at y0=y so zero Z-fighting!)
  gb.box(X0, 0, Z0, X1, y, Z1, { d: 'plinth', py: 'restroomTile', ny: null });
  gb.addPlat(X0, Z0, X1, Z1, y);
  // Two crisp entry threshold steps leading up onto the 0.28m plinth (aligned with collision ramps)
  gb.box(-13.2, 0.06, -69.98, -10.8, 0.17, -68.8, { d: 'concrete', py: 'marbleSteps', ny: null });
  gb.box(-13.1, 0.17, -69.98, -10.9, 0.275, -69.38, { d: 'concrete', py: 'marbleSteps', ny: null });
  gb.box(-3.2, 0.06, -69.98, -0.8, 0.17, -68.8, { d: 'concrete', py: 'marbleSteps', ny: null });
  gb.box(-3.1, 0.17, -69.98, -0.9, 0.275, -69.38, { d: 'concrete', py: 'marbleSteps', ny: null });
  gb.addRamp(-13.2, -70.0, -10.8, -68.8, y, 0);
  gb.addRamp(-3.2, -70.0, -0.8, -68.8, y, 0);

  // Exterior walls & central dividing wall between Boys (left) and Girls (right)
  gb.wall({
    ax: 'x',
    c: Z1 - 0.15,
    t: 0.3,
    a0: X0,
    a1: X1,
    y0: y,
    y1: H,
    yb: y,
    mn: 'restroomTile',
    mp: 'plaster',
    ops: [
      {
        a: -12.7,
        b: -11.3,
        y0: 0,
        y1: 2.15,
        k: 'd',
        leaf: -1,
        hinge: 'a',
        genderAccess: 'boy',
        doorLabel: "Orqa hojatxona (O'g'il)",
      },
      {
        a: -2.7,
        b: -1.3,
        y0: 0,
        y1: 2.15,
        k: 'd',
        leaf: -1,
        hinge: 'a',
        genderAccess: 'girl',
        doorLabel: 'Orqa hojatxona (Qiz)',
      },
      { a: -15.8, b: -14.0, y0: 1.8, y1: 2.6, k: 'w' },
      { a: -9.8, b: -8.0, y0: 1.8, y1: 2.6, k: 'w' },
      { a: -6.0, b: -4.2, y0: 1.8, y1: 2.6, k: 'w' },
      { a: 0.0, b: 1.8, y0: 1.8, y1: 2.6, k: 'w' },
    ],
  });
  gb.wall({ ax: 'x', c: Z0 + 0.15, t: 0.3, a0: X0, a1: X1, y0: y, y1: H, yb: y, mn: 'plaster', mp: 'restroomTile', ops: [{ a: -14.5, b: -9.5, y0: 1.9, y1: 2.6, k: 'w' }, { a: -4.5, b: 0.5, y0: 1.9, y1: 2.6, k: 'w' }] });
  gb.wall({ ax: 'z', c: X0 + 0.15, t: 0.3, a0: Z0, a1: Z1, y0: y, y1: H, yb: y, mn: 'plaster', mp: 'restroomTile' });
  gb.wall({ ax: 'z', c: X1 - 0.15, t: 0.3, a0: Z0, a1: Z1, y0: y, y1: H, yb: y, mn: 'restroomTile', mp: 'plaster' });
  gb.wall({ ax: 'z', c: XM, t: 0.24, a0: Z0 + 0.3, a1: Z1 - 0.3, y0: y, y1: H, mn: 'restroomTile', mp: 'restroomTile' });

  // Roof & cornice
  gb.box(X0 - 0.3, H, Z0 - 0.3, X1 + 0.3, H + 0.3, Z1 + 0.3, { d: 'white', ny: 'ceiling' });
  gb.hip(X0 - 0.55, Z0 - 0.55, X1 + 0.55, Z1 + 0.55, H + 0.3, 1.65, 'roof');

  // Door labels above both entrances
  gb.plateX("O'G'IL BOLLAR", -12.0, Z1 + 0.04, -1, y);
  gb.plateX('QIZ BOLLAR', -2.0, Z1 + 0.04, -1, y);

  // LEFT SIDE (-16.7..-7.2): Boys' Restroom — 6 HPL interactive stalls + sculpted toilets + 5 urinals + 5 recessed sinks
  for (let i = 0; i < 6; i++) {
    const sx = -16.4 + i * 1.48;
    gb.box(sx, y + 0.14, Z0 + 0.35, sx + 0.045, y + 2.05, Z0 + 2.25, 'lockerGrey');
    gb.box(sx, y, Z0 + 2.1, sx + 0.045, y + 0.14, Z0 + 2.16, 'rail');
    gb.box(sx + 1.08, y + 0.14, Z0 + 2.2, sx + 1.48, y + 2.05, Z0 + 2.25, 'lockerGrey');
    gb.addCol(sx - 0.01, Z0 + 0.35, sx + 0.055, Z0 + 2.25, y, y + 2.05);
    gb.addCol(sx + 1.08, Z0 + 2.19, sx + 1.48, Z0 + 2.26, y, y + 2.05);
    gb.addCol(sx + 0.54, Z0 + 0.35, sx + 0.96, Z0 + 0.96, y, y + 0.85);
    gb.restroomToilets.push({ x: sx + 0.75, y, z: Z0 + 0.36, yaw: 0 });
    gb.restroomStalls.push({
      id: `rear-boys-stall-${i}`,
      ax: 'x',
      c: Z0 + 2.225,
      a: sx + 0.045,
      b: sx + 1.08,
      y0: y + 0.14,
      y1: y + 2.0,
      openSign: -1,
      colorMat: 'lockerBlue',
      occupied: i % 3 === 1,
      roomKind: 'toiletBoys',
      bounds: [sx + 0.045, Z0 + 0.35, sx + 1.48, Z0 + 2.2],
      toiletAimX: sx + 0.75,
      toiletAimY: y + 0.46,
      toiletAimZ: Z0 + 0.74,
      latchOffsetAlongDoor: 0.94,
      latchY: y + 1.04,
    });
  }
  gb.box(-16.4 + 6 * 1.48, y + 0.14, Z0 + 0.35, -16.4 + 6 * 1.48 + 0.045, y + 2.05, Z0 + 2.25, 'lockerGrey');
  gb.addCol(-16.4 + 6 * 1.48 - 0.01, Z0 + 0.35, -16.4 + 6 * 1.48 + 0.055, Z0 + 2.25, y, y + 2.05);
  // 5 Sculpted Ceramic Urinals along west wall with HPL privacy dividers
  for (let i = 0; i < 5; i++) {
    const uz = -76.6 + i * 1.15;
    gb.restroomUrinals.push({ x: X0 + 0.32, y, z: uz, yaw: Math.PI * 0.5 });
    gb.box(X0 + 0.32, y + 0.48, uz + 0.52, X0 + 0.8, y + 1.48, uz + 0.56, 'lockerGrey');
  }
  // 5 Recessed Sinks with TRUE countertop cutouts + curved sensor faucets + wide mirror + soap dispensers
  {
    const bvx0 = XM - 0.72;
    const bvx1 = XM - 0.14;
    const bvz0 = -76.6;
    const bvz1 = -71.0;
    const bFrontX = bvx0 + 0.08;
    const bBackX = bvx1 - 0.115;
    gb.box(bvx0, y + 0.76, bvz0, bFrontX, y + 0.84, bvz1, 'white');
    gb.box(bBackX, y + 0.76, bvz0, bvx1, y + 0.84, bvz1, 'white');
    let curZ = bvz0;
    for (let i = 0; i < 5; i++) {
      const sz = -76.1 + i * 1.1;
      const cutA = sz - 0.22;
      const cutB = sz + 0.22;
      if (cutA > curZ + 0.01) gb.box(bFrontX, y + 0.76, curZ, bBackX, y + 0.84, cutA, 'white');
      curZ = cutB;
    }
    if (bvz1 > curZ + 0.01) gb.box(bFrontX, y + 0.76, curZ, bBackX, y + 0.84, bvz1, 'white');
    gb.box(bvx0 + 0.01, y + 0.69, bvz0, bvx0 + 0.04, y + 0.76, bvz1, 'lockerGrey');
  }
  gb.box(XM - 0.18, y + 1.05, -76.5, XM - 0.13, y + 1.98, -71.1, { d: 'rail', nx: 'mirror' });
  for (let i = 0; i < 5; i++) {
    const sz = -76.1 + i * 1.1;
    gb.restroomSinks.push({ x: XM - 0.43, y: y + 0.84, z: sz, yaw: -Math.PI * 0.5 });
    gb.restroomExtras.push({ kind: 'soap', x: XM - 0.16, y: y + 1.14, z: sz + 0.35, yaw: -Math.PI * 0.5 });
  }
  gb.restroomExtras.push(
    { kind: 'dryer', x: XM - 0.16, y: y + 1.12, z: -70.62, yaw: -Math.PI * 0.5 },
    { kind: 'towel', x: XM - 0.16, y: y + 1.48, z: -70.58, yaw: -Math.PI * 0.5 },
    { kind: 'bin', x: XM - 0.36, y, z: -70.58, yaw: 0 },
    { kind: 'vent', x: -12.0, y: y + 3.23, z: -74.0, yaw: 0 },
  );
  gb.addCol(XM - 0.74, -76.6, XM - 0.12, -71.0, y, y + 1.0);

  // RIGHT SIDE (-6.8..2.7): Girls' Restroom — 8 HPL interactive stalls + sculpted toilets + 6 recessed sinks
  for (let i = 0; i < 6; i++) {
    const sx = -6.4 + i * 1.48;
    gb.box(sx, y + 0.14, Z0 + 0.35, sx + 0.045, y + 2.05, Z0 + 2.25, 'lockerGrey');
    gb.box(sx, y, Z0 + 2.1, sx + 0.045, y + 0.14, Z0 + 2.16, 'rail');
    gb.box(sx + 1.08, y + 0.14, Z0 + 2.2, sx + 1.48, y + 2.05, Z0 + 2.25, 'lockerGrey');
    gb.addCol(sx - 0.01, Z0 + 0.35, sx + 0.055, Z0 + 2.25, y, y + 2.05);
    gb.addCol(sx + 1.08, Z0 + 2.19, sx + 1.48, Z0 + 2.26, y, y + 2.05);
    gb.addCol(sx + 0.54, Z0 + 0.35, sx + 0.96, Z0 + 0.96, y, y + 0.85);
    gb.restroomToilets.push({ x: sx + 0.75, y, z: Z0 + 0.36, yaw: 0 });
    gb.restroomStalls.push({
      id: `rear-girls-n-stall-${i}`,
      ax: 'x',
      c: Z0 + 2.225,
      a: sx + 0.045,
      b: sx + 1.08,
      y0: y + 0.14,
      y1: y + 2.0,
      openSign: -1,
      colorMat: 'accentWarm',
      occupied: i % 4 === 2,
      roomKind: 'toiletGirls',
      bounds: [sx + 0.045, Z0 + 0.35, sx + 1.48, Z0 + 2.2],
      toiletAimX: sx + 0.75,
      toiletAimY: y + 0.46,
      toiletAimZ: Z0 + 0.74,
      latchOffsetAlongDoor: 0.94,
      latchY: y + 1.04,
    });
  }
  gb.box(-6.4 + 6 * 1.48, y + 0.14, Z0 + 0.35, -6.4 + 6 * 1.48 + 0.045, y + 2.05, Z0 + 2.25, 'lockerGrey');
  gb.addCol(-6.4 + 6 * 1.48 - 0.01, Z0 + 0.35, -6.4 + 6 * 1.48 + 0.055, Z0 + 2.25, y, y + 2.05);
  // 2 extra stalls along east wall (total 8 stalls!)
  for (let i = 0; i < 2; i++) {
    const sz = -76.4 + i * 1.5;
    gb.box(X1 - 2.15, y + 0.14, sz, X1 - 0.32, y + 2.05, sz + 0.045, 'lockerGrey');
    gb.box(X1 - 2.15, y + 0.14, sz + 1.08, X1 - 2.1, y + 2.05, sz + 1.5, 'lockerGrey');
    gb.addCol(X1 - 2.15, sz - 0.01, X1 - 0.32, sz + 0.055, y, y + 2.05);
    gb.addCol(X1 - 2.16, sz + 1.08, X1 - 2.09, sz + 1.5, y, y + 2.05);
    gb.addCol(X1 - 0.94, sz + 0.52, X1 - 0.32, sz + 0.92, y, y + 0.85);
    gb.restroomToilets.push({ x: X1 - 0.35, y, z: sz + 0.72, yaw: -Math.PI * 0.5 });
    gb.restroomStalls.push({
      id: `rear-girls-e-stall-${i}`,
      ax: 'z',
      c: X1 - 2.125,
      a: sz + 0.045,
      b: sz + 1.08,
      y0: y + 0.14,
      y1: y + 2.0,
      openSign: -1,
      colorMat: 'accentWarm',
      occupied: i === 1,
      roomKind: 'toiletGirls',
      bounds: [X1 - 2.1, sz + 0.045, X1 - 0.32, sz + 1.5],
      toiletAimX: X1 - 0.72,
      toiletAimY: y + 0.46,
      toiletAimZ: sz + 0.72,
      latchOffsetAlongDoor: 0.94,
      latchY: y + 1.04,
    });
  }
  gb.box(X1 - 2.15, y + 0.14, -73.4, X1 - 0.32, y + 2.05, -73.355, 'lockerGrey');
  gb.addCol(X1 - 2.15, -73.41, X1 - 0.32, -73.345, y, y + 2.05);
  // 6 Recessed Sinks with TRUE countertop cutouts + curved sensor faucets + long mirror along center dividing wall
  {
    const gvx0 = XM + 0.14;
    const gvx1 = XM + 0.72;
    const gvz0 = -76.8;
    const gvz1 = -70.8;
    const gBackX = gvx0 + 0.115;
    const gFrontX = gvx1 - 0.08;
    gb.box(gvx0, y + 0.76, gvz0, gBackX, y + 0.84, gvz1, 'white');
    gb.box(gFrontX, y + 0.76, gvz0, gvx1, y + 0.84, gvz1, 'white');
    let curZ = gvz0;
    for (let i = 0; i < 6; i++) {
      const sz = -76.3 + i * 0.98;
      const cutA = sz - 0.22;
      const cutB = sz + 0.22;
      if (cutA > curZ + 0.01) gb.box(gBackX, y + 0.76, curZ, gFrontX, y + 0.84, cutA, 'white');
      curZ = cutB;
    }
    if (gvz1 > curZ + 0.01) gb.box(gBackX, y + 0.76, curZ, gFrontX, y + 0.84, gvz1, 'white');
    gb.box(gvx1 - 0.04, y + 0.69, gvz0, gvx1 - 0.01, y + 0.76, gvz1, 'lockerGrey');
  }
  gb.box(XM + 0.13, y + 1.05, -76.7, XM + 0.18, y + 1.98, -70.9, { d: 'rail', px: 'mirror' });
  for (let i = 0; i < 6; i++) {
    const sz = -76.3 + i * 0.98;
    gb.restroomSinks.push({ x: XM + 0.43, y: y + 0.84, z: sz, yaw: Math.PI * 0.5 });
    gb.restroomExtras.push({ kind: 'soap', x: XM + 0.16, y: y + 1.14, z: sz + 0.32, yaw: Math.PI * 0.5 });
  }
  gb.restroomExtras.push(
    { kind: 'dryer', x: XM + 0.16, y: y + 1.12, z: -70.58, yaw: Math.PI * 0.5 },
    { kind: 'towel', x: XM + 0.16, y: y + 1.48, z: -70.55, yaw: Math.PI * 0.5 },
    { kind: 'bin', x: XM + 0.36, y, z: -70.58, yaw: 0 },
    { kind: 'vent', x: -2.0, y: y + 3.23, z: -74.0, yaw: 0 },
  );
  gb.addCol(XM + 0.12, -76.8, XM + 0.74, -70.8, y, y + 1.0);

  // Bright interior ceiling lights
  [-14, -10, -4, 0].forEach((lx) => {
    gb.lampAt(lx, -75.8, y);
    gb.lampAt(lx, -72.2, y);
  });
}

export function buildSideBlocks(gb: GeometryBuilder): void {
  // North-South elongated Left Block (x: -66..-40, z: -35..9) matching hand-drawn 2X:1X sketch & aerial red outline!
  gb.box(-66.05, 0, -35.05, -39.95, L1 - 0.04, 9.05, { d: 'plinth', py: null });
  gb.box(-66.3, 8.4, -35.3, -39.7, 8.8, 9.3, { d: 'white', ny: 'ceiling' });
  gb.hip(-66.6, -35.6, -39.4, 9.6, 8.8, 2.5, 'roof');
  buildLeftBlock(gb);
  buildLink(gb, -40, -33, 'Oshxona', -40, -1, true); // 2-STORY YC BRIDGE!

  // North-South elongated Right Block (x: 40..66, z: -32..9) — offset facade trim 0.008m proud (ZERO Z-fighting!)
  gb.box(39.95, 0, -32.05, 66.05, L1 - 0.04, 9.05, { d: 'plinth', py: null });
  // South wall cladding: skirt below sills (y=1.65), plus pillars between the two lower room windows (41.6..44.2 & 47.4..50.0)
  gb.box(40, 0.75, 9.008, 66, 1.63, 9.042, 'facadeGrey');
  gb.box(40, 1.63, 9.008, 41.56, 2.25, 9.042, 'facadeGrey');
  gb.box(44.24, 1.63, 9.008, 47.36, 2.25, 9.042, 'facadeGrey');
  gb.box(50.04, 1.63, 9.008, 66, 2.25, 9.042, 'facadeGrey');
  gb.box(66.008, 0.75, -32, 66.042, 2.25, 9, 'facadeGrey');
  // North wall cladding split cleanly around the rear gym exit door (x=52.0..54.0)
  gb.box(40, 0.75, -32.042, 51.96, 2.25, -32.008, 'facadeGrey');
  gb.box(54.04, 0.75, -32.042, 66, 2.25, -32.008, 'facadeGrey');
  gb.box(39.7, 8.6, -32.3, 66.3, 9.0, 9.3, { d: 'white', ny: 'ceiling' });
  gb.hip(39.4, -32.6, 66.6, 9.6, 9.0, 3.0, 'roof');
  buildGym(gb);
  buildLink(gb, 33, 40, 'Sport zali', 40, 1, false);

  // Rear Walkable Restroom Building (Boys left, Girls right, 10-15 capacity each)
  buildRearRestroomBuilding(gb);
}

export function buildRoomPlateAtlas(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  anisotropy: number,
): THREE.Texture {
  const CW = 256;
  const CH = 128;
  const COLS = 8;
  const ROWS = 10;
  const cell: Record<string, number> = {};

  const c = document.createElement('canvas');
  c.width = CW * COLS;
  c.height = CH * ROWS;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  const roomKindMap = new Map<number, RoomKind>();
  gb.rooms.forEach((r) => roomKindMap.set(r.id, r.kind));

  const drawPlaqueIcon = (ctx: CanvasRenderingContext2D, cx: number, cy: number, kind?: RoomKind, rawLabel?: string) => {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const upper = (rawLabel ?? '').toUpperCase();

    if (upper === 'LIFT') {
      // Crisp elevator cabin + up/down arrows icon
      ctx.strokeRect(cx - 14, cy - 16, 28, 32);
      ctx.beginPath();
      // Up arrow
      ctx.moveTo(cx - 5, cy - 2);
      ctx.lineTo(cx, cy - 10);
      ctx.lineTo(cx + 5, cy - 2);
      // Down arrow
      ctx.moveTo(cx - 5, cy + 4);
      ctx.lineTo(cx, cy + 12);
      ctx.lineTo(cx + 5, cy + 4);
      ctx.stroke();
    } else if (kind === 'informatics' || kind === 'server' || upper.includes('INFORMATIKA')) {
      // Minimal monitor icon
      ctx.strokeRect(cx - 18, cy - 14, 36, 23);
      ctx.beginPath();
      ctx.moveTo(cx, cy + 9);
      ctx.lineTo(cx, cy + 16);
      ctx.moveTo(cx - 11, cy + 16);
      ctx.lineTo(cx + 11, cy + 16);
      ctx.stroke();
    } else if (kind === 'chemistry') {
      // Minimal Erlenmeyer flask icon
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 16);
      ctx.lineTo(cx + 6, cy - 16);
      ctx.moveTo(cx - 4, cy - 16);
      ctx.lineTo(cx - 4, cy - 4);
      ctx.lineTo(cx - 15, cy + 15);
      ctx.lineTo(cx + 15, cy + 15);
      ctx.lineTo(cx + 4, cy - 4);
      ctx.lineTo(cx + 4, cy - 16);
      ctx.stroke();
    } else if (kind === 'physics' || kind === 'robotics') {
      // Minimal atom / orbit icon
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 17, 7, Math.PI / 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 17, 7, -Math.PI / 4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'biology') {
      // Minimal leaf icon
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy + 14);
      ctx.quadraticCurveTo(cx - 14, cy - 12, cx + 14, cy - 14);
      ctx.quadraticCurveTo(cx + 12, cy + 12, cx - 13, cy + 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy + 14);
      ctx.lineTo(cx + 7, cy - 6);
      ctx.stroke();
    } else if (kind === 'medical') {
      // Medical cross
      ctx.fillRect(cx - 4, cy - 14, 8, 28);
      ctx.fillRect(cx - 14, cy - 4, 28, 8);
    } else if (kind === 'toiletBoys' || kind === 'toiletGirls' || upper.includes('BOLLAR')) {
      // Minimal WC person icon
      ctx.beginPath();
      ctx.arc(cx, cy - 11, 5, 0, Math.PI * 2);
      ctx.fill();
      if (kind === 'toiletGirls' || upper.includes('QIZ')) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx - 11, cy + 15);
        ctx.lineTo(cx + 11, cy + 15);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(cx - 7, cy - 4, 14, 19);
      }
    } else if (kind === 'library') {
      // Open book icon
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx - 16, cy - 13);
      ctx.lineTo(cx - 16, cy + 11);
      ctx.lineTo(cx, cy + 14);
      ctx.lineTo(cx + 16, cy + 11);
      ctx.lineTo(cx + 16, cy - 13);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx, cy + 14);
      ctx.stroke();
    } else {
      // Minimal classroom board icon
      ctx.strokeRect(cx - 16, cy - 12, 32, 21);
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 14);
      ctx.lineTo(cx + 10, cy + 14);
      ctx.stroke();
    }
    ctx.restore();
  };

  gb.labels.forEach((key, i) => {
    if (i >= COLS * ROWS) return;
    const x = (i % COLS) * CW;
    const y = Math.floor(i / COLS) * CH;
    const isRoom = typeof key === 'number';
    const nm = isRoom ? ROOM_NAMES[key] : String(key);
    const kind = isRoom ? roomKindMap.get(key) : undefined;

    // Sleek modern architectural door plaque with colored icon badge on left
    g.fillStyle = '#1e3a6e';
    g.fillRect(x, y, CW, CH);
    g.fillStyle = '#f8fafc';
    g.fillRect(x + 6, y + 6, CW - 12, CH - 12);
    // Left icon band
    g.fillStyle = kind === 'toiletGirls' ? '#be185d' : kind === 'medical' ? '#dc2626' : '#1b47ad';
    g.fillRect(x + 6, y + 6, 66, CH - 12);
    drawPlaqueIcon(g, x + 39, y + CH / 2, kind, nm);

    g.fillStyle = '#1e293b';
    const tx = x + 72 + (CW - 78) / 2;
    const maxW = CW - 92;
    if (isRoom && nm) {
      g.font = '700 44px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText(String(key), tx, y + 44);
      let fs = 21;
      g.font = `700 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
      while (g.measureText(nm).width > maxW && fs > 11) {
        fs -= 2;
        g.font = `700 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
      }
      g.fillText(nm, tx, y + 92);
    } else if (isRoom) {
      g.font = '700 62px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText(String(key), tx, y + CH / 2 + 4);
    } else {
      let fs = 32;
      g.font = `700 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
      while (g.measureText(nm).width > maxW && fs > 12) {
        fs -= 2;
        g.font = `700 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
      }
      g.fillText(nm, tx, y + CH / 2 + 3);
    }
    cell[String(key)] = i;
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;

  mats.plates = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.05 });

  gb.plates.forEach((p) => {
    const i = cell[String(p.id)];
    if (i === undefined) return;
    const u0 = (i % COLS) / COLS;
    const u1 = u0 + 1 / COLS;
    const v1 = 1 - Math.floor(i / COLS) / ROWS;
    const v0 = v1 - 1 / ROWS;
    gb.quad('plates', p.v[0], p.v[1], p.v[2], p.v[3], p.n[0], p.n[1], p.n[2], [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  });

  return tex;
}
