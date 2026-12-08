/* 단어 외우기 — 간격 반복 + 회상 우선 암기 앱 (오프라인 전용)
 * 연구 근거: Dunlosky 2013 / Karpicke & Roediger 2008 / Cepeda 2006·2008 /
 * Kim & Webb 2022 / Pashler 2005 / Mazza 2016 / Tinkham 1993·Nation 2000 /
 * González-Fernández & Webb 2024.
 * 모든 진도는 localStorage('memapp.v1')에만 저장돼요. 네트워크 호출 없음(단어 파일 로딩 제외).
 */
'use strict';

/* ---------- 시험 일정 ---------- */
var EXAMS = [
  { name: '국민대',   date: '2026-12-20' },
  { name: '건국대',   date: '2026-12-24' },
  { name: '경희대',   date: '2026-12-25' },
  { name: '세종대',   date: '2027-01-02' },
  { name: '숭실대',   date: '2027-01-05' },
  { name: '인하대',   date: '2027-01-08' },
  { name: '중앙대',   date: '2027-01-10' },
  { name: '동국대',   date: '2027-01-10' },
];
/* 간격(분): 10분 → 1일 → 3일 → 7일 → 시험 전날 최종 점검 */
var INTERVALS_MIN = [10, 1440, 4320, 10080];
var MASTER_SUCCESSES = 3;   /* 외웠다고 인정하려면 서로 다른 날 3번 성공 */
var LEECH_FAILS = 3;        /* 3번 틀리면 어려운 단어(leeches) */
var MAX_FORECAST = 200;     /* 복습 예상이 이 수를 넘으면 새 단어 중단 */
var LS_KEY = 'memapp.v1';
var THEME_KEY = 'memapp.theme';

