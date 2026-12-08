/* 단어장 · 인서울 편입 영어 (vocab-app) — rebuild 2026-12-08
 * 데이터: 이미 검수된 4,912단어(words.json) — 이 파일은 UI 껍데기만 담당해요.
 *   words.json은 절대 고치지 않고, 아래 DATA_PATCH로 화면에 보여줄 때만 바로잡아요.
 * 진도: 단어 외우기 앱과 같은 localStorage 키 'memapp.v1', 같은 prog 구조,
 *   같은 내보내기 형식 {"version":1,"exportedAt":"ISO","progress":{단어: 진도}}.
 *   두 앱 진도 호환 (최신 due 기준 병합).
 * 규칙: 답하기 전에는 정답·한글 힌트를 절대 보여주지 않음. 오답 보기에는
 *   유의어(syn) 뜻을 절대 넣지 않음. 다의어는 한 카드에 '1. 2. 3.'으로 묶음.
 *   음차(발음 한글 옮기기) 암기팁 없음 — 데이터의 어원·연상 팁만 그대로 보여줌.
 * 외움(D1): 맞은 적 1번이라도 있으면 '외움'으로 셈 (succ >= 1). 서로 다른 날
 *   3번 성공은 '완전 외움'(★★★)으로 따로 표시 — 단어 외우기 앱의 마스터 기준과 같음.
 */
'use strict';

/* ---------- 상수 ---------- */
var LS_KEY = 'memapp.v1';
var THEME_KEY = 'vocabapp.theme';
var SECTION_SIZE = 150;
var MASTER_SUCCESSES = 3;
var INTERVALS_MIN = [10, 1440, 4320, 10080];
var EXAMS = [
  { name: '국민대', date: '2026-12-20' }, { name: '건국대', date: '2026-12-24' },
  { name: '경희대', date: '2026-12-25' }, { name: '세종대', date: '2027-01-02' },
  { name: '숭실대', date: '2027-01-05' }, { name: '인하대', date: '2027-01-08' },
  { name: '중앙대', date: '2027-01-10' }, { name: '동국대', date: '2027-01-10' }
];

/* ---------- 단어 데이터 표시용 패치 (words.json은 건드리지 않음) ----------
 * D4 검수 지적 반영. 패치는 화면에 보여주기 전에만 적용돼요.
 * (a) challenge 어원: 'OF chalenge'는 철자 오류가 아니라 고대 프랑스어의 맞는
 *     표기예요 (Wiktionary·Etymonline·Collins·Oxford 어원 사전 모두 OF chalenge).
 *     다만 'OF chalenge'만 덩그러니 있으면 오타로 보인다는 지적이 맞아서,
 *     어원 고리 자체는 그대로 두고 라틴어 calumnia(출발점)로 풀어 썼어요.
 * (b) differentiate: ms 첫째 '(동) 구별하다'가 대표 뜻과 완전히 같아서 삭제.
 * (c) 품사–뜻 어긋남: 뜻마다 품사 꼬리표를 붙여서 보여줘요 (아래 meaningsOf).
 *     bewilder 3번째 뜻은 형용사라 '(형)'을 붙이고, glimpse 대표 뜻에서
 *     동사 부분('; 언뜻 보다')은 3번째 뜻 '(동) 언뜻 보다'가 이미 담고 있어서 빼요.
 * (d) 파생어 'challenging(형용사)'·'differentiation(명사)' 괄호 앞 띄어쓰기.
 *     (fmtDer가 전체 3,260개 같은 패턴에도 똑같이 적용돼요.)
 * (e) differentiate 어원 '-ate'가 줄 끝에서 쪼개지지 않게 줄바꿈 금지 하이픈(U+2011) 사용.
 */
