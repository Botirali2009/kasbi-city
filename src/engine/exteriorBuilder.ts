import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng, L1, ROOF_Y } from './constants';
import { GeometryBuilder } from './geometryBuilder';

import type { QualityPreset } from '../types/scene';

export interface AnimatedFlag {
  geometry: THREE.PlaneGeometry;
  basePositions: Float32Array;
  phase: number;
}

export interface TreeCellRecord {
  group: THREE.Group;
  box: THREE.Box3;
}

export interface ExteriorExtras {
  flags: AnimatedFlag[];
  treeCells: TreeCellRecord[];
  updateWind: (elapsed: number, quality: QualityPreset) => void;
  disposables: Array<{ dispose: () => void }>;
}

function addFence(gb: GeometryBuilder, ax: 'x' | 'z', c: number, a0: number, a1: number): void {
  const n = Math.round((a1 - a0) / 3);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    if (ax === 'x') gb.box(a - 0.055, 0, c - 0.055, a + 0.055, 1.95, c + 0.055, 'metal');
    else gb.box(c - 0.055, 0, a - 0.055, c + 0.055, 1.95, a + 0.055, 'metal');
  }
  [0.35, 1.1, 1.8].forEach((y) => {
    if (ax === 'x') gb.box(a0, y, c - 0.025, a1, y + 0.05, c + 0.025, 'metal');
    else gb.box(c - 0.025, y, a0, c + 0.025, y + 0.05, a1, 'metal');
  });
  // Vertical fence pickets between posts (batched cleanly)
  const picketCount = Math.round((a1 - a0) / 0.45);
  for (let i = 0; i < picketCount; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / picketCount;
    if (ax === 'x') gb.box(a - 0.012, 0.35, c - 0.012, a + 0.012, 1.85, c + 0.012, 'metal');
    else gb.box(c - 0.012, 0.35, a - 0.012, c + 0.012, 1.85, a + 0.012, 'metal');
  }
  if (ax === 'x') gb.addCol(a0, c - 0.1, a1, c + 0.1, 0, 3);
  else gb.addCol(c - 0.1, a0, c + 0.1, a1, 0, 3);
}

/**
 * Adds exterior architectural details to the batched GeometryBuilder:
 * - Facade pilasters, rain gutters & downspouts, exterior AC units, official plaques & emblem
 * - Rooftop solar panel arrays on the south slope
 * - Courtyard paving, red tile center walkway & white formation lines
 * - Main gate with "YANGI O'ZBEKISTON MAKTAB OSTONASIDAN BOSHLANADI" beam
 * - Football pitch with green mesh cage fence, floodlights, goals, and banners
 */
