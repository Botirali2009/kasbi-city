import * as THREE from 'three';

/**
 * Green lit signs with the way: an arrow and a flight of stairs going down, no words, like the exit signs the
 * school already has. They hang from the ceiling of the 2nd floor corridor and show the way to the far stairs.
 */
type Arrow = 'left' | 'right' | 'ahead';

type Pic = 'stairs' | 'door';

function face(arrow: Arrow, pic: Pic = 'stairs'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b6b38';
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#e9f5ec';
  g.lineWidth = 8;
  g.strokeRect(10, 10, 492, 140);
  g.fillStyle = '#f2fbf4';
  g.strokeStyle = '#f2fbf4';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // stairs going down towards the arrow
  const door = (x: number) => {
    g.lineWidth = 9;
    g.strokeRect(x + 14, 30, 70, 104);
    g.beginPath();
    g.arc(x + 70, 84, 6, 0, Math.PI * 2);
    g.fill();
  };
  const stairs = (x: number, flip: boolean) => {
    if (pic === 'door') return door(x);
    g.beginPath();
    const s = flip ? -1 : 1;
    let px = x;
    let py = 44;
    g.moveTo(px, py);
    for (let i = 0; i < 4; i++) {
      px += 24 * s;
      g.lineTo(px, py);
      py += 20;
      g.lineTo(px, py);
    }
    g.lineTo(x, py);
    g.closePath();
    g.fill();
  };
  // a thick arrow
  const arrowAt = (x: number, dir: Arrow) => {
    g.save();
    g.translate(x, 80);
    g.rotate(dir === 'right' ? 0 : dir === 'left' ? Math.PI : -Math.PI / 2);
    g.beginPath();
    g.moveTo(-70, -16);
    g.lineTo(18, -16);
    g.lineTo(18, -44);
    g.lineTo(70, 0);
    g.lineTo(18, 44);
    g.lineTo(18, 16);
    g.lineTo(-70, 16);
    g.closePath();
    g.fill();
    g.restore();
  };
  if (arrow === 'left') {
    arrowAt(150, 'left');
    stairs(300, false);
  } else if (arrow === 'right') {
    stairs(110, false);
    arrowAt(360, 'right');
  } else {
    arrowAt(150, 'ahead');
    stairs(290, false);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** One hanging sign; `front` is the side that faces +z (turned by `yaw`), `back` the other. */
function sign(front: Arrow, back: Arrow | null, frontPic: Pic = 'stairs', backPic: Pic = 'stairs'): THREE.Group {
  const grp = new THREE.Group();
  const w = 0.96;
  const h = 0.3;
  const mat = (a: Arrow, p: Pic) => new THREE.MeshBasicMaterial({ map: face(a, p), toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) });
  const plain = new THREE.MeshBasicMaterial({ color: 0x0b6b38, toneMapped: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.04), new THREE.MeshStandardMaterial({ color: 0xdcdcd6, roughness: 0.5 }));
  grp.add(box);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(front, frontPic));
  f.position.z = 0.021;
  grp.add(f);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), back ? mat(back, backPic) : plain);
  b.position.z = -0.021;
  b.rotation.y = Math.PI;
  grp.add(b);
  // two thin rods to the ceiling
  for (const x of [-0.38, 0.38]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5), new THREE.MeshStandardMaterial({ color: 0x9a9a96, metalness: 0.6, roughness: 0.4 }));
    rod.position.set(x, h / 2 + 0.25, 0);
    grp.add(rod);
  }
  return grp;
}

/** The signs of the 2nd floor. `f2` is the floor height. */
export function waySigns(f2: number): THREE.Group {
  const all = new THREE.Group();
  all.name = 'way-signs';
  const y = f2 + 2.52;
  // at the top of the central stairs: coming up you face the lobby (+z), and the far stairs are to the right (west)
  const top = sign('left', 'right');
  top.position.set(5.3, y, -0.9);
  all.add(top);
  // where each loop begins, by the number on the wall: the way on is straight along the corridor (west)
  const start = sign('ahead', null);
  start.position.set(24.5, y, 0);
  start.rotation.y = Math.PI / 2;
  all.add(start);
  // halfway, for those who wonder
  const mid = sign('ahead', null);
  mid.position.set(-12, y, 0);
  mid.rotation.y = Math.PI / 2;
  all.add(mid);
  // at the far end: the stairs are on the right, round the corner (and on the left, coming back from the left block)
  const end = sign('right', 'left');
  end.position.set(-25.6, y, 0);
  end.rotation.y = Math.PI / 2;
  all.add(end);
  return all;
}