var NBH = '‑'; /* U+2011 NON-BREAKING HYPHEN */
var DATA_PATCH = {
  challenge: {
    tip: '라틴어 calumnia \'거짓 고소\'에서 온 말 → (당연시된 것을) 문제 삼다, 이의를 제기하다',
    der: 'challenging (형용사) 도전적인'
  },
  differentiate: {
    ms: ['(동) 차별화하다'],
    tip: 'L. differentia(차이) ← differre(다르게 나르다) + ' + NBH + 'ate → 구별하다',
    der: 'differentiation (명사) 구별 · different (형용사) 다른'
  },
  bewilder: { ms: ['어리둥절하게 하다', '(형) 어리둥절하게 하는, 당황스러운'] },
  glimpse: { mean: '언뜻 봄, 희미한 기미' }
};
function applyDataPatch(entry) {
  var p = DATA_PATCH[entry.w];
  if (!p) return entry;
  var out = {};
  for (var k in entry) out[k] = entry[k];
  if (p.tip !== undefined) out.tip = p.tip;
  if (p.der !== undefined) out.der = p.der;
  if (p.mean !== undefined) out.mean = p.mean;
  if (p.ms !== undefined) out.ms = p.ms.slice();
  return out;
}

/* ---------- 순수 함수 (Node 테스트에서 require로 검증) ---------- */
function normKo(s) {
  return (s || '').toLowerCase().replace(/[\s·.,!?~()\[\]"'“”…\-:;\/]/g, '');
}
function stripPos(s) { return (s || '').replace(/^\([^)]*\)\s*/, ''); }
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
/* 뜻 하나를 {pos, text, tagged}로 풀기: '(명) 도전'처럼 품사 꼬리표가 있으면
 * 그 품사를 쓰고, 없으면 표제어 품사를 물려받아요. '(당연시된 것을)'처럼
 * 품사가 아닌 앞 괄호(맥락 설명)는 꼬리표가 아니니 그대로 둬요. */
var POS_TAGS = { '명': 1, '동': 1, '형': 1, '부': 1, '전': 1, '접': 1, '대': 1, '감': 1,
  '명사': 1, '동사': 1, '형용사': 1, '부사': 1, '전치사': 1, '접속사': 1, '대명사': 1, '감탄사': 1 };
function parseMeaning(raw, headPos) {
  var m = /^\(([^)]*)\)\s*(.*)$/.exec(raw || '');
  if (m && POS_TAGS[m[1]]) return { pos: m[1], text: m[2], tagged: true };
  return { pos: headPos, text: raw || '', tagged: false };
}
/* 다의어: 한 카드에 '1. 뜻1  2. 뜻2  3. 뜻3' — 절대 쪼개지 않고,
 * 대표 뜻과 똑같은 뜻은 빼요 (differentiate '구별하다' 중복 방지). */
