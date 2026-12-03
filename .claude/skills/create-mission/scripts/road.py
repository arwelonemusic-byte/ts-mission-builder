"""Road helper for spawn columns — reads roads off the TOPO map raster by colour.

The in-game map draws roads in warm colours on a neutral-grey hillshade:
main roads saturated yellow (#f2ee68), paved secondary roads pale yellow
(#f5efb1), dirt tracks tan (#c7ad92). This helper snaps to those pixels (topo
is 1 px = 1 m at its deepest level). It is a heuristic: always check the result
on a satellite render (junctions pull the centre line, beige fields/beaches can
be mistaken for tracks on some maps). No road found → place the column on flat,
open ground instead (see SKILL.md).

usage:
  python road.py <terrain> snap <x> <z> [radius=30]
      nearest road centre + compass bearing of the road axis + class
  python road.py <terrain> near <x> <z> [radius=150]
      distance to the nearest road pixel (vehicle QRF origins need a road ≤150 m)
  python road.py <terrain> column <headX> <headZ> <towardX> <towardZ> <len,len,...>
                 [--gap 6] [--spawn-after K] [--spawn-gap 22] [--crate-side right|left] [--crate-offset 5]
      a vehicle column on the road: vehicle 0 at the head (snapped), the rest
      queued BEHIND it along the road, every vehicle facing the direction of
      travel toward (towardX, towardZ). lens = footprint lengths in metres
      (kit.mjs: light 6, heavy 10). --spawn-after K leaves a --spawn-gap
      between vehicle K and K+1 and puts the spawn point in it. One crate per
      vehicle beside it on the chosen shoulder. Prints JSON for kit.spawnColumn().
"""
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))


def load_cfg(terrain):
    return json.loads(subprocess.check_output(["node", os.path.join(HERE, "terrain.mjs"), terrain], text=True))


