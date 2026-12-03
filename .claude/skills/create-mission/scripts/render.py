"""Render a world-coordinate window of a Builder tile pyramid with a labelled
grid and an optional overlay (kit.mjs writes one next to the mission file).

usage:
  python render.py <terrain> <topo|sat> <x0> <z0> <x1> <z1> <m_per_px> <grid_m> <out.png> [overlay.json]

  topo = the in-game map raster (labels, roads, buildings; 1 px = 1 m at its deepest level;
         NOTE it carries the map's own 100 m / 1 km grid lines — dark lines exactly on
         multiples of 100 are the map's, not ours)
  sat  = nadir satellite captures (deepest level 2-4 px/m) — trees, fences, rocks, real roads
Typical: 8 m/px for a whole map, 2 m/px for an AO, 0.5 m/px (sat) for an objective,
0.25 m/px (sat) for a spawn area. The grid is magenta and labelled in world metres
(x along the top, z down the left); north is up.

overlay.json: list of
  {"type":"circle","x":..,"z":..,"r":..,"color":"#f00","label":"..","dash":true}
  {"type":"point","x":..,"z":..,"color":..,"label":..}
  {"type":"poly","pts":[[x,z],..],"color":..,"label":..}      (closed)
  {"type":"line","pts":[[x,z],..],"color":..,"dash":true}     (open)
  {"type":"text","x":..,"z":..,"text":"..","color":..}
"""
import json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))

if len(sys.argv) < 10:
    print(__doc__)
    sys.exit(1)
terrain, layer = sys.argv[1], sys.argv[2]
x0, z0, x1, z1, mpp, grid = map(float, sys.argv[3:9])
out = sys.argv[9]
overlay = json.load(open(sys.argv[10], encoding="utf-8")) if len(sys.argv) > 10 else []

cfg = json.loads(subprocess.check_output(["node", os.path.join(HERE, "terrain.mjs"), terrain], text=True))
pyr = cfg["sat"] if layer == "sat" else cfg["topo"]
if pyr is None:
    sys.exit(f"{terrain} has no satellite pyramid — use topo")
worldH = cfg["worldSize"][1]
maxz, base = pyr["maxZoom"], pyr["baseMpp"]
z = maxz - int(round(math.log2(mpp / base)))
z = max(0, min(maxz, z))
scale = base * 2 ** (maxz - z)  # metres per pixel at zoom z
px0, px1 = x0 / scale, x1 / scale
py0, py1 = (worldH - z1) / scale, (worldH - z0) / scale
W, H = int(round(px1 - px0)), int(round(py1 - py0))
if W * H > 40_000_000:
    sys.exit(f"{W}x{H} px is too large — use a coarser m_per_px or a smaller box")
img = Image.new("RGB", (W, H), (13, 15, 17))
for tx in range(int(px0 // 256), int(px1 // 256) + 1):
    for ty in range(int(py0 // 256), int(py1 // 256) + 1):
        f = os.path.join(pyr["dir"], str(z), str(tx), f"{ty}.jpg")
        if os.path.exists(f):
            img.paste(Image.open(f).convert("RGB"), (int(round(tx * 256 - px0)), int(round(ty * 256 - py0))))
# requested finer than the pyramid's native resolution → upscale
up = scale / mpp
if up > 1.01:
    img = img.resize((int(W * up), int(H * up)), Image.BILINEAR)
    W, H, scale = img.width, img.height, mpp
    px0, py0 = x0 / scale, (worldH - z1) / scale

d = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype("arial.ttf", 14)
    fontb = ImageFont.truetype("arialbd.ttf", 15)
except Exception:
    font = fontb = ImageFont.load_default()


def P(x, zz):
    return (x / scale - px0, (worldH - zz) / scale - py0)


def dashed(pts, color, width=2, on=8, off=6):
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L == 0:
            continue
        t = 0.0
        while t < L:
            t2 = min(L, t + on)
            d.line([(ax + (bx - ax) * t / L, ay + (by - ay) * t / L), (ax + (bx - ax) * t2 / L, ay + (by - ay) * t2 / L)], fill=color, width=width)
            t += on + off


def label(X, Y, text, color):
    d.text((X + 7, Y - 17), text, fill=color, font=fontb, stroke_width=2, stroke_fill=(0, 0, 0))


g = math.ceil(x0 / grid) * grid
while g <= x1:
    X, _ = P(g, 0)
    d.line([(X, 0), (X, H)], fill=(255, 0, 255), width=1)
    d.text((X + 2, 2), str(int(g)), fill=(255, 0, 255), font=font, stroke_width=2, stroke_fill=(0, 0, 0))
    g += grid
g = math.ceil(z0 / grid) * grid
while g <= z1:
    _, Y = P(0, g)
    d.line([(0, Y), (W, Y)], fill=(255, 0, 255), width=1)
    d.text((2, Y + 2), str(int(g)), fill=(255, 0, 255), font=font, stroke_width=2, stroke_fill=(0, 0, 0))
    g += grid

for o in overlay:
    c = o.get("color", "#ff0000")
    t = o["type"]
    if t in ("circle", "point"):
        X, Y = P(o["x"], o["z"])
        if t == "circle":
            r = o["r"] / scale
            if o.get("dash"):
                n = max(24, int(r / 3))
                pts = [(X + r * math.cos(2 * math.pi * i / n), Y + r * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
                dashed(pts, c)
            else:
                d.ellipse([X - r, Y - r, X + r, Y + r], outline=c, width=2)
        else:
            d.ellipse([X - 4, Y - 4, X + 4, Y + 4], fill=c, outline=(0, 0, 0))
        if o.get("label"):
            label(X, Y, o["label"], c)
    elif t in ("poly", "line"):
        pts = [P(a, b) for a, b in o["pts"]]
        if t == "poly":
            pts.append(pts[0])
        if o.get("dash"):
            dashed(pts, c)
        else:
            d.line(pts, fill=c, width=2)
        if o.get("label"):
            label(*pts[0], o["label"], c)
    elif t == "text":
        X, Y = P(o["x"], o["z"])
        d.text((X, Y), o["text"], fill=c, font=fontb, stroke_width=2, stroke_fill=(0, 0, 0))
img.save(out)
print(f"{layer} zoom {z}, {mpp} m/px, {W}x{H} -> {out}")
