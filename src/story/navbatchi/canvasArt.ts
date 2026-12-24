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

/** Loop counter sign ("0".."8", or the exit icon). Returns a texture + redraw function. */
export function makeCounterSign(): { texture: THREE.CanvasTexture; set: (n: number | 'exit') => void } {
  const [c, ctx] = canvas(512, 256);
  const texture = toTex(c);
  const set = (n: number | 'exit') => {
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = '#1e2a24';
    roundRect(ctx, 6, 6, 500, 244, 22);
    ctx.fill();
    ctx.strokeStyle = '#d7e3d3';
    ctx.lineWidth = 6;
    roundRect(ctx, 18, 18, 476, 220, 16);
    ctx.stroke();
    drawExitIcon(ctx, 44, 50, 156, '#e6f0e2');
    ctx.fillStyle = n === 'exit' ? '#7be08f' : '#f5f2e8';
    if (n === 'exit') {
      ctx.lineWidth = 22;
      ctx.strokeStyle = '#7be08f';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(268, 128);
      ctx.lineTo(440, 128);
      ctx.moveTo(390, 74);
      ctx.lineTo(446, 128);
      ctx.lineTo(390, 182);
      ctx.stroke();
    } else {
      ctx.font = 'bold 190px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 350, 138);
    }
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
