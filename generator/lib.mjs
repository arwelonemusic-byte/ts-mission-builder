// Mission addon generator library — pure functions, runs in Node or the browser.
// buildMissionFiles(mission) -> { files: { relPath: content }, addonDirName }
//
// All GUIDs ground-truthed from TS Mission Toolkit / vanilla data / production ops.
// See CLAUDE.md "Validated architecture facts" before changing formats.

import { MAX_SLOTS } from "./slotPresets.mjs";
import { TERRAINS, FACTIONS, MODS, VEHICLE_MODS, EQUIPMENT_MODS, MOD_VEHICLES, RETIRED_VEHICLES, K,ZONE_MODULES, OBJECTIVE_TYPES, DESTROY_OBJECTS, PROPS, PROP_CATEGORIES, DEFAULT_PROP, ARSENAL_POOL, MOD_ARSENAL_POOLS, CORE_ADDONS, ACE_MEDICAL_SETTINGS, CORE_ARSENAL_POOL, CORE_ARSENAL_ITEMS, resolveGroupPool, resolveSentryPool, resolveDefenseGroup, resolvePropDefenseGroup, ENEMY_GROUPS, ENEMY_ROLES, pickVariant, rosterFactionsFor, resolveAdvancedGroup, resolveAdvancedRole } from "./catalogue.mjs";
import { layoutSpawnBundle, rotateLocal, ELEMENT_SIZES, SLOT, vehicleSizeClass } from "./layout.mjs";
import { zoneNameError, defaultZoneEntityName } from "./entityNames.mjs";
import { clampMissionTime } from "./missionTime.mjs";
export { TERRAINS, FACTIONS, MODS, VEHICLE_MODS, EQUIPMENT_MODS, MOD_VEHICLES, RETIRED_VEHICLES, K,ZONE_MODULES, OBJECTIVE_TYPES, DESTROY_OBJECTS, PROPS, PROP_CATEGORIES, DEFAULT_PROP, ARSENAL_POOL, MOD_ARSENAL_POOLS, CORE_ADDONS, ACE_MEDICAL_SETTINGS, CORE_ARSENAL_POOL, CORE_ARSENAL_ITEMS, resolveGroupPool, resolveSentryPool, resolveDefenseGroup, resolvePropDefenseGroup, ENEMY_GROUPS, ENEMY_ROLES, pickVariant, rosterFactionsFor, resolveAdvancedGroup, resolveAdvancedRole };
export { layoutSpawnBundle, rotateLocal, itemWorldCorners, vehicleWorldOutline, vehicleSizeClass, ELEMENT_SIZES, FARP_DETAIL, spawnElements, spawnElementsBounds, rectsOverlap, autoPlaceSpawnElement } from "./layout.mjs";
export { ZONE_NAME_MAX, zoneNameError, defaultZoneEntityName } from "./entityNames.mjs";
export { MISSION_YEAR_MIN, MISSION_YEAR_MAX, DEFAULT_MISSION_TIME, daysInMonth, clampMissionTime } from "./missionTime.mjs";
export { SLOT_TEAMS, SLOT_ROLES, MAX_SLOTS, ROLE_LOADOUTS, SLOT_PRESETS, resolveRoleLoadout } from "./slotPresets.mjs";
export { kitContainers, baselineContents, effectiveContents, isNoopEdit, isNoopKitEdit, slotAccepts, checkContainer, canAdd, hangingWeight, checkKit, kitEmission, expectedContents, resolveKit, withArsenals, withArsenalItems, pruneKitEdit, kitGear, kitGearOptions, gearKey, kitWeapons, kitWeaponOptions, weaponKey, WEAPON_SLOTS, kitEquipment, kitEquipmentOptions, equipmentKey, EQUIPMENT_SLOTS } from "./kitModel.mjs";
import { WEAPON_SLOTS as KIT_WEAPON_SLOTS, EQUIPMENT_SLOTS as KIT_EQUIPMENT_SLOTS, EQUIPMENT_STORAGE as KIT_EQUIPMENT_STORAGE } from "./kitModel.mjs";

let guidCounter = 0;
export function mintGuid() {
  // Workbench convention: 8 hex chars epoch-seconds + 8 random hex
  const ts = Math.floor(Date.now() / 1000).toString(16).toUpperCase().padStart(8, "0");
  let rnd = "";
  for (let i = 0; i < 8; i++) rnd += "0123456789ABCDEF"[Math.floor(Math.random() * 16)];
  // counter mixed in so same-millisecond mints stay unique
  guidCounter = (guidCounter + 1) & 0xf;
  return ts + rnd.slice(0, 7) + guidCounter.toString(16).toUpperCase();
}

export function meta(resourceClass, guid, relPath) {
  const platforms = ["XBOX_ONE", "XBOX_SERIES", "PS4", "PS5", "HEADLESS"];
  let s = `MetaFileClass {\n Name "{${guid}}${relPath}"\n Configurations {\n  ${resourceClass} PC {\n  }\n`;
  for (const p of platforms) s += `  ${resourceClass} ${p} : PC {\n  }\n`;
  return s + ` }\n}\n`;
}

// Players within this many metres of a minefield's centre spawn its mines
// (Props section: minefield modules are slot-spawned with dynamic despawn).
const MINEFIELD_DESPAWN_RANGE = 100;

// Texture .meta — unlike our text resources, an imported texture's meta names
// the per-platform TextureUnspecified.conf that drove the conversion (engine
// resource-type confs, fixed GUIDs). Copied from Workbench-produced
// Images/*.edds.meta so a reimport in Workbench behaves identically.
const TEXTURE_TYPE_CONFS = {
  PC: "DC555BD399D92412",
  XBOX_ONE: "8F13AE697AE60784",
  XBOX_SERIES: "D28E01700D90F52C",
  PS4: "C6CD3D8752652D2A",
  PS5: "6248F71B9D7C1E93",
  HEADLESS: "699C82A6807668A7",
};

function textureMeta(guid, relPath) {
  let s = `MetaFileClass {\n Name "{${guid}}${relPath}"\n Configurations {\n`;
  for (const [platform, confGuid] of Object.entries(TEXTURE_TYPE_CONFS)) {
    s += `  PNGResourceClass ${platform} : "{${confGuid}}Configs/System/ResourceTypes/${platform}/TextureUnspecified.conf" {\n  }\n`;
  }
  return s + ` }\n}\n`;
}

// Multi-line m_sEntryText serialization (quoted lines joined by `\` continuations)
function entryText(lines, indent) {
  const safe = lines.length ? lines : [""];
  return safe.map((l) => `"${String(l).replace(/"/g, "'")}"`).join(`\\\n${indent}`);
}

const posStr = (p) => (Array.isArray(p) ? p.map((n) => +n.toFixed(3)).join(" ") : p);

// Artillery support: component override on the GameModeSF entity instance.
// m_bEnabled defaults to 0 in script (the prefab doesn't set it), so a
// disabled toggle = no block at all. Round counts are written only when they
// differ from the prefab-effective values (HE 60, Smoke 30, Illum 30); 0 is a
// valid explicit value that removes that round type from the game.
// mission.arty = { he, smoke, illum } round counts, or null/undefined = off.
function fireSupportBlock(arty) {
  if (!arty) return "";
  const prefabDefaults = { he: 60, smoke: 30, illum: 30 };
  const names = { he: "m_iRoundsHE", smoke: "m_iRoundsSmoke", illum: "m_iRoundsIllum" };
  let rounds = "";
  for (const key of ["he", "smoke", "illum"]) {
    const n = Math.max(0, Math.floor(arty[key] ?? 0));
    if (n !== prefabDefaults[key]) rounds += `\n   ${names[key]} ${n}`;
  }
  return `
  TS_FireSupportManagerComponent "${K.CMP_FIRE_SUPPORT}" {
   m_bEnabled 1${rounds}
  }`;
}

// Enemy AI artillery: TS_AiArtilleryComponent override on the same GameModeSF
// entity. m_bEnabled defaults to 0 in script (the prefab doesn't set it), so
// a disabled toggle = no block at all. Fields are written only when they
// differ from the prefab-effective values (rounds 60, cooldown 600/1800 s;
// strike chance keeps its script default 0.6). The web UI sends a single
// cooldown as equal min/max seconds; the generator input keeps them separate.
// mission.aiArty = { rounds, strikeChance (0..1), cooldownMin, cooldownMax,
// stopTriggers } or null/undefined = off.
function aiArtilleryBlock(a) {
  if (!a) return "";
  let f = "";
  const rounds = Math.max(1, Math.floor(a.rounds ?? 60));
  if (rounds !== 60) f += `
   m_iRoundsAvailable ${rounds}`;
  const chance = +Math.max(0, Math.min(1, a.strikeChance ?? 0.6)).toFixed(2);
  if (chance !== 0.6) f += `
   m_fStrikeChance ${chance}`;
  const cdMin = Math.max(0, Math.round(a.cooldownMin ?? 600));
  const cdMax = Math.max(cdMin, Math.round(a.cooldownMax ?? cdMin));
  if (cdMin !== 600) f += `
   m_iCooldownMin ${cdMin}`;
  if (cdMax !== 1800) f += `
   m_iCooldownMax ${cdMax}`;
  return `
  TS_AiArtilleryComponent "${K.CMP_AI_ARTILLERY}" {
   m_bEnabled 1${f}
  }`;
}

// Role selection lock: TS_LoadoutLockComponent override on the same GameModeSF
// entity. The toolkit prefab sets m_bLockedOnStart 0 (players pick their role
// at the crate). A ROSTERED mission (Advanced slotting: any group carrying
// seats) hands out the kits through the seats, so crate self-selection starts
// locked; an admin can still /unlockroles in-game. Simple missions emit
// nothing here (byte-identical output).
function loadoutLockBlock(groups) {
  const rostered = (Array.isArray(groups) ? groups : []).some((g) => Array.isArray(g?.slots) && g.slots.length > 0);
  if (!rostered) return "";
  return `
  TS_LoadoutLockComponent "${K.CMP_LOADOUT_LOCK}" {
   m_bLockedOnStart 1
  }`;
}

// Pre-game lobby (SPIKE, pak-gated, toolkit branch feature/pregame-lobby):
// TS_PreGameComponent override on the same GameModeSF entity. Players slot and
// talk in the deploy screens until an admin types /startgame (or the optional
// auto-start fires), then the server deploys everyone at once.
// mission.preGame = { autoStartSeconds? } or absent = no block (byte-identical).
// { enabled: false } writes an explicit m_bEnabled 0 and nothing else, so a web
// export says what it wants whatever the toolkit's own default is.
// lobbyKits (from lobbyKitPrefabs) fill m_aLobbyKits: seated players wait on
// the lobby version of their seat kit and kit out from the sky crates.
function preGameBlock(preGame, lobbyKits = []) {
  if (!preGame) return "";
  if (preGame.enabled === false) return `
  TS_PreGameComponent "${K.CMP_PRE_GAME}" {
   m_bEnabled 0
  }`;
  const auto = Math.max(0, Math.round(Number(preGame.autoStartSeconds) || 0));
  const kits = lobbyKits.length
    ? `
   m_aLobbyKits {
${lobbyKits
  .map((l) => `    TS_LobbyKitPrefab "{${mintGuid()}}" {
     m_sKitPrefab "${l.kit}"
     m_sLobbyPrefab "{${l.guid}}${l.path}"
    }`)
  .join("\n")}
   }`
    : "";
  return `
  TS_PreGameComponent "${K.CMP_PRE_GAME}" {
   m_bEnabled 1${auto > 0 ? `
   m_iAutoStartSeconds ${auto}` : ""}${kits}
  }`;
}

// Deterministic 16-hex id: two FNV-1a 32-bit passes over the seed. Lobby
// prefabs derive every GUID from their kit ref, so each kit's lobby prefab is
// byte-identical in every mission and on every re-export (the DestroyTargets
// collide-by-design pattern) and needs no state in the mission JSON.
function stableHex(seed) {
  const fnv = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  };
  return (fnv(seed) + fnv(`${seed}\u0001`)).toUpperCase();
}

// Lobby kit-out: the lobby version of every distinct TS_MissionLoadouts.conf
// kit (= what the crate serves; in Advanced squad mode exactly the seat kits),
// at Prefabs/TS_Lobby/<kit file>_Lobby.et - the toolkit plugin's naming. A
// second kit with the same file name gets _2, _3... Storage components are
// never overridden: the arsenal save of the proxy matches the real kit's.
// Exported for the advanced-slotting skill, which converts hand-maintained
// missions with the same files.
export function lobbyKitPrefabs(kitRefs) {
  const out = [];
  const usedNames = new Set();
  for (const kit of kitRefs) {
    if (out.some((l) => l.kit === kit)) continue;
    const base = String(kit).split("/").pop().replace(/\.et$/i, "");
    let name = `${base}_Lobby`;
    for (let n = 2; usedNames.has(name.toLowerCase()); n++) name = `${base}_Lobby_${n}`;
    usedNames.add(name.toLowerCase());
    const path = `${K.LOBBY_PREFAB_DIR}/${name}.et`;
    const content = `SCR_ChimeraCharacter : "${kit}" {
 ID "${stableHex(`${kit}|lobby-id`)}"
 components {
  CharacterSoundComponent "${K.CMP_CHAR_SOUND}" {
   Enabled 0
  }
  SCR_CharacterDamageManagerComponent "${K.CMP_CHAR_DAMAGE}" {
   EnableDamage 0
  }
  SCR_CharacterStaminaComponent "${K.CMP_CHAR_STAMINA}" {
   Enabled 0
  }
  SCR_EditableCharacterComponent "${K.CMP_CHAR_EDITABLE}" {
   Enabled 0
  }
  SCR_VoNComponent "${K.CMP_CHAR_VON}" {
   Filename "${K.LOBBY_VON_ACP}"
  }
  TS_LobbyProxySuspendComponent "{${stableHex(`${kit}|lobby-suspend`)}}" {
  }
 }
}
`;
    out.push({ kit, path, guid: stableHex(`${kit}|lobby-prefab`), content });
  }
  return out;
}

