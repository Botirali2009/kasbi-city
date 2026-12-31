import * as THREE from 'three';
import { getGltfLoader } from '../engine/assetLoaders';
import { BikeRider } from './bikeRider';

/** Built by docs/tools/bicycle-pipeline.mjs: "frame" is the full model, "lo_frame" the far one. Raise v when the file changes. */
const URL = `${import.meta.env.BASE_URL || '/'}models/street/bicycle.glb?v=1`;
const WHEEL_RADIUS = 0.35;
/** Wheel turns per turn of the pedals. */
const GEAR = 2.4;
const STAND_UP = 1.4;
/** Metres from the camera: the far model takes over, then nothing is drawn. */
const FAR = 11;
const GONE = 90;

let template: Promise<THREE.Object3D> | null = null;

function loadTemplate(): Promise<THREE.Object3D> {
  if (!template) {
    template = getGltfLoader()
      .loadAsync(URL)
      .then((g) => g.scene);
    // A failed download may be tried again later.
    template.catch(() => (template = null));
  }
  return template;
}

/** Frees the shared model; it comes back from the browser cache if the world is built again. */
export function disposeBicycleTemplate(): void {
  template
    ?.then((scene) =>
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const m = o.material as THREE.MeshStandardMaterial;
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        m.dispose();
      }),
    )
    .catch(() => undefined);
  template = null;
}

/** A bicycle standing on its kickstand: origin on the ground between the wheels, front towards +Z. */
export class Bicycle {
  public readonly root = new THREE.Group();
  private readonly paint: THREE.Material[] = [];
  private readonly parts: Record<'steer' | 'wheel_front' | 'wheel_rear' | 'crank' | 'kickstand', THREE.Object3D[]> = {
    steer: [],
    wheel_front: [],
    wheel_rear: [],
    crank: [],
    kickstand: [],
  };
  public readonly rider = new BikeRider(this.root);
  /** How far the pedals have turned, for the slight sway of the rider. */
  public pedal = 0;
  private stand = 0;
  private disposed = false;

  constructor(color: number) {
    this.root.name = 'bicycle';
    loadTemplate()
      .then((scene) => {
        if (this.disposed) return;
        const lod = new THREE.LOD();
        const painted = new Map<THREE.Material, THREE.Material>();
        const copy = (prefix: string) => {
          const level = scene.getObjectByName(`${prefix}frame`)!.clone(true);
          level.traverse((o) => {
            for (const key of Object.keys(this.parts) as (keyof Bicycle['parts'])[]) if (o.name === prefix + key) this.parts[key].push(o);
            if (!(o instanceof THREE.Mesh)) return;
            o.castShadow = o.receiveShadow = true;
            const mat = o.material as THREE.MeshStandardMaterial;
            if (mat.name !== 'paint') return;
            if (!painted.has(mat)) {
              const own = mat.clone();
              own.color.setHex(color);
              painted.set(mat, own);
              this.paint.push(own);
            }
            o.material = painted.get(mat)!;
          });
          return level;
        };
        lod.addLevel(copy(''), 0);
        lod.addLevel(copy('lo_'), FAR, 0.1);
        lod.addLevel(new THREE.Group(), GONE, 0.05);
        this.root.add(lod);
        this.pose();
      })
      .catch(() => undefined);
  }

  private pose(): void {
    for (const o of this.parts.kickstand) o.rotation.x = this.stand * STAND_UP;
  }

  /** Moves the parts while riding: speed in m/s, handlebar angle, and whether the rider is pedalling. */
  public ride(dt: number, speed: number, steer: number, pedalling: boolean): void {
    const turn = (speed / WHEEL_RADIUS) * dt;
    for (const o of this.parts.steer) o.rotation.y = steer;
    for (const o of this.parts.wheel_front) o.rotation.x += turn;
    for (const o of this.parts.wheel_rear) o.rotation.x += turn;
    if (pedalling) this.pedal += turn / GEAR;
    for (const o of this.parts.crank) o.rotation.x = this.pedal;
    this.rider.setRiding(true);
    this.rider.update(dt, this.parts.steer[0], this.parts.crank[0]);
    if (this.stand < 1) {
      this.stand = Math.min(1, this.stand + dt * 4);
      this.pose();
    }
  }

  /** Back on the kickstand, upright. */
  public park(): void {
    this.stand = 0;
    this.rider.setRiding(false);
    this.root.rotation.z = 0;
    for (const o of this.parts.steer) o.rotation.y = 0;
    this.pose();
  }

  public dispose(): void {
    this.disposed = true;
    this.root.removeFromParent();
    this.rider.dispose();
    this.paint.forEach((m) => m.dispose());
  }
}
