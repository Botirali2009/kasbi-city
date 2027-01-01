import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getGltfLoader } from '../../engine/assetLoaders';
import { F1 } from './levels';
import { canvasTex, std } from './paint';
import type { Blocker } from './walker';

const FACE = 'Oranienbaum, Georgia, serif';
const HAND = '"Bad Script", cursive';
/** The middle of the qozon on its stand, of the washbasins, of the fridge. */
export const QOZON = { x: -49.7, z: -32.0 };
export const TAP = { x: -40.62, z: -19.45 };
export const FRIDGE_AT = { x: -40.62, z: -25 };
const TOP = 0.92;

const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lathe = (p: [number, number][], n = 40) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((k) => (k.index ? k.toNonIndexed() : k)))!;
const tube = (p: [number, number, number][], r: number, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), n, r, 12);
const rnd = (n: number) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1;

/** The board by the counter: what there is to eat tomorrow. */
function menu(food: string) {
  return canvasTex(512, 768, (c) => {
    c.fillStyle = '#20302a';
    c.fillRect(0, 0, 512, 768);
    // old chalk that never quite comes off
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(230,235,225,${0.012 + rnd(i) * 0.02})`;
      c.beginPath();
      c.ellipse(rnd(i + 0.2) * 512, rnd(i + 0.4) * 768, 60 + rnd(i + 0.6) * 90, 14 + rnd(i + 0.8) * 26, -0.4, 0, 7);
      c.fill();
    }
    c.textAlign = 'center';
    c.fillStyle = '#e9ebe2';
    c.font = `76px ${FACE}`;
    c.fillText('Oshxona', 256, 122);
    c.fillRect(110, 152, 292, 4);
    c.font = `70px ${HAND}`;
    c.fillText('Ertaga:', 256, 254);
    c.fillStyle = '#f3dd9a';
    c.font = `150px ${HAND}`;
    c.fillText(food, 256, 458);
    c.fillStyle = '#e9ebe2';
    c.font = `46px ${HAND}`;
    c.fillText('Bitiruvchilar uchun', 256, 588);
    c.fillText('soat 11:00 da', 256, 652);
  });
}

function bread() {
  return canvasTex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 12, 128, 128, 128);
    g.addColorStop(0, '#c98a3c');
    g.addColorStop(0.42, '#dba04e');
    g.addColorStop(0.7, '#c57f2e');
    g.addColorStop(1, '#8f531b');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = `rgba(${i % 3 ? '92,44,10' : '250,214,140'},${0.05 + rnd(i) * 0.1})`;
      c.beginPath();
      c.arc(rnd(i + 0.1) * 256, rnd(i + 0.2) * 256, 3 + rnd(i + 0.3) * 11, 0, 7);
      c.fill();
    }
    // the stamp in the middle
    c.fillStyle = '#6d3a10';
    for (const [r, n] of [[0, 1], [14, 8], [28, 15], [42, 22]])
      for (let k = 0; k < n; k++) {
        c.beginPath();
        c.arc(128 + Math.cos((k / n) * 6.283) * r, 128 + Math.sin((k / n) * 6.283) * r, 2.3, 0, 7);
        c.fill();
      }
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4;
      const r = 58 + rnd(i + 0.5) * 42;
      c.fillStyle = i % 3 ? '#f4e6bd' : '#241a12';
      c.beginPath();
      c.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2.9, 1.5, a, 0, 7);
      c.fill();
    }
  });
}

/** White cloth with a woven border, as on every festive table. */
function cloth() {
  return canvasTex(1024, 512, (c) => {
    c.fillStyle = '#ece7da';
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = '#1f4f94';
    c.lineWidth = 5;
    for (const k of [22, 74]) c.strokeRect(k, k, 1024 - 2 * k, 512 - 2 * k);
    const diamond = (x: number, y: number, r: number, f: string) => {
      c.fillStyle = f;
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r, y);
      c.lineTo(x, y + r);
      c.lineTo(x - r, y);
      c.fill();
    };
    const spot = (x: number, y: number) => {
      diamond(x, y, 19, '#a5262c');
      diamond(x, y, 9, '#ece7da');
    };
    for (let i = 0; i <= 18; i++) for (const y of [48, 464]) spot(48 + (i * 928) / 18, y);
    for (let i = 1; i < 8; i++) for (const x of [48, 976]) spot(x, 48 + (i * 416) / 8);
  });
}

function muddyPrint() {
  return canvasTex(128, 256, (c) => {
    c.clearRect(0, 0, 128, 256);
    c.fillStyle = 'rgba(58,42,28,.9)';
    c.beginPath();
    c.ellipse(64, 84, 36, 66, 0.06, 0, 7);
    c.fill();
    c.beginPath();
    c.ellipse(62, 206, 27, 32, 0, 0, 7);
    c.fill();
    // the tread, and where the sole did not touch
    c.globalCompositeOperation = 'destination-out';
    for (let y = 26; y < 236; y += 13) c.fillRect(20, y, 90, 3.5);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0,0,0,${rnd(i) * 0.75})`;
      c.beginPath();
      c.arc(rnd(i + 0.1) * 128, rnd(i + 0.2) * 256, 1 + rnd(i + 0.3) * 4.5, 0, 7);
      c.fill();
    }
  });
}

