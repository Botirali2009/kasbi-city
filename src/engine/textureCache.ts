import { isTouchDevice } from './deviceTier';

/**
 * The surfaces of the school (plaster, tiles, wood...) are drawn in code on every visit, which takes seconds.
 * The first visit keeps the finished pictures in the browser (IndexedDB); later visits take them from there.
 * The key holds a hash of the drawing code, so a change to it draws them afresh.
 */
const DB = 'kasbi-textures';
const STORE = 'sets';

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

/** Phones draw the pictures at half size (see createTextureBundle). */
export function textureKey(): string {
  return `${__TEX_HASH__}|${isTouchDevice() ? 0.5 : 1}`;
}

/** The pictures kept for this key, decoded, in the order they are made; null if there are none. */
export async function loadTextures(key: string): Promise<ImageBitmap[] | null> {
  const db = await open();
  try {
    const blobs = await new Promise<Blob[] | undefined>((ok, fail) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => ok(r.result as Blob[] | undefined);
      r.onerror = () => fail(r.error);
    });
    if (!blobs?.length) return null;
    return await Promise.all(blobs.map((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })));
  } finally {
    db.close();
  }
}

/** Keep these pictures under this key, and drop the ones kept for older drawing code. */
export async function saveTextures(key: string, pictures: (HTMLCanvasElement | { data: Uint8Array; width: number; height: number })[]): Promise<void> {
  const blobs: Blob[] = [];
  const scratch = document.createElement('canvas');
  for (const p of pictures) {
    let c: HTMLCanvasElement;
    if (p instanceof HTMLCanvasElement) c = p;
    else {
      scratch.width = p.width;
      scratch.height = p.height;
      scratch.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data.buffer as ArrayBuffer, p.data.byteOffset, p.data.byteLength), p.width, p.height), 0, 0);
      c = scratch;
    }
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.9));
    if (!b) return;
    blobs.push(b);
  }
  const db = await open();
  try {
    await new Promise<void>((ok, fail) => {
      const t = db.transaction(STORE, 'readwrite');
      const s = t.objectStore(STORE);
      s.clear();
      s.put(blobs, key);
      t.oncomplete = () => ok();
      t.onerror = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
