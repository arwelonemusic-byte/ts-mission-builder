// Harvest arsenal item pools (Arsenal Builder browse lists) from unpacked game
// and mod data. Run manually after a re-extraction:
//   node generator/tools/harvest-arsenal-pool.mjs [--only vanilla,uk,rhs-afrf,rhs-usaf,rhs-ion,bundeswehr,tf-turrets,koket]
//
// Per source: EntityCatalog .confs decide WHAT exists (catalog-driven rule —
// never folder-scan); display names resolve through the prefab .et inheritance
// chain (Name "#..." key, mod root first then vanilla) into the positional
// string tables (en + ru). The {GUID}path prefab ref is the item identity.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REF = "D:/VSCode_dev/arma-reforger/reference/ReforgerData";
const BF = "D:/VSCode_dev/arma-reforger/reference/British Forces";
const RHS = "D:/VSCode_dev/arma-reforger/reference/RHS Status Quo";
const BW = "D:/VSCode_dev/arma-reforger/reference/Bundeswehr Mod";
const TF_CORE = "D:/VSCode_dev/arma-reforger/reference/Tactical Flava - Core";
const TF_TURRETS = "D:/VSCode_dev/arma-reforger/reference/Tactical Flava - Turrets";
const KOKET = "D:/VSCode_dev/arma-reforger/reference/Koket Camera";
// TF Core-owned items that belong to the Turrets pool (their prefabs ship in
// Core, the turrets that use them in the Turrets module).
const TF_CORE_TURRET_ITEMS = new Set([
  "{1085CCC052C7F50D}Prefabs/Weapons/Magazines/AGS-17/Magazine_30mm_AGS17_29rnd_VOG17M.et",
  "{6D518F289805B8A1}Prefabs/Weapons/Magazines/NSV/Box_127x108_KORD_50rnd_4AP_1APIT.et",
  "{44061BF1CB0C78C9}Prefabs/Weapons/Magazines/NSV/Box_127x108_KORD_150rnd_4AP_1APIT.et",
  "{B623482E2704B69B}Prefabs/Weapons/Attachments/Optics/Optic_PAG17/Optic_PAG17.et",
  "{DE25A434026D99AC}Prefabs/Weapons/Tripods/BGM71TOW/Part_BGM-71D_Launcher.et",
]);

// Aircraft/vehicle pylon+ammo items (rocket pods, heli rockets, vehicle ammo
// boxes): the arsenal crate UI never displays them and they're useless as
// crate content — excluded from the pools entirely (user decision 2026-08-12).
const EXCLUDED_TYPES = new Set(["HELICOPTER", "VEHICLE"]);
// Individual dead entries: never displayed by the crate AND junk data (the
// RHS VKPO underwear layers' names resolve to the "Pick up" interaction verb).
const EXCLUDED_REFS = new Set([
  "{34B3B2E5CC452F8A}Prefabs/Characters/Uniforms/VKPO/Undershirt_Demiseason_VKPO.et",
  "{C4D2963435559DD6}Prefabs/Characters/Uniforms/VKPO/Undershirt_Summer_VKPO.et",
  // Bundeswehr: 24 magazine/grenade/dump pouch SHELLS — mesh + worn-model
  // cloth component only (no storage, no item attributes, no name, no size);
  // vest attachments the arsenal storage never lists (hidden in both the WCS
  // and the TS capture UI, 2026-09-16) → useless as crate content (user
  // decision 2026-09-16). The 8 real pouches (Hydration/IFAK/MG/Utility ×2
  // camos) carry SCR_UniversalInventoryStorageComponent and stay.
  "{FD65E87014BF84E9}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Dumppouch.et",
  "{34FAB4319205A17A}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Dumppouch_3FT.et",
  "{22AF156120D62B82}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Grenade.et",
  "{DF62CB4F879FC858}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Grenade_3FT.et",
  "{0C3D787B8EE34AB7}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_1.et",
  "{57453F40E11D8E57}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_1_3FT.et",
  "{05105613DDB24586}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_2.et",
  "{E5927DABBEBFBDCF}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_2_3FT.et",
  "{E08C1AEAD157D2ED}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_3.et",
  "{8BDF43F28BDE5347}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_3_3FT.et",
  "{F8B236D94FD315AB}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_1.et",
  "{70C97965E6C89047}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_1_3FT.et",
  "{3D38D85071AC6170}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_2.et",
  "{C21E3B8EB96AA3DF}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_2_3FT.et",
  "{B4F0A049C18D7935}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_3.et",
  "{AC5305D78C0B4D57}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_3_3FT.et",
  "{7BA6D0617F64EFB9}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_MP7.et",
  "{DD6F38ADCCFD3CF2}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_MP7_3FT.et",
  "{2FC8BC8C7B23F390}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_Pistol_1.et",
  "{77CB40E72BFDBF47}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_Pistol_1_3FT.et",
  "{723867C5FEAAAD12}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_Pistol_2.et",
  "{C51C020C745F8CDF}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_Pistol_2_3FT.et",
  "{F52277291EAAD087}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Smokegrenade.et",
  "{5EFC73E05CDD7D76}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Smokegrenade_3FT.et",
]);

