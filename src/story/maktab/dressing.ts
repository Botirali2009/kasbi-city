import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Blocker } from './walker';

const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// ---------------------------------------------------------------- "wet floor" sign and belt barrier
let signTex: THREE.Texture | null = null;
let beltTex: THREE.Texture | null = null;
const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.28, metalness: 0.85 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.85 });

function wetFloorSign(): THREE.Group {
  signTex ??= canvasTex(256, 512, (c) => {
    c.fillStyle = '#f2c313';
    c.fillRect(0, 0, 256, 512);
    c.strokeStyle = '#1b1a16';
    c.lineWidth = 10;
    c.lineJoin = 'round';
    // slipping figure in a warning triangle
    c.beginPath();
    c.moveTo(128, 78);
    c.lineTo(222, 244);
    c.lineTo(34, 244);
    c.closePath();
    c.stroke();
    c.fillStyle = '#1b1a16';
    c.beginPath();
    c.arc(146, 142, 13, 0, 7);
    c.fill();
    c.lineCap = 'round';
    c.lineWidth = 13;
    c.beginPath();
    c.moveTo(138, 162);
    c.lineTo(114, 194);
    c.lineTo(146, 206);
    c.lineTo(158, 228);
    c.moveTo(114, 194);
    c.lineTo(88, 222);
    c.moveTo(132, 170);
    c.lineTo(164, 172);
    c.stroke();
    c.font = '800 58px "Plus Jakarta Sans", system-ui';
    c.textAlign = 'center';
    c.fillText('NAM', 128, 344);
    c.fillText('POL', 128, 408);
    c.font = '600 22px "Plus Jakarta Sans", system-ui';
    c.fillText('Ehtiyot bo\u2018ling', 128, 456);
  });
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xf2c313, roughness: 0.5 });
  const face = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 });
  for (const s of [1, -1]) {
    const leaf = new THREE.Group();
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.62, 0.014, 2, 0.006), body);
    panel.position.y = 0.31;
    const print = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.55), face);
    print.position.set(0, 0.325, 0.0078);
    leaf.add(panel, print);
    leaf.rotation.set(-0.24, 0, 0);
    leaf.position.z = 0.15;
    const side = new THREE.Group();
    side.add(leaf);
    side.rotation.y = s > 0 ? 0 : Math.PI;
    g.add(side);
  }
  return g;
}

function beltPost(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.035, 28), rubber);
  base.position.y = 0.018;
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.03, 28), steel);
  dome.position.y = 0.05;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 18), steel);
  post.position.y = 0.48;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 18), rubber);
  head.position.y = 0.95;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel);
  cap.position.y = 1.0;
  g.add(base, dome, post, head, cap);
  return g;
}

export interface Barrier {
  group: THREE.Group;
  /** Shut it off, or take it away. Do this only while the player can't see it. */
  set: (on: boolean) => void;
  on: boolean;
  center: THREE.Vector3;
}

/** Two posts with a red and white belt, and a wet floor sign in front of it. `along` is the axis of the belt. */
export function makeBarrier(blockers: Blocker[], along: 'x' | 'z', a: number, b: number, at: number, y: number, signSide: 1 | -1, solid = false): Barrier {
  beltTex ??= canvasTex(256, 32, (c) => {
    c.fillStyle = '#e9e7e2';
    c.fillRect(0, 0, 256, 32);
    c.fillStyle = '#c3161c';
    for (let i = -1; i < 5; i++) {
      c.beginPath();
      c.moveTo(i * 64, 32);
      c.lineTo(i * 64 + 32, 32);
      c.lineTo(i * 64 + 64, 0);
      c.lineTo(i * 64 + 32, 0);
      c.fill();
    }
  });
  const group = new THREE.Group();
  const len = b - a;
  const p1 = beltPost();
  const p2 = beltPost();
  p1.position.x = 0.2;
  p2.position.x = len - 0.2;
  const tex = beltTex.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = (len - 0.4) / 0.4;
  const beltGeo = new THREE.PlaneGeometry(len - 0.42, 0.05, 12, 1);
  const pos = beltGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - 0.02 * (1 - ((pos.getX(i) * 2) / (len - 0.42)) ** 2));
  const belt = new THREE.Mesh(beltGeo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 }));
  belt.position.set(len / 2, 0.955, 0);
  const sign = wetFloorSign();
  sign.position.set(len / 2 + 0.25, 0, signSide * 0.42);
  sign.rotation.y = 0.22;
  group.add(p1, p2, belt, sign);
  // a shut flight of the side stairs: a painted board right across it, so only the open flight is seen
  if (solid) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(len - 0.04, 3.1, 0.04), new THREE.MeshStandardMaterial({ color: 0xd8d3c6, roughness: 0.85 }));
    board.position.set(len / 2, 1.55, -signSide * 0.12);
    board.castShadow = board.receiveShadow = true;
    group.add(board);
  }
  if (along === 'x') group.position.set(a, y, at);
  else {
    group.position.set(at, y, b);
    group.rotation.y = Math.PI / 2;
  }
  const box: Blocker = along === 'x' ? [a - 0.1, at - 0.08, b + 0.1, at + 0.08, y - 0.2, y + 1.2] : [at - 0.08, a - 0.1, at + 0.08, b + 0.1, y - 0.2, y + 1.2];
  const barrier: Barrier = {
    group,
    on: false,
    center: along === 'x' ? new THREE.Vector3((a + b) / 2, y + 0.6, at) : new THREE.Vector3(at, y + 0.6, (a + b) / 2),
    set: (on) => {
      if (barrier.on === on) return;
      barrier.on = on;
      group.visible = on;
      const i = blockers.indexOf(box);
      if (on && i < 0) blockers.push(box);
      if (!on && i >= 0) blockers.splice(i, 1);
    },
  };
  group.visible = false;
  return barrier;
}

