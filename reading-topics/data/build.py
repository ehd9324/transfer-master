#!/usr/bin/env python3
"""reading-topics 데이터 검증 + bundle.js 생성"""
import json, re, sys, glob, os

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, 'src')

def load():
    topics = []
    for f in sorted(glob.glob(os.path.join(SRC, 't*.json'))):
        with open(f, encoding='utf-8') as fp:
            topics += json.load(fp)
    topics.sort(key=lambda t: t['id'])
    with open(os.path.join(SRC, 'conn.json'), encoding='utf-8') as fp:
        conn = json.load(fp)
    return topics, conn

HANGUL = re.compile(r'[\uac00-\ud7a3]')
CJK = re.compile(r'[\u4e00-\u9fff\u3040-\u30ff]')
TAGS = re.compile(r'<[^>]+>')

def words(s):
    s = TAGS.sub(' ', s)
    return re.findall(r"[A-Za-z][A-Za-z'\-]*", s)

errors, warns = [], []

def need(cond, msg):
    if not cond:
        errors.append(msg)

def check_q(q, where, stem=True, ko_choices=False):
    if stem:
        need(isinstance(q.get('q'), str) and len(q['q']) > 5, f'{where}: 문제 지문 없음')
    need(isinstance(q.get('type'), str) and q['type'], f'{where}: type 없음')
    groups = q.get('blanks') or [{'choices': q.get('choices'), 'answer': q.get('answer'), 'label': ''}]
    need(len(groups) <= 2, f'{where}: 빈칸이 3개 이상')
    for gi, g in enumerate(groups):
        ch = g.get('choices')
        need(isinstance(ch, list) and len(ch) == 5, f'{where}[{gi}]: 선지 5개 아님({len(ch) if isinstance(ch,list) else "?"})')
        need(isinstance(g.get('answer'), int) and 0 <= g['answer'] < (len(ch) if isinstance(ch, list) else 0),
             f'{where}[{gi}]: 정답 인덱스 오류')
        for c in ch or []:
            if not ko_choices:
                need(not HANGUL.search(c), f'{where}[{gi}]: 선지에 한글({c[:20]})')
            need(len(c.strip()) > 1, f'{where}[{gi}]: 빈 선지')
    need(isinstance(q.get('ko'), str) and len(q['ko']) > 20, f'{where}: 해석 없음')
    need(isinstance(q.get('logic'), str) and len(q['logic']) > 20, f'{where}: 논리 근거 없음')
    w = q.get('wrong') or []
    need(isinstance(w, list) and len(w) >= 4, f'{where}: 오답 소거 4개 미만')
    for s in [q.get('ko',''), q.get('logic','')] + w:
        need(not re.search(r'</?(b|clue|rev|span|em|i)>', s), f'{where}: 해설에 HTML 태그({s[:30]})')
        need(not CJK.search(s), f'{where}: 해설에 한자/가나({CJK.search(s).group() if CJK.search(s) else ""})')
        need(not HANGUL.search(s) or True, '')
    # 정답 분포 기록
    for g in groups:
        if isinstance(g.get('answer'), int):
            dist[g['answer']] = dist.get(g['answer'], 0) + 1

dist = {}

