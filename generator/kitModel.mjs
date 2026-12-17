// Kit model: editing what a loadout carries, validated against the rules the
// ENGINE applies at spawn (Workbench spike 2026-12-17). Pure functions over the
// harvested kit data (web/public/data/kits, see tools/loadout-harvest), shared
// by the web editor and the generator's verification tooling.
//
// Engine rules encoded here:
//  - an item that does not fit its target is DROPPED, never moved elsewhere;
//  - cargo bag: Σ volume ≤ capacity, each item's sorted dims ≤ the bag's max
//    item dims, Σ weight ≤ max weight — with the LARGEST volume and size ever
//    observed for an item, because the engine's own figure varies with where the
//    item lands (see volumeOf);
//  - fixed slots: one item each, the slot's type filter must contain the item's
//    CommonItemType, a slot the gear pre-fills itself is never free;
//  - a slot storage sitting next to a cargo storage that is smaller than the
//    item rejects it (ALICE vest root canteen slots);
//  - entries reach a container only by its exact slot path — no descent into
//    pouches, no fallback;
//  - a storage of a class this model does not edit that answers plain deposits
//    can take an item meant for the gear's cargo (Bundeswehr 0.3.0 patch slots),
//    so the types its slots accept are never added to that cargo.
//
// A kit edit is sparse: { [containerPath]: { c?: refs[], s?: refs[] } } — c =
// loose cargo, s = items held by fixed slots. A container that is not listed
// keeps what the game gives it.
//
// Worn gear (stage 3): { ["@" + wornSlot]: { g: gearRef | "", from?: kitRef } }
// puts another kit's gear into that slot ("" = nothing). The replacement is
// always a piece some kit of the SAME data file wears in the SAME slot, and its
// whole subtree (pouches, slots, pre-fills, shipped contents) is taken from that
// donor kit as the engine reported it — so every rule above keeps working on
// engine-observed data, and the donor's packing is the swapped gear's baseline.
// Container edits are keyed by path, so the ones written for the old gear simply
// stop applying (and apply again when the gear is swapped back).

const CARGO = /(Universal|Filtered)InventoryStorageComponent$/;
const SLOTS = /EquipmentStorageComponent$/;
const KNOWN_SLOTS = /^(SCR|RHS)_EquipmentStorageComponent$/; // classes the engine verification covered
const PARTS = /NodeStorageComponent$/;
const WORN = /^SCR_CharacterInventoryStorageComponent$/;

const fileOf = (ref) => String(ref).split("/").pop();
// The engine does not book one fixed volume per item: an item sized by its dimensions (SizeSetupStrategy
// Size) is booked at either its raw declared/default volume or the product of its dimensions when a
// character spawns — the same patch took 1 cm3 in one jacket and 100 cm3 in another. So the model counts
// the LARGEST value ever observed: the in-storage volume (v), what a pack booked for it through the real
// spawn path (ev), its standalone total (tv) and its raw standalone volume (rv). That can refuse an edit
// the engine would accept, never the reverse.
const volumeOf = (item) => Math.max(0, item.v ?? 0, item.ev ?? 0, item.tv ?? 0, item.rv ?? 0);
const weightOf = (item) => Math.max(0, item.tw ?? item.w);

export const gearKey = (slot) => "@" + slot;
const wornSlots = (file, root) => (root.s ?? []).filter((st) => WORN.test(file.classes[st.c] ?? "")).flatMap((st) => st.n);
const wornRef = (file, x) => (x && x.i !== undefined ? file.items[x.i].r : "");

/** The kit's tree with the edit's gear swaps applied (the tree itself when there are none).
 * A swap that cannot be resolved against the data (unknown slot, nobody wears that gear there) is ignored. */
export function resolveKit(file, kitRef, edit) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  const want = new Map();
  for (const [key, v] of Object.entries(edit ?? {})) {
    if (!key.startsWith("@") || !v || typeof v.g !== "string") continue;
    const slot = key.slice(1);
    const own = wornSlots(file, root).find((x) => (x.k ?? "") === slot);
    if (!own || wornRef(file, own) === v.g) continue;
    if (v.g === "") { want.set(slot, { k: own.k }); continue; }
    const wears = (r) => wornSlots(file, r).find((x) => (x.k ?? "") === slot && wornRef(file, x) === v.g) ?? null;
    let donor = v.from && file.kits[v.from] ? wears(file.kits[v.from]) : null;
    if (!donor) for (const r of Object.values(file.kits)) { donor = wears(r); if (donor) break; }
    if (donor) want.set(slot, { ...donor, k: own.k });
  }
  if (!want.size) return root;
  return { ...root, s: root.s.map((st) => (WORN.test(file.classes[st.c] ?? "") ? { ...st, n: st.n.map((x) => want.get(x.k ?? "") ?? x) } : st)) };
}

