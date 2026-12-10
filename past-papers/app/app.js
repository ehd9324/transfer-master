/* ============================================================
   17개교 기출 통합 풀이 앱 — app.js
   데이터는 별도 JSON으로 읽어옴: ../data/<슬러그>/<연도>.json
   (이 앱은 file:// 로 열면 fetch가 막히므로, http 서버나 GitHub Pages로 봐야 함)
   ============================================================ */

/* ---------------- 학교·연도 구성 ----------------
   연도 상태 3종:
   (a) inapp — 이 앱의 데이터 파일로 풀이 (파일이 없으면 "준비 중")
   (b) external — 이미 인터랙티브로 있는 기존 앱으로 연결
   (c) unavailable — 없음 (이유 표시)
   인하대는 17개교 범위 밖이라 넣지 않음. */
var SCHOOLS = [
  { slug: 'sungkyunkwan', ko: '성균관대' },
  { slug: 'sogang', ko: '서강대' },
  { slug: 'hanyang', ko: '한양대' },
  { slug: 'cau', ko: '중앙대' },
  { slug: 'khu', ko: '경희대' },
  { slug: 'ewha', ko: '이화여대' },
  { slug: 'hufs', ko: '한국외대' },
  { slug: 'uos', ko: '서울시립대' },
  { slug: 'konkuk', ko: '건국대' },
  { slug: 'dongguk', ko: '동국대' },
  { slug: 'hongik', ko: '홍익대' },
  { slug: 'soongsil', ko: '숭실대' },
  { slug: 'sejong', ko: '세종대' },
  { slug: 'kookmin', ko: '국민대' },
  { slug: 'sookmyung', ko: '숙명여대' },
  { slug: 'dankook', ko: '단국대' },
  { slug: 'gachon', ko: '가천대' }
];
var YEARS = [2023, 2024, 2025, 2026];

/* 이 앱의 데이터 파일로 푸는 연도 (추출 작업 중) */
var IN_APP_YEARS = {
  cau: [2023],
  sejong: [2023, 2024, 2025, 2026],
  dongguk: [2023, 2024, 2025, 2026],
  soongsil: [2023, 2024, 2025, 2026],
  dankook: [2023, 2024, 2025, 2026],
  sungkyunkwan: [2023, 2024, 2025],
  sogang: [2023, 2024, 2025],
  hanyang: [2023, 2024, 2025, 2026],
  hufs: [2023, 2024, 2025, 2026],
  hongik: [2023, 2024, 2025, 2026],
  uos: [2023, 2024, 2025, 2026],
  ewha: [2023],
  sookmyung: [2023, 2024, 2025, 2026],
  gachon: [2023, 2024, 2025, 2026]
};

/* 이미 인터랙티브로 있는 실전 기출 — 기존 앱으로 연결 (중복 추출 금지) */
var EXTERNAL = {
  konkuk: { years: [2023, 2024, 2025, 2026], url: 'https://ehd9324.github.io/kku-prep/', info: '40문항 · 60분 · 5지선다 · 100점 (2025 A/B형은 같은 문제)' },
  khu: { years: [2023, 2024, 2025, 2026], url: 'https://ehd9324.github.io/transfer-master/khu/', info: '40문항 · 90분 · 5지선다' },
  cau: { years: [2024, 2025, 2026], url: 'https://ehd9324.github.io/transfer-master/cau/', info: '40문항 · 60분 · 4지선다 · 100점' },
  kookmin: { mock: true, url: 'https://ehd9324.github.io/transfer-master/kookmin/', info: '동형 모의고사 2회 · 40문항 · 60분 · 4지선다 · 100점' }
};

/* 2027 예상 모의고사 — dailyfreetoolbox 은행 기반 연습문제 (실제 기출 아님).
   파일: data/<슬러그>/2027mock1~3.json. 기출 연도 목록과는 따로 보여줌. */
var MOCK_SCHOOLS = ['sungkyunkwan', 'sogang', 'hanyang', 'dongguk', 'hongik', 'soongsil', 'dankook', 'gachon'];
var MOCK_FILES = ['2027mock1', '2027mock2', '2027mock3'];
var MOCK_NOTE = '기출 유형을 분석해 새로 만든 연습문제입니다. 실제 기출이 아니고, 학원의 \'적중 예상\' 상품도 아닙니다.';

/* 없음 — 이유를 함께 표시 */
var UNAVAILABLE_REASON = {
  kookmin: '실전 기출이 어느 곳에도 없어요. 공식 자료도, 학원 자료도 2021년 이후 것이 없어요.',
  sungkyunkwan2026: '구할 수 없어요. 유료 자료만 있어요.',
  sogang2026: '구할 수 없어요. 유료 자료만 있어요.',
  ewha: '구할 수 없어요. 유료 자료만 있어요.'
};
function unavailableReason(slug, year) {
  if (slug === 'kookmin') return UNAVAILABLE_REASON.kookmin;
  if (slug === 'sungkyunkwan' && year === 2026) return UNAVAILABLE_REASON.sungkyunkwan2026;
  if (slug === 'sogang' && year === 2026) return UNAVAILABLE_REASON.sogang2026;
  if (slug === 'ewha') return UNAVAILABLE_REASON.ewha;
  return '구할 수 없어요.';
}

/* 연도 상태 판정: { kind: 'inapp' | 'external' | 'unavailable', url?, info? }
   in-app을 먼저 봅니다. 앞으로 in-app이 생기면 외부 링크보다 우선합니다. */
function yearStatus(slug, year) {
  var list = IN_APP_YEARS[slug] || [];
  if (list.indexOf(year) >= 0) return { kind: 'inapp' };
  var ex = EXTERNAL[slug];
  if (ex && ex.years && ex.years.indexOf(year) >= 0) {
    return { kind: 'external', url: ex.url, info: ex.info };
  }
  return { kind: 'unavailable', reason: unavailableReason(slug, year) };
}
function schoolBySlug(slug) {
  for (var i = 0; i < SCHOOLS.length; i++) if (SCHOOLS[i].slug === slug) return SCHOOLS[i];
  return null;
}

/* 정답 등급 표시 */
var GRADE_LABEL = { '공식': '공식 정답', '비공식': '비공식 정답', '독립 풀이': '독립 풀이 정답', '사이트 제공': '사이트 제공 정답' };
var GRADE_CHIP = { '공식': 'green', '비공식': 'gold', '독립 풀이': 'blue', '사이트 제공': 'purple' };
function gradeChip(g) {
  if (!g) return '';
  var cls = GRADE_CHIP[g] || 'grey';
  return '<span class="chip ' + cls + '">정답 ' + esc(GRADE_LABEL[g] || g) + '</span>';
}
function gradeNote(g) {
  if (g === '공식') return '이 시험의 정답은 학교가 공개한 공식 정답입니다.';
  if (g === '비공식') return '이 시험의 정답은 학원·커뮤니티에서 나온 정답표입니다. 공식 정답이 아닙니다.';
  if (g === '독립 풀이') return '이 시험의 정답은 공식 정답이 없어서 직접 풀어서 정한 것입니다.';
  if (g === '사이트 제공') return '이 시험의 정답은 문제를 만든 사이트(dailyfreetoolbox)가 제공한 정답입니다. 공식 정답이 아닙니다.';
  return '';
}

var DATA_BASE = '../data/';
var CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
var TYPE_LABEL = {
  grammar: '문법', grammar_err: '문법', synonym: '어휘 · 동의어', vocab: '어휘', logic: '논리',
  reading: '독해', blank: '빈칸', multi_blank: '장문 빈칸', cloze: '빈칸 독해',
  analogy: '유추', error: '어법', dialogue: '대화 흐름', '대화흐름': '대화 흐름'
};
function typeLabel(t) { return TYPE_LABEL[t] || t || '기타'; }

/* ---------------- 도구 ---------------- */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
/* [u]...[/u] → <u>, [1]..[5] → 동그라미 숫자, **...** → 굵게. 빈칸 ____ 은 그대로 둠. */
function fmt(s) {
  if (s == null) return '';
  var t = esc(s);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\[u\]([\s\S]*?)\[\/u\]/g, '<u>$1</u>');
  t = t.replace(/\[([1-5])\]/g, function (m, n) { return '<i class="mk">' + CIRC[+n - 1] + '</i>'; });
  return t;
}
function paras(s) {
  if (!s) return '';
  return String(s).split(/\n+/).filter(function (p) { return p.trim(); })
    .map(function (p) { return '<p>' + fmt(p) + '</p>'; }).join('');
}
/* 선택지처럼 줄바꿈이 뜻을 가르는 경우: 줄바꿈을 <br>로 */
function fmtLines(s) { return fmt(s).replace(/\n/g, '<br>'); }
function plainText(s) {
  if (s == null) return '';
  return String(s).replace(/\[u\]|\[\/u\]/g, '')
    .replace(/\[([1-5])\]/g, function (m, n) { return CIRC[+n - 1]; })
    .replace(/\*\*([^*]+)\*\*/g, '$1');
}
function shortStem(item) {
  var t = plainText(item.stem || item.text || item.passage || '');
  return esc(t.length > 60 ? t.slice(0, 60) + '…' : t);
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function mmss(ms) {
  ms = Math.max(0, ms);
  var s = Math.round(ms / 1000);
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}
function pts(n) { return (Math.round(n * 10) / 10) + '점'; }
function toast(msg, ms) {
  var t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.classList.remove('on'); }, ms || 1900);
}
function hideToast() {
  var t = $('#toast'); if (!t) return;
  clearTimeout(toast._t);
  t.classList.remove('on');
}
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

