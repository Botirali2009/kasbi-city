import { getKtx2Loader } from './assetLoaders';
import { isTouchDevice } from './deviceTier';
import * as THREE from 'three';
import type { QualityPreset } from '../types/scene';

export type TextureResolution = '2k' | '1k' | '512';
const SMALLER: Record<TextureResolution, TextureResolution> = { '2k': '1k', '1k': '512', '512': '512' };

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
  folder: string;
  tileMeters: number;
  hasMetalness?: boolean;
}

export interface MaterialBindOptions {
  tileMeters?: number;
  tintHex?: number;
  /** Linear multiplier for pictures that are darker than the real thing; may go above 1. */
  tint?: readonly [number, number, number];
  roughness?: number;
  normalScale?: number;
  aoMapIntensity?: number;
  metalness?: number;
  envMapIntensity?: number;
  keepProceduralAlbedo?: boolean;
}

export const EXTERNAL_PBR_CATALOG: Record<ExternalPbrKey, ExternalPbrConfig> = {
  plaster: { folder: 'plaster', tileMeters: 1.8 },
  terrazzo: { folder: 'terrazzo', tileMeters: 1.8 },
  laminate: { folder: 'laminate', tileMeters: 1.6 },
  restroom: { folder: 'restroom', tileMeters: 1.0 },
  ceiling: { folder: 'ceiling', tileMeters: 1.8 },
  facade: { folder: 'facade', tileMeters: 2.0 },
  concrete: { folder: 'concrete', tileMeters: 2.0 },
  asphalt: { folder: 'asphalt', tileMeters: 2.6 },
  paving: { folder: 'paving', tileMeters: 1.6 },
  grass: { folder: 'grass', tileMeters: 2.4 },
};

const OUTDOOR_PRIORITY: ExternalPbrKey[] = [
  'paving',
  'facade',
  'grass',
  'asphalt',
  'concrete',
  'terrazzo',
  'plaster',
  'laminate',
  'ceiling',
  'restroom',
];

const INDOOR_PRIORITY: ExternalPbrKey[] = [
  'plaster',
  'terrazzo',
  'laminate',
  'ceiling',
  'restroom',
  'concrete',
  'facade',
  'paving',
  'grass',
  'asphalt',
];

type ChannelKind = 'albedo' | 'normal' | 'roughness' | 'ao' | 'metalness';

interface MaterialSnapshot {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  aoMap: THREE.Texture | null;
  metalnessMap: THREE.Texture | null;
  colorHex: number;
  roughness: number;
  metalness: number;
  normalScaleX: number;
  normalScaleY: number;
  aoMapIntensity: number;
  envMapIntensity: number;
}

interface BindingRecord {
  key: ExternalPbrKey;
  material: THREE.MeshStandardMaterial;
  opts: MaterialBindOptions;
  snapshot: MaterialSnapshot;
}

interface DownloadTask {
  gen: number;
  key: ExternalPbrKey;
  channel: ChannelKind;
  url: string;
  isColor: boolean;
  tileMeters: number;
  priority: number;
}

interface PendingGpuUpload {
  gen: number;
  key: ExternalPbrKey;
  channel: ChannelKind;
  tileMeters: number;
  texture: THREE.Texture;
}

export function resolutionForQuality(quality: QualityPreset): TextureResolution | null {
  if (quality === 'low') return null;
  // Phones get the quarter-size copy: on a small screen the difference does not show, in memory it does.
  if (isTouchDevice()) return '512';
  return quality === 'high' ? '2k' : '1k';
}

/**
 * Progressive, memory-safe PBR texture manager:
 * - Low quality: loads 0 external textures (keeps instant procedural canvas maps).
 * - Medium quality: loads 1k (phones: 512) KTX2 PBR maps in a priority queue (max 2 concurrent fetches).
 * - High quality: loads 2k KTX2 PBR maps in a priority queue (max 2 concurrent fetches).
 * - GPU uploads are staggered via tickUploads(renderer) at max 2 textures/frame (renderer.initTexture)
 *   to eliminate frame freezes on integrated laptop GPUs.
 * - Switching quality cleanly disposes previous external GPU textures and restores procedural
 *   fallbacks when downgrading to Low.
 */
export class PbrTextureManager {
  private quality: QualityPreset;
  private resolution: TextureResolution | null;
  private anisotropy: number;
  private isIndoors = false;
  private disposed = false;
  private generation = 0;

