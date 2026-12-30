import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';


/**
 * People of the story, from Microsoft Rocketbox (MIT, see CREDITS.md), converted to small GLB files with
 * their animations: night guard Ergash aka, classmate Sardor, teacher Gulnora opa, mum and the player.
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

type Anim = 'Idle' | 'Idle_Neutral' | 'Walk' | 'Wave' | 'Interact' | 'Talk' | 'Give' | 'Call' | 'Text';

export class Person {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private head: THREE.Object3D | null = null;
  private jaw: THREE.Object3D | null = null;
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
    clips = clips.map(inPlace);
    this.mixer = new THREE.AnimationMixer(model);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
    model.traverse((o) => {
      if (o.name === 'Bip01_MJaw') this.jaw = o;
      if (o.name === 'Head' || o.name === 'Bip01_Head') {
        this.head = o;
        this.headRest.copy(o.quaternion);
      }
      if (o.name === 'Neck' || o.name === 'Bip01_Neck') {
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
      // the jaw moves with the syllables
      if (this.jaw) this.turnBone(this.jaw, Math.max(0, Math.sin(this.talkT * 13) * 0.09 + Math.sin(this.talkT * 5.3) * 0.04), 0);
    } else this.talkT = 0;
  }
}

/**
 * Rocketbox walks carry the stride in the root bone's position: the body would walk away from where the game
 * puts it and snap back each cycle. Remove the steady drift (keep the bob), so people walk on the spot.
 */
const inPlaceCache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
function inPlace(c: THREE.AnimationClip): THREE.AnimationClip {
  const hit = inPlaceCache.get(c);
  if (hit) return hit;
  let out = c;
  const tr = c.tracks.find((t) => /^Bip01\.position$/.test(t.name));
  if (tr && tr.times.length > 2) {
    const v = tr.values;
    const n = tr.times.length;
    const T = tr.times[n - 1] - tr.times[0];
    const drift = [0, 1, 2].map((k) => v[(n - 1) * 3 + k] - v[k]);
    const range = [0, 1, 2].map((k) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < n; i++) {
        lo = Math.min(lo, v[i * 3 + k]);
        hi = Math.max(hi, v[i * 3 + k]);
      }
      return hi - lo;
    });
    const big = drift.map((d, k) => Math.abs(d) > 0.5 * range[k] && range[k] > 1e-4);
    if (big.some(Boolean) && T > 0) {
      const nv = new Float32Array(v.length);
      for (let i = 0; i < n; i++) {
        const f = (tr.times[i] - tr.times[0]) / T;
        for (let k = 0; k < 3; k++) nv[i * 3 + k] = big[k] ? v[i * 3 + k] - drift[k] * f : v[i * 3 + k];
      }
      const nt = new THREE.VectorKeyframeTrack(tr.name, Array.from(tr.times), Array.from(nv));
      out = new THREE.AnimationClip(c.name, c.duration, c.tracks.map((t) => (t === tr ? nt : t)));
    }
  }
  inPlaceCache.set(c, out);
  return out;
}

async function loadPerson(file: string): Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  const g = await gltfLoader().loadAsync(BASE + file);
  return { scene: g.scene, clips: g.animations };
}

/** Scale a Rocketbox model (exported in centimetres) to a real height in metres, feet on the floor. */
function fitHeight(model: THREE.Object3D, h: number) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const k = h / Math.max(0.01, box.max.y - box.min.y);
  model.scale.multiplyScalar(k);
  model.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(model);
  model.position.y -= b2.min.y;
  model.updateMatrixWorld(true);
}

/** Hide one part of a Rocketbox mesh (head, hair) by its material name, e.g. the player's own head. */
function hideMaterials(model: THREE.Object3D, test: RegExp) {
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((mat) => {
      if (!test.test(mat.name)) return mat;
      const c = mat.clone();
      c.visible = false;
      return c;
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
}

/** Attach `obj` to `bone` at a pose given in the character's own space (metres, facing +z), whatever the bone axes. */
function attachAt(bone: THREE.Object3D | null, obj: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler) {
  if (!bone) return;
  bone.updateWorldMatrix(true, false);
  const want = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1));
  const local = bone.matrixWorld.clone().invert().multiply(want);
  local.decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
}


