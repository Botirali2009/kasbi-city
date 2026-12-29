import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder, StudentChairSpec, StudentDeskSpec } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import {
  buildRoomChunkRecord,
  classifyRoomBucket,
  finalizeInstancedMesh,
  type RoomBucketInfo,
  type RoomCullChunk,
} from './roomPartition';

export interface Stage2ModuleHandle {
  group: THREE.Group;
  cullChunks?: RoomCullChunk[];
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Creates a rounded-rectangle 2D shape centered at (0, 0) for extruded tabletops & chair shells. */
function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/** Strips non-indexed/mismatched attributes cleanly so mergeGeometries never fails. */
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
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  return merged;
}

/**
 * Builds an ergonomic curved school chair seat + contoured lumbar backrest shell
 * (origin at floor center, local +X = forward direction the student faces).
 * Supports both full close-up detail (bevelSegments=2, curveSegments=8) and
 * distant (>12m) lightweight variant (bevelSegments=1, curveSegments=4) with identical shape!
 */
function createCurvedChairShellGeometry(distantLod: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bevelSegments = distantLod ? 1 : 2;
  const curveSegments = distantLod ? 4 : 8;

  // 1. Contoured seat pan (beveled rounded slab with slight waterfall front edge)
  const seatShape = makeRoundedRectShape(0.38, 0.37, 0.055);
  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments,
    curveSegments,
  });
  seatGeo.rotateX(Math.PI * 0.5);
  const sPos = seatGeo.getAttribute('position');
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    const y = sPos.getY(i);
    const scoop = -(1 - Math.min(1, (z * z) / (0.19 * 0.19))) * 0.008;
    const waterfall = x > 0.12 ? -Math.pow((x - 0.12) / 0.09, 2) * 0.012 : 0;
    sPos.setY(i, y + 0.448 + scoop + waterfall);
  }
  seatGeo.computeVertexNormals();
  parts.push(seatGeo);

  // 2. Curved lumbar backrest shell (curved around Y so it hugs the student's back!)
  const backShape = makeRoundedRectShape(0.37, 0.22, 0.045);
  const backGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments,
    curveSegments,
  });
  backGeo.rotateY(Math.PI * 0.5);
  const bPos = backGeo.getAttribute('position');
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const wrap = z * z * 0.95;
    const recline = -y * 0.12;
    bPos.setXYZ(i, x - 0.188 + wrap + recline, y + 0.725, z);
  }
  backGeo.computeVertexNormals();
  parts.push(backGeo);

  return safeMerge(parts);
}

/**
 * Builds the tubular steel 4-leg frame + rear backrest uprights for the student chair.
 * Close-up: radialSegments 7/6; Distant (>12m): radialSegments 4, tubularSegments 1/3 (~340 total tris/chair).
 */
function createChairFrameGeometry(distantLod: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = 0.011;
  const legRadial = distantLod ? 4 : 7;
  const railRadial = distantLod ? 4 : 6;
  const lineSteps = distantLod ? 1 : 2;
  const backSteps = distantLod ? 3 : 5;

  const legDefs: Array<[number, number, number, number]> = [
    [-0.165, -0.155, -0.185, -0.17],
    [-0.165, 0.155, -0.185, 0.17],
    [0.165, -0.155, 0.18, -0.17],
    [0.165, 0.155, 0.18, 0.17],
  ];
  for (const [tx, tz, bx, bz] of legDefs) {
    const curve = new THREE.LineCurve3(new THREE.Vector3(bx, 0.018, bz), new THREE.Vector3(tx, 0.435, tz));
    parts.push(new THREE.TubeGeometry(curve, lineSteps, r, legRadial, false));
  }

  for (const side of [-1, 1]) {
    const railCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.165, 0.422, side * 0.155),
      new THREE.Vector3(0.165, 0.422, side * 0.155),
    );
    parts.push(new THREE.TubeGeometry(railCurve, lineSteps, r * 0.95, railRadial, false));

    const lowCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.178, 0.145, side * 0.165),
      new THREE.Vector3(0.174, 0.145, side * 0.165),
    );
    parts.push(new THREE.TubeGeometry(lowCurve, lineSteps, r * 0.85, railRadial, false));

    const backTube = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.165, 0.425, side * 0.125),
      new THREE.Vector3(-0.195, 0.56, side * 0.125),
      new THREE.Vector3(-0.205, 0.72, side * 0.125),
    ]);
    parts.push(new THREE.TubeGeometry(backTube, backSteps, r * 0.92, railRadial, false));
  }

  if (!distantLod) {
    const frontBar = new THREE.LineCurve3(
      new THREE.Vector3(0.145, 0.422, -0.155),
      new THREE.Vector3(0.145, 0.422, 0.155),
    );
    const rearBar = new THREE.LineCurve3(
      new THREE.Vector3(-0.145, 0.422, -0.155),
      new THREE.Vector3(-0.145, 0.422, 0.155),
    );
    parts.push(new THREE.TubeGeometry(frontBar, 2, r * 0.9, 6, false));
    parts.push(new THREE.TubeGeometry(rearBar, 2, r * 0.9, 6, false));
  }

  return safeMerge(parts);
}

