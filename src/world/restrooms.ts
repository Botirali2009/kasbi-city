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

/**
 * Sculpted ceramic toilet (origin at wall floor center, local +Z projects forward into stall):
 * - LatheGeometry tapered pedestal + rounded oval bowl
 * - Sculpted seat ring & raised rim
 * - Back ceramic cistern tank with rounded lid
 */
function createToiletCeramicGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. LatheGeometry pedestal & bowl silhouette
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.14, 0.05),
    new THREE.Vector2(0.105, 0.16),
    new THREE.Vector2(0.125, 0.25),
    new THREE.Vector2(0.185, 0.34),
    new THREE.Vector2(0.195, 0.405),
    new THREE.Vector2(0.17, 0.41),
    new THREE.Vector2(0.135, 0.36),
    new THREE.Vector2(0.08, 0.26),
    new THREE.Vector2(0.0, 0.24),
  ];
  const bowl = new THREE.LatheGeometry(pts, 20);
  bowl.scale(0.92, 1.0, 1.24);
  bowl.translate(0, 0, 0.38);
  parts.push(bowl);

  // 2. Seat ring resting on bowl rim
  const seat = new THREE.TorusGeometry(0.165, 0.022, 8, 20);
  seat.rotateX(Math.PI * 0.5);
  seat.scale(0.95, 0.72, 1.22);
  seat.translate(0, 0.422, 0.385);
  parts.push(seat);

  // 3. Rear ceramic connector bridge + cistern tank + beveled lid
  const bridge = new THREE.BoxGeometry(0.28, 0.38, 0.24);
  bridge.translate(0, 0.2, 0.16);
  parts.push(bridge);

  const tank = new THREE.BoxGeometry(0.36, 0.4, 0.18);
  tank.translate(0, 0.61, 0.11);
  parts.push(tank);

  const lid = new THREE.BoxGeometry(0.38, 0.032, 0.2);
  lid.translate(0, 0.822, 0.11);
  parts.push(lid);

  return safeMerge(parts);
}

/** Chrome dual-flush button on top of cistern tank. */
function createToiletChromeGeo(): THREE.BufferGeometry {
  const btn = new THREE.CylinderGeometry(0.024, 0.024, 0.016, 12);
  btn.translate(0, 0.844, 0.11);
  return normalizeGeo(btn);
}

/** Wall-mounted ceramic urinal (origin at wall floor, +Z projects forward). */
function createUrinalCeramicGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Sculpted shell back & basin
  const shell = new THREE.SphereGeometry(0.18, 16, 12);
  shell.scale(0.92, 1.65, 0.95);
  shell.translate(0, 0.86, 0.14);
  parts.push(shell);

  // Lower trap shroud
  const shroud = new THREE.CylinderGeometry(0.08, 0.055, 0.24, 12);
  shroud.translate(0, 0.56, 0.11);
  parts.push(shroud);

  return safeMerge(parts);
}

/** Chrome top sensor flush valve for wall urinal. */
function createUrinalChromeGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pipe = new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8);
  pipe.translate(0, 1.2, 0.08);
  parts.push(pipe);
  const sensor = new THREE.BoxGeometry(0.075, 0.075, 0.028);
  sensor.translate(0, 1.32, 0.02);
  parts.push(sensor);
  return safeMerge(parts);
}

/** Recessed oval ceramic washbasin + counter rim (origin at sink center on countertop Y, +Z toward user). */
function createSinkBasinGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.09),
    new THREE.Vector2(0.11, -0.085),
    new THREE.Vector2(0.175, -0.03),
    new THREE.Vector2(0.195, 0.018),
    new THREE.Vector2(0.22, 0.022),
    new THREE.Vector2(0.22, 0.0),
  ];
  const basin = new THREE.LatheGeometry(pts, 20);
  basin.scale(1.18, 1, 0.88);
  return normalizeGeo(basin);
}

