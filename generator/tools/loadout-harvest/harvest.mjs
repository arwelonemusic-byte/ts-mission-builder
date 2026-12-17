// Loadout harvest: reads every playable kit (and every arsenal-pool item) out of
// the ENGINE and writes the data the web kit view uses.
//
// Why the engine: what a character actually carries is decided at spawn time —
// entries that do not fit are dropped, slots pre-fill themselves, capacities and
// item sizes have defaults the prefab text does not show (spike 2026-12-17).
//
//   node harvest.mjs sets                      list harvest sets and their state
//   node harvest.mjs build <set> [--bare]      write the throwaway TS_LoadoutHarvest addon
//                                              (--bare = without toolkit + core addons)
//   node harvest.mjs collect <set> [log] [--note "..."]
//                                              parse a Workbench console.log (default: newest
//                                              one containing a finished run) → web/public/data/kits,
//                                              and archive the raw run in input/loadout-harvest
//   node harvest.mjs recollect [set]           rebuild the data from the archived runs (no Workbench)
//
// One run: build → (mod sets: audit.mjs junction <id>) → open the addon's world
// Worlds/TS_LoadoutHarvest.ent in Workbench → Play → wait for "TSLS|END" in
// console.log → collect → delete the addon / junctions.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
const WB = "C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench";
const ADDON = join(WB, "addons", "TS_LoadoutHarvest");
const OUT = join(REPO, "web", "public", "data", "kits");
const ARCHIVE = join(REPO, "input", "loadout-harvest");
const REF = "D:/VSCode_dev/arma-reforger/reference";
const BASE_GAME = "58D0FB3206B6F859";
const lib = await import(pathToFileURL(join(REPO, "generator", "lib.mjs")).href);
const cat = await import(pathToFileURL(join(REPO, "generator", "catalogue.mjs")).href);
const { ARSENAL_POOL } = await import(pathToFileURL(join(REPO, "generator", "arsenal-pool.mjs")).href);

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--note");
const [CMD, SET, LOG] = positional;

// ---------- sets ----------
const rosterOf = (F) => (F.loadoutSets ? Object.values(F.loadoutSets).flat() : []);
const sameRoster = (a, b) => { const x = rosterOf(a).map((l) => l.prefab), y = new Set(rosterOf(b).map((l) => l.prefab)); return x.length === y.size && x.every((p) => y.has(p)); };
function harvestSets() {
  const sets = new Map(); const aliases = {};
  for (const [key, F] of Object.entries(cat.FACTIONS)) {
    if (!rosterOf(F).length) continue;
    // A pure reskin (same kit prefabs as its base faction) reuses the base faction's data.
    if (F.aliasOf && cat.FACTIONS[F.aliasOf] && sameRoster(F, cat.FACTIONS[F.aliasOf])) { aliases[key] = F.aliasOf; continue; }
    const id = F.mod ?? "vanilla";
    if (!sets.has(id)) sets.set(id, { id, factions: [], modDeps: F.mod ? cat.MODS[F.mod].dependencies : [] });
    sets.get(id).factions.push(key);
  }
  return { sets, aliases };
}
const { sets: SETS, aliases: ALIASES } = harvestSets();
const readIndex = () => (existsSync(join(OUT, "index.json")) ? JSON.parse(readFileSync(join(OUT, "index.json"), "utf8")) : { version: 1, factions: {}, sets: {} });

if (CMD === "sets") {
  const index = readIndex();
  for (const s of SETS.values()) console.log(`${s.id.padEnd(12)} ${s.factions.join(", ").padEnd(40)} ${index.sets[s.id] ? `harvested ${index.sets[s.id].harvested}${index.sets[s.id].note ? ` (${index.sets[s.id].note})` : ""}` : "NOT HARVESTED"}`);
  console.log("aliases:", Object.entries(ALIASES).map(([a, b]) => `${a} → ${b}`).join(", ") || "none");
  process.exit(0);
}
const set = SETS.get(SET);
if (CMD !== "recollect" && (!set || (CMD !== "build" && CMD !== "collect"))) { console.error("usage: harvest.mjs sets | build <set> [--bare] | collect <set> [log] [--note text] | recollect [set]\nsets: " + [...SETS.keys()].join(", ")); process.exit(1); }

const guidOf = (ref) => (String(ref).match(/^\{([0-9A-Fa-f]{16})\}/) ?? [])[1]?.toUpperCase() ?? null;
const fileOf = (ref) => String(ref).split("/").pop();

