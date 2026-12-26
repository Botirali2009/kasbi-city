import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** These low-poly models ship with flat (faceted) normals: weld and smooth them so faces and cloth read softer. */
function smoothShading(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry as THREE.BufferGeometry;
    if (g.userData.smoothed) return;
    const src = g.clone();
    src.deleteAttribute('normal');
    const merged = mergeVertices(src, 1e-4);
    merged.computeVertexNormals();
    merged.userData.smoothed = true;
    m.geometry = merged;
  });
}

/**
 * People of the story, built on Quaternius "Ultimate Modular Men" (CC0, see CREDITS.md):
 * night guard Ergash aka and classmate Sardor.
 */
const BASE = (import.meta.env.BASE_URL || '/') + 'models/story/';

let loader: GLTFLoader | null = null;
function gltfLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

type Anim = 'Idle' | 'Idle_Neutral' | 'Walk' | 'Wave' | 'Interact';

export class Person {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private head: THREE.Object3D | null = null;
  private neck: THREE.Object3D | null = null;
  private headRest = new THREE.Quaternion();
  private neckRest = new THREE.Quaternion();
  private lookTarget: THREE.Vector3 | null = null;
  private lookAmt = 0;
  private talkT = 0;
  talking = false;
  private materials: THREE.Material[] = [];

  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
    model.traverse((o) => {
      if (o.name === 'Head') {
        this.head = o;
        this.headRest.copy(o.quaternion);
      }
      if (o.name === 'Neck') {
        this.neck = o;
        this.neckRest.copy(o.quaternion);
      }
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.frustumCulled = false;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((x) => this.materials.push(x));
      }
    });
  }

  play(name: Anim, fade = 0.35, once = false): void {
    const a = this.actions.get(name);
    if (!a || a === this.current) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.enabled = true;
    a.play();
    if (this.current) this.current.crossFadeTo(a, fade, false);
    else a.fadeIn(fade);
    this.current = a;
  }

  /** Rotate a bone by pitch/yaw given in the character's own frame (up = character up), whatever the bone's axes. */
  private turnBone(bone: THREE.Object3D, pitch: number, yaw: number): void {
    const parent = bone.parent;
    if (!parent) return;
    this.root.updateWorldMatrix(true, false);
    parent.updateWorldMatrix(true, false);
    const rootQ = new THREE.Quaternion();
    this.root.getWorldQuaternion(rootQ);
    const parentQ = new THREE.Quaternion();
    parent.getWorldQuaternion(parentQ);
    const delta = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const world = rootQ.clone().multiply(delta).multiply(rootQ.clone().invert());
    const local = parentQ.clone().invert().multiply(world).multiply(parentQ);
    bone.quaternion.premultiply(local);
  }

  /** World-space point to turn the head towards (null = forward). */
  lookAt(p: THREE.Vector3 | null): void {
    this.lookTarget = p ? p.clone() : null;
  }

  setOpacity(o: number): void {
    for (const m of this.materials) {
      m.transparent = o < 0.999;
      (m as THREE.MeshStandardMaterial).opacity = o;
      m.depthWrite = o > 0.5;
    }
  }

  update(dt: number): void {
    // Start every frame from the rest pose: clips that do not animate the head would otherwise
    // keep our look/nod offsets and add them up frame after frame (the head spun round).
    this.head?.quaternion.copy(this.headRest);
    this.neck?.quaternion.copy(this.neckRest);
    this.mixer.update(dt);
    // head follows the look target on top of the animation, so the guard really talks to you
    const want = this.lookTarget ? 1 : 0;
    this.lookAmt += (want - this.lookAmt) * (1 - Math.exp(-4 * dt));
    if (this.head && this.lookAmt > 0.01 && this.lookTarget) {
      const hp = new THREE.Vector3();
      this.head.getWorldPosition(hp);
      const local = this.root.worldToLocal(this.lookTarget.clone());
      const hl = this.root.worldToLocal(hp.clone());
      const dx = local.x - hl.x;
      const dz = local.z - hl.z;
      const dy = local.y - hl.y;
      const yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.0, 1.0) * this.lookAmt;
      const pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.4) * this.lookAmt;
      this.turnBone(this.head, pitch * 0.7, yaw * 0.6);
      if (this.neck) this.turnBone(this.neck, pitch * 0.3, yaw * 0.4);
    }
    // small nods and tilts while speaking
    if (this.talking && this.head) {
      this.talkT += dt;
      const n = Math.sin(this.talkT * 7.3) * 0.035 + Math.sin(this.talkT * 2.1) * 0.03;
      this.turnBone(this.head, n, Math.sin(this.talkT * 1.7) * 0.03);
    } else this.talkT = 0;
  }
}

