import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { GeometryBuilder } from '../engine/geometryBuilder';

type Pt = [number, number];
type V3 = [number, number, number];

const lathe = (p: Pt[], n: number) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
/** Box with softened edges, its middle at `at`. */
const soft = (w: number, h: number, d: number, at: V3, r = 0.008) => new RoundedBoxGeometry(w, h, d, 1, r).translate(...at);
const rod = (a: V3, b: V3, r: number, n = 10) => {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const g = new THREE.CylinderGeometry(r, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};

/** Upholstery: a box with round edges and a swollen middle. `n` is how finely its faces are cut. */
export function cushion(w: number, h: number, d: number, o: { r?: number; puff?: number; n?: number } = {}): THREE.BufferGeometry {
  const { r = Math.min(w, h, d) * 0.4, puff = 0.02, n = 6 } = o;
  const cut = (len: number) => Math.max(2, Math.min(n, Math.round((len / Math.max(w, h, d)) * n * 1.3)));
  const g = new THREE.BoxGeometry(w, h, d, cut(w), cut(h), cut(d));
  const P = g.getAttribute('position');
  const N = g.getAttribute('normal');
  const half = new THREE.Vector3(w, h, d).multiplyScalar(0.5);
  const inner = half.clone().subScalar(r);
  const thin = Math.min(w, h, d);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const e = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    // rows crowd towards the edges, where the roundness is
    for (const a of ['x', 'y', 'z'] as const) p[a] = half[a] * Math.sin((p[a] / half[a]) * Math.PI * 0.5) * 0.45 + p[a] * 0.55;
    q.copy(p).clamp(inner.clone().negate(), inner);
    e.copy(p).sub(q).normalize();
    p.copy(q).addScaledVector(e, r);
    N.setXYZ(i, e.x, e.y, e.z);
    const swell = (a: 'x' | 'y' | 'z') => 1 - (p[a] / half[a]) ** 2;
    const axis = thin === h ? 'y' : thin === d ? 'z' : 'x';
    const [u, v] = axis === 'y' ? (['x', 'z'] as const) : axis === 'z' ? (['x', 'y'] as const) : (['y', 'z'] as const);
    p[axis] += Math.sign(p[axis]) * puff * Math.max(0, swell(u)) * Math.max(0, swell(v)) * Math.min(1, Math.abs(p[axis]) / (half[axis] * 0.6));
    P.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

// ---------------------------------------------------------------- weights

/** A bumper plate standing on its edge, turning about x, `t` thick. */
const plate = (r: number, t: number) =>
  lathe([[0.026, -t / 2], [0.07, -t / 2], [0.075, -t * 0.3], [r * 0.72, -t * 0.3], [r * 0.78, -t / 2], [r - 0.008, -t / 2], [r, -t / 2 + 0.008], [r, t / 2 - 0.008], [r - 0.008, t / 2], [r * 0.78, t / 2], [r * 0.72, t * 0.3], [0.075, t * 0.3], [0.07, t / 2], [0.026, t / 2]], 30).rotateZ(-Math.PI / 2);

/** An Olympic bar along x with its plates: [radius, thickness, material] from the collar outwards, the same at both ends. */
function barbell(gb: GeometryBuilder, place: (g: THREE.BufferGeometry) => THREE.BufferGeometry, plates: [number, number, string][]): void {
  const put = (m: string, g: THREE.BufferGeometry) => gb.shape(m, place(g));
  put('rail', rod([-0.66, 0, 0], [0.66, 0, 0], 0.014, 12));
  for (const s of [-1, 1]) {
    put('rail', rod([s * 0.655, 0, 0], [s * 1.07, 0, 0], 0.025, 14));
    put('rail', rod([s * 0.63, 0, 0], [s * 0.66, 0, 0], 0.038, 16));
    let x = 0.664;
    for (const [r, t, m] of plates) {
      put(m, plate(r, t).translate(s * (x + t / 2), 0, 0));
      put('rail', rod([s * (x + t * 0.05), 0, 0], [s * (x + t * 0.97), 0, 0], 0.062, 16));
      x += t + 0.002;
    }
    // spring collar
    put('metal', rod([s * (x + 0.004), 0, 0], [s * (x + 0.045), 0, 0], 0.034, 12));
  }
}

/** A hexagonal rubber dumbbell lying along z. */
function dumbbell(gb: GeometryBuilder, x: number, y: number, z: number, r: number, len: number): void {
  const head = len * 0.31;
  for (const s of [-1, 1])
    gb.shape('rubberMat', lathe([[0, -head / 2], [r * 0.84, -head / 2], [r, -head / 2 + 0.014], [r, head / 2 - 0.014], [r * 0.84, head / 2], [0, head / 2]], 6).toNonIndexed().rotateX(Math.PI / 2).translate(x, y, z + s * (len / 2 - head / 2)), true);
  gb.shape('rail', lathe([[0.014, -len * 0.2], [0.0165, 0], [0.014, len * 0.2]], 10).rotateX(Math.PI / 2).translate(x, y, z));
  // the pressed weight mark
  gb.shape('lockerGrey', new THREE.CircleGeometry(r * 0.4, 14).rotateY(Math.PI).translate(x, y, z - len / 2 - 0.0015));
}

/** The corner with the weights: a bench with a loaded bar, a bar on the floor, the dumbbell rack before the mirror. */
export function buildGymWeights(gb: GeometryBuilder, y: number): void {
  const mat = y + 0.034;
  // ---- bench press
  const bz = 5.41;
  for (const s of [-1, 1]) {
    const z = bz + s * 0.48;
    gb.shape('metal', soft(0.07, 1.22, 0.07, [53.25, mat + 0.61, z]));
    gb.shape('metal', soft(0.62, 0.05, 0.07, [53.3, mat + 0.025, z]));
    // the hooks the bar lies in
    gb.shape('rail', soft(0.11, 0.024, 0.05, [53.305, y + 1.123, z], 0.005));
    gb.shape('rail', soft(0.018, 0.075, 0.05, [53.352, y + 1.15, z], 0.005));
    gb.shape('rubberMat', new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12).translate(53.25, mat + 1.228, z));
  }
  gb.shape('metal', soft(0.05, 0.06, 0.9, [53.25, mat + 0.3, bz]));
  gb.shape('metal', soft(1.2, 0.06, 0.06, [53.88, mat + 0.33, bz]));
  gb.shape('metal', soft(0.06, 0.34, 0.06, [54.44, mat + 0.17, bz]));
  gb.shape('metal', soft(0.06, 0.05, 0.5, [54.44, mat + 0.025, bz]));
  gb.shape('fireRed', cushion(1.26, 0.075, 0.3, { r: 0.028, puff: 0.006, n: 9 }).translate(53.95, mat + 0.398, bz));
  barbell(gb, (g) => g.rotateY(Math.PI / 2).translate(53.305, y + 1.15, bz), [[0.225, 0.062, 'fireRed'], [0.175, 0.04, 'rubberMat']]);
  // ---- a bar on the floor
  barbell(gb, (g) => g.rotateY(0.05).translate(56.7, mat + 0.225, 5.25), [[0.225, 0.068, 'lockerBlue'], [0.225, 0.062, 'rubberMat'], [0.16, 0.03, 'fireRed']]);

  // ---- two slanting shelves of dumbbells
  const x0 = 53.62;
  const x1 = 58.18;
  for (const x of [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05]) {
    gb.shape('metal', soft(0.07, 0.05, 0.62, [x, mat + 0.025, 7.94]));
    gb.shape('metal', rod([x, mat + 0.04, 8.12], [x, mat + 0.92, 8.2], 0.034, 8));
    for (const h of [0.34, 0.76]) gb.shape('metal', rod([x, mat + h, 7.72], [x, mat + h + 0.1, 8.16], 0.024, 8));
  }
  for (const [h, first] of [[0.34, 7], [0.76, 0]] as const) {
    for (const [z, up] of [[7.77, 0.036], [7.99, 0.086]] as const) gb.shape('rail', soft(x1 - x0, 0.016, 0.11, [(x0 + x1) / 2, mat + h + up, z], 0.004));
    gb.shape('metal', soft(x1 - x0, 0.05, 0.012, [(x0 + x1) / 2, mat + h + 0.05, 7.708], 0.004));
    const n = first ? 9 : 13;
    for (let i = 0; i < n; i++) {
      const k = first + (i >> 1);
      const r = 0.04 + k * 0.0042;
      const x = x0 + 0.24 + ((x1 - x0 - 0.48) * i) / (n - 1);
      // the pair in the middle would stand in the upright
      dumbbell(gb, x, mat + h + 0.07 + r * 0.87, 7.88, r, 0.24 + k * 0.011);
    }
  }
  // ---- three kettlebells
  [0.075, 0.09, 0.105].forEach((r, i) => {
    const x = 52.95;
    const z = 7.1 + i * 0.36;
    const m = ['fireRed', 'lockerBlue', 'rubberMat'][i];
    gb.shape(m, lathe([[0, 0], [r * 0.72, 0], [r * 0.95, r * 0.5], [r, r * 0.95], [r * 0.9, r * 1.45], [r * 0.6, r * 1.82], [0, r * 1.95]], 20).translate(x, mat, z));
    gb.shape('metal', new THREE.TorusGeometry(r * 0.62, 0.016, 8, 18, Math.PI * 1.24).rotateZ(-Math.PI * 0.12).translate(x, mat + r * 2.12, z));
  });
  gb.addCol(53.6, 7.65, 58.2, 8.25, y, y + 1.1);
}

// ---------------------------------------------------------------- kitchen

/** The cooks' side of the canteen: refrigerators, a worktop over cupboards and a big gas range; then the front of the serving line. */
export function buildKitchenLine(gb: GeometryBuilder, y: number): void {
  const back = -34.4;
  const front = -33.4;
  const bar = (x0: number, x1: number, h: number, z: number, m = 'metal') => {
    gb.shape(m, rod([x0, y + h, z + 0.035], [x1, y + h, z + 0.035], 0.009, 8));
    for (const x of [x0 + 0.02, x1 - 0.02]) gb.shape(m, rod([x, y + h, z], [x, y + h, z + 0.035], 0.007, 6));
  };
  // ---- two refrigerators of two doors
  for (const x0 of [-64.8, -62.88]) {
    const w = 1.88;
    gb.box(x0 + 0.02, y + 0.1, back, x0 + w - 0.02, y + 2.05, front - 0.05, 'lockerGrey');
    gb.box(x0 + 0.05, y, back, x0 + w - 0.05, y + 0.1, front - 0.12, 'metal');
    for (const s of [0, 1]) {
      const cx = x0 + w * (0.25 + 0.5 * s);
      gb.shape('lockerGrey', soft(w / 2 - 0.016, 1.64, 0.05, [cx, y + 0.95, front - 0.022], 0.012));
      const hx = x0 + w / 2 + (s ? 0.07 : -0.07);
      gb.shape('metal', rod([hx, y + 0.78, front + 0.045], [hx, y + 1.32, front + 0.045], 0.012, 10));
      for (const h of [0.8, 1.3]) gb.shape('metal', rod([hx, y + h, front], [hx, y + h, front + 0.045], 0.009, 6));
      for (const h of [0.24, 1.66]) gb.shape('rail', soft(0.05, 0.05, 0.02, [x0 + (s ? w - 0.04 : 0.04), y + h, front + 0.008], 0.005));
    }
    // motor behind a grille, with the thermometer
    gb.shape('lockerGrey', soft(w - 0.016, 0.24, 0.05, [x0 + w / 2, y + 1.91, front - 0.022], 0.012));
    for (let i = 0; i < 6; i++) gb.box(x0 + 0.16, y + 1.84 + i * 0.026, front + 0.002, x0 + w - 0.62, y + 1.85 + i * 0.026, front + 0.006, 'metal');
    gb.shape('metal', soft(0.2, 0.09, 0.012, [x0 + w - 0.28, y + 1.91, front + 0.006], 0.004));
  }

  // ---- cupboards under a steel worktop, the range between them
  const range: Pt = [-58.35, -56.35];
  for (const [a, b] of [[-60.2, range[0]], [range[1], -51.5]] as Pt[]) {
    gb.box(a, y + 0.1, back, b, y + 0.86, front - 0.04, 'lockerGrey');
    gb.box(a + 0.03, y, back, b - 0.03, y + 0.1, front - 0.11, 'metal');
    gb.shape('rail', soft(b - a, 0.04, front - back + 0.03, [(a + b) / 2, y + 0.88, (back + front) / 2 + 0.015], 0.008));
    gb.box(a, y + 0.9, back, b, y + 1.0, back + 0.02, 'rail');
    const n = Math.round((b - a) / 0.6);
    const w = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const cx = a + w * (i + 0.5);
      gb.shape('lockerGrey', soft(w - 0.014, 0.15, 0.024, [cx, y + 0.775, front - 0.03], 0.005));
      gb.shape('lockerGrey', soft(w - 0.014, 0.56, 0.024, [cx, y + 0.405, front - 0.03], 0.005));
      bar(cx - 0.11, cx + 0.11, 0.785, front - 0.018);
      bar(cx - 0.11, cx + 0.11, 0.625, front - 0.018);
    }
  }
  const [r0, r1] = range;
  const rw = r1 - r0;
  gb.box(r0 + 0.01, y + 0.1, back, r1 - 0.01, y + 0.88, front, 'rail');
  gb.box(r0 + 0.05, y, back, r1 - 0.05, y + 0.1, front - 0.09, 'metal');
  gb.shape('metal', soft(rw - 0.02, 0.03, front - back + 0.02, [(r0 + r1) / 2, y + 0.89, (back + front) / 2 + 0.01], 0.006));
  gb.box(r0 + 0.01, y + 0.9, back, r1 - 0.01, y + 1.22, back + 0.03, 'rail');
  gb.shape('metal', soft(rw - 0.06, 0.12, 0.02, [(r0 + r1) / 2, y + 0.8, front + 0.008], 0.005));
  for (let i = 0; i < 8; i++) {
    const x = r0 + 0.17 + (i * (rw - 0.34)) / 7;
    gb.shape('lockerGrey', lathe([[0.029, 0], [0.025, 0.006], [0.021, 0.028], [0, 0.03]], 14).rotateX(Math.PI / 2).translate(x, y + 0.8, front + 0.018));
    gb.box(x - 0.003, y + 0.803, front + 0.048, x + 0.003, y + 0.823, front + 0.05, 'fireRed');
  }
  for (const s of [0, 1]) {
    const cx = r0 + rw * (0.25 + 0.5 * s);
    gb.shape('lockerGrey', soft(rw / 2 - 0.05, 0.56, 0.035, [cx, y + 0.42, front + 0.016], 0.01));
    gb.shape('metal', soft(rw / 2 - 0.3, 0.26, 0.012, [cx, y + 0.38, front + 0.034], 0.005));
    bar(cx - 0.34, cx + 0.34, 0.62, front + 0.034, 'rail');
  }
  // burners under cast iron grates
  for (let i = 0; i < 4; i++)
    for (const z of [back + 0.3, back + 0.73]) {
      const x = r0 + 0.28 + (i * (rw - 0.56)) / 3;
      gb.shape('metal', lathe([[0.066, 0], [0.062, 0.014], [0.046, 0.016], [0.04, 0.026], [0, 0.026]], 20).translate(x, y + 0.905, z));
      const g = y + 0.945;
      for (const s of [-1, 1]) {
        gb.box(x - 0.2, g, z + s * 0.19 - 0.007, x + 0.2, g + 0.014, z + s * 0.19 + 0.007, 'rubberMat');
        gb.box(x + s * 0.2 - 0.007, y + 0.905, z - 0.197, x + s * 0.2 + 0.007, g + 0.014, z + 0.197, 'rubberMat');
        gb.box(x + s * 0.12 - 0.08, g, z - 0.006, x + s * 0.12 + 0.08, g + 0.014, z + 0.006, 'rubberMat');
        gb.box(x - 0.006, g, z + s * 0.12 - 0.07, x + 0.006, g + 0.014, z + s * 0.12 + 0.07, 'rubberMat');
      }
    }

  // ---- the serving line seen by the children: panels, a dark plinth, three tubes for the trays
  const s0 = -64.5;
  const s1 = -48.5;
  const face = -29.1;
  gb.box(s0, y + 0.1, -29.8, s1, y + 0.89, face - 0.02, { d: 'white', pz: 'metal' });
  gb.box(s0 + 0.03, y, -29.77, s1 - 0.03, y + 0.1, face - 0.07, 'metal');
  gb.shape('rail', soft(s1 - s0 + 0.03, 0.035, 0.73, [(s0 + s1) / 2, y + 0.9025, -29.45], 0.008));
  const n = 16;
  for (let i = 0; i < n; i++) {
    const w = (s1 - s0) / n;
    gb.shape('chairB', soft(w - 0.012, 0.68, 0.03, [s0 + w * (i + 0.5), y + 0.47, face - 0.015], 0.006));
  }
  for (const z of [0.09, 0.2, 0.31]) gb.shape('rail', rod([s0, y + 0.845, face + z], [s1, y + 0.845, face + z], 0.014, 10));
  for (let i = 0; i <= 8; i++) {
    const x = s0 + 0.06 + ((s1 - s0 - 0.12) * i) / 8;
    gb.shape('metal', soft(0.03, 0.03, 0.33, [x, y + 0.818, face + 0.165], 0.005));
    gb.shape('metal', rod([x, y + 0.6, face], [x, y + 0.81, face + 0.26], 0.011, 8));
  }
}

