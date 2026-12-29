#!/usr/bin/env python3
"""BLACK TECH NET - splash logo asset builder.

Takes the official brand logo (gold emblem + wordmark on black) and produces
the optimized asset used by the splash screen:

  public/images/logo.jpg  (2x resolution, near-blacks clamped to pure black)

Clamping the near-black JPEG noise to #000000 lets the splash render the logo
with `mix-blend-mode: screen`, so the black canvas of the image melts into the
splash background with no visible rectangle seam.

Usage:
  python3 scripts/make-splash-logo.py <source-image> [output]

Requires: Pillow (pip install pillow).
"""
import sys
from pathlib import Path

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("Pillow is required: pip install pillow")

BLACK_THRESHOLD = 16   # anything darker than this becomes pure black
UPSCALE = 2           # source 351px -> 702px for crisp rendering on 2x DPR
QUALITY = 90

def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1]).expanduser().resolve()
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else \
        Path(__file__).resolve().parent.parent / "public" / "images" / "logo.jpg"
    if not src.is_file():
        sys.exit(f"Source image not found: {src}")

    img = Image.open(src).convert("RGB")

    # 1. Clamp near-black JPEG noise to pure black (clean screen-blend edge).
    lut = [0 if v < BLACK_THRESHOLD else v for v in range(256)]
    img = img.point(lut * 3)

    # 2. Upscale with Lanczos so the logo stays crisp on high-DPI screens.
    if UPSCALE > 1:
        img = img.resize((img.width * UPSCALE, img.height * UPSCALE), Image.LANCZOS)

    # 3. Gentle sharpen to recover crispness lost by the original JPEG + upscale.
    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=3))

    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    print(f"✅ wrote {out} ({img.width}x{img.height}, {out.stat().st_size // 1024} KB)")

if __name__ == "__main__":
    main()