// Hand-curated name fixes for author-data quirks (applied after resolution,
// BEFORE the same-name disambiguation — colliding overrides get the token
// suffix automatically). Keyed by full {GUID}path ref.
const NAME_OVERRIDES = {
  // BF points these prefabs' Name at a DESCRIPTION string ("Stops bleeding
  // when applied" / "Останавливает кровотечение при наложении")
  "{E67E7932C86FBB96}Prefabs/Items/Medicine/FieldDressing_UK_01.et": { name: "Bandage", nameRu: "Бинт" },
  "{06858A926A75DE90}Prefabs/Items/Medicine/FieldDressing_UK_Taped_01.et": { name: "Bandage", nameRu: "Бинт" },
  // BF's 12x42 scope parents a stale path (Optic_SB_PM_12x42_base.et, file is
  // now Optic_SB_PM_L13A1_12x42_base.et, and no ref carries that GUID with the
  // new path) — names = its base's #BF-Item_Optic_SBPM_12x42_Name (BF 1.0.71)
  "{A50B0D66391CFC47}Prefabs/Weapons/Attachments/Optics/Optic_SB_PM/Optic_SB_PM_L13A1_12x42.et": { name: "12x42mm L13A1 SF Telescope", nameRu: "Прицел 12×42 мм L13A1 (спецназ)" },
  // RHS AK-74 RHS-magazine variants inherit a generic "Weapon" key
  "{6408F2C84AE5DBD0}Prefabs/Weapons/Rifles/AK74/Rifle_AK74_RHSMag.et": { name: "AK-74 (RHS Mag)", nameRu: "АК-74 (магазины RHS)" },
  "{6733EB7DB00E7067}Prefabs/Weapons/Rifles/AK74/Rifle_AK74N_RHSMag.et": { name: "AK-74N (RHS Mag)", nameRu: "АК-74Н (магазины RHS)" },
  // Prefab missing from every extraction (humanized fallback) — real in-game
  // name read from the crate tooltip during the AFRF clothing capture
  "{8266820FFDE17477}Prefabs/Characters/Handwear/Gloves_Wool_01/Gloves_Wool_01.et": { name: "Woolen gloves", nameRu: "Шерстяные перчатки" },
  // RHS points these prefabs' Name at UI action strings ("Attach: %1" /
  // "Change fire mode") — real names read from the crate tooltips during the
  // AFRF ammo capture (2026-08-16); RU follows the sibling-scope convention
  // ("Прицел 1П29" / "Прицел ПСО-1M2-1")
  "{C850A33226B8F9C1}Prefabs/Weapons/Attachments/Optics/Optic_PSO1/Optic_PSO1.et": { name: "PSO-1 Scope", nameRu: "Прицел ПСО-1" },
  "{1ABABE3551512B0A}Prefabs/Weapons/Attachments/Underbarrel/UGL_GP25.et": { name: "GP-25", nameRu: "ГП-25" },
  // Same quirk class, found during the ION capture (2026-08-17): real names
  // read from the crate tooltips. The two ION morale patches are literally
  // named "Patch" in-game — the same-name disambiguation appends their
  // basename tokens ("Patch (BlackStatic)" / "(ContrleTheNoise)").
  "{BD496EE1B40DC510}Prefabs/Weapons/Attachments/Optics/Optic_4x20/Optic_4x20.et": { name: "4×20 Carry Handle Scope", nameRu: "Прицел 4×20" },
  "{9B6B61BB3FE3DFB0}Prefabs/Items/Equipment/Radios/Radio_ANPRC77.et": { name: "AN/PRC-77 Radio" },
  "{DB41FC7E83B3EFDC}Prefabs/Items/Equipment/Patches/Patch_ION_BlackStatic.et": { name: "Patch" },
  "{711D0B97E5B0B285}Prefabs/Items/Equipment/Patches/Patch_ION_ContrleTheNoise.et": { name: "Patch" },
  // Bundeswehr (2026-09-15): the PzF3 round prefabs carry NO Name at all and the
  // magazine pouches point at an RHS pouch key (#RHS-Vest_Blueforce_Pouch_Name)
  // that no shipped string table defines — names composed from the prefab
  // basenames (the mod's own naming scheme: "Magazinepouch G36 (3FT)").
  "{AA735CE9A40FD288}Prefabs/Weapons/Magazines/BWAR_Magazine_PzF3_1rnd_DM32_AS.et": { name: "PzF3 DM32 Bunkerfaust Round", nameRu: "Выстрел PzF3 DM32 (Bunkerfaust)" },
  "{11ED2DBDE8EECA48}Prefabs/Weapons/Magazines/BWAR_Magazine_PzF3_1rnd_DM72A1_HEAT.et": { name: "PzF3 DM72A1 HEAT Round", nameRu: "Выстрел PzF3 DM72A1 (кумулятивный)" },
  "{FD65E87014BF84E9}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Dumppouch.et": { name: "Dump Pouch", nameRu: "Сбросная сумка" },
  "{34FAB4319205A17A}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Dumppouch_3FT.et": { name: "Dump Pouch (3FT)", nameRu: "Сбросная сумка (3FT)" },
  "{05105613DDB24586}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_2.et": { name: "Magazine Pouch G28 (2)", nameRu: "Подсумок G28 (2)" },
  "{E5927DABBEBFBDCF}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_2_3FT.et": { name: "Magazine Pouch G28 (2, 3FT)", nameRu: "Подсумок G28 (2, 3FT)" },
  "{E08C1AEAD157D2ED}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_3.et": { name: "Magazine Pouch G28 (3)", nameRu: "Подсумок G28 (3)" },
  "{8BDF43F28BDE5347}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G28_3_3FT.et": { name: "Magazine Pouch G28 (3, 3FT)", nameRu: "Подсумок G28 (3, 3FT)" },
  "{3D38D85071AC6170}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_2.et": { name: "Magazine Pouch G36 (2)", nameRu: "Подсумок G36 (2)" },
  "{C21E3B8EB96AA3DF}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_2_3FT.et": { name: "Magazine Pouch G36 (2, 3FT)", nameRu: "Подсумок G36 (2, 3FT)" },
  "{B4F0A049C18D7935}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_3.et": { name: "Magazine Pouch G36 (3)", nameRu: "Подсумок G36 (3)" },
  "{AC5305D78C0B4D57}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_G36_3_3FT.et": { name: "Magazine Pouch G36 (3, 3FT)", nameRu: "Подсумок G36 (3, 3FT)" },
  "{7BA6D0617F64EFB9}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_MP7.et": { name: "Magazine Pouch MP7", nameRu: "Подсумок MP7" },
  "{DD6F38ADCCFD3CF2}Prefabs/Items/Equipment/Accessoires/BWAR_Pouches_Magazine_MP7_3FT.et": { name: "Magazine Pouch MP7 (3FT)", nameRu: "Подсумок MP7 (3FT)" },
  // Bundeswehr 0.3.0 (2026-12-17): the two unit patches are children of the
  // blank NATO rank patch and inherit its name ("Rank Patch for S (OR-1)");
  // only their mesh differs. Named after the prefab so they do not read as
  // rank patches.
  "{4C8F3D0189F01132}Prefabs/Items/Equipment/Patches/BWAR_Patch_3JgKp.et": { name: "Unit Patch 3JgKp", nameRu: "Нашивка подразделения 3JgKp" },
  "{9103C90C341FC394}Prefabs/Items/Equipment/Patches/BWAR_Patch_BWMod.et": { name: "Patch BWMod", nameRu: "Нашивка BWMod" },
  // Tactical Flava Turrets (2026-12-17): bare generic names next to vanilla
  // twins ("Tripod", "6T7 Tripod" = the vanilla NSV tripod's name) and the
  // TOW kit's acronyms (string-table descriptions: LBB = "ITAS external
  // battery box", FCS = "the guidance unit"). The TOW missile tube's
  // ItemDisplayName is the literal "TOW-2A RF", but a nested ammo-type block
  // carries "#TF-Weapon-ATGM_AP" first, so the key lookup resolves "AP".
  "{A3C6331E6B142F34}Prefabs/Items/Equipment/Tripods/6G10/Part_6G10_Tripod.et": { name: "6G10 Tripod (AGS-17)", nameRu: "Станок 6Г10 (АГС-17)" },
  "{A91385D8F4EC7844}Prefabs/Items/Equipment/Tripods/6T7/Part_NSV_Tripod_TF.et": { name: "6T7 Tripod (KORD)", nameRu: "Тренога 6T7 (КОРД)" },
  "{E850E811DBCFB9EE}Prefabs/Weapons/Tripods/BGM71TOW/Part_4_BGM-71D_FCS.et": { name: "TOW Battery Box (LBB)", nameRu: "Аккумуляторный блок TOW (LBB)" },
  "{1B3C0AA21203A575}Prefabs/Weapons/Tripods/BGM71TOW/tow_FCS_battery.et": { name: "TOW Guidance Unit (FCS)", nameRu: "Блок наведения TOW (FCS)" },
  "{DE25A434026D99AC}Prefabs/Weapons/Tripods/BGM71TOW/Part_BGM-71D_Launcher.et": { name: "TOW-2A RF Missile", nameRu: "Ракета TOW-2A RF" },
};

