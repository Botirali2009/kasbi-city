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
 * Local coordinate convention for PC workstation instances (origin at monitor stand center on deskTopY):
 * - Local +Z = screen outward normal (nx, nz) pointing toward the seated user
 * - Local +X = user's left? Wait: right = (nz, 0, -nx), and with rotation.y = Math.atan2(nx, nz):
 *   Three.js rotationY(a) maps local +Z -> (sin a, 0, cos a) = (nx, 0, nz)
 *   and maps local +X -> (cos a, 0, -sin a) = (nz, 0, -nx) = exact USER'S RIGHT!
 *   Verify: when nx=0, nz=1 (facing +Z south), yaw=0: local +Z=(0,0,1), local +X=(1,0,0) = East.
 *   Looking AT the screen (facing -Z north), East (+X) is indeed the user's RIGHT!
 *   Verify: when nx=1, nz=0 (facing +X east), yaw=PI/2: local +Z=(1,0,0), local +X=(0,0,-1) = North.
 *   Standing at +X looking West (-X) AT the screen, North (-Z) is indeed the user's RIGHT!
 */

function createMonitorChassisAndStandGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Weighted stand base plate on deskTopY (y = 0 .. 0.014)
  const base = new THREE.BoxGeometry(0.21, 0.013, 0.15);
  base.translate(0, 0.0065, 0);
  parts.push(base);

  // Sculpted tapered vertical neck stem
  const neck = new THREE.BoxGeometry(0.052, 0.255, 0.036);
  neck.translate(0, 0.14, -0.036);
  parts.push(neck);

  // VESA rear mount hub
  const vesa = new THREE.BoxGeometry(0.1, 0.085, 0.042);
  vesa.translate(0, 0.232, -0.008);
  parts.push(vesa);

  // Slim-bezel widescreen LCD chassis (standard 0.46m x 0.275m, bottom at y = 0.095, front face at z = 0.036)
  const sw = 0.46;
  const sh = 0.275;
  const bezel = 0.013;
  const chin = 0.022;
  const chassis = new THREE.BoxGeometry(sw + bezel * 2, sh + bezel + chin, 0.026);
  chassis.translate(0, 0.095 + (sh + bezel - chin) * 0.5, 0.023);
  parts.push(chassis);

  // Rear tapered electronics housing
  const hump = new THREE.BoxGeometry(sw * 0.68, sh * 0.72, 0.016);
  hump.translate(0, 0.095 + sh * 0.5, 0.004);
  parts.push(hump);

  return safeMerge(parts);
}

/** Sculpted keyboard chassis with raised tactile key-row blocks + ergonomic contoured mouse. */
function createPeripheralBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Keyboard main wedge body (centered at x = -0.045, z = 0.235)
  const kb = new THREE.BoxGeometry(0.36, 0.015, 0.14);
  kb.translate(-0.045, 0.0075, 0.235);
  parts.push(kb);
  // Subtle rear keyboard elevation bar
  const kbRear = new THREE.BoxGeometry(0.36, 0.007, 0.022);
  kbRear.translate(-0.045, 0.0175, 0.175);
  parts.push(kbRear);

  // Sculpted ergonomic mouse dome on user's right (x = 0.255, z = 0.242)
  const mouseBase = new THREE.CylinderGeometry(0.032, 0.034, 0.014, 12);
  mouseBase.scale(0.95, 1, 1.55);
  mouseBase.translate(0.255, 0.011, 0.242);
  parts.push(mouseBase);

  const mouseArch = new THREE.SphereGeometry(0.032, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  mouseArch.scale(0.92, 0.62, 1.5);
  mouseArch.translate(0.255, 0.016, 0.246);
  parts.push(mouseArch);

  return safeMerge(parts);
}

/** Silver accent trim: stand base trim, mouse scroll wheel, ATX front accent strip. */
function createPeripheralTrimGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const standTrim = new THREE.BoxGeometry(0.18, 0.004, 0.12);
  standTrim.translate(0, 0.015, 0);
  parts.push(standTrim);

  // Tactile mouse scroll wheel
  const wheel = new THREE.CylinderGeometry(0.007, 0.007, 0.009, 10);
  wheel.rotateZ(Math.PI * 0.5);
  wheel.translate(0.255, 0.026, 0.214);
  parts.push(wheel);

  return safeMerge(parts);
}