// Edited kits (loadout editor): a mission-local CHILD prefab of the picked kit
// carrying the edited contents. Inherited InitialInventoryItems members cannot
// be removed, so every one is blanked by GUID (empty PrefabsToSpawn) and the
// complete contents are appended as fresh members — the engine then spawns
// exactly what the entries say (Workbench spike 2026-12-17: hand-written
// blank-and-append child loads clean, its lobby child too).
// kits = [{ base: "{GUID}…/Kit.et", blank: [guid…], entries: [{ target, purpose?, items: [ref…] }] }]
// (the plan comes from kitModel.kitEmission — this function only serialises).
// seed = the mission addon GUID: resource GUIDs stay stable across re-exports
// of one mission and differ between missions.
export function editedKitPrefabs(kits, seed) {
  const out = [];
  const usedNames = new Set();
  for (const kit of kits ?? []) {
    if (!kit?.base || out.some((k) => k.base === kit.base)) continue;
    const baseName = String(kit.base).split("/").pop().replace(/\.et$/i, "");
    let name = `${baseName}_Edited`;
    for (let n = 2; usedNames.has(name.toLowerCase()); n++) name = `${baseName}_Edited_${n}`;
    usedNames.add(name.toLowerCase());
    const path = `${K.KIT_PREFAB_DIR}/${name}.et`;
    const id = (what) => stableHex(`${seed}|${kit.base}|${what}`);
    const blanks = (kit.blank ?? [])
      .map((g) => `    ItemsInitConfigurationItem "{${String(g).replace(/[{}]/g, "")}}" {\n     PrefabsToSpawn {\n     }\n    }\n`)
      .join("");
    const entries = (kit.entries ?? [])
      .filter((e) => e?.items?.length)
      .map((e, n) => {
        const purpose = e.purpose ? `     TargetPurpose ${e.purpose}\n` : "";
        const items = e.items.map((r) => `"${r}"`).join(" ");
        return `    ItemsInitConfigurationItem "{${id(`entry-${n}`)}}" {\n     TargetStorage "${e.target}"\n${purpose}     PrefabsToSpawn {\n      ${items}\n     }\n    }\n`;
      })
      .join("");
    // worn-gear swaps: the base's loadout slots are named members, so an override names the slot and
    // gives the new prefab ("" leaves the slot empty) — the form every shipped character variant uses
    const gearSlots = (kit.gear ?? [])
      .filter((g) => g && /^[A-Za-z0-9_]+$/.test(g.slot))
      // Enabled 1: some kits ship a slot switched off (British SF squad leader's Back, the officer's
      // ArmoredVest), and a prefab set on a disabled slot is never worn
      .map((g) => `    LoadoutSlotInfo ${g.slot} {\n${g.prefab ? "     Enabled 1\n" : ""}     Prefab "${g.prefab ?? ""}"\n    }\n`)
      .join("");
    const gear = gearSlots ? `  BaseLoadoutManagerComponent "${K.CMP_CHAR_LOADOUT}" {\n   Slots {\n${gearSlots}   }\n  }\n` : "";
    // weapon swaps: each weapon slot is its own component on Character_Base, overridden by its instance
    // GUID with the new template ("" leaves the slot empty). An unknown slot name is a bug upstream.
    const weapons = (kit.weapons ?? [])
      .map((w) => {
        const slot = KIT_WEAPON_SLOTS[w?.slot];
        if (!slot) throw new Error(`Kit ${baseName}: unknown weapon slot "${w?.slot}"`);
        return `  ${slot.cls} "{${slot.guid}}" {\n   WeaponTemplate "${w.prefab ?? ""}"\n  }\n`;
      })
      .join("");
    // the character's own equipment slots (binoculars, watch): the slot's Prefab inside the equipment
    // storage nested in the character's inventory storage, the way the faction base loadouts set them
    const equipmentSlots = (kit.equipment ?? [])
      .map((e) => {
        if (!KIT_EQUIPMENT_SLOTS[e?.slot]) throw new Error(`Kit ${baseName}: unknown equipment slot "${e?.slot}"`);
        // Enabled 1: a kit can ship the slot switched off (the RHS helicopter crews' BinocularSlot), and a
        // prefab set on a disabled slot never appears
        return `      ${KIT_EQUIPMENT_STORAGE.slotCls} ${e.slot} {\n${e.prefab ? "       Enabled 1\n" : ""}       Prefab "${e.prefab ?? ""}"\n      }\n`;
      })
      .join("");
    const equipment = equipmentSlots
      ? `  ${KIT_EQUIPMENT_STORAGE.parentCls} "{${KIT_EQUIPMENT_STORAGE.parentGuid}}" {\n   components {\n    ${KIT_EQUIPMENT_STORAGE.cls} "{${KIT_EQUIPMENT_STORAGE.guid}}" {\n     InitialStorageSlots {\n${equipmentSlots}     }\n    }\n   }\n  }\n`
      : "";
    const content = `SCR_ChimeraCharacter : "${kit.base}" {
 ID "${id("entity")}"
 components {
${weapons}${equipment}${gear}  SCR_InventoryStorageManagerComponent "${K.CMP_CHAR_INVENTORY}" {
   InitialInventoryItems {
${blanks}${entries}   }
  }
 }
}
`;
    const guid = id("prefab");
    out.push({ base: kit.base, ref: `{${guid}}${path}`, path, guid, content, items: [...(kit.entries ?? []).flatMap((e) => e.items ?? []), ...(kit.gear ?? []).map((g) => g.prefab).filter(Boolean), ...(kit.weapons ?? []).map((w) => w.prefab).filter(Boolean), ...(kit.equipment ?? []).map((e) => e.prefab).filter(Boolean)] });
  }
  return out;
}

// Mission start time + date: SCR_TimeAndWeatherHandlerComponent is in neither
// the vanilla nor the toolkit GameModeSF chain, so it is a NEW component on
// the instance (fresh GUID — the production ops' default.layer pattern,
// e.g. Foxhound/Copperhead). Every field is written explicitly; nothing below
// it to inherit from. m_bAllowHeaderSettings stays at its default 0, so the
// mission header's m_bRandomStartingDaytime never overrides the chosen time.
// mission.time = { hours, minutes, day, month, year }, or absent = no block
// (the terrain's own default time/date — CLI spikes stay byte-identical).
function timeAndDateBlock(time) {
  if (!time) return "";
  const t = clampMissionTime(time);
  return `
  SCR_TimeAndWeatherHandlerComponent "{${mintGuid()}}" {
   m_iStartingHours ${t.hours}
   m_iStartingMinutes ${t.minutes}
   m_bDateOverride 1
   m_iDay ${t.day}
   m_iMonth ${t.month}
   m_iYear ${t.year}
  }`;
}

