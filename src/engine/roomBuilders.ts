import { addGroundedTable, addLabStool, addPcWorkstation, addStudentChair, addSwivelChair } from './furnitureHelpers';
import { GeometryBuilder } from './geometryBuilder';
import type { RoomInfo } from '../types/scene';

const ACCENT_WALLS = ['accentBlue', 'accentMint', 'accentWarm', 'accentSage', 'accentSlate'] as const;
const CHAIR_COLORS = ['chairB', 'chairG', 'chairOrange', 'chairYellow', 'chairNavy'] as const;

function addRoomCommonFixtures(
  gb: GeometryBuilder,
  r: RoomInfo,
  y: number,
  opts: { accentWall?: boolean; projector?: boolean; ac?: boolean; blinds?: boolean } = {},
): void {
  const zc = (r.z0 + r.z1) / 2;
  const xc = (r.x0 + r.x1) / 2;
  const w = r.x1 - r.x0;

  // Recessed LED ceiling panels scaled to room width
  const lampCols = w > 11 ? 3 : 2;
  for (let i = 0; i < lampCols; i++) {
    const lx = r.x0 + (w * (i + 0.5)) / lampCols;
    gb.lampAt(lx, r.z0 + (r.z1 - r.z0) * 0.32, y);
    gb.lampAt(lx, r.z0 + (r.z1 - r.z0) * 0.72, y);
  }

  // Colored accent wall on front (x0) teaching wall
  if (opts.accentWall !== false) {
    const accent = ACCENT_WALLS[r.id % ACCENT_WALLS.length];
    gb.box(r.x0 + 0.004, y + 0.12, r.z0 + 0.06, r.x0 + 0.018, y + 3.22, r.z1 - 0.06, accent);
  }

  // Split air conditioner on interior side wall
  if (opts.ac !== false) {
    const acZ = r.z1 > 0 ? r.z0 + 0.14 : r.z1 - 0.14;
    const dir = r.z1 > 0 ? 1 : -1;
    const zA = Math.min(acZ, acZ + dir * 0.22);
    const zB = Math.max(acZ, acZ + dir * 0.22);
    gb.box(xc - 0.48, y + 2.68, zA, xc + 0.48, y + 2.98, zB, 'white');
    gb.box(xc - 0.42, y + 2.71, dir > 0 ? zB - 0.01 : zA, xc + 0.42, y + 2.77, dir > 0 ? zB + 0.01 : zA + 0.01, 'metal');
  }

  // Ceiling-mounted projector facing front board
  if (opts.projector) {
    const px = r.x0 + 3.1;
    gb.box(px - 0.025, y + 2.78, zc - 0.025, px + 0.025, y + 3.25, zc + 0.025, 'rail');
    gb.box(px - 0.18, y + 2.66, zc - 0.16, px + 0.18, y + 2.78, zc + 0.16, 'white');
    gb.box(px - 0.2, y + 2.69, zc - 0.05, px - 0.18, y + 2.75, zc + 0.05, 'cctvDark');
  }

  // Tidy roller window blinds mounted at top of exterior window wall
  if (opts.blinds !== false) {
    const isSouth = r.z1 > 6.5;
    const isNorth = r.z0 < -6.5;
    if (isSouth || isNorth) {
      const bz = isSouth ? r.z1 - 0.08 : r.z0 + 0.08;
      gb.box(r.x0 + 0.4, y + 2.52, bz - 0.03, r.x1 - 0.4, y + 2.76, bz + 0.03, 'blind');
    }
  }
}

const DESK_ACCENT_HEX = [0x16806c, 0x2d6bc4, 0xd96b2b, 0xd9a426, 0x1d438a] as const;

function roomSubject(r: RoomInfo): 'math' | 'physics' | 'chemistry' | 'biology' | 'informatics' | 'robotics' | 'ielts' | 'general' {
  if (r.kind === 'physics') return 'physics';
  if (r.kind === 'chemistry') return 'chemistry';
  if (r.kind === 'biology') return 'biology';
  if (r.kind === 'informatics') return 'informatics';
  if (r.kind === 'robotics') return 'robotics';
  if (r.kind === 'ielts') return 'ielts';
  return r.id % 2 === 0 ? 'math' : 'general';
}

function addTeacherBoardWall(gb: GeometryBuilder, r: RoomInfo, y: number, chartMat?: string): void {
  const bx = r.x0 + 0.025;
  const zc = (r.z0 + r.z1) / 2;
  // White marker board + aluminum marker tray beside the interactive smartboard
  gb.box(bx, y + 0.9, zc - 2.18, bx + 0.04, y + 2.1, zc + 0.16, { d: 'rail', px: 'board' });
  gb.box(bx, y + 0.85, zc - 2.18, bx + 0.1, y + 0.9, zc + 0.16, 'rail');

  // 75-86" Interactive Electronic Smartboard (toggled ON/OFF with E in InteractableManager!)
  gb.smartBoards.push({
    id: `sb-${r.id}`,
    x: bx,
    y: y + 1.5,
    z: zc + 1.32,
    nx: 1,
    nz: 0,
    w: 1.72,
    h: 1.02,
    label: `${r.id}-xona Interaktiv doska`,
    subject: roomSubject(r),
  });

  // Live Real-Time 3D Wall Clock + framed emblem above board + blank schedule frame beside door
  gb.liveClocks.push({ x: bx + 0.015, y: y + 2.66, z: zc, nx: 1, nz: 0, radius: 0.25 });
  gb.picZ('emblem', bx + 0.02, zc - 1.35, zc - 0.75, y + 2.38, y + 2.98, 1, 0.01);
  // Framed schedule plaque on side wall near board
  gb.box(bx, y + 1.35, r.z0 + 0.18, bx + 0.028, y + 1.98, r.z0 + 0.68, { d: 'rail', px: 'white' });

  // Subject poster or general posters on back wall (x1)
  if (chartMat) {
    gb.box(r.x1 - 0.04, y + 1.15, zc - 1.75, r.x1 - 0.01, y + 2.35, zc + 1.75, 'rail');
    gb.picZ(chartMat, r.x1 - 0.04, zc - 1.7, zc + 1.7, y + 1.2, y + 2.3, -1, 0.005);
  } else {
    gb.picZ('posters', r.x1, zc - 2.1, zc + 2.1, y + 1.25, y + 2.3, -1, 0.02);
  }

  // Modern Instanced Teacher Station (desk with 3-drawer tumba, laptop, papers, pen cup, executive rolling chair)
  const tz = r.z1 > 0 ? r.z1 - 1.25 : r.z0 + 1.25;
  gb.teacherStations.push({
    x: r.x0 + 1.38,
    y,
    z: tz,
    yaw: 0,
    seed: r.id,
  });
  gb.addCol(r.x0 + 1.02, tz - 0.74, r.x0 + 1.74, tz + 0.74, y, y + 0.9);

  // Book cabinet on back wall corner
  gb.box(r.x1 - 0.46, y, r.z0 + 0.2, r.x1 - 0.03, y + 2.05, r.z0 + 1.6, { d: 'desk', nx: 'bookshelf' });
}

function buildModernClassroom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });
  addTeacherBoardWall(gb, r, y);

  const chairIdx = r.id % CHAIR_COLORS.length;
  const chairMat = CHAIR_COLORS[chairIdx];
  const accentHex = DESK_ACCENT_HEX[chairIdx];
  const cols = 3;
  const rows = Math.max(3, Math.min(5, Math.floor((r.x1 - r.x0 - 2.9) / 1.15)));
  const dz = (r.z1 - r.z0 - 0.5) / cols;

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const z = r.z0 + 0.25 + dz * (i + 0.5);
      const x = r.x0 + 2.45 + j * 1.18;
      if (x + 1.05 > r.x1 - 0.55) continue;

      const seed = r.id * 31 + i * 7 + j * 13;
      // Instanced rounded-edge 2-student desk with grey metallic frame & under-desk bag shelf
      gb.studentDesks.push({
        x: x + 0.26,
        y,
        z,
        yaw: 0,
        accentHex,
        seed,
      });
      // Solid desk collision box (keeps aisles between columns/rows completely walkable!)
      gb.addCol(x + 0.02, z - 0.6, x + 0.52, z + 0.6, y, y + 0.8);

      // 2 curved student chairs per desk with subtle organic position/yaw offsets so they feel lived-in
      for (let k = -1; k <= 1; k += 2) {
        const s2 = seed * 3.1 + k * 5.7;
        const jX = ((Math.sin(s2 * 17.3) * 43758.5) % 1) * 0.045;
        const jZ = ((Math.sin(s2 * 29.1) * 43758.5) % 1) * 0.032;
        const jYaw = ((Math.sin(s2 * 41.7) * 43758.5) % 1) * 0.14;
        const zz = z + k * 0.31 + jZ;
        addStudentChair(gb, x + 0.76 + jX, y, zz, -1, 0, chairMat, 1, jYaw);
      }
    }
  }

  const binZ = r.z1 > 0 ? r.z0 + 0.34 : r.z1 - 0.34;
  gb.roomBins.push({
    id: `bin-room-${r.id}`,
    x: r.x0 + 2.02,
    y,
    z: binZ,
    yaw: r.z1 > 0 ? 0 : Math.PI,
  });
}

