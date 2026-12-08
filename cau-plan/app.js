/* 중앙대 D-day 플랜 — app.js
 * 하루 스텝 흐름(완료→다음), 60분 4구간 타이머, 유형별 점수 트래커, 32일 로드맵
 * 각 공부 스텝에는 그 스텝에 맞는 실제 학습 앱 바로가기가 붙습니다.
 * 저장: localStorage (cauplan.v1)
 */
(function () {
  'use strict';

  /* ── 날짜·상수 ───────────────────────────────── */
  var START = '2026-12-09';
  var EXAM = '2027-01-10';
  var PASS = 70;            /* 1단계 5배수 통과선 */
  var BAND = [75, 80];      /* 최종 합격권 */
  var FLOOR = 40;           /* 과락 */
  var TOTAL_MIN = 60;
  var SEGS = [
    { name: '① 어휘·생활·문법', min: 14, from: 0, to: 840 },
    { name: '② 빈칸·논리', min: 24, from: 840, to: 2280 },
    { name: '③ 독해', min: 20, from: 2280, to: 3480 },
    { name: '④ 마킹·검토', min: 2, from: 3480, to: 3600 }
  ];
  /* 유형별 배점 합계 = 100점. items 는 문항 수(환산 표시용) */
  var TYPES = [
    { k: 'vocab', n: '어휘', s: '어', max: 14, items: 7, target: 0.85, range: '1~7' },
    { k: 'daily', n: '생활영어', s: '생', max: 4, items: 2, target: 0.50, range: '8~9' },
    { k: 'grammar', n: '문법', s: '문', max: 6, items: 3, target: 1.00, range: '10~12' },
    { k: 'blank', n: '빈칸', s: '빈', max: 16, items: 8, target: 0.75, range: '13~20' },
    { k: 'logic', n: '논리', s: '논', max: 18, items: 6, target: 0.67, range: '21~26' },
    { k: 'reading', n: '독해', s: '독', max: 42, items: 14, target: 0.75, range: '27~40' }
  ];
  var AVG_PT = 100 / 40;    /* 문항 1개 평균 배점 = 2.5점 */

  /* ── 학습 앱 바로가기 ────────────────────────── */
  var BASE = 'https://ehd9324.github.io/transfer-master/';
  var APPS = {
    mem:  { url: BASE + 'memorization/',   name: '단어 외우기' },
    read: { url: BASE + 'reading-topics/', name: '독해 주제' },
    cau:  { url: BASE + 'cau/',            name: '중앙대 기출' },
    khu:  { url: BASE + 'khu/',            name: '경희대 기출' }
  };
  var SCHOOL = 'cau';

  var KIND = { warm: '워밍업', weak: '약점 집중', mock: '실전', review: '오답 대조', wrap: '정리', admin: '확인', exam: '시험일', move: '이동', brk: '휴식' };
  var KINDCLS = { warm: 'k-warm', weak: 'k-weak', mock: 'k-mock', review: 'k-review', wrap: '', admin: 'k-admin', exam: 'k-exam', move: 'k-move', brk: 'k-break' };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var PHASES = [
    { id: 1, a: '2026-12-09', b: '2026-12-17', sub: '원서 접수 · 논리·어휘 구멍 메우기' },
    { id: 2, a: '2026-12-18', b: '2026-12-26', sub: '60분 페이스 고정 · 타 대학 시험 병행' },
    { id: 3, a: '2026-12-27', b: '2027-01-02', sub: '독해 14문항 20분 · 3점 문항 확보' },
    { id: 4, a: '2027-01-03', b: '2027-01-09', sub: '60분 실전 반복 · 오답 총정리' },
    { id: 5, a: '2027-01-10', b: '2027-01-10', sub: '중앙대 10:00 필기 (동국 13:30)' }
  ];
  var EXAMS = {
    '2026-12-20': '국민', '2026-12-24': '건국', '2026-12-25': '경희',
    '2027-01-02': '세종', '2027-01-05': '숭실', '2027-01-08': '인하', '2027-01-10': '중앙·동국'
  };
  var WEEK_GOAL = [
    { d: '2026-12-14', v: 48 }, { d: '2026-12-21', v: 56 },
    { d: '2026-12-28', v: 63 }, { d: '2027-01-04', v: 69 }, { d: '2027-01-09', v: 72 }
  ];

  /* ── 32일 플랜 ─────────────────────────────────
     k: warm 워밍업 / weak 약점 / mock 실전 / review 오답 / wrap 정리 / admin 확인 / exam 시험 / move 이동
     u: 그 스텝에서 풀 앱 (mem 단어 · read 독해 주제 · cau 중앙대 기출) — 없으면 k로 자동 지정 */
  var PLAN = {
    '2026-12-09': { f: '원서 접수부터 끝내기 — 12.10(목) 18:00 마감', s: [
      { k: 'admin', t: '중앙대 원서 접수 — 유웨이어플라이, 경영학부(경영) 학사 15명', m: 20, n: '접수는 12.8~12.10 18:00. 전형료 85,000원, 사진·학점·졸업예정일은 확인된 값 그대로 넣으면 돼요.' },
      { k: 'warm', t: '어휘 워밍업 — 1852 중 40개 회상', m: 20, n: '뜻이 바로 안 뜨는 것만 표시하고 넘어가요.' },
      { k: 'weak', t: '논리 이중 빈칸 12문항 — 빈칸마다 근거 문장 밑줄', m: 45, n: '두 빈칸은 한 문장에서 짝을 이뤄요. 대조·인과·예시 표지를 먼저 찾고 단어를 고르세요.' },
      { k: 'mock', t: '중앙 형식 60분 40문항 1회', m: 60, n: '60분 타이머로 14 / 24 / 20 / 2분. 13~26번이 34점, 27~40번이 42점이에요.' },
      { k: 'review', t: '틀린 문항 근거 1:1 대조 — 오답노트 3줄', m: 30, n: '답이 아니라 근거 문장을 적어요.' },
      { k: 'wrap', t: '유형별 점수에 오늘 회차 저장 + 내일 첫 스텝 확인', m: 10 }
    ] },
    '2026-12-10': { f: '접수 마감일 — 18:00 전에 결제까지 끝내기', s: [
      { k: 'admin', t: '원서 접수 최종 확인 — 결제 여부·수험번호·사진', m: 15, n: '오늘 18:00 마감. 결제까지 끝나야 접수가 완료돼요.' },
      { k: 'warm', t: '어휘 워밍업 — 어제 틀린 단어 20개 먼저', m: 15 },
      { k: 'weak', t: '단일 빈칸 13~20번 — 문장마다 대조 표지 표시', m: 40, n: 'although·rather than·far from이 방향을 정해요. 빈칸의 답은 표지 뒤에 있어요.' },
      { k: 'mock', t: '13~26번 14문항 24분 재현', m: 24, n: '[60분 타이머] ②구간만 떼어 풀어도 좋아요. 이 14문항이 34점입니다.' },
      { k: 'review', t: '빈칸 오답만 다시 — 근거 한 줄', m: 25 }
    ] },
    '2026-12-11': { f: '3점 문항 — 배점 큰 문항에 표시하며 넘기기', s: [
      { k: 'warm', t: '어휘 워밍업 — 다의어 30개', m: 20 },
      { k: 'weak', t: '장문 다중 빈칸 21~26번 6문항 집중', m: 45, n: '첫 칸보다 둘째·셋째 칸이 결정적이에요. 콜론·세미콜론 뒤 해설을 먼저 읽으세요.' },
      { k: 'mock', t: '60분 40문항 1회 — 3점·3.5점 문항에 동그라미', m: 60, n: '배점 큰 27·28번과 33~40번을 먼저 표시하고 지나가세요.' },
      { k: 'review', t: '오답 대조 + 3점 문항 맞힘 수 확인', m: 30 },
      { k: 'wrap', t: '오늘 회차 저장', m: 10 }
    ] },
    '2026-12-12': { f: '주말 1회차 — 60분 페이스 고정', s: [
      { k: 'warm', t: '어휘 워밍업 20분 + 시험 준비물 세팅', m: 20 },
      { k: 'mock', t: '중앙 2024 기출 60분 실전', m: 60, n: '실제 시험 시간과 같은 리듬으로. 도중에 멈추지 않아요.' },
      { k: 'review', t: '1회차 오답 근거 대조', m: 30 },
      { k: 'mock', t: '중앙 2025 기출 60분 실전', m: 60 },
      { k: 'review', t: '2회차 오답 대조 + 유형별 기록', m: 30 }
    ] },
    '2026-12-13': { f: '주말 2회차 — 독해 27~40번 시간 배분', s: [
      { k: 'warm', t: '어휘 워밍업 — 이번 주 틀린 단어 30개', m: 15 },
      { k: 'mock', t: '중앙 2026 기출 60분 실전', m: 60 },
      { k: 'weak', t: '독해 오답 재풀이 — 유형별로 몇 개씩 틀렸는지', m: 40, n: '삽입·부적절·주제·제목·불일치 중 어디서 무너지는지 먼저 세요.' },
      { k: 'review', t: '오답 근거 대조 — 3회차 통합', m: 35 },
      { k: 'wrap', t: '주간 점수 정리 + 다음 주 목표', m: 10 }
    ] },
    '2026-12-14': { f: '독해 14문항을 20분에 — 지시어·대조 접속사', s: [
      { k: 'warm', t: '어휘 워밍업 — 1852 중 40개', m: 20 },
      { k: 'weak', t: '독해 27~40번 14문항 20분 제한', m: 25, n: '먼저 발문을 읽고 지문에서 표시만 하고 넘어오는 방식으로.' },
      { k: 'weak', t: '삽입·부적절 문항만 6개 — 지시어 동그라미', m: 30, n: 'this·they·such가 무엇을 받는지 표시하면 삽입 위치가 거의 정해져요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조 — 시간 초과한 지문 표시', m: 30 }
    ] },
    '2026-12-15': { f: '생활영어 2문항 — 관용구 극성만 잡기', s: [
      { k: 'warm', t: '어휘 워밍업 — 혼동어 20쌍', m: 15 },
      { k: 'weak', t: '생활영어 8~9번 유형 — 관용구 30쌍 극성 표시', m: 30, n: 'B의 반응이 A의 관용구와 같은 극성인지만 확인하면 풀려요. 2문항 4점이지만 버리면 70점이 멀어집니다.' },
      { k: 'mock', t: '1~12번 12문항 14분 재현', m: 14, n: '[60분 타이머] ①구간. 24점을 14분에 확보하는 연습.' },
      { k: 'weak', t: '문법 밑줄 5개 판별 — 수일치·병렬·분사·관계사·전치사', m: 40, n: '2027 개편은 밑줄이 5개예요. 판별 축을 하나 늘려서 봐야 합니다.' },
      { k: 'review', t: '오답 대조', m: 25 }
    ] },
    '2026-12-16': { f: '1단계 중간 점검 — 같은 유형에서 또 틀리는지', s: [
      { k: 'warm', t: '어휘 워밍업 — 1주차 오답 단어 40개', m: 20 },
      { k: 'weak', t: '1주차 오답 30문항 재풀이', m: 45, n: '새 문제보다 같은 유형의 반복 실수를 확인하는 게 먼저예요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조 + 유형별 점수 기록', m: 30 }
    ] },
    '2026-12-17': { f: '배경지식 — 경제·언어학 지문 주제 훑기', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '배경지식 주제 8개 — 경제·언어학·사회학 지문 구조 익히기', m: 40, n: '지문이 낯설면 속도가 무너져요. 주제별로 자주 나오는 논리 전개를 미리 봐 두세요.', u: 'read' },
      { k: 'mock', t: '60분 40문항 1회 (독해 27~40번 시간 기록)', m: 60 },
      { k: 'review', t: '오답 대조 — 독해 구간에 몇 분 썼는지', m: 30 },
      { k: 'wrap', t: '오늘 회차 저장', m: 10 }
    ] },
    '2026-12-18': { f: '60분 페이스 고정 — 14/24/20/2 지키기', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '구간 강제 종료 연습 — 14분에 ①구간 끝내기', m: 30, n: '남은 문항이 있어도 넘기는 연습이 핵심이에요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '구간별 소요 시간 기록 — 어디서 밀렸는지', m: 30 }
    ] },
    '2026-12-19': { f: '국민대 전날 — 무리하지 않기', s: [
      { k: 'warm', t: '어휘 워밍업 15분', m: 15 },
      { k: 'review', t: '지금까지 오답 20문항 다시 보기', m: 40 },
      { k: 'mock', t: '60분 1회 가볍게 (새벽까지 끌지 않기)', m: 60 },
      { k: 'wrap', t: '준비물·고사장 확인, 23:00 취침', m: 10 }
    ] },
    '2026-12-20': { f: '국민대 시험일 — 60분 리듬을 몸에 남기기', s: [
      { k: 'exam', t: '국민대 편입 시험 — 시험 자체가 실전 훈련', m: 120, n: '오늘은 점수보다 60분 리듬을 몸에 남기는 날.' },
      { k: 'review', t: '귀가 후 오답 3문항만 확인', m: 20 },
      { k: 'wrap', t: '점수 기록 · 일찍 자기', m: 10 }
    ] },
    '2026-12-21': { f: '국민대 오답 → 유형별 구멍', s: [
      { k: 'warm', t: '어휘 워밍업 — 1852 중 40개', m: 20 },
      { k: 'weak', t: '국민대 오답을 유형별로 분류 — 몇 개씩 틀렸는지', m: 35, n: '유형별 점수 탭에 그대로 넣으면 갭이 다시 계산돼요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2026-12-22': { f: '3점·3.5점 문항부터 — 배점 순서 바꾸기', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '배점 큰 문항 먼저 훑기 — 10분 연습', m: 20, n: '27·28번(3점)과 35~40번(3·3.5점)을 먼저 표시하는 습관.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조 + 유형별 기록', m: 30 }
    ] },
    '2026-12-23': { f: '건국 전날 — 오답만', s: [
      { k: 'warm', t: '어휘 워밍업 15분', m: 15 },
      { k: 'review', t: '건국 대비 오답 30문항', m: 45 },
      { k: 'weak', t: '문법 10문항 짧게', m: 20 },
      { k: 'wrap', t: '준비물·취침', m: 10 }
    ] },
    '2026-12-24': { f: '건국대 시험일', s: [
      { k: 'exam', t: '건국대 편입 시험', m: 120 },
      { k: 'review', t: '오답 3문항 확인', m: 20 },
      { k: 'wrap', t: '점수 기록 · 내일 경희 대비 준비물', m: 10 }
    ] },
    '2026-12-25': { f: '경희대 시험일 — 90분 리듬 따로 연습', s: [
      { k: 'exam', t: '경희대 필답 시험 — 10:00~11:30, 90분 40문항', m: 120, n: '중앙대보다 30분 긴 시험이에요. 어휘·빈칸 24분 안에 끊는 감각을 여기서 확인하세요.' },
      { k: 'review', t: '귀가 후 유형별 기록 — 독해 26문항에 몇 분 썼는지', m: 30 },
      { k: 'wrap', t: '2단계 마무리 · 내일은 2시간만', m: 10 }
    ] },
    '2026-12-26': { f: '경희 오답 → 중앙 독해로 옮기기', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '경희 독해 오답 6문항 — 중앙 27~40번과 비교', m: 40, n: '중앙 독해는 14문항 42점, 경희는 26문항 74.4점. 같은 지문 유형을 두 형식으로 봤어요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2026-12-27': { f: '중앙 장문 — 27~28번과 37~40번', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'mock', t: '중앙 고배점 구간 27~28 · 33~40번만 25분', m: 25, n: '3점·3.5점 문항 10개가 32점이에요. 여기서만 4개 틀리면 13점이 날아갑니다.' },
      { k: 'weak', t: '지문 구조 표 만들기 — 문단 기능·연결어', m: 40, n: '문단마다 역할(주장·근거·반론·예시)을 표에 적으면 주제 문제가 정리돼요.', u: 'read' },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2026-12-28': { f: '고난도 어휘 — GRE 상급 동의어 60개', s: [
      { k: 'warm', t: '어휘 40개 빠르게', m: 15 },
      { k: 'weak', t: '고난도 어휘 60개 — 뜻 3개 + 예문 1줄', m: 45, n: '중앙대 어휘는 정답 단어뿐 아니라 오답 선지까지 뜻을 알아야 소거가 돼요.', u: 'mem' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '어휘 오답만 다시', m: 20 }
    ] },
    '2026-12-29': { f: '접수·고사장 확인 — 남은 일정 정리', s: [
      { k: 'admin', t: '중앙대 고사장·수험생 유의사항 확인', m: 15, n: '09:00 입실. 이동 시간 역산해서 출발 시각을 정해 두세요.' },
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '장문 1지문 — 지시어·태도 문제 10문항', m: 30 },
      { k: 'review', t: '오답 20문항 다시', m: 25 }
    ] },
    '2026-12-30': { f: '마킹 2분 확보 — 40개 한 번에 옮기기', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '마킹 연습 — 2분에 40개 옮겨 쓰기', m: 15, n: '답안 옮기다 시간이 날아가는 걸 막는 연습이에요. 5지선다는 한 칸 밀리면 끝입니다.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2026-12-31': { f: '12월 마무리 — 유형별 추이 확인', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 35 },
      { k: 'wrap', t: '12월 정리 — 유형별 점수 탭에서 그래프 확인', m: 10 }
    ] },
    '2027-01-01': { f: '새해 첫날 — 가볍게 시작', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'review', t: '틀린 문제 50문항 목록 만들기', m: 35 },
      { k: 'weak', t: '어려운 단어 40개만', m: 25 }
    ] },
    '2027-01-02': { f: '세종대 시험일', s: [
      { k: 'exam', t: '세종대 편입 시험 — 오답 감점 있음', m: 120 },
      { k: 'review', t: '오답 3문항 확인', m: 20 },
      { k: 'wrap', t: '점수 기록', m: 10 }
    ] },
    '2027-01-03': { f: '중앙 최종 모의 — 60분에 40문항', s: [
      { k: 'warm', t: '어휘 워밍업 15분', m: 15 },
      { k: 'mock', t: '중앙 형식 60분 최종 모의', m: 60 },
      { k: 'review', t: '오답 전부 — 남은 건 여기까지', m: 45 }
    ] },
    '2027-01-04': { f: '독해 20분 벽 넘기 — 14문항 중 10문항', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '독해 14문항 20분 재현 × 2세트', m: 45, n: '14문항 중 10문항이면 30점. 4문항을 버려도 합격권이에요.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2027-01-05': { f: '숭실대 시험일 (오후 14:00)', s: [
      { k: 'exam', t: '숭실대 필답 시험 14:00~15:30 — 90분 50문항', m: 90 },
      { k: 'review', t: '귀가 후 오답 5문항만', m: 20 },
      { k: 'wrap', t: '점수 기록 · 내일은 중앙 독해만', m: 10 }
    ] },
    '2027-01-06': { f: '중앙 독해 마무리 — 27~40번만 반복', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '독해 27~40번 20분 × 2세트', m: 45 },
      { k: 'review', t: '오답 대조 — 지시어·대조 표지 확인', m: 30 },
      { k: 'wrap', t: '오늘 회차 저장', m: 10 }
    ] },
    '2027-01-07': { f: '빈칸·논리 14문항 — 34점 확보', s: [
      { k: 'warm', t: '어휘 워밍업 20분', m: 20 },
      { k: 'weak', t: '13~26번 14문항 24분 재현 × 2세트', m: 50, n: '여기서 24점만 나와도 70점이 보여요. 13~20번 단일 빈칸부터 안정화.' },
      { k: 'mock', t: '60분 40문항 1회', m: 60 },
      { k: 'review', t: '오답 대조', m: 30 }
    ] },
    '2027-01-08': { f: '인하대 시험일 (오후 15:00)', s: [
      { k: 'exam', t: '인하대 편입 시험 15:00 — 80분 40문항', m: 80 },
      { k: 'review', t: '귀가 후 오답 3문항 확인', m: 20 },
      { k: 'wrap', t: '준비물 정리 · 내일은 중앙 최종 점검', m: 10 }
    ] },
    '2027-01-09': { f: '중앙 전날 — 새 문제는 풀지 않기', s: [
      { k: 'warm', t: '어휘 워밍업 15분', m: 15 },
      { k: 'review', t: '틀린 문제·어려운 단어 총정리 (2회독)', m: 60 },
      { k: 'mock', t: '30분 초경량 — 어휘 20문항만 감각 유지', m: 30 },
      { k: 'admin', t: '준비물: 신분증·수험표·필기구 / 이동 시간 확정', m: 15, n: '동국 13:30까지 같이 본다면 오전 시험 후 이동 시간을 미리 계산해 두세요.' },
      { k: 'wrap', t: '22:30 취침 — 09:00 입실이면 08:20 도착', m: 10 }
    ] },
    '2027-01-10': { f: 'D-DAY 중앙대 10:00~11:00', s: [
      { k: 'admin', t: '09:00까지 입실 — 08:20 도착 목표', m: 20 },
      { k: 'warm', t: '대기 중 어휘 40개만 (새 단어 금지)', m: 20 },
      { k: 'exam', t: '중앙대 영어 40문항 60분 — 어휘·생활·문법 14 / 빈칸·논리 24 / 독해 20 / 마킹 2', m: 60 },
      { k: 'wrap', t: '동국 13:30 시험은 이동 후 점심·휴식 먼저', m: 20 }
    ] }
  };

  /* ── 유틸 ─────────────────────────────────────── */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function d2i(s) { var p = String(s).split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function i2d(i) { var t = new Date(i * 86400000); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); }
  function todayKey() { var n = new Date(); return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate()); }
  function clamp(k) {
    var i = d2i(k);
    if (i < d2i(START)) return START;
    if (i > d2i(EXAM)) return EXAM;
    return k;
  }
  function dow(k) { var p = k.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }
  function md(k) { var p = k.split('-'); return (+p[1]) + '.' + (+p[2]); }
  function ddayOf(k) { return d2i(EXAM) - d2i(k); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function hhmm(sec) { sec = Math.max(0, Math.round(sec)); return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60); }
  function dur(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + '시간 ' + (m ? m + '분' : '') : m + '분';
  }
  function num(x) { var v = parseFloat(x); return isFinite(v) ? v : 0; }
  function round1(x) { return Math.round(x * 10) / 10; }
  function typeOf(k) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].k === k) return TYPES[i]; return null; }

  /* 스텝에 붙는 학습 앱 */
  function appOf(st) {
    if (st.k === 'brk' || st.k === 'wrap' || st.k === 'admin' || st.k === 'exam' || st.k === 'move') return null;
    var key = st.u;
    if (!key) key = st.k === 'warm' ? 'mem' : SCHOOL;
    return APPS[key] ? { key: key, url: APPS[key].url, name: APPS[key].name } : null;
  }

  /* ── 저장 ─────────────────────────────────────── */
  var LS = 'cauplan.v1';
  var state = { v: 1, checks: {}, records: [], sound: true, newtab: false, sel: '', brk: null, chart: 'total', edit: null };

  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.checks && typeof o.checks === 'object') state.checks = o.checks;
      if (Array.isArray(o.records)) state.records = o.records.filter(validRec);
      if (typeof o.sound === 'boolean') state.sound = o.sound;
      if (typeof o.newtab === 'boolean') state.newtab = o.newtab;
      if (typeof o.chart === 'string') state.chart = o.chart;
      if (typeof o.sel === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.sel)) state.sel = o.sel;
      if (o.brk && o.brk.endAt && o.brk.endAt > Date.now() - 1000) state.brk = o.brk;
    } catch (e) {}
  }
  function validRec(r) {
    return r && typeof r === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.parts && typeof r.parts === 'object';
  }
  function save() {
    try {
      localStorage.setItem(LS, JSON.stringify({
        v: 1, checks: state.checks, records: state.records,
        sound: state.sound, newtab: state.newtab, sel: state.sel,
        brk: state.brk, chart: state.chart
      }));
    } catch (e) {}
  }

  /* ── 테마 ─────────────────────────────────────── */
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('cauplan.theme', t); } catch (e) {}
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#101014' : '#F5F7FA');
  }
  $('themeBtn').addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  /* ── 소리 ─────────────────────────────────────── */
  var actx = null;
  function beep(kind) {
    if (!state.sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var t0 = actx.currentTime;
      var notes = kind === 'end' ? [660, 880, 660, 880] : kind === 'break' ? [520, 700] : [740, 980];
      notes.forEach(function (f, i) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        var t = t0 + i * 0.16;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        o.connect(g); g.connect(actx.destination);
        o.start(t); o.stop(t + 0.18);
      });
      if (navigator.vibrate) navigator.vibrate(kind === 'end' ? [60, 40, 60] : 40);
    } catch (e) {}
  }

  var toastT = 0;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ── 스텝 구성(휴식 스텝 자동 삽입) ──────────── */
  function stepsOf(k) {
    var p = PLAN[k];
    if (!p) return [];
    var out = [];
    for (var i = 0; i < p.s.length; i++) {
      var st = p.s[i];
      out.push({ k: st.k, t: st.t, m: st.m || 0, n: st.n || '', u: st.u || '' });
      var nx = p.s[i + 1];
      if ((st.k === 'weak' || st.k === 'mock') && nx && nx.k !== 'wrap' && nx.k !== 'admin' && nx.k !== 'move' && nx.k !== 'exam') {
        out.push({ k: 'brk', t: '🚬 담배·바람 쐬기 타임', m: st.k === 'mock' ? 10 : 5, n: '', u: '' });
      }
    }
    return out;
  }
  function phaseOf(k) {
    for (var i = 0; i < PHASES.length; i++) if (k >= PHASES[i].a && k <= PHASES[i].b) return PHASES[i];
    return PHASES[0];
  }
  function doneSet(k) {
    var a = state.checks[k];
    return Array.isArray(a) ? a : [];
  }
  function isDone(k, i) { return doneSet(k).indexOf(i) >= 0; }
  function curIndex(k) {
    var st = stepsOf(k);
    for (var i = 0; i < st.length; i++) if (!isDone(k, i)) return i;
    return -1;
  }

  /* ── 헤더 D-day ───────────────────────────────── */
  function renderHead() {
    var t = clamp(todayKey());
    var n = ddayOf(t);
    var b = $('dNum'), sub = $('dSub'), box = $('dday');
    if (d2i(todayKey()) > d2i(EXAM)) {
      b.textContent = '시험 종료'; sub.textContent = '수고했어요';
      box.classList.add('over');
      document.title = '중앙대 플랜';
    } else if (n === 0) {
      b.textContent = 'D-DAY'; sub.textContent = '중앙 10:00 필기';
      document.title = '중앙대 D-DAY 플랜';
    } else {
      b.textContent = 'D-' + n;
      sub.textContent = '1.10(일) 10:00 필기';
      box.classList.remove('over');
      document.title = '중앙대 D-' + n + ' 플랜';
    }
  }

  /* ── 오늘(선택일) 플랜 ────────────────────────── */
  function renderDay() {
    var k = state.sel;
    var p = PLAN[k];
    var st = stepsOf(k);
    var ph = phaseOf(k);
    var d = doneSet(k);
    var done = 0;
    for (var i = 0; i < st.length; i++) if (d.indexOf(i) >= 0) done++;

    $('dayPhase').textContent = ph.id === 5 ? 'D-DAY' : ph.id + '단계';
    var rel;
    if (k === todayKey()) rel = '오늘';
    else if (d2i(k) < d2i(todayKey())) rel = '지난 날';
    else rel = 'D-' + ddayOf(k);
    $('dayRel').textContent = rel;

    var pk = k.split('-');
    $('dayTitle').textContent = (+pk[1]) + '.' + (+pk[2]) + ' ' + DOW[dow(k)] + '요일';

    var focusEl = $('dayFocus');
    var totalMin = 0, studyN = 0;
    st.forEach(function (s) { totalMin += s.m; if (s.k !== 'brk') studyN++; });
    focusEl.textContent = p ? p.f : '이 날은 플랜이 비어 있어요';

    var brkCount = st.length - studyN;
    $('dayMeta').textContent = '공부 ' + studyN + '스텝 · 휴식 ' + brkCount + '회 · 총 ' + dur(totalMin);
    var wd = dow(k);
    $('dayAcademy').textContent = (wd >= 1 && wd <= 5) ? '17:00~22:00 학원' : '주말 · 학원 없음';

    var pct = st.length ? Math.round(done / st.length * 100) : 0;
    $('dayProgBar').style.width = pct + '%';
    $('dayProgText').textContent = done + ' / ' + st.length;
    $('dayProgPct').textContent = pct + '%';

    var cur = curIndex(k);
    var allDone = st.length > 0 && cur < 0;

    $('dayDone').hidden = !allDone;
    $('nowCard').hidden = allDone || !st.length;
    $('breakStrip').hidden = allDone || done === 0 || !st.length;
    if (allDone) {
      $('ddSub').textContent = st.length + '스텝 · ' + dur(totalMin) + ' · ' + md(k) + ' 완료';
    }

    var linkBox = $('nowLink');
    if (!allDone && st.length) {
      var s = st[cur];
      var kb = $('nowKind');
      kb.textContent = s.k === 'brk' ? '휴식' : (KIND[s.k] || '스텝');
      kb.className = 'kbadge ' + (KINDCLS[s.k] || '');
      $('nowMin').textContent = s.m ? s.m + '분' : '';
      $('nowIdx').textContent = (cur + 1) + ' / ' + st.length;
      var title = s.t;
      if (s.k === 'brk' && st[cur + 1]) title = '🚬 담배·바람 쐬기 타임 · ' + s.m + '분';
      $('nowTitle').textContent = title;

      var note = s.n || '';
      if (s.k === 'brk') {
        note = st[cur + 1] ? '돌아오면 ' + st[cur + 1].t + ' 이어서.' : '돌아오면 마무리.';
      } else if (s.k === 'weak' && state.records.length) {
        var w = weakest();
        if (w) note = (note ? note + ' ' : '') + '지금 최우선 약점은 ' + w.n + ' — 목표 ' + Math.round(w.target * 100) + '%까지 ' + w.need + '문항.';
      }
      $('nowNote').textContent = note;

      $('nextBtn').textContent = s.k === 'brk' ? '완료하고 다음 공부 →' : '완료하고 다음 스텝 →';
      $('stepTimerBtn').textContent = (s.k === 'brk' ? s.m + '분 카운트다운' : s.m + '분 타이머');
      $('stepTimerBtn').disabled = false;

      /* 그 스텝에서 바로 풀 앱 */
      var app = appOf(s);
      linkBox.innerHTML = app
        ? '<a class="btn go" href="' + app.url + '" target="_blank" rel="noopener">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-8.5 8.5M18 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19V8a1.5 1.5 0 0 1 1.5-1.5H10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          app.name + ' 열고 풀기</a>'
        : '';
      linkBox.hidden = !app;
    } else {
      linkBox.innerHTML = '';
      linkBox.hidden = true;
    }

    /* 스텝 목록 */
    var list = $('stepList');
    var html = '';
    for (var j = 0; j < st.length; j++) {
      var sj = st[j];
      var cls = 'srow';
      if (d.indexOf(j) >= 0) cls += ' done';
      if (j === cur) cls += ' current';
      var ap = appOf(sj);
      html += '<li><div class="' + cls + '">' +
        '<button class="srowbtn" data-i="' + j + '">' +
        '<span class="sidx">' + (sj.k === 'brk' ? '🚬' : (j + 1)) + '</span>' +
        '<span class="sbody"><span class="st">' + esc(sj.t) + '</span>' +
        '<span class="sm">' + esc((KIND[sj.k] || '스텝')) + (sj.m ? ' · ' + sj.m + '분' : '') + '</span></span>' +
        '<span class="schk"></span></button>' +
        (ap ? '<a class="slink" href="' + ap.url + '" target="_blank" rel="noopener" aria-label="' + esc(ap.name) + ' 열기" title="' + esc(ap.name) + ' 열기">풀기</a>' : '') +
        '</div></li>';
    }
    list.innerHTML = html;
    Array.prototype.forEach.call(list.querySelectorAll('.srowbtn'), function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-i');
        if (isDone(k, i)) undoStep(k, i); else doStep(k, i);
      });
    });

    renderPeek();
    renderRoadmap();
  }

  function renderPeek() {
    var r = latest();
    if (!r) {
      $('pkScore').textContent = '—';
      $('pkGap').textContent = '첫 회차를 기록해 보세요';
      return;
    }
    var sc = scoreOf(r);
    $('pkScore').textContent = round1(sc).toFixed(1) + '점';
    var gap = PASS - sc;
    $('pkGap').textContent = gap > 0 ? '통과선 70까지 ' + round1(gap).toFixed(1) + '점' : '통과선 위 (+' + Math.abs(round1(gap)).toFixed(1) + ')';
  }

  /* 스텝 체크/해제 */
  function doStep(k, i) {
    var a = doneSet(k).slice();
    if (a.indexOf(i) < 0) a.push(i);
    a.sort(function (x, y) { return x - y; });
    state.checks[k] = a;
    save();
    var st = stepsOf(k);
    var nextIsBreak = st[i + 1] && st[i + 1].k === 'brk';
    renderDay();
    var now = $('nowCard');
    if (!now.hidden) {
      now.classList.remove('pop');
      void now.offsetWidth;
      now.classList.add('pop');
    }
    if (curIndex(k) < 0) {
      beep('end');
      toast('오늘 ' + stepsOf(k).length + '스텝 완료 — 수고했어요');
    } else if (nextIsBreak) {
      toast('완료 · 잠깐 쉬는 스텝으로 넘어갔어요');
    }
  }
  function undoStep(k, i) {
    var a = doneSet(k).filter(function (x) { return x !== i; });
    state.checks[k] = a;
    save();
    renderDay();
  }

  $('nextBtn').addEventListener('click', function () {
    var k = state.sel, cur = curIndex(k);
    if (cur < 0) return;
    stopStepTimer();
    doStep(k, cur);
  });
  $('undoLast').addEventListener('click', function () {
    var k = state.sel, a = doneSet(k);
    if (!a.length) return;
    undoStep(k, Math.max.apply(null, a));
  });

  /* 날짜 이동 */
  $('prevDay').addEventListener('click', function () {
    state.sel = clamp(i2d(d2i(state.sel) - 1)); save(); stopStepTimer(); renderDay();
  });
  $('nextDay').addEventListener('click', function () {
    state.sel = clamp(i2d(d2i(state.sel) + 1)); save(); stopStepTimer(); renderDay();
  });
  $('todayBtn').addEventListener('click', function () {
    state.sel = clamp(todayKey()); save(); stopStepTimer(); renderDay();
  });
  $('pkAdd').addEventListener('click', function () {
    $('scores').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () { $('scLabel').focus(); }, 350);
  });

  /* ── 스텝 타이머 ─────────────────────────────── */
  var stp = { on: false, endAt: 0, total: 0, left: 0, idx: -1, running: false };
  function stopStepTimer() {
    stp = { on: false, endAt: 0, total: 0, left: 0, idx: -1, running: false };
    $('stepTimerWrap').hidden = true;
    $('stepBar').style.width = '0%';
    $('stepClock').textContent = '00:00';
    var cur = curIndex(state.sel);
    if (cur >= 0) {
      var s = stepsOf(state.sel)[cur];
      $('stepTimerBtn').textContent = (s.k === 'brk' ? s.m + '분 카운트다운' : s.m + '분 타이머');
      $('stepTimerBtn').disabled = false;
    }
  }
  $('stepTimerBtn').addEventListener('click', function () {
    var k = state.sel, cur = curIndex(k);
    if (cur < 0) return;
    var s = stepsOf(k)[cur];
    if (s.k === 'brk') { startBreak(s.m); return; }
    if (stp.on && stp.idx === cur && stp.running) {
      stp.left = Math.max(0, Math.ceil((stp.endAt - Date.now()) / 1000));
      stp.running = false;
      $('stepTimerBtn').textContent = '계속';
      $('stepTimerLabel').textContent = '일시정지됨';
      return;
    }
    if (stp.on && stp.idx === cur && !stp.running) {
      stp.endAt = Date.now() + stp.left * 1000;
      stp.running = true;
      $('stepTimerBtn').textContent = '일시정지';
      $('stepTimerLabel').textContent = '진행 중';
      return;
    }
    var total = (s.m || 25) * 60;
    stp = { on: true, endAt: Date.now() + total * 1000, total: total, left: total, idx: cur, running: true };
    $('stepTimerWrap').hidden = false;
    $('stepBar').style.width = '0%';
    $('stepClock').textContent = hhmm(total);
    $('stepTimerBtn').textContent = '일시정지';
    $('stepTimerLabel').textContent = '진행 중 · ' + s.m + '분';
    beep('seg');
  });

  /* ── 쉬는 시간 ───────────────────────────────── */
  var brk = { endAt: 0, total: 0, done: false };
  function startBreak(min) {
    brk.total = min * 60;
    brk.endAt = Date.now() + brk.total * 1000;
    brk.done = false;
    state.brk = { endAt: brk.endAt, total: brk.total };
    save();
    openBreak();
    beep('seg');
  }
  function openBreak() {
    var ov = $('breakOverlay');
    ov.hidden = false;
    document.body.classList.add('hasbreak');
    $('browActive').hidden = false;
    $('browDone').hidden = true;
    $('breakTitle').textContent = '🚬 담배 타임 — 바람 쐬고 오기';
    var nxt = nextStudy();
    $('breakSub').textContent = nxt ? '돌아오면 ' + nxt + ' 이어서.' : '돌아오면 오늘 마무리.';
    paintBreak();
  }
  function closeBreak() {
    $('breakOverlay').hidden = true;
    document.body.classList.remove('hasbreak');
    state.brk = null; save();
  }
  function paintBreak() {
    var left = Math.max(0, Math.ceil((brk.endAt - Date.now()) / 1000));
    $('breakClock').textContent = hhmm(left);
    var frac = brk.total ? left / brk.total : 0;
    $('bringArc').setAttribute('stroke-dashoffset', String(326.7 * (1 - frac)));
    if (left <= 0 && !brk.done) {
      brk.done = true;
      beep('break');
      $('browActive').hidden = true;
      $('browDone').hidden = false;
      $('breakTitle').textContent = '쉬는 시간 끝';
      var nxt = nextStudy();
      $('breakSub').textContent = nxt ? '다음 스텝 · ' + nxt : '다음 스텝으로 이어가요.';
      if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
    }
  }
  function nextStudy() {
    var k = state.sel, cur = curIndex(k);
    if (cur < 0) return '';
    var st = stepsOf(k);
    for (var i = cur; i < st.length; i++) if (st[i].k !== 'brk') return st[i].t;
    return '';
  }
  $('brk5').addEventListener('click', function () { startBreak(5); });
  $('brk10').addEventListener('click', function () { startBreak(10); });
  $('brk5b').addEventListener('click', function () { startBreak(5); });
  $('brk10b').addEventListener('click', function () { startBreak(10); });
  $('breakStop').addEventListener('click', function () { closeBreak(); });
  $('breakMore').addEventListener('click', function () {
    brk.endAt += 300 * 1000;
    brk.total += 300;
    state.brk = { endAt: brk.endAt, total: brk.total }; save();
    paintBreak();
  });
  $('breakGo').addEventListener('click', function () {
    closeBreak();
    var k = state.sel, cur = curIndex(k);
    var st = stepsOf(k);
    if (cur >= 0 && st[cur] && st[cur].k === 'brk') { doStep(k, cur); }
    else {
      $('today').scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('이어서 시작해요');
    }
  });

  /* ── 60분 타이머 ─────────────────────────────── */
  var T = { total: 3600, left: 3600, on: false, running: false, endAt: 0, seg: -1, done: false };
  function paintTimer() {
    $('mainClock').textContent = hhmm(T.left);
    $('mainClock').className = 'clock' + (T.left <= 0 ? ' done' : T.left <= 120 ? ' warn' : '');
    var elapsed = T.total - T.left;
    var seg = 0;
    for (var i = 0; i < SEGS.length; i++) if (elapsed >= SEGS[i].from) seg = i;
    if (T.left <= 0) seg = SEGS.length - 1;
    var nodes = $('segBar').children;
    for (var j = 0; j < nodes.length; j++) {
      var s = SEGS[j], el = nodes[j], fill = el.querySelector('i');
      var span = s.to - s.from;
      var p = (elapsed - s.from) / span;
      p = Math.max(0, Math.min(1, p));
      fill.style.width = (p * 100) + '%';
      el.classList.toggle('active', j === seg && T.left > 0);
      el.classList.toggle('past', p >= 1);
    }
    var s2 = SEGS[seg];
    $('segNow').textContent = s2.name + ' · ' + s2.min + '분 구간';
    if (seg !== T.seg && T.on) {
      var prev = T.seg;
      T.seg = seg;
      if (prev >= 0 && T.left > 0) {
        beep('seg');
        toast('구간 전환 — ' + s2.name + ' (' + s2.min + '분)');
      }
    } else {
      T.seg = seg;
    }
    $('mainStart').textContent = T.running ? '진행 중' : (T.left < T.total ? '계속' : '시작');
    $('mainStart').disabled = T.running || T.left <= 0;
    $('mainPause').disabled = !T.running;
  }
  $('mainStart').addEventListener('click', function () {
    if (T.left <= 0) return;
    T.endAt = Date.now() + T.left * 1000;
    T.on = true; T.running = true;
    beep('seg');
    paintTimer();
  });
  $('mainPause').addEventListener('click', function () {
    T.left = Math.max(0, Math.ceil((T.endAt - Date.now()) / 1000));
    T.running = false;
    paintTimer();
  });
  $('mainReset').addEventListener('click', function () {
    T = { total: 3600, left: 3600, on: false, running: false, endAt: 0, seg: -1, done: false };
    paintTimer();
  });
  $('sndBtn').addEventListener('click', function () {
    state.sound = !state.sound; save();
    $('sndBtn').classList.toggle('off', !state.sound);
    $('sndBtn').setAttribute('aria-pressed', String(state.sound));
    $('sndLabel').textContent = state.sound ? '소리 켜짐' : '소리 꺼짐';
    if (state.sound) beep('seg');
  });

  /* ── 점수 계산 (배점 기반) ───────────────────── */
  function partsOf(r) { return r && r.parts ? r.parts : {}; }
  function earnedOf(r, ty) {
    var v = num(partsOf(r)[ty.k]);
    return Math.max(0, Math.min(ty.max, v));
  }
  function scoreOf(r) {
    var s = 0;
    TYPES.forEach(function (ty) { s += earnedOf(r, ty); });
    return s;
  }
  function pctOf(r, k) {
    var ty = typeOf(k);
    if (!ty) return null;
    if (partsOf(r)[k] == null) return null;
    return earnedOf(r, ty) / ty.max * 100;
  }
  function latest() {
    if (!state.records.length) return null;
    var arr = state.records.slice().sort(function (a, b) {
      if (a.date === b.date) return (a.id || '') < (b.id || '') ? 1 : -1;
      return a.date < b.date ? 1 : -1;
    });
    return arr[0];
  }
  /* 통과선까지 남은 점수 → 유형별 우선순위 */
  function gapInfo(r) {
    if (!r) return null;
    var sc = scoreOf(r);
    var list = [];
    TYPES.forEach(function (ty) {
      var c = earnedOf(r, ty);
      var targetPts = ty.max * ty.target;
      var deficit = Math.max(0, targetPts - c);
      list.push({
        k: ty.k, n: ty.n, s: ty.s, max: ty.max, items: ty.items, target: ty.target,
        earned: c, pct: c / ty.max * 100, targetPts: targetPts, deficit: deficit,
        need: Math.ceil(deficit / (ty.max / ty.items) - 1e-9)
      });
    });
    list.sort(function (a, b) { return b.deficit - a.deficit; });
    return { score: sc, needPts: Math.max(0, PASS - sc), items: Math.ceil(Math.max(0, PASS - sc) / AVG_PT - 1e-9), types: list };
  }
  function weakest() {
    var r = latest();
    if (!r) return null;
    var g = gapInfo(r);
    if (!g) return null;
    for (var i = 0; i < g.types.length; i++) if (g.types[i].deficit > 0) return g.types[i];
    return null;
  }

  /* ── 점수 폼 ─────────────────────────────────── */
  function readForm() {
    var parts = {}, any = false;
    TYPES.forEach(function (ty) {
      var row = document.querySelector('.trow[data-k="' + ty.k + '"]');
      var inp = row.querySelector('.tc');
      var v = Math.max(0, Math.min(ty.max, num(inp.value)));
      v = Math.round(v * 10) / 10;
      if (num(inp.value) > ty.max) inp.value = ty.max;
      if (v > 0) any = true;
      parts[ty.k] = v;
    });
    return { ok: any, parts: parts };
  }
  function livePaint() {
    var f = readForm();
    var s = 0;
    TYPES.forEach(function (ty) { s += f.parts[ty.k]; });
    $('liveScore').textContent = s.toFixed(1);
    $('liveItems').textContent = s + ' / 100점';
    TYPES.forEach(function (ty) {
      var row = document.querySelector('.trow[data-k="' + ty.k + '"]');
      var p = f.parts[ty.k];
      row.querySelector('.tpct').textContent = Math.round(p / ty.max * 100) + '%';
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.trow input'), function (inp) {
    inp.addEventListener('input', livePaint);
    inp.addEventListener('focus', function () { inp.select(); });
  });
  $('scSave').addEventListener('click', function () {
    var f = readForm();
    if (!f.ok) { toast('점수를 하나 이상 입력해 주세요'); return; }
    var date = $('scDate').value || todayKey();
    var label = ($('scLabel').value || '').trim();
    if (state.edit) {
      var r = state.records.filter(function (x) { return x.id === state.edit; })[0];
      if (r) { r.date = date; r.label = label; r.parts = f.parts; }
      state.edit = null;
      $('scSave').textContent = '저장';
      $('scCancel').hidden = true;
    } else {
      state.records.push({ id: 'r' + Date.now(), date: date, label: label, parts: f.parts });
    }
    save();
    renderScores();
    renderDay();
    var sc = scoreOf(state.records[state.records.length - 1]);
    toast('기록 저장 — ' + round1(sc).toFixed(1) + '점');
  });
  var REF = { date: '2026-12-08', label: '2027 동형 (배점 환산)', parts: { vocab: 12, daily: 2, grammar: 6, blank: 10, logic: 9, reading: 15.5 } };
  $('scPre').addEventListener('click', function () {
    if (state.edit) { state.edit = null; $('scSave').textContent = '저장'; $('scCancel').hidden = true; }
    fillForm(REF);
    toast('최근 동형 값을 채웠어요 — 저장을 누르면 기록됩니다');
  });
  $('scCancel').addEventListener('click', function () {
    state.edit = null;
    $('scSave').textContent = '저장';
    $('scCancel').hidden = true;
    fillForm(null);
  });
  function fillForm(r) {
    if (!r) {
      $('scDate').value = todayKey();
      $('scLabel').value = '';
      TYPES.forEach(function (ty) {
        var row = document.querySelector('.trow[data-k="' + ty.k + '"]');
        row.querySelector('.tc').value = 0;
      });
    } else {
      $('scDate').value = r.date;
      $('scLabel').value = r.label || '';
      TYPES.forEach(function (ty) {
        var row = document.querySelector('.trow[data-k="' + ty.k + '"]');
        row.querySelector('.tc').value = earnedOf(r, ty);
      });
    }
    livePaint();
  }

  /* ── 갭 표시 ─────────────────────────────────── */
  function renderGap() {
    var r = latest();
    var head = $('gapHead'), head2 = $('gapHead2'), bars = $('gapBars'), hint = $('gapHint');
    if (!r) {
      head.textContent = '첫 회차를 저장하면 갭이 계산돼요';
      head2.textContent = '';
      bars.innerHTML = '';
      hint.innerHTML = '목표는 어휘 85% · 생활영어 50% · 문법 100% · 빈칸 75% · 논리 67% · 독해 75% — 합치면 <b>75.4점</b>이에요.';
      return;
    }
    var g = gapInfo(r);
    if (g.needPts > 0) {
      head.innerHTML = '통과선 70점까지 <b>' + round1(g.needPts).toFixed(1) + '점</b> · 약 <b>' + g.items + '문항</b> · 현재 ' + round1(g.score).toFixed(1) + '점';
    } else {
      head.innerHTML = '통과선 위 — 현재 <b>' + round1(g.score).toFixed(1) + '점</b> · 이 점수 유지가 목표';
    }
    var to75 = Math.max(0, BAND[0] - g.score), to80 = Math.max(0, BAND[1] - g.score);
    head2.innerHTML = to75 > 0
      ? '합격권 75점까지 <b>' + round1(to75).toFixed(1) + '점</b>(' + Math.ceil(to75 / AVG_PT) + '문항) · 80점까지 ' + round1(to80).toFixed(1) + '점(' + Math.ceil(to80 / AVG_PT) + '문항)'
      : '합격권(75~80) 안에 들어왔어요';
    var bhtml = '';
    g.types.forEach(function (t) {
      bhtml += '<div class="gb" data-k="' + t.k + '">' +
        '<span class="gname">' + t.s + '</span>' +
        '<span class="gtrack"><i style="width:' + Math.min(100, t.pct) + '%"></i>' +
        '<span class="gmark" style="left:' + (t.target * 100) + '%"></span></span>' +
        '<span class="gval">' + round1(t.earned) + '/' + t.max + ' <em>' + Math.round(t.target * 100) + '%</em></span></div>';
    });
    bars.innerHTML = bhtml;
    var top = g.types.filter(function (t) { return t.deficit > 0; }).slice(0, 2);
    if (!top.length) {
      hint.innerHTML = '모든 유형이 목표선 위예요. 총점 70점 이상 유지가 목표입니다.';
    } else {
      var parts = top.map(function (t) { return '<b>' + t.n + ' +' + t.need + '문항</b>'; });
      hint.innerHTML = '지금 가장 점수 올리기 쉬운 구간은 ' + parts.join('과 ') + '이에요.' +
        (top[0].deficit >= 1 ? ' ' + top[0].n + '만 목표선까지 채우면 +' + round1(top[0].deficit).toFixed(1) + '점.' : '');
    }
  }

  /* ── 차트 ─────────────────────────────────────── */
  function valOf(r, mode) {
    if (mode === 'total') return scoreOf(r);
    return pctOf(r, mode);
  }
  function renderChart() {
    var mode = state.chart;
    var recs = state.records.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var pts = recs.filter(function (r) { return valOf(r, mode) != null; });

    Array.prototype.forEach.call($('chartTabs').children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-k') === mode);
    });

    var lo = d2i(START), hi = d2i(EXAM);
    if (pts.length) {
      lo = Math.min(lo, d2i(pts[0].date));
      hi = Math.max(hi, d2i(pts[pts.length - 1].date));
    }
    var span = Math.max(1, hi - lo);
    var xOf = function (d) { return (d2i(d) - lo) / span * 100; };
    var yOf = function (v) { return 100 - Math.max(0, Math.min(100, v)); };

    var ty = typeOf(mode);
    var target = mode === 'total' ? PASS : ty.target * 100;
    var bandEl = $('band');
    if (mode === 'total') {
      bandEl.style.display = '';
      bandEl.style.top = yOf(BAND[1]) + '%';
      bandEl.style.height = (BAND[1] - BAND[0]) + '%';
    } else {
      bandEl.style.display = 'none';
    }
    $('targetLine').style.top = yOf(target) + '%';
    $('targetLabel').textContent = mode === 'total' ? PASS : Math.round(target);
    $('lgTarget').innerHTML = '<i class="lg" style="background:var(--brand)"></i>' + (mode === 'total' ? '통과선 70점' : ty.n + ' 목표 ' + Math.round(target) + '%');

    var line = $('seriesLine'), area = $('areaPoly');
    if (pts.length) {
      var co = pts.map(function (r) { return xOf(r.date) + ',' + yOf(valOf(r, mode)); });
      line.setAttribute('points', co.join(' '));
      area.setAttribute('points', co.join(' ') + ' ' + xOf(pts[pts.length - 1].date) + ',100 ' + xOf(pts[0].date) + ',100');
      line.style.display = '';
      area.style.display = '';
    } else {
      line.setAttribute('points', '');
      area.setAttribute('points', '');
    }

    var goal = $('goalLine');
    if (mode === 'total') {
      $('lgGoal').style.display = '';
      var gp = [], prevX = Math.max(0, xOf(START));
      WEEK_GOAL.forEach(function (w) {
        var x = xOf(w.d);
        gp.push(prevX + ',' + yOf(w.v));
        gp.push(x + ',' + yOf(w.v));
        prevX = x;
      });
      gp.push(prevX + ',' + yOf(PASS));
      gp.push('100,' + yOf(PASS));
      goal.setAttribute('points', gp.join(' '));
      goal.style.display = '';
    } else {
      goal.setAttribute('points', '');
      goal.style.display = 'none';
      $('lgGoal').style.display = 'none';
    }

    var dh = '';
    pts.forEach(function (r, i) {
      var x = xOf(r.date), y = yOf(valOf(r, mode));
      var last = i === pts.length - 1;
      dh += '<i class="' + (last ? 'last' : '') + '" style="left:' + x + '%;top:' + y + '%" title="' + md(r.date) + ' · ' + round1(valOf(r, mode)) + '"></i>';
      if (last) {
        var tf = x > 82 ? 'translate(-96%, -150%)' : x < 12 ? 'translate(-4%, -150%)' : 'translate(-50%, -150%)';
        dh += '<span class="dlabel" style="left:' + x + '%;top:' + y + '%;transform:' + tf + '">' + round1(valOf(r, mode)) + '</span>';
      }
    });
    $('dots').innerHTML = dh;
    $('chartEmpty').hidden = pts.length > 0;
    var has = pts.length > 0;
    $('targetLine').style.display = has ? '' : 'none';
    if (!has) { bandEl.style.display = 'none'; goal.style.display = 'none'; line.style.display = 'none'; area.style.display = 'none'; }

    var ticks = 5, xh = '';
    for (var i = 0; i < ticks; i++) {
      var d = i2d(Math.round(lo + span * (i / (ticks - 1))));
      xh += '<span>' + md(d) + '</span>';
    }
    $('xaxis').innerHTML = xh;
  }
  Array.prototype.forEach.call($('chartTabs').children, function (b) {
    b.addEventListener('click', function () {
      state.chart = b.getAttribute('data-k');
      save();
      renderChart();
    });
  });

  /* ── 기록 목록 ───────────────────────────────── */
  function renderHist() {
    var list = $('hist');
    $('histCount').textContent = state.records.length ? state.records.length + '회' : '0회';
    if (!state.records.length) {
      list.innerHTML = '<li style="background:transparent;padding:6px 2px;font-size:12px;color:var(--text-3);font-weight:600">아직 회차가 없어요. 오늘 모의고사부터 넣어 보세요.</li>';
      return;
    }
    var arr = state.records.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var h = '';
    arr.forEach(function (r) {
      var sc = scoreOf(r);
      var bits = [];
      TYPES.forEach(function (ty) {
        if (partsOf(r)[ty.k] != null) bits.push(ty.s + ' ' + round1(earnedOf(r, ty)) + '/' + ty.max);
      });
      h += '<li data-id="' + r.id + '"><span class="hno">' +
        '<span class="hd">' + md(r.date) + ' <em>' + DOW[dow(r.date)] + '</em>' + (r.label ? ' · ' + esc(r.label) : '') + '</span>' +
        '<span class="hh">' + bits.join(' · ') + '</span></span>' +
        '<span class="hsc">' + round1(sc).toFixed(1) + '<small>점</small></span>' +
        '<span class="hbtns"><button class="hbtn edit" data-act="edit" aria-label="수정">✎</button>' +
        '<button class="hbtn del" data-act="del" aria-label="삭제">✕</button></span></li>';
    });
    list.innerHTML = h;
    Array.prototype.forEach.call(list.querySelectorAll('li'), function (li) {
      var id = li.getAttribute('data-id');
      var ed = li.querySelector('.edit'), dl = li.querySelector('.del');
      if (ed) ed.addEventListener('click', function () {
        var r = state.records.filter(function (x) { return x.id === id; })[0];
        if (!r) return;
        state.edit = id;
        fillForm(r);
        $('scSave').textContent = '수정 저장';
        $('scCancel').hidden = false;
        $('scores').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      if (dl) dl.addEventListener('click', function () {
        if (!window.confirm('이 회차 기록을 지울까요?')) return;
        state.records = state.records.filter(function (x) { return x.id !== id; });
        if (state.edit === id) { state.edit = null; $('scSave').textContent = '저장'; $('scCancel').hidden = true; fillForm(null); }
        save(); renderScores(); renderDay();
        toast('기록을 지웠어요');
      });
    });
  }

  function renderScores() {
    renderGap();
    renderChart();
    renderHist();
    renderPeek();
  }

  /* ── 로드맵 ───────────────────────────────────── */
  function renderRoadmap() {
    var box = $('phases');
    var html = '';
    var totalDone = 0, totalSteps = 0;
    PHASES.forEach(function (ph) {
      var days = [];
      for (var d = d2i(ph.a); d <= d2i(ph.b); d++) days.push(i2d(d));
      var phDone = 0, phAll = 0;
      days.forEach(function (k) {
        var st = stepsOf(k), dn = doneSet(k), c = 0;
        st.forEach(function (_, i) { if (dn.indexOf(i) >= 0) c++; });
        phAll += st.length;
        phDone += c;
      });
      totalDone += phDone; totalSteps += phAll;
      html += '<div class="phase"><div class="phead">' +
        '<span class="pnum">' + (ph.id === 5 ? 'D-DAY' : ph.id + '단계') + '</span>' +
        '<span class="psub">' + esc(ph.sub) + '</span>' +
        '<span class="pcount">' + phDone + '/' + phAll + '</span></div><div class="tiles">';
      days.forEach(function (k) {
        var st = stepsOf(k), dn = doneSet(k), c = 0;
        st.forEach(function (_, i) { if (dn.indexOf(i) >= 0) c++; });
        var cls = 'tile';
        if (st.length && c === st.length) cls += ' done';
        else if (c > 0) cls += ' part';
        if (k === todayKey()) cls += ' today';
        if (k === state.sel) cls += ' sel';
        if (EXAMS[k]) cls += ' exam';
        if (ph.id === 5) cls += ' dday';
        var p = k.split('-');
        var badge = '';
        if (EXAMS[k]) badge = '<span class="tbadge">' + EXAMS[k] + '</span>';
        html += '<button class="' + cls + '" data-d="' + k + '" title="' + md(k) + ' ' + DOW[dow(k)] + '">' +
          '<span>' + (+p[2]) + '</span><span class="tm">' + DOW[dow(k)] + '</span>' + badge + '</button>';
      });
      html += '</div></div>';
    });
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll('.tile'), function (b) {
      b.addEventListener('click', function () {
        state.sel = b.getAttribute('data-d');
        save(); stopStepTimer(); renderDay();
        $('today').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    $('roadProgress').textContent = totalSteps ? Math.round(totalDone / totalSteps * 100) + '%' : '0%';
  }

  /* ── 바로가기·백업 ───────────────────────────── */
  Array.prototype.forEach.call(document.querySelectorAll('a[data-ext]'), function (a) {
    a.setAttribute('target', state.newtab ? '_blank' : '_self');
  });
  $('newtab').checked = state.newtab;
  $('newtab').addEventListener('change', function () {
    state.newtab = $('newtab').checked; save();
    Array.prototype.forEach.call(document.querySelectorAll('a[data-ext]'), function (a) {
      a.setAttribute('target', state.newtab ? '_blank' : '_self');
    });
  });
  $('exportBtn').addEventListener('click', function () {
    var data = {
      app: 'cau-plan', v: 1, exportedAt: new Date().toISOString(),
      checks: state.checks, records: state.records, sound: state.sound, newtab: state.newtab
    };
    try {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '중앙대-플랜-' + todayKey() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
      toast('내보냈어요 — ' + state.records.length + '회 기록');
    } catch (e) { toast('내보내기에 실패했어요'); }
  });
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var o = JSON.parse(String(rd.result));
        if (!o || !o.records) throw new Error('bad');
        var recs = (o.records || []).filter(validRec);
        if (!recs.length && !o.checks) throw new Error('empty');
        if (!window.confirm('가져오면 지금 기록(' + state.records.length + '회)이 이 파일 내용으로 바뀝니다. 계속할까요?')) return;
        state.records = recs;
        if (o.checks && typeof o.checks === 'object') {
          Object.keys(o.checks).forEach(function (k) {
            if (Array.isArray(o.checks[k])) state.checks[k] = o.checks[k];
          });
        }
        save(); renderDay(); renderScores();
        toast('가져왔어요 — ' + recs.length + '회');
      } catch (err) { toast('가져올 수 없는 파일이에요'); }
    };
    rd.readAsText(f);
    e.target.value = '';
  });

  /* ── 틱 ───────────────────────────────────────── */
  function tick() {
    if (T.running) {
      T.left = Math.max(0, Math.ceil((T.endAt - Date.now()) / 1000));
      if (T.left <= 0) {
        T.running = false; T.done = true;
        paintTimer();
        beep('end');
        toast('60분 종료 — 마킹·검토까지 확인했나요?');
        return;
      }
      paintTimer();
    }
    if (stp.on && stp.running) {
      var l = Math.max(0, Math.ceil((stp.endAt - Date.now()) / 1000));
      stp.left = l;
      $('stepClock').textContent = hhmm(l);
      $('stepBar').style.width = (stp.total ? (1 - l / stp.total) * 100 : 0) + '%';
      if (l <= 0) {
        stp.running = false; stp.on = false;
        $('stepTimerBtn').textContent = '다시';
        $('stepTimerLabel').textContent = '끝';
        beep('end');
        toast('스텝 시간 종료 — 정리하고 완료를 누르면 넘어가요');
      }
    }
    if (!$('breakOverlay').hidden) paintBreak();
  }
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });

  Array.prototype.forEach.call($('tabs').children, function (a) {
    a.addEventListener('click', function () {
      Array.prototype.forEach.call($('tabs').children, function (x) { x.classList.remove('on'); });
      a.classList.add('on');
    });
  });

  /* ── 시작 ─────────────────────────────────────── */
  load();
  state.sel = (state.sel && d2i(state.sel) >= d2i(todayKey())) ? clamp(state.sel) : clamp(todayKey());
  fillForm(null);
  $('sndBtn').classList.toggle('off', !state.sound);
  $('sndLabel').textContent = state.sound ? '소리 켜짐' : '소리 꺼짐';
  renderHead();
  renderDay();
  renderScores();
  paintTimer();
  if (state.brk) {
    brk.total = state.brk.total || 300;
    brk.endAt = state.brk.endAt;
    brk.done = false;
    openBreak();
  }
})();
