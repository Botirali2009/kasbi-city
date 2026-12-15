import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Post-processing chain (GTA IV style "smoggy cinematic" look).
 *
 * RenderPass (HDR, MSAA) -> GTAO (contact shadows in corners, under furniture)
 *   -> Bloom (bright windows, lamps, sunlit walls glow softly)
 *   -> OutputPass (ACES tone mapping + sRGB, uses renderer.toneMapping/exposure)
 *   -> Grade (display-space colour grading: split toning, saturation, contrast, vignette, film grain)
 *
 * Only used on 'medium' and 'high' quality. 'low' and software WebGL render directly as before.
 */

export type PostFxLevel = 'medium' | 'high';

export interface PostFxTuning {
  /** AO strength, 0..1.5 */
  ao: number;
  /** AO world-space radius in metres */
  aoRadius: number;
  /** Bloom strength */
  bloom: number;
  /** Bloom luminance threshold (linear HDR) */
  bloomThreshold: number;
  bloomRadius: number;
  saturation: number;
  contrast: number;
  vignette: number;
  grain: number;
  /** Shadow tint added in display space (r, g, b) */
  shadowTint: [number, number, number];
  /** Highlight tint added in display space (r, g, b) */
  highlightTint: [number, number, number];
}

export const DEFAULT_POSTFX_TUNING: PostFxTuning = {
  ao: 0.9,
  aoRadius: 0.7,
  bloom: 0.22,
  bloomThreshold: 0.95,
  bloomRadius: 0.45,
  saturation: 0.88,
  contrast: 1.07,
  vignette: 0.38,
  grain: 0.022,
  // GTA IV: slightly cool/teal shadows, warm amber highlights
  shadowTint: [-0.012, 0.002, 0.016],
  highlightTint: [0.028, 0.016, -0.018],
};

const GradeShader = {
  name: 'KasbiGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 1.0 },
    contrast: { value: 1.0 },
    vignette: { value: 0.0 },
    grain: { value: 0.0 },
    time: { value: 0.0 },
    resolution: { value: new THREE.Vector2(1, 1) },
    shadowTint: { value: new THREE.Vector3() },
    highlightTint: { value: new THREE.Vector3() },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  // Runs after OutputPass, so the input is already tone mapped and sRGB encoded.
  // No colorspace/tonemapping includes here on purpose: values are written as-is.
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float contrast;
    uniform float vignette;
    uniform float grain;
    uniform float time;
    uniform vec2 resolution;
    uniform vec3 shadowTint;
    uniform vec3 highlightTint;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 col = src.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Split toning
      col += shadowTint * (1.0 - smoothstep(0.0, 0.55, luma));
      col += highlightTint * smoothstep(0.45, 1.0, luma);

      // Saturation
      luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, saturation);

      // Contrast around mid grey
      col = (col - 0.5) * contrast + 0.5;

      // Vignette
      vec2 d = vUv - 0.5;
      d.x *= resolution.x / max(resolution.y, 1.0);
      col *= clamp(1.0 - dot(d, d) * vignette, 0.0, 1.0);

      // Film grain (animated, very subtle)
      float n = hash(floor(vUv * resolution) + fract(time) * 91.7) - 0.5;
      col += n * grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), src.a);
    }
  `,
};

export class PostFx {
  private composer: EffectComposer;
  private gtao: GTAOPass;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private tuning: PostFxTuning;
  private time = 0;
  private renderer: THREE.WebGLRenderer;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    level: PostFxLevel,
    width: number,
    height: number,
    tuning: PostFxTuning = DEFAULT_POSTFX_TUNING,
  ) {
    this.renderer = renderer;
    this.tuning = { ...tuning };
    const pr = renderer.getPixelRatio();

    // MSAA on the HDR buffer (renderer's own antialias does not apply to composer targets)
    const rt = new THREE.WebGLRenderTarget(Math.max(1, width * pr), Math.max(1, height * pr), {
      type: THREE.HalfFloatType,
      samples: level === 'high' ? 4 : 2,
    });
    rt.texture.name = 'KasbiPostFx.rt';

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(scene, camera));

    this.gtao = new GTAOPass(scene, camera, width, height);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.updateGtaoMaterial({
      radius: this.tuning.aoRadius,
      distanceExponent: 1.6,
      thickness: 1.4,
      distanceFallOff: 1.0,
      scale: 1.0,
      samples: level === 'high' ? 16 : 8,
    });
    this.gtao.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: level === 'high' ? 6 : 4,
      rings: 2,
      samples: level === 'high' ? 16 : 8,
    });
    this.gtao.blendIntensity = this.tuning.ao;
    this.composer.addPass(this.gtao);

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.tuning.bloom,
      this.tuning.bloomRadius,
      this.tuning.bloomThreshold,
    );
    this.composer.addPass(this.bloom);

    this.composer.addPass(new OutputPass());

    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    this.applyTuning();
    this.updateResolutionUniform();
  }

  public render(dt: number): void {
    this.time += dt;
    this.grade.uniforms.time.value = this.time;
    this.composer.render(dt);
  }

  public setSize(width: number, height: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);
    this.updateResolutionUniform();
  }

  public getTuning(): PostFxTuning {
    return { ...this.tuning };
  }

  /** Live tweak from the console: window.__sayr.postFx({ bloom: 0.3, ao: 1.1 }) */
  public setTuning(partial: Partial<PostFxTuning>): PostFxTuning {
    this.tuning = { ...this.tuning, ...partial };
    this.applyTuning();
    return this.getTuning();
  }

  public dispose(): void {
    this.gtao.dispose();
    this.bloom.dispose();
    this.grade.dispose();
    this.composer.dispose();
  }

  private applyTuning(): void {
    const t = this.tuning;
    this.gtao.blendIntensity = t.ao;
    this.gtao.updateGtaoMaterial({ radius: t.aoRadius });
    this.gtao.enabled = t.ao > 0.001;

    this.bloom.strength = t.bloom;
    this.bloom.threshold = t.bloomThreshold;
    this.bloom.radius = t.bloomRadius;
    this.bloom.enabled = t.bloom > 0.001;

    const u = this.grade.uniforms;
    u.saturation.value = t.saturation;
    u.contrast.value = t.contrast;
    u.vignette.value = t.vignette;
    u.grain.value = t.grain;
    (u.shadowTint.value as THREE.Vector3).set(...t.shadowTint);
    (u.highlightTint.value as THREE.Vector3).set(...t.highlightTint);
  }

  private updateResolutionUniform(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    (this.grade.uniforms.resolution.value as THREE.Vector2).copy(size);
  }
}
