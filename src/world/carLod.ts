import * as THREE from 'three';
import { getGltfLoader } from '../engine/assetLoaders';
import type { QualityPreset } from '../types/scene';
import { CAR_CATALOG, type CarModelId, type HeadlightPreset, type RimFinish, type TintLevel } from './carCatalog';
import { overhaulCarMaterials } from './carMaterials';

/** hi = the full model, mid = ~35k triangles, lo = ~6k. Far copies come from docs/tools/car-lod-pipeline.mjs. */
export type CarLevel = 'hi' | 'mid' | 'lo';

export interface CarTemplate {
  scene: THREE.Object3D;
  longAxis: number;
  center: THREE.Vector3;
  minY: number;
}

const templates = new Map<string, Promise<CarTemplate>>();

/** Loads one level of a model once; every car in the world is a clone that shares its geometry and textures. */
export function loadCarTemplate(modelId: CarModelId, level: CarLevel): Promise<CarTemplate> {
  const url = CAR_CATALOG[modelId].url.replace(/\.glb$/, level === 'hi' ? '.glb' : `.${level}.glb`);
  let p = templates.get(url);
  if (!p) {
    p = getGltfLoader()
      .loadAsync(url)
      .then(({ scene }) => {
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(scene);
        const size = box.getSize(new THREE.Vector3());
        return { scene, longAxis: Math.max(size.x, size.z, 0.001), center: box.getCenter(new THREE.Vector3()), minY: box.min.y };
      });
    // A failed download may be tried again later.
    p.catch(() => templates.delete(url));
    templates.set(url, p);
  }
  return p;
}

export interface CarLook {
  colorHex: number;
  tintLevel?: TintLevel;
  headlightPreset?: HeadlightPreset;
  rimFinish?: RimFinish;
}

/** Metres from the camera up to which hi and mid are shown. Phones and weak laptops never load hi. */
const REACH: Record<QualityPreset, { hi: number; mid: number }> = {
  low: { hi: 0, mid: 13 },
  medium: { hi: 8, mid: 26 },
  high: { hi: 14, mid: 45 },
};
const ORDER: CarLevel[] = ['hi', 'mid', 'lo'];
const live = new Set<CarLod>();

export class CarLod {
  public readonly object = new THREE.Group();
  public readonly paintMats: THREE.MeshStandardMaterial[] = [];
  public readonly glassMats: THREE.MeshStandardMaterial[] = [];
  public readonly headMats: THREE.MeshStandardMaterial[] = [];
  public readonly tailMats: THREE.MeshStandardMaterial[] = [];
  public readonly rimMats: THREE.MeshStandardMaterial[] = [];
  private readonly created: THREE.Material[] = [];
  private readonly meshes: THREE.Mesh[] = [];
  private readonly levels = new Map<CarLevel, THREE.Object3D>();
  private readonly asked = new Set<CarLevel>();
  private shown: CarLevel = 'lo';
  private castShadow = false;
  private disposed = false;

  constructor(
    private readonly modelId: CarModelId,
    private readonly length: number,
    /** Read when a level arrives, so a car repainted meanwhile gets its current colour. */
    private readonly look: () => CarLook,
    /** Called for every level that arrives; the material lists above already include it. */
    private readonly onLevel?: (level: THREE.Object3D, scale: number) => void,
  ) {
    live.add(this);
    this.ask('lo');
  }

  private ask(level: CarLevel): void {
    if (this.asked.has(level)) return;
    this.asked.add(level);
    loadCarTemplate(this.modelId, level)
      .then((t) => {
        if (this.disposed) return;
        const root = t.scene.clone(true);
        const scale = this.length / t.longAxis;
        const applied = overhaulCarMaterials(root, this.modelId, this.look().colorHex, { ...this.look(), castShadow: this.castShadow });
        this.paintMats.push(...applied.paintMats);
        this.glassMats.push(...applied.glassMats);
        this.headMats.push(...applied.headMats);
        this.tailMats.push(...applied.tailMats);
        this.rimMats.push(...applied.rimMats);
        this.created.push(...applied.createdMats);
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) this.meshes.push(o);
        });
        root.scale.setScalar(scale);
        root.position.set(-t.center.x * scale, -t.minY * scale, -t.center.z * scale);
        this.levels.set(level, root);
        this.object.add(root);
        this.show();
        this.onLevel?.(root, scale);
      })
      .catch(() => {
        // The level already on screen (or the simple stand-in body) stays.
      });
  }

  /** Shows the wanted level, or the closest one that has arrived. */
  private show(): void {
    const want = ORDER.indexOf(this.shown);
    let best: CarLevel | null = null;
    for (const l of this.levels.keys()) {
      if (best === null || Math.abs(ORDER.indexOf(l) - want) < Math.abs(ORDER.indexOf(best) - want)) best = l;
    }
    this.levels.forEach((obj, l) => {
      obj.visible = l === best;
    });
  }

  public setCastShadow(on: boolean): void {
    this.castShadow = on;
    for (const m of this.meshes) m.castShadow = on;
  }

  public update(camera: THREE.Vector3, quality: QualityPreset): void {
    // The parent chain says whether the car is on the current map at all.
    for (let o: THREE.Object3D | null = this.object; o; o = o.parent) if (!o.visible) return;
    const e = this.object.matrixWorld.elements;
    const d = Math.hypot(e[12] - camera.x, e[13] - camera.y, e[14] - camera.z);
    const reach = REACH[quality];
    // Going to a coarser level takes a little more distance than coming back, so cars do not flicker at the edge.
    const keep = (level: CarLevel) => (ORDER.indexOf(this.shown) <= ORDER.indexOf(level) ? 1.15 : 1);
    const want: CarLevel = d < reach.hi * keep('hi') ? 'hi' : d < reach.mid * keep('mid') ? 'mid' : 'lo';
    if (want === this.shown) return;
    this.shown = want;
    this.ask(want);
    this.show();
  }

  public dispose(): void {
    this.disposed = true;
    live.delete(this);
    this.object.removeFromParent();
    this.created.forEach((m) => m.dispose());
  }
}

/** Once per frame: gives every car the level its distance asks for. */
export function updateCarLods(camera: THREE.Vector3, quality: QualityPreset): void {
  live.forEach((c) => c.update(camera, quality));
}

/** Frees the shared models. They come back from the browser cache if the world is built again. */
export function disposeCarTemplates(): void {
  templates.forEach((p) => {
    p.then(({ scene }) =>
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
          m.dispose();
        }
      }),
    ).catch(() => undefined);
  });
  templates.clear();
}
