// Vitality service worker: always tries the live site first, and falls back
// to the last saved copy when there is no connection.
const CACHE = 'vitality-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png'])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function save(key, res) {
  if (res.ok || res.type === 'opaque') {
    try { await (await caches.open(CACHE)).put(key, res.clone()); } catch {}
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The page itself: newest version when online, saved copy when offline.
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    const isHome = url.pathname === '/' || url.pathname === '/index.html';
    event.respondWith(
      fetch(req)
        .then((res) => (isHome ? save('/', res) : res))
        .catch(async () => (await caches.match('/')) || Response.error())
    );
    return;
  }

  // Fonts rarely change: use the saved copy, else fetch and keep it.
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => save(req, res))));
    return;
  }

  // Icons and manifest.
  if (url.origin === self.location.origin) {
    event.respondWith(fetch(req).then((res) => save(req, res)).catch(async () => (await caches.match(req)) || Response.error()));
  }
});