/** Worn slots of the kit after the edit: [{ slot, ref ("" = empty), base (what the kit ships), swapped }]. */
export function kitGear(file, kitRef, edit) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  const now = wornSlots(file, resolveKit(file, kitRef, edit));
  return wornSlots(file, root).map((x, n) => { const base = wornRef(file, x), ref = wornRef(file, now[n]); return { slot: x.k ?? "", ref, base, swapped: ref !== base }; });
}

const gearOptionsCache = new WeakMap();
/** What each worn slot can be swapped to: every distinct piece some kit of this file wears in that slot
 * (from = the first kit wearing it, whose packing the piece arrives with), plus "" when a kit leaves the
 * slot empty. → [{ slot, base, options: [{ ref, from, kits }] }], options in first-seen order. */
export function kitGearOptions(file, kitRef) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  let bySlot = gearOptionsCache.get(file);
  if (!bySlot) {
    bySlot = new Map();
    for (const [ref, r] of Object.entries(file.kits)) for (const x of wornSlots(file, r)) {
      const slot = x.k ?? ""; const g = wornRef(file, x);
      if (!bySlot.has(slot)) bySlot.set(slot, new Map());
      const opts = bySlot.get(slot);
      if (!opts.has(g)) opts.set(g, { ref: g, from: g ? ref : undefined, kits: 0 });
      opts.get(g).kits++;
    }
    gearOptionsCache.set(file, bySlot);
  }
  return wornSlots(file, root).map((x) => ({ slot: x.k ?? "", base: wornRef(file, x), options: [...(bySlot.get(x.k ?? "")?.values() ?? [])] }));
}

/** Editable containers of a kit in tree order, or null for an unknown kit.
 * path = the TargetStorage slot path the engine addresses the container by.
 * edit (optional) = the kit's edit, for its gear swaps. */
