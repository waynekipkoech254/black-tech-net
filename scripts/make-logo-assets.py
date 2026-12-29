#!/usr/bin/env python3
"""BLACK TECH NET - brand asset builder.

Builds every logo asset of the site from the official brand image
(gold globe emblem + BLACK TECH NET wordmark on black):

  public/images/logo.jpg        full logo (splash + Open Graph share image)
  public/images/logo-mark.jpg   emblem-only mark (nav / footer / auth brand)
  public/img/favicon.png        64x64 favicon from the globe core
  public/img/apple-touch-icon.png  180x180 touch icon on black

All crops clamp near-black JPEG noise to pure black so the black canvas
blends invisibly into the site's dark background (and `mix-blend-mode:
screen` in the splash).

Usage:
  python3 scripts/make-logo-assets.py <brand-image>     # writes all assets
  python3 scripts/make-logo-assets.py <brand-image> logo|mark|favicon|touch

Requires: Pillow.
"""
import sys
from pathlib import Path

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("Pillow is required: pip install pillow")

SRC_DEFAULT = "upload/IMG-20261229-WA0007.jpg"
BLACK_THRESHOLD = 16  # near-black noise -> pure black
UPSCALE = 2           # retina scale for jpg assets

# Crop boxes in the 351x351 source image.
FULL = (0, 0, 351, 351)          # entire logo: emblem + tagline + wordmark
EMBLEM = (60, 45, 292, 183)      # globe emblem with its network wings (above the tagline)
GLOBE = (110, 52, 240, 182)      # square crop centred on the round globe


def build(img, box, size=None, pad_black=True):
    """Crop, clamp blacks, optionally resize to `size` (w,h)."""
    out = img.crop(box)
    if pad_black:
        lut = [0 if v < BLACK_THRESHOLD else v for v in range(256)]
        out = out.point(lut * 3)
    if size:
        out = out.resize(size, Image.LANCZOS)
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    src = Path(args[0]).expanduser().resolve() if args else Path(SRC_DEFAULT)
    only = args[1] if len(args) > 1 else "all"
    if not src.is_file():
        sys.exit(f"Brand image not found: {src}\nUsage: make-logo-assets.py <image> [asset]")

    root = Path(__file__).resolve().parent.parent
    public = root / "public"
    img = Image.open(src).convert("RGB")

    targets = {}

    if only in ("all", "logo"):
        logo = build(img, FULL)
        logo = logo.resize((logo.width * UPSCALE, logo.height * UPSCALE), Image.LANCZOS)
        logo = logo.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=3))
        targets[public / "images" / "logo.jpg"] = (logo, "JPEG", dict(quality=90, optimize=True, progressive=True))

    if only in ("all", "mark"):
        mark = build(img, EMBLEM)
        mark = mark.resize((mark.width * UPSCALE, mark.height * UPSCALE), Image.LANCZOS)
        mark = mark.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=3))
        targets[public / "images" / "logo-mark.jpg"] = (mark, "JPEG", dict(quality=90, optimize=True, progressive=True))

    if only in ("all", "favicon"):
        fav = build(img, GLOBE, size=(64, 64))
        targets[public / "img" / "favicon.png"] = (fav, "PNG", dict())

    if only in ("all", "touch"):
        touch = build(img, GLOBE, size=(180, 180))
        targets[public / "img" / "apple-touch-icon.png"] = (touch, "PNG", dict())

    if not targets:
        sys.exit(f"Unknown asset: {only} (expected logo|mark|favicon|touch|all)")

    for path, (image, fmt, kw) in targets.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, fmt, **kw)
        print(f"  wrote {path.relative_to(root)}  ({image.width}x{image.height}, {path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
