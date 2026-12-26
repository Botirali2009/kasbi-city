import * as THREE from 'three';

/** Canvas-drawn textures for the night corridor: signs, plates, posters, clock face. */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Stair/exit pictogram (person walking through a door). */
function drawExitIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // door frame
  ctx.strokeRect(52, 6, 40, 88);
  // person
  ctx.beginPath();
  ctx.arc(30, 18, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, 30);
  ctx.lineTo(26, 58);
  ctx.lineTo(40, 76);
  ctx.lineTo(42, 94);
  ctx.moveTo(26, 58);
  ctx.lineTo(14, 74);
  ctx.lineTo(8, 92);
  ctx.moveTo(29, 38);
  ctx.lineTo(44, 50);
  ctx.moveTo(29, 38);
  ctx.lineTo(14, 48);
  ctx.stroke();
  ctx.restore();
}

/** Seven-segment digit; lit segments glow, unlit ones stay faintly visible like a real LED board. */
function drawSevenSeg(ctx: CanvasRenderingContext2D, d: number, x: number, y: number, w: number, h: number, on: string, off: string) {
  const segs: Record<number, string> = {
    0: 'abcdef',
    1: 'bc',
    2: 'abged',
    3: 'abgcd',
    4: 'fgbc',
    5: 'afgcd',
    6: 'afgedc',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcfgd',
  };
  const t = w * 0.2; // segment thickness
  const g = t * 0.18; // gap
  const hh = h / 2;
  const hor = (sx: number, sy: number) => {
    ctx.beginPath();
    ctx.moveTo(sx + g + t / 2, sy);
    ctx.lineTo(sx + g + t, sy - t / 2);
    ctx.lineTo(sx + w - g - t, sy - t / 2);
    ctx.lineTo(sx + w - g - t / 2, sy);
    ctx.lineTo(sx + w - g - t, sy + t / 2);
    ctx.lineTo(sx + g + t, sy + t / 2);
    ctx.closePath();
  };
  const ver = (sx: number, sy: number, len: number) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy + g + t / 2);
    ctx.lineTo(sx + t / 2, sy + g + t);
    ctx.lineTo(sx + t / 2, sy + len - g - t);
    ctx.lineTo(sx, sy + len - g - t / 2);
    ctx.lineTo(sx - t / 2, sy + len - g - t);
    ctx.lineTo(sx - t / 2, sy + g + t);
    ctx.closePath();
  };
  const paths: Record<string, () => void> = {
    a: () => hor(x, y + t / 2),
    g: () => hor(x, y + hh),
    d: () => hor(x, y + h - t / 2),
    f: () => ver(x + t / 2, y + t / 2, hh - t / 2),
    b: () => ver(x + w - t / 2, y + t / 2, hh - t / 2),
    e: () => ver(x + t / 2, y + hh, hh - t / 2),
    c: () => ver(x + w - t / 2, y + hh, hh - t / 2),
  };
  const lit = segs[d] ?? '';
  for (const k of 'abcdefg') {
    paths[k]();
    if (lit.includes(k)) {
      ctx.fillStyle = on;
      ctx.shadowColor = on;
      ctx.shadowBlur = 28;
    } else {
      ctx.fillStyle = off;
      ctx.shadowBlur = 0;
    }
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

/** Loop counter: a lit wall board with an exit pictogram and a big LED digit (or an exit arrow). */
export function makeCounterSign(): { texture: THREE.CanvasTexture; set: (n: number | 'exit') => void } {
  const [c, ctx] = canvas(1024, 496);
  const texture = toTex(c);
  const set = (n: number | 'exit') => {
    ctx.clearRect(0, 0, 1024, 496);
    // board body
    ctx.fillStyle = '#0a0c0f';
    roundRect(ctx, 0, 0, 1024, 496, 28);
    ctx.fill();
    // exit pictogram panel (green, like a real exit sign)
    ctx.fillStyle = '#0f8a3a';
    roundRect(ctx, 34, 34, 380, 428, 20);
    ctx.fill();
    ctx.strokeStyle = '#e9fff0';
    ctx.lineWidth = 8;
    roundRect(ctx, 50, 50, 348, 396, 14);
    ctx.stroke();
    drawExitIcon(ctx, 74, 90, 300, '#f4fff6');
    // LED area with dot matrix texture
    ctx.fillStyle = '#050607';
    roundRect(ctx, 446, 34, 544, 428, 20);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let yy = 48; yy < 452; yy += 12) for (let xx = 460; xx < 980; xx += 12) ctx.fillRect(xx, yy, 3, 3);
    if (n === 'exit') {
      ctx.strokeStyle = '#3dff7a';
      ctx.shadowColor = '#3dff7a';
      ctx.shadowBlur = 30;
      ctx.lineWidth = 40;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      // the way on is to the left of whoever reads the board, at both bends
      ctx.moveTo(900, 248);
      ctx.lineTo(560, 248);
      ctx.moveTo(670, 140);
      ctx.lineTo(550, 248);
      ctx.lineTo(670, 356);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      drawSevenSeg(ctx, Math.max(0, Math.min(9, n)), 600, 72, 236, 352, '#ffb12e', '#24190a');
    }
    // glass sheen
    const sh = ctx.createLinearGradient(0, 0, 0, 496);
    sh.addColorStop(0, 'rgba(255,255,255,0.07)');
    sh.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh;
    roundRect(ctx, 0, 0, 1024, 496, 28);
    ctx.fill();
    texture.needsUpdate = true;
  };
  set(0);
  return { texture, set };
}

function drawEye(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.quadraticCurveTo(cx, cy - r * 0.9, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy + r * 0.9, cx - r, cy);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, color: string, uturn: boolean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (uturn) {
    ctx.moveTo(x, y + 40);
    ctx.lineTo(x, y - 10);
    ctx.arc(x + 30, y - 10, 30, Math.PI, 0);
    ctx.lineTo(x + 60, y + 40);
    ctx.moveTo(x + 38, y + 18);
    ctx.lineTo(x + 60, y + 44);
    ctx.lineTo(x + 82, y + 18);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.moveTo(x + len - 26, y - 26);
    ctx.lineTo(x + len, y);
    ctx.lineTo(x + len - 26, y + 26);
  }
  ctx.stroke();
  ctx.restore();
}

/** Rules poster drawn only with pictograms. */
/** Little corridor in perspective: the "what you see" part of a rule row. */
function drawCorridorIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.06;
  ctx.lineJoin = 'round';
  ctx.strokeRect(x, y, s, s * 0.8);
  const ix = x + s * 0.36, iy = y + s * 0.3, iw = s * 0.28, ih = s * 0.24;
  ctx.strokeRect(ix, iy, iw, ih);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(ix, iy);
  ctx.moveTo(x + s, y); ctx.lineTo(ix + iw, iy);
  ctx.moveTo(x, y + s * 0.8); ctx.lineTo(ix, iy + ih);
  ctx.moveTo(x + s, y + s * 0.8); ctx.lineTo(ix + iw, iy + ih);
  ctx.stroke();
  // ceiling lamps
  ctx.fillStyle = color;
  ctx.fillRect(x + s * 0.42, y + s * 0.12, s * 0.16, s * 0.05);
  ctx.restore();
}

function drawBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, bg: string, kind: 'check' | 'warn') {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'check') {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.5, cy - r * 0.34);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.5);
    ctx.lineTo(cx, cy + r * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.45, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBigArrow(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, color: string, uturn: boolean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (!uturn) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + len - 30, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + len, y);
    ctx.lineTo(x + len - 46, y - 38);
    ctx.lineTo(x + len - 46, y + 38);
    ctx.closePath();
    ctx.fill();
  } else {
    const r = 40;
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + len - r, y - r);
    ctx.arc(x + len - r, y, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + 30, y + r);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.lineTo(x + 46, y + r - 38);
    ctx.lineTo(x + 46, y + r + 38);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Rules plaque: three icon rows, no words. */
export function makeRulesPoster(): THREE.CanvasTexture {
  const W = 640, H = 900;
  const [c, ctx] = canvas(W, H);
  // enamel plate
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f7f3e8');
  g.addColorStop(1, '#e9e2cf');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = `rgba(90,70,40,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  // header band with the school-night mark: moon + bell
  ctx.fillStyle = '#1d3a5f';
  ctx.fillRect(0, 0, W, 120);
  ctx.fillStyle = '#f3d27a';
  ctx.beginPath();
  ctx.arc(W / 2 - 40, 60, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d3a5f';
  ctx.beginPath();
  ctx.arc(W / 2 - 24, 50, 30, 0, Math.PI * 2);
  ctx.fill();
  // bell
  ctx.fillStyle = '#f3d27a';
  ctx.beginPath();
  ctx.moveTo(W / 2 + 30, 88);
  ctx.quadraticCurveTo(W / 2 + 34, 30, W / 2 + 60, 28);
  ctx.quadraticCurveTo(W / 2 + 86, 30, W / 2 + 90, 88);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W / 2 + 60, 96, 9, 0, Math.PI * 2);
  ctx.fill();

  const rowH = 250;
  const rows: Array<{ y: number; kind: 'ok' | 'bad' | 'exit' }> = [
    { y: 130, kind: 'ok' },
    { y: 130 + rowH, kind: 'bad' },
    { y: 130 + rowH * 2, kind: 'exit' },
  ];
  for (const r of rows) {
    const cy = r.y + rowH / 2;
    if (r.kind !== 'exit') {
      drawCorridorIcon(ctx, 50, cy - 75, 190, '#262626');
      drawBadge(ctx, 225, cy + 60, 38, r.kind === 'ok' ? '#2f8a3c' : '#c22a1f', r.kind === 'ok' ? 'check' : 'warn');
      if (r.kind === 'ok') drawBigArrow(ctx, 330, cy, 250, '#2f8a3c', false);
      else drawBigArrow(ctx, 330, cy, 250, '#c22a1f', true);
    } else {
      // LED counter at 8
      ctx.fillStyle = '#121212';
      ctx.fillRect(60, cy - 90, 170, 180);
      drawSevenSeg(ctx, 8, 95, cy - 70, 100, 140, '#ffb12e', '#2a1d0a');
      drawBigArrow(ctx, 270, cy, 130, '#262626', false);
      drawExitIcon(ctx, 430, cy - 80, 160, '#2f8a3c');
    }
    if (r.kind !== 'exit') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(40, r.y + rowH - 3, W - 80, 4);
    }
  }
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  return toTex(c);
}

/** Room number plate. */
export function makeRoomPlate(): { texture: THREE.CanvasTexture; set: (num: string) => void } {
  const [c, ctx] = canvas(256, 128);
  const texture = toTex(c);
  const set = (num: string) => {
    ctx.fillStyle = '#1c3d6b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d8c48a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#f2ead2';
    ctx.font = 'bold 78px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, 128, 68);
    texture.needsUpdate = true;
  };
  set('201');
  return { texture, set };
}

export function makeClockFace(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#f6f3ea';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1b1b1b';
  ctx.lineWidth = 8;
  ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const r1 = i % 5 === 0 ? 96 : 106;
    ctx.lineWidth = i % 5 === 0 ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.sin(a) * r1, 128 - Math.cos(a) * r1);
    ctx.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114);
    ctx.stroke();
  }
  return toTex(c);
}

/** Notice board papers. */
export function makePaper(seed: number, scary = false): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 340);
  ctx.fillStyle = scary ? '#e9e3d4' : ['#f4f1e8', '#f3ecd0', '#e7eef4', '#f6e8e8'][seed % 4];
  ctx.fillRect(0, 0, 256, 340);
  if (scary) {
    drawEye(ctx, 128, 150, 92, '#1a1a1a');
    ctx.fillStyle = 'rgba(120,10,10,0.85)';
    for (let i = 0; i < 6; i++) ctx.fillRect(60 + i * 26, 230 + (i % 2) * 8, 6, 40 + (i * 13) % 50);
  } else {
    let rnd = seed * 9301 + 49297;
    const r = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(28, 26, 140 + r() * 60, 18);
    ctx.fillStyle = '#6b6b6b';
    for (let y = 66; y < 310; y += 16) {
      if (r() < 0.12) continue;
      ctx.fillRect(28, y, 120 + r() * 80, 6);
    }
    if (seed % 3 === 0) {
      ctx.strokeStyle = '#1c3d6b';
      ctx.lineWidth = 3;
      ctx.strokeRect(150, 210, 80, 100);
    }
  }
  return toTex(c);
}

/** Night view behind the windows. */
export function makeNightWindow(day = false): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (day) {
    g.addColorStop(0, '#8fc4ef');
    g.addColorStop(1, '#e8f3fb');
  } else {
    g.addColorStop(0, '#060912');
    g.addColorStop(0.7, '#111a2c');
    g.addColorStop(1, '#1d2433');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  if (day) {
    ctx.fillStyle = '#5c8a3e';
    ctx.fillRect(0, 196, 256, 60);
    ctx.fillStyle = '#fff8d8';
    ctx.beginPath();
    ctx.arc(200, 54, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // distant street lamps and houses
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 200, 256, 56);
    for (let i = 0; i < 7; i++) {
      const x = 14 + i * 37 + (i % 2) * 6;
      ctx.fillStyle = `rgba(255,190,110,${0.5 + (i % 3) * 0.15})`;
      ctx.beginPath();
      ctx.arc(x, 196 - (i % 3) * 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(200,210,255,${Math.random() * 0.4})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 150, 1, 1);
    }
  }
  return toTex(c);
}

/** Shoe prints / hand prints decal on transparent background. */
export function makePrints(kind: 'shoe' | 'hand'): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = kind === 'shoe' ? 'rgba(52,30,20,0.85)' : 'rgba(110,12,12,0.8)';
  if (kind === 'shoe') {
    ctx.beginPath();
    ctx.ellipse(128, 90, 34, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(128, 190, 28, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(128, 160, 52, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    const fingers = [
      [70, 92, -0.5],
      [100, 64, -0.15],
      [132, 56, 0],
      [162, 66, 0.15],
      [190, 112, 0.6],
    ];
    for (const [x, y, a] of fingers) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) ctx.fillRect(100 + i * 18, 210, 5, 30 + i * 9);
  }
  return toTex(c);
}

/** Green emergency-exit sign face. */
export function makeExitSignFace(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 172);
  ctx.fillStyle = '#0f8a3a';
  ctx.fillRect(0, 0, 512, 172);
  ctx.strokeStyle = '#e9fff0';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 152);
  drawExitIcon(ctx, 150, 26, 120, '#f4fff6');
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(300, 86);
  ctx.lineTo(400, 86);
  ctx.moveTo(366, 54);
  ctx.lineTo(402, 86);
  ctx.lineTo(366, 118);
  ctx.stroke();
  return toTex(c);
}

/** Tiling facade: plaster with a grid of windows; returns colour map and lit-window emissive map. */
export function makeFacade(cols: number, rows: number, seed: number, wall = '#b9ab92'): { map: THREE.CanvasTexture; lit: THREE.CanvasTexture } {
  const W = 128 * cols;
  const Hh = 160 * rows;
  const [c, ctx] = canvas(W, Hh);
  const [c2, ctx2] = canvas(W, Hh);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = `rgba(60,50,40,${Math.random() * 0.08})`;
    ctx.fillRect(Math.random() * W, Math.random() * Hh, 3, 3);
  }
  ctx2.fillStyle = '#000';
  ctx2.fillRect(0, 0, W, Hh);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < rows; r++) {
    // floor band
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, r * 160 + 150, W, 10);
    for (let k = 0; k < cols; k++) {
      const x = k * 128 + 24;
      const y = r * 160 + 30;
      ctx.fillStyle = '#e8e6e0';
      ctx.fillRect(x - 5, y - 5, 90, 110);
      const lit = rnd() < 0.22;
      ctx.fillStyle = lit ? '#e8b56a' : '#141a22';
      ctx.fillRect(x, y, 80, 100);
      ctx.fillStyle = '#e8e6e0';
      ctx.fillRect(x + 38, y, 4, 100);
      if (lit) {
        ctx2.fillStyle = '#ffc27a';
        ctx2.fillRect(x, y, 80, 100);
        ctx2.fillStyle = '#000';
        ctx2.fillRect(x + 38, y, 4, 100);
      }
    }
  }
  const map = toTex(c);
  const lit = toTex(c2);
  return { map, lit };
}

export function makeSky(): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#02030a');
  g.addColorStop(0.45, '#0a1024');
  g.addColorStop(0.5, '#1a2236');
  g.addColorStop(0.52, '#1c1a1c');
  g.addColorStop(1, '#07080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 500; i++) {
    const y = Math.random() * 240;
    ctx.fillStyle = `rgba(220,228,255,${Math.random() * 0.8})`;
    ctx.fillRect(Math.random() * 1024, y, Math.random() < 0.1 ? 2 : 1, Math.random() < 0.1 ? 2 : 1);
  }
  // moon
  const mg = ctx.createRadialGradient(700, 110, 2, 700, 110, 60);
  mg.addColorStop(0, 'rgba(255,250,235,1)');
  mg.addColorStop(0.25, 'rgba(255,248,230,0.95)');
  mg.addColorStop(0.32, 'rgba(200,210,235,0.25)');
  mg.addColorStop(1, 'rgba(120,140,190,0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(700, 110, 60, 0, Math.PI * 2);
  ctx.fill();
  // warm city glow at the horizon
  const hg = ctx.createLinearGradient(0, 200, 0, 262);
  hg.addColorStop(0, 'rgba(255,150,70,0)');
  hg.addColorStop(1, 'rgba(255,150,70,0.16)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 200, 1024, 62);
  return toTex(c);
}

/** Soft radial light pool for street lamps (used additively on the ground). */
export function makeLightPool(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,170,80,0.9)');
  g.addColorStop(0.35, 'rgba(255,150,60,0.4)');
  g.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return toTex(c);
}

export function makeUzFlag(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 128);
  ctx.fillStyle = '#1eb5ea';
  ctx.fillRect(0, 0, 256, 42);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 42, 256, 44);
  ctx.fillStyle = '#1eb53a';
  ctx.fillRect(0, 86, 256, 42);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(0, 40, 256, 3);
  ctx.fillRect(0, 85, 256, 3);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(34, 21, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1eb5ea';
  ctx.beginPath();
  ctx.arc(39, 21, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 12; i++) ctx.fillRect(56 + (i % 5) * 9, 9 + Math.floor(i / 5) * 9, 4, 4);
  return toTex(c);
}

/** Faint halo that a lit board throws on the wall around it. */
export function makeHalo(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,214,150,0.55)');
  g.addColorStop(0.5, 'rgba(255,200,130,0.15)');
  g.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  return toTex(c);
}

/** CCTV monitor in the guard room: four grainy feeds of a dark school. */
export function makeCctvScreen(): THREE.CanvasTexture {
  const [c, ctx] = canvas(768, 432);
  ctx.fillStyle = '#050706';
  ctx.fillRect(0, 0, 768, 432);
  const feed = (fx: number, fy: number, kind: number) => {
    const w = 376, h = 208;
    const g = ctx.createLinearGradient(fx, fy, fx, fy + h);
    g.addColorStop(0, '#1c2420');
    g.addColorStop(1, '#0b100d');
    ctx.fillStyle = g;
    ctx.fillRect(fx, fy, w, h);
    ctx.strokeStyle = 'rgba(170,200,180,0.35)';
    ctx.lineWidth = 2;
    const cx = fx + w / 2, cy = fy + h * 0.45;
    if (kind < 3) {
      // corridor in perspective
      const vw = 46, vh = 34;
      ctx.beginPath();
      ctx.moveTo(fx, fy); ctx.lineTo(cx - vw, cy - vh);
      ctx.moveTo(fx + w, fy); ctx.lineTo(cx + vw, cy - vh);
      ctx.moveTo(fx, fy + h); ctx.lineTo(cx - vw, cy + vh);
      ctx.moveTo(fx + w, fy + h); ctx.lineTo(cx + vw, cy + vh);
      ctx.stroke();
      ctx.strokeRect(cx - vw, cy - vh, vw * 2, vh * 2);
      for (let i = 0; i < 4; i++) {
        const t = 0.2 + i * 0.2;
        ctx.fillStyle = `rgba(220,240,225,${0.5 - i * 0.1})`;
        ctx.fillRect(cx - 16 * (1 - t) - 4, fy + 8 + (cy - vh - fy) * t, 32 * (1 - t) + 8, 4);
      }
      if (kind === 1) {
        // someone standing far down the second floor
        ctx.fillStyle = 'rgba(5,8,6,0.9)';
        ctx.fillRect(cx + 6, cy - 14, 7, 30);
        ctx.beginPath();
        ctx.arc(cx + 9.5, cy - 18, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // school yard with a lamp
      ctx.fillStyle = 'rgba(200,190,150,0.25)';
      ctx.beginPath();
      ctx.ellipse(cx + 60, fy + h * 0.78, 70, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,180,170,0.4)';
      ctx.fillRect(cx + 58, fy + 40, 3, h * 0.72 - 40);
      ctx.fillStyle = 'rgba(255,230,170,0.9)';
      ctx.fillRect(cx + 52, fy + 36, 14, 6);
      ctx.strokeStyle = 'rgba(170,200,180,0.25)';
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(fx + 10 + i * 46, fy + h * 0.55);
        ctx.lineTo(fx + 10 + i * 46, fy + h * 0.66);
        ctx.stroke();
      }
    }
    // grain and scan lines
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(200,230,210,${Math.random() * 0.08})`;
      ctx.fillRect(fx + Math.random() * w, fy + Math.random() * h, 2, 2);
    }
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(fx, fy + y, w, 1);
    }
    ctx.fillStyle = 'rgba(220,240,225,0.85)';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`CAM ${kind + 1}`, fx + 10, fy + 22);
    ctx.fillText('24-05-2026 22:04', fx + w - 170, fy + h - 12);
    ctx.fillStyle = '#d0342c';
    ctx.beginPath();
    ctx.arc(fx + w - 16, fy + 16, 5, 0, Math.PI * 2);
    ctx.fill();
  };
  feed(4, 4, 0);
  feed(388, 4, 1);
  feed(4, 220, 2);
  feed(388, 220, 3);
  return toTex(c);
}

