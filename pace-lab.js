/* 루트 경로 폴백 — /<학교>/ 단독 배포본이 ../../pace-lab.js 로 이 파일을 찾습니다.
   실제 구현은 vocab-5/pace-lab.js 하나로 유지합니다. */
(function () {
  if (window.PaceLab || window.__paceShim) return;
  window.__paceShim = 1;
  var s = document.createElement('script');
  s.src = 'vocab-5/pace-lab.js';
  (document.head || document.documentElement).appendChild(s);
})();
