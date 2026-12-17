// Kit data: what each playable loadout REALLY carries, as the engine spawns it,
// plus the helpers of the loadout editor. Files in /public/data/kits are
// written by generator/tools/loadout-harvest (one Workbench run per faction
// mod; see that tool's header). They are fetched on demand — ~100 KB per
// faction, and only the kit view / export need them.
//
// Why harvested and not read from the prefab: entries that do not fit are
// dropped at spawn, slots pre-fill themselves, and sizes/capacities have engine
// defaults the prefab text does not show (spike 2026-12-17). The fit rules
// themselves live in generator/kitModel.mjs (shared with the generator tools).
import {
  baselineContents,
  checkContainer,
  checkKit,
  effectiveContents,
  equipmentKey,
  gearKey,
  isNoopKitEdit,
  kitContainers,
  kitEmission,
  kitEquipment,
  kitGear,
  kitWeapons,
  pruneKitEdit,
  resolveKit,
  weaponKey,
  withArsenalItems,
  withArsenals,
  type KitArsenalFile,
  type KitGearOption,
  type KitDataFile,
  type KitEdit,
  type KitItemRecord,
  type KitLookup,
  type KitPlan,
  type KitSlotNode,
  type KitStorageNode,
} from "mission-gen";
import { arsenalPoolByRef, type Mission } from "@/lib/mission";
import type { Lang } from "@/lib/i18n";

export type KitFile = KitDataFile;
export type KitItem = KitItemRecord;
type KitIndex = {
  version: 1;
  factions: Record<string, { file: string; set: string; kits: number; aliasOf?: string }>;
  sets: Record<string, { harvested: string; note?: string }>;
  /** mods with an item pool of their own: what a kit of another set can take when the mod is ticked */
  arsenals?: Record<string, { file: string }>;
};
/** What the loadout editor works on: the faction's kits plus every item the mission's mods offer. */
export type KitData = { file: KitFile; pool: KitItem[] };

let indexPromise: Promise<KitIndex | null> | null = null;
const filePromises = new Map<string, Promise<KitFile | null>>();
const poolPromises = new Map<string, Promise<KitItem[]>>();
const arsenalPromises = new Map<string, Promise<KitArsenalFile | null>>();
const kitData = new Map<string, KitData>();
const fetchJson = <T,>(url: string): Promise<T | null> =>
  fetch(url)
    .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
    .catch(() => null);

/** Kit data for a playable faction, or null when it has not been harvested. */
export async function loadKitFile(faction: string): Promise<KitFile | null> {
  indexPromise ??= fetchJson<KitIndex>("/data/kits/index.json");
  const index = await indexPromise;
  const entry = index?.factions[faction];
  if (!entry) return null;
  if (!filePromises.has(entry.file)) filePromises.set(entry.file, fetchJson<KitFile>(`/data/kits/${entry.file}`));
  return filePromises.get(entry.file)!;
}

/** Every pool item the kit's own harvest run measured: the vanilla + core
 * pool and the faction mod's own pool, with that mod loaded (a mod can change
 * a vanilla item's type, so tables are per set). */
function loadSetItems(set: string): Promise<KitItem[]> {
  if (!poolPromises.has(set)) poolPromises.set(set, fetchJson<{ items: KitItem[] }>(`/data/kits/items-${set}.json`).then((f) => f?.items ?? []));
  return poolPromises.get(set)!;
}

/** Kit data for the mission's players with the items of every ENABLED mod:
 * the faction's own set, plus the arsenal of each mod ticked on the Mission
 * tab that has an item pool of its own (arsenal-<mod>.json, fetched only
 * then). A ticked mod is treated as loaded, so what it changes in the base
 * game (RHS re-types vanilla magazines) applies too. The result is cached per
 * faction + mod list: the kit model memoises its option tables per file
 * object. null = the faction has no harvested data. */
