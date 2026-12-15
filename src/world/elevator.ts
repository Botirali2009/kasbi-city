import * as THREE from 'three';
import { clamp, FH, floorY, NF } from '../engine/constants';

export interface ElevatorAudioCallbacks {
  onDoorSlide?: (opening: boolean) => void;
  onMotorHum?: (active: boolean, speedRatio: number) => void;
  onArrivalChime?: () => void;
}

export interface ElevatorHandle {
  group: THREE.Group;
  /** Call elevator cabin to a target floor (1..3); closes doors, travels smoothly, then opens doors. */
  goToFloor: (floorNum: number) => void;
  /** Instantly resets cabin to floor matching player Y (used on teleport). */
  syncToPlayerFloor: (py: number) => void;
  /** Returns true when player is standing inside the elevator cabin footprint. */
  isPlayerInside: (px: number, py: number, pz: number, fly: boolean) => boolean;
  /** Returns true while cabin is actively travelling or closing doors for a ride with player inside. */
  isRiding: () => boolean;
  /** Returns live cabin floor Y elevation. */
  getCabinY: () => number;
  /** Returns subtle kinesthetic vertical offset (start inertia dip, motor micro-vibration, arrival settle) during ride. */
  getCameraOffsetY: () => number;
  /** Returns live elevator cabin floor height if (x, z) is inside shaft footprint, else null. */
  getFloorHeightAt: (x: number, z: number) => number | null;
  /** Advances door animations, auto-approach opening, and smooth cabin vertical travel. Returns new player Y if riding. */
  update: (dt: number, px: number, py: number, pz: number, fly: boolean, busy: boolean) => number | null;
  /** Blocks walking through closed landing/cabin doors so player never falls into empty shaft. */
  resolveCollisions: (x: number, z: number, py: number, r: number, eyeH: number) => [number, number];
  dispose: () => void;
}

type LiftPhase = 'idle' | 'closing' | 'moving' | 'opening';

const SHAFT_CX = -5.4;
const SHAFT_CZ = -2.78;
const DOOR_Z_LANDING = -1.65;
const DOOR_Z_CABIN_LOCAL = 0.99; // world z = -2.78 + 0.99 = -1.79
const DOOR_HALF_W = 0.325; // each sliding leaf is 0.65m wide (total 1.30m opening: -6.05..-4.75)
const DOOR_SLIDE_MAX = 0.56;
const DOOR_SPEED = 1.8; // full open/close in ~0.55s
const MAX_CABIN_SPEED = 1.75; // realistic weighty elevator speed (~2.5s per floor!)
const CABIN_ACCEL = 1.35; // m/s^2 smooth acceleration
const CABIN_DECEL = 1.45; // m/s^2 smooth leveling brake

