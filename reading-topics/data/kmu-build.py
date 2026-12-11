#!/usr/bin/env python3
"""국민대 소재(분야별 배경지식) 데이터 검증 + kmu.js 생성

소재 하나 = 7블록
  1 def      한 줄 정의 (한국어, 2문장 이내)
  2 concept  한국어 개념 설명 (5~8문장)
  3 vs       A vs B 대립 구도 표 (2~3행)
  4 vocab    핵심 어휘 10~14개 (영단어·품사·쉬운 한국어 뜻·어감·예문)
  5 sent     영어 원문 예상 문장 3~5개 + 한국어 대역
  6 trap     출제 포인트·함정 2~3줄
  7 sum      한국어 1분 요약 3~4문장
  + freq     출제 빈도 태그 (높음/보통)
"""
import json, re, sys, glob, os

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, 'kmu-src')

FIELDS = [
    ('psy',    '심리·인지',    3),
    ('econ',   '행동경제·경제', 3),
    ('social', '사회심리·실험', 2),
    ('med',    '의약·질병',    4),
    ('space',  '우주·천문',    3),
    ('sci',    '과학·과학철학', 2),
    ('lang',   '언어·언어학',  2),
    ('pol',    '정치·시사',    3),
    ('tech',   '기술·환경',    2),
    ('hist',   '역사·문화',    2),
    ('philo',  '철학·윤리',    4),
]
FIELDS = [{'id': a, 'name': b, 'n': c} for a, b, c in FIELDS]

HANGUL = re.compile(r'[\uac00-\ud7a3]')
CJK = re.compile(r'[\u4e00-\u9fff\u3040-\u30ff]')
ENWORD = re.compile(r"^[A-Za-z][A-Za-z'\-]*(?: [A-Za-z][A-Za-z'\-]*){0,2}$")

errors, warns = [], []


def need(cond, msg):
    if not cond:
        errors.append(msg)


def squeeze(s):
    return re.sub(r'\s+', '', str(s or '')).lower()


def load():
    topics = []
    for f in sorted(glob.glob(os.path.join(SRC, '*.json'))):
        with open(f, encoding='utf-8') as fp:
            d = json.load(fp)
        topics += d['topics']
    topics.sort(key=lambda t: t['id'])
    return topics


def ko_sentences(x):
    if isinstance(x, list):
        return [s.strip() for s in x if str(s).strip()]
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+', str(x)) if s.strip()]