function buildInformatics45(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  // Room 209: 13.6m x 5.5m = 75m2 Informatics Lab with 45 computer workstations in rows!
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });
  addTeacherBoardWall(gb, r, y);

  // Corner network rack
  gb.box(r.x1 - 0.72, y, r.z1 - 0.85, r.x1 - 0.06, y + 2.1, r.z1 - 0.12, { d: 'metal', nx: 'serverRack' });

  // 5 rows along X × 9 computers across 3 double-aisle columns = 45 computers!
  // Let's lay out 3 long desk columns along Z, each holding 3 stations per row? No: 9 rows along X × 5 stations across Z = 45 PCs!
  // Let's verify space: room X span = 13.6m (usable X = 10.6m -> 9 rows × 1.12m = 10.08m!), Z span = 5.5m (usable = 5.1m -> 5 PCs × 0.85m with 2 walkways!)
  const rows = 9;
  const startX = r.x0 + 2.25;
  const stepX = Math.min(1.12, (r.x1 - startX - 0.9) / rows);
  // 5 PC stations per row: group of 2 on north side + group of 3 on south side with clear central aisle
  const zSlots = [r.z0 + 0.55, r.z0 + 1.32, r.z0 + 2.85, r.z0 + 3.62, r.z0 + 4.39];

  for (let row = 0; row < rows; row++) {
    const x = startX + row * stepX;
    // Continuous sleek desk runs + rear under-desk cable management trays
    gb.box(x, y + 0.72, r.z0 + 0.16, x + 0.52, y + 0.755, r.z0 + 1.72, 'white');
    gb.box(x + 0.01, y + 0.63, r.z0 + 0.2, x + 0.09, y + 0.71, r.z0 + 1.68, 'metal'); // cable tray
    gb.box(x + 0.04, y, r.z0 + 0.18, x + 0.48, y + 0.72, r.z0 + 0.22, 'metal');
    gb.box(x + 0.04, y, r.z0 + 1.68, x + 0.48, y + 0.72, r.z0 + 1.72, 'metal');

    gb.box(x, y + 0.72, r.z0 + 2.46, x + 0.52, y + 0.755, r.z0 + 4.82, 'white');
    gb.box(x + 0.01, y + 0.63, r.z0 + 2.5, x + 0.09, y + 0.71, r.z0 + 4.78, 'metal'); // cable tray
    gb.box(x + 0.04, y, r.z0 + 2.48, x + 0.48, y + 0.72, r.z0 + 2.52, 'metal');
    gb.box(x + 0.04, y, r.z0 + 3.62, x + 0.48, y + 0.72, r.z0 + 3.66, 'metal');
    gb.box(x + 0.04, y, r.z0 + 4.78, x + 0.48, y + 0.72, r.z0 + 4.82, 'metal');

    for (let s = 0; s < zSlots.length; s++) {
      const z = zSlots[s];
      const idx = row * zSlots.length + s + 1;
      addPcWorkstation(gb, {
        id: `room-${r.id}-pc-${idx}`,
        label: `${r.id}-xona Informatika PC #${idx}`,
        deskTopY: y + 0.755,
        floorY: y,
        sx: x + 0.13,
        sz: z,
        nx: 1,
        nz: 0,
        screenW: 0.44,
        screenH: 0.265,
        withTower: true,
        compact: true,
      });
      // Grounded compact 5-star rolling computer swivel chair
      addSwivelChair(gb, x + 0.75, y, z, -1, 0, 'chairNavy', { armrests: false });
    }
  }
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x0 + 2.02, y, z: r.z1 - 0.32, yaw: Math.PI });
}

