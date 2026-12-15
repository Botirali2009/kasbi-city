import * as THREE from 'three';
import { clamp } from './constants';
import type { PerfStats, QualityPreset } from '../types/scene';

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
}

const SKIP_FRUSTUM_NAMES = new Set([
  'real_animated_elevator',
  'stage5_basketball_physics',
]);

/**
 * Stage 6 Performance & Optimization Manager:
 * - Precomputes exact bounding boxes/spheres on static & InstancedMesh objects to enable GPU frustum culling
 * - Applies quality-aware shadow-caster trimming (cuts shadow-pass draw calls on Medium; 0 on Low)
 * - Performs spatial zone visibility culling across Main Building, Left Wing (Library/Hall), Right Wing (Gym) & Courtyard
 * - Runs dynamic resolution scaling (drops render scale 10% if 3s avg FPS < 28, restores when > 55)
 * - Provides live F3 telemetry (FPS, frame time, draw calls, triangles, textures, geometries, est. GPU MB)
 */
export class SceneOptimizer {
  private originalCastShadow = new WeakMap<THREE.Object3D, boolean>();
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
  public applyShadowPolicy(scene: THREE.Scene, quality: QualityPreset): void {
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const orig = this.originalCastShadow.get(obj);
      if (orig === undefined) return;
      if (quality === 'high') {
        obj.castShadow = orig;
      } else if (quality === 'low') {
        obj.castShadow = false;
      } else {
        // Medium: keep shadows on major architecture, trees, cars, desks, chairs; skip tiny clutter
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
   * Spatial Zone Visibility Culling:
   * Toggles heavy wing & interior groups cleanly based on player position so off-wing wings
   * (3,000-book library, 234-seat hall, restrooms, basketball gym, lockers) cost 0 draw calls when hidden.
   */
  public updateZoneCulling(
    px: number,
    py: number,
    pz: number,
    fly: boolean,
    quality: QualityPreset,
    targets: ZoneCullingTargets,
  ): void {
    const inLeftWing = px < -22;
    const inRightWing = px > 24;
    const farOutdoors = pz > 22 || pz < -40 || px > 70 || px < -70;
    const veryFarOutdoors = pz > 42 || pz < -48 || Math.abs(px) > 74;
    const outdoorsFromMain = pz > 17 || pz < -33 || Math.abs(px) > 42;

    if (fly) {
      this.activeZone = 'Parvoz (Barchasi)';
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
    const setVis = (obj: THREE.Object3D | null | undefined, vis: boolean) => {
      if (!obj) return;
      obj.visible = vis;
      if (!vis) culled++;
    };

    // Wing-isolated heavy modules (Library, Assembly Hall, Basketball Court)
    setVis(targets.library, fly || inLeftWing);
    setVis(targets.assemblyHall, fly || inLeftWing);
    setVis(targets.basketball, fly || inRightWing);

    // Interior-only modules behind opaque walls (restrooms, PC labs, corridor lockers, elevator)
    setVis(targets.restrooms, fly || !farOutdoors);
    setVis(targets.computerLabs, fly || !farOutdoors);
    setVis(targets.corridorFurn, fly || !farOutdoors);
    setVis(targets.elevator, fly || !outdoorsFromMain);

    // Classrooms & teacher desks: visible through front windows up to z < 42 on Medium/High; culled sooner on Low
    const showClassrooms = fly || (quality === 'low' ? !outdoorsFromMain : !veryFarOutdoors);
    setVis(targets.classroomFurn, showClassrooms);
    setVis(targets.teacherBoards, showClassrooms);

    // Fine interior architectural details (baseboards, radiators, sockets, ceiling LEDs)
    setVis(targets.archDetails, fly || !veryFarOutdoors);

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
