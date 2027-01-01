import * as THREE from 'three';
import { createRng, FH, L1 } from './constants';

export interface PbrMapSet {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

export interface TextureBundle {
  sets: Record<string, PbrMapSet>;
  all: THREE.Texture[];
  setAnisotropy: (level: number) => void;
  dispose: () => void;
}

/** 0.5 on phones: drawn at half size per side, so these maps take a quarter of the memory. */
let canvasScale = 1;

/**
 * Pictures kept from an earlier visit (textureCache.ts), in the order the textures are made: when given, they are
 * used instead of drawing. If one doesn't fit, the rest is drawn as usual.
 */
let replay: ImageBitmap[] | null = null;
let kept: ImageBitmap[] | null = null;
let slot = 0;
/** What this visit drew, in the same order, to be kept for the next one; null when nobody asked. */
let record: (HTMLCanvasElement | THREE.DataTexture)[] | null = null;

/** Call before the textures are made: `pictures` from an earlier visit, or null to draw and keep them. */
export function useKeptTextures(pictures: ImageBitmap[] | null): void {
  replay = kept = pictures;
  slot = 0;
  record = [];
}

/** What was drawn, once the textures are made; null if nothing was, or nobody asked. */
export function drawnTextures(): (HTMLCanvasElement | { data: Uint8Array; width: number; height: number })[] | null {
  (globalThis as { __keptTextures?: string }).__keptTextures = `kept ${kept?.length ?? 0}, used ${slot}, made ${record?.length ?? 0}, still replaying ${!!replay}`;
  // nothing new to keep when every picture came from the last visit
  if (!record?.length || (kept && replay && slot === kept.length)) return null;
  return record.map((r) => (r instanceof HTMLCanvasElement ? r : { data: r.image.data as Uint8Array, width: r.image.width, height: r.image.height }));
}

/** Frees the kept pictures once the textures are made from them. */
export function releaseKeptTextures(): void {
  for (const p of kept ?? []) p.close();
  kept = null;
  replay = null;
  record = null;
}

/** The next kept picture if it has this size. */
function nextKept(w: number, h: number): ImageBitmap | null {
  if (!replay) return null;
  const p = replay[slot];
  if (p && p.width === w && p.height === h) {
    slot++;
    return p;
  }
  replay = null;
  return null;
}

function pixels(p: ImageBitmap): Uint8Array {
  const c = document.createElement('canvas');
  c.width = p.width;
  c.height = p.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(p, 0, 0);
  return new Uint8Array(g.getImageData(0, 0, p.width, p.height).data.buffer);
}

function dataTexture(data: Uint8Array, w: number, h: number, rx: number, ry: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  record?.push(tex);
  return tex;
}

/** Drawing code keeps using the full w x h coordinates whatever the real size is. */
function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * canvasScale));
  c.height = Math.max(1, Math.round(h * canvasScale));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.scale(c.width / w, c.height / h);
  return [c, ctx];
}

/**
 * Generates a tileable tangent-space normal map from a 2D canvas luminance height field.
 */
function normalFromCanvas(source: HTMLCanvasElement, strength: number, rx = 1, ry = 1): THREE.DataTexture {
  const w = source.width;
  const h = source.height;
  const kept = nextKept(w, h);
  if (kept) return dataTexture(pixels(kept), w, h, rx, ry);
  const ctx = source.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const heights = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    heights[i] = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
  }

  const data = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return heights[wy * w + wx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const nx = -dX * invLen;
      const ny = dY * invLen;
      const nz = invLen;

      const idx = (y * w + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return dataTexture(data, w, h, rx, ry);
}

/**
 * Generates a linear roughness map from a height canvas mapped into [minR, maxR].
 */
function roughnessFromCanvas(
  source: HTMLCanvasElement,
  minR: number,
  maxR: number,
  invert = false,
  rx = 1,
  ry = 1,
): THREE.DataTexture {
  const w = source.width;
  const h = source.height;
  const kept = nextKept(w, h);
  if (kept) return dataTexture(pixels(kept), w, h, rx, ry);
  const ctx = source.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    let lum = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
    if (invert) lum = 1 - lum;
    const val = Math.round(Math.max(0, Math.min(1, minR + lum * (maxR - minR))) * 255);
    data[o] = val;
    data[o + 1] = val;
    data[o + 2] = val;
    data[o + 3] = 255;
  }
  return dataTexture(data, w, h, rx, ry);
}