class Topo:
    def __init__(self, cfg, cx, cz, R):
        pyr = cfg["topo"]
        self.H = cfg["worldSize"][1]
        z = pyr["maxZoom"]
        self.px0, self.py0 = int(cx - R), int(self.H - (cz + R))
        W = Hh = int(2 * R)
        img = Image.new("RGB", (W, Hh), (0, 0, 0))
        for tx in range(self.px0 // 256, (self.px0 + W) // 256 + 1):
            for ty in range(self.py0 // 256, (self.py0 + Hh) // 256 + 1):
                f = os.path.join(pyr["dir"], str(z), str(tx), f"{ty}.jpg")
                if os.path.exists(f):
                    img.paste(Image.open(f).convert("RGB"), (tx * 256 - self.px0, ty * 256 - self.py0))
        a = np.asarray(img).astype(np.int16)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        mask = (r >= 175) & (r >= g - 4) & ((r - b) >= 30) & ((g - b) >= 12) & ~((r > 235) & (g > 235) & (b > 215))
        rows, cols = np.nonzero(mask)
        self.pts = np.stack([cols + self.px0 + 0.5, self.H - (rows + self.py0 + 0.5)], axis=1)  # world x,z
        self.rgb = a[rows, cols]

    def snap(self, x, z, radius=30):
        if not len(self.pts):
            return None
        d = np.hypot(self.pts[:, 0] - x, self.pts[:, 1] - z)
        i = int(np.argmin(d))
        if d[i] > radius:
            return None
        c = self.pts[i].copy()
        for _ in range(5):
            sel = self.pts[np.hypot(self.pts[:, 0] - c[0], self.pts[:, 1] - c[1]) <= 6]
            c = sel.mean(axis=0)
        near = np.hypot(self.pts[:, 0] - c[0], self.pts[:, 1] - c[1]) <= 12
        sel = self.pts[near] - c
        w, v = np.linalg.eigh(np.cov(sel.T))
        axis = v[:, int(np.argmax(w))]
        med = np.median(self.rgb[near], axis=0)
        cls = "main" if med[2] < 140 else ("paved" if med[0] >= 225 else "dirt")
        return {"x": float(c[0]), "z": float(c[1]), "axis": axis, "class": cls, "dist": float(d[i])}


def bearing(v):
    return (math.degrees(math.atan2(v[0], v[1])) + 360) % 360


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    terrain, cmd = sys.argv[1], sys.argv[2]
    cfg = load_cfg(terrain)
    if cmd in ("snap", "near"):
        x, z = float(sys.argv[3]), float(sys.argv[4])
        radius = float(sys.argv[5]) if len(sys.argv) > 5 else (30 if cmd == "snap" else 150)
        t = Topo(cfg, x, z, radius + 20)
        s = t.snap(x, z, radius)
        if not s:
            print(json.dumps({"found": False, "radius": radius}))
            return
        out = {"found": True, "x": round(s["x"], 1), "z": round(s["z"], 1), "dist": round(s["dist"], 1), "class": s["class"]}
        if cmd == "snap":
            out["axisBearing"] = round(bearing(s["axis"]) % 180, 1)
        print(json.dumps(out))
        return
    if cmd != "column":
        sys.exit(f"unknown command {cmd}")
    hx, hz, tx, tz = map(float, sys.argv[3:7])
    lens = [float(v) for v in sys.argv[7].split(",")]
    opts = {"--gap": 6.0, "--spawn-after": -1, "--spawn-gap": 22.0, "--crate-side": "right", "--crate-offset": 5.0}
    args = sys.argv[8:]
    for i in range(0, len(args), 2):
        k, v = args[i], args[i + 1]
        opts[k] = v if k == "--crate-side" else float(v)
    total = sum(lens) + opts["--gap"] * len(lens) + opts["--spawn-gap"] + 40
    t = Topo(cfg, hx, hz, total + 40)
    s = t.snap(hx, hz, 30)
    if not s:
        print(json.dumps({"error": "no road within 30 m of the head point"}))
        return
    fwd = np.array(s["axis"])
    if np.dot(fwd, [tx - s["x"], tz - s["z"]]) < 0:
        fwd = -fwd
    # keep the head where it was asked along the road, centred across it
    head = np.array([hx, hz])
    normal = np.array([fwd[1], -fwd[0]])
    pos = head + normal * float(np.dot(np.array([s["x"], s["z"]]) - head, normal))
    vehicles, crates, warnings, spawn = [], [], [], None
    side = 1 if opts["--crate-side"] == "right" else -1

    def place(p, f, cls):
        rot = round(bearing(f), 1)
        vehicles.append({"x": round(float(p[0]), 1), "z": round(float(p[1]), 1), "rotation": rot, "roadClass": cls})
        right = np.array([f[1], -f[0]])  # right of the heading (compass frame)
        cp = p + right * side * opts["--crate-offset"]
        crates.append({"x": round(float(cp[0]), 1), "z": round(float(cp[1]), 1), "rotation": rot})

    place(pos, fwd, s["class"])
    for i in range(1, len(lens)):
        need = lens[i - 1] / 2 + opts["--gap"] + lens[i] / 2
        gap_here = opts["--spawn-after"] == i - 1
        if gap_here:
            need += opts["--spawn-gap"]
        walked, cls = 0.0, s["class"]
        while walked < need - 1e-6:
            step = min(2.0, need - walked)
            cand = pos - fwd * step
            nxt = t.snap(*cand, 8)
            if not nxt:
                warnings.append(f"road lost behind vehicle {i - 1} — column stopped at {len(vehicles)} vehicles")
                break
            nf = np.array(nxt["axis"])
            if np.dot(nf, fwd) < 0:
                nf = -nf
            # correct ACROSS the road only — the along-road step always advances
            n = np.array([fwd[1], -fwd[0]])
            pos = cand + n * float(np.dot(np.array([nxt["x"], nxt["z"]]) - cand, n))
            walked += step
            fwd, cls = nf, nxt["class"]
            if gap_here and spawn is None and walked >= lens[i - 1] / 2 + opts["--gap"] / 2 + opts["--spawn-gap"] / 2:
                spawn = {"x": round(float(pos[0]), 1), "z": round(float(pos[1]), 1)}
        else:
            place(pos, fwd, cls)
            continue
        break
    classes = {v["roadClass"] for v in vehicles}
    if len(classes) > 1:
        warnings.append(f"column spans road classes {sorted(classes)} — check for a junction on the satellite render")
    print(json.dumps({"vehicles": vehicles, "crates": crates, "spawnPoint": spawn, "headSnapDist": round(s["dist"], 1), "warnings": warnings}, indent=1))


main()
