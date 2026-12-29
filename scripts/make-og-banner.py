#!/usr/bin/env python3
"""BLACK TECH NET - generates public/img/og-banner.png (1200x630 social card)."""
import math
import random
from PIL import Image, ImageDraw, ImageFilter

W, H = 1200, 630
img = Image.new("RGB", (W, H), (5, 6, 10))
draw = ImageDraw.Draw(img)

# Radial-ish gradient background (blue top-left, purple bottom-right)
random.seed(42)
for y in range(H):
    for step in range(0, W, 4):
        t = (step / W + y / H) / 2
        r = int(5 + 10 * t + 14 * (1 - abs(step / W - 0.15) * 1.4))
        g = int(6 + 20 * t)
        b = int(10 + 90 * t)
        draw.rectangle([step, y, step + 4, y], fill=(r, g, b))

# Glow blobs
glow1 = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow1)
gd.ellipse([-200, -260, 560, 420], fill=(0, 70, 130))
glow2 = Image.new("RGB", (W, H), (0, 0, 0))
gd2 = ImageDraw.Draw(glow2)
gd2.ellipse([760, 260, 1500, 900], fill=(80, 40, 140))
glow1 = glow1.filter(ImageFilter.GaussianBlur(120))
glow2 = glow2.filter(ImageFilter.GaussianBlur(130))
from PIL import ImageChops
img = ImageChops.add(img, glow1, scale=2.2)
img = ImageChops.add(img, glow2, scale=2.2)
draw = ImageDraw.Draw(img)

# Grid
grid = Image.new("RGB", (W, H), (0, 0, 0))
gg = ImageDraw.Draw(grid)
for x in range(0, W, 60):
    gg.line([(x, 0), (x, H)], fill=(6, 8, 12), width=1)
for y in range(0, H, 60):
    gg.line([(0, y), (W, y)], fill=(6, 8, 12), width=1)
img = ImageChops.add(img, grid)
draw = ImageDraw.Draw(img)

# Network nodes (right side)
nodes = [(950 + random.uniform(-90, 130), 180 + random.uniform(-60, 300)) for _ in range(26)]
for i, (x1, y1) in enumerate(nodes):
    for x2, y2 in nodes[i + 1:]:
        d = math.hypot(x1 - x2, y1 - y2)
        if d < 130:
            a = max(0, int(120 * (1 - d / 130)))
            draw.line([(x1, y1), (x2, y2)], fill=(int(0.4 * a), int(0.6 * a), int(a)), width=1)
for x, y in nodes:
    draw.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=(0, 168, 255))

# Shield logo (left)
def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

BLUE, PURPLE = (0, 168, 255), (139, 92, 246)
cx, top, bot = 175, 90, 330
pts = [(cx, top), (cx + 92, 128), (cx + 92, 215)]
draw.polygon(pts + [(cx + 60, 295), (cx, 330), (cx - 60, 295), (cx - 92, 215), (cx - 92, 128)], fill=(11, 14, 23))
for i in range(-46, 47, 4):
    draw.line([(cx + i, 118 + abs(i) * 0.12), (cx + i, 118 + abs(i) * 0.12)], fill=lerp(BLUE, PURPLE, (i + 46) / 92), width=1)
draw.polygon([(cx - 52, 150), (cx, 128), (cx + 52, 150), (cx + 30, 200), (cx - 30, 200)], outline=BLUE, width=3)
for nx, ny, r, col in [(cx, 128, 7, BLUE), (cx - 52, 150, 5, PURPLE), (cx + 52, 150, 5, PURPLE), (cx - 30, 200, 5, BLUE), (cx + 30, 200, 5, PURPLE), (cx, 245, 6, BLUE)]:
    draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=col)

# Text
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def text(x, y, s, size, col, anchor="la"):
    from PIL import ImageFont
    f = ImageFont.truetype(BOLD, size)
    draw.text((x, y), s, font=f, fill=col, anchor=anchor)

text(320, 200, "BLACK TECH NET", 74, (242, 245, 250))
text(320, 300, "Your Gateway to African VPN Configurations", 40, (0, 168, 255))
text(320, 365, "OpenVPN · WireGuard · V2Ray · SSH · All 54 African Countries", 26, (152, 162, 179))
text(320, 460, "Connecting Africa Through Smart VPN Technology", 30, (168, 132, 255))

img.save("/home/z/projects/draft-33aecd79-847d-477f-878f-ba4bc79ed1b3/black-tech-net/public/img/og-banner.png", optimize=True)
print("og-banner.png saved", img.size)