def main():
    topics, conn = load()
    need(len(topics) == 26, f'주제 수 {len(topics)} (26이어야 함)')
    ids = [t['id'] for t in topics]
    need(ids == list(range(1, 27)), f'id 연속 아님: {ids}')

    cats = {'behavior', 'philo', 'society', 'ai', 'conn'}
    total_logic = total_reading = 0
    for t in topics:
        w = f"T{t['id']}"
        need(t.get('cat') in cats, f'{w}: cat 오류 {t.get("cat")}')
        for k in ('ko', 'en', 'field', 'hook'):
            need(isinstance(t.get(k), str) and t[k].strip(), f'{w}: {k} 없음')
        bg = t.get('bg') or {}
        need(len(bg.get('lead', '')) > 60, f'{w}: bg.lead 짧음')
        need(len(bg.get('points') or []) >= 3, f'{w}: bg.points 3개 미만')
        vs = bg.get('vs') or {}
        need(vs.get('titleA') and vs.get('titleB'), f'{w}: vs 제목 없음')
        need(len(vs.get('rows') or []) >= 3, f'{w}: vs rows 3개 미만')
        need(bg.get('news') and len(bg['news']) > 30, f'{w}: news 없음')
        need(bg.get('exam') and len(bg['exam']) > 30, f'{w}: exam 없음')

        voc = t.get('vocab') or []
        need(len(voc) >= 8, f'{w}: 어휘 {len(voc)}개 (8개 이상 필요)')
        ws = [v['w'].lower() for v in voc]
        need(len(ws) == len(set(ws)), f'{w}: 어휘 중복 {[x for x in ws if ws.count(x)>1]}')
        for v in voc:
            for k in ('w', 'pos', 'ko', 'ex'):
                need(isinstance(v.get(k), str) and v[k].strip(), f"{w}: 어휘 '{v.get('w')}' {k} 없음")
            need(v.get('syn') or v.get('ant'), f"{w}: 어휘 '{v['w']}' 동의/반의어 없음")
            need(not HANGUL.search(v['w']), f"{w}: 어휘에 한글 {v['w']}")

        lg = t.get('logic') or []
        need(len(lg) >= 1, f'{w}: 논리 문제 없음')
        for i, q in enumerate(lg):
            total_logic += 1
            wp = f'{w}:L{i+1}'
            need(q.get('passage') and len(words(q['passage'])) >= 25, f'{wp}: 논리 지문 짧음')
            markers = re.findall(r'\{\{([A-Za-z0-9]+)\}\}', q.get('passage', ''))
            labels = [g.get('label', '').strip('() ') for g in (q.get('blanks') or [])]
            if labels:
                need(sorted(markers) == sorted(labels), f'{wp}: 빈칸 표기 불일치 {markers} vs {labels}')
            need(len(markers) >= 1, f'{wp}: 빈칸 없음')
            check_q(q, wp, stem=False)

        r = t.get('reading') or {}
        need(r.get('title'), f'{w}: 지문 제목 없음')
        text = r.get('text', '')
        nrev = len(re.findall(r'<rev>.+?</rev>', text, re.S))
        need(nrev == 1, f'{w}: <rev> 개수 {nrev} (1이어야 함)')
        wc = len(words(text))
        need(180 <= wc <= 270, f'{w}: 지문 단어 수 {wc} (180~270 권장)')
        revm = re.search(r'<rev>(.+?)</rev>', text, re.S)
        if revm:
            rw = r.get('revWord', '')
            need(rw and rw.lower() in revm.group(1).lower(), f'{w}: revWord "{rw}"가 반전 문장에 없음')
        need(not HANGUL.search(TAGS.sub(' ', text)), f'{w}: 지문에 한글 혼입')
        need(len(r.get('ko', '')) > 150, f'{w}: 지문 해석 짧음')
        qs = r.get('questions') or []
        need(len(qs) == 2, f'{w}: 독해 문항 {len(qs)}개 (2개 필요)')
        for i, q in enumerate(qs):
            total_reading += 1
            check_q(q, f'{w}:R{i+1}')

    need(total_logic == 26, f'논리 문항 {total_logic}')
    need(total_reading == 52, f'독해 문항 {total_reading}')

    # conn
    for k in ('ko', 'en', 'intro'):
        need(conn.get(k), f'conn.{k} 없음')
    need(len(conn.get('steps') or []) == 3, 'conn.steps 3개 아님')
    need(len(conn.get('t27') or []) >= 4, 'conn.t27 부족')
    need(len(conn.get('t28') or []) >= 4, 'conn.t28 부족')
    for d in conn.get('drills') or []:
        check_q(d, 'conn.drill', ko_choices=True)

    print('=== 통계 ===')
    print('주제:', len(topics), '| 논리:', total_logic, '| 독해:', total_reading,
          '| 총:', total_logic + total_reading)
    print('어휘:', sum(len(t['vocab']) for t in topics))
    print('지문 단어수:', [len(words(t['reading']['text'])) for t in topics])
    print('정답 분포(선지 번호):', {k+1: v for k, v in sorted(dist.items())})
    if warns:
        print('\n--- 경고 ---')
        for x in warns: print('•', x)
    if errors:
        print('\n!!! 오류', len(errors), '건')
        for e in errors: print(' -', e)
        sys.exit(1)
    print('\n검증 통과 — bundle.js 생성')

    out = ('/* 편입 독해 주제 28 — 데이터 (자동 생성: build.py) */\n'
           'window.RT_TOPICS = ' + json.dumps(topics, ensure_ascii=False, separators=(',', ':')) + ';\n'
           'window.RT_CONN = ' + json.dumps(conn, ensure_ascii=False, separators=(',', ':')) + ';\n')
    with open(os.path.join(BASE, 'bundle.js'), 'w', encoding='utf-8') as fp:
        fp.write(out)
    print('bundle.js', len(out.encode('utf-8')), 'bytes')

main()