function haze() {
  return canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

interface Chair {
  x: number;
  z: number;
  yaw: number;
  /** Middle of its table. */
  tz: number;
}

/** The canteen the night before: swept, chairs up on the tables, tomorrow's qozon on its stand. */
export class Canteen {
  readonly group = new THREE.Group();
  readonly loaf: THREE.Group;
  /** Leaves of the door from the bridge to the front yard. */
  readonly south: THREE.Group[] = [];
  readonly prints: THREE.InstancedMesh;
  readonly cloths: THREE.InstancedMesh;
  readonly water = new THREE.Group();
  /** The teapot has arrived. */
  ready = false;
  private steam: THREE.Sprite[] = [];
  private lid = new THREE.Group();
  private menus = [menu('Osh'), menu("Yo'q")];
  private menuFace: THREE.MeshStandardMaterial;
  private plates: THREE.InstancedMesh;
  private fridge: THREE.MeshStandardMaterial;
  private tubeLamp: THREE.MeshStandardMaterial;
  private chairMeshes: THREE.InstancedMesh[] = [];
  private chairs: Chair[] = [];

  constructor(furniture: THREE.Object3D, chairs: { x: number; y: number; z: number; yaw: number }[], blockers: Blocker[], wood: THREE.Material) {
    const { group } = this;
    const steel = std({ color: 0xa7adb1, roughness: 0.36, metalness: 0.3 });
    const iron = std({ color: 0x2a2826, roughness: 0.55, metalness: 0.7 });
    const white = std({ color: 0xe9e8e2, roughness: 0.22 });
    const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0): T => {
      o.position.set(x, F1 + y, z);
      o.rotation.y = ry;
      group.add(o);
      return o;
    };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

    // ---- the big qozon on its stand
    const pan = new THREE.Group();
    pan.add(
      mesh(lathe([[0, 0.34], [0.2, 0.355], [0.38, 0.43], [0.53, 0.58], [0.6, 0.78], [0.615, 0.9], [0.655, 0.915], [0.655, 0.94], [0.6, 0.935], [0.585, 0.78], [0.5, 0.6], [0.36, 0.46], [0, 0.385]], 64), iron),
      mesh(merge([...[0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.075, 0.016, 10, 20, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.87, -0.64).rotateY((i * Math.PI) / 2 + 0.6)), new THREE.TorusGeometry(0.47, 0.022, 10, 48).rotateX(Math.PI / 2).translate(0, 0.5, 0), new THREE.TorusGeometry(0.22, 0.02, 10, 36).rotateX(Math.PI / 2).translate(0, 0.2, 0)]), iron),
      mesh(merge([0, 1, 2, 3].map((i) => new THREE.CylinderGeometry(0.022, 0.026, 0.52, 12).rotateX(-0.13).translate(0, 0.26, 0.5).rotateY((i * Math.PI) / 2 + 0.2))), iron),
    );
    add(pan, QOZON.x, 0, QOZON.z);
    this.lid.add(
      mesh(lathe([[0, 0.12], [0.1, 0.118], [0.35, 0.09], [0.56, 0.035], [0.635, 0.012], [0.64, 0], [0.62, 0.002], [0.35, 0.078], [0, 0.108]], 64), std({ color: 0x9da2a4, roughness: 0.42, metalness: 0.3, side: THREE.DoubleSide })),
      mesh(merge([box(0, 0.165, 0, 0.17, 0.024, 0.032), new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10).translate(-0.06, 0.14, 0), new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10).translate(0.06, 0.14, 0)]), std({ color: 0x4a2f1a, roughness: 0.6 })),
    );
    group.add(this.lid);
    this.setLid(true);
    blockers.push([QOZON.x - 0.62, QOZON.z - 0.62, QOZON.x + 0.62, QOZON.z + 0.62, F1, F1 + 1.1]);

    // ---- pots, trays and ladles on the back counter
    const pot = (r: number, h: number) => lathe([[0, 0], [r * 0.94, 0], [r, 0.02], [r, h], [r + 0.012, h + 0.008], [r + 0.006, h + 0.018], [0.03, h + 0.05], [0.03, h + 0.075], [0, h + 0.08]], 40);
    add(mesh(merge([pot(0.21, 0.3).translate(-52.2, 0, 0), pot(0.17, 0.22).translate(-52.75, 0, 0.05), pot(0.24, 0.34).translate(-53.45, 0, -0.03), pot(0.15, 0.18).translate(-54.05, 0, 0.08)]), steel), 0, 0.9, -33.85);
    const ladles: THREE.BufferGeometry[] = [box(-53.1, 1.85, -34.6, 2.3, 0.03, 0.02)];
    for (let i = 0; i < 7; i++) {
      const x = -54.1 + i * 0.33;
      ladles.push(new THREE.CylinderGeometry(0.006, 0.006, 0.36, 8).translate(x, 1.65, -34.57), new THREE.SphereGeometry(i % 2 ? 0.05 : 0.042, 16, 8, 0, 6.3, Math.PI / 2, Math.PI / 2).scale(1, i % 2 ? 1 : 0.35, 1).translate(x, 1.47, -34.55));
    }
    add(mesh(merge(ladles), steel), 0, 0, 0);

    // a tube over the back counter; the kitchen is dark at night
    this.tubeLamp = std({ color: 0xdfe4e6, emissive: 0xe6efff, emissiveIntensity: 0, roughness: 0.4 });
    add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.3, 14).rotateZ(Math.PI / 2), this.tubeLamp), -55.5, 3.02, -32.4);
    add(mesh(merge([box(0, 0.05, 0, 1.42, 0.05, 0.12), box(-0.5, 0.15, 0, 0.012, 0.2, 0.012), box(0.5, 0.15, 0, 0.012, 0.2, 0.012)]), white), -55.5, 3.02, -32.4);

    // ---- on the counter
    this.plates = new THREE.InstancedMesh(lathe([[0, 0.004], [0.06, 0.004], [0.068, 0.009], [0.122, 0.024], [0.125, 0.027], [0.12, 0.028], [0.066, 0.014], [0, 0.011]], 44), white, 46);
    group.add(this.plates);
    this.setPlates(true);
    add(mesh(merge([box(0, 0.008, 0, 0.5, 0.012, 0.3), box(0, 0.016, 0.147, 0.5, 0.02, 0.008), box(0, 0.016, -0.147, 0.5, 0.02, 0.008), box(0.246, 0.016, 0, 0.008, 0.02, 0.3), box(-0.246, 0.016, 0, 0.008, 0.02, 0.3)]), steel), -49.6, TOP, -29.27);
    void getGltfLoader()
      .loadAsync('/models/shared/tea_set.glb')
      .then(({ scene }) => {
        const teapot = scene.getObjectByName('teapot')!;
        teapot.scale.setScalar(1.45);
        add(teapot, -49.72, TOP + 0.014, -29.27, 0.5);
        const bowl = scene.getObjectByName('piyola_2')!;
        for (const [x, z] of [[-49.5, -29.34], [-49.42, -29.21], [-49.55, -29.2]]) {
          const b = bowl.clone();
          b.scale.setScalar(1.1);
          b.rotation.x = Math.PI;
          add(b, x, TOP + 0.066, z);
        }
        this.ready = true;
        this.onLoad?.(group);
      })
      .catch(() => undefined);
    const map = haze();
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xe6e3dc, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      // after the dark glass of the counter, which would paint it over
      s.renderOrder = 30;
      this.steam.push(s);
      group.add(s);
    }

    const crust = std({ map: bread(), roughness: 0.75 });
    const disc = lathe([[0, 0.02], [0.05, 0.02], [0.085, 0.03], [0.115, 0.052], [0.142, 0.05], [0.155, 0.03], [0.148, 0.008], [0.12, 0], [0, 0]], 48);
    const uv = disc.getAttribute('uv');
    const at = disc.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 0.32, 0.5 + at.getZ(i) / 0.32);
    this.loaf = new THREE.Group();
    this.loaf.add(mesh(disc, crust));
    add(this.loaf, -48.85, TOP, -29.3).visible = false;

    // ---- the board with tomorrow's menu
    this.menuFace = std({ map: this.menus[0], roughness: 0.95 });
    const stand = new THREE.Group();
    for (const s of [0, Math.PI]) {
      const side = new THREE.Group();
      const leaf = new THREE.Group();
      const face = mesh(new THREE.PlaneGeometry(0.62, 0.93), this.menuFace);
      face.position.set(0, 0.68, 0.0155);
      leaf.add(mesh(merge([box(-0.34, 0.6, 0, 0.05, 1.2, 0.03), box(0.34, 0.6, 0, 0.05, 1.2, 0.03), box(0, 1.17, 0, 0.64, 0.05, 0.03), box(0, 0.19, 0, 0.64, 0.05, 0.03), box(0, 0.68, 0, 0.64, 0.95, 0.012)]), std({ color: 0x6b4526, roughness: 0.65 })), face);
      leaf.rotation.x = -0.17;
      leaf.position.z = 0.21;
      side.add(leaf);
      side.rotation.y = s;
      stand.add(side);
    }
    add(stand, -47.35, 0, -27.75, 1.05);
    blockers.push([-47.7, -28.1, -47.0, -27.4, F1, F1 + 1.2]);

    // ---- where hands are washed
    this.basin(add, steel, white);
    blockers.push([-40.78, -20.95, -40.3, -19.05, F1, F1 + 1]);
    this.water.visible = false;

    // ---- the fridge with the drinks
    this.fridge = std({ color: 0xf2f6f8, emissive: 0xbfe2ff, emissiveIntensity: 0.55, roughness: 0.5 });
    this.drinks(add);
    blockers.push([-40.95, -25.38, -40.3, -24.62, F1, F1 + 2]);

    // ---- the side doors of the way back stay shut
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        const leaf = new THREE.Group();
        const x = -k * 0.37;
        leaf.add(mesh(box(x, 1.13, 0, 0.73, 2.24, 0.05), wood), mesh(merge([-1, 1].flatMap((f) => [box(-k * 0.65, 1.05, f * 0.055, 0.02, 0.3, 0.025), box(x, 0.12, f * 0.028, 0.64, 0.2, 0.008)])), steel));
        add(leaf, -36.5 + k * 0.74, 0, s * 1.8);
        if (s > 0) this.south.push(leaf);
      }
      // the one to the yard is opened when the way leads there
      if (s < 0) blockers.push([-37.3, -1.86, -35.7, -1.74, F1, F1 + 2.3]);
    }

    // ---- muddy footprints from the counter to the middle of the room, and no further
    this.prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.115, 0.28).rotateX(-Math.PI / 2), std({ map: muddyPrint(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), 34);
    const path = new THREE.CatmullRomCurve3([[-49, -31], [-47.6, -30.6], [-46.4, -29.4], [-44.3, -27.2], [-43.1, -23], [-42.9, -17], [-43, -11.4]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 34; i++) {
      const t = i / 33;
      const p = path.getPointAt(t);
      const d = path.getTangentAt(t);
      const s = i % 2 ? 0.1 : -0.1;
      p.set(p.x - d.z * s, F1 + 0.006, p.z + d.x * s);
      this.prints.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, Math.atan2(-d.x, -d.z) + s * 0.9), new THREE.Vector3(1, 1, 1)));
    }
    (this.prints.material as THREE.Material).side = THREE.DoubleSide;
    this.prints.visible = false;
    group.add(this.prints);

    // ---- chairs and tables
    for (const c of chairs) if (c.y < F1 + 1 && c.x < -40 && c.z > -30) this.chairs.push({ x: c.x, z: c.z, yaw: c.yaw, tz: c.z - Math.sin(c.yaw) * 0.68 });
    furniture.traverse((o) => {
      const k = o as THREE.InstancedMesh;
      if (k.isInstancedMesh && k.count === this.chairs.length) this.chairMeshes.push(k);
    });
    const spots = [...new Set(this.chairs.map((c) => `${(Math.round((c.x + 61.5 + 0.4) / 4) * 4 - 61.5).toFixed(2)},${c.tz.toFixed(2)}`))].map((s) => s.split(',').map(Number));
    this.cloths = new THREE.InstancedMesh(this.clothGeo(), std({ map: cloth(), roughness: 0.92, side: THREE.DoubleSide }), spots.length);
    spots.forEach(([x, z], i) => this.cloths.setMatrixAt(i, m.makeTranslation(x, F1 + 0.765, z)));
    this.cloths.visible = false;
    group.add(this.cloths);
    this.setChairs('up');
  }

  /** Called when the teapot arrives late. */
  onLoad: ((o: THREE.Object3D) => void) | null = null;

  /** A cloth over a table: flat on top, falling over the edges with a few folds. */
  private clothGeo() {
    const w = 1.64;
    const d = 0.84;
    const drop = 0.24;
    const nx = 64;
    const nz = 40;
    const geo = new THREE.PlaneGeometry(w + 2 * drop, d + 2 * drop, nx, nz).rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const ox = Math.max(0, Math.abs(x) - w / 2);
      const oz = Math.max(0, Math.abs(z) - d / 2);
      const down = Math.max(ox, oz);
      const fold = down > 0 ? Math.sin((ox > oz ? z : x) * 21) * 0.012 * (down / drop) + 0.03 * (down / drop) : 0;
      p.setXYZ(i, Math.sign(x) * (Math.min(Math.abs(x), w / 2) + (ox > 0 ? fold : 0)), -down, Math.sign(z) * (Math.min(Math.abs(z), d / 2) + (oz > 0 ? fold : 0)));
    }
    geo.computeVertexNormals();
    return geo;
  }

  private basin(add: <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry?: number) => T, steel: THREE.Material, white: THREE.Material) {
    const g = new THREE.Group();
    // local: x along the wall, -z out into the room
    const w = 1.8;
    g.add(
      new THREE.Mesh(merge([box(0, 0.8, -0.44, w, 0.2, 0.02), box(0, 0.8, -0.02, w, 0.2, 0.02), box(-w / 2 + 0.01, 0.8, -0.23, 0.02, 0.2, 0.42), box(w / 2 - 0.01, 0.8, -0.23, 0.02, 0.2, 0.42), box(0, 0.71, -0.23, w, 0.02, 0.42), box(0, 0.895, -0.455, w + 0.02, 0.016, 0.05), ...[-0.8, 0.8].flatMap((x) => [box(x, 0.35, -0.4, 0.035, 0.7, 0.035), box(x, 0.35, -0.05, 0.035, 0.7, 0.035)]), new THREE.CylinderGeometry(0.03, 0.03, 0.5, 14).translate(0, 0.45, -0.2)]), steel),
      new THREE.Mesh(box(0, 1.24, -0.012, w + 0.1, 0.66, 0.012), white),
    );
    // joints of the tiles behind the taps
    const joints: THREE.BufferGeometry[] = [];
    for (let i = 1; i < 13; i++) joints.push(box(-0.95 + (i * 1.9) / 13, 1.24, -0.0186, 0.004, 0.66, 0.0012));
    for (let i = 1; i < 5; i++) joints.push(box(0, 0.91 + (i * 0.66) / 5, -0.0186, 1.9, 0.004, 0.0012));
    g.add(new THREE.Mesh(merge(joints), std({ color: 0x9aa09f, roughness: 0.9 })));
    const taps: THREE.BufferGeometry[] = [];
    for (const x of [-0.55, 0, 0.55])
      taps.push(
        tube([[x, 1.08, -0.02], [x, 1.1, -0.08], [x, 1.125, -0.15], [x, 1.1, -0.205], [x, 1.045, -0.215]], 0.0115),
        new THREE.CylinderGeometry(0.024, 0.024, 0.014, 20).rotateX(Math.PI / 2).translate(x, 1.08, -0.025),
        new THREE.CylinderGeometry(0.01, 0.012, 0.05, 12).translate(x, 1.135, -0.075),
        box(x, 1.165, -0.075, 0.07, 0.012, 0.014),
        box(x, 1.165, -0.075, 0.014, 0.012, 0.07),
      );
    g.add(new THREE.Mesh(merge(taps), std({ color: 0xc9ced1, roughness: 0.14, metalness: 0.45 })));
    // a cake of soap and a towel on a hook
    g.add(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.04, 6, 14).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate(0.27, 0.918, -0.455), std({ color: 0xd9b98a, roughness: 0.5 })),
      new THREE.Mesh(box(1.16, 1.12, -0.03, 0.26, 0.62, 0.02), std({ color: 0xd8dde4, roughness: 0.95 })),
      new THREE.Mesh(merge([box(1.16, 0.88, -0.03, 0.262, 0.03, 0.022), box(1.16, 0.93, -0.03, 0.262, 0.012, 0.022)]), std({ color: 0x2c5b9e, roughness: 0.95 })),
    );
    add(g, -40.3, 0, -20, Math.PI / 2);

    const wet = std({ color: 0xcfe2ea, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false });
    const jet = new THREE.CylinderGeometry(0.0055, 0.0042, 0.32, 10, 10);
    const p = jet.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.25 * Math.sin(p.getY(i) * 60)));
    this.water.add(new THREE.Mesh(jet.translate(0, 0.885, 0), wet), new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 24).rotateX(Math.PI / 2).translate(0, 0.725, 0), wet), new THREE.Mesh(new THREE.CircleGeometry(0.17, 32).rotateX(-Math.PI / 2).translate(0, 0.7225, 0), wet));
    add(this.water, -40.3 - 0.215, 0, -20 + 0.55);
  }

  private drinks(add: <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry?: number) => T) {
    const g = new THREE.Group();
    const w = 0.72;
    const red = std({ color: 0x8d1f24, roughness: 0.38 });
    const dark = std({ color: 0x202327, roughness: 0.5 });
    g.add(
      new THREE.Mesh(merge([box(-w / 2 + 0.02, 0.98, -0.3, 0.04, 1.9, 0.6), box(w / 2 - 0.02, 0.98, -0.3, 0.04, 1.9, 0.6), box(0, 1.84, -0.3, w, 0.18, 0.6), box(0, 0.13, -0.3, w, 0.2, 0.6)]), red),
      new THREE.Mesh(merge([box(-w / 2 + 0.05, 0.99, -0.612, 0.05, 1.52, 0.025), box(w / 2 - 0.05, 0.99, -0.612, 0.05, 1.52, 0.025), box(0, 1.735, -0.612, w - 0.05, 0.05, 0.025), box(0, 0.255, -0.612, w - 0.05, 0.05, 0.025), box(w / 2 - 0.07, 1, -0.645, 0.022, 0.5, 0.03), box(0, 0.13, -0.605, w - 0.1, 0.12, 0.012)]), dark),
      new THREE.Mesh(box(0, 0.99, -0.03, w - 0.08, 1.5, 0.02), this.fridge),
      new THREE.Mesh(merge([0.25, 0.62, 0.99, 1.36].map((y) => box(0, y, -0.31, w - 0.08, 0.012, 0.5))), std({ color: 0xc8ced2, roughness: 0.3, metalness: 0.6 })),
    );
    const sign = canvasTex(512, 128, (c) => {
      c.fillStyle = '#8d1f24';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#f4ead6';
      c.font = `74px ${FACE}`;
      c.textAlign = 'center';
      c.fillText('Ichimliklar', 256, 88);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.15), std({ map: sign, roughness: 0.5 }));
    plate.position.set(0, 1.84, -0.602);
    plate.rotation.y = Math.PI;
    g.add(plate);
    const bottle = lathe([[0, 0], [0.03, 0], [0.033, 0.01], [0.033, 0.15], [0.026, 0.185], [0.013, 0.215], [0.013, 0.235], [0, 0.235]], 18);
    const cap = new THREE.CylinderGeometry(0.0145, 0.0145, 0.018, 14).translate(0, 0.243, 0);
    const n = 4 * 7 * 2;
    const drink = new THREE.InstancedMesh(bottle, std({ color: 0xffffff, roughness: 0.12 }), n);
    const caps = new THREE.InstancedMesh(cap, std({ color: 0xffffff, roughness: 0.4 }), n);
    const hues = [0xc8641b, 0x7a2b12, 0x3e7d34, 0xb9cdd6].map((h) => new THREE.Color(h));
    const m = new THREE.Matrix4();
    let i = 0;
    for (let s = 0; s < 4; s++)
      for (let k = 0; k < 7; k++)
        for (let r = 0; r < 2; r++) {
          // some are sold
          const sold = rnd(s * 31 + k * 7 + r) < 0.16 && r === 1;
          m.makeTranslation(-0.264 + k * 0.088, [0.257, 0.627, 0.997, 1.367][s], -0.34 - r * 0.13).scale(new THREE.Vector3().setScalar(sold ? 0 : 1));
          drink.setMatrixAt(i, m);
          caps.setMatrixAt(i, m);
          drink.setColorAt(i, hues[s]);
          caps.setColorAt(i++, hues[(s + 1) % 4]);
        }
    g.add(drink, caps);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, 1.46), std({ color: 0x9fb4c0, roughness: 0.06, transparent: true, opacity: 0.1, depthWrite: false }));
    pane.position.set(0, 0.99, -0.615);
    pane.rotation.y = Math.PI;
    g.add(pane);
    add(g, -40.32, 0, -25, Math.PI / 2);
  }

  /** On the qozon, or set down against the side of the counter. */
  setLid(on: boolean): void {
    if (on) {
      this.lid.position.set(QOZON.x, F1 + 0.935, QOZON.z);
      this.lid.rotation.set(0, 0.5, 0);
    } else {
      this.lid.position.set(-48.5 + 0.2, F1 + 0.63, -29.4);
      this.lid.rotation.set(0, 0, -1.33);
    }
  }

  setMenu(right: boolean): void {
    this.menuFace.map = this.menus[right ? 0 : 1];
  }

  setFridge(on: boolean): void {
    this.fridge.emissiveIntensity = on ? 0.55 : 0;
  }

  setKitchen(on: boolean): void {
    this.tubeLamp.emissiveIntensity = on ? 1.6 : 0;
  }

  setPlates(straight: boolean): void {
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    for (let i = 0; i < 46; i++) {
      const pile = i < 26 ? 0 : 1;
      const k = pile ? i - 26 : i;
      const lean = straight || pile ? 0 : (k / 25) ** 1.5;
      m.makeRotationFromEuler(e.set(0, i * 2.3, -lean * 0.22));
      m.setPosition(-51 - pile * 0.34 + lean * 0.15 + (rnd(i) - 0.5) * 0.004, F1 + TOP + k * 0.0135 - lean * 0.012, -29.27);
      this.plates.setMatrixAt(i, m);
    }
    this.plates.instanceMatrix.needsUpdate = true;
  }

  /** Up on the tables, all down as if for dinner, or one of them down on the floor. */
  setChairs(how: 'up' | 'down' | 'one'): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler(0, 0, 0, 'YXZ');
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(0.9, 0.9, 0.9);
    const one = this.chairs.findIndex((c) => Math.abs(c.x + 45.1) < 0.05 && Math.abs(c.tz + 14.5) < 0.05 && c.z > c.tz);
    this.chairs.forEach((c, i) => {
      if (how === 'down' || (how === 'one' && i === one)) {
        const off = how === 'one' ? 0.75 : 0;
        m.compose(p.set(c.x + off * 1.3, F1, c.z + off * 0.4), q.setFromEuler(e.set(0, c.yaw + (off ? 2.2 : 0), 0)), s);
      } else {
        const side = Math.sign(c.z - c.tz);
        m.compose(p.set(c.x + (rnd(i) - 0.5) * 0.05, F1 + 0.76 + 0.43 * 0.9, c.tz + side * 0.232), q.setFromEuler(e.set(Math.PI, c.yaw + (rnd(i + 0.5) - 0.5) * 0.12, 0)), s);
      }
      for (const k of this.chairMeshes) k.setMatrixAt(i, m);
    });
    for (const k of this.chairMeshes) {
      k.instanceMatrix.needsUpdate = true;
      k.computeBoundingSphere();
    }
    this.cloths.visible = how === 'down';
  }

  /** Steam over the teapot; null clears it. */
  setSteam(t: number | null): void {
    this.steam.forEach((s, i) => {
      s.visible = t !== null;
      if (t === null) return;
      const k = (t * 0.42 + i / this.steam.length) % 1;
      s.position.set(-49.55 + Math.sin(t * 0.9 + i * 1.7) * 0.03 * (0.3 + k) + k * 0.03, F1 + TOP + 0.2 + k * 0.5, -29.29 + Math.cos(t * 0.7 + i * 2.1) * 0.025 * (0.3 + k));
      s.scale.setScalar(0.07 + k * 0.24);
      s.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.4;
      s.material.rotation = i * 1.3 + t * 0.2;
    });
  }

  /** The stream of the tap is never quite still. */
  flow(t: number): void {
    const [jet, ring] = this.water.children;
    jet.scale.set(1 + Math.sin(t * 41) * 0.12, 1, 1 + Math.sin(t * 37 + 1) * 0.12);
    ring.scale.setScalar(0.8 + ((t * 2.6) % 1) * 1.6);
  }
}
