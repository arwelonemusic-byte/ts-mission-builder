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
// puts another piece of gear into that slot ("" = nothing). The replacement is
// a piece some kit of the SAME data file wears in the SAME slot — its whole
// subtree (pouches, slots, pre-fills, shipped contents) is taken from that
// donor kit as the engine reported it, so the donor's packing is the swapped
// gear's baseline — or one of the set's arsenal pieces for that slot
// (file.gear, each measured by the engine on its own: it arrives with what its
// own prefab puts in it and nothing else). Either way every rule above keeps
// working on engine-observed data.
// Container edits are keyed by path, so the ones written for the old gear simply
// stop applying (and apply again when the gear is swapped back).
//
// Weapons (stage 4): { ["#" + weaponSlot]: { g: weaponRef | "", from?: kitRef } }
// puts another weapon into that weapon slot ("" = nothing). A slot takes any
// weapon of its slot TYPE (the engine's own WeaponSlotType: primary, secondary,
// grenade, throwable — both long-gun slots are "primary"): one some kit of the
// same data file holds in a slot of that type, or one of the set's arsenal
// weapons (file.weapons, each measured by the engine on its own). The weapon
// arrives with the attachments and loaded magazine the engine reported for it.
// Nothing else follows it: magazines and rounds in the pouches stay as they
// are, and matching them is the mission maker's business (user decision
// 2026-12-17: the editor shows engine limits, it does not judge kit sense).

const CARGO = /(Universal|Filtered)InventoryStorageComponent$/;
const SLOTS = /EquipmentStorageComponent$/;
const KNOWN_SLOTS = /^(SCR|RHS)_EquipmentStorageComponent$/; // classes the engine verification covered
const PARTS = /NodeStorageComponent$/;
const WORN = /^SCR_CharacterInventoryStorageComponent$/;
const WEAPONS = /^EquipedWeaponStorageComponent$/;
const EQUIPMENT = /^SCR_EquipmentStorageComponent$/; // on the character itself: binoculars, watch
const fileOf = (ref) => String(ref).split("/").pop();
// what the engine identifies a resource by: its GUID (the path is only a label, and mods spell it differently)
const resourceId = (ref) => (/^\{[0-9A-Fa-f]{16}\}/.test(ref) ? ref.slice(0, 18).toUpperCase() : ref);
// The engine does not book one fixed volume per item: an item sized by its dimensions (SizeSetupStrategy
// Size) is booked at either its raw declared/default volume or the product of its dimensions when a
// character spawns — the same patch took 1 cm3 in one jacket and 100 cm3 in another. So the model counts
// the LARGEST value ever observed: the in-storage volume (v), what a pack booked for it through the real
// spawn path (ev), its standalone total (tv) and its raw standalone volume (rv). That can refuse an edit
// the engine would accept, never the reverse.
const volumeOf = (item) => Math.max(0, item.v ?? 0, item.ev ?? 0, item.tv ?? 0, item.rv ?? 0);
const weightOf = (item) => Math.max(0, item.tw ?? item.w);

