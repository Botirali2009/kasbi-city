import * as THREE from 'three';
import type { WheelState } from './carPhysics';

const QUADS = 480;
const STEP = 0.28;
const HALF = 0.085;

/** Dark rubber lines behind sliding tyres. One mesh; the oldest marks are reused. */
export class SkidMarks {
  public readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(QUADS * 12);
  private readonly alpha = new Float32Array(QUADS * 4);
  private readonly last: Array<{ x: number; z: number; ax: number; az: number; bx: number; bz: number; a: number } | null> = [];
  private next = 0;

  constructor(private readonly y: number) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('mark', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const index = new Uint16Array(QUADS * 6);
    for (let i = 0; i < QUADS; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader: 'attribute float mark; varying float vA; void main(){ vA = mark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.02, 0.02, 0.022, vA); }',
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  public update(wheels: WheelState[]): void {
    let changed = false;
    wheels.forEach((w, i) => {
      if (!w.grounded || w.slide < 0.22) {
        this.last[i] = null;
        return;
      }
      const p = this.last[i];
      if (!p) {
        this.last[i] = { x: w.x, z: w.z, ax: 0, az: 0, bx: 0, bz: 0, a: -1 };
        return;
      }
      const dx = w.x - p.x;
      const dz = w.z - p.z;
      const len = Math.hypot(dx, dz);
      if (len < STEP) return;
      if (len > 4) {
        this.last[i] = null;
        return;
      }
      const nx = (-dz / len) * HALF;
      const nz = (dx / len) * HALF;
      const a = Math.min(0.62, w.slide * 0.7);
      const first = p.a < 0;
      const ax = first ? p.x + nx : p.ax;
      const az = first ? p.z + nz : p.az;
      const bx = first ? p.x - nx : p.bx;
      const bz = first ? p.z - nz : p.bz;
      const n = this.next;
      this.next = (n + 1) % QUADS;
      this.pos.set([ax, this.y, az, bx, this.y, bz, w.x + nx, this.y, w.z + nz, w.x - nx, this.y, w.z - nz], n * 12);
      this.alpha.set([first ? 0 : p.a, first ? 0 : p.a, a, a], n * 4);
      this.last[i] = { x: w.x, z: w.z, ax: w.x + nx, az: w.z + nz, bx: w.x - nx, bz: w.z - nz, a };
      changed = true;
    });
    if (!changed) return;
    this.mesh.visible = true;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.mark.needsUpdate = true;
  }

  public clear(): void {
    this.alpha.fill(0);
    this.pos.fill(0);
    this.last.length = 0;
    this.mesh.visible = false;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
