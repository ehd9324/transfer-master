/* 단어 외우기 — 간격 반복 + 회상 우선 암기 앱 (오프라인 전용)
 * 연구 근거: Dunlosky 2013 / Karpicke & Roediger 2008 / Cepeda 2006·2008 /
 * Kim & Webb 2022 / Pashler 2005 / Mazza 2016 / Tinkham 1993·Nation 2000 /
 * González-Fernández & Webb 2024. 자세한 근거는 build-note.md 참고.
 * 모든 진도는 localStorage에만 저장돼요. 네트워크 호출 없음.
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
    /* 역방향: 나를 syn/ant으로 가진 단어도 같은 묶음 */
    Object.keys(byWord).forEach(function () {});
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

/* ---------- MC 보기 만들기 (헷갈리는 뜻을 보기로) ---------- */
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function buildMcOptions(entry, words, byWord, nearOnly) {
  var opts = [{ text: entry.mean, correct: true, why: '정답이에요.' }];
  var used = {};
  used[normKo(entry.mean)] = 1;
  var distractPool = [];
  /* 1순위: 이 단어의 유의어·반의어의 실제 뜻 (진짜 헷갈리는 보기) */
  (entry.syn || []).concat(entry.ant || []).forEach(function (s) {
    var other = byWord[(s[0] || '').toLowerCase()];
    if (other && other.mean && !used[normKo(other.mean)]) {
      distractPool.push({ text: other.mean, correct: false, word: other.w, why: '‘' + other.w + '’는 ‘' + other.mean + '’라는 뜻이라 달라요.' });
      used[normKo(other.mean)] = 1;
    } else if (s[1] && !used[normKo(s[1])]) {
      distractPool.push({ text: s[1], correct: false, word: s[0], why: '‘' + s[0] + '’는 ‘' + s[1] + '’라는 뜻이라 달라요.' });
      used[normKo(s[1])] = 1;
    }
  });
  distractPool = shuffle(distractPool);
  var need = 3;
  for (var i = 0; i < distractPool.length && need > 0; i++) { opts.push(distractPool[i]); need--; }
  /* 모자라면 같은 품사의 다른 단어 뜻으로 채우기 */
  var rest = shuffle(words.filter(function (w) {
    return w.w.toLowerCase() !== entry.w.toLowerCase() && w.pos === entry.pos && w.mean && !used[normKo(w.mean)];
  }));
  for (var j = 0; j < rest.length && need > 0; j++) {
    opts.push({ text: rest[j].mean, correct: false, word: rest[j].w, why: '‘' + rest[j].w + '’는 ‘' + rest[j].mean + '’라는 뜻이라 달라요.' });
    need--;
  }
  return shuffle(opts);
}

/* ---------- 상태 ---------- */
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

/* ---------- 앱 ---------- */
var WORDS = [];
var BY_WORD = {};
var GROUPS = {};
var CONFUSABLES = []; /* 헷갈리는 단어 비교 묶음 (confusables.json, 못 불러오면 빈 채로) */
var confDrill = null; /* {group, queue:[단어], idx, correct} — 세션 전용, 저장 안 해요 */
var state = loadState();
var session = null; /* {cards:[], idx:0, done:0, correct:0} */

