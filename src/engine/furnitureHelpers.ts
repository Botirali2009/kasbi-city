import { GeometryBuilder, type BoxFaceMap } from './geometryBuilder';

/**
 * Reusable architectural-grade 3D furniture & PC workstation helpers.
 * Every chair, stool, table, and monitor is 100% grounded to its floor/desk plane
 * with proper multi-part silhouettes (5-star swivel bases, 4-leg tubular steel frames,
 * monitor neck + base plate, QWERTY keyboards, ergonomic mice + mousepads, ATX towers).
 */

function lbox(
  gb: GeometryBuilder,
  ox: number,
  oz: number,
  fx: number,
  fz: number,
  f0: number,
  f1: number,
  r0: number,
  r1: number,
  y0: number,
  y1: number,
  mat: string | BoxFaceMap,
): void {
  const rx = fz;
  const rz = -fx;
  const xA = ox + fx * f0 + rx * r0;
  const xB = ox + fx * f1 + rx * r1;
  const zA = oz + fz * f0 + rz * r0;
  const zB = oz + fz * f1 + rz * r1;
  gb.box(Math.min(xA, xB), y0, Math.min(zA, zB), Math.max(xA, xB), y1, Math.max(zA, zB), mat);
}

const CHAIR_HEX: Record<string, number> = {
  chairB: 0x16806c,
  chairG: 0x2d6bc4,
  chairOrange: 0xd96b2b,
  chairYellow: 0xd9a426,
  chairNavy: 0x1d438a,
  chairPlastic: 0x252c36,
};

/**
 * Emits a grounded, curved ergonomic 4-leg tubular steel student / reading / dining chair
 * rendered via InstancedMesh in src/world/classroomFurniture.ts.
 * (dirX, dirZ) is the direction the seated person faces (unit cardinal vector).
 */
export function addStudentChair(
  gb: GeometryBuilder,
  cx: number,
  y: number,
  cz: number,
  dirX: number,
  dirZ: number,
  seatMat: string,
  scale = 1,
  yawJitter = 0,
): void {
  const yaw = Math.atan2(-dirZ, dirX) + yawJitter;
  gb.studentChairs.push({
    x: cx,
    y,
    z: cz,
    yaw,
    colorHex: CHAIR_HEX[seatMat] ?? 0x2d6bc4,
    scale,
  });
}

/**
 * Grounded ergonomic office / computer swivel chair with 5-star caster base,
 * pneumatic gas-lift column, cushioned seat, spine support, lumbar backrest, and optional armrests.
 * (dirX, dirZ) is the direction the seated user faces (toward the monitor).
 */
