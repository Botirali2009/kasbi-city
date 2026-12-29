import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** One set of loaders for the whole open world, so the KTX2 transcoder is fetched and started once. */
let ktx2: KTX2Loader | null = null;
let gltf: GLTFLoader | null = null;

/** The transcoder has to know which compressed formats the graphics chip can read. */
export function initAssetLoaders(renderer: THREE.WebGLRenderer): void {
  getKtx2Loader().detectSupport(renderer);
}

export function getKtx2Loader(): KTX2Loader {
  if (!ktx2) {
    // public/basis is copied from three/examples/jsm/libs/basis; update it together with three.
    ktx2 = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2);
  }
  return ktx2;
}

export function getGltfLoader(): GLTFLoader {
  if (!gltf) {
    gltf = new GLTFLoader();
    gltf.setMeshoptDecoder(MeshoptDecoder);
    gltf.setKTX2Loader(getKtx2Loader());
  }
  return gltf;
}