// Complete enums (scripts/Game/Components/Arsenal/SCR_EArsenalItem{Type,Mode}.c) —
// an unknown token means the parser drifted or the game added members: hard error.
const ITEM_TYPES = new Set([
  "RIFLE", "PISTOL", "LETHAL_THROWABLE", "ROCKET_LAUNCHER", "MACHINE_GUN", "HEAL",
  "BACKPACK", "SNIPER_RIFLE", "NON_LETHAL_THROWABLE", "HEADWEAR", "TORSO",
  "VEST_AND_WAIST", "LEGS", "FOOTWEAR", "RADIO_BACKPACK", "EQUIPMENT",
  "WEAPON_ATTACHMENT", "EXPLOSIVES", "HANDWEAR", "MORTARS", "HELICOPTER", "VEHICLE",
  // Mod-extended enum members (script-side `modded enum`): Bundeswehr rank/unit patches
  "BWAR_PATCHES",
]);
const ITEM_MODES = new Set([
  "DEFAULT", "WEAPON", "WEAPON_VARIANTS", "AMMUNITION", "CONSUMABLE", "ATTACHMENT",
  "SUPPORT_STATION", "PYLON",
]);

// --- Sources -----------------------------------------------------------------
// catalogs: [conf path, faction tag][]. roots: prefab/name resolution order
// (own data first, vanilla fallback — mod prefabs inherit vanilla bases).
// normalizeCategory maps the source's m_sIdentifier labels onto the vanilla
// category set; return null to exclude the entry.
const ukArsenalDir = join(BF, "Configs", "EntityCatalog", "UK", "Arsenal Lists");
const SOURCES = [
  {
    key: "vanilla",
    outFile: "arsenal-pool.mjs",
    constName: "ARSENAL_POOL",
    header: "Full vanilla arsenal item pool (Arsenal Builder browse list).",
    roots: [REF],
    stringTables: [join(REF, "Language", "localization")],
    // FactionLess's single entry (personal belongings) is civilian kit.
    catalogs: ["US", "USSR", "FIA", "CIV", "FactionLess"].map((dir) => [
      join(REF, "Configs", "EntityCatalog", dir, `InventoryItems_EntityCatalog_${dir === "FactionLess" ? "Factionless" : dir}.conf`),
      dir === "FactionLess" ? "CIV" : dir,
    ]),
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null; // cost-calc bookkeeping
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    key: "uk",
    outFile: "arsenal-pool-uk.mjs",
    constName: "ARSENAL_POOL_UK",
    header: "British Forces arsenal item pool (mod id \"uk\", faction UK).",
    roots: [BF, REF],
    stringTables: [join(BF, "Language", "BritishForces_localization"), join(REF, "Language", "localization")],
    // UK_Arsenal_*.conf are aggregators (no direct entries); *_Hidden.conf =
    // internal LAW80 mechanism parts. Era overlap (1983/1989/All) dedupes by ref.
    catalogs: readdirSync(ukArsenalDir)
      .filter((f) => f.endsWith(".conf") && !/^UK_Arsenal_/.test(f) && !/_Hidden\.conf$/.test(f))
      .sort()
      .map((f) => [join(ukArsenalDir, f), "UK"]),
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null; // incl. the mod's "calulation" typo
      const base = cat.replace(/\s*-\s*(1983|1989|All).*$/, "").trim();
      const MAP = { Explosives: "Throwable and Explosives", Deployables: "DeployableParts", Others: "Other" };
      return MAP[base] ?? base;
    },
  },
  {
    // RHS is harvested per faction (AFRF -> USAF -> ION); each gets its own
    // pool file, merged under MODS id "rhs" in catalogue.mjs.
    key: "rhs-afrf",
    outFile: "arsenal-pool-rhs-afrf.mjs",
    constName: "ARSENAL_POOL_RHS_AFRF",
    header: "RHS AFRF arsenal item pool (mod id \"rhs\", faction RHS_AFRF).",
    roots: [RHS, REF],
    stringTables: [join(RHS, "Language", "rhs_localization"), join(REF, "Language", "localization")],
    catalogs: [[join(RHS, "Configs", "EntityCatalog", "RHS_MSV", "MSV_InventoryItems.conf"), "RHS_AFRF"]],
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null;
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    key: "rhs-usaf",
    outFile: "arsenal-pool-rhs-usaf.mjs",
    constName: "ARSENAL_POOL_RHS_USAF",
    header: "RHS USAF arsenal item pool (mod id \"rhs\", faction RHS_USAF).",
    roots: [RHS, REF],
    stringTables: [join(RHS, "Language", "rhs_localization"), join(REF, "Language", "localization")],
    catalogs: [[join(RHS, "Configs", "EntityCatalog", "USMC", "USMC_InventoryItems.conf"), "RHS_USAF"]],
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null;
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    key: "rhs-ion",
    outFile: "arsenal-pool-rhs-ion.mjs",
    constName: "ARSENAL_POOL_RHS_ION",
    header: "RHS ION arsenal item pool (mod id \"rhs\", faction RHS_ION).",
    roots: [RHS, REF],
    stringTables: [join(RHS, "Language", "rhs_localization"), join(REF, "Language", "localization")],
    catalogs: [[join(RHS, "Configs", "EntityCatalog", "ION", "ION_InventoryItems.conf"), "RHS_ION"]],
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null;
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    // Bundeswehr Mod (2026-09-15): one catalog, faction BWAR. The catalog also
    // lists ~20 vanilla items (US medical kit, M14/M15 mines, M112, radios…) —
    // they dedupe against the vanilla pool in the modal by ref. The mod's own
    // "BWAR_PATCHES" category/type (rank + unit patches: 43 until 0.2.1, 46 since 0.3.0) folds into Other.
    key: "bundeswehr",
    outFile: "arsenal-pool-bundeswehr.mjs",
    constName: "ARSENAL_POOL_BUNDESWEHR",
    header: "Bundeswehr Mod arsenal item pool (mod id \"bundeswehr\", faction BWAR).",
    roots: [BW, REF],
    stringTables: [join(BW, "Language", "BWAR_Localization"), join(REF, "Language", "localization")],
    catalogs: [[join(BW, "Configs", "EntityCatalog", "BWAR", "BWAR_InventoryItems_EntityCatalog.conf"), "BWAR"]],
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null;
      if (cat === "BWAR_PATCHES") return "Other";
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    // Tactical Flava Turrets (2026-12-17): the PORTABLE turret parts only —
    // tripods, guns, launch containers, sights and their ammo (vanilla
    // DeployableParts pattern: SCR_MultiPartDeployableItemComponent on
    // DeployablePart_Main_Base). Every TF catalog lives in TF Core and lists
    // the whole bundle's items (Weapons, Clothes, BM-21…), so `include` keeps
    // the Turrets-owned prefabs (minus the 1L271 counter-battery radar kit —
    // not a turret, it needs TF's power/fuel systems) plus the Core-owned
    // items the turrets need: AGS-17 VOG-17M box, KORD belt boxes, the PAG-17
    // sight (AGS-17 PAG-17 variant) and the BGM-71D missile tube (TOW ammo).
    // TF_RF / TF_US catalogs are tagged USSR / US: they extend those sides and
    // TF's own demo factions are not Builder factions.
    key: "tf-turrets",
    outFile: "arsenal-pool-tf-turrets.mjs",
    constName: "ARSENAL_POOL_TF_TURRETS",
    header: "Tactical Flava Turrets portable-part pool (equipment mod id \"tfturrets\").",
    roots: [TF_TURRETS, TF_CORE, REF],
    stringTables: [join(TF_CORE, "Language", "tf_localization"), join(REF, "Language", "localization")],
    catalogs: [
      [join(TF_CORE, "Configs", "EntityCatalog", "TF_RF", "InventoryItems_EntityCatalog_TF_RF.conf"), "USSR"],
      [join(TF_CORE, "Configs", "EntityCatalog", "TF_US", "InventoryItems_EntityCatalog_TF_US.conf"), "US"],
      [join(TF_CORE, "Configs", "EntityCatalog", "USSR", "InventoryItems_EntityCatalog_USSR.conf"), "USSR"],
    ],
    include(ref) {
      const path = ref.replace(/^\{[A-F0-9]+\}/, "");
      if (/1L271/.test(path)) return false; // radar kit + its manual
      if (existsSync(join(TF_TURRETS, path))) return true;
      return TF_CORE_TURRET_ITEMS.has(ref);
    },
    normalizeCategory(cat) {
      if (cat.startsWith("Attachments (Not in arsenal")) return null;
      return cat === "Others" ? "Other" : cat;
    },
  },
  {
    // Koket Camera (2026-12-17, the TS film camera): one "KOKET Camera"
    // multi-list appended to each of the four vanilla faction item catalogs
    // (delta overrides of the vanilla paths/GUIDs), the same 13 items in each.
    // Names are literal (the mod ships no string tables, so no RU). The camera
    // is a Handgun_Base child (sidearm slot); the bag is a backpack.
    key: "koket",
    outFile: "arsenal-pool-koket.mjs",
    constName: "ARSENAL_POOL_KOKET",
    header: "Koket Camera item pool (equipment mod id \"koket\").",
    roots: [KOKET, REF],
    stringTables: [join(REF, "Language", "localization")],
    catalogs: ["US", "USSR", "FIA", "CIV"].map((f) => [join(KOKET, "Configs", "EntityCatalog", f, `InventoryItems_EntityCatalog_${f}.conf`), f]),
    normalizeCategory(cat, ref) {
      return /\/Backpacks\//.test(ref) ? "Backpacks and Vests" : "Equipment";
    },
  },
];

