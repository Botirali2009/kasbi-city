import * as THREE from 'three';
import { makePaper, makePrints } from '../navbatchi/canvasArt';
import { loadProp } from '../navbatchi/models';
import { buildPlant, createPropMaterials } from '../navbatchi/props';
import { F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { canvasTex as tex, std } from './paint';

const flat = (map: THREE.Texture, p: THREE.MeshStandardMaterialParameters = {}) => std({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, ...p });

/** The poster of the farewell bell, printed for the school. */
function poster(day: number) {
  return tex(512, 724, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 724);
    g.addColorStop(0, '#16305f');
    g.addColorStop(1, '#0c1a38');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 724);
    c.strokeStyle = '#d9b25c';
    c.lineWidth = 6;
    c.strokeRect(22, 22, 468, 680);
    // a bell with a ribbon
    c.fillStyle = '#e2bd68';
    c.beginPath();
    c.moveTo(256, 96);
    c.bezierCurveTo(330, 100, 326, 210, 350, 262);
    c.lineTo(380, 296);
    c.lineTo(132, 296);
    c.lineTo(162, 262);
    c.bezierCurveTo(186, 210, 182, 100, 256, 96);
    c.fill();
    c.beginPath();
    c.arc(256, 306, 24, 0, 7);
    c.fill();
    c.strokeStyle = '#4f8fe0';
    c.lineWidth = 16;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(256, 100);
    c.bezierCurveTo(190, 40, 160, 90, 250, 100);
    c.bezierCurveTo(350, 40, 350, 100, 258, 102);
    c.lineTo(214, 176);
    c.moveTo(258, 102);
    c.lineTo(300, 172);
    c.stroke();
    c.textAlign = 'center';
    c.fillStyle = '#f7efdc';
    c.font = '86px Oranienbaum, Georgia, serif';
    c.fillText('Oxirgi', 256, 408);
    c.fillText('qo\u2018ng\u2018iroq', 256, 488);
    c.fillStyle = '#e2bd68';
    c.font = '132px Oranienbaum, Georgia, serif';
    c.fillText(`${day}-may`, 256, 606);
    c.fillStyle = '#f7efdc';
    c.font = '42px Oranienbaum, Georgia, serif';
    c.fillText('soat 9:00, maktab hovlisi', 256, 664);
  });
}

/** Number labels of a bank of eight two-tier lockers, as the reader sees them from left to right. */
function numbers(first: number, swap: boolean) {
  return tex(1024, 512, (c) => {
    c.clearRect(0, 0, 1024, 512);
    const n = Array.from({ length: 16 }, (_, i) => first + i);
    if (swap) {
      [n[2], n[5]] = [n[5], n[2]];
      [n[9], n[12]] = [n[12], n[9]];
      n[6] = n[7];
    }
    c.font = '700 46px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    n.forEach((v, i) => {
      const x = (i % 8) * 128 + 64;
      const y = i < 8 ? 128 : 384;
      c.fillStyle = '#f3f1ea';
      c.fillRect(x - 42, y - 28, 84, 56);
      c.strokeStyle = '#4a4f57';
      c.lineWidth = 3;
      c.strokeRect(x - 42, y - 28, 84, 56);
      c.fillStyle = '#15181d';
      c.fillText(String(v), x, y + 3);
    });
  });
}

const eyes = () =>
  tex(1024, 384, (c) => {
    for (let i = 0; i < 10; i++) {
      const x = 18 + (i % 5) * 200 + (i * 37) % 26;
      const y = 14 + Math.floor(i / 5) * 184 + (i * 23) % 16;
      c.save();
      c.translate(x + 70, y + 80);
      c.rotate((((i * 53) % 13) - 6) * 0.012);
      c.fillStyle = '#ece6d6';
      c.fillRect(-66, -80, 132, 164);
      c.strokeStyle = '#1d1c1a';
      for (let k = 0; k < 7; k++) {
        c.lineWidth = 1.5 + (k % 3);
        c.beginPath();
        c.ellipse(((k * 7) % 5) - 2, ((k * 5) % 5) - 2, 50 + (k % 3), 25 + (k % 4), 0, 0, 7);
        c.stroke();
      }
      c.fillStyle = '#121110';
      c.beginPath();
      c.arc(0, 0, 21, 0, 7);
      c.fill();
      c.fillStyle = '#ece6d6';
      c.beginPath();
      c.arc(-7, -7, 5, 0, 7);
      c.fill();
      c.restore();
    }
  });

