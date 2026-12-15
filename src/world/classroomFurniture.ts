import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface Stage2ModuleHandle {
  group: THREE.Group;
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
  // Remove extra attributes like uv2 if inconsistently present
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
 */
function createCurvedChairShellGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Contoured seat pan (beveled rounded slab with slight waterfall front edge)
  const seatShape = makeRoundedRectShape(0.38, 0.37, 0.055);
  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 8,
  });
  seatGeo.rotateX(Math.PI * 0.5);
  // Subtle ergonomic scoop along seat depth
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
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Rotate so shape width is along Z, height along Y, thickness along X
  backGeo.rotateY(Math.PI * 0.5);
  const bPos = backGeo.getAttribute('position');
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    // Gentle horizontal wrap curve (edges bend slightly forward toward +X) + 7° ergonomic recline
    const wrap = (z * z) * 0.95;
    const recline = -y * 0.12;
    bPos.setXYZ(i, x - 0.188 + wrap + recline, y + 0.725, z);
  }
  backGeo.computeVertexNormals();
  parts.push(backGeo);

  return safeMerge(parts);
}

/**
 * Builds the tubular steel 4-leg frame + rear backrest uprights for the student chair.
 */
function createChairFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = 0.011;

  // 4 tubular legs with slight outward stance (floor y = 0.016 .. 0.435)
  const legDefs: Array<[number, number, number, number]> = [
    [-0.165, -0.155, -0.185, -0.17],
    [-0.165, 0.155, -0.185, 0.17],
    [0.165, -0.155, 0.18, -0.17],
    [0.165, 0.155, 0.18, 0.17],
  ];
  for (const [tx, tz, bx, bz] of legDefs) {
    const curve = new THREE.LineCurve3(new THREE.Vector3(bx, 0.018, bz), new THREE.Vector3(tx, 0.435, tz));
    parts.push(new THREE.TubeGeometry(curve, 2, r, 7, false));
  }

  // Side horizontal stretchers & under-seat rails
  for (const side of [-1, 1]) {
    const railCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.165, 0.422, side * 0.155),
      new THREE.Vector3(0.165, 0.422, side * 0.155),
    );
    parts.push(new THREE.TubeGeometry(railCurve, 2, r * 0.95, 6, false));

    const lowCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.178, 0.145, side * 0.165),
      new THREE.Vector3(0.174, 0.145, side * 0.165),
    );
    parts.push(new THREE.TubeGeometry(lowCurve, 2, r * 0.85, 6, false));

    // Curved backrest upright tube rising from rear seat corner up behind backrest
    const backTube = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.165, 0.425, side * 0.125),
      new THREE.Vector3(-0.195, 0.56, side * 0.125),
      new THREE.Vector3(-0.205, 0.72, side * 0.125),
    ]);
    parts.push(new THREE.TubeGeometry(backTube, 5, r * 0.92, 6, false));
  }

  // Front & rear crossbars under seat
  const frontBar = new THREE.LineCurve3(new THREE.Vector3(0.145, 0.422, -0.155), new THREE.Vector3(0.145, 0.422, 0.155));
  const rearBar = new THREE.LineCurve3(new THREE.Vector3(-0.145, 0.422, -0.155), new THREE.Vector3(-0.145, 0.422, 0.155));
  parts.push(new THREE.TubeGeometry(frontBar, 2, r * 0.9, 6, false));
  parts.push(new THREE.TubeGeometry(rearBar, 2, r * 0.9, 6, false));

  return safeMerge(parts);
}

/** Plastic floor glides for the 4 student chair feet (flush at y = 0). */
function createChairFeetGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const coords: Array<[number, number]> = [
    [-0.185, -0.17],
    [-0.185, 0.17],
    [0.18, -0.17],
    [0.18, 0.17],
  ];
  for (const [fx, fz] of coords) {
    const cap = new THREE.CylinderGeometry(0.014, 0.016, 0.022, 8);
    cap.translate(fx, 0.011, fz);
    parts.push(cap);
  }
  return safeMerge(parts);
}

/**
 * Builds the 2-student school desk geometries (origin at floor center, local +X = toward teacher, Z = width 1.24m):
 * - Rounded-edge beveled laminate tabletop (2.5cm thick)
 * - Grey powder-coated steel tubular frame (side C-legs, rear crossbar, under-desk bag shelf, side bag hooks)
 * - Black plastic floor glide caps & modesty front panel
 */
function createDeskTopGeometry(): THREE.BufferGeometry {
  // Depth 0.52m along X, Width 1.24m along Z, thickness 2.5cm (0.025m) with rounded corners & bevels
  const shape = makeRoundedRectShape(0.52, 1.24, 0.032);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.017,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI * 0.5);
  // Top surface sits at y = 0.745, bottom at y = 0.720 (exact 2.5cm thick!)
  geo.translate(0, 0.741, 0);
  // Planar top-down UVs in meters so laminate wood grain looks crisp
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getZ(i) * 0.85, pos.getX(i) * 0.85);
  }
  return normalizeGeo(geo);
}

function createDeskFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const legW = 0.028;

  // Left & right side steel leg assemblies (horizontal floor runner + front & back upright tubes + top bracket)
  for (const side of [-1, 1]) {
    const z = side * 0.565;
    // Floor runner bar
    const runner = new THREE.BoxGeometry(0.46, 0.024, legW);
    runner.translate(0, 0.024, z);
    parts.push(runner);
    // Front & rear vertical steel uprights
    const upF = new THREE.BoxGeometry(legW, 0.695, legW);
    upF.translate(0.18, 0.372, z);
    parts.push(upF);
    const upR = new THREE.BoxGeometry(legW, 0.695, legW);
    upR.translate(-0.18, 0.372, z);
    parts.push(upR);
    // Under-top support arm
    const topArm = new THREE.BoxGeometry(0.44, 0.026, legW);
    topArm.translate(0, 0.706, z);
    parts.push(topArm);
    // Side backpack hook welded on outer leg
    const hook = new THREE.BoxGeometry(0.012, 0.012, 0.042);
    hook.translate(0.18, 0.6, z + side * 0.026);
    parts.push(hook);
  }

  // Structural rear crossbar connecting legs
  const cross = new THREE.BoxGeometry(0.024, 0.032, 1.12);
  cross.translate(-0.18, 0.24, 0);
  parts.push(cross);

  // Under-desk metal bag & textbook storage shelf (open toward seated students at +X)
  const shelfFloor = new THREE.BoxGeometry(0.34, 0.014, 1.1);
  shelfFloor.translate(-0.02, 0.575, 0);
  parts.push(shelfFloor);
  // Shelf rear lip & central divider bar
  const shelfBack = new THREE.BoxGeometry(0.012, 0.13, 1.1);
  shelfBack.translate(-0.19, 0.642, 0);
  parts.push(shelfBack);
  const shelfMid = new THREE.BoxGeometry(0.32, 0.09, 0.012);
  shelfMid.translate(-0.02, 0.625, 0);
  parts.push(shelfMid);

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

/**
 * Builds Stage 2 Part 1: Instanced realistic 2-student classroom desks,
 * curved ergonomic student chairs with subtle organic jitter, and desk stationery
 * (notebooks, textbooks, pens — hidden on Low quality).
 */