/* ---------------- 테마 (밝기/어둡기) ---------------- */
var THEME_KEY = 'pp.theme';
function applyTheme(mode) {
  if (mode === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  var b = $('#themeBtn');
  if (b) b.textContent = mode === 'dark' ? '☀️ 밝게' : '🌙 다크';
  lsSet(THEME_KEY, mode);
  inkRedrawAll();
}
function themeMode() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

/* ---------------- 화면 전환 ---------------- */
function showView(v) {
  $$('section[data-view]').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-view') === v); });
  window.scrollTo(0, 0);
}

/* ---------------- 풀이 결과 기록 (분석 탭용) ---------------- */
var RESULTS_KEY = 'pp.results';
function readResults() {
  try { var o = JSON.parse(lsGet(RESULTS_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
  catch (e) { return {}; }
}
function saveResult(examKey, entry) {
  var all = readResults();
  var list = all[examKey] || [];
  list.unshift(entry);
  all[examKey] = list.slice(0, 5);
  lsSet(RESULTS_KEY, JSON.stringify(all));
}
function examKey(slug, year) { return slug + '|' + year; }

/* ---------------- 데이터 읽기 ----------------
   준비된 시험 목록은 data/manifest.json 한 번만 읽어요.
   manifest가 있으면 없는 연도는 fetch 자체를 안 해서 콘솔에 404가 안 남아요.
   manifest가 아직 없으면(생성 전) 파일별로 직접 확인하는 방식으로 넘어가요.
   manifest 형식: {"gachon":[2023], "cau":[2023]} — tools/make-manifest.py로 생성. */
var dataCache = {};   /* "slug|year" -> 시험 JSON 또는 null(없음/준비 중) */
var dataChecked = {}; /* "slug|year" -> true (준비 중 여부까지 확인됨) */
var manifestPromise = null;
function loadManifest() {
  if (manifestPromise) return manifestPromise;
  manifestPromise = fetch(DATA_BASE + 'manifest.json', { cache: 'no-store' }).then(function (r) {
    if (!r.ok) return null;
    return r.json().catch(function () { return null; });
  }).catch(function () { return null; });
  return manifestPromise;
}
function dataUrl(slug, year) { return DATA_BASE + slug + '/' + year + '.json'; }

/* 시험 파일 하나를 읽는 공통 경로.
   기출은 연도 파일(2026.json), 모의고사는 명시적 파일(2027mock1.json)로 부름.
   모의고사 파일명은 연도가 아니라서, 연도 기반 경로(dataUrl)로는 못 찾음. */
function loadExamFile(slug, file, cacheKey, validYear, inManifest) {
  if (dataChecked[cacheKey]) return Promise.resolve(dataCache[cacheKey]);
  return loadManifest().then(function (man) {
    if (dataChecked[cacheKey]) return dataCache[cacheKey];
    if (man && !inManifest(man)) {
      /* manifest에 없는 시험 — 파일이 없다는 뜻이라 fetch를 안 해요 */
      dataCache[cacheKey] = null; dataChecked[cacheKey] = true; return null;
    }
    return fetch(DATA_BASE + slug + '/' + file, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) { dataCache[cacheKey] = null; dataChecked[cacheKey] = true; return null; }
      return r.json().then(function (j) {
        var errs = validateExam(j, slug, validYear);
        if (errs.length) { dataCache[cacheKey] = { __error: errs }; dataChecked[cacheKey] = true; return dataCache[cacheKey]; }
        dataCache[cacheKey] = j; dataChecked[cacheKey] = true; return j;
      }, function () {
        dataCache[cacheKey] = { __error: ['JSON 형식이 잘못되었습니다. 파일을 열어보세요.'] };
        dataChecked[cacheKey] = true; return dataCache[cacheKey];
      });
    }).catch(function () { dataCache[cacheKey] = null; dataChecked[cacheKey] = true; return null; });
  });
}

function fetchExam(slug, year) {
  return loadExamFile(slug, year + '.json', examKey(slug, year), year, function (man) {
    return man[slug] && man[slug].indexOf(year) >= 0;
  });
}
/* 모의고사는 manifest의 mocks 목록으로 확인하고, 파일명으로 직접 불러옴 */
function fetchExamFile(slug, file) {
  return loadExamFile(slug, file + '.json', examKey(slug, file), 2027, function (man) {
    return man.mocks && man.mocks[slug] && man.mocks[slug].indexOf(file) >= 0;
  });
}

/* 추출 작업자가 지켜야 할 형식 — 어기면 시험이 안 열리고 이유를 보여줌 */
function validateExam(j, slug, year) {
  var errs = [];
  if (!j || typeof j !== 'object') return ['JSON이 시험 객체가 아닙니다.'];
  if (j.school && j.school !== slug) errs.push('school이 폴더 이름(' + slug + ')과 다릅니다: ' + j.school);
  if (j.year && +j.year !== +year) errs.push('year가 파일 이름(' + year + ')과 다릅니다: ' + j.year);
  if (!Array.isArray(j.blocks) || !j.blocks.length) errs.push('blocks가 비어 있습니다.');
  if (!j.total) errs.push('total(문항 수)이 없습니다.');
  if (!j.minutes) errs.push('minutes(시험 시간, 분)가 없습니다.');
  if (!j.choices || (j.choices !== 4 && j.choices !== 5)) errs.push('choices는 4 또는 5여야 합니다.');
  if (j.answerGrade && ['공식', '비공식', '독립 풀이', '사이트 제공'].indexOf(j.answerGrade) < 0)
    errs.push('answerGrade는 "공식" / "비공식" / "독립 풀이" / "사이트 제공" 중 하나여야 합니다: ' + j.answerGrade);
  var n = 0;
  (j.blocks || []).forEach(function (b, bi) {
    if (!Array.isArray(b.items)) { errs.push('blocks[' + bi + ']에 items가 없습니다.'); return; }
    b.items.forEach(function (it, ii) {
      n++;
      var where = 'blocks[' + bi + '].items[' + ii + ']';
      if (it.no == null) errs.push(where + ': no(문항 번호)가 없습니다.');
      if (!Array.isArray(it.options) || it.options.length < 2) errs.push(where + ': options(선택지)가 없습니다.');
      else if (it.answer == null || it.answer < 1 || it.answer > it.options.length)
        errs.push(where + ': answer가 1~' + it.options.length + ' 사이의 숫자가 아닙니다.');
      if (it.points == null) errs.push(where + ': points(배점)가 없습니다.');
      /* 대화 흐름처럼 선택지 자체가 문제 내용인 문항은 stem/text/passage가
         비어 있을 수 있어요. 그럴 땐 블록 지시문(instr)이 있으면 됩니다. */
      if (!it.stem && !it.text && !it.passage && !b.instr) errs.push(where + ': stem/text/passage가 모두 없고 블록 지시문(instr)도 없습니다.');
    });
  });
  if (j.total && n !== +j.total) errs.push('total(' + j.total + ')과 실제 문항 수(' + n + ')가 다릅니다.');
  return errs.slice(0, 12);
}

/* ---------------- 홈 ---------------- */
var curSchool = null;   /* 현재 보고 있는 학교 slug */
var schoolTab = 'years'; /* 'years' | 'analysis' */

function countsFor(slug) {
  var inapp = 0, ext = 0, none = 0;
  YEARS.forEach(function (y) {
    var st = yearStatus(slug, y);
    if (st.kind === 'inapp') inapp++;
    else if (st.kind === 'external') ext++;
    else none++;
  });
  return { inapp: inapp, ext: ext, none: none };
}
function doneCountFor(slug) {
  var all = readResults(), n = 0;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf(slug + '|') === 0 && all[k].length) n++;
  });
  return n;
}

function renderHome() {
  stopTick();
  inkShowUI(false);
  var host = $('#homeRoot');
  var cards = SCHOOLS.map(function (sc) {
    var c = countsFor(sc.slug);
    var done = doneCountFor(sc.slug);
    var meta = '앱에서 풀기 ' + c.inapp + '개년 · 기존 앱 ' + c.ext + '개년' + (c.none ? ' · 없음 ' + c.none + '개년' : '');
    return '<button type="button" class="card school-card" data-act="open-school" data-school="' + sc.slug + '">' +
      '<span class="chip blue">' + sc.ko + '</span>' +
      '<h3>' + esc(sc.ko) + ' 기출</h3>' +
      '<p>2023~2026년 · ' + meta + '</p>' +
      (done ? '<p class="done">푼 시험 ' + done + '개</p>' : '') +
      '</button>';
  }).join('');
  var mockCards = MOCK_SCHOOLS.map(function (slug) {
    var sc = schoolBySlug(slug);
    return '<button type="button" class="card school-card" data-act="open-school" data-school="' + slug + '">' +
      '<span class="chip purple">' + sc.ko + '</span>' +
      '<h3>' + esc(sc.ko) + ' 예상 모의고사</h3>' +
      '<p>2027년 · 3회분 · dailyfreetoolbox</p>' +
      '</button>';
  }).join('');
  host.innerHTML =
    '<div class="card pad">' +
    '<div class="row"><span class="chip gold">17개교</span><span class="chip">2023~2026년 기출</span></div>' +
    '<h2>학교를 골라 기출을 풀어요</h2>' +
    '<p class="muted" style="font-size:13.5px">학교를 고르고 연도를 고르면, 그 학교 실제 형식 그대로 문제를 풀고 바로 채점할 수 있어요. 답을 고르기 전에는 정답과 해설이 보이지 않아요.</p>' +
    '<div class="note"><span class="t">정답은 어떻게 정해졌나요?</span>' +
    '학교가 공개한 공식 정답이 있는 시험은 단국대뿐이에요. 다른 시험은 학원·커뮤니티 정답표(비공식)이거나, 공식 정답이 없어서 직접 풀어서 정한 것(독립 풀이)이에요. 각 시험 화면에 정답 종류를 꼭 표시해요.</div>' +
    '</div>' +
    '<div class="school-grid">' + cards + '</div>' +
    '<div class="card pad" style="margin-top:14px">' +
    '<div class="row"><span class="chip purple">2027 예상 모의고사</span><span class="chip">dailyfreetoolbox</span></div>' +
    '<h2>2027 예상 모의고사</h2>' +
    '<p class="muted" style="font-size:13.5px">' + esc(MOCK_NOTE) + ' 정답은 사이트가 제공한 정답이고, 공식 정답이 아니에요. 학교를 고르면 아래 기출 연도 목록 밑에서 모의고사 3회를 풀 수 있어요.</p>' +
    '</div>' +
    '<div class="school-grid">' + mockCards + '</div>' +
    '<p class="tiny muted" style="margin-top:14px">인하대는 이 앱 범위 밖이라 여기에 없어요. 국민대 실전 기출은 어느 곳에도 없어서, 동형 모의고사만 기존 앱으로 연결해요.</p>';
  showView('home');
}