/** Ergash aka: night guard in a navy uniform vest and cap, a flashlight on his belt. */
export async function createGuard(): Promise<{ person: Person; torch: THREE.SpotLight; key: THREE.Object3D; hand: THREE.Object3D | null }> {
  // Ergash aka: Microsoft Rocketbox "Male_Adult_05" (MIT), with a guard's cap, torch and key added here
  const { scene, clips } = await loadPerson('guard.glb');
  const model = SkeletonUtils.clone(scene);
  fitHeight(model, 1.76);
  let head: THREE.Object3D | null = null;
  let wristR: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (o.name === 'Bip01_Head') head = o;
    if (o.name === 'Bip01_R_Hand') wristR = o;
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
  cap.scale.setScalar(0.94);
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
  person.play('Idle', 0.01);
  person.update(0.01);
  model.updateMatrixWorld(true);
  let hips: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (o.name === 'Bip01_Pelvis') hips = o;
  });
  // cap sits on the crown of his head
  const hb = new THREE.Box3().setFromObject(model);
  const hp = new THREE.Vector3();
  (head as THREE.Object3D | null)?.getWorldPosition(hp);
  attachAt(head, cap, new THREE.Vector3(hp.x, hb.max.y - 0.062, hp.z + 0.005), new THREE.Euler(-0.08, 0, 0));
  // on the left hip (the side you see from the door), head down, tilted slightly forward
  attachAt(hips, torchGroup, new THREE.Vector3(0.2, 0.92, 0.06), new THREE.Euler(Math.PI + 0.15, 0, 0.12));
  // the key isn't parented to the hand: the game holds it at the palm each frame, so it is always in view
  keyGroup.scale.setScalar(1.9);
  return { person, torch, key: keyGroup, hand: wristR };
}

/**
 * Women of chapter 2, from Microsoft Rocketbox (MIT, see CREDITS.md): class teacher Gulnora opa
 * ("Business_Female_03") and the player's mother ("Female_Adult_11"), scaled to a real height.
 */
export async function createWoman(kind: 'teacher' | 'mom' | 'tursunoy'): Promise<Person> {
  // Tursunoy opa, the old history teacher who keeps the museum: "Female_Adult_06"
  const { scene, clips } = await loadPerson(`${kind}.glb`);
  const model = SkeletonUtils.clone(scene);
  fitHeight(model, kind === 'teacher' ? 1.66 : kind === 'mom' ? 1.62 : 1.58);
  const person = new Person(model, clips);
  person.play('Idle', 0.01);
  return person;
}

/**
 * Dilnoza Karimova, 11-B: our own model (docs/tools/dilnoza), on the Rocketbox skeleton. The hair is drawn twice,
 * a solid core and a soft blended edge, so the hairline is not jagged. `tint` changes the materials first.
 */
export async function createDilnoza(tint?: (m: THREE.MeshStandardMaterial) => void): Promise<Person> {
  const { scene, clips } = await loadPerson('dilnoza.glb');
  const model = SkeletonUtils.clone(scene);
  fitHeight(model, 1.64);
  const hair: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    tint?.(mat);
    m.material = mat;
    if (mat.name === 'hair') {
      mat.alphaTest = 0.6;
      // an even soft sheen: the glossy texture sparkled white between the locks from a few metres away
      mat.roughnessMap = null;
      mat.metalnessMap = null;
      mat.metalness = 0;
      mat.roughness = 0.72;
      mat.normalScale.setScalar(0.5);
      hair.push(m);
    }
  });
  const person = new Person(model, clips);
  for (const m of hair) {
    const edge = m.clone();
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    mat.transparent = true;
    mat.depthWrite = false;
    mat.alphaTest = 0.03;
    edge.material = mat;
    edge.renderOrder = 2;
    m.parent?.add(edge);
  }
  person.play('Idle', 0.01);
  person.update(0.01);
  return person;
}

/** Dilnoza in the anomalies: `dark` is the silhouette at the end of the corridor, otherwise she stands in the yard. */
export function createShadowGirl(dark: boolean): Promise<Person> {
  return createDilnoza((c) => {
    c.envMapIntensity = 0;
    if (dark) {
      c.color.setHex(0x060608);
      c.roughness = 1;
    } else {
      // the yard is almost black at night: a little of her own colour keeps her visible from the window
      c.emissive.setHex(0x3a3936);
      c.emissiveMap = c.map;
    }
  });
}

