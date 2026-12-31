import * as THREE from 'three';
import { LAMP_GLSL, type Lamp, type LampUniforms } from './nightLight';
import { toGame, turnDir } from './place';

/** Layers of public/world/kasbi.ktx2, in the order docs/tools/kasbi-textures.py writes them. */
export const TEX = {
  plaster: 0,
  brick: 1,
  clay: 2,
  metalRoof: 3,
  slate: 4,
  concrete: 5,
  asphalt: 6,
  soil: 7,
  field: 8,
  grass: 9,
  paving: 10,
  windowNew: 11,
  windowOld: 12,
  door: 13,
  shopfront: 14,
  gateGreen: 15,
  gateBrown: 16,
  boards: 17,
  signs: 18,
  office: 19,
  water: 20,
  girih: 21,
  boards2: 22,
  front: 23,
  goods: 24,
  shopFood: 25,
  shopCloth: 26,
  shopHouse: 27,
  cloth: 28,
  boards3: 29,
} as const;

export type RGB = readonly [number, number, number];
type P3 = readonly [number, number, number];
export const WHITE: RGB = [1, 1, 1];

/** One of the 4 x 4 pieces of the goods and cloth layers, a little inside its edges. */
export const piece = (column: number, row: number, wide = 1, high = 1): [number, number, number, number] => [(column + 0.03) / 4, (column + 0.03 + 0.94 * wide) / 4, 1 - (row + 0.03 + 0.94 * high) / 4, 1 - (row + 0.03) / 4];

/** A thing from market.glb that stands in the town. */
export interface Prop {
  kind: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Colour of a lit window: 0 warm bulb, 1 white or a television. A bulb itself shines whatever its picture is. */
export const BULB = 255;

/** Collects quads and triangles with one shared vertex layout; everything in it is drawn in a single call. */
export class MeshBuffer {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  /** Layer, glow, hue. */
  private lay: number[] = [];
  private idx: number[] = [];

  get empty(): boolean {
    return this.idx.length === 0;
  }

  /** Places drawn with the coordinates of the map are turned into the frame of the game on the way in. */
  onMap = false;
  /** Colour of the light in what is drawn next, 0 to 250, or BULB. */
  hue = 0;
  readonly props: Prop[] = [];
  readonly lamps: Lamp[] = [];

  /** `out` is the way the thing faces. */
  prop(kind: string, p: P3, out: readonly [number, number]): void {
    const [x, z] = this.onMap ? toGame(p[0], p[2]) : [p[0], p[2]];
    const [dx, dz] = this.onMap ? turnDir(out[0], out[1]) : out;
    this.props.push({ kind, x, y: p[1], z, yaw: Math.atan2(dx, dz) });
  }

  lamp(p: P3, reach: number, color: Lamp['color'], halo = true): void {
    const [x, z] = this.onMap ? toGame(p[0], p[2]) : [p[0], p[2]];
    this.lamps.push({ x, z, reach, color, glass: halo ? p[1] : 0 });
  }

  vertex(p: P3, n: P3, u: number, v: number, c: RGB, layer: number, glow = 0): number {
    const [x, z] = this.onMap ? toGame(p[0], p[2]) : [p[0], p[2]];
    const [nx, nz] = this.onMap ? turnDir(n[0], n[2]) : [n[0], n[2]];
    this.pos.push(x, p[1], z);
    this.nor.push(nx * 127, n[1] * 127, nz * 127);
    this.uv.push(u, v);
    this.col.push(c[0] * 255, c[1] * 255, c[2] * 255);
    this.lay.push(layer, glow * 255, this.hue);
    return this.pos.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** Corners go round; uv runs u0..u1 along a-b and v0..v1 along b-c. `low` darkens the a-b edge (dust and damp near the ground). */
  quad(a: P3, b: P3, c: P3, d: P3, uv: readonly [number, number, number, number], color: RGB, layer: number, glow = 0, low = 1): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const n: P3 = [nx, ny, nz];
    const dim: RGB = low === 1 ? color : [color[0] * low, color[1] * low * 0.985, color[2] * low * 0.96];
    const i = this.vertex(a, n, uv[0], uv[2], dim, layer, glow);
    this.vertex(b, n, uv[1], uv[2], dim, layer, glow);
    this.vertex(c, n, uv[1], uv[3], color, layer, glow);
    this.vertex(d, n, uv[0], uv[3], color, layer, glow);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  tri(a: P3, b: P3, c: P3, uvs: ReadonlyArray<readonly [number, number]>, color: RGB, layer: number): void {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    const m: P3 = [n.x, n.y, n.z];
    const i = this.vertex(a, m, uvs[0][0], uvs[0][1], color, layer);
    this.vertex(b, m, uvs[1][0], uvs[1][1], color, layer);
    this.vertex(c, m, uvs[2][0], uvs[2][1], color, layer);
    this.idx.push(i, i + 1, i + 2);
  }

  /** Upright or lying box between two points, square in section: posts, beams, pipes. */
  bar(a: P3, b: P3, r: number, color: RGB, layer: number, sides = 4, r1 = r, glow = 0): void {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    if (len < 1e-4) return;
    dir.divideScalar(len);
    const s = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(s, dir).normalize();
    const w = new THREE.Vector3().crossVectors(dir, u);
    const first = this.pos.length / 3;
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2 + Math.PI / 4;
      const nx = u.x * Math.cos(t) + w.x * Math.sin(t);
      const ny = u.y * Math.cos(t) + w.y * Math.sin(t);
      const nz = u.z * Math.cos(t) + w.z * Math.sin(t);
      this.vertex([a[0] + nx * r, a[1] + ny * r, a[2] + nz * r], [nx, ny, nz], k / sides, 0, color, layer, glow);
      this.vertex([b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1], [nx, ny, nz], k / sides, len / 2, color, layer, glow);
      if (k > 0) {
        const q = first + k * 2;
        this.idx.push(q - 2, q, q - 1, q, q + 1, q - 1);
      }
    }
  }

