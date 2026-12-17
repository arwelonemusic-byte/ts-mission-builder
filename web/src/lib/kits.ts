// Kit data: what each playable loadout REALLY carries, as the engine spawns it.
// Files in /public/data/kits are written by generator/tools/loadout-harvest
// (Workbench run per faction mod; see that tool's header). They are fetched on
// demand — the data is ~100 KB per faction and only the kit view needs it.
//
// Why harvested and not read from the prefab: entries that do not fit are
// dropped at spawn, slots pre-fill themselves, and sizes/capacities have engine
// defaults the prefab text does not show (spike 2026-12-17).
import { arsenalPoolByRef } from "@/lib/mission";
import type { Lang } from "@/lib/i18n";

/** One prefab seen in a kit. v = volume cm³, w = own weight kg, tw/tv = weight /
 * volume of a full leaf instance when it differs (a loaded magazine). */
export type KitItem = { r: string; v: number; w: number; d: number[] | null; t: string; n?: string; nr?: string; tw?: number; tv?: number };
export type KitSlot = { k?: string; i?: number; s?: KitStorage[] };
/** cap = [max volume, dim x, dim y, dim z, max weight (-1 = no limit)], p = purpose flags */
export type KitStorage = { c: number; cap: [number, number, number, number, number]; p: number; n: KitSlot[] };
export type KitFile = {
  version: 1;
  faction: string;
  set: string;
  harvested: string;
  classes: string[];
  items: KitItem[];
  kits: Record<string, { s?: KitStorage[] }>;
};
type KitIndex = {
  version: 1;
  factions: Record<string, { file: string; set: string; kits: number; aliasOf?: string }>;
  sets: Record<string, { harvested: string; note?: string }>;
};

let indexPromise: Promise<KitIndex | null> | null = null;
const filePromises = new Map<string, Promise<KitFile | null>>();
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

// ---- view model -------------------------------------------------------------

export type KitLine = { ref: string; name: string; count: number; weight: number };
export type KitWeapon = { item: KitLine; attachments: KitLine[] };
export type KitContainer = {
  key: string;
  /** the container itself (jacket, pouch, backpack…) */
  item: KitLine;
  /** worn slot the container belongs to ("Vest" for the vest and for each of its pouches) */
  parentSlot: string | null;
  /** cargo capacity, null when the container only has fixed slots */
  capacity: { usedVolume: number; maxVolume: number; usedWeight: number; maxWeight: number } | null;
  /** loose cargo */
  items: KitLine[];
  /** items held by fixed slots (canteen, flashlight, a typed magazine pouch) */
  attached: KitLine[];
};
export type KitView = {
  gear: { slot: string; item: KitLine }[];
  weapons: KitWeapon[];
  equipment: KitLine[];
  containers: KitContainer[];
  totalWeight: number;
};

const basename = (ref: string) => ref.split("/").pop()!.replace(/\.et$/, "");
const humanize = (ref: string) => basename(ref).replace(/_/g, " ").replace(/\s+/g, " ").trim();

/** Arsenal-pool name first (weapon variants are disambiguated there), then the
 * harvested in-game name, then the prefab file name. */
export function kitItemName(item: KitItem, lang: Lang): string {
  const pool = arsenalPoolByRef.get(item.r) as { name: string; nameRu?: string } | undefined;
  if (pool) return (lang === "ru" && pool.nameRu) || pool.name;
  return (lang === "ru" && item.nr) || item.n || humanize(item.r);
}

const isClass = (file: KitFile, st: KitStorage, re: RegExp) => re.test(file.classes[st.c] ?? "");
const WORN = /^SCR_CharacterInventoryStorageComponent$/;
const WEAPONS = /^EquipedWeaponStorageComponent$/;
const ATTACHMENTS = /WeaponAttachmentsStorageComponent$/;
const PARTS = /NodeStorageComponent$/;
const FIXED_SLOTS = /EquipmentStorageComponent$/;
const CARGO = /(Universal|Filtered)InventoryStorageComponent$/;

export function buildKitView(file: KitFile, kitRef: string, lang: Lang): KitView | null {
  const root = file.kits[kitRef];
  if (!root) return null;
  const filled = (st: KitStorage) => st.n.filter((x) => x.i !== undefined);
  const isLeaf = (node: KitSlot) => !node.s || node.s.every((st) => filled(st).length === 0);
  /** Weight of one node with everything inside it. */
  const weightOf = (node: KitSlot): number => {
    const own = node.i === undefined ? 0 : file.items[node.i];
    if (own && isLeaf(node)) return Math.max(0, own.tw ?? own.w);
    let sum = own ? Math.max(0, own.w) : 0;
    for (const st of node.s ?? []) for (const x of filled(st)) sum += weightOf(x);
    return sum;
  };
  const line = (node: KitSlot): KitLine => {
    const it = file.items[node.i!];
    return { ref: it.r, name: kitItemName(it, lang), count: 1, weight: weightOf(node) };
  };
  /** Collapse identical prefabs into "3 × …" rows, keeping first-seen order. */
  const group = (nodes: KitSlot[]): KitLine[] => {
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

  const view: KitView = { gear: [], weapons: [], equipment: [], containers: [], totalWeight: weightOf(root) };

  const collect = (node: KitSlot, parentSlot: string | null, key: string) => {
    const cargo: KitSlot[] = [];
    const attached: KitSlot[] = [];
    let capacity: KitContainer["capacity"] = null;
    for (const st of node.s ?? []) {
      if (isClass(file, st, PARTS)) continue;
      if (isClass(file, st, CARGO)) {
        const items = filled(st);
        cargo.push(...items);
        // capacity 1 = "no cargo space" (an assembled vest's root); skip the bar
        if (st.cap[0] > 1) {
          const usedVolume = items.reduce((s, x) => s + (file.items[x.i!].tv ?? Math.max(0, file.items[x.i!].v)), 0);
          capacity = { usedVolume, maxVolume: st.cap[0], usedWeight: items.reduce((s, x) => s + weightOf(x), 0), maxWeight: st.cap[4] };
        }
      } else if (isClass(file, st, FIXED_SLOTS)) attached.push(...filled(st));
    }
    if (capacity || cargo.length || attached.length) {
      view.containers.push({ key, item: line(node), parentSlot, capacity, items: group(cargo), attached: group(attached) });
    }
    // pouches and other parts the clothing is built from
    for (const st of node.s ?? []) {
      if (!isClass(file, st, PARTS)) continue;
      filled(st).forEach((part, n) => collect(part, parentSlot, `${key}/${part.k ?? n}`));
    }
  };

  for (const st of root.s ?? []) {
    if (isClass(file, st, WORN)) {
      for (const slot of filled(st)) {
        const slotName = slot.k ?? "";
        // worn rows show the garment's own weight; its contents are listed under Carried
        view.gear.push({ slot: slotName, item: { ...line(slot), weight: Math.max(0, file.items[slot.i!].w) } });
        collect(slot, slotName, slotName);
      }
    } else if (isClass(file, st, WEAPONS)) {
      for (const slot of filled(st)) {
        const attachments = (slot.s ?? [])
          .filter((s) => isClass(file, s, ATTACHMENTS))
          .flatMap(filled)
          // handguards, stocks and other fixed furniture are not in any pool
          .filter((x) => arsenalPoolByRef.has(file.items[x.i!].r));
        view.weapons.push({ item: line(slot), attachments: group(attachments) });
      }
    } else if (isClass(file, st, FIXED_SLOTS)) {
      view.equipment.push(...group(filled(st)));
    }
  }
  return view;
}