/* ---------- 날짜/시간 유틸 (순수 함수: 테스트 가능) ---------- */
function dayStr(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parseDay(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function nearestExam(now) {
  for (var i = 0; i < EXAMS.length; i++) {
    var d = parseDay(EXAMS[i].date); d.setHours(9, 0, 0, 0);
    if (d.getTime() >= now.getTime() - 86400000) return { name: EXAMS[i].name, date: EXAMS[i].date, ts: d.getTime() };
  }
  var last = EXAMS[EXAMS.length - 1]; var dd = parseDay(last.date); dd.setHours(9, 0, 0, 0);
  return { name: last.name, date: last.date, ts: dd.getTime() };
}
function daysUntilExam(now) {
  var ex = nearestExam(now);
  return Math.max(0, Math.ceil((ex.ts - now.getTime()) / 86400000));
}
function isCramMode(now) { return daysUntilExam(now) <= 14; }
function sleepNudgeNeeded(now) { var h = now.getHours(); return h >= 22 || h < 6; }
function isEvening(now) { return now.getHours() >= 18; }

/* 다음 복습 시각: 단계별 간격, 시험 날짜를 넘지 않게 자름 */
function nextDue(nowMs, step, examTs) {
  var due;
  if (step >= INTERVALS_MIN.length) {
    due = examTs - 86400000; /* 마지막 단계: 시험 전날 */
  } else {
    due = nowMs + INTERVALS_MIN[step] * 60000;
  }
  if (examTs && due > examTs - 3600000) due = examTs - 3600000; /* 시험 1시간 전이 한계 */
  return due;
}
function isMastered(p) {
  if (!p) return false;
  var days = {};
  (p.succDays || []).forEach(function (d) { days[d] = 1; });
  return Object.keys(days).length >= MASTER_SUCCESSES;
}
function isLeech(p) { return !!p && (p.fails || 0) >= LEECH_FAILS; }

/* ---------- 답 채점 (한국어 뜻, 관대하게) ---------- */
function normKo(s) {
  return (s || '').toLowerCase().replace(/[\s·.,!?~()\[\]"'“”…\-:;\/]/g, '');
}
function checkAnswer(typed, entry) {
  var t = normKo(typed);
  if (!t || t.length < 1) return false;
  var cands = [entry.mean].concat(entry.ms || []);
  (entry.syn || []).forEach(function (s) { cands.push(s[1]); });
  for (var i = 0; i < cands.length; i++) {
    var c = normKo(cands[i]);
    if (!c) continue;
    if (t === c) return true;
    if (t.length >= 2 && c.length >= 2 && (c.indexOf(t) !== -1 || t.indexOf(c) !== -1)) return true;
  }
  /* 뜻을 이루는 낱말(2글자 이상) 중 하나라도 맞으면 정답 */
  var tokens = (entry.mean || '').split(/[,，、/()·\s]+/).filter(function (x) { return x.length >= 2; });
  for (var j = 0; j < tokens.length; j++) {
    if (t.indexOf(normKo(tokens[j])) !== -1) return true;
  }
  return false;
}
function checkSense2(typed, entry) {
  if (!entry.ms || !entry.ms.length) return false;
  var t = normKo(typed);
  if (!t) return false;
  var target = normKo(entry.ms[0].replace(/^\([^)]*\)\s*/, ''));
  if (t === target) return true;
  if (t.length >= 2 && target.length >= 2 && (target.indexOf(t) !== -1 || t.indexOf(target) !== -1)) return true;
  var tokens = entry.ms[0].replace(/^\([^)]*\)\s*/, '').split(/[,，、/()·\s]+/).filter(function (x) { return x.length >= 2; });
  for (var k = 0; k < tokens.length; k++) { if (t.indexOf(normKo(tokens[k])) !== -1) return true; }
  return false;
}

/* ---------- 뜻 비교 도구 (객관식 오답 보기용) ---------- */
/* 무의미하게 겹치는 낱말은 빼고, 뜻을 가르는 핵심 낱말만 비교해요. */
var STOP_TOKENS = {
  '하다': 1, '되다': 1, '시키다': 1, '하게': 1, '하기': 1, '하는': 1, '되는': 1, '함': 1,
  '것': 1, '수': 1, '있는': 1, '없는': 1, '그': 1, '이': 1, '저': 1, '더': 1, '잘': 1, '못': 1,
  '안': 1, '매우': 1, '아주': 1, '정도': 1, '대한': 1, '관한': 1, '위한': 1,
  '스러운': 1, '스럽게': 1, '적인': 1, '적': 1, '이다': 1, '있게': 1, '없게': 1
};
function meaningTokens(s) {
  var raw = String(s == null ? '' : s).split(/[,，、/()·;:\s]+/);
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var t = normKo(raw[i]);
    if (t.length >= 2 && !STOP_TOKENS[t]) out.push(t);
  }
  return out;
}
/* 두 뜻이 사실상 같은가: 완전 일치하거나, 핵심 낱말이 하나라도 겹치면 같은 뜻으로 봐요. */
function meaningClash(a, b) {
  var na = normKo(a), nb = normKo(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  var ta = meaningTokens(a), tb = meaningTokens(b);
  for (var i = 0; i < ta.length; i++) {
    if (tb.indexOf(ta[i]) !== -1) return true;
  }
  return false;
}
/* 어떤 단어의 모든 뜻(대표 뜻 + 두 번째 뜻 + 유의어 뜻) */
function entryMeanings(entry) {
  var list = [entry.mean].concat(entry.ms || []);
  (entry.syn || []).forEach(function (s) { if (s && s[1]) list.push(s[1]); });
  return list.filter(function (x) { return !!x; });
}
/* 후보 뜻이 이 단어의 뜻과 겹치는가 (어느 하나라도) */
function clashesWithEntry(text, entry) {
  var list = entryMeanings(entry);
  for (var i = 0; i < list.length; i++) {
    if (meaningClash(text, list[i])) return true;
  }
  return false;
}

/* ---------- 헷갈리는 단어 묶음 (syn/ant으로 연결된 단어들) ---------- */
function buildGroups(words) {
  var byWord = {};
  words.forEach(function (w) { byWord[w.w.toLowerCase()] = w; });
  var groups = {};
  words.forEach(function (w) {
    var key = w.w.toLowerCase();
    var members = {};
    (w.syn || []).concat(w.ant || []).forEach(function (s) {
      var m = (s[0] || '').toLowerCase();
      if (byWord[m]) members[m] = 1;
    });
    groups[key] = Object.keys(members);
  });
  /* 역방향 연결 추가 */
  Object.keys(groups).forEach(function (k) {
    groups[k].forEach(function (m) {
      if (groups[m] && groups[m].indexOf(k) === -1) groups[m].push(k);
    });
  });
  return groups;
}

/* ---------- 새 단어 고르기: 빈도 순 + 오늘 이미 낸 헷갈림 묶음은 미룸 ---------- */
function pickNewWords(words, state, today, count, groups) {
  var picked = [];
  var todayIntroduced = {};
  Object.keys(state.prog || {}).forEach(function (w) {
    if (state.prog[w].introduced === today) todayIntroduced[w] = 1;
  });
  for (var i = 0; i < words.length && picked.length < count; i++) {
    var w = words[i];
    var key = w.w.toLowerCase();
    if (state.prog[key]) continue;                       /* 이미 시작한 단어 제외 */
    if (state.diag[key] === 'known') continue;          /* 진단에서 아는 단어는 나중에 확인만 */
    var clash = false;
    (groups[key] || []).forEach(function (m) { if (todayIntroduced[m]) clash = true; });
    if (clash) continue;                                /* 헷갈리는 단어는 다른 날에 */
    picked.push(w);
  }
  return picked;
}

/* ---------- 복습 예상 (오늘 새 단어 N개 → 앞으로 복습 몇 개?) ---------- */
function forecastReviews(state, newCount, nowMs) {
  var due7 = 0;
  var horizon = nowMs + 7 * 86400000;
  Object.keys(state.prog || {}).forEach(function (w) {
    var p = state.prog[w];
    if (p.due && p.due <= horizon && !isMastered(p)) due7++;
  });
  /* 새 단어 1개당 7일 안에 약 3번 복습 (10분/1일/3일) */
  var total = due7 + newCount * 3;
  return { due7: due7, total: total };
}
function cappedNewCount(state, want, nowMs) {
  var f = forecastReviews(state, 0, nowMs);
  if (f.due7 >= MAX_FORECAST) return 0;
  return Math.max(0, Math.min(want, Math.floor((MAX_FORECAST - f.due7) / 3)));
}

/* ---------- 객관식 보기 만들기 ---------- */
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
/* 오답 보기 규칙
 * 1) 유의어(syn)는 오답 보기로 절대 쓰지 않아요. 유의어의 뜻은 정답과 사실상 같아서
 *    정답이 두 개처럼 보이기 때문이에요. (예: geology → ‘지질학’과 ‘지구에 대한 연구’)
 * 2) 1순위는 반의어(ant)의 실제 뜻 — 진짜 헷갈리는 보기예요.
 * 3) 부족하면 같은 품사의 다른 단어에서, 이 단어의 뜻(대표·두 번째·유의어)과
 *    완전히 같거나 핵심 낱말이 겹치지 않는 뜻만 골라요.
 * 4) 그래도 부족하면 서로 비슷한 오답을 피하는 조건만 풀고,
 *    마지막에는 품사 조건만 풀어요. (뜻이 겹치지 않는다는 규칙은 끝까지 지켜요.)
 */
function buildMcOptions(entry, words, byWord, nearOnly) {
  var correctText = entry.mean;
  var opts = [{ text: correctText, correct: true, why: '정답이에요.' }];
  var usedExact = {};
  usedExact[normKo(correctText)] = 1;
  var usedTexts = [];
  var bannedWords = {};  /* 유의어와 자기 자신은 오답 보기의 주인이 될 수 없어요 */
  bannedWords[String(entry.w).toLowerCase()] = 1;
  (entry.syn || []).forEach(function (s) {
    if (s && s[0]) bannedWords[String(s[0]).toLowerCase()] = 1;
  });

  function acceptable(text) {
    if (!text) return false;
    var n = normKo(text);
    if (!n) return false;
    if (usedExact[n]) return false;
    if (clashesWithEntry(text, entry)) return false;
    return true;
  }
  function push(text, word) {
    opts.push({
      text: text, correct: false, word: word,
      why: '‘' + word + '’는 ‘' + text + '’라는 뜻이라 달라요.'
    });
    usedExact[normKo(text)] = 1;
    usedTexts.push(text);
  }
  function filled() { return opts.length >= 4; }

  /* 1순위: 반의어의 실제 뜻 */
  var antPool = [];
  (entry.ant || []).forEach(function (s) {
    var w = String((s && s[0]) || '').toLowerCase();
    var other = byWord && byWord[w];
    var text = (other && other.mean) || (s && s[1]) || '';
    if (!acceptable(text)) return;
    antPool.push({ text: text, word: (other && other.w) || (s && s[0]) || '' });
  });
  var antShuffled = shuffle(antPool);
  for (var a = 0; a < antShuffled.length && !filled(); a++) {
    if (acceptable(antShuffled[a].text)) push(antShuffled[a].text, antShuffled[a].word);
  }

  /* 2~4순위: 같은 품사의 다른 단어 → 조건을 차례로 풀어요 */
  function takeFromWords(samePos, avoidSimilar) {
    var cands = [];
    for (var i = 0; i < words.length && cands.length < 800; i++) {
      var w = words[i];
      if (!w || !w.w) continue;
      var key = String(w.w).toLowerCase();
      if (bannedWords[key]) continue;
      if (samePos && w.pos !== entry.pos) continue;
      if (!w.mean || !acceptable(w.mean)) continue;
      if (avoidSimilar) {
        var similar = false;
        for (var t = 0; t < usedTexts.length; t++) {
          if (meaningClash(w.mean, usedTexts[t])) { similar = true; break; }
        }
        if (similar) continue;
      }
      cands.push(w);
    }
    var picked = shuffle(cands);
    for (var j = 0; j < picked.length && !filled(); j++) {
      if (acceptable(picked[j].mean)) push(picked[j].mean, picked[j].w);
    }
  }
  takeFromWords(true, true);
  if (!filled()) takeFromWords(true, false);
  if (!filled()) takeFromWords(false, false);

  return shuffle(opts);
}

/* ---------- 상태 ---------- */
function blankState() {
  return { v: 1, diagDone: false, diag: {}, prog: {}, newPerDay: 30, created: dayStr(new Date()) };
}
function loadState() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.v === 1) {
        /* 예전에 저장된 진도도 그대로 살려요 (구조는 건드리지 않고 빠진 칸만 채움) */
        if (!s.diag || typeof s.diag !== 'object') s.diag = {};
        if (!s.prog || typeof s.prog !== 'object') s.prog = {};
        if (!s.newPerDay) s.newPerDay = 30;
        return s;
      }
    }
  } catch (e) {}
  return blankState();
}
function saveState(s) { try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch (e) {} }

/* ---------- 진도 내보내기 / 가져오기 ---------- */
/* 내보내기 형식 (안드로이드 앱과 동일):
 * {"version":1, "exportedAt":"ISO", "progress":{단어: 진도}}
 * progress는 localStorage의 state.prog와 같은 구조예요. 클라우드 없이 파일로만 주고받아요. */