export function buildExteriorStatic(gb: GeometryBuilder): void {
  // --- Ground plane & exterior exclusion zones ---
  gb.box(-320, -1, -320, 320, 0, 320, { py: 'grass', d: null });
  gb.excl.push(
    [-35, -10, 35, 11],          // Main academic building (A1-A3)
    [-41, -7.5, -32, 7.5],       // West 2-story connecting bridge (YC) + side entries
    [32, -7.5, 41, 7.5],         // East connecting bridge (YD) + side entries
    [-68.8, -37.8, -38, 12],     // North-South Left Block (C1/C2: Canteen, Assembly, Library, Robotics, Long IT)
    [38, -36.8, 68.2, 12],       // North-South Right Block (D: Sports Complex + north exit stairs)
    [-9, -28, 9, -6],            // Rear administrative wing (B)
    [-24, -59, 0, -44],          // Rear walkable restroom building (O-WC)
    [20, -133, 99, -61],         // Large north-south natural-grass stadium + track + west bleachers (F2)
    [13.0, 7.0, 22.5, 11.6],     // Clear exit corridor for smooth East Accessibility Ramp
    [5.8, 46.2, 10.2, 50.4],     // Security guardhouse zone beside main entrance gate
    [17.2, 23.6, 23.2, 26.8],    // Bicycle parking rack zone
  );

  // --- Architectural facade pilasters & rain downspouts (front south facade) ---
  [-32.85, -26.25, -19.5, -12.75, -6.12, 6.12, 12.75, 19.5, 26.25, 32.85].forEach((px) => {
    gb.box(px - 0.18, 0.72, 7.5, px + 0.18, ROOF_Y, 7.64, 'plaster');
  });
  // Dark vertical rain downspouts matching carousel-1_e5902d4b.jpg
  [-26.5, -12.5, 12.5, 26.5].forEach((dx) => {
    gb.box(dx - 0.06, 0.35, 7.62, dx + 0.06, ROOF_Y + 0.45, 7.74, 'metal');
    gb.box(dx - 0.08, 0.25, 7.62, dx + 0.08, 0.38, 7.88, 'metal'); // spout shoe
  });
  // Continuous eaves rain gutter along front & back cornice
  gb.box(-33.42, ROOF_Y + 0.38, 7.85, 33.42, ROOF_Y + 0.52, 7.98, 'metal');
  gb.box(-33.42, ROOF_Y + 0.38, -7.98, 33.42, ROOF_Y + 0.52, -7.85, 'metal');

  // Split AC outdoor unit specifically on the left terracotta bay below 3rd-floor window (exact match to Photo 1!)
  {
    const ax = -9.45;
    const ay = 7.45;
    const az = 7.75;
    gb.box(ax - 0.42, ay, 7.5, ax + 0.42, ay + 0.56, az + 0.15, 'white');
    gb.box(ax - 0.36, ay + 0.08, az + 0.15, ax + 0.12, ay + 0.48, az + 0.17, 'metal');
  }

  // Authentic front facade banners mounted on the 2nd-floor sill of the two orange bays (Photo 1 & about.jpg!)
  gb.picX('facadeBannerL', 7.55, -12.35, -7.25, 4.18, 4.78, 1, 0.02);
  gb.picX('facadeBannerR', 7.55, 7.25, 12.35, 4.18, 4.78, 1, 0.02);

  // Central blue glass facade octagonal Agency emblem + entrance plaques (Photo 1)
  gb.picX('emblem', 7.52, -1.05, 1.05, 8.05, 10.15, 1, 0.06);
  gb.picX('plaqueUz', 7.51, -2.28, -1.64, L1 + 1.15, L1 + 2.05, 1, 0.04);
  gb.picX('plaqueEn', 7.51, 1.64, 2.28, L1 + 1.15, L1 + 2.05, 1, 0.04);

  // --- Rooftop solar panel arrays along south-facing hip slope (carousel-2_e8ff6aca.jpg) ---
  const addSolarStrip = (x0: number, x1: number) => {
    const zBot = 7.45;
    const zTop = 3.65;
    const yBot = ROOF_Y + 0.88;
    const yTop = ROOF_Y + 2.18;
    const ny = 0.945;
    const nz = 0.327;
    gb.quad(
      'solar',
      [x0, yBot, zBot],
      [x1, yBot, zBot],
      [x1, yTop, zTop],
      [x0, yTop, zTop],
      0,
      ny,
      nz,
      [0, 0],
      [(x1 - x0) / 1.4, 0],
      [(x1 - x0) / 1.4, 2.2],
      [0, 2.2],
    );
    // Support aluminum rail frame
    gb.box(x0, yBot - 0.08, zBot - 0.08, x1, yBot, zBot + 0.05, 'rail');
  };
  addSolarStrip(-27.5, -7.2);
  addSolarStrip(7.2, 27.5);

  // --- Courtyard paving ("bruschatka"), non-overlapping exact grid slabs (ZERO Z-fighting!) ---
  gb.pave(-30, 7.5, 30, 24);
  gb.pave(-5, 24, 5, 50.0);
  gb.pave(-70.5, 10.6, -30, 13.6);
  gb.pave(30, 10.6, 69.1, 13.6);
  gb.pave(-2.5, -42, 2.5, -25.8);
  gb.pave(-70.5, -45, 70.0, -42);
  gb.pave(-70.5, -42, -67.5, 10.6);
  gb.pave(66.9, -42, 69.1, 10.6);
  // Connecting aprons to Rear Restroom (2cm clear of south plinth), Gym north back exit, and Stadium
  gb.pave(-22, -46.98, -2, -45.0);
  gb.pave(51.4, -42, 54.6, -35.0);
  gb.pave(57, -64, 65, -45);
  gb.pave(18.5, -122, 22.0, -45);

  // Crisp white painted parade/lineup formation grid on clean grey wave pavers (cleanly raised above 0.06 paving -> zero Z-fighting!)
  [-6.8, -3.4, 3.4, 6.8].forEach((lx) => {
    gb.quad('whiteLine', [lx - 0.055, 0.095, 23.6], [lx + 0.055, 0.095, 23.6], [lx + 0.055, 0.095, 15.3], [lx - 0.055, 0.095, 15.3], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
  });
  [21.6, 23.5].forEach((lz) => {
    gb.quad('whiteLine', [-8.8, 0.095, lz + 0.055], [8.8, 0.095, lz + 0.055], [8.8, 0.095, lz - 0.055], [-8.8, 0.095, lz - 0.055], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
  });

  // Bright blue outdoor trash bins flanking front porch & east ramp exit + left fire-safety red "QUM" sand box (Photo 1!)
  [[-15.2, 11.4], [21.7, 11.4]].forEach(([bx, bz]) => {
    gb.box(bx - 0.22, 0.07, bz - 0.22, bx + 0.22, 0.68, bz + 0.22, 'binBlue');
    gb.box(bx - 0.24, 0.65, bz - 0.24, bx + 0.24, 0.72, bz + 0.24, 'binBlue');
    gb.addCol(bx - 0.24, bz - 0.24, bx + 0.24, bz + 0.24, 0, 0.8);
  });
  // Left corner red fire-safety "QUM" sand box + white water barrel + wooden bench (Photo 1)
  gb.box(-18.6, 0.07, 9.1, -17.4, 0.72, 9.85, 'fireRed');
  gb.box(-18.55, 0.72, 9.15, -17.45, 0.78, 9.8, 'metal');
  gb.box(-17.1, 0.07, 9.15, -16.5, 0.86, 9.75, 'white'); // white fire barrel
  gb.box(-16.1, 0.42, 9.45, -14.7, 0.48, 9.9, 'wood');   // small wooden bench
  gb.box(-16.0, 0.07, 9.5, -15.92, 0.42, 9.85, 'metal');
  gb.box(-14.88, 0.07, 9.5, -14.8, 0.42, 9.85, 'metal');
  gb.addCol(-18.6, 9.1, -16.4, 9.9, 0, 0.9);

  // Asphalt street + short north entrance apron (south side now belongs cleanly to Stage 11 Kasbi bog'i!)
  gb.box(-320, 0, 53, 320, 0.06, 61, { py: 'asphalt', d: 'asphalt', ny: null });
  gb.box(-5.4, 0.01, 50.02, 5.4, 0.065, 53.05, { py: 'asphalt', d: 'asphalt', ny: null });
  gb.excl.push([-9.0, 50, 9.0, 62]);

  // --- Perimeter metal fence & iconic main entrance gate (Photos 2 & 5!) ---
  addFence(gb, 'x', 50, -84, -5.7);
  addFence(gb, 'x', 50, 5.7, 108);
  addFence(gb, 'x', -134, -84, 108);
  addFence(gb, 'z', -84, -134, 50);
  addFence(gb, 'z', 108, -134, 50);

  // Dark steel gate columns supporting the white overhead sign beam (Photo 2!)
  [-5.55, 5.25].forEach((gx) => {
    gb.box(gx, 0, 49.82, gx + 0.3, 3.25, 50.18, 'metal');
    gb.box(gx - 0.06, 0, 49.76, gx + 0.36, 0.32, 50.24, 'plinth');
    gb.addCol(gx, 49.78, gx + 0.32, 50.22, 0, 4);
  });

  // White overhead sign beam: "YANGI O'ZBEKISTON MAKTAB OSTONASIDAN BOSHLANADI" (Photo 2)
  gb.box(-5.65, 3.18, 49.76, 5.65, 4.08, 50.24, 'white');
  gb.picX('gateSign', 50.24, -5.52, 5.52, 3.22, 4.04, 1, 0.012);
  gb.picX('gateSign', 49.76, -5.52, 5.52, 3.22, 4.04, -1, 0.012);

  // Decorative black wrought-iron double gate leaves (open wide in center so user walks straight through, with CCTV warning plaque on right leaf — Photo 2!)
  [-5.25, 3.1].forEach((gx0, idx) => {
    const gx1 = idx === 0 ? -3.1 : 5.25;
    gb.box(gx0, 0.14, 49.94, gx1, 0.22, 50.06, 'metal');
    gb.box(gx0, 1.25, 49.94, gx1, 1.32, 50.06, 'metal');
    gb.box(gx0, 2.38, 49.94, gx1, 2.46, 50.06, 'metal');
    for (let px = gx0 + 0.18; px < gx1 - 0.08; px += 0.24) {
      gb.box(px - 0.018, 0.18, 49.97, px + 0.018, 2.44, 50.03, 'metal');
    }
    gb.addCol(gx0, 49.9, gx1, 50.1, 0, 2.5);
  });
  // White/red "DIQQAT! HUDUD KAMERA NAZORATI OSTIDA" warning plaque mounted on right gate leaf (Photo 2!)
  gb.picX('cameraWarn', 50.06, 3.45, 4.45, 1.48, 2.22, 1, 0.015);
  gb.picX('cameraWarn', 49.94, 3.45, 4.45, 1.48, 2.22, -1, 0.015);

  // Two classic black globe-top street lamps flanking the main entrance gate (Photos 2 & 5!)
  [-6.25, 6.25].forEach((lx) => {
    gb.box(lx - 0.07, 0, 51.35, lx + 0.07, 2.75, 51.49, 'metal');
    gb.box(lx - 0.18, 2.75, 51.24, lx + 0.18, 3.12, 51.6, 'lampWarm');
    gb.addCol(lx - 0.1, 51.3, lx + 0.1, 51.55, 0, 3.2);
  });

  // --- Curbed flowerbeds & hedges ---
  [
    [-29, 15.5, -13, 23],
    [13, 15.5, 29, 23],
  ].forEach(([a, b, c, d]) => {
    gb.box(a, 0, b, c, 0.32, d, { d: 'concrete', py: 'flowers' });
    gb.addCol(a, b, c, d, 0, 0.6);
  });

  [
    [-6.3, 25, -5.6, 35],
    [-6.3, 38.5, -5.6, 49],
    [5.6, 25, 6.3, 35],
    [5.6, 38.5, 6.3, 49],
  ].forEach(([a, b, c, d]) => {
    gb.box(a, 0, b, c, 0.75, d, 'hedge');
    gb.addCol(a, b, c, d, 0, 0.9);
  });

  [
    [-30.6, 13.2, -12, 13.8],
    [12, 13.2, 30.6, 13.8],
  ].forEach(([a, b, c, d]) => {
    gb.box(a, 0, b, c, 0.6, d, 'hedge');
    gb.addCol(a, b, c, d, 0, 0.8);
  });

  // Courtyard slatted park benches are now built as realistic sculpted InstancedMeshes in src/world/streetAndYard.ts

  // --- Courtyard lamp posts ---
  const lampCoords: Array<[number, number]> = [
    [-5.5, 25.5], [5.5, 25.5],
    [-5.5, 36.5], [5.5, 36.5],
    [-5.5, 47.0], [5.5, 47.0],
    [-14.5, 23.6], [14.5, 23.6],
    [-28.0, 23.6], [28.0, 23.6],
  ];
  lampCoords.forEach(([lx, lz]) => {
    gb.box(lx - 0.14, 0, lz - 0.14, lx + 0.14, 0.38, lz + 0.14, 'metal');
    gb.box(lx - 0.055, 0.38, lz - 0.055, lx + 0.055, 3.65, lz + 0.055, 'metal');
    gb.box(lx - 0.18, 3.65, lz - 0.18, lx + 0.18, 3.74, lz + 0.18, 'metal');
    gb.box(lx - 0.16, 3.74, lz - 0.16, lx + 0.16, 4.12, lz + 0.16, 'lampWarm');
    gb.box(lx - 0.2, 4.12, lz - 0.2, lx + 0.2, 4.19, lz + 0.2, 'metal');
    gb.addCol(lx - 0.16, lz - 0.16, lx + 0.16, lz + 0.16, 0, 4.2);
  });

  // --- Mini Artificial-Turf Football Pitch with Green Mesh Cage (east-northeast of Sports Hall, matches satellite photo) ---
  const FX0 = 70;
  const FX1 = 102;
  const FZ0 = -58;
  const FZ1 = -20;
  gb.quad('field', [FX0, 0.105, FZ1], [FX1, 0.105, FZ1], [FX1, 0.105, FZ0], [FX0, 0.105, FZ0], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
  gb.excl.push([68, -60, 106, -18]);

  // White metal goals + goal nets
  [FZ0 + 1, FZ1 - 1].forEach((gz) => {
    const dir = gz < -39 ? -1 : 1;
    const midX = (FX0 + FX1) / 2; // 86
    gb.box(midX - 2.6, 0, gz - 0.06, midX - 2.48, 2.25, gz + 0.06, 'white');
    gb.box(midX + 2.48, 0, gz - 0.06, midX + 2.6, 2.25, gz + 0.06, 'white');
    gb.box(midX - 2.6, 2.14, gz - 0.06, midX + 2.6, 2.26, gz + 0.06, 'white');
    const gBack = gz + dir * 1.1;
    gb.box(midX - 2.58, 0, gBack - 0.04, midX - 2.5, 2.2, gBack + 0.04, 'white');
    gb.box(midX + 2.5, 0, gBack - 0.04, midX + 2.58, 2.2, gBack + 0.04, 'white');
    gb.quad('net', [midX - 2.54, 0.08, gBack], [midX + 2.54, 0.08, gBack], [midX + 2.54, 2.2, gBack], [midX - 2.54, 2.2, gBack], 0, 0, -dir, [0, 0], [10, 0], [10, 4], [0, 4]);
  });

  // Tall green metal mesh cage fence around mini pitch (entrance gap on west side at z = -43.5)
  const FH_CAGE = 4.6;
  const cageSideZ = (x: number, z0: number, z1: number, gapCenter?: number) => {
    const posts = Math.round((z1 - z0) / 4);
    for (let i = 0; i <= posts; i++) {
      const z = z0 + ((z1 - z0) * i) / posts;
      if (gapCenter !== undefined && Math.abs(z - gapCenter) < 1.8) continue;
      gb.box(x - 0.06, 0, z - 0.06, x + 0.06, FH_CAGE, z + 0.06, 'greenMetal');
    }
    const addMeshSeg = (za: number, zb: number) => {
      if (zb - za < 0.2) return;
      gb.quad('pitchMesh', [x, 0.08, za], [x, 0.08, zb], [x, FH_CAGE, zb], [x, FH_CAGE, za], 1, 0, 0, [0, 0], [(zb - za) / 4, 0], [(zb - za) / 4, 1.2], [0, 1.2]);
      gb.box(x - 0.04, FH_CAGE - 0.08, za, x + 0.04, FH_CAGE, zb, 'greenMetal');
      gb.box(x - 0.04, FH_CAGE * 0.5, za, x + 0.04, FH_CAGE * 0.5 + 0.06, zb, 'greenMetal');
      gb.addCol(x - 0.12, za, x + 0.12, zb, 0, FH_CAGE);
    };
    if (gapCenter !== undefined) {
      addMeshSeg(z0, gapCenter - 2.0);
      addMeshSeg(gapCenter + 2.0, z1);
    } else {
      addMeshSeg(z0, z1);
    }
  };
  const cageSideX = (z: number, x0: number, x1: number) => {
    const posts = Math.round((x1 - x0) / 4);
    for (let i = 0; i <= posts; i++) {
      const x = x0 + ((x1 - x0) * i) / posts;
      gb.box(x - 0.06, 0, z - 0.06, x + 0.06, FH_CAGE, z + 0.06, 'greenMetal');
    }
    gb.quad('pitchMesh', [x0, 0.08, z], [x1, 0.08, z], [x1, FH_CAGE, z], [x0, FH_CAGE, z], 0, 0, 1, [0, 0], [(x1 - x0) / 4, 0], [(x1 - x0) / 4, 1.2], [0, 1.2]);
    gb.box(x0, FH_CAGE - 0.08, z - 0.04, x1, FH_CAGE, z + 0.04, 'greenMetal');
    gb.box(x0, FH_CAGE * 0.5, z - 0.04, x1, FH_CAGE * 0.5 + 0.06, z + 0.04, 'greenMetal');
    gb.addCol(x0, z - 0.12, x1, z + 0.12, 0, FH_CAGE);
  };

  cageSideZ(FX0 - 0.4, FZ0 - 0.4, FZ1 + 0.4, -43.5);
  cageSideZ(FX1 + 0.4, FZ0 - 0.4, FZ1 + 0.4);
  cageSideX(FZ0 - 0.4, FX0 - 0.4, FX1 + 0.4);
  cageSideX(FZ1 + 0.4, FX0 - 0.4, FX1 + 0.4);

  // Double-head LED floodlight masts on mini pitch cage posts
  [
    [FX0 - 0.4, -50], [FX0 - 0.4, -28],
    [FX1 + 0.4, -50], [FX1 + 0.4, -28],
  ].forEach(([fx, fz]) => {
    gb.box(fx - 0.05, FH_CAGE, fz - 0.05, fx + 0.05, FH_CAGE + 1.4, fz + 0.05, 'greenMetal');
    gb.box(fx - 0.1, FH_CAGE + 1.32, fz - 0.55, fx + 0.1, FH_CAGE + 1.44, fz + 0.55, 'metal');
    gb.box(fx - 0.14, FH_CAGE + 1.36, fz - 0.48, fx + 0.14, FH_CAGE + 1.62, fz - 0.12, { d: 'metal', px: 'lamp', nx: 'lamp' });
    gb.box(fx - 0.14, FH_CAGE + 1.36, fz + 0.12, fx + 0.14, FH_CAGE + 1.62, fz + 0.48, { d: 'metal', px: 'lamp', nx: 'lamp' });
  });

  // Banners on the far east pitch fence (Agentlik banner + Uzbek flag)
  gb.picZ('stadiumBanner', FX1 + 0.25, -42.5, -35.5, 2.2, 4.1, -1, 0.02);
  gb.picZ('flagUzH', FX1 + 0.25, -41.0, -37.0, 4.7, 6.2, -1, 0.02);

  // --- Large North-South Natural-Grass Stadium with Red Athletics Track & Covered West Bleachers (F2, real Google Maps position!) ---
  {
    const TX0 = 26;
    const TX1 = 96;
    const TZ0 = -132;
    const TZ1 = -64;

    // Surrounding red athletics running track (70m wide x 68m long, solidly separated above y=0 ground -> ZERO Z-fighting!)
    gb.quad(
      'trackRed',
      [TX0, 0.085, TZ1],
      [TX1, 0.085, TZ1],
      [TX1, 0.085, TZ0],
      [TX0, 0.085, TZ0],
      0,
      1,
      0,
      [0, 0],
      [14, 0],
      [14, 14],
      [0, 14],
    );

    // Crisp white vertical lane markings along west & east running straightaways (cleanly separated at y=0.11)
    [27.2, 28.6, 30.0, 31.4, 90.6, 92.0, 93.4, 94.8].forEach((lx) => {
      gb.quad('whiteLine', [lx - 0.04, 0.11, TZ1 - 4], [lx + 0.04, 0.11, TZ1 - 4], [lx + 0.04, 0.11, TZ0 + 4], [lx - 0.04, 0.11, TZ0 + 4], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);
    });
    // Start / finish line across west sprint straightaway
    gb.quad('whiteLine', [26.8, 0.114, -97.92], [32.2, 0.114, -97.92], [32.2, 0.114, -98.08], [26.8, 0.114, -98.08], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1]);

    // Natural mowed grass football field oriented North-South (solidly raised at y=0.132 above red track -> ZERO distant flicker!)
    const PX0 = 34;
    const PX1 = 88;
    const PZ0 = -124;
    const PZ1 = -72;
    gb.quad(
      'naturalField',
      [PX0, 0.132, PZ1],
      [PX1, 0.132, PZ1],
      [PX1, 0.132, PZ0],
      [PX0, 0.132, PZ0],
      0,
      1,
      0,
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
    );

    // Full-size regulation white goals (7.3m wide x 2.44m tall) at NORTH & SOUTH pitch ends
    const gMidX = (PX0 + PX1) / 2; // 61
    const gHalf = 3.65;
    [
      { z: PZ0 + 0.6, dir: -1 },
      { z: PZ1 - 0.6, dir: 1 },
    ].forEach(({ z, dir }) => {
      gb.box(gMidX - gHalf - 0.06, 0.07, z - 0.06, gMidX - gHalf + 0.06, 2.52, z + 0.06, 'white');
      gb.box(gMidX + gHalf - 0.06, 0.07, z - 0.06, gMidX + gHalf + 0.06, 2.52, z + 0.06, 'white');
      gb.box(gMidX - gHalf - 0.06, 2.42, z - 0.06, gMidX + gHalf + 0.06, 2.54, z + 0.06, 'white');
      const bz = z + dir * 1.8;
      gb.box(gMidX - gHalf - 0.04, 0.07, bz - 0.04, gMidX - gHalf + 0.04, 2.46, bz + 0.04, 'white');
      gb.box(gMidX + gHalf - 0.04, 0.07, bz - 0.04, gMidX + gHalf + 0.04, 2.46, bz + 0.04, 'white');
      gb.box(gMidX - gHalf - 0.04, 2.44, Math.min(z, bz), gMidX - gHalf + 0.04, 2.52, Math.max(z, bz), 'white');
      gb.box(gMidX + gHalf - 0.04, 2.44, Math.min(z, bz), gMidX + gHalf + 0.04, 2.52, Math.max(z, bz), 'white');
      // Back & side goal nets
      gb.quad('net', [gMidX - gHalf, 0.08, bz], [gMidX + gHalf, 0.08, bz], [gMidX + gHalf, 2.46, bz], [gMidX - gHalf, 2.46, bz], 0, 0, -dir, [0, 0], [12, 0], [12, 4], [0, 4]);
      gb.quad('net', [gMidX - gHalf, 0.08, z], [gMidX - gHalf, 0.08, bz], [gMidX - gHalf, 2.46, bz], [gMidX - gHalf, 2.46, z], 1, 0, 0, [0, 0], [4, 0], [4, 4], [0, 4]);
      gb.quad('net', [gMidX + gHalf, 0.08, z], [gMidX + gHalf, 0.08, bz], [gMidX + gHalf, 2.46, bz], [gMidX + gHalf, 2.46, z], -1, 0, 0, [0, 0], [4, 0], [4, 4], [0, 4]);
    });

    // Corner flags
    [
      [PX0 + 0.15, PZ0 + 0.15],
      [PX1 - 0.15, PZ0 + 0.15],
      [PX0 + 0.15, PZ1 - 0.15],
      [PX1 - 0.15, PZ1 - 0.15],
    ].forEach(([cx, cz]) => {
      gb.box(cx - 0.02, 0.07, cz - 0.02, cx + 0.02, 1.55, cz + 0.02, 'white');
      gb.box(cx + 0.02, 1.25, cz - 0.01, cx + 0.36, 1.52, cz + 0.01, 'terracotta');
    });

    // Low perimeter track guardrail (open on south entrance & central west bleacher opening)
    const addTrackRail = (ax: 'x' | 'z', c: number, a0: number, a1: number) => {
      const n = Math.round((a1 - a0) / 4);
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        if (ax === 'x') gb.box(a - 0.04, 0, c - 0.04, a + 0.04, 1.05, c + 0.04, 'rail');
        else gb.box(c - 0.04, 0, a - 0.04, c + 0.04, 1.05, a + 0.04, 'rail');
      }
      if (ax === 'x') {
        gb.box(a0, 0.96, c - 0.03, a1, 1.04, c + 0.03, 'rail');
        gb.box(a0, 0.52, c - 0.02, a1, 0.57, c + 0.02, 'rail');
      } else {
        gb.box(c - 0.03, 0.96, a0, c + 0.03, 1.04, a1, 'rail');
        gb.box(c - 0.02, 0.52, a0, c + 0.02, 0.57, a1, 'rail');
      }
    };
    addTrackRail('x', TZ0 - 0.3, TX0 - 0.3, TX1 + 0.3);
    addTrackRail('z', TX1 + 0.3, TZ0 - 0.3, TZ1 + 0.3);

    // Covered Spectator Bleachers along the WEST sideline overlooking the North-South stadium
    [
      [-122, -101],
      [-95, -74],
    ].forEach(([bz0, bz1]) => {
      // 3 stepped concrete tiers rising westward away from the pitch (x = 25.4 -> 22.7)
      gb.box(24.5, 0.05, bz0, 25.4, 0.45, bz1, 'concrete');
      gb.box(23.6, 0.05, bz0, 24.5, 0.9, bz1, 'concrete');
      gb.box(22.7, 0.05, bz0, 23.6, 1.35, bz1, 'concrete');
      // Warm timber seating slats on each tier
      gb.box(24.75, 0.45, bz0 + 0.2, 25.32, 0.52, bz1 - 0.2, 'wood');
      gb.box(23.85, 0.9, bz0 + 0.2, 24.42, 0.97, bz1 - 0.2, 'wood');
      gb.box(22.95, 1.35, bz0 + 0.2, 23.52, 1.42, bz1 - 0.2, 'wood');
      // Back concrete safety wall behind top tier
      gb.box(22.55, 0.05, bz0, 22.72, 2.05, bz1, 'concrete');
      // Canopy columns & architectural cantilevered shade roof
      const cols = 5;
      for (let i = 0; i <= cols; i++) {
        const cz = bz0 + ((bz1 - bz0) * i) / cols;
        gb.box(22.55, 1.35, cz - 0.08, 22.72, 3.65, cz + 0.08, 'metal');
        gb.box(22.45, 3.55, cz - 0.06, 25.65, 3.7, cz + 0.06, 'metal');
      }
      gb.box(22.4, 3.68, bz0 - 0.2, 25.7, 3.82, bz1 + 0.2, { d: 'metal', py: 'cladding', ny: 'wood' });
      gb.addCol(22.55, bz0, 25.4, bz1, 0, 2.5);
    });

    // 4 Tall Stadium Floodlight Towers at track corners
    [
      [TX0 - 0.8, TZ0 - 0.8],
      [TX1 + 0.8, TZ0 - 0.8],
      [TX0 - 0.8, TZ1 + 0.8],
      [TX1 + 0.8, TZ1 + 0.8],
    ].forEach(([fx, fz]) => {
      gb.box(fx - 0.28, 0, fz - 0.28, fx + 0.28, 0.6, fz + 0.28, 'concrete');
      gb.box(fx - 0.12, 0.6, fz - 0.12, fx + 0.12, 11.4, fz + 0.12, 'metal');
      gb.box(fx - 0.2, 11.2, fz - 0.9, fx + 0.2, 11.4, fz + 0.9, 'metal');
      gb.box(fx - 0.22, 11.35, fz - 0.8, fx + 0.22, 11.95, fz + 0.8, { d: 'metal', px: 'lamp', nx: 'lamp' });
      gb.addCol(fx - 0.3, fz - 0.3, fx + 0.3, fz + 0.3, 0, 4);
    });
  }
}

/**
 * Adds curved/instanced/dynamic exterior elements directly to the Three.js scene:
 * - Iconic round curved white canopy with 4 cylindrical columns, underside LED spots, and 3D-feel royal blue lettering
 * - Shaded curved bench canopies
 * - Two waving outdoor flagpoles (Uzbekistan + School)
 * - Multi-part composite instanced trees with authentic whitewashed lower trunks
 * - Potted indoor/entrance plants and gym hoops/balls
 */
export function buildExteriorDynamic(
  scene: THREE.Scene,
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  anisotropy: number,
): ExteriorExtras {
  const disposables: Array<{ dispose: () => void }> = [];
  const flags: AnimatedFlag[] = [];
  const treeCells: TreeCellRecord[] = [];
  const rnd = createRng(20261119);

  // --- 1. Iconic Round White Canopy + 4 Tall White Columns + Royal Blue Signage ---
  {
    const DZ = 8.5;
    const R = 6.0;
    const canopyGroup = new THREE.Group();

    const colGeo = new THREE.CylinderGeometry(0.27, 0.29, 7.75, 20);
    const baseGeo = new THREE.CylinderGeometry(0.36, 0.39, 0.35, 20);
    const capGeo = new THREE.CylinderGeometry(0.36, 0.28, 0.24, 20);
    disposables.push(colGeo, baseGeo, capGeo);

    [-60, -22, 22, 60].forEach((deg) => {
      const a = (deg * Math.PI) / 180;
      const x = 4.8 * Math.sin(a);
      const z = DZ + 4.8 * Math.cos(a);

      const shaft = new THREE.Mesh(colGeo, mats.white);
      shaft.position.set(x, L1 + 7.75 / 2, z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      canopyGroup.add(shaft);

      const base = new THREE.Mesh(baseGeo, mats.white);
      base.position.set(x, L1 + 0.175, z);
      base.receiveShadow = true;
      canopyGroup.add(base);

      const cap = new THREE.Mesh(capGeo, mats.white);
      cap.position.set(x, L1 + 7.63, z);
      canopyGroup.add(cap);

      gb.addCol(x - 0.32, z - 0.32, x + 0.32, z + 0.32, 0, 9);
    });

    // Curved white aluminum composite cladding drum
    const drumGeo = new THREE.CylinderGeometry(R, R, 3.25, 56, 1, true, -Math.PI / 2, Math.PI);
    const drum = new THREE.Mesh(drumGeo, mats.cladding);
    drum.position.set(0, 10.12, DZ);
    drum.castShadow = true;
    drum.receiveShadow = true;
    canopyGroup.add(drum);

    // Top & bottom molded aluminum trim rings
    const ringGeo = new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.18, 56, 1, true, -Math.PI / 2, Math.PI);
    const topRing = new THREE.Mesh(ringGeo, mats.white);
    topRing.position.set(0, 11.72, DZ);
    canopyGroup.add(topRing);
    const botRing = new THREE.Mesh(ringGeo, mats.white);
    botRing.position.set(0, 8.52, DZ);
    canopyGroup.add(botRing);

    const capT = new THREE.CircleGeometry(R + 0.14, 56, Math.PI, Math.PI);
    capT.rotateX(-Math.PI / 2);
    const capB = new THREE.CircleGeometry(R + 0.14, 56, 0, Math.PI);
    capB.rotateX(Math.PI / 2);
    const mTop = new THREE.Mesh(capT, mats.white);
    mTop.position.set(0, 11.81, DZ);
    mTop.receiveShadow = true;
    canopyGroup.add(mTop);
    const mBot = new THREE.Mesh(capB, mats.white);
    mBot.position.set(0, 8.48, DZ);
    canopyGroup.add(mBot);

    const backGeo = new THREE.BoxGeometry(2 * R + 0.28, 3.3, DZ - 7.5);
    const back = new THREE.Mesh(backGeo, mats.white);
    back.position.set(0, 10.12, (DZ + 7.5) / 2);
    back.castShadow = true;
    canopyGroup.add(back);

    // Underside recessed LED downlights on canopy soffit
    const spotGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16);
    [-42, -14, 14, 42].forEach((deg) => {
      const a = (deg * Math.PI) / 180;
      const spot = new THREE.Mesh(spotGeo, mats.lampWarm);
      spot.position.set(3.2 * Math.sin(a), 8.46, DZ + 3.2 * Math.cos(a));
      canopyGroup.add(spot);
    });

    // High-resolution 3D-extruded-look royal-blue lettering on curved canopy
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 2048;
    signCanvas.height = 448;
    const sg = signCanvas.getContext('2d')!;
    sg.clearRect(0, 0, signCanvas.width, signCanvas.height);
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';

    const drawExtrudedText = (text: string, x: number, y: number, font: string) => {
      sg.font = font;
      // Crisp 3D drop-shadow / extrusion depth
      sg.fillStyle = '#0d2666';
      for (let d = 10; d >= 1; d--) {
        sg.fillText(text, x + d * 0.7, y + d * 0.9);
      }
      // Subtle highlight bevel
      const gr = sg.createLinearGradient(0, y - 55, 0, y + 55);
      gr.addColorStop(0, '#2a63db');
      gr.addColorStop(0.5, '#1949b8');
      gr.addColorStop(1, '#12368e');
      sg.fillStyle = gr;
      sg.fillText(text, x, y);
      sg.strokeStyle = 'rgba(255,255,255,0.35)';
      sg.lineWidth = 2;
      sg.strokeText(text, x, y);
    };

    drawExtrudedText('KASBI  TUMAN', 1024, 140, '800 132px "Plus Jakarta Sans", Arial, sans-serif');
    let fs = 128;
    sg.font = `800 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
    while (sg.measureText('IXTISOSLASHTIRILGAN  MAKTABI').width > 1920 && fs > 60) {
      fs -= 4;
      sg.font = `800 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`;
    }
    drawExtrudedText('IXTISOSLASHTIRILGAN  MAKTABI', 1024, 308, `800 ${fs}px "Plus Jakarta Sans", Arial, sans-serif`);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = anisotropy;
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.28,
      metalness: 0.22,
    });
    const signGeo = new THREE.CylinderGeometry(R + 0.055, R + 0.055, 3.05, 56, 1, true, -0.36 * Math.PI, 0.72 * Math.PI);
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, 10.12, DZ);
    canopyGroup.add(signMesh);

    disposables.push(drumGeo, ringGeo, capT, capB, backGeo, spotGeo, signTex, signMat, signGeo);
    scene.add(canopyGroup);
  }

  // --- 2. Shaded Curved Bench Canopies ---
  {
    const canopyMat = new THREE.MeshStandardMaterial({
      // Smoked blue polycarbonate on a steel frame: daylight comes through.
      color: 0x6d93a8,
      roughness: 0.32,
      metalness: 0,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x3c444b, roughness: 0.5, metalness: 0.4 });
    disposables.push(canopyMat, ribMat);
    [
      [-11.4, 17.2, 1],
      [-11.4, 21.3, 1],
      [11.4, 17.2, -1],
      [11.4, 21.3, -1],
    ].forEach(([bx, bz, s]) => {
      const start = s < 0 ? 0.5 * Math.PI : 0.82 * Math.PI;
      const geo = new THREE.CylinderGeometry(1.8, 1.8, 2.3, 16, 1, true, start, 0.68 * Math.PI);
      geo.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(geo, canopyMat);
      m.position.set(bx - s * 0.9, 0.35, bz);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      disposables.push(geo);
      const ribs = [-1.13, -0.38, 0.38, 1.13].map((z) => {
        const g = new THREE.TorusGeometry(1.8, 0.024, 6, 20, 0.68 * Math.PI);
        g.rotateZ(start - Math.PI / 2);
        g.translate(0, 0, z);
        return g;
      });
      const ribGeo = mergeGeometries(ribs)!;
      ribs.forEach((g) => g.dispose());
      const frame = new THREE.Mesh(ribGeo, ribMat);
      frame.position.copy(m.position);
      frame.castShadow = true;
      scene.add(frame);
      disposables.push(ribGeo);
    });
  }

  // --- 3. Courtyard Flagpoles with Gently Waving Cloth Flags ---
  {
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.075, 8.6, 12);
    const pedGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.45, 16);
    const finialGeo = new THREE.SphereGeometry(0.11, 12, 10);
    disposables.push(poleGeo, pedGeo, finialGeo);

    [
      { x: -8.6, z: 14.4, mat: mats.flagUzH, phase: 0 },
      { x: 8.6, z: 14.4, mat: mats.stadiumBanner, phase: 1.7 },
    ].forEach(({ x, z, mat, phase }) => {
      const ped = new THREE.Mesh(pedGeo, mats.plinth);
      ped.position.set(x, 0.225, z);
      ped.castShadow = true;
      ped.receiveShadow = true;
      scene.add(ped);

      const pole = new THREE.Mesh(poleGeo, mats.rail);
      pole.position.set(x, 4.7, z);
      pole.castShadow = true;
      scene.add(pole);

      const finial = new THREE.Mesh(finialGeo, mats.gold);
      finial.position.set(x, 9.08, z);
      scene.add(finial);

      const fGeo = new THREE.PlaneGeometry(2.1, 1.1, 14, 6);
      fGeo.translate(1.05, 0, 0); // Pivot at flagpole edge
      const basePositions = new Float32Array(fGeo.attributes.position.array);
      const fMesh = new THREE.Mesh(fGeo, mat);
      fMesh.position.set(x + 0.05, 8.35, z);
      fMesh.castShadow = true;
      scene.add(fMesh);

      flags.push({ geometry: fGeo, basePositions, phase });
      disposables.push(fGeo);
      gb.addCol(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0, 4);
    });
  }

  // --- 4. Organic Multi-Species Architectural Trees (Chinor, Terak, Archa) with Alpha-Card Crowns, Wind Sway & 30x30m Grid ---
  const windUniforms = {
    uWindTime: { value: 0 },
    uWindAmp: { value: 0 },
  };
  const applyTreeWind = (mat: THREE.MeshStandardMaterial, cacheKey: string) => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime;
      shader.uniforms.uWindAmp = windUniforms.uWindAmp;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uWindAmp;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 instW = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            float phaseW = instW.x * 0.23 + instW.z * 0.19;
          #else
            float phaseW = 0.0;
          #endif
          float swayAmt = uWindAmp * max(0.0, transformed.y + 0.15);
          transformed.x += sin(uWindTime * 1.65 + phaseW + transformed.z * 1.4) * swayAmt;
          transformed.z += cos(uWindTime * 1.25 + phaseW * 1.3 + transformed.x * 1.2) * swayAmt * 0.65;`,
        );
    };
  };

  // High-detail procedural botanical leaf-cluster / evergreen-bough alpha cutout texture (512x512, transparent background)
  const createFoliageLeafTexture = (isPine: boolean): THREE.CanvasTexture => {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, size, size);
    const prng = createRng(isPine ? 9012 : 4512);

    if (!isPine) {
      // Subtle interior woody twigs peeking between leaf clusters
      g.strokeStyle = 'rgba(72, 54, 36, 0.9)';
      g.lineCap = 'round';
      for (let b = 0; b < 7; b++) {
        const ang = (b / 7) * Math.PI * 2 + (prng() - 0.5) * 0.35;
        const rEnd = 105 + prng() * 55;
        g.lineWidth = 4 + prng() * 3;
        g.beginPath();
        g.moveTo(256, 286);
        g.quadraticCurveTo(
          256 + Math.cos(ang + 0.25) * rEnd * 0.5,
          266 + Math.sin(ang + 0.25) * rEnd * 0.5,
          256 + Math.cos(ang) * rEnd,
          256 + Math.sin(ang) * rEnd,
        );
        g.stroke();
      }

      // 3 depth passes of multi-tone pointed ovate leaves: deep shaded core -> mid foliage -> sunlit highlights
      const drawLeaf = (x: number, y: number, len: number, wid: number, rot: number, fill: string, vein: string) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(-len * 0.9, 0);
        g.quadraticCurveTo(-len * 0.1, -wid, len, 0);
        g.quadraticCurveTo(-len * 0.1, wid, -len * 0.9, 0);
        g.closePath();
        g.fill();
        g.strokeStyle = vein;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(-len * 0.72, 0);
        g.lineTo(len * 0.78, 0);
        g.stroke();
        g.restore();
      };

      const passes = [
        { count: 85, maxR: 158, minL: 24, maxL: 42, lMin: 150, lMax: 185 },
        { count: 115, maxR: 204, minL: 20, maxL: 36, lMin: 182, lMax: 218 },
        { count: 75, maxR: 212, minL: 16, maxL: 30, lMin: 215, lMax: 246 },
      ];
      for (const pass of passes) {
        for (let i = 0; i < pass.count; i++) {
          const ang = prng() * Math.PI * 2;
          const dist = Math.pow(prng(), 0.58) * pass.maxR;
          const lx = 256 + Math.cos(ang) * dist;
          const ly = 256 + Math.sin(ang) * dist * 0.94;
          const len = pass.minL + prng() * (pass.maxL - pass.minL);
          const wid = len * (0.48 + prng() * 0.18);
          const lum = Math.round(pass.lMin + prng() * (pass.lMax - pass.lMin));
          const warm = Math.round((prng() - 0.35) * 14);
          const fill = `rgb(${Math.min(255, lum - 10 + warm)}, ${Math.min(255, lum + 6)}, ${Math.max(0, lum - 24)})`;
          const vein = `rgba(${Math.max(0, lum - 36)}, ${Math.max(0, lum - 20)}, ${Math.max(0, lum - 46)}, 0.45)`;
          const rot = ang + (prng() - 0.5) * 1.1;
          drawLeaf(lx, ly, len, wid, rot, fill, vein);
        }
      }
    } else {
      // Conifer (Archa) tapered triangular pine bough silhouette with feathery needle sprays
      g.strokeStyle = 'rgba(68, 48, 30, 0.92)';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(256, 486);
      g.lineTo(256, 44);
      g.stroke();

      const drawNeedleSpray = (x: number, y: number, len: number, ang: number, lum: number) => {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        g.strokeStyle = `rgb(${Math.max(0, lum - 24)}, ${Math.min(255, lum + 6)}, ${Math.max(0, lum - 18)})`;
        g.lineWidth = 4.2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(len, 0);
        g.stroke();

        g.lineWidth = 2.6;
        for (let k = 1; k <= 6; k++) {
          const px = (k / 6.2) * len;
          const nLen = (1 - k / 8.5) * (len * 0.42);
          g.beginPath();
          g.moveTo(px, 0);
          g.lineTo(px + nLen * 0.55, -nLen);
          g.moveTo(px, 0);
          g.lineTo(px + nLen * 0.55, nLen);
          g.stroke();
        }
        g.restore();
      };

      // Stack 13 overlapping conifer tiers from bottom (y=466) to tip (y=26)
      for (let tier = 0; tier < 13; tier++) {
        const frac = tier / 12; // 0 bottom -> 1 top
        const cy = 460 - frac * 424;
        const halfW = (1 - frac * 0.88) * 195 + 16;
        const sprays = Math.max(8, Math.round(28 - frac * 16));
        for (let s = 0; s < sprays; s++) {
          const t = sprays === 1 ? 0 : (s / (sprays - 1)) * 2 - 1;
          const sx = 256 + t * halfW * (0.45 + prng() * 0.42);
          const sy = cy + (prng() - 0.5) * 28 + Math.abs(t) * 18;
          const len = (24 + prng() * 24) * (1 - frac * 0.35);
          const ang = (t >= 0 ? 0.34 : Math.PI - 0.34) + (prng() - 0.5) * 0.65;
          const lum = Math.round(152 + frac * 54 + prng() * 34);
          drawNeedleSpray(sx, sy, len, ang, lum);
        }
      }
      // Crisp pine spire tip
      for (let k = 0; k < 7; k++) {
        drawNeedleSpray(256 + (prng() - 0.5) * 14, 48 + k * 8, 22, -Math.PI * 0.5 + (prng() - 0.5) * 0.6, 224);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  };

  // Builds crossed alpha-card geometry with outward spherical normals & vertical AO vertex colors
  // so 8-10 intersecting quads shade volumetrically from every camera angle with only 16-20 triangles!
  const buildCrossedCardsGeometry = (
    cards: Array<{
      w: number;
      h: number;
      x: number;
      y: number;
      z: number;
      rx: number;
      ry: number;
      rz: number;
      shade?: number;
    }>,
    centerY: number,
    aoMinY: number,
    aoMaxY: number,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const m = new THREE.Matrix4();
    const euler = new THREE.Euler();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    const baseVerts: Array<[number, number, number, number]> = [
      [-0.5, -0.5, 0, 0],
      [0.5, -0.5, 1, 0],
      [0.5, 0.5, 1, 1],
      [-0.5, 0.5, 0, 1],
    ];

    for (let c = 0; c < cards.length; c++) {
      const card = cards[c];
      euler.set(card.rx, card.ry, card.rz, 'YXZ');
      q.setFromEuler(euler);
      pos.set(card.x, card.y, card.z);
      scl.set(card.w, card.h, 1);
      m.compose(pos, q, scl);

      const baseIdx = positions.length / 3;
      const cardShade = card.shade ?? 1.0;

      for (let i = 0; i < 4; i++) {
        const [bx, by, u, uv] = baseVerts[i];
        v.set(bx, by, 0).applyMatrix4(m);
        positions.push(v.x, v.y, v.z);
        uvs.push(u, uv);

        // Outward volumetric normal (biased slightly upward for natural sky-dome lighting)
        n.set(v.x, (v.y - centerY) * 0.85 + 0.35, v.z).normalize();
        normals.push(n.x, n.y, n.z);

        // Soft vertical AO gradient (darker underside, sunlit upper crown)
        const tY = Math.max(0, Math.min(1, (v.y - aoMinY) / Math.max(0.01, aoMaxY - aoMinY)));
        const ao = (0.72 + tY * 0.36) * cardShade;
        colors.push(ao, ao, ao);
      }

      indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  };

  // 10 intersecting alpha cards (20 tris) for broad billowy Chinor canopy (unit radius ~1, Y = 0..1.75)
  const createChinorCrownCardsGeo = (): THREE.BufferGeometry =>
    buildCrossedCardsGeometry(
      [
        // 4 main radial star planes
        { w: 2.35, h: 1.85, x: 0, y: 0.92, z: 0, rx: 0.08, ry: 0, rz: 0, shade: 1.0 },
        { w: 2.35, h: 1.85, x: 0, y: 0.92, z: 0, rx: -0.08, ry: Math.PI * 0.25, rz: 0, shade: 0.96 },
        { w: 2.35, h: 1.85, x: 0, y: 0.92, z: 0, rx: 0.07, ry: Math.PI * 0.5, rz: 0, shade: 1.02 },
        { w: 2.35, h: 1.85, x: 0, y: 0.92, z: 0, rx: -0.07, ry: Math.PI * 0.75, rz: 0, shade: 0.95 },
        // 3 tilted mid-canopy shoulder cards for fuller volume
        { w: 1.95, h: 1.65, x: 0.28, y: 0.76, z: 0.16, rx: 0.58, ry: 0.4, rz: 0.1, shade: 0.92 },
        { w: 1.95, h: 1.65, x: -0.26, y: 0.78, z: 0.18, rx: 0.56, ry: 2.5, rz: -0.1, shade: 0.92 },
        { w: 1.95, h: 1.65, x: 0.02, y: 0.74, z: -0.3, rx: 0.58, ry: 4.6, rz: 0.08, shade: 0.9 },
        // 3 upper crown cap cards (looks rich from upper floors & fly mode)
        { w: 1.85, h: 1.75, x: 0, y: 1.24, z: 0, rx: 1.18, ry: 0.3, rz: 0, shade: 1.06 },
        { w: 1.8, h: 1.7, x: 0, y: 1.18, z: 0, rx: -1.16, ry: 1.9, rz: 0, shade: 1.04 },
        { w: 1.75, h: 1.65, x: 0, y: 0.52, z: 0, rx: 1.28, ry: 0.9, rz: 0, shade: 0.84 },
      ],
      0.85,
      0.0,
      1.85,
    );

  // 8 intersecting alpha cards (16 tris) for tall slender Uzbek Terak (Poplar) (unit radius ~1, Y = 0..1.0)
  const createTerakCrownCardsGeo = (): THREE.BufferGeometry =>
    buildCrossedCardsGeometry(
      [
        // 4 full-height columnar star planes
        { w: 2.05, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: 0, rz: 0, shade: 1.0 },
        { w: 2.05, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.25, rz: 0, shade: 0.96 },
        { w: 2.05, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.5, rz: 0, shade: 1.02 },
        { w: 2.05, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.75, rz: 0, shade: 0.95 },
        // 4 staggered tilted tuft cards along the trunk height
        { w: 1.85, h: 0.38, x: 0, y: 0.22, z: 0, rx: 0.72, ry: 0.3, rz: 0, shade: 0.88 },
        { w: 1.9, h: 0.42, x: 0, y: 0.46, z: 0, rx: -0.7, ry: 1.7, rz: 0, shade: 0.96 },
        { w: 1.75, h: 0.4, x: 0, y: 0.7, z: 0, rx: 0.68, ry: 3.1, rz: 0, shade: 1.04 },
        { w: 1.35, h: 0.32, x: 0, y: 0.88, z: 0, rx: -0.72, ry: 4.4, rz: 0, shade: 1.08 },
      ],
      0.5,
      0.0,
      1.02,
    );

  // 8 intersecting evergreen alpha cards (16 tris) for Archa conifers (unit radius ~1 at base, Y = 0..1.0)
  const createConiferCrownCardsGeo = (): THREE.BufferGeometry =>
    buildCrossedCardsGeometry(
      [
        // 4 vertical conical silhouette planes (full pine height)
        { w: 2.25, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: 0, rz: 0, shade: 1.0 },
        { w: 2.25, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.25, rz: 0, shade: 0.95 },
        { w: 2.25, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.5, rz: 0, shade: 1.02 },
        { w: 2.25, h: 1.02, x: 0, y: 0.5, z: 0, rx: 0, ry: Math.PI * 0.75, rz: 0, shade: 0.94 },
        // 4 gently tilted cross-tier cards for fullness from top-down & oblique views
        { w: 1.95, h: 0.46, x: 0, y: 0.18, z: 0, rx: 1.08, ry: 0.4, rz: 0, shade: 0.86 },
        { w: 1.65, h: 0.42, x: 0, y: 0.38, z: 0, rx: -1.06, ry: 1.8, rz: 0, shade: 0.94 },
        { w: 1.3, h: 0.36, x: 0, y: 0.58, z: 0, rx: 1.05, ry: 3.1, rz: 0, shade: 1.02 },
        { w: 0.92, h: 0.3, x: 0, y: 0.78, z: 0, rx: -1.04, ry: 4.5, rz: 0, shade: 1.08 },
      ],
      0.42,
      0.0,
      1.02,
    );

  {
    const blocked = (x: number, z: number): boolean => {
      for (let i = 0; i < gb.excl.length; i++) {
        const e = gb.excl[i];
        if (x > e[0] && x < e[2] && z > e[1] && z < e[3]) return true;
      }
      return false;
    };

    // 3 authentic Uzbekistan school-campus species: Chinor (Maple/Plane), Terak (Tall Poplar), Archa (Conifer)
    const chinor: Array<[number, number]> = [];
    const terak: Array<[number, number]> = [];
    const con: Array<[number, number]> = [];
    for (let x = -80; x <= 104; x += 6.2) {
      for (let z = -130; z <= 46; z += 6.2) {
        const px = x + (rnd() - 0.5) * 2.0;
        const pz = z + (rnd() - 0.5) * 2.0;
        if (blocked(px, pz) || rnd() < 0.14) continue;
        const pick = rnd();
        if (pick < 0.2) con.push([px, pz]);
        else if (pick < 0.44) terak.push([px, pz]);
        else chinor.push([px, pz]);
      }
    }
    // Signature evergreens flanking the school front courtyard & walkway (right tree moved clear of smooth East Ramp!)
    [
      [-10.4, 11.4], [10.4, 11.4],
      [-15.8, 10.6], [22.8, 11.8],
      [-27, 17], [27, 17],
      [-27, 21.5], [27, 21.5],
      [-15, 19.2], [15, 19.2],
    ].forEach((p) => con.push([p[0], p[1]]));
    for (let z = 27; z <= 47; z += 5) {
      con.push([-7.6, z], [7.6, z]);
    }
    // Lush cypress/thuja avenue lining both sides of the approach driveway outside the south curbs
    for (let z = 64.5; z <= 88; z += 4.4) {
      con.push([-7.4, z], [7.4, z], [-10.4, z + 1.8], [10.4, z + 1.8]);
    }
    // Tall Terak (Poplar) & Chinor street-side shade trees along outer sidewalk edges
    for (let x = -92; x <= 92; x += 14) {
      if (Math.abs(x) < 12) continue;
      if (x > -28 && x < -13) continue; // clear around bus stop
      terak.push([x, 64.6]);
      if (Math.abs(x) > 14 && x < 78) chinor.push([x + 6, 48.2]);
    }
    // Ornamental avenue trees framing the Large Natural Stadium promenade
    [-22, -10, 4, 38, 52, 64].forEach((tx) => {
      if (!blocked(tx, -56.5)) chinor.push([tx, -56.5]);
    });

    const whiteTrunkGeo = new THREE.CylinderGeometry(0.14, 0.19, 1.0, 8);
    whiteTrunkGeo.translate(0, 0.5, 0);
    const brownTrunkGeo = new THREE.CylinderGeometry(0.085, 0.14, 1.0, 8);
    brownTrunkGeo.translate(0, 0.5, 0);
    const branchGeo = new THREE.CylinderGeometry(0.032, 0.072, 1.0, 6);
    branchGeo.translate(0, 0.5, 0);

    const chinorCrownGeo = createChinorCrownCardsGeo();
    const terakCrownGeo = createTerakCrownCardsGeo();
    const conCrownGeo = createConiferCrownCardsGeo();

    const shadGeo = new THREE.CircleGeometry(1, 12);
    shadGeo.rotateX(-Math.PI / 2);

    const leafTex = createFoliageLeafTexture(false);
    const pineTex = createFoliageLeafTexture(true);

    const whiteBarkMat = new THREE.MeshStandardMaterial({ color: 0xf0efe9, roughness: 0.92, metalness: 0 });
    const brownBarkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9, metalness: 0 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: leafTex,
      alphaTest: 0.5,
      transparent: false,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pineTex,
      alphaTest: 0.5,
      transparent: false,
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    applyTreeWind(leafMat, 'kasbi-tree-leaf-wind-v2');
    applyTreeWind(pineMat, 'kasbi-tree-pine-wind-v2');

    const shadMat = new THREE.MeshBasicMaterial({
      color: 0x152211,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const BRANCHES_PER_CHINOR = 3;

    // Partition all trees into 30x30m spatial grid cells for crisp frustum culling & indoor 40m radius culling
    interface TreeCellBucket {
      chinor: Array<[number, number]>;
      terak: Array<[number, number]>;
      con: Array<[number, number]>;
    }
    const cellMap = new Map<string, TreeCellBucket>();
    const getCell = (x: number, z: number): TreeCellBucket => {
      const key = `${Math.floor(x / 30)},${Math.floor(z / 30)}`;
      let cell = cellMap.get(key);
      if (!cell) {
        cell = { chinor: [], terak: [], con: [] };
        cellMap.set(key, cell);
      }
      return cell;
    };
    chinor.forEach((pt) => getCell(pt[0], pt[1]).chinor.push(pt));
    terak.forEach((pt) => getCell(pt[0], pt[1]).terak.push(pt));
    con.forEach((pt) => getCell(pt[0], pt[1]).con.push(pt));

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    cellMap.forEach((cell, cellKey) => {
      const cTotal = cell.chinor.length + cell.terak.length + cell.con.length;
      if (cTotal === 0) return;

      const cellGroup = new THREE.Group();
      cellGroup.name = `tree_cell_${cellKey}`;
      const cellBox = new THREE.Box3();

      const whiteTrunks = new THREE.InstancedMesh(whiteTrunkGeo, whiteBarkMat, cTotal);
      const brownTrunks = new THREE.InstancedMesh(brownTrunkGeo, brownBarkMat, cTotal);
      const branches =
        cell.chinor.length > 0
          ? new THREE.InstancedMesh(branchGeo, brownBarkMat, cell.chinor.length * BRANCHES_PER_CHINOR)
          : null;
      const chinorCrowns =
        cell.chinor.length > 0 ? new THREE.InstancedMesh(chinorCrownGeo, leafMat, cell.chinor.length) : null;
      const terakCrowns =
        cell.terak.length > 0 ? new THREE.InstancedMesh(terakCrownGeo, leafMat, cell.terak.length) : null;
      const conCrowns =
        cell.con.length > 0 ? new THREE.InstancedMesh(conCrownGeo, pineMat, cell.con.length) : null;
      const shadows = new THREE.InstancedMesh(shadGeo, shadMat, cTotal);

      let tk = 0;

      // 1) Chinor (broad wide-canopy shade trees)
      cell.chinor.forEach(([px, pz], i) => {
        const th = 2.0 + rnd() * 1.15;
        const whiteH = Math.min(1.18, th * 0.56);
        const trunkRad = 1.05 + rnd() * 0.16;
        const r = 1.75 + rnd() * 0.9;
        const rotY = rnd() * Math.PI * 2;

        dummy.position.set(px, 0, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, whiteH, trunkRad);
        dummy.updateMatrix();
        whiteTrunks.setMatrixAt(tk, dummy.matrix);

        dummy.position.set(px, whiteH - 0.015, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, th - whiteH + 0.55, trunkRad);
        dummy.updateMatrix();
        brownTrunks.setMatrixAt(tk, dummy.matrix);

        if (branches) {
          for (let b = 0; b < BRANCHES_PER_CHINOR; b++) {
            const ba = rotY + (b * Math.PI * 2) / BRANCHES_PER_CHINOR + (rnd() - 0.5) * 0.35;
            const bLen = r * (0.64 + rnd() * 0.22);
            dummy.position.set(px, th * 0.9, pz);
            dummy.rotation.set(Math.sin(ba) * 0.54, ba, Math.cos(ba) * 0.54);
            dummy.scale.set(trunkRad * 0.9, bLen, trunkRad * 0.9);
            dummy.updateMatrix();
            branches.setMatrixAt(i * BRANCHES_PER_CHINOR + b, dummy.matrix);
          }
        }

        const v = rnd();
        const isWarm = v < 0.16;
        const baseHue = v < 0.07 ? 0.08 + rnd() * 0.025 : v < 0.16 ? 0.115 + rnd() * 0.03 : 0.245 + rnd() * 0.08;
        const baseSat = isWarm ? 0.58 + rnd() * 0.12 : 0.42 + rnd() * 0.14;
        const baseLit = isWarm ? 0.44 + rnd() * 0.08 : 0.32 + rnd() * 0.08;

        if (chinorCrowns) {
          dummy.position.set(px, th - 0.15, pz);
          dummy.rotation.set((rnd() - 0.5) * 0.08, rotY, (rnd() - 0.5) * 0.08);
          dummy.scale.set(r * 1.15, r * 1.12, r * 1.15);
          dummy.updateMatrix();
          chinorCrowns.setMatrixAt(i, dummy.matrix);
          color.setHSL(baseHue, baseSat, baseLit);
          chinorCrowns.setColorAt(i, color);
        }

        dummy.position.set(px, 0.088, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(r * 1.35, 1, r * 1.35);
        dummy.updateMatrix();
        shadows.setMatrixAt(tk, dummy.matrix);

        cellBox.expandByPoint(new THREE.Vector3(px - r * 1.5, 0, pz - r * 1.5));
        cellBox.expandByPoint(new THREE.Vector3(px + r * 1.5, th + r * 2.2, pz + r * 1.5));

        gb.addCol(px - 0.14, pz - 0.14, px + 0.14, pz + 0.14, 0, 2.6);
        tk++;
      });

      // 2) Terak (tall, slender Uzbek columnar poplars)
      cell.terak.forEach(([px, pz], i) => {
        const th = 2.6 + rnd() * 1.2;
        const whiteH = 1.2;
        const trunkRad = 0.88 + rnd() * 0.14;
        const r = 1.08 + rnd() * 0.3;
        const totalH = 5.8 + rnd() * 2.4;
        const rotY = rnd() * Math.PI * 2;

        dummy.position.set(px, 0, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, whiteH, trunkRad);
        dummy.updateMatrix();
        whiteTrunks.setMatrixAt(tk, dummy.matrix);

        dummy.position.set(px, whiteH - 0.015, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, th - whiteH + 1.8, trunkRad);
        dummy.updateMatrix();
        brownTrunks.setMatrixAt(tk, dummy.matrix);

        const baseHue = 0.275 + rnd() * 0.05;
        const baseSat = 0.4 + rnd() * 0.12;
        const baseLit = 0.34 + rnd() * 0.07;

        if (terakCrowns) {
          dummy.position.set(px, th - 0.4, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(r, totalH, r);
          dummy.updateMatrix();
          terakCrowns.setMatrixAt(i, dummy.matrix);
          color.setHSL(baseHue, baseSat, baseLit);
          terakCrowns.setColorAt(i, color);
        }

        dummy.position.set(px, 0.088, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(r * 1.15, 1, r * 1.15);
        dummy.updateMatrix();
        shadows.setMatrixAt(tk, dummy.matrix);

        cellBox.expandByPoint(new THREE.Vector3(px - r * 1.3, 0, pz - r * 1.3));
        cellBox.expandByPoint(new THREE.Vector3(px + r * 1.3, th + totalH, pz + r * 1.3));

        gb.addCol(px - 0.12, pz - 0.12, px + 0.12, pz + 0.12, 0, 2.6);
        tk++;
      });

      // 3) Archa (layered evergreen conifers)
      cell.con.forEach(([px, pz], i) => {
        const h = 5.6 + rnd() * 3.0;
        const r = 1.32 + rnd() * 0.42;
        const rotY = rnd() * Math.PI * 2;

        const trunkRad = 1.08 + rnd() * 0.14;
        dummy.position.set(px, 0, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, 0.88, trunkRad);
        dummy.updateMatrix();
        whiteTrunks.setMatrixAt(tk, dummy.matrix);

        dummy.position.set(px, 0.865, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(trunkRad, 1.1, trunkRad);
        dummy.updateMatrix();
        brownTrunks.setMatrixAt(tk, dummy.matrix);

        const baseH = 0.34 + rnd() * 0.045;
        const baseL = 0.26 + rnd() * 0.06;
        if (conCrowns) {
          dummy.position.set(px, 0.62, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(r, h, r);
          dummy.updateMatrix();
          conCrowns.setMatrixAt(i, dummy.matrix);
          color.setHSL(baseH, 0.46, baseL);
          conCrowns.setColorAt(i, color);
        }

        dummy.position.set(px, 0.088, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(r * 1.2, 1, r * 1.2);
        dummy.updateMatrix();
        shadows.setMatrixAt(tk, dummy.matrix);

        cellBox.expandByPoint(new THREE.Vector3(px - r * 1.3, 0, pz - r * 1.3));
        cellBox.expandByPoint(new THREE.Vector3(px + r * 1.3, 0.7 + h, pz + r * 1.3));

        gb.addCol(px - 0.16, pz - 0.16, px + 0.16, pz + 0.16, 0, 2.6);
        tk++;
      });

      const list: Array<THREE.InstancedMesh | null> = [
        whiteTrunks,
        brownTrunks,
        branches,
        chinorCrowns,
        terakCrowns,
        conCrowns,
      ];
      list.forEach((m) => {
        if (!m) return;
        m.castShadow = true;
        m.receiveShadow = true;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingBox();
        m.computeBoundingSphere();
        m.frustumCulled = true;
        cellGroup.add(m);
      });
      if (chinorCrowns?.instanceColor) chinorCrowns.instanceColor.needsUpdate = true;
      if (terakCrowns?.instanceColor) terakCrowns.instanceColor.needsUpdate = true;
      if (conCrowns?.instanceColor) conCrowns.instanceColor.needsUpdate = true;
      shadows.instanceMatrix.needsUpdate = true;
      shadows.computeBoundingBox();
      shadows.computeBoundingSphere();
      shadows.frustumCulled = true;
      shadows.renderOrder = 1;
      cellGroup.add(shadows);

      scene.add(cellGroup);
      treeCells.push({ group: cellGroup, box: cellBox });
    });

    disposables.push(
      whiteTrunkGeo,
      brownTrunkGeo,
      branchGeo,
      chinorCrownGeo,
      terakCrownGeo,
      conCrownGeo,
      shadGeo,
      leafTex,
      pineTex,
      whiteBarkMat,
      brownBarkMat,
      leafMat,
      pineMat,
      shadMat,
    );
  }

  // --- 5. Tall Sleek White Cylindrical Ficus Planters (matching real atrium Photo 4!) ---
  if (gb.plants.length > 0) {
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const potGeo = new THREE.CylinderGeometry(0.21, 0.145, 0.82, 18);
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.55, 8);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e5c31, roughness: 0.48, metalness: 0.04 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x563d28, roughness: 0.85 });
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, gb.plants.length * 3);
    const pots = new THREE.InstancedMesh(potGeo, mats.white, gb.plants.length);
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, gb.plants.length);
    const d = new THREE.Object3D();
    gb.plants.forEach(([px, py, pz], i) => {
      d.position.set(px, py + 0.41, pz);
      d.scale.set(1, 1, 1);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      pots.setMatrixAt(i, d.matrix);

      d.position.set(px, py + 0.96, pz);
      d.scale.set(1, 1, 1);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      stems.setMatrixAt(i, d.matrix);

      // Three overlapping lush dark-green Ficus leaf clusters
      const offsets: Array<[number, number, number, number, number]> = [
        [0, 1.38, 0, 0.34, 0.38],
        [-0.16, 1.15, 0.12, 0.28, 0.28],
        [0.16, 1.2, -0.1, 0.27, 0.3],
      ];
      offsets.forEach(([ox, oy, oz, sr, sy], k) => {
        d.position.set(px + ox, py + oy, pz + oz);
        d.scale.set(sr, sy, sr);
        d.rotation.set(k * 0.4, i * 1.1 + k * 2.1, k * 0.3);
        d.updateMatrix();
        leaves.setMatrixAt(i * 3 + k, d.matrix);
      });
    });
    [leaves, pots, stems].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingBox();
      m.computeBoundingSphere();
      m.frustumCulled = true;
    });
    leaves.castShadow = pots.castShadow = true;
    scene.add(leaves, pots, stems);
    disposables.push(leafGeo, potGeo, stemGeo, leafMat, stemMat);
  }

  // --- 6. Gym Hoops, Animated Nets & Playable Physics Basketball are built in src/world/basketballPhysics.ts (Stage 5) ---

  // --- 7. Sculpted 3D Conical Draped Indoor Ceremonial Flags (matching real atrium Photos 3 & 4!) ---
  if (gb.indoorFlags.length > 0) {
    const baseDiscGeo = new THREE.CylinderGeometry(0.18, 0.23, 0.055, 24);
    const baseDomeGeo = new THREE.CylinderGeometry(0.05, 0.16, 0.05, 20);
    const poleGeo = new THREE.CylinderGeometry(0.018, 0.022, 2.34, 14);
    const finialGeo = new THREE.SphereGeometry(0.042, 14, 12);
    const finialTipGeo = new THREE.ConeGeometry(0.024, 0.09, 12);

    // Sculpted draped cloth cone (pinched around upper pole, flowing into pleated organic conical skirt)
    const drapeGeo = new THREE.CylinderGeometry(0.026, 0.41, 2.02, 42, 28, true);
    {
      const pos = drapeGeo.attributes.position as THREE.BufferAttribute;
      const halfH = 1.01;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const t = (halfH - vy) / (halfH * 2); // 0 at top finial -> 1 at bottom hem
        const ang = Math.atan2(vz, vx);
        const rBase = Math.hypot(vx, vz);

        // Organic gravity pleats & soft cloth billows growing smoothly toward bottom hem
        const pleat =
          1 +
          Math.pow(t, 0.95) *
            (0.15 * Math.sin(ang * 5 + 0.5) +
              0.085 * Math.cos(ang * 8 - t * 1.6) +
              0.045 * Math.sin(ang * 13 + t * 2.1));
        const r = rBase * pleat;
        // Soft natural forward/sideward lean as draped satin fabric hangs off the vertical pole
        const leanZ = Math.pow(t, 1.35) * 0.11;
        const leanX = Math.pow(t, 1.5) * 0.045 * Math.sin(t * 2.4);
        const hemWaveY = Math.pow(t, 2.0) * 0.045 * Math.sin(ang * 5 + 0.7);
        pos.setXYZ(i, Math.cos(ang) * r + leanX, vy + hemWaveY, Math.sin(ang) * r + leanZ);
      }
      drapeGeo.computeVertexNormals();
    }

    disposables.push(baseDiscGeo, baseDomeGeo, poleGeo, finialGeo, finialTipGeo, drapeGeo);

    gb.indoorFlags.forEach((fSpec) => {
      const mat = mats[fSpec.mat];
      if (!mat) return;
      const grp = new THREE.Group();
      grp.position.set(fSpec.x, fSpec.y, fSpec.z);
      grp.rotation.y = fSpec.yaw;

      const disc = new THREE.Mesh(baseDiscGeo, mats.gold);
      disc.position.y = 0.0275;
      disc.castShadow = true;
      disc.receiveShadow = true;
      grp.add(disc);

      const dome = new THREE.Mesh(baseDomeGeo, mats.gold);
      dome.position.y = 0.08;
      grp.add(dome);

      const pole = new THREE.Mesh(poleGeo, mats.gold);
      pole.position.y = 1.2;
      pole.castShadow = true;
      grp.add(pole);

      const finial = new THREE.Mesh(finialGeo, mats.gold);
      finial.position.y = 2.38;
      grp.add(finial);

      const tip = new THREE.Mesh(finialTipGeo, mats.gold);
      tip.position.y = 2.45;
      grp.add(tip);

      const cloth = new THREE.Mesh(drapeGeo, mat);
      cloth.position.y = 1.24;
      cloth.castShadow = true;
      cloth.receiveShadow = true;
      grp.add(cloth);

      scene.add(grp);
      gb.addCol(fSpec.x - 0.24, fSpec.z - 0.24, fSpec.x + 0.24, fSpec.z + 0.24, fSpec.y, fSpec.y + 2.2);
    });
  }

  const updateWind = (elapsed: number, quality: QualityPreset) => {
    windUniforms.uWindTime.value = elapsed;
    windUniforms.uWindAmp.value = quality === 'low' ? 0.025 : quality === 'medium' ? 0.045 : 0.07;
  };

  return { flags, treeCells, updateWind, disposables };
}
