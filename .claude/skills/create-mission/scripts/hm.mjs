// Heightmap helper — the same .bin/.json pair and bilinear math the Builder's
// export uses (px/m = 1/cellSizeM; see web/src/lib/heightmap.ts), so heights
// here are the Y the generated mission gets.
//
//   node hm.mjs <terrain> h x,z[,r] ...            height + max delta over a ±r square (9 samples, default r=5)
//   node hm.mjs <terrain> peaks x0 z0 x1 z1 [n=12] [step=10]
//        local high points in the box, sorted by height, with prominence over
//        the ring 150 m around them — candidates for OPs, MG nests, bunkers
//   node hm.mjs <terrain> los x0,z0 x1,z1 [eye=1.7]
//        terrain line-of-sight between two points (eye height above ground)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { terrainConfig } from "./terrain.mjs";

export function sampler(terrainKey) {
  const t = terrainConfig(terrainKey);
  const meta = JSON.parse(readFileSync(t.heightmapMeta, "utf8"));
  const buf = readFileSync(t.heightmapBin);
  const u16 = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  const { widthPx, heightPx, minElevationM, heightScale, worldWidthM, worldHeightM } = meta;
  const s = 1 / meta.cellSizeM;
  const h = (x, z) => {
    if (x < 0 || z < 0 || x > worldWidthM || z > worldHeightM) return NaN;
    const fx = x * s, fy = z * s;
    const x0 = Math.min(widthPx - 1, Math.floor(fx)), y0 = Math.min(heightPx - 1, Math.floor(fy));
    const x1 = Math.min(widthPx - 1, x0 + 1), y1 = Math.min(heightPx - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    const v = (u16[y0 * widthPx + x0] * (1 - tx) + u16[y0 * widthPx + x1] * tx) * (1 - ty)
            + (u16[y1 * widthPx + x0] * (1 - tx) + u16[y1 * widthPx + x1] * tx) * ty;
    return minElevationM + v * heightScale;
  };
  const deltaOf = (pts) => {
    const ys = pts.map(([x, z]) => h(x, z)).filter(Number.isFinite);
    return ys.length ? Math.max(...ys) - Math.min(...ys) : NaN;
  };
  /** max height delta over a ±r square (corners, edge midpoints, centre) */
  const delta = (x, z, r) => {
    const pts = [];
    for (const dx of [-r, 0, r]) for (const dz of [-r, 0, r]) pts.push([x + dx, z + dz]);
    return deltaOf(pts);
  };
  /** max height delta across a rotated w×len footprint (compass yaw, local +Z = front) */
  const footprintDelta = (x, z, w, len, yaw = 0) => {
    const a = (yaw * Math.PI) / 180;
    const pts = [];
    for (const lx of [-w / 2, 0, w / 2])
      for (const lz of [-len / 2, 0, len / 2])
        pts.push([x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)]);
    return deltaOf(pts);
  };
  /** terrain line of sight between two points (eyes `eye` m above ground) */
  const los = (x0, z0, x1, z1, eye = 1.7) => {
    const a = h(x0, z0) + eye, b = h(x1, z1) + eye;
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.ceil(d / 5));
    let worst = { clear: Infinity, at: null };
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const clear = a + (b - a) * t - h(x, z);
      if (clear < worst.clear) worst = { clear, at: [Math.round(x), Math.round(z)] };
    }
    return { visible: worst.clear > 0, minClearance: +worst.clear.toFixed(1), at: worst.at, dist: Math.round(d) };
  };
  return { h, delta, footprintDelta, los, meta };
}

function peaks(S, x0, z0, x1, z1, n = 12, step = 10) {
  const cells = [];
  for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) cells.push([x, z, S.h(x, z)]);
  const R = 3 * step;
  const out = [];
  for (const [x, z, v] of cells) {
    if (!Number.isFinite(v) || v < 1) continue; // sea / shoreline
    let top = true;
    for (let dx = -R; dx <= R && top; dx += step)
      for (let dz = -R; dz <= R; dz += step) {
        if (!dx && !dz) continue;
        if (S.h(x + dx, z + dz) > v) { top = false; break; }
      }
    if (!top) continue;
    // prominence: height above the mean of a 150 m ring
    let ring = 0, k = 0;
    for (let a = 0; a < 360; a += 30) {
      const r = (a * Math.PI) / 180;
      const hv = S.h(x + 150 * Math.sin(r), z + 150 * Math.cos(r));
      if (Number.isFinite(hv)) { ring += Math.max(0, hv); k++; } // seabed counts as sea level
    }
    out.push({ x, z, h: +v.toFixed(1), prominence: +(v - ring / k).toFixed(1) });
  }
  // non-max suppression: plateaus yield clusters of equal cells — keep one per 80 m
  const kept = [];
  for (const p of out.sort((a, b) => b.prominence - a.prominence)) {
    if (kept.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 80)) kept.push(p);
    if (kept.length >= n) break;
  }
  return kept;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [terrain, cmd, ...args] = process.argv.slice(2);
  if (!terrain || !cmd) {
    console.log("usage: node hm.mjs <terrain> h x,z[,r] ... | peaks x0 z0 x1 z1 [n] [step] | los x0,z0 x1,z1 [eye]");
    process.exit(1);
  }
  const S = sampler(terrain);
  if (cmd === "h") {
    for (const a of args) {
      const [x, z, r = 5] = a.split(",").map(Number);
      console.log(`${x},${z}: h=${S.h(x, z).toFixed(1)} delta(±${r})=${S.delta(x, z, r).toFixed(2)}`);
    }
  } else if (cmd === "peaks") {
    const [x0, z0, x1, z1, n, step] = args.map(Number);
    for (const p of peaks(S, x0, z0, x1, z1, n || 12, step || 10)) console.log(`${p.x},${p.z}  h=${p.h}  +${p.prominence} m over 150 m ring`);
  } else if (cmd === "los") {
    const [a, b, eye] = args;
    const [x0, z0] = a.split(",").map(Number);
    const [x1, z1] = b.split(",").map(Number);
    console.log(JSON.stringify(S.los(x0, z0, x1, z1, eye ? Number(eye) : 1.7)));
  } else {
    console.log(`unknown command ${cmd}`);
    process.exit(1);
  }
}