/** Key board on the guard room wall: hooks with keys and coloured tags. */
export function makeKeyBoard(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 384);
  const g = ctx.createLinearGradient(0, 0, 512, 384);
  g.addColorStop(0, '#7a5232');
  g.addColorStop(1, '#5d3c22');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 384);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(40,22,10,${0.08 + Math.random() * 0.08})`;
    ctx.beginPath();
    const y = Math.random() * 384;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + 6, 340, y - 6, 512, y + 3);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2e1c0f';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 374);
  const tags = ['#d9c24a', '#c8473b', '#3f78c2', '#4b9a5a', '#e0e0d8', '#d98b3a'];
  let n = 201;
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 5; k++) {
      const x = 62 + k * 96, y = 62 + r * 112;
      ctx.fillStyle = '#c9c9c9';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      const missing = r === 0 && k === 1; // the key you get: room 202 is gone
      if (!missing) {
        ctx.strokeStyle = '#b8b8b0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y + 14, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#b5ab88';
        ctx.fillRect(x - 3, y + 22, 6, 26);
        ctx.fillRect(x, y + 38, 8, 4);
        ctx.fillStyle = tags[(r * 5 + k) % tags.length];
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 10);
        ctx.lineTo(x + 40, y + 16);
        ctx.lineTo(x + 40, y + 36);
        ctx.lineTo(x + 10, y + 30);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1b1b1b';
        ctx.font = 'bold 13px Arial';
        ctx.fillText(String(n), x + 13, y + 28);
      }
      n++;
    }
  return toTex(c);
}

/** Floor sign at the stairwell: a big 2 with an arrow up. */
export function makeFloorSign(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#1d3a5f';
  roundRect(ctx, 6, 6, 244, 244, 26);
  ctx.fill();
  ctx.strokeStyle = '#f3efe2';
  ctx.lineWidth = 8;
  roundRect(ctx, 18, 18, 220, 220, 18);
  ctx.stroke();
  ctx.fillStyle = '#f3efe2';
  ctx.font = 'bold 150px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2', 100, 138);
  ctx.beginPath();
  ctx.moveTo(196, 70);
  ctx.lineTo(226, 112);
  ctx.lineTo(206, 112);
  ctx.lineTo(206, 190);
  ctx.lineTo(186, 190);
  ctx.lineTo(186, 112);
  ctx.lineTo(166, 112);
  ctx.closePath();
  ctx.fill();
  return toTex(c);
}

/** Uzbek ikat (abr) strip for the lobby columns: soft-edged vertical diamonds. */
export function makeIkat(kind: 'atlas' | 'adras'): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 512);
  const pal = kind === 'atlas' ? ['#7a1a3a', '#e9b23a', '#f4ead2', '#2b6b5a', '#c43a2f'] : ['#1f3f8a', '#e7e1cf', '#c9a23a', '#6a1e2e', '#3d7fbf'];
  ctx.fillStyle = pal[0];
  ctx.fillRect(0, 0, 128, 512);
  for (let y = -40; y < 560; y += 96) {
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = pal[1 + ((k + y / 96) % 4 | 0)];
      const w = 54 - k * 12, h = 48 - k * 10;
      ctx.beginPath();
      // ragged edges, like dyed threads
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r = 1 + (Math.random() - 0.5) * 0.12;
        const px = 64 + Math.sin(a) * w * r * (Math.abs(Math.cos(a)) * 0.2 + 0.8);
        const py = y + 48 + Math.cos(a) * h * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 512, 1, 3);
  }
  return toTex(c);
}

/** Certificates and diplomas in gold frames for the admin gallery wall. */
export function makeCertificates(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = '#e9e4d6';
  ctx.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 2; r++)
    for (let k = 0; k < 4; k++) {
      const x = 14 + k * 124, y = 14 + r * 122;
      ctx.fillStyle = '#b8902e';
      ctx.fillRect(x, y, 112, 108);
      ctx.fillStyle = '#faf6e8';
      ctx.fillRect(x + 7, y + 7, 98, 94);
      ctx.fillStyle = '#c9a23a';
      ctx.beginPath();
      ctx.arc(x + 56, y + 30, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7d7564';
      for (let l = 0; l < 5; l++) ctx.fillRect(x + 20, y + 52 + l * 9, 72 - (l % 2) * 18, 3);
    }
  return toTex(c);
}

/** Generic cloth flag (school flag: green with a book emblem). */
export function makeSchoolFlag(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 128);
  ctx.fillStyle = '#17804a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f3c63c';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 118, 256, 10);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(98, 44);
  ctx.quadraticCurveTo(116, 36, 128, 46);
  ctx.quadraticCurveTo(140, 36, 158, 44);
  ctx.lineTo(158, 86);
  ctx.quadraticCurveTo(140, 78, 128, 88);
  ctx.quadraticCurveTo(116, 78, 98, 86);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#17804a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 46);
  ctx.lineTo(128, 88);
  ctx.stroke();
  return toTex(c);
}

// ------------------------------------------------------------------ the missing classmate (chapter 1 clues)

/** The girl whose face fades out of the class photo: second row, fourth from the left. */
export const MISSING_IDX = 10;

/**
 * Class photo, 11-B: three rows of students in white shirts in front of the school.
 * `blur` smears the missing girl's face; `empty` leaves her place in the row blank.
 */
export function drawClassPhoto(ctx: CanvasRenderingContext2D, w: number, h: number, mode: 'normal' | 'blur' | 'empty' = 'normal') {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#9fbfd8');
  sky.addColorStop(0.45, '#d9d3c4');
  sky.addColorStop(1, '#8c8a82');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // school front behind them
  ctx.fillStyle = '#c9bfa8';
  ctx.fillRect(0, h * 0.12, w, h * 0.42);
  ctx.fillStyle = '#7d92a3';
  for (let i = 0; i < 9; i++) ctx.fillRect(w * 0.04 + i * w * 0.108, h * 0.18, w * 0.07, h * 0.12);
  let rnd = 77;
  const r = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  const skins = ['#e2b996', '#d6a47e', '#c99673', '#e8c3a1', '#b9845f'];
  const hairs = ['#1d1713', '#2b1f17', '#3a2a1e', '#16120f'];
  const rows = [
    { n: 9, y: 0.52, s: 0.085 },
    { n: 8, y: 0.66, s: 0.09 },
    { n: 7, y: 0.8, s: 0.098 },
  ];
  let idx = 0;
  for (const row of rows) {
    const sw = w / (row.n + 1);
    for (let i = 0; i < row.n; i++, idx++) {
      const x = sw * (i + 1) + (r() - 0.5) * sw * 0.15;
      const y = h * row.y;
      const s = w * row.s * 0.5;
      const girl = (idx * 7) % 3 !== 0;
      if (idx === MISSING_IDX) {
        if (mode === 'empty') continue;
      }
      // shirt
      ctx.fillStyle = '#f3f1ea';
      ctx.beginPath();
      ctx.ellipse(x, y + s * 1.9, s * 1.15, s * 1.2, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = girl ? '#23304a' : '#2b2b2b';
      ctx.fillRect(x - s * 0.14, y + s * 0.95, s * 0.28, s * 0.7);
      // head
      ctx.fillStyle = skins[Math.floor(r() * skins.length)];
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.35, s * 0.52, s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hairs[Math.floor(r() * hairs.length)];
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.02, s * 0.56, s * 0.38, 0, Math.PI, 0);
      ctx.fill();
      if (girl) {
        ctx.fillRect(x - s * 0.56, y, s * 0.18, s * 0.95);
        ctx.fillRect(x + s * 0.38, y, s * 0.18, s * 0.95);
      }
      ctx.fillStyle = '#2a1d16';
      ctx.fillRect(x - s * 0.22, y + s * 0.32, s * 0.1, s * 0.06);
      ctx.fillRect(x + s * 0.12, y + s * 0.32, s * 0.1, s * 0.06);
      if (idx === MISSING_IDX && mode === 'blur') {
        // her face smeared away, like wet paint
        // her face and hair smeared down the print, like wet paint dragged by a finger
        ctx.fillStyle = 'rgba(214,209,198,1)';
        ctx.beginPath();
        ctx.ellipse(x, y + s * 0.3, s * 0.75, s * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 9; k++) {
          ctx.fillStyle = `rgba(205,200,190,${0.9 - k * 0.08})`;
          ctx.fillRect(x - s * 0.6 + k * s * 0.13, y + s * 0.6, s * 0.1, s * (1.2 + ((k * 37) % 5) * 0.25));
        }
      }
    }
  }
  // print border and caption
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, h - h * 0.075, w, h * 0.075);
  ctx.fillStyle = '#3a3a3a';
  ctx.font = `600 ${Math.round(h * 0.045)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('11-B · 2026', w / 2, h - h * 0.038);
}