const watcher = () =>
  tex(128, 512, (c) => {
    const g = c.createRadialGradient(64, 200, 10, 64, 220, 280);
    g.addColorStop(0, '#6d6a58');
    g.addColorStop(1, '#17181a');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 512);
    c.filter = 'blur(5px)';
    c.fillStyle = '#050506';
    c.beginPath();
    c.ellipse(70, 170, 40, 56, 0, 0, 7);
    c.fill();
    c.fillRect(54, 200, 34, 60);
    c.beginPath();
    c.ellipse(70, 400, 92, 160, 0, 0, 7);
    c.fill();
  });

/** Dusty prints of a palm (never red). */
function palm() {
  const t = makePrints('hand');
  const c = (t.image as HTMLCanvasElement).getContext('2d')!;
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = 'rgba(214,216,210,0.72)';
  c.fillRect(0, 0, 256, 256);
  t.needsUpdate = true;
  return t;
}

const spot = (inner: string, outer: string) =>
  tex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 20, 128, 128, 126);
    g.addColorStop(0, inner);
    g.addColorStop(0.75, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 108 + Math.sin(a * 3 + 1) * 12 + Math.sin(a * 7) * 6;
      c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    c.fill();
  });

/** Things that are not in the school on an ordinary night, and two that always are: the poster and the locker numbers. */
export class Things {
  readonly group = new THREE.Group();
  readonly poster: THREE.Mesh;
  private posterMaps = [poster(25), poster(24)];
  readonly numbersW: THREE.Mesh;
  readonly numbersE: THREE.Mesh;
  private numberMaps = [numbers(217, false), numbers(217, true)];
  readonly plant: THREE.Group;
  readonly eyes: THREE.Mesh;
  readonly watcher: THREE.Mesh;
  readonly hands: THREE.InstancedMesh;
  readonly feet: THREE.InstancedMesh;
  readonly papers: THREE.InstancedMesh;
  readonly tile: THREE.Mesh;
  readonly puddle: THREE.Mesh;
  readonly day: THREE.Mesh;
  readonly curtain: THREE.Mesh;
  readonly balloon = new THREE.Group();
  readonly bucket = new THREE.Group();
  private drop: THREE.Mesh;
  private ring: THREE.Mesh;
  /** Models that arrive after the game has started. */
  desk: THREE.Group | null = null;
  globe: THREE.Group | null = null;
  bag: THREE.Group | null = null;

