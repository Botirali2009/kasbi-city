import { floorY, L1, NF } from './constants';
import { addPcWorkstation, addSwivelChair } from './furnitureHelpers';
import { GeometryBuilder } from './geometryBuilder';

/**
 * Adds rich, realistic Step 2 architectural details to corridors, the two-story atrium,
 * and staircase landings:
 * - Illuminated green EXIT signs, framed evacuation plans, wall-mounted fire extinguishers
 * - Ceiling security dome cameras, wall clocks, notice boards & certificate showcases
 * - Modern student locker banks, oak waiting benches, standing water coolers
 * - Atrium reception desk, digital info screen, skylight LED coffer & pendant lights
 */

function addExitSign(gb: GeometryBuilder, x: number, z: number, y: number, alignX: boolean): void {
  const cy = y + 3.24;
  // Twin thin ceiling suspension rods
  if (alignX) {
    gb.box(x - 0.16, y + 2.86, z - 0.01, x - 0.14, cy, z + 0.01, 'rail');
    gb.box(x + 0.14, y + 2.86, z - 0.01, x + 0.16, cy, z + 0.01, 'rail');
    // Illuminated double-sided green EXIT housing
    gb.box(x - 0.24, y + 2.66, z - 0.025, x + 0.24, y + 2.86, z + 0.025, 'white');
    gb.picX('exitSign', z, x - 0.22, x + 0.22, y + 2.68, y + 2.84, 1, 0.027);
    gb.picX('exitSign', z, x - 0.22, x + 0.22, y + 2.68, y + 2.84, -1, 0.027);
  } else {
    gb.box(x - 0.01, y + 2.86, z - 0.16, x + 0.01, cy, z - 0.14, 'rail');
    gb.box(x - 0.01, y + 2.86, z + 0.14, x + 0.01, cy, z + 0.16, 'rail');
    gb.box(x - 0.025, y + 2.66, z - 0.24, x + 0.025, y + 2.86, z + 0.24, 'white');
    gb.picZ('exitSign', x, z - 0.22, z + 0.22, y + 2.68, y + 2.84, 1, 0.027);
    gb.picZ('exitSign', x, z - 0.22, z + 0.22, y + 2.68, y + 2.84, -1, 0.027);
  }
}

function addCctvDome(gb: GeometryBuilder, x: number, z: number, y: number): void {
  const cy = y + 3.24;
  gb.box(x - 0.09, cy - 0.04, z - 0.09, x + 0.09, cy, z + 0.09, 'white');
  gb.box(x - 0.065, cy - 0.11, z - 0.065, x + 0.065, cy - 0.04, z + 0.065, 'cctvDark');
}

function addFireExtinguisher(gb: GeometryBuilder, x: number, z: number, y: number, faceDirZ: number): void {
  const off = faceDirZ * 0.14;
  const cz = z + off;
  // Wall mounting bracket
  gb.box(x - 0.05, y + 0.55, z, x + 0.05, y + 0.62, cz, 'metal');
  // Glossy red extinguisher tank
  gb.box(x - 0.08, y + 0.12, cz - 0.08, x + 0.08, y + 0.68, cz + 0.08, 'fireRed');
  // Shoulder + brass valve + black handle & nozzle hose
  gb.box(x - 0.055, y + 0.68, cz - 0.055, x + 0.055, y + 0.75, cz + 0.055, 'fireRed');
  gb.box(x - 0.025, y + 0.75, cz - 0.025, x + 0.025, y + 0.83, cz + 0.025, 'metal');
  gb.box(x + 0.02, y + 0.79, cz - 0.02, x + 0.12, y + 0.84, cz + 0.02, 'metal');
  gb.box(x - 0.11, y + 0.34, cz - 0.02, x - 0.08, y + 0.76, cz + 0.02, 'metal');
  // Red fire safety wall plaque above extinguisher
  gb.box(x - 0.11, y + 1.05, z + faceDirZ * 0.006, x + 0.11, y + 1.27, z + faceDirZ * 0.024, 'fireRed');
}

