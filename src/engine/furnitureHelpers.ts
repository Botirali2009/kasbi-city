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

/**
 * Emits a top-facing (+Y) quad with upright UV mapping oriented to local forward (fx, fz):
 * (f1, r0) -> UV [0, 0] (bottom-left nearest user)
 * (f1, r1) -> UV [1, 0] (bottom-right nearest user)
 * (f0, r1) -> UV [1, 1] (top-right farthest from user)
 * (f0, r0) -> UV [0, 1] (top-left farthest from user)
 */
function lquadTop(
  gb: GeometryBuilder,
  mat: string,
  ox: number,
  oz: number,
  fx: number,
  fz: number,
  f0: number,
  f1: number,
  r0: number,
  r1: number,
  y: number,
): void {
  const rx = fz;
  const rz = -fx;
  const pt = (f: number, r: number): number[] => [ox + fx * f + rx * r, y, oz + fz * f + rz * r];
  gb.quad(mat, pt(f1, r0), pt(f1, r1), pt(f0, r1), pt(f0, r0), 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
}

function lpicFront(
  gb: GeometryBuilder,
  mat: string,
  ox: number,
  oz: number,
  fx: number,
  fz: number,
  fPos: number,
  r0: number,
  r1: number,
  y0: number,
  y1: number,
): void {
  const rx = fz;
  const rz = -fx;
  const xA = ox + fx * fPos + rx * r0;
  const zA = oz + fz * fPos + rz * r0;
  const xB = ox + fx * fPos + rx * r1;
  const zB = oz + fz * fPos + rz * r1;
  // Counter-clockwise when viewed from front (+fx, +fz)
  // User's left is r0, user's right is r1 -> looking AT screen from +f, left on screen is r0, right is r1
  //Wait: check cross product of (p(r1,y0)-p(r0,y0)) x (p(r1,y1)-p(r0,y0)):
  // (rx, 0, rz) x (0, 1, 0) = (-rz, 0, rx) = (fx, 0, fz)! Matches outward normal (fx, 0, fz)!
  gb.quad(
    mat,
    [xA, y0, zA],
    [xB, y0, zB],
    [xB, y1, zB],
    [xA, y1, zA],
    fx,
    0,
    fz,
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  );
}

/**
 * Grounded 4-leg tubular steel student / reading / dining chair with crossbars,
 * floor glides, contoured seat, twin backrest uprights, and curved backrest panel.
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
): void {
  const hw = 0.19 * scale;
  const hd = 0.19 * scale;
  const seatY = y + 0.435 * scale;
  const legR = 0.015 * scale;
  const backH = y + 0.84 * scale;

  // 4 grounded tubular steel legs + rubber floor glides
  const corners: Array<[number, number]> = [
    [-hd + 0.02, -hw + 0.02],
    [-hd + 0.02, hw - 0.02],
    [hd - 0.02, -hw + 0.02],
    [hd - 0.02, hw - 0.02],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cf, cr] = corners[i];
    lbox(gb, cx, cz, dirX, dirZ, cf - legR, cf + legR, cr - legR, cr + legR, y + 0.018, seatY, 'rail');
    // Dark floor foot cap resting flush on y
    lbox(gb, cx, cz, dirX, dirZ, cf - legR * 1.25, cf + legR * 1.25, cr - legR * 1.25, cr + legR * 1.25, y, y + 0.022, 'chairPlastic');
  }

  // Structural steel side stretchers & under-seat rails
  lbox(gb, cx, cz, dirX, dirZ, -hd + 0.02, hd - 0.02, -hw + 0.014, -hw + 0.032, y + 0.14 * scale, y + 0.162 * scale, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, -hd + 0.02, hd - 0.02, hw - 0.032, hw - 0.014, y + 0.14 * scale, y + 0.162 * scale, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, -hd + 0.02, hd - 0.02, -hw + 0.015, -hw + 0.035, seatY - 0.03, seatY, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, -hd + 0.02, hd - 0.02, hw - 0.035, hw - 0.015, seatY - 0.03, seatY, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, hd - 0.035, hd - 0.015, -hw + 0.02, hw - 0.02, seatY - 0.03, seatY, 'rail');

  // Contoured seat cushion
  lbox(gb, cx, cz, dirX, dirZ, -hd, hd, -hw, hw, seatY, seatY + 0.036 * scale, seatMat);

  // Twin rear backrest steel uprights rising from rear legs
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.008, -hd + 0.02, -hw + 0.015, -hw + 0.04, seatY, backH - 0.03, 'rail');
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.008, -hd + 0.02, hw - 0.04, hw - 0.015, seatY, backH - 0.03, 'rail');

  // Ergonomic backrest panel
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.024, -hd + 0.012, -hw - 0.005, hw + 0.005, seatY + 0.18 * scale, backH, seatMat);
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
  // Central hub
  lbox(gb, cx, cz, dirX, dirZ, -0.055, 0.055, -0.055, 0.055, y + 0.048, y + 0.1, 'chairPlastic');
  // 4 cardinal base arms + caster wheel pods (clean crisp silhouette matching real 5-star chairs)
  const rad = exec ? 0.27 : 0.24;
  // Cross arms
  lbox(gb, cx, cz, dirX, dirZ, -rad, rad, -0.022, 0.022, y + 0.048, y + 0.078, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -0.022, 0.022, -rad, rad, y + 0.048, y + 0.078, 'chairPlastic');
  // Diagonal rear-stabilizer arms for realistic star footprint
  const dRad = rad * 0.72;
  const wheelCoords: Array<[number, number]> = [
    [rad - 0.02, 0],
    [-rad + 0.02, 0],
    [0, rad - 0.02],
    [0, -rad + 0.02],
    [-dRad, dRad],
    [-dRad, -dRad],
  ];
  // Connect rear diagonals
  lbox(gb, cx, cz, dirX, dirZ, -dRad, -0.03, 0.03, dRad, y + 0.05, y + 0.072, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -dRad, -0.03, -dRad, -0.03, y + 0.05, y + 0.072, 'chairPlastic');
  // Grounded caster wheels touching y = 0.00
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
  // Outer back frame + front cushioned pad
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.042, -hd - 0.012, -hw, hw, seatY + 0.13, backTop, 'chairPlastic');
  lbox(gb, cx, cz, dirX, dirZ, -hd - 0.012, -hd + 0.024, -hw + 0.01, hw - 0.01, seatY + 0.14, backTop - 0.01, seatMat);

  // 5. Sleek T-armrests (enabled by default for computer & executive chairs)
  if (opts.armrests !== false) {
    const armY = seatY + 0.2;
    [-1, 1].forEach((side) => {
      const rIn = side > 0 ? hw : -hw - 0.035;
      const rOut = side > 0 ? hw + 0.035 : -hw;
      // Under-seat arm bracket & vertical post
      lbox(gb, cx, cz, dirX, dirZ, -0.03, 0.03, side > 0 ? hw - 0.05 : -hw - 0.025, side > 0 ? hw + 0.025 : -hw + 0.05, seatY - 0.02, seatY + 0.01, 'chairPlastic');
      lbox(gb, cx, cz, dirX, dirZ, -0.025, 0.025, rIn + 0.005, rOut - 0.005, seatY - 0.01, armY, 'chairPlastic');
      // Soft armrest pad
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

  // 4 grounded steel legs + rubber feet
  [
    [-legOff, -legOff],
    [-legOff, legOff],
    [legOff, -legOff],
    [legOff, legOff],
  ].forEach(([ox, oz]) => {
    gb.box(cx + ox - 0.014, y + 0.018, cz + oz - 0.014, cx + ox + 0.014, y + height - 0.04, cz + oz + 0.014, 'rail');
    gb.box(cx + ox - 0.018, y, cz + oz - 0.018, cx + ox + 0.018, y + 0.02, cz + oz + 0.018, 'chairPlastic');
  });

  // Perimeter footrest ring
  gb.box(cx - legOff, footY, cz - legOff - 0.01, cx + legOff, footY + 0.02, cz - legOff + 0.01, 'rail');
  gb.box(cx - legOff, footY, cz + legOff - 0.01, cx + legOff, footY + 0.02, cz + legOff + 0.01, 'rail');
  gb.box(cx - legOff - 0.01, footY, cz - legOff, cx - legOff + 0.01, footY + 0.02, cz + legOff, 'rail');
  gb.box(cx + legOff - 0.01, footY, cz - legOff, cx + legOff + 0.01, footY + 0.02, cz + legOff, 'rail');

  // Under-seat rim + cushioned stool seat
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
  // Apron frame beneath tabletop
  gb.box(x0 + inset, y + h - thick - 0.045, z0 + inset, x1 - inset, y + h - thick, z0 + inset + 0.028, legMat);
  gb.box(x0 + inset, y + h - thick - 0.045, z1 - inset - 0.028, x1 - inset, y + h - thick, z1 - inset, legMat);
  gb.box(x0 + inset, y + h - thick - 0.045, z0 + inset, x0 + inset + 0.028, y + h - thick, z1 - inset, legMat);
  gb.box(x1 - inset - 0.028, y + h - thick - 0.045, z0 + inset, x1 - inset, y + h - thick, z1 - inset, legMat);
  // 4 solid corner legs down to exact floor y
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
 * Builds a complete, realistic, 100%-grounded desktop PC workstation:
 * - Weighted monitor stand base plate resting on deskTopY + sculpted vertical neck + VESA mount
 * - Slim-bezel widescreen LCD with realistic dark powered-off screen & amber standby LED
 * - Wedged desktop keyboard with printed QWERTY keycap texture
 * - Matte charcoal mousepad + sculpted 3D ergonomic mouse with scroll wheel
 * - Optional grounded ATX desktop PC tower with ventilated mesh front panel
 * - Automatically registers the exact matching interactive PcStationSpec in gb.pcs
 */
export function addPcWorkstation(gb: GeometryBuilder, o: PcWorkstationOpts): void {
  const { sx, sz, nx, nz, deskTopY, floorY } = o;
  const sw = o.screenW ?? 0.46;
  const sh = o.screenH ?? 0.275;
  const compact = o.compact ?? false;

  // 1. Monitor stand base plate resting flush on deskTopY + sculpted vertical neck + VESA plate
  lbox(gb, sx, sz, nx, nz, -0.075, 0.075, -0.105, 0.105, deskTopY, deskTopY + 0.013, 'chairPlastic');
  // Subtle silver trim accent on stand base
  lbox(gb, sx, sz, nx, nz, -0.06, 0.06, -0.09, 0.09, deskTopY + 0.013, deskTopY + 0.017, 'rail');
  // Vertical neck stem rising cleanly from back of base plate to monitor center
  const screenBottomY = deskTopY + 0.095;
  const screenCenterY = screenBottomY + sh * 0.5;
  lbox(gb, sx, sz, nx, nz, -0.055, -0.015, -0.026, 0.026, deskTopY + 0.015, screenCenterY + 0.03, 'chairPlastic');
  // VESA rear mounting arm forward to monitor chassis
  lbox(gb, sx, sz, nx, nz, -0.03, 0.015, -0.05, 0.05, screenCenterY - 0.04, screenCenterY + 0.04, 'chairPlastic');

  // 2. Slim-bezel widescreen LCD monitor chassis + dark powered-off glass screen + amber standby LED
  const bezel = 0.014;
  const chin = 0.022;
  const frontF = 0.036;
  const backF = 0.008;
  // Main monitor body
  lbox(
    gb,
    sx,
    sz,
    nx,
    nz,
    backF,
    frontF,
    -(sw * 0.5 + bezel),
    sw * 0.5 + bezel,
    screenBottomY - chin,
    screenBottomY + sh + bezel,
    'chairPlastic',
  );
  // Subtle rear electronics hump for authentic monitor profile
  lbox(
    gb,
    sx,
    sz,
    nx,
    nz,
    backF - 0.014,
    backF,
    -(sw * 0.34),
    sw * 0.34,
    screenBottomY + 0.03,
    screenBottomY + sh - 0.03,
    'metal',
  );
  // Dark matte-gloss powered-off LCD screen quad on front face
  lpicFront(
    gb,
    'screen',
    sx,
    sz,
    nx,
    nz,
    frontF + 0.002,
    -sw * 0.5,
    sw * 0.5,
    screenBottomY,
    screenBottomY + sh,
  );
  // Tiny warm-amber standby LED on bottom-right monitor chin
  lbox(
    gb,
    sx,
    sz,
    nx,
    nz,
    frontF - 0.002,
    frontF + 0.004,
    sw * 0.42,
    sw * 0.45,
    screenBottomY - chin + 0.006,
    screenBottomY - chin + 0.013,
    'amberLed',
  );

  // 3. Realistic full-size QWERTY keyboard (slightly shifted left so mouse sits naturally on the right!)
  const kbF0 = compact ? 0.125 : 0.165;
  const kbF1 = compact ? 0.255 : 0.305;
  const kbR0 = -0.225;
  const kbR1 = 0.135;
  // Slim keyboard base + subtle raised rear tilt strip
  lbox(gb, sx, sz, nx, nz, kbF0, kbF1, kbR0, kbR1, deskTopY, deskTopY + 0.016, 'chairPlastic');
  lbox(gb, sx, sz, nx, nz, kbF0 - 0.004, kbF0 + 0.012, kbR0, kbR1, deskTopY + 0.016, deskTopY + 0.022, 'chairPlastic');
  // Crisp QWERTY keycap texture mapped upright onto flush top face
  lquadTop(gb, 'keyboard', sx, sz, nx, nz, kbF0 + 0.012, kbF1 - 0.005, kbR0 + 0.006, kbR1 - 0.006, deskTopY + 0.0168);

  // 4. Matte charcoal mousepad + sculpted 3D ergonomic mouse on the user's right
  const padF0 = kbF0 - 0.01;
  const padF1 = kbF1 + 0.025;
  const padR0 = 0.165;
  const padR1 = 0.345;
  lbox(gb, sx, sz, nx, nz, padF0, padF1, padR0, padR1, deskTopY, deskTopY + 0.004, 'mousePad');

  // Sculpted 3D computer mouse centered on the mousepad
  const mF = (padF0 + padF1) * 0.5;
  const mR = (padR0 + padR1) * 0.5;
  // Lower contoured body
  lbox(gb, sx, sz, nx, nz, mF - 0.052, mF + 0.052, mR - 0.031, mR + 0.031, deskTopY + 0.004, deskTopY + 0.021, 'chairPlastic');
  // Ergonomic palm arch hump
  lbox(gb, sx, sz, nx, nz, mF - 0.025, mF + 0.044, mR - 0.026, mR + 0.026, deskTopY + 0.021, deskTopY + 0.032, 'metal');
  // Tactile silver scroll wheel tucked in front-center groove
  lbox(gb, sx, sz, nx, nz, mF - 0.038, mF - 0.016, mR - 0.005, mR + 0.005, deskTopY + 0.021, deskTopY + 0.029, 'rail');

  // 5. Optional realistic ATX PC System Tower (under desk on floor or neatly beside monitor)
  if (o.withTower !== false) {
    const tW = 0.17;
    const tH = 0.4;
    const tD = 0.36;
    const tY0 = o.towerOnDesk ? deskTopY : floorY;
    const tR = o.towerOnDesk ? -0.34 : 0.25;
    const tF0 = -0.06;
    const tF1 = tF0 + tD;
    lbox(gb, sx, sz, nx, nz, tF0, tF1, tR - tW * 0.5, tR + tW * 0.5, tY0, tY0 + tH, 'metal');
    // Detailed front mesh & power-LED panel facing user
    lpicFront(
      gb,
      'pcFront',
      sx,
      sz,
      nx,
      nz,
      tF1 + 0.002,
      tR - tW * 0.48,
      tR + tW * 0.48,
      tY0 + 0.01,
      tY0 + tH - 0.01,
    );
  }

  // 6. Emit exact interactive PcStationSpec so click/E zoom & KasbiOS overlay align pixel-for-pixel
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
