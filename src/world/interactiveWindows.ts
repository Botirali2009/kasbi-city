import * as THREE from 'three';
import type { OpenableWindowSpec } from '../engine/geometryBuilder';
import {
  resolveSpatialBucketId,
  type ArchitecturalZone,
  type InteractionRegistry,
} from '../engine/interaction';

export interface InteractiveWindowRuntime {
  spec: OpenableWindowSpec;
  pivot: THREE.Group;
  handleGroup: THREE.Group;
  anchorPos: THREE.Vector3;
  hingePos: THREE.Vector3;
  isOpen: boolean;
  openAmount: number;
  targetOpen: number;
  handleAngle: number;
  width: number;
  maxSwingRad: number;
}

export interface InteractiveWindowsHandle {
  group: THREE.Group;
  windows: InteractiveWindowRuntime[];
  registerInteractions: (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onToggle: (w: InteractiveWindowRuntime, opening: boolean) => void,
  ) => void;
  update: (dt: number, camX: number, camY: number, camZ: number, chunkDistance: number) => void;
  resolveCollisions: (x: number, z: number, py: number, r: number, eyeH: number) => [number, number];
  getOpenWindowExposure: (x: number, y: number, z: number) => number;
  dispose: () => void;
}

function createExtrudedSashFrameGeometry(width: number, height: number): THREE.BufferGeometry {
  const border = 0.056;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(0, height);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(border, border);
  hole.lineTo(width - border, border);
  hole.lineTo(width - border, height - border);
  hole.lineTo(border, height - border);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 1,
  });
  // Center along Z around 0
  geo.translate(0, 0, -0.022);
  return geo;
}

function createExtrudedGasketGeometry(width: number, height: number): THREE.BufferGeometry {
  const outer = 0.058;
  const inner = 0.068;
  const shape = new THREE.Shape();
  shape.moveTo(outer, outer);
  shape.lineTo(width - outer, outer);
  shape.lineTo(width - outer, height - outer);
  shape.lineTo(outer, height - outer);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(inner, inner);
  hole.lineTo(width - inner, inner);
  hole.lineTo(width - inner, height - inner);
  hole.lineTo(inner, height - inner);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.048,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -0.024);
  return geo;
}

function createWindowHandleLeverGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.004, 0.022),
    new THREE.Vector3(0, -0.026, 0.028),
    new THREE.Vector3(0, -0.105, 0.026),
  ]);
  return new THREE.TubeGeometry(curve, 12, 0.0072, 8, false);
}

/**
 * Builds sculpted inward-opening PVC casement window sashes for selected lower bays.
 * Geometries are cached by sash dimensions so all ~40 windows share just 2-3 BufferGeometries.
 */