/** Curved TubeGeometry power & display cables dropping cleanly from monitor back under the desk. */
function createMonitorCablesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Display cable looping from monitor rear down into desk grommet / under-desk channel
  const dispCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.16, 0.004),
    new THREE.Vector3(-0.05, 0.09, -0.055),
    new THREE.Vector3(-0.02, 0.02, -0.088),
    new THREE.Vector3(0.06, -0.06, -0.095),
    new THREE.Vector3(0.16, -0.26, -0.06),
  ]);
  parts.push(new THREE.TubeGeometry(dispCurve, 10, 0.0042, 6, false));

  // Power cord looping gracefully on the opposite side of stand stem
  const pwrCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.045, 0.155, 0.004),
    new THREE.Vector3(0.055, 0.085, -0.058),
    new THREE.Vector3(0.03, 0.015, -0.092),
    new THREE.Vector3(0.02, -0.14, -0.095),
  ]);
  parts.push(new THREE.TubeGeometry(pwrCurve, 8, 0.0046, 6, false));

  // Keyboard & mouse USB cables running forward into desk rear channel
  const kbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.045, 0.009, 0.165),
    new THREE.Vector3(-0.045, 0.006, 0.05),
    new THREE.Vector3(-0.03, 0.005, -0.06),
    new THREE.Vector3(0.04, -0.06, -0.092),
  ]);
  parts.push(new THREE.TubeGeometry(kbCurve, 8, 0.003, 5, false));

  const mouseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.255, 0.008, 0.188),
    new THREE.Vector3(0.22, 0.006, 0.07),
    new THREE.Vector3(0.15, 0.005, -0.055),
    new THREE.Vector3(0.14, -0.08, -0.09),
  ]);
  parts.push(new THREE.TubeGeometry(mouseCurve, 8, 0.0028, 5, false));

  return safeMerge(parts);
}

/**
 * Builds Stage 2 Part 3: ALL PC Workstations (Room 206, Room 209 45-PC lab, reception, offices, labs)
 * rendered cleanly via InstancedMesh with curved TubeGeometry cables (hidden on Low).
 */