function el(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function todayStr() { return dayStr(new Date()); }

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

/* ---------- 진도 내보내기 / 가져오기 (안드로이드 앱과 파일로 주고받기) ---------- */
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

function renderHome() {
  var now = new Date();
  var exam = nearestExam(now);
  var dleft = daysUntilExam(now);
  el('dday').textContent = exam.name + ' D-' + dleft;
  var due = dueReviews(now.getTime());
  var mastered = masteredCount();
  var leeches = leechList();
  var want = state.newPerDay;
  var cap = cappedNewCount(state, want, now.getTime());
  var f = forecastReviews(state, cap, now.getTime());
  var html = '';
  if (sleepNudgeNeeded(now)) {
    html += '<div class="banner">🌙 지금은 늦은 밤이에요. <b>잠도 공부야 — 7~8시간 자요.</b><br>밤샘은 안 해요. 내일 아침에 복습하면 더 잘 외워져요.</div>';
  } else if (isEvening(now)) {
    html += '<div class="banner blue">🌆 저녁에 배운 단어는 <b>내일 아침</b>에 다시 봐요. 자는 동안 단어가 자리 잡아요.</div>';
  }
  if (isCramMode(now)) {
    html += '<div class="banner">⏰ 시험이 ' + dleft + '일 남았어요. <b>벼락치기 모드</b>예요 — 복습 간격을 시험 날짜에 맞게 줄였어요. 새 단어는 앞쪽에 몰아서 배우고, 마지막 2~3일은 복습과 모의고사만 해요.</div>';
  }
  html += '<div class="card">';
  html += '<div class="stat"><span>오늘 복습할 단어</span><b>' + due.length + '개</b></div>';
  html += '<div class="stat"><span>오늘 새로 배울 단어</span><b>' + cap + '개' + (cap < want ? ' (복습이 많아서 줄였어요)' : '') + '</b></div>';
  html += '<div class="stat"><span>외운 단어 (3일 성공)</span><b>' + mastered + ' / ' + WORDS.length + '</b></div>';
  html += '<div class="progress"><div style="width:' + Math.round(mastered / WORDS.length * 1000) / 10 + '%"></div></div>';
  html += '<div class="stat"><span>어려운 단어 (3번 이상 틀림)</span><b>' + leeches.length + '개</b></div>';
  html += '<p class="muted" style="margin-top:10px">📈 오늘 ' + cap + '개 새로 배우면, 7일 뒤까지 복습이 약 <b>' + f.total + '개</b>가 돼요.'
    + (f.total > MAX_FORECAST ? ' 복습이 ' + MAX_FORECAST + '개를 넘지 않게 새 단어를 줄였어요.' : ' 하루 복습 ' + MAX_FORECAST + '개 안에 들어요.') + '</p>';
  html += '<p class="small" style="margin-top:6px">새 단어 하루 목표: '
    + [10, 20, 30, 50].map(function (n) {
        return '<button class="ghost" style="width:auto;padding:10px 12px;' + (state.newPerDay === n ? 'background:#e0e7ff;border-radius:8px;' : '') + '" data-newperday="' + n + '">' + n + '개</button>';
      }).join(' ') + '</p>';
  html += '<div style="height:12px"></div>';
  if (!state.diagDone) {
    html += '<button data-act="diag">📋 먼저 실력 확인하기 (40문제, 약 5분)</button>';
    html += '<p class="small center" style="margin-top:8px">아는 단어와 모르는 단어를 가려서, 모르는 단어부터 외워요.</p>';
  } else {
    html += '<button data-act="start">오늘 공부 시작하기</button><div style="height:10px"></div>';
    html += '<div class="row"><button class="secondary" data-act="review-only">복습만 하기</button>'
      + '<button class="secondary" data-act="leeches">어려운 단어</button></div><div style="height:10px"></div>';
    html += '<div class="row"><button class="secondary" data-act="diag">실력 확인 다시 하기</button>'
      + '<button class="secondary" data-act="reset">처음부터 다시</button></div>';
    if (CONFUSABLES.length) {
      html += '<div style="height:10px"></div><button class="secondary" data-act="confusables">헷갈리는 단어 비교</button>';
    }
  }
  html += '<div style="height:10px"></div>';
  html += '<div class="row"><button class="secondary" data-act="export">📤 내보내기</button>'
    + '<button class="secondary" data-act="import">📥 가져오기</button></div>';
  html += '<input type="file" id="import-file" accept=".json,application/json" class="hidden">';
  html += '<p class="small center" style="margin-top:6px">핸드폰(안드로이드 앱)과 아이패드 사이에서 진도를 옮기려면<br>내보내기 → 가져오기를 해요. 파일로 주고받아요.</p>';
  html += '<p class="small center" style="margin-top:12px">한 번 맞았다고 외운 게 아니에요. <b>서로 다른 날 3번</b> 맞아야 외운 단어가 돼요.<br>뜻을 먼저 떠올리고(써 보고) 나서 정답을 봐요.</p>';
  html += '</div>';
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
        if (confirm('지금까지의 진도를 모두 지우고 처음부터 시작할까요?')) {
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
          alert('가져왔어요! 새로 ' + res.added + '개, 바꾼 진도 ' + res.updated + '개예요.'
            + (res.exportedAt ? ' (내보낸 날짜: ' + String(res.exportedAt).slice(0, 10) + ')' : ''));
          renderHome();
        } else {
          alert(res.error);
        }
      });
    });
  }
}