/** Curved chrome automatic sensor faucet + drain strainer (origin at sink center on countertop Y). */
function createSensorFaucetGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Faucet base flange at rear edge of sink (z = -0.175)
  const base = new THREE.CylinderGeometry(0.022, 0.025, 0.032, 12);
  base.translate(0, 0.016, -0.175);
  parts.push(base);

  // Curved swan-neck sensor spout reaching forward over basin
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.025, -0.175),
    new THREE.Vector3(0, 0.125, -0.165),
    new THREE.Vector3(0, 0.155, -0.105),
    new THREE.Vector3(0, 0.125, -0.055),
  ]);
  parts.push(new THREE.TubeGeometry(spoutCurve, 10, 0.012, 8, false));

  // Chrome center drain ring inside basin
  const drain = new THREE.CylinderGeometry(0.024, 0.024, 0.008, 12);
  drain.translate(0, -0.082, 0);
  parts.push(drain);

  return safeMerge(parts);
}

/**
 * Builds Stage 2 Part 6: Realistic InstancedMesh Restroom Fixtures for all indoor & rear restrooms:
 * - Sculpted ceramic toilets (LatheGeometry bowl, seat ring, cistern, chrome dual-flush button)
 * - Sculpted ceramic boys' urinals with chrome sensor flush valves
 * - Recessed ceramic washbasins with curved chrome sensor faucets
 * - Wall automatic hand dryers, liquid soap dispensers, paper towel boxes, stainless pedal bins,
 *   ceiling ventilation grilles, and occupied/vacant cubicle indicator latches!
 */