function addWaterCooler(gb: GeometryBuilder, x: number, z: number, y: number, faceDirZ: number): void {
  // Visual 3D sculpted water cooler (ribbed 19L bottle, visible internal water, LED panel, push-paddle faucets)
  // is rendered by InteractableManager.buildCoolers() using exact spec coordinates below.
  const cz = z + faceDirZ * 0.24;
  gb.addCol(x - 0.2, cz - 0.2, x + 0.2, cz + 0.2, y, y + 1.5);
  gb.coolers.push({
    x,
    y,
    z: cz + faceDirZ * 0.24,
    spoutX: x + faceDirZ * 0.055,
    spoutY: y + 0.785,
    spoutZ: cz + faceDirZ * 0.168,
    jugX: x,
    jugY: y + 1.18,
    jugZ: cz,
    faceDirZ,
  });
}

function addCorridorBench(gb: GeometryBuilder, x0: number, x1: number, wallZ: number, y: number, faceDirZ: number): void {
  const zA = wallZ + faceDirZ * 0.06;
  const zB = wallZ + faceDirZ * 0.48;
  const zMin = Math.min(zA, zB);
  const zMax = Math.max(zA, zB);
  // Warm oak slatted bench seat
  gb.box(x0, y + 0.42, zMin, x1, y + 0.47, zMax, 'benchWood');
  // Subtle backrest slat
  const bkZ0 = wallZ + faceDirZ * 0.04;
  const bkZ1 = wallZ + faceDirZ * 0.09;
  gb.box(x0 + 0.04, y + 0.64, Math.min(bkZ0, bkZ1), x1 - 0.04, y + 0.82, Math.max(bkZ0, bkZ1), 'benchWood');
  // Steel leg frames
  [x0 + 0.12, x1 - 0.12].forEach((lx) => {
    gb.box(lx - 0.03, y, zMin + 0.03, lx + 0.03, y + 0.42, zMax - 0.03, 'metal');
    gb.box(lx - 0.025, y + 0.42, Math.min(bkZ0, bkZ1), lx + 0.025, y + 0.8, Math.max(bkZ0, bkZ1), 'metal');
  });
  gb.addCol(x0, zMin, x1, zMax, y, y + 0.9);
}

function addLockerBank(gb: GeometryBuilder, x0: number, count: number, wallZ: number, y: number, faceDirZ: number): void {
  const unitW = 0.42;
  const depth = 0.36;
  const x1 = x0 + count * unitW;
  const zA = wallZ;
  const zB = wallZ + faceDirZ * depth;
  const zMin = Math.min(zA, zB);
  const zMax = Math.max(zA, zB);

  // Dark steel plinth base + grey cabinet body
  gb.box(x0, y, zMin, x1, y + 0.08, zMax, 'metal');
  gb.box(x0, y + 0.08, zMin, x1, y + 1.82, zMax, 'lockerGrey');
  gb.box(x0 - 0.01, y + 1.82, zMin, x1 + 0.01, y + 1.86, zMax, 'metal');

  // Individual alternating powder-coated locker doors + vertical handles
  const frontZ = zB;
  for (let i = 0; i < count; i++) {
    const ux0 = x0 + i * unitW + 0.018;
    const ux1 = x0 + (i + 1) * unitW - 0.018;
    const doorMat = i % 2 === 0 ? 'lockerBlue' : 'lockerGrey';
    const d0 = Math.min(frontZ, frontZ + faceDirZ * 0.018);
    const d1 = Math.max(frontZ, frontZ + faceDirZ * 0.018);
    // Upper & lower stacked student cubbies
    gb.box(ux0, y + 0.11, d0, ux1, y + 0.94, d1, doorMat);
    gb.box(ux0, y + 0.97, d0, ux1, y + 1.79, d1, doorMat);
    // Brushed steel door pulls
    const h0 = Math.min(frontZ + faceDirZ * 0.018, frontZ + faceDirZ * 0.036);
    const h1 = Math.max(frontZ + faceDirZ * 0.018, frontZ + faceDirZ * 0.036);
    gb.box(ux1 - 0.07, y + 0.48, h0, ux1 - 0.04, y + 0.62, h1, 'rail');
    gb.box(ux1 - 0.07, y + 1.32, h0, ux1 - 0.04, y + 1.46, h1, 'rail');
  }
  gb.addCol(x0, zMin, x1, zMax, y, y + 1.9);
}

