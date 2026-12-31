import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makePaper } from '../navbatchi/canvasArt';
import poetA from './art/poet-a.webp';
import poetB from './art/poet-b.webp';
import poetC from './art/poet-c.webp';
import { F2 } from './levels';
import { canvasTex, std } from './paint';
import type { Blocker } from './walker';

const DESK = 0.98;
const FACE = 'Oranienbaum, Georgia, serif';

const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function quietSign(loud: boolean) {
  return canvasTex(768, 256, (c) => {
    c.fillStyle = '#1d3a34';
    c.fillRect(0, 0, 768, 256);
    c.strokeStyle = '#d9b978';
    c.lineWidth = 6;
    c.strokeRect(16, 16, 736, 224);
    c.fillStyle = '#f3ead6';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `${loud ? 128 : 104}px ${FACE}`;
    c.fillText(loud ? 'Gapiring' : 'Jimlik saqlang', 384, 134);
  });
}

/** The librarian's list of books that never came back. */
function debts() {
  return canvasTex(512, 724, (c) => {
    c.fillStyle = '#f1ecdf';
    c.fillRect(0, 0, 512, 724);
    c.fillStyle = '#22242a';
    c.textAlign = 'center';
    c.font = `44px ${FACE}`;
    c.fillText('Qaytarilmagan kitoblar', 256, 74);
    c.strokeStyle = '#8b8f98';
    c.lineWidth = 2;
    const rows = [
      ["Bekzod T.", "Sariq devni minib"],
      ["Madina S.", "Yulduzli tunlar"],
      ["Dilnoza K.", "O\u2018tkan kunlar"],
      ["Jasur A.", "Shaytanat"],
      ["Nigora H.", "Ikki eshik orasi"],
    ];
    rows.forEach(([who, what], i) => {
      const y = 160 + i * 92;
      c.beginPath();
      c.moveTo(36, y + 26);
      c.lineTo(476, y + 26);
      c.stroke();
      c.textAlign = 'left';
      c.fillStyle = '#1b2f6b';
      c.font = '34px "Bad Script", cursive';
      c.fillText(who, 40, y);
      c.textAlign = 'right';
      c.fillText(what, 474, y);
    });
    c.strokeStyle = '#b3261e';
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(256, 334, 238, 44, -0.02, 0, 7);
    c.stroke();
  });
}

function stamped() {
  return canvasTex(512, 360, (c) => {
    c.fillStyle = '#f6f3ea';
    c.fillRect(0, 0, 512, 360);
    c.fillStyle = '#9aa0a8';
    for (let i = 0; i < 6; i++) c.fillRect(40, 50 + i * 44, 300 + ((i * 71) % 130), 5);
    c.save();
    c.translate(330, 220);
    c.rotate(-0.18);
    c.strokeStyle = c.fillStyle = 'rgba(52,40,150,0.88)';
    c.lineWidth = 8;
    c.strokeRect(-140, -62, 280, 124);
    c.font = '700 72px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('26-MAY', 0, 6);
    c.restore();
  });
}

function catalogue() {
  return canvasTex(640, 392, (c) => {
    c.fillStyle = '#eef2f7';
    c.fillRect(0, 0, 640, 392);
    c.fillStyle = '#1d4ea3';
    c.fillRect(0, 0, 640, 62);
    c.fillStyle = '#ffffff';
    c.font = '600 30px Arial, sans-serif';
    c.fillText('Elektron katalog', 24, 42);
    c.strokeStyle = '#1d4ea3';
    c.lineWidth = 4;
    c.strokeRect(40, 104, 560, 74);
    c.fillStyle = '#11151c';
    c.font = '46px Arial, sans-serif';
    c.fillText('26-may', 62, 158);
    c.font = '700 58px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('0 ta natija', 320, 288);
  });
}

/** A cover; the title breaks where the caller breaks it. */
function cover(title: string[], hue: string, size: number) {
  return canvasTex(384, 544, (c) => {
    const g = c.createLinearGradient(0, 0, 384, 0);
    g.addColorStop(0, '#000000');
    g.addColorStop(0.07, hue);
    g.addColorStop(1, hue);
    c.fillStyle = hue;
    c.fillRect(0, 0, 384, 544);
    c.globalAlpha = 0.5;
    c.fillStyle = g;
    c.fillRect(0, 0, 384, 544);
    c.globalAlpha = 1;
    c.strokeStyle = '#e1c17a';
    c.lineWidth = 5;
    c.strokeRect(34, 24, 326, 496);
    c.fillStyle = '#f4e6c2';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `${size}px ${FACE}`;
    title.forEach((t, i) => c.fillText(t, 197, 272 + (i - (title.length - 1) / 2) * size * 1.16));
  });
}

