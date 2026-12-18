import * as THREE from 'three';
import { L1 } from '../engine/constants';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import { InteractionRegistry } from '../engine/interaction';
import { gameClock } from '../sim/gameClock';
import { SCHOOL_END_MIN } from '../sim/schedule';

export interface CanteenBuffetHandle {
  group: THREE.Group;
  update: (minutes: number) => void;
  dispose: () => void;
}

export interface CanteenBuffetCallbacks {
  onOpenBuffet: () => void;
  onGoHome: () => void;
}

export function canGoHomeAtMinute(minutes: number): boolean {
  return minutes >= SCHOOL_END_MIN || minutes < 6 * 60;
}

/**
 * Builds:
 * 1. Multi-part 3D Buffet food display (Somsa tray, Obi Non breads, Brass Teapot & Piyola bowls)
 *    on the 1F Canteen serving counter + 'buffet' interactable.
 * 2. Temporary "Go Home" architectural gate post beside the main school gate + 'goHome' interactable.
 */
export function buildCanteenBuffetAndGate(
  scene: THREE.Scene,
  gb: GeometryBuilder,
  callbacks: CanteenBuffetCallbacks,
  registry: InteractionRegistry,
): CanteenBuffetHandle {
  const group = new THREE.Group();
  group.name = 'CanteenBuffetAndGate';
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared PBR materials
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.84 });
  const woodBoardMat = new THREE.MeshStandardMaterial({ color: 0xa1622e, roughness: 0.62, metalness: 0.04 });
  const somsaCrustMat = new THREE.MeshStandardMaterial({ color: 0xd99238, roughness: 0.56, metalness: 0.02 });
  const nonBreadMat = new THREE.MeshStandardMaterial({ color: 0xdba04a, roughness: 0.68, metalness: 0.02 });
  const nonEdgeMat = new THREE.MeshStandardMaterial({ color: 0xc47b27, roughness: 0.72, metalness: 0.02 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.22, metalness: 0.88 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.2, metalness: 0.06 });
  const teaMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.14, metalness: 0.05 });

  const postMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 });
  const statusDomeMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x22c55e,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.15,
  });

  disposables.push(
    steelMat,
    woodBoardMat,
    somsaCrustMat,
    nonBreadMat,
    nonEdgeMat,
    brassMat,
    ceramicMat,
    teaMat,
    postMetalMat,
    statusDomeMat,
  );

  // --- 1. 1F Canteen Buffet Display (counter at x = -64.5..-48.5, z = -29.8..-29.1, top y = L1 + 0.92) ---
  const counterTopY = L1 + 0.92;
  const displayGroup = new THREE.Group();
  displayGroup.position.set(-56.5, counterTopY, -29.26);

  // Tray 1 (Left): Stainless serving tray + 6 triangular baked somsa pastries
  const trayGeo = new THREE.BoxGeometry(0.66, 0.022, 0.24);
  disposables.push(trayGeo);

  const somsaTray = new THREE.Mesh(trayGeo, steelMat);
  somsaTray.position.set(-1.15, 0.011, 0);
  displayGroup.add(somsaTray);

  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0.052);
  triShape.lineTo(-0.048, -0.036);
  triShape.lineTo(0.048, -0.036);
  triShape.closePath();
  const somsaGeo = new THREE.ExtrudeGeometry(triShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 3,
  });
  somsaGeo.rotateX(-Math.PI * 0.5);
  disposables.push(somsaGeo);

  const somsaInst = new THREE.InstancedMesh(somsaGeo, somsaCrustMat, 6);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    dummy.position.set(-1.33 + col * 0.18, 0.024, -0.052 + row * 0.104);
    dummy.rotation.set(0, (i * 0.45) % Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    somsaInst.setMatrixAt(i, dummy.matrix);
  }
  somsaInst.instanceMatrix.needsUpdate = true;
  displayGroup.add(somsaInst);

  // Tray 2 (Center): Wooden board + 2 sculpted Obi Non flatbreads
  const woodBoardGeo = new THREE.BoxGeometry(0.62, 0.026, 0.25);
  disposables.push(woodBoardGeo);
  const woodBoard = new THREE.Mesh(woodBoardGeo, woodBoardMat);
  woodBoard.position.set(0, 0.013, 0);
  displayGroup.add(woodBoard);

  const nonPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.012),
    new THREE.Vector2(0.052, 0.012),
    new THREE.Vector2(0.088, 0.034),
    new THREE.Vector2(0.115, 0.03),
    new THREE.Vector2(0.122, 0.008),
    new THREE.Vector2(0.0, 0.0),
  ];
  const nonGeo = new THREE.LatheGeometry(nonPts, 14);
  const nonCenterGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.006, 12);
  disposables.push(nonGeo, nonCenterGeo);

  [-0.15, 0.15].forEach((ox) => {
    const loaf = new THREE.Mesh(nonGeo, nonBreadMat);
    loaf.position.set(ox, 0.026, 0);
    const center = new THREE.Mesh(nonCenterGeo, nonEdgeMat);
    center.position.set(ox, 0.039, 0);
    displayGroup.add(loaf, center);
  });

  // Tray 3 (Right): Stainless tea tray + sculpted teapot + 3 ceramic piyola bowls
  const teaTray = new THREE.Mesh(trayGeo, steelMat);
  teaTray.position.set(1.15, 0.011, 0);
  displayGroup.add(teaTray);

  const potPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.078, 0.048),
    new THREE.Vector2(0.072, 0.105),
    new THREE.Vector2(0.044, 0.145),
    new THREE.Vector2(0.05, 0.158),
    new THREE.Vector2(0.012, 0.165),
    new THREE.Vector2(0.016, 0.18),
    new THREE.Vector2(0.0, 0.184),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 14);
  const spoutGeo = new THREE.CylinderGeometry(0.009, 0.016, 0.095, 8);
  const handleGeo = new THREE.TorusGeometry(0.036, 0.008, 6, 12, Math.PI);
  disposables.push(potGeo, spoutGeo, handleGeo);

  const teapot = new THREE.Group();
  teapot.position.set(1.0, 0.022, -0.02);
  const potBody = new THREE.Mesh(potGeo, brassMat);
  const potSpout = new THREE.Mesh(spoutGeo, brassMat);
  potSpout.position.set(0.078, 0.092, 0);
  potSpout.rotation.z = -0.68;
  const potHandle = new THREE.Mesh(handleGeo, brassMat);
  potHandle.position.set(-0.068, 0.088, 0);
  potHandle.rotation.z = Math.PI * 0.5;
  teapot.add(potBody, potSpout, potHandle);
  displayGroup.add(teapot);

  const piyolaPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.042, 0.026),
    new THREE.Vector2(0.048, 0.046),
    new THREE.Vector2(0.044, 0.046),
    new THREE.Vector2(0.036, 0.022),
    new THREE.Vector2(0.0, 0.01),
  ];
  const piyolaGeo = new THREE.LatheGeometry(piyolaPts, 12);
  const teaFillGeo = new THREE.CircleGeometry(0.038, 12);
  teaFillGeo.rotateX(-Math.PI * 0.5);
  disposables.push(piyolaGeo, teaFillGeo);

  [
    [1.22, -0.04],
    [1.36, -0.04],
    [1.29, 0.055],
  ].forEach(([px, pz]) => {
    const bowl = new THREE.Mesh(piyolaGeo, ceramicMat);
    bowl.position.set(px, 0.022, pz);
    const fill = new THREE.Mesh(teaFillGeo, teaMat);
    fill.position.set(px, 0.055, pz);
    displayGroup.add(bowl, fill);
  });

  group.add(displayGroup);

  // Register Canteen Buffet Interactable (spatial bucket 'left-canteen-1')
  registry.register(
    {
      id: 'canteen_buffet_counter',
      kind: 'buffet',
      position: new THREE.Vector3(-56.5, counterTopY + 0.14, -29.12),
      radius: 2.35,
      icon: 'utensils',
      facingX: 0,
      facingZ: 1,
      minDot: 0.25,
      action: 'Bufetdan ovqat tanlash',
      label: 'Oshxona bufeti',
      canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator,
      use: () => {
        callbacks.onOpenBuffet();
      },
    },
    ['left-canteen-1'],
  );

  // --- 2. Temporary "Go Home" Gate Post (beside main gate x = -2.35, z = 50.2) ---
  const gatePostX = -2.35;
  const gatePostZ = 50.2;
  const postBaseGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.08, 12);
  const postShaftGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.96, 12);
  const postRingGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12);
  const postDomeGeo = new THREE.SphereGeometry(0.068, 12, 8);
  disposables.push(postBaseGeo, postShaftGeo, postRingGeo, postDomeGeo);

  const postGroup = new THREE.Group();
  postGroup.position.set(gatePostX, 0, gatePostZ);

  const pBase = new THREE.Mesh(postBaseGeo, postMetalMat);
  pBase.position.y = 0.04;
  const pShaft = new THREE.Mesh(postShaftGeo, postMetalMat);
  pShaft.position.y = 0.52;
  const pRing = new THREE.Mesh(postRingGeo, steelMat);
  pRing.position.y = 1.02;
  const pDome = new THREE.Mesh(postDomeGeo, statusDomeMat);
  pDome.position.y = 1.06;

  postGroup.add(pBase, pShaft, pRing, pDome);
  group.add(postGroup);

  gb.addCol(gatePostX - 0.16, gatePostZ - 0.16, gatePostX + 0.16, gatePostZ + 0.16, 0, 1.15);

  registry.register(
    {
      id: 'gate_go_home_post',
      kind: 'goHome',
      position: new THREE.Vector3(gatePostX, 1.0, gatePostZ),
      radius: 2.25,
      icon: 'house',
      state: 'ready',
      minDot: 0.25,
      action: 'Uyga ketish (keyingi kun 07:00)',
      label: 'Uyga ketish',
      canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator && canGoHomeAtMinute(gameClock.now()),
      use: () => {
        callbacks.onGoHome();
      },
    },
    ['outdoor'],
  );

  scene.add(group);

  let lastReady = false;
  const update = (minutes: number) => {
    const ready = canGoHomeAtMinute(minutes);
    if (ready === lastReady) return;
    lastReady = ready;
    if (ready) {
      statusDomeMat.color.setHex(0x22c55e);
      statusDomeMat.emissive.setHex(0x22c55e);
      statusDomeMat.emissiveIntensity = 1.35;
    } else {
      statusDomeMat.color.setHex(0x475569);
      statusDomeMat.emissive.setHex(0x475569);
      statusDomeMat.emissiveIntensity = 0.0;
    }
  };
  update(gameClock.now());

  return {
    group,
    update,
    dispose() {
      registry.unregister('canteen_buffet_counter');
      registry.unregister('gate_go_home_post');
      disposables.forEach((d) => d.dispose());
    },
  };
}
