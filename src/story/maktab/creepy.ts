import * as THREE from 'three';
import { TAP } from './canteen';
import { near, type Change } from './changes';
import { F1, F2 } from './levels';
import type { MaktabGame } from './MaktabGame';
import { LAMPS, lampX, NIGHT_LAMPS } from './night';

/**
 * The creepy ones: each is a change of the way like any other (seeing it means going back), but it doesn't
 * stand still to be looked at. Something moves, closes, goes out or breathes, once, and is gone.
 * No chase, no blood, no face jumping at the screen.
 */

const onCorridor = (g: MaktabGame) => Math.abs(g.pos.y - F2) < 0.3 && Math.abs(g.pos.z) < 1.64 && Math.abs(g.pos.x) < 30;
/** Facing west, down the corridor. */
const west = (g: MaktabGame) => -Math.sin(g.yaw) < -0.75;
/** Left or right of where the player looks, for the stereo of a sound. */
const pan = (g: MaktabGame, x: number, z: number) => {
  const dx = x - g.pos.x;
  const dz = z - g.pos.z;
  return Math.max(-0.9, Math.min(0.9, (dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw)) / 5));
};
const behind = (g: MaktabGame, x: number, z: number) => {
  const dx = x - g.pos.x;
  const dz = z - g.pos.z;
  return (dx * -Math.sin(g.yaw) + dz * -Math.cos(g.yaw)) / Math.hypot(dx, dz) < -0.2;
};

// ---- her at the far end of the corridor: a second, and at the turn she is gone
/** Under the nearest lamp that is on, some fourteen metres ahead: near enough to see, far enough to be only a shape. */
let girlX = 0;
const girlAhead = (x: number) => {
  let best = lampX(0);
  NIGHT_LAMPS.forEach((on, i) => {
    if (on > 0 && lampX(i) <= x - 14) best = Math.max(best, lampX(i));
  });
  return best;
};
let girlT = -1;
let girlSeen = 0;
const girlEnd: Change = {
  id: 'x_girl_end',
  level: 1,
  ready: (g) => g.hasGirl,
  on: () => {
    girlT = -1;
    girlSeen = 0;
  },
  off: (g) => {
    if (girlT >= 0) g.showGirl(false);
    girlT = -1;
  },
  tick: (g, dt) => {
    if (girlT < 0) {
      if (onCorridor(g) && g.pos.x > 6 && west(g)) {
        girlT = 0;
        girlX = girlAhead(g.pos.x);
        g.showGirlAt(girlX, 0.45, Math.PI / 2, 9);
      }
      return;
    }
    girlT += dt;
    if (g.inView(girlX, F2 + 1.2, 0.45)) girlSeen += dt;
    if (girlT < 50 && (girlSeen > 1.1 || girlT > 9)) {
      g.showGirl(false);
      if (girlSeen > 1.1) g.blinkOut(0.22);
      girlT = 50;
    }
  },
};

// ---- somebody in the dark lobby below, looking up at you; look again and nobody
const LOBBY = { x: 0.5, z: 4.5 };
let lobbyT = -1;
let lobbySeen = 0;
const lobbyWatch: Change = {
  id: 'x_lobby_watch',
  level: 2,
  ready: (g) => g.hasGirl,
  on: (g) => {
    lobbyT = 0;
    lobbySeen = 0;
    g.showGirlAt(LOBBY.x, LOBBY.z, Math.PI, 0.4, true, F1);
  },
  off: (g) => {
    if (lobbyT >= 0) g.showGirl(false);
    lobbyT = -1;
  },
  tick: (g, dt) => {
    if (lobbyT < 0) return;
    lobbyT += dt;
    if (g.pos.y > F2 - 0.3 && g.inView(LOBBY.x, F1 + 1.5, LOBBY.z) && g.pitch < -0.18) lobbySeen += dt;
    // looked at long enough: a blink, and the lobby is empty; the change stays what it was
    if (lobbySeen > 0.9) {
      g.showGirl(false);
      g.blinkOut(0.2);
      lobbyT = -1;
    }
  },
};