async function loadPerson(file: string): Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  const g = await gltfLoader().loadAsync(BASE + file);
  return { scene: g.scene, clips: g.animations };
}

const setColor = (o: THREE.Object3D, name: string, hex: number, rough = 0.85) => {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat, i) => {
      if (mat.name !== name) return;
      const nm = (mat as THREE.MeshStandardMaterial).clone();
      nm.color.setHex(hex);
      nm.roughness = rough;
      nm.metalness = 0;
      if (Array.isArray(m.material)) m.material[i] = nm;
      else m.material = nm;
    });
  });
};

/** Ergash aka: night guard in a navy uniform vest and cap, a flashlight on his belt. */
export async function createGuard(): Promise<{ person: Person; torch: THREE.SpotLight; key: THREE.Object3D; hand: THREE.Object3D | null }> {
  const { scene, clips } = await loadPerson('Worker.glb');
  const model = SkeletonUtils.clone(scene);
  smoothShading(model);
  setColor(model, 'Worker_Vest', 0x1e2838, 0.9);
  setColor(model, 'Worker_Yellow', 0x9aa3ad, 0.5);
  setColor(model, 'LightBrown', 0x7f97b3, 0.9);
  setColor(model, 'Brown', 0x262b33, 0.9);
  setColor(model, 'Brown2', 0x1d2128, 0.9);
  setColor(model, 'Moustache', 0x5a5650, 0.95);
  setColor(model, 'Eyebrows', 0x55514b, 0.95);
  setColor(model, 'Grey', 0x1a1a1c, 0.6);
  // swap the hard hat for a guard's peaked cap
  let head: THREE.Object3D | null = null;
  let wristR: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (o.name === 'Head') head = o;
    if (o.name === 'Wrist.R' || o.name === 'WristR') wristR = o;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mat = m.material as THREE.Material;
      let p: THREE.Object3D | null = m;
      let inHead = false;
      while (p) {
        if (p.name === 'Worker_Head') inHead = true;
        p = p.parent;
      }
      if (inHead && mat.name === 'Worker_Yellow') m.visible = false;
    }
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1a2332, roughness: 0.75 });
  const peakMat = new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.35 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xd8b45a, roughness: 0.3, metalness: 0.8 });
  const cap = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.112, 0.085, 24), capMat);
  crown.position.y = 0.0;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.022, 24), capMat);
  top.position.y = 0.05;
  top.scale.z = 1.08;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.026, 24), peakMat);
  band.position.y = -0.03;
  const peak = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 24, 1, false, -Math.PI / 2.6, Math.PI / 1.3), peakMat);
  peak.position.set(0, -0.045, 0.045);
  peak.rotation.x = 0.22;
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), badgeMat);
  badge.position.set(0, 0.005, 0.117);
  cap.add(crown, top, band, peak, badge);
  // torch: a proper police-style flashlight, worn on the belt (he is indoors, at his desk)
  const torchGroup = new THREE.Group();
  const alu = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.35, metalness: 0.7 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55 });
  const reflector = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.15, metalness: 1 });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 16), alu);
  tube.position.y = 0.0;
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.008, 16), rubber);
    ring.position.y = -0.05 + i * 0.018;
    torchGroup.add(ring);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.022, 16), alu);
  tail.position.y = -0.09;
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12), rubber);
  button.position.y = -0.103;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.016, 0.04, 18), alu);
  neck.position.y = 0.1;
  const headT = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.03, 18), alu);
  headT.position.y = 0.135;
  const refl = new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.022, 18, 1, true), reflector);
  refl.position.y = 0.14;
  refl.rotation.x = Math.PI;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 18), glassM);
  lens.position.y = 0.1505;
  lens.rotation.x = -Math.PI / 2;
  torchGroup.add(tube, tail, button, neck, headT, refl, lens);
  // holster ring on the belt
  const holster = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 8, 18), alu);
  holster.position.y = 0.075;
  holster.rotation.x = Math.PI / 2;
  torchGroup.add(holster);
  const torch = new THREE.SpotLight(0xfff1d6, 6, 9, 0.38, 0.55, 1.6);
  torch.position.y = 0.16;
  torch.target.position.set(0, 2, 0);
  torch.visible = false;
  torchGroup.add(torch, torch.target);

  // the key he hands you: a ring, a tag and two keys; shown only while giving it
  const keyGroup = new THREE.Group();
  const steelK = new THREE.MeshStandardMaterial({ color: 0xc9c4b2, roughness: 0.3, metalness: 0.9 });
  const ringK = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 8, 20), steelK);
  const tagK = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.003), new THREE.MeshStandardMaterial({ color: 0x3f78c2, roughness: 0.5 }));
  tagK.position.set(0.012, -0.035, 0);
  tagK.rotation.z = 0.25;
  const brassK = new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.28, metalness: 0.95 });
  for (const [dx, rz] of [
    [-0.01, -0.2],
    [0.0, 0.15],
  ]) {
    const k = new THREE.Group();
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.003, 14), brassK);
    bow.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.04, 0.002), brassK);
    blade.position.y = -0.03;
    k.add(bow, blade);
    k.position.set(dx, -0.025, 0.002);
    k.rotation.z = rz;
    keyGroup.add(k);
  }
  keyGroup.add(ringK, tagK);
  keyGroup.visible = false;

  const person = new Person(model, clips);
  model.updateMatrixWorld(true);
  // bone space on these rigs is scaled; attach in bone space with the scale undone
  const attach = (bone: THREE.Object3D | null, obj: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler) => {
    if (!bone) return;
    const ws = new THREE.Vector3();
    bone.getWorldScale(ws);
    obj.scale.setScalar(1 / ws.x);
    obj.position.copy(pos).multiplyScalar(1 / ws.x);
    obj.rotation.copy(rot);
    bone.add(obj);
  };
  /** Attach with a pose given in the character's own space (metres, +z forward, -x his right), so it sits right whatever the bone axes are. */
  const attachModel = (bone: THREE.Object3D | null, obj: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler) => {
    if (!bone) return;
    const want = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1));
    want.premultiply(model.matrixWorld);
    const local = bone.matrixWorld.clone().invert().multiply(want);
    local.decompose(obj.position, obj.quaternion, obj.scale);
    bone.add(obj);
  };
  let hips: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (o.name === 'Hips') hips = o;
  });
  attach(head, cap, new THREE.Vector3(0, 0.2, 0.005), new THREE.Euler(-0.08, 0, 0));
  // on the left hip (the side you see from the door), head down, tilted slightly forward
  attachModel(hips, torchGroup, new THREE.Vector3(0.235, 0.9, 0.07), new THREE.Euler(Math.PI + 0.15, 0, 0.12));
  // the key isn't parented to the hand: the game holds it at the palm each frame, so it is always in view
  keyGroup.scale.setScalar(1.9);
  return { person, torch, key: keyGroup, hand: wristR };
}

