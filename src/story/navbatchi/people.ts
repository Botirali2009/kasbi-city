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

/** Ergash aka: night guard in a navy uniform vest and cap, with a torch. */
export async function createGuard(): Promise<{ person: Person; torch: THREE.SpotLight }> {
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
  // torch in the right hand
  const torchGroup = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.019, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.4, metalness: 0.6 }),
  );
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.024, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xfff2d0, emissiveIntensity: 2 }),
  );
  lens.position.y = 0.125;
  torchGroup.add(body, lens);
  const torch = new THREE.SpotLight(0xfff1d6, 6, 9, 0.38, 0.55, 1.6);
  torch.position.y = 0.14;
  torch.target.position.set(0, 2, 0);
  torchGroup.add(torch, torch.target);

  const person = new Person(model, clips);
  // bone space on these rigs is in centimetres-ish units; attach after we know the scale
  model.updateMatrixWorld(true);
  const attach = (bone: THREE.Object3D | null, obj: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler) => {
    if (!bone) return;
    const ws = new THREE.Vector3();
    bone.getWorldScale(ws);
    obj.scale.setScalar(1 / ws.x);
    obj.position.copy(pos).multiplyScalar(1 / ws.x);
    obj.rotation.copy(rot);
    bone.add(obj);
  };
  attach(head, cap, new THREE.Vector3(0, 0.2, 0.005), new THREE.Euler(-0.08, 0, 0));
  attach(wristR, torchGroup, new THREE.Vector3(0.0, 0.07, 0.035), new THREE.Euler(0, 0, 0));
  return { person, torch };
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
