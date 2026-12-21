import * as THREE from 'three';
import { L1 } from '../engine/constants';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import { InteractionRegistry } from '../engine/interaction';
import { gameClock } from '../sim/gameClock';
import { SCHOOL_END_MIN } from '../sim/schedule';
import type { BuffetFoodId } from '../sim/needs';
import { BUFFET_PRICES, formatSom } from '../sim/economy';

export interface CanteenBuffetHandle {
  group: THREE.Group;
  update: (minutes: number, dt?: number) => void;
  dispose: () => void;
}

export interface CanteenBuffetCallbacks {
  onEatFood: (food: BuffetFoodId) => void;
  onGoHome: () => void;
}

export function canGoHomeAtMinute(minutes: number): boolean {
  return minutes >= SCHOOL_END_MIN || minutes < 6 * 60;
}

function createSomsaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 18, 128, 128, 140);
  grad.addColorStop(0, '#f2b85c');
  grad.addColorStop(0.55, '#d98a2e');
  grad.addColorStop(1, '#9a5315');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  // Flaky golden puff pastry layers
  for (let i = 0; i < 65; i++) {
    const x = (i * 73) % 256;
    const y = (i * 119) % 256;
    g.fillStyle = i % 2 === 0 ? 'rgba(255,232,175,0.28)' : 'rgba(130,62,14,0.22)';
    g.beginPath();
    g.ellipse(x, y, 16 + (i % 14), 5 + (i % 5), (i * 0.4) % Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // White sesame & dark nigella (sedana) seeds
  for (let i = 0; i < 70; i++) {
    const sx = 28 + ((i * 89) % 200);
    const sy = 28 + ((i * 131) % 200);
    g.fillStyle = i % 3 === 0 ? '#1f1610' : '#fef3c7';
    g.beginPath();
    g.ellipse(sx, sy, 3.2, 1.5, (i * 1.1) % Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createObiNonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 22, 128, 128, 130);
  grad.addColorStop(0, '#c87f2b');
  grad.addColorStop(0.32, '#e3a54b');
  grad.addColorStop(0.68, '#f0bc66');
  grad.addColorStop(0.92, '#c87a24');
  grad.addColorStop(1, '#8c4b14');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  // Traditional chekich stamp concentric dots
  g.fillStyle = '#7c3f12';
  for (let ring = 0; ring < 3; ring++) {
    const r = ring === 0 ? 0 : ring === 1 ? 18 : 34;
    const n = ring === 0 ? 1 : ring * 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.beginPath();
      g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Sesame & nigella scatter around puffy rim
  for (let i = 0; i < 95; i++) {
    const a = (i * 2.3999) % (Math.PI * 2);
    const rr = 58 + (i % 52);
    g.fillStyle = i % 4 === 0 ? '#23170d' : '#fef3c7';
    g.beginPath();
    g.ellipse(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr, 3.0, 1.4, a, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaxtaPorcelainTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, 256, 128);

  // Traditional Uzbek cobalt blue & gold rim bands
  g.fillStyle = '#1e40af';
  g.fillRect(0, 8, 256, 8);
  g.fillRect(0, 108, 256, 6);
  g.fillStyle = '#d4a437';
  g.fillRect(0, 18, 256, 3);
  g.fillRect(0, 103, 256, 2);

  // Stylized cobalt paxta (cotton blossom) motifs repeating around cylinder
  for (let k = 0; k < 4; k++) {
    const cx = 32 + k * 64;
    const cy = 62;
    g.fillStyle = '#1d4ed8';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI * 0.5;
      g.beginPath();
      g.arc(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 8, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.arc(cx, cy, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d4a437';
    g.beginPath();
    g.arc(cx, cy, 2.2, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds:
 * 1. Detailed 3D Buffet display on 1F Canteen serving counter with 3 DIRECT per-food interactables
 *    (Somsa tray, Obi Non wooden board, Porcelain Paxta teapot & piyola bowls) — pressing E directly consumes that item!
 * 2. "Go Home" architectural gate post beside main school gate + 'goHome' interactable.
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

  const somsaTex = createSomsaTexture();
  const nonTex = createObiNonTexture();
  const paxtaTex = createPaxtaPorcelainTexture();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.86 });
  const parchmentMat = new THREE.MeshStandardMaterial({ color: 0xf5efe0, roughness: 0.92, metalness: 0.0 });
  const woodBoardMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.65, metalness: 0.04 });
  const somsaCrustMat = new THREE.MeshStandardMaterial({ map: somsaTex, roughness: 0.62, metalness: 0.02 });
  const nonBreadMat = new THREE.MeshStandardMaterial({ map: nonTex, roughness: 0.72, metalness: 0.02 });
  const porcelainMat = new THREE.MeshStandardMaterial({ map: paxtaTex, roughness: 0.16, metalness: 0.06 });
  const porcelainPlainMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.06 });
  const goldRimMat = new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.22, metalness: 0.85 });
  const teaMat = new THREE.MeshStandardMaterial({ color: 0x9a3d0a, roughness: 0.12, metalness: 0.04 });
  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1.0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const postMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 });
  const statusDomeMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x22c55e,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.15,
  });

  disposables.push(
    somsaTex,
    nonTex,
    paxtaTex,
    steelMat,
    parchmentMat,
    woodBoardMat,
    somsaCrustMat,
    nonBreadMat,
    porcelainMat,
    porcelainPlainMat,
    goldRimMat,
    teaMat,
    steamMat,
    postMetalMat,
    statusDomeMat,
  );

  // --- 1. 1F Canteen Buffet Display (counter at x = -64.5..-48.5, z = -29.8..-29.1, top y = L1 + 0.92) ---
  const counterTopY = L1 + 0.92;
  const baseZ = -29.26;
  const centerX = -56.5;
  const displayGroup = new THREE.Group();
  displayGroup.position.set(centerX, counterTopY, baseZ);

  // Lipped stainless serving tray helper
  const makeTray = (ox: number, w: number, d: number, mat: THREE.Material) => {
    const grp = new THREE.Group();
    grp.position.set(ox, 0, 0);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), mat);
    bot.position.y = 0.006;
    const lipF = new THREE.Mesh(new THREE.BoxGeometry(w, 0.024, 0.014), mat);
    lipF.position.set(0, 0.014, d * 0.5 - 0.007);
    const lipB = lipF.clone();
    lipB.position.z = -d * 0.5 + 0.007;
    const lipL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, d), mat);
    lipL.position.set(-w * 0.5 + 0.007, 0.014, 0);
    const lipR = lipL.clone();
    lipR.position.x = w * 0.5 - 0.007;
    disposables.push(bot.geometry, lipF.geometry, lipL.geometry);
    grp.add(bot, lipF, lipB, lipL, lipR);
    return grp;
  };

  // --- Tray 1 (Left, x = -1.65): Tandir Somsa on parchment-lined stainless tray ---
  const somsaOffset = -1.65;
  const somsaTrayGrp = makeTray(somsaOffset, 0.78, 0.34, steelMat);
  const paperGeo = new THREE.PlaneGeometry(0.71, 0.27);
  paperGeo.rotateX(-Math.PI * 0.5);
  const paperMesh = new THREE.Mesh(paperGeo, parchmentMat);
  paperMesh.position.y = 0.014;
  somsaTrayGrp.add(paperMesh);

  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0.058);
  triShape.lineTo(-0.056, -0.042);
  triShape.lineTo(0.056, -0.042);
  triShape.closePath();
  const somsaGeo = new THREE.ExtrudeGeometry(triShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 4,
  });
  somsaGeo.rotateX(-Math.PI * 0.5);
  disposables.push(paperGeo, somsaGeo);

  const somsaInst = new THREE.InstancedMesh(somsaGeo, somsaCrustMat, 8);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    dummy.position.set(-0.24 + col * 0.16, 0.026, -0.068 + row * 0.132);
    dummy.rotation.set(0, ((i * 0.72) % Math.PI) + 0.18, 0);
    dummy.scale.set(0.95 + (i % 2) * 0.08, 1.0, 0.96);
    dummy.updateMatrix();
    somsaInst.setMatrixAt(i, dummy.matrix);
  }
  somsaInst.instanceMatrix.needsUpdate = true;
  somsaTrayGrp.add(somsaInst);
  displayGroup.add(somsaTrayGrp);

  // --- Tray 2 (Center, x = 0): Sculpted Uzbek Obi Non / Patir flatbreads on thick cutting board ---
  const nonOffset = 0;
  const boardGeo = new THREE.BoxGeometry(0.76, 0.032, 0.36);
  const boardMesh = new THREE.Mesh(boardGeo, woodBoardMat);
  boardMesh.position.set(nonOffset, 0.016, 0);
  displayGroup.add(boardMesh);

  const nonGeo = new THREE.CylinderGeometry(0.145, 0.148, 0.028, 24);
  const nonRimGeo = new THREE.TorusGeometry(0.118, 0.026, 10, 24);
  nonRimGeo.rotateX(Math.PI * 0.5);
  disposables.push(boardGeo, nonGeo, nonRimGeo);

  [-0.18, 0.18].forEach((ox, idx) => {
    const loafGrp = new THREE.Group();
    loafGrp.position.set(nonOffset + ox, 0.032, idx === 0 ? -0.01 : 0.012);
    loafGrp.rotation.y = idx * 0.9;
    const disk = new THREE.Mesh(nonGeo, nonBreadMat);
    disk.position.y = 0.014;
    const rim = new THREE.Mesh(nonRimGeo, nonBreadMat);
    rim.position.y = 0.028;
    loafGrp.add(disk, rim);
    displayGroup.add(loafGrp);
  });

  // --- Tray 3 (Right, x = +1.65): Glazed Paxta Porcelain Teapot + 4 Piyola Bowls + Steam ---
  const teaOffset = 1.65;
  const teaTrayGrp = makeTray(teaOffset, 0.78, 0.34, steelMat);

  const potPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.088, 0.055),
    new THREE.Vector2(0.082, 0.112),
    new THREE.Vector2(0.048, 0.155),
    new THREE.Vector2(0.056, 0.165),
    new THREE.Vector2(0.042, 0.172),
    new THREE.Vector2(0.014, 0.182),
    new THREE.Vector2(0.018, 0.198),
    new THREE.Vector2(0.0, 0.204),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 20);
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.068, 0.072, 0),
    new THREE.Vector3(0.115, 0.095, 0),
    new THREE.Vector3(0.132, 0.145, 0),
  ]);
  const spoutGeo = new THREE.TubeGeometry(spoutCurve, 10, 0.013, 8, false);
  const handleGeo = new THREE.TorusGeometry(0.044, 0.009, 8, 14, Math.PI);
  const lidRingGeo = new THREE.TorusGeometry(0.045, 0.004, 6, 18);
  lidRingGeo.rotateX(Math.PI * 0.5);

  const teapot = new THREE.Group();
  teapot.position.set(-0.18, 0.014, -0.02);
  teapot.rotation.y = 0.25;
  teapot.add(
    new THREE.Mesh(potGeo, porcelainMat),
    new THREE.Mesh(spoutGeo, porcelainPlainMat),
    (() => {
      const h = new THREE.Mesh(handleGeo, porcelainPlainMat);
      h.position.set(-0.075, 0.095, 0);
      h.rotation.z = Math.PI * 0.5;
      return h;
    })(),
    (() => {
      const r = new THREE.Mesh(lidRingGeo, goldRimMat);
      r.position.y = 0.165;
      return r;
    })(),
  );
  teaTrayGrp.add(teapot);

  const piyolaPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.024, 0.0),
    new THREE.Vector2(0.046, 0.028),
    new THREE.Vector2(0.052, 0.054),
    new THREE.Vector2(0.048, 0.054),
    new THREE.Vector2(0.039, 0.024),
    new THREE.Vector2(0.0, 0.011),
  ];
  const piyolaGeo = new THREE.LatheGeometry(piyolaPts, 16);
  const teaFillGeo = new THREE.CircleGeometry(0.042, 16);
  teaFillGeo.rotateX(-Math.PI * 0.5);
  const steamGeo = new THREE.SphereGeometry(0.015, 7, 5);
  disposables.push(potGeo, spoutGeo, handleGeo, lidRingGeo, piyolaGeo, teaFillGeo, steamGeo);

  const steamWisps: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }> = [];
  [
    [0.08, -0.06],
    [0.24, -0.06],
    [0.08, 0.07],
    [0.24, 0.07],
  ].forEach(([px, pz], idx) => {
    const bowl = new THREE.Mesh(piyolaGeo, porcelainMat);
    bowl.position.set(px, 0.014, pz);
    const fill = new THREE.Mesh(teaFillGeo, teaMat);
    fill.position.set(px, 0.055, pz);
    teaTrayGrp.add(bowl, fill);
    if (idx < 2) {
      const wisp = new THREE.Mesh(steamGeo, steamMat);
      wisp.position.set(px, 0.09, pz);
      teaTrayGrp.add(wisp);
      steamWisps.push({ mesh: wisp, baseX: px, baseZ: pz, phase: idx * 2.1 });
    }
  });
  displayGroup.add(teaTrayGrp);

  group.add(displayGroup);

  // Register 3 SEPARATE DIRECT interactables (no picker popup — pressing E directly eats/drinks that item!)
  const foodSpecs: Array<{
    id: string;
    food: BuffetFoodId;
    ox: number;
    icon: 'croissant' | 'cookie' | 'coffee';
    label: string;
    action: string;
  }> = [
    {
      id: 'buffet_somsa',
      food: 'somsa',
      ox: somsaOffset,
      icon: 'croissant',
      label: `Tandir somsa (${formatSom(BUFFET_PRICES.somsa)} so‘m)`,
      action: `Somsa · ${formatSom(BUFFET_PRICES.somsa)} so‘m`,
    },
    {
      id: 'buffet_non',
      food: 'non',
      ox: nonOffset,
      icon: 'cookie',
      label: `Obi non (${formatSom(BUFFET_PRICES.non)} so‘m)`,
      action: `Non · ${formatSom(BUFFET_PRICES.non)} so‘m`,
    },
    {
      id: 'buffet_choy',
      food: 'choy',
      ox: teaOffset,
      icon: 'coffee',
      label: `Issiq choy (${formatSom(BUFFET_PRICES.choy)} so‘m)`,
      action: `Choy · ${formatSom(BUFFET_PRICES.choy)} so‘m`,
    },
  ];

  foodSpecs.forEach((fs) => {
    registry.register(
      {
        id: fs.id,
        kind: 'buffet',
        position: new THREE.Vector3(centerX + fs.ox, counterTopY + 0.14, baseZ + 0.1),
        radius: 1.85,
        icon: fs.icon,
        facingX: 0,
        facingZ: 1,
        minDot: 0.45,
        action: fs.action,
        label: fs.label,
        canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator,
        use: () => {
          callbacks.onEatFood(fs.food);
        },
      },
      ['left-canteen-1'],
    );
  });

  // --- 2. "Go Home" Gate Post (beside main gate x = -2.35, z = 50.2) ---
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
  let steamClock = 0;
  const update = (minutes: number, dt = 0.016) => {
    steamClock += dt;
    for (let i = 0; i < steamWisps.length; i++) {
      const sw = steamWisps[i];
      const cyc = (steamClock * 0.48 + sw.phase) % 1;
      sw.mesh.position.set(
        sw.baseX + Math.sin(steamClock * 1.4 + sw.phase) * 0.015,
        0.068 + cyc * 0.115,
        sw.baseZ + Math.cos(steamClock * 1.2 + sw.phase) * 0.012,
      );
      const s = 0.5 + Math.sin(cyc * Math.PI) * 0.85;
      sw.mesh.scale.setScalar(s);
    }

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
  update(gameClock.now(), 0);

  return {
    group,
    update,
    dispose() {
      foodSpecs.forEach((fs) => registry.unregister(fs.id));
      registry.unregister('gate_go_home_post');
      disposables.forEach((d) => d.dispose());
    },
  };
}
