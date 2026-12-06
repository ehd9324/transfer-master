/* 편입 집중어휘 7종 — 오프라인 캐시 */
const CACHE = 'vocab5-v342';
const BASE = self.location.pathname.replace(/[^/]*$/, '');
const ASSETS = ['./','./index.html','./konkuk.html','./cau.html','./khu.html','./sejong.html','./dongguk.html','./academy.html','./top5.html','./phrases.html','./grammar.html','./reading.html','./wrong-review.html','./wq-data.js','./plan.html','./calendar.html','./pattern-deep.html','./warmup.html','./synonym-multi.html','./prefix-lab.html','./research-lab.html','./tense-lab.html','./scores.html','./exam-day.html','./cheatsheet.html','./logic-lab.html','./pace-lab.js','./ink-lab.js','./study-sync.js','./word-dict.js','./audio/focus-1.wav','./audio/focus-2.wav','./audio/focus-3.wav','./audio/focus-4.wav','./audio/focus-5.wav','./manifest.json','./icon-192.png','./icon-512.png','./icon-180.png'];
/* 대학 기출 12개(exams/)는 8.8MB라 미리 받지 않고, 처음 열 때 캐시에 담습니다(fetch 핸들러). */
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
