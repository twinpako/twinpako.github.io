#!/usr/bin/env python3
"""앱 아이콘 만들기 — 보라(indigo→violet) 바탕에 펼친 책 한 권.

res/mipmap-<density>/ic_launcher.png   (기본 아이콘, 48dp)
res/mipmap-<density>/ic_launcher_bg.png (적응형 아이콘 배경, 108dp)
res/mipmap-<density>/ic_launcher_fg.png (적응형 아이콘 앞면 글리프, 108dp)
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RES = os.path.join(HERE, "res")

DENS = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}

TOP = (79, 70, 229)      # #4F46E5
BOTTOM = (124, 58, 237)  # #7C3AED
GLOW = (167, 139, 250)


def gradient(size, ss):
    w = size * ss
    img = Image.new("RGB", (w, w), TOP)
    d = ImageDraw.Draw(img)
    for y in range(w):
        t = y / max(1, w - 1)
        c = tuple(int(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    # 위쪽 모서리의 은은한 빛
    glow = Image.new("L", (w, w), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-w * 0.25, -w * 0.55, w * 0.85, w * 0.55], fill=70)
    img = Image.composite(Image.new("RGB", (w, w), GLOW), img, glow.point(lambda v: int(v * 0.55)))
    return img


def glyph(size, ss, scale=1.0):
    """투명 배경에 흰 책 한 권. scale 은 108dp 캔버스 안에서의 크기 비율."""
    w = size * ss
    img = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def P(x, y):
        # 0..1024 좌표 → 캔버스
        cx = w / 2.0
        k = w / 1024.0 * scale
        return (cx + (x - 512) * k, w / 2.0 + (y - 512) * k)

    white = (255, 255, 255, 255)
    shade = (226, 222, 255, 255)
    ink = (99, 91, 214, 255)

    # 왼쪽 페이지
    d.polygon([P(196, 372), P(498, 322), P(498, 742), P(196, 700)], fill=white)
    # 오른쪽 페이지
    d.polygon([P(828, 372), P(526, 322), P(526, 742), P(828, 700)], fill=white)
    # 책등 그림자
    d.polygon([P(498, 322), P(526, 322), P(526, 742), P(498, 742)], fill=shade)
    # 책등 선
    spine_w = max(1, int(w * 0.008))
    d.line([P(512, 330), P(512, 736)], fill=(203, 196, 255, 255), width=spine_w)

    # 페이지 위 글줄
    line_h = max(1, int(w * 0.016))
    for i, y in enumerate((428, 500, 572)):
        pad = 46 if i == 2 else 0
        d.rounded_rectangle([P(258, y), P(470 - pad, y + 26)], radius=int(w * 0.012), fill=ink)
        d.rounded_rectangle([P(554 + pad, y), P(766, y + 26)], radius=int(w * 0.012), fill=ink)
    # 아래쪽 굵은 선 (표제어 느낌)
    d.rounded_rectangle([P(258, 650), P(470, 684)], radius=int(w * 0.014), fill=(139, 131, 255, 255))
    d.rounded_rectangle([P(554, 650), P(766, 684)], radius=int(w * 0.014), fill=(139, 131, 255, 255))

    # 책갈피 리본
    d.polygon([P(690, 322), P(760, 322), P(760, 452), P(725, 414), P(690, 452)], fill=(250, 204, 21, 255))
    return img


def main():
    for dens, mult in DENS.items():
        out = os.path.join(RES, "mipmap-" + dens)
        os.makedirs(out, exist_ok=True)

        # 기본 아이콘 48dp
        legacy_px = int(48 * mult)
        ss = 4
        base = gradient(legacy_px, ss).convert("RGBA")
        base.alpha_composite(glyph(legacy_px, ss, 0.92))
        base.resize((legacy_px, legacy_px), Image.LANCZOS).save(os.path.join(out, "ic_launcher.png"))

        # 적응형 108dp
        ad = int(108 * mult)
        ss = 3
        gradient(ad, ss).resize((ad, ad), Image.LANCZOS).save(os.path.join(out, "ic_launcher_bg.png"))
        glyph(ad, ss, 0.85).resize((ad, ad), Image.LANCZOS).save(os.path.join(out, "ic_launcher_fg.png"))
        print("icon", dens, legacy_px, ad)


if __name__ == "__main__":
    main()