function buildInformatics206(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  // Room 206 (x = 22.98..32.70, z = 1.70..7.20): centered door on North wall (x = 27.14..28.44, z = 1.70)
  // Entering through the door (facing +Z South toward windows):
  // - Right side (-X, West wall & NW zone): Teaching board wall + Teacher's workstation
  // - Perimeter wrap-around student PCs facing the wall: from 1st South window -> East wall -> North wall up to the door
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });

  // 1. Teaching Wall on West wall (r.x0, right side when entering)
  const bx = r.x0 + 0.025;
  // White marker board + marker tray + interactive smartboard (stopping clear of South PC desk at z = 6.58)
  gb.box(bx, y + 0.9, r.z0 + 0.7, bx + 0.04, y + 2.1, r.z0 + 2.85, { d: 'rail', px: 'board' });
  gb.box(bx, y + 0.85, r.z0 + 0.7, bx + 0.1, y + 0.9, r.z0 + 2.85, 'rail');
  gb.smartBoards.push({
    id: `sb-${r.id}`,
    x: bx,
    y: y + 1.49,
    z: r.z0 + 3.8,
    nx: 1,
    nz: 0,
    w: 1.48,
    h: 0.96,
    label: '206-xona Interaktiv doska',
    subject: 'informatics',
  });
  // Live 3D Wall Clock & emblem above the board
  gb.liveClocks.push({ x: bx + 0.015, y: y + 2.66, z: r.z0 + 2.73, nx: 1, nz: 0, radius: 0.24 });
  gb.picZ('emblem', bx + 0.02, r.z0 + 1.45, r.z0 + 2.05, y + 2.38, y + 2.98, 1, 0.01);

  // Informational poster framed high on East wall above student monitors
  gb.picZ('posters', r.x1, r.z0 + 1.15, r.z1 - 1.15, y + 1.42, y + 2.42, -1, 0.02);

  // 2. Teacher's Station on the right side immediately upon entering (clear of door swing x = 27.14..28.44)
  const tdX0 = r.x0 + 1.37; // 24.35
  const tdX1 = r.x0 + 2.97; // 25.95
  const tdZ0 = r.z0 + 1.02; // 2.72
  const tdZ1 = r.z0 + 1.72; // 3.42
  const tdXC = (tdX0 + tdX1) * 0.5;
  gb.box(tdX0, y + 0.72, tdZ0, tdX1, y + 0.755, tdZ1, 'desk');
  gb.box(tdX0 + 0.04, y, tdZ0 + 0.04, tdX0 + 0.08, y + 0.72, tdZ1 - 0.04, 'white');
  gb.box(tdX1 - 0.08, y, tdZ0 + 0.04, tdX1 - 0.04, y + 0.72, tdZ1 - 0.04, 'white');
  gb.box(tdX0 + 0.08, y + 0.2, tdZ1 - 0.06, tdX1 - 0.08, y + 0.72, tdZ1 - 0.02, 'white'); // front modesty panel
  addPcWorkstation(gb, {
    id: 'room-206-teacher-pc',
    label: "206-xona O'qituvchi PC",
    deskTopY: y + 0.755,
    floorY: y,
    sx: tdXC,
    sz: tdZ1 - 0.2,
    nx: 0,
    nz: -1,
    screenW: 0.48,
    screenH: 0.285,
    withTower: true,
    compact: false,
  });
  addSwivelChair(gb, tdXC, y, tdZ0 - 0.48, 0, 1, 'chairNavy', { executive: true, armrests: true });

  // Network server rack & classroom cabinet tucked neatly in NW corner behind teacher
  gb.box(r.x0 + 0.08, y, r.z0 + 0.06, r.x0 + 0.64, y + 2.05, r.z0 + 0.56, { d: 'metal', pz: 'serverRack' });
  gb.box(r.x0 + 0.7, y, r.z0 + 0.06, r.x0 + 1.32, y + 1.98, r.z0 + 0.48, { d: 'desk', pz: 'bookshelf' });

  // 3. Continuous Wrap-Around Perimeter Computer Desks (3 walls: South -> East -> North to door)
  const deskDepth = 0.62;
  const southX0 = r.x0 + 0.47; // 23.45 — right at the edge of the 1st South window!
  const eastX0 = r.x1 - deskDepth - 0.02; // 32.06
  const eastX1 = r.x1 - 0.02; // 32.68
  const southZ0 = r.z1 - deskDepth; // 6.58
  const southZ1 = r.z1; // 7.20
  const northZ0 = r.z0 + 0.02; // 1.72
  const northZ1 = northZ0 + deskDepth; // 2.34
  const northX0 = 28.6; // stops cleanly beside door frame (x = 28.44)

  // South window wall desk run
  gb.box(southX0, y + 0.72, southZ0, eastX1, y + 0.755, southZ1, 'white');
  gb.box(southX0 + 0.04, y + 0.44, southZ1 - 0.06, eastX1 - 0.04, y + 0.72, southZ1 - 0.02, 'metal');
  for (const lx of [southX0 + 0.03, 25.55, 27.75, 29.95, eastX1 - 0.04]) {
    gb.box(lx - 0.02, y, southZ0 + 0.04, lx + 0.02, y + 0.72, southZ1 - 0.04, 'metal');
  }

  // East wall desk run (seamless abutment between South and North runs — zero overlap)
  gb.box(eastX0, y + 0.72, northZ1, eastX1, y + 0.755, southZ0, 'white');
  gb.box(eastX1 - 0.06, y + 0.44, northZ1 + 0.02, eastX1 - 0.02, y + 0.72, southZ0 - 0.02, 'metal');
  for (const lz of [northZ1 + 0.04, 3.56, 4.5, 5.42, southZ0 - 0.04]) {
    gb.box(eastX0 + 0.04, y, lz - 0.02, eastX1 - 0.04, y + 0.72, lz + 0.02, 'metal');
  }

  // North corridor wall desk run (from East wall corner right up to the door)
  gb.box(northX0, y + 0.72, northZ0, eastX1, y + 0.755, northZ1, 'white');
  gb.box(northX0 + 0.04, y + 0.44, northZ0 + 0.02, eastX1 - 0.04, y + 0.72, northZ0 + 0.06, 'metal');
  for (const lx of [northX0 + 0.04, 29.58, 30.58, eastX1 - 0.04]) {
    gb.box(lx - 0.02, y, northZ0 + 0.04, lx + 0.02, y + 0.72, northZ1 - 0.04, 'metal');
  }

  // 4. Student PC Workstations + Swivel Chairs facing the walls
  let pcIdx = 1;

  // South window wall: 7 spacious stations starting under the 1st window
  const southXs = [23.95, 25.05, 26.15, 27.25, 28.35, 29.45, 30.55];
  for (const px of southXs) {
    addPcWorkstation(gb, {
      id: `room-206-pc-${pcIdx}`,
      label: `206-xona Informatika PC #${pcIdx}`,
      deskTopY: y + 0.755,
      floorY: y,
      sx: px,
      sz: southZ1 - 0.16,
      nx: 0,
      nz: -1,
      screenW: 0.46,
      screenH: 0.275,
      withTower: true,
      compact: false,
    });
    addSwivelChair(gb, px, y, southZ0 - 0.32, 0, 1, 'chairNavy', { armrests: false });
    pcIdx++;
  }

  // East wall: 4 stations wrapping from South corner to North corner
  const eastZs = [5.72, 4.82, 3.92, 3.02];
  for (const pz of eastZs) {
    addPcWorkstation(gb, {
      id: `room-206-pc-${pcIdx}`,
      label: `206-xona Informatika PC #${pcIdx}`,
      deskTopY: y + 0.755,
      floorY: y,
      sx: eastX1 - 0.16,
      sz: pz,
      nx: -1,
      nz: 0,
      screenW: 0.46,
      screenH: 0.275,
      withTower: true,
      compact: false,
    });
    addSwivelChair(gb, eastX0 - 0.32, y, pz, 1, 0, 'chairNavy', { armrests: false });
    pcIdx++;
  }

  // North corridor wall: 3 stations running from East corner right up to the door
  const northXs = [30.92, 29.96, 29.0];
  for (const px of northXs) {
    addPcWorkstation(gb, {
      id: `room-206-pc-${pcIdx}`,
      label: `206-xona Informatika PC #${pcIdx}`,
      deskTopY: y + 0.755,
      floorY: y,
      sx: px,
      sz: northZ0 + 0.16,
      nx: 0,
      nz: 1,
      screenW: 0.46,
      screenH: 0.275,
      withTower: true,
      compact: false,
    });
    addSwivelChair(gb, px, y, northZ1 + 0.32, 0, -1, 'chairNavy', { armrests: false });
    pcIdx++;
  }
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x0 + 3.25, y, z: r.z0 + 0.34, yaw: 0 });
}

function buildScienceLab(gb: GeometryBuilder, r: RoomInfo, y: number, kind: 'chemistry' | 'physics' | 'biology'): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });
  const chart = kind === 'chemistry' ? 'periodicTable' : kind === 'physics' ? 'physicsChart' : 'biologyChart';
  addTeacherBoardWall(gb, r, y, chart);

  // Prep room glass-front chemical/apparatus storage cabinet along back wall
  gb.box(r.x1 - 0.55, y, r.z0 + 0.15, r.x1 - 0.04, y + 2.25, r.z1 - 0.15, { d: 'white', nx: 'bookshelf' });

  // Chemistry Fume Hood (or Physics/Biology demonstration cabinet) on north-east corner
  if (kind === 'chemistry') {
    const fx0 = r.x0 + 0.2;
    const fx1 = r.x0 + 1.25;
    const fz0 = r.z0 + 0.15;
    const fz1 = r.z0 + 1.55;
    gb.box(fx0, y, fz0, fx1, y + 0.9, fz1, 'white');
    gb.box(fx0, y + 0.9, fz0, fx1, y + 0.96, fz1, 'labTop');
    gb.box(fx0, y + 0.96, fz0, fx1, y + 2.35, fz0 + 0.08, 'white');
    gb.box(fx0, y + 0.96, fz1 - 0.08, fx1, y + 2.35, fz1, 'white');
    gb.box(fx0, y + 2.1, fz0, fx1, y + 2.42, fz1, 'white');
    gb.box(fx1 - 0.04, y + 1.05, fz0 + 0.1, fx1, y + 2.08, fz1 - 0.1, 'glass'); // transparent sash
    gb.box(fx0 + 0.3, y + 2.42, fz0 + 0.45, fx0 + 0.7, y + 3.25, fz0 + 0.85, 'rail'); // exhaust duct
  }

  // Heavy-duty black epoxy lab island benches with sinks / apparatus
  const rows = r.x1 - r.x0 > 11.5 ? 4 : 3;
  const cols = 2;
  const dz = (r.z1 - r.z0 - 0.7) / cols;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const z = r.z0 + 0.35 + dz * (i + 0.5);
      const x = r.x0 + 2.55 + j * 1.95;
      if (x + 1.3 > r.x1 - 0.7) continue;
      // Black chemical-resistant workbench
      gb.box(x, y + 0.82, z - 0.9, x + 0.78, y + 0.87, z + 0.9, 'labTop');
      gb.box(x + 0.05, y, z - 0.86, x + 0.73, y + 0.82, z - 0.8, 'white');
      gb.box(x + 0.05, y, z + 0.8, x + 0.73, y + 0.82, z + 0.86, 'white');
      gb.box(x + 0.08, y + 0.12, z - 0.8, x + 0.7, y + 0.78, z + 0.8, 'lockerGrey');

      if (kind === 'chemistry' || kind === 'biology') {
        // Stainless sink basin + goose-neck lab faucet in center of table
        gb.box(x + 0.22, y + 0.86, z - 0.16, x + 0.54, y + 0.885, z + 0.16, 'rail');
        gb.box(x + 0.2, y + 0.87, z - 0.02, x + 0.24, y + 1.16, z + 0.02, 'rail');
        gb.box(x + 0.2, y + 1.14, z - 0.02, x + 0.36, y + 1.18, z + 0.02, 'rail');
      }
      if (kind === 'biology') {
        // Benchtop microscopes
        [-0.5, 0.5].forEach((oz) => {
          gb.box(x + 0.28, y + 0.87, z + oz - 0.07, x + 0.48, y + 0.9, z + oz + 0.07, 'metal');
          gb.box(x + 0.32, y + 0.9, z + oz - 0.03, x + 0.37, y + 1.16, z + oz + 0.03, 'white');
          gb.box(x + 0.36, y + 1.12, z + oz - 0.025, x + 0.46, y + 1.19, z + oz + 0.025, 'metal');
        });
      } else if (kind === 'physics') {
        // Raised electrical power trunking rail + circuit box
        gb.box(x + 0.08, y + 0.87, z - 0.82, x + 0.22, y + 1.02, z + 0.82, 'metal');
        gb.box(x + 0.34, y + 0.87, z - 0.45, x + 0.56, y + 1.01, z - 0.2, 'chairG');
      } else {
        // Chemistry glassware / reagent rack
        gb.box(x + 0.1, y + 0.87, z - 0.72, x + 0.24, y + 1.12, z - 0.32, 'waterBlue');
        gb.box(x + 0.1, y + 0.87, z + 0.32, x + 0.24, y + 1.12, z + 0.72, 'fireRed');
      }

      // Grounded 4-leg lab stools with footrest rings
      [-0.52, 0.52].forEach((oz) => {
        addLabStool(gb, x + 1.07, y, z + oz, 'chairB', 0.56);
      });
    }
  }
  const labBinZ = r.z1 > 0 ? r.z1 - 0.36 : r.z0 + 0.36;
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x0 + 2.02, y, z: labBinZ, yaw: r.z1 > 0 ? Math.PI : 0 });
}

