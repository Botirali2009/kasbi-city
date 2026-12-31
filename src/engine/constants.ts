import type { Spot } from '../types/scene';

export const FH = 3.5;
export const L1 = 0.75;
export const NF = 3;

export function floorY(f: number): number {
  return L1 + FH * (f - 1);
}

export const MX = 33;
export const MZ = 7.5;
export const WXH = 6.5;
export const WZN = -21.5;
export const ROOF_Y = floorY(NF) + 3.25; // 11.0m

// Real Kasbi Specialized School room directory (grades 5-11, no primary school, outdoor 1F restrooms)
export const ROOM_NAMES: Record<number, string> = {
  // 1st floor
  101: 'Matematika',
  102: 'Ona tili',
  103: 'Xorijiy til',
  113: 'Hamshira xonasi',
  104: 'Kimyo laboratoriyasi',
  105: 'Geografiya',
  106: 'Fizika xonasi',
  107: 'Ona tili',
  108: 'Adabiyot',
  109: 'Tarix',
  111: 'Fizika laboratoriyasi',
  112: 'Matematika',
  // Back administrative wing (B)
  116: 'Direktor qabulxonasi',
  117: 'Direktor xonasi',
  118: "O'quv ishlari (Zavuch)",
  119: "Ma'naviyat o'rinbosari",
  120: 'Buxgalteriya',
  121: 'Server va ombor',

  // 2nd floor
  201: 'Algebra',
  202: 'Geometriya',
  203: 'Ingliz tili',
  204: 'Fizika xonasi',
  205: 'Biologiya xonasi',
  206: 'Informatika',
  207: "Hojatxona (O'g'il)",
  208: 'Hojatxona (Qiz)',
  209: 'Informatika (209)',
  210: 'Psixolog xonasi',
  211: 'Biologiya laboratoriyasi',
  212: 'Kimyo laboratoriyasi',

  // 3rd floor
  301: 'Oliy matematika',
  302: 'Astronomiya',
  303: "Tasviriy san'at",
  304: 'Musiqa va madaniyat',
  305: 'Iqtisodiyot',
  306: 'Tarbiya',
  307: "Hojatxona (O'g'il)",
  308: 'Hojatxona (Qiz)',
  309: 'Kimyo laboratoriyasi',
  310: "O'qituvchilar xonasi",
  311: 'Fizika laboratoriyasi',
  312: 'Biologiya laboratoriyasi',
};