/* ---------------- 학교 화면 (연도 고르기 + 분석) ---------------- */
function renderSchool(slug, tab) {
  var sc = schoolBySlug(slug);
  if (!sc) { renderHome(); return; }
  curSchool = slug;
  schoolTab = tab || 'years';
  stopTick();
  inkShowUI(false);
  var host = $('#schoolRoot');
  host.innerHTML =
    '<button class="btn ghost sm" type="button" data-act="go-home">← 학교 목록으로</button>' +
    '<div class="card pad" style="margin-top:10px">' +
    '<div class="row"><span class="chip blue">' + esc(sc.ko) + '</span><span class="chip">2023~2026년</span></div>' +
    '<h2>' + esc(sc.ko) + ' 기출</h2>' +
    '<p class="muted" style="font-size:13.5px">연도를 고르면 시험을 풀 수 있어요. "준비 중"인 연도는 추출이 끝나면 열려요.</p>' +
    '</div>' +
    '<div class="tabs" role="tablist">' +
    '<button type="button" class="tabbtn' + (schoolTab === 'years' ? ' on' : '') + '" data-act="school-tab" data-tab="years">연도 고르기</button>' +
    '<button type="button" class="tabbtn' + (schoolTab === 'analysis' ? ' on' : '') + '" data-act="school-tab" data-tab="analysis">분석</button>' +
    '</div>' +
    '<div id="schoolBody"><p class="muted small">불러오는 중…</p></div>';
  showView('school');
  if (schoolTab === 'years') renderYearList(slug);
  else renderAnalysis(slug);
}

function yearCardHTML(sc, year, st, examOrNull, savedState) {
  var title = year + '년 기출';
  var badge = '', body = '', btns = '';
  if (st.kind === 'external') {
    badge = '<span class="chip blue">기존 앱으로 풀기</span>';
    body = '<p>' + esc(st.info || '') + '</p><p>이미 인터랙티브로 있는 기출이라, 기존 앱으로 연결해요. 이 앱에 다시 만들지 않아요.</p>';
    btns = '<a class="btn primary" href="' + esc(st.url) + '" target="_blank" rel="noopener">기존 앱에서 풀기</a>';
  } else if (st.kind === 'unavailable') {
    badge = '<span class="chip grey">없음</span>';
    body = '<p>' + esc(st.reason) + '</p>';
    btns = '<button class="btn" type="button" disabled>풀 수 없어요</button>';
  } else {
    /* inapp — 데이터 파일이 있어야 풀 수 있음 */
    if (examOrNull && !examOrNull.__error) {
      badge = '<span class="chip green">앱에서 풀기</span>' + gradeChip(examOrNull.answerGrade);
      body = '<p>' + examOrNull.total + '문항 · ' + examOrNull.minutes + '분 · ' + examOrNull.choices + '지선다 · ' +
        (examOrNull.maxScore != null ? examOrNull.maxScore + '점 만점' : '만점 미표기') +
        (examOrNull.penalty ? ' · 오답감점 -1/4' : '') + '</p>' +
        (examOrNull.pointNote ? '<p>' + esc(examOrNull.pointNote) + '</p>' : '') +
        (gradeNote(examOrNull.answerGrade) ? '<p>' + esc(gradeNote(examOrNull.answerGrade)) + '</p>' : '');
      var last = null;
      var all = readResults();
      if (all[examKey(sc.slug, year)] && all[examKey(sc.slug, year)].length) last = all[examKey(sc.slug, year)][0];
      if (savedState && savedState.status !== 'done' && savedState.status !== 'idle' &&
          Object.keys(savedState.answers || {}).length > 0) {
        btns = '<button class="btn primary" type="button" data-act="resume-exam" data-school="' + sc.slug + '" data-year="' + year + '">이어서 풀기 · ' + answeredN(savedState) + '문항 응답됨</button>' +
          '<button class="btn ghost" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-year="' + year + '">처음부터 다시 시작</button>';
      } else if (savedState && savedState.status === 'done' && savedState.result) {
        btns = '<button class="btn primary" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-year="' + year + '">다시 풀기</button>' +
          '<button class="btn" type="button" data-act="view-result" data-school="' + sc.slug + '" data-year="' + year + '">지난 결과 보기 · ' + savedState.result.score + '점</button>';
      } else {
        btns = '<button class="btn primary" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-year="' + year + '">시험 시작</button>';
      }
      if (last) body += '<p>최근 결과: ' + last.score + '점 · ' + last.correct + '/' + last.total + '문항 정답 (' + last.date + ')</p>';
    } else if (examOrNull && examOrNull.__error) {
      badge = '<span class="chip red">데이터 오류</span>';
      body = '<p>데이터 파일에 문제가 있어서 아직 열 수 없어요. 추출 담당자가 고치는 중이에요.</p>' +
        '<div class="errbox"><b>파일 문제</b><ul>' + examOrNull.__error.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
      btns = '<button class="btn" type="button" disabled>열 수 없어요</button>';
    } else {
      badge = '<span class="chip grey">준비 중</span>';
      body = '<p>아직 추출 중이에요. 추출이 끝나면 이 자리에서 풀 수 있어요.</p>';
      btns = '<button class="btn" type="button" disabled>준비 중이에요</button>';
    }
  }
  return '<div class="card year-card">' +
    '<div class="row">' + badge + '</div>' +
    '<h3>' + title + '</h3>' + body +
    '<div class="actions">' + btns + '</div>' +
    '</div>';
}

/* 2027 예상 모의고사 카드 — 기출 연도 카드와 따로 보여줌 */
function mockRound(file) {
  var m = String(file).match(/mock(\d+)/);
  return m ? +m[1] : '';
}
function mockCardHTML(sc, file, examOrNull, savedState) {
  var round = mockRound(file);
  var title = '2027 예상 모의고사 ' + round + '회';
  var badge = '', body = '', btns = '';
  if (examOrNull && !examOrNull.__error) {
    badge = '<span class="chip purple">예상 모의고사</span>' + gradeChip(examOrNull.answerGrade);
    body = '<p>' + examOrNull.total + '문항 · ' + examOrNull.minutes + '분 · ' + examOrNull.choices + '지선다 · ' +
      (examOrNull.maxScore != null ? examOrNull.maxScore + '점 만점' : '만점 미표기') +
      (examOrNull.penalty ? ' · 오답감점 -1/4' : '') + '</p>' +
      '<p>출처: dailyfreetoolbox</p>' +
      '<p>' + esc(MOCK_NOTE) + '</p>' +
      (gradeNote(examOrNull.answerGrade) ? '<p>' + esc(gradeNote(examOrNull.answerGrade)) + '</p>' : '');
    var last = null;
    var all = readResults();
    if (all[examKey(sc.slug, file)] && all[examKey(sc.slug, file)].length) last = all[examKey(sc.slug, file)][0];
    if (savedState && savedState.status !== 'done' && savedState.status !== 'idle' &&
        Object.keys(savedState.answers || {}).length > 0) {
      btns = '<button class="btn primary" type="button" data-act="resume-exam" data-school="' + sc.slug + '" data-file="' + file + '">이어서 풀기 · ' + answeredN(savedState) + '문항 응답됨</button>' +
        '<button class="btn ghost" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-file="' + file + '">처음부터 다시 시작</button>';
    } else if (savedState && savedState.status === 'done' && savedState.result) {
      btns = '<button class="btn primary" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-file="' + file + '">다시 풀기</button>' +
        '<button class="btn" type="button" data-act="view-result" data-school="' + sc.slug + '" data-file="' + file + '">지난 결과 보기 · ' + savedState.result.score + '점</button>';
    } else {
      btns = '<button class="btn primary" type="button" data-act="start-exam" data-school="' + sc.slug + '" data-file="' + file + '">시험 시작</button>';
    }
    if (last) body += '<p>최근 결과: ' + last.score + '점 · ' + last.correct + '/' + last.total + '문항 정답 (' + last.date + ')</p>';
  } else if (examOrNull && examOrNull.__error) {
    badge = '<span class="chip red">데이터 오류</span>';
    body = '<p>데이터 파일에 문제가 있어서 아직 열 수 없어요. 추출 담당자가 고치는 중이에요.</p>' +
      '<div class="errbox"><b>파일 문제</b><ul>' + examOrNull.__error.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    btns = '<button class="btn" type="button" disabled>열 수 없어요</button>';
  } else {
    badge = '<span class="chip grey">준비 중</span>';
    body = '<p>아직 추출 중이에요. 추출이 끝나면 이 자리에서 풀 수 있어요.</p>';
    btns = '<button class="btn" type="button" disabled>준비 중이에요</button>';
  }
  return '<div class="card year-card">' +
    '<div class="row">' + badge + '</div>' +
    '<h3>' + title + '</h3>' + body +
    '<div class="actions">' + btns + '</div>' +
    '</div>';
}

function renderYearList(slug) {
  var sc = schoolBySlug(slug);
  var body = $('#schoolBody');
  if (!body) return;
  /* 국민대: 실전 없음 + 동형 모의고사 2회 연결 */
  var extra = '';
  if (slug === 'kookmin') {
    extra = '<div class="card year-card">' +
      '<div class="row"><span class="chip gold">동형 모의고사</span><span class="chip blue">기존 앱으로 풀기</span></div>' +
      '<h3>국민대 동형 모의고사 제1회 · 제2회</h3>' +
      '<p>국민대 실전 기출은 없어요. 대신 실제 형식(40문항 · 60분 · 4지선다 · 100점)에 맞춘 모의고사 2회가 있어요.</p>' +
      '<p>' + esc(EXTERNAL.kookmin.info) + '</p>' +
      '<div class="actions"><a class="btn primary" href="' + esc(EXTERNAL.kookmin.url) + '" target="_blank" rel="noopener">기존 앱에서 풀기</a></div>' +
      '</div>';
  }
  var checks = YEARS.map(function (y) {
    var st = yearStatus(slug, y);
    if (st.kind !== 'inapp') return Promise.resolve({ year: y, st: st, exam: null });
    return fetchExam(slug, y).then(function (ex) { return { year: y, st: st, exam: ex }; });
  });
  var mockChecks = MOCK_SCHOOLS.indexOf(slug) < 0
    ? Promise.resolve([])
    : MOCK_FILES.map(function (f) {
        return fetchExamFile(slug, f).then(function (ex) { return { file: f, exam: ex }; });
      });
  Promise.all(checks).then(function (rows) {
    return Promise.all(mockChecks).then(function (mocks) {
      if (curSchool !== slug || schoolTab !== 'years') return;
      var html = rows.map(function (r) {
        var saved = r.st.kind === 'inapp' ? readExamState(slug, r.year) : null;
        return yearCardHTML(sc, r.year, r.st, r.exam, saved);
      }).join('');
      var mockHtml = '';
      if (mocks.length) {
        mockHtml = '<div class="card pad" style="margin-top:14px">' +
          '<div class="row"><span class="chip purple">2027 예상 모의고사</span><span class="chip">dailyfreetoolbox</span></div>' +
          '<h2>2027 예상 모의고사</h2>' +
          '<p class="muted" style="font-size:13.5px">' + esc(MOCK_NOTE) + ' 정답은 사이트가 제공한 정답이고, 공식 정답이 아니에요.</p>' +
          '</div>' +
          '<div class="year-list">' + mocks.map(function (m) {
            var saved = readExamState(slug, m.file);
            return mockCardHTML(sc, m.file, m.exam, saved);
          }).join('') + '</div>';
      }
      body.innerHTML = '<div class="year-list">' + extra + html + '</div>' + mockHtml;
    });
  }).catch(function () {
    body.innerHTML = '<div class="errbox"><b>연도 목록을 불러오지 못했어요.</b><br>인터넷 연결을 확인하고 다시 열어주세요.</div>';
  });
}

