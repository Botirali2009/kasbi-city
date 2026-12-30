import * as THREE from 'three';
import type {
  CarModelId,
  CarModelSpec,
  HeadlightPreset,
  RimFinish,
  SpoilerStyle,
  TintLevel,
} from './carCatalog';

export interface AppliedCarMaterials {
  paintMats: THREE.MeshStandardMaterial[];
  glassMats: THREE.MeshStandardMaterial[];
  headMats: THREE.MeshStandardMaterial[];
  tailMats: THREE.MeshStandardMaterial[];
  rimMats: THREE.MeshStandardMaterial[];
  createdMats: THREE.Material[];
}

export const HEADLIGHT_COLOR_HEX: Record<HeadlightPreset, { lens: number; emissive: number }> = {
  white: { lens: 0xdce6f2, emissive: 0xfff5de },
  warm: { lens: 0xfde68a, emissive: 0xf59e0b },
  ice: { lens: 0xbae6fd, emissive: 0x38bdf8 },
  green: { lens: 0xbbf7d0, emissive: 0x22c55e },
};

export const RIM_FINISH_PARAMS: Record<RimFinish, { hex: number; rough: number; metal: number }> = {
  silver: { hex: 0x9ba5b2, rough: 0.24, metal: 0.85 },
  black: { hex: 0x16191f, rough: 0.34, metal: 0.65 },
  bronze: { hex: 0x7c5c3c, rough: 0.28, metal: 0.82 },
  gold: { hex: 0xb8963e, rough: 0.24, metal: 0.88 },
};

export function applyGlassTintLevel(glassMats: THREE.MeshStandardMaterial[], tintLevel: TintLevel): void {
  const t = tintLevel / 100;
  const color = new THREE.Color(0x203247).lerp(new THREE.Color(0x05070b), Math.pow(t, 0.78));
  const opacity = 0.44 + t * 0.50;
  const roughness = 0.08 - t * 0.035;
  const metalness = 0.26 + t * 0.22;
  glassMats.forEach((gm) => {
    gm.color.copy(color);
    gm.opacity = opacity;
    gm.roughness = roughness;
    gm.metalness = metalness;
    gm.needsUpdate = true;
  });
}

export function applyGlassTint(glassMats: THREE.MeshStandardMaterial[], tinted: boolean): void {
  applyGlassTintLevel(glassMats, tinted ? 95 : 0);
}

export function applyHeadlightPreset(
  headMats: THREE.MeshStandardMaterial[],
  preset: HeadlightPreset,
  boost = 0.22,
): void {
  const spec = HEADLIGHT_COLOR_HEX[preset];
  headMats.forEach((hm) => {
    hm.color.setHex(spec.lens);
    hm.emissive.setHex(spec.emissive);
    hm.emissiveIntensity = boost;
    hm.needsUpdate = true;
  });
}

export function applyRimFinish(rimMats: THREE.MeshStandardMaterial[], finish: RimFinish): void {
  const p = RIM_FINISH_PARAMS[finish];
  rimMats.forEach((rm) => {
    rm.color.setHex(p.hex);
    rm.roughness = p.rough;
    rm.metalness = p.metal;
    rm.needsUpdate = true;
  });
}

/**
 * Builds a low-profile rear lip or GT wing spoiler snugly fitted to the car's normalized dimensions
 * (+Z forward, so the rear trunk deck sits around z = -spec.defaultLength * 0.44).
 */
