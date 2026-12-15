import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import type { Stage2ModuleHandle } from './classroomFurniture';

function normalizeGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = g.index ? g.toNonIndexed() : g.clone();
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const posCount = nonIdx.getAttribute('position').count;
  if (!nonIdx.getAttribute('uv')) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key);
    }
  }
  g.dispose();
  return nonIdx;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map(normalizeGeo);
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

/** Creates a crisp green running-person emergency evacuation icon canvas texture (no text clutter). */
function createEvacIconTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#15803d';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 240, 112);

  // Door frame rectangle on left
  g.fillStyle = '#ffffff';
  g.fillRect(24, 22, 62, 86);
  g.fillStyle = '#15803d';
  g.fillRect(32, 30, 46, 78);

  // Minimal running silhouette heading toward exit door
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(108, 36, 11, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = '#ffffff';
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // Torso + trailing leg
  g.beginPath();
  g.moveTo(106, 48);
  g.lineTo(96, 76);
  g.lineTo(118, 102);
  g.stroke();
  // Leading leg into doorway
  g.beginPath();
  g.moveTo(96, 76);
  g.lineTo(68, 96);
  g.stroke();
  // Arms
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(76, 58);
  g.lineTo(104, 54);
  g.lineTo(126, 68);
  g.stroke();

  // Right directional arrow
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(154, 64);
  g.lineTo(188, 36);
  g.lineTo(188, 52);
  g.lineTo(226, 52);
  g.lineTo(226, 76);
  g.lineTo(188, 76);
  g.lineTo(188, 92);
  g.closePath();
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Locker unit geometry: 30cm wide (0.30m) x 1.84m tall x 0.36m deep, local +Z facing corridor.
 * Recessed dark interior cavity so ajar locker doors reveal a real dark inside!
 */
function createLockerBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.3;
  const D = 0.36;
  // Plinth base (0..0.07)
  const plinth = new THREE.BoxGeometry(W, 0.07, D - 0.02);
  plinth.translate(0, 0.035, D * 0.5 - 0.01);
  parts.push(plinth);
  // Rear wall
  const back = new THREE.BoxGeometry(W, 1.77, 0.025);
  back.translate(0, 0.07 + 0.885, 0.0125);
  parts.push(back);
  // Left & right side walls
  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(0.016, 1.77, D);
    side.translate(s * (W * 0.5 - 0.008), 0.07 + 0.885, D * 0.5);
    parts.push(side);
  }
  // Top cap, middle tier divider, and bottom floor shelf
  const topCap = new THREE.BoxGeometry(W, 0.024, D + 0.008);
  topCap.translate(0, 1.84, D * 0.5 + 0.004);
  parts.push(topCap);
  const midShelf = new THREE.BoxGeometry(W - 0.02, 0.02, D - 0.02);
  midShelf.translate(0, 0.96, D * 0.5);
  parts.push(midShelf);
  const botShelf = new THREE.BoxGeometry(W - 0.02, 0.02, D - 0.02);
  botShelf.translate(0, 0.08, D * 0.5);
  parts.push(botShelf);

  return safeMerge(parts);
}

/**
 * Single locker door hinged on its left vertical edge (x = 0 .. 0.272, y = 0 .. 0.84, z = 0 .. 0.018).
 * Pivoted cleanly at (x = 0, z = 0) so rotating around Y opens it outward realistically!
 */
function createLockerDoorGeo(): THREE.BufferGeometry {
  const door = new THREE.BoxGeometry(0.272, 0.84, 0.018);
  door.translate(0.136, 0.42, 0.009);
  return normalizeGeo(door);
}

/** Ventilation louvers + rotary lock + recessed handle mounted on the hinged locker door. */
function createLockerDoorHardwareGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 4 horizontal louver ventilation slots near top & 3 near bottom
  for (let i = 0; i < 4; i++) {
    const slotTop = new THREE.BoxGeometry(0.15, 0.008, 0.006);
    slotTop.translate(0.136, 0.72 + i * 0.022, 0.021);
    parts.push(slotTop);
  }
  for (let i = 0; i < 3; i++) {
    const slotBot = new THREE.BoxGeometry(0.15, 0.008, 0.006);
    slotBot.translate(0.136, 0.08 + i * 0.022, 0.021);
    parts.push(slotBot);
  }
  // Small lock cylinder + vertical pull handle on right side of door
  const lock = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10);
  lock.rotateX(Math.PI * 0.5);
  lock.translate(0.232, 0.44, 0.024);
  parts.push(lock);

  const handle = new THREE.BoxGeometry(0.014, 0.095, 0.022);
  handle.translate(0.232, 0.36, 0.028);
  parts.push(handle);

  return safeMerge(parts);
}

