// Every item the Builder DISPLAYS that has no thumbnail in web/public/icons/items
// (the web resolves /icons/items/<prefab basename>.png and falls back to a
// glyph). "Displayed" = what the Arsenal Builder and the Loadouts tab show:
//  - Arsenal Builder: the vanilla, core and mod arsenal pools + every faction's
//    baked crate set (subfaction extras included);
//  - Loadouts tab (web/public/data/kits): each kit's worn pieces, weapons with
//    their POOL-listed attachments (furniture like handguards is never shown),
//    equipment-slot items and container contents, plus the weapon / gear /
//    equipment-slot options of every kit file and mod arsenal file.
// Used by `generate.mjs --thumbs-missing` (one crate with all of them + the TS
// Capture Arsenal UI) and runnable on its own for a report:
//   node generator/tools/missing-item-thumbs.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ARSENAL_POOL, CORE_ARSENAL_POOL, MOD_ARSENAL_POOLS, FACTIONS, MODS, EQUIPMENT_MODS } from "../catalogue.mjs";
import { kitGear, kitWeapons, kitEquipment, kitContainers, baselineContents } from "../kitModel.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ICONS = join(root, "web", "public", "icons", "items");
const KITS = join(root, "web", "public", "data", "kits");
const base = (ref) => ref.split("/").pop().replace(/\.et$/, "");
const ATTACHMENTS = /WeaponAttachmentsStorageComponent$/;
// Refs that resolve to nothing in Workbench, so the crate can't show them (they'd only shift
// the tile order): SFS US's baked Milsim radio — a dep-mod ref outside the SFS closure, the
// accepted /addon-audit finding (Workbench: "Wrong GUID/name" on the spike's arsenal conf).
const DEAD_REFS = new Set(["{1D71E1BFAE1E0481}Prefabs/Items/Equipment/Radios/Milsim_Radios/TUO-HH-163-HP.et"]);
const WEAPONS = /EquipedWeaponStorageComponent$/;

/** Addon GUIDs a source tag needs: a faction's mod, or a mod / equipment-mod id. */
function depsOf(tag) {
  const [kind, key] = tag.split(":");
  if (kind === "pool" || kind === "arsenal") return (MODS[key] ?? EQUIPMENT_MODS[key])?.dependencies ?? [];
  const mod = FACTIONS[key]?.mod; // baked:<faction> / kits:<faction>
  return mod ? (MODS[mod]?.dependencies ?? []) : [];
}

