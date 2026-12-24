export type CarModelId = 'onix' | 'damas' | 'spark' | 'cobalt' | 'malibu13' | 'malibu19';

export type TintLevel = 0 | 35 | 70 | 95;
export type HeadlightPreset = 'white' | 'warm' | 'ice' | 'green';
export type RimFinish = 'silver' | 'black' | 'bronze' | 'gold';
export type SpoilerStyle = 'none' | 'lip' | 'gt';

export type GarageCameraPreset = 'orbit' | 'front' | 'rear' | 'left' | 'right' | 'top' | 'interior';
export type GarageAtmosphere = 'day' | 'night' | 'rain';
export type GarageFloor = 'concrete' | 'marble' | 'mirror';
export type GarageLighting = 'standard' | 'warm' | 'cool';

export interface CarCustomConfig {
  tintLevel: TintLevel;
  headlightPreset: HeadlightPreset;
  rimFinish: RimFinish;
  spoilerStyle: SpoilerStyle;
}

export const DEFAULT_CAR_CONFIG: CarCustomConfig = {
  tintLevel: 0,
  headlightPreset: 'white',
  rimFinish: 'silver',
  spoilerStyle: 'none',
};

export interface CarSpecs {
  topSpeedKmh: number;
  zeroToHundred: number;
  powerHp: number;
  seats: number;
  /** 0..100 display ratings */
  speedRating: number;
  accelRating: number;
  handlingRating: number;
  brakingRating: number;
  /** Driving physics multipliers applied in gameplay */
  speedMult: number;
  accelMult: number;
  steerMult: number;
  brakeMult: number;
}

export interface CarModelSpec {
  id: CarModelId;
  url: string;
  /** Y rotation (radians) that aligns the model's front nose along local +Z (x += sin(yaw), z += cos(yaw)). */
  forwardZRotY: number;
  /** Default real-world length (meters) used to normalize GLB scale uniformly. */
  defaultLength: number;
  /** Approximate body width (meters) for tight collision boxes. */
  defaultWidth: number;
  /** Approximate body height (meters). */
  defaultHeight: number;
  /** Approximate rear trunk deck height ratio (0..1 of defaultHeight) for spoiler placement. */
  trunkHeightRatio: number;
  /** Driver cabin camera offset inside normalized car space (+Z forward, -X/+X left/right). */
  interiorEyePos: [number, number, number];
  interiorLookAt: [number, number, number];
  /** Material names belonging to the exterior painted body shell. */
  paintMats: string[];
  /** Material names belonging to the rear brake/taillight lenses (glow crimson when braking). */
  tailMats: string[];
  /** Material names belonging to the front headlight lenses/reflectors (glow warm white at night). */
  headMats: string[];
  /** Whether to recolor the paint material cleanly (false keeps original authored paint if textured). */
  tintPaint: boolean;
  /** Real gameplay + display stats shown in the Garage specs panel. */
  specs: CarSpecs;
}

/**
 * Verified mathematically against Meshopt-decoded vertices & material centroids:
 * - onix (sedan_compact.glb): nose -Z, rear right_rear_light (+Z), front onix_90_1.0 (-Z)
 * - damas (minivan_city.glb): nose -X, rear material_2 & material_12 (+X), front material_8 (-X)
 * - spark (hatch_compact.glb): nose +Z, rear redglass (-Z)
 * - cobalt (sedan_cobalt.glb): nose -Z, rear left/right_rear_light (+Z), front left/right_front_light (-Z)
 * - malibu13 (sedan_classic13.glb): nose +X, rear redglass (-X)
 * - malibu19 (sedan_premier19.glb): nose +Z, rear red_sq & red_metal (-Z), front light_SQ (+Z)
 */
