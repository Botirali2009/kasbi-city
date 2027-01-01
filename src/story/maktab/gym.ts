import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from '../../engine/geometryBuilder';
import type { SchoolShell } from '../../engine/schoolShell';
import { F1 } from './levels';
import { canvasTex, std } from './paint';
import type { Blocker } from './walker';

const FACE = 'Oranienbaum, Georgia, serif';
/** The ring: where its ropes run, and the top of its floor. */
const RING = { x0: 59.76, x1: 65.24, z0: 2.76, z1: 8.04, y: F1 + 0.56 };
export const RING_AT = { x: 62.5, z: 5.4 };
/** The painted floor of the court, and a ball lying on it. */
const COURT_Y = F1 + 0.018;
const BALL_R = 0.12;
export const BALL_AT = { x: 58.5, z: -8.4 };
/** How high the ball jumps by itself, and how long one jump takes. */
const JUMP = 0.95;
const JUMP_T = 2 * Math.sqrt((2 * JUMP) / 9.81);
const LOW = 0.5;
/** Chess tables: the middle of each; white sits on the north side. */
const TABLES: [number, number][] = [[49.8, 3.2], [47.4, 3.2], [47.4, 4.8], [49.8, 4.8]];
const TABLE_Y = F1 + 0.76;
const SQ = 0.056;

const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lathe = (p: [number, number][], n = 20) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((k) => (k.index ? k.toNonIndexed() : k)))!;

/** The open game's ropes are stiff bars and its chessmen two blocks: here the story brings its own. */
export function clearGym(gb: GeometryBuilder): void {
  const put = gb.box.bind(gb);
  gb.box = (x0, y0, z0, x1, y1, z1, m) => {
    const h = Math.abs(y1 - y0);
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    const rope = h < 0.06 && y0 > RING.y + 0.2 && y0 < RING.y + 1.4 && x > 59.6 && x < 65.4 && z > 2.6 && z < 8.2;
    const men = Math.abs(y0 - TABLE_Y) < 0.01 && Math.abs(h - 0.07) < 0.005 && TABLES.some(([tx, tz]) => Math.abs(x - tx) < 0.05 && Math.abs(z - tz) < 0.3);
    if (!rope && !men) put(x0, y0, z0, x1, y1, z1, m);
  };
}

// ---------------------------------------------------------------- the scoreboard
const SEG: Record<string, string> = { '0': 'abcdef', '2': 'abged', '5': 'afgcd', '6': 'afgedc', '8': 'abcdefg' };
function digit(c: CanvasRenderingContext2D, x: number, y: number, h: number, n: string, on: string) {
  const w = h * 0.54;
  const t = h * 0.115;
  const bar = (x0: number, y0: number, x1: number, y1: number) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    const l = Math.hypot(x1 - x0, y1 - y0) - t * 0.28;
    c.save();
    c.translate((x0 + x1) / 2, (y0 + y1) / 2);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-l / 2, 0);
    c.lineTo(-l / 2 + t / 2, -t / 2);
    c.lineTo(l / 2 - t / 2, -t / 2);
    c.lineTo(l / 2, 0);
    c.lineTo(l / 2 - t / 2, t / 2);
    c.lineTo(-l / 2 + t / 2, t / 2);
    c.fill();
    c.restore();
  };
  const P: Record<string, [number, number, number, number]> = { a: [0, 0, w, 0], b: [w, 0, w, h / 2], c: [w, h / 2, w, h], d: [0, h, w, h], e: [0, h / 2, 0, h], f: [0, 0, 0, h / 2], g: [0, h / 2, w, h / 2] };
  for (const [k, [x0, y0, x1, y1]] of Object.entries(P)) {
    c.fillStyle = SEG[n].includes(k) && on ? on : '#1d2327';
    bar(x + x0, y + y0, x + x1, y + y1);
  }
}