function closedBook(map: THREE.Texture, hue: number): THREE.Group {
  const g = new THREE.Group();
  const cloth = std({ color: hue, roughness: 0.75 });
  const pages = new THREE.Mesh(box(0.004, 0.0165, 0, 0.158, 0.025, 0.228), std({ color: 0xe9e1cc, roughness: 0.95 }));
  const shell = new THREE.Mesh(mergeGeometries([box(0, 0.002, 0, 0.17, 0.004, 0.24), box(0, 0.031, 0, 0.17, 0.004, 0.24), box(-0.083, 0.0165, 0, 0.004, 0.033, 0.24)])!, cloth);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.24), std({ map, roughness: 0.7 }));
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.0335;
  g.add(pages, shell, face);
  return g;
}

function openBook(): THREE.Group {
  const g = new THREE.Group();
  const leafMat = std({ map: makePaper(5), roughness: 0.95, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const geo = new THREE.PlaneGeometry(0.19, 0.27, 14, 1).rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + 0.095) / 0.19;
      const d = s > 0 ? t : 1 - t;
      p.setXYZ(i, p.getX(i) + s * 0.095, 0.012 + 0.03 * Math.sin(Math.PI * Math.min(1, d * 1.15)) * (1 - d * 0.55), p.getZ(i));
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, leafMat));
  }
  g.add(new THREE.Mesh(box(0, 0.005, 0, 0.4, 0.008, 0.285), std({ color: 0x5c1f1c, roughness: 0.8 })));
  return g;
}

function portrait(src: string, name: string): THREE.Group {
  const g = new THREE.Group();
  const map = new THREE.TextureLoader().load(src);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const gilt = std({ color: 0x8a6a34, roughness: 0.42, metalness: 0.55 });
  const w = 0.62;
  const h = 0.775;
  const bar = (len: number, across: boolean, x: number, y: number) =>
    new RoundedBoxGeometry(across ? len : 0.07, across ? 0.07 : len, 0.045, 2, 0.014).translate(x, y, 0.022);
  const frame = new THREE.Mesh(mergeGeometries([bar(w + 0.14, true, 0, h / 2 + 0.035), bar(w + 0.14, true, 0, -h / 2 - 0.035), bar(h, false, -w / 2 - 0.035, 0), bar(h, false, w / 2 + 0.035, 0)])!, gilt);
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map, roughness: 0.6 }));
  picture.position.z = 0.012;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.085),
    std({
      map: canvasTex(512, 108, (c) => {
        c.fillStyle = '#c9a765';
        c.fillRect(0, 0, 512, 108);
        c.fillStyle = '#231a0c';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `62px ${FACE}`;
        c.fillText(name, 256, 58);
      }),
      roughness: 0.4,
      metalness: 0.3,
    }),
  );
  plate.position.set(0, -h / 2 - 0.15, 0.006);
  g.add(frame, picture, plate);
  return g;
}

/** What a picture leaves on the wall when it has hung there for years. */
function dustMark() {
  return canvasTex(256, 308, (c) => {
    c.filter = 'blur(5px)';
    c.strokeStyle = 'rgba(70,58,40,0.55)';
    c.lineWidth = 8;
    c.strokeRect(16, 16, 224, 276);
    c.filter = 'none';
    c.fillStyle = 'rgba(255,252,240,0.4)';
    c.fillRect(18, 18, 220, 272);
    c.fillStyle = 'rgba(30,26,20,0.9)';
    c.beginPath();
    c.arc(128, 40, 3.4, 0, 7);
    c.fill();
  });
}

