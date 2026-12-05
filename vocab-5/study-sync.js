/* study-sync.js — 아이패드 ↔ 폰 학습 기록 복사·동기화 (v3.3)
 *
 *  · localStorage 의 학습 키만 골라 UTF-8 안전 압축 Base64 한 줄 코드로 내보낸다.
 *      V5Z1.<base64>  = deflate-raw 압축 (CompressionStream 지원 브라우저)
 *      V5R1.<base64>  = 압축 없이 UTF-8 base64 (구형 브라우저 폴백)
 *  · 불러오기는 '병합'(기본, 학습 기록을 잃지 않음)과 '덮어쓰기'를 고를 수 있다.
 *  · 잘못된 코드는 아무것도 건드리지 않고 안내만 띄운다.
 */
(function () {
  'use strict';
  if (window.StudySync) return;

  var DECKS = ['konkuk_vocab_v1', 'cau_vocab_v1', 'khu_vocab_v1', 'sejong_vocab_v1',
    'dongguk_vocab_v1', 'academy_vocab_v1', 'top5_vocab_v1'];
  var EXACT = DECKS.concat([
    'gm_v1', 'reading_progress_v1', 'tense_lab_v1', 'pfx_log_v1', 'pd_progress_v1',
    'syn_multi_v1', 'phrases_v2', 'warmup_state_v1', 'examday_v1', 'examday_tab_v1',
    'plan_checks_v1', 'plan_mode', 'apply_done_v1', 'score_manual_v1', 'univ_dx_v1',
    'logic_wrong_v1', 'logic_stats_v1', 'hongik_prep_v1', 'inklab.cheatsheet',
    'inklab.warmup', 'inklab.reading', 'inklab.grammar', 'inklab.pattern', 'inklab.tense',
    'inklab.syn', 'inklab.prefix', 'inklab.logic', 'inklab.wrong', 'inklab.konkuk',
    'inklab.cau', 'inklab.khu', 'inklab.sejong', 'inklab.dongguk', 'inklab.academy',
    'inklab.top5', 'inklab.phrases'
  ]);
  var EXAMPREFIX = 'pkl.';

  function wanted(k) {
    if (!k) return false;
    if (EXACT.indexOf(k) >= 0) return true;
    if (k.indexOf(EXAMPREFIX) === 0 && /^pkl\.[a-z]+\.v1$/.test(k)) return true;
    return false;
  }

  function collect() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!wanted(k)) continue;
        var v = localStorage.getItem(k);
        if (v != null) out[k] = v;
      }
    } catch (e) { }
    return out;
  }

  /* ── base64 ─────────────────────────────────────────── */
  function b64(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(s);
  }
  function unb64(str) {
    var s = atob(str), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function enc(str) { return new TextEncoder().encode(str); }
  function dec(bytes) { return new TextDecoder().decode(bytes); }

  async function pack(obj) {
    var json = JSON.stringify(obj);
    if (window.CompressionStream && window.Response) {
      try {
        var stream = new Blob([enc(json)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        var buf = await new Response(stream).arrayBuffer();
        return 'V5Z1.' + b64(new Uint8Array(buf));
      } catch (e) { }
    }
    return 'V5R1.' + b64(enc(json));
  }

  async function unpack(code) {
    code = String(code || '').replace(/\s+/g, '');
    if (!code) throw new Error('빈 코드');
    var m = /^V5([ZR])1\.([A-Za-z0-9+/=]+)$/.exec(code);
    if (!m) throw new Error('형식이 아닙니다');
    var bytes = unb64(m[2]);
    var json;
    if (m[1] === 'Z') {
      if (!window.DecompressionStream) throw new Error('이 브라우저는 압축 해제를 지원하지 않습니다');
      var st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      json = dec(new Uint8Array(await new Response(st).arrayBuffer()));
    } else {
      json = dec(bytes);
    }
    var obj = JSON.parse(json);
    if (!obj || typeof obj !== 'object' || !obj.keys || typeof obj.keys !== 'object') throw new Error('내용이 비어 있습니다');
    return obj;
  }

  /* ── 병합 ───────────────────────────────────────────── */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

  function mergeDeck(a, b) {
    var out = isObj(a) ? JSON.parse(JSON.stringify(a)) : {};
    if (!isObj(b)) return out;
    ['status', 'star', 'seen'].forEach(function (f) {
      if (isObj(b[f])) {
        if (!isObj(out[f])) out[f] = {};
        Object.keys(b[f]).forEach(function (k) {
          if (f === 'status') {
            // '모름'이 하나라도 있으면 남긴다(복습 대상 보존)
            if (out[f][k] === 'unsure' || b[f][k] === 'unsure') out[f][k] = 'unsure';
            else if (!out[f][k]) out[f][k] = b[f][k];
          } else if (f === 'star') {
            out[f][k] = !!(out[f][k] || b[f][k]);
          } else {
            out[f][k] = Math.max(Number(out[f][k]) || 0, Number(b[f][k]) || 0);
          }
        });
      }
    });
    if (isObj(b.brain)) {
      if (!isObj(out.brain)) out.brain = {};
      if (isObj(b.brain.cards)) {
        if (!isObj(out.brain.cards)) out.brain.cards = {};
        Object.keys(b.brain.cards).forEach(function (k) {
          var x = out.brain.cards[k], y = b.brain.cards[k];
          if (!isObj(x)) { out.brain.cards[k] = y; return; }
          if (!isObj(y)) return;
          var repX = Number(x.reps) || 0, repY = Number(y.reps) || 0;
          var lastX = Number(x.last) || 0, lastY = Number(y.last) || 0;
          if (repY > repX || (repY === repX && lastY > lastX)) out.brain.cards[k] = y;
        });
      }
    }
    Object.keys(b).forEach(function (k) {
      if (k === 'status' || k === 'star' || k === 'seen' || k === 'brain') return;
      if (!(k in out)) out[k] = b[k];
    });
    return out;
  }

  function mergeExam(a, b) {
    var out = isObj(a) ? JSON.parse(JSON.stringify(a)) : {};
    if (!isObj(b)) return out;
    var ea = isObj(out.exams) ? out.exams : (out.exam ? { '1': out.exam } : {});
    var eb = isObj(b.exams) ? b.exams : (b.exam ? { '1': b.exam } : {});
    Object.keys(eb).forEach(function (no) {
      var x = ea[no], y = eb[no];
      if (!isObj(x)) { ea[no] = y; return; }
      if (!isObj(y)) return;
      var tx = Number(x.submittedAt) || 0, ty = Number(y.submittedAt) || 0;
      if (ty > tx) ea[no] = y;
    });
    out.exams = ea;
    delete out.exam;
    Object.keys(b).forEach(function (k) {
      if (k === 'exams' || k === 'exam') return;
      if (!(k in out)) out[k] = b[k];
    });
    return out;
  }

  function mergeValue(key, localRaw, importRaw) {
    var a, b;
    try { a = JSON.parse(localRaw); } catch (e) { a = localRaw; }
    try { b = JSON.parse(importRaw); } catch (e) { b = importRaw; }
    if (DECKS.indexOf(key) >= 0) return JSON.stringify(mergeDeck(a, b));
    if (key.indexOf(EXAMPREFIX) === 0) return JSON.stringify(mergeExam(a, b));
    if (Array.isArray(a) && Array.isArray(b)) {
      var seen = {}, out = [];
      a.concat(b).forEach(function (x) {
        var s = JSON.stringify(x);
        if (seen[s]) return;
        seen[s] = 1; out.push(x);
      });
      return JSON.stringify(out);
    }
    if (isObj(a) && isObj(b)) {
      var o = JSON.parse(JSON.stringify(a));
      Object.keys(b).forEach(function (k) {
        if (!(k in o)) { o[k] = b[k]; return; }
        if (isObj(o[k]) && isObj(b[k])) o[k] = mergeObj(o[k], b[k]);
        // 스칼라 충돌은 기기(현재) 값을 유지 — 학습 기록을 잃지 않는다
      });
      return JSON.stringify(o);
    }
    return localRaw != null ? localRaw : importRaw;
  }
  function mergeObj(a, b) {
    var o = JSON.parse(JSON.stringify(a));
    Object.keys(b).forEach(function (k) {
      if (!(k in o)) o[k] = b[k];
      else if (isObj(o[k]) && isObj(b[k])) o[k] = mergeObj(o[k], b[k]);
      else if (Array.isArray(o[k]) && Array.isArray(b[k])) {
        var seen = {}, out = [];
        o[k].concat(b[k]).forEach(function (x) { var s = JSON.stringify(x); if (!seen[s]) { seen[s] = 1; out.push(x); } });
        o[k] = out;
      }
    });
    return o;
  }

  /* ── 요약 숫자 ───────────────────────────────────────── */
  function countOf(store) {
    var c = { words: 0, unsure: 0, star: 0, exams: 0, checks: 0, logic: 0 };
    DECKS.forEach(function (k) {
      var o; try { o = JSON.parse(store[k]); } catch (e) { return; }
      if (!isObj(o)) return;
      var st = isObj(o.status) ? o.status : {};
      Object.keys(st).forEach(function (w) { c.words++; if (st[w] === 'unsure') c.unsure++; });
      var sr = isObj(o.star) ? o.star : {};
      Object.keys(sr).forEach(function (w) { if (sr[w]) c.star++; });
    });
    Object.keys(store).forEach(function (k) {
      if (k.indexOf(EXAMPREFIX) === 0) {
        var o; try { o = JSON.parse(store[k]); } catch (e) { return; }
        var ex = isObj(o.exams) ? o.exams : (o.exam ? { '1': o.exam } : {});
        Object.keys(ex).forEach(function (no) {
          var e = ex[no] || {};
          if (e.result && typeof e.result.score === 'number') c.exams++;
        });
      }
      if (k === 'hongik_prep_v1') {
        var h; try { h = JSON.parse(store[k]); } catch (e) { return; }
        if (isObj(h.sets)) Object.keys(h.sets).forEach(function (id) {
          ((h.sets[id] || {}).history || []).forEach(function () { c.exams++; });
        });
      }
      if (k === 'plan_checks_v1') {
        var p; try { p = JSON.parse(store[k]); } catch (e) { return; }
        if (isObj(p)) Object.keys(p).forEach(function (d) {
          if (!isObj(p[d])) return;
          Object.keys(p[d]).forEach(function (i) { if (p[d][i]) c.checks++; });
        });
      }
      if (k === 'examday_v1') {
        var ed; try { ed = JSON.parse(store[k]); } catch (e) { return; }
        if (isObj(ed) && isObj(ed.chk)) Object.keys(ed.chk).forEach(function (i) { if (ed.chk[i]) c.checks++; });
      }
      if (k === 'logic_wrong_v1') {
        try { var l = JSON.parse(store[k]); if (Array.isArray(l)) c.logic = l.length; } catch (e) { }
      }
    });
    return c;
  }

  /* ── UI ─────────────────────────────────────────────── */
  var CSS = '' +
    '.ssx{position:fixed;inset:0;z-index:80;display:none}' +
    '.ssx.on{display:block}' +
    '.ssx .bg{position:absolute;inset:0;background:rgba(8,12,16,.44);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}' +
    '.ssx .sh{position:absolute;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;background:var(--card,#fff);' +
    'border-radius:22px 22px 0 0;padding:16px 16px calc(22px + env(safe-area-inset-bottom));' +
    'box-shadow:0 -12px 40px rgba(0,0,0,.22);font-family:inherit;color:var(--ink,#0E1720)}' +
    '.ssx h3{margin:2px 0 0;font-size:17px;letter-spacing:-.4px}' +
    '.ssx p{margin:8px 0 0;font-size:12.5px;color:var(--muted,#6B7A8C);line-height:1.65;letter-spacing:-.2px}' +
    '.ssx .row{display:flex;gap:8px;margin-top:12px}' +
    '.ssx .row>*{flex:1 1 0}' +
    '.ssx button{min-height:44px;border-radius:12px;border:1px solid var(--line,#E9EEF4);background:var(--card,#fff);' +
    'color:var(--ink,#0E1720);font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;padding:8px 10px}' +
    '.ssx button.main{background:var(--dark,#191F28);border-color:var(--dark,#191F28);color:var(--bg,#FAFBFC)}' +
    'html[data-theme="eye"] .ssx button.main{color:#12171A}' +
    '.ssx button.warn{background:rgba(214,48,49,.09);color:#C0272D;border-color:rgba(214,48,49,.3)}' +
    '.ssx textarea{width:100%;min-height:96px;margin-top:10px;border-radius:12px;border:1px solid var(--line,#E9EEF4);' +
    'background:var(--surf,#F7F9FB);color:var(--ink,#0E1720);font-family:ui-monospace,Menlo,monospace;' +
    'font-size:11px;line-height:1.5;padding:10px;resize:vertical;word-break:break-all}' +
    '.ssx .msg{margin-top:10px;font-size:12px;font-weight:700;color:var(--ok,#0F7A5A);min-height:18px;line-height:1.6}' +
    '.ssx .msg.no{color:var(--bad,#A93326)}' +
    '.ssx .hd{display:flex;align-items:center;gap:8px}' +
    '.ssx .hd b{font-size:15px;font-weight:800;letter-spacing:-.3px}' +
    '.ssx .hd .x{margin-left:auto;flex:0 0 auto;width:34px;height:34px;min-height:0;border-radius:99px;font-size:15px}' +
    '.ssx .sep{height:1px;background:var(--line,#E9EEF4);margin:16px 0 0}' +
    '.ssx .lbl{display:flex;justify-content:space-between;align-items:baseline;margin-top:14px}' +
    '.ssx .lbl b{font-size:12.5px;font-weight:800}' +
    '.ssx .lbl span{font-size:11px;color:var(--muted,#6B7A8C);font-weight:700}' +
    '.ssx .sum{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
    '.ssx .sum i{font-style:normal;font-size:11px;font-weight:800;color:var(--muted,#6B7A8C);' +
    'background:var(--surf,#F7F9FB);border:1px solid var(--line,#E9EEF4);border-radius:99px;padding:4px 9px}' +
    '.ssx .sum i b{color:var(--ink,#0E1720);margin-left:3px}' +
    '@media(min-width:720px){.ssx .sh{left:50%;transform:translateX(-50%);max-width:620px;border-radius:22px;bottom:24px}}';

  var host = null, msgEl = null, outEl = null, inEl = null, lastPayload = null;

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function sumHTML(c) {
    return '<div class="sum"><i>단어 학습<b>' + c.words + '</b></i><i>모르는 단어<b>' + c.unsure + '</b></i>' +
      '<i>별표<b>' + c.star + '</b></i><i>기출 기록<b>' + c.exams + '</b></i>' +
      '<i>플랜 체크<b>' + c.checks + '</b></i><i>논리 오답<b>' + c.logic + '</b></i></div>';
  }

  function build() {
    if (host) return host;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    host = el('div', 'ssx');
    host.innerHTML = '<div class="bg"></div><div class="sh">' +
      '<div class="hd"><b>🔄 학습 기록 복사 · 동기화</b><button class="x" data-ss="close" aria-label="닫기">✕</button></div>' +
      '<p>이 기기의 단어 진도·별표·오답·기출 점수·플랜 체크·필기를 한 줄 코드로 만들어 다른 기기에 그대로 옮깁니다. 코드는 밖으로 전송되지 않습니다.</p>' +
      '<div class="sum" id="ssNow"></div>' +
      '<div class="sep"></div>' +
      '<div class="lbl"><b>① 내보내기</b><span id="ssSize"></span></div>' +
      '<textarea id="ssOut" readonly placeholder="아래 버튼을 누르면 코드가 만들어집니다"></textarea>' +
      '<div class="row"><button class="main" data-ss="copy">📋 내 기록 코드 복사</button><button data-ss="save">💾 파일로 저장</button></div>' +
      '<div class="sep"></div>' +
      '<div class="lbl"><b>② 불러오기</b><span>다른 기기에서 복사한 코드를 붙여넣기</span></div>' +
      '<textarea id="ssIn" placeholder="V5Z1.… 또는 V5R1.…"></textarea>' +
      '<div class="row"><button class="main" data-ss="merge">📥 병합해서 불러오기</button><button class="warn" data-ss="over">덮어쓰기</button></div>' +
      '<div class="row"><button data-ss="file">📂 파일에서 불러오기</button><button data-ss="close">닫기</button></div>' +
      '<div class="msg" id="ssMsg"></div>' +
      '</div>';
    document.body.appendChild(host);
    msgEl = host.querySelector('#ssMsg');
    outEl = host.querySelector('#ssOut');
    inEl = host.querySelector('#ssIn');
    host.querySelector('.bg').addEventListener('click', close);
    host.addEventListener('click', onClick);
    return host;
  }

  function sizeStr(s) {
    var n = s.length;
    return n > 1024 ? (Math.round(n / 1024) + ' KB') : (n + ' 자');
  }

  function setMsg(t, bad) {
    if (!msgEl) return;
    msgEl.textContent = t;
    msgEl.className = 'msg' + (bad ? ' no' : '');
  }

  function refreshNow() {
    var box = host && host.querySelector('#ssNow');
    if (box) box.innerHTML = sumHTML(countOf(collect()));
  }

  function open() {
    build();
    refreshNow();
    host.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
    setTimeout(function () { if (outEl && !outEl.value) doExport(false); }, 60);
  }
  function close() {
    if (!host) return;
    host.classList.remove('on');
    document.documentElement.style.overflow = '';
  }

  async function doExport(showMsg) {
    var keys = collect();
    var payload = { v: 3, app: 'vocab5', at: new Date().toISOString(), keys: keys };
    var code = await pack(payload);
    lastPayload = payload;
    if (outEl) outEl.value = code;
    var sz = host && host.querySelector('#ssSize');
    if (sz) sz.textContent = Object.keys(keys).length + '개 항목 · ' + sizeStr(code);
    if (showMsg) setMsg('코드를 만들었습니다 · ' + Object.keys(keys).length + '개 항목');
    return code;
  }

  async function copyText(t) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(t);
        return true;
      }
    } catch (e) { }
    try {
      outEl.removeAttribute('readonly');
      outEl.select(); outEl.setSelectionRange(0, t.length);
      var ok = document.execCommand('copy');
      outEl.setAttribute('readonly', 'readonly');
      return ok;
    } catch (e) { return false; }
  }

  function download(code) {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    var name = '학습기록_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + '.txt';
    var blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  async function apply(overwrite) {
    var code = (inEl && inEl.value || '').trim();
    if (!code) { setMsg('불러올 코드를 붙여넣어 주세요.', true); return; }
    var obj;
    try { obj = await unpack(code); }
    catch (e) { setMsg('코드를 읽을 수 없습니다 — 잘리지 않았는지 확인해 주세요. (' + e.message + ')', true); return; }
    var keys = obj.keys || {};
    var n = Object.keys(keys).length;
    if (!n) { setMsg('코드 안에 학습 기록이 없습니다.', true); return; }

    var before = countOf(collect());
    var fail = 0;
    Object.keys(keys).forEach(function (k) {
      if (!wanted(k)) return;
      var v = keys[k];
      if (typeof v !== 'string') return;
      try {
        if (overwrite) localStorage.setItem(k, v);
        else {
          var cur = localStorage.getItem(k);
          localStorage.setItem(k, cur == null ? v : mergeValue(k, cur, v));
        }
      } catch (e) { fail++; }
    });
    var after = countOf(collect());
    var d = function (a, b) { var x = Math.max(0, b - a); return x ? ' (+' + x + ')' : ''; };
    setMsg('복원 완료 · 항목 ' + n + '개' + (fail ? ' · 저장 실패 ' + fail + '개' : '') +
      ' — 단어 ' + after.words + d(before.words, after.words) +
      ' · 기출 ' + after.exams + d(before.exams, after.exams) +
      ' · 오답 ' + after.unsure + d(before.unsure, after.unsure) +
      ' · 체크 ' + after.checks + d(before.checks, after.checks), !!fail);
    refreshNow();
    if (window.InkLab) setTimeout(function () { InkLab.rescan(); }, 100);
    try {
      if (window.opener && window.opener !== window) window.opener.postMessage({ type: 'study-sync', ok: true }, '*');
    } catch (e) { }
  }

  function filePick() {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.txt,text/plain';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { if (inEl) inEl.value = String(r.result || '').trim(); setMsg('파일을 읽었습니다 — 병합해서 불러오기를 누르세요.'); };
      r.readAsText(f, 'utf-8');
    });
    inp.click();
  }

  async function onClick(e) {
    var b = e.target.closest('[data-ss]');
    if (!b) return;
    var k = b.getAttribute('data-ss');
    if (k === 'close') { close(); return; }
    if (k === 'copy') {
      var code = (outEl && outEl.value) || await doExport(false);
      var ok = await copyText(code);
      setMsg(ok ? '📋 복사했습니다 — 메모·메시지에 붙여넣어 다른 기기로 보내세요.' : '복사가 막혔습니다. 코드를 길게 눌러 직접 복사해 주세요.', !ok);
      return;
    }
    if (k === 'save') {
      var c2 = (outEl && outEl.value) || await doExport(false);
      download(c2);
      setMsg('파일로 저장했습니다 — 아이패드 Files/다운로드에서 열 수 있습니다.');
      return;
    }
    if (k === 'merge') { await apply(false); return; }
    if (k === 'over') {
      if (!window.confirm('이 기기의 학습 기록을 코드의 기록으로 완전히 덮어쓸까요?\n(현재 기기에서만 한 기록은 사라집니다)')) return;
      await apply(true);
      return;
    }
    if (k === 'file') { filePick(); return; }
  }

  window.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'study-sync-open') open();
  });

  window.StudySync = {
    open: open, close: close,
    exportCode: function () { return doExport(false); },
    importCode: function (code) { if (inEl) inEl.value = code; return apply(false); },
    collect: collect, count: function () { return countOf(collect()); },
    pack: pack, unpack: unpack
  };
})();
