import type * as THREE from 'three';
import type { InteractionIconName, InteractionKind } from '../../types/scene';

export interface InteractableContext {
  playerPos: THREE.Vector3;
  playerFloorY: number;
  lookDir: THREE.Vector3;
  isFly: boolean;
  isBusy: boolean;
  inElevator: boolean;
  heldItem: 'cup' | 'extinguisher' | 'book' | 'journal' | null;
  basketballHolding: boolean;
  currentZoneId: string;
}

export interface Interactable {
  id: string;
  kind: InteractionKind;
  position: THREE.Vector3;
  radius: number;
  icon: InteractionIconName;
  action: string;
  label: string;
  state?: string;
  minDot?: number;
  wallMountIgnoreRadius?: number;
  facingX?: number;
  facingZ?: number;
  getPosition?: () => THREE.Vector3;
  canUse: (ctx: InteractableContext) => boolean;
  isDisabled?: (ctx: InteractableContext) => boolean;
  use: (ctx: InteractableContext) => void;
  update?: (dt: number) => void;
}
