// CLI wrapper: builds the TS_WebSpike test mission via lib.mjs and writes it
// into the Workbench addons directory.
//
// Usage: node generate.mjs [--clean] [--rhs] [--armenhof]
//   --clean     only when Workbench is NOT running: it wipes the addon dir
//               including EnfusionMCP handler scripts
//   --advanced  build the Advanced AI placement variant (TS_WebSpikeAdvanced:
//               manually placed foot/mounted patrols, defense groups, statics)
//   --konni     build the Konni Group variant (TS_WebSpikeKonni: US vs KONNI —
//               the Russian PMC alias of USSR, enemy-only; deps = 7DAFEF0126B180E0)
//   --zone-names build the custom zone-name variant (TS_WebSpikeZoneNames: the
//               base mission with both Areas renamed, QRF anchor groups follow)
//   --time      build the start time + date variant (TS_WebSpikeTime: the base
//               mission at 04:45 on 29 Feb 1988 — SCR_TimeAndWeatherHandlerComponent)
//   --kit-edit  build the loadout-editor variant (TS_WebSpikeKitEdit: the pre-game
//               mission with the Rifleman kit edited — one mission-local child prefab
//               shared by every Rifleman seat, the crate list and the lobby version)
//   --pregame   build the pre-game lobby variant (TS_WebSpikePreGame: the slots
//               mission + TS_PreGameComponent enabled, auto-start after 240 s —
//               toolkit SPIKE on branch feature/pregame-lobby)
//   --slots     build the slot-roster variant (TS_WebSpikeSlots: squads 1'1/1'2
//               carry named seats bound to loadouts — toolkit TS_SlotRoster, Arma 3
//               style role slotting in the deploy menu; 1'3 stays vanilla)
//   --rhs       build the RHS variant instead (TS_WebSpikeRHS: RHS_USAF vs
//               RHS_AFRF, exercises mod deps + FactionManager conf-ref entries)
//   --uk        build the British Forces variant (TS_WebSpikeUK: UK "1989
//               Regulars" vs vanilla USSR — UK playable-side path)
//   --uk-enemy  build the British Forces enemy-side variant (TS_WebSpikeUKEnemy:
//               vanilla US vs UK — UK groups/fortifications/Land Rover patrols)
//   --mei       build the Middle East Insurgents variant (TS_WebSpikeMEI: US vs
//               MEI — real mod faction, deps = the MiddleEastInsurgents GUID)
//   --bandits   build the Bandit Faction variant (TS_WebSpikeBandits: US vs
//               PLASTICBANDIT — enemy-only, FactionManager_Base append pattern)
//   --afrf-mei  build the RHS-vs-MEI variant (TS_WebSpikeAFRFMEI: RHS_AFRF vs
//               MEI — validates the friendly-faction clearing override)
//   --usdesert  build the US Desert Camo variant (TS_WebSpikeUSDesert: US_DESERT
//               alias vs USSR — pure material reskin; deps = the addon GUID)
//   --dax       build the Dax Humvees vehicle-mod variant (TS_WebSpikeDax:
//               US vs USSR with Dax spawn vehicles + a mixed vanilla/Dax
//               mounted patrol + a Dax deliver target — all three usage-derived
//               dep paths of the first VEHICLE mod)
//   --uh60      build the UH-60 helicopter vehicle-mod variant (TS_WebSpikeUH60:
//               US vs USSR, three UH-60s + a vanilla UH-1H in the FARP's heli
//               row + a UH-60 Medevac deliver target — spawn + objective dep paths)
//   --tigr      build the Tactical Flava GAZ TIGR vehicle-mod variant
//               (TS_WebSpikeTIGR: TIGR spawn vehicles + an AGS-17/Arbalet
//               TIGR mounted patrol + a TIGR deliver target, next to a vanilla
//               UAZ-469 PKM for the TF Core override check)
//   --tfturrets build the Tactical Flava Turrets equipment-mod variant
//               (TS_WebSpikeTFTurrets: US crate + every TF turret part/ammo)
//   --thumbs-tfturrets  same 18 items alone + TS Capture Arsenal UI (thumbs)
//   --koket     build the Koket Camera equipment-mod variant
//               (TS_WebSpikeKoket: US crate + the camera kit)
//   --thumbs-koket  same 13 items alone + TS Capture Arsenal UI (thumbs)
//   --thumbs-missing  EVERY item the Builder displays without a thumbnail
//               (tools/missing-item-thumbs.mjs), one crate, mod by mod, all
//               their mods as deps + TS Capture Arsenal UI; writes the crate
//               order to input/thumb-shots/Missing-ts/manifest.json
//   --wcs       build the WCS vehicle-mods variant (TS_WebSpikeWCS: US vs USSR
//               using all eight WCS mods at once — JLTV/FMTV/Stryker/MRZR/T-72A
//               spawn vehicles (light + heavy slots), a BMP-1/BMP-3/T-72B
//               mounted patrol, an M1 Abrams deliver target — addon.gproj
//               must list the 8 GUIDs)
//   --sfs       build the SFS loadout-pack variant (TS_WebSpikeSFS: SFS_US
//               "US Special Force Squad (Abrashka)" vs USSR — playable alias)
//   --sfs-enemy build the SFS enemy-side variant (TS_WebSpikeSFSEnemy: vanilla
//               USSR vs SFS_US — SFS group pools/SL hvt/SF crews on US vehicles)
//   --sfs-rf-fia build the RF+FIA SFS packs variant (TS_WebSpikeSFSRFFIA:
//               SFS_USSR playable vs SFS_FIA enemy — both new packs, both sides)
//   --a2        build the Arma II Factions variant (TS_WebSpikeA2: CDF playable
//               vs ChDKZ — exercises both new-faction sides + NAPA availability)
//   --bw        build the Bundeswehr variant (TS_WebSpikeBW: BWAR "Flecktarn"
//               playable vs USSR — Dingo (unarmed + FLW 200 M2), Boxer GMW and
//               vanilla US spawn vehicles, Crewman loadout, the Bundeswehr
//               Mod as the only mod GUID in addon.gproj)
//   --bw-enemy  build the Bundeswehr enemy-side variant (TS_WebSpikeBWEnemy:
//               vanilla US vs BWAR "Tropentarn" — friendliness clearing, GER
//               groups/officer hvt/crews in a vanilla HMMWV, the GMW Dingo
//               and the M2 Boxer)
//   --bwv       build the Bundeswehr VEHICLE-mods variant (TS_WebSpikeBWV:
//               BWAR playable vs USSR with Fennek (light) + CIE Marder 1A3
//               (heavy) spawn slots, a Marder/Fennek mounted patrol (USSR
//               crews) and a Fennek deliver target — both mod GUIDs
//               usage-derived, the Marder's 3-addon dep chain is transitive;
//               the Marder is HIDDEN since 2026-09-29 — banned from the
//               Workshop, so this spike can no longer be published)
//   --arsenal   build the Arsenal Builder variant (TS_WebSpikeArsenal: US vs
//               USSR with a mission.arsenal override — pool-resolved modes)
//   --ai-arty   build the enemy-AI-artillery variant (TS_WebSpikeAiArty:
//               TS_AiArtilleryComponent override + 2 Stop Artillery triggers)
//   --thumbs    build the thumbnail-harvest mock (TS_WebSpikeThumbs: ALL
//               vanilla pool items in the crate, pool order, variants forced
//               flat — screenshot the crate pages for the thumbnail slicer)
//   --thumbs-uk same for the British Forces pool (TS_WebSpikeThumbsUK)
//   --thumbs-rhs-afrf  same for the RHS AFRF pool slice (TS_WebSpikeThumbsAFRF)
//   --thumbs-rhs-ion   same for the RHS ION pool slice + 5 vanilla 1.8 additions (TS_WebSpikeThumbsION)
//   --thumbs-rhs-usaf  same for the RHS USAF pool slice (TS_WebSpikeThumbsUSAF)
//   --thumbs-sfs-us    SFS US pack: baked refs outside every pool (TS_WebSpikeThumbsSFSUS)
//   --thumbs-sfs-rf    SFS RF+FIA packs: same, both factions (TS_WebSpikeThumbsSFSRF)
//   --thumbs-bw        Bundeswehr pool items NOT in the vanilla pool (TS_WebSpikeThumbsBW)
//   --armenhof  build the modded-terrain variant (TS_WebSpikeArmenhof: vanilla
//               US vs USSR on Armenhof, exercises terrain dependencies + nav refs)
//   --chernarus same, on ChernarusMinus (terrain with transitive map-addon deps)
//   --faircroft same, on Faircroft Islands (world codename BritMapProject)
//   --iraq      same, on Iraq 1990
//   --kunar     same, on Kunar Province
//   --ruha      same, on Ruha
//   --serhiivka same, on Serhiivka
//   --takistan  same, on Takistan
//   --zargabad  same, on Zargabad
//   --zarichne  same, on Zarichne
//   --merak     same, on Merak Island
//   --mogadishu same, on Mogadishu
//   --alhadra   same, on Al Hadra
//   --novka     same, on Novka (parent bakes in AIWorld + RadioManager)
//   --zagoria   same, on West Zagoria
//   --seitenbuch same, on Seitenbuch (first non-square terrain, 4000x2000 m)

import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { missingItemThumbs } from "./tools/missing-item-thumbs.mjs";
import { buildMissionFiles, FACTIONS, ARSENAL_POOL, MOD_ARSENAL_POOLS, CORE_ARSENAL_ITEMS, kitContainers, kitGearOptions, gearKey, kitWeaponOptions, weaponKey, WEAPON_SLOTS, baselineContents, kitEmission } from "./lib.mjs";

const ADDONS_ROOT = String.raw`C:\Users\djdav\Documents\My Games\ArmaReforgerWorkbench\addons`;