/** Plastic floor glides for the 4 student chair feet (flush at y = 0). */
function createChairFeetGeometry(distantLod: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = distantLod ? 4 : 8;
  const coords: Array<[number, number]> = [
    [-0.185, -0.17],
    [-0.185, 0.17],
    [0.18, -0.17],
    [0.18, 0.17],
  ];
  for (const [fx, fz] of coords) {
    const cap = new THREE.CylinderGeometry(0.014, 0.016, 0.022, segs, 1, distantLod);
    cap.translate(fx, 0.011, fz);
    parts.push(cap);
  }
  return safeMerge(parts);
}

/**
 * Builds the 2-student school desk tabletop (rounded-edge beveled laminate, 2.5cm thick).
 */
function createDeskTopGeometry(distantLod: boolean): THREE.BufferGeometry {
  const shape = makeRoundedRectShape(0.52, 1.24, 0.032);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.017,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: distantLod ? 1 : 2,
    curveSegments: distantLod ? 4 : 8,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0.741, 0);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getZ(i) * 0.85, pos.getX(i) * 0.85);
  }
  return normalizeGeo(geo);
}

function createDeskFrameGeometry(distantLod: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const legW = 0.028;

  for (const side of [-1, 1]) {
    const z = side * 0.565;
    const runner = new THREE.BoxGeometry(0.46, 0.024, legW);
    runner.translate(0, 0.024, z);
    parts.push(runner);
    const upF = new THREE.BoxGeometry(legW, 0.695, legW);
    upF.translate(0.18, 0.372, z);
    parts.push(upF);
    const upR = new THREE.BoxGeometry(legW, 0.695, legW);
    upR.translate(-0.18, 0.372, z);
    parts.push(upR);
    if (!distantLod) {
      const topArm = new THREE.BoxGeometry(0.44, 0.026, legW);
      topArm.translate(0, 0.706, z);
      parts.push(topArm);
      const hook = new THREE.BoxGeometry(0.012, 0.012, 0.042);
      hook.translate(0.18, 0.6, z + side * 0.026);
      parts.push(hook);
    }
  }

  const cross = new THREE.BoxGeometry(0.024, 0.032, 1.12);
  cross.translate(-0.18, 0.24, 0);
  parts.push(cross);

  const shelfFloor = new THREE.BoxGeometry(0.34, 0.014, 1.1);
  shelfFloor.translate(-0.02, 0.575, 0);
  parts.push(shelfFloor);

  if (!distantLod) {
    const shelfBack = new THREE.BoxGeometry(0.012, 0.13, 1.1);
    shelfBack.translate(-0.19, 0.642, 0);
    parts.push(shelfBack);
    const shelfMid = new THREE.BoxGeometry(0.32, 0.09, 0.012);
    shelfMid.translate(-0.02, 0.625, 0);
    parts.push(shelfMid);
  }

  return safeMerge(parts);
}

function createDeskFeetGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = side * 0.565;
    for (const fx of [-0.215, 0.215]) {
      const cap = new THREE.BoxGeometry(0.045, 0.018, 0.036);
      cap.translate(fx, 0.009, z);
      parts.push(cap);
    }
  }
  return safeMerge(parts);
}

