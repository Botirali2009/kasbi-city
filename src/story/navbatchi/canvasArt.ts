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
      ctx.moveTo(540, 248);
      ctx.lineTo(880, 248);
      ctx.moveTo(770, 140);
      ctx.lineTo(890, 248);
      ctx.lineTo(770, 356);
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
export function makeRulesPoster(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 720);
  ctx.fillStyle = '#efe9da';
  ctx.fillRect(0, 0, 512, 720);
  // paper texture speckle
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = `rgba(90,70,40,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 720, 2, 2);
  }
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 472, 680);
  const rows = [
    { y: 140, bad: false },
    { y: 360, bad: true },
  ];
  for (const r of rows) {
    drawEye(ctx, 140, r.y, 70, '#232323');
    if (r.bad) {
      ctx.strokeStyle = '#b3261e';
      ctx.lineWidth = 12;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const px = 70 + i * 18;
        const py = r.y + 90 + (i % 2 === 0 ? -10 : 10);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      drawArrow(ctx, 300, r.y, 0, '#b3261e', true);
    } else {
      ctx.strokeStyle = '#2f7d3a';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(100, r.y + 88);
      ctx.lineTo(128, r.y + 110);
      ctx.lineTo(180, r.y + 70);
      ctx.stroke();
      drawArrow(ctx, 270, r.y, 170, '#2f7d3a', false);
    }
  }
  // 8 in a circle -> exit
  ctx.strokeStyle = '#232323';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(140, 590, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#232323';
  ctx.font = 'bold 92px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('8', 140, 596);
  drawArrow(ctx, 230, 590, 70, '#232323', false);
  drawExitIcon(ctx, 330, 530, 120, '#232323');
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
