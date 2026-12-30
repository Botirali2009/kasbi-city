import * as THREE from 'three';
import type { Building } from './kasbiData';
import { BULB, TEX, WHITE, type MeshBuffer, type RGB } from './meshBuffer';
import { SHOP_LIGHT } from './nightLight';
import { box, face, type At } from './stalls';

type P3 = [number, number, number];

const HIGH = 6.7;
const PALE: RGB = [1.0, 1.0, 0.98];
const LINE: RGB = [0.3, 0.32, 0.35];
const GREEN: RGB = [0.22, 1.0, 0.5];
/** Jets of the long pool: along the front, distance from it. */
const JETS: ReadonlyArray<readonly [number, number]> = [[-17.5, 9.2], [-12.5, 9.2], [-7.5, 9.2]];
const COLUMNS = [6.2, 9.4, 12.6, 15.8];

const sideOf = (b: Building) => {
  const [nu, nv] = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)[b.front];
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const at = (u: number, y: number, v: number): P3 => [b.x + u * c - v * s, y, b.z + u * s + v * c];
  return { front: face(at, nu * b.w, nv * b.d, [nu, nv]), half: b.front < 2 ? b.d : b.w, deep: 2 * (b.front < 2 ? b.w : b.d) };
};

/** Frame of the front of the building: along it, up, and away from it. */
export const farovonFront = (b: Building): At => sideOf(b).front;

/** The Farovon shopping centre after its photograph: striped white band over a long glass front, pool with fountains, lit columns along the path. */
export function farovon(base: MeshBuffer, detail: MeshBuffer, b: Building): void {
  const { front: at, half, deep } = sideOf(b);
  box(base, at, 0, -deep / 2, half, deep / 2, 0, HIGH - 0.5, [0.9, 0.9, 0.88], TEX.plaster);
  box(base, at, 0, -deep / 2, half + 0.04, deep / 2 + 0.04, 0, 0.5, [0.5, 0.5, 0.52], TEX.concrete);
  // The band that hangs over the windows and runs round the corners
  box(base, at, 0, -deep / 2 + 0.3, half + 0.35, deep / 2 + 0.35, 4.05, HIGH, PALE, TEX.plaster);
  const f = 0.66;
  for (let y = 4.45; y < 5.9; y += 0.36) detail.quad(at(-half - 0.35, y, f), at(half + 0.35, y, f), at(half + 0.35, y + 0.1, f), at(-half - 0.35, y + 0.1, f), [0, half / 2, 0, 0.05], LINE, TEX.metalRoof);
  const teeth = Math.round(half / 0.42);
  for (let k = 0; k < teeth; k++) {
    const l = -half - 0.2 + ((k + 0.5) * (2 * half + 0.4)) / teeth;
    detail.quad(at(l - 0.2, 6.05, f), at(l + 0.2, 6.05, f), at(l + 0.2, 6.42, f), at(l - 0.2, 6.42, f), [0, 0.1, 0, 0.1], LINE, TEX.metalRoof);
  }
  box(detail, at, 0, 0.35, half + 0.42, 0.36, HIGH, HIGH + 0.12, LINE, TEX.metalRoof);
  // Glass between slim white posts
  const n = Math.round(half / 2);
  const step = (2 * half) / n;
  const looks = [TEX.shopFood, TEX.shopHouse, TEX.shopFood, TEX.shopCloth, TEX.shopHouse];
  for (let k = 0; k < n; k++) {
    const l = -half + (k + 0.5) * step;
    detail.hue = 60;
    detail.quad(at(l - step / 2 + 0.12, 0.3, 0.05), at(l + step / 2 - 0.12, 0.3, 0.05), at(l + step / 2 - 0.12, 4.05, 0.05), at(l - step / 2 + 0.12, 4.05, 0.05), [0, 1, 0, 1], WHITE, looks[k % looks.length], 0.95);
    detail.hue = 0;
    if (k % 2 === 0) detail.lamp(at(l, 2, 2.4), 8, SHOP_LIGHT, false);
  }
  for (let k = 0; k <= n; k++) box(base, at, Math.min(half - 0.12, Math.max(0.12 - half, -half + k * step)), 0.1, 0.12, 0.12, 0, 4.05, PALE, TEX.plaster);
  // Terrace, steps and the path to the street
  box(base, at, 0, 1.3, half, 1.3, 0, 0.22, [0.9, 0.89, 0.87], TEX.paving);
  box(base, at, 0, 2.8, half, 0.2, 0, 0.14, [0.8, 0.79, 0.77], TEX.concrete);
  base.quad(at(-2.4, 0.08, 18), at(2.4, 0.08, 18), at(2.4, 0.08, 3), at(-2.4, 0.08, 3), [0, 1.6, 0, 5], [1.1, 1.08, 1.04], TEX.paving);
  for (const o of COLUMNS)
    for (const s of [-1, 1]) {
      const p = (y: number, r = 0, a = 0): P3 => at(s * 2.9 + Math.cos(a) * r, y, o + Math.sin(a) * r);
      base.bar(p(0), p(2.9), 0.06, [0.85, 0.86, 0.88], TEX.metalRoof, 6);
      // A rope of light wound round the post, green leaves of light on top
      detail.hue = BULB;
      for (let k = 0; k < 20; k++) detail.bar(p(0.2 + k * 0.13, 0.09, k * 1.1), p(0.33 + k * 0.13, 0.09, (k + 1) * 1.1), 0.02, [0.8, 0.95, 1.0], TEX.plaster, 3, 0.02, 1);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        detail.bar(p(2.9, 0, a), p(3.2, 0.45, a), 0.025, GREEN, TEX.plaster, 3, 0.022, 1);
        detail.bar(p(3.2, 0.45, a), p(2.95, 0.95, a), 0.022, GREEN, TEX.plaster, 3, 0.012, 1);
      }
      detail.hue = 0;
      detail.lamp(p(2.9), 4.5, [0.2, 0.75, 0.42], true);
    }
  // Pool
  const [c, o, hl, ho] = [-12.5, 9.2, 7.6, 2.2];
  for (const [l, q, a, d] of [[c, o - ho, hl + 0.2, 0.2], [c, o + ho, hl + 0.2, 0.2], [c - hl, o, 0.2, ho], [c + hl, o, 0.2, ho]] as const) box(base, at, l, q, a, d, 0, 0.55, PALE, TEX.concrete);
  base.quad(at(c - hl, 0.4, o + ho), at(c + hl, 0.4, o + ho), at(c + hl, 0.4, o - ho), at(c - hl, 0.4, o - ho), [0, 3, 0, 1], [0.7, 1.1, 1.15], TEX.water);
  for (const [l, q] of JETS) detail.lamp(at(l, 0.6, q), 5, [0.15, 0.6, 0.55], false);
}

