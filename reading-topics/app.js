/* 편입 독해 주제 28 — 앱 로직 */
(function () {
  'use strict';

  var TOPICS = window.RT_TOPICS || [];
  var CONN = window.RT_CONN || null;
  var KMU = window.RT_KMU || { fields: [], topics: [] };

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

  var UI = { cat: 'all', special: null, vocab: '', vocabStar: false, kfield: 'all' };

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
  function speak(text, lang) {
    if (!window.speechSynthesis) { toast('이 브라우저에서는 소리를 낼 수 없습니다'); return; }
    var ko = lang === 'ko-KR';
    var u = new SpeechSynthesisUtterance(text);
    u.lang = ko ? 'ko-KR' : 'en-US'; u.rate = ko ? 0.99 : 0.92; u.pitch = 1;
    var pick = null;
    if (ko) {
      for (var a = 0; a < voices.length; a++) {
        if (/^ko/i.test(voices[a].lang) && /Yuna|Sora|Gyeong|Google 한국의|Korean/i.test(voices[a].name)) { pick = voices[a]; break; }
      }
      if (!pick) for (var b = 0; b < voices.length; b++) { if (/^ko/i.test(voices[b].lang)) { pick = voices[b]; break; } }
    } else {
      for (var i = 0; i < voices.length; i++) {
        var v = voices[i];
        if (/^en[-_]/i.test(v.lang) && /Samantha|Google US English|Aria|Jenny|Zira|Allison|Ava|Serena/i.test(v.name)) { pick = v; break; }
      }
      if (!pick) for (var j = 0; j < voices.length; j++) { if (/^en[-_]US/i.test(voices[j].lang)) { pick = voices[j]; break; } }
      if (!pick) for (var k = 0; k < voices.length; k++) { if (/^en/i.test(voices[k].lang)) { pick = voices[k]; break; } }
    }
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
      '<div class="sub">편입 독해·논리의 <b>배경지식 26주제</b>와 <b>연결어 반전 전략 27·28</b>을 <b>쉬운 한국어 개념 설명</b> · 핵심 어휘 · 논리 빈칸 · 독해 지문으로 한 번에 정리했습니다. 주제마다 통념을 뒤집는 반전 구조가 들어 있습니다.</div>' +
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

    html += studyEntryHTML();

    if (CONN) {
      html += '<a class="cbanner" href="#/conn">' +
        '<span class="cic">27·28</span>' +
        '<span class="ct"><b>' + esc(CONN.ko) + '</b><span>' + esc(CONN.en) + ' · however / yet / nevertheless / on the other hand / conversely</span></span>' +
        '<span class="arw">›</span></a>';
    }

    if (KMU && KMU.topics && KMU.topics.length) {
      html += '<a class="cbanner kmu" href="#/kmu">' +
        '<span class="cic">KM</span>' +
        '<span class="ct"><b>국민대 소재 ' + KMU.topics.length + '</b><span>심리·경제·의약·우주·정치·철학… 분야별 배경지식 · A vs B · 핵심 어휘 ' + KWL.length + '</span></span>' +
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
    var el = ev.target.closest && ev.target.closest('[data-say],[data-sayko],[data-sayen],[data-vbm],[data-bmtopic],[data-bm],[data-submit],[data-retry],.ch');
    if (!el) return;

    if (el.hasAttribute('data-say')) { speak(el.getAttribute('data-say')); return; }
    if (el.hasAttribute('data-sayko')) { speak(el.getAttribute('data-sayko'), 'ko-KR'); return; }
    if (el.hasAttribute('data-sayen')) { speak(el.getAttribute('data-sayen')); return; }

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
    h += '<section class="sec" id="s-bg"><div class="sech"><span class="secn">1</span><span class="sect">배경지식 & 대립 구도</span><span class="secs">개념 · 용어 · 공식</span></div>';

    /* 개념을 쉬운 한국어로 먼저 */
    if (bg.quick) {
      h += '<div class="kq"><div class="kq-k">개념 한눈에</div>' +
        '<p class="kq-line">' + bg.quick.line + '</p>' +
        '<div class="kq-body">' + String(bg.quick.body || '').split(/\n{2,}/).map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div></div>';
    }
    if (bg.daily) h += '<div class="kex"><b>일상 예시</b><span>' + bg.daily + '</span></div>';

    h += '<div class="klab">정확한 정의</div>';
    h += '<p class="lead">' + bg.lead + '</p>';

    /* 하위 개념 용어 사전 */
    if (bg.terms && bg.terms.length) {
      h += '<div class="klab">용어 사전 · 나오는 말이 무슨 뜻인지</div><div class="terms">';
      bg.terms.forEach(function (x) {
        h += '<div class="term"><b>' + x.t + (x.en ? '<em>' + x.en + '</em>' : '') + '</b><span>' + x.d + '</span></div>';
      });
      h += '</div>';
    }

    if (bg.points && bg.points.length) {
      h += '<div class="klab">작동 방식 · 조금 더 깊이</div>';
      h += '<ul class="pts">' + bg.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    }
    if (bg.vs) {
      h += '<div class="vs"><div class="vshead"><div class="vsa">' + bg.vs.titleA + '</div><div class="vsb">' + bg.vs.titleB + '</div></div>';
      (bg.vs.rows || []).forEach(function (r) {
        h += '<div class="vsrow"><div class="vsa"><b>' + r.k + '</b>' + r.a + '</div><div class="vsb"><b>' + r.k + '</b>' + r.b + '</div></div>';
      });
      h += '</div>';
    }

    /* 지문 전개 공식 */
    if (bg.flow) {
      h += '<div class="klab">지문에서는 이렇게 나옵니다 · 통념 → 연결어 → 반전</div>';
      h += '<div class="flow">' +
        '<div class="flow-row flow-a"><span class="flow-i">통념</span><div class="flow-tx">' + bg.flow.a + '</div></div>' +
        '<div class="flow-turn"><span class="ftw">' + bg.flow.turn + '</span><span class="ftl">' + (bg.flow.label || '그러나') + '</span></div>' +
        '<div class="flow-row flow-b"><span class="flow-i">반전</span><div class="flow-tx">' + bg.flow.b + '</div></div>' +
        '</div>';
    }
    if (bg.news) h += '<div class="news"><b>최신 맥락</b><span class="nt">' + bg.news + '</span></div>';
    if (bg.exam) h += '<div class="exam"><b>출제 포인트</b><span class="nt">' + bg.exam + '</span></div>';
    h += '</section>';

    /* ② 어휘 */
    h += '<section class="sec" id="s-vocab"><div class="sech"><span class="secn">2</span><span class="sect">핵심 어휘 · 대립어</span><span class="secs">' + t.vocab.length + '개 · 🔊 발음</span></div>';
    h += '<div class="vocab-act"><a class="btn soft sm" href="#/cards/t/' + t.id + '">' + IC_CARDS + '이 주제 암기카드로 외우기</a>' +
      '<a class="btn ghost sm" href="#/test/t/' + t.id + '">' + IC_TEST + '실전 테스트</a></div>';
    h += '<div class="vlist">';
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
    h += '<div class="chips"><a class="chip special" href="#/cards/all" style="color:var(--brand-2)">암기카드로 외우기</a>' +
      '<button class="chip special' + (UI.vocabStar ? ' on' : '') + '" id="vstar">북마크한 어휘만 ' + Object.keys(S.vbm).filter(function (k) { return S.vbm[k]; }).length + '</button>' +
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
  function connKoHTML(rows) {
    var out = '<div class="klab">한국어 예문으로 보는 반전</div><div class="kconn">';
    rows.forEach(function (r) {
      if (!r.kex) return;
      out += '<div class="kco"><b>' + r.w + '</b><p>' + r.kex + '</p></div>';
    });
    return out + '</div>';
  }

  function connSampleHTML(d) {
    if (!d) return '';
    return '<div class="kdemo"><div class="kdemo-h">' + esc(d.title || '한 문단으로 보기') + '</div>' +
      '<div class="kdemo-en">' + d.en + '</div>' +
      '<div class="kdemo-ko">' + d.ko + '</div>' +
      (d.note ? '<div class="kdemo-note">' + d.note + '</div>' : '') + '</div>';
  }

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
      '<div class="rtblwrap wide"><table class="rtbl wide"><thead><tr><th>연결어</th><th>기능</th><th>쓰임</th><th>예문</th></tr></thead><tbody>';
    CONN.t27.forEach(function (r) {
      h += '<tr><td class="w">' + r.w + '</td><td class="use">' + r.use + '</td><td class="pos">' + r.pos + '</td><td class="en">' + r.ex + '</td></tr>';
    });
    h += '</tbody></table></div>' + (CONN.note27 ? '<div class="news"><b>포인트</b><span class="nt">' + CONN.note27 + '</span></div>' : '') +
      connSampleHTML(CONN.sample27) + connKoHTML(CONN.t27) + '</section>';

    h += '<section class="sec"><div class="sech"><span class="secn">3</span><span class="sect">28번 · 새 문장에서 대립을 여는 연결어</span><span class="secs">on the other hand / conversely</span></div>' +
      '<div class="rtblwrap wide"><table class="rtbl wide"><thead><tr><th>연결어</th><th>기능</th><th>쓰임</th><th>예문</th></tr></thead><tbody>';
    CONN.t28.forEach(function (r) {
      h += '<tr><td class="w v">' + r.w + '</td><td class="use">' + r.use + '</td><td class="pos">' + r.pos + '</td><td class="en">' + r.ex + '</td></tr>';
    });
    h += '</tbody></table></div>' + (CONN.note28 ? '<div class="news"><b>포인트</b><span class="nt">' + CONN.note28 + '</span></div>' : '') +
      connSampleHTML(CONN.sample28) + connKoHTML(CONN.t28) + '</section>';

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

  /* ── 단어 암기: 암기카드 · 실전 테스트 ─────────────────── */
  var IC_CARDS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="7" width="13" height="13" rx="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7.6 4.4h8.9A3.4 3.4 0 0 1 20 7.8v9.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var IC_TEST = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.2" y="3" width="15.6" height="18" rx="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 8.4h8M8 12.4h8M8 16.4h4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var IC_BACK2 = BACK;

  var VS_KEY = 'rt.study.v1';
  var ST = { miss: {}, wrong: {}, seen: {} };
  try {
    var vsRaw = localStorage.getItem(VS_KEY);
    if (vsRaw) {
      var vsP = JSON.parse(vsRaw);
      ST.miss = vsP.miss || {}; ST.wrong = vsP.wrong || {}; ST.seen = vsP.seen || {};
    }
  } catch (e) {}
  var vsTimer = null;
  function vsSave() {
    clearTimeout(vsTimer);
    vsTimer = setTimeout(function () { try { localStorage.setItem(VS_KEY, JSON.stringify(ST)); } catch (e) {} }, 90);
  }

  var WM = {}, WL = [];
  TOPICS.forEach(function (t) {
    t.vocab.forEach(function (v, i) {
      var k = 't' + t.id + ':' + (i + 1);
      var o = {
        key: k, tid: t.id, tname: t.ko, tcat: t.cat,
        w: v.w, pos: v.pos || '', ko: v.ko || '', syn: v.syn || '', ant: v.ant || '', ex: v.ex || ''
      };
      WM[k] = o; WL.push(o);
    });
  });

  /* 국민대 소재 어휘 — 같은 암기카드·테스트 흐름을 쓰되 기존 259단어 풀(WL)은 그대로 둔다 */
  var KWL = [];
  if (KMU && KMU.topics) {
    KMU.topics.forEach(function (t) {
      (t.vocab || []).forEach(function (v, i) {
        var k = 'k' + t.id + ':' + (i + 1);
        WM[k] = {
          key: k, tid: t.id, tname: '국민대 ' + t.ko, tcat: 'kmu', deck: 'kmu',
          label: 'K' + pad2(t.id) + ' ' + t.ko,
          w: v.w, pos: v.pos || '', ko: v.ko || '', syn: v.syn || '', ant: v.ant || '',
          ex: v.ex || '', nu: v.nuance || ''
        };
        KWL.push(k);
      });
    });
  }
  function liveCount(map) {
    var n = 0;
    Object.keys(map).forEach(function (k) { if (map[k] && WM[k]) n++; });
    return n;
  }
  function reviewKeys() {
    var s = {};
    Object.keys(ST.miss).forEach(function (k) { if (WM[k]) s[k] = 1; });
    Object.keys(ST.wrong).forEach(function (k) { if (WM[k]) s[k] = 1; });
    return Object.keys(s);
  }
  function shuf(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function topPage() {
    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
    catch (e) { try { window.scrollTo(0, 0); } catch (e2) {} }
  }
  function plain(s) { return String(s == null ? '' : s).replace(/<[^>]+>/g, ''); }

  function scopeKeys(scope, arg) {
    if (scope === 't') {
      var t = topicById(+arg);
      if (!t) return [];
      return t.vocab.map(function (v, i) { return 't' + t.id + ':' + (i + 1); });
    }
    if (scope === 'kt') {
      var kt = ktById(+arg);
      if (!kt) return [];
      return kt.vocab.map(function (v, i) { return 'k' + kt.id + ':' + (i + 1); });
    }
    if (scope === 'kmu') return KWL.slice();
    if (scope === 'review') return shuf(reviewKeys());
    var all = WL.map(function (w) { return w.key; });
    return scope === 'rand' ? shuf(all) : all;
  }
  function scopeLabel(scope, arg) {
    if (scope === 't') { var t = topicById(+arg); return t ? (pad2(t.id) + ' ' + t.ko) : '주제'; }
    if (scope === 'kt') { var kt = ktById(+arg); return kt ? ('K' + pad2(kt.id) + ' ' + kt.ko) : '국민대 소재'; }
    if (scope === 'kmu') return '국민대 소재 전체 ' + KWL.length + '단어';
    if (scope === 'review') return '모르는·틀린 단어';
    if (scope === 'rand') return '랜덤 259단어';
    return '전체 259단어';
  }

  /* ── 문제 생성 (스포일러 없이 5지선다) ─────────────────── */
  function hstr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function squeeze(s) { return String(s).replace(/\s+/g, ''); }
  function koClash(a, b) {
    var x = squeeze(a), y = squeeze(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
  }
  function rxEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function nearSyn(a, b) {
    var aw = String(a.w).toLowerCase(), bw = String(b.w).toLowerCase();
    var ra = (a.syn + ' ' + a.ant).toLowerCase(), rb = (b.syn + ' ' + b.ant).toLowerCase();
    try {
      if (new RegExp('\\b' + rxEsc(bw) + '\\b', 'i').test(ra)) return true;
      if (new RegExp('\\b' + rxEsc(aw) + '\\b', 'i').test(rb)) return true;
    } catch (e) {}
    return false;
  }

  function assemble(q) {
    if (!q || !q.choices || q.choices.length !== 5) return null;
    var idx = -1, seen = {};
    for (var i = 0; i < q.choices.length; i++) {
      var c = q.choices[i];
      var k = squeeze(c.tx).toLowerCase();
      if (seen[k]) return null;
      seen[k] = 1;
      if (c.ok) { if (idx >= 0) return null; idx = i; }
    }
    if (idx < 0) return null;
    q.answer = idx;
    q.en = !!q.en;
    return q;
  }

  function basePos(p) { return String(p || '').split('/')[0].replace(/\s/g, '').replace(/\.$/, '') + '.'; }
  function mkMeaning(w) {
    var opts = [{ tx: w.ko, ok: true }];
    var seen = {};
    seen[squeeze(w.ko).toLowerCase()] = 1;
    var pool = shuf(WL);
    var bp = basePos(w.pos);
    for (var i = 0; i < pool.length && opts.length < 5; i++) {
      var d = pool[i];
      if (d.key === w.key) continue;
      if (basePos(d.pos) !== bp) continue;
      if (String(d.w).toLowerCase() === String(w.w).toLowerCase()) continue;
      if (koClash(d.ko, w.ko)) continue;
      if (nearSyn(w, d)) continue;
      var kk = squeeze(d.ko).toLowerCase();
      if (seen[kk]) continue;
      seen[kk] = 1;
      opts.push({ tx: d.ko, ok: false });
    }
    if (opts.length < 5) {
      pool = shuf(WL);
      for (var j = 0; j < pool.length && opts.length < 5; j++) {
        var d2 = pool[j];
        if (d2.key === w.key) continue;
        if (String(d2.w).toLowerCase() === String(w.w).toLowerCase()) continue;
        if (koClash(d2.ko, w.ko)) continue;
        if (nearSyn(w, d2)) continue;
        var kk2 = squeeze(d2.ko).toLowerCase();
        if (seen[kk2]) continue;
        seen[kk2] = 1;
        opts.push({ tx: d2.ko, ok: false });
      }
    }
    if (opts.length < 5) return null;
    return assemble({
      kind: 'meaning', stem: '다음 단어의 뜻으로 가장 적절한 것은?',
      word: w.w, pos: w.pos, choices: shuf(opts)
    });
  }

  function formRe(word) {
    var stem = rxEsc(word);
    var alt = [stem + '(?:s|es|ed|d|ing|ly|ion|ive|al)?'];
    if (/e$/.test(word)) alt.push(rxEsc(word.slice(0, -1)) + '(?:ing|ed|es|ion|ive|ely|al)');
    if (/y$/.test(word)) alt.push(rxEsc(word.slice(0, -1)) + '(?:ies|ied|ying|ier|iest)');
    return new RegExp('\\b(?:' + alt.join('|') + ')\\b', 'i');
  }

  function mkBlank(w) {
    if (/\s/.test(w.w)) return null;
    if (!/^(n\.|v\.|adj\.)$/.test(w.pos)) return null;
    var m = formRe(w.w).exec(w.ex);
    if (!m) return null;
    var hit = m[0];
    var opts = [{ tx: w.w, ok: true }];
    var seen = {}; seen[String(w.w).toLowerCase()] = 1;
    var pool = shuf(WL);
    for (var i = 0; i < pool.length && opts.length < 5; i++) {
      var d = pool[i];
      if (d.key === w.key) continue;
      if (d.pos !== w.pos) continue;
      if (/\s/.test(d.w)) continue;
      if (koClash(d.ko, w.ko)) continue;
      if (nearSyn(w, d)) continue;
      if (seen[String(d.w).toLowerCase()]) continue;
      if (new RegExp('\\b' + rxEsc(d.w) + '\\b', 'i').test(w.ex)) continue;
      seen[String(d.w).toLowerCase()] = 1;
      opts.push({ tx: d.w, ok: false });
    }
    if (opts.length < 5) return null;
    var idx = w.ex.indexOf(hit);
    if (idx < 0) return null;
    var sent = esc(w.ex.slice(0, idx)) + '<span class="blk">(&nbsp;&nbsp;&nbsp;&nbsp;)</span>' + esc(w.ex.slice(idx + hit.length));
    return assemble({
      kind: 'blank', stem: '빈칸 (    )에 들어갈 단어로 가장 적절한 것은?',
      word: w.w, pos: w.pos, sent: sent, en: true, choices: shuf(opts)
    });
  }

  function synTokens(w) {
    return String(w.syn).split(/[,;/]/).map(function (s) { return s.trim(); })
      .filter(function (s) { return s && s.length > 1 && !/\s/.test(s); });
  }
  function mkSynonym(w) {
    if (/\s/.test(w.w)) return null;
    var toks = synTokens(w);
    if (!toks.length) return null;
    var correct = toks[0];
    var bad = (w.syn + ' ' + w.ant + ' ' + w.ko).toLowerCase();
    var opts = [{ tx: correct, ok: true }];
    var seen = {}; seen[correct.toLowerCase()] = 1; seen[String(w.w).toLowerCase()] = 1;
    var pool = shuf(WL);
    for (var i = 0; i < pool.length && opts.length < 5; i++) {
      var d = pool[i];
      if (d.key === w.key) continue;
      if (/\s/.test(d.w)) continue;
      var lw = String(d.w).toLowerCase();
      if (lw === String(w.w).toLowerCase() || lw === correct.toLowerCase()) continue;
      if (seen[lw]) continue;
      seen[lw] = 1;
      if (new RegExp('\\b' + rxEsc(lw) + '\\b', 'i').test(bad)) continue;
      if (new RegExp('\\b' + rxEsc(String(w.w).toLowerCase()) + '\\b', 'i').test((d.syn + ' ' + d.ant).toLowerCase())) continue;
      if (koClash(d.ko, w.ko)) continue;
      opts.push({ tx: d.w, ok: false });
    }
    if (opts.length < 5) return null;
    return assemble({
      kind: 'syn', stem: '밑줄 친 단어와 의미가 가장 가까운 것은?',
      word: w.w, pos: w.pos, en: true, choices: shuf(opts)
    });
  }

  function makeQ(key) {
    var w = WM[key];
    if (!w) return null;
    var r = hstr(key) % 100, q = null;
    if (r < 50) q = mkMeaning(w);
    else if (r < 80) q = mkBlank(w) || mkMeaning(w);
    else q = mkSynonym(w) || mkMeaning(w);
    if (!q) return null;
    q.key = key;
    return q;
  }
  function buildQs(keys) {
    var out = [];
    keys.forEach(function (k) { var q = makeQ(k); if (q) out.push(q); });
    return out;
  }

  /* ── 진입 카드 (홈) ────────────────────────────────────── */
  function studyEntryHTML() {
    var rk = liveCount(ST.miss), wk = liveCount(ST.wrong);
    var rv = reviewKeys().length;
    var h = '<section class="studyentry">';
    h += '<div class="se-top"><span class="se-k">VOCAB DRILL</span><b>259개 핵심 어휘 외우기</b></div>';
    h += '<div class="se-row">';
    h += '<a class="se-btn" href="#/study/cards"><span class="ic">' + IC_CARDS + '</span><b>암기카드</b><span>모르겠어요 · 알겠어요</span></a>';
    h += '<a class="se-btn alt" href="#/study/test"><span class="ic">' + IC_TEST + '</span><b>실전 테스트</b><span>5지선다 · 스포일러 없이</span></a>';
    h += '</div>';
    h += '<div class="se-meta"><span>모르는 단어 <b>' + rk + '</b></span><span class="dot">·</span><span>틀린 단어 <b>' + wk + '</b></span>' +
      (rv ? '<a href="#/review">복습 ' + rv + '개 ›</a>' : '') + '</div>';
    h += '</section>';
    return h;
  }

  /* ── 암기·시험 범위 선택 화면 ───────────────────────────── */
  var UMODE = 'cards';
  function renderStudy(mode) {
    if (mode === 'cards' || mode === 'test') UMODE = mode;
    var m = UMODE;
    var rv = reviewKeys().length;
    var h = '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>';
    h += '<header class="dhead"><div class="dnum">VOCAB DRILL</div><h1>단어 암기</h1>' +
      '<div class="den">26 topics · ' + WL.length + ' words</div>' +
      '<div class="dpills"><span class="pill b">암기카드</span><span class="pill">실전 5지선다</span>' +
      '<span class="pill ' + (rv ? 'a' : '') + '">복습 대기 ' + rv + '</span></div></header>';

    h += '<div class="seg">' +
      '<button class="seg-b' + (m === 'cards' ? ' on' : '') + '" data-st-mode="cards">암기카드</button>' +
      '<button class="seg-b' + (m === 'test' ? ' on' : '') + '" data-st-mode="test">실전 테스트</button></div>';
    h += '<p class="seghint">' + (m === 'cards'
      ? '앞면 단어를 보고 뜻을 떠올린 뒤 <b>뜻 보기</b> → <b>모르겠어요 / 알겠어요</b>. 모른 단어는 복습 목록에 자동으로 쌓입니다.'
      : '실제 시험처럼 5지선다로 풀고 <b>제출할 때 한 번에 채점</b>합니다. 풀이 중에는 정답이 보이지 않습니다.') + '</p>';

    var base = m === 'cards' ? '#/cards/' : '#/test/';

    h += '<section class="sec"><div class="sech"><span class="secn">1</span><span class="sect">범위</span><span class="secs">' + (m === 'cards' ? '카드로 외우기' : '시험처럼 풀기') + '</span></div><div class="scopes">';

    if (m === 'cards') {
      h += '<a class="scope" href="' + base + 'all"><span class="sc-ic b">' + IC_CARDS + '</span><span class="sc-t"><b>전체 259단어</b><span>26개 주제 순서대로</span></span><span class="arw">›</span></a>';
    } else {
      h += '<div class="scope"><span class="sc-ic v">' + IC_TEST + '</span><span class="sc-t"><b>전체 259단어</b><span>무작위로 뽑아 실전처럼</span></span>' +
        '<span class="sc-btns"><a href="' + base + 'all/20">20문항</a><a href="' + base + 'all/40">40문항</a></span></div>';
    }

    h += '<a class="scope" href="' + base + 'rand"><span class="sc-ic">⇄</span><span class="sc-t"><b>랜덤 섞기</b><span>259단어를 무작위 순서로</span></span><span class="arw">›</span></a>';

    if (rv) {
      h += '<a class="scope" href="' + base + 'review"><span class="sc-ic a">↺</span><span class="sc-t"><b>모르는·틀린 단어만 복습</b><span>저장된 ' + rv + '개</span></span><span class="arw">›</span></a>';
    } else {
      h += '<div class="scope off"><span class="sc-ic">↺</span><span class="sc-t"><b>모르는·틀린 단어만 복습</b><span>아직 없습니다</span></span></div>';
    }
    h += '</div></section>';

    h += '<section class="sec"><div class="sech"><span class="secn">2</span><span class="sect">주제별</span><span class="secs">1~26 · 각 10단어</span></div><div class="tgrid">';
    TOPICS.forEach(function (t) {
      h += '<a class="trow-l" href="' + base + 't/' + t.id + '"><span class="n">' + pad2(t.id) + '</span><span class="nm">' + esc(t.ko) + '</span><span class="c">' + t.vocab.length + '</span></a>';
    });
    h += '</div></section>';

    if (KMU && KMU.topics && KMU.topics.length) {
      var kbase = m === 'cards' ? '#/cards/kmu' : '#/test/kmu/20';
      h += '<section class="sec"><div class="sech"><span class="secn">3</span><span class="sect">국민대 소재</span><span class="secs">' + KMU.topics.length + '소재 · ' + KWL.length + '단어</span></div>' +
        '<div class="scopes"><a class="scope" href="' + kbase + '"><span class="sc-ic a">K</span><span class="sc-t"><b>국민대 소재 ' + KWL.length + '단어</b><span>분야별 배경지식 어휘 · ' + (m === 'cards' ? '카드로 외우기' : '20문항 실전처럼') + '</span></span><span class="arw">›</span></a></div>' +
        '<div class="seghint">소재별로 좁혀 외우려면 <a href="#/kmu" style="color:var(--brand-2);font-weight:700">국민대 소재 30</a>에서 카드의 암기 버튼을 쓰세요.</div></section>';
    }

    h += '<div class="study-links"><a href="#/review">모르는·틀린 단어 보기 ›</a><a href="#/vocab">어휘 모아보기 ›</a></div>';

    $('#app').innerHTML = h;
    paintHead();
  }

  /* ── 암기카드 세션 ─────────────────────────────────────── */
  var CARD = null;
  var cardBusy = false;

  function startCardsKeys(keys, title) {
    if (!keys || !keys.length) return;
    document.body.classList.add('studying');
    CARD = { keys: keys, i: 0, rev: false, know: 0, miss: [], title: title || '암기카드' };
    cardBusy = false;
    renderCardsScreen();
  }

  function renderCards(scope, arg) {
    var keys = scopeKeys(scope, arg);
    if (!keys.length) { renderStudyEmpty('cards'); return; }
    startCardsKeys(keys, scopeLabel(scope, arg));
  }

  function wordFontSize(word) {
    var L = 0;
    String(word).split(/\s+/).forEach(function (p) { if (p.length > L) L = p.length; });
    if (L <= 6) return 46;
    if (L <= 9) return 40;
    if (L <= 12) return 33;
    if (L <= 16) return 27;
    return 22;
  }

  function cardFaceHTML() {
    var w = WM[CARD.keys[CARD.i]];
    if (!w) return '';
    if (!CARD.rev) {
      return '<div class="cf-front">' +
        '<div class="cf-pos">' + esc(w.pos) + '</div>' +
        '<div class="cf-word" style="font-size:' + wordFontSize(w.w) + 'px">' + esc(w.w) + '</div>' +
        '<button class="cf-spk" data-say="' + esc(w.w) + '" aria-label="발음 듣기">' + SPK + '</button>' +
        '<div class="cf-tap">카드를 눌러 뜻 보기</div>' +
        '</div>';
    }
    var ex = exHTML(w.ex, w.w);
    return '<div class="cf-back">' +
      '<div class="cf-word sm" style="font-size:' + (wordFontSize(w.w) > 30 ? 26 : 22) + 'px">' + esc(w.w) + '</div>' +
      '<div class="cf-ko">' + esc(w.ko) + '</div>' +
      (w.nu ? '<div class="cf-nu">' + esc(w.nu) + '</div>' : '') +
      '<div class="cf-topic">' + esc(w.label || (pad2(w.tid) + ' ' + w.tname)) + '</div>' +
      (ex ? '<div class="cf-ex">' + ex + '</div>' : '') +
      '<div class="cf-meta">' +
      (w.syn ? '<span class="syn"><b>SYN</b> ' + esc(w.syn) + '</span>' : '') +
      (w.ant ? '<span class="ant"><b>ANT</b> ' + esc(w.ant) + '</span>' : '') +
      '</div></div>';
  }

  function renderCardsScreen() {
    var n = CARD.keys.length;
    var h = '<div class="sttop">' +
      '<button class="stback" id="cfQuit">' + IC_BACK2 + '그만하기</button>' +
      '<div class="stcount"><span id="cfCount"><b>1</b> / ' + n + '</span></div></div>' +
      '<div class="stbar"><i id="cfBar" style="width:0%"></i></div>' +
      '<div class="cfwrap"><div class="cf" id="cf"></div></div>' +
      '<p class="cfhint" id="cfHint"></p>' +
      '<div class="stfoot"><div class="stfoot-in" id="cfFoot"></div></div>';
    $('#app').innerHTML = h;
    topPage();
    var q = $('#cfQuit');
    if (q) q.addEventListener('click', function () { quitCards(); });
    var cf = $('#cf');
    if (cf) cf.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-say]')) return;
      if (!CARD.rev) cardReveal();
    });
    paintCardBody();
  }

  function paintCardBody() {
    if (!CARD) return;
    var n = CARD.keys.length, i = CARD.i;
    var cf = $('#cf');
    if (!cf) return;
    cf.innerHTML = cardFaceHTML();
    cf.classList.toggle('rev', !!CARD.rev);
    var cnt = $('#cfCount');
    if (cnt) cnt.innerHTML = '<b>' + Math.min(i + 1, n) + '</b> / ' + n;
    var bar = $('#cfBar');
    if (bar) bar.style.width = Math.round(i / n * 100) + '%';
    var hint = $('#cfHint');
    if (hint) hint.innerHTML = CARD.rev
      ? '<kbd>.</kbd> 모르겠어요 · <kbd>→</kbd> 알겠어요'
      : '<kbd>Space</kbd> 뜻 보기';
    var foot = $('#cfFoot');
    if (!foot) return;
    if (!CARD.rev) {
      foot.innerHTML = '<button class="btn primary wide" id="cfShow">뜻 보기</button>';
      var b = $('#cfShow');
      if (b) b.addEventListener('click', function () { cardReveal(); });
    } else {
      foot.innerHTML = '<button class="cfb miss" id="cfMiss"><span>모르겠어요</span><kbd>.</kbd></button>' +
        '<button class="cfb know" id="cfKnow"><span>알겠어요</span><kbd>→</kbd></button>';
      var bm = $('#cfMiss'), bk = $('#cfKnow');
      if (bm) bm.addEventListener('click', function () { rateCard(false); });
      if (bk) bk.addEventListener('click', function () { rateCard(true); });
    }
  }

  function withTurn(fn) {
    if (cardBusy) return;
    cardBusy = true;
    var cf = $('#cf');
    if (!cf) { fn(); cardBusy = false; return; }
    cf.classList.add('turn');
    setTimeout(function () {
      fn();
      if (cf) cf.classList.remove('turn');
      cardBusy = false;
    }, 135);
  }

  function cardReveal() {
    if (!CARD || CARD.rev || cardBusy) return;
    CARD.rev = true;
    withTurn(paintCardBody);
  }

  function rateCard(ok) {
    if (!CARD || !CARD.rev || cardBusy) return;
    var k = CARD.keys[CARD.i];
    var now = Date.now();
    if (ok) {
      CARD.know++;
      delete ST.miss[k];
      ST.seen[k] = now;
    } else {
      CARD.miss.push(k);
      ST.miss[k] = now;
    }
    vsSave();
    CARD.i++;
    CARD.rev = false;
    if (CARD.i >= CARD.keys.length) { finishCards(false); return; }
    withTurn(paintCardBody);
  }

  function quitCards() {
    if (!CARD) return;
    if (CARD.i <= 0) { location.hash = '#/study/cards'; return; }
    finishCards(true);
  }

  function finishCards(quit) {
    var n = CARD.keys.length, done = CARD.i, know = CARD.know, miss = CARD.miss.slice();
    document.body.classList.remove('studying');
    var pct = done ? Math.round(know / done * 100) : 0;
    var h = '<div class="res">';
    h += '<div class="backrow"><a class="back" href="#/study/cards">' + BACK + '단어 암기</a></div>';
    h += '<div class="rescard">';
    h += '<div class="res-k">' + (quit ? '중간에 그만뒀어요' : '암기카드 완료') + '</div>';
    h += '<div class="res-score">' + know + '<em>/' + done + '</em></div>';
    h += '<div class="res-sub">' + esc(CARD.title) + ' · 알겠어요 ' + know + ' · 모르겠어요 ' + miss.length + '</div>';
    h += '<div class="resbar"><i class="s" style="width:' + pct + '%"></i><i class="n" style="width:' + (100 - pct) + '%"></i></div>';

    h += '<div class="res-acts">';
    if (miss.length) h += '<button class="btn primary" id="resCardsAgain">모른 단어 ' + miss.length + '개 다시 외우기</button>';
    if (miss.length) h += '<a class="btn soft" href="#/test/review">실전 테스트로 확인</a>';
    h += '<button class="btn ghost" id="resCardsRestart">같은 범위 처음부터</button>';
    h += '<a class="btn ghost" href="#/study/cards">범위 다시 고르기</a>';
    h += '</div></div>';

    if (miss.length) {
      h += '<section class="sec"><div class="sech"><span class="secn">!</span><span class="sect">모른 단어</span><span class="secs">' + miss.length + '개 · 복습 목록에 저장됨</span></div><div class="wlist">';
      miss.forEach(function (k) { h += wordLineHTML(WM[k]); });
      h += '</div></section>';
    } else if (done) {
      h += '<section class="sec"><div class="empty"><b>모르는 단어가 없습니다</b>실전 테스트로 확인해 보세요.</div></section>';
    }
    h += '</div>';
    $('#app').innerHTML = h;
    topPage();
    var keysCache = CARD.keys.slice();
    var titleCache = CARD.title;
    var a1 = $('#resCardsAgain'); if (a1) a1.addEventListener('click', function () { startCardsKeys(miss.slice(), '모른 단어 다시'); });
    var a2 = $('#resCardsRestart'); if (a2) a2.addEventListener('click', function () { startCardsKeys(keysCache, titleCache); });
    CARD = null;
    paintHead();
  }

  function wordLineHTML(w, extra) {
    if (!w) return '';
    return '<div class="wli">' +
      '<div class="wl-h"><b>' + esc(w.w) + '</b><span class="pos">' + esc(w.pos) + '</span>' +
      '<span class="t">' + esc(w.label || (pad2(w.tid) + ' ' + w.tname)) + '</span></div>' +
      '<div class="wl-k">' + esc(w.ko) + '</div>' +
      (extra ? '<div class="wl-x">' + extra + '</div>' : '') +
      '<button class="spk mini" data-say="' + esc(w.w) + '" aria-label="발음 듣기">' + SPK + '</button>' +
      '</div>';
  }

  /* ── 실전 테스트 세션 ───────────────────────────────────── */
  var TEST = null, clockInt = null;
  function stopClock() { if (clockInt) { clearInterval(clockInt); clockInt = null; } }
  function startClock() {
    stopClock();
    if (!TEST) return;
    var t0 = TEST.t0;
    clockInt = setInterval(function () {
      var el = document.getElementById('tclock');
      if (!el || !TEST) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      el.textContent = pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
    }, 1000);
  }

  function renderTest(scope, arg, cnt) {
    var keys = scopeKeys(scope, arg);
    var n = cnt ? parseInt(cnt, 10) : 0;
    if (scope === 'all' || scope === 'rand' || scope === 'kmu') {
      keys = shuf(keys).slice(0, n > 0 ? n : 20);
    } else if (keys.length > 40) {
      keys = shuf(keys).slice(0, 40);
    }
    var qs = buildQs(keys);
    if (!qs.length) { renderStudyEmpty('test'); return; }
    startTestQs(shuf(qs), scopeLabel(scope, arg));
  }

  function startTestQs(qs, title) {
    document.body.classList.add('studying');
    TEST = { qs: qs, picks: {}, confirm: false, t0: Date.now(), title: title || '실전 테스트' };
    renderTestScreen();
  }

  function renderTestScreen() {
    var qs = TEST.qs, n = qs.length;
    var h = '<div class="sttop">' +
      '<button class="stback" id="tQuit">' + IC_BACK2 + '그만두기</button>' +
      '<div class="stcount"><span id="tclock">00:00</span><span class="stdot">·</span><b id="tans">0</b>/' + n + ' 응답</div></div>' +
      '<div class="stbar"><i id="tbar" style="width:0%"></i></div>';
    h += '<div class="paper"><header class="paper-h"><div class="paper-k">VOCABULARY TEST</div>' +
      '<h1>' + esc(TEST.title) + '</h1>' +
      '<div class="paper-meta">' + n + '문항 · 5지선다 · 제출할 때 한 번에 채점</div></header>';
    qs.forEach(function (q, i) { h += testQHTML(q, i); });
    h += '</div>';
    h += '<div class="stfoot"><div class="stfoot-in test"><div class="tf-n"><b id="tfn">0</b> / ' + n + ' 응답</div>' +
      '<button class="btn primary" id="tSubmit">채점하기</button></div></div>';
    $('#app').innerHTML = h;
    topPage();
    $$('.tch').forEach(function (b) {
      b.addEventListener('click', function () { pickChoice(+b.getAttribute('data-q'), +b.getAttribute('data-c')); });
    });
    var sb = $('#tSubmit');
    if (sb) sb.addEventListener('click', function () { trySubmit(); });
    var qb = $('#tQuit');
    if (qb) qb.addEventListener('click', function () { quitTest(); });
    startClock();
  }

  function testQHTML(q, i) {
    var kind = q.kind === 'blank' ? '문맥 빈칸' : (q.kind === 'syn' ? '동의어' : '뜻 고르기');
    var h = '<section class="tq" id="tq' + i + '">';
    h += '<div class="tq-h"><span class="tq-n">' + pad2(i + 1) + '</span><span class="tq-type">' + kind + '</span>' +
      '<span class="tq-ok" id="tqok' + i + '" hidden>응답</span></div>';
    h += '<div class="tq-stem">' + esc(q.stem) + '</div>';
    if (q.kind === 'blank') h += '<div class="tq-sent">' + q.sent + '</div>';
    else h += '<div class="tq-word">' + (q.kind === 'syn' ? '<em>' + esc(q.word) + '</em>' : esc(q.word)) + '</div>';
    h += '<div class="tq-chs">';
    q.choices.forEach(function (c, ci) {
      h += '<button class="tch ' + (q.en ? 'en' : 'ko') + '" data-q="' + i + '" data-c="' + ci + '">' +
        '<span class="n2">' + NUM[ci] + '</span><span class="tx">' + esc(c.tx) + '</span></button>';
    });
    h += '</div></section>';
    return h;
  }

  function pickChoice(qi, ci) {
    if (!TEST) return;
    TEST.picks[qi] = ci;
    var sec = document.getElementById('tq' + qi);
    if (sec) {
      $$('.tch', sec).forEach(function (b, bi) { b.classList.toggle('sel', bi === ci); });
    }
    var ok = document.getElementById('tqok' + qi);
    if (ok) ok.hidden = false;
    var answered = Object.keys(TEST.picks).length, total = TEST.qs.length;
    var e1 = document.getElementById('tans'); if (e1) e1.textContent = answered;
    var e2 = document.getElementById('tfn'); if (e2) e2.textContent = answered;
    var bar = document.getElementById('tbar'); if (bar) bar.style.width = Math.round(answered / total * 100) + '%';
    if (TEST.confirm) {
      TEST.confirm = false;
      var sb = document.getElementById('tSubmit'); if (sb) sb.textContent = '채점하기';
      var tf = document.querySelector('.tf-n');
      if (tf) tf.innerHTML = '<b id="tfn">' + answered + '</b> / ' + total + ' 응답';
    }
  }

  function trySubmit() {
    if (!TEST) return;
    var answered = Object.keys(TEST.picks).length, total = TEST.qs.length;
    if (answered < total && !TEST.confirm) {
      TEST.confirm = true;
      var left = total - answered;
      var sb = document.getElementById('tSubmit');
      if (sb) sb.textContent = '그래도 채점';
      var tf = document.querySelector('.tf-n');
      if (tf) tf.innerHTML = '<span class="tf-warn">' + left + '문항 비어 있음</span>';
      toast(left + '문항이 비어 있습니다. 한 번 더 누르면 채점합니다');
      return;
    }
    gradeTest();
  }

  function quitTest() {
    if (!TEST) return;
    var answered = Object.keys(TEST.picks).length;
    if (answered && !TEST.confirm) {
      TEST.confirm = true;
      var qb = document.getElementById('tQuit');
      if (qb) qb.innerHTML = '한 번 더 누르면 나갑니다';
      toast('답한 내용은 저장되지 않습니다. 한 번 더 누르면 나갑니다');
      return;
    }
    TEST = null; stopClock();
    document.body.classList.remove('studying');
    location.hash = '#/study/test';
  }

  function gradeTest() {
    var qs = TEST.qs, ok = 0, wrong = [], now = Date.now();
    qs.forEach(function (q, i) {
      var p = TEST.picks[i];
      if (p === q.answer) { ok++; delete ST.wrong[q.key]; }
      else { wrong.push({ q: q, p: (p == null ? null : p) }); ST.wrong[q.key] = now; }
    });
    vsSave();
    stopClock();
    var title = TEST.title, scopeArg = TEST.scopeArg;
    document.body.classList.remove('studying');
    var n = qs.length, pct = Math.round(ok / n * 100);

    var h = '<div class="res">';
    h += '<div class="backrow"><a class="back" href="#/study/test">' + BACK + '단어 암기</a></div>';
    h += '<div class="rescard">';
    h += '<div class="res-k">실전 테스트 결과</div>';
    h += '<div class="res-score">' + ok + '<em>/' + n + '</em></div>';
    h += '<div class="res-sub">' + pct + '% · ' + (wrong.length ? ('틀린 단어 ' + wrong.length + '개') : '전부 맞았습니다') + '</div>';
    h += '<div class="resbar"><i class="s" style="width:' + pct + '%"></i><i class="n" style="width:' + (100 - pct) + '%"></i></div>';
    h += '<div class="res-acts">';
    if (wrong.length) h += '<button class="btn primary" id="resTestAgain">틀린 단어 ' + wrong.length + '개 바로 다시 풀기</button>';
    h += '<button class="btn ghost" id="resTestNew">새 세트 풀기</button>';
    if (wrong.length) h += '<a class="btn soft" href="#/cards/review">틀린 단어 암기카드로</a>';
    h += '<a class="btn ghost" href="#/study/test">범위 다시 고르기</a>';
    h += '</div></div>';

    if (wrong.length) {
      h += '<section class="sec"><div class="sech"><span class="secn">!</span><span class="sect">틀린 단어</span><span class="secs">' + wrong.length + '개 · 복습 목록에 저장됨</span></div><div class="wlist">';
      wrong.forEach(function (row) {
        var q = row.q;
        var mine = row.p == null ? '무응답' : (q.choices[row.p] ? q.choices[row.p].tx : '무응답');
        var extra = (q.kind === 'blank' && q.sent ? '<div class="wl-sent">' + q.sent + '</div>' : '') +
          '<span class="ans-ok">정답 ' + NUM[q.answer] + ' ' + esc(q.choices[q.answer].tx) + '</span>' +
          ' <span class="ans-ng">내 답 ' + (row.p == null ? '무응답' : NUM[row.p] + ' ' + esc(mine)) + '</span>';
        h += wordLineHTML(WM[q.key], extra);
      });
      h += '</div></section>';
    }
    h += '</div>';
    $('#app').innerHTML = h;
    topPage();

    var wrongKeys = wrong.map(function (r) { return r.q.key; });
    var a1 = $('#resTestAgain');
    if (a1) a1.addEventListener('click', function () { var ks = wrongKeys.slice(); var qq = buildQs(ks); if (qq.length) startTestQs(qq, '틀린 단어 다시'); });
    var a2 = $('#resTestNew');
    if (a2) a2.addEventListener('click', function () { location.hash = '#/study/test'; });
    TEST = null;
    paintHead();
  }

  function renderStudyEmpty(mode) {
    document.body.classList.remove('studying');
    var h = '<div class="res">';
    h += '<div class="backrow"><a class="back" href="#/study/' + (mode === 'test' ? 'test' : 'cards') + '">' + BACK + '단어 암기</a></div>';
    h += '<div class="rescard"><div class="empty"><b>복습할 단어가 없습니다</b>암기카드에서 <b>모르겠어요</b>를 누르거나 실전 테스트에서 틀리면 여기에 쌓입니다.</div>' +
      '<div class="res-acts"><a class="btn primary" href="#/' + (mode === 'test' ? 'test' : 'cards') + '/all">전체 259단어로 시작</a>' +
      '<a class="btn ghost" href="#/study/' + (mode === 'test' ? 'cards' : 'test') + '">' + (mode === 'test' ? '암기카드로' : '실전 테스트로') + '</a></div></div></div>';
    $('#app').innerHTML = h;
    topPage();
    paintHead();
  }

  /* ── 복습 목록 ─────────────────────────────────────────── */
  function renderReview() {
    var mk = Object.keys(ST.miss).filter(function (k) { return WM[k]; }).sort(function (a, b) { return ST.miss[b] - ST.miss[a]; });
    var wk = Object.keys(ST.wrong).filter(function (k) { return WM[k]; }).sort(function (a, b) { return ST.wrong[b] - ST.wrong[a]; });
    var all = reviewKeys();

    var h = '<div class="backrow"><a class="back" href="#/">' + BACK + '주제 목록</a></div>';
    h += '<header class="dhead"><div class="dnum">REVIEW</div><h1>모르는·틀린 단어</h1>' +
      '<div class="den">' + all.length + ' words saved on this device</div>' +
      '<div class="dpills"><span class="pill a">암기카드 모름 ' + mk.length + '</span><span class="pill">테스트 오답 ' + wk.length + '</span></div></header>';

    h += '<div class="res-acts rev-acts">' +
      (all.length ? '<a class="btn primary" href="#/cards/review">이 단어들 암기카드로</a>' : '') +
      (all.length ? '<a class="btn ghost" href="#/test/review">실전 테스트로</a>' : '') +
      '</div>';

    if (!all.length) {
      h += '<div class="empty"><b>저장된 단어가 없습니다</b>암기카드에서 모르겠어요를 누르거나 실전 테스트에서 틀리면 여기에 쌓입니다.</div>';
    } else {
      if (mk.length) {
        h += '<section class="sec"><div class="sech"><span class="secn">1</span><span class="sect">암기카드 · 모르겠어요</span><span class="secs">' + mk.length + '개</span></div><div class="wlist">';
        mk.forEach(function (k) { h += wordLineHTML(WM[k]); });
        h += '</div><div class="rev-clear"><button class="btn ghost sm" data-clearmiss="1">이 목록 비우기</button></div></section>';
      }
      if (wk.length) {
        h += '<section class="sec"><div class="sech"><span class="secn">2</span><span class="sect">실전 테스트 · 틀린 단어</span><span class="secs">' + wk.length + '개</span></div><div class="wlist">';
        wk.forEach(function (k) { h += wordLineHTML(WM[k]); });
        h += '</div><div class="rev-clear"><button class="btn ghost sm" data-clearwrong="1">이 목록 비우기</button></div></section>';
      }
    }
    $('#app').innerHTML = h;
    var cm = document.querySelector('[data-clearmiss]');
    if (cm) cm.addEventListener('click', function () { ST.miss = {}; vsSave(); renderReview(); toast('모르는 단어 목록을 비웠습니다'); });
    var cw = document.querySelector('[data-clearwrong]');
    if (cw) cw.addEventListener('click', function () { ST.wrong = {}; vsSave(); renderReview(); toast('틀린 단어 목록을 비웠습니다'); });
    paintHead();
  }

  /* ── 국민대 소재: 분야별 배경지식 30 ────────────────────── */
  var KM_KEY = 'rt.kmu.v1';
  var KS = { seen: {}, known: {} };
  try {
    var ksRaw = localStorage.getItem(KM_KEY);
    if (ksRaw) { var ksP = JSON.parse(ksRaw); KS.seen = ksP.seen || {}; KS.known = ksP.known || {}; }
  } catch (e) {}
  function kmSave() { try { localStorage.setItem(KM_KEY, JSON.stringify(KS)); } catch (e) {} }

  var KF = {}, KT = {}, KOPEN = {};
  (KMU.fields || []).forEach(function (f) { KF[f.id] = f; });
  (KMU.topics || []).forEach(function (t) { KT[t.id] = t; });
  function ktById(id) { return KT[id] || null; }

  function escAttr(s) { return esc(s).replace(/"/g, '&quot;'); }
  function kSentText(t) { return (t.sent || []).map(function (s) { return s.en; }).join(' '); }
  function kSumText(t) { return (t.sum || []).join(' '); }

  function kCounts() {
    var seen = 0, known = 0, list = KMU.topics || [];
    list.forEach(function (t) { if (KS.seen[t.id]) seen++; if (KS.known[t.id]) known++; });
    return { seen: seen, known: known, total: list.length };
  }
  function kStateBtns(id) {
    return '<button class="kck seen' + (KS.seen[id] ? ' on' : '') + '" data-kseen="' + id + '" aria-pressed="' + (KS.seen[id] ? 'true' : 'false') + '">' + (KS.seen[id] ? '✓ 봤음' : '봤음') + '</button>' +
      '<button class="kck known' + (KS.known[id] ? ' on' : '') + '" data-kknown="' + id + '" aria-pressed="' + (KS.known[id] ? 'true' : 'false') + '">' + (KS.known[id] ? '✓ 외움' : '외움') + '</button>';
  }
  function kStateHTML(id) { return '<span class="kstate" data-kst="' + id + '">' + kStateBtns(id) + '</span>'; }
  function kRefreshState(id) {
    $$('[data-kst="' + id + '"]').forEach(function (el) { el.innerHTML = kStateBtns(id); });
    kPaintProgress();
  }
  function kPaintProgress() {
    var c = kCounts();
    var box = document.querySelector('[data-kprog]');
    if (!box) return;
    box.innerHTML = '<span>봤음 <b>' + c.seen + '</b> · 외움 <b>' + c.known + '</b> / ' + c.total + '</span>' +
      '<span class="kprogbar"><i style="width:' + Math.round(c.known / c.total * 100) + '%"></i></span>';
  }

  function kblk(n, title, inner) {
    return '<section class="kblk"><div class="kblk-h"><span class="kblk-n">' + n + '</span><span class="kblk-t">' + title + '</span></div>' + inner + '</section>';
  }

  function kVsHTML(vs) {
    if (!vs) return '';
    var h = '<div class="vs"><div class="vshead"><div class="vsa">' + esc(vs.a) + '</div><div class="vsb">' + esc(vs.b) + '</div></div>';
    (vs.rows || []).forEach(function (r) {
      h += '<div class="vsrow"><div class="vsa"><b>' + esc(r.k) + '</b>' + esc(r.a) + '</div><div class="vsb"><b>' + esc(r.k) + '</b>' + esc(r.b) + '</div></div>';
    });
    return h + '</div>';
  }

  function kVocabHTML(t) {
    var h = '<div class="vlist">';
    (t.vocab || []).forEach(function (v, i) {
      var vid = 'k' + t.id + ':' + (i + 1);
      h += '<div class="vrow"><div class="vtop"><span class="vhead"><span class="vw">' + esc(v.w) + '</span><span class="vpos">' + esc(v.pos) + '</span><span class="vko">' + esc(v.ko) + '</span></span>' +
        '<span class="vact"><button class="spk" data-say="' + escAttr(v.w) + '" aria-label="발음 듣기">' + SPK + '</button>' +
        '<button class="spk" data-vbm="' + vid + '" aria-label="어휘 북마크" style="color:' + (S.vbm[vid] ? 'var(--amber)' : 'var(--text-3)') + ';background:' + (S.vbm[vid] ? 'var(--amber-weak)' : 'var(--surface-3)') + '">' + (S.vbm[vid] ? STAR_ON : STAR) + '</button></span></div>' +
        '<div class="vnu">' + esc(v.nuance) + '</div>' +
        (v.ex ? '<div class="vex">' + exHTML(v.ex, v.w) + '</div>' : '') +
        '</div>';
    });
    return h + '</div>';
  }

  function kBodyHTML(t) {
    var h = '';
    h += kblk(1, '한 줄 정의', '<p class="kdef">' + esc(t.def) + '</p>');
    h += kblk(2, '한국어 개념 설명', '<div class="kconc">' + (t.concept || []).map(function (s) { return '<p>' + esc(s) + '</p>'; }).join('') + '</div>');
    h += kblk(3, 'A vs B 대립 구도', kVsHTML(t.vs));
    h += kblk(4, '핵심 어휘 ' + (t.vocab || []).length + '개', kVocabHTML(t));

    var sents = t.sent || [];
    h += kblk(5, '영어 원문 예상 문장 ' + sents.length + '개',
      '<div class="kengbar"><button class="btn soft sm" data-keng="' + t.id + '" aria-expanded="false">영어 문장 펼치기</button>' +
      '<button class="btn ghost sm" data-sayen="' + escAttr(kSentText(t)) + '">' + SPK + '영어 전체 듣기</button></div>' +
      '<div class="keng" data-kengbox="' + t.id + '" hidden>' +
      sents.map(function (s) {
        return '<div class="kpair"><div class="en"><button class="spk ks" data-say="' + escAttr(s.en) + '" aria-label="발음 듣기">' + SPK + '</button>' + esc(s.en) + '</div>' +
          '<div class="ko">' + esc(s.ko) + '</div></div>';
      }).join('') + '</div>');

    h += kblk(6, '출제 포인트 · 함정', '<ul class="ktrap">' + (t.trap || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>');
    h += kblk(7, '1분 요약', '<div class="ksum">' + (t.sum || []).map(function (s) { return '<p>' + esc(s) + '</p>'; }).join('') +
      '<button class="btn ghost sm" data-sayko="' + escAttr(kSumText(t)) + '">' + SPK + '한국어 요약 듣기</button></div>');

    h += '<div class="kact"><a class="btn soft sm" href="#/cards/kt/' + t.id + '">' + IC_CARDS + '이 소재 어휘 암기카드</a>' +
      '<a class="btn ghost sm" href="#/test/kt/' + t.id + '">' + IC_TEST + '실전 테스트</a></div>';
    return h;
  }

  function kCardHTML(t, open) {
    return '<article class="kcard' + (open ? ' open' : '') + '" id="kc-' + t.id + '" data-kid="' + t.id + '">' +
      '<button class="kc-head" data-kopen="' + t.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<span class="kc-n">' + pad2(t.id) + '</span>' +
      '<span class="kc-t"><b>' + esc(t.ko) + '</b><em>' + esc(t.en) + '</em></span>' +
      '<span class="kfreq ' + (t.freq === '높음' ? 'hi' : 'mid') + '">' + esc(t.freq) + '</span>' +
      '<span class="kc-chev" aria-hidden="true">›</span></button>' +
      '<div class="kc-def">' + esc(t.def) + '</div>' +
      '<div class="kc-staterow">' + kStateHTML(t.id) + '</div>' +
      '<div class="kc-body" data-kbody="' + t.id + '">' + (open ? kBodyHTML(t) : '') + '</div>' +
      '</article>';
  }

  function renderKmu() {
    document.body.classList.remove('studying');
    var c = kCounts();
    var hi = (KMU.topics || []).filter(function (t) { return t.freq === '높음'; }).length;
    var h = '<header class="dhead kmuhead"><div class="dnum">KOOKMIN · 분야별 배경지식</div>' +
      '<h1>국민대 소재 30</h1>' +
      '<div class="den">개념 · A vs B · 핵심 어휘 · 영어 예상 문장</div>' +
      '<div class="dpills"><span class="pill b">' + (KMU.fields || []).length + '개 분야</span><span class="pill">어휘 ' + KWL.length + '개</span>' +
      '<span class="pill a">빈출 높음 ' + hi + '</span><span class="pill g">외움 ' + c.known + '/' + c.total + '</span></div>' +
      '<div class="kprog" data-kprog></div>' +
      '<div class="khelp">한국어 설명은 카드를 펼치면 바로 나오고, 영어 문장은 접혀 있습니다. 시험 전에는 <b>빈도 높음</b>부터 보세요. 빈도 높음은 국민대 동형·기출에 나온 소재이거나 편입 독해 단골입니다.</div>' +
      '<div class="khelp sub">의약·질병 소재는 독해 개념 정리이며 의학적 조언이 아닙니다.</div>' +
      '</header>';

    h += '<div class="chips kchips" id="kfilters">';
    h += '<button class="chip' + (UI.kfield === 'all' ? ' on' : '') + '" data-kfield="all">전체<span class="cnt">' + (KMU.topics || []).length + '</span></button>';
    (KMU.fields || []).forEach(function (f) {
      var n = (KMU.topics || []).filter(function (t) { return t.f === f.id; }).length;
      h += '<button class="chip' + (UI.kfield === f.id ? ' on' : '') + '" data-kfield="' + f.id + '">' + esc(f.name) + '<span class="cnt">' + n + '</span></button>';
    });
    h += '</div>';

    var list = (KMU.topics || []).filter(function (t) { return UI.kfield === 'all' || t.f === UI.kfield; });
    if (!list.length) {
      h += '<div class="empty"><b>해당하는 소재가 없습니다</b>필터를 풀고 다시 보세요.</div>';
    } else {
      if (!list.some(function (t) { return KOPEN[t.id]; })) {
        KOPEN[list[0].id] = 1;
        if (!KS.seen[list[0].id]) { KS.seen[list[0].id] = 1; kmSave(); }
      }
      if (UI.kfield === 'all') {
        (KMU.fields || []).forEach(function (f) {
          var ts = list.filter(function (t) { return t.f === f.id; });
          if (!ts.length) return;
          h += '<div class="ksec"><h3 class="ksech">' + esc(f.name) + '<i></i><span>' + ts.length + '</span></h3>';
          ts.forEach(function (t) { h += kCardHTML(t, !!KOPEN[t.id]); });
          h += '</div>';
        });
      } else {
        list.forEach(function (t) { h += kCardHTML(t, !!KOPEN[t.id]); });
      }
    }

    $('#app').innerHTML = h;
    kPaintProgress();
    topPage();
    paintHead();
  }

  function renderKmuOne(id) {
    var t = ktById(id);
    if (!t) { location.hash = '#/kmu'; return; }
    document.body.classList.remove('studying');
    if (!KS.seen[id]) { KS.seen[id] = 1; kmSave(); }
    var f = KF[t.f] || {};
    var h = '<div class="backrow"><a class="back" href="#/kmu">' + BACK + '국민대 소재 30</a></div>';
    h += '<header class="dhead"><div class="dnum">KOOKMIN · K' + pad2(t.id) + '</div><h1>' + esc(t.ko) + '</h1>' +
      '<div class="den">' + esc(t.en) + '</div>' +
      '<div class="dpills"><span class="pill b">' + esc(f.name || '') + '</span><span class="pill ' + (t.freq === '높음' ? 'a' : '') + '">빈도 ' + esc(t.freq) + '</span></div>' +
      '<div class="kc-staterow">' + kStateHTML(t.id) + '</div></header>';
    h += '<section class="sec">' + kBodyHTML(t) + '</section>';
    h += '<div class="backrow" style="margin-top:18px">';
    if (ktById(id - 1)) h += '<a class="back" href="#/kmu/' + (id - 1) + '">‹ 이전 소재</a>';
    if (ktById(id + 1)) h += '<a class="back" href="#/kmu/' + (id + 1) + '" style="margin-left:auto">다음 소재 ›</a>';
    h += '</div>';
    $('#app').innerHTML = h;
    topPage();
    paintHead();
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-kfield],[data-kopen],[data-kseen],[data-kknown],[data-keng]');
    if (!el) return;
    if (el.hasAttribute('data-kfield')) { UI.kfield = el.getAttribute('data-kfield'); renderKmu(); return; }
    if (el.hasAttribute('data-kopen')) {
      var card = el.closest('.kcard');
      if (!card) return;
      var kid = +el.getAttribute('data-kopen');
      var open = !card.classList.contains('open');
      card.classList.toggle('open', open);
      el.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var body = card.querySelector('[data-kbody]');
        var kt = ktById(kid);
        if (body && kt && !body.innerHTML.trim()) body.innerHTML = kBodyHTML(kt);
        KOPEN[kid] = 1;
        if (!KS.seen[kid]) { KS.seen[kid] = 1; kmSave(); kRefreshState(kid); }
      } else delete KOPEN[kid];
      return;
    }
    if (el.hasAttribute('data-kseen')) {
      var sid = +el.getAttribute('data-kseen');
      if (KS.seen[sid]) { delete KS.seen[sid]; delete KS.known[sid]; }
      else KS.seen[sid] = 1;
      kmSave(); kRefreshState(sid);
      return;
    }
    if (el.hasAttribute('data-kknown')) {
      var nid = +el.getAttribute('data-kknown');
      if (KS.known[nid]) delete KS.known[nid];
      else { KS.known[nid] = 1; KS.seen[nid] = 1; }
      kmSave(); kRefreshState(nid);
      return;
    }
    if (el.hasAttribute('data-keng')) {
      var box = document.querySelector('[data-kengbox="' + el.getAttribute('data-keng') + '"]');
      if (!box) return;
      var show = box.hidden;
      box.hidden = !show;
      el.setAttribute('aria-expanded', show ? 'true' : 'false');
      el.textContent = show ? '영어 문장 접기' : '영어 문장 펼치기';
      return;
    }
  });

  /* ── 키보드 ────────────────────────────────────────────── */
  document.addEventListener('keydown', function (e) {
    if (!CARD || cardBusy) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    var k = e.key;
    if (k === '.' || k === 'Period' || e.code === 'Period') {
      e.preventDefault();
      if (!CARD.rev) cardReveal(); else rateCard(false);
      return;
    }
    if (k === 'ArrowRight') {
      if (CARD.rev) { e.preventDefault(); rateCard(true); }
      return;
    }
    if (k === ' ' || k === 'Enter' || k === 'Spacebar') {
      if (tag === 'BUTTON') return;
      e.preventDefault();
      if (!CARD.rev) cardReveal(); else rateCard(true);
    }
  });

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
    stopClock();
    document.body.classList.remove('studying');
    window.scrollTo(0, 0);
    if (p[0] !== 'cards') CARD = null;
    if (p[0] !== 'test') TEST = null;
    paintTabs(p);
    if (p[0] === 't' && p[1]) renderTopic(+p[1], p[3]);
    else if (p[0] === 'vocab') renderVocabAll();
    else if (p[0] === 'wrong') renderWrong();
    else if (p[0] === 'conn') renderConn();
    else if (p[0] === 'study') renderStudy(p[1]);
    else if (p[0] === 'kmu') { if (p[1]) renderKmuOne(+p[1]); else renderKmu(); }
    else if (p[0] === 'cards') renderCards(p[1] || 'all', p[2]);
    else if (p[0] === 'test') {
      var cnt = (p[1] === 'all' || p[1] === 'rand' || p[1] === 'kmu') ? (p[2] || null) : null;
      renderTest(p[1] || 'all', (p[1] === 't' || p[1] === 'kt') ? p[2] : null, cnt);
    }
    else if (p[0] === 'review') renderReview();
    else renderList();
  }

  function paintTabs(p) {
    var cur = p[0] === 'kmu' ? 'kmu' : ((p[0] === 'cards' || p[0] === 'test' || p[0] === 'study' || p[0] === 'review') ? 'study' : 'main');
    $$('[data-ktab]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-ktab') === cur);
    });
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
