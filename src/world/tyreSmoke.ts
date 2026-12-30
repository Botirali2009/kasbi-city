import * as THREE from 'three';

const COUNT = 110;

/** A soft uneven puff, so overlapping ones read as smoke and not as discs. */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const d = 34 * Math.sqrt(i / 46);
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d;
    const r = 11 + ((i * 37) % 17);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${0.04 + ((i * 53) % 10) * 0.03})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

interface Puff {
  age: number;
  life: number;
  strength: number;
  size: number;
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
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2);
  private readonly puffs: Puff[] = [];
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly tex = puffTexture();
  private due = 0;

  constructor() {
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
      vertexShader: `attribute vec4 place; attribute vec2 look; varying vec2 vUv; varying float vA; varying float vY;
        void main(){ float s = sin(look.y), c = cos(look.y); vec2 p = mat2(c, s, -s, c) * position.xy * place.w;
          vec4 v = modelViewMatrix * vec4(place.xyz, 1.0); v.xy += p;
          vUv = uv; vA = look.x * smoothstep(0.4, 1.8, -v.z);
          vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vY = place.y + dot(up, vec3(p, 0.0));
          gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D map; uniform float light; varying vec2 vUv; varying float vA; varying float vY;
        void main(){ float a = texture2D(map, vUv).a * vA * smoothstep(0.02, 0.4, vY); if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(light) * (0.62 + 0.38 * smoothstep(0.0, 1.6, vY)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /** `strength` 0..1; the smoke starts out moving with (vx, vz). */
  public emit(x: number, z: number, vx: number, vz: number, strength: number, dt: number): void {
    this.due += dt * (6 + strength * 26);
    while (this.due > 1) {
      this.due -= 1;
      if (this.puffs.length >= COUNT) this.puffs.shift();
      const r = () => Math.random() - 0.5;
      this.puffs.push({
        age: 0,
        life: 1.3 + Math.random() * 1.3 + strength * 0.6,
        strength: strength * (0.7 + Math.random() * 0.3),
        size: 0.4 + Math.random() * 0.3,
        x: x + r() * 0.25,
        y: 0.2 + Math.random() * 0.15,
        z: z + r() * 0.25,
        vx: vx + r() * 1.5,
        vy: 0.35 + Math.random() * 0.5,
        vz: vz + r() * 1.5,
      });
    }
  }

  public update(dt: number, nightLevel: number): void {
    if (!this.puffs.length) {
      this.mesh.visible = false;
      return;
    }
    this.mat.uniforms.light.value = 0.95 - nightLevel * 0.72;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age >= p.life) this.puffs.splice(i, 1);
    }
    this.puffs.forEach((p, i) => {
      const slow = Math.exp(-1.7 * dt);
      p.vx *= slow;
      p.vz *= slow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      const size = p.size + (1 - Math.exp(-2.2 * p.age)) * (1.5 + p.strength * 1.5);
      this.place.setXYZW(i, p.x, p.y + size * 0.16, p.z, size);
      this.look.setXY(i, p.strength * 0.34 * Math.min(1, p.age * 9) * (1 - t) ** 1.4, i + p.life * 40 + p.age * 0.35);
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
