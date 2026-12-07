/* 악보 서재 — 오프라인에서도 열리도록 (서비스 워커)
   화면(HTML·JS)은 늘 새로 받고, 인터넷이 없으면 마지막에 받아 둔 것을 씁니다. */
const CACHE = 'score-v5';
const CORE = [
  './', './index.html', './store.js?v=1207', './tabparse.js?v=1207', './manifest.json',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png',
  './vendor/pdf.min.js', './vendor/pdf.worker.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;

  // pdf.js 같은 큰 도구와 그림은 받아 둔 것을 먼저 쓴다
  const cacheFirst = /\/vendor\//.test(url.pathname) || /\.(png|jpg|jpeg|webp|ico)$/i.test(url.pathname);

  e.respondWith((async () => {
    if (cacheFirst) {
      const hit = await caches.match(req);
      if (hit) return hit;
    }
    try {
      const fresh = await fetch(req, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const c = await caches.open(CACHE);
        c.put(req, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (err) {
      const hit2 = await caches.match(req);
      if (hit2) return hit2;
      throw err;
    }
  })());
});