  private readonly MAX_CONCURRENT = 6;
  private activeDownloads = 0;
  private failedCount = 0;
  private downloadQueue: DownloadTask[] = [];
  private uploadQueue: PendingGpuUpload[] = [];
  private loadedTextures: THREE.Texture[] = [];
  private appliedCache = new Map<string, THREE.Texture>();
  private queuedKeys = new Set<string>();
  private bindings: BindingRecord[] = [];

  constructor(quality: QualityPreset, anisotropy: number) {
    this.quality = quality;
    this.resolution = resolutionForQuality(quality);
    this.anisotropy = anisotropy;
  }

  private captureSnapshot(material: THREE.MeshStandardMaterial): MaterialSnapshot {
    return {
      map: material.map,
      normalMap: material.normalMap,
      roughnessMap: material.roughnessMap,
      aoMap: material.aoMap,
      metalnessMap: material.metalnessMap,
      colorHex: material.color.getHex(),
      roughness: material.roughness,
      metalness: material.metalness,
      normalScaleX: material.normalScale.x,
      normalScaleY: material.normalScale.y,
      aoMapIntensity: material.aoMapIntensity,
      envMapIntensity: material.envMapIntensity,
    };
  }

  private restoreSnapshot(record: BindingRecord): void {
    const { material, snapshot } = record;
    material.map = snapshot.map;
    material.normalMap = snapshot.normalMap;
    material.roughnessMap = snapshot.roughnessMap;
    material.aoMap = snapshot.aoMap;
    material.metalnessMap = snapshot.metalnessMap;
    material.color.setHex(snapshot.colorHex);
    material.roughness = snapshot.roughness;
    material.metalness = snapshot.metalness;
    material.normalScale.set(snapshot.normalScaleX, snapshot.normalScaleY);
    material.aoMapIntensity = snapshot.aoMapIntensity;
    material.envMapIntensity = snapshot.envMapIntensity;
    material.needsUpdate = true;
  }

