/* USB Audio Player — 오프라인에서도 앱이 열리도록 (서비스 워커)
   화면(HTML)은 될 수 있으면 새로 받고, 인터넷이 없으면 마지막에 받아 둔 것을 씁니다.
   음원 파일은 이 캐시에 담지 않습니다(기기 안에서만 읽습니다). */
const CACHE = 'uapp-player-v7';
const CORE = [
  './', './index.html', './manifest.json',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  // 다른 곳(lrclib 가사 검색 등)으로 가는 요청은 손대지 않습니다.
  if (url.origin !== location.origin) return;

  const cacheFirst = /\.(png|jpg|jpeg|webp|ico|svg)$/i.test(url.pathname);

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
