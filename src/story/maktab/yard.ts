import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SchoolShell } from '../../engine/schoolShell';
import { loadCats, type Cat } from './cat';
import { balloonGeo } from './hall';
import { F1 } from './levels';
import { CANOPY, type NightLight } from './night';
import { canvasTex, std } from './paint';
import type { Blocker, Walker } from './walker';

const FACE = 'Oranienbaum, Georgia, serif';
/** Paving of the yard. */
const G = 0.06;
/** The stage for tomorrow: it faces the porch. */
const STAGE = { x0: -3, x1: 3, z0: 19.4, z1: 22.6, h: 0.62 };
export const BENCH = { x: -11.4, z: 17.2 };
export const SPRINKLER = { x: -11, z: 27.8 };
const LEAVES = 150;
const DROPS = 460;

const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((k) => (k.index ? k.toNonIndexed() : k)))!;
const rnd = (n: number) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1;
const UP = new THREE.Vector3(0, 1, 0);

function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, n = 8) {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Square stage truss along +y, 29 cm wide. */
function truss(len: number) {
  const w = 0.13;
  const g: THREE.BufferGeometry[] = [];
  const c = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (const [x, z] of c) g.push(new THREE.CylinderGeometry(0.022, 0.022, len, 10).translate(x, len / 2, z));
  const n = Math.round(len / 0.42);
  for (let i = 0; i < n; i++)
    for (let s = 0; s < 4; s++) {
      const [a, b] = [c[s], c[(s + 1) % 4]];
      const up = (i + s) % 2;
      g.push(rod(new THREE.Vector3(a[0], ((i + up) * len) / n, a[1]), new THREE.Vector3(b[0], ((i + 1 - up) * len) / n, b[1]), 0.009, 6));
    }
  return merge(g);
}

/** Front of a speaker: punched steel, and behind it the cones, faintly. */
const grilleFace = (bass: boolean) =>
  canvasTex(bass ? 456 : 352, bass ? 516 : 608, (c) => {
    const [w, h] = bass ? [456, 516] : [352, 608];
    c.fillStyle = '#17181a';
    c.fillRect(0, 0, w, h);
    const cone = (x: number, y: number, r: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      for (const [at, tone] of [[0, '#4a4c50'], [0.28, '#333539'], [0.31, '#151618'], [0.8, '#35373b'], [0.86, '#1b1c1e'], [0.97, '#484a4e'], [1, '#17181a']] as const) g.addColorStop(at, tone);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    };
    if (bass) cone(228, 258, 212);
    else {
      cone(176, 400, 160);
      const g = c.createRadialGradient(176, 140, 4, 176, 140, 150);
      g.addColorStop(0, '#060607');
      g.addColorStop(1, '#3a3c40');
      c.fillStyle = g;
      c.fillRect(56, 50, 240, 176);
    }
    // the holes stand in a honeycomb; the steel between them catches the light
    for (let j = 0, y = 4; y < h; j++, y += 7)
      for (let x = j % 2 ? 8 : 4; x < w; x += 8) {
        c.fillStyle = 'rgba(122,126,132,0.5)';
        c.fillRect(x - 4, y - 3.5, 8, 1.6);
        c.fillRect(x - 4, y - 3.5, 1.7, 7);
      }
    // no maker's name, only a small plate
    c.fillStyle = '#8b9096';
    c.fillRect(w / 2 - 22, h - 26, 44, 9);
  });

/** Side of a wooden cable reel; one unit of the texture is a metre. */
const reelSide = () => {
  const t = canvasTex(512, 512, (c) => {
    c.fillStyle = '#a9854f';
    c.fillRect(0, 0, 512, 512);
    for (let b = 0; b < 8; b++) {
      c.fillStyle = `rgba(${b % 2 ? '120,84,40' : '214,178,118'},${0.1 + rnd(b) * 0.16})`;
      c.fillRect(0, b * 64, 512, 64);
      for (let i = 0; i < 22; i++) {
        c.fillStyle = `rgba(84,54,22,${0.05 + rnd(b * 40 + i) * 0.13})`;
        c.fillRect(0, b * 64 + rnd(b * 31 + i + 7) * 62, 512, 1 + rnd(i + b) * 2);
      }
      c.fillStyle = 'rgba(38,22,8,0.75)';
      c.fillRect(0, b * 64, 512, 2.5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.7, 1.7);
  return t;
};

const banner = () =>
  canvasTex(1536, 640, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, '#173f86');
    g.addColorStop(1, '#0f2a5e');
    c.fillStyle = g;
    c.fillRect(0, 0, 1536, 640);
    c.strokeStyle = '#d9b45e';
    c.lineWidth = 6;
    c.strokeRect(28, 28, 1480, 584);
    c.lineWidth = 2;
    c.strokeRect(42, 42, 1452, 556);
    c.textAlign = 'center';
    c.fillStyle = '#f5ecd2';
    c.font = `150px ${FACE}`;
    c.fillText("Oxirgi qo'ng'iroq", 768, 330);
    c.fillStyle = '#d9b45e';
    c.font = `62px ${FACE}`;
    c.fillText('Yaxshi yo\u2018l, bitiruvchilar!'.replace('\u2018', "'"), 768, 456);
    c.beginPath();
    c.moveTo(500, 156);
    c.lineTo(1036, 156);
    c.stroke();
  });

const plywood = () =>
  canvasTex(512, 256, (c) => {
    c.fillStyle = '#5a4532';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${i % 2 ? '30,20,12' : '140,110,80'},${0.05 + rnd(i) * 0.1})`;
      c.lineWidth = 1 + rnd(i + 0.3) * 3;
      const y = rnd(i + 0.6) * 256;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + rnd(i + 0.1) * 16 - 8, 340, y + rnd(i + 0.2) * 16 - 8, 512, y);
      c.stroke();
    }
    c.strokeStyle = 'rgba(10,8,6,.8)';
    c.lineWidth = 5;
    c.strokeRect(1, 1, 510, 254);
  });

const yellowLeaf = () =>
  canvasTex(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.fillStyle = '#d8a02a';
    c.beginPath();
    c.moveTo(32, 3);
    c.bezierCurveTo(58, 18, 56, 44, 32, 58);
    c.bezierCurveTo(8, 44, 6, 18, 32, 3);
    c.fill();
    c.strokeStyle = '#8e5d14';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(32, 6);
    c.lineTo(32, 63);
    for (const y of [20, 32, 44]) {
      c.moveTo(32, y + 6);
      c.lineTo(17, y - 4);
      c.moveTo(32, y + 6);
      c.lineTo(47, y - 4);
    }
    c.stroke();
  });

/** The front yard the night before the last bell: a stage half built, flags taken down, the gate locked. */
export class Yard {
  readonly group = new THREE.Group();
  /** Stars and moon; only for whoever is outside. */
  readonly sky = new THREE.Group();
  readonly half = new THREE.Group();
  readonly done = new THREE.Group();
  readonly pole = new THREE.Group();
  readonly leaves: THREE.InstancedMesh;
  readonly drops: THREE.Points;
  cats: [Cat, Cat] | null = null;
  private gate: THREE.Group[] = [];
  private lock: THREE.Mesh;
  private flags: THREE.Mesh[] = [];
  private flagT = 0;
  private benches: THREE.InstancedMesh[] = [];
  private tree: { mesh: THREE.InstancedMesh; i: number; was: THREE.Matrix4 }[] = [];
  private side: THREE.Group[] = [];
  private sideBox: Blocker = [-37.3, 1.74, -35.7, 1.86, F1, F1 + 2.3];

  constructor(shell: SchoolShell, scene: THREE.Scene, private walker: Walker, private night: NightLight, sideDoor: THREE.Group[]) {
    const { group } = this;
    const steel = std({ color: 0xa9afb3, roughness: 0.38, metalness: 0.35 });
    const black = std({ color: 0x1a1b1d, roughness: 0.62 });
    const iron = std({ color: 0x23272b, roughness: 0.5, metalness: 0.4 });
    const wood = std({ map: plywood(), roughness: 0.8 });
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      p.add(o);
      return o;
    };

    // ---- the frame of the stage, the same in both states
    const S = STAGE;
    const cz = (S.z0 + S.z1) / 2;
    const frame: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= 3; i++)
      for (let k = 0; k <= 2; k++) {
        const x = S.x0 + i * 2;
        const z = S.z0 + (k * (S.z1 - S.z0)) / 2;
        frame.push(new THREE.CylinderGeometry(0.024, 0.024, S.h, 10).translate(x, G + S.h / 2, z), new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14).translate(x, G + 0.006, z));
        if (i < 3) frame.push(box(x + 1, G + S.h - 0.075, z, 2, 0.05, 0.04), rod(new THREE.Vector3(x, G + 0.08, z), new THREE.Vector3(x + 2, G + S.h - 0.1, z), 0.012));
        if (k < 2) frame.push(box(x, G + S.h - 0.075, z + (S.z1 - S.z0) / 4, 0.04, 0.05, (S.z1 - S.z0) / 2));
      }
    // steps up to it
    for (let i = 0; i < 3; i++) frame.push(box(S.x0 - 0.75 + i * 0.25, G + 0.17 * (i + 1) - 0.02, cz, 0.26, 0.03, 1));
    for (const z of [cz - 0.48, cz + 0.48]) frame.push(rod(new THREE.Vector3(S.x0 - 0.86, G + 0.02, z), new THREE.Vector3(S.x0 - 0.02, G + S.h - 0.04, z), 0.02));
    add(group, merge(frame), steel);
    const panel = () => new THREE.BoxGeometry(1.985, 0.04, (S.z1 - S.z0) / 2 - 0.015);
    const lay = (n: number[]) => merge(n.map((i) => panel().translate(S.x0 + 1 + (i % 3) * 2, G + S.h - 0.03, S.z0 + 0.8 + Math.floor(i / 3) * 1.6)));
    walker.blockers.push([S.x0 - 0.9, S.z0 - 0.05, S.x1 + 0.05, S.z1 + 0.35, 0, 1.6]);

    // ---- half built: four boards laid, one mast up, the rest waits on the ground
    const { half, done } = this;
    add(half, lay([0, 1, 3, 4]), wood);
    const rest = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const b = add(rest, panel(), wood, 0.09 * i, 0.83, 0);
      b.rotation.set(0, 0, Math.PI / 2 - 0.2);
    }
    rest.position.set(S.x1 + 0.5, G, S.z0 + 0.95);
    half.add(rest);
    const mast = truss(3.6);
    add(half, mast, steel, S.x0 + 0.2, G, S.z1 + 0.2);
    // the second mast and the crossbar lie behind the frame
    for (const [x, y, z, a] of [[S.x1 + 0.2, 0.16, S.z1 + 0.9, 1.5], [S.x1 + 0.4, 0.16, S.z1 + 1.5, 1.62]]) {
      const m = add(half, mast, steel, x, G + y, z);
      m.rotation.set(0, a - Math.PI / 2, Math.PI / 2);
    }
    // stepladder
    const ladder: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      for (const x of [-0.24, 0.24]) ladder.push(rod(new THREE.Vector3(x * 1.15, 0, s * 0.5), new THREE.Vector3(x * 0.8, 1.86, s * 0.05), 0.018));
      for (let i = 1; i < 7; i++) if (s < 0 || i % 3 === 0) ladder.push(box(0, i * 0.27, s * (0.5 - i * 0.0655), 0.5 - i * 0.02, 0.022, s < 0 ? 0.08 : 0.02));
    }
    ladder.push(box(0, 1.87, 0, 0.42, 0.03, 0.2));
    const lad = add(half, merge(ladder), steel, S.x0 + 1.3, G + S.h - 0.01, S.z1 - 0.62);
    lad.rotation.y = 0.35;
    // cable drum, toolbox, the banner still rolled up
    const drum = new THREE.Group();
    const planks = std({ map: reelSide(), roughness: 0.85 });
    const disc = new THREE.Shape().absarc(0, 0, 0.24, 0, Math.PI * 2, false);
    disc.holes.push(new THREE.Path().absarc(0, 0, 0.032, 0, Math.PI * 2, true));
    const flange = new THREE.ExtrudeGeometry(disc, { depth: 0.024, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 40 });
    add(drum, merge([-0.142, 0.118].map((z) => flange.clone().translate(0, 0.24, z))), planks);
    const coil: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) coil.push(new THREE.TorusGeometry(0.168 + (i % 2) * 0.006, 0.0135, 8, 40).translate(0, 0.24, -0.1 + i * 0.025));
    // the loose end runs off over the paving
    coil.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.172, 0.24, 0.1], [0.19, 0.1, 0.102], [0.25, 0.014, 0.1], [0.42, 0.012, 0.05], [0.62, 0.012, 0.12], [0.74, 0.012, 0.3], [0.66, 0.012, 0.44]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 48, 0.012, 8));
    add(drum, merge(coil), black);
    add(drum, merge([new THREE.CylinderGeometry(0.02, 0.024, 0.09, 10).rotateX(Math.PI / 2).translate(0.66, 0.024, 0.48), ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => new THREE.CylinderGeometry(0.009, 0.009, 0.01, 6).rotateX(Math.PI / 2).translate(Math.cos(i * 1.571 + 0.5) * 0.11, 0.24 + Math.sin(i * 1.571 + 0.5) * 0.11, s * 0.147)))]), iron);
    drum.position.set(S.x0 - 0.5, G, S.z0 - 0.5);
    drum.rotation.y = 0.6;
    const roll = add(half, merge([new THREE.CylinderGeometry(0.1, 0.1, 3.3, 20).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(0.03, 0.03, 3.6, 12).rotateZ(Math.PI / 2)]), std({ color: 0x16397a, roughness: 0.7 }), S.x0 + 2.1, G + S.h + 0.09, S.z0 + 0.45);
    roll.rotation.y = 0.12;
    const tools = new THREE.Group();
    // a folded steel box with a pitched lid in two halves, clasps and a tube for a handle
    const end = new THREE.Shape([[-0.11, 0.135], [0.11, 0.135], [0.11, 0.15], [0.035, 0.205], [-0.035, 0.205], [-0.11, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)));
    const lid = new THREE.ExtrudeGeometry(end, { depth: 0.452, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }).rotateY(Math.PI / 2).translate(-0.226, 0, 0);
    add(tools, merge([new RoundedBoxGeometry(0.46, 0.128, 0.22, 2, 0.008).translate(0, 0.066, 0), lid]), std({ color: 0xa3231d, roughness: 0.38, metalness: 0.15 }));
    add(tools, merge([box(0, 0.1325, 0, 0.452, 0.006, 0.213), box(0, 0.206, 0, 0.45, 0.004, 0.006), new THREE.CylinderGeometry(0.0125, 0.0125, 0.22, 14).rotateZ(Math.PI / 2).translate(0, 0.262, 0)]), black);
    add(tools, merge([-1, 1].flatMap((s) => [
      box(s * 0.125, 0.236, 0, 0.022, 0.066, 0.006), new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12).rotateZ(Math.PI / 2).translate(s * 0.116, 0.262, 0),
      box(s * 0.13, 0.13, 0.1135, 0.034, 0.05, 0.006), box(s * 0.13, 0.143, 0.118, 0.024, 0.018, 0.007), box(s * 0.13, 0.13, -0.1135, 0.034, 0.05, 0.006),
      ...[-1, 1].map((z) => box(s * 0.222, 0.012, z * 0.102, 0.024, 0.024, 0.024)),
    ])), steel);
    tools.position.set(S.x0 + 0.5, G + S.h - 0.01, S.z0 + 0.4);
    tools.rotation.y = -0.4;
    half.add(drum, tools);
    // the speakers have come already: a top on a bass box
    const grille = [true, false].map((bass) => std({ map: grilleFace(bass), roughness: 0.55, metalness: 0.3 }));
    const cabinet = std({ color: 0x232426, roughness: 0.78 });
    for (const [p, y] of [[half, G], [done, G]] as const)
      for (const x of [S.x0 - 1.5, S.x1 + 1.5]) {
        const sp = new THREE.Group();
        // the top has a narrower back, like every stage speaker
        const plan = new THREE.Shape([[-0.2, -0.19], [0.2, -0.19], [0.2, 0.02], [0.13, 0.19], [-0.13, 0.19], [-0.2, 0.02]].map(([a, c]) => new THREE.Vector2(a, -c)));
        const top = new THREE.ExtrudeGeometry(plan, { depth: 0.66, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.656, 0);
        add(sp, merge([new RoundedBoxGeometry(0.52, 0.6, 0.52, 2, 0.012).translate(0, 0.34, 0), top]), cabinet);
        add(sp, new RoundedBoxGeometry(0.47, 0.53, 0.02, 2, 0.008).translate(0, 0.34, -0.262), black);
        add(sp, new RoundedBoxGeometry(0.365, 0.62, 0.02, 2, 0.008).translate(0, 0.985, -0.2), black);
        add(sp, new THREE.PlaneGeometry(0.455, 0.515).rotateY(Math.PI).translate(0, 0.34, -0.2728), grille[0]);
        add(sp, new THREE.PlaneGeometry(0.35, 0.605).rotateY(Math.PI).translate(0, 0.985, -0.2108), grille[1]);
        const fit: THREE.BufferGeometry[] = [];
        for (const s of [-1, 1]) {
          // steel corners, feet, and handles set into the sides
          for (const cy of [0.055, 0.625]) for (const c of [-1, 1]) fit.push(new RoundedBoxGeometry(0.05, 0.05, 0.05, 1, 0.01).translate(s * 0.241, cy, c * 0.241));
          for (const c of [-1, 1]) fit.push(new THREE.CylinderGeometry(0.026, 0.022, 0.04, 12).translate(s * 0.2, 0.02, c * 0.2));
          fit.push(box(s * 0.261, 0.4, 0, 0.006, 0.1, 0.17), rod(new THREE.Vector3(s * 0.276, 0.415, -0.06), new THREE.Vector3(s * 0.276, 0.415, 0.06), 0.009, 10));
          for (const c of [-1, 1]) fit.push(rod(new THREE.Vector3(s * 0.262, 0.415, c * 0.06), new THREE.Vector3(s * 0.276, 0.415, c * 0.06), 0.009, 8));
        }
        add(sp, merge(fit), iron);
        sp.position.set(x, y, S.z0 + 0.3);
        sp.rotation.y = x < 0 ? -0.2 : 0.2;
        p.add(sp);
      }
    for (const x of [S.x0 - 1.5, S.x1 + 1.5]) walker.blockers.push([x - 0.3, S.z0, x + 0.3, S.z0 + 0.6, 0, 1.4]);

    // ---- finished: nobody could have done it in one night
    add(done, lay([0, 1, 2, 3, 4, 5]), wood);
    const carpet = std({ color: 0x8c1a20, roughness: 0.95 });
    add(done, box(0, G + S.h - 0.004, cz, 5.9, 0.014, 3.1), carpet);
    add(done, box(0, G + S.h / 2, S.z0 - 0.03, 6, S.h - 0.02, 0.012), carpet);
    for (const x of [S.x0 + 0.2, S.x1 - 0.2]) add(done, mast, steel, x, G, S.z1 + 0.2);
    const bar = add(done, truss(5.9), steel, S.x0 + 0.05, G + 3.6, S.z1 + 0.2);
    bar.rotation.z = -Math.PI / 2;
    const cloth = add(done, new THREE.PlaneGeometry(5.1, 2.12), std({ map: banner(), roughness: 0.8 }), 0, G + 2.3, S.z1 + 0.03);
    cloth.rotation.y = Math.PI;
    const mic: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.13, 0.14, 0.02, 28).translate(0, 0.01, 0), new THREE.CylinderGeometry(0.009, 0.011, 1.45, 10).translate(0, 0.74, 0)];
    mic.push(rod(new THREE.Vector3(0, 1.45, 0), new THREE.Vector3(0, 1.53, 0.12), 0.014, 12), new THREE.SphereGeometry(0.03, 18, 12).translate(0, 1.55, 0.15));
    add(done, merge(mic), black, 0, G + S.h, S.z0 + 0.7);
    const ball = new THREE.InstancedMesh(balloonGeo(), std({ color: 0xffffff, roughness: 0.22 }), 66);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const hues = [0x1f5cc0, 0xf1f0ea, 0xd9b04a].map((h) => new THREE.Color(h));
    for (let i = 0; i < 66; i++) {
      const a = Math.PI * (0.03 + (0.94 * Math.floor(i / 3)) / 21);
      const r = (i % 3) * 2.094 + i * 0.4;
      v.set(-Math.cos(a) * 3.15 + Math.cos(r) * 0.13, G + 0.35 + Math.sin(a) * 3.55 + Math.sin(r) * 0.13, S.z0 - 0.25 + Math.sin(r * 1.7) * 0.12);
      ball.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(Math.sin(r) * 0.8, r, Math.cos(r) * 0.8)), new THREE.Vector3().setScalar(0.85 + rnd(i) * 0.35)));
      ball.setColorAt(i, hues[i % 3]);
    }
    done.add(ball);
    done.visible = false;
    group.add(half, done);

    // ---- the gate is shut and chained for the night
    for (const s of [-1, 1]) {
      const bars: THREE.BufferGeometry[] = [box(-s * 1.53, 0.18, 0, 3.04, 0.08, 0.1), box(-s * 1.53, 1.285, 0, 3.04, 0.07, 0.1), box(-s * 1.53, 2.42, 0, 3.04, 0.08, 0.1), box(-s * 3.02, 1.3, 0, 0.06, 2.3, 0.08)];
      for (let x = 0.16; x < 3; x += 0.24) bars.push(box(-s * x, 1.31, 0, 0.036, 2.26, 0.05), new THREE.ConeGeometry(0.035, 0.12, 4).translate(-s * x, 2.51, 0));
      const leaf = new THREE.Group();
      add(leaf, merge(bars), iron);
      leaf.position.set(s * 3.08, 0, 50);
      this.gate.push(leaf);
      group.add(leaf);
    }
    const chain: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      const l = new THREE.TorusGeometry(0.022, 0.006, 6, 14).scale(1.4, 1, 1);
      if (i % 2) l.rotateX(Math.PI / 2);
      chain.push(l.translate(-0.17 + i * 0.0425, 1.32 - Math.sin(a) * 0.12, -0.08));
    }
    chain.push(box(0, 1.09, -0.085, 0.075, 0.065, 0.03), new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI).translate(0, 1.125, -0.085));
    this.lock = add(group, merge(chain), std({ color: 0x9c9a90, roughness: 0.35, metalness: 0.4 }), 0, 0, 50);

    // ---- one flagpole too many
    add(this.pole, new THREE.CylinderGeometry(0.32, 0.38, 0.45, 24).translate(0, 0.225, 0), std({ color: 0x6b6662, roughness: 0.8 }));
    add(this.pole, new THREE.CylinderGeometry(0.045, 0.075, 8.6, 14).translate(0, 4.7, 0), steel);
    add(this.pole, new THREE.SphereGeometry(0.11, 16, 12).translate(0, 9.08, 0), std({ color: 0xc9a24a, roughness: 0.35, metalness: 0.5 }));
    this.pole.position.set(-8.6, 0, 18.3);
    this.pole.visible = false;
    group.add(this.pole);

    // ---- the lamp over the side door
    add(group, merge([box(-36.5, 2.93, 2.045, 0.36, 0.12, 0.08)]), black);
    add(group, box(-36.5, 2.86, 2.06, 0.3, 0.05, 0.07), std({ color: 0xfff2d8, emissive: 0xffe2ae, emissiveIntensity: 1.5 }));

    // ---- yellow leaves in May
    this.leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.1), std({ map: yellowLeaf(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), LEAVES * 2);
    this.leaves.frustumCulled = false;
    this.leaves.visible = false;
    group.add(this.leaves);
    for (let i = LEAVES; i < LEAVES * 2; i++) {
      v.set(-13 + rnd(i) * 24, G + 0.012, 13.4 + rnd(i + 0.4) * 10);
      if (Math.abs(v.x) < 6.2 && v.z < 15.4) v.z += 2.4;
      this.leaves.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(-Math.PI / 2 + (rnd(i + 0.2) - 0.5) * 0.3, 0, rnd(i + 0.7) * 6.3)), new THREE.Vector3(1, 1, 1)));
    }

    // ---- the sprinkler of the flower bed
    const drop = new THREE.BufferGeometry();
    drop.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
    this.drops = new THREE.Points(drop, new THREE.PointsMaterial({ color: 0x9fb2c4, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    group.add(this.drops);
    add(group, merge([new THREE.CylinderGeometry(0.016, 0.02, 0.36, 10).translate(0, 0.18, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.05, 14).translate(0, 0.37, 0), box(0, 0.385, 0, 0.26, 0.016, 0.016)]), black, SPRINKLER.x, 0, SPRINKLER.z);

    this.makeSky();

    // ---- pieces of the real yard that take part
    const flat = new Set<THREE.BufferGeometry>(shell.exterior.flags.map((f) => f.geometry));
    scene.traverse((o) => {
      const k = o as THREE.Mesh;
      if (k.isMesh && flat.has(k.geometry)) this.flags.push(k);
    });
    this.flags.forEach((f) => (f.visible = false));
    const near = (x: number, z: number, at: { x: number; z: number }, r: number) => Math.hypot(x - at.x, z - at.z) < r;
    shell.streetYard.group.traverse((o) => {
      const k = o as THREE.InstancedMesh;
      if (!k.isInstancedMesh || k.count !== 8) return;
      k.getMatrixAt(0, m);
      if (near(m.elements[12], m.elements[14], BENCH, 0.05)) this.benches.push(k);
    });
    for (const c of shell.exterior.treeCells)
      c.group.traverse((o) => {
        const k = o as THREE.InstancedMesh;
        if (!k.isInstancedMesh) return;
        for (let i = 0; i < k.count; i++) {
          k.getMatrixAt(i, m);
          if (near(m.elements[12], m.elements[14], { x: -10.4, z: 11.4 }, 0.6)) this.tree.push({ mesh: k, i, was: m.clone() });
        }
      });

    // the way round the building stays shut: the yard ends where the lamps end
    walker.blockers.push([-40.6, 9, -39.9, 50, -1, 3], [14, 7.5, 14.6, 50, -1, 3], [-40, 49.35, 14, 50, -1, 3]);
    this.side = sideDoor;
    this.setSide(false);
    void loadCats()
      .then((cats) => {
        this.cats = cats;
        cats.forEach((c, i) => {
          c.root.position.set(BENCH.x + 0.03, G + 0.457, BENCH.z - 0.3 + i * 0.62);
          c.root.rotation.y = Math.PI / 2;
          c.root.visible = i === 0;
          this.group.add(c.root);
          night.patch(c.root);
        });
      })
      .catch(() => undefined);
  }

  private makeSky() {
    const n = 700;
    const p = new Float32Array(n * 3);
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = 0.06 + rnd(i) * 0.94;
      const a = rnd(i + 0.37) * 6.283;
      const r = Math.sqrt(1 - y * y);
      p.set([Math.cos(a) * r * 118, y * 118, Math.sin(a) * r * 118], i * 3);
      const b = 0.12 + rnd(i + 0.71) ** 5 * 0.88;
      c.set([b * (0.85 + rnd(i + 0.2) * 0.15), b * 0.94, b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.sky.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    const moon = canvasTex(256, 256, (k) => {
      k.clearRect(0, 0, 256, 256);
      const h = k.createRadialGradient(128, 128, 30, 128, 128, 128);
      h.addColorStop(0, 'rgba(190,205,235,.34)');
      h.addColorStop(1, 'rgba(120,140,190,0)');
      k.fillStyle = h;
      k.fillRect(0, 0, 256, 256);
      k.save();
      k.beginPath();
      k.arc(128, 128, 34, 0, 7);
      k.clip();
      k.fillStyle = '#e9e6da';
      k.fillRect(0, 0, 256, 256);
      for (const [x, y, r] of [[116, 118, 12], [138, 112, 8], [132, 140, 14], [112, 146, 7], [148, 132, 6]]) {
        k.fillStyle = 'rgba(150,150,150,.45)';
        k.beginPath();
        k.arc(x, y, r, 0, 7);
        k.fill();
      }
      k.restore();
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: moon, fog: false, depthWrite: false, transparent: true }));
    s.position.set(-46, 62, 84);
    s.scale.setScalar(26);
    this.sky.add(s);
    this.sky.traverse((o) => {
      o.frustumCulled = false;
      o.renderOrder = -5;
    });
    this.sky.visible = false;
  }

  /** The side door of the ground-floor bridge. */
  setSide(open: boolean): void {
    this.side.forEach((l, i) => (l.rotation.y = open ? (i ? 1 : -1) * 1.75 : 0));
    const b = this.walker.blockers;
    const i = b.indexOf(this.sideBox);
    if (open && i >= 0) b.splice(i, 1);
    if (!open && i < 0) b.push(this.sideBox);
  }

  setGate(shut: boolean): void {
    this.gate.forEach((l, i) => (l.rotation.y = shut ? 0 : (i ? 1 : -1) * 1.35));
    this.lock.visible = shut;
  }

  /** null: taken down for the night. */
  setFlag(dt: number | null): void {
    const f = this.flags[0];
    if (!f) return;
    f.visible = dt !== null;
    if (dt === null) return;
    this.flagT += dt;
    const p = f.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * 3.1 - this.flagT * 3.4) * 0.13 * (x / 2.1));
    }
    p.needsUpdate = true;
    f.geometry.computeVertexNormals();
  }

  setBench(moved: boolean): void {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3(-11.4, G, 21.3);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
    if (moved) {
      p.set(-8.3, G, 20.6);
      q.setFromAxisAngle(UP, 2.3);
    }
    m.compose(p, q, new THREE.Vector3(1, 1, 1));
    for (const b of this.benches) {
      b.setMatrixAt(1, m);
      b.instanceMatrix.needsUpdate = true;
      b.computeBoundingSphere();
    }
  }

  setTree(there: boolean): void {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, i, was } of this.tree) {
      mesh.setMatrixAt(i, there ? was : none);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  setCanopy(t: number | null): void {
    if (t === null) this.night.setYard(CANOPY);
    else this.night.setYard(CANOPY, 1.5, new THREE.Color().setHSL((Math.floor(t / 1.6) * 0.31) % 1, 1, 0.5).getHex());
  }

  fall(t: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < LEAVES; i++) {
      const k = (t * (0.07 + rnd(i) * 0.05) + rnd(i + 0.3)) % 1;
      v.set(-14 + rnd(i + 0.6) * 24 + Math.sin(t * 1.1 + i) * 0.45, G + 0.05 + (1 - k) * 7, 13.6 + rnd(i + 0.8) * 11 + Math.cos(t * 0.9 + i * 2) * 0.4);
      this.leaves.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(t * 1.3 + i, t * 0.8 + i * 2, Math.sin(t * 2 + i))), s));
    }
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  spray(t: number): void {
    const p = this.drops.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < DROPS; i++) {
      const life = (t * 0.95 + rnd(i)) % 1;
      const age = life * 0.95;
      // where the head pointed when this drop left it
      const a = (t - age) * 1.5 + (i % 2) * Math.PI + (rnd(i + 0.2) - 0.5) * 0.14;
      const out = 2.1 + rnd(i + 0.5) * 1.5;
      p.setXYZ(i, SPRINKLER.x + Math.cos(a) * out * age, Math.max(0.06, 0.4 + 4.1 * age - 4.9 * age * age), SPRINKLER.z + Math.sin(a) * out * age);
    }
    p.needsUpdate = true;
  }

  update(dt: number, eye: THREE.Vector3): void {
    if (this.group.visible) this.cats?.forEach((c) => c.root.visible && c.update(dt, eye));
    this.sky.position.set(eye.x, 0, eye.z);
  }
}
