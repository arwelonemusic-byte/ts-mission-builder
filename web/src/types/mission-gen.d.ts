declare module "mission-gen" {
  export const TERRAINS: Record<
    string,
    {
      label: string;
      parent: string;
      nav: string[];
      dependencies?: string[];
      parentHasPerceptionManager?: boolean;
      parentHasAIWorld?: boolean;
      parentHasRadioManager?: boolean;
    }
  >;
  export const FACTIONS: Record<
    string,
    {
      /** Vanilla factions: FactionManager_Editor member instance GUID */
      entryGuid?: string;
      /** Mod factions: faction .conf resource ref (new FactionManager member) */
      confRef?: string;
      /** MODS key when the faction comes from a mod */
      mod?: string;
      /** Vanilla faction key this faction is a reskin-alias of (e.g. MEI → USSR) */
      aliasOf?: string;
      /** Factions with no enemy-side content: playable side only, never enemy
       *  (US_DESERT — a pure reskin alias of US) */
      playableOnly?: boolean;
      /** Alias factions only: enabling their mod while the players are the
       *  base faction switches the playable side to this entry (camo packs) */
      defaultWhenEnabled?: boolean;
      /** In-game faction keys this faction's conf declares friendly (symmetric!)
       *  — lib.mjs clears the list via member override when the mission pits
       *  such a pair against each other */
      friendlyWith?: string[];
      /** Display label (mod factions; vanilla factions show their key) */
      label?: string;
      callsignGuid: string;
      squadBase: string[];
      squadFifth: string | null;
      spawnPoint: string;
      /** HVT character for Eliminate-HVT objectives when this faction is the enemy */
      hvt?: string;
      riflemen: Record<string, string>;
      loadoutSets: Record<string, { name: string; prefab: string }[]>;
      arsenalItems: { mode: string; ref: string }[];
      /** Optional subfaction-specific arsenal extras (e.g. camo-matched backpacks), keyed like riflemen */
      subfactionArsenalItems?: Record<string, { mode: string; ref: string }[]>;
      vehicles: Record<string, string>;
      vehicleLabels: Record<string, string>;
      patrolVehicleKeys: string[];
      /** Unarmed transport candidates for the same modules ("Unarmed" list in
       *  the UI; empty for factions without unarmed vehicles, e.g. RHS ION) */
      transportVehicleKeys: string[];
      /** Armed keys outside patrolVehicleKeys (spawn-picker Armed chip only, e.g. BWAR's jammer Dingos) */
      armedVehicleKeys?: string[];
      /** Character prefabs for mounted-patrol / vehicle-QRF crews. Required
       *  for every faction (lib.mjs throws on vehicle modules without it) —
       *  always emitted so borrowed/captured vehicles never spawn their
       *  prefab-default (wrong-faction) crews. Concrete prefabs only. */
      patrolCrew?: string[];
      /** Keys that left the registry (their addon left the Workshop): old key
       *  -> its old prefab ref + the replacement key. Flattened into RETIRED_VEHICLES. */
      retiredVehicles?: Record<string, { ref: string; to: string }>;
      /** Vanilla faction whose vehicles the catalogue merge appended (UK → US) */
      vehiclesFrom?: string;
      fortifications: { road: string[]; roadside: string[] };
      defaultGroupSet: string;
      groupSets: Record<
        string,
        {
          label: string;
          sentry: string;
          defense: { ref: string; size: number };
          small: string[];
          medium: string[];
          large: string[];
          /** Groups offered only in Advanced placement; zone modules never pick them */
          advanced?: string[];
        }
      >;
    }
  >;
  export const K: Record<string, unknown>;
  export const MODS: Record<
    string,
    {
      id: string;
      label: string;
      workshopUrl: string;
      dependencies: string[];
      /** Bundled companion addons players must also install (listed in the Important! callout) */
      extraAddons?: { label: string; workshopUrl: string }[];
      /** Not offered in the UI (broken dep chain etc.); saves using it fall back to vanilla */
      hidden?: boolean;
      factions: Record<string, unknown>;
    }
  >;
  /** Vehicle mods: side-agnostic pool contributors (no factions). Enabled
   * mods extend the spawn-vehicle picker, the zone patrol/QRF multiselects
   * and the deliver/destroy pools; deps are usage-derived in lib.mjs. */
  export const VEHICLE_MODS: Record<
    string,
    {
      id: string;
      label: string;
      workshopUrl: string;
      dependencies: string[];
      extraAddons?: { label: string; workshopUrl: string }[];
      hidden?: boolean;
      vehicles: Record<string, string>;
      vehicleLabels: Record<string, string>;
      /** Armed patrol candidates — the zone multiselect's "Armed" group */
      patrolVehicleKeys: string[];
      /** Unarmed candidates — the zone multiselect's "Unarmed" group */
      transportVehicleKeys: string[];
      /** Every armed key incl. livery variants (picker Armed/Unarmed chips);
       * absent = patrolVehicleKeys is the full armed set (Dax). */
      armedVehicleKeys?: string[];
      /** Prefabs renamed by the author under the same GUID: key -> the old ref
       * string saves may still hold; migrate() rewrites it to `vehicles[key]`. */
      movedRefs?: Record<string, string>;
    }
  >;
  /** Equipment mods: addons that only contribute an Arsenal Builder pool
   * (MOD_ARSENAL_POOLS[id]) — no factions, no vehicles. Listed in the Mission
   * tab's "Equipment mods" section; deps join only when the arsenal uses one
   * of the pool's items (lib.mjs). */
  export const EQUIPMENT_MODS: Record<
    string,
    {
      id: string;
      label: string;
      workshopUrl: string;
      dependencies: string[];
      extraAddons?: { label: string; workshopUrl: string }[];
      hidden?: boolean;
    }
  >;
  /** Flat modded-vehicle lookup: key -> { ref, label, mod } */
  export const MOD_VEHICLES: Record<string, { ref: string; label: string; mod: string }>;
  /** Retired faction vehicle keys: old key -> { old ref, replacement key + ref }.
   * migrate() rewrites saves with it so their layouts survive. */
  export const RETIRED_VEHICLES: Record<string, { ref: string; to: string; toRef: string }>;
  export const ZONE_MODULES: {
    type: string;
    label: string;
    kind: "infantry" | "vehicle" | "fortification" | "slotai" | "qrf-foot" | "qrf-vehicle";
    pool?: string;
    sizes?: string[];
    maxBudget?: number;
    noBudget?: boolean;
    /** QRF modules: max user-placed reinforcement origins (spawn anchors) */
    maxOrigins?: number;
  }[];
  export const OBJECTIVE_TYPES: {
    type: "hvt" | "clear" | "reach" | "destroy" | "deliver";
    label: string;
    /** Trigger radius bounds for area types; absent for hvt/destroy/deliver */
    radius?: { min: number; max: number; default: number };
    /** deliver only: delivery-trigger radius bounds */
    deliveryRadius?: { min: number; max: number; default: number };
  }[];
  /** Destroy-object pool: root-destructible prefabs with shipped thumbnails
   * (web/public/icons/prefabs/<thumb>); vehicles are added by the web modal */
  export const DESTROY_OBJECTS: {
    /** stored identity (mission JSON) + thumb/label key — never changes */
    ref: string;
    label: string;
    cat: "comms" | "fuel" | "cache" | "weapons";
    thumb: string;
    /** GM-editable E_ variant actually spawned (lib.mjs resolves at emission) */
    spawnRef?: string;
    /** destruction-re-enable override prefab descriptor (generator-internal) */
    fix?: { guid: string; cls: string; id: string; cmp?: string; body?: string; extra?: string };
  }[];
  /** Prop footprint: full XZ sizes in meters (w = local X, len = local Z,
   * offX/offZ = box-center offset in prefab-local space) or a disc { d } */
  export type PropFootprint = { w: number; len: number; offX?: number; offZ?: number; d?: undefined } | { d: number; w?: undefined; len?: undefined; offX?: undefined; offZ?: undefined };
  export const PROP_CATEGORIES: {
    key: "militaryBase" | "fortification" | "minefield" | "cargo" | "wreck" | "other";
    label: string;
    /** props in this category may carry an enemy defense group */
    defense?: boolean;
  }[];
  export const PROPS: {
    /** stored identity (mission JSON) — E_ variant where vanilla has one */
    ref: string;
    label: string;
    cat: "militaryBase" | "fortification" | "minefield" | "cargo" | "wreck" | "other";
    /** false = no E_ mirror in vanilla: spawns fine but not GM-editable */
    editable?: boolean;
    /** false = never terrain-tilt (vertical structures: antenna masts) */
    tilt?: boolean;
    fp: PropFootprint;
  }[];
  export const DEFAULT_PROP: string;
  /** Arsenal Builder browse pool: full vanilla item catalog (auto-generated by
   * tools/harvest-arsenal-pool.mjs). ref = {GUID}path identity; name/nameRu =
   * real in-game names (nameRu omitted when identical); type/mode = catalog
   * enums (mode "" = engine default, omitted at emission). */
  export type ArsenalPoolEntry = {
    ref: string;
    name: string;
    nameRu?: string;
    factions: string[];
    category: string;
    type: string;
    mode: string;
  };
  export const ARSENAL_POOL: ArsenalPoolEntry[];
  /** Per-mod arsenal pools keyed by MODS id (e.g. "uk") — browse-list entries
   * gated by enabled mods; lib.mjs unions a mod's deps when its items are used */
  export const MOD_ARSENAL_POOLS: Record<string, ArsenalPoolEntry[]>;
  /** Mandatory addons of EVERY generated mission (ACE Medical) — always in
   * addon.gproj deps and the Important! callout, no UI gating */
  export const CORE_ADDONS: { guid: string; label: string; workshopUrl: string }[];
  /** Core-addon items: always browsable in the Arsenal Builder (no mod gating)
   * and baked into every faction's default crate contents */
  export const CORE_ARSENAL_POOL: ArsenalPoolEntry[];
  /** {mode, ref} view of CORE_ARSENAL_POOL (baked-default shape) */
  export const CORE_ARSENAL_ITEMS: { mode: string; ref: string }[];
  /** Advanced AI placement roster (AUTO-GENERATED generator/roster.mjs): every
   * registry group per faction with a label + unit-slot size, and character
   * ROLES (variant prefabs collapsed per subfaction; emission picks one ref).
   * ids: groups "<faction>/<setKey>/<stem>", roles "<faction>/<subfaction-slug>/<label-slug>". */
  export type RosterGroup = { id: string; label: string; labelRu?: string; set: string; setLabel: string; size: number; classes: string[]; refs: string[] };
  export type RosterRole = { id: string; label: string; labelRu?: string; subfaction: string; set: string | null; refs: string[] };
  export const ENEMY_GROUPS: Record<string, RosterGroup[]>;
  export const ENEMY_ROLES: Record<string, RosterRole[]>;
  export function pickVariant(refs: string[], seed: string): string;
  export function rosterFactionsFor(enemyKey: string): string[];
  export function resolveAdvancedGroup(enemyKey: string, groupRef: string, seed: string): string;
  export function resolveAdvancedRole(enemyKey: string, roleRef: string | { refs: string[] }, seed: string): string;
  export function resolvePropDefenseGroup(factionKey: string, groupSetKeys: string | string[] | undefined, sizes: string[] | undefined, ordinal?: number): string;
  export function resolveGroupPool(factionKey: string, groupSetKeys: string | string[] | undefined, sizes: string[]): string[];
  export function resolveSentryPool(factionKey: string, groupSetKeys: string | string[] | undefined): string[];
  export function resolveDefenseGroup(factionKey: string, groupSetKeys: string | string[] | undefined): string;
  export function mintGuid(): string;
  /** Zone (AI area) custom entity names — generator/entityNames.mjs */
  export const ZONE_NAME_MAX: number;
  export function defaultZoneEntityName(index: number): string;
  export function zoneNameError(name: string, index: number, otherNames: string[]): "chars" | "length" | "reserved" | "duplicate" | null;
  /** Loadout editor — generator/kitModel.mjs over the harvested kit data
   * (web/public/data/kits, written by generator/tools/loadout-harvest). */
  /** Measured through the real spawn path (one test character per pool item): ev = cargo space a pack
   * booked for the item, cd = the size it reports inside a pack, nc = it did not go into the pack;
   * g = gear with its own storage (never offered as loose cargo) */
  export type KitItemRecord = { r: string; v: number; w: number; d: number[] | null; t: string; n?: string; nr?: string; tw?: number; tv?: number; ev?: number; rv?: number; cd?: number[]; nc?: 1; g?: 1 };
  export type KitSlotNode = { k?: string; i?: number; f?: string[]; pf?: 1; en?: 0; s?: KitStorageNode[] };
  /** cap = [max volume cm³, dim x, dim y, dim z, max weight kg (-1 = none)], p = purpose flags */
  export type KitStorageNode = { c: number; cap: [number, number, number, number, number]; p: number; n: KitSlotNode[] };
  export type KitDataFile = {
    version: 1;
    faction: string;
    set: string;
    harvested: string;
    classes: string[];
    items: KitItemRecord[];
    /** e = GUIDs of the prefab's inherited InitialInventoryItems members; absent = view only */
    kits: Record<string, { s?: KitStorageNode[]; e?: string[] }>;
    /** the set's arsenal weapons by weapon slot type (primary / secondary / grenade / throwable), each as the
     * engine reports it spawned on its own: what a weapon slot can take besides the weapons kits carry */
    weapons?: Record<string, KitSlotNode[]>;
    /** the set's arsenal gear by worn slot (Hat, Jacket, Vest, Back …), each as the engine reports it
     * spawned on its own: what a worn slot can take besides the gear kits wear */
    gear?: Record<string, KitSlotNode[]>;
    /** the set's pool items for the character's own equipment slots (BinocularSlot, WristwatchSlot) */
    equipment?: Record<string, KitSlotNode[]>;
    /** ids of the other mods whose arsenals withArsenals() merged into this file */
    arsenals?: string[];
  };
  /** One mod's arsenal for kits of OTHER sets (data/kits/arsenal-<mod>.json): pool = indices into items of the
   * mod's own measured items; overrides = indices of base-game items the mod changes once it is loaded; the
   * sections hold the mod's own pieces and the base-game pieces it builds differently. */
  export type KitArsenalFile = {
    version: 1;
    set: string;
    harvested: string;
    classes: string[];
    items: KitItemRecord[];
    pool: number[];
    overrides: number[];
    weapons?: Record<string, KitSlotNode[]>;
    gear?: Record<string, KitSlotNode[]>;
    equipment?: Record<string, KitSlotNode[]>;
  };
  export function withArsenals(file: KitDataFile, arsenals: KitArsenalFile[]): KitDataFile;
  export function withArsenalItems(records: KitItemRecord[], arsenals: KitArsenalFile[]): KitItemRecord[];
  /** The edit without what the kit data cannot resolve (items of a mod that is switched off). */
  export function pruneKitEdit(file: KitDataFile, kitRef: string, edit: KitEdit | undefined, lookup: KitLookup): KitEdit | undefined;
  /** c = loose cargo refs, s = refs held by fixed slots; an absent key keeps the game's contents.
   * Under a key "@<worn slot>" the entry is a gear swap instead: g = the gear prefab ("" = nothing),
   * from = the kit whose packing the gear arrives with. Under "#<weapon slot>" it is a weapon swap of the
   * same shape: g = the weapon prefab ("" = nothing), from = a kit that holds it in that slot; under
   * "%<equipment slot>" what the character's own binocular / watch slot holds. */
  export type KitContainerEdit = { c?: string[]; s?: string[]; g?: string; from?: string };
  export type KitEdit = Record<string, KitContainerEdit>;
  export type KitContainerSlot = { name: string; types: string[] | null; prefilled: boolean; item: string | null; mode: "64" | "default" | null; group: number; /** the slot storage's [volume, x, y, z, weight] limits when it enforces them (a mod's class) */ cap?: number[] | null; /** base-game slot storage: the longest side an item may have, cm */ longest?: number | null };
  export type KitContainerInfo = {
    path: string;
    wornSlot: string;
    item: string;
    bag: { volume: number; dims: number[]; weight: number; items: string[]; fixed: string[]; /** item types a competing storage on the gear takes ("*" = any): never added to this cargo */ diverted?: string[] } | null;
    slots: KitContainerSlot[];
    nestCap: number | null;
    stray: string[];
  };
  export type KitContents = { c: string[]; s: string[] };
  export type KitIssue = { kind: "unknown" | "no-cargo" | "too-big" | "diverted" | "volume" | "weight" | "no-slot" | "stray"; ref?: string };
  export type KitLookup = (ref: string) => KitItemRecord | undefined;
  /** extraWeight = kg hanging on this gear besides its cargo (its pouches and what they hold) */
  export type KitContainerCheck = { container: KitContainerInfo; contents: KitContents; extraWeight: number; usedVolume: number; usedWeight: number; issues: KitIssue[]; assignment: number[] };
  export type KitPlan = { base?: string; blank: string[]; entries: { target: string; purpose?: number; items: string[] }[]; gear?: { slot: string; prefab: string }[]; weapons?: { slot: string; prefab: string }[]; equipment?: { slot: string; prefab: string }[] };
  export type KitGearSlot = { slot: string; ref: string; base: string; swapped: boolean };
  export type KitGearOption = { ref: string; from?: string; kits: number };
  export const gearKey: (slot: string) => string;
  export const weaponKey: (slot: string) => string;
  export const equipmentKey: (slot: string) => string;
  /** The character's own equipment slots by name (the kit prefab fills them through the slot's Prefab). */
  export const EQUIPMENT_SLOTS: Record<string, { kind: "binoculars" | "watch" }>;
  export function kitEquipment(file: KitDataFile, kitRef: string, edit: KitEdit | undefined): KitGearSlot[] | null;
  export function kitEquipmentOptions(file: KitDataFile, kitRef: string): { slot: string; base: string; options: KitGearOption[] }[] | null;
  /** The character's weapon slots by attach-slot name (as the kit data names them). */
  export const WEAPON_SLOTS: Record<string, { kind: "primary" | "primary2" | "sidearm" | "grenade" | "throwable"; type: string; cls: string; guid: string }>;
  export function kitWeapons(file: KitDataFile, kitRef: string, edit: KitEdit | undefined): KitGearSlot[] | null;
  export function kitWeaponOptions(file: KitDataFile, kitRef: string): { slot: string; base: string; options: KitGearOption[] }[] | null;
  export function resolveKit(file: KitDataFile, kitRef: string, edit: KitEdit | undefined): { s?: KitStorageNode[]; e?: string[] } | null;
  export function kitGear(file: KitDataFile, kitRef: string, edit: KitEdit | undefined): KitGearSlot[] | null;
  export function kitGearOptions(file: KitDataFile, kitRef: string): { slot: string; base: string; options: KitGearOption[] }[] | null;
  export function isNoopKitEdit(file: KitDataFile, kitRef: string, edit: KitEdit | undefined): boolean;
  export function kitContainers(file: KitDataFile, kitRef: string, edit?: KitEdit): KitContainerInfo[] | null;
  export function baselineContents(container: KitContainerInfo): KitContents;
  export function effectiveContents(container: KitContainerInfo, edit: KitEdit | undefined): KitContents;
  export function isNoopEdit(containers: KitContainerInfo[], edit: KitEdit | undefined): boolean;
  export function slotAccepts(container: KitContainerInfo, slot: KitContainerSlot, item: KitItemRecord, ref: string): boolean;
  export function checkContainer(container: KitContainerInfo, contents: KitContents, lookup: KitLookup, extraWeight?: number): Omit<KitContainerCheck, "container" | "contents" | "extraWeight">;
  export function canAdd(container: KitContainerInfo, contents: KitContents, where: "c" | "s", ref: string, lookup: KitLookup, extraWeight?: number): boolean;
  export function checkKit(file: KitDataFile, kitRef: string, edit: KitEdit | undefined, lookup: KitLookup): { ok: boolean; containers: KitContainerCheck[] } | null;
  export function kitEmission(file: KitDataFile, kitRef: string, edit: KitEdit | undefined, lookup: KitLookup): KitPlan | null;
  /** Mission start time + date — generator/missionTime.mjs */
  export type MissionTimeInput = { hours: number; minutes: number; day: number; month: number; year: number };
  export const MISSION_YEAR_MIN: number;
  export const MISSION_YEAR_MAX: number;
  export const DEFAULT_MISSION_TIME: MissionTimeInput;
  export function daysInMonth(month: number, year: number): number;
  export function clampMissionTime(t: unknown): MissionTimeInput;
  export function buildMissionFiles(
    mission: unknown,
    options?: { sampleY?: (x: number, z: number) => number }
  ): {
    files: Record<string, string>;
    guids: { addon: string; world: string; missionConf: string; thumbnail: string };
    addonDirName: string;
  };

  export type LayoutItem = {
    kind: "farp" | "crate" | "spawnPoint" | "vehicle";
    index?: number;
    type?: string;
    cls?: "light" | "heavy" | "heli";
    x: number;
    z: number;
    yaw: number;
    w: number;
    len: number;
  };
  export function layoutSpawnBundle(spawn: { farp: boolean; vehicles?: { type: string }[] }): {
    items: LayoutItem[];
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  };
  export function rotateLocal(x: number, z: number, yawDeg: number): [number, number];
  export function itemWorldCorners(
    item: { x: number; z: number; w: number; len: number; yaw?: number },
    originX: number,
    originZ: number,
    yawDeg: number
  ): [number, number][];
  export function vehicleSizeClass(key: string): "light" | "heavy" | "heli";
  /** Pointed-nose vehicle footprint outline (5 points, apex = facing along
   * local +Z). Same signature as itemWorldCorners. */
  export function vehicleWorldOutline(
    item: { x?: number; z?: number; w: number; len: number },
    originX: number,
    originZ: number,
    yawDeg: number
  ): [number, number][];

  // --- Free-placement layer (positioned spawn shape) ---
  export type PositionedSpawn = {
    x: number;
    z: number;
    farp: boolean;
    farpPos?: { x: number; z: number; rotation: number };
    /** Legacy single-point shape — runtime fallback only; new code uses spawnPoints. */
    spawnPoint?: { x: number; z: number };
    spawnPoints?: { id: string; x: number; z: number; denied?: string[] }[];
    crates?: { id: string; x: number; z: number; rotation: number }[];
    vehicles?: { id: string; type: string; x: number; z: number; rotation: number }[];
  };
  export type SpawnElement = {
    kind: "farp" | "crate" | "spawnPoint" | "vehicle";
    key: string;
    id?: string;
    index?: number;
    type?: string;
    cls?: "light" | "heavy" | "heli";
    x: number;
    z: number;
    rotation: number;
    w: number;
    len: number;
  };
  export const ELEMENT_SIZES: Record<"farp" | "crate" | "spawnPoint", { w: number; len: number }>;
  /** FARP interior schematic (map-local meters): cone positions + crate
   * cluster rects — see layout.mjs for the frame convention. */
  export const FARP_DETAIL: {
    cones: [number, number][];
    boxes: { x: number; z: number; w: number; len: number }[];
  };
  export function spawnElements(spawn: PositionedSpawn): SpawnElement[];
  export function spawnElementsBounds(spawn: PositionedSpawn): { minX: number; maxX: number; minZ: number; maxZ: number };
  export function rectsOverlap(
    a: { x: number; z: number; w: number; len: number; rotation?: number },
    b: { x: number; z: number; w: number; len: number; rotation?: number }
  ): boolean;
  export function autoPlaceSpawnElement(
    spawn: PositionedSpawn,
    kind: "crate" | "light" | "heavy" | "heli" | "spawnPoint"
  ): { x: number; z: number; rotation: number };
  // --- Advanced squad mode: slot presets + role → loadout tables (generator/slotPresets.mjs) ---
  export type SlotPresetSlot = { team: "none" | "red" | "blue" | "green" | "yellow"; role: string; name: string };
  export type SlotPreset = { id: string; side: "opfor" | "blufor"; title: { en: string; ru: string }; slots: SlotPresetSlot[] };
  export const SLOT_TEAMS: string[];
  export const SLOT_ROLES: string[];
  export const MAX_SLOTS: number;
  export const SLOT_PRESETS: SlotPreset[];
  export function resolveRoleLoadout(
    faction: string,
    subfaction: string,
    role: string,
  ): { prefab: string; name: string; approximate: boolean } | null;
}
