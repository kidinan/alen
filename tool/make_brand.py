#!/usr/bin/env python3
"""ALEN logo: a white map pin with a coral heart, on plum — "a place where someone cares" (አለን = "we are here").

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
CX, CY, R, TIP = 512, 440, 225, 830          # pin head circle + tip of the pin
HEART_C, HEART_R, HEART_DX, HEART_TIP = 420, 60, 52, 548  # heart: two lobes + bottom point
CORNER = 230                                   # app-icon corner radius


def tangents():
    d = TIP - CY
    th = math.acos(R / d)
    return (CX - R * math.sin(th), CY + R * math.cos(th)), (CX + R * math.sin(th), CY + R * math.cos(th))


def heart_poly():
    l = (CX - HEART_DX - HEART_R, HEART_C)
    r = (CX + HEART_DX + HEART_R, HEART_C)
    # tangent points on the lower half of each lobe, so the sides run smoothly into the point
    a = math.radians(40)
    l = (CX - HEART_DX - HEART_R * math.cos(a), HEART_C + HEART_R * math.sin(a))
    r = (CX + HEART_DX + HEART_R * math.cos(a), HEART_C + HEART_R * math.sin(a))
    return [l, (CX - HEART_DX, HEART_C), (CX + HEART_DX, HEART_C), r, (CX, HEART_TIP)]


def draw_mark(d: ImageDraw.ImageDraw, s: float, ox: float, oy: float, pin=WHITE, heart=CORAL):
    """Pin + heart, scaled by s and offset by (ox, oy). heart=None punches a hole (transparent)."""
    P = lambda x, y: (ox + x * s, oy + y * s)
    (lx, ly), (rx, ry) = tangents()
    d.ellipse([P(CX - R, CY - R), P(CX + R, CY + R)], fill=pin)
    d.polygon([P(lx, ly), P(rx, ry), P(CX, TIP)], fill=pin)
    hc = heart if heart is not None else (0, 0, 0, 0)
    for dx in (-HEART_DX, HEART_DX):
        d.ellipse([P(CX + dx - HEART_R, HEART_C - HEART_R), P(CX + dx + HEART_R, HEART_C + HEART_R)], fill=hc)
    d.polygon([P(x, y) for x, y in heart_poly()], fill=hc)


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
    s = big / 1024 * 0.9
    draw_mark(ImageDraw.Draw(out), s, big / 2 - 512 * s, big / 2 - 520 * s)
    return out.resize((size, size), Image.LANCZOS)


def silhouette(size, pad=0.06):
    """White pin with the heart cut out — for notification and monochrome (themed) icons."""
    big = size * SS
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    span = TIP - (CY - R)  # tallest dimension
    s = big * (1 - 2 * pad) / span
    draw_mark(ImageDraw.Draw(out), s, big / 2 - CX * s, big * pad - (CY - R) * s, heart=None)
    return out.resize((size, size), Image.LANCZOS)


def svg():
    (lx, ly), (rx, ry) = tangents()
    hp = " ".join(f"{x:.1f},{y:.1f}" for x, y in heart_poly())
    lobes = "".join(
        f'<circle cx="{CX + dx}" cy="{HEART_C}" r="{HEART_R}" fill="#E7836C"/>' for dx in (-HEART_DX, HEART_DX))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="ALEN">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#A0628F"/><stop offset=".55" stop-color="#7A2156"/><stop offset="1" stop-color="#55133B"/>
  </linearGradient></defs>
  <rect width="1024" height="1024" rx="{CORNER}" fill="url(#g)"/>
  <path d="M{lx:.1f} {ly:.1f} A{R} {R} 0 1 1 {rx:.1f} {ry:.1f} L{CX} {TIP} Z" fill="#fff"/>
  {lobes}<polygon points="{hp}" fill="#E7836C"/>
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