export const gearKey = (slot) => "@" + slot;
export const weaponKey = (slot) => "#" + slot;
// The character's weapon slots. A slot is known in the kit data by the name of its attach slot, and every
// supported kit inherits these five from Character_Base.et (all eight harvested sets carry exactly these
// names). type = the slot's WeaponSlotType; cls + guid = the slot's component instance on Character_Base,
// which an edited kit overrides.
export const WEAPON_SLOTS = {
  "0C3DA650B52E120B": { kind: "primary", type: "primary", cls: "CharacterWeaponSlotComponent", guid: "520EA1D2F659CFAB" },
  "0C3DA650B52E127A": { kind: "primary2", type: "primary", cls: "CharacterWeaponSlotComponent", guid: "520EA1D2F659CFB7" },
  "9113A68B4D97E2E6": { kind: "sidearm", type: "secondary", cls: "CharacterWeaponSlotComponent", guid: "520EA1D2F659CFDC" },
  "416B67397BB4F7EE": { kind: "grenade", type: "grenade", cls: "CharacterGrenadeSlotComponent", guid: "520EA1D2F659CE6E" },
  throwable: { kind: "throwable", type: "throwable", cls: "CharacterGrenadeSlotComponent", guid: "5A6CDA0CCF43068E" },
};
export const equipmentKey = (slot) => "%" + slot;
// The character's own equipment slots: the kit prefab fills them through the slot's own Prefab (so they
// are no inventory entries and survive the blanking), and an edited kit overrides that Prefab by slot
// name. Both sit in the SCR_EquipmentStorageComponent {56B49DA9722B635D} nested in Character_Base's
// SCR_CharacterInventoryStorageComponent {520EA1D2DB118DAC}; every harvested kit has exactly these two
// (British kits add an always-empty RadioSlot, which is left alone).
export const EQUIPMENT_SLOTS = { BinocularSlot: { kind: "binoculars" }, WristwatchSlot: { kind: "watch" } };
export const EQUIPMENT_STORAGE = { parentCls: "SCR_CharacterInventoryStorageComponent", parentGuid: "520EA1D2DB118DAC", cls: "SCR_EquipmentStorageComponent", guid: "56B49DA9722B635D", slotCls: "SCR_EquipmentStorageSlot" };
// Slot families an edit can swap. group(slot) = the pool a slot draws from (null = not swappable): a worn
// slot takes gear made for that very slot, a weapon slot anything of its slot type. extra = pieces no kit
// holds (the set's arsenal weapons and gear); empty = "nothing" is offered even when no kit leaves the
// slot empty (true for both since 2026-12-17: the editor does not decide that a soldier needs trousers).
const FAMILIES = {
  "@": { re: WORN, group: (slot) => slot, extra: (file, group) => file.gear?.[group] ?? [], empty: true },
  "#": { re: WEAPONS, group: (slot) => WEAPON_SLOTS[slot]?.type ?? null, extra: (file, group) => file.weapons?.[group] ?? [], empty: true },
  // an equipment slot takes what kits hold in the slot of that name, or a pool item of a type the slot allows
  "%": { re: EQUIPMENT, group: (slot) => (EQUIPMENT_SLOTS[slot] ? slot : null), extra: (file, group) => file.equipment?.[group] ?? [], empty: true },
};
const familyOf = (key) => FAMILIES[key[0]] ?? null;
const heldSlots = (file, root, re) => (root.s ?? []).filter((st) => re.test(file.classes[st.c] ?? "")).flatMap((st) => st.n);
const heldRef = (file, x) => (x && x.i !== undefined ? file.items[x.i].r : "");

const catalogs = new Map(Object.keys(FAMILIES).map((prefix) => [prefix, new WeakMap()]));
/** group → Map(ref → { ref, from (first kit holding it), kits (how many hold it), node }), first-seen order. */
function catalogOf(file, prefix) {
  const cache = catalogs.get(prefix); const family = FAMILIES[prefix];
  let byGroup = cache.get(file);
  if (byGroup) return byGroup;
  byGroup = new Map();
  const pool = (group) => { if (!byGroup.has(group)) byGroup.set(group, new Map()); return byGroup.get(group); };
  for (const [ref, r] of Object.entries(file.kits)) for (const x of heldSlots(file, r, family.re)) {
    const group = family.group(x.k ?? ""); if (group === null) continue;
    const g = heldRef(file, x); const opts = pool(group);
    if (!opts.has(g)) opts.set(g, { ref: g, from: g ? ref : undefined, kits: 0, node: g ? x : null });
    opts.get(g).kits++;
  }
  for (const [group, opts] of byGroup) {
    for (const x of family.extra(file, group)) { const g = heldRef(file, x); if (g && !opts.has(g)) opts.set(g, { ref: g, kits: 0, node: x }); }
    if (family.empty && !opts.has("")) opts.set("", { ref: "", kits: 0, node: null });
  }
  cache.set(file, byGroup);
  return byGroup;
}

/** The kit's tree with the edit's gear and weapon swaps applied (the tree itself when there are none).
 * A swap that cannot be resolved against the data (unknown slot, a piece the data does not know) is ignored. */
/** A faction's kit data with the arsenals of other mods added: the mods ticked on the Mission tab whose items
 * the kit's own harvest run never saw. An arsenal file (written by the harvest tool, one per mod with an item
 * pool) carries the mod's own weapons, worn gear and equipment-slot items as the engine measured them alone,
 * plus what the mod CHANGES in the base game once it is loaded: `overrides` = item records that differ (RHS
 * re-types 43 vanilla magazines, pistols and 40 mm rounds) and, in the sections, vanilla pieces whose make-up
 * differs (8 vanilla rifles get other parts under RHS). A ticked mod counts as loaded: its overrides replace
 * the kit set's records, also on the weapons the kits already hold. Returns the file itself when there is
 * nothing to add, else a new object (cache it: the option tables are memoised per file object). */
