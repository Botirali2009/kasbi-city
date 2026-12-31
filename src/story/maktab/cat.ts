import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getGltfLoader } from '../../engine/assetLoaders';
import { canvasTex, std } from './paint';

const NAPE = new THREE.Vector3(0, 0.312, 0.044);
const EYE_AT = new THREE.Vector3(0.0235, 0.0475, 0.0662);
const LAYERS = 8;
const FUR = 0.0052;

/** Short fur: the same skin drawn a few times, each a little further out and with fewer hairs. */
function furSkins(geo: THREE.BufferGeometry): THREE.Mesh[] {
  return Array.from({ length: LAYERS }, (_, i) => {
    const k = i / (LAYERS - 1);
    const mat = std({ color: new THREE.Color().setScalar(0.5 + 0.6 * k), vertexColors: true, roughness: 0.92 });
    const lift = { value: k };
    mat.customProgramCacheKey = () => `cat-fur${i ? '' : '-skin'}`;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uLift = lift;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal + vec3(0.0, -0.55, -0.35) * uLift) * uLift * ${FUR} * color.a;\nvRest = position;`);
      if (i)
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying vec3 vRest;\nfloat hair(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }').replace(
          '#include <alphatest_fragment>',
          `vec3 fp = vRest * vec3(760.0, 420.0, 760.0);
          vec3 fc = fract(fp) - 0.5;
          float fh = hair(floor(fp));
          if (fh * (1.0 - dot(fc, fc) * 0.9) < uLift * 0.92) discard;
          diffuseColor.rgb *= 0.86 + 0.28 * hair(floor(fp) + 7.0);`,
        );
    };
    return new THREE.Mesh(geo, mat);
  });
}

const iris = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#0c0a08';
    c.fillRect(0, 0, 128, 128);
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 58);
    g.addColorStop(0, '#d9e36a');
    g.addColorStop(0.55, '#a8c24a');
    g.addColorStop(0.9, '#5d7a2c');
    g.addColorStop(1, '#1a1c0c');
    c.fillStyle = g;
    c.beginPath();
    c.arc(64, 64, 58, 0, 7);
    c.fill();
    c.fillStyle = '#050505';
    c.beginPath();
    c.ellipse(64, 64, 20, 46, 0, 0, 7);
    c.fill();
  });

/** The cat of the yard. It sits, breathes, and follows you with its eyes as if to say: you again. */
export class Cat {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private lids: THREE.Mesh[] = [];
  private t = Math.random() * 9;
  private turn = 0;
  private nod = 0;

  constructor(body: THREE.BufferGeometry, head: THREE.BufferGeometry, eye: THREE.Material) {
    const lidMat = std({ color: 0x9a5c2a, roughness: 0.85, side: THREE.DoubleSide });
    this.root.add(...furSkins(body), this.head);
    this.head.position.copy(NAPE);
    this.head.add(...furSkins(head));
    const ball = new THREE.SphereGeometry(0.0118, 24, 18);
    const at = ball.getAttribute('position');
    const uv = ball.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 0.0236, at.getZ(i) < 0 ? 0 : 0.5 + at.getY(i) / 0.0236);
    const lid = new THREE.SphereGeometry(0.0124, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const hairs: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(ball, eye);
      e.position.set(EYE_AT.x * s, EYE_AT.y, EYE_AT.z);
      e.rotation.y = s * 0.16;
      const l = new THREE.Mesh(lid, lidMat);
      l.position.copy(e.position);
      this.lids.push(l);
      this.head.add(e, l);
      for (let i = 0; i < 6; i++) {
        const a = new THREE.Vector3(s * 0.017, 0.021 + (i % 3) * 0.0032, 0.084 - (i % 2) * 0.004);
        const len = 0.05 + (i % 3) * 0.006;
        const b = a.clone().add(new THREE.Vector3(s * len, (i - 2.2) * 0.0055, 0.004 - i * 0.003));
        const mid = a.clone().lerp(b, 0.55).add(new THREE.Vector3(0, 0.004, 0));
        hairs.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 8, 0.00036, 4));
      }
    }
    this.head.add(new THREE.Mesh(mergeGeometries(hairs)!, std({ color: 0xe9e4d8, roughness: 0.5 })));
  }

  update(dt: number, look: THREE.Vector3): void {
    this.t += dt;
    const breath = 1 + Math.sin(this.t * 1.9) * 0.008;
    this.root.scale.set(breath, 1, breath);
    const p = this.root.worldToLocal(look.clone()).sub(NAPE);
    const want = THREE.MathUtils.clamp(Math.atan2(p.x, p.z), -1.25, 1.25);
    const up = THREE.MathUtils.clamp(Math.atan2(p.y, Math.hypot(p.x, p.z)), -0.3, 0.55);
    // unhurried, and only when it is worth the effort
    const k = 1 - Math.exp(-2.2 * dt);
    if (Math.abs(want - this.turn) > 0.1 || this.moving) this.turn += (want - this.turn) * k;
    this.moving = Math.abs(want - this.turn) > 0.03;
    this.nod += (up - this.nod) * k;
    this.head.rotation.set(-this.nod, this.turn, 0, 'YXZ');
    // half-closed eyes, a slow blink now and then
    const b = (this.t % 5.3) / 0.55;
    const shut = b < 1 ? Math.sin(b * Math.PI) : 0;
    for (const l of this.lids) l.rotation.x = -0.12 + shut * 1.25;
  }
  private moving = false;
}

/** Two of them: on some nights there is one too many. */
export async function loadCats(): Promise<[Cat, Cat]> {
  const { scene } = await getGltfLoader().loadAsync('/models/story/props/cat.glb');
  const geo = (n: string) => (scene.getObjectByName(n) as THREE.Mesh).geometry;
  const map = iris();
  // the torch comes back out of its eyes
  const eye = std({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.55, roughness: 0.08 });
  return [0, 1].map(() => new Cat(geo('body'), geo('head'), eye)) as [Cat, Cat];
}
