#!/usr/bin/env python3
"""ALEN logo: the team's artwork (three women inside a shield, with "አለን") is the logo everywhere.

Put the artwork at brand/source/alen-logo-source.png (or .jpg): dark lines on a light background, any size.
Then, from the repo root:   python3 tool/make_brand.py
Every logo file below is regenerated from that one picture; nothing else needs editing.

Writes:
  brand/alen-logo-1024.png                       app-icon style (logo on a warm off-white tile) for slides / stores
  brand/alen-logo-transparent.png                the logo alone on a transparent background, for designers
  mobile/assets/brand/alen_mark.png              in-app logo (header, drawer, onboarding), transparent
  mobile/android/.../mipmap-*/ic_launcher*.png   launcher icons (legacy, round, adaptive foreground, monochrome)
  mobile/android/.../drawable-*/ic_stat_alen.png white notification icon (Android needs a silhouette)
  backend/src/app/icon.png, apple-icon.png       website favicon
  backend/public/alen-logo.png                   admin header / login page / download page
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCES = [ROOT / "brand/source/alen-logo-source.png", ROOT / "brand/source/alen-logo-source.jpg",
           ROOT / "brand/source/alen-logo-source.jpeg"]

INK = (24, 20, 22)            # colour of the logo's lines (near-black, as drawn)
TILE = (251, 248, 243)        # icon background: warm off-white
TILE_HEX = "#FBF8F3"
NOTIFY_HEX = "#7A2156"        # tint Android uses for the notification icon
CORNER = 0.22                 # rounded-tile corner radius, fraction of the size
SS = 4                        # supersampling for smooth edges


def load_mark() -> Image.Image:
    """The artwork as a transparent RGBA image in INK colour, cropped tight. Darkness becomes opacity, so the
    soft edges of the drawing stay smooth and any white/cream paper disappears."""
    src = next((p for p in SOURCES if p.exists()), None)
    if src is None:
        raise SystemExit("Put the logo picture at brand/source/alen-logo-source.png first.")
    gray = ImageOps.exif_transpose(Image.open(src)).convert("L")
    alpha = gray.point(lambda v: 0 if v > 225 else 255 if v < 90 else int((225 - v) * 255 / 135))
    mark = Image.new("RGBA", gray.size, INK + (0,))
    mark.putalpha(alpha)
    return mark.crop(alpha.getbbox())


def fit(mark: Image.Image, canvas: int, frac: float, colour=None) -> Image.Image:
    """The mark scaled to fill `frac` of a square transparent canvas, centred. colour= recolours it (silhouettes)."""
    m = mark
    if colour is not None:
        m = Image.new("RGBA", mark.size, colour + (0,))
        m.putalpha(mark.getchannel("A"))
    box = canvas * frac
    s = min(box / m.width, box / m.height)
    w, h = max(1, round(m.width * s)), max(1, round(m.height * s))
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    out.alpha_composite(m.resize((w, h), Image.LANCZOS), ((canvas - w) // 2, (canvas - h) // 2))
    return out


def tile(mark: Image.Image, size: int, shape="rounded", frac=0.78) -> Image.Image:
    big = size * SS
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    if shape == "circle":
        d.ellipse([0, 0, big - 1, big - 1], fill=TILE)
        frac = min(frac, 0.66)  # keep the shield's corners inside the circle
    elif shape == "rounded":
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=CORNER * big, fill=TILE)
    else:
        d.rectangle([0, 0, big, big], fill=TILE)
    out.alpha_composite(fit(mark, big, frac))
    return out.resize((size, size), Image.LANCZOS)


def small(mark: Image.Image, size: int, frac: float, colour=None) -> Image.Image:
    return fit(mark, size * SS, frac, colour).resize((size, size), Image.LANCZOS)


def main():
    mark = load_mark()
    brand = ROOT / "brand"
    tile(mark, 1024).save(brand / "alen-logo-1024.png")
    fit(mark, 1024, 0.96).save(brand / "alen-logo-transparent.png")

    assets = ROOT / "mobile/assets/brand"
    assets.mkdir(parents=True, exist_ok=True)
    small(mark, 384, 0.96).save(assets / "alen_mark.png")

    res = ROOT / "mobile/android/app/src/main/res"
    WHITE = (255, 255, 255)
    for dpi, launcher, fg, stat in [("mdpi", 48, 108, 24), ("hdpi", 72, 162, 36), ("xhdpi", 96, 216, 48),
                                    ("xxhdpi", 144, 324, 72), ("xxxhdpi", 192, 432, 96)]:
        m = res / f"mipmap-{dpi}"
        m.mkdir(exist_ok=True)
        tile(mark, launcher).save(m / "ic_launcher.png")
        tile(mark, launcher, shape="circle").save(m / "ic_launcher_round.png")
        small(mark, fg, 0.60).save(m / "ic_launcher_foreground.png")       # inside the 66/108 safe zone
        small(mark, fg, 0.50, WHITE).save(m / "ic_launcher_monochrome.png")  # themed icons (Android 13+)
        dr = res / f"drawable-{dpi}"
        dr.mkdir(exist_ok=True)
        small(mark, stat, 0.94, WHITE).save(dr / "ic_stat_alen.png")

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
        f'    <color name="ic_launcher_background">{TILE_HEX}</color>\n'
        f'    <color name="alen_notification">{NOTIFY_HEX}</color>\n</resources>\n')

    web = ROOT / "backend/src/app"
    tile(mark, 512).save(web / "icon.png")
    tile(mark, 180, shape="square").save(web / "apple-icon.png")
    (ROOT / "backend/public").mkdir(exist_ok=True)
    tile(mark, 512).save(ROOT / "backend/public/alen-logo.png")
    for old in (web / "icon.svg", ROOT / "backend/public/alen-logo.svg", brand / "alen-logo.svg"):
        old.unlink(missing_ok=True)  # the previous ring logo
    print("✓ ALEN logo written (brand/, mobile icons, notification icon, web icons)")


if __name__ == "__main__":
    main()