  constructor() {
    const { group } = this;
    const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0): T => {
      o.position.set(x, F2 + y, z);
      o.rotation.y = ry;
      o.visible = false;
      group.add(o);
      return o;
    };
    const plane = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.05, 0.024), std({ color: 0x20242a, roughness: 0.5, metalness: 0.4 }));
    this.poster = add(plane(0.7, 0.99, std({ map: this.posterMaps[0], roughness: 0.55 })), 12.4, 1.62, -1.462);
    frame.position.z = -0.014;
    this.poster.add(frame);
    this.poster.visible = true;

    const label = (map: THREE.Texture) => std({ map, alphaTest: 0.5, roughness: 0.6 });
    this.numbersW = add(plane(2.4, 1.8, label(this.numberMaps[0])), -24.4, 0.98, 1.094, Math.PI);
    this.numbersE = add(plane(2.4, 1.8, label(numbers(201, false))), 20.8, 0.98, 1.094, Math.PI);
    this.numbersW.visible = this.numbersE.visible = true;

    this.plant = add(buildPlant(createPropMaterials()), 3.2, 0, -1.18);
    this.eyes = add(plane(2.6, 1.0, flat(eyes())), -16.8, 1.7, 1.438, Math.PI);
    this.watcher = add(plane(0.2, 0.72, std({ color: 0, emissive: 0xffffff, emissiveMap: watcher(), emissiveIntensity: 0.32 })), 18.21, 1.51, -1.548);

    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const many = (geo: THREE.BufferGeometry, mat: THREE.Material, list: [number, number, number, number, number, number][]) => {
      const i = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, rx, ry, rz], k) => i.setMatrixAt(k, m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)));
      i.frustumCulled = false;
      return i;
    };
    this.hands = add(
      many(new THREE.PlaneGeometry(0.17, 0.17), flat(palm()), [
        [0.33, 1.42, 0, 0, Math.PI, 0.2],
        [-0.12, 1.36, 0, 0, Math.PI, -0.25],
        [0.02, 1.02, 0, 0, Math.PI, 0.1],
        [-0.3, 1.66, 0, 0, Math.PI, -0.1],
        [0.36, 0.78, 0, 0, Math.PI, 0.4],
      ]),
      13.85,
      0,
      1.55,
    );
    const steps: [number, number, number, number, number, number][] = [];
    for (let i = 0; i < 26; i++) steps.push([i * 0.62, 0.006, (i % 2 ? 0.13 : -0.13) + Math.sin(i * 0.4) * 0.12, -Math.PI / 2, -Math.PI / 2, 0]);
    this.feet = add(many(new THREE.PlaneGeometry(0.34, 0.34), flat(makePrints('shoe'), { color: 0x2c2018 }), steps), -10, 0, -0.35);
    const sheets: [number, number, number, number, number, number][] = [];
    for (let i = 0; i < 16; i++) sheets.push([Math.sin(i * 2.4) * (0.3 + i * 0.09), 0.006 + i * 0.0012, Math.cos(i * 2.4) * (0.2 + i * 0.05), -Math.PI / 2, i * 1.7, 0]);
    this.papers = add(many(new THREE.PlaneGeometry(0.21, 0.297), std({ map: makePaper(2), roughness: 0.9, side: THREE.DoubleSide }), sheets), 10.4, 0, -0.35);

    this.tile = add(plane(0.6, 2.96, flat(tex(8, 8, (c) => { c.fillStyle = 'rgba(66,44,30,0.62)'; c.fillRect(0, 0, 8, 8); }), { roughness: 0.4 })), 6.3, 0.004, 0);
    this.tile.rotation.set(-Math.PI / 2, 0, 0);
    this.puddle = add(plane(1.5, 1.1, flat(spot('rgba(16,24,30,0.42)', 'rgba(16,24,30,0)'), { roughness: 0.02, metalness: 0.55 })), 10.6, 0.005, 0.62);
    this.puddle.rotation.set(-Math.PI / 2, 0, 0);

    this.day = add(plane(2.6, 2.2, new THREE.MeshBasicMaterial({ color: 0xffffff, map: tex(256, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#6fb1ea');
      g.addColorStop(0.7, '#e3f1fb');
      g.addColorStop(0.72, '#6d9a4d');
      g.addColorStop(1, '#4e7a36');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    }) })), 32.826, 1.75, 0, -Math.PI / 2);
    const cloth = new THREE.PlaneGeometry(1.15, 1.75, 40, 14).translate(0, -0.875, 0);
    this.curtain = add(new THREE.Mesh(cloth, std({ color: 0xb9b4a6, roughness: 1, side: THREE.DoubleSide })), 32.5, 2.62, 0, -Math.PI / 2);
    this.curtain.userData.rest = cloth.getAttribute('position').clone();
    this.curtain.frustumCulled = false;

    // a balloon that got away from the hall
    const skin = new THREE.SphereGeometry(0.155, 28, 22);
    const sp = skin.getAttribute('position');
    for (let i = 0; i < sp.count; i++) if (sp.getY(i) < 0) {
      const t = -sp.getY(i) / 0.155;
      sp.setXYZ(i, sp.getX(i) * (1 - t * t * 0.28), sp.getY(i) * 1.28, sp.getZ(i) * (1 - t * t * 0.28));
    }
    skin.computeVertexNormals();
    const rubber = std({ color: 0x2a5fc4, roughness: 0.22 });
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.03, 10), rubber);
    knot.position.y = -0.21;
    const curve = new THREE.CatmullRomCurve3([[0, -0.22, 0], [0.03, -0.55, 0.01], [-0.04, -0.95, -0.02], [0.02, -1.35, 0.02]].map((v) => new THREE.Vector3(...v)));
    this.balloon.add(new THREE.Mesh(skin, rubber), knot, new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0022, 5), std({ color: 0xd8d4c8, roughness: 0.9 })));
    add(this.balloon, 5.2, 3.06, -0.75);

    // a drip from the ceiling into a bucket
    const tin = std({ color: 0x9aa1a7, roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide });
    const pail = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.012], [0.105, 0.012], [0.108, 0], [0.15, 0.27], [0.158, 0.275], [0.158, 0.285], [0.146, 0.28]].map(([r, y]) => new THREE.Vector2(r, y)), 32), tin);
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.004, 6, 24, Math.PI), tin);
    grip.position.y = 0.27;
    grip.rotation.x = -1.25;
    const water = std({ color: 0x10181c, roughness: 0.05, metalness: 0.3 });
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.128, 28), water);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.15;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28), std({ color: 0x8fa2ad, roughness: 0.2, transparent: true }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.152;
    this.drop = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8).scale(1, 1.5, 1), std({ color: 0xb4c6d0, roughness: 0.05, metalness: 0.2 }));
    const stain = plane(0.95, 0.8, flat(spot('rgba(122,98,62,0.3)', 'rgba(122,98,62,0)')));
    stain.rotation.x = Math.PI / 2;
    stain.position.y = 3.236;
    this.bucket.add(pail, grip, top, this.ring, this.drop, stain);
    add(this.bucket, -6.9, 0, 0.35);
  }

  /** Print the poster again once the school's lettering has arrived. */
  async letters(): Promise<void> {
    await document.fonts.load('62px Oranienbaum', 'qo\u2018ng\u2018iroq 25').catch(() => undefined);
    [25, 24].forEach((d, i) => {
      this.posterMaps[i].image = poster(d).image;
      this.posterMaps[i].needsUpdate = true;
    });
  }

  setPosterDay(right: boolean): void {
    (this.poster.material as THREE.MeshStandardMaterial).map = this.posterMaps[right ? 0 : 1];
  }

  /** One of the lower lockers of the east bank stands a little open; gives the place of its hinge. */
  setLocker(g: MaktabGame, at: number | null): THREE.Matrix4 | null {
    const bank = g.school.loose.take('lockersE');
    const parts = bank.children.slice(1) as THREE.InstancedMesh[];
    const hinge = new THREE.Matrix4();
    for (const k of parts) {
      k.userData.closed ??= k.instanceMatrix.array.slice();
      k.instanceMatrix.array.set(k.userData.closed as Float32Array);
      if (at !== null) {
        k.getMatrixAt(at, hinge);
        k.setMatrixAt(at, hinge.multiply(new THREE.Matrix4().makeRotationY(-0.34)));
      }
      k.instanceMatrix.needsUpdate = true;
    }
    if (at === null) {
      g.school.loose.put('lockersE');
      return null;
    }
    return hinge.premultiply(bank.matrixWorld);
  }

  setNumbers(right: boolean): void {
    (this.numbersW.material as THREE.MeshStandardMaterial).map = this.numberMaps[right ? 0 : 1];
  }

  drip(t: number): void {
    const k = (t % 1.7) / 1.7;
    const fall = Math.min(1, k / 0.42);
    this.drop.visible = fall < 1;
    this.drop.position.y = 3.22 - 3.07 * fall * fall;
    const r = THREE.MathUtils.clamp((k - 0.42) / 0.3, 0, 1);
    this.ring.visible = r > 0 && r < 1;
    this.ring.scale.setScalar(0.01 + r * 0.115);
    (this.ring.material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - r);
  }

  blow(t: number): void {
    const p = (this.curtain.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute;
    const rest = this.curtain.userData.rest as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = rest.getX(i);
      const d = -rest.getY(i) / 1.75;
      const gust = 0.55 + 0.45 * Math.sin(t * 0.9);
      p.setXYZ(i, x + Math.sin(t * 1.3 + d * 3) * 0.05 * d, rest.getY(i) + d * d * 0.2 * gust, d * d * 0.55 * gust + Math.sin(x * 34 + Math.sin(t * 0.7)) * 0.035 + Math.sin(x * 9 + t * 2.2) * 0.04 * (0.2 + d) + Math.sin(t * 3 + d * 5) * 0.05 * d);
    }
    p.needsUpdate = true;
    this.curtain.geometry.computeVertexNormals();
  }

  /** The heavier models, fetched once the game is running. */
  async loadLate(ready: (o: THREE.Object3D) => Promise<unknown>): Promise<void> {
    const get = async (file: string, x: number, y: number, z: number, ry: number) => {
      const g = await loadProp(file);
      const box = new THREE.Box3().setFromObject(g);
      g.position.y = -box.min.y;
      const h = new THREE.Group();
      h.add(g);
      h.position.set(x, F2 + y, z);
      h.rotation.y = ry;
      h.visible = false;
      await ready(h);
      this.group.add(h);
      return h;
    };
    // put out of a classroom and left against the wall between 203 and the balcony, not in the way
    this.desk = await get('old_parta.glb', -8.6, 0, 1.06, Math.PI / 2 + 0.06).catch(() => null);
    this.globe = await get('old_globe.glb', 17.2, 0.47, 1.22, 0.4).catch(() => null);
    this.bag = await get('backpack.glb', -21.0, 0, 1.28, 2.7).catch(() => null);
  }
}
