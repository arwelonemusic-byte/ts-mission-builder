// Loadout harvest: reads every playable kit (and every arsenal-pool item) out of
// the ENGINE and writes the data the web kit view / editor uses.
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
//                                              finished run) → web/public/data/kits, and archive
//                                              the raw run in input/loadout-harvest
//   node harvest.mjs recollect [set]           rebuild the data from the archived runs (no Workbench)
//   node harvest.mjs verify-build <set> [--fuzz N] [--gear N] [--weapons N]
//                                              write the same addon with EDITED kit prefabs instead:
//                                              per kit one no-op edit (re-emits what the game gives)
//                                              and N random valid edits (default 2)
//   node harvest.mjs verify-collect <set> [log]
//                                              compare what the engine spawned for those prefabs
//                                              with what the kit model predicted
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
const { makeFlattener } = await import(pathToFileURL(join(HERE, "prefabText.mjs")).href);
// Extraction folders (under REF) a set's kit prefabs and their parents can live in, besides the base game.
const RHS_DUMPS = ["RHS Status Quo", "RHS Status Quo - Content Pack 01", "RHS Status Quo - Content Pack 02"];
// Measure characters (see the build command): vanilla US rifleman + ALICE medium pack; the GUIDs are the
// rifleman's inherited InitialInventoryItems members (ACE Medical adds none to it).
const MEASURE_BASE = "{26A9756790131354}Prefabs/Characters/Factions/BLUFOR/US_Army/Character_US_Rifleman.et";
const MEASURE_PACK = "{06B68C58B72EAAC6}Prefabs/Items/Equipment/Backpacks/Backpack_ALICE_Medium.et";
const MEASURE_TARGET = "Back/Backpack_ALICE_Medium.et";
const MEASURE_BLANK = ["5D7CAAFB9235E902", "5D7CAAFB9235E903", "7A13C0A0F1A85003", "7A13C0A0F1A85004", "54A49B42D138207E", "5538C040738A83D1", "5538C040737C0BE0"];
const DUMPS = { vanilla: [], rhs: RHS_DUMPS, uk: ["British Forces"], bundeswehr: ["Bundeswehr Mod"], arma2: [...RHS_DUMPS, "Arma II Factions"], sfs: [...RHS_DUMPS, "SFS US Loadout"], sfsrf: [...RHS_DUMPS, "SFS RF Loadout"], sfsfia: [...RHS_DUMPS, "SFS FIA Loadout"], tfturrets: ["Tactical Flava - Core", "Tactical Flava - Turrets"], koket: ["Koket Camera"] };

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith("--") && !["--note", "--fuzz", "--show", "--gear", "--weapons", "--with"].includes(args[i - 1]));
const [CMD, SET, LOG] = positional;
const guidOf = (ref) => (String(ref).match(/^\{([0-9A-Fa-f]{16})\}/) ?? [])[1]?.toUpperCase() ?? null;
const fileOf = (ref) => String(ref).split("/").pop();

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
  // an equipment mod has an item pool and no faction: its set measures the pool only (no kits)
  for (const [id, em] of Object.entries(cat.EQUIPMENT_MODS ?? {})) if (cat.MOD_ARSENAL_POOLS[id] && !sets.has(id)) sets.set(id, { id, factions: [], modDeps: em.dependencies });
  return { sets, aliases };
}
const { sets: SETS, aliases: ALIASES } = harvestSets();
const readIndex = () => (existsSync(join(OUT, "index.json")) ? JSON.parse(readFileSync(join(OUT, "index.json"), "utf8")) : { version: 1, factions: {}, sets: {}, arsenals: {} });
const kitRefsOf = (set) => [...new Set(set.factions.flatMap((k) => rosterOf(cat.FACTIONS[k]).map((l) => l.prefab)))];
const depsOf = (set) => [BASE_GAME, ...(flag("--bare") ? [] : [cat.K.TOOLKIT, ...cat.CORE_ADDONS.map((a) => a.guid)]), ...set.modDeps];

