/* vocab-new 전용 서비스워커 — 루트 앱(/transfer-master/sw.js)과 스코프가 다르다.
   스코프: /transfer-master/vocab-new/  ·  변경 시 CACHE 버전만 올린다. */
'use strict';
var CACHE='vocab-new-v20';
var ASSETS=[
  './',
  './index.html',
  './manifest.webmanifest',
  './words-konkuk.json',
  './words-cau.json',
  './words-khu.json',
  './words-sejong.json',
  './words-dongguk.json',
  './words-academy.json',
  './words-top5.json',
  './words-extra.json',
  './words-ssu.json',
  './words-inha.json'
];
var SCOPE=new URL(self.registration.scope);

self.addEventListener('install',function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      /* 하나가 실패해도 나머지는 캐시한다 (addAll은 전체 실패) */
      return Promise.all(ASSETS.map(function(u){
        return c.add(new Request(u,{cache:'reload'})).catch(function(){});
      }));
    }).then(function(){return self.skipWaiting();})
  );
});

self.addEventListener('activate',function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        if(k!==CACHE&&k.indexOf('vocab-new-')===0)return caches.delete(k);
      }));
    }).then(function(){return self.clients.claim();})
  );
});

self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==SCOPE.origin)return;
  if(url.pathname.indexOf(SCOPE.pathname)!==0)return; /* 다른 앱 요청은 건드리지 않음 */

  if(req.mode==='navigate'){
    /* 화면은 네트워크 우선, 끊기면 캐시된 index.html */
    e.respondWith(
      fetch(req).then(function(r){
        var cp=r.clone();
        caches.open(CACHE).then(function(c){c.put('./index.html',cp);});
        return r;
      }).catch(function(){
        return caches.match('./index.html').then(function(h){return h||caches.match('./');});
      })
    );
    return;
  }

  /* 데이터·정적 파일은 캐시 우선 */
  e.respondWith(
    caches.match(req).then(function(hit){
      if(hit)return hit;
      return fetch(req).then(function(r){
        if(r&&r.ok){
          var cp=r.clone();
          caches.open(CACHE).then(function(c){c.put(req,cp);});
        }
        return r;
      }).catch(function(){
        /* 오프라인: 데이터 버전 쿼리가 달라도 같은 파일의 캐시를 쓴다 */
        return caches.match(req,{ignoreSearch:true});
      });
    })
  );
});
