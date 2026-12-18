import * as THREE from 'three';
import { floorY, NF } from '../engine/constants';
import type { GeometryBuilder, InteractiveDoorSpec } from '../engine/geometryBuilder';
import {
  buildAllRoomZones,
  resolveArchitecturalZone,
  type ArchitecturalZone,
  type InteractionRegistry,
} from '../engine/interaction';
import type { QualityPreset } from '../types/scene';

export interface ZoneLightState {
  zoneId: string | null;
  lit: boolean;
  centerX: number;
  centerY: number;
  centerZ: number;
}

export interface ArchDetailsHandle {
  group: THREE.Group;
  setQuality: (quality: QualityPreset) => void;
  registerLightSwitches: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onToggle: (zoneId: string, lit: boolean) => void,
  ) => void;
  getZoneLightState: (x: number, y: number, z: number) => ZoneLightState;
  dispose: () => void;
}

interface BoxTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry?: number;
}

interface SwitchRecord {
  id: string;
  zoneId: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  ry: number;
  rockerX: number;
  rockerY: number;
  rockerZ: number;
  instanceIdx: number;
}

interface LampRecord {
  zoneId: string;
  x: number;
  y: number;
  z: number;
  instanceIdx: number;
}

function buildInstancedBoxes(
  list: BoxTransform[],
  material: THREE.Material,
  opts: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.InstancedMesh | null {
  if (list.length === 0) return null;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, material, list.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.ry ?? 0, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.castShadow = opts.castShadow ?? false;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  return mesh;
}

/** Sculpted beveled switch wall plate (0.086 x 0.086m, rounded outer corners, recessed center well). */
function createSculptedSwitchPlateGeo(): THREE.BufferGeometry {
  const hw = 0.043;
  const r = 0.008;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hw);
  shape.lineTo(hw - r, -hw);
  shape.quadraticCurveTo(hw, -hw, hw, -hw + r);
  shape.lineTo(hw, hw - r);
  shape.quadraticCurveTo(hw, hw, hw - r, hw);
  shape.lineTo(-hw + r, hw);
  shape.quadraticCurveTo(-hw, hw, -hw, hw - r);
  shape.lineTo(-hw, -hw + r);
  shape.quadraticCurveTo(-hw, -hw, -hw + r, -hw);

  const hole = new THREE.Path();
  const rw = 0.024;
  hole.moveTo(-rw, -rw);
  hole.lineTo(rw, -rw);
  hole.lineTo(rw, rw);
  hole.lineTo(-rw, rw);
  hole.closePath();
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.0085,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0022,
    bevelSegments: 2,
    curveSegments: 4,
  });
}

/** Sculpted beveled switch rocker paddle pivoted cleanly at its center so rotation.x flips ON/OFF. */
function createSculptedSwitchRockerGeo(): THREE.BufferGeometry {
  const w = 0.022;
  const h = 0.023;
  const r = 0.003;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0015,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.translate(0, 0, -0.002);
  return geo;
}

/** Splits an interval [a0, a1] by subtracting exclusion intervals [ga, gb] with a small margin. */
function subtractGaps(a0: number, a1: number, gaps: Array<[number, number]>, pad = 0.08): Array<[number, number]> {
  let segs: Array<[number, number]> = [[a0, a1]];
  for (let g = 0; g < gaps.length; g++) {
    const ga = gaps[g][0] - pad;
    const gb = gaps[g][1] + pad;
    const next: Array<[number, number]> = [];
    for (let s = 0; s < segs.length; s++) {
      const [s0, s1] = segs[s];
      if (gb <= s0 || ga >= s1) {
        next.push([s0, s1]);
      } else {
        if (ga > s0 + 0.08) next.push([s0, ga]);
        if (gb < s1 - 0.08) next.push([gb, s1]);
      }
    }
    segs = next;
  }
  return segs;
}

function findDoorGapsOnWall(
  doors: InteractiveDoorSpec[],
  ax: 'x' | 'z',
  wallC: number,
  floorH: number,
  tol = 0.28,
): Array<[number, number]> {
  const gaps: Array<[number, number]> = [];
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (d.ax !== ax) continue;
    if (Math.abs(d.y0 - floorH) > 0.35) continue;
    if (Math.abs(d.c - wallC) <= tol) {
      gaps.push([Math.min(d.a, d.b), Math.max(d.a, d.b)]);
    }
  }
  return gaps;
}

