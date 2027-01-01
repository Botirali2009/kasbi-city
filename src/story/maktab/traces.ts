import * as THREE from 'three';
import { makeClassPhoto } from '../navbatchi/canvasArt';
import type { Room, Route } from './anomalies';
import { near, sound } from './changes';
import { F1, F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { canvasTex as tex, std } from './paint';
import type { Blocker } from './walker';

/** Something of Dilnoza's, out of the way of anyone who only walks past. It is not a change of the corridor. */
interface Trace {
  id: string;
  /** The way it lies on: the corridor, or a room. */
  room: 'K' | Room;
  at: THREE.Vector3;
  /** Width of the picture at its place, in metres. */
  size: number;
  /** From how far, and from where, it can be photographed. */
  reach: number;
  from: Blocker;
  show: (g: MaktabGame, on: boolean) => void;
  tick?: (g: MaktabGame, dt: number) => void;
  /** Seconds between the press and the picture. */
  open?: (g: MaktabGame) => number;
  /** It can be seen at this moment. */
  seen?: () => boolean;
}

export const TRACES = 10;
/** Where the music behind a door may be: x, side of the corridor. */
const DOORS: [number, 1 | -1][] = [[13.85, 1], [-7.95, -1], [7.7, -1], [-11.65, 1], [-21.78, 1]];
const INK = '#21409a';
/** Places are learned by heart; the locker that stands ajar. */
const LOCKER = 6;
const PHONE_EVERY = 6;

const flat = (map: THREE.Texture) => std({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
const glow = (map: THREE.Texture, k: number) => std({ color: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const plane = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);

const paper = (c: CanvasRenderingContext2D, w: number, h: number, hue = '#ebe5d4') => {
  c.fillStyle = hue;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(96,78,48,${0.015 + ((i * 7) % 5) * 0.008})`;
    c.fillRect((i * 97.3) % w, (i * 61.7) % h, 2 + ((i * 3) % 9), 1 + (i % 3));
  }
};
const text = (c: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'center') => {
  c.font = font;
  c.fillStyle = colour;
  c.textAlign = align;
  c.fillText(s, x, y);
};
const rule = (c: CanvasRenderingContext2D, pts: number[], colour: string, w: number) => {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
};

const ticket = () =>
  tex(300, 640, (c) => {
    paper(c, 300, 640, '#dfe6e2');
    c.fillStyle = '#1f5c55';
    c.fillRect(0, 0, 300, 74);
    text(c, 'POYEZD CHIPTASI', 150, 50, '700 29px Arial, sans-serif', '#eef4f0');
    text(c, '26.05', 150, 158, '700 80px Arial, sans-serif', '#a5281c');
    rule(c, [30, 184, 270, 184], '#8b9c96', 3);
    text(c, 'TOSHKENT', 150, 236, '700 42px Arial, sans-serif', '#17211f');
    rule(c, [150, 252, 150, 290], '#1f5c55', 6);
    rule(c, [136, 276, 150, 292, 164, 276], '#1f5c55', 6);
    text(c, 'NOVOSIBIRSK', 150, 340, '700 38px Arial, sans-serif', '#17211f');
    text(c, '18:40', 150, 400, '36px Arial, sans-serif', '#17211f');
    text(c, 'Vagon 07   Joy 23', 150, 458, '26px Arial, sans-serif', '#3a4744');
    text(c, 'Bir tomonga', 150, 498, '26px Arial, sans-serif', '#3a4744');
    for (let i = 0; i < 44; i++) {
      c.fillStyle = '#1a201e';
      c.fillRect(40 + i * 5, 530, 1 + ((i * 7) % 4), 76);
    }
  });

const program = () =>
  tex(724, 1024, (c) => {
    paper(c, 724, 1024);
    c.strokeStyle = '#b99a55';
    c.lineWidth = 5;
    c.strokeRect(34, 34, 656, 956);
    text(c, 'Oxirgi qo\u2018ng\u2018iroq', 362, 138, '78px Oranienbaum, Georgia, serif', '#1b2d55');
    text(c, 'Dastur', 362, 208, '46px Oranienbaum, Georgia, serif', '#8d6a30');
    ['Direktor so\u2018zi', 'She\u2018r: 5-A sinf', 'Raqs guruhi', 'Qo\u2018shiq: D.K.', 'Ustozlarga gullar', 'Oxirgi qo\u2018ng\u2018iroq', 'Vals'].forEach((l, i) => {
      const y = 306 + i * 92;
      const gone = i === 3;
      text(c, `${i + 1}.`, 110, y, '46px Oranienbaum, Georgia, serif', gone ? '#a39a86' : '#2c2a26', 'left');
      text(c, l, 168, y, '46px Oranienbaum, Georgia, serif', gone ? '#a39a86' : '#2c2a26', 'left');
      if (!gone) return;
      // rubbed out, then ringed with a blue pen
      for (let k = 0; k < 9; k++) rule(c, [160 + k * 9, y - 34 + ((k * 13) % 30), 440 - ((k * 17) % 40), y - 30 + ((k * 19) % 32)], 'rgba(236,230,214,0.55)', 9);
      c.strokeStyle = INK;
      c.lineWidth = 5;
      for (let k = 0; k < 2; k++) {
        c.beginPath();
        c.ellipse(306 + k * 5, y - 14 + k * 3, 214 - k * 7, 48 + k * 4, -0.03 + k * 0.03, 0.3, 6.9);
        c.stroke();
      }
    });
  });

const bell = () =>
  tex(512, 512, (c) => {
    const rnd = (n: number) => (((Math.sin(n * 91.7) * 43758.5) % 1) + 1) % 1;
    let n = 0;
    // a child's or a tired hand: every line is gone over again, and never in the same place
    const shaky = (pts: number[], w: number) => {
      for (let k = 0; k < 3; k++) {
        c.globalAlpha = 0.5 + rnd(n++) * 0.3;
        c.lineWidth = w * (0.7 + rnd(n++) * 0.5);
        c.strokeStyle = 'rgb(38,72,168)';
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const x = pts[i] + (rnd(n++) - 0.5) * 11;
          const y = pts[i + 1] + (rnd(n++) - 0.5) * 11;
          if (i) c.quadraticCurveTo(pts[i - 2] + (rnd(n++) - 0.5) * 9, pts[i - 1] + (rnd(n++) - 0.5) * 9, (pts[i - 2] + x) / 2, (pts[i - 1] + y) / 2);
          else c.moveTo(x, y);
        }
        c.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
        c.stroke();
      }
    };
    shaky([132, 366, 160, 340, 172, 290, 178, 232, 196, 188, 228, 164, 262, 158, 296, 168, 322, 196, 334, 244, 342, 300, 356, 338, 384, 360], 8);
    shaky([128, 368, 190, 380, 256, 384, 320, 378, 388, 362], 8);
    shaky([240, 388, 238, 412, 256, 424, 274, 412, 272, 388], 7);
    shaky([246, 156, 238, 128, 256, 112, 276, 126, 270, 156], 7);
    // a bow
    shaky([250, 120, 206, 86, 184, 112, 212, 132, 250, 122, 300, 84, 324, 108, 300, 132, 258, 122], 6);
    shaky([248, 126, 222, 168, 214, 196], 6);
    shaky([264, 126, 288, 172, 300, 194], 6);
    // struck out, again and again
    for (let k = 0; k < 4; k++) shaky([84 + k * 12, 430 - k * 22, 190, 318 - k * 10, 300, 196 - k * 6, 430 - k * 14, 74 + k * 20], 11);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 6200; k++) c.fillRect((k * 131.7) % 512, (k * 77.31) % 512, 1.9, 1.9);
    c.globalCompositeOperation = 'source-over';
  });

const count = () =>
  tex(512, 724, (c) => {
    paper(c, 512, 724, '#f6f1e2');
    text(c, 'Ertangi tushlik', 256, 82, '56px Oranienbaum, Georgia, serif', '#1b2d55');
    ['9-A: 29 kishi', '10-A: 25 kishi', '11-A: 24 kishi', '11-B: 27 kishi'].forEach((l, i) => text(c, l, 70, 190 + i * 108, '50px "Bad Script", cursive', '#2a2f3a', 'left'));
    const y = 190 + 3 * 108;
    rule(c, [172, y - 10, 236, y - 24], '#a5281c', 5);
    text(c, '26', 384, y + 84, '86px "Bad Script", cursive', '#a5281c');
    rule(c, [236, y + 8, 290, y + 56, 330, y + 62], '#a5281c', 4);
  });

const marker = () =>
  tex(512, 160, (c) => {
    c.clearRect(0, 0, 512, 160);
    c.save();
    c.translate(256, 92);
    c.rotate(-0.035);
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.font = '86px "Bad Script", cursive';
    c.textAlign = 'center';
    c.strokeText('26-may yo\u2018q', 0, 20);
    text(c, '26-may yo\u2018q', 0, 20, '86px "Bad Script", cursive', INK);
    c.restore();
  });

const label = () =>
  tex(160, 80, (c) => {
    paper(c, 160, 80, '#f1ecdd');
    text(c, 'D.K.', 80, 56, '52px "Bad Script", cursive', INK);
  });

const ringing = () =>
  tex(256, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#1d4a5e');
    g.addColorStop(1, '#0b1a26');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 512);
    c.fillStyle = '#3f8f7c';
    c.beginPath();
    c.arc(128, 168, 56, 0, 7);
    c.fill();
    text(c, 'S', 128, 192, '700 68px Arial, sans-serif', '#eafff6');
    text(c, 'Sardor', 128, 288, '700 46px Arial, sans-serif', '#ffffff');
    text(c, 'qo\u2018ng\u2018iroq qilyapti', 128, 326, '24px Arial, sans-serif', '#bcd6da');
    for (const [x, col] of [[70, '#c8402f'], [186, '#38a35a']] as const) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, 432, 32, 0, 7);
      c.fill();
    }
  });

/** A round or a flat falling-off of light. */
const falloff = (colour: string, wide: boolean) =>
  tex(256, 256, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 256);
    if (!wide) {
      const g = c.createRadialGradient(128, 128, 4, 128, 128, 126);
      g.addColorStop(0, colour);
      g.addColorStop(1, '#000');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
      return;
    }
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, colour);
    g.addColorStop(0.25, '#1a0f05');
    g.addColorStop(1, '#000');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.globalCompositeOperation = 'multiply';
    const s = c.createLinearGradient(0, 0, 256, 0);
    s.addColorStop(0, '#000');
    s.addColorStop(0.2, '#fff');
    s.addColorStop(0.8, '#fff');
    s.addColorStop(1, '#000');
    c.fillStyle = s;
    c.fillRect(0, 0, 256, 256);
    c.globalCompositeOperation = 'source-over';
  });

/** The end of a scarf caught in a door: gathered at the top, loose below. */
function scarf() {
  const g = new THREE.PlaneGeometry(0.15, 0.36, 18, 20);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const d = (0.18 - p.getY(i)) / 0.36;
    const u = p.getX(i) / 0.15;
    const w = 0.28 + 0.72 * Math.min(1, d * 1.7);
    p.setXYZ(i, u * 0.15 * w + Math.sin(d * 5) * 0.008, p.getY(i) - Math.abs(u) * 0.05 * d, Math.sin(u * 19) * 0.013 * (1.15 - d * 0.4) + 0.03 * Math.sin(d * 2.6));
  }
  g.computeVertexNormals();
  const cloth = tex(256, 512, (c) => {
    c.fillStyle = '#2a5cae';
    c.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 3) {
      c.fillStyle = `rgba(12,30,74,${0.1 + ((y * 7) % 5) * 0.03})`;
      c.fillRect(0, y, 256, 1);
    }
    c.fillStyle = '#d9b25c';
    c.fillRect(0, 462, 256, 7);
    c.fillRect(0, 478, 256, 3);
    for (let x = 0; x < 256; x += 32) {
      c.beginPath();
      c.ellipse(x + 16, 420, 6, 14, 0, 0, 7);
      c.fill();
    }
  });
  return new THREE.Mesh(g, std({ map: cloth, side: THREE.DoubleSide, roughness: 0.75 }));
}

export class Traces {
  readonly group = new THREE.Group();
  /** Photographs taken in this run, by trace. */
  found: Record<string, string> = {};
  /** The player has had one of them before the camera in this loop. */
  noticed = false;
  private here: Trace[] = [];
  private last = '';
  private hintT = 12;
  private locker = new THREE.Group();
  private screen: THREE.Mesh;
  private phoneGlow = new THREE.Group();
  private phoneT = 0;
  private door = new THREE.Group();
  private tray = new THREE.Group();
  private pulled = 0;
  private window: THREE.Mesh;
  private windowT = 0;
  private list: Trace[];

  constructor() {
    const add = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0) => {
      o.position.set(x, y, z);
      o.rotation.y = ry;
      o.visible = false;
      this.group.add(o);
      return o;
    };
    const shown = (o: THREE.Object3D) => (_: MaktabGame, on: boolean) => void (o.visible = on);

    // ---- a picture of the class in the drawer of the desk in 204
    const wood = std({ color: 0xd9d6cc, roughness: 0.6 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), m);
    const inner = std({ color: 0xb9a888, roughness: 0.8 });
    this.tray.add(
      bar(0.022, 0.2, 0.39, 0, 0, 0, wood),
      bar(0.018, 0.014, 0.11, -0.02, 0.01, 0, std({ color: 0x9aa1a7, roughness: 0.35, metalness: 0.8 })),
      bar(0.3, 0.008, 0.36, 0.16, -0.075, 0, inner),
      bar(0.3, 0.12, 0.01, 0.16, -0.02, 0.18, inner),
      bar(0.3, 0.12, 0.01, 0.16, -0.02, -0.18, inner),
      bar(0.01, 0.19, 0.38, 0.28, 0, 0, inner),
    );
    const print = plane(0.27, 0.189, std({ map: makeClassPhoto('blur'), roughness: 0.45 }));
    print.rotation.set(-Math.PI / 2, 0, -Math.PI / 2 + 0.14);
    print.position.set(0.145, -0.066, 0.005);
    this.tray.add(print);
    add(this.tray, 7.153, F2 + 0.6, 6.44);

    // ---- her locker, not quite shut
    const tag = plane(0.085, 0.042, flat(label()));
    tag.position.set(0.135, 0.56, 0.046);
    this.locker.add(tag);
    add(this.locker, 0, 0, 0);
    const end = scarf();
    add(end, 20.505, F2 + 0.47, 1.085, Math.PI);

    // ---- a telephone on top of the lockers
    const phone = new THREE.Group();
    this.screen = plane(0.07, 0.143, std({ color: 0x050607, emissive: 0xffffff, emissiveMap: ringing(), emissiveIntensity: 0, roughness: 0.2 }));
    this.screen.position.z = 0.0052;
    phone.add(new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.158, 0.009), std({ color: 0x15181d, roughness: 0.4 })), this.screen);
    phone.rotation.order = 'YXZ';
    add(phone, -24.45, F2 + 1.852 + 0.078, 1.1, Math.PI);
    const box = new THREE.Group();
    const card = std({ color: 0x8d6f4c, roughness: 0.95 });
    box.add(bar(0.36, 0.2, 0.26, 0.05, 0.1, 0, card), bar(0.05, 0.002, 0.262, 0.05, 0.201, 0, std({ color: 0xc4ad84, roughness: 0.5 })));
    add(box, -24.45, F2 + 1.852, 1.262, 0.05);
    phone.rotation.x = -0.2;
    const halo = glow(falloff('#9fd4e4', false), 0.55);
    const wall = plane(1.5, 1.3, halo);
    wall.position.set(-24.45, F2 + 2.2, 1.492);
    wall.rotation.y = Math.PI;
    const above = plane(2.2, 1.5, halo);
    above.position.set(-24.45, F2 + 3.225, 0.95);
    above.rotation.x = Math.PI / 2;
    this.phoneGlow.add(wall, above);
    add(this.phoneGlow, 0, 0, 0);

    // ---- light and a tune under a locked door
    const warm = falloff('#ffca7a', true);
    const slit = plane(1.02, 0.016, std({ color: 0, emissive: 0xffc06a, emissiveIntensity: 1.5 }));
    slit.position.set(0, 0.011, 0.006);
    const spill = plane(1.3, 0.75, glow(warm, 0.5));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.006, 0.375);
    this.door.add(slit, spill);
    add(this.door, 0, F2, 0);

    // ---- small writing in the corner of the board of 204
    const word = plane(0.34, 0.106, flat(marker()));
    add(word, 6.17, F2 + 1.02, 3.72, Math.PI / 2);

    // ---- a ticket in a book of the last shelf
    const book = new THREE.Group();
    const ticketPlane = plane(0.076, 0.162, std({ map: ticket(), roughness: 0.8, side: THREE.DoubleSide }));
    ticketPlane.position.set(0.018, 0.213, -0.0005);
    ticketPlane.rotation.z = -0.07;
    const cover = tex(256, 384, (c) => {
      c.fillStyle = '#5d2320';
      c.fillRect(0, 0, 256, 384);
      c.strokeStyle = '#c9a45a';
      c.lineWidth = 5;
      c.strokeRect(20, 20, 216, 344);
      text(c, 'O\u2018tkan', 128, 160, '52px Oranienbaum, Georgia, serif', '#d9b668');
      text(c, 'kunlar', 128, 218, '52px Oranienbaum, Georgia, serif', '#d9b668');
    });
    const front = plane(0.135, 0.195, std({ map: cover, roughness: 0.7 }));
    front.position.set(0, 0.0975, 0.0125);
    book.add(bar(0.13, 0.188, 0.02, 0, 0.0965, 0, std({ color: 0xe6dcc2, roughness: 0.9 })), bar(0.135, 0.195, 0.0025, 0, 0.0975, -0.0112, std({ color: 0x5d2320, roughness: 0.7 })), front, ticketPlane);
    add(book, -64.262, F2 + 0.864, -17.35, -Math.PI / 2);

    // ---- the programme, on a small table in the wings of the stage
    const table = new THREE.Group();
    const top = std({ color: 0x7a5534, roughness: 0.6 });
    const steel = std({ color: 0x23272c, roughness: 0.5, metalness: 0.5 });
    table.add(bar(0.62, 0.025, 0.46, 0, 0.66, 0, top), bar(0.58, 0.05, 0.42, 0, 0.62, 0, top));
    for (const x of [-0.27, 0.27]) for (const z of [-0.19, 0.19]) table.add(bar(0.028, 0.6, 0.028, x, 0.3, z, steel));
    const sheet = plane(0.21, 0.297, std({ map: program(), roughness: 0.9 }));
    sheet.rotation.set(-Math.PI / 2, 0, 0.12);
    sheet.position.set(-0.08, 0.6745, 0.02);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0042, 0.14, 12).rotateZ(Math.PI / 2), std({ color: 0x21409a, roughness: 0.35 }));
    pen.position.set(0.12, 0.6785, 0.05);
    pen.rotation.y = 0.9;
    table.add(sheet, pen);
    add(table, -65.22, F2, 7.95, Math.PI);

    // ---- a bell drawn on the wall under the rear stairs
    const drawn = plane(0.3, 0.3, flat(bell()));
    add(drawn, -41.75, F1 + 1.02, -34.693);

    // ---- how many will eat tomorrow: a list on the kitchen side of the counter
    const list = plane(0.21, 0.297, std({ map: count(), roughness: 0.9, side: THREE.DoubleSide }));
    add(list, -51.4, F1 + 0.66, -29.806, Math.PI);

    // ---- somebody at the window of 202
    this.window = plane(2.3, 1.86, std({ color: 0, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, opacity: 0 }));
    add(this.window, -14.61, F2 + 1.85, 7.372);

    this.list = [
      {
        id: 'clue_photo', room: 'K', at: new THREE.Vector3(6.97, F2 + 0.54, 6.44), size: 0.4, reach: 1.9, from: [6.1, 4.7, 7.5, 7.2, F2, F2 + 0.5],
        show: (_, on) => {
          this.tray.visible = on;
          this.pulled = 0;
          this.tray.position.x = 7.153 - 0.035;
        },
        open: (g) => {
          this.pulled = 0.001;
          g.audio.play('drawer', { vol: 0.5 });
          return 0.75;
        },
        tick: (_, dt) => {
          if (!this.pulled) return;
          this.pulled = Math.min(1, this.pulled + dt / 0.6);
          this.tray.position.x = 7.118 - 0.27 * (1 - (1 - this.pulled) ** 2);
        },
      },
      {
        id: 'clue_locker', room: 'K', at: new THREE.Vector3(20.6, F2 + 0.58, 1.06), size: 0.62, reach: 2.3, from: [19, -1.5, 22.4, 1.5, F2, F2 + 0.5],
        show: (g, on) => {
          end.visible = this.locker.visible = on;
          if (!on) return g.things.setLocker(g, null);
          const hinge = g.things.setLocker(g, LOCKER)!;
          hinge.decompose(this.locker.position, this.locker.quaternion, this.locker.scale);
          this.locker.scale.setScalar(1);
        },
      },
      {
        id: 'clue_music', room: 'K', at: new THREE.Vector3(), size: 1.25, reach: 2.6, from: [0, 0, 0, 0, F2, F2 + 0.5],
        show: (g, on) => {
          this.door.visible = on;
          if (!on) return sound(g, 'musicbox', 0);
          const [x, side] = DOORS[Math.floor(Math.random() * DOORS.length)];
          this.door.position.set(x, F2, side * 1.5);
          this.door.rotation.y = side > 0 ? Math.PI : 0;
          const t = this.list[2];
          t.at.set(x, F2 + 0.22, side * 1.5);
          t.from = [x - 1.6, -1.5, x + 1.6, 1.5, F2, F2 + 0.5];
        },
        tick: (g) => sound(g, 'musicbox', g.loopArea ? near(g, { x: this.door.position.x, z: this.door.position.z }, 3.1) * 0.9 : 0),
      },
      {
        id: 'clue_chalk', room: 'K', at: new THREE.Vector3(6.17, F2 + 1.02, 3.72), size: 0.52, reach: 2.2, from: [6.1, 1.7, 8.7, 5, F2, F2 + 0.5], show: shown(word),
      },
      {
        id: 'clue_phone', room: 'K', at: new THREE.Vector3(-24.45, F2 + 1.93, 1.1), size: 0.32, reach: 3.1, from: [-26.4, -1.5, -22.4, 1.5, F2, F2 + 0.5],
        show: (_, on) => {
          phone.visible = box.visible = this.phoneGlow.visible = on;
          this.phoneT = 0;
        },
        tick: (_, dt) => {
          this.phoneT += dt;
          const t = this.phoneT % PHONE_EVERY;
          const k = Math.min(1, t / 0.12, Math.max(0, (1.7 - t) / 0.3));
          (this.screen.material as THREE.MeshStandardMaterial).emissiveIntensity = k * 0.9;
          halo.emissiveIntensity = Math.max(0, k) * 0.3;
        },
        // the picture waits until the screen is lit
        open: () => {
          const t = this.phoneT % PHONE_EVERY;
          if (t > 0.2 && t < 1.2) return 0;
          this.phoneT = 0;
          return 0.35;
        },
      },
      {
        id: 'clue_ticket', room: 'L', at: new THREE.Vector3(-64.27, F2 + 1.02, -17.35), size: 0.36, reach: 1.9, from: [-65.6, -19, -64.3, -15.6, F2, F2 + 0.5], show: shown(book),
      },
      {
        id: 'clue_program', room: 'Z', at: new THREE.Vector3(-65.14, F2 + 0.675, 7.93), size: 0.42, reach: 1.9, from: [-65.8, 5.8, -62.8, 8.7, F2, F2 + 1.4],
        show: (g, on) => {
          table.visible = on;
          const at = g.school.walker.blockers.indexOf(this.tableBox);
          if (on && at < 0) g.school.walker.blockers.push(this.tableBox);
          if (!on && at >= 0) g.school.walker.blockers.splice(at, 1);
        },
      },
      {
        id: 'clue_bell', room: 'O', at: new THREE.Vector3(-41.75, F1 + 1.02, -34.69), size: 0.46, reach: 2.6, from: [-44, -34.7, -40.3, -32, F1, F1 + 0.4], show: shown(drawn),
      },
      {
        id: 'clue_count', room: 'O', at: new THREE.Vector3(-51.4, F1 + 0.66, -29.81), size: 0.42, reach: 2.1, from: [-54, -33, -49, -29.8, F1, F1 + 0.5], show: shown(list),
      },
      {
        id: 'clue_window', room: 'H', at: new THREE.Vector3(-14.7, F2 + 1.9, 7.37), size: 2.6, reach: 40, from: [-14, 13.6, -7.4, 20.5, -1, 1.5],
        show: (_, on) => {
          this.window.visible = on;
          this.windowT = 0;
          this.lightWindow(0);
        },
        seen: () => this.windowT > 0.12,
        tick: (g, dt) => this.watchWindow(g, dt),
        open: () => {
          this.windowT = Math.max(this.windowT, 0.6);
          return 0;
        },
      },
    ];
  }

  private tableBox: Blocker = [-65.55, 7.7, -64.9, 8.2, F2, F2 + 0.7];

  /** Her shadow against the lamp of 202, taken once from the girl herself. */
  shadow(renderer: THREE.WebGLRenderer, girl: THREE.Object3D): void {
    const scene = new THREE.Scene();
    const back = plane(2.3, 1.86, new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: tex(460, 372, (c) => {
        c.fillStyle = '#5a3a1a';
        c.fillRect(0, 0, 460, 372);
        const g = c.createRadialGradient(270, 150, 10, 240, 190, 320);
        g.addColorStop(0, '#ffdf9e');
        g.addColorStop(0.35, '#d99a4e');
        g.addColorStop(1, '#3a2412');
        c.fillStyle = g;
        c.fillRect(0, 0, 460, 372);
        // thin curtains drawn to the sides
        for (let i = 0; i < 26; i++) {
          const x = i < 13 ? i * 6.5 : 460 - (i - 12) * 6.5;
          c.fillStyle = i % 2 ? 'rgba(40,22,10,0.5)' : 'rgba(255,214,150,0.16)';
          c.fillRect(x, 0, 4, 372);
        }
      }),
    }));
    back.position.set(0, 1.05, -0.6);
    const home = girl.parent;
    const at = girl.position.clone();
    const dark = new THREE.MeshBasicMaterial({ color: 0x0a0a10, toneMapped: false });
    const old = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    girl.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      old.set(m, m.material);
      m.material = dark;
    });
    girl.position.set(-0.3, 0, 0);
    scene.add(back, girl);
    const cam = new THREE.OrthographicCamera(-1.15, 1.15, 1.98, 0.12, 0.1, 5);
    cam.position.z = 3;
    const target = new THREE.WebGLRenderTarget(460, 372, { type: THREE.HalfFloatType, samples: 4 });
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    old.forEach((m, o) => (o.material = m));
    girl.position.copy(at);
    home?.add(girl);
    const m = this.window.material as THREE.MeshStandardMaterial;
    m.emissiveMap = target.texture;
    m.needsUpdate = true;
  }

  private lightWindow(k: number) {
    const m = this.window.material as THREE.MeshStandardMaterial;
    m.emissiveIntensity = k * 0.9;
    m.opacity = k;
  }

  /** The lamp goes on only while you stand by the flagpoles and look up there, and not for long. */
  private watchWindow(g: MaktabGame, dt: number) {
    const t = this.list[9];
    if (this.windowT > 0) {
      this.windowT = Math.max(0, this.windowT - dt);
      if (!this.windowT) this.windowT = -7;
    } else if (this.windowT < 0) this.windowT = Math.min(0, this.windowT + dt);
    else if (inside(t.from, g.pos) && aim(g, t.at) < 0.42) this.windowT = 3.3;
    const w = this.windowT;
    // an old lamp: it flutters before it burns
    this.lightWindow(w <= 0 ? 0 : w > 3.2 ? 0.5 : w > 3.08 ? 0.1 : Math.min(1, w / 0.1));
  }

  /** Lay out what has not been found yet: only on a night when nothing has changed. */
  place(g: MaktabGame, route: Route, plain: boolean): void {
    for (const t of this.here) t.show(g, false);
    this.here = [];
    this.noticed = false;
    if (!plain) return;
    const open = this.list.filter((t) => !(t.id in this.found));
    this.here = open.filter((t) => route !== 'K' && t.room === route);
    const row = open.filter((t) => t.room === 'K');
    const other = row.filter((t) => t.id !== this.last);
    const from = other.length ? other : row;
    const one = from[Math.floor(Math.random() * from.length)];
    if (one) {
      this.last = one.id;
      this.here.push(one);
    }
    for (const t of this.here) t.show(g, true);
  }

  /** Tests and pictures: exactly this one. */
  only(g: MaktabGame, id: string | null): void {
    for (const t of this.here) t.show(g, false);
    this.here = this.list.filter((t) => t.id === id);
    for (const t of this.here) t.show(g, true);
  }

  get shown(): string[] {
    return this.here.map((t) => t.id);
  }

  get all(): readonly Trace[] {
    return this.list;
  }

  /** The trace that is before the camera right now. */
  update(g: MaktabGame, dt: number): Trace | null {
    let best: Trace | null = null;
    for (const t of this.here) {
      t.tick?.(g, dt);
      if (t.id in this.found || !inside(t.from, g.pos)) continue;
      const d = Math.hypot(t.at.x - g.pos.x, t.at.z - g.pos.z);
      if (d > t.reach || aim(g, t.at) > Math.max(0.3, Math.atan2(t.size * 0.5, d) + 0.08) || !(t.seen?.() ?? true)) continue;
      best = t;
    }
    if (best) this.noticed = true;
    this.hint(g, dt);
    return best;
  }

  /** Late in the night a few notes of her tune are heard near one that is still waiting; not where it is. */
  private hint(g: MaktabGame, dt: number) {
    if (g.count <= 12 || g.talking) return;
    this.hintT -= dt;
    if (this.hintT > 0) return;
    this.hintT = 2;
    const t = this.here.find((q) => q.id !== 'clue_music' && !(q.id in this.found) && Math.abs(q.at.y - g.pos.y - 1) < 2.2 && q.at.distanceTo(g.pos) < 6);
    if (!t) return;
    this.hintT = 20;
    g.audio.play('musicbox', { vol: 0.13, duration: 1.3, lowpass: 1500 });
  }
}

const inside = (b: Blocker, p: THREE.Vector3) => p.x > b[0] && p.x < b[2] && p.z > b[1] && p.z < b[3] && p.y > b[4] - 0.1 && p.y < b[5];
const dir = new THREE.Vector3();
const to = new THREE.Vector3();
/** Angle between the middle of the view and a place. */
const aim = (g: MaktabGame, at: THREE.Vector3) => g.camera.getWorldDirection(dir).angleTo(to.copy(at).sub(g.camera.position));