/** [{ref, mode, tags[]}] in a stable order (grouped by first source), plus the deps they need. */
export function missingItemThumbs() {
  const have = new Set(readdirSync(ICONS).map((f) => f.replace(/\.png$/, "")));
  // A ref whose basename differs from an existing file only in case (RHS's Launcher_RPG7_pgo7 vs vanilla
  // _PGO7) can't get its own file on Windows: a capture would overwrite the other item's thumbnail.
  // Locally it shows that file; the case-sensitive prod server serves it the glyph. Listed apart.
  const haveLower = new Set([...have].map((b) => b.toLowerCase()));
  const caseClashes = new Set();
  const allPools = [...ARSENAL_POOL, ...CORE_ARSENAL_POOL, ...Object.values(MOD_ARSENAL_POOLS).flat()];
  const poolRefs = new Set(allPools.map((i) => i.ref));
  const modeOf = new Map();
  for (const f of Object.values(FACTIONS)) for (const i of [...(f.arsenalItems ?? []), ...Object.values(f.subfactionArsenalItems ?? {}).flat()]) if (!modeOf.has(i.ref)) modeOf.set(i.ref, i.mode ?? "");
  for (const i of allPools) modeOf.set(i.ref, i.mode ?? "");
  const weaponRefs = new Set();
  const out = new Map();
  const add = (ref, tag) => {
    if (!ref || have.has(base(ref)) || DEAD_REFS.has(ref)) return;
    if (haveLower.has(base(ref).toLowerCase())) { caseClashes.add(ref); return; }
    if (!out.has(ref)) out.set(ref, new Set());
    out.get(ref).add(tag);
  };

  for (const i of ARSENAL_POOL) add(i.ref, "pool:vanilla");
  for (const i of CORE_ARSENAL_POOL) add(i.ref, "pool:core");
  for (const [id, pool] of Object.entries(MOD_ARSENAL_POOLS)) for (const i of pool) add(i.ref, `pool:${id}`);
  for (const [key, f] of Object.entries(FACTIONS)) for (const i of [...(f.arsenalItems ?? []), ...Object.values(f.subfactionArsenalItems ?? {}).flat()]) add(i.ref, `baked:${key}`);

  for (const name of readdirSync(KITS)) {
    if (!name.endsWith(".json") || name === "index.json" || name.startsWith("items-")) continue;
    const file = JSON.parse(readFileSync(join(KITS, name), "utf8"));
    if (!Array.isArray(file.items)) continue;
    const tag = name.startsWith("arsenal-") ? `arsenal:${name.slice(8, -5)}` : `kits:${name.slice(0, -5)}`;
    const ref = (i) => file.items[i]?.r;
    const weapon = (n) => {
      weaponRefs.add(ref(n.i));
      add(ref(n.i), tag);
      for (const st of n.s ?? []) if (ATTACHMENTS.test(file.classes[st.c] ?? "")) for (const x of st.n) if (x.i !== undefined && poolRefs.has(ref(x.i))) add(ref(x.i), tag);
    };
    for (const list of Object.values(file.weapons ?? {})) for (const n of list) weapon(n);
    for (const list of Object.values(file.gear ?? {})) for (const n of list) add(ref(n.i), tag);
    for (const list of Object.values(file.equipment ?? {})) for (const n of list) add(ref(n.i), tag);
    for (const i of file.pool ?? []) add(ref(i), tag);
    for (const [kitRef, kit] of Object.entries(file.kits ?? {})) {
      for (const g of [...(kitGear(file, kitRef) ?? []), ...(kitEquipment(file, kitRef) ?? [])]) if (g.base) add(g.base, tag);
      for (const w of kitWeapons(file, kitRef) ?? []) if (w.base) weaponRefs.add(w.base);
      for (const c of kitContainers(file, kitRef) ?? []) { const b = baselineContents(c); for (const r of [...b.c, ...b.s]) add(r, tag); }
      for (const st of kit.s ?? []) if (WEAPONS.test(file.classes[st.c] ?? "")) for (const x of st.n) if (x.i !== undefined) weapon(x);
    }
  }

  // group by the first source so the capture pages come out mod by mod
  const items = [...out].map(([ref, tags]) => {
    let mode = modeOf.get(ref) ?? (weaponRefs.has(ref) ? "WEAPON" : "");
    if (mode === "WEAPON_VARIANTS") mode = "WEAPON"; // variants would fold into the base weapon's tile
    return { ref, mode, tags: [...tags] };
  });
  const order = (t) => t.tags[0].replace(/^(pool|arsenal|baked|kits):/, "");
  items.sort((a, b) => order(a).localeCompare(order(b)));
  const dependencies = [...new Set(items.flatMap((i) => i.tags.flatMap(depsOf)))];
  return { items, dependencies, caseClashes: [...caseClashes] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { items, dependencies, caseClashes } = missingItemThumbs();
  const bySource = {};
  for (const i of items) bySource[order(i)] = (bySource[order(i)] ?? 0) + 1;
  function order(i) { return i.tags[0].replace(/^(pool|arsenal|baked|kits):/, ""); }
  console.log(`${items.length} displayed items without a thumbnail (${Math.ceil(items.length / 4)} capture pages)`);
  console.log(bySource);
  console.log("dependencies:", dependencies.join(" "));
  if (caseClashes.length) console.log(`case-only clashes with an existing file (glyph on the case-sensitive server, not capturable):\n  ${caseClashes.join("\n  ")}`);
}
