/* 편입영어 종합 진단 전용 서비스워커 — 네트워크 우선, 오프라인 폴백 */
const CACHE='diagnosis-v1';
const ASSETS=['./','./index.html'];
self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k.startsWith('diagnosis-')&&k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin) return;
  if(req.mode==='navigate'){
    e.respondWith((async()=>{
      try{
        const fresh=await fetch(req);
        const c=await caches.open(CACHE);
        c.put('./index.html',fresh.clone());
        return fresh;
      }catch(err){
        const c=await caches.open(CACHE);
        return (await c.match('./index.html'))||(await c.match('./'))||Response.error();
      }
    })());
  }
});
