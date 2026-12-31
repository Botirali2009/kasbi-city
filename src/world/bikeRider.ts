import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { getGltfLoader } from '../engine/assetLoaders';

/** An older pupil in school uniform (Rocketbox, MIT), grown to about 1.72 m so the feet reach the pedals. */
const URL = `${import.meta.env.BASE_URL || '/'}models/npc/student_m1.glb`;
const SCALE = 1.21;
/** In the bicycle's frame (metres, +Z forward). */
const HIPS = new THREE.Vector3(0, 0.985, -0.19);
/** Middle of the right-hand grip in the handlebar's frame and of the pedal in the crank's; x is mirrored for the left. */
const GRIP = new THREE.Vector3(0.234, 0.292, -0.099);
/** Along the left grip towards the middle of the bar. */
const GRIP_AXIS = new THREE.Vector3(-0.8, -0.01, 0.6).normalize();
/** Of the rubber grip, in the size the model comes in. */
const GRIP_RADIUS = 0.016 / SCALE;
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
  /** From the middle of the grip to the wrist, in the handlebar's frame. */
  wrist?: THREE.Vector3;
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

/** Bends the joints of a finger one after another until each part lies on the bar. */
function wrap(joints: THREE.Object3D[], bar: THREE.Vector3, axis: THREE.Vector3, ahead: THREE.Vector3, palm: THREE.Vector3): void {
  const STEP = 0.04;
  const LIMIT = [1.5, 1.8, 1.25];
  const TOUCH = GRIP_RADIUS + 0.0075;
  // Turning about this axis takes "ahead" to "palm".
  const curl = new THREE.Vector3().crossVectors(ahead, palm).normalize();
  const turn = new THREE.Quaternion().setFromAxisAngle(curl, STEP);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  joints.forEach((joint, i) => {
    for (let angle = 0; angle < LIMIT[i]; angle += STEP) {
      from.setFromMatrixPosition(joint.matrixWorld);
      // The last part has no bone at its end: as long as the one before it.
      if (joints[i + 1]) to.setFromMatrixPosition(joints[i + 1].matrixWorld);
      else to.copy(joint.position).applyMatrix4(joint.matrixWorld);
      for (const p of [from, to]) p.sub(bar).addScaledVector(axis, -p.dot(axis));
      const d = to.clone().sub(from);
      // Only the outer part counts: the near end was placed by the joint before.
      const t = THREE.MathUtils.clamp(-from.dot(d) / d.lengthSq(), 0.35, 1);
      if (from.addScaledVector(d, t).length() <= TOUCH) break;
      turnWorld(joint, turn);
    }
  });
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
  private thumb: { bones: THREE.Object3D[]; hold: THREE.Quaternion[]; press: THREE.Quaternion[] } | null = null;
  /** Seconds since the bell was rung. */
  private rung = Infinity;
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
      // Palm down on the grip, which slants back towards its outer end.
      const hold = basis(new THREE.Vector3(0.42 * sx, -0.3, 1), GRIP_AXIS.clone().setX(GRIP_AXIS.x * sx)).multiply(rest.invert());
      const toRest = hold.clone().invert();
      const axis = GRIP_AXIS.clone().setX(GRIP_AXIS.x * sx).applyQuaternion(toRest);
      const palm = new THREE.Vector3().crossVectors(across, along).multiplyScalar(-sx).normalize();
      const ahead = new THREE.Vector3().crossVectors(palm, axis).normalize();
      if (ahead.dot(along) < 0) ahead.negate();
      palm.addScaledVector(axis, -palm.dot(axis)).normalize();
      const middle = at(n('Finger1')).add(at(n('Finger2'))).add(at(n('Finger3'))).add(at(n('Finger4'))).multiplyScalar(0.25);
      const bar = middle.addScaledVector(palm, GRIP_RADIUS + 0.0115).addScaledVector(ahead, -0.007);
      for (const f of ['1', '2', '3', '4']) wrap(['', '1', '2'].map((j) => bone(n(`Finger${f}${j}`))), bar, axis, ahead, palm);

      // The thumb closes from behind and below, next to the forefinger; to ring, it reaches over to the bell's lever.
      const inner = at(n('Finger1')).sub(bar).dot(axis);
      const thumb = ['', '1', '2'].map((j) => bone(n(`Finger0${j}`)));
      const spot = (along: number, forth: number, under: number, gap: number) =>
        bar
          .clone()
          .addScaledVector(axis, inner + along)
          .add(ahead.clone().multiplyScalar(forth).addScaledVector(palm, under).normalize().multiplyScalar(GRIP_RADIUS + gap));
      const rested = thumb.map((o) => o.quaternion.clone());
      const pose = (spots: THREE.Vector3[]) => {
        thumb.forEach((o, i) => o.quaternion.copy(rested[i]));
        thumb[0].updateMatrixWorld(true);
        const tip = new THREE.Object3D();
        tip.position.copy(thumb[2].position);
        thumb[2].add(tip);
        tip.updateMatrixWorld(true);
        thumb.forEach((o, i) => aim(o, thumb[i + 1] ?? tip, spots[i]));
        tip.removeFromParent();
        return thumb.map((o) => o.quaternion.clone());
      };
      if (side === 'R') this.thumb = { bones: thumb, press: pose([spot(0.012, -1, -0.5, 0.014), spot(0.034, -0.5, -1, 0.012), spot(0.055, 0.2, -1, 0.01)]), hold: [] };
      const closed = pose([spot(0.012, -1, 0.35, 0.011), spot(0.017, -0.35, 1, 0.01), spot(0.016, 0.8, 0.8, 0.009)]);
      if (side === 'R') this.thumb!.hold = closed;
      this.arms.push({
        upper: bone(n('UpperArm')),
        lower: bone(n('Forearm')),
        end: hand,
        wrist: hand.getWorldPosition(new THREE.Vector3()).sub(bar).applyQuaternion(hold).multiplyScalar(SCALE),
        hold: hold.multiply(hand.getWorldQuaternion(new THREE.Quaternion())),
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

  /** The right thumb flicks the lever of the bell. */
  public ring(): void {
    this.rung = 0;
  }

  private moveThumb(dt: number): void {
    if (!this.thumb || this.rung > 1) return;
    this.rung += dt;
    const reach = THREE.MathUtils.smoothstep(this.rung, 0, 0.07) * (1 - THREE.MathUtils.smoothstep(this.rung, 0.3, 0.55));
    this.thumb.bones.forEach((o, i) => o.quaternion.slerpQuaternions(this.thumb!.hold[i], this.thumb!.press[i], reach));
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
  public update(dt: number, steer: THREE.Object3D | undefined, crank: THREE.Object3D | undefined): void {
    if (!this.model || !this.chest || !this.riding || !steer || !crank) return;
    this.moveThumb(dt);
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
      grip.add(this.arms[i].wrist!.clone().applyQuaternion(bar));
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
