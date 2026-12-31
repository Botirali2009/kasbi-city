import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { getGltfLoader } from '../engine/assetLoaders';

/** An older pupil in school uniform (Rocketbox, MIT), grown to about 1.72 m so the feet reach the pedals. */
const URL = `${import.meta.env.BASE_URL || '/'}models/npc/student_m1.glb`;
const SCALE = 1.21;
/** In the bicycle's frame (metres, +Z forward). */
const HIPS = new THREE.Vector3(0, 0.985, -0.19);
/** Middle of the right-hand grip in the handlebar's frame and of the pedal in the crank's; x is mirrored for the left. */
const GRIP = new THREE.Vector3(0.232, 0.292, -0.09);
const PEDAL = [new THREE.Vector3(0.137, 0.0725, -0.15), new THREE.Vector3(-0.137, -0.0725, 0.15)];
const EYE = new THREE.Vector3(0, 0.02, -0.045);
/** Forward lean of each part of the back, from the hips up (radians). */
const LEAN: [string, number][] = [
  ['Bip01_Pelvis', 0.2],
  ['Bip01_Spine', 0.14],
  ['Bip01_Spine1', 0.14],
  ['Bip01_Spine2', 0.08],
  ['Bip01_Neck', -0.08],
  ['Bip01_Head', -0.25],
];

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _m = new THREE.Matrix4();

interface Limb {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
  /** Rotation of the hand or foot in the bicycle's frame. */
  hold: THREE.Quaternion;
}

/** Turns a bone by a rotation given in the world frame. */
function turnWorld(bone: THREE.Object3D, turn: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(_p);
  bone.quaternion.premultiply(_p).premultiply(turn).premultiply(_p.invert());
  bone.updateMatrixWorld(true);
}

function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3): void {
  const at = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
  const from = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld).sub(at).normalize();
  turnWorld(bone, new THREE.Quaternion().setFromUnitVectors(from, target.clone().sub(at).normalize()));
}