function buildRoboticsLab(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });
  addTeacherBoardWall(gb, r, y, 'roboticsChart');

  const zc = (r.z0 + r.z1) / 2;
  // Central Robotics Competition & Testing Arena Table
  const ax0 = r.x0 + 2.6;
  const ax1 = r.x0 + 5.8;
  gb.box(ax0, y + 0.65, zc - 1.15, ax1, y + 0.72, zc + 1.15, 'white');
  gb.box(ax0 + 0.12, y + 0.72, zc - 1.02, ax1 - 0.12, y + 0.74, zc + 1.02, 'labTop'); // black arena surface
  // Arena perimeter low bumper wall
  gb.box(ax0, y + 0.72, zc - 1.15, ax1, y + 0.84, zc - 1.08, 'chairOrange');
  gb.box(ax0, y + 0.72, zc + 1.08, ax1, y + 0.84, zc + 1.15, 'chairOrange');
  gb.box(ax0, y, zc - 1.1, ax0 + 0.08, y + 0.65, zc - 1.02, 'metal');
  gb.box(ax1 - 0.08, y, zc - 1.1, ax1, y + 0.65, zc - 1.02, 'metal');
  gb.box(ax0, y, zc + 1.02, ax0 + 0.08, y + 0.65, zc + 1.1, 'metal');
  gb.box(ax1 - 0.08, y, zc + 1.02, ax1, y + 0.65, zc + 1.1, 'metal');
  // Mini rover robot model on arena
  gb.box(ax0 + 1.3, y + 0.74, zc - 0.18, ax0 + 1.72, y + 0.9, zc + 0.18, 'chairYellow');
  gb.box(ax0 + 1.44, y + 0.9, zc - 0.08, ax0 + 1.62, y + 1.04, zc + 0.08, 'metal');

  // 3D Printer & Fabrication workbench along back wall
  gb.box(r.x1 - 0.9, y + 0.78, r.z0 + 0.6, r.x1 - 0.12, y + 0.83, r.z1 - 0.6, 'desk');
  gb.box(r.x1 - 0.85, y, r.z0 + 0.65, r.x1 - 0.16, y + 0.78, r.z1 - 0.65, 'lockerGrey');
  // Two enclosed 3D printers
  [zc - 1.1, zc + 0.4].forEach((pz) => {
    gb.box(r.x1 - 0.75, y + 0.83, pz, r.x1 - 0.25, y + 1.35, pz + 0.5, 'metal');
    gb.box(r.x1 - 0.76, y + 0.92, pz + 0.06, r.x1 - 0.72, y + 1.28, pz + 0.44, 'glass');
    gb.box(r.x1 - 0.58, y + 1.05, pz + 0.12, r.x1 - 0.42, y + 1.12, pz + 0.38, 'chairOrange');
  });

  // STEM project benches along side walls
  [r.x0 + 6.5, r.x0 + 8.1].forEach((bx) => {
    if (bx + 0.7 > r.x1 - 1.1) return;
    [r.z0 + 0.9, r.z1 - 0.9].forEach((bz) => {
      gb.box(bx, y + 0.74, bz - 0.55, bx + 0.68, y + 0.78, bz + 0.55, 'desk');
      gb.box(bx + 0.05, y, bz - 0.5, bx + 0.63, y + 0.74, bz - 0.46, 'metal');
      gb.box(bx + 0.05, y, bz + 0.46, bx + 0.63, y + 0.74, bz + 0.5, 'metal');
      addLabStool(gb, bx + 0.94, y, bz, 'chairOrange', 0.5);
    });
  });
  const robBinZ = r.z1 > 0 ? r.z1 - 0.36 : r.z0 + 0.36;
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x0 + 2.02, y, z: robBinZ, yaw: r.z1 > 0 ? Math.PI : 0 });
}

function buildIeltsRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: true, ac: true, blinds: true });
  addTeacherBoardWall(gb, r, y, 'ieltsChart');

  // Collaborative speaking-club pods (modern square group tables with colorful chairs around all 4 sides)
  const podCount = r.x1 - r.x0 > 8.5 ? 3 : 2;
  const cols = 2;
  const dz = (r.z1 - r.z0 - 0.6) / cols;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < podCount; j++) {
      const px = r.x0 + 2.8 + j * 2.35;
      const pz = r.z0 + 0.3 + dz * (i + 0.5);
      if (px + 0.85 > r.x1 - 0.7) continue;
      gb.box(px - 0.6, y + 0.72, pz - 0.6, px + 0.6, y + 0.76, pz + 0.6, 'white');
      gb.box(px - 0.08, y + 0.03, pz - 0.08, px + 0.08, y + 0.72, pz + 0.08, 'rail');
      gb.box(px - 0.28, y, pz - 0.28, px + 0.28, y + 0.035, pz + 0.28, 'metal');
      // 4 grounded chairs facing inward around pod
      const chairMat = (i + j) % 2 === 0 ? 'chairG' : 'chairB';
      addStudentChair(gb, px - 0.82, y, pz, 1, 0, chairMat);
      addStudentChair(gb, px + 0.82, y, pz, -1, 0, chairMat);
      addStudentChair(gb, px, y, pz - 0.82, 0, 1, chairMat);
      addStudentChair(gb, px, y, pz + 0.82, 0, -1, chairMat);
    }
  }
  const ieltsBinZ = r.z1 > 0 ? r.z1 - 0.36 : r.z0 + 0.36;
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x0 + 2.02, y, z: ieltsBinZ, yaw: r.z1 > 0 ? Math.PI : 0 });
}

