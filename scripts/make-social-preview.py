#!/usr/bin/env python3
"""BLACK TECH NET - generates public/images/black-tech-net-social-preview.jpg
1200x630 social sharing card (WhatsApp / Facebook / Telegram / X previews)."""
import math
import random
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageFont

W, H = 1200, 630
img = Image.new("RGB", (W, H), (5, 6, 10))

# --- background: diagonal dark gradient ---
bg = Image.new("RGB", (W, H))
px = bg.load()
for y in range(H):
    for x in range(0, W, 2):
        t = (x / W + y / H) / 2
        r = int(4 + 6 * t); g = int(5 + 8 * t); b = int(10 + 26 * t)
        px[x, y] = (r, g, b)
        if x + 1 < W:
            px[x + 1, y] = (r, g, b)
img = bg

# --- glow blobs (electric blue top-left, purple bottom-right) ---
glow1 = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow1)
gd.ellipse([-260, -320, 620, 460], fill=(0, 66, 124))
glow2 = Image.new("RGB", (W, H), (0, 0, 0))
gd2 = ImageDraw.Draw(glow2)
gd2.ellipse([720, 320, 1560, 1000], fill=(72, 38, 132))
glow1 = glow1.filter(ImageFilter.GaussianBlur(130))
glow2 = glow2.filter(ImageFilter.GaussianBlur(140))
img = ImageChops.add(img, glow1, scale=2.1)
img = ImageChops.add(img, glow2, scale=2.1)

# --- subtle grid ---
grid = Image.new("RGB", (W, H), (0, 0, 0))
gg = ImageDraw.Draw(grid)
for x in range(0, W, 60):
    gg.line([(x, 0), (x, H)], fill=(5, 7, 11), width=1)
for y in range(0, H, 60):
    gg.line([(0, y), (W, y)], fill=(5, 7, 11), width=1)
img = ImageChops.add(img, grid)
draw = ImageDraw.Draw(img)

# --- network node clusters (left + right edges) ---
random.seed(7)
def node_cluster(cx, cy, rx, ry, n):
    pts = [(cx + random.uniform(-rx, rx), cy + random.uniform(-ry, ry)) for _ in range(n)]
    for i, (x1, y1) in enumerate(pts):
        for x2, y2 in pts[i + 1:]:
            d = math.hypot(x1 - x2, y1 - y2)
            if d < 150:
                a = max(0, int(110 * (1 - d / 150)))
                draw.line([(x1, y1), (x2, y2)], fill=(int(0.4 * a), int(0.6 * a), a), width=1)
    for x, y in pts:
        draw.ellipse([x - 2.2, y - 2.2, x + 2.2, y + 2.2], fill=(0, 168, 255))
node_cluster(110, 480, 120, 120, 20)
node_cluster(1090, 150, 130, 130, 20)

BLUE, PURPLE = (0, 168, 255), (139, 92, 246)
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def font(sz): return ImageFont.truetype(BOLD, sz)

# --- shield logo (centred top) ---
cx, top = W // 2, 62
scale = 1.5
pts = [(cx, top), (cx + 92 * scale, top + 42 * scale), (cx + 92 * scale, top + 110 * scale)]
shield = pts + [(cx + 60 * scale, top + 165 * scale), (cx, top + 198 * scale),
               (cx - 60 * scale, top + 165 * scale), (cx - 92 * scale, top + 110 * scale),
               (cx - 92 * scale, top + 42 * scale)]
draw.polygon(shield, fill=(11, 14, 23), outline=BLUE, width=4)
# inner network
draw.polygon([(cx - 50 * scale, top + 74 * scale), (cx, top + 52 * scale), (cx + 50 * scale, top + 74 * scale),
              (cx + 28 * scale, top + 122 * scale), (cx - 28 * scale, top + 122 * scale)],
             outline=PURPLE, width=2)
for nx, ny, r, col in [(cx, top + 52 * scale, 6, BLUE), (cx - 50 * scale, top + 74 * scale, 4, PURPLE),
                       (cx + 50 * scale, top + 74 * scale, 4, PURPLE), (cx - 28 * scale, top + 122 * scale, 4, BLUE),
                       (cx + 28 * scale, top + 122 * scale, 4, PURPLE), (cx, top + 160 * scale, 5, BLUE)]:
    draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=col)

# --- gradient text helper ---
def gradient_text(x, y, s, size, c1, c2, anchor="ma", tracking=0):
    f = font(size)
    tw = draw.textlength(s, font=f) + tracking * (len(s) - 1)
    # gradient layer sized to text
    grad = Image.new("RGB", (max(1, int(tw)) + 4, size + 10))
    gpx = grad.load()
    for yy in range(grad.height):
        for xx in range(0, grad.width, 2):
            t = xx / max(1, grad.width - 1)
            col = (int(c1[0] + (c2[0] - c1[0]) * t), int(c1[1] + (c2[1] - c1[1]) * t), int(c1[2] + (c2[2] - c1[2]) * t))
            gpx[xx, yy] = col
            if xx + 1 < grad.width:
                gpx[xx + 1, yy] = col
    mask = Image.new("L", grad.size, 0)
    md = ImageDraw.Draw(mask)
    md.text((2, 0), s, font=f, fill=255)
    if anchor == "ma":
        img.paste(grad, (int(x - tw / 2) - 2, int(y)), mask)
        return tw
    img.paste(grad, (int(x) - 2, int(y)), mask)
    return tw

def plain_text(x, y, s, size, col, anchor="ma", tracking=0):
    f = font(size)
    if tracking:
        total = draw.textlength(s, font=f) + tracking * (len(s) - 1)
        cur = x - (total / 2 if anchor == "ma" else 0)
        for ch in s:
            draw.text((cur, y), ch, font=f, fill=col)
            cur += draw.textlength(ch, font=f) + tracking
        return total
    draw.text((x, y), s, font=f, fill=col, anchor=anchor)
    return draw.textlength(s, font=f)

# --- headline: BLACK TECH NET ---
hy = 330
f_main = font(66)
w_black = draw.textlength("BLACK TECH ", font=f_main)
w_net = draw.textlength("NET", font=f_main)
total = w_black + w_net
sx = (W - total) / 2
draw.text((sx, hy), "BLACK TECH ", font=f_main, fill=(242, 245, 250))
gradient_text(sx + w_black, hy, "NET", 66, BLUE, PURPLE, anchor="la")

# --- subheadline: AFRICAN VPN CONFIGURATION HUB (tracked, electric blue) ---
plain_text(W / 2, hy + 96, "AFRICAN VPN CONFIGURATION HUB", 34, (0, 168, 255), tracking=10)

# --- tagline ---
plain_text(W / 2, hy + 160, "Explore and download VPN configurations across Africa.", 27, (152, 162, 179))

# --- protocol strip (bottom) ---
strip = "OpenVPN   ·   WireGuard   ·   V2Ray   ·   SSH Tunnel   ·   HTTP Injector   ·   Clash"
plain_text(W / 2, H - 74, strip, 22, (110, 120, 138))
draw.line([(W / 2 - 330, H - 96), (W / 2 + 330, H - 96)], fill=(28, 33, 46), width=1)

img.save("/home/z/projects/draft-33aecd79-847d-477f-878f-ba4bc79ed1b3/black-tech-net/public/images/black-tech-net-social-preview.jpg",
         "JPEG", quality=90, optimize=True)
print("social preview saved", img.size)