interface RoomBucketData {
  info: RoomBucketInfo;
  desks: Array<{ spec: StudentDeskSpec; origIndex: number }>;
  chairs: StudentChairSpec[];
}

/**
 * Builds Stage 2 Part 1 (Per-Room Partitioned + 12m Distance LOD):
 * - Every room gets its own THREE.Group and InstancedMeshes with exact computeBoundingSphere()
 * - Close rooms (<= 12m) always render full detailed ergonomic chairs & desks
 * - Distant rooms (> 12m) swap geometry to lightweight curved LOD variants (~340 tris/chair)
 */
export function buildClassroomFurniture(
  gb: Pick<GeometryBuilder, 'rooms' | 'studentDesks' | 'studentChairs'>,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): Stage2ModuleHandle {
  const group = new THREE.Group();
  group.name = 'stage2-classroom-furniture';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];
  const cullChunks: RoomCullChunk[] = [];

  // Shared calibrated PBR materials
  const deskFrameMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a0,
    roughness: 0.32,
    metalness: 0.8,
    envMapIntensity: 1.0,
  });
  const chairFrameMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.05,
  });
  const plasticGlideMat = new THREE.MeshStandardMaterial({
    color: 0x1d2228,
    roughness: 0.72,
    metalness: 0.05,
  });
  const chairShellMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.04,
    envMapIntensity: 0.55,
  });
  const modestyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.05,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f0,
    roughness: 0.88,
    metalness: 0.0,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.04,
  });
  const penMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.18,
  });
  disposables.push(deskFrameMat, chairFrameMat, plasticGlideMat, chairShellMat, modestyMat, paperMat, coverMat, penMat);

  // Shared Full-Detail & Distant-LOD (>12m) Geometries
  const deskTopHi = createDeskTopGeometry(false);
  const deskTopLo = createDeskTopGeometry(true);
  const deskFrameHi = createDeskFrameGeometry(false);
  const deskFrameLo = createDeskFrameGeometry(true);
  const deskFeetGeo = createDeskFeetGeometry();
  const modGeo = new THREE.BoxGeometry(0.016, 0.34, 1.1);
  modGeo.translate(-0.21, 0.54, 0);

  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const pageGeo = new THREE.BoxGeometry(1, 0.004, 1);
  const penGeo = new THREE.CylinderGeometry(0.0042, 0.0038, 0.142, 6);
  penGeo.rotateZ(Math.PI * 0.5);

  const chairShellHi = createCurvedChairShellGeometry(false);
  const chairShellLo = createCurvedChairShellGeometry(true);
  const chairFrameHi = createChairFrameGeometry(false);
  const chairFrameLo = createChairFrameGeometry(true);
  const chairFeetHi = createChairFeetGeometry(false);
  const chairFeetLo = createChairFeetGeometry(true);

  disposables.push(
    deskTopHi,
    deskTopLo,
    deskFrameHi,
    deskFrameLo,
    deskFeetGeo,
    modGeo,
    bookGeo,
    pageGeo,
    penGeo,
    chairShellHi,
    chairShellLo,
    chairFrameHi,
    chairFrameLo,
    chairFeetHi,
    chairFeetLo,
  );

  // Partition all desks & chairs into per-room buckets
  const buckets = new Map<string, RoomBucketData>();
  const getBucket = (x: number, y: number, z: number): RoomBucketData => {
    const info = classifyRoomBucket(gb.rooms, x, y, z);
    let b = buckets.get(info.id);
    if (!b) {
      b = { info, desks: [], chairs: [] };
      buckets.set(info.id, b);
    }
    return b;
  };

  for (let i = 0; i < gb.studentDesks.length; i++) {
    const d = gb.studentDesks[i];
    getBucket(d.x, d.y, d.z).desks.push({ spec: d, origIndex: i });
  }
  for (let i = 0; i < gb.studentChairs.length; i++) {
    const c = gb.studentChairs[i];
    getBucket(c.x, c.y, c.z).chairs.push(c);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const coverPalette = [0x2563eb, 0x16a34a, 0xdc2626, 0xd97706, 0x0f766e, 0x6d28d9, 0x334155];
  const penPalette = [0x1d4ed8, 0x111827, 0xdc2626, 0x15803d];

  buckets.forEach((bucket) => {
    const roomGroup = new THREE.Group();
    roomGroup.name = `furn-${bucket.info.id}`;

    let topInst: THREE.InstancedMesh | null = null;
    let frameInst: THREE.InstancedMesh | null = null;
    let shellInst: THREE.InstancedMesh | null = null;
    let chairFrameInst: THREE.InstancedMesh | null = null;
    let chairFeetInst: THREE.InstancedMesh | null = null;

    // --- 1. Per-Room Desks + Stationery ---
    if (bucket.desks.length > 0) {
      const count = bucket.desks.length;
      topInst = new THREE.InstancedMesh(deskTopHi, mats.desk, count);
      frameInst = new THREE.InstancedMesh(deskFrameHi, deskFrameMat, count);
      const feetInst = new THREE.InstancedMesh(deskFeetGeo, plasticGlideMat, count);
      const modInst = new THREE.InstancedMesh(modGeo, modestyMat, count);

      topInst.castShadow = true;
      topInst.receiveShadow = true;
      frameInst.castShadow = true;
      frameInst.receiveShadow = true;
      modInst.receiveShadow = true;

      const bookPlacements: Array<{ x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number; hex: number }> = [];
      const pagePlacements: Array<{ x: number; y: number; z: number; yaw: number; sx: number; sz: number }> = [];
      const penPlacements: Array<{ x: number; y: number; z: number; yaw: number; hex: number }> = [];

      for (let i = 0; i < count; i++) {
        const { spec: d, origIndex } = bucket.desks[i];
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, d.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        topInst.setMatrixAt(i, dummy.matrix);
        frameInst.setMatrixAt(i, dummy.matrix);
        feetInst.setMatrixAt(i, dummy.matrix);
        modInst.setMatrixAt(i, dummy.matrix);
        color.setHex(d.accentHex);
        modInst.setColorAt(i, color);

        const cos = Math.cos(d.yaw);
        const sin = Math.sin(d.yaw);
        const toWorld = (lx: number, lz: number): [number, number] => [
          d.x + lx * cos + lz * sin,
          d.z - lx * sin + lz * cos,
        ];

        for (let slot = 0; slot < 2; slot++) {
          const seed = d.seed * 7.3 + slot * 19.1 + origIndex * 3.7;
          const r0 = seededRand(seed);
          if (r0 < 0.34) continue;

          const baseZ = slot === 0 ? -0.31 : 0.31;
          const lx = (seededRand(seed + 1) - 0.5) * 0.12;
          const lz = baseZ + (seededRand(seed + 2) - 0.5) * 0.14;
          const rot = d.yaw + (seededRand(seed + 3) - 0.5) * 0.38;
          const [wx, wz] = toWorld(lx, lz);
          const topY = d.y + 0.745;

          if (r0 > 0.68) {
            bookPlacements.push({
              x: wx,
              y: topY + 0.003,
              z: wz,
              yaw: rot,
              sx: 0.21,
              sy: 0.006,
              sz: 0.29,
              hex: coverPalette[Math.floor(seededRand(seed + 4) * coverPalette.length)],
            });
            pagePlacements.push({
              x: wx,
              y: topY + 0.0075,
              z: wz,
              yaw: rot,
              sx: 0.195,
              sz: 0.272,
            });
          } else {
            const thick = 0.016 + seededRand(seed + 5) * 0.014;
            bookPlacements.push({
              x: wx,
              y: topY + thick * 0.5,
              z: wz,
              yaw: rot,
              sx: 0.175,
              sy: thick,
              sz: 0.235,
              hex: coverPalette[Math.floor(seededRand(seed + 4) * coverPalette.length)],
            });
          }

          if (seededRand(seed + 6) > 0.32) {
            const [px, pz] = toWorld(lx + 0.04, lz + 0.16);
            penPlacements.push({
              x: px,
              y: topY + 0.0045,
              z: pz,
              yaw: rot + 0.45 + (seededRand(seed + 7) - 0.5) * 0.6,
              hex: penPalette[Math.floor(seededRand(seed + 8) * penPalette.length)],
            });
          }
        }
      }

      finalizeInstancedMesh(topInst);
      finalizeInstancedMesh(frameInst);
      finalizeInstancedMesh(feetInst);
      finalizeInstancedMesh(modInst);
      roomGroup.add(topInst, frameInst, feetInst, modInst);

      if (bookPlacements.length > 0) {
        const bookInst = new THREE.InstancedMesh(bookGeo, coverMat, bookPlacements.length);
        for (let i = 0; i < bookPlacements.length; i++) {
          const b = bookPlacements[i];
          dummy.position.set(b.x, b.y, b.z);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(b.sx, b.sy, b.sz);
          dummy.updateMatrix();
          bookInst.setMatrixAt(i, dummy.matrix);
          color.setHex(b.hex);
          bookInst.setColorAt(i, color);
        }
        finalizeInstancedMesh(bookInst);
        detailMeshes.push(bookInst);
        roomGroup.add(bookInst);
      }

      if (pagePlacements.length > 0) {
        const pageInst = new THREE.InstancedMesh(pageGeo, paperMat, pagePlacements.length);
        for (let i = 0; i < pagePlacements.length; i++) {
          const p = pagePlacements[i];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(p.sx, 1, p.sz);
          dummy.updateMatrix();
          pageInst.setMatrixAt(i, dummy.matrix);
        }
        finalizeInstancedMesh(pageInst);
        detailMeshes.push(pageInst);
        roomGroup.add(pageInst);
      }

      if (penPlacements.length > 0) {
        const penInst = new THREE.InstancedMesh(penGeo, penMat, penPlacements.length);
        for (let i = 0; i < penPlacements.length; i++) {
          const p = penPlacements[i];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          penInst.setMatrixAt(i, dummy.matrix);
          color.setHex(p.hex);
          penInst.setColorAt(i, color);
        }
        finalizeInstancedMesh(penInst);
        detailMeshes.push(penInst);
        roomGroup.add(penInst);
      }
    }

    // --- 2. Per-Room Ergonomic Curved Student Chairs ---
    if (bucket.chairs.length > 0) {
      const count = bucket.chairs.length;
      shellInst = new THREE.InstancedMesh(chairShellHi, chairShellMat, count);
      chairFrameInst = new THREE.InstancedMesh(chairFrameHi, chairFrameMat, count);
      chairFeetInst = new THREE.InstancedMesh(chairFeetHi, plasticGlideMat, count);

      shellInst.castShadow = true;
      shellInst.receiveShadow = true;
      chairFrameInst.castShadow = true;

      for (let i = 0; i < count; i++) {
        const c = bucket.chairs[i];
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        shellInst.setMatrixAt(i, dummy.matrix);
        chairFrameInst.setMatrixAt(i, dummy.matrix);
        chairFeetInst.setMatrixAt(i, dummy.matrix);
        color.setHex(c.colorHex);
        shellInst.setColorAt(i, color);
      }
      finalizeInstancedMesh(shellInst);
      finalizeInstancedMesh(chairFrameInst);
      finalizeInstancedMesh(chairFeetInst);
      roomGroup.add(shellInst, chairFrameInst, chairFeetInst);
    }

    group.add(roomGroup);

    // Distance LOD switcher (>12m swaps to lightweight curved geometry, <=12m always full detail)
    const tInst = topInst;
    const fInst = frameInst;
    const sInst = shellInst;
    const cfInst = chairFrameInst;
    const cftInst = chairFeetInst;
    const setLod = (distant: boolean) => {
      if (tInst) tInst.geometry = distant ? deskTopLo : deskTopHi;
      if (fInst) fInst.geometry = distant ? deskFrameLo : deskFrameHi;
      if (sInst) sInst.geometry = distant ? chairShellLo : chairShellHi;
      if (cfInst) cfInst.geometry = distant ? chairFrameLo : chairFrameHi;
      if (cftInst) cftInst.geometry = distant ? chairFeetLo : chairFeetHi;
    };

    cullChunks.push(
      buildRoomChunkRecord(bucket.info.id, bucket.info.floorBand, bucket.info.isOpenArea, roomGroup, setLod),
    );
  });

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
  };
  applyQuality(initialQuality);

  return {
    group,
    cullChunks,
    setQuality: applyQuality,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
