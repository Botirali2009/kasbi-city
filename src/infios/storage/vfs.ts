import type {
  BrowserBookmark,
  BrowserDownloadEntry,
  BrowserHistoryEntry,
  SyncQueueItem,
  VfsNode,
} from '../core/types';

const DB_NAME = 'infios_vfs_v1';
const DB_VERSION = 1;
const STORE_NODES = 'nodes';
const STORE_SYNC = 'sync_queue';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NODES)) {
        const nodes = db.createObjectStore(STORE_NODES, { keyPath: 'id' });
        nodes.createIndex('by_scope', 'scope', { unique: false });
        nodes.createIndex('by_scope_parent', ['scope', 'parentPath'], { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC)) {
        db.createObjectStore(STORE_SYNC, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB ochilmadi'));
  });
  return dbPromise;
}

export function pcScope(pcId: string): string {
  return `pc:${pcId}`;
}

export function normalizePath(rawPath: string, baseDir = '/'): string {
  let path = rawPath.trim();
  if (!path) return '/';
  if (path === '~') return '/home/student';
  if (path.startsWith('~/')) path = `/home/student/${path.slice(2)}`;
  if (!path.startsWith('/')) {
    path = `${baseDir.endsWith('/') ? baseDir : `${baseDir}/`}${path}`;
  }
  const parts = path.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const p of parts) {
    if (p === '.') continue;
    if (p === '..') stack.pop();
    else stack.push(p);
  }
  return `/${stack.join('/')}`;
}

export function getParentPath(path: string): string {
  const norm = normalizePath(path);
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  return idx <= 0 ? '/' : norm.slice(0, idx);
}

export function getBaseName(path: string): string {
  const norm = normalizePath(path);
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  return norm.slice(idx + 1);
}

export function joinPath(dir: string, name: string): string {
  const d = normalizePath(dir);
  const n = name.trim().replace(/^\/+|\/+$/g, '');
  if (!n) return d;
  return d === '/' ? `/${n}` : `${d}/${n}`;
}

function guessMime(name: string, type: 'folder' | 'file'): string {
  if (type === 'folder') return 'inode/directory';
  const low = name.toLowerCase();
  if (low.endsWith('.infi')) return 'text/x-infi-script';
  if (low.endsWith('.js') || low.endsWith('.ts')) return 'text/javascript';
  if (low.endsWith('.json')) return 'application/json';
  if (low.endsWith('.md')) return 'text/markdown';
  if (low.endsWith('.html')) return 'text/html';
  return 'text/plain';
}

function nodeKey(scope: string, path: string): string {
  return `${scope}:${normalizePath(path)}`;
}

