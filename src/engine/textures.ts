import * as THREE from 'three';
import type { QualityPreset } from '../types/scene';

export type TextureResolution = '1k' | '2k';

export type ExternalPbrKey =
  | 'plaster'
  | 'terrazzo'
  | 'laminate'
  | 'restroom'
  | 'ceiling'
  | 'facade'
  | 'concrete'
  | 'asphalt'
  | 'paving'
  | 'grass';

export interface ExternalPbrConfig {
  /** Folder under /textures/<folder>/ */
  folder: string;
  /** Physical world-space size (in meters) covered by one full texture tile */
  tileMeters: number;
  /** Optional channels (defaults to albedo + normal + roughness + ao) */
  hasMetalness?: boolean;
}

export interface LoadedPbrSet {
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  aoMap?: THREE.Texture;
  metalnessMap?: THREE.Texture;
}

export interface MaterialBindOptions {
  /** Override tile scale (meters per repeat) if different from preset default */
  tileMeters?: number;
  /** Apply tint color when external albedo loads (useful for facade terracotta/grey/ivory variants) */
  tintHex?: number;
  /** Calibrated roughness multiplier (multiplied with roughnessMap) */
  roughness?: number;
  /** Calibrated normal map intensity */
  normalScale?: number;
  /** Calibrated ambient occlusion map intensity */
  aoMapIntensity?: number;
  /** Optional metalness value */
  metalness?: number;
  /** Optional envMapIntensity value */
  envMapIntensity?: number;
  /** Skip overriding albedo map (keep procedural albedo, e.g. wainscoting or painted line pattern, while using real PBR normal/rough/ao) */
  keepProceduralAlbedo?: boolean;
}

/**
 * Physical meter-scale configuration for all 10 CC0 Poly Haven PBR texture sets
 * stored in public/textures/<folder>/{albedo,normal,roughness,ao}_{1k|2k}.webp.
 */
export const EXTERNAL_PBR_CATALOG: Record<ExternalPbrKey, ExternalPbrConfig> = {
  plaster: { folder: 'plaster', tileMeters: 1.8 },
  terrazzo: { folder: 'terrazzo', tileMeters: 1.8 }, // 3x3 60cm terrazzo tiles per 1.8m
  laminate: { folder: 'laminate', tileMeters: 1.6 },
  restroom: { folder: 'restroom', tileMeters: 1.0 }, // 20x20cm ceramic tiles (5x5 per 1m)
  ceiling: { folder: 'ceiling', tileMeters: 1.8 }, // 60x60cm Armstrong acoustic ceiling panels
  facade: { folder: 'facade', tileMeters: 2.0 },
  concrete: { folder: 'concrete', tileMeters: 2.0 },
  asphalt: { folder: 'asphalt', tileMeters: 2.6 },
  paving: { folder: 'paving', tileMeters: 1.6 }, // Interlocking courtyard bruschatka pavers
  grass: { folder: 'grass', tileMeters: 2.4 },
};

export function resolutionForQuality(quality: QualityPreset): TextureResolution {
  return quality === 'high' ? '2k' : '1k';
}

interface BindingRecord {
  key: ExternalPbrKey;
  material: THREE.MeshStandardMaterial;
  opts: MaterialBindOptions;
}

/**
 * Manages asynchronous loading, caching, resolution switching (1k/2k),
 * anisotropy scaling, and automatic canvas-fallback preservation for PBR texture sets.
 */
export class PbrTextureManager {
  private loader = new THREE.TextureLoader();
  private resolution: TextureResolution;
  private anisotropy: number;
  private disposed = false;
  private generation = 0;

  private loadedTextures: THREE.Texture[] = [];
  private bindings: BindingRecord[] = [];
  private cache = new Map<string, Promise<LoadedPbrSet>>();

  constructor(quality: QualityPreset, anisotropy: number) {
    this.resolution = resolutionForQuality(quality);
    this.anisotropy = anisotropy;
  }