export function withArsenals(file, arsenals) {
  if (!file || !arsenals?.length) return file;
  const out = { ...file, classes: [...file.classes], items: [...file.items], arsenals: arsenals.map((a) => a.set) };
  // items are matched by GUID: a mod that overrides a base-game prefab can spell its path differently (RHS has
  // the vanilla RPG-7 with sight as "…_pgo7.et"), and the engine goes by the GUID. The file's own spelling stays.
  const itemAt = new Map(out.items.map((it, i) => [resourceId(it.r), i]));
  const changedWeapons = new Map(); // ref of a base-game weapon the mod builds differently → its node
  for (const a of arsenals) {
    const overrides = new Set(a.overrides ?? []); const own = new Set(a.pool ?? []);
    const cls = a.classes.map((c) => { let i = out.classes.indexOf(c); if (i < 0) { i = out.classes.length; out.classes.push(c); } return i; });
    const itm = a.items.map((it, n) => { let i = itemAt.get(resourceId(it.r)); if (i === undefined) { i = out.items.length; out.items.push(it); itemAt.set(resourceId(it.r), i); } else if (overrides.has(n)) out.items[i] = { ...it, r: out.items[i].r }; return i; });
    const remap = (node) => { const next = { ...node }; if (node.i !== undefined) next.i = itm[node.i]; if (node.s) next.s = node.s.map((st) => ({ ...st, c: cls[st.c], n: st.n.map(remap) })); return next; };
    for (const name of ["weapons", "gear", "equipment"]) {
      if (!a[name]) continue;
      out[name] = { ...(out[name] ?? {}) };
      for (const [group, nodes] of Object.entries(a[name])) {
        const list = [...(out[name][group] ?? [])]; const at = new Map(list.map((x, i) => [resourceId(out.items[x.i].r), i]));
        for (const node of nodes) {
          const ref = resourceId(a.items[node.i].r); const next = remap(node);
          if (at.has(ref)) list[at.get(ref)] = next; else { at.set(ref, list.length); list.push(next); }
          if (name === "weapons" && !own.has(node.i)) changedWeapons.set(ref, next);
        }
        out[name][group] = list;
      }
    }
  }
  if (changedWeapons.size) {
    out.kits = Object.fromEntries(Object.entries(file.kits).map(([ref, root]) => {
      let touched = false;
      const s = (root.s ?? []).map((st) => {
        if (!WEAPONS.test(out.classes[st.c] ?? "")) return st;
        const n = st.n.map((x) => { const o = x.i !== undefined ? changedWeapons.get(resourceId(out.items[x.i].r)) : null; if (!o) return x; touched = true; const next = { ...x, i: o.i }; if (o.s) next.s = o.s; else delete next.s; return next; });
        return { ...st, n };
      });
      return [ref, touched ? { ...root, s } : root];
    }));
  }
  return out;
}
/** The flat list of measured items the editor adds from, for a kit set plus the arsenals of other enabled
 * mods: each mod's own items appended, and the records a mod changes replaced (see withArsenals). */
export function withArsenalItems(records, arsenals) {
  if (!arsenals?.length) return records;
  const out = [...records]; const at = new Map(out.map((it, i) => [resourceId(it.r), i]));
  for (const a of arsenals) {
    for (const n of a.overrides ?? []) { const it = a.items[n]; const i = at.get(resourceId(it.r)); if (i !== undefined) out[i] = { ...it, r: out[i].r }; }
    for (const n of a.pool ?? []) { const it = a.items[n]; if (!at.has(resourceId(it.r))) { at.set(resourceId(it.r), out.length); out.push(it); } }
  }
  return out;
}
/** An edit without what the kit data cannot resolve: items no table knows and swaps to a piece no slot
 * offers. That is what is left of an edit when the mod its items came from is switched off (or dropped an
 * item in an update). Returns the edit itself when nothing had to go. */
