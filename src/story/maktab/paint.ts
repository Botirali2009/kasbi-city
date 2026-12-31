import * as THREE from 'three';

let lettersHere = false;
const letters = Promise.all(['Oranienbaum', '"Bad Script"'].map((f) => document.fonts.load(`40px ${f}`, 'Osh'))).then(() => {
  lettersHere = true;
}, () => undefined);

export const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const pen = c.getContext('2d')!;
  draw(pen);
  const t = new THREE.CanvasTexture(c);
  // drawn again once the story's own letters are here
  if (!lettersHere)
    void letters.then(() => {
      pen.clearRect(0, 0, w, h);
      draw(pen);
      t.needsUpdate = true;
    });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

export const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
