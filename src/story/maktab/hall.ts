import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeUzFlag } from '../navbatchi/canvasArt';
import { F2 } from './levels';
import { canvasTex, std } from './paint';
import type { Blocker } from './walker';

const FACE = 'Oranienbaum, Georgia, serif';
/** Height of the stage above the floor. */
const STAGE = 0.86;
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function banner(flipped: boolean) {
  return canvasTex(2048, 256, (c) => {
    c.fillStyle = '#f4efe2';
    c.fillRect(0, 0, 2048, 256);
    for (const y of [0, 232]) {
      c.fillStyle = '#1c4f9c';
      c.fillRect(0, y, 2048, 24);
    }
    c.fillStyle = '#1b3f82';
    c.font = `186px ${FACE}`;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const word = 'BITIRUVCHILAR';
    const w = [...word].map((l) => c.measureText(l).width + 14);
    let x = 1024 - w.reduce((a, b) => a + b, 0) / 2;
    [...word].forEach((l, i) => {
      c.save();
      c.translate(x + w[i] / 2, 134);
      if (flipped && i === 7) c.scale(-1, 1);
      c.fillText(l, 0, 0);
      c.restore();
      x += w[i];
    });
  });
}

/** Tomorrow's programme, by the steps of the stage. */
function programme(hole: boolean) {
  return canvasTex(512, 724, (c) => {
    c.fillStyle = '#f6f2e6';
    c.fillRect(0, 0, 512, 724);
    c.strokeStyle = '#1c4f9c';
    c.lineWidth = 6;
    c.strokeRect(18, 18, 476, 688);
    c.fillStyle = '#1b3f82';
    c.textAlign = 'center';
    c.font = `56px ${FACE}`;
    c.fillText('Tadbir tartibi', 256, 92);
    const rows = ["Madhiya", "Direktor so\u2018zi", "\u00abOna maktabim\u00bb qo\u2018shig\u2018i", "Dilnoza, she\u2018r", "Bitiruvchilar valsi", "Guvohnomalar", "Oxirgi qo\u2018ng\u2018iroq"];
    c.textAlign = 'left';
    rows.forEach((r, i) => {
      const y = 172 + i * 74;
      c.fillStyle = '#7b2a22';
      c.font = `36px ${FACE}`;
      c.fillText(`${i + 1}.`, 48, y);
      if (hole && i === 3) return;
      c.fillStyle = '#22242a';
      c.fillText(r, 96, y);
    });
  });
}

/** What the big screen shows when it lights up by itself. */
function wrongDay() {
  return canvasTex(1024, 294, (c) => {
    c.fillStyle = '#071433';
    c.fillRect(0, 0, 1024, 294);
    c.fillStyle = '#e9eefc';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `128px ${FACE}`;
    c.fillText('26-MAY', 512, 192);
  });
}

export function balloonGeo() {
  const g = new THREE.SphereGeometry(0.15, 20, 16);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) < 0) {
      const t = -p.getY(i) / 0.15;
      p.setXYZ(i, p.getX(i) * (1 - t * t * 0.28), p.getY(i) * 1.28, p.getZ(i) * (1 - t * t * 0.28));
    }
  const knot = new THREE.ConeGeometry(0.018, 0.028, 8).translate(0, -0.2, 0);
  const m = mergeGeometries([g, knot])!;
  m.computeVertexNormals();
  return m;
}

const BLUE = new THREE.Color(0x2a5fc4);
const WHITE = new THREE.Color(0xf1efe8);
const RED = new THREE.Color(0xc01f1f);
const PER = 11;
const CLUSTERS: [number, number][] = [
  [-60.7, 4.05],
  [-53.4, 4.05],
  [-49.75, -2.1],
];