export const SPOTS: Spot[] = [
  { id: 'gate', label: 'Darvoza', group: 'tashqi', x: 0, y: 0, z: 56.5, yaw: 0, pitch: 0.05, fly: false },
  { id: 'facade', label: 'Old hovli', group: 'tashqi', x: 0, y: 0, z: 41.5, yaw: 0, pitch: 0.18, fly: false },
  { id: 'porch', label: 'Kirish ayvoni', group: 'tashqi', x: 0, y: L1, z: 11.4, yaw: 0, pitch: 0.04, fly: false },
  { id: 'atrium', label: 'Kirish zali', group: 'asosiy', x: 0, y: floorY(1), z: 5.2, yaw: 0, pitch: 0, fly: false },
  { id: 'balcony', label: '2-qavat balkoni', group: 'asosiy', x: 0, y: floorY(2), z: 0.6, yaw: Math.PI, pitch: -0.22, fly: false },
  { id: 'psychologist', label: 'Psixolog xonasi (210)', group: 'asosiy', x: -1.8, y: floorY(2), z: 0.0, yaw: 0.45, pitch: -0.04, fly: false },
  { id: 'class206', label: 'Informatika (206)', group: 'asosiy', x: 27.8, y: floorY(2), z: 2.35, yaw: Math.PI, pitch: -0.06, fly: false },
  { id: 'chem', label: 'Kimyo lab (212)', group: 'asosiy', x: 21.8, y: floorY(2), z: -3.2, yaw: 0.5, pitch: -0.05, fly: false },
  { id: 'phys', label: 'Fizika lab (111)', group: 'asosiy', x: 11.5, y: floorY(1), z: -3.2, yaw: 0.55, pitch: -0.05, fly: false },
  { id: 'bio', label: 'Biologiya lab (211)', group: 'asosiy', x: 11.5, y: floorY(2), z: -3.2, yaw: 0.55, pitch: -0.05, fly: false },
  { id: 'admin', label: "Direktor / Ma'muriyat", group: 'asosiy', x: 0, y: floorY(1), z: -12.5, yaw: 0.65, pitch: 0, fly: false },
  { id: 'canteen', label: 'Oshxona (1-qavat)', group: 'bloklar', x: -46.5, y: floorY(1), z: -1.5, yaw: 1.15, pitch: 0, fly: false },
  { id: 'assembly', label: 'Faollar zali (2-qavat)', group: 'bloklar', x: -57.4, y: floorY(2), z: -1.8, yaw: Math.PI, pitch: 0.03, fly: false },
  { id: 'informaticsLong', label: 'Katta Informatika (C2)', group: 'bloklar', x: -45.2, y: floorY(2), z: -16.8, yaw: -2.4, pitch: -0.04, fly: false },
  { id: 'library', label: 'Kutubxona (C2)', group: 'bloklar', x: -51.2, y: floorY(2), z: -16.8, yaw: 1.55, pitch: -0.03, fly: false },
  { id: 'robotics', label: 'Robototexnika (C2)', group: 'bloklar', x: -51.5, y: floorY(2), z: -24.5, yaw: 1.25, pitch: -0.04, fly: false },
  { id: 'gym', label: 'Sport zali (Maydon/Ring)', group: 'bloklar', x: 54.0, y: floorY(1), z: -0.5, yaw: -0.35, pitch: 0.03, fly: false },
  { id: 'gymChess', label: 'Shaxmat / Tennis (D)', group: 'bloklar', x: 48.8, y: floorY(1), z: 2.3, yaw: Math.PI, pitch: -0.06, fly: false },
  { id: 'backToilet', label: 'Orqa hojatxona', group: 'tashqi', x: -7, y: 0, z: -65, yaw: 0, pitch: 0.02, fly: false },
  { id: 'stadium', label: "Mini sun'iy stadion", group: 'tashqi', x: 61.5, y: 0, z: -93, yaw: Math.PI / 2, pitch: 0.04, fly: false },
  { id: 'bigStadium', label: 'Katta tabiiy stadion', group: 'tashqi', x: 96, y: 0, z: -83, yaw: 0, pitch: 0.02, fly: false },
  { id: 'aerial', label: "Yuqoridan ko'rish", group: 'tashqi', x: 14, y: 56, z: 86, yaw: 0.14, pitch: -0.46, fly: true },
];

/** Places in the town, in the same frame as the school. */
export const TOWN_SPOTS: Spot[] = [
  { id: 'farovon', label: 'Farovon savdo majmuasi', group: 'tuman', x: -2147.5, y: 0.08, z: 137.6, yaw: 2.93, pitch: 0.12, fly: false },
  { id: 'bazaarStalls', label: 'Bozor rastalari', group: 'tuman', x: -1710.3, y: 0.08, z: 159.7, yaw: 2.84, pitch: -0.1, fly: false },
  { id: 'bazaarShops', label: "Bozor do'konlari", group: 'tuman', x: -1690.4, y: 0.08, z: 155, yaw: 2.93, pitch: 0, fly: false },
  { id: 'crossroads', label: 'Markaziy chorraha', group: 'tuman', x: -2204.2, y: 0.08, z: 16.7, yaw: 0, pitch: 0.1, fly: false },
];

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function createRng(initialSeed = 20261115): () => number {
  let seed = initialSeed | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places behind the school as they stand on the satellite picture: [x0, z0, x1, z1]. */
export const REAR_WC = [-17, -80, 3, -70] as const;
export const SMALL_PITCH = [33, -130, 57, -89] as const;
export const BIG_PITCH = [83, -152, 109, -86] as const;

export function within(box: readonly [number, number, number, number], x: number, z: number, margin = 0): boolean {
  return x > box[0] - margin && x < box[2] + margin && z > box[1] - margin && z < box[3] + margin;
}