// --- String tables -----------------------------------------------------------
// Positional two-array format: Ids { "AR-..." ... } Texts { "..." ... }, Nth id
// maps to Nth text. A line whose content ends with a trailing backslash
// continues the SAME entry on the next line — join before counting or the
// mapping silently shifts (~200 vanilla entries).
function parseStringTable(path) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  const ids = [];
  const texts = [];
  let mode = "seek-ids";
  let bucket = null;
  let continuing = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (mode === "seek-ids") {
      if (line === "Ids {") { mode = "collect"; bucket = ids; }
      continue;
    }
    if (mode === "seek-texts") {
      if (line === "Texts {") { mode = "collect"; bucket = texts; }
      continue;
    }
    if (mode === "collect") {
      if (!continuing && line === "}") {
        mode = bucket === ids ? "seek-texts" : "done";
        bucket = null;
        continue;
      }
      const hasCont = line.endsWith("\\");
      const body = hasCont ? line.slice(0, -1).trimEnd() : line;
      const first = body.indexOf('"');
      const last = body.lastIndexOf('"');
      const content = first !== -1 && last > first ? body.slice(first + 1, last) : body;
      if (continuing) bucket[bucket.length - 1] += "\n" + content;
      else bucket.push(content);
      continuing = hasCont;
    }
  }
  if (ids.length === 0 || ids.length !== texts.length) {
    console.error(`string table ${path}: ids=${ids.length} texts=${texts.length} — refusing to continue`);
    process.exit(1);
  }
  return new Map(ids.map((id, i) => [id, texts[i]]));
}

