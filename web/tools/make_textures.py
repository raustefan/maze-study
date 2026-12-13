"""Shrinks the textures in assets/textures to 1024 px WebP for the browser version (web/textures/).
    python web/tools/make_textures.py      (needs Pillow: pip install pillow)"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE, TARGET = ROOT / "assets" / "textures", ROOT / "web" / "textures"
TARGET.mkdir(exist_ok=True)
for jpg in sorted(SOURCE.glob("*.jpg")):
    name = jpg.stem.removesuffix("_1k").removesuffix("_2k") + ".webp"
    with Image.open(jpg) as img:
        img = img.convert("RGB")
        if max(img.size) > 1024:
            img = img.resize((1024, 1024 * img.height // img.width), Image.LANCZOS)
        img.save(TARGET / name, "WEBP", quality=82, method=6)
    print(f"{name}: {(TARGET / name).stat().st_size // 1024} KB")
(TARGET / "LICENSE.md").write_text((SOURCE / "LICENSE.md").read_text(encoding="utf-8"), encoding="utf-8")
