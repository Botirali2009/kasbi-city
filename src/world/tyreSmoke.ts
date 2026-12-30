import * as THREE from 'three';

const COUNT = 110;

interface Puff {
  age: number;
  life: number;
  strength: number;
  size: number;
  spin: number;
  /** Which of the 16 shapes in the atlas. */
  shape: number;
  /** Distance from the camera, for drawing far ones first. */
  far: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/** White smoke from sliding and spinning tyres: one instanced draw call, hidden when there is none. */
export class TyreSmoke {
  public readonly mesh: THREE.Mesh;
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly puffs: Puff[] = [];
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly tex: THREE.Texture;
  private readonly eye = new THREE.Vector3();
  private due = 0;

  constructor() {
    this.tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL || '/'}textures/fx/smoke.webp`);
    this.tex.premultiplyAlpha = false;
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.setIndex(quad.index);
    this.geo.setAttribute('position', quad.attributes.position);
    this.geo.setAttribute('uv', quad.attributes.uv);
    this.geo.setAttribute('place', this.place.setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('look', this.look.setUsage(THREE.DynamicDrawUsage));
    this.geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: this.tex }, light: { value: 0.86 } },
      vertexShader: `attribute vec4 place; attribute vec4 look; varying vec2 vUv; varying vec3 vL; varying float vA; varying float vOld; varying float vY;
        void main(){ float s = sin(look.y), c = cos(look.y); vec2 p = mat2(c, s, -s, c) * position.xy * place.w;
          vec4 v = modelViewMatrix * vec4(place.xyz, 1.0); v.xy += p;
          vUv = (uv + vec2(mod(look.z, 4.0), floor(look.z / 4.0))) / 4.0;
          vA = look.x * smoothstep(0.5, 2.2, -v.z); vOld = look.w;
          // Daylight from above and a little to one side, turned into the puff's own frame.
          vec3 l = normalize((viewMatrix * vec4(0.35, 1.0, 0.25, 0.0)).xyz); vL = vec3(c * l.x + s * l.y, -s * l.x + c * l.y, l.z);
          vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vY = place.y + dot(up, vec3(p, 0.0));
          gl_Position = projectionMatrix * v; }`,
      // Old smoke is eaten away from its thin edges inwards instead of fading evenly like a ghost.
      fragmentShader: `uniform sampler2D map; uniform float light; varying vec2 vUv; varying vec3 vL; varying float vA; varying float vOld; varying float vY;
        void main(){ vec4 t = texture2D(map, vUv);
          float body = t.a * (0.55 + 0.45 * t.b); float cut = vOld * 0.75;
          float a = smoothstep(cut, cut + 0.35 + vOld * 0.5, body) * vA * smoothstep(0.0, 0.3, vY); if (a < 0.004) discard;
          vec2 n = t.rg * 2.0 - 1.0; float d = dot(vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))), vL);
          float shade = mix(0.42, 1.0, smoothstep(-0.7, 0.8, d)) * (0.72 + 0.28 * smoothstep(0.0, 1.1, vY));
          gl_FragColor = vec4(mix(vec3(0.86, 0.91, 1.0), vec3(1.0, 0.99, 0.97), shade) * shade * light, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, _s, camera) => void this.eye.setFromMatrixPosition(camera.matrixWorld);
  }

  /** `strength` 0..1; the smoke starts out moving with (vx, vz). */
  public emit(x: number, z: number, vx: number, vz: number, strength: number, dt: number): void {
    this.due += dt * (5 + strength * 23);
    while (this.due > 1) {
      this.due -= 1;
      if (this.puffs.length >= COUNT) this.puffs.shift();
      const r = () => Math.random() - 0.5;
      this.puffs.push({
        age: 0,
        life: 1.1 + Math.random() * 1.1 + strength * 0.7,
        strength: strength * (0.75 + Math.random() * 0.25),
        size: 0.26 + Math.random() * 0.16,
        spin: r() * 1.6,
        shape: Math.floor(Math.random() * 16),
        far: 0,
        x: x + r() * 0.14,
        y: 0.08 + Math.random() * 0.1,
        z: z + r() * 0.14,
        vx: vx * (0.55 + Math.random() * 0.7) + r() * 0.7,
        vy: 0.25 + Math.random() * 0.45,
        vz: vz * (0.55 + Math.random() * 0.7) + r() * 0.7,
      });
    }
  }

  public update(dt: number, nightLevel: number): void {
    if (!this.puffs.length) {
      this.mesh.visible = false;
      return;
    }
    this.mat.uniforms.light.value = 1.15 - nightLevel * 0.95;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age >= p.life) this.puffs.splice(i, 1);
    }
    for (const p of this.puffs) p.far = (p.x - this.eye.x) ** 2 + (p.y - this.eye.y) ** 2 + (p.z - this.eye.z) ** 2;
    const slow = Math.exp(-2.1 * dt);
    [...this.puffs].sort((a, b) => b.far - a.far).forEach((p, i) => {
      p.vx *= slow;
      p.vz *= slow;
      p.x += p.vx * dt;
      // Hot smoke starts to climb once it has left the tyre.
      p.y += p.vy * Math.min(1, 0.3 + p.age * 1.4) * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      const size = p.size + (1 - Math.exp(-1.7 * p.age)) * (1.1 + p.strength * 1.3);
      this.place.setXYZW(i, p.x, p.y + size * 0.24, p.z, size);
      const alpha = Math.min(1, p.strength * 1.1) * (0.8 - 0.5 * Math.min(1, p.age / 0.9)) * Math.min(1, p.age * 14) * Math.min(1, (1 - t) * 3);
      this.look.setXYZW(i, alpha, p.life * 40 + p.age * p.spin, p.shape, t);
    });
    this.geo.instanceCount = this.puffs.length;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
    this.mesh.visible = true;
  }

  public clear(): void {
    this.puffs.length = 0;
    this.mesh.visible = false;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