function buildExportObject(now) {
  return { version: 1, exportedAt: (now || new Date()).toISOString(), progress: state.prog || {} };
}
function exportProgress() {
  var data = buildExportObject(new Date());
  var json = JSON.stringify(data);
  var fname = 'memorization-progress-' + dayStr(new Date()) + '.json';
  var Plugins = (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins) || {};
  if (Plugins.Filesystem && Plugins.Share) {
    /* APK(안드로이드): WebView에서는 파일 다운로드가 안 되니까, 캐시에 쓰고 공유 시트로 보내요 */
    Plugins.Filesystem.writeFile({ path: fname, data: json, directory: 'CACHE', encoding: 'utf8' })
      .then(function (r) { return Plugins.Share.share({ title: '진도 내보내기', dialogTitle: '진도 파일 보내기', url: r.uri }); })
      .catch(function () { fallbackDownload(json, fname); });
    return;
  }
  fallbackDownload(json, fname);
}
function fallbackDownload(json, fname) {
  var blob = new Blob([json], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}
/* 단어별 최신 진도 고르기: due(다음 복습 시각)가 더 늦은 쪽이 최신이에요.
 * 동점이면 성공한 날이 더 많은 쪽, 그래도 동점이면 성공 횟수가 더 많은 쪽을 골라요. */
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
function mergeProgress(imported) {
  var added = 0, updated = 0, kept = 0;
  Object.keys(imported || {}).forEach(function (k) {
    var incoming = imported[k];
    if (!incoming || typeof incoming !== 'object') return;
    var cur = state.prog[k];
    if (!cur) { state.prog[k] = incoming; added++; return; }
    var winner = pickLatestProgress(cur, incoming);
    if (winner === incoming) { state.prog[k] = incoming; updated++; }
    else kept++;
  });
  return { added: added, updated: updated, kept: kept };
}
function importProgressFile(file, done) {
  var reader = new FileReader();
  reader.onload = function () {
    var result;
    try {
      var data = JSON.parse(reader.result);
      if (!data || data.version !== 1 || !data.progress || typeof data.progress !== 'object') {
        throw new Error('형식이 달라요');
      }
      var counts = mergeProgress(data.progress);
      saveState(state);
      result = { ok: true, added: counts.added, updated: counts.updated, kept: counts.kept, exportedAt: data.exportedAt || '' };
    } catch (e) {
      result = { ok: false, error: '이 파일은 진도 파일이 아니에요. 내보내기로 만든 JSON 파일을 골라 주세요.' };
    }
    if (done) done(result);
  };
  reader.onerror = function () { if (done) done({ ok: false, error: '파일을 읽을 수 없어요.' }); };
  reader.readAsText(file);
}

/* ---------- 화면 도구 ---------- */
var WORDS = [];
var BY_WORD = {};
var GROUPS = {};
var CONFUSABLES = []; /* 헷갈리는 단어 비교 묶음 (confusables.json, 못 불러오면 빈 채로) */
var confDrill = null; /* {group, queue:[단어], idx, correct} — 세션 전용, 저장 안 해요 */
var state = loadState();
var session = null; /* {cards:[], idx:0, correct:0, total:0} */
var diag = null;
var UI = { screen: 'boot', answered: false, nextFn: null };

function el(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function todayStr() { return dayStr(new Date()); }
function fmt(n) { try { return Number(n).toLocaleString('ko-KR'); } catch (e) { return String(n); } }

function toast(msg) {
  var t = el('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(function () { t.classList.remove('show'); }, 3200);
}

/* 피드백 아래 "다음" 버튼: 화면 아래에 고정해서, 해설이 길어도 항상 누를 수 있어요. */
function clearActionBar() {
  var bar = el('actionbar');
  if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  if (document.body) {
    document.body.classList.remove('has-bar');
    document.body.classList.remove('cardview');
  }
  /* 화면을 바꿀 때는 항상 맨 위에서 시작해요 */
  try { window.scrollTo(0, 0); } catch (e) {}
}
function showActionBar(label, fn) {
  clearActionBar();
  var bar = document.createElement('div');
  bar.className = 'actionbar';
  bar.id = 'actionbar';
  bar.innerHTML = '<div class="inner"><button class="cta" type="button" id="action-next">' + label + '</button></div>';
  document.body.appendChild(bar);
  document.body.classList.add('has-bar');
  var btn = el('action-next');
  if (btn) btn.addEventListener('click', fn);
  UI.nextFn = fn;
}
function feedbackPanel(ok, statusHtml, answerHtml, bodyHtml) {
  return '<div class="feedback ' + (ok ? 'good' : 'bad') + '">'
    + '<div class="fb-top"><div class="fb-status"><span>' + (ok ? '✓' : '✕') + '</span>' + statusHtml + '</div>'
    + '<div class="fb-answer">' + answerHtml + '</div></div>'
    + (bodyHtml || '') + '</div>';
}

/* ---------- 테마 (라이트 / 다크) ---------- */
function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
function applyTheme(t, persist) {
  document.documentElement.setAttribute('data-theme', t);
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#101014' : '#F2F4F6');
  var btn = el('theme-toggle');
  if (btn) {
    btn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
    btn.setAttribute('title', t === 'dark' ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기');
  }
  if (persist) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }
}
function initTheme() {
  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  var preferDark = false;
  try { preferDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) {}
  applyTheme((saved === 'dark' || saved === 'light') ? saved : (preferDark ? 'dark' : 'light'), false);
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (ev) {
      var nowSaved = null;
      try { nowSaved = localStorage.getItem(THEME_KEY); } catch (e) {}
      if (nowSaved === 'dark' || nowSaved === 'light') return; /* 직접 고른 게 있으면 그대로 */
      applyTheme(ev.matches ? 'dark' : 'light', false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}
}
function toggleTheme() { applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true); }

/* ---------- 발음 듣기 (Web Speech API, en-US) ---------- */
function ttsSupported() {
  try { return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'; }
  catch (e) { return false; }
}
function pickEnVoice() {
  try {
    var vs = window.speechSynthesis.getVoices() || [];
    var i;
    for (i = 0; i < vs.length; i++) { if (/^en[-_]US$/i.test(vs[i].lang)) return vs[i]; }
    for (i = 0; i < vs.length; i++) { if (/^en[-_]GB$/i.test(vs[i].lang)) return vs[i]; }
    for (i = 0; i < vs.length; i++) { if (/^en/i.test(vs[i].lang)) return vs[i]; }
  } catch (e) {}
  return null;
}
function speak(text, btn) {
  if (!ttsSupported() || !text) return;
  try {
    if (btn) {
      btn.classList.add('playing');
      setTimeout(function () { btn.classList.remove('playing'); }, 1200);
    }
    window.speechSynthesis.cancel();
    var u = new window.SpeechSynthesisUtterance(String(text));
    u.lang = 'en-US';
    u.rate = 0.92;
    u.pitch = 1;
    var v = pickEnVoice();
    if (v) u.voice = v;
    if (btn) {
      u.onend = function () { btn.classList.remove('playing'); };
      u.onerror = function () { btn.classList.remove('playing'); };
    }
    window.speechSynthesis.speak(u);
  } catch (e) { if (btn) btn.classList.remove('playing'); }
}
function speakBtn(word) {
  if (!ttsSupported()) return '';
  return '<button class="speak" type="button" data-speak="' + esc(word) + '" aria-label="발음 듣기" title="발음 듣기">'
    + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M11 5.5 6.8 9H3.6v6h3.2L11 18.5z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6"/><path d="M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/></svg></button>';
}
function bindSpeak(root) {
  var r = root || el('app');
  if (!r) return;
  r.querySelectorAll('[data-speak]').forEach(function (b) {
    b.addEventListener('click', function () { speak(b.getAttribute('data-speak'), b); });
  });
}

/* ---------- 진도 계산 ---------- */
function recordSuccess(key, now) {
  var p = state.prog[key] || (state.prog[key] = { succ: 0, succDays: [], fails: 0, step: 0, due: null, introduced: todayStr(), sense2: 0, own: '' });
  p.succ++;
  var d = todayStr();
  if (p.succDays.indexOf(d) === -1) p.succDays.push(d);
  p.step++;
  p.due = nextDue(now.getTime(), p.step, nearestExam(now).ts);
}
function recordFail(key, now) {
  var p = state.prog[key] || (state.prog[key] = { succ: 0, succDays: [], fails: 0, step: 0, due: null, introduced: todayStr(), sense2: 0, own: '' });
  p.fails++;
  p.step = 0; /* 틀리면 처음 간격(10분)부터 다시 */
  p.due = nextDue(now.getTime(), 0, nearestExam(now).ts);
}
function starsHtml(p) {
  var n = p ? new Set(p.succDays || []).size : 0;
  var s = '';
  for (var i = 0; i < MASTER_SUCCESSES; i++) s += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
  return s;
}
function dueReviews(nowMs) {
  var list = [];
  Object.keys(state.prog).forEach(function (k) {
    var p = state.prog[k];
    if (p.due && p.due <= nowMs && !isMastered(p)) list.push(k);
  });
  list.sort(function (a, b) {
    var pa = state.prog[a], pb = state.prog[b];
    if ((pb.fails || 0) !== (pa.fails || 0)) return (pb.fails || 0) - (pa.fails || 0); /* 틀린 적 많은 단어 먼저 */
    return (pa.due || 0) - (pb.due || 0);
  });
  return list;
}
function masteredCount() {
  var n = 0;
  Object.keys(state.prog).forEach(function (k) { if (isMastered(state.prog[k])) n++; });
  return n;
}
function leechList() {
  return Object.keys(state.prog).filter(function (k) { return isLeech(state.prog[k]); });
}
function setDday() {
  var now = new Date();
  var ex = nearestExam(now);
  var node = el('dday');
  if (node) node.textContent = ex.name + ' D-' + daysUntilExam(now);
}

/* ---------- 홈 ---------- */
function bannerHtml(icon, tone, text) {
  return '<div class="banner ' + tone + '"><span class="bi">' + icon + '</span><span>' + text + '</span></div>';
}
function tileHtml(k, v, unit, cls) {
  return '<div class="tile"><span class="t-k">' + k + '</span>'
    + '<span class="t-v' + (cls ? ' ' + cls : '') + '">' + v
    + (unit ? '<small>' + unit + '</small>' : '') + '</span></div>';
}
/* 홈 보조 메뉴 아이콘 (일관된 선 아이콘) */
var ICON = {
  review: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 8.2A6 6 0 0 0 4.6 6.1"/><path d="M4.4 3.2v3.2h3.2"/><path d="M4.5 11.8a6 6 0 0 0 10.9 2.1"/><path d="M15.6 16.8v-3.2h-3.2"/></svg>',
  alert: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.2 17.3 16H2.7z"/><path d="M10 8v3.4"/><path d="M10 14.1h.01"/></svg>',
  swap: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 7.5h11"/><path d="M11.2 4.5l3 3-3 3"/><path d="M16.8 12.5h-11"/><path d="M8.8 9.5l-3 3 3 3"/></svg>',
  check: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5l4 4L16 6"/></svg>',
  reset: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15.8 10a5.8 5.8 0 1 1-1.8-4.2"/><path d="M15.6 3.4v3.4h-3.4"/></svg>',
  out: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12.5V3.4"/><path d="M6.6 6.8 10 3.4l3.4 3.4"/><path d="M3.6 12.6v2.8a1.4 1.4 0 0 0 1.4 1.4h10a1.4 1.4 0 0 0 1.4-1.4v-2.8"/></svg>',
  inn: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.4v9.1"/><path d="M6.6 9.1 10 12.5l3.4-3.4"/><path d="M3.6 12.6v2.8a1.4 1.4 0 0 0 1.4 1.4h10a1.4 1.4 0 0 0 1.4-1.4v-2.8"/></svg>'
};
function menuRow(act, icon, label, hint, cls) {
  return '<button class="mrow' + (cls ? ' ' + cls : '') + '" type="button" data-act="' + act + '">'
    + '<span class="mi">' + icon + '</span><span class="ml">' + label
    + (hint ? ' <span class="mh">' + hint + '</span>' : '') + '</span>'
    + '<span class="chev">›</span></button>';
}

function renderHome() {
  UI.screen = 'home'; UI.answered = false; UI.nextFn = null;
  clearActionBar();
  setDday();
  var now = new Date();
  var nowMs = now.getTime();
  var dleft = daysUntilExam(now);
  var due = dueReviews(nowMs);
  var mastered = masteredCount();
  var leeches = leechList();
  var want = state.newPerDay;
  var cap = cappedNewCount(state, want, nowMs);
  var f = forecastReviews(state, cap, nowMs);
  var total = WORDS.length || 1;
  var pct = Math.round(mastered / total * 1000) / 10;

  var html = '';
  /* 상태 배너 */
  if (sleepNudgeNeeded(now)) {
    html += bannerHtml('🌙', 'night', '지금은 늦은 밤이에요. <b>잠도 공부예요 — 7~8시간 자요.</b> 내일 아침에 복습하면 더 잘 외워져요.');
  } else if (isEvening(now)) {
    html += bannerHtml('🌆', 'info', '저녁에 배운 단어는 <b>내일 아침</b>에 다시 봐요. 자는 동안 단어가 자리 잡아요.');
  }
  if (isCramMode(now)) {
    html += bannerHtml('⏰', 'warn', '시험이 <b>' + dleft + '일</b> 남았어요. 벼락치기 모드로 복습 간격을 시험 날짜에 맞췄어요.');
  }

  /* 오늘의 현황 */
  html += '<section class="card">';
  html += '<p class="card-k">오늘의 현황</p>';
  html += '<div class="tiles">';
  html += tileHtml('복습할 단어', fmt(due.length), '개', due.length ? 'blue' : '');
  html += tileHtml('새로 배울 단어', fmt(cap), '개');
  html += tileHtml('외운 단어', fmt(mastered), ' / ' + fmt(total));
  html += tileHtml('어려운 단어', fmt(leeches.length), '개', leeches.length ? 'warn' : '');
  html += '</div>';
  html += '<div class="prog-row"><span>3일 성공 기준</span><span>' + (Math.round(pct * 10) / 10) + '%</span></div>';
  html += '<div class="prog"><i style="width:' + pct + '%"></i></div>';
  html += '<p class="note">오늘 ' + cap + '개를 새로 배우면 7일 뒤까지 복습이 약 <b>' + f.total + '개</b>예요.'
    + (f.total > MAX_FORECAST ? ' 하루 ' + MAX_FORECAST + '개를 넘지 않게 새 단어를 줄였어요.' : '') + '</p>';
  if (cap < want) {
    html += '<p class="note warn">복습이 많아서 오늘 새 단어를 ' + cap + '개로 줄였어요.</p>';
  }
  html += '<div class="divider"></div>';
  html += '<p class="card-k">새 단어 하루 목표</p>';
  html += '<div class="seg" role="group" aria-label="새 단어 하루 목표">';
  [10, 20, 30, 50].forEach(function (n) {
    html += '<button type="button" data-newperday="' + n + '" aria-pressed="' + (state.newPerDay === n ? 'true' : 'false') + '">' + n + '개</button>';
  });
  html += '</div>';
  html += '</section>';

  /* 메인 CTA */
  if (!state.diagDone) {
    html += '<div><button class="cta" type="button" data-act="diag">먼저 실력 확인하기</button>'
      + '<p class="note center" style="margin-top:8px">40문제 · 약 5분 · 아는 단어와 모르는 단어를 가려요</p></div>';
  } else {
    html += '<div><button class="cta" type="button" data-act="start">오늘 공부 시작하기</button>'
      + '<p class="note center" style="margin-top:8px">복습 ' + due.length + '개 · 새 단어 ' + cap + '개</p></div>';
  }

  /* 보조 메뉴 */
  if (state.diagDone) {
    html += '<div class="menu">';
    html += menuRow('review-only', ICON.review, '복습만 하기', due.length ? due.length + '개' : '');
    html += menuRow('leeches', ICON.alert, '어려운 단어', leeches.length ? leeches.length + '개' : '');
    if (CONFUSABLES.length) html += menuRow('confusables', ICON.swap, '헷갈리는 단어 비교', '');
    html += menuRow('diag', ICON.check, '실력 확인 다시 하기', '');
    html += menuRow('reset', ICON.reset, '처음부터 다시', '', 'danger');
    html += '</div>';
  }

  /* 진도 백업 */
  html += '<div class="menu">';
  html += '<p class="menu-k">진도 백업</p>';
  html += menuRow('export', ICON.out, '내보내기', '');
  html += menuRow('import', ICON.inn, '가져오기', '');
  html += '</div>';
  html += '<input type="file" id="import-file" accept=".json,application/json" class="hidden">';
  html += '<p class="note center">핸드폰(안드로이드 앱)과 아이패드 사이에서 진도를 옮기려면 내보내기 → 가져오기를 해요.<br>'
    + '한 번 맞았다고 외운 게 아니에요. <b>서로 다른 날 3번</b> 맞아야 외운 단어가 돼요.</p>';

  el('app').innerHTML = html;
  bindHome();
}

function bindHome() {
  el('app').querySelectorAll('[data-act]').forEach(function (b) {
    b.addEventListener('click', function () {
      var act = b.getAttribute('data-act');
      if (act === 'diag') startDiag();
      else if (act === 'start') startSession(false);
      else if (act === 'review-only') startSession(true);
      else if (act === 'leeches') startSession(false, true);
      else if (act === 'confusables') renderConfList();
      else if (act === 'export') exportProgress();
      else if (act === 'import') { var f = el('import-file'); if (f) f.click(); }
      else if (act === 'reset') {
        if (confirm('지금까지의 진도를 모두 지우고 처음부터 시작할까요? 되돌릴 수 없어요.')) {
          state = blankState(); saveState(state); renderHome();
        }
      }
    });
  });
  el('app').querySelectorAll('[data-newperday]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.newPerDay = parseInt(b.getAttribute('data-newperday'), 10);
      saveState(state); renderHome();
    });
  });
  var fileInput = el('import-file');
  if (fileInput) {
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      importProgressFile(f, function (res) {
        fileInput.value = '';
        if (res.ok) {
          toast('가져왔어요 · 새로 ' + res.added + '개, 바꾼 진도 ' + res.updated + '개');
          renderHome();
        } else {
          toast(res.error);
        }
      });
    });
  }
}

