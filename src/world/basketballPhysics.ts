import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { clamp, L1 } from '../engine/constants';
import type { QualityPreset } from '../types/scene';

export interface BasketballAudioCallbacks {
  onBounce?: (intensity: number) => void;
  onHit?: (intensity: number, isRim: boolean) => void;
  onSwish?: (points: 2 | 3) => void;
}

export interface BasketballHudState {
  /** True when player is inside/near the basketball court zone */
  nearCourt: boolean;
  /** True when player is near the loose ball and can pick it up */
  canPickup: boolean;
  /** True when player is currently holding the basketball */
  holding: boolean;
  /** 0..1 shot charge ratio while holding LMB / shoot button */
  charge: number;
  /** Total accumulated basketball points */
  score: number;
  /** Last scored points (+2 or +3) for brief visual pulse */
  lastPoints: number;
}

export interface BasketballCourtHandle {
  group: THREE.Group;
  /** Updates 60Hz fixed-step physics (sleeps automatically >30m away), hand pose, dribble & hoop scoring. */
  update: (
    dt: number,
    px: number,
    py: number,
    pz: number,
    camera: THREE.PerspectiveCamera,
    fly: boolean,
    busy: boolean,
  ) => void;
  /** Pick up nearby ball or drop held ball (E key / touch pickup button). Returns true if handled. */
  togglePickup: (px: number, py: number, pz: number) => boolean;
  /** Begin charging a shot (mouse down / touch shoot start). Returns true if holding ball. */
  startCharge: () => boolean;
  /** Release charged shot in camera direction with realistic backspin. Returns true if shot fired. */
  releaseShot: (px: number, pz: number, camera: THREE.PerspectiveCamera) => boolean;
  /** Cancel active shot charge (e.g. menu open / pause). */
  cancelCharge: () => void;
  /** Trigger a realistic physical dribble bounce while holding the ball (Q key / touch dribble). */
  dribble: () => boolean;
  /** Returns true when player is currently holding the basketball. */
  isHolding: () => boolean;
  /** Returns true when player can pick up the loose basketball. */
  canPickupBall: () => boolean;
  /** Returns live world-space ball mesh position for InteractionRegistry. */
  getBallPosition: () => THREE.Vector3;
  /** Returns lightweight HUD snapshot for score badge, power ring, and touch controls. */
  getHudState: () => BasketballHudState;
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

const COURT_FLOOR_Y = L1 + 0.018; // 0.768m (matches painted multi-sport court surface)
const COURT_CX = 58.5;
const COURT_CZ = -16.1;
const BALL_RADIUS = 0.12;
const BALL_MASS = 0.6;
const RIM_RADIUS = 0.23;
const RIM_Y = L1 + 2.95; // 3.70m
const FIXED_DT = 1 / 60;
const MIN_CHARGE_SEC = 0.18;
const MAX_CHARGE_SEC = 1.15;

// Exact North & South hoop definitions matching interiorBuilder.ts trusses & backboards
const HOOPS = [
  {
    id: 'north',
    x: COURT_CX,
    y: RIM_Y,
    z: -29.8 + 0.33, // -29.47
    boardZ: -29.775,
    faceDir: 1, // faces +Z south
  },
  {
    id: 'south',
    x: COURT_CX,
    y: RIM_Y,
    z: -2.6 - 0.33, // -2.93
    boardZ: -2.625,
    faceDir: -1, // faces -Z north
  },
] as const;

/** Generates realistic pebble-grain leather basketball albedo & bump textures with crisp black channels. */
function createBasketballTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 256;

  const colC = document.createElement('canvas');
  colC.width = w;
  colC.height = h;
  const cg = colC.getContext('2d')!;

  const bmpC = document.createElement('canvas');
  bmpC.width = w;
  bmpC.height = h;
  const bg = bmpC.getContext('2d')!;