/* ---------------- 분석 탭 ----------------
   이 앱에 있는 데이터 파일(blocks/type)에서만 집계해요.
   기존 앱에 있는 연도는 이 앱에서 집계하지 않아요. */
function renderAnalysis(slug) {
  var sc = schoolBySlug(slug);
  var body = $('#schoolBody');
  if (!body) return;
  var inYears = IN_APP_YEARS[slug] || [];
  var jobs = YEARS.map(function (y) {
    if (inYears.indexOf(y) < 0) return Promise.resolve({ year: y, exam: null, external: yearStatus(slug, y).kind === 'external' });
    return fetchExam(slug, y).then(function (ex) { return { year: y, exam: ex, external: false }; });
  });
  Promise.all(jobs).then(function (rows) {
    if (curSchool !== slug || schoolTab !== 'analysis') return;
    var have = rows.filter(function (r) { return r.exam && !r.exam.__error; });
    var html = '';
    if (!have.length) {
      html += '<div class="card pad"><h3>아직 모은 기출이 없어요</h3>' +
        '<p class="muted" style="font-size:13.5px">이 학교의 기출 데이터 파일이 아직 없어요. 추출이 끝나면 여기에 4개년 유형별 문항 수와 비중, 연도별 변화가 표시돼요.</p></div>';
    } else {
      /* 유형별 집계 (4개년 합계) */
      var byType = {}, byYear = {};
      have.forEach(function (r) {
        var per = {};
        r.exam.blocks.forEach(function (b) {
          (b.items || []).forEach(function (it) {
            var t = it.type || b.kind || '기타';
            byType[t] = byType[t] || { n: 0, pts: 0 };
            byType[t].n++; byType[t].pts += (+it.points || 0);
            per[t] = per[t] || { n: 0, pts: 0 };
            per[t].n++; per[t].pts += (+it.points || 0);
          });
        });
        byYear[r.year] = { total: r.exam.total, per: per, grade: r.exam.answerGrade };
      });
      var totN = 0, totP = 0;
      Object.keys(byType).forEach(function (t) { totN += byType[t].n; totP += byType[t].pts; });
      var typeRows = Object.keys(byType).sort(function (a, b) { return byType[b].n - byType[a].n; }).map(function (t) {
        var v = byType[t];
        return '<tr><td>' + esc(typeLabel(t)) + '</td><td class="num">' + v.n + '</td><td class="num">' +
          (totN ? Math.round(v.n / totN * 100) : 0) + '%</td><td class="num">' + (Math.round(v.pts * 10) / 10) + '점</td></tr>';
      }).join('');
      var yearRows = YEARS.map(function (y) {
        var r = null;
        have.forEach(function (h) { if (h.year === y) r = h; });
        if (!r) {
          var st = yearStatus(slug, y);
          var why = st.kind === 'external' ? '기존 앱에 있어요 (이 앱에서 집계하지 않아요)'
            : st.kind === 'unavailable' ? '없음' : '준비 중';
          return '<tr><td class="num">' + y + '</td><td>—</td><td class="num">—</td><td>' + esc(why) + '</td></tr>';
        }
        var parts = Object.keys(byYear[y].per).map(function (t) {
          return typeLabel(t) + ' ' + byYear[y].per[t].n;
        }).join(' · ');
        return '<tr><td class="num">' + y + '</td><td>' + esc(parts) + '</td><td class="num">' + r.exam.total + '문항</td><td>' + esc(GRADE_LABEL[byYear[y].grade] || byYear[y].grade || '—') + '</td></tr>';
      }).join('');
      html += '<div class="card pad"><h3>유형별 문항 수 · 비중 (' + have.map(function (h) { return h.year; }).join('·') + '년 합계, ' + totN + '문항)</h3>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>유형</th><th class="num">문항</th><th class="num">비중</th><th class="num">배점 합계</th></tr></thead><tbody>' +
        typeRows + '<tr class="sum"><td>합계</td><td class="num">' + totN + '</td><td class="num">100%</td><td class="num">' + (Math.round(totP * 10) / 10) + '점</td></tr>' +
        '</tbody></table></div>' +
        '<p class="tiny muted" style="margin-top:8px">기존 앱에 있는 연도는 이 표에 들어가지 않아요. 데이터가 더 들어오면 자동으로 다시 집계해요.</p></div>' +
        '<div class="card pad" style="margin-top:12px"><h3>연도별 변화</h3>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>연도</th><th>유형별 문항 수</th><th class="num">문항 수</th><th>정답 종류</th></tr></thead><tbody>' +
        yearRows + '</tbody></table></div></div>';
    }
    /* 김의 풀이 결과 */
    var all = readResults();
    var mine = [];
    YEARS.forEach(function (y) {
      var list = all[examKey(slug, y)] || [];
      if (list.length) mine.push({ year: y, best: list.slice().sort(function (a, b) { return b.score - a.score; })[0], last: list[0], n: list.length });
    });
    if (!mine.length) {
      html += '<div class="card pad" style="margin-top:12px"><h3>내 풀이 기록</h3><p class="muted" style="font-size:13.5px">풀이 기록이 쌓이면 여기에 표시됩니다.</p></div>';
    } else {
      var mrows = mine.map(function (m) {
        return '<tr><td class="num">' + m.year + '</td><td class="num">' + m.n + '회</td><td class="num">' + m.best.score + '점 (' + m.best.correct + '/' + m.best.total + ')</td><td class="num">' + m.last.score + '점 · ' + esc(m.last.date) + '</td></tr>';
      }).join('');
      html += '<div class="card pad" style="margin-top:12px"><h3>내 풀이 기록</h3>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>연도</th><th class="num">푼 횟수</th><th class="num">최고 점수</th><th class="num">최근 결과</th></tr></thead><tbody>' + mrows + '</tbody></table></div></div>';
    }
    body.innerHTML = html;
  });
}

/* ---------------- 시험 상태 (중간 저장) ---------------- */
var exam = null;      /* 현재 시험 JSON */
var examSlug = null, examYear = null;
var UNITS = [];       /* 지문 단위로 묶은 풀이 단위 */
var QMAP = {};
var S = null;         /* {status, answers, flags, remaining, endAt, startedAt, submittedAt, result, unit} */

function examStateKey(slug, year) { return 'pp.exam.' + slug + '.' + year; }
function defaultState(minutes) {
  return { status: 'idle', answers: {}, flags: {}, remaining: (minutes || 60) * 60000, endAt: null, startedAt: null, submittedAt: null, result: null, unit: 0 };
}
function readExamState(slug, year) {
  try {
    var raw = lsGet(examStateKey(slug, year));
    if (!raw) return null;
    var o = JSON.parse(raw);
    return (o && typeof o === 'object') ? o : null;
  } catch (e) { return null; }
}
function saveExamState() { if (S) lsSet(examStateKey(examSlug, examYear), JSON.stringify(S)); }
function answeredN(st) {
  var n = 0, s = st || S;
  if (!s) return 0;
  for (var k in s.answers) if (s.answers[k] != null) n++;
  return n;
}
function examElapsed() {
  if (!S || !S.startedAt) return 0;
  if (S.status === 'done' && S.submittedAt) return S.submittedAt - S.startedAt;
  return (exam.minutes * 60000 - S.remaining);
}

/* 블록을 풀이 단위로 묶기: 같은 지문(passage)을 쓰는 문항끼리 한 단위,
   지문이 없는 문항은 연속된 것끼리 한 단위. 블록 지문(block.passage)도 받음. */
function buildUnits(j) {
  var units = [];
  (j.blocks || []).forEach(function (b) {
    var label = b.label || '';
    var kind = b.kind_label || b.kind || '';
    var cur = null;
    function flush() { cur = null; }
    (b.items || []).forEach(function (it) {
      var p = (it.passage != null ? it.passage : (b.passage != null ? b.passage : null));
      if (p) {
        if (cur && cur.passage === p) { cur.items.push(it); }
        else { cur = { label: label, kind: kind, passage: p, items: [it] }; units.push(cur); }
      } else {
        if (cur && cur.passage === null) { cur.items.push(it); }
        else { cur = { label: label, kind: kind, passage: null, items: [it] }; units.push(cur); }
      }
    });
    flush();
  });
  units.forEach(function (u) {
    if (u.items.length > 1) u.label = u.items[0].no + '–' + u.items[u.items.length - 1].no;
    else u.label = '' + u.items[0].no;
  });
  return units;
}
function allItems() {
  var out = [];
  (exam.blocks || []).forEach(function (b) { (b.items || []).forEach(function (it) { out.push(it); }); });
  return out;
}
function itemByNo(no) { return QMAP[no]; }

/* 시험 이름 표시 — 기출은 "2026년"(기출), 모의고사는 "2027 예상 모의고사 1회" */
function isMockExam() { return !!(exam && exam.kind === 'mock'); }
function examShort() {
  if (isMockExam()) return '2027 예상 모의고사 ' + mockRound(examYear) + '회';
  return examYear + '년';
}
function examFull() {
  if (isMockExam()) return examShort();
  return examYear + '년 기출';
}

