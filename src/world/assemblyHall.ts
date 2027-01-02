import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cushion } from './schoolKit';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface AssemblyHallHandle {
  group: THREE.Group;
  isScreenOn: () => boolean;
  setScreenOn: (on: boolean) => void;
  areStageLightsOn: () => boolean;
  setStageLightsOn: (on: boolean) => void;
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

/**
 * Generates a realistic wavy pleated velvet curtain BufferGeometry using sinusoidal vertical drapery folds.
 */
function createPleatedCurtainGeo(width: number, height: number, pleats: number, depth: number): THREE.BufferGeometry {
  const segX = Math.max(16, pleats * 6);
  const segY = 10;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + width * 0.5) / width;
    const v = (y + height * 0.5) / height; // 0 = bottom, 1 = top
    // Deeper waves toward bottom drape, slightly gathered at top hem
    const waveAmp = depth * (0.55 + 0.45 * (1 - v));
    const wave = Math.sin(u * pleats * Math.PI * 2) * waveAmp + Math.sin(u * pleats * Math.PI * 4) * (waveAmp * 0.14);
    pos.setZ(i, wave);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Creates a subtle woven acoustic fabric texture for auditorium wall baffles. */
function createAcousticFabricTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3b4252';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.08)';
    g.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 6) {
    g.fillStyle = 'rgba(255,255,255,0.03)';
    g.fillRect(x, 0, 1, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

/** Creates a crisp logo-free presentation backdrop graphic for the Assembly Hall LED/projection screen. */
function createAssemblyScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const g = c.getContext('2d')!;

  // Rich ceremonial navy-to-royal-blue gradient
  const grad = g.createLinearGradient(0, 0, 1024, 384);
  grad.addColorStop(0, '#0a1936');
  grad.addColorStop(0.5, '#133063');
  grad.addColorStop(1, '#0b1c3b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 384);

  // Subtle geometric stage light rays & architectural rings
  g.strokeStyle = 'rgba(217, 178, 92, 0.22)';
  g.lineWidth = 2;
  for (let r = 80; r <= 240; r += 40) {
    g.beginPath();
    g.arc(512, 192, r, 0, Math.PI * 2);
    g.stroke();
  }

  // Ornamental gold top & bottom framing ribbons
  g.fillStyle = '#d4af37';
  g.fillRect(36, 28, 952, 4);
  g.fillRect(36, 352, 952, 4);
  g.fillStyle = 'rgba(56, 189, 248, 0.28)';
  g.fillRect(36, 36, 952, 2);
  g.fillRect(36, 346, 952, 2);

  // Clean geometric star emblem (no commercial logos)
  g.save();
  g.translate(512, 114);
  g.strokeStyle = '#f3d27a';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x1 = Math.cos(a) * 34;
    const y1 = Math.sin(a) * 34;
    const x2 = Math.cos(a + Math.PI / 8) * 18;
    const y2 = Math.sin(a + Math.PI / 8) * 18;
    if (i === 0) g.moveTo(x1, y1);
    else g.lineTo(x1, y1);
    g.lineTo(x2, y2);
  }
  g.closePath();
  g.stroke();
  g.restore();

  g.textAlign = 'center';
  g.fillStyle = '#f8fafc';
  g.font = 'bold 38px sans-serif';
  g.fillText('KASBI TUMAN IXTISOSLASHTIRILGAN MAKTABI', 512, 214);

  g.fillStyle = '#f3d27a';
  g.font = '600 22px sans-serif';
  g.fillText('FAOLLAR ZALI · TANTANALI TADBIRLAR VA TAQDIMOTLAR', 512, 260);

  // Bottom minimalist status wave graphic
  g.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  g.lineWidth = 2.5;
  g.beginPath();
  for (let x = 180; x <= 844; x += 8) {
    const sy = 310 + Math.sin(x * 0.03) * 10 * Math.sin(((x - 180) / 664) * Math.PI);
    if (x === 180) g.moveTo(x, sy);
    else g.lineTo(x, sy);
  }
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Creates an illuminated green running-person EXIT icon (no text). */
function createExitIconTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0e7a43';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.strokeRect(8, 8, 240, 112);

  // Door rectangle on right
  g.fillStyle = '#ffffff';
  g.fillRect(172, 24, 52, 80);
  g.fillStyle = '#0e7a43';
  g.fillRect(180, 32, 36, 72);

  // Running person silhouette heading toward door
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(128, 38, 10, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(124, 50);
  g.lineTo(116, 76);
  g.lineTo(96, 98);
  g.moveTo(116, 76);
  g.lineTo(138, 84);
  g.lineTo(148, 102);
  g.moveTo(122, 56);
  g.lineTo(146, 62);
  g.moveTo(122, 56);
  g.lineTo(100, 66);
  g.stroke();

  // Arrow pointing toward exit door
  g.beginPath();
  g.moveTo(32, 64);
  g.lineTo(76, 64);
  g.moveTo(60, 48);
  g.lineTo(78, 64);
  g.lineTo(60, 80);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Computes exact floor elevation for an auditorium seating row (matching risers in interiorBuilder.ts). */
export function assemblyRowFloorY(baseY: number, row: number): number {
  if (row >= 11) return baseY + 0.48;
  if (row >= 9) return baseY + 0.32;
  if (row >= 7) return baseY + 0.16;
  return baseY;
}

/**
 * Builds the Stage 3 Assembly Hall (Faollar zali):
 * - Wavy pleated velvet curtains (side drapes, wings, overhead valance with gold trim)
 * - Giant interactive LED/projection screen (toggleable ON/OFF with E)
 * - Sculpted speaker podium with gooseneck microphone + flanking PA speakers on tripods
 * - Overhead aluminum lattice lighting truss with 8 stage projectors & quality-scaled real SpotLights
 * - Wall-mounted stage lighting control panel (toggleable ON/OFF with E)
 * - 234 instanced folding upholstered auditorium chairs (crimson velvet, oak shells & armrests, steel legs)
 * - Ceiling-mounted cinema projector, acoustic fabric wall panels, warm wall sconces, green EXIT icon sign, and split AC units.
 */
export function buildAssemblyHall(
  gb: GeometryBuilder,
  _mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): AssemblyHallHandle {
  const group = new THREE.Group();
  group.name = 'stage3_assembly_hall';
  const disposables: Array<{ dispose: () => void }> = [];

  const zone = gb.assemblyHallZone;
  if (!zone) {
    return {
      group,
      isScreenOn: () => false,
      setScreenOn: () => {},
      areStageLightsOn: () => false,
      setStageLightsOn: () => {},
      setQuality: () => {},
      dispose: () => {},
    };
  }

  const y = zone.floorY;
  const top = zone.topY;
  const S = zone.stageY;

  let currentQuality: QualityPreset = initialQuality;
  let screenOn = true;
  let stageLightsOn = true;

  // Shared calibrated PBR materials
  const velvetCurtainMat = new THREE.MeshStandardMaterial({
    color: 0x7b1224,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.34, metalness: 0.78 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.28, metalness: 0.82 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.38, metalness: 0.62 });
  const speakerGrilleMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.66, metalness: 0.4 });
  const seatVelvetMat = new THREE.MeshStandardMaterial({ color: 0x16806c, roughness: 0.84, metalness: 0.03 });
  const seatWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e30, roughness: 0.56, metalness: 0.04 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89f48, roughness: 0.28, metalness: 0.82 });
  const acWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.32, metalness: 0.06 });

  const acousticTex = createAcousticFabricTexture();
  const acousticMat = new THREE.MeshStandardMaterial({ map: acousticTex, roughness: 0.9, metalness: 0.0 });

  const screenTex = createAssemblyScreenTexture();
  const screenOnMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.62,
    roughness: 0.24,
    metalness: 0.06,
  });
  const screenOffMat = new THREE.MeshStandardMaterial({
    color: 0x0d121a,
    roughness: 0.2,
    metalness: 0.14,
  });

  const lensOnMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffd58a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const lensOffMat = new THREE.MeshStandardMaterial({
    color: 0x2c3340,
    roughness: 0.28,
    metalness: 0.35,
  });

  const projLensOnMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const projLensOffMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.2, metalness: 0.4 });

  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffcf7d,
    emissiveIntensity: 1.15,
    roughness: 0.32,
  });

  const exitTex = createExitIconTexture();
  const exitMat = new THREE.MeshStandardMaterial({
    map: exitTex,
    emissiveMap: exitTex,
    emissive: new THREE.Color(0x4ade80),
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });

  const panelLedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  disposables.push(
    velvetCurtainMat,
    goldTrimMat,
    trussMat,
    darkMetalMat,
    speakerGrilleMat,
    seatVelvetMat,
    seatWoodMat,
    brassMat,
    acWhiteMat,
    acousticTex,
    acousticMat,
    screenTex,
    screenOnMat,
    screenOffMat,
    lensOnMat,
    lensOffMat,
    projLensOnMat,
    projLensOffMat,
    sconceGlowMat,
    exitTex,
    exitMat,
    panelLedMat,
  );

  const pushBox = (arr: THREE.BufferGeometry[], x: number, py: number, z: number, w: number, h: number, d: number) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(x, py, z);
    arr.push(b);
  };

  // --- 1. Heavy Pleated Velvet Stage Curtains & Valance (Lambrekin) ---
  {
    const curtainH = top - S - 0.12;
    const curtainY = S + curtainH * 0.5;
    const sideCurtainGeo = createPleatedCurtainGeo(2.55, curtainH, 7, 0.085);
    const wingCurtainGeo = createPleatedCurtainGeo(1.15, curtainH, 4, 0.06);
    const valanceGeo = createPleatedCurtainGeo(14.0, 0.72, 22, 0.065);
    const goldBandGeo = new THREE.BoxGeometry(14.02, 0.045, 0.06);
    disposables.push(sideCurtainGeo, wingCurtainGeo, valanceGeo, goldBandGeo);

    // Grand main side curtains framing the giant screen
    const leftDrape = new THREE.Mesh(sideCurtainGeo, velvetCurtainMat);
    leftDrape.position.set(-63.15, curtainY, 8.22);
    leftDrape.castShadow = true;
    const rightDrape = new THREE.Mesh(sideCurtainGeo, velvetCurtainMat);
    rightDrape.position.set(-51.65, curtainY, 8.22);
    rightDrape.castShadow = true;

    // Front proscenium side drapes at stage edge (z = 4.92)
    const frontLeft = new THREE.Mesh(wingCurtainGeo, velvetCurtainMat);
    frontLeft.position.set(-63.82, curtainY, 4.92);
    const frontRight = new THREE.Mesh(wingCurtainGeo, velvetCurtainMat);
    frontRight.position.set(-50.98, curtainY, 4.92);

    // Mid-stage theatrical side wing curtains (kulisalar)
    const wingLeft = new THREE.Mesh(wingCurtainGeo, velvetCurtainMat);
    wingLeft.position.set(-63.75, curtainY, 6.55);
    const wingRight = new THREE.Mesh(wingCurtainGeo, velvetCurtainMat);
    wingRight.position.set(-51.05, curtainY, 6.55);

    // Overhead pleated velvet valance (lambrekin) + gold bullion trim band
    const valance = new THREE.Mesh(valanceGeo, velvetCurtainMat);
    valance.position.set(-57.4, top - 0.4, 4.86);
    const goldTrim = new THREE.Mesh(goldBandGeo, goldTrimMat);
    goldTrim.position.set(-57.4, top - 0.76, 4.86);

    group.add(leftDrape, rightDrape, frontLeft, frontRight, wingLeft, wingRight, valance, goldTrim);
  }

  // --- 2. Giant Interactive Stage Projection / LED Screen ---
  const screenBezelGeo = new THREE.BoxGeometry(zone.screenW + 0.18, zone.screenH + 0.18, 0.08);
  const screenPlaneGeo = new THREE.PlaneGeometry(zone.screenW, zone.screenH);
  disposables.push(screenBezelGeo, screenPlaneGeo);

  const screenBezel = new THREE.Mesh(screenBezelGeo, darkMetalMat);
  screenBezel.position.set(zone.screenX, zone.screenY, zone.screenZ + 0.045);
  const screenMesh = new THREE.Mesh(screenPlaneGeo, screenOnMat);
  screenMesh.position.set(zone.screenX, zone.screenY, zone.screenZ);
  screenMesh.rotation.y = Math.PI; // faces North (-z) toward audience!
  group.add(screenBezel, screenMesh);

  // --- 3. Sculpted Speaker Podium (Minbar/Tribuna) with Gooseneck Microphone ---
  {
    const px = -53.45;
    const pz = 5.38;
    const podGrp = new THREE.Group();
    podGrp.position.set(px, S, pz);

    const podWoodGeos: THREE.BufferGeometry[] = [];
    // Stepped plinth base
    pushBox(podWoodGeos, 0, 0.035, 0, 0.78, 0.07, 0.62);
    // Main angled lectern column & front modesty panel
    pushBox(podWoodGeos, 0, 0.57, -0.18, 0.68, 1.02, 0.055);
    pushBox(podWoodGeos, -0.31, 0.56, 0.02, 0.05, 1.0, 0.42);
    pushBox(podWoodGeos, 0.31, 0.56, 0.02, 0.05, 1.0, 0.42);
    pushBox(podWoodGeos, 0, 0.64, 0.05, 0.58, 0.035, 0.36); // inner shelf
    // Slanted lectern reading desk top (sloped gently toward speaker standing at +Z facing audience -Z)
    const topDeck = new THREE.BoxGeometry(0.8, 0.042, 0.56);
    topDeck.rotateX(-0.18);
    topDeck.translate(0, 1.11, 0.0);
    podWoodGeos.push(topDeck);
    // Paper stop lip along speaker edge
    pushBox(podWoodGeos, 0, 1.075, 0.25, 0.78, 0.045, 0.024);

    const podMesh = new THREE.Mesh(safeMerge(podWoodGeos), seatWoodMat);
    podMesh.castShadow = true;
    podMesh.receiveShadow = true;
    disposables.push(podMesh.geometry);
    podGrp.add(podMesh);

    // Gold horizontal trim accent on front of podium
    const trimGeo = new THREE.BoxGeometry(0.56, 0.028, 0.02);
    disposables.push(trimGeo);
    const trim1 = new THREE.Mesh(trimGeo, goldTrimMat);
    trim1.position.set(0, 0.88, -0.215);
    const trim2 = new THREE.Mesh(trimGeo, goldTrimMat);
    trim2.position.set(0, 0.82, -0.215);
    podGrp.add(trim1, trim2);

    // Sculpted Gooseneck Condenser Microphone (TubeGeometry + foam capsule)
    const micCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 1.13, -0.14),
      new THREE.Vector3(-0.16, 1.29, -0.1),
      new THREE.Vector3(-0.08, 1.38, 0.02),
      new THREE.Vector3(-0.02, 1.37, 0.12),
    ]);
    const micStemGeo = new THREE.TubeGeometry(micCurve, 14, 0.006, 8, false);
    const micHeadGeo = new THREE.CapsuleGeometry(0.015, 0.024, 6, 10);
    micHeadGeo.rotateX(Math.PI * 0.45);
    disposables.push(micStemGeo, micHeadGeo);
    const micStem = new THREE.Mesh(micStemGeo, darkMetalMat);
    const micHead = new THREE.Mesh(micHeadGeo, speakerGrilleMat);
    micHead.position.set(-0.02, 1.37, 0.13);
    podGrp.add(micStem, micHead);

    group.add(podGrp);
  }

  // --- 4. Flanking PA Speaker Columns on Tripod Stands ---
  {
    const spkPositions: Array<[number, number, number]> = [
      [-63.25, S, 5.28],
      [-51.55, S, 5.28],
    ];
    const poleGeos: THREE.BufferGeometry[] = [];
    const cabGeos: THREE.BufferGeometry[] = [];
    const grilleGeos: THREE.BufferGeometry[] = [];

    spkPositions.forEach(([sx, sy, sz]) => {
      // 3 splayed tripod legs + central telescoping pole
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 + 0.35;
        const leg = new THREE.CylinderGeometry(0.014, 0.016, 0.68, 8);
        leg.rotateZ(0.46);
        leg.rotateY(a);
        leg.translate(sx + Math.cos(a) * 0.18, sy + 0.3, sz + Math.sin(a) * 0.18);
        poleGeos.push(leg);
      }
      const mast = new THREE.CylinderGeometry(0.02, 0.022, 1.32, 10);
      mast.translate(sx, sy + 0.72, sz);
      poleGeos.push(mast);

      // Speaker acoustic cabinet facing North (-z)
      pushBox(cabGeos, sx, sy + 1.66, sz, 0.46, 0.72, 0.38);
      pushBox(grilleGeos, sx, sy + 1.66, sz - 0.195, 0.4, 0.64, 0.02);
    });

    const poleMesh = new THREE.Mesh(safeMerge(poleGeos), darkMetalMat);
    const cabMesh = new THREE.Mesh(safeMerge(cabGeos), darkMetalMat);
    const grMesh = new THREE.Mesh(safeMerge(grilleGeos), speakerGrilleMat);
    cabMesh.castShadow = true;
    group.add(poleMesh, cabMesh, grMesh);
    disposables.push(poleMesh.geometry, cabMesh.geometry, grMesh.geometry);
  }

  // --- 5. Overhead Aluminum Lighting Truss (Yoritish fermasi) + 8 Stage Projectors + Real SpotLights ---
  const projectorLensMeshes: THREE.Mesh[] = [];
  const stageSpotLights: THREE.SpotLight[] = [];
  {
    const trussY = top - 0.56;
    const trussZ = 4.92;
    const x0 = -63.8;
    const x1 = -51.0;
    const trussGeos: THREE.BufferGeometry[] = [];
    const len = x1 - x0;
    const xm = (x0 + x1) * 0.5;

    // 4 main horizontal aluminum chord tubes (box truss profile 0.28m × 0.28m)
    [
      [-0.14, -0.14],
      [0.14, -0.14],
      [-0.14, 0.14],
      [0.14, 0.14],
    ].forEach(([dy, dz]) => {
      const chord = new THREE.CylinderGeometry(0.018, 0.018, len, 8);
      chord.rotateZ(Math.PI * 0.5);
      chord.translate(xm, trussY + dy, trussZ + dz);
      trussGeos.push(chord);
    });

    // Vertical & diagonal lattice bracing struts every 0.8m
    for (let x = x0; x <= x1 + 0.01; x += 0.8) {
      pushBox(trussGeos, x, trussY, trussZ - 0.14, 0.016, 0.28, 0.016);
      pushBox(trussGeos, x, trussY, trussZ + 0.14, 0.016, 0.28, 0.016);
      pushBox(trussGeos, x, trussY + 0.14, trussZ, 0.016, 0.016, 0.28);
      pushBox(trussGeos, x, trussY - 0.14, trussZ, 0.016, 0.016, 0.28);
      if (x + 0.8 <= x1 + 0.01) {
        const diag = new THREE.BoxGeometry(0.84, 0.014, 0.014);
        diag.rotateZ(0.33);
        diag.translate(x + 0.4, trussY, trussZ - 0.14);
        trussGeos.push(diag);
      }
    }
    // 4 steel suspension drop rods anchoring truss to ceiling
    [-62.6, -59.2, -55.6, -52.2].forEach((rx) => {
      pushBox(trussGeos, rx, (trussY + 0.14 + top) * 0.5, trussZ, 0.024, top - (trussY + 0.14), 0.024);
    });

    const trussMesh = new THREE.Mesh(safeMerge(trussGeos), trussMat);
    group.add(trussMesh);
    disposables.push(trussMesh.geometry);

    // 8 Stage PAR/Spot Projector Housings mounted underneath truss aimed toward stage (+Z, downward)
    const parBodyGeo = new THREE.CylinderGeometry(0.075, 0.092, 0.24, 12);
    parBodyGeo.rotateX(Math.PI * 0.5);
    const parLensGeo = new THREE.CircleGeometry(0.082, 12);
    disposables.push(parBodyGeo, parLensGeo);

    for (let i = 0; i < 8; i++) {
      const lx = -62.7 + i * 1.52;
      const fxGrp = new THREE.Group();
      fxGrp.position.set(lx, trussY - 0.22, trussZ + 0.04);
      fxGrp.rotation.x = 0.58; // tilted down onto stage!
      const body = new THREE.Mesh(parBodyGeo, darkMetalMat);
      const lens = new THREE.Mesh(parLensGeo, lensOnMat);
      lens.position.z = 0.122;
      fxGrp.add(body, lens);
      group.add(fxGrp);
      projectorLensMeshes.push(lens);
    }

    // 3 Real Stage SpotLights (High: all 3 active, Medium: center 1 active, Low: 0 active — emissive lenses stay lit!)
    const spotSpecs: Array<{ x: number; tx: number; tz: number; color: number }> = [
      { x: -57.4, tx: -57.4, tz: 6.8, color: 0xfff0d4 }, // Center main wash (active on Medium + High)
      { x: -53.6, tx: -53.4, tz: 5.5, color: 0xffe8c2 }, // Podium key spot (High)
      { x: -61.2, tx: -61.0, tz: 6.8, color: 0xdceeff }, // Stage-west accent wash (High)
    ];
    spotSpecs.forEach((sp) => {
      const sl = new THREE.SpotLight(sp.color, 18, 14, Math.PI * 0.28, 0.55, 1.4);
      sl.position.set(sp.x, trussY - 0.28, trussZ + 0.12);
      sl.target.position.set(sp.tx, S + 0.2, sp.tz);
      sl.castShadow = false; // keeps shadow pass budget strictly <= 1 sun shadow caster!
      group.add(sl, sl.target);
      stageSpotLights.push(sl);
    });
  }

  // --- 6. Wall-Mounted Stage Lighting Control Panel (Pult) on East Wall ---
  {
    const pGrp = new THREE.Group();
    pGrp.position.set(zone.panelX, zone.panelY, zone.panelZ);
    const boxGeo = new THREE.BoxGeometry(0.06, 0.34, 0.26);
    const faceGeo = new THREE.BoxGeometry(0.015, 0.28, 0.2);
    const btnGeo = new THREE.BoxGeometry(0.018, 0.036, 0.036);
    const ledGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.016, 10);
    ledGeo.rotateZ(Math.PI * 0.5);
    disposables.push(boxGeo, faceGeo, btnGeo, ledGeo);

    const pBox = new THREE.Mesh(boxGeo, darkMetalMat);
    const pFace = new THREE.Mesh(faceGeo, speakerGrilleMat);
    pFace.position.x = -0.032;
    pGrp.add(pBox, pFace);

    // 4 tactile dimmer toggle switches + main status LED
    [-0.055, 0.055].forEach((dz) => {
      [-0.05, 0.04].forEach((dy) => {
        const b = new THREE.Mesh(btnGeo, trussMat);
        b.position.set(-0.042, dy, dz);
        pGrp.add(b);
      });
    });
    const led = new THREE.Mesh(ledGeo, panelLedMat);
    led.position.set(-0.042, 0.1, 0);
    pGrp.add(led);

    group.add(pGrp);
  }

  // --- 7. 234 Instanced Folding Auditorium Chairs (13 rows × 18 seats, 3 draw calls total!) ---
  {
    const seatTransforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (let row = 0; row < 13; row++) {
      const sz = 2.6 - row * 1.02;
      const rowY = assemblyRowFloorY(y, row);
      const blocks: Array<[number, number]> = [
        [-64.4, 9],
        [-56.4, 9],
      ];
      blocks.forEach(([bx, cnt]) => {
        for (let i = 0; i < cnt; i++) {
          const sx = bx + i * 0.66 + 0.33;
          dummy.position.set(sx, rowY, sz - 0.24);
          dummy.rotation.set(0, 0, 0); // local +Z faces South toward the stage!
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seatTransforms.push(dummy.matrix.clone());
        }
      });
    }

    // Build shared 3-material folding theater chair geometry (origin at floor center, facing +Z)
    const velvetParts: THREE.BufferGeometry[] = [];
    const woodParts: THREE.BufferGeometry[] = [];
    const metalParts: THREE.BufferGeometry[] = [];

    // upholstery swells in the middle; the low setting cuts it more coarsely
    const fine = initialQuality === 'low' ? 3 : 5;
    velvetParts.push(cushion(0.54, 0.11, 0.46, { r: 0.042, puff: 0.016, n: fine }).rotateX(-0.06).translate(0, 0.435, 0.03));
    velvetParts.push(cushion(0.53, 0.56, 0.085, { r: 0.036, puff: 0.018, n: fine }).rotateX(-0.16).translate(0, 0.73, -0.186));

    // bent plywood behind the back, its upper corners round, and the pan under the seat
    const shell = new THREE.Shape();
    shell.moveTo(-0.24, -0.27).lineTo(0.24, -0.27).lineTo(0.275, 0.2).quadraticCurveTo(0.275, 0.3, 0.17, 0.3).lineTo(-0.17, 0.3).quadraticCurveTo(-0.275, 0.3, -0.275, 0.2).closePath();
    const backShell = new THREE.ExtrudeGeometry(shell, { depth: 0.018, bevelEnabled: false, curveSegments: fine });
    backShell.translate(0, 0, -0.009).rotateX(-0.16).translate(0, 0.73, -0.262);
    woodParts.push(backShell);
    pushBox(woodParts, 0, 0.378, 0.02, 0.5, 0.018, 0.42);
    // armrests round at the front
    [-0.31, 0.31].forEach((ax) => {
      const arm = new THREE.Shape();
      arm.moveTo(-0.03, -0.18).lineTo(0.03, -0.18).lineTo(0.034, 0.16).quadraticCurveTo(0.03, 0.205, 0, 0.205).quadraticCurveTo(-0.03, 0.205, -0.034, 0.16).closePath();
      woodParts.push(new THREE.ExtrudeGeometry(arm, { depth: 0.022, bevelEnabled: false, curveSegments: 3 }).rotateX(Math.PI / 2).translate(ax, 0.642, 0));
    });

    // Powder-coated steel side stanchion legs + floor anchor shoes
    [-0.31, 0.31].forEach((lx) => {
      pushBox(metalParts, lx, 0.31, -0.02, 0.038, 0.62, 0.09);
      pushBox(metalParts, lx, 0.018, -0.02, 0.075, 0.036, 0.34);
    });
    // Under-seat pivot crossbar
    pushBox(metalParts, 0, 0.36, -0.04, 0.62, 0.035, 0.035);

    const velvetGeo = safeMerge(velvetParts);
    const woodGeo = safeMerge(woodParts);
    const metalGeo = safeMerge(metalParts);
    disposables.push(velvetGeo, woodGeo, metalGeo);

    const count = seatTransforms.length;
    const velvetInst = new THREE.InstancedMesh(velvetGeo, seatVelvetMat, count);
    const woodInst = new THREE.InstancedMesh(woodGeo, seatWoodMat, count);
    const metalInst = new THREE.InstancedMesh(metalGeo, darkMetalMat, count);
    velvetInst.receiveShadow = true;
    woodInst.castShadow = true;
    woodInst.receiveShadow = true;

    for (let i = 0; i < count; i++) {
      velvetInst.setMatrixAt(i, seatTransforms[i]);
      woodInst.setMatrixAt(i, seatTransforms[i]);
      metalInst.setMatrixAt(i, seatTransforms[i]);
    }
    [velvetInst, woodInst, metalInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    });
    group.add(velvetInst, woodInst, metalInst);
  }

  // --- 8. Ceiling-Suspended Auditorium Projector (x = -57.4, z = -3.8) ---
  const projLensGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14);
  projLensGeo.rotateX(Math.PI * 0.5);
  const projLensMesh = new THREE.Mesh(projLensGeo, projLensOnMat);
  {
    const pGrp = new THREE.Group();
    pGrp.position.set(-57.4, top - 0.58, -3.8);
    const mountGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.52, 10);
    const bodyGeo = new THREE.BoxGeometry(0.48, 0.16, 0.42);
    const plateGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12);
    disposables.push(mountGeo, bodyGeo, plateGeo, projLensGeo);

    const plate = new THREE.Mesh(plateGeo, darkMetalMat);
    plate.position.y = 0.56;
    const mount = new THREE.Mesh(mountGeo, darkMetalMat);
    mount.position.y = 0.3;
    const body = new THREE.Mesh(bodyGeo, acWhiteMat);
    projLensMesh.position.set(0.09, -0.01, 0.22); // faces South (+z) toward screen
    pGrp.add(plate, mount, body, projLensMesh);
    group.add(pGrp);
  }

  // --- 9. Acoustic Fabric Wall Panels + Warm Wall Sconces (Bra) + EXIT Icon + Split AC Units ---
  {
    const fabricGeos: THREE.BufferGeometry[] = [];
    const slatGeos: THREE.BufferGeometry[] = [];
    const sconceBodyGeos: THREE.BufferGeometry[] = [];
    const sconceGlowGeos: THREE.BufferGeometry[] = [];

    // East wall acoustic bays (x = -49.14, clear of doorway z = -1.35..1.35 and panel z = 3.25)
    [-9.8, -6.8, -3.6, 2.3].forEach((bz) => {
      const w = bz === 2.3 ? 1.2 : 2.1;
      pushBox(fabricGeos, -49.14, y + 1.95, bz, 0.045, 2.2, w);
      pushBox(slatGeos, -49.15, y + 1.95, bz - w * 0.5 - 0.04, 0.055, 2.24, 0.05);
      pushBox(slatGeos, -49.15, y + 1.95, bz + w * 0.5 + 0.04, 0.055, 2.24, 0.05);
    });
    // West wall acoustic piers between windows (x = -65.65)
    [-10.6, -5.75, -0.25, 4.35].forEach((bz) => {
      pushBox(fabricGeos, -65.65, y + 1.95, bz, 0.045, 2.2, 1.5);
      pushBox(slatGeos, -65.64, y + 1.95, bz - 0.79, 0.055, 2.24, 0.05);
      pushBox(slatGeos, -65.64, y + 1.95, bz + 0.79, 0.055, 2.24, 0.05);
    });
    // North rear wall acoustic panels (z = -11.92)
    [-63.0, -59.5, -55.3, -51.8].forEach((bx) => {
      pushBox(fabricGeos, bx, y + 2.15, -11.92, 2.4, 2.0, 0.045);
    });

    // Warm architectural wall sconces (bra chiroqlar) along East & West walls
    [-8.3, -5.2, -2.0, 3.9].forEach((sz) => {
      // East wall sconce
      pushBox(sconceBodyGeos, -49.17, y + 2.35, sz, 0.09, 0.28, 0.14);
      pushBox(sconceGlowGeos, -49.2, y + 2.35, sz, 0.05, 0.22, 0.11);
      // West wall sconce
      pushBox(sconceBodyGeos, -65.62, y + 2.35, sz - 0.6, 0.09, 0.28, 0.14);
      pushBox(sconceGlowGeos, -65.59, y + 2.35, sz - 0.6, 0.05, 0.22, 0.11);
    });

    const fabMesh = new THREE.Mesh(safeMerge(fabricGeos), acousticMat);
    const slatMesh = new THREE.Mesh(safeMerge(slatGeos), seatWoodMat);
    const scBodyMesh = new THREE.Mesh(safeMerge(sconceBodyGeos), brassMat);
    const scGlowMesh = new THREE.Mesh(safeMerge(sconceGlowGeos), sconceGlowMat);
    group.add(fabMesh, slatMesh, scBodyMesh, scGlowMesh);
    disposables.push(fabMesh.geometry, slatMesh.geometry, scBodyMesh.geometry, scGlowMesh.geometry);

    // Illuminated Green Running-Person EXIT Sign above main East auditorium double doors
    const exitFrameGeo = new THREE.BoxGeometry(0.05, 0.28, 0.54);
    const exitFaceGeo = new THREE.PlaneGeometry(0.48, 0.24);
    disposables.push(exitFrameGeo, exitFaceGeo);
    const exitFrame = new THREE.Mesh(exitFrameGeo, acWhiteMat);
    exitFrame.position.set(-49.14, y + 2.58, 0);
    const exitFace = new THREE.Mesh(exitFaceGeo, exitMat);
    exitFace.position.set(-49.168, y + 2.58, 0);
    exitFace.rotation.y = -Math.PI * 0.5;
    group.add(exitFrame, exitFace);

    // 3 Wall-Mounted Split AC Units high on East & North auditorium walls
    const acBodyGeos: THREE.BufferGeometry[] = [];
    const acVentGeos: THREE.BufferGeometry[] = [];
    [
      [-49.26, y + 3.45, -8.3, true],
      [-49.26, y + 3.45, -3.6, true],
      [-57.4, y + 3.45, -11.78, false],
    ].forEach(([ax, ay, az, isEast]) => {
      if (isEast) {
        pushBox(acBodyGeos, ax as number, ay as number, az as number, 0.24, 0.3, 1.12);
        pushBox(acVentGeos, (ax as number) - 0.122, (ay as number) - 0.08, az as number, 0.02, 0.06, 0.96);
      } else {
        pushBox(acBodyGeos, ax as number, ay as number, az as number, 1.12, 0.3, 0.24);
        pushBox(acVentGeos, ax as number, (ay as number) - 0.08, (az as number) + 0.122, 0.96, 0.06, 0.02);
      }
    });
    const acMesh = new THREE.Mesh(safeMerge(acBodyGeos), acWhiteMat);
    const acVentMesh = new THREE.Mesh(safeMerge(acVentGeos), darkMetalMat);
    group.add(acMesh, acVentMesh);
    disposables.push(acMesh.geometry, acVentMesh.geometry);
  }

  const syncStageLights = () => {
    projectorLensMeshes.forEach((m) => {
      m.material = stageLightsOn ? lensOnMat : lensOffMat;
    });
    panelLedMat.color.setHex(stageLightsOn ? 0x22c55e : 0xf59e0b);
    stageSpotLights.forEach((sl, idx) => {
      if (!stageLightsOn) {
        sl.visible = false;
        return;
      }
      if (currentQuality === 'high') {
        sl.visible = true;
      } else if (currentQuality === 'medium') {
        sl.visible = idx === 0;
      } else {
        sl.visible = false;
      }
    });
  };

  const setScreenOn = (on: boolean) => {
    screenOn = on;
    screenMesh.material = screenOn ? screenOnMat : screenOffMat;
    projLensMesh.material = screenOn ? projLensOnMat : projLensOffMat;
  };

  const setStageLightsOn = (on: boolean) => {
    stageLightsOn = on;
    syncStageLights();
  };

  const setQuality = (q: QualityPreset) => {
    currentQuality = q;
    syncStageLights();
  };

  setScreenOn(true);
  setStageLightsOn(true);

  return {
    group,
    isScreenOn: () => screenOn,
    setScreenOn,
    areStageLightsOn: () => stageLightsOn,
    setStageLightsOn,
    setQuality,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