function synth(): THREE.Group {
  const g = new THREE.Group();
  const dark = std({ color: 0x17191d, roughness: 0.45 });
  const body = new THREE.Mesh(mergeGeometries([new RoundedBoxGeometry(1.24, 0.09, 0.34, 2, 0.02).translate(0, 0.86, 0), new RoundedBoxGeometry(1.24, 0.05, 0.14, 2, 0.015).translate(0, 0.92, 0.1)])!, dark);
  const white: THREE.BufferGeometry[] = [];
  const black: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 36; i++) {
    const x = -0.56 + i * 0.032;
    white.push(box(x, 0.91, -0.09, 0.03, 0.016, 0.145));
    if (![2, 6].includes(i % 7)) black.push(box(x + 0.016, 0.923, -0.065, 0.016, 0.018, 0.09));
  }
  const legs = [1, -1].flatMap((s) => [-0.24, 0.24].map((z) => new THREE.CylinderGeometry(0.014, 0.014, 1.14, 10).rotateZ(s * 0.72).translate(0, 0.42, z * 0.6)));
  const feet = [-0.38, 0.38].map((x) => new THREE.CylinderGeometry(0.014, 0.014, 0.44, 10).rotateX(Math.PI / 2).translate(x, 0.014, 0));
  g.add(body, new THREE.Mesh(mergeGeometries(white)!, std({ color: 0xf2f0ea, roughness: 0.35 })), new THREE.Mesh(mergeGeometries(black)!, std({ color: 0x0c0d0f, roughness: 0.3 })), new THREE.Mesh(mergeGeometries([...legs, ...feet])!, std({ color: 0x8f969e, roughness: 0.35, metalness: 0.8 })));
  return g;
}

function flag(): THREE.Group {
  const g = new THREE.Group();
  const cloth = new THREE.PlaneGeometry(0.86, 1.3, 26, 10).translate(0.43, 0, 0);
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 0.86;
    const v = (0.65 - p.getY(i)) / 1.3;
    // hangs from the pole in folds
    p.setXYZ(i, p.getX(i) * (0.62 - 0.12 * v), p.getY(i) - u * 0.34, 0.07 * Math.sin(u * 15 + v) * (0.25 + u));
  }
  cloth.computeVertexNormals();
  const flagMesh = new THREE.Mesh(cloth, std({ map: makeUzFlag(), roughness: 0.75, side: THREE.DoubleSide }));
  flagMesh.position.set(0.02, 1.72, 0);
  const brass = std({ color: 0xb8923f, roughness: 0.35, metalness: 0.75 });
  g.add(
    flagMesh,
    new THREE.Mesh(
      mergeGeometries([
        new THREE.CylinderGeometry(0.016, 0.016, 2.44, 14).translate(0, 1.24, 0),
        new THREE.CylinderGeometry(0.17, 0.2, 0.05, 28).translate(0, 0.025, 0),
        new THREE.SphereGeometry(0.036, 16, 12).translate(0, 2.48, 0),
      ])!,
      brass,
    ),
  );
  return g;
}

function easel(face: THREE.Mesh): THREE.Group {
  const g = new THREE.Group();
  const leg = (x: number, z: number, tx: number, tz: number) => {
    const geo = new THREE.BoxGeometry(0.03, 1.62, 0.024);
    geo.rotateX(tx).rotateZ(tz).translate(x, 0.8, z);
    return geo;
  };
  g.add(
    new THREE.Mesh(mergeGeometries([leg(-0.24, 0, 0.12, -0.09), leg(0.24, 0, 0.12, 0.09), leg(0, 0.3, -0.24, 0), box(0, 0.72, -0.07, 0.62, 0.03, 0.06)])!, std({ color: 0x8a5a33, roughness: 0.6 })),
    new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.82, 0.018).rotateX(0.12).translate(0, 1.14, -0.02), std({ color: 0x5c3b20, roughness: 0.7 })),
    face,
  );
  face.rotation.set(-0.12, Math.PI, 0, 'YXZ');
  face.position.set(0, 1.14, -0.034);
  return g;
}

