"""Build Mio icon assets. Requires Pillow, resvg-py, Node and the repository dependencies."""
from io import BytesIO
from pathlib import Path
from shutil import copyfile
from subprocess import run
from xml.etree import ElementTree as ET

from PIL import Image
from resvg_py import svg_to_bytes


ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "resources"
SOURCE = RES / "logo.svg"
BUILD = RES / "build"
TAURI = ROOT / "tauri-poc/src-tauri/icons"
MOBILE = ROOT / "mobile/assets"
DOCS = ROOT / "docs/site/public/docs"
MARK = "".join(ET.tostring(path, encoding="unicode") for path in ET.parse(SOURCE).getroot())
TEAL = ("#246267", "#0a303d")
DEV = ("#865039", "#3d2430")
BLUE = ("#567cc6", "#233857")
MIST = ("#849994", "#385861")


def svg_image(content, width, height):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}">{content}</svg>'
    return Image.open(BytesIO(svg_to_bytes(svg_string=svg))).convert("RGBA")


def glyph(x, y, width, height, color="white"):
    return f'<svg x="{x}" y="{y}" width="{width}" height="{height}" viewBox="0 0 96 72" fill="{color}">{MARK}</svg>'


def tile(colors, inset=36, radius=212):
    a, b = colors
    side = 1024 - 2 * inset
    content = f"""
      <defs><linearGradient id="sea" x2=".7" y2="1">
        <stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/>
      </linearGradient></defs>
      <rect x="{inset}" y="{inset}" width="{side}" height="{side}" rx="{radius}" fill="url(#sea)"/>
      {glyph(143, 219, 738, 554, "#f5fffa")}
    """
    return svg_image(content, 1024, 1024)


def write_png(image, path, size):
    image.resize(size, Image.Resampling.LANCZOS).save(path, optimize=True)


classic = tile(TEAL)
classic.save(BUILD / "icon.png", optimize=True)
write_png(classic, RES / "icon.png", (256, 256))
classic.save(BUILD / "icon.icns")
run(["node", str(ROOT / "config/scripts/desktop-distribution/windows/trim-windows-icon-source.mjs")], check=True)
for ext in ("png", "ico", "icns"):
    copyfile(BUILD / f"icon.{ext}", TAURI / f"icon.{ext}")
copyfile(BUILD / "icon.ico", DOCS / "favicon.ico")
copyfile(SOURCE, DOCS / "logo.svg")
composer = RES / "icon-source/icon.icon/Assets/logo.svg"
composer.write_text(SOURCE.read_text().replace("<svg ", '<svg width="738" height="554" ', 1), encoding="utf-8", newline="\n")

for image, filenames in (
    (tile(DEV), ["icon-dev.png", "icon-dev-mac.png"]),
    (tile(BLUE), ["app-icons/orca-blue.png"]),
    (tile(MIST), ["app-icons/orca-watercolor.png", "app-icons/orca-watercolor-mac.png"]),
):
    for filename in filenames:
        size = 256 if filename.startswith("icon-dev") else 1024
        write_png(image, RES / filename, (size, size))

tile(TEAL, inset=0, radius=0).convert("RGB").save(MOBILE / "icon.png", optimize=True)
write_png(classic, MOBILE / "favicon.png", (48, 48))
svg_image(glyph(210, 282, 604, 453), 1024, 1024).save(MOBILE / "adaptive-icon.png")
for path, size, color in (
    (MOBILE / "splash-icon.png", (400, 255), "white"),
    (MOBILE / "notification-icon.png", (56, 56), "white"),
    (RES / "tray/orca-menu-barTemplate.png", (22, 14), "black"),
    (RES / "tray/orca-menu-barTemplate@2x.png", (44, 28), "black"),
):
    width, height = size
    mark = svg_image(glyph(0, 0, width * 4, height * 4, color), width * 4, height * 4)
    write_png(mark, path, size)