def main():
    topics = load()
    need(len(topics) == 30, '소재 수 %d (30이어야 함)' % len(topics))
    ids = [t['id'] for t in topics]
    need(ids == list(range(1, 31)), 'id 연속 아님: %s' % ids)

    fids = [f['id'] for f in FIELDS]
    for f in FIELDS:
        c = sum(1 for t in topics if t.get('f') == f['id'])
        need(c == f['n'], '%s(%s) 소재 %d개 ( %d개여야 함)' % (f['name'], f['id'], c, f['n']))

    all_w = {}
    all_ko = {}
    all_sent = {}
    total_vocab = 0
    total_sent = 0

    def walk(node, path):
        if isinstance(node, str):
            if CJK.search(node):
                errors.append('%s: 한자/가나 혼입 (%s)' % (path, node[:40]))
        elif isinstance(node, list):
            for i, v in enumerate(node):
                walk(v, '%s[%d]' % (path, i))
        elif isinstance(node, dict):
            for k, v in node.items():
                walk(v, path + '.' + k)

    for t in topics:
        w = 'K%02d' % t['id']
        walk(t, w)
        need(t.get('f') in fids, '%s: 분야 id 오류 %s' % (w, t.get('f')))
        for k in ('ko', 'en', 'freq', 'def'):
            need(isinstance(t.get(k), str) and t[k].strip(), '%s: %s 없음' % (w, k))
        need(t.get('freq') in ('높음', '보통'), '%s: freq %s (높음/보통)' % (w, t.get('freq')))
        need(not HANGUL.search(t.get('en', '')), '%s: en에 한글' % w)
        need(not CJK.search(t.get('def', '')), '%s: def에 한자/가나' % w)
        dline = ko_sentences(t['def'])
        need(1 <= len(dline) <= 2, '%s: 한 줄 정의가 %d문장 (1~2)' % (w, len(dline)))
        need(len(t['def']) <= 130, '%s: 한 줄 정의 %d자 (130자 이내)' % (w, len(t['def'])))

        # 2 한국어 개념 설명
        cpts = ko_sentences(t.get('concept'))
        need(5 <= len(cpts) <= 8, '%s: 개념 설명 %d문장 (5~8)' % (w, len(cpts)))
        need(len(' '.join(cpts)) >= 260, '%s: 개념 설명 %d자 (260자 이상)' % (w, len(' '.join(cpts))))
        for s in cpts:
            need(not CJK.search(s), '%s: 개념 설명에 한자/가나 %s' % (w, s[:20]))

        # 3 A vs B
        vs = t.get('vs') or {}
        need(vs.get('a') and vs.get('b'), '%s: vs 제목 없음' % w)
        rows = vs.get('rows') or []
        need(2 <= len(rows) <= 3, '%s: vs 행 %d개 (2~3)' % (w, len(rows)))
        for r in rows:
            need(r.get('k') and r.get('a') and r.get('b'), '%s: vs 행 내용 빈칸' % w)

        # 4 어휘
        voc = t.get('vocab') or []
        need(10 <= len(voc) <= 14, '%s: 어휘 %d개 (10~14)' % (w, len(voc)))
        seen_w = {}
        seen_ko = {}
        for v in voc:
            total_vocab += 1
            vw = v.get('w', '')
            need(ENWORD.match(vw or ''), '%s: 어휘 철자 %r' % (w, vw))
            need(not HANGUL.search(vw), '%s: 어휘에 한글 %s' % (w, vw))
            need(v.get('pos') and re.match(r'^(n|v|adj|adv)\.$', v['pos']), '%s: %s 품사 %r' % (w, vw, v.get('pos')))
            need(v.get('ko') and not CJK.search(v['ko']), '%s: %s 한국어 뜻 없음/한자' % (w, vw))
            need(v.get('nuance') and len(v['nuance']) >= 4, '%s: %s 어감 없음' % (w, vw))
            need(v.get('ex') and not HANGUL.search(v['ex']), '%s: %s 예문 없음/한글' % (w, vw))
            ex = (v.get('ex') or '').lower()
            stem = vw.lower().split()[0].rstrip('e')
            need(stem[:max(4, len(stem) - 2)] in ex, '%s: %s 예문에 단어 없음' % (w, vw))
            if v.get('syn'):
                need(not HANGUL.search(v['syn']), '%s: %s 동의어에 한글' % (w, vw))
            lw = vw.lower()
            need(lw not in seen_w, '%s: 어휘 중복 %s' % (w, vw))
            seen_w[lw] = 1
            need(lw not in all_w, '%s: 어휘가 K%s(%s)와 중복' % (w, all_w.get(lw), vw))
            all_w[lw] = w
            kk = squeeze(v['ko'])
            need(kk not in seen_ko, '%s: 뜻 중복 %s / %s' % (w, seen_ko.get(kk), v['ko']))
            seen_ko[kk] = v['ko']
            need(kk not in all_ko, '%s: 뜻이 K%s와 겹침 (%s)' % (w, all_ko.get(kk), v['ko']))
            all_ko[kk] = w

        # 5 영어 문장 + 대역
        sents = t.get('sent') or []
        need(3 <= len(sents) <= 5, '%s: 영어 문장 %d개 (3~5)' % (w, len(sents)))
        for s in sents:
            total_sent += 1
            en, ko = s.get('en', ''), s.get('ko', '')
            need(en and ko, '%s: 문장/대역 빈칸' % w)
            need(not HANGUL.search(en), '%s: 영어 문장에 한글' % w)
            need(not CJK.search(en), '%s: 영어 문장에 한자/가나' % w)
            need(HANGUL.search(ko), '%s: 대역이 한국어 아님' % w)
            need(len(en.split()) >= 6, '%s: 영어 문장 너무 짧음 (%s)' % (w, en[:30]))
            need(en.lower() not in all_sent, '%s: 영어 문장 중복' % w)
            all_sent[en.lower()] = w
            need(en.strip()[-1] in '.!?"', '%s: 영어 문장 부호 없음 (%s)' % (w, en[-20:]))

        # 6 함정
        traps = t.get('trap') or []
        need(2 <= len(traps) <= 3, '%s: 함정 %d개 (2~3)' % (w, len(traps)))
        for s in traps:
            need(len(str(s)) >= 25, '%s: 함정 문장 짧음 %s' % (w, str(s)[:20]))

        # 7 1분 요약
        summ = ko_sentences(t.get('sum'))
        need(3 <= len(summ) <= 4, '%s: 요약 %d문장 (3~4)' % (w, len(summ)))
        need(len(' '.join(summ)) >= 120, '%s: 요약 %d자 (120자 이상)' % (w, len(' '.join(summ))))

    # 분야별 빈도
    hi = sum(1 for t in topics if t['freq'] == '높음')
    print('=== 통계 ===')
    print('분야:', len(FIELDS), '| 소재:', len(topics), '| 어휘:', total_vocab, '| 영어문장:', total_sent)
    print('빈도 높음:', hi, '/ 보통:', len(topics) - hi)
    for f in FIELDS:
        print('  %-12s %d' % (f['name'], sum(1 for t in topics if t['f'] == f['id'])))
    print('소재별 어휘:', {t['id']: len(t['vocab']) for t in topics})
    if errors:
        print('\n!!! 오류 %d건' % len(errors))
        for e in errors:
            print(' -', e)
        sys.exit(1)
    print('\n검증 통과 — kmu.js 생성')

    out = ('/* 국민대 소재 — 분야별 배경지식 30 (자동 생성: kmu-build.py) */\n'
           'window.RT_KMU = ' + json.dumps({'fields': FIELDS, 'topics': topics}, ensure_ascii=False,
                                            separators=(',', ':')) + ';\n')
    with open(os.path.join(BASE, 'kmu.js'), 'w', encoding='utf-8') as fp:
        fp.write(out)
    print('kmu.js', len(out.encode('utf-8')), 'bytes')


main()