const MISSION = {
  addonId: "TSWebSpike",
  dirName: "TS_WebSpike",
  addonTitle: "TS Web Spike Mission",
  name: "TS_WebSpike",
  displayName: "TS Web Spike",
  author: "TS Web Tool",
  terrain: "arland",
  playableFaction: "US",
  playableSubfaction: "US_Army",
  enemyFaction: "USSR",
  enemyGroupSets: ["USSR_Army"],
  loadouts: FACTIONS.US.loadoutSets.US_Army.filter((l) =>
    ["Rifleman", "Automatic Rifleman", "Grenadier", "Medic", "FTL", "SL", "PL"].includes(l.name)
  ),
  // Stable resource GUIDs so re-runs don't churn refs while Workbench is open
  guids: {
    addon: "6A490698D6C9AC86",
    world: "6A490698C0582E49",
    missionConf: "6A49069854A9547B",
  },
  briefing: {
    situation: [
      "Soviet forces have established a foothold on eastern Arland.",
      "",
      "Friendly forces are staging at the FARP north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
    objectives: [
      "1. Clear the enemy presence in the objective area.",
      "2. Neutralize mounted patrols operating on the roads south of the AO.",
    ],
    threats: [
      "- Up to two squads of garrisoned infantry",
      "- Foot patrols in the objective area",
      "- BRDM-2 mounted patrol on the southern roads",
    ],
    extra: [
      {
        title: "Support",
        text: ["- 2x M151A2 Jeep", "- 1x M923A1 Transport Truck"],
      },
    ],
  },
  spawn: {
    pos: "1351.898 37.189 2399.095",
    yaw: 51,
    farp: true,
    vehicles: [
      { type: "M151A2_transport" },
      { type: "M151A2_transport" },
      { type: "M923A1_transport_covered" },
    ],
  },
  // Artillery support (smoke 30 = prefab default → omitted; illum 0 = removed)
  arty: { he: 40, smoke: 30, illum: 0 },
  zones: [
    {
      name: "Area1",
      pos: "2795.307 74.075 1628.664",
      radius: 200,
      plugins: [
        { type: "DefenseGroup" },
        { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
        { type: "TS_ScenarioFrameworkPluginSmartGarrison", attrs: { m_iBudget: 2 } },
        { type: "TS_ScenarioFrameworkPluginFortification", attrs: { m_iBudget: 2 } },
        // QRF reinforcements — origin coords reuse the toolkit template-world's
        // QRFAnchors positions (road-adjacent, validated for both plugins).
        // No `vehicles` on the mounted module: each spike variant's enemy
        // faction falls back to its own patrol-vehicle candidates.
        {
          type: "TS_ScenarioFrameworkPluginQRFFoot",
          attrs: { m_iBudget: 2 },
          origins: [
            [3136.656, 32.986, 1373.865],
            [2751.657, 25.438, 1281.013],
            [2582.144, 121.881, 2350.583],
          ],
        },
        {
          type: "TS_ScenarioFrameworkPluginQRFMounted",
          attrs: { m_iBudget: 1 },
          origins: [[3255.005, 29.811, 2023.903]],
        },
      ],
    },
    {
      name: "Area2",
      pos: "2600 70 1750",
      radius: 400,
      plugins: [
        // Mixed armed + unarmed pool — exercises the transportVehicleKeys path
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["BRDM2", "Ural4320_transport_covered"] },
      ],
    },
  ],
  markers: [
    // military: non-default faction+type → both written; text carried on base
    { kind: "military", pos: [2795.3, 74.07, 1628.7], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    // military all-defaults (BLUFOR infantry): empty type block, all omitted
    { kind: "military", pos: [1400, 38, 2450], text: "", faction: "BLUFOR", type: "INFANTRY" },
    // custom with icon/color/rotation/text
    { kind: "custom", pos: [2600, 70, 1750], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
    // custom all-defaults except text
    { kind: "custom", pos: [2000, 29.81, 2000], text: "OBJ", icon: "CIRCLE", color: "WHITE", rotation: 0 },
  ],
  sectors: [
    // AO: prefab defaults — must emit NO component block, no angles (yaw 0)
    { kind: "ao", pos: [2600, 70, 1700], length: 1400, width: 1000, rotation: 0 },
    // objective: red component override + rotation (angles 0 30 0)
    { kind: "objective", pos: [2795.3, 74.1, 1628.7], length: 300, width: 200, rotation: 30 },
  ],
  // Lines (Ops Planner-style map drawings): standalone open PolylineShapeEntity,
  // metric width + pixel fallback. Phase line (black, 8 m → px 4) and an
  // attack route (red, 4 m → px 2) toward Area1.
  lines: [
    { color: "#000000", widthM: 8, points: [[2350, 60, 1350], [2500, 66, 1500], [2550, 68, 1900]] },
    { color: "#ee2e2e", widthM: 4, points: [[2380, 55, 1250], [2600, 70, 1450], [2760, 73, 1600]] },
  ],
  // Objectives: one of each MVP type. HVT inside Area1 (garrisoned zone), clear
  // area on Area1's center, reach point on the road south of the AO.
  objectives: [
    {
      type: "hvt",
      pos: [2820.5, 72.88, 1651.2],
      taskTitle: "Ликвидировать командира",
      taskDesc: "В районе цели замечен старший офицер противника. Найдите и ликвидируйте его.",
    },
    {
      type: "clear",
      pos: [2795.3, 74.07, 1628.7],
      radius: 200,
      taskTitle: "Зачистить лагерь",
      taskDesc: "Зачистите лагерь противника в указанном районе.",
    },
    {
      type: "reach",
      pos: [2000, 29.81, 2000],
      radius: 25,
      taskTitle: "Выйти к перекрестку",
      taskDesc: "Выйдите к перекрестку и осмотритесь.",
    },
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 30,
      objectRef: "{259EE7B78C51B624}Prefabs/Vehicles/Wheeled/UAZ469/UAZ469.et",
      taskTitle: "Угнать УАЗ",
      taskDesc: "В лагере противника стоит УАЗ-469. Угоните его и доставьте на базу.",
    },
    {
      type: "destroy",
      pos: [2770.4, 75.97, 1610.9],
      objectRef: "{34AD2F398FDFE5B3}Prefabs/Props/Military/AmmoBoxes/EquipmentBoxStack/USSR/EquipmentBoxStack_USSR_01_V5.et",
      taskTitle: "Уничтожить склад боеприпасов",
      taskDesc: "В лагере противника складированы боеприпасы. Найдите и уничтожьте их.",
    },
    // Approach radars — exercise the fix-only (no spawnRef) emission path:
    // RPL-5 = _on-body replication, TPN-19 = from-scratch destruction
    {
      type: "destroy",
      pos: [2700.0, 70.13, 1570.0],
      objectRef: "{DED4DB7D08E6E0BE}Prefabs/Structures/Military/Radar/ApproachRadar_RPL5_01/ApproachRadar_RPL5_01.et",
      taskTitle: "Уничтожить радар РПЛ-5",
      taskDesc: "Подорвите посадочный радар противника. Потребуется взрывчатка.",
    },
    {
      type: "destroy",
      pos: [2660.0, 61.27, 1545.0],
      objectRef: "{A0190D51FD62FF68}Prefabs/Structures/Military/Radar/ApproachRadar_TPN19_01/ApproachRadar_TPN19_01.et",
      taskTitle: "Уничтожить радар ТПН-19",
      taskDesc: "Уничтожьте радар управления заходом на посадку.",
    },
  ],
  // Props: exercise every emission path — defended fortification (rotated,
  // AreaPropDef block with a small-window group), minefield module, wreck,
  // and a base-prefab (no E_ variant) entry. Positions along the road SW of
  // the AO.
  props: [
    // MG nest facing east (yaw 90), defended by a small-window group
    { ref: "{047B9C8AAB50CE0F}PrefabsEditable/Auto/Compositions/Slotted/SlotFlatSmall/E_MachineGunNest_S_USSR_01.et", pos: [2050, 31.2, 2040], rotation: 90, defense: { sizes: ["small"] } },
    // AT minefield on the road — minefield cat is not defense-capable, plain
    { ref: "{D3FDAE504F8621E8}PrefabsEditable/EffectsModules/Mine/EffectModule_MineField_Medium_US.et", pos: [1980, 29.5, 1985], rotation: 45, defense: null },
    // wreck, yaw 0 → no angles line
    { ref: "{82008EE10AB80D6E}PrefabsEditable/Auto/Props/Wrecks/E_UAZ469_wreck.et", pos: [2010, 30.1, 2010], rotation: 0, defense: null },
    // base prefab (no E_ mirror) — emits as-is, not GM-editable
    { ref: "{114DE81321786CD9}Prefabs/Compositions/Slotted/SlotFlatSmall/MachineGunNest_S_USSR_01_PKM.et", pos: [2100, 32.4, 2080], rotation: 270, defense: { sizes: ["medium", "large"] } },
  ],
};

// RHS spike variant: same layout/zones, RHS factions + RHS content overrides.
// Separate dirName + stable GUIDs so both spikes can coexist in Workbench.
const RHS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeRHS",
  dirName: "TS_WebSpikeRHS",
  addonTitle: "TS Web Spike RHS Mission",
  name: "TS_WebSpikeRHS",
  displayName: "TS Web Spike RHS",
  playableFaction: "RHS_USAF",
  playableSubfaction: "USMC_MEF",
  enemyFaction: "RHS_AFRF",
  enemyGroupSets: ["MSV_Flora"],
  loadouts: FACTIONS.RHS_USAF.loadoutSets.USMC_MEF.filter((l) =>
    ["Rifleman", "Automatic Rifleman", "Grenadier", "Medic", "FTL", "SL"].includes(l.name)
  ),
  guids: {
    addon: "6A4F669A0BB59F81",
    world: "6A4F669A51C2D7E3",
    missionConf: "6A4F669A3E88B1A4",
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [
      { type: "M151A2_transport" },
      { type: "M151A2_transport" },
      { type: "M923A1_transport_covered" },
    ],
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        // RHS 0.17.5320 (2026-12-19): K-16 APC + T-90M join the AFRF patrol candidates
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["UAZ469_PKM", "APC_K16", "T90M"] },
      ],
    },
  ],
};

// British Forces spike: UK playable vs vanilla USSR — exercises the UK
// FactionManager member override, UK spawn point, loadout/arsenal/crate
// overrides and the BF-only dependency list (no Truck Utility).
const UK_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeUK",
  dirName: "TS_WebSpikeUK",
  addonTitle: "TS Web Spike UK Mission",
  name: "TS_WebSpikeUK",
  displayName: "TS Web Spike UK",
  playableFaction: "UK",
  playableSubfaction: "1989 Regulars",
  enemyFaction: "USSR",
  enemyGroupSets: ["USSR_Army"],
  loadouts: FACTIONS.UK.loadoutSets["1989 Regulars"].filter((l) =>
    ["Rifleman", "LSW Gunner", "GPMG Gunner", "Medic", "Section Commander", "Section 2IC"].includes(l.name)
  ),
  guids: {
    addon: "985BCD7B10BCEB66",
    world: "D48FEE1675182286",
    missionConf: "B6EC273B7493D83D",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 2x Land Rover LWB", "- 1x M923A1 Transport Truck"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [
      { type: "LR3_LWB_transport" },
      { type: "LR3_LWB_transport" },
      { type: "M923A1_transport_covered_UK" },
      // borrowed vanilla US vehicle (UK vehiclesFrom: "US", 2026-10-26)
      { type: "M151A2_M2HB" },
    ],
  },
};

// UK thumbnail-harvest mock: every ARSENAL_POOL_UK item in the crate, pool
// order, variants forced flat (see THUMBS_MISSION). US playable is fine — the
// crate contents are what matters; the UK deps arrive via the arsenal refs.
const THUMBS_UK_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbsUK",
  dirName: "TS_WebSpikeThumbsUK",
  addonTitle: "TS Web Spike Thumbs UK Mission",
  name: "TS_WebSpikeThumbsUK",
  displayName: "TS Web Spike Thumbs UK",
  guids: {
    addon: "6A9D72E14B08C356",
    world: "6A9D72E1D93A7F82",
    missionConf: "6A9D72E1682E90B4",
  },
  arsenal: MOD_ARSENAL_POOLS.uk.map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
};

// RHS AFRF thumbnail-harvest mock (see THUMBS_MISSION): the whole AFRF pool
// slice in the crate; the faction filter keeps this stable when USAF/ION are
// appended to MOD_ARSENAL_POOLS.rhs later.
const THUMBS_RHS_AFRF_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbsAFRF",
  dirName: "TS_WebSpikeThumbsAFRF",
  addonTitle: "TS Web Spike Thumbs AFRF Mission",
  name: "TS_WebSpikeThumbsAFRF",
  displayName: "TS Web Spike Thumbs AFRF",
  guids: {
    addon: "6A9E83F25C19D467",
    world: "6A9E83F2EA4B8093",
    missionConf: "6A9E83F2793FA1C5",
  },
  // Optional category slice (--cats=Clothing or --cats="Equipment,Other"):
  // chunked captures are small enough to audit reliably — the full-pool
  // capture drifted invisibly (2026-08-13). Category names = pool categories.
  arsenal: MOD_ARSENAL_POOLS.rhs
    .filter((i) => {
      if (!i.factions.includes("RHS_AFRF")) return false;
      const catsArg = process.argv.find((a) => a.startsWith("--cats="));
      if (!catsArg) return true;
      return catsArg.slice(7).split(",").map((s) => s.trim()).includes(i.category);
    })
    .map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
};

// RHS USAF thumbnail-harvest mock (see THUMBS_MISSION): the whole USAF pool
// slice, --cats slicing supported like AFRF/ION.
const THUMBS_RHS_USAF_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbsUSAF",
  dirName: "TS_WebSpikeThumbsUSAF",
  addonTitle: "TS Web Spike Thumbs USAF Mission",
  name: "TS_WebSpikeThumbsUSAF",
  displayName: "TS Web Spike Thumbs USAF",
  guids: {
    addon: "6AA2C59E1F74B8D2",
    world: "6AA2C59E83D06A47",
    missionConf: "6AA2C59E47B92E15",
  },
  arsenal: MOD_ARSENAL_POOLS.rhs
    .filter((i) => {
      if (!i.factions.includes("RHS_USAF")) return false;
      const catsArg = process.argv.find((a) => a.startsWith("--cats="));
      if (!catsArg) return true;
      return catsArg.slice(7).split(",").map((s) => s.trim()).includes(i.category);
    })
    .map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
};

// RHS ION thumbnail-harvest mock (see THUMBS_MISSION): the whole ION pool
// slice (--cats slicing supported like AFRF) + 5 vanilla items appended at
// the END (clean ION ordinals for mapping): the 3 UGL smokes + 2 razor-wire
// parts that 1.8 added to the vanilla catalogs after the vanilla capture.
const THUMBS_ION_VANILLA_EXTRAS = [
  "Ammo_Grenade_Smoke_M713_Red",
  "Ammo_Grenade_Smoke_M715_Green",
  "Ammo_Grenade_Smoke_M716_Yellow",
  "BarbedTape_Stake",
  "Barbed_Tape",
];
const THUMBS_RHS_ION_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbsION",
  dirName: "TS_WebSpikeThumbsION",
  addonTitle: "TS Web Spike Thumbs ION Mission",
  name: "TS_WebSpikeThumbsION",
  displayName: "TS Web Spike Thumbs ION",
  guids: {
    addon: "6AA10B47D2E85F19",
    world: "6AA10B473C96A2D5",
    missionConf: "6AA10B478E51C7B3",
  },
  arsenal: [
    ...MOD_ARSENAL_POOLS.rhs
      .filter((i) => {
        if (!i.factions.includes("RHS_ION")) return false;
        const catsArg = process.argv.find((a) => a.startsWith("--cats="));
        if (!catsArg) return true;
        return catsArg.slice(7).split(",").map((s) => s.trim()).includes(i.category);
      })
      .map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
    ...ARSENAL_POOL
      .filter((i) => THUMBS_ION_VANILLA_EXTRAS.includes(i.ref.split("/").pop().replace(".et", "")))
      .map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
  ],
};

// British Forces enemy-side spike: vanilla US vs UK — exercises UK group
// pools (defense/sentry/garrison/patrols), UK fortification compositions and
// Land Rover mounted patrols.
const UK_ENEMY_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeUKEnemy",
  dirName: "TS_WebSpikeUKEnemy",
  addonTitle: "TS Web Spike UK Enemy Mission",
  name: "TS_WebSpikeUKEnemy",
  displayName: "TS Web Spike UK Enemy",
  enemyFaction: "UK",
  enemyGroupSets: ["Regulars_1989"],
  guids: {
    addon: "B8A45354C1D8A35B",
    world: "06E249959350A16D",
    missionConf: "6FD8C1E2CEB9F9FD",
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        // + a borrowed vanilla US vehicle (UK vehiclesFrom: "US", 2026-10-26)
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 2 }, vehicles: ["LR3_SWB_GPMG", "M1025_armed_M2HB"] },
      ],
    },
  ],
};

