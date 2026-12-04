/* pace-lab.js — 지문 페이스 타이머 (v3.2)
 *
 *  · 독해 한 지문을 3분 30초 안에 끊는 연습용. 전체 시험 타이머(60~90분)와 별개다.
 *  · 3:30 이 되면 색이 바뀌고 짧게 진동할 뿐, 무슨 일이 있어도 강제로 멈추지 않는다.
 *  · 켜고 끄는 설정은 'pace_cfg_v1' 에 남아 독해 페이지와 기출 앱이 함께 쓴다.
 *
 *  PaceLab.mountReading()  — 독해 지문 해부(reading.html): 헤더 아래 가로 바, 지문이 바뀌면 자동 리셋
 *  PaceLab.mountExam()     — 번들 기출 앱(exams/*): 오른쪽 아래 작은 알약, 눌러서 시작·리셋
 */
(function () {
  'use strict';
  if (window.PaceLab) return;

  var KEY = 'pace_cfg_v1';
  var DEFAULT = { on: true, secs: 210 };
  var CFG = { on: true, secs: 210 };
  try {
    var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      CFG.on = raw.on !== false;
      CFG.secs = (typeof raw.secs === 'number' && raw.secs >= 60 && raw.secs <= 600) ? raw.secs : 210;
    }
  } catch (e) { }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(CFG)); } catch (e) { } }

  var ST = { start: 0, timer: null, over: false, last: 0 };
  function mmss(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function elapsed() { return ST.start ? (Date.now() - ST.start) / 1000 : 0; }
  function buzz(pat) { try { if (navigator.vibrate) navigator.vibrate(pat); } catch (e) { } }

  var CSS = '' +
    '#pacebar{display:flex;align-items:center;gap:8px;padding:5px 2px 8px;margin:0}' +
    '#pacebar .pb-tgl{flex:0 0 auto;height:26px;padding:0 9px;border-radius:99px;border:1px solid var(--line,#E9EEF4);' +
    'background:var(--card,#fff);color:var(--muted,#6B7A8C);font-family:inherit;font-size:11px;font-weight:800;cursor:pointer;letter-spacing:-.2px}' +
    '#pacebar .pb-tgl.on{background:var(--accent-l,#EAF1FA);border-color:transparent;color:var(--accent,#0B4EA2)}' +
    '#pacebar .pb-t{flex:0 0 auto;font-size:12.5px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--ink2,#33445A);min-width:42px}' +
    '#pacebar .pb-bar{flex:1 1 auto;height:5px;border-radius:99px;background:var(--line2,#F1F5F9);overflow:hidden}' +
    '#pacebar .pb-bar i{display:block;height:100%;width:0;border-radius:99px;background:var(--accent,#0B4EA2);transition:width .25s linear}' +
    '#pacebar .pb-x{flex:0 0 auto;width:26px;height:26px;border-radius:8px;border:1px solid var(--line,#E9EEF4);background:var(--card,#fff);' +
    'color:var(--muted,#6B7A8C);font-size:12px;cursor:pointer;line-height:1}' +
    '#pacebar.over .pb-t{color:var(--gold,#8A6A16)}' +
    '#pacebar.over .pb-bar i{background:var(--gold,#8A6A16)}' +
    '#pacebar.late .pb-t{color:var(--bad,#A93326)}' +
    '#pacebar.late .pb-bar i{background:var(--bad,#A93326)}' +
    '#pacebar.off .pb-t,#pacebar.off .pb-bar,#pacebar.off .pb-x{display:none}' +
    '#pacepill{position:fixed;right:10px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:45;display:none;' +
    'align-items:center;gap:5px;height:34px;padding:0 11px;border-radius:99px;border:1px solid rgba(0,0,0,.08);' +
    'background:rgba(255,255,255,.94);color:#33445A;font-family:inherit;font-size:12px;font-weight:800;' +
    'box-shadow:0 2px 10px rgba(16,24,40,.14);cursor:pointer;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
    'font-variant-numeric:tabular-nums;letter-spacing:-.2px}' +
    '#pacepill i{font-style:normal;opacity:.6;font-weight:700}' +
    '#pacepill.run{color:#0B4EA2}' +
    '#pacepill.over{background:#FBF3DC;border-color:#E9C46A;color:#8A6A16;animation:pbpulse 1.2s ease-in-out 2}' +
    '#pacepill.late{background:#FBEDEA;border-color:#E9B4AC;color:#A93326}' +
    'html[data-theme="eye"] #pacepill{background:rgba(24,31,35,.95);color:#CBD6E1;border-color:#2A343A}' +
    'html[data-theme="eye"] #pacepill.over{background:#2A2416;border-color:#6B5A25;color:#E9C46A}' +
    '@keyframes pbpulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}';

  function addCSS() {
    if (document.getElementById('pacelab-css')) return;
    var st = document.createElement('style');
    st.id = 'pacelab-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ── 공통 시계 ── */
  var listeners = [];
  function paint() {
    var el = elapsed(), secs = CFG.secs;
    var over = el >= secs, late = el >= secs + 90;
    if ((over || late) && !ST.over) { ST.over = true; buzz(over && !late ? [50, 40, 50] : [80, 50, 80]); }
    if (!over) ST.over = false;
    listeners.forEach(function (f) { f(el, secs, over, late); });
  }
  function start() {
    ST.start = Date.now(); ST.over = false;
    clearInterval(ST.timer);
    ST.timer = setInterval(paint, 250);
    paint();
  }
  function stop() {
    clearInterval(ST.timer); ST.timer = null; ST.start = 0; ST.over = false;
    listeners.forEach(function (f) { f(0, CFG.secs, false, false); });
  }
  function toggle(on) {
    CFG.on = on; save();
    if (!on) stop();
    document.dispatchEvent(new CustomEvent('pace-cfg'));
  }

  /* ── 독해 페이지: 가로 바 ── */
  function mountReading() {
    addCSS();
    var host = document.querySelector('.top .wrap') || document.querySelector('.top') || document.body;
    var bar = document.createElement('div');
    bar.id = 'pacebar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '지문 페이스 타이머');
    bar.innerHTML =
      '<button class="pb-tgl on" data-pace="toggle" aria-pressed="true">⏱ 지문 3:30</button>' +
      '<span class="pb-t">0:00</span>' +
      '<span class="pb-bar"><i></i></span>' +
      '<button class="pb-x" data-pace="reset" aria-label="페이스 다시 시작">↺</button>';
    host.appendChild(bar);
    var tgl = bar.querySelector('.pb-tgl'), tm = bar.querySelector('.pb-t'), fill = bar.querySelector('.pb-bar i');

    listeners.push(function (el, secs, over, late) {
      tm.textContent = mmss(el);
      fill.style.width = Math.min(100, el / secs * 100) + '%';
      bar.classList.toggle('over', over && !late);
      bar.classList.toggle('late', late);
    });
    function paintCfg() {
      tgl.classList.toggle('on', CFG.on);
      tgl.setAttribute('aria-pressed', CFG.on ? 'true' : 'false');
      tgl.textContent = CFG.on ? '⏱ 지문 3:30' : '⏱ 페이스 꺼짐';
      bar.classList.toggle('off', !CFG.on);
    }
    paintCfg();
    document.addEventListener('pace-cfg', paintCfg);

    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pace]');
      if (!b) return;
      if (b.getAttribute('data-pace') === 'toggle') { toggle(!CFG.on); paintCfg(); if (CFG.on && hasPassage()) start(); }
      else { if (CFG.on && hasPassage()) start(); }
    });

    /* 지문이 바뀌면 자동 리셋 — #main 이 다시 그려질 때 #hcount('지문 3 / 32')로 판별 */
    var cur = '';
    function hasPassage() { return !!document.querySelector('#main .card.passage'); }
    function sync() {
      var cnt = document.querySelector('#hcount');
      var id = (hasPassage() && cnt) ? cnt.textContent.trim() : '';
      if (id === cur) return;
      cur = id;
      if (!id) { stop(); return; }
      if (CFG.on) start(); else stop();
    }
    var root = document.getElementById('main') || document.body;
    if (window.MutationObserver) new MutationObserver(function () { setTimeout(sync, 30); })
      .observe(root, { childList: true, subtree: true });
    sync();
  }

  /* ── 기출 앱: 작은 알약 ── */
  function mountExam() {
    if (document.getElementById('pacepill')) return;
    addCSS();
    var pill = document.createElement('button');
    pill.id = 'pacepill';
    pill.type = 'button';
    pill.setAttribute('aria-label', '지문 페이스 타이머');
    pill.innerHTML = '<b>⏱</b><i>3:30</i>';
    document.body.appendChild(pill);
    var b = pill.querySelector('b'), i = pill.querySelector('i');
    var running = false;

    function paintPill() {
      pill.style.display = CFG.on ? 'inline-flex' : 'none';
      i.textContent = running ? mmss(elapsed()) : mmss(CFG.secs);
    }
    listeners.push(function (el, secs, over, late) {
      i.textContent = running ? mmss(el) : mmss(secs);
      pill.classList.toggle('run', running && !over);
      pill.classList.toggle('over', running && over && !late);
      pill.classList.toggle('late', running && late);
    });
    pill.addEventListener('click', function () {
      if (!CFG.on) { CFG.on = true; save(); }
      if (!running) { running = true; start(); }
      else { start(); }
      paintPill(); buzz(20);
    });
    document.addEventListener('pace-cfg', function () { if (!CFG.on) { running = false; stop(); } paintPill(); });
    paintPill();
    paint();
  }

  window.PaceLab = {
    cfg: CFG,
    on: function (v) { toggle(v); },
    reset: start,
    stop: stop,
    mountReading: mountReading,
    mountExam: mountExam,
    status: function () { return { on: CFG.on, secs: CFG.secs, elapsed: elapsed(), running: !!ST.start }; }
  };
})();