function meaningsOf(entry) {
  var out = [];
  var seen = {};
  function push(raw) {
    var pm = parseMeaning(raw, entry.pos);
    var key = normKo(pm.text);
    if (!key || seen[key]) return;
    seen[key] = 1;
    out.push(pm);
  }
  push(entry.mean);
  (entry.ms || []).forEach(function (m) { push(m); });
  return out;
}
/* 파생어 표기: 'challenging(형용사)' → 'challenging (형용사)' (D4d, 전체 적용) */
function fmtDer(der) {
  return (der || '').replace(/([A-Za-z])\(/g, '$1 (');
}
/* 해당 단어의 모든 정답 취급 뜻(정답 판정·오답 제외용):
 * 대표 뜻 + 다의어 뜻(ms) + 유의어(syn)의 한글 뜻. */
function allCorrectMeanings(entry) {
  var out = [entry.mean];
  (entry.ms || []).forEach(function (m) { out.push(stripPos(m)); });
  (entry.syn || []).forEach(function (s) { out.push(s[1]); });
  return out.filter(function (x) { return x; });
}
/* 객관식 오답 보기 3개: 전체 단어의 대표 뜻 풀에서 뽑되,
 * 정답 뜻·다의어 뜻·유의어 뜻과 같은 것은 절대 제외 (중복 정답 방지). */
function buildDistractors(words, target, rng) {
  var banned = {};
  allCorrectMeanings(target).forEach(function (m) { banned[normKo(m)] = 1; });
  banned[normKo(target.mean)] = 1;
  var pool = [];
  var seen = {};
  words.forEach(function (w) {
    var m = w.mean;
    if (!m) return;
    var n = normKo(m);
    if (banned[n] || seen[n]) return;
    seen[n] = 1; pool.push(m);
  });
  pool = shuffle(pool, rng || Math.random);
  return pool.slice(0, 3);
}
function checkAnswer(typed, entry) {
  var t = normKo(typed);
  if (!t || t.length < 1) return false;
  var cands = [entry.mean].concat(entry.ms || []);
  (entry.syn || []).forEach(function (s) { cands.push(s[1]); });
  for (var i = 0; i < cands.length; i++) {
    var c = normKo(stripPos(cands[i]));
    if (!c) continue;
    if (t === c) return true;
    if (t.length >= 2 && c.length >= 2 && (c.indexOf(t) !== -1 || t.indexOf(c) !== -1)) return true;
  }
  var tokens = (entry.mean || '').split(/[,，、/()·\s]+/).filter(function (x) { return x.length >= 2; });
  for (var j = 0; j < tokens.length; j++) {
    if (t.indexOf(normKo(tokens[j])) !== -1) return true;
  }
  return false;
}
function sectionsOf(words) {
  var out = [];
  for (var i = 0; i < words.length; i += SECTION_SIZE) {
    out.push({ idx: out.length, from: i, to: Math.min(i + SECTION_SIZE, words.length), words: words.slice(i, i + SECTION_SIZE) });
  }
  return out;
}
function dayStr(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
/* D1: 외움 = 맞은 적 1번이라도 있음. 맞힐 때마다 바로 외움 수가 올라가요. */
function isLearned(p) { return !!p && (p.succ || 0) >= 1; }
/* 완전 외움 = 서로 다른 날 3번 성공 (단어 외우기 앱의 마스터 기준과 같아요). */
function isFullyMastered(p) {
  if (!p) return false;
  var days = {};
  (p.succDays || []).forEach(function (d) { days[d] = 1; });
  return Object.keys(days).length >= MASTER_SUCCESSES;
}
function isMastered(p) { return isFullyMastered(p); } /* 옛 이름 호환 */
function nearestExamDate(now) {
  for (var i = 0; i < EXAMS.length; i++) {
    var d = new Date(EXAMS[i].date + 'T09:00:00');
    if (d.getTime() >= now.getTime() - 86400000) return EXAMS[i];
  }
  return EXAMS[EXAMS.length - 1];
}
function nextDue(nowMs, step, examTs) {
  var due;
  if (step >= INTERVALS_MIN.length) due = examTs - 86400000;
  else due = nowMs + INTERVALS_MIN[step] * 60000;
  if (examTs && due > examTs - 3600000) due = examTs - 3600000;
  return due;
}
/* 단어 목록 검색 (D7): 영어 단어 + 한국어 뜻(mean·ms·유의어 뜻) 모두에서 찾아요. */
function searchMatches(entry, q) {
  var nq = normKo(q);
  if (!nq) return true;
  if (normKo(entry.w).indexOf(nq) !== -1) return true;
  var hay = [entry.mean].concat(entry.ms || []);
  (entry.syn || []).forEach(function (s) { hay.push(s[1]); });
  for (var i = 0; i < hay.length; i++) {
    if (normKo(stripPos(hay[i])).indexOf(nq) !== -1) return true;
  }
  return false;
}

/* ---------- 상태 (memapp.v1과 동일 구조) ---------- */
function blankState() {
  return { v: 1, diagDone: false, diag: {}, prog: {}, newPerDay: 30, created: dayStr(new Date()) };
}
function loadState() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) { var s = JSON.parse(raw); if (s && s.v === 1) return s; }
  } catch (e) {}
  return blankState();
}
function saveState(s) { try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch (e) {} }
function recordResult(key, ok) {
  var now = new Date();
  var p = state.prog[key] || (state.prog[key] = { succ: 0, succDays: [], fails: 0, step: 0, due: null, introduced: dayStr(now), sense2: 0, own: '' });
  if (ok) {
    p.succ++;
    var d = dayStr(now);
    if (p.succDays.indexOf(d) === -1) p.succDays.push(d);
    p.step++;
  } else {
    p.fails++;
    p.step = 0;
  }
  p.due = nextDue(now.getTime(), ok ? p.step : 0, new Date(nearestExamDate(now).date + 'T09:00:00').getTime());
  saveState(state);
}