// Middle East Insurgents spike: vanilla US vs the real MEI faction (its own
// groups + an MEI UAZ mounted patrol). Deps = MiddleEastInsurgents alone — the
// mod ships its own Arabic voices since 1.3.0, no voice bridge addon needed.
const MEI_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeMEI",
  dirName: "TS_WebSpikeMEI",
  addonTitle: "TS Web Spike MEI Mission",
  name: "TS_WebSpikeMEI",
  displayName: "TS Web Spike MEI",
  enemyFaction: "MEI",
  enemyGroupSets: ["Insurgents"],
  guids: {
    addon: "DAE3044250CCAAD6",
    world: "57022A61BE10B225",
    missionConf: "EAC58DE935E71F85",
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["UAZ469_PKM_MEI"] },
      ],
    },
  ],
};

// Arsenal Builder spike: exercises the mission.arsenal override path — baked US
// set minus its last entry, plus two ARSENAL_POOL-resolved additions (one with
// a mode token, one mode-less). NOT on the base MISSION: mod spikes spread
// ...MISSION and would inherit US refs into non-US missions.
const ARSENAL_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeArsenal",
  dirName: "TS_WebSpikeArsenal",
  addonTitle: "TS Web Spike Arsenal Mission",
  name: "TS_WebSpikeArsenal",
  displayName: "TS Web Spike Arsenal",
  guids: {
    addon: "6A9B3E1C7D42A051",
    world: "6A9B3E1C58F09B37",
    missionConf: "6A9B3E1C91C6E4D8",
  },
  arsenal: [
    ...FACTIONS.US.arsenalItems.slice(0, -1).map((i) => i.ref),
    "{3E413771E1834D2F}Prefabs/Weapons/Rifles/M16/Rifle_M16A2.et", // pool mode WEAPON
    "{C7861F11D5334C0E}Prefabs/Characters/Uniforms/Jacket_US_BDU.et", // pool mode "" (omitted)
    ...CORE_ARSENAL_ITEMS.map((i) => i.ref), // core pool (ACE epinephrine) resolves its own mode
  ],
};

// Enemy-AI-artillery spike (2026-08-26): GameModeSF gets BOTH artillery
// component overrides (player arty inherited from MISSION), strikeChance 0.6
// exercises the omit-at-default rule, equal cooldowns mirror the web UI, and
// two Stop Artillery triggers exercise the AreaArtyStop<N> suffix path
// (trigger 1 at Area1's center, trigger 2 off to its east).
const AI_ARTY_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeAiArty",
  dirName: "TS_WebSpikeAiArty",
  addonTitle: "TS Web Spike AiArty Mission",
  name: "TS_WebSpikeAiArty",
  displayName: "TS Web Spike AiArty",
  guids: {
    addon: "6A8E8AADEBACC1C1",
    world: "6A8E8AAD3DF5F162",
    missionConf: "6A8E8AADE2ADCA13",
  },
  aiArty: {
    rounds: 24,
    strikeChance: 0.6, // = script default -> omitted from the block
    cooldownMin: 300,
    cooldownMax: 300,
    stopTriggers: [
      { pos: [2795.307, 74.075, 1628.664], radius: 75 },
      { pos: [2995.5, 70, 1628.664], radius: 25 },
    ],
  },
};

// Positioned-spawn spike (individual spawn element placement, 2026-08-18):
// exercises the web's per-element input shape — 2 crates (one rotated), a
// rotated FARP off the anchor (own sampled Y), a moved+rotated vehicle, and
// the spawn point without angles.
const SPAWN_POS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSpawnPos",
  dirName: "TS_WebSpikeSpawnPos",
  addonTitle: "TS Web Spike SpawnPos Mission",
  name: "TS_WebSpikeSpawnPos",
  displayName: "TS Web Spike SpawnPos",
  guids: {
    addon: "6AA35D0E4B71C293",
    world: "6AA35D0E19E8A6F4",
    missionConf: "6AA35D0E7C30D815",
  },
  // Squads exercise the deny-name resolution: Cyrillic passes through raw,
  // 1"2 escapes to 1'2 (gname), and index 2 keeps its literal apostrophe.
  groups: [
    { name: "Гусыня-1", size: 9 },
    { name: '1"2', size: 9 },
    { name: "1'3", size: 3 },
  ],
  spawn: {
    pos: [1351.9, 37.189, 2399.1],
    farp: true,
    farpPos: [1339.5, 2410.5],
    farpRotation: 51,
    // Two spawn points -> $grp form; per-point deny lists by squad INDEX
    spawnPoints: [
      { pos: [1365.9, 2393.1], denied: [2] },
      { pos: [1389.9, 2393.1], denied: [0, 1] },
    ],
    crates: [
      { pos: [1365.9, 2399.1], rotation: 0 },
      { pos: [1368.9, 2399.1], rotation: 45 },
    ],
    vehicles: [
      { type: "M151A2_transport", pos: [1341.9, 2386.1], rotation: 180 },
      { type: "M923A1_transport_covered", pos: [1330.4, 2380.2], rotation: 135 },
    ],
  },
};

// Thumbnail-harvest mock mission: EVERY vanilla pool item in the arsenal crate,
// in exact ARSENAL_POOL order (= arsenal-pool.mjs line order — the slicing
// manifest). WEAPON_VARIANTS is forced to WEAPON so each prefab gets its OWN
// tile (variants otherwise fold into the base weapon's variant selector and
// never tile). Open the crate in-game, screenshot every page, feed the shots
// to the thumbnail slicer.
const THUMBS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbs",
  dirName: "TS_WebSpikeThumbs",
  addonTitle: "TS Web Spike Thumbs Mission",
  name: "TS_WebSpikeThumbs",
  displayName: "TS Web Spike Thumbs",
  guids: {
    addon: "6A9C51D08E2B7F43",
    world: "6A9C51D0A75C0E91",
    missionConf: "6A9C51D0C39F6A28",
  },
  arsenal: ARSENAL_POOL.map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
};

// RHS-vs-MEI spike: playable RHS_AFRF vs the MEI alias faction — validates the
// m_aFriendlyFactionsIds clearing override (RHS_RF_MSV.conf declares USSR
// friendly; MEI IS the in-game USSR, so without the override neither side
// would fight). The AFRF member in default.layer must carry an empty
// m_aFriendlyFactionsIds block.
const AFRF_MEI_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeAFRFMEI",
  dirName: "TS_WebSpikeAFRFMEI",
  addonTitle: "TS Web Spike AFRF vs MEI Mission",
  name: "TS_WebSpikeAFRFMEI",
  displayName: "TS Web Spike AFRF vs MEI",
  playableFaction: "RHS_AFRF",
  playableSubfaction: "MSV_Flora",
  enemyFaction: "MEI",
  enemyGroupSets: ["Insurgents"],
  loadouts: FACTIONS.RHS_AFRF.loadoutSets.MSV_Flora.slice(0, 6),
  guids: {
    addon: "B9E81D78B9C6F4D6",
    world: "7DE526B3DBB6BD09",
    missionConf: "952EBE836AF2E99F",
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [
      { type: "UAZ469_Camo_uncovered" },
      { type: "UAZ469_Camo_uncovered" },
      { type: "Ural4320_transport_covered" },
      // RHS 0.17.5320 (2026-12-19): the two new AFRF vehicles on heavy slots
      { type: "APC_K16" },
      { type: "T90M" },
    ],
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["BRDM2"] },
      ],
    },
  ],
};

// Bandits spike: vanilla US vs the enemy-only PLASTICBANDIT faction —
// exercises the FactionManager_BASE-append pattern (member inherited into
// the Editor prefab), bandit group pools, the armed UAZ-452 patrol with
// forced bandit crew, and the transitive 3-addon dep chain.
const BANDITS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeBandits",
  dirName: "TS_WebSpikeBandits",
  addonTitle: "TS Web Spike Bandits Mission",
  name: "TS_WebSpikeBandits",
  displayName: "TS Web Spike Bandits",
  enemyFaction: "PLASTICBANDIT",
  enemyGroupSets: ["Bandits"],
  guids: {
    addon: "99A9AB6EEFD0528D",
    world: "84C01751F17AEA08",
    missionConf: "56BD263DA36A47DD",
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["UAZ469_PKM"] },
      ],
    },
  ],
};

// US Desert Camo spike: the material-reskin addon as a playable alias of US
// vs vanilla USSR — the vanilla US member gets the playable/callsign block,
// every serialized key is "US", the only extra dependency is the addon GUID.
const USDESERT_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeUSDesert",
  dirName: "TS_WebSpikeUSDesert",
  addonTitle: "TS Web Spike US Desert Mission",
  name: "TS_WebSpikeUSDesert",
  displayName: "TS Web Spike US Desert",
  playableFaction: "US_DESERT",
  playableSubfaction: "US_Army",
  loadouts: FACTIONS.US_DESERT.loadoutSets.US_Army.slice(0, 6),
  guids: {
    addon: "5D3A7F19C2E84B60",
    world: "A1C6E39B7D2F5804",
    missionConf: "6B8F2D4E9A17C3D5",
  },
};

// Dax Humvees spike: first VEHICLE mod (side-agnostic pool contributor, no
// faction). Exercises every usage-derived dep path in one mission: player
// spawn vehicles (armed M2 + unarmed Platoon truck via MOD_VEHICLES key
// fallback), a zone mounted patrol mixing a vanilla BRDM2 with two Dax keys
// (USSR crews via patrolCrew — the crew rule), and a deliver objective whose
// target is a Dax vehicle ref. addon.gproj must list 62DA2C805FEB90A1 exactly
// once.
const DAX_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeDax",
  dirName: "TS_WebSpikeDax",
  addonTitle: "TS Web Spike Dax Mission",
  name: "TS_WebSpikeDax",
  displayName: "TS Web Spike Dax",
  guids: {
    addon: "6AD40A11B3C5E972",
    world: "6AD40A114F28D6A3",
    missionConf: "6AD40A1190E71B54",
  },
  spawn: {
    pos: "1351.898 37.189 2399.095",
    yaw: 51,
    farp: true,
    vehicles: [
      { type: "DAX_M1025_11" },
      { type: "DAX_M998_01" },
      { type: "DAX_M1025_31_TAN" },
      { type: "M923A1_transport_covered" },
    ],
  },
  zones: [
    {
      name: "Area1",
      pos: "2795.307 74.075 1628.664",
      radius: 200,
      plugins: [
        { type: "DefenseGroup" },
        { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
        // Mixed vanilla + Dax patrol pool (armed M60 + unarmed DUKE)
        {
          type: "TS_ScenarioFrameworkPluginMountedPatrol",
          attrs: { m_iBudget: 2 },
          vehicles: ["BRDM2", "DAX_M1025_12", "DAX_M1025_13", "DAX_M1025_22_TAN"],
        },
      ],
    },
  ],
  objectives: [
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 30,
      objectRef: "{BAF3973B1161C284}Prefabs/Vehicles/Wheeled/M998/Green/M998 02.et",
      taskTitle: "Угнать M998",
      taskDesc: "В лагере противника стоит трофейный M998 с пулемётом M2. Угоните его и доставьте на базу.",
    },
  ],
  props: [],
};

// UH-60 spike (2026-12-09): the first HELICOPTER vehicle mod. Helicopters
// never patrol (spawn picker + objectives only), so it exercises the two
// remaining usage-derived dep paths: player spawn vehicles (gunship + carrier
// + skyward in the 24 x 24 m heli row north of the FARP, next to a vanilla
// UH-1H for scale) and a deliver objective whose target is the UH-60 Medevac.
// addon.gproj must list 688D66CBCE3CFA42 exactly once (MFD Framework arrives
// transitively).
const UH60_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeUH60",
  dirName: "TS_WebSpikeUH60",
  addonTitle: "TS Web Spike UH-60 Mission",
  name: "TS_WebSpikeUH60",
  displayName: "TS Web Spike UH-60",
  guids: {
    addon: "6B2E7C40D1A95F36",
    world: "6B2E7C405E8C3A17",
    missionConf: "6B2E7C40A47D1B98",
  },
  spawn: {
    pos: "1351.898 37.189 2399.095",
    yaw: 51,
    farp: true,
    vehicles: [
      { type: "UH60_Gunship_Black" },
      { type: "UH60_Carrier_Green" },
      { type: "UH60_Skyward" },
      { type: "UH1H" },
      { type: "M923A1_transport_covered" },
    ],
  },
  zones: [
    {
      name: "Area1",
      pos: "2795.307 74.075 1628.664",
      radius: 200,
      plugins: [
        { type: "DefenseGroup" },
        { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
      ],
    },
  ],
  objectives: [
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 40,
      objectRef: "{D0920B4168ECE0B2}Prefabs/Vehicles/Helicopters/UH60/UH-60_Cargo_medevac.et",
      taskTitle: "Угнать UH-60",
      taskDesc: "В лагере противника стоит трофейный медицинский UH-60. Угоните его и доставьте на базу.",
    },
  ],
  props: [],
};