/* ---------------- 시험 열기 ---------------- */
function openExam(slug, year, fresh) { openExamAny(slug, year, fresh, false); }
function openMockExam(slug, file, fresh) { openExamAny(slug, file, fresh, true); }
function openExamAny(slug, id, fresh, isMock) {
  var p = isMock ? fetchExamFile(slug, id) : fetchExam(slug, id);
  p.then(function (j) {
    if (!j) { toast('시험 파일을 찾을 수 없어요. 아직 준비 중이에요.'); return; }
    if (j.__error) {
      var host = $('#schoolRoot');
      toast('데이터 파일에 문제가 있어요.');
      renderSchool(slug, 'years');
      return;
    }
    exam = j; examSlug = slug; examYear = id;
    UNITS = buildUnits(j);
    hideToast(); /* 이전 시험에서 뜬 토스트가 새 시험 화면에 따라오지 않게 */
    QMAP = {};
    allItems().forEach(function (it) { QMAP[it.no] = it; });
    var saved = readExamState(slug, id);
    if (fresh || !saved) {
      S = defaultState(j.minutes);
    } else {
      S = saved;
      if (S.status === 'running') { S.status = 'paused'; S.endAt = null; }
      if (S.remaining == null) S.remaining = j.minutes * 60000;
    }
    if (fresh) { /* 처음부터: 저장된 답안도 지움 (필기는 지우지 않음) */ }
    saveExamState();
    if (S.status === 'done' && S.result) { renderResult(); return; }
    if (S.status === 'idle') { renderExamIntro(); return; }
    if (S.status === 'paused') { renderExam(); return; }
    startExam(false);
  });
}

function renderExamIntro() {
  var host = $('#examRoot');
  inkShowUI(false);
  var sc = schoolBySlug(examSlug);
  host.innerHTML =
    '<button class="btn ghost sm" type="button" data-act="back-school">← ' + esc(sc.ko) + ' 연도 목록으로</button>' +
    '<div class="card pad" style="margin-top:10px">' +
    '<div class="row"><span class="chip blue">' + esc(sc.ko) + ' · ' + examShort() + '</span>' + gradeChip(exam.answerGrade) + (isMockExam() ? '<span class="chip purple">예상 모의고사</span>' : '<span class="chip">실전 기출</span>') + '</div>' +
    '<h2>' + esc(sc.ko) + ' ' + examFull() + '</h2>' +
    '<p class="muted" style="font-size:13.5px">' + esc(exam.source || '') + '</p>' +
    '<div class="stat3"><div><b>' + exam.total + '</b><span>문항</span></div>' +
    '<div><b>' + exam.minutes + '분</b><span>시험 시간</span></div>' +
    '<div><b>' + exam.choices + '지선다</b><span>선택지</span></div></div>' +
    '<div class="stat3"><div><b>' + (exam.maxScore != null ? exam.maxScore + '점' : '—') + '</b><span>만점</span></div>' +
    '<div><b>' + (exam.penalty ? '감점 있음' : '감점 없음') + '</b><span>오답</span></div>' +
    '<div><b>' + UNITS.length + '</b><span>풀이 구간</span></div></div>' +
    (exam.pointNote ? '<div class="note"><span class="t">배점 안내</span>' + esc(exam.pointNote) + '</div>' : '') +
    (exam.penalty ? '<div class="note warn"><span class="t">오답감점 -1/4</span>틀린 문항은 그 문항 배점의 1/4만큼 깎여요. 모르는 문항은 비워 두는 게 나을 수 있어요.</div>' : '') +
    (gradeNote(exam.answerGrade) ? '<div class="note"><span class="t">정답 종류</span>' + esc(gradeNote(exam.answerGrade)) + '</div>' : '') +
    (isMockExam() ? '<div class="note"><span class="t">출처 · dailyfreetoolbox</span>' + esc(exam.sourceDetail || MOCK_NOTE) + '</div>' : '') +
    '<div class="note"><span class="t">시작 전에</span>시작하면 타이머가 흐릅니다. 오른쪽 위의 일시정지 버튼을 누르면 타이머가 멈추고, 계속 풀기로 남은 시간부터 이어서 풀 수 있습니다. 답을 고를 때마다 자동 저장되므로 앱을 닫아도 이어서 풀 수 있습니다. 제출하면 배점대로 즉시 채점되고, 전 문항 해설이 열립니다.</div>' +
    '<div style="margin-top:12px"><button class="btn primary big" type="button" data-act="start-run">시험 시작</button></div>' +
    '</div>';
  showView('exam');
}

/* ---------------- 타이머 ---------------- */
var tickId = null, warn5 = false, warn1 = false;
function startTick() { stopTick(); tickId = setInterval(tick, 250); tick(); }
function stopTick() { if (tickId) { clearInterval(tickId); tickId = null; } }
function tick() {
  if (!S || S.status !== 'running') return;
  var left = S.endAt - Date.now();
  S.remaining = Math.max(0, left);
  paintTimer();
  if (left <= 0) { stopTick(); submitExam(true); return; }
  if (left <= 60000 && !warn1) { warn1 = true; toast('1분 남았습니다', 2600); }
  else if (left <= 300000 && !warn5) { warn5 = true; toast('5분 남았습니다', 2400); }
}
function paintTimer() {
  var t = $('#clockT'); if (!t) return;
  t.textContent = mmss(S.remaining);
  var c = t.parentNode;
  c.classList.toggle('low', S.remaining <= 300000 && S.remaining > 60000);
  c.classList.toggle('crit', S.remaining <= 60000);
  var m = $('#clockM');
  if (m) m.textContent = '남음 · 경과 ' + mmss(examElapsed());
}
function startExam(fresh) {
  if (fresh) { S = defaultState(exam.minutes); warn5 = false; warn1 = false; }
  S.status = 'running';
  if (!S.startedAt) S.startedAt = Date.now();
  S.endAt = Date.now() + S.remaining;
  saveExamState();
  renderExam();
}
function pauseExam() {
  if (!S || S.status !== 'running') return;
  S.remaining = Math.max(0, (S.endAt || Date.now()) - Date.now());
  S.status = 'paused'; S.endAt = null;
  stopTick(); saveExamState(); renderExam();
}
var submitArmed = false, submitArmAt = 0;
function submitExam(auto) {
  var un = exam.total - answeredN();
  if (!auto && un > 0) {
    if (!submitArmed || Date.now() - submitArmAt > 8000) {
      submitArmed = true; submitArmAt = Date.now();
      toast('아직 ' + un + '문항이 비어 있어요. 제출하려면 채점하기를 한 번 더 눌러주세요', 3600);
      return;
    }
    submitArmed = false;
  }
  stopTick();
  S.status = 'done';
  S.submittedAt = Date.now();
  S.remaining = Math.max(0, (S.endAt || Date.now()) - Date.now());
  S.endAt = null;
  S.result = grade();
  saveExamState();
  saveResult(examKey(examSlug, examYear), {
    score: S.result.score, correct: S.result.correct, total: exam.total,
    maxScore: exam.maxScore, date: new Date().toISOString().slice(0, 10),
    minutesUsed: Math.round(examElapsed() / 60000)
  });
  hideToast(); /* 제출 확인 문구("아직 N문항이 비어 있어요")를 결과 화면에 남기지 않음 */
  if (auto) toast('시간이 끝나서 자동으로 제출했어요', 2600);
  renderResult();
}

/* 채점: 맞은 문항 배점 합계. 세종대처럼 penalty가 -0.25면
   틀린 문항마다 그 문항 배점의 1/4을 깎아요 (0점 아래로는 안 내려가요). */
function grade() {
  var score = 0, correct = 0, per = {};
  (exam.blocks || []).forEach(function (b) {
    var k = b.kind_label || b.kind || '기타';
    per[k] = per[k] || { ok: 0, n: 0, pts: 0, tot: 0 };
  });
  allItems().forEach(function (it) {
    var b = blockOf(it);
    var k = b ? (b.kind_label || b.kind || '기타') : '기타';
    var p = per[k];
    p.n++; p.tot += (+it.points || 0);
    if (S.answers[it.no] === it.answer) { correct++; score += (+it.points || 0); p.ok++; p.pts += (+it.points || 0); }
    else if (S.answers[it.no] != null && exam.penalty) { score -= 0.25 * (+it.points || 0); }
  });
  score = Math.max(0, Math.round(score * 10) / 10);
  return { score: score, correct: correct, per: per };
}
function blockOf(item) {
  var found = null;
  (exam.blocks || []).forEach(function (b) {
    (b.items || []).forEach(function (it) { if (it === item) found = b; });
  });
  return found;
}

