/* 단어 외우기 — 오프라인용 서비스 워커
 * 앱 셸(index/app/sw/manifest)은 network-first: 온라인이면 새 코드를 바로 받아요.
 * 단어 데이터(words.json, confusables.json, prefixes.json)와 아이콘은 cache-first: 오프라인에서도 바로 떠요.
 */
var CACHE = 'memapp-v12';
/* 앱 셸: 설치 때 반드시 캐시 (새 버전이 빨리 켜지도록 작은 파일만 기다려요) */
var CORE = [
  'index.html', 'app.js', 'sw.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'confusables.json', 'prefixes.json'
];
/* 단어 데이터: 설치를 붙잡지 않고 뒤에서 캐시해요. (앱이 켜질 때 어차피 받아서 캐시되요) */
var LAZY = ['words.json'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      var jobs = CORE.map(function (f) {
        return fetch(new Request(f, { cache: 'reload' })).then(function (res) {
          if (res && res.ok) return c.put(f, res.clone());
        }).catch(function () {});
      });
      return Promise.all(jobs).then(function () {
        LAZY.forEach(function (f) { c.add(new Request(f, { cache: 'reload' })).catch(function () {}); });
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isShell(request) {
  if (request.mode === 'navigate') return true;
  var p = '';
  try { p = new URL(request.url).pathname; } catch (e) { return false; }
  return /(\/|^)(index\.html|app\.js|sw\.js|manifest\.webmanifest)$/.test(p);
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var sameOrigin = true;
  try { sameOrigin = new URL(req.url).origin === self.location.origin; } catch (err) { sameOrigin = false; }
  if (!sameOrigin) return;

  if (isShell(req)) {
    /* network-first: HTTP 캐시도 건너뛰고 서버의 최신 파일을 받아요 (새 배포가 바로 반영) */
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match('index.html') || caches.match('./index.html');
        });
      })
    );
    return;
  }

  /* cache-first (단어 데이터·아이콘) */
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      });
    })
  );
});