function cart(): THREE.Group {
  const g = new THREE.Group();
  const tube = std({ color: 0x3d4650, roughness: 0.4, metalness: 0.6 });
  const wood = std({ color: 0x9c6f42, roughness: 0.6 });
  const dark = std({ color: 0x141517, roughness: 0.7 });
  const posts: THREE.BufferGeometry[] = [];
  const wheels: THREE.BufferGeometry[] = [];
  for (const x of [-0.4, 0.4])
    for (const z of [-0.19, 0.19]) {
      posts.push(new THREE.CylinderGeometry(0.013, 0.013, 0.92, 10).translate(x, 0.54, z));
      wheels.push(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 16).rotateX(Math.PI / 2).translate(x, 0.045, z));
    }
  for (const x of [-0.4, 0.4]) posts.push(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 10).rotateX(Math.PI / 2).translate(x, 1.0, 0));
  g.add(
    new THREE.Mesh(mergeGeometries(posts)!, tube),
    new THREE.Mesh(mergeGeometries(wheels)!, dark),
    new THREE.Mesh(mergeGeometries([box(0, 0.2, 0, 0.84, 0.022, 0.4), box(0, 0.55, 0, 0.84, 0.022, 0.4), box(0, 0.86, 0, 0.84, 0.022, 0.4)])!, wood),
  );
  const hues = [0x7a2a24, 0x23426e, 0x2f5a3c, 0x8a6a2c, 0x4a3560, 0x6b6f76];
  const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: 0xffffff, roughness: 0.8 }), 26);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let x = -0.36;
  let shelf = 0.211;
  for (let i = 0; i < 26; i++) {
    const w = 0.022 + ((i * 7) % 5) * 0.006;
    const h = 0.2 + ((i * 5) % 7) * 0.009;
    if (i === 14) {
      x = -0.36;
      shelf = 0.561;
    }
    books.setMatrixAt(i, m.compose(new THREE.Vector3(x + w / 2, shelf + h / 2, 0.02), q, new THREE.Vector3(w, h, 0.16)));
    books.setColorAt(i, new THREE.Color(hues[(i * 5 + (i >> 2)) % 6]));
    x += w + 0.002;
  }
  g.add(books);
  return g;
}

function ladder(): THREE.Mesh {
  const parts = [box(-0.2, 1.05, 0, 0.035, 2.1, 0.07), box(0.2, 1.05, 0, 0.035, 2.1, 0.07)];
  for (let i = 0; i < 6; i++) parts.push(box(0, 0.28 + i * 0.32, 0, 0.38, 0.03, 0.085));
  return new THREE.Mesh(mergeGeometries(parts)!, std({ color: 0xb07b45, roughness: 0.6 }));
}

/** What the story adds to the school's library: portraits, the librarian's desk, a cart and a ladder. */
export class Library {
  readonly group = new THREE.Group();
  readonly portraits: THREE.Group[];
  readonly mark: THREE.Mesh;
  readonly sign: THREE.Mesh;
  readonly stampPaper: THREE.Mesh;
  readonly screen: THREE.Mesh;
  readonly openBook = openBook();
  readonly titleBook: THREE.Group;
  readonly cartBook: THREE.Group;
  readonly cart = cart();
  readonly ladder = ladder();
  private signs: THREE.Texture[];
  private cartBox: Blocker = [0, 0, 0, 0, F2, F2 + 1];
  private ladderBox: Blocker = [0, 0, 0, 0, F2, F2 + 2];
  private globe: THREE.Object3D | null = null;
  private globeRest = new THREE.Quaternion();
  private bulb: THREE.Mesh | null = null;
  private bulbOn: THREE.Material | null = null;
  private bulbOff = std({ color: 0xb9b3a0, roughness: 0.4 });
  private lampGlow = 1;