// ---------- the throwaway addon ----------
function writeAddon(set, characters, items, extraFiles = new Map(), probes = []) {
  const deps = depsOf(set);
  const files = new Map(extraFiles);
  const list = (arr) => arr.map((r) => `  "${r}"`).join("\n");
  files.set("addon.gproj", `GameProject {\n ID "TSLoadoutHarvest"\n GUID "7A10AD0057EEEE01"\n TITLE "TS Loadout Harvest"\n Dependencies {\n${deps.map((d) => `  "${d}"`).join("\n")}\n }\n Configurations {\n${["PC", "XBOX_ONE", "XBOX_SERIES", "PS4", "PS5", "HEADLESS"].map((p) => `  GameProjectConfig ${p} {\n  }`).join("\n")}\n }\n}\n`);
  files.set("Worlds/TS_LoadoutHarvest.ent", `SubScene {\n Parent "${cat.TERRAINS.arland.parent}"\n}\n`);
  files.set("Worlds/TS_LoadoutHarvest.ent.meta", lib.meta("ENTResourceClass", "7A10AD0057EEEE02", "Worlds/TS_LoadoutHarvest.ent"));
  files.set("Worlds/TS_LoadoutHarvest_Layers/default.layer", `TS_LoadoutHarvestRunner Runner {\n coords 1500 40 2500\n m_iBatch 12\n m_iWaitFrames 4\n m_aCharacters {\n${list(characters)}\n }\n${items.length ? ` m_aItems {\n${list(items)}\n }\n` : ""}${probes.length ? ` m_aProbes {\n${list(probes)}\n }\n` : ""}}\n`);
  files.set("scripts/Game/TS_LoadoutHarvest/TS_LoadoutHarvestRunner.c", readFileSync(join(HERE, "TS_LoadoutHarvestRunner.c"), "utf8"));
  if (existsSync(ADDON)) rmSync(ADDON, { recursive: true, force: true });
  for (const [rel, text] of files) { const p = join(ADDON, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.replace(/\r\n/g, "\n")); }
  console.log(`addon → ${ADDON}\ndependencies: ${deps.join(" ")}`);
  if (set.modDeps.length) console.log(`mod set: run  node .claude/skills/addon-audit/scripts/audit.mjs junction ${set.id}  before launching Workbench (and --remove afterwards)`);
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

// ---------- run parsing ----------
function readRun(path) {
  if (path) { const buf = readFileSync(path); return { path, text: (path.endsWith(".gz") ? gunzipSync(buf) : buf).toString("utf8") }; }
  const dir = join(WB, "logs");
  const cands = readdirSync(dir).map((d) => join(dir, d, "console.log")).filter((p) => existsSync(p)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const p of cands.slice(0, 6)) { const t = readFileSync(p, "utf8"); if (t.includes("TSLS|END")) return { path: p, text: t }; }
  throw new Error("no recent console.log with a finished run (TSLS|END)");
}
const UTILITY = /^(SCR_HandSlotStorageComponent|SCR_IdentityItemStorageComponent|SCR_SalineStorageComponent|SCR_TourniquetStorageComponent)$/;
const r3 = (n) => Math.round(n * 1000) / 1000;
const vecOf = (s) => (s ? s.replace(/[<>]/g, "").split(",").map((x) => r3(+x)) : null);
/** → { characters: Map(ref → tree root), measured: Map(ref → node), items, classes, unresolved, spawnFails }.
 * The runner prints depth-first (a slot's L line, then that item's own S/F/L lines), so a path
 * always refers to the most recent item logged under it — duplicates (two flares in one bag) stay apart. */
function parseRun(source) {
  const en = resolverFor("en_us"), ru = resolverFor("ru_ru");
  const items = []; const itemIdx = new Map(); const classes = []; const classIdx = new Map(); const unresolved = new Set();
  const cls = (name) => { if (!classIdx.has(name)) { classIdx.set(name, classes.length); classes.push(name); } return classIdx.get(name); };
  // An item reports its real size only while it sits in a storage (standalone, a size derived from
  // dimensions or the mesh is the raw 100 cm3 / 10x10x10 default). A record measured outside a
  // storage carries u: 1 and is replaced by the first in-storage sighting.
  const item = (f, at, inStorage) => { // f = split line, at = index of the prefab field
    const ref = f[at]; let i = itemIdx.get(ref);
    if (i !== undefined && items[i].u && inStorage) { const rec = items[i]; rec.v = r3(+f[at + 1]); rec.w = r3(+f[at + 2]); rec.d = vecOf(f[at + 3]); rec.t = f[at + 6] || "NONE"; delete rec.u; }
    if (i === undefined) {
      i = items.length; itemIdx.set(ref, i);
      const rec = { r: ref, v: r3(+f[at + 1]), w: r3(+f[at + 2]), d: vecOf(f[at + 3]), t: f[at + 6] || "NONE" };
      const raw = f.slice(at + 7).join("|"); const nameEn = en(raw), nameRu = ru(raw);
      if (nameEn) rec.n = nameEn; else if (raw) unresolved.add(raw);
      if (nameRu && nameRu !== nameEn) rec.nr = nameRu;
      items.push(rec);
    }
    return { i, totVol: r3(+f[at + 4]), totW: r3(+f[at + 5]) };
  };
  const declared = new Map(); // measure index → { strategy, volume } the prefab declares (Z lines)
  const measureIdx = new Map(); // measure index → item index
  const cargoSeen = new Map(); // character ref → [{ path, ref, booked, dims }] items sitting in a cargo storage, with the space the storage booked
  const owners = new Map(); // tag → { root, nodes: Map(path → node), storages: Map(path#k → storage) }
  const characters = new Map(); const measured = new Map(); let finished = false; let spawnFails = 0;
  for (const raw of source.text.split(/\r?\n/)) {
    const at = raw.indexOf("TSLS|"); if (at < 0) continue; const f = raw.slice(at).split("|");
    if (f[1] === "END") { finished = true; continue; }
    if (f[1] === "A") {
      if (f[4] === "SPAWNFAIL") { spawnFails++; continue; }
      const it = item(f, 3, false); const root = { i: it.i, tw: it.totW, tv: it.totVol }; measureIdx.set(f[2], it.i);

      owners.set("A" + f[2], { root, nodes: new Map([["", root]]), storages: new Map() }); measured.set(f[3], root); continue;
    }

    if (f[1] === "Z") { declared.set(f[2], { strategy: +f[3], volume: r3(+f[4]) }); continue; }
    if (f[1] === "C") {
      if (f[5] === "SPAWNFAIL") { spawnFails++; continue; }
      if (f[3] !== "1") continue;
      const root = {}; owners.set(`C${f[2]}.1`, { root, nodes: new Map([["", root]]), storages: new Map(), ref: f[4] }); characters.set(f[4], root); continue;
    }
    if (f[1] === "E") { // an effective InitialInventoryItems member of the prefab: E|idx|guid (always empty)|target|purpose|count
      const root = owners.get(`C${f[2]}.1`)?.root; if (root) (root.entries ??= []).push({ target: f[4], purpose: +f[5], items: [] }); continue;
    }
    if (f[1] === "EI") { const list = owners.get(`C${f[2]}.1`)?.root.entries; if (list?.length) list[list.length - 1].items.push(f[4]); continue; }
    if (f[1] === "F") { // slot source data: F|tag|path|k|slot|enabled|prefill|allowed|compatible
      const st = owners.get(f[2])?.storages.get(f[3] + "#" + f[4]); if (!st) continue;
      const types = [...new Set([f[8], f[9]].flatMap((x) => (x && x !== "?" ? x.split(",") : [])).filter(Boolean))];
      (st.f ??= new Map()).set(f[5], { enabled: f[6] !== "false" && f[6] !== "0", prefill: !!f[7], types });
      continue;
    }
    if (f[1] !== "S" && f[1] !== "L") continue;
    const o = owners.get(f[2]); if (!o) continue;
    if (f[1] === "S") {
      const node = o.nodes.get(f[3]); if (!node) continue;
      const st = { c: cls(f[4]), cap: [r3(+f[7]), ...(vecOf(f[9]) ?? [0, 0, 0]), r3(+f[10])], p: +f[11], n: [] };
      (node.s ??= []).push(st); o.storages.set(f[3] + "#" + f[5], st);
      if (o.ref && /(Universal|Filtered)InventoryStorageComponent$/.test(f[4]) && +f[7] > 1) st.booked = r3(+f[8]); // occupied space, read back by collect for measure characters
      continue;
    }
    const st = o.storages.get(f[3] + "#" + f[4]); if (!st) continue;
    const slot = {}; if (f[6]) slot.k = f[6];
    const def = st.f?.get(f[6]);
    if (def) { slot.f = def.types; if (def.prefill && def.enabled) slot.pf = 1; if (!def.enabled) slot.en = 0; }
    if (f[7]) {
      const it = item(f, 7, true); slot.i = it.i; slot.tw = it.totW; slot.tv = it.totVol;
      if (o.ref && st.booked !== undefined) { if (!cargoSeen.has(o.ref)) cargoSeen.set(o.ref, []); cargoSeen.get(o.ref).push({ path: f[3], ref: f[7], booked: st.booked, dims: vecOf(f[10]) }); }
      o.nodes.set((f[3] ? f[3] + "/" : "") + f[6] + "/" + fileOf(f[7]), slot);
    }
    st.n.push(slot);
  }
  if (!finished) throw new Error(`${source.path}: run did not finish (no TSLS|END)`);
  // tidy: drop empty utility storages; totals of a full leaf (a loaded magazine) and of an item
  // measured on its own (a weapon with its default attachments) move to the item table
  const tidy = (node, standalone) => {
    if (node.s) {
      node.s = node.s.filter((st) => !(UTILITY.test(classes[st.c]) && st.n.every((x) => x.i === undefined)));
      for (const st of node.s) { delete st.f; delete st.booked; }
      for (const st of node.s) for (const x of st.n) tidy(x, false);
      if (!node.s.length) delete node.s;
    }
    if (node.i !== undefined) {
      const leaf = !node.s || node.s.every((st) => st.n.every((x) => x.i === undefined));
      const rec = items[node.i];
      if ((leaf || standalone) && node.tw !== undefined) { if (Math.abs(node.tw - rec.w) > 0.0005) rec.tw = node.tw; if (Math.abs(node.tv - rec.v) > 0.05) rec.tv = node.tv; }
      delete node.tw; delete node.tv;
    }
  };
  for (const root of characters.values()) tidy(root, false);
  for (const root of measured.values()) tidy(root, true);
  // rv = the volume the prefab declares (the 100 cm3 default included), when larger than what the item
  // reports. An item sized by its dimensions is booked at either figure when a character spawns (a
  // 1 cm3 patch took 100 cm3 of a jacket in three random edits), so the validator counts the larger.
  for (const [m, decl] of declared) { const rec = items[measureIdx.get(m)]; if (!rec) continue; delete rec.rv; if (decl.volume > rec.v + 0.05) rec.rv = decl.volume; }
  // g = gear with its own cargo space, slots or pouches. The editor never offers it as loose cargo: the
  // one random edit the engine did not honour had a pouch lying inside another pouch.
  for (const root of measured.values()) if ((root.s ?? []).some((st) => /(Universal|Filtered)InventoryStorageComponent$|EquipmentStorageComponent$|NodeStorageComponent$/.test(classes[st.c]))) items[root.i].g = 1;
  return { characters, measured, items, itemIdx, classes, unresolved, spawnFails, cargoSeen };
}
/** ref → the first capture of `pattern` found up the prefab's parent chain, read from prefab text across
 * the extraction roots; null when the chain has none. Used for two attributes the engine itself decides
 * by: a weapon's WeaponSlotType (which weapon slot it goes in) and a piece of clothing's loadout AreaType
 * (which worn slot it goes in). */
function makeSlotTyper(roots, pattern = /^\s*WeaponSlotType\s+"([^"]*)"/m, depthOnly = null) {
  // depthOnly: accept the attribute only at that brace depth. A piece of gear names its own loadout area on
  // its cloth component (entity > components > component = depth 3); the patch and pouch slots it carries
  // name THEIR areas deeper down, and a prefab that inherits its own area lists only those.
  const find = (text) => {
    if (depthOnly === null) return text.match(pattern)?.[1] ?? null;
    let depth = 0;
    for (const line of text.split(/\r?\n/)) {
      if (depth === depthOnly) { const m = line.match(pattern); if (m) return m[1]; }
      const bare = line.replace(/"[^"]*"/g, "");
      depth += (bare.match(/\{/g)?.length ?? 0) - (bare.match(/\}/g)?.length ?? 0);
    }
    return null;
  };
  const cache = new Map();
  const typeOf = (ref, depth = 0) => {
    const path = String(ref).replace(/^\{[0-9A-Fa-f]{16}\}/, ""); const key = path.toLowerCase();
    if (cache.has(key)) return cache.get(key);
    let out = null; let parent = null;
    // a mod can override a vanilla prefab at the same path: the last root that sets the attribute wins
    for (const root of depth > 25 ? [] : [...roots].reverse()) {
      const file = join(root, path); if (!existsSync(file)) continue;
      const text = readFileSync(file, "utf8");
      const m = find(text); if (m !== null) { out = m; break; }
      parent ??= text.match(/^\s*\w+\s*:\s*"([^"]+)"\s*\{/m)?.[1] ?? null;
    }
    if (out === null && parent) out = typeOf(parent, depth + 1);
    cache.set(key, out); return out;
  };
  return typeOf;
}
/** Re-indexes trees against a per-file item table holding only what they reference. */
function pack(run, roots) {
  const map = new Map(); const table = [];
  const remap = (node) => { if (node.i !== undefined) { if (!map.has(node.i)) { map.set(node.i, table.length); table.push(run.items[node.i]); } node = { ...node, i: map.get(node.i) }; } if (node.s) node.s = node.s.map((st) => ({ ...st, n: st.n.map(remap) })); return node; };
  const out = Object.fromEntries(Object.entries(roots).map(([k, root]) => [k, remap(root)]));
  return { table, out };
}