/**
 * Women of chapter 2 (Quaternius "Ultimate Animated Character Pack", CC0): class teacher Gulnora opa
 * and the player's mother, both from the same model, recoloured, scaled to a real height.
 */
export async function createWoman(kind: 'teacher' | 'mom'): Promise<Person> {
  const { scene, clips } = await loadPerson('Casual2_Female.glb');
  const model = SkeletonUtils.clone(scene);
  smoothShading(model);
  if (kind === 'teacher') {
    setColor(model, 'Shirt', 0x2c4a73, 0.8); // navy blouse
    setColor(model, 'Pants', 0x26262c, 0.85); // dark skirt-suit
    setColor(model, 'Belt', 0x15151a, 0.6);
    setColor(model, 'Hair', 0x241914, 0.9);
    setColor(model, 'Skin', 0xd6a888, 0.75);
  } else {
    setColor(model, 'Shirt', 0x8c4a5e, 0.9); // plum house dress
    setColor(model, 'Pants', 0x6e3c4c, 0.9);
    setColor(model, 'Belt', 0x6e3c4c, 0.9);
    setColor(model, 'Hair', 0x1d1512, 0.9);
    setColor(model, 'Skin', 0xcf9d7e, 0.75);
  }
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y;
  if (h > 0.01) model.scale.multiplyScalar((kind === 'teacher' ? 1.64 : 1.6) / h);
  const person = new Person(model, clips);
  person.play('Idle', 0.01);
  return person;
}

