// Builds the throwaway TS_LoadoutSpike addon. Usage: node build-spike.mjs <a|b|c>
//   a = vanilla only, b = + RHS characters/items, c = + toolkit lobby child
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const STAGE = process.argv[2] ?? "a";
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = "D:/VSCode_dev/arma-reforger/ts-mission-builder";
const VAN = "D:/VSCode_dev/arma-reforger/reference/ReforgerData";
const OUT = "C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench/addons/TS_LoadoutSpike";
const lib = await import(pathToFileURL(join(REPO, "generator/lib.mjs")).href);
const { ARSENAL_POOL } = await import(pathToFileURL(join(REPO, "generator/arsenal-pool.mjs")).href);
const cat = await import(pathToFileURL(join(REPO, "generator/catalogue.mjs")).href);
const vindex = JSON.parse(gunzipSync(readFileSync(join(REPO, "input/addon-audit/_vanilla-index.json.gz"))));
const vguid = (p) => vindex.byPath[p.toLowerCase()];
const vref = (p) => { const g = vguid(p); if (!g) throw new Error("no vanilla GUID for " + p); return `{${g}}${p}`; };

// ---------- file helpers ----------
const files = new Map();
const put = (rel, text) => files.set(rel, text.replace(/\r\n/g, "\n"));
let seq = 0;
const guid = () => "7A10AD0057" + (++seq).toString(16).toUpperCase().padStart(6, "0");

// ---------- test prefabs ----------
const RIFLEMAN = vref("Prefabs/Characters/Factions/BLUFOR/US_Army/Character_US_Rifleman.et");
const RIFLEMAN_ID = "52092032B0E62200";
const MAG = vref("Prefabs/Weapons/Magazines/Magazine_556x45_STANAG_30rnd_M855_M856_Last_5Tracer.et");
const MARK = vref("Prefabs/Weapons/Grenades/Grenade_RGD5.et"); // not in the US rifleman kit
const SMOKE = vref("Prefabs/Weapons/Grenades/Smoke_ANM8HC.et");
const CANTEEN = vref("Prefabs/Items/Equipment/Canteens/Canteen_US_01.et");
const RADIO = vref("Prefabs/Items/Equipment/Radios/Radio_ANPRC68.et");
const COMPASS = vref("Prefabs/Items/Equipment/Compass/Compass_SY183.et");
const MAP = vref("Prefabs/Items/Equipment/Maps/Map_Paper_01/PaperMap_01_folded_US.et");
const BACKPACK = vref("Prefabs/Items/Equipment/Backpacks/Backpack_ALICE_Medium.et");
const CARBINE = vref("Prefabs/Weapons/Rifles/M16/Rifle_M16A2_carbine.et");
const POUCH_PATH = "Prefabs/Items/Equipment/Accessories/Pouch_ALICE_30rnd_STANAG/Pouch_ALICE_30rnd_STANAG.et";
const VEST = "Vest/Vest_ALICE_rifleman.et";
const INHERITED = { pants: "5D7CAAFB9235E902", flashlight: "5D7CAAFB9235E903", canteen1: "7A13C0A0F1A85003", canteen2: "7A13C0A0F1A85004", mag1: "54A49B42D138207E", mag2: "5538C040738A83D1", butt: "5538C040737C0BE0" };