export function kitContainers(file, kitRef, edit) {
  const root = resolveKit(file, kitRef, edit);
  if (!root) return null;
  const cls = (st) => file.classes[st.c] ?? "";
  const out = [];
  const visit = (node, path, wornSlot) => {
    const storages = node.s ?? [];
    const cargoSt = storages.filter((st) => CARGO.test(cls(st)));
    // capacity ≤ 1 = "no cargo space" (an assembled vest's root storage)
    const bagSt = cargoSt.find((st) => st.cap[0] > 1 && st.p & 1) ?? null;
    // fixed = cargo the gear's own prefab puts there (a rocket rucksack's two rounds): it survives the
    // blanking of the character's entries, so it can be neither removed nor replaced and always takes its space
    const cargoRefs = (pre) => bagSt.n.filter((x) => x.i !== undefined && !!x.pf === pre).map((x) => file.items[x.i].r);
    // A storage outside the cargo / equipment-slot / node families that also answers plain deposits
    // (purpose bit 1) competes with the cargo for an entry aimed at the gear: Bundeswehr 0.3.0's
    // BWAR_PatchStorageComponent on the combat shirts (purpose 1 and 65) put 8 of 21 patches meant for the
    // shirt's pocket onto its sleeve slots, with no pattern the list order explains. The types such a
    // storage's slots accept are therefore never ADDED to that cargo (what the game ships there stays
    // valid); a slot without a type filter accepts anything, so it closes the cargo to every addition.
    // The same class with purpose 64 (the short jackets) left 46 of 46 patches in the cargo.
    let diverted = null;
    for (const st of storages) {
      const c = cls(st);
      if (CARGO.test(c) || SLOTS.test(c) || PARTS.test(c) || !(st.p & 1)) continue;
      diverted ??= [];
      for (const x of st.n) { if (x.f?.length) diverted.push(...x.f); else diverted.push("*"); }
    }
    const bag = bagSt
      ? { volume: bagSt.cap[0], dims: bagSt.cap.slice(1, 4), weight: bagSt.cap[4], items: cargoRefs(false), fixed: cargoRefs(true), ...(diverted ? { diverted: [...new Set(diverted)] } : {}) }
      : null;
    // cargo sitting in a storage entries cannot address (never seen so far)
    const stray = cargoSt.filter((st) => st !== bagSt).flatMap((st) => st.n.filter((x) => x.i !== undefined).map((x) => file.items[x.i].r));
    const nestCap = cargoSt.length ? cargoSt[0].cap[0] : null;
    const slots = [];
    // A mod's own slot storage class follows rules no engine run has confirmed (a Bundeswehr magazine
    // pouch has two slots but holds one magazine). Such a storage never holds more items than the game
    // put there, and a slot without a type filter keeps only what the game put there.
    const slotCaps = {}; let group = -1;
    for (const st of storages) {
      if (!SLOTS.test(cls(st))) continue;
      group++;
      const known = KNOWN_SLOTS.test(cls(st));
      if (!known) slotCaps[group] = st.n.filter((x) => x.i !== undefined && !x.pf).length;
      // deposit-capable slot storage on gear without a bag takes plain entries
      // (RHS typed pouches); otherwise it needs TargetPurpose 64
      const mode = st.p & 1 && !bag ? "default" : st.p & 64 ? "64" : null;
      // A cargo storage that also answers purpose 64 and comes first takes the item meant for the slot
      // (a flashlight for a vest's flashlight slot ended up in the vest's cargo). Such a slot keeps only
      // what the game itself put there.
      const shadowed = !!bagSt && (bagSt.p & 64) !== 0 && storages.indexOf(bagSt) < storages.indexOf(st);
      for (const x of st.n) {
        slots.push({
          name: x.k ?? "",
          types: x.f ? (x.f.length || known ? x.f : null) : x.k ? null : [], // null = filter unknown
          group,
          prefilled: !!x.pf,
          item: x.i !== undefined ? file.items[x.i].r : null,
          mode: shadowed && x.i === undefined ? null : mode,
        });
      }
    }
    if (bag || slots.length || stray.length) out.push({ path, wornSlot, item: file.items[node.i].r, bag, slots, slotCaps, nestCap, stray });
    for (const st of storages) {
      if (!PARTS.test(cls(st))) continue;
      for (const x of st.n) if (x.i !== undefined) visit(x, `${path}/${x.k ?? ""}/${fileOf(file.items[x.i].r)}`, wornSlot);
    }
  };
  for (const st of root.s ?? []) {
    if (!WORN.test(cls(st))) continue;
    for (const x of st.n) if (x.i !== undefined) visit(x, `${x.k ?? ""}/${fileOf(file.items[x.i].r)}`, x.k ?? "");
  }
  return out;
}

/** What the game gives a container before any edit. */
export function baselineContents(container) {
  return { c: container.bag ? [...container.bag.items] : [], s: container.slots.filter((s) => s.item && !s.prefilled).map((s) => s.item) };
}

/** Contents after the edit (edit = the kit's sparse edit map, may be undefined). */
export function effectiveContents(container, edit) {
  const base = baselineContents(container);
  const e = edit?.[container.path];
  return { c: Array.isArray(e?.c) ? e.c : base.c, s: Array.isArray(e?.s) ? e.s : base.s };
}

/** True when the whole kit edit — gear and contents — changes nothing. */
export function isNoopKitEdit(file, kitRef, edit) {
  const gear = kitGear(file, kitRef, edit);
  if (!gear) return true;
  return gear.every((g) => !g.swapped) && isNoopEdit(kitContainers(file, kitRef, edit), edit);
}

/** True when the edit changes no container's contents (so it can be dropped from the mission). */
export function isNoopEdit(containers, edit) {
  const same = (a, b) => a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
  return containers.every((c) => { const b = baselineContents(c), e = effectiveContents(c, edit); return same(b.c, e.c) && same(b.s, e.s); });
}

function dimsFit(item, max) {
  // same caution for the size: every axis takes the larger of the declared dimensions (d) and the ones
  // the item reported inside a pack (cd)
  if (!max) return true;
  const sorted = (x) => (x ? [...x].sort((p, q) => p - q) : null);
  const d = sorted(item.d), cd = sorted(item.cd), b = sorted(max);
  if (!d && !cd) return true;
  return b.every((limit, i) => Math.max(d?.[i] ?? 0, cd?.[i] ?? 0) <= limit + 1e-3);
}

/** Is every item of `part` also in `whole` (counting duplicates)? */
function isSubMultiset(part, whole) {
  const left = [...whole];
  for (const ref of part) { const i = left.indexOf(ref); if (i < 0) return false; left.splice(i, 1); }
  return true;
}

