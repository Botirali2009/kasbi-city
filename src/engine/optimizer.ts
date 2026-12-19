import * as THREE from 'three';
import { clamp } from './constants';
import type { PerfStats, QualityPreset, RoomInfo } from '../types/scene';
import type { RoomCullChunk } from '../world/roomPartition';
import type { TreeCellRecord } from './exteriorBuilder';

export interface ZoneCullingTargets {
  archDetails?: THREE.Object3D | null;
  classroomFurn?: THREE.Object3D | null;
  teacherBoards?: THREE.Object3D | null;
  computerLabs?: THREE.Object3D | null;
  corridorFurn?: THREE.Object3D | null;
  restrooms?: THREE.Object3D | null;
  library?: THREE.Object3D | null;
  assemblyHall?: THREE.Object3D | null;
  elevator?: THREE.Object3D | null;
  basketball?: THREE.Object3D | null;
  streetYard?: THREE.Object3D | null;
}

export interface CullingInteractables {
  updateCulling: (
    frustum: THREE.Frustum,
    px: number,
    py: number,
    pz: number,
    fly: boolean,
    chunkDistance?: number,
  ) => number;
}

interface StaticChunkRecord {
  mesh: THREE.Mesh;
  box: THREE.Box3;
  wing: string;
  floorBand: number;
  isGlobal: boolean;
  interiorOnly: boolean;
  overlapsOpenShaft: boolean;
  centerX: number;
  centerZ: number;
}

const ATRIUM_CROSS_FLOOR_MATS = new Set([
  'corWall',
  'intWall',
  'corTile',
  'atriumFloor',
  'ceiling',
  'roof',
  'plinth',
  'darkSlate',
  'rail',
  'glassBalustrade',
  'stairStep',
  'stairRiser',
  'stairTread',
  'colWhite',
  'white',
  'metal',
  'wall',
  'glass',
  'blueGlass',
  'frame',
  'lamp',
  'lampWarm',
  'gymFloor',
  'gymWall',
  'court',
  'hoopBoard',
  'rubberMat',
  'ringCanvas',
  'pingPongBlue',
  'chessBoard',
  'mirror',
  'noticeBoard',
  'evacPlan',
  'facadeWhite',
  'facadeOrange',
  'facadeGrey',
  'facadeDark',
]);

const SKIP_FRUSTUM_NAMES = new Set([
  'real_animated_elevator',
  'stage5_basketball_physics',
]);

/**
 * Stage 6+ Performance & Real-Time Culling Manager:
 * - Camera view-frustum culling on spatially chunked building meshes (geometry behind the camera is skipped)
 * - Vertical floor-band & wing occlusion culling (hidden rooms/floors/wings cost 0 draw calls)
 * - Interactable door/cooler/smartboard frustum + distance culling
 * - Quality-aware shadow-caster trimming & dynamic resolution scaling
 * - Live F3 profiler telemetry
 */
export class SceneOptimizer {
  private originalCastShadow = new WeakMap<THREE.Object3D, boolean>();
  private staticChunks: StaticChunkRecord[] = [];
  private roomChunks: RoomCullChunk[] = [];
  private treeCells: TreeCellRecord[] = [];
  private groupBoxes = new Map<THREE.Object3D, THREE.Box3>();
  private elevatorShaftBox: THREE.Box3 | null = null;
  private projScreenMatrix = new THREE.Matrix4();
  private frustum = new THREE.Frustum();
  private tmpVec = new THREE.Vector3();
  private tmpPlayerVec = new THREE.Vector3();
  private lodTimer = 1.0;
  private lastPlayerRoomKey = '';

  private renderScale = 1.0;
  private dynWindowSec = 0;
  private dynWindowFrames = 0;
  private smoothFps = 60;
  private smoothFrameMs = 16.6;
  private culledGroups = 0;
  private activeZone = 'Hovli';

  // Cached GPU memory estimate (recomputed once per ~2s only while F3 panel is open -> 0 normal overhead)
  private cachedGpuMb = 0;
  private gpuMemTimer = 0;

  public getRenderScale(): number {
    return this.renderScale;
  }

  public resetRenderScale(): void {
    this.renderScale = 1.0;
    this.dynWindowSec = 0;
    this.dynWindowFrames = 0;
  }

