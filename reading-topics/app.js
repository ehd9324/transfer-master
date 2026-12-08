/* 편입 독해 주제 28 — 앱 로직 */
(function () {
  'use strict';

  var TOPICS = window.RT_TOPICS || [];
  var CONN = window.RT_CONN || null;

  var CATS = [
    { id: 'behavior', name: '행동경제·사회심리', short: '행동·심리' },
    { id: 'philo', name: '철학·윤리·사상', short: '철학·윤리' },
    { id: 'society', name: '사회·국제·역사', short: '사회·국제' },
    { id: 'ai', name: 'AI·기술·시사 논쟁', short: 'AI·기술' },
    { id: 'conn', name: '연결어 반전 전략', short: '연결어' }
  ];
  var CATNAME = {};
  CATS.forEach(function (c) { CATNAME[c.id] = c.name; });

  var NUM = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ── state ─────────────────────────────────────────────── */
  var KEY = 'rt.state.v1';
  var S = { ans: {}, bm: {}, vbm: {}, last: null };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var p = JSON.parse(raw);
      S.ans = p.ans || {}; S.bm = p.bm || {}; S.vbm = p.vbm || {}; S.last = p.last || null;
    }
  } catch (e) {}

  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    }, 120);
  }

  var UI = { cat: 'all', special: null, vocab: '', vocabStar: false };

  /* ── helpers ───────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function catName(id) { return CATNAME[id] || ''; }

  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }
  function qidsOf(t) {
    var out = [];
    (t.logic || []).forEach(function (q, i) { out.push('t' + t.id + ':L' + (i + 1)); });
    (t.reading && t.reading.questions || []).forEach(function (q, i) { out.push('t' + t.id + ':R' + (i + 1)); });
    return out;
  }
  function totalQuestions() {
    var n = 0;
    TOPICS.forEach(function (t) { n += qidsOf(t).length; });
    return n;
  }
  function answeredOf(t) {
    var n = 0;
    qidsOf(t).forEach(function (q) { if (S.ans[q]) n++; });
    return n;
  }
  function correctOf(t) {
    var n = 0;
    qidsOf(t).forEach(function (q) { if (S.ans[q] && S.ans[q].ok) n++; });
    return n;
  }
  function overall() {
    var total = totalQuestions(), done = 0, ok = 0;
    TOPICS.forEach(function (t) {
      qidsOf(t).forEach(function (qid) {
        var a = S.ans[qid];
        if (!a) return;
        done++; if (a.ok) ok++;
      });
    });
    return { total: total, done: done, ok: ok, pct: total ? Math.min(100, Math.round(done / total * 100)) : 0 };
  }
  function wrongList() {
    var out = [];
    TOPICS.forEach(function (t) {
      qidsOf(t).forEach(function (qid) {
        var a = S.ans[qid];
        if (a && !a.ok) out.push({ t: t, qid: qid });
      });
    });
    return out;
  }

  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, 1700);
  }

  /* ── speech ────────────────────────────────────────────── */
  var voices = [];
  function loadVoices() {
    try { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (e) { voices = []; }
  }
  if (window.speechSynthesis) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }
  function speak(text) {
    if (!window.speechSynthesis) { toast('이 브라우저에서는 소리를 낼 수 없습니다'); return; }
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 0.92; u.pitch = 1;
    var pick = null;
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      if (/^en[-_]/i.test(v.lang) && /Samantha|Google US English|Aria|Jenny|Zira|Allison|Ava|Serena/i.test(v.name)) { pick = v; break; }
    }
    if (!pick) for (var j = 0; j < voices.length; j++) { if (/^en[-_]US/i.test(voices[j].lang)) { pick = voices[j]; break; } }
    if (!pick) for (var k = 0; k < voices.length; k++) { if (/^en/i.test(voices[k].lang)) { pick = voices[k]; break; } }
    if (pick) u.voice = pick;
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  var SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5h3L12 5.6v12.8L7.5 14.5h-3z" fill="currentColor"/><path d="M15.6 8.7a4.6 4.6 0 0 1 0 6.6M18.2 6.2a8 8 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  var STAR_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" fill="currentColor"/></svg>';
  var BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.7 15.7L20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  /* ── passage rendering ─────────────────────────────────── */
  function blanksHTML(text) {
    return text.replace(/\{\{([A-Za-z0-9]+)\}\}/g, function (m, k) {
      return '<b class="blank">(' + k + ')</b>';
    });
  }
  function passageHTML(text, graded) {
    var s = blanksHTML(text);
    if (graded) {
      s = s.replace(/<rev>/g, '<mark class="revsent">').replace(/<\/rev>/g, '</mark>');
      s = s.replace(/<clue>/g, '<mark class="revsent">').replace(/<\/clue>/g, '</mark>');
    } else {
      s = s.replace(/<\/?(rev|clue)>/g, '');
    }
    return s.split(/\n{2,}/).map(function (p) { return '<p>' + p.replace(/\n/g, ' ') + '</p>'; }).join('');
  }
  function koReveal(text) {
    if (!text) return '';
    var s = esc(text);
    s = s.replace(/\[\[(.+?)\]\]/g, '<mark>$1</mark>');
    return s.split(/\n{2,}/).map(function (p) { return '<p>' + p.replace(/\n/g, ' ') + '</p>'; }).join('');
  }

  function exHTML(ex, w) {
    var safe = esc(ex);
    var stem = String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp('\\b(' + stem + '[a-z]{0,3})\\b', 'i'), '<b>$1</b>');
    } catch (e) { return safe; }
  }

  /* ── header progress ───────────────────────────────────── */
  function paintHead() {
    var o = overall();
    $('#hbar').style.width = o.pct + '%';
    $('#hpct').textContent = o.pct + '%';
  }

  /* ── LIST ──────────────────────────────────────────────── */
  function renderList() {
    var o = overall();
    var last = S.last ? topicById(S.last) : null;
    var html = '';

    html += '<section class="hero">' +
      '<div class="h-top"><div>' +
      '<h1>독해 주제 28</h1>' +
      '<div class="sub">편입 독해·논리의 <b>배경지식 26주제</b>와 <b>연결어 반전 전략 27·28</b>을 배경지식 · 핵심 어휘 · 논리 빈칸 · 독해 지문으로 한 번에 정리했습니다. 주제마다 통념을 뒤집는 반전 구조가 들어 있습니다.</div>' +
      '</div></div>' +
      '<div class="hstats">' +
      '<div class="hstat"><span>주제</span><b>26<em>개</em></b></div>' +
      '<div class="hstat"><span>문항</span><b>' + o.total + '<em>개</em></b></div>' +
      '<div class="hstat"><span>정답률</span><b>' + (o.done ? Math.round(o.ok / o.done * 100) : 0) + '<em>%</em></b></div>' +
      '</div>' +
      '<div class="herobar"><i style="width:' + o.pct + '%"></i></div>' +
      '<div class="hbtns">' +
      (last ? '<a class="btn primary resume" href="#/t/' + last.id + '"><span class="rlab">이어서</span><span class="rno">' + last.id + '번</span><span class="rtitle">' + esc(last.ko) + '</span></a>' : '') +
      '<a class="btn ghost" href="#/vocab">어휘 모아보기</a>' +
      (wrongList().length ? '<a class="btn ghost" href="#/wrong">틀린 문제 ' + wrongList().length + '</a>' : '') +
      '</div>' +
      '</section>';

    if (CONN) {
      html += '<a class="cbanner" href="#/conn">' +
        '<span class="cic">27·28</span>' +
        '<span class="ct"><b>' + esc(CONN.ko) + '</b><span>' + esc(CONN.en) + ' · however / yet / nevertheless / on the other hand / conversely</span></span>' +
        '<span class="arw">›</span></a>';
    }

    html += '<div class="chips" id="cats">';
    html += '<button class="chip' + (UI.cat === 'all' ? ' on' : '') + '" data-cat="all">전체<span class="cnt">26</span></button>';
    CATS.forEach(function (c) {
      var n = TOPICS.filter(function (t) { return t.cat === c.id; }).length;
      html += '<button class="chip' + (UI.cat === c.id ? ' on' : '') + '" data-cat="' + c.id + '">' + c.name + '<span class="cnt">' + n + '</span></button>';
    });
    html += '<button class="chip special' + (UI.special === 'bm' ? ' on' : '') + '" data-special="bm">북마크 ' + Object.keys(S.bm).filter(function (k) { return S.bm[k]; }).length + '</button>';
    html += '<button class="chip special' + (UI.special === 'wrong' ? ' on' : '') + '" data-special="wrong">틀린 문제 ' + wrongList().length + '</button>';
    html += '</div>';

    var list = TOPICS.filter(function (t) {
      if (UI.cat !== 'all' && t.cat !== UI.cat) return false;
      if (UI.special === 'bm') return !!S.bm[t.id];
      if (UI.special === 'wrong') return wrongList().some(function (w) { return w.t.id === t.id; });
      return true;
    });

    if (!list.length) {
      html += '<div class="empty"><b>해당하는 주제가 없습니다</b>필터를 풀고 다시 보세요.</div>';
    } else {
      html += '<div class="grid">';
      list.forEach(function (t) {
        var qn = qidsOf(t).length, an = answeredOf(t), ok = correctOf(t);
        var pct = qn ? Math.round(an / qn * 100) : 0;
        html += '<a class="tcard' + (an === qn && qn ? ' done' : '') + '" href="#/t/' + t.id + '">' +
          '<div class="trow"><span class="tnum">' + (t.id < 10 ? '0' + t.id : t.id) + '</span>' +
          '<span class="tfield">' + esc(t.field) + '</span>' +
          '<button class="tstar' + (S.bm[t.id] ? ' on' : '') + '" data-bm="' + t.id + '" aria-label="북마크">' + (S.bm[t.id] ? STAR_ON : STAR) + '</button></div>' +
          '<h3>' + esc(t.ko) + '</h3>' +
          '<div class="ten">' + esc(t.en) + '</div>' +
          '<div class="thook">' + esc(t.hook) + '</div>' +
          '<div class="tprog"><span class="tpbar"><i style="width:' + pct + '%"></i></span><span>' + ok + '/' + qn + '</span></div>' +
          '</a>';
      });
      html += '</div>';
    }

    $('#app').innerHTML = html;
    bindList();
    paintHead();
  }

  function bindList() {
    $$('#cats .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.cat) { UI.cat = b.dataset.cat; UI.special = null; }
        else { UI.special = UI.special === b.dataset.special ? null : b.dataset.special; }
        renderList();
      });
    });
  }

  /* ── QUESTION CARD ─────────────────────────────────────── */
  var QMAP = {};

  function qCardHTML(q, qid) {
    var meta = QMAP[qid] || {};
    var a = S.ans[qid];
    var graded = !!a;
    var groups = q.blanks || [{ label: '', choices: q.choices, answer: q.answer }];

    var sel = graded ? a.sel : (q._sel || []);
    var h = '<article class="q' + (graded ? ' graded' : '') + '" data-qid="' + qid + '" id="q-' + qid.replace(/[:]/g, '-') + '">';
    h += '<div class="qtagrow"><span class="qtag' + (meta.reading ? ' r' : '') + '">' + esc(meta.tag || '문항') + '</span>' +
      '<span class="qtype">' + esc(q.type || '') + '</span>';
    if (graded) h += '<span class="qres ' + (a.ok ? 'ok' : 'ng') + '">' + (a.ok ? '정답' : '오답') + '</span>';
    h += '</div>';

    var stem = q.q || (groups.length > 1 ? '두 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은?' : '빈칸에 들어갈 말로 가장 적절한 것은?');
    h += '<div class="qstem' + (q.q ? '' : ' kostem') + '">' + esc(stem) + (q.koQ ? '<span class="ko">' + esc(q.koQ) + '</span>' : '') + '</div>';

    groups.forEach(function (g, gi) {
      if (groups.length > 1) h += '<div class="glabel">' + esc(g.label || ('빈칸 ' + (gi + 1))) + '</div>';
      h += '<div class="grp"><div class="chs" data-g="' + gi + '">';
      g.choices.forEach(function (c, ci) {
        var cls = 'ch';
        if (graded) {
          if (ci === g.answer) cls += ' ok';
          else if (sel[gi] === ci) cls += ' ng';
        } else if (sel[gi] === ci) cls += ' sel';
        h += '<button class="' + cls + '" data-g="' + gi + '" data-i="' + ci + '"' + (graded ? ' disabled' : '') + '>' +
          '<span class="no">' + NUM[ci] + '</span><span class="tx">' + esc(c) + '</span></button>';
      });
      h += '</div></div>';
    });

    if (!graded) {
      h += '<div class="qact"><button class="btn primary sm" data-submit="' + qid + '"' +
        (sel.filter(function (x) { return x != null; }).length === groups.length ? '' : ' disabled') + '>채점하기</button>' +
        '<span class="qhint">' + (groups.length > 1 ? '두 빈칸을 모두 고르면 채점됩니다' : '선지를 고른 뒤 채점하세요') + '</span></div>';
    } else {
      var ansTxt = groups.map(function (g, gi) {
        return (groups.length > 1 ? (g.label || ('빈칸 ' + (gi + 1))) + ' ' : '') + NUM[g.answer] + ' ' + g.choices[g.answer];
      }).join('  /  ');
      h += '<div class="expl">';
      h += '<div class="eb answer"><h4>정답</h4><p class="en"><b>' + esc(ansTxt) + '</b></p>' + (q.answerNote ? '<p>' + esc(q.answerNote) + '</p>' : '') + '</div>';
      if (q.ko) h += '<div class="eb"><h4>해석</h4><div class="en">' + koReveal(q.ko) + '</div></div>';
      if (q.logic) h += '<div class="eb"><h4>논리 근거</h4><div class="en">' + koReveal(q.logic) + '</div></div>';
      if (q.wrong && q.wrong.length) {
        h += '<div class="eb wrongbox"><h4>오답 소거</h4><ul>' + q.wrong.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>';
      }
      h += '<div class="qact"><button class="btn ghost sm" data-retry="' + qid + '">다시 풀기</button></div>';
      h += '</div>';
    }
    h += '</article>';
    return h;
  }

  /* 이벤트 위임 — 채점 후 카드가 다시 그려져도 동작한다 */
  function onAppClick(ev) {
    var el = ev.target.closest && ev.target.closest('[data-say],[data-vbm],[data-bmtopic],[data-bm],[data-submit],[data-retry],.ch');
    if (!el) return;

    if (el.hasAttribute('data-say')) { speak(el.getAttribute('data-say')); return; }

    if (el.hasAttribute('data-vbm')) {
      var k = el.getAttribute('data-vbm');
      S.vbm[k] = !S.vbm[k]; save();
      el.innerHTML = S.vbm[k] ? STAR_ON : STAR;
      el.style.color = S.vbm[k] ? 'var(--amber)' : 'var(--text-3)';
      el.style.background = S.vbm[k] ? 'var(--amber-weak)' : 'var(--surface-3)';
      var vb = document.getElementById('vstar');
      if (vb) {
        var cnt = Object.keys(S.vbm).filter(function (x) { return S.vbm[x]; }).length;
        vb.innerHTML = '북마크한 어휘만 ' + cnt;
      }
      return;
    }

    if (el.hasAttribute('data-bmtopic')) {
      var id = +el.getAttribute('data-bmtopic');
      S.bm[id] = !S.bm[id]; save();
      el.innerHTML = S.bm[id] ? STAR_ON : STAR;
      toast(S.bm[id] ? '북마크에 저장했습니다' : '북마크를 해제했습니다');
      return;
    }

    if (el.hasAttribute('data-bm')) {
      ev.preventDefault(); ev.stopPropagation();
      var tid = +el.getAttribute('data-bm');
      S.bm[tid] = !S.bm[tid]; save();
      renderList();
      return;
    }

    if (el.classList.contains('ch')) {
      if (el.disabled) return;
      var card = el.closest('.q');
      var qid = card.getAttribute('data-qid');
      var q = QMAP[qid] && QMAP[qid].q;
      if (!q) return;
      var gi = +el.getAttribute('data-g'), ci = +el.getAttribute('data-i');
      q._sel = q._sel || [];
      q._sel[gi] = ci;
      var row = el.parentNode;
      Array.prototype.forEach.call(row.children, function (x) { x.classList.remove('sel'); });
      el.classList.add('sel');
      var groups = q.blanks || [{ choices: q.choices }];
      var btn = card.querySelector('[data-submit]');
      var full = (q._sel || []).filter(function (x) { return x != null; }).length === groups.length;
      if (btn) btn.disabled = !full;
      return;
    }

    if (el.hasAttribute('data-submit')) {
      var qs = el.getAttribute('data-submit');
      var m = QMAP[qs];
      submitQ(qs, m ? m.tid : null);
      return;
    }

    if (el.hasAttribute('data-retry')) {
      var qr = el.getAttribute('data-retry');
      delete S.ans[qr];
      var qm = QMAP[qr];
      if (qm) {
        qm.q._sel = [];
        if (qm.reading) concealPassage(qm.tid);
        else {
          var lp = document.querySelector('[data-lpass="' + qr + '"]');
          if (lp && qm.q.passage) lp.innerHTML = passageHTML(qm.q.passage, false);
        }
      }
      save(); repaintQ(qr); paintHead();
      return;
    }
  }

  function submitQ(qid, tid) {
    var m = QMAP[qid]; if (!m) return;
    var q = m.q;
    var groups = q.blanks || [{ choices: q.choices, answer: q.answer }];
    var sel = q._sel || [];
    if (sel.filter(function (x) { return x != null; }).length !== groups.length) { toast('선지를 모두 골라 주세요'); return; }
    var ok = groups.every(function (g, gi) { return sel[gi] === g.answer; });
    S.ans[qid] = { sel: sel.slice(), ok: ok };
    save();
    repaintQ(qid);
    if (m.reading) revealPassage(tid);
    paintHead();
    if (ok) toast('정답입니다'); else toast('오답 — 해설을 확인하세요');
  }

  function repaintQ(qid) {
    var el = document.querySelector('[data-qid="' + qid + '"]');
    if (!el) return;
    var m = QMAP[qid];
    el.outerHTML = qCardHTML(m.q, qid);
  }

  function revealPassage(tid) {
    var t = topicById(tid); if (!t || !t.reading) return;
    var anyGraded = (t.reading.questions || []).some(function (q, i) { return !!S.ans['t' + tid + ':R' + (i + 1)]; });
    if (!anyGraded) return;
    var pt = document.querySelector('[data-passage="' + tid + '"]');
    if (pt) pt.innerHTML = passageHTML(t.reading.text, true);
    var tr = document.querySelector('[data-trans="' + tid + '"]');
    if (tr && !tr.innerHTML.trim()) {
      tr.innerHTML = '<h4>지문 전문 해석</h4>' + koReveal(t.reading.ko);
      tr.hidden = false;
    }
    var note = document.querySelector('[data-revnote="' + tid + '"]');
    if (note && t.reading.revWord) {
      note.innerHTML = '반전 지점 — <b>' + esc(t.reading.revWord) + '</b> 뒤에서 통념이 뒤집힙니다. 노란 문장이 반전 문장입니다.';
      note.hidden = false;
    }
  }

  function concealPassage(tid) {
    var t = topicById(tid); if (!t || !t.reading) return;
    var any = (t.reading.questions || []).some(function (q, i) { return !!S.ans['t' + tid + ':R' + (i + 1)]; });
    if (any) return;
    var pt = document.querySelector('[data-passage="' + tid + '"]');
    if (pt) pt.innerHTML = passageHTML(t.reading.text, false);
    var tr = document.querySelector('[data-trans="' + tid + '"]');
    if (tr) { tr.innerHTML = ''; tr.hidden = true; }
    var note = document.querySelector('[data-revnote="' + tid + '"]');
    if (note) { note.innerHTML = ''; note.hidden = true; }
  }

  /* ── TOPIC DETAIL ──────────────────────────────────────── */
  function renderTopic(id, focusQ) {
    var t = topicById(id);
    if (!t) { location.hash = '#/'; return; }
    S.last = id; save();
    QMAP = {};

    var h = '';
    h += '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>';

    h += '<header class="dhead">' +
      '<div class="dnum">TOPIC ' + (t.id < 10 ? '0' + t.id : t.id) + ' / 26</div>' +
      '<h1>' + esc(t.ko) + '</h1>' +
      '<div class="den">' + esc(t.en) + '</div>' +
      '<div class="dpills"><span class="pill b">' + esc(catName(t.cat)) + '</span><span class="pill">' + esc(t.field) + '</span>' +
      '<span class="pill ' + (answeredOf(t) === qidsOf(t).length ? 'g' : '') + '">' + correctOf(t) + '/' + qidsOf(t).length + ' 정답</span></div>' +
      '<div class="dact"><button class="iconbtn" data-bmtopic="' + t.id + '" aria-label="주제 북마크">' + (S.bm[t.id] ? STAR_ON : STAR) + '</button></div>' +
      '</header>';

    /* ① 배경지식 */
    var bg = t.bg || {};
    h += '<section class="sec" id="s-bg"><div class="sech"><span class="secn">1</span><span class="sect">배경지식 & 대립 구도</span><span class="secs">한국어 정리</span></div>';
    h += '<p class="lead">' + bg.lead + '</p>';
    if (bg.points && bg.points.length) {
      h += '<ul class="pts">' + bg.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    }
    if (bg.vs) {
      h += '<div class="vs"><div class="vshead"><div class="vsa">' + bg.vs.titleA + '</div><div class="vsb">' + bg.vs.titleB + '</div></div>';
      (bg.vs.rows || []).forEach(function (r) {
        h += '<div class="vsrow"><div class="vsa"><b>' + r.k + '</b>' + r.a + '</div><div class="vsb"><b>' + r.k + '</b>' + r.b + '</div></div>';
      });
      h += '</div>';
    }
    if (bg.news) h += '<div class="news"><b>최신 맥락</b><span class="nt">' + bg.news + '</span></div>';
    if (bg.exam) h += '<div class="exam"><b>출제 포인트</b><span class="nt">' + bg.exam + '</span></div>';
    h += '</section>';

    /* ② 어휘 */
    h += '<section class="sec" id="s-vocab"><div class="sech"><span class="secn">2</span><span class="sect">핵심 어휘 · 대립어</span><span class="secs">' + t.vocab.length + '개 · 🔊 발음</span></div><div class="vlist">';
    t.vocab.forEach(function (v, i) {
      var vid = 't' + t.id + ':' + (i + 1);
      h += '<div class="vrow"><div class="vtop"><span class="vhead"><span class="vw">' + esc(v.w) + '</span><span class="vpos">' + esc(v.pos) + '</span><span class="vko">' + esc(v.ko) + '</span></span>' +
        '<span class="vact"><button class="spk" data-say="' + esc(v.w) + '" aria-label="발음 듣기">' + SPK + '</button>' +
        '<button class="spk" data-vbm="' + vid + '" aria-label="어휘 북마크" style="color:' + (S.vbm[vid] ? 'var(--amber)' : 'var(--text-3)') + ';background:' + (S.vbm[vid] ? 'var(--amber-weak)' : 'var(--surface-3)') + '">' + (S.vbm[vid] ? STAR_ON : STAR) + '</button></span></div>';
      h += '<div class="vmeta">' + (v.syn ? '<span class="syn"><b>SYN</b> ' + esc(v.syn) + '</span>' : '') + (v.ant ? '<span class="ant"><b>ANT</b> ' + esc(v.ant) + '</span>' : '') + '</div>';
      h += '<div class="vex">' + exHTML(v.ex, v.w) + '</div>';
      h += '</div>';
    });
    h += '</div></section>';

    /* ③ 논리 */
    var logic = t.logic || [];
    h += '<section class="sec" id="s-logic"><div class="sech"><span class="secn">3</span><span class="sect">실전 논리 · 빈칸 추론</span><span class="secs">' + logic.length + '문항</span></div>';
    logic.forEach(function (q, i) {
      var qid = 't' + t.id + ':L' + (i + 1);
      QMAP[qid] = { q: q, tag: '논리 ' + (i + 1), reading: false, tid: t.id };
      if (!S.ans[qid]) q._sel = [];
      h += '<div class="pass" style="margin-top:' + (i ? '14px' : '0') + '"><div class="qhead2" style="margin:0 0 9px"><span class="lbl">LOGIC PASSAGE</span></div>' +
        '<div class="ptext" data-lpass="' + qid + '">' + passageHTML(q.passage, !!S.ans[qid]) + '</div></div>';
      h += qCardHTML(q, qid);
    });
    h += '</section>';

    /* ④ 독해 */
    var r = t.reading;
    h += '<section class="sec" id="s-read"><div class="sech"><span class="secn">4</span><span class="sect">실전 독해 지문 · 문제</span><span class="secs">2문항 · ' + countWords(r.text) + ' words</span></div>';
    var anyG = r.questions.some(function (q, i) { return !!S.ans['t' + t.id + ':R' + (i + 1)]; });
    h += '<div class="pass"><div class="ptitle">' + esc(r.title) + '</div>' +
      '<div class="ptext" data-passage="' + t.id + '">' + passageHTML(r.text, anyG) + '</div>' +
      '<div class="trans" data-trans="' + t.id + '"' + (anyG ? '' : ' hidden') + '>' + (anyG ? '<h4>지문 전문 해석</h4>' + koReveal(r.ko) : '') + '</div>' +
      '<div class="news" data-revnote="' + t.id + '"' + (anyG ? '' : ' hidden') + ' style="margin-top:12px">' +
      (anyG ? '반전 지점 — <b>' + esc(r.revWord || 'However') + '</b> 뒤에서 통념이 뒤집힙니다. 노란 문장이 반전 문장입니다.' : '') + '</div>' +
      '</div>';
    r.questions.forEach(function (q, i) {
      var qid = 't' + t.id + ':R' + (i + 1);
      QMAP[qid] = { q: q, tag: '독해 ' + (i + 1), reading: true, tid: t.id };
      if (!S.ans[qid]) q._sel = [];
      h += qCardHTML(q, qid);
    });
    h += '</section>';

    h += '<div class="backrow" style="margin-top:18px"><a class="back" href="#/">' + BACK + '주제 목록으로</a>' +
      (t.id < 26 ? '<a class="back" href="#/t/' + (t.id + 1) + '" style="margin-left:auto">다음 주제 · ' + esc(topicById(t.id + 1).ko) + ' ›</a>' : '<a class="back" href="#/conn" style="margin-left:auto">연결어 27·28 ›</a>') + '</div>';

    $('#app').innerHTML = h;
    paintHead();

    if (focusQ) {
      var el = document.getElementById('q-' + focusQ.replace(/[:]/g, '-'));
      if (el) { setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 60); }
    }
  }

  function countWords(s) {
    return (String(s).replace(/<[^>]+>/g, ' ').match(/[A-Za-z][A-Za-z'-]*/g) || []).length;
  }

  /* ── VOCAB ALL ─────────────────────────────────────────── */
  function renderVocabAll() {
    var q = UI.vocab.trim().toLowerCase();
    var rows = [];
    TOPICS.forEach(function (t) {
      t.vocab.forEach(function (v, i) {
        var vid = 't' + t.id + ':' + (i + 1);
        if (UI.vocabStar && !S.vbm[vid]) return;
        if (q) {
          var hay = (v.w + ' ' + v.ko + ' ' + (v.syn || '') + ' ' + (v.ant || '') + ' ' + t.ko).toLowerCase();
          if (hay.indexOf(q) < 0) return;
        }
        rows.push({ t: t, v: v, vid: vid });
      });
    });

    var h = '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>' +
      '<header class="dhead"><div class="dnum">VOCABULARY</div><h1>어휘 모아보기</h1>' +
      '<div class="den">26 topics · ' + TOPICS.reduce(function (a, t) { return a + t.vocab.length; }, 0) + ' words</div>' +
      '<div class="dpills"><span class="pill b">🔊 누르면 발음</span><span class="pill">별표로 북마크</span></div></header>';

    h += '<div class="searchbar">' + MAG + '<input id="vsearch" type="search" placeholder="단어·뜻·동의어 검색 (예: bias, 확증, overlook)" value="' + esc(UI.vocab) + '" autocomplete="off" spellcheck="false"></div>';
    h += '<div class="chips"><button class="chip special' + (UI.vocabStar ? ' on' : '') + '" id="vstar">북마크한 어휘만 ' + Object.keys(S.vbm).filter(function (k) { return S.vbm[k]; }).length + '</button>' +
      '<span class="chip" style="pointer-events:none;background:transparent;border-color:transparent;color:var(--text-3)">' + rows.length + '개 표시</span></div>';

    if (!rows.length) {
      h += '<div class="empty"><b>해당하는 단어가 없습니다</b>다른 철자로 검색해 보세요.</div>';
    } else {
      var lastT = null;
      rows.forEach(function (r) {
        if (r.t.id !== lastT) {
          if (lastT !== null) h += '</div>';
          h += '<div class="vgroup"><h3>' + (r.t.id < 10 ? '0' + r.t.id : r.t.id) + ' ' + esc(r.t.ko) + ' <i></i></h3><div class="vlist">';
          lastT = r.t.id;
        }
        h += '<div class="vrow"><div class="vtop"><span class="vhead"><span class="vw">' + esc(r.v.w) + '</span><span class="vpos">' + esc(r.v.pos) + '</span><span class="vko">' + esc(r.v.ko) + '</span></span>' +
          '<span class="vact"><button class="spk" data-say="' + esc(r.v.w) + '" aria-label="발음 듣기">' + SPK + '</button>' +
          '<button class="spk" data-vbm="' + r.vid + '" aria-label="어휘 북마크" style="color:' + (S.vbm[r.vid] ? 'var(--amber)' : 'var(--text-3)') + ';background:' + (S.vbm[r.vid] ? 'var(--amber-weak)' : 'var(--surface-3)') + '">' + (S.vbm[r.vid] ? STAR_ON : STAR) + '</button></span></div>' +
          (r.v.syn || r.v.ant ? '<div class="vmeta">' + (r.v.syn ? '<span class="syn"><b>SYN</b> ' + esc(r.v.syn) + '</span>' : '') + (r.v.ant ? '<span class="ant"><b>ANT</b> ' + esc(r.v.ant) + '</span>' : '') + '</div>' : '') +
          '<div class="vex">' + exHTML(r.v.ex, r.v.w) + '</div></div>';
      });
      if (lastT !== null) h += '</div></div>';
    }

    $('#app').innerHTML = h;
    var inp = $('#vsearch');
    var timer = null;
    inp.addEventListener('input', function () {
      UI.vocab = inp.value;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var pos = inp.selectionStart;
        renderVocabAll();
        var ni = $('#vsearch'); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (e) {} }
      }, 220);
    });
    $('#vstar').addEventListener('click', function () { UI.vocabStar = !UI.vocabStar; renderVocabAll(); });
    paintHead();
  }

  /* ── WRONG ─────────────────────────────────────────────── */
  function renderWrong() {
    var w = wrongList();
    var h = '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>' +
      '<header class="dhead"><div class="dnum">REVIEW</div><h1>틀린 문제 다시 풀기</h1>' +
      '<div class="den">' + w.length + '문항</div>' +
      '<div class="dpills"><span class="pill a">채점 후 틀린 문항만 모입니다</span></div></header>';

    if (!w.length) {
      h += '<div class="empty"><b>틀린 문제가 없습니다</b>문제를 풀고 채점하면 오답이 여기에 모입니다.</div>';
    } else {
      w.forEach(function (row) {
        var m = findQ(row.qid);
        if (!m) return;
        var stem = m.q.q || (m.q.passage || '').replace(/<[^>]+>/g, '').replace(/\{\{[A-Za-z0-9]+\}\}/g, '(__)').slice(0, 130);
        h += '<a class="witem" href="#/t/' + row.t.id + '/q/' + row.qid + '">' +
          '<span class="wi">' + (m.meta.reading ? '독해' : '논리') + '</span>' +
          '<span class="wt"><b>' + row.t.id + '. ' + esc(row.t.ko) + ' · ' + esc(m.q.type || '') + '</b><p>' + esc(stem) + '</p></span>' +
          '<span class="arw">›</span></a>';
      });
      h += '<div style="margin-top:16px"><button class="btn ghost sm" id="clearWrong">오답 기록 비우기</button></div>';
    }

    $('#app').innerHTML = h;
    var cw = $('#clearWrong');
    if (cw) cw.addEventListener('click', function () {
      Object.keys(S.ans).forEach(function (k) { if (S.ans[k] && !S.ans[k].ok) delete S.ans[k]; });
      save(); renderWrong(); paintHead(); toast('오답 기록을 비웠습니다');
    });
    paintHead();
  }

  function findQ(qid) {
    var m = qid.match(/^t(\d+):([LR])(\d+)$/);
    if (!m) return null;
    var t = topicById(+m[1]); if (!t) return null;
    var idx = +m[3] - 1;
    if (m[2] === 'L') {
      var q = (t.logic || [])[idx];
      return q ? { q: q, t: t, meta: { reading: false } } : null;
    }
    var rq = (t.reading.questions || [])[idx];
    return rq ? { q: rq, t: t, meta: { reading: true } } : null;
  }

  /* ── CONNECTOR 27·28 ───────────────────────────────────── */
  function renderConn() {
    if (!CONN) { location.hash = '#/'; return; }
    QMAP = {};
    var h = '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>' +
      '<header class="dhead"><div class="dnum">SPECIAL · 27 · 28</div><h1>' + esc(CONN.ko) + '</h1>' +
      '<div class="den">' + esc(CONN.en) + '</div>' +
      '<div class="dpills"><span class="pill b">역접 · 대조</span><span class="pill">전 지문 반전 장치</span></div></header>';

    h += '<section class="sec"><div class="sech"><span class="secn">1</span><span class="sect">반전 3단 공식</span><span class="secs">편입 독해의 기본 골격</span></div>' +
      '<p class="lead">' + CONN.intro + '</p><div class="formula">';
    CONN.steps.forEach(function (s, i) {
      h += '<div class="fstep"><span class="fn">' + (i + 1) + '</span><span><b>' + s.t + '</b><span>' + s.d + '</span></span></div>';
      if (i < CONN.steps.length - 1) h += '<div class="fto">↓</div>';
    });
    h += '</div></section>';

    h += '<section class="sec"><div class="sech"><span class="secn">2</span><span class="sect">27번 · 통념을 깔고 뒤집는 역접</span><span class="secs">however / yet / nevertheless</span></div>' +
      '<div class="rtblwrap"><table class="rtbl"><thead><tr><th>연결어</th><th>기능</th><th>쓰임</th><th>예문</th></tr></thead><tbody>';
    CONN.t27.forEach(function (r) {
      h += '<tr><td class="w">' + r.w + '</td><td>' + r.use + '</td><td>' + r.pos + '</td><td class="en">' + r.ex + '</td></tr>';
    });
    h += '</tbody></table></div>' + (CONN.note27 ? '<div class="news"><b>포인트</b><span class="nt">' + CONN.note27 + '</span></div>' : '') + '</section>';

    h += '<section class="sec"><div class="sech"><span class="secn">3</span><span class="sect">28번 · 새 문장에서 대립을 여는 연결어</span><span class="secs">on the other hand / conversely</span></div>' +
      '<div class="rtblwrap"><table class="rtbl"><thead><tr><th>연결어</th><th>기능</th><th>쓰임</th><th>예문</th></tr></thead><tbody>';
    CONN.t28.forEach(function (r) {
      h += '<tr><td class="w v">' + r.w + '</td><td>' + r.use + '</td><td>' + r.pos + '</td><td class="en">' + r.ex + '</td></tr>';
    });
    h += '</tbody></table></div>' + (CONN.note28 ? '<div class="news"><b>포인트</b><span class="nt">' + CONN.note28 + '</span></div>' : '') + '</section>';

    if (CONN.signals) {
      h += '<section class="sec"><div class="sech"><span class="secn">4</span><span class="sect">통념 신호어 → 반전 신호어</span><span class="secs">지문에서 표시하기</span></div>' +
        '<div class="rtblwrap"><table class="rtbl"><thead><tr><th>통념을 까는 신호</th><th>뒤집는 신호</th></tr></thead><tbody>';
      CONN.signals.forEach(function (r) {
        h += '<tr><td class="en">' + r.a + '</td><td class="en">' + r.b + '</td></tr>';
      });
      h += '</tbody></table></div></section>';
    }

    if (CONN.traps) {
      h += '<section class="sec"><div class="sech"><span class="secn">5</span><span class="sect">헷갈리는 함정</span><span class="secs">오답 소거용</span></div><div class="trap">';
      CONN.traps.forEach(function (x) {
        h += '<div class="ti"><b>' + x.k + '</b><span>' + x.t + '</span></div>';
      });
      h += '</div></section>';
    }

    if (CONN.drills && CONN.drills.length) {
      h += '<section class="sec"><div class="sech"><span class="secn">6</span><span class="sect">연결어 실전 드릴</span><span class="secs">' + CONN.drills.length + '문항</span></div>';
      CONN.drills.forEach(function (q, i) {
        var qid = 'c:' + (i + 1);
        QMAP[qid] = { q: q, tag: '연결어 ' + (i + 1), reading: false };
        if (!S.ans[qid]) q._sel = [];
        if (q.passage) {
          h += '<div class="pass" style="margin-top:' + (i ? '14px' : '0') + '"><div class="ptext">' + passageHTML(q.passage, !!S.ans[qid]) + '</div></div>';
        }
        h += qCardHTML(q, qid);
      });
      h += '</section>';
    }

    h += '<div class="backrow" style="margin-top:18px"><a class="back" href="#/">' + BACK + '주제 목록으로</a>' +
      '<a class="back" href="#/t/26" style="margin-left:auto">26번 통합 논증 ›</a></div>';

    $('#app').innerHTML = h;
    paintHead();
  }

  /* ── theme ─────────────────────────────────────────────── */
  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme');
    var nx = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nx);
    try { localStorage.setItem('rt.theme', nx); } catch (e) {}
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', nx === 'dark' ? '#0F1115' : '#F4F6F8');
  }

  /* ── router ────────────────────────────────────────────── */
  function route() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var p = h.split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (p[0] === 't' && p[1]) renderTopic(+p[1], p[3]);
    else if (p[0] === 'vocab') renderVocabAll();
    else if (p[0] === 'wrong') renderWrong();
    else if (p[0] === 'conn') renderConn();
    else renderList();
  }

  window.addEventListener('hashchange', route);
  $('#themeBtn').addEventListener('click', toggleTheme);
  document.addEventListener('click', onAppClick);

  if (!TOPICS.length) {
    $('#app').innerHTML = '<div class="empty"><b>데이터를 불러오지 못했습니다</b>data/bundle.js 를 확인하세요.</div>';
  } else {
    route();
    paintHead();
  }
})();