/** Tomorrow's banner, already tied along the balcony rail: from the corridor it hides the hall below. */
export function balconyBanner(f2: number): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 192;
  const g = c.getContext('2d')!;
  const red = g.createLinearGradient(0, 0, 0, 192);
  red.addColorStop(0, '#7d1016');
  red.addColorStop(0.5, '#a3151d');
  red.addColorStop(1, '#6a0d12');
  g.fillStyle = red;
  g.fillRect(0, 0, 2048, 192);
  // satin folds
  for (let x = 0; x < 2048; x += 64) {
    const f = g.createLinearGradient(x, 0, x + 64, 0);
    f.addColorStop(0, 'rgba(0,0,0,0.10)');
    f.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    f.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = f;
    g.fillRect(x, 0, 64, 192);
  }
  g.strokeStyle = '#d8b25a';
  g.lineWidth = 6;
  g.strokeRect(14, 14, 2020, 164);
  g.fillStyle = '#e9c46a';
  g.font = 'bold 92px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('OXIRGI QO‘NG‘IROQ  ·  2027', 1024, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 });
  const geo = new THREE.PlaneGeometry(11.8, 1.02);
  const grp = new THREE.Group();
  grp.name = 'balcony-banner';
  // one side to the corridor, one to the hall below, both reading the right way round
  for (const [z, yaw] of [[1.745, Math.PI], [1.755, 0]] as const) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, f2 + 0.55, z);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    grp.add(m);
  }
  return grp;
}

/**
 * A solid wall between the two flights of each side stair, as many old schools have. Without it one looks over the
 * rail to the floor below (or above) before the game has moved you, and the loop shows.
 */
export function wellWalls(shafts: { xm: number }[], bottom: number, top: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'stair-well-walls';
  const mat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.9 });
  for (const { xm } of shafts) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, top - bottom, 3.02), mat);
    wall.position.set(xm, (top + bottom) / 2, -4.5);
    wall.receiveShadow = wall.castShadow = true;
    grp.add(wall);
  }
  return grp;
}

/** The two rules as pictures, on a small plate by each side stair: nothing changed, down; something changed, back and up. */
export function rulePlates(shafts: { xm: number }[], f2: number): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, 384, 384);
  g.strokeStyle = '#1f3b63';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 368, 368);
  g.beginPath();
  g.moveTo(24, 192);
  g.lineTo(360, 192);
  g.lineWidth = 4;
  g.stroke();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // stairs, climbing to the right
  const stairs = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(x, y + 80);
    for (let i = 0; i < 4; i++) {
      g.lineTo(x + i * 26, y + 80 - i * 20);
      g.lineTo(x + (i + 1) * 26, y + 80 - i * 20);
    }
    g.lineTo(x + 104, y + 80);
    g.closePath();
    g.fillStyle = '#1f3b63';
    g.fill();
  };
  const arrow = (x: number, y: number, up: boolean, color: string) => {
    g.save();
    g.translate(x, y);
    if (!up) g.rotate(Math.PI);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -46);
    g.lineTo(32, -8);
    g.lineTo(12, -8);
    g.lineTo(12, 42);
    g.lineTo(-12, 42);
    g.lineTo(-12, -8);
    g.lineTo(-32, -8);
    g.closePath();
    g.fill();
    g.restore();
  };
  // top: a tick in a circle, then down the stairs
  g.lineWidth = 12;
  g.strokeStyle = '#1f7a3e';
  g.beginPath();
  g.arc(84, 100, 48, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(62, 102);
  g.lineTo(80, 120);
  g.lineTo(110, 80);
  g.stroke();
  stairs(170, 40);
  arrow(320, 100, false, '#1f7a3e');
  // bottom: a warning triangle, then back and up the stairs
  g.strokeStyle = '#b3261e';
  g.beginPath();
  g.moveTo(84, 236);
  g.lineTo(134, 326);
  g.lineTo(34, 326);
  g.closePath();
  g.stroke();
  g.fillStyle = '#b3261e';
  g.fillRect(78, 262, 12, 36);
  g.fillRect(78, 306, 12, 12);
  stairs(170, 232);
  arrow(320, 290, true, '#b3261e');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  const grp = new THREE.Group();
  grp.name = 'rule-plates';
  for (const { xm } of shafts) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), mat);
    // on the corridor wall across from the stair, beside the evacuation plan
    m.position.set(xm - 1.6, f2 + 1.6, 1.47);
    m.rotation.y = Math.PI;
    grp.add(m);
  }
  return grp;
}

/**
 * Signs for the loops that go round through the left block: on to the library or the hall, and back out to the stairs.
 * Only the signs of tonight's way are shown.
 */
export function routeSigns(f2: number): { group: THREE.Group; show: (route: string) => void } {
  const group = new THREE.Group();
  group.name = 'route-signs';
  const y = f2 + 2.52;
  const put = (s: THREE.Group, x: number, z: number, yaw: number, routes: string) => {
    s.position.set(x, y, z);
    s.rotation.y = yaw;
    s.userData.routes = routes;
    group.add(s);
  };
  // on the bridge: on to the room, or back to the stairs
  put(sign('ahead', 'ahead', 'door', 'stairs'), -37.6, 0, Math.PI / 2, 'LZ');
  // in the way along the left block: down it to the library; coming back, left to the bridge
  put(sign('ahead', 'left', 'door', 'stairs'), -47.8, -3, 0, 'L');
  // inside the library, over the door you came in by
  put(sign('ahead', null), -51.6, -16.9, -Math.PI / 2, 'L');
  // inside the hall, over the door you came in by
  put(sign('ahead', null), -52.2, 0.2, -Math.PI / 2, 'Z');
  const show = (route: string) => {
    for (const s of group.children) s.visible = (s.userData.routes as string).includes(route);
  };
  show('K');
  return { group, show };
}