/** 3-compartment recycling/sorting trash bin station (origin at bottom center, +Z outward). */
function createSortingBinBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Main sleek steel housing (0.86m wide x 0.68m tall x 0.34m deep)
  const body = new THREE.BoxGeometry(0.86, 0.64, 0.34);
  body.translate(0, 0.34, 0.17);
  parts.push(body);
  // Recessed dark plinth base
  const base = new THREE.BoxGeometry(0.82, 0.04, 0.3);
  base.translate(0, 0.02, 0.17);
  parts.push(base);
  return safeMerge(parts);
}

/** Sculpted dome/bullet ceiling CCTV camera (mounted at y = 0 ceiling plane, hanging down). */
function createCctvHousingGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const plate = new THREE.CylinderGeometry(0.088, 0.092, 0.028, 18);
  plate.translate(0, -0.014, 0);
  parts.push(plate);
  const collar = new THREE.CylinderGeometry(0.072, 0.082, 0.036, 18);
  collar.translate(0, -0.045, 0);
  parts.push(collar);
  return safeMerge(parts);
}

function createCctvDomeGeo(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.064, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  dome.translate(0, -0.056, 0);
  return normalizeGeo(dome);
}

/** Wall-mounted red fire cabinet shell + cylindrical extinguisher inside (origin at wall floor, +Z outward). */
function createFireCabinetFrameGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const y0 = 0.72;
  const h = 0.76;
  const w = 0.42;
  const d = 0.22;
  // Back plate
  const back = new THREE.BoxGeometry(w, h, 0.02);
  back.translate(0, y0 + h * 0.5, 0.01);
  parts.push(back);
  // Left & right walls
  for (const s of [-1, 1]) {
    const wall = new THREE.BoxGeometry(0.025, h, d);
    wall.translate(s * (w * 0.5 - 0.0125), y0 + h * 0.5, d * 0.5);
    parts.push(wall);
  }
  // Top & bottom cabinet plates
  const top = new THREE.BoxGeometry(w, 0.025, d);
  top.translate(0, y0 + h - 0.0125, d * 0.5);
  parts.push(top);
  const bot = new THREE.BoxGeometry(w, 0.025, d);
  bot.translate(0, y0 + 0.0125, d * 0.5);
  parts.push(bot);
  // Front door perimeter frame surrounding glass window
  const fTop = new THREE.BoxGeometry(w, 0.075, 0.018);
  fTop.translate(0, y0 + h - 0.038, d + 0.008);
  parts.push(fTop);
  const fBot = new THREE.BoxGeometry(w, 0.075, 0.018);
  fBot.translate(0, y0 + 0.038, d + 0.008);
  parts.push(fBot);
  for (const s of [-1, 1]) {
    const fSide = new THREE.BoxGeometry(0.065, h - 0.15, 0.018);
    fSide.translate(s * (w * 0.5 - 0.0325), y0 + h * 0.5, d + 0.008);
    parts.push(fSide);
  }
  // Sculpted cylindrical red extinguisher tank resting inside the cabinet!
  const tank = new THREE.CylinderGeometry(0.072, 0.072, 0.46, 16);
  tank.translate(0, y0 + 0.26, d * 0.5);
  parts.push(tank);
  const dome = new THREE.SphereGeometry(0.072, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dome.translate(0, y0 + 0.49, d * 0.5);
  parts.push(dome);

  return safeMerge(parts);
}

/** Extinguisher brass/black valve, lever handle, and rubber discharge hose inside cabinet. */
function createFireExtinguisherPartsGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const y0 = 0.72;
  const d = 0.22;
  const valve = new THREE.CylinderGeometry(0.018, 0.022, 0.08, 10);
  valve.translate(0, y0 + 0.59, d * 0.5);
  parts.push(valve);
  const lever = new THREE.BoxGeometry(0.11, 0.018, 0.024);
  lever.translate(0.045, y0 + 0.62, d * 0.5);
  parts.push(lever);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, y0 + 0.59, d * 0.5),
    new THREE.Vector3(-0.095, y0 + 0.54, d * 0.5),
    new THREE.Vector3(-0.105, y0 + 0.3, d * 0.52),
  ]);
  parts.push(new THREE.TubeGeometry(hoseCurve, 6, 0.01, 6, false));
  // Cabinet chrome latch
  const latch = new THREE.BoxGeometry(0.018, 0.07, 0.016);
  latch.translate(0.175, y0 + 0.38, d + 0.022);
  parts.push(latch);
  return safeMerge(parts);
}

