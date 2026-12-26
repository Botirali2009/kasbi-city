import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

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
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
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
            mesh.frustumCulled = false;
          });
          return g.scene;
        })
        .catch(() => null);
      models.set(name, p);
    }
    return p;
  };

  const request = (req: NpcAvatarRequest): void => {
    void Promise.all([loadModel(req.model), loadClips()])
      .then(([base, clips]) => {
        if (disposed || !base) return;
        const object = cloneSkinned(base);
        const shadow = castShadow();
        object.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = shadow;
            mesh.receiveShadow = false;
            mesh.frustumCulled = false;
          }
        });
        object.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(object);
        const modelHeight = Math.max(0.5, box.max.y - box.min.y);
        const mixer = new THREE.AnimationMixer(object);
        const actions = new Map<NpcAvatarState, THREE.AnimationAction>();
        (Object.keys(CLIP_SOURCE) as NpcAvatarState[]).forEach((state) => {
          const src = CLIP_SOURCE[state];
          const clip = clips.get(req.female ? src.f : src.m) ?? clips.get(src.m);
          if (clip) actions.set(state, mixer.clipAction(clip));
        });
        req.onReady({ object, mixer, actions, current: null, modelHeight, pendingDt: 0 });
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
