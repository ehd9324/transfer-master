/* 숭실대 D-28 플랜 — 오프라인 서비스 워커
 * 앱 셸(index/style/app/manifest/아이콘)은 network-first: 새 배포가 바로 반영돼요.
 * 오프라인이면 캐시로 뜨고, 체크·점수 기록은 localStorage에 남아 있어요.
 */
var CACHE = 'ssuplan-v3';
var CORE = [
  'index.html', 'style.css', 'app.js', 'sw.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-180.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(CORE.map(function (f) {
        return fetch(new Request(f, { cache: 'reload' })).then(function (res) {
          if (res && res.ok) return c.put(f, res.clone());
        }).catch(function () {});
      }));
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

function isShell(req) {
  if (req.mode === 'navigate') return true;
  var p = '';
  try { p = new URL(req.url).pathname; } catch (e) { return false; }
  return /(\/|^)(index\.html|style\.css|app\.js|sw\.js|manifest\.webmanifest)$/.test(p);
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var same = true;
  try { same = new URL(req.url).origin === self.location.origin; } catch (err) { same = false; }
  if (!same) return;

  if (isShell(req)) {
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
