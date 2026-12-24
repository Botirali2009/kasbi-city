// Network-first for pages, cache-first only for hashed build assets.
// Bump CACHE_NAME when this file changes.
const CACHE_NAME = 'kasbi-shell-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.glb') || url.pathname.endsWith('.hdr')) return;

  // Hashed Vite output never changes under the same name: cache-first is safe.
  if (url.pathname.startsWith('/assets/') && /-[A-Za-z0-9_-]{8}\.\w+$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => undefined);
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Everything else (index.html, textures, books): network first, cache as offline fallback.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(req).then((c) => c || Response.error())),
  );
});