/* ---------- 진단 (40문제 MC 인식 테스트) ---------- */
var diag = null;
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
  var now = new Date();
  el('dday').textContent = nearestExam(now).name + ' D-' + daysUntilExam(now);
  if (diag.idx >= diag.words.length) { finishDiag(); return; }
  var w = diag.words[diag.idx];
  var opts = buildMcOptions(w, WORDS, BY_WORD, false);
  var html = '<div class="stepbar">실력 확인 ' + (diag.idx + 1) + ' / ' + diag.words.length + '</div><div style="height:10px"></div>';
  html += '<div class="card"><p class="muted center">이 단어의 뜻을 골라요. 모르면 “모르겠어요”를 눌러요.</p>';
  html += '<div class="word">' + esc(w.w) + '</div><div class="pos">' + esc(w.pos) + '</div>';
  opts.forEach(function (o, i) {
    html += '<button class="opt" data-i="' + i + '">' + esc(o.text) + '</button>';
  });
  html += '<button class="secondary" data-skip="1">모르겠어요</button></div>';
  el('app').innerHTML = html;
  diag._opts = opts;
  el('app').querySelectorAll('.opt').forEach(function (b) {
    b.addEventListener('click', function () {
      var o = diag._opts[parseInt(b.getAttribute('data-i'), 10)];
      diag.results[w.w.toLowerCase()] = o.correct ? 'known' : 'partly';
      diag.idx++; renderDiagCard();
    });
  });
  el('app').querySelector('[data-skip]').addEventListener('click', function () {
    diag.results[w.w.toLowerCase()] = 'unknown';
    diag.idx++; renderDiagCard();
  });
}
function finishDiag() {
  var counts = { known: 0, partly: 0, unknown: 0 };
  Object.keys(diag.results).forEach(function (k) { counts[diag.results[k]]++; });
  state.diag = diag.results;
  state.diagDone = true;
  saveState(state);
  var html = '<div class="card"><h2 style="font-size:1.3rem">실력 확인 결과</h2>'
    + '<div class="stat"><span>아는 단어</span><b>' + counts.known + '개</b></div>'
    + '<div class="stat"><span>애매한 단어 (뜻이 헷갈려요)</span><b>' + counts.partly + '개</b></div>'
    + '<div class="stat"><span>모르는 단어</span><b>' + counts.unknown + '개</b></div>'
    + '<p class="big" style="margin-top:10px">모르는 단어부터, 시험에 자주 나오는 순서대로 외워요. '
    + '아는 단어는 나중에 한 번만 다시 확인해요.</p>'
    + '<p class="small">이건 40개만 뽑아서 본 거라서, 전체 실력과는 다를 수 있어요. 공부하면서 계속 가려져요.</p>'
    + '<button data-act="start">오늘 공부 시작하기</button></div>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act]').addEventListener('click', function () { startSession(false); });
}