/** Dilnoza's phone from the guard's lost-property box: soft blue case with a "D.K." sticker on the back. */
export function makeHerPhone(): THREE.Group {
  const { group } = makePhone(0x5d8fd6);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f6f1e2';
  x.fillRect(0, 0, 128, 64);
  x.fillStyle = '#1f3c6e';
  x.font = '700 40px Arial';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('D.K.', 64, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.015), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  sticker.position.set(0, -0.02, -0.0045);
  sticker.rotation.y = Math.PI;
  group.add(sticker);
  group.traverse((o) => ((o as THREE.Mesh).renderOrder = 0));
  // held up to you by the back, so the sticker faces you
  group.rotation.y = Math.PI;
  const holder = new THREE.Group();
  holder.add(group);
  holder.scale.setScalar(2.2);
  holder.visible = false;
  return holder;
}

/** Sardor: the classmate on the phone. Returns a small portrait (data URL) for the call screen. */
export async function renderPortrait(file = 'sardor.glb', size = 256): Promise<string | null> {
  try {
    const { scene, clips } = await loadPerson(file);
    const model = SkeletonUtils.clone(scene);
    fitHeight(model, 1.76);
    const mixer = new THREE.AnimationMixer(model);
    const idle = clips.find((c) => c.name === 'Idle') ?? clips[0];
    if (idle) {
      mixer.clipAction(idle).play();
      mixer.update(0.4);
    }
    model.updateMatrixWorld(true);
    const headP = new THREE.Vector3(0, 1.62, 0);
    model.getObjectByName('Bip01_Head')?.getWorldPosition(headP);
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
    cam.position.set(headP.x + 0.16, headP.y + 0.1, headP.z + 1.0);
    cam.lookAt(headP.x, headP.y + 0.06, headP.z);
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

/** A modern smartphone: thin metal frame, rounded corners, black glass with a narrow bezel, camera bump on the back. */
function makePhone(caseColor?: number): { group: THREE.Group; screen: THREE.Vector3[] } {
  const W = 0.0716, H = 0.1476, D = 0.0078;
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: caseColor ?? 0x3a3d44, roughness: caseColor ? 0.6 : 0.28, metalness: caseColor ? 0.05 : 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.08, metalness: 0.1 });
  const back = new THREE.MeshStandardMaterial({ color: caseColor ?? 0x23262d, roughness: caseColor ? 0.65 : 0.4, metalness: caseColor ? 0.05 : 0.3 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.0085), frame);
  g.add(body);
  // front glass and back panel, inset into the frame
  const shape = (w: number, h: number, r: number) => {
    const sh = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    sh.moveTo(x + r, y);
    sh.lineTo(x + w - r, y);
    sh.quadraticCurveTo(x + w, y, x + w, y + r);
    sh.lineTo(x + w, y + h - r);
    sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    sh.lineTo(x + r, y + h);
    sh.quadraticCurveTo(x, y + h, x, y + h - r);
    sh.lineTo(x, y + r);
    sh.quadraticCurveTo(x, y, x + r, y);
    return new THREE.ShapeGeometry(sh, 6);
  };
  const front = new THREE.Mesh(shape(W - 0.0016, H - 0.0016, 0.0078), glass);
  front.position.z = D / 2 + 0.0002;
  const rear = new THREE.Mesh(shape(W - 0.0016, H - 0.0016, 0.0078), back);
  rear.position.z = -D / 2 - 0.0002;
  rear.rotation.y = Math.PI;
  g.add(front, rear);
  // camera bump with three lenses
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.0022, 3, 0.006), frame);
  bump.position.set(-W / 2 + 0.019, H / 2 - 0.019, -D / 2 - 0.0011);
  g.add(bump);
  const lensM = new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.05, metalness: 0.6 });
  for (const [lx, ly] of [
    [-0.006, 0.006],
    [-0.006, -0.006],
    [0.007, 0.0],
  ]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0016, 20), lensM);
    l.rotation.x = Math.PI / 2;
    l.position.set(bump.position.x + lx, bump.position.y + ly, -D / 2 - 0.0025);
    g.add(l);
  }
  // side buttons
  const btn = (x: number, y: number, h: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.0012, h, 0.0035), frame);
    b.position.set(x, y, 0);
    g.add(b);
  };
  btn(W / 2 + 0.0005, 0.028, 0.016);
  btn(-W / 2 - 0.0005, 0.036, 0.009);
  btn(-W / 2 - 0.0005, 0.02, 0.009);
  // screen area (inside a ~2 mm bezel)
  const sw = W / 2 - 0.0028, shh = H / 2 - 0.0028, z = D / 2 + 0.0004;
  const screen = [new THREE.Vector3(-sw, shh, z), new THREE.Vector3(sw, shh, z), new THREE.Vector3(sw, -shh, z), new THREE.Vector3(-sw, -shh, z)];
  g.traverse((o) => ((o as THREE.Mesh).renderOrder = 11));
  return { group: g, screen };
}