  // Rich burnt-orange leather base
  cg.fillStyle = '#cf5718';
  cg.fillRect(0, 0, w, h);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, w, h);

  // Subtle pebble grip dimples (deterministic pseudo-random)
  let seed = 13379;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const px = rnd() * w;
    const py = rnd() * h;
    const r = 0.8 + rnd() * 0.95;
    const shade = rnd() > 0.5 ? 'rgba(255,155,82,0.22)' : 'rgba(95,30,5,0.22)';
    cg.fillStyle = shade;
    cg.beginPath();
    cg.arc(px, py, r, 0, Math.PI * 2);
    cg.fill();

    bg.fillStyle = rnd() > 0.5 ? '#a8a8a8' : '#585858';
    bg.fillRect(px, py, 1.4, 1.4);
  }

  // Deep recessed regulation black rubber seam channels (equator, meridian & curved side ribs)
  const drawSeams = (ctx: CanvasRenderingContext2D, color: string, lineW: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';

    // Horizontal equator seam
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    // Two vertical meridian seams (0.25 and 0.75 longitude)
    [w * 0.25, w * 0.75].forEach((mx) => {
      ctx.beginPath();
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, h);
      ctx.stroke();
    });

    // Classic curved basketball side rib channels (elliptical arcs on each hemisphere)
    for (let cx = 0; cx <= w; cx += w * 0.5) {
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.5, w * 0.145, h * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  drawSeams(cg, '#161616', 5.5);
  drawSeams(bg, '#1a1a1a', 7.5);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap };
}

