// Terrain geometry for the create-mission helpers, parsed from the web app's
// terrains.ts (the single source of tile/heightmap geometry — same light regex
// approach as generator/tools/build-terrain-thumbs.mjs, no TS toolchain).
//
//   node terrain.mjs            → table of every terrain
//   node terrain.mjs <key>      → JSON config for one terrain (used by render.py / road.py)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
export const PUBLIC = join(REPO, "web", "public");
const TERRAINS_TS = join(REPO, "web", "src", "lib", "terrains.ts");

const stripQuery = (s) => s.replace(/\?.*$/, "");
const tileDir = (pattern) => stripQuery(pattern).replace(/\/\{z\}.*$/, "");

export function listTerrains() {
  const src = readFileSync(TERRAINS_TS, "utf8");
  const body = src.slice(src.indexOf("TERRAIN_LIST"));
  return body
    .split(/\n\s*\{\s*\n\s*key:/)
    .slice(1)
    .map((raw) => {
      const b = "key:" + raw.split(/\n\s*\},?\s*\n/)[0];
      const str = (re) => (b.match(re) || [])[1];
      const sat = b.match(/sat:\s*\{\s*tilePattern:\s*"([^"]+)",\s*tileMaxZoom:\s*(\d+),\s*nativeZoom:\s*(\d+)/);
      const ws = b.match(/worldSize:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]/);
      return {
        key: str(/key:\s*"([^"]+)"/),
        label: str(/label:\s*"([^"]+)"/),
        worldSize: [Number(ws[1]), Number(ws[2])],
        heightmapBin: join(PUBLIC, stripQuery(str(/heightmapBin:\s*"([^"]+)"/))),
        heightmapMeta: join(PUBLIC, stripQuery(str(/heightmapMeta:\s*"([^"]+)"/))),
        // topo pyramid: 1 px = 1 m at tileMaxZoom
        topo: { dir: join(PUBLIC, tileDir(str(/\n\s*tilePattern:\s*"([^"]+)"/) ?? str(/tilePattern:\s*"([^"]+)"/))), maxZoom: Number(str(/\n\s*tileMaxZoom:\s*(\d+)/)), baseMpp: 1 },
        // satellite pyramid: 2^nativeZoom px per metre at its tileMaxZoom
        sat: sat ? { dir: join(PUBLIC, tileDir(sat[1])), maxZoom: Number(sat[2]), baseMpp: 1 / 2 ** Number(sat[3]) } : null,
        modded: /modded:\s*true/.test(b),
        workshopUrl: str(/workshopUrl:\s*"([^"]+)"/) ?? null,
      };
    });
}

export function terrainConfig(key) {
  const t = listTerrains().find((e) => e.key === key);
  if (!t) throw new Error(`unknown terrain "${key}" — run: node terrain.mjs`);
  return t;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const key = process.argv[2];
  if (key) console.log(JSON.stringify(terrainConfig(key)));
  else
    for (const t of listTerrains())
      console.log(`${t.key.padEnd(12)} ${t.label.padEnd(18)} ${t.worldSize.join("x").padEnd(12)} ${t.modded ? "modded" : "vanilla"}${t.sat ? "" : "  (no sat)"}`);
}
