import * as THREE from 'three';
import { clamp, FH, floorY, L1, NF, ROOF_Y, ROOM_NAMES } from './constants';
import type { DevInfo, RoomInfo } from '../types/scene';

export function resolveZoneCode(x: number, y: number, z: number, fly: boolean, rooms: RoomInfo[]): string {
  const inMain = x > -33 && x < 33 && z > -7.5 && z < 7.5;
  const inWing = x > -6.5 && x < 6.5 && z <= -7.5 && z > -21.5 && y < 4.1;
  const f = clamp(Math.round((y - L1) / FH) + 1, 1, NF);

  if (y > 0.5 && x > 40 && x < 66 && z > -32 && z < 9) return 'D';
  if (y > 0.5 && x > -66 && x < -40 && z > -35 && z < 9) return y < 3.6 ? 'C1' : 'C2';
  if (y > 0.5 && y < 7.8 && z > -1.7 && z < 1.7 && x > -40 && x <= -33) return y < 3.6 ? 'YC1' : 'YC2';
  if (y > 0.5 && y < 3.8 && z > -1.7 && z < 1.7 && x >= 33 && x < 40) return 'YD';
  if (fly && y > ROOF_Y - 2) return 'Tom';

  if (!inMain && !inWing) {
    if (z > 50) return 'S';
    if (x > -7 && x < 7 && z > 7.5 && z < 15.3) return 'K0';
    if (x > 69 && x < 103 && z > -59 && z < -19) return 'F';
    if (x > 25 && x < 97 && z > -133 && z < -63) return 'F2';
    if (x > -22.2 && x < -1.8 && z > -57.2 && z < -46.8) return 'O-WC';
    if (z < -23) return 'O';
    if (z > 7.5 && x > -31 && x < 31) return 'H';
    return 'G';
  }

  const pre = inWing ? 'B' : `A${f}`;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.f === f && x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1) {
      return `${pre}-${r.id}`;
    }
  }
  if (!inWing && x > -6.4 && x < -4.4 && z < -1.6 && z > -3.9) return `LIFT${f}`;
  if (z < -1.5) {
    if (x < -27) return `Z-chap${f}`;
    if (x > 27) return `Z-ong${f}`;
    if (x > 1.6 && x < 6.5 && z > -7.4) return `Z-markaz${f}`;
  }
  if (!inWing && x > -6 && x < 6 && z > 1.5) return `K${f}`;
  return pre;
}

