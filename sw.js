// 인터넷이 끊겨도 게임이 열리게 한다. 늘 새 파일을 먼저 받고, 못 받을 때만 보관한 파일을 쓴다.
// game/에 파일을 더하거나 빼면 FILES도 고친다. (npm test가 확인한다)
const CACHE = 'hanpan-5';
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
  'game/img/nf-i.png',
  'game/img/nf-l.png',
  'game/img/nf-s-dim.png',
  'game/img/nf-s.png',
  'game/img/nt-i.png',
  'game/img/nt-l.png',
  'game/img/nt-s-dim.png',
  'game/img/nt-s.png',
  'game/img/place/baekdu.png',
  'game/img/place/cheomseongdae.png',
  'game/img/place/dolmen.png',
  'game/img/place/fortress.png',
  'game/img/place/library.png',
  'game/img/place/market.png',
  'game/img/place/port.png',
  'game/img/place/tram.png',
  'game/img/place/turtleship.png',
  'game/img/sj-i.png',
  'game/img/sj-l.png',
  'game/img/sj-s-dim.png',
  'game/img/sj-s.png',
  'game/img/sp-i.png',
  'game/img/sp-l.png',
  'game/img/sp-s-dim.png',
  'game/img/sp-s.png',
  'game/img/wear/hat-fedora.png',
  'game/img/wear/hat-gat.png',
  'game/img/wear/hat-ikseon.png',
  'game/img/wear/hat-nambawi.png',
  'game/img/wear/hat-tugu.png',
  'game/img/wear/item-bow.png',
  'game/img/wear/item-brush.png',
  'game/img/wear/item-glasses.png',
  'game/img/wear/item-lantern.png',
  'game/img/wear/item-scroll.png',
  'game/img/wear/m-body-armor.png',
  'game/img/wear/m-body-coat.png',
  'game/img/wear/m-body-dopo.png',
  'game/img/wear/m-body-gwanbok.png',
  'game/img/wear/m-body-hoodie.png',
  'game/img/wear/m-head-curly.png',
  'game/img/wear/m-head-long.png',
  'game/img/wear/m-head-sangtu.png',
  'game/img/wear/m-head-short.png',
  'game/img/wear/m-neck-curly.png',
  'game/img/wear/m-neck-long.png',
  'game/img/wear/m-neck-sangtu.png',
  'game/img/wear/m-neck-short.png',
  'game/img/wear/m-skin-armor.png',
  'game/img/wear/m-skin-coat.png',
  'game/img/wear/m-skin-dopo.png',
  'game/img/wear/m-skin-gwanbok.png',
  'game/img/wear/m-skin-hoodie.png',
  'game/img/wear/m-string-curly.png',
  'game/img/wear/m-string-long.png',
  'game/img/wear/m-string-sangtu.png',
  'game/img/wear/m-string-short.png',
  'game/img/wear/w-body-armor.png',
  'game/img/wear/w-body-dangui.png',
  'game/img/wear/w-body-hanbok.png',
  'game/img/wear/w-body-hoodie.png',
  'game/img/wear/w-body-jeogori.png',
  'game/img/wear/w-head-bob.png',
  'game/img/wear/w-head-braid.png',
  'game/img/wear/w-head-jjok.png',
  'game/img/wear/w-head-long.png',
  'game/img/wear/w-neck-bob.png',
  'game/img/wear/w-neck-braid.png',
  'game/img/wear/w-neck-jjok.png',
  'game/img/wear/w-neck-long.png',
  'game/img/wear/w-skin-armor.png',
  'game/img/wear/w-skin-dangui.png',
  'game/img/wear/w-skin-hanbok.png',
  'game/img/wear/w-skin-hoodie.png',
  'game/img/wear/w-skin-jeogori.png',
  'game/img/wear/w-string-bob.png',
  'game/img/wear/w-string-braid.png',
  'game/img/wear/w-string-jjok.png',
  'game/img/wear/w-string-long.png',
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
  'game/wear.js',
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