/* ---------- 진도 내보내기/가져오기 (단어 외우기 앱과 동일 형식) ---------- */
function buildExportObject(now) {
  return { version: 1, exportedAt: (now || new Date()).toISOString(), progress: state.prog || {} };
}
function exportProgress() {
  var json = JSON.stringify(buildExportObject(new Date()));
  var fname = 'vocab-app-progress-' + dayStr(new Date()) + '.json';
  var blob = new Blob([json], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = fname; document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  toast('진도를 내보냈어요');
}
function pickLatestProgress(a, b) {
  if (!a) return b;
  if (!b) return a;
  var da = a.due || 0, db = b.due || 0;
  if (db !== da) return db > da ? b : a;
  var sa = (a.succDays || []).length, sb = (b.succDays || []).length;
  if (sb !== sa) return sb > sa ? b : a;
  if ((b.succ || 0) !== (a.succ || 0)) return (b.succ || 0) > (a.succ || 0) ? b : a;
  return a;
}
function importProgressFile(file, done) {
  var reader = new FileReader();
  reader.onload = function () {
    var result;
    try {
      var data = JSON.parse(reader.result);
      if (!data || data.version !== 1 || !data.progress || typeof data.progress !== 'object') throw new Error('형식 오류');
      var added = 0, updated = 0, kept = 0;
      Object.keys(data.progress).forEach(function (k) {
        var incoming = data.progress[k];
        if (!incoming || typeof incoming !== 'object') return;
        var cur = state.prog[k];
        if (!cur) { state.prog[k] = incoming; added++; return; }
        if (pickLatestProgress(cur, incoming) === incoming) { state.prog[k] = incoming; updated++; }
        else kept++;
      });
      saveState(state);
      result = { ok: true, added: added, updated: updated, kept: kept };
    } catch (e) {
      result = { ok: false, error: '이 파일은 진도 파일이 아니에요. 내보내기로 만든 JSON 파일을 골라 주세요.' };
    }
    if (done) done(result);
  };
  reader.onerror = function () { if (done) done({ ok: false, error: '파일을 읽을 수 없어요.' }); };
  reader.readAsText(file);
}

/* ---------- 앱 ---------- */
var WORDS = [];
var SECTIONS = [];
var state = loadState();
var session = null; /* {mode, section, cards:[entry], idx, answered, correct, done} */

function el(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function toast(msg) {
  var t = el('toast');
  t.textContent = msg; t.classList.remove('hidden');
  setTimeout(function () { t.classList.add('hidden'); }, 2200);
}
function starsHtml(p) {
  var n = p ? new Set(p.succDays || []).size : 0;
  var s = '';
  for (var i = 0; i < MASTER_SUCCESSES; i++) s += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
  return s;
}
function meaningsHtml(e) {
  var ms = meaningsOf(e);
  var items = ms.map(function (m, i) {
    /* 품사 꼬리표가 있던 뜻은 꼬리표를 그대로 보여줘요 (D4c: 품사–뜻 어긋남 방지) */
    var label = m.tagged ? ' <span class="pos-tag">(' + esc(m.pos) + ')</span>' : '';
    return '<div><span class="n">' + (i + 1) + '.</span> ' + esc(m.text) + label + '</div>';
  }).join('');
  return '<div class="meanings">' + items + '</div>';
}
/* 답을 맞힌 뒤에만 보여주는 해설 패널 (어원·연상·파생어·유의어·반의어·예문) */
function revealHtml(e) {
  var h = '<div class="reveal">';
  h += '<div class="posline">' + esc(e.pos || '') + '</div>';
  h += meaningsHtml(e);
  if (e.tip) h += '<div class="kv"><b>어원 · 의미 연결</b>' + esc(e.tip) + '</div>';
  if (e.assoc) h += '<div class="kv"><b>연상</b>' + esc(e.assoc) + '</div>';
  if (e.der) h += '<div class="kv"><b>파생어</b>' + esc(fmtDer(e.der)) + '</div>';
  if ((e.syn && e.syn.length) || (e.ant && e.ant.length)) {
    h += '<div class="kv"><b>유의어 · 반의어</b><div style="margin-top:4px">';
    (e.syn || []).forEach(function (s) { h += '<span class="pill">' + esc(s[0]) + ' · ' + esc(s[1]) + '</span>'; });
    (e.ant || []).forEach(function (s) { h += '<span class="pill">↔ ' + esc(s[0]) + ' · ' + esc(s[1]) + '</span>'; });
    h += '</div></div>';
  }
  if (e.ex) {
    h += '<div class="kv"><b>예문</b><div class="ex-en">' + esc(e.ex) + '</div>';
    if (e.ko) h += '<div class="ex-ko">' + esc(e.ko) + '</div>';
    h += '</div>';
  }
  h += '</div>';
  return h;
}
function setBottom(html) {
  var bar = el('bottombar');
  if (!html) { bar.classList.add('hidden'); el('bottombar-inner').innerHTML = ''; return; }
  el('bottombar-inner').innerHTML = html;
  bar.classList.remove('hidden');
}
function bindClicks(root, handler) {
  root.querySelectorAll('[data-act]').forEach(function (b) {
    b.addEventListener('click', function () { handler(b.getAttribute('data-act'), b); });
  });
}
function sectionStats(sec) {
  var seen = 0, learned = 0;
  sec.words.forEach(function (w) {
    var p = state.prog[w.w];
    if (p) { seen++; if (isLearned(p)) learned++; }
  });
  return { seen: seen, learned: learned, total: sec.words.length };
}
/* 진행률 %: 소수점 2자리까지 (외움 1개도 0%로 반올림돼서 안 보이지 않게).
 * 외운 단어가 1개라도 있으면 최소 0.5%로 보여줘요 (숫자는 옆에 정확히 표시). */
function pct(n, total) {
  if (!total) return '0';
  if (n <= 0) return '0';
  return Math.max(n / total * 100, 0.5).toFixed(2);
}

function renderHome() {
  session = null;
  setBottom('');
  var total = WORDS.length;
  var seen = 0, learned = 0, full = 0, due = 0;
  var now = Date.now();
  Object.keys(state.prog).forEach(function (k) {
    var p = state.prog[k];
    seen++;
    if (isLearned(p)) learned++;
    if (isFullyMastered(p)) full++;
    else if (p.due && p.due <= now) due++;
  });
  var exam = nearestExamDate(new Date());
  var dleft = Math.max(0, Math.ceil((new Date(exam.date + 'T09:00:00').getTime() - now) / 86400000));
  var h = '<div class="card">';
  h += '<h2>' + esc(exam.name) + ' D-' + dleft + ' · 전체 진도</h2>';
  h += '<div class="progress mt"><div style="width:' + pct(learned, total) + '%"></div></div>';
  h += '<div class="statgrid"><div class="stat"><b>' + learned + '</b><span>외운 단어</span></div>'
    + '<div class="stat"><b>' + seen + '</b><span>공부한 단어</span></div>'
    + '<div class="stat"><b>' + total + '</b><span>전체 단어</span></div></div>';
  h += '<p class="small muted mt">서로 다른 날 3번 맞혀서 완전히 외운 단어: ' + full + '개</p>';
  if (due > 0) h += '<p class="muted mt">오늘 복습할 단어 ' + due + '개가 있어요.</p>';
  h += '<p class="small muted mt">150단어씩 33개 구간으로 나눴어요. 처음부터 마지막 단어까지 같은 깊이로 공부해요.</p>';
  h += '<div class="row mt"><button class="btn secondary" data-act="export">진도 내보내기</button>'
    + '<button class="btn secondary" data-act="import">진도 가져오기</button></div>';
  h += '<p class="small muted mt">단어 외우기 앱과 진도를 공유해요. 내보낸 파일은 두 앱에서 모두 가져올 수 있어요.</p>';
  h += '</div>';
  h += '<h2 class="mt2">구간 고르기</h2><div class="sections">';
  SECTIONS.forEach(function (sec) {
    var st = sectionStats(sec);
    h += '<button class="sect" data-act="section" data-sec="' + sec.idx + '"><b>' + (sec.idx + 1) + '구간</b>'
      + '<span class="rng">' + (sec.from + 1) + '–' + sec.to + '번 단어</span>'
      + '<div class="progress"><div style="width:' + pct(st.learned, st.total) + '%"></div></div>'
      + '<div class="cnt">외움 ' + st.learned + ' / ' + st.total + '</div></button>';
  });
  h += '</div>';
  h += '<footer class="appfoot">단어·뜻·예문은 검수된 데이터 그대로 보여줘요.<br>발음을 한글로 옮긴 가짜 암기팁은 없어요.</footer>';
  el('app').innerHTML = h;
  bindClicks(el('app'), function (act, b) {
    if (act === 'section') renderSectionMenu(+b.getAttribute('data-sec'));
    else if (act === 'export') exportProgress();
    else if (act === 'import') el('import-file').click();
  });
}

function renderSectionMenu(secIdx) {
  session = null;
  setBottom('');
  var sec = SECTIONS[secIdx];
  var st = sectionStats(sec);
  var h = '<div class="card"><h2>' + (sec.idx + 1) + '구간 · ' + (sec.from + 1) + '–' + sec.to + '번 단어</h2>'
    + '<p class="muted mt">외움 ' + st.learned + ' / 공부함 ' + st.seen + ' / 전체 ' + st.total + '</p>'
    + '<div class="progress mt"><div style="width:' + pct(st.learned, st.total) + '%"></div></div>'
    + '<div class="mt"><button class="btn" data-act="flash">암기카드로 외우기</button></div>'
    + '<div class="row mt"><button class="btn secondary" data-act="quiz">객관식 퀴즈</button>'
    + '<button class="btn secondary" data-act="type">직접 써보기</button></div>'
    + '<div class="mt"><button class="btn secondary" data-act="list">단어 목록 보기</button></div>'
    + '<div class="mt"><button class="btn ghost" data-act="home">← 구간 목록으로</button></div></div>';
  el('app').innerHTML = h;
  bindClicks(el('app'), function (act) {
    if (act === 'home') renderHome();
    else if (act === 'flash') startSession('flash', sec);
    else if (act === 'quiz') startSession('quiz', sec);
    else if (act === 'type') startSession('type', sec);
    else if (act === 'list') renderList(sec);
  });
}

function startSession(mode, sec) {
  /* 아직 안 외운 단어 우선, 없으면 구간 전체 — 같은 구간 안에서는 순서 섞기 */
  var cards = sec.words.slice();
  var unknown = cards.filter(function (w) { return !isLearned(state.prog[w.w]); });
  var pool = unknown.length ? unknown : cards;
  session = { mode: mode, section: sec, cards: shuffle(pool, Math.random), idx: 0, answered: false, correct: 0, done: 0 };
  renderCard();
}

/* D2: 모든 학습 화면 상단에 ← 돌아가기 버튼 (구간 메뉴로). */
function sessionHead() {
  var s = session;
  var titles = { flash: '암기카드', quiz: '객관식 퀴즈', type: '직접 써보기' };
  return '<div class="sessionhead">'
    + '<button class="backbtn" data-act="back" aria-label="구간 메뉴로 돌아가기">←</button>'
    + '<div class="stepbar">' + (s.section.idx + 1) + '구간 · ' + titles[s.mode] + ' · '
    + (s.idx + 1) + ' / ' + s.cards.length + ' · <span id="hit-count">맞힌 개수 ' + s.correct + '</span></div>'
    + '<span class="headpad"></span></div>';
}
/* D5: 채점되는 순간 바로 맞힌 개수를 고쳐요 ('다음'을 누르기 전에도). */
function updateHitCount() {
  var hc = el('hit-count');
  if (hc && session) hc.textContent = '맞힌 개수 ' + session.correct;
}
function bindBackButton() {
  var b = el('app').querySelector('[data-act="back"]');
  if (b) b.addEventListener('click', function () { renderSectionMenu(session.section.idx); });
}
function finishSession() {
  var s = session;
  var h = '<div class="card center"><h2>이 구간 ' + (s.mode === 'flash' ? '암기카드' : s.mode === 'quiz' ? '퀴즈' : '써보기') + ' 끝!</h2>'
    + '<p class="mt" style="font-size:1.2rem">맞힌 개수 <b>' + s.correct + ' / ' + s.done + '</b></p>'
    + '<p class="muted mt">틀린 단어는 다음에 다시 나와요.</p>'
    + '<div class="mt"><button class="btn" data-act="again">다시 하기</button></div>'
    + '<div class="mt"><button class="btn secondary" data-act="menu">구간 메뉴로</button></div>'
    + '<div class="mt"><button class="btn ghost" data-act="home">홈으로</button></div></div>';
  el('app').innerHTML = h;
  setBottom('');
  bindClicks(el('app'), function (act) {
    if (act === 'home') renderHome();
    else if (act === 'menu') renderSectionMenu(s.section.idx);
    else if (act === 'again') startSession(s.mode, s.section);
  });
}

function renderCard() {
  var s = session;
  if (s.idx >= s.cards.length) { finishSession(); return; }
  var e = s.cards[s.idx];
  var p = state.prog[e.w];
  var h = sessionHead();
  if (s.mode === 'flash') {
    /* 답하기 전: 영단어만. 뜻·힌트 일절 없음. */
    h += '<div class="card wordcard"><div class="word en">' + esc(e.w) + '</div>'
      + '<div class="stars">' + starsHtml(p) + '</div>'
      + '<div class="q-label">뜻을 떠올려 보고, 아래 버튼을 눌러 주세요.</div>'
      + '<div id="reveal-slot"></div></div>';
    el('app').innerHTML = h;
    bindBackButton();
    setBottom('<button class="btn dont" data-act="dont">모르겠어요</button>'
      + '<button class="btn know" data-act="know">알겠어요</button>');
    bindClicks(el('bottombar-inner'), function (act) {
      if (session.answered) return;
      session.answered = true;
      var ok = act === 'know';
      recordResult(e.w, ok);
      if (ok) session.correct++;
      session.done++;
      updateHitCount();
      el('reveal-slot').innerHTML = '<div class="feedback ' + (ok ? 'good' : 'bad') + '">'
        + (ok ? '알겠어요 — 확인해 볼게요.' : '모르겠어요 — 뜻을 확인해 볼게요.') + '</div>' + revealHtml(e);
      setBottom('<button class="btn" data-act="next">다음</button>');
      bindClicks(el('bottombar-inner'), function (a2) {
        if (a2 === 'next') { session.idx++; session.answered = false; renderCard(); }
      });
    });
  } else if (s.mode === 'quiz') {
    var rng = mulberry32((Date.now() ^ (s.idx * 2654435761)) >>> 0);
    var opts = shuffle([e.mean].concat(buildDistractors(WORDS, e, rng)), rng);
    h += '<div class="card wordcard"><div class="word en">' + esc(e.w) + '</div>'
      + '<div class="q-label">이 단어의 뜻은?</div>'
      + '<div class="opts" id="opts">' + opts.map(function (o) {
        return '<button class="opt" data-opt="' + esc(o) + '">' + esc(o) + '</button>';
      }).join('') + '</div>'
      + '<div id="reveal-slot"></div></div>';
    el('app').innerHTML = h;
    bindBackButton();
    setBottom('<button class="btn secondary" data-act="skip" disabled>답을 고르면 다음으로 넘어갈 수 있어요</button>');
    el('app').querySelectorAll('.opt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (session.answered) return;
        session.answered = true;
        var picked = btn.getAttribute('data-opt');
        var ok = normKo(picked) === normKo(e.mean);
        recordResult(e.w, ok);
        if (ok) session.correct++;
        session.done++;
        updateHitCount();
        el('app').querySelectorAll('.opt').forEach(function (b2) {
          b2.disabled = true;
          if (normKo(b2.getAttribute('data-opt')) === normKo(e.mean)) b2.classList.add('correct');
          else if (b2 === btn) b2.classList.add('wrong');
        });
        el('reveal-slot').innerHTML = '<div class="feedback ' + (ok ? 'good' : 'bad') + ' mt">'
          + (ok ? '정답이에요!' : '아쉬워요 — 정답은 아래에 있어요.') + '</div>' + revealHtml(e);
        setBottom('<button class="btn" data-act="next">다음</button>');
        bindClicks(el('bottombar-inner'), function (a2) {
          if (a2 === 'next') { session.idx++; session.answered = false; renderCard(); }
        });
      });
    });
  } else { /* type */
    h += '<div class="card wordcard"><div class="word en">' + esc(e.w) + '</div>'
      + '<div class="q-label">한국어 뜻을 직접 써 보세요.</div>'
      + '<div class="mt"><input type="text" id="type-input" placeholder="뜻을 입력해요" autocomplete="off"></div>'
      + '<div id="reveal-slot"></div></div>';
    el('app').innerHTML = h;
    bindBackButton();
    setBottom('<button class="btn" data-act="grade">채점하기</button>');
    var input = el('type-input');
    input.focus();
    var grade = function () {
      if (session.answered) return;
      session.answered = true;
      var ok = checkAnswer(input.value, e);
      recordResult(e.w, ok);
      if (ok) session.correct++;
      session.done++;
      updateHitCount();
      input.disabled = true;
      el('reveal-slot').innerHTML = '<div class="feedback ' + (ok ? 'good' : 'bad') + ' mt">'
        + (ok ? '맞았어요!' : '틀렸어요 — 정답을 확인해 볼게요.') + '</div>' + revealHtml(e);
      setBottom('<button class="btn" data-act="next">다음</button>');
      bindClicks(el('bottombar-inner'), function (a2) {
        if (a2 === 'next') { session.idx++; session.answered = false; renderCard(); }
      });
    };
    bindClicks(el('bottombar-inner'), function (a2) { if (a2 === 'grade') grade(); });
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') grade(); });
  }
}