export function buildInteractiveWindows(
  specs: OpenableWindowSpec[],
  mats: Record<string, THREE.Material>,
): InteractiveWindowsHandle {
  const group = new THREE.Group();
  group.name = 'InteractiveWindows';

  const pvcMat = new THREE.MeshStandardMaterial({
    color: 0xf1f3f5,
    roughness: 0.34,
    metalness: 0.04,
    envMapIntensity: 0.45,
  });
  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x20242a,
    roughness: 0.82,
    metalness: 0.04,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xd4d9df,
    roughness: 0.24,
    metalness: 0.85,
    envMapIntensity: 0.9,
  });

  const sharedGeos: THREE.BufferGeometry[] = [];
  const sashGeoCache = new Map<string, { frame: THREE.BufferGeometry; gasket: THREE.BufferGeometry; glass: THREE.BufferGeometry }>();

  const rosettePlateGeo = new THREE.BoxGeometry(0.026, 0.064, 0.012);
  const handleLeverGeo = createWindowHandleLeverGeometry();
  const hingeBarrelGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.065, 8);
  sharedGeos.push(rosettePlateGeo, handleLeverGeo, hingeBarrelGeo);

  const getSashGeos = (w: number, h: number) => {
    const key = `${w.toFixed(3)}x${h.toFixed(3)}`;
    let cached = sashGeoCache.get(key);
    if (!cached) {
      const frame = createExtrudedSashFrameGeometry(w, h);
      const gasket = createExtrudedGasketGeometry(w, h);
      const glassW = Math.max(0.15, w - 0.128);
      const glassH = Math.max(0.15, h - 0.128);
      const glass = new THREE.BoxGeometry(glassW, glassH, 0.012);
      glass.translate(w * 0.5, h * 0.5, 0);
      sharedGeos.push(frame, gasket, glass);
      cached = { frame, gasket, glass };
      sashGeoCache.set(key, cached);
    }
    return cached;
  };

  const windows: InteractiveWindowRuntime[] = [];

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const width = Math.max(0.35, s.paneB - s.paneA);
    const height = Math.max(0.5, s.y1 - s.y0);
    const geos = getSashGeos(width, height);

    const pivot = new THREE.Group();
    const sashLocal = new THREE.Group();

    const frameMesh = new THREE.Mesh(geos.frame, pvcMat);
    const gasketMesh = new THREE.Mesh(geos.gasket, gasketMat);
    const glassMesh = new THREE.Mesh(geos.glass, mats.glass);
    glassMesh.renderOrder = 5;

    // Hinge hardware along x = 0 of sashLocal
    const hingeTop = new THREE.Mesh(hingeBarrelGeo, handleMat);
    hingeTop.position.set(0.008, height - 0.14, s.inwardDir * 0.024);
    const hingeBot = new THREE.Mesh(hingeBarrelGeo, handleMat);
    hingeBot.position.set(0.008, 0.14, s.inwardDir * 0.024);

    // Espagnolette handle assembly on the latch stile (x = width - 0.028) facing inward
    const handleBase = new THREE.Group();
    const plate = new THREE.Mesh(rosettePlateGeo, handleMat);
    const handleGroup = new THREE.Group();
    const lever = new THREE.Mesh(handleLeverGeo, handleMat);
    handleGroup.add(lever);
    handleGroup.position.set(0, 0.006, 0.006);
    handleBase.add(plate, handleGroup);

    // Sash extends from hinge (0) to (-width) along local -X before rotation,
    // OR we build sash in [0, +width] and rotate sashLocal by PI when ax==='x' (hinge at paneB -> extends to paneA).
    // Even simpler: keep frame/glass in [0, width], mirror X via scale or position offset:
    // Let's position frame/gasket/glass in [-width, 0] via sashLocal.position.x = -width!
    // Wait: if we translate sashLocal.position.x = -width, then hinge is at local (0, y, 0) and tip is at (-width, y, 0)!
    // Then handle is at local (-width + 0.028) and hinges are at local (-0.008).
    // AND when ax === 'z', rotate pivot.rotation.y = +Math.PI * 0.5 so local -X maps to world -Z (from paneB to paneA)!
    // Wait: let's verify rotateY(+PI/2) * (-1, 0, 0) = (0, 0, +1), whereas rotateY(-PI/2) * (-1, 0, 0) = (0, 0, -1)!
    // Let's check: for ax === 'x', hinge at (paneB, y0, c), tip at (paneA, y0, c) => local -X = world -X!
    // For ax === 'z', hinge at (c, y0, paneB), tip at (c, y0, paneA) => local -X must map to world -Z => baseRotY = -Math.PI * 0.5!
    // Let's double-check local +Z under baseRotY = -Math.PI * 0.5:
    // rotateY(-PI/2) * (0, 0, 1) = (-1, 0, 0) (world -X!).
    // So when ax === 'z', local +Z points along world -X! Therefore inward side is local z = -s.inwardDir * ... !
    const localInwardSign = s.ax === 'x' ? s.inwardDir : -s.inwardDir;

    sashLocal.position.set(-width, 0, 0);
    sashLocal.add(frameMesh, gasketMesh, glassMesh);

    hingeTop.position.set(width - 0.008, height - 0.14, localInwardSign * 0.024);
    hingeBot.position.set(width - 0.008, 0.14, localInwardSign * 0.024);
    sashLocal.add(hingeTop, hingeBot);

    handleBase.position.set(0.028, height * 0.44, localInwardSign * 0.026);
    if (localInwardSign < 0) {
      handleBase.rotation.y = Math.PI;
    }
    sashLocal.add(handleBase);

    pivot.add(sashLocal);

    const baseRotY = s.ax === 'x' ? 0 : -Math.PI * 0.5;
    if (s.ax === 'x') {
      pivot.position.set(s.paneB, s.y0, s.c);
    } else {
      pivot.position.set(s.c, s.y0, s.paneB);
    }
    pivot.rotation.y = baseRotY;
    group.add(pivot);

    // Swing sign around Y so tip (-width, 0, 0) swings toward inwardDir:
    // When baseRotY = 0 (ax === 'x'): rotateY(θ) * (-width, 0, 0) has world Z = +width * sin(θ).
    // So if inwardDir = +1 (+Z), swingSign = +1; if inwardDir = -1 (-Z), swingSign = -1.
    // When baseRotY = -PI/2 (ax === 'z'): local -X is world -Z, local +Z is world -X.
    // Rotating by +θ in local space moves local -X toward local +Z (which is world -X!).
    // So if inwardDir = -1 (-X), swingSign = +1; if inwardDir = +1 (+X), swingSign = -1!
    const swingSign = s.ax === 'x' ? s.inwardDir : -s.inwardDir;
    const maxSwingRad = swingSign * 1.32; // ~75 degrees inward casement swing

    const mid = (s.paneA + s.paneB) * 0.5;
    const anchorPos =
      s.ax === 'x'
        ? new THREE.Vector3(mid, s.y0 + height * 0.45, s.c + s.inwardDir * 0.03)
        : new THREE.Vector3(s.c + s.inwardDir * 0.03, s.y0 + height * 0.45, mid);
    const hingePos =
      s.ax === 'x'
        ? new THREE.Vector3(s.paneB, s.y0, s.c)
        : new THREE.Vector3(s.c, s.y0, s.paneB);

    windows.push({
      spec: s,
      pivot,
      handleGroup,
      anchorPos,
      hingePos,
      isOpen: false,
      openAmount: 0,
      targetOpen: 0,
      handleAngle: 0,
      width,
      maxSwingRad,
    });
  }

  const registerInteractions = (
    registry: InteractionRegistry,
    zones: ArchitecturalZone[],
    onToggle: (w: InteractiveWindowRuntime, opening: boolean) => void,
  ) => {
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      const s = w.spec;
      const winNx = s.ax === 'z' ? s.inwardDir : 0;
      const winNz = s.ax === 'x' ? s.inwardDir : 0;
      const bucketId = resolveSpatialBucketId(
        zones,
        w.anchorPos.x + winNx * 0.35,
        w.anchorPos.y,
        w.anchorPos.z + winNz * 0.35,
      );

      const item: import('../engine/interaction').Interactable = {
        id: s.id,
        kind: 'window',
        position: w.anchorPos,
        radius: 1.95,
        icon: w.isOpen ? 'wind' : 'wind-off',
        state: w.isOpen ? 'open' : 'closed',
        action: w.isOpen ? 'Derazani yopish' : 'Derazani ochish',
        label: 'Deraza',
        minDot: 0.72,
        wallMountIgnoreRadius: 0.06,
        facingX: winNx,
        facingZ: winNz,
        canUse: () => true,
        use: () => {
          w.isOpen = !w.isOpen;
          w.targetOpen = w.isOpen ? 1 : 0;
          item.icon = w.isOpen ? 'wind' : 'wind-off';
          item.state = w.isOpen ? 'open' : 'closed';
          item.action = w.isOpen ? 'Derazani yopish' : 'Derazani ochish';
          onToggle(w, w.isOpen);
        },
      };
      registry.register(item, [bucketId]);
    }
  };

  const update = (dt: number, camX: number, camY: number, camZ: number, chunkDistance: number) => {
    const cullR = 26 * chunkDistance;
    const cullRSq = cullR * cullR;
    const step = dt / 0.48; // ~0.48s smooth casement swing

    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      // Smoothly animate sash swing & espagnolette crank handle
      if (Math.abs(w.openAmount - w.targetOpen) > 0.001) {
        if (w.openAmount < w.targetOpen) {
          w.openAmount = Math.min(w.targetOpen, w.openAmount + step);
        } else {
          w.openAmount = Math.max(w.targetOpen, w.openAmount - step);
        }
        const eased = 1 - Math.pow(1 - w.openAmount, 2.2);
        const baseRotY = w.spec.ax === 'x' ? 0 : -Math.PI * 0.5;
        w.pivot.rotation.y = baseRotY + w.maxSwingRad * eased;
      }

      const targetHandle = w.isOpen ? Math.PI * 0.5 : 0;
      if (Math.abs(w.handleAngle - targetHandle) > 0.005) {
        w.handleAngle += (targetHandle - w.handleAngle) * Math.min(1, dt * 16);
        w.handleGroup.rotation.z = w.handleAngle;
      }

      // Distance & vertical floor culling
      const dx = w.anchorPos.x - camX;
      const dy = w.anchorPos.y - camY;
      const dz = w.anchorPos.z - camZ;
      const distSq = dx * dx + dz * dz;
      w.pivot.visible = distSq <= cullRSq && Math.abs(dy) <= 9.5;
    }
  };

  const resolveCollisions = (x: number, z: number, py: number, r: number, eyeH: number): [number, number] => {
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (w.openAmount < 0.14) continue;
      if (py + eyeH < w.spec.y0 - 0.1 || py > w.spec.y1 + 0.15) continue;

      // Local -X tip direction rotated by pivot.rotation.y
      const rot = w.pivot.rotation.y;
      const dirX = -Math.cos(rot);
      const dirZ = Math.sin(rot);
      const hx = w.hingePos.x;
      const hz = w.hingePos.z;
      const minD = r + 0.045;

      for (let s = 1; s <= 4; s++) {
        const t = (s / 4) * w.width;
        const px = hx + dirX * t;
        const pz = hz + dirZ * t;
        const dx = x - px;
        const dz = z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq > 1e-6 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = minD - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        }
      }
    }
    return [x, z];
  };

  const getOpenWindowExposure = (x: number, y: number, z: number): number => {
    let maxExp = 0;
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (w.openAmount < 0.15) continue;
      if (Math.abs(y + 1.2 - w.anchorPos.y) > 2.4) continue;
      const d = Math.hypot(x - w.anchorPos.x, z - w.anchorPos.z);
      if (d < 8.0) {
        const exp = (1 - d / 8.0) * w.openAmount * 0.78;
        if (exp > maxExp) maxExp = exp;
      }
    }
    return maxExp;
  };

  return {
    group,
    windows,
    registerInteractions,
    update,
    resolveCollisions,
    getOpenWindowExposure,
    dispose() {
      for (let i = 0; i < sharedGeos.length; i++) {
        sharedGeos[i].dispose();
      }
      pvcMat.dispose();
      gasketMat.dispose();
      handleMat.dispose();
    },
  };
}
