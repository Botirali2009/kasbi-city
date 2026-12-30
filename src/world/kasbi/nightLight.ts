import * as THREE from 'three';

/** One lamp of the town. `glass` is the height of the bulb that gets a halo, 0 for light that only falls out of a window. */
export interface Lamp {
  x: number;
  z: number;
  reach: number;
  color: readonly [number, number, number];
  glass: number;
}

export const WARM = [1.0, 0.6, 0.27] as const;
export const SHOP_LIGHT = [1.0, 0.74, 0.44] as const;

const SIZE = 512; // one texel per metre
const STEP = 48;

export interface LampUniforms {
  uLamps: { value: THREE.DataTexture };
  /** Corner of the picture in the world and one over its size. */
  uLampBox: { value: THREE.Vector3 };
  uNight: { value: number };
}

/** What the lamps give to a surface: one look into a picture of the town from above, however many lamps there are. */
export const LAMP_GLSL = `uniform sampler2D uLamps;
uniform vec3 uLampBox;
vec3 lampLight(vec3 p, vec2 lean) {
  vec3 l = texture2D(uLamps, (p.xz + lean - uLampBox.xy) * uLampBox.z).rgb;
  return l * l * 1.7 * (1.0 - smoothstep(2.6, 7.6, p.y));
}`;

/** Lets any lit material receive the light of the lamps; `bounce` is daylight from the ground for things that stand under roofs. */
export function lampLit(material: THREE.Material, uniforms: LampUniforms, key: string, bounce = 0): void {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before.call(material, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampAt;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 lampAt = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        lampAt = batchingMatrix * lampAt;
      #endif
      #ifdef USE_INSTANCING
        lampAt = instanceMatrix * lampAt;
      #endif
      vLampAt = (modelMatrix * lampAt).xyz;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLampAt;\nuniform float uNight;\n${LAMP_GLSL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (uNight > 0.0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vLampAt, vec2(0.0)) * uNight;' + (bounce ? `\ntotalEmissiveRadiance += diffuseColor.rgb * ${bounce.toFixed(3)} * (1.0 - uNight);` : ''));
  };
  material.customProgramCacheKey = () => key;
}

export interface NightLight {
  uniforms: LampUniforms;
  halos: THREE.Points;
  /** Redraws the picture of the light when the player has moved on. */
  update: (x: number, z: number) => void;
  dispose: () => void;
}

export function createNightLight(lamps: Lamp[], uNight: { value: number }): NightLight {
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const sum = new Float32Array(SIZE * SIZE * 3);
  const texture = new THREE.DataTexture(pixels, SIZE, SIZE);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  const uniforms: LampUniforms = { uLamps: { value: texture }, uLampBox: { value: new THREE.Vector3(0, 0, 1 / SIZE) }, uNight };
  const at = { x: Infinity, z: Infinity };

  const update = (x: number, z: number) => {
    if (uNight.value <= 0 || Math.max(Math.abs(x - at.x), Math.abs(z - at.z)) < STEP) return;
    at.x = Math.round(x);
    at.z = Math.round(z);
    const x0 = at.x - SIZE / 2;
    const z0 = at.z - SIZE / 2;
    sum.fill(0);
    for (const l of lamps) {
      const u = l.x - x0 - 0.5;
      const v = l.z - z0 - 0.5;
      const r = l.reach;
      // The outermost texels stay dark: they are what lies beyond the picture.
      if (u < r + 1 || v < r + 1 || u > SIZE - r - 2 || v > SIZE - r - 2) continue;
      for (let j = Math.ceil(v - r); j <= v + r; j++)
        for (let i = Math.ceil(u - r); i <= u + r; i++) {
          const f = 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r);
          if (f <= 0) continue;
          const o = (j * SIZE + i) * 3;
          const k = f * f;
          sum[o] += l.color[0] * k;
          sum[o + 1] += l.color[1] * k;
          sum[o + 2] += l.color[2] * k;
        }
    }
    for (let i = 0, o = 0; i < sum.length; i += 3, o += 4) {
      // Many lamps together get brighter ever more slowly, and keep their colour.
      const m = 1 / (1.4 + Math.max(sum[i], sum[i + 1], sum[i + 2]));
      for (let k = 0; k < 3; k++) pixels[o + k] = Math.sqrt(sum[i + k] * m) * 255;
    }
    texture.needsUpdate = true;
    uniforms.uLampBox.value.set(x0, z0, 1 / SIZE);
  };

  // Soft halos round the bulbs, all in one call.
  const bulbs = lamps.filter((l) => l.glass > 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flatMap((l) => [l.x, l.glass, l.z]), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(bulbs.flatMap((l) => l.color), 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(bulbs.map((l) => (l.glass > 6 ? 2.6 : 1.5)), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uNight, uHeight: { value: 800 } },
    vertexShader: `attribute float size; attribute vec3 color; uniform float uHeight; varying vec3 vColor; varying float vFade;
      void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; vColor = color; vFade = smoothstep(330.0, 40.0, -v.z);
        gl_PointSize = clamp(size * projectionMatrix[1][1] * uHeight * 0.5 / max(0.5, -v.z), 3.0, 220.0); }`,
    fragmentShader: `uniform float uNight; varying vec3 vColor; varying float vFade;
      void main() { float r = max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5)); gl_FragColor = vec4((vColor * r * r * 0.5 + vec3(1.0, 0.9, 0.75) * pow(r, 9.0)) * vFade * uNight, 1.0); }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const halos = new THREE.Points(geometry, material);
  halos.frustumCulled = false;
  halos.visible = false;
  const buffer = new THREE.Vector2();
  halos.onBeforeRender = (r) => {
    material.uniforms.uHeight.value = r.getDrawingBufferSize(buffer).y;
  };
  return {
    uniforms,
    halos,
    update,
    dispose: () => {
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