/**
 * Builds all Stage 1 architectural details using batched InstancedMesh objects:
 * - 10cm floor baseboards (plintus) in rooms & corridors
 * - 5cm protruding white PVC window sills (podokonnik)
 * - Sectional white radiators under every standard window
 * - Sculpted interactive light switches beside interior doors & 4-6 electrical sockets per room
 * - 60x60cm recessed warm-white LED ceiling panels (toggleable per room via wall switches!)
 * - Empty framed corridor notice boards (no text/icons)
 * - Concrete courtyard road & lawn border curbs (bordyurlar)
 */
export function buildArchitecturalDetails(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): ArchDetailsHandle {
  const group = new THREE.Group();
  group.name = 'ArchDetailsInstanced';

  const ownedMaterials: THREE.Material[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  const detailOnlyMeshes: THREE.InstancedMesh[] = [];

  const allZones = buildAllRoomZones(gb.rooms);
  const zoneById = new Map<string, ArchitecturalZone>();
  for (let i = 0; i < allZones.length; i++) {
    zoneById.set(allZones[i].id, allZones[i]);
  }

  // Dedicated calibrated PBR materials for architectural hardware
  const plintusMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    roughness: 0.62,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });
  const pvcSillMat = new THREE.MeshStandardMaterial({
    color: 0xe8e9e6,
    roughness: 0.42,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });
  const radiatorMat = new THREE.MeshStandardMaterial({
    color: 0xe6e7e4,
    roughness: 0.38,
    metalness: 0.2,
    envMapIntensity: 0.42,
  });
  const switchPlateMat = new THREE.MeshStandardMaterial({
    color: 0xeaeae7,
    roughness: 0.4,
    metalness: 0.03,
    envMapIntensity: 0.35,
  });
  const switchRockerMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f2,
    roughness: 0.32,
    metalness: 0.04,
    envMapIntensity: 0.4,
  });
  const socketHoleMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    roughness: 0.72,
    metalness: 0.1,
  });
  const corkBlankMat = new THREE.MeshStandardMaterial({
    color: 0xc29e74,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const ledBezelMat = new THREE.MeshStandardMaterial({
    color: 0xe4e5e2,
    roughness: 0.44,
    metalness: 0.22,
    envMapIntensity: 0.35,
  });
  const ledPanelMat = new THREE.MeshStandardMaterial({
    color: 0xf8f3e8,
    emissive: 0xfff3dc,
    emissiveIntensity: 1.05,
    roughness: 0.24,
    metalness: 0.0,
  });
  const ledPanelOffMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ae,
    roughness: 0.56,
    metalness: 0.04,
    envMapIntensity: 0.2,
  });
  ownedMaterials.push(
    plintusMat,
    pvcSillMat,
    radiatorMat,
    switchPlateMat,
    switchRockerMat,
    socketHoleMat,
    corkBlankMat,
    ledBezelMat,
    ledPanelMat,
    ledPanelOffMat,
  );

  // Collectors for instanced transforms
  const plintusBoxes: BoxTransform[] = [];
  const sillBoxes: BoxTransform[] = [];
  const radBodyBoxes: BoxTransform[] = [];
  const radFinBoxes: BoxTransform[] = [];
  const radValveBoxes: BoxTransform[] = [];
  const socketPlates: BoxTransform[] = [];
  const socketHoles: BoxTransform[] = [];
  const ledBezels: BoxTransform[] = [];
  const staticLedDiffusers: BoxTransform[] = [];
  const noticeFrames: BoxTransform[] = [];
  const noticePanels: BoxTransform[] = [];
  const curbBoxes: BoxTransform[] = [];

  // 1. Baseboards (10cm dark slate plintus) around every room perimeter & corridor walls
  const pH = 0.1;
  const pT = 0.018;
  for (let i = 0; i < gb.rooms.length; i++) {
    const r = gb.rooms[i];
    if (r.kind === 'toiletBoys' || r.kind === 'toiletGirls') continue;
    const y = floorY(r.f);
    const py = y + pH * 0.5;

    // North wall (z = r.z0)
    const northGaps = findDoorGapsOnWall(gb.doors, 'x', r.z0 - 0.1, y);
    for (const [s0, s1] of subtractGaps(r.x0 + 0.02, r.x1 - 0.02, northGaps)) {
      plintusBoxes.push({ x: (s0 + s1) * 0.5, y: py, z: r.z0 + pT * 0.5, sx: s1 - s0, sy: pH, sz: pT });
    }
    // South wall (z = r.z1)
    const southGaps = findDoorGapsOnWall(gb.doors, 'x', r.z1 + 0.1, y);
    for (const [s0, s1] of subtractGaps(r.x0 + 0.02, r.x1 - 0.02, southGaps)) {
      plintusBoxes.push({ x: (s0 + s1) * 0.5, y: py, z: r.z1 - pT * 0.5, sx: s1 - s0, sy: pH, sz: pT });
    }
    // West wall (x = r.x0)
    const westGaps = findDoorGapsOnWall(gb.doors, 'z', r.x0 - 0.1, y);
    for (const [s0, s1] of subtractGaps(r.z0 + 0.02, r.z1 - 0.02, westGaps)) {
      plintusBoxes.push({ x: r.x0 + pT * 0.5, y: py, z: (s0 + s1) * 0.5, sx: pT, sy: pH, sz: s1 - s0 });
    }
    // East wall (x = r.x1)
    const eastGaps = findDoorGapsOnWall(gb.doors, 'z', r.x1 + 0.1, y);
    for (const [s0, s1] of subtractGaps(r.z0 + 0.02, r.z1 - 0.02, eastGaps)) {
      plintusBoxes.push({ x: r.x1 - pT * 0.5, y: py, z: (s0 + s1) * 0.5, sx: pT, sy: pH, sz: s1 - s0 });
    }
  }

  // Main corridor baseboards on Floors 1-3 (z = +1.50 south corridor face, z = -1.50 north corridor face)
  for (let f = 1; f <= NF; f++) {
    const y = floorY(f);
    const py = y + pH * 0.5;
    const southGaps = findDoorGapsOnWall(gb.doors, 'x', 1.6, y);
    for (const [w0, w1] of [
      [-32.6, -6.05],
      [6.05, 32.6],
    ]) {
      for (const [s0, s1] of subtractGaps(w0, w1, southGaps)) {
        plintusBoxes.push({ x: (s0 + s1) * 0.5, y: py, z: 1.5 - pT * 0.5, sx: s1 - s0, sy: pH, sz: pT });
      }
    }
    const northGaps = findDoorGapsOnWall(gb.doors, 'x', -1.6, y);
    for (const [w0, w1] of [
      [-26.95, -6.45],
      [6.55, 26.95],
    ]) {
      for (const [s0, s1] of subtractGaps(w0, w1, northGaps)) {
        plintusBoxes.push({ x: (s0 + s1) * 0.5, y: py, z: -1.5 + pT * 0.5, sx: s1 - s0, sy: pH, sz: pT });
      }
    }
  }

  // 2. Interior 5cm PVC Window Sills (podokonnik) & Sectional White Radiators under every standard window
  for (let i = 0; i < gb.windows.length; i++) {
    const w = gb.windows[i];
    const span = w.b - w.a;
    if (span < 0.45) continue;
    const mid = (w.a + w.b) * 0.5;
    const sillAboveFloor = w.y0 - w.floorY;

    const sillDepth = w.h + 0.05;
    const sillOffset = w.inwardDir * (sillDepth * 0.5);
    const sillY = w.y0 + 0.014;
    if (w.ax === 'x') {
      sillBoxes.push({ x: mid, y: sillY, z: w.c + sillOffset, sx: span + 0.08, sy: 0.032, sz: sillDepth });
    } else {
      sillBoxes.push({ x: w.c + sillOffset, y: sillY, z: mid, sx: sillDepth, sy: 0.032, sz: span + 0.08 });
    }

    if (sillAboveFloor >= 0.72 && sillAboveFloor <= 1.25 && span >= 0.95) {
      const radW = Math.min(span * 0.68, 1.38);
      const radH = Math.min(0.54, sillAboveFloor - 0.24);
      const radBottom = w.floorY + 0.14;
      const radMidY = radBottom + radH * 0.5;
      const radWallOff = w.c + w.inwardDir * (w.h + 0.058);

      const railH = 0.038;
      if (w.ax === 'x') {
        radBodyBoxes.push({ x: mid, y: radBottom + 0.03, z: radWallOff, sx: radW, sy: railH, sz: 0.052 });
        radBodyBoxes.push({ x: mid, y: radBottom + radH - 0.03, z: radWallOff, sx: radW, sy: railH, sz: 0.052 });
        radBodyBoxes.push({ x: mid, y: radMidY, z: w.c + w.inwardDir * (w.h + 0.02), sx: radW * 0.92, sy: radH * 0.86, sz: 0.022 });
        radValveBoxes.push({ x: mid + radW * 0.5 + 0.04, y: radBottom + radH - 0.03, z: radWallOff, sx: 0.065, sy: 0.034, sz: 0.034 });
      } else {
        radBodyBoxes.push({ x: radWallOff, y: radBottom + 0.03, z: mid, sx: 0.052, sy: railH, sz: radW });
        radBodyBoxes.push({ x: radWallOff, y: radBottom + radH - 0.03, z: mid, sx: 0.052, sy: railH, sz: radW });
        radBodyBoxes.push({ x: w.c + w.inwardDir * (w.h + 0.02), y: radMidY, z: mid, sx: 0.022, sy: radH * 0.86, sz: radW * 0.92 });
        radValveBoxes.push({ x: radWallOff, y: radBottom + radH - 0.03, z: mid + radW * 0.5 + 0.04, sx: 0.034, sy: 0.034, sz: 0.065 });
      }

      const sections = Math.max(6, Math.min(14, Math.floor(radW / 0.082)));
      for (let s = 0; s < sections; s++) {
        const fPos = mid - radW * 0.5 + ((s + 0.5) * radW) / sections;
        if (w.ax === 'x') {
          radFinBoxes.push({ x: fPos, y: radMidY, z: radWallOff, sx: 0.052, sy: radH, sz: 0.072 });
        } else {
          radFinBoxes.push({ x: radWallOff, y: radMidY, z: fPos, sx: 0.072, sy: radH, sz: 0.052 });
        }
      }
    }
  }

  // 3. Sculpted Light Switches beside every interior door (mounted on the room side at 1.08m height)
  const switches: SwitchRecord[] = [];
  const switchesByZone = new Map<string, SwitchRecord[]>();
  const switchableZoneIds = new Set<string>();

  for (let i = 0; i < gb.doors.length; i++) {
    const d = gb.doors[i];
    if (d.style === 'glass' || d.style === 'entranceGlass') continue;
    const latchCoord = d.hinge === 'a' ? d.b + 0.2 : d.a - 0.2;
    const swY = d.y0 + 1.08;
    const sideDir = d.leaf >= 0 ? 1 : -1;
    const nx = d.ax === 'z' ? sideDir : 0;
    const nz = d.ax === 'x' ? sideDir : 0;
    const swX = d.ax === 'x' ? latchCoord : d.c + sideDir * (d.h + 0.002);
    const swZ = d.ax === 'x' ? d.c + sideDir * (d.h + 0.002) : latchCoord;
    const rockerX = d.ax === 'x' ? latchCoord : d.c + sideDir * (d.h + 0.009);
    const rockerZ = d.ax === 'x' ? d.c + sideDir * (d.h + 0.009) : latchCoord;
    const ry = d.ax === 'x' ? (sideDir > 0 ? 0 : Math.PI) : sideDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Resolve owning lighting zone (prefer side where switch is mounted; fallback to opposite side if corridor-facing)
    let zone = resolveArchitecturalZone(allZones, swX + nx * 0.45, swY, swZ + nz * 0.45, 0.2);
    if (!zone || !zone.allowDimming) {
      const opp = resolveArchitecturalZone(allZones, swX - nx * 0.55, swY, swZ - nz * 0.55, 0.2);
      if (opp && opp.allowDimming) zone = opp;
    }
    const zoneId = zone && zone.allowDimming ? zone.id : 'global';
    if (zoneId !== 'global') {
      switchableZoneIds.add(zoneId);
    }

    const rec: SwitchRecord = {
      id: `switch-${i}`,
      zoneId,
      x: swX,
      y: swY,
      z: swZ,
      nx,
      nz,
      ry,
      rockerX,
      rockerY: swY,
      rockerZ,
      instanceIdx: switches.length,
    };
    switches.push(rec);
    const list = switchesByZone.get(zoneId) ?? [];
    list.push(rec);
    switchesByZone.set(zoneId, list);
  }

  let switchPlateMesh: THREE.InstancedMesh | null = null;
  let switchRockerMesh: THREE.InstancedMesh | null = null;
  const swDummy = new THREE.Object3D();

  if (switches.length > 0) {
    const plateGeo = createSculptedSwitchPlateGeo();
    const rockerGeo = createSculptedSwitchRockerGeo();
    switchPlateMesh = new THREE.InstancedMesh(plateGeo, switchPlateMat, switches.length);
    switchRockerMesh = new THREE.InstancedMesh(rockerGeo, switchRockerMat, switches.length);

    for (let i = 0; i < switches.length; i++) {
      const sw = switches[i];
      swDummy.position.set(sw.x, sw.y, sw.z);
      swDummy.rotation.set(0, sw.ry, 0);
      swDummy.scale.set(1, 1, 1);
      swDummy.updateMatrix();
      switchPlateMesh.setMatrixAt(i, swDummy.matrix);

      swDummy.position.set(sw.rockerX, sw.rockerY, sw.rockerZ);
      swDummy.rotation.order = 'YXZ';
      swDummy.rotation.set(0.16, sw.ry, 0);
      swDummy.updateMatrix();
      switchRockerMesh.setMatrixAt(i, swDummy.matrix);
    }
    switchPlateMesh.instanceMatrix.needsUpdate = true;
    switchRockerMesh.instanceMatrix.needsUpdate = true;
    switchPlateMesh.frustumCulled = false;
    switchRockerMesh.frustumCulled = false;
    switchPlateMesh.receiveShadow = true;
    switchRockerMesh.receiveShadow = true;
    group.add(switchPlateMesh, switchRockerMesh);
    meshes.push(switchPlateMesh, switchRockerMesh);
  }

  // 4. Wall Electrical Outlets (4-6 per classroom/office at 0.32m height)
  for (let i = 0; i < gb.rooms.length; i++) {
    const r = gb.rooms[i];
    if (r.kind === 'toiletBoys' || r.kind === 'toiletGirls') continue;
    const y = floorY(r.f) + 0.32;
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const addOutletX = (ox: number, wallZ: number, dir: number) => {
      socketPlates.push({ x: ox, y, z: wallZ + dir * 0.007, sx: 0.086, sy: 0.086, sz: 0.012 });
      socketHoles.push({ x: ox, y, z: wallZ + dir * 0.014, sx: 0.036, sy: 0.036, sz: 0.004 });
    };
    const addOutletZ = (wallX: number, oz: number, dir: number) => {
      socketPlates.push({ x: wallX + dir * 0.007, y, z: oz, sx: 0.012, sy: 0.086, sz: 0.086 });
      socketHoles.push({ x: wallX + dir * 0.014, y, z: oz, sx: 0.004, sy: 0.036, sz: 0.036 });
    };
    addOutletZ(r.x0, r.z0 + d * 0.28, 1);
    addOutletZ(r.x0, r.z0 + d * 0.72, 1);
    addOutletZ(r.x1, r.z0 + d * 0.28, -1);
    addOutletZ(r.x1, r.z0 + d * 0.72, -1);
    if (w >= 6.0) {
      const extZ = r.z1 > 0 ? r.z1 : r.z0;
      const extDir = r.z1 > 0 ? -1 : 1;
      addOutletX(r.x0 + w * 0.32, extZ, extDir);
      addOutletX(r.x0 + w * 0.68, extZ, extDir);
    }
  }

  // 5. Recessed 60x60cm Ceiling LED Panel Lights (switchable lamps split by On/Off diffusers)
  const switchableLamps: LampRecord[] = [];
  const lampsByZone = new Map<string, LampRecord[]>();
  const zoneLit = new Map<string, boolean>();

  for (let i = 0; i < gb.lamps.length; i++) {
    const [lx, ly, lz] = gb.lamps[i];
    ledBezels.push({ x: lx, y: ly + 3.226, z: lz, sx: 0.64, sy: 0.032, sz: 0.64 });
    const zone = resolveArchitecturalZone(allZones, lx, ly + 1.4, lz, 0.15);
    if (zone && zone.allowDimming && switchableZoneIds.has(zone.id)) {
      const rec: LampRecord = {
        zoneId: zone.id,
        x: lx,
        y: ly + 3.206,
        z: lz,
        instanceIdx: switchableLamps.length,
      };
      switchableLamps.push(rec);
      const arr = lampsByZone.get(zone.id) ?? [];
      arr.push(rec);
      lampsByZone.set(zone.id, arr);
      zoneLit.set(zone.id, true);
    } else {
      staticLedDiffusers.push({ x: lx, y: ly + 3.206, z: lz, sx: 0.58, sy: 0.014, sz: 0.58 });
    }
  }

  let ledDiffusersOnMesh: THREE.InstancedMesh | null = null;
  let ledDiffusersOffMesh: THREE.InstancedMesh | null = null;
  if (switchableLamps.length > 0) {
    const boxGeoOn = new THREE.BoxGeometry(1, 1, 1);
    const boxGeoOff = new THREE.BoxGeometry(1, 1, 1);
    ledDiffusersOnMesh = new THREE.InstancedMesh(boxGeoOn, ledPanelMat, switchableLamps.length);
    ledDiffusersOffMesh = new THREE.InstancedMesh(boxGeoOff, ledPanelOffMat, switchableLamps.length);
    for (let i = 0; i < switchableLamps.length; i++) {
      const l = switchableLamps[i];
      swDummy.position.set(l.x, l.y, l.z);
      swDummy.rotation.set(0, 0, 0);
      swDummy.scale.set(0.58, 0.014, 0.58);
      swDummy.updateMatrix();
      ledDiffusersOnMesh.setMatrixAt(i, swDummy.matrix);

      swDummy.scale.set(0, 0, 0);
      swDummy.updateMatrix();
      ledDiffusersOffMesh.setMatrixAt(i, swDummy.matrix);
    }
    ledDiffusersOnMesh.instanceMatrix.needsUpdate = true;
    ledDiffusersOffMesh.instanceMatrix.needsUpdate = true;
    ledDiffusersOnMesh.frustumCulled = false;
    ledDiffusersOffMesh.frustumCulled = false;
    group.add(ledDiffusersOnMesh, ledDiffusersOffMesh);
    meshes.push(ledDiffusersOnMesh, ledDiffusersOffMesh);
  }

  // 6. Blank Framed Corridor Notice Boards
  const noticeSpecs: Array<[number, number, number]> = [
    [-16.2, 1, -1.49],
    [16.2, 1, -1.49],
    [-16.2, 2, -1.49],
    [16.2, 2, -1.49],
    [-16.2, 3, -1.49],
    [16.2, 3, -1.49],
  ];
  for (let i = 0; i < noticeSpecs.length; i++) {
    const [nx, fl, nz] = noticeSpecs[i];
    const ny = floorY(fl) + 1.56;
    const nw = 1.38;
    const nh = 0.86;
    noticeFrames.push({ x: nx, y: ny + nh * 0.5, z: nz + 0.022, sx: nw + 0.04, sy: 0.032, sz: 0.032 });
    noticeFrames.push({ x: nx, y: ny - nh * 0.5, z: nz + 0.022, sx: nw + 0.04, sy: 0.032, sz: 0.032 });
    noticeFrames.push({ x: nx - nw * 0.5, y: ny, z: nz + 0.022, sx: 0.032, sy: nh, sz: 0.032 });
    noticeFrames.push({ x: nx + nw * 0.5, y: ny, z: nz + 0.022, sx: 0.032, sy: nh, sz: 0.032 });
    noticePanels.push({ x: nx, y: ny, z: nz + 0.012, sx: nw - 0.02, sy: nh - 0.02, sz: 0.016 });
  }

  // 7. Courtyard Road & Lawn Concrete Curbs (bordyurlar)
  const cH = 0.14;
  const cW = 0.12;
  const cY = cH * 0.5;
  const addCurbRunX = (x0: number, x1: number, z: number) => {
    const len = x1 - x0;
    const segs = Math.max(1, Math.round(len / 2.0));
    const step = len / segs;
    for (let k = 0; k < segs; k++) {
      curbBoxes.push({ x: x0 + step * (k + 0.5), y: cY, z, sx: step - 0.015, sy: cH, sz: cW });
    }
  };
  const addCurbRunZ = (z0: number, z1: number, x: number) => {
    const len = z1 - z0;
    const segs = Math.max(1, Math.round(len / 2.0));
    const step = len / segs;
    for (let k = 0; k < segs; k++) {
      curbBoxes.push({ x, y: cY, z: z0 + step * (k + 0.5), sx: cW, sy: cH, sz: step - 0.015 });
    }
  };

  addCurbRunX(-92, -5.5, 52.94);
  addCurbRunX(5.5, 92, 52.94);
  addCurbRunX(-92, -5.5, 61.06);
  addCurbRunX(5.5, 92, 61.06);
  addCurbRunZ(24.06, 49.9, -5.08);
  addCurbRunZ(24.06, 49.9, 5.08);
  addCurbRunX(-30.08, -5.14, 24.06);
  addCurbRunX(5.14, 30.08, 24.06);
  addCurbRunZ(13.68, 24.06, -30.08);
  addCurbRunZ(13.68, 24.06, 30.08);
  addCurbRunX(-67.4, -30.08, 13.66);
  addCurbRunX(30.08, 66.8, 13.66);
  addCurbRunX(-67.4, -2.56, -41.94);
  addCurbRunX(2.56, 51.34, -41.94);
  addCurbRunX(54.66, 66.84, -41.94);
  addCurbRunX(-67.4, -22.06, -45.06);
  addCurbRunX(-1.94, 18.44, -45.06);
  addCurbRunX(22.06, 56.94, -45.06);

  const pushMesh = (
    list: BoxTransform[],
    mat: THREE.Material,
    opts?: { castShadow?: boolean; receiveShadow?: boolean; detailOnly?: boolean },
  ) => {
    const m = buildInstancedBoxes(list, mat, opts);
    if (!m) return;
    group.add(m);
    meshes.push(m);
    if (opts?.detailOnly) detailOnlyMeshes.push(m);
  };

  pushMesh(plintusBoxes, plintusMat, { castShadow: false, receiveShadow: true });
  pushMesh(sillBoxes, pvcSillMat, { castShadow: true, receiveShadow: true });
  pushMesh(radBodyBoxes, radiatorMat, { castShadow: true, receiveShadow: true });
  pushMesh(radFinBoxes, radiatorMat, { castShadow: false, receiveShadow: true, detailOnly: true });
  pushMesh(radValveBoxes, mats.gold ?? mats.rail, { castShadow: false, receiveShadow: true, detailOnly: true });
  pushMesh(socketPlates, switchPlateMat, { castShadow: false, receiveShadow: true, detailOnly: true });
  pushMesh(socketHoles, socketHoleMat, { castShadow: false, receiveShadow: false, detailOnly: true });
  pushMesh(ledBezels, ledBezelMat, { castShadow: false, receiveShadow: false });
  pushMesh(staticLedDiffusers, ledPanelMat, { castShadow: false, receiveShadow: false });
  pushMesh(noticeFrames, mats.rail, { castShadow: false, receiveShadow: true });
  pushMesh(noticePanels, corkBlankMat, { castShadow: false, receiveShadow: true });
  pushMesh(curbBoxes, mats.concrete, { castShadow: true, receiveShadow: true });

  const applyQuality = (q: QualityPreset) => {
    const showMicroDetails = q !== 'low';
    for (let i = 0; i < detailOnlyMeshes.length; i++) {
      detailOnlyMeshes[i].visible = showMicroDetails;
    }
  };
  applyQuality(initialQuality);

  const interactablesByZone = new Map<string, Array<import('../engine/interaction').Interactable>>();

  const applyZoneLighting = (zoneId: string, lit: boolean) => {
    zoneLit.set(zoneId, lit);

    const zLamps = lampsByZone.get(zoneId);
    if (zLamps && ledDiffusersOnMesh && ledDiffusersOffMesh) {
      for (let i = 0; i < zLamps.length; i++) {
        const l = zLamps[i];
        swDummy.position.set(l.x, l.y, l.z);
        swDummy.rotation.set(0, 0, 0);

        if (lit) {
          swDummy.scale.set(0.58, 0.014, 0.58);
          swDummy.updateMatrix();
          ledDiffusersOnMesh.setMatrixAt(l.instanceIdx, swDummy.matrix);

          swDummy.scale.set(0, 0, 0);
          swDummy.updateMatrix();
          ledDiffusersOffMesh.setMatrixAt(l.instanceIdx, swDummy.matrix);
        } else {
          swDummy.scale.set(0, 0, 0);
          swDummy.updateMatrix();
          ledDiffusersOnMesh.setMatrixAt(l.instanceIdx, swDummy.matrix);

          swDummy.scale.set(0.58, 0.014, 0.58);
          swDummy.updateMatrix();
          ledDiffusersOffMesh.setMatrixAt(l.instanceIdx, swDummy.matrix);
        }
      }
      ledDiffusersOnMesh.instanceMatrix.needsUpdate = true;
      ledDiffusersOffMesh.instanceMatrix.needsUpdate = true;
    }

    const zSwitches = switchesByZone.get(zoneId);
    if (zSwitches && switchRockerMesh) {
      swDummy.rotation.order = 'YXZ';
      for (let i = 0; i < zSwitches.length; i++) {
        const sw = zSwitches[i];
        swDummy.position.set(sw.rockerX, sw.rockerY, sw.rockerZ);
        swDummy.rotation.set(lit ? 0.16 : -0.16, sw.ry, 0);
        swDummy.scale.set(1, 1, 1);
        swDummy.updateMatrix();
        switchRockerMesh.setMatrixAt(sw.instanceIdx, swDummy.matrix);
      }
      switchRockerMesh.instanceMatrix.needsUpdate = true;
    }

    const items = interactablesByZone.get(zoneId);
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.icon = lit ? 'lightbulb' : 'lightbulb-off';
        it.state = lit ? 'on' : 'off';
        it.action = lit ? "Chiroqni o'chirish" : 'Chiroqni yoqish';
      }
    }
  };

  const registerLightSwitches = (
    registry: InteractionRegistry,
    _zones: ArchitecturalZone[],
    onToggle: (zoneId: string, lit: boolean) => void,
  ) => {
    for (let i = 0; i < switches.length; i++) {
      const sw = switches[i];
      if (sw.zoneId === 'global' || !lampsByZone.has(sw.zoneId)) continue;
      const pos = new THREE.Vector3(sw.x, sw.y, sw.z);
      const initLit = zoneLit.get(sw.zoneId) ?? true;
      const item: import('../engine/interaction').Interactable = {
        id: sw.id,
        kind: 'lightSwitch',
        position: pos,
        radius: 1.75,
        icon: initLit ? 'lightbulb' : 'lightbulb-off',
        state: initLit ? 'on' : 'off',
        action: initLit ? "Chiroqni o'chirish" : 'Chiroqni yoqish',
        label: 'Chiroq o‘chirgich',
        minDot: 0.76,
        wallMountIgnoreRadius: 0.05,
        facingX: sw.nx,
        facingZ: sw.nz,
        canUse: () => true,
        use: () => {
          const next = !(zoneLit.get(sw.zoneId) ?? true);
          applyZoneLighting(sw.zoneId, next);
          onToggle(sw.zoneId, next);
        },
      };
      const arr = interactablesByZone.get(sw.zoneId) ?? [];
      arr.push(item);
      interactablesByZone.set(sw.zoneId, arr);
      registry.register(item, [sw.zoneId]);
    }
  };

  const getZoneLightState = (x: number, y: number, z: number): ZoneLightState => {
    const zMatch = resolveArchitecturalZone(allZones, x, y + 1.1, z, 0);
    if (!zMatch || !zMatch.allowDimming || !zoneLit.has(zMatch.id)) {
      return { zoneId: null, lit: true, centerX: x, centerY: y + 2.5, centerZ: z };
    }
    const zObj = zoneById.get(zMatch.id)!;
    return {
      zoneId: zMatch.id,
      lit: zoneLit.get(zMatch.id) ?? true,
      centerX: (zObj.x0 + zObj.x1) * 0.5,
      centerY: zObj.y0 + 3.05,
      centerZ: (zObj.z0 + zObj.z1) * 0.5,
    };
  };

  return {
    group,
    setQuality: applyQuality,
    registerLightSwitches,
    getZoneLightState,
    dispose() {
      for (let i = 0; i < meshes.length; i++) {
        meshes[i].geometry.dispose();
      }
      for (let i = 0; i < ownedMaterials.length; i++) {
        ownedMaterials[i].dispose();
      }
    },
  };
}
