import { ARSENAL_POOL, MODS, VEHICLE_MODS, EQUIPMENT_MODS, MOD_VEHICLES, RETIRED_VEHICLES, MOD_ARSENAL_POOLS, CORE_ARSENAL_POOL, CORE_ARSENAL_ITEMS, FACTIONS, OBJECTIVE_TYPES, PROPS, PROP_CATEGORIES, DEFAULT_PROP, mintGuid, layoutSpawnBundle, rotateLocal, WEAPON_SLOTS, defaultZoneEntityName, zoneNameError, SLOT_PRESETS, SLOT_ROLES, MAX_SLOTS, resolveRoleLoadout, DEFAULT_MISSION_TIME, clampMissionTime, type MissionTimeInput } from "mission-gen";
import type { KitEdit } from "mission-gen";
export type { KitEdit } from "mission-gen";
import { defaultGroupKey, defaultRoleKey, rosterGroupExists, rosterRoleExists } from "./roster";
import { DEFAULT_LINE_COLOR, DEFAULT_LINE_WIDTH, isLineWidth, LINE_COLORS, type LineWidth } from "./lines";

/** Armed click-to-place mode (page.tsx ↔ panels ↔ map views). */
export type PlaceMode =
  | "spawn"
  | "spawn-point"
  | "spawn-crate"
  | "spawn-vehicle"
  | "spawn-farp"
  | "zone"
  | "marker"
  | "qrf-origin"
  | "objective"
  | "delivery"
  | "prop"
  | "arty-stop"
  | "zone-element"
  | "line"
  | null;

/** sizes = Foot Patrols weight-slider selection (size classes for the group
 *  pool); absent = the module default (all sizes).
 *  origins = QRF reinforcement origin points (world coords, max maxOrigins);
 *  each becomes a TS_QRFSpawnAnchor in the generated QRF.layer. */
export type ZoneOrigin = { x: number; z: number };
export type ZoneModule = {
  type: string;
  budget: number;
  vehicles?: string[];
  sizes?: string[];
  origins?: ZoneOrigin[];
};
export type ArtyShell = { on: boolean; count: number };
export type ArtySupport = { enabled: boolean; he: ArtyShell; smoke: ArtyShell; illum: ArtyShell };
/** Map-placed "Stop Artillery" trigger: players entering it silence the enemy
 * AI artillery for the rest of the mission (SlotPlayerTrigger +
 * TS_ScenarioFrameworkActionStopArtillery appended to AO.layer). */
export type StopTrigger = { x: number; z: number; radius: number };
/** Enemy AI artillery -> TS_AiArtilleryComponent on GameModeSF. */
export type AiArtillery = {
  enabled: boolean;
  /** m_iRoundsAvailable, >=1 (-1 unlimited deliberately not exposed) */
  rounds: number;
  /** m_fStrikeChance as a percent int (5-100, step 5) */
  strikeChance: number;
  /** Fixed cooldown in MINUTES (1-60) -> m_iCooldownMin = m_iCooldownMax = min*60 */
  cooldownMin: number;
  /** Kept while the toggle is off (hidden + not emitted), like farpPos */
  stopTrigger: StopTrigger | null;
};
/** Mission start time + calendar date → SCR_TimeAndWeatherHandlerComponent on
 * GameModeSF (m_bDateOverride always on). Ranges/clamp shared with the
 * generator: generator/missionTime.mjs. */
export type MissionTime = MissionTimeInput;
export function defaultMissionTime(): MissionTime {
  return { ...DEFAULT_MISSION_TIME };
}
export const STOP_TRIGGER_RADIUS = { min: 25, max: 200, default: 50 };
/** Clamp + round a stop-trigger radius to the slider's 5 m steps. */
export function stopTriggerRadius(r?: number): number {
  const v = Math.round((Number.isFinite(+(r as number)) ? +(r as number) : STOP_TRIGGER_RADIUS.default) / 5) * 5;
  return Math.max(STOP_TRIGGER_RADIUS.min, Math.min(STOP_TRIGGER_RADIUS.max, v));
}
/** Advanced AI placement (2026-09-21): AI placed by hand INSIDE a zone, nested
 * under its Area in the emission (shared dynamic despawn). A flat list keyed by
 * `kind` — modules are keyed by plugin type and can't hold several of one kind.
 * x/z = the spawn point (world coords); `group`/`role` = roster ids
 * (ENEMY_GROUPS/ENEMY_ROLES from mission-gen, emission picks a variant);
 * `vehicle` = a vehicle key like ZoneModule.vehicles. No facing is stored: the
 * generator points a mounted patrol's vehicle + crew at the first waypoint and
 * rooted statics turn to engage on their own (user decisions 2026-09-22). */
export type ZoneElementKind = "foot-patrol" | "mounted-patrol" | "defense-group" | "static";
export type ZoneWaypoint = { x: number; z: number };
type ZoneElementBase = { id: string; x: number; z: number };
export type FootPatrolElement = ZoneElementBase & { kind: "foot-patrol"; group: string; waypoints: ZoneWaypoint[] };
export type MountedPatrolElement = ZoneElementBase & {
  kind: "mounted-patrol";
  vehicle: string;
  /** crew group (seated in the vehicle by the toolkit plugin TS_ScenarioFrameworkPluginKeepAIAwake) */
  group: string;
  waypoints: ZoneWaypoint[];
};
export type DefenseGroupElement = ZoneElementBase & { kind: "defense-group"; group: string; radius: number };
export type StaticSoldierElement = ZoneElementBase & { kind: "static"; role: string };
export type ZoneElement = FootPatrolElement | MountedPatrolElement | DefenseGroupElement | StaticSoldierElement;
export type PatrolElement = FootPatrolElement | MountedPatrolElement;
export const ZONE_ELEMENT_KINDS: ZoneElementKind[] = ["foot-patrol", "mounted-patrol", "defense-group", "static"];
export const ZONE_ELEMENT_MAX_WAYPOINTS = 6;
export const ZONE_ELEMENT_CAPS: Record<ZoneElementKind, number> = { "foot-patrol": 8, "mounted-patrol": 8, "defense-group": 8, static: 16 };
export const DEFENSE_RADIUS = { min: 5, max: 100, default: 30 };
/** Clamp + round a defend radius to the slider's 5 m steps. */
export function defenseRadiusClamp(r?: number): number {
  const v = Math.round((Number.isFinite(+(r as number)) ? +(r as number) : DEFENSE_RADIUS.default) / 5) * 5;
  return Math.max(DEFENSE_RADIUS.min, Math.min(DEFENSE_RADIUS.max, v));
}
export const isPatrolElement = (el: ZoneElement): el is PatrolElement => el.kind === "foot-patrol" || el.kind === "mounted-patrol";

/** name = optional custom entity name (2026-10-21): becomes the zone's Area
 * entity name in AO.layer instead of `Area<N>`; absent = default. Rules in
 * generator/entityNames.mjs (identifier charset, world-unique). */
export type Zone = { id: string; name?: string; x: number; z: number; radius: number; modules: ZoneModule[]; elements?: ZoneElement[] };

/** Effective entity name of every zone (custom or `Area<N>`), in order. */
export function zoneEntityNames(zones: Zone[]): string[] {
  return zones.map((zn, i) => zn.name ?? defaultZoneEntityName(i));
}

/** Validate a typed zone name for zones[index]. Empty or the zone's own
 * default = revert ({ name: undefined }); else the name or an error code. */
export function checkZoneName(
  zones: Zone[],
  index: number,
  input: string
): { name: string | undefined; error: null } | { name: null; error: NonNullable<ReturnType<typeof zoneNameError>> } {
  const v = input.trim();
  if (!v || v.toLowerCase() === defaultZoneEntityName(index).toLowerCase()) return { name: undefined, error: null };
  const error = zoneNameError(v, index, zoneEntityNames(zones).filter((_, j) => j !== index));
  return error ? { name: null, error } : { name: v, error: null };
}

/** migrate(): keep only valid, unique custom names (first one wins). Mutates. */
function sanitizeZoneNames(zones: Zone[]) {
  const raw = zones.map((zn) => zn.name as unknown);
  for (const zn of zones) delete zn.name;
  zones.forEach((zn, i) => {
    if (typeof raw[i] !== "string") return;
    const r = checkZoneName(zones, i, raw[i]);
    if (r.name) zn.name = r.name;
  });
}

/** Spawn elements are individually placed (world coords) since 2026-08-18;
 * rotation is a compass bearing like MissionProp.rotation (0 = north). The
 * old derived-layout shape { yaw, vehicles: [{type}] } is baked into element
 * positions by migrate(). spawn.x/z stays as the bundle ANCHOR: Move-spawn
 * target, map-focus point, auto-place reference and generator Area origin. */
