/* ink-lab.js — 애플펜슬 필기 레이어 (경희대 앱에서 검증한 방식 그대로 이식)
 *
 *  · [data-ink] 요소(지문·문제 카드) 위에 투명 canvas 를 깔고 그 자리에 획을 긋습니다.
 *    canvas 는 문서 흐름 안에 absolute 로 붙으므로 스크롤해도 글자와 획이 함께 움직입니다(오차 0).
 *  · 기본은 펜슬 전용 — pointerType==='pen' 만 그립니다. 손가락은 스크롤·보기 그대로.
 *  · 툴바는 페이지 상단 sticky 헤더 안(#inkbar)에 들어가 스크롤해도 화면에 남습니다.
 *  · 획은 localStorage('inklab.<key>')에 저장 — 새로고침·재방문해도 남습니다.
 */
(function () {
  'use strict';
  if (window.InkLab) return;

  var SIZE = { s: { k: 0.62, label: '얇게' }, m: { k: 1, label: '보통' }, l: { k: 2.08, label: '굵게' } };
  var TOOLS = {
    pen: { k: 'pen', w: 2.4, er: false },
    red: { k: 'red', w: 2.4, er: false },
    hl: { k: 'hl', w: 16, er: false },
    er: { k: 'er', w: 24, er: true }
  };
  function palette() {
    var eye = document.documentElement.getAttribute('data-theme') === 'eye';
    return eye
      ? { pen: '#E9EEF6', red: '#FF7B72', hl: 'rgba(255,214,64,.30)' }
      : { pen: '#16181D', red: '#D63031', hl: 'rgba(255,214,64,.45)' };
  }
  function label(k) {
    var eye = document.documentElement.getAttribute('data-theme') === 'eye';
    if (k === 'pen') return eye ? '흰펜' : '검정펜';
    if (k === 'red') return '빨강펜';
    if (k === 'hl') return '형광펜';
    return '지우개';
  }

  var CSS = '' +
    '[data-ink],[data-ink-auto]{position:relative}' +
    '.inkcv{position:absolute;left:0;top:0;pointer-events:none;z-index:3;border-radius:14px;' +
    'max-width:100%;touch-action:pan-y}' +
    /* 필기 켜짐: 펜슬 전용일 땐 세로 스크롤 허용(pan-y), 손으로도 그리기일 땐 스크롤을 막고 획만 */
    'body.ink-on [data-ink],body.ink-on [data-ink-auto]{touch-action:pan-y}' +
    'body.ink-touch-on [data-ink],body.ink-touch-on [data-ink-auto]{touch-action:none}' +
    '#inkbar{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;' +
    'padding:4px 2px 7px;margin:0;max-width:100%}' +
    '#inkbar::-webkit-scrollbar{display:none}' +
    '#inkbar .ib{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;height:29px;padding:0 10px;' +
    'border:1px solid var(--line,#E9EEF4);background:var(--card,#fff);color:var(--muted,#6B7A8C);' +
    'border-radius:99px;font-family:inherit;font-size:11.5px;font-weight:800;letter-spacing:-.2px;cursor:pointer;' +
    '-webkit-user-select:none;user-select:none;white-space:nowrap}' +
    '#inkbar .ib[aria-pressed="true"]{background:var(--dark,#191F28);border-color:var(--dark,#191F28);color:var(--bg,#FAFBFC)}' +
    'html[data-theme="eye"] #inkbar .ib[aria-pressed="true"]{color:#12171A}' +
    '#inkbar .ib.on{background:var(--accent-l,#EAF1FA);border-color:var(--accent,#0B4EA2);color:var(--accent,#0B4EA2)}' +
    '#inkbar .ib.tools{display:none}' +
    '#inkbar.active .ib.tools{display:inline-flex}' +
    '#inkbar .ib .dot{width:9px;height:9px;border-radius:99px;display:inline-block;border:1px solid rgba(0,0,0,.12)}' +
    '#inkbar .ib .dot.pen{background:#16181D}html[data-theme="eye"] #inkbar .ib .dot.pen{background:#E9EEF6}' +
    '#inkbar .ib .dot.red{background:#D63031}' +
    '#inkbar .ib .dot.hl{background:#F7D34E}' +
    '#inkbar .inkhint{flex:0 0 auto;font-size:11px;color:var(--faint,#96A3B2);font-weight:700;padding-left:2px}' +
    '#inkbar.active .inkhint{display:none}';

  var S = { key: 'page', on: false, tool: 'pen', size: 'm', touch: false, strokes: {}, cur: null, bar: null, seen: {} };
  var saveT = null;

  function load(key) {
    S.key = key || 'page';
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem('inklab.' + S.key) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.on = !!raw.on; S.tool = raw.tool || 'pen'; S.touch = !!raw.touch; S.size = raw.size || 'm';
      if (raw.strokes && typeof raw.strokes === 'object') S.strokes = raw.strokes;
    }
  }
  function persist(keepStrokes) {
    var meta = { on: S.on, tool: S.tool, touch: S.touch, size: S.size };
    if (keepStrokes === false) { meta.strokes = {}; }
    else { meta.strokes = S.strokes; }
    try { localStorage.setItem('inklab.' + S.key, JSON.stringify(meta)); }
    catch (e) {
      try { S.strokes = {}; localStorage.setItem('inklab.' + S.key, JSON.stringify(meta)); } catch (e2) { }
    }
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () { persist(true); }, 400);
  }
  function width(t) {
    var k = (SIZE[S.size] || SIZE.m).k;
    return Math.max(1, Math.round(t.w * k * 10) / 10);
  }
  function colorOf(s) {
    if (s.er) return 'rgba(0,0,0,1)';
    var p = palette();
    if (s.k) return p[s.k] || p.pen;
    return s.c || p.pen;
  }
  function hosts() {
    return [].slice.call(document.querySelectorAll('[data-ink],[data-ink-auto]')).filter(function (el) {
      return el.getClientRects().length > 0;
    });
  }
  /* 내용이 매번 새로 그려지는 페이지(독해·문법)는 data-ink-auto 로 표시하면
     내용 텍스트의 해시를 키로 삼아 같은 화면에 돌아왔을 때 획이 그대로 살아난다. */
  function hash(txt) {
    var h = 5381, i;
    for (i = 0; i < txt.length; i++) h = ((h << 5) + h + txt.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function ensureKey(el) {
    if (el.getAttribute('data-ink')) return;
    if (!el.hasAttribute('data-ink-auto')) return;
    var t = (el.innerText || '').replace(/\s+/g, ' ').slice(0, 400);
    el.setAttribute('data-ink', S.key + ':auto' + hash(t));
  }
  function list(el) {
    var k = el.getAttribute('data-ink');
    return S.strokes[k] || (S.strokes[k] = []);
  }
  function path(ctx, s) {
    if (!s.pts || !s.pts.length) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = s.er ? 'destination-out' : 'source-over';
    ctx.strokeStyle = colorOf(s); ctx.fillStyle = colorOf(s); ctx.lineWidth = s.w;
    if (s.pts.length === 1) {
      ctx.beginPath(); ctx.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, 6.2832); ctx.fill();
    } else if (s.pts.length === 2) {
      ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]); ctx.lineTo(s.pts[1][0], s.pts[1][1]); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]);
      var i;
      for (i = 1; i < s.pts.length - 1; i++) {
        var mx = (s.pts[i][0] + s.pts[i + 1][0]) * 0.5;
        var my = (s.pts[i][1] + s.pts[i + 1][1]) * 0.5;
        ctx.quadraticCurveTo(s.pts[i][0], s.pts[i][1], mx, my);
      }
      ctx.lineTo(s.pts[i][0], s.pts[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  function seg(ctx, s, a, b, c) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = s.er ? 'destination-out' : 'source-over';
    ctx.strokeStyle = colorOf(s); ctx.lineWidth = s.w;
    ctx.beginPath();
    if (c) {
      var m1x = (a[0] + b[0]) * 0.5, m1y = (a[1] + b[1]) * 0.5;
      var m2x = (b[0] + c[0]) * 0.5, m2y = (b[1] + c[1]) * 0.5;
      ctx.moveTo(m1x, m1y);
      ctx.quadraticCurveTo(b[0], b[1], m2x, m2y);
    } else {
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    ctx.restore();
  }
  function repaint(el) {
    var cv = el.querySelector('canvas.inkcv'); if (!cv) return;
    var ctx = cv.getContext('2d'), dpr = cv._dpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    list(el).forEach(function (s) { path(ctx, s); });
  }
  function canvas(el) {
    var cv = el.querySelector('canvas.inkcv');
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'inkcv'; el.appendChild(cv); }
    var w = Math.max(1, el.clientWidth), dpr = Math.min(2, window.devicePixelRatio || 1);
    var keep = cv.style.height; cv.style.height = '0px';
    var h = Math.max(1, el.scrollHeight);
    cv.style.height = keep;
    if (cv._w !== w || cv._h !== h || cv._dpr !== dpr) {
      cv._w = w; cv._h = h; cv._dpr = dpr;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      repaint(el);
    }
    return cv;
  }
  function bind(el) {
    if (el.__inked) return; el.__inked = true;
    if (S.on) canvas(el);
    function getCtx(cv) {
      try { return cv.getContext('2d', { desynchronized: true }) || cv.getContext('2d'); }
      catch (e) { return cv.getContext('2d'); }
    }
    function begin(el, ev, x, y) {
      el.__pen = true;
      /* v3.3.6 — 획을 그린 뒤 브라우저가 보내는 click 이 카드 뒤집기·버튼 동작을 실행하지 않게 */
      window.__inkSkipClick = Date.now() + 500;
      var cv = canvas(el), ctx = getCtx(cv);
      ctx.setTransform(cv._dpr, 0, 0, cv._dpr, 0, 0);
      var r = cv.getBoundingClientRect(), t = TOOLS[S.tool] || TOOLS.pen;
      var s = { k: t.k, w: width(t), er: t.er, pts: [[x - r.left, y - r.top]] };
      list(el).push(s);
      S.cur = {
        s: s, ctx: ctx, id: ev.pointerId, el: el,
        rectLeft: r.left, rectTop: r.top, sx: window.scrollX, sy: window.scrollY
      };
      path(ctx, s);
      try { el.setPointerCapture(ev.pointerId); } catch (e) { }
      return cv;
    }
    el.addEventListener('pointerdown', function (ev) {
      if (!S.on) return;
      var ty = ev.pointerType || '';
      var drawable = ty === 'pen' || (S.touch && (ty === 'touch' || ty === 'mouse'));
      if (!drawable) return;                       /* 손가락 → 스크롤·탭 그대로 */
      /* 손가락으로 그리기 모드에서 버튼 위에서 시작하면 '탭인지 드래그인지' 먼저 본다.
         탭이면 클릭이 그대로 살고, 6px 넘게 움직이면 그때 획을 시작한다. */
      var onControl = ty !== 'pen' && ev.target && ev.target.closest &&
        ev.target.closest('button,a,input,textarea,select,label');
      if (onControl) {
        S.pending = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, el: el };
        return;
      }
      ev.preventDefault();
      begin(el, ev, ev.clientX, ev.clientY);
    }, { passive: false });
    el.addEventListener('pointermove', function (ev) {
      if (S.pending && S.pending.id === ev.pointerId && S.pending.el === el) {
        var dx = ev.clientX - S.pending.x, dy = ev.clientY - S.pending.y;
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        var pd = S.pending; S.pending = null;
        if (ev.cancelable) ev.preventDefault();
        begin(el, ev, pd.x, pd.y);
        var p0 = [ev.clientX - S.cur.rectLeft, ev.clientY - S.cur.rectTop];
        S.cur.s.pts.push(p0); seg(S.cur.ctx, S.cur.s, S.cur.s.pts[0], p0);
        return;
      }
      if (!S.cur || S.cur.id !== ev.pointerId) return;
      var cur = S.cur, s = cur.s;
      var ox = cur.rectLeft - (window.scrollX - cur.sx);
      var oy = cur.rectTop - (window.scrollY - cur.sy);
      var evs = (ev.getCoalescedEvents && ev.getCoalescedEvents()) || [ev];
      if (!evs.length) evs = [ev];
      for (var k = 0; k < evs.length; k++) {
        var e = evs[k];
        var p = [e.clientX - ox, e.clientY - oy];
        var len = s.pts.length, last = s.pts[len - 1];
        if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.7) continue;
        s.pts.push(p);
        if (len === 1) seg(cur.ctx, s, last, p);
        else seg(cur.ctx, s, s.pts[len - 2], last, p);
      }
      if (ev.cancelable) ev.preventDefault();
    }, { passive: false });
    var saveTimer = 0;
    function end(ev) {
      if (S.pending && (!ev || S.pending.id === ev.pointerId)) S.pending = null;
      if (S.cur && (!ev || S.cur.id === ev.pointerId)) {
        var s = S.cur.s, len = s.pts.length;
        if (len >= 3) {
          var mx = (s.pts[len - 2][0] + s.pts[len - 1][0]) * 0.5;
          var my = (s.pts[len - 2][1] + s.pts[len - 1][1]) * 0.5;
          seg(S.cur.ctx, s, [mx, my], s.pts[len - 1]);
        }
        S.cur = null; el.__pen = false;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 0);
      }
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
    el.addEventListener('touchstart', function (ev) {
      if (el.__pen && ev.cancelable) ev.preventDefault();
    }, { passive: false });
    el.addEventListener('contextmenu', function (ev) { if (S.on) ev.preventDefault(); });
  }
  function targets() { return hosts(); }
  function syncBar() {
    var bar = S.bar; if (!bar) return;
    bar.classList.toggle('active', S.on);    var tg = bar.querySelector('[data-t="toggle"]');
    if (tg) tg.setAttribute('aria-pressed', S.on ? 'true' : 'false');
    [].slice.call(bar.querySelectorAll('[data-tool]')).forEach(function (b) {
      var k = b.getAttribute('data-tool');
      b.setAttribute('aria-pressed', (S.tool === k) ? 'true' : 'false');
      var nm = b.querySelector('.lab');
      if (nm) nm.textContent = label(k);
    });
    [].slice.call(bar.querySelectorAll('[data-size]')).forEach(function (b) {
      b.setAttribute('aria-pressed', S.size === b.getAttribute('data-size') ? 'true' : 'false');
    });
    var tb = bar.querySelector('[data-t="touch"]');
    if (tb) tb.setAttribute('aria-pressed', S.touch ? 'true' : 'false');
  }
  function renderBar(slot) {
    if (S.bar) return S.bar;
    /* 페이지에 이미 <div id="inkbar"> 슬롯이 있으면 그것을 그대로 툴바로 쓴다
       (새로 만들면 id 가 중복되고, 검사·접근성 도구가 첫 요소만 잡는다) */
    var bar;
    if (slot && slot.id === 'inkbar') {
      bar = slot;
      bar.innerHTML = '';
    } else {
      bar = document.createElement('div');
      bar.id = 'inkbar';
    }
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '애플펜슬 필기');
    bar.innerHTML =
      '<button class="ib" data-t="toggle" aria-pressed="false">✏️ 필기</button>' +
      '<button class="ib tools" data-tool="pen" aria-pressed="true"><i class="dot pen"></i><span class="lab">검정펜</span></button>' +
      '<button class="ib tools" data-tool="red" aria-pressed="false"><i class="dot red"></i><span class="lab">빨강펜</span></button>' +
      '<button class="ib tools" data-tool="hl" aria-pressed="false"><i class="dot hl"></i><span class="lab">형광펜</span></button>' +
      '<button class="ib tools" data-tool="er" aria-pressed="false">지우개</button>' +
      '<button class="ib tools" data-size="s" aria-pressed="false">얇게</button>' +
      '<button class="ib tools" data-size="m" aria-pressed="true">보통</button>' +
      '<button class="ib tools" data-size="l" aria-pressed="false">굵게</button>' +
      '<button class="ib tools" data-t="touch" aria-pressed="false">손으로도 그리기</button>' +
      '<button class="ib tools" data-t="clear">모두 지우기</button>' +
      '<span class="inkhint">펜슬로 바로 그어집니다 · 손가락은 스크롤</span>';
    bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-t],[data-tool],[data-size]'); if (!b) return;
      var t = b.getAttribute('data-t');
      if (t === 'toggle') { S.on = !S.on; persist(true); if (S.on) canvasAll(); else b.blur(); syncBar(); syncBody(); return; }
      if (t === 'touch') { S.touch = !S.touch; persist(true); syncBar(); syncBody(); return; }
      if (t === 'clear') {
        targets().forEach(function (el) { S.strokes[el.getAttribute('data-ink')] = []; repaint(el); });
        persist(true); return;
      }
      if (b.hasAttribute('data-tool')) { S.tool = b.getAttribute('data-tool'); persist(true); syncBar(); return; }
      if (b.hasAttribute('data-size')) { S.size = b.getAttribute('data-size'); persist(true); syncBar(); return; }
    });
    if (bar !== slot) slot.appendChild(bar);
    S.bar = bar;
    syncBar();
    return bar;
  }
  function canvasAll() { targets().forEach(function (el) { canvas(el); }); }

  /* 페이지 본문에 필기 상태 클래스를 걸어 touch-action 을 실제로 바꿉니다.
     (스타일시트만으로는 iOS 사파리에서 손가락 드래그가 스크롤로 먹혀 획이 끊깁니다) */
  function syncBody() {
    var b = document.body; if (!b) return;
    b.classList.toggle('ink-on', !!S.on);
    b.classList.toggle('ink-touch-on', !!(S.on && S.touch));
  }

  function rescan() {
    targets().forEach(function (el) {
      ensureKey(el);
      bind(el);
      if (S.on) { canvas(el); repaint(el); }
    });
    syncBar();
    syncBody();
  }

  var MO = null;
  window.InkLab = {
    init: function (opt) {
      opt = opt || {};
      load(opt.key || document.body.getAttribute('data-ink-key') || 'page');
      var st = document.createElement('style'); st.id = 'inklab-css'; st.textContent = CSS;
      document.head.appendChild(st);
      var slot = document.querySelector(opt.slot || '#inkbar');
      if (slot) renderBar(slot);
      rescan();
      /* 내용이 다시 그려지면(문제 전환 등) 새 카드에 자동으로 다시 붙입니다 */
      if (window.MutationObserver && !MO) {
        var t = null;
        MO = new MutationObserver(function () { clearTimeout(t); t = setTimeout(rescan, 60); });
        MO.observe(document.body, { childList: true, subtree: true });
      }
      window.addEventListener('resize', function () {
        clearTimeout(window.__inkrz); window.__inkrz = setTimeout(function () { if (S.on) canvasAll(); }, 180);
      });
      /* 테마가 바뀌면 획 색을 다시 칠합니다(다크에서 검정 획이 묻히지 않게) */
      var mt = new MutationObserver(function () { if (S.on) targets().forEach(repaint); syncBar(); });
      mt.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      return S;
    },
    rescan: rescan,
    clear: function () {
      targets().forEach(function (el) { S.strokes[el.getAttribute('data-ink')] = []; repaint(el); });
      persist(true);
    },
    state: S
  };
})();