export function makeClassPhoto(mode: 'normal' | 'blur' | 'empty' = 'normal'): THREE.CanvasTexture {
  const [c, ctx] = canvas(640, 448);
  drawClassPhoto(ctx, 640, 448, mode);
  return toTex(c);
}

/** Chalk writing straight on the wall, transparent around the letters. */
export function makeChalkText(text: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(640, 220);
  ctx.translate(320, 110);
  ctx.rotate(-0.04);
  ctx.font = 'italic 700 92px "Comic Sans MS", "Segoe Print", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // rough chalk: many faint offset passes
  // rough chalk: hand-shaky strokes, letters by letter, then grain scraped out
  ctx.lineJoin = 'round';
  let x = -ctx.measureText(text).width / 2;
  for (const ch of text) {
    const w = ctx.measureText(ch).width;
    const jy = (Math.random() - 0.5) * 10;
    const rot = (Math.random() - 0.5) * 0.12;
    ctx.save();
    ctx.translate(x + w / 2, jy);
    ctx.rotate(rot);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `rgba(240,240,232,${0.1 + Math.random() * 0.1})`;
      ctx.fillText(ch, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    }
    ctx.strokeStyle = 'rgba(240,240,232,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeText(ch, 0, 0);
    ctx.restore();
    x += w;
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.7})`;
    const sz = Math.random() < 0.8 ? 1.5 : 3;
    ctx.fillRect((Math.random() - 0.5) * 640, (Math.random() - 0.5) * 220, sz, sz);
  }
  return toTex(c);
}

/** Incoming call screen of a phone lying on the floor. */
export function drawCallScreen(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1e3b33');
  g.addColorStop(1, '#0b1512');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d8efe6';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.28, w * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e3b33';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.255, w * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.36, w * 0.1, w * 0.06, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(w * 0.13)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(name, w / 2, h * 0.53);
  for (const [cx, col] of [
    [0.28, '#e0564c'],
    [0.72, '#3fbf74'],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(w * cx, h * 0.82, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function makeCallScreen(name: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(180, 360);
  drawCallScreen(ctx, 180, 360, name);
  return toTex(c);
}

/** Name sticker on a locker door. */
export function makeLockerTag(text: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(160, 64);
  ctx.fillStyle = '#f4f0e2';
  roundRect(ctx, 2, 2, 156, 60, 8);
  ctx.fill();
  ctx.fillStyle = '#1f3c6e';
  ctx.font = '700 38px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 34);
  return toTex(c);
}

/** The guard's duty register, open on today's page. */
export function makeRegisterPage(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 360);
  ctx.fillStyle = '#f2ecd8';
  ctx.fillRect(0, 0, 512, 360);
  ctx.strokeStyle = '#9db3cf';
  ctx.lineWidth = 1.5;
  for (let y = 70; y < 350; y += 30) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(498, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d07a7a';
  ctx.beginPath();
  ctx.moveTo(256, 10);
  ctx.lineTo(256, 350);
  ctx.stroke();
  ctx.fillStyle = '#1f2f63';
  ctx.font = 'italic 600 26px "Segoe Print", "Comic Sans MS", cursive';
  ctx.fillText('24-may', 30, 50);
  const rows = [
    ['11-B  Sardor', '17:20', '20:05'],
    ['11-B  Bekzod', '17:20', '20:40'],
    ['11-B  Dilnoza', '17:25', ''],
    ['11-B  Sen', '17:30', ''],
  ];
  ctx.font = 'italic 22px "Segoe Print", "Comic Sans MS", cursive';
  rows.forEach(([n, a, b], i) => {
    const y = 92 + i * 30;
    ctx.fillText(n, 22, y);
    ctx.fillText(a, 176, y);
    if (b) ctx.fillText(b, 270, y);
  });
  // a big question mark next to her empty "left at" box
  ctx.fillStyle = '#b02a2a';
  ctx.font = 'italic 700 30px "Segoe Print", "Comic Sans MS", cursive';
  ctx.fillText('?', 300, 154);
  return toTex(c);
}

/** Small square pictures of the five clues for the phone gallery (data URLs). */
export function clueThumbs(): Record<string, string> {
  const out: Record<string, string> = {};
  const S = 160;
  const mk = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    const [c, ctx] = canvas(S, S);
    draw(ctx);
    return c.toDataURL('image/jpeg', 0.85);
  };
  out.clue_photo = mk((ctx) => {
    ctx.save();
    ctx.translate(-S * 0.35, -S * 0.55);
    ctx.scale(1.9, 1.9);
    drawClassPhoto(ctx, 160, 112, 'blur');
    ctx.restore();
  });
  out.clue_locker = mk((ctx) => {
    ctx.fillStyle = '#122233';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#2f5d8a';
    ctx.fillRect(18, 10, 70, 140);
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(88, 10, 56, 140);
    ctx.fillStyle = '#3b7fd1';
    ctx.beginPath();
    ctx.moveTo(98, 40);
    ctx.quadraticCurveTo(120, 30, 136, 44);
    ctx.lineTo(128, 128);
    ctx.quadraticCurveTo(118, 136, 108, 124);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f0e2';
    ctx.fillRect(34, 26, 38, 15);
    ctx.fillStyle = '#1f3c6e';
    ctx.font = '700 12px Arial';
    ctx.fillText('D.K.', 41, 38);
  });
  out.clue_music = mk((ctx) => {
    ctx.fillStyle = '#0c0b0a';
    ctx.fillRect(0, 0, S, S);
    const g = ctx.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, 'rgba(255,214,150,0)');
    g.addColorStop(0.5, 'rgba(255,214,150,0.9)');
    g.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = '#5b3a22';
    ctx.fillRect(30, 10, 100, 150);
    ctx.fillStyle = g;
    ctx.fillRect(110, 10, 10, 150);
    ctx.fillStyle = '#ffd59a';
    ctx.font = '700 46px Arial';
    ctx.fillText('\u266A', 56, 92);
  });
  out.clue_chalk = mk((ctx) => {
    ctx.fillStyle = '#9a9b94';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#1f3b35';
    ctx.fillRect(0, S * 0.6, S, S * 0.4);
    ctx.fillStyle = '#f5f5ee';
    ctx.font = 'italic 700 30px "Comic Sans MS", cursive';
    ctx.textAlign = 'center';
    ctx.fillText('26-may', S / 2, 58);
    ctx.fillText("yo'q", S / 2, 92);
  });
  out.clue_phone = mk((ctx) => {
    ctx.fillStyle = '#6a5a4a';
    ctx.fillRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(0.35);
    ctx.fillStyle = '#111';
    ctx.fillRect(-36, -66, 72, 132);
    ctx.translate(-32, -60);
    drawCallScreen(ctx, 64, 120, 'Sardor');
    ctx.restore();
  });
  out.dil_note = mk((ctx) => {
    ctx.fillStyle = '#20242b';
    ctx.fillRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#f6f1e4';
    ctx.fillRect(-62, -44, 124, 88);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(0, 44);
    ctx.stroke();
    ctx.fillStyle = '#25336b';
    ctx.font = 'italic 600 19px "Segoe Print", cursive';
    ctx.textAlign = 'center';
    ctx.fillText('Iltimos,', 0, -6);
    ctx.fillText('chalma.', 0, 18);
    ctx.font = 'italic 500 13px "Segoe Print", cursive';
    ctx.fillText('D.', 44, 38);
    ctx.restore();
  });
  out.notebook = mk((ctx) => {
    ctx.fillStyle = '#f4efe0';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#a9bfd8';
    for (let y = 30; y < S; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#25336b';
    ctx.font = 'italic 600 17px "Segoe Print", cursive';
    ctx.fillText('Oxirgi', 14, 62);
    ctx.fillText("qo'ng'iroq", 14, 82);
    ctx.fillText('chalinmasin', 14, 102);
  });
  return out;
}

/** 11-B attendance page in the class journal: row 4 is blank, with a rubbed-out name still showing. */
export const JOURNAL_NAMES = ['Aziza', 'Bekzod', 'Javohir', '', 'Kamola', 'Madina', 'Nodir', 'Sardor', 'Shahzoda', 'Siz', 'Umid'];

function drawJournalPage(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const s = w / 480;
  ctx.save();
  ctx.scale(s, s);
  ctx.fillStyle = '#f5f0e2';
  ctx.fillRect(0, 0, 480, 640);
  // paper grain
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(120,100,70,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 480, Math.random() * 640, 1.5, 1.5);
  }
  ctx.fillStyle = '#2c3a5c';
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText('11-B · Davomat', 34, 58);
  ctx.font = '400 17px Georgia, serif';
  ctx.fillStyle = '#5b6680';
  ctx.fillText('25-may', 370, 58);
  const top = 96, rowH = 46;
  ctx.strokeStyle = '#9fb2cc';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 11; i++) {
    ctx.beginPath();
    ctx.moveTo(24, top + i * rowH);
    ctx.lineTo(456, top + i * rowH);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d98f8f';
  ctx.beginPath();
  ctx.moveTo(70, top - 10);
  ctx.lineTo(70, top + 11 * rowH);
  ctx.stroke();
  // date columns with ticks
  for (let c = 0; c < 4; c++) {
    const x = 300 + c * 40;
    ctx.strokeStyle = '#c7d3e3';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + 11 * rowH);
    ctx.stroke();
  }
  JOURNAL_NAMES.forEach((n, i) => {
    const y = top + i * rowH + 31;
    ctx.fillStyle = '#5b6680';
    ctx.font = '400 17px Georgia, serif';
    ctx.fillText(String(i + 1), 38, y);
    if (n) {
      ctx.fillStyle = '#24315a';
      ctx.font = 'italic 600 22px "Segoe Print", cursive';
      ctx.fillText(n, 84, y);
      ctx.fillStyle = '#3b6fb0';
      ctx.font = '600 18px Georgia, serif';
      for (let c = 0; c < 3; c++) ctx.fillText('+', 312 + c * 40, y);
    } else {
      // the erased name: a smudge of rubbed paper with a faint trace of the letters
      ctx.fillStyle = 'rgba(210,198,170,0.55)';
      ctx.beginPath();
      ctx.ellipse(170, y - 8, 104, 15, -0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(70,80,110,0.17)';
      ctx.font = 'italic 600 22px "Segoe Print", cursive';
      ctx.fillText('Dilnoza Karimova', 84, y);
      for (let k = 0; k < 52; k++) {
        ctx.fillStyle = `rgba(245,240,226,${0.5 + Math.random() * 0.4})`;
        ctx.fillRect(80 + Math.random() * 180, y - 22 + Math.random() * 26, 3 + Math.random() * 8, 1.5);
      }
    }
  });
  ctx.restore();
}

export function journalImage(): string {
  const [c, ctx] = canvas(480, 640);
  drawJournalPage(ctx, 480, 640);
  return c.toDataURL('image/jpeg', 0.88);
}

export function journalThumb(): string {
  const [c, ctx] = canvas(160, 160);
  ctx.save();
  ctx.translate(-90, -150);
  ctx.scale(1.4, 1.4);
  drawJournalPage(ctx, 480, 640);
  ctx.restore();
  return c.toDataURL('image/jpeg', 0.85);
}

/** Dark-green cover of the class journal with its label. */
export function makeJournalCover(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 340);
  ctx.fillStyle = '#1f4a3a';
  ctx.fillRect(0, 0, 256, 340);
  ctx.strokeStyle = '#d8c07a';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 228, 312);
  ctx.fillStyle = '#efe2b4';
  ctx.fillRect(48, 110, 160, 92);
  ctx.fillStyle = '#1f2e44';
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SINF', 128, 146);
  ctx.fillText('JURNALI', 128, 172);
  ctx.font = '600 20px Georgia, serif';
  ctx.fillText('11-B', 128, 196);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ================================================================ chapter 2: traces on the other paths
/** Woven fabric: fine crossing threads over a base colour, with soft folds. */
function drawFabric(ctx: CanvasRenderingContext2D, w: number, h: number, base: string) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.03})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = `rgba(0,0,30,${0.04 + Math.random() * 0.04})`;
    ctx.fillRect(x, 0, 1, h);
  }
  // folds: broad soft light and shadow bands
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * w;
    const g = ctx.createLinearGradient(x - 90, 0, x + 90, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,20,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(x, h / 2);
    ctx.rotate(-0.35 + Math.random() * 0.2);
    ctx.translate(-x, -h / 2);
    ctx.fillStyle = g;
    ctx.fillRect(x - 90, -h, 180, h * 3);
    ctx.restore();
  }
}

function drawScarfLabel(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawFabric(ctx, w, h, '#2f6fc0');
  // the sewn-in satin label, a little crooked
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.06);
  ctx.shadowColor = 'rgba(0,0,20,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#f6f2e6';
  ctx.fillRect(-150, -96, 300, 192);
  ctx.shadowColor = 'transparent';
  const sheen = ctx.createLinearGradient(-150, -96, 150, 96);
  sheen.addColorStop(0, 'rgba(255,255,255,0.35)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(200,190,170,0.25)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-150, -96, 300, 192);
  // stitches along both short ends
  ctx.strokeStyle = '#2a5fa8';
  ctx.lineWidth = 3;
  for (const x of [-138, 138]) {
    for (let y = -86; y < 86; y += 16) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 9);
      ctx.stroke();
    }
  }
  // her handwriting in blue ballpoint
  ctx.fillStyle = '#1d3f8a';
  ctx.textAlign = 'center';
  ctx.font = 'italic 700 46px "Segoe Print", "Comic Sans MS", cursive';
  ctx.fillText('D.K.', 0, -20);
  ctx.font = 'italic 700 58px "Segoe Print", "Comic Sans MS", cursive';
  ctx.fillText('26.05', 0, 56);
  ctx.restore();
}

export function scarfLabelImage(): string {
  const [c, ctx] = canvas(480, 640);
  drawScarfLabel(ctx, 480, 640);
  return c.toDataURL('image/jpeg', 0.88);
}

export function scarfThumb(): string {
  const [c, ctx] = canvas(160, 160);
  ctx.save();
  ctx.translate(-160, -240);
  ctx.scale(1.0, 1.0);
  drawScarfLabel(ctx, 480, 640);
  ctx.restore();
  return c.toDataURL('image/jpeg', 0.85);
}

/** The museum shelf where the old bell stood: a clean ring in the dust under its plaque. */
function drawEmptyShelf(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#d9cfbb');
  wall.addColorStop(1, '#b8ab92');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  // glass case edge on the left
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(18, 0, 6, h);
  // the shelf board in perspective
  const sy = h * 0.58;
  ctx.fillStyle = '#6a4325';
  ctx.beginPath();
  ctx.moveTo(0, sy);
  ctx.lineTo(w, sy);
  ctx.lineTo(w, sy + 150);
  ctx.lineTo(0, sy + 150);
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(40,20,8,${0.08 + Math.random() * 0.12})`;
    ctx.beginPath();
    const y = sy + Math.random() * 150;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a2d18';
  ctx.fillRect(0, sy + 150, w, 22);
  // dust over the board
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(225,215,195,${0.05 + Math.random() * 0.12})`;
    ctx.fillRect(Math.random() * w, sy + Math.random() * 148, 2, 1.5);
  }
  // the clean ring where the bell stood
  const cx = w / 2, cy = sy + 70;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 70, 26, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#6f4728';
  ctx.fillRect(cx - 80, cy - 30, 160, 60);
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = 'rgba(40,20,8,0.15)';
    ctx.beginPath();
    ctx.moveTo(cx - 80, cy - 20 + i * 6);
    ctx.lineTo(cx + 80, cy - 18 + i * 6);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(235,225,205,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 71, 27, 0, 0, Math.PI * 2);
  ctx.stroke();
  // small fingerprints in the dust beside it
  for (const [fx, fy] of [
    [cx + 105, cy + 8],
    [cx + 122, cy - 2],
    [cx - 112, cy + 12],
  ]) {
    ctx.fillStyle = 'rgba(110,72,40,0.7)';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 9, 5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // brass plaque
  ctx.save();
  ctx.translate(cx, sy + 118);
  const brass = ctx.createLinearGradient(-110, -20, 110, 20);
  brass.addColorStop(0, '#a8812f');
  brass.addColorStop(0.45, '#f0d58a');
  brass.addColorStop(1, '#9a7428');
  ctx.fillStyle = brass;
  roundRect(ctx, -118, -22, 236, 44, 5);
  ctx.fill();
  ctx.fillStyle = '#3a2a0c';
  ctx.textAlign = 'center';
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText("BIRINCHI QO'NG'IROQ", 0, -2);
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText('1961', 0, 15);
  ctx.restore();
  // an old photo leaning at the back
  ctx.save();
  ctx.translate(w * 0.82, sy - 120);
  ctx.rotate(0.05);
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(-60, -80, 120, 160);
  ctx.fillStyle = '#6e675c';
  ctx.fillRect(-50, -70, 100, 110);
  ctx.restore();
}

export function shelfImage(): string {
  const [c, ctx] = canvas(480, 640);
  drawEmptyShelf(ctx, 480, 640);
  return c.toDataURL('image/jpeg', 0.88);
}

export function shelfThumb(): string {
  const [c, ctx] = canvas(160, 160);
  ctx.save();
  ctx.translate(-160, -310);
  drawEmptyShelf(ctx, 480, 640);
  ctx.restore();
  return c.toDataURL('image/jpeg', 0.85);
}

/** Chat bubbles on a dark screen: her phone, or the unknown number. */
export function chatThumb(kind: 'dphone' | 'unknown'): string {
  const [c, ctx] = canvas(160, 160);
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, kind === 'dphone' ? '#2a3550' : '#3a1f2a');
  bg.addColorStop(1, '#0b0d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 160);
  const bubble = (x: number, y: number, w: number, me: boolean) => {
    ctx.fillStyle = me ? '#3b82f6' : 'rgba(255,255,255,0.22)';
    roundRect(ctx, x, y, w, 20, 9);
    ctx.fill();
    ctx.fillStyle = me ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.55)';
    for (let i = 0; i < Math.floor(w / 16); i++) ctx.fillRect(x + 8 + i * 13, y + 9, 9, 2.5);
  };
  if (kind === 'dphone') {
    bubble(10, 22, 104, false);
    bubble(52, 50, 98, true);
    bubble(10, 78, 116, false);
    bubble(70, 106, 80, true);
    // a small train on the last line
    ctx.fillStyle = '#f2c36b';
    roundRect(ctx, 14, 134, 40, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#0b0d14';
    ctx.fillRect(19, 137, 8, 5);
    ctx.fillRect(31, 137, 8, 5);
  } else {
    bubble(10, 30, 120, false);
    bubble(40, 62, 110, true);
    bubble(10, 94, 128, false);
    // her scarf colour as a thin ribbon at the top
    ctx.fillStyle = '#3b7fd1';
    ctx.fillRect(0, 0, 160, 8);
  }
  return c.toDataURL('image/jpeg', 0.85);
}

/** Black-and-white photo of the first graduates, for the museum walls. */
export function makeOldPhoto(seed: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(320, 240);
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(0, 0, 320, 240);
  const g = ctx.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, '#9b9488');
  g.addColorStop(1, '#5e584e');
  ctx.fillStyle = g;
  ctx.fillRect(14, 14, 292, 190);
  // rows of small figures
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9; i++) {
      const x = 34 + i * 31 + (row % 2) * 12 + rnd() * 4;
      const y = 70 + row * 42;
      ctx.fillStyle = `rgba(${30 + rnd() * 30},${28 + rnd() * 25},${25 + rnd() * 20},0.9)`;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = row === 0 ? 'rgba(235,232,225,0.85)' : 'rgba(40,38,36,0.85)';
      ctx.fillRect(x - 11, y + 9, 22, 26);
    }
  }
  // age: yellowing, spots and a crease
  ctx.fillStyle = 'rgba(190,160,90,0.18)';
  ctx.fillRect(0, 0, 320, 240);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(250,245,230,${rnd() * 0.35})`;
    ctx.fillRect(rnd() * 320, rnd() * 240, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  ctx.strokeStyle = 'rgba(255,250,235,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 60 + rnd() * 100);
  ctx.lineTo(320, 40 + rnd() * 140);
  ctx.stroke();
  ctx.fillStyle = '#3a342a';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(String(1961 + Math.floor(seed * 7) % 30), 250, 224);
  return toTex(c);
}