  private configureTexture(tex: THREE.Texture, isColor: boolean, tileMeters: number): THREE.Texture {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const rep = 1 / Math.max(0.1, tileMeters);
    tex.repeat.set(rep, rep);
    tex.anisotropy = this.anisotropy;
    // The mip levels are inside the file.
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  private priorityOf(key: ExternalPbrKey, channel: ChannelKind): number {
    const order = this.isIndoors ? INDOOR_PRIORITY : OUTDOOR_PRIORITY;
    const idx = order.indexOf(key);
    const base = (idx === -1 ? 20 : idx) * 10;
    // Load albedo & normal first so surfaces visually sharpen immediately, then roughness & ao
    const chOff =
      channel === 'albedo' ? 0 : channel === 'normal' ? 1 : channel === 'roughness' ? 2 : channel === 'ao' ? 3 : 4;
    return base + chOff;
  }

  /**
   * Registers a material for external PBR enhancement.
   * On Low quality, nothing is downloaded and the existing canvas fallback stays active.
   */
  public bindMaterial(key: ExternalPbrKey, material: THREE.MeshStandardMaterial, opts: MaterialBindOptions = {}): void {
    const record: BindingRecord = {
      key,
      material,
      opts,
      snapshot: this.captureSnapshot(material),
    };
    this.bindings.push(record);
    if (this.resolution) {
      this.enqueueForRecord(record, this.generation);
      this.pumpDownloads();
    }
  }

  /** Updates location hint so nearby materials (outdoor vs indoor) download first. */
  public setLocationHint(isIndoors: boolean): void {
    if (this.isIndoors === isIndoors) return;
    this.isIndoors = isIndoors;
    if (this.downloadQueue.length > 1) {
      for (let i = 0; i < this.downloadQueue.length; i++) {
        const t = this.downloadQueue[i];
        t.priority = this.priorityOf(t.key, t.channel);
      }
      this.downloadQueue.sort((a, b) => a.priority - b.priority);
    }
  }

  private enqueueForRecord(record: BindingRecord, gen: number): void {
    const res = this.resolution;
    if (!res) return;
    const cfg = EXTERNAL_PBR_CATALOG[record.key];
    const tileMeters = record.opts.tileMeters ?? cfg.tileMeters;
    const base = `/textures/${cfg.folder}`;
    const channels: Array<{ ch: ChannelKind; isColor: boolean }> = [
      ...(record.opts.keepProceduralAlbedo ? [] : [{ ch: 'albedo' as const, isColor: true }]),
      { ch: 'normal', isColor: false },
      { ch: 'roughness', isColor: false },
      { ch: 'ao', isColor: false },
      ...(cfg.hasMetalness ? [{ ch: 'metalness' as const, isColor: false }] : []),
    ];

    for (let i = 0; i < channels.length; i++) {
      const { ch, isColor } = channels[i];
      const cacheKey = `${record.key}|${ch}|${tileMeters.toFixed(2)}`;
      const existing = this.appliedCache.get(cacheKey);
      if (existing) {
        this.applyChannelToBinding(record, ch, existing);
        continue;
      }
      if (this.queuedKeys.has(cacheKey)) continue;
      this.queuedKeys.add(cacheKey);
      this.downloadQueue.push({
        gen,
        key: record.key,
        channel: ch,
        // Shading maps are blurry by nature: half the size of the colour map looks the same.
        url: `${base}/${ch}_${ch === 'ao' || ch === 'roughness' ? SMALLER[res] : res}.ktx2`,
        isColor,
        tileMeters,
        priority: this.priorityOf(record.key, ch),
      });
    }
    this.downloadQueue.sort((a, b) => a.priority - b.priority);
  }

  private pumpDownloads(): void {
    while (!this.disposed && this.activeDownloads < this.MAX_CONCURRENT && this.downloadQueue.length > 0) {
      const task = this.downloadQueue.shift()!;
      if (task.gen !== this.generation) continue;
      this.activeDownloads++;
      // KTX2 stays compressed in video memory: a 1k map takes 1.3 MB there instead of 5.3.
      getKtx2Loader().load(
        task.url,
        (tex: THREE.Texture) => {
          this.activeDownloads = Math.max(0, this.activeDownloads - 1);
          if (this.disposed || task.gen !== this.generation) {
            tex.dispose();
            this.pumpDownloads();
            return;
          }
          this.configureTexture(tex, task.isColor, task.tileMeters);
          this.uploadQueue.push({
            gen: task.gen,
            key: task.key,
            channel: task.channel,
            tileMeters: task.tileMeters,
            texture: tex,
          });
          this.pumpDownloads();
        },
        undefined,
        () => {
          this.activeDownloads = Math.max(0, this.activeDownloads - 1);
          if (task.gen === this.generation) {
            this.failedCount++;
          }
          // Graceful fallback: procedural canvas texture remains active
          this.pumpDownloads();
        },
      );
    }
  }

  private applyChannelToBinding(record: BindingRecord, ch: ChannelKind, tex: THREE.Texture): void {
    const { material, opts } = record;
    if (ch === 'albedo') {
      if (opts.keepProceduralAlbedo) return;
      material.map = tex;
      if (opts.tintHex !== undefined) material.color.setHex(opts.tintHex);
      if (opts.tint) material.color.setRGB(...opts.tint);
    } else if (ch === 'normal') {
      material.normalMap = tex;
      if (opts.normalScale !== undefined) material.normalScale.set(opts.normalScale, opts.normalScale);
    } else if (ch === 'roughness') {
      material.roughnessMap = tex;
      material.roughness = opts.roughness ?? 1.0;
    } else if (ch === 'ao') {
      material.aoMap = tex;
      material.aoMapIntensity = opts.aoMapIntensity ?? 0.6;
    } else if (ch === 'metalness') {
      material.metalnessMap = tex;
    }
    if (opts.metalness !== undefined) material.metalness = opts.metalness;
    if (opts.envMapIntensity !== undefined) material.envMapIntensity = opts.envMapIntensity;
    material.needsUpdate = true;
  }

  /**
   * Call once per animation frame: uploads at most maxPerFrame (default 2) decoded textures
   * to the GPU via renderer.initTexture so frame pacing stays silky-smooth.
   */
  public tickUploads(renderer: THREE.WebGLRenderer, maxPerFrame = 2): void {
    if (this.disposed || this.uploadQueue.length === 0) return;
    let uploaded = 0;
    while (uploaded < maxPerFrame && this.uploadQueue.length > 0) {
      const item = this.uploadQueue.shift()!;
      if (item.gen !== this.generation) {
        item.texture.dispose();
        continue;
      }
      renderer.initTexture(item.texture);
      this.loadedTextures.push(item.texture);
      const cacheKey = `${item.key}|${item.channel}|${item.tileMeters.toFixed(2)}`;
      this.appliedCache.set(cacheKey, item.texture);

      for (let i = 0; i < this.bindings.length; i++) {
        const rec = this.bindings[i];
        const recTile = rec.opts.tileMeters ?? EXTERNAL_PBR_CATALOG[rec.key].tileMeters;
        if (rec.key === item.key && Math.abs(recTile - item.tileMeters) < 0.005) {
          this.applyChannelToBinding(rec, item.channel, item.texture);
        }
      }
      uploaded++;
    }
  }

  /**
   * Preloads ALL external PBR textures for the current quality tier (downloads concurrently +
   * uploads smoothly to GPU in batches of 3/frame so the loading bar never freezes), calling
   * onProgress(done, total) as each texture finishes. Resolves immediately on Low quality.
   */
  public preloadAll(
    renderer: THREE.WebGLRenderer,
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<void> {
    if (this.disposed || !this.resolution) {
      onProgress?.(1, 1);
      return Promise.resolve();
    }

    const gen = this.generation;
    for (let i = 0; i < this.bindings.length; i++) {
      this.enqueueForRecord(this.bindings[i], gen);
    }
    this.pumpDownloads();

    const total = this.queuedKeys.size;
    if (total === 0) {
      onProgress?.(1, 1);
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let lastReported = -1;
      const startedAt = performance.now();

      const step = () => {
        if (this.disposed || this.generation !== gen) {
          resolve();
          return;
        }

        // Upload up to 3 decoded textures per animation frame so the UI progress line stays fluid
        this.tickUploads(renderer, 3);
        this.pumpDownloads();

        const done = Math.min(total, this.appliedCache.size + this.failedCount);
        if (done !== lastReported) {
          lastReported = done;
          onProgress?.(done, total);
        }

        const finished =
          this.downloadQueue.length === 0 &&
          this.activeDownloads === 0 &&
          this.uploadQueue.length === 0;
        const timedOut = performance.now() - startedAt > 25000;

        if (finished || timedOut) {
          onProgress?.(total, total);
          resolve();
          return;
        }

        requestAnimationFrame(step);
      };

      requestAnimationFrame(step);
    });
  }

  public setAnisotropy(level: number): void {
    this.anisotropy = level;
    for (let i = 0; i < this.loadedTextures.length; i++) {
      this.loadedTextures[i].anisotropy = level;
      this.loadedTextures[i].needsUpdate = true;
    }
  }

  private clearQueuesAndDisposeTextures(): void {
    this.downloadQueue = [];
    for (let i = 0; i < this.uploadQueue.length; i++) {
      this.uploadQueue[i].texture.dispose();
    }
    this.uploadQueue = [];
    this.queuedKeys.clear();
    this.appliedCache.clear();
    this.failedCount = 0;
    for (let i = 0; i < this.loadedTextures.length; i++) {
      this.loadedTextures[i].dispose();
    }
    this.loadedTextures = [];
  }

  /**
   * Switches between Low (0 external textures), Medium (1k), and High (2k),
   * cleanly disposing old GPU textures and restoring canvas fallbacks on Low.
   */
  public setQuality(quality: QualityPreset, anisotropy: number, isIndoors = this.isIndoors): void {
    this.anisotropy = anisotropy;
    this.isIndoors = isIndoors;
    const nextRes = resolutionForQuality(quality);
    if (quality === this.quality && nextRes === this.resolution) {
      this.setAnisotropy(anisotropy);
      return;
    }

    this.quality = quality;
    this.resolution = nextRes;
    this.generation++;

    // Restore every material to its instant procedural canvas fallback before disposing old external textures
    for (let i = 0; i < this.bindings.length; i++) {
      this.restoreSnapshot(this.bindings[i]);
    }
    this.clearQueuesAndDisposeTextures();

    if (this.resolution) {
      for (let i = 0; i < this.bindings.length; i++) {
        this.enqueueForRecord(this.bindings[i], this.generation);
      }
      this.pumpDownloads();
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.generation++;
    this.clearQueuesAndDisposeTextures();
    this.bindings = [];
  }
}
