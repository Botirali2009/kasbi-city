import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHallStage } from './hallStage';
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

/** The picture on the big screen, in the proportions of the screen. */
function createAssemblyScreenTexture(): THREE.CanvasTexture {
  const W = 2048;
  const H = 587;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sky = g.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H / 2, W * 0.56);
  sky.addColorStop(0, '#24539c');
  sky.addColorStop(0.45, '#14346f');
  sky.addColorStop(1, '#081532');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  // a net of eight-pointed stars, as in Uzbek carving, fading towards the middle
  const star = (x: number, y: number, r: number, turn = 0) => {
    g.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 8 + turn;
      const k = i % 2 ? r * 0.765 : r;
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.closePath();
    g.stroke();
  };
  const step = 98;
  g.lineWidth = 2;
  for (let y = 0; y <= H + step; y += step)
    for (let x = 0; x <= W + step; x += step) {
      const side = Math.min(1, Math.max(0, (Math.abs(x - W / 2) - 560) / 420));
      if (side <= 0) continue;
      g.strokeStyle = `rgba(232,196,110,${0.3 * side})`;
      star(x, y, step * 0.5);
      star(x, y, step * 0.27, Math.PI / 8);
    }

  g.fillStyle = '#d9b255';
  g.fillRect(0, 22, W, 5);
  g.fillRect(0, H - 27, W, 5);
  g.fillRect(0, 34, W, 1.5);
  g.fillRect(0, H - 36, W, 1.5);

  // an open book under a rising sun
  g.save();
  g.translate(W / 2, 150);
  g.strokeStyle = g.fillStyle = '#f1cf7c';
  g.lineWidth = 5;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.arc(0, 6, 30, Math.PI, 0);
  g.fill();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    g.beginPath();
    g.moveTo(Math.cos(a) * 42, 6 + Math.sin(a) * 42);
    g.lineTo(Math.cos(a) * (i % 2 ? 56 : 66), 6 + Math.sin(a) * (i % 2 ? 56 : 66));
    g.stroke();
  }
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, 32);
    g.quadraticCurveTo(s * 34, 8, s * 84, 20);
    g.lineTo(s * 84, 62);
    g.quadraticCurveTo(s * 34, 50, 0, 74);
    g.closePath();
    g.stroke();
  }
  g.restore();

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = '700 76px Georgia, "Times New Roman", serif';
  g.fillText('Kasbi tuman', W / 2, 300);
  g.fillText('ixtisoslashtirilgan maktabi', W / 2, 388);
  g.fillStyle = '#f1cf7c';
  g.font = '600 38px Georgia, "Times New Roman", serif';
  g.fillText('Faollar zali', W / 2, 484);
  for (const s of [-1, 1]) {
    g.fillRect(W / 2 + (s < 0 ? -330 : 150), 482, 180, 3);
    g.strokeStyle = '#f1cf7c';
    star(W / 2 + s * 130, 483, 11);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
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
 * The assembly hall (Faollar zali): the stage and the walls come from hallStage.ts; here are the big screen,
 * the lighting truss with its lamps, the control panel, 234 folding chairs, the projector, the EXIT sign and the AC units.
 */
export function buildAssemblyHall(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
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
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.28, metalness: 0.82 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.38, metalness: 0.62 });
  const speakerGrilleMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.66, metalness: 0.4 });
  const seatVelvetMat = new THREE.MeshStandardMaterial({ color: 0x16806c, roughness: 0.84, metalness: 0.03 });
  const seatWoodMat = new THREE.MeshStandardMaterial({ color: 0x8a5834, roughness: 0.56, metalness: 0.04, emissive: 0x8a5834, emissiveIntensity: 0.14 });
  const acWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.32, metalness: 0.06 });

  const screenTex = createAssemblyScreenTexture();
  const screenOnMat = new THREE.MeshStandardMaterial({
    // the picture is light: the stage lamps leave no spots on it
    color: 0x000000,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1,
    roughness: 1,
    envMapIntensity: 0,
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
    trussMat,
    darkMetalMat,
    speakerGrilleMat,
    seatVelvetMat,
    seatWoodMat,
    acWhiteMat,
    screenTex,
    screenOnMat,
    screenOffMat,
    lensOnMat,
    lensOffMat,
    projLensOnMat,
    projLensOffMat,
    exitTex,
    exitMat,
    panelLedMat,
  );

  const pushBox = (arr: THREE.BufferGeometry[], x: number, py: number, z: number, w: number, h: number, d: number) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(x, py, z);
    arr.push(b);
  };

  // --- 1. Frame, curtains, lectern, loudspeakers, flag, flowers, runner and wall panelling
  const stage = buildHallStage(gb, zone, group, disposables, mats.flagUz, initialQuality === 'low');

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

  // --- 3. Gooseneck microphone of the lectern ---
  {
    const px = -53.45;
    const pz = 5.38;
    const podGrp = new THREE.Group();
    podGrp.position.set(px, S, pz);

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

  // --- 5. Overhead Aluminum Lighting Truss (Yoritish fermasi) + 8 Stage Projectors + Real SpotLights ---
  const projectorLensMeshes: THREE.Mesh[] = [];
  const stageSpotLights: THREE.SpotLight[] = [];
  {
    const trussY = top - 0.56;
    const trussZ = 5.42; // behind the valance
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
      const sl = new THREE.SpotLight(sp.color, 24, 16, Math.PI * 0.28, 0.55, 1.4);
      sl.position.set(sp.x, top - 0.34, 1.5); // from the ceiling of the hall, so that the fronts are lit
      sl.target.position.set(sp.tx, S + 0.9, sp.tz);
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

  // --- 9. EXIT icon and split AC units ---
  {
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
    stage.setLights(stageLightsOn);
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