export async function loadKitData(faction: string, mods: string[]): Promise<KitData | null> {
  indexPromise ??= fetchJson<KitIndex>("/data/kits/index.json");
  const index = await indexPromise;
  const entry = index?.factions[faction];
  const base = await loadKitFile(faction);
  if (!entry || !base) return null;
  const ids = Object.keys(index?.arsenals ?? {}).filter((id) => id !== entry.set && mods.includes(id));
  for (const id of ids) if (!arsenalPromises.has(id)) arsenalPromises.set(id, fetchJson<KitArsenalFile>(`/data/kits/${index!.arsenals![id].file}`));
  const arsenals = (await Promise.all(ids.map((id) => arsenalPromises.get(id)!))).filter((a): a is KitArsenalFile => !!a);
  const key = `${entry.file}|${arsenals.map((a) => a.set).join(",")}`;
  if (!kitData.has(key)) {
    const records = withArsenalItems(await loadSetItems(entry.set), arsenals);
    kitData.set(key, {
      file: withArsenals(base, arsenals),
      // never offered: nc = the engine did not put the item into a large pack at all; g = gear with its
      // own storage (pouches, vests, packs, clothing), which the engine does not place reliably as loose cargo
      pool: records.filter((i) => i.v >= 0 && !i.nc && !i.g),
    });
  }
  return kitData.get(key)!;
}

/** ref → item record over the kit file's own items and the addable pool. */
export function kitLookup(file: KitFile, pool: KitItem[]): KitLookup {
  const table = new Map<string, KitItem>();
  for (const it of pool) table.set(it.r, it);
  for (const it of file.items) if (!table.has(it.r)) table.set(it.r, it);
  return (ref) => table.get(ref);
}

/** A kit is editable once its harvest carries the prefab's entry GUIDs (the
 * edited prefab has to blank every inherited entry by GUID). */
export const kitEditable = (file: KitFile | null | undefined, kitRef: string) => !!file?.kits[kitRef]?.e;

/** Generator input for every edited kit a seat uses: { base, blank, entries }.
 * Throws with a readable message when an edit no longer fits (e.g. the kit data
 * was re-harvested after a mod update and a pouch shrank). */
export async function editedKitPlans(m: Mission): Promise<(KitPlan & { base: string })[]> {
  const used = new Set(m.groups.flatMap((g) => (g.slots ?? []).map((s) => s.loadout)).filter(Boolean));
  const edited = [...used].filter((ref) => m.kitEdits[ref] && Object.keys(m.kitEdits[ref]).length);
  if (!edited.length) return [];
  const data = await loadKitData(m.playableFaction, m.mods);
  if (!data) return [];
  const { file } = data;
  const lookup = kitLookup(file, data.pool);
  const out: (KitPlan & { base: string })[] = [];
  for (const ref of edited) {
    if (!kitEditable(file, ref)) continue;
    // items of a mod that has been switched off since are left out, as in the Loadouts tab
    const edit = pruneKitEdit(file, ref, m.kitEdits[ref], lookup);
    if (isNoopKitEdit(file, ref, edit)) continue;
    const plan = kitEmission(file, ref, edit, lookup);
    if (plan) out.push({ base: ref, ...plan });
  }
  return out;
}

// ---- view model -------------------------------------------------------------

export type KitLine = { ref: string; name: string; count: number; weight: number };
export type KitWeapon = { slot: string; item: KitLine; attachments: KitLine[] };
/** The read-only half of the kit view: what the character wears and wields.
 * Containers and their contents come from the kit model (kitContainers /
 * checkKit), which also applies the mission's edits. */
export type KitView = {
  gear: { slot: string; item: KitLine }[];
  weapons: KitWeapon[];
  /** the character's own equipment slots (binoculars, watch) */
  equipment: { slot: string; item: KitLine }[];
  totalWeight: number;
};

const basename = (ref: string) => ref.split("/").pop()!.replace(/\.et$/, "");
const humanize = (ref: string) => basename(ref).replace(/_/g, " ").replace(/\s+/g, " ").trim();

/** Arsenal-pool name first (weapon variants are disambiguated there), then the
 * harvested in-game name, then the prefab file name. */
