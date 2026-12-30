import * as THREE from 'three';

const COUNT = 48;

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  turn: THREE.Euler;
  size: number;
  life: number;
}

/** Glass, paint and plastic splinters thrown off by a hard knock. They lie on the road for a while. */
export class CrashBits {
  public readonly mesh: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private next = 0;

  constructor(private readonly ground: number) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.4, 0.6, 0.05, -0.2, -0.1, 0, 0.6], 3));
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide }), COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < COUNT; i++) {
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.tint.setHex(0x888888));
    }
  }

  public burst(x: number, y: number, z: number, speed: number, paint: number): void {
    const n = Math.min(26, Math.round(speed * 1.9));
    const r = () => Math.random() - 0.5;
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (i + 1) % COUNT;
      const go = 1 + speed * 0.28;
      this.bits[i] = {
        p: new THREE.Vector3(x + r() * 0.5, y + r() * 0.3, z + r() * 0.5),
        v: new THREE.Vector3(r() * go * 2, 1 + Math.random() * go * 0.8, r() * go * 2),
        spin: new THREE.Vector3(r() * 24, r() * 24, r() * 24),
        turn: new THREE.Euler(r() * 6, r() * 6, r() * 6),
        size: 0.03 + Math.random() * 0.07,
        life: 7 + Math.random() * 3,
      };
      this.mesh.setColorAt(i, this.tint.setHex(k % 3 === 0 ? paint : k % 3 === 1 ? 0xc9d8e2 : 0x15181c));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let any = false;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      any = true;
      b.life -= dt;
      if (b.p.y > this.ground || b.v.y > 0) {
        b.v.y -= 9.8 * dt;
        b.p.addScaledVector(b.v, dt);
        b.turn.x += b.spin.x * dt;
        b.turn.y += b.spin.y * dt;
        b.turn.z += b.spin.z * dt;
        if (b.p.y <= this.ground) {
          b.p.y = this.ground;
          const hard = b.v.y < -1.2;
          b.v.set(b.v.x * 0.5, hard ? -b.v.y * 0.28 : 0, b.v.z * 0.5);
          if (!hard) b.turn.set(0, b.turn.y, 0);
        }
      }
      this.s.setScalar(b.size * Math.max(0, Math.min(1, b.life)));
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q.setFromEuler(b.turn), this.s));
    });
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    this.bits.forEach((b) => (b.life = 0));
    this.mesh.visible = false;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