// ---------- collect ----------
function collect(set, logPath, fromArchive) {
  const source = readRun(logPath);
  const run = parseRun(source);
  const metaLine = source.text.match(/TSLSMETA\|([^|\r\n]*)\|([^\r\n]*)/);
  const today = metaLine?.[1] || (fromArchive ? statSync(logPath).mtime : new Date()).toISOString().slice(0, 10);
  const note = opt("--note") ?? (metaLine?.[2] || null);
  if (!fromArchive) {
    mkdirSync(ARCHIVE, { recursive: true });
    const lines = source.text.split(/\r?\n/).filter((l) => l.includes("TSLS|")).map((l) => l.slice(l.indexOf("TSLS|")));
    writeFileSync(join(ARCHIVE, set.id + ".txt.gz"), gzipSync(["TSLSMETA|" + today + "|" + (note ?? ""), ...lines].join("\n")));
  }
  // Measure characters → per pool item: ev = the space the pack booked for it, cd = the size it reports
  // in there, nc = it did not go into the pack at all (the editor never offers such an item as cargo).
  const measureFile = join(ARCHIVE, `measure-${set.id}.json`); let measuredIn = 0, refused = 0;
  if (existsSync(measureFile)) {
    const seenByGuid = new Map([...run.cargoSeen].map(([ref, list]) => [guidOf(ref), list]));
    const spawned = new Set([...run.characters.keys()].map(guidOf));
    const idxByGuid = new Map([...run.itemIdx].map(([ref, i]) => [guidOf(ref), i]));
    for (const m of JSON.parse(readFileSync(measureFile, "utf8"))) {
      if (!spawned.has(guidOf(m.ref))) continue;
      const i = idxByGuid.get(guidOf(m.item)); if (i === undefined) continue;
      const hit = seenByGuid.get(guidOf(m.ref))?.find((x) => x.path === MEASURE_TARGET && guidOf(x.ref) === guidOf(m.item));
      const rec = run.items[i]; delete rec.ev; delete rec.cd; delete rec.nc;
      if (hit) { measuredIn++; if (Math.abs(hit.booked - rec.v) > 0.05) rec.ev = hit.booked; if (hit.dims && JSON.stringify(hit.dims) !== JSON.stringify(rec.d)) rec.cd = hit.dims; } else { refused++; rec.nc = 1; }
    }
  }
  mkdirSync(OUT, { recursive: true });
  const index = readIndex();
  const byGuid = new Map([...run.characters].map(([ref, root]) => [guidOf(ref), root]));
  // Entry GUIDs come from prefab text and count only when the flattened entry list equals the engine's.
  const roots = ["ReforgerData", ...(DUMPS[set.id] ?? [])].map((d) => join(REF, d));
  const overlays = flag("--bare") ? [] : ["ACE Core", "ACE Medical Core"].map((d) => join(REF, d)); // + the toolkit, which overrides no character
  // with and without the overlays: an override applies by GUID, and a loadout pack's prefab that shares a
  // vanilla path under its own GUID (the SFS medic) does not get ACE's medic override; the engine decides
  const flatteners = [overlays, []].flatMap((ov) => ["layered", "last"].map((policy) => makeFlattener(roots, policy, ov)));
  // The engine drops a listed item whose resource does not exist (Bundeswehr's base loadout names one), so a
  // text-side item no kit of the run reports at all is left out of the comparison.
  const alive = new Set([...run.characters.values()].flatMap((root) => (root.entries ?? []).flatMap((e) => e.items.map((r) => guidOf(r) ?? r.toLowerCase()))));
  const entryKey = (e, text) => `${e.target}|${e.purpose}|${e.items.map((r) => guidOf(r) ?? r.toLowerCase()).filter((g) => !text || alive.has(g)).join(",")}`;
  const sameEntries = (a, b) => a.length === b.length && a.map((e) => entryKey(e, true)).sort().join("\n") === b.map((e) => entryKey(e, false)).sort().join("\n");
  const unverified = [];
  const entryGuids = (ref, root) => {
    const engine = root.entries; delete root.entries; if (!engine) return;
    for (const flat of flatteners) { const text = flat(ref); if (text && sameEntries(text, engine) && text.every((e) => /^[0-9A-F]{16}$/i.test(e.guid))) { root.e = text.map((e) => e.guid.toUpperCase()); return; } }
    unverified.push(fileOf(ref));
  };
  // Arsenal weapons: every pool weapon the run measured on its own, under the weapon slot type its prefab
  // declares — the weapon editor offers them besides the weapons kits carry. A weapon spawned on its own
  // reports the same attachments and loaded magazine as one in a character's slot (compared below).
  const slotType = makeSlotTyper(roots);
  const poolEntry = new Map([...ARSENAL_POOL, ...cat.CORE_ARSENAL_POOL, ...(cat.MOD_ARSENAL_POOLS[set.id] ?? [])].map((i) => [i.ref, i]));
  const SLOT_TYPES = new Set(Object.values(lib.WEAPON_SLOTS).map((w) => w.type));
  const poolWeapons = {}; let poolWeaponCount = 0;
  for (const [ref, root] of run.measured) {
    const entry = poolEntry.get(ref); if (!entry || !(/^WEAPON/.test(entry.mode ?? "") || /THROWABLE$/.test(entry.type ?? ""))) continue;
    const type = slotType(ref); if (!SLOT_TYPES.has(type)) continue;
    poolWeapons[`${type}|${ref}`] = root; poolWeaponCount++;
  }
  // Arsenal gear: every pool piece of clothing, vest or pack the run measured on its own, under the worn
  // slot its loadout area belongs to. It arrives as the engine spawned it alone: its pouches, slots and
  // what its own prefab puts in them, and nothing a character's entries would add.
  const AREA_SLOT = { LoadoutHeadCoverArea: "Hat", LoadoutJacketArea: "Jacket", LoadoutArmoredVestSlotArea: "ArmoredVest", LoadoutPantsArea: "Pants", LoadoutBootsArea: "Boots", LoadoutBackpackArea: "Back", LoadoutVestArea: "Vest", LoadoutHandwearSlotArea: "HandWear" };
  const areaOf = makeSlotTyper(roots, /^\s*AreaType\s+(\w+)/, 3);
  const wornSlotOf = (ref) => AREA_SLOT[areaOf(ref)] ?? null;
  const CARGO_RE = /(Universal|Filtered)InventoryStorageComponent$/, PARTS_RE = /NodeStorageComponent$/;
  // what the gear is by itself: storages, capacities, slots, pouches and prefilled items — not the loose
  // contents a character's entries put in
  const shapeOf = (node) => (node.s ?? []).map((st) => { const parts = PARTS_RE.test(run.classes[st.c]); return [run.classes[st.c], st.cap, st.p, st.n.filter((x) => parts || x.k !== undefined || x.pf).map((x) => [x.k ?? "", x.f ?? null, x.pf ?? 0, (parts || x.pf) && x.i !== undefined ? run.items[x.i].r : "", parts && x.i !== undefined ? shapeOf(x) : null])]; });
  const looseIn = (node) => (node.s ?? []).flatMap((st) => { const parts = PARTS_RE.test(run.classes[st.c]); return st.n.flatMap((x) => (x.i === undefined ? [] : parts ? looseIn(x) : x.pf ? [] : [run.items[x.i].r])); });
  const poolGear = {}; let poolGearCount = 0; const gearOwnLoose = [];
  for (const [ref, root] of run.measured) {
    if (!poolEntry.has(ref)) continue;
    const slot = wornSlotOf(ref); if (!slot) continue;
    const loose = looseIn(root); if (loose.length) { gearOwnLoose.push(`${fileOf(ref)} (${loose.map(fileOf).join(", ")})`); continue; }
    poolGear[`@${slot}|${ref}`] = root; poolGearCount++;
  }
  const gearChecks = { slotted: 0, slotDiffers: [], same: 0, shapeDiffers: [] };
  // Arsenal equipment: pool items of a type one of the character's own equipment slots allows (the slot's
  // type filter as the engine reports it on the kits: binoculars and rangefinders, watches).
  const equipTypes = new Map();
  for (const root of run.characters.values()) for (const st of root.s ?? []) { if (run.classes[st.c] !== "SCR_EquipmentStorageComponent") continue; for (const x of st.n) if (lib.EQUIPMENT_SLOTS[x.k] && x.f?.length) { if (!equipTypes.has(x.k)) equipTypes.set(x.k, new Set()); for (const t of x.f) equipTypes.get(x.k).add(t); } }
  const poolEquipment = {}; let poolEquipmentCount = 0;
  for (const [ref, root] of run.measured) { if (!poolEntry.has(ref)) continue; for (const [slot, types] of equipTypes) if (types.has(run.items[root.i].t)) { poolEquipment[`%${slot}|${ref}`] = root; poolEquipmentCount++; } }
  const deepRefs = (node) => (node.s ?? []).flatMap((st) => st.n.filter((x) => x.i !== undefined).flatMap((x) => [run.items[x.i].r, ...deepRefs(x)])).sort().join("\n");
  const weaponChecks = { typed: 0, typeDiffers: [], same: 0, treeDiffers: [] };
  let total = 0, withEntries = 0;
  for (const key of set.factions) {
    const roster = rosterOf(cat.FACTIONS[key]); const kits = {}; const missing = [];
    for (const l of roster) { const root = byGuid.get(guidOf(l.prefab)); if (root) { if (!kits[l.prefab]) entryGuids(l.prefab, root); kits[l.prefab] = root; if (root.e) withEntries++; } else missing.push(l.name); }
    // cross-checks on the weapons the kits carry: text slot type vs the slot the engine has them in, and
    // the tree in a character's slot vs the same weapon measured on its own
    for (const root of Object.values(kits)) for (const st of root.s ?? []) { if (run.classes[st.c] !== "EquipedWeaponStorageComponent") continue; for (const x of st.n) {
      if (x.i === undefined) continue; const ref = run.items[x.i].r; const want = lib.WEAPON_SLOTS[x.k]?.type; const text = slotType(ref);
      if (text !== null) { weaponChecks.typed++; if (text !== want && !weaponChecks.typeDiffers.includes(`${fileOf(ref)}: text ${text}, slot ${want}`)) weaponChecks.typeDiffers.push(`${fileOf(ref)}: text ${text}, slot ${want}`); }
      const alone = run.measured.get(ref); if (alone) { if (deepRefs(alone) === deepRefs(x)) weaponChecks.same++; else if (!weaponChecks.treeDiffers.includes(fileOf(ref))) weaponChecks.treeDiffers.push(fileOf(ref)); }
    } }
    // the same two cross-checks for worn gear: text slot vs the slot a kit wears the piece in, and the
    // piece's own make-up on a character vs measured alone
    for (const root of Object.values(kits)) for (const st of root.s ?? []) { if (run.classes[st.c] !== "SCR_CharacterInventoryStorageComponent") continue; for (const x of st.n) {
      if (x.i === undefined) continue; const ref = run.items[x.i].r; const text = wornSlotOf(ref);
      if (text !== null) { gearChecks.slotted++; const d = `${fileOf(ref)}: text ${text}, slot ${x.k}`; if (text !== x.k && !gearChecks.slotDiffers.includes(d)) gearChecks.slotDiffers.push(d); }
      const alone = run.measured.get(ref); if (alone) { if (JSON.stringify(shapeOf(alone)) === JSON.stringify(shapeOf(x))) gearChecks.same++; else if (!gearChecks.shapeDiffers.includes(fileOf(ref))) gearChecks.shapeDiffers.push(fileOf(ref)); }
    } }
    const { table, out } = pack(run, { ...kits, ...poolWeapons, ...poolGear, ...poolEquipment });
    const weapons = {}; const gear = {}; const equipment = {};
    for (const k of Object.keys(poolEquipment)) { (equipment[k.slice(1, k.indexOf("|"))] ??= []).push(out[k]); delete out[k]; }
    for (const k of Object.keys(poolWeapons)) { (weapons[k.slice(0, k.indexOf("|"))] ??= []).push(out[k]); delete out[k]; }
    for (const k of Object.keys(poolGear)) { (gear[k.slice(1, k.indexOf("|"))] ??= []).push(out[k]); delete out[k]; }
    writeFileSync(join(OUT, `${key}.json`), JSON.stringify({ version: 1, faction: key, set: set.id, harvested: today, classes: run.classes, items: table, kits: out, ...(poolWeaponCount ? { weapons } : {}), ...(poolGearCount ? { gear } : {}), ...(poolEquipmentCount ? { equipment } : {}) }));
    index.factions[key] = { file: `${key}.json`, set: set.id, kits: Object.keys(kits).length, ...(missing.length ? { missing } : {}) };
    total += Object.keys(kits).length;
    console.log(`${key}: ${Object.keys(kits).length}/${new Set(roster.map((l) => l.prefab)).size} kits${missing.length ? `, MISSING: ${missing.join(", ")}` : ""}`);
  }
  for (const [alias, base] of Object.entries(ALIASES)) if (index.factions[base]) index.factions[alias] = { ...index.factions[base], aliasOf: base };
  // every pool item measured on its own: the flat table the editor adds items from
  if (run.measured.size) writeFileSync(join(OUT, `items-${set.id}.json`), JSON.stringify({ version: 1, set: set.id, harvested: today, items: [...run.measured.values()].map((root) => run.items[root.i]) }));
  index.sets[set.id] = { harvested: today, factions: set.factions, kits: total, items: run.measured.size, editable: withEntries, ...(note ? { note } : {}) };
  // The mod's arsenal as a file of its own, for kits of OTHER sets (the Loadouts tab adds it when the mod is
  // ticked): the mod's own pool items and pieces, plus what differs from the vanilla run once the mod is
  // loaded: item records (overrides) and the make-up of base-game pieces. lib.withArsenals merges it.
  let arsenalNote = "";
  if (cat.MOD_ARSENAL_POOLS[set.id] && run.measured.size) {
    // by GUID throughout: a mod that overrides a base-game prefab may spell the path differently (RHS has
    // the vanilla RPG-7 with sight as "…_pgo7.et"), and the engine reports the mod's spelling
    const id = (ref) => guidOf(ref) ?? ref;
    const baseIds = new Set([...ARSENAL_POOL, ...cat.CORE_ARSENAL_POOL].map((i) => id(i.ref)));
    const owned = (ref) => poolEntry.has(ref) && !baseIds.has(id(ref));
    const sigOf = (classes, items) => { const sig = (node) => [node.k ?? "", node.f ?? null, node.pf ?? 0, node.en ?? 1, node.i !== undefined ? id(items[node.i].r) : "", (node.s ?? []).map((st) => [classes[st.c], st.cap, st.p, st.n.map(sig)])]; return (node) => JSON.stringify(sig(node)); };
    const bare = (it) => { const { r, n, nr, ...rest } = it; return JSON.stringify(rest); };
    // the vanilla run is the yardstick; without it only the mod's own items are written
    const vanillaFile = index.sets.vanilla?.factions?.[0] && existsSync(join(OUT, index.sets.vanilla.factions[0] + ".json")) ? JSON.parse(readFileSync(join(OUT, index.sets.vanilla.factions[0] + ".json"), "utf8")) : null;
    const vanillaItems = existsSync(join(OUT, "items-vanilla.json")) ? new Map(JSON.parse(readFileSync(join(OUT, "items-vanilla.json"), "utf8")).items.map((it) => [id(it.r), bare(it)])) : null;
    const baseSig = new Map();
    if (vanillaFile) { const sig = sigOf(vanillaFile.classes, vanillaFile.items); for (const name of ["weapons", "gear", "equipment"]) for (const [group, nodes] of Object.entries(vanillaFile[name] ?? {})) for (const node of nodes) baseSig.set(`${name}|${group}|${id(vanillaFile.items[node.i].r)}`, sig(node)); }
    const runSig = sigOf(run.classes, run.items);
    const roots = {}; const counts = { weapons: 0, gear: 0, equipment: 0, changed: 0 };
    for (const [name, table, skip] of [["weapons", poolWeapons, 0], ["gear", poolGear, 1], ["equipment", poolEquipment, 1]]) for (const [k, node] of Object.entries(table)) {
      const group = k.slice(skip, k.indexOf("|")); const ref = k.slice(k.indexOf("|") + 1);
      const changed = !owned(ref) && vanillaFile && baseSig.get(`${name}|${group}|${id(ref)}`) !== runSig(node);
      if (!owned(ref) && !changed) continue;
      roots[`S|${name}|${group}|${ref}`] = node; counts[name]++; if (changed) counts.changed++;
    }
    const poolRefs = []; const overrideRefs = [];
    for (const [ref, node] of run.measured) {
      if (!poolEntry.has(ref)) continue;
      if (owned(ref)) { roots["P|" + ref] = { i: node.i }; poolRefs.push(ref); }
      else if (vanillaItems?.has(id(ref)) && vanillaItems.get(id(ref)) !== bare(run.items[node.i])) { roots["O|" + ref] = { i: node.i }; overrideRefs.push(ref); }
    }
    const { table, out } = pack(run, roots);
    const sections = { weapons: {}, gear: {}, equipment: {} };
    for (const k of Object.keys(roots)) { if (k[0] !== "S") continue; const [, name, group] = k.split("|", 3); (sections[name][group] ??= []).push(out[k]); }
    const file = `arsenal-${set.id}.json`;
    writeFileSync(join(OUT, file), JSON.stringify({ version: 1, set: set.id, harvested: today, classes: run.classes, items: table, pool: poolRefs.map((r) => out["P|" + r].i), overrides: overrideRefs.map((r) => out["O|" + r].i), ...sections }));
    (index.arsenals ??= {})[set.id] = { file, harvested: today, items: poolRefs.length, weapons: counts.weapons, gear: counts.gear, equipment: counts.equipment, overrides: overrideRefs.length };
    arsenalNote = `  arsenal file for other factions' kits: ${poolRefs.length} own items, ${counts.weapons} weapons, ${counts.gear} worn pieces, ${counts.equipment} equipment-slot items; changed against the vanilla run: ${overrideRefs.length} item records, ${counts.changed} base-game pieces${vanillaFile && vanillaItems ? "" : " (NO vanilla data to compare with: collect vanilla first)"}`;
  }
  writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 1) + "\n");
  console.log(`  arsenal weapons: ${poolWeaponCount} (${Object.entries(Object.keys(poolWeapons).reduce((n, k) => { const t = k.slice(0, k.indexOf("|")); n[t] = (n[t] ?? 0) + 1; return n; }, {})).map(([t, n]) => `${t} ${n}`).join(", ")}); kit weapons: slot type from text agrees for ${weaponChecks.typed - weaponChecks.typeDiffers.length}/${weaponChecks.typed} sightings${weaponChecks.typeDiffers.length ? ` — DIFFERS: ${weaponChecks.typeDiffers.join("; ")}` : ""}; tree in a slot = tree measured alone for ${weaponChecks.same} sightings${weaponChecks.treeDiffers.length ? `, DIFFERS for ${weaponChecks.treeDiffers.join(", ")}` : ""}`);
  console.log(`  arsenal equipment: ${Object.entries(Object.keys(poolEquipment).reduce((n, k) => { const t = k.slice(1, k.indexOf("|")); n[t] = (n[t] ?? 0) + 1; return n; }, {})).map(([t, n]) => `${t} ${n}`).join(", ") || "none"} (types ${[...equipTypes].map(([k, v]) => `${k}: ${[...v].join("/")}`).join("; ")})`);
  console.log(`  arsenal gear: ${poolGearCount} (${Object.entries(Object.keys(poolGear).reduce((n, k) => { const t = k.slice(1, k.indexOf("|")); n[t] = (n[t] ?? 0) + 1; return n; }, {})).map(([t, n]) => `${t} ${n}`).join(", ")}); kit gear: slot from text agrees for ${gearChecks.slotted - gearChecks.slotDiffers.length}/${gearChecks.slotted} sightings${gearChecks.slotDiffers.length ? ` — DIFFERS: ${gearChecks.slotDiffers.slice(0, 8).join("; ")}` : ""}; make-up on a character = measured alone for ${gearChecks.same} sightings${gearChecks.shapeDiffers.length ? `, DIFFERS for ${gearChecks.shapeDiffers.length}: ${gearChecks.shapeDiffers.slice(0, 10).join(", ")}` : ""}${gearOwnLoose.length ? `; left out (the piece brings loose contents of its own): ${gearOwnLoose.slice(0, 6).join("; ")}${gearOwnLoose.length > 6 ? ` … +${gearOwnLoose.length - 6}` : ""}` : ""}`);
  if (arsenalNote) console.log(arsenalNote);
  if (unverified.length) console.log(`  entry GUIDs NOT verified (kit stays view-only): ${unverified.slice(0, 12).join(", ")}${unverified.length > 12 ? ` … +${unverified.length - 12}` : ""}`);
  console.log(`set ${set.id}: ${total} kits (${withEntries} editable: entry GUIDs verified against the engine), ${run.measured.size} measured items, ${measuredIn + refused ? `${measuredIn} measured in a pack + ${refused} that do not go in, ` : ""}${run.spawnFails} spawn failures, ${run.unresolved.size} unresolved item names — from ${source.path}`);
  if (flag("--names") && run.unresolved.size) console.log("  unresolved: " + [...run.unresolved].slice(0, 40).join(" | "));
}