/** Brass plaque under the empty bell spot, and the museum's door sign. */
export function makePlaque(lines: string[], w = 512, h = 128): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const brass = ctx.createLinearGradient(0, 0, w, h);
  brass.addColorStop(0, '#a8812f');
  brass.addColorStop(0.45, '#f0d58a');
  brass.addColorStop(1, '#9a7428');
  ctx.fillStyle = brass;
  roundRect(ctx, 2, 2, w - 4, h - 4, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,55,10,0.6)';
  ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, w - 20, h - 20, 7);
  ctx.stroke();
  ctx.fillStyle = '#3a2a0c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((t, i) => {
    ctx.font = `${i === 0 ? 700 : 600} ${Math.round(h * (n > 1 ? 0.28 : 0.38))}px Georgia, serif`;
    ctx.fillText(t, w / 2, h / 2 + (i - (n - 1) / 2) * h * 0.34);
  });
  return toTex(c);
}

/** Medals and badges pinned on red velvet, for a display case. */
export function makeMedalBoard(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 256);
  const v = ctx.createRadialGradient(256, 128, 20, 256, 128, 300);
  v.addColorStop(0, '#8a1c22');
  v.addColorStop(1, '#4a0c10');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 8; i++) {
    const x = 50 + (i % 4) * 135, y = 70 + Math.floor(i / 4) * 115;
    ctx.fillStyle = ['#2a4fa0', '#c0392b', '#2e7d4f', '#d8b04a'][i % 4];
    ctx.fillRect(x - 12, y - 46, 24, 30);
    const m = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 22);
    m.addColorStop(0, i % 3 === 0 ? '#f5f5f5' : '#fff2b0');
    m.addColorStop(1, i % 3 === 0 ? '#8d8d8d' : '#a77d22');
    ctx.fillStyle = m;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
  return toTex(c);
}