/** The trousers' black runs over the thumb tips in the pupils' skin texture (u 0.196 to 0.804): mirror them back onto the skin. */
function cleanThumbs(skin: THREE.SkinnedMesh): void {
  const { uv, skinIndex, skinWeight } = skin.geometry.attributes;
  const thumb = skin.skeleton.bones.map((b) => /Finger0/.test(b.name));
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const edge = u > 0.7 && u < 0.804 ? 0.804 : u > 0.196 && u < 0.3 ? 0.196 : 0;
    if (!edge || uv.getY(i) < 0.86) continue;
    let w = 0;
    for (let k = 0; k < 4; k++) if (thumb[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
    if (w > 0.3) uv.setX(i, edge + (edge - u) * 0.6);
  }
  uv.needsUpdate = true;
}

/** Rotation whose axes are: z along `forward`, x as near to `side` as possible. */
function basis(forward: THREE.Vector3, side: THREE.Vector3): THREE.Quaternion {
  const z = forward.clone().normalize();
  const x = side.clone().addScaledVector(z, -side.dot(z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}

/** The person on the bicycle. The head is not drawn (the camera sits in it) but still throws its shadow. */
export class BikeRider {
  /** Where the eyes are, in the bicycle's frame. */
  public readonly eye = new THREE.Vector3(0, 1.62, 0.13);
  private model: THREE.Object3D | null = null;
  private readonly arms: Limb[] = [];
  private readonly legs: Limb[] = [];
  private readonly owned: { dispose: () => void }[] = [];
  private chest: { bone: THREE.Object3D; rest: THREE.Quaternion } | null = null;
  private asked = false;
  private riding = false;
  private disposed = false;

  constructor(private readonly root: THREE.Object3D) {}

  /** Starts the download; called when the player comes near. */
  public prepare(): void {
    if (this.asked) return;
    this.asked = true;
    getGltfLoader()
      .loadAsync(URL)
      .then((g) => {
        if (!this.disposed) this.build(g.scene);
      })
      .catch(() => (this.asked = false));
  }

  private build(scene: THREE.Object3D): void {
    const model = cloneSkinned(scene);
    model.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      o.castShadow = true;
      o.frustumCulled = false;
      const mat = o.material as THREE.MeshStandardMaterial;
      mat.envMapIntensity = 0.55;
      this.owned.push(o.geometry, mat);
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) this.owned.push(v);
      if (/body/.test(mat.name)) cleanThumbs(o);
      if (/head/.test(mat.name)) {
        mat.colorWrite = false;
        mat.depthWrite = false;
      }
    });
    const holder = new THREE.Group();
    holder.add(model);
    holder.updateMatrixWorld(true);
    const bone = (n: string) => model.getObjectByName(n)!;
    const at = (n: string) => bone(n).getWorldPosition(new THREE.Vector3());

    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const n = (s: string) => `Bip01_${side}_${s}`;
      const hand = bone(n('Hand'));
      const across = at(n('Finger1')).sub(at(n('Finger4')));
      const along = at(n('Finger2')).sub(at(n('Hand')));
      const rest = basis(along, across);
      // Fingers close around the grip.
      const curl = new THREE.Vector3().crossVectors(along, new THREE.Vector3().crossVectors(across, along)).normalize().multiplyScalar(-sx);
      for (const f of ['1', '2', '3', '4']) {
        for (const [joint, angle] of [['', 0.75], ['1', 1.05], ['2', 0.7]] as const) {
          turnWorld(bone(n(`Finger${f}${joint}`)), _q.setFromAxisAngle(curl, angle));
        }
      }
      turnWorld(bone(n('Finger0')), _q.setFromAxisAngle(curl, -0.15));
      turnWorld(bone(n('Finger01')), _q.setFromAxisAngle(curl, 0.2));
      // Palm down on the grip: knuckles forward, forefinger inside.
      const grip = basis(new THREE.Vector3(-0.12 * sx, -0.3, 1), new THREE.Vector3(-sx, 0, 0));
      this.arms.push({
        upper: bone(n('UpperArm')),
        lower: bone(n('Forearm')),
        end: hand,
        hold: grip.multiply(rest.invert()).multiply(hand.getWorldQuaternion(new THREE.Quaternion())),
      });
      const foot = bone(n('Foot'));
      const straight = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.16 * sx);
      this.legs.push({ upper: bone(n('Thigh')), lower: bone(n('Calf')), end: foot, hold: straight.multiply(foot.getWorldQuaternion(new THREE.Quaternion())) });
    }
    for (const [name, angle] of LEAN) turnWorld(bone(name), _q.setFromAxisAngle(_a.set(1, 0, 0), angle));

    const chest = bone('Bip01_Spine1');
    this.chest = { bone: chest, rest: chest.quaternion.clone() };

    holder.scale.setScalar(SCALE);
    holder.updateMatrixWorld(true);
    const hips = at('Bip01_Pelvis');
    holder.position.copy(HIPS).sub(hips);
    holder.updateMatrixWorld(true);
    this.eye.copy(at('Bip01_Head')).addScaledVector(EYE, SCALE);
    holder.visible = this.riding;
    this.model = holder;
    this.root.add(holder);
  }

  public setRiding(on: boolean): void {
    this.riding = on;
    if (on) this.prepare();
    if (this.model) this.model.visible = on;
  }

  private bend(limb: Limb, target: THREE.Vector3, pole: THREE.Vector3): void {
    const a = _a.setFromMatrixPosition(limb.upper.matrixWorld);
    const up = a.distanceTo(_b.setFromMatrixPosition(limb.lower.matrixWorld));
    const low = _b.distanceTo(_c.setFromMatrixPosition(limb.end.matrixWorld));
    const to = target.clone().sub(a);
    const d = Math.min(to.length(), (up + low) * 0.998);
    to.normalize();
    const along = (up * up - low * low + d * d) / (2 * d);
    const out = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const joint = a.clone().addScaledVector(to, along).addScaledVector(out, Math.sqrt(Math.max(0, up * up - along * along)));
    const end = a.clone().addScaledVector(to, d);
    aim(limb.upper, limb.lower, joint);
    aim(limb.lower, limb.end, end);
  }

  /** Puts hands and feet on the moving parts; call after the bicycle has moved. */
  public update(steer: THREE.Object3D | undefined, crank: THREE.Object3D | undefined): void {
    if (!this.model || !this.chest || !this.riding || !steer || !crank) return;
    this.root.updateWorldMatrix(true, true);
    const frame = this.root.getWorldQuaternion(new THREE.Quaternion());
    const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(frame);
    // The shoulders follow the handlebar, or the outer arm would be too short in a turn.
    this.chest.bone.quaternion.copy(this.chest.rest);
    turnWorld(this.chest.bone, new THREE.Quaternion().setFromAxisAngle(dir(0, 1, 0), steer.rotation.y * 0.8));
    const settle = (limb: Limb, turn: THREE.Quaternion) => {
      limb.end.parent!.getWorldQuaternion(_p);
      limb.end.quaternion.copy(_p.invert()).multiply(turn).multiply(limb.hold);
      limb.end.updateMatrixWorld(true);
    };
    const bar = steer.getWorldQuaternion(new THREE.Quaternion());
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? 1 : -1;
      const grip = _c.copy(GRIP).setX(GRIP.x * sx).applyMatrix4(steer.matrixWorld).clone();
      // The wrist is behind and above the grip.
      grip.add(new THREE.Vector3(0.004 * sx, 0.034, -0.07).applyQuaternion(bar));
      this.bend(this.arms[i], grip, dir(0.75 * sx, -0.7, -0.25));
      settle(this.arms[i], bar);

      const pedal = PEDAL[i].clone().applyMatrix4(crank.matrixWorld);
      // Heel a little up at the bottom of the turn, a little down at the top.
      const local = PEDAL[i].clone().applyMatrix4(_m.copy(crank.matrix));
      const tip = THREE.MathUtils.clamp((crank.position.y - local.y) / 0.167, -1, 1) * 0.16 + 0.1;
      const foot = frame.clone().multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), tip));
      const ankle = new THREE.Vector3(-0.012 * sx, 0.012 + 0.08 * SCALE, -0.1 * SCALE).applyQuaternion(foot).add(pedal);
      this.bend(this.legs[i], ankle, dir(0.1 * sx, 0.25, 1));
      settle(this.legs[i], foot);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.model?.removeFromParent();
    this.owned.forEach((o) => o.dispose());
  }
}
