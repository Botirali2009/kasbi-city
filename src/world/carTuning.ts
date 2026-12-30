import { CAR_CATALOG, type CarModelId } from './carCatalog';

/** Everything that makes one car drive differently from another. Lengths in metres, masses in kg. */
export interface CarTuning {
  mass: number;
  drive: 'front' | 'rear';
  /** Axle and track positions, measured on the car model itself. */
  frontAxle: number;
  rearAxle: number;
  halfTrack: number;
  wheelRadius: number;
  /** Centre of mass above the road. */
  comHeight: number;
  /** Body bounce frequency in Hz: lower is softer. */
  suspensionHz: number;
  /** 0..1, how quickly the body stops bouncing. */
  damping: number;
  /** How much cornering force leans the body (0 none, 1 full). */
  bodyRoll: number;
  /** Extra resistance to leaning, for narrow tall cars (Nm per rad per kg). */
  antiRoll: number;
  /** Peak tyre friction of each axle. */
  gripFront: number;
  gripRear: number;
  /** Braking strength in g. */
  brakeG: number;
  /** Fastest steering-wheel movement, in road-wheel radians per second. */
  steerSpeed: number;
  /** Largest road-wheel angle, in radians. */
  steerLock: number;
  gears: number;
  idleRpm: number;
  redlineRpm: number;
  shiftTime: number;
  /** Corrects engine output so that 0-100 km/h matches the catalogue figure. */
  powerScale: number;
}

export const CAR_TUNING: Record<CarModelId, CarTuning> = {
  // Balanced family sedan.
  onix: {
    mass: 1110, drive: 'front', frontAxle: 1.38, rearAxle: -1.21, halfTrack: 0.76, wheelRadius: 0.3,
    comHeight: 0.52, suspensionHz: 1.5, damping: 0.38, bodyRoll: 0.5, antiRoll: 0, gripFront: 1.02, gripRear: 1.06, brakeG: 0.95,
    steerSpeed: 2.5, steerLock: 0.6, gears: 6, idleRpm: 800, redlineRpm: 6200, shiftTime: 0.14, powerScale: 0.78,
  },
  // Tall, light, rear-driven minivan: slow, soft and leaning.
  damas: {
    mass: 850, drive: 'rear', frontAxle: 0.81, rearAxle: -1.05, halfTrack: 0.61, wheelRadius: 0.28,
    comHeight: 0.66, suspensionHz: 1.25, damping: 0.28, bodyRoll: 0.55, antiRoll: 22, gripFront: 0.84, gripRear: 0.9, brakeG: 0.72,
    steerSpeed: 2.1, steerLock: 0.66, gears: 5, idleRpm: 900, redlineRpm: 5800, shiftTime: 0.25, powerScale: 1.32,
  },
  // Short city hatchback: the most nimble one.
  spark: {
    mass: 970, drive: 'front', frontAxle: 1.07, rearAxle: -1.36, halfTrack: 0.71, wheelRadius: 0.285,
    comHeight: 0.53, suspensionHz: 1.65, damping: 0.36, bodyRoll: 0.5, antiRoll: 0, gripFront: 1.02, gripRear: 1.03, brakeG: 0.9,
    steerSpeed: 3.1, steerLock: 0.66, gears: 5, idleRpm: 850, redlineRpm: 6400, shiftTime: 0.19, powerScale: 0.83,
  },
  // Plain comfortable sedan: softer, runs wide earlier.
  cobalt: {
    mass: 1190, drive: 'front', frontAxle: 1.36, rearAxle: -1.33, halfTrack: 0.73, wheelRadius: 0.31,
    comHeight: 0.55, suspensionHz: 1.3, damping: 0.3, bodyRoll: 0.58, antiRoll: 0, gripFront: 0.94, gripRear: 1.0, brakeG: 0.86,
    steerSpeed: 2.2, steerLock: 0.59, gears: 5, idleRpm: 780, redlineRpm: 6000, shiftTime: 0.20, powerScale: 0.935,
  },
  // Big heavy sedan: calm and stable.
  malibu13: {
    mass: 1580, drive: 'front', frontAxle: 1.45, rearAxle: -1.3, halfTrack: 0.8, wheelRadius: 0.325,
    comHeight: 0.54, suspensionHz: 1.35, damping: 0.4, bodyRoll: 0.48, antiRoll: 0, gripFront: 1.02, gripRear: 1.09, brakeG: 0.98,
    steerSpeed: 2.0, steerLock: 0.57, gears: 6, idleRpm: 700, redlineRpm: 6300, shiftTime: 0.16, powerScale: 1.14,
  },
  // The quick one: firm, strong brakes, spins its front wheels if you floor it.
  malibu19: {
    mass: 1490, drive: 'front', frontAxle: 1.45, rearAxle: -1.42, halfTrack: 0.78, wheelRadius: 0.33,
    comHeight: 0.5, suspensionHz: 1.7, damping: 0.45, bodyRoll: 0.4, antiRoll: 0, gripFront: 1.14, gripRear: 1.17, brakeG: 1.08,
    steerSpeed: 2.7, steerLock: 0.58, gears: 6, idleRpm: 750, redlineRpm: 6500, shiftTime: 0.10, powerScale: 1.3,
  },
};

const G = 9.81;
const HP = 745.7;
export const ROLLING = 0.013;
export const DRIVELINE = 0.88;

export interface Drivetrain {
  peakPower: number;
  peakRpm: number;
  drag: number;
  /** Total reduction of each gear, engine turns per wheel turn. */
  ratios: number[];
}

/** Gears and air drag that give the catalogue's top speed at full power. */
export function buildDrivetrain(id: CarModelId): Drivetrain {
  const t = CAR_TUNING[id];
  const spec = CAR_CATALOG[id].specs;
  const peakPower = spec.powerHp * HP * t.powerScale;
  const peakRpm = t.redlineRpm * 0.9;
  const vTop = spec.topSpeedKmh / 3.6;
  const drag = Math.max(0.2, (peakPower * DRIVELINE * 0.97) / vTop - ROLLING * t.mass * G) / (vTop * vTop);
  const perMs = 60 / (2 * Math.PI * t.wheelRadius);
  const top = peakRpm / (vTop * perMs);
  const firstSpeed = Math.min(14.5, vTop * 0.27);
  const first = t.redlineRpm / (firstSpeed * perMs);
  const ratios = Array.from({ length: t.gears }, (_, i) => first * (top / first) ** (i / (t.gears - 1)));
  return { peakPower, peakRpm, drag, ratios };
}

/** Engine power at a given speed of rotation, 0..1 of the peak. Torque is nearly flat, as in a road car. */
export function powerShare(rpm: number, peakRpm: number): number {
  const x = rpm / peakRpm;
  if (x <= 0) return 0;
  return Math.max(0, Math.min(1, x <= 1 ? x * (1.28 + x * (0.34 - x * 0.62)) : 1 - (x - 1) * 1.6));
}
