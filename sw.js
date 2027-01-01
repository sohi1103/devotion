/* 경건생활 PWA 서비스워커
   - 앱 껍데기(index.html·manifest·아이콘)를 캐시해 오프라인에서도 열린다.
   - 기록은 localStorage 에만 있고 여기서는 다루지 않는다.
   - 웹 글씨체(Google Fonts · Pretendard CDN)는 한 번 받은 것을 캐시에 남긴다.
   index.html 이나 아이콘을 바꿔 배포하면 CACHE_VERSION 숫자를 올린다. */
const CACHE_PREFIX = 'devotion-pwa-';
const CACHE_VERSION = CACHE_PREFIX + 'v40';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/char-bunny.png',
  './assets/char-puppy.png',
  './assets/char-bear.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  // v40 — 새 버전은 곧바로 켜지 않고 기다린다. 앱의 '눌러서 업데이트 ↻' 를 누르면
  //        아래 message(SKIP_WAITING) 가 왔을 때만 self.skipWaiting() 으로 바로 켠다.
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
  );
});

// v40 — 앱이 보내는 한 줄 메시지 { type: 'SKIP_WAITING' } → 기다리던 새 일꾼을 켠다
self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 같은 사이트의 파일
  if (url.origin === self.location.origin) {
    // 페이지 이동은 네트워크 우선(새 배포를 빨리 받도록), 오프라인이면 캐시된 index.html
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        }).catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
      );
      return;
    }
    // 정적 파일: 캐시 우선, 뒤에서 조용히 최신으로 갱신
    event.respondWith(
      caches.match(req).then((cached) => {
        const fresh = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        if (cached) {
          event.waitUntil(fresh.catch(() => {}));
          return cached;
        }
        return fresh;
      })
    );
    return;
  }

  // 웹 글씨체 CDN: 캐시 우선 + 뒤에서 갱신, 오프라인이면 캐시로 대신한다
  if (FONT_HOSTS.indexOf(url.hostname) !== -1) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fresh = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached || Response.error());
        if (cached) {
          event.waitUntil(fresh.catch(() => {}));
          return cached;
        }
        return fresh;
      })
    );
  }
});
