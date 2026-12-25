import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SharedMaterials } from './corridorModule';
import { buildFireCabinet, buildPlant, buildRadiator, buildExitSign, type PropMaterials } from './props';
import { makeCctvScreen, makeClockFace, makeExitSignFace, makeFloorSign, makeKeyBoard, makeNightWindow, makePaper } from './canvasArt';

/**
 * Prologue: the guard's room and the ground-floor hall up to the stairwell.
 * Built far from the corridor loop (world z ~ +60), enclosed, so nothing of the loop is seen from it.
 *
 * Local layout (metres): room x 0..4.2, z 0..3.8; hall x 4.2..13.6, z 0..2.2; stairs from x 11.2 going up east.
 */
export const ROOM_ORIGIN = new THREE.Vector3(0, 0, 60);
const RH = 2.9;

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
  /** Player start (world) and the yaw that looks at the guard. */
  start: { x: number; z: number; yaw: number };
  /** Guard spot behind the desk (world) and his facing. */
  guardSpot: { x: number; z: number; rotY: number };
  /** Walking past this x (world) means you went up the stairs. */
  stairsX: number;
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
  const add = (m: THREE.Object3D) => (g.add(m), m);
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return add(m) as THREE.Mesh;
  };
  /** Wall plane along x (normal ±z) or along z (normal ±x), with the two-tone paint split at 1.25 m. */
  const wall = (x0: number, z0: number, x1: number, z1: number, normalSign: 1 | -1, h = RH, y0 = 0) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const alongX = Math.abs(z1 - z0) < 1e-6;
    const mk = (mat: THREE.Material, yA: number, yB: number) => {
      if (yB <= yA) return;
      const p = new THREE.Mesh(tiled(len, yB - yA, 2), mat);
      p.position.set((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2);
      if (alongX) p.rotation.y = normalSign > 0 ? 0 : Math.PI;
      else p.rotation.y = normalSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      add(p);
    };
    mk(mats.wallLower, y0, Math.min(1.25, y0 + h));
    mk(mats.wallUpper, Math.max(1.25, y0), y0 + h);
    if (y0 < 1.25) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.03, 0.04, alongX ? 0.03 : len), mats.skirting);
      rail.position.set((x0 + x1) / 2, 1.25, (z0 + z1) / 2);
      add(rail);
    }
  };
  const floorCeil = (x0: number, x1: number, z0: number, z1: number, ceilY = RH, floorMat: THREE.Material = mats.floor) => {
    const f = new THREE.Mesh(tiled(x1 - x0, z1 - z0, 2), floorMat);
    f.rotation.x = -Math.PI / 2;
    f.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    add(f);
    const c = new THREE.Mesh(tiled(x1 - x0, z1 - z0, 2), mats.ceiling);
    c.rotation.x = Math.PI / 2;
    c.position.set((x0 + x1) / 2, ceilY, (z0 + z1) / 2);
    add(c);
  };

  // ---------------- guard room
  floorCeil(0, 4.2, 0, 3.8, RH, mats.wood);
  wall(0, 0, 4.2, 0, 1); // south
  wall(0, 3.8, 4.2, 3.8, -1); // north
  // west wall with a window opening (z 1.3..2.7, y 1.0..2.15)
  const W0 = 1.3, W1 = 2.7, WY0 = 1.0, WY1 = 2.15;
  wall(0, 0, 0, W0, 1);
  wall(0, W1, 0, 3.8, 1);
  wall(0, W0, 0, W1, 1, WY0, 0);
  wall(0, W0, 0, W1, 1, RH - WY1, WY1);
  const night = new THREE.Mesh(new THREE.PlaneGeometry(W1 - W0, WY1 - WY0), new THREE.MeshBasicMaterial({ map: makeNightWindow(false) }));
  night.position.set(-0.12, (WY0 + WY1) / 2, (W0 + W1) / 2);
  night.rotation.y = Math.PI / 2;
  add(night);
  // window frame (white PVC) and sill
  const pvc = props.pvc;
  box(0.07, WY1 - WY0, 0.06, pvc, -0.06, (WY0 + WY1) / 2, W0 + 0.03);
  box(0.07, WY1 - WY0, 0.06, pvc, -0.06, (WY0 + WY1) / 2, W1 - 0.03);
  box(0.07, 0.06, W1 - W0, pvc, -0.06, WY1 - 0.03, (W0 + W1) / 2);
  box(0.07, 0.06, W1 - W0, pvc, -0.06, WY0 + 0.03, (W0 + W1) / 2);
  box(0.05, WY1 - WY0, 0.05, pvc, -0.06, (WY0 + WY1) / 2, (W0 + W1) / 2);
  box(0.26, 0.03, W1 - W0 + 0.14, mats.plastic, 0.08, WY0 - 0.015, (W0 + W1) / 2);
  const rad = buildRadiator(props, 9);
  rad.position.set(0.02, 0, (W0 + W1) / 2);
  rad.rotation.y = Math.PI / 2;
  add(rad);
  // east wall with the door (z 0.55..1.6)
  const D0 = 0.55, D1 = 1.6, DH = 2.1;
  wall(4.2, 0, 4.2, D0, -1);
  wall(4.2, D1, 4.2, 3.8, -1);
  wall(4.2, D0, 4.2, D1, -1, RH - DH, DH);
  box(0.12, DH, 0.06, mats.frame, 4.2, DH / 2, D0 - 0.03);
  box(0.12, DH, 0.06, mats.frame, 4.2, DH / 2, D1 + 0.03);
  box(0.12, 0.06, D1 - D0 + 0.12, mats.frame, 4.2, DH + 0.03, (D0 + D1) / 2);
  // door leaf standing open into the room against the south wall
  const leaf = box(0.04, DH - 0.02, D1 - D0 - 0.02, mats.wood, 0, DH / 2, 0);
  leaf.position.set(3.65, DH / 2, 0.08);
  leaf.rotation.y = Math.PI / 2;
  const lever = box(0.12, 0.02, 0.02, props.chrome, 3.3, 1.0, 0.13);
  lever.rotation.y = 0;

  // desk facing the door, guard stands behind it
  const deskX = 1.25, deskZ = 1.95;
  box(0.75, 0.04, 1.6, mats.wood, deskX, 0.76, deskZ);
  box(0.7, 0.72, 0.03, mats.darkWood, deskX, 0.38, deskZ - 0.78);
  box(0.7, 0.72, 0.03, mats.darkWood, deskX, 0.38, deskZ + 0.78);
  box(0.03, 0.5, 1.5, mats.darkWood, deskX + 0.33, 0.5, deskZ); // modesty panel
  // on the desk: tea set, register, phone, lamp
  const teapot = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.25 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2a5aa8, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), potMat);
  body.scale.y = 0.85;
  body.position.y = 0.07;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.006, 6, 24), blueMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.07;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.02, 16), blueMat);
  lid.position.y = 0.135;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.08, 8), potMat);
  spout.position.set(0.085, 0.09, 0);
  spout.rotation.z = -0.9;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI * 1.2), potMat);
  handle.position.set(-0.08, 0.08, 0);
  handle.rotation.z = Math.PI / 2;
  teapot.add(body, band, lid, spout, handle);
  teapot.position.set(deskX + 0.1, 0.78, deskZ + 0.55);
  add(teapot);
  for (const [dx, dz] of [
    [-0.05, 0.3],
    [0.18, 0.36],
  ]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 0.045, 18, 1, true), potMat);
    cup.position.set(deskX + dx, 0.802, deskZ + dz);
    add(cup);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshStandardMaterial({ color: 0x6b3a12, roughness: 0.1 }));
    tea.rotation.x = -Math.PI / 2;
    tea.position.set(deskX + dx, 0.815, deskZ + dz);
    add(tea);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.003, 6, 20), blueMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(deskX + dx, 0.824, deskZ + dz);
    add(rim);
  }
  // register book, open
  const page = new THREE.MeshStandardMaterial({ map: makePaper(3), roughness: 0.9 });
  const book = box(0.3, 0.02, 0.42, page, deskX + 0.05, 0.79, deskZ - 0.2);
  book.rotation.y = 0.12;
  box(0.32, 0.012, 0.44, new THREE.MeshStandardMaterial({ color: 0x5a1f1f, roughness: 0.6 }), deskX + 0.05, 0.778, deskZ - 0.2).rotation.y = 0.12;
  // desk phone
  const phoneBody = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.06, 0.2, 2, 0.02), props.darkPlastic);
  phoneBody.position.set(deskX + 0.12, 0.81, deskZ - 0.62);
  add(phoneBody);
  // desk lamp with a warm glow
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 20), props.darkPlastic);
  lampBase.position.set(deskX - 0.22, 0.79, deskZ + 0.7);
  add(lampBase);
  const arm = box(0.015, 0.4, 0.015, props.darkPlastic, deskX - 0.22, 0.99, deskZ + 0.7);
  arm.rotation.z = 0.25;
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.12, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x2c4a3a, roughness: 0.5, side: THREE.DoubleSide }),
  );
  shade.position.set(deskX - 0.16, 1.17, deskZ + 0.7);
  shade.rotation.z = -0.6;
  add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffd28a, emissiveIntensity: 3 }));
  bulb.position.set(deskX - 0.13, 1.13, deskZ + 0.7);
  add(bulb);
  // chair behind the desk
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.7 });
  box(0.46, 0.07, 0.46, seatMat, 0.55, 0.47, deskZ + 0.35);
  box(0.06, 0.55, 0.44, seatMat, 0.31, 0.8, deskZ + 0.35);
  box(0.04, 0.44, 0.04, props.chrome, 0.55, 0.22, deskZ + 0.35);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    box(0.26, 0.025, 0.03, props.chrome, 0.55 + Math.cos(a) * 0.12, 0.03, deskZ + 0.35 + Math.sin(a) * 0.12).rotation.y = -a;
  }

  // CCTV monitor bank on the south wall, readable from the doorway
  const cctvTex = makeCctvScreen();
  const cctvMat = new THREE.MeshStandardMaterial({ map: cctvTex, emissive: 0xffffff, emissiveMap: cctvTex, emissiveIntensity: 0.9, roughness: 0.3 });
  const mon = new THREE.Group();
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.6, 0.06, 2, 0.015), props.darkPlastic);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.53), cctvMat);
  scr.position.z = 0.032;
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), props.darkPlastic);
  bracket.position.z = -0.08;
  mon.add(bezel, scr, bracket);
  mon.position.set(1.6, 1.85, 0.16);
  mon.rotation.x = -0.12;
  add(mon);
  const cctvGlow = new THREE.PointLight(0x9fd0b4, 1.2, 3, 2);
  cctvGlow.position.set(1.6, 1.8, 0.5);
  add(cctvGlow);

  // key board on the north wall
  const keyTex = makeKeyBoard();
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshStandardMaterial({ map: keyTex, roughness: 0.8 }));
  keys.position.set(1.4, 1.65, 3.79);
  keys.rotation.y = Math.PI;
  add(keys);
  // clock above the key board, stopped at 22:04
  const clock = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshStandardMaterial({ map: makeClockFace(), roughness: 0.5 }));
  const rimC = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 8, 32), props.darkPlastic);
  const handMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.004), handMat);
  hourH.geometry.translate(0, 0.045, 0);
  hourH.rotation.z = -((10 + 4 / 60) / 12) * Math.PI * 2;
  hourH.position.z = 0.004;
  const minH = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.13, 0.004), handMat);
  minH.geometry.translate(0, 0.065, 0);
  minH.rotation.z = -(4 / 60) * Math.PI * 2;
  minH.position.z = 0.007;
  clock.add(face, rimC, hourH, minH);
  clock.position.set(1.4, 2.35, 3.78);
  clock.rotation.y = Math.PI;
  add(clock);
  // calendar sheet and a cabinet
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), new THREE.MeshStandardMaterial({ map: makePaper(5), roughness: 0.9 }));
  cal.position.set(3.0, 1.6, 3.79);
  cal.rotation.y = Math.PI;
  add(cal);
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x8f969b, roughness: 0.5, metalness: 0.4 });
  box(0.9, 1.9, 0.45, cabMat, 3.4, 0.95, 3.55);
  box(0.008, 1.84, 0.01, props.darkPlastic, 3.4, 0.95, 3.322); // door seam
  for (const sx of [-1, 1]) box(0.02, 0.16, 0.025, props.chrome, 3.4 + sx * 0.05, 1.05, 3.31); // handles
  for (let i = 0; i < 3; i++) box(0.3, 0.012, 0.01, props.darkPlastic, 3.4 + (i - 1) * 0.0, 1.7 - i * 0.03, 3.322).visible = false;
  // vents at the top of the cabinet doors
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) box(0.28, 0.01, 0.01, props.darkPlastic, 3.4 + sx * 0.22, 1.72 + i * 0.035, 3.322);
  const plant = buildPlant(props);
  plant.position.set(0.35, 0, 3.45);
  add(plant);

  // room light: a tired fluorescent panel
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 1.3 });
  box(1.2, 0.04, 0.3, panelMat, 2.2, RH - 0.02, 1.9);
  const roomLight = new THREE.PointLight(0xf2f5ff, 7, 9, 2);
  roomLight.position.set(2.2, RH - 0.5, 1.9);
  add(roomLight);
  const lampLight = new THREE.PointLight(0xffc77a, 2.2, 3.5, 2);
  lampLight.position.set(deskX - 0.12, 1.05, deskZ + 0.7);
  add(lampLight);

  // ---------------- ground floor hall to the stairwell
  const HX0 = 4.2, HX1 = 13.6, HZ = 2.2;
  floorCeil(HX0, 11.2, 0, HZ);
  wall(HX0, 0, HX1, 0, 1); // south wall
  wall(HX0, HZ, 11.2, HZ, -1); // north wall up to the stairwell
  wall(HX0, 0, HX0, D0, 1);
  wall(HX0, D1, HX0, HZ, 1);
  wall(HX0, D0, HX0, D1, 1, RH - DH, DH);
  const exitTex = makeExitSignFace();
  const ex = buildExitSign(props, exitTex);
  ex.position.set(10.8, RH - 0.4, HZ / 2);
  ex.rotation.y = -Math.PI / 2;
  add(ex);
  const fire = buildFireCabinet(props);
  fire.group.position.set(7.6, 0, HZ);
  fire.group.rotation.y = Math.PI;
  add(fire.group);
  const rad2 = buildRadiator(props, 10);
  rad2.position.set(6.2, 0, 0.02);
  add(rad2);
  const plant2 = buildPlant(props);
  plant2.position.set(10.6, 0, 0.35);
  add(plant2);
  // notice board
  box(1.1, 0.75, 0.03, mats.cork, 9.0, 1.65, HZ - 0.02);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), mats.papers[i % mats.papers.length]);
    p.position.set(8.62 + i * 0.25, 1.68 + (i % 2) * 0.05, HZ - 0.04);
    p.rotation.y = Math.PI;
    p.rotation.z = (i - 1.5) * 0.04;
    add(p);
  }
  const hallLights: THREE.PointLight[] = [];
  for (const x of [6.3, 9.6]) {
    box(1.2, 0.04, 0.3, panelMat, x, RH - 0.02, HZ / 2);
    const l = new THREE.PointLight(0xf2f5ff, 6, 9, 2);
    l.position.set(x, RH - 0.55, HZ / 2);
    add(l);
    hallLights.push(l);
  }

  // stairwell: a flight going up east, open to a tall shaft
  const SX = 11.2, SH = 5.8;
  floorCeil(SX, HX1, 0, HZ, SH);
  wall(SX, HZ, HX1, HZ, -1, SH);
  wall(SX, 0, HX1, 0, 1, SH);
  wall(HX1, 0, HX1, HZ, -1, SH);
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x9b958a, roughness: 0.8 });
  const nosing = new THREE.MeshStandardMaterial({ color: 0x3a3a38, roughness: 0.6 });
  const STEPS = 9, TREAD = 0.27, RISE = 0.16;
  for (let i = 0; i < STEPS; i++) {
    const x = SX + 0.3 + i * TREAD + TREAD / 2;
    box(TREAD, RISE * (i + 1), HZ - 0.4, stepMat, x, (RISE * (i + 1)) / 2, HZ / 2 - 0.2);
    box(0.03, 0.012, HZ - 0.4, nosing, x - TREAD / 2 + 0.015, RISE * (i + 1) + 0.006, HZ / 2 - 0.2);
  }
  // landing
  box(HX1 - (SX + 0.3 + STEPS * TREAD), RISE * STEPS, HZ - 0.4, stepMat, (HX1 + SX + 0.3 + STEPS * TREAD) / 2, (RISE * STEPS) / 2, HZ / 2 - 0.2);
  // handrail
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.hypot(STEPS * TREAD, STEPS * RISE) + 0.4, 10), props.chrome);
  rail.position.set(SX + 0.3 + (STEPS * TREAD) / 2, 0.95 + (STEPS * RISE) / 2, HZ - 0.32);
  rail.rotation.z = Math.PI / 2 - Math.atan2(STEPS * RISE, STEPS * TREAD);
  add(rail);
  for (let i = 0; i <= STEPS; i += 3) {
    const x = SX + 0.3 + i * TREAD;
    box(0.025, 0.95, 0.025, props.chrome, x, RISE * i + 0.48, HZ - 0.32);
  }
  // floor sign: 2 and an arrow up
  const fs = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshStandardMaterial({ map: makeFloorSign(), roughness: 0.5, emissive: 0xffffff, emissiveMap: makeFloorSign(), emissiveIntensity: 0.25 }));
  fs.position.set(HX1 - 0.01, 2.9, HZ / 2 - 0.2);
  fs.rotation.y = -Math.PI / 2;
  add(fs);
  const stairLight = new THREE.PointLight(0xdfe6ff, 4, 8, 2);
  stairLight.position.set(12.6, 4.2, HZ / 2);
  add(stairLight);
  box(0.9, 0.04, 0.3, panelMat, 12.6, SH - 0.02, HZ / 2);

  const o = ROOM_ORIGIN;
  const R = (a: Rect): Rect => ({ minX: a.minX + o.x, maxX: a.maxX + o.x, minZ: a.minZ + o.z, maxZ: a.maxZ + o.z });
  return {
    group: g,
    lights: [roomLight, lampLight, cctvGlow, ...hallLights, stairLight],
    walkRects: [
      R({ minX: 0.1, maxX: 4.2, minZ: 0.1, maxZ: 3.7 }),
      // doorway: overlaps both the room and the hall so you can walk through (a rect must hold the whole player circle)
      R({ minX: 3.5, maxX: 4.9, minZ: D0, maxZ: D1 }),
      R({ minX: 4.2, maxX: 12.4, minZ: 0.1, maxZ: HZ - 0.05 }),
    ],
    obstacles: [
      R({ minX: deskX - 0.4, maxX: deskX + 0.4, minZ: deskZ - 0.82, maxZ: deskZ + 0.82 }),
      R({ minX: 2.9, maxX: 3.9, minZ: 3.3, maxZ: 3.8 }),
      R({ minX: 0, maxX: 0.3, minZ: W0, maxZ: W1 }),
      R({ minX: 7.2, maxX: 8.0, minZ: HZ - 0.3, maxZ: HZ }),
      R({ minX: 3.2, maxX: 4.2, minZ: 0, maxZ: 0.2 }),
    ],
    start: { x: o.x + 3.35, z: o.z + 1.15, yaw: Math.atan2(3.35 - 0.62, 1.15 - 1.75) },
    guardSpot: { x: o.x + 0.62, z: o.z + 1.75, rotY: Math.PI / 2 },
    stairsX: o.x + SX + 0.7,
  };
}