function bouquet(): THREE.Group {
  const g = new THREE.Group();
  const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 22, 1, true).rotateX(Math.PI / 2 - 0.12), std({ color: 0xe9e2d2, roughness: 0.75, side: THREE.DoubleSide }));
  wrap.position.set(0, 0.12, 0);
  const petals: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const r = 0.034 * Math.sqrt(i);
    const x = Math.cos(a) * r;
    const y = 0.14 + Math.sin(a) * r;
    const z = -0.2 - 0.05 * (1 - r / 0.12);
    // a rose: a few cupped petals round a bud
    petals.push(new THREE.SphereGeometry(0.021, 10, 8).translate(x, y, z));
    for (let k = 0; k < 5; k++) petals.push(new THREE.SphereGeometry(0.026, 8, 6, 0, Math.PI, 0.3, 1.5).scale(1, 1, 0.5).translate(0, 0, 0.014).rotateZ((k * Math.PI * 2) / 5 + i).rotateX(-0.5).translate(x + Math.cos((k * Math.PI * 2) / 5) * 0.014, y + Math.sin((k * Math.PI * 2) / 5) * 0.014, z));
    if (i % 2) leaves.push(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.25, 1.7).rotateZ(a).translate(x * 1.7, 0.14 + (y - 0.14) * 1.7, z + 0.04));
  }
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 8, 20), std({ color: 0xb3202a, roughness: 0.4 }));
  ribbon.position.set(0, 0.1, 0.08);
  g.add(wrap, new THREE.Mesh(mergeGeometries(petals)!, std({ color: 0xb4232c, roughness: 0.65, side: THREE.DoubleSide })), new THREE.Mesh(mergeGeometries(leaves)!, std({ color: 0x2f6135, roughness: 0.7 })), ribbon);
  return g;
}