// ---------- verification of the kit model + emission against the engine ----------
// --with a,b: the arsenals of other mods merged in, as the Loadouts tab does for the mods ticked on the
// Mission tab. The run then loads those mods too, and the swap cases use THEIR pieces only.
const loadArsenals = (ids) => ids.map((id) => { const p = join(OUT, `arsenal-${id}.json`); if (!existsSync(p)) { console.error(`no arsenal file for "${id}" (collect that set first)`); process.exit(1); } return JSON.parse(readFileSync(p, "utf8")); });
const loadKitFiles = (set, arsenals = []) => set.factions.map((k) => lib.withArsenals(JSON.parse(readFileSync(join(OUT, `${k}.json`), "utf8")), arsenals));
function lookupFor(set, files, arsenals = []) {
  const table = new Map();
  const pool = join(OUT, `items-${set.id}.json`);
  if (existsSync(pool)) for (const it of lib.withArsenalItems(JSON.parse(readFileSync(pool, "utf8")).items, arsenals)) table.set(it.r, it);
  // what the web editor offers (kits.ts loadPoolItems): measured pool items only, never an item known
  // just from a kit (a pouch with its radio inside has no standalone record)
  table.addable = [...table.values()].filter((it) => it.v >= 0 && !it.nc && !it.g);
  for (const f of files) for (const it of f.items) if (!table.has(it.r)) table.set(it.r, it);
  return table;
}
function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A random edit that the model accepts: drop some items, then add whatever random pool items still fit. */
function fuzzEdit(file, kitRef, table, rnd, gear = {}) {
  const lookup = (ref) => table.get(ref);
  const pool = table.addable;
  const edit = { ...gear };
  const containers = lib.kitContainers(file, kitRef, gear);
  // pouches before the gear they hang on: a vest's own weight limit counts its pouches' final contents
  for (const c of [...containers].reverse()) {
    const base = lib.baselineContents(c);
    const next = { c: base.c.filter(() => rnd() > 0.4), s: base.s.filter(() => rnd() > 0.4) };
    const hanging = lib.hangingWeight(containers, c, (p) => edit[p] ?? lib.baselineContents(containers.find((x) => x.path === p)), lookup);
    if (c.bag) for (let n = 0; n < 14; n++) { const it = pool[Math.floor(rnd() * pool.length)]; if (lib.canAdd(c, next, "c", it.r, lookup, hanging)) next.c.push(it.r); }
    const typed = c.slots.filter((s) => !s.prefilled && s.mode && s.types !== null);
    if (typed.length) {
      const fits = pool.filter((it) => typed.some((s) => lib.slotAccepts(c, s, it, it.r)));
      for (let n = 0; n < 8 && fits.length; n++) { const it = fits[Math.floor(rnd() * fits.length)]; if (lib.canAdd(c, next, "s", it.r, lookup, hanging)) next.s.push(it.r); }
    }
    edit[c.path] = next;
  }
  return edit;
}
/** Swap cases for worn gear or weapons. Every distinct (slot, piece) of a file is used in turn, so each
 * piece gets carried by several different kits; random = up to three slots swapped at once. */