// Tactical Flava GAZ TIGR spike (2026-12-17): the TIGR vehicle mod through
// all three usage-derived dep paths — spawn vehicles (light slots), an enemy
// mounted patrol (AGS-17 + Arbalet-DM KORD TIGRs with USSR crews, crew rule)
// and a deliver target (PKP TIGR). A vanilla UAZ-469 PKM rides in the patrol
// pool on purpose: TF Core + TIGR ship same-path copies of the
// vanilla UAZ animation sets, the shared wheeled-vehicle player animation set
// and the mounted PKM (see input/tactical-flava-harvest.md), so this spike is
// where that gets eyeballed in Workbench/Play. addon.gproj must list
// DEADC0DE00000003 exactly once (TF Core arrives transitively).
const TIGR_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeTIGR",
  dirName: "TS_WebSpikeTIGR",
  addonTitle: "TS Web Spike TIGR Mission",
  name: "TS_WebSpikeTIGR",
  displayName: "TS Web Spike TIGR",
  guids: {
    addon: "2AC19C51A12BFC87",
    world: "3CE08765B3713E72",
    missionConf: "9C0F2AC1DCFD1F6C",
  },
  spawn: {
    pos: "1351.898 37.189 2399.095",
    yaw: 51,
    farp: true,
    vehicles: [
      { type: "TF_TIGR_KORD_Green" },
      { type: "TF_TIGR_Unarmed_Tan" },
      { type: "TF_TIGR_Arbalet_PKMT_Camo" },
    ],
  },
  zones: [
    {
      name: "Area1",
      pos: "2795.307 74.075 1628.664",
      radius: 200,
      plugins: [
        { type: "DefenseGroup" },
        { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
        {
          type: "TS_ScenarioFrameworkPluginMountedPatrol",
          attrs: { m_iBudget: 2 },
          vehicles: ["TF_TIGR_AGS17_Camo", "TF_TIGR_Arbalet_KORD_Camo", "UAZ469_PKM"],
        },
      ],
    },
  ],
  objectives: [
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 30,
      objectRef: "{6B7CD408BDFB94F5}Prefabs/Vehicles/Wheeled/TIGR/PKP/GAZ_TIGR_v2_PKM_Green.et",
      taskTitle: "Угнать «Тигр»",
      taskDesc: "В лагере противника стоит бронеавтомобиль «Тигр» с пулемётом ПКП. Угоните его и доставьте на базу.",
    },
  ],
  props: [],
};

// Tactical Flava Turrets spike (2026-12-17): the first EQUIPMENT mod — its
// only dep path is the arsenal. US players get their baked crate plus every
// TF turret part (AGS-17, KORD, Kornet, TOW kits and their ammo), so the
// crate can be used to assemble each weapon in Play. addon.gproj must list
// DEADC0DE00000007 exactly once (TF Core arrives transitively).
const TF_TURRETS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeTFTurrets",
  dirName: "TS_WebSpikeTFTurrets",
  addonTitle: "TS Web Spike TF Turrets Mission",
  name: "TS_WebSpikeTFTurrets",
  displayName: "TS Web Spike TF Turrets",
  guids: {
    addon: "B88FBF615F823E62",
    world: "00501CC8C55A893F",
    missionConf: "DFC9995E79329539",
  },
  arsenal: [
    ...FACTIONS.US.arsenalItems.map((i) => i.ref),
    ...MOD_ARSENAL_POOLS.tfturrets.map((i) => i.ref),
    ...CORE_ARSENAL_ITEMS.map((i) => i.ref),
  ],
};

// Koket Camera spike (2026-12-17): US crate + the 13 camera-kit items, so the
// .gproj lists 6B0A9C5285C74BA3 once (usage-derived equipment-mod dep).
const KOKET_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeKoket",
  dirName: "TS_WebSpikeKoket",
  addonTitle: "TS Web Spike Koket Mission",
  name: "TS_WebSpikeKoket",
  displayName: "TS Web Spike Koket",
  guids: {
    addon: "02AFFCF5648ADAA3",
    world: "7FC776945B302AF8",
    missionConf: "C60DDB84D354B5A3",
  },
  arsenal: [
    ...FACTIONS.US.arsenalItems.map((i) => i.ref),
    ...MOD_ARSENAL_POOLS.koket.map((i) => i.ref),
    ...CORE_ARSENAL_ITEMS.map((i) => i.ref),
  ],
};

// WCS spike (2026-09-10, +T-72 2026-09-22): all eight Worst Case Scenario
// vehicle mods in one mission — every mod contributes through at least one
// usage path so the .gproj lists each of the 8 GUIDs exactly once
// (SpaceCore/Armaments arrive transitively). Spawn = light (JLTV, MRZR) + heavy (FMTV covered, Stryker ICV)
// slots via vehicleSizeClass; mounted patrol = vanilla BRDM2 + BMP-1 + BMP-3
// with USSR crews (crew rule); deliver target = an M1A1 (Olive) parked in the AO.
const WCS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeWCS",
  dirName: "TS_WebSpikeWCS",
  addonTitle: "TS Web Spike WCS Mission",
  name: "TS_WebSpikeWCS",
  displayName: "TS Web Spike WCS",
  guids: {
    addon: "6AE0C3F17B25A9D4",
    world: "6AE0C3F1D48E2B67",
    missionConf: "6AE0C3F12F9C6E15",
  },
  spawn: {
    pos: "1351.898 37.189 2399.095",
    yaw: 51,
    farp: true,
    vehicles: [
      { type: "WCS_JLTV_CROWS_M2HB" },
      { type: "WCS_MRZR_D4_Unarmed_Olive" },
      { type: "WCS_M1083_Transport_Covered" },
      { type: "WCS_Stryker_APC" },
      { type: "WCS_T72A_Desert" },
    ],
  },
  zones: [
    {
      name: "Area1",
      pos: "2795.307 74.075 1628.664",
      radius: 200,
      plugins: [
        { type: "DefenseGroup" },
        { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
        {
          type: "TS_ScenarioFrameworkPluginMountedPatrol",
          attrs: { m_iBudget: 2 },
          vehicles: ["BRDM2", "WCS_BMP1_Base", "WCS_BMP3_Base", "WCS_T72B_Base"],
        },
      ],
    },
  ],
  objectives: [
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 30,
      objectRef: "{E80B119CFDF50ABE}Prefabs/Vehicles/Tracked/M1A1/M1A1_Olive.et",
      taskTitle: "Угнать M1A1",
      taskDesc: "В лагере противника стоит трофейный M1A1 Abrams. Угоните его и доставьте на базу.",
    },
  ],
  props: [],
};

// SFS spike: the Abrashka loadout pack as playable "faction" vs vanilla USSR
// — first PLAYABLE use of the alias machinery (SFS_US resolves to US in every
// serialized faction key; US member gets the playable/callsign block; deps =
// the SFS addon whose gproj pulls GRS/Milsim/RHS transitively).
const SFS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSFS",
  dirName: "TS_WebSpikeSFS",
  addonTitle: "TS Web Spike SFS Mission",
  name: "TS_WebSpikeSFS",
  displayName: "TS Web Spike SFS",
  playableFaction: "SFS_US",
  playableSubfaction: "Special Force Squad",
  loadouts: FACTIONS.SFS_US.loadoutSets["Special Force Squad"].filter((l) =>
    ["Rifleman", "Grenadier", "Machine Gunner", "Medic", "SL", "Sniper"].includes(l.name)
  ),
  guids: {
    addon: "7C41D9A2E85B3F10",
    world: "3AF8B2C7D1946E5C",
    missionConf: "9E27C4B8A6D1F3E4",
  },
};

// SFS enemy-side spike: vanilla USSR vs SFS_US — exercises the SFS group
// pools (defense/sentry/garrison/patrols/QRF), the SL hvt-capable enemy,
// SFS patrolCrew in inherited US patrol vehicles, and the alias enemy path
// (every serialized enemy key resolves to "US"; deps = the SFS anchor).
const SFS_ENEMY_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSFSEnemy",
  dirName: "TS_WebSpikeSFSEnemy",
  addonTitle: "TS Web Spike SFS Enemy Mission",
  name: "TS_WebSpikeSFSEnemy",
  displayName: "TS Web Spike SFS Enemy",
  playableFaction: "USSR",
  playableSubfaction: "USSR_Army",
  enemyFaction: "SFS_US",
  enemyGroupSets: ["SFS"],
  loadouts: FACTIONS.USSR.loadoutSets.USSR_Army.filter((l) =>
    ["Стрелок", "Пулеметчик (РПК)", "Стрелок ГП", "Санитар", "Ком. отделения", "Ком. взвода"].includes(l.name)
  ),
  guids: {
    addon: "6A97E1B24C08D5F3",
    world: "6A97E1B291D6420A",
    missionConf: "6A97E1B2E73A88C1",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 2x UAZ-469", "- 1x Ural-4320 Transport Truck"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [{ type: "UAZ469" }, { type: "UAZ469" }, { type: "Ural4320_transport_covered" }],
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["M1025_armed_M2HB"] },
      ],
    },
  ],
};

// SFS thumbnail-harvest mocks (2026-08-17): crate = ONLY the baked refs that
// live outside every harvested pool (Abrashka dep-mod items — GRS, PKP-B,
// SFSLoadoutBOX...; pool-covered refs already have thumbnails). Two spikes
// because the dep closures come from the mission factions: the US pack rides
// SFS_MISSION's factions, RF+FIA ride SFS_RF_FIA_MISSION's (both anchors).
const SFS_POOL_REFS = new Set(
  [...ARSENAL_POOL, ...MOD_ARSENAL_POOLS.uk, ...MOD_ARSENAL_POOLS.rhs].map((i) => i.ref)
);
const sfsOutsidePool = (...keys) => {
  const seen = new Set();
  const out = [];
  for (const k of keys) {
    for (const it of FACTIONS[k].arsenalItems) {
      if (SFS_POOL_REFS.has(it.ref) || seen.has(it.ref)) continue;
      seen.add(it.ref);
      out.push({ ref: it.ref, mode: it.mode === "WEAPON_VARIANTS" ? "WEAPON" : it.mode });
    }
  }
  return out;
};

// RF+FIA SFS spike: both new Abrashka packs in one mission — SFS_USSR playable
// (RF loadouts/arsenal, alias playable block on the USSR member) vs SFS_FIA
// enemy (SFS-FIA group pools, PL hvt, SF crews in FIA patrol vehicles). Deps =
// both anchors.
const SFS_RF_FIA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSFSRFFIA",
  dirName: "TS_WebSpikeSFSRFFIA",
  addonTitle: "TS Web Spike SFS RF FIA Mission",
  name: "TS_WebSpikeSFSRFFIA",
  displayName: "TS Web Spike SFS RF FIA",
  playableFaction: "SFS_USSR",
  playableSubfaction: "Special Force Squad",
  enemyFaction: "SFS_FIA",
  enemyGroupSets: ["SFS"],
  loadouts: FACTIONS.SFS_USSR.loadoutSets["Special Force Squad"].filter((l) =>
    ["Стрелок", "Стрелок ГП", "Пулеметчик", "Санитар", "Ком. отделения", "Снайпер"].includes(l.name)
  ),
  guids: {
    addon: "6A97F5C31D24B860",
    world: "6A97F5C36B09E144",
    missionConf: "6A97F5C3A45D7E92",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 2x UAZ-469", "- 1x Ural-4320 Transport Truck"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [{ type: "UAZ469" }, { type: "UAZ469" }, { type: "Ural4320_transport_covered" }],
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["BRDM2_FIA"] },
      ],
    },
  ],
};

const THUMBS_SFS_US_MISSION = {
  ...SFS_MISSION,
  addonId: "TSWebSpikeThumbsSFSUS",
  dirName: "TS_WebSpikeThumbsSFSUS",
  addonTitle: "TS Web Spike Thumbs SFS US Mission",
  name: "TS_WebSpikeThumbsSFSUS",
  displayName: "TS Web Spike Thumbs SFS US",
  guids: {
    addon: "6AA3D07C4E92B1F5",
    world: "6AA3D07CA1568D23",
    missionConf: "6AA3D07C79E4C6B8",
  },
  arsenal: sfsOutsidePool("SFS_US"),
};

const THUMBS_SFS_RF_FIA_MISSION = {
  ...SFS_RF_FIA_MISSION,
  addonId: "TSWebSpikeThumbsSFSRF",
  dirName: "TS_WebSpikeThumbsSFSRF",
  addonTitle: "TS Web Spike Thumbs SFS RF FIA Mission",
  name: "TS_WebSpikeThumbsSFSRF",
  displayName: "TS Web Spike Thumbs SFS RF FIA",
  guids: {
    addon: "6AA3D142B7605E89",
    world: "6AA3D1423AF8C217",
    missionConf: "6AA3D1428D19F4A6",
  },
  arsenal: sfsOutsidePool("SFS_USSR", "SFS_FIA"),
};