export interface PlayerBody {
  /** Full body under the camera (head hidden): legs and feet when you look down. */
  body: Person;
  /** First-person arm holding the phone; parent it to the camera. */
  arm: THREE.Group;
  /** World positions of the phone screen's corners (TL, TR, BR, BL), to place the on-screen phone content. */
  screenWorld: () => THREE.Vector3[];
  /** Kept for the game's call after loading; the pose is fixed when the body is built. */
  pose: () => void;
  setOutfit: (o: 'hoodie' | 'shirt') => void;
}

/** Where the phone sits in the hand (m): along the fingers from the knuckles, up the hand, off the palm. */
/** The grip: finger curl (base, middle, tip joints, rad), the phone's turn in the hand, how high it sits, its gap off the fingers. */
export const GRIP = { c0: 0.2, c1: 1.25, c2: 0.95, a: 0.5, y: -0.03, z: 0.004, s: 1, tx: 0, ty: -0.4, tz: 0 };
if (typeof location !== 'undefined') {
  const q = /[?&]grip=([-\d.,]+)/.exec(location.search)?.[1]?.split(',').map(Number);
  if (q && q.length === 10) Object.assign(GRIP, { c0: q[0], c1: q[1], c2: q[2], a: q[3], y: q[4], z: q[5], s: q[6], tx: q[7], ty: q[8], tz: q[9] });
}

/** Drop the triangles of a skinned mesh that aren't mostly skinned to the bones named by `keep`. */
function keepOnly(m: THREE.SkinnedMesh, keep: RegExp) {
  const bones = m.skeleton.bones.map((b) => keep.test(b.name));
  const g = m.geometry.clone();
  const si = g.getAttribute('skinIndex');
  const sw = g.getAttribute('skinWeight');
  const ok = (v: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (bones[si.getComponent(v, k)]) w += sw.getComponent(v, k);
    return w > 0.5;
  };
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: g.getAttribute('position').count }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < idx.length; i += 3) if (ok(idx[i]) && ok(idx[i + 1]) && ok(idx[i + 2])) out.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(out);
  // keep the material groups pointing at what is left
  g.clearGroups();
  if (m.geometry.groups.length) {
    const tri = new Set<number>();
    for (let i = 0; i < idx.length; i += 3) if (ok(idx[i]) && ok(idx[i + 1]) && ok(idx[i + 2])) tri.add(i);
    let start = 0;
    for (const gr of m.geometry.groups) {
      let count = 0;
      for (let i = gr.start; i < gr.start + gr.count; i += 3) if (tri.has(i)) count += 3;
      g.addGroup(start, count, gr.materialIndex ?? 0);
      start += count;
    }
  }
  m.geometry = g;
}

/**
 * The player's own body, Microsoft Rocketbox "Male_Adult_08" (MIT). One copy walks under the camera with its
 * head hidden; a second, attached to the camera, is frozen in Rocketbox's own texting pose and placed so the
 * phone in its right hand sits in front of your eyes.
 */