function buildLibrary(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  // Room 109: 13.6m x 5.5m = 75m2 Modern Library & Reading Center
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: false, ac: true, blinds: true });

  // Tall perimeter bookshelves along west & east walls
  gb.box(r.x0 + 0.06, y, r.z0 + 0.25, r.x0 + 0.5, y + 2.25, r.z1 - 0.25, { d: 'desk', px: 'bookshelf' });
  gb.box(r.x1 - 0.5, y, r.z0 + 0.25, r.x1 - 0.06, y + 2.25, r.z1 - 0.25, { d: 'desk', nx: 'bookshelf' });

  // 4 freestanding double-sided library book stacks on the west half
  for (let i = 0; i < 4; i++) {
    const sx = r.x0 + 1.65 + i * 1.6;
    gb.box(sx, y, r.z0 + 0.55, sx + 0.46, y + 2.05, r.z0 + 3.45, { d: 'desk', px: 'bookshelf', nx: 'bookshelf' });
    gb.addCol(sx, r.z0 + 0.55, sx + 0.46, r.z0 + 3.45, y, y + 2.0);
  }

  // Sunlit reading tables & chairs on the east half
  for (let row = 0; row < 2; row++) {
    const tx = r.x0 + 8.6 + row * 2.15;
    [r.z0 + 1.35, r.z0 + 3.65].forEach((tz) => {
      gb.box(tx - 0.65, y + 0.74, tz - 0.55, tx + 0.65, y + 0.78, tz + 0.55, 'desk');
      gb.box(tx - 0.58, y, tz - 0.5, tx - 0.52, y + 0.74, tz + 0.5, 'metal');
      gb.box(tx + 0.52, y, tz - 0.5, tx + 0.58, y + 0.74, tz + 0.5, 'metal');
      [-0.85, 0.85].forEach((ox) => {
        addStudentChair(gb, tx + ox, y, tz, ox > 0 ? -1 : 1, 0, 'chairB');
      });
    });
  }

  // Librarian circulation desk with realistic PC workstation & swivel chair
  const lx = r.x0 + 8.4;
  gb.box(lx, y, r.z1 - 0.9, lx + 2.2, y + 0.96, r.z1 - 0.25, { d: 'white', py: 'desk' });
  addPcWorkstation(gb, {
    id: `room-${r.id}-lib`,
    label: 'Kutubxona elektron katalogi',
    deskTopY: y + 0.96,
    floorY: y,
    sx: lx + 1.08,
    sz: r.z1 - 0.44,
    nx: 0,
    nz: -1,
    screenW: 0.48,
    screenH: 0.29,
    withTower: true,
    compact: true,
  });
  addSwivelChair(gb, lx + 1.08, y, r.z1 - 1.22, 0, 1, 'chairNavy');
  gb.plants.push([r.x1 - 0.9, y, r.z1 - 0.6]);
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: lx - 0.38, y, z: r.z1 - 0.42, yaw: Math.PI });
}

function buildMedicalRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: false, projector: false, ac: true, blinds: true });
  const zc = (r.z0 + r.z1) / 2;
  const w = r.x1 - r.x0;
  const bedLen = Math.min(1.9, w - 1.1);

  // Red cross wall emblem
  gb.picZ('medCross', r.x0 + 0.02, zc - 0.42, zc + 0.42, y + 1.55, y + 2.38, 1, 0.01);

  // Medical examination bed with pillow & steel legs (scales cleanly for compact nurse room)
  gb.box(r.x0 + 0.22, y + 0.52, r.z1 - 1.15, r.x0 + 0.22 + bedLen, y + 0.68, r.z1 - 0.3, 'white');
  gb.box(r.x0 + 0.3, y + 0.68, r.z1 - 1.02, r.x0 + 0.65, y + 0.8, r.z1 - 0.42, 'chairG'); // pillow
  gb.box(r.x0 + 0.26, y, r.z1 - 1.1, r.x0 + 0.33, y + 0.52, r.z1 - 1.02, 'rail');
  gb.box(r.x0 + 0.14 + bedLen, y, r.z1 - 1.1, r.x0 + 0.21 + bedLen, y + 0.52, r.z1 - 1.02, 'rail');
  gb.box(r.x0 + 0.26, y, r.z1 - 0.38, r.x0 + 0.33, y + 0.52, r.z1 - 0.3, 'rail');
  gb.box(r.x0 + 0.14 + bedLen, y, r.z1 - 0.38, r.x0 + 0.21 + bedLen, y + 0.52, r.z1 - 0.3, 'rail');

  // Glass-front medicine cabinet & washbasin on east wall
  gb.box(r.x1 - 0.48, y, r.z1 - 2.6, r.x1 - 0.05, y + 2.0, r.z1 - 1.4, { d: 'white', nx: 'glass' });
  gb.box(r.x1 - 0.52, y + 0.78, r.z0 + 1.4, r.x1 - 0.06, y + 0.86, r.z0 + 2.1, 'white');

  // Compact nurse desk with realistic PC workstation & swivel chair
  const dx1 = r.x1 - 0.15;
  const dx0 = Math.max(r.x0 + 1.25, dx1 - 1.15);
  gb.box(dx0, y + 0.72, r.z0 + 0.4, dx1, y + 0.76, r.z0 + 1.25, 'white');
  gb.box(dx0 + 0.04, y, r.z0 + 0.44, dx0 + 0.1, y + 0.72, r.z0 + 1.21, 'rail');
  gb.box(dx1 - 0.1, y, r.z0 + 0.44, dx1 - 0.04, y + 0.72, r.z0 + 1.21, 'rail');
  addPcWorkstation(gb, {
    id: `room-${r.id}-med`,
    label: 'Hamshira xonasi kompyuteri',
    deskTopY: y + 0.76,
    floorY: y,
    sx: dx0 + 0.58,
    sz: r.z0 + 0.6,
    nx: 0,
    nz: 1,
    screenW: 0.44,
    screenH: 0.28,
    withTower: true,
    compact: true,
  });
  addSwivelChair(gb, dx0 + 0.58, y, r.z0 + 1.56, 0, -1, 'chairB');
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x1 - 0.32, y, z: r.z0 + 2.38, yaw: -Math.PI * 0.5 });
}

/**
 * The night guard's room off the ground-floor lobby: his desk under the window with the logbook, the phone of the
 * intercom and a lamp, the camera screen on the wall, the board of room keys, a cot for the night, a locker, and a
 * small table with the kettle. The door from the lobby is in the east wall, the old classroom door to the corridor stays.
 */
function buildGuardRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: false, projector: false, ac: true, blinds: true });
  const xc = (r.x0 + r.x1) / 2;

  // worn rug under the desk
  gb.box(xc - 1.55, y + 0.006, r.z1 - 2.45, xc + 1.05, y + 0.02, r.z1 - 0.35, 'carpet');

  // his desk under the window, facing the room and the door
  const dx0 = xc - 1.05;
  const dx1 = xc + 0.95;
  const dz0 = r.z1 - 1.6;
  const dz1 = r.z1 - 0.88;
  const top = y + 0.76;
  gb.box(dx0, top - 0.04, dz0, dx1, top, dz1, 'desk');
  gb.box(dx0 + 0.02, y, dz0 + 0.03, dx0 + 0.05, top - 0.04, dz1 - 0.03, 'desk');
  gb.box(dx1 - 0.48, y, dz0 + 0.03, dx1 - 0.02, top - 0.04, dz1 - 0.03, 'desk'); // drawer pedestal
  for (const h of [0.2, 0.42, 0.62]) gb.box(dx1 - 0.44, y + h, dz0 + 0.005, dx1 - 0.06, y + h + 0.012, dz0 + 0.02, 'metal');
  gb.box(dx0 + 0.05, y + 0.18, dz0 + 0.02, dx1 - 0.48, top - 0.06, dz0 + 0.04, 'desk'); // modesty panel
  gb.addCol(dx0, dz0, dx1, dz1, y, top);
  // the logbook, open, with a pen
  gb.box(xc - 0.36, top, dz0 + 0.18, xc + 0.08, top + 0.012, dz0 + 0.48, 'white');
  gb.box(xc - 0.14, top + 0.012, dz0 + 0.18, xc - 0.136, top + 0.016, dz0 + 0.48, 'chairNavy');
  gb.box(xc - 0.02, top + 0.012, dz0 + 0.24, xc + 0.11, top + 0.02, dz0 + 0.252, 'chairNavy');
  // the intercom phone with its handset
  gb.box(xc + 0.22, top, dz0 + 0.22, xc + 0.44, top + 0.06, dz0 + 0.42, 'cctvDark');
  gb.box(xc + 0.24, top + 0.06, dz0 + 0.25, xc + 0.29, top + 0.1, dz0 + 0.41, 'chairPlastic');
  for (let i = 0; i < 3; i++) gb.box(xc + 0.32 + i * 0.035, top + 0.06, dz0 + 0.24, xc + 0.345 + i * 0.035, top + 0.068, dz0 + 0.27, 'amberLed');
  // desk lamp with a warm shade
  gb.box(dx0 + 0.16, top, dz1 - 0.3, dx0 + 0.3, top + 0.02, dz1 - 0.16, 'metal');
  gb.box(dx0 + 0.22, top + 0.02, dz1 - 0.24, dx0 + 0.24, top + 0.4, dz1 - 0.22, 'metal');
  gb.box(dx0 + 0.13, top + 0.34, dz1 - 0.33, dx0 + 0.33, top + 0.46, dz1 - 0.13, 'lampWarm');
  // a glass of tea and his torch
  gb.box(dx1 - 0.3, top, dz0 + 0.2, dx1 - 0.24, top + 0.09, dz0 + 0.26, 'glass');
  gb.box(dx1 - 0.5, top, dz1 - 0.2, dx1 - 0.24, top + 0.045, dz1 - 0.15, 'cctvDark');
  // his chair behind it
  addSwivelChair(gb, xc - 0.1, y, r.z1 - 0.52, 0, -1, 'chairNavy', { executive: true });

  // the camera screen on the wall by the door: four dark views of the school, lit by the story
  const sx = r.x1 - 0.02;
  const sz0 = r.z0 + 2.35;
  const sz1 = r.z0 + 3.75;
  gb.box(sx - 0.06, y + 1.45, sz0, sx, y + 2.28, sz1, 'cctvDark');
  gb.box(sx - 0.065, y + 1.5, sz0 + 0.05, sx - 0.06, y + 2.23, sz1 - 0.05, 'screen');
  gb.box(sx - 0.03, y + 1.82, sz1 - 0.2, sx, y + 1.9, sz1 - 0.1, 'metal');

  // the board of room keys on the corridor wall, a tag of colour under every hook
  const kz = r.z0 + 0.02;
  const kx0 = xc - 0.2;
  const kx1 = xc + 1.0;
  gb.box(kx0, y + 1.25, kz, kx1, y + 1.95, kz + 0.03, 'desk');
  const tags = ['chairB', 'chairOrange', 'chairYellow', 'chairG', 'fireRed', 'chairNavy'];
  for (let row = 0; row < 3; row++)
    for (let c = 0; c < 6; c++) {
      if ((row * 6 + c) % 7 === 3) continue; // a few keys are out
      const hx = kx0 + 0.13 + c * 0.19;
      const hy = y + 1.82 - row * 0.2;
      gb.box(hx - 0.006, hy - 0.006, kz + 0.03, hx + 0.006, hy + 0.006, kz + 0.06, 'gold');
      gb.box(hx - 0.012, hy - 0.075, kz + 0.035, hx + 0.012, hy - 0.01, kz + 0.042, 'gold');
      gb.box(hx - 0.022, hy - 0.13, kz + 0.036, hx + 0.022, hy - 0.08, kz + 0.044, tags[(row + c) % tags.length]);
    }

  // a narrow cot for the night along the west wall, blanket folded at the foot
  const cx0 = r.x0 + 0.08;
  const cx1 = r.x0 + 0.9;
  const cz0 = r.z0 + 2.2;
  const cz1 = r.z0 + 4.15;
  gb.box(cx0, y + 0.32, cz0, cx1, y + 0.4, cz1, 'metal');
  for (const [lx, lz] of [[cx0, cz0], [cx1 - 0.04, cz0], [cx0, cz1 - 0.04], [cx1 - 0.04, cz1 - 0.04]]) gb.box(lx, y, lz, lx + 0.04, y + 0.32, lz + 0.04, 'metal');
  gb.box(cx0 + 0.03, y + 0.4, cz0 + 0.03, cx1 - 0.03, y + 0.5, cz1 - 0.03, 'chairG');
  gb.box(cx0 + 0.1, y + 0.5, cz1 - 0.5, cx1 - 0.1, y + 0.6, cz1 - 0.12, 'white');
  gb.box(cx0 + 0.05, y + 0.5, cz0 + 0.06, cx1 - 0.05, y + 0.6, cz0 + 0.5, 'ikatB');
  gb.addCol(cx0, cz0, cx1, cz1, y, y + 0.6);

  // his locker in the corner by the window
  gb.box(r.x0 + 0.05, y, r.z1 - 1.35, r.x0 + 0.6, y + 1.9, r.z1 - 0.55, 'lockerGrey');
  gb.box(r.x0 + 0.6, y + 0.9, r.z1 - 1.0, r.x0 + 0.615, y + 1.05, r.z1 - 0.97, 'metal');
  gb.addCol(r.x0 + 0.05, r.z1 - 1.35, r.x0 + 0.6, r.z1 - 0.55, y, y + 1.9);

  // small table with the kettle and two glasses
  const tx0 = r.x0 + 0.1;
  const tz0 = r.z0 + 4.45;
  addGroundedTable(gb, tx0, y, tz0, tx0 + 0.6, tz0 + 0.55, 0.7, 'wood');
  gb.box(tx0 + 0.12, y + 0.7, tz0 + 0.15, tx0 + 0.3, y + 0.92, tz0 + 0.33, 'white');
  gb.box(tx0 + 0.18, y + 0.92, tz0 + 0.2, tx0 + 0.24, y + 0.95, tz0 + 0.28, 'chairPlastic');
  gb.box(tx0 + 0.38, y + 0.7, tz0 + 0.12, tx0 + 0.44, y + 0.79, tz0 + 0.18, 'glass');
  gb.box(tx0 + 0.42, y + 0.7, tz0 + 0.3, tx0 + 0.48, y + 0.79, tz0 + 0.36, 'glass');
  gb.addCol(tx0, tz0, tx0 + 0.6, tz0 + 0.55, y, y + 0.7);

  // coat rack by the door with his winter jacket
  const rx = r.x1 - 0.35;
  const rz = r.z0 + 4.3;
  gb.box(rx - 0.02, y, rz - 0.02, rx + 0.02, y + 1.78, rz + 0.02, 'metal');
  gb.box(rx - 0.2, y, rz - 0.02, rx + 0.2, y + 0.03, rz + 0.02, 'metal');
  gb.box(rx - 0.02, y, rz - 0.2, rx + 0.02, y + 0.03, rz + 0.2, 'metal');
  gb.box(rx - 0.18, y + 0.95, rz - 0.17, rx + 0.02, y + 1.7, rz + 0.17, 'chairNavy');

  gb.liveClocks.push({ x: r.x0 + 0.015, y: y + 2.3, z: r.z0 + 4.9, nx: 1, nz: 0, radius: 0.18 });
  gb.plants.push([r.x1 - 0.45, y, r.z1 - 0.5]);
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: dx0 - 0.32, y, z: r.z1 - 1.25, yaw: 0 });
}

function buildPsychologistRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: false, ac: true, blinds: true });
  const xc = (r.x0 + r.x1) / 2;
  const zc = (r.z0 + r.z1) / 2;

  // Cozy soft area rug in counseling lounge corner (clean elevation above floor)
  gb.box(r.x0 + 0.45, y + 0.008, r.z0 + 0.8, r.x0 + 3.05, y + 0.024, r.z0 + 3.2, 'carpet');

  // Two comfortable counseling armchairs facing a round coffee table
  [r.x0 + 0.85, r.x0 + 2.55].forEach((ax, idx) => {
    const dir = idx === 0 ? 1 : -1;
    gb.box(ax - 0.36, y + 0.38, zc - 0.36, ax + 0.36, y + 0.48, zc + 0.36, 'chairG');
    gb.box(ax - dir * 0.36, y + 0.48, zc - 0.36, ax - dir * 0.24, y + 0.96, zc + 0.36, 'chairG');
    gb.box(ax - 0.34, y, zc - 0.34, ax - 0.28, y + 0.38, zc - 0.28, 'wood');
    gb.box(ax + 0.28, y, zc - 0.34, ax + 0.34, y + 0.38, zc - 0.28, 'wood');
    gb.box(ax - 0.34, y, zc + 0.28, ax - 0.28, y + 0.38, zc + 0.34, 'wood');
    gb.box(ax + 0.28, y, zc + 0.28, ax + 0.34, y + 0.38, zc + 0.34, 'wood');
  });
  // Coffee table between armchairs (4 grounded legs)
  addGroundedTable(gb, r.x0 + 1.38, y, zc - 0.32, r.x0 + 2.02, zc + 0.32, 0.51, 'wood', 'metal');

  // Psychologist desk with full PC workstation & grounded executive swivel chair
  gb.box(r.x1 - 1.75, y + 0.72, r.z0 + 1.25, r.x1 - 0.45, y + 0.77, r.z0 + 2.05, 'desk');
  gb.box(r.x1 - 1.7, y, r.z0 + 1.3, r.x1 - 1.64, y + 0.72, r.z0 + 2.0, 'metal');
  gb.box(r.x1 - 0.51, y, r.z0 + 1.3, r.x1 - 0.45, y + 0.72, r.z0 + 2.0, 'metal');
  addPcWorkstation(gb, {
    id: `room-${r.id}-psych`,
    label: 'Psixolog xonasi kompyuteri (210)',
    deskTopY: y + 0.77,
    floorY: y,
    sx: r.x1 - 1.07,
    sz: r.z0 + 1.44,
    nx: 0,
    nz: 1,
    screenW: 0.46,
    screenH: 0.29,
    withTower: true,
  });
  addSwivelChair(gb, r.x1 - 1.07, y, r.z0 + 2.38, 0, -1, 'chairNavy', { executive: true });

  // Warm tall bookcase along east wall + calming wall notice board + indoor plant
  gb.box(r.x1 - 0.45, y, r.z0 + 2.55, r.x1 - 0.04, y + 2.1, r.z1 - 0.55, { d: 'desk', nx: 'bookshelf' });
  gb.picX('noticeBoard', r.z0 + 0.05, xc - 1.1, xc + 1.1, y + 1.2, y + 2.25, 1, 0.01);
  gb.plants.push([r.x0 + 0.55, y, r.z0 + 0.55]);
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x1 - 2.08, y, z: r.z0 + 1.55, yaw: 0 });
}

function buildTeachersRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: true, projector: false, ac: true, blinds: true });
  const xc = (r.x0 + r.x1) / 2;
  const zc = (r.z0 + r.z1) / 2;

  // Long staff conference table
  gb.box(xc - 1.7, y + 0.74, zc - 0.7, xc + 1.7, y + 0.78, zc + 0.7, 'desk');
  gb.box(xc - 1.4, y, zc - 0.55, xc - 1.32, y + 0.74, zc + 0.55, 'metal');
  gb.box(xc + 1.32, y, zc - 0.55, xc + 1.4, y + 0.74, zc + 0.55, 'metal');
  for (let i = 0; i < 4; i++) {
    const cx = xc - 1.2 + i * 0.8;
    addStudentChair(gb, cx, y, zc - 0.95, 0, 1, 'chairNavy');
    addStudentChair(gb, cx, y, zc + 0.95, 0, -1, 'chairNavy');
  }

  // Teacher cubbies / mailbox lockers + coffee counter
  gb.box(r.x0 + 0.05, y, r.z0 + 0.3, r.x0 + 0.48, y + 2.05, r.z1 - 0.3, { d: 'desk', px: 'bookshelf' });
  gb.box(r.x1 - 0.52, y, r.z0 + 0.4, r.x1 - 0.05, y + 0.88, r.z0 + 2.2, { d: 'white', py: 'desk' });
  gb.picZ('noticeBoard', r.x1 - 0.04, r.z0 + 2.5, r.z1 - 0.5, y + 1.15, y + 2.25, -1, 0.01);
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: r.x1 - 0.32, y, z: r.z0 + 2.45, yaw: -Math.PI * 0.5 });
}

function buildServerRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: false, projector: false, ac: true, blinds: false });
  // 3 tall 42U black server racks with glowing LED status panels
  for (let i = 0; i < 3; i++) {
    const rz = r.z0 + 0.4 + i * 1.05;
    gb.box(r.x0 + 0.25, y, rz, r.x0 + 1.05, y + 2.25, rz + 0.82, { d: 'metal', px: 'serverRack' });
  }
  // Grounded technician diagnostic bench + realistic PC terminal + swivel chair
  addGroundedTable(gb, r.x1 - 0.72, y, r.z0 + 0.6, r.x1 - 0.08, r.z0 + 2.1, 0.78, 'desk', 'metal');
  addPcWorkstation(gb, {
    id: `room-${r.id}-srv`,
    label: 'Server xonasi terminali',
    deskTopY: y + 0.78,
    floorY: y,
    sx: r.x1 - 0.24,
    sz: r.z0 + 1.32,
    nx: -1,
    nz: 0,
    screenW: 0.52,
    screenH: 0.31,
    withTower: true,
    compact: true,
  });
  addSwivelChair(gb, r.x1 - 1.06, y, r.z0 + 1.32, 1, 0, 'chairPlastic');
}

function buildRestroom(gb: GeometryBuilder, r: RoomInfo, y: number, isBoys: boolean): void {
  // Glossy restroom 20x20cm ceramic tile overlay on floor (clean 12mm elevation to prevent Z-fighting)
  gb.quad('restroomTile', [r.x0, y + 0.012, r.z1], [r.x1, y + 0.012, r.z1], [r.x1, y + 0.012, r.z0], [r.x0, y + 0.012, r.z0], 0, 1, 0, [0, 0], [3, 0], [3, 5], [0, 5]);
  gb.lampAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, y);
  // Ceiling ventilation grille
  gb.restroomExtras.push({ kind: 'vent', x: (r.x0 + r.x1) * 0.5, y: y + 3.23, z: r.z0 + 0.8, yaw: 0 });

  const stallMat = isBoys ? 'lockerBlue' : 'accentWarm';
  const stallCount = 3;
  const stallLen = (r.z1 - r.z0 - 1.35) / stallCount;

  // HPL partition cubicles on stainless steel support legs along west wall
  for (let i = 0; i < stallCount; i++) {
    const sz0 = r.z0 + 0.22 + i * stallLen;
    const sz1 = sz0 + stallLen - 0.05;
    const doorA = sz0 + 0.11;
    const doorB = sz1 - 0.09;
    // HPL divider panel + brushed aluminum top stabilizing rail + metal support legs
    gb.box(r.x0 + 0.04, y + 0.14, sz1, r.x0 + 1.36, y + 2.02, sz1 + 0.036, stallMat);
    gb.box(r.x0 + 0.04, y + 2.02, sz1 - 0.004, r.x0 + 1.37, y + 2.05, sz1 + 0.04, 'rail');
    gb.box(r.x0 + 1.26, y, sz1, r.x0 + 1.31, y + 0.14, sz1 + 0.036, 'rail');
    gb.box(r.x0 + 0.12, y, sz1, r.x0 + 0.17, y + 0.14, sz1 + 0.036, 'rail');

    // Front HPL pilasters framing interactive door opening
    gb.box(r.x0 + 1.32, y + 0.14, sz0, r.x0 + 1.36, y + 2.02, doorA, stallMat);
    gb.box(r.x0 + 1.32, y + 0.14, doorB, r.x0 + 1.36, y + 2.02, sz1, stallMat);

    // Per-stall divider & pilaster colliders (walkable interior!)
    gb.addCol(r.x0 + 0.04, sz1 - 0.01, r.x0 + 1.36, sz1 + 0.046, y, y + 2.05);
    gb.addCol(r.x0 + 1.31, sz0, r.x0 + 1.37, doorA, y, y + 2.05);
    gb.addCol(r.x0 + 1.31, doorB, r.x0 + 1.37, sz1, y, y + 2.05);

    // Sculpted ceramic toilet inside cubicle (facing +X) + low bowl collider
    const midZ = (sz0 + sz1) / 2;
    gb.restroomToilets.push({ x: r.x0 + 0.06, y, z: midZ, yaw: Math.PI * 0.5 });
    gb.addCol(r.x0 + 0.04, midZ - 0.19, r.x0 + 0.62, midZ + 0.19, y, y + 0.85);

    gb.restroomStalls.push({
      id: `room-${r.id}-stall-${i}`,
      ax: 'z',
      c: r.x0 + 1.34,
      a: doorA,
      b: doorB,
      y0: y + 0.14,
      y1: y + 2.0,
      openSign: 1,
      colorMat: stallMat,
      occupied: (r.id + i) % 3 === 1,
      roomKind: isBoys ? 'toiletBoys' : 'toiletGirls',
      bounds: [r.x0 + 0.04, sz0, r.x0 + 1.32, sz1],
      toiletAimX: r.x0 + 0.44,
      toiletAimY: y + 0.46,
      toiletAimZ: midZ,
      latchOffsetAlongDoor: doorB - doorA - 0.09,
      latchY: y + 1.04,
    });
  }

  // Boys' restroom: 2 wall-mounted ceramic urinals + HPL privacy divider on far north/south end wall
  if (isBoys) {
    const ux0 = r.x0 + 1.85;
    const uWallZ = r.z0 + 0.06;
    gb.restroomUrinals.push({ x: ux0, y, z: uWallZ, yaw: 0 });
    gb.box(ux0 + 0.34, y + 0.48, uWallZ, ux0 + 0.37, y + 1.48, uWallZ + 0.42, 'lockerGrey');
  }

  // Shared vanity countertop along east wall with TRUE cutouts around each oval sink basin
  const vx0 = r.x1 - 0.56;
  const vx1 = r.x1 - 0.04;
  const vz0 = r.z0 + 0.52;
  const vz1 = r.z0 + 3.48;
  const sinkHalfZ = 0.22;
  const sinkFrontX = vx0 + 0.075; // front narrow lip apron
  const sinkBackX = vx1 - 0.115; // rear faucet deck
  // Front lip apron & rear faucet deck (continuous full length)
  gb.box(vx0, y + 0.72, vz0, sinkFrontX, y + 0.82, vz1, 'white');
  gb.box(sinkBackX, y + 0.72, vz0, vx1, y + 0.82, vz1, 'white');
  // Segmented side bridges between each sink cutout so basins remain hollow and deep
  let curZ = vz0;
  for (let i = 0; i < 3; i++) {
    const mz = r.z0 + 1.0 + i * 0.96;
    const cutA = mz - sinkHalfZ;
    const cutB = mz + sinkHalfZ;
    if (cutA > curZ + 0.01) {
      gb.box(sinkFrontX, y + 0.72, curZ, sinkBackX, y + 0.82, cutA, 'white');
    }
    curZ = cutB;
  }
  if (vz1 > curZ + 0.01) {
    gb.box(sinkFrontX, y + 0.72, curZ, sinkBackX, y + 0.82, vz1, 'white');
  }
  // Recessed dark under-vanity apron fascia for crisp architectural realism
  gb.box(vx0 + 0.01, y + 0.65, vz0, vx0 + 0.04, y + 0.72, vz1, 'lockerGrey');
  gb.box(vx0 + 0.04, y, vz0 + 0.04, vx1 - 0.04, y + 0.72, vz0 + 0.09, 'lockerGrey');
  gb.box(vx0 + 0.04, y, vz1 - 0.09, vx1 - 0.04, y + 0.72, vz1 - 0.04, 'lockerGrey');
  // Wide framed wall mirror
  gb.box(r.x1 - 0.065, y + 1.04, vz0 + 0.04, r.x1 - 0.035, y + 2.06, vz1 - 0.04, { d: 'rail', nx: 'mirror' });
  for (let i = 0; i < 3; i++) {
    const mz = r.z0 + 1.0 + i * 0.96;
    // Recessed ceramic sink + curved chrome sensor faucet (facing -X toward user -> yaw = -PI/2)
    gb.restroomSinks.push({ x: r.x1 - 0.31, y: y + 0.82, z: mz, yaw: -Math.PI * 0.5 });
    // Liquid soap dispenser beside each sink
    gb.restroomExtras.push({ kind: 'soap', x: r.x1 - 0.05, y: y + 1.12, z: mz + 0.34, yaw: -Math.PI * 0.5 });
  }
  gb.addCol(vx0, vz0, vx1, vz1, y, y + 0.9);

  // Wall automatic hand dryer, paper towel dispenser box, and stainless pedal trash bin
  gb.restroomExtras.push(
    { kind: 'dryer', x: r.x1 - 0.05, y: y + 1.16, z: vz1 + 0.38, yaw: -Math.PI * 0.5 },
    { kind: 'towel', x: r.x1 - 0.05, y: y + 1.38, z: vz1 + 0.82, yaw: -Math.PI * 0.5 },
    { kind: 'bin', x: r.x1 - 0.24, y, z: vz1 + 0.6, yaw: 0 },
  );
}