// ---- the open door of 204 closes behind you, and the lock turns
const LAB = { x: 7.1, z: 1.6 };
let closeT = -1;
const doorClose: Change = {
  id: 'x_door_close',
  level: 2,
  on: () => (closeT = -1),
  off: (g) => {
    const d = g.school.shell.interactables.doorAt(LAB.x, F2, LAB.z);
    if (d) d.open = true;
    closeT = -1;
  },
  tick: (g, dt) => {
    if (closeT < 0) {
      if (onCorridor(g) && g.pos.x < LAB.x - 3.2 && behind(g, LAB.x, LAB.z)) {
        closeT = 0;
        const d = g.school.shell.interactables.doorAt(LAB.x, F2, LAB.z);
        if (d) d.open = false;
        g.audio.play('creak', { vol: 0.35, pan: pan(g, LAB.x, LAB.z), rate: 0.8 });
      }
      return;
    }
    const before = closeT;
    closeT += dt;
    if (before < 1.5 && closeT >= 1.5) g.audio.play('lock', { vol: 0.6, pan: pan(g, LAB.x, LAB.z) });
  },
};

// ---- the lamps go out one by one from the far end, towards you, and stop over your head
let lightsT = -1;
let lightsNext = 0;
const lightsFollow: Change = {
  id: 'x_lights_follow',
  level: 1,
  on: () => {
    lightsT = -1;
    lightsNext = 0;
  },
  off: (g) => {
    g.school.night.lamp.value.splice(0, LAMPS, ...NIGHT_LAMPS);
    lightsT = -1;
  },
  tick: (g, dt) => {
    if (lightsT < 0) {
      if (onCorridor(g) && g.pos.x < 18 && west(g)) lightsT = 0;
      return;
    }
    lightsT += dt;
    if (lightsT < 0.9 + lightsNext * 0.55 || lightsNext >= LAMPS) return;
    // not past the lamp over you
    if (lampX(lightsNext) > g.pos.x - 2) {
      lightsNext = LAMPS;
      return;
    }
    const v = g.school.night.lamp.value;
    if (v[lightsNext] > 0) g.audio.play('switch_off', { vol: 0.32, pan: pan(g, lampX(lightsNext), 0), rate: 0.9 + (lightsNext % 3) * 0.06 });
    v[lightsNext] = 0;
    lightsNext++;
  },
};

// ---- the intercom clicks on, and instead of Ergash aka somebody breathes; then a few notes of the music box
let breathT = -1;
const intercomBreath: Change = {
  id: 'x_intercom_breath',
  level: 3,
  on: () => (breathT = -1),
  off: (g) => {
    if (breathT >= 0 && breathT < 9) {
      g.audio.setLoop('musicbox', 0, 0.3);
      g.audio.intercom(false);
    }
    breathT = -1;
  },
  tick: (g, dt) => {
    if (breathT < 0) {
      if (onCorridor(g) && g.pos.x < 12 && !g.speaking) {
        breathT = 0;
        g.audio.intercom(true);
      }
      return;
    }
    const b = breathT;
    breathT += dt;
    const at = (s: number) => b < s && breathT >= s;
    if (at(0.5)) g.audio.play('breath', { vol: 0.55, lowpass: 2400 });
    if (at(3.4)) g.audio.play('breath', { vol: 0.45, lowpass: 2000, rate: 0.92 });
    if (at(5.6)) g.audio.setLoop('musicbox', 0.22, 0.6);
    if (at(8.4)) g.audio.setLoop('musicbox', 0, 0.8);
    if (at(9.2)) g.audio.intercom(false);
  },
};