export function buildClassroomFurniture(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): Stage2ModuleHandle {
  const group = new THREE.Group();
  group.name = 'stage2-classroom-furniture';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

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
    color: 0xffffff, // tinted per-instance via setColorAt
    roughness: 0.52,
    metalness: 0.04,
    envMapIntensity: 0.55,
  });
  const modestyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted per-instance
    roughness: 0.56,
    metalness: 0.05,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f0,
    roughness: 0.88,
    metalness: 0.0,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted per-instance
    roughness: 0.62,
    metalness: 0.04,
  });
  const penMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted per-instance
    roughness: 0.35,
    metalness: 0.18,
  });
  disposables.push(deskFrameMat, chairFrameMat, plasticGlideMat, chairShellMat, modestyMat, paperMat, coverMat, penMat);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- 1. Instanced 2-Student Desks ---
  const desks = gb.studentDesks;
  if (desks.length > 0) {
    const topGeo = createDeskTopGeometry();
    const frameGeo = createDeskFrameGeometry();
    const feetGeo = createDeskFeetGeometry();
    const modGeo = new THREE.BoxGeometry(0.016, 0.34, 1.1);
    modGeo.translate(-0.21, 0.54, 0);
    disposables.push(topGeo, frameGeo, feetGeo, modGeo);

    const topInst = new THREE.InstancedMesh(topGeo, mats.desk, desks.length);
    const frameInst = new THREE.InstancedMesh(frameGeo, deskFrameMat, desks.length);
    const feetInst = new THREE.InstancedMesh(feetGeo, plasticGlideMat, desks.length);
    const modInst = new THREE.InstancedMesh(modGeo, modestyMat, desks.length);

    topInst.castShadow = true;
    topInst.receiveShadow = true;
    frameInst.castShadow = true;
    frameInst.receiveShadow = true;
    modInst.receiveShadow = true;

    for (let i = 0; i < desks.length; i++) {
      const d = desks[i];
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
    }
    topInst.instanceMatrix.needsUpdate = true;
    frameInst.instanceMatrix.needsUpdate = true;
    feetInst.instanceMatrix.needsUpdate = true;
    modInst.instanceMatrix.needsUpdate = true;
    if (modInst.instanceColor) modInst.instanceColor.needsUpdate = true;
    topInst.frustumCulled = false;
    frameInst.frustumCulled = false;
    feetInst.frustumCulled = false;
    modInst.frustumCulled = false;

    group.add(topInst, frameInst, feetInst, modInst);

    // --- 2. Desktop Stationery Details (Notebooks, Textbooks, Pens — hidden on Low) ---
    const bookPlacements: Array<{ x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number; hex: number }> = [];
    const pagePlacements: Array<{ x: number; y: number; z: number; yaw: number; sx: number; sz: number }> = [];
    const penPlacements: Array<{ x: number; y: number; z: number; yaw: number; hex: number }> = [];

    const coverPalette = [0x2563eb, 0x16a34a, 0xdc2626, 0xd97706, 0x0f766e, 0x6d28d9, 0x334155];
    const penPalette = [0x1d4ed8, 0x111827, 0xdc2626, 0x15803d];

    for (let i = 0; i < desks.length; i++) {
      const d = desks[i];
      const cos = Math.cos(d.yaw);
      const sin = Math.sin(d.yaw);
      const toWorld = (lx: number, lz: number): [number, number] => [
        d.x + lx * cos + lz * sin,
        d.z - lx * sin + lz * cos,
      ];

      // Up to 2 student spots per desk (left z=-0.31, right z=+0.31)
      for (let slot = 0; slot < 2; slot++) {
        const seed = d.seed * 7.3 + slot * 19.1 + i * 3.7;
        const r0 = seededRand(seed);
        if (r0 < 0.34) continue; // Keep ~1/3 of seats cleanly tidy

        const baseZ = slot === 0 ? -0.31 : 0.31;
        const lx = (seededRand(seed + 1) - 0.5) * 0.12;
        const lz = baseZ + (seededRand(seed + 2) - 0.5) * 0.14;
        const rot = d.yaw + (seededRand(seed + 3) - 0.5) * 0.38;
        const [wx, wz] = toWorld(lx, lz);
        const topY = d.y + 0.745;

        const isOpenNotebook = r0 > 0.68;
        if (isOpenNotebook) {
          // Open notebook cover + bright white pages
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
          // Closed textbook or stacked pair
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

        // Pen resting beside notebook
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

    if (bookPlacements.length > 0) {
      const bookGeo = new THREE.BoxGeometry(1, 1, 1);
      disposables.push(bookGeo);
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
      bookInst.instanceMatrix.needsUpdate = true;
      if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
      bookInst.frustumCulled = false;
      detailMeshes.push(bookInst);
      group.add(bookInst);
    }

    if (pagePlacements.length > 0) {
      const pageGeo = new THREE.BoxGeometry(1, 0.004, 1);
      disposables.push(pageGeo);
      const pageInst = new THREE.InstancedMesh(pageGeo, paperMat, pagePlacements.length);
      for (let i = 0; i < pagePlacements.length; i++) {
        const p = pagePlacements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(p.sx, 1, p.sz);
        dummy.updateMatrix();
        pageInst.setMatrixAt(i, dummy.matrix);
      }
      pageInst.instanceMatrix.needsUpdate = true;
      pageInst.frustumCulled = false;
      detailMeshes.push(pageInst);
      group.add(pageInst);
    }

    if (penPlacements.length > 0) {
      const penGeo = new THREE.CylinderGeometry(0.0042, 0.0038, 0.142, 6);
      penGeo.rotateZ(Math.PI * 0.5);
      disposables.push(penGeo);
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
      penInst.instanceMatrix.needsUpdate = true;
      if (penInst.instanceColor) penInst.instanceColor.needsUpdate = true;
      penInst.frustumCulled = false;
      detailMeshes.push(penInst);
      group.add(penInst);
    }
  }

  // --- 3. Instanced Ergonomic Curved Student Chairs ---
  const chairs = gb.studentChairs;
  if (chairs.length > 0) {
    const shellGeo = createCurvedChairShellGeometry();
    const frameGeo = createChairFrameGeometry();
    const feetGeo = createChairFeetGeometry();
    disposables.push(shellGeo, frameGeo, feetGeo);

    const shellInst = new THREE.InstancedMesh(shellGeo, chairShellMat, chairs.length);
    const frameInst = new THREE.InstancedMesh(frameGeo, chairFrameMat, chairs.length);
    const feetInst = new THREE.InstancedMesh(feetGeo, plasticGlideMat, chairs.length);

    shellInst.castShadow = true;
    shellInst.receiveShadow = true;
    frameInst.castShadow = true;

    for (let i = 0; i < chairs.length; i++) {
      const c = chairs[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.setScalar(c.scale);
      dummy.updateMatrix();
      shellInst.setMatrixAt(i, dummy.matrix);
      frameInst.setMatrixAt(i, dummy.matrix);
      feetInst.setMatrixAt(i, dummy.matrix);
      color.setHex(c.colorHex);
      shellInst.setColorAt(i, color);
    }
    shellInst.instanceMatrix.needsUpdate = true;
    frameInst.instanceMatrix.needsUpdate = true;
    feetInst.instanceMatrix.needsUpdate = true;
    if (shellInst.instanceColor) shellInst.instanceColor.needsUpdate = true;
    shellInst.frustumCulled = false;
    frameInst.frustumCulled = false;
    feetInst.frustumCulled = false;

    group.add(shellInst, frameInst, feetInst);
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