/** The right-hand page of the class journal: today's plan, with a sticky note from the guard. */
function drawSchedulePage(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f3eedf';
  ctx.fillRect(0, 0, 480, 640);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(120,100,60,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 480, Math.random() * 640, 1.5, 1.5);
  }
  ctx.fillStyle = '#2c3a5c';
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText('Kun tartibi · 25-may', 34, 58);
  ctx.strokeStyle = '#9fb2cc';
  ctx.lineWidth = 1.4;
  const rows: [string, string][] = [
    ['07:50', 'Kirish, navbatchi Ergash aka'],
    ['08:00', "Muzey ko'rgazmasi (Tursunoy opa)"],
    ['08:30', 'Sinf soati, 202-xona'],
    ['09:15', 'Hovlida mashq'],
    ['09:40', 'Tanaffus'],
    ['10:00', 'Marosim boshlanadi'],
    ['10:45', "Oxirgi qo'ng'iroq"],
  ];
  rows.forEach(([t, what], i) => {
    const y = 120 + i * 54;
    ctx.beginPath();
    ctx.moveTo(24, y + 14);
    ctx.lineTo(456, y + 14);
    ctx.stroke();
    ctx.fillStyle = '#3b6fb0';
    ctx.font = '600 19px Georgia, serif';
    ctx.fillText(t, 34, y);
    ctx.fillStyle = '#24315a';
    ctx.font = 'italic 600 19px "Segoe Print", cursive';
    ctx.fillText(what, 108, y);
  });
  // the last line circled in red pencil
  ctx.strokeStyle = 'rgba(200,40,40,0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(170, 120 + 6 * 54 - 7, 150, 22, -0.03, 0, Math.PI * 2);
  ctx.stroke();
  // a yellow sticky note in the guard's hand
  ctx.save();
  ctx.translate(300, 540);
  ctx.rotate(0.06);
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#f7e27a';
  ctx.fillRect(-150, -62, 300, 124);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#3a3320';
  ctx.font = 'italic 600 18px "Segoe Print", cursive';
  ctx.textAlign = 'center';
  ctx.fillText('Topilgan narsalar', 0, -22);
  ctx.fillText('qorovulxonada.', 0, 4);
  ctx.fillText('Tanaffusda oling!', 0, 30);
  ctx.restore();
}

/** Both pages of the open class journal, for reading it in your hands. */
export function makeJournalSpread(): { left: THREE.CanvasTexture; right: THREE.CanvasTexture } {
  const [a, ca] = canvas(480, 640);
  drawJournalPage(ca, 480, 640);
  const [b, cb] = canvas(480, 640);
  drawSchedulePage(cb);
  return { left: toTex(a), right: toTex(b) };
}
