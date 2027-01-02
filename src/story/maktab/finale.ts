import * as THREE from 'three';
import { createSharedMaterials } from '../navbatchi/corridorModule';
import { buildHomeRoom } from '../navbatchi/homeRoom';
import { BY_COUNT, type Line } from '../navbatchi/story';
import { F2 } from './levels';

/** The door of 202, in the wall on the south side of the corridor (its middle, on the corridor face). */
export const DOOR_202 = { x: -21.78, z: 1.6 };
/** Where your bag waits inside 202, and the lamp somebody left on over it. */
export const BAG_AT = new THREE.Vector3(-20.55, F2, 3.35);
/** The bedroom is far away from the school, in the same scene. */
export const HOME_AT = new THREE.Vector3(200, 0, 0);

/** On the last walk: the light is on in your room. */
export const FINAL_THOUGHT: Line = (BY_COUNT[8] as Line[])[0];
/** With most of her traces found: the photographs are still on the phone in the morning. */
export const FULL_THOUGHT: Line = { who: 'me', via: 'thought', text: "Uning izlari ham telefonimda qolibdi... Demak, bu tush emas." };
/** With few of them found: something is missing, and you can't say what. */
export const THIN_THOUGHT: Line = { who: 'me', via: 'thought', text: "Kechasi nimanidir suratga olgandim... Nimani? Esimda yo'q." };

/** Warm light from the lamp in 202, falling under the door onto the corridor floor. */
export function doorSpill(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,208,140,0.75)');
  g.addColorStop(1, 'rgba(255,208,140,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 64);
  // the light thins out at the two ends of the gap
  const side = x.createLinearGradient(0, 0, 128, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.18, 'rgba(0,0,0,0)');
  side.addColorStop(0.82, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = side;
  x.fillRect(0, 0, 128, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 0.7).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  m.position.set(DOOR_202.x, F2 + 0.008, DOOR_202.z - 0.42);
  m.renderOrder = 2;
  return m;
}

/** The two notes from your bag, as you photograph them: her teacher's and hers. */
export function notesPicture(): string {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 960;
  const x = c.getContext('2d')!;
  // a wooden desk top under a lamp
  const desk = x.createRadialGradient(360, 380, 60, 360, 480, 700);
  desk.addColorStop(0, '#8a6038');
  desk.addColorStop(1, '#2a1a0e');
  x.fillStyle = desk;
  x.fillRect(0, 0, 720, 960);
  x.globalAlpha = 0.12;
  for (let i = 0; i < 60; i++) {
    x.strokeStyle = i % 2 ? '#1a0f06' : '#b07c48';
    x.lineWidth = 1 + (i % 3);
    x.beginPath();
    const y = i * 17 + ((i * 37) % 11);
    x.moveTo(0, y);
    x.bezierCurveTo(240, y + 8, 480, y - 6, 720, y + 4);
    x.stroke();
  }
  x.globalAlpha = 1;
  const paper = (cx: number, cy: number, w: number, h: number, a: number, tint: string, draw: () => void) => {
    x.save();
    x.translate(cx, cy);
    x.rotate(a);
    x.shadowColor = 'rgba(0,0,0,0.55)';
    x.shadowBlur = 24;
    x.shadowOffsetY = 10;
    x.fillStyle = tint;
    x.fillRect(-w / 2, -h / 2, w, h);
    x.shadowColor = 'transparent';
    draw();
    x.restore();
  };
  // the teacher's note, on a sheet torn from a school pad
  paper(350, 330, 520, 380, -0.06, '#f1ecdf', () => {
    x.strokeStyle = 'rgba(70,110,170,0.28)';
    x.lineWidth = 2;
    for (let y = -130; y < 190; y += 42) {
      x.beginPath();
      x.moveTo(-250, y);
      x.lineTo(250, y);
      x.stroke();
    }
    x.fillStyle = '#20315e';
    x.font = '46px "Bad Script", cursive';
    x.fillText('Ertaga oxirgi', -215, -86);
    x.fillText("qo'ng'iroqni", -215, -40);
    x.fillText('sen chalasan!', -215, 6);
    x.font = '38px "Bad Script", cursive';
    x.fillText('Gulnora opa', 20, 110);
  });
  // a red graduate's ribbon across the corner
  x.save();
  x.translate(560, 560);
  x.rotate(0.7);
  x.fillStyle = '#a3141c';
  x.fillRect(-300, -34, 600, 68);
  x.fillStyle = '#e8c36a';
  x.font = 'bold 34px Georgia, serif';
  x.fillText('BITIRUVCHI', -110, 12);
  x.restore();
  // hers: a small square, folded twice, in a girl's round hand
  paper(330, 720, 380, 250, 0.08, '#f7f3ea', () => {
    x.strokeStyle = 'rgba(0,0,0,0.08)';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -125);
    x.lineTo(0, 125);
    x.moveTo(-190, 0);
    x.lineTo(190, 0);
    x.stroke();
    x.fillStyle = '#1d3f8f';
    x.font = '50px "Bad Script", cursive';
    x.fillText('Iltimos,', -150, -14);
    x.fillText('chalma.', -70, 48);
  });
  return c.toDataURL('image/jpeg', 0.86);
}

export interface Home {
  group: THREE.Group;
  phone: THREE.MeshBasicMaterial;
}

/** Your bedroom on the morning of 25 May, built the first time it is needed. */
export function buildHome(): Home {
  const h = buildHomeRoom(createSharedMaterials());
  h.group.position.copy(HOME_AT);
  // the morning comes in through the curtains: the school's night lighting doesn't reach here
  h.group.add(new THREE.HemisphereLight(0xfff2dc, 0x7a6a58, 0.9));
  h.group.visible = false;
  return { group: h.group, phone: h.phone };
}