function buildOfficeRoom(gb: GeometryBuilder, r: RoomInfo, y: number, isDirector: boolean): void {
  addRoomCommonFixtures(gb, r, y, { accentWall: isDirector, projector: false, ac: true, blinds: false });
  const zc = (r.z0 + r.z1) / 2;
  const outer = r.x0 < 0 ? r.x0 : r.x1;
  const s = r.x0 < 0 ? 1 : -1;
  const acc = isDirector ? 'chairNavy' : r.id % 2 ? 'chairB' : 'chairG';
  const x = outer + s * 1.35;

  // Main desk
  gb.box(x, y + 0.73, zc - 0.9, x + s * 0.78, y + 0.78, zc + 0.9, 'desk');
  gb.box(x + s * 0.04, y, zc - 0.88, x + s * 0.74, y + 0.73, zc - 0.84, 'white');
  gb.box(x + s * 0.04, y, zc + 0.84, x + s * 0.74, y + 0.73, zc + 0.88, 'white');
  gb.box(x + s * 0.74, y + 0.15, zc - 0.88, x + s * 0.78, y + 0.73, zc + 0.88, 'white');
  addPcWorkstation(gb, {
    id: `room-${r.id}-office`,
    label: isDirector ? 'Direktor xonasi kompyuteri' : `${r.id}-xona Ma'muriyat kompyuteri`,
    deskTopY: y + 0.78,
    floorY: y,
    sx: x + s * 0.54,
    sz: zc,
    nx: -s,
    nz: 0,
    screenW: 0.5,
    screenH: 0.3,
    withTower: true,
  });

  // Grounded executive 5-star swivel chair
  addSwivelChair(gb, x - s * 0.42, y, zc, s, 0, acc, { executive: isDirector, armrests: true });

  // Bookcase & wall emblem
  gb.box(outer + s * 0.04, y, r.z0 + 0.15, outer + s * 0.48, y + 2.1, r.z0 + 1.6, { d: 'desk', px: 'bookshelf', nx: 'bookshelf' });

  if (isDirector) {
    // Visitor conference table extension + grounded visitor chairs + sculpted 3D draped Uzbekistan flag
    const mx = x + s * 1.45;
    addGroundedTable(gb, mx - 0.5, y, zc - 0.75, mx + 0.5, zc + 0.75, 0.76, 'desk', 'metal');
    [zc - 0.45, zc + 0.45].forEach((cz) => {
      addStudentChair(gb, mx + s * 0.78, y, cz, -s, 0, 'chairNavy');
    });
    const fx = outer + s * 0.55;
    gb.indoorFlags.push({ x: fx, y, z: r.z1 - 0.55, mat: 'flagUz', yaw: s > 0 ? Math.PI * 0.35 : -Math.PI * 0.35 });
  }
  gb.roomBins.push({ id: `bin-room-${r.id}`, x: x + s * 0.35, y, z: zc - 1.25, yaw: 0 });
}

function buildStoreRoom(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  for (let i = 0; i < 3; i++) {
    const z = r.z0 + 0.3 + i * 1.35;
    gb.box(r.x0 + 0.1, y, z, r.x0 + 0.55, y + 2.0, z + 1.1, 'desk');
    gb.box(r.x1 - 0.55, y, z, r.x1 - 0.1, y + 2.0, z + 1.1, 'desk');
  }
  gb.lampAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, y);
}

export function populateRoomInterior(gb: GeometryBuilder, r: RoomInfo, y: number): void {
  switch (r.kind) {
    case 'informatics':
      if (r.id === 206) buildInformatics206(gb, r, y);
      else buildInformatics45(gb, r, y);
      break;
    case 'chemistry':
    case 'physics':
    case 'biology':
      buildScienceLab(gb, r, y, r.kind);
      break;
    case 'robotics':
      buildRoboticsLab(gb, r, y);
      break;
    case 'ielts':
      buildIeltsRoom(gb, r, y);
      break;
    case 'library':
      buildLibrary(gb, r, y);
      break;
    case 'medical':
      buildMedicalRoom(gb, r, y);
      break;
    case 'psychologist':
      buildPsychologistRoom(gb, r, y);
      break;
    case 'teachers':
      buildTeachersRoom(gb, r, y);
      break;
    case 'server':
      buildServerRoom(gb, r, y);
      break;
    case 'toiletBoys':
      buildRestroom(gb, r, y, true);
      break;
    case 'toiletGirls':
      buildRestroom(gb, r, y, false);
      break;
    case 'director':
      buildOfficeRoom(gb, r, y, true);
      break;
    case 'office':
      buildOfficeRoom(gb, r, y, false);
      break;
    case 'store':
      buildStoreRoom(gb, r, y);
      break;
    case 'guard':
      buildGuardRoom(gb, r, y);
      break;
    default:
      buildModernClassroom(gb, r, y);
      break;
  }
}
