import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface StreetYardHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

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

/** Creates icon-only road sign textures (zero commercial logos or clutter text). */
function createRoadSignTexture(kind: 'children' | 'crosswalk' | 'noParking' | 'busStop'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);

  if (kind === 'children') {
    // Red-bordered white warning triangle with 2 running children silhouettes
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#dc2626';
    g.lineWidth = 22;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(128, 22);
    g.lineTo(234, 224);
    g.lineTo(22, 224);
    g.closePath();
    g.fill();
    g.stroke();

    // Two clean running child silhouettes
    g.fillStyle = '#111827';
    g.strokeStyle = '#111827';
    g.lineCap = 'round';
    g.lineWidth = 10;
    // Left child
    g.beginPath();
    g.arc(106, 118, 12, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(106, 132);
    g.lineTo(100, 168);
    g.lineTo(84, 198);
    g.moveTo(100, 168);
    g.lineTo(118, 196);
    g.moveTo(104, 144);
    g.lineTo(84, 156);
    g.moveTo(104, 144);
    g.lineTo(124, 152);
    g.stroke();
    // Right smaller child
    g.beginPath();
    g.arc(154, 132, 10, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(154, 144);
    g.lineTo(148, 174);
    g.lineTo(136, 198);
    g.moveTo(148, 174);
    g.lineTo(166, 198);
    g.moveTo(152, 152);
    g.lineTo(134, 160);
    g.moveTo(152, 152);
    g.lineTo(170, 162);
    g.stroke();
  } else if (kind === 'crosswalk') {
    // Blue square pedestrian crosswalk sign (white inner triangle + walking person + zebra bars)
    g.fillStyle = '#1d4ed8';
    g.fillRect(8, 8, 240, 240);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 10;
    g.strokeRect(14, 14, 228, 228);

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(128, 36);
    g.lineTo(222, 212);
    g.lineTo(34, 212);
    g.closePath();
    g.fill();

    // Zebra stripes
    g.fillStyle = '#111827';
    for (let i = 0; i < 4; i++) {
      g.fillRect(68 + i * 32, 190, 20, 12);
    }
    // Walking figure
    g.beginPath();
    g.arc(128, 92, 12, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111827';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(128, 108);
    g.lineTo(124, 148);
    g.lineTo(106, 182);
    g.moveTo(124, 148);
    g.lineTo(146, 182);
    g.moveTo(126, 122);
    g.lineTo(104, 138);
    g.moveTo(126, 122);
    g.lineTo(150, 136);
    g.stroke();
  } else if (kind === 'noParking') {
    // Round blue sign with thick red ring & diagonal cross (No Stopping)
    g.fillStyle = '#1d4ed8';
    g.beginPath();
    g.arc(128, 128, 114, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#dc2626';
    g.lineWidth = 26;
    g.beginPath();
    g.arc(128, 128, 102, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(54, 54);
    g.lineTo(202, 202);
    g.moveTo(202, 54);
    g.lineTo(54, 202);
    g.stroke();
  } else {
    // Blue square Bus Stop icon (stylized bus silhouette)
    g.fillStyle = '#1d4ed8';
    g.fillRect(8, 8, 240, 240);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 10;
    g.strokeRect(14, 14, 228, 228);

    g.fillStyle = '#ffffff';
    g.fillRect(62, 52, 132, 134);
    g.fillStyle = '#1d4ed8';
    g.fillRect(74, 72, 108, 56);
    g.fillRect(92, 58, 72, 8);
    g.beginPath();
    g.arc(88, 156, 11, 0, Math.PI * 2);
    g.arc(168, 156, 11, 0, Math.PI * 2);
    g.fill();
    // Wheels
    g.fillStyle = '#ffffff';
    g.fillRect(76, 186, 22, 18);
    g.fillRect(158, 186, 22, 18);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural weathered road-line canvas texture for crisp markings without stark synthetic white. */
function createStormGrateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2d333b';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#48515c';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);
  g.fillStyle = '#0f1318';
  for (let y = 16; y < 112; y += 16) {
    g.fillRect(16, y, 42, 8);
    g.fillRect(70, y, 42, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural low-poly residential facade texture for distant neighborhood horizon buildings. */
function createDistantFacadeTexture(wallColor: string, accentColor: string, floors: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = wallColor;
  g.fillRect(0, 0, 256, 256);

  // Subtle floor stringcourse bands
  const rowH = 256 / floors;
  for (let f = 0; f < floors; f++) {
    const ry = f * rowH;
    g.fillStyle = accentColor;
    g.fillRect(0, ry + rowH - 5, 256, 5);
    // 4 neat residential windows per bay
    for (let w = 0; w < 4; w++) {
      const wx = 18 + w * 60;
      const wy = ry + rowH * 0.22;
      const wh = rowH * 0.56;
      g.fillStyle = '#d4dce6';
      g.fillRect(wx - 3, wy - 3, 40, wh + 6);
      g.fillStyle = (f + w) % 3 === 0 ? '#5c7899' : '#4a6484';
      g.fillRect(wx, wy, 34, wh);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(wx + 16, wy, 2, wh);
      g.fillRect(wx, wy + wh * 0.45, 34, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Builds sculpted slatted park bench wood geometry (pivot at bottom-center, facing +Z). */
function createBenchWoodGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 5 contoured seat slats
  for (let s = 0; s < 5; s++) {
    const slat = new THREE.BoxGeometry(1.86, 0.032, 0.072);
    const z = -0.17 + s * 0.088;
    const dip = s === 0 ? -0.01 : s === 4 ? 0.006 : 0;
    slat.translate(0, 0.44 + dip, z);
    parts.push(slat);
  }
  // 4 ergonomically angled backrest slats (leaning back 14 deg)
  for (let b = 0; b < 4; b++) {
    const slat = new THREE.BoxGeometry(1.86, 0.078, 0.028);
    slat.rotateX(-0.24);
    slat.translate(0, 0.58 + b * 0.095, -0.225 - b * 0.023);
    parts.push(slat);
  }
  return safeMerge(parts);
}

/** Builds sculpted cast-iron park bench side frames, legs & curved armrests (facing +Z). */
function createBenchIronGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.78, 0.78]) {
    // Front & rear sturdy cast-iron legs
    const frontLeg = new THREE.BoxGeometry(0.052, 0.44, 0.052);
    frontLeg.translate(sx, 0.22, 0.16);
    parts.push(frontLeg);

    const rearLeg = new THREE.BoxGeometry(0.052, 0.45, 0.052);
    rearLeg.translate(sx, 0.225, -0.18);
    parts.push(rearLeg);

    // Seat bearer bar
    const seatBar = new THREE.BoxGeometry(0.046, 0.044, 0.44);
    seatBar.translate(sx, 0.415, 0);
    parts.push(seatBar);

    // Angled backrest support stanchion
    const backPost = new THREE.BoxGeometry(0.042, 0.5, 0.042);
    backPost.rotateX(-0.24);
    backPost.translate(sx, 0.66, -0.255);
    parts.push(backPost);

    // Sculpted armrest loop + front vertical riser
    const armFront = new THREE.BoxGeometry(0.036, 0.19, 0.036);
    armFront.translate(sx, 0.525, 0.15);
    parts.push(armFront);

    const armTop = new THREE.BoxGeometry(0.044, 0.032, 0.4);
    armTop.translate(sx, 0.62, -0.04);
    parts.push(armTop);

    // Lower cross-brace bar
    const brace = new THREE.BoxGeometry(0.03, 0.03, 0.34);
    brace.translate(sx, 0.14, -0.01);
    parts.push(brace);
  }
  // Under-seat central diagonal stiffener bar
  const rail = new THREE.BoxGeometry(1.56, 0.032, 0.032);
  rail.translate(0, 0.38, -0.02);
  parts.push(rail);
  return safeMerge(parts);
}

/**
 * Builds Stage 4: Street, Courtyard, Realistic Park Benches, Guardhouse, Bike Rack,
 * Road Markings, Zebra Crosswalk, Speed Bumps, Working Traffic Light, Icon-Only Road Signs,
 * LED Streetlights, Modern Glass Bus Stop, 8 Parked Brand-Free Vehicles, Shrubs & Distant Horizon.
 */
export function buildStreetAndYard(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): StreetYardHandle {
  const group = new THREE.Group();
  group.name = 'stage4_street_and_yard';
  const disposables: Array<{ dispose: () => void }> = [];
  const highOnlyObjects: THREE.Object3D[] = [];

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.38, metalness: 0.72 });
  const poleGreyMat = new THREE.MeshStandardMaterial({ color: 0x646e7a, roughness: 0.42, metalness: 0.68 });
  const curbConcreteMat = new THREE.MeshStandardMaterial({ color: 0xc5c9ce, roughness: 0.88, metalness: 0.02 });
  const roadLineMat = new THREE.MeshStandardMaterial({
    color: 0xe2e6eb,
    roughness: 0.82,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const bumpYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65, metalness: 0.05 });
  const bumpBlackMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.72, metalness: 0.08 });
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x8f562e, roughness: 0.52, metalness: 0.04 });
  const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.36, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8d0da, roughness: 0.22, metalness: 0.88 });
  const glassTintMat = new THREE.MeshPhysicalMaterial({
    color: 0x26384d,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.82,
  });
  const busGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb9ddf5,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.88, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb8c0ca, roughness: 0.26, metalness: 0.82 });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff4d0,
    emissiveIntensity: 0.35,
    roughness: 0.14,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  const stormTex = createStormGrateTexture();
  const stormMat = new THREE.MeshStandardMaterial({
    map: stormTex,
    roughness: 0.58,
    metalness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  disposables.push(
    unitBox,
    darkSteelMat,
    poleGreyMat,
    curbConcreteMat,
    roadLineMat,
    bumpYellowMat,
    bumpBlackMat,
    benchWoodMat,
    benchIronMat,
    chromeMat,
    glassTintMat,
    busGlassMat,
    tireMat,
    rimMat,
    headLightMat,
    tailLightMat,
    stormTex,
    stormMat,
  );

  const addBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    cast = true,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(unitBox, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- 1. SIDEWALKS (TROTUAR), 15CM CURBS (BORDYUR), ROAD MARKINGS, ZEBRA CROSSWALK, SPEED BUMPS & STORM GRATES ---
  {
    const roadGrp = new THREE.Group();
    // North sidewalk (between school fence z=50.15 and north road curb z=52.88) & South sidewalk (z=61.12..63.85)
    const swSegments: Array<[number, number, number, number]> = [
      [-125, -5.65, 50.15, 52.88],
      [5.65, 125, 50.15, 52.88],
      [-125, -5.7, 61.12, 63.85],
      [5.7, 125, 61.12, 63.85],
    ];
    swSegments.forEach(([x0, x1, z0, z1]) => {
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      addBox(roadGrp, cx, 0.075, cz, x1 - x0, 0.15, z1 - z0, mats.paving, false);
    });

    // 15cm Raised Concrete Curbs along both road edges (leaving clean driveway opening at x = -5.65..5.65)
    [
      [-125, -5.65, 52.94],
      [5.65, 125, 52.94],
      [-125, -5.7, 61.06],
      [5.7, 125, 61.06],
    ].forEach(([x0, x1, cz]) => {
      addBox(roadGrp, (x0 + x1) * 0.5, 0.095, cz, x1 - x0, 0.19, 0.18, curbConcreteMat, false);
    });

    // Crisp weathered road markings at y = 0.072 (above asphalt top 0.06 + polygonOffset -4 -> ZERO Z-fighting!)
    const lineGeo = new THREE.PlaneGeometry(1, 1);
    lineGeo.rotateX(-Math.PI * 0.5);
    disposables.push(lineGeo);

    const markings: Array<[number, number, number, number]> = [];
    // Dashed centerline (z = 57.0)
    for (let x = -126; x <= 122; x += 6.5) {
      if (x > -7.2 && x < 4.5) continue; // skip crosswalk
      markings.push([x + 1.6, 57.0, 3.2, 0.16]);
    }
    // Solid outer shoulder lines (z = 53.35 and z = 60.65)
    markings.push([-67, 53.35, 122, 0.14], [67, 53.35, 122, 0.14]);
    markings.push([-67, 60.65, 122, 0.14], [67, 60.65, 122, 0.14]);

    // Zebra Crosswalk in front of school gate (x = -4.0..4.0, z = 53.6..60.4, 9 bold bars)
    for (let i = -4; i <= 4; i++) {
      markings.push([i * 0.92, 57.0, 0.48, 6.4]);
    }
    // Stop lines flanking crosswalk
    markings.push([-6.5, 55.1, 0.36, 3.3], [6.5, 58.9, 0.36, 3.3]);

    const markInst = new THREE.InstancedMesh(lineGeo, roadLineMat, markings.length);
    const dummy = new THREE.Object3D();
    markings.forEach(([mx, mz, mw, md], idx) => {
      dummy.position.set(mx, 0.074, mz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(mw, 1, md);
      dummy.updateMatrix();
      markInst.setMatrixAt(idx, dummy.matrix);
    });
    markInst.instanceMatrix.needsUpdate = true;
    markInst.frustumCulled = false;
    markInst.renderOrder = 3;
    roadGrp.add(markInst);

    // 2 Yellow-Black Striped Speed Bumps (Lejachiy politseyskiy) flanking the crosswalk at x = -14.5 and x = +14.5
    [-14.5, 14.5].forEach((bx) => {
      const stripes = 14;
      const zStart = 53.3;
      const segD = 7.4 / stripes;
      for (let s = 0; s < stripes; s++) {
        const sz = zStart + (s + 0.5) * segD;
        addBox(roadGrp, bx, 0.088, sz, 0.58, 0.06, segD - 0.005, s % 2 === 0 ? bumpYellowMat : bumpBlackMat, false);
      }
    });

    // Cast-iron storm drain grates (lyuk / panjara) every 25m along gutters
    const grateGeo = new THREE.PlaneGeometry(0.62, 0.42);
    grateGeo.rotateX(-Math.PI * 0.5);
    disposables.push(grateGeo);
    const grateXs = [-75, -50, -25, 25, 50, 75];
    const grateInst = new THREE.InstancedMesh(grateGeo, stormMat, grateXs.length * 2);
    let gi = 0;
    grateXs.forEach((gx) => {
      [53.24, 60.76].forEach((gz) => {
        dummy.position.set(gx, 0.068, gz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        grateInst.setMatrixAt(gi++, dummy.matrix);
      });
    });
    grateInst.instanceMatrix.needsUpdate = true;
    grateInst.frustumCulled = false;
    roadGrp.add(grateInst);

    group.add(roadGrp);
  }

  // --- 2. SECURITY GUARDHOUSE (QOROVUL BUDKASI) BESIDE MAIN GATE ---
  {
    const guard = new THREE.Group();
    const gx = 7.9;
    const gz = 48.2;
    guard.position.set(gx, 0, gz);

    // Concrete foundation plinth
    addBox(guard, 0, 0.1, 0, 2.7, 0.2, 2.4, mats.plinth);
    // Lower insulated wall dado (y = 0.2..1.15)
    addBox(guard, 0, 0.675, 0, 2.55, 0.95, 2.25, mats.white);
    // Corner aluminum window mullions
    [
      [-1.22, -1.07],
      [1.22, -1.07],
      [-1.22, 1.07],
      [1.22, 1.07],
    ].forEach(([cx, cz]) => {
      addBox(guard, cx, 1.72, cz, 0.1, 1.15, 0.1, darkSteelMat);
    });
    // Back solid wall (east side) & panoramic surveillance glass on South (gate), West (driveway), North (yard)
    addBox(guard, 1.22, 1.72, 0, 0.1, 1.15, 2.15, mats.white);
    addBox(guard, 0, 1.72, 1.07, 2.34, 1.08, 0.04, busGlassMat, false);
    addBox(guard, -1.22, 1.72, 0, 0.04, 1.08, 2.04, busGlassMat, false);
    addBox(guard, 0, 1.72, -1.07, 2.34, 1.08, 0.04, busGlassMat, false);
    // Interior desk + monitor silhouette so looking through the glass feels alive
    addBox(guard, -0.55, 0.95, 0.45, 0.95, 0.05, 0.55, mats.desk, false);
    addBox(guard, -0.65, 1.14, 0.55, 0.42, 0.26, 0.04, darkSteelMat, false);
    // Fascia frieze & cantilevered overhanging dark roof canopy
    addBox(guard, 0, 2.42, 0, 2.68, 0.26, 2.38, darkSteelMat);
    addBox(guard, 0, 2.62, 0.12, 3.15, 0.14, 2.85, mats.roof);
    // Small exterior security spotlight under eaves
    addBox(guard, -1.25, 2.32, 1.0, 0.16, 0.08, 0.16, mats.lampWarm, false);

    gb.addCol(gx - 1.4, gz - 1.25, gx + 1.4, gz + 1.25, 0, 2.8);
    group.add(guard);
  }

  // --- 3. UPGRADED REALISTIC SLATTED PARK BENCHES (COURTYARD + WALKWAY + BUS STOP) ---
  {
    const benchWoodGeo = createBenchWoodGeo();
    const benchIronGeo = createBenchIronGeo();
    disposables.push(benchWoodGeo, benchIronGeo);

    // [x, z, rotY] — local +Z is direction seated person faces!
    const benchSpecs: Array<[number, number, number, boolean]> = [
      // Courtyard facing inward toward central parade square (replacing old boxy benches)
      [-11.4, 17.2, Math.PI * 0.5, true],
      [-11.4, 21.3, Math.PI * 0.5, true],
      [11.4, 17.2, -Math.PI * 0.5, true],
      [11.4, 21.3, -Math.PI * 0.5, true],
      // Flanking main central walkway
      [-7.2, 33.5, Math.PI * 0.5, true],
      [7.2, 33.5, -Math.PI * 0.5, true],
      // Sidewalk rest bench near east shade area
      [19.5, 51.2, 0, true],
      // Inside modern glass bus stop pavilion (facing road -Z -> rotY = Math.PI)
      [-20.5, 62.65, Math.PI, false],
    ];

    const woodInst = new THREE.InstancedMesh(benchWoodGeo, benchWoodMat, benchSpecs.length);
    const ironInst = new THREE.InstancedMesh(benchIronGeo, benchIronMat, benchSpecs.length);
    const dummy = new THREE.Object3D();

    benchSpecs.forEach(([bx, bz, yaw, addCollision], idx) => {
      const baseY = bz > 50 ? 0.15 : 0.06;
      dummy.position.set(bx, baseY, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      woodInst.setMatrixAt(idx, dummy.matrix);
      ironInst.setMatrixAt(idx, dummy.matrix);

      if (addCollision) {
        const horiz = Math.abs(Math.sin(yaw)) > 0.7;
        const hx = horiz ? 0.34 : 0.96;
        const hz = horiz ? 0.96 : 0.34;
        gb.addCol(bx - hx, bz - hz, bx + hx, bz + hz, 0, 1.0);
      }
    });

    [woodInst, ironInst].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
  }

  // --- 4. METALLIC BICYCLE PARKING RACK (VELOSIPED TURARGOHI) + 2 PARKED BICYCLES ---
  {
    const rackGrp = new THREE.Group();
    const rx = 20.2;
    const rz = 25.1;
    rackGrp.position.set(rx, 0.06, rz);

    // Dual steel ground mounting rails
    addBox(rackGrp, 0, 0.025, -0.32, 4.2, 0.04, 0.06, chromeMat);
    addBox(rackGrp, 0, 0.025, 0.32, 4.2, 0.04, 0.06, chromeMat);

    // 6 U-shaped brushed stainless bike hoops
    const hoopGeo = new THREE.TorusGeometry(0.32, 0.022, 8, 18, Math.PI);
    const postGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8);
    disposables.push(hoopGeo, postGeo);

    for (let i = 0; i < 6; i++) {
      const hx = -1.75 + i * 0.7;
      const arch = new THREE.Mesh(hoopGeo, chromeMat);
      arch.rotation.y = Math.PI * 0.5;
      arch.position.set(hx, 0.44, 0);
      arch.castShadow = true;
      rackGrp.add(arch);

      for (const sz of [-0.32, 0.32]) {
        const post = new THREE.Mesh(postGeo, chromeMat);
        post.position.set(hx, 0.22, sz);
        post.castShadow = true;
        rackGrp.add(post);
      }
    }

    // 2 sculpted parked bicycles resting neatly inside slots #1 and #4
    const wheelGeo = new THREE.TorusGeometry(0.31, 0.032, 8, 20);
    const frameTubeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6);
    const bikeRedMat = new THREE.MeshStandardMaterial({ color: 0xc82828, roughness: 0.3, metalness: 0.65 });
    const bikeBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.65 });
    disposables.push(wheelGeo, frameTubeGeo, bikeRedMat, bikeBlueMat);

    [
      { bx: -1.4, mat: bikeRedMat },
      { bx: 0.7, mat: bikeBlueMat },
    ].forEach(({ bx, mat }) => {
      const bike = new THREE.Group();
      bike.position.set(bx, 0.02, 0.25);
      // Front & rear wheels
      [-0.48, 0.48].forEach((wz) => {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.rotation.y = Math.PI * 0.5;
        w.position.set(0, 0.31, wz);
        w.castShadow = true;
        bike.add(w);
      });
      // Main diamond frame bar, seat post, handlebar
      const topBar = new THREE.Mesh(frameTubeGeo, mat);
      topBar.rotation.x = Math.PI * 0.5;
      topBar.position.set(0, 0.62, 0);
      bike.add(topBar);

      const seatPost = new THREE.Mesh(frameTubeGeo, mat);
      seatPost.position.set(0, 0.55, 0.22);
      seatPost.rotation.x = 0.25;
      bike.add(seatPost);

      addBox(bike, 0, 0.86, 0.26, 0.14, 0.05, 0.24, tireMat); // saddle
      addBox(bike, 0, 0.88, -0.38, 0.54, 0.032, 0.032, chromeMat); // handlebar
      rackGrp.add(bike);
    });

    gb.addCol(rx - 2.15, rz - 0.5, rx + 2.15, rz + 0.65, 0, 1.0);
    group.add(rackGrp);
  }

  // --- 5. STREETLIGHTS (LED COBRA-HEAD EVERY 24M) ---
  {
    const lampXs = [-96, -72, -48, -24, 24, 48, 72, 96];
    const poleGeo = new THREE.CylinderGeometry(0.065, 0.11, 7.2, 10);
    poleGeo.translate(0, 3.6, 0);
    const armGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.9, 8);
    armGeo.rotateX(Math.PI * 0.5);
    const headGeo = new THREE.BoxGeometry(0.32, 0.11, 0.68);
    const lensGeo = new THREE.BoxGeometry(0.24, 0.03, 0.5);
    const ledOffMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.2 });
    disposables.push(poleGeo, armGeo, headGeo, lensGeo, ledOffMat);

    const total = lampXs.length * 2;
    const poleInst = new THREE.InstancedMesh(poleGeo, poleGreyMat, total);
    const armInst = new THREE.InstancedMesh(armGeo, poleGreyMat, total);
    const headInst = new THREE.InstancedMesh(headGeo, darkSteelMat, total);
    const lensInst = new THREE.InstancedMesh(lensGeo, ledOffMat, total);

    const dummy = new THREE.Object3D();
    let idx = 0;
    lampXs.forEach((lx) => {
      [
        { z: 52.35, dir: 1 },  // North sidewalk pointing south over road
        { z: 61.65, dir: -1 }, // South sidewalk pointing north over road
      ].forEach(({ z, dir }) => {
        dummy.position.set(lx, 0.14, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(lx, 7.2, z + dir * 0.85);
        dummy.rotation.set(dir * -0.14, 0, 0);
        dummy.updateMatrix();
        armInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(lx, 7.34, z + dir * 1.72);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        headInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(lx, 7.28, z + dir * 1.72);
        dummy.updateMatrix();
        lensInst.setMatrixAt(idx, dummy.matrix);

        gb.addCol(lx - 0.15, z - 0.15, lx + 0.15, z + 0.15, 0, 3.5);
        idx++;
      });
    });

    [poleInst, armInst, headInst, lensInst].forEach((m) => {
      m.castShadow = m === poleInst;
      m.receiveShadow = true;
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });
  }

  // --- 6. WORKING ANIMATED TRAFFIC LIGHTS (SVETOFOR) AT CROSSWALK ---
  const tlRedOff = new THREE.MeshStandardMaterial({ color: 0x3b1214, roughness: 0.3 });
  const tlRedOn = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2211, emissiveIntensity: 2.2, roughness: 0.15 });
  const tlYelOff = new THREE.MeshStandardMaterial({ color: 0x3d3010, roughness: 0.3 });
  const tlYelOn = new THREE.MeshStandardMaterial({ color: 0xffcc00, emissive: 0xffb300, emissiveIntensity: 2.2, roughness: 0.15 });
  const tlGrnOff = new THREE.MeshStandardMaterial({ color: 0x0e3422, roughness: 0.3 });
  const tlGrnOn = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 2.2, roughness: 0.15 });
  disposables.push(tlRedOff, tlRedOn, tlYelOff, tlYelOn, tlGrnOff, tlGrnOn);

  const trafficLenses: Array<{ red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh }> = [];
  {
    const lensGeo = new THREE.CircleGeometry(0.105, 16);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 4.3, 10);
    poleGeo.translate(0, 2.15, 0);
    disposables.push(lensGeo, poleGeo);

    [
      { x: -6.8, z: 52.35, faceYaw: -Math.PI * 0.5 }, // facing approaching eastbound cars (-X)
      { x: 6.8, z: 61.65, faceYaw: Math.PI * 0.5 },   // facing approaching westbound cars (+X)
    ].forEach(({ x, z, faceYaw }) => {
      const tlGrp = new THREE.Group();
      tlGrp.position.set(x, 0.14, z);
      tlGrp.rotation.y = faceYaw;

      const pole = new THREE.Mesh(poleGeo, poleGreyMat);
      pole.castShadow = true;
      tlGrp.add(pole);

      // Signal housing box + top/lens visors
      addBox(tlGrp, 0, 3.85, 0.06, 0.34, 0.96, 0.24, darkSteelMat);
      const red = new THREE.Mesh(lensGeo, tlRedOff);
      red.position.set(0, 4.13, 0.185);
      const yellow = new THREE.Mesh(lensGeo, tlYelOff);
      yellow.position.set(0, 3.85, 0.185);
      const green = new THREE.Mesh(lensGeo, tlGrnOn);
      green.position.set(0, 3.57, 0.185);
      tlGrp.add(red, yellow, green);

      // Sun visors over each lens
      [4.24, 3.96, 3.68].forEach((vy) => {
        addBox(tlGrp, 0, vy, 0.24, 0.26, 0.025, 0.14, darkSteelMat, false);
      });

      trafficLenses.push({ red, yellow, green });
      gb.addCol(x - 0.16, z - 0.16, x + 0.16, z + 0.16, 0, 3.2);
      group.add(tlGrp);
    });
  }

  // --- 7. ICON-ONLY ROAD SIGNS (ZERO COMMERCIAL LOGOS OR TEXT) ---
  {
    const signPoleGeo = new THREE.CylinderGeometry(0.032, 0.036, 2.75, 8);
    signPoleGeo.translate(0, 1.375, 0);
    const signPlaneGeo = new THREE.PlaneGeometry(0.68, 0.68);
    const signBackMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.55 });
    disposables.push(signPoleGeo, signPlaneGeo, signBackMat);

    const signTextures = {
      children: createRoadSignTexture('children'),
      crosswalk: createRoadSignTexture('crosswalk'),
      noParking: createRoadSignTexture('noParking'),
      busStop: createRoadSignTexture('busStop'),
    };
    const signMats = {
      children: new THREE.MeshStandardMaterial({ map: signTextures.children, alphaTest: 0.35, roughness: 0.32 }),
      crosswalk: new THREE.MeshStandardMaterial({ map: signTextures.crosswalk, roughness: 0.32 }),
      noParking: new THREE.MeshStandardMaterial({ map: signTextures.noParking, alphaTest: 0.35, roughness: 0.32 }),
      busStop: new THREE.MeshStandardMaterial({ map: signTextures.busStop, roughness: 0.32 }),
    };
    Object.values(signTextures).forEach((t) => disposables.push(t));
    Object.values(signMats).forEach((m) => disposables.push(m));

    const signSpecs: Array<{ x: number; z: number; yaw: number; kind: keyof typeof signMats }> = [
      { x: -19.5, z: 61.55, yaw: -Math.PI * 0.5, kind: 'children' },
      { x: 19.5, z: 52.45, yaw: Math.PI * 0.5, kind: 'children' },
      { x: -5.9, z: 52.45, yaw: Math.PI * 0.5, kind: 'crosswalk' },
      { x: 5.9, z: 61.55, yaw: -Math.PI * 0.5, kind: 'crosswalk' },
      { x: 12.6, z: 52.45, yaw: Math.PI * 0.5, kind: 'noParking' },
      { x: -17.2, z: 61.55, yaw: -Math.PI * 0.5, kind: 'busStop' },
    ];

    signSpecs.forEach(({ x, z, yaw, kind }) => {
      const sGrp = new THREE.Group();
      sGrp.position.set(x, 0.14, z);
      sGrp.rotation.y = yaw;

      const pole = new THREE.Mesh(signPoleGeo, poleGreyMat);
      pole.castShadow = true;
      sGrp.add(pole);

      const face = new THREE.Mesh(signPlaneGeo, signMats[kind]);
      face.position.set(0, 2.55, 0.042);
      sGrp.add(face);

      const back = new THREE.Mesh(signPlaneGeo, signBackMat);
      back.position.set(0, 2.55, 0.034);
      back.rotation.y = Math.PI;
      sGrp.add(back);

      gb.addCol(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 2.6);
      group.add(sGrp);
    });
  }

  // --- 8. MODERN GLASS BUS STOP PAVILION (AVTOBUS BEKATI) ON SOUTH SIDEWALK ---
  {
    const bus = new THREE.Group();
    const bx = -20.5;
    const bz = 62.45;
    bus.position.set(bx, 0.14, bz);

    // 4 dark steel structural posts
    [
      [-2.1, 0.72],
      [2.1, 0.72],
      [-2.1, -0.68],
      [2.1, -0.68],
    ].forEach(([px, pz]) => {
      addBox(bus, px, 1.32, pz, 0.09, 2.64, 0.09, darkSteelMat);
    });
    // Horizontal top framing beams & overhanging modern sloped roof canopy
    addBox(bus, 0, 2.6, 0.72, 4.4, 0.1, 0.1, darkSteelMat);
    addBox(bus, 0, 2.6, -0.68, 4.4, 0.1, 0.1, darkSteelMat);
    addBox(bus, 0, 2.7, -0.1, 4.95, 0.1, 2.15, darkSteelMat);
    // Blue architectural accent stripe on fascia
    addBox(bus, 0, 2.69, -1.18, 4.95, 0.09, 0.02, mats.binBlue, false);
    // Tempered rear & side glass windscreens
    addBox(bus, 0, 1.38, 0.72, 4.08, 2.24, 0.03, busGlassMat, false);
    addBox(bus, -2.1, 1.38, 0.02, 0.03, 2.24, 1.32, busGlassMat, false);
    addBox(bus, 2.1, 1.38, 0.02, 0.03, 2.24, 1.32, busGlassMat, false);
    // Small dark timetable / route light-box panel on east inner wall
    addBox(bus, 1.98, 1.48, 0.02, 0.06, 0.95, 0.72, darkSteelMat, false);
    addBox(bus, 1.94, 1.48, 0.02, 0.02, 0.85, 0.62, mats.infoScreen, false);

    gb.addCol(bx - 2.2, bz + 0.6, bx + 2.2, bz + 0.85, 0, 2.8);
    gb.addCol(bx - 2.2, bz - 0.75, bx - 1.98, bz + 0.75, 0, 2.8);
    gb.addCol(bx + 1.98, bz - 0.75, bx + 2.2, bz + 0.75, 0, 2.8);
    group.add(bus);
  }

  // --- 9. UTILITY POLES & OVERHEAD WIRES (HIGH QUALITY ONLY) ---
  {
    const wireGrp = new THREE.Group();
    const poleXs = [-96, -64, -32, 0, 32, 64, 96];
    const poleZ = 64.9;
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 9.2, 8);
    poleGeo.translate(0, 4.6, 0);
    const wireMat = new THREE.LineBasicMaterial({ color: 0x262c34 });
    disposables.push(poleGeo, wireMat);

    poleXs.forEach((px) => {
      const p = new THREE.Mesh(poleGeo, curbConcreteMat);
      p.position.set(px, 0, poleZ);
      wireGrp.add(p);
      // Crossbar + ceramic insulators
      addBox(wireGrp, px, 8.65, poleZ, 0.12, 0.12, 1.4, darkSteelMat, false);
      gb.addCol(px - 0.18, poleZ - 0.18, px + 0.18, poleZ + 0.18, 0, 4.0);
    });

    // Sagging catenary power cables between consecutive poles
    for (let i = 0; i < poleXs.length - 1; i++) {
      const x0 = poleXs[i];
      const x1 = poleXs[i + 1];
      for (const zOff of [-0.55, 0, 0.55]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          const sag = Math.sin(t * Math.PI) * 0.55;
          pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, 8.72 - sag, poleZ + zOff));
        }
        const g = new THREE.BufferGeometry().setFromPoints(pts);
        disposables.push(g);
        wireGrp.add(new THREE.Line(g, wireMat));
      }
    }
    highOnlyObjects.push(wireGrp);
    group.add(wireGrp);
  }

  // --- 10. 8 PARKED BRAND-FREE VEHICLES (SEDAN, HATCHBACK, COMPACT MINIVAN, SCHOOL MINIBUS) ---
  {
    const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 14);
    wheelGeo.rotateX(Math.PI * 0.5);
    const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.23, 12);
    rimGeo.rotateX(Math.PI * 0.5);
    disposables.push(wheelGeo, rimGeo);

    type VehicleKind = 'sedan' | 'hatchback' | 'minivan' | 'minibus';
    const vehicles: Array<{ x: number; z: number; yaw: number; kind: VehicleKind; color: number }> = [
      // North curb (facing west -> yaw = Math.PI)
      { x: -32.5, z: 54.05, yaw: Math.PI, kind: 'sedan', color: 0xeef2f6 },      // Pearl white sedan
      { x: -21.0, z: 54.05, yaw: Math.PI, kind: 'hatchback', color: 0xa6b0bc },  // Metallic silver hatchback
      { x: 22.5, z: 54.05, yaw: Math.PI, kind: 'minivan', color: 0xf1f5f9 },     // Compact white minivan (Damas-style)
      { x: 34.5, z: 54.05, yaw: Math.PI, kind: 'sedan', color: 0x1e2530 },       // Obsidian black sedan
      // South curb (facing east -> yaw = 0)
      { x: -37.0, z: 59.95, yaw: 0, kind: 'sedan', color: 0x274060 },            // Deep navy sedan
      { x: -10.2, z: 59.95, yaw: 0, kind: 'hatchback', color: 0x646e7a },        // Graphite grey hatchback
      { x: 21.8, z: 59.95, yaw: 0, kind: 'minibus', color: 0xf4c430 },           // School minibus (yellow-cream, logo-free!)
      { x: 35.5, z: 59.95, yaw: 0, kind: 'sedan', color: 0xd8dee6 },             // Cool silver sedan
    ];

    vehicles.forEach(({ x, z, yaw, kind, color }) => {
      const car = new THREE.Group();
      car.position.set(x, 0.06, z);
      car.rotation.y = yaw;

      const paintMat = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.22,
        metalness: kind === 'minibus' ? 0.25 : 0.45,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      });
      disposables.push(paintMat);

      let L = 4.35;
      let W = 1.78;

      if (kind === 'sedan') {
        L = 4.45;
        W = 1.78;
        // Lower sculpted body + bumpers
        addBox(car, 0, 0.56, 0, L, 0.58, W, paintMat);
        addBox(car, 0, 0.34, 0, L + 0.08, 0.18, W + 0.03, darkSteelMat);
        // Cabin greenhouse (set back slightly for classic 3-box sedan profile)
        addBox(car, -0.16, 1.08, 0, 2.18, 0.52, W - 0.16, paintMat);
        // Dark reflective windshield, rear glass, and side windows
        addBox(car, 0.96, 1.05, 0, 0.16, 0.44, W - 0.24, glassTintMat, false);
        addBox(car, -1.26, 1.05, 0, 0.14, 0.42, W - 0.26, glassTintMat, false);
        addBox(car, -0.16, 1.07, 0, 1.88, 0.38, W - 0.13, glassTintMat, false);
      } else if (kind === 'hatchback') {
        L = 3.92;
        W = 1.72;
        addBox(car, 0, 0.56, 0, L, 0.58, W, paintMat);
        addBox(car, 0, 0.34, 0, L + 0.08, 0.18, W + 0.03, darkSteelMat);
        addBox(car, -0.35, 1.09, 0, 2.45, 0.54, W - 0.15, paintMat);
        addBox(car, 0.9, 1.06, 0, 0.14, 0.44, W - 0.22, glassTintMat, false);
        addBox(car, -1.59, 1.06, 0, 0.08, 0.42, W - 0.24, glassTintMat, false);
        addBox(car, -0.35, 1.08, 0, 2.15, 0.38, W - 0.12, glassTintMat, false);
      } else if (kind === 'minivan') {
        // Authentic compact boxy Uzbekistan micro-van (tall narrow silhouette, flat front nose)
        L = 3.55;
        W = 1.54;
        addBox(car, 0, 0.62, 0, L, 0.72, W, paintMat);
        addBox(car, 0, 0.32, 0, L + 0.06, 0.16, W + 0.03, darkSteelMat);
        addBox(car, -0.08, 1.32, 0, L - 0.24, 0.72, W - 0.08, paintMat);
        addBox(car, 1.58, 1.28, 0, 0.12, 0.54, W - 0.16, glassTintMat, false);
        addBox(car, -1.7, 1.28, 0, 0.08, 0.52, W - 0.18, glassTintMat, false);
        addBox(car, -0.1, 1.3, 0, L - 0.62, 0.48, W - 0.05, glassTintMat, false);
      } else {
        // School minibus (longer, higher roof, white roof cap + dark passenger windows)
        L = 5.55;
        W = 1.96;
        addBox(car, 0, 0.74, 0, L, 0.92, W, paintMat);
        addBox(car, 0, 0.34, 0, L + 0.1, 0.18, W + 0.04, darkSteelMat);
        addBox(car, -0.18, 1.56, 0, L - 0.52, 0.76, W - 0.08, paintMat);
        addBox(car, -0.18, 1.98, 0, L - 0.7, 0.12, W - 0.16, mats.white);
        addBox(car, 2.34, 1.5, 0, 0.14, 0.58, W - 0.2, glassTintMat, false);
        addBox(car, -0.25, 1.54, 0, L - 1.1, 0.52, W - 0.05, glassTintMat, false);
        // Reflective safety stripe along sides
        addBox(car, 0, 0.88, 0, L - 0.2, 0.1, W + 0.02, darkSteelMat, false);
      }

      // Headlights (+X front) & Taillights (-X rear)
      const hlZ = W * 0.34;
      for (const side of [-1, 1]) {
        addBox(car, L * 0.5 + 0.01, 0.62, side * hlZ, 0.04, 0.16, 0.28, headLightMat, false);
        addBox(car, -L * 0.5 - 0.01, 0.66, side * hlZ, 0.04, 0.16, 0.3, tailLightMat, false);
        // Side mirrors
        addBox(car, L * 0.18, 1.0, side * (W * 0.5 + 0.09), 0.14, 0.09, 0.16, darkSteelMat, false);
      }
      // Front radiator grille
      addBox(car, L * 0.5 + 0.01, 0.54, 0, 0.03, 0.2, W * 0.44, darkSteelMat, false);

      // 4 rubber tires + silver alloy rims
      const wheelX = L * 0.32;
      const wheelZ = W * 0.48;
      [
        [-wheelX, -wheelZ],
        [-wheelX, wheelZ],
        [wheelX, -wheelZ],
        [wheelX, wheelZ],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.31, wz);
        w.castShadow = true;
        car.add(w);
        const r = new THREE.Mesh(rimGeo, rimMat);
        r.position.set(wx, 0.31, wz);
        car.add(r);
      });

      // Solid collision box matching vehicle footprint
      gb.addCol(x - L * 0.52, z - W * 0.54, x + L * 0.52, z + W * 0.54, 0, kind === 'minibus' ? 2.1 : 1.6);
      group.add(car);
    });
  }

  // --- 11. ORNAMENTAL SIDEWALK & COURTYARD SHRUBS (BUTALAR, InstancedMesh) ---
  {
    const bushGeo = new THREE.IcosahedronGeometry(0.42, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.0 });
    disposables.push(bushGeo, bushMat);

    const bushCoords: Array<[number, number, number]> = [
      // Flanking guardhouse & main gate fence
      [6.1, 49.4, 0.95], [9.8, 49.2, 1.05], [11.2, 49.3, 0.9],
      [-6.5, 49.3, 1.0], [-8.2, 49.3, 0.95], [-10.0, 49.3, 1.05],
      // Flanking courtyard flowerbed corners
      [-13.4, 15.2, 0.9], [-28.8, 15.2, 1.0], [13.4, 15.2, 0.9], [28.8, 15.2, 1.0],
      [-13.4, 23.2, 0.95], [13.4, 23.2, 0.95],
      // South sidewalk verge beside bus stop & crosswalk
      [-23.5, 63.4, 1.1], [-16.8, 63.5, 0.95], [8.5, 63.4, 1.0], [14.5, 63.4, 1.05],
      [-32, 50.6, 1.05], [-44, 50.6, 0.95], [26, 50.6, 1.0], [42, 50.6, 1.1],
    ];

    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length * 3);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let bi = 0;
    bushCoords.forEach(([bx, bz, sc], i) => {
      const baseY = bz > 50 ? 0.14 : 0.05;
      const offs: Array<[number, number, number, number]> = [
        [0, 0.34, 0, 1.0],
        [-0.28, 0.25, 0.12, 0.78],
        [0.26, 0.26, -0.1, 0.82],
      ];
      offs.forEach(([ox, oy, oz, m], j) => {
        dummy.position.set(bx + ox * sc, baseY + oy * sc, bz + oz * sc);
        dummy.rotation.set(0, (i * 1.3 + j) % 6.28, 0);
        dummy.scale.set(sc * m * 1.15, sc * m * 0.85, sc * m * 1.1);
        dummy.updateMatrix();
        bushInst.setMatrixAt(bi, dummy.matrix);
        col.setHSL(0.28 + ((i + j) % 4) * 0.015, 0.44, 0.23 + j * 0.03);
        bushInst.setColorAt(bi, col);
        bi++;
      });
    });
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    bushInst.castShadow = true;
    bushInst.receiveShadow = true;
    bushInst.frustumCulled = false;
    group.add(bushInst);
  }

  // --- 12. DISTANT NEIGHBORHOOD HORIZON BUILDINGS (UZOQ FON: 86..148m, BLENDS INTO FOG) ---
  {
    const facCreamTex = createDistantFacadeTexture('#e6dfd2', '#cbbba6', 4);
    const facSandTex = createDistantFacadeTexture('#dfd2be', '#b89e82', 2);
    const facGreyTex = createDistantFacadeTexture('#d7dde4', '#9aa6b5', 5);
    const facCreamMat = new THREE.MeshStandardMaterial({ map: facCreamTex, roughness: 0.9, metalness: 0.0 });
    const facSandMat = new THREE.MeshStandardMaterial({ map: facSandTex, roughness: 0.9, metalness: 0.0 });
    const facGreyMat = new THREE.MeshStandardMaterial({ map: facGreyTex, roughness: 0.88, metalness: 0.0 });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.8, metalness: 0.1 });
    const roofFlatMat = new THREE.MeshStandardMaterial({ color: 0x5c636c, roughness: 0.85, metalness: 0.08 });
    disposables.push(facCreamTex, facSandTex, facGreyTex, facCreamMat, facSandMat, facGreyMat, roofTileMat, roofFlatMat);

    // [cx, cz, w, h, d, styleIdx]
    const horizonSpecs: Array<[number, number, number, number, number, number]> = [
      // South across the street (z = 78..126)
      [-86, 84, 22, 13.5, 13, 0],
      [-52, 82, 26, 15.5, 13, 2],
      [-24, 96, 18, 7.2, 12, 1],
      [24, 92, 20, 7.5, 12, 1],
      [54, 84, 26, 14.5, 13, 0],
      [92, 86, 22, 12.0, 13, 2],
      [-72, 122, 28, 16.0, 14, 2],
      [12, 126, 24, 14.0, 14, 0],
      [76, 124, 26, 15.5, 14, 2],
      // West neighborhood (x = -126..-98)
      [-112, 24, 15, 7.2, 20, 1],
      [-114, -18, 16, 13.5, 24, 0],
      [-118, -66, 16, 15.0, 26, 2],
      [-110, -108, 18, 7.5, 18, 1],
      // East neighborhood (x = 122..144)
      [130, 26, 16, 13.5, 24, 0],
      [132, -24, 15, 7.4, 20, 1],
      [136, -78, 16, 15.0, 26, 2],
      // Far North horizon behind stadium (z = -152..-142)
      [-56, -152, 26, 14.0, 14, 0],
      [-8, -154, 24, 7.8, 14, 1],
      [48, -154, 28, 15.5, 14, 2],
      [98, -150, 22, 12.5, 14, 0],
    ];

    const facMats = [facCreamMat, facSandMat, facGreyMat];
    horizonSpecs.forEach(([cx, cz, w, h, d, st]) => {
      const bMat = facMats[st];
      addBox(group, cx, h * 0.5, cz, w, h, d, bMat, false);
      // Simple pitched or parapet roof cap
      addBox(group, cx, h + 0.35, cz, w + 0.5, 0.7, d + 0.5, st === 1 ? roofTileMat : roofFlatMat, false);
    });
  }

  // --- 13. Traffic Light Cycle State & Quality Toggle ---
  let tlCycle = 0;
  let lastTlPhase = -1;
  const updateTrafficLights = (dt: number) => {
    tlCycle = (tlCycle + dt) % 20.5;
    // 0..9s Green, 9..11s Yellow, 11..19s Red, 19..20.5s Red+Yellow
    const phase = tlCycle < 9 ? 0 : tlCycle < 11 ? 1 : tlCycle < 19 ? 2 : 3;
    if (phase === lastTlPhase) return;
    lastTlPhase = phase;

    for (let i = 0; i < trafficLenses.length; i++) {
      const tl = trafficLenses[i];
      tl.green.material = phase === 0 ? tlGrnOn : tlGrnOff;
      tl.yellow.material = phase === 1 || phase === 3 ? tlYelOn : tlYelOff;
      tl.red.material = phase === 2 || phase === 3 ? tlRedOn : tlRedOff;
    }
  };
  updateTrafficLights(0);

  const setQuality = (q: QualityPreset) => {
    const showHigh = q === 'high';
    for (let i = 0; i < highOnlyObjects.length; i++) {
      highOnlyObjects[i].visible = showHigh;
    }
  };
  setQuality(initialQuality);

  return {
    group,
    update(dt: number, _elapsed: number) {
      updateTrafficLights(dt);
    },
    setQuality,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