export type SpawnCrate = { id: string; x: number; z: number; rotation: number };
export type SpawnPointDef = { id: string; x: number; z: number; denied: string[] };
export type SpawnVehicle = { id: string; type: string; x: number; z: number; rotation: number };
export type MissionSpawn = {
  placed: boolean;
  x: number;
  z: number;
  farp: boolean;
  /** Persists across farp off/on so re-enabling restores the placement. */
  farpPos: { x: number; z: number; rotation: number };
  /** Move-only — never rotated (the generator emits no angles for them).
   * Min 1, cap 8. denied = squad IDS (MissionGroup.id) NOT allowed to deploy
   * at this point → m_aTS_DeniedGroupNames on the emitted SCR_SpawnPoint
   * (deny-only model: new squads are allowed everywhere by construction). */
  spawnPoints: SpawnPointDef[];
  /** Min 1 (UI-enforced; lib.mjs throws as backstop — loadouts/arsenal live
   * on the crate). All crates spawn the same LoadoutCrates_Conf override. */
  crates: SpawnCrate[];
  vehicles: SpawnVehicle[];
};
/** Player squad: callsign (m_sCallsign) + max players (m_iGroupSize 1-9).
 * id = stable identity for spawn-point deny lists — survives renames; minted
 * by freshGroupId() (backfilled for old saves in migrate()). */
/** Seat accent colour in the deploy menu (toolkit TS_ESlotTeam; "none" = white) */
export type SlotTeam = "none" | "red" | "blue" | "green";
/** The teams the Builder offers (the toolkit enum also has YELLOW, dropped from the UI - user decision 2026-10-26) */
const BUILDER_TEAMS: readonly string[] = ["none", "red", "blue", "green"];
/** One seat of a squad (the toolkit slot roster): the title shown in the deploy
 * menu, the bound loadout (prefab ref from the playable subfaction roster, "" =
 * not chosen yet — blocks export), the team colour and, for seats created from
 * a preset or migrated from legacy Simple slotting, the role they came from
 * (re-resolved on faction changes; cleared when the user picks a loadout by hand). */
export type SquadSlot = { id: string; name: string; loadout: string; team: SlotTeam; role?: string };
/** Player squad: callsign (m_sCallsign), seat roster (1–MAX_SQUAD_SLOTS) and
 * size (= slots.length). id = stable identity for spawn-point deny lists —
 * survives renames; minted by freshGroupId() (backfilled for old saves). */
export type MissionGroup = { id: string; name: string; size: number; slots: SquadSlot[] };

export type MissionMarker = {
  id: string;
  x: number;
  z: number;
  kind: "military" | "custom";
  text: string;
  /** military */
  faction: string;
  type: string;
  /** custom (vanilla) */
  quad: string;
  color: string;
  rotation: number;
};

/** Map-overlay rectangle (TS_MapOverlay.et): one "ao" + any number of
 * "objective". Axis mapping (careful — easy to flip): `length` spans the
 * LOCAL X axis (ShapePoint X = ±length/2, itemWorldCorners `w`), `width`
 * spans the LOCAL Z axis (ShapePoint Z = ±width/2, itemWorldCorners `len`). */
export type MissionSector = {
  id: string;
  kind: "ao" | "objective";
  x: number;
  z: number;
  length: number;
  width: number;
  /** yaw deg 0..359, compass convention (same as MissionProp.rotation) */
  rotation: number;
};

/** Map line (Markers tab → Lines, ts-ops-planner's line tool): an open
 * polyline drawn on the in-game map. color = LINE_COLORS name, width = step
 * 1..5 (→ LINE_WIDTH_METERS). points ≥ 2, world coords. */
export type MissionLine = {
  id: string;
  color: string;
  width: LineWidth;
  points: { x: number; z: number }[];
};

/** Mission objective (Objectives tab) → a real SF task in Objectives.layer
 * (LIST_ONLY visibility — task list entry, no map marker) + a completion hint.
 * radius only applies to area types (clear/reach); hvt/destroy have none.
 * objectRef (destroy only) = prefab to spawn as the demolition target —
 * a DESTROY_OBJECTS entry or a faction vehicle ref (modal picker). */
export type ObjectiveType = "hvt" | "clear" | "reach" | "destroy" | "deliver";
export type MissionObjective = {
  id: string;
  type: ObjectiveType;
  x: number;
  z: number;
  radius?: number;
  objectRef?: string;
  /** deliver only: user-placed delivery point (null until placed) + its
   * trigger radius. The vehicle (objectRef) spawns at x/z and the task
   * completes when it sits inside the delivery trigger. */
  delivery?: { x: number; z: number } | null;
  deliveryRadius?: number;
  /** In-game task list entry. Completion feedback is the native ON_FINISH
   * task notification (carries taskTitle) — the old per-objective hint texts
   * were removed 2026-08-02 (migrate() silently drops them from old saves). */
  taskTitle: string;
  taskDesc: string;
};

/** Placed prop (Props tab) → Props.layer (fortification cat = SF slot, rest = plain entity). ref is a
 * PROPS catalogue entry (stored identity); rotation is a compass bearing
 * (prefabs face local +Z, 0 = north). defense (only meaningful for
 * defense-capable categories) adds an enemy group holding the prop;
 * defenseSizes = the 5-stop patrol-weight window (absent = stop 3, all). */
export type MissionProp = {
  id: string;
  ref: string;
  x: number;
  z: number;
  rotation: number;
  defense: boolean;
  defenseSizes?: string[];
};

export type Mission = {
  version: 1;
  displayName: string;
  author: string;
  terrain: string; // arland | eden | cain
  playableFaction: string;
  playableSubfaction: string;
  enemyFaction: string;
  enemyGroupSets: string[];
  /** Enabled content mods — faction mods (MODS keys, e.g. "rhs"), vehicle
   * mods (VEHICLE_MODS keys, e.g. "daxhumvees") AND equipment mods
   * (EQUIPMENT_MODS keys, e.g. "tfturrets") share this list; ids are unique
   * across the three registries. Gates what the UI offers (factions /
   * modded vehicles / Arsenal Builder pools). Dependencies in the generated addon.gproj derive from
   * the content actually used, not from this list. */
  mods: string[];
  briefing: {
    situation: string;
    objectives: string;
    threats: string;
    /** Additional custom briefing sections (in-game journal tabs), ids 3+ */
    extra: { title: string; text: string }[];
  };
  /** Start time + date (Briefing tab) — see MissionTime */
  time: MissionTime;
  /** Arsenal-crate item refs, in TS_CustomArsenal.conf (= in-game) order —
   * kept category-sorted by sortArsenal. Legal members: vanilla ARSENAL_POOL
   * refs + the faction's baked set (mod factions). Min 1: an empty conf
   * override would leave the toolkit base conf's ref-less placeholder member. */
  arsenal: string[];
  /** Core-addon item refs (CORE_ARSENAL_ITEMS, e.g. ACE Medical epinephrine)
   * already offered to this mission — migrate() backfills each core ref into
   * the arsenal ONCE, so a deliberate removal in the Arsenal Builder sticks. */
  coreArsenalApplied: string[];
  /** Loadout edits keyed by the kit's character prefab ref: every seat using
   * that loadout gets the edited kit (one mission-local child prefab per kit).
   * Sparse — only containers whose contents differ from what the game gives. */
  kitEdits: Record<string, KitEdit>;
  /** Player squads (1–8, seat-rostered) → playable faction's m_aSquadNames + m_aPredefinedGroups */
  groups: MissionGroup[];
  /** Pre-game lobby → TS_PreGameComponent on GameModeSF (+ a lobby version of every kit) */
  preGame: PreGameLobby;
  /** Artillery support → TS_FireSupportManagerComponent on GameModeSF */
  arty: ArtySupport;
  /** Enemy AI artillery → TS_AiArtilleryComponent on GameModeSF (+ optional
   * Stop Artillery trigger in AO.layer) */
  aiArty: AiArtillery;
  /** User-supplied thumbnail photo as a JPEG data URL, already cover-fitted to
   * 1920x1200 (see prepareThumbnailSource). The shipped image is this photo
   * composited under the TS template with the mission name drawn on top; null
   * falls back to the toolkit's stock icon. */
  thumbnail: string | null;
  spawn: MissionSpawn;
  zones: Zone[];
  markers: MissionMarker[];
  sectors: MissionSector[];
  lines: MissionLine[];
  objectives: MissionObjective[];
  props: MissionProp[];
  guids: { addon: string; world: string; missionConf: string; thumbnail: string };
  /** Sanitized mission name the guids were minted for — a renamed mission is
   * a new addon and must not reuse them (see freshenGuids) */
  guidsName: string;
};

/** Fallback destroy target (Soviet weapon cache) — a destroy objective
 * without an objectRef would fail generation. */
export const DEFAULT_DESTROY_OBJECT =
  "{34AD2F398FDFE5B3}Prefabs/Props/Military/AmmoBoxes/EquipmentBoxStack/USSR/EquipmentBoxStack_USSR_01_V5.et";