/* ---------- 학습 카드 공통 조각 ---------- */
function topbarHtml(done, total, quitAct) {
  var pct = total ? Math.min(100, Math.round(done / total * 100)) : 0;
  return '<div class="topbar">'
    + '<div class="prog"><i style="width:' + pct + '%"></i></div>'
    + '<span class="pcount">' + (Math.min(done + 1, total)) + ' / ' + total + '</span>'
    + '<button class="quit" type="button" data-act="' + quitAct + '">그만하기</button>'
    + '</div>';
}
function infoRow(k, vHtml, vClass) {
  return '<div class="line"><span class="k">' + k + '</span><span class="v' + (vClass ? ' ' + vClass : '') + '">' + vHtml + '</span></div>';
}
/* 어원·파생어·연상·예문 — 정답 확인할 때 함께 보여 줘요 */
function detailsHtml(entry) {
  var rows = '';
  if (entry.tip) rows += infoRow('어원', esc(entry.tip));
  if (entry.der) rows += infoRow('파생어', esc(entry.der));
  if (entry.assoc) rows += infoRow('연상', esc(entry.assoc));
  if (entry.ex) {
    rows += infoRow('예문', '<span class="en">' + esc(entry.ex) + '</span>'
      + (entry.ko ? '<span class="sub">' + esc(entry.ko) + '</span>' : ''));
  }
  if (!rows) return '';
  return '<div class="info">' + rows + '</div>';
}
function leechBoxHtml(entry, key) {
  var p = state.prog[key];
  if (!isLeech(p)) return '';
  var own = (p && p.own) || '';
  return '<div class="leech"><span>💡 <b>연상</b> ' + esc(entry.assoc || entry.tip || '없어요') + '</span>'
    + '<div><label for="ownsent">내 문장 (직접 써 보면 더 잘 외워져요)</label>'
    + '<textarea id="ownsent" rows="2" placeholder="이 단어로 내 문장을 써 봐요">' + esc(own) + '</textarea></div></div>';
}
function saveOwnSentence(key) {
  var t = el('ownsent');
  if (t && state.prog[key]) { state.prog[key].own = t.value.trim(); saveState(state); }
}

