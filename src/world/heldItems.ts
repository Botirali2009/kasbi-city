import * as THREE from 'three';
import type { QualityPreset } from '../types/scene';

export type ConsumeFoodKind = 'somsa' | 'non' | 'choy';

export interface HeldItemsHandle {
  setHeldItem: (item: 'cup' | 'extinguisher' | 'book' | 'journal' | null) => void;
  setSpraying: (active: boolean) => void;
  triggerCupToss: (targetWorldPos: THREE.Vector3) => void;
  triggerConsumeFood: (kind: ConsumeFoodKind) => void;
  isConsuming: () => boolean;
  update: (dt: number, moveSpeed: number) => void;
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

interface SprayPuff {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}

function createExtinguisherLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#dc2626';
  g.fillRect(0, 0, 256, 128);

  // Clean high-contrast white & amber hazard band (no blurry tiny text)
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 30, 256, 68);
  g.fillStyle = '#f59e0b';
  g.fillRect(0, 30, 256, 8);
  g.fillRect(0, 90, 256, 8);

  // Minimal flame + pressure dial emblems
  g.fillStyle = '#dc2626';
  g.beginPath();
  g.moveTo(64, 44);
  g.quadraticCurveTo(78, 56, 74, 72);
  g.quadraticCurveTo(64, 84, 54, 72);
  g.quadraticCurveTo(50, 56, 64, 44);
  g.fill();

  g.fillStyle = '#16a34a';
  g.fillRect(110, 48, 22, 28);
  g.fillStyle = '#2563eb';
  g.fillRect(142, 48, 22, 28);
  g.fillStyle = '#1e293b';
  g.fillRect(174, 48, 22, 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();

  g.lineWidth = 8;
  g.strokeStyle = '#ef4444';
  g.beginPath();
  g.arc(32, 32, 22, Math.PI * 0.85, Math.PI * 1.25);
  g.stroke();

  g.strokeStyle = '#22c55e';
  g.beginPath();
  g.arc(32, 32, 22, Math.PI * 1.25, Math.PI * 1.75);
  g.stroke();

  g.strokeStyle = '#ef4444';
  g.beginPath();
  g.arc(32, 32, 22, Math.PI * 1.75, Math.PI * 2.15);
  g.stroke();

  g.strokeStyle = '#0f172a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(32, 32);
  g.lineTo(32, 13);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHeldItemsManager(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  initialQuality: QualityPreset,
): HeldItemsHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const handRoot = new THREE.Group();
  handRoot.name = 'fp-held-items';
  camera.add(handRoot);

  // 1. Disposable Water Cup Rig (held in lower-right hand)
  const cupPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.024, 0.0),
    new THREE.Vector2(0.032, 0.088),
    new THREE.Vector2(0.035, 0.091),
    new THREE.Vector2(0.031, 0.091),
    new THREE.Vector2(0.029, 0.082),
    new THREE.Vector2(0.022, 0.005),
    new THREE.Vector2(0.0, 0.005),
  ];
  const cupGeo = new THREE.LatheGeometry(cupPts, 16);
  const cupStripeGeo = new THREE.CylinderGeometry(0.03, 0.027, 0.022, 16, 1, true);
  cupStripeGeo.translate(0, 0.056, 0);

  const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.04 });
  const cupStripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45, metalness: 0.05 });

  const cupRig = new THREE.Group();
  const fpCupMesh = new THREE.Mesh(cupGeo, cupMat);
  const fpCupStripe = new THREE.Mesh(cupStripeGeo, cupStripeMat);
  cupRig.add(fpCupMesh, fpCupStripe);
  cupRig.position.set(0.24, -0.2, -0.4);
  cupRig.rotation.set(0.18, -0.2, 0.14);
  cupRig.visible = false;
  handRoot.add(cupRig);

  // World-space flying cup for 3D parabolic toss into trash bin
  const tossedCupGroup = new THREE.Group();
  tossedCupGroup.add(new THREE.Mesh(cupGeo, cupMat), new THREE.Mesh(cupStripeGeo, cupStripeMat));
  tossedCupGroup.visible = false;
  scene.add(tossedCupGroup);

  // 2. Sculpted First-Person Fire Extinguisher Rig
  const extRig = new THREE.Group();
  extRig.position.set(0.27, -0.27, -0.44);
  extRig.rotation.set(0.1, -0.26, 0.06);
  extRig.visible = false;
  handRoot.add(extRig);

  const extPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.07, 0.015),
    new THREE.Vector2(0.07, 0.34),
    new THREE.Vector2(0.06, 0.382),
    new THREE.Vector2(0.03, 0.412),
    new THREE.Vector2(0.02, 0.432),
    new THREE.Vector2(0.0, 0.432),
  ];
  const extTankGeo = new THREE.LatheGeometry(extPts, 18);
  const extBandGeo = new THREE.CylinderGeometry(0.071, 0.071, 0.14, 18, 1, true);
  extBandGeo.translate(0, 0.21, 0);

  const extLabelTex = createExtinguisherLabelTexture();
  const extGaugeTex = createGaugeFaceTexture();
  const extRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.36 });
  const extBandMat = new THREE.MeshStandardMaterial({ map: extLabelTex, roughness: 0.42, metalness: 0.08 });
  const extBrassMat = new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.28, metalness: 0.85 });
  const extRubberMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.72, metalness: 0.12 });
  const extGaugeMat = new THREE.MeshStandardMaterial({ map: extGaugeTex, roughness: 0.22, metalness: 0.1 });

  const extTankMesh = new THREE.Mesh(extTankGeo, extRedMat);
  const extBandMesh = new THREE.Mesh(extBandGeo, extBandMat);
  extBandMesh.rotation.y = Math.PI * 0.85;

  const valveGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.055, 12);
  valveGeo.translate(0, 0.455, 0);
  const valveMesh = new THREE.Mesh(valveGeo, extBrassMat);

  const handleCarryGeo = new THREE.BoxGeometry(0.02, 0.014, 0.095);
  handleCarryGeo.translate(0, 0.465, 0.045);
  const handleCarryMesh = new THREE.Mesh(handleCarryGeo, extRubberMat);

  const squeezePivot = new THREE.Group();
  squeezePivot.position.set(0, 0.482, 0.005);
  const leverGeo = new THREE.BoxGeometry(0.018, 0.012, 0.095);
  leverGeo.translate(0, 0.012, 0.045);
  const leverMesh = new THREE.Mesh(leverGeo, extBrassMat);
  squeezePivot.add(leverMesh);

  const gaugeBodyGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12);
  gaugeBodyGeo.rotateX(Math.PI * 0.5);
  gaugeBodyGeo.translate(0.022, 0.455, 0.012);
  const gaugeBodyMesh = new THREE.Mesh(gaugeBodyGeo, extBrassMat);

  const gaugeDialGeo = new THREE.CircleGeometry(0.013, 12);
  gaugeDialGeo.translate(0.022, 0.455, 0.019);
  const gaugeDialMesh = new THREE.Mesh(gaugeDialGeo, extGaugeMat);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.018, 0.455, -0.008),
    new THREE.Vector3(-0.088, 0.42, -0.05),
    new THREE.Vector3(-0.085, 0.35, -0.14),
    new THREE.Vector3(-0.065, 0.39, -0.22),
  ]);
  const hoseGeo = new THREE.TubeGeometry(hoseCurve, 10, 0.01, 7, false);
  const hoseMesh = new THREE.Mesh(hoseGeo, extRubberMat);

  const hornGeo = new THREE.CylinderGeometry(0.028, 0.013, 0.09, 10);
  hornGeo.rotateX(-Math.PI * 0.46);
  hornGeo.rotateZ(0.14);
  hornGeo.translate(-0.056, 0.402, -0.265);
  const hornMesh = new THREE.Mesh(hornGeo, extRubberMat);

  const nozzleAnchor = new THREE.Object3D();
  nozzleAnchor.position.set(-0.048, 0.408, -0.315);
  extRig.add(nozzleAnchor);

  extRig.add(
    extTankMesh,
    extBandMesh,
    valveMesh,
    handleCarryMesh,
    squeezePivot,
    gaugeBodyMesh,
    gaugeDialMesh,
    hoseMesh,
    hornMesh,
  );

  // 3. Instanced CO2 / Foam Spray Cloud Pool
  const MAX_PUFFS = 36;
  const puffGeo = new THREE.IcosahedronGeometry(0.072, 1);
  const puffMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.9,
    metalness: 0.0,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const puffInst = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffInst.frustumCulled = false;
  puffInst.renderOrder = 7;

  const dummy = new THREE.Object3D();
  dummy.position.set(0, -100, 0);
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = 0; i < MAX_PUFFS; i++) {
    puffInst.setMatrixAt(i, dummy.matrix);
  }
  puffInst.instanceMatrix.needsUpdate = true;
  scene.add(puffInst);

  const puffs: SprayPuff[] = Array.from({ length: MAX_PUFFS }, () => ({
    active: false,
    age: 0,
    life: 0.55,
    px: 0,
    py: 0,
    pz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
  }));

  // 4. First-Person Sculpted Uzbek Buffet Rigs (Somsa, Obi Non, Piyola Choy + rising steam)
  const consumeRig = new THREE.Group();
  consumeRig.visible = false;
  handRoot.add(consumeRig);

  const crustGoldenMat = new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.72, metalness: 0.02 });
  const crustToastMat = new THREE.MeshStandardMaterial({ color: 0x9b5a1e, roughness: 0.78, metalness: 0.02 });
  const sesameMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6, metalness: 0.0 });
  const napkinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88, metalness: 0.0 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.18, metalness: 0.05 });
  const cobaltMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.08 });
  const teaLiquidMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.12,
    metalness: 0.06,
    transparent: true,
    opacity: 0.9,
  });
  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  // 4A. Flaky Baked Somsa inside paper napkin sleeve
  const somsaGroup = new THREE.Group();
  const somsaBodyGeo = new THREE.CylinderGeometry(0.044, 0.054, 0.032, 3);
  somsaBodyGeo.scale(1.05, 1.0, 1.12);
  const somsaBody = new THREE.Mesh(somsaBodyGeo, crustGoldenMat);
  somsaBody.position.set(0, 0.016, 0);
  const somsaDomeGeo = new THREE.SphereGeometry(0.038, 12, 8);
  somsaDomeGeo.scale(1.05, 0.42, 1.1);
  const somsaDome = new THREE.Mesh(somsaDomeGeo, crustGoldenMat);
  somsaDome.position.set(0, 0.028, 0.004);
  const somsaSpotGeo = new THREE.SphereGeometry(0.003, 6, 4);
  const sesameCoords: Array<[number, number, number]> = [
    [-0.012, 0.041, 0.008],
    [0.011, 0.04, 0.012],
    [0.0, 0.043, -0.008],
    [-0.008, 0.039, -0.016],
    [0.015, 0.038, -0.005],
  ];
  somsaGroup.add(somsaBody, somsaDome);
  sesameCoords.forEach(([sx, sy, sz]) => {
    const seed = new THREE.Mesh(somsaSpotGeo, sesameMat);
    seed.position.set(sx, sy, sz);
    seed.scale.set(1.3, 0.55, 0.9);
    somsaGroup.add(seed);
  });
  const somsaNapkinGeo = new THREE.BoxGeometry(0.072, 0.024, 0.058);
  const somsaNapkin = new THREE.Mesh(somsaNapkinGeo, napkinMat);
  somsaNapkin.position.set(0, 0.002, 0.022);
  somsaNapkin.rotation.x = 0.08;
  somsaGroup.add(somsaNapkin);
  somsaGroup.visible = false;
  consumeRig.add(somsaGroup);

  // 4B. Sculpted Uzbek Obi Non bread (puffy rim + stamped center + dark crust specks)
  const nonGroup = new THREE.Group();
  const nonRimGeo = new THREE.TorusGeometry(0.048, 0.019, 10, 20);
  nonRimGeo.rotateX(Math.PI * 0.5);
  const nonRim = new THREE.Mesh(nonRimGeo, crustGoldenMat);
  nonRim.position.set(0, 0.018, 0);
  const nonCenterGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.016, 18);
  const nonCenter = new THREE.Mesh(nonCenterGeo, crustGoldenMat);
  nonCenter.position.set(0, 0.012, 0);
  const nonStampGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 6);
  nonGroup.add(nonRim, nonCenter);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const dot = new THREE.Mesh(nonStampGeo, crustToastMat);
    dot.position.set(Math.cos(ang) * 0.016, 0.021, Math.sin(ang) * 0.016);
    nonGroup.add(dot);
  }
  const centerDot = new THREE.Mesh(nonStampGeo, crustToastMat);
  centerDot.position.set(0, 0.021, 0);
  nonGroup.add(centerDot);
  nonGroup.visible = false;
  consumeRig.add(nonGroup);

  // 4C. Traditional Uzbek Piyola + Amber Tea + Rising Steam Puffs
  const choyGroup = new THREE.Group();
  const piyolaPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.021, 0.0),
    new THREE.Vector2(0.023, 0.008),
    new THREE.Vector2(0.036, 0.028),
    new THREE.Vector2(0.046, 0.056),
    new THREE.Vector2(0.049, 0.062),
    new THREE.Vector2(0.045, 0.062),
    new THREE.Vector2(0.034, 0.032),
    new THREE.Vector2(0.02, 0.01),
    new THREE.Vector2(0.0, 0.008),
  ];
  const piyolaGeo = new THREE.LatheGeometry(piyolaPts, 20);
  const piyolaMesh = new THREE.Mesh(piyolaGeo, porcelainMat);
  const piyolaBandGeo = new THREE.CylinderGeometry(0.048, 0.0445, 0.011, 20, 1, true);
  piyolaBandGeo.translate(0, 0.051, 0);
  const piyolaBand = new THREE.Mesh(piyolaBandGeo, cobaltMat);
  const teaDiskGeo = new THREE.CylinderGeometry(0.039, 0.032, 0.006, 18);
  const teaDisk = new THREE.Mesh(teaDiskGeo, teaLiquidMat);
  teaDisk.position.set(0, 0.047, 0);

  const steamGeo = new THREE.SphereGeometry(0.008, 7, 5);
  const steamPuffs = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(steamGeo, steamMat);
    choyGroup.add(m);
    return m;
  });

  choyGroup.add(piyolaMesh, piyolaBand, teaDisk);
  choyGroup.visible = false;
  consumeRig.add(choyGroup);

  // 5. Held Library Hardcover Book Rig
  const bookRig = new THREE.Group();
  const bookCoverGeo = new THREE.BoxGeometry(0.165, 0.225, 0.032);
  const bookPagesGeo = new THREE.BoxGeometry(0.156, 0.214, 0.025);
  const bookBandGeo = new THREE.BoxGeometry(0.167, 0.016, 0.034);
  const bookCoverMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.68, metalness: 0.08 });
  const bookPagesMat = new THREE.MeshStandardMaterial({ color: 0xf4efe1, roughness: 0.92, metalness: 0.0 });
  const bookBandMat = new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.28, metalness: 0.72 });
  const bCover = new THREE.Mesh(bookCoverGeo, bookCoverMat);
  const bPages = new THREE.Mesh(bookPagesGeo, bookPagesMat);
  bPages.position.set(0.005, 0, 0);
  const bBandTop = new THREE.Mesh(bookBandGeo, bookBandMat);
  bBandTop.position.set(0, 0.072, 0);
  const bBandBot = new THREE.Mesh(bookBandGeo, bookBandMat);
  bBandBot.position.set(0, -0.072, 0);
  bookRig.add(bCover, bPages, bBandTop, bBandBot);
  bookRig.position.set(0.26, -0.24, -0.44);
  bookRig.rotation.set(-0.35, -0.48, 0.12);
  bookRig.visible = false;
  handRoot.add(bookRig);

  // 6. Held Class Journal (Sinf jurnali) Rig — wider burgundy register with gold spine bands
  const journalRig = new THREE.Group();
  const journalCoverGeo = new THREE.BoxGeometry(0.195, 0.26, 0.028);
  const journalPagesGeo = new THREE.BoxGeometry(0.184, 0.248, 0.021);
  const journalStripeGeo = new THREE.BoxGeometry(0.197, 0.022, 0.03);
  const journalCoverMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.58, metalness: 0.12 });
  const jCover = new THREE.Mesh(journalCoverGeo, journalCoverMat);
  const jPages = new THREE.Mesh(journalPagesGeo, bookPagesMat);
  jPages.position.set(0.005, 0, 0);
  const jStripe = new THREE.Mesh(journalStripeGeo, bookBandMat);
  jStripe.position.set(0, 0.045, 0);
  journalRig.add(jCover, jPages, jStripe);
  journalRig.position.set(0.25, -0.24, -0.45);
  journalRig.rotation.set(-0.32, -0.42, 0.1);
  journalRig.visible = false;
  handRoot.add(journalRig);

  disposables.push(
    journalCoverGeo,
    journalPagesGeo,
    journalStripeGeo,
    journalCoverMat,
    bookCoverGeo,
    bookPagesGeo,
    bookBandGeo,
    bookCoverMat,
    bookPagesMat,
    bookBandMat,
    cupGeo,
    cupStripeGeo,
    cupMat,
    cupStripeMat,
    extTankGeo,
    extBandGeo,
    extLabelTex,
    extGaugeTex,
    extRedMat,
    extBandMat,
    extBrassMat,
    extRubberMat,
    extGaugeMat,
    valveGeo,
    handleCarryGeo,
    leverGeo,
    gaugeBodyGeo,
    gaugeDialGeo,
    hoseGeo,
    hornGeo,
    puffGeo,
    puffMat,
    crustGoldenMat,
    crustToastMat,
    sesameMat,
    napkinMat,
    porcelainMat,
    cobaltMat,
    teaLiquidMat,
    steamMat,
    somsaBodyGeo,
    somsaDomeGeo,
    somsaSpotGeo,
    somsaNapkinGeo,
    nonRimGeo,
    nonCenterGeo,
    nonStampGeo,
    piyolaGeo,
    piyolaBandGeo,
    teaDiskGeo,
    steamGeo,
  );

  let activeItem: 'cup' | 'extinguisher' | 'book' | 'journal' | null = null;
  let consumeKind: ConsumeFoodKind | null = null;
  let consumeElapsed = 0;
  const CONSUME_DURATION = 1.85;
  let spraying = false;
  let maxActivePuffs = initialQuality === 'low' ? 18 : 36;
  let bobPhase = 0;
  let squeezeLerp = 0;
  let emitAccum = 0;
  let nextPuffIdx = 0;
  let hasVisiblePuffs = false;

  // Parabolic cup toss state
  let tossing = false;
  let tossT = 0;
  const tossStart = new THREE.Vector3();
  const tossEnd = new THREE.Vector3();

  const _nozzlePos = new THREE.Vector3();
  const _lookDir = new THREE.Vector3();

  const triggerCupToss = (targetWorldPos: THREE.Vector3) => {
    camera.updateMatrixWorld();
    tossStart.set(0.24, -0.18, -0.4).applyMatrix4(camera.matrixWorld);
    tossEnd.copy(targetWorldPos);
    tossing = true;
    tossT = 0;
    tossedCupGroup.visible = true;
    tossedCupGroup.position.copy(tossStart);
    tossedCupGroup.rotation.set(0.2, camera.rotation.y, 0.15);
    tossedCupGroup.scale.setScalar(1);
    cupRig.visible = false;
  };

  const spawnPuff = () => {
    nozzleAnchor.getWorldPosition(_nozzlePos);
    camera.getWorldDirection(_lookDir);

    const slot = nextPuffIdx % maxActivePuffs;
    nextPuffIdx++;
    const p = puffs[slot];
    const spreadX = (Math.random() - 0.5) * 1.45;
    const spreadY = (Math.random() - 0.5) * 1.15;
    const spreadZ = (Math.random() - 0.5) * 1.45;
    const speed = 7.4 + Math.random() * 2.2;

    p.active = true;
    p.age = 0;
    p.life = 0.44 + Math.random() * 0.22;
    p.px = _nozzlePos.x;
    p.py = _nozzlePos.y;
    p.pz = _nozzlePos.z;
    p.vx = _lookDir.x * speed + spreadX;
    p.vy = _lookDir.y * speed + spreadY;
    p.vz = _lookDir.z * speed + spreadZ;
    p.spin = (Math.random() - 0.5) * 6;
    hasVisiblePuffs = true;
  };

  const triggerConsumeFood = (kind: ConsumeFoodKind) => {
    consumeKind = kind;
    consumeElapsed = 0;
    spraying = false;
    somsaGroup.visible = kind === 'somsa';
    nonGroup.visible = kind === 'non';
    choyGroup.visible = kind === 'choy';
    somsaGroup.scale.setScalar(1);
    nonGroup.scale.setScalar(1);
    teaDisk.position.y = 0.047;
    teaDisk.scale.set(1, 1, 1);
    consumeRig.visible = true;
    consumeRig.position.set(0.24, -0.24, -0.42);
    consumeRig.rotation.set(0.2, -0.25, 0.08);
  };

  const smooth01 = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  };

  const update = (dt: number, moveSpeed: number) => {
    const bobAmp = Math.min(1, moveSpeed / 4.2);
    if (bobAmp > 0.04) {
      bobPhase += dt * (4.5 + bobAmp * 4.5);
    }

    if (consumeKind !== null) {
      consumeElapsed += dt;
      if (consumeElapsed >= CONSUME_DURATION) {
        consumeKind = null;
        consumeRig.visible = false;
        somsaGroup.visible = false;
        nonGroup.visible = false;
        choyGroup.visible = false;
      } else {
        const t = consumeElapsed;
        let x = 0.08;
        let y = -0.09;
        let z = -0.25;
        let rx = 0.16;
        let ry = -0.22;
        let rz = 0.08;

        if (t < 0.34) {
          const k = smooth01(t / 0.34);
          x = 0.24 + (0.09 - 0.24) * k;
          y = -0.24 + (-0.095 + 0.24) * k;
          z = -0.42 + (-0.26 + 0.42) * k;
          rx = 0.2 - 0.04 * k;
          ry = -0.26 + 0.04 * k;
          rz = 0.08;
        } else if (t < 0.72) {
          const s = Math.sin(smooth01((t - 0.34) / 0.38) * Math.PI);
          x = 0.09 - 0.06 * s;
          y = -0.095 + 0.062 * s;
          z = -0.26 + 0.075 * s;
          rx = consumeKind === 'choy' ? 0.16 + 0.36 * s : 0.16 - 0.24 * s;
          ry = -0.22 + 0.12 * s;
          rz = 0.08 - 0.06 * s;
        } else if (t < 0.90) {
          const k = smooth01((t - 0.72) / 0.18);
          x = 0.09 - 0.008 * Math.sin(k * Math.PI);
          y = -0.095 - 0.01 * Math.sin(k * Math.PI);
          z = -0.26;
          rx = 0.14;
          ry = -0.22;
          rz = 0.08;
        } else if (t < 1.34) {
          const s = Math.sin(smooth01((t - 0.90) / 0.44) * Math.PI);
          x = 0.09 - 0.065 * s;
          y = -0.095 + 0.068 * s;
          z = -0.26 + 0.08 * s;
          rx = consumeKind === 'choy' ? 0.14 + 0.44 * s : 0.14 - 0.28 * s;
          ry = -0.22 + 0.14 * s;
          rz = 0.08 - 0.08 * s;
        } else {
          const k = smooth01((t - 1.34) / (CONSUME_DURATION - 1.34));
          x = 0.09 + (0.26 - 0.09) * k;
          y = -0.095 + (-0.28 + 0.095) * k;
          z = -0.26 + (-0.42 + 0.26) * k;
          rx = 0.14 + 0.16 * k;
          ry = -0.22;
          rz = 0.08;
        }

        consumeRig.position.set(x, y, z);
        consumeRig.rotation.set(rx, ry, rz);

        // Bite shrinkage & tea level drop synced to bite/sip peaks (0.48s and 1.08s)
        const biteStage = t > 1.12 ? 2 : t > 0.52 ? 1 : 0;
        if (consumeKind === 'somsa') {
          const targetS = biteStage === 0 ? 1 : biteStage === 1 ? 0.72 : 0.4;
          somsaGroup.scale.setScalar(somsaGroup.scale.x + (targetS - somsaGroup.scale.x) * Math.min(1, dt * 10));
        } else if (consumeKind === 'non') {
          const targetS = biteStage === 0 ? 1 : biteStage === 1 ? 0.75 : 0.44;
          nonGroup.scale.setScalar(nonGroup.scale.x + (targetS - nonGroup.scale.x) * Math.min(1, dt * 10));
        } else if (consumeKind === 'choy') {
          const targetY = biteStage === 0 ? 0.047 : biteStage === 1 ? 0.036 : 0.024;
          const targetR = biteStage === 0 ? 1 : biteStage === 1 ? 0.87 : 0.74;
          teaDisk.position.y += (targetY - teaDisk.position.y) * Math.min(1, dt * 9);
          const curR = teaDisk.scale.x + (targetR - teaDisk.scale.x) * Math.min(1, dt * 9);
          teaDisk.scale.set(curR, 1, curR);

          for (let i = 0; i < steamPuffs.length; i++) {
            const sp = steamPuffs[i];
            const cyc = (t * 0.95 + i * 0.33) % 1;
            sp.position.set(
              Math.sin(t * 2.5 + i * 2.1) * 0.014,
              0.055 + cyc * 0.068,
              Math.cos(t * 2.1 + i * 1.7) * 0.012,
            );
            const fade = Math.sin(cyc * Math.PI);
            sp.scale.setScalar(0.55 + fade * 0.75);
          }
        }
      }
    }

    const showingConsume = consumeKind !== null;

    if (activeItem === 'cup' && !tossing && !showingConsume) {
      cupRig.visible = true;
      cupRig.position.set(
        0.24 + Math.sin(bobPhase * 0.5) * 0.008 * bobAmp,
        -0.2 + Math.abs(Math.cos(bobPhase)) * 0.01 * bobAmp,
        -0.4,
      );
    } else {
      cupRig.visible = false;
    }

    if (activeItem === 'extinguisher' && !showingConsume) {
      extRig.visible = true;
      const targetSq = spraying ? 1 : 0;
      squeezeLerp += (targetSq - squeezeLerp) * Math.min(1, dt * 18);
      squeezePivot.rotation.x = -0.22 * squeezeLerp;
      const jitterX = spraying ? (Math.random() - 0.5) * 0.0035 : 0;
      const jitterY = spraying ? (Math.random() - 0.5) * 0.0035 : 0;
      extRig.position.set(
        0.27 + Math.sin(bobPhase * 0.5) * 0.009 * bobAmp + jitterX,
        -0.27 + Math.abs(Math.cos(bobPhase)) * 0.011 * bobAmp + jitterY,
        -0.44 + squeezeLerp * 0.015,
      );
    } else {
      extRig.visible = false;
      spraying = false;
      squeezeLerp = 0;
    }

    if (activeItem === 'book' && !showingConsume) {
      bookRig.visible = true;
      bookRig.position.set(
        0.26 + Math.sin(bobPhase * 0.5) * 0.008 * bobAmp,
        -0.24 + Math.abs(Math.cos(bobPhase)) * 0.01 * bobAmp,
        -0.44,
      );
    } else {
      bookRig.visible = false;
    }

    if (activeItem === 'journal' && !showingConsume) {
      journalRig.visible = true;
      journalRig.position.set(
        0.25 + Math.sin(bobPhase * 0.5) * 0.008 * bobAmp,
        -0.24 + Math.abs(Math.cos(bobPhase)) * 0.01 * bobAmp,
        -0.45,
      );
    } else {
      journalRig.visible = false;
    }

    // Advance 3D cup toss arc
    if (tossing) {
      tossT += dt / 0.42;
      if (tossT >= 1) {
        tossing = false;
        tossedCupGroup.visible = false;
      } else {
        const t = tossT;
        const arcY = 4 * 0.34 * t * (1 - t);
        tossedCupGroup.position.lerpVectors(tossStart, tossEnd, t);
        tossedCupGroup.position.y += arcY;
        tossedCupGroup.rotation.x += dt * 11;
        tossedCupGroup.rotation.z += dt * 7.5;
        const s = t > 0.82 ? Math.max(0.25, 1 - (t - 0.82) * 4) : 1;
        tossedCupGroup.scale.setScalar(s);
      }
    }

    // Emit & advance spray cloud puffs
    if (spraying && activeItem === 'extinguisher') {
      emitAccum += dt * (maxActivePuffs * 2.1);
      while (emitAccum >= 1) {
        emitAccum -= 1;
        spawnPuff();
      }
    } else {
      emitAccum = 0;
    }

    if (hasVisiblePuffs) {
      let anyAlive = false;
      const drag = Math.exp(-3.4 * dt);
      for (let i = 0; i < MAX_PUFFS; i++) {
        const p = puffs[i];
        if (!p.active) {
          dummy.position.set(0, -100, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          puffInst.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          dummy.position.set(0, -100, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          puffInst.setMatrixAt(i, dummy.matrix);
          continue;
        }
        anyAlive = true;
        p.vx *= drag;
        p.vy = p.vy * drag + 0.55 * dt;
        p.vz *= drag;
        p.px += p.vx * dt;
        p.py += p.vy * dt;
        p.pz += p.vz * dt;

        const prog = p.age / p.life;
        const grow = 0.75 + prog * 3.1;
        const fadeOut = prog > 0.72 ? Math.max(0.05, 1 - (prog - 0.72) / 0.28) : 1;
        dummy.position.set(p.px, p.py, p.pz);
        dummy.rotation.set(p.age * p.spin, p.age * p.spin * 0.7, 0);
        dummy.scale.setScalar(grow * fadeOut);
        dummy.updateMatrix();
        puffInst.setMatrixAt(i, dummy.matrix);
      }
      puffInst.instanceMatrix.needsUpdate = true;
      hasVisiblePuffs = anyAlive;
    }
  };

  return {
    setHeldItem(item) {
      activeItem = item;
      if (item !== 'extinguisher') spraying = false;
    },
    setSpraying(active) {
      spraying = active && activeItem === 'extinguisher';
    },
    triggerCupToss,
    triggerConsumeFood,
    isConsuming: () => consumeKind !== null,
    update,
    setQuality(quality) {
      maxActivePuffs = quality === 'low' ? 18 : 36;
    },
    dispose() {
      camera.remove(handRoot);
      scene.remove(tossedCupGroup, puffInst);
      disposables.forEach((d) => d.dispose());
    },
  };
}