/** Fallback deliver vehicle (vanilla UAZ-469). */
export const DEFAULT_DELIVER_VEHICLE = "{259EE7B78C51B624}Prefabs/Vehicles/Wheeled/UAZ469/UAZ469.et";

/** Clamp a delivery-trigger radius to the deliver type's bounds. */
export function deliveryRadiusClamp(r?: number): number {
  const def = OBJECTIVE_TYPES.find((t) => t.type === "deliver")?.deliveryRadius ?? { min: 10, max: 100, default: 25 };
  const v = typeof r === "number" && Number.isFinite(r) ? r : def.default;
  return Math.round(Math.max(def.min, Math.min(def.max, v)));
}

/** Clamp a radius to its objective type's bounds (undefined for hvt — no
 * trigger area). Used by migrate() and the panel slider alike. */
export function objectiveRadius(type: ObjectiveType, r?: number): number | undefined {
  const def = OBJECTIVE_TYPES.find((t) => t.type === type)?.radius;
  if (!def) return undefined;
  const v = typeof r === "number" && Number.isFinite(r) ? r : def.default;
  return Math.round(Math.max(def.min, Math.min(def.max, v)));
}

/** FACTIONS' TS type is inferred from the vanilla literal in catalogue.mjs;
 * mod-merged entries carry extra fields (mod tag, display label) the inferred
 * type doesn't know about — access them through this typed view. */
export type FactionMeta = { mod?: string; label?: string };
export function factionMeta(key: string): FactionMeta {
  return (FACTIONS[key] ?? {}) as FactionMeta;
}

/** Arsenal pool lookup by {GUID}path ref (name display + sorting) — vanilla +
 * core + ALL mod pools; browse-list gating by enabled mods happens in the modal. */
export const arsenalPoolByRef = new Map(
  [...ARSENAL_POOL, ...CORE_ARSENAL_POOL, ...Object.values(MOD_ARSENAL_POOLS).flat()].map((i) => [i.ref, i])
);
// Mod pools' categories normalize onto the vanilla set at harvest.
const ARSENAL_CATEGORY_ORDER = [...new Set(ARSENAL_POOL.map((i) => i.category))];

/** Pre-game lobby: players wait in the deploy screens (seats, voice, kit-out) until an admin starts the
 * mission; autoStartMin > 0 also starts it by itself after that many minutes. */
export type PreGameLobby = { enabled: boolean; autoStartMin: number };
export const PRE_GAME_AUTO_START_MAX = 120;
/** On by default: every Builder mission is seat-rostered, which is what the lobby is built around. */
export const defaultPreGame = (): PreGameLobby => ({ enabled: true, autoStartMin: 0 });

/** migrate(): keep only well-formed kit edits (shape check — whether the items
 * still FIT is checked against the harvested kit data at export). */
/** The frag-grenade and smoke/throwable slots are not part of the loadout editor (user decision 2026-12-17):
 * the Loadouts tab does not show them and a stored swap on one is dropped, so no kit carries a change the
 * tab cannot show or undo. The kit model and the generator can still swap them. */
export function isFixedWeaponSlot(slot: string): boolean {
  const kind = WEAPON_SLOTS[slot]?.kind;
  return kind === "grenade" || kind === "throwable";
}

export function sanitizeKitEdits(raw: unknown): Record<string, KitEdit> {
  const out: Record<string, KitEdit> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const refs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 200) : undefined);
  for (const [kit, edit] of Object.entries(raw as Record<string, unknown>)) {
    if (!edit || typeof edit !== "object" || Array.isArray(edit)) continue;
    const clean: KitEdit = {};
    for (const [path, v] of Object.entries(edit as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      if (path.startsWith("#") && isFixedWeaponSlot(path.slice(1))) continue;
      if (path.startsWith("@") || path.startsWith("#") || path.startsWith("%")) {
        // worn-gear ("@slot"), weapon ("#slot") or equipment-slot ("%slot") swap: { g: prefab ("" = nothing), from?: donor kit }
        const g = (v as { g?: unknown }).g, from = (v as { from?: unknown }).from;
        if (typeof g === "string") clean[path] = { g, ...(typeof from === "string" && from ? { from } : {}) };
        continue;
      }
      const c = refs((v as { c?: unknown }).c), s = refs((v as { s?: unknown }).s);
      if (c || s) clean[path] = { ...(c ? { c } : {}), ...(s ? { s } : {}) };
    }
    if (Object.keys(clean).length) out[kit] = clean;
  }
  return out;
}

/** Default arsenal contents: the faction's baked set (+ subfaction extras)
 * + the core-addon items (ACE Medical epinephrine) — same order lib.mjs bakes. */
export function defaultArsenal(faction: string, subfaction: string): string[] {
  const F = FACTIONS[faction];
  return [...(F?.arsenalItems ?? []), ...(F?.subfactionArsenalItems?.[subfaction] ?? []), ...CORE_ARSENAL_ITEMS].map((i) => i.ref);
}

/** Drop arsenal refs that aren't legal for the mission's enabled mods
 * (vanilla pool + enabled mods' pools + the faction's own baked set), dedupe,
 * and backfill the default when nothing survives. Shared by migrate() and the
 * mod-toggle cascade so disabling a mod scrubs its items immediately. */
export function sanitizeArsenal(refs: unknown, mods: string[], faction: string, subfaction: string): string[] {
  const fallback = defaultArsenal(faction, subfaction);
  if (!Array.isArray(refs)) return fallback;
  const known = new Set([
    ...ARSENAL_POOL.map((i) => i.ref),
    ...mods.flatMap((id) => (MOD_ARSENAL_POOLS[id] ?? []).map((i) => i.ref)),
    ...fallback,
  ]);
  // A ref whose path the author renamed under the same GUID (RHS 0.16.5237:
  // Vest_6Sh117_* -> RHS_Vest_6Sh117_*) follows the item to its current ref —
  // the engine resolves by GUID, and lib.mjs only accepts current pool refs.
  const byGuid = new Map([...known].map((r) => [r.slice(0, 18), r]));
  const current = (r: string) => (known.has(r) ? r : byGuid.get(r.slice(0, 18)));
  const kept = [...new Set(refs.map(String).map(current).filter((r): r is string => !!r))];
  return kept.length ? kept : fallback;
}

/** Strip content of DISABLED (or hidden) vehicle mods from a mission and
 * return the fields that changed: spawn vehicles are dropped, zone-module
 * patrol/QRF selections lose the mod's keys (an emptied selection backfills
 * the enemy's default armed candidate — the UI's min-1 rule), and deliver/
 * destroy objectives targeting a mod vehicle reset to the vanilla defaults.
 * Shared by migrate() and the mod-toggle cascade in page.tsx. */
export function scrubVehicleMods(m: Mission, mods: string[]): Partial<Mission> {
  const bannedKey = (k: string) => {
    const mod = MOD_VEHICLES[k]?.mod;
    return !!mod && (!mods.includes(mod) || !!VEHICLE_MODS[mod]?.hidden);
  };
  const bannedRefs = new Set(
    Object.values(VEHICLE_MODS)
      .filter((vm) => !mods.includes(vm.id) || vm.hidden)
      .flatMap((vm) => Object.values(vm.vehicles))
  );
  const patch: Partial<Mission> = {};
  if ((m.spawn?.vehicles ?? []).some((v) => bannedKey(v.type))) {
    patch.spawn = { ...m.spawn, vehicles: m.spawn.vehicles.filter((v) => !bannedKey(v.type)) };
  }
  const elementBanned = (zn: Zone) => (zn.elements ?? []).some((el) => el.kind === "mounted-patrol" && bannedKey(el.vehicle));
  if ((m.zones ?? []).some((zn) => (zn.modules ?? []).some((md) => md.vehicles?.some(bannedKey)) || elementBanned(zn))) {
    patch.zones = m.zones.map((zn) => ({
      ...zn,
      modules: (zn.modules ?? []).map((md) => {
        if (!md.vehicles?.some(bannedKey)) return md;
        const kept = md.vehicles.filter((k) => !bannedKey(k));
        return {
          ...md,
          vehicles: kept.length ? kept : (FACTIONS[m.enemyFaction]?.patrolVehicleKeys ?? []).slice(0, 1),
        };
      }),
      // Advanced mounted patrols on a disabled mod's vehicle → enemy default
      ...(elementBanned(zn)
        ? {
            elements: (zn.elements ?? []).map((el) =>
              el.kind === "mounted-patrol" && bannedKey(el.vehicle)
                ? { ...el, vehicle: FACTIONS[m.enemyFaction]?.patrolVehicleKeys?.[0] ?? "" }
                : el
            ),
          }
        : {}),
    }));
  }
  if ((m.objectives ?? []).some((o) => o.objectRef && bannedRefs.has(o.objectRef))) {
    patch.objectives = m.objectives.map((o) =>
      o.objectRef && bannedRefs.has(o.objectRef)
        ? { ...o, objectRef: o.type === "destroy" ? DEFAULT_DESTROY_OBJECT : DEFAULT_DELIVER_VEHICLE }
        : o
    );
  }
  return patch;
}