  constructor(school: THREE.Object3D, blockers: Blocker[]) {
    const { group } = this;
    const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0, shown = true): T => {
      o.position.set(x, F2 + y, z);
      o.rotation.y = ry;
      o.visible = shown;
      group.add(o);
      return o;
    };
    const sheet = (w: number, h: number, map: THREE.Texture) => {
      const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
      return new THREE.Mesh(geo, std({ map, roughness: 0.9 }));
    };
    this.portraits = [
      [poetA, 'Alisher Navoiy'],
      [poetB, 'Bobur'],
      [poetC, 'Ogahiy'],
    ].map(([src, name], i) => put(portrait(src, name), -54.9 + i * 1.3, 1.95, -12.115, Math.PI));
    this.mark = put(new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.915), std({ map: dustMark(), roughness: 1, transparent: true })), -52.3, 1.95, -12.108, Math.PI, false);

    this.signs = [quietSign(false), quietSign(true)];
    this.sign = put(new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.32), std({ map: this.signs[0], roughness: 0.5 })), -50.75, 1.95, -12.112, Math.PI);

    // on the desk, turned to whoever comes up to it
    const desk = -Math.PI / 2;
    put(sheet(0.21, 0.297, debts()), -51.05, DESK + 0.004, -13.35, desk + 0.08);
    const stamp = new THREE.Group();
    stamp.add(
      new THREE.Mesh(box(0, 0.018, 0, 0.062, 0.036, 0.034), std({ color: 0x1d1e22, roughness: 0.5 })),
      new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.05, 6, 14).translate(0, 0.07, 0), std({ color: 0x7c4421, roughness: 0.4 })),
      new THREE.Mesh(box(0.12, 0.009, 0, 0.1, 0.018, 0.07), std({ color: 0x2b2470, roughness: 0.8 })),
    );
    put(stamp, -50.72, DESK, -13.6, desk + 0.3);
    this.stampPaper = put(sheet(0.21, 0.148, stamped()), -50.98, DESK + 0.005, -13.68, desk - 0.12, false);

    this.screen = put(new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.27), std({ color: 0x000000, emissive: 0xffffff, emissiveMap: catalogue(), emissiveIntensity: 0.85 })), -55.414, 1.268, -16.4, Math.PI / 2, false);

    put(this.openBook, -54.5, 0, -17.05, 0.7, false);
    this.titleBook = put(closedBook(cover(['Kechki', 'navbatchi'], '#1a2748', 66), 0x1a2748), -53.25, 0.783, -19.2, 0.25, false);
    this.cartBook = closedBook(cover(['Maktabda', 'kechasi yolg\u2018iz', 'qolsangiz nima', 'qilish kerak'], '#7a221d', 46), 0x7a221d);
    this.cartBook.position.set(0.12, 0.872, 0);
    this.cartBook.rotation.y = Math.PI + 0.15;
    this.cartBook.visible = false;
    this.cart.add(this.cartBook);
    group.add(this.cart, this.ladder);
    blockers.push(this.cartBox, this.ladderBox);
    this.setCart(true);
    this.setLadder(true);

    school.traverse((o) => {
      const near = (x: number, z: number) => Math.abs(o.position.x - x) < 0.01 && Math.abs(o.position.z - z) < 0.01;
      if (near(-55.4, -19.8) && o.children.length) {
        let big = 0;
        o.children.forEach((k) => {
          const geo = (k as THREE.Mesh).geometry;
          if (geo?.type !== 'SphereGeometry') return;
          geo.computeBoundingSphere();
          if (geo.boundingSphere!.radius > big) {
            big = geo.boundingSphere!.radius;
            this.globe = k;
            this.globeRest.copy(k.quaternion);
          }
        });
      }
      if (near(-50.55, -15.22)) this.bulb = o.children[3] as THREE.Mesh;
    });
    if (this.bulb) {
      this.bulbOn = this.bulb.material as THREE.Material;
      this.lampGlow = (this.bulbOn as THREE.MeshStandardMaterial).emissiveIntensity;
      this.bulb.material = this.bulbOff;
    }
  }

  /** Turn the globe on its axis; null sets it back. */
  turnGlobe(by: number | null): void {
    if (by === null) this.globe?.quaternion.copy(this.globeRest);
    else this.globe?.rotateY(by);
  }

  setSign(right: boolean): void {
    (this.sign.material as THREE.MeshStandardMaterial).map = this.signs[right ? 0 : 1];
  }

  /** The green lamp on the desk is off at night. */
  setDeskLamp(on: boolean): void {
    if (this.bulb && this.bulbOn) this.bulb.material = on ? this.bulbOn : this.bulbOff;
  }

  setTableLamps(on: boolean): void {
    const m = this.bulbOn as THREE.MeshStandardMaterial | null;
    if (!m) return;
    m.emissiveIntensity = on ? this.lampGlow : 0;
    m.color.set(on ? 0xfef3c7 : 0x8f8872);
  }

  setCart(home: boolean): void {
    const [x, z] = home ? [-53.5, -15.75] : [-52.9, -17.75];
    this.cart.position.set(x, F2, z);
    this.cart.rotation.y = home ? 0.05 : -0.12;
    this.cartBox.splice(0, 4, x - 0.45, z - 0.23, x + 0.45, z + 0.23);
  }

  setLadder(home: boolean): void {
    const z = home ? -19.3 : -14.4;
    this.ladder.position.set(-56.18, F2, z);
    this.ladder.rotation.set(0, Math.PI / 2, 0);
    // leans on the shelf
    this.ladder.rotateX(-0.15);
    this.ladderBox.splice(0, 4, -56.55, z - 0.23, -56.1, z + 0.23);
  }
}
