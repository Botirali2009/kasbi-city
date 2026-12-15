import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder, PcWorkstationVisualSpec } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import type { Stage2ModuleHandle } from './classroomFurniture';
import {
  buildRoomChunkRecord,
  classifyRoomBucket,
  finalizeInstancedMesh,
  type RoomBucketInfo,
  type RoomCullChunk,
} from './roomPartition';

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

function createMonitorChassisAndStandGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.BoxGeometry(0.21, 0.013, 0.15);
  base.translate(0, 0.0065, 0);
  parts.push(base);

  const neck = new THREE.BoxGeometry(0.052, 0.255, 0.036);
  neck.translate(0, 0.14, -0.036);
  parts.push(neck);

  const vesa = new THREE.BoxGeometry(0.1, 0.085, 0.042);
  vesa.translate(0, 0.232, -0.008);
  parts.push(vesa);

  const sw = 0.46;
  const sh = 0.275;
  const bezel = 0.013;
  const chin = 0.022;
  const chassis = new THREE.BoxGeometry(sw + bezel * 2, sh + bezel + chin, 0.026);
  chassis.translate(0, 0.095 + (sh + bezel - chin) * 0.5, 0.023);
  parts.push(chassis);

  const hump = new THREE.BoxGeometry(sw * 0.68, sh * 0.72, 0.016);
  hump.translate(0, 0.095 + sh * 0.5, 0.004);
  parts.push(hump);

  return safeMerge(parts);
}

function createPeripheralBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const kb = new THREE.BoxGeometry(0.36, 0.015, 0.14);
  kb.translate(-0.045, 0.0075, 0.235);
  parts.push(kb);
  const kbRear = new THREE.BoxGeometry(0.36, 0.007, 0.022);
  kbRear.translate(-0.045, 0.0175, 0.175);
  parts.push(kbRear);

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

function createPeripheralTrimGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const standTrim = new THREE.BoxGeometry(0.18, 0.004, 0.12);
  standTrim.translate(0, 0.015, 0);
  parts.push(standTrim);

  const wheel = new THREE.CylinderGeometry(0.007, 0.007, 0.009, 10);
  wheel.rotateZ(Math.PI * 0.5);
  wheel.translate(0.255, 0.026, 0.214);
  parts.push(wheel);

  return safeMerge(parts);
}

function createMonitorCablesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const dispCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.16, 0.004),
    new THREE.Vector3(-0.05, 0.09, -0.055),
    new THREE.Vector3(-0.02, 0.02, -0.088),
    new THREE.Vector3(0.06, -0.06, -0.095),
    new THREE.Vector3(0.16, -0.26, -0.06),
  ]);
  parts.push(new THREE.TubeGeometry(dispCurve, 10, 0.0042, 6, false));

  const pwrCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.045, 0.155, 0.004),
    new THREE.Vector3(0.055, 0.085, -0.058),
    new THREE.Vector3(0.03, 0.015, -0.092),
    new THREE.Vector3(0.02, -0.14, -0.095),
  ]);
  parts.push(new THREE.TubeGeometry(pwrCurve, 8, 0.0046, 6, false));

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
 * Builds Stage 2 Part 3 (Per-Room Partitioned): ALL PC Workstations grouped per room
 * with exact bounding spheres and frustum/floor culling.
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
  const cullChunks: RoomCullChunk[] = [];

  const stations = gb.pcWorkstations;
  if (stations.length === 0) {
    return {
      group,
      cullChunks,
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

  const screenGeo = new THREE.PlaneGeometry(1, 1);
  const kbTopGeo = new THREE.PlaneGeometry(0.348, 0.123);
  kbTopGeo.rotateX(-Math.PI * 0.5);
  const padGeo = new THREE.BoxGeometry(0.18, 0.004, 0.175);
  const ledGeo = new THREE.BoxGeometry(0.014, 0.007, 0.006);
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

  const buckets = new Map<string, { info: RoomBucketInfo; stations: PcWorkstationVisualSpec[] }>();
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const info = classifyRoomBucket(gb.rooms, st.sx, st.floorY, st.sz);
    let b = buckets.get(info.id);
    if (!b) {
      b = { info, stations: [] };
      buckets.set(info.id, b);
    }
    b.stations.push(st);
  }

  const dummy = new THREE.Object3D();

  buckets.forEach((bucket) => {
    const roomGroup = new THREE.Group();
    roomGroup.name = `pcs-${bucket.info.id}`;

    const list = bucket.stations;
    const count = list.length;
    const chassisInst = new THREE.InstancedMesh(chassisGeo, mats.chairPlastic, count);
    const periphInst = new THREE.InstancedMesh(periphGeo, mats.chairPlastic, count);
    const trimInst = new THREE.InstancedMesh(trimGeo, mats.rail, count);
    const screenInst = new THREE.InstancedMesh(screenGeo, mats.screen, count);
    const kbTopInst = new THREE.InstancedMesh(kbTopGeo, mats.keyboard, count);
    const padInst = new THREE.InstancedMesh(padGeo, mats.mousePad, count);
    const ledInst = new THREE.InstancedMesh(ledGeo, mats.amberLed, count);
    const cableInst = new THREE.InstancedMesh(cableGeo, cableMat, count);

    const towerCount = list.reduce((acc, s) => acc + (s.withTower ? 1 : 0), 0);
    const towerInst = towerCount > 0 ? new THREE.InstancedMesh(towerGeo, towerCaseMat, towerCount) : null;
    const towerFrontInst = towerCount > 0 ? new THREE.InstancedMesh(towerFrontGeo, mats.pcFront, towerCount) : null;

    chassisInst.castShadow = true;
    chassisInst.receiveShadow = true;
    if (towerInst) {
      towerInst.castShadow = true;
      towerInst.receiveShadow = true;
    }

    let tIdx = 0;
    for (let i = 0; i < count; i++) {
      const st = list[i];
      const yaw = Math.atan2(st.nx, st.nz);
      const rx = st.nz;
      const rz = -st.nx;
      const scaleW = st.screenW / 0.46;
      const scaleH = st.screenH / 0.275;
      const kbShift = st.compact ? -0.042 : 0;

      dummy.position.set(st.sx, st.deskTopY, st.sz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(scaleW, scaleH, 1);
      dummy.updateMatrix();
      chassisInst.setMatrixAt(i, dummy.matrix);

      const screenBottomY = st.deskTopY + 0.095 * scaleH;
      const screenCenterY = screenBottomY + st.screenH * 0.5;
      dummy.position.set(st.sx + st.nx * 0.0375, screenCenterY, st.sz + st.nz * 0.0375);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(st.screenW, st.screenH, 1);
      dummy.updateMatrix();
      screenInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        st.sx + st.nx * 0.038 + rx * (st.screenW * 0.435),
        screenBottomY - 0.012,
        st.sz + st.nz * 0.038 + rz * (st.screenW * 0.435),
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ledInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(st.sx + st.nx * kbShift, st.deskTopY, st.sz + st.nz * kbShift);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      periphInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(st.sx, st.deskTopY, st.sz);
      dummy.updateMatrix();
      trimInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        st.sx + st.nx * (0.24 + kbShift) + rx * -0.045,
        st.deskTopY + 0.0162,
        st.sz + st.nz * (0.24 + kbShift) + rz * -0.045,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      kbTopInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        st.sx + st.nx * (0.242 + kbShift) + rx * 0.255,
        st.deskTopY + 0.002,
        st.sz + st.nz * (0.242 + kbShift) + rz * 0.255,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      padInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(st.sx, st.deskTopY, st.sz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cableInst.setMatrixAt(i, dummy.matrix);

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

    const roomMeshes: THREE.InstancedMesh[] = [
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
      roomMeshes.push(towerInst, towerFrontInst);
    }
    roomMeshes.forEach((m) => {
      finalizeInstancedMesh(m);
      roomGroup.add(m);
    });

    detailMeshes.push(cableInst, trimInst);
    group.add(roomGroup);
    cullChunks.push(
      buildRoomChunkRecord(bucket.info.id, bucket.info.floorBand, bucket.info.isOpenArea, roomGroup),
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
