import { clamp, FH, L1, NF } from '../constants';
import type { RoomInfo } from '../../types/scene';

export interface ArchitecturalZone {
  id: string;
  floorBand: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  isOpenArea: boolean;
  allowDimming: boolean;
}

/**
 * Explicit side-block and detached building rooms not registered in gb.rooms
 * so light switches, LED panels, windows, and interaction spatial buckets map 1:1.
 */
export const SIDE_BLOCK_ZONES: ArchitecturalZone[] = [
  // Rear standalone restroom building
  { id: 'rear-boys', floorBand: 0, x0: -22.0, x1: -12.0, z0: -57.1, z1: -46.9, y0: 0.0, y1: 3.7, isOpenArea: false, allowDimming: true },
  { id: 'rear-girls', floorBand: 0, x0: -12.0, x1: -2.0, z0: -57.1, z1: -46.9, y0: 0.0, y1: 3.7, isOpenArea: false, allowDimming: true },

  // Right Wing (Sport zali annex 1F)
  { id: 'gym-change-boys', floorBand: 1, x0: 40.0, x1: 46.1, z0: -10.2, z1: -1.6, y0: 0.4, y1: 4.1, isOpenArea: false, allowDimming: true },
  { id: 'gym-change-girls', floorBand: 1, x0: 46.1, x1: 52.0, z0: -10.2, z1: -1.6, y0: 0.4, y1: 4.1, isOpenArea: false, allowDimming: true },
  { id: 'gym-pe-office', floorBand: 1, x0: 40.0, x1: 46.1, z0: 1.6, z1: 9.0, y0: 0.4, y1: 4.1, isOpenArea: false, allowDimming: true },
  { id: 'gym-chess', floorBand: 1, x0: 46.1, x1: 52.0, z0: 1.6, z1: 9.0, y0: 0.4, y1: 4.1, isOpenArea: false, allowDimming: true },

  // Left Wing 1F Canteen (Oshxona)
  { id: 'left-canteen-1', floorBand: 1, x0: -66.0, x1: -40.0, z0: -35.2, z1: 9.2, y0: 0.4, y1: 4.5, isOpenArea: true, allowDimming: false },

  // Left Wing 2F rooms
  { id: 'left-kichik-2', floorBand: 2, x0: -46.6, x1: -40.0, z0: 1.6, z1: 9.0, y0: 4.4, y1: 9.1, isOpenArea: false, allowDimming: true },
  { id: 'left-library-2', floorBand: 2, x0: -66.0, x1: -49.0, z0: -21.5, z1: -12.0, y0: 4.4, y1: 9.1, isOpenArea: false, allowDimming: true },
  { id: 'left-robotics-2', floorBand: 2, x0: -66.0, x1: -49.0, z0: -35.2, z1: -21.5, y0: 4.4, y1: 9.1, isOpenArea: false, allowDimming: true },
  { id: 'left-informatics-2', floorBand: 2, x0: -46.6, x1: -40.0, z0: -30.9, z1: -1.6, y0: 4.4, y1: 9.1, isOpenArea: false, allowDimming: true },
  { id: 'left-hall-2', floorBand: 2, x0: -66.0, x1: -49.0, z0: -12.0, z1: 9.0, y0: 4.4, y1: 9.1, isOpenArea: true, allowDimming: false },
];

export function buildAllRoomZones(rooms: RoomInfo[]): ArchitecturalZone[] {
  const out: ArchitecturalZone[] = new Array(rooms.length + SIDE_BLOCK_ZONES.length);
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    const y0 = L1 + (r.f - 1) * FH;
    out[i] = {
      id: `room-${r.id}`,
      floorBand: r.f,
      x0: r.x0,
      x1: r.x1,
      z0: r.z0,
      z1: r.z1,
      y0: y0 - 0.25,
      y1: y0 + FH + 0.35,
      isOpenArea: false,
      allowDimming: true,
    };
  }
  for (let i = 0; i < SIDE_BLOCK_ZONES.length; i++) {
    out[rooms.length + i] = SIDE_BLOCK_ZONES[i];
  }
  return out;
}

/**
 * Resolves exact enclosing architectural room/zone (for lighting & room-level interaction scoping).
 */