export { wetFloorSign };

// ---------------------------------------------------------------- the number board
const SEGS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcfgd' };

function drawDigit(c: CanvasRenderingContext2D, d: string, x: number, y: number, w: number, h: number) {
  const t = w * 0.17;
  const g = t * 0.22;
  const hor = (cx: number, cy: number, len: number) => {
    c.beginPath();
    c.moveTo(cx - len / 2 + g, cy);
    c.lineTo(cx - len / 2 + t / 2 + g, cy - t / 2);
    c.lineTo(cx + len / 2 - t / 2 - g, cy - t / 2);
    c.lineTo(cx + len / 2 - g, cy);
    c.lineTo(cx + len / 2 - t / 2 - g, cy + t / 2);
    c.lineTo(cx - len / 2 + t / 2 + g, cy + t / 2);
    c.fill();
  };
  const ver = (cx: number, cy: number, len: number) => {
    c.beginPath();
    c.moveTo(cx, cy - len / 2 + g);
    c.lineTo(cx + t / 2, cy - len / 2 + t / 2 + g);
    c.lineTo(cx + t / 2, cy + len / 2 - t / 2 - g);
    c.lineTo(cx, cy + len / 2 - g);
    c.lineTo(cx - t / 2, cy + len / 2 - t / 2 - g);
    c.lineTo(cx - t / 2, cy - len / 2 + t / 2 + g);
    c.fill();
  };
  const L = x + t / 2;
  const R = x + w - t / 2;
  const T = y + t / 2;
  const M = y + h / 2;
  const B = y + h - t / 2;
  const v = (h - t) / 2;
  const seg: Record<string, () => void> = {
    a: () => hor((L + R) / 2, T, R - L),
    g: () => hor((L + R) / 2, M, R - L),
    d: () => hor((L + R) / 2, B, R - L),
    f: () => ver(L, (T + M) / 2, v),
    b: () => ver(R, (T + M) / 2, v),
    e: () => ver(L, (M + B) / 2, v),
    c: () => ver(R, (M + B) / 2, v),
  };
  for (const s of 'abcdefg') {
    const on = SEGS[d]?.includes(s);
    c.fillStyle = on ? '#ff4a32' : '#2a0d0a';
    c.shadowColor = '#ff2a14';
    c.shadowBlur = on ? w * 0.12 : 0;
    seg[s]();
  }
  c.shadowBlur = 0;
}

export interface NumberBoard {
  group: THREE.Group;
  set: (n: number) => void;
}

/** Red two-digit LED board at the foot of the east stairs. */
export function makeNumberBoard(): NumberBoard {
  const group = new THREE.Group();
  const w = 0.86;
  const h = 0.56;
  const c = document.createElement('canvas');
  c.width = 430;
  c.height = 280;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const shell = new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, h + 0.06, 0.07, 3, 0.014), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.45, metalness: 0.5 }));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.0362;
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.5, 0.016), new THREE.MeshStandardMaterial({ color: 0xe4e5e2, roughness: 0.6 }));
  conduit.position.set(0.3, h / 2 + 0.27, -0.025);
  group.add(shell, face, conduit);
  let shown = -1;
  return {
    group,
    set: (n) => {
      if (n === shown) return;
      shown = n;
      ctx.fillStyle = '#0b0605';
      ctx.fillRect(0, 0, c.width, c.height);
      const s = String(Math.min(99, Math.max(0, n))).padStart(2, '0');
      drawDigit(ctx, s[0], 58, 38, 138, 204);
      drawDigit(ctx, s[1], 234, 38, 138, 204);
      // dot matrix of the panel
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let y = 0; y < c.height; y += 5) ctx.fillRect(0, y, c.width, 1.6);
      for (let x = 0; x < c.width; x += 5) ctx.fillRect(x, 0, 1.6, c.height);
      tex.needsUpdate = true;
    },
  };
}

/**
 * A pair of closed, locked door leaves in a doorway of an outer wall that runs along x (at `z`, from `x0` to `x1`),
 * standing on the floor at `y`. They can't be walked through.
 */
export function lockedDoors(blockers: Blocker[], x0: number, x1: number, z: number, y: number, h: number, wood: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'locked-doors';
  const steel = new THREE.MeshStandardMaterial({ color: 0xa7adb1, roughness: 0.36, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2630, roughness: 0.08, metalness: 0.2 });
  const w = (x1 - x0) / 2;
  for (const k of [0, 1]) {
    const cx = x0 + w * (k + 0.5);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.05), wood);
    leaf.position.set(cx, y + h / 2, z);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.3, 0.056), glass);
    pane.position.set(cx, y + h * 0.7, z);
    // the bars across, and the chain through them
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.04, 0.12), steel);
    bar.position.set(cx, y + 1.0, z);
    g.add(leaf, pane, bar);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.16), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.4, metalness: 0.6 }));
  lock.position.set((x0 + x1) / 2, y + 0.93, z);
  g.add(lock);
  blockers.push([x0, z - 0.2, x1, z + 0.2, y, y + h]);
  return g;
}