/** `glow`: only what gives light of its own. */
function score(lit: boolean, glow: boolean) {
  return canvasTex(1024, 512, (c) => {
    c.fillStyle = glow ? '#000' : '#0a0d10';
    c.fillRect(0, 0, 1024, 512);
    if (glow && !lit) return;
    if (!glow) {
      c.strokeStyle = '#d9dde0';
      c.lineWidth = 5;
      c.strokeRect(22, 22, 980, 468);
      c.fillStyle = '#d9dde0';
      c.font = `84px ${FACE}`;
      c.textAlign = 'center';
      c.fillText('Mezbon', 246, 106);
      c.fillText('Mehmon', 778, 106);
    }
    const red = lit ? '#ff4a1c' : '';
    ['2', '5', '2', '6'].forEach((n, i) => digit(c, [110, 262, 642, 794][i], 150, 200, lit ? n : '8', red));
    c.fillStyle = red || '#1d2327';
    for (const y of [202, 282]) c.fillRect(498, y, 28, 28);
    ['0', '0', '0', '0'].forEach((n, i) => digit(c, [392, 446, 536, 590][i], 394, 62, lit ? n : '8', lit ? '#ffb52e' : ''));
    c.fillStyle = lit ? '#ffb52e' : '#1d2327';
    for (const y of [412, 436]) c.fillRect(506, y, 10, 10);
  });
}

// ---------------------------------------------------------------- chess
function board() {
  return canvasTex(512, 512, (c) => {
    c.fillStyle = '#4a2d18';
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#c9a66b';
    c.lineWidth = 3;
    c.strokeRect(27, 27, 458, 458);
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        // a light square at everyone's right hand
        c.fillStyle = (r + f) % 2 ? '#3f2614' : '#dcc396';
        c.fillRect(32 + f * 56, 32 + r * 56, 56, 56);
        for (let i = 0; i < 5; i++) {
          c.fillStyle = `rgba(60,30,10,${0.03 + ((r * 7 + f * 3 + i) % 5) * 0.012})`;
          c.fillRect(32 + f * 56, 36 + r * 56 + i * 11, 56, 1.5);
        }
      }
  });
}

const foot = (r: number): [number, number][] => [[0, 0], [r, 0], [r, 0.005], [r * 0.92, 0.009], [r * 0.7, 0.012]];
function men(): Record<string, THREE.BufferGeometry> {
  const horse = new THREE.Shape();
  horse.moveTo(-0.012, 0);
  horse.bezierCurveTo(-0.019, 0.014, -0.014, 0.034, -0.003, 0.043);
  horse.lineTo(0.0005, 0.05);
  horse.lineTo(0.004, 0.042);
  horse.bezierCurveTo(0.012, 0.038, 0.016, 0.03, 0.0215, 0.0245);
  horse.lineTo(0.0185, 0.0185);
  horse.bezierCurveTo(0.012, 0.0205, 0.009, 0.0235, 0.004, 0.0225);
  horse.bezierCurveTo(0.011, 0.014, 0.012, 0.008, 0.012, 0);
  const head = new THREE.ExtrudeGeometry(horse, { depth: 0.009, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0025, bevelSegments: 2, curveSegments: 6 }).translate(0, 0.013, -0.0045).rotateY(-Math.PI / 2);
  const teeth = (n: number, r: number, y: number, s: number) => Array.from({ length: n }, (_, i) => box(Math.cos((i / n) * 6.283) * r, y, Math.sin((i / n) * 6.283) * r, s, s * 1.3, s));
  return {
    p: lathe([...foot(0.0155), [0.0065, 0.024], [0.0055, 0.029], [0.0095, 0.031], [0.0055, 0.033], [0.0088, 0.0375], [0.0095, 0.042], [0.0075, 0.0475], [0, 0.0505]]),
    r: merge([lathe([...foot(0.0185), [0.0115, 0.02], [0.0105, 0.038], [0.0145, 0.042], [0.0145, 0.05], [0.0095, 0.05], [0.0095, 0.046], [0, 0.046]]), ...teeth(5, 0.012, 0.0525, 0.0055)]),
    n: merge([lathe([...foot(0.0185), [0.0145, 0.014], [0, 0.0145]]), head]),
    b: merge([lathe([...foot(0.0185), [0.008, 0.026], [0.0065, 0.044], [0.0125, 0.0465], [0.007, 0.049], [0.0105, 0.056], [0.0095, 0.0635], [0.004, 0.07], [0, 0.071]]), new THREE.SphereGeometry(0.0032, 10, 8).translate(0, 0.0735, 0)]),
    q: merge([lathe([...foot(0.0205), [0.009, 0.03], [0.0075, 0.055], [0.0145, 0.058], [0.008, 0.061], [0.0135, 0.079], [0.009, 0.079], [0, 0.076]]), ...teeth(8, 0.0115, 0.08, 0.0032), new THREE.SphereGeometry(0.0045, 10, 8).translate(0, 0.083, 0)]),
    k: merge([lathe([...foot(0.0205), [0.0095, 0.03], [0.008, 0.06], [0.0155, 0.063], [0.0085, 0.066], [0.0135, 0.083], [0.01, 0.087], [0, 0.0885]]), box(0, 0.0965, 0, 0.0038, 0.016, 0.0038), box(0, 0.098, 0, 0.0115, 0.0038, 0.0038)]),
  };
}

