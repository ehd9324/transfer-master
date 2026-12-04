/* 편입 집중어휘 7종 — 오프라인 캐시 */
const CACHE = 'vocab5-v10';
const BASE = self.location.pathname.replace(/[^/]*$/, '');
const ASSETS = ['./','./index.html','./konkuk.html','./cau.html','./khu.html','./sejong.html','./dongguk.html','./academy.html','./top5.html','./phrases.html','./grammar.html','./reading.html','./wrong-review.html','./wq-data.js','./manifest.json','./icon-192.png','./icon-512.png','./icon-180.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {})); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { const ks = await caches.keys(); await Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))); await self.clients.claim(); })()); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match('./index.html'))));
});