export async function createPlayerBody(): Promise<PlayerBody> {
  const { scene, clips } = await loadPerson('player.glb');
  // ---- walking body
  const bodyModel = SkeletonUtils.clone(scene);
  fitHeight(bodyModel, 1.76);
  hideMaterials(bodyModel, /head|opacity/i);
  const body = new Person(bodyModel, clips);
  body.play('Idle', 0.01);

  // ---- arm and phone in front of the camera
  const armModel = SkeletonUtils.clone(scene);
  fitHeight(armModel, 1.76);
  hideMaterials(armModel, /head|opacity/i);
  // only the right forearm and hand are kept: every triangle skinned mostly to other bones is dropped
  armModel.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    m.renderOrder = 10;
    if (m.isSkinnedMesh) keepOnly(m, /^Bip01_R_(Forearm|ForeTwist|Hand|Finger)/);
  });
  const text = clips.find((c) => c.name === 'Text');
  if (text) {
    const mixer = new THREE.AnimationMixer(armModel);
    mixer.clipAction(text).play();
    mixer.update(2.2);
  }
  armModel.updateMatrixWorld(true);
  const P = (n: string) => {
    const v = new THREE.Vector3();
    armModel.getObjectByName(n)?.getWorldPosition(v);
    return v;
  };
  // curl the four fingers round the phone's edge (Rocketbox finger joints bend about their local y)
  const bend = new THREE.Quaternion();
  for (const f of [1, 2, 3, 4]) {
    for (const [suffix, ang] of [
      ['', GRIP.c0],
      ['1', GRIP.c1],
      ['2', GRIP.c2],
    ] as const) {
      const bn = armModel.getObjectByName(`Bip01_R_Finger${f}${suffix}`);
      if (bn) bn.quaternion.multiply(bend.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang * GRIP.s));
    }
  }
  // the thumb: turned so it lies along the right edge rather than across the screen
  armModel.getObjectByName('Bip01_R_Finger0')?.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(GRIP.tx, GRIP.ty, GRIP.tz)));
  armModel.updateMatrixWorld(true);
  const wrist = P('Bip01_R_Hand'), mid = P('Bip01_R_Finger2'), idx = P('Bip01_R_Finger1'), pinky = P('Bip01_R_Finger4'), eye = P('Bip01_Head').add(new THREE.Vector3(0, 0.09, 0.08));
  const pip = P('Bip01_R_Finger21');
  const fing = mid.clone().sub(wrist).normalize();
  const side = idx.clone().sub(pinky).normalize();
  const n = new THREE.Vector3().crossVectors(side, fing).normalize();
  if (n.dot(eye.clone().sub(wrist)) < 0) n.negate();
  // the phone rests on the palm, screen to the eyes; its left edge lies at the middle finger joints,
  // so the fingers wrap round that edge and the thumb lies along the right side
  const Z = n.clone();
  const Y = side.clone().sub(Z.clone().multiplyScalar(side.dot(Z))).normalize().applyAxisAngle(Z, GRIP.a);
  const X = new THREE.Vector3().crossVectors(Y, Z);
  const center = pip
    .clone()
    .add(X.clone().multiplyScalar(0.0716 / 2))
    .add(Y.clone().multiplyScalar(GRIP.y))
    .add(Z.clone().multiplyScalar(0.0078 / 2 + GRIP.z));
  const phoneInModel = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(center);
  // where the phone should be in camera space: centred a little low, ~20 cm away, tilted back slightly
  const phoneInCam = new THREE.Matrix4().compose(
    new THREE.Vector3(0.004, -0.018, -0.2),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, -0.06, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const holder = new THREE.Group();
  holder.add(armModel);
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(phoneInCam.clone().multiply(phoneInModel.clone().invert()));

  const arm = new THREE.Group();
  arm.add(holder);
  const phone = makePhone();
  phone.group.matrixAutoUpdate = false;
  phone.group.matrix.copy(phoneInCam);
  arm.add(phone.group);
  const screenCorners = phone.screen.map(() => new THREE.Vector3());
  const screenWorld = () => {
    phone.group.updateWorldMatrix(true, false);
    phone.screen.forEach((c, i) => screenCorners[i].copy(c).applyMatrix4(phone.group.matrixWorld));
    return screenCorners;
  };
  const pose = () => undefined;
  return { body, arm, screenWorld, pose, setOutfit: () => undefined };
}
