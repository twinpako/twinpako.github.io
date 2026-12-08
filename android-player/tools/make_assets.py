#!/usr/bin/env python3
"""웹 플레이어(player/index.html)를 앱 자산(assets/index.html)으로 만듭니다.

웹 버전은 손대지 않고, 앱 사본에만 안드로이드 브릿지 블록을 끼워 넣습니다.
    python3 tools/make_assets.py
"""
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).resolve().parent
PROJ = HERE.parent
WEB = PROJ.parent / "player" / "index.html"
ASSETS = PROJ / "app" / "src" / "main" / "assets"
BRIDGE = HERE / "android-bridge.js"
MARKER = "/* 홈 화면에 추가(PWA) + 오프라인 캐시 */"

COPY = ["manifest.json", "icon-192.png", "icon-512.png", "favicon-32.png", "apple-touch-icon.png"]


def main() -> int:
    if not WEB.exists():
        print(f"웹 플레이어를 찾을 수 없습니다: {WEB}", file=sys.stderr)
        return 1
    html = WEB.read_text(encoding="utf-8")
    if html.count(MARKER) != 1:
        print("브릿지를 넣을 위치(마커)를 찾지 못했습니다. player/index.html 구조를 확인하세요.", file=sys.stderr)
        return 1
    bridge = BRIDGE.read_text(encoding="utf-8")
    html = html.replace(MARKER, bridge + "\n\n" + MARKER, 1)
    ASSETS.mkdir(parents=True, exist_ok=True)
    (ASSETS / "index.html").write_text(html, encoding="utf-8")
    for name in COPY:
        src = WEB.parent / name
        if src.exists():
            shutil.copy2(src, ASSETS / name)
    print(f"assets/index.html = {len(html):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
