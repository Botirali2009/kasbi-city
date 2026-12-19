import * as THREE from 'three';
import { clamp, FH, L1, NF } from '../engine/constants';
import type { RoomInfo } from '../types/scene';

export interface RoomCullChunk {
  id: string;
  group: THREE.Group;
  box: THREE.Box3;
  center: THREE.Vector3;
  floorBand: number;
  isOpenArea: boolean;
  setLod?: (distant: boolean) => void;
  currentDistant?: boolean;
}

export interface RoomBucketInfo {
  id: string;
  floorBand: number;
  isOpenArea: boolean;
}

/**
 * Maps any 3D world point (x, y, z) to its owning room in gb.rooms (with 0.65m wall-mount fallback)
 * or to a coarse corridor / atrium / stairwell / wing bucket so furniture is culled room-by-room.
 */
export function classifyRoomBucket(
  rooms: RoomInfo[],
  x: number,
  y: number,
  z: number,
): RoomBucketInfo {
  if (y < 3.8 && x >= -22.2 && x <= -1.8 && z >= -57.2 && z <= -46.8) {
    return { id: x < -12 ? 'rear-boys' : 'rear-girls', floorBand: 0, isOpenArea: true };
  }
  if (y < 0.45) {
    return { id: 'outdoor', floorBand: 0, isOpenArea: true };
  }

  const floorBand = clamp(Math.round((y - L1) / FH) + 1, 1, NF);

  // 1. Exact interior match first
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.f === floorBand && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) {
      return { id: `room-${r.id}`, floorBand, isOpenArea: false };
    }
  }

  // 2. Wall-mounted props (boards, clocks, lockers near room perimeter): nearest room within 0.65m
  let bestRoom: RoomInfo | null = null;
  let bestDistSq = 0.65 * 0.65;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.f !== floorBand) continue;
    const cx = clamp(x, r.x0, r.x1);
    const cz = clamp(z, r.z0, r.z1);
    const dx = x - cx;
    const dz = z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 <= bestDistSq) {
      bestDistSq = d2;
      bestRoom = r;
    }
  }
  if (bestRoom) {
    return { id: `room-${bestRoom.id}`, floorBand, isOpenArea: false };
  }

  // 3. Open multi-floor spaces (atrium & stairwells) stay visible across floors
  if (Math.abs(x) < 11.5 && z > -6.5 && z < 9.5) {
    return { id: `atrium-f${floorBand}`, floorBand, isOpenArea: true };
  }
  if ((x >= -28.5 && x <= -21.5) || (x >= 21.5 && x <= 28.5)) {
    return { id: `stairs-${x < 0 ? 'W' : 'E'}-f${floorBand}`, floorBand, isOpenArea: true };
  }

  // 4. Side wings & main corridor segments
  if (x < -38) {
    return { id: `leftwing-f${floorBand}`, floorBand, isOpenArea: floorBand === 1 };
  }
  if (x > 38) {
    // Double-height sports hall
    return { id: `rightwing-f${floorBand}`, floorBand, isOpenArea: true };
  }
  if (z < -8) {
    return { id: `rearwing-f${floorBand}`, floorBand, isOpenArea: false };
  }
  return { id: `corridor-${x < 0 ? 'W' : 'E'}-f${floorBand}`, floorBand, isOpenArea: false };
}

/**
 * Computes tight world bounding box/sphere on an InstancedMesh and turns Three.js frustum culling ON.
 */
export function finalizeInstancedMesh(mesh: THREE.InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere && Number.isFinite(mesh.boundingSphere.radius) && mesh.boundingSphere.radius > 0) {
    mesh.frustumCulled = true;
  }
}

const _tmpBox = new THREE.Box3();

/**
 * Builds a tight world-space RoomCullChunk record from all InstancedMesh/Mesh children inside a room group.
 */
export function buildRoomChunkRecord(
  id: string,
  floorBand: number,
  isOpenArea: boolean,
  group: THREE.Group,
  setLod?: (distant: boolean) => void,
): RoomCullChunk {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();

  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      if (!obj.boundingBox) obj.computeBoundingBox();
      if (obj.boundingBox && !obj.boundingBox.isEmpty()) {
        _tmpBox.copy(obj.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(_tmpBox);
      }
    } else if (obj instanceof THREE.Mesh && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
        _tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(_tmpBox);
      }
    }
  });

  if (!box.isEmpty()) {
    box.expandByScalar(0.35);
  }
  const center = new THREE.Vector3();
  box.getCenter(center);

  return {
    id,
    group,
    box,
    center,
    floorBand,
    isOpenArea,
    setLod,
    currentDistant: false,
  };
}