/* ---------- 진단 (40문제 MC 인식 테스트) ---------- */
function startDiag() {
  var pool = shuffle(WORDS.slice());
  /* 빈도 높은 단어 위주로: 상위 1,000개에서 20개, 나머지에서 20개 */
  var top = pool.filter(function (w) { return w.rank < 1000; }).slice(0, 20);
  var rest = pool.filter(function (w) { return w.rank >= 1000; }).slice(0, 20);
  var sample = shuffle(top.concat(rest));
  diag = { words: sample, idx: 0, results: {} };
  renderDiagCard();
}

function renderDiagCard() {
  if (!diag) { renderHome(); return; }
  if (diag.idx >= diag.words.length) { finishDiag(); return; }
  UI.screen = 'diag'; UI.answered = false; UI.nextFn = null;
  clearActionBar();
  document.body.classList.add('cardview');
  setDday();
  var w = diag.words[diag.idx];
  var opts = buildMcOptions(w, WORDS, BY_WORD, false);
  diag._opts = opts;
  var html = topbarHtml(diag.idx, diag.words.length, 'diag-quit');
  html += '<section class="card">';
  html += '<div class="study-head"><span class="kind blue">실력 확인</span></div>';
  html += '<div class="word-row"><span class="word">' + esc(w.w) + '</span>' + speakBtn(w.w) + '</div>';
  html += '<p class="pos center">' + esc(w.pos) + '</p>';
  html += '<p class="prompt">이 단어의 뜻을 골라요. 모르면 <b>모르겠어요</b>를 눌러요.</p>';
  html += '<div class="opts">';
  opts.forEach(function (o, i) {
    html += '<button class="opt" type="button" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><span class="t">' + esc(o.text) + '</span></button>';
  });
  html += '</div>';
  html += '<button class="btn-secondary" type="button" data-skip="1">모르겠어요</button>';
  html += '<p class="kbd-hint"><kbd>1</kbd>–<kbd>4</kbd> 보기 · <kbd>5</kbd> 모르겠어요</p>';
  html += '</section>';
  el('app').innerHTML = html;
  bindSpeak();
  el('app').querySelectorAll('.opt').forEach(function (b) {
    b.addEventListener('click', function () { diagAnswer(parseInt(b.getAttribute('data-i'), 10)); });
  });
  el('app').querySelector('[data-skip]').addEventListener('click', diagSkip);
  el('app').querySelector('[data-act="diag-quit"]').addEventListener('click', diagQuit);
}

function diagAnswer(i) {
  if (!diag || UI.screen !== 'diag') return;
  var w = diag.words[diag.idx];
  var o = diag._opts && diag._opts[i];
  if (!w || !o) return;
  diag.results[w.w.toLowerCase()] = o.correct ? 'known' : 'partly';
  diag.idx++;
  renderDiagCard();
}
function diagSkip() {
  if (!diag || UI.screen !== 'diag') return;
  var w = diag.words[diag.idx];
  if (w) diag.results[w.w.toLowerCase()] = 'unknown';
  diag.idx++;
  renderDiagCard();
}
function diagQuit() {
  if (diag && diag.idx > 0 && !confirm('실력 확인을 그만두고 홈으로 갈까요? 여기까지 고른 답은 저장되지 않아요.')) return;
  diag = null;
  renderHome();
}

function finishDiag() {
  clearActionBar();
  var counts = { known: 0, partly: 0, unknown: 0 };
  Object.keys(diag.results).forEach(function (k) { counts[diag.results[k]]++; });
  state.diag = diag.results;
  state.diagDone = true;
  saveState(state);
  var total = Object.keys(diag.results).length;
  var html = '<section class="card">';
  html += '<p class="card-k">실력 확인 결과</p>';
  html += '<p class="h2">' + total + '문제 중 <b>' + counts.known + '개</b>를 알아요</p>';
  html += '<div class="result-row"><span>아는 단어</span><b>' + counts.known + '개</b></div>';
  html += '<div class="result-row"><span>애매한 단어 (뜻이 헷갈려요)</span><b>' + counts.partly + '개</b></div>';
  html += '<div class="result-row"><span>모르는 단어</span><b>' + counts.unknown + '개</b></div>';
  html += '<p class="muted">모르는 단어부터, 시험에 자주 나오는 순서대로 외워요. 아는 단어는 나중에 한 번만 다시 확인해요.</p>';
  html += '<p class="note">40개만 뽑아서 본 거라 전체 실력과는 다를 수 있어요. 공부하면서 계속 가려져요.</p>';
  html += '<button class="cta" type="button" data-act="start">오늘 공부 시작하기</button>';
  html += '</section>';
  el('app').innerHTML = html;
  UI.screen = 'diagResult';
  el('app').querySelector('[data-act="start"]').addEventListener('click', function () { diag = null; startSession(false); });
}