export function resolveArchitecturalZone(
  zones: ArchitecturalZone[],
  x: number,
  y: number,
  z: number,
  wallFallbackRadius = 0.65,
): ArchitecturalZone | null {
  for (let i = 0; i < zones.length; i++) {
    const zn = zones[i];
    if (y >= zn.y0 && y <= zn.y1 && x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) {
      return zn;
    }
  }
  if (wallFallbackRadius > 0) {
    let best: ArchitecturalZone | null = null;
    let bestD2 = wallFallbackRadius * wallFallbackRadius;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (y < zn.y0 - 0.3 || y > zn.y1 + 0.5) continue;
      const cx = clamp(x, zn.x0, zn.x1);
      const cz = clamp(z, zn.z0, zn.z1);
      const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = zn;
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Resolves a spatial bucket ID for ANY point in the school (rooms, corridors, atrium, stairwells, wings, outdoor).
 */
export function resolveSpatialBucketId(zones: ArchitecturalZone[], x: number, y: number, z: number): string {
  const room = resolveArchitecturalZone(zones, x, y, z, 0.32);
  if (room) return room.id;

  if (y < 0.45) return 'outdoor';
  const floorBand = clamp(Math.round((y - L1) / FH) + 1, 1, NF);

  if (Math.abs(x) < 11.5 && z > -6.5 && z < 9.5) return `atrium-f${floorBand}`;
  if ((x >= -28.5 && x <= -21.5) || (x >= 21.5 && x <= 28.5)) return `stairs-${x < 0 ? 'W' : 'E'}-f${floorBand}`;
  if (x < -38) return `leftwing-f${floorBand}`;
  if (x > 38) return 'rightwing';
  if (z < -8) return `rearwing-f${floorBand}`;
  return `corridor-${x < 0 ? 'W' : 'E'}-f${floorBand}`;
}

/**
 * Returns one or two spatial bucket IDs straddling a wall/threshold point so wall-mounted doors,
 * windows, and switches are reachable from both sides.
 */
export function resolveWallMountBuckets(
  zones: ArchitecturalZone[],
  x: number,
  y: number,
  z: number,
  nx = 0,
  nz = 0,
): string[] {
  const buckets = new Set<string>();
  buckets.add(resolveSpatialBucketId(zones, x, y, z));
  if (nx !== 0 || nz !== 0) {
    buckets.add(resolveSpatialBucketId(zones, x + nx * 0.48, y, z + nz * 0.48));
    buckets.add(resolveSpatialBucketId(zones, x - nx * 0.48, y, z - nz * 0.48));
  } else {
    buckets.add(resolveSpatialBucketId(zones, x + 0.45, y, z));
    buckets.add(resolveSpatialBucketId(zones, x - 0.45, y, z));
    buckets.add(resolveSpatialBucketId(zones, x, y, z + 0.45));
    buckets.add(resolveSpatialBucketId(zones, x, y, z - 0.45));
  }
  return Array.from(buckets);
}

/**
 * Computes the list of nearby bucket IDs around the player's current room/zone + neighboring rooms/corridors.
 */
export function collectCandidateBucketIds(
  zones: ArchitecturalZone[],
  x: number,
  y: number,
  z: number,
  out: string[],
): void {
  out.length = 0;
  out.push('global');

  const current = resolveSpatialBucketId(zones, x, y, z);
  out.push(current);

  if (y < 1.2) {
    out.push('outdoor', 'rear-boys', 'rear-girls', 'atrium-f1', 'corridor-W-f1', 'corridor-E-f1', 'left-canteen-1', 'rightwing');
  }

  const floorBand = clamp(Math.round((y - L1) / FH) + 1, 1, NF);
  out.push(
    `atrium-f${floorBand}`,
    `corridor-W-f${floorBand}`,
    `corridor-E-f${floorBand}`,
    `stairs-W-f${floorBand}`,
    `stairs-E-f${floorBand}`,
    `leftwing-f${floorBand}`,
    `rearwing-f${floorBand}`,
    'rightwing',
  );

  const searchPad = 5.5;
  for (let i = 0; i < zones.length; i++) {
    const zn = zones[i];
    if (y < zn.y0 - 1.5 || y > zn.y1 + 1.5) continue;
    if (
      x >= zn.x0 - searchPad &&
      x <= zn.x1 + searchPad &&
      z >= zn.z0 - searchPad &&
      z <= zn.z1 + searchPad
    ) {
      if (zn.id !== current) out.push(zn.id);
    }
  }
}
