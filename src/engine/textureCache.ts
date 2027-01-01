import { isTouchDevice } from './deviceTier';

/**
 * The surfaces of the school (plaster, tiles, wood...) are drawn in code on every visit, which takes seconds.
 * The first visit keeps the finished pixels in the browser (IndexedDB, packed with gzip); later visits take them
 * from there. The key holds a hash of the drawing code, so a change to it draws them afresh.
 */
const DB = 'kasbi-textures';
const STORE = 'pixels';

/** A kept picture: its pixels, four bytes each. */
export interface Kept {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

interface Packed {
  w: number;
  h: number;
  /** 1: grey, 3: no transparency, 4: all of it */
  ch: number;
  gz: Blob;
}

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      for (const n of Array.from(r.result.objectStoreNames)) r.result.deleteObjectStore(n);
      r.result.createObjectStore(STORE);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(new Error('blocked by another tab'));
  });
}

/** Phones draw the pictures at half size (see createTextureBundle). */
export function textureKey(): string {
  return `${__TEX_HASH__}|${isTouchDevice() ? 0.5 : 1}`;
}

/** Runs bytes through a (de)compression stream: written and read at the same time, so neither side waits. */
async function through(t: CompressionStream | DecompressionStream, bytes: Uint8Array): Promise<Uint8Array> {
  const w = t.writable.getWriter();
  const done = w.write(bytes as Uint8Array<ArrayBuffer>).then(() => w.close());
  const parts: Uint8Array[] = [];
  const r = t.readable.getReader();
  for (;;) {
    const { value, done: end } = await r.read();
    if (end) break;
    parts.push(value);
  }
  await done;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function unpack(p: Packed): Promise<Kept> {
  const raw = await through(new DecompressionStream('gzip'), new Uint8Array(await p.gz.arrayBuffer()));
  const n = p.w * p.h;
  let data: Uint8ClampedArray;
  if (p.ch === 4) data = new Uint8ClampedArray(raw.buffer, 0, n * 4);
  else {
    data = new Uint8ClampedArray(n * 4);
    for (let i = 0, j = 0; i < n; i++, j += p.ch) {
      const o = i * 4;
      data[o] = raw[j];
      data[o + 1] = p.ch === 1 ? raw[j] : raw[j + 1];
      data[o + 2] = p.ch === 1 ? raw[j] : raw[j + 2];
      data[o + 3] = 255;
    }
  }
  return { data, width: p.w, height: p.h };
}

function pack(data: Uint8Array | Uint8ClampedArray, w: number, h: number): Promise<Packed> {
  const n = w * h;
  let grey = true;
  let solid = true;
  for (let o = 0; o < n * 4 && (grey || solid); o += 4) {
    if (data[o + 3] !== 255) solid = false;
    if (data[o] !== data[o + 1] || data[o] !== data[o + 2]) grey = false;
  }
  const ch = !solid ? 4 : grey ? 1 : 3;
  let raw: Uint8Array;
  if (ch === 4) raw = new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + n * 4) as ArrayBuffer);
  else {
    raw = new Uint8Array(n * ch);
    for (let i = 0, j = 0; i < n; i++, j += ch) {
      const o = i * 4;
      raw[j] = data[o];
      if (ch === 3) {
        raw[j + 1] = data[o + 1];
        raw[j + 2] = data[o + 2];
      }
    }
  }
  return through(new CompressionStream('gzip'), raw).then((b) => ({ w, h, ch, gz: new Blob([b as BlobPart]) }));
}

/** The pictures kept for this key, in the order they are made; null if there are none. */
export async function loadTextures(key: string): Promise<Kept[] | null> {
  const t = performance.now();
  const db = await open();
  performance.measure('kt:open', { start: t, end: performance.now() });
  try {
    const all = await new Promise<Packed[] | undefined>((ok, fail) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => ok(r.result as Packed[] | undefined);
      r.onerror = () => fail(r.error);
    });
    performance.measure(`kt:read ${key} -> ${all?.length ?? 'none'}`, { start: t, end: performance.now() });
    if (!all?.length) return null;
    const out = await Promise.all(all.map(unpack));
    performance.measure('kt:kept', { start: t, end: performance.now() });
    return out;
  } finally {
    db.close();
  }
}

/** Keep these pictures under this key, and drop the ones kept for older drawing code. */
export async function saveTextures(key: string, pictures: (HTMLCanvasElement | { data: Uint8Array; width: number; height: number })[]): Promise<void> {
  const packed: Packed[] = [];
  performance.mark(`kt:save ${pictures.length}`);
  for (const p of pictures) {
    if (packed.length % 40 === 0) performance.mark(`kt:packed ${packed.length}`);
    // one at a time, so the game keeps running smoothly meanwhile
    if (p instanceof HTMLCanvasElement) {
      const d = p.getContext('2d')!.getImageData(0, 0, p.width, p.height).data;
      packed.push(await pack(d, p.width, p.height));
    } else packed.push(await pack(p.data, p.width, p.height));
  }
  performance.mark('kt:all packed');
  const db = await open();
  try {
    await new Promise<void>((ok, fail) => {
      const t = db.transaction(STORE, 'readwrite');
      const s = t.objectStore(STORE);
      s.clear();
      s.put(packed, key);
      performance.mark(`kt:put ${key} ${packed.length}`);
      t.oncomplete = () => ok();
      t.onerror = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