/** Rewrite RETIRED_VEHICLES keys/refs in place (a registry vehicle whose addon
 * left the Workshop — the PZG GER reskins, 2026-09-29) onto their replacement,
 * everywhere a save stores a vehicle: spawn elements, zone-module selections,
 * advanced mounted patrols and deliver/destroy targets. Positions and every
 * other field are kept; saves without retired keys are left untouched.
 * Vehicle-mod `movedRefs` (prefab renamed under the same GUID, WCS FMTV 8.4.0)
 * keep their key, so only the stored objectRef string is rewritten. */
function remapRetiredVehicles(m: Mission) {
  const retired = (k: unknown) => typeof k === "string" && k in RETIRED_VEHICLES;
  for (const v of Array.isArray(m.spawn?.vehicles) ? m.spawn.vehicles : []) {
    if (retired(v?.type)) v.type = RETIRED_VEHICLES[v.type].to;
  }
  for (const zn of Array.isArray(m.zones) ? m.zones : []) {
    for (const md of Array.isArray(zn?.modules) ? zn.modules : []) {
      if (Array.isArray(md?.vehicles) && md.vehicles.some(retired)) {
        md.vehicles = [...new Set(md.vehicles.map((k) => (retired(k) ? RETIRED_VEHICLES[k].to : k)))];
      }
    }
    for (const el of Array.isArray(zn?.elements) ? zn.elements : []) {
      if (el?.kind === "mounted-patrol" && retired(el.vehicle)) el.vehicle = RETIRED_VEHICLES[el.vehicle].to;
    }
  }
  const byRef = new Map(Object.values(RETIRED_VEHICLES).map((r) => [r.ref, r.toRef]));
  for (const vm of Object.values(VEHICLE_MODS)) {
    for (const [key, oldRef] of Object.entries(vm.movedRefs ?? {})) byRef.set(oldRef, vm.vehicles[key]);
  }
  for (const o of Array.isArray(m.objectives) ? m.objectives : []) {
    const to = typeof o?.objectRef === "string" ? byRef.get(o.objectRef) : undefined;
    if (to) o.objectRef = to;
  }
}

/** Category-sort arsenal refs (stable): pool category order, then name.
 * Refs outside the pool (mod-faction baked items) keep their baked relative
 * order at the front. Applied on every Arsenal Builder commit so the stored
 * order — which IS the in-game arsenal order — stays predictable. */
export function sortArsenal(refs: string[]): string[] {
  return [...refs].sort((a, b) => {
    const ea = arsenalPoolByRef.get(a);
    const eb = arsenalPoolByRef.get(b);
    const ca = ea ? ARSENAL_CATEGORY_ORDER.indexOf(ea.category) : -1;
    const cb = eb ? ARSENAL_CATEGORY_ORDER.indexOf(eb.category) : -1;
    return ca - cb || (ea?.name ?? "").localeCompare(eb?.name ?? "");
  });
}

// Counts mirror the toolkit GameModeSF prefab's TS_FireSupportManagerComponent
// values (HE 60 / Smoke 30 / Illum 30) so the UI defaults equal what the
// mission gets anyway.
export function defaultArty(): ArtySupport {
  return {
    enabled: false,
    he: { on: true, count: 60 },
    smoke: { on: true, count: 30 },
    illum: { on: true, count: 30 },
  };
}

// Rounds mirror the toolkit GameModeSF prefab (60); cooldown 10 min = the
// prefab's m_iCooldownMin (so defaults emit only m_iCooldownMax); strike
// chance 60% = the script default 0.6.
export function defaultAiArty(): AiArtillery {
  return { enabled: false, rounds: 60, strikeChance: 60, cooldownMin: 10, stopTrigger: null };
}

export function freshSpawnElemId(): string {
  return `sc${Math.random().toString(36).slice(2)}`;
}