// ---------- build ----------
if (CMD === "build") {
  const kitRefs = [...new Set(set.factions.flatMap((k) => rosterOf(cat.FACTIONS[k]).map((l) => l.prefab)))];
  const itemRefs = [...new Set([...ARSENAL_POOL, ...cat.CORE_ARSENAL_POOL, ...(cat.MOD_ARSENAL_POOLS[set.id] ?? [])].map((i) => i.ref))];
  const deps = [BASE_GAME, ...(flag("--bare") ? [] : [cat.K.TOOLKIT, ...cat.CORE_ADDONS.map((a) => a.guid)]), ...set.modDeps];
  const files = new Map();
  const list = (arr) => arr.map((r) => `  "${r}"`).join("\n");
  files.set("addon.gproj", `GameProject {\n ID "TSLoadoutHarvest"\n GUID "7A10AD0057EEEE01"\n TITLE "TS Loadout Harvest"\n Dependencies {\n${deps.map((d) => `  "${d}"`).join("\n")}\n }\n Configurations {\n${["PC", "XBOX_ONE", "XBOX_SERIES", "PS4", "PS5", "HEADLESS"].map((p) => `  GameProjectConfig ${p} {\n  }`).join("\n")}\n }\n}\n`);
  files.set("Worlds/TS_LoadoutHarvest.ent", `SubScene {\n Parent "${cat.TERRAINS.arland.parent}"\n}\n`);
  files.set("Worlds/TS_LoadoutHarvest.ent.meta", lib.meta("ENTResourceClass", "7A10AD0057EEEE02", "Worlds/TS_LoadoutHarvest.ent"));
  files.set("Worlds/TS_LoadoutHarvest_Layers/default.layer", `TS_LoadoutHarvestRunner Runner {\n coords 1500 40 2500\n m_aCharacters {\n${list(kitRefs)}\n }\n m_aItems {\n${list(itemRefs)}\n }\n}\n`);
  files.set("scripts/Game/TS_LoadoutHarvest/TS_LoadoutHarvestRunner.c", readFileSync(join(HERE, "TS_LoadoutHarvestRunner.c"), "utf8"));
  if (existsSync(ADDON)) rmSync(ADDON, { recursive: true, force: true });
  for (const [rel, text] of files) { const p = join(ADDON, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.replace(/\r\n/g, "\n")); }
  console.log(`set ${set.id}: ${kitRefs.length} kits (${set.factions.join(", ")}), ${itemRefs.length} items`);
  console.log(`addon → ${ADDON}\ndependencies: ${deps.join(" ")}`);
  if (set.modDeps.length) console.log(`mod set: run  node .claude/skills/addon-audit/scripts/audit.mjs junction ${set.id}  before launching Workbench (and --remove afterwards)`);
  process.exit(0);
}