/* ---------- 헷갈리는 단어 비교 (confusables.json) ---------- */
function isConfGroupUnlocked(group) {
  return group.words.every(function (w) { return !!state.prog[w.toLowerCase()]; });
}
function confStudiedCount(group) {
  var n = 0;
  group.words.forEach(function (w) { if (state.prog[w.toLowerCase()]) n++; });
  return n;
}
function confGroupById(id) {
  for (var i = 0; i < CONFUSABLES.length; i++) if (CONFUSABLES[i].id === id) return CONFUSABLES[i];
  return null;
}

function renderConfList() {
  UI.screen = 'confList';
  clearActionBar();
  setDday();
  var html = '<section class="card">';
  html += '<p class="card-k">헷갈리는 단어 비교</p>';
  html += '<p class="h2">닮은 단어를 나란히 놓고 봐요</p>';
  html += '<p class="muted">묶음에 있는 단어를 <b>모두 한 번씩 공부하면</b> 열려요.</p>';
  html += '</section>';
  html += '<div class="menu">';
  CONFUSABLES.forEach(function (g) {
    var unlocked = isConfGroupUnlocked(g);
    var n = confStudiedCount(g);
    html += '<button class="mrow" type="button" data-conf="' + esc(g.id) + '"' + (unlocked ? '' : ' disabled') + '>'
      + '<span class="ml">' + esc(g.words.join(' · '))
      + '<span class="mh" style="display:block;margin-top:2px">'
      + (unlocked ? '다 공부했어요 — 눌러서 비교해요' : '단어를 먼저 공부하면 열려요 (' + n + '/' + g.words.length + ')')
      + '</span></span><span class="chev">' + (unlocked ? '›'
        : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4.3" y="8.7" width="11.4" height="8.3" rx="2.2"/><path d="M7 8.7V6.9a3 3 0 0 1 6 0v1.8"/></svg>')
      + '</span></button>';
  });
  html += '</div>';
  html += '<button class="btn-secondary" type="button" data-act="home">홈으로</button>';
  el('app').innerHTML = html;
  el('app').querySelectorAll('[data-conf]').forEach(function (b) {
    b.addEventListener('click', function () {
      var g = confGroupById(b.getAttribute('data-conf'));
      if (g && isConfGroupUnlocked(g)) renderConfCompare(g);
    });
  });
  el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
}

function renderConfCompare(g) {
  UI.screen = 'confCompare';
  clearActionBar();
  setDday();
  var html = '<div class="backrow"><button type="button" data-act="list">‹ 비교 목록</button></div>';
  g.words.forEach(function (w) {
    var e = BY_WORD[w.toLowerCase()];
    if (!e) return;
    html += '<section class="card">';
    html += '<div class="word-row" style="padding:0"><span class="comp-word">' + esc(e.w) + '</span>' + speakBtn(e.w) + '</div>';
    html += '<p class="pos center">' + esc(e.pos) + '</p>';
    html += '<p class="fb-answer center">' + esc(e.mean) + '</p>';
    html += '<div class="diffbox"><b>구별 포인트</b>' + esc(g.diff[w] || '') + '</div>';
    html += detailsHtml(e);
    html += '</section>';
  });
  html += '<button class="cta" type="button" data-act="drill">구별하기 연습 시작</button>';
  html += '<button class="btn-secondary" type="button" data-act="home">홈으로</button>';
  el('app').innerHTML = html;
  bindSpeak();
  el('app').querySelector('[data-act="drill"]').addEventListener('click', function () { startConfDrill(g); });
  el('app').querySelector('[data-act="list"]').addEventListener('click', renderConfList);
  el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
}

function startConfDrill(g) {
  confDrill = { group: g, queue: shuffle(g.words.slice()), idx: 0, correct: 0 };
  renderConfDrill();
}

function renderConfDrill() {
  var g = confDrill.group;
  UI.screen = 'confDrill'; UI.answered = false; UI.nextFn = null;
  clearActionBar();
  document.body.classList.add('cardview');
  setDday();
  if (confDrill.idx >= confDrill.queue.length) { renderConfDrillResult(); return; }
  var w = confDrill.queue[confDrill.idx];
  var d = g.drill[w] || { en: '', ko: '' };
  var opts = shuffle(g.words.slice());
  confDrill._opts = opts;
  var html = topbarHtml(confDrill.idx, confDrill.queue.length, 'back');
  html += '<section class="card">';
  html += '<div class="study-head"><span class="kind blue">구별하기 연습</span></div>';
  html += '<p class="fb-answer center" style="font-family:var(--serif)">' + esc(d.en) + '</p>';
  html += '<p class="prompt">' + esc(d.ko) + '</p>';
  html += '<div class="opts">';
  opts.forEach(function (o, i) {
    html += '<button class="opt" type="button" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><span class="t">' + esc(o) + '</span></button>';
  });
  html += '</div>';
  html += '<p class="kbd-hint"><kbd>1</kbd>–<kbd>' + opts.length + '</kbd> 보기</p>';
  html += '<div id="fb"></div>';
  html += '</section>';
  el('app').innerHTML = html;
  el('app').querySelectorAll('.opt').forEach(function (b) {
    b.addEventListener('click', function () { answerConfDrill(parseInt(b.getAttribute('data-i'), 10)); });
  });
  el('app').querySelector('[data-act="back"]').addEventListener('click', function () { renderConfCompare(g); });
}

function answerConfDrill(i) {
  if (UI.answered) return;
  var g = confDrill.group;
  var picked = confDrill._opts[i];
  var correctWord = confDrill.queue[confDrill.idx];
  var correctEntry = BY_WORD[correctWord.toLowerCase()];
  var ok = picked === correctWord;
  if (ok) confDrill.correct++;
  UI.answered = true;
  el('app').querySelectorAll('.opt').forEach(function (b, bi) {
    b.disabled = true;
    var w = confDrill._opts[bi];
    if (w === correctWord) b.classList.add('correct');
    else if (bi === i) b.classList.add('wrong');
    else b.classList.add('dim');
  });
  var lines = '<div class="fb-explain">';
  lines += '<div class="r"><span class="mk2 ok">✓</span><span>' + esc(correctWord) + ' — ' + esc(g.diff[correctWord] || '') + '</span></div>';
  confDrill._opts.forEach(function (w) {
    if (w === correctWord) return;
    var e = BY_WORD[w.toLowerCase()];
    lines += '<div class="r"><span class="mk2 no">✕</span><span>' + esc(w) + ' — ' + esc(e ? e.mean : '')
      + (g.diff[w] ? ' · ' + esc(g.diff[w]) : '') + '</span></div>';
  });
  lines += '</div>';
  var answerText = '‘' + esc(correctWord) + '’ · ' + esc(correctEntry ? correctEntry.mean : '');
  var fb = el('fb');
  fb.innerHTML = feedbackPanel(ok, ok ? '맞았어요' : '틀렸어요', answerText, lines);
  showActionBar('다음 →', function () { confDrill.idx++; renderConfDrill(); });
}

function renderConfDrillResult() {
  UI.screen = 'confDrillResult';
  clearActionBar();
  var g = confDrill.group;
  var total = confDrill.queue.length;
  var correct = confDrill.correct;
  var html = '<section class="card">';
  html += '<p class="card-k">구별하기 연습</p>';
  html += '<p class="result-num">' + correct + '<small>/ ' + total + ' 맞았어요</small></p>';
  html += '<p class="muted">' + (correct === total
    ? '전부 맞았어요. 이제 이 단어들은 안 헷갈릴 거예요.'
    : '틀린 건 비교 화면에서 다시 봐요. 헷갈리는 단어는 몇 번 견줘 봐야 자리 잡아요.') + '</p>';
  html += '<button class="cta" type="button" data-act="compare">비교 다시 보기</button>';
  html += '<button class="btn-secondary" type="button" data-act="home">홈으로</button>';
  html += '</section>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act="compare"]').addEventListener('click', function () { renderConfCompare(g); });
  el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
}