export function pruneKitEdit(file, kitRef, edit, lookup) {
  if (!edit || !file?.kits?.[kitRef]) return edit;
  let out = edit; const drop = (key) => { if (out === edit) out = { ...edit }; delete out[key]; };
  for (const [key, v] of Object.entries(edit)) {
    const family = familyOf(key);
    if (family) {
      const group = family.group(key.slice(1));
      if (!v || typeof v.g !== "string" || group === null || !catalogOf(file, key[0]).get(group)?.has(v.g)) drop(key);
      continue;
    }
    if (!v) continue;
    const c = v.c?.filter((r) => lookup(r)), s = v.s?.filter((r) => lookup(r));
    if ((c && c.length !== v.c.length) || (s && s.length !== v.s.length)) { if (out === edit) out = { ...edit }; out[key] = { ...(c ? { c } : {}), ...(s ? { s } : {}) }; }
  }
  return out;
}
export function resolveKit(file, kitRef, edit) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  const want = new Map(); // edit key → the node that goes into the slot
  for (const [key, v] of Object.entries(edit ?? {})) {
    const family = familyOf(key);
    if (!family || !v || typeof v.g !== "string") continue;
    const slot = key.slice(1); const group = family.group(slot);
    if (group === null) continue;
    const own = heldSlots(file, root, family.re).find((x) => (x.k ?? "") === slot);
    if (!own || heldRef(file, own) === v.g) continue;
    if (v.g === "") { if (catalogOf(file, key[0]).get(group)?.has("")) want.set(key, { k: own.k }); continue; }
    // the piece as the named kit carries it (its packing is the swapped gear's baseline), else as first seen
    const holds = (r) => heldSlots(file, r, family.re).find((x) => family.group(x.k ?? "") === group && heldRef(file, x) === v.g) ?? null;
    const donor = (v.from && file.kits[v.from] ? holds(file.kits[v.from]) : null) ?? catalogOf(file, key[0]).get(group)?.get(v.g)?.node ?? null;
    if (donor) want.set(key, { ...donor, k: own.k });
  }
  if (!want.size) return root;
  return {
    ...root,
    s: root.s.map((st) => {
      const prefix = Object.keys(FAMILIES).find((k) => FAMILIES[k].re.test(file.classes[st.c] ?? ""));
      return prefix ? { ...st, n: st.n.map((x) => want.get(prefix + (x.k ?? "")) ?? x) } : st;
    }),
  };
}

function slotsAfter(file, kitRef, edit, prefix) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  const family = FAMILIES[prefix];
  const now = heldSlots(file, resolveKit(file, kitRef, edit), family.re);
  return heldSlots(file, root, family.re)
    .map((x, n) => { const base = heldRef(file, x), ref = heldRef(file, now[n]); return { slot: x.k ?? "", ref, base, swapped: ref !== base }; })
    .filter((x) => family.group(x.slot) !== null);
}
/** Worn slots of the kit after the edit: [{ slot, ref ("" = empty), base (what the kit ships), swapped }]. */
export const kitGear = (file, kitRef, edit) => slotsAfter(file, kitRef, edit, "@");
/** Weapon slots of the kit after the edit, same shape. */
export const kitWeapons = (file, kitRef, edit) => slotsAfter(file, kitRef, edit, "#");
/** The character's own equipment slots (binoculars, watch) after the edit, same shape. */
export const kitEquipment = (file, kitRef, edit) => slotsAfter(file, kitRef, edit, "%");

function slotOptions(file, kitRef, prefix) {
  const root = file?.kits?.[kitRef];
  if (!root) return null;
  const family = FAMILIES[prefix]; const catalog = catalogOf(file, prefix);
  return heldSlots(file, root, family.re)
    .filter((x) => family.group(x.k ?? "") !== null)
    .map((x) => ({ slot: x.k ?? "", base: heldRef(file, x), options: [...(catalog.get(family.group(x.k ?? ""))?.values() ?? [])].map(({ ref, from, kits }) => ({ ref, ...(from ? { from } : {}), kits })) }));
}
/** What each worn slot can be swapped to: every distinct piece some kit of this file wears in that slot
 * (from = the first kit wearing it, whose packing the piece arrives with; kits = how many wear it), then
 * the set's arsenal pieces for that slot (kits 0, no from: the piece as it is on its own), plus "" when a
 * kit leaves the slot empty. → [{ slot, base, options: [{ ref, from, kits }] }]. */
export const kitGearOptions = (file, kitRef) => slotOptions(file, kitRef, "@");
/** What each weapon slot can be swapped to: every weapon of the slot's type — those kits of this file hold
 * (kits = how many), then the set's arsenal weapons (kits 0, no from) — plus "". Same shape. */
export const kitWeaponOptions = (file, kitRef) => slotOptions(file, kitRef, "#");
/** What each of the character's equipment slots can hold: what kits of this file hold there, then the set's
 * pool items of a type the slot allows, plus "". Same shape. */
export const kitEquipmentOptions = (file, kitRef) => slotOptions(file, kitRef, "%");