// Bundeswehr spike: BWAR "Flecktarn" playable vs vanilla USSR. Exercises the
// mod's entryGuid member + callsign block and BWAR's vehicle dict (spawn
// slots: Dingo heavy + vanilla M1025 M2HB light + covered M923A1 heavy — the
// PZG GER reskins these were until 2026-09-29 left the Workshop; since mod
// 0.3.0 also the armed Dingo A3.3 M2 and the GTK Boxer GMW, plus the Crewman
// loadout). No friendliness clearing (BWAR↔USSR hostile).
const BW_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeBW",
  dirName: "TS_WebSpikeBW",
  addonTitle: "TS Web Spike BW Mission",
  name: "TS_WebSpikeBW",
  displayName: "TS Web Spike BW",
  playableFaction: "BWAR",
  playableSubfaction: "Flecktarn",
  enemyFaction: "USSR",
  enemyGroupSets: ["USSR_Army"],
  loadouts: FACTIONS.BWAR.loadoutSets.Flecktarn.filter((l) =>
    ["Rifleman", "Grenadier", "Machine-Gunner", "AT Rifleman", "Medic", "Team Leader", "Squad Leader", "Crewman"].includes(l.name)
  ),
  guids: {
    addon: "BE5D3C2F0D777431",
    world: "F235B41F00EF5940",
    missionConf: "17586D1523BC5794",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 1x Dingo 2 A3.2B", "- 1x Dingo 2 A3.3 M2", "- 1x GTK Boxer GMW", "- 1x M1025 M2HB", "- 1x M923A1 Truck (covered)"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [
      { type: "BWAR_Dingo2A3_2B" },
      { type: "BWAR_Dingo2A3_3_M2" },
      { type: "BWAR_Boxer_APC_GMW" },
      { type: "M1025_armed_M2HB" },
      { type: "M923A1_transport_covered" },
    ],
  },
};

// Bundeswehr enemy-side spike: vanilla US vs BWAR "Tropentarn" — the US↔BWAR
// friendly declaration must be cleared on the BWAR member, Tropentarn groups
// fill the zones, the Officer is the hvt, and the mounted patrol mixes an
// armed vanilla HMMWV with the Tropentarn GMW Dingo and M2 Boxer (GER crews
// incl. the Crewman).
const BW_ENEMY_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeBWEnemy",
  dirName: "TS_WebSpikeBWEnemy",
  addonTitle: "TS Web Spike BW Enemy Mission",
  name: "TS_WebSpikeBWEnemy",
  displayName: "TS Web Spike BW Enemy",
  enemyFaction: "BWAR",
  enemyGroupSets: ["Tropentarn"],
  guids: {
    addon: "9A40A3F6EE41E5E3",
    world: "5B2DC403C5492552",
    missionConf: "456B159EDB10633A",
  },
  zones: MISSION.zones.map((z, i) =>
    i === 1
      ? {
          ...z,
          plugins: [
            { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 2 }, vehicles: ["M1025_armed_M2HB", "BWAR_Dingo2A3_3_GMW_3FT", "BWAR_Boxer_APC_M2_3FT"] },
          ],
        }
      : z
  ),
};

// Bundeswehr vehicle-mods spike (2026-09-16): the two companion VEHICLE mods
// of the BWAR faction — Fennek 631D7B00C9DC049E (light slot) and CIE Marder
// 1A3 6446DDF41914A293 (heavy slot; its own deps Tracked Core / ATGM /
// Thermal arrive transitively) — through all three usage-derived dep paths:
// spawn vehicles, a mounted patrol (armed Marder + unarmed Fennek scout, USSR
// crews via the crew rule) and a Fennek deliver target parked in the AO.
const BWV_MISSION = {
  ...BW_MISSION,
  addonId: "TSWebSpikeBWV",
  dirName: "TS_WebSpikeBWV",
  addonTitle: "TS Web Spike BWV Mission",
  name: "TS_WebSpikeBWV",
  displayName: "TS Web Spike BWV",
  guids: {
    addon: "2EB7B7A08D205227",
    world: "B4180730715B3D01",
    missionConf: "9AD5544328B6E75B",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 1x Fennek .50cal", "- 1x Fennek Scout", "- 1x Marder 1A3", "- 1x Dingo 2 A3.2B"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [
      { type: "FENNEK_MCR_50cal" },
      { type: "FENNEK_MCR_Scout" },
      { type: "MARDER_1A3" },
      { type: "BWAR_Dingo2A3_2B" },
    ],
  },
  zones: MISSION.zones.map((z, i) =>
    i === 0
      ? {
          ...z,
          plugins: [
            { type: "DefenseGroup" },
            { type: "TS_ScenarioFrameworkPluginAIPatrol", attrs: { m_iBudget: 2 } },
            {
              type: "TS_ScenarioFrameworkPluginMountedPatrol",
              attrs: { m_iBudget: 2 },
              vehicles: ["MARDER_1A3_NoSlat", "FENNEK_Tan_Scout"],
            },
          ],
        }
      : z
  ),
  objectives: [
    {
      type: "deliver",
      pos: [2836.2, 72.96, 1620.4],
      delivery: [1380.5, 36.3, 2378.9],
      deliveryRadius: 30,
      objectRef: "{968CB20CFBF7DA9B}Prefabs/Vehicles/Core/FennekTan.et",
      taskTitle: "Угнать Fennek",
      taskDesc: "В лагере противника стоит трофейный Fennek. Угоните его и доставьте на базу.",
    },
  ],
  props: [],
};

// "TS Capture Arsenal UI" (Workbench addons dir, GUID below; not published):
// capture-only inventory layout — 4 equal black tiles per crate page with the
// item name printed top-left. Thumbs spikes list it in `extraDependencies`.
const CAPTURE_UI_ADDON = "7292A2E8E26226E4";

// Bundeswehr thumbnail-harvest mock (see THUMBS_MISSION): every pool item the
// mod ADDS — refs already in the vanilla pool (US medical kit, M14/M15 mines,
// M112, vanilla radios…) have thumbnails and are skipped. BWAR playable so the
// arsenal's mod deps are exercised the same way the real missions do.
const vanillaRefs = new Set(ARSENAL_POOL.map((i) => i.ref));
const THUMBS_BW_MISSION = {
  ...BW_MISSION,
  addonId: "TSWebSpikeThumbsBW",
  dirName: "TS_WebSpikeThumbsBW",
  addonTitle: "TS Web Spike Thumbs BW Mission",
  name: "TS_WebSpikeThumbsBW",
  displayName: "TS Web Spike Thumbs BW",
  guids: {
    addon: "1D0C34E98CC7D55A",
    world: "B29BE396008951B8",
    missionConf: "7A1F9E20888A5942",
  },
  arsenal: MOD_ARSENAL_POOLS.bundeswehr
    .filter((i) => !vanillaRefs.has(i.ref))
    .map((i) => ({ ref: i.ref, mode: i.mode === "WEAPON_VARIANTS" ? "WEAPON" : i.mode })),
  extraDependencies: [CAPTURE_UI_ADDON],
};

// Tactical Flava Turrets thumbnail-harvest mock: the 18 pool items in one
// crate + the TS Capture Arsenal UI (none of them has an item thumbnail yet).
const THUMBS_TF_TURRETS_MISSION = {
  ...TF_TURRETS_MISSION,
  addonId: "TSWebSpikeThumbsTFTurrets",
  dirName: "TS_WebSpikeThumbsTFTurrets",
  addonTitle: "TS Web Spike Thumbs TF Turrets Mission",
  name: "TS_WebSpikeThumbsTFTurrets",
  displayName: "TS Web Spike Thumbs TF Turrets",
  guids: {
    addon: "232D82E8B41AC2DC",
    world: "D4CAAA5D911570D3",
    missionConf: "96E760EF3137AB7C",
  },
  arsenal: MOD_ARSENAL_POOLS.tfturrets.map((i) => ({ ref: i.ref, mode: i.mode })),
  extraDependencies: [CAPTURE_UI_ADDON],
};

const THUMBS_KOKET_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeThumbsKoket",
  dirName: "TS_WebSpikeThumbsKoket",
  addonTitle: "TS Web Spike Thumbs Koket Mission",
  name: "TS_WebSpikeThumbsKoket",
  displayName: "TS Web Spike Thumbs Koket",
  guids: {
    addon: "782FC02423777C11",
    world: "EB58ABF1C7D65932",
    missionConf: "B23914BF6B3A8A91",
  },
  arsenal: MOD_ARSENAL_POOLS.koket.map((i) => ({ ref: i.ref, mode: i.mode })),
  extraDependencies: [CAPTURE_UI_ADDON],
};

// All-missing thumbnail-harvest mock (2026-12-17): every item the Arsenal
// Builder or the Loadouts tab shows with the glyph placeholder, in one crate,
// grouped by source mod. Computed when the spike is generated, so it shrinks as
// thumbnails land. Mod deps are listed explicitly: most refs are kit-only
// pieces outside every pool, which the usage-derived rule doesn't see.
const THUMBS_MISSING_MISSION = (() => {
  if (!process.argv.includes("--thumbs-missing")) return null;
  const { items, dependencies } = missingItemThumbs();
  const dir = join(import.meta.dirname, "..", "input", "thumb-shots", "Missing-ts");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(items, null, 1) + "\n");
  return {
    ...MISSION,
    addonId: "TSWebSpikeThumbsMissing",
    dirName: "TS_WebSpikeThumbsMissing",
    addonTitle: "TS Web Spike Thumbs Missing Mission",
    name: "TS_WebSpikeThumbsMissing",
    displayName: "TS Web Spike Thumbs Missing",
    guids: {
      addon: "ED43832F0DA72D56",
      world: "9EAC8D7E1754D786",
      missionConf: "B8C9BDDD2AEA7984",
    },
    arsenal: items.map((i) => ({ ref: i.ref, mode: i.mode })),
    extraDependencies: [...dependencies, CAPTURE_UI_ADDON],
  };
})();

// Arma II Factions spike: CDF playable vs ChDKZ enemy — exercises the mod's
// conf-ref FactionManager members on both sides (playable/callsign block on
// the CDF member, ChDKZ group pools + PL hvt + Chedaki crews in reskinned
// vehicles). No friendliness clearing fires (CDF↔ChDKZ are hostile).
const A2_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeA2",
  dirName: "TS_WebSpikeA2",
  addonTitle: "TS Web Spike A2 Mission",
  name: "TS_WebSpikeA2",
  displayName: "TS Web Spike A2",
  playableFaction: "Ses_CDF",
  playableSubfaction: "CDF Army",
  enemyFaction: "Ses_ChDKZ",
  enemyGroupSets: ["ChDKZ"],
  loadouts: FACTIONS.Ses_CDF.loadoutSets["CDF Army"].filter((l) =>
    ["Rifleman", "Automatic Rifleman", "Grenadier", "Medic", "SL", "PL"].includes(l.name)
  ),
  guids: {
    addon: "6A98A2F00C4D71B5",
    world: "6A98A2F059E3B267",
    missionConf: "6A98A2F0B71D94E8",
  },
  briefing: {
    ...MISSION.briefing,
    extra: [
      {
        title: "Support",
        text: ["- 2x UAZ-469", "- 1x Ural-4320 Transport Truck"],
      },
    ],
  },
  spawn: {
    ...MISSION.spawn,
    vehicles: [{ type: "UAZ469_CDF" }, { type: "UAZ469_CDF" }, { type: "Ural4320_transport_covered_CDF" }],
  },
  zones: [
    MISSION.zones[0],
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 1 }, vehicles: ["BRDM2_ChDKZ", "Ural4320_transport_covered_ChDKZ"] },
      ],
    },
  ],
};

// Armenhof spike: vanilla factions on a modded terrain — proves a mission
// picks up the MAP addon dependency with no faction mods in play. Coords
// sampled from the ops-planner heightmap (validated against the GM world's
// AIWorld elevation).
const ARMENHOF_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeArmenhof",
  dirName: "TS_WebSpikeArmenhof",
  addonTitle: "TS Web Spike Armenhof Mission",
  name: "TS_WebSpikeArmenhof",
  displayName: "TS Web Spike Armenhof",
  terrain: "armenhof",
  guids: {
    addon: "6A85C1A05B3D9E42",
    world: "6A85C1A0C7F41D88",
    missionConf: "6A85C1A09A2E6B57",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have breached the inner German border and are advancing on Fulda through the Armenhof countryside.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "1200 335.91 2600",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "2400 361.28 1400",
    },
    {
      ...MISSION.zones[1],
      pos: "2200 365.69 1550",
    },
  ],
  markers: [
    { kind: "military", pos: [2400, 361.3, 1400], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [1250, 336.5, 2550], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [2200, 365.7, 1550], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [2300, 364, 1500], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [2400, 361.3, 1400], length: 300, width: 200, rotation: 30 },
  ],
};

// Chernarus spike: second modded terrain — the map addon has its own deps
// (building/rail/outside-terrain packs) that must resolve transitively from
// just the map GUID. Coords sampled from the heightmap around the GM world's
// validated AIWorld position (hills north of the coast).
const CHERNARUS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeChernarus",
  dirName: "TS_WebSpikeChernarus",
  addonTitle: "TS Web Spike Chernarus Mission",
  name: "TS_WebSpikeChernarus",
  displayName: "TS Web Spike Chernarus",
  terrain: "chernarus",
  guids: {
    addon: "6A86D2B14C7E8F53",
    world: "6A86D2B1A93B6E17",
    missionConf: "6A86D2B1D45C9A28",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces are consolidating in the hills of central Chernarus.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "7000 318.53 10800",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "7900 400.66 9900",
    },
    {
      ...MISSION.zones[1],
      pos: "8000 425.13 9800",
    },
  ],
  markers: [
    { kind: "military", pos: [7900, 400.7, 9900], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [7050, 310.6, 10850], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [8000, 425.1, 9800], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [7950, 412, 9850], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [7900, 400.7, 9900], length: 300, width: 200, rotation: 30 },
  ],
};