/** Generates realistic woven white nylon diamond-mesh net texture with crisp alpha cutout. */
function createBasketballNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);

  g.strokeStyle = '#f8fafc';
  g.lineWidth = 7;
  g.lineCap = 'round';

  const cols = 6;
  const rows = 5;
  const stepX = 256 / cols;
  const stepY = 256 / rows;

  // Crisscrossing woven nylon diamond ropes
  for (let r = 0; r < rows; r++) {
    const y0 = r * stepY;
    const y1 = (r + 1) * stepY;
    for (let col = -1; col <= cols; col++) {
      const x0 = col * stepX;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + stepX * 0.5, y1);
      g.moveTo(x0 + stepX, y0);
      g.lineTo(x0 + stepX * 0.5, y1);
      g.stroke();

      // Subtle knot highlights at intersections
      g.fillStyle = '#e2e8f0';
      g.beginPath();
      g.arc(x0 + stepX * 0.5, y1, 4.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Top loop attachment band
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Stage 5: Playable 3D Physics Basketball Court built on `cannon-es` (60Hz fixed timestep + interpolation).
 * - Automatically sleeps when player is > 30m away from the Sports Hall court to save 100% CPU.
 * - Full physics colliders: floor, backboards, 14-sphere ring per rim (28 spheres), walls & posts.
 * - Realistic pickup, dribble (Q), hold-to-charge & release shooting with natural backspin,
 *   animated swaying nylon nets (frozen on Low), top-to-bottom 2/3-point score trigger & auto-reset.
 */
export function buildBasketballPhysics(
  initialQuality: QualityPreset,
  audio?: BasketballAudioCallbacks,
): BasketballCourtHandle {
  const group = new THREE.Group();
  group.name = 'stage5_basketball_physics';
  const disposables: Array<{ dispose: () => void }> = [];

  let quality: QualityPreset = initialQuality;

  // --- 1. Visual Hoops (Orange Steel Rims, Neck Braces & Animated Knitted Nylon Nets) ---
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.3,
    metalness: 0.55,
    envMapIntensity: 1.15,
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.4,
    metalness: 0.65,
  });
  const netTex = createBasketballNetTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.02,
  });

  const rimGeo = new THREE.TorusGeometry(RIM_RADIUS, 0.014, 10, 28);
  rimGeo.rotateX(Math.PI * 0.5);
  const neckGeo = new THREE.BoxGeometry(0.11, 0.045, 0.14);
  const plateGeo = new THREE.BoxGeometry(0.16, 0.13, 0.02);

  disposables.push(rimMat, bracketMat, netTex, netMat, rimGeo, neckGeo, plateGeo);

  interface AnimatedNet {
    geo: THREE.CylinderGeometry;
    basePos: Float32Array;
    swishTime: number;
    swishIntensity: number;
    hoopIdx: number;
  }

  const nets: AnimatedNet[] = [];

  HOOPS.forEach((h, idx) => {
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.set(h.x, h.y, h.z);
    rimMesh.castShadow = true;
    group.add(rimMesh);

    // Steel rim attachment bracket & mounting plate bolted to backboard
    const neck = new THREE.Mesh(neckGeo, bracketMat);
    neck.position.set(h.x, h.y - 0.015, h.z - h.faceDir * (RIM_RADIUS + 0.04));
    group.add(neck);

    const plate = new THREE.Mesh(plateGeo, bracketMat);
    plate.position.set(h.x, h.y - 0.02, h.boardZ + h.faceDir * 0.035);
    group.add(plate);

    // Knitted tapered white nylon net hanging cleanly beneath the orange rim
    const netGeo = new THREE.CylinderGeometry(RIM_RADIUS - 0.008, 0.125, 0.44, 18, 7, true);
    const basePos = new Float32Array((netGeo.attributes.position as THREE.BufferAttribute).array);
    disposables.push(netGeo);

    const netMesh = new THREE.Mesh(netGeo, netMat);
    netMesh.position.set(h.x, h.y - 0.225, h.z);
    group.add(netMesh);

    nets.push({
      geo: netGeo,
      basePos,
      swishTime: 0,
      swishIntensity: 0,
      hoopIdx: idx,
    });
  });

  // --- 2. High-Detail Procedural Pebble-Grain Basketball Mesh ---
  const ballTex = createBasketballTextures();
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex.map,
    bumpMap: ballTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.03,
    envMapIntensity: 0.75,
  });
  const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 22);
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.castShadow = true;
  ballMesh.receiveShadow = true;
  group.add(ballMesh);
  disposables.push(ballTex.map, ballTex.bumpMap, ballMat, ballGeo);

  // Subtle floor drop-shadow disc under the ball (helps depth perception even on Low quality when shadows are off!)
  const shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.12, 20);
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x090d16,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
  ballShadow.position.set(COURT_CX, COURT_FLOOR_Y + 0.006, -8.5);
  ballShadow.renderOrder = 4;
  group.add(ballShadow);
  disposables.push(shadowGeo, shadowMat);

  // --- 3. Cannon-es 60Hz Fixed-Timestep Physics World (Sports Hall Zone ONLY) ---
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.81, 0),
    allowSleep: true,
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  (world.solver as CANNON.GSSolver).iterations = 10;

  const ballPhysMat = new CANNON.Material('basketball');
  const floorPhysMat = new CANNON.Material('courtFloor');
  const boardPhysMat = new CANNON.Material('backboard');
  const rimPhysMat = new CANNON.Material('rim');
  const wallPhysMat = new CANNON.Material('gymWall');

  world.addContactMaterial(
    new CANNON.ContactMaterial(ballPhysMat, floorPhysMat, {
      restitution: 0.76,
      friction: 0.45,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(ballPhysMat, boardPhysMat, {
      restitution: 0.64,
      friction: 0.35,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(ballPhysMat, rimPhysMat, {
      restitution: 0.56,
      friction: 0.28,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(ballPhysMat, wallPhysMat, {
      restitution: 0.58,
      friction: 0.42,
    }),
  );

  // Helper to add static box collider to physics world
  const addStaticBox = (
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    mat: CANNON.Material,
  ): CANNON.Body => {
    const body = new CANNON.Body({
      mass: 0,
      material: mat,
      shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
      position: new CANNON.Vec3(cx, cy, cz),
    });
    world.addBody(body);
    return body;
  };

  // Sports Hall Floor (top surface exact COURT_FLOOR_Y = 0.768)
  addStaticBox(54.0, COURT_FLOOR_Y - 0.5, -12.0, 18.0, 0.5, 26.0, floorPhysMat);
  // Sports Hall Ceiling (y = 8.4)
  addStaticBox(54.0, 8.9, -12.0, 18.0, 0.5, 26.0, wallPhysMat);
  // Sports Hall Perimeter Walls (East, West, North, South)
  addStaticBox(66.15, 4.5, -12.0, 0.45, 4.5, 26.0, wallPhysMat); // East wall (inner face 65.7)
  addStaticBox(50.0, 4.5, -12.0, 0.45, 4.5, 26.0, wallPhysMat);  // West court side boundary (keeps ball in court hall)
  addStaticBox(58.0, 4.5, -32.15, 10.0, 4.5, 0.45, wallPhysMat); // North wall (inner face -31.7)
  addStaticBox(58.0, 4.5, 9.15, 10.0, 4.5, 0.45, wallPhysMat);   // South wall (inner face 8.7)

  // Both Regulation Backboards + 14-Sphere Ring Rim Colliders (28 spheres total, ZERO tunneling!)
  HOOPS.forEach((h) => {
    // Exact backboard collider (1.84m W x 1.06m H x 0.06m D)
    addStaticBox(h.x, L1 + 3.33, h.boardZ, 0.92, 0.53, 0.035, boardPhysMat);
    // Rim attachment bracket collider
    addStaticBox(h.x, h.y - 0.015, h.z - h.faceDir * (RIM_RADIUS + 0.045), 0.06, 0.025, 0.07, rimPhysMat);

    // 14 individual spheres evenly spaced along the circular rim ring
    const rimCompound = new CANNON.Body({
      mass: 0,
      material: rimPhysMat,
      position: new CANNON.Vec3(h.x, h.y, h.z),
    });
    const segs = 14;
    const sphereShape = new CANNON.Sphere(0.0165);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      rimCompound.addShape(sphereShape, new CANNON.Vec3(Math.cos(a) * RIM_RADIUS, 0, Math.sin(a) * RIM_RADIUS));
    }
    world.addBody(rimCompound);
  });

  // Dynamic Basketball Rigid Body
  const BALL_HOME = new CANNON.Vec3(COURT_CX, COURT_FLOOR_Y + BALL_RADIUS + 0.02, -8.4);
  const ballBody = new CANNON.Body({
    mass: BALL_MASS,
    material: ballPhysMat,
    shape: new CANNON.Sphere(BALL_RADIUS),
    position: BALL_HOME.clone(),
    linearDamping: 0.06,
    angularDamping: 0.14,
    allowSleep: true,
    sleepSpeedLimit: 0.08,
    sleepTimeLimit: 1.2,
  });
  world.addBody(ballBody);

  // Audio feedback on physics collisions (rate-limited to avoid audio spam)
  let lastSoundTime = 0;
  ballBody.addEventListener('collide', (ev: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
    const now = performance.now();
    if (now - lastSoundTime < 75) return;
    const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
    if (impact < 0.7) return;
    lastSoundTime = now;
    const intensity = clamp(impact / 9.5, 0.12, 1.0);
    const otherMat = ev.body.material?.name;
    if (otherMat === 'rim') {
      audio?.onHit?.(intensity, true);
    } else if (otherMat === 'backboard') {
      audio?.onHit?.(intensity, false);
    } else {
      audio?.onBounce?.(intensity);
    }
  });

  // --- 4. Interpolation, Holding, Dribbling, Charging, Scoring & Reset State ---
  const prevPos = new THREE.Vector3(BALL_HOME.x, BALL_HOME.y, BALL_HOME.z);
  const currPos = prevPos.clone();
  const prevQuat = new THREE.Quaternion();
  const currQuat = new THREE.Quaternion();
  ballMesh.position.copy(currPos);

  let accum = 0;
  let holding = false;
  let charging = false;
  let chargeElapsed = 0;
  let dribblePhase = 0; // 0 = idle in hand, >0..1 = active dribble bounce cycle
  let dribbleSoundPlayed = false;
  let outOfBoundsTimer = 0;
  let score = 0;
  let lastPoints = 0;
  let lastPointsTimer = 0;
  let nearCourt = false;
  let canPickup = false;

  // Shot tracking for accurate 2-pt vs 3-pt top-to-bottom hoop scoring
  const shotOrigin = new THREE.Vector2(COURT_CX, -8.4);
  const hoopPassArmed = [0, 0]; // countdown timer after passing upper rim plane moving downward
  const hoopScoreCooldown = [0, 0];

  // Reusable scratch vectors (zero per-frame GC)
  const _handPos = new THREE.Vector3();
  const _aimDir = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();

  const resetBallToHome = () => {
    holding = false;
    charging = false;
    chargeElapsed = 0;
    dribblePhase = 0;
    outOfBoundsTimer = 0;
    ballBody.type = CANNON.Body.DYNAMIC;
    ballBody.mass = BALL_MASS;
    ballBody.updateMassProperties();
    ballBody.collisionResponse = true;
    ballBody.position.copy(BALL_HOME);
    ballBody.velocity.set(0, 0, 0);
    ballBody.angularVelocity.set(0, 0, 0);
    ballBody.wakeUp();
    prevPos.set(BALL_HOME.x, BALL_HOME.y, BALL_HOME.z);
    currPos.copy(prevPos);
  };

  const togglePickup = (px: number, py: number, pz: number): boolean => {
    if (holding) {
      // Drop ball gently in front of player
      holding = false;
      charging = false;
      chargeElapsed = 0;
      dribblePhase = 0;
      ballBody.type = CANNON.Body.DYNAMIC;
      ballBody.mass = BALL_MASS;
      ballBody.updateMassProperties();
      ballBody.collisionResponse = true;
      ballBody.position.set(currPos.x, Math.max(COURT_FLOOR_Y + BALL_RADIUS + 0.05, currPos.y), currPos.z);
      ballBody.velocity.set(0, -0.4, 0);
      ballBody.angularVelocity.set(0, 0, 0);
      ballBody.wakeUp();
      prevPos.copy(currPos);
      return true;
    }

    const dist = Math.hypot(currPos.x - px, currPos.z - pz);
    const dy = Math.abs(currPos.y - (py + 0.85));
    if (dist < 2.6 && dy < 1.9) {
      holding = true;
      charging = false;
      chargeElapsed = 0;
      dribblePhase = 0;
      outOfBoundsTimer = 0;
      ballBody.type = CANNON.Body.KINEMATIC;
      ballBody.velocity.set(0, 0, 0);
      ballBody.angularVelocity.set(0, 0, 0);
      ballBody.collisionResponse = false;
      hoopPassArmed[0] = 0;
      hoopPassArmed[1] = 0;
      return true;
    }
    return false;
  };

  const startCharge = (): boolean => {
    if (!holding) return false;
    charging = true;
    chargeElapsed = 0;
    dribblePhase = 0;
    return true;
  };

  const cancelCharge = (): void => {
    charging = false;
    chargeElapsed = 0;
  };

  const releaseShot = (px: number, pz: number, camera: THREE.PerspectiveCamera): boolean => {
    if (!holding || !charging) {
      charging = false;
      chargeElapsed = 0;
      return false;
    }

    const chargeRatio = clamp((chargeElapsed - MIN_CHARGE_SEC) / (MAX_CHARGE_SEC - MIN_CHARGE_SEC), 0, 1);
    charging = false;
    chargeElapsed = 0;
    holding = false;
    dribblePhase = 0;
    shotOrigin.set(px, pz);

    // Compute exact forward aim direction from camera + subtle natural basketball release loft
    camera.updateMatrixWorld();
    camera.getWorldDirection(_aimDir).normalize();
    _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();

    // Release ball cleanly in front of camera right hand
    const spawnPos = _handPos.set(0.18, -0.05, -0.48).applyMatrix4(camera.matrixWorld);
    const launchSpeed = 5.4 + chargeRatio * 7.6; // 5.4 m/s (layup) -> 13.0 m/s (deep 3-pt shot)

    // Add realistic natural upward basketball arc boost so aiming at the hoop/backboard arcs smoothly
    const loftDir = _aimDir.clone();
    loftDir.y = clamp(loftDir.y + 0.28, -0.25, 0.92);
    loftDir.normalize();

    ballBody.type = CANNON.Body.DYNAMIC;
    ballBody.mass = BALL_MASS;
    ballBody.updateMassProperties();
    ballBody.collisionResponse = true;
    ballBody.position.set(spawnPos.x, Math.max(COURT_FLOOR_Y + BALL_RADIUS + 0.1, spawnPos.y), spawnPos.z);
    ballBody.velocity.set(loftDir.x * launchSpeed, loftDir.y * launchSpeed, loftDir.z * launchSpeed);

    // Classic shooter's backspin around camera right axis (helps soft backboard/rim roll!)
    const spinSpeed = 7.5 + chargeRatio * 6.5;
    ballBody.angularVelocity.set(-_camRight.x * spinSpeed, -_camRight.y * spinSpeed, -_camRight.z * spinSpeed);
    ballBody.wakeUp();

    prevPos.set(ballBody.position.x, ballBody.position.y, ballBody.position.z);
    currPos.copy(prevPos);
    audio?.onBounce?.(0.28 + chargeRatio * 0.25);
    return true;
  };

  const dribble = (): boolean => {
    if (!holding || charging || dribblePhase > 0.01) return false;
    dribblePhase = 0.001;
    dribbleSoundPlayed = false;
    return true;
  };

  const update = (
    dt: number,
    px: number,
    py: number,
    pz: number,
    camera: THREE.PerspectiveCamera,
    fly: boolean,
    busy: boolean,
  ): void => {
    const distToCourt = Math.hypot(px - COURT_CX, pz - COURT_CZ);
    nearCourt = distToCourt < 22 && Math.abs(py - L1) < 3.5;

    if (lastPointsTimer > 0) {
      lastPointsTimer = Math.max(0, lastPointsTimer - dt);
      if (lastPointsTimer === 0) lastPoints = 0;
    }

    // Drop held ball cleanly if player enters fly mode or leaves sports hall
    if (holding && (fly || busy || distToCourt > 28)) {
      togglePickup(px, py, pz);
    }

    // 1. Sleep entire physics world when player is > 30m from the basketball court (0 CPU overhead!)
    if (distToCourt > 30 && !holding) {
      canPickup = false;
      return;
    }

    if (holding) {
      canPickup = false;
      if (charging) {
        chargeElapsed = Math.min(MAX_CHARGE_SEC + 0.15, chargeElapsed + dt);
      }

      // Compute first-person right-hand ball pose in world space (lifts smoothly while charging, bounces when dribbling!)
      camera.updateMatrixWorld();
      const chargeNorm = charging ? clamp(chargeElapsed / MAX_CHARGE_SEC, 0, 1) : 0;

      let localX = 0.28 - chargeNorm * 0.1;
      let localY = -0.22 + chargeNorm * 0.19;
      let localZ = -0.52 + chargeNorm * 0.08;

      if (dribblePhase > 0) {
        dribblePhase += dt * 2.55;
        if (dribblePhase >= 1) {
          dribblePhase = 0;
        } else {
          // Sharp realistic downward bounce to court floor and snappy rebound into palm
          const b = Math.sin(dribblePhase * Math.PI);
          localY -= b * 0.88;
          localX += b * 0.05;
          if (!dribbleSoundPlayed && dribblePhase >= 0.48) {
            dribbleSoundPlayed = true;
            audio?.onBounce?.(0.62);
          }
        }
      }

      _handPos.set(localX, localY, localZ).applyMatrix4(camera.matrixWorld);
      // Never clip held ball below court floor during dribble
      _handPos.y = Math.max(COURT_FLOOR_Y + BALL_RADIUS, _handPos.y);

      ballMesh.position.copy(_handPos);
      // Gentle wrist spin while dribbling or holding
      if (dribblePhase > 0) {
        ballMesh.rotation.x += dt * 9.5;
      } else {
        ballMesh.rotation.y += dt * (charging ? 1.8 : 0.35);
      }

      currPos.copy(_handPos);
      prevPos.copy(_handPos);
      ballBody.position.set(_handPos.x, _handPos.y, _handPos.z);
    } else {
      // 2. Fixed 60Hz Physics Step with Smooth Frame Interpolation
      accum = Math.min(accum + dt, 0.1);
      while (accum >= FIXED_DT) {
        prevPos.set(ballBody.position.x, ballBody.position.y, ballBody.position.z);
        prevQuat.set(ballBody.quaternion.x, ballBody.quaternion.y, ballBody.quaternion.z, ballBody.quaternion.w);
        world.step(FIXED_DT);
        currPos.set(ballBody.position.x, ballBody.position.y, ballBody.position.z);
        currQuat.set(ballBody.quaternion.x, ballBody.quaternion.y, ballBody.quaternion.z, ballBody.quaternion.w);
        accum -= FIXED_DT;

        // Top-to-bottom hoop score trigger check inside fixed physics step (never misses fast swishes!)
        for (let i = 0; i < HOOPS.length; i++) {
          if (hoopScoreCooldown[i] > 0) hoopScoreCooldown[i] = Math.max(0, hoopScoreCooldown[i] - FIXED_DT);
          if (hoopPassArmed[i] > 0) hoopPassArmed[i] = Math.max(0, hoopPassArmed[i] - FIXED_DT);

          const h = HOOPS[i];
          const dx = ballBody.position.x - h.x;
          const dz = ballBody.position.z - h.z;
          const horiz = Math.hypot(dx, dz);
          const by = ballBody.position.y;
          const vy = ballBody.velocity.y;

          // Step A: Ball enters upper hoop cylinder moving downward
          if (horiz < RIM_RADIUS * 0.94 && by >= h.y - 0.02 && by <= h.y + 0.34 && vy < -0.15) {
            hoopPassArmed[i] = 0.85;
          }
          // Step B: Armed ball exits below the rim inside net cylinder -> SCORE!
          if (hoopPassArmed[i] > 0 && hoopScoreCooldown[i] <= 0 && horiz < RIM_RADIUS * 1.15 && by < h.y - 0.11 && vy < 0) {
            hoopPassArmed[i] = 0;
            hoopScoreCooldown[i] = 1.6;
            const shotDist = Math.hypot(shotOrigin.x - h.x, shotOrigin.y - h.z);
            const pts: 2 | 3 = shotDist >= 6.75 ? 3 : 2;
            score += pts;
            lastPoints = pts;
            lastPointsTimer = 1.8;
            nets[i].swishTime = 1.0;
            nets[i].swishIntensity = 1.0;
            // Gentle nylon net drag slowing the ball slightly as it drops through
            ballBody.velocity.x *= 0.48;
            ballBody.velocity.z *= 0.48;
            ballBody.velocity.y *= 0.74;
            audio?.onSwish?.(pts);
          }
        }
      }

      const alpha = accum / FIXED_DT;
      ballMesh.position.lerpVectors(prevPos, currPos, alpha);
      _tmpQuat.copy(prevQuat).slerp(currQuat, alpha);
      ballMesh.quaternion.copy(_tmpQuat);

      // Check pickup proximity
      const pDist = Math.hypot(ballMesh.position.x - px, ballMesh.position.z - pz);
      const pDy = Math.abs(ballMesh.position.y - (py + 0.85));
      canPickup = !fly && !busy && pDist < 2.55 && pDy < 1.9;

      // Auto-reset ball to court center if it ever exits the court hall for > 5 seconds
      const oob =
        ballMesh.position.x < 42.0 ||
        ballMesh.position.x > 66.2 ||
        ballMesh.position.z < -32.2 ||
        ballMesh.position.z > 9.2 ||
        ballMesh.position.y < 0.2;
      if (oob) {
        outOfBoundsTimer += dt;
        if (outOfBoundsTimer >= 5.0) {
          resetBallToHome();
        }
      } else {
        outOfBoundsTimer = 0;
      }
    }

    // 3. Update grounded contact shadow disc beneath ball
    const heightAboveFloor = Math.max(0, ballMesh.position.y - COURT_FLOOR_Y);
    ballShadow.position.set(ballMesh.position.x, COURT_FLOOR_Y + 0.006, ballMesh.position.z);
    const sScale = clamp(1.0 - heightAboveFloor * 0.14, 0.35, 1.05);
    ballShadow.scale.setScalar(sScale);
    shadowMat.opacity = clamp(0.36 - heightAboveFloor * 0.055, 0.06, 0.36);

    // 4. Animate nylon basketball net swish wave when a basket is scored (frozen on Low quality!)
    if (quality !== 'low') {
      for (let i = 0; i < nets.length; i++) {
        const net = nets[i];
        if (net.swishTime <= 0) continue;
        net.swishTime = Math.max(0, net.swishTime - dt * 1.05);
        const amp = net.swishTime * net.swishIntensity;
        const posAttr = net.geo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const base = net.basePos;
        const tWave = (1 - net.swishTime) * 18;
        for (let v = 0; v < arr.length; v += 3) {
          const bx = base[v];
          const by = base[v + 1];
          const bz = base[v + 2];
          // Top of net (by = +0.22) stays anchored to rim; lower net billows & swishes!
          const drop = clamp((0.22 - by) / 0.44, 0, 1);
          const radialFlare = 1 + Math.sin(tWave - drop * 3.8) * 0.26 * drop * amp;
          const swayX = Math.sin(tWave * 0.85) * 0.045 * drop * drop * amp;
          const liftY = Math.max(0, Math.sin(tWave - drop * 2.5)) * 0.05 * drop * amp;
          arr[v] = bx * radialFlare + swayX;
          arr[v + 1] = by + liftY;
          arr[v + 2] = bz * radialFlare;
        }
        posAttr.needsUpdate = true;
      }
    }
  };

  return {
    group,
    update,
    togglePickup,
    startCharge,
    releaseShot,
    cancelCharge,
    dribble,
    isHolding: () => holding,
    canPickupBall: () => canPickup,
    getBallPosition: () => ballMesh.position,
    getHudState: () => ({
      nearCourt,
      canPickup,
      holding,
      charge: charging ? clamp((chargeElapsed - MIN_CHARGE_SEC) / (MAX_CHARGE_SEC - MIN_CHARGE_SEC), 0, 1) : 0,
      score,
      lastPoints,
    }),
    setQuality(nextQuality: QualityPreset) {
      quality = nextQuality;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