const entry = (target, items, purpose) => `    ItemsInitConfigurationItem "{${guid()}}" {\n${target === null ? "" : `     TargetStorage "${target}"\n`}${purpose ? `     TargetPurpose ${purpose}\n` : ""}     PrefabsToSpawn {\n      ${items.map((i) => `"${i}"`).join(" ")}\n     }\n    }\n`;
const blank = (g) => `    ItemsInitConfigurationItem "{${g}}" {\n     PrefabsToSpawn {\n     }\n    }\n`;
const rep = (x, n) => Array(n).fill(x);
function charPrefab(name, { parent = RIFLEMAN, id = RIFLEMAN_ID, slots = "", weapons = "", entries = "" }) {
  let body = "";
  if (weapons) body += weapons;
  if (slots) body += `  BaseLoadoutManagerComponent "{520EA1D2DB11821E}" {\n   Slots {\n${slots}   }\n  }\n`;
  if (entries) body += `  SCR_InventoryStorageManagerComponent "{520EA1D2DB118DE5}" {\n   InitialInventoryItems {\n${entries}   }\n  }\n`;
  const rel = `Prefabs/Spike/${name}.et`; const g = guid();
  put(rel, `SCR_ChimeraCharacter : "${parent}" {\n ID "${id}"\n components {\n${body} }\n}\n`);
  put(rel + ".meta", lib.meta("EntityTemplateResourceClass", g, rel));
  return `{${g}}${rel}`;
}
const tests = [];
// X1: the proposed emission — blank every inherited entry, append fresh ones, swap backpack + weapon
tests.push(charPrefab("X1_clean_edit", {
  weapons: `  CharacterWeaponSlotComponent "{520EA1D2F659CFAB}" {\n   WeaponTemplate "${CARBINE}"\n  }\n`,
  slots: `    LoadoutSlotInfo Back {\n     Prefab "${BACKPACK}"\n    }\n`,
  entries: Object.values(INHERITED).map(blank).join("") +
    entry("Pants/Pants_US_BDU.et", [RADIO, COMPASS, MAP]) +
    entry("Back/Backpack_ALICE_Medium.et", [...rep(MAG, 6), SMOKE, SMOKE]) +
    entry(`${VEST}/MagPouch/Pouch_ALICE_30rnd_STANAG.et`, rep(MAG, 4)) +
    entry(VEST, [CANTEEN], 64),
}));
tests.push(charPrefab("X2_overflow", { entries: entry(`${VEST}/MagPouch/Pouch_ALICE_30rnd_STANAG.et`, rep(MAG, 5)) }));
tests.push(charPrefab("X3a_bad_file", { entries: entry("Vest/Vest_DOES_NOT_EXIST.et", [MARK, MARK]) }));
tests.push(charPrefab("X3b_bad_subslot", { entries: entry(`${VEST}/NoSuchSlot/Pouch_ALICE_30rnd_STANAG.et`, [MARK, MARK]) }));
tests.push(charPrefab("X4_no_target", { entries: entry(null, [MARK, MARK]) }));
tests.push(charPrefab("X5_vest_root", { entries: entry(VEST, [MARK, MARK]) }));
tests.push(charPrefab("X6_prefab_path_6", { entries: blank(INHERITED.mag1) + blank(INHERITED.mag2) + entry(POUCH_PATH, rep(MAG, 6)) }));
tests.push(charPrefab("X6b_prefab_path_9", { entries: blank(INHERITED.mag1) + blank(INHERITED.mag2) + entry(POUCH_PATH, rep(MAG, 9)) }));
tests.push(charPrefab("X7_dims", { entries: blank(INHERITED.pants) + entry("Pants/Pants_US_BDU.et", [CANTEEN]) }));
tests.push(charPrefab("X8_purpose64_no_slot", { entries: entry("Pants/Pants_US_BDU.et", [MARK], 64) }));
tests.push(charPrefab("X9_blank_only", { entries: Object.values(INHERITED).map(blank).join("") }));
const FLASH = vref("Prefabs/Items/Equipment/Flashlights/Flashlight_MX991/Flashlight_MX991.et");
const JACKET = "Jacket/Jacket_US_BDU.et";
tests.push(charPrefab("X10_flashlight_vest_root", { entries: blank(INHERITED.flashlight) + entry(VEST, [FLASH], 64) }));
tests.push(charPrefab("X12_jacket_full_then_flashlight", { entries: blank(INHERITED.flashlight) + entry(JACKET, rep(MAG, 3)) + entry(JACKET, [FLASH], 64) }));
tests.push(charPrefab("X13_jacket_flashlight_then_full", { entries: blank(INHERITED.flashlight) + entry(JACKET, [FLASH], 64) + entry(JACKET, rep(MAG, 3)) }));
tests.push(charPrefab("X14_jacket_room_then_flashlight", { entries: blank(INHERITED.flashlight) + entry(JACKET, [MAG]) + entry(JACKET, [FLASH], 64) }));
const rhsTests = [];
if (STAGE === "b") {
  const harvest0 = JSON.parse(readFileSync(join(REPO, "input/characters-harvest.json"), "utf8"));
  const row = harvest0.flatMap((f) => f.rows).find((r) => /RHS_USAF_USMC_MEF\/Character_RHS_USAF_USMC_Rifleman\.et$/.test(r.path));
  const PMAG = "{A540E8600876C2A2}Prefabs/Weapons/Magazines/Pmag/Magazine_556x45_PmagWindowed_MCT_30rnd_M855A1_last5tracer.et";
  const POUCH2 = "Vest/Vest_PCGen_III_rifleman_filbe.et/filbevest2/Pouch_FILBE_doubleM4_2.et";
  const o = { parent: row.ref, id: "520EC961A090BBD5" };
  rhsTests.push(row.ref);
  rhsTests.push(charPrefab("R1_wrong_type_in_typed_pouch", { ...o, entries: blank("607EC165EA2B4CBE") + entry(POUCH2, [COMPASS, PMAG]) }));
  rhsTests.push(charPrefab("R2_three_mags_in_double_pouch", { ...o, entries: blank("607EC165EA2B4CBE") + entry(POUCH2, [PMAG, PMAG, PMAG]) }));
  rhsTests.push(charPrefab("R3_m67_in_mag_pouch", { ...o, entries: blank("607EC165EA2B4CBE") + entry(POUCH2, [vref("Prefabs/Weapons/Grenades/Grenade_M67.et")]) }));
}

