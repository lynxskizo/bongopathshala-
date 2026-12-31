#!/usr/bin/env python3
"""Generate crisp Android launcher icons, adaptive foreground/background, and splash screen
directly from public/pwa-512x512.png, replacing Capacitor's default blue X icon."""
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw

LEGACY_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

BG_HEX = "#0f0f10"
BG_RGBA = (15, 15, 16, 255)


def make_rounded_icon(src: Image.Image, size: int, circle: bool = False) -> Image.Image:
    resized = src.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    if circle:
        draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    else:
        radius = int(round(size * 0.22))
        draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)
    return out


def make_adaptive_foreground(src: Image.Image, canvas_size: int) -> Image.Image:
    """Place the logo inside the 66% adaptive safe zone so no launcher clips the emblem."""
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    inner = int(round(canvas_size * 0.68))
    logo = src.resize((inner, inner), Image.Resampling.LANCZOS).convert("RGBA")
    offset = (canvas_size - inner) // 2
    canvas.paste(logo, (offset, offset), logo)
    return canvas


def make_splash(src: Image.Image, width: int, height: int) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), BG_RGBA)
    logo_size = int(min(width, height) * 0.36)
    logo = make_rounded_icon(src, logo_size, circle=False)
    canvas.paste(logo, ((width - logo_size) // 2, (height - logo_size) // 2), logo)
    return canvas.convert("RGB")


def generate(res_dir: str, source_icon: str) -> None:
    src_path = Path(source_icon)
    if not src_path.exists():
        raise FileNotFoundError(f"Source icon not found: {source_icon}")

    res = Path(res_dir)
    src = Image.open(src_path).convert("RGBA")

    # 1. Remove Capacitor's default blue X vector icon files
    for rel in [
        "drawable-v24/ic_launcher_foreground.xml",
        "drawable/ic_launcher_background.xml",
        "drawable/ic_launcher_foreground.xml",
    ]:
        p = res / rel
        if p.exists():
            p.unlink()

    # 2. Legacy square-rounded and circular launcher icons
    for folder, size in LEGACY_SIZES.items():
        target = res / folder
        target.mkdir(parents=True, exist_ok=True)
        make_rounded_icon(src, size, circle=False).save(target / "ic_launcher.png")
        make_rounded_icon(src, size, circle=True).save(target / "ic_launcher_round.png")

    # 3. Adaptive icon foreground PNGs (Android 8+)
    for folder, size in ADAPTIVE_SIZES.items():
        target = res / folder
        target.mkdir(parents=True, exist_ok=True)
        make_adaptive_foreground(src, size).save(target / "ic_launcher_foreground.png")

    # 4. Solid dark background XML matching the logo emblem
    values_dir = res / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    bg_xml = values_dir / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        f'    <color name="ic_launcher_background">{BG_HEX}</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )

    # 5. Clean adaptive icon XMLs pointing to our real foreground + background
    anydpi_dir = res / "mipmap-anydpi-v26"
    anydpi_dir.mkdir(parents=True, exist_ok=True)
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background"/>\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
        '</adaptive-icon>\n'
    )
    (anydpi_dir / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
    (anydpi_dir / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")

    # 6. Splash screen PNGs (default + common portrait/landscape buckets)
    splash_targets = {
        "drawable": (480, 800),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (w, h) in splash_targets.items():
        d = res / folder
        d.mkdir(parents=True, exist_ok=True)
        make_splash(src, w, h).save(d / "splash.png")

    # 7. Clean status bar & navigation bar theme colors in styles.xml (if present)
    styles_path = values_dir / "styles.xml"
    if styles_path.exists():
        text = styles_path.read_text(encoding="utf-8")
        if "windowLightStatusBar" not in text:
            inject = (
                '        <item name="android:fitsSystemWindows">true</item>\n'
                f'        <item name="android:statusBarColor">{BG_HEX}</item>\n'
                f'        <item name="android:navigationBarColor">{BG_HEX}</item>\n'
                '    </style>'
            )
            if "</style>" in text:
                idx = text.rfind("</style>")
                text = text[:idx] + inject + text[idx + len("</style>"):]
                styles_path.write_text(text, encoding="utf-8")

    # 8. Ensure FileProvider paths include cache-path updates/ so direct in-place APK install always works
    xml_dir = res / "xml"
    xml_dir.mkdir(parents=True, exist_ok=True)
    file_paths_xml = xml_dir / "file_paths.xml"
    file_paths_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<paths xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <external-path name="my_images" path="." />\n'
        '    <cache-path name="my_cache_images" path="." />\n'
        '    <cache-path name="updates" path="updates/" />\n'
        '    <external-files-path name="downloads" path="Download/" />\n'
        '</paths>\n',
        encoding="utf-8",
    )

    print(f"Generated Bongo Pathshala launcher icons & splash assets in {res_dir}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Usage: generate_icons.py <android/app/src/main/res> [source-icon-png]")
    icon_src = sys.argv[2] if len(sys.argv) >= 3 else "public/pwa-512x512.png"
    generate(sys.argv[1], icon_src)