// ---- in the library: books fall from the shelf behind you, one after another, and stay on the floor
/** A middle shelf of the stack nearest the door; the books slide out of whichever face you walked past. */
const SHELF = { x: -56.8, y: F2 + 1.235, z: -15.6 };
let books: THREE.Group | null = null;
let booksT = -1;
const fall: { o: THREE.Mesh; at: number; v: THREE.Vector3; w: THREE.Vector3; down: boolean }[] = [];
const booksFall: Change = {
  id: 'x_books_fall',
  level: 1,
  on: (g) => {
    books ??= makeBooks();
    books.visible = false;
    g.extra.add(books);
    booksT = -1;
  },
  off: (g) => {
    if (books) g.extra.remove(books);
    booksT = -1;
  },
  tick: (g, dt) => {
    if (!books) return;
    const inLib = g.pos.x < -49.2 && g.pos.z < -12 && g.pos.z > -21.5 && Math.abs(g.pos.y - F2) < 0.4;
    if (booksT < 0) {
      const d = Math.hypot(g.pos.x - SHELF.x, g.pos.z - SHELF.z);
      if (!inLib || d < 2.2 || d > 7 || !behind(g, SHELF.x, SHELF.z)) return;
      booksT = 0;
      // out of the face on your side, into your aisle
      const side = g.pos.x < SHELF.x ? -1 : 1;
      fall.length = 0;
      books.children.forEach((o, i) => {
        const m = o as THREE.Mesh;
        m.position.set(SHELF.x + side * 0.24, SHELF.y + m.scale.y / 2, SHELF.z + i * 0.055);
        m.rotation.set(0, 0, 0);
        fall.push({ o: m, at: i * 0.42 + (i % 2) * 0.13, v: new THREE.Vector3(side * (0.7 + (i % 3) * 0.25), 0.35, (i - 2) * 0.1), w: new THREE.Vector3((i % 2 ? 1 : -1) * 5, 2, side * (7 + i)), down: false });
      });
      books.visible = true;
    }
    booksT += dt;
    for (const f of fall) {
      if (f.down || booksT < f.at) continue;
      // off the shelf, over the edge, down to the floor with a thud and the flutter of pages
      f.v.y -= 9.8 * dt;
      f.o.position.addScaledVector(f.v, dt);
      f.o.rotation.x += f.w.x * dt;
      f.o.rotation.z += f.w.z * dt;
      if (f.o.position.y <= F2 + 0.025) {
        f.o.position.y = F2 + 0.025;
        f.o.rotation.set(Math.PI / 2, f.w.x * 0.3, f.w.z * 0.02);
        f.down = true;
        g.audio.play(f.at < 0.5 ? 'topple' : 'page', { vol: 0.5, pan: pan(g, f.o.position.x, f.o.position.z), rate: 1.2 + f.at * 0.1 });
      }
    }
  },
};

function makeBooks(): THREE.Group {
  const g = new THREE.Group();
  const hues = [0x7a2a24, 0x23426e, 0x2f5a3c, 0x8a6a2c, 0x4a3560];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: hues[i], roughness: 0.75 }));
    m.scale.set(0.16, 0.2 + (i % 3) * 0.03, 0.035 + (i % 2) * 0.012);
    g.add(m);
  }
  return g;
}

// ---- in the hall: two feet under the side curtain of the stage, as if somebody stood behind it
let feet: THREE.Group | null = null;
const feetCurtain: Change = {
  id: 'x_feet_curtain',
  level: 2,
  on: (g) => {
    if (!feet) {
      feet = new THREE.Group();
      const shoe = new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.6 });
      const sole = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.9 });
      // a rounded canvas shoe lying along z, toe towards the seats, on a thin dark sole
      const upper = new THREE.CapsuleGeometry(0.044, 0.16, 6, 12);
      upper.rotateX(Math.PI / 2);
      upper.scale(1, 0.82, 1);
      upper.translate(0, 0.046, -0.04);
      const base = new THREE.BoxGeometry(0.09, 0.016, 0.245);
      base.translate(0, 0.008, -0.04);
      for (const s of [-1, 1]) {
        const one = new THREE.Group();
        one.add(new THREE.Mesh(upper, shoe), new THREE.Mesh(base, sole));
        one.position.set(s * 0.075, 0, 0);
        one.rotation.y = s * 0.08;
        feet.add(one);
      }
      // the toes point at the seats, out from under the cloth
      feet.position.set(-51.12, F2 + 0.86, 4.98);
    }
    g.extra.add(feet);
  },
  off: (g) => {
    if (feet) g.extra.remove(feet);
  },
};