// Faircroft spike: island terrain — coords sampled from the heightmap on the
// central landmass (the map is mostly water; GM-world managers sit at Y=0 so
// there was no AIWorld elevation cross-check on this one).
const FAIRCROFT_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeFaircroft",
  dirName: "TS_WebSpikeFaircroft",
  addonTitle: "TS Web Spike Faircroft Mission",
  name: "TS_WebSpikeFaircroft",
  displayName: "TS Web Spike Faircroft",
  terrain: "faircroft",
  guids: {
    addon: "6A87E3C27D5A9B64",
    world: "6A87E3C2B84C7F29",
    missionConf: "6A87E3C2E96D8A35",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have seized the central island of the Faircroft archipelago.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "6200 61.9 4800",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "7200 57.2 4300",
    },
    {
      ...MISSION.zones[1],
      pos: "7000 42 4200",
    },
  ],
  markers: [
    { kind: "military", pos: [7200, 57.2, 4300], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [6300, 60, 4900], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [7000, 42, 4200], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [7100, 50, 4250], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [7200, 57.2, 4300], length: 300, width: 200, rotation: 30 },
  ],
};

// Iraq 1990 spike: desert terrain, coords sampled from the heightmap
// (AIWorld cross-check matched: sampled 42.16 vs placed 42.156).
const IRAQ_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeIraq",
  dirName: "TS_WebSpikeIraq",
  addonTitle: "TS Web Spike Iraq Mission",
  name: "TS_WebSpikeIraq",
  displayName: "TS Web Spike Iraq",
  terrain: "iraq1990",
  guids: {
    addon: "6A88F4D38E6B7C75",
    world: "6A88F4D3C95D8E31",
    missionConf: "6A88F4D3FA7E9B46",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet-backed forces hold the high desert west of the wadi.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "1000 125.6 2600",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "2200 90.1 1500",
    },
    {
      ...MISSION.zones[1],
      pos: "2000 88.9 1400",
    },
  ],
  markers: [
    { kind: "military", pos: [2200, 90.1, 1500], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [1050, 104.8, 2550], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [2000, 88.9, 1400], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [2100, 95.8, 1450], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [2200, 90.1, 1500], length: 300, width: 200, rotation: 30 },
  ],
};

// Kunar spike: mountain terrain — spawn on a terrace above the northern river
// valley, zones on the valley floor (no AIWorld elevation cross-check: the
// map's managers sit at placeholder Y=10).
const KUNAR_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeKunar",
  dirName: "TS_WebSpikeKunar",
  addonTitle: "TS Web Spike Kunar Mission",
  name: "TS_WebSpikeKunar",
  displayName: "TS Web Spike Kunar",
  terrain: "kunar",
  guids: {
    addon: "6A89A5E49F7C8D86",
    world: "6A89A5E4DA6E9F42",
    missionConf: "6A89A5E40B8FAC57",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces control the villages along the Kunar river valley.",
      "",
      "Friendly forces are staging on the terrace north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "1700 85.7 3400",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "2200 19.8 3100",
    },
    {
      ...MISSION.zones[1],
      pos: "2400 21.4 3000",
    },
  ],
  markers: [
    { kind: "military", pos: [2200, 19.8, 3100], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [1650, 59.7, 3450], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [2400, 21.4, 3000], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [2300, 23, 3050], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [2200, 19.8, 3100], length: 300, width: 200, rotation: 30 },
  ],
};

// Ruha spike: rolling Finnish terrain, coords sampled from the heightmap
// (AIWorld cross-check matched: sampled 58.38 vs placed 58.374).
const RUHA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeRuha",
  dirName: "TS_WebSpikeRuha",
  addonTitle: "TS Web Spike Ruha Mission",
  name: "TS_WebSpikeRuha",
  displayName: "TS Web Spike Ruha",
  terrain: "ruha",
  guids: {
    addon: "6A8AB6F5A08D9E97",
    world: "6A8AB6F5EB7FA053",
    missionConf: "6A8AB6F51C90BD68",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have dug into the forests east of the Ruha farmlands.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "2400 58.5 5600",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "3400 59.7 4700",
    },
    {
      ...MISSION.zones[1],
      pos: "3200 59.3 4600",
    },
  ],
  markers: [
    { kind: "military", pos: [3400, 59.7, 4700], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [2450, 51.3, 5550], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [3200, 59.3, 4600], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [3300, 59.4, 4650], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [3400, 59.7, 4700], length: 300, width: 200, rotation: 30 },
  ],
};

// Serhiivka spike: Ukrainian steppe terrain — heightmap validated against the
// map's terrain-fitted gas-station buildings (149.16 sampled vs 149.156
// placed; its AIWorld manager Y is arbitrary, don't cross-check against it).
const SERHIIVKA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSerhiivka",
  dirName: "TS_WebSpikeSerhiivka",
  addonTitle: "TS Web Spike Serhiivka Mission",
  name: "TS_WebSpikeSerhiivka",
  displayName: "TS Web Spike Serhiivka",
  terrain: "serhiivka",
  guids: {
    addon: "6A8BC7A6B19EAFA8",
    world: "6A8BC7A6FC80B164",
    missionConf: "6A8BC7A62DA1CE79",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces hold the fields and treelines south-east of the Serhiivka farmsteads.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "3000 142.4 6000",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "4000 128.3 5000",
    },
    {
      ...MISSION.zones[1],
      pos: "3800 139.7 4900",
    },
  ],
  markers: [
    { kind: "military", pos: [4000, 128.3, 5000], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [3050, 143.2, 5950], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [3800, 139.7, 4900], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [3900, 135.1, 4950], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [4000, 128.3, 5000], length: 300, width: 200, rotation: 30 },
  ],
};

// Takistan spike: mountain desert — spike sits in the northern valley
// (heightmap validated against terrain-fitted houses, e.g. 294.31 sampled vs
// 294.29 placed; the GM layer's managers all sit at origin).
const TAKISTAN_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeTakistan",
  dirName: "TS_WebSpikeTakistan",
  addonTitle: "TS Web Spike Takistan Mission",
  name: "TS_WebSpikeTakistan",
  displayName: "TS Web Spike Takistan",
  terrain: "takistan",
  guids: {
    addon: "6A8CD8B7C2AFC0B9",
    world: "6A8CD8B70D91C275",
    missionConf: "6A8CD8B73EB2DF8A",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet-backed forces hold the villages on the valley floor north of the Takistani highlands.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "3900 99.4 11000",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "5200 135.3 10400",
    },
    {
      ...MISSION.zones[1],
      pos: "5000 130.8 10300",
    },
  ],
  markers: [
    { kind: "military", pos: [5200, 135.3, 10400], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [3950, 96.6, 10950], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [5000, 130.8, 10300], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [5100, 131, 10350], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [5200, 135.3, 10400], length: 300, width: 200, rotation: 30 },
  ],
};

// Zargabad spike: city plain — heightmap validated against a terrain-fitted
// content entity (17.28 sampled vs 17.347 placed).
const ZARGABAD_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeZargabad",
  dirName: "TS_WebSpikeZargabad",
  addonTitle: "TS Web Spike Zargabad Mission",
  name: "TS_WebSpikeZargabad",
  displayName: "TS Web Spike Zargabad",
  terrain: "zargabad",
  guids: {
    addon: "6A8DE9C8D3B0D1CA",
    world: "6A8DE9C81EA2D386",
    missionConf: "6A8DE9C84FC3F09B",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet-backed forces occupy the orchards and compounds south-east of Zargabad.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "3200 19.4 4800",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "4200 16.8 3800",
    },
    {
      ...MISSION.zones[1],
      pos: "4000 21.7 3700",
    },
  ],
  markers: [
    { kind: "military", pos: [4200, 16.8, 3800], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [3250, 18.8, 4750], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [4000, 21.7, 3700], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [4100, 18.2, 3750], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [4200, 16.8, 3800], length: 300, width: 200, rotation: 30 },
  ],
};

// Zarichne spike: river lowland — heightmap validated against 7 terrain-fitted
// buildings (5 within ~1 m, one exact; outliers were river-bank bluffs).
// Parent world ships its own PerceptionManager (parentHasPerceptionManager).
const ZARICHNE_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeZarichne",
  dirName: "TS_WebSpikeZarichne",
  addonTitle: "TS Web Spike Zarichne Mission",
  name: "TS_WebSpikeZarichne",
  displayName: "TS Web Spike Zarichne",
  terrain: "zarichne",
  guids: {
    addon: "6A8EFAD9E4C1E2DB",
    world: "6A8EFAD92FB3F497",
    missionConf: "6A8EFAD960D401AC",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces hold the fields east of the Zarichne river crossings.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "2800 22.6 3700",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "3600 25.3 3150",
    },
    {
      ...MISSION.zones[1],
      pos: "3400 24.3 3050",
    },
  ],
  markers: [
    { kind: "military", pos: [3600, 25.3, 3150], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [2850, 20.3, 3650], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [3400, 24.3, 3050], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [3500, 24.6, 3100], length: 1000, width: 800, rotation: 0 },
    { kind: "objective", pos: [3600, 25.3, 3150], length: 300, width: 200, rotation: 30 },
  ],
};

// Merak spike: island interior — AIWorld cross-check matched (32.72 sampled
// vs 32.687 placed).
const MERAK_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeMerak",
  dirName: "TS_WebSpikeMerak",
  addonTitle: "TS Web Spike Merak Mission",
  name: "TS_WebSpikeMerak",
  displayName: "TS Web Spike Merak",
  terrain: "merak",
  guids: {
    addon: "6A900BEAF5D2F3EC",
    world: "6A900BEA40C405A8",
    missionConf: "6A900BEA71E512BD",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have taken the central highlands of Merak Island.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "4200 52.16 5800",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "5200 29.53 4900",
    },
    {
      ...MISSION.zones[1],
      pos: "5000 32.06 4800",
    },
  ],
  markers: [
    { kind: "military", pos: [5200, 29.5, 4900], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [4250, 52.6, 5750], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [5000, 32.1, 4800], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [5100, 27.8, 4850], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [5200, 29.5, 4900], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: base MISSION's props/objectives carry Arland coords
  // (Merak: props would land in the sea) — not part of terrain validation.
  objectives: [],
  props: [],
};

// Mogadishu spike: coastal city — heightmap validated against terrain-fitted
// buildings (2.00 sampled vs 2.001 placed); spike sits on the inland rise.
const MOGADISHU_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeMogadishu",
  dirName: "TS_WebSpikeMogadishu",
  addonTitle: "TS Web Spike Mogadishu Mission",
  name: "TS_WebSpikeMogadishu",
  displayName: "TS Web Spike Mogadishu",
  terrain: "mogadishu",
  guids: {
    addon: "6A911CFB06E304FD",
    world: "6A911CFB51D516B9",
    missionConf: "6A911CFB82F623CE",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Militia forces control the districts on the rise north-west of the Mogadishu waterfront.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "1500 31.38 4800",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "2500 17.31 4200",
    },
    {
      ...MISSION.zones[1],
      pos: "2300 17.75 4100",
    },
  ],
  markers: [
    { kind: "military", pos: [2500, 17.3, 4200], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [1550, 31.2, 4750], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [2300, 17.8, 4100], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [2400, 17.5, 4150], length: 1000, width: 800, rotation: 0 },
    { kind: "objective", pos: [2500, 17.3, 4200], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: drop the base MISSION's Arland-coord props/objectives.
  objectives: [],
  props: [],
};

// Al Hadra spike: desert flats — AIWorld cross-check matched (36.22 sampled
// vs 36.075 placed).
const ALHADRA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeAlHadra",
  dirName: "TS_WebSpikeAlHadra",
  addonTitle: "TS Web Spike Al Hadra Mission",
  name: "TS_WebSpikeAlHadra",
  displayName: "TS Web Spike Al Hadra",
  terrain: "alhadra",
  guids: {
    addon: "6A922D0C17F415DE",
    world: "6A922D0C62E6270A",
    missionConf: "6A922D0C93072F1F",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet-backed forces hold the compounds on the Al Hadra flats.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "2700 24.13 5900",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "3600 17.84 5000",
    },
    {
      ...MISSION.zones[1],
      pos: "3400 17.84 4900",
    },
  ],
  markers: [
    { kind: "military", pos: [3600, 17.8, 5000], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [2750, 20.0, 5850], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [3400, 17.8, 4900], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [3500, 17.8, 4950], length: 1200, width: 900, rotation: 0 },
    { kind: "objective", pos: [3600, 17.8, 5000], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: drop the base MISSION's Arland-coord props/objectives.
  objectives: [],
  props: [],
};

// Novka spike: small coastal map (2.8 km) — heightmap validated against
// terrain-fitted structures (3 exact matches). Exercises the
// parentHasAIWorld/parentHasRadioManager skip path.
const NOVKA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeNovka",
  dirName: "TS_WebSpikeNovka",
  addonTitle: "TS Web Spike Novka Mission",
  name: "TS_WebSpikeNovka",
  displayName: "TS Web Spike Novka",
  terrain: "novka",
  guids: {
    addon: "6A933E1D28051620",
    world: "6A933E1D73F7383B",
    missionConf: "6A933E1DA418404C",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces hold the valley farms below the Novka heights.",
      "",
      "Friendly forces are staging on the ridge north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "600 98.38 2300",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "1200 66.69 1950",
    },
    {
      ...MISSION.zones[1],
      pos: "1050 55.69 1850",
    },
  ],
  markers: [
    { kind: "military", pos: [1200, 66.7, 1950], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [650, 111.9, 2250], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [1050, 55.7, 1850], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [1150, 64.6, 1900], length: 800, width: 600, rotation: 0 },
    { kind: "objective", pos: [1200, 66.7, 1950], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: drop the base MISSION's Arland-coord props/objectives.
  objectives: [],
  props: [],
};

// West Zagoria spike: valley farmland — heightmap validated against
// terrain-fitted entities (96.59 sampled vs 96.594 placed). Parent bakes a
// MapEntity + PerceptionManager into its game.layer.
const ZAGORIA_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeZagoria",
  dirName: "TS_WebSpikeZagoria",
  addonTitle: "TS Web Spike Zagoria Mission",
  name: "TS_WebSpikeZagoria",
  displayName: "TS Web Spike Zagoria",
  terrain: "westzagoria",
  guids: {
    addon: "6A944F2E39163731",
    world: "6A944F2E84084942",
    missionConf: "6A944F2EB5295153",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have fortified the farms in the West Zagoria valley.",
      "",
      "Friendly forces are staging north-west of the AO. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "800 36.53 2400",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "1700 62.38 1900",
    },
    {
      ...MISSION.zones[1],
      pos: "1550 33.34 1800",
    },
  ],
  markers: [
    { kind: "military", pos: [1700, 62.4, 1900], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [850, 26.0, 2350], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [1550, 33.3, 1800], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [1650, 47.8, 1850], length: 1000, width: 800, rotation: 0 },
    { kind: "objective", pos: [1700, 62.4, 1900], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: drop the base MISSION's Arland-coord props/objectives.
  objectives: [],
  props: [],
};

// Seitenbuch: 4000x2000 m German countryside (2:1 world — exercises the
// non-square path end to end); nav refs from the addon's custom AIWorld
// prefab, managers ours (the bare world bakes in only a MapEntity).
const SEITENBUCH_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSeitenbuch",
  dirName: "TS_WebSpikeSeitenbuch",
  addonTitle: "TS Web Spike Seitenbuch Mission",
  name: "TS_WebSpikeSeitenbuch",
  displayName: "TS Web Spike Seitenbuch",
  terrain: "seitenbuch",
  guids: {
    addon: "6AC9F1B24D07A3E1",
    world: "6AC9F1B29A6C5B72",
    missionConf: "6AC9F1B2C3E84F19",
  },
  briefing: {
    ...MISSION.briefing,
    situation: [
      "Soviet forces have occupied the villages east of Seitenbuch.",
      "",
      "Friendly forces are staging in the western woods. Enemy patrols, mounted elements and garrisoned positions are reported around the objective area.",
    ],
  },
  spawn: {
    ...MISSION.spawn,
    pos: "900 445.38 700",
  },
  zones: [
    {
      ...MISSION.zones[0],
      pos: "2300 413.16 1000",
    },
    {
      ...MISSION.zones[1],
      pos: "2700 432.69 1250",
    },
  ],
  markers: [
    { kind: "military", pos: [2300, 413.2, 1000], text: "Enemy armor", faction: "OPFOR", type: "ARMOR" },
    { kind: "military", pos: [950, 450.6, 750], text: "", faction: "BLUFOR", type: "INFANTRY" },
    { kind: "custom", pos: [2700, 432.7, 1250], text: "Лагерь", icon: "DOT", color: "OPFOR", rotation: 45 },
  ],
  sectors: [
    { kind: "ao", pos: [2500, 423.0, 1100], length: 1200, width: 800, rotation: 0 },
    { kind: "objective", pos: [2300, 413.2, 1000], length: 300, width: 200, rotation: 30 },
  ],
  // Terrain spike: drop the base MISSION's Arland-coord props/objectives.
  objectives: [],
  props: [],
};