/** The sports hall: what the story adds to it, and what can be changed there. */
export class Gym {
  readonly group = new THREE.Group();
  /** The shell's own loose parts: [rim, neck, plate, net] of the north and the south hoop, the ball and its shadow. */
  private hoop: THREE.Object3D[];
  private ball: THREE.Mesh;
  private shade: THREE.Mesh;
  private ropes: { mesh: THREE.Mesh; home: Float32Array; along: Float32Array; side: Float32Array }[] = [];
  private face: THREE.MeshStandardMaterial;
  private faces: [THREE.Texture, THREE.Texture][];
  private men: Record<string, THREE.InstancedMesh> = {};
  private court: { mat: THREE.MeshStandardMaterial; own: THREE.Texture; other: THREE.Texture | null };

  constructor(shell: SchoolShell, court: THREE.MeshStandardMaterial, blockers: Blocker[]) {
    const { group } = this;
    const kids = shell.basketball.group.children;
    this.hoop = kids.slice(4, 8);
    this.ball = kids[8] as THREE.Mesh;
    this.shade = kids[9] as THREE.Mesh;
    this.court = { mat: court, own: court.map!, other: null };
    this.setBall(null);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      group.add(o);
      return o;
    };
    const steel = std({ color: 0xa9afb3, roughness: 0.4, metalness: 0.35 });
    const black = std({ color: 0x17191b, roughness: 0.6 });