/** Merge tables: earlier paths win (mod table before vanilla fallback). */
function mergeTables(maps) {
  const out = new Map();
  for (const m of maps.reverse()) for (const [k, v] of m) out.set(k, v);
  return out;
}

/** Key lookup with the engine's leniencies (both RHS-observed): keys match
 * case-insensitively ("glock17" vs "Glock17"), and a Name can be a HYBRID of
 * key + literal suffix ("#RHS-Weapon_AK74M_Name (B10M/B19)") — the key part
 * resolves, the remainder is appended verbatim. */
function makeResolver(table) {
  const lower = new Map();
  for (const [k, v] of table) lower.set(k.toLowerCase(), v);
  const resolve = (key) => {
    const direct = table.get(key) ?? lower.get(key.toLowerCase());
    if (direct !== undefined) return direct;
    const sp = key.indexOf(" ");
    if (sp > 0) {
      const base = table.get(key.slice(0, sp)) ?? lower.get(key.slice(0, sp).toLowerCase());
      if (base !== undefined) return base + key.slice(sp);
    }
    return undefined;
  };
  // Resolved texts can EMBED further "#KEY" tokens (RHS balaclava colors:
  // "Balaclava - #RHS-Color_OLIVE") — the engine resolves those recursively.
  return (key) => {
    let text = resolve(key);
    for (let i = 0; text !== undefined && i < 3 && text.includes("#"); i++) {
      text = text.replace(/#([A-Za-z0-9_-]+)/g, (m, k) => resolve(k) ?? m);
    }
    return text;
  };
}

// --- Catalog parse -----------------------------------------------------------
function parseCatalog(path, faction) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  const entries = [];
  let category = "";
  let cur = null;
  const flush = () => {
    if (cur && cur.ref) entries.push(cur);
    cur = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    let m;
    if ((m = line.match(/^m_sIdentifier "([^"]+)"$/))) {
      flush();
      category = m[1];
      continue;
    }
    if (line.startsWith("SCR_EntityCatalogInventoryItem ")) {
      flush();
      // m_eItemType omitted = engine default RIFLE; m_eItemMode omitted = engine
      // DEFAULT, serialized "" (emission omits the line, matching catalogue.mjs).
      cur = { ref: "", faction, category, type: "RIFLE", mode: "", enabled: true };
      continue;
    }
    if (!cur) continue;
    if ((m = line.match(/^m_sEntityPrefab "(\{[A-F0-9]+\}[^"]+)"$/))) cur.ref = m[1];
    else if ((m = line.match(/^m_bEnabled (\d)$/))) cur.enabled = m[1] !== "0";
    else if ((m = line.match(/^m_eItemType (\w+)$/))) {
      if (!ITEM_TYPES.has(m[1])) { console.error(`${path}: unknown item type ${m[1]}`); process.exit(1); }
      cur.type = m[1];
    } else if ((m = line.match(/^m_eItemMode (\w+)$/))) {
      if (!ITEM_MODES.has(m[1])) { console.error(`${path}: unknown item mode ${m[1]}`); process.exit(1); }
      cur.mode = m[1] === "DEFAULT" ? "" : m[1];
    }
  }
  flush();
  return entries;
}

// --- Prefab name resolution --------------------------------------------------
const basenameIndexes = new Map(); // root -> Map<basename, relPath[]> (lazy)
function findByBasename(refRoot, basename) {
  if (!basenameIndexes.has(refRoot)) {
    const idx = new Map();
    for (const rel of readdirSync(join(refRoot, "Prefabs"), { recursive: true })) {
      const p = String(rel).replace(/\\/g, "/");
      if (!p.endsWith(".et")) continue;
      const base = p.split("/").pop();
      if (!idx.has(base)) idx.set(base, []);
      idx.get(base).push("Prefabs/" + p);
    }
    basenameIndexes.set(refRoot, idx);
  }
  return basenameIndexes.get(refRoot).get(basename) ?? [];
}

// GUID -> current path, from every {GUID}path ref in the root whose path
// exists there. Catches renames where the basename changed too (RHS
// 0.16.5237 renamed Vest_6sh117_pouches_base -> RHS_Vest_6sh117_pouches_base
// but its children still carry the old parent path; the engine resolves by GUID).
const guidIndexes = new Map();
function findByGuid(refRoot, guid) {
  if (!guidIndexes.has(refRoot)) {
    const idx = new Map();
    for (const dir of ["Prefabs", "Configs"]) {
      if (!existsSync(join(refRoot, dir))) continue;
      for (const rel of readdirSync(join(refRoot, dir), { recursive: true })) {
        const p = String(rel);
        if (!p.endsWith(".et") && !p.endsWith(".conf")) continue;
        for (const m of readFileSync(join(refRoot, dir, p), "utf8").matchAll(/\{([A-F0-9]{16})\}([^"\s]+\.et)/g)) {
          if (!idx.has(m[1]) && existsSync(join(refRoot, m[2]))) idx.set(m[1], m[2]);
        }
      }
    }
    guidIndexes.set(refRoot, idx);
  }
  return guidIndexes.get(refRoot).get(guid) ?? null;
}

/** Walk a prefab's inheritance chain (across roots) for the first Name "#..." key. */
function nameKeyForPrefab(roots, relPath, log, depth = 0, guid = null) {
  if (depth > 4) return null;
  let path = null;
  for (const r of roots) {
    if (existsSync(join(r, relPath))) { path = join(r, relPath); break; }
  }
  if (!path) {
    for (const r of roots) {
      const hits = findByBasename(r, relPath.split("/").pop());
      if (hits.length === 1) {
        log.push(`${relPath}: stale path -> ${hits[0]}`);
        path = join(r, hits[0]);
        break;
      }
    }
    if (!path && guid) {
      for (const r of roots) {
        const hit = findByGuid(r, guid);
        if (hit) {
          log.push(`${relPath}: stale path -> ${hit} (by GUID)`);
          path = join(r, hit);
          break;
        }
      }
    }
    if (!path) {
      log.push(`${relPath}: missing from extraction (or ambiguous basename)`);
      return null;
    }
  }
  const text = readFileSync(path, "utf8");
  const name = text.match(/\bName "#([^"]+)"/);
  if (name) return { key: name[1] };
  // Mods sometimes write the display name as a LITERAL string instead of a
  // localization key (BF's 68 Pattern smock) — an own-file literal must beat
  // the parent chain, or the item inherits a wrong vanilla name.
  const literal = text.match(/ItemDisplayName [^\n]*\n\s*Name "([^"#][^"]*)"/);
  if (literal) return { literal: literal[1] };
  const parent = text.match(/^\w+ : "\{([A-F0-9]+)\}([^"]+\.et)"/m);
  if (parent) return nameKeyForPrefab(roots, parent[2], log, depth + 1, parent[1]);
  return null;
}

function humanize(ref) {
  return ref.split("/").pop().replace(/\.et$/, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
}
const prefabBasename = (ref) => ref.split("/").pop().replace(/\.et$/, "");

// --- Per-source harvest ------------------------------------------------------
function harvestSource(src) {
  console.log(`\n=== ${src.key} ===`);
  const en = mergeTables(src.stringTables.map((p) => parseStringTable(`${p}.en_us.conf`)));
  const ru = mergeTables(src.stringTables.map((p) => parseStringTable(`${p}.ru_ru.conf`)));
  const enText = makeResolver(en);
  const ruText = makeResolver(ru);
  console.log(`string tables: en ${en.size}, ru ${ru.size}`);

  const byRef = new Map();
  const stats = [];
  let disabled = 0, excludedCat = 0, excludedType = 0;
  const conflicts = [];
  const catalogFixups = [];
  for (const [path, faction] of src.catalogs) {
    const entries = parseCatalog(path, faction);
    let kept = 0;
    for (const e of entries) {
      // A catalog entry whose PATH no longer ships but whose GUID does is the
      // same item to the engine (it resolves by GUID) — canonicalize it, or it
      // becomes a second pool row with a dead path. BF 1.0.71: the 1983 list
      // still says Radio_PRC352.et under the GUID the 1989/All lists file as
      // Radio_PRC351.et.
      const m = e.ref.match(/^\{([A-F0-9]{16})\}(.+)$/);
      if (m && !src.roots.some((r) => existsSync(join(r, m[2])))) {
        for (const r of src.roots) {
          const hit = findByGuid(r, m[1]);
          if (hit && hit !== m[2]) {
            catalogFixups.push(`${path.split(/[\\/]/).pop()}: ${m[2]} -> ${hit} (by GUID)`);
            e.ref = `{${m[1]}}${hit}`;
            break;
          }
        }
      }
      if (src.include && !src.include(e.ref)) continue; // other modules' items (TF catalogs list the whole bundle)
      if (!e.enabled) { disabled++; continue; }
      const cat = src.normalizeCategory(e.category, e.ref);
      if (cat === null) { excludedCat++; continue; }
      if (EXCLUDED_TYPES.has(e.type)) { excludedType++; continue; }
      if (EXCLUDED_REFS.has(e.ref)) { excludedType++; continue; }
      kept++;
      const prev = byRef.get(e.ref);
      if (prev) {
        if (!prev.factions.includes(faction)) prev.factions.push(faction);
        if (prev.category !== cat || prev.type !== e.type || prev.mode !== e.mode)
          conflicts.push(`${e.ref}: ${prev.category}/${prev.type}/${prev.mode} vs ${cat}/${e.type}/${e.mode} — kept first`);
      } else {
        byRef.set(e.ref, { ref: e.ref, factions: [faction], category: cat, type: e.type, mode: e.mode });
      }
    }
    stats.push(`${path.split(/[\\/]/).pop()}=${kept}/${entries.length}`);
  }

  const pathLog = [];
  const nameFallbacks = [];
  for (const item of byRef.values()) {
    const relPath = item.ref.replace(/^\{[A-F0-9]+\}/, "");
    const res = nameKeyForPrefab(src.roots, relPath, pathLog);
    if (res?.literal) {
      // literal names have no localization — same text in every language
      item.name = res.literal.trim();
      continue;
    }
    const key = res?.key ?? null;
    const enName = key ? enText(key) : undefined;
    if (key === null || enName === undefined) {
      if (key !== null) pathLog.push(`${relPath}: key ${key} not in string tables`);
      nameFallbacks.push(relPath);
      item.name = humanize(item.ref);
    } else {
      // the game data itself carries trailing spaces on a few names
      item.name = enName.trim();
      const ruName = ruText(key)?.trim();
      if (ruName !== undefined && ruName !== item.name) item.nameRu = ruName;
    }
  }

  for (const [ref, over] of Object.entries(NAME_OVERRIDES)) {
    const item = byRef.get(ref);
    if (!item) continue;
    item.name = over.name;
    if (over.nameRu && over.nameRu !== over.name) item.nameRu = over.nameRu;
    else delete item.nameRu;
  }

  // Disambiguate same-name entries: BI/mod authors reuse one localization key
  // across a weapon's attachment configurations. Within each (name + faction-
  // set) group, append the basename tokens not common to the whole group.
  const RU_SUFFIX_TOKENS = { suppressor: "глушитель" };
  const nameGroups = new Map();
  for (const item of byRef.values()) {
    const k = `${item.name}|${item.factions.join(",")}`;
    if (!nameGroups.has(k)) nameGroups.set(k, []);
    nameGroups.get(k).push(item);
  }
  let suffixed = 0;
  for (const group of nameGroups.values()) {
    if (group.length < 2) continue;
    const tokenLists = group.map((i) => prefabBasename(i.ref).split("_"));
    // case-insensitive: RHS mixes "6sh117"/"6Sh117" within one vest family
    const lower = tokenLists.map((l) => l.map((t) => t.toLowerCase()));
    const common = new Set(lower[0].filter((t) => lower.every((l) => l.includes(t))));
    for (let i = 0; i < group.length; i++) {
      const extra = tokenLists[i].filter((t) => !common.has(t.toLowerCase()));
      if (!extra.length) continue;
      const item = group[i];
      const ruExtra = extra.map((t) => RU_SUFFIX_TOKENS[t.toLowerCase()] ?? t);
      const baseRu = item.nameRu ?? item.name;
      item.name += ` (${extra.join(", ")})`;
      const ruName = `${baseRu} (${ruExtra.join(", ")})`;
      if (ruName !== item.name) item.nameRu = ruName;
      suffixed++;
    }
  }

  const items = [...byRef.values()];
  const lines = items.map((i) => {
    const ruField = i.nameRu !== undefined ? ` nameRu: ${JSON.stringify(i.nameRu)},` : "";
    return `  { ref: ${JSON.stringify(i.ref)}, name: ${JSON.stringify(i.name)},${ruField} factions: ${JSON.stringify(i.factions)}, category: ${JSON.stringify(i.category)}, type: ${JSON.stringify(i.type)}, mode: ${JSON.stringify(i.mode)} },`;
  });
  const outPath = join(root, "generator", src.outFile);
  writeFileSync(outPath, `// AUTO-GENERATED by tools/harvest-arsenal-pool.mjs — do not hand-edit.
// ${src.header} Names resolved through the prefab chain to the en_us/ru_ru
// string tables (nameRu omitted when identical to name).
// Regenerate: node generator/tools/harvest-arsenal-pool.mjs
export const ${src.constName} = [
${lines.join("\n")}
];
`, "utf8");

  const perCat = {};
  for (const i of items) perCat[i.category] = (perCat[i.category] ?? 0) + 1;
  console.log(`catalogs (kept/total): ${stats.join(", ")}`);
  console.log(`skipped: ${disabled} disabled, ${excludedCat} excluded-category, ${excludedType} heli/vehicle-type`);
  console.log(`pool: ${items.length} items after dedupe; ${suffixed} same-name entries got a variant suffix`);
  console.log("categories:", Object.entries(perCat).map(([c, n]) => `${c}=${n}`).join(", "));
  if (conflicts.length) console.warn("metadata conflicts:\n  " + conflicts.join("\n  "));
  if (catalogFixups.length) console.warn("catalog refs canonicalized:\n  " + catalogFixups.join("\n  "));
  if (pathLog.length) console.warn("path fixups / unresolved:\n  " + pathLog.join("\n  "));
  if (nameFallbacks.length) console.warn(`humanized-name fallbacks (${nameFallbacks.length}):\n  ` + nameFallbacks.join("\n  "));
  console.log(`wrote ${outPath}`);
}

// `--only <key>[,<key>]` re-harvests just those sources (a mod extraction was
// refreshed) without touching the other pool files.
const onlyArg = process.argv.find((a) => a.startsWith("--only"));
const only = onlyArg ? new Set((onlyArg.includes("=") ? onlyArg.split("=")[1] : process.argv[process.argv.indexOf(onlyArg) + 1]).split(",")) : null;
for (const src of SOURCES) if (!only || only.has(src.key)) harvestSource(src);