// --advanced: Advanced AI placement (2026-09-21) — manually placed AI inside
// Area1 (US vs USSR on Arland): a 6-waypoint foot patrol, a BRDM-2 and a Dax
// Humvee mounted patrol (mod dep must appear once in addon.gproj), two defense
// groups (one ~350 m out → m_iDynamicDespawnRange widens to ~950), two statics
// at the zone edge (role with 2 variants → deterministic pick). Coords are
// world XZ with a placeholder Y — the CLI sampler re-samples Y like props.
const ADV_CENTER = [2795.307, 74.075, 1628.664];
const advAt = (dx, dz) => [+(ADV_CENTER[0] + dx).toFixed(3), 0, +(ADV_CENTER[2] + dz).toFixed(3)];
const ADVANCED_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeAdvanced",
  dirName: "TS_WebSpikeAdvanced",
  addonTitle: "TS Web Spike Advanced Mission",
  name: "TS_WebSpikeAdvanced",
  displayName: "TS Web Spike Advanced",
  guids: {
    addon: "6AD07A2C51B3E9F4",
    world: "6AD07A2C7D2C4A18",
    missionConf: "6AD07A2CA48F1D63",
  },
  zones: [
    {
      ...MISSION.zones[0],
      elements: [
        {
          kind: "foot-patrol",
          id: "zeFoot1",
          pos: advAt(60, 40),
          group: "USSR/USSR_Army/LightFireTeam",
          waypoints: [advAt(120, 60), advAt(150, -10), advAt(110, -90), advAt(30, -120), advAt(-40, -60), advAt(-20, 30)],
        },
        { kind: "mounted-patrol", id: "zeMount1", pos: advAt(-80, 90), vehicle: "BRDM2", group: "USSR/USSR_Army/SentryTeam", waypoints: [advAt(-160, 20), advAt(-120, -140), advAt(40, -170), advAt(90, 20)] },
        { kind: "mounted-patrol", id: "zeMount2", pos: advAt(20, 150), vehicle: "DAX_M1025_12", group: "USSR/USSR_Army/SentryTeam", waypoints: [advAt(-100, 160), advAt(-140, 60), advAt(60, 100)] },
        { kind: "defense-group", id: "zeDef1", pos: advAt(-90, -70), group: "USSR/USSR_Army/FireGroup", radius: 25 },
        { kind: "defense-group", id: "zeDef2", pos: advAt(300, 180), group: "USSR/USSR_Army/MachineGunTeam", radius: 40 },
        { kind: "static", id: "zeStatic1", pos: advAt(141.4, 141.4), role: "USSR/soviet-army/rifleman" },
        { kind: "static", id: "zeStatic2", pos: advAt(-200, 0), role: "USSR/soviet-army/rifleman" },
      ],
    },
    ...MISSION.zones.slice(1),
  ],
  objectives: [],
  props: [],
};

// Konni Group spike (2026-11-20): vanilla US vs KONNI — the Russian PMC that
// replaces the Soviet faction in place (alias of USSR, enemy-only). Mixes three
// of its five group sets in the zone modules, exercises advanced elements with
// Konni roster ids (foot patrol, mounted patrol in a vanilla UAZ the mod
// restyles, defense group, static soldier), Konni crews in the mounted patrols
// and the Elite Group Officer as the HVT. addon.gproj must list 7DAFEF0126B180E0.
// 2026-12-17 (Konni 1.0.7): + the Inner Circle set in the module pools, an INC
// defense group and an INC static marksman. + a UAV Cell foot patrol (the
// KON set's advanced-only group: roster yes, module pools never).
const KONNI_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeKonni",
  dirName: "TS_WebSpikeKonni",
  addonTitle: "TS Web Spike Konni Mission",
  name: "TS_WebSpikeKonni",
  displayName: "TS Web Spike Konni",
  enemyFaction: "KONNI",
  enemyGroupSets: ["K07", "ELT", "BAR", "INC"],
  guids: {
    addon: "577538B43E756A69",
    world: "EFEEB03319ED6FE4",
    missionConf: "63F9FC64D0EBA480",
  },
  zones: [
    {
      ...MISSION.zones[0],
      elements: [
        { kind: "foot-patrol", id: "zeKonFoot1", pos: advAt(60, 40), group: "KONNI/K07/Team", waypoints: [advAt(120, 60), advAt(150, -10), advAt(30, -120)] },
        { kind: "mounted-patrol", id: "zeKonMount1", pos: advAt(-80, 90), vehicle: "UAZ469_PKM", group: "KONNI/K07/Checkpoint", waypoints: [advAt(-160, 20), advAt(-120, -140), advAt(40, -170)] },
        { kind: "defense-group", id: "zeKonDef1", pos: advAt(-90, -70), group: "KONNI/BAR/GasMaskSquad", radius: 25 },
        { kind: "static", id: "zeKonStatic1", pos: advAt(141.4, 141.4), role: "KONNI/pmc-elite-group/machine-gunner" },
        { kind: "defense-group", id: "zeKonDef2", pos: advAt(70, -110), group: "KONNI/INC/Element", radius: 20 },
        { kind: "static", id: "zeKonStatic2", pos: advAt(-141.4, 141.4), role: "KONNI/inner-circle/marksman" },
        { kind: "foot-patrol", id: "zeKonUav1", pos: advAt(-40, -150), group: "KONNI/KON/UAVCell", waypoints: [advAt(-100, -190), advAt(20, -210)] },
      ],
    },
    {
      ...MISSION.zones[1],
      plugins: [
        { type: "TS_ScenarioFrameworkPluginMountedPatrol", attrs: { m_iBudget: 2 }, vehicles: ["UAZ469_PKM", "BTR70"] },
      ],
    },
  ],
};

// Custom zone names (2026-10-21): the base mission with both zones renamed —
// the Area entities take the names, the QRF anchor groups follow them
// (North_Checkpoint_Foot / _Mounted), every sub-entity keeps its index name.
const ZONE_NAMES_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeZoneNames",
  dirName: "TS_WebSpikeZoneNames",
  addonTitle: "TS Web Spike ZoneNames Mission",
  name: "TS_WebSpikeZoneNames",
  displayName: "TS Web Spike ZoneNames",
  guids: {
    addon: "0B5B72145CE0FE4D",
    world: "D5029F67F4B280C0",
    missionConf: "6EDBFC00876D01FE",
  },
  zones: [
    { ...MISSION.zones[0], name: "North_Checkpoint" },
    { ...MISSION.zones[1], name: "Radio_Ridge" },
  ],
};

// --time: mission start time + date (2026-10-26) — the base mission with an
// SCR_TimeAndWeatherHandlerComponent on GameModeSF: 04:45 on 29 Feb 1988 (a
// leap day, so the generator's days-in-month clamp must let it through).
const TIME_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeTime",
  dirName: "TS_WebSpikeTime",
  addonTitle: "TS Web Spike Time Mission",
  name: "TS_WebSpikeTime",
  displayName: "TS Web Spike Time",
  guids: {
    addon: "EE2082D269236A67",
    world: "0C3AD90B7A9CC68B",
    missionConf: "A4340A07EBB3813C",
  },
  time: { hours: 4, minutes: 45, day: 29, month: 2, year: 1988 },
};

// --slots: slot roster (toolkit TS_SlotRoster, pak-gated). Squads 1'1 and 1'2
// carry named seats bound to the mission's loadouts (Arma 3 style role slotting
// in the deploy menu), 1'3 stays a plain vanilla group so both code paths show
// up in one mission. Seats reference loadout PREFABS (the TS_MissionLoadouts
// entries of this mission). Seat teams colour the deploy-menu accent bar (1'1
// red/blue fireteams under a white SL + medic, 1'2 green/yellow).
const SLOTS_LOADOUT = (name) => MISSION.loadouts.find((l) => l.name === name)?.prefab;
const SLOTS_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSlots",
  dirName: "TS_WebSpikeSlots",
  addonTitle: "TS Web Spike Slots Mission",
  name: "TS_WebSpikeSlots",
  displayName: "TS Web Spike Slots",
  guids: {
    addon: "5B0C7A1E2D93F4A6",
    world: "4C8E9D2B7F1A3E50",
    missionConf: "7A2F4B9C1E6D8035",
  },
  groups: [
    {
      id: "g1", name: "1'1", size: 6,
      slots: [
        { name: "Squad Leader", loadout: SLOTS_LOADOUT("SL"), leader: true },
        { name: "Medic", loadout: SLOTS_LOADOUT("Medic") },
        { name: "Automatic Rifleman", loadout: SLOTS_LOADOUT("Automatic Rifleman"), team: "red" },
        { name: "Grenadier", loadout: SLOTS_LOADOUT("Grenadier"), team: "red" },
        { name: "Rifleman", loadout: SLOTS_LOADOUT("Rifleman"), team: "blue" },
        { name: "Rifleman", loadout: SLOTS_LOADOUT("Rifleman"), team: "blue" },
      ],
    },
    {
      id: "g2", name: "1'2", size: 4,
      slots: [
        { name: "Team Leader", loadout: SLOTS_LOADOUT("FTL"), leader: true, team: "green" },
        { name: "Automatic Rifleman", loadout: SLOTS_LOADOUT("Automatic Rifleman"), team: "green" },
        { name: "Grenadier", loadout: SLOTS_LOADOUT("Grenadier"), team: "yellow" },
        { name: "Rifleman", loadout: SLOTS_LOADOUT("Rifleman"), team: "yellow" },
      ],
    },
    { id: "g3", name: "1'3", size: 9 },
  ],
};