/* ---------- 헷갈리는 단어 비교 (confusables.json) ---------- */
/* 열림 조건: 그 묶음의 단어를 하나라도 빠짐없이 공부한 적 있으면 열려요.
 * 공부했다는 건 state.prog에 그 단어가 있다는 뜻이에요. (저장 안 하고, 매번 계산해요) */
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
  var now = new Date();
  el('dday').textContent = nearestExam(now).name + ' D-' + daysUntilExam(now);
  var html = '<div class="card"><h2 style="font-size:1.3rem">헷갈리는 단어 비교</h2>'
    + '<p class="muted">뜻이 비슷해서 헷갈리는 단어들을 나란히 놓고 비교해요. '
    + '묶음에 있는 단어를 <b>모두 한 번씩 공부하면</b> 열려요.</p>';
  CONFUSABLES.forEach(function (g) {
    var unlocked = isConfGroupUnlocked(g);
    var n = confStudiedCount(g);
    html += '<button class="opt' + (unlocked ? '' : ' locked') + '" data-conf="' + esc(g.id) + '"' + (unlocked ? '' : ' disabled') + '>'
      + esc(g.words.join(' · '))
      + '<br><span class="small">' + (unlocked ? '다 공부했어요 — 눌러서 비교해요'
        : '단어를 먼저 공부하면 열려요 (' + n + '/' + g.words.length + ')') + '</span></button>';
  });
  html += '<button class="secondary" data-act="home">처음으로</button></div>';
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
  var now = new Date();
  el('dday').textContent = nearestExam(now).name + ' D-' + daysUntilExam(now);
  var html = '<div class="stepbar">헷갈리는 단어 비교</div><div style="height:10px"></div>';
  g.words.forEach(function (w) {
    var e = BY_WORD[w.toLowerCase()];
    if (!e) return;
    html += '<div class="card" style="margin-bottom:12px">';
    html += '<div class="word" style="font-size:1.7rem">' + esc(e.w) + '</div><div class="pos">' + esc(e.pos) + '</div>';
    html += '<p class="big"><b>뜻:</b> ' + esc(e.mean) + '</p>';
    html += '<div class="diffbox"><b>구별 포인트</b><br>' + esc(g.diff[w] || '') + '</div>';
    html += exampleHtml(e);
    html += '</div>';
  });
  html += '<button data-act="drill">구별하기 연습 시작</button><div style="height:10px"></div>';
  html += '<button class="secondary" data-act="list">목록으로</button><div style="height:10px"></div>';
  html += '<button class="secondary" data-act="home">처음으로</button>';
  el('app').innerHTML = html;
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
  var now = new Date();
  el('dday').textContent = nearestExam(now).name + ' D-' + daysUntilExam(now);
  if (confDrill.idx >= confDrill.queue.length) { renderConfDrillResult(); return; }
  var w = confDrill.queue[confDrill.idx];
  var d = g.drill[w] || { en: '', ko: '' };
  var opts = shuffle(g.words.slice());
  var html = '<div class="stepbar">구별하기 연습 ' + (confDrill.idx + 1) + ' / ' + confDrill.queue.length + '</div><div style="height:10px"></div>';
  html += '<div class="card"><p class="muted center">빈칸( ___ )에 들어갈 단어를 골라요.</p>';
  html += '<p class="big" style="text-align:center"><b>' + esc(d.en) + '</b></p>';
  html += '<p class="muted center">' + esc(d.ko) + '</p>';
  opts.forEach(function (o, i) {
    html += '<button class="opt" data-i="' + i + '">' + esc(o) + '</button>';
  });
  html += '<div id="fb"></div>';
  html += '<p class="center"><button class="ghost" data-act="back" style="width:auto">비교로 돌아가기</button></p>';
  html += '</div>';
  el('app').innerHTML = html;
  confDrill._opts = opts;
  el('app').querySelectorAll('.opt').forEach(function (b) {
    b.addEventListener('click', function () { answerConfDrill(parseInt(b.getAttribute('data-i'), 10)); });
  });
  el('app').querySelector('[data-act="back"]').addEventListener('click', function () { renderConfCompare(g); });
}

function answerConfDrill(i) {
  var g = confDrill.group;
  var picked = confDrill._opts[i];
  var correctWord = confDrill.queue[confDrill.idx];
  var correctEntry = BY_WORD[correctWord.toLowerCase()];
  var ok = picked === correctWord;
  if (ok) confDrill.correct++;
  el('app').querySelectorAll('.opt').forEach(function (b, bi) {
    b.disabled = true;
    var w = confDrill._opts[bi];
    if (w === correctWord) b.classList.add('correct');
    else if (bi === i) b.classList.add('wrong');
  });
  /* 정답 설명 + 틀린 보기마다 왜 안 맞는지 (그 단어의 뜻 + 구별 포인트) */
  var lines = [];
  lines.push('<b>' + (ok ? '맞았어요! ✓' : '틀렸어요. ') + '정답은 ‘' + esc(correctWord) + '’예요.</b>');
  lines.push('뜻: ' + esc(correctEntry ? correctEntry.mean : ''));
  lines.push('구별 포인트: ' + esc(g.diff[correctWord] || ''));
  confDrill._opts.forEach(function (w) {
    if (w === correctWord) return;
    var e = BY_WORD[w.toLowerCase()];
    lines.push('✗ ‘' + esc(w) + '’는 ‘' + esc(e ? e.mean : '') + '’라는 뜻이에요. '
      + esc(g.diff[w] || '') + ' — 그래서 이 문장에는 안 맞아요.');
  });
  var fb = el('fb');
  fb.innerHTML = '<div class="feedback ' + (ok ? 'good' : 'bad') + '" style="margin-top:10px">' + lines.join('<br>') + '</div>'
    + '<div style="height:10px"></div><button id="next">다음 →</button>';
  el('next').addEventListener('click', function () { confDrill.idx++; renderConfDrill(); });
}