/**
 * Builds Stage 2 Part 4:
 * - Instanced 30cm-wide 2-tier metal student lockers (vent louvers, locks, colored badges, ~1 in 20 doors ajar!)
 * - Corridor coat hook strips (kiyim ilgich) & shoe benches (oyoq kiyim skameykasi)
 * - 3-compartment color-coded sorting trash bins
 * - Wall-mounted red glass-front fire cabinets + green running-person evacuation icon signs
 * - Sculpted ceiling CCTV dome cameras
 */
export function buildCorridorFurniture(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): Stage2ModuleHandle {
  const group = new THREE.Group();
  group.name = 'stage2-corridor-furniture';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0xbcc5d0, roughness: 0.42, metalness: 0.48 });
  const lockerDoorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.45 });
  const lockerHwMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.35, metalness: 0.72 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.1 });
  const binBodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.34, metalness: 0.62 });
  const binLidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.44, metalness: 0.08 });
  const cctvWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.34, metalness: 0.12 });
  const fireGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcf0ff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const evacTex = createEvacIconTexture();
  const evacMat = new THREE.MeshStandardMaterial({
    map: evacTex,
    emissiveMap: evacTex,
    emissive: 0x4ade80,
    emissiveIntensity: 0.45,
    roughness: 0.28,
  });

  disposables.push(
    lockerBodyMat,
    lockerDoorMat,
    lockerHwMat,
    badgeMat,
    binBodyMat,
    binLidMat,
    cctvWhiteMat,
    fireGlassMat,
    evacTex,
    evacMat,
  );

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- 1. Metal 2-Tier Student Lockers (30cm wide, ~1 in 20 doors slightly ajar) ---
  const lockers = gb.lockerUnits;
  if (lockers.length > 0) {
    const bodyGeo = createLockerBodyGeo();
    const doorGeo = createLockerDoorGeo();
    const hwGeo = createLockerDoorHardwareGeo();
    const badgeGeo = new THREE.BoxGeometry(0.058, 0.028, 0.005);
    badgeGeo.translate(0.136, 0.63, 0.02);
    disposables.push(bodyGeo, doorGeo, hwGeo, badgeGeo);

    const bodyInst = new THREE.InstancedMesh(bodyGeo, lockerBodyMat, lockers.length);
    const doorInst = new THREE.InstancedMesh(doorGeo, lockerDoorMat, lockers.length * 2);
    const hwInst = new THREE.InstancedMesh(hwGeo, lockerHwMat, lockers.length * 2);
    const badgeInst = new THREE.InstancedMesh(badgeGeo, badgeMat, lockers.length * 2);

    bodyInst.castShadow = true;
    bodyInst.receiveShadow = true;
    doorInst.receiveShadow = true;

    for (let i = 0; i < lockers.length; i++) {
      const l = lockers[i];
      const baseYaw = l.faceDirZ < 0 ? Math.PI : 0;
      const cos = Math.cos(baseYaw);
      const sin = Math.sin(baseYaw);

      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(0, baseYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      // Hinge corner of local locker front-left: local (-0.136, yTier, 0.355)
      const tiers: Array<[number, number]> = [
        [0.095, l.lowerAjarRad],
        [0.985, l.upperAjarRad],
      ];
      for (let t = 0; t < 2; t++) {
        const [tierY, ajar] = tiers[t];
        const lx = -0.136;
        const lz = 0.354;
        const wx = l.x + lx * cos + lz * sin;
        const wz = l.z - lx * sin + lz * cos;

        dummy.position.set(wx, l.y + tierY, wz);
        // Negative local Y rotation swings the right edge outward into +Z corridor!
        dummy.rotation.set(0, baseYaw - ajar, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        const dIdx = i * 2 + t;
        doorInst.setMatrixAt(dIdx, dummy.matrix);
        hwInst.setMatrixAt(dIdx, dummy.matrix);
        badgeInst.setMatrixAt(dIdx, dummy.matrix);

        color.setHex(l.doorHex);
        doorInst.setColorAt(dIdx, color);
        color.setHex(l.badgeHex);
        badgeInst.setColorAt(dIdx, color);
      }
    }

    [bodyInst, doorInst, hwInst, badgeInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    });
    if (doorInst.instanceColor) doorInst.instanceColor.needsUpdate = true;
    if (badgeInst.instanceColor) badgeInst.instanceColor.needsUpdate = true;
    detailMeshes.push(hwInst, badgeInst);
    group.add(bodyInst, doorInst, hwInst, badgeInst);
  }

  // --- 2. Wall Coat Hook Strips (kiyim ilgich) & Shoe Benches (oyoq kiyim skameykasi) ---
  const racks = gb.corridorCoatRacks;
  if (racks.length > 0) {
    const railGeo = new THREE.BoxGeometry(1, 0.11, 0.028);
    const hookGeo = new THREE.CylinderGeometry(0.008, 0.006, 0.068, 7);
    hookGeo.rotateX(Math.PI * 0.42);
    const slatGeo = new THREE.BoxGeometry(1, 0.036, 0.34);
    const shelfGeo = new THREE.BoxGeometry(1, 0.018, 0.28);
    const legGeo = new THREE.BoxGeometry(0.036, 0.42, 0.3);
    disposables.push(railGeo, hookGeo, slatGeo, shelfGeo, legGeo);

    const railInst = new THREE.InstancedMesh(railGeo, mats.benchWood, racks.length);
    const slatInst = new THREE.InstancedMesh(slatGeo, mats.benchWood, racks.length);
    const shelfInst = new THREE.InstancedMesh(shelfGeo, mats.rail, racks.length);
    const legInst = new THREE.InstancedMesh(legGeo, lockerHwMat, racks.length * 2);

    const hookPositions: Array<{ x: number; y: number; z: number; yaw: number }> = [];

    for (let i = 0; i < racks.length; i++) {
      const r = racks[i];
      const len = Math.max(0.8, r.x1 - r.x0);
      const xm = (r.x0 + r.x1) * 0.5;
      const yaw = r.faceDirZ < 0 ? Math.PI : 0;

      // Wall wooden coat-hook rail at y + 1.52m
      dummy.position.set(xm, r.y + 1.52, r.wallZ + r.faceDirZ * 0.02);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      railInst.setMatrixAt(i, dummy.matrix);

      // Shoe bench seat slat at y + 0.44m + lower metal shoe rack shelf at y + 0.15m
      dummy.position.set(xm, r.y + 0.44, r.wallZ + r.faceDirZ * 0.22);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      slatInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(xm, r.y + 0.15, r.wallZ + r.faceDirZ * 0.22);
      dummy.scale.set(len - 0.14, 1, 1);
      dummy.updateMatrix();
      shelfInst.setMatrixAt(i, dummy.matrix);

      // Left & right metal legs
      [r.x0 + 0.1, r.x1 - 0.1].forEach((lx, k) => {
        dummy.position.set(lx, r.y + 0.21, r.wallZ + r.faceDirZ * 0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        legInst.setMatrixAt(i * 2 + k, dummy.matrix);
      });

      // Individual metal coat hooks spaced every ~22cm along the rail
      const hCount = Math.max(3, Math.floor(len / 0.22));
      for (let h = 0; h < hCount; h++) {
        const hx = r.x0 + ((h + 0.5) / hCount) * len;
        hookPositions.push({ x: hx, y: r.y + 1.51, z: r.wallZ + r.faceDirZ * 0.056, yaw });
      }
    }

    const hookInst = new THREE.InstancedMesh(hookGeo, mats.rail, Math.max(1, hookPositions.length));
    for (let h = 0; h < hookPositions.length; h++) {
      const hp = hookPositions[h];
      dummy.position.set(hp.x, hp.y, hp.z);
      dummy.rotation.set(0, hp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hookInst.setMatrixAt(h, dummy.matrix);
    }

    [railInst, slatInst, shelfInst, legInst, hookInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
    detailMeshes.push(hookInst);
  }

  // --- 3. 3-Compartment Color-Coded Sorting Trash Bins ---
  const bins = gb.corridorBins;
  if (bins.length > 0) {
    const bodyGeo = createSortingBinBodyGeo();
    const lidGeo = new THREE.BoxGeometry(0.265, 0.05, 0.32);
    const slotGeo = new THREE.BoxGeometry(0.18, 0.015, 0.11);
    disposables.push(bodyGeo, lidGeo, slotGeo);

    const bodyInst = new THREE.InstancedMesh(bodyGeo, binBodyMat, bins.length);
    const lidInst = new THREE.InstancedMesh(lidGeo, binLidMat, bins.length * 3);
    const slotInst = new THREE.InstancedMesh(slotGeo, lockerHwMat, bins.length * 3);

    const lidColors = [0x2563eb, 0x16a34a, 0xeab308]; // Blue (Paper), Green (Glass/Organic), Yellow (Plastic)

    for (let i = 0; i < bins.length; i++) {
      const b = bins[i];
      const yaw = b.faceDirZ < 0 ? Math.PI : 0;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);

      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      for (let c = 0; c < 3; c++) {
        const lx = (c - 1) * 0.28;
        const lz = 0.17;
        const wx = b.x + lx * cos + lz * sin;
        const wz = b.z - lx * sin + lz * cos;

        const idx = i * 3 + c;
        dummy.position.set(wx, b.y + 0.685, wz);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        lidInst.setMatrixAt(idx, dummy.matrix);
        color.setHex(lidColors[c]);
        lidInst.setColorAt(idx, color);

        dummy.position.set(wx, b.y + 0.712, wz);
        dummy.updateMatrix();
        slotInst.setMatrixAt(idx, dummy.matrix);
      }
    }

    [bodyInst, lidInst, slotInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
    if (lidInst.instanceColor) lidInst.instanceColor.needsUpdate = true;
  }

  // --- 4. Red Glass-Front Fire Extinguisher Cabinets + Green Running-Person Evacuation Signs ---
  const fires = gb.fireCabinets;
  if (fires.length > 0) {
    const cabGeo = createFireCabinetFrameGeo();
    const partsGeo = createFireExtinguisherPartsGeo();
    const glassGeo = new THREE.PlaneGeometry(0.29, 0.61);
    const evacGeo = new THREE.PlaneGeometry(0.32, 0.16);
    disposables.push(cabGeo, partsGeo, glassGeo, evacGeo);

    const cabInst = new THREE.InstancedMesh(cabGeo, mats.fireRed, fires.length);
    const partsInst = new THREE.InstancedMesh(partsGeo, lockerHwMat, fires.length);
    const glassInst = new THREE.InstancedMesh(glassGeo, fireGlassMat, fires.length);
    const evacInst = new THREE.InstancedMesh(evacGeo, evacMat, fires.length);
    glassInst.renderOrder = 4;

    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const yaw = f.faceDirZ < 0 ? Math.PI : 0;

      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cabInst.setMatrixAt(i, dummy.matrix);
      partsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x, f.y + 1.1, f.z + f.faceDirZ * 0.23);
      dummy.updateMatrix();
      glassInst.setMatrixAt(i, dummy.matrix);

      // Green running-person evacuation icon plaque cleanly mounted above cabinet
      dummy.position.set(f.x, f.y + 1.66, f.z + f.faceDirZ * 0.018);
      dummy.updateMatrix();
      evacInst.setMatrixAt(i, dummy.matrix);
    }

    [cabInst, partsInst, glassInst, evacInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
    detailMeshes.push(glassInst);
  }

  // --- 5. Sculpted Ceiling Corner CCTV Dome Cameras ---
  const cctvs = gb.cctvPositions;
  if (cctvs.length > 0) {
    const houseGeo = createCctvHousingGeo();
    const domeGeo = createCctvDomeGeo();
    disposables.push(houseGeo, domeGeo);

    const houseInst = new THREE.InstancedMesh(houseGeo, cctvWhiteMat, cctvs.length);
    const domeInst = new THREE.InstancedMesh(domeGeo, mats.cctvDark, cctvs.length);

    for (let i = 0; i < cctvs.length; i++) {
      const c = cctvs[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      houseInst.setMatrixAt(i, dummy.matrix);
      domeInst.setMatrixAt(i, dummy.matrix);
    }

    [houseInst, domeInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
  }

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
  };
  applyQuality(initialQuality);

  return {
    group,
    setQuality: applyQuality,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
