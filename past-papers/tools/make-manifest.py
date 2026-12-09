#!/usr/bin/env python3
"""data/manifest.json 생성기.

data/<슬러그>/<연도>.json 파일이 실제로 있는 것만 모아 manifest를 만듦.
앱은 이 manifest만 보고 "준비 중" 여부를 판단하므로, 없는 연도를 fetch해서
콘솔에 404가 남지 않음.

사용법 (past-papers-app 폴더에서):
    python3 tools/make-manifest.py

추출 작업자가 새 JSON 파일을 추가/삭제할 때마다 다시 실행할 것.
배포 전 코디네이터가 한 번 더 실행해서 manifest가 실제 파일과 맞는지 확인할 것.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "data")


def main():
    manifest = {}
    if not os.path.isdir(DATA):
        print("data 폴더가 없습니다:", DATA)
        return 1
    for slug in sorted(os.listdir(DATA)):
        sdir = os.path.join(DATA, slug)
        if not os.path.isdir(sdir):
            continue
        years = []
        for name in sorted(os.listdir(sdir)):
            if not name.endswith(".json"):
                continue
            stem = name[:-5]
            if not stem.isdigit():
                continue
            path = os.path.join(sdir, name)
            try:
                with open(path, encoding="utf-8") as f:
                    json.load(f)
            except Exception as e:
                print(f"경고: {slug}/{name} — JSON이 잘못돼서 manifest에서 뺍니다: {e}")
                continue
            years.append(int(stem))
        if years:
            manifest[slug] = years
    out = os.path.join(DATA, "manifest.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1, sort_keys=True)
        f.write("\n")
    total = sum(len(v) for v in manifest.values())
    print(f"manifest 작성: {out} — {len(manifest)}개 학교, {total}개 시험")
    for slug in sorted(manifest):
        print(f"  {slug}: {manifest[slug]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