function createShaftFloorSignTex(floorNum: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1e293b';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#eab308';
  g.fillRect(0, 0, 256, 12);
  g.fillRect(0, 116, 256, 12);
  g.fillStyle = '#f8fafc';
  g.font = 'bold 64px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`${floorNum}-QAVAT`, 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a realistic, viscerally animated 3D School Elevator System:
 * - Panoramic tempered-glass framed sliding doors (both cabin & per-floor landings) so you WATCH floors,
 *   shaft concrete beams, guide rails, hoist cables & illuminated shaft floor markers glide past as you ride!
 * - True S-curve acceleration/deceleration + kinesthetic start inertia dip, subtle motor vibration & hydraulic settle!
 * - Overhead wide animated LED floor indicator with scrolling chevrons (▲/▼) & vertical progress bar + right button panel.
 * - Full Web Audio integration: sliding door swoosh, traction motor hum, and two-tone "DING-DONG!" arrival chime.
 */
export function buildElevatorSystem(
  scene: THREE.Scene,
  mats: Record<string, THREE.Material>,
  audio?: ElevatorAudioCallbacks,
): ElevatorHandle {
  const group = new THREE.Group();
  group.name = 'real_animated_elevator';
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared calibrated PBR materials
  const steelPanelMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.25,
  });
  const doorSteelMat = new THREE.MeshStandardMaterial({
    color: 0xb4beca,
    roughness: 0.24,
    metalness: 0.86,
    envMapIntensity: 1.3,
  });
  const visionGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.04,
    transmission: 0.72,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    envMapIntensity: 1.4,
  });
  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.42,
    metalness: 0.62,
  });
  const shaftBeamMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.78,
    metalness: 0.18,
  });
  const guideRailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.82,
  });
  const safetyStripeMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.48,
    metalness: 0.12,
  });
  const cabinFloorMat = new THREE.MeshStandardMaterial({
    color: 0x353b45,
    roughness: 0.34,
    metalness: 0.14,
    envMapIntensity: 0.9,
  });
  const sillMat = new THREE.MeshStandardMaterial({
    color: 0xaab4c0,
    roughness: 0.25,
    metalness: 0.85,
  });
  const ledCeilMat = new THREE.MeshStandardMaterial({
    color: 0xf8fbff,
    emissive: 0xfff8eb,
    emissiveIntensity: 1.05,
    roughness: 0.22,
  });
  const btnOffMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.45,
  });
  const btnOnMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const btnAlertMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const railMat = mats.rail;
  const mirrorMat = mats.mirror;

  // Dynamic LED floor display canvas (scrolling chevrons + live floor + elevation progress bar!)
  const indCanvas = document.createElement('canvas');
  indCanvas.width = 256;
  indCanvas.height = 96;
  const indCtx = indCanvas.getContext('2d')!;
  const indTex = new THREE.CanvasTexture(indCanvas);
  indTex.colorSpace = THREE.SRGBColorSpace;
  const indMat = new THREE.MeshStandardMaterial({
    map: indTex,
    emissiveMap: indTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const railBarGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.56, 12);
  railBarGeo.rotateZ(Math.PI * 0.5);
  const btnGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.012, 14);
  btnGeo.rotateX(Math.PI * 0.5);
  const indPlaneGeo = new THREE.PlaneGeometry(0.2, 0.085);
  const overheadIndGeo = new THREE.PlaneGeometry(0.56, 0.16);
  const shaftSignGeo = new THREE.PlaneGeometry(0.95, 0.42);
  const cableGeo = new THREE.CylinderGeometry(0.008, 0.008, FH * NF + 1.2, 6);

  disposables.push(
    steelPanelMat,
    doorSteelMat,
    visionGlassMat,
    darkFrameMat,
    shaftBeamMat,
    guideRailMat,
    safetyStripeMat,
    cabinFloorMat,
    sillMat,
    ledCeilMat,
    btnOffMat,
    btnOnMat,
    btnAlertMat,
    indTex,
    indMat,
    unitBox,
    railBarGeo,
    btnGeo,
    indPlaneGeo,
    overheadIndGeo,
    shaftSignGeo,
    cableGeo,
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
    cast = false,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(unitBox, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /**
   * Builds one brushed-steel framed sliding door leaf with a tall clear tempered glass vision window
   * so riders clearly watch floor slabs, shaft beams, and corridor halls glide smoothly past!
   */
  const createFramedGlassDoorLeaf = (isLeft: boolean, height: number, depth: number): THREE.Group => {
    const leaf = new THREE.Group();
    const leafW = DOOR_HALF_W * 2; // 0.65m
    const kickH = 0.68; // solid brushed stainless bottom kickplate
    const topH = 0.24; // solid stainless top rail
    const sideOuterW = 0.12;
    const sideInnerW = 0.095;
    const glassH = height - kickH - topH;
    const glassY = kickH + glassH * 0.5;
    const glassW = leafW - sideOuterW - sideInnerW;
    const glassX = isLeft ? (sideOuterW - sideInnerW) * 0.5 : (sideInnerW - sideOuterW) * 0.5;

    // Bottom kickplate & top header rail
    addBox(leaf, 0, kickH * 0.5, 0, leafW, kickH, depth, doorSteelMat);
    addBox(leaf, 0, height - topH * 0.5, 0, leafW, topH, depth, doorSteelMat);

    // Outer & inner vertical stiles
    const outerX = isLeft ? -leafW * 0.5 + sideOuterW * 0.5 : leafW * 0.5 - sideOuterW * 0.5;
    const innerX = isLeft ? leafW * 0.5 - sideInnerW * 0.5 : -leafW * 0.5 + sideInnerW * 0.5;
    addBox(leaf, outerX, glassY, 0, sideOuterW, glassH, depth, doorSteelMat);
    addBox(leaf, innerX, glassY, 0, sideInnerW, glassH, depth, doorSteelMat);

    // Clear tempered panoramic vision glass + dark mullion gasket trim
    addBox(leaf, glassX, glassY, 0, glassW, glassH, depth * 0.34, visionGlassMat);
    addBox(leaf, glassX, kickH + 0.012, 0, glassW, 0.024, depth * 0.9, darkFrameMat);
    addBox(leaf, glassX, height - topH - 0.012, 0, glassW, 0.024, depth * 0.9, darkFrameMat);

    // Rubber center meeting gasket strip along inner edge
    const edgeX = isLeft ? leafW * 0.5 - 0.011 : -leafW * 0.5 + 0.011;
    addBox(leaf, edgeX, height * 0.5, 0, 0.022, height, depth * 1.04, darkFrameMat);

    return leaf;
  };

  let lastIndKey = '';
  const drawIndicator = (floorNum: number, dir: -1 | 0 | 1, animStep: number, normHeight: number) => {
    const key = `${floorNum}_${dir}_${animStep}_${Math.round(normHeight * 24)}`;
    if (key === lastIndKey) return;
    lastIndKey = key;

    indCtx.fillStyle = '#070c14';
    indCtx.fillRect(0, 0, 256, 96);
    indCtx.strokeStyle = '#1e293b';
    indCtx.lineWidth = 4;
    indCtx.strokeRect(2, 2, 252, 92);

    // Scrolling 3-chevron direction indicator on left (clearly animates while moving!)
    for (let k = 0; k < 3; k++) {
      const lit = dir !== 0 && ((dir > 0 ? 2 - k : k) === animStep % 3);
      indCtx.fillStyle = dir === 0 ? '#334155' : lit ? '#4ade80' : '#14532d';
      const cy = 22 + k * 24;
      indCtx.beginPath();
      if (dir >= 0) {
        indCtx.moveTo(46, cy - 8);
        indCtx.lineTo(28, cy + 8);
        indCtx.lineTo(64, cy + 8);
      } else {
        indCtx.moveTo(46, cy + 8);
        indCtx.lineTo(28, cy - 8);
        indCtx.lineTo(64, cy - 8);
      }
      indCtx.closePath();
      indCtx.fill();
    }

    // Crisp floor digit in center
    indCtx.fillStyle = dir !== 0 ? '#38bdf8' : '#e0f2fe';
    indCtx.font = 'bold 58px monospace';
    indCtx.textAlign = 'center';
    indCtx.textBaseline = 'middle';
    indCtx.fillText(String(floorNum), 136, 48);

    // Live vertical elevation bar on right (shows continuous smooth climb/descent from 1F -> 3F!)
    const barX = 204;
    const barY = 14;
    const barW = 24;
    const barH = 68;
    indCtx.fillStyle = '#111827';
    indCtx.fillRect(barX, barY, barW, barH);
    indCtx.strokeStyle = '#334155';
    indCtx.lineWidth = 2;
    indCtx.strokeRect(barX, barY, barW, barH);

    // Floor tick marks (1, 2, 3)
    indCtx.fillStyle = '#475569';
    indCtx.fillRect(barX - 5, barY + barH - 2, 5, 2);
    indCtx.fillRect(barX - 5, barY + barH * 0.5 - 1, 5, 2);
    indCtx.fillRect(barX - 5, barY, 5, 2);

    // Moving glowing cabin position cursor inside vertical bar
    const fillH = Math.max(8, normHeight * (barH - 8) + 8);
    indCtx.fillStyle = '#0ea5e9';
    indCtx.fillRect(barX + 3, barY + barH - fillH, barW - 6, fillH - 2);
    indCtx.fillStyle = '#7dd3fc';
    indCtx.fillRect(barX + 2, barY + barH - fillH, barW - 4, 6);

    indTex.needsUpdate = true;
  };

  // --- 0. Build Static Shaft Interior Structure (Guide Rails, Floor Slab Beams, Cables & Floor Numbers!) ---
  // Clearly visible through panoramic glass doors while ascending/descending!
  {
    const shaftGrp = new THREE.Group();
    const shaftMinY = floorY(1);
    const shaftH = FH * NF + 0.6;
    const shaftMidY = shaftMinY + shaftH * 0.5;

    // Vertical T-profile brushed-steel guide rails on shaft front-left and front-right + hoist cables
    for (const rx of [-0.88, 0.88]) {
      addBox(shaftGrp, SHAFT_CX + rx, shaftMidY, -1.72, 0.06, shaftH, 0.06, guideRailMat);
      addBox(shaftGrp, SHAFT_CX + rx, shaftMidY, -3.76, 0.06, shaftH, 0.06, guideRailMat);
    }
    for (const cx of [-0.62, -0.58, 0.58, 0.62]) {
      const cable = new THREE.Mesh(cableGeo, darkFrameMat);
      cable.position.set(SHAFT_CX + cx, shaftMidY, -1.71);
      shaftGrp.add(cable);
    }

    // Horizontal structural concrete floor-slab divider fascia & yellow safety strip between floors (y+2.20..y+3.50)
    for (let f = 1; f <= NF; f++) {
      const fy = floorY(f);
      // Horizontal floor slab fascia directly above each doorway inside the shaft (z = -1.69, facing cabin -Z!)
      addBox(shaftGrp, SHAFT_CX, fy + 2.84, -1.69, 1.92, 1.24, 0.08, shaftBeamMat);
      addBox(shaftGrp, SHAFT_CX, fy + 2.24, -1.73, 1.9, 0.045, 0.03, safetyStripeMat);
      if (f < NF) {
        addBox(shaftGrp, SHAFT_CX, fy + FH - 0.04, -1.73, 1.9, 0.055, 0.03, safetyStripeMat);
      }

      // Large crisp shaft floor marker ("1-QAVAT", "2-QAVAT", "3-QAVAT") facing into the cabin above each landing doorway
      const signTex = createShaftFloorSignTex(f);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.35,
        roughness: 0.45,
      });
      disposables.push(signTex, signMat);
      const signMesh = new THREE.Mesh(shaftSignGeo, signMat);
      signMesh.position.set(SHAFT_CX, fy + 2.86, -1.735);
      signMesh.rotation.y = Math.PI;
      shaftGrp.add(signMesh);

      // Horizontal steel rail bracket ties along shaft height every 1.15m for crisp vertical parallax cues
      for (let step = 0; step < 3; step++) {
        const by = fy + 0.55 + step * 1.15;
        addBox(shaftGrp, SHAFT_CX - 0.85, by, -1.71, 0.14, 0.05, 0.08, darkFrameMat);
        addBox(shaftGrp, SHAFT_CX + 0.85, by, -1.71, 0.14, 0.05, 0.08, darkFrameMat);
      }
    }

    group.add(shaftGrp);
  }

  // --- 1. Build Moving 3D Elevator Cabin ---
  const cabinGroup = new THREE.Group();
  cabinGroup.name = 'elevator_cabin';
  const startY = floorY(1);
  cabinGroup.position.set(SHAFT_CX, startY, SHAFT_CZ);

  // Dark granite cabin floor (top flush at local y = 0.0) + aluminum doorway threshold sill
  addBox(cabinGroup, 0, -0.055, 0, 1.88, 0.11, 2.0, cabinFloorMat);
  addBox(cabinGroup, 0, -0.008, 1.03, 1.32, 0.024, 0.12, sillMat);

  // Brushed stainless steel rear, left, and right cabin walls (local y = 0..2.40)
  addBox(cabinGroup, 0, 1.2, -0.96, 1.88, 2.4, 0.06, steelPanelMat);
  addBox(cabinGroup, -0.91, 1.2, 0, 0.06, 2.4, 1.98, steelPanelMat);
  addBox(cabinGroup, 0.91, 1.2, 0, 0.06, 2.4, 1.98, steelPanelMat);
  // Subtle dark vertical panel reveal trims inside walls
  for (const sx of [-0.45, 0.45]) {
    addBox(cabinGroup, sx, 1.2, -0.928, 0.016, 2.38, 0.008, darkFrameMat);
  }
  for (const sz of [-0.32, 0.32]) {
    addBox(cabinGroup, -0.878, 1.2, sz, 0.008, 2.38, 0.016, darkFrameMat);
    addBox(cabinGroup, 0.878, 1.2, sz, 0.008, 2.38, 0.016, darkFrameMat);
  }
  // Brushed stainless baseboard skirting around cabin walls
  addBox(cabinGroup, 0, 0.06, -0.925, 1.82, 0.12, 0.016, darkFrameMat);
  addBox(cabinGroup, -0.875, 0.06, 0, 0.016, 0.12, 1.9, darkFrameMat);
  addBox(cabinGroup, 0.875, 0.06, 0, 0.016, 0.12, 1.9, darkFrameMat);

  // Front cabin return jambs flanking the 1.30m panoramic glass sliding door opening
  addBox(cabinGroup, -0.78, 1.2, 0.97, 0.3, 2.4, 0.08, steelPanelMat);
  addBox(cabinGroup, 0.78, 1.2, 0.97, 0.3, 2.4, 0.08, steelPanelMat);
  addBox(cabinGroup, 0, 2.3, 0.97, 1.88, 0.22, 0.08, steelPanelMat);

  // Wide Overhead Interior LED Display centered right above the panoramic cabin doors (faces inside -Z!)
  addBox(cabinGroup, 0, 2.27, 0.92, 0.62, 0.19, 0.024, darkFrameMat);
  const overheadIndMesh = new THREE.Mesh(overheadIndGeo, indMat);
  overheadIndMesh.position.set(0, 2.27, 0.906);
  overheadIndMesh.rotation.y = Math.PI;
  cabinGroup.add(overheadIndMesh);

  // Cabin ceiling deck + bright warm recessed LED ceiling diffuser
  addBox(cabinGroup, 0, 2.43, 0, 1.88, 0.08, 2.0, steelPanelMat);
  addBox(cabinGroup, 0, 2.385, 0, 1.26, 0.025, 1.32, ledCeilMat);
  addBox(cabinGroup, 0, 2.385, 0, 1.34, 0.02, 0.03, darkFrameMat);
  addBox(cabinGroup, 0, 2.385, 0, 0.03, 0.02, 1.4, darkFrameMat);

  // Tall reflective rear cabin mirror + chrome perimeter trim
  addBox(cabinGroup, 0, 1.54, -0.922, 1.38, 1.18, 0.018, darkFrameMat);
  addBox(cabinGroup, 0, 1.54, -0.911, 1.32, 1.12, 0.008, mirrorMat);

  // Horizontal chrome handrail along rear wall
  const rearRail = new THREE.Mesh(railBarGeo, railMat);
  rearRail.position.set(0, 0.92, -0.84);
  cabinGroup.add(rearRail);
  for (const bx of [-0.62, 0, 0.62]) {
    addBox(cabinGroup, bx, 0.92, -0.885, 0.026, 0.026, 0.09, railMat);
  }

  // Interior control panel on right front jamb (facing inside cabin -Z)
  addBox(cabinGroup, 0.76, 1.28, 0.922, 0.22, 0.64, 0.018, darkFrameMat);
  const cabIndMesh = new THREE.Mesh(indPlaneGeo, indMat);
  cabIndMesh.position.set(0.76, 1.49, 0.911);
  cabIndMesh.rotation.y = Math.PI;
  cabinGroup.add(cabIndMesh);

  const cabinBtnMeshes: THREE.Mesh[] = [];
  for (let f = 1; f <= NF; f++) {
    const bm = new THREE.Mesh(btnGeo, f === 1 ? btnOnMat : btnOffMat);
    bm.position.set(0.76, 1.1 + (f - 1) * 0.11, 0.91);
    cabinGroup.add(bm);
    cabinBtnMeshes.push(bm);
  }
  const alarmBtn = new THREE.Mesh(btnGeo, btnAlertMat);
  alarmBtn.position.set(0.76, 1.0, 0.91);
  cabinGroup.add(alarmBtn);

  // Animated 2-panel Panoramic Glass Sliding Cabin Doors
  const cabDoorL = createFramedGlassDoorLeaf(true, 2.18, 0.036);
  cabDoorL.position.set(-DOOR_HALF_W, 0, DOOR_Z_CABIN_LOCAL);
  const cabDoorR = createFramedGlassDoorLeaf(false, 2.18, 0.036);
  cabDoorR.position.set(DOOR_HALF_W, 0, DOOR_Z_CABIN_LOCAL);
  cabinGroup.add(cabDoorL, cabDoorR);

  group.add(cabinGroup);

  // --- 2. Build Per-Floor Landing Architraves, Panoramic Glass Sliding Landing Doors & Call Panels ---
  interface FloorLanding {
    floorNum: number;
    y: number;
    doorL: THREE.Group;
    doorR: THREE.Group;
    callBtnLed: THREE.Mesh;
    openAmount: number; // 0 = closed, 1 = fully open
  }

  const landings: FloorLanding[] = [];

  for (let f = 1; f <= NF; f++) {
    const y = floorY(f);
    const landGrp = new THREE.Group();
    landGrp.position.set(SHAFT_CX, y, 0);

    // Sleek brushed stainless inner doorframe lining cleanly recessed inside wall (-1.70..-1.515, strictly below y+2.19!)
    // NEVER protrudes to z = -1.50 behind LIFT plate (z = -1.486) -> ZERO Z-fighting!
    addBox(landGrp, -0.665, 1.095, -1.61, 0.055, 2.19, 0.17, steelPanelMat);
    addBox(landGrp, 0.665, 1.095, -1.61, 0.055, 2.19, 0.17, steelPanelMat);
    addBox(landGrp, 0, 2.175, -1.61, 1.38, 0.045, 0.17, steelPanelMat);
    // Stainless floor threshold sill plate
    addBox(landGrp, 0, 0.008, -1.6, 1.34, 0.016, 0.19, sillMat);

    // 2-panel Panoramic Glass Sliding Landing Doors seated at z = -1.65 (cleanly inside frame)
    const doorL = createFramedGlassDoorLeaf(true, 2.16, 0.036);
    doorL.position.set(-DOOR_HALF_W, 0.005, DOOR_Z_LANDING);
    const doorR = createFramedGlassDoorLeaf(false, 2.16, 0.036);
    doorR.position.set(DOOR_HALF_W, 0.005, DOOR_Z_LANDING);
    landGrp.add(doorL, doorR);

    // Corridor-side Call Button Panel mounted cleanly proud of corridor wall (wall south face = -1.50 -> panel at -1.485)
    addBox(landGrp, 0.85, 1.18, -1.488, 0.13, 0.28, 0.022, steelPanelMat);
    const callBtnLed = new THREE.Mesh(btnGeo, btnOffMat);
    callBtnLed.position.set(0.85, 1.18, -1.474);
    landGrp.add(callBtnLed);

    // Digital LED floor status display mounted cleanly on right wall beside door (y + 1.82, z = -1.485)
    addBox(landGrp, 0.85, 1.82, -1.488, 0.22, 0.11, 0.022, darkFrameMat);
    const landInd = new THREE.Mesh(indPlaneGeo, indMat);
    landInd.position.set(0.85, 1.82, -1.475);
    landGrp.add(landInd);

    group.add(landGrp);
    landings.push({
      floorNum: f,
      y,
      doorL,
      doorR,
      callBtnLed,
      openAmount: 0,
    });
  }

  scene.add(group);

  // --- 3. Realistic S-Curve Elevator Kinematics, Camera Inertia & Door State Machine ---
  let cabinY = startY;
  let cabinVel = 0; // signed m/s vertical velocity
  let currentFloor = 1;
  let targetFloor = 1;
  let phase: LiftPhase = 'idle';
  let holdTimer = 0;
  let ridingWithPlayer = false;
  let rideElapsed = 0;
  let camOffsetY = 0;
  let camOffsetVel = 0;
  let arriveBouncePhase = 0;
  let arriveBounceDir = 0;

  const minY = floorY(1);
  const maxY = floorY(NF);
  const normHeight = () => clamp((cabinY - minY) / Math.max(0.01, maxY - minY), 0, 1);

  const setDoorsVisual = () => {
    const activeLanding = landings[currentFloor - 1];
    const cabOpen = phase === 'moving' ? 0 : activeLanding.openAmount;
    const cabOff = cabOpen * DOOR_SLIDE_MAX;
    cabDoorL.position.x = -DOOR_HALF_W - cabOff;
    cabDoorR.position.x = DOOR_HALF_W + cabOff;

    for (let i = 0; i < landings.length; i++) {
      const l = landings[i];
      const off = l.openAmount * DOOR_SLIDE_MAX;
      l.doorL.position.x = -DOOR_HALF_W - off;
      l.doorR.position.x = DOOR_HALF_W + off;
    }
  };

  const updateButtonHighlights = () => {
    for (let i = 0; i < cabinBtnMeshes.length; i++) {
      const f = i + 1;
      const lit = f === targetFloor || (phase === 'idle' && f === currentFloor);
      cabinBtnMeshes[i].material = lit ? btnOnMat : btnOffMat;
    }
    for (let i = 0; i < landings.length; i++) {
      const f = i + 1;
      const calling = phase !== 'idle' && targetFloor === f;
      landings[i].callBtnLed.material = calling ? btnOnMat : btnOffMat;
    }
  };

  drawIndicator(1, 0, 0, 0);
  setDoorsVisual();
  updateButtonHighlights();

  const isPlayerInside = (px: number, py: number, pz: number, fly: boolean): boolean => {
    if (fly) return false;
    return px > -6.38 && px < -4.42 && pz > -3.86 && pz < -1.72 && Math.abs(py - cabinY) < 1.6;
  };

  const beginPhase = (nextPhase: LiftPhase) => {
    if (phase === nextPhase) return;
    if (nextPhase === 'opening') audio?.onDoorSlide?.(true);
    else if (nextPhase === 'closing') audio?.onDoorSlide?.(false);
    if (nextPhase === 'moving') {
      rideElapsed = 0;
      cabinVel = 0;
      const dir = targetFloor > currentFloor ? 1 : -1;
      // Subtle realistic start inertia compression (feels weighty right as hoist engages!)
      camOffsetVel = -dir * 0.24;
    }
    phase = nextPhase;
    updateButtonHighlights();
  };

  const goToFloor = (floorNum: number): void => {
    const tf = clamp(Math.round(floorNum), 1, NF);
    if (tf === currentFloor && phase === 'idle') {
      beginPhase('opening');
      holdTimer = 2.8;
      return;
    }
    if (tf === targetFloor && (phase === 'closing' || phase === 'moving')) return;
    targetFloor = tf;
    ridingWithPlayer = true;
    if (landings[currentFloor - 1].openAmount > 0.02) {
      beginPhase('closing');
    } else {
      beginPhase('moving');
    }
  };

  const syncToPlayerFloor = (py: number): void => {
    const f = clamp(Math.round((py - floorY(1)) / FH) + 1, 1, NF);
    currentFloor = f;
    targetFloor = f;
    cabinY = floorY(f);
    cabinVel = 0;
    camOffsetY = 0;
    camOffsetVel = 0;
    arriveBouncePhase = 0;
    cabinGroup.position.y = cabinY;
    phase = 'idle';
    ridingWithPlayer = false;
    holdTimer = 0;
    audio?.onMotorHum?.(false, 0);
    for (let i = 0; i < landings.length; i++) {
      landings[i].openAmount = 0;
    }
    drawIndicator(currentFloor, 0, 0, normHeight());
    setDoorsVisual();
    updateButtonHighlights();
  };

  const getFloorHeightAt = (x: number, z: number): number | null => {
    if (x >= -6.42 && x <= -4.38 && z >= -3.88 && z <= -1.68) {
      return cabinY;
    }
    return null;
  };

  const update = (
    dt: number,
    px: number,
    py: number,
    pz: number,
    fly: boolean,
    busy: boolean,
  ): number | null => {
    const inside = isPlayerInside(px, py, pz, fly);
    if (!inside && phase === 'idle') ridingWithPlayer = false;

    // Detect if player is standing right outside the elevator doorway in the corridor on some floor
    let approachingFloor = 0;
    if (!fly && !busy && !inside) {
      const distToDoor = Math.hypot(px - SHAFT_CX, pz - -1.45);
      if (distToDoor < 2.25 && pz > -1.72 && pz < 1.2) {
        for (let f = 1; f <= NF; f++) {
          if (Math.abs(py - floorY(f)) < 1.15) {
            approachingFloor = f;
            break;
          }
        }
      }
    }

    // Auto-open or auto-call elevator when player walks up to landing doors
    if (phase === 'idle') {
      audio?.onMotorHum?.(false, 0);
      if (approachingFloor > 0) {
        if (approachingFloor === currentFloor) {
          if (landings[currentFloor - 1].openAmount < 0.99) {
            beginPhase('opening');
          }
          holdTimer = 2.0;
        } else {
          targetFloor = approachingFloor;
          ridingWithPlayer = false;
          beginPhase(landings[currentFloor - 1].openAmount > 0.02 ? 'closing' : 'moving');
        }
      } else if (inside) {
        if (holdTimer > 0) holdTimer = Math.max(0, holdTimer - dt);
      } else if (landings[currentFloor - 1].openAmount > 0.001) {
        if (holdTimer > 0) {
          holdTimer -= dt;
        } else {
          landings[currentFloor - 1].openAmount = Math.max(0, landings[currentFloor - 1].openAmount - dt * DOOR_SPEED);
        }
      }
    } else if (phase === 'opening') {
      audio?.onMotorHum?.(false, 0);
      const l = landings[currentFloor - 1];
      l.openAmount = Math.min(1, l.openAmount + dt * DOOR_SPEED);
      if (l.openAmount >= 1) {
        phase = 'idle';
        holdTimer = 2.6;
        ridingWithPlayer = false;
        drawIndicator(currentFloor, 0, 0, normHeight());
        updateButtonHighlights();
      }
    } else if (phase === 'closing') {
      audio?.onMotorHum?.(false, 0);
      const l = landings[currentFloor - 1];
      l.openAmount = Math.max(0, l.openAmount - dt * DOOR_SPEED);
      if (l.openAmount <= 0) {
        if (targetFloor !== currentFloor) {
          beginPhase('moving');
        } else {
          phase = 'idle';
          ridingWithPlayer = false;
          updateButtonHighlights();
        }
      }
    } else if (phase === 'moving') {
      rideElapsed += dt;
      for (let i = 0; i < landings.length; i++) {
        landings[i].openAmount = 0;
      }

      const destY = floorY(targetFloor);
      const diff = destY - cabinY;
      const dist = Math.abs(diff);
      const dir: -1 | 0 | 1 = diff > 0.005 ? 1 : diff < -0.005 ? -1 : 0;

      // True S-curve kinematic profile: smooth accelerate -> steady cruise -> smooth deceleration brake
      const brakingSpeed = Math.sqrt(Math.max(0, 2 * CABIN_DECEL * dist));
      const targetSpeed = Math.min(MAX_CABIN_SPEED, brakingSpeed);
      const desiredVel = dir * Math.max(0.18, targetSpeed);
      const maxDv = CABIN_ACCEL * dt;
      if (Math.abs(desiredVel - cabinVel) <= maxDv) {
        cabinVel = desiredVel;
      } else {
        cabinVel += Math.sign(desiredVel - cabinVel) * maxDv;
      }

      const step = cabinVel * dt;
      if (Math.abs(step) >= dist || dist < 0.01) {
        cabinY = destY;
        cabinVel = 0;
        cabinGroup.position.y = cabinY;
        currentFloor = targetFloor;
        arriveBounceDir = dir;
        arriveBouncePhase = 1.0;
        audio?.onMotorHum?.(false, 0);
        audio?.onArrivalChime?.();
        beginPhase('opening');
        holdTimer = 3.0;
        drawIndicator(currentFloor, 0, 0, normHeight());
      } else {
        cabinY += step;
        cabinGroup.position.y = cabinY;
        const speedRatio = clamp(Math.abs(cabinVel) / MAX_CABIN_SPEED, 0, 1);
        if (ridingWithPlayer) {
          audio?.onMotorHum?.(true, speedRatio);
        }
        const liveFloor = clamp(Math.round((cabinY - minY) / FH) + 1, 1, NF);
        const animStep = Math.floor(rideElapsed * 5.5);
        drawIndicator(liveFloor, dir, animStep, normHeight());
      }
    }

    // Spring-damped vertical camera inertia + subtle motor micro-vibration + hydraulic arrival settle
    if (arriveBouncePhase > 0) {
      arriveBouncePhase = Math.max(0, arriveBouncePhase - dt * 2.8);
    }
    camOffsetVel += (-camOffsetY * 42 - camOffsetVel * 9.5) * dt;
    camOffsetY = clamp(camOffsetY + camOffsetVel * dt, -0.045, 0.045);

    setDoorsVisual();

    // If player is inside cabin during door-close or vertical travel, carry player smoothly on cabin floor!
    if ((inside || ridingWithPlayer) && (phase === 'closing' || phase === 'moving')) {
      return cabinY;
    }
    return null;
  };

  const getCameraOffsetY = (): number => {
    let vib = 0;
    if (ridingWithPlayer && phase === 'moving') {
      const speedRatio = clamp(Math.abs(cabinVel) / MAX_CABIN_SPEED, 0, 1);
      vib = (Math.sin(rideElapsed * 38) * 0.0022 + Math.sin(rideElapsed * 17.3) * 0.0014) * speedRatio;
    }
    const settle =
      arriveBouncePhase > 0
        ? Math.sin(arriveBouncePhase * Math.PI * 1.5) * arriveBouncePhase * 0.022 * arriveBounceDir
        : 0;
    return camOffsetY + vib + settle;
  };

  const resolveCollisions = (x: number, z: number, py: number, r: number, eyeH: number): [number, number] => {
    let rx = x;
    let rz = z;
    const footY = py + 0.48;
    const headY = py + eyeH;

    // 1. Block every landing doorway where landing door isn't open enough (< 0.65)
    for (let i = 0; i < landings.length; i++) {
      const l = landings[i];
      if (l.openAmount >= 0.65 && phase !== 'closing' && phase !== 'moving') continue;
      const x0 = -6.08;
      const x1 = -4.72;
      const z0 = -1.78;
      const z1 = -1.52;
      const y0 = l.y;
      const y1 = l.y + 2.25;
      if (headY <= y0 || footY >= y1) continue;
      if (rx + r <= x0 || rx - r >= x1 || rz + r <= z0 || rz - r >= z1) continue;
      const dxL = rx + r - x0;
      const dxR = x1 - (rx - r);
      const dzN = rz + r - z0;
      const dzS = z1 - (rz - r);
      const m = Math.min(dxL, dxR, dzN, dzS);
      if (m === dxL) rx = x0 - r;
      else if (m === dxR) rx = x1 + r;
      else if (m === dzN) rz = z0 - r;
      else rz = z1 + r;
    }

    // 2. While inside the cabin and doors are closing/moving, keep player cleanly inside cabin bounds
    if (ridingWithPlayer && (phase === 'closing' || phase === 'moving')) {
      rx = clamp(rx, -6.12, -4.68);
      rz = clamp(rz, -3.55, -2.02);
    }

    return [rx, rz];
  };

  return {
    group,
    goToFloor,
    syncToPlayerFloor,
    isPlayerInside,
    isRiding: () => ridingWithPlayer && (phase === 'closing' || phase === 'moving'),
    getCabinY: () => cabinY,
    getCameraOffsetY,
    getFloorHeightAt,
    update,
    resolveCollisions,
    dispose() {
      audio?.onMotorHum?.(false, 0);
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