export function createTextureBundle(anisotropy: number, scale = 1): TextureBundle {
  canvasScale = scale;
  const rnd = createRng(20261115);
  const all: THREE.Texture[] = [];
  const sets: Record<string, PbrMapSet> = {};

  function track<T extends THREE.Texture>(t: T): T {
    t.anisotropy = anisotropy;
    all.push(t);
    return t;
  }

  function ctex(
    w: number,
    h: number,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    rx = 1,
    ry?: number,
    ox = 0,
    oy = 0,
    clampEdge = false,
  ): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
    const [c, g] = makeCanvas(w, h);
    const kept = nextKept(c.width, c.height);
    if (kept) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(kept, 0, 0);
    } else draw(g, w, h);
    record?.push(c);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(rx, ry ?? rx);
    if (ox || oy) t.offset.set(ox, oy);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return { tex: track(t), canvas: c };
  }

  function speck(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, size = 2): void {
    for (let i = 0; i < n; i++) {
      const dark = rnd() < 0.5;
      g.fillStyle = `${dark ? 'rgba(0,0,0,' : 'rgba(255,255,255,'}${(rnd() * alpha).toFixed(3)})`;
      const s = 1 + rnd() * size;
      g.fillRect(rnd() * w, rnd() * h, s, s);
    }
  }

  function addSet(
    key: string,
    w: number,
    h: number,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    opts: {
      rx?: number;
      ry?: number;
      ox?: number;
      oy?: number;
      clamp?: boolean;
      normalStrength?: number;
      roughRange?: [number, number];
      invertRough?: boolean;
      heightDraw?: (g: CanvasRenderingContext2D, w: number, h: number) => void;
    } = {},
  ): void {
    const rx = opts.rx ?? 1;
    const ry = opts.ry ?? rx;
    const { tex, canvas } = ctex(w, h, draw, rx, ry, opts.ox ?? 0, opts.oy ?? 0, opts.clamp ?? false);
    const set: PbrMapSet = { map: tex };

    let hCanvas = canvas;
    // with kept pictures the normal and roughness maps come from them too: no height field is needed
    if (opts.heightDraw && !replay) {
      const [hc, hg] = makeCanvas(w, h);
      opts.heightDraw(hg, w, h);
      hCanvas = hc;
    }
    if (opts.normalStrength && opts.normalStrength > 0) {
      const nm = normalFromCanvas(hCanvas, opts.normalStrength, rx, ry);
      if (opts.ox || opts.oy) nm.offset.set(opts.ox ?? 0, opts.oy ?? 0);
      set.normalMap = track(nm);
    }
    if (opts.roughRange) {
      const rm = roughnessFromCanvas(hCanvas, opts.roughRange[0], opts.roughRange[1], opts.invertRough ?? false, rx, ry);
      if (opts.ox || opts.oy) rm.offset.set(opts.ox ?? 0, opts.oy ?? 0);
      set.roughnessMap = track(rm);
    }
    sets[key] = set;
  }

  // 1. Clean warm-ivory architectural stucco plaster (matching real facade photos)
  addSet(
    'plaster',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#f0eee8';
      g.fillRect(0, 0, w, h);
      // Soft plaster troweling clouds
      for (let i = 0; i < 65; i++) {
        const cx = rnd() * w;
        const cy = rnd() * h;
        const r = 24 + rnd() * 68;
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        const warm = rnd() < 0.55;
        rg.addColorStop(0, warm ? 'rgba(210,206,196,0.1)' : 'rgba(255,254,250,0.14)');
        rg.addColorStop(1, 'rgba(240,238,232,0)');
        g.fillStyle = rg;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      speck(g, w, h, 4800, 0.045, 2.2);
    },
    { rx: 1 / 4, normalStrength: 1.25, roughRange: [0.76, 0.94], invertRough: true },
  );

  // 2. Terracotta-orange vertical accent panels (ONLY on the 2 inner bays flanking the round canopy!)
  addSet(
    'terracotta',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#cf743f';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) {
        const cx = rnd() * w;
        const cy = rnd() * h;
        const r = 18 + rnd() * 42;
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        rg.addColorStop(0, rnd() < 0.5 ? 'rgba(165,78,34,0.11)' : 'rgba(236,152,98,0.11)');
        rg.addColorStop(1, 'rgba(207,116,63,0)');
        g.fillStyle = rg;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      speck(g, w, h, 2200, 0.06, 2.2);
      g.strokeStyle = 'rgba(115,50,20,0.18)';
      g.lineWidth = 1.5;
      for (let y = 0; y < h; y += 64) {
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(w, y + 0.5);
        g.stroke();
      }
    },
    { rx: 1 / 1.8, normalStrength: 1.4, roughRange: [0.68, 0.88], invertRough: true },
  );

  // 2b. Cool medium architectural grey window-bay panels (outer wings & side/rear facades matching real photos!)
  addSet(
    'facadeGrey',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#858a90';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) {
        const cx = rnd() * w;
        const cy = rnd() * h;
        const r = 18 + rnd() * 45;
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        rg.addColorStop(0, rnd() < 0.5 ? 'rgba(92,98,105,0.12)' : 'rgba(165,170,176,0.12)');
        rg.addColorStop(1, 'rgba(133,138,144,0)');
        g.fillStyle = rg;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      speck(g, w, h, 2200, 0.055, 2.1);
      g.strokeStyle = 'rgba(58,64,70,0.22)';
      g.lineWidth = 1.5;
      for (let y = 0; y < h; y += 64) {
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(w, y + 0.5);
        g.stroke();
      }
    },
    { rx: 1 / 1.8, normalStrength: 1.4, roughRange: [0.68, 0.88], invertRough: true },
  );

  // 3. Large-format matte-satin grey facade composite panels (center entrance piers)
  addSet(
    'facadeTile',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#8e979e';
      g.fillRect(0, 0, w, h);
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          const v = 138 + Math.floor((rnd() - 0.5) * 10);
          g.fillStyle = `rgb(${v},${v + 5},${v + 10})`;
          g.fillRect(col * 128 + 3, row * 128 + 3, 122, 122);
        }
      }
      speck(g, w, h, 1200, 0.03, 2);
      g.strokeStyle = 'rgba(42,48,54,0.72)';
      g.lineWidth = 3;
      g.strokeRect(1.5, 1.5, w - 3, h - 3);
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    },
    { rx: 1 / 1.8, normalStrength: 2.2, roughRange: [0.34, 0.56], invertRough: true },
  );

  // 4. White composite cladding (curved round entrance canopy drum)
  addSet(
    'cladding',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#f2f3f5';
      g.fillRect(0, 0, w, h);
      const cols = 8;
      const cw = w / cols;
      for (let i = 0; i < cols; i++) {
        const shade = 240 + Math.floor((rnd() - 0.5) * 6);
        g.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
        g.fillRect(i * cw + 2, 2, cw - 4, h - 4);
        g.fillStyle = 'rgba(70,80,90,0.38)';
        g.fillRect(i * cw, 0, 2, h);
      }
      g.fillStyle = 'rgba(70,80,90,0.22)';
      g.fillRect(0, h * 0.5, w, 2);
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.fillRect(0, 0, w, 5);
    },
    { rx: 4.5, ry: 1, normalStrength: 2.4, roughRange: [0.24, 0.42] },
  );

  // 5. Dark speckled granite plinth (base of building & porch walls)
  addSet(
    'plinth',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#5c6066';
      g.fillRect(0, 0, w, h);
      const cols = ['#45484d', '#73787e', '#3a3d42', '#8a8e94'];
      for (let i = 0; i < 3200; i++) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.globalAlpha = 0.35 + rnd() * 0.45;
        const s = 1 + rnd() * 2.5;
        g.fillRect(rnd() * w, rnd() * h, s, s);
      }
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(28,30,34,0.45)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    },
    { rx: 1 / 1.6, normalStrength: 2.0, roughRange: [0.42, 0.68], invertRough: true },
  );

  // 6. Wavy concrete courtyard pavers ("bruschatka") matching real photos
  const drawBruschatka = (g: CanvasRenderingContext2D, w: number, h: number, baseRgb: [number, number, number], heightOnly: boolean) => {
    g.fillStyle = heightOnly ? '#222222' : '#7a7874';
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x0 = c * cw + shift;
        const y0 = r * rh;
        const jitter = Math.floor((rnd() - 0.5) * 20);
        if (heightOnly) {
          const v = 195 + Math.floor((rnd() - 0.5) * 25);
          g.fillStyle = `rgb(${v},${v},${v})`;
        } else {
          g.fillStyle = `rgb(${baseRgb[0] + jitter},${baseRgb[1] + jitter},${baseRgb[2] + jitter})`;
        }
        g.beginPath();
        const pad = 2.2;
        const wave = 4.5;
        g.moveTo(x0 + pad, y0 + pad);
        g.bezierCurveTo(x0 + cw * 0.33, y0 + pad - wave, x0 + cw * 0.66, y0 + pad + wave, x0 + cw - pad, y0 + pad);
        g.lineTo(x0 + cw - pad, y0 + rh - pad);
        g.bezierCurveTo(x0 + cw * 0.66, y0 + rh - pad + wave, x0 + cw * 0.33, y0 + rh - pad - wave, x0 + pad, y0 + rh - pad);
        g.closePath();
        g.fill();
      }
    }
    speck(g, w, h, heightOnly ? 1600 : 3200, heightOnly ? 0.08 : 0.06, 2);
  };

  addSet(
    'paving',
    512,
    512,
    (g, w, h) => drawBruschatka(g, w, h, [172, 169, 163], false),
    {
      rx: 1 / 1.8,
      normalStrength: 2.6,
      roughRange: [0.68, 0.92],
      invertRough: true,
      heightDraw: (g, w, h) => drawBruschatka(g, w, h, [180, 180, 180], true),
    },
  );

  // 7. Central terracotta-red courtyard walkway pavers
  addSet(
    'pavingRed',
    512,
    512,
    (g, w, h) => drawBruschatka(g, w, h, [164, 96, 84], false),
    {
      rx: 1 / 1.8,
      normalStrength: 2.6,
      roughRange: [0.64, 0.88],
      invertRough: true,
      heightDraw: (g, w, h) => drawBruschatka(g, w, h, [180, 180, 180], true),
    },
  );

  // 8. Marble / travertine entrance porch & steps tiles
  addSet(
    'marbleSteps',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#e8e2d6';
      g.fillRect(0, 0, w, h);
      const grid = 4;
      const s = w / grid;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const v = 228 + Math.floor((rnd() - 0.5) * 14);
          g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
          g.fillRect(c * s + 2, r * s + 2, s - 4, s - 4);
          // Subtle travertine veins
          g.strokeStyle = 'rgba(175,164,148,0.28)';
          g.lineWidth = 1.5;
          for (let k = 0; k < 3; k++) {
            const yy = r * s + 16 + rnd() * (s - 32);
            g.beginPath();
            g.moveTo(c * s + 4, yy);
            g.bezierCurveTo(c * s + s * 0.4, yy - 6, c * s + s * 0.7, yy + 6, c * s + s - 4, yy + (rnd() - 0.5) * 6);
            g.stroke();
          }
        }
      }
      g.strokeStyle = 'rgba(130,122,110,0.42)';
      g.lineWidth = 2;
      for (let i = 0; i <= grid; i++) {
        g.beginPath();
        g.moveTo(i * s, 0);
        g.lineTo(i * s, h);
        g.moveTo(0, i * s);
        g.lineTo(w, i * s);
        g.stroke();
      }
    },
    { rx: 1 / 1.8, normalStrength: 1.2, roughRange: [0.22, 0.38], invertRough: true },
  );

  // 9. Solar panel photovoltaic array texture (south-facing roof)
  addSet(
    'solar',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#d4dae0';
      g.fillRect(0, 0, w, h);
      const cols = 6;
      const rows = 10;
      const pad = 8;
      const cw = (w - pad * 2) / cols;
      const ch = (h - pad * 2) / rows;
      g.fillStyle = '#102242';
      g.fillRect(pad, pad, w - pad * 2, h - pad * 2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = pad + c * cw;
          const y = pad + r * ch;
          const gr = g.createLinearGradient(x, y, x + cw, y + ch);
          gr.addColorStop(0, '#132a54');
          gr.addColorStop(0.5, '#1a3a70');
          gr.addColorStop(1, '#0e1f3d');
          g.fillStyle = gr;
          g.fillRect(x + 1.5, y + 1.5, cw - 3, ch - 3);
          // Silver busbars
          g.fillStyle = 'rgba(205,220,238,0.45)';
          g.fillRect(x + cw * 0.32, y + 2, 1.2, ch - 4);
          g.fillRect(x + cw * 0.68, y + 2, 1.2, ch - 4);
        }
      }
      // Corner aluminum frame highlight
      g.strokeStyle = '#9aa4b0';
      g.lineWidth = 4;
      g.strokeRect(4, 4, w - 8, h - 8);
    },
    { rx: 1 / 1.1, ry: 1 / 1.7, normalStrength: 1.6, roughRange: [0.12, 0.28] },
  );

  // 10. Ribbed standing-seam metal roof
  addSet(
    'roof',
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#929ca6';
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.fillRect(x, 0, 3, h);
        g.fillStyle = 'rgba(30,38,48,0.32)';
        g.fillRect(x + 3, 0, 3, h);
      }
      speck(g, w, h, 450, 0.04, 2);
    },
    { rx: 1 / 2.2, normalStrength: 2.2, roughRange: [0.34, 0.56] },
  );

  // 11. Grass & natural lawn
  addSet(
    'grass',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#538337';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        const cx = rnd() * w;
        const cy = rnd() * h;
        const r = 30 + rnd() * 75;
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        rg.addColorStop(0, rnd() < 0.5 ? 'rgba(62,108,38,0.28)' : 'rgba(118,150,58,0.22)');
        rg.addColorStop(1, 'rgba(83,131,55,0)');
        g.fillStyle = rg;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      for (let i = 0; i < 11000; i++) {
        const v = rnd();
        g.fillStyle =
          v < 0.35
            ? 'rgba(36,78,24,0.52)'
            : v < 0.72
              ? 'rgba(116,158,56,0.45)'
              : 'rgba(156,154,72,0.28)';
        g.fillRect(rnd() * w, rnd() * h, 1.6, 3 + rnd() * 4);
      }
    },
    { rx: 1 / 8, normalStrength: 2.0, roughRange: [0.82, 0.98] },
  );

  // 12. Asphalt street
  addSet(
    'asphalt',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#474a4f';
      g.fillRect(0, 0, w, h);
      speck(g, w, h, 4800, 0.14, 2);
    },
    { rx: 1 / 4.5, normalStrength: 2.4, roughRange: [0.78, 0.96] },
  );

  // 13. Artificial turf football pitch (alternating mowed green stripes + white lines)
  addSet(
    'field',
    512,
    1024,
    (g, w, h) => {
      const stripes = 12;
      const sh = h / stripes;
      for (let j = 0; j < stripes; j++) {
        g.fillStyle = j % 2 ? '#347d39' : '#4a9846';
        g.fillRect(0, j * sh, w, sh);
      }
      // Micro artificial turf grain
      speck(g, w, h, 14000, 0.08, 1.5);
      // Crisp white pitch markings
      g.strokeStyle = '#f8f9fa';
      g.lineWidth = 6;
      g.strokeRect(20, 20, w - 40, h - 40);
      g.beginPath();
      g.moveTo(20, h / 2);
      g.lineTo(w - 20, h / 2);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#f8f9fa';
      g.beginPath();
      g.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
      g.fill();
      // Penalty boxes
      g.strokeRect(w / 2 - 125, 20, 250, 118);
      g.strokeRect(w / 2 - 58, 20, 116, 46);
      g.strokeRect(w / 2 - 125, h - 138, 250, 118);
      g.strokeRect(w / 2 - 58, h - 66, 116, 46);
    },
    { rx: 1, ry: 1, clamp: true, normalStrength: 1.5, roughRange: [0.78, 0.95] },
  );

  // 14. Green metal chain-link mesh fence for the football pitch
  addSet(
    'pitchMesh',
    64,
    64,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#1f5e3b';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(w, h);
      g.moveTo(w, 0);
      g.lineTo(0, h);
      g.moveTo(-w / 2, h / 2);
      g.lineTo(w / 2, -h / 2);
      g.moveTo(w / 2, h * 1.5);
      g.lineTo(w * 1.5, h / 2);
      g.stroke();
    },
    { rx: 1 / 0.22, ry: 1 / 0.22 },
  );

  // 15. Concrete, wood, hedge, flowers
  addSet(
    'concrete',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#c5c1b7';
      g.fillRect(0, 0, w, h);
      speck(g, w, h, 2600, 0.08, 2.5);
    },
    { rx: 1 / 2.2, normalStrength: 1.6, roughRange: [0.78, 0.94] },
  );

  addSet(
    'wood',
    128,
    256,
    (g, w, h) => {
      g.fillStyle = '#6c4226';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 110; i++) {
        g.fillStyle = `rgba(38,18,6,${(rnd() * 0.28).toFixed(2)})`;
        g.fillRect(rnd() * w, 0, 1 + rnd() * 2.5, h);
      }
    },
    { rx: 1, normalStrength: 1.4, roughRange: [0.46, 0.68] },
  );

  addSet(
    'hedge',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#336128';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3400; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(20,52,16,0.62)' : 'rgba(98,144,52,0.55)';
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 1.2 + rnd() * 3.2, 0, Math.PI * 2);
        g.fill();
      }
    },
    { rx: 1 / 1.4, normalStrength: 2.8, roughRange: [0.75, 0.95] },
  );

  addSet(
    'flowers',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#3e6f2c';
      g.fillRect(0, 0, w, h);
      const cols = ['#ef5b25', '#f4a924', '#e03e2d', '#f9dc5c', '#ffffff', '#d8457a'];
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(25,60,20,0.55)' : 'rgba(104,148,54,0.48)';
        g.fillRect(rnd() * w, rnd() * h, 2, 4);
      }
      for (let i = 0; i < 650; i++) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 2.2 + rnd() * 2.8, 0, Math.PI * 2);
        g.fill();
      }
    },
    { rx: 1 / 2.6, normalStrength: 2.2, roughRange: [0.7, 0.92] },
  );

  // 16. Fake windows (for back auxiliary building)
  addSet(
    'winFake',
    128,
    160,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#96c2ea');
      gr.addColorStop(0.5, '#3d79bc');
      gr.addColorStop(1, '#234c80');
      g.fillStyle = '#f4f5f2';
      g.fillRect(0, 0, w, h);
      g.fillStyle = gr;
      g.fillRect(7, 7, w - 14, h - 14);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.moveTo(10, h * 0.55);
      g.lineTo(w * 0.62, 10);
      g.lineTo(w * 0.88, 10);
      g.lineTo(10, h * 0.92);
      g.fill();
      g.fillStyle = '#f4f5f2';
      g.fillRect(w / 2 - 3, 0, 6, h);
      g.fillRect(0, h * 0.32, w, 5);
    },
    { clamp: true },
  );

  // 17. Polished speckled granite-terrazzo corridor & atrium floor (matching real atrium photos!)
  addSet(
    'corTile',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#92989d';
      g.fillRect(0, 0, w, h);
      const chips = ['#61676d', '#d6dadf', '#4b5157', '#aeb3b8', '#7d8389', '#e6e8ea'];
      for (let i = 0; i < 7200; i++) {
        g.fillStyle = chips[Math.floor(rnd() * chips.length)];
        g.globalAlpha = 0.52 + rnd() * 0.44;
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 0.7 + rnd() * 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(48,54,60,0.36)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
    },
    { rx: 1 / 1.8, normalStrength: 0.65, roughRange: [0.14, 0.28] },
  );

  // 18. Atrium radial star-diamond terrazzo floor inlay
  addSet(
    'atriumFloor',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#8b9197';
      g.fillRect(0, 0, w, h);
      const chips = ['#5b6167', '#d4d8dd', '#464c52', '#a8aeb3', '#7a8086'];
      for (let i = 0; i < 6200; i++) {
        g.fillStyle = chips[Math.floor(rnd() * chips.length)];
        g.globalAlpha = 0.54 + rnd() * 0.42;
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 2.3, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      // Geometric brass/stone divider lines radiating from center
      g.strokeStyle = 'rgba(72,76,80,0.55)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.moveTo(0, 0);
      g.lineTo(w, h);
      g.moveTo(w, 0);
      g.lineTo(0, h);
      g.stroke();
      // Central diamonds
      g.beginPath();
      g.moveTo(w / 2, h * 0.14);
      g.lineTo(w * 0.62, h / 2);
      g.lineTo(w / 2, h * 0.86);
      g.lineTo(w * 0.38, h / 2);
      g.closePath();
      g.stroke();
    },
    { rx: 1, ry: 1, clamp: true, normalStrength: 0.7, roughRange: [0.16, 0.28] },
  );

  // 19. Glossy white veined porcelain tile (canteen photo 3_b2b50f9b.jpg)
  addSet(
    'canteenFloor',
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#eef0f2';
      g.fillRect(0, 0, w, h);
      const n = 2;
      const s = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          g.strokeStyle = 'rgba(180,188,196,0.32)';
          g.lineWidth = 1.5;
          for (let k = 0; k < 4; k++) {
            g.beginPath();
            g.moveTo(c * s + rnd() * s, r * s);
            g.bezierCurveTo(
              c * s + rnd() * s,
              r * s + s * 0.35,
              c * s + rnd() * s,
              r * s + s * 0.7,
              c * s + rnd() * s,
              r * s + s,
            );
            g.stroke();
          }
        }
      }
      g.strokeStyle = 'rgba(155,162,170,0.45)';
      g.lineWidth = 2;
      for (let i = 0; i <= n; i++) {
        g.beginPath();
        g.moveTo(i * s, 0);
        g.lineTo(i * s, h);
        g.moveTo(0, i * s);
        g.lineTo(w, i * s);
        g.stroke();
      }
    },
    { rx: 1 / 1.4, normalStrength: 0.6, roughRange: [0.12, 0.22] },
  );

  // 20. Classroom terracotta-wood / linoleum floor
  addSet(
    'floorRoom',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#ae6248';
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        const v = Math.floor((rnd() - 0.5) * 14);
        g.fillStyle = `rgb(${174 + v},${98 + Math.floor(v * 0.6)},${72 + Math.floor(v * 0.5)})`;
        g.fillRect(x + 1, 0, 30, h);
      }
      speck(g, w, h, 1800, 0.04, 2);
    },
    { rx: 1 / 2, normalStrength: 0.9, roughRange: [0.32, 0.52] },
  );

  // 21. Interior walls (modern school corridor wall with darker wainscot + royal-blue/gold accent stripe)
  addSet(
    'corWall',
    256,
    512,
    (g, w, h) => {
      // Clean warm ivory upper wall
      g.fillStyle = '#f6f5f0';
      g.fillRect(0, 0, w, h);
      // Darker slate-warm lower wainscot zone (bottom ~30% of wall = ~1.0m)
      const wainY = Math.round(h * 0.7);
      g.fillStyle = '#dde1e6';
      g.fillRect(0, wainY, w, h - wainY);
      // Subtle vertical wainscot panel seams
      g.strokeStyle = 'rgba(130,140,152,0.22)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(w * 0.5, wainY);
      g.lineTo(w * 0.5, h);
      g.stroke();
      // Royal-blue architectural accent stripe + thin gold trim above wainscot
      g.fillStyle = '#1f53bd';
      g.fillRect(0, wainY - 14, w, 12);
      g.fillStyle = '#d4aa48';
      g.fillRect(0, wainY - 18, w, 4);
      g.fillStyle = '#c5ccd4';
      g.fillRect(0, wainY - 2, w, 3);
      // Dark protective floor skirting board (bottom ~12cm)
      g.fillStyle = '#68717c';
      g.fillRect(0, h - 18, w, 18);
      g.fillStyle = '#8b949f';
      g.fillRect(0, h - 19, w, 2);
      // Subtle upper crown molding line near ceiling
      g.fillStyle = '#e4e3dc';
      g.fillRect(0, 0, w, 10);
      speck(g, w, h, 900, 0.016, 2);
    },
    { rx: 1 / 2.2, ry: 1 / FH, ox: 0, oy: -L1 / FH, normalStrength: 0.65, roughRange: [0.62, 0.86] },
  );

  addSet(
    'intWall',
    128,
    256,
    (g, w, h) => {
      g.fillStyle = '#f4f4f1';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#b6b0a4';
      g.fillRect(0, h - 10, w, 10);
      speck(g, w, h, 380, 0.018, 2);
    },
    { rx: 1 / 2, ry: 1 / FH, ox: 0, oy: -L1 / FH, normalStrength: 0.5, roughRange: [0.76, 0.9] },
  );

  // 22. Suspended acoustic ceiling grid (600x600mm modular tiles with crisp T-bar frame)
  addSet(
    'ceiling',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#f6f7f6';
      g.fillRect(0, 0, w, h);
      // Fine acoustic tile micro-perforations
      for (let i = 0; i < 650; i++) {
        g.fillStyle = 'rgba(130,138,145,0.22)';
        g.fillRect(6 + rnd() * (w - 12), 6 + rnd() * (h - 12), 1.4, 1.4);
      }
      // Subtle T-bar aluminum shadow & highlight border
      g.strokeStyle = '#d3d7dc';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.strokeStyle = 'rgba(95,104,114,0.28)';
      g.lineWidth = 1.5;
      g.strokeRect(5, 5, w - 10, h - 10);
    },
    { rx: 1 / 0.75, normalStrength: 0.9, roughRange: [0.8, 0.94] },
  );

  // 22b. Modern oak/walnut door finish
  addSet(
    'doorWood',
    256,
    512,
    (g, w, h) => {
      g.fillStyle = '#8b5d38';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 220; i++) {
        const dark = rnd() < 0.55;
        g.fillStyle = dark ? `rgba(52,30,14,${(0.08 + rnd() * 0.16).toFixed(2)})` : `rgba(176,128,82,${(0.06 + rnd() * 0.12).toFixed(2)})`;
        g.fillRect(rnd() * w, 0, 1 + rnd() * 3, h);
      }
      // Subtle modern horizontal flush inlay grooves
      g.fillStyle = 'rgba(42,24,10,0.25)';
      [0.24, 0.48, 0.72].forEach((p) => {
        g.fillRect(10, Math.round(h * p), w - 20, 3);
      });
    },
    { rx: 1, ry: 1, normalStrength: 1.2, roughRange: [0.38, 0.58] },
  );

  // 22c. Polished granite stair tread with dark anti-slip nosing
  addSet(
    'stairTread',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#c4c7cb';
      g.fillRect(0, 0, w, h);
      const chips = ['#7a8086', '#e6e8ea', '#565c62', '#9fa5ac'];
      for (let i = 0; i < 3600; i++) {
        g.fillStyle = chips[Math.floor(rnd() * chips.length)];
        g.globalAlpha = 0.5 + rnd() * 0.4;
        g.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
      g.globalAlpha = 1;
      // Subtle edge trim lines
      g.fillStyle = '#333942';
      g.fillRect(0, 0, w, 16);
      g.fillStyle = '#e5b842';
      g.fillRect(0, 16, w, 4);
    },
    { rx: 1 / 1.4, ry: 1 / 0.35, normalStrength: 0.9, roughRange: [0.22, 0.4] },
  );

  // 22d. Illuminated Green Emergency EXIT Sign
  addSet(
    'exitSign',
    256,
    112,
    (g, w, h) => {
      g.fillStyle = '#0d8a4b';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      // Running person pictogram on left
      g.fillStyle = '#ffffff';
      g.fillRect(20, 20, 44, 72);
      g.fillStyle = '#0d8a4b';
      g.beginPath();
      g.arc(44, 34, 6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#0d8a4b';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(42, 42);
      g.lineTo(38, 62);
      g.lineTo(28, 78);
      g.moveTo(38, 62);
      g.lineTo(52, 76);
      g.moveTo(30, 50);
      g.lineTo(42, 46);
      g.lineTo(54, 54);
      g.stroke();
      // Text CHIQISH
      g.fillStyle = '#ffffff';
      g.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText('CHIQISH', 76, h / 2 - 2);
      // Directional arrow
      g.fillStyle = '#d1fae5';
      g.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('EXIT  →', 78, h / 2 + 26);
    },
    { clamp: true },
  );

  // 22e. Framed Floor Evacuation Plan ("EVAKUATSIYA REJASI")
  addSet(
    'evacPlan',
    512,
    384,
    (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1f2937';
      g.lineWidth = 6;
      g.strokeRect(6, 6, w - 12, h - 12);
      // Green header banner
      g.fillStyle = '#0f7a43';
      g.fillRect(14, 14, w - 28, 44);
      g.fillStyle = '#ffffff';
      g.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('EVAKUATSIYA REJASI', w / 2, 36);
      // Stylized architectural floorplan blueprint
      g.strokeStyle = '#334155';
      g.lineWidth = 3;
      g.strokeRect(32, 76, w - 64, 210);
      // Corridor & classrooms grid
      g.fillStyle = '#f1f5f9';
      g.fillRect(34, 152, w - 68, 56);
      for (let i = 1; i < 6; i++) {
        const x = 32 + ((w - 64) * i) / 6;
        g.beginPath();
        g.moveTo(x, 76);
        g.lineTo(x, 152);
        g.moveTo(x, 208);
        g.lineTo(x, 286);
        g.stroke();
      }
      // Green escape route arrows
      g.strokeStyle = '#16a34a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(w * 0.5, 180);
      g.lineTo(64, 180);
      g.lineTo(64, 112);
      g.moveTo(w * 0.5, 180);
      g.lineTo(w - 64, 180);
      g.lineTo(w - 64, 112);
      g.stroke();
      // Red "You are here" dot
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.arc(w * 0.5, 180, 9, 0, Math.PI * 2);
      g.fill();
      // Legend strip at bottom
      g.fillStyle = '#f8fafc';
      g.fillRect(24, 300, w - 48, 62);
      g.fillStyle = '#dc2626';
      g.fillRect(38, 316, 16, 16);
      g.fillStyle = '#16a34a';
      g.fillRect(195, 316, 16, 16);
      g.fillStyle = '#1d4ed8';
      g.fillRect(352, 316, 16, 16);
      g.fillStyle = '#1e293b';
      g.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'left';
      g.fillText('Siz shu yerdasiz', 62, 326);
      g.fillText('Chiqish yo\'li', 218, 326);
      g.fillText('O\'t o\'chirgich', 376, 326);
      g.fillStyle = '#64748b';
      g.font = '500 12px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('Favqulodda holatda: 101 · 1050 · Kasbi tuman ixtisoslashtirilgan maktabi', 38, 350);
    },
    { clamp: true },
  );

  // 22f. Corridor Notice & Honor Board ("MAKTAB HAYOTI / E'LONLAR")
  addSet(
    'noticeBoard',
    512,
    288,
    (g, w, h) => {
      // Deep navy felt background
      g.fillStyle = '#193566';
      g.fillRect(0, 0, w, h);
      // Aluminum border
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = 10;
      g.strokeRect(5, 5, w - 10, h - 10);
      // Top gold header bar
      g.fillStyle = '#d4aa48';
      g.fillRect(14, 14, w - 28, 38);
      g.fillStyle = '#0f1f3d';
      g.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText("E'LONLAR VA YANGILIKLAR", w / 2, 34);
      // Pinned A4 notices & schedules
      const cards = [
        { x: 26, y: 68, cw: 104, ch: 130, accent: '#1f53bd' },
        { x: 144, y: 68, cw: 104, ch: 130, accent: '#0f7a43' },
        { x: 262, y: 68, cw: 104, ch: 130, accent: '#c96f32' },
        { x: 380, y: 68, cw: 106, ch: 130, accent: '#1f53bd' },
      ];
      cards.forEach((c) => {
        g.fillStyle = '#ffffff';
        g.fillRect(c.x, c.y, c.cw, c.ch);
        g.fillStyle = c.accent;
        g.fillRect(c.x, c.y, c.cw, 18);
        // Pin head
        g.fillStyle = '#dc2626';
        g.beginPath();
        g.arc(c.x + c.cw / 2, c.y + 6, 4, 0, Math.PI * 2);
        g.fill();
        // Simulated schedule lines
        g.fillStyle = '#94a3b8';
        for (let ln = 0; ln < 6; ln++) {
          g.fillRect(c.x + 10, c.y + 30 + ln * 14, c.cw - 24 - (ln % 2) * 16, 4);
        }
      });
      // Bottom strip of mini award photos
      for (let i = 0; i < 5; i++) {
        const px = 26 + i * 94;
        g.fillStyle = '#f8fafc';
        g.fillRect(px, 212, 82, 56);
        g.fillStyle = i % 2 === 0 ? '#3b82f6' : '#10b981';
        g.fillRect(px + 5, 217, 72, 34);
        g.fillStyle = '#64748b';
        g.fillRect(px + 10, 256, 52, 5);
      }
    },
    { clamp: true },
  );

  // 22g. Atrium Digital Information Display
  addSet(
    'infoScreen',
    512,
    288,
    (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0f254d');
      bg.addColorStop(1, '#1a438a');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d4aa48';
      g.fillRect(0, 0, w, 6);
      g.fillRect(0, h - 6, w, 6);
      g.fillStyle = '#ffffff';
      g.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('KASBI TUMAN IXTISOSLASHTIRILGAN MAKTABI', w / 2, 38);
      g.fillStyle = '#93c5fd';
      g.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText("XUSH KELIBSIZ · DARS JADVALI VA MAKTAB E'LONLARI", w / 2, 64);

      // Left timetable panel
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fillRect(24, 86, 224, 176);
      g.fillStyle = '#fbbf24';
      g.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'left';
      g.fillText("QO'NG'IROQ JADVALI", 38, 108);
      const bells = ['1-soat   08:30 – 09:15', '2-soat   09:20 – 10:05', '3-soat   10:15 – 11:00', '4-soat   11:10 – 11:55', '5-soat   12:00 – 12:45'];
      g.fillStyle = '#f8fafc';
      g.font = '500 13px "JetBrains Mono", monospace';
      bells.forEach((b, idx) => g.fillText(b, 38, 136 + idx * 24));

      // Right floor directory panel
      g.fillStyle = 'rgba(255,255,255,0.1)';
      g.fillRect(264, 86, 224, 176);
      g.fillStyle = '#34d399';
      g.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText("QAVATLAR BO'YICHA", 278, 108);
      const floors = [
        '1-qavat: Atrium · Oshxona · Sport',
        "2-qavat: Faollar zali · Ma'muriyat",
        '3-qavat: Lablar · IT · Robototexnika',
        'Hovli: Stadion · Dam olish hududi',
      ];
      g.fillStyle = '#e2e8f0';
      g.font = '500 12px "Plus Jakarta Sans", Arial, sans-serif';
      floors.forEach((fl, idx) => g.fillText(fl, 278, 138 + idx * 28));
    },
    { clamp: true },
  );

  // 22h. Chemistry Periodic Table wall chart
  addSet(
    'periodicTable',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1e3a5f';
      g.lineWidth = 6;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#0f2d56';
      g.font = '800 18px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('KIMYOVIY ELEMENTLAR DAVRIY JADVALI', w / 2, 26);
      const cols = 18;
      const rows = 7;
      const cw = (w - 40) / cols;
      const ch = 24;
      const palette = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#6366f1', '#ec4899'];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 0 && c > 0 && c < 17) continue;
          if ((r === 1 || r === 2) && c > 1 && c < 12) continue;
          const x = 20 + c * cw;
          const y = 42 + r * (ch + 3);
          g.fillStyle = c < 2 ? palette[0] : c < 12 ? palette[2] : c < 17 ? palette[4] : palette[5];
          g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
          g.fillStyle = '#ffffff';
          g.fillRect(x + 5, y + 7, cw - 10, 4);
        }
      }
      // Lanthanides / Actinides rows
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 14; c++) {
          g.fillStyle = r === 0 ? '#14b8a6' : '#a855f7';
          g.fillRect(68 + c * cw + 1, 212 + r * 18, cw - 2, 14);
        }
      }
    },
    { clamp: true },
  );

  // 22i. Physics Formulas & Optics Chart
  addSet(
    'physicsChart',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#0f1c30';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#38bdf8';
      g.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('FIZIKA QONUNLARI · MEXANIKA VA OPTIKA', w / 2, 32);
      g.fillStyle = '#f8fafc';
      g.font = '700 22px "JetBrains Mono", monospace';
      g.textAlign = 'left';
      ['F = m · a', 'E = m · c²', 'U = I · R', 'P = U · I', 'λ = c / ν'].forEach((eq, i) => {
        g.fillText(eq, 32, 74 + i * 34);
      });
      // Prism & light spectrum diagram on right
      g.strokeStyle = '#f8fafc';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(320, 190);
      g.lineTo(375, 86);
      g.lineTo(430, 190);
      g.closePath();
      g.stroke();
      g.strokeStyle = '#ffffff';
      g.beginPath();
      g.moveTo(230, 148);
      g.lineTo(348, 136);
      g.stroke();
      const rainbow = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'];
      rainbow.forEach((col, i) => {
        g.strokeStyle = col;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(400, 136 + i * 3);
        g.lineTo(486, 110 + i * 16);
        g.stroke();
      });
    },
    { clamp: true },
  );

  // 22j. Biology Cell & DNA Chart
  addSet(
    'biologyChart',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#f4faf5';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#15803d';
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#14532d';
      g.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('BIOLOGIYA · HUJAYRA VA DNK TUZILISHI', w / 2, 32);
      // Plant/Animal cell diagram on left
      g.fillStyle = '#86efac';
      g.beginPath();
      g.ellipse(145, 145, 86, 62, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#15803d';
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = '#7c3aed';
      g.beginPath();
      g.arc(135, 140, 24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0ea5e9';
      g.beginPath();
      g.ellipse(185, 155, 22, 12, 0.4, 0, Math.PI * 2);
      g.fill();
      // DNA double helix on right
      for (let x = 270; x < 470; x += 12) {
        const p = (x - 270) * 0.06;
        const y1 = 145 + Math.sin(p) * 38;
        const y2 = 145 - Math.sin(p) * 38;
        g.strokeStyle = '#94a3b8';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y1);
        g.lineTo(x, y2);
        g.stroke();
        g.fillStyle = '#16a34a';
        g.beginPath();
        g.arc(x, y1, 4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#2563eb';
        g.beginPath();
        g.arc(x, y2, 4, 0, Math.PI * 2);
        g.fill();
      }
    },
    { clamp: true },
  );

  // 22k. Robotics & STEM Chart
  addSet(
    'roboticsChart',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#111827';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f59e0b';
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#fbbf24';
      g.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('ROBOTOTEXNIKA VA STEM LABORATORIYASI', w / 2, 34);
      // Circuit board lines
      g.strokeStyle = '#10b981';
      g.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(30, 72 + i * 28);
        g.lineTo(140 + i * 25, 72 + i * 28);
        g.lineTo(165 + i * 25, 92 + i * 24);
        g.stroke();
      }
      // Stylized robot gear icon on right
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 8;
      g.beginPath();
      g.arc(395, 148, 48, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#f59e0b';
      g.beginPath();
      g.arc(395, 148, 18, 0, Math.PI * 2);
      g.fill();
    },
    { clamp: true },
  );

  // 22l. IELTS & World Map Chart
  addSet(
    'ieltsChart',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#eff6ff';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1d4ed8';
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#1e3a8a';
      g.fillRect(10, 10, w - 20, 40);
      g.fillStyle = '#ffffff';
      g.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('IELTS · LISTENING · READING · WRITING · SPEAKING', w / 2, 36);
      const bands = [
        { label: 'LISTENING', color: '#2563eb' },
        { label: 'READING', color: '#059669' },
        { label: 'WRITING', color: '#d97706' },
        { label: 'SPEAKING', color: '#7c3aed' },
      ];
      bands.forEach((b, i) => {
        const bx = 24 + i * 118;
        g.fillStyle = b.color;
        g.fillRect(bx, 70, 106, 160);
        g.fillStyle = '#ffffff';
        g.font = '800 14px "Plus Jakarta Sans", Arial, sans-serif';
        g.fillText(b.label, bx + 53, 98);
        g.font = '800 42px "Plus Jakarta Sans", Arial, sans-serif';
        g.fillText('8.5', bx + 53, 155);
        g.font = '600 12px "Plus Jakarta Sans", Arial, sans-serif';
        g.fillText('BAND TARGET', bx + 53, 198);
      });
    },
    { clamp: true },
  );

  // 22m. Packed Colorful Library Bookshelf texture
  addSet(
    'bookshelf',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#c9a67a';
      g.fillRect(0, 0, w, h);
      const shelves = 4;
      const sh = h / shelves;
      const bookCols = ['#1d4ed8', '#b91c1c', '#15803d', '#d97706', '#6d28d9', '#0f766e', '#334155', '#e11d48'];
      for (let s = 0; s < shelves; s++) {
        const sy = s * sh;
        g.fillStyle = '#3b2b1d';
        g.fillRect(6, sy + 6, w - 12, sh - 12);
        let bx = 10;
        while (bx < w - 18) {
          const bw = 7 + Math.floor(rnd() * 9);
          const bh = sh * (0.58 + rnd() * 0.24);
          g.fillStyle = bookCols[Math.floor(rnd() * bookCols.length)];
          g.fillRect(bx, sy + sh - 6 - bh, bw - 1, bh);
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.fillRect(bx + 1, sy + sh - 6 - bh + 5, bw - 3, 2);
          bx += bw;
        }
        g.fillStyle = '#b48a5a';
        g.fillRect(0, sy + sh - 6, w, 6);
      }
    },
    { rx: 1, ry: 1, normalStrength: 1.3, roughRange: [0.55, 0.8] },
  );

  // 22n. Server Rack front mesh with LED indicators
  addSet(
    'serverRack',
    128,
    256,
    (g, w, h) => {
      g.fillStyle = '#12161c';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#374151';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      for (let u = 0; u < 14; u++) {
        const y = 10 + u * 17;
        g.fillStyle = '#1f2937';
        g.fillRect(8, y, w - 16, 13);
        g.fillStyle = u % 3 === 0 ? '#22c55e' : '#38bdf8';
        g.fillRect(14, y + 4, 4, 4);
        g.fillStyle = '#22c55e';
        g.fillRect(22, y + 4, 4, 4);
        g.fillStyle = '#4b5563';
        g.fillRect(34, y + 3, w - 48, 7);
      }
    },
    { clamp: true },
  );

  // 22o. Clean Restroom Ceramic Tile (Floor & Walls)
  addSet(
    'restroomTile',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#e7eff4';
      g.fillRect(0, 0, w, h);
      const n = 4;
      const s = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          g.fillStyle = (r + c) % 2 === 0 ? '#eef4f8' : '#e1ebf2';
          g.fillRect(c * s + 1, r * s + 1, s - 2, s - 2);
        }
      }
      g.strokeStyle = '#b9cbd6';
      g.lineWidth = 2;
      for (let i = 0; i <= n; i++) {
        g.beginPath();
        g.moveTo(i * s, 0);
        g.lineTo(i * s, h);
        g.moveTo(0, i * s);
        g.lineTo(w, i * s);
        g.stroke();
      }
    },
    { rx: 1 / 1.2, normalStrength: 0.7, roughRange: [0.16, 0.3] },
  );

  // 22p. Medical Red Cross Wall Emblem
  addSet(
    'medCross',
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e2e8f0';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = '#dc2626';
      g.fillRect(46, 20, 36, 88);
      g.fillRect(20, 46, 88, 36);
    },
    { clamp: true },
  );

  // 23. Desk, boards, screens, posters, certificates, clock
  addSet(
    'desk',
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#e4d3b0';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 48; i++) {
        g.fillStyle = `rgba(145,105,58,${(rnd() * 0.14).toFixed(2)})`;
        g.fillRect(0, rnd() * h, w, 1 + rnd() * 2);
      }
    },
    { rx: 1, normalStrength: 0.6, roughRange: [0.36, 0.54] },
  );

  addSet(
    'board',
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#fcfdfd';
      g.fillRect(0, 0, w, h);
      speck(g, w, h, 70, 0.02, 6);
    },
    { rx: 1 / 2, roughRange: [0.16, 0.25] },
  );

  // Realistic dark matte-gloss powered-off / standby LCD panel for school PCs
  addSet(
    'screen',
    256,
    144,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#111824');
      gr.addColorStop(0.45, '#0b1018');
      gr.addColorStop(1, '#070a10');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      // Subtle diagonal anti-glare glass reflection band
      const sheen = g.createLinearGradient(0, 0, w * 0.72, h * 0.85);
      sheen.addColorStop(0, 'rgba(180,210,245,0.0)');
      sheen.addColorStop(0.42, 'rgba(180,210,245,0.045)');
      sheen.addColorStop(0.54, 'rgba(210,232,255,0.08)');
      sheen.addColorStop(0.68, 'rgba(180,210,245,0.0)');
      g.fillStyle = sheen;
      g.fillRect(0, 0, w, h);
      // Crisp ultra-thin inner glass border
      g.strokeStyle = 'rgba(255,255,255,0.05)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
    },
    { clamp: true },
  );

  // Classroom wall-mounted interactive smartboard presentation screen
  addSet(
    'smartBoard',
    512,
    288,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#f4f8ff');
      gr.addColorStop(1, '#dce9f9');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#14387d';
      g.fillRect(0, 0, w, 36);
      g.fillStyle = '#ffffff';
      g.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
      g.textBaseline = 'middle';
      g.fillText('KASBI IXTISOSLASHTIRILGAN MAKTABI · INTERAKTIV DOSKA', 16, 18);
      // Left lesson outline panel
      g.fillStyle = '#ffffff';
      g.fillRect(16, 50, 224, 218);
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = 2;
      g.strokeRect(16, 50, 224, 218);
      g.fillStyle = '#1e3a8a';
      g.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('Bugungi mavzu:', 28, 76);
      g.fillStyle = '#475569';
      for (let i = 0; i < 6; i++) {
        g.fillRect(28, 102 + i * 24, 155 + ((i * 23) % 42), 7);
      }
      // Right clean analytics bar chart
      g.fillStyle = '#ffffff';
      g.fillRect(256, 50, 240, 218);
      g.strokeRect(256, 50, 240, 218);
      const cs = ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#6366f1', '#14b8a6'];
      for (let i = 0; i < 6; i++) {
        const bh = 48 + ((i * 37) % 112);
        g.fillStyle = cs[i];
        g.fillRect(274 + i * 35, 244 - bh, 22, bh);
      }
      g.fillStyle = '#64748b';
      g.fillRect(268, 244, 216, 2);
    },
    { clamp: true },
  );

  // Realistic full-size desktop QWERTY keyboard top keycap grid
  addSet(
    'keyboard',
    512,
    256,
    (g, w, h) => {
      // Matte dark charcoal chassis
      g.fillStyle = '#151920';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2c333f';
      g.lineWidth = 4;
      g.strokeRect(3, 3, w - 6, h - 6);

      const drawKey = (x: number, y: number, kw: number, kh: number, shade = '#272e39') => {
        // Key shadow well
        g.fillStyle = '#090b0f';
        g.fillRect(x, y, kw, kh);
        // Sculpted keycap top
        g.fillStyle = shade;
        g.fillRect(x + 1.5, y + 1.5, kw - 3, kh - 4);
        // Subtle top bevel highlight + legend tick
        g.fillStyle = 'rgba(226,232,240,0.22)';
        g.fillRect(x + 3, y + 2.5, kw - 6, 2);
        if (kw >= 14 && kw <= 38) {
          g.fillStyle = 'rgba(203,213,225,0.45)';
          g.fillRect(x + 5, y + 7, Math.min(8, kw - 10), 2.5);
        }
      };

      // Row 0: Esc + F1..F12 + status LEDs
      drawKey(12, 16, 22, 22, '#333c4a');
      for (let i = 0; i < 12; i++) {
        const grpGap = Math.floor(i / 4) * 8;
        drawKey(48 + i * 24 + grpGap, 16, 21, 22);
      }
      // Status LED indicators on top-right
      ['#22c55e', '#38bdf8', '#475569'].forEach((c, idx) => {
        g.fillStyle = c;
        g.fillRect(422 + idx * 24, 22, 10, 4);
      });

      // Row 1: Number row
      for (let i = 0; i < 13; i++) drawKey(12 + i * 24, 48, 22, 32);
      drawKey(324, 48, 42, 32, '#2d3542'); // Backspace

      // Row 2: Tab + QWERTY
      drawKey(12, 84, 34, 32, '#2d3542');
      for (let i = 0; i < 12; i++) drawKey(48 + i * 24, 84, 22, 32);
      drawKey(336, 84, 30, 32, '#2d3542');

      // Row 3: Caps + ASDF + Enter
      drawKey(12, 120, 40, 32, '#2d3542');
      for (let i = 0; i < 11; i++) drawKey(54 + i * 24, 120, 22, 32);
      drawKey(318, 120, 48, 32, '#2f3b4d');

      // Row 4: Shift + ZXCV + Shift
      drawKey(12, 156, 52, 32, '#2d3542');
      for (let i = 0; i < 10; i++) drawKey(66 + i * 24, 156, 22, 32);
      drawKey(306, 156, 60, 32, '#2d3542');

      // Row 5: Ctrl Win Alt Spacebar Alt Fn Ctrl
      drawKey(12, 192, 32, 34, '#2d3542');
      drawKey(46, 192, 28, 34, '#2d3542');
      drawKey(76, 192, 28, 34, '#2d3542');
      drawKey(106, 192, 150, 34, '#2b3340'); // Spacebar
      drawKey(258, 192, 28, 34, '#2d3542');
      drawKey(288, 192, 28, 34, '#2d3542');
      drawKey(318, 192, 48, 34, '#2d3542');

      // Nav & Arrow cluster
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) drawKey(376 + c * 22, 48 + r * 36, 20, 32);
      }
      drawKey(398, 156, 20, 32);
      for (let c = 0; c < 3; c++) drawKey(376 + c * 22, 192, 20, 34);

      // Compact Numpad on right edge
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 2; c++) {
          drawKey(450 + c * 24, 48 + r * 36, 22, 32);
        }
      }
    },
    { clamp: true, normalStrength: 1.8, roughRange: [0.42, 0.68] },
  );

  // Realistic ATX desktop PC tower front fascia (mesh grille, optical drive, USB & power LED)
  addSet(
    'pcFront',
    128,
    256,
    (g, w, h) => {
      g.fillStyle = '#181c23';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#334155';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      // Top slim optical bay / front I/O bar
      g.fillStyle = '#101318';
      g.fillRect(14, 16, w - 28, 22);
      g.fillStyle = '#475569';
      g.fillRect(20, 24, 58, 4);
      // USB & audio ports + glowing power ring
      g.fillStyle = '#0f172a';
      g.fillRect(18, 52, 18, 8);
      g.fillRect(42, 52, 18, 8);
      g.fillStyle = '#2563eb';
      g.fillRect(20, 54, 14, 4);
      g.fillStyle = '#22c55e';
      g.beginPath();
      g.arc(w - 28, 56, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0b1017';
      g.beginPath();
      g.arc(w - 28, 56, 4, 0, Math.PI * 2);
      g.fill();
      // Lower ventilated intake mesh louvers
      g.fillStyle = '#0d1117';
      g.fillRect(14, 82, w - 28, h - 98);
      g.fillStyle = '#242b35';
      for (let y = 90; y < h - 22; y += 8) {
        g.fillRect(18, y, w - 36, 3);
      }
    },
    { clamp: true, normalStrength: 1.4, roughRange: [0.32, 0.56] },
  );

  addSet(
    'posters',
    512,
    128,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const cs = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#9b5de5', '#fee440'];
      for (let i = 0; i < 7; i++) {
        const x = 8 + i * 72;
        const ph = 72 + rnd() * 44;
        g.fillStyle = '#ffffff';
        g.fillRect(x, (h - ph) / 2, 62, ph);
        g.fillStyle = cs[i % cs.length];
        g.fillRect(x + 4, (h - ph) / 2 + 4, 54, ph * 0.42);
        g.fillStyle = 'rgba(55,65,75,0.55)';
        for (let k = 0; k < 4; k++) {
          g.fillRect(x + 7, (h - ph) / 2 + ph * 0.52 + k * 9, 30 + rnd() * 20, 3);
        }
      }
    },
    { clamp: true },
  );

  // High-resolution traditional Uzbek Khan-Atlas, Blue Adras & Green Ikat ornamental panels (matching real atrium photo!)
  const addIkat = (key: string, cols: string[], bg: string, horizontal = false) => {
    addSet(
      key,
      horizontal ? 512 : 256,
      horizontal ? 128 : 512,
      (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        if (horizontal) {
          const reps = 6;
          const rw = w / reps;
          for (let y = 0; y < h; y += 3) {
            const dy = Math.abs(y + 1.5 - h / 2) / (h / 2);
            for (let r = 0; r < reps; r++) {
              const cx = r * rw + rw / 2;
              for (let k = 0; k < cols.length; k++) {
                const hw = rw * 0.52 * (1 - dy * 0.88) * (1 - k / cols.length) + (rnd() - 0.5) * 6;
                if (hw <= 1.5) continue;
                g.fillStyle = cols[k];
                g.fillRect(cx - hw, y, hw * 2, 3);
              }
            }
          }
          // Crisp dark-green outer border lines
          g.fillStyle = cols[0];
          g.fillRect(0, 0, w, 5);
          g.fillRect(0, h - 5, w, 5);
        } else {
          const rows = 3;
          const rh = h / rows;
          for (let x = 0; x < w; x += 3) {
            const dx = Math.abs(x + 1.5 - w / 2) / (w / 2);
            for (let r = 0; r < rows; r++) {
              const cy = r * rh + rh / 2;
              for (let k = 0; k < cols.length; k++) {
                const hh = rh * 0.52 * (1 - dx * 0.88) * (1 - k / cols.length) + (rnd() - 0.5) * 8;
                if (hh <= 1.5) continue;
                g.fillStyle = cols[k];
                g.fillRect(x, cy - hh, 3, hh * 2);
              }
            }
            for (let r = 0; r <= rows; r++) {
              const hh2 = rh * 0.2 * dx + (rnd() - 0.5) * 5;
              if (hh2 > 1.5) {
                g.fillStyle = cols[0];
                g.fillRect(x, r * rh - hh2, 3, hh2 * 2);
              }
            }
          }
          // Fine white silk edge trim
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, 5, h);
          g.fillRect(w - 5, 0, 5, h);
        }
      },
      horizontal ? { rx: 1 / 2.4, ry: 1 } : { rx: 1, ry: 1 / 2.2 },
    );
  };
  addIkat('ikatM', ['#c81d25', '#ffffff', '#127a43', '#f4c430', '#1e4ea8', '#e63946', '#ffffff'], '#fdfcf8', false);
  addIkat('ikatB', ['#1a2f8f', '#ffffff', '#2948b8', '#ffffff', '#142470', '#ffffff'], '#f6f8fe', false);
  addIkat('ikatG', ['#0c6e3b', '#ffffff', '#158f4e', '#084e2a', '#ffffff'], '#f4faf6', true);

  // Uzbekistan horizontal flag (for outdoor flagpole & stadium)
  addSet(
    'flagUzH',
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#0099b5';
      g.fillRect(0, 0, w, h / 3);
      g.fillStyle = '#ffffff';
      g.fillRect(0, h / 3, w, h / 3);
      g.fillStyle = '#1eb53a';
      g.fillRect(0, (2 * h) / 3, w, h / 3);
      g.fillStyle = '#ce1126';
      g.fillRect(0, h / 3 - 3, w, 3);
      g.fillRect(0, (2 * h) / 3, w, 3);
      // Crescent
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(32, 22, 13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0099b5';
      g.beginPath();
      g.arc(37, 22, 11, 0, Math.PI * 2);
      g.fill();
      // 12 stars (3-4-5)
      g.fillStyle = '#ffffff';
      const starRows = [3, 4, 5];
      starRows.forEach((cnt, r) => {
        for (let c = 0; c < cnt; c++) {
          const sx = 98 - c * 11;
          const sy = 10 + r * 11;
          g.beginPath();
          g.arc(sx, sy, 2.3, 0, Math.PI * 2);
          g.fill();
        }
      });
    },
    { clamp: true },
  );

  // Vertical flags for indoor atrium stands
  addSet(
    'flagUz',
    96,
    208,
    (g, w, h) => {
      g.fillStyle = '#0099b5';
      g.fillRect(0, 0, w, h / 3);
      g.fillStyle = '#ffffff';
      g.fillRect(0, h / 3, w, h / 3);
      g.fillStyle = '#1eb53a';
      g.fillRect(0, (2 * h) / 3, w, h / 3);
      g.fillStyle = '#ce1126';
      g.fillRect(0, h / 3 - 3, w, 3);
      g.fillRect(0, (2 * h) / 3, w, 3);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(24, 30, 14, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0099b5';
      g.beginPath();
      g.arc(29, 30, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c <= r + 2; c++) {
          g.beginPath();
          g.arc(80 - c * 11, 18 + r * 12, 2.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    },
    { clamp: true },
  );

  addSet(
    'flagSch',
    96,
    208,
    (g, w, h) => {
      g.fillStyle = '#1d3da8';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.save();
      g.translate(w / 2, 78);
      for (let i = 0; i < 2; i++) {
        g.rotate(Math.PI / 4);
        g.strokeRect(-20, -20, 40, 40);
      }
      g.beginPath();
      g.arc(0, 0, 9, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    },
    { clamp: true },
  );

  // School octagonal emblem mounted on central blue glass curtain wall
  addSet(
    'emblem',
    256,
    256,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      // Blue 8-pointed Rub el Hizb star
      g.fillStyle = '#1642a8';
      g.strokeStyle = '#e8eef8';
      g.lineWidth = 6;
      for (let i = 0; i < 2; i++) {
        g.save();
        g.rotate((i * Math.PI) / 4);
        g.fillRect(-74, -74, 148, 148);
        g.strokeRect(-74, -74, 148, 148);
        g.restore();
      }
      g.beginPath();
      g.arc(0, 0, 56, 0, Math.PI * 2);
      g.fillStyle = '#1d4fc2';
      g.fill();
      g.lineWidth = 4;
      g.stroke();
      // Stylized open book + globe arcs inside
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, -6, 26, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(-26, -6);
      g.lineTo(26, -6);
      g.moveTo(0, -32);
      g.lineTo(0, 20);
      g.stroke();
      g.beginPath();
      g.moveTo(-34, 24);
      g.quadraticCurveTo(-15, 16, 0, 26);
      g.quadraticCurveTo(15, 16, 34, 24);
      g.stroke();
      g.restore();
    },
    { clamp: true },
  );

  // Official facade plaques next to entrance doors
  const drawPlaque = (key: string, lines: string[]) => {
    addSet(
      key,
      256,
      320,
      (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#c8ccd0');
        gr.addColorStop(0.5, '#f0f2f4');
        gr.addColorStop(1, '#adb3ba');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1b46ad';
        g.lineWidth = 8;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.fillStyle = '#1a2738';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
        lines.forEach((ln, idx) => {
          g.fillText(ln, w / 2, 54 + idx * 32, w - 42);
        });
      },
      { clamp: true },
    );
  };
  drawPlaque('plaqueUz', [
    "O'ZBEKISTON RESPUBLIKASI",
    "MAKTABGACHA VA MAKTAB",
    "TA'LIMI VAZIRLIGI",
    'IXTISOSLASHTIRILGAN',
    'MAKTABLAR AGENTLIGI',
    'KASBI TUMAN',
    'IXTISOSLASHTIRILGAN',
    'MAKTABI',
  ]);
  drawPlaque('plaqueEn', [
    'REPUBLIC OF UZBEKISTAN',
    'MINISTRY OF PRESCHOOL',
    'AND SCHOOL EDUCATION',
    'AGENCY FOR SPECIALIZED',
    'EDUCATIONAL INSTITUTIONS',
    'SPECIALIZED SCHOOL',
    'IN KASBI DISTRICT',
    'QASHQADARYO',
  ]);

  // Overhead main gate sign: "YANGI O'ZBEKISTON MAKTAB OSTONASIDAN BOSHLANADI"
  addSet(
    'gateSign',
    1024,
    128,
    (g, w, h) => {
      g.fillStyle = '#f5f6f8';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d0d7e0';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = '#17377d';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 38px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText("YANGI O'ZBEKISTON MAKTAB OSTONASIDAN BOSHLANADI", w / 2, h / 2 + 2, w - 48);
    },
    { clamp: true },
  );

  // Stadium school banner (seen in lavha7_1589611b.jpg)
  addSet(
    'stadiumBanner',
    512,
    256,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#13378e');
      gr.addColorStop(1, '#1e58c4');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 6;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 30px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('IXTISOSLASHTIRILGAN', w / 2, 86);
      g.fillText("TA'LIM MUASSASALARI", w / 2, 128);
      g.fillStyle = '#ffd166';
      g.font = '700 34px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('AGENTLIGI', w / 2, 178);
    },
    { clamp: true },
  );

  // Certificates wall (authentic 4 shelves of golden-framed certificates, 2_6c677d26.jpg)
  addSet(
    'certs',
    512,
    256,
    (g, w, h) => {
      g.fillStyle = '#f6f6f3';
      g.fillRect(0, 0, w, h);
      for (let r = 0; r < 4; r++) {
        const y = r * 62 + 8;
        g.fillStyle = '#d8dce0';
        g.fillRect(6, y + 50, w - 12, 6);
        for (let c = 0; c < 9; c++) {
          const x = 14 + c * 55;
          g.fillStyle = '#c89a34';
          g.fillRect(x, y, 42, 50);
          g.fillStyle = '#faf4e2';
          g.fillRect(x + 4, y + 4, 34, 42);
          g.fillStyle = 'rgba(110,85,30,0.52)';
          g.fillRect(x + 9, y + 12, 24, 3);
          g.fillRect(x + 9, y + 20, 24, 2);
          g.fillRect(x + 9, y + 26, 18, 2);
        }
      }
      g.fillStyle = '#1a49a8';
      g.font = '700 11px Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('"Oila quvonchi, maktab faxri, mahalla tayanchisan, aziz farzandim!"', w / 2, 63);
    },
    { clamp: true },
  );

  // Atrium balcony golden quote fascia — Left & Right wings (matching real atrium photo!)
  addSet(
    'atriumFascia',
    768,
    192,
    (g, w, h) => {
      g.fillStyle = '#f4f4f1';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#b98f2e';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 24px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('YOSHLIK — UMRNING ENG BEBAHO DAVRI.', 24, 34);
      g.fillText("ILM O'TDA YONMAYDIGAN, SUVDA CHO'KMAYDIGAN", 24, 72);
      g.fillText("ENG QIMMATBAHO BOYLIKDIR! O'QING, O'RGANING!", 24, 110);
      g.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillStyle = '#8f6c1e';
      g.fillText('SH. MIRZIYOYEV', 24, 152);
    },
    { clamp: true },
  );

  addSet(
    'atriumFasciaR',
    768,
    192,
    (g, w, h) => {
      g.fillStyle = '#f4f4f1';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#b98f2e';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 24px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('BIZNING MAQSADIMIZ — BILIMLI,', 24, 42);
      g.fillText('MUSTAQIL FIKRLAYDIGAN, ZAMONAVIY', 24, 86);
      g.fillText('KASB-HUNARLI YOSHLARNI TARBIYALASH!', 24, 130);
    },
    { clamp: true },
  );

  // 5-Tier color-coded directional floor/zone signs on inner atrium pillars (matching real photo!)
  const drawAtriumSign = (key: string, items: Array<{ num: string; label: string; color: string; dir: 'L' | 'R' }>) => {
    addSet(
      key,
      256,
      384,
      (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const rowH = 66;
        items.forEach((it, idx) => {
          const y0 = 22 + idx * rowH;
          const bh = 46;
          const isL = it.dir === 'L';
          g.fillStyle = it.color;
          g.beginPath();
          if (isL) {
            g.moveTo(16, y0 + bh / 2);
            g.lineTo(44, y0);
            g.lineTo(w - 50, y0);
            g.lineTo(w - 50, y0 + bh);
            g.lineTo(44, y0 + bh);
          } else {
            g.moveTo(50, y0);
            g.lineTo(w - 44, y0);
            g.lineTo(w - 16, y0 + bh / 2);
            g.lineTo(w - 44, y0 + bh);
            g.lineTo(50, y0 + bh);
          }
          g.closePath();
          g.fill();
          // White badge border
          g.strokeStyle = 'rgba(255,255,255,0.65)';
          g.lineWidth = 2;
          g.stroke();
          // Number on outer side
          g.fillStyle = '#1e293b';
          g.font = '900 32px "Plus Jakarta Sans", Arial, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(it.num, isL ? w - 24 : 24, y0 + bh / 2 + 1);
          // Text inside colored arrow
          g.fillStyle = '#ffffff';
          g.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
          g.fillText(it.label, isL ? (44 + w - 50) / 2 : (50 + w - 44) / 2, y0 + bh / 2 + 1, w - 108);
        });
      },
      { clamp: true },
    );
  };
  drawAtriumSign('atriumSignL', [
    { num: '5', label: 'Oshxona', color: '#dc2626', dir: 'L' },
    { num: '4', label: 'Faollar zali', color: '#d97706', dir: 'L' },
    { num: '3', label: 'Kutubxona', color: '#2563eb', dir: 'L' },
    { num: '2', label: 'Ona tili · Adabiyot', color: '#ca8a04', dir: 'L' },
    { num: '1', label: 'Matematika', color: '#16a34a', dir: 'L' },
  ]);
  drawAtriumSign('atriumSignR', [
    { num: '5', label: 'Sport zali', color: '#dc2626', dir: 'R' },
    { num: '4', label: 'Fizika · Kimyo', color: '#d97706', dir: 'R' },
    { num: '3', label: 'Biologiya', color: '#2563eb', dir: 'R' },
    { num: '2', label: 'Informatika', color: '#ca8a04', dir: 'R' },
    { num: '1', label: 'Hamshira xonasi', color: '#16a34a', dir: 'R' },
  ]);

  // Authentic front facade banners on the 2 terracotta bays (matching Photo 1 & about.jpg!)
  addSet(
    'facadeBannerL',
    512,
    128,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, '#0c4a6e');
      gr.addColorStop(0.5, '#0284c7');
      gr.addColorStop(1, '#15803d');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#fde047';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('2025-YIL', w / 2, 38);
      g.fillStyle = '#ffffff';
      g.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText("ATROF-MUHITNI ASRASH VA 'YASHIL' IQTISODIYOT YILI", w / 2, 86, w - 32);
    },
    { clamp: true },
  );
  addSet(
    'facadeBannerR',
    512,
    128,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#e0f2fe');
      gr.addColorStop(1, '#bae6fd');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#0369a1';
      g.lineWidth = 5;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#0c4a6e';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 18px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('TARBIYA BIZ UCHUN YO HAYOT — YO MAMOT,', w / 2, 34, w - 28);
      g.fillText('YO NAJOT — YO HALOKAT, YO SAODAT —', w / 2, 66, w - 28);
      g.fillText('YO FALOKAT MASALASIDIR. (A. AVLONIY)', w / 2, 98, w - 28);
    },
    { clamp: true },
  );

  // Main gate CCTV warning plaque: "DIQQAT! HUDUD KAMERA NAZORATI OSTIDA" (matching Photo 2!)
  addSet(
    'cameraWarn',
    256,
    192,
    (g, w, h) => {
      g.fillStyle = '#f8fafc';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#b91c1c';
      g.lineWidth = 10;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#dc2626';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 36px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('DIQQAT!', w / 2, 46);
      g.fillStyle = '#0f172a';
      g.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('HUDUD KAMERA', w / 2, 92);
      g.fillText('NAZORATI', w / 2, 124);
      g.fillText('OSTIDA', w / 2, 154);
    },
    { clamp: true },
  );

  // Classic round dark-walnut wooden wall clock with Arabic numbers 1-12 (matching real atrium photo!)
  addSet(
    'clock',
    256,
    256,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      // Outer sculpted dark walnut wood rim
      const rim = g.createRadialGradient(128, 128, 86, 128, 128, 124);
      rim.addColorStop(0, '#4a2511');
      rim.addColorStop(0.55, '#6b3a1f');
      rim.addColorStop(0.85, '#3b1d0d');
      rim.addColorStop(1, '#261106');
      g.fillStyle = rim;
      g.beginPath();
      g.arc(128, 128, 122, 0, Math.PI * 2);
      g.fill();
      // White clock face
      g.fillStyle = '#fdfcf9';
      g.beginPath();
      g.arc(128, 128, 96, 0, Math.PI * 2);
      g.fill();
      // Subtle inner brass bezel
      g.strokeStyle = '#c5a059';
      g.lineWidth = 3;
      g.stroke();
      // Minute ticks
      g.strokeStyle = '#334155';
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30;
        const r0 = i % 5 === 0 ? 84 : 88;
        g.lineWidth = i % 5 === 0 ? 2.5 : 1.2;
        g.beginPath();
        g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
        g.lineTo(128 + Math.cos(a) * 93, 128 + Math.sin(a) * 93);
        g.stroke();
      }
      // Crisp Arabic numbers 1..12
      g.fillStyle = '#111827';
      g.font = '700 22px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let n = 1; n <= 12; n++) {
        const a = ((n - 3) * Math.PI) / 6;
        g.fillText(String(n), 128 + Math.cos(a) * 69, 128 + Math.sin(a) * 69 + 1);
      }
      // Hour & minute hands (approx 9:25 like photo)
      g.strokeStyle = '#111827';
      g.lineCap = 'round';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(84, 124);
      g.stroke();
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(156, 178);
      g.stroke();
      // Slender red second hand + brass pin
      g.strokeStyle = '#b91c1c';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(132, 54);
      g.stroke();
      g.fillStyle = '#111827';
      g.beginPath();
      g.arc(128, 128, 6, 0, Math.PI * 2);
      g.fill();
    },
    { clamp: true },
  );

  // Gym floor & basketball court
  addSet(
    'gymFloor',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#d9a959';
      g.fillRect(0, 0, w, h);
      for (let j = 0; j < 16; j++) {
        const v = 205 + Math.floor(rnd() * 24);
        g.fillStyle = `rgb(${v},${Math.floor(v * 0.78)},${Math.floor(v * 0.44)})`;
        g.fillRect(j * 16 + 1, 0, 15, h);
      }
      g.fillStyle = 'rgba(90,55,20,0.22)';
      for (let j = 0; j < 16; j++) g.fillRect(j * 16, (j * 61) % h, 16, 1.5);
    },
    { rx: 1 / 2.4, normalStrength: 0.7, roughRange: [0.22, 0.36] },
  );

  addSet(
    'court',
    768,
    1280,
    (g, w, h) => {
      // Royal-blue anti-slip polyurethane outer apron
      g.fillStyle = '#1e5ba6';
      g.fillRect(0, 0, w, h);

      // Subtle matte rubberized sport-floor grain
      for (let i = 0; i < 4200; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
        g.fillRect(rnd() * w, rnd() * h, 3, 3);
      }

      // Main playing boundary (emerald sport green inside blue apron)
      const padX = 52;
      const padY = 56;
      const cw = w - padX * 2;
      const ch = h - padY * 2;
      g.fillStyle = '#258a5b';
      g.fillRect(padX, padY, cw, ch);

      // Subtle sport-court tile seam grid
      g.strokeStyle = 'rgba(255,255,255,0.045)';
      g.lineWidth = 1;
      for (let x = padX; x <= w - padX; x += 48) {
        g.beginPath();
        g.moveTo(x, padY);
        g.lineTo(x, h - padY);
        g.stroke();
      }
      for (let y = padY; y <= h - padY; y += 48) {
        g.beginPath();
        g.moveTo(padX, y);
        g.lineTo(w - padX, y);
        g.stroke();
      }

      // Basketball painted 3-second keys & center circle in warm terracotta-orange
      const keyW = cw * 0.34;
      const keyH = ch * 0.21;
      const ftR = keyW * 0.38;
      const threeR = cw * 0.445;

      g.fillStyle = '#d45e2a';
      // Top & bottom painted keys
      g.fillRect(w / 2 - keyW / 2, padY, keyW, keyH);
      g.fillRect(w / 2 - keyW / 2, h - padY - keyH, keyW, keyH);
      // Center jump circle fill
      g.beginPath();
      g.arc(w / 2, h / 2, cw * 0.135, 0, Math.PI * 2);
      g.fill();

      // Nested volleyball court (subtle lighter green inner court + crisp yellow lines)
      const vbPadX = padX + cw * 0.13;
      const vbPadY = padY + ch * 0.14;
      const vbW = w - vbPadX * 2;
      const vbH = h - vbPadY * 2;
      g.strokeStyle = '#facc15';
      g.lineWidth = 5;
      g.strokeRect(vbPadX, vbPadY, vbW, vbH);
      // Volleyball 3-meter attack lines
      const atkOff = vbH * 0.175;
      g.beginPath();
      g.moveTo(vbPadX, h / 2 - atkOff);
      g.lineTo(w - vbPadX, h / 2 - atkOff);
      g.moveTo(vbPadX, h / 2 + atkOff);
      g.lineTo(w - vbPadX, h / 2 + atkOff);
      g.stroke();

      // Crisp white regulation basketball markings
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      g.strokeRect(padX, padY, cw, ch);

      // Half-court line & center circle
      g.beginPath();
      g.moveTo(padX, h / 2);
      g.lineTo(w - padX, h / 2);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h / 2, cw * 0.135, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h / 2, cw * 0.045, 0, Math.PI * 2);
      g.stroke();

      // Top & bottom painted key borders + free-throw circles + hash marks + restricted arcs + 3-point arcs
      const drawEnd = (isTop: boolean) => {
        const base = isTop ? padY : h - padY;
        const dir = isTop ? 1 : -1;
        const ftY = base + dir * keyH;
        const hoopY = base + dir * (ch * 0.055);

        // Key rectangle
        g.strokeRect(w / 2 - keyW / 2, isTop ? padY : h - padY - keyH, keyW, keyH);

        // Free-throw shooting semi-circle
        g.beginPath();
        g.arc(w / 2, ftY, ftR, isTop ? 0 : Math.PI, isTop ? Math.PI : Math.PI * 2);
        g.stroke();

        // Inner dashed semi-circle inside key
        g.save();
        g.setLineDash([12, 12]);
        g.beginPath();
        g.arc(w / 2, ftY, ftR, isTop ? Math.PI : 0, isTop ? Math.PI * 2 : Math.PI);
        g.stroke();
        g.restore();

        // Key lane hash marks (4 per side)
        [0.32, 0.48, 0.64, 0.8].forEach((t) => {
          const hy = base + dir * keyH * t;
          g.beginPath();
          g.moveTo(w / 2 - keyW / 2 - 14, hy);
          g.lineTo(w / 2 - keyW / 2, hy);
          g.moveTo(w / 2 + keyW / 2, hy);
          g.lineTo(w / 2 + keyW / 2 + 14, hy);
          g.stroke();
        });

        // Restricted-area arc under hoop
        g.beginPath();
        g.arc(w / 2, hoopY, cw * 0.08, isTop ? 0 : Math.PI, isTop ? Math.PI : Math.PI * 2);
        g.stroke();

        // 3-point shooting arc ("otadigan joyi") with corner straights
        const cornerX = threeR * 0.94;
        const straightEnd = hoopY + dir * (threeR * 0.34);
        g.beginPath();
        g.moveTo(w / 2 - cornerX, base);
        g.lineTo(w / 2 - cornerX, straightEnd);
        g.moveTo(w / 2 + cornerX, base);
        g.lineTo(w / 2 + cornerX, straightEnd);
        g.stroke();

        const startA = isTop ? Math.asin(0.34) : Math.PI + Math.asin(0.34);
        const endA = isTop ? Math.PI - Math.asin(0.34) : Math.PI * 2 - Math.asin(0.34);
        g.beginPath();
        g.arc(w / 2, hoopY, threeR, startA, endA);
        g.stroke();
      };
      drawEnd(true);
      drawEnd(false);
    },
    { clamp: true, roughRange: [0.34, 0.48] },
  );

  addSet(
    'hoopBoard',
    180,
    105,
    (g, w, h) => {
      g.fillStyle = '#fdfdfb';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1f5a38';
      g.lineWidth = 5;
      g.strokeRect(3, 3, w - 6, h - 6);
      g.strokeRect(w / 2 - 30, h - 52, 60, 45);
    },
    { clamp: true },
  );

  addSet(
    'net',
    32,
    32,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(28,32,36,0.9)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
    },
    { rx: 1, ry: 1 },
  );

  addSet(
    'curtain',
    128,
    64,
    (g, w, h) => {
      for (let x = 0; x < w; x += 4) {
        const v = 0.58 + 0.42 * Math.abs(Math.sin(x * 0.2));
        g.fillStyle = `rgb(${Math.floor(120 * v)},${Math.floor(24 * v)},${Math.floor(40 * v)})`;
        g.fillRect(x, 0, 4, h);
      }
    },
    { rx: 1 / 1.2, ry: 1, roughRange: [0.82, 0.95] },
  );

  addSet(
    'bigScreen',
    1024,
    320,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#0f2d80');
      gr.addColorStop(0.6, '#1c5bd0');
      gr.addColorStop(1, '#149a68');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.09)';
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, 40 + rnd() * 110, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 54px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillText('KASBI TUMAN IXTISOSLASHTIRILGAN MAKTABI', w / 2, 122, w - 80);
      g.font = '700 40px "Plus Jakarta Sans", Arial, sans-serif';
      g.fillStyle = '#ffe28a';
      g.fillText('Xush kelibsiz!', w / 2, 212);
    },
    { clamp: true },
  );

  addSet(
    'menu',
    1024,
    64,
    (g, w, h) => {
      g.fillStyle = '#1f252c';
      g.fillRect(0, 0, w, h);
      g.textBaseline = 'middle';
      g.font = '700 28px "Plus Jakarta Sans", Arial, sans-serif';
      ['OSHXONA', 'Birinchi taom', 'Ikkinchi taom', 'Salatlar', 'Ichimliklar', 'Non'].forEach((t, i) => {
        g.fillStyle = i ? '#ffffff' : '#ffd166';
        g.fillText(t, 24 + i * 168, h / 2, 150);
      });
    },
    { clamp: true },
  );

  addSet(
    'chessBoard',
    256,
    256,
    (g, w, h) => {
      const n = 8;
      const s = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          g.fillStyle = (r + c) % 2 === 0 ? '#f3e5c8' : '#3d2817';
          g.fillRect(c * s, r * s, s, s);
        }
      }
      g.strokeStyle = '#6b4226';
      g.lineWidth = 8;
      g.strokeRect(4, 4, w - 8, h - 8);
    },
    { clamp: true, roughRange: [0.22, 0.36] },
  );

  addSet(
    'naturalField',
    1024,
    640,
    (g, w, h) => {
      // Natural mowed grass bands (slightly richer, organic tones than artificial turf)
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? '#3f843a' : '#357431';
        g.fillRect((i * w) / 16, 0, w / 16 + 1, h);
      }
      speck(g, w, h, 3600, 0.06, 2);
      g.strokeStyle = 'rgba(255,255,255,0.92)';
      g.lineWidth = 6;
      const m = 28;
      g.strokeRect(m, m, w - m * 2, h - m * 2);
      g.beginPath();
      g.moveTo(w / 2, m);
      g.lineTo(w / 2, h - m);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
      g.stroke();
      // Left & right penalty boxes
      const pbW = 128;
      const pbH = 260;
      g.strokeRect(m, h / 2 - pbH / 2, pbW, pbH);
      g.strokeRect(w - m - pbW, h / 2 - pbH / 2, pbW, pbH);
      g.strokeRect(m, h / 2 - 96, 48, 192);
      g.strokeRect(w - m - 48, h / 2 - 96, 48, 192);
    },
    { clamp: true, normalStrength: 0.75, roughRange: [0.78, 0.94] },
  );

  addSet(
    'trackRed',
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#a64734';
      g.fillRect(0, 0, w, h);
      speck(g, w, h, 2600, 0.08, 2);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 1; i < 4; i++) {
        g.fillRect(0, (h * i) / 4 - 2, w, 3);
      }
    },
    { rx: 1 / 4, ry: 1 / 4, normalStrength: 0.9, roughRange: [0.74, 0.9] },
  );

  addSet(
    'receptionWall',
    512,
    512,
    (g, w, h) => {
      // Warm backlit travertine/marble panel matching the real Agency reception photo
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, '#fff2cf');
      gr.addColorStop(0.08, '#eceae6');
      gr.addColorStop(0.5, '#e6e4e0');
      gr.addColorStop(0.92, '#eceae6');
      gr.addColorStop(1, '#fff2cf');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        g.strokeStyle = `rgba(160,156,150,${(0.05 + rnd() * 0.08).toFixed(2)})`;
        g.lineWidth = 1 + rnd() * 3;
        g.beginPath();
        const sx = rnd() * w;
        const sy = rnd() * h;
        g.moveTo(sx, sy);
        g.bezierCurveTo(sx + 40, sy + 20, sx - 20, sy + 70, sx + 60, sy + 110);
        g.stroke();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#24345a';
      g.font = '700 26px "Plus Jakarta Sans", Georgia, serif';
      g.fillText("IXTISOSLASHTIRILGAN TA'LIM", w / 2, 336);
      g.fillText('MUASSASALARI', w / 2, 370);
      g.font = '800 38px "Plus Jakarta Sans", Georgia, serif';
      g.fillText('AGENTLIGI', w / 2, 418);
    },
    { clamp: true, roughRange: [0.22, 0.35] },
  );

  // Rich clear-day Uzbekistan sky dome with atmospheric sun bloom & soft clouds
  addSet(
    'sky',
    2048,
    1024,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.0, '#1f5fb8');
      gr.addColorStop(0.24, '#4c90dc');
      gr.addColorStop(0.43, '#a4cdef');
      gr.addColorStop(0.5, '#dceaf5');
      gr.addColorStop(0.52, '#cad8c2');
      gr.addColorStop(1.0, '#8ea47a');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);

      // Warm sun halo in upper-south-east direction
      const sx = w * 0.62;
      const sy = h * 0.25;
      const sunGlow = g.createRadialGradient(sx, sy, 8, sx, sy, 260);
      sunGlow.addColorStop(0, 'rgba(255,253,242,0.95)');
      sunGlow.addColorStop(0.18, 'rgba(255,244,210,0.52)');
      sunGlow.addColorStop(0.55, 'rgba(255,238,200,0.12)');
      sunGlow.addColorStop(1, 'rgba(255,240,210,0)');
      g.fillStyle = sunGlow;
      g.fillRect(sx - 260, sy - 260, 520, 520);

      // Soft cirrus & cumulus clouds
      for (let i = 0; i < 42; i++) {
        const cx = rnd() * w;
        const cy = 95 + rnd() * 290;
        const puffs = 5 + Math.floor(rnd() * 6);
        for (let k = 0; k < puffs; k++) {
          const r = 34 + rnd() * 68;
          const x = cx + (rnd() - 0.5) * 210;
          const y = cy + (rnd() - 0.5) * 32;
          const rg = g.createRadialGradient(x, y, 0, x, y, r);
          rg.addColorStop(0, 'rgba(255,255,255,0.48)');
          rg.addColorStop(0.6, 'rgba(248,252,255,0.18)');
          rg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = rg;
          g.fillRect(x - r, y - r * 0.5, r * 2, r);
        }
      }
    },
    { clamp: true },
  );

  return {
    sets,
    all,
    setAnisotropy(level: number) {
      all.forEach((t) => {
        t.anisotropy = level;
        t.needsUpdate = true;
      });
    },
    dispose() {
      all.forEach((t) => t.dispose());
    },
  };
}