/** Sardor: the classmate on the phone. Returns a small portrait (data URL) for the call screen. */
export async function renderPortrait(file = 'Casual_Hoodie.glb', size = 256): Promise<string | null> {
  try {
    const { scene, clips } = await loadPerson(file);
    const model = SkeletonUtils.clone(scene);
    smoothShading(model);
    const mixer = new THREE.AnimationMixer(model);
    const idle = clips.find((c) => c.name === 'Idle_Neutral') ?? clips[0];
    if (idle) {
      mixer.clipAction(idle).play();
      mixer.update(0.4);
    }
    const s = new THREE.Scene();
    s.add(model);
    s.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2f28, 1.4));
    const key = new THREE.DirectionalLight(0xffe7cc, 2.4);
    key.position.set(1.2, 2.2, 2);
    s.add(key);
    const rim = new THREE.DirectionalLight(0x9fc0ff, 1.5);
    rim.position.set(-1.5, 2, -1.5);
    s.add(rim);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 10);
    cam.position.set(0.18, 1.68, 1.05);
    cam.lookAt(0, 1.62, 0);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(size, size);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.render(s, cam);
    const url = r.domElement.toDataURL('image/png');
    r.dispose();
    r.forceContextLoss();
    return url;
  } catch {
    return null;
  }
}

/** Rotate `bone` so that a point now at `from` (world) moves to lie along the direction to `to`. */
function aimBone(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  const pivot = new THREE.Vector3();
  bone.getWorldPosition(pivot);
  const d0 = from.clone().sub(pivot).normalize();
  const d1 = to.clone().sub(pivot).normalize();
  if (d0.lengthSq() < 1e-8 || d1.lengthSq() < 1e-8) return;
  const qw = new THREE.Quaternion().setFromUnitVectors(d0, d1);
  const parentQ = new THREE.Quaternion();
  bone.parent!.getWorldQuaternion(parentQ);
  const boneQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneQ);
  // new world rotation = qw * boneQ; local = parent^-1 * that
  bone.quaternion.copy(parentQ.invert().multiply(qw.multiply(boneQ)));
  bone.updateMatrixWorld(true);
}

export interface PlayerBody {
  /** Full body under the camera (head hidden): legs and feet when you look down. */
  body: Person;
  /** First-person right arm holding the phone; parent it to the camera. */
  arm: THREE.Group;
  /** World positions of the phone screen's corners (TL, TR, BR, BL), to place the on-screen phone content. */
  screenWorld: () => THREE.Vector3[];
  /** Re-solve the grip (call after the arm group moved). */
  pose: () => void;
  setOutfit: (o: 'hoodie' | 'shirt') => void;
}

/**
 * The player's own body: the same Quaternius man as Sardor, in his own colours. One copy walks under the
 * camera with its head hidden; a second, attached to the camera, is only a right arm that raises the phone.
 */