/** A strip of crepe ribbon along a curve. */
function ribbonGeo(points: [number, number, number][], width: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)));
  const n = 60;
  const geo = new THREE.PlaneGeometry(1, width, n, 1);
  const p = geo.getAttribute('position');
  const at = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPoint(i / n, at);
    const twist = Math.sin((i / n) * Math.PI * 7) * 1.1;
    for (const row of [0, 1]) {
      const s = (row ? -0.5 : 0.5) * width;
      p.setXYZ(row * (n + 1) + i, at.x, at.y + s * Math.cos(twist), at.z + s * Math.sin(twist));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** The evening before the ceremony: the hall as Dilnoza and the class have dressed it. */
export class Hall {
  readonly group = new THREE.Group();
  readonly doors: THREE.Group;
  readonly flag = flag();
  readonly confetti: THREE.InstancedMesh;
  readonly bouquet = bouquet();
  readonly beam = new THREE.Group();
  readonly micLed: THREE.Mesh;
  readonly screen: THREE.Mesh;
  readonly extraDoor = new THREE.Group();
  private banners = [banner(false), banner(true)];
  private lists = [programme(false), programme(true)];
  private banner: THREE.Mesh;
  private list: THREE.Mesh;
  private balloons: THREE.InstancedMesh;
  private strings: THREE.LineSegments;
  private bells: THREE.InstancedMesh;
  private bellAt: THREE.Matrix4[] = [];
  private swag: THREE.Mesh;
  private swagDown: THREE.Mesh;
  private doorBox: Blocker = [-49.1, -1.4, -48.9, 1.4, F2, F2 + 2.4];
  private leaves: THREE.Group[] = [];
  private curtain: THREE.Mesh | null = null;
  private flagBox: Blocker = [0, 0, 0, 0, F2 + 0.5, F2 + 3];

  constructor(school: THREE.Object3D, private blockers: Blocker[], doorWood: THREE.Material) {
    const { group } = this;
    const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0, shown = true): T => {
      o.position.set(x, F2 + y, z);
      o.rotation.y = ry;
      o.visible = shown;
      group.add(o);
      return o;
    };

    this.banner = put(new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.7), std({ map: this.banners[0], roughness: 0.85 })), -57.4, 2.98, 4.62, Math.PI);

    // ribbons from the banner to the sides of the stage
    const crepe = std({ color: 0x2a5fc4, roughness: 0.8, side: THREE.DoubleSide });
    group.add(new THREE.Mesh(ribbonGeo([[-60.2, F2 + 3.25, 4.62], [-61.6, F2 + 2.75, 4.6], [-63.2, F2 + 3.2, 4.62]], 0.09), crepe));
    this.swag = new THREE.Mesh(ribbonGeo([[-54.6, F2 + 3.25, 4.62], [-53.2, F2 + 2.75, 4.6], [-51.6, F2 + 3.2, 4.62]], 0.09), crepe);
    this.swagDown = new THREE.Mesh(ribbonGeo([[-54.6, F2 + 3.25, 4.62], [-54.56, F2 + 2.2, 4.58], [-54.66, F2 + 1.2, 4.6], [-54.4, F2 + 0.9, 4.7]], 0.09), crepe);
    this.swagDown.visible = false;
    group.add(this.swag, this.swagDown);

    // balloons in bunches
    this.balloons = new THREE.InstancedMesh(balloonGeo(), std({ color: 0xffffff, roughness: 0.22 }), PER * CLUSTERS.length);
    this.balloons.frustumCulled = false;
    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PER * CLUSTERS.length * 6), 3));
    this.strings = new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: 0x55534c }));
    this.strings.frustumCulled = false;
    group.add(this.balloons, this.strings);
    const weights = new THREE.Mesh(mergeGeometries(CLUSTERS.map(([x, z]) => new THREE.CylinderGeometry(0.06, 0.075, 0.07, 18).translate(x, F2 + 0.035, z)))!, std({ color: 0xb8923f, roughness: 0.4, metalness: 0.6 }));
    group.add(weights);
    this.setBalloons(true);
    this.setRed(false);

    // a string of paper bells along the edge of the stage
    const profile = [[0.004, 0.13], [0.02, 0.125], [0.034, 0.1], [0.04, 0.06], [0.05, 0.03], [0.07, 0.008], [0.066, 0]].map(([x, y]) => new THREE.Vector2(x, y - 0.13));
    const bell = mergeGeometries([new THREE.LatheGeometry(profile, 16), new THREE.SphereGeometry(0.014, 10, 8).translate(0, -0.13, 0)])!;
    this.bells = new THREE.InstancedMesh(bell, std({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide }), 23);
    const cord: THREE.Vector3[] = [];
    const sag = (x: number) => F2 + STAGE - 0.1 - 0.16 * Math.sin((((x + 62.6) % 2.6) / 2.6) * Math.PI);
    for (let i = 0; i <= 160; i++) cord.push(new THREE.Vector3(-62.6 + (10.4 * i) / 160, sag(-62.6 + (10.4 * i) / 160.01), 4.5));
    for (let i = 0; i < 23; i++) {
      const x = -62.3 + i * 0.4455;
      this.bellAt.push(new THREE.Matrix4().makeRotationZ(((i * 37) % 11) * 0.02 - 0.1).setPosition(x, sag(x), 4.485));
      this.bells.setColorAt(i, i % 2 ? WHITE : new THREE.Color(0xd9ab3e));
    }
    this.setGarland(true);
    group.add(this.bells, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 200, 0.004, 5), std({ color: 0xece5d3, roughness: 0.9 })));

    put(synth(), -61.4, STAGE, 5.75, 0.25);
    blockers.push([-62.1, 5.45, -60.7, 6.05, F2 + 0.5, F2 + 2]);
    group.add(this.flag);
    blockers.push(this.flagBox);
    this.setFlag(true);
    // the hall has a flag of its own; here this one takes its place
    const own = school.getObjectByName('hall_flag');
    if (own) own.visible = false;

    this.list = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.764), std({ map: this.lists[0], roughness: 0.9 }));
    put(easel(this.list), -55.35, 0, 4.0, 0.12);
    blockers.push([-55.68, 3.75, -55.02, 4.35, F2, F2 + 1.6]);

    this.screen = put(new THREE.Mesh(new THREE.PlaneGeometry(8.9, 2.55), std({ color: 0x000000, emissive: 0xffffff, emissiveMap: wrongDay(), emissiveIntensity: 0.7 })), -57.4, STAGE + 1.66, 8.452, Math.PI, false);

    // confetti: small bits of paper on the floor of the aisle
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.022, 0.03).rotateX(-Math.PI / 2), std({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), 420);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const hues = [0x2a5fc4, 0xf1efe8, 0xd9ab3e, 0xc0392b, 0x3c9a57].map((h) => new THREE.Color(h));
    const rnd = (n: number) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1;
    for (let i = 0; i < 420; i++) {
      e.set((rnd(i) - 0.5) * 0.5, rnd(i + 0.3) * 6.28, (rnd(i + 0.6) - 0.5) * 0.5);
      const spread = (rnd(i + 0.1) + rnd(i + 0.2) - 1) * 1.05;
      this.confetti.setMatrixAt(i, m.compose(new THREE.Vector3(-57.4 + spread * 1.7, F2 + 0.02, 0.9 + (rnd(i + 0.8) - 0.5) * 5.2), q.setFromEuler(e), new THREE.Vector3(1, 1, 1)));
      this.confetti.setColorAt(i, hues[i % 5]);
    }
    this.confetti.visible = false;
    group.add(this.confetti);

    put(this.bouquet, -57.2, STAGE, 5.15, 0.5, false);

    // a spotlight on nobody
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.95, 2.62, 40, 1, true),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying float h; varying vec3 n; varying vec3 v; void main(){ h = uv.y; n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
        fragmentShader: 'varying float h; varying vec3 n; varying vec3 v; void main(){ float e = pow(abs(dot(normalize(n),v)),1.6); gl_FragColor = vec4(vec3(1.,.88,.66)*e*(.05+.2*h*h),1.); }',
      }),
    );
    cone.position.set(0, 1.31, 0);
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: canvasTex(256, 256, (c) => {
          const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
          g.addColorStop(0, 'rgb(150,132,100)');
          g.addColorStop(0.78, 'rgb(112,98,74)');
          g.addColorStop(0.92, 'rgb(20,17,12)');
          g.addColorStop(1, '#000');
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 256);
        }),
      }),
    );
    pool.position.y = 0.006;
    this.beam.add(cone, pool);
    put(this.beam, -58.9, STAGE, 6.35, 0, false);

    this.micLed = put(new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.003, 8, 20), std({ color: 0x300000, emissive: 0xff2010, emissiveIntensity: 3 })), -53.47, STAGE + 1.366, 5.488, 0, false);

    this.doors = this.makeDoors(doorWood);
    group.add(this.doors);
    this.setDoors(false);

    const frame = std({ color: 0xd9d5cb, roughness: 0.7 });
    this.extraDoor.add(new THREE.Mesh(mergeGeometries([box(-0.53, 1.09, 0, 0.09, 2.18, 0.08), box(0.53, 1.09, 0, 0.09, 2.18, 0.08), box(0, 2.2, 0, 1.15, 0.09, 0.08)])!, frame));
    put(this.extraDoor, -57.4, 0.48, -11.87, 0, false);

    school.traverse((o) => {
      if (Math.abs(o.position.x + 50.98) < 0.01 && Math.abs(o.position.z - 4.92) < 0.01) this.curtain = o as THREE.Mesh;
    });
  }

  private makeDoors(wood: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const steel = std({ color: 0xaeb4ba, roughness: 0.3, metalness: 0.8 });
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, s * 1.34);
      const pull = new THREE.CapsuleGeometry(0.014, 0.42, 6, 14);
      pivot.add(
        new THREE.Mesh(box(0, 1.17, -s * 0.668, 0.05, 2.33, 1.335), wood),
        new THREE.Mesh(mergeGeometries([box(0, 0.14, -s * 0.668, 0.056, 0.22, 1.26), pull.clone().translate(0.07, 1.08, -s * 1.24).toNonIndexed(), pull.translate(-0.07, 1.08, -s * 1.24).toNonIndexed()].map((k) => (k.index ? k.toNonIndexed() : k)))!, steel),
      );
      this.leaves.push(pivot);
      g.add(pivot);
    }
    g.position.set(-49, F2, 0);
    return g;
  }

  /** Both leaves stand open into the hall on the nights when the way leads there. */
  setDoors(open: boolean): void {
    this.leaves.forEach((p, i) => (p.rotation.y = open ? (i ? 1 : -1) * 1.52 : 0));
    const at = this.blockers.indexOf(this.doorBox);
    if (!open && at < 0) this.blockers.push(this.doorBox);
    if (open && at >= 0) this.blockers.splice(at, 1);
  }

  /** How bright the big screen is; 0 is off. */
  setScreen(level: number): void {
    this.screen.visible = level > 0;
    (this.screen.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 * level;
  }

  setBanner(right: boolean): void {
    (this.banner.material as THREE.MeshStandardMaterial).map = this.banners[right ? 0 : 1];
  }

  setList(right: boolean): void {
    (this.list.material as THREE.MeshStandardMaterial).map = this.lists[right ? 0 : 1];
  }

  setSwag(up: boolean): void {
    this.swag.visible = up;
    this.swagDown.visible = !up;
  }

  setGarland(whole: boolean): void {
    this.bellAt.forEach((m, i) => this.bells.setMatrixAt(i, whole || i !== 14 ? m : new THREE.Matrix4().makeScale(0, 0, 0)));
    this.bells.instanceMatrix.needsUpdate = true;
  }

  setFlag(home: boolean): void {
    const x = home ? -62.35 : -52.45;
    this.flag.position.set(x, F2 + STAGE, 7.35);
    this.flag.rotation.y = Math.PI;
    this.flagBox.splice(0, 4, x - 0.22, 7.13, x + 0.22, 7.57);
  }

  setRed(red: boolean): void {
    for (let i = 0; i < this.balloons.count; i++) this.balloons.setColorAt(i, red && i === PER + 6 ? RED : i % 2 ? WHITE : BLUE);
    this.balloons.instanceColor!.needsUpdate = true;
  }

  /** Up on their strings, or down on the floor without a breath left. */
  setBalloons(up: boolean): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3();
    const at = new THREE.Vector3();
    const line = this.strings.geometry.getAttribute('position') as THREE.BufferAttribute;
    CLUSTERS.forEach(([cx, cz], c) => {
      // the bunch by the door stands close to the wall
      const wide = c === 2 ? 0.75 : 1;
      for (let i = 0; i < PER; i++) {
        const a = i * 2.4 + c;
        const k = c * PER + i;
        if (up) {
          const r = (i < 3 ? 0.13 : 0.27) * wide;
          at.set(cx + Math.cos(a) * r, F2 + (i < 3 ? 2.15 + i * 0.11 : 1.5 + ((i * 5) % 8) * 0.085), cz + Math.sin(a) * r);
          e.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3);
          one.setScalar(0.92 + (i % 3) * 0.07);
        } else {
          const r = 0.25 + ((i * 7) % 10) * 0.085;
          at.set(Math.min(cx + Math.cos(a) * r, -49.4), F2 + 0.13, cz + Math.sin(a) * r * 0.8 - (c === 2 ? 0 : 0.35));
          e.set(1.3 + (i % 4) * 0.2, a, 0.3);
          one.set(0.84, 0.8, 0.84);
        }
        this.balloons.setMatrixAt(k, m.compose(at, q.setFromEuler(e), one));
        line.setXYZ(k * 2, at.x, at.y - (up ? 0.2 : 0), at.z);
        line.setXYZ(k * 2 + 1, cx, F2 + 0.07, cz);
      }
    });
    line.needsUpdate = true;
    this.strings.visible = up;
    this.balloons.instanceMatrix.needsUpdate = true;
  }

  /** Move the side curtain of the stage as if somebody had just gone behind it; null leaves it still. */
  sway(t: number | null): void {
    if (!this.curtain) return;
    this.curtain.rotation.y = t === null ? 0 : Math.sin(t * 1.7) * 0.2;
    this.curtain.scale.x = t === null ? 1 : 1 + Math.sin(t * 1.1 + 1) * 0.12;
  }
}