export function addSwivelChair(
  gb: GeometryBuilder,
  cx: number,
  y: number,
  cz: number,
  dirX: number,
  dirZ: number,
  seatMat: string,
  opts: { armrests?: boolean; executive?: boolean } = {},
): void {
  const exec = opts.executive ?? false;
  const hw = exec ? 0.24 : 0.21;
  const hd = exec ? 0.23 : 0.2;
  const seatY = y + 0.445;
  const backTop = exec ? y + 1.04 : y + 0.91;

  // 1. Grounded 5-star rolling caster base (touches floor y cleanly!)
  lbox(gb, cx, cz, dirX, dirZ, -0.055, 0.055, -0.055, 0.055, y + 0.048, y + 0.1, 'chairPlastic');
  const rad = exec ? 0.27 : 0.24;
  lbox(gb, cx, cz, dirX, dirZ, -rad, rad, -0.022, 0.022, y + 0.048, y + 0.078, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -0.022, 0.022, -rad, rad, y + 0.048, y + 0.078, 'chairPlastic');
  const dRad = rad * 0.72;
  const wheelCoords: Array<[number, number]> = [
    [rad - 0.02, 0],
    [-rad + 0.02, 0],
    [0, rad - 0.02],
    [0, -rad + 0.02],
    [-dRad, dRad],
    [-dRad, -dRad],
  ];
  lbox(gb, cx, cz, dirX, dirZ, -dRad, -0.03, 0.03, dRad, y + 0.05, y + 0.072, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -dRad, -0.03, -dRad, -0.03, y + 0.05, y + 0.072, 'chairPlastic');
  for (let i = 0; i < 4; i++) {
    const [wf, wr] = wheelCoords[i];
    lbox(gb, cx, cz, dirX, dirZ, wf - 0.024, wf + 0.024, wr - 0.022, wr + 0.022, y, y + 0.05, 'metal');
  }

  // 2. Chrome gas-lift pneumatic cylinder + under-seat tilt mechanism
  lbox(gb, cx, cz, dirX, dirZ, -0.026, 0.026, -0.026, 0.026, y + 0.09, y + 0.28, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -0.018, 0.018, -0.018, 0.018, y + 0.28, seatY - 0.035, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, -0.09, 0.09, -0.08, 0.08, seatY - 0.045, seatY, 'chairPlastic');

  // 3. Seat pan shell + thick upholstered cushion
  lbox(gb, cx, cz, dirX, dirZ, -hd, hd, -hw, hw, seatY - 0.014, seatY + 0.006, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -hd + 0.005, hd + 0.005, -hw + 0.005, hw - 0.005, seatY + 0.006, seatY + 0.055, seatMat);

  // 4. Curved backrest spine bracket + ergonomic lumbar backrest
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.055, -0.04, -0.032, 0.032, seatY - 0.032, seatY - 0.006, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.055, -hd - 0.02, -0.036, 0.036, seatY - 0.02, seatY + 0.28, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.042, -hd - 0.012, -hw, hw, seatY + 0.13, backTop, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.012, -hd + 0.024, -hw + 0.01, hw - 0.01, seatY + 0.14, backTop - 0.01, seatMat);

  // 5. Sleek T-armrests
  if (opts.armrests !== false) {
    const armY = seatY + 0.2;
    [-1, 1].forEach((side) => {
      const rIn = side > 0 ? hw : -hw - 0.035;
      const rOut = side > 0 ? hw + 0.035 : -hw;
      lbox(gb, cx, cz, dirX, dirZ, -0.03, 0.03, side > 0 ? hw - 0.05 : -hw - 0.025, side > 0 ? hw + 0.025 : -hw + 0.05, seatY - 0.02, seatY + 0.01, 'chairPlastic');
      lbox(gb, cx, cz, dirX, dirZ, -0.025, 0.025, rIn + 0.005, rOut - 0.005, seatY - 0.01, armY, 'chairPlastic');
      lbox(gb, cx, cz, dirX, dirZ, -0.14, 0.12, rIn - 0.008, rOut + 0.008, armY, armY + 0.026, 'chairPlastic');
    });
  }
}

/**
 * Grounded 4-leg lab / maker / canteen stool with footrest ring and cushioned top.
 */
export function addLabStool(
  gb: GeometryBuilder,
  cx: number,
  y: number,
  cz: number,
  seatMat: string,
  height = 0.54,
): void {
  const hw = 0.16;
  const legOff = 0.13;
  const footY = y + Math.min(0.18, height * 0.34);

  [
    [-legOff, -legOff],
    [-legOff, legOff],
    [legOff, -legOff],
    [legOff, legOff],
  ].forEach(([ox, oz]) => {
    gb.box(cx + ox - 0.014, y + 0.018, cz + oz - 0.014, cx + ox + 0.014, y + height - 0.04, cz + oz + 0.014, 'rail');
    gb.box(cx + ox - 0.018, y, cz + oz - 0.018, cx + ox + 0.018, y + 0.02, cz + oz + 0.018, 'chairPlastic');
  });

  gb.box(cx - legOff, footY, cz - legOff - 0.01, cx + legOff, footY + 0.02, cz - legOff + 0.01, 'rail');
  gb.box(cx - legOff, footY, cz + legOff - 0.01, cx + legOff, footY + 0.02, cz + legOff + 0.01, 'rail');
  gb.box(cx - legOff - 0.01, footY, cz - legOff, cx - legOff + 0.01, footY + 0.02, cz + legOff, 'rail');
  gb.box(cx + legOff - 0.01, footY, cz - legOff, cx + legOff + 0.01, footY + 0.02, cz + legOff, 'rail');

  gb.box(cx - hw + 0.01, y + height - 0.052, cz - hw + 0.01, cx + hw - 0.01, y + height - 0.036, cz + hw - 0.01, 'chairPlastic');
  gb.box(cx - hw, y + height - 0.038, cz - hw, cx + hw, y + height, cz + hw, seatMat);
}