  private configureTexture(tex: THREE.Texture, isColor: boolean, tileMeters: number): THREE.Texture {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const rep = 1 / Math.max(0.1, tileMeters);
    tex.repeat.set(rep, rep);
    tex.anisotropy = this.anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  private loadSingle(url: string, isColor: boolean, tileMeters: number): Promise<THREE.Texture | undefined> {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (tex) => {
          if (this.disposed) {
            tex.dispose();
            resolve(undefined);
            return;
          }
          this.configureTexture(tex, isColor, tileMeters);
          this.loadedTextures.push(tex);
          resolve(tex);
        },
        undefined,
        () => {
          // Graceful fallback: leave existing procedural canvas texture intact
          resolve(undefined);
        },
      );
    });
  }

  /**
   * Loads (or returns cached) a full PBR set (albedo, normal, roughness, ao, optional metalness)
   * for the given surface key and resolution.
   */
  public loadSet(key: ExternalPbrKey, tileMetersOverride?: number): Promise<LoadedPbrSet> {
    const cfg = EXTERNAL_PBR_CATALOG[key];
    const tileMeters = tileMetersOverride ?? cfg.tileMeters;
    const cacheKey = `${key}@${this.resolution}@${tileMeters.toFixed(2)}`;
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const base = `/textures/${cfg.folder}`;
    const res = this.resolution;

    const promise = Promise.all([
      this.loadSingle(`${base}/albedo_${res}.webp`, true, tileMeters),
      this.loadSingle(`${base}/normal_${res}.webp`, false, tileMeters),
      this.loadSingle(`${base}/roughness_${res}.webp`, false, tileMeters),
      this.loadSingle(`${base}/ao_${res}.webp`, false, tileMeters),
      cfg.hasMetalness ? this.loadSingle(`${base}/metalness_${res}.webp`, false, tileMeters) : Promise.resolve(undefined),
    ]).then(([map, normalMap, roughnessMap, aoMap, metalnessMap]) => ({
      map,
      normalMap,
      roughnessMap,
      aoMap,
      metalnessMap,
    }));

    this.cache.set(cacheKey, promise);
    return promise;
  }

  /**
   * Binds an external CC0 PBR texture set onto an existing MeshStandardMaterial.
   * The material renders immediately with its procedural fallback until WebP maps finish loading.
   */
  public bindMaterial(key: ExternalPbrKey, material: THREE.MeshStandardMaterial, opts: MaterialBindOptions = {}): void {
    const record: BindingRecord = { key, material, opts };
    this.bindings.push(record);
    this.applyBinding(record, this.generation);
  }

  private applyBinding(record: BindingRecord, gen: number): void {
    const { key, material, opts } = record;
    this.loadSet(key, opts.tileMeters).then((set) => {
      if (this.disposed || gen !== this.generation) return;
      let changed = false;

      if (!opts.keepProceduralAlbedo && set.map) {
        material.map = set.map;
        if (opts.tintHex !== undefined) {
          material.color.setHex(opts.tintHex);
        }
        changed = true;
      }
      if (set.normalMap) {
        material.normalMap = set.normalMap;
        if (opts.normalScale !== undefined) {
          material.normalScale.set(opts.normalScale, opts.normalScale);
        }
        changed = true;
      }
      if (set.roughnessMap) {
        material.roughnessMap = set.roughnessMap;
        material.roughness = opts.roughness ?? 1.0;
        changed = true;
      }
      if (set.aoMap) {
        material.aoMap = set.aoMap;
        material.aoMapIntensity = opts.aoMapIntensity ?? 0.65;
        changed = true;
      }
      if (set.metalnessMap) {
        material.metalnessMap = set.metalnessMap;
        changed = true;
      }
      if (opts.metalness !== undefined) {
        material.metalness = opts.metalness;
      }
      if (opts.envMapIntensity !== undefined) {
        material.envMapIntensity = opts.envMapIntensity;
      }
      if (changed) {
        material.needsUpdate = true;
      }
    });
  }

  /** Updates texture anisotropy across all loaded PBR maps. */
  public setAnisotropy(level: number): void {
    this.anisotropy = level;
    for (let i = 0; i < this.loadedTextures.length; i++) {
      this.loadedTextures[i].anisotropy = level;
      this.loadedTextures[i].needsUpdate = true;
    }
  }

  /** Switches texture resolution (1k <-> 2k) when quality preset changes. */
  public setQuality(quality: QualityPreset, anisotropy: number): void {
    this.anisotropy = anisotropy;
    const nextRes = resolutionForQuality(quality);
    if (nextRes === this.resolution) {
      this.setAnisotropy(anisotropy);
      return;
    }

    const oldTextures = this.loadedTextures;
    this.loadedTextures = [];
    this.cache.clear();
    this.resolution = nextRes;
    this.generation++;
    const gen = this.generation;

    for (let i = 0; i < this.bindings.length; i++) {
      this.applyBinding(this.bindings[i], gen);
    }

    // Dispose old GPU textures shortly after replacement sets start binding
    window.setTimeout(() => {
      if (this.disposed) return;
      for (let i = 0; i < oldTextures.length; i++) {
        oldTextures[i].dispose();
      }
    }, 1500);
  }

  public dispose(): void {
    this.disposed = true;
    this.generation++;
    this.cache.clear();
    this.bindings = [];
    for (let i = 0; i < this.loadedTextures.length; i++) {
      this.loadedTextures[i].dispose();
    }
    this.loadedTextures = [];
  }
}