/* ---------------- 시험 풀이 화면 ---------------- */
function firstOpenNo(u) {
  for (var i = 0; i < u.items.length; i++) { if (S.answers[u.items[i].no] == null) return u.items[i].no; }
  return -1;
}
function chipsHTML() {
  var out = '';
  UNITS.forEach(function (u, ui) {
    out += '<div class="row"><span class="tiny muted" style="min-width:40px">' + esc(u.label) + '번</span>';
    u.items.forEach(function (it) {
      var cls = 'qb', mine = S.answers[it.no];
      if (mine != null) cls += ' ans';
      if (S.flags[it.no]) cls += ' flg';
      if (ui === S.unit && it.no === firstOpenNo(u)) cls += ' cur';
      out += '<button type="button" class="' + cls + '" data-jump="' + it.no + '">' + it.no + '</button>';
    });
    out += '</div>';
  });
  return out;
}
function itemBodyHTML(it, hidePassage) {
  var h = '';
  var stem = it.stem || '';
  var text = it.text || '';
  var passage = (it.passage != null ? it.passage : null);
  if (stem) h += '<div class="stem">' + fmt(stem) + '</div>';
  if (text) h += '<div class="qbody serif">' + paras(text) + '</div>';
  /* 지문이 단위(aside)에 이미 보이면 카드 안에서는 빼요 — 두 번 보이지 않게 */
  if (passage && !hidePassage) h += '<div class="qtext serif">' + paras(passage) + '</div>';
  return h;
}
function qcardHTML(u, it, mode) {
  var mine = S.answers[it.no];
  var show = (mode === 'review');
  var flag = S.flags[it.no];
  var nOpt = (it.options || []).length;
  var opts = '';
  for (var i = 1; i <= nOpt; i++) {
    var cls = 'opt';
    if (show) {
      if (i === it.answer) cls += ' right';
      else if (mine === i) cls += ' wrong';
      else cls += ' dim';
    } else if (mine === i) cls += ' sel';
    opts += '<button type="button" class="' + cls + '" data-q="' + it.no + '" data-o="' + i + '"' + (show ? ' disabled' : '') + '>' +
      '<span class="k">' + CIRC[i - 1] + '</span>' +
      '<span class="v">' + fmtLines(it.options[i - 1]) + '</span></button>';
  }
  var body = '<article class="qcard" data-card="' + it.no + '" id="q' + it.no + '">' +
    '<div class="qhead"><span class="qno">' + it.no + '</span>' +
    '<span class="pts">' + pts(it.points) + '</span>' +
    '<span class="spacer"></span>' +
    (show ? '' : '<button type="button" class="btn sm ghost" data-act="flag" data-q="' + it.no + '" aria-pressed="' + (flag ? 'true' : 'false') + '">' + (flag ? '★ 찜' : '☆ 찜') + '</button>') +
    '</div>' +
    '<div class="ink-surface" data-ink-q="' + it.no + '" data-ink-surface="card">' +
    itemBodyHTML(it, !!u.passage) +
    '<canvas class="ink-cv" aria-hidden="true"></canvas>' +
    '</div>' +
    '<div class="ink-surface" data-ink-q="' + it.no + '" data-ink-surface="opts">' +
    '<div class="opts">' + opts + '</div>' +
    '<canvas class="ink-cv" aria-hidden="true"></canvas>' +
    '</div>';
  if (show) body += reviewBody(it, mine);
  body += '</article>';
  return body;
}
function reviewBody(it, mine) {
  /* 오답감점 시험에서 틀린 문항은 0점이 아니라 배점의 1/4이 깎여요 — 총점과 표기를 일치시킴 */
  var gotTxt = mine === it.answer ? pts(it.points) : (mine != null && exam.penalty ? '-' + pts(0.25 * (+it.points || 0)) : '0점');
  var html = '<div class="ansline"><span>내 답 <b>' + (mine == null ? '미응답' : CIRC[mine - 1]) + '</b></span>' +
    '<span>정답 <b>' + CIRC[it.answer - 1] + '</b></span>' +
    '<span>획득 <b>' + gotTxt + '</b> / ' + pts(it.points) + '</span></div>';
  var key = it.key;
  var why = it.why;
  var trap = it.trap;
  var trans = it.trans;
  html += '<div class="exbox key"><div class="lab">핵심 단서</div>' +
    (key ? paras(key) : '<p class="none">아직 해설이 없습니다.</p>') + '</div>';
  html += '<div class="exbox why"><div class="lab">선지 소거</div>';
  if (Array.isArray(why) && why.length) {
    html += '<ul>' + why.map(function (w) { return '<li>' + fmt(w) + '</li>'; }).join('') + '</ul>';
  } else if (typeof why === 'string' && why) { html += paras(why); }
  else { html += '<p class="none">아직 해설이 없습니다.</p>'; }
  html += '</div>';
  html += '<div class="exbox trap"><div class="lab">출제 함정</div>' +
    (trap ? paras(trap) : '<p class="none">아직 해설이 없습니다.</p>') + '</div>';
  html += '<div class="exbox trans"><div class="lab">한국어 전체 해석</div>' +
    (trans ? paras(trans) : '<p class="none">아직 해석이 없습니다.</p>') + '</div>';
  if (it.needsKimDecision) {
    html += '<div class="exbox kim"><div class="lab">김 확인 필요</div>' +
      (it.kimNote ? paras(it.kimNote) : '<p class="none">김 판단이 필요한 문항입니다.</p>') + '</div>';
  }
  return html;
}

function renderExam() {
  var host = $('#examRoot');
  if (!exam || !S) { renderHome(); return; }
  if (S.status === 'done') { renderResult(); return; }
  if (S.status === 'idle') { renderExamIntro(); return; }
  if (S.status === 'paused') {
    host.innerHTML =
      '<div class="card pad" style="max-width:540px;margin:24px auto;text-align:center">' +
      '<div style="font-size:40px">⏸</div>' +
      '<h2 style="font-size:20px;margin:6px 0">일시정지 · ' + esc(schoolBySlug(examSlug).ko) + ' ' + examShort() + '</h2>' +
      '<p class="muted" style="font-size:13.5px">남은 시간 <b style="color:var(--ink)">' + mmss(S.remaining) + '</b> · 응답 ' + answeredN() + '/' + exam.total + '문항<br>다시 풀면 남은 시간부터 이어서 풀 수 있어요.</p>' +
      '<button class="btn primary big" type="button" data-act="resume">계속 풀기</button>' +
      '<button class="btn ghost" type="button" style="width:100%;margin-top:8px" data-act="back-school">연도 목록으로 (답안 유지)</button>' +
      '</div>';
    inkShowUI(false);
    showView('exam');
    return;
  }
  renderRun();
  startTick();
}
function renderRun() {
  var host = $('#examRoot');
  var u = UNITS[S.unit];
  var sc = schoolBySlug(examSlug);
  var cards = '';
  u.items.forEach(function (it) { cards += qcardHTML(u, it, 'run'); });
  var passage = '';
  if (u.passage) {
    passage = '<aside class="pp"><div class="ph"><span class="tag">지문</span><span>' + esc(u.label) + '번 지문</span><span class="spacer"></span><span class="tiny muted">' + u.items.length + '문항</span></div>' +
      '<div class="ink-surface" data-ink-q="' + u.items[0].no + '" data-ink-surface="passage"><div class="pb serif">' + paras(u.passage) + '</div><canvas class="ink-cv" aria-hidden="true"></canvas></div></aside>';
  }
  var blockInstr = '';
  var b0 = blockOf(u.items[0]);
  if (b0 && b0.instr) blockInstr = '<div class="note" style="margin:0 0 10px">' + esc(b0.instr) + '</div>';
  host.innerHTML =
    '<div class="examhead">' +
    '<div class="clock" id="clock"><b id="clockT">' + mmss(S.remaining) + '</b><span class="meta" id="clockM">남음</span></div>' +
    '<span class="chip">' + esc(sc.ko) + ' ' + examShort() + '</span>' + gradeChip(exam.answerGrade) +
    '<span class="chip"><span>응답 </span><b id="ansN" style="font-variant-numeric:tabular-nums">' + answeredN() + '</b>/' + exam.total + '</span>' +
    '<span class="spacer"></span>' +
    '<button class="btn sm" type="button" id="inkToggleBtn" data-act="ink-toggle" aria-pressed="false">✏️ 필기</button>' +
    '<button class="btn pausebtn" type="button" data-act="pause" aria-label="일시정지">⏸ 일시정지</button>' +
    '</div>' +
    '<div class="inktools" id="inkTools" hidden>' +
    '<button type="button" class="ptool sw on" data-ink="color" data-c="black" style="background:#1d2433" aria-label="검정펜"></button>' +
    '<button type="button" class="ptool sw" data-ink="color" data-c="blue" style="background:#2563eb" aria-label="파랑펜"></button>' +
    '<button type="button" class="ptool sw" data-ink="color" data-c="red" style="background:#dc2626" aria-label="빨강펜"></button>' +
    '<button type="button" class="ptool" data-ink="hl">형광펜</button>' +
    '<button type="button" class="ptool" data-ink="erase">지우개</button>' +
    '<button type="button" class="ptool on" data-ink="width" data-w="2">얇게</button>' +
    '<button type="button" class="ptool" data-ink="width" data-w="5">굵게</button>' +
    '<button type="button" class="ptool" data-ink="undo">↩ 되돌리기</button>' +
    '<button type="button" class="ptool" data-ink="clear">이 문항 지우기</button>' +
    '<button type="button" class="ptool" data-ink="clear-all">모두 지우기</button>' +
    '<span class="tiny muted">펜으로만 그려져요 · 손가락은 스크롤</span>' +
    '</div>' +
    '<details class="navbox" open>' +
    '<summary><span>문항 이동 · 1–' + exam.total + '번</span><span class="spacer"></span>' +
    '<span class="tiny muted">응답 <b id="ansN3">' + answeredN() + '</b>/' + exam.total + ' · 탭해서 접기</span></summary>' +
    '<div class="chips">' + chipsHTML() + '</div>' +
    '</details>' +
    '<div class="unitnav"><span class="uname">' + esc(u.label) + '번 · ' + esc(u.kind) + '</span><span class="spacer"></span>' +
    '<button class="btn sm" type="button" data-act="prev-unit"' + (S.unit === 0 ? ' disabled' : '') + '>← 이전</button>' +
    '<button class="btn sm" type="button" data-act="next-unit"' + (S.unit === UNITS.length - 1 ? ' disabled' : '') + '>다음 →</button>' +
    '</div>' +
    blockInstr +
    (passage
      ? '<div class="rungrid">' + passage + '<div>' + cards + '</div></div>'
      : '<div>' + cards + '</div>') +
    '<div class="exambar"><div class="in">' +
    '<button class="btn" type="button" data-act="prev-unit"' + (S.unit === 0 ? ' disabled' : '') + '>← 이전 구간</button>' +
    '<span class="mid">' + esc(u.label) + '번 · ' + esc(u.kind) + '<br><span id="ansN2">' + answeredN() + '</span>/' + exam.total + '문항 응답됨</span>' +
    (S.unit === UNITS.length - 1
      ? '<button class="btn primary" type="button" data-act="submit">채점하기</button>'
      : '<button class="btn" type="button" data-act="next-unit">다음 구간 →</button>') +
    '</div></div>';
  showView('exam');
  paintTimer();
  inkMountAll();
  inkShowUI(INK.on);
}