const gearCycler = (file, keep) => swapCycler(file, lib.kitGearOptions, lib.gearKey, (slot) => slot, keep);
// a weapon is tried once per slot TYPE, the two long-gun slots taking turns (they differ only in where the
// weapon hangs), so every weapon of a large pool gets a turn in one run
const weaponCycler = (file, keep) => swapCycler(file, lib.kitWeaponOptions, lib.weaponKey, (slot) => lib.WEAPON_SLOTS[slot].type, keep);
const equipmentCycler = (file, keep) => swapCycler(file, lib.kitEquipmentOptions, lib.equipmentKey, (slot) => slot, keep);
function swapCycler(file, optionsOf, keyOf, groupOf, keep = () => true) {
  const byKey = new Map();
  for (const kitRef of Object.keys(file.kits)) for (const s of optionsOf(file, kitRef)) for (const o of s.options) { if (!keep(o)) continue; const k = groupOf(s.slot) + "|" + o.ref; if (!byKey.has(k)) byKey.set(k, { option: o, slots: [] }); const e = byKey.get(k); if (!e.slots.includes(s.slot)) e.slots.push(s.slot); }
  const pairs = [...byKey.values()].map((e, n) => ({ slot: e.slots[n % e.slots.length], option: e.option }));
  let at = 0;
  const swap = (o) => ({ g: o.ref, ...(o.from ? { from: o.from } : {}) });
  return {
    pairs: pairs.length,
    next(kitRef) {
      const base = new Map(optionsOf(file, kitRef).map((s) => [s.slot, s.base]));
      for (let n = 0; n < pairs.length; n++) { const pr = pairs[(at + n) % pairs.length]; if (base.has(pr.slot) && base.get(pr.slot) !== pr.option.ref) { at = (at + n + 1) % pairs.length; return { [keyOf(pr.slot)]: swap(pr.option) }; } }
      return null;
    },
    random(kitRef, rnd) {
      const slots = optionsOf(file, kitRef).filter((s) => s.options.length > 1); if (!slots.length) return null;
      const edit = {}; const count = 1 + Math.floor(rnd() * Math.min(3, slots.length));
      for (const s of slots.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).slice(0, count).map((x) => x[1])) { const other = s.options.filter((o) => o.ref !== s.base); const kept = other.filter(keep); const opts = kept.length ? kept : other; edit[keyOf(s.slot)] = swap(opts[Math.floor(rnd() * opts.length)]); }
      return edit;
    },
  };
}
function verifyBuild(set) {
  const withIds = (opt("--with") ?? "").split(",").filter(Boolean); const arsenals = loadArsenals(withIds);
  // with other mods: only their pieces get swap turns (the set's own were verified in its own run)
  const foreign = new Set(arsenals.flatMap((a) => ["weapons", "gear", "equipment"].flatMap((name) => Object.values(a[name] ?? {}).flat().map((node) => a.items[node.i].r))));
  const keep = withIds.length ? (o) => foreign.has(o.ref) : undefined;
  const files = loadKitFiles(set, arsenals); const table = lookupFor(set, files, arsenals); const lookup = (ref) => table.get(ref);
  const fuzz = Number(opt("--fuzz") ?? 2); const gearOpt = opt("--gear"); const weaponOpt = opt("--weapons"); const rnd = mulberry32(20261217);
  const cases = []; const prefabs = new Map(); let skipped = 0;
  const add = (file, kitRef, kind, edit) => {
    const plan = lib.kitEmission(file, kitRef, edit, lookup);
    const [kit] = lib.editedKitPrefabs([{ base: kitRef, ...plan }], `verify-${cases.length}`);
    const path = `Prefabs/TS_KitVerify/${String(cases.length).padStart(4, "0")}_${fileOf(kit.path)}`;
    prefabs.set(path, kit.content); prefabs.set(path + ".meta", lib.meta("EntityTemplateResourceClass", kit.guid, path));
    cases.push({ ref: `{${kit.guid}}${path}`, faction: file.faction, base: kitRef, kind, edit });
  };
  for (const file of files) { const cycler = gearCycler(file, keep); const weapons = weaponCycler(file, keep); const equipment = equipmentCycler(file, keep);
    // default: as many weapon swaps per kit as it takes to give every weapon of the file a turn (3 at least)
    const editableKits = Object.values(file.kits).filter((k) => k.e).length;
    const weaponCases = weaponOpt !== null ? Number(weaponOpt) : Math.max(3, Math.ceil(weapons.pairs / Math.max(1, editableKits)));
    const equipCases = Math.max(withIds.length ? 1 : 2, Math.ceil(equipment.pairs / Math.max(1, editableKits)));
    const gearCases = gearOpt !== null ? Number(gearOpt) : Math.max(3, Math.ceil(cycler.pairs / Math.max(1, editableKits)));
    for (const kitRef of Object.keys(file.kits)) {
    if (!file.kits[kitRef].e) { skipped++; continue; }
    // weapon = one weapon slot swapped; mixed = up to three weapon slots and up to three gear slots swapped
    // at once and every container then edited at random
    // equip = one of the character's own equipment slots (binoculars, watch) changed or emptied
    for (let n = 0; n < equipCases; n++) { const e = equipment.next(kitRef); if (e) add(file, kitRef, "equip", e); }
    for (let n = 0; n < weaponCases; n++) { const w = weapons.next(kitRef); if (w) add(file, kitRef, "weapon", w); }
    if (weaponCases > 0) { const w = weapons.random(kitRef, rnd); if (w) add(file, kitRef, "mixed", fuzzEdit(file, kitRef, table, rnd, { ...w, ...(cycler.random(kitRef, rnd) ?? {}), ...(equipment.random(kitRef, rnd) ?? {}) })); }
    // gear = one slot swapped, the new piece packed as its donor carries it; gearfuzz = up to three slots
    // swapped at once and every container then edited at random
    // an arsenal piece (no donor kit) arrives empty, so its case also packs it at random: that is the only
    // run in which the engine sees contents in a piece no kit wears
    for (let n = 0; n < gearCases; n++) { const g = cycler.next(kitRef); if (!g) continue; if (Object.values(g)[0].from || !Object.values(g)[0].g) add(file, kitRef, "gear", g); else add(file, kitRef, "gearfuzz", fuzzEdit(file, kitRef, table, rnd, g)); }
    if (gearCases > 0) { const g = cycler.random(kitRef, rnd); if (g) add(file, kitRef, "gearfuzz", fuzzEdit(file, kitRef, table, rnd, g)); }
    // no-op = re-emit what the game gives; empty = every container emptied (any inherited entry that was
    // NOT blanked shows up); then the random edits
    const emptied = Object.fromEntries(lib.kitContainers(file, kitRef).map((c) => [c.path, { c: [], s: [] }]));
    for (let n = -1; n <= fuzz; n++) add(file, kitRef, n === -1 ? "empty" : n === 0 ? "no-op" : "fuzz", n === -1 ? emptied : n === 0 ? {} : fuzzEdit(file, kitRef, table, rnd));
  } }
  const modOf = (id) => cat.MODS[id] ?? cat.EQUIPMENT_MODS[id];
  writeAddon({ ...set, modDeps: [...new Set([...set.modDeps, ...withIds.flatMap((id) => modOf(id).dependencies)])] }, cases.map((c) => c.ref), [], prefabs);
  if (withIds.length) console.log(`also junction: ${withIds.join(", ")}`);
  mkdirSync(ARCHIVE, { recursive: true });
  writeFileSync(join(ARCHIVE, `verify-${set.id}.json`), JSON.stringify(withIds.length ? { with: withIds, cases } : cases));
  console.log(`set ${set.id}${withIds.length ? ` + ${withIds.join(" + ")}` : ""}: ${cases.length} edited prefabs (${cases.filter((c) => c.kind === "no-op").length} no-op, ${cases.filter((c) => c.kind === "empty").length} emptied, ${cases.filter((c) => c.kind === "fuzz").length} random, ${cases.filter((c) => c.kind === "gear").length} gear swaps, ${cases.filter((c) => c.kind === "gearfuzz").length} gear swaps with random contents, ${cases.filter((c) => c.kind === "weapon").length} weapon swaps, ${cases.filter((c) => c.kind === "mixed").length} weapon + gear swaps with random contents, ${cases.filter((c) => c.kind === "equip").length} equipment slot changes)${skipped ? `, ${skipped} kits skipped (no entry GUIDs — re-harvest first)` : ""}`);
}
function verifyCollect(set, logPath) {
  const source = readRun(logPath); const run = parseRun(source);
  const stored = JSON.parse(readFileSync(join(ARCHIVE, `verify-${set.id}.json`), "utf8"));
  const cases = Array.isArray(stored) ? stored : stored.cases; const withIds = Array.isArray(stored) ? [] : stored.with;
  const files = new Map(loadKitFiles(set, loadArsenals(withIds)).map((f) => [f.faction, f]));
  const byGuid = new Map([...run.characters].map(([ref, root]) => [guidOf(ref), root]));
  const g = (refs) => refs.map((r) => guidOf(r) ?? r).sort();
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  // everything the tree holds outside the editable containers: worn gear and its pouches, weapons with
  // their attachments, the character's own equipment slots — never the contents of a bag or gear slot
  const outside = (file, root) => {
    const out = []; const cls = (st) => file.classes[st.c] ?? "";
    const deep = (node) => { for (const st of node.s ?? []) for (const x of st.n) if (x.i !== undefined) { out.push(file.items[x.i].r); deep(x); } };
    const gear = (node) => { for (const st of node.s ?? []) { if (/(Universal|Filtered)InventoryStorageComponent$|EquipmentStorageComponent$/.test(cls(st))) continue; for (const x of st.n) if (x.i !== undefined) { out.push(file.items[x.i].r); gear(x); } } };
    for (const st of root.s ?? []) for (const x of st.n) if (x.i !== undefined) { out.push(file.items[x.i].r); if (cls(st) === "SCR_CharacterInventoryStorageComponent") gear(x); else deep(x); }
    return out;
  };
  const names = new Map(); const nameOf = (id) => names.get(id) ?? id;
  const tally = { "no-op": [0, 0], empty: [0, 0], fuzz: [0, 0], gear: [0, 0], gearfuzz: [0, 0], weapon: [0, 0], mixed: [0, 0], equip: [0, 0] }; const badGear = new Map(); const missingItems = new Map(); const problems = []; let missing = 0; let addedItems = 0, removedItems = 0;
  for (const cs of cases) {
    const root = byGuid.get(guidOf(cs.ref)); if (!root) { missing++; continue; }
    const file = files.get(cs.faction);
    const actualFile = { classes: run.classes, items: run.items, kits: { [cs.ref]: root } };
    const expected = lib.expectedContents(file, cs.base, cs.edit);
    const actual = Object.fromEntries((lib.kitContainers(actualFile, cs.ref) ?? []).map((c) => [c.path, { c: [...(c.bag?.items ?? []), ...(c.bag?.fixed ?? [])], s: c.slots.filter((s) => s.item).map((s) => s.item) }]));
    const diffs = [];
    // worn gear, slot by slot (a swap the engine did not honour shows here first)
    const wornNow = new Map(lib.kitGear(actualFile, cs.ref, undefined).map((x) => [x.slot, x.ref]));
    for (const x of lib.kitGear(file, cs.base, cs.edit)) if ((guidOf(x.ref) ?? "") !== (guidOf(wornNow.get(x.slot) ?? "") ?? "")) { diffs.push(`worn ${x.slot}: expected ${fileOf(x.ref) || "(nothing)"}, engine ${fileOf(wornNow.get(x.slot) ?? "") || "(nothing)"}`); if (x.swapped) badGear.set(`${x.slot} → ${fileOf(x.ref) || "(nothing)"}`, (badGear.get(`${x.slot} → ${fileOf(x.ref) || "(nothing)"}`) ?? 0) + 1); }
    // the character's own equipment slots
    const equipNow = new Map(lib.kitEquipment(actualFile, cs.ref, undefined).map((x) => [x.slot, x.ref]));
    for (const x of lib.kitEquipment(file, cs.base, cs.edit)) if ((guidOf(x.ref) ?? "") !== (guidOf(equipNow.get(x.slot) ?? "") ?? "")) { const what = `${x.slot} → ${fileOf(x.ref) || "(nothing)"}`; diffs.push(`equipment ${x.slot}: expected ${fileOf(x.ref) || "(nothing)"}, engine ${fileOf(equipNow.get(x.slot) ?? "") || "(nothing)"}`); if (x.swapped) badGear.set(what, (badGear.get(what) ?? 0) + 1); }
    // weapons, slot by slot
    const heldNow = new Map(lib.kitWeapons(actualFile, cs.ref, undefined).map((x) => [x.slot, x.ref]));
    for (const x of lib.kitWeapons(file, cs.base, cs.edit)) if ((guidOf(x.ref) ?? "") !== (guidOf(heldNow.get(x.slot) ?? "") ?? "")) { const what = `${lib.WEAPON_SLOTS[x.slot]?.kind ?? x.slot} → ${fileOf(x.ref) || "(nothing)"}`; diffs.push(`weapon ${lib.WEAPON_SLOTS[x.slot]?.kind ?? x.slot}: expected ${fileOf(x.ref) || "(nothing)"}, engine ${fileOf(heldNow.get(x.slot) ?? "") || "(nothing)"}`); if (x.swapped) badGear.set(what, (badGear.get(what) ?? 0) + 1); }
    for (const path of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
      const e = expected[path] ?? { c: [], s: [] }, a = actual[path] ?? { c: [], s: [] };
      if (!same(g(e.c), g(a.c))) { const left = [...a.c]; const miss = e.c.filter((r) => { const i = left.findIndex((x) => guidOf(x) === guidOf(r)); if (i >= 0) { left.splice(i, 1); return false; } return true; }); for (const r of miss) missingItems.set(fileOf(r), (missingItems.get(fileOf(r)) ?? 0) + 1); diffs.push(`${path} cargo: expected ${e.c.length}, engine ${a.c.length} — dropped: ${miss.map(fileOf).join(", ")}${left.length ? ` | unexpected: ${left.map(fileOf).join(", ")}` : ""}`); }
      if (!same(g(e.s), g(a.s))) diffs.push(`${path} slots: expected ${e.s.map(fileOf).sort().join(",")} | engine ${a.s.map(fileOf).sort().join(",")}`);
    }
    { const want = outside(file, lib.resolveKit(file, cs.base, cs.edit)), got = outside(actualFile, root);
      for (const r of [...want, ...got]) names.set(guidOf(r) ?? r, fileOf(r));
      if (!same(g(want), g(got))) { const left = g(got); const miss = g(want).filter((x) => { const i = left.indexOf(x); if (i >= 0) { left.splice(i, 1); return false; } return true; }); diffs.push(`items outside the containers differ: expected but absent ${miss.map(nameOf).join(", ") || "-"} | present but not expected ${left.map(nameOf).join(", ") || "-"}`); } }
    tally[cs.kind][diffs.length ? 1 : 0]++;
    if (cs.kind === "fuzz") for (const c of lib.kitContainers(file, cs.base, cs.edit)) { const b = lib.baselineContents(c), e = lib.effectiveContents(c, cs.edit); addedItems += Math.max(0, e.c.length + e.s.length - b.c.length - b.s.length); removedItems += Math.max(0, b.c.length + b.s.length - e.c.length - e.s.length); }
    if (diffs.length && problems.length < Number(opt("--show") ?? 12)) problems.push(`${cs.kind} ${fileOf(cs.base)}\n    ${diffs.slice(0, 4).join("\n    ")}`);
  }
  console.log(`set ${set.id}${withIds.length ? ` + ${withIds.join(" + ")}` : ""}: no-op edits ${tally["no-op"][0]} match / ${tally["no-op"][1]} differ; emptied kits ${tally.empty[0]} match / ${tally.empty[1]} differ; random edits ${tally.fuzz[0]} match / ${tally.fuzz[1]} differ (+${addedItems} / -${removedItems} items net per container); gear swaps ${tally.gear[0]} match / ${tally.gear[1]} differ; gear swaps with random contents ${tally.gearfuzz[0]} match / ${tally.gearfuzz[1]} differ; weapon swaps ${tally.weapon[0]} match / ${tally.weapon[1]} differ; weapon + gear swaps with random contents ${tally.mixed[0]} match / ${tally.mixed[1]} differ; equipment slot changes ${tally.equip[0]} match / ${tally.equip[1]} differ; ${missing} prefabs not spawned; ${run.spawnFails} spawn failures — from ${source.path}`);
  if (missingItems.size) console.log("dropped by the engine (item × times): " + [...missingItems].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ×${v}`).join(", "));
  if (badGear.size) console.log("gear or weapons the engine did not give as asked (slot → piece × times): " + [...badGear].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ×${v}`).join(", "));
  if (problems.length) console.log(problems.join("\n"));
  return tally;
}

