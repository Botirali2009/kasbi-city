import * as THREE from 'three';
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
} as const;

export type RGB = readonly [number, number, number];
type P3 = readonly [number, number, number];
export const WHITE: RGB = [1, 1, 1];

/** Collects quads and triangles with one shared vertex layout; everything in it is drawn in a single call. */
export class MeshBuffer {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private lay: number[] = [];
  private idx: number[] = [];

  get empty(): boolean {
    return this.idx.length === 0;
  }

  /** Places drawn with the coordinates of the map are turned into the frame of the game on the way in. */
  onMap = false;

  vertex(p: P3, n: P3, u: number, v: number, c: RGB, layer: number, glow = 0): number {
    const [x, z] = this.onMap ? toGame(p[0], p[2]) : [p[0], p[2]];
    const [nx, nz] = this.onMap ? turnDir(n[0], n[2]) : [n[0], n[2]];
    this.pos.push(x, p[1], z);
    this.nor.push(nx * 127, n[1] * 127, nz * 127);
    this.uv.push(u, v);
    this.col.push(c[0] * 255, c[1] * 255, c[2] * 255);
    this.lay.push(layer, glow * 255);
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
      lay[i * 4] = this.lay[i * 2];
      lay[i * 4 + 1] = this.lay[i * 2 + 1];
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

export interface TownUniforms {
  uTown: { value: THREE.Texture | null };
  uNight: { value: number };
  /** Where the green begins and ends on bare earth, and how much more of it gardens get. */
  uGrass: { value: THREE.Vector3 };
}

/** Standard lit material that takes its picture from the town texture array. */
export function townMaterial(uniforms: TownUniforms, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85, ...params });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tint;\nattribute vec4 layer;\nvarying vec3 vTint;\nvarying vec2 vTownUv;\nvarying vec2 vLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint.rgb; vTownUv = uv; vLayer = layer.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform mediump sampler2DArray uTown;\nuniform float uNight;\nuniform vec3 uGrass;\nvarying vec3 vTint;\nvarying vec2 vTownUv;\nvarying vec2 vLayer;\nfloat townGlow;',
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
          townTexel.rgb = mix(texture(uTown, vec3(w, 7.0)).rgb * vec3(0.98, 0.95, 0.92), texture(uTown, vec3(w * 1.4, 9.0)).rgb * vec3(0.94, 1.0, 0.72), green * 0.88);
        }
        if (townLayer > 5.5 && townLayer < 10.5) {
          // Large soft stains on the ground hide that the picture repeats.
          float stain = texture(uTown, vec3(vTownUv * 0.071, 7.0)).g;
          townTexel.rgb *= 0.62 + stain * 1.45;
        }
        townGlow = townTexel.a;
        diffuseColor.rgb *= townTexel.rgb * vTint;`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (townLayer > 10.5 && townLayer < 14.5 || townLayer == 19.0) roughnessFactor = mix(roughnessFactor, 0.16, townGlow);\nif (townLayer == 20.0) roughnessFactor = 0.12;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.72, 0.40) * (townLayer == 17.0 ? diffuseColor.rgb * 1.3 : vec3(0.85)) * townGlow * vLayer.y / 255.0 * uNight;');
  };
  m.customProgramCacheKey = () => 'kasbi-town';
  return m;
}