export function buildMissionFiles(mission, options = {}) {
  const F = FACTIONS[mission.playableFaction];
  const ENEMY = FACTIONS[mission.enemyFaction];
  const TERRAIN = TERRAINS[mission.terrain];
  if (!F) throw new Error(`Unknown playable faction: ${mission.playableFaction}`);
  if (!ENEMY) throw new Error(`Unknown enemy faction: ${mission.enemyFaction}`);
  if (ENEMY.playableOnly) throw new Error(`Faction ${mission.enemyFaction} is playable-only and can't be the enemy side`);
  if (!TERRAIN) throw new Error(`Unknown terrain: ${mission.terrain}`);
  const RIFLEMAN = F.riflemen[mission.playableSubfaction];
  if (!RIFLEMAN) throw new Error(`No rifleman for ${mission.playableFaction}/${mission.playableSubfaction}`);

  // Alias factions (aliasOf) are UI-level entries over a vanilla faction —
  // every serialized faction KEY must be the base's in-game key (SFS_US → US).
  const effKey = (k) => FACTIONS[k].aliasOf ?? k;
  // Both sides resolving to one in-game faction (e.g. SFS_US vs US) means the
  // "enemy" AI is friendly to the players — the UI blocks it, this is the backstop
  if (effKey(mission.playableFaction) === effKey(mission.enemyFaction))
    throw new Error(
      `Playable (${mission.playableFaction}) and enemy (${mission.enemyFaction}) sides both resolve to in-game faction ${effKey(mission.playableFaction)}`
    );

  // Zone entity names (custom names from the Zones panel, else Area<N>) are
  // world-global: the UI validates them inline, this is the backstop.
  const zoneNames = (mission.zones ?? []).map((z, i) => z.name ?? defaultZoneEntityName(i));
  zoneNames.forEach((n, i) => {
    const err = zoneNameError(n, i, zoneNames.filter((_, j) => j !== i));
    if (err) throw new Error(`Zone ${i + 1} entity name "${n}" is invalid (${err})`);
  });

  const guids = {
    addon: mission.guids?.addon ?? mintGuid(),
    world: mission.guids?.world ?? mintGuid(),
    missionConf: mission.guids?.missionConf ?? mintGuid(),
    thumbnail: mission.guids?.thumbnail ?? mintGuid(),
  };

  // Custom thumbnail: the web app composites the image and adds the binary
  // Images/<name>.png + .edds; we own the resource ref and the sidecar .meta.
  // Without one the mission keeps the toolkit's stock icon.
  const thumbPath = `Images/${mission.name}.edds`;
  const thumbRef = mission.thumbnail ? `{${guids.thumbnail}}${thumbPath}` : K.TOOLKIT_ICON;

  // Mod content: dependencies + extra FactionManager entries derive from the
  // factions the mission actually uses (their `mod` tag), NOT from a UI
  // checkbox — a vanilla-only mission must never force players to install a
  // mod that merely happened to be enabled in the builder.
  const usedMods = [...new Set([F.mod, ENEMY.mod].filter(Boolean))];
  // Arsenal Builder: user-picked mod items pull their mod's deps too (usage-
  // derived, same philosophy) — but NOT its FactionManager emission (arsenal
  // usage alone doesn't put the mod's factions in the mission).
  const arsenalRefSet = new Set(
    (Array.isArray(mission.arsenal) ? mission.arsenal : []).map((e) => (e && typeof e === "object" ? e.ref : e))
  );
  // Edited kits: only the ones a seat or the crate actually uses are written;
  // the items they carry establish mod dependencies exactly like arsenal items.
  const usedKitRefs = new Set([
    ...(mission.loadouts ?? []).map((l) => l.prefab),
    ...(mission.groups ?? []).flatMap((g) => (Array.isArray(g.slots) ? g.slots : []).map((s) => s?.loadout)),
  ]);
  const editedKits = editedKitPrefabs((mission.kits ?? []).filter((k) => usedKitRefs.has(k?.base)), guids.addon);
  const editedKitRef = (ref) => editedKits.find((k) => k.base === ref)?.ref ?? ref;
  for (const k of editedKits) for (const r of k.items) arsenalRefSet.add(r);
  // Mod pools list shared VANILLA prefabs alongside their own (RHS lists the
  // vanilla PM, UK the ALICE packs…) — only refs the vanilla pool does NOT
  // own establish a real dependency on the mod.
  const vanillaRefs = new Set(ARSENAL_POOL.map((i) => i.ref));
  const arsenalMods = Object.entries(MOD_ARSENAL_POOLS)
    .filter(([, pool]) => pool.some((i) => arsenalRefSet.has(i.ref) && !vanillaRefs.has(i.ref)))
    .map(([id]) => id);
  // Vehicle mods (side-agnostic pool contributors): usage-derived like faction
  // mods — a mod's deps join only when the mission actually places one of its
  // vehicles: a player spawn vehicle, a zone module's patrol/QRF selection, or
  // a deliver/destroy objective targeting one of its refs.
  const usedVehicleKeys = [
    ...(mission.spawn?.vehicles ?? []).map((v) => v.type),
    ...(mission.zones ?? []).flatMap((z) => (z.plugins ?? []).flatMap((p) => p.vehicles ?? [])),
    // Advanced AI placement: manually placed mounted patrols
    ...(mission.zones ?? []).flatMap((z) => (z.elements ?? []).filter((e) => e.kind === "mounted-patrol").map((e) => e.vehicle)),
  ];
  const modVehicleRefs = new Map(
    Object.values(VEHICLE_MODS).flatMap((vm) => Object.values(vm.vehicles).map((ref) => [ref, vm.id]))
  );
  const objectiveRefs = (mission.objectives ?? []).map((o) => o.objectRef).filter(Boolean);
  const vehicleMods = [
    ...new Set([
      ...usedVehicleKeys.map((k) => MOD_VEHICLES[k]?.mod),
      ...objectiveRefs.map((r) => modVehicleRefs.get(r)),
    ]),
  ].filter(Boolean);
  // Core addons (ACE Medical) are mandatory for every mission — listed right
  // after the toolkit, ahead of the usage-derived deps.
  const modDeps = [
    ...new Set([
      ...CORE_ADDONS.map((a) => a.guid),
      ...usedMods.flatMap((id) => MODS[id].dependencies),
      // arsenal pools belong to a faction mod (UK, RHS, Bundeswehr) or an
      // equipment mod (Tactical Flava Turrets — pool only, no factions)
      ...arsenalMods.flatMap((id) => (MODS[id] ?? EQUIPMENT_MODS[id]).dependencies),
      ...vehicleMods.flatMap((id) => VEHICLE_MODS[id].dependencies),
      ...(TERRAIN.dependencies ?? []),
      // CLI-only escape hatch (thumbnail spikes): extra addon GUIDs the
      // mission should depend on, e.g. the TS Capture Arsenal UI addon
      ...(mission.extraDependencies ?? []),
    ]),
  ];
  // Alias factions (aliasOf) are vanilla reskins — their vanilla member is
  // already in the FactionManager emission, so they must not appear again.
  const modFactionKeys = usedMods
    .flatMap((id) => Object.keys(MODS[id].factions))
    .filter((k) => !FACTIONS[k].aliasOf);

  // --- addon.gproj ---
  const gproj = `GameProject {
 ID "${mission.addonId}"
 GUID "${guids.addon}"
 TITLE "${mission.addonTitle}"
 Dependencies {
  "${K.BASE_GAME}"
  "${K.TOOLKIT}"${modDeps.map((d) => `\n  "${d}"`).join("")}
 }
 Configurations {
  GameProjectConfig PC {
  }
  GameProjectConfig XBOX_ONE {
  }
  GameProjectConfig XBOX_SERIES {
  }
  GameProjectConfig PS4 {
  }
  GameProjectConfig PS5 {
  }
  GameProjectConfig HEADLESS {
  }
 }
}
`;

  // --- world .ent ---
  const worldEnt = `SubScene {\n Parent "${TERRAIN.parent}"\n}\n`;

  // --- mission .conf ---
  // m_ACE_Settings: ACE Medical clobbers the game-mode bleeding/regen scales at
  // init from its own settings; the mission header is the per-mission override
  // (see ACE_MEDICAL_SETTINGS in catalogue.mjs). Nested objects = fresh GUIDs.
  const taskTypes = ["DELIVER", "DESTROY", "CLEAR_AREA", "KILL", "DEFEND"]
    .map((t) => `  SCR_ScenarioFrameworkTaskType "{${mintGuid()}}" {\n   m_eTypeOfTask ${t}\n  }`)
    .join("\n");
  const shortDesc = (mission.briefing.situation[0] ?? mission.displayName).replace(/"/g, "'");
  const missionConf = `SCR_MissionHeaderCombatOps {
 World "{${guids.world}}Worlds/${mission.name}.ent"
 m_sName "${mission.displayName}"
 m_sAuthor "${mission.author}"
 m_sDescription "${shortDesc}"
 m_sDetails "${shortDesc}"
 m_sIcon "${thumbRef}"
 m_sLoadingScreen "${thumbRef}"
 m_sPreviewImage "${thumbRef}"
 m_sGameMode "COOP"
 m_iPlayerCount ${mission.playerCount ?? 128}
 m_bOverrideScenarioTimeAndWeather 1
 m_bRandomStartingDaytime 1
 m_iMapMarkerLimitPerPlayer 999
 m_ACE_Settings ACE_MissionHeaderSettings "{${mintGuid()}}" {
  m_ACE_Medical_Core ACE_Medical_Core_Settings "{${mintGuid()}}" {
   m_fBleedingRateScale ${ACE_MEDICAL_SETTINGS.bleedingRateScale}
  }
 }
 m_aTaskTypesAvailable {
${taskTypes}
 }
}
`;

  // --- Override 1: TS_MissionLoadouts.conf (same path, ORIGINAL GUID in .meta) ---
  // The toolkit's default conf is empty, so every selected loadout is a NEW array
  // member with a fresh GUID. Confs load locally on every machine — loadouts and
  // the GM assign action work regardless of the replication bubble.
  // m_iMaxPlayers stays at its default (-1, unlimited) for now.
  let selectedLoadouts = mission.loadouts;
  if (!selectedLoadouts?.length) {
    selectedLoadouts = F.loadoutSets[mission.playableSubfaction]?.slice(0, 1);
    if (!selectedLoadouts?.length) throw new Error(`No loadouts for ${mission.playableFaction}/${mission.playableSubfaction}`);
  }
  // an edited kit replaces its base everywhere players get it: crate list, seats, lobby versions
  selectedLoadouts = selectedLoadouts.map((l) => ({ ...l, prefab: editedKitRef(l.prefab) }));
  const loadoutConfigs = selectedLoadouts
    .map((l) => `  TS_LoadoutConfig "{${mintGuid()}}" {\n   m_sName "${l.name}"\n   m_CharacterPrefab "${l.prefab}"\n  }`)
    .join("\n");
  const loadoutConfOverride = `TS_LoadoutListConfig {\n m_aLoadoutConfigs {\n${loadoutConfigs}\n }\n}\n`;
  // Lobby kit-out: lobby versions of the conf's kits, only with the pre-game lobby on.
  const lobbyKits = mission.preGame && mission.preGame.enabled !== false ? lobbyKitPrefabs(selectedLoadouts.map((l) => l.prefab)) : [];

  // --- Override 2: LoadoutCrates_Conf.et (faction affiliation only) ---
  // Loadouts live in the conf now; the crate override just brands the crate with
  // the playable faction for the 1.7 arsenal faction validation.
  const crateOverride = `GenericEntity : "${K.CRATE_PARENT}" {
 ID "${K.CRATE_ROOT_ID}"
 components {
  SCR_FactionAffiliationComponent "${K.CMP_FACTION_AFF}" {
   "faction affiliation" "${effKey(mission.playableFaction)}"
  }
 }
}
`;

  // --- Override 3: TS_CustomArsenal.conf ---
  // First entry reuses the base conf's member instance GUID (its supply cost /
  // allocation fields come from the base); new members declare m_iSupplyCost 0.
  // m_eItemMode comes from the vanilla EntityCatalog (omitted when empty).
  // subfactionArsenalItems (optional) appends subfaction-specific extras (e.g.
  // camo-matched backpacks) for the selected playable subfaction.
  // mission.arsenal (ordered refs from the Arsenal Builder) overrides the baked
  // set; modes resolve from ARSENAL_POOL with the baked entries winning (keeps
  // mod-faction refs + curated modes authoritative). Min 1 item: an empty
  // override array would leave the base conf's ref-less placeholder member
  // (conf arrays merge by member GUID). CORE_ARSENAL_ITEMS (ACE Medical
  // epinephrine) close every faction's baked set.
  const bakedArsenal = [...F.arsenalItems, ...(F.subfactionArsenalItems?.[mission.playableSubfaction] ?? []), ...CORE_ARSENAL_ITEMS];
  let arsenalList;
  if (Array.isArray(mission.arsenal)) {
    if (!mission.arsenal.length) throw new Error("mission.arsenal must contain at least one item");
    const modeByRef = new Map();
    for (const it of ARSENAL_POOL) modeByRef.set(it.ref, it.mode);
    for (const pool of Object.values(MOD_ARSENAL_POOLS)) for (const it of pool) modeByRef.set(it.ref, it.mode);
    for (const it of CORE_ARSENAL_POOL) modeByRef.set(it.ref, it.mode);
    for (const it of bakedArsenal) modeByRef.set(it.ref, it.mode);
    arsenalList = mission.arsenal.map((entry) => {
      // {mode, ref} objects carry an explicit mode (CLI spikes, e.g. --thumbs
      // forcing WEAPON_VARIANTS flat); the web app always sends bare refs.
      if (entry && typeof entry === "object") return { mode: entry.mode ?? "", ref: entry.ref };
      if (!modeByRef.has(entry)) throw new Error(`unknown arsenal item ref: ${entry}`);
      return { mode: modeByRef.get(entry), ref: entry };
    });
  } else {
    arsenalList = bakedArsenal;
  }
  const arsenalItems = arsenalList
    .map((item, i) => {
      const guid = i === 0 ? K.ARSENAL_BASE_ENTRY : `{${mintGuid()}}`;
      const mode = item.mode ? `\n   m_eItemMode ${item.mode}` : "";
      const cost = i === 0 ? "" : "\n   m_iSupplyCost 0";
      return `  SCR_ArsenalItemStandalone "${guid}" {${mode}${cost}\n   m_ItemResourceName "${item.ref}"\n  }`;
    })
    .join("\n");
  const arsenalOverride = `SCR_ArsenalItemListConfig {\n m_aArsenalItems {\n${arsenalItems}\n }\n}\n`;

  // --- Override 4: Briefing.conf (toolkit's instance GUIDs kept) ---
  // The 3 default entries (ids 0-2) reuse the toolkit's instance GUIDs; additional
  // user entries get fresh GUIDs and sequential ids from 3 (Foxhound pattern).
  const briefTexts = [mission.briefing.situation, mission.briefing.objectives, mission.briefing.threats];
  const briefDefaults = K.BRIEF_ENTRIES.map(
    (e, i) => `    SCR_JournalEntry "${e.guid}" {
     m_iEntryID ${e.id}
     m_eJournalEntryType Custom
     m_sCustomEntryName "${e.title}"
     m_sEntryText ${entryText(briefTexts[i], "     ")}
    }`
  );
  const briefExtras = (mission.briefing.extra ?? []).map(
    (e, i) => `    SCR_JournalEntry "{${mintGuid()}}" {
     m_iEntryID ${K.BRIEF_ENTRIES.length + i}
     m_eJournalEntryType Custom
     m_sCustomEntryName "${String(e.title ?? "").replace(/"/g, "'")}"
     m_sEntryText ${entryText(e.text, "     ")}
    }`
  );
  const briefEntries = [...briefDefaults, ...briefExtras].join("\n");
  const briefingOverride = `SCR_JournalSetupConfig {
 m_aJournals {
  SCR_JournalConfig "${K.BRIEF_JOURNAL}" {
   m_aEntries {
${briefEntries}
   }
  }
 }
}
`;

  // --- default.layer ---
  const navBlocks = [
    ['NavmeshWorldComponent "{5584F30E67F617AD}"', 'NavmeshWorld "{50FC63BEBE3973C5}"', '"{6906F4B5A0124466}"', TERRAIN.nav[0]],
    ['NavmeshWorldComponent "{5584F30EEFEE1223}"', 'ChimeraNavmeshWorld "{50FC63BEBE3973C5}"', '"{60CA9BE5536BF701}"', TERRAIN.nav[1]],
    ['NavmeshWorldComponent "{5C8C9B750D124A63}"', 'NavmeshWorld "{5C8C9B750B60C6E2}"', '"{5C90BD0EC793647D}"', TERRAIN.nav[2]],
  ]
    .map(
      ([cmp, settings, cfgGuid, file]) => `  ${cmp} {
   NavmeshSettings ${settings} {
    NavmeshFilesConfig BaseNavmeshFilesConfig ${cfgGuid} {
     NavmeshFile "${file}"
    }
   }
  }`
    )
    .join("\n");

  // Player squads: mission.groups = [{name, size}] (max 8, size 1-9), default =
  // the Mod Defaults standard 1'1-1'4 + 1'6 @ 9/9/9/9/3. groups[i] <-> squad
  // name [i] <-> group preset [i] by index (m_bIsAssignedRandomly 0 assigns
  // names in array order).
  const DEFAULT_GROUPS = [
    { name: "1'1", size: 9 },
    { name: "1'2", size: 9 },
    { name: "1'3", size: 9 },
    { name: "1'4", size: 9 },
    { name: "1'6", size: 3 },
  ];
  const groups = mission.groups?.length ? mission.groups.slice(0, 8) : DEFAULT_GROUPS;
  const gname = (g, i) => (String(g?.name ?? "").trim().replace(/"/g, "'") || `1'${i + 1}`);
  // Always override ALL squadBase members even with fewer groups: overflow
  // auto-created groups pick up un-overridden vanilla names ("3", "4") —
  // fallback-name the unused slots so numbering stays consistent.
  const nameCount = Math.max(groups.length, F.squadBase.length);
  const squadCallsigns = Array.from({ length: nameCount }, (_, i) => {
    let guid;
    if (i < F.squadBase.length) guid = F.squadBase[i];
    else if (i === 4 && F.squadFifth) guid = F.squadFifth;
    else guid = `{${mintGuid()}}`;
    return [guid, gname(groups[i], i)];
  });
  const squadNamesBlock = squadCallsigns
    .map(([guid, cs]) => `     SCR_CallsignInfo "${guid}" {\n      m_sCallsign "${cs}"\n     }`)
    .join("\n");
  // Optional slot roster (toolkit TS_SlotRoster, pak-gated since 2026-10-22):
  // g.slots = [{name, loadout?, leader?, team?}] → m_aTS_Slots on the preset, one
  // TS_SlotDef per seat (fresh nested-object GUIDs like TS_LoadoutConfig
  // entries). team = "red"|"blue"|"green"|"yellow" → m_eTeam (TS_ESlotTeam, the
  // seat's accent colour; absent/none = NONE = white, omitted). Absent/empty
  // slots = vanilla group, byte-identical output.
  const SLOT_TEAMS = new Set(["RED", "BLUE", "GREEN", "YELLOW"]);
  const groupPresets = groups
    .map((g) => {
      const size = Math.max(1, Math.min(MAX_SLOTS, Math.floor(+g.size) || 9));
      const slots = (Array.isArray(g.slots) ? g.slots : []).slice(0, MAX_SLOTS);
      const slotBlock = slots.length
        ? `\n     m_aTS_Slots {\n${slots
            .map((s) => {
              const name = String(s?.name ?? "").trim().replace(/"/g, "'") || "Rifleman";
              let body = `       m_sName "${name}"`;
              if (s?.loadout) body += `\n       m_sLoadoutPrefab "${editedKitRef(s.loadout)}"`;
              if (s?.leader) body += `\n       m_bLeader 1`;
              const team = String(s?.team ?? "").trim().toUpperCase();
              if (SLOT_TEAMS.has(team)) body += `\n       m_eTeam ${team}`;
              return `      TS_SlotDef "{${mintGuid()}}" {\n${body}\n      }`;
            })
            .join("\n")}\n     }`
        : "";
      return `    SCR_GroupPreset "{${mintGuid()}}" {\n     m_iGroupSize ${size}${slotBlock}\n    }`;
    })
    .join("\n");

  // Faction friendliness (m_aFriendlyFactionsIds) is SYMMETRIC and one-sided
  // declarations suffice (SCR_Faction.c: "for init it is only required for one
  // faction") — a declared friendship between the mission's two sides would
  // make them refuse to fight (UK↔US, RHS_AFRF↔USSR/MEI). When either side's
  // registry def declares the other side friendly (`friendlyWith`, in-game
  // keys; aliases resolve to their base key), that member's override clears
  // the list so the pair is hostile in THIS mission.
  const sideKeys = [effKey(mission.playableFaction), effKey(mission.enemyFaction)];
  function clearedFriendsBlock(key) {
    const idx = sideKeys.indexOf(key);
    if (idx === -1) return "";
    const other = sideKeys[1 - idx];
    if (!FACTIONS[key].friendlyWith?.includes(other)) return "";
    return `\n   m_aFriendlyFactionsIds {\n   }`;
  }

  function factionEntry(key) {
    const f = FACTIONS[key];
    // entryGuid = override an EXISTING FactionManager_Editor member (vanilla
    // factions, and mod factions when the mod overrides that prefab — RHS
    // does). confRef = append a NEW member sourcing the mod's faction .conf
    // (CIV_ENTRY pattern) — only for mods that DON'T override the prefab;
    // appending a duplicate FactionKey kills playability at runtime. New
    // members set m_bIsPlayable 0 explicitly: their conf may inherit
    // playable=1 from a vanilla base faction.
    const head = f.confRef
      ? `  SCR_Faction "{${mintGuid()}}" : "${f.confRef}" {`
      : `  SCR_Faction "${f.entryGuid}" {`;
    // m_bIsAssignedRandomly defaults to 1 — turn it OFF on every faction so
    // squads take callsigns in order (1'1, 1'2, ...) instead of at random.
    if (key !== effKey(mission.playableFaction))
      return `${head}${f.confRef ? "\n   m_bIsPlayable 0" : ""}${clearedFriendsBlock(key)}
   m_CallsignInfo SCR_FactionCallsignInfo "${f.callsignGuid}" {
    m_bIsAssignedRandomly 0
   }
  }`;
    return `${head}
   m_bIsPlayable 1${clearedFriendsBlock(key)}
   m_CallsignInfo SCR_FactionCallsignInfo "${f.callsignGuid}" {
    m_bIsAssignedRandomly 0
    m_aSquadNames {
${squadNamesBlock}
    }
    m_sCallsignGroupFormat "%3"
   }
   m_aPredefinedGroups {
${groupPresets}
   }
  }`;
  }

  const base = (Array.isArray(mission.spawn.pos) ? mission.spawn.pos : mission.spawn.pos.split(" ").map(Number));
  const mgr = (dx, dy, dz) => `${+(base[0] + dx).toFixed(3)} ${+(base[1] + dy).toFixed(3)} ${+(base[2] + dz).toFixed(3)}`;

  // Terrains whose bare world lacks an SCR_MapEntity (Merak) get one emitted
  // here, mirroring the map addon's own GM-world setup — the deploy menu
  // hard-requires it ("Map entity is missing in the world!" VME).
  const mapEntityBlock = TERRAIN.mapEntity
    ? `SCR_MapEntity MapEntity : "{731564B66F91B107}Prefabs/World/Game/MapEntity.et" {
 coords ${mgr(-20, 0, -21)}
 "Map Geometry Data" "${TERRAIN.mapEntity.topo}"
 "Satellite background image" "${TERRAIN.mapEntity.satellite}"
}
`
    : "";

  const defaultLayer = `${mapEntityBlock}${TERRAIN.parentHasAIWorld ? "" : `SCR_AIWorld SCR_AIWorld : "{E0A05C76552E7F58}Prefabs/AI/SCR_AIWorld.et" {
 components {
${navBlocks}
 }
 coords ${mgr(-20, 0, -20)}
}
`}${TERRAIN.parentHasPerceptionManager ? "" : `PerceptionManager PerceptionManager : "{028DAEAD63E056BE}Prefabs/World/Game/PerceptionManager.et" {
 coords ${mgr(-20, 0, -18)}
}
`}SCR_FactionManager FactionManager_Editor : "{4A188E44289B9A50}Prefabs/MP/Managers/Factions/FactionManager_Editor.et" {
 coords ${mgr(-19, 0, -17)}
 Factions {
${["US", "USSR", "FIA", ...modFactionKeys].map(factionEntry).join("\n")}
  SCR_Faction "${K.CIV_ENTRY}" {
  }
 }
}
${TERRAIN.parentHasRadioManager ? "" : `RadioManagerEntity RadioManager : "{B8E09FAB91C4ECCD}Prefabs/Systems/Radio/RadioManager.et" {
 coords ${mgr(-20, 0, -19)}
}
`}SCR_BaseGameMode GameModeSF : "{ECEEDB2D3737204B}Prefabs/Systems/ScenarioFramework/GameModeSF.et" {
 components {
  SCR_RespawnSystemComponent "{56B2B4793051E7C9}" {
   m_SpawnLogic SCR_MenuSpawnLogic "{5D36888CC966608A}" {
   }
  }${timeAndDateBlock(mission.time)}${fireSupportBlock(mission.arty)}${aiArtilleryBlock(mission.aiArty)}${loadoutLockBlock(mission.groups)}${preGameBlock(mission.preGame, lobbyKits)}
 }
 coords ${mgr(-20, 0, -21)}
}
ScriptedChatEntity ScriptedChatEntity : "{F69BC912AC8236F9}Prefabs/MP/ScriptedChatEntity.et" {
 coords ${mgr(-20, 0, -16)}
}
SCR_LoadoutManager : "{AA4E7419A1FF65B0}Prefabs/MP/Managers/Loadouts/LoadoutManager_Base.et" {
 coords ${mgr(-19, 0, -15)}
 m_aPlayerLoadouts {
  TS_PlayerArsenalLoadout "${K.LM_ARSENAL_LOADOUT}" {
   m_sLoadoutResource "${RIFLEMAN}"
   m_sAffiliatedFaction "${effKey(mission.playableFaction)}"
  }
  SCR_FactionPlayerLoadout "${K.LM_RIFLEMAN_LOADOUT}" {
   m_sLoadoutResource "${RIFLEMAN}"
   m_sAffiliatedFaction "${effKey(mission.playableFaction)}"
  }
 }
}
`;

  // --- Spawn.layer ---
  // Two input shapes:
  //  - POSITIONED (web since 2026-08-18, detected by spawn.crates being an
  //    array): per-element absolute world coords + compass rotation
  //    { pos, farp, farpPos, farpRotation, spawnPoint, crates: [{pos,rotation}],
  //    vehicles: [{type,pos,rotation}] }. Every element (FARP included)
  //    samples its own terrain Y.
  //  - LEGACY (CLI spikes): { pos, yaw, farp, vehicles: [{type}] } — positions
  //    come from the shared bundle layout engine (layout.mjs) and the whole
  //    bundle rotates around the spawn origin by spawn.yaw. Output is
  //    byte-identical to the pre-free-placement generator.
  // With no options.sampleY (heightmap), Ys fall back to the origin's Y.
  const originY = base[1];
  const sampleYFn = options.sampleY;
  const yAt = (wx, wz) => {
    if (!sampleYFn) return originY;
    const y = sampleYFn(wx, wz);
    return Number.isFinite(y) ? y : originY;
  };

  // Terrain tilt, shared by positioned spawn elements and props (the sign
  // convention was ground-truthed in the props section — see the comment
  // there): pitch = +atan(slope along local +Z), roll = −atan(slope along
  // local +X), lever arms = footprint half-extents (min 2 m), clamped ±30°.
  // Slot-spawned objects inherit the slot's FULL orientation
  // (SCR_ScenarioFrameworkSlotBase.SpawnAsset copies the owner's world
  // transform through a MatrixToAngles round-trip), so slot pitch/roll
  // reaches the spawned crate/vehicle.
  const terrainTilt = (wx, wz, yawDeg, dR, dF) => {
    if (!sampleYFn) return [0, 0];
    const th = (yawDeg * Math.PI) / 180;
    const fwd = [Math.sin(th), Math.cos(th)];
    const right = [Math.cos(th), -Math.sin(th)];
    const at = (v, k) => {
      const y = sampleYFn(wx + v[0] * k, wz + v[1] * k);
      return Number.isFinite(y) ? y : null;
    };
    const f1 = at(fwd, dF), f0 = at(fwd, -dF), r1 = at(right, dR), r0 = at(right, -dR);
    if (f1 === null || f0 === null || r1 === null || r0 === null) return [0, 0];
    const clamp = (v) => Math.max(-30, Math.min(30, +v.toFixed(1)));
    return [clamp((Math.atan2(f1 - f0, 2 * dF) * 180) / Math.PI), clamp((-Math.atan2(r1 - r0, 2 * dR) * 180) / Math.PI)];
  };

  // m_bCanBeGarbageCollected 0 on every crate/vehicle slot (2026-08-20): the
  // engine garbage collector treats parked player vehicles as abandoned and
  // despawns them mid-mission; base equipment must live for the whole session
  // (same protection as the HVT/destroy objective slots).
  const slotBlockRel = (name, objectRef, dx, relY, dz, slotYaw, pitch = 0, roll = 0) => {
    const angles = pitch || slotYaw || roll ? `\n     angles ${pitch} ${slotYaw} ${roll}` : "";
    return `    GenericEntity ${name} : "${K.SLOT_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotBase "${K.CMP_SF_SLOT}" {
       m_sObjectToSpawn "${objectRef}"
       m_bCanBeGarbageCollected 0
      }
     }
     coords ${+dx.toFixed(3)} ${relY} ${+dz.toFixed(3)}${angles}
    }`;
  };

  let crateSlots;
  let vehicleSlots;
  let farpBlock;
  let spawnPointBlock;

  if (Array.isArray(mission.spawn.crates)) {
    // Positioned shape
    const sp = mission.spawn;
    const rot = (r) => +(((((r ?? 0) % 360) + 360) % 360).toFixed(1));
    // Crates/vehicles/FARP tilt to the terrain like props do; the spawn
    // point stays plumb (invisible marker).
    const slotAbs = (name, objectRef, pos, rotation, size, yLift = 0) => {
      const relY = +(yAt(pos[0], pos[1]) - originY + yLift).toFixed(3);
      const yaw = rot(rotation);
      const [pitch, roll] = terrainTilt(pos[0], pos[1], yaw, Math.max(2, size.w / 2), Math.max(2, size.len / 2));
      return slotBlockRel(name, objectRef, pos[0] - base[0], relY, pos[1] - base[2], yaw, pitch, roll);
    };
    if (!sp.crates.length) {
      // Min 1 crate — the loadout/arsenal systems live on the crate (UI enforces
      // this; reaching here means a hand-built input).
      throw new Error("spawn.crates must contain at least 1 crate");
    }
    crateSlots = sp.crates
      .map((c, i) => slotAbs(`SlotCrate${i + 1}`, `{${K.CRATE_GUID}}${K.CRATE_PATH}`, c.pos, c.rotation, ELEMENT_SIZES.crate))
      .join("\n");
    vehicleSlots = (sp.vehicles ?? [])
      .map((v, i) => {
        const ref = F.vehicles[v.type] ?? MOD_VEHICLES[v.type]?.ref;
        if (!ref) throw new Error(`No vehicle GUID for ${mission.playableFaction}/${v.type}`);
        // +20 cm so physics settles the vehicle down instead of it clipping
        // into a terrain undulation between tilt sample points
        return slotAbs(`SlotVehicle${i + 1}`, ref, v.pos, v.rotation, SLOT[vehicleSizeClass(v.type)], 0.2);
      })
      .join("\n");
    // The FARP composition is authored 90° CW of our map footprint — the
    // emitted yaw carries the offset (map UI stays as-is); the tilt frame
    // follows it, so the lever arms swap (local Z spans the map rect's w).
    const farpYaw = rot((sp.farpRotation ?? 0) + 90);
    const [farpPitch, farpRoll] = sp.farp
      ? terrainTilt(sp.farpPos[0], sp.farpPos[1], farpYaw, ELEMENT_SIZES.farp.len / 2, ELEMENT_SIZES.farp.w / 2)
      : [0, 0];
    const farpAngles = farpPitch || farpYaw || farpRoll ? ` angles ${farpPitch} ${farpYaw} ${farpRoll}\n` : "";
    farpBlock = sp.farp
      ? `GenericEntity : "${K.FARP_COMP}" {\n coords ${+sp.farpPos[0].toFixed(3)} ${+yAt(sp.farpPos[0], sp.farpPos[1]).toFixed(3)} ${+sp.farpPos[1].toFixed(3)}\n${farpAngles}}\n`
      : "";
    // Spawn points are move-only by design — no angles, ever. Deny-only
    // per-squad filtering (toolkit TS_SpawnPointGroupFilter, modded
    // SCR_SpawnPoint): each point may carry m_aTS_DeniedGroupNames as an
    // ENTITY-LEVEL property (script-injected attribute — no component, no
    // GUIDs). The runtime matches the squad CALLSIGN exactly and
    // case-sensitively, which is gname()'s output (generated missions never
    // emit m_sGroupName) — so denied names MUST be resolved here from squad
    // indices, never web-side. Empty arrays are OMITTED (both-empty = open to
    // everyone incl. in-game custom groups), so a single all-allowed point is
    // byte-identical to the classic output. Multiple points use the $grp
    // form: first body anonymous, later bodies named SpawnPoint2..N
    // (serialization ground truth: Posredniki_war Spawn.layer).
    const spPts = Array.isArray(sp.spawnPoints) && sp.spawnPoints.length
      ? sp.spawnPoints
      : [{ pos: sp.spawnPoint, denied: [] }];
    const deniedNames = (p) => {
      const idx = [...new Set((p.denied ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < groups.length))];
      const allowedNames = new Set(groups.map((g, i) => (idx.includes(i) ? null : gname(g, i))).filter(Boolean));
      // Duplicate squad names: denying the shared name would also strand the
      // same-named ALLOWED squad — fail OPEN (omit the name).
      return [...new Set(idx.map((i) => gname(groups[i], i)))].filter((n) => !allowedNames.has(n));
    };
    const spCoords = (p) => `coords ${+p.pos[0].toFixed(3)} ${+yAt(p.pos[0], p.pos[1]).toFixed(3)} ${+p.pos[1].toFixed(3)}`;
    const deniedBlock = (names, pad) =>
      names.length
        ? `\n${pad}m_aTS_DeniedGroupNames {\n${names.map((n) => `${pad} "${n}"`).join("\n")}\n${pad}}`
        : "";
    spawnPointBlock =
      spPts.length === 1
        ? `SCR_SpawnPoint : "${F.spawnPoint}" {\n ${spCoords(spPts[0])}${deniedBlock(deniedNames(spPts[0]), " ")}\n}`
        : `$grp SCR_SpawnPoint : "${F.spawnPoint}" {\n` +
          spPts
            .map((p, i) => ` ${i === 0 ? "" : `SpawnPoint${i + 1} `}{\n  ${spCoords(p)}${deniedBlock(deniedNames(p), "  ")}\n }`)
            .join("\n") +
          `\n}`;
  } else {
    // Legacy shape
    const bundleYaw = +((mission.spawn.yaw ?? 0) % 360).toFixed(1);
    const layout = layoutSpawnBundle(mission.spawn);
    const localToWorld = (lx, lz) => {
      const [dx, dz] = rotateLocal(lx, lz, bundleYaw);
      return [base[0] + dx, base[2] + dz, dx, dz];
    };
    const slotBlock = (name, objectRef, item) => {
      const [wx, wz, dx, dz] = localToWorld(item.x, item.z);
      const relY = +(yAt(wx, wz) - originY).toFixed(3);
      const slotYaw = +(((bundleYaw + (item.yaw ?? 0)) % 360).toFixed(1));
      return slotBlockRel(name, objectRef, dx, relY, dz, slotYaw);
    };
    const crateItem = layout.items.find((it) => it.kind === "crate");
    const spawnPointItem = layout.items.find((it) => it.kind === "spawnPoint");
    crateSlots = slotBlock("SlotCrate", `{${K.CRATE_GUID}}${K.CRATE_PATH}`, crateItem);
    vehicleSlots = layout.items
      .filter((it) => it.kind === "vehicle")
      .map((it, i) => {
        const ref = F.vehicles[it.type] ?? MOD_VEHICLES[it.type]?.ref;
        if (!ref) throw new Error(`No vehicle GUID for ${mission.playableFaction}/${it.type}`);
        return slotBlock(`SlotVehicle${i + 1}`, ref, it);
      })
      .join("\n");
    farpBlock = mission.spawn.farp
      ? `GenericEntity : "${K.FARP_COMP}" {\n coords ${+base[0].toFixed(3)} ${+originY.toFixed(3)} ${+base[2].toFixed(3)}\n angles 0 ${bundleYaw} 0\n}\n`
      : "";
    const [spX, spZ] = localToWorld(spawnPointItem.x, spawnPointItem.z);
    spawnPointBlock = `SCR_SpawnPoint : "${F.spawnPoint}" {
 coords ${+spX.toFixed(3)} ${+yAt(spX, spZ).toFixed(3)} ${+spZ.toFixed(3)}
}`;
  }

  const spawnLayer = `${spawnPointBlock}
GenericEntity AreaSpawn : "${K.AREA_PREFAB}" {
 coords ${+base[0].toFixed(3)} ${+originY.toFixed(3)} ${+base[2].toFixed(3)}
 {
  GenericEntity LayerCrates : "${K.LAYER_PREFAB}" {
   coords 0 0 0
   {
${crateSlots}
   }
  }
  GenericEntity LayerVehicles : "${K.LAYER_PREFAB}" {
   coords 0 0 0
   {
${vehicleSlots}
   }
  }
 }
}
${farpBlock}`;

  // --- AO.layer ---
  // Pools are resolved from the module definition + enemy group set:
  // infantry modules get size-filtered group pools, vehicle modules get the
  // enemy faction's patrol vehicles.
  // QRF plugin attrs (serialization ground truth: Operation Choripan AO.layer):
  // trigger radius = the zone radius (players entering the zone fire the QRF),
  // anchor group pairs the plugin with ITS zone+module anchors, and the
  // spawn-distance window is deliberately liberal (200-5000 m, plugin defaults
  // are 150-800) — the builder shows the origin→zone line, so placement
  // distance is the mission maker's call. m_fAnchorSearchRadius must cover the
  // window (default 1500 would silently drop far origins at Init).
  const qrfAnchorGroup = (zoneName, kind) =>
    `${zoneName}_${kind === "qrf-foot" ? "Foot" : "Mounted"}`;
  const moduleKind = (p) => ZONE_MODULES.find((d) => d.type === p.type)?.kind;
  const isQrfModule = (p) => {
    const k = moduleKind(p);
    return k === "qrf-foot" || k === "qrf-vehicle";
  };

  function pluginBlock(p, zone, zoneName) {
    const def = ZONE_MODULES.find((d) => d.type === p.type);
    if (!def) throw new Error(`Unknown zone module type: ${p.type}`);
    const enemySets = mission.enemyGroupSets ?? mission.enemyGroupSet;
    const qrfAttrs = {};
    if (isQrfModule(p)) {
      qrfAttrs.m_fTriggerRadius = zone.radius;
      qrfAttrs.m_sAnchorGroup = `"${qrfAnchorGroup(zoneName, def.kind)}"`;
      qrfAttrs.m_fMinSpawnDistance = 200;
      qrfAttrs.m_fMaxSpawnDistance = 5000;
      qrfAttrs.m_fAnchorSearchRadius = 5000;
      // One wave spreads across all placed origins (groups round-robin);
      // default 1 would stack every group/vehicle on the single farthest one.
      if ((p.origins?.length ?? 0) > 1) qrfAttrs.m_iAnchorsPerWave = p.origins.length;
    }
    let pools; // [attrName, refs][]
    if (def.kind === "infantry" || def.kind === "qrf-foot") {
      // Per-zone size-class selection (Foot Patrols weight slider); the module
      // definition's sizes are the default when the mission doesn't specify
      // (QRF Foot always uses its definition sizes — large groups).
      pools = [[def.pool, resolveGroupPool(mission.enemyFaction, enemySets, p.sizes ?? def.sizes)]];
    } else if (def.kind === "fortification") {
      // Composition pools are baked per enemy faction; the AI pool is the
      // sentry team of each SELECTED enemy group set. Tuning attrs (roadside
      // offset 15 / min road width 4 / min spacing 50 / single side) equal
      // the plugin's class defaults and are omitted (Enfusion omits defaults;
      // see Operation Last Light AO.layer for the reference serialization).
      pools = [
        ["m_aRoadFortifications", ENEMY.fortifications.road],
        ["m_aRoadsideFortifications", ENEMY.fortifications.roadside],
        ["m_aAIGroupPool", resolveSentryPool(mission.enemyFaction, enemySets)],
      ];
    } else {
      // Per-zone vehicle selection (keys into the enemy faction's vehicle dict);
      // falls back to all patrol candidates if the mission doesn't specify.
      const keys = p.vehicles?.length ? p.vehicles : ENEMY.patrolVehicleKeys;
      const refs = keys.map((k) => {
        const ref = ENEMY.vehicles[k] ?? MOD_VEHICLES[k]?.ref;
        if (!ref) throw new Error(`Unknown patrol vehicle ${mission.enemyFaction}/${k}`);
        return ref;
      });
      pools = [[def.pool, refs]];
      // Without a crew pool the plugin uses each vehicle prefab's DEFAULT
      // occupants — wrong faction whenever a faction borrows another's
      // vehicles (MEI in USSR armor spawned USSR crews; RHS_AFRF in a vanilla
      // UAZ spawned vanilla USSR crews). Every faction must define patrolCrew
      // (concrete characters only) so the pool is ALWAYS emitted.
      if (!ENEMY.patrolCrew?.length)
        throw new Error(`Faction ${mission.enemyFaction} has no patrolCrew — vehicle modules would spawn prefab-default (wrong-faction) crews`);
      pools.push(["m_aCrewPrefabPool", ENEMY.patrolCrew]);
    }
    for (const [, refs] of pools) {
      if (!refs?.length) throw new Error(`Empty pool for ${p.type} (${mission.enemyFaction})`);
    }
    let s = `      ${p.type} "{${mintGuid()}}" {\n`;
    for (const [k, v] of Object.entries({ ...(p.attrs ?? {}), ...qrfAttrs })) s += `       ${k} ${v}\n`;
    for (const [name, refs] of pools) {
      s += `       ${name} {\n`;
      for (const ref of refs) s += `        "${ref}"\n`;
      s += `       }\n`;
    }
    return s + `      }`;
  }

  const isSlotAIModule = (p) => ZONE_MODULES.find((d) => d.type === p.type)?.kind === "slotai";

  // --- Advanced AI placement (2026-09-21): manually placed AI inside a zone ---
  // zone.elements[] = { kind: "foot-patrol" | "mounted-patrol" | "defense-group" | "static",
  //   id?, pos: [x,y,z], group? (roster id | raw ref), vehicle? (vehicle key),
  //   role? (roster id | {refs} | raw ref), radius? — no facing is stored: the
  //   mounted vehicle + crew face the FIRST waypoint, statics turn to engage,
  //   waypoints?: [[x,y,z]…] (1–6) }.
  // Structure = the toolkit's Workbench template plugin output (ground truth
  // Operation NewOp AO.layer, AI_FootPatrol_414680 / AI_MountedPatrol_5485446 /
  // AI_Defense_2305738 / LayerStatic): one parent Layer per group, coords = the
  // spawn point (Area-relative); inside it an `A_Waypoints_<sfx>` Layer holding
  // SlotWaypoint entities (a Cycle at 0 0 0 — the engine's AIWaypointCycle only
  // re-inserts the collected patrol waypoints, the group never walks to the Cycle
  // itself — plus a Patrol waypoint at 0 0 0 = the spawn so the loop really
  // returns there, then the user's Patrol waypoints, each with the Column
  // formation setting) and a `B_SlotAI_<sfx>` whose m_WaypointSet names that
  // layer. Links are by ENTITY NAME → suffix `<zoneOrdinal>_<n>` keeps them
  // world-unique. Mounted: crew group SlotAI + the toolkit's
  // TS_ScenarioFrameworkPluginKeepAIAwake boarding the `B_Vehicle_<sfx>` Slot
  // (2026-12-21, pak-gated; was vanilla MoveAIIntoVehicle, which skipped crews
  // paused at AI MaxLOD and, emitted without m_bCheckSlots, never manned a gun
  // on a child turret entity — BRDM-2, BTR-70, M1025). Statics: one
  // `LayerStatic<N>` per zone, each SlotAI rooted by the toolkit's
  // TS_ScenarioFrameworkPluginDisableMovement (attrs written explicitly) and
  // GC-protected like the HVT (a lone character far from players).
  // The element layers are emitted as SIBLINGS after Layer<N>, so the module
  // layer stays byte-identical; the Area's dynamic despawn range widens to the
  // farthest element/waypoint (the whole Area subtree spawns as one unit,
  // measured from the Area origin — SCR_ScenarioFrameworkSystem.PrepareDynamicDespawn).
  // Variant picks (role twins, group twins) are seeded on the element id so a
  // regenerated mission keeps its kits.
  const pad = (n) => " ".repeat(n);
  const indentBlock = (text, n) => text.split("\n").map((l) => (l.length ? pad(n) + l : l)).join("\n");
  const entityBody = (ind, { components, coords, angles, children }) => {
    let s = "";
    if (components) s += `${pad(ind + 1)}components {\n${indentBlock(components, ind + 2)}\n${pad(ind + 1)}}\n`;
    s += `${pad(ind + 1)}coords ${coords}\n`;
    if (angles) s += `${pad(ind + 1)}angles ${angles}\n`;
    if (children?.length) s += `${pad(ind + 1)}{\n${children.join("\n")}\n${pad(ind + 1)}}\n`;
    return s;
  };
  const entity = (ind, name, prefab, body) => `${pad(ind)}GenericEntity ${name} : "${prefab}" {\n${entityBody(ind, body)}${pad(ind)}}`;
  const grp = (ind, prefab, bodies) =>
    `${pad(ind)}$grp GenericEntity : "${prefab}" {\n${bodies.map(({ name, ...b }) => `${pad(ind + 1)}${name} {\n${entityBody(ind + 1, b)}${pad(ind + 1)}}`).join("\n")}\n${pad(ind)}}`;
  const advPos = (p) => {
    if (!sampleYFn) return p;
    const y = sampleYFn(p[0], p[2]);
    return Number.isFinite(y) ? [p[0], +y.toFixed(3), p[2]] : p;
  };
  const relTo = (p, o) => posStr([p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
  const slotWaypointCmp = (waypointClass, inner) =>
    `SCR_ScenarioFrameworkSlotWaypoint "${K.CMP_SF_SLOTWAYPOINT}" {\n m_Waypoint ${waypointClass} "{${mintGuid()}}" {${inner ? `\n${indentBlock(inner, 2)}` : ""}\n }\n}`;
  const PATROL_SETTINGS = "m_aSettings {\n SCR_AIGroupFormationSetting \"{%G}\" {\n  m_eFormation Column\n }\n}";
  const patrolWaypointCmp = () => slotWaypointCmp("SCR_ScenarioFrameworkWaypointPatrol", PATROL_SETTINGS.replace("%G", mintGuid()));
  const slotAICmp = (objectRef, waypointLayer, extra = "") =>
    `SCR_ScenarioFrameworkSlotAI "${K.CMP_SF_SLOTAI}" {\n${extra ? `${indentBlock(extra, 1)}\n` : ""} m_sObjectToSpawn "${objectRef}"${
      waypointLayer ? `\n m_WaypointSet SCR_ScenarioFrameworkWaypointSet "{${mintGuid()}}" {\n  m_aLayerName {\n   "${waypointLayer}"\n  }\n }` : ""
    }\n}`;
  // A_Waypoints_<sfx>: Cycle at the spawn + a Patrol waypoint AT THE SPAWN +
  // one Patrol waypoint per user point (Column formation). The Cycle is only a
  // loop marker — the group never travels to it (playtest 2026-09-22: with a
  // single user waypoint the group walked there and stopped for good), so the
  // spawn itself is a real patrol waypoint (`_0`, outside the user's 6-cap) and
  // every loop returns to it: spawn → WP1 … WPn → spawn.
  const waypointsLayer = (sfx, spawn, waypoints) =>
    entity(4, `A_Waypoints_${sfx}`, K.LAYER_PREFAB, {
      coords: "0 0 0",
      children: [
        grp(6, K.SLOTWAYPOINT_PREFAB, [
          { name: `A_Cycle_${sfx}`, components: slotWaypointCmp("SCR_ScenarioFrameworkWaypointCycle", ""), coords: "0 0 0" },
          { name: `B_Patrol_${sfx}_0`, components: patrolWaypointCmp(), coords: "0 0 0" },
          ...waypoints.map((wp, k) => ({ name: `B_Patrol_${sfx}_${k + 1}`, components: patrolWaypointCmp(), coords: relTo(advPos(wp), spawn) })),
        ]),
      ],
    });
  const advancedZoneBlocks = (z, i, zPos) => {
    const elements = z.elements ?? [];
    if (!elements.length) return { blocks: "", maxDist: 0 };
    const sets = mission.enemyGroupSets ?? mission.enemyGroupSet;
    const dist = (p) => Math.hypot(p[0] - zPos[0], p[2] - zPos[2]);
    let maxDist = 0;
    let n = 0;
    const layers = [];
    const statics = [];
    elements.forEach((el, k) => {
      const seed = `${mission.name}:${el.id ?? `${i}:${el.kind}:${k}`}`;
      const spawn = advPos(el.pos);
      maxDist = Math.max(maxDist, dist(spawn), ...(el.waypoints ?? []).map(dist));
      if (el.kind === "static") {
        const ref = resolveAdvancedRole(mission.enemyFaction, el.role, seed);
        statics.push({
          name: `SlotAIStatic${i + 1}_${statics.length + 1}`,
          components: slotAICmp(ref, null, `m_aPlugins {\n TS_ScenarioFrameworkPluginDisableMovement "{${mintGuid()}}" {\n  m_bDisableMovement 1\n  m_bRestrictProne 1\n }\n}`) .replace("\n}", "\n m_bCanBeGarbageCollected 0\n}"),
          coords: relTo(spawn, zPos),
        });
        return;
      }
      n++;
      const sfx = `${i + 1}_${n}`;
      if (el.kind === "defense-group") {
        const ref = resolveAdvancedGroup(mission.enemyFaction, el.group, seed);
        const radius = Math.round(el.radius ?? 30);
        layers.push(
          entity(2, `AI_Defense_${sfx}`, K.LAYER_PREFAB, {
            coords: relTo(spawn, zPos),
            children: [
              entity(4, `A_Waypoints_${sfx}`, K.LAYER_PREFAB, {
                coords: "0 0 0",
                children: [
                  entity(6, `A_Defend_${sfx}`, K.SLOTWAYPOINT_PREFAB, {
                    components: slotWaypointCmp("SCR_ScenarioFrameworkWaypointDefend", `m_fCompletionRadius ${radius}\nm_fPriorityLevel 100`),
                    coords: "0 0 0",
                  }),
                ],
              }),
              entity(4, `B_SlotAI_${sfx}`, K.SLOTAI_PREFAB, { components: slotAICmp(ref, `A_Waypoints_${sfx}`), coords: "0 0 0" }),
            ],
          })
        );
        return;
      }
      const wps = el.waypoints ?? [];
      if (wps.length < 1 || wps.length > 6) throw new Error(`Zone ${i + 1} ${el.kind} ${el.id ?? k}: needs 1–6 waypoints, got ${wps.length}`);
      if (el.kind === "foot-patrol") {
        const ref = resolveAdvancedGroup(mission.enemyFaction, el.group, seed);
        layers.push(
          entity(2, `AI_FootPatrol_${sfx}`, K.LAYER_PREFAB, {
            coords: relTo(spawn, zPos),
            children: [waypointsLayer(sfx, spawn, wps), entity(4, `B_SlotAI_${sfx}`, K.SLOTAI_PREFAB, { components: slotAICmp(ref, `A_Waypoints_${sfx}`), coords: "0 0 0" })],
          })
        );
        return;
      }
      if (el.kind === "mounted-patrol") {
        const vehicleRef = ENEMY.vehicles[el.vehicle] ?? MOD_VEHICLES[el.vehicle]?.ref;
        if (!vehicleRef) throw new Error(`Unknown mounted-patrol vehicle ${mission.enemyFaction}/${el.vehicle}`);
        // Crew = the user's group (default: the first selected set's sentry team — driver + gunner)
        const crewRef = el.group ? resolveAdvancedGroup(mission.enemyFaction, el.group, seed) : resolveSentryPool(mission.enemyFaction, sets)[0];
        // Vehicle at the spawn point facing the first waypoint (compass yaw from
        // the spawn->WP1 bearing, user decision 2026-09-22); spawn-vehicle rule for
        // the terrain tilt over its footprint + 20 cm lift; crew 5 m to +X, same yaw.
        const wp1 = advPos(wps[0]);
        const yaw = +(((((Math.atan2(wp1[0] - spawn[0], wp1[2] - spawn[2]) * 180) / Math.PI) % 360) + 360) % 360).toFixed(1);
        const size = SLOT[vehicleSizeClass(el.vehicle)];
        const [pitch, roll] = terrainTilt(spawn[0], spawn[2], yaw, Math.max(2, size.w / 2), Math.max(2, size.len / 2));
        const crewY = sampleYFn ? +(advPos([spawn[0] + 5, 0, spawn[2]])[1] - spawn[1]).toFixed(3) : 0;
        // The plugin keeps the crew out of AI MaxLOD (the zone spawns at its despawn
        // range, hundreds of metres from players) and seats it driver → gunners →
        // cargo, child turret seats included, before the SlotAI's actions run.
        const moveIn = `m_aPlugins {\n TS_ScenarioFrameworkPluginKeepAIAwake "{${mintGuid()}}" {\n  m_sBoardVehicleSlot "B_Vehicle_${sfx}"\n }\n}`;
        layers.push(
          entity(2, `AI_MountedPatrol_${sfx}`, K.LAYER_PREFAB, {
            coords: relTo(spawn, zPos),
            children: [
              waypointsLayer(sfx, spawn, wps),
              entity(4, `C_SlotAI_${sfx}`, K.SLOTAI_PREFAB, { components: slotAICmp(crewRef, `A_Waypoints_${sfx}`, moveIn), coords: `5 ${crewY} 0`, angles: yaw ? `0 ${yaw} 0` : undefined }),
              entity(4, `B_Vehicle_${sfx}`, K.SLOT_PREFAB, {
                components: `SCR_ScenarioFrameworkSlotBase "${K.CMP_SF_SLOT}" {\n m_sObjectToSpawn "${vehicleRef}"\n}`,
                coords: "0 0.2 0",
                angles: pitch || yaw || roll ? `${pitch} ${yaw} ${roll}` : undefined,
              }),
            ],
          })
        );
        return;
      }
      throw new Error(`Zone ${i + 1}: unknown advanced element kind ${el.kind}`);
    });
    if (statics.length) layers.push(entity(2, `LayerStatic${i + 1}`, K.LAYER_PREFAB, { coords: "0 0 0", children: [grp(4, K.SLOTAI_PREFAB, statics)] }));
    return { blocks: layers.length ? "\n" + layers.join("\n") : "", maxDist };
  };

  const aoLayer = mission.zones
    .map((z, i) => {
      const zoneName = zoneNames[i];
      // QRF modules without a single placed origin can never fire (the plugin
      // disarms at Init when its anchor group is empty) — skip them entirely.
      const pluginMods = z.plugins.filter(
        (p) => !isSlotAIModule(p) && !(isQrfModule(p) && !(p.origins?.length))
      );
      const plugins = pluginMods.map((p) => pluginBlock(p, z, zoneName)).join("\n");
      const pluginsBlock = pluginMods.length ? `\n     m_aPlugins {\n${plugins}\n     }` : "";
      // Defense Group: a vanilla SlotAI child of the Layer spawning the
      // largest selected enemy squad in place — the slot's default defend
      // waypoint (30 m radius) keeps it holding the zone center.
      const defenseBlock = z.plugins.some(isSlotAIModule)
        ? `
   {
    GenericEntity SlotAI${i + 1} : "${K.SLOTAI_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotAI "${K.CMP_SF_SLOTAI}" {
       m_sObjectToSpawn "${resolveDefenseGroup(mission.enemyFaction, mission.enemyGroupSets ?? mission.enemyGroupSet)}"
      }
     }
     coords 0 0 0
    }
   }`
        : "";
      // Advanced elements (siblings after Layer<N>); the despawn range covers
      // the farthest one so nothing pops in next to a player (radius + 600
      // when there are none — byte-identical to the pre-feature output).
      const zPos = typeof z.pos === "string" ? z.pos.trim().split(/\s+/).map(Number) : z.pos;
      const adv = advancedZoneBlocks(z, i, zPos);
      return `GenericEntity ${zoneName} : "${K.AREA_PREFAB}" {
 components {
  SCR_ScenarioFrameworkArea "${K.CMP_SF_AREA}" {
   m_fAreaRadius ${z.radius}
   m_bDynamicDespawn 1
   m_iDynamicDespawnRange ${Math.round(Math.max(z.radius, adv.maxDist) + 600)}
  }
 }
 coords ${posStr(z.pos)}
 {
  GenericEntity Layer${i + 1} : "${K.LAYER_PREFAB}" {
   components {
    SCR_ScenarioFrameworkLayerBase "${K.CMP_SF_LAYER}" {${pluginsBlock}
    }
   }
   coords 0 0 0${defenseBlock}
  }${adv.blocks}
 }
}
`;
    })
    .join("");

  // --- Props.layer + prop-defense areas ---
  // Props are plain world entities (FARP-style placement): the E_/base
  // prefab at the sampled position with a compass-bearing yaw (prefabs face
  // local +Z, so yaw 0 = north). A defended prop adds a distinctly-named
  // Area/Layer/SlotAI trio appended to AO.layer — dynamic despawn ON with
  // the range left at the class default (750), no area radius; the SlotAI's
  // default 30 m defend waypoint keeps the group holding the prop.
  //
  // Terrain tilt: with a heightmap sampler available (web export), props get
  // full `angles <pitch> <yaw> <roll>` so they hug slopes instead of
  // floating at the front and sinking at the back. Sign convention was
  // ground-truthed against terrain-snapped entities in extracted community
  // worlds (Ruha GravelPile roll −4.5° vs slope-predicted −5.4°, Takistan
  // cargo containers, Kunar GravelPile — 2026-08-04): pitch = +atan(slope
  // along local +Z) (nose up when ground rises ahead), roll = −atan(slope
  // along local +X) (right side dips on a right-rising slope). Lever arms =
  // footprint half-extents (min 2 m) so the fitted plane matches what the
  // prop spans; clamped ±30° (steeper reads as a placement error and the
  // panel's uneven-ground warning already fired). Minefield effect modules
  // stay flat — they're logical areas, the spawned mines snap individually.
  const props = mission.props ?? [];
  // With a sampler, prop Y comes from the heightmap regardless of the input
  // pos (a no-op for web exports, which sampled the same heightmap already —
  // but it corrects hand-written CLI fixture Ys, which put spike props
  // meters underground, playtest-caught 2026-08-04).
  const propPos = (p) => {
    if (!sampleYFn) return p.pos;
    const y = sampleYFn(p.pos[0], p.pos[2]);
    return Number.isFinite(y) ? [p.pos[0], +y.toFixed(3), p.pos[2]] : p.pos;
  };
  const propTilt = (p, yaw) => {
    const entry = PROPS.find((e) => e.ref === p.ref);
    // minefields = logical areas; tilt: false = vertical structures
    // (antenna masts) that are built plumb regardless of ground slope
    if (!entry || entry.cat === "minefield" || entry.tilt === false) return [0, 0];
    const fp = entry.fp ?? {};
    // shared math lives in terrainTilt (spawn section)
    return terrainTilt(p.pos[0], p.pos[2], yaw, Math.max(2, (fp.d ?? fp.w ?? 0) / 2), Math.max(2, (fp.d ?? fp.len ?? 0) / 2));
  };
  // Fortification-category props go through the Scenario Framework
  // (AreaProps > LayerProps > SlotProp<N>) so SCR_ScenarioFrameworkSlotBase
  // .SpawnAsset requests a navmesh rebuild for them — a directly placed
  // obstacle is invisible to the pre-baked navmesh and AI walk straight
  // into its barbed wire (2026-09-07, navmesh-and-object-placement.md). The
  // slot copies its FULL world transform (position + pitch/yaw/roll, no
  // terrain snap), so the sampled Y and tilt reach the spawned composition
  // unchanged; same Y/angles as the direct form, just Area-relative. One
  // shared Area with dynamic despawn OFF: static state (destruction)
  // persists and the navmesh rebuilds once at init; defense groups keep
  // their own despawning AreaPropDef trios. Every other category stays a
  // plain world entity — minefields are logical areas, wrecks/cargo/base
  // props are decoration, and the 6 base-prefab wrecks chain to Props_Base
  // with NO RplComponent (slot-spawned they'd exist on the server only:
  // client-invisible collision). N = prop ordinal in both forms so
  // SlotAIPropDef<N> keeps correlating.
  //
  // Minefield EFFECT MODULES (not the minefield sign) get their OWN
  // AreaMinefield<N> > LayerMinefield<N> > SlotMinefield<N> with dynamic
  // despawn at MINEFIELD_DESPAWN_RANGE (user decision 2026-12-03, HOG Assault):
  // a directly placed module lays its mines at mission start
  // (SCR_EffectsModuleComponent.EOnInit, server, m_bExecuteOnInit 1) and
  // enemy AI patrolling through the fields blew themselves up long before
  // players arrived. Slot-spawned, the module only exists while a player is
  // within range; the mines are hierarchy children of the module, so the
  // slot's DeleteEntityAndChildren despawn removes them too. Trade-off: a
  // cleared field comes back full (new random positions) after every player
  // has left the range and returns. The module prefab carries a Runtime
  // RplComponent, so slot spawning replicates. Flat like the direct form.
  const isMinefieldModule = (p) => {
    const entry = PROPS.find((e) => e.ref === p.ref);
    return entry?.cat === "minefield" && /\/EffectsModules\/Mine\//.test(p.ref);
  };
  const isSlotProp = (p) => PROPS.find((e) => e.ref === p.ref)?.cat === "fortification";
  const propEntries = props.map((p, i) => {
    const yaw = +((p.rotation ?? 0) % 360).toFixed(1);
    const [pitch, roll] = propTilt(p, yaw);
    return { p, i, pos: propPos(p), yaw, pitch, roll };
  });
  const minefieldBlock = propEntries
    .filter((e) => isMinefieldModule(e.p))
    .map(({ p, i, pos, yaw }) => {
      const n = i + 1;
      const angles = yaw ? `\n     angles 0 ${yaw} 0` : "";
      return `GenericEntity AreaMinefield${n} : "${K.AREA_PREFAB}" {
 components {
  SCR_ScenarioFrameworkArea "${K.CMP_SF_AREA}" {
   m_bDynamicDespawn 1
   m_iDynamicDespawnRange ${MINEFIELD_DESPAWN_RANGE}
  }
 }
 coords ${posStr(pos)}
 {
  GenericEntity LayerMinefield${n} : "${K.LAYER_PREFAB}" {
   coords 0 0 0
   {
    GenericEntity SlotMinefield${n} : "${K.SLOT_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotBase "${K.CMP_SF_SLOT}" {
       m_sObjectToSpawn "${p.ref}"
      }
     }
     coords 0 0 0${angles}
    }
   }
  }
 }
}
`;
    })
    .join("");
  const directPropsBlock = propEntries
    .filter((e) => !isSlotProp(e.p) && !isMinefieldModule(e.p))
    .map(({ p, i, pos, yaw, pitch, roll }) => {
      const angles = pitch || yaw || roll ? `\n angles ${pitch} ${yaw} ${roll}` : "";
      return `GenericEntity Prop${i + 1} : "${p.ref}" {\n coords ${posStr(pos)}${angles}\n}\n`;
    })
    .join("");
  const slotProps = propEntries.filter((e) => isSlotProp(e.p));
  let slotPropsBlock = "";
  if (slotProps.length) {
    const avg = (k) => slotProps.reduce((s, e) => s + e.pos[k], 0) / slotProps.length;
    const areaOrigin = [+avg(0).toFixed(3), +avg(1).toFixed(3), +avg(2).toFixed(3)];
    const slots = slotProps
      .map(({ p, i, pos, yaw, pitch, roll }) => {
        const rel = posStr([pos[0] - areaOrigin[0], pos[1] - areaOrigin[1], pos[2] - areaOrigin[2]]);
        const angles = pitch || yaw || roll ? `\n     angles ${pitch} ${yaw} ${roll}` : "";
        return `    GenericEntity SlotProp${i + 1} : "${K.SLOT_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotBase "${K.CMP_SF_SLOT}" {
       m_sObjectToSpawn "${p.ref}"
       m_bCanBeGarbageCollected 0
      }
     }
     coords ${rel}${angles}
    }`;
      })
      .join("\n");
    // No component block on the Area/Layer = pure prefab defaults (dynamic
    // despawn off) — the AreaMarkers precedent.
    slotPropsBlock = `GenericEntity AreaProps : "${K.AREA_PREFAB}" {
 coords ${posStr(areaOrigin)}
 {
  GenericEntity LayerProps : "${K.LAYER_PREFAB}" {
   coords 0 0 0
   {
${slots}
   }
  }
 }
}
`;
  }
  const propsLayer = slotPropsBlock + minefieldBlock + directPropsBlock;
  const propDefenseBlocks = props
    .map((p, i) => {
      if (!p.defense) return "";
      const entry = PROPS.find((e) => e.ref === p.ref);
      const cat = entry && PROP_CATEGORIES.find((c) => c.key === entry.cat);
      if (!cat?.defense) throw new Error(`Prop ${i + 1} (${p.ref}) is not in a defense-capable category`);
      const group = resolvePropDefenseGroup(mission.enemyFaction, mission.enemyGroupSets ?? mission.enemyGroupSet, p.defense.sizes, i);
      // Spawn the group 5 m BEHIND the prop's rear footprint edge (local −Z,
      // rotated with the yaw) — spawning at the prop center tangled AI in
      // the fortification's own barbed wire (playtest-caught 2026-08-04).
      // The slot's default defend waypoint (30 m) still covers the prop, so
      // the group walks up and mans it naturally. Y is terrain-sampled at
      // the offset point (slot coords are Area-relative).
      const fp = entry.fp ?? {};
      const rearLocal = [
        fp.d ? 0 : (fp.offX ?? 0),
        (fp.d ? -fp.d / 2 : (fp.offZ ?? 0) - (fp.len ?? 0) / 2) - 5,
      ];
      const [sdx, sdz] = rotateLocal(rearLocal[0], rearLocal[1], +((p.rotation ?? 0) % 360));
      const pPos = propPos(p);
      let sdy = 0;
      if (sampleYFn) {
        const sy = sampleYFn(pPos[0] + sdx, pPos[2] + sdz);
        if (Number.isFinite(sy)) sdy = sy - pPos[1];
      }
      const slotCoords = posStr([sdx, sdy, sdz]);
      return `GenericEntity AreaPropDef${i + 1} : "${K.AREA_PREFAB}" {
 components {
  SCR_ScenarioFrameworkArea "${K.CMP_SF_AREA}" {
   m_bDynamicDespawn 1
  }
 }
 coords ${posStr(pPos)}
 {
  GenericEntity LayerPropDef${i + 1} : "${K.LAYER_PREFAB}" {
   components {
    SCR_ScenarioFrameworkLayerBase "${K.CMP_SF_LAYER}" {
    }
   }
   coords 0 0 0
   {
    GenericEntity SlotAIPropDef${i + 1} : "${K.SLOTAI_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotAI "${K.CMP_SF_SLOTAI}" {
       m_sObjectToSpawn "${group}"
      }
     }
     coords ${slotCoords}
    }
   }
  }
 }
}
`;
    })
    .join("");

  // Stop Artillery triggers: Area > Layer > SlotPlayerTrigger trios appended
  // to AO.layer (AreaPropDef precedent). Emitted only when enemy artillery is
  // on - TS_ScenarioFrameworkActionStopArtillery logs a WARNING when no
  // enabled TS_AiArtilleryComponent exists. No dynamic despawn: the trigger
  // is mission-critical and must live from session start (AreaObjectives
  // rule). m_fAreaRadius is always written (the plugin default 5 sits below
  // the UI minimum); the plugin's default PLAYER presence is kept. The action
  // GUID is a new array member -> per-run mintGuid() like every other member.
  const artyStopBlocks = (mission.aiArty?.stopTriggers ?? [])
    .map((st, i) => `GenericEntity AreaArtyStop${i + 1} : "${K.AREA_PREFAB}" {
 components {
  SCR_ScenarioFrameworkArea "${K.CMP_SF_AREA}" {
  }
 }
 coords ${posStr(st.pos)}
 {
  GenericEntity LayerArtyStop${i + 1} : "${K.LAYER_PREFAB}" {
   components {
    SCR_ScenarioFrameworkLayerBase "${K.CMP_SF_LAYER}" {
    }
   }
   coords 0 0 0
   {
    GenericEntity SlotArtyStop${i + 1} : "${K.SLOT_PLAYERTRIGGER_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotTrigger "${K.CMP_SLOT_TRIGGER}" {
       m_aPlugins {
        SCR_ScenarioFrameworkPluginTrigger "${K.CMP_PLUGINTRIG_PLAYERTRIGGER}" {
         m_fAreaRadius ${Math.round(st.radius)}
        }
       }
       m_aTriggerActions {
        TS_ScenarioFrameworkActionStopArtillery "{${mintGuid()}}" {
         m_iMaxNumberOfActivations 1
        }
       }
      }
     }
     coords 0 0 0
    }
   }
  }
 }
}
`)
    .join("");

  // --- Markers.layer ---
  // Workbench pattern (see Operation Crayfish): ONE Area wraps all markers,
  // one Layer inside it, one $grp SlotMarker group with a named body per
  // marker. Area/Layer carry no SF components here — just coords. Marker
  // coords are Area-relative. Fields equal to their class defaults are
  // omitted, matching Enfusion's serializer.
  // Marker input (already enum tokens, mapped by the web app):
  //   { kind: "military"|"custom", pos: [x,y,z], text,
  //     faction: "BLUFOR"|..., type: "INFANTRY"|""|...,   (military)
  //     icon: "CIRCLE"|..., color: "WHITE"|..., rotation } (custom)
  const escMarkerText = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  function markerTypeLines(mk) {
    const lines = [];
    if (mk.text) lines.push(`m_sMapMarkerText "${escMarkerText(mk.text)}"`);
    if (mk.kind === "military") {
      if (mk.faction && mk.faction !== "BLUFOR") lines.push(`m_eMapMarkerFactionIcon ${mk.faction}`);
      // Both type modifiers are OR-ed by the game and default to INFANTRY —
      // write both so the mask equals exactly the chosen type ("" = empty).
      if (!mk.type) {
        lines.push(`m_eMapMarkerType1Modifier 0`);
        lines.push(`m_eMapMarkerType2Modifier 0`);
      } else if (mk.type !== "INFANTRY") {
        lines.push(`m_eMapMarkerType1Modifier ${mk.type}`);
        lines.push(`m_eMapMarkerType2Modifier ${mk.type}`);
      }
    } else {
      if (mk.icon && mk.icon !== "CIRCLE") lines.push(`m_eMapMarkerIcon ${mk.icon}`);
      if (mk.color && mk.color !== "WHITE") lines.push(`m_eMapMarkerColor ${mk.color}`);
      // Workbench uses a -180..180 slider; normalize our 0..359 to that range
      let rot = Math.round(mk.rotation ?? 0) % 360;
      if (rot > 180) rot -= 360;
      if (rot) lines.push(`m_iMapMarkerRotation ${rot}`);
    }
    return lines;
  }

  let markersLayer = "";
  const missionMarkers = mission.markers ?? [];
  if (missionMarkers.length) {
    const avg = (idx) => missionMarkers.reduce((s, mk) => s + mk.pos[idx], 0) / missionMarkers.length;
    const origin = [+avg(0).toFixed(3), +avg(1).toFixed(3), +avg(2).toFixed(3)];
    const slotBlocks = missionMarkers
      .map((mk, i) => {
        const cls = mk.kind === "military" ? "SCR_ScenarioFrameworkMarkerMilitary" : "SCR_ScenarioFrameworkMarkerCustom";
        const rel = [mk.pos[0] - origin[0], mk.pos[1] - origin[1], mk.pos[2] - origin[2]];
        const body = markerTypeLines(mk)
          .map((l) => `         ${l}`)
          .join("\n");
        return `     SlotMarker${i + 1} {
      components {
       SCR_ScenarioFrameworkSlotMarker "${K.CMP_SF_SLOTMARKER}" {
        m_MapMarkerType ${cls} "${K.MARKER_TYPE_GUID}" {${body ? `\n${body}` : ""}
        }
       }
      }
      coords ${posStr(rel)}
     }`;
      })
      .join("\n");
    // "LayerMarkers", not "Layer1" — entity names are global across all
    // layers and AO.layer already numbers its zone layers Layer1..N.
    markersLayer = `GenericEntity AreaMarkers : "${K.AREA_PREFAB}" {
 coords ${posStr(origin)}
 {
  GenericEntity LayerMarkers : "${K.LAYER_PREFAB}" {
   coords 0 0 0
   {
    $grp GenericEntity : "${K.SLOTMARKER_PREFAB}" {
${slotBlocks}
    }
   }
  }
 }
}
`;
  }

  // --- Sectors (TS_MapOverlay rectangles), appended top-level to Markers.layer ---
  // ONE $grp of anonymous prefab instances — plain world entities, no SF Area
  // wrapper and no entity names (matching hand-placed missions). AO = pure
  // prefab defaults (black outline, dark fill OUTSIDE); objective = red
  // override. Rect size = per-instance ShapePoint Position overrides via the
  // prefab's fixed point GUIDs (±length/2 on X, ±width/2 on Z); point Y is
  // irrelevant to the map draw and written as 0.
  const missionSectors = mission.sectors ?? [];
  if (missionSectors.length) {
    const sectorInstances = missionSectors
      .map((s) => {
        const comp =
          s.kind === "objective"
            ? `
  components {
   TS_MapOverlayComponent "${K.CMP_MAPOVERLAY}" {
    m_FillColor 0.623957 0.155932 0.155932 0.094118
    m_OutlineColor 0.623529 0.156863 0.156863 1
    m_OutlineWidth 2
    m_FillOutside 0
   }
  }`
            : "";
        const yaw = +(((s.rotation ?? 0) % 360).toFixed(1));
        const angles = yaw ? `\n  angles 0 ${yaw} 0` : "";
        const pts = K.MAPOVERLAY_POINTS.map(
          (p) =>
            `   ShapePoint "${p.guid}" {\n    Position ${+((p.sx * s.length) / 2).toFixed(3)} 0 ${+((p.sz * s.width) / 2).toFixed(3)}\n   }`
        ).join("\n");
        return ` {${comp}\n  coords ${posStr(s.pos)}${angles}\n  Points {\n${pts}\n  }\n }`;
      })
      .join("\n");
    markersLayer += `$grp PolylineShapeEntity : "${K.MAPOVERLAY_PREFAB}" {\n${sectorInstances}\n}\n`;
  }

  // --- Lines (TS Ops Planner-style map drawings), appended after the sectors ---
  // Standalone PolylineShapeEntity (no prefab: TS_MapOverlay.et's 4 fixed
  // ShapePoints can't be removed by a delta, and a line has any number of
  // points) — the hand-placed form in HillSweepers / Operation NewOp, so every
  // sub-object GUID is fresh. IsClosed is omitted (class default 0 = open →
  // stroke only). Input is engine-native (Ops Planner plan schema): color
  // "#rrggbb" sRGB (TS_MapOverlayComponent packs the floats straight into the
  // LineDrawCommand, no gamma), widthM world metres → m_OutlineWidthMeters
  // (toolkit 2026-10-14, scales with map zoom), plus a pixel fallback for
  // toolkit paks that predate it. coords = first point; ShapePoint positions
  // are relative to it.
  const missionLines = (mission.lines ?? []).filter((ln) => (ln.points?.length ?? 0) >= 2);
  for (const ln of missionLines) {
    const hex = /^#?([0-9a-f]{6})$/i.exec(ln.color ?? "")?.[1] ?? "000000";
    const rgb = [0, 2, 4].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));
    const widthM = Math.max(0.5, +(+ln.widthM || 8).toFixed(1));
    const px = Math.min(10, Math.max(1, Math.round(widthM / 2)));
    const o = ln.points[0];
    const pts = ln.points
      .map(
        (p) =>
          `  ShapePoint "{${mintGuid()}}" {\n   Position ${posStr([p[0] - o[0], p[1] - o[1], p[2] - o[2]])}\n  }`
      )
      .join("\n");
    markersLayer += `PolylineShapeEntity {
 components {
  TS_MapOverlayComponent "{${mintGuid()}}" {
   m_OutlineColor ${rgb.join(" ")} 1${px !== 3 ? `\n   m_OutlineWidth ${px}` : ""}
   m_OutlineWidthMeters ${widthM}
  }
  RplComponent "{${mintGuid()}}" {
  }
 }
 coords ${posStr(o)}
 Points {
${pts}
 }
}
`;
  }

  // --- QRF.layer ---
  // Reinforcement origins → TS_QRFSpawnAnchor marker entities, ONE $grp of
  // anonymous instances (Operation Choripan pattern: coords then
  // m_sAnchorGroup). The group key pairs each anchor with its zone+module
  // plugin — the 5000 m anchor sphere query would otherwise cross-match
  // neighboring zones' origins.
  let qrfLayer = "";
  {
    const anchors = [];
    mission.zones.forEach((z, i) => {
      const zoneName = zoneNames[i];
      for (const p of z.plugins) {
        if (!isQrfModule(p)) continue;
        for (const o of p.origins ?? []) {
          anchors.push({ pos: o, group: qrfAnchorGroup(zoneName, moduleKind(p)) });
        }
      }
    });
    if (anchors.length) {
      qrfLayer =
        `$grp TS_QRFSpawnAnchor : "${K.QRF_ANCHOR_PREFAB}" {\n` +
        anchors.map((a) => ` {\n  coords ${posStr(a.pos)}\n  m_sAnchorGroup "${a.group}"\n }`).join("\n") +
        `\n}\n`;
    }
  }

  // --- Objectives.layer ---
  // Real SF tasks (LayerTask* + Slot*), one Area wrapping all objectives.
  // Dynamic despawn stays OFF (LayerBase default) — mission-critical entities
  // exist from session start and never despawn. Task ID = the LayerTask
  // entity's world name (must be world-globally unique; SCR_TaskSystem rejects
  // duplicates). m_eTaskUIVisibility LIST_ONLY = task-list entry WITHOUT a map
  // marker, so objective positions stay hidden (m_fMarkerUpdateInterval keeps
  // its default 0 — nothing tracks a moving HVT). Completion is auto-detected
  // by each m_sTaskPrefab's Task class (Kill: damage-state hook; Move/Clear:
  // trigger OnActivate) and announces itself via the NATIVE ON_FINISH task
  // notification (see taskFields). m_sFactionKey MUST be a playable faction
  // or task creation fails at Init.
  let objectivesLayer = "";
  // Destroy-target override prefabs (Prefabs/DestroyTargets/Dest_<name>.et):
  // vanilla prop destruction is disabled engine-wide (Enabled 0 in
  // DestructionMultiPhase_Base.ct) — DESTROY_OBJECTS entries with a `fix`
  // descriptor get a mission-local child prefab of their E_ variant that
  // flips the multiphase component back on (component-instance GUID reused
  // from the base chain, per the standard override rule). GUIDs and content
  // are fixed in the catalogue, so every generated mission ships identical
  // files — path collisions across mission addons are byte-identical, the
  // same collide-by-design pattern as the loadout conf overrides.
  const destroyTargetFiles = {};
  const missionObjectives = mission.objectives ?? [];
  if (missionObjectives.length) {
    const playableKey = effKey(mission.playableFaction);
    // Task text supports <br/> markup; literal newlines would break the
    // .layer file. Quotes escape to ' like all other user text we serialize.
    const escObjText = (s) => String(s ?? "").replace(/"/g, "'").replace(/\r?\n/g, "<br/>");
    // m_eTaskNotificationSettings 6 = the native, faction-filtered
    // "task finished" popup (carries the task title). Replaced the custom
    // ShowHint action 2026-08-02 — hints are suppressed entirely for players
    // who disable Settings > Interface > Show Hints (user report), while
    // task popups have no such opt-out. Why 6 and not a single flag: BI's
    // SCR_ETaskNotificationSettings is declared SEQUENTIAL (ON_CREATED 0,
    // ON_UPDATED 1, ON_FINISH 2...) and the script checks raw member values,
    // but the Workbench Flags widget (= what BI designers author with)
    // stores 1<<index (CREATED 1, UPDATED 2, FINISH 4...). Playtest
    // 2026-08-02: value 2 produced NO finish popup and Workbench displayed
    // it as "ON UPDATED" — the runtime follows the widget encoding. 6 = 2|4
    // spells ON_FINISH under BOTH readings; the stray bit is harmless either
    // way (widget: UPDATED — our task types never emit a progressed state;
    // sequential: CANCELLED — our tasks are never cancelled).
    const taskFields = (o) => `     m_sFactionKey "${playableKey}"
     m_sTaskTitle "${escObjText(o.taskTitle)}"
     m_sTaskDescription "${escObjText(o.taskDesc)}"
     m_eTaskUIVisibility LIST_ONLY
     m_eTaskNotificationSettings 6`;
    const radiusOf = (o) => {
      const def = OBJECTIVE_TYPES.find((t) => t.type === o.type)?.radius;
      return Math.round(o.radius ?? def?.default ?? 25);
    };
    const avg = (idx) => missionObjectives.reduce((s, o) => s + o.pos[idx], 0) / missionObjectives.length;
    const origin = [+avg(0).toFixed(3), +avg(1).toFixed(3), +avg(2).toFixed(3)];

    const objectiveBlocks = missionObjectives
      .map((o, i) => {
        const n = i + 1;
        let layerPrefab, cmpClass, cmpGuid, slotBlock;
        // The LayerTask entity's world position — objective pos for most
        // types; the deliver branch moves it to the delivery point.
        let layerPos = o.pos;
        if (o.type === "hvt") {
          const hvtRef = ENEMY.hvt;
          if (!hvtRef) throw new Error(`No HVT character for faction ${mission.enemyFaction}`);
          layerPrefab = K.LAYERTASK_KILL_PREFAB;
          cmpClass = "SCR_ScenarioFrameworkLayerTaskKill";
          cmpGuid = K.CMP_LT_KILL;
          // m_bCanBeGarbageCollected 0: an unprotected spawned character far
          // from players gets garbage-collected -> objective uncompletable.
          // HideInBuilding (toolkit): relocates the spawned officer into the
          // nearest building within 75 m (sentinel post, else navmesh-validated
          // interior position) after spawn — the SLOT stays the spawner so the
          // task's kill hook is unaffected; no building -> stays at the slot.
          slotBlock = `    GenericEntity SlotObjective${n} : "${K.SLOT_KILL_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotKill "${K.CMP_SLOT_KILL}" {
       m_aPlugins {
        TS_ScenarioFrameworkPluginHideInBuilding "{${mintGuid()}}" {
        }
       }
       m_sObjectToSpawn "${hvtRef}"
       m_bCanBeGarbageCollected 0
      }
     }
     coords 0 0 0
    }`;
        } else if (o.type === "reach") {
          layerPrefab = K.LAYERTASK_MOVE_PREFAB;
          cmpClass = "SCR_ScenarioFrameworkLayerTask";
          cmpGuid = K.CMP_LT_MOVE;
          // PLAYER presence is required — the trigger prefab default is
          // ANY_CHARACTER (wandering AI would complete the objective).
          slotBlock = `    GenericEntity SlotObjective${n} : "${K.SLOT_MOVETO_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotExtraction "${K.CMP_SLOT_MOVETO}" {
       m_aPlugins {
        SCR_ScenarioFrameworkPluginTrigger "${K.CMP_PLUGINTRIG_MOVETO}" {
         m_fAreaRadius ${radiusOf(o)}
         m_eActivationPresence PLAYER
         m_sActivatedByThisFaction "${playableKey}"
        }
       }
      }
     }
     coords 0 0 0
    }`;
        } else if (o.type === "clear") {
          layerPrefab = K.LAYERTASK_CLEAR_PREFAB;
          cmpClass = "SCR_ScenarioFrameworkLayerTaskClearArea";
          cmpGuid = K.CMP_LT_CLEAR;
          // m_sObjectToSpawn is overridden from the slot default
          // (TriggerDominance) to the SF TriggerCharacterSlow: the dominance
          // trigger silently ignores every PluginTrigger field except radius +
          // faction (its 0.528 ratio would complete with enemies still alive).
          // The FactionControl condition counts trigger.GetEntitiesInside() —
          // so the trigger MUST track ALL characters: ANY_CHARACTER presence
          // (explicit — the plugin default is PLAYER and is pushed onto the
          // trigger) and NO m_sActivatedByThisFaction (an owner faction drops
          // everyone else from the inside-list; either mistake makes the ratio
          // 1.0 the moment a player steps in — playtest-caught 2026-07-31).
          // Net semantics: >=1 alive character inside AND every non-CIV
          // character inside is playable-faction. The 5 s countdown is dwell
          // time so a drive-by flicker can't complete the objective.
          slotBlock = `    GenericEntity SlotObjective${n} : "${K.SLOT_CLEAR_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotClearArea "${K.CMP_SLOT_CLEAR}" {
       m_aPlugins {
        SCR_ScenarioFrameworkPluginTrigger "${K.CMP_PLUGINTRIG_CLEAR}" {
         m_fAreaRadius ${radiusOf(o)}
         m_eActivationPresence ANY_CHARACTER
         m_aCustomTriggerConditions {
          SCR_CustomTriggerConditionsFactionControl "{${mintGuid()}}" {
           m_aControlFactionKeys {
            "${playableKey}"
           }
           m_aIgnoredFactionKeys {
            "CIV"
           }
           m_eComparisonOperator GREATER_OR_EQUAL
           m_fControlRatio 1
          }
         }
         m_fActivationCountdownTimer 5
        }
       }
       m_sObjectToSpawn "${K.TRIGGER_CHARACTER_SLOW}"
      }
     }
     coords 0 0 0
    }`;
        } else if (o.type === "deliver") {
          // Vehicle-delivery: the LayerTask sits at the DELIVERY point (its
          // SlotMoveTo trigger completes the task when the chosen vehicle
          // prefab is inside); the vehicle itself spawns from a plain
          // SlotBase child at the objective position. Serialization mirrors
          // the vanilla TaskDeliverVehicles.et reference composition.
          if (!o.objectRef) throw new Error(`Deliver objective without objectRef`);
          if (!o.delivery) throw new Error(`Deliver objective without a delivery point`);
          const deliveryDef = OBJECTIVE_TYPES.find((t) => t.type === "deliver").deliveryRadius;
          const dRadius = Math.round(o.deliveryRadius ?? deliveryDef.default);
          layerPrefab = K.LAYERTASK_MOVE_PREFAB;
          cmpClass = "SCR_ScenarioFrameworkLayerTask";
          cmpGuid = K.CMP_LT_MOVE;
          // The layer's coords (rel, computed below) must be the DELIVERY
          // point; the vehicle slot is offset back to the objective position.
          layerPos = o.delivery;
          const vRel = posStr([
            o.pos[0] - o.delivery[0],
            o.pos[1] - o.delivery[1],
            o.pos[2] - o.delivery[2],
          ]);
          slotBlock = `    GenericEntity SlotObjective${n} : "${K.SLOT_MOVETO_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotExtraction "${K.CMP_SLOT_MOVETO}" {
       m_aPlugins {
        SCR_ScenarioFrameworkPluginTrigger "${K.CMP_PLUGINTRIG_MOVETO}" {
         m_fAreaRadius ${dRadius}
         m_eActivationPresence SPECIFIC_PREFAB_NAME
         m_aCustomTriggerConditions {
          SCR_CustomTriggerConditionsSpecificPrefabCount "{${mintGuid()}}" {
           m_aPrefabFilter {
            SCR_ScenarioFrameworkPrefabFilterCount "{${mintGuid()}}" {
             m_sSpecificPrefabName "${o.objectRef}"
             m_bIncludeChildren 1
            }
           }
          }
         }
        }
       }
      }
     }
     coords 0 0 0
    }
    GenericEntity SlotObjective${n}Vehicle : "${K.SLOT_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotBase "${K.CMP_SF_SLOT}" {
       m_sObjectToSpawn "${o.objectRef}"
       m_bCanBeGarbageCollected 0
      }
     }
     coords ${vRel}
    }`;
        } else if (o.type === "destroy") {
          // objectRef = any prefab whose ROOT carries a damage manager
          // (DESTROY_OBJECTS pool or a faction vehicle — BaseVehicle has its
          // own GetDamageManager fast path). SCR_TaskDestroyObject hooks the
          // damage state; no plugins needed. GC protection like the HVT.
          // objectRef stays the STORED identity; what spawns is resolved via
          // the catalogue: fix -> mission-local destruction-enabled prefab,
          // spawnRef -> the GM-editable E_ variant, else objectRef as-is
          // (mortars, vehicles).
          if (!o.objectRef) throw new Error(`Destroy objective without objectRef`);
          const dEntry = DESTROY_OBJECTS.find((d) => d.ref === o.objectRef);
          let dSpawn = o.objectRef;
          if (dEntry?.fix) {
            // Parent = the E_ variant when one exists, else the base ref
            // (radars have no E_). cmp = multiphase override (component
            // instance GUID from the base chain); extra = verbatim extra
            // component blocks (fresh components: _on replication, editable,
            // Rpl, from-scratch destruction).
            const dParent = dEntry.spawnRef ?? dEntry.ref;
            const baseName = dParent.split("/").pop().replace(/^E_/, "");
            const dPath = `Prefabs/DestroyTargets/Dest_${baseName}`;
            const cmpBlock = dEntry.fix.cmp
              ? `\n  SCR_DestructionMultiPhaseComponent "${dEntry.fix.cmp}" {\n   Enabled 1${dEntry.fix.body ?? ""}\n  }`
              : "";
            destroyTargetFiles[dPath] = {
              guid: dEntry.fix.guid,
              content: `${dEntry.fix.cls} : "${dParent}" {
 ID "${dEntry.fix.id}"
 components {${cmpBlock}${dEntry.fix.extra ?? ""}
 }
}
`,
            };
            dSpawn = `{${dEntry.fix.guid}}${dPath}`;
          } else if (dEntry?.spawnRef) {
            dSpawn = dEntry.spawnRef;
          }
          layerPrefab = K.LAYERTASK_DESTROY_PREFAB;
          cmpClass = "SCR_ScenarioFrameworkLayerTaskDestroy";
          cmpGuid = K.CMP_LT_DESTROY;
          slotBlock = `    GenericEntity SlotObjective${n} : "${K.SLOT_DESTROY_PREFAB}" {
     components {
      SCR_ScenarioFrameworkSlotDestroy "${K.CMP_SLOT_DESTROY}" {
       m_sObjectToSpawn "${dSpawn}"
       m_bCanBeGarbageCollected 0
      }
     }
     coords 0 0 0
    }`;
        } else {
          throw new Error(`Unknown objective type: ${o.type}`);
        }
        const rel = posStr([layerPos[0] - origin[0], layerPos[1] - origin[1], layerPos[2] - origin[2]]);
        return `  GenericEntity Task_Objective${n} : "${layerPrefab}" {
   components {
    ${cmpClass} "${cmpGuid}" {
${taskFields(o)}
    }
   }
   coords ${rel}
   {
${slotBlock}
   }
  }`;
      })
      .join("\n");

    objectivesLayer = `GenericEntity AreaObjectives : "${K.AREA_PREFAB}" {
 components {
  SCR_ScenarioFrameworkArea "${K.CMP_SF_AREA}" {
  }
 }
 coords ${posStr(origin)}
 {
${objectiveBlocks}
 }
}
`;
  }

  const layersDir = `Worlds/${mission.name}_Layers`;
  const files = {
    "addon.gproj": gproj,
    [`Worlds/${mission.name}.ent`]: worldEnt,
    [`Worlds/${mission.name}.ent.meta`]: meta("ENTResourceClass", guids.world, `Worlds/${mission.name}.ent`),
    [`Missions/${mission.name}.conf`]: missionConf,
    [`Missions/${mission.name}.conf.meta`]: meta("CONFResourceClass", guids.missionConf, `Missions/${mission.name}.conf`),
    [K.LOADOUT_CONF_PATH]: loadoutConfOverride,
    [`${K.LOADOUT_CONF_PATH}.meta`]: meta("CONFResourceClass", K.LOADOUT_CONF_GUID, K.LOADOUT_CONF_PATH),
    [K.CRATE_PATH]: crateOverride,
    [`${K.CRATE_PATH}.meta`]: meta("EntityTemplateResourceClass", K.CRATE_GUID, K.CRATE_PATH),
    [K.ARSENAL_PATH]: arsenalOverride,
    [`${K.ARSENAL_PATH}.meta`]: meta("CONFResourceClass", K.ARSENAL_GUID, K.ARSENAL_PATH),
    [K.BRIEFING_PATH]: briefingOverride,
    [`${K.BRIEFING_PATH}.meta`]: meta("CONFResourceClass", K.BRIEFING_GUID, K.BRIEFING_PATH),
    [`${layersDir}/default.layer`]: defaultLayer,
    [`${layersDir}/Spawn.layer`]: spawnLayer,
    [`${layersDir}/AO.layer`]: aoLayer + propDefenseBlocks + artyStopBlocks,
    [`${layersDir}/Markers.layer`]: markersLayer,
    [`${layersDir}/QRF.layer`]: qrfLayer,
    [`${layersDir}/Objectives.layer`]: objectivesLayer,
    [`${layersDir}/Props.layer`]: propsLayer,
  };

  for (const k of editedKits) {
    files[k.path] = k.content;
    files[`${k.path}.meta`] = meta("EntityTemplateResourceClass", k.guid, k.path);
  }

  for (const l of lobbyKits) {
    files[l.path] = l.content;
    files[`${l.path}.meta`] = meta("EntityTemplateResourceClass", l.guid, l.path);
  }

  for (const [dPath, d] of Object.entries(destroyTargetFiles)) {
    files[dPath] = d.content;
    files[`${dPath}.meta`] = meta("EntityTemplateResourceClass", d.guid, dPath);
  }

  // The .png/.edds binaries come from the browser (canvas); here we only add
  // the sidecar that gives the pair its stable resource GUID.
  if (mission.thumbnail) files[`${thumbPath}.meta`] = textureMeta(guids.thumbnail, thumbPath);

  return { files, guids, addonDirName: mission.dirName ?? mission.addonId };
}