export async function createPlayerBody(): Promise<PlayerBody> {
  const { scene, clips } = await loadPerson('Casual_Hoodie.glb');
  const prep = (m: THREE.Object3D) => {
    smoothShading(m);
    setColor(m, 'Skin', 0xd9ad8c, 0.75);
    setColor(m, 'Purple', 0x2f3540, 0.9); // dark grey hoodie
    setColor(m, 'LightBlue', 0x232a38, 0.9); // dark jeans
    setColor(m, 'Hair', 0x1a1410, 0.9);
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m);
    const h = box.max.y - box.min.y;
    if (h > 0.01) m.scale.multiplyScalar(1.74 / h);
    m.updateMatrixWorld(true);
  };
  const recolour = (m: THREE.Object3D, o: 'hoodie' | 'shirt') => {
    m.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) if (mat.name === 'Purple') (mat as THREE.MeshStandardMaterial).color.setHex(o === 'shirt' ? 0xf3f1ea : 0x2f3540);
    });
  };

  // ---- walking body
  const bodyModel = SkeletonUtils.clone(scene);
  prep(bodyModel);
  bodyModel.traverse((o) => {
    if (o.name === 'Casual_Head') o.visible = false;
  });
  const body = new Person(bodyModel, clips);
  body.play('Idle', 0.01);

  // ---- arm in front of the camera
  const armModel = SkeletonUtils.clone(scene);
  prep(armModel);
  const bones: Record<string, THREE.Object3D> = {};
  armModel.traverse((o) => {
    bones[o.name] = o;
    if (o.name === 'Casual_Head' || o.name === 'Casual_Legs' || o.name === 'Casual_Feet') o.visible = false;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.frustumCulled = false;
      m.renderOrder = 10;
    }
  });
  // fold the left arm away
  bones['ShoulderL']?.scale.setScalar(0.001);
  const arm = new THREE.Group();
  const holder = new THREE.Group();
  holder.rotation.y = Math.PI; // faces the way the camera looks; his right is +x
  holder.add(armModel);
  arm.add(holder);
  // put his right shoulder below, right of and a little behind the eye
  const sh = new THREE.Vector3();
  armModel.updateMatrixWorld(true);
  holder.updateMatrixWorld(true);
  bones['UpperArmR'].getWorldPosition(sh);
  holder.position.set(0.17 - sh.x, -0.24 - sh.y, 0.1 - sh.z);

  // the phone, upright in front of you
  const phone = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.5 });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.148, 0.008), bodyM);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.141), new THREE.MeshBasicMaterial({ color: 0x0b0e16 }));
  glass.position.z = 0.0042;
  phone.add(shell, glass);
  phone.position.set(0.012, -0.012, -0.2);
  phone.rotation.set(0.06, -0.08, 0);
  phone.traverse((o) => ((o as THREE.Mesh).renderOrder = 11));
  arm.add(phone);
  const corners = [
    new THREE.Vector3(-0.033, 0.0705, 0.0043),
    new THREE.Vector3(0.033, 0.0705, 0.0043),
    new THREE.Vector3(0.033, -0.0705, 0.0043),
    new THREE.Vector3(-0.033, -0.0705, 0.0043),
  ];
  const screenCorners = corners.map(() => new THREE.Vector3());
  const screenWorld = () => {
    phone.updateWorldMatrix(true, false);
    corners.forEach((c, i) => screenCorners[i].copy(c).applyMatrix4(phone.matrixWorld));
    return screenCorners;
  };

  const pose = () => {
    arm.updateMatrixWorld(true);
    const up = bones['UpperArmR'], lo = bones['LowerArmR'], wr = bones['WristR'];
    if (!up || !lo || !wr) return;
    // wrist below the phone's lower right corner, hand behind it
    const target = phone.localToWorld(new THREE.Vector3(0.028, -0.085, -0.03));
    const S = new THREE.Vector3(), E = new THREE.Vector3(), Wp = new THREE.Vector3();
    up.getWorldPosition(S);
    lo.getWorldPosition(E);
    wr.getWorldPosition(Wp);
    const a = S.distanceTo(E), b = E.distanceTo(Wp);
    const toT = target.clone().sub(S);
    const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const u = toT.normalize();
    // elbow drops down and out to the right
    const pole = arm.localToWorld(new THREE.Vector3(0.45, -0.7, 0.1)).sub(arm.localToWorld(new THREE.Vector3()));
    const n = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const elbow = S.clone().add(u.clone().multiplyScalar(a * cosA)).add(n.multiplyScalar(a * sinA));
    aimBone(up, E, elbow);
    lo.getWorldPosition(E);
    wr.getWorldPosition(Wp);
    aimBone(lo, Wp, target);
    // fingers point up along the back of the phone
    // the finger roots all start at the palm's centre, so take directions from the middle joints
    const knuckle = new THREE.Vector3();
    bones['Middle3R']?.getWorldPosition(knuckle);
    aimBone(wr, knuckle, phone.localToWorld(new THREE.Vector3(-0.012, 0.03, -0.012)));
    // roll the hand so the palm faces the phone (towards the camera)
    const ip = new THREE.Vector3(), pp = new THREE.Vector3(), wp = new THREE.Vector3(), mp = new THREE.Vector3();
    bones['Index3R']?.getWorldPosition(ip);
    bones['Pinky3R']?.getWorldPosition(pp);
    wr.getWorldPosition(wp);
    bones['Middle3R']?.getWorldPosition(mp);
    const f = mp.clone().sub(wp).normalize();
    const side = ip.clone().sub(pp).normalize();
    const palm = new THREE.Vector3().crossVectors(side, f).normalize();
    const want = phone.localToWorld(new THREE.Vector3(0, 0, 1)).sub(phone.localToWorld(new THREE.Vector3())).normalize();
    const pr = palm.clone().sub(f.clone().multiplyScalar(palm.dot(f))).normalize();
    const wr2 = want.clone().sub(f.clone().multiplyScalar(want.dot(f))).normalize();
    let ang = Math.acos(THREE.MathUtils.clamp(pr.dot(wr2), -1, 1));
    if (new THREE.Vector3().crossVectors(pr, wr2).dot(f) < 0) ang = -ang;
    const qRoll = new THREE.Quaternion().setFromAxisAngle(f, ang);
    const pq = new THREE.Quaternion();
    wr.parent!.getWorldQuaternion(pq);
    const wq = new THREE.Quaternion();
    wr.getWorldQuaternion(wq);
    wr.quaternion.copy(pq.invert().multiply(qRoll.multiply(wq)));
    wr.updateMatrixWorld(true);
    // curl the fingers round the phone's edge, the thumb along its side
    for (const fname of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let j = 1; j <= 3; j++) {
        const bn = bones[`${fname}${j}R`];
        const child = bones[`${fname}${j + 1}R`];
        if (!bn || !child) continue;
        const bp = new THREE.Vector3(), cp = new THREE.Vector3();
        bn.getWorldPosition(bp);
        child.getWorldPosition(cp);
        const dir = cp.clone().sub(bp);
        const len = dir.length();
        const tgt = bp.clone().add(dir.normalize().multiplyScalar(len * 0.8)).add(want.clone().multiplyScalar(-len * 0.55));
        aimBone(bn, cp, tgt);
      }
    }
    // thumb lies along the right edge of the screen
    const thumbPath: [string, string, THREE.Vector3][] = [
      ['Thumb1R', 'Thumb2R', new THREE.Vector3(0.041, -0.05, 0.004)],
      ['Thumb2R', 'Thumb3R', new THREE.Vector3(0.037, -0.022, 0.007)],
    ];
    for (const [bn, cn, local] of thumbPath) {
      const bb = bones[bn], cc = bones[cn];
      if (!bb || !cc) continue;
      const cp = new THREE.Vector3();
      cc.getWorldPosition(cp);
      aimBone(bb, cp, phone.localToWorld(local.clone()));
    }
  };

  return {
    body,
    arm,
    screenWorld,
    pose,
    setOutfit: (o) => {
      recolour(bodyModel, o);
      recolour(armModel, o);
    },
  };
}