export function kitItemName(item: KitItem | undefined, ref: string, lang: Lang): string {
  const pool = arsenalPoolByRef.get(ref) as { name: string; nameRu?: string } | undefined;
  if (pool) return (lang === "ru" && pool.nameRu) || pool.name;
  return (lang === "ru" && item?.nr) || item?.n || humanize(ref);
}

/** Weight of one carried instance (a loaded magazine weighs more than its shell). */
export const carriedWeight = (item: KitItem | undefined) => (item ? Math.max(0, item.tw ?? item.w) : 0);
export const carriedVolume = (item: KitItem | undefined) => (item ? Math.max(0, item.v, item.ev ?? 0, item.tv ?? 0, item.rv ?? 0) : 0);

const isClass = (file: KitFile, st: KitStorageNode, re: RegExp) => re.test(file.classes[st.c] ?? "");
const WORN = /^SCR_CharacterInventoryStorageComponent$/;
const WEAPONS = /^EquipedWeaponStorageComponent$/;
const ATTACHMENTS = /WeaponAttachmentsStorageComponent$/;
const FIXED_SLOTS = /EquipmentStorageComponent$/;

export function buildKitView(file: KitFile, kitRef: string, lang: Lang, edit?: KitEdit): KitView | null {
  // with the edit's gear and weapon swaps applied: a swapped piece comes as its donor kit carries it
  const root = resolveKit(file, kitRef, edit);
  if (!root) return null;
  const filled = (st: KitStorageNode) => st.n.filter((x) => x.i !== undefined);
  const isLeaf = (node: KitSlotNode) => !node.s || node.s.every((st) => filled(st).length === 0);
  /** Weight of one node with everything inside it. */
  const weightOf = (node: KitSlotNode): number => {
    const own = node.i === undefined ? undefined : file.items[node.i];
    if (own && isLeaf(node)) return carriedWeight(own);
    let sum = own ? Math.max(0, own.w) : 0;
    for (const st of node.s ?? []) for (const x of filled(st)) sum += weightOf(x);
    return sum;
  };
  const line = (node: KitSlotNode): KitLine => {
    const it = file.items[node.i!];
    return { ref: it.r, name: kitItemName(it, it.r, lang), count: 1, weight: weightOf(node) };
  };
  /** Collapse identical prefabs into "3 × …" rows, keeping first-seen order. */
  const group = (nodes: KitSlotNode[]): KitLine[] => {
    const out = new Map<string, KitLine>();
    for (const n of nodes) {
      const l = line(n);
      const prev = out.get(l.ref);
      if (prev) {
        prev.count++;
        prev.weight += l.weight;
      } else out.set(l.ref, l);
    }
    return [...out.values()];
  };

  const view: KitView = { gear: [], weapons: [], equipment: [], totalWeight: weightOf(root as KitSlotNode) };
  for (const st of root.s ?? []) {
    if (isClass(file, st, WORN)) {
      for (const slot of filled(st)) {
        // worn rows show the garment's own weight; its contents are listed under Carried
        view.gear.push({ slot: slot.k ?? "", item: { ...line(slot), weight: Math.max(0, file.items[slot.i!].w) } });
      }
    } else if (isClass(file, st, WEAPONS)) {
      for (const slot of filled(st)) {
        const attachments = (slot.s ?? [])
          .filter((s) => isClass(file, s, ATTACHMENTS))
          .flatMap(filled)
          // handguards, stocks and other fixed furniture are not in any pool
          .filter((x) => arsenalPoolByRef.has(file.items[x.i!].r));
        view.weapons.push({ slot: slot.k ?? "", item: line(slot), attachments: group(attachments) });
      }
    } else if (isClass(file, st, FIXED_SLOTS)) {
      for (const slot of filled(st)) view.equipment.push({ slot: slot.k ?? "", item: line(slot) });
    }
  }
  return view;
}

/** Tidy a container's edited contents back into the kit's sparse edit map:
 * contents equal to what the game gives are dropped, an empty map becomes undefined. */