export function buildCarSpoilerGroup(
  spec: CarModelSpec,
  style: SpoilerStyle,
  geosOut: THREE.BufferGeometry[],
  matsOut: THREE.Material[],
): THREE.Group | null {
  if (style === 'none') return null;
  const g = new THREE.Group();
  g.name = `car_spoiler_${style}`;
  const mat = new THREE.MeshStandardMaterial({
    color: 0x161a21,
    roughness: 0.28,
    metalness: 0.62,
  });
  matsOut.push(mat);

  const deckY = spec.defaultHeight * spec.trunkHeightRatio;
  const deckZ = -spec.defaultLength * 0.43;
  const width = spec.defaultWidth * 0.78;

  if (style === 'lip') {
    const lipGeo = new THREE.BoxGeometry(width, 0.045, 0.14);
    lipGeo.rotateX(-0.18);
    geosOut.push(lipGeo);
    const lip = new THREE.Mesh(lipGeo, mat);
    lip.position.set(0, deckY + 0.02, deckZ);
    g.add(lip);
    return g;
  }

  // GT wing with twin uprights and endplates
  const bladeGeo = new THREE.BoxGeometry(width * 1.12, 0.036, 0.22);
  bladeGeo.rotateX(-0.14);
  const strutGeo = new THREE.BoxGeometry(0.035, 0.20, 0.13);
  const plateGeo = new THREE.BoxGeometry(0.022, 0.11, 0.26);
  geosOut.push(bladeGeo, strutGeo, plateGeo);

  const blade = new THREE.Mesh(bladeGeo, mat);
  blade.position.set(0, deckY + 0.20, deckZ - 0.04);
  g.add(blade);

  const strutOffset = width * 0.30;
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, mat);
    strut.position.set(side * strutOffset, deckY + 0.10, deckZ - 0.01);
    g.add(strut);

    const plate = new THREE.Mesh(plateGeo, mat);
    plate.position.set(side * width * 0.56, deckY + 0.20, deckZ - 0.04);
    g.add(plate);
  }
  return g;
}

function makeTireMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x14161a,
    roughness: 0.88,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
}

function makeTrimMat(hex = 0x1c2026, rough = 0.72, metal = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide,
  });
}

function makeAlloyMat(hex = 0x9aa4b0, rough = 0.26, metal = 0.84): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: rough,
    metalness: metal,
    side: THREE.DoubleSide,
  });
}

function makeChromeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xc8d0da,
    roughness: 0.14,
    metalness: 0.92,
    side: THREE.DoubleSide,
  });
}