function addFramedWallBoard(
  gb: GeometryBuilder,
  matKey: string,
  x0: number,
  x1: number,
  wallZ: number,
  y0: number,
  y1: number,
  faceDirZ: number,
): void {
  const f0 = Math.min(wallZ, wallZ + faceDirZ * 0.035);
  const f1 = Math.max(wallZ, wallZ + faceDirZ * 0.035);
  gb.box(x0 - 0.04, y0 - 0.04, f0, x1 + 0.04, y1 + 0.04, f1, 'rail');
  gb.picX(matKey, wallZ, x0, x1, y0, y1, faceDirZ, 0.038);
}

function addFramedWallBoardZ(
  gb: GeometryBuilder,
  matKey: string,
  z0: number,
  z1: number,
  wallX: number,
  y0: number,
  y1: number,
  faceDirX: number,
): void {
  const f0 = Math.min(wallX, wallX + faceDirX * 0.035);
  const f1 = Math.max(wallX, wallX + faceDirX * 0.035);
  gb.box(f0, y0 - 0.04, z0 - 0.04, f1, y1 + 0.04, z1 + 0.04, 'rail');
  gb.picZ(matKey, wallX, z0, z1, y0, y1, faceDirX, 0.038);
}

export function buildCorridorAndAtriumDetails(gb: GeometryBuilder): void {
  // --- 1. Floor-by-floor modern corridor fixtures (Floors 1, 2, 3) ---
  for (let f = 1; f <= NF; f++) {
    const y = floorY(f);

    // Sleek central ceiling light cove accent strip along main east-west corridor spine
    gb.box(-31.8, y + 3.22, -0.46, -6.5, y + 3.25, -0.41, 'rail');
    gb.box(-31.8, y + 3.22, 0.41, -6.5, y + 3.25, 0.46, 'rail');
    gb.box(6.5, y + 3.22, -0.46, 31.8, y + 3.25, -0.41, 'rail');
    gb.box(6.5, y + 3.22, 0.41, 31.8, y + 3.25, 0.46, 'rail');

    // Illuminated green Emergency EXIT signs at staircases and corridor ends
    addExitSign(gb, -28.2, -1.35, y, true);
    addExitSign(gb, 28.2, -1.35, y, true);
    addExitSign(gb, 3.8, -1.35, y, true);
    if (f === 1) {
      addExitSign(gb, 0, 6.7, y, true); // Main south atrium exit
      addExitSign(gb, -32.2, 0, y, false); // West link YC
      addExitSign(gb, 32.2, 0, y, false); // East link YD
      addExitSign(gb, 0, -20.6, y, true); // Back admin wing exit
    }

    // Ceiling security CCTV domes spaced along corridors
    [-24, -11, 11, 24].forEach((cx) => addCctvDome(gb, cx, 0, y));

    // Notice boards & certificate frames on clear corridor wall piers (south corridor wall z = 1.49, facing north -1)
    addFramedWallBoard(gb, 'noticeBoard', -18.2, -15.4, 1.49, y + 1.15, y + 2.25, -1);
    addFramedWallBoard(gb, 'noticeBoard', 15.8, 18.6, 1.49, y + 1.15, y + 2.25, -1);
    addFramedWallBoard(gb, 'certs', -29.2, -26.6, 1.49, y + 1.15, y + 2.2, -1);
    // Keep x = 27.1..28.5 clear for Room 206 center door
    addFramedWallBoard(gb, 'certs', 24.9, 26.8, 1.49, y + 1.15, y + 2.2, -1);

    // Framed Evacuation Plans near staircase junctions & elevator (south corridor wall facing north -1)
    addFramedWallBoard(gb, 'evacPlan', -30.6, -29.4, 1.49, y + 1.25, y + 2.05, -1);
    addFramedWallBoard(gb, 'evacPlan', 8.6, 9.8, 1.49, y + 1.25, y + 2.05, -1);
    addFramedWallBoard(gb, 'evacPlan', 29.4, 30.6, 1.49, y + 1.25, y + 2.05, -1);

    // Fire extinguishers beside west, center, and east staircases
    addFireExtinguisher(gb, -26.0, 1.48, y, -1);
    addFireExtinguisher(gb, 8.15, 1.48, y, -1);
    addFireExtinguisher(gb, 28.9, 1.48, y, -1);

    // Standing water coolers tucked neatly on clear wall piers
    addWaterCooler(gb, -9.6, 1.48, y, -1);
    addWaterCooler(gb, 10.6, 1.48, y, -1);

    // Modern student locker banks on wide door-free piers
    addLockerBank(gb, -25.6, 5, 1.48, y, -1); // x = -25.6..-23.5
    addLockerBank(gb, 19.6, 5, 1.48, y, -1); // x = 19.6..21.7

    // Oak corridor waiting benches beneath notice boards
    addCorridorBench(gb, -18.0, -15.6, 1.48, y, -1);
    addCorridorBench(gb, 16.0, 18.4, 1.48, y, -1);

    // Corridor wall clocks facing down the main axis
    gb.picX('clock', -1.49, -15.9, -15.3, y + 2.35, y + 2.95, 1, 0.015);
    gb.picX('clock', -1.49, 15.3, 15.9, y + 2.35, y + 2.95, 1, 0.015);

    if (f === 2) {
      // 2nd-floor West link (YC) exit indicator
      addExitSign(gb, -32.2, 0, y, false);
    }
  }

  // --- 2. Two-Story Entrance Atrium (K1 / K2) Upgrades ---
  const y2 = floorY(2);
  const yc = floorY(3) - 0.25;

  // Architectural recessed atrium skylight LED ceiling coffer at 2nd-floor ceiling (y = yc)
  gb.box(-5.6, yc - 0.12, 2.2, 5.6, yc, 6.8, 'white');
  // Four bright daylight-white skylight LED panels inside coffer
  [-2.6, 2.6].forEach((px) => {
    [3.4, 5.6].forEach((pz) => {
      gb.box(px - 1.9, yc - 0.14, pz - 0.72, px + 1.9, yc - 0.11, pz + 0.72, { d: 'rail', ny: 'lamp' });
    });
  });

  // Three sleek modern cylindrical pendant lights hanging subtly in the upper atrium void
  [-2.8, 0, 2.8].forEach((px) => {
    gb.box(px - 0.015, yc - 1.45, 4.48, px + 0.015, yc - 0.12, 4.52, 'rail');
    gb.box(px - 0.22, yc - 1.65, 4.28, px + 0.22, yc - 1.45, 4.72, { d: 'gold', ny: 'lampWarm' });
  });

  // Security dome camera monitoring main atrium entrance
  addCctvDome(gb, 0, 5.9, y2);

  // Backlit Marble & Oak Agency Feature Wall behind Reception (matching user's Agency reception photo)
  {
    const wx = -5.88;
    // Left & right oak architectural panels
    gb.box(wx, L1, 2.75, wx + 0.06, L1 + 3.2, 3.5, 'doorWood');
    gb.box(wx, L1, 5.5, wx + 0.06, L1 + 3.2, 6.25, 'doorWood');
    // Warm vertical LED backlight strips flanking the marble panel
    gb.box(wx + 0.01, L1 + 0.05, 3.5, wx + 0.04, L1 + 3.18, 3.57, 'lampWarm');
    gb.box(wx + 0.01, L1 + 0.05, 5.43, wx + 0.04, L1 + 3.18, 5.5, 'lampWarm');
    // Center marble plaque with official gold Agency emblem & lettering
    gb.box(wx, L1, 3.56, wx + 0.03, L1 + 3.2, 5.44, 'white');
    gb.picZ('receptionWall', wx + 0.03, 3.6, 5.4, L1 + 0.9, L1 + 2.95, 1, 0.008);
  }

  // Modern Reception / Security Desk neatly tucked on the west side of 1st-floor atrium
  // (keeps central terrazzo diamond x=-3..3 completely open!)
  {
    const rx0 = -5.45;
    const rx1 = -3.85;
    const rz0 = 3.55;
    const rz1 = 5.35;
    // L-shaped white marble & oak reception counter
    gb.box(rx0, L1, rz0, rx1, L1 + 1.0, rz0 + 0.52, { d: 'white', py: 'marbleSteps' });
    gb.box(rx1 - 0.52, L1, rz0, rx1, L1 + 1.0, rz1, { d: 'white', py: 'marbleSteps' });
    // Decorative gold accent strip on counter front
    gb.box(rx1 + 0.002, L1 + 0.72, rz0 + 0.05, rx1 + 0.018, L1 + 0.78, rz1 - 0.05, 'gold');
    // Tempered glass top modesty/reception riser
    gb.box(rx1 - 0.08, L1 + 1.0, rz0 + 0.25, rx1 - 0.04, L1 + 1.36, rz1 - 0.2, 'glassBalustrade');
    // Reception desktop PC workstation (grounded stand, off-screen LCD, QWERTY keyboard, mouse + pad)
    addPcWorkstation(gb, {
      id: 'reception-pc',
      label: 'Qabulxona kompyuteri',
      deskTopY: L1 + 1.0,
      floorY: L1,
      sx: rx1 - 0.16,
      sz: rz0 + 1.16,
      nx: -1,
      nz: 0,
      screenW: 0.46,
      screenH: 0.28,
      withTower: true,
      compact: true,
    });
    // Receptionist ergonomic swivel chair behind counter
    addSwivelChair(gb, rx1 - 0.88, L1, rz0 + 1.16, 1, 0, 'chairNavy');
    gb.addCol(rx0, rz0, rx1, rz1, L1, L1 + 1.4);
  }

  // Digital Welcome & Bell-Schedule Display Screen on the East Atrium Wall (x = 5.88)
  addFramedWallBoardZ(gb, 'infoScreen', 3.4, 5.7, 5.86, L1 + 1.25, L1 + 2.55, -1);

  // Atrium Lounge Waiting Bench beneath the East Digital Screen
  {
    const bx0 = 5.28;
    const bx1 = 5.76;
    const bz0 = 3.55;
    const bz1 = 5.55;
    gb.box(bx0, L1 + 0.42, bz0, bx1, L1 + 0.47, bz1, 'benchWood');
    [bz0 + 0.16, bz1 - 0.16].forEach((lz) => {
      gb.box(bx0 + 0.04, L1, lz - 0.03, bx1 - 0.04, L1 + 0.42, lz + 0.03, 'metal');
    });
    gb.addCol(bx0, bz0, bx1, bz1, L1, L1 + 0.6);
  }

  // Framed School Certificates & Notice Boards flanking the 2nd-floor Atrium Balcony Walls
  addFramedWallBoardZ(gb, 'noticeBoard', 2.4, 5.2, -5.86, y2 + 1.15, y2 + 2.35, 1);
  addFramedWallBoardZ(gb, 'certs', 2.4, 5.2, 5.86, y2 + 1.15, y2 + 2.35, -1);

  // 3rd-floor Atrium Hall (K3) reading/waiting lounge benches & study notice board
  const y3 = floorY(3);
  addFramedWallBoardZ(gb, 'noticeBoard', 2.6, 5.4, -5.86, y3 + 1.15, y3 + 2.3, 1);
  addFramedWallBoardZ(gb, 'certs', 2.6, 5.4, 5.86, y3 + 1.15, y3 + 2.3, -1);
  addCorridorBench(gb, -4.4, -1.6, 1.85, y3, 1);
  addCorridorBench(gb, 1.6, 4.4, 1.85, y3, 1);

  // --- 3. Staircase Landing Lighting & Wall Handrails ---
  const stairXs: Array<[number, number]> = [
    [-32.7, -27.1],
    [1.7, 6.4],
    [27.1, 32.7],
  ];
  stairXs.forEach(([x0, x1]) => {
    const xm = (x0 + x1) / 2;
    for (let f = 1; f < NF; f++) {
      const y = floorY(f);
      // Warm LED wall sconce / strip lighting over each staircase mid-landing
      gb.box(xm - 0.55, y + 3.9, -7.14, xm + 0.55, y + 4.02, -7.06, { d: 'white', pz: 'lampWarm', ny: 'lampWarm' });
    }
    // Framed safety sign on 1st-floor stairwell side wall
    addFramedWallBoard(gb, 'evacPlan', xm - 0.55, xm + 0.55, -7.18, L1 + 2.75, L1 + 3.55, 1);
  });
}
