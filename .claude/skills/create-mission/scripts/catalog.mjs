// What the Builder can put in a mission — read straight from the generator
// registries (never hand-listed).
//
//   node catalog.mjs factions              every faction: key, label, mod, alias, playable/enemy-capable
//   node catalog.mjs faction <KEY>         subfactions + loadout names, group sets, vehicles (armed/unarmed/class),
//                                          hvt, patrol crew, default arsenal (with AT/demo flags)
//   node catalog.mjs roster <KEY>          advanced-element ids: groups (+size) and roles
//   node catalog.mjs mods                  faction mods + vehicle mods (ids for mission.mods), hidden ones flagged
//   node catalog.mjs props                 prop labels by category (+footprint)
//   node catalog.mjs destroy               destroy-objective targets
//   node catalog.mjs markers               marker military types, icon quads, colours
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as G from "../../../../generator/lib.mjs";
import { REPO } from "./terrain.mjs";

const { FACTIONS, MODS, VEHICLE_MODS, MOD_VEHICLES, PROPS, PROP_CATEGORIES, DESTROY_OBJECTS, ENEMY_GROUPS, ENEMY_ROLES, ARSENAL_POOL, CORE_ARSENAL_ITEMS, MOD_ARSENAL_POOLS } = G;
const [cmd, arg] = process.argv.slice(2);

const vehicleArmed = (F, k) =>
  (F.patrolVehicleKeys ?? []).includes(k) ||
  (/M2HB|PKM|UK59|GPMG|gunship|LAV25|BRDM2|BTR70|SP02|armed|APC_K17/i.test(k) && !/unarmed/i.test(k));

export function markerCatalog() {
  const src = readFileSync(join(REPO, "web/src/lib/markers.ts"), "utf8");
  const sect = (name) => src.slice(src.indexOf(name), src.indexOf("];", src.indexOf(name)));
  return {
    factions: [...sect("MARKER_FACTIONS").matchAll(/key:\s*"([^"]+)"/g)].map((m) => m[1]),
    types: [...sect("MILITARY_TYPES").matchAll(/key:\s*"([^"]+)"/g)].map((m) => m[1]),
    quads: [...sect("MARKER_ICONS").matchAll(/category:\s*"(\w+)",\s*quad:\s*"([^"]+)"/g)].map((m) => ({ cat: m[1], quad: m[2] })),
    colors: [...sect("MARKER_COLORS").matchAll(/name:\s*"([^"]+)",\s*label:\s*"([^"]+)"/g)].map((m) => ({ name: m[1], label: m[2] })),
  };
}