function renderConfDrillResult() {
  var g = confDrill.group;
  var total = confDrill.queue.length;
  var correct = confDrill.correct;
  var html = '<div class="card"><h2 style="font-size:1.3rem">구별하기 연습 끝! 🎉</h2>'
    + '<div class="stat"><span>맞힌 문제</span><b>' + correct + ' / ' + total + '</b></div>'
    + '<p class="big" style="margin-top:10px">' + (correct === total
      ? '전부 맞았어요! 이제 이 단어들은 안 헷갈릴 거예요.'
      : '틀린 건 비교 화면에서 다시 봐요. 헷갈리는 단어는 몇 번 견줘 봐야 자리 잡아요.') + '</p>'
    + '<button data-act="compare">비교 다시 보기</button><div style="height:10px"></div>'
    + '<button class="secondary" data-act="home">처음으로</button></div>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act="compare"]').addEventListener('click', function () { renderConfCompare(g); });
  el('app').querySelector('[data-act="home"]').addEventListener('click', renderHome);
}

/* ---------- 학습 세션 ---------- */
function buildSessionCards(reviewOnly, leechesOnly) {
  var now = new Date();
  var nowMs = now.getTime();
  var exam = nearestExam(now);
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
      /* 진단에서 아는 단어는 새 단어로 안 세고, 나중에 확인 카드 1번만 */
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
    el('app').innerHTML = '<div class="card"><p class="big center">오늘 할 공부가 없어요. 🎉</p>'
      + '<p class="muted center">복습할 시간이 되면 다시 알려드릴게요.<br>내일 아침에 다시 와요.</p>'
      + '<button data-act="home">처음으로</button></div>';
    el('app').querySelector('[data-act]').addEventListener('click', renderHome);
    return;
  }
  if (sleepNudgeNeeded(now)) {
    el('app').innerHTML = '<div class="card"><p class="big">🌙 지금은 늦은 밤이에요.</p>'
      + '<p class="big"><b>잠도 공부야 — 7~8시간 자요.</b><br>지금 외운 것보다, 자고 일어나서 복습하는 게 더 오래 남아요.</p>'
      + '<button data-act="go">그래도 조금만 할래요</button><div style="height:10px"></div>'
      + '<button class="secondary" data-act="home">내일 아침에 할게요</button></div>';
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

function currentCard() { return session.cards[session.idx]; }

function renderCard() {
  var now = new Date();
  el('dday').textContent = nearestExam(now).name + ' D-' + daysUntilExam(now);
  if (session.idx >= session.cards.length) { finishSession(); return; }
  var c = currentCard();
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var p = state.prog[key];
  var kindLabel = c.kind === 'sense2' ? '두 번째 뜻' : c.kind === 'mc' ? '실전 객관식' : c.kind === 'discrim' ? '헷갈리는 단어 견주기' : (c.isNew ? '새 단어' : '복습');
  var html = '<div class="stepbar">' + (session.idx + 1) + ' / ' + session.total + ' · ' + kindLabel + '</div><div style="height:10px"></div>';
  html += '<div class="card">';
  html += '<div class="stars">' + starsHtml(p) + '</div>';
  html += '<div class="word">' + esc(entry.w) + '</div><div class="pos">' + esc(entry.pos) + '</div>';
  if (c.kind === 'sense2') {
    html += '<p class="muted center">1번 뜻: <b>' + esc(entry.mean) + '</b><br>지금은 <b>두 번째 뜻</b>을 외워요. 뜻이 달라요.</p>';
  }
  if (isLeech(p)) {
    html += '<div class="leech">⚠️ 이 단어는 ' + (p.fails || 0) + '번 틀린 어려운 단어예요.<br>연상: ' + esc(entry.assoc || entry.tip || '') + '</div>';
  }
  if (c.kind === 'mc' || c.kind === 'discrim') {
    html += '<p class="muted center">' + (c.kind === 'discrim' ? '뜻이 비슷한 단어들과 견줘 봐요.' : '시험처럼 4개 중에 골라요.') + '</p>';
    var opts = buildMcOptions(entry, WORDS, BY_WORD, true);
    c._opts = opts;
    opts.forEach(function (o, i) {
      html += '<button class="opt" data-i="' + i + '">' + esc(o.text) + '</button>';
    });
  } else {
    html += '<p class="muted center">뜻을 한국말로 써 봐요. (다 외우면 “몰라요”를 눌러요)</p>';
    html += '<input type="text" id="answer" placeholder="뜻을 써 보세요" autocomplete="off" autocapitalize="off">';
    html += '<div class="row"><button id="check">답 확인</button>'
      + '<button class="secondary" id="dontknow" style="flex:0 0 34%">몰라요</button></div>';
  }
  html += '<div id="fb"></div>';
  html += '<p class="center"><button class="ghost" data-act="quit" style="width:auto">그만하기</button></p>';
  html += '</div>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act="quit"]').addEventListener('click', function () { finishSession(true); });
  if (c.kind === 'mc' || c.kind === 'discrim') {
    el('app').querySelectorAll('.opt').forEach(function (b) {
      b.addEventListener('click', function () { answerMc(parseInt(b.getAttribute('data-i'), 10), b); });
    });
  } else {
    var input = el('answer');
    input.focus();
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submitTyped(); });
    el('check').addEventListener('click', submitTyped);
    el('dontknow').addEventListener('click', function () { submitTyped(true); });
  }
}