    // ---- ropes of the ring
    [0x1d4fa0, 0xe6e6e0, 0xb3202a].forEach((hex, i) => {
      const y = RING.y + [0.42, 0.82, 1.22][i];
      const geos: THREE.BufferGeometry[] = [];
      const along: number[] = [];
      const side: number[] = [];
      const ends: [number, number, number, number, number, number][] = [
        [RING.x0, RING.z0, RING.x1, RING.z0, 0, -1],
        [RING.x0, RING.z1, RING.x1, RING.z1, 0, 1],
        [RING.x0, RING.z0, RING.x0, RING.z1, -1, 0],
        [RING.x1, RING.z0, RING.x1, RING.z1, 1, 0],
      ];
      for (const [x0, z0, x1, z1, sx, sz] of ends) {
        const l = Math.hypot(x1 - x0, z1 - z0);
        const g = new THREE.CylinderGeometry(0.019, 0.019, l, 9, 28, true).rotateZ(Math.PI / 2);
        const p = g.getAttribute('position');
        const from = p.array.slice();
        if (z1 !== z0) g.rotateY(Math.PI / 2);
        g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
        const flat = g.index!;
        for (let k = 0; k < flat.count; k++) {
          const s = from[flat.getX(k) * 3] / l + 0.5;
          along.push(s);
          side.push(sx, sz);
        }
        geos.push(g);
      }
      const mesh = add(merge(geos), std({ color: hex, roughness: 0.75 }));
      const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      // a rope hangs a little
      for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) - 0.022 * Math.sin(Math.PI * along[k]));
      mesh.geometry.computeBoundingSphere();
      this.ropes.push({ mesh, home: (p.array as Float32Array).slice(), along: new Float32Array(along), side: new Float32Array(side) });
    });
    const straps: THREE.BufferGeometry[] = [];
    for (const [x, z] of [[RING.x0, 5.4], [RING.x1, 5.4], [RING_AT.x, RING.z0], [RING_AT.x, RING.z1]]) straps.push(box(x, RING.y + 0.8, z, 0.03, 0.86, 0.03));
    for (const [x, z] of [[RING.x0, RING.z0], [RING.x1, RING.z0], [RING.x0, RING.z1], [RING.x1, RING.z1]]) for (const h of [0.42, 0.82, 1.22]) straps.push(box(x, RING.y + h, z, 0.2, 0.05, 0.2));
    add(merge(straps.slice(4)), black);

    // ---- the scoreboard on the wall across from the door
    this.faces = [false, true].map((on) => [score(on, false), score(on, true)]);
    this.face = std({ map: this.faces[0][0], emissiveMap: this.faces[0][1], emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.35 });
    const sz = -1.25;
    add(merge([box(65.63, 4.32, sz, 0.12, 1.15, 2.26)]), black);
    add(merge([box(65.6, 4.9, sz, 0.2, 0.05, 2.3), box(65.6, 3.74, sz, 0.2, 0.05, 2.3), box(65.6, 4.32, sz - 1.13, 0.2, 1.15, 0.05), box(65.6, 4.32, sz + 1.13, 0.2, 1.15, 0.05)]), steel);
    const pane = add(new THREE.PlaneGeometry(2.2, 1.1), this.face, 65.565, 4.32, sz);
    pane.rotation.y = -Math.PI / 2;

    // ---- a stand with the balls; the place of one is empty, it lies on the court
    const rx = 52.46;
    const rz = 2.5;
    const bars: THREE.BufferGeometry[] = [];
    for (const dz of [-0.76, 0.76]) for (const dx of [-0.17, 0.17]) bars.push(box(rx + dx, F1 + 0.56, rz + dz, 0.03, 1.12, 0.03));
    for (const y of [0.2, 0.58, 0.96]) {
      for (const dx of [-0.085, 0.085]) bars.push(box(rx + dx, F1 + y, rz, 0.022, 0.022, 1.52));
      for (const dz of [-0.76, 0.76]) bars.push(box(rx, F1 + y, rz + dz, 0.34, 0.024, 0.024));
    }
    add(merge(bars), steel);
    const balls = new THREE.InstancedMesh(this.ball.geometry, this.ball.material, 14);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (let s = 0; s < 3; s++)
      for (let k = 0; k < 5; k++) {
        if (s === 2 && k === 3) continue;
        balls.setMatrixAt(n, m.compose(new THREE.Vector3(rx, F1 + [0.2, 0.58, 0.96][s] + 0.096, rz - 0.58 + k * 0.29), q.setFromEuler(e.set(n * 1.9, n * 2.7, n * 0.8)), one));
        n++;
      }
    group.add(balls);
    blockers.push([rx - 0.3, rz - 0.8, rx + 0.2, rz + 0.8, F1, F1 + 1.1]);

    // ---- chess
    const tops = TABLES.map(([x, z]) => new THREE.PlaneGeometry(SQ * 8 + 0.064, SQ * 8 + 0.064).rotateX(-Math.PI / 2).translate(x, TABLE_Y + 0.0135, z));
    add(merge(tops), std({ map: board(), roughness: 0.45 }));
    add(merge(TABLES.map(([x, z]) => box(x, TABLE_Y + 0.0065, z, SQ * 8 + 0.064, 0.013, SQ * 8 + 0.064))), std({ color: 0x4a2d18, roughness: 0.55 }));
    const wood = std({ color: 0xffffff, roughness: 0.38 });
    for (const [k, g] of Object.entries(men())) {
      const each = k === 'p' ? 16 : k === 'k' || k === 'q' ? 2 : 4;
      const mesh = new THREE.InstancedMesh(g, wood, each * TABLES.length);
      const light = new THREE.Color(0xd9bd8c);
      const dark = new THREE.Color(0x24140c);
      let i = 0;
      TABLES.forEach((_, t) => {
        for (const white of [true, false])
          for (let f = 0; f < 8; f++) {
            if (k !== 'p' && 'rnbqkbnr'[f] !== k) continue;
            mesh.setMatrixAt(i, this.at(t, f, k === 'p' ? (white ? 1 : 6) : white ? 0 : 7, white));
            mesh.setColorAt(i++, white ? light : dark);
          }
      });
      this.men[k] = mesh;
      group.add(mesh);
    }
  }

  /** Square `f`, `r` of table `t`. */
  private at(t: number, f: number, r: number, white: boolean): THREE.Matrix4 {
    const [x, z] = TABLES[t];
    const k = t * 64 + r * 8 + f;
    const off = (s: number) => ((((Math.sin((k + s) * 91.7) * 4375.85) % 1) + 1) % 1) - 0.5;
    // nobody puts them down quite straight
    return new THREE.Matrix4()
      .makeRotationY((white ? 0 : Math.PI) + off(0.3) * 0.35)
      .setPosition(x + (3.5 - f) * SQ + off(0.1) * 0.006, TABLE_Y + 0.0135, z + (r - 3.5) * SQ + off(0.2) * 0.006);
  }

  /** Every man at home, or the white queen alone in the middle. */
  setChess(right: boolean): void {
    this.men.q.setMatrixAt(0, this.at(0, 3, right ? 0 : 3, true));
    this.men.q.instanceMatrix.needsUpdate = true;
  }

  setScore(on: boolean): void {
    [this.face.map, this.face.emissiveMap] = this.faces[on ? 1 : 0];
  }

  setNet(on: boolean): void {
    this.hoop[3].visible = on;
  }

  /** The iron ring and the net of the near hoop; its board is lifted out by the caller. */
  setHoop(right: boolean): number {
    const rim = F1 + 2.95 - (right ? 0 : LOW);
    [0, -0.015, -0.02, -0.225].forEach((d, i) => (this.hoop[i].position.y = rim + d));
    return LOW;
  }

  /** Yellow lines of the court, or blue ones. */
  setLines(right: boolean): void {
    const c = this.court;
    if (!right && !c.other) {
      const from = c.own.image as HTMLCanvasElement;
      const to = document.createElement('canvas');
      to.width = from.width;
      to.height = from.height;
      const pen = to.getContext('2d')!;
      pen.drawImage(from, 0, 0);
      const d = pen.getImageData(0, 0, to.width, to.height);
      for (let i = 0; i < d.data.length; i += 4) {
        const [r, g, b] = [d.data[i], d.data[i + 1], d.data[i + 2]];
        if (r > 150 && g > 145 && b < 100) {
          d.data[i] = 60;
          d.data[i + 1] = 190;
          d.data[i + 2] = 255;
        }
      }
      pen.putImageData(d, 0, 0);
      c.other = c.own.clone();
      c.other.source = new THREE.Source(to);
      c.other.needsUpdate = true;
    }
    c.mat.map = right ? c.own : c.other;
  }

  /** The ball at `t` seconds of its jumping; null: it lies still. */
  setBall(t: number | null): void {
    const u = t === null ? 0 : (t / JUMP_T) % 1;
    const h = 4 * JUMP * u * (1 - u);
    // flat for a moment where it meets the floor
    const press = t === null ? 0 : Math.max(0, 1 - h / 0.05) * 0.14;
    this.ball.scale.set(1 + press * 0.5, 1 - press, 1 + press * 0.5);
    this.ball.position.set(BALL_AT.x, COURT_Y + BALL_R * (1 - press) + h, BALL_AT.z);
    this.ball.rotation.set(0.4, t === null ? 0.9 : 0.9 + t * 0.6, 0.2);
    this.shade.position.set(BALL_AT.x, COURT_Y + 0.006, BALL_AT.z);
    this.shade.scale.setScalar(1 + h * 0.5);
    (this.shade.material as THREE.MeshBasicMaterial).opacity = 0.34 / (1 + h * 2.2);
  }

  /** How many times the ball has touched the floor by `t`. */
  static hits = (t: number) => Math.floor(t / JUMP_T);

  /** The ropes swing as if someone had just leant on them; null: they hang still. */
  shake(t: number | null): void {
    this.ropes.forEach(({ mesh, home, along, side }, i) => {
      const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      a.set(home);
      if (t !== null) {
        // it is pushed again and again, and never comes quite to rest
        const since = (t + i * 0.05) % 2.6;
        const amp = 0.035 + 0.1 * Math.exp(-since * 1.3);
        const out = amp * Math.sin(since * 15 + i * 0.7);
        const up = amp * 0.55 * Math.sin(since * 19 + i);
        for (let k = 0; k < along.length; k++) {
          const s = Math.sin(Math.PI * along[k]);
          a[k * 3] += side[k * 2] * out * s;
          a[k * 3 + 1] += up * s;
          a[k * 3 + 2] += side[k * 2 + 1] * out * s;
        }
      }
      p.needsUpdate = true;
    });
  }
}
