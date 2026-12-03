#!/usr/bin/env node
// Advanced slotting: convert a TS mission addon from simple slotting (squads with a size,
// kits picked at the crate) to seat rosters (toolkit TS_SlotRoster) with the pre-game lobby
// on and a lobby prefab for every crate kit. Run from the repo root.
//
//   node .claude/skills/advanced-slotting/scripts/slots.mjs inspect <mission>
//   node .claude/skills/advanced-slotting/scripts/slots.mjs apply   <mission> <roster.json> [--dry-run] [--auto-start N] [--faction {GUID}] [--world Worlds/X.ent] [--backup <root dir>]
//   node .claude/skills/advanced-slotting/scripts/slots.mjs check   <mission>
//   node .claude/skills/advanced-slotting/scripts/slots.mjs deps    <mission> [--remove]
//   node .claude/skills/advanced-slotting/scripts/slots.mjs compile <mission>
//
// <mission> = an addon folder path, or a folder name under the Workbench addons dir.
// The text it writes is the same the Builder generator writes for a rostered mission with
// mission.preGame (generator/lib.mjs: group preset slots, loadoutLockBlock, preGameBlock,
// lobbyKitPrefabs), so a converted mission matches a Builder export.

import { execFileSync, execSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { K } from "../../../../generator/catalogue.mjs";
import { lobbyKitPrefabs, meta, mintGuid } from "../../../../generator/lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../../..");
const HOME = process.env.USERPROFILE ?? "C:/Users/djdav";
const WB_ROOT = join(HOME, "Documents", "My Games", "ArmaReforgerWorkbench");
const WB_ADDONS = join(WB_ROOT, "addons");
const GAME_DIR = process.env.ARMA_GAME_DIR ?? "C:/Program Files (x86)/Steam/steamapps/common/Arma Reforger";
const WB_EXE = process.env.ARMA_WB_EXE ?? "C:/Program Files (x86)/Steam/steamapps/common/Arma Reforger Tools/Workbench/ArmaReforgerWorkbenchSteamDiag.exe";
const AUDIT = join(REPO, ".claude", "skills", "addon-audit", "scripts", "audit.mjs");
const LEDGER = join(REPO, "input", "addon-audit", "_junctions.json");
const TOOLKIT_GUID = "6906F4528B72651A";
const LOADOUTS_CONF_GUID = "{2B1F00FB4CED5910}";
const TEAMS = ["RED", "BLUE", "GREEN", "YELLOW"];
const MAX_SEATS_HINT = 11; // Builder cap (MAX_SLOTS); the deploy UI was tested at 9

function die(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}
const warnings = [];
const warn = (m) => warnings.push(m);

// ---------------------------------------------------------------------------
// Enfusion text helpers (1-space indentation, as Workbench and the Builder write it)
// ---------------------------------------------------------------------------
function readText(p) {
  const raw = readFileSync(p, "utf8");
  return { text: raw.replace(/\r\n/g, "\n"), crlf: raw.includes("\r\n") };
}
function writeText(p, text, crlf) {
  writeFileSync(p, crlf ? text.replace(/\n/g, "\r\n") : text);
}
// Index of the brace closing the one at `open`; quoted strings ("{GUID}path") are skipped.
function closeBrace(text, open) {
  let depth = 0;
  let inStr = false;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  throw new Error(`unbalanced braces from offset ${open}`);
}
function balanced(text) {
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth < 0) return false;
  }
  return depth === 0 && !inStr;
}
function parseHeader(line) {
  const m = line.trim().match(/^(\w+)(?: (\w+))?(?: "(\{[0-9A-F]{16}\})")?(?: : "([^"]*)")? \{$/);
  return m ? { cls: m[1], name: m[2] ?? null, guid: m[3] ?? null, ref: m[4] ?? null } : null;
}
// Direct children of a block: sub-blocks {start,open,close,end,indent,header,h} and field lines {start,end,indent,field}.
function children(text, parent) {
  const out = [];
  let i = parent.open < 0 ? 0 : text.indexOf("\n", parent.open) + 1;
  const limit = parent.open < 0 ? text.length : parent.close;
  if (parent.open >= 0 && i === 0) return out;
  while (i < limit) {
    let eol = text.indexOf("\n", i);
    if (eol === -1) eol = text.length;
    const line = text.slice(i, eol);
    const indent = line.length - line.trimStart().length;
    if (!line.trim()) {
      i = eol + 1;
      continue;
    }
    if (indent === parent.indent + 1 && line.trimEnd().endsWith("{")) {
      const open = i + line.lastIndexOf("{");
      const close = closeBrace(text, open);
      let closeEol = text.indexOf("\n", close);
      if (closeEol === -1) closeEol = text.length - 1;
      out.push({ start: i, open, close, end: closeEol + 1, indent, header: line.trim(), h: parseHeader(line) });
      i = closeEol + 1;
      continue;
    }
    if (indent === parent.indent + 1) out.push({ start: i, end: eol + 1, indent, field: line.trim() });
    i = eol + 1;
  }
  return out;
}
const top = (text) => children(text, { open: -1, close: text.length, indent: -1 });
const child = (text, parent, cls, guid) => children(text, parent).find((c) => c.h && c.h.cls === cls && (!guid || c.h.guid === guid));
const fieldValue = (text, block, name) => {
  const f = children(text, block).find((c) => c.field && c.field.startsWith(`${name} `));
  return f ? f.field.slice(name.length + 1).replace(/^"(.*)"$/, "$1") : null;
};
const pad = (n) => " ".repeat(n);

