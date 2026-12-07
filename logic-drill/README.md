# 논리 집중 드릴 (logic-drill)

편입영어 **단일 빈칸 · 이중 빈칸(다중 포함) · 문장 삽입 · 순서 맞추기** 전용 드릴.
이미 gh-pages에 배포되어 PDF 1:1 대조·검수를 마친 대학별 기출 앱에서 해당 유형만 그대로 추출했다.

- 라이브: https://ehd9324.github.io/transfer-master/logic-drill/
- 데이터: `data.js` (`window.LD_DATA`)

## 수록 문항 (2026-12-07 기준 498문항)

| 유형 | 문항 | 비고 |
|---|---|---|
| 단일 빈칸 | 366 | 단어·어구 빈칸, 문장 빈칸 포함 |
| 이중 빈칸 | 54 | 이 중 14문항은 3칸(다중) |
| 문장 삽입 | 59 | (A)~(E) 위치 |
| 순서 맞추기 | 19 | (A)~(D) 조각 |

학교별: 중앙 78 · 경희 120 · 세종 9 · 동국 47 · 인하 108 · 숭실 12 · 건국 124.

### 출처
`cau/`, `khu/`, `sejong/`, `dongguk/`, `inha/`, `ssu-prep`(숭실), `kku-prep`(건국) 앱의 `window.__DATA__`에서
`stem`/`instr`의 발문으로 유형을 판정해 추출했다. 지문·선지·정답·해설(`key`,`why`,`trap`,`trans`)은 원문 그대로이며
가공은 다음뿐이다.

- 위치 표기 정규화: `Ⓐ`·`( Ⓐ )`·`①`·`[A]`·`[1]` → `(A)` (표시 형식 통일)
- 순서 선지 정규화: `[B]-[C]-[A]` → `(B) → (C) → (A)`
- 각주 마크다운 기호(`**`) 제거

원본 앱에 `trans`(전체 해석)가 없는 131문항은 앱에서 "해석 미수록" 안내와 함께 핵심 단서·선지 소거만 보여 준다.
(경희 64 · 인하 33 · 중앙 13 · 건국 13 · 세종 8)

## 데이터 스키마 (`data.js`)

```js
window.LD_DATA = {
  meta: { schools, schoolNames, types, typeNames, counts, bySchool, built },
  items: [{
    id: "KHU-4-23",            // 학교-회차-문항
    school: "경희대", schoolEn: "KHU",
    type: "single|double|insert|order",
    exam, examName, examKind: "real|mock|drill", year, no, points,
    stem, instr,
    insertSentence,            // insert: 삽입할 문장
    text,                      // 지문(빈칸은 ______ 또는 (A))
    options: [...],            // 정규화된 선지
    pairs: [[..],[..]],        // double: 선지 분해(칸별 값)
    answer,                    // 1-based
    key, why: [...], trap, trans
  }]
}
```

## 화면

- **홈**: 유형·학교 필터, 세션 크기(10/20/전체), 누적 정답률, 오답 노트 진입, 진도 관리
- **드릴**: 방향 예측(+/−) → 선지 보기 → 채점 → 핵심 단서·선지 소거·함정·전체 해석
  - 연결어·지시어 표시(역접/인과/예시/지시어/시간), 단어 탭 형광펜
  - 이중 빈칸 `1칸 소거`: 칸(A/B/C)별 값으로 선지 제거
  - 문장 삽입: 정답 위치에 삽입 문장 미리보기
- **결과**: 점수 링, 유형별 정답률(틀린 유형만 다시 풀기), 오답 복습
- **오답 노트**: 유형 필터, 문항별 다시 풀기
- **진도 관리**: JSON 내보내기/불러오기, 유형별·전체 초기화 (localStorage `ld-progress`)

## 배포 시

`logic-drill/` 폴더만 수정한다. `vocab-new/`, `dankook/`, 루트 `sw.js`는 다른 작업이 쓰고 있다.
데이터를 바꾸면 `index.html`의 `data.js?v=N`, `sw.js`의 같은 경로·`CACHE` 버전을 함께 올린다(캐시된 옛 데이터가 남지 않게).