export function resolveLocationName(x: number, y: number, z: number, fly: boolean, rooms: RoomInfo[]): string {
  const inMain = x > -33 && x < 33 && z > -7.5 && z < 7.5;
  const inWing = x > -6.5 && x < 6.5 && z <= -7.5 && z > -21.5 && y < 4.1;

  if (y > 0.5 && x > 40 && x < 66 && z > -32 && z < 9) {
    if (x < 52 && z > -10.0) {
      if (z < -1.7) return x < 46.1 ? "Sport zali · O'g'il kiyinish xonasi" : 'Sport zali · Qizlar kiyinish xonasi';
      if (z > 1.7) return x < 46.1 ? 'Sport zali · Jismoniy tarbiya xonasi' : 'Sport zali · Shaxmat / Tennis xonasi';
      return "Sport zali · Kirish yo'lagi";
    }
    return 'Sport zali';
  }
  if (y > 0.5 && x > -66 && x < -40 && z > -35 && z < 9) {
    if (x > -46.6 && z < -30.8) return `${y < 3.6 ? '1-qavat' : '2-qavat'} · Zina (chap blok)`;
    if (y < 3.6) return '1-qavat · Oshxona';
    if (x > -46.6) {
      if (z > 1.7) return '2-qavat · Kichik xona (C2)';
      if (z < -1.7) return '2-qavat · Katta Informatika zali';
      return '2-qavat · Kirish xolli (C2)';
    }
    if (x >= -49.0) return "2-qavat · Yo'lak (chap blok)";
    if (z > -12.0) return '2-qavat · Faollar zali';
    if (z > -21.5) return '2-qavat · Kutubxona';
    return '2-qavat · Robototexnika laboratoriyasi';
  }
  if (y > 0.5 && y < 7.8 && z > -1.7 && z < 1.7 && x > -40 && x <= -33) {
    return y < 3.6 ? "1-qavat · Bog'lovchi yo'lak (YC)" : "2-qavat · Bog'lovchi ko'prik (YC)";
  }
  if (y > 0.5 && y < 3.8 && z > -1.7 && z < 1.7 && x >= 33 && x < 40) {
    return "1-qavat · Bog'lovchi yo'lak (YD)";
  }
  if (fly && y > ROOF_Y - 2) return "Yuqoridan ko'rinish";

  if (!inMain && !inWing) {
    if (z > 52.5) return "Ko'cha";
    if (z > 50) return 'Darvoza';
    if (x > -13.5 && x < 13.5 && z > 7.5 && z < 15.3) return 'Kirish ayvoni';
    if (x > 69 && x < 103 && z > -59 && z < -19) return "Mini sun'iy stadion";
    if (x > 25 && x < 97 && z > -133 && z < -63) return 'Katta tabiiy stadion';
    if (x > -22.2 && x < -1.8 && z > -57.2 && z < -46.8) {
      return x < -12 ? "Orqa hojatxona (O'g'il bolalar)" : 'Orqa hojatxona (Qiz bolalar)';
    }
    if (z < -23) return "Orqa bog'";
    if (z > 7.5 && x > -31 && x < 31) return 'Old hovli';
    return "Bog'";
  }

  const f = clamp(Math.round((y - L1) / FH) + 1, 1, NF);
  const pre = `${f}-qavat · `;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.f === f && x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1) {
      return `${pre}${r.id}-xona${ROOM_NAMES[r.id] ? ` — ${ROOM_NAMES[r.id]}` : ''}`;
    }
  }
  if (!inWing && x > -6.4 && x < -4.4 && z < -1.6 && z > -3.9) return `${pre}lift`;
  if (z < -1.5 && (x < -27 || x > 27 || (x > 1.6 && x < 6.5 && z > -7.4))) return `${pre}zina`;
  if (inWing || (x > -1.6 && x < 1.6 && z < -1.5)) return `${pre}ma'muriy yo'lak`;
  if (x > -6 && x < 6 && z > 1.5) return `${pre}${f === 3 ? 'xoll' : 'kirish zali'}`;
  if (f === 2 && x > -6 && x < 6 && z > 0.2) return `${pre}balkon`;
  return `${pre}yo'lak`;
}

export function formatDevInfo(x: number, y: number, z: number, yaw: number, fly: boolean, rooms: RoomInfo[]): DevInfo {
  const code = resolveZoneCode(x, y, z, fly, rooms);
  const deg = Math.round((((-yaw * 180) / Math.PI) % 360 + 360) % 360) % 360;
  const dirs = ['Sh', 'ShQ', 'Q', 'JQ', 'J', 'JG', 'G', 'ShG'];
  const heading = `${deg}° ${dirs[Math.round(deg / 45) % 8]}`;
  const coords = `x ${x.toFixed(1)} · z ${z.toFixed(1)} · y ${y.toFixed(1)}`;
  return {
    code,
    coords,
    heading,
    raw: `${code} | x ${x.toFixed(1)} z ${z.toFixed(1)} y ${y.toFixed(1)} | ${heading}`,
  };
}