// ---------- dispatch ----------
if (CMD === "sets") {
  const index = readIndex();
  for (const s of SETS.values()) { const st = index.sets[s.id]; console.log(`${s.id.padEnd(12)} ${s.factions.join(", ").padEnd(40)} ${st ? `harvested ${st.harvested}${st.editable === st.kits ? "" : ` (${st.editable || 0}/${st.kits} editable)`}${st.note ? ` (${st.note})` : ""}` : "NOT HARVESTED"}`); }
  console.log("aliases:", Object.entries(ALIASES).map(([a, b]) => `${a} → ${b}`).join(", ") || "none");
} else if (CMD === "recollect") {
  for (const s of SETS.values()) { if (SET && s.id !== SET) continue; const a = join(ARCHIVE, s.id + ".txt.gz"); if (existsSync(a)) collect(s, a, true); else console.log(s.id + ": no archived run"); }
} else {
  const set = SETS.get(SET);
  if (!set || !["build", "collect", "verify-build", "verify-collect"].includes(CMD)) { console.error("usage: harvest.mjs sets | build <set> [--bare] | collect <set> [log] [--note text] | recollect [set] | verify-build <set> [--with mod,mod] [--fuzz N] [--gear N] [--weapons N] | verify-collect <set> [log]\nsets: " + [...SETS.keys()].join(", ")); process.exit(1); }
  if (CMD === "build") {
    const kits = kitRefsOf(set); const items = [...new Set([...ARSENAL_POOL, ...cat.CORE_ARSENAL_POOL, ...(cat.MOD_ARSENAL_POOLS[set.id] ?? [])].map((i) => i.ref))];
    // Measure characters: one per pool item — a US rifleman with an ALICE medium pack (77 l, items up to
    // 45 cm) whose ONLY starting item is that item, aimed at the pack. This is the engine's own spawn path,
    // so what the pack then holds is the truth the editor needs: did the item go in, how much space did the
    // pack book for it, what size does it report in there. (Asking the engine indirectly — a spawned
    // instance, or the prefab-level checks — gave different answers for items sized from their mesh.)
    const measure = []; const prefabs = new Map();
    items.forEach((item, n) => {
      const hex = n.toString(16).toUpperCase().padStart(6, "0");
      const path = `Prefabs/TS_Measure/M${String(n).padStart(4, "0")}.et`; const guid = `7A10AD0058${hex}`;
      prefabs.set(path, `SCR_ChimeraCharacter : "${MEASURE_BASE}" {\n ID "7A10AD0059${hex}"\n components {\n  BaseLoadoutManagerComponent "{520EA1D2DB11821E}" {\n   Slots {\n    LoadoutSlotInfo Back {\n     Prefab "${MEASURE_PACK}"\n    }\n   }\n  }\n  SCR_InventoryStorageManagerComponent "${cat.K.CMP_CHAR_INVENTORY}" {\n   InitialInventoryItems {\n${MEASURE_BLANK.map((g) => `    ItemsInitConfigurationItem "{${g}}" {\n     PrefabsToSpawn {\n     }\n    }\n`).join("")}    ItemsInitConfigurationItem "{7A10AD005A${hex}}" {\n     TargetStorage "${MEASURE_TARGET}"\n     PrefabsToSpawn {\n      "${item}"\n     }\n    }\n   }\n  }\n }\n}\n`);
      prefabs.set(path + ".meta", lib.meta("EntityTemplateResourceClass", guid, path));
      measure.push({ ref: `{${guid}}${path}`, item });
    });
    mkdirSync(ARCHIVE, { recursive: true });
    writeFileSync(join(ARCHIVE, `measure-${set.id}.json`), JSON.stringify(measure));
    console.log(`set ${set.id}: ${kits.length} kits (${set.factions.join(", ")}), ${items.length} items, each also as the only starting item of a measure character`);
    writeAddon(set, [...kits, ...measure.map((m) => m.ref)], items, prefabs);
  } else if (CMD === "collect") collect(set, LOG ?? null, false);
  else if (CMD === "verify-build") verifyBuild(set);
  else verifyCollect(set, LOG ?? null);
}
