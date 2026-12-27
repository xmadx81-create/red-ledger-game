// 인터넷이 끊겨도 게임이 열리게 한다. 늘 새 파일을 먼저 받고, 못 받을 때만 보관한 파일을 쓴다.
// game/에 파일을 더하거나 빼면 FILES도 고친다. (npm test가 확인한다)
const CACHE = 'hanpan-1';
const FILES = [
  './', 'manifest.webmanifest',
  'game/app.js',
  'game/art.js',
  'game/cloud.js',
  'game/config.js',
  'game/content.js',
  'game/font/Galmuri11-Bold.woff2',
  'game/font/Galmuri14.woff2',
  'game/history.js',
  'game/img/app-180.png',
  'game/img/app-192.png',
  'game/img/app-512.png',
  'game/img/archive.png',
  'game/img/gate.png',
  'game/img/home.png',
  'game/img/host.png',
  'game/img/m-i.png',
  'game/img/m-l.png',
  'game/img/m-s-dim.png',
  'game/img/m-s.png',
  'game/img/nf-i.png',
  'game/img/nf-l.png',
  'game/img/nf-s-dim.png',
  'game/img/nf-s.png',
  'game/img/nt-i.png',
  'game/img/nt-l.png',
  'game/img/nt-s-dim.png',
  'game/img/nt-s.png',
  'game/img/sj-i.png',
  'game/img/sj-l.png',
  'game/img/sj-s-dim.png',
  'game/img/sj-s.png',
  'game/img/sp-i.png',
  'game/img/sp-l.png',
  'game/img/sp-s-dim.png',
  'game/img/sp-s.png',
  'game/img/w-i.png',
  'game/img/w-l.png',
  'game/img/w-s-dim.png',
  'game/img/w-s.png',
  'game/img/x-i.png',
  'game/img/x-l.png',
  'game/img/x-s-dim.png',
  'game/img/x-s.png',
  'game/install.js',
  'game/link.js',
  'game/mix.js',
  'game/privacy.html',
  'game/rules.js',
  'game/stairs.js',
  'game/store.js',
  'game/styles.css',
  'game/terms.html',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('hanpan-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // 로그인 서버로 가는 요청은 건드리지 않는다.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // 로그인하고 돌아온 주소(?code=…)는 보관하지 않도록 물음표 뒤를 뗀다.
  const key = url.origin + url.pathname;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.status === 200) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)));
    }
    return res;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