// ---------- lists ----------
function* walk(dir) { for (const e of readdirSync(dir)) { const p = join(dir, e); if (statSync(p).isDirectory()) yield* walk(p); else if (p.endsWith(".et")) yield p; } }
const SKIP = /_Base\.et$|BaseLoadout|Random/i;
const characters = [RIFLEMAN, ...tests];
const noGuid = [];
for (const f of walk(join(VAN, "Prefabs/Characters/Factions"))) {
  if (SKIP.test(f)) continue;
  const rel = f.slice(VAN.length + 1).replace(/\\/g, "/");
  const g = vguid(rel); if (!g) { noGuid.push(rel); continue; }
  characters.push(`{${g}}${rel}`);
}
let items = ARSENAL_POOL.map((i) => i.ref);
const deps = ["58D0FB3206B6F859"];
if (STAGE === "b") {
  deps.push(...cat.MODS.rhs.dependencies);
  const harvest = JSON.parse(readFileSync(join(REPO, "input/characters-harvest.json"), "utf8"));
  const rows = harvest.flatMap((f) => (/^RHS_/.test(f.key) ? f.rows : [])).filter((r) => r.status === "OK" && r.ships !== false && r.guid);
  characters.length = 0; characters.push(RIFLEMAN, ...tests, ...rhsTests, ...rows.map((r) => r.ref));
  items = [...(cat.MOD_ARSENAL_POOLS.rhs ?? []).map((i) => i.ref), ...ARSENAL_POOL.map((i) => i.ref)];
}
if (STAGE === "c") {
  deps.push("6906F4528B72651A");
  const x1 = tests[0];
  const [lobby] = lib.lobbyKitPrefabs([x1]);
  put(lobby.path, lobby.content); put(lobby.path + ".meta", lib.meta("EntityTemplateResourceClass", lobby.guid, lobby.path));
  characters.length = 0; characters.push(RIFLEMAN, x1, `{${lobby.guid}}${lobby.path}`);
  items = [];
}

// ---------- addon skeleton ----------
put("addon.gproj", `GameProject {\n ID "TSLoadoutSpike"\n GUID "7A10AD0057FFFF01"\n TITLE "TS Loadout Spike"\n Dependencies {\n${deps.map((d) => `  "${d}"`).join("\n")}\n }\n Configurations {\n${["PC", "XBOX_ONE", "XBOX_SERIES", "PS4", "PS5", "HEADLESS"].map((p) => `  GameProjectConfig ${p} {\n  }`).join("\n")}\n }\n}\n`);
put("Worlds/TS_LoadoutSpike.ent", `SubScene {\n Parent "${cat.TERRAINS.arland.parent}"\n}\n`);
put("Worlds/TS_LoadoutSpike.ent.meta", lib.meta("ENTResourceClass", "7A10AD0057FFFF02", "Worlds/TS_LoadoutSpike.ent"));
const list = (arr) => arr.map((r) => `  "${r}"`).join("\n");
put("Worlds/TS_LoadoutSpike_Layers/default.layer", `TS_LoadoutSpikeRunner Runner {\n coords 1500 40 2500\n m_aCharacters {\n${list(characters)}\n }\n${items.length ? ` m_aItems {\n${list(items)}\n }\n` : ""}}\n`);
put("scripts/Game/TS_LoadoutSpike/TS_LoadoutSpikeRunner.c", readFileSync(join(HERE, "TS_LoadoutSpikeRunner.c"), "utf8"));

// ---------- write ----------
for (const d of ["Prefabs", "Worlds", "scripts", "Scripts"]) if (existsSync(join(OUT, d))) rmSync(join(OUT, d), { recursive: true, force: true });
for (const [rel, text] of files) { const p = join(OUT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); }
writeFileSync(join(HERE, `lists-${STAGE}.json`), JSON.stringify({ characters, items, tests, rhsTests }, null, 1));
console.log(`stage ${STAGE}: ${files.size} files → ${OUT}`);
console.log(`characters ${characters.length} (tests ${tests.length}), items ${items.length}, vanilla chars without GUID ${noGuid.length}`, noGuid.slice(0, 5));
console.log("deps", deps.join(" "));