export function createDevZoneGroup(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.visible = false;
  const disposables: Array<{ dispose: () => void }> = [];

  const makeLabel = (text: string, color: string, s: number): THREE.Sprite => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(15,22,30,0.88)';
    g.fillRect(8, 24, 240, 80);
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.strokeRect(8, 24, 240, 80);
    g.fillStyle = '#ffffff';
    g.font = '700 46px "JetBrains Mono", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 66, 222);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(s * 2, s, 1);
    sp.renderOrder = 11;
    disposables.push(tx, mat);
    return sp;
  };

  const addZone = (
    code: string,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    hex: number,
    labs?: Array<[number, number]>,
    s = 2.4,
  ) => {
    const colS = `#${hex.toString(16).padStart(6, '0')}`;
    const boxGeo = new THREE.BoxGeometry(x1 - x0, Math.max(y1 - y0, 0.05), z1 - z0);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const lineMat = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.85, depthTest: false });
    const ln = new THREE.LineSegments(edges, lineMat);
    ln.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    ln.renderOrder = 10;
    group.add(ln);
    disposables.push(edges, lineMat);

    const pts = labs ?? [[(x0 + x1) / 2, (z0 + z1) / 2]];
    pts.forEach(([px, pz]) => {
      const sp = makeLabel(code, colS, s);
      sp.position.set(px, y1 - y0 < 1 ? 2.2 : (y0 + y1) / 2, pz);
      group.add(sp);
    });
  };

  const AL: Array<[number, number]> = [
    [-18, 0],
    [18, 0],
  ];
  addZone('A1', -33, -7.5, 33, 7.5, floorY(1), floorY(1) + 3.25, 0x1f4fb5, AL, 2.2);
  addZone('A2', -33, -7.5, 33, 7.5, floorY(2), floorY(2) + 3.25, 0x2f9d57, AL, 2.2);
  addZone('A3', -33, -7.5, 33, 7.5, floorY(3), floorY(3) + 3.25, 0xd97a2b, AL, 2.2);
  addZone('K', -6, 1.5, 6, 7.5, floorY(1), floorY(3) + 3.25, 0xc2306a, [[0, 4.5]], 2.4);
  addZone('B', -6.5, -21.5, 6.5, -7.5, 0.75, 4.0, 0x7a4fd0, undefined, 2.4);
  addZone('C1', -66, -35, -40, 9, 0.5, 4.0, 0x0b9aa8, undefined, 2.8);
  addZone('C2', -66, -35, -40, 9, 4.0, 8.4, 0x0b9aa8, undefined, 2.8);
  addZone('D', 40, -32, 66, 9, 0.5, 8.6, 0xc7a21a, undefined, 3.0);
  addZone('YC', -40, -1.7, -33, 1.7, 0.5, 7.8, 0x888888, undefined, 1.6);
  addZone('YD', 33, -1.7, 40, 1.7, 0.5, 4.2, 0x888888, undefined, 1.6);
  addZone('Z-chap', -32.7, -7.2, -27.1, -3, floorY(1), floorY(3) + 3.25, 0xe4572e, undefined, 1.6);
  addZone('Z-markaz', 1.7, -7.2, 6.4, -3, floorY(1), floorY(3) + 3.25, 0xe4572e, undefined, 1.6);
  addZone('LIFT', -6.4, -3.85, -4.4, -1.7, floorY(1), floorY(3) + 3.25, 0x38bdf8, undefined, 1.5);
  addZone('Z-ong', 27.1, -7.2, 32.7, -3, floorY(1), floorY(3) + 3.25, 0xe4572e, undefined, 1.6);
  addZone('H', -31, 7.5, 31, 50, 0.05, 0.05, 0x2f9d57, undefined, 5.0);
  addZone('S', -40, 50, 40, 58, 0.05, 0.05, 0x666666, undefined, 4.0);
  addZone('F', 69, -59, 103, -19, 0.05, 0.05, 0x0b9aa8, undefined, 5.5);
  addZone('F2', 25, -133, 97, -63, 0.05, 0.05, 0x22c55e, undefined, 7.0);
  addZone('O-WC', -22, -57, -2, -47, 0.05, 3.6, 0xa855f7, undefined, 2.4);
  addZone('O', -31, -60, 31, -23, 0.05, 0.05, 0x7a4fd0, undefined, 5.0);

  return {
    group,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