/** Can `item` sit in `slot` of `container`? (free/occupied is the caller's business) */
export function slotAccepts(container, slot, item, ref) {
  if (slot.prefilled || !slot.mode) return false;
  if (slot.types === null) return baselineContents(container).s.includes(ref); // unknown filter: only what the game put there
  if (slot.types.length && !slot.types.includes(item.t || "NONE")) return false;
  // slot storage next to a cargo storage smaller than the item rejects it (capacity 0 = no such check)
  if (container.nestCap !== null && container.nestCap > 0 && Math.max(0, item.v) > container.nestCap + 1e-3) return false;
  return true;
}

/** Assigns slot items to free slots (bipartite matching). Returns slot index per item, -1 = no slot. */
function assignSlots(container, refs, lookup) {
  const free = container.slots.map((s, i) => ({ s, i })).filter(({ s }) => !s.prefilled && s.mode);
  const options = refs.map((ref) => { const item = lookup(ref); return item ? free.filter(({ s }) => slotAccepts(container, s, item, ref)).map(({ i }) => i) : []; });
  const owner = new Map(); // slot index → item index
  const tryPlace = (n, seen) => {
    for (const slot of options[n]) {
      if (seen.has(slot)) continue;
      seen.add(slot);
      if (!owner.has(slot) || tryPlace(owner.get(slot), seen)) { owner.set(slot, n); return true; }
    }
    return false;
  };
  // most constrained first, so a picky item is not starved by a flexible one
  const order = refs.map((_, n) => n).sort((a, b) => options[a].length - options[b].length);
  for (const n of order) tryPlace(n, new Set());
  const result = refs.map(() => -1);
  const used = {};
  for (const [slot, n] of [...owner].sort((a, b) => a[0] - b[0])) {
    const g = container.slots[slot].group, cap = container.slotCaps?.[g];
    if (cap !== undefined && (used[g] ?? 0) >= cap) continue; // over the storage's proven count: no slot
    used[g] = (used[g] ?? 0) + 1;
    result[n] = slot;
  }
  return result;
}

/** Validates one container's contents. lookup(ref) → item record {v,w,d,t,tv,tw} | undefined.
 * extraWeight = what else hangs on this gear (kg): the engine's weight limit counts everything inside the
 * entity — its cargo, the items in its own slots, and its pouches with their contents (checkKit passes
 * the pouches' share; the slots are counted here).
 * issues: [{ kind: "unknown"|"no-cargo"|"too-big"|"diverted"|"volume"|"weight"|"no-slot"|"stray", ref? }] */
export function checkContainer(container, contents, lookup, extraWeight = 0) {
  const issues = [];
  let usedVolume = 0, usedWeight = 0;
  // What the game itself put there, or any part of it, always fits: the engine placed the whole set, and
  // the cautious numbers above must not turn a shipped pouch into an error.
  const proven = isSubMultiset(contents.c, container.bag ? container.bag.items : []);
  // items beyond what the game ships in this cargo: only those can be taken by a competing storage
  const shipped = container.bag ? [...container.bag.items] : [];
  for (const ref of contents.c) {
    const item = lookup(ref);
    if (!item) { issues.push({ kind: "unknown", ref }); continue; }
    if (!container.bag) { issues.push({ kind: "no-cargo", ref }); continue; }
    if (!proven && !dimsFit(item, container.bag.dims)) issues.push({ kind: "too-big", ref });
    const at = shipped.indexOf(ref);
    if (at >= 0) shipped.splice(at, 1);
    else if (container.bag.diverted && (container.bag.diverted.includes("*") || container.bag.diverted.includes(item.t || "NONE"))) issues.push({ kind: "diverted", ref });
    usedVolume += volumeOf(item);
    usedWeight += weightOf(item);
  }
  for (const ref of container.bag?.fixed ?? []) { const item = lookup(ref); if (item) { usedVolume += volumeOf(item); usedWeight += weightOf(item); } }
  if (container.bag) {
    if (proven) usedVolume = Math.min(usedVolume, container.bag.volume);
    else {
      if (usedVolume > container.bag.volume + 1e-3) issues.push({ kind: "volume" });
      const slotWeight = [...contents.s, ...container.slots.filter((s) => s.item && s.prefilled).map((s) => s.item)].reduce((n, ref) => n + (lookup(ref) ? weightOf(lookup(ref)) : 0), 0);
      if (container.bag.weight >= 0 && usedWeight + slotWeight + extraWeight > container.bag.weight + 1e-6) issues.push({ kind: "weight" });
    }
  }
  const assignment = assignSlots(container, contents.s, lookup);
  contents.s.forEach((ref, n) => { if (!lookup(ref)) issues.push({ kind: "unknown", ref }); else if (assignment[n] < 0) issues.push({ kind: "no-slot", ref }); });
  if (container.stray.length) issues.push({ kind: "stray" });
  return { usedVolume, usedWeight, issues, assignment };
}