/* ---------------- 결과 ---------------- */
var wrongOnly = false;
function renderResult() {
  var host = $('#resultRoot');
  inkShowUI(false);
  stopTick();
  var r = S.result || grade();
  var sc = schoolBySlug(examSlug);
  var mins = Math.round(examElapsed() / 60000);
  var rows = '';
  Object.keys(r.per).forEach(function (k) {
    var p = r.per[k];
    var pct = p.tot ? Math.round(p.pts / p.tot * 100) : 0;
    rows += '<div class="progrow"><span class="l">' + esc(k) + '</span>' +
      '<span class="bar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="r">' + p.ok + '/' + p.n + ' · ' + (Math.round(p.pts * 10) / 10) + '/' + (Math.round(p.tot * 10) / 10) + '점</span></div>';
  });
  var grid = '';
  allItems().forEach(function (it) {
    var mine = S.answers[it.no];
    var cls = 'g';
    if (mine == null) cls += ' blank';
    else if (mine === it.answer) cls += ' right';
    else cls += ' wrong';
    grid += '<div class="' + cls + '">' + it.no + '<small>' + (mine == null ? '–' : (mine === it.answer ? 'O' : 'X')) + '</small></div>';
  });
  host.innerHTML =
    '<div class="scorehero">' +
    '<div class="lbl">' + esc(sc.ko) + ' ' + examFull() + ' · 결과 ' + gradeChip(exam.answerGrade) + '</div>' +
    '<div class="big"><b>' + r.score + '</b><span>/ ' + (exam.maxScore != null ? exam.maxScore : exam.total) + '점</span></div>' +
    '<div class="rowstat"><span>정답 <b>' + r.correct + '</b>/' + exam.total + '문항</span><span>소요 <b>' + mins + '분</b></span><span>미응답 <b>' + (exam.total - answeredN()) + '</b>문항</span></div>' +
    (exam.penalty ? '<div style="font-size:12.5px;opacity:.85;margin-top:6px">오답감점 -1/4이 적용됐어요 (틀린 문항 배점의 1/4 차감)</div>' : '') +
    '</div>' +
    '<div class="card pad" style="margin-top:12px"><h3>영역별 결과</h3>' + rows +
    '<div class="divider"></div><div class="gridmap">' + grid + '</div></div>' +
    '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" type="button" style="flex:1" data-act="retry">다시 풀기</button>' +
    '<button class="btn" type="button" style="flex:1" data-act="back-school">연도 목록으로</button></div>' +
    '<div style="display:flex;gap:8px;margin-top:10px;align-items:center"><h2 style="font-size:18px;margin:0;flex:1">전 문항 해설</h2>' +
    '<button class="btn sm" type="button" data-act="wrong-only" aria-pressed="' + (wrongOnly ? 'true' : 'false') + '">' + (wrongOnly ? '오답만 보는 중 · 전체 보기' : '오답만 보기') + '</button></div>' +
    '<div id="reviewList" style="margin-top:10px">' + reviewListHTML() + '</div>';
  showView('result');
}
function reviewListHTML() {
  var out = '';
  UNITS.forEach(function (u) {
    var items = u.items.filter(function (it) {
      if (!wrongOnly) return true;
      return S.answers[it.no] !== it.answer;
    });
    if (!items.length) return;
    out += '<h3 class="unith"><span class="tag">' + esc(u.label) + '번</span> ' + esc(u.kind) + '</h3>';
    if (u.passage) {
      out += '<details class="revcard"><summary><span>📄 지문 다시 보기</span><span class="spacer"></span><span class="tiny muted">' + u.items.length + '문항</span></summary>' +
        '<div class="revbody"><div class="qtext serif">' + paras(u.passage) + '</div></div></details>';
    }
    items.forEach(function (it) {
      var mine = S.answers[it.no];
      var ok = mine === it.answer;
      /* 오답감점 시험에서 틀린 문항은 0점이 아니라 배점의 1/4이 깎여요 — 총점과 표기를 일치시킴 */
      var ptsTxt = ok ? pts(it.points) : (mine != null && exam.penalty ? '-' + pts(0.25 * (+it.points || 0)) : '0점');
      out += '<details class="revcard"><summary><span class="qno">' + it.no + '</span>' +
        '<span class="stem-short">' + shortStem(it) + '</span>' +
        '<span class="badge ' + (mine == null ? 'grey' : (ok ? 'ok' : 'bad')) + '">' + (mine == null ? '미응답' : (ok ? '정답' : '오답')) + '</span>' +
        '<span class="tiny muted">' + ptsTxt + '</span></summary>' +
        '<div class="revbody">' + qcardHTML(u, it, 'review') + '</div></details>';
    });
  });
  if (!out) out = '<div class="card pad"><p class="muted">오답이 없어요. 잘했어요!</p></div>';
  return out;
}

/* ---------------- 필기 (Apple Pencil) ----------------
   국민대 앱 방식:
   - 펜 전용 (pointerType === 'pen' 일 때만 그림. 손가락·마우스는 스크롤·답 선택)
   - 토글 기본 OFF. 펜/빨강/형광펜/지우개 + 모두 지우기, 문제별 저장
   - 캔버스는 기본 pointer-events:none + touch-action:pan-x pan-y.
     펜이 표면에 다가오면(hover) armed가 되어 pointer-events:auto + touch-action:none.
     호버 없이 바로 닿는 펜은 표면의 capture 단계 pointerdown 폴백이 가로채서
     스트로크를 시작하고, 그 뒤의 클릭은 막아요 (펜으로 선택지를 누르면
     점이 찍히고 답이 안 골라져요. 손가락으로 답을 골라야 해요).
   - 저장 키: pp.ink.<slug>.<year>.q<번호> -> {card:[...], opts:[...], passage:[...]}
     스트로크: {c:'black'|'blue'|'red'|'hl'|'erase', w:2|5, pts:[[x,y],...]}
     다시 풀어도 필기는 자동으로 안 지워져요. "모두 지우기"로만 지워져요. */
var INK = {
  on: false, color: 'black', width: 2, hl: false, erase: false,
  drawing: false, cur: null, curSurface: null, curCv: null,
  suppressClickUntil: 0
};
var INK_MAX_STROKES = 300;

