import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { getGltfLoader } from './assetLoaders';

/**
 * Realistic school people for the public map: Microsoft Rocketbox avatars (MIT licence) with
 * Rocketbox motion clips. The procedural block bodies in npcSystem stay as a fallback until the
 * avatar for an NPC has loaded, and are hidden after that.
 */

export type NpcAvatarState =
  | 'walk'
  | 'idle'
  | 'sitTable'
  | 'sitChair'
  | 'talk'
  | 'listen'
  | 'wave'
  | 'present'
  | 'look'
  | 'dust';

export interface NpcAvatarRig {
  object: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<NpcAvatarState, THREE.AnimationAction>;
  current: NpcAvatarState | null;
  /** Height of the model in metres at scale 1, measured once from the bind pose. */
  modelHeight: number;
  pendingDt: number;
  /** Up close the detailed skin replaces the light one on the same skeleton (downloaded on first use). */
  setNear: (near: boolean) => void;
}

const BASE = '/models/npc/';
const ANIM_URL = `${BASE}npc-anims.glb`;

/** Which clips each sex uses; male clips stand in where a female one does not exist. */
const CLIP_SOURCE: Record<NpcAvatarState, { m: string; f: string }> = {
  walk: { m: 'm_walk', f: 'f_walk' },
  idle: { m: 'm_idle', f: 'f_idle' },
  sitTable: { m: 'm_sitTable', f: 'f_sitTable' },
  sitChair: { m: 'm_sitChair', f: 'f_sitChair' },
  talk: { m: 'm_talk', f: 'f_talk' },
  listen: { m: 'm_listen', f: 'f_listen' },
  wave: { m: 'm_wave', f: 'f_wave' },
  present: { m: 'm_present', f: 'f_present' },
  look: { m: 'm_look', f: 'f_idle' },
  dust: { m: 'm_dust', f: 'f_idle' },
};

export interface NpcAvatarRequest {
  model: string;
  female: boolean;
  onReady: (rig: NpcAvatarRig) => void;
}

export function createNpcAvatarLoader(castShadow: () => boolean) {
  const loader = getGltfLoader();
  let clipsPromise: Promise<Map<string, THREE.AnimationClip>> | null = null;
  const models = new Map<string, Promise<THREE.Object3D | null>>();
  const owned: Array<THREE.Material | THREE.BufferGeometry | THREE.Texture> = [];
  let disposed = false;

  const loadClips = () => {
    if (!clipsPromise) {
      clipsPromise = loader.loadAsync(ANIM_URL).then((g) => {
        const map = new Map<string, THREE.AnimationClip>();
        for (const c of g.animations) map.set(c.name, c);
        return map;
      });
    }
    return clipsPromise;
  };

  /** `name.lo` is the light copy: ~45% of the triangles and 512 px textures (docs/tools/people-pipeline.mjs). */
  const loadModel = (name: string) => {
    let p = models.get(name);
    if (!p) {
      p = loader
        .loadAsync(`${BASE}${name}.glb`)
        .then((g) => {
          g.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            owned.push(mesh.geometry);
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              owned.push(m);
              const sm = m as THREE.MeshStandardMaterial;
              if (sm.map) owned.push(sm.map);
              sm.envMapIntensity = 0.55;
            }
          });
          return g.scene;
        })
        .catch(() => null);
      models.set(name, p);
    }
    return p;
  };

  const request = (req: NpcAvatarRequest): void => {
    void Promise.all([loadModel(`${req.model}.lo`), loadClips()])
      .then(([base, clips]) => {
        if (disposed || !base) return;
        const object = cloneSkinned(base);
        const shadow = castShadow();
        object.updateMatrixWorld(true);
        const farSkin: THREE.SkinnedMesh[] = [];
        object.traverse((o) => {
          if ((o as THREE.SkinnedMesh).isSkinnedMesh) farSkin.push(o as THREE.SkinnedMesh);
        });
        const box = new THREE.Box3().setFromObject(object);
        const modelHeight = Math.max(0.5, box.max.y - box.min.y);
        // One generous sphere around the body in any pose lets people behind the camera be skipped.
        const prepare = (mesh: THREE.SkinnedMesh) => {
          mesh.castShadow = shadow;
          mesh.receiveShadow = false;
          mesh.updateMatrixWorld(true);
          const toMesh = mesh.matrixWorld.clone().invert().multiply(object.matrixWorld);
          mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, modelHeight * 0.5, 0), modelHeight * 0.95).applyMatrix4(toMesh);
        };
        farSkin.forEach(prepare);

        let nearSkin: THREE.SkinnedMesh[] | null = null;
        let near = false;
        const showSkin = () => {
          const useNear = near && nearSkin !== null && nearSkin.length > 0;
          farSkin.forEach((m) => (m.visible = !useNear));
          nearSkin?.forEach((m) => (m.visible = useNear));
        };
        const setNear = (next: boolean) => {
          if (next === near) return;
          near = next;
          showSkin();
          if (!near || nearSkin) return;
          nearSkin = [];
          void loadModel(req.model).then((hi) => {
            if (disposed || !hi) return;
            const skins: THREE.SkinnedMesh[] = [];
            hi.traverse((o) => {
              const src = o as THREE.SkinnedMesh;
              if (!src.isSkinnedMesh) return;
              const bones = src.skeleton.bones.map((b) => object.getObjectByName(b.name) as THREE.Bone | undefined);
              if (bones.some((b) => !b)) return;
              const mesh = new THREE.SkinnedMesh(src.geometry, src.material);
              mesh.bind(new THREE.Skeleton(bones as THREE.Bone[], src.skeleton.boneInverses), src.bindMatrix);
              mesh.castShadow = farSkin[0]?.castShadow ?? shadow;
              farSkin[0]?.parent?.add(mesh);
              mesh.boundingSphere = farSkin[0]?.boundingSphere?.clone() ?? null;
              skins.push(mesh);
            });
            nearSkin = skins;
            showSkin();
          });
        };
        const mixer = new THREE.AnimationMixer(object);
        const actions = new Map<NpcAvatarState, THREE.AnimationAction>();
        (Object.keys(CLIP_SOURCE) as NpcAvatarState[]).forEach((state) => {
          const src = CLIP_SOURCE[state];
          const clip = clips.get(req.female ? src.f : src.m) ?? clips.get(src.m);
          if (clip) actions.set(state, mixer.clipAction(clip));
        });
        req.onReady({ object, mixer, actions, current: null, modelHeight, pendingDt: 0, setNear });
      })
      .catch(() => {
        // Keep the procedural body when a model cannot load.
      });
  };

  const dispose = () => {
    disposed = true;
    owned.forEach((o) => o.dispose());
  };

  return { request, dispose };
}

/** Switch the avatar to a state with a short cross-fade. */
export function setAvatarState(rig: NpcAvatarRig, state: NpcAvatarState, timeScale = 1): void {
  const next = rig.actions.get(state) ?? rig.actions.get('idle');
  if (!next) return;
  next.timeScale = timeScale;
  if (rig.current === state) return;
  const prev = rig.current ? rig.actions.get(rig.current) : null;
  next.reset();
  next.enabled = true;
  next.setEffectiveWeight(1);
  // Long idle clips start at a random point so a group of people never moves in sync.
  if (state !== 'walk' && state !== 'wave') next.time = Math.random() * next.getClip().duration;
  next.play();
  if (prev && prev !== next) prev.crossFadeTo(next, 0.35, false);
  rig.current = state;
}