export function buildRestroomFixtures(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): Stage2ModuleHandle {
  const group = new THREE.Group();
  group.name = 'stage2-restroom-fixtures';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f8,
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dfe6,
    roughness: 0.14,
    metalness: 0.94,
    envMapIntensity: 1.35,
  });
  const dispenserMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaef,
    roughness: 0.3,
    metalness: 0.18,
  });
  const latchIndMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted red/green per instance
    roughness: 0.25,
    metalness: 0.1,
  });
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0xcfd5dc,
    roughness: 0.55,
    metalness: 0.35,
  });

  disposables.push(ceramicMat, chromeMat, dispenserMat, latchIndMat, ventMat);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- 1. Sculpted Ceramic Toilets ---
  const toilets = gb.restroomToilets;
  if (toilets.length > 0) {
    const tGeo = createToiletCeramicGeo();
    const cGeo = createToiletChromeGeo();
    disposables.push(tGeo, cGeo);

    const tInst = new THREE.InstancedMesh(tGeo, ceramicMat, toilets.length);
    const cInst = new THREE.InstancedMesh(cGeo, chromeMat, toilets.length);
    tInst.castShadow = true;
    tInst.receiveShadow = true;

    for (let i = 0; i < toilets.length; i++) {
      const f = toilets[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      cInst.setMatrixAt(i, dummy.matrix);
    }
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    tInst.frustumCulled = false;
    cInst.frustumCulled = false;
    group.add(tInst, cInst);
  }

  // --- 2. Boys' Wall-Mounted Ceramic Urinals ---
  const urinals = gb.restroomUrinals;
  if (urinals.length > 0) {
    const uGeo = createUrinalCeramicGeo();
    const ucGeo = createUrinalChromeGeo();
    disposables.push(uGeo, ucGeo);

    const uInst = new THREE.InstancedMesh(uGeo, ceramicMat, urinals.length);
    const ucInst = new THREE.InstancedMesh(ucGeo, chromeMat, urinals.length);
    uInst.castShadow = true;
    uInst.receiveShadow = true;

    for (let i = 0; i < urinals.length; i++) {
      const u = urinals[i];
      dummy.position.set(u.x, u.y, u.z);
      dummy.rotation.set(0, u.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      uInst.setMatrixAt(i, dummy.matrix);
      ucInst.setMatrixAt(i, dummy.matrix);
    }
    uInst.instanceMatrix.needsUpdate = true;
    ucInst.instanceMatrix.needsUpdate = true;
    uInst.frustumCulled = false;
    ucInst.frustumCulled = false;
    group.add(uInst, ucInst);
  }

  // --- 3. Recessed Ceramic Washbasins + Curved Chrome Sensor Faucets ---
  const sinks = gb.restroomSinks;
  if (sinks.length > 0) {
    const bGeo = createSinkBasinGeo();
    const fGeo = createSensorFaucetGeo();
    disposables.push(bGeo, fGeo);

    const bInst = new THREE.InstancedMesh(bGeo, ceramicMat, sinks.length);
    const fInst = new THREE.InstancedMesh(fGeo, chromeMat, sinks.length);
    bInst.receiveShadow = true;

    for (let i = 0; i < sinks.length; i++) {
      const s = sinks[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      fInst.setMatrixAt(i, dummy.matrix);
    }
    bInst.instanceMatrix.needsUpdate = true;
    fInst.instanceMatrix.needsUpdate = true;
    bInst.frustumCulled = false;
    fInst.frustumCulled = false;
    group.add(bInst, fInst);
  }

  // --- 4. Restroom Extras (Hand Dryers, Soap Dispensers, Paper Towel Boxes, Trash Bins, Vents, Stall Latches) ---
  const extras = gb.restroomExtras;
  const dryers = extras.filter((e) => e.kind === 'dryer');
  const soaps = extras.filter((e) => e.kind === 'soap');
  const towels = extras.filter((e) => e.kind === 'towel');
  const bins = extras.filter((e) => e.kind === 'bin');
  const vents = extras.filter((e) => e.kind === 'vent');
  const latches = extras.filter((e) => e.kind === 'stallLatch');

  if (dryers.length > 0) {
    const geo = new THREE.BoxGeometry(0.24, 0.28, 0.14);
    geo.translate(0, 0, 0.07);
    disposables.push(geo);
    const inst = new THREE.InstancedMesh(geo, chromeMat, dryers.length);
    dryers.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  if (soaps.length > 0) {
    const geo = new THREE.BoxGeometry(0.11, 0.21, 0.095);
    geo.translate(0, 0, 0.048);
    disposables.push(geo);
    const inst = new THREE.InstancedMesh(geo, dispenserMat, soaps.length);
    soaps.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    detailMeshes.push(inst);
    group.add(inst);
  }

  if (towels.length > 0) {
    const geo = new THREE.BoxGeometry(0.28, 0.34, 0.12);
    geo.translate(0, 0, 0.06);
    disposables.push(geo);
    const inst = new THREE.InstancedMesh(geo, dispenserMat, towels.length);
    towels.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    detailMeshes.push(inst);
    group.add(inst);
  }

  if (bins.length > 0) {
    const geo = new THREE.CylinderGeometry(0.145, 0.13, 0.44, 14);
    geo.translate(0, 0.22, 0);
    disposables.push(geo);
    const inst = new THREE.InstancedMesh(geo, chromeMat, bins.length);
    bins.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  if (vents.length > 0) {
    const geo = new THREE.BoxGeometry(0.32, 0.02, 0.32);
    disposables.push(geo);
    const inst = new THREE.InstancedMesh(geo, ventMat, vents.length);
    vents.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    detailMeshes.push(inst);
    group.add(inst);
  }

  if (latches.length > 0) {
    const housingGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.056, 12);
    housingGeo.rotateX(Math.PI * 0.5);
    const indGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.06, 10);
    indGeo.rotateX(Math.PI * 0.5);
    disposables.push(housingGeo, indGeo);

    const hInst = new THREE.InstancedMesh(housingGeo, chromeMat, latches.length);
    const iInst = new THREE.InstancedMesh(indGeo, latchIndMat, latches.length);
    latches.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hInst.setMatrixAt(i, dummy.matrix);
      iInst.setMatrixAt(i, dummy.matrix);
      // Red = band (occupied), Green = bo'sh (vacant)
      color.setHex(d.occupied ? 0xef4444 : 0x22c55e);
      iInst.setColorAt(i, color);
    });
    hInst.instanceMatrix.needsUpdate = true;
    iInst.instanceMatrix.needsUpdate = true;
    if (iInst.instanceColor) iInst.instanceColor.needsUpdate = true;
    hInst.frustumCulled = false;
    iInst.frustumCulled = false;
    group.add(hInst, iInst);
  }

  // Keep reference to mats for unused-param lint compliance & subtle quality tuning on mirror
  const mirrorMat = mats.mirror as THREE.MeshPhysicalMaterial | undefined;

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
    if (mirrorMat) {
      mirrorMat.envMapIntensity = q === 'high' ? 2.6 : q === 'medium' ? 2.1 : 1.5;
      mirrorMat.needsUpdate = true;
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
