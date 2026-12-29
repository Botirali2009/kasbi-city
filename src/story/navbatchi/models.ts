import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** The story's own prop models (public/models/story/props), packed with docs/tools/prop-pipeline.mjs. */
const BASE = (import.meta.env.BASE_URL || '/') + 'models/story/props/';

let loader: GLTFLoader | null = null;

export async function loadProp(file: string): Promise<THREE.Group> {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return (await loader.loadAsync(BASE + file)).scene;
}

/** Draw over the texture of the material `name` (a page or label left blank in the model), upright, in pixels. */
export function drawOn(model: THREE.Object3D, name: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): void {
  model.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!mat || mat.name !== name || !mat.map) return;
    const img = mat.map.image as ImageBitmap;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    draw(ctx, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    // glTF textures start at the top left
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    mat.map.dispose();
    mat.map = t;
    mat.needsUpdate = true;
  });
}