export function withContainerEdit(
  edit: KitEdit | undefined,
  path: string,
  baseline: { c: string[]; s: string[] },
  next: { c: string[]; s: string[] },
): KitEdit | undefined {
  const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
  const out: KitEdit = { ...(edit ?? {}) };
  const entry = { ...(same(baseline.c, next.c) ? {} : { c: next.c }), ...(same(baseline.s, next.s) ? {} : { s: next.s }) };
  if (Object.keys(entry).length) out[path] = entry;
  else delete out[path];
  return Object.keys(out).length ? out : undefined;
}

/** Swap the weapon in one weapon slot (option.ref "" = nothing there). Only the weapon changes: what
 * the pouches hold is left alone. */
export function withWeaponSwap(file: KitFile, kitRef: string, edit: KitEdit | undefined, slot: string, option: KitGearOption): KitEdit | undefined {
  const next: KitEdit = { ...(edit ?? {}) };
  const base = kitWeapons(file, kitRef, undefined)?.find((w) => w.slot === slot)?.base ?? "";
  if (option.ref === base) delete next[weaponKey(slot)];
  else next[weaponKey(slot)] = { g: option.ref, ...(option.from ? { from: option.from } : {}) };
  return Object.keys(next).length ? next : undefined;
}

/** Change what one of the character's own equipment slots holds (option.ref "" = nothing). */
export function withEquipmentSwap(file: KitFile, kitRef: string, edit: KitEdit | undefined, slot: string, option: KitGearOption): KitEdit | undefined {
  const next: KitEdit = { ...(edit ?? {}) };
  const base = kitEquipment(file, kitRef, undefined)?.find((x) => x.slot === slot)?.base ?? "";
  if (option.ref === base) delete next[equipmentKey(slot)];
  else next[equipmentKey(slot)] = { g: option.ref, ...(option.from ? { from: option.from } : {}) };
  return Object.keys(next).length ? next : undefined;
}

/** Swap the gear worn in one slot (option.ref "" = wear nothing there). Each container of the new piece
 * keeps what the old piece held at the same place (root, or the same pouch slot) when all of it still
 * fits; otherwise it starts with the packing of the kit the piece comes from. */
export function withGearSwap(
  file: KitFile,
  kitRef: string,
  edit: KitEdit | undefined,
  slot: string,
  option: KitGearOption,
  lookup: KitLookup,
): KitEdit | undefined {
  // "Vest/Vest_X.et/MagPouch/Pouch_Y.et" → "MagPouch": the pouch slot names, without the prefab files
  const place = (path: string) => path.split("/").filter((_, i) => i >= 2 && i % 2 === 0).join("/");
  const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
  const held = new Map((kitContainers(file, kitRef, edit) ?? []).filter((c) => c.wornSlot === slot).map((c) => [place(c.path), effectiveContents(c, edit)]));
  const next: KitEdit = { ...(edit ?? {}) };
  for (const key of Object.keys(next)) if (key.startsWith(slot + "/")) delete next[key];
  const base = kitGear(file, kitRef, undefined)?.find((g) => g.slot === slot)?.base ?? "";
  if (option.ref === base) delete next[gearKey(slot)];
  else next[gearKey(slot)] = { g: option.ref, ...(option.from ? { from: option.from } : {}) };
  for (const c of (kitContainers(file, kitRef, next) ?? []).filter((x) => x.wornSlot === slot)) {
    const old = held.get(place(c.path));
    const shipped = baselineContents(c);
    if (!old || (same(old.c, shipped.c) && same(old.s, shipped.s))) continue;
    if (checkContainer(c, old, lookup).issues.length) continue;
    next[c.path] = { ...(same(old.c, shipped.c) ? {} : { c: old.c }), ...(same(old.s, shipped.s) ? {} : { s: old.s }) };
  }
  // the weight limit of a vest counts its pouches: drop what the whole-kit check still refuses
  for (const r of checkKit(file, kitRef, next, lookup)?.containers ?? []) if (r.container.wornSlot === slot && r.issues.length) delete next[r.container.path];
  return Object.keys(next).length ? next : undefined;
}