/** Things in front that stop people and cars: along, out, half sizes, height. */
export const FAROVON_SOLIDS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [-12.5, 9.2, 7.8, 2.4, 0.6],
  ...COLUMNS.flatMap((o) => [-2.9, 2.9].map((l) => [l, o, 0.1, 0.1, 2.9] as const)),
];

export interface FarovonShow {
  group: THREE.Group;
  setNight: (level: number) => void;
  tick: (dt: number) => void;
  dispose: () => void;
}

/** Letters on the roof and the water of the fountains. */
export function farovonShow(b: Building): FarovonShow {
  const at = farovonFront(b);
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const word = (t: string, x: number, size: number, color: string) => {
    c.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    c.lineWidth = size / 14;
    c.strokeStyle = '#ffffff';
    c.fillStyle = color;
    c.strokeText(t, x, 226);
    c.fillText(t, x, 226);
  };
  word('SAVDO', 270, 118, '#5b45f0');
  word('FAROVON', 980, 165, '#18c98a');
  word('MAJMUASI', 1690, 100, '#5b45f0');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const quad = (points: P3[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((_, i) => [[0, 0], [1, 0], [1, 1], [0, 1]][i % 4]).flat(), 2));
    g.setIndex(Array.from({ length: points.length / 4 }, (_, k) => [0, 1, 2, 0, 2, 3].map((i) => i + k * 4)).flat());
    return g;
  };
  const letters = quad([at(-12, HIGH + 0.05, 0.3), at(12, HIGH + 0.05, 0.3), at(12, HIGH + 3.05, 0.3), at(-12, HIGH + 3.05, 0.3)]);
  const letterMat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(letters, letterMat));

  const water = quad(JETS.flatMap(([l, o]) => [0, 1, 2].flatMap((k) => {
    const a = (k * Math.PI) / 3;
    const [x, z] = [Math.cos(a) * 0.55, Math.sin(a) * 0.55];
    return [at(l - x, 0.4, o - z), at(l + x, 0.4, o + z), at(l + x, 4.6, o + z), at(l - x, 4.6, o - z)];
  })));
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uLight; varying vec2 vAt;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float x = abs(vAt.x - 0.5) * 2.0;
        // A thin rising jet and a veil that falls back and widens.
        float jet = smoothstep(0.10 + 0.08 * vAt.y, 0.0, x) * n(vec2(vAt.x * 14.0, vAt.y * 9.0 - uTime * 7.0));
        float wide = 0.2 + 0.75 * sqrt(max(0.0, 1.0 - vAt.y));
        float veil = smoothstep(wide, wide * 0.3, x) * pow(n(vec2(vAt.x * 26.0, vAt.y * 7.0 + uTime * 5.0)), 2.0) * 0.55;
        float a = (jet * 1.2 + veil) * smoothstep(1.0, 0.82, vAt.y + 0.08 * n(vec2(uTime * 2.0, 3.0)));
        gl_FragColor = vec4(uLight, min(0.85, a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const jets = new THREE.Mesh(water, waterMat);
  group.add(jets);
  const day = new THREE.Color(0.86, 0.92, 0.96);
  const night = new THREE.Color(0.3, 0.85, 0.75);
  const setNight = (level: number) => {
    letterMat.color.setScalar(0.62 + level * 0.9);
    waterMat.uniforms.uLight.value.lerpColors(day, night, level);
  };
  setNight(0);
  return {
    group,
    setNight,
    tick: (dt) => {
      waterMat.uniforms.uTime.value = (waterMat.uniforms.uTime.value + dt) % 200;
    },
    dispose: () => [letters, letterMat, map, water, waterMat].forEach((o) => o.dispose()),
  };
}