export function buildComputerLabStations(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): Stage2ModuleHandle {
  const group = new THREE.Group();
  group.name = 'stage2-computer-lab-pcs';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  const stations = gb.pcWorkstations;
  if (stations.length === 0) {
    return {
      group,
      setQuality() {},
      dispose() {},
    };
  }

  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.72,
    metalness: 0.08,
  });
  const towerCaseMat = new THREE.MeshStandardMaterial({
    color: 0x1d232b,
    roughness: 0.42,
    metalness: 0.62,
    envMapIntensity: 0.85,
  });
  disposables.push(cableMat, towerCaseMat);

  const chassisGeo = createMonitorChassisAndStandGeo();
  const periphGeo = createPeripheralBodyGeo();
  const trimGeo = createPeripheralTrimGeo();
  const cableGeo = createMonitorCablesGeo();

  // Dark off-screen LCD quad (local +Z face, scaled per station to exact screenW/screenH)
  const screenGeo = new THREE.PlaneGeometry(1, 1);
  // Keyboard top keycap quad (maps upright QWERTY texture onto keyboard surface!)
  const kbTopGeo = new THREE.PlaneGeometry(0.348, 0.123);
  kbTopGeo.rotateX(-Math.PI * 0.5);
  // Matte mousepad slab
  const padGeo = new THREE.BoxGeometry(0.18, 0.004, 0.175);
  // Amber standby LED on monitor chin
  const ledGeo = new THREE.BoxGeometry(0.014, 0.007, 0.006);
  // ATX system tower body + front mesh face
  const towerGeo = new THREE.BoxGeometry(0.17, 0.4, 0.36);
  const towerFrontGeo = new THREE.PlaneGeometry(0.162, 0.38);

  disposables.push(
    chassisGeo,
    periphGeo,
    trimGeo,
    cableGeo,
    screenGeo,
    kbTopGeo,
    padGeo,
    ledGeo,
    towerGeo,
    towerFrontGeo,
  );

  const count = stations.length;
  const chassisInst = new THREE.InstancedMesh(chassisGeo, mats.chairPlastic, count);
  const periphInst = new THREE.InstancedMesh(periphGeo, mats.chairPlastic, count);
  const trimInst = new THREE.InstancedMesh(trimGeo, mats.rail, count);
  const screenInst = new THREE.InstancedMesh(screenGeo, mats.screen, count);
  const kbTopInst = new THREE.InstancedMesh(kbTopGeo, mats.keyboard, count);
  const padInst = new THREE.InstancedMesh(padGeo, mats.mousePad, count);
  const ledInst = new THREE.InstancedMesh(ledGeo, mats.amberLed, count);
  const cableInst = new THREE.InstancedMesh(cableGeo, cableMat, count);

  const towerStations = stations.filter((s) => s.withTower);
  const towerInst =
    towerStations.length > 0 ? new THREE.InstancedMesh(towerGeo, towerCaseMat, towerStations.length) : null;
  const towerFrontInst =
    towerStations.length > 0 ? new THREE.InstancedMesh(towerFrontGeo, mats.pcFront, towerStations.length) : null;

  chassisInst.castShadow = true;
  chassisInst.receiveShadow = true;
  if (towerInst) {
    towerInst.castShadow = true;
    towerInst.receiveShadow = true;
  }

  const dummy = new THREE.Object3D();
  let tIdx = 0;

  for (let i = 0; i < count; i++) {
    const st = stations[i];
    const yaw = Math.atan2(st.nx, st.nz);
    const rx = st.nz;
    const rz = -st.nx;
    const scaleW = st.screenW / 0.46;
    const scaleH = st.screenH / 0.275;
    const kbShift = st.compact ? -0.042 : 0;

    // 1. Monitor stand + chassis (scaled subtly if screen differs from 0.46x0.275)
    dummy.position.set(st.sx, st.deskTopY, st.sz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(scaleW, scaleH, 1);
    dummy.updateMatrix();
    chassisInst.setMatrixAt(i, dummy.matrix);

    // 2. Dark powered-off screen quad matching InteractableManager screen plane
    const screenBottomY = st.deskTopY + 0.095 * scaleH;
    const screenCenterY = screenBottomY + st.screenH * 0.5;
    dummy.position.set(st.sx + st.nx * 0.0375, screenCenterY, st.sz + st.nz * 0.0375);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(st.screenW, st.screenH, 1);
    dummy.updateMatrix();
    screenInst.setMatrixAt(i, dummy.matrix);

    // 3. Standby amber LED on bottom-right monitor chin
    dummy.position.set(
      st.sx + st.nx * 0.038 + rx * (st.screenW * 0.435),
      screenBottomY - 0.012,
      st.sz + st.nz * 0.038 + rz * (st.screenW * 0.435),
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ledInst.setMatrixAt(i, dummy.matrix);

    // 4. Keyboard + sculpted mouse + trim
    dummy.position.set(st.sx + st.nx * kbShift, st.deskTopY, st.sz + st.nz * kbShift);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    periphInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(st.sx, st.deskTopY, st.sz);
    dummy.updateMatrix();
    trimInst.setMatrixAt(i, dummy.matrix);

    // Keyboard keycap graphic top quad
    dummy.position.set(
      st.sx + st.nx * (0.24 + kbShift) + rx * -0.045,
      st.deskTopY + 0.0162,
      st.sz + st.nz * (0.24 + kbShift) + rz * -0.045,
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    kbTopInst.setMatrixAt(i, dummy.matrix);

    // Matte charcoal mousepad under mouse
    dummy.position.set(
      st.sx + st.nx * (0.242 + kbShift) + rx * 0.255,
      st.deskTopY + 0.002,
      st.sz + st.nz * (0.242 + kbShift) + rz * 0.255,
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);

    // 5. Curved cables dropping behind monitor under desk
    dummy.position.set(st.sx, st.deskTopY, st.sz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cableInst.setMatrixAt(i, dummy.matrix);

    // 6. Optional ATX desktop system tower (under desk on floor or on desk)
    if (st.withTower && towerInst && towerFrontInst) {
      const tY0 = st.towerOnDesk ? st.deskTopY : st.floorY;
      const tR = st.towerOnDesk ? -0.34 : 0.25;
      const tCenterF = 0.12;
      const tx = st.sx + st.nx * tCenterF + rx * tR;
      const tz = st.sz + st.nz * tCenterF + rz * tR;

      dummy.position.set(tx, tY0 + 0.2, tz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      towerInst.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.set(tx + st.nx * 0.1815, tY0 + 0.2, tz + st.nz * 0.1815);
      dummy.updateMatrix();
      towerFrontInst.setMatrixAt(tIdx, dummy.matrix);
      tIdx++;
    }
  }

  const allMeshes: THREE.InstancedMesh[] = [
    chassisInst,
    periphInst,
    trimInst,
    screenInst,
    kbTopInst,
    padInst,
    ledInst,
    cableInst,
  ];
  if (towerInst && towerFrontInst) {
    allMeshes.push(towerInst, towerFrontInst);
  }
  allMeshes.forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    group.add(m);
  });

  // Hide fine cable geometry on Low for maximum FPS on weak laptops
  detailMeshes.push(cableInst, trimInst);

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