function exampleHtml(entry) {
  if (!entry.ex) return '';
  return '<div class="ex"><b>예문:</b> ' + esc(entry.ex) + '<br><span>' + esc(entry.ko || '') + '</span></div>';
}
function leechBoxHtml(entry, key) {
  var p = state.prog[key];
  if (!isLeech(p)) return '';
  var own = (p && p.own) || '';
  return '<div class="leech" style="margin-top:10px">💡 연상: ' + esc(entry.assoc || entry.tip || '없어요')
    + '<br><label class="small">내 문장 (직접 써 보면 더 잘 외워져요)</label>'
    + '<textarea id="ownsent" rows="2" placeholder="이 단어로 내 문장을 써 봐요">' + esc(own) + '</textarea></div>';
}
function saveOwnSentence(key) {
  var t = el('ownsent');
  if (t && state.prog[key]) { state.prog[key].own = t.value.trim(); saveState(state); }
}
function nextButtonHtml() { return '<div style="height:10px"></div><button id="next">다음 →</button>'; }

function submitTyped(dontKnow) {
  var c = currentCard();
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var input = el('answer');
  var typed = dontKnow ? '' : (input ? input.value.trim() : '');
  var ok = false;
  if (!dontKnow) ok = c.kind === 'sense2' ? checkSense2(typed, entry) : checkAnswer(typed, entry);
  var now = new Date();
  var fb = el('fb');
  if (ok) {
    session.correct++;
    if (c.kind === 'sense2') {
      var p = state.prog[key] || (state.prog[key] = { succ: 0, succDays: [], fails: 0, step: 0, due: null, introduced: todayStr(), sense2: 0, own: '' });
      p.sense2 = 1;
      p.due = nextDue(now.getTime(), Math.max(p.step, 1), nearestExam(now).ts);
    } else {
      recordSuccess(key, now);
    }
    fb.innerHTML = '<div class="feedback good"><b>맞았어요! ✓</b><br>뜻: ' + esc(c.kind === 'sense2' ? entry.ms[0] : entry.mean)
      + exampleHtml(entry) + '</div>' + leechBoxHtml(entry, key) + nextButtonHtml();
  } else {
    recordFail(key, now);
    var right = c.kind === 'sense2' ? entry.ms[0] : entry.mean;
    fb.innerHTML = '<div class="feedback bad"><b>' + (dontKnow ? '괜찮아요. ' : '틀렸어요. ') + '정답은 “' + esc(right) + '”예요.</b>'
      + (c.kind === 'sense2' ? '<br>1번 뜻 “' + esc(entry.mean) + '”이랑은 달라요.' : '')
      + exampleHtml(entry) + '</div>' + leechBoxHtml(entry, key) + nextButtonHtml();
  }
  saveState(state);
  var checkBtn = el('check'); if (checkBtn) checkBtn.disabled = true;
  var dkBtn = el('dontknow'); if (dkBtn) dkBtn.disabled = true;
  if (input) input.disabled = true;
  el('next').addEventListener('click', function () { saveOwnSentence(key); session.idx++; renderCard(); });
}