/* ---------- 학습 세션 ---------- */
function buildSessionCards(reviewOnly, leechesOnly) {
  var now = new Date();
  var nowMs = now.getTime();
  var dleft = daysUntilExam(now);
  var cards = [];
  var dueKeys = leechesOnly ? leechList() : dueReviews(nowMs);
  dueKeys.forEach(function (k) {
    var entry = BY_WORD[k];
    if (!entry) return;
    var p = state.prog[k];
    /* 두 번째 뜻: 첫 뜻을 1번 이상 맞혔고, 두 번째 뜻이 있고, 아직 안 배웠으면 별도 카드로 */
    if (entry.ms && entry.ms.length && (p.succ || 0) >= 1 && !p.sense2) {
      cards.push({ word: entry, kind: 'sense2' });
      return;
    }
    /* 시험 3일 전이거나 외운 단어는 객관식으로 (실전 연습) */
    if (dleft <= 3 || isMastered(p)) {
      cards.push({ word: entry, kind: 'mc' });
    } else if ((p.succ || 0) >= 2 && (entry.syn || entry.ant || []).length) {
      /* 2번 이상 성공한 단어는 헷갈리는 단어와 견주는 문제로 */
      cards.push({ word: entry, kind: 'discrim' });
    } else {
      cards.push({ word: entry, kind: 'recall' });
    }
  });
  if (!reviewOnly && !leechesOnly) {
    var cap = cappedNewCount(state, state.newPerDay, nowMs);
    var fresh = pickNewWords(WORDS, state, todayStr(), cap, GROUPS);
    fresh.forEach(function (entry) {
      cards.push({ word: entry, kind: 'recall', isNew: true });
    });
    /* 진단에서 '아는 단어' 중 아직 확인 안 한 단어: 확인 카드 1번 (복습 큐 맨 뒤) */
    var confirm = [];
    Object.keys(state.diag).forEach(function (k) {
      if (state.diag[k] === 'known' && !state.prog[k] && BY_WORD[k]) confirm.push(BY_WORD[k]);
    });
    shuffle(confirm).slice(0, 5).forEach(function (entry) {
      cards.push({ word: entry, kind: 'recall', isNew: true });
    });
  }
  return shuffle(cards);
}

function startSession(reviewOnly, leechesOnly) {
  var now = new Date();
  var cards = buildSessionCards(reviewOnly, leechesOnly);
  if (!cards.length) {
    UI.screen = 'empty';
    clearActionBar();
    el('app').innerHTML = '<section class="card center">'
      + '<p class="h2">오늘 할 공부가 없어요 🎉</p>'
      + '<p class="muted">복습할 시간이 되면 다시 알려드릴게요.<br>내일 아침에 다시 와요.</p>'
      + '<button class="btn-secondary" type="button" data-act="home">홈으로</button></section>';
    el('app').querySelector('[data-act]').addEventListener('click', renderHome);
    return;
  }
  if (sleepNudgeNeeded(now)) {
    UI.screen = 'night';
    clearActionBar();
    el('app').innerHTML = '<section class="card">'
      + '<p class="h2">🌙 지금은 늦은 밤이에요</p>'
      + '<p class="muted"><b>잠도 공부예요 — 7~8시간 자요.</b><br>지금 외운 것보다, 자고 일어나서 복습하는 게 더 오래 남아요.</p>'
      + '<button class="cta" type="button" data-act="go">그래도 조금만 할래요</button>'
      + '<button class="btn-secondary" type="button" data-act="home">내일 아침에 할게요</button></section>';
    el('app').querySelector('[data-act="go"]').addEventListener('click', function () {
      session = { cards: cards, idx: 0, correct: 0, total: cards.length };
      renderCard();
    });
    el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
    return;
  }
  session = { cards: cards, idx: 0, correct: 0, total: cards.length };
  renderCard();
}

function currentCard() { return session && session.cards[session.idx]; }

function renderCard() {
  if (!session) { renderHome(); return; }
  if (session.idx >= session.cards.length) { finishSession(false); return; }
  UI.screen = 'card'; UI.answered = false; UI.nextFn = null;
  clearActionBar();
  document.body.classList.add('cardview');
  setDday();
  var c = currentCard();
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var p = state.prog[key];
  var kindLabel = c.kind === 'sense2' ? '두 번째 뜻' : c.kind === 'mc' ? '실전 객관식'
    : c.kind === 'discrim' ? '헷갈리는 단어' : (c.isNew ? '새 단어' : '복습');
  var kindClass = c.isNew ? 'blue' : (c.kind === 'mc' || c.kind === 'discrim' ? '' : 'green');

  var html = topbarHtml(session.idx, session.total, 'quit');
  html += '<section class="card">';
  html += '<div class="study-head"><span class="kind ' + kindClass + '">' + kindLabel + '</span>'
    + '<span class="stars">' + starsHtml(p) + '</span></div>';
  html += '<div class="word-row"><span class="word">' + esc(entry.w) + '</span>' + speakBtn(entry.w) + '</div>';
  html += '<p class="pos center">' + esc(entry.pos) + '</p>';
  if (c.kind === 'sense2') {
    html += '<p class="prompt">1번 뜻은 <b>' + esc(entry.mean) + '</b>. 지금은 <b>두 번째 뜻</b>을 외워요.</p>';
  }
  if (isLeech(p)) {
    html += '<div class="leech"><span>⚠️ 이 단어는 ' + (p.fails || 0) + '번 틀렸어요. <b>연상</b> ' + esc(entry.assoc || entry.tip || '') + '</span></div>';
  }
  if (c.kind === 'mc' || c.kind === 'discrim') {
    html += '<p class="prompt">' + (c.kind === 'discrim' ? '뜻이 비슷한 단어들과 견줘 봐요.' : '시험처럼 4개 중에 골라요.') + '</p>';
    var opts = buildMcOptions(entry, WORDS, BY_WORD, true);
    c._opts = opts;
    html += '<div class="opts">';
    opts.forEach(function (o, i) {
      html += '<button class="opt" type="button" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><span class="t">' + esc(o.text) + '</span></button>';
    });
    html += '</div>';
    html += '<p class="kbd-hint"><kbd>1</kbd>–<kbd>4</kbd> 보기</p>';
  } else {
    html += '<p class="prompt">뜻을 한국말로 써 봐요. 모르면 <b>몰라요</b>를 눌러요.</p>';
    html += '<input type="text" id="answer" placeholder="뜻을 써 보세요" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">';
    html += '<div class="row"><button class="cta" type="button" id="check" style="min-height:52px;font-size:16px">답 확인</button>'
      + '<button class="btn-secondary" type="button" id="dontknow" style="flex:0 0 34%">몰라요</button></div>';
    html += '<p class="kbd-hint"><kbd>Enter</kbd> 답 확인</p>';
  }
  html += '<div id="fb"></div>';
  html += '</section>';

  el('app').innerHTML = html;
  bindSpeak();
  el('app').querySelector('[data-act="quit"]').addEventListener('click', function () { finishSession(true); });
  if (c.kind === 'mc' || c.kind === 'discrim') {
    el('app').querySelectorAll('.opt').forEach(function (b) {
      b.addEventListener('click', function () { answerMc(parseInt(b.getAttribute('data-i'), 10), b); });
    });
  } else {
    var input = el('answer');
    if (input) input.focus();
    el('check').addEventListener('click', function () { submitTyped(false); });
    el('dontknow').addEventListener('click', function () { submitTyped(true); });
  }
}

var _advancing = false;
function advanceCard() {
  /* 버튼을 두 번 빠르게 눌러도 카드를 건너뛰지 않게 */
  if (_advancing) return;
  _advancing = true;
  setTimeout(function () { _advancing = false; }, 260);
  var c = currentCard();
  if (!c) { finishSession(false); return; }
  saveOwnSentence(c.word.w.toLowerCase());
  session.idx++;
  renderCard();
}

function showTypedFeedback(entry, key, ok, dontKnow, kind) {
  var right = kind === 'sense2' ? entry.ms[0] : entry.mean;
  var body = '';
  if (kind === 'sense2' && !ok) {
    body += '<p class="note">이건 두 번째 뜻이에요. 1번 뜻은 ‘' + esc(entry.mean) + '’.</p>';
  }
  body += detailsHtml(entry);
  return feedbackPanel(ok, ok ? '맞았어요' : (dontKnow ? '괜찮아요' : '틀렸어요'), esc(right), body);
}