// ---------------------------------------------------------------------------
// Mission model
// ---------------------------------------------------------------------------
function resolveMission(arg) {
  if (!arg) die("missing <mission> (addon folder path or name under the Workbench addons dir)");
  const dir = existsSync(join(arg, "addon.gproj")) ? resolve(arg) : join(WB_ADDONS, arg);
  if (!existsSync(join(dir, "addon.gproj"))) die(`no addon.gproj in ${dir}`);
  return dir;
}
function readGproj(dir) {
  const t = readFileSync(join(dir, "addon.gproj"), "latin1");
  const deps = (t.match(/Dependencies\s*\{([^}]*)\}/)?.[1] ?? "").match(/[0-9A-F]{16}/g) ?? [];
  return { id: t.match(/\bID\s+"([^"]+)"/)?.[1] ?? null, guid: t.match(/\bGUID\s+"([0-9A-F]{16})"/)?.[1] ?? null, title: t.match(/TITLE\s+"([^"]*)"/)?.[1] ?? null, deps };
}
function walk(dir, ext, out = []) {
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, d.name);
    if (d.isDirectory()) walk(p, ext, out);
    else if (d.name.endsWith(ext)) out.push(p);
  }
  return out;
}
function missionWorld(dir, worldArg) {
  if (worldArg) return worldArg.replace(/\\/g, "/");
  const worlds = new Set();
  const mdir = join(dir, "Missions");
  if (existsSync(mdir))
    for (const f of readdirSync(mdir).filter((f) => f.endsWith(".conf"))) {
      const m = readFileSync(join(mdir, f), "utf8").match(/World\s+"\{[0-9A-F]{16}\}([^"]+\.ent)"/);
      if (m) worlds.add(m[1]);
    }
  if (worlds.size === 1) return [...worlds][0];
  if (worlds.size > 1) die(`several mission worlds (${[...worlds].join(", ")}) — pass --world`);
  const ents = existsSync(join(dir, "Worlds")) ? readdirSync(join(dir, "Worlds")).filter((f) => f.endsWith(".ent")) : [];
  if (ents.length === 1) return `Worlds/${ents[0]}`;
  die("cannot tell the mission world — pass --world Worlds/<name>.ent");
}

