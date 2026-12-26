import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  CAR_CATALOG,
  DEFAULT_CAR_CONFIG,
  type CarCustomConfig,
  type CarModelId,
  type GarageAtmosphere,
  type GarageCameraPreset,
  type GarageFloor,
  type GarageLighting,
} from './carCatalog';
import {
  applyGlassTintLevel,
  applyHeadlightPreset,
  applyRimFinish,
  buildCarSpoilerGroup,
  overhaulCarMaterials,
} from './carMaterials';

export interface ShowroomCarOption {
  id: CarModelId;
  label: string;
  tag: string;
}

export const SHOWROOM_CARS: ShowroomCarOption[] = [
  { id: 'onix', label: 'Sardor', tag: 'Sedan' },
  { id: 'cobalt', label: 'Qorabek', tag: 'Oilaviy' },
  { id: 'spark', label: 'Oltin', tag: 'Xetchbek' },
  { id: 'damas', label: 'Uchqun', tag: 'Miniven' },
  { id: 'malibu13', label: 'Lochin', tag: 'Klassik' },
  { id: 'malibu19', label: 'Toshkent', tag: 'Premyer' },
];

export const SHOWROOM_PAINTS: Array<{ name: string; hex: number; css: string }> = [
  { name: 'Ko‘k metallik', hex: 0x1e40af, css: '#1e40af' },
  { name: 'Oq marvarid', hex: 0xc8d0da, css: '#d2dae2' },
  { name: 'Qora tun', hex: 0x161a20, css: '#161a20' },
  { name: 'Qizil yoqut', hex: 0x9f1239, css: '#9f1239' },
  { name: 'Kumush metallik', hex: 0x8d97a4, css: '#8d97a4' },
  { name: 'Zumrad yashil', hex: 0x0f766e, css: '#0f766e' },
  { name: 'Sariq oltin', hex: 0xb45309, css: '#d97706' },
  { name: 'Grafit kulrang', hex: 0x334155, css: '#334155' },
];

export interface GarageEnvironmentState {
  atmosphere: GarageAtmosphere;
  floor: GarageFloor;
  lighting: GarageLighting;
}

export const DEFAULT_GARAGE_ENV: GarageEnvironmentState = {
  atmosphere: 'night',
  floor: 'concrete',
  lighting: 'standard',
};

export interface ShowroomHandle {
  group: THREE.Group;
  setCar: (modelId: CarModelId, colorHex: number) => void;
  setPaint: (colorHex: number) => void;
  setTint: (tinted: boolean) => void;
  setConfig: (config: CarCustomConfig) => void;
  setCameraPreset: (preset: GarageCameraPreset) => void;
  setCameraHeight: (heightNorm: number) => void;
  setEnvironment: (env: GarageEnvironmentState) => void;
  addDragYaw: (deltaRad: number) => void;
  addDragPitch: (deltaNorm: number) => void;
  update: (dt: number, camera: THREE.PerspectiveCamera) => void;
  dispose: () => void;
}

interface CachedModel {
  container: THREE.Group;
  spoilerSlot: THREE.Group;
  paintMats: THREE.MeshStandardMaterial[];
  glassMats: THREE.MeshStandardMaterial[];
  headMats: THREE.MeshStandardMaterial[];
  rimMats: THREE.MeshStandardMaterial[];
  activeSpoilerStyle: CarCustomConfig['spoilerStyle'];
}

function makeConcreteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f2530';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = ((i * 197) + Math.floor(i / 512) * 31) % 512;
    const v = 24 + (i % 18);
    ctx.fillStyle = `rgba(${v + 12},${v + 16},${v + 24},0.18)`;
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cbd2dc';
  ctx.fillRect(0, 0, 512, 512);
  for (let v = 0; v < 22; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(100,116,139,0.22)' : 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1.5 + (v % 4);
    ctx.beginPath();
    let y = (v * 29) % 512;
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      y += Math.sin((x + v * 41) * 0.025) * 11;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(71,85,105,0.18)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 256) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Full 3D Studio Showroom / Garage stage with:
 * - Graduated tint, headlight color, rim finish, and fitted rear lip / GT wing spoiler
 * - Smooth damped camera presets (orbit, front, rear, left, right, top, interior cabin) + height preservation
 * - Selectable atmosphere (day, night, rain with falling streaks), floor material, and lighting moods
 */
/** World offset of the garage stage (below every playable map). */
export const SHOWROOM_STAGE_OFFSET = new THREE.Vector3(0, -900, 0);