function renderList(sec) {
  var h = '<div class="card"><h2>' + (sec.idx + 1) + '구간 · 단어 목록</h2>'
    + '<p class="muted small mt">단어를 누르면 뜻과 해설이 펼쳐져요.</p>'
    + '<div class="mt"><input type="search" id="list-search" placeholder="단어·뜻 검색 (영어/한국어)"></div>'
    + '<div class="mt"><button class="btn ghost" data-act="back">← 구간 메뉴로</button></div></div>'
    + '<div id="list-rows" class="mt"></div>';
  el('app').innerHTML = h;
  setBottom('');
  bindClicks(el('app'), function (act) { if (act === 'back') renderSectionMenu(sec.idx); });
  var draw = function (q) {
    var rows = sec.words.filter(function (w) { return searchMatches(w, q); });
    var rh = rows.map(function (w) {
      var p = state.prog[w.w];
      var status = !p ? '아직 안 함' : (isLearned(p) ? '외움' + (isFullyMastered(p) ? ' ★★★' : '') : '공부함');
      return '<button class="listrow" data-w="' + esc(w.w) + '"><span class="en">' + esc(w.w) + '</span>'
        + '<span class="sub"> · ' + status + '</span>'
        + '<span class="reveal-detail hidden">' + revealHtml(w) + '</span></button>';
    }).join('') || '<p class="muted center">검색 결과가 없어요.</p>';
    el('list-rows').innerHTML = rh;
    el('list-rows').querySelectorAll('.listrow').forEach(function (b) {
      b.addEventListener('click', function () {
        b.querySelector('.reveal-detail').classList.toggle('hidden');
      });
    });
  };
  draw('');
  el('list-search').addEventListener('input', function (ev) { draw(ev.target.value.trim()); });
}

