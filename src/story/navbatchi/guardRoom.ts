import * as THREE from 'three';
import { loadProp } from './models';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SharedMaterials } from './corridorModule';
import { buildPlant, buildRadiator, buildExitSign, buildFireCabinet, type PropMaterials } from './props';
import {
  makeCctvScreen,
  makeCertificates,
  makeClockFace,
  makeExitSignFace,
  makeIkat,
  makeKeyBoard,
  makeExhibitCard,
  makeNightWindow,
  makeOldPhoto,
  makePlaque,
  makePaper,
  makeRegisterPage,
  makeRoomPlate,
  makeSchoolFlag,
  makeUzFlag,
} from './canvasArt';

/**
 * Prologue: the ground floor of the real school, around the main entrance (same plan as the 3D school map):
 * entrance vestibule and two-storey lobby with the two ikat columns, the guard's small room on the left
 * as you come in (its door faces the classroom corridor), the corridor, the lift, the admin gallery with
 * the two flags, and the open central staircase on the north side of the corridor.
 * Coordinates are the school's own (x east, z towards the entrance), floor at y = 0, shifted to ROOM_ORIGIN.
 */
export const ROOM_ORIGIN = new THREE.Vector3(0, 0, 60);
const CH = 3.25; // corridor ceiling
const AH = 6.75; // lobby and stairwell (two storeys)

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GuardRoomHandle {
  group: THREE.Group;
  lights: THREE.PointLight[];
  walkRects: Rect[];
  obstacles: Rect[];
  start: { x: number; z: number; yaw: number };
  guardSpot: { x: number; z: number; rotY: number };
  /** True once you have stepped onto the first flight of the central stairs (world coords). */
  onStairs: (x: number, z: number) => boolean;
  /** Point at the foot of the stairs for the objective marker (world coords). */
  stairsMark: { x: number; z: number };
  /** Chapter 2: the school museum behind door 110 (world coords). Closed and hidden in chapter 1. */
  museum: {
    group: THREE.Group;
    walkRects: Rect[];
    obstacles: Rect[];
    /** The empty shelf where the old bell stood, and where you stand to look at it. */
    shelf: THREE.Vector3;
    /** Tursunoy opa among her boxes, facing the door. */
    spot: { x: number; z: number; rotY: number };
    setOpen: (open: boolean) => void;
  };
}

interface Opening {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

function tiled(w: number, h: number, tile: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (h / tile));
  return g;
}

