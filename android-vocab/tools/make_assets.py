#!/usr/bin/env python3
"""APK assets 만들기 — work/vocab-studio 의 미니앱을 안드로이드 assets/ 로 복사하고
안드로이드 전용 조각(android-native.js, api-load.json)을 붙인다.

원본(work/vocab-studio)은 건드리지 않는다. 복사본 index.html 끝에 어댑터 스크립트를
붙이고, 화면에 보이는 'MP3 음성' 문구만 '기기 음성'으로 바꾼다.
"""
import json
import os
import shutil
import sys

SRC = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "vocab-studio"))
HERE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(HERE, "assets")

DICTS = [
    {"key": "enko", "name": "금성뉴에이스 영한", "count": 80876},
    {"key": "koen", "name": "금성뉴에이스 한영", "count": 49757},
    {"key": "kozh", "name": "네이버 한중", "count": 42940},
    {"key": "enen", "name": "Collins 영영", "count": 33944},
    {"key": "jpkr", "name": "일한(jpKr)", "count": 35950},
    {"key": "enspa", "name": "영-스 (FreeDict+I2E)", "count": 23098},
    {"key": "spaen", "name": "스-영 (I2E)", "count": 17176},
]

PATCHES = [
    # 화면에 보이는 문구: 서버 MP3 가 아니라 기기 음성으로 재생한다
    ("지원됨 · MP3 음성", "지원됨 · 기기 음성"),
]

TAIL = '\n<script src="android-native.js"></script>\n'


def main() -> int:
    if not os.path.isdir(SRC):
        print("missing source:", SRC, file=sys.stderr)
        return 1
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    copied = 0
    for name in sorted(os.listdir(SRC)):
        if not (name.endswith(".js") or name.endswith(".html")):
            continue
        if name == "android-native.js":
            continue
        shutil.copy2(os.path.join(SRC, name), os.path.join(OUT, name))
        copied += 1

    idx = os.path.join(OUT, "index.html")
    with open(idx, encoding="utf-8") as f:
        html = f.read()
    for old, new in PATCHES:
        if old not in html:
            print("warning: patch target not found in index.html:", old, file=sys.stderr)
        html = html.replace(old, new)
    if "android-native.js" not in html:
        html = html.rstrip() + TAIL
    with open(idx, "w", encoding="utf-8") as f:
        f.write(html)

    shutil.copy2(os.path.join(HERE, "web", "android-native.js"), os.path.join(OUT, "android-native.js"))

    meta = {
        "ok": True,
        "offline": True,
        "langs": [],
        "dicts": DICTS,
        "dict_total": sum(d["count"] for d in DICTS),
    }
    with open(os.path.join(OUT, "api-load.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False)

    total = 0
    for name in sorted(os.listdir(OUT)):
        size = os.path.getsize(os.path.join(OUT, name))
        total += size
    print("assets: %d files, %.1f MB -> %s" % (len(os.listdir(OUT)), total / 1048576.0, OUT))
    if "android-native.js" not in html:
        print("error: adapter script tag missing", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