// --pregame: pre-game lobby SPIKE (2026-11-24, toolkit branch feature/pregame-lobby).
// The slots mission with TS_PreGameComponent switched on: players wait in the
// deploy screens on a hidden VON proxy, spawning is held until /startgame or the
// 240 s auto-start, then the server deploys every complete selection at once.
const PREGAME_MISSION = {
  ...SLOTS_MISSION,
  addonId: "TSWebSpikePreGame",
  dirName: "TS_WebSpikePreGame",
  addonTitle: "TS Web Spike PreGame Mission",
  name: "TS_WebSpikePreGame",
  displayName: "TS Web Spike PreGame",
  guids: {
    addon: "E216219B1248D9F6",
    world: "0E761E3547A5A3EA",
    missionConf: "90AA74508D4AEA90",
  },
  preGame: { autoStartSeconds: 240 },
};

// --kit-edit: loadout editor (2026-12-17). The pre-game mission with the Rifleman
// kit edited the way the web editor does it: the plan comes from the harvested
// kit data (web/public/data/kits) through kitModel.kitEmission, lib.mjs writes
// Prefabs/TS_Kits/Character_US_Rifleman_Edited.et and points the Rifleman seats,
// the crate list and the lobby version at it. Edit: two smoke grenades and a
// magazine into the empty jacket, the two parachute flares out of the trousers.
function kitEditMission() {
  const dir = join(import.meta.dirname, "..", "web", "public", "data", "kits");
  const file = JSON.parse(readFileSync(join(dir, "US.json"), "utf8"));
  const table = new Map(JSON.parse(readFileSync(join(dir, "items-vanilla.json"), "utf8")).items.map((i) => [i.r, i]));
  for (const it of file.items) if (!table.has(it.r)) table.set(it.r, it);
  const base = SLOTS_LOADOUT("Rifleman");
  if (!file.kits[base]?.e) throw new Error("--kit-edit: the US kit data has no entry GUIDs — re-harvest the vanilla set first (generator/tools/loadout-harvest)");
  const ref = (re) => file.items.find((i) => re.test(i.r)).r;
  // stage 3: the rifleman also takes the ALICE medium pack (packed as its first owner carries it) and
  // the rolled-sleeve jacket; the jacket's contents below are keyed by the NEW jacket's path
  const option = (slot, re) => kitGearOptions(file, base).find((s) => s.slot === slot).options.find((o) => re.test(o.ref));
  const swap = (o) => ({ g: o.ref, from: o.from });
  const gear = { [gearKey("Back")]: swap(option("Back", /Backpack_ALICE_Medium/)), [gearKey("Jacket")]: swap(option("Jacket", /Jacket_US_BDU_rolled|Jacket_US_BDU_.*[Rr]oll/)) };
  // stage 4: the rifle becomes the grenadier's M16A2 with M203, and the second weapon slot gets a LAW
  const weaponSlot = (kind) => Object.keys(WEAPON_SLOTS).find((k) => WEAPON_SLOTS[k].kind === kind);
  const weapon = (kind, re) => ({ [weaponKey(weaponSlot(kind))]: swap(kitWeaponOptions(file, base).find((s) => s.slot === weaponSlot(kind)).options.find((o) => re.test(o.ref))) });
  Object.assign(gear, weapon("primary", /Rifle_M16A2_M203\.et$/), weapon("primary2", /Launcher_M72A3\.et$/));
  const containers = kitContainers(file, base, gear);
  const jacket = containers.find((c) => c.wornSlot === "Jacket" && c.bag);
  const pants = containers.find((c) => c.wornSlot === "Pants" && c.bag);
  const edit = {
    ...gear,
    [jacket.path]: { c: [ref(/Smoke_ANM8HC\.et$/), ref(/Smoke_ANM8HC\.et$/), ref(/Magazine_556x45_STANAG_30rnd/)] },
    [pants.path]: { c: baselineContents(pants).c.filter((r) => !/FlareStarParachute/.test(r)) },
  };
  return {
    ...PREGAME_MISSION,
    addonId: "TSWebSpikeKitEdit",
    dirName: "TS_WebSpikeKitEdit",
    addonTitle: "TS Web Spike Kit Edit Mission",
    name: "TS_WebSpikeKitEdit",
    displayName: "TS Web Spike Kit Edit",
    guids: { addon: "A4C1E7730B5D29F8", world: "3F9B06D1C8E2A457", missionConf: "D07A5C92E41B38F6" },
    kits: [{ base, ...kitEmission(file, base, edit, (r) => table.get(r)) }],
  };
}

// "VRT Smooth Camera" (66B52E4F5BA970BC, 2026-09-27): client-side GM Photo-mode
// smooth mouse-look. Default mission + the mod as an extra dependency + our
// smooth-camera work (Photo camera override, glide/look/zoom components, an
// Armavision "Smooth Camera" settings tab) copied from generator/spikes/smoothcam
// — see NOTES.md there for what each part fixes.
const SMOOTHCAM_DIR = join(import.meta.dirname, "spikes", "smoothcam");
const SMOOTHCAM_MISSION = {
  ...MISSION,
  addonId: "TSWebSpikeSmoothCam",
  dirName: "TS_WebSpikeSmoothCam",
  addonTitle: "TS Web Spike SmoothCam Mission",
  name: "TS_WebSpikeSmoothCam",
  displayName: "TS Web Spike SmoothCam",
  guids: {
    addon: "BEA70CAD34C42558",
    world: "0D4EEBA7C6C55307",
    missionConf: "E2CD894AF92A05CA",
  },
  extraDependencies: ["66B52E4F5BA970BC"],
  cliExtraDir: SMOOTHCAM_DIR,
};

const BUILT = process.argv.includes("--kit-edit")
  ? kitEditMission()
  : process.argv.includes("--smoothcam")
  ? SMOOTHCAM_MISSION
  : process.argv.includes("--advanced")
  ? ADVANCED_MISSION
  : process.argv.includes("--konni")
  ? KONNI_MISSION
  : process.argv.includes("--zone-names")
  ? ZONE_NAMES_MISSION
  : process.argv.includes("--time")
  ? TIME_MISSION
  : process.argv.includes("--pregame")
  ? PREGAME_MISSION
  : process.argv.includes("--slots")
  ? SLOTS_MISSION
  : process.argv.includes("--seitenbuch")
  ? SEITENBUCH_MISSION
  : process.argv.includes("--zagoria")
  ? ZAGORIA_MISSION
  : process.argv.includes("--novka")
  ? NOVKA_MISSION
  : process.argv.includes("--alhadra")
  ? ALHADRA_MISSION
  : process.argv.includes("--mogadishu")
  ? MOGADISHU_MISSION
  : process.argv.includes("--merak")
  ? MERAK_MISSION
  : process.argv.includes("--zarichne")
  ? ZARICHNE_MISSION
  : process.argv.includes("--zargabad")
  ? ZARGABAD_MISSION
  : process.argv.includes("--takistan")
  ? TAKISTAN_MISSION
  : process.argv.includes("--serhiivka")
  ? SERHIIVKA_MISSION
  : process.argv.includes("--ruha")
  ? RUHA_MISSION
  : process.argv.includes("--kunar")
  ? KUNAR_MISSION
  : process.argv.includes("--iraq")
  ? IRAQ_MISSION
  : process.argv.includes("--faircroft")
  ? FAIRCROFT_MISSION
  : process.argv.includes("--chernarus")
    ? CHERNARUS_MISSION
    : process.argv.includes("--armenhof")
      ? ARMENHOF_MISSION
      : process.argv.includes("--rhs")
        ? RHS_MISSION
        : process.argv.includes("--uk-enemy")
          ? UK_ENEMY_MISSION
          : process.argv.includes("--uk")
            ? UK_MISSION
            : process.argv.includes("--bandits")
              ? BANDITS_MISSION
              : process.argv.includes("--afrf-mei")
                ? AFRF_MEI_MISSION
              : process.argv.includes("--mei")
                ? MEI_MISSION
                : process.argv.includes("--a2")
                  ? A2_MISSION
                : process.argv.includes("--bw-enemy")
                  ? BW_ENEMY_MISSION
                : process.argv.includes("--bwv")
                  ? BWV_MISSION
                : process.argv.includes("--bw")
                  ? BW_MISSION
                : process.argv.includes("--sfs-rf-fia")
                  ? SFS_RF_FIA_MISSION
                : process.argv.includes("--sfs-enemy")
                  ? SFS_ENEMY_MISSION
                : process.argv.includes("--sfs")
                  ? SFS_MISSION
                : process.argv.includes("--usdesert")
                  ? USDESERT_MISSION
                : process.argv.includes("--dax")
                  ? DAX_MISSION
                : process.argv.includes("--uh60")
                  ? UH60_MISSION
                : process.argv.includes("--tigr")
                  ? TIGR_MISSION
                : process.argv.includes("--thumbs-missing")
                  ? THUMBS_MISSING_MISSION
                : process.argv.includes("--thumbs-koket")
                  ? THUMBS_KOKET_MISSION
                : process.argv.includes("--koket")
                  ? KOKET_MISSION
                : process.argv.includes("--thumbs-tfturrets")
                  ? THUMBS_TF_TURRETS_MISSION
                : process.argv.includes("--tfturrets")
                  ? TF_TURRETS_MISSION
                : process.argv.includes("--wcs")
                  ? WCS_MISSION
                : process.argv.includes("--arsenal")
                  ? ARSENAL_MISSION
                : process.argv.includes("--ai-arty")
                  ? AI_ARTY_MISSION
                : process.argv.includes("--spawn-pos")
                  ? SPAWN_POS_MISSION
                : process.argv.includes("--thumbs-sfs-us")
                  ? THUMBS_SFS_US_MISSION
                : process.argv.includes("--thumbs-sfs-rf")
                  ? THUMBS_SFS_RF_FIA_MISSION
                : process.argv.includes("--thumbs-bw")
                  ? THUMBS_BW_MISSION
                : process.argv.includes("--thumbs-rhs-usaf")
                  ? THUMBS_RHS_USAF_MISSION
                : process.argv.includes("--thumbs-rhs-ion")
                  ? THUMBS_RHS_ION_MISSION
                : process.argv.includes("--thumbs-rhs-afrf")
                  ? THUMBS_RHS_AFRF_MISSION
                : process.argv.includes("--thumbs-uk")
                  ? THUMBS_UK_MISSION
                : process.argv.includes("--thumbs")
                  ? THUMBS_MISSION
                  : MISSION;
// CLI heightmap sampler (same .bin/.json pair the web app ships) so spikes
// get terrain-accurate bundle Y and prop tilt like a browser export. Falls
// back to flat emission for terrains without a local heightmap.
function cliSampler(terrainKey) {
  try {
    const dir = join(import.meta.dirname, "..", "web", "public", "heightmaps");
    const meta = JSON.parse(readFileSync(join(dir, `${terrainKey}.json`), "utf8"));
    const buf = readFileSync(join(dir, `${terrainKey}.bin`));
    const u16 = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
    const { worldWidthM, worldHeightM, widthPx, heightPx, minElevationM, heightScale } = meta;
    // px per metre = 1/cellSizeM — pixel i sits at exactly i·cellSizeM
    // (see web/src/lib/heightmap.ts for the stretch bug this replaces)
    const xS = 1 / meta.cellSizeM;
    const yS = 1 / meta.cellSizeM;
    return (x, z) => {
      if (x < 0 || x > worldWidthM || z < 0 || z > worldHeightM) return NaN;
      const fx = x * xS, fy = z * yS;
      const x0 = Math.min(widthPx - 1, Math.floor(fx)), y0 = Math.min(heightPx - 1, Math.floor(fy));
      const x1 = Math.min(widthPx - 1, x0 + 1), y1 = Math.min(heightPx - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const h = (u16[y0 * widthPx + x0] * (1 - tx) + u16[y0 * widthPx + x1] * tx) * (1 - ty)
              + (u16[y1 * widthPx + x0] * (1 - tx) + u16[y1 * widthPx + x1] * tx) * ty;
      return minElevationM + h * heightScale;
    };
  } catch {
    return undefined;
  }
}

const { files, addonDirName } = buildMissionFiles(BUILT, { sampleY: cliSampler(BUILT.terrain) });
// Spike-only resources the generator itself never emits (--smoothcam): every
// file under cliExtraDir, copied verbatim at its relative path (notes excluded).
function readTree(root, dir = root) {
  const out = {};
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name);
    if (e.isDirectory()) Object.assign(out, readTree(root, abs));
    else if (!e.name.endsWith(".md")) out[relative(root, abs).split(sep).join("/")] = readFileSync(abs, "utf8");
  }
  return out;
}
if (BUILT.cliExtraDir) Object.assign(files, readTree(BUILT.cliExtraDir));
const addonDir = join(ADDONS_ROOT, addonDirName);

if (process.argv.includes("--clean") && existsSync(addonDir)) {
  rmSync(addonDir, { recursive: true });
  console.log("cleaned", addonDir);
}

for (const [rel, content] of Object.entries(files)) {
  const abs = join(addonDir, ...rel.split("/"));
  mkdirSync(join(abs, ".."), { recursive: true });
  writeFileSync(abs, content, { encoding: "utf8" });
  console.log("wrote", rel, `(${content.length} bytes)`);
}

console.log(`\nDone -> ${addonDir}`);
console.log(`Mission: ${BUILT.displayName} | ${BUILT.terrain} | ${BUILT.playableFaction} vs ${BUILT.enemyFaction}`);