export function buildGuardRoom(mats: SharedMaterials, props: PropMaterials): GuardRoomHandle {
  const g = new THREE.Group();
  g.position.copy(ROOM_ORIGIN);
  const add = <T extends THREE.Object3D>(m: T): T => {
    g.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return add(m);
  };
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.55 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.35, metalness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.25, metalness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false });
  const nightGlass = new THREE.MeshBasicMaterial({ map: makeNightWindow(false) });
  const marble = new THREE.MeshStandardMaterial({ color: 0xd8c7a6, roughness: 0.35 });

  /** One face of a wall (plane), two-tone at 1.25 m, from y0 to y1. Along x when z0 == z1, else along z. */
  const face = (x0: number, z0: number, x1: number, z1: number, n: 1 | -1, y0: number, y1: number, upperOnly = false) => {
    const alongX = Math.abs(z1 - z0) < 1e-6;
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-3 || y1 - y0 < 1e-3) return;
    const mk = (mat: THREE.Material, ya: number, yb: number) => {
      if (yb - ya < 1e-3) return;
      const p = new THREE.Mesh(tiled(len, yb - ya, 2), mat);
      p.position.set((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2);
      p.rotation.y = alongX ? (n > 0 ? 0 : Math.PI) : n > 0 ? Math.PI / 2 : -Math.PI / 2;
      add(p);
    };
    if (upperOnly) {
      mk(mats.wallUpper, y0, y1);
      return;
    }
    mk(mats.wallLower, y0, Math.min(1.25, y1));
    mk(mats.wallUpper, Math.max(1.25, y0), y1);
    if (y0 < 1.25 && y1 > 1.25) {
      const off = 0.012 * n;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.024, 0.04, alongX ? 0.024 : len), mats.skirting);
      rail.position.set((x0 + x1) / 2 + (alongX ? 0 : off), 1.25, (z0 + z1) / 2 + (alongX ? off : 0));
      add(rail);
    }
    if (y0 < 0.01) {
      const off = 0.012 * n;
      const sk = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.024, 0.09, alongX ? 0.024 : len), mats.skirting);
      sk.position.set((x0 + x1) / 2 + (alongX ? 0 : off), 0.045, (z0 + z1) / 2 + (alongX ? off : 0));
      add(sk);
    }
  };
  /** Wall with rectangular openings, built as strips around them. `a` runs along x or z. */
  const wall = (along: 'x' | 'z', c: number, a0: number, a1: number, n: 1 | -1, top: number, ops: Opening[] = []) => {
    const P = (a: number) => (along === 'x' ? [a, c] : [c, a]) as [number, number];
    const sorted = ops.slice().sort((p, q) => p.a - q.a);
    let cur = a0;
    for (const o of sorted) {
      if (o.a > cur) face(...P(cur), ...P(o.a), n, 0, top);
      face(...P(o.a), ...P(o.b), n, 0, o.y0);
      face(...P(o.a), ...P(o.b), n, o.y1, top, o.y1 > 1.25);
      cur = o.b;
    }
    if (cur < a1) face(...P(cur), ...P(a1), n, 0, top);
  };
  const floor = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material = mats.floor, y = 0) => {
    const f = new THREE.Mesh(tiled(x1 - x0, z1 - z0, 2), mat);
    f.rotation.x = -Math.PI / 2;
    f.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    add(f);
  };
  const ceiling = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    const c = new THREE.Mesh(tiled(x1 - x0, z1 - z0, 2), mats.ceiling);
    c.rotation.x = Math.PI / 2;
    c.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    add(c);
  };
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 1.3 });
  const lights: THREE.PointLight[] = [];
  const lamp = (x: number, z: number, y: number, i = 6, dist = 9, color = 0xf2f5ff) => {
    box(1.2, 0.04, 0.3, panelMat, x, y - 0.02, z);
    const l = new THREE.PointLight(color, i, dist, 2);
    l.position.set(x, y - 0.5, z);
    add(l);
    lights.push(l);
  };
  const plate = (num: string, x: number, z: number, rotY: number) => {
    const p = makeRoomPlate();
    p.set(num);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshStandardMaterial({ map: p.texture, roughness: 0.5 }));
    m.position.set(x, 2.0, z);
    m.rotation.y = rotY;
    add(m);
  };
  /** Classroom door set in a wall: frame, wooden leaf with a glass slit, lever. */
  const classDoor = (along: 'x' | 'z', c: number, a: number, b: number, n: 1 | -1) => {
    const w = b - a, mid = (a + b) / 2;
    const P = (u: number, y: number, off: number) => (along === 'x' ? new THREE.Vector3(u, y, c + off * n) : new THREE.Vector3(c + off * n, y, u));
    const mk = (sw: number, sh: number, sd: number, mat: THREE.Material, u: number, y: number, off: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? sw : sd, sh, along === 'x' ? sd : sw), mat);
      m.position.copy(P(u, y, off));
      add(m);
    };
    mk(w, 2.1, 0.05, mats.wood, mid, 1.05, -0.03);
    mk(0.08, 2.16, 0.1, mats.frame, a - 0.04, 1.08, 0);
    mk(0.08, 2.16, 0.1, mats.frame, b + 0.04, 1.08, 0);
    mk(w + 0.16, 0.08, 0.1, mats.frame, mid, 2.18, 0);
    mk(0.16, 0.7, 0.055, mats.doorGlass, mid + w * 0.22, 1.45, -0.02);
    mk(0.12, 0.02, 0.04, props.chrome, b - 0.12, 1.0, 0.02);
  };

  // ======================================================= floors and ceilings
  floor(-14, 14, -1.7, 1.7);
  floor(-6, 6, 1.6, 7.35);
  const inlay = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 4.8), new THREE.MeshStandardMaterial({ color: 0x3b3a38, roughness: 0.35 }));
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.set(0, 0.004, 4.4);
  add(inlay);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.32, 48), marble);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.006, 4.4);
  add(ring);
  floor(1.6, 6.5, -7.35, -1.7);
  floor(-1.6, 1.6, -5.7, -1.7);
  ceiling(-14, 14, -1.7, 1.6, CH);
  ceiling(-6, 6, 1.6, 7.35, AH);
  ceiling(1.6, 6.5, -7.35, -1.7, AH);
  ceiling(-1.6, 1.6, -5.7, -1.7, CH);

  // ======================================================= corridor walls
  // north side: classrooms, lift, admin gallery, central stairs
  wall('x', -1.6, -14, -6.42, 1, CH, [{ a: -12.4, b: -11.1, y0: 0, y1: 2.1 }]);
  wall('x', -1.6, -4.4, -1.6, 1, CH);
  wall('x', -1.6, 6.5, 14, 1, CH);
  face(-6.42, -1.6, -4.4, -1.6, 1, 2.2, CH, true);
  face(-1.6, -1.6, 1.6, -1.6, 1, 2.6, CH, true);
  // south side: classrooms west and east of the lobby
  wall('x', 1.6, -14, -6, -1, CH);
  wall('x', 1.6, 6, 14, -1, CH);
  wall('z', -14, -1.7, 1.7, 1, CH);
  wall('z', 14, -1.7, 1.7, -1, CH);
  classDoor('x', 1.6, -12.3, -11.0, -1);
  plate('103', -10.75, 1.57, Math.PI);
  classDoor('x', 1.6, 6.95, 8.1, -1);
  plate('113', 8.35, 1.57, Math.PI);
  classDoor('x', -1.6, 7.05, 8.35, 1);
  plate('111', 8.6, -1.57, 0);
  plate('110', -10.85, -1.57, 0);
  // lift: brushed steel doors, call buttons
  {
    face(-6.42, -1.6, -6.42, -2.1, 1, 0, CH, true);
    face(-4.4, -2.1, -4.4, -1.6, -1, 0, CH, true);
    box(2.0, 2.2, 0.04, steel, -5.41, 1.1, -2.1);
    box(0.012, 2.15, 0.05, props.darkPlastic, -5.41, 1.08, -2.08);
    box(2.1, 0.1, 0.08, alu, -5.41, 2.25, -2.05);
    box(0.1, 0.22, 0.03, alu, -4.2, 1.15, -1.58);
    for (const dy of [0.05, -0.05]) {
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9ad0ff, emissiveIntensity: 0.6 }));
      b.position.set(-4.2, 1.15 + dy, -1.563);
      add(b);
    }
  }
  // fire cabinet and radiator along the corridor
  const fire = buildFireCabinet(props);
  fire.group.position.set(-8.6, 0, 1.6);
  fire.group.rotation.y = Math.PI;
  add(fire.group);
  const radC = buildRadiator(props, 10);
  radC.position.set(10.6, 0, 1.58);
  radC.rotation.y = Math.PI;
  add(radC);
  const exitTex = makeExitSignFace();
  for (const [x, ry] of [
    [-13.2, Math.PI / 2],
    [13.2, -Math.PI / 2],
  ] as const) {
    const ex = buildExitSign(props, exitTex);
    ex.position.set(x, CH - 0.4, 0);
    ex.rotation.y = ry;
    add(ex);
  }
  for (const x of [-6, 0, 6]) lamp(x, 0, CH, 5.5);
  lamp(12, 0, CH, 2.5);
  lamp(-12, 0, CH, 2.5);

  // ======================================================= admin gallery (certificates) with the two flags
  wall('z', -1.6, -5.7, -1.7, 1, CH);
  wall('z', 1.6, -5.7, -1.7, -1, CH);
  const certMat = new THREE.MeshStandardMaterial({ map: makeCertificates(), roughness: 0.6 });
  for (const [x, ry] of [
    [-1.585, Math.PI / 2],
    [1.585, -Math.PI / 2],
  ] as const) {
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), certMat);
    cm.position.set(x, 1.6, -3.9);
    cm.rotation.y = ry;
    add(cm);
  }
  // closed double door at the end of the gallery
  face(-1.6, -5.7, 1.6, -5.7, 1, 2.35, CH, true);
  box(1.0, 2.3, 0.05, white, -0.52, 1.15, -5.68);
  box(1.0, 2.3, 0.05, white, 0.52, 1.15, -5.68);
  box(0.6, 2.35, 0.06, mats.wallUpper, -1.3, 1.17, -5.7);
  box(0.6, 2.35, 0.06, mats.wallUpper, 1.3, 1.17, -5.7);
  for (const sx of [-1, 1]) box(0.02, 0.18, 0.04, props.chrome, sx * 0.08, 1.05, -5.64);
  // the two ceremonial flags flanking the gallery mouth
  const flagPole = (x: number, z: number, tex: THREE.Texture, yaw: number) => {
    const fg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 10), new THREE.MeshStandardMaterial({ color: 0xd9b55a, roughness: 0.3, metalness: 0.9 }));
    pole.position.y = 1.25;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), pole.material);
    tip.position.y = 2.52;
    const baseM = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 18), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 }));
    baseM.position.y = 0.04;
    // cloth hanging in folds: a pleated strip
    const cloth = new THREE.PlaneGeometry(0.55, 1.15, 10, 8);
    const pos = cloth.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.275, v = pos.getY(i);
      pos.setZ(i, Math.sin(u * 22) * 0.035 * (0.4 + u * 1.2));
      pos.setX(i, pos.getX(i) * (0.55 + (0.575 - v) * 0.25));
    }
    cloth.computeVertexNormals();
    const fl = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
    fl.position.set(0.3, 1.88, 0);
    fg.add(pole, tip, baseM, fl);
    fg.position.set(x, 0, z);
    fg.rotation.y = yaw;
    add(fg);
  };
  flagPole(-1.3, -2.3, makeSchoolFlag(), 0.25);
  flagPole(1.3, -2.55, makeUzFlag(), Math.PI - 0.25);

  // ======================================================= central open staircase (north of the corridor)
  wall('z', 1.6, -7.35, -5.7, 1, AH);
  face(1.6, -5.7, 1.6, -1.7, 1, CH, AH, true);
  // the gallery's east wall is also the stair's west wall: give it its stair-side face
  face(1.62, -5.7, 1.62, -1.7, 1, 0, CH);
  wall('z', 6.5, -7.35, -1.7, -1, AH);
  wall('x', -7.35, 1.6, 6.5, 1, AH, [{ a: 2.9, b: 5.3, y0: 4.6, y1: 5.6 }]);
  {
    const hw = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), nightGlass);
    hw.position.set(4.1, 5.1, -7.4);
    add(hw);
  }
  face(1.6, -1.6, 6.5, -1.6, -1, CH, AH, true); // bulkhead above the stair opening, seen from the stairs
  const stairMat = new THREE.MeshStandardMaterial({ color: 0xbdb6a8, roughness: 0.45 });
  const nosing = new THREE.MeshStandardMaterial({ color: 0x3a3a38, roughness: 0.6 });
  const N = 11, RISE = 1.75 / N, RUN = 3 / N;
  const X0 = 1.7, X1 = 6.4, XM = 4.05;
  for (let i = 0; i < N; i++) {
    const top = RISE * (i + 1);
    const z = -3 - RUN * i;
    box(XM - 0.1 - X0, top, RUN, stairMat, (X0 + XM - 0.1) / 2, top / 2, z - RUN / 2);
    box(XM - 0.1 - X0, 0.012, 0.03, nosing, (X0 + XM - 0.1) / 2, top + 0.006, z - 0.015);
  }
  box(X1 - X0, 0.24, 1.2, stairMat, (X0 + X1) / 2, 1.75 - 0.12, -6.6);
  box(X1 - X0, 1.51, 0.02, stairMat, (X0 + X1) / 2, 0.75, -7.21).visible = false;
  for (let i = 0; i < N; i++) {
    const top = 1.75 + RISE * (i + 1);
    const z = -6 + RUN * i;
    box(X1 - XM - 0.1, 0.18, RUN, stairMat, (XM + 0.1 + X1) / 2, top - 0.09, z + RUN / 2);
    box(X1 - XM - 0.1, 0.012, 0.03, nosing, (XM + 0.1 + X1) / 2, top + 0.006, z + RUN - 0.015);
  }
  // glass balustrade with a steel top rail between the two flights
  {
    const len = Math.hypot(3, 1.75);
    const ang = Math.atan2(1.75, 3);
    const mkRail = (x: number, yA: number, zA: number, yB: number, zB: number) => {
      const midY = (yA + yB) / 2 + 0.5, midZ = (zA + zB) / 2;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.9), glass);
      pane.position.set(x, midY, midZ);
      pane.rotation.set(0, Math.PI / 2, 0);
      pane.rotateZ(zB < zA ? ang : -ang);
      add(pane);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 10), steel);
      top.position.set(x, midY + 0.47, midZ);
      top.rotation.x = Math.PI / 2 - (zB < zA ? -ang : ang);
      add(top);
    };
    mkRail(XM - 0.13, 0, -3, 1.75, -6);
    // soffit under the upper flight, so it reads as a solid concrete flight
    const sof = new THREE.Mesh(new THREE.BoxGeometry(X1 - XM - 0.1, 0.16, len), stairMat);
    sof.position.set((XM + 0.1 + X1) / 2, 1.75 + 0.875 - 0.2, -4.5);
    sof.rotation.x = -ang;
    add(sof);
    mkRail(XM + 0.13, 1.75, -6, 3.5, -3);
    // wall handrail on the outer side of the first flight
    const hr = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 10), steel);
    hr.position.set(X0 + 0.08, 0.94 + 0.875, -4.5);
    hr.rotation.x = Math.PI / 2 + ang;
    add(hr);
  }
  lamp(4.05, -4.6, AH, 5, 10, 0xe6ecff);

  // ======================================================= lobby (two storeys) and entrance
  wall('z', -6, 1.6, 7.35, 1, AH);
  wall('z', 6, 1.6, 7.35, -1, AH);
  // front: glass bays and the entrance door, two storeys high
  const frontOps: Opening[] = [
    { a: -5.3, b: -2.3, y0: 0.35, y1: 2.95 },
    { a: -1.6, b: 1.6, y0: 0, y1: 2.6 },
    { a: 2.3, b: 5.3, y0: 0.35, y1: 2.95 },
  ];
  wall('x', 7.35, -6, 6, -1, CH, frontOps);
  wall('x', 7.35, -6, 6, -1, AH, []);
  for (const o of frontOps) {
    const gpl = new THREE.Mesh(new THREE.PlaneGeometry(o.b - o.a, o.y1 - o.y0), nightGlass);
    gpl.position.set((o.a + o.b) / 2, (o.y0 + o.y1) / 2, 7.4);
    gpl.rotation.y = Math.PI;
    add(gpl);
    for (const xx of [o.a, o.b, (o.a + o.b) / 2]) box(0.05, o.y1 - o.y0, 0.06, alu, xx, (o.y0 + o.y1) / 2, 7.33);
    box(o.b - o.a, 0.05, 0.06, alu, (o.a + o.b) / 2, o.y1, 7.33);
    if (o.y0 > 0) box(o.b - o.a, 0.05, 0.06, alu, (o.a + o.b) / 2, o.y0, 7.33);
  }
  // upper bays (2nd storey of the lobby)
  for (const [a, b] of [
    [-5.5, -2.2],
    [-1.8, 1.8],
    [2.2, 5.5],
  ]) {
    const gpl = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 2.9), nightGlass);
    gpl.position.set((a + b) / 2, 3.5 + 1.6, 7.33);
    gpl.rotation.y = Math.PI;
    add(gpl);
    box(b - a, 0.06, 0.06, alu, (a + b) / 2, 3.5 + 0.15, 7.3);
  }
  // vestibule: aluminium and glass box with inner doors
  {
    const tz0 = 5.66, tz1 = 7.22, tx = 1.82, tTop = 2.66;
    for (const sx of [-tx, tx]) {
      box(0.07, tTop, 0.06, alu, sx, tTop / 2, tz0 + 0.03);
      box(0.07, tTop, 0.06, alu, sx, tTop / 2, tz1 - 0.03);
      box(0.07, 0.14, tz1 - tz0, alu, sx, 0.07, (tz0 + tz1) / 2);
      box(0.07, 0.08, tz1 - tz0, alu, sx, tTop - 0.04, (tz0 + tz1) / 2);
      box(0.024, tTop - 0.22, tz1 - tz0 - 0.12, glass, sx, tTop / 2, (tz0 + tz1) / 2);
    }
    box(tx * 2 + 0.08, 0.08, tz1 - tz0 + 0.08, alu, 0, tTop + 0.04, (tz0 + tz1) / 2);
    for (const sx of [-1, 1]) {
      box(0.3, tTop, 0.07, alu, sx * 1.67, tTop / 2, tz0);
      box(1.46, 2.5, 0.03, glass, sx * 0.76, 1.27, tz0);
      box(0.05, 2.54, 0.06, alu, sx * 1.5, 1.27, tz0);
      box(0.05, 2.54, 0.06, alu, sx * 0.03, 1.27, tz0);
      box(0.03, 0.5, 0.05, steel, sx * 0.14, 1.1, tz0 - 0.05);
    }
    box(1.48, 0.05, 0.06, alu, 0, 2.54, tz0);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.2), new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.95 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.008, 6.45);
    add(mat);
  }
  // balcony fascia of the 2nd floor with a clock, and the railing above it
  box(12, 0.86, 0.22, white, 0, 3.5 - 0.43, 1.61);
  {
    const ck = new THREE.Group();
    const faceC = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ map: makeClockFace(), roughness: 0.5 }));
    const rimC = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.02, 8, 40), props.darkPlastic);
    const hm = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.19, 0.006), hm);
    hh.geometry.translate(0, 0.095, 0);
    hh.rotation.z = -((10 + 4 / 60) / 12) * Math.PI * 2;
    hh.position.z = 0.006;
    const mh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.28, 0.006), hm);
    mh.geometry.translate(0, 0.14, 0);
    mh.rotation.z = -(4 / 60) * Math.PI * 2;
    mh.position.z = 0.01;
    ck.add(faceC, rimC, hh, mh);
    ck.position.set(0, 3.08, 1.73);
    add(ck);
  }
  for (const y of [3.84, 4.12, 4.45]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 11.9, 8), steel);
    r.rotation.z = Math.PI / 2;
    r.position.set(0, y, 1.78);
    add(r);
  }
  for (let x = -5.9; x <= 5.95; x += 1.18) box(0.03, 0.95, 0.03, steel, x, 3.5 + 0.47, 1.78);
  // the two tall white columns with ikat inlays
  for (const [cx, kind] of [
    [-3.0, 'atlas'],
    [2.4, 'adras'],
  ] as const) {
    box(0.6, AH, 0.6, white, cx + 0.3, AH / 2, 2.04);
    box(0.68, 0.42, 0.68, marble, cx + 0.3, 0.21, 2.04);
    const ik = new THREE.Mesh(new THREE.PlaneGeometry(0.44, AH - 0.5), new THREE.MeshStandardMaterial({ map: makeIkat(kind), roughness: 0.7 }));
    ik.position.set(cx + 0.3, 0.44 + (AH - 0.5) / 2, 2.345);
    add(ik);
  }
  for (const [x, z] of [
    [-2.72, 2.72],
    [2.72, 2.72],
    [5.3, 6.6],
  ]) {
    const p = buildPlant(props);
    p.position.set(x, 0, z);
    p.scale.setScalar(1.35);
    add(p);
  }
  const lobbyL1 = new THREE.PointLight(0xf2f5ff, 5, 11, 2);
  lobbyL1.position.set(-3, 5.9, 4.4);
  const lobbyL2 = new THREE.PointLight(0xf2f5ff, 5, 11, 2);
  lobbyL2.position.set(3, 5.9, 4.4);
  add(lobbyL1);
  add(lobbyL2);
  lights.push(lobbyL1, lobbyL2);
  box(1.2, 0.04, 0.3, panelMat, -3, AH - 0.02, 4.4);
  box(1.2, 0.04, 0.3, panelMat, 3, AH - 0.02, 4.4);

  // ======================================================= the guard's room: on the left as you come in
  const RX0 = -6, RX1 = -3.4, RZ0 = 2.6, RZ1 = 5.6, RH = CH;
  const DA = -4.95, DB = -3.95; // door on the corridor side
  const WA = 3.7, WB = 5.0; // window to the lobby
  // outside faces
  wall('x', RZ0, RX0, RX1, -1, RH, [{ a: DA, b: DB, y0: 0, y1: 2.1 }]);
  wall('z', RX1, RZ0, RZ1, 1, RH, [{ a: WA, b: WB, y0: 1.0, y1: 2.05 }]);
  wall('x', RZ1, RX0, RX1, 1, RH);
  // inside faces
  wall('x', RZ0 + 0.12, RX0, RX1 - 0.12, 1, RH, [{ a: DA, b: DB, y0: 0, y1: 2.1 }]);
  wall('z', RX1 - 0.12, RZ0 + 0.12, RZ1 - 0.12, -1, RH, [{ a: WA, b: WB, y0: 1.0, y1: 2.05 }]);
  wall('x', RZ1 - 0.12, RX0, RX1 - 0.12, -1, RH);
  // wall thickness at the openings and the roof slab
  box(DB - DA, 0.02, 0.12, mats.frame, (DA + DB) / 2, 2.1, RZ0 + 0.06);
  box(0.06, 2.1, 0.14, mats.frame, DA - 0.03, 1.05, RZ0 + 0.06);
  box(0.06, 2.1, 0.14, mats.frame, DB + 0.03, 1.05, RZ0 + 0.06);
  box(0.12, 0.02, WB - WA, white, RX1 - 0.06, 1.0, (WA + WB) / 2);
  box(0.12, 0.02, WB - WA, white, RX1 - 0.06, 2.05, (WA + WB) / 2);
  box(0.06, 1.05, 0.06, alu, RX1 - 0.06, 1.525, (WA + WB) / 2);
  box(0.02, 1.0, WB - WA - 0.04, glass, RX1 - 0.06, 1.525, (WA + WB) / 2);
  box(RX1 - RX0 + 0.05, 0.14, RZ1 - RZ0 + 0.05, white, (RX0 + RX1) / 2, RH + 0.07, (RZ0 + RZ1) / 2);
  floor(RX0, RX1 - 0.12, RZ0 + 0.12, RZ1 - 0.12, mats.wood, 0.006);
  ceiling(RX0, RX1 - 0.12, RZ0 + 0.12, RZ1 - 0.12, RH - 0.01);
  // door leaf standing open into the corridor side
  const leaf = box(0.04, 2.08, DB - DA - 0.02, mats.wood, DA + 0.02, 1.04, RZ0 - 0.48);
  leaf.rotation.y = 0;

  // desk against the back (south) wall, guard stands in front of it
  const deskZ = RZ1 - 0.12 - 0.34;
  box(1.6, 0.04, 0.66, mats.wood, -5.15, 0.76, deskZ);
  box(0.03, 0.72, 0.62, mats.darkWood, -5.92, 0.38, deskZ);
  box(0.03, 0.72, 0.62, mats.darkWood, -4.38, 0.38, deskZ);
  box(1.5, 0.5, 0.03, mats.darkWood, -5.15, 0.5, deskZ + 0.3);
  // tea set
  const potMat = new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.25 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2a5aa8, roughness: 0.3 });
  {
    const tp = new THREE.Group();
    const bd = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), potMat);
    bd.scale.y = 0.85;
    bd.position.y = 0.07;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.006, 6, 24), blueMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.07;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.02, 16), blueMat);
    lid.position.y = 0.135;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.08, 8), potMat);
    spout.position.set(0.085, 0.09, 0);
    spout.rotation.z = -0.9;
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI * 1.2), potMat);
    hd.position.set(-0.08, 0.08, 0);
    hd.rotation.z = Math.PI / 2;
    tp.add(bd, band, lid, spout, hd);
    tp.position.set(-5.7, 0.78, deskZ - 0.05);
    add(tp);
    for (const [dx, dz] of [
      [-5.45, deskZ - 0.15],
      [-5.32, deskZ + 0.05],
    ]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 0.045, 18, 1, true), potMat);
      cup.position.set(dx, 0.802, dz);
      add(cup);
      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshStandardMaterial({ color: 0x6b3a12, roughness: 0.1 }));
      tea.rotation.x = -Math.PI / 2;
      tea.position.set(dx, 0.815, dz);
      add(tea);
    }
  }
  // register book, desk phone, lamp
  // duty register, open on today's page: her name has no "left at" time
  {
    const book = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.35), new THREE.MeshStandardMaterial({ color: 0x5a1f1f, roughness: 0.7 }));
    const page = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.335), new THREE.MeshStandardMaterial({ map: makeRegisterPage(), roughness: 0.9 }));
    page.rotation.x = -Math.PI / 2;
    page.position.y = 0.0075;
    book.add(cover, page);
    book.position.set(-4.85, 0.784, deskZ - 0.1);
    book.rotation.y = Math.PI + 0.12;
    add(book);
  }
  const phoneBody = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.06, 0.16, 2, 0.02), props.darkPlastic);
  phoneBody.position.set(-4.6, 0.81, deskZ + 0.1);
  add(phoneBody);
  // CCTV: a monitor on the desk facing the room, and a bigger screen on the wall above
  const cctvTex = makeCctvScreen();
  const cctvMat = new THREE.MeshStandardMaterial({ map: cctvTex, emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: cctvTex, roughness: 0.3 });
  {
    const mon = new THREE.Group();
    const bezel = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.6, 0.06, 2, 0.015), props.darkPlastic);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.53), cctvMat);
    scr.position.z = 0.032;
    mon.add(bezel, scr);
    mon.position.set(-5.15, 1.85, RZ1 - 0.12 - 0.04);
    mon.rotation.y = Math.PI;
    mon.rotateX(-0.1);
    add(mon);
    const glow = new THREE.PointLight(0x9fd0b4, 1.0, 3, 2);
    glow.position.set(-5.15, 1.7, RZ1 - 0.6);
    add(glow);
    lights.push(glow);
  }
  // key board on the west wall, clock above the door, calendar by the window
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54), new THREE.MeshStandardMaterial({ map: makeKeyBoard(), roughness: 0.8 }));
  keys.position.set(RX0 + 0.01, 1.65, 3.7);
  keys.rotation.y = Math.PI / 2;
  add(keys);
  {
    const ck = new THREE.Group();
    const faceC = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), new THREE.MeshStandardMaterial({ map: makeClockFace(), roughness: 0.5 }));
    const rimC = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.012, 8, 32), props.darkPlastic);
    const hm = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.004), hm);
    hh.geometry.translate(0, 0.042, 0);
    hh.rotation.z = -((10 + 4 / 60) / 12) * Math.PI * 2;
    hh.position.z = 0.004;
    const mh = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.12, 0.004), hm);
    mh.geometry.translate(0, 0.06, 0);
    mh.rotation.z = -(4 / 60) * Math.PI * 2;
    mh.position.z = 0.007;
    ck.add(faceC, rimC, hh, mh);
    ck.position.set(-5.5, 2.45, RZ0 + 0.13);
    add(ck);
  }
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.5), new THREE.MeshStandardMaterial({ map: makePaper(5), roughness: 0.9 }));
  cal.position.set(RX1 - 0.13, 1.55, 3.2);
  cal.rotation.y = -Math.PI / 2;
  add(cal);
  // chair pushed to the side, coat hook with a jacket, small radiator
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.7 });
  box(0.44, 0.06, 0.44, seatMat, -5.65, 0.47, 4.1);
  box(0.44, 0.55, 0.05, seatMat, -5.65, 0.8, 4.33);
  box(0.04, 0.44, 0.04, props.chrome, -5.65, 0.22, 4.1);
  box(0.05, 0.05, 0.08, props.chrome, RX0 + 0.04, 1.75, 4.7);
  const radR = buildRadiator(props, 7);
  radR.position.set(RX1 - 0.14, 0, 4.35);
  radR.rotation.y = -Math.PI / 2;
  add(radR);
  // room light
  box(0.9, 0.04, 0.3, panelMat, (RX0 + RX1) / 2, RH - 0.03, (RZ0 + RZ1) / 2);
  const roomLight = new THREE.PointLight(0xf2f5ff, 5, 6, 2);
  roomLight.position.set((RX0 + RX1) / 2, RH - 0.5, (RZ0 + RZ1) / 2);
  add(roomLight);
  lights.push(roomLight);

  // ======================================================= school museum behind door 110 (chapter 2)
  const mus = new THREE.Group();
  const musDoor = { closed: new THREE.Group(), open: new THREE.Group() };
  const MX0 = -14, MX1 = -6.6, MZ0 = -7.8, MZ1 = -1.72;
  const MDA = -12.4, MDB = -11.1;
  {
    const into = <T extends THREE.Object3D>(m: T): T => {
      g.remove(m);
      mus.add(m);
      return m;
    };
    const before = g.children.length;
    // shell: inside faces, parquet, ceiling
    const parquet = mats.wood.clone();
    parquet.color.setHex(0x9a6a40);
    wall('x', MZ0, MX0, MX1, 1, CH);
    wall('z', MX0, MZ0, MZ1, 1, CH);
    wall('z', MX1, MZ0, MZ1, -1, CH);
    wall('x', MZ1, MX0, MX1, -1, CH, [{ a: MDA, b: MDB, y0: 0, y1: 2.1 }]);
    floor(MX0, MX1, MZ0, MZ1, parquet, 0.004);
    floor(MDA, MDB, MZ1, -1.6, parquet, 0.004);
    ceiling(MX0, MX1, MZ0, MZ1, CH);
    box(MDB - MDA, 0.02, 0.12, mats.frame, (MDA + MDB) / 2, 2.1, -1.66);
    for (const g2 of g.children.slice(before)) into(g2);
    // ---- the empty shelf in a niche on the north wall, under a small spotlight
    const SX = -10.3;
    const shelfTop = 1.18;
    const nicheBack = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), new THREE.MeshStandardMaterial({ color: 0x7a1c22, roughness: 0.9 }));
    nicheBack.position.set(SX, 1.6, MZ0 + 0.012);
    mus.add(nicheBack);
    const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.42), mats.darkWood);
    shelfBoard.position.set(SX, shelfTop - 0.025, MZ0 + 0.21);
    mus.add(shelfBoard);
    for (const dx of [-0.52, 0.52]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.32, 0.44), mats.darkWood);
      side.position.set(SX + dx, 1.62, MZ0 + 0.22);
      mus.add(side);
    }
    const topB = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.06, 0.44), mats.darkWood);
    topB.position.set(SX, 2.29, MZ0 + 0.22);
    mus.add(topB);
    // dust on the board, with a clean circle where the bell stood
    {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const x = c.getContext('2d')!;
      x.fillStyle = 'rgba(205,195,175,0.22)';
      x.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 1600; i++) {
        x.fillStyle = `rgba(225,215,195,${0.04 + Math.random() * 0.1})`;
        x.fillRect(Math.random() * 256, Math.random() * 128, 1, 1);
      }
      x.globalCompositeOperation = 'destination-out';
      x.beginPath();
      // 14 cm across, the mouth of bell_1961.glb
      x.ellipse(128, 64, 18.7, 22.4, 0, 0, Math.PI * 2);
      x.fill();
      const t = new THREE.CanvasTexture(c);
      const dust = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.4), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1 }));
      dust.rotation.x = -Math.PI / 2;
      dust.position.set(SX, shelfTop + 0.002, MZ0 + 0.21);
      mus.add(dust);
    }
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.085),
      new THREE.MeshStandardMaterial({ map: makePlaque(["BIRINCHI QO'NG'IROQ", '1961']), roughness: 0.3, metalness: 0.6 }),
    );
    plaque.position.set(SX, shelfTop - 0.04, MZ0 + 0.432);
    mus.add(plaque);
    const spotL = new THREE.SpotLight(0xffe2b0, 6, 3.2, 0.5, 0.6, 2);
    spotL.position.set(SX, 2.25, MZ0 + 0.35);
    spotL.target.position.set(SX, shelfTop, MZ0 + 0.21);
    mus.add(spotL, spotL.target);
    lights.push(spotL as unknown as THREE.PointLight);
    // ---- two glass display cases on the west wall: medals and old books
    const inCase = [-6.6, -4.3].map((cz) => {
      const at = new THREE.Group();
      at.position.set(MX0 + 0.42, 0, cz);
      at.rotation.y = Math.PI / 2;
      mus.add(at);
      return at;
    });
    const caseL = new THREE.PointLight(0xffe9c4, 1.5, 3, 2);
    caseL.position.set(MX0 + 1.25, 1.95, -5.45);
    mus.add(caseL);
    lights.push(caseL);
    void loadProp('museum_showcase.glb')
      .then((model) => inCase.forEach((at) => at.add(model.clone())))
      .catch(() => undefined);
    void loadProp('museum_exhibits.glb')
      .then((model) => {
        const FELT = 0.92, SHELF = 1.404;
        // a little of their own colour, as if the cases had a lamp inside
        model.traverse((q) => {
          const mat = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (!mat?.map) return;
          mat.emissiveMap = mat.map;
          mat.emissive.setScalar(0.22);
        });
        const put = (i: number, name: string, x: number, y: number, z: number, yaw: number, card?: [string, string], cardZ = 0.1) => {
          const o = model.getObjectByName(name)!.clone();
          o.position.set(x, y, z);
          o.rotation.y = yaw;
          inCase[i].add(o);
          if (card) {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(0.144, 0.06), new THREE.MeshStandardMaterial({ map: makeExhibitCard(...card), roughness: 0.8 }));
            m.position.set(x, y + 0.017, z + cardZ);
            m.rotation.x = -0.95;
            inCase[i].add(m);
          }
          return o;
        };
        const photo = (o: THREE.Object3D, seed: number) =>
          o.traverse((q) => {
            const m = q as THREE.Mesh;
            if ((m.material as THREE.Material | undefined)?.name !== 'photo') return;
            const map = makeOldPhoto(seed);
            map.flipY = false;
            m.material = new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
          });
        put(0, 'medals', -0.28, SHELF, -0.13, 0, ['Fan olimpiadalari', '1968-1990']);
        put(0, 'school_badge', 0.33, SHELF, -0.12, -0.15, ['Maktab nishoni', '1975']);
        put(0, 'abacus', -0.34, FELT, 0.0, 0.12, ["Sinf cho'ti", '1961'], 0.17);
        put(0, 'inkwell', 0.32, FELT, 0.02, -0.2, ['Siyohdon va ruchka', '1963'], 0.15);
        photo(put(1, 'photo_frame', -0.36, SHELF, -0.1, 0.12, ['Birinchi bitiruvchilar', '1961'], 0.115), 5);
        photo(put(1, 'photo_frame', 0.3, SHELF, -0.1, -0.14, ["O'qituvchilar", '1972'], 0.115), 6);
        put(1, 'book_open', -0.3, FELT, 0.0, 0.1, ['Alifbe', '1962'], 0.2);
        put(1, 'book_stack', 0.36, FELT, 0.0, 0.05, ['Eski darsliklar', '1961-1980'], 0.2);
      })
      .catch(() => undefined);
    // ---- black-and-white photos of graduates along the east wall
    for (let i = 0; i < 4; i++) {
      const fz = -7.0 + i * 1.3;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.64), mats.black);
      fr.position.set(MX1 - 0.015, 1.65, fz);
      const ph = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.44), new THREE.MeshStandardMaterial({ map: makeOldPhoto(i + 1), roughness: 0.5 }));
      ph.position.set(MX1 - 0.032, 1.65, fz);
      ph.rotation.y = -Math.PI / 2;
      mus.add(fr, ph);
    }
    // ---- an old two-seat school desk with a slanted lid
    {
      const d = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.42), mats.darkWood);
      top.position.set(0, 0.74, 0);
      top.rotation.x = 0.16;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.26), mats.darkWood);
      bench.position.set(0, 0.42, 0.42);
      const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.5 });
      for (const sx of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.7), iron);
        leg.position.set(sx, 0.36, 0.2);
        d.add(leg);
      }
      const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x1a2440, roughness: 0.2 }));
      ink.position.set(0.38, 0.77, -0.12);
      d.add(top, bench, ink);
      d.position.set(-12.2, 0, -5.4);
      d.rotation.y = 0.2;
      mus.add(d);
    }
    // ---- a globe on its stand in the corner
    {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const x = c.getContext('2d')!;
      x.fillStyle = '#7fa8c0';
      x.fillRect(0, 0, 256, 128);
      x.fillStyle = '#c9b98a';
      for (let i = 0; i < 9; i++) {
        x.beginPath();
        x.ellipse(20 + Math.random() * 216, 20 + Math.random() * 88, 10 + Math.random() * 28, 6 + Math.random() * 20, Math.random() * 3, 0, Math.PI * 2);
        x.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 18), new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 }));
      ball.position.set(-7.25, 1.12, -7.2);
      ball.rotation.z = 0.4;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.008, 6, 32, Math.PI), props.chrome);
      arc.position.copy(ball.position);
      arc.rotation.set(0, Math.PI / 2, 0.4);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.12, 0.9, 12), mats.darkWood);
      stand.position.set(-7.25, 0.45, -7.2);
      mus.add(ball, arc, stand);
    }
    // ---- her boxes for the ceremony display: some packed, one open
    const card = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.95 });
    for (const [bx, by, bz, ry, w, h] of [
      [-9.4, 0.2, -3.0, 0.1, 0.55, 0.4],
      [-9.45, 0.58, -3.0, -0.08, 0.5, 0.36],
      [-8.7, 0.18, -3.4, 0.4, 0.6, 0.36],
    ] as const) {
      const bxm = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.42), card);
      bxm.position.set(bx, by, bz);
      bxm.rotation.y = ry;
      mus.add(bxm);
    }
    {
      const open = new THREE.Group();
      const sides = [
        [0, 0.17, -0.2, 0.56, 0.34, 0.01],
        [0, 0.17, 0.2, 0.56, 0.34, 0.01],
        [-0.28, 0.17, 0, 0.01, 0.34, 0.4],
        [0.28, 0.17, 0, 0.01, 0.34, 0.4],
        [0, 0.005, 0, 0.56, 0.01, 0.4],
      ];
      for (const [x, y, z, w, h, d] of sides) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), card);
        m.position.set(x, y, z);
        open.add(m);
      }
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.01, 0.2), card);
      flap.position.set(0, 0.36, -0.29);
      flap.rotation.x = -0.9;
      open.add(flap);
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshStandardMaterial({ map: makeOldPhoto(7), roughness: 0.6 }));
      photo.position.set(0.02, 0.3, 0.05);
      photo.rotation.x = -0.6;
      open.add(photo);
      open.position.set(-10.3, 0, -3.5);
      open.rotation.y = -0.3;
      mus.add(open);
    }
    // ---- light: a long panel and a warm fill
    const musPanel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.3), panelMat);
    musPanel.position.set(-10.3, CH - 0.02, -4.8);
    mus.add(musPanel);
    const musLight = new THREE.PointLight(0xfff0dc, 5, 9, 2);
    musLight.position.set(-10.3, CH - 0.6, -4.8);
    mus.add(musLight);
    lights.push(musLight);
    // sign by the door, under the room plate
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.12),
      new THREE.MeshStandardMaterial({ map: makePlaque(['MAKTAB MUZEYI'], 512, 112), roughness: 0.3, metalness: 0.6 }),
    );
    sign.position.set(-10.55, 1.62, -1.585);
    musDoor.open.add(sign);
    // the door: shut (chapter 1) or standing open into the room (chapter 2)
    {
      const w = MDB - MDA;
      const leafC = new THREE.Mesh(new THREE.BoxGeometry(w, 2.1, 0.05), mats.wood);
      leafC.position.set((MDA + MDB) / 2, 1.05, -1.63);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.055), mats.doorGlass);
      slit.position.set((MDA + MDB) / 2 + w * 0.22, 1.45, -1.62);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.04), props.chrome);
      lever.position.set(MDB - 0.12, 1.0, -1.58);
      musDoor.closed.add(leafC, slit, lever);
      const piv = new THREE.Group();
      piv.position.set(MDA + 0.02, 0, -1.66);
      const leafO = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 2.08, 0.05), mats.wood);
      leafO.position.set((w - 0.02) / 2, 1.04, 0);
      piv.add(leafO);
      piv.rotation.y = 1.4;
      musDoor.open.add(piv);
      for (const [x, y, ww, hh] of [
        [MDA - 0.04, 1.08, 0.08, 2.16],
        [MDB + 0.04, 1.08, 0.08, 2.16],
        [(MDA + MDB) / 2, 2.18, w + 0.16, 0.08],
      ] as const) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.1), mats.frame);
        f.position.set(x, y, -1.6);
        g.add(f);
      }
    }
    g.add(mus, musDoor.closed, musDoor.open);
  }
  const setMuseumOpen = (open: boolean) => {
    mus.visible = open;
    musDoor.open.visible = open;
    musDoor.closed.visible = !open;
  };
  setMuseumOpen(false);

  const o = ROOM_ORIGIN;
  const R = (a: Rect): Rect => ({ minX: a.minX + o.x, maxX: a.maxX + o.x, minZ: a.minZ + o.z, maxZ: a.maxZ + o.z });
  const guard = { x: -5.0, z: 4.45 };
  const start = { x: -4.35, z: 3.2 };
  return {
    group: g,
    lights,
    walkRects: [
      R({ minX: -13.8, maxX: 13.8, minZ: -1.55, maxZ: 1.55 }), // corridor
      R({ minX: -3.35, maxX: 5.9, minZ: 0.0, maxZ: 5.55 }), // lobby
      R({ minX: -5.95, maxX: -3.3, minZ: 0.0, maxZ: 2.55 }), // strip in front of the guard room
      R({ minX: DA, maxX: DB, minZ: 1.6, maxZ: 3.4 }), // guard room door
      R({ minX: -5.85, maxX: -3.55, minZ: RZ0 + 0.1, maxZ: RZ1 - 0.15 }), // guard room
      R({ minX: X0 + 0.05, maxX: XM - 0.12, minZ: -5.5, maxZ: 0.0 }), // first flight of the stairs
      R({ minX: -1.55, maxX: 1.55, minZ: -5.55, maxZ: 0.0 }), // admin gallery
      R({ minX: -6.35, maxX: -4.45, minZ: -2.05, maxZ: 0.0 }), // lift recess
    ],
    obstacles: [
      R({ minX: -3.0, maxX: -2.4, minZ: 1.74, maxZ: 2.34 }),
      R({ minX: 2.4, maxX: 3.0, minZ: 1.74, maxZ: 2.34 }),
      R({ minX: -3.0, maxX: -2.45, minZ: 2.45, maxZ: 3.0 }),
      R({ minX: 2.45, maxX: 3.0, minZ: 2.45, maxZ: 3.0 }),
      R({ minX: -5.95, maxX: -4.35, minZ: deskZ - 0.35, maxZ: RZ1 }),
      R({ minX: -5.9, maxX: -5.4, minZ: 3.85, maxZ: 4.4 }),
      R({ minX: guard.x - 0.22, maxX: guard.x + 0.22, minZ: guard.z - 0.22, maxZ: guard.z + 0.22 }),
      R({ minX: -1.45, maxX: -1.15, minZ: -2.45, maxZ: -2.15 }),
      R({ minX: 1.15, maxX: 1.45, minZ: -2.7, maxZ: -2.4 }),
      R({ minX: -1.85, maxX: 1.85, minZ: 5.6, maxZ: 7.4 }),
    ],
    start: { x: o.x + start.x, z: o.z + start.z, yaw: Math.atan2(start.x - guard.x, start.z - guard.z) },
    guardSpot: { x: o.x + guard.x, z: o.z + guard.z, rotY: Math.atan2(start.x - guard.x, start.z - guard.z) },
    stairsMark: { x: o.x + (X0 + XM) / 2, z: o.z - 2.3 },
    museum: {
      group: mus,
      walkRects: [
        R({ minX: MX0 + 0.15, maxX: MX1 - 0.15, minZ: MZ0 + 0.15, maxZ: MZ1 }), // museum
        R({ minX: MDA + 0.05, maxX: MDB - 0.05, minZ: -2.4, maxZ: -1.0 }), // its doorway
      ],
      obstacles: [
        R({ minX: MX0, maxX: MX0 + 0.75, minZ: -7.4, maxZ: -5.8 }), // display cases
        R({ minX: MX0, maxX: MX0 + 0.75, minZ: -5.1, maxZ: -3.5 }),
        R({ minX: -12.85, maxX: -11.55, minZ: -5.75, maxZ: -4.85 }), // old desk
        R({ minX: -7.5, maxX: -7.0, minZ: -7.45, maxZ: -6.95 }), // globe
        R({ minX: -9.8, maxX: -8.35, minZ: -3.7, maxZ: -2.7 }), // boxes
        R({ minX: -10.65, maxX: -9.95, minZ: -3.8, maxZ: -3.2 }), // open box
        R({ minX: MX1 - 0.2, maxX: MX1, minZ: MZ0, maxZ: MZ1 }), // photos on the wall
        R({ minX: MDA - 0.05, maxX: MDA + 0.25, minZ: -3.0, maxZ: -1.66 }), // the open door leaf
      ],
      shelf: new THREE.Vector3(o.x - 10.3, 1.2, o.z - 7.8 + 0.2),
      spot: { x: o.x - 10.9, z: o.z - 3.1, rotY: 0.35 },
      setOpen: setMuseumOpen,
    },
    onStairs: (x: number, z: number) => {
      const lx = x - o.x, lz = z - o.z;
      return lx > X0 && lx < XM && lz < -3.3;
    },
  };
}
