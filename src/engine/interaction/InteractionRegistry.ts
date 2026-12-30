import * as THREE from 'three';
import type { InteractionPrompt } from '../../types/scene';
import type { CollisionBox } from '../geometryBuilder';
import type { Interactable, InteractableContext } from './types';
import { collectCandidateBucketIds, type ArchitecturalZone } from './zones';

const _targetPos = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

function rayIntersectsAabb(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  minY: number,
  maxY: number,
  tMaxLimit: number,
): number | null {
  let tmin = 0;
  let tmax = tMaxLimit;

  if (Math.abs(dx) < 1e-7) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-7) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-7) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin > 0 ? tmin : 0;
}

/**
 * Spatial-bucketed central interaction registry.
 * Selection runs at 10 Hz (every 0.1s) over the player's current & adjacent room buckets,
 * checking distance, 3D view cone alignment, and wall-AABB line-of-sight occlusion.
 */
export class InteractionRegistry {
  private byId = new Map<string, Interactable>();
  private buckets = new Map<string, Interactable[]>();
  private itemBuckets = new Map<string, string[]>();
  private updatables: Interactable[] = [];
  private colliders: CollisionBox[] = [];
  private zones: ArchitecturalZone[] = [];

  private selected: Interactable | null = null;
  private selectedDisabled = false;
  private selectAccum = 0.1;
  private dirty = true;
  private candidateBuckets: string[] = [];
  private visitGen = 0;
  private only: string | null = null;
  private visitedStamp = new Map<string, number>();

  public setSpatialData(zones: ArchitecturalZone[], colliders: CollisionBox[]): void {
    this.zones = zones;
    this.colliders = colliders;
  }

  public register(item: Interactable, bucketIds: string[] = ['global']): void {
    if (this.byId.has(item.id)) {
      this.unregister(item.id);
    }
    this.byId.set(item.id, item);
    const uniqueBuckets = bucketIds.length > 0 ? Array.from(new Set(bucketIds)) : ['global'];
    this.itemBuckets.set(item.id, uniqueBuckets);
    for (let i = 0; i < uniqueBuckets.length; i++) {
      const key = uniqueBuckets[i];
      let arr = this.buckets.get(key);
      if (!arr) {
        arr = [];
        this.buckets.set(key, arr);
      }
      arr.push(item);
    }
    if (item.update) {
      this.updatables.push(item);
    }
    this.dirty = true;
  }

  public unregister(id: string): void {
    const item = this.byId.get(id);
    if (!item) return;
    this.byId.delete(id);
    const keys = this.itemBuckets.get(id);
    if (keys) {
      for (let i = 0; i < keys.length; i++) {
        const arr = this.buckets.get(keys[i]);
        if (!arr) continue;
        const idx = arr.indexOf(item);
        if (idx !== -1) arr.splice(idx, 1);
      }
      this.itemBuckets.delete(id);
    }
    const uIdx = this.updatables.indexOf(item);
    if (uIdx !== -1) this.updatables.splice(uIdx, 1);
    if (this.selected?.id === id) this.selected = null;
    this.dirty = true;
  }

  /** On other maps only things whose id starts so can be used; the school's walls do not count there. */
  public setOnly(prefix: string | null): void {
    this.only = prefix;
    this.selected = null;
    this.dirty = true;
  }

  public invalidate(): void {
    this.dirty = true;
  }

  public getSelected(): Interactable | null {
    return this.selected;
  }

  public getPrompt(): InteractionPrompt | null {
    const item = this.selected;
    if (!item) return null;
    return {
      id: item.id,
      kind: item.kind,
      icon: item.icon,
      state: item.state,
      disabled: this.selectedDisabled,
      action: item.action,
      label: item.label,
    };
  }

  public getCountsByKind(): Record<string, number> {
    const counts: Record<string, number> = {};
    this.byId.forEach((item) => {
      counts[item.kind] = (counts[item.kind] ?? 0) + 1;
    });
    return counts;
  }

  public getTotalCount(): number {
    return this.byId.size;
  }

  public update(dt: number, ctx: InteractableContext): Interactable | null {
    for (let i = 0; i < this.updatables.length; i++) {
      this.updatables[i].update?.(dt);
    }

    if (ctx.isBusy || ctx.isFly || ctx.inElevator) {
      this.selected = null;
      this.selectedDisabled = false;
      this.selectAccum = 0.1;
      return null;
    }

    this.selectAccum += dt;
    if (this.dirty || this.selectAccum >= 0.1) {
      this.selectAccum = 0;
      this.dirty = false;
      this.selected = this.selectBest(ctx);
      this.selectedDisabled = this.selected?.isDisabled ? this.selected.isDisabled(ctx) : false;
    }
    return this.selected;
  }