if (cmd === "factions") {
  for (const [k, F] of Object.entries(FACTIONS)) {
    const mod = F.mod ? MODS[F.mod] : null;
    const playable = Object.values(F.loadoutSets ?? {}).some((s) => s.length) && Object.keys(F.riflemen ?? {}).length > 0;
    const enemy = !F.playableOnly && Object.keys(F.groupSets ?? {}).length > 0;
    console.log(
      `${k.padEnd(14)} ${(F.label ?? k).padEnd(34)} ${F.mod ? `mod:${F.mod}${mod?.hidden ? " (HIDDEN)" : ""}` : "vanilla"}`.padEnd(70) +
        `${F.aliasOf ? `alias→${F.aliasOf} ` : ""}${playable ? "playable " : ""}${enemy ? "enemy" : ""}`
    );
  }
} else if (cmd === "faction") {
  const F = FACTIONS[arg];
  if (!F) throw new Error(`unknown faction ${arg}`);
  console.log(`# ${arg} — ${F.label ?? arg}${F.mod ? ` (mod ${F.mod})` : ""}${F.aliasOf ? ` alias of ${F.aliasOf}` : ""}`);
  console.log("\n## Playable subfactions → loadout names");
  for (const [sub, set] of Object.entries(F.loadoutSets ?? {})) console.log(`- ${sub}: ${set.map((l) => l.name).join(" | ")}`);
  console.log(`\n## Enemy group sets (default ${F.defaultGroupSet})`);
  for (const [k, s] of Object.entries(F.groupSets ?? {}))
    console.log(`- ${k}: small ${(s.small ?? []).length} / medium ${(s.medium ?? []).length} / large ${(s.large ?? []).length}, defense squad ${s.defense?.size}`);
  console.log("\n## Vehicles (key — label — armed? — size class)");
  for (const [k] of Object.entries(F.vehicles ?? {}))
    console.log(`- ${k} — ${F.vehicleLabels?.[k] ?? k} — ${vehicleArmed(F, k) ? "ARMED" : "unarmed"} — ${G.vehicleSizeClass(k)}`);
  console.log(`\npatrolVehicleKeys (armed patrol candidates): ${(F.patrolVehicleKeys ?? []).join(", ")}`);
  console.log(`transportVehicleKeys (unarmed patrol candidates): ${(F.transportVehicleKeys ?? []).join(", ")}`);
  console.log(`hvt: ${F.hvt}`);
  const pool = new Map([...ARSENAL_POOL, ...Object.values(MOD_ARSENAL_POOLS).flat()].map((i) => [i.ref, i]));
  for (const sub of Object.keys(F.loadoutSets ?? {})) {
    const refs = [...(F.arsenalItems ?? []), ...(F.subfactionArsenalItems?.[sub] ?? []), ...CORE_ARSENAL_ITEMS].map((i) => i.ref);
    const names = refs.map((r) => pool.get(r)?.name ?? r.split("/").pop().replace(".et", ""));
    const demo = names.some((n) => /demo|charge|TNT|M112|PMN|explosive|C4|PE4/i.test(n));
    const at = names.some((n) => /LAW|RPG|M72|AT4|Carl|launcher|RPO|SMAW|Panzerfaust|PzF|LAW80|MATADOR|Bunkerfaust|rocket/i.test(n));
    console.log(`\ndefault arsenal [${sub}] (${refs.length} items; demo ${demo ? "yes" : "NO"}, AT ${at ? "yes" : "NO"}): ${names.join(", ")}`);
  }
} else if (cmd === "roster") {
  console.log(`# groups (id — size — label)`);
  for (const g of ENEMY_GROUPS[arg] ?? []) console.log(`${g.id} — ${g.size} — ${g.label}`);
  console.log(`\n# roles (id — label)`);
  for (const r of ENEMY_ROLES[arg] ?? []) console.log(`${r.id} — ${r.label}`);
} else if (cmd === "mods") {
  console.log("# faction mods (id — label — factions)");
  for (const [id, m] of Object.entries(MODS))
    console.log(`${id} — ${m.label}${m.hidden ? " (HIDDEN — unusable)" : ""} — ${Object.keys(m.factions ?? {}).join(", ")}`);
  console.log("\n# vehicle mods (id — label — patrol keys)");
  for (const [id, m] of Object.entries(VEHICLE_MODS))
    console.log(`${id} — ${m.label}${m.hidden ? " (HIDDEN — unusable)" : ""} — ${Object.keys(m.vehicles).length} vehicles, patrol: ${(m.patrolVehicleKeys ?? []).join(", ")}`);
  console.log(`\n(${Object.keys(MOD_VEHICLES).length} mod vehicle keys total; labels: MOD_VEHICLES[key].label)`);
} else if (cmd === "props") {
  for (const c of PROP_CATEGORIES) {
    console.log(`## ${c.key} — ${c.label}${c.defense ? " (can carry a defense group)" : ""}`);
    for (const p of PROPS.filter((e) => e.cat === c.key))
      console.log(`- ${p.label}  ${p.fp.d ? `disc ${p.fp.d} m` : `${p.fp.w}×${p.fp.len} m`}${p.editable === false ? "  (not GM-editable)" : ""}${p.tilt === false ? "  (never tilts)" : ""}`);
  }
} else if (cmd === "destroy") {
  for (const d of DESTROY_OBJECTS) console.log(`- ${d.label} [${d.cat}]`);
  console.log("\n(vehicles of any enabled faction are valid destroy/deliver targets too — pass the vehicle prefab ref)");
} else if (cmd === "markers") {
  const m = markerCatalog();
  console.log(`military factions: ${m.factions.join(", ")}`);
  console.log(`military types: ${m.types.join(", ")}`);
  console.log(`colours (file enum → rendered): ${m.colors.map((c) => `${c.name}=${c.label}`).join(", ")}`);
  for (const cat of ["general", "tactical", "arrow"]) console.log(`${cat} quads: ${m.quads.filter((q) => q.cat === cat).map((q) => q.quad).join(", ")}`);
} else {
  console.log("usage: node catalog.mjs factions | faction <KEY> | roster <KEY> | mods | props | destroy | markers");
}