function loadMission(dir, opts = {}) {
  const gproj = readGproj(dir);
  const world = missionWorld(dir, opts.world);
  const layersDir = join(dir, world.replace(/\.ent$/i, "_Layers"));
  if (!existsSync(layersDir)) die(`layers folder not found: ${layersDir}`);
  const layers = walk(layersDir, ".layer").map((p) => ({ path: p, ...readText(p) }));

  // FactionManager + the playable faction override
  const fms = [];
  const gms = [];
  for (const L of layers)
    for (const e of top(L.text)) {
      if (e.h?.cls === "SCR_FactionManager") fms.push({ L, e });
      if (e.h?.cls === "SCR_BaseGameMode") gms.push({ L, e });
    }
  if (fms.length !== 1) die(`expected one SCR_FactionManager entity in the mission layers, found ${fms.length}`);
  if (gms.length !== 1) die(`expected one SCR_BaseGameMode entity in the mission layers, found ${gms.length}`);
  const fm = fms[0];
  const factionsBlock = child(fm.L.text, fm.e, "Factions");
  if (!factionsBlock) die("the FactionManager override has no Factions list");
  const factions = children(fm.L.text, factionsBlock)
    .filter((c) => c.h?.cls === "SCR_Faction")
    .map((b) => describeFaction(fm.L.text, b));
  let faction;
  if (opts.faction) faction = factions.find((f) => f.guid === opts.faction || f.guid === `{${opts.faction.replace(/[{}]/g, "")}}`);
  else {
    const playable = factions.filter((f) => f.playable);
    const withPresets = factions.filter((f) => f.presetsBlock);
    if (playable.length === 1) faction = playable[0];
    else if (!playable.length && withPresets.length === 1) faction = withPresets[0];
    else die(`cannot tell the playable faction (${playable.length} with m_bIsPlayable 1) — pass --faction {GUID}: ${factions.map((f) => f.guid).join(" ")}`);
  }
  if (!faction) die(`faction ${opts.faction} not found`);

  // crate kits
  const confPath = join(dir, "Configs", "Loadouts", "TS_MissionLoadouts.conf");
  let kits = [];
  let confGuid = null;
  if (existsSync(confPath)) {
    const { text } = readText(confPath);
    const root = top(text).find((c) => c.h?.cls === "TS_LoadoutListConfig");
    const list = root && child(text, root, "m_aLoadoutConfigs");
    if (list)
      kits = children(text, list)
        .filter((c) => c.h?.cls === "TS_LoadoutConfig")
        .map((b) => ({ name: fieldValue(text, b, "m_sName"), prefab: fieldValue(text, b, "m_CharacterPrefab"), max: fieldValue(text, b, "m_iMaxPlayers") }))
        .filter((k) => k.prefab);
    if (existsSync(`${confPath}.meta`)) confGuid = readFileSync(`${confPath}.meta`, "utf8").match(/Name\s+"(\{[0-9A-F]{16}\})/)?.[1] ?? null;
  }

  // game mode components
  const gm = gms[0];
  const comps = child(gm.L.text, gm.e, "components");
  const compList = comps ? children(gm.L.text, comps).filter((c) => c.h) : [];
  const lock = compList.find((c) => c.h.cls === "TS_LoadoutLockComponent");
  const pre = compList.find((c) => c.h.cls === "TS_PreGameComponent");
  const lobbyKits = [];
  if (pre) {
    const arr = child(gm.L.text, pre, "m_aLobbyKits");
    if (arr)
      for (const b of children(gm.L.text, arr).filter((c) => c.h?.cls === "TS_LobbyKitPrefab"))
        lobbyKits.push({ guid: b.h.guid, kit: fieldValue(gm.L.text, b, "m_sKitPrefab"), lobby: fieldValue(gm.L.text, b, "m_sLobbyPrefab") });
  }
  return {
    dir, gproj, world, layersDir, layers, fm, faction, factions, kits, confPath, confGuid,
    gm: { L: gm.L, e: gm.e, comps, lock, pre, lockedOnStart: lock ? fieldValue(gm.L.text, lock, "m_bLockedOnStart") : null, preEnabled: pre ? fieldValue(gm.L.text, pre, "m_bEnabled") : null, autoStart: pre ? fieldValue(gm.L.text, pre, "m_iAutoStartSeconds") : null, lobbyKits },
  };
}

function describeFaction(text, b) {
  const playable = children(text, b).some((c) => c.field === "m_bIsPlayable 1");
  const ci = child(text, b, "m_CallsignInfo");
  const names = ci && child(text, ci, "m_aSquadNames");
  const callsigns = names ? children(text, names).filter((c) => c.h?.cls === "SCR_CallsignInfo").map((c) => fieldValue(text, c, "m_sCallsign")) : null;
  const presetsBlock = child(text, b, "m_aPredefinedGroups");
  const presets = presetsBlock
    ? children(text, presetsBlock)
        .filter((c) => c.h?.cls === "SCR_GroupPreset")
        .map((p) => {
          const slotsBlock = child(text, p, "m_aTS_Slots");
          const slots = slotsBlock
            ? children(text, slotsBlock).filter((c) => c.h?.cls === "TS_SlotDef").map((s) => ({ guid: s.h.guid, name: fieldValue(text, s, "m_sName"), kit: fieldValue(text, s, "m_sLoadoutPrefab") }))
            : [];
          return { block: p, guid: p.h.guid, size: fieldValue(text, p, "m_iGroupSize"), slots };
        })
    : [];
  return { block: b, guid: b.h.guid, playable, callsigns, presetsBlock, presets };
}

const kitLabel = (ref) => (ref ?? "").split("/").pop().replace(/\.et$/i, "");

// ---------------------------------------------------------------------------
// inspect
// ---------------------------------------------------------------------------
function cmdInspect(argv) {
  const opts = parseOpts(argv);
  const M = loadMission(resolveMission(opts._[0]), opts);
  const rel = (p) => relative(M.dir, p).replace(/\\/g, "/");
  console.log(`Mission ${M.gproj.title} (${M.gproj.id}, ${M.gproj.guid}) — ${M.dir}`);
  console.log(`World ${M.world}`);
  console.log(`Toolkit dependency ${M.gproj.deps.includes(TOOLKIT_GUID) ? "yes" : "NO"}; deps ${M.gproj.deps.join(" ")}`);
  console.log(`\nPlayable faction ${M.faction.guid} (FactionManager in ${rel(M.fm.L.path)})${M.factions.length > 1 ? `; other faction overrides: ${M.factions.filter((f) => f !== M.faction).map((f) => f.guid).join(" ")}` : ""}`);
  const n = Math.max(M.faction.callsigns?.length ?? 0, M.faction.presets.length);
  console.log(M.faction.callsigns ? "Squads (callsign order = preset order):" : "Squads (no m_aSquadNames override — names come from the faction's base callsigns):");
  for (let i = 0; i < n; i++) {
    const p = M.faction.presets[i];
    const cs = M.faction.callsigns?.[i] ?? `#${i + 1}`;
    console.log(`  ${String(i + 1).padStart(2)}. ${cs.padEnd(22)} ${p ? `preset ${p.guid} size ${p.size ?? "?"}${p.slots.length ? `, ${p.slots.length} seats` : ", no seats"}` : "(no preset — not a predefined group)"}`);
  }
  console.log(`\nCrate kits (${rel(M.confPath)}${M.confGuid && M.confGuid !== LOADOUTS_CONF_GUID ? `, meta GUID ${M.confGuid} is NOT the toolkit conf override ${LOADOUTS_CONF_GUID}` : ""}):`);
  if (!M.kits.length) console.log("  (none — no TS_MissionLoadouts.conf loadouts)");
  for (const k of M.kits) console.log(`  ${JSON.stringify(k.name ?? null).padEnd(30)} ${kitLabel(k.prefab).padEnd(42)} ${k.max ? `max ${k.max}` : ""}`);
  console.log(`\nGame mode ${M.gm.e.h.name ?? M.gm.e.h.cls} in ${rel(M.gm.L.path)} (${M.gm.e.h.ref ?? "no prefab"})`);
  console.log(`  role lock: ${M.gm.lock ? `m_bLockedOnStart ${M.gm.lockedOnStart ?? "(prefab default 0)"}` : "no override (prefab default: open)"}`);
  console.log(`  lobby: ${M.gm.pre ? `m_bEnabled ${M.gm.preEnabled ?? "(default 0)"}${M.gm.autoStart ? `, auto-start ${M.gm.autoStart} s` : ""}, ${M.gm.lobbyKits.length} lobby kits` : "no override (off)"}`);
  const lobbyDir = join(M.dir, K.LOBBY_PREFAB_DIR);
  const onDisk = existsSync(lobbyDir) ? readdirSync(lobbyDir).filter((f) => f.endsWith(".et")).length : 0;
  console.log(`  lobby prefabs on disk (${K.LOBBY_PREFAB_DIR}): ${onDisk}`);
}

// ---------------------------------------------------------------------------
// apply
// ---------------------------------------------------------------------------
function parseOpts(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") o.dryRun = true;
    else if (a === "--remove") o.remove = true;
    else if (a === "--auto-start") o.autoStart = argv[++i];
    else if (a === "--faction") o.faction = argv[++i];
    else if (a === "--world") o.world = argv[++i];
    else if (a === "--backup") o.backup = argv[++i];
    else if (a.startsWith("--")) die(`unknown option ${a}`);
    else o._.push(a);
  }
  return o;
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

function matchSquads(M, roster) {
  const cs = M.faction.callsigns;
  const used = new Map();
  return roster.squads.map((sq, ri) => {
    let idx;
    if (!cs) {
      idx = ri;
      warn(`no m_aSquadNames override on the faction — roster squad "${sq.name}" goes to predefined group #${ri + 1} by order`);
    } else {
      const want = norm(sq.name);
      let hits = cs.map((c, i) => (norm(c) === want ? i : -1)).filter((i) => i >= 0);
      if (!hits.length) hits = cs.map((c, i) => (norm(c).startsWith(want) && /^[^a-z0-9а-яё]/i.test(norm(c).slice(want.length)) ? i : -1)).filter((i) => i >= 0);
      if (hits.length !== 1) die(`roster squad "${sq.name}" ${hits.length ? "matches several callsigns" : "matches no callsign"} — callsigns: ${cs.map((c) => JSON.stringify(c)).join(", ")}`);
      idx = hits[0];
    }
    if (used.has(idx)) die(`roster squads "${used.get(idx)}" and "${sq.name}" map to the same predefined group #${idx + 1}`);
    used.set(idx, sq.name);
    return { ...sq, idx };
  });
}

function resolveKit(M, kit, where) {
  if (!kit) die(`${where}: no kit`);
  const exact = M.kits.filter((k) => k.name === kit);
  const ci = exact.length ? exact : M.kits.filter((k) => norm(k.name) === norm(kit));
  const byFile = ci.length ? ci : M.kits.filter((k) => norm(kitLabel(k.prefab)) === norm(kitLabel(kit)) || k.prefab === kit);
  const uniq = [...new Set(byFile.map((k) => k.prefab))];
  if (uniq.length === 1) return byFile[0];
  if (uniq.length > 1) die(`${where}: kit "${kit}" is ambiguous in TS_MissionLoadouts.conf (${byFile.map((k) => k.name).join(", ")})`);
  die(`${where}: kit "${kit}" is not a TS_MissionLoadouts.conf loadout — available: ${M.kits.map((k) => JSON.stringify(k.name ?? kitLabel(k.prefab))).join(", ")}`);
}

function seatTeam(seat) {
  if (seat.team != null && String(seat.team).trim() !== "") {
    const t = String(seat.team).trim().toUpperCase();
    if (t === "NONE" || t === "WHITE") return null;
    if (!TEAMS.includes(t)) die(`seat "${seat.name}": unknown team "${seat.team}" (none/red/blue/green/yellow)`);
    return t;
  }
  const m = String(seat.name).match(/^\s*(RED|BLUE|GREEN|YELLOW)\s*-/i);
  return m ? m[1].toUpperCase() : null;
}

function cmdApply(argv) {
  const opts = parseOpts(argv);
  const M = loadMission(resolveMission(opts._[0]), opts);
  const rosterPath = opts._[1];
  if (!rosterPath || !existsSync(rosterPath)) die("missing roster JSON file");
  const roster = JSON.parse(readFileSync(rosterPath, "utf8").replace(/^\uFEFF/, ""));
  if (!Array.isArray(roster.squads) || !roster.squads.length) die("roster has no squads");
  if (!M.gproj.deps.includes(TOOLKIT_GUID)) die(`the mission does not depend on TS Mission Toolkit (${TOOLKIT_GUID})`);
  if (!M.kits.length) die("the mission has no TS_MissionLoadouts.conf loadouts — seat kits come from that conf");
  if (M.confGuid && M.confGuid !== LOADOUTS_CONF_GUID) warn(`TS_MissionLoadouts.conf meta GUID ${M.confGuid} is not the toolkit conf's ${LOADOUTS_CONF_GUID} — the crate may not read it`);
  if (!/GameModeSF\.et"?$/.test(M.gm.e.h.ref ?? "")) warn(`game mode prefab ${M.gm.e.h.ref} is not GameModeSF.et — the lobby/lock component instance GUIDs may not exist on it`);

  // --- squads + seats
  const squads = matchSquads(M, roster).map((sq) => {
    if (!Array.isArray(sq.seats) || !sq.seats.length) die(`squad "${sq.name}" has no seats`);
    const anyLeader = sq.seats.some((s) => s.leader === true);
    const seats = sq.seats.map((s, si) => {
      const name = String(s.name ?? "").trim().replace(/"/g, "'");
      if (!name) die(`squad "${sq.name}" seat ${si + 1}: no name`);
      const kit = resolveKit(M, s.kit, `squad "${sq.name}" seat "${name}"`);
      const leader = anyLeader ? s.leader === true : si === 0 && s.leader !== false;
      return { name, kit, team: seatTeam(s), leader };
    });
    if (seats.length > MAX_SEATS_HINT) warn(`squad "${sq.name}" has ${seats.length} seats (Builder cap ${MAX_SEATS_HINT}; the deploy screen was tested with 9)`);
    return { ...sq, seats };
  });
  const byIdx = new Map(squads.map((s) => [s.idx, s]));
  const F = M.faction;
  const maxIdx = Math.max(F.presets.length - 1, ...squads.map((s) => s.idx));
  for (let i = F.presets.length; i <= maxIdx; i++)
    if (!byIdx.has(i)) die(`squad #${i + 1} (${F.callsigns?.[i] ?? "?"}) has no predefined group and is not in the roster, but a later roster squad needs a group after it — add it to the roster`);
  const untouched = F.presets.map((p, i) => i).filter((i) => !byIdx.has(i));
  if (untouched.length) warn(`squads left without seats (simple, crate locked for them until an admin unlocks): ${untouched.map((i) => F.callsigns?.[i] ?? `#${i + 1}`).join(", ")}`);

  // --- faction: m_aPredefinedGroups
  const T = M.fm.L.text;
  const pIndent = F.presetsBlock ? F.presetsBlock.indent : F.block.indent + 1;
  const groupsText = [];
  groupsText.push(`${pad(pIndent)}m_aPredefinedGroups {\n`);
  for (let i = 0; i <= maxIdx; i++) {
    const sq = byIdx.get(i);
    const old = F.presets[i];
    if (!sq) {
      groupsText.push(T.slice(old.block.start, old.block.end));
      continue;
    }
    const I = pIndent + 1;
    let s = `${pad(I)}SCR_GroupPreset "${old?.guid ?? `{${mintGuid()}}`}" {\n${pad(I + 1)}m_iGroupSize ${sq.seats.length}\n`;
    if (old) for (const c of children(T, old.block)) if (!(c.field?.startsWith("m_iGroupSize ") || c.h?.cls === "m_aTS_Slots")) s += T.slice(c.start, c.end);
    s += `${pad(I + 1)}m_aTS_Slots {\n`;
    sq.seats.forEach((seat, si) => {
      const guid = old?.slots[si]?.guid ?? `{${mintGuid()}}`;
      s += `${pad(I + 2)}TS_SlotDef "${guid}" {\n${pad(I + 3)}m_sName "${seat.name}"\n${pad(I + 3)}m_sLoadoutPrefab "${seat.kit.prefab}"\n`;
      if (seat.leader) s += `${pad(I + 3)}m_bLeader 1\n`;
      if (seat.team) s += `${pad(I + 3)}m_eTeam ${seat.team}\n`;
      s += `${pad(I + 2)}}\n`;
    });
    s += `${pad(I + 1)}}\n${pad(I)}}\n`;
    groupsText.push(s);
  }
  groupsText.push(`${pad(pIndent)}}\n`);
  const factionEdit = F.presetsBlock
    ? { L: M.fm.L, start: F.presetsBlock.start, end: F.presetsBlock.end, text: groupsText.join("") }
    : { L: M.fm.L, start: T.lastIndexOf("\n", F.block.close) + 1, end: T.lastIndexOf("\n", F.block.close) + 1, text: groupsText.join("") };

  // --- lobby prefabs (one per distinct crate kit, toolkit plugin naming)
  const confKits = [...new Set(M.kits.map((k) => k.prefab))];
  const lobby = lobbyKitPrefabs(confKits).map((l) => {
    const abs = join(M.dir, l.path);
    if (!existsSync(abs)) return { ...l, abs, status: "create" };
    const parent = readFileSync(abs, "utf8").match(/^\w+\s*:\s*"([^"]+)"/)?.[1];
    const guidOf = (r) => r?.match(/^\{[0-9A-F]{16}\}/)?.[0];
    if (!parent || guidOf(parent) !== guidOf(l.kit)) die(`${l.path} already exists with another parent (${parent}) — move it away or rename the kit`);
    const metaGuid = existsSync(`${abs}.meta`) ? readFileSync(`${abs}.meta`, "utf8").match(/Name\s+"\{([0-9A-F]{16})\}/)?.[1] : null;
    return { ...l, abs, guid: metaGuid ?? l.guid, status: metaGuid ? "keep" : "keep+meta" };
  });

  // --- game mode components: role lock + lobby
  const G = M.gm;
  const GT = G.L.text;
  const cIndent = G.e.indent + 1;
  const C = cIndent + 1;
  const keepFields = (block, skip) => (block ? children(GT, block).filter((c) => !skip(c)).map((c) => GT.slice(c.start, c.end)).join("") : "");
  const lockText = `${pad(C)}TS_LoadoutLockComponent "${K.CMP_LOADOUT_LOCK}" {\n${pad(C + 1)}m_bLockedOnStart 1\n${keepFields(G.lock, (c) => c.field?.startsWith("m_bLockedOnStart "))}${pad(C)}}\n`;
  let auto = opts.autoStart ?? roster.lobby?.autoStartSeconds;
  auto = auto == null ? null : Math.max(0, Math.round(Number(auto) || 0));
  const oldKitGuid = new Map(G.lobbyKits.map((k) => [k.kit, k.guid]));
  let preText = `${pad(C)}TS_PreGameComponent "${K.CMP_PRE_GAME}" {\n${pad(C + 1)}m_bEnabled 1\n`;
  preText += keepFields(G.pre, (c) => c.field?.startsWith("m_bEnabled ") || c.h?.cls === "m_aLobbyKits" || (auto != null && c.field?.startsWith("m_iAutoStartSeconds ")));
  if (auto) preText += `${pad(C + 1)}m_iAutoStartSeconds ${auto}\n`;
  preText += `${pad(C + 1)}m_aLobbyKits {\n`;
  for (const l of lobby)
    preText += `${pad(C + 2)}TS_LobbyKitPrefab "${oldKitGuid.get(l.kit) ?? `{${mintGuid()}}`}" {\n${pad(C + 3)}m_sKitPrefab "${l.kit}"\n${pad(C + 3)}m_sLobbyPrefab "{${l.guid}}${l.path}"\n${pad(C + 2)}}\n`;
  preText += `${pad(C + 1)}}\n${pad(C)}}\n`;

  const compBlocks = G.comps ? children(GT, G.comps) : [];
  const parts = compBlocks.filter((c) => !(c.h && (c.h.cls === "TS_LoadoutLockComponent" || c.h.cls === "TS_PreGameComponent"))).map((c) => ({ cls: c.h?.cls ?? "", text: GT.slice(c.start, c.end) }));
  for (const add of [{ cls: "TS_LoadoutLockComponent", text: lockText }, { cls: "TS_PreGameComponent", text: preText }]) {
    const at = parts.findIndex((p) => p.cls && p.cls > add.cls && p.cls !== "RplComponent");
    if (at === -1) parts.push(add);
    else parts.splice(at, 0, add);
  }
  const compsText = `${pad(cIndent)}components {\n${parts.map((p) => p.text).join("")}${pad(cIndent)}}\n`;
  const headerEol = GT.indexOf("\n", G.e.start) + 1;
  const gmEdit = G.comps ? { L: G.L, start: G.comps.start, end: G.comps.end, text: compsText } : { L: G.L, start: headerEol, end: headerEol, text: compsText };

  // --- report
  console.log(`Mission ${M.gproj.title} — ${M.dir}`);
  console.log(`Playable faction ${F.guid}\n`);
  for (const sq of [...squads].sort((a, b) => a.idx - b.idx)) {
    const old = F.presets[sq.idx];
    console.log(`${F.callsigns?.[sq.idx] ?? `#${sq.idx + 1}`}  — ${sq.seats.length} seats${old ? ` (was size ${old.size}${old.slots.length ? `, ${old.slots.length} seats replaced` : ""})` : " (new predefined group)"}`);
    sq.seats.forEach((s, i) =>
      console.log(`  ${String(i + 1).padStart(2)}  ${s.name.padEnd(30)} ${String(s.kit.name ?? "").padEnd(26)} ${kitLabel(s.kit.prefab).padEnd(36)} ${s.team ?? "white"}${s.leader ? "  leader" : ""}`),
    );
  }
  console.log(`\nRole lock: m_bLockedOnStart 1 (was ${G.lock ? G.lockedOnStart ?? "default" : "no override"})`);
  console.log(`Lobby: enabled${auto ? `, auto-start ${auto} s` : G.autoStart && auto == null ? `, auto-start ${G.autoStart} s (kept)` : ", admin starts (no auto-start)"}; ${lobby.length} lobby kits`);
  for (const l of lobby) console.log(`  ${l.status.padEnd(9)} ${l.path}`);
  const unused = confKits.filter((k) => !squads.some((sq) => sq.seats.some((s) => s.kit.prefab === k)));
  if (unused.length) console.log(`Crate kits no seat uses (stay in the crate, get lobby prefabs): ${unused.map(kitLabel).join(", ")}`);
  for (const w of warnings) console.log(`WARNING: ${w}`);
  if (opts.dryRun) {
    console.log("\n(dry run — nothing written)");
    return;
  }

  // --- backup, then write
  const stamp = new Date().toISOString().slice(0, 10);
  const backupRoot = opts.backup ? resolve(opts.backup) : join(WB_ROOT, "backups");
  let backup = join(backupRoot, `${M.dir.split(/[\\/]/).pop()}_${stamp}_advanced-slotting`);
  for (let n = 2; existsSync(backup); n++) backup = join(backupRoot, `${M.dir.split(/[\\/]/).pop()}_${stamp}_advanced-slotting-${n}`);
  const touched = [...new Set([factionEdit.L, gmEdit.L])];
  for (const L of touched) {
    const dest = join(backup, relative(M.dir, L.path));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(L.path, dest);
  }
  if (existsSync(join(M.dir, "resourceDatabase.rdb"))) copyFileSync(join(M.dir, "resourceDatabase.rdb"), join(backup, "resourceDatabase.rdb"));
  copyFileSync(rosterPath, join(backup, "roster.json"));
  const created = lobby.filter((l) => l.status === "create").flatMap((l) => [l.path, `${l.path}.meta`]).concat(lobby.filter((l) => l.status === "keep+meta").map((l) => `${l.path}.meta`));
  writeFileSync(
    join(backup, "RESTORE.md"),
    `# Restore ${M.gproj.title} to before advanced slotting\n\nCopy the files in this folder back into \`${M.dir}\` (same relative paths; roster.json is only the input) and delete the files the conversion created:\n\n${created.map((p) => `- ${p}`).join("\n") || "- (none)"}\n`,
  );

  for (const L of touched) {
    const edits = [factionEdit, gmEdit].filter((e) => e.L === L).sort((a, b) => b.start - a.start);
    let text = L.text;
    for (const e of edits) text = text.slice(0, e.start) + e.text + text.slice(e.end);
    if (!balanced(text)) die(`internal error: ${L.path} would be left with unbalanced braces — nothing written`);
    L.next = text;
  }
  for (const L of touched) writeText(L.path, L.next, L.crlf);
  for (const l of lobby) {
    if (l.status === "create") {
      mkdirSync(dirname(l.abs), { recursive: true });
      writeFileSync(l.abs, l.content);
    }
    if (l.status !== "keep") writeFileSync(`${l.abs}.meta`, meta("EntityTemplateResourceClass", l.guid, l.path));
  }
  console.log(`\nWritten. Backup + restore notes: ${backup}`);
  console.log("Next: deps → (optional MCP world open) → compile → deps --remove. Workbench rebuilds resourceDatabase.rdb on the compile run.");
}

// ---------------------------------------------------------------------------
// check: a converted mission's seats, crate kits and lobby kits agree, and every
// kit and lobby prefab resolves (mission files, then the dependencies' rdbs)
// ---------------------------------------------------------------------------
const guidOf = (ref) => String(ref ?? "").match(/^\{([0-9A-F]{16})\}/)?.[1] ?? null;
const pathOf = (ref) => String(ref ?? "").replace(/^\{[0-9A-F]{16}\}/, "");

// GUID -> path table of a resourceDatabase.rdb (entry: u32 len | path | \0 | 6 bytes | GUID u64 LE | 8 bytes;
// same layout addon-audit's rdb_check.py reads)
function readRdb(file) {
  const out = new Map();
  if (!existsSync(file)) return out;
  const buf = readFileSync(file);
  const s = buf.toString("latin1");
  const re = /([\x01-\xff])\x00\x00\x00([\x20-\x7e]{4,300}?)\x00[\s\S]{6}([\s\S]{8})/g;
  let m;
  while ((m = re.exec(s))) {
    const len = m[1].charCodeAt(0);
    if (m[2].length !== len - 1 && m[2].length !== len) continue;
    const at = m.index + 4 + m[2].length + 1 + 6;
    out.set(buf.readBigUInt64LE(at).toString(16).toUpperCase().padStart(16, "0"), m[2]);
  }
  return out;
}
// rdbs of the mission's dependency closure (Workbench addons dir first, then the game's workshop dir) + the game install
function dependencyRdbs(dir) {
  const wb = workbenchGuids();
  const ws = join(HOME, "Documents", "My Games", "ArmaReforger", "addons");
  const wsNames = existsSync(ws) ? readdirSync(ws) : [];
  const rdbs = [];
  const seen = new Set();
  const visit = (g) => {
    if (seen.has(g)) return;
    seen.add(g);
    const folder = wb.has(g) ? join(WB_ADDONS, wb.get(g)) : (() => {
      const n = wsNames.find((x) => x.toUpperCase().endsWith(`_${g}`));
      return n ? join(ws, n) : null;
    })();
    if (!folder) return;
    rdbs.push({ name: folder.split(/[\\/]/).pop(), map: readRdb(join(folder, "resourceDatabase.rdb")) });
    try {
      readGproj(folder).deps.forEach(visit);
    } catch {
      /* no gproj */
    }
  };
  readGproj(dir).deps.forEach(visit);
  const gameRoot = join(GAME_DIR, "addons");
  if (existsSync(gameRoot))
    for (const d of readdirSync(gameRoot, { withFileTypes: true })) if (d.isDirectory()) rdbs.push({ name: `game:${d.name}`, map: readRdb(join(gameRoot, d.name, "resourceDatabase.rdb")) });
  return rdbs;
}

function cmdCheck(argv) {
  const opts = parseOpts(argv);
  const M = loadMission(resolveMission(opts._[0]), opts);
  const problems = [];
  const notes = [];
  const bad = (m) => problems.push(m);
  const F = M.faction;

  // where does a ref resolve? mission file (meta GUID) first, then dependency rdbs
  let depRdbs = null;
  const resolveRef = (ref) => {
    const g = guidOf(ref);
    const p = pathOf(ref);
    const local = join(M.dir, p);
    if (existsSync(`${local}.meta`)) {
      const mg = readFileSync(`${local}.meta`, "utf8").match(/Name\s+"\{([0-9A-F]{16})\}/)?.[1];
      if (mg === g) return { where: "mission" };
      return { error: `mission file ${p} has GUID {${mg}}, the ref says {${g}}` };
    }
    depRdbs ??= dependencyRdbs(M.dir);
    for (const r of depRdbs) {
      const hit = r.map.get(g);
      if (!hit) continue;
      if (hit.toLowerCase() !== p.toLowerCase()) return { where: r.name, warn: `GUID {${g}} is ${hit} in ${r.name}, the ref names ${p}` };
      return { where: r.name };
    }
    return { error: `{${g}}${p} not found in the mission or any dependency's resourceDatabase.rdb` };
  };

  // crate kits
  const confByGuid = new Map();
  for (const k of M.kits) {
    const g = guidOf(k.prefab);
    if (!g) bad(`conf loadout "${k.name}": no GUID in ${k.prefab}`);
    else if (!confByGuid.has(g)) confByGuid.set(g, k);
  }
  for (const k of [...confByGuid.values()]) {
    const r = resolveRef(k.prefab);
    if (r.error) bad(`conf loadout "${k.name}": ${r.error}`);
    else if (r.warn) notes.push(`conf loadout "${k.name}": ${r.warn}`);
    else notes.push(`kit ${kitLabel(k.prefab).padEnd(30)} -> ${r.where}`);
  }

  // seats
  let seats = 0;
  F.presets.forEach((p, i) => {
    const sq = F.callsigns?.[i] ?? `#${i + 1}`;
    if (!p.slots.length) return notes.push(`squad ${sq}: no seats (simple)`);
    seats += p.slots.length;
    if (String(p.size) !== String(p.slots.length)) bad(`squad ${sq}: m_iGroupSize ${p.size} but ${p.slots.length} seats`);
    const T = M.fm.L.text;
    const slotsBlock = child(T, p.block, "m_aTS_Slots");
    const leaders = children(T, slotsBlock).filter((c) => c.h?.cls === "TS_SlotDef" && fieldValue(T, c, "m_bLeader") === "1").length;
    if (leaders !== 1) notes.push(`squad ${sq}: ${leaders} leader seats (normally 1, the first)`);
    p.slots.forEach((s, si) => {
      if (!s.kit) return bad(`squad ${sq} seat ${si + 1} "${s.name}": no m_sLoadoutPrefab`);
      if (!confByGuid.has(guidOf(s.kit))) bad(`squad ${sq} seat ${si + 1} "${s.name}": kit ${kitLabel(s.kit)} {${guidOf(s.kit)}} is not in TS_MissionLoadouts.conf`);
      else if (pathOf(confByGuid.get(guidOf(s.kit)).prefab) !== pathOf(s.kit)) notes.push(`squad ${sq} seat "${s.name}": same GUID as the conf kit but another path (${pathOf(s.kit)})`);
    });
  });

  // lock + lobby
  if (M.gm.lockedOnStart !== "1") bad(`role lock: m_bLockedOnStart ${M.gm.lockedOnStart ?? "not overridden (prefab default 0)"} — a rostered mission starts locked`);
  if (!M.gm.pre || M.gm.preEnabled !== "1") bad("lobby: TS_PreGameComponent m_bEnabled 1 is missing");
  const byKit = new Map();
  for (const e of M.gm.lobbyKits) {
    const g = guidOf(e.kit);
    if (byKit.has(g)) bad(`m_aLobbyKits lists ${kitLabel(e.kit)} twice`);
    byKit.set(g, e);
    if (!confByGuid.has(g)) notes.push(`m_aLobbyKits entry for ${kitLabel(e.kit)}, which is not a conf kit (harmless; stale)`);
  }
  const referenced = new Set();
  for (const [g, k] of confByGuid) {
    const e = byKit.get(g);
    if (!e) {
      bad(`kit ${kitLabel(k.prefab)} ("${k.name}") has no m_aLobbyKits entry — its players would wait on the naked proxy`);
      continue;
    }
    if (pathOf(e.kit) !== pathOf(k.prefab)) notes.push(`m_aLobbyKits kit ref for ${kitLabel(k.prefab)} uses another path (${pathOf(e.kit)}); matched by GUID`);
    const lg = guidOf(e.lobby);
    const lp = pathOf(e.lobby);
    referenced.add(lp.toLowerCase());
    const abs = join(M.dir, lp);
    if (!existsSync(abs)) {
      bad(`lobby prefab ${lp} (for ${kitLabel(k.prefab)}) does not exist`);
      continue;
    }
    const metaG = existsSync(`${abs}.meta`) ? readFileSync(`${abs}.meta`, "utf8").match(/Name\s+"\{([0-9A-F]{16})\}([^"]*)"/) : null;
    if (!metaG) bad(`lobby prefab ${lp}: .meta ${existsSync(`${abs}.meta`) ? "has no Name line" : "missing"}`);
    else if (metaG[1] !== lg) bad(`lobby prefab ${lp}: .meta GUID {${metaG[1]}} but m_aLobbyKits says {${lg}}`);
    const body = readFileSync(abs, "utf8");
    const parent = body.match(/^\w+\s*:\s*"([^"]+)"/)?.[1];
    if (guidOf(parent) !== g) bad(`lobby prefab ${lp}: parent ${parent} is not the kit {${g}}`);
    if (!/TS_LobbyProxySuspendComponent/.test(body)) bad(`lobby prefab ${lp}: no TS_LobbyProxySuspendComponent`);
    if (!body.includes(guidOf(K.LOBBY_VON_ACP) ?? "\0")) bad(`lobby prefab ${lp}: SCR_VoNComponent does not use the lobby VON acp`);
    notes.push(`lobby ${kitLabel(k.prefab).padEnd(30)} -> ${lp} {${lg}}`);
  }
  const lobbyDir = join(M.dir, K.LOBBY_PREFAB_DIR);
  if (existsSync(lobbyDir))
    for (const f of readdirSync(lobbyDir).filter((f) => f.endsWith(".et")))
      if (!referenced.has(`${K.LOBBY_PREFAB_DIR}/${f}`.toLowerCase())) notes.push(`unused lobby prefab ${K.LOBBY_PREFAB_DIR}/${f} (no m_aLobbyKits entry points at it)`);

  // registered in the mission's rdb?
  const own = readRdb(join(M.dir, "resourceDatabase.rdb"));
  const unregistered = [...byKit.values()].filter((e) => existsSync(join(M.dir, pathOf(e.lobby))) && !own.has(guidOf(e.lobby)));
  if (unregistered.length) notes.push(`${unregistered.length} lobby prefab(s) not yet in the mission's resourceDatabase.rdb — open the mission in Workbench (or run compile) before publishing`);

  console.log(`Mission ${M.gproj.title}: ${F.presets.length} predefined groups, ${seats} seats, ${confByGuid.size} crate kits, ${M.gm.lobbyKits.length} lobby kits\n`);
  for (const n of notes) console.log(`  ${n}`);
  console.log(problems.length ? `\nPROBLEMS (${problems.length}):` : "\nNo problems found.");
  for (const p of problems) console.log(`  - ${p}`);
  if (problems.length) process.exit(2);
}

// ---------------------------------------------------------------------------
// deps / compile (Workbench checks)
// ---------------------------------------------------------------------------
function gameInstallGuids() {
  const set = new Set(["58D0FB3206B6F859", "5614BBCCBB55ED1C", "6566A2D70498DA6B"]);
  const root = join(GAME_DIR, "addons");
  if (existsSync(root))
    for (const d of readdirSync(root, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      for (const f of readdirSync(join(root, d.name)).filter((f) => f.endsWith(".gproj"))) {
        const m = readFileSync(join(root, d.name, f), "latin1").match(/GUID\s+"([0-9A-F]{16})"/);
        if (m) set.add(m[1]);
      }
    }
  return set;
}
function workbenchGuids() {
  const map = new Map();
  for (const n of readdirSync(WB_ADDONS)) {
    try {
      const m = readFileSync(join(WB_ADDONS, n, "addon.gproj"), "latin1").match(/GUID\s+"([0-9A-F]{16})"/);
      if (m) map.set(m[1], n);
    } catch {
      /* not a project */
    }
  }
  return map;
}
const ledger = () => (existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : []);
function missingDeps(dir) {
  const game = gameInstallGuids();
  const wb = workbenchGuids();
  return readGproj(dir).deps.filter((g) => !game.has(g) && !wb.has(g));
}

function cmdDeps(argv) {
  const opts = parseOpts(argv);
  if (opts.remove) {
    execFileSync(process.execPath, [AUDIT, "junction", "all", "--remove"], { stdio: "inherit" });
    return;
  }
  const dir = resolveMission(opts._[0]);
  if (ledger().length) die(`temporary junctions are already on record (${LEDGER}) — finish that check and run \`deps --remove\` (or audit.mjs junction all --remove) first`);
  const missing = missingDeps(dir);
  if (!missing.length) {
    console.log("every dependency is already in the Workbench addons dir or the game install — no junctions needed");
    return;
  }
  for (const g of missing) execFileSync(process.execPath, [AUDIT, "junction", g], { stdio: "inherit" });
  const still = missingDeps(dir);
  if (still.length) die(`still missing (not downloaded in the game's workshop folder?): ${still.join(" ")}`);
  console.log("\nAll dependencies present. Remove the junctions afterwards with `deps --remove`.");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function running(image) {
  try {
    return execSync(`tasklist /FO CSV /NH`, { encoding: "utf8" }).split(/\r?\n/).some((l) => l.toLowerCase().startsWith(`"${image.toLowerCase()}`));
  } catch {
    return false;
  }
}

async function cmdCompile(argv) {
  const opts = parseOpts(argv);
  const dir = resolveMission(opts._[0]);
  const gp = readGproj(dir);
  if (running("ArmaReforgerWorkbench")) die("Workbench is running — close it first (a second instance would fight over resourceDatabase.rdb)");
  if (!running("steam.exe")) die("Steam is not running (Workbench exits right after the script compile without it)");
  const mcp = join(dir, "Scripts", "WorkbenchGame", "EnfusionMCP");
  if (existsSync(mcp)) die(`EnfusionMCP handler scripts are still in the mission (${mcp}) — run the enfusion-mcp wb_cleanup tool first`);
  for (const d of [join(dir, "Scripts", "WorkbenchGame"), join(dir, "Scripts")])
    if (existsSync(d) && !readdirSync(d).length) rmdirSync(d); // left empty by wb_cleanup
  const missing = missingDeps(dir);
  if (missing.length) die(`dependencies not in the Workbench addons dir: ${missing.join(" ")} — run \`deps\` first`);

  const logName = `TSAdvSlot_${(gp.id ?? "mission").replace(/\W/g, "")}_${Date.now().toString(36)}`;
  const logDir = join(WB_ROOT, "logs", logName);
  const proc = spawn(WB_EXE, ["-gproj", join(dir, "addon.gproj"), "-wbModule", "ScriptEditor", "-logsDir", logName], { cwd: GAME_DIR, detached: true, stdio: "ignore" });
  proc.unref();
  console.log(`Workbench pid ${proc.pid}, logs ${logDir}`);
  let state = "timeout";
  for (let t = 0; t < 300; t++) {
    await sleep(1000);
    if (proc.exitCode !== null) {
      state = "exited";
      break;
    }
    const sl = join(logDir, "script.log");
    if (existsSync(sl)) {
      const s = readFileSync(sl, "utf8");
      if (/Module: Game; loaded/.test(s) || /SCRIPT\s+\(E\)/.test(s)) {
        state = "compiled";
        await sleep(2500);
        break;
      }
    }
  }
  try {
    execSync(`taskkill /PID ${proc.pid} /F /T`, { stdio: "ignore" });
  } catch {
    /* already gone */
  }
  const read = (f) => (existsSync(join(logDir, f)) ? readFileSync(join(logDir, f), "utf8") : "");
  const script = read("script.log");
  const consoleLog = read("console.log");
  const errors = [...new Set(script.split(/\r?\n/).filter((l) => /SCRIPT\s+\(E\)/.test(l)).map((l) => l.replace(/^[\d:.]+\s+/, "")))];
  const ours = [...new Set((consoleLog + read("error.log")).split(/\r?\n/).filter((l) => /\((E|W)\)/.test(l) && (l.includes(`$${gp.id}:`) || l.includes(dir.split(/[\\/]/).pop()))).map((l) => l.replace(/^[\d:.]+\s+/, "")))];
  const rdbSaved = new RegExp(`saving cache \\(id=\\d+ name=${gp.id} `).test(consoleLog);
  const rdb = existsSync(join(dir, "resourceDatabase.rdb")) ? readFileSync(join(dir, "resourceDatabase.rdb")) : Buffer.alloc(0);
  const lobbyInRdb = (rdb.toString("latin1").match(/_Lobby\.et/g) ?? []).length;
  console.log(`Result: ${state === "compiled" ? (/Module: Game; loaded/.test(script) ? "Game module compiled" : "compile stopped on errors") : state}`);
  console.log(`Script errors: ${errors.length}`);
  for (const e of errors.slice(0, 30)) console.log(`  ${e}`);
  console.log(`Errors/warnings naming the mission: ${ours.length}`);
  for (const e of ours.slice(0, 30)) console.log(`  ${e}`);
  console.log(`resourceDatabase.rdb ${rdbSaved ? "rebuilt" : "NOT saved by this run"}; lobby prefabs registered: ${lobbyInRdb}`);
  if (state !== "compiled" || errors.length) process.exit(2);
}

// ---------------------------------------------------------------------------
const [cmd, ...argv] = process.argv.slice(2);
switch (cmd) {
  case "inspect":
    cmdInspect(argv);
    break;
  case "apply":
    cmdApply(argv);
    break;
  case "check":
    cmdCheck(argv);
    break;
  case "deps":
    cmdDeps(argv);
    break;
  case "compile":
    await cmdCompile(argv);
    break;
  default:
    console.log("usage: slots.mjs inspect <mission> | apply <mission> <roster.json> [--dry-run] [--auto-start N] [--faction {GUID}] [--world Worlds/X.ent] [--backup <dir>] | check <mission> | deps <mission> [--remove] | compile <mission>");
    process.exit(cmd ? 1 : 0);
}