  public forceSelectNow(ctx: InteractableContext): Interactable | null {
    this.dirty = false;
    this.selectAccum = 0;
    if (ctx.isBusy || ctx.isFly || ctx.inElevator) {
      this.selected = null;
      this.selectedDisabled = false;
      return null;
    }
    this.selected = this.selectBest(ctx);
    this.selectedDisabled = this.selected?.isDisabled ? this.selected.isDisabled(ctx) : false;
    return this.selected;
  }

  public trigger(ctx: InteractableContext): Interactable | null {
    if (ctx.isBusy || ctx.isFly || ctx.inElevator) return null;
    const item = this.selected ?? this.forceSelectNow(ctx);
    if (!item || !item.canUse(ctx)) return null;
    item.use(ctx);
    this.dirty = true;
    this.forceSelectNow(ctx);
    return item;
  }

  private hasLineOfSight(
    ex: number,
    ey: number,
    ez: number,
    tx: number,
    ty: number,
    tz: number,
    dist: number,
    mountIgnoreR: number,
  ): boolean {
    if (dist <= 0.35 || this.colliders.length === 0) return true;
    const invD = 1 / dist;
    const dx = (tx - ex) * invD;
    const dy = (ty - ey) * invD;
    const dz = (tz - ez) * invD;
    const maxCheck = Math.max(0.05, dist - mountIgnoreR);

    const minRx = Math.min(ex, tx);
    const maxRx = Math.max(ex, tx);
    const minRy = Math.min(ey, ty);
    const maxRy = Math.max(ey, ty);
    const minRz = Math.min(ez, tz);
    const maxRz = Math.max(ez, tz);

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      // Only tall wall/partition/cabinet colliders (>= 1.35m tall) block interaction sightlines;
      // low desks/tables/rails never stop reaching across a counter or desk to a monitor/bin/faucet.
      if (c[5] - c[4] < 1.35) continue;
      if (c[2] < minRx || c[0] > maxRx || c[3] < minRz || c[1] > maxRz || c[5] < minRy || c[4] > maxRy) {
        continue;
      }
      const hitT = rayIntersectsAabb(ex, ey, ez, dx, dy, dz, c[0], c[1], c[2], c[3], c[4], c[5], maxCheck);
      if (hitT !== null && hitT > 0.08 && hitT < maxCheck) {
        return false;
      }
    }
    return true;
  }

  private selectBest(ctx: InteractableContext): Interactable | null {
    collectCandidateBucketIds(this.zones, ctx.playerPos.x, ctx.playerFloorY + 0.8, ctx.playerPos.z, this.candidateBuckets);
    const gen = ++this.visitGen;
    let best: Interactable | null = null;
    let bestScore = -Infinity;

    for (let b = 0; b < this.candidateBuckets.length; b++) {
      const list = this.buckets.get(this.candidateBuckets[b]);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (this.visitedStamp.get(item.id) === gen) continue;
        this.visitedStamp.set(item.id, gen);

        if (this.only && !item.id.startsWith(this.only)) continue;
        if (!item.canUse(ctx)) continue;

        const pos = item.getPosition ? item.getPosition() : item.position;
        _targetPos.copy(pos);
        const dx = _targetPos.x - ctx.playerPos.x;
        const dy = _targetPos.y - ctx.playerPos.y;
        const dz = _targetPos.z - ctx.playerPos.z;
        const horizDist = Math.hypot(dx, dz);
        const dist = Math.hypot(horizDist, dy);

        // Allow slightly more vertical leeway for low floor items (trash bins, ball) and ceiling/tall boards
        if (horizDist > item.radius || Math.abs(dy) > Math.max(1.85, item.radius + 0.25)) continue;

        // If item is single-sided / wall-mounted, require player to stand on its active front side
        if (item.facingX !== undefined || item.facingZ !== undefined) {
          const frontDot =
            (ctx.playerPos.x - _targetPos.x) * (item.facingX ?? 0) +
            (ctx.playerPos.z - _targetPos.z) * (item.facingZ ?? 0);
          if (frontDot <= 0.03) continue;
        }

        if (dist > 0.05) {
          _toTarget.set(dx / dist, dy / dist, dz / dist);
          const dot = _toTarget.dot(ctx.lookDir);
          const reqDot = item.minDot ?? (horizDist < 1.1 ? 0.65 : 0.72);
          if (dot < reqDot) continue;

          if (
            !this.only &&
            !this.hasLineOfSight(
              ctx.playerPos.x,
              ctx.playerPos.y,
              ctx.playerPos.z,
              _targetPos.x,
              _targetPos.y,
              _targetPos.z,
              dist,
              item.wallMountIgnoreRadius ?? 0.08,
            )
          ) {
            continue;
          }

          const score = dot - horizDist * 0.14;
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        } else {
          const score = 1.0;
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
      }
    }

    return best;
  }

  public dispose(): void {
    this.byId.clear();
    this.buckets.clear();
    this.itemBuckets.clear();
    this.updatables = [];
    this.visitedStamp.clear();
    this.selected = null;
  }
}