/** The librarian's counter: an oak top over white panels with upright slats towards the readers. */
export function buildLibraryCounter(gb: GeometryBuilder, y: number): void {
  const h = 0.98;
  // body and plinth of the long and the short arm
  for (const [x0, z0, x1, z1] of [[-51.25, -15.45, -50.4, -12.6], [-50.4, -13.25, -49.2, -12.6]]) {
    const west = x0 < -51;
    gb.box(x0 + (west ? 0.03 : 0), y + 0.08, z0 + 0.03, x1, y + h - 0.045, z1, 'white');
    gb.box(x0 + (west ? 0.07 : 0), y, z0 + 0.07, x1 - 0.03, y + 0.08, z1, 'metal');
  }
  const slat = (x0: number, z0: number, x1: number, z1: number) => gb.box(x0, y + 0.085, z0, x1, y + h - 0.05, z1, 'benchWood');
  for (let z = -15.43; z < -13.25; z += 0.075) slat(-51.25, z, -51.22, z + 0.045);
  for (let x = -51.23; x < -50.43; x += 0.075) slat(x, -15.45, x + 0.045, -15.42);
  // drawers on the librarian's side
  for (const z of [-14.95, -13.75])
    for (let i = 0; i < 3; i++) {
      gb.shape('lockerGrey', soft(0.022, 0.26, 0.42, [-50.392, y + 0.235 + i * 0.275, z], 0.005));
      gb.shape('metal', rod([-50.362, y + 0.3 + i * 0.275, z - 0.07], [-50.362, y + 0.3 + i * 0.275, z + 0.07], 0.007, 8));
    }
  // the top overhangs on the readers' side
  const t = 0.045;
  gb.box(-51.28, y + h - t, -15.48, -50.38, y + h, -12.6, 'desk');
  gb.box(-50.38, y + h - t, -13.27, -49.2, y + h, -12.6, 'desk');
  gb.addCol(-51.25, -15.45, -50.4, -12.6, y, y + 1.15);
  gb.addCol(-50.4, -13.25, -49.2, -12.6, y, y + 1.15);
}