export function freshGroupId(): string {
  return `g${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// Advanced squad mode (seats bound to loadouts — the toolkit slot roster)
// ---------------------------------------------------------------------------

/** Seats per squad — mirrors generator/slotPresets.mjs (the Blufor motorized preset needs 11) */
export const MAX_SQUAD_SLOTS: number = MAX_SLOTS;
/** Editor colours of the team dots + the seat accent bar (Figma 140:30; the in-game bar uses the toolkit palette) */
export const SLOT_TEAM_COLORS: Record<SlotTeam, string> = {
  none: "#a6a7a9",
  red: "#d93333",
  blue: "#3362a9",
  green: "#3b883e",
};

export function freshSlotId(): string {
  return `s${Math.random().toString(36).slice(2)}`;
}

export function isSlotTeam(v: unknown): v is SlotTeam {
  return typeof v === "string" && BUILDER_TEAMS.includes(v);
}

function rosterOf(faction: string, subfaction: string): { name: string; prefab: string }[] {
  return FACTIONS[faction]?.loadoutSets[subfaction] ?? [];
}

/** A seat for `role` resolved on the roster (preset tables in slotPresets.mjs),
 * else the roster's first loadout; title = the given one or the loadout's name. */
export function newSlot(faction: string, subfaction: string, role = "RIFLE", team: SlotTeam = "none", name?: string): SquadSlot {
  const r = resolveRoleLoadout(faction, subfaction, role);
  const first = rosterOf(faction, subfaction)[0];
  const loadout = r?.prefab ?? first?.prefab ?? "";
  const loadoutName = r?.name ?? first?.name ?? "";
  return { id: freshSlotId(), name: name ?? loadoutName, loadout, team, role };
}

export function slotsFromPreset(presetId: string, faction: string, subfaction: string): SquadSlot[] {
  const preset = SLOT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return [];
  return preset.slots.map((s) => newSlot(faction, subfaction, s.role, isSlotTeam(s.team) ? s.team : "none", s.name));
}

/** Legacy Simple → slot-roster conversion of a squad: seat 1 = the SL kit (the
 * leader seat), the rest Riflemen. Every playable faction/subfaction resolves
 * both SL and RIFLE cleanly. */
export function defaultSlotsForSize(size: number, faction: string, subfaction: string): SquadSlot[] {
  const n = Math.max(1, Math.min(MAX_SQUAD_SLOTS, Math.floor(size) || 1));
  return Array.from({ length: n }, (_, i) => newSlot(faction, subfaction, i === 0 ? "SL" : "RIFLE"));
}

/** Re-bind seats after a faction/subfaction change: preset roles re-resolve on
 * the new roster, hand-picked loadouts follow their NAME when the new roster
 * has it, anything else becomes "not chosen" (flagged in the panel). */
export function retargetSlots(
  groups: MissionGroup[],
  from: { faction: string; subfaction: string },
  to: { faction: string; subfaction: string },
): MissionGroup[] {
  const oldRoster = rosterOf(from.faction, from.subfaction);
  const newRoster = rosterOf(to.faction, to.subfaction);
  return groups.map((g) => {
    if (!g.slots?.length) return g;
    return {
      ...g,
      slots: g.slots.map((s) => {
        if (s.role) {
          const r = resolveRoleLoadout(to.faction, to.subfaction, s.role);
          if (r) return { ...s, loadout: r.prefab };
        }
        const oldName = oldRoster.find((l) => l.prefab === s.loadout)?.name;
        const byName = oldName ? newRoster.find((l) => l.name === oldName) : undefined;
        if (byName) return { ...s, loadout: byName.prefab };
        return { ...s, loadout: newRoster.some((l) => l.prefab === s.loadout) ? s.loadout : "" };
      }),
    };
  });
}

/** Distinct seat loadouts in roster order — the mission's TS_MissionLoadouts.conf list (no extras) */
export function slotLoadoutRefs(groups: MissionGroup[], faction: string, subfaction: string): string[] {
  const used = new Set(groups.flatMap((g) => (g.slots ?? []).map((s) => s.loadout)).filter(Boolean));
  return rosterOf(faction, subfaction)
    .map((l) => l.prefab)
    .filter((p) => used.has(p));
}

/** What blocks generation on the Players tab, if anything */
export function squadIssue(m: Mission): "no-groups" | "missing-loadout" | null {
  if (m.groups.length === 0) return "no-groups";
  if (m.groups.some((g) => !g.slots?.length || g.slots.some((s) => !s.loadout))) return "missing-loadout";
  return null;
}

function sanitizeSlots(raw: unknown, faction: string, subfaction: string): SquadSlot[] {
  if (!Array.isArray(raw)) return [];
  const roster = new Set(rosterOf(faction, subfaction).map((l) => l.prefab));
  const seen = new Set<string>();
  const out: SquadSlot[] = [];
  for (const s of raw.slice(0, MAX_SQUAD_SLOTS)) {
    if (!s || typeof s !== "object") continue;
    const o = s as { id?: unknown; name?: unknown; loadout?: unknown; team?: unknown; role?: unknown };
    const id = typeof o.id === "string" && o.id && !seen.has(o.id) ? o.id : freshSlotId();
    seen.add(id);
    const loadout = typeof o.loadout === "string" && roster.has(o.loadout) ? o.loadout : "";
    const slot: SquadSlot = { id, name: String(o.name ?? "").slice(0, 40), loadout, team: isSlotTeam(o.team) ? o.team : "none" };
    if (typeof o.role === "string" && (SLOT_ROLES as string[]).includes(o.role)) slot.role = o.role;
    out.push(slot);
  }
  return out;
}

export function freshLineId(): string {
  return `ln${Math.random().toString(36).slice(2)}`;
}

export function freshZoneElemId(): string {
  return `ze${Math.random().toString(36).slice(2)}`;
}

// --- Advanced AI placement helpers ------------------------------------------

/** Farthest spawn point / waypoint from the zone centre (m) — the generator
 * widens the Area's dynamic despawn range to cover it. */
export function elementFarthestDist(zone: Zone): number {
  let d = 0;
  for (const el of zone.elements ?? []) {
    d = Math.max(d, Math.hypot(el.x - zone.x, el.z - zone.z));
    if (isPatrolElement(el)) for (const w of el.waypoints) d = Math.max(d, Math.hypot(w.x - zone.x, w.z - zone.z));
  }
  return d;
}

/** True when a point lies outside the zone circle — drives the red "!" pip on
 * the map badge of an element's spawn AND on each waypoint dot (user decision
 * 2026-09-22, after first wanting spawns only). */
export const pointOutsideZone = (zone: Zone, p: { x: number; z: number }): boolean =>
  Math.hypot(p.x - zone.x, p.z - zone.z) > zone.radius;
export const elementSpawnOutsideZone = pointOutsideZone;

/** True when the element (or one of its waypoints) lies outside the zone circle. */
export function elementOutsideZone(zone: Zone, el: ZoneElement): boolean {
  if (Math.hypot(el.x - zone.x, el.z - zone.z) > zone.radius) return true;
  return isPatrolElement(el) && el.waypoints.some((w) => Math.hypot(w.x - zone.x, w.z - zone.z) > zone.radius);
}

/** A patrol needs at least one waypoint (a spawn-only patrol is a defense group). */
export const patrolNeedsWaypoint = (el: ZoneElement): boolean => isPatrolElement(el) && el.waypoints.length === 0;
export const missionHasIncompletePatrol = (m: Mission): boolean =>
  m.zones.some((zn) => (zn.elements ?? []).some(patrolNeedsWaypoint));

/** New element at a map click: kind defaults + outward facing. */
export function newZoneElement(kind: ZoneElementKind, x: number, z: number, zone: Zone, m: Mission): ZoneElement {
  const id = freshZoneElemId();
  const group = defaultGroupKey(m.enemyFaction, m.enemyGroupSets);
  if (kind === "foot-patrol") return { kind, id, x, z, group, waypoints: [] };
  if (kind === "mounted-patrol") {
    return { kind, id, x, z, group, vehicle: FACTIONS[m.enemyFaction]?.patrolVehicleKeys?.[0] ?? "", waypoints: [] };
  }
  if (kind === "defense-group") return { kind, id, x, z, group, radius: DEFENSE_RADIUS.default };
  // statics get no facing: the rooted AI turns to engage on its own (user decision)
  return { kind, id, x, z, role: defaultRoleKey(m.enemyFaction, m.enemyGroupSets) };
}

/** Defensive normalisation of a save's zone elements (migrate + import):
 * never throws, returns undefined when nothing valid remains so untouched
 * saves stay byte-identical. `bannedVehicle` = the scrubVehicleMods rule. */
export function sanitizeZoneElements(
  raw: unknown,
  enemyFaction: string,
  bannedVehicle: (k: string) => boolean
): ZoneElement[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const groupOk = (g: unknown) => typeof g === "string" && rosterGroupExists(enemyFaction, g);
  const roleOk = (r: unknown) => typeof r === "string" && rosterRoleExists(enemyFaction, r);
  const defGroup = defaultGroupKey(enemyFaction, undefined);
  const out: ZoneElement[] = [];
  const counts: Record<string, number> = {};
  for (const e of raw as Record<string, unknown>[]) {
    if (!e || typeof e !== "object") continue;
    const kind = e.kind as ZoneElementKind;
    if (!ZONE_ELEMENT_KINDS.includes(kind)) continue;
    const x = num(e.x);
    const z = num(e.z);
    if (x === null || z === null) continue;
    if ((counts[kind] = (counts[kind] ?? 0) + 1) > ZONE_ELEMENT_CAPS[kind]) continue;
    const id = typeof e.id === "string" && e.id ? e.id : freshZoneElemId();
    const waypoints = (Array.isArray(e.waypoints) ? e.waypoints : [])
      .map((w: Record<string, unknown>) => ({ x: num(w?.x), z: num(w?.z) }))
      .filter((w): w is ZoneWaypoint => w.x !== null && w.z !== null)
      .slice(0, ZONE_ELEMENT_MAX_WAYPOINTS);
    const group = groupOk(e.group) ? (e.group as string) : defGroup;
    if (kind === "foot-patrol") out.push({ kind, id, x, z, group, waypoints });
    else if (kind === "mounted-patrol") {
      const vk = typeof e.vehicle === "string" ? e.vehicle : "";
      const faction = FACTIONS[enemyFaction];
      const known = !!(faction?.vehicles?.[vk] || MOD_VEHICLES[vk]);
      const vehicle = known && !bannedVehicle(vk) ? vk : faction?.patrolVehicleKeys?.[0] ?? "";
      out.push({ kind, id, x, z, group, vehicle, waypoints });
    } else if (kind === "defense-group") out.push({ kind, id, x, z, group, radius: defenseRadiusClamp(e.radius as number) });
    else out.push({ kind, id, x, z, role: roleOk(e.role) ? (e.role as string) : defaultRoleKey(enemyFaction, undefined) });
  }
  return out.length ? out : undefined;
}

/** Enemy faction changed: re-default roster ids that don't exist for the new
 * faction and faction-owned vehicle keys (mod vehicles are side-agnostic). */
export function retargetZoneElements(zones: Zone[], enemyFaction: string, enemyGroupSets: string[]): Zone[] {
  const faction = FACTIONS[enemyFaction];
  const group = defaultGroupKey(enemyFaction, enemyGroupSets);
  const role = defaultRoleKey(enemyFaction, enemyGroupSets);
  return zones.map((zn) => {
    if (!zn.elements?.length) return zn;
    return {
      ...zn,
      elements: zn.elements.map((el) => {
        if (el.kind === "static") return rosterRoleExists(enemyFaction, el.role) ? el : { ...el, role };
        const g = rosterGroupExists(enemyFaction, el.group) ? el.group : group;
        if (el.kind === "mounted-patrol") {
          const vehicle = MOD_VEHICLES[el.vehicle] || faction?.vehicles?.[el.vehicle] ? el.vehicle : faction?.patrolVehicleKeys?.[0] ?? "";
          return { ...el, group: g, vehicle };
        }
        return { ...el, group: g };
      }),
    };
  });
}

const normRotation = (r: unknown): number => ((Math.round(+(r as number)) % 360) + 360) % 360 || 0;

/** First placement (map-click UX since 2026-08-19): just the spawn point AT
 * the clicked spot + one arsenal crate 14 m north of it (outside the 10 m
 * display circle). Everything else — more crates/spawn points, vehicles, the
 * FARP — is added via its own map-click placement from the panel. */
export function materializeSpawnAt(x: number, z: number): MissionSpawn {
  return {
    placed: true,
    x,
    z,
    farp: false,
    farpPos: { x, z, rotation: 0 },
    spawnPoints: [{ id: freshSpawnElemId(), x, z, denied: [] }],
    crates: [{ id: freshSpawnElemId(), x, z: +(z + 14).toFixed(1), rotation: 0 }],
    vehicles: [],
  };
}

/** Bring a save's spawn up to the positioned shape. Legacy saves (derived
 * layout + bundle yaw) are baked: element world pos = anchor +
 * rotateLocal(local, oldYaw), element rotation = oldYaw + layout yaw — the
 * exact transform the old rendering applied, so elements land where the user
 * last saw them. Defensive on every field; never throws (see migrate()). */
function migrateSpawn(raw: unknown): MissionSpawn {
  const sp = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, fb: number) => (Number.isFinite(+(v as number)) ? +(v as number) : fb);
  const ox = num(sp.x, 0);
  const oz = num(sp.z, 0);
  if (!Array.isArray(sp.crates)) {
    // Legacy shape { placed, x, z, yaw, farp, vehicles: [{type}] }
    const yaw = normRotation(sp.yaw);
    const legacyVeh = (Array.isArray(sp.vehicles) ? sp.vehicles : []).filter(
      (v): v is { type: string } => !!v && typeof (v as { type?: unknown }).type === "string"
    );
    const { items } = layoutSpawnBundle({ farp: !!sp.farp, vehicles: legacyVeh });
    const world = (it: { x: number; z: number; yaw: number }) => {
      const [dx, dz] = rotateLocal(it.x, it.z, yaw);
      return { x: +(ox + dx).toFixed(1), z: +(oz + dz).toFixed(1), rotation: (yaw + (it.yaw ?? 0)) % 360 };
    };
    const crateIt = items.find((i) => i.kind === "crate")!;
    const spIt = items.find((i) => i.kind === "spawnPoint")!;
    const spw = world(spIt);
    return {
      placed: !!sp.placed,
      x: ox,
      z: oz,
      farp: !!sp.farp,
      farpPos: { x: ox, z: oz, rotation: yaw },
      spawnPoints: [{ id: freshSpawnElemId(), x: spw.x, z: spw.z, denied: [] }],
      crates: [{ id: freshSpawnElemId(), ...world(crateIt) }],
      vehicles: items
        .filter((i) => i.kind === "vehicle")
        .map((i) => ({ id: freshSpawnElemId(), type: i.type!, ...world(i) })),
    };
  }
  // Modern shape: sanitize coords/rotations, backfill ids and missing objects.
  const fp = (sp.farpPos && typeof sp.farpPos === "object" ? sp.farpPos : {}) as Record<string, unknown>;
  // Spawn points: accept the multi-point array, or wrap the pre-feature
  // single spawnPoint object into a one-element list.
  const rawPts = Array.isArray(sp.spawnPoints)
    ? sp.spawnPoints
    : sp.spawnPoint && typeof sp.spawnPoint === "object"
      ? [sp.spawnPoint]
      : [];
  const spawnPoints = rawPts
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .slice(0, 8)
    .map((p) => ({
      id: String(p.id ?? freshSpawnElemId()),
      x: num(p.x, ox),
      z: num(p.z, oz),
      denied: Array.isArray(p.denied) ? p.denied.map(String) : [],
    }));
  if (!spawnPoints.length) {
    spawnPoints.push({ id: freshSpawnElemId(), x: +(ox + 14).toFixed(1), z: +(oz - 6).toFixed(1), denied: [] });
  }
  const crates = (sp.crates as unknown[])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({
      id: String(c.id ?? freshSpawnElemId()),
      x: num(c.x, ox),
      z: num(c.z, oz),
      rotation: normRotation(c.rotation),
    }));
  if (!crates.length) crates.push({ id: freshSpawnElemId(), x: +(ox + 14).toFixed(1), z: +(oz + 8).toFixed(1), rotation: 0 });
  return {
    placed: !!sp.placed,
    x: ox,
    z: oz,
    farp: !!sp.farp,
    farpPos: { x: num(fp.x, ox), z: num(fp.z, oz), rotation: normRotation(fp.rotation) },
    spawnPoints,
    crates,
    vehicles: (Array.isArray(sp.vehicles) ? sp.vehicles : [])
      .filter(
        (v): v is Record<string, unknown> =>
          !!v && typeof v === "object" && typeof (v as { type?: unknown }).type === "string"
      )
      .map((v) => ({
        id: String(v.id ?? freshSpawnElemId()),
        type: String(v.type),
        x: num(v.x, ox),
        z: num(v.z, oz),
        rotation: normRotation(v.rotation),
      })),
  };
}

/** Scrub spawn-point deny lists against the CURRENT squad list: dedupe, drop
 * unknown squad ids, and re-allow any squad that ended up denied on EVERY
 * point (deterministic un-stranding on the first point — also guarantees a
 * single-point mission's denied list is always empty, which keeps its
 * emission byte-identical to the pre-feature output). Pure, never throws.
 * Called from migrate() and the SpawnPanel delete-point handler. */
export function sanitizeSpawnDenials(pts: SpawnPointDef[], groups: MissionGroup[]): SpawnPointDef[] {
  const ids = new Set(groups.map((g) => g.id));
  const out = pts.map((p) => ({ ...p, denied: [...new Set(p.denied)].filter((d) => ids.has(d)) }));
  for (const g of groups) {
    if (out.length && out.every((p) => p.denied.includes(g.id))) {
      out[0] = { ...out[0], denied: out[0].denied.filter((d) => d !== g.id) };
    }
  }
  return out;
}

export function newMission(): Mission {
  const m: Mission = {
    version: 1,
    displayName: "My Mission",
    author: "",
    terrain: "arland",
    playableFaction: "US",
    playableSubfaction: "US_Army",
    enemyFaction: "USSR",
    enemyGroupSets: ["USSR_Army"],
    mods: [],
    briefing: { situation: "", objectives: "", threats: "", extra: [] },
    time: defaultMissionTime(),
    arsenal: defaultArsenal("US", "US_Army"),
    coreArsenalApplied: CORE_ARSENAL_ITEMS.map((i) => i.ref),
    kitEdits: {},
    groups: [],
    preGame: defaultPreGame(),
    arty: defaultArty(),
    aiArty: defaultAiArty(),
    thumbnail: null,
    spawn: {
      placed: false,
      x: 0,
      z: 0,
      farp: false,
      farpPos: { x: 0, z: 0, rotation: 0 },
      spawnPoints: [{ id: freshSpawnElemId(), x: 0, z: 0, denied: [] }],
      crates: [],
      vehicles: [],
    },
    zones: [],
    markers: [],
    sectors: [],
    lines: [],
    objectives: [],
    props: [],
    guids: { addon: mintGuid(), world: mintGuid(), missionConf: mintGuid(), thumbnail: mintGuid() },
    guidsName: "",
  };
  m.guidsName = missionIds(m).name;
  return m;
}

/** GUIDs stay stable across re-exports of the SAME mission (so a published
 * addon can be regenerated in place), but a mission renamed since its guids
 * were minted is a NEW addon — reusing them gives two missions the same
 * resource GUIDs and they collide in the game's resource database. Call at
 * export time; persist the result if a new object comes back. */
export function freshenGuids(m: Mission): Mission {
  const name = missionIds(m).name;
  if (m.guidsName === name) return m;
  return {
    ...m,
    guidsName: name,
    guids: { addon: mintGuid(), world: mintGuid(), missionConf: mintGuid(), thumbnail: mintGuid() },
  };
}

const LS_KEY = "ts-mission-builder-v1";

type LegacyMission = Mission & { enemyGroupSet?: string; squadMode?: unknown; loadouts?: unknown };

export function sanitizeMission(raw: Mission): Mission {
  try {
    const clone = structuredClone(raw) as LegacyMission;
    if (!clone || typeof clone !== "object" || clone.version !== 1) {
      return newMission();
    }
    return migrate(clone).mission;
  } catch {
    return newMission();
  }
}

export function loadMission(): Mission {
  if (typeof window === "undefined") return newMission();
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return newMission();
    const m = JSON.parse(raw) as LegacyMission;
    if (m.version !== 1) return newMission();
    return migrate(m).mission;
  } catch {
    return newMission();
  }
}

/** Bring a parsed save up to the current shape. Shared by loadMission (browser
 * storage) and parseMissionJson (imported file) so a mission built in an older
 * build behaves identically whichever door it comes through. Additive only —
 * it defaults missing fields and never throws on unknown ones (see the
 * write-back in page.tsx: anything that bails to newMission() here would
 * overwrite the user's save). */
function migrate(m: LegacyMission): { mission: Mission; convertedSimpleSquads: boolean } {
  // Hidden mods (MODS[id].hidden — registry kept for CLI spikes, nothing
  // offered in the UI): a save still pointing at one falls back to vanilla,
  // exactly like disabling the mod. The enemy side re-defaults its group
  // sets below; vehicle modules re-default via the per-module backfill.
  const hiddenMod = (fk: string) => {
    const mod = factionMeta(fk).mod;
    return !!(mod && MODS[mod]?.hidden);
  };
  const prevPlayable = { faction: m.playableFaction, subfaction: m.playableSubfaction };
  let playableReset = false;
  if (hiddenMod(m.playableFaction)) {
    m.playableFaction = "US";
    m.playableSubfaction = "US_Army";
    playableReset = true;
    if (Array.isArray(m.spawn?.vehicles)) m.spawn.vehicles = [];
  }
  if (hiddenMod(m.enemyFaction)) {
    m.enemyFaction = "USSR";
    m.enemyGroupSets = ["USSR_Army"];
    for (const zn of m.zones ?? []) for (const mod of zn.modules ?? []) if (mod.vehicles) mod.vehicles = [];
  }
  if (!m.enemyGroupSets?.length) {
    m.enemyGroupSets = [m.enemyGroupSet ?? FACTIONS[m.enemyFaction]?.defaultGroupSet ?? "USSR_Army"];
    delete m.enemyGroupSet;
  }
  // Drop set keys the registry no longer has (e.g. MEI's subfaction sets
  // collapsed into one "Insurgents" pool); never leave the list empty
  const knownSets = FACTIONS[m.enemyFaction]?.groupSets ?? {};
  m.enemyGroupSets = m.enemyGroupSets.filter((k) => k in knownSets);
  if (!m.enemyGroupSets.length && FACTIONS[m.enemyFaction]?.defaultGroupSet) {
    m.enemyGroupSets = [FACTIONS[m.enemyFaction].defaultGroupSet];
  }
  // Simple slotting was retired (2026-11-27): every mission uses seat-rostered
  // squads. Legacy saves that explicitly used Simple mode (squadMode === "simple")
  // or predate seat rosters (group entries with no slots) keep their squads,
  // names, IDs (for spawn-point deny lists) and seat counts, translated to
  // SL (seat 1) + Riflemen (remaining seats). Explicit Simple saves ignore any
  // stale leftover slots from an earlier Advanced detour so the imported sizes
  // match what Simple mode actually exported.
  const wasSimpleMode = m.squadMode === "simple";
  let convertedSimpleSquads = false;
  delete m.squadMode;
  delete m.loadouts;
  if (!Array.isArray(m.groups) || m.groups.length === 0) {
    m.groups = [];
  } else {
    const seen = new Set<string>();
    m.groups = m.groups.slice(0, 8).map((g) => {
      const rawId = (g as { id?: unknown })?.id;
      const id = typeof rawId === "string" && rawId && !seen.has(rawId) ? rawId : freshGroupId();
      seen.add(id);
      const size = Math.max(1, Math.min(MAX_SQUAD_SLOTS, Math.floor(+g?.size) || 9));
      const existing = wasSimpleMode
        ? []
        : sanitizeSlots((g as { slots?: unknown })?.slots, m.playableFaction, m.playableSubfaction);
      let slots: SquadSlot[];
      if (existing.length) {
        slots = existing;
      } else {
        convertedSimpleSquads = true;
        slots = defaultSlotsForSize(size, m.playableFaction, m.playableSubfaction);
      }
      return {
        id,
        name: String(g?.name ?? ""),
        size: slots.length,
        slots,
      };
    });
    if (playableReset && !convertedSimpleSquads) {
      m.groups = retargetSlots(m.groups, prevPlayable, { faction: m.playableFaction, subfaction: m.playableSubfaction });
    }
  }
  // Mods gate: default old saves to none; if a save somehow uses a mod
  // faction without the mod enabled, enable it rather than break the mission
  if (!Array.isArray(m.mods)) m.mods = [];
  m.mods = m.mods.filter((id) => !MODS[id]?.hidden && !VEHICLE_MODS[id]?.hidden && !EQUIPMENT_MODS[id]?.hidden);
  for (const fk of [m.playableFaction, m.enemyFaction]) {
    const mod = factionMeta(fk).mod;
    if (mod && !m.mods.includes(mod)) m.mods.push(mod);
  }
  // Retired faction vehicles (addon gone from the Workshop) → their vanilla
  // replacement, before the mod rescue/scrub below looks at vehicle keys.
  remapRetiredVehicles(m);
  // Vehicle mods: a save using a modded vehicle without the mod enabled gets
  // the mod enabled (same rescue as factions); content of HIDDEN vehicle
  // mods is scrubbed instead (spawn/zones/objectives — see scrubVehicleMods).
  const usedVehicleMods = new Set<string>();
  for (const v of m.spawn?.vehicles ?? []) {
    const mod = MOD_VEHICLES[v?.type]?.mod;
    if (mod) usedVehicleMods.add(mod);
  }
  for (const zn of m.zones ?? []) {
    for (const md of zn.modules ?? [])
      for (const k of md.vehicles ?? []) {
        const mod = MOD_VEHICLES[k]?.mod;
        if (mod) usedVehicleMods.add(mod);
      }
    // Advanced mounted patrols (elements are sanitized further down)
    for (const el of (Array.isArray(zn.elements) ? zn.elements : []) as Record<string, unknown>[]) {
      const mod = el?.kind === "mounted-patrol" && typeof el.vehicle === "string" ? MOD_VEHICLES[el.vehicle]?.mod : undefined;
      if (mod) usedVehicleMods.add(mod);
    }
  }
  const vehicleRefOwner = new Map(
    Object.values(VEHICLE_MODS).flatMap((vm) => Object.values(vm.vehicles).map((ref) => [ref, vm.id] as const))
  );
  for (const o of m.objectives ?? []) {
    const mod = typeof o?.objectRef === "string" ? vehicleRefOwner.get(o.objectRef) : undefined;
    if (mod) usedVehicleMods.add(mod);
  }
  for (const mod of usedVehicleMods) {
    if (!VEHICLE_MODS[mod]?.hidden && !m.mods.includes(mod)) m.mods.push(mod);
  }
  Object.assign(m, scrubVehicleMods(m, m.mods));
  // Equipment mods (pool-only, e.g. Tactical Flava Turrets): a save whose
  // crate holds one of their items without the mod enabled gets the mod
  // enabled (same rescue as vehicle mods) instead of losing the items in the
  // sanitize below. Items the vanilla pool also owns don't count.
  if (Array.isArray(m.arsenal)) {
    const inCrate = new Set(m.arsenal.map(String));
    const vanillaRefs = new Set(ARSENAL_POOL.map((i) => i.ref));
    for (const em of Object.values(EQUIPMENT_MODS)) {
      if (em.hidden || m.mods.includes(em.id)) continue;
      if ((MOD_ARSENAL_POOLS[em.id] ?? []).some((i) => inCrate.has(i.ref) && !vanillaRefs.has(i.ref))) m.mods.push(em.id);
    }
  }
  // Arsenal Builder arrived after the first saves: default old saves to the
  // baked set; sanitize hand-edited refs against the legal pools (after the
  // mods normalization above — mod items are only legal with the mod enabled).
  m.arsenal = sanitizeArsenal(m.arsenal, m.mods, m.playableFaction, m.playableSubfaction);
  // Core items (ACE Medical epinephrine, 2026-08-25) are in every crate by
  // default: backfill each core ref ONCE into pre-existing saves, tracked in
  // coreArsenalApplied so a deliberate later removal is respected.
  if (!Array.isArray(m.coreArsenalApplied)) m.coreArsenalApplied = [];
  for (const { ref } of CORE_ARSENAL_ITEMS) {
    if (m.coreArsenalApplied.includes(ref)) continue;
    m.coreArsenalApplied.push(ref);
    if (!m.arsenal.includes(ref)) m.arsenal = sortArsenal([...m.arsenal, ref]);
  }
  m.kitEdits = sanitizeKitEdits(m.kitEdits);
  // Old saves lack guidsName: "" never matches a sanitized name, so the
  // next export re-mints — also cures duplicates minted before this field
  // existed (rename-without-reset reused the stored guids verbatim)
  if (typeof m.guidsName !== "string") m.guidsName = "";
  // Thumbnail arrived after the first saves: no photo, and a GUID minted on
  // demand (the .edds/.edds.meta pair needs its own stable resource GUID).
  if (typeof m.thumbnail !== "string") m.thumbnail = null;
  if (!m.guids) m.guids = { addon: mintGuid(), world: mintGuid(), missionConf: mintGuid(), thumbnail: mintGuid() };
  if (!m.guids.thumbnail) m.guids.thumbnail = mintGuid();
  if (!m.briefing.extra) m.briefing.extra = [];
  if (!m.markers) m.markers = [];
  if (!m.sectors) m.sectors = [];
  // Only one AO sector is allowed — drop extras if a save ever holds more
  let seenAo = false;
  m.sectors = m.sectors.filter((s) => {
    if (s.kind !== "ao") return true;
    if (seenAo) return false;
    seenAo = true;
    return true;
  });
  // Lines arrived 2026-10-14: keep well-formed entries, coerce colour/width to
  // the palette, drop non-numeric points and anything left with < 2 points
  m.lines = (Array.isArray(m.lines) ? m.lines : []).flatMap((ln) => {
    if (!ln || typeof ln !== "object") return [];
    const points = (Array.isArray(ln.points) ? ln.points : []).filter(
      (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z)
    );
    if (points.length < 2) return [];
    return [
      {
        id: typeof ln.id === "string" && ln.id ? ln.id : freshLineId(),
        color: LINE_COLORS.some((c) => c.name === ln.color) ? ln.color : DEFAULT_LINE_COLOR,
        width: isLineWidth(ln.width) ? ln.width : DEFAULT_LINE_WIDTH,
        points: points.map((p) => ({ x: p.x, z: p.z })),
      },
    ];
  });
  // Objectives arrived after the first saves; sanitize hand-edited entries
  // (known type, numeric coords, string texts, radius clamped by type)
  if (!Array.isArray(m.objectives)) m.objectives = [];
  m.objectives = m.objectives
    .filter(
      (o) =>
        o &&
        (o.type === "hvt" || o.type === "clear" || o.type === "reach" || o.type === "destroy" || o.type === "deliver") &&
        typeof o.x === "number" &&
        typeof o.z === "number"
    )
    .map((o) => ({
      id: String(o.id ?? `o${Math.random().toString(36).slice(2)}`),
      type: o.type,
      x: o.x,
      z: o.z,
      radius: objectiveRadius(o.type, o.radius),
      // objectRef-less destroy/deliver can't generate — default the target
      objectRef:
        o.type === "destroy"
          ? String(o.objectRef || DEFAULT_DESTROY_OBJECT)
          : o.type === "deliver"
            ? String(o.objectRef || DEFAULT_DELIVER_VEHICLE)
            : undefined,
      delivery:
        o.type === "deliver" && typeof o.delivery?.x === "number" && typeof o.delivery?.z === "number"
          ? { x: o.delivery.x, z: o.delivery.z }
          : o.type === "deliver"
            ? null
            : undefined,
      deliveryRadius: o.type === "deliver" ? deliveryRadiusClamp(o.deliveryRadius) : undefined,
      taskTitle: String(o.taskTitle ?? ""),
      taskDesc: String(o.taskDesc ?? ""),
    }));
  // Props arrived after the first saves; sanitize hand-edited entries.
  // Unknown refs (catalogue changed) backfill DEFAULT_PROP — keeps the
  // user's placement; defense is dropped where the category doesn't allow it.
  if (!Array.isArray(m.props)) m.props = [];
  m.props = m.props
    .filter((p) => p && typeof p.x === "number" && typeof p.z === "number")
    .map((p) => {
      const ref = PROPS.some((e) => e.ref === p.ref) ? String(p.ref) : DEFAULT_PROP;
      const entry = PROPS.find((e) => e.ref === ref);
      const canDefend = !!PROP_CATEGORIES.find((c) => c.key === entry?.cat)?.defense;
      return {
        id: String(p.id ?? `p${Math.random().toString(36).slice(2)}`),
        ref,
        x: p.x,
        z: p.z,
        rotation: ((Math.round(+p.rotation) % 360) + 360) % 360 || 0,
        defense: canDefend && p.defense === true,
        defenseSizes: (() => {
          if (!canDefend || !Array.isArray(p.defenseSizes)) return undefined;
          const s = p.defenseSizes.filter((v) => v === "small" || v === "medium" || v === "large");
          return s.length ? s : undefined;
        })(),
      };
    });
  // Start time + date (2026-10-26): old saves get the default (noon,
  // 20 Aug 1989); hand-edited values are clamped like the generator does.
  m.time = clampMissionTime(m.time);
  // Pre-game lobby (2026-12-17): saves from before the setting get the default; hand-edited values are clamped
  {
    const p = (m.preGame && typeof m.preGame === "object" ? m.preGame : {}) as Partial<PreGameLobby>;
    const d = defaultPreGame();
    const min = Math.round(Number(p.autoStartMin));
    m.preGame = { enabled: typeof p.enabled === "boolean" ? p.enabled : d.enabled, autoStartMin: Number.isFinite(min) ? Math.min(PRE_GAME_AUTO_START_MAX, Math.max(0, min)) : d.autoStartMin };
  }
  if (!m.arty) m.arty = defaultArty();
  // Early builds shipped invented defaults (60/40/40); if the user never
  // touched artillery, silently swap in the prefab-matching counts.
  if (
    !m.arty.enabled &&
    m.arty.he.on && m.arty.he.count === 60 &&
    m.arty.smoke.on && m.arty.smoke.count === 40 &&
    m.arty.illum.on && m.arty.illum.count === 40
  ) {
    m.arty = defaultArty();
  }
  // Enemy AI artillery arrived after the first saves: rebuild field-by-field
  // with clamps so a hand-edited save can't smuggle bad values into the layer.
  {
    const a = (m.aiArty && typeof m.aiArty === "object" ? m.aiArty : {}) as Partial<AiArtillery>;
    const st = a.stopTrigger;
    m.aiArty = {
      enabled: a.enabled === true,
      rounds: Math.min(100000, Math.max(1, Math.floor(+(a.rounds as number)) || 60)),
      strikeChance: Math.max(5, Math.min(100, Math.round(((+(a.strikeChance as number)) || 60) / 5) * 5)),
      cooldownMin: Math.min(60, Math.max(1, Math.floor(+(a.cooldownMin as number)) || 10)),
      stopTrigger:
        st && typeof st === "object" && Number.isFinite(+st.x) && Number.isFinite(+st.z)
          ? { x: +st.x, z: +st.z, radius: stopTriggerRadius(st.radius) }
          : null,
    };
  }
  // Individual spawn element placement (2026-08-18): legacy derived-layout
  // saves get their bundle yaw baked into per-element positions/rotations.
  m.spawn = migrateSpawn(m.spawn);
  // Deny lists reference squad ids — scrub against the normalized groups
  // (also re-allows any squad a hand-edited save denied everywhere).
  m.spawn.spawnPoints = sanitizeSpawnDenials(m.spawn.spawnPoints, m.groups);
  // Mounted-patrol/QRF-mounted modules gained per-zone vehicle selection;
  // default old saves. QRF modules: sanitize origins (array, max 3).
  for (const zn of m.zones) {
    for (const mod of zn.modules) {
      if (
        (mod.type === "TS_ScenarioFrameworkPluginMountedPatrol" ||
          mod.type === "TS_ScenarioFrameworkPluginQRFMounted") &&
        !mod.vehicles?.length
      ) {
        mod.vehicles = FACTIONS[m.enemyFaction]?.patrolVehicleKeys.slice(0, 1) ?? [];
      }
      if (
        mod.type === "TS_ScenarioFrameworkPluginQRFFoot" ||
        mod.type === "TS_ScenarioFrameworkPluginQRFMounted"
      ) {
        mod.origins = (Array.isArray(mod.origins) ? mod.origins : [])
          .filter((o) => typeof o?.x === "number" && typeof o?.z === "number")
          .slice(0, 3);
      }
    }
    // Advanced AI placement (2026-09-21): normalise hand-placed elements;
    // undefined when none so untouched saves stay byte-identical.
    const bannedVehicle = (k: string) => {
      const mod = MOD_VEHICLES[k]?.mod;
      return !!mod && (!m.mods.includes(mod) || !!VEHICLE_MODS[mod]?.hidden);
    };
    const elements = sanitizeZoneElements(zn.elements, m.enemyFaction, bannedVehicle);
    if (elements) zn.elements = elements;
    else delete zn.elements;
  }
  // Custom zone entity names (2026-10-21): invalid/duplicate ones are dropped
  // (the zone falls back to Area<N>); saves without names are untouched.
  sanitizeZoneNames(m.zones);
  return { mission: m, convertedSimpleSquads };
}

/* ----- mission file (.json) — the browser-agnostic save/handoff path -----
 * The addon export needs showDirectoryPicker (Chrome/Edge only), so a Firefox
 * user can build a mission but never get it out. These two move the mission
 * itself: save to a file anywhere, load it anywhere. */

export function missionFileName(m: Mission): string {
  return `${missionIds(m).dirName}.tsmission.json`;
}

/** Download the mission as a .json file. Deliberately a plain Blob + <a
 * download> — no File System Access API — so this works in every browser. */
export function downloadMissionJson(m: Mission) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(m, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = missionFileName(m);
  // Firefox only fires the download for an anchor that's in the document, and
  // revoking too early cancels it there — hence the append + deferred revoke.
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 0);
}

/** Parse a .json save from downloadMissionJson. Throws a translatable message
 * on anything that isn't one of our missions — the shape gate matters because
 * migrate() dereferences these fields, and a half-applied import would land in
 * the live mission (and from there into localStorage). */
export function parseMissionJson(text: string): { mission: Mission; convertedSimpleSquads: boolean } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Not a mission file.");
  }
  const m = raw as LegacyMission;
  if (
    !m ||
    typeof m !== "object" ||
    m.version !== 1 ||
    typeof m.displayName !== "string" ||
    typeof m.briefing !== "object" ||
    m.briefing === null ||
    typeof m.spawn !== "object" ||
    m.spawn === null ||
    !Array.isArray(m.zones)
  ) {
    throw new Error("Not a mission file.");
  }
  return migrate(m);
}

export function saveMission(m: Mission) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(m));
  } catch {
    // storage full/blocked — non-fatal
  }
}

/** Sanitized identifiers derived from the display name. */
export function missionIds(m: Mission) {
  const compact = m.displayName.replace(/[^A-Za-z0-9]+/g, "") || "TSMission";
  const underscored = m.displayName.trim().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "TS_Mission";
  return { addonId: compact, dirName: underscored, name: underscored };
}