// ---------- item names ----------
// The runner logs the raw display name (a "#Key", a literal, or "#Key literal");
// string tables from every extracted addon resolve it to EN and RU. The base
// game is merged last so a mod can never shadow a vanilla key here.
function parseStringTable(path) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/); const ids = [], texts = [];
  let mode = "seek-ids", bucket = null, continuing = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (mode === "seek-ids") { if (line === "Ids {") { mode = "collect"; bucket = ids; } continue; }
    if (mode === "seek-texts") { if (line === "Texts {") { mode = "collect"; bucket = texts; } continue; }
    if (mode === "collect") {
      if (!continuing && line === "}") { mode = bucket === ids ? "seek-texts" : "done"; bucket = null; continue; }
      const hasCont = line.endsWith("\\"); const body = hasCont ? line.slice(0, -1).trimEnd() : line;
      const first = body.indexOf("\""), last = body.lastIndexOf("\"");
      const content = first !== -1 && last > first ? body.slice(first + 1, last) : body;
      if (continuing) bucket[bucket.length - 1] += "\n" + content; else bucket.push(content);
      continuing = hasCont;
    }
  }
  return ids.length === texts.length ? new Map(ids.map((id, i) => [id, texts[i]])) : new Map();
}
const resolvers = {};
function resolverFor(locale) {
  if (resolvers[locale]) return resolvers[locale];
  const table = new Map();
  const roots = readdirSync(REF).filter((d) => d !== "ReforgerData" && !d.startsWith("_") && existsSync(join(REF, d, "Language")));
  for (const root of [...roots, "ReforgerData"]) for (const f of readdirSync(join(REF, root, "Language"))) if (f.endsWith("." + locale + ".conf")) for (const [k, v] of parseStringTable(join(REF, root, "Language", f))) table.set(k.toLowerCase(), v);
  const one = (key) => { const direct = table.get(key.toLowerCase()); if (direct !== undefined) return direct; const sp = key.indexOf(" "); if (sp > 0) { const base = table.get(key.slice(0, sp).toLowerCase()); if (base !== undefined) return base + key.slice(sp); } return undefined; };
  return (resolvers[locale] = (raw) => {
    if (!raw) return undefined; if (!raw.includes("#")) return raw.trim() || undefined;
    let text = raw.startsWith("#") ? one(raw.slice(1)) ?? one(raw) : raw;
    if (text === undefined) return undefined;
    for (let i = 0; i < 3 && text.includes("#"); i++) text = text.replace(/#([A-Za-z0-9_-]+)/g, (m, k) => one(k) ?? one("#" + k) ?? m);
    return text.includes("#") ? undefined : text.trim() || undefined;
  });
}

// ---------- collect ----------
function newestFinishedLog() {
  const dir = join(WB, "logs");
  const cands = readdirSync(dir).map((d) => join(dir, d, "console.log")).filter((p) => existsSync(p)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const p of cands.slice(0, 6)) { const t = readFileSync(p, "utf8"); if (t.includes("TSLS|END")) return { path: p, text: t }; }
  throw new Error("no recent console.log with a finished run (TSLS|END)");
}
function collect(set, LOG, fromArchive) {
let source;
if (LOG) { const buf = readFileSync(LOG); source = { path: LOG, text: (LOG.endsWith(".gz") ? gunzipSync(buf) : buf).toString("utf8") }; } else source = newestFinishedLog();

const metaLine = source.text.match(/TSLSMETA\|([^|\r\n]*)\|([^\r\n]*)/);
const en = resolverFor("en_us"), ru = resolverFor("ru_ru");
const r3 = (n) => Math.round(n * 1000) / 1000;
const vecOf = (s) => (s ? s.replace(/[<>]/g, "").split(",").map((x) => r3(+x)) : null);
// item table shared by the whole set; nodes reference it by index
const items = []; const itemIdx = new Map(); const classes = []; const classIdx = new Map(); const unresolved = new Set();
const cls = (name) => { if (!classIdx.has(name)) { classIdx.set(name, classes.length); classes.push(name); } return classIdx.get(name); };
function item(f, at) { // f = split line, at = index of the prefab field
  const ref = f[at]; let i = itemIdx.get(ref);
  if (i === undefined) {
    i = items.length; itemIdx.set(ref, i);
    const rec = { r: ref, v: r3(+f[at + 1]), w: r3(+f[at + 2]), d: vecOf(f[at + 3]), t: f[at + 6] || "NONE" };
    const raw = f.slice(at + 7).join("|"); const nameEn = en(raw), nameRu = ru(raw);
    if (nameEn) rec.n = nameEn; else if (raw) unresolved.add(raw);
    if (nameRu && nameRu !== nameEn) rec.nr = nameRu;
    items.push(rec);
  }
  return { i, totVol: r3(+f[at + 4]), totW: r3(+f[at + 5]) };
}
const UTILITY = /^(SCR_HandSlotStorageComponent|SCR_IdentityItemStorageComponent|SCR_SalineStorageComponent|SCR_TourniquetStorageComponent)$/;
const owners = new Map(); // tag → { root, nodes: Map(path → node), storages: Map(path#k → storage) }
const characters = new Map(); const measured = new Map(); let finished = false; let spawnFails = 0;
for (const raw of source.text.split(/\r?\n/)) {
  const at = raw.indexOf("TSLS|"); if (at < 0) continue; const f = raw.slice(at).split("|");
  if (f[1] === "END") { finished = true; continue; }
  if (f[1] === "A") {
    if (f[4] === "SPAWNFAIL") { spawnFails++; continue; }
    const it = item(f, 3); const root = { i: it.i }; const o = { root, nodes: new Map([["", root]]), storages: new Map() };
    owners.set("A" + f[2], o); measured.set(f[3], root); continue;
  }
  if (f[1] === "C") {
    if (f[5] === "SPAWNFAIL") { spawnFails++; continue; }
    if (f[3] !== "1") continue;
    const root = {}; owners.set(`C${f[2]}.1`, { root, nodes: new Map([["", root]]), storages: new Map() }); characters.set(f[4], root); continue;
  }
  if (f[1] !== "S" && f[1] !== "L") continue;
  const o = owners.get(f[2]); if (!o) continue;
  if (f[1] === "S") {
    const node = o.nodes.get(f[3]); if (!node) continue;
    const st = { c: cls(f[4]), cap: [r3(+f[7]), ...(vecOf(f[9]) ?? [0, 0, 0]), r3(+f[10])], p: +f[11], n: [] };
    (node.s ??= []).push(st); o.storages.set(f[3] + "#" + f[5], st); continue;
  }
  const st = o.storages.get(f[3] + "#" + f[4]); if (!st) continue;
  const slot = {}; if (f[6]) slot.k = f[6];
  if (f[7]) {
    const it = item(f, 7); slot.i = it.i; slot.tw = it.totW; slot.tv = it.totVol;
    o.nodes.set((f[3] ? f[3] + "/" : "") + f[6] + "/" + fileOf(f[7]), slot);
  }
  st.n.push(slot);
}
if (!finished) throw new Error(`${source.path}: run did not finish (no TSLS|END)`);
// tidy: drop empty utility storages; leaf totals move to the item table when they differ from the item's own
function tidy(node) {
  if (node.s) {
    node.s = node.s.filter((st) => !(UTILITY.test(classes[st.c]) && st.n.every((x) => x.i === undefined)));
    for (const st of node.s) for (const x of st.n) tidy(x);
    if (!node.s.length) delete node.s;
  }
  if (node.i !== undefined) {
    const leaf = !node.s || node.s.every((st) => st.n.every((x) => x.i === undefined));
    const rec = items[node.i];
    if (leaf && node.tw !== undefined) { if (Math.abs(node.tw - rec.w) > 0.0005) rec.tw = node.tw; if (Math.abs(node.tv - rec.v) > 0.05) rec.tv = node.tv; }
    delete node.tw; delete node.tv;
  }
}
for (const root of [...characters.values(), ...measured.values()]) tidy(root);

const byGuid = new Map([...characters].map(([ref, root]) => [guidOf(ref), root]));
const today = metaLine?.[1] || (fromArchive ? statSync(LOG).mtime : new Date()).toISOString().slice(0, 10);
const note = opt("--note") ?? (metaLine?.[2] || null);
if (!fromArchive) {
  mkdirSync(ARCHIVE, { recursive: true });
  const lines = source.text.split(/\r?\n/).filter((l) => l.includes("TSLS|")).map((l) => l.slice(l.indexOf("TSLS|")));
  writeFileSync(join(ARCHIVE, set.id + ".txt.gz"), gzipSync(["TSLSMETA|" + today + "|" + (note ?? ""), ...lines].join("\n")));
}
mkdirSync(OUT, { recursive: true });
const index = readIndex();
// Per-file item tables: only the items a file references, re-indexed.
function pack(roots) {
  const map = new Map(); const table = [];
  const remap = (node) => { if (node.i !== undefined) { if (!map.has(node.i)) { map.set(node.i, table.length); table.push(items[node.i]); } node = { ...node, i: map.get(node.i) }; } if (node.s) node.s = node.s.map((st) => ({ ...st, n: st.n.map(remap) })); return node; };
  const out = Object.fromEntries(Object.entries(roots).map(([k, root]) => [k, remap(root)]));
  return { table, out };
}
let total = 0;
for (const key of set.factions) {
  const roster = rosterOf(cat.FACTIONS[key]); const kits = {}; const missing = [];
  for (const l of roster) { const root = byGuid.get(guidOf(l.prefab)); if (root) kits[l.prefab] = root; else missing.push(l.name); }
  const { table, out } = pack(kits);
  writeFileSync(join(OUT, `${key}.json`), JSON.stringify({ version: 1, faction: key, set: set.id, harvested: today, classes, items: table, kits: out }));
  index.factions[key] = { file: `${key}.json`, set: set.id, kits: Object.keys(kits).length, ...(missing.length ? { missing } : {}) };
  total += Object.keys(kits).length;
  console.log(`${key}: ${Object.keys(kits).length}/${new Set(roster.map((l) => l.prefab)).size} kits${missing.length ? `, MISSING: ${missing.join(", ")}` : ""}`);
}
for (const [alias, base] of Object.entries(ALIASES)) if (index.factions[base]) index.factions[alias] = { ...index.factions[base], aliasOf: base };
if (measured.size) {
  const { table, out } = pack(Object.fromEntries(measured));
  writeFileSync(join(OUT, `items-${set.id}.json`), JSON.stringify({ version: 1, set: set.id, harvested: today, classes, items: table, measured: out }));
}
index.sets[set.id] = { harvested: today, factions: set.factions, kits: total, items: measured.size, ...(note ? { note } : {}) };
writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 1) + "\n");
console.log(`set ${set.id}: ${total} kits, ${measured.size} measured items, ${spawnFails} spawn failures, ${unresolved.size} unresolved item names — from ${source.path}`);
if (flag("--names") && unresolved.size) console.log("  unresolved: " + [...unresolved].slice(0, 40).join(" | "));
}

// ---------- dispatch (after every helper above is initialised) ----------
if (CMD === "collect") collect(set, LOG ?? null, false);
if (CMD === "recollect") {
  for (const s of SETS.values()) { if (SET && s.id !== SET) continue; const a = join(ARCHIVE, s.id + ".txt.gz"); if (existsSync(a)) collect(s, a, true); else console.log(s.id + ": no archived run"); }
}