/**
 * Grounded 4-leg table/desk with solid floor glides and structural apron rails.
 */
export function addGroundedTable(
  gb: GeometryBuilder,
  x0: number,
  y: number,
  z0: number,
  x1: number,
  z1: number,
  h: number,
  topMat: string,
  legMat = 'metal',
): void {
  const thick = 0.042;
  const inset = 0.06;
  const legW = 0.046;
  gb.box(x0, y + h - thick, z0, x1, y + h, z1, topMat);
  gb.box(x0 + inset, y + h - thick - 0.045, z0 + inset, x1 - inset, y + h - thick, z0 + inset + 0.028, legMat);
  gb.box(x0 + inset, y + h - thick - 0.045, z1 - inset - 0.028, x1 - inset, y + h - thick, z1 - inset, legMat);
  gb.box(x0 + inset, y + h - thick - 0.045, z0 + inset, x0 + inset + 0.028, y + h - thick, z1 - inset, legMat);
  gb.box(x1 - inset - 0.028, y + h - thick - 0.045, z0 + inset, x1 - inset, y + h - thick, z1 - inset, legMat);
  [
    [x0 + inset, z0 + inset],
    [x1 - inset - legW, z0 + inset],
    [x0 + inset, z1 - inset - legW],
    [x1 - inset - legW, z1 - inset - legW],
  ].forEach(([lx, lz]) => {
    gb.box(lx, y, lz, lx + legW, y + h - thick, lz + legW, legMat);
  });
}

export interface PcWorkstationOpts {
  id: string;
  label: string;
  deskTopY: number;
  floorY: number;
  /** Center of monitor stand base on desk surface */
  sx: number;
  sz: number;
  /** Outward screen normal pointing toward the seated user (cardinal unit vector) */
  nx: number;
  nz: number;
  screenW?: number;
  screenH?: number;
  /** Place an ATX desktop tower under the desk (or on the desk if towerOnDesk=true) */
  withTower?: boolean;
  towerOnDesk?: boolean;
  /** Tighter forward keyboard/mouse depth for shallow 50cm classroom desks */
  compact?: boolean;
}

/**
 * Emits a complete, realistic, InstancedMesh-batched desktop PC workstation
 * (rendered in src/world/computerLab.ts with curved TubeGeometry cables)
 * AND registers the exact matching interactive PcStationSpec in gb.pcs.
 */
export function addPcWorkstation(gb: GeometryBuilder, o: PcWorkstationOpts): void {
  const { sx, sz, nx, nz, deskTopY, floorY } = o;
  const sw = o.screenW ?? 0.46;
  const sh = o.screenH ?? 0.275;
  const compact = o.compact ?? false;
  const scaleH = sh / 0.275;
  const screenBottomY = deskTopY + 0.095 * scaleH;
  const screenCenterY = screenBottomY + sh * 0.5;
  const frontF = 0.036;

  gb.pcWorkstations.push({
    sx,
    sz,
    deskTopY,
    floorY,
    nx,
    nz,
    screenW: sw,
    screenH: sh,
    withTower: o.withTower !== false,
    towerOnDesk: o.towerOnDesk ?? false,
    compact,
  });

  // Emit exact interactive PcStationSpec so click/E zoom & desktop overlay align pixel-for-pixel
  const screenWorldX = sx + nx * (frontF + 0.002);
  const screenWorldZ = sz + nz * (frontF + 0.002);
  gb.pcs.push({
    id: o.id,
    x: sx + nx * 0.55,
    y: floorY,
    z: sz + nz * 0.55,
    screenX: screenWorldX,
    screenY: screenCenterY,
    screenZ: screenWorldZ,
    nx,
    nz,
    screenW: sw,
    screenH: sh,
    label: o.label,
  });
}
