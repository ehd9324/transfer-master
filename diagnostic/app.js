/**
 * 7개교 진단 — 시험 로직 (app.js)
 *
 * HTML/CSS는 건드리지 않고, index.html의 DOM 계약에 맞춰 동작만 맡는다.
 * - 홈: config.json에서 학교 7개 카드 + 누적 프로필
 * - 시험: 문제 fetch, 타이머, OMR 답안, 제출/나가기
 * - 결과: 채점, 유형별 약점, 합격 가능성(추정치), 문항별 복습
 * - 기록: localStorage "diag-records-v1"에 누적
 *
 * 쉬운 한국어로만 쓴다. 전역 오염을 피하고 window.DIAG = {init}만 노출한다.
 */
(function () {
  'use strict';

  /* ================= 설정 ================= */

  var STORAGE_KEY = 'diag-records-v1';
  var CIRCLED = ['①', '②', '③', '④', '⑤'];
  var WEAK_CUTOFF = 60; // 정답률 60% 아래면 약점
  var WARN_SEC = 300; // 5분 남으면 타이머 경고

  // 문제 파일의 영어 type 코드 → 한국어 유형명
  var TYPE_LABEL = {
    synonym: '동의어',
    grammar: '문법',
    logic: '논리완성',
    reading: '독해',
    analogy: '유추',
    'grammar-blank': '빈칸 문법',
    'grammar-underline': '밑줄 문법'
  };

  // 학교마다 한국어 유형명이 조금씩 달라서, config의 type_distribution 키와 맞춘다.
  // 경기 어휘↔synonym, 건국 어휘/동의어↔synonym,
  // 세종 논리완성/어휘↔logic, 세종 장문 독해↔reading
  var TYPE_OVERRIDE = {
    kyonggi: { synonym: '어휘' },
    konkuk: { synonym: '어휘/동의어' },
    sejong: { logic: '논리완성/어휘', reading: '장문 독해' }
  };

  var COMP_SOURCE_LABEL = {
    official_final: '공식 최종',
    official: '공식',
    academy_agreement: '학원 집계(3곳 일치)',
    academy: '학원 집계'
  };

  /* ================= 상태 ================= */

  var state = {
    config: null,
    tips: null,
    school: null,
    questions: [],
    answers: {}, // {문항번호: 고른 선택지 번호}
    timerId: null,
    remainingSec: 0,
    startedAt: 0,
    submitted: false
  };

  /* ================= 작은 도구 ================= */

  function $(id) {
    return document.getElementById(id);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // [1][2][3][4] 같은 표시를 동그라미 숫자(①②③④)로 바꾼다.
  // (보기 앞 번호와 같은 기호라 지문에서 숫자가 크지 않게 보인다.)
  // [u]...[/u] 는 밑줄(<span class="uline">)로 바꾼다.
  // [n] 표시는 [u] 범위 밖에 있으므로 두 치환이 겹치지 않는다.
  // (만약 [u] 안에 [n]이 들어 있어도, [u] 치환 뒤의 [n] 치환이
  //  범위 안의 숫자를 동그라미로 바꾸어 밑줄은 유지된다.)
  function markUline(text) {
    var safe = esc(text);
    safe = safe.replace(/\[u\](.*?)\[\/u\]/g, '<span class="uline">$1</span>');
    return safe.replace(/\[(\d+)\]/g, function (m, n) {
      var i = parseInt(n, 10) - 1;
      return (i >= 0 && i < CIRCLED.length) ? CIRCLED[i] : n;
    });
  }

  // "2026-12-19" → "2026년 12월 19일"
  function fmtDate(iso) {
    if (!iso) return '';
    var p = String(iso).split('-');
    if (p.length !== 3) return String(iso);
    return p[0] + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }

  // 초 → "MM:SS"
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' + m : '' + m) + ':' + (s < 10 ? '0' + s : '' + s);
  }

  // 초 → "42분 10초" / "30초"
  function fmtElapsed(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    if (m <= 0) return s + '초';
    return m + '분 ' + s + '초';
  }

  // 87.50 → "87.5", 80 → "80" 처럼 보기 좋게
  function fmtNum(n) {
    return String(Math.round(Number(n) * 100) / 100);
  }

  // 단어 마지막 글자에 받침이 있으면 true ("문법"→이, "독해"→가)
  function hasBatchim(word) {
    if (!word) return false;
    var code = word.charCodeAt(word.length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return false;
    return (code - 0xAC00) % 28 !== 0;
  }

  function deptOf(school) {
    if (school.dept) return school.dept;
    if (state.config && state.config.CAU_DEPT) return state.config.CAU_DEPT;
    return '';
  }

  function typeLabel(schoolId, code) {
    var over = TYPE_OVERRIDE[schoolId];
    if (over && over[code]) return over[code];
    return TYPE_LABEL[code] || code;
  }

  function compSource(adm) {
    return COMP_SOURCE_LABEL[adm.competition_source] || '공식';
  }

  function quotaText(adm) {
    if (adm.quota_bachelor_2027 != null) return adm.quota_bachelor_2027 + '명 모집 (2027 학사)';
    if (adm.quota_bachelor_2026 != null) return adm.quota_bachelor_2026 + '명 모집 (2026 학사)';
    if (adm.quota_bachelor != null) return adm.quota_bachelor + '명 모집';
    return '';
  }

  function bindClick(id, fn) {
    var el = $(id);
    if (el) {
      el.addEventListener('click', function (ev) {
        ev.preventDefault();
        fn();
      });
    }
  }

  // 클릭한 곳에서 위로 올라가며 data-school 버튼을 찾는다.
  function closestSchoolBtn(el) {
    while (el && el !== document) {
      if (el.nodeType === 1 && el.getAttribute && el.getAttribute('data-school')) return el;
      el = el.parentNode;
    }
    return null;
  }

  // 클릭한 곳에서 위로 올라가며 data-tip-school 버튼을 찾는다.
  // (팁 목록 전용. 기존 data-school 위임과 섞이지 않게 속성명을 다르게 쓴다.)
  function closestTipBtn(el) {
    while (el && el !== document) {
      if (el.nodeType === 1 && el.getAttribute && el.getAttribute('data-tip-school')) return el;
      el = el.parentNode;
    }
    return null;
  }

  // 클릭한 곳에서 위로 올라가며 .choice 버튼을 찾는다.
  function closestChoiceBtn(el) {
    while (el && el !== document) {
      if (el.nodeType === 1 && el.className && String(el.className).indexOf('choice') !== -1 &&
          el.getAttribute && el.getAttribute('data-q')) return el;
      el = el.parentNode;
    }
    return null;
  }

  /* ================= 기록 (localStorage) ================= */

  function loadRecords() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecords(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      // 저장 공간이 없으면 조용히 넘어간다 (화면 동작은 계속한다).
    }
  }

  /* ================= 화면 전환 ================= */

  function showView(name) {
    ['home', 'test', 'result', 'tips', 'tip-school'].forEach(function (v) {
      var el = $('view-' + v);
      if (el) el.classList.toggle('active', v === name);
    });
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* ================= 홈 ================= */

  function renderHome() {
    var cfg = state.config;
    var listEl = $('school-list');
    if (!cfg || !Array.isArray(cfg.schools)) {
      if (listEl) {
        listEl.innerHTML = '<p class="mut">학교 목록을 불러오지 못했어요. 다시 시도해 주세요.</p>';
      }
      return;
    }
    var records = loadRecords();
    var html = cfg.schools.map(function (s) {
      var mine = records.filter(function (r) { return r && r.school === s.id; });
      var status;
      if (mine.length === 0) {
        status = '<span class="sc-status none">아직 안 풀었어요</span>';
      } else {
        var last = mine[mine.length - 1];
        status = '<span class="sc-status done">최근 ' + fmtNum(last.score100) + '점 · ' +
          mine.length + '번 풀었어요</span>';
      }
      return '<button class="school-card" data-school="' + esc(s.id) + '" type="button">' +
        '<span class="sc-name">' + esc(s.name) + '</span>' +
        '<span class="sc-dept">' + esc(deptOf(s)) + '</span>' +
        '<span class="sc-meta"><span class="chip">' + esc(fmtDate(s.exam_date)) + '</span>' +
        '<span class="chip">40문항</span>' +
        '<span class="chip">' + esc(String(s.time_limit_min)) + '분</span></span>' +
        status +
        '</button>';
    }).join('');
    if (listEl) listEl.innerHTML = html;
    renderProfile(records);
  }

  // 학교별 평균 점수 · 푼 횟수 · 추세 (최근 2회 비교)
  function renderProfile(records) {
    var box = $('profile-summary');
    if (!box) return;
    if (!records || records.length === 0) {
      box.innerHTML = '<p class="mut">아직 푼 기록이 없어요.</p>';
      return;
    }
    var rows = state.config.schools.map(function (s) {
      var mine = records.filter(function (r) { return r && r.school === s.id; });
      if (mine.length === 0) return '';
      var sum = 0;
      mine.forEach(function (r) { sum += Number(r.score100) || 0; });
      var avg = (sum / mine.length).toFixed(1);
      var last = mine[mine.length - 1];
      var trend = '';
      if (mine.length >= 2) {
        var prev = mine[mine.length - 2];
        var diff = (Number(last.score100) || 0) - (Number(prev.score100) || 0);
        if (diff > 0) trend = ' · 지난번보다 ' + fmtNum(diff) + '점 올랐어요';
        else if (diff < 0) trend = ' · 지난번보다 ' + fmtNum(Math.abs(diff)) + '점 내려갔어요';
        else trend = ' · 지난번과 같아요';
      } else {
        trend = ' · 첫 기록이에요';
      }
      return '<div class="wrow"><span class="w-label">' + esc(s.name) + '</span>' +
        '<span>' + mine.length + '번 풀었어요 · 평균 ' + avg + '점 · 최근 ' +
        fmtNum(last.score100) + '점' + esc(trend) + '</span></div>';
    }).filter(function (x) { return x !== ''; });
    box.innerHTML = rows.join('') +
      '<p class="hint">같은 학교를 다시 풀면 새 기록이 쌓여요. 평균과 변화가 여기에 보여요.</p>';
  }

  /* ================= 학교별 풀이 팁 ================= */

  // tips.json을 가져온다. 이미 가져왔으면 다시 가져오지 않는다.
  // 실패해도 시험 기능은 그대로 동작한다 (목록 자리에는 안내 문구를 보여준다).
  function loadTips() {
    if (state.tips) return Promise.resolve(state.tips);
    return fetch('tips.json')
      .then(function (res) {
        if (!res.ok) throw new Error('tips fetch failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.tips = data;
        return data;
      })
      .catch(function () {
        state.tips = null;
        return null;
      });
  }

  function configSchoolById(id) {
    if (!state.config || !Array.isArray(state.config.schools)) return null;
    var found = null;
    state.config.schools.forEach(function (s) {
      if (s.id === id) found = s;
    });
    return found;
  }

  // 팁 목록 뷰: 머리말 + 학교 7개 버튼(시험일 순서) + 출처
  function renderTipsList() {
    var listEl = $('tips-list');
    var introEl = $('tips-intro');
    var srcEl = $('tips-sources');
    if (introEl) {
      introEl.innerHTML = (state.tips && Array.isArray(state.tips.intro))
        ? state.tips.intro.map(function (line) {
            return '<p class="tip-intro-line">' + esc(line) + '</p>';
          }).join('')
        : '';
    }
    if (srcEl) {
      srcEl.innerHTML = (state.tips && Array.isArray(state.tips.sources))
        ? state.tips.sources.map(function (line) {
            return '<p class="prob-note">' + esc(line) + '</p>';
          }).join('')
        : '';
    }
    if (!listEl) return;
    if (!state.tips || !Array.isArray(state.tips.schools) || state.tips.schools.length === 0) {
      listEl.innerHTML = '<p class="mut">풀이 팁을 불러오지 못했어요. 다시 시도해 주세요.</p>';
      return;
    }
    listEl.innerHTML = state.tips.schools.map(function (s) {
      var cfg = configSchoolById(s.id);
      var meta = cfg
        ? '<span class="chip">' + esc(fmtDate(cfg.exam_date)) + '</span>' +
          '<span class="chip">' + esc(String(cfg.time_limit_min)) + '분</span>'
        : '';
      var dept = cfg ? esc(deptOf(cfg)) : '';
      return '<button class="school-card" data-tip-school="' + esc(s.id) + '" type="button">' +
        '<span class="sc-name">' + esc(s.name) + '</span>' +
        '<span class="sc-dept">' + dept + '</span>' +
        '<span class="sc-meta">' + meta + '</span>' +
        '<span class="sc-status">시험 개요 · 풀이법 · 시간 배분</span>' +
        '</button>';
    }).join('');
  }

  function tipSrcHtml(block) {
    return block.src ? ' <span class="tip-src">(' + esc(block.src) + ')</span>' : '';
  }

  // 팁 블록 하나를 HTML로 바꾼다. bullet은 연속된 것끼리 <ul>로 묶기 위해
  // renderTipBlocks()에서 따로 처리하고, 여기는 bullet을 <li>로만 만든다.
  function tipBlockHtml(block) {
    var t = block.t;
    if (t === 'bullet') {
      return '<li>' + esc(block.text) + tipSrcHtml(block) + '</li>';
    }
    if (t === 'para') {
      return '<p class="tip-p">' + esc(block.text) + tipSrcHtml(block) + '</p>';
    }
    if (t === 'note') {
      return '<p class="weak-line">' + esc(block.text) + tipSrcHtml(block) + '</p>';
    }
    if (t === 'subhead') {
      return '<h3 class="tip-sub">' + esc(block.text) + '</h3>';
    }
    if (t === 'example') {
      return '<div class="q-passage"><span class="chip b">' + esc(block.label || '') +
        '</span> ' + esc(block.text) + '</div>';
    }
    if (t === 'timerow') {
      var note = block.note
        ? '<span class="mut small">' + esc(block.note) + '</span>' : '<span></span>';
      return '<div class="wrow"><span class="w-label">' + esc(block.label) + '</span>' +
        note + '<b class="w-pct">' + esc(String(block.min)) + '분</b></div>';
    }
    return '';
  }

  // 섹션 블록들을 HTML로 바꾼다. 연속된 bullet은 하나의 <ul>로 묶는다.
  function renderTipBlocks(blocks) {
    var html = '';
    var i = 0;
    while (i < blocks.length) {
      if (blocks[i].t === 'bullet') {
        var items = '';
        while (i < blocks.length && blocks[i].t === 'bullet') {
          items += tipBlockHtml(blocks[i]);
          i += 1;
        }
        html += '<ul class="tip-list">' + items + '</ul>';
      } else {
        html += tipBlockHtml(blocks[i]);
        i += 1;
      }
    }
    return html;
  }

  // 학교 팁 페이지: 5개 섹션을 한 페이지에 순서대로 보여준다.
  function openTipSchool(id) {
    if (!state.tips || !Array.isArray(state.tips.schools)) return;
    var tip = null;
    state.tips.schools.forEach(function (s) {
      if (s.id === id) tip = s;
    });
    if (!tip) return;
    var cfg = configSchoolById(id);
    var nameEl = $('tip-school-name');
    if (nameEl) nameEl.textContent = tip.name;
    var examEl = $('tip-school-exam');
    if (examEl) {
      examEl.textContent = cfg
        ? fmtDate(cfg.exam_date) + ' · ' + cfg.time_limit_min + '분 · ' + cfg.choices + '지선다'
        : tip.name;
    }
    var deptEl = $('tip-school-dept');
    if (deptEl) deptEl.textContent = cfg ? deptOf(cfg) : '';
    var noteEl = $('tip-school-note');
    if (noteEl) {
      if (tip.school_note) {
        noteEl.textContent = tip.school_note;
        noteEl.style.display = '';
      } else {
        noteEl.textContent = '';
        noteEl.style.display = 'none';
      }
    }
    var box = $('tip-school-sections');
    if (box) {
      box.innerHTML = (tip.sections || []).map(function (sec) {
        return '<div class="card tip-sec"><div class="card-head"><h2>' + esc(sec.title) +
          '</h2></div>' + renderTipBlocks(sec.blocks || []) + '</div>';
      }).join('');
    }
    showView('tip-school');
  }

  /* ================= 시험 ================= */

  function startTest(schoolId) {
    var school = null;
    if (state.config && Array.isArray(state.config.schools)) {
      state.config.schools.forEach(function (s) {
        if (s.id === schoolId) school = s;
      });
    }
    if (!school) return;
    stopTimer();
    state.school = school;
    state.questions = [];
    state.answers = {};
    state.submitted = false;
    var nameEl = $('test-school-name');
    if (nameEl) nameEl.textContent = school.name + ' · ' + deptOf(school);
    var listEl = $('question-list');
    if (listEl) listEl.innerHTML = '<p class="mut">문제를 불러오는 중이에요…</p>';
    var prog = $('test-progress');
    if (prog) prog.textContent = '푼 문제 0/40';
    var fill = $('test-progress-fill');
    if (fill) fill.style.width = '0%';
    showView('test');

    fetch('questions-' + school.id + '.json')
      .then(function (res) {
        if (!res.ok) throw new Error('fetch failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!Array.isArray(data) || data.length === 0) throw new Error('empty questions');
        state.questions = data.slice().sort(function (a, b) { return a.q - b.q; });
        renderQuestions();
        state.remainingSec = (school.time_limit_min || 60) * 60;
        state.startedAt = Date.now();
        updateTimerUI();
        startTimer();
      })
      .catch(function () {
        state.questions = [];
        if (listEl) {
          listEl.innerHTML = '<p class="mut">문제를 불러오지 못했어요. 다시 시도해 주세요.</p>';
        }
      });
  }

  function renderQuestions() {
    var box = $('question-list');
    if (!box) return;
    var html = state.questions.map(function (q) {
      var choices = (q.choices || []).map(function (c, i) {
        var n = i + 1;
        return '<button class="choice" data-q="' + q.q + '" data-choice="' + n + '" type="button">' +
          '<span class="cnum">' + CIRCLED[i] + '</span><span>' + esc(c) + '</span></button>';
      }).join('');
      var passage = (q.passage != null && String(q.passage).length > 0)
        ? '<p class="q-passage">' + markUline(q.passage) + '</p>'
        : '';
      return '<article class="q-card" data-ink="diag-' + state.school.id + '-q' + q.q + '">' +
        '<div class="q-num">' + q.q + '번</div>' +
        passage +
        '<p class="q-stem">' + markUline(q.stem) + '</p>' +
        '<div class="q-choices">' + choices + '</div>' +
        '</article>';
    }).join('');
    box.innerHTML = html;
    inkSync();
  }

  function selectAnswer(qNum, choiceNum) {
    state.answers[qNum] = choiceNum;
    var btns = document.querySelectorAll('.choice[data-q="' + qNum + '"]');
    for (var i = 0; i < btns.length; i++) {
      var isSel = Number(btns[i].getAttribute('data-choice')) === choiceNum;
      btns[i].classList.toggle('selected', isSel);
    }
    updateProgress();
  }

  function updateProgress() {
    var total = state.questions.length || 40;
    var done = Object.keys(state.answers).length;
    var prog = $('test-progress');
    if (prog) prog.textContent = '푼 문제 ' + done + '/' + total;
    var fill = $('test-progress-fill');
    if (fill) fill.style.width = (total ? Math.round(done / total * 100) : 0) + '%';
  }

  /* ---------- 타이머 ---------- */

  function startTimer() {
    stopTimer();
    state.timerId = setInterval(function () {
      state.remainingSec -= 1;
      if (state.remainingSec <= 0) {
        state.remainingSec = 0;
        updateTimerUI();
        stopTimer();
        submitTest(true); // 시간 끝 → 자동 제출
        return;
      }
      updateTimerUI();
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateTimerUI() {
    var t = $('test-timer');
    if (!t) return;
    t.textContent = fmtClock(state.remainingSec);
    // 5분 남으면 경고 모양
    t.classList.toggle('warn', state.remainingSec <= WARN_SEC && state.remainingSec > 0);
  }

  /* ================= ✏️ 필기 레이어 (애플펜슬 · Sejong 패턴 이식) ================= */

  // [data-ink] 요소(문항 카드) 위에 투명 canvas를 깔고, 그 위에 펜으로 밑줄·사선을 긋는다.
  // 기본은 '펜슬 전용' — pointerType==='pen'만 그린다. 손가락은 그리지 않고 스크롤·보기 선택으로 그대로 통과.
  // canvas는 pointer-events:none이라 필기를 꺼도(또는 켜 둔 채로도) 스크롤·버튼 탭이 정상 동작한다.
  // 문항별 획은 INK.strokes에 모아 localStorage에도 저장한다(새로고침·재방문해도 남는다).
  // 저장 용량을 넘기면 조용히 획만 버리고 나머지 설정은 유지한다.
  // 기본 굵기는 '얇게'(s): 펜 2.4 × 0.62 ≈ 1.5px — 밑줄·사선용.
  var INK_LS = 'ink.diag';
  var INK = { strokes: {}, cur: null, bar: null, touch: false, on: false, tool: 'pen', size: 's', syncing: false };
  try {
    var _ip = JSON.parse(localStorage.getItem(INK_LS) || '{}') || {};
    INK.on = !!_ip.on; INK.tool = _ip.tool || 'pen'; INK.touch = !!_ip.touch; INK.size = _ip.size || 's';
    if (_ip.strokes && typeof _ip.strokes === 'object') INK.strokes = _ip.strokes;
  } catch (e) { }
  var inkSaveT = null;
  function inkSave() {
    var meta = { on: INK.on, tool: INK.tool, touch: INK.touch, size: INK.size };
    try { localStorage.setItem(INK_LS, JSON.stringify(meta)); } catch (e) { return; }
    clearTimeout(inkSaveT);
    inkSaveT = setTimeout(function () { inkSaveStrokes(meta); }, 400);
  }
  /* 획 저장 — 용량을 넘기면 획만 포기하고 설정은 남긴다(필기가 앱을 멈추게 하지 않음). */
  function inkSaveStrokes(meta) {
    try { localStorage.setItem(INK_LS, JSON.stringify(Object.assign({}, meta, { strokes: INK.strokes }))); }
    catch (e) {
      try { INK.strokes = {}; localStorage.setItem(INK_LS, JSON.stringify(meta)); } catch (e2) { }
    }
  }
  var INK_SIZE = { s: { k: 0.62, label: '얇게' }, m: { k: 1, label: '보통' }, l: { k: 2.08, label: '굵게' } };
  function inkW(t) { var k = (INK_SIZE[INK.size] || INK_SIZE.s).k; return Math.max(1, Math.round(t.w * k * 10) / 10); }
  /* 다크 화면에서는 기본펜이 '흰펜'으로 바뀐다(어두운 종이에 검정 획이 묻히지 않게). */
  var INK_COL = {
    light: { pen: '#16181d', red: '#d63031', hl: 'rgba(255,214,64,.45)' },
    dark: { pen: '#e9eef6', red: '#ff7b72', hl: 'rgba(255,214,64,.30)' }
  };
  function inkPal() { return document.documentElement.classList.contains('dark') ? INK_COL.dark : INK_COL.light; }
  var INK_TOOLS = {
    pen: { k: 'pen', w: 2.4, er: false },
    red: { k: 'red', w: 2.4, er: false },
    hl: { k: 'hl', w: 16, er: false },
    er: { k: 'er', w: 24, er: true }
  };
  function inkLabel(k) {
    if (k === 'pen') return document.documentElement.classList.contains('dark') ? '흰펜' : '검정펜';
    if (k === 'red') return '빨강펜';
    if (k === 'hl') return '형광펜';
    return '지우개';
  }
  function inkColor(s) {
    if (s.er) return 'rgba(0,0,0,1)';
    if (s.k) return inkPal()[s.k] || inkPal().pen;
    return s.c || inkPal().pen;
  }
  function inkToolId() { return INK_TOOLS[INK.tool] ? INK.tool : 'pen'; }
  function inkTargets() {
    return [].slice.call(document.querySelectorAll('[data-ink]')).filter(function (el) {
      return el.getClientRects().length > 0;
    });
  }
  function inkList(el) { var k = el.getAttribute('data-ink'); return INK.strokes[k] || (INK.strokes[k] = []); }
  function inkPath(ctx, s) {
    if (!s.pts || !s.pts.length) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = s.er ? 'destination-out' : 'source-over';
    ctx.strokeStyle = inkColor(s);
    ctx.fillStyle = inkColor(s);
    ctx.lineWidth = s.w;
    if (s.pts.length === 1) { ctx.beginPath(); ctx.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, 6.2832); ctx.fill(); }
    else {
      ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]);
      for (var i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0], s.pts[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  function inkRepaint(el) {
    var cv = el.querySelector('canvas.inkcv'); if (!cv) return;
    var ctx = cv.getContext('2d'); if (!ctx) return;
    var dpr = cv._dpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inkList(el).forEach(function (s) { inkPath(ctx, s); });
  }
  function inkRepaintAll() {
    [].slice.call(document.querySelectorAll('[data-ink]')).forEach(function (el) {
      if (el.querySelector('canvas.inkcv')) { inkCanvas(el); inkRepaint(el); }
    });
  }
  function inkCanvas(el) {
    var cv = el.querySelector('canvas.inkcv');
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'inkcv'; el.appendChild(cv); }
    var w = Math.max(1, el.clientWidth), dpr = Math.min(2, window.devicePixelRatio || 1);
    /* 캔버스 자신의 높이가 scrollHeight에 합산되지 않도록 측정 동안만 높이를 0으로 둔다.
       (글자 크기를 바꿨어도 빈 스크롤 공간이 생기지 않게) */
    var keepH = cv.style.height; cv.style.height = '0px';
    var h = Math.max(1, el.scrollHeight);
    cv.style.height = keepH;
    if (cv._w !== w || cv._h !== h || cv._dpr !== dpr) {
      cv._w = w; cv._h = h; cv._dpr = dpr;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      inkRepaint(el);
    }
    return cv;
  }
  function inkSeg(ctx, s, a, b) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = s.er ? 'destination-out' : 'source-over';
    ctx.strokeStyle = inkColor(s);
    ctx.lineWidth = s.w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.restore();
  }
  function inkBind(el) {
    if (el.__inkBound) return; el.__inkBound = true;
    el.addEventListener('pointerdown', function (ev) {
      if (!INK.on) return;
      var ty = ev.pointerType || '';
      var drawable = ty === 'pen' || (INK.touch && (ty === 'touch' || ty === 'mouse'));
      if (!drawable) return;                    /* 손가락 → 스크롤·버튼 탭 그대로 */
      ev.preventDefault();
      el.__penDown = true;
      var cv = inkCanvas(el), ctx = cv.getContext('2d');
      if (!ctx) { el.__penDown = false; return; }
      ctx.setTransform(cv._dpr, 0, 0, cv._dpr, 0, 0);
      var r = cv.getBoundingClientRect(), t = INK_TOOLS[inkToolId()];
      var s = { k: t.k, w: inkW(t), er: t.er, pts: [[ev.clientX - r.left, ev.clientY - r.top]] };
      inkList(el).push(s);
      INK.cur = { s: s, ctx: ctx, id: ev.pointerId, el: el };
      inkPath(ctx, s);
      try { el.setPointerCapture(ev.pointerId); } catch (e) { }
    }, { passive: false });
    el.addEventListener('pointermove', function (ev) {
      if (!INK.cur || INK.cur.id !== ev.pointerId) return;
      var cv = INK.cur.el.querySelector('canvas.inkcv'); if (!cv) return;
      var r = cv.getBoundingClientRect();
      var p = [ev.clientX - r.left, ev.clientY - r.top];
      var s = INK.cur.s, last = s.pts[s.pts.length - 1];
      if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 1.2) return;
      s.pts.push(p); inkSeg(INK.cur.ctx, s, last, p);
      if (ev.cancelable) ev.preventDefault();
    }, { passive: false });
    var end = function (ev) {
      if (INK.cur && (!ev || INK.cur.id === ev.pointerId)) { INK.cur = null; el.__penDown = false; inkSave(); }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
    /* 펜이 닿아 있는 동안의 터치 스크롤만 막는다(손가락만 닿으면 그대로 스크롤) */
    el.addEventListener('touchstart', function (ev) { if (el.__penDown && ev.cancelable) ev.preventDefault(); }, { passive: false });
    el.addEventListener('contextmenu', function (ev) { if (INK.on) ev.preventDefault(); });
  }
  function inkBar() {
    if (INK.bar) return INK.bar;
    var bar = document.createElement('div');
    bar.className = 'inkbar';
    bar.innerHTML =
      '<button class="inkbtn" data-ink-t="toggle" aria-pressed="false">✏️ 필기</button>' +
      '<span class="inktools">' +
      ['pen', 'red', 'hl', 'er'].map(function (k) { return '<button class="chip" data-ink-t="' + k + '">' + inkLabel(k) + '</button>'; }).join('') +
      '<button class="chip" data-ink-t="touch">손으로도 그리기</button>' +
      '<span class="inksize" role="group" aria-label="펜 굵기">' +
      ['s', 'm', 'l'].map(function (k) {
        return '<button data-ink-s="' + k + '" class="' + k + '" title="' + INK_SIZE[k].label + '"><i class="dot"></i>' + INK_SIZE[k].label + '</button>';
      }).join('') +
      '</span>' +
      '<button class="chip" data-ink-t="clear">모두 지우기</button>' +
      '</span>' +
      '<span class="inkhint">애플펜슬로 바로 그어집니다 · 손가락은 스크롤·보기 선택</span>';
    bar.addEventListener('click', function (ev) {
      var sz = ev.target.closest('[data-ink-s]');
      if (sz) { INK.size = sz.getAttribute('data-ink-s'); inkSave(); inkSync(); return; }
      var b = ev.target.closest('[data-ink-t]'); if (!b) return;
      var k = b.getAttribute('data-ink-t');
      if (k === 'toggle') { INK.on = !INK.on; inkSave(); inkSync(); return; }
      if (k === 'touch') { INK.touch = !INK.touch; inkSave(); inkSync(); return; }
      if (k === 'clear') {
        inkTargets().forEach(function (el) { INK.strokes[el.getAttribute('data-ink')] = []; inkRepaint(el); });
        inkSave();
        return;
      }
      INK.tool = k; inkSave(); inkSync();
    });
    INK.bar = bar; return bar;
  }
  function inkSync() {
    var tg = inkTargets(), bar = inkBar();
    var anchor = $('question-list');
    if (!anchor || tg.length === 0) { if (bar.parentNode) bar.parentNode.removeChild(bar); return; }
    /* 도구 모음은 #question-list 앞에 한 번만 — 문항 카드 안으로 들어가지 않게 */
    if (bar.parentNode !== anchor.parentNode || bar.nextElementSibling !== anchor) anchor.parentNode.insertBefore(bar, anchor);
    bar.classList.toggle('on', INK.on);
    [].forEach.call(bar.querySelectorAll('[data-ink-t]'), function (b) {
      var k = b.getAttribute('data-ink-t');
      if (k === 'toggle') {
        b.setAttribute('aria-pressed', INK.on ? 'true' : 'false');
        b.textContent = INK.on ? '✏️ 필기 켜짐' : '✏️ 필기';
      } else if (k === 'touch') b.classList.toggle('on', !!INK.touch);
      else if (k === 'clear') { /* no state */ }
      else { b.classList.toggle('on', inkToolId() === k); b.textContent = inkLabel(k); }
    });
    [].forEach.call(bar.querySelectorAll('[data-ink-s]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-ink-s') === (INK_SIZE[INK.size] ? INK.size : 's'));
    });
    tg.forEach(function (t) { t.style.touchAction = 'pan-y'; inkBind(t); inkCanvas(t); });
  }
  function inkWatch() {
    if (window.MutationObserver) {
      var tm = null;
      new MutationObserver(function () {
        if (INK.syncing) return;
        clearTimeout(tm);
        tm = setTimeout(function () { INK.syncing = true; try { inkSync(); } catch (e) { } setTimeout(function () { INK.syncing = false; }, 40); }, 60);
      }).observe(document.body, { childList: true, subtree: true });
      /* 밝은/어두운 화면이 바뀌면 저장된 획을 새 펜 색으로 다시 그린다. */
      new MutationObserver(function () { try { inkSync(); inkRepaintAll(); } catch (e) { } })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    window.addEventListener('resize', function () { try { inkSync(); } catch (e) { } });
    window.addEventListener('orientationchange', function () { setTimeout(function () { try { inkSync(); } catch (e) { } }, 250); });
  }
  setTimeout(function () { inkWatch(); try { inkSync(); } catch (e) { } }, 120);

  /* ================= 채점 ================= */

  function scoreTest() {
    var byType = {};
    var correct = 0;
    var wrong = 0;
    var unanswered = 0;
    state.questions.forEach(function (q) {
      var label = typeLabel(state.school.id, q.type);
      if (!byType[label]) byType[label] = { correct: 0, total: 0 };
      byType[label].total += 1;
      var mine = state.answers[q.q];
      if (mine == null) {
        unanswered += 1; // 안 푼 문제는 오답으로 친다
      } else if (Number(mine) === Number(q.answer)) {
        correct += 1;
        byType[label].correct += 1;
      } else {
        wrong += 1;
      }
    });
    var total = state.questions.length;
    return {
      correct: correct,
      wrong: wrong,
      unanswered: unanswered,
      total: total,
      score100: correct * 2.5, // 40문항 기준 100점 환산
      byType: byType
    };
  }

  // 세종 감점 점수 (200점 만점).
  // 진단 40문항을 200점으로 나누면 문항당 5점, 틀린 문제 1개당 1.25점 감점.
  // 안 푼 문제는 감점이 없다 (0점).
  function sejongPenalty(result) {
    var adj200 = result.correct * 5 - result.wrong * 1.25;
    if (adj200 < 0) adj200 = 0;
    return { adj200: adj200, adj100: adj200 / 2 };
  }

  /* ================= 제출 / 나가기 ================= */

  function submitTest(auto) {
    if (state.submitted) return;
    if (!state.school || state.questions.length === 0) return;
    var unanswered = state.questions.filter(function (q) {
      return state.answers[q.q] == null;
    }).length;
    if (!auto && unanswered > 0) {
      if (!window.confirm('안 푼 문제가 ' + unanswered + '개 있어요. 그래도 제출할까요?')) {
        return; // 타이머는 계속 돌아간다
      }
    }
    state.submitted = true;
    stopTimer();
    var elapsed = state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : 0;
    var result = scoreTest();
    var record = {
      school: state.school.id,
      date: new Date().toISOString(),
      score100: result.score100,
      correct: result.correct,
      byType: result.byType,
      answers: state.answers,
      elapsedSec: elapsed
    };
    var all = loadRecords();
    all.push(record);
    saveRecords(all);
    var attemptCount = all.filter(function (r) { return r && r.school === state.school.id; }).length;
    renderResult(result, elapsed, attemptCount);
    showView('result');
  }

  function exitTest() {
    if (!window.confirm('지금 나가면 푼 내용이 저장되지 않아요. 나가시겠어요?')) return;
    stopTimer();
    state.school = null;
    state.questions = [];
    state.answers = {};
    renderHome();
    showView('home');
  }

  function resetAll() {
    if (!window.confirm('풀었던 기록을 모두 지울까요? 지운 기록은 되돌릴 수 없어요.')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    renderHome();
  }

  /* ================= 결과 ================= */

  function kpi(value, label) {
    return '<div class="kpi"><b>' + esc(String(value)) + '</b><span>' + esc(label) + '</span></div>';
  }

  function renderResult(result, elapsedSec, attemptCount) {
    var school = state.school;
    var nameEl = $('result-school-name');
    if (nameEl) nameEl.textContent = school.name + ' · ' + deptOf(school);
    var scoreEl = $('result-score');
    if (scoreEl) scoreEl.textContent = result.correct + '/' + result.total;
    var score100El = $('result-score-100');
    if (score100El) score100El.textContent = '100점 중 ' + fmtNum(result.score100) + '점';
    var kpisEl = $('result-kpis');
    if (kpisEl) {
      kpisEl.innerHTML =
        kpi(result.correct, '맞힌 문제') +
        kpi(result.wrong, '틀린 문제') +
        kpi(result.unanswered, '안 푼 문제') +
        kpi(fmtElapsed(elapsedSec), '푼 시간');
    }
    renderWeakness(result);
    renderProb(result, attemptCount);
    renderReview();
  }

  // 유형별 정답률 + 약점 ("이게 약점이에요"는 정답률 60% 아래인 유형)
  function renderWeakness(result) {
    var box = $('result-weakness');
    var noteEl = $('result-weakness-note');
    if (!box) return;
    var order = [];
    if (state.school.type_distribution) {
      Object.keys(state.school.type_distribution).forEach(function (k) { order.push(k); });
    }
    Object.keys(result.byType).forEach(function (k) {
      if (order.indexOf(k) === -1) order.push(k);
    });
    var weak = [];
    var html = order.map(function (label) {
      var t = result.byType[label];
      if (!t) return '';
      var rate = t.total ? Math.round(t.correct / t.total * 100) : 0;
      var isWeak = rate < WEAK_CUTOFF;
      if (isWeak) weak.push(label);
      var barCls = isWeak ? 'bar bad' : (rate >= 80 ? 'bar good' : 'bar');
      return '<div class="wrow"><span class="w-label">' + esc(label) + '</span>' +
        '<div class="' + barCls + '"><i style="width:' + rate + '%"></i></div>' +
        '<b class="w-pct">' + rate + '%</b>' +
        (isWeak ? '<span class="chip r">약점</span>' : '') +
        '</div>';
    }).join('');
    box.innerHTML = html;
    if (noteEl) {
      if (weak.length > 0) {
        var last = weak[weak.length - 1];
        noteEl.textContent = weak.join(', ') + (hasBatchim(last) ? '이' : '가') +
          ' 약점이에요. 정답률이 60% 아래인 유형부터 복습하면 좋아요.';
      } else {
        noteEl.textContent = '60% 아래인 유형이 없어요. 골고루 잘했어요.';
      }
    }
  }

  function probLine(label, above, right) {
    var r = '';
    if (above === true) r = '<b class="ok">위예요</b>';
    else if (above === false) r = '<b class="no">아래예요</b>';
    else if (right != null && right !== '') r = '<b>' + esc(right) + '</b>';
    return '<div class="prob-line"><span>' + esc(label) + '</span>' + r + '</div>';
  }

  // 합격 가능성 — 백분율 숫자가 아니라 구간/문구로 보여준다.
  // 없는 자료로는 숫자를 만들지 않는다. 모든 경우 "추정치(참고용)"라고 밝힌다.
  function renderProb(result, attemptCount) {
    var box = $('result-prob');
    if (!box) return;
    var school = state.school;
    var adm = school.admission || {};
    var score = result.score100;
    var big = '';
    var lines = [];
    var notes = [];

    if (school.id === 'kyonggi' && adm.cutoff_source === 'official') {
      // 경기: 공식 입결이 있어 최초합격선과 최종등록선을 나눠 보여준다.
      var first = adm.cutoff_official_2025_first;
      var fin = adm.cutoff_official_2025_final;
      if (score >= first) big = '최초합격선 위예요';
      else if (score >= fin) big = '최종등록선 위예요';
      else if (score >= fin - 5) big = '최종등록선 근처예요';
      else big = '아직 부족해요';
      lines.push(probLine('최초합격선 ' + fmtNum(first) + '점 (2025 공식 입결)', score >= first));
      lines.push(probLine('최종등록선 ' + fmtNum(fin) + '점 (2025 공식 입결)', score >= fin));
      lines.push(probLine('경쟁률 ' + fmtNum(adm.competition_ratio) + ':1 (' +
        adm.competition_year + '년 ' + compSource(adm) + ')', null, quotaText(adm)));
      notes.push('2025년 공식 입결 기준이에요. 2025년에는 25명까지 추가합격이 있었어요. ' +
        '최종등록선은 추가합격까지 포함한 점수라, 충원이 크면 최초합격선보다 많이 낮아져요.');
    } else if (school.id === 'konkuk' && adm.cutoff_source === 'estimate') {
      // 건국: 공식 합격선은 없고 학원 추정치(88점 안팎)만 있다.
      var est = adm.cutoff_estimate;
      if (score >= est) big = '추정 합격선 위예요';
      else if (score >= 80) big = '추정 합격선에 가까워요';
      else big = '아직 부족해요';
      lines.push(probLine('추정 합격선 ' + fmtNum(est) + '점 안팎 (학원 추정치, 학사는 ' +
        adm.cutoff_estimate_bachelor + '점)', score >= est));
      lines.push(probLine('경쟁률 ' + fmtNum(adm.competition_ratio) + ':1 (' +
        adm.competition_year + '년 ' + compSource(adm) + ')', null, quotaText(adm)));
      notes.push('88점은 학원 추정치예요. 공식 합격선이 아니에요. ' +
        '학사편입은 일반보다 2~3점 낮게 본다는 얘기가 있어요.');
    } else {
      // 나머지 5개교: 확인된 합격선 자료가 없어서 점수로 판단하지 않는다.
      big = '합격선 자료가 없어요';
      lines.push(probLine('경쟁률 ' + fmtNum(adm.competition_ratio) + ':1 (' +
        adm.competition_year + '년 ' + compSource(adm) + ')', null, quotaText(adm)));
      if (school.id === 'ssu') {
        if (adm.competition_range_5yr) {
          lines.push(probLine('5개년 경쟁률 ' + adm.competition_range_5yr + ':1', null, '1명 모집'));
        }
        if (adm.waitlist_2025) {
          lines.push(probLine('2025년 추가합격', null, adm.waitlist_2025));
        }
        notes.push('사학과는 1명만 뽑아요. 2025년에는 예비 7번까지 합격한 적이 있어요. ' +
          '충원이 커서 최종등록선은 최초합격선보다 낮을 수 있어요.');
      } else if (school.id === 'sejong') {
        if (adm.second_route) {
          lines.push(probLine('두 번째 길: ' + adm.second_route.name, null,
            '학사 ' + adm.second_route.quota_bachelor + '명'));
          notes.push('경상호텔관광계열은 계열 선발이라 학부 직접 지원과 다른 루트예요.');
        }
      } else if (school.id === 'khu') {
        if (adm.school_estimate_note) {
          notes.push('학교 전체 추정치로는 ' +
            String(adm.school_estimate_note).replace(/^학교 추정치 /, '') +
            '라는 얘기가 있어요. 백분위는 실제 시험 점수와 달라서, ' +
            '진단 점수와 바로 비교할 수 없어요.');
        }
      } else if (school.id === 'inha') {
        if (adm.note) notes.push(adm.note);
      } else if (school.id === 'cau') {
        if (adm.note) notes.push(adm.note);
      }
      notes.push('이 학교는 확인된 합격선 자료가 없어서, 점수만으로 합격 여부를 말할 수 없어요. ' +
        '경쟁률만 참고해 주세요.');
    }

    // 세종: 감점 적용 점수도 함께 보여준다 (2026 기준, 2027 비율 미확인).
    if (school.id === 'sejong' && school.penalty && school.penalty.applies) {
      var adj = sejongPenalty(result);
      lines.push(probLine('감점 적용 점수 ' + fmtNum(adj.adj200) + '점 / 200점', null,
        '100점으로는 ' + fmtNum(adj.adj100) + '점'));
      notes.push('감점은 2026학년도 기준(오답 1개당 문항 배점의 1/4 감점)으로 계산했어요. ' +
        '2027년 감점 비율은 아직 확인되지 않았어요. 문항당 5점(40문항 × 5점 = 200점)으로 나눈 ' +
        '계산이라 실제 시험 배점과 다를 수 있어요. 안 푼 문제는 감점이 없어요.');
    }

    notes.unshift('이 수치는 연습 점수만으로 계산한 추정치예요. 실제 합격선이 아니고, 합격을 보장하지 않아요.');
    notes.push('지금까지 이 학교를 ' + attemptCount + '번 풀었어요. ' +
      '푼 횟수가 늘어날수록 신뢰도가 올라가요. 다시 풀수록 이 진단이 더 믿을 만해져요.');

    box.innerHTML =
      '<div class="prob-big"><b>' + esc(big) + '</b><span>추정치(참고용)예요</span></div>' +
      '<div class="prob-lines">' + lines.join('') + '</div>' +
      notes.map(function (n) {
        return '<p class="prob-note">' + esc(n) + '</p>';
      }).join('');
  }

  // 문항별 복습 — 틀린 문제부터, 그다음 안 푼 문제, 마지막 맞힌 문제
  function renderReview() {
    var box = $('result-review');
    if (!box) return;
    var items = state.questions.map(function (q) {
      var mine = state.answers[q.q];
      var status = mine == null ? 'unanswered'
        : (Number(mine) === Number(q.answer) ? 'correct' : 'wrong');
      return { q: q, mine: mine, status: status };
    });
    var order = { wrong: 0, unanswered: 1, correct: 2 };
    items.sort(function (a, b) {
      return (order[a.status] - order[b.status]) || (a.q.q - b.q.q);
    });
    box.innerHTML = items.map(function (it) {
      var q = it.q;
      var chip = it.status === 'correct' ? '<span class="chip g">맞았어요</span>'
        : it.status === 'wrong' ? '<span class="chip r">틀렸어요</span>'
        : '<span class="chip o">안 풀었어요</span>';
      var mineText = it.mine == null
        ? '안 풀었어요'
        : CIRCLED[it.mine - 1] + ' ' + (q.choices[it.mine - 1] || '');
      var mineCls = it.status === 'correct' ? 'rv-mine ok' : 'rv-mine';
      var passage = (q.passage != null && String(q.passage).length > 0)
        ? '<p class="rv-passage">' + markUline(q.passage) + '</p>'
        : '';
      return '<article class="review-card ' + it.status + '">' +
        '<div class="rv-head"><span class="rv-num">' + q.q + '번</span>' + chip + '</div>' +
        passage +
        '<p class="rv-stem">' + markUline(q.stem) + '</p>' +
        '<p class="rv-ans"><span class="' + mineCls + '">내 답: ' + esc(mineText) + '</span>' +
        '<span class="rv-right">정답: ' + CIRCLED[q.answer - 1] + ' ' +
        esc(q.choices[q.answer - 1] || '') + '</span></p>' +
        '<p class="rv-expl">' + markUline(q.explanation || '') + '</p>' +
        '<p class="rv-trans"><b>번역</b> ' + esc(q.translation || '') + '</p>' +
        '</article>';
    }).join('');
  }

  /* ================= 시작 ================= */

  function bindEvents() {
    var schoolList = $('school-list');
    if (schoolList) {
      schoolList.addEventListener('click', function (ev) {
        var btn = closestSchoolBtn(ev.target);
        if (!btn) return;
        var id = btn.getAttribute('data-school');
        if (id) startTest(id);
      });
    }
    var qList = $('question-list');
    if (qList) {
      qList.addEventListener('click', function (ev) {
        var btn = closestChoiceBtn(ev.target);
        if (!btn) return;
        selectAnswer(
          Number(btn.getAttribute('data-q')),
          Number(btn.getAttribute('data-choice'))
        );
      });
    }
    var tipsList = $('tips-list');
    if (tipsList) {
      tipsList.addEventListener('click', function (ev) {
        var btn = closestTipBtn(ev.target);
        if (!btn) return;
        var id = btn.getAttribute('data-tip-school');
        if (id) openTipSchool(id);
      });
    }
    bindClick('tips-open-btn', function () {
      loadTips().then(function () { renderTipsList(); showView('tips'); });
    });
    bindClick('tips-home-btn', function () { renderHome(); showView('home'); });
    bindClick('tip-school-list-btn', function () { showView('tips'); });
    bindClick('tip-school-home-btn', function () { renderHome(); showView('home'); });
    bindClick('submit-test-btn', function () { submitTest(false); });
    bindClick('exit-test-btn', exitTest);
    bindClick('reset-all-btn', resetAll);
    bindClick('result-home-btn', function () { renderHome(); showView('home'); });
    bindClick('result-retake-btn', function () {
      if (state.school) startTest(state.school.id);
    });
  }

  function init() {
    try {
      bindEvents();
      fetch('config.json')
        .then(function (res) {
          if (!res.ok) throw new Error('config fetch failed: ' + res.status);
          return res.json();
        })
        .then(function (cfg) {
          state.config = cfg;
          renderHome();
          showView('home');
          loadTips();
        })
        .catch(function () {
          var listEl = $('school-list');
          if (listEl) {
            listEl.innerHTML = '<p class="mut">학교 목록을 불러오지 못했어요. 다시 시도해 주세요.</p>';
          }
        });
    } catch (e) {
      var listEl = $('school-list');
      if (listEl) {
        listEl.innerHTML = '<p class="mut">학교 목록을 불러오지 못했어요. 다시 시도해 주세요.</p>';
      }
    }
  }

  window.DIAG = { init: init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