function inkKey(q) { return 'pp.ink.' + examSlug + '.' + examYear + '.q' + q; }
function inkLoad(q) {
  try {
    var raw = lsGet(inkKey(q));
    if (!raw) return { card: [], opts: [], passage: [] };
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return { card: [], opts: [], passage: [] };
    return { card: o.card || [], opts: o.opts || [], passage: o.passage || [] };
  } catch (e) { return { card: [], opts: [], passage: [] }; }
}
function inkSave(q, data) {
  var total = (data.card.length + data.opts.length + data.passage.length);
  if (total > INK_MAX_STROKES) return;
  lsSet(inkKey(q), JSON.stringify(data));
}
function inkThemeDark() { return themeMode() === 'dark'; }
function inkStrokeColor(st) {
  if (st.c === 'blue') return '#2563eb';
  if (st.c === 'red') return '#dc2626';
  if (st.c === 'hl') return inkThemeDark() ? 'rgba(255,235,59,0.28)' : 'rgba(255,235,59,0.45)';
  if (st.c === 'erase') return 'rgba(0,0,0,1)';
  return inkThemeDark() ? '#e8ecf3' : '#1d2433';
}
function inkSetupCanvas(cv, surface) {
  var r = surface.getBoundingClientRect();
  var dpr = window.devicePixelRatio || 1;
  var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  var ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
function inkDrawSurface(surface) {
  var cv = $('.ink-cv', surface);
  if (!cv) return;
  var ctx = inkSetupCanvas(cv, surface);
  var r = surface.getBoundingClientRect();
  ctx.clearRect(0, 0, r.width, r.height);
  var q = +surface.dataset.inkQ;
  var sname = surface.dataset.inkSurface;
  var data = inkLoad(q);
  var strokes = data[sname] || [];
  strokes.forEach(function (st) { inkDrawStroke(ctx, st); });
  if (INK.drawing && INK.curSurface === surface && INK.cur) inkDrawStroke(ctx, INK.cur);
}
function inkDrawStroke(ctx, st) {
  if (!st.pts || st.pts.length < 1) return;
  ctx.save();
  if (st.c === 'erase') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = 'rgba(0,0,0,1)'; }
  else if (st.c === 'hl') {
    ctx.globalCompositeOperation = inkThemeDark() ? 'source-over' : 'multiply';
    ctx.strokeStyle = inkStrokeColor(st);
  } else { ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = inkStrokeColor(st); }
  ctx.lineWidth = st.w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(st.pts[0][0], st.pts[0][1]);
  for (var i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
  if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] + 0.1, st.pts[0][1] + 0.1);
  ctx.stroke();
  ctx.restore();
}
function inkRedrawAll() {
  if (!INK.on) return;
  $$('.ink-surface').forEach(function (s) { inkDrawSurface(s); });
}
function inkShowUI(on) {
  var tools = $('#inkTools');
  if (tools) tools.hidden = !on;
  var btn = $('#inkToggleBtn');
  if (btn) { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.textContent = on ? '✏️ 필기 켜짐' : '✏️ 필기'; }
  if (on) setTimeout(function () { $$('.ink-surface').forEach(function (s) { inkDrawSurface(s); }); }, 30);
}
function inkMountAll() {
  $$('.ink-surface').forEach(function (surface) {
    if (surface._inkMounted) return;
    surface._inkMounted = true;
    var cv = $('.ink-cv', surface);
    /* 펜 호버 → armed (Safari는 touch-action:none CSS가 필요) */
    surface.addEventListener('pointerover', function (e) {
      if (!INK.on || e.pointerType !== 'pen') return;
      surface.classList.add('armed');
    });
    surface.addEventListener('pointerout', function (e) {
      if (INK.drawing && INK.curSurface === surface) return;
      setTimeout(function () {
        if (!(INK.drawing && INK.curSurface === surface)) surface.classList.remove('armed');
      }, 250);
    });
    /* 호버 없이 바로 닿는 펜 폴백 (capture 단계) */
    surface.addEventListener('pointerdown', function (e) {
      if (!INK.on || e.pointerType !== 'pen') return;
      e.preventDefault();
      e.stopPropagation();
      INK.suppressClickUntil = Date.now() + 800;
      surface.classList.add('armed');
      inkStartStroke(e, surface, cv);
    }, true);
    /* armed 캔버스 위에서의 펜 스트로크 */
    cv.addEventListener('pointerdown', function (e) {
      if (!INK.on || e.pointerType !== 'pen') return;
      e.preventDefault();
      e.stopPropagation();
      INK.suppressClickUntil = Date.now() + 800;
      inkStartStroke(e, surface, cv);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!INK.drawing || INK.curSurface !== surface || e.pointerType !== 'pen') return;
      e.preventDefault();
      inkMoveStroke(e, surface);
    });
    cv.addEventListener('pointerup', function (e) { if (INK.drawing && INK.curSurface === surface) inkEndStroke(surface); });
    cv.addEventListener('pointercancel', function () { if (INK.drawing && INK.curSurface === surface) inkEndStroke(surface); });
    /* 표면 레벨 move/up (폴백 경로용) */
    surface.addEventListener('pointermove', function (e) {
      if (!INK.drawing || INK.curSurface !== surface || e.pointerType !== 'pen') return;
      if (e.target === cv) return; /* 캔버스 핸들러가 이미 처리 */
      e.preventDefault();
      inkMoveStroke(e, surface);
    });
    surface.addEventListener('pointerup', function () { if (INK.drawing && INK.curSurface === surface) inkEndStroke(surface); });
  });
  inkRedrawAll();
  var ro = new ResizeObserver(function () { inkRedrawAll(); });
  $$('.ink-surface').forEach(function (s) { if (!s._inkObserved) { s._inkObserved = true; ro.observe(s); } });
}
function inkPos(e, surface) {
  var r = surface.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
function inkStartStroke(e, surface, cv) {
  var q = +surface.dataset.inkQ;
  var sname = surface.dataset.inkSurface;
  var c = INK.erase ? 'erase' : (INK.hl ? 'hl' : INK.color);
  INK.drawing = true;
  INK.curSurface = surface;
  INK.curCv = cv;
  INK.cur = { c: c, w: INK.erase ? 14 : INK.width, pts: [inkPos(e, surface)], _q: q, _s: sname };
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  inkDrawSurface(surface);
}
function inkMoveStroke(e, surface) {
  if (!INK.cur) return;
  var p = inkPos(e, surface);
  var last = INK.cur.pts[INK.cur.pts.length - 1];
  if (last && Math.abs(last[0] - p[0]) < 1 && Math.abs(last[1] - p[1]) < 1) return;
  INK.cur.pts.push(p);
  inkDrawSurface(surface);
}
function inkEndStroke(surface) {
  if (!INK.cur) { INK.drawing = false; INK.curSurface = null; return; }
  var q = INK.cur._q, sname = INK.cur._s;
  var st = { c: INK.cur.c, w: INK.cur.w, pts: INK.cur.pts };
  var data = inkLoad(q);
  data[sname] = data[sname] || [];
  data[sname].push(st);
  inkSave(q, data);
  INK.cur = null; INK.drawing = false; INK.curSurface = null; INK.curCv = null;
  inkDrawSurface(surface);
}
function inkUndo() {
  var u = UNITS[S.unit];
  if (!u) return;
  var done = false;
  u.items.forEach(function (it) {
    if (done) return;
    var data = inkLoad(it.no);
    var names = ['card', 'opts', 'passage'];
    for (var i = names.length - 1; i >= 0; i--) {
      if (data[names[i]] && data[names[i]].length) { data[names[i]].pop(); inkSave(it.no, data); done = true; break; }
    }
  });
  if (!done) { toast('되돌릴 필기가 없어요'); return; }
  inkRedrawAll();
}
function inkClearQuestion() {
  var u = UNITS[S.unit];
  if (!u) return;
  u.items.forEach(function (it) {
    ['card', 'opts', 'passage'].forEach(function (sname) {
      var data = inkLoad(it.no);
      data[sname] = [];
      inkSave(it.no, data);
    });
  });
  /* 지문 표면은 첫 문항 키에 저장됨 — 위에서 이미 지움 */
  inkRedrawAll();
  toast('이 구간 필기를 지웠어요');
}
function inkClearAll() {
  if (!confirm('이 시험의 필기를 모두 지울까요? 답안은 그대로 남아요.')) return;
  allItems().forEach(function (it) { lsDel(inkKey(it.no)); });
  inkRedrawAll();
  toast('필기를 모두 지웠어요');
}
function inkSetTool(el) {
  var kind = el.dataset.ink;
  if (kind === 'color') {
    INK.color = el.dataset.c; INK.hl = false; INK.erase = false;
    $$('#inkTools [data-ink="color"]').forEach(function (b) { b.classList.toggle('on', b === el); });
    $$('#inkTools [data-ink="hl"], #inkTools [data-ink="erase"]').forEach(function (b) { b.classList.remove('on'); });
  } else if (kind === 'hl') {
    INK.hl = !INK.hl; INK.erase = false;
    el.classList.toggle('on', INK.hl);
    $$('#inkTools [data-ink="erase"]').forEach(function (b) { b.classList.remove('on'); });
  } else if (kind === 'erase') {
    INK.erase = !INK.erase; INK.hl = false;
    el.classList.toggle('on', INK.erase);
    $$('#inkTools [data-ink="hl"]').forEach(function (b) { b.classList.remove('on'); });
  } else if (kind === 'width') {
    INK.width = +el.dataset.w;
    $$('#inkTools [data-ink="width"]').forEach(function (b) { b.classList.toggle('on', b === el); });
  } else if (kind === 'undo') { inkUndo(); }
  else if (kind === 'clear') { inkClearQuestion(); }
  else if (kind === 'clear-all') { inkClearAll(); }
}

/* ---------------- 동작 ---------------- */
document.addEventListener('click', function (e) {
  /* 펜 스트로크 직후의 클릭은 막아요 — 단, 필기 표면 안에서 일어난 클릭만.
     펜으로 선택지를 누르면 점만 찍히고 답이 안 골라져요. 손가락으로 답을 골라야 해요.
     표면 밖 버튼(채점하기 등)은 펜을 댄 직후에도 그대로 눌려야 해요. */
  if (Date.now() < INK.suppressClickUntil && e.target && e.target.closest && e.target.closest('.ink-surface')) {
    e.preventDefault(); e.stopPropagation(); return;
  }
  var t = e.target;
  while (t && t !== document) {
    if (t.dataset && t.dataset.ink) { inkSetTool(t); return; }
    if (t.dataset && t.dataset.act) { handleAct(t.dataset.act, t, e); return; }
    if (t.dataset && t.dataset.o) {
      var q = +t.dataset.q, o = +t.dataset.o;
      if (S && S.status === 'running' && exam) {
        S.answers[q] = o;
        submitArmed = false;
        saveExamState();
        var card = t.closest('.qcard');
        if (card) $$('.opt', card).forEach(function (b) { b.classList.toggle('sel', +b.dataset.o === o); });
        var n = $('#ansN'); if (n) n.textContent = answeredN();
        var n2 = $('#ansN2'); if (n2) n2.textContent = answeredN();
        var n3 = $('#ansN3'); if (n3) n3.textContent = answeredN();
        $$('.qb[data-jump="' + q + '"]').forEach(function (b) { b.classList.add('ans'); });
      }
      return;
    }
    if (t.dataset && t.dataset.jump) {
      var qn = +t.dataset.jump;
      for (var i = 0; i < UNITS.length; i++) {
        if (UNITS[i].items.some(function (it) { return it.no === qn; })) {
          S.unit = i; saveExamState(); renderRun();
          setTimeout(function () { var el = document.getElementById('q' + qn); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
          break;
        }
      }
      return;
    }
    t = t.parentNode;
  }
}, true);

function handleAct(act, el) {
  if (act === 'go-home') { stopTick(); hideToast(); curSchool = null; renderHome(); return; }
  if (act === 'open-school') { hideToast(); renderSchool(el.dataset.school, 'years'); return; }
  if (act === 'school-tab') { hideToast(); renderSchool(curSchool, el.dataset.tab); return; }
  if (act === 'back-school') { stopTick(); hideToast(); if (curSchool) renderSchool(curSchool, 'years'); else renderHome(); return; }
  if (act === 'start-exam') {
    var slug = el.dataset.school, file = el.dataset.file;
    if (file) {
      if (S && examSlug === slug && examYear === file && (S.status === 'running' || S.status === 'paused')) {
        if (!confirm('지금까지의 답안이 지워집니다. 처음부터 다시 시작할까요?')) return;
      }
      openMockExam(slug, file, true);
      return;
    }
    var year = +el.dataset.year;
    if (S && examSlug === slug && examYear === year && (S.status === 'running' || S.status === 'paused')) {
      if (!confirm('지금까지의 답안이 지워집니다. 처음부터 다시 시작할까요?')) return;
    }
    openExam(slug, year, true);
    return;
  }
  if (act === 'resume-exam') {
    if (el.dataset.file) { openMockExam(el.dataset.school, el.dataset.file, false); return; }
    openExam(el.dataset.school, +el.dataset.year, false); return;
  }
  if (act === 'view-result') {
    if (el.dataset.file) { openMockExam(el.dataset.school, el.dataset.file, false); return; }
    openExam(el.dataset.school, +el.dataset.year, false);
    return;
  }
  if (act === 'start-run') { startExam(true); return; }
  if (act === 'resume') { startExam(false); return; }
  if (act === 'pause') { pauseExam(); return; }
  if (act === 'submit') { submitExam(false); return; }
  if (act === 'prev-unit') { if (S.unit > 0) { S.unit--; saveExamState(); renderRun(); } return; }
  if (act === 'next-unit') { if (S.unit < UNITS.length - 1) { S.unit++; saveExamState(); renderRun(); } return; }
  if (act === 'retry') {
    if (!confirm('답안을 지우고 처음부터 다시 풀까요? 필기는 그대로 남아요.')) return;
    wrongOnly = false;
    startExam(true);
    return;
  }
  if (act === 'wrong-only') {
    wrongOnly = !wrongOnly;
    var list = $('#reviewList');
    if (list) list.innerHTML = reviewListHTML();
    el.textContent = wrongOnly ? '오답만 보는 중 · 전체 보기' : '오답만 보기';
    el.setAttribute('aria-pressed', wrongOnly ? 'true' : 'false');
    return;
  }
  if (act === 'flag') {
    var q = +el.dataset.q;
    S.flags[q] = !S.flags[q];
    saveExamState();
    el.textContent = S.flags[q] ? '★ 찜' : '☆ 찜';
    el.setAttribute('aria-pressed', S.flags[q] ? 'true' : 'false');
    $$('.qb[data-jump="' + q + '"]').forEach(function (b) { b.classList.toggle('flg', !!S.flags[q]); });
    return;
  }
  if (act === 'ink-toggle') {
    INK.on = !INK.on;
    if (!INK.on && INK.drawing) { INK.drawing = false; INK.cur = null; INK.curSurface = null; }
    $$('.ink-surface').forEach(function (s) { s.classList.remove('armed'); });
    inkShowUI(INK.on);
    if (INK.on) toast('필기 켜짐 — 펜으로만 그려져요');
    return;
  }
}

/* ---------------- 시작 ---------------- */
document.addEventListener('DOMContentLoaded', function () {
  var savedTheme = lsGet(THEME_KEY);
  applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    applyTheme(themeMode() === 'dark' ? 'light' : 'dark');
  });
  var logo = $('#logoBtn');
  if (logo) logo.addEventListener('click', function () { stopTick(); hideToast(); curSchool = null; renderHome(); });
  renderHome();
});
