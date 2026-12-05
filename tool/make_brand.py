#!/usr/bin/env python3
"""ALEN logo: an open ring around a coral dot, on plum — "we are here" (አለን): people gathered around her,
with a gap at the bottom so help can reach her. Deliberately minimal and discreet: to someone glancing at her
phone it does not read as a "safety app". (Earlier version: a map pin with a heart — see git history.)

One geometry, every size. Run from the repo root:   python3 tool/make_brand.py
Writes:
  brand/alen-logo.svg, brand/alen-logo-1024.png        master files for designers / slides
  mobile/assets/brand/alen_mark.png                     in-app logo (header, drawer, onboarding)
  mobile/android/.../mipmap-*/ic_launcher.png           legacy launcher icon
  mobile/android/.../mipmap-*/ic_launcher_foreground.png + mipmap-anydpi-v26/ic_launcher.xml  adaptive icon
  mobile/android/.../drawable-*/ic_stat_alen.png        white notification icon (Android needs a silhouette,
                                                        a colour icon shows as a grey square)
  backend/src/app/icon.svg, apple-icon.png, backend/public/alen-logo.svg   website favicon + admin logo
Designers: change the colours or geometry below and re-run; nothing else needs editing.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PLUM_LIGHT, PLUM, PLUM_DARK = (0xA0, 0x62, 0x8F), (0x7A, 0x21, 0x56), (0x55, 0x13, 0x3B)
CORAL = (0xE7, 0x83, 0x6C)
WHITE = (255, 255, 255)

# Geometry on a 1024 canvas.
CX, CY = 512, 512           # centre of the ring
RING_R, RING_W = 270, 74    # outer radius and thickness of the ring
GAP_FROM, GAP_TO = 55, 125  # the opening at the bottom, in degrees (0 = right, clockwise)
DOT_R, DOT_DY = 95, -20     # her: the coral dot, slightly above centre
CORNER = 230                # app-icon corner radius
MARK_TOP, MARK_BOTTOM = CY - RING_R, CY + RING_R


def draw_mark(d: ImageDraw.ImageDraw, s: float, ox: float, oy: float, ring=WHITE, dot=CORAL):
    """Ring + dot, scaled by s and offset by (ox, oy)."""
    P = lambda x, y: (ox + x * s, oy + y * s)
    d.arc([P(CX - RING_R, CY - RING_R), P(CX + RING_R, CY + RING_R)], start=GAP_TO, end=GAP_FROM, fill=ring,
          width=max(1, round(RING_W * s)))
    mid = RING_R - RING_W / 2
    for ang in (GAP_FROM, GAP_TO):  # round ends
        x, y = CX + mid * math.cos(math.radians(ang)), CY + mid * math.sin(math.radians(ang))
        d.ellipse([P(x - RING_W / 2, y - RING_W / 2), P(x + RING_W / 2, y + RING_W / 2)], fill=ring)
    d.ellipse([P(CX - DOT_R, CY + DOT_DY - DOT_R), P(CX + DOT_R, CY + DOT_DY + DOT_R)], fill=dot)


def gradient(size):
    """Diagonal plum gradient (top-left light → bottom-right dark)."""
    g = Image.new("RGB", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            a, b, u = (PLUM_LIGHT, PLUM, t / 0.55) if t < 0.55 else (PLUM, PLUM_DARK, (t - 0.55) / 0.45)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3))
    return g


SS = 4  # supersampling for smooth edges


def app_icon(size, rounded=True, circle=False):
    big = size * SS
    bg = gradient(256).resize((big, big), Image.BICUBIC).convert("RGBA")
    mask = Image.new("L", (big, big), 0)
    md = ImageDraw.Draw(mask)
    if circle:
        md.ellipse([0, 0, big - 1, big - 1], fill=255)
    elif rounded:
        md.rounded_rectangle([0, 0, big - 1, big - 1], radius=CORNER * big / 1024, fill=255)
    else:
        md.rectangle([0, 0, big, big], fill=255)
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    draw_mark(ImageDraw.Draw(out), big / 1024, 0, 0)
    return out.resize((size, size), Image.LANCZOS)


def foreground(size):
    """Adaptive-icon foreground: the mark inside the 66/108 safe zone, transparent around it."""
    big = size * SS
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    s = big / 1024 * 0.95
    draw_mark(ImageDraw.Draw(out), s, big / 2 - CX * s, big / 2 - CY * s)
    return out.resize((size, size), Image.LANCZOS)


def silhouette(size, pad=0.06):
    """All-white ring + dot — for notification and monochrome (themed) icons."""
    big = size * SS
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    s = big * (1 - 2 * pad) / (MARK_BOTTOM - MARK_TOP)
    draw_mark(ImageDraw.Draw(out), s, big / 2 - CX * s, big * pad - MARK_TOP * s, dot=WHITE)
    return out.resize((size, size), Image.LANCZOS)


def svg():
    mid = RING_R - RING_W / 2
    pt = lambda ang: (CX + mid * math.cos(math.radians(ang)), CY + mid * math.sin(math.radians(ang)))
    (x1, y1), (x2, y2) = pt(GAP_TO), pt(GAP_FROM)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="ALEN">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#A0628F"/><stop offset=".55" stop-color="#7A2156"/><stop offset="1" stop-color="#55133B"/>
  </linearGradient></defs>
  <rect width="1024" height="1024" rx="{CORNER}" fill="url(#g)"/>
  <path d="M{x1:.1f} {y1:.1f} A{mid:.1f} {mid:.1f} 0 1 1 {x2:.1f} {y2:.1f}" fill="none" stroke="#fff" stroke-width="{RING_W}" stroke-linecap="round"/>
  <circle cx="{CX}" cy="{CY + DOT_DY}" r="{DOT_R}" fill="#E7836C"/>
</svg>
'''


def main():
    brand = ROOT / "brand"
    brand.mkdir(exist_ok=True)
    (brand / "alen-logo.svg").write_text(svg())
    app_icon(1024).save(brand / "alen-logo-1024.png")

    assets = ROOT / "mobile/assets/brand"
    assets.mkdir(parents=True, exist_ok=True)
    app_icon(256).save(assets / "alen_mark.png")

    res = ROOT / "mobile/android/app/src/main/res"
    for dpi, launcher, fg, stat in [("mdpi", 48, 108, 24), ("hdpi", 72, 162, 36), ("xhdpi", 96, 216, 48),
                                    ("xxhdpi", 144, 324, 72), ("xxxhdpi", 192, 432, 96)]:
        m = res / f"mipmap-{dpi}"
        m.mkdir(exist_ok=True)
        app_icon(launcher).save(m / "ic_launcher.png")
        app_icon(launcher, circle=True).save(m / "ic_launcher_round.png")
        foreground(fg).save(m / "ic_launcher_foreground.png")
        mono = Image.new("RGBA", (fg, fg), (0, 0, 0, 0))
        inner = silhouette(int(fg * 0.5), pad=0)
        mono.paste(inner, ((fg - inner.width) // 2, (fg - inner.height) // 2), inner)
        mono.save(m / "ic_launcher_monochrome.png")
        dr = res / f"drawable-{dpi}"
        dr.mkdir(exist_ok=True)
        silhouette(stat).save(dr / "ic_stat_alen.png")

    any26 = res / "mipmap-anydpi-v26"
    any26.mkdir(exist_ok=True)
    adaptive = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
'''
    (any26 / "ic_launcher.xml").write_text(adaptive)
    (any26 / "ic_launcher_round.xml").write_text(adaptive)
    (res / "values/ic_launcher_colors.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#7A2156</color>\n'
        '    <color name="alen_notification">#7A2156</color>\n</resources>\n')

    web = ROOT / "backend/src/app"
    (web / "icon.svg").write_text(svg())
    (ROOT / "backend/public").mkdir(exist_ok=True)
    (ROOT / "backend/public/alen-logo.svg").write_text(svg())  # used by the admin header and login page
    app_icon(180, rounded=False).save(web / "apple-icon.png")
    print("✓ ALEN logo written (brand/, mobile icons, notification icon, web icons)")


if __name__ == "__main__":
    main()