// ---- in the sports hall: out of the dark end, a ball rolls to your feet and stops
let ball: THREE.Mesh | null = null;
let ballT = -1;
const ballV = new THREE.Vector3();
const ballRoll: Change = {
  id: 'x_ball_roll',
  level: 1,
  on: (g) => {
    ball ??= new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.MeshStandardMaterial({ color: 0xc8581e, roughness: 0.7 }));
    ball.visible = false;
    g.extra.add(ball);
    ballT = -1;
  },
  off: (g) => {
    if (ball) g.extra.remove(ball);
    ballT = -1;
  },
  tick: (g, dt) => {
    if (!ball) return;
    const inGym = g.pos.x > 50 && Math.abs(g.pos.y - F1) < 0.4 && g.pos.z < 6;
    if (ballT < 0) {
      if (!inGym) return;
      ballT = 0;
      ball.position.set(64.2, F1 + 0.12, -14);
      ball.visible = true;
      g.audio.play('ball', { vol: 0.3, pan: pan(g, 64.2, -14), rate: 0.85 });
    }
    ballT += dt;
    const to = new THREE.Vector3(g.pos.x - ball.position.x, 0, g.pos.z - ball.position.z);
    const d = to.length();
    if (d < 0.75) return;
    const speed = Math.min(2.2, 0.6 + d * 0.25);
    ballV.copy(to).multiplyScalar(speed / d);
    ball.position.addScaledVector(ballV, dt);
    ball.rotation.x += (ballV.z / 0.12) * dt;
    ball.rotation.z -= (ballV.x / 0.12) * dt;
  },
};

// ---- in the canteen: the tap is shut, yet water runs, and in the water somebody whispers
let whisperT = 0;
const tapWhisper: Change = {
  id: 'x_tap_whisper',
  level: 3,
  on: () => (whisperT = 2),
  off: (g) => g.audio.setLoop('tap', 0, 0.3),
  tick: (g, dt) => {
    const k = g.pos.x < -33.5 && g.pos.y < F1 + 2.6 && !g.outside ? near(g, TAP, 14) : 0;
    g.audio.setLoop('tap', 0.55 * k, 0.4);
    if (k < 0.15 || (whisperT -= dt) > 0) return;
    whisperT = 6.5;
    g.audio.play('breath', { vol: 0.35 * k, pan: pan(g, TAP.x, TAP.z), rate: 1.25, lowpass: 1800 });
  },
};

// ---- the phone lights up by itself: its front camera shows the corridor behind you, and somebody in it
let selfieT = -1;
const selfie: Change = {
  id: 'x_selfie',
  level: 1,
  ready: (g) => g.hasGirl,
  on: () => (selfieT = -1),
  off: (g) => {
    if (selfieT >= 0 && selfieT < 4.2) g.setPhone(null);
    selfieT = -1;
  },
  tick: (g, dt) => {
    if (selfieT < 0) {
      if (onCorridor(g) && g.pos.x < 2 && g.pos.x > -12 && !g.speaking && !g.phoneShown) {
        selfieT = 0;
        g.audio.phoneVibrate();
        g.setPhone({ mode: 'photo', image: g.snapBehind(), time: g.clockNow() });
      }
      return;
    }
    const b = selfieT;
    selfieT += dt;
    if (b < 4.2 && selfieT >= 4.2) g.setPhone(null);
  },
};

export const CREEPY_CORRIDOR: Change[] = [girlEnd, lobbyWatch, doorClose, lightsFollow, intercomBreath, selfie];
export const CREEPY_LIBRARY: Change[] = [booksFall];
export const CREEPY_HALL: Change[] = [feetCurtain];
export const CREEPY_GYM: Change[] = [ballRoll];
export const CREEPY_CANTEEN: Change[] = [tapWhisper];