async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAllByScope(scope: string): Promise<VfsNode[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NODES, 'readonly');
    const idx = tx.objectStore(STORE_NODES).index('by_scope');
    const req = idx.getAll(scope);
    req.onsuccess = () => resolve((req.result as VfsNode[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function enqueueSync(
  scope: string,
  path: string,
  operation: 'upsert' | 'delete',
  version: number,
  note?: string,
): Promise<void> {
  const item: SyncQueueItem = {
    id: `${scope}:${path}:${Date.now()}`,
    scope,
    path,
    operation,
    version,
    updatedAt: Date.now(),
    status: scope === 'net' ? 'pending' : 'synced',
    note: note ?? (scope === 'net' ? 'Mahalliy navbatda (server ulanmagan)' : undefined),
  };
  await idbPut(STORE_SYNC, item);
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SYNC, 'readonly');
    const req = tx.objectStore(STORE_SYNC).getAll();
    req.onsuccess = () => {
      const items = ((req.result as SyncQueueItem[]) ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items.slice(0, 60));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearSyncedQueue(): Promise<void> {
  const db = await openDb();
  const all = await getSyncQueue();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SYNC, 'readwrite');
    const store = tx.objectStore(STORE_SYNC);
    for (const item of all) {
      if (item.status === 'synced') store.delete(item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function retrySyncQueue(): Promise<{ pending: number; synced: number }> {
  const all = await getSyncQueue();
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  let pending = 0;
  let synced = 0;
  for (const item of all) {
    if (item.status === 'pending') {
      // Honest local-only behavior: no remote backend server is configured yet
      if (item.scope === 'net') {
        pending += 1;
        await idbPut(STORE_SYNC, {
          ...item,
          note: online
            ? 'Mahalliy navbatda: tashqi sinxronizatsiya serveri sozlanmagan'
            : 'Oflayn rejim: internet mavjud emas',
        });
      } else {
        synced += 1;
        await idbPut(STORE_SYNC, { ...item, status: 'synced' });
      }
    }
  }
  return { pending, synced };
}

function makeFolder(scope: string, path: string, now = Date.now()): VfsNode {
  const norm = normalizePath(path);
  return {
    id: nodeKey(scope, norm),
    scope,
    path: norm,
    name: getBaseName(norm),
    parentPath: getParentPath(norm),
    type: 'folder',
    size: 0,
    mime: 'inode/directory',
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

function makeFile(scope: string, path: string, content: string, now = Date.now()): VfsNode {
  const norm = normalizePath(path);
  const name = getBaseName(norm);
  return {
    id: nodeKey(scope, norm),
    scope,
    path: norm,
    name,
    parentPath: getParentPath(norm),
    type: 'file',
    content,
    size: new TextEncoder().encode(content).length,
    mime: guessMime(name, 'file'),
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export async function ensurePcVfsSeeded(pcId: string, pcLabel: string): Promise<void> {
  const scope = pcScope(pcId);
  const existing = await idbGet<VfsNode>(STORE_NODES, nodeKey(scope, '/'));
  if (!existing) {
    const now = Date.now();
    const seeds: VfsNode[] = [
      makeFolder(scope, '/', now),
      makeFolder(scope, '/home', now),
      makeFolder(scope, '/home/student', now),
      makeFolder(scope, '/home/student/Hujjatlar', now),
      makeFolder(scope, '/home/student/Eslatmalar', now),
      makeFolder(scope, '/home/student/Dasturlar', now),
      makeFolder(scope, '/home/student/Yuklamalar', now),
      makeFolder(scope, '/home/student/Skriptlar', now),
      makeFile(
        scope,
        '/home/student/salom.txt',
        `INFIOS muhitiga xush kelibsiz!\nKompyuter: ${pcLabel} (${pcId})\n\nBu virtual fayl tizimi brauzeringizdagi IndexedDB xotirasida saqlanadi.\nHar bir maktab kompyuteri o‘z alohida xotira bo‘limiga ega.\n`,
        now,
      ),
      makeFile(
        scope,
        '/home/student/Eslatmalar/dars_reja.md',
        `# Kunlik dars rejasi\n\n- 1-dars: Matematika / Fizika\n- 2-dars: Informatika va AT\n- 3-dars: Ingliz tili\n- Tanaffusda kutubxonadan kitob olish\n`,
        now,
      ),
      makeFile(
        scope,
        '/home/student/Hujjatlar/maktab_haqida.txt',
        `Kasbi tuman ixtisoslashtirilgan maktabi\nVirtual 3D sayr va INFIOS ish stoli tizimi.\n`,
        now,
      ),
      makeFile(
        scope,
        '/home/student/Dasturlar/fibonachchi.js',
        `// Fibonachchi ketma-ketligi\nconst n = 10;\nconst fib = [0, 1];\nfor (let i = 2; i < n; i++) {\n  fib.push(fib[i - 1] + fib[i - 2]);\n}\nprint("Fibonachchi (" + n + "): " + fib.join(", "));\n`,
        now,
      ),
      makeFile(
        scope,
        '/home/student/Skriptlar/salom.infi',
        `# INFI Shell skript namunasi\nwhoami\ndate\ntime\nschool schedule\n`,
        now,
      ),
    ];
    for (const node of seeds) {
      await idbPut(STORE_NODES, node);
    }
  }

  // Ensure shared virtual school network namespace exists
  const netRoot = await idbGet<VfsNode>(STORE_NODES, nodeKey('net', '/'));
  if (!netRoot) {
    const now = Date.now();
    const netSeeds: VfsNode[] = [
      makeFolder('net', '/', now),
      makeFolder('net', '/elonlar', now),
      makeFolder('net', '/resurslar', now),
      makeFile(
        'net',
        '/elonlar/maktab_elonlari.txt',
        `Kasbi maktabi — Umumiy tarmoq e’lonlari\n\n1. Informatika to‘garagi: 206-xona va Katta Informatika zali.\n2. Elektron kutubxona barcha kompyuterlardan INFI Library orqali ochiq.\n3. SIELTA va INFINITY GAMES yorliqlari ish stolida joylashgan.\n`,
        now,
      ),
      makeFile(
        'net',
        '/resurslar/tarmoq_malumoti.txt',
        `Maktab virtual tarmog‘i (mahalliy simulyatsiya)\nXostlar: infios-srv, library-01, lab-206, sielta-gw\n`,
        now,
      ),
    ];
    for (const node of netSeeds) {
      await idbPut(STORE_NODES, node);
    }
  }
}

export async function vfsGet(scope: string, path: string): Promise<VfsNode | undefined> {
  return idbGet<VfsNode>(STORE_NODES, nodeKey(scope, path));
}

export async function vfsListDir(scope: string, dirPath: string): Promise<VfsNode[]> {
  const norm = normalizePath(dirPath);
  const all = await idbGetAllByScope(scope);
  return all
    .filter((n) => n.path !== '/' && n.parentPath === norm)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'uz');
    });
}

export async function vfsListAll(scope: string): Promise<VfsNode[]> {
  return idbGetAllByScope(scope);
}

export async function vfsSearch(scope: string, query: string): Promise<VfsNode[]> {
  const q = query.trim().toLowerCase();
  const all = await idbGetAllByScope(scope);
  if (!q) return all.filter((n) => n.path !== '/');
  return all
    .filter(
      (n) =>
        n.path !== '/' &&
        (n.name.toLowerCase().includes(q) ||
          n.path.toLowerCase().includes(q) ||
          (n.content ?? '').toLowerCase().includes(q)),
    )
    .sort((a, b) => a.path.localeCompare(b.path, 'uz'));
}

export async function vfsMkdir(scope: string, rawPath: string): Promise<VfsNode> {
  const norm = normalizePath(rawPath);
  const existing = await vfsGet(scope, norm);
  if (existing) {
    if (existing.type !== 'folder') throw new Error(`Bu nomdagi fayl allaqachon bor: ${norm}`);
    return existing;
  }
  const parent = getParentPath(norm);
  if (norm !== '/' && parent !== norm) {
    const parentNode = await vfsGet(scope, parent);
    if (!parentNode) await vfsMkdir(scope, parent);
  }
  const node = makeFolder(scope, norm);
  await idbPut(STORE_NODES, node);
  await enqueueSync(scope, norm, 'upsert', node.version);
  return node;
}

export async function vfsWriteFile(
  scope: string,
  rawPath: string,
  content: string,
): Promise<VfsNode> {
  const norm = normalizePath(rawPath);
  const parent = getParentPath(norm);
  const parentNode = await vfsGet(scope, parent);
  if (!parentNode) {
    await vfsMkdir(scope, parent);
  }
  const existing = await vfsGet(scope, norm);
  if (existing && existing.type === 'folder') {
    throw new Error(`Bu manzil papka hisoblanadi: ${norm}`);
  }
  const now = Date.now();
  const name = getBaseName(norm);
  const next: VfsNode = {
    id: nodeKey(scope, norm),
    scope,
    path: norm,
    name,
    parentPath: parent,
    type: 'file',
    content,
    size: new TextEncoder().encode(content).length,
    mime: guessMime(name, 'file'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    version: (existing?.version ?? 0) + 1,
  };
  await idbPut(STORE_NODES, next);
  await enqueueSync(scope, norm, 'upsert', next.version);
  return next;
}

export async function vfsDelete(scope: string, rawPath: string): Promise<void> {
  const norm = normalizePath(rawPath);
  if (norm === '/') throw new Error('Asosiy papkani o‘chirib bo‘lmaydi');
  const all = await idbGetAllByScope(scope);
  const targets = all.filter((n) => n.path === norm || n.path.startsWith(`${norm}/`));
  for (const t of targets) {
    await idbDelete(STORE_NODES, t.id);
    await enqueueSync(scope, t.path, 'delete', t.version + 1);
  }
}

export async function vfsRename(scope: string, oldPath: string, newName: string): Promise<VfsNode> {
  const cleanName = newName.trim().replace(/[\\/]/g, '');
  if (!cleanName) throw new Error('Nom bo‘sh bo‘lishi mumkin emas');
  const normOld = normalizePath(oldPath);
  if (normOld === '/') throw new Error('Asosiy papka nomini o‘zgartirib bo‘lmaydi');
  const normNew = joinPath(getParentPath(normOld), cleanName);
  return vfsMove(scope, normOld, normNew);
}

export async function vfsMove(scope: string, srcPath: string, destPath: string): Promise<VfsNode> {
  const src = normalizePath(srcPath);
  const dest = normalizePath(destPath);
  if (src === dest) {
    const same = await vfsGet(scope, src);
    if (!same) throw new Error('Manzil topilmadi');
    return same;
  }
  const srcNode = await vfsGet(scope, src);
  if (!srcNode) throw new Error(`Topilmadi: ${src}`);
  if (dest.startsWith(`${src}/`)) throw new Error('Papkani o‘z ichiga ko‘chirib bo‘lmaydi');
  const existingDest = await vfsGet(scope, dest);
  if (existingDest) throw new Error(`Bu nomdagi element allaqachon mavjud: ${dest}`);

  const all = await idbGetAllByScope(scope);
  const subtree = all.filter((n) => n.path === src || n.path.startsWith(`${src}/`));
  let movedRoot: VfsNode = srcNode;

  for (const item of subtree) {
    const rel = item.path.slice(src.length);
    const nextPath = normalizePath(`${dest}${rel}`);
    const nextNode: VfsNode = {
      ...item,
      id: nodeKey(scope, nextPath),
      path: nextPath,
      name: getBaseName(nextPath),
      parentPath: getParentPath(nextPath),
      mime: guessMime(getBaseName(nextPath), item.type),
      updatedAt: Date.now(),
      version: item.version + 1,
    };
    await idbDelete(STORE_NODES, item.id);
    await idbPut(STORE_NODES, nextNode);
    await enqueueSync(scope, item.path, 'delete', item.version + 1);
    await enqueueSync(scope, nextPath, 'upsert', nextNode.version);
    if (item.path === src) movedRoot = nextNode;
  }
  return movedRoot;
}

export async function vfsCopy(scope: string, srcPath: string, destPath: string): Promise<VfsNode> {
  const src = normalizePath(srcPath);
  let dest = normalizePath(destPath);
  const srcNode = await vfsGet(scope, src);
  if (!srcNode) throw new Error(`Topilmadi: ${src}`);
  if (dest.startsWith(`${src}/`)) throw new Error('Papkani o‘z ichiga nusxalab bo‘lmaydi');
  const existingDest = await vfsGet(scope, dest);
  if (existingDest) {
    if (existingDest.type === 'folder') {
      dest = joinPath(dest, srcNode.name);
    } else {
      dest = joinPath(getParentPath(dest), `nusxa_${srcNode.name}`);
    }
  }
  const all = await idbGetAllByScope(scope);
  const subtree = all.filter((n) => n.path === src || n.path.startsWith(`${src}/`));
  let rootCopy: VfsNode = srcNode;
  const now = Date.now();
  for (const item of subtree) {
    const rel = item.path.slice(src.length);
    const nextPath = normalizePath(`${dest}${rel}`);
    const copy: VfsNode = {
      ...item,
      id: nodeKey(scope, nextPath),
      path: nextPath,
      name: getBaseName(nextPath),
      parentPath: getParentPath(nextPath),
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    await idbPut(STORE_NODES, copy);
    await enqueueSync(scope, nextPath, 'upsert', 1);
    if (item.path === src) rootCopy = copy;
  }
  return rootCopy;
}

export async function getScopeStorageBytes(scope: string): Promise<{ files: number; folders: number; bytes: number }> {
  const all = await idbGetAllByScope(scope);
  let files = 0;
  let folders = 0;
  let bytes = 0;
  for (const n of all) {
    if (n.path === '/') continue;
    if (n.type === 'folder') folders += 1;
    else {
      files += 1;
      bytes += n.size;
    }
  }
  return { files, folders, bytes };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// Generic IndexedDB metadata stores for Browser, Arcade, etc.
async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const rec = await idbGet<{ key: string; value: T }>(STORE_META, key);
  return rec ? rec.value : fallback;
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  await idbPut(STORE_META, { key, value });
}

const DEFAULT_BOOKMARKS: BrowserBookmark[] = [
  {
    id: 'bm-sielta',
    title: 'SIELTA',
    url: 'https://sielta.uz/',
    description: 'Ta’lim platformasi',
  },
  {
    id: 'bm-infinity',
    title: 'INFINITY GAMES',
    url: 'https://infinity-games.duckdns.org/',
    description: 'O‘yin portali va tashqi PWA',
  },
];

export async function loadBrowserBookmarks(): Promise<BrowserBookmark[]> {
  return getMeta<BrowserBookmark[]>('browser_bookmarks', DEFAULT_BOOKMARKS);
}

export async function saveBrowserBookmarks(items: BrowserBookmark[]): Promise<void> {
  await setMeta('browser_bookmarks', items);
}

export async function loadBrowserHistory(): Promise<BrowserHistoryEntry[]> {
  return getMeta<BrowserHistoryEntry[]>('browser_history', []);
}

export async function addBrowserHistory(title: string, url: string): Promise<BrowserHistoryEntry[]> {
  const prev = await loadBrowserHistory();
  const next: BrowserHistoryEntry[] = [
    { id: `h-${Date.now()}`, title, url, visitedAt: Date.now() },
    ...prev.filter((i) => i.url !== url),
  ].slice(0, 60);
  await setMeta('browser_history', next);
  return next;
}

export async function clearBrowserHistory(): Promise<void> {
  await setMeta('browser_history', []);
}

export async function loadBrowserDownloads(): Promise<BrowserDownloadEntry[]> {
  return getMeta<BrowserDownloadEntry[]>('browser_downloads', []);
}

export async function addBrowserDownload(entry: BrowserDownloadEntry): Promise<BrowserDownloadEntry[]> {
  const prev = await loadBrowserDownloads();
  const next = [entry, ...prev].slice(0, 40);
  await setMeta('browser_downloads', next);
  return next;
}

export async function loadArcadeScores(): Promise<{ game2048: number; snake: number }> {
  return getMeta('arcade_scores', { game2048: 0, snake: 0 });
}

export async function saveArcadeScores(scores: { game2048: number; snake: number }): Promise<void> {
  await setMeta('arcade_scores', scores);
}