function answerMc(i, btn) {
  var c = currentCard();
  var entry = c.word;
  var key = entry.w.toLowerCase();
  var opts = c._opts;
  var picked = opts[i];
  var now = new Date();
  var ok = picked.correct;
  el('app').querySelectorAll('.opt').forEach(function (b, bi) {
    b.disabled = true;
    if (opts[bi].correct) b.classList.add('correct');
    else if (bi === i) b.classList.add('wrong');
  });
  var expl = opts.map(function (o) {
    return (o.correct ? '✓ ' : '✗ ') + esc(o.text) + ' — ' + esc(o.why);
  }).join('<br>');
  var fb = el('fb');
  if (ok) {
    session.correct++;
    recordSuccess(key, now);
    fb.innerHTML = '<div class="feedback good"><b>맞았어요! ✓</b><br>' + expl + exampleHtml(entry) + '</div>' + leechBoxHtml(entry, key) + nextButtonHtml();
  } else {
    recordFail(key, now);
    fb.innerHTML = '<div class="feedback bad"><b>틀렸어요. 정답은 “' + esc(entry.mean) + '”예요.</b><br>' + expl
      + exampleHtml(entry) + '</div>' + leechBoxHtml(entry, key) + nextButtonHtml();
  }
  saveState(state);
  el('next').addEventListener('click', function () { saveOwnSentence(key); session.idx++; renderCard(); });
}

function finishSession(quit) {
  var done = session.idx;
  var correct = session.correct;
  var mastered = masteredCount();
  var now = new Date();
  var dueTomorrow = 0;
  var tomorrow = now.getTime() + 86400000;
  Object.keys(state.prog).forEach(function (k) {
    var p = state.prog[k];
    if (p.due && p.due <= tomorrow && !isMastered(p)) dueTomorrow++;
  });
  var html = '<div class="card"><h2 style="font-size:1.3rem">' + (quit ? '오늘은 여기까지 👋' : '오늘 공부 끝! 🎉') + '</h2>'
    + '<div class="stat"><span>푼 문제</span><b>' + done + '개</b></div>'
    + '<div class="stat"><span>맞힌 문제</span><b>' + correct + '개</b></div>'
    + '<div class="stat"><span>외운 단어 (3일 성공)</span><b>' + mastered + '개</b></div>'
    + '<p class="big" style="margin-top:10px">내일 복습할 단어는 약 <b>' + dueTomorrow + '개</b>예요.</p>'
    + '<p class="muted">🌙 오늘 저녁에 배운 단어는 내일 아침에 다시 보면 더 잘 외워져요. <b>잠도 공부야 — 7~8시간 자요.</b></p>'
    + '<button data-act="home">처음으로</button></div>';
  el('app').innerHTML = html;
  el('app').querySelector('[data-act]').addEventListener('click', renderHome);
  session = null;
}

/* ---------- 시작 ---------- */
function boot() {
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
    el('app').innerHTML = '<div class="card"><p class="big">단어 파일을 못 불러왔어요. 😢</p><p class="muted">앱을 다시 켜 보세요. (words.json이 필요해요)</p></div>';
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
  };
}