function makeGlassMat(tintLevel: TintLevel): THREE.MeshStandardMaterial {
  // CRITICAL: FrontSide + depthWrite: false eliminates shattered/spotted z-fighting on curved car windows!
  const mat = new THREE.MeshStandardMaterial({
    color: 0x162230,
    roughness: 0.07,
    metalness: 0.32,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  applyGlassTintLevel([mat], tintLevel);
  return mat;
}

function makeHeadLensMat(preset: HeadlightPreset): THREE.MeshStandardMaterial {
  const spec = HEADLIGHT_COLOR_HEX[preset];
  return new THREE.MeshStandardMaterial({
    color: spec.lens,
    emissive: spec.emissive,
    emissiveIntensity: 0.22,
    roughness: 0.09,
    metalness: 0.48,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

function makeTailLensMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x6e0a0a,
    emissive: 0xff0000,
    emissiveIntensity: 0.12,
    roughness: 0.3,
    metalness: 0.18,
    // Some lamps are stored inside out on one side of the car.
    side: THREE.DoubleSide,
  });
}

function makeAmberMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.15,
    roughness: 0.18,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
}

/**
 * Overhauls every material on a cloned 3D car GLB into crisp, showroom-grade automotive PBR:
 * - Fixes white/chalk tires, green plastic windows, shattered double-sided glass, and blinding white headlights
 * - Supports live paint color, Tanirovka level, headlight tint, and rim finish switching
 */
export function overhaulCarMaterials(
  root: THREE.Object3D,
  modelId: CarModelId,
  colorHex: number,
  options: {
    tinted?: boolean;
    tintLevel?: TintLevel;
    headlightPreset?: HeadlightPreset;
    rimFinish?: RimFinish;
    castShadow?: boolean;
  } = {},
): AppliedCarMaterials {
  const tintLevel: TintLevel = options.tintLevel ?? (options.tinted ? 95 : 0);
  const headlightPreset: HeadlightPreset = options.headlightPreset ?? 'white';
  const rimFinish: RimFinish = options.rimFinish ?? 'silver';
  const castShadow = Boolean(options.castShadow);

  const createdMats: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    createdMats.push(m);
    return m;
  };

  const rimParams = RIM_FINISH_PARAMS[rimFinish];
  const paintMat = reg(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: colorHex === 0xc8d0da || colorHex === 0xd2d8e0 ? 0.18 : 0.42,
      side: THREE.DoubleSide,
    }),
  );
  const glassMat = reg(makeGlassMat(tintLevel));
  // Its panes are stored with some triangles facing inwards; drawn from one side they look full of holes.
  if (modelId === 'onix') glassMat.side = THREE.DoubleSide;
  const headMat = reg(makeHeadLensMat(headlightPreset));
  const tailMat = reg(makeTailLensMat());
  const amberMat = reg(makeAmberMat());
  const tireMat = reg(makeTireMat());
  const trimMat = reg(makeTrimMat(0x1b1f25, 0.72, 0.08));
  const interiorMat = reg(makeTrimMat(0x21262e, 0.82, 0.05));
  const rimMat = reg(makeAlloyMat(rimParams.hex, rimParams.rough, rimParams.metal));
  const chromeMat = reg(makeChromeMat());
  const darkMetalMat = reg(makeAlloyMat(0x3a424d, 0.36, 0.65));

  const paintMats: THREE.MeshStandardMaterial[] = [paintMat];
  const glassMats: THREE.MeshStandardMaterial[] = [glassMat];
  const headMats: THREE.MeshStandardMaterial[] = [];
  const tailMats: THREE.MeshStandardMaterial[] = [];
  const rimMats: THREE.MeshStandardMaterial[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.frustumCulled = true;
    obj.receiveShadow = true;
    obj.castShadow = castShadow;

    if (!obj.material || Array.isArray(obj.material)) return;
    const n = obj.material.name || '';
    const nl = n.toLowerCase();

    const assignRim = () => {
      obj.material = rimMat;
      if (!rimMats.includes(rimMat)) rimMats.push(rimMat);
    };

    if (modelId === 'onix') {
      if (n === 'primary') obj.material = paintMat;
      else if (n === 'glass') obj.material = glassMat;
      else if (n === 'right_rear_light') {
        obj.material = tailMat;
        if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
      } else if (n === 'onix_90_1.0') {
        obj.material = headMat;
        if (!headMats.includes(headMat)) headMats.push(headMat);
      } else if (n === 'onix_90_1.3') obj.material = amberMat;
      else if (n === 'wheel.1' || n === 'wheel.2') obj.material = tireMat;
      else if (n === 'wheel.0' || n === 'wheel.3') assignRim();
      else if (n === 'instance_0.0' || n === 'onix_90_2.0' || n === 'onix_90_4.0') obj.material = trimMat;
      else if (n === 'onix_90_8.0') obj.material = glassMat;
      else if (n === 'frontbump.1') {
        obj.material = headMat;
        if (!headMats.includes(headMat)) headMats.push(headMat);
      } else if (n === 'frontbump.2' || n === 'frontbump.3') obj.material = darkMetalMat;
      return;
    }

    if (modelId === 'cobalt') {
      if (n === 'primary') obj.material = paintMat;
      else if (n === 'right_rear_light.001' || n === 'left_rear_light') {
        obj.material = tailMat;
        if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
      } else if (n === 'left_front_light' || n === 'right_front_light') {
        obj.material = headMat;
        if (!headMats.includes(headMat)) headMats.push(headMat);
      } else if (n === 'Gravel_-_Gravel') {
        // The author's collision hull, not glass: it showed as a grey slab behind the car.
        obj.visible = false;
      } else if (n === 'roda.026') assignRim();
      else if (n === 'roda.043') obj.material = tireMat;
      else if (n === 'escape.008') obj.material = chromeMat;
      else if (n === 'bump_front_ok.014') obj.material = trimMat;
      else if (n === 'painel.1' || n === 'bancos.4' || n === 'steering_ok.0') obj.material = interiorMat;
      return;
    }

    if (modelId === 'spark') {
      if (n === 'Chevrolet_Beat_2010_carpaint') obj.material = paintMat;
      else if (
        n === 'Chevrolet_Beat_2010_greenglass' ||
        n === 'Chevrolet_Beat_2010_darkglass' ||
        n === 'Chevrolet_Beat_2010_clearglass'
      ) {
        obj.material = glassMat;
      } else if (n === 'Chevrolet_Beat_2010_redglass') {
        obj.material = tailMat;
        if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
      } else if (n === 'Chevrolet_Beat_2010_orangeglass') obj.material = amberMat;
      else if (n === 'Chevrolet_Beat_2010_tire') obj.material = tireMat;
      else if (n === 'Chevrolet_Beat_2010_black') obj.material = trimMat;
      else if (n === 'Chevrolet_Beat_2010_interior') obj.material = interiorMat;
      else if (n === 'Chevrolet_Beat_2010_rim' || n === 'Chevrolet_Beat_2010_glossymetal') assignRim();
      else if (n === 'Chevrolet_Beat_2010_chrome' || n === 'Chevrolet_Beat_2010_mirror') obj.material = chromeMat;
      else if (n === 'Chevrolet_Beat_2010_brakedisk') obj.material = darkMetalMat;
      return;
    }

    if (modelId === 'damas') {
      if (n === 'material_3') obj.material = paintMat;
      else if (n === 'material_13') obj.material = chromeMat;
      else if (n === 'material_5') obj.material = glassMat;
      else if (n === 'material_2' || n === 'material_12') {
        obj.material = tailMat;
        if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
      } else if (n === 'material_11') {
        obj.material = headMat;
        if (!headMats.includes(headMat)) headMats.push(headMat);
      } else if (n === 'material_9') obj.material = amberMat;
      // material_8 is the grille panel between the headlights, only half of it was modelled light grey;
      // dark trim keeps the front symmetric like a real Damas.
      else if (n === 'material_4' || n === 'material_7' || n === 'material_8' || n === 'material_14') obj.material = trimMat;
      else if (n === 'material_15') obj.material = tireMat;
      else if (n === 'material_6' || n === 'material_10') obj.material = interiorMat;
      return;
    }

    if (modelId === 'malibu13') {
      if (n === 'carpaint') obj.material = paintMat;
      else if (nl.includes('glass')) {
        if (n === 'redglass') {
          obj.material = tailMat;
          if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
        } else if (n === 'orangeglass') {
          obj.material = amberMat;
        } else {
          obj.material = glassMat;
        }
      } else if (n === 'Tire') obj.material = tireMat;
      else if (n === 'Wheel_Brake_Disk' || n === 'brakedisk') obj.material = darkMetalMat;
      else if (n === 'black' || n === 'Car_plastic_dark' || n === 'Car_Textured_Rough_Plastic') obj.material = trimMat;
      else if (nl.includes('interior')) obj.material = interiorMat;
      else if (n === 'white' || n === 'material' || n === 'material_21') assignRim();
      else if (n === 'gold') obj.material = reg(makeAlloyMat(0xc8a44d, 0.25, 0.85));
      else if (n === 'blue' || n === 'green') obj.material = darkMetalMat;
      return;
    }

    if (modelId === 'malibu19') {
      if (n === 'carpaint_mat') obj.material = paintMat;
      else if (n === 'glass' || n === 'glass_norm') obj.material = glassMat;
      else if (n === 'red_sq' || n === 'red_metal') {
        obj.material = tailMat;
        if (!tailMats.includes(tailMat)) tailMats.push(tailMat);
      } else if (n === 'light_SQ') {
        obj.material = headMat;
        if (!headMats.includes(headMat)) headMats.push(headMat);
      } else if (n === 'orange') obj.material = amberMat;
      else if (n === 'tyre') obj.material = tireMat;
      else if (n === 'material') assignRim();
      else if (n === 'chrome_mat' || n === 'chrome_light') obj.material = chromeMat;
      else if (n === 'black_P' || n === 'chassis1' || n === 'plastic_B') obj.material = trimMat;
      else if (n === 'black_glass1') obj.material = glassMat;
    }
  });

  return { paintMats, glassMats, headMats, tailMats, rimMats, createdMats };
}