  /** Registers spatially-chunked static meshes produced by GeometryBuilder for per-frame frustum & floor culling. */
  public registerStaticChunks(meshes: THREE.Mesh[]): void {
    this.staticChunks = [];
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      const meta = mesh.userData.staticChunk as
        | {
            box: THREE.Box3;
            matKey: string;
            wing?: string;
            floorBand: number;
            isGlobal: boolean;
            interiorOnly: boolean;
          }
        | undefined;
      if (!meta) continue;
      const b = meta.box;
      const wing = meta.wing ?? 'M';
      // Only architecture/atrium/stair/gym materials are visible across floors; classroom interiors stay floor-bound
      const canSpanFloors = ATRIUM_CROSS_FLOOR_MATS.has(meta.matKey);
      const overlapsAtrium = b.max.x >= -12.5 && b.min.x <= 12.5 && b.max.z >= -8.5 && b.min.z <= 10.5;
      const overlapsStairs =
        (b.max.x >= -34.0 && b.min.x <= -26.0) ||
        (b.max.x >= 26.0 && b.min.x <= 34.0) ||
        (b.max.x >= 0.5 && b.min.x <= 8.0 && b.min.z <= 1.5) ||
        (b.min.x <= -48.0 && b.max.x >= -39.0 && b.min.z <= -28.0) ||
        wing === 'R';
      const overlapsPublicSpine = b.max.x >= -34.0 && b.min.x <= 34.0 && b.max.z >= -4.0 && b.min.z <= 10.5;
      this.staticChunks.push({
        mesh,
        box: b,
        wing,
        floorBand: meta.floorBand,
        isGlobal: meta.isGlobal,
        interiorOnly: meta.interiorOnly,
        overlapsOpenShaft: canSpanFloors && (overlapsAtrium || overlapsStairs || overlapsPublicSpine),
        centerX: (b.min.x + b.max.x) * 0.5,
        centerZ: (b.min.z + b.max.z) * 0.5,
      });
    }
  }

  /** Computes world bounding boxes for zone groups so off-camera wings/street are frustum-culled as whole batches. */
  public registerCullingGroups(targets: ZoneCullingTargets): void {
    this.groupBoxes.clear();
    this.elevatorShaftBox = null;
    const list = Object.values(targets) as Array<THREE.Object3D | null | undefined>;
    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      if (!obj) continue;
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      if (!box.isEmpty()) {
        // Generous 2m pad accounts for small animated parts (cars, curtains, door swings)
        box.expandByScalar(2.0);
        this.groupBoxes.set(obj, box);
        if (obj === targets.elevator) {
          // Cover full vertical travel of the cab across all 3 floors
          this.elevatorShaftBox = box.clone();
          this.elevatorShaftBox.min.y = Math.min(this.elevatorShaftBox.min.y, 0);
          this.elevatorShaftBox.max.y = Math.max(this.elevatorShaftBox.max.y, 13.5);
        }
      }
    }
  }

  /** Registers per-room furniture chunks for fine-grained floor/frustum culling & >12m distant LOD. */
  public registerRoomChunks(chunks: RoomCullChunk[]): void {
    this.roomChunks = chunks;
    this.lodTimer = 1.0;
    this.lastPlayerRoomKey = '';
  }

  /** Registers 30x30m spatial tree grid cells for frustum + indoor 40m radius culling. */
  public registerTreeCells(cells: TreeCellRecord[]): void {
    this.treeCells = cells;
  }

  /**
   * Precomputes exact bounding spheres/boxes on static meshes and static InstancedMeshes
   * so Three.js frustum culling skips off-screen batches automatically.
   */
  public optimizeSceneBounds(scene: THREE.Scene, skyMesh?: THREE.Object3D): void {
    const isUnderSkipped = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (SKIP_FRUSTUM_NAMES.has(cur.name)) return true;
        cur = cur.parent;
      }
      return false;
    };

    scene.traverse((obj) => {
      if (obj === skyMesh) return;

      if (obj instanceof THREE.InstancedMesh) {
        this.originalCastShadow.set(obj, obj.castShadow);
        if (!isUnderSkipped(obj) && obj.count > 0) {
          try {
            obj.computeBoundingBox();
            obj.computeBoundingSphere();
            if (obj.boundingSphere && Number.isFinite(obj.boundingSphere.radius) && obj.boundingSphere.radius > 0) {
              obj.frustumCulled = true;
            }
          } catch {
            // Keep existing frustumCulled state if geometry has dynamic count
          }
        }
      } else if (obj instanceof THREE.Mesh) {
        this.originalCastShadow.set(obj, obj.castShadow);
        const geo = obj.geometry;
        if (geo && !geo.boundingSphere) {
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
        }
      }
    });
  }

  /**
   * Trims expensive shadow casters on Medium quality (skips tiny decorative props with small bounding radius)
   * while restoring full shadow casting on High. Low already disables shadowMap globally.
   */
  public applyShadowPolicy(scene: THREE.Scene, quality: QualityPreset, lowFollowingShadows = false): void {
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const orig = this.originalCastShadow.get(obj);
      if (orig === undefined) return;
      if (quality === 'high') {
        obj.castShadow = orig;
      } else if (quality === 'low' && !lowFollowingShadows) {
        obj.castShadow = false;
      } else {
        // Medium & Low-Polish: keep shadows on major architecture, trees, cars, desks, chairs; skip tiny clutter
        if (!orig) {
          obj.castShadow = false;
          return;
        }
        const sphere = obj instanceof THREE.InstancedMesh ? obj.boundingSphere : obj.geometry?.boundingSphere;
        const smallProp =
          !(obj instanceof THREE.InstancedMesh) && sphere !== null && sphere !== undefined && sphere.radius < 0.42;
        obj.castShadow = !smallProp;
      }
    });
  }

  /**
   * Real-time View-Frustum + Floor-Band + Zone Occlusion Culling:
   * - Extracts the active camera frustum once per frame (zero allocations).
   * - Hides static building chunks behind the camera, unseen floors while indoors, and interior rooms when far outdoors.
   * - Hides off-wing / behind-camera zone groups (library, assembly hall, gym, street, furniture) and distant interactables.
   */
  public updateFrameCulling(
    camera: THREE.PerspectiveCamera,
    px: number,
    py: number,
    pz: number,
    fly: boolean,
    quality: QualityPreset,
    targets: ZoneCullingTargets,
    interactables?: CullingInteractables | null,
    dt = 0.016,
    rooms?: RoomInfo[],
    lowFollowingShadows = false,
    chunkDistance = 1.0,
  ): void {
    const chunkScale = clamp(chunkDistance, 0.6, 1.4);
    const distScaleSq = chunkScale * chunkScale;
    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    const indoors = !fly && py >= 0.5 && Math.abs(px) < 68 && pz > -38 && pz < 10;
    const curFloor = clamp(Math.round((py - 0.75) / 3.5) + 1, 1, 3);
    const inLeftWing = px < -33.2;
    const inRightWing = px > 33.2;
    const nearLeftWing = px < -25;
    const nearRightWing = px > 25;
    const farOutdoors = pz > 22 || pz < -40 || px > 70 || px < -70;
    const veryFarOutdoors = pz > 42 || pz < -48 || Math.abs(px) > 74;
    const outdoorsFromMain = pz > 17 || pz < -33 || Math.abs(px) > 42;
    const inRearRestroom = !fly && py < 3.8 && px >= -22.4 && px <= -1.6 && pz >= -57.4 && pz <= -46.6;
    const canSeeRearRestroomInterior =
      inRearRestroom || (!indoors && px >= -42 && px <= 18 && pz >= -78 && pz <= -28);
    const shadowsActive = quality !== 'low' || lowFollowingShadows;

    if (fly) {
      this.activeZone = 'Parvoz (Barchasi)';
    } else if (inRearRestroom) {
      this.activeZone = 'Orqa hojatxona';
    } else if (inLeftWing && py >= 0.5) {
      this.activeZone = 'Chap blok (C)';
    } else if (inRightWing && py >= 0.5) {
      this.activeZone = 'Sport zali (D)';
    } else if (!outdoorsFromMain && py >= 0.5) {
      this.activeZone = 'Asosiy bino';
    } else {
      this.activeZone = farOutdoors ? "Ko'cha / Stadion" : 'Old hovli';
    }

    let culled = 0;

    // Determine player's active interior room once for static, street & closed-room wall culling
    let playerRoom: RoomInfo | null = null;
    if (indoors && !fly && rooms) {
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (r.f === curFloor && px >= r.x0 && px <= r.x1 && pz >= r.z0 && pz <= r.z1) {
          playerRoom = r;
          break;
        }
      }
    }
    const nearAtrium = Math.abs(px) < 16.5 && pz > -9.0 && pz < 12.5;
    const nearLeftStairs = px >= -48.5 && px <= -39.5 && pz < -28.0;

    // 1. Static chunked building geometry: strict view-cone + vertical floor-band + wing occlusion culling
    for (let i = 0; i < this.staticChunks.length; i++) {
      const ch = this.staticChunks[i];
      if (ch.isGlobal) {
        ch.mesh.visible = true;
        continue;
      }

      // Vertical floor, off-wing interior & far-outdoor occlusion
      if (!fly) {
        if (ch.wing === 'W') {
          if (ch.interiorOnly && !canSeeRearRestroomInterior) {
            ch.mesh.visible = false;
            culled++;
            continue;
          }
        } else if (indoors) {
          const closedMainRoom = playerRoom !== null && !inRightWing && !inLeftWing;
          // Only hide roof chunks (floorBand === 4) when safely enclosed inside a lower-floor main room;
          // in corridors, stairwells, or atrium, keep roofs visible so looking up/along stairwells never leaks sky.
          if (
            ch.floorBand === 4 &&
            closedMainRoom &&
            curFloor <= 2 &&
            ch.wing !== 'R' &&
            !(inLeftWing && curFloor >= 2 && ch.wing === 'L')
          ) {
            ch.mesh.visible = false;
            culled++;
            continue;
          }
          // Wing isolation: hide enclosed side-wing interiors when in main building,
          // while keeping exterior (!interiorOnly) shells visible from corridors/stairwells/windows.
          if (ch.wing === 'L' && !inLeftWing && ((ch.interiorOnly && (closedMainRoom || px > -28)) || (closedMainRoom && px > -12))) {
            ch.mesh.visible = false;
            culled++;
            continue;
          }
          if (ch.wing === 'R' && !inRightWing && ((ch.interiorOnly && (closedMainRoom || px < 28)) || (closedMainRoom && px < 12))) {
            ch.mesh.visible = false;
            culled++;
            continue;
          }
          // Floor-band culling:
          // - Inside a closed main-building room (closedMainRoom), ceilings/walls hide other floors completely
          // - In corridors/stairs/atrium (!playerRoom), keep !interiorOnly shell solid and keep open-shaft/corridor spine meshes
          if (ch.floorBand >= 1 && ch.floorBand <= 3 && ch.floorBand !== curFloor) {
            if (closedMainRoom) {
              ch.mesh.visible = false;
              culled++;
              continue;
            }
            if (ch.interiorOnly) {
              const keepRightWing = inRightWing && ch.wing === 'R'; // 8.6m double-height Sports Hall
              const keepLeftUpper = inLeftWing && ch.wing === 'L' && curFloor >= 2 && (ch.floorBand === 2 || ch.floorBand === 3); // 8.4m Faollar zali
              const keepLeftStairs = nearLeftStairs && ch.wing === 'L';
              const canSeeAcrossFloors =
                keepRightWing ||
                keepLeftUpper ||
                keepLeftStairs ||
                (!playerRoom && ch.overlapsOpenShaft);
              if (!canSeeAcrossFloors) {
                ch.mesh.visible = false;
                culled++;
                continue;
              }
            }
          }
        } else if (ch.interiorOnly && (veryFarOutdoors || (quality === 'low' && (pz > 38 || pz < -44 || Math.abs(px) > 74)))) {
          ch.mesh.visible = false;
          culled++;
          continue;
        }
      }

      // Camera frustum test: skip chunks outside view cone (keep close exterior shadow-casters on Medium/High)
      let vis = this.frustum.intersectsBox(ch.box);
      if (!vis && shadowsActive && !ch.interiorOnly && ch.mesh.castShadow) {
        const dx = ch.centerX - px;
        const dz = ch.centerZ - pz;
        if (dx * dx + dz * dz < 22 * 22) {
          vis = true;
        }
      }

      ch.mesh.visible = vis;
      if (!vis) culled++;
    }

    // 2. Heavy zone groups: wing/distance rules combined with whole-group frustum check
    const setVis = (obj: THREE.Object3D | null | undefined, allowed: boolean, allowFrustumCull = true) => {
      if (!obj) return;
      let vis = allowed;
      if (vis && allowFrustumCull) {
        const box = this.groupBoxes.get(obj);
        if (box && !this.frustum.intersectsBox(box)) {
          vis = false;
        }
      }
      obj.visible = vis;
      if (!vis) culled++;
    };

    // Wing-isolated heavy modules (Library, Assembly Hall, Basketball Court)
    setVis(targets.library, fly || nearLeftWing, true);
    setVis(targets.assemblyHall, fly || nearLeftWing, true);
    setVis(targets.basketball, fly || nearRightWing, true);

    // Interior-only modules behind opaque walls (restrooms, PC labs, corridor lockers, elevator)
    setVis(targets.restrooms, fly || !farOutdoors || canSeeRearRestroomInterior, true);
    setVis(targets.computerLabs, fly || !farOutdoors, true);
    setVis(targets.corridorFurn, fly || !farOutdoors, true);

    // Elevator: scoped to central atrium proximity + shaft frustum check (never modifies elevator.ts)
    if (targets.elevator) {
      let elevVis = fly || (!outdoorsFromMain && nearAtrium);
      if (elevVis && !fly && this.elevatorShaftBox) {
        this.tmpPlayerVec.set(px, py + 1.4, pz);
        this.elevatorShaftBox.clampPoint(this.tmpPlayerVec, this.tmpVec);
        const elevDistSq = this.tmpVec.distanceToSquared(this.tmpPlayerVec);
        if (elevDistSq > 4.0) {
          elevVis = this.frustum.intersectsBox(this.elevatorShaftBox);
        }
      }
      targets.elevator.visible = elevVis;
      if (!elevVis) culled++;
    }

    // Classrooms & teacher desks: always visible indoors across all wings (even Low quality!), and through front windows outdoors
    const showClassrooms = fly || indoors || (quality === 'low' ? !outdoorsFromMain : !veryFarOutdoors);
    setVis(targets.classroomFurn, showClassrooms, true);
    setVis(targets.teacherBoards, showClassrooms, true);

    // Fine interior architectural details (baseboards, radiators, sockets, ceiling LEDs)
    setVis(targets.archDetails, fly || !veryFarOutdoors || canSeeRearRestroomInterior, true);

    // Street & front yard (cars, benches, streetlamps): skipped when indoors away from front windows
    const showStreet = fly || !(indoors && pz < 1.5);
    setVis(targets.streetYard, showStreet, true);

    // 3. Per-room furniture chunks: floor-band + wall-occlusion + camera frustum culling + 0.25s/room-change >12m LOD
    if (this.roomChunks.length > 0) {
      this.tmpPlayerVec.set(px, py + 1.5, pz);
      const playerRoomSuffix = playerRoom ? `room-${playerRoom.id}` : '';
      const CORRIDOR_ROOM_DIST_SQ = (quality === 'low' ? 4.5 * 4.5 : 7.5 * 7.5) * distScaleSq;

      for (let i = 0; i < this.roomChunks.length; i++) {
        const chunk = this.roomChunks[i];

        // Preserve wing isolation if chunk wraps a whole wing module (e.g. library)
        if (!fly && chunk.group === targets.library && !inLeftWing) {
          chunk.group.visible = false;
          culled++;
          continue;
        }

        if (!fly && indoors) {
          // Floor-band culling (open atrium / stairwells stay visible across floors when in corridor/atrium)
          if (chunk.floorBand >= 1 && chunk.floorBand <= 3 && chunk.floorBand !== curFloor && !chunk.isOpenArea) {
            chunk.group.visible = false;
            culled++;
            continue;
          }
          // Wing & behind-building outdoor restroom isolation
          if (chunk.floorBand === 0) {
            chunk.group.visible = false;
            culled++;
            continue;
          }
          const viewingLeftCanteen =
            chunk.id === 'leftwing-f1' && curFloor === 1 && px < -22;
          if (chunk.id.includes('leftwing') && !inLeftWing && !viewingLeftCanteen) {
            chunk.group.visible = false;
            culled++;
            continue;
          }
          if (chunk.id.includes('rightwing') && !inRightWing) {
            chunk.group.visible = false;
            culled++;
            continue;
          }

          // Closed-room wall occlusion: opaque classroom/lab/restroom walls hide furniture in other closed rooms
          if (playerRoom) {
            const isOwnRoom = playerRoomSuffix !== '' && chunk.id.endsWith(playerRoomSuffix);
            if (!isOwnRoom) {
              chunk.group.visible = false;
              culled++;
              continue;
            }
          } else if (!chunk.isOpenArea && chunk.id.includes('room-')) {
            chunk.box.clampPoint(this.tmpPlayerVec, this.tmpVec);
            const dSq = this.tmpVec.distanceToSquared(this.tmpPlayerVec);
            if (dSq > CORRIDOR_ROOM_DIST_SQ) {
              chunk.group.visible = false;
              culled++;
              continue;
            }
          }
        } else if (!fly && !indoors) {
          const isRearBucket = chunk.id === 'rear-boys' || chunk.id === 'rear-girls';
          if (isRearBucket) {
            if (!canSeeRearRestroomInterior) {
              chunk.group.visible = false;
              culled++;
              continue;
            }
          } else if (outdoorsFromMain && chunk.floorBand >= 1) {
            chunk.group.visible = false;
            culled++;
            continue;
          }
        }

        const vis = this.frustum.intersectsBox(chunk.box);
        chunk.group.visible = vis;
        if (!vis) culled++;
      }

      // Compute current room key so LOD refreshes immediately on room change or every 0.25s (never every frame)
      const roomKey = playerRoom ? `r${playerRoom.id}` : indoors ? `f${curFloor}` : 'out';
      this.lodTimer += dt;
      if (roomKey !== this.lastPlayerRoomKey || this.lodTimer >= 0.25) {
        this.lodTimer = 0;
        this.lastPlayerRoomKey = roomKey;
        const DIST_SQ = 12 * 12 * distScaleSq;
        for (let i = 0; i < this.roomChunks.length; i++) {
          const chunk = this.roomChunks[i];
          if (!chunk.setLod) continue;
          chunk.box.clampPoint(this.tmpPlayerVec, this.tmpVec);
          const distSq = this.tmpVec.distanceToSquared(this.tmpPlayerVec);
          const wantDistant = distSq > DIST_SQ;
          if (chunk.currentDistant !== wantDistant) {
            chunk.currentDistant = wantDistant;
            chunk.setLod(wantDistant);
          }
        }
      }
    }

    // 4. 30x30m Tree Grid Cells: frustum culling + indoor 40m radius limit (keeps trees visible through windows)
    if (this.treeCells.length > 0) {
      const INDOOR_TREE_R2 = 40 * 40 * distScaleSq;
      const OUTDOOR_TREE_R2 = 155 * 155 * distScaleSq;
      const SHADOW_TREE_R2 = 18 * 18;
      for (let i = 0; i < this.treeCells.length; i++) {
        const cell = this.treeCells[i];
        let vis = this.frustum.intersectsBox(cell.box);
        if (vis && !fly) {
          const cx = clamp(px, cell.box.min.x, cell.box.max.x);
          const cz = clamp(pz, cell.box.min.z, cell.box.max.z);
          const dx = cx - px;
          const dz = cz - pz;
          const d2 = dx * dx + dz * dz;
          if (indoors ? d2 > INDOOR_TREE_R2 : d2 > OUTDOOR_TREE_R2) {
            vis = false;
          }
        } else if (!vis && shadowsActive && !indoors) {
          const cx = clamp(px, cell.box.min.x, cell.box.max.x);
          const cz = clamp(pz, cell.box.min.z, cell.box.max.z);
          const dx = cx - px;
          const dz = cz - pz;
          if (dx * dx + dz * dz < SHADOW_TREE_R2) {
            vis = true;
          }
        }
        cell.group.visible = vis;
        if (!vis) culled++;
      }
    }

    // 5. Interactables (doors, water coolers, smartboards)
    if (interactables) {
      culled += interactables.updateCulling(this.frustum, px, py, pz, fly, chunkScale);
    }

    this.culledGroups = culled;
  }

  /**
   * Samples frame timing and runs Stage 6 Dynamic Resolution Scaling:
   * - If 3s avg FPS < 28 -> lowers render scale by 10% (min 0.65)
   * - If 3s avg FPS > 55 -> restores render scale by +10% (max 1.0)
   * Returns new renderScale when changed, otherwise null.
   */
  public sampleFrame(rawDt: number, paused: boolean, isSoftwareGl: boolean): number | null {
    const clampedDt = clamp(rawDt, 0.001, 0.25);
    const instFps = 1 / clampedDt;
    this.smoothFps += (instFps - this.smoothFps) * 0.08;
    this.smoothFrameMs += (clampedDt * 1000 - this.smoothFrameMs) * 0.08;

    if (paused || isSoftwareGl || document.hidden || rawDt > 0.5) {
      return null;
    }

    this.dynWindowSec += rawDt;
    this.dynWindowFrames += 1;
    if (this.dynWindowSec < 3.0) return null;

    const avgFps = this.dynWindowFrames / this.dynWindowSec;
    this.dynWindowSec = 0;
    this.dynWindowFrames = 0;

    if (avgFps < 28 && this.renderScale > 0.66) {
      this.renderScale = Math.max(0.65, Number((this.renderScale - 0.1).toFixed(2)));
      return this.renderScale;
    }
    if (avgFps > 55 && this.renderScale < 0.99) {
      this.renderScale = Math.min(1.0, Number((this.renderScale + 0.1).toFixed(2)));
      return this.renderScale;
    }
    return null;
  }

  /** Computes estimated GPU VRAM usage (textures + geometry buffers) in MB. */
  private estimateGpuMemoryMb(scene: THREE.Scene): number {
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenTex = new Set<THREE.Texture>();
    let bytes = 0;

    const addTex = (tex: unknown) => {
      if (!(tex instanceof THREE.Texture) || seenTex.has(tex)) return;
      seenTex.add(tex);
      const img = tex.image as { width?: number; height?: number } | undefined;
      const w = img?.width ?? 256;
      const h = img?.height ?? 256;
      const bpp = tex.type === THREE.FloatType ? 16 : tex.type === THREE.HalfFloatType ? 8 : 4;
      const mipFactor = tex.generateMipmaps ? 1.33 : 1.0;
      bytes += w * h * bpp * mipFactor;
    };

    const addMat = (mat: THREE.Material) => {
      const m = mat as unknown as Record<string, unknown>;
      addTex(m.map);
      addTex(m.normalMap);
      addTex(m.roughnessMap);
      addTex(m.aoMap);
      addTex(m.metalnessMap);
      addTex(m.emissiveMap);
      addTex(m.bumpMap);
      addTex(m.alphaMap);
    };

    addTex(scene.environment);
    addTex(scene.background);

    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !seenGeo.has(obj.geometry)) {
          seenGeo.add(obj.geometry);
          const attrs = obj.geometry.attributes;
          for (const key in attrs) {
            const attr = attrs[key];
            if (attr && 'array' in attr && attr.array) {
              bytes += attr.array.byteLength;
            }
          }
          if (obj.geometry.index?.array) {
            bytes += obj.geometry.index.array.byteLength;
          }
        }
        if (obj instanceof THREE.InstancedMesh && obj.instanceMatrix?.array) {
          bytes += obj.instanceMatrix.array.byteLength;
        }
        if (Array.isArray(obj.material)) obj.material.forEach(addMat);
        else if (obj.material) addMat(obj.material);
      }
    });

    return Number((bytes / (1024 * 1024)).toFixed(1));
  }

  public readPerfStats(renderer: THREE.WebGLRenderer, scene: THREE.Scene, dt: number): PerfStats {
    this.gpuMemTimer -= dt;
    if (this.gpuMemTimer <= 0) {
      this.gpuMemTimer = 1.8;
      this.cachedGpuMb = this.estimateGpuMemoryMb(scene);
    }
    return {
      fps: Math.round(this.smoothFps),
      frameMs: Number(this.smoothFrameMs.toFixed(1)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries,
      gpuMemMb: this.cachedGpuMb,
      renderScalePct: Math.round(this.renderScale * 100),
      culledGroups: this.culledGroups,
      activeZone: this.activeZone,
    };
  }
}
