import * as THREE from 'three';
import { TEX, WHITE, piece, type MeshBuffer, type RGB } from './meshBuffer';
import { SHOP_LIGHT } from './nightLight';
import { box, face } from './stalls';

type P3 = [number, number, number];

/** A place for an advertisement. `yaw` is the way its front looks. */
export interface AdSpot {
  id: number;
  x: number;
  z: number;
  yaw: number;
  big: boolean;
}

const BIG = { w: 3, h: 1.5, y: 3.4, o: 0.17 };
const SMALL = { w: 0.6, h: 0.9, y: 0.55, o: 0.1 };
const GREY: RGB = [0.42, 0.44, 0.47];

const frame = (s: AdSpot) => (u: number, y: number, v: number): P3 => [s.x + u * Math.cos(s.yaw) + v * Math.sin(s.yaw), y, s.z - u * Math.sin(s.yaw) + v * Math.cos(s.yaw)];

/** Pillar, frame and lamps. The picture itself is not part of the town mesh. */
export function adStand(base: MeshBuffer, detail: MeshBuffer, s: AdSpot): void {
  const at = face(frame(s), 0, 0, [0, 1]);
  const { w, h, y } = s.big ? BIG : SMALL;
  if (!s.big) {
    box(base, at, 0, 0, w + 0.09, 0.08, y - 0.1, y + 2 * h + 0.12, GREY, TEX.metalRoof);
    for (const e of [-1, 1]) base.bar(at(e * 0.4, 0, 0), at(e * 0.4, y, 0), 0.05, GREY, TEX.metalRoof, 5);
    for (const e of [-1, 1]) detail.lamp(at(0, 1.4, e * 1), 3.6, SHOP_LIGHT, false);
    return;
  }
  base.bar(at(0, 0, 0), at(0, y, 0), 0.2, GREY, TEX.metalRoof, 10, 0.17);
  box(base, at, 0, 0, 0.55, 0.55, 0, 0.28, [0.8, 0.8, 0.78], TEX.concrete);
  box(base, at, 0, 0, w + 0.12, 0.14, y - 0.12, y + 2 * h + 0.12, GREY, TEX.metalRoof);
  for (const e of [1, -1]) {
    // Narrow walkway and three lamps that light the picture from below
    detail.quad(at(-w, y - 0.16, e * 0.15), at(w, y - 0.16, e * 0.15), at(w, y - 0.16, e * 0.75), at(-w, y - 0.16, e * 0.75), piece(3, 3), WHITE, TEX.cloth);
    for (const l of [-2, 0, 2]) {
      detail.bar(at(l, y - 0.15, e * 0.7), at(l, y + 0.05, e * 0.95), 0.025, GREY, TEX.metalRoof, 4);
      detail.bar(at(l - 0.16, y + 0.08, e * 0.95), at(l + 0.16, y + 0.08, e * 0.95), 0.06, [0.2, 0.2, 0.22], TEX.metalRoof, 5);
    }
    detail.lamp(at(0, 3, e * 2), 7, SHOP_LIGHT, false);
  }
}

/** Both faces of the pictures; `cell` gives the part of the texture. */
function faces(spots: readonly AdSpot[], cell: (s: AdSpot) => readonly [number, number, number, number]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const s of spots) {
    const { w, h, y, o } = s.big ? BIG : SMALL;
    const [u0, u1, v0, v1] = cell(s);
    for (const e of [1, -1]) {
      const at = face(frame(s), 0, 0, [0, e]);
      const n = pos.length / 3;
      for (const [l, t, u, v] of [[-w, y, u0, v0], [w, y, u1, v0], [w, y + 2 * h, u1, v1], [-w, y + 2 * h, u0, v1]]) {
        pos.push(...at(l, t, o));
        nor.push(Math.sin(s.yaw) * e, 0, Math.cos(s.yaw) * e);
        uv.push(u, v);
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const CELL = 512;

/** "Place for an advertisement" with its number, for all free places on one picture: big ones on top, stands below. */
function freePicture(spots: readonly AdSpot[]): { texture: THREE.CanvasTexture; cell: (s: AdSpot) => readonly [number, number, number, number] } {
  const bigs = spots.filter((s) => s.big);
  const smalls = spots.filter((s) => !s.big);
  const W = 2048;
  const bigRows = Math.ceil(bigs.length / 4);
  const H = Math.max(CELL, bigRows * 256 + (smalls.length ? 384 : 0));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const place = (s: AdSpot): [number, number, number, number] => {
    if (s.big) {
      const k = bigs.indexOf(s);
      return [(k % 4) * CELL, Math.floor(k / 4) * 256, CELL, 256];
    }
    return [smalls.indexOf(s) * 256, bigRows * 256, 256, 384];
  };
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const s of spots) {
    const [x, y, w, h] = place(s);
    c.fillStyle = '#f4f1ea';
    c.fillRect(x, y, w, h);
    c.fillStyle = '#0f6b5c';
    c.fillRect(x, y + h - 46, w, 46);
    c.strokeStyle = '#0f6b5c';
    c.lineWidth = 5;
    c.strokeRect(x + 12, y + 12, w - 24, h - 24);
    c.fillStyle = '#17302c';
    const lines = s.big ? ['REKLAMA UCHUN JOY'] : ['REKLAMA', 'UCHUN', 'JOY'];
    c.font = `700 ${s.big ? 38 : 40}px system-ui, sans-serif`;
    lines.forEach((t, i) => c.fillText(t, x + w / 2, y + h / 2 - 22 + (i - (lines.length - 1) / 2) * 54));
    c.fillStyle = '#ffffff';
    c.font = '700 28px system-ui, sans-serif';
    c.fillText(`${s.id}-joy`, x + w / 2, y + h - 26);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, cell: (s) => { const [x, y, w, h] = place(s); return [x / W, (x + w) / W, 1 - (y + h) / H, 1 - y / H]; } };
}

export interface Ads {
  group: THREE.Group;
  setNight: (level: number) => void;
  dispose: () => void;
}

/** Pictures of the advertisements, named in public/reklama/joylar.json (see docs/REKLAMA.md). */
export async function createAds(spots: readonly AdSpot[]): Promise<Ads> {
  const group = new THREE.Group();
  group.name = 'kasbi_ads';
  const owned: Array<{ dispose: () => void }> = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  const show = (geometry: THREE.BufferGeometry, map: THREE.Texture) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.25 });
    materials.push(m);
    group.add(new THREE.Mesh(geometry, m));
    owned.push(geometry, map, m);
  };
  let names: Record<string, unknown> = {};
  try {
    const r = await fetch('/reklama/joylar.json', { cache: 'no-cache' });
    if (r.ok) names = await r.json();
  } catch {
    // Without the list every place is simply free.
  }
  const loader = new THREE.TextureLoader();
  const taken = new Set<number>();
  await Promise.all(
    spots.map(async (s) => {
      const name = names[s.id];
      if (typeof name !== 'string' || !/^[\w-][\w.-]*\.(jpe?g|png|webp)$/i.test(name)) return;
      try {
        const map = await loader.loadAsync(`/reklama/${name}`);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
        taken.add(s.id);
        show(faces([s], () => [0, 1, 0, 1]), map);
      } catch {
        console.warn('Reklama rasmi ochilmadi:', name);
      }
    }),
  );
  const free = spots.filter((s) => !taken.has(s.id));
  if (free.length) {
    const { texture, cell } = freePicture(free);
    show(faces(free, cell), texture);
  }
  return {
    group,
    setNight: (level) => materials.forEach((m) => { m.emissiveIntensity = 0.25 + level * 0.55; }),
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}