const slotNameIndex = new WeakMap();
/** slot name → the item types slots of that name accept anywhere in the file (kits, arsenal gear). */
function slotNameTypes(file) {
  let index = slotNameIndex.get(file);
  if (index) return index;
  index = new Map();
  const visit = (node) => { for (const st of node.s ?? []) for (const x of st.n) { if (x.k && x.f?.length) { if (!index.has(x.k)) index.set(x.k, new Set()); for (const t of x.f) index.get(x.k).add(t); } if (x.i !== undefined) visit(x); } };
  for (const root of Object.values(file.kits ?? {})) visit(root);
  for (const list of [...Object.values(file.gear ?? {}), ...Object.values(file.weapons ?? {})]) for (const node of list) visit(node);
  slotNameIndex.set(file, index);
  return index;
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
      if (CARGO.test(c) || PARTS.test(c) || !(st.p & 1)) continue;
      if (SLOTS.test(c)) {
        // The same competition from an ordinary equipment-slot storage that answers plain deposits and sits
        // next to a bag (the three tanker suits' flashlight slot, purpose 1): a flashlight added to the
        // suit's pocket ended up in that slot. The slot's types are closed to the cargo like above. One of
        // the three reports no type filter, yet 29 additions of other types went into its pocket in the
        // engine runs, so an unfiltered slot takes the types its NAME has elsewhere in the data
        // (FlashlightSlot → FLASHLIGHT); only a name nothing explains closes the cargo altogether.
        if (!bagSt) continue;
        for (const x of st.n) {
          if (x.pf) continue;
          const types = x.f?.length ? x.f : [...(slotNameTypes(file).get(x.k ?? "") ?? [])];
          (diverted ??= []).push(...(types.length ? types : ["*"]));
        }
        continue;
      }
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
          // A mod's slot storage holds an item only within its own volume and size limits: RHS radio pouches
          // (600 cm³, 10 cm) refused the British manpack radios (5-10 l, type RADIO like the handhelds) in
          // 182 of 182 cross-mod cases. Inside one mod the type filter had always excluded such items (RHS
          // re-types its own manpack radios), so the limit never showed. Every item the kits ship in RHS and
          // Bundeswehr slot storages is within the limits. The base game's class is looser: its volume is
          // just the product of its dimensions and is not enforced (a 100 cm³ bayonet ships in a 73 cm³
          // scabbard, a 150 cm³ flashlight in a slot of volume 1), but its LONGEST side is: a Ratnik radio
          // pouch of that class (9.9 cm) refused the same British radios (15 and 25 cm) in 3 of 3 cases,
          // while the 10 cm bayonet sits in the 1.7 × 3 × 13.8 cm scabbard.
          cap: /^SCR_/.test(cls(st)) ? null : st.cap,
          longest: /^SCR_/.test(cls(st)) ? Math.max(...st.cap.slice(1, 4)) : null,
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

/** True when the whole kit edit — gear, weapons and contents — changes nothing. */
export function isNoopKitEdit(file, kitRef, edit) {
  const gear = kitGear(file, kitRef, edit);
  if (!gear) return true;
  return gear.every((g) => !g.swapped) && kitWeapons(file, kitRef, edit).every((w) => !w.swapped) && kitEquipment(file, kitRef, edit).every((x) => !x.swapped) && isNoopEdit(kitContainers(file, kitRef, edit), edit);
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
  if ((slot.cap || slot.longest) && !baselineContents(container).s.includes(ref)) {
    if (slot.cap && slot.cap[0] > 1 && volumeOf(item) > slot.cap[0] + 1e-3) return false;
    if (slot.cap && !dimsFit(item, slot.cap.slice(1, 4))) return false;
    if (slot.longest > 0 && Math.max(0, ...(item.d ?? []), ...(item.cd ?? [])) > slot.longest + 1e-3) return false;
  }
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
  // weapons = the weapon slots the edit changes, by slot name (the generator knows each slot's component)
  const weapons = kitWeapons(file, kitRef, edit).filter((w) => w.swapped).map((w) => ({ slot: w.slot, prefab: w.ref }));
  // equipment = the character's own equipment slots the edit changes, by slot name
  const equipment = kitEquipment(file, kitRef, edit).filter((x) => x.swapped).map((x) => ({ slot: x.slot, prefab: x.ref }));
  return { blank: [...(file.kits[kitRef].e ?? [])], entries, ...(gear.length ? { gear } : {}), ...(weapons.length ? { weapons } : {}), ...(equipment.length ? { equipment } : {}) };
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