/* ---------- 테마 ---------- */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  el('theme-btn').textContent = t === 'dark' ? '☀️ 라이트' : '🌙 다크';
  try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
}
function initTheme() {
  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  var t = saved || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(t);
  el('theme-btn').addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
}

/* ---------- 시작 ---------- */
function init() {
  initTheme();
  el('import-file').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    importProgressFile(f, function (res) {
      if (res.ok) { toast('가져왔어요 · 새로 ' + res.added + '개, 업데이트 ' + res.updated + '개'); renderHome(); }
      else toast(res.error);
    });
    ev.target.value = '';
  });
  fetch('words.json').then(function (r) { return r.json(); }).then(function (data) {
    WORDS = data.map(applyDataPatch);
    SECTIONS = sectionsOf(WORDS);
    renderHome();
  }).catch(function () {
    el('app').innerHTML = '<div class="card center"><p>단어 파일을 불러오지 못했어요. 새로고침해 주세요.</p></div>';
  });
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    normKo: normKo, stripPos: stripPos, allCorrectMeanings: allCorrectMeanings,
    buildDistractors: buildDistractors, checkAnswer: checkAnswer,
    sectionsOf: sectionsOf, isMastered: isMastered, isLearned: isLearned,
    isFullyMastered: isFullyMastered, mulberry32: mulberry32, shuffle: shuffle,
    applyDataPatch: applyDataPatch, meaningsOf: meaningsOf, fmtDer: fmtDer,
    parseMeaning: parseMeaning,
    searchMatches: searchMatches, pickLatestProgress: pickLatestProgress,
    buildExportObject: buildExportObject, nearestExamDate: nearestExamDate,
    nextDue: nextDue, EXAMS: EXAMS
  };
}
