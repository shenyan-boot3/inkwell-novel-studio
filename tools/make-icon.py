"""生成墨隐 Inkwell 图标：赤陶圆角方块 + 奶白笔锋。输出 PNG 与多尺寸 ICO。"""
from PIL import Image, ImageDraw
import math
import os

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

# 渐变底：从 #C8663F 到 #A94B2C
grad = Image.new("RGB", (S, S), "#C8663F")
gd = ImageDraw.Draw(grad)
top = (200, 102, 63)
bot = (169, 75, 44)
for y in range(S):
    t = y / (S - 1)
    gd.line(
        [(0, y), (S, y)],
        fill=(
            int(top[0] + (bot[0] - top[0]) * t),
            int(top[1] + (bot[1] - top[1]) * t),
            int(top[2] + (bot[2] - top[2]) * t),
        ),
    )

mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=224, fill=255)
img.paste(grad, (0, 0), mask)

# 顶部柔光
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([-S * 0.25, -S * 0.55, S * 1.25, S * 0.45], fill=(255, 255, 255, 26))
img = Image.alpha_composite(img, Image.composite(glow, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))

d = ImageDraw.Draw(img)
cream = (252, 250, 245, 255)

# 笔锋：一条从右下到左上的曲线，越走越细
p0 = (330, 742)
p1 = (470, 690)
p2 = (600, 470)
p3 = (700, 286)
steps = 260
pts = []
for i in range(steps + 1):
    t = i / steps
    mt = 1 - t
    x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
    y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
    pts.append((x, y))

for i, (x, y) in enumerate(pts):
    t = i / steps
    r = 34 * (1 - t) + 7 * t
    d.ellipse([x - r, y - r, x + r, y + r], fill=cream)

# 落笔墨点
d.ellipse([p0[0] - 52, p0[1] - 52, p0[0] + 52, p0[1] + 52], fill=cream)

# 右侧两道细横线（书的暗示）
for k, (y, w) in enumerate([(742, 210), (800, 132)]):
    d.rounded_rectangle([700 - w, y - 12, 700 + 20, y + 12], radius=12, fill=(252, 250, 245, 120 - k * 40))

out = os.path.dirname(os.path.abspath(__file__))
assets = os.path.abspath(os.path.join(out, "..", "assets"))
os.makedirs(assets, exist_ok=True)

png = os.path.join(assets, "inkwell-1024.png")
img.save(png)

ico = os.path.join(assets, "inkwell.ico")
img.save(ico, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print("ok: icon written to assets/inkwell.ico")
