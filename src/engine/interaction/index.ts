export type { Interactable, InteractableContext } from './types';
export { InteractionRegistry } from './InteractionRegistry';
export {
  SIDE_BLOCK_ZONES,
  buildAllRoomZones,
  resolveArchitecturalZone,
  resolveSpatialBucketId,
  resolveWallMountBuckets,
  collectCandidateBucketIds,
  type ArchitecturalZone,
} from './zones';