export function buildShowroomStage(): ShowroomHandle {
  const group = new THREE.Group();
  group.name = 'showroom_garage_stage';
  group.visible = false;
  // Keep the stage far below the playable maps so it can never show up inside
  // the school hall if a visibility toggle is missed.
  group.position.copy(SHOWROOM_STAGE_OFFSET);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const concreteTex = makeConcreteTexture();
  const marbleTex = makeMarbleTexture();
  texs.push(concreteTex, marbleTex);

  // Studio backdrop dome
  const domeGeo = new THREE.SphereGeometry(30, 48, 24);
  // Vertical studio gradient: a soft bright band at the horizon fading into a dark ceiling, so the
  // garage reads as a lit room instead of an empty black void.
  const domeTex = (() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#2b2f36');
    g.addColorStop(0.32, '#5d636c');
    g.addColorStop(0.47, '#ffffff');
    g.addColorStop(0.52, '#d9dde2');
    g.addColorStop(1.0, '#4a4f57');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  texs.push(domeTex);
  const domeMat = new THREE.MeshBasicMaterial({ color: 0x46546a, map: domeTex, side: THREE.BackSide, fog: false });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  group.add(dome);
  geos.push(domeGeo);
  mats.push(domeMat);

  // Floor plane (switches cleanly between concrete, marble, and dark mirror)
  const floorGeo = new THREE.CircleGeometry(24, 56);
  floorGeo.rotateX(-Math.PI * 0.5);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: concreteTex,
    roughness: 0.52,
    metalness: 0.28,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  group.add(floor);
  geos.push(floorGeo);
  mats.push(floorMat);

  // Turntable circular platform + subtle glowing outer trim ring
  const padGeo = new THREE.CylinderGeometry(3.48, 3.68, 0.14, 56);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x1d2432,
    roughness: 0.36,
    metalness: 0.52,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.07;
  pad.receiveShadow = true;
  group.add(pad);
  geos.push(padGeo);
  mats.push(padMat);

  const ringGeo = new THREE.RingGeometry(3.46, 3.57, 64);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.145;
  group.add(ring);
  geos.push(ringGeo);
  mats.push(ringMat);

  // Subtle overhead studio light strip bars for realistic automotive reflections
  const stripGeo = new THREE.BoxGeometry(5.2, 0.08, 0.36);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.85 });
  geos.push(stripGeo);
  mats.push(stripMat);
  const stripGroup = new THREE.Group();
  for (const z of [-2.4, 0, 2.4]) {
    const bar = new THREE.Mesh(stripGeo, stripMat);
    bar.position.set(0, 5.8, z);
    stripGroup.add(bar);
  }
  group.add(stripGroup);

  // Rain streaks particle system (shown only in 'rain' atmosphere)
  const rainCount = 420;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 18;
    const ry = Math.random() * 8.5;
    const rz = (Math.random() - 0.5) * 18;
    const idx = i * 6;
    rainPositions[idx] = rx;
    rainPositions[idx + 1] = ry;
    rainPositions[idx + 2] = rz;
    rainPositions[idx + 3] = rx;
    rainPositions[idx + 4] = ry - 0.38;
    rainPositions[idx + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.34,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  group.add(rainLines);
  geos.push(rainGeo);
  mats.push(rainMat);

  // Balanced 3-point studio lighting
  const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.65);
  keyLight.position.set(5.5, 6.8, 5.2);
  const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
  rimLight.position.set(-5.8, 3.6, -5.0);
  const fillLight = new THREE.HemisphereLight(0xcbd5e1, 0x181f2c, 0.72);
  const cabinLight = new THREE.PointLight(0xe2e8f0, 0.0, 5.5);
  cabinLight.position.set(0, 1.35, 0.2);
  group.add(keyLight, rimLight, fillLight, cabinLight);
  // Directional light targets must live in the group, or they aim at world origin.
  group.add(keyLight.target, rimLight.target);

  // Turntable pivot holding the active showcase car (+Z forward)
  const turntable = new THREE.Group();
  turntable.position.y = 0.14;
  group.add(turntable);

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const cache = new Map<CarModelId, CachedModel>();
  const loading = new Set<CarModelId>();

  let activeModelId: CarModelId = 'onix';
  let activeColorHex = SHOWROOM_PAINTS[0].hex;
  let activeConfig: CarCustomConfig = { ...DEFAULT_CAR_CONFIG };
  let activeEnv: GarageEnvironmentState = { ...DEFAULT_GARAGE_ENV };
  let activePreset: GarageCameraPreset = 'orbit';
  let heightNorm = 0.34; // 0..1 user-controlled camera elevation preserved across presets
  let disposed = false;
  let autoSpin = true;
  let dragCooldown = 0;
  let yawAngle = 0.55;
  let interiorLookYaw = 0;

  const camPosNow = new THREE.Vector3(0.0, 1.9, 6.25);
  const camLookNow = new THREE.Vector3(0, 0.85, 0);
  const camPosGoal = new THREE.Vector3(0.0, 1.9, 6.25);
  const camLookGoal = new THREE.Vector3(0, 0.85, 0);
  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();

  const applyEnvironmentNow = () => {
    const { atmosphere, floor: fl, lighting } = activeEnv;

    // 1) Sky dome + rain visibility + atmosphere base lighting
    if (atmosphere === 'day') {
      domeMat.color.setHex(0xdbe4ee);
      rainLines.visible = false;
      padMat.color.setHex(0xd1d8e0);
      padMat.roughness = 0.44;
      keyLight.intensity = 1.95;
      rimLight.intensity = 0.95;
      fillLight.color.setHex(0xf1f5f9);
      fillLight.groundColor.setHex(0x64748b);
      fillLight.intensity = 1.05;
    } else if (atmosphere === 'rain') {
      domeMat.color.setHex(0x23344a);
      rainLines.visible = true;
      padMat.color.setHex(0x161d29);
      padMat.roughness = 0.14;
      keyLight.intensity = 1.35;
      rimLight.intensity = 1.45;
      fillLight.color.setHex(0x7aa2c4);
      fillLight.groundColor.setHex(0x0f172a);
      fillLight.intensity = 0.62;
    } else {
      domeMat.color.setHex(0x46546a);
      rainLines.visible = false;
      padMat.color.setHex(0x1d2432);
      padMat.roughness = 0.34;
      keyLight.intensity = 1.65;
      rimLight.intensity = 1.25;
      fillLight.color.setHex(0xcbd5e1);
      fillLight.groundColor.setHex(0x181f2c);
      fillLight.intensity = 0.72;
    }

    // 2) Floor material
    if (fl === 'marble') {
      floorMat.map = marbleTex;
      floorMat.color.setHex(atmosphere === 'day' ? 0xf1f5f9 : 0x8e99a8);
      floorMat.roughness = atmosphere === 'rain' ? 0.08 : 0.22;
      floorMat.metalness = 0.25;
    } else if (fl === 'mirror') {
      floorMat.map = null;
      floorMat.color.setHex(atmosphere === 'day' ? 0x1e2530 : 0x090d14);
      floorMat.roughness = 0.06;
      floorMat.metalness = 0.88;
    } else {
      floorMat.map = concreteTex;
      floorMat.color.setHex(atmosphere === 'day' ? 0x9aa6b5 : 0xffffff);
      floorMat.roughness = atmosphere === 'rain' ? 0.16 : 0.56;
      floorMat.metalness = atmosphere === 'rain' ? 0.52 : 0.24;
    }
    floorMat.needsUpdate = true;

    // 3) Studio lighting preset tint
    if (lighting === 'warm') {
      keyLight.color.setHex(0xffd6a5);
      rimLight.color.setHex(0xfdba74);
      ringMat.color.setHex(0xf59e0b);
      stripMat.color.setHex(0xfef3c7);
    } else if (lighting === 'cool') {
      keyLight.color.setHex(0xdbeafe);
      rimLight.color.setHex(0x38bdf8);
      ringMat.color.setHex(0x06b6d4);
      stripMat.color.setHex(0xbae6fd);
    } else {
      keyLight.color.setHex(0xfff5e6);
      rimLight.color.setHex(0x93c5fd);
      ringMat.color.setHex(0x38bdf8);
      stripMat.color.setHex(0xdbeafe);
    }

    // Brighten headlight glow subtly in night / rain atmospheres
    const headBoost = atmosphere === 'day' ? 0.22 : 1.05;
    cache.forEach((entry) => applyHeadlightPreset(entry.headMats, activeConfig.headlightPreset, headBoost));
  };

  const applyPaintTo = (entry: CachedModel, colorHex: number) => {
    const isLight = colorHex === 0xc8d0da || colorHex === 0x8d97a4;
    entry.paintMats.forEach((m) => {
      m.color.setHex(colorHex);
      m.roughness = isLight ? 0.28 : 0.23;
      m.metalness = isLight ? 0.22 : 0.42;
      m.needsUpdate = true;
    });
  };

  const applyConfigTo = (entry: CachedModel, modelId: CarModelId, cfg: CarCustomConfig) => {
    const headBoost = activeEnv.atmosphere === 'day' ? 0.22 : 1.05;
    applyGlassTintLevel(entry.glassMats, cfg.tintLevel);
    applyHeadlightPreset(entry.headMats, cfg.headlightPreset, headBoost);
    applyRimFinish(entry.rimMats, cfg.rimFinish);
    if (entry.activeSpoilerStyle !== cfg.spoilerStyle) {
      entry.activeSpoilerStyle = cfg.spoilerStyle;
      while (entry.spoilerSlot.children.length > 0) {
        entry.spoilerSlot.remove(entry.spoilerSlot.children[0]);
      }
      const spoiler = buildCarSpoilerGroup(CAR_CATALOG[modelId], cfg.spoilerStyle, geos, mats);
      if (spoiler) entry.spoilerSlot.add(spoiler);
    }
  };

  const loadModel = (modelId: CarModelId, onReady?: () => void) => {
    if (cache.has(modelId) || loading.has(modelId)) {
      onReady?.();
      return;
    }
    loading.add(modelId);
    const spec = CAR_CATALOG[modelId];

    loader.load(
      spec.url,
      (gltf) => {
        loading.delete(modelId);
        if (disposed) return;
        const base = gltf.scene;
        base.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const longAxis = Math.max(size.x, size.z);
        const scale = longAxis > 0.001 ? spec.defaultLength / longAxis : 1;

        base.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            if (obj.geometry) geos.push(obj.geometry);
            const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of arr) {
              if (m) mats.push(m);
            }
          }
        });

        const applied = overhaulCarMaterials(base, modelId, activeColorHex, {
          tintLevel: activeConfig.tintLevel,
          headlightPreset: activeConfig.headlightPreset,
          rimFinish: activeConfig.rimFinish,
          castShadow: false,
        });
        mats.push(...applied.createdMats);

        const container = new THREE.Group();
        const bodyWrapper = new THREE.Group();
        base.scale.setScalar(scale);
        base.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        bodyWrapper.rotation.y = spec.forwardZRotY;
        bodyWrapper.add(base);
        container.add(bodyWrapper);

        const spoilerSlot = new THREE.Group();
        container.add(spoilerSlot);
        container.visible = activeModelId === modelId;
        turntable.add(container);

        const entry: CachedModel = {
          container,
          spoilerSlot,
          paintMats: applied.paintMats,
          glassMats: applied.glassMats,
          headMats: applied.headMats,
          rimMats: applied.rimMats,
          activeSpoilerStyle: 'none',
        };
        cache.set(modelId, entry);
        applyPaintTo(entry, activeColorHex);
        applyConfigTo(entry, modelId, activeConfig);
        onReady?.();
      },
      undefined,
      () => {
        loading.delete(modelId);
        onReady?.();
      },
    );
  };

  const syncVisible = () => {
    cache.forEach((entry, id) => {
      entry.container.visible = id === activeModelId;
      if (id === activeModelId) {
        applyPaintTo(entry, activeColorHex);
        applyConfigTo(entry, id, activeConfig);
      }
    });
  };

  const setCar = (modelId: CarModelId, colorHex: number) => {
    activeModelId = modelId;
    activeColorHex = colorHex;
    syncVisible();
    loadModel(modelId);
  };

  const setPaint = (colorHex: number) => {
    activeColorHex = colorHex;
    const entry = cache.get(activeModelId);
    if (entry) applyPaintTo(entry, colorHex);
  };

  const setTint = (tinted: boolean) => {
    activeConfig = { ...activeConfig, tintLevel: tinted ? 95 : 0 };
    cache.forEach((entry, id) => applyConfigTo(entry, id, activeConfig));
  };

  const setConfig = (config: CarCustomConfig) => {
    activeConfig = { ...config };
    cache.forEach((entry, id) => applyConfigTo(entry, id, activeConfig));
  };

  const setCameraPreset = (preset: GarageCameraPreset) => {
    activePreset = preset;
    if (preset === 'orbit') {
      autoSpin = true;
    } else {
      autoSpin = false;
      if (preset === 'front') yawAngle = 0;
      else if (preset === 'rear') yawAngle = Math.PI;
      else if (preset === 'right') yawAngle = -Math.PI * 0.5;
      else if (preset === 'left') yawAngle = Math.PI * 0.5;
      else if (preset === 'interior') {
        yawAngle = 0.25;
        interiorLookYaw = 0;
      }
    }
  };

  const setCameraHeight = (nextNorm: number) => {
    heightNorm = Math.max(0.08, Math.min(1.0, nextNorm));
  };

  const setEnvironment = (env: GarageEnvironmentState) => {
    activeEnv = { ...env };
    applyEnvironmentNow();
  };

  const addDragYaw = (deltaRad: number) => {
    if (activePreset === 'interior') {
      interiorLookYaw = Math.max(-0.95, Math.min(0.95, interiorLookYaw + deltaRad * 0.7));
      return;
    }
    yawAngle += deltaRad;
    autoSpin = false;
    dragCooldown = 2.5;
  };

  const addDragPitch = (deltaNorm: number) => {
    if (activePreset === 'interior') return;
    heightNorm = Math.max(0.08, Math.min(1.0, heightNorm + deltaNorm));
  };

  const update = (dt: number, camera: THREE.PerspectiveCamera) => {
    if (!group.visible) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));

    if (activePreset === 'orbit') {
      if (dragCooldown > 0) {
        dragCooldown -= clampedDt;
        if (dragCooldown <= 0) autoSpin = true;
      }
      if (autoSpin) {
        yawAngle += clampedDt * 0.30;
      }
    }
    turntable.rotation.y = yawAngle;

    // Animate rain streaks falling smoothly around showroom car
    if (rainLines.visible) {
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        let y = arr[idx + 1] - clampedDt * 9.5;
        if (y < 0.0) y = 8.2 + (i % 7) * 0.15;
        arr[idx + 1] = y;
        arr[idx + 4] = y - 0.38;
      }
      attr.needsUpdate = true;
    }

    // Smoothly interpolate camera pose based on active preset + user height slider
    const spec = CAR_CATALOG[activeModelId];
    if (activePreset === 'interior') {
      cabinLight.intensity = 2.6;
      turntable.updateMatrixWorld(true);
      tmpVec.set(spec.interiorEyePos[0], spec.interiorEyePos[1], spec.interiorEyePos[2]);
      tmpVec.applyMatrix4(turntable.matrixWorld);
      camPosGoal.copy(tmpVec);

      const lookOffsetX = Math.sin(interiorLookYaw) * 1.4;
      tmpVec2.set(
        spec.interiorLookAt[0] + lookOffsetX,
        spec.interiorLookAt[1],
        spec.interiorLookAt[2],
      );
      tmpVec2.applyMatrix4(turntable.matrixWorld);
      camLookGoal.copy(tmpVec2);
      // matrixWorld already includes the stage offset; keep goals stage-local.
      camPosGoal.sub(group.position);
      camLookGoal.sub(group.position);
    } else if (activePreset === 'top') {
      cabinLight.intensity = 0;
      const dist = 1.65 + (1 - heightNorm) * 1.4;
      camPosGoal.set(0.0, 5.8 + heightNorm * 2.1, dist);
      camLookGoal.set(0, 0.55, 0);
    } else {
      cabinLight.intensity = 0;
      const elevY = 0.78 + heightNorm * 3.15;
      const dist = activePreset === 'front' || activePreset === 'rear' ? 5.65 : 6.15;
      camPosGoal.set(0.0, elevY, dist);
      camLookGoal.set(0, 0.82, 0);
    }

    const damp = 1 - Math.exp(-6.5 * clampedDt);
    camPosNow.lerp(camPosGoal, damp);
    camLookNow.lerp(camLookGoal, damp);
    camera.position.copy(camPosNow).add(group.position);
    tmpVec.copy(camLookNow).add(group.position);
    camera.lookAt(tmpVec);
  };

  const dispose = () => {
    disposed = true;
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  applyEnvironmentNow();

  // Load active car first, then silently preload the other 5 in sequence so switching is instant
  loadModel(activeModelId, () => {
    const rest = SHOWROOM_CARS.map((c) => c.id).filter((id) => id !== activeModelId);
    let idx = 0;
    const next = () => {
      if (disposed || idx >= rest.length) return;
      loadModel(rest[idx++], next);
    };
    next();
  });

  return {
    group,
    setCar,
    setPaint,
    setTint,
    setConfig,
    setCameraPreset,
    setCameraHeight,
    setEnvironment,
    addDragYaw,
    addDragPitch,
    update,
    dispose,
  };
}