function submitTyped(dontKnow) {
  if (UI.answered || !session) return;
  var c = currentCard();
  if (!c) return;
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var input = el('answer');
  var typed = dontKnow ? '' : (input ? input.value.trim() : '');
  var ok = false;
  if (!dontKnow) ok = c.kind === 'sense2' ? checkSense2(typed, entry) : checkAnswer(typed, entry);
  var now = new Date();
  UI.answered = true;
  if (ok) {
    session.correct++;
    if (c.kind === 'sense2') {
      var p = state.prog[key] || (state.prog[key] = { succ: 0, succDays: [], fails: 0, step: 0, due: null, introduced: todayStr(), sense2: 0, own: '' });
      p.sense2 = 1;
      p.due = nextDue(now.getTime(), Math.max(p.step, 1), nearestExam(now).ts);
    } else {
      recordSuccess(key, now);
    }
  } else {
    recordFail(key, now);
  }
  saveState(state);
  var fb = el('fb');
  fb.innerHTML = showTypedFeedback(entry, key, ok, dontKnow, c.kind) + leechBoxHtml(entry, key);
  var checkBtn = el('check'); if (checkBtn) checkBtn.disabled = true;
  var dkBtn = el('dontknow'); if (dkBtn) dkBtn.disabled = true;
  if (input) input.disabled = true;
  showActionBar('다음 →', advanceCard);
}

function answerMc(i, btn) {
  if (UI.answered || !session) return;
  var c = currentCard();
  if (!c) return;
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var opts = c._opts || [];
  var picked = opts[i];
  if (!picked) return;
  var now = new Date();
  var ok = picked.correct;
  UI.answered = true;
  el('app').querySelectorAll('.opt').forEach(function (b, bi) {
    b.disabled = true;
    if (opts[bi] && opts[bi].correct) b.classList.add('correct');
    else if (bi === i) b.classList.add('wrong');
    else b.classList.add('dim');
  });
  var body = '';
  if (!ok) {
    body += '<div class="fb-explain"><div class="r"><span class="mk2 no">✕</span><span>고른 보기 ‘' + esc(picked.text)
      + '’는 ‘' + esc(picked.word || '') + '’의 뜻이에요.</span></div></div>';
  }
  body += detailsHtml(entry);
  var fb = el('fb');
  fb.innerHTML = feedbackPanel(ok, ok ? '맞았어요' : '틀렸어요', esc(entry.mean), body) + leechBoxHtml(entry, key);
  if (ok) { session.correct++; recordSuccess(key, now); } else { recordFail(key, now); }
  saveState(state);
  showActionBar('다음 →', advanceCard);
}

function finishSession(quit) {
  clearActionBar();
  var sess = session || { idx: 0, correct: 0 };
  var done = sess.idx;
  var correct = sess.correct;
  var mastered = masteredCount();
  var now = new Date();
  var dueTomorrow = 0;
  var tomorrow = now.getTime() + 86400000;
  Object.keys(state.prog).forEach(function (k) {
    var p = state.prog[k];
    if (p.due && p.due <= tomorrow && !isMastered(p)) dueTomorrow++;
  });
  UI.screen = 'result'; UI.answered = false; UI.nextFn = null;
  setDday();
  var html = '<section class="card">';
  html += '<p class="card-k">' + (quit ? '오늘은 여기까지' : '오늘 공부 끝') + '</p>';
  html += '<p class="result-num">' + correct + '<small>/ ' + done + ' 맞았어요</small></p>';
  html += '<div class="result-row"><span>푼 문제</span><b>' + done + '개</b></div>';
  html += '<div class="result-row"><span>외운 단어 (3일 성공)</span><b>' + mastered + '개</b></div>';
  html += '<div class="result-row"><span>내일 복습할 단어</span><b>약 ' + dueTomorrow + '개</b></div>';
  html += '<p class="muted">🌙 오늘 저녁에 배운 단어는 내일 아침에 다시 보면 더 잘 외워져요. <b>잠도 공부예요 — 7~8시간 자요.</b></p>';
  html += '<button class="cta" type="button" data-act="home">홈으로</button>';
  html += '</section>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
  session = null;
}

/* ---------- 키보드 단축키 (리스너는 한 번만 붙여요) ---------- */
function onKeyDown(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  var k = e.key;
  var tag = ((e.target && e.target.tagName) || '').toLowerCase();
  var typing = tag === 'input' || tag === 'textarea';

  if (UI.screen === 'card' && session) {
    if (!UI.answered) {
      var c = currentCard();
      if (!c) return;
      if (c.kind === 'mc' || c.kind === 'discrim') {
        if (k.length === 1 && k >= '1' && k <= '4') {
          e.preventDefault();
          answerMc(parseInt(k, 10) - 1);
        }
      } else if (k === 'Enter') {
        e.preventDefault();
        submitTyped(false);
      }
    } else if (k === 'Enter' || k === 'ArrowRight') {
      /* 피드백이 뜬 뒤에만 다음으로 — 한 번의 Enter로 확인과 다음이 같이 눌리지 않아요 */
      e.preventDefault();
      if (UI.nextFn) UI.nextFn();
    }
    return;
  }

  if (UI.screen === 'diag' && diag) {
    if (k.length === 1 && k >= '1' && k <= '4') {
      e.preventDefault();
      diagAnswer(parseInt(k, 10) - 1);
    } else if (k === '5' || k === '0') {
      e.preventDefault();
      diagSkip();
    } else if (k === 'Enter' && typing) {
      e.preventDefault();
    }
    return;
  }

  if (UI.screen === 'confDrill' && confDrill) {
    if (!UI.answered) {
      if (k.length === 1 && k >= '1' && k <= String(confDrill._opts ? confDrill._opts.length : 0)) {
        e.preventDefault();
        answerConfDrill(parseInt(k, 10) - 1);
      }
    } else if (k === 'Enter' || k === 'ArrowRight') {
      e.preventDefault();
      if (UI.nextFn) UI.nextFn();
    }
  }
}

/* ---------- 시작 ---------- */
function boot() {
  initTheme();
  var toggle = el('theme-toggle');
  if (toggle) toggle.addEventListener('click', toggleTheme);
  document.addEventListener('keydown', onKeyDown);

  var wordsP = fetch('words.json').then(function (r) { return r.json(); });
  /* 헷갈리는 단어 비교: 못 불러와도 본 공부는 그대로 돌아가요 */
  var confP = fetch('confusables.json').then(function (r) { return r.json(); }).catch(function () { return []; });
  Promise.all([wordsP, confP]).then(function (res) {
    WORDS = res[0];
    WORDS.forEach(function (w) { BY_WORD[w.w.toLowerCase()] = w; });
    GROUPS = buildGroups(WORDS);
    CONFUSABLES = Array.isArray(res[1]) ? res[1] : [];
    renderHome();
  }).catch(function (e) {
    el('app').innerHTML = '<section class="card"><p class="h2">단어 파일을 못 불러왔어요 😢</p>'
      + '<p class="muted">앱을 다시 켜 보세요. (words.json이 필요해요)</p></section>';
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}

/* Node/jsdom 테스트용 */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    EXAMS: EXAMS, INTERVALS_MIN: INTERVALS_MIN, MASTER_SUCCESSES: MASTER_SUCCESSES,
    LEECH_FAILS: LEECH_FAILS, MAX_FORECAST: MAX_FORECAST,
    dayStr: dayStr, parseDay: parseDay, nearestExam: nearestExam,
    daysUntilExam: daysUntilExam, isCramMode: isCramMode,
    sleepNudgeNeeded: sleepNudgeNeeded, isEvening: isEvening,
    nextDue: nextDue, isMastered: isMastered, isLeech: isLeech,
    normKo: normKo, checkAnswer: checkAnswer, checkSense2: checkSense2,
    buildGroups: buildGroups, pickNewWords: pickNewWords,
    forecastReviews: forecastReviews, cappedNewCount: cappedNewCount,
    buildMcOptions: buildMcOptions, shuffle: shuffle, blankState: blankState,
    isConfGroupUnlocked: isConfGroupUnlocked, confGroupById: confGroupById,
    buildExportObject: buildExportObject, pickLatestProgress: pickLatestProgress,
    mergeProgress: mergeProgress,
    meaningTokens: meaningTokens, meaningClash: meaningClash,
  };
}