/** Would one more `ref` fit? where = "c" (cargo) | "s" (fixed slot). extraWeight: see checkContainer. */
export function canAdd(container, contents, where, ref, lookup, extraWeight = 0) {
  const next = where === "c" ? { c: [...contents.c, ref], s: contents.s } : { c: contents.c, s: [...contents.s, ref] };
  return checkContainer(container, next, lookup, extraWeight).issues.length === 0;
}

/** Weight (kg) of everything attached below a container: each pouch itself and what it holds.
 * contentsOf(path) → the pouch's contents { c, s }. */
export function hangingWeight(containers, container, contentsOf, lookup) {
  const w = (ref) => (lookup(ref) ? weightOf(lookup(ref)) : 0);
  let sum = 0;
  for (const d of containers) {
    if (!d.path.startsWith(container.path + "/")) continue;
    const c = contentsOf(d.path);
    sum += Math.max(0, lookup(d.item)?.w ?? 0) + [...c.c, ...c.s, ...(d.bag?.fixed ?? []), ...d.slots.filter((s) => s.item && s.prefilled).map((s) => s.item)].reduce((n, ref) => n + w(ref), 0);
  }
  return sum;
}

/** Whole-kit check. Returns { ok, containers: [{ container, contents, usedVolume, usedWeight, issues }] }. */
export function checkKit(file, kitRef, edit, lookup) {
  const containers = kitContainers(file, kitRef, edit);
  if (!containers) return null;
  const all = new Map(containers.map((c) => [c.path, effectiveContents(c, edit)]));
  const rows = containers.map((container) => {
    const contents = all.get(container.path);
    const extraWeight = hangingWeight(containers, container, (p) => all.get(p), lookup);
    return { container, contents, extraWeight, ...checkContainer(container, contents, lookup, extraWeight) };
  });
  return { ok: rows.every((r) => r.issues.length === 0), containers: rows };
}

/** Emission plan for an edited kit: every inherited InitialInventoryItems member
 * is blanked by GUID and the complete contents are appended as fresh entries
 * (cargo, then slot items in slot order so the engine's first-fit lands each
 * one). Returns null for an unknown kit; throws on an invalid edit. */
export function kitEmission(file, kitRef, edit, lookup) {
  const check = checkKit(file, kitRef, edit, lookup);
  if (!check) return null;
  if (!check.ok) {
    const bad = check.containers.find((r) => r.issues.length);
    throw new Error(`Kit ${fileOf(kitRef)}: ${bad.container.path} — ${bad.issues.map((i) => i.kind + (i.ref ? ` ${fileOf(i.ref)}` : "")).join(", ")}`);
  }
  const entries = [];
  for (const { container, contents, assignment } of check.containers) {
    if (contents.c.length) entries.push({ target: container.path, items: [...contents.c] });
    const bySlot = contents.s.map((ref, n) => ({ ref, slot: assignment[n] })).sort((a, b) => a.slot - b.slot);
    for (const mode of ["64", "default"]) {
      const items = bySlot.filter((x) => container.slots[x.slot].mode === mode).map((x) => x.ref);
      if (items.length) entries.push(mode === "64" ? { target: container.path, purpose: 64, items } : { target: container.path, items });
    }
  }
  // gear = the worn slots the edit changes, as LoadoutSlotInfo overrides ("" empties the slot)
  const gear = kitGear(file, kitRef, edit).filter((g) => g.swapped).map((g) => ({ slot: g.slot, prefab: g.ref }));
  return { blank: [...(file.kits[kitRef].e ?? [])], entries, ...(gear.length ? { gear } : {}) };
}

/** Expected contents per container path after the edit — what the engine should
 * report for the emitted prefab (verification tooling). */
export function expectedContents(file, kitRef, edit) {
  const out = {};
  for (const c of kitContainers(file, kitRef, edit) ?? []) {
    const e = effectiveContents(c, edit);
    out[c.path] = { c: [...e.c, ...(c.bag?.fixed ?? [])].sort(), s: [...e.s, ...c.slots.filter((s) => s.item && s.prefilled).map((s) => s.item)].sort() };
  }
  return out;
}