export const CAR_CATALOG: Record<CarModelId, CarModelSpec> = {
  onix: {
    id: 'onix',
    url: '/models/sedan_compact.glb',
    forwardZRotY: Math.PI,
    defaultLength: 4.46,
    defaultWidth: 1.78,
    defaultHeight: 1.44,
    trunkHeightRatio: 0.72,
    interiorEyePos: [-0.34, 1.07, -0.05],
    interiorLookAt: [-0.15, 0.92, 1.45],
    paintMats: ['primary'],
    tailMats: ['right_rear_light'],
    headMats: ['onix_90_1.0'],
    tintPaint: true,
    specs: {
      topSpeedKmh: 185,
      zeroToHundred: 10.6,
      powerHp: 132,
      seats: 5,
      speedRating: 72,
      accelRating: 70,
      handlingRating: 78,
      brakingRating: 76,
      speedMult: 1.02,
      accelMult: 1.02,
      steerMult: 1.04,
      brakeMult: 1.04,
    },
  },
  damas: {
    id: 'damas',
    url: '/models/minivan_city.glb',
    forwardZRotY: Math.PI * 0.5,
    defaultLength: 3.48,
    defaultWidth: 1.42,
    defaultHeight: 1.92,
    trunkHeightRatio: 0.92,
    interiorEyePos: [-0.30, 1.38, 0.80],
    interiorLookAt: [-0.12, 1.18, 2.20],
    paintMats: ['material_3', 'material_13'],
    tailMats: ['material_2', 'material_12'],
    headMats: ['material_8'],
    tintPaint: true,
    specs: {
      topSpeedKmh: 118,
      zeroToHundred: 19.5,
      powerHp: 38,
      seats: 7,
      speedRating: 38,
      accelRating: 35,
      handlingRating: 56,
      brakingRating: 52,
      speedMult: 0.78,
      accelMult: 0.75,
      steerMult: 0.96,
      brakeMult: 0.86,
    },
  },
  spark: {
    id: 'spark',
    url: '/models/hatch_compact.glb',
    forwardZRotY: 0,
    defaultLength: 3.64,
    defaultWidth: 1.60,
    defaultHeight: 1.52,
    trunkHeightRatio: 0.86,
    interiorEyePos: [-0.32, 1.10, -0.05],
    interiorLookAt: [-0.12, 0.95, 1.35],
    paintMats: ['Chevrolet_Beat_2010_carpaint'],
    tailMats: ['Chevrolet_Beat_2010_redglass'],
    headMats: [],
    tintPaint: true,
    specs: {
      topSpeedKmh: 162,
      zeroToHundred: 12.4,
      powerHp: 85,
      seats: 5,
      speedRating: 60,
      accelRating: 62,
      handlingRating: 86,
      brakingRating: 72,
      speedMult: 0.93,
      accelMult: 0.95,
      steerMult: 1.14,
      brakeMult: 0.98,
    },
  },
  cobalt: {
    id: 'cobalt',
    url: '/models/sedan_cobalt.glb',
    forwardZRotY: Math.PI,
    defaultLength: 4.48,
    defaultWidth: 1.74,
    defaultHeight: 1.51,
    trunkHeightRatio: 0.73,
    interiorEyePos: [-0.34, 1.12, -0.08],
    interiorLookAt: [-0.14, 0.96, 1.42],
    paintMats: ['primary'],
    tailMats: ['right_rear_light.001', 'left_rear_light'],
    headMats: ['left_front_light', 'right_front_light'],
    tintPaint: true,
    specs: {
      topSpeedKmh: 170,
      zeroToHundred: 11.7,
      powerHp: 106,
      seats: 5,
      speedRating: 66,
      accelRating: 64,
      handlingRating: 72,
      brakingRating: 70,
      speedMult: 0.97,
      accelMult: 0.96,
      steerMult: 0.98,
      brakeMult: 0.96,
    },
  },
  malibu13: {
    id: 'malibu13',
    url: '/models/sedan_classic13.glb',
    forwardZRotY: -Math.PI * 0.5,
    defaultLength: 4.86,
    defaultWidth: 1.85,
    defaultHeight: 1.45,
    trunkHeightRatio: 0.71,
    interiorEyePos: [-0.36, 1.07, -0.10],
    interiorLookAt: [-0.14, 0.91, 1.48],
    paintMats: ['carpaint'],
    tailMats: ['redglass'],
    headMats: [],
    tintPaint: true,
    specs: {
      topSpeedKmh: 210,
      zeroToHundred: 8.6,
      powerHp: 169,
      seats: 5,
      speedRating: 82,
      accelRating: 79,
      handlingRating: 76,
      brakingRating: 80,
      speedMult: 1.12,
      accelMult: 1.12,
      steerMult: 0.97,
      brakeMult: 1.08,
    },
  },
  malibu19: {
    id: 'malibu19',
    url: '/models/sedan_premier19.glb',
    forwardZRotY: 0,
    defaultLength: 4.92,
    defaultWidth: 1.85,
    defaultHeight: 1.46,
    trunkHeightRatio: 0.70,
    interiorEyePos: [-0.36, 1.06, -0.10],
    interiorLookAt: [-0.14, 0.90, 1.50],
    paintMats: ['carpaint_mat'],
    tailMats: ['red_sq', 'red_metal'],
    headMats: ['light_SQ'],
    tintPaint: true,
    specs: {
      topSpeedKmh: 248,
      zeroToHundred: 6.1,
      powerHp: 253,
      seats: 5,
      speedRating: 94,
      accelRating: 92,
      handlingRating: 88,
      brakingRating: 90,
      speedMult: 1.24,
      accelMult: 1.28,
      steerMult: 1.08,
      brakeMult: 1.16,
    },
  },
};

export function forwardXRotY(spec: CarModelSpec): number {
  return spec.forwardZRotY + Math.PI * 0.5;
}