  build(): THREE.BufferGeometry | null {
    if (this.empty) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const n = this.pos.length / 3;
    const nor = new Int8Array(n * 4);
    const col = new Uint8Array(n * 4);
    const lay = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        nor[i * 4 + k] = this.nor[i * 3 + k];
        col[i * 4 + k] = Math.min(255, Math.max(0, this.col[i * 3 + k]));
      }
      for (let k = 0; k < 3; k++) lay[i * 4 + k] = this.lay[i * 3 + k];
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('tint', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('layer', new THREE.BufferAttribute(lay, 4));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

export interface TownUniforms extends LampUniforms {
  uTown: { value: THREE.Texture | null };
  /** Where the green begins and ends on bare earth, and how much more of it gardens get. */
  uGrass: { value: THREE.Vector3 };
}

/** Standard lit material that takes its picture from the town texture array. */
export function townMaterial(uniforms: TownUniforms, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85, ...params });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tint;\nattribute vec4 layer;\nvarying vec3 vTint;\nvarying vec2 vTownUv;\nvarying vec3 vLayer;\nvarying vec3 vTownAt;\nvarying vec3 vLean;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint.rgb; vTownUv = uv; vLayer = layer.xyz; vTownAt = position; vLean = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform mediump sampler2DArray uTown;\nuniform float uNight;\nuniform vec3 uGrass;\nvarying vec3 vTint;\nvarying vec2 vTownUv;\nvarying vec3 vLayer;\nvarying vec3 vTownAt;\nvarying vec3 vLean;\nfloat townGlow;\n' + LAMP_GLSL,
      )
      .replace(
        '#include <map_fragment>',
        `float townLayer = floor(vLayer.x + 0.5);
        vec4 townTexel = texture(uTown, vec3(vTownUv, townLayer));
        if (townLayer == 7.0 || townLayer == 9.0) {
          // Bare earth and dry grass grow into each other in patches of all sizes.
          vec2 w = vTownUv * (townLayer == 7.0 ? 1.0 : 0.857);
          float n = texture(uTown, vec3(w * 0.045, 7.0)).g * 0.75 + texture(uTown, vec3(w.yx * 0.013 + 0.37, 9.0)).g * 0.9 + texture(uTown, vec3(w * 0.21, 9.0)).g * 0.5;
          float green = smoothstep(uGrass.x, uGrass.y, n + (townLayer == 9.0 ? uGrass.z : 0.0));
          townTexel.rgb = mix(texture(uTown, vec3(w, 7.0)).rgb * vec3(0.90, 0.92, 0.88), texture(uTown, vec3(w * 1.4, 9.0)).rgb * vec3(0.60, 0.92, 0.42), green * 0.9);
        }
        if (townLayer > 5.5 && townLayer < 10.5) {
          if (townLayer == 8.0) townTexel.rgb *= vec3(0.78, 1.08, 0.72);
          // Large soft stains on the ground hide that the picture repeats.
          float stain = texture(uTown, vec3(vTownUv * 0.071, 7.0)).g;
          townTexel.rgb *= 0.62 + stain * 1.45;
        }
        townGlow = townTexel.a;
        diffuseColor.rgb *= townTexel.rgb * vTint;`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (townLayer > 10.5 && townLayer < 14.5 || townLayer == 19.0 || townLayer > 24.5 && townLayer < 27.5) roughnessFactor = mix(roughnessFactor, 0.16, townGlow);\nif (townLayer == 20.0) roughnessFactor = 0.12;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Daylight thrown back by the ground reaches the undersides of roofs and walls in the shade; shops keep their lamps on.
        float shopPane = step(24.5, townLayer) * step(townLayer, 27.5) * townGlow;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.86) * (0.3 * smoothstep(0.4, 0.9, -vLean.y) + 0.10 * (1.0 - abs(vLean.y)) + 0.4 * shopPane) * (1.0 - uNight);
        if (uNight > 0.0) {
          float hue = vLayer.z / 250.0;
          vec3 bulb = mix(vec3(1.0, 0.70, 0.36), vec3(0.62, 0.80, 1.0), min(hue, 1.0));
          vec3 shine;
          if (hue > 1.01) { shine = vec3(1.9, 1.55, 1.05) * vTint; townGlow = 1.0; }
          else if (townLayer == 17.0 || townLayer == 22.0 || townLayer == 29.0) shine = diffuseColor.rgb * 1.5;
          else if (townLayer > 24.5 && townLayer < 27.5) shine = townTexel.rgb * mix(vec3(1.1, 0.98, 0.80), vec3(0.95, 1.0, 1.08), hue);
          else if (townLayer == 23.0) shine = bulb * 0.85;
          else shine = bulb * (0.22 + 1.05 * dot(townTexel.rgb, vec3(0.34, 0.5, 0.16)));
          totalEmissiveRadiance += (shine * townGlow * vLayer.y / 255.0 + (diffuseColor.rgb + (townLayer == 6.0 ? 0.07 : 0.0)) * lampLight(vTownAt, vLean.xz * 0.9)) * uNight;
        }`,
      );
  };
  m.customProgramCacheKey = () => 'kasbi-town';
  return m;
}
