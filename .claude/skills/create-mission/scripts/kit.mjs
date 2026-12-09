// Mission-authoring kit for /create-mission. A per-mission design script (in the
// session scratchpad) imports this, describes the mission, and calls
// report() + save(). Output = the web builder's save format (.tsmission.json),
// loaded into the builder through Load-from-file, which runs the same
// migrate() a human import does.
//
//   import { createMission, DEF, GARRISON, PATROL, ... } from "<repo>/.claude/skills/create-mission/scripts/kit.mjs";
//   const M = createMission({ name, terrain, playable, enemy, outDir });
//   M.zone(...); M.objective(...); ...; M.report(); M.save();
//
// Everything is validated against the generator registries (roster ids,
// vehicle keys, prop labels, loadout names, marker enums) so a typo fails here,
// not in the browser.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import * as G from "../../../../generator/lib.mjs";
import { sampler } from "./hm.mjs";
import { REPO, terrainConfig } from "./terrain.mjs";

const {
  FACTIONS, MODS, VEHICLE_MODS, MOD_VEHICLES, PROPS, PROP_CATEGORIES, DESTROY_OBJECTS, OBJECTIVE_TYPES,
  ZONE_MODULES, ENEMY_GROUPS, ENEMY_ROLES, ARSENAL_POOL, MOD_ARSENAL_POOLS, CORE_ARSENAL_ITEMS, TERRAINS, mintGuid,
} = G;

// env overrides exist for dry runs of the export procedure only
export const ADDONS_DIR = process.env.CM_ADDONS_DIR ?? "C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench/addons";
export const GENERATED_DIR = process.env.CM_GENERATED_DIR ?? join(REPO, "generated-missions");
const ROAD_PY = join(REPO, ".claude/skills/create-mission/scripts/road.py");

// ---------------------------------------------------------------------------
// geometry helpers (compass convention: 0 = north/+Z, clockwise, x = east)
export const bearing = (a, b) => ((Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI + 360) % 360;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const offset = (p, brg, d) => {
  const r = (brg * Math.PI) / 180;
  return { x: +(p.x + d * Math.sin(r)).toFixed(1), z: +(p.z + d * Math.cos(r)).toFixed(1) };
};
const angleBetween = (b1, b2) => {
  const d = Math.abs(((b1 - b2) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
};
const CYR = /[\u0400-\u04FF]/;
const LATIN = /[A-Za-z]/;

// ---------------------------------------------------------------------------
// zone modules (budget = number of groups/vehicles/compositions)
export const DEF = () => ({ type: "DefenseGroup", budget: 1 });
export const GARRISON = (budget) => ({ type: "TS_ScenarioFrameworkPluginSmartGarrison", budget });
/** sizes = patrol-weight window: ["small"] / ["small","medium"] / all / ["medium","large"] / ["large"] */
export const PATROL = (budget, sizes) => ({ type: "TS_ScenarioFrameworkPluginAIPatrol", budget, ...(sizes ? { sizes } : {}) });
export const VPATROL = (budget, vehicles) => ({ type: "TS_ScenarioFrameworkPluginMountedPatrol", budget, vehicles });
export const FORT = (budget) => ({ type: "TS_ScenarioFrameworkPluginFortification", budget });
export const QRF_FOOT = (budget, origins) => ({ type: "TS_ScenarioFrameworkPluginQRFFoot", budget, origins });
export const QRF_VEH = (budget, vehicles, origins) => ({ type: "TS_ScenarioFrameworkPluginQRFMounted", budget, vehicles, origins });
// advanced (hand-placed) elements — roster ids from `node catalog.mjs roster <FACTION>`
export const STATIC = (x, z, role) => ({ kind: "static", x, z, role });
export const DEFENSE = (x, z, group, radius = 30) => ({ kind: "defense-group", x, z, group, radius });
export const FOOT = (x, z, group, waypoints) => ({ kind: "foot-patrol", x, z, group, waypoints });
export const MOUNTED = (x, z, vehicle, group, waypoints) => ({ kind: "mounted-patrol", x, z, vehicle, group, waypoints });

// rough occupant counts (cargo is filled) for the "expected" estimate
const SEATS = {
  UAZ469: 5, UAZ469_uncovered: 5, UAZ469_PKM: 4, UAZ452_transport: 8, BRDM2: 4, BTR70: 10,
  Ural4320_transport: 14, Ural4320_transport_covered: 14, M151A2_M2HB: 3, M151A2_transport: 4,
  M1025_armed_M2HB: 5, M998_covered: 4, M923A1_transport: 14, M923A1_transport_covered: 14, LAV25: 9,
};
const seatGuess = (k) => SEATS[k] ?? { light: 4, heavy: 8, heli: 10 }[G.vehicleSizeClass(k)];
// spawn-slot footprints the builder draws per vehicle size class (generator/layout.mjs SLOT)
export const SLOT = { light: { w: 4, len: 6 }, heavy: { w: 5, len: 10 }, heli: { w: 24, len: 24 } };

export function missionIds(name) {
  const compact = name.replace(/[^A-Za-z0-9]+/g, "") || "TSMission";
  const underscored = name.trim().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "TS_Mission";
  return { addonId: compact, dirName: underscored, name: underscored };
}

export function markerCatalog() {
  const src = readFileSync(join(REPO, "web/src/lib/markers.ts"), "utf8");
  const sect = (name) => src.slice(src.indexOf(name), src.indexOf("];", src.indexOf(name)));
  return {
    factions: [...sect("MARKER_FACTIONS").matchAll(/key:\s*"([^"]+)"/g)].map((m) => m[1]),
    types: [...sect("MILITARY_TYPES").matchAll(/key:\s*"([^"]+)"/g)].map((m) => m[1]),
    quads: [...sect("MARKER_ICONS").matchAll(/quad:\s*"([^"]+)"/g)].map((m) => m[1]),
    colors: [...sect("MARKER_COLORS").matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]),
  };
}

export const vehicleArmed = (factionKey, k) => {
  if (MOD_VEHICLES[k]) {
    const vm = VEHICLE_MODS[MOD_VEHICLES[k].mod];
    return (vm?.armedVehicleKeys ?? vm?.patrolVehicleKeys ?? []).includes(k);
  }
  const F = FACTIONS[factionKey];
  return (F?.patrolVehicleKeys ?? []).includes(k) ||
    (/M2HB|PKM|UK59|GPMG|gunship|LAV25|BRDM2|BTR70|SP02|armed|APC_K17/i.test(k) && !/unarmed/i.test(k));
};

// ---------------------------------------------------------------------------
export function createMission(opts) {
  const {
    name, author = "Claude", terrain, playable, enemy, outDir,
    targetAI = [150, 200], targetAoKm2 = [2, 4], extraMods = [],
  } = opts;
  const errors = [];
  const err = (m) => errors.push(m);
  if (!TERRAINS[terrain]) err(`terrain "${terrain}" is not in the generator TERRAINS`);
  const T = terrainConfig(terrain);
  const S = sampler(terrain);
  const PF = FACTIONS[playable.faction];
  const EF = FACTIONS[enemy.faction];
  if (!PF) throw new Error(`unknown playable faction ${playable.faction}`);
  if (!EF) throw new Error(`unknown enemy faction ${enemy.faction}`);
  if (!PF.loadoutSets?.[playable.subfaction]) err(`playable subfaction ${playable.subfaction} not in ${playable.faction}.loadoutSets`);
  for (const s of enemy.sets) if (!EF.groupSets?.[s]) err(`enemy group set ${s} not in ${enemy.faction}.groupSets`);
  if (!Object.keys(PF.riflemen ?? {}).length) err(`${playable.faction} is enemy-only (no playable roster)`);
  if (EF.playableOnly) err(`${enemy.faction} is playable-only`);
  const eff = (k) => FACTIONS[k]?.aliasOf ?? k;
  if (eff(playable.faction) === eff(enemy.faction)) err("both sides resolve to the same in-game faction");
  const russianMarkers = ["USSR", "RHS_AFRF"].includes(eff(playable.faction));

  let n = 0;
  const idSeed = missionIds(name).name.toLowerCase().slice(0, 6);
  const id = (p) => `${p}${(++n).toString(36).padStart(3, "0")}${idSeed}`;

  const st = {
    zones: [], objectives: [], props: [], markers: [], sectors: [], spawn: null,
    groups: null, loadouts: null, arsenalExtra: [], arty: null, aiArty: null, briefing: null, thumbnail: null,
  };
  const mods = new Set(extraMods);
  const factionMod = (k) => FACTIONS[k]?.mod;
  for (const k of [playable.faction, enemy.faction]) if (factionMod(k)) mods.add(factionMod(k));

  const vehicleOk = (k, factionKey) => {
    if (MOD_VEHICLES[k]) {
      const mod = MOD_VEHICLES[k].mod;
      if (VEHICLE_MODS[mod]?.hidden) return err(`vehicle ${k} belongs to hidden mod ${mod}`), false;
      mods.add(mod);
      return true;
    }
    if (!FACTIONS[factionKey]?.vehicles?.[k]) return err(`vehicle key ${k} not in ${factionKey}.vehicles (or MOD_VEHICLES)`), false;
    return true;
  };
  const groupOk = (g) => ENEMY_GROUPS[enemy.faction]?.some((e) => e.id === g) || err(`roster group ${g} unknown for ${enemy.faction}`);
  const roleOk = (r) => ENEMY_ROLES[enemy.faction]?.some((e) => e.id === r) || err(`roster role ${r} unknown for ${enemy.faction}`);
  const MK = markerCatalog();

  const M = {
    terrain: T, S, russianMarkers,
    /** zone: { name (report/overlay only), x, z, radius, modules:[], elements:[] } */
    zone(z) {
      for (const md of z.modules ?? []) {
        const def = ZONE_MODULES.find((d) => d.type === md.type);
        if (!def) err(`zone ${z.name}: unknown module ${md.type}`);
        if (def?.maxBudget && md.budget > def.maxBudget) err(`zone ${z.name}: ${def.label} budget ${md.budget} > max ${def.maxBudget}`);
        if (!(md.budget >= 1)) err(`zone ${z.name}: ${md.type} budget must be ≥ 1`);
        for (const v of md.vehicles ?? []) vehicleOk(v, enemy.faction);
        if (def?.maxOrigins && (md.origins?.length ?? 0) > def.maxOrigins) err(`zone ${z.name}: max ${def.maxOrigins} origins`);
      }
      const caps = { "foot-patrol": 8, "mounted-patrol": 8, "defense-group": 8, static: 16 };
      const count = {};
      for (const e of z.elements ?? []) {
        if ((count[e.kind] = (count[e.kind] ?? 0) + 1) > caps[e.kind]) err(`zone ${z.name}: too many ${e.kind} (cap ${caps[e.kind]})`);
        if (e.kind === "static") roleOk(e.role);
        else groupOk(e.group);
        if (e.kind === "mounted-patrol") vehicleOk(e.vehicle, enemy.faction);
        if ((e.kind === "foot-patrol" || e.kind === "mounted-patrol") && !(e.waypoints?.length >= 1 && e.waypoints.length <= 6))
          err(`zone ${z.name}: ${e.kind} needs 1–6 waypoints`);
        if (e.kind === "defense-group" && (e.radius < 5 || e.radius > 100)) err(`zone ${z.name}: defend radius 5–100`);
      }
      st.zones.push({ ...z, elements: (z.elements ?? []).map((e) => ({ id: id("ze"), ...e })) });
      return M;
    },
    /** objective: { type, x, z, radius?, target? (destroy: DESTROY_OBJECTS label or prefab ref), vehicle? (deliver: prefab ref),
     *              delivery?: {x,z}, deliveryRadius?, title, desc } */
    objective(o) {
      const def = OBJECTIVE_TYPES.find((t) => t.type === o.type);
      if (!def) err(`objective type ${o.type}`);
      const out = { id: id("o"), type: o.type, x: o.x, z: o.z, taskTitle: o.title, taskDesc: o.desc };
      if (def?.radius) out.radius = Math.round(Math.max(def.radius.min, Math.min(def.radius.max, o.radius ?? def.radius.default)));
      if (o.type === "destroy") {
        const d = DESTROY_OBJECTS.find((e) => e.label === o.target || e.ref === o.target);
        out.objectRef = d?.ref ?? o.target;
        if (!out.objectRef) err(`destroy objective needs a target`);
        out._needsDemo = /Radar|Tower|VOR|Transmitter/i.test(d?.label ?? "");
      }
      if (o.type === "deliver") {
        out.objectRef = o.vehicle;
        out.delivery = o.delivery ?? null;
        out.deliveryRadius = o.deliveryRadius ?? 25;
        if (!o.delivery) err("deliver objective needs a delivery point");
      }
      st.objectives.push(out);
      return M;
    },
    /** prop by catalogue label (node catalog.mjs props); rotation = compass bearing the prop FACES (front = local +Z) */
    prop(label, x, z, rotation = 0, { defense = false, sizes } = {}) {
      const e = PROPS.find((p) => p.label === label || p.ref === label);
      if (!e) return err(`prop "${label}" not in the catalogue`), M;
      const cat = PROP_CATEGORIES.find((c) => c.key === e.cat);
      if (defense && !cat?.defense) err(`prop "${label}" cannot carry a defense group`);
      st.props.push({ id: id("p"), ref: e.ref, x, z, rotation: ((Math.round(rotation) % 360) + 360) % 360, defense, ...(defense && sizes ? { defenseSizes: sizes } : {}), _e: e });
      return M;
    },
    /** military unit marker: faction blufor|opfor|indfor|unknown, type infantry|motorized|armor|... */
    markerMil(x, z, faction, type, text = "") {
      if (!MK.factions.includes(faction)) err(`marker faction ${faction}`);
      if (!MK.types.includes(type)) err(`marker type ${type}`);
      st.markers.push({ id: id("m"), x, z, kind: "military", text, faction, type, quad: "circle", color: "WHITE", rotation: 0 });
      return M;
    },
    /** vanilla icon marker; rotation: the arrow sprites point EAST at 0 (CSS clockwise) → north = 270 */
    markerIcon(x, z, quad, color = "OPFOR", text = "", rotation = 0) {
      if (!MK.quads.includes(quad)) err(`marker quad ${quad}`);
      if (!MK.colors.includes(color)) err(`marker colour ${color}`);
      st.markers.push({ id: id("m"), x, z, kind: "custom", text, faction: "opfor", type: "infantry", quad, color, rotation: ((Math.round(rotation) % 360) + 360) % 360 });
      return M;
    },
    /** kind ao|objective; length spans local X (east-west at rotation 0), width spans local Z */
    sector(kind, x, z, length, width, rotation = 0) {
      if (kind === "ao" && st.sectors.some((s) => s.kind === "ao")) err("only one AO sector");
      st.sectors.push({ id: id("s"), kind, x, z, length, width, rotation });
      return M;
    },
    /** spawn: { points:[{x,z,denied?}], crates:[{x,z,rotation}], vehicles:[{type,x,z,rotation}] } — first point = anchor */
    spawn(sp) {
      for (const v of sp.vehicles ?? []) vehicleOk(v.type, playable.faction);
      if (!(sp.crates?.length >= 1 && sp.crates.length <= 8)) err("spawn needs 1–8 crates");
      if (!(sp.points?.length >= 1 && sp.points.length <= 8)) err("spawn needs 1–8 spawn points");
      st.spawn = sp;
      return M;
    },
    /** spawn from `python road.py <terrain> column ...` output + the vehicle keys in column order */
    spawnColumn(col, types) {
      if (col.error) return err(`road column: ${col.error}`), M;
      if (col.vehicles.length !== types.length) err(`road column placed ${col.vehicles.length} of ${types.length} vehicles`);
      const point = col.spawnPoint ?? offset(col.vehicles[0], (col.vehicles[0].rotation + 90) % 360, 15);
      return M.spawn({
        points: [point],
        crates: col.crates.slice(0, 8),
        vehicles: col.vehicles.map((v, i) => ({ type: types[i], x: v.x, z: v.z, rotation: Math.round(v.rotation) })),
      });
    },
    /** players: { groups:[{name,size}], loadouts:[names], arsenalExtra?:[refs], arty?:{he,smoke,illum}|null } */
    players(p) {
      const set = PF.loadoutSets?.[playable.subfaction] ?? [];
      st.loadouts = p.loadouts.map((nm) => set.find((l) => l.name === nm)?.prefab ?? (err(`loadout "${nm}" not in ${playable.faction}/${playable.subfaction}`), null)).filter(Boolean);
      if (!(p.groups?.length >= 1 && p.groups.length <= 8)) err("1–8 player groups");
      for (const g of p.groups) if (!(g.size >= 1 && g.size <= 9)) err(`group ${g.name}: size 1–9`);
      st.groups = p.groups;
      const legal = new Set([...ARSENAL_POOL.map((i) => i.ref), ...[...mods].flatMap((m) => (MOD_ARSENAL_POOLS[m] ?? []).map((i) => i.ref))]);
      for (const r of p.arsenalExtra ?? []) if (!legal.has(r)) err(`arsenal item not in an enabled pool: ${r}`);
      st.arsenalExtra = p.arsenalExtra ?? [];
      st.arty = p.arty ?? null;
      return M;
    },
    /** enemy artillery: { rounds, strikeChance (5–100 %), cooldownMin (1–60), stopTrigger:{x,z,radius 25–200}|null } | null */
    aiArty(a) {
      st.aiArty = a;
      return M;
    },
    /** briefing: { situation, objectives, threats, extra:[{title,text}] } — strings or arrays of lines, RUSSIAN */
    briefing(b) {
      const j = (v) => (Array.isArray(v) ? v.join("\n") : v ?? "");
      st.briefing = { situation: j(b.situation), objectives: j(b.objectives), threats: j(b.threats), extra: (b.extra ?? []).map((e) => ({ title: e.title, text: j(e.text) })) };
      return M;
    },
    /** cover: any image → cover-fitted 1920×1200 JPEG (builder's thumbnail source format) */
    async cover(src) {
      const out = join(outDir, `${missionIds(name).dirName}_cover.jpg`);
      await sharp(src).resize(1920, 1200, { fit: "cover" }).jpeg({ quality: 88 }).toFile(out);
      st.thumbnail = "data:image/jpeg;base64," + readFileSync(out).toString("base64");
      return out;
    },

    build() {
      if (!st.spawn) err("no spawn");
      if (!st.groups) err("players() not called");
      if (!st.briefing) err("briefing() not called");
      if (errors.length) throw new Error("mission has errors:\n- " + errors.join("\n- "));
      const ids = missionIds(name);
      const sp = st.spawn;
      const arsenal = [
        ...new Set([
          ...(PF.arsenalItems ?? []).map((i) => i.ref),
          ...(PF.subfactionArsenalItems?.[playable.subfaction] ?? []).map((i) => i.ref),
          ...CORE_ARSENAL_ITEMS.map((i) => i.ref),
          ...st.arsenalExtra,
        ]),
      ];
      const groups = st.groups.map((g, i) => ({ id: `g${ids.name.toLowerCase().slice(0, 8)}${i + 1}`, name: g.name, size: g.size }));
      const a = st.arty;
      const ai = st.aiArty;
      const m = {
        version: 1,
        displayName: name,
        author,
        terrain,
        playableFaction: playable.faction,
        playableSubfaction: playable.subfaction,
        enemyFaction: enemy.faction,
        enemyGroupSets: enemy.sets,
        mods: [...mods],
        briefing: st.briefing,
        loadouts: st.loadouts,
        arsenal,
        coreArsenalApplied: CORE_ARSENAL_ITEMS.map((i) => i.ref),
        groups,
        arty: a
          ? { enabled: true, he: { on: a.he > 0, count: a.he || 60 }, smoke: { on: a.smoke > 0, count: a.smoke || 30 }, illum: { on: a.illum > 0, count: a.illum || 30 } }
          : { enabled: false, he: { on: true, count: 60 }, smoke: { on: true, count: 30 }, illum: { on: true, count: 30 } },
        aiArty: ai
          ? { enabled: true, rounds: ai.rounds ?? 60, strikeChance: ai.strikeChance ?? 60, cooldownMin: ai.cooldownMin ?? 10, stopTrigger: ai.stopTrigger ?? null }
          : { enabled: false, rounds: 60, strikeChance: 60, cooldownMin: 10, stopTrigger: null },
        thumbnail: st.thumbnail,
        spawn: {
          placed: true,
          x: sp.points[0].x,
          z: sp.points[0].z,
          farp: !!sp.farp,
          farpPos: sp.farp ?? { x: sp.points[0].x, z: sp.points[0].z, rotation: 0 },
          spawnPoints: sp.points.map((p) => ({ id: id("sc"), x: p.x, z: p.z, denied: (p.denied ?? []).map((nm) => groups.find((g) => g.name === nm)?.id).filter(Boolean) })),
          crates: sp.crates.map((c) => ({ id: id("sc"), x: c.x, z: c.z, rotation: Math.round(c.rotation ?? 0) })),
          vehicles: sp.vehicles.map((v) => ({ id: id("sc"), type: v.type, x: v.x, z: v.z, rotation: Math.round(v.rotation ?? 0) })),
        },
        zones: st.zones.map((z) => ({
          id: id("z"), x: z.x, z: z.z, radius: z.radius,
          modules: z.modules ?? [],
          ...(z.elements?.length ? { elements: z.elements } : {}),
        })),
        markers: st.markers,
        sectors: st.sectors,
        objectives: st.objectives.map(({ _needsDemo, ...o }) => o),
        props: st.props.map(({ _e, ...p }) => p),
        guids: { addon: mintGuid(), world: mintGuid(), missionConf: mintGuid(), thumbnail: mintGuid() },
        guidsName: ids.name,
      };
      return m;
    },

    /** enemy estimate (builder formula + expected with real group sizes) and design-rule checks */
    report({ checkRoads = true } = {}) {
      const W = [], I = [];
      const sets = enemy.sets.map((k) => EF.groupSets[k]);
      const sizeByRef = new Map((ENEMY_GROUPS[enemy.faction] ?? []).flatMap((g) => g.refs.map((r) => [r, g.size])));
      const avg = (refs) => refs.reduce((s, r) => s + (sizeByRef.get(r) ?? 4), 0) / refs.length;
      const RANGE = { small: [2, 3], medium: [3, 6], large: [6, 9] };
      const nonEmpty = (c) => sets.some((s) => (s[c] ?? []).length > 0);
      let tot = [0, 0, 0];
      const rows = [];
      for (const z of st.zones) {
        let lo = 0, hi = 0, ex = 0;
        for (const md of z.modules ?? []) {
          const def = ZONE_MODULES.find((d) => d.type === md.type);
          if (def.kind === "slotai") {
            const s = Math.max(0, ...sets.map((x) => x.defense?.size ?? 0));
            lo += s; hi += s;
            ex += sizeByRef.get(G.resolveDefenseGroup(enemy.faction, enemy.sets)) ?? s;
          } else if (def.kind === "vehicle" || def.kind === "qrf-vehicle") {
            lo += 3 * md.budget; hi += 8 * md.budget;
            ex += (md.budget * md.vehicles.reduce((a, v) => a + seatGuess(v), 0)) / md.vehicles.length;
          } else if (def.kind === "fortification") {
            lo += 2 * md.budget; hi += 4 * md.budget;
            ex += md.budget * avg(G.resolveSentryPool(enemy.faction, enemy.sets));
          } else {
            let cls = (md.sizes ?? def.sizes).filter(nonEmpty);
            if (!cls.length) cls = ["small", "medium", "large"].filter(nonEmpty);
            lo += md.budget * Math.min(...cls.map((c) => RANGE[c][0]));
            hi += md.budget * Math.max(...cls.map((c) => RANGE[c][1]));
            ex += md.budget * avg(G.resolveGroupPool(enemy.faction, enemy.sets, md.sizes ?? def.sizes));
          }
        }
        for (const e of z.elements ?? []) {
          const s = e.kind === "static" ? 1 : ENEMY_GROUPS[enemy.faction].find((g) => g.id === e.group)?.size ?? 4;
          lo += s; hi += s; ex += s + (e.kind === "mounted-patrol" ? 0 : 0);
        }
        rows.push(`  ${(z.name ?? "?").padEnd(14)} r=${String(z.radius).padStart(3)}  builder ~${lo}–${hi}  expected ≈${ex.toFixed(1)}`);
        tot = [tot[0] + lo, tot[1] + hi, tot[2] + ex];
      }
      let propAI = 0;
      st.props.forEach((p, i) => {
        if (!p.defense) return;
        const ref = G.resolvePropDefenseGroup(enemy.faction, enemy.sets, p.defenseSizes, i);
        propAI += sizeByRef.get(ref) ?? 4;
      });
      console.log("ENEMY ESTIMATE (zone by zone)");
      console.log(rows.join("\n"));
      if (propAI) console.log(`  + prop defense groups: ${propAI} (not in the builder's zone total)`);
      const expected = tot[2] + propAI;
      console.log(`  TOTAL builder shows ~${tot[0]}–${tot[1]} (upper bound has mod slack); expected ≈${expected.toFixed(0)} with this faction's real group sizes`);
      if (expected < targetAI[0] || expected > targetAI[1]) W.push(`expected enemy ≈${expected.toFixed(0)} outside the target ${targetAI[0]}–${targetAI[1]}`);

      // AO
      const ao = st.sectors.find((s) => s.kind === "ao");
      if (!ao) W.push("no AO sector");
      else {
        const km2 = (ao.length * ao.width) / 1e6;
        console.log(`AO ${ao.length}×${ao.width} m = ${km2.toFixed(2)} km²`);
        if (km2 < targetAoKm2[0] || km2 > targetAoKm2[1]) W.push(`AO ${km2.toFixed(2)} km² outside ${targetAoKm2.join("–")} km²`);
        const inAo = (p) => {
          // inverse of layout.mjs rotateLocal (compass yaw, clockwise): lx = dx·cos − dz·sin
          const r = (ao.rotation * Math.PI) / 180;
          const dx = p.x - ao.x, dz = p.z - ao.z;
          const lx = dx * Math.cos(r) - dz * Math.sin(r), lz = dx * Math.sin(r) + dz * Math.cos(r);
          return Math.abs(lx) <= ao.length / 2 && Math.abs(lz) <= ao.width / 2;
        };
        for (const o of st.objectives) if (!inAo(o)) W.push(`objective ${o.taskTitle} is outside the AO sector`);
      }
      // objectives spacing
      for (const o of st.objectives) {
        const others = st.objectives.filter((q) => q !== o);
        if (!others.length) continue;
        const nearest = Math.min(...others.map((q) => dist(o, q)));
        if (nearest > 1500) W.push(`objective "${o.taskTitle}" is ${nearest.toFixed(0)} m from the nearest other objective (> 1.5 km)`);
      }
      const sp0 = st.spawn?.points?.[0];
      // reinforcements must come from the enemy's rear/flanks, never the players' side
      for (const z of st.zones) {
        for (const md of z.modules ?? []) {
          if (!md.origins) continue;
          const kind = ZONE_MODULES.find((d) => d.type === md.type)?.kind;
          if (!md.origins.length) W.push(`zone ${z.name}: QRF module without origins is skipped at export`);
          for (const o of md.origins) {
            const d = dist(o, z);
            if (d < 250 || d > 5000) W.push(`zone ${z.name}: QRF origin ${o.x},${o.z} is ${d.toFixed(0)} m from the zone (needs 250–5000)`);
            if (sp0) {
              const ang = angleBetween(bearing(z, o), bearing(z, sp0));
              if (ang < 100) W.push(`zone ${z.name}: QRF origin ${o.x},${o.z} arrives from the players' side (${ang.toFixed(0)}° off the approach axis, need ≥ 100°)`);
              for (const y of st.zones) {
                if (y === z || dist(o, y) > y.radius) continue;
                if (dist(sp0, y) < dist(sp0, z)) W.push(`zone ${z.name}: QRF origin ${o.x},${o.z} sits in zone ${y.name}, which players likely clear first`);
              }
            }
            if (kind === "qrf-vehicle" && checkRoads) {
              const r = roadNear(terrain, o.x, o.z, 150);
              if (!r.found) W.push(`zone ${z.name}: vehicle QRF origin ${o.x},${o.z} has no road within 150 m (vehicle won't spawn)`);
            }
          }
        }
        if (checkRoads && (z.modules ?? []).some((md) => md.type === "TS_ScenarioFrameworkPluginMountedPatrol")) {
          const r = roadNear(terrain, z.x, z.z, z.radius);
          if (!r.found) W.push(`zone ${z.name}: vehicle patrol but no road within the zone radius`);
        }
        for (const e of z.elements ?? []) {
          const pts = [e, ...(e.waypoints ?? [])];
          if (pts.some((p) => dist(p, z) > z.radius)) I.push(`zone ${z.name}: ${e.kind} (or a waypoint) outside the zone circle — allowed, widens its despawn range`);
        }
      }
      // spawn-on-object hazards
      for (const o of st.objectives.filter((q) => q.type === "destroy")) {
        for (const z of st.zones) {
          if ((z.modules ?? []).some((md) => md.type === "DefenseGroup") && dist(z, o) < 20)
            W.push(`zone ${z.name}: Defense Group spawns at the zone centre, ${dist(z, o).toFixed(0)} m from the destroy target — move the centre ≥ 20 m away`);
          for (const e of z.elements ?? []) if (dist(e, o) < 8) W.push(`zone ${z.name}: ${e.kind} within 8 m of the destroy target`);
        }
        const needsDemo = st.objectives.find((q) => q === o) && DESTROY_OBJECTS.find((d) => d.ref === o.objectRef);
        if (needsDemo && /Radar|Tower|VOR|Transmitter/i.test(needsDemo.label)) {
          const arsenal = [...(PF.arsenalItems ?? []), ...(PF.subfactionArsenalItems?.[playable.subfaction] ?? [])].map((i) => i.ref).concat(st.arsenalExtra);
          const names = arsenal.map((r) => ARSENAL_POOL.find((i) => i.ref === r)?.name ?? r);
          if (!names.some((nm) => /demo|charge|M112|TNT|explosive|PE4|C4/i.test(nm))) W.push(`"${needsDemo.label}" needs explosives — the arsenal has no demolition charge (add one via arsenalExtra)`);
        }
      }
      for (const o of st.objectives.filter((q) => q.type === "hvt")) I.push(`HVT "${o.taskTitle}": hides in the nearest building ≤ 75 m — confirm buildings on the sat render`);
      // markers: language + recon realism
      for (const mk of st.markers) {
        if (!mk.text) continue;
        if (russianMarkers && LATIN.test(mk.text) && !CYR.test(mk.text)) W.push(`marker "${mk.text}": players are ${playable.faction} → marker text should be Russian`);
        if (!russianMarkers && CYR.test(mk.text)) W.push(`marker "${mk.text}": players are ${playable.faction} → marker text must be English`);
      }
      const hostile = st.markers.filter((mk) => (mk.kind === "military" && mk.faction !== "blufor") || (mk.kind === "custom" && ["OPFOR", "RED"].includes(mk.color) && mk.quad !== "objective-marker"));
      const nonObjZones = st.zones.filter((z) => !st.objectives.some((o) => dist(o, z) < z.radius + 100));
      const marked = nonObjZones.filter((z) => hostile.some((mk) => dist(mk, z) <= Math.max(z.radius, 120)));
      if (nonObjZones.length && marked.length / nonObjZones.length > 0.7)
        W.push(`${marked.length}/${nonObjZones.length} non-objective zones carry an enemy marker — recon shouldn't spot everything (leave small patrols/garrisons unmarked)`);
      console.log(`markers: ${marked.length}/${nonObjZones.length} non-objective enemy zones marked`);
      // language of the texts
      if (CYR.test(name) || !LATIN.test(name)) W.push("mission name must be English");
      for (const k of ["situation", "objectives", "threats"]) if (!CYR.test(st.briefing?.[k] ?? "")) W.push(`briefing ${k} is not Russian`);
      for (const o of st.objectives) if (!CYR.test(o.taskTitle + o.taskDesc)) W.push(`task "${o.taskTitle}" is not Russian`);
      // loadouts
      const loNames = (st.loadouts ?? []).map((ref) => (PF.loadoutSets[playable.subfaction].find((l) => l.prefab === ref)?.name ?? ""));
      const vehs = st.spawn?.vehicles ?? [];
      if (loNames.some((nm) => /sniper|spotter|снайпер|наблюдат/i.test(nm)) && !(st.groups ?? []).some((g) => g.size === 2))
        W.push("sniper/spotter loadouts without a separate 2-man sniper squad");
      const armored = vehs.some((v) => G.vehicleSizeClass(v.type) === "heavy" && vehicleArmed(playable.faction, v.type));
      if (loNames.some((nm) => /^crew|crew commander|^экипаж$|^экипаж\b(?! вертол)|танкист/i.test(nm)) && !armored) W.push("crew loadouts but no armored vehicle at spawn");
      const heli = vehs.some((v) => G.vehicleSizeClass(v.type) === "heli");
      if (loNames.some((nm) => /pilot|helicopter|пилот|вертол/i.test(nm)) && !heli) W.push("pilot/heli-crew loadouts but no helicopter at spawn");
      // spawn layout
      if (st.spawn) {
        const items = vehs.map((v) => ({ x: v.x, z: v.z, rotation: v.rotation, ...SLOT[G.vehicleSizeClass(v.type)] }));
        for (let i = 0; i < items.length; i++)
          for (let j = i + 1; j < items.length; j++) if (G.rectsOverlap(items[i], items[j])) W.push(`spawn vehicles ${i + 1} and ${j + 1} overlap`);
        for (const [i, v] of items.entries()) {
          const dz = S.footprintDelta(v.x, v.z, v.w, v.len, v.rotation);
          if (dz > 1.5) W.push(`spawn vehicle ${i + 1} (${vehs[i].type}) sits on ${dz.toFixed(1)} m of slope`);
        }
        if ((st.spawn.crates?.length ?? 0) < Math.min(vehs.length, 8)) W.push(`${st.spawn.crates.length} crates for ${vehs.length} vehicles — put one next to every vehicle`);
        for (const [i, c] of (st.spawn.crates ?? []).entries()) {
          if (vehs.length && Math.min(...vehs.map((v) => dist(v, c))) > 10) W.push(`crate ${i + 1} is not next to a vehicle`);
          if (S.delta(c.x, c.z, 1.5) > 0.8) W.push(`crate ${i + 1} on a slope`);
        }
        for (const p of st.spawn.points) {
          for (const [i, v] of items.entries()) if (dist(p, v) < v.len / 2 + 5) W.push(`spawn point ${p.x},${p.z} crowds vehicle ${i + 1}`);
          const near = Math.min(...st.zones.map((z) => dist(p, z) - z.radius));
          if (near < 700) W.push(`spawn point is only ${near.toFixed(0)} m from the nearest enemy zone edge`);
        }
      }
      // props
      for (const p of st.props) {
        const e = p._e;
        const fp = e.fp;
        const dz = fp.d ? S.delta(p.x, p.z, fp.d / 2) : S.footprintDelta(p.x, p.z, Math.max(fp.w, 2), Math.max(fp.len, 2), p.rotation);
        if (dz > 3) W.push(`prop "${e.label}" at ${p.x},${p.z}: ${dz.toFixed(1)} m of slope under it (builder warns > 3 m)`);
        if (e.cat === "fortification" && sp0 && !/Checkpoint|Barricade/.test(e.label)) {
          const ang = angleBetween(p.rotation, bearing(p, sp0));
          if (ang > 100) I.push(`"${e.label}" at ${p.x},${p.z} faces ${p.rotation}° — ${ang.toFixed(0)}° away from the players' spawn direction (fine if it covers a flank/road on purpose)`);
        }
      }
      if (st.aiArty?.stopTrigger === null) I.push("AI artillery without a stop trigger fires until out of rounds");
      console.log("\nWARNINGS" + (W.length ? "" : ": none"));
      for (const w of W) console.log("  ! " + w);
      if (I.length) console.log("NOTES");
      for (const i of I) console.log("  - " + i);
      return { warnings: W, notes: I, expected };
    },

    /** writes <outDir>/<Name>.tsmission.json (+ overlay.json for render.py); keeps GUIDs of a previous save */
    save() {
      const m = M.build();
      mkdirSync(outDir, { recursive: true });
      const ids = missionIds(name);
      const file = join(outDir, `${ids.dirName}.tsmission.json`);
      if (existsSync(file)) {
        try {
          const prev = JSON.parse(readFileSync(file, "utf8"));
          if (prev.guids && prev.guidsName === m.guidsName) m.guids = prev.guids;
        } catch {}
      }
      // collision: an addon folder of this name that is NOT this mission
      const addon = join(ADDONS_DIR, ids.dirName, "addon.gproj");
      if (existsSync(addon)) {
        const guid = (readFileSync(addon, "utf8").match(/GUID "([0-9A-F]+)"/) || [])[1];
        if (guid !== m.guids.addon) console.log(`!! ${ADDONS_DIR}/${ids.dirName} already exists with GUID ${guid} — pick another mission name`);
      }
      writeFileSync(file, JSON.stringify(m, null, 2));
      writeFileSync(join(outDir, "overlay.json"), JSON.stringify(overlay(m, st)));
      console.log(`saved ${file}\noverlay ${join(outDir, "overlay.json")}`);
      return file;
    },
  };
  return M;
}

function roadNear(terrain, x, z, radius) {
  try {
    return JSON.parse(execFileSync("python", [ROAD_PY, terrain, "near", String(x), String(z), String(radius)], { encoding: "utf8" }));
  } catch {
    return { found: true, error: "road.py failed — check manually" };
  }
}

function overlay(m, st) {
  const ov = [];
  st.zones.forEach((z, i) => {
    ov.push({ type: "circle", x: z.x, z: z.z, r: z.radius, color: "#b24dff", label: z.name ?? `Zone ${i + 1}` });
    for (const md of z.modules ?? [])
      for (const o of md.origins ?? []) {
        ov.push({ type: "point", x: o.x, z: o.z, color: "#ff8800", label: `QRF→${z.name ?? i + 1}` });
        ov.push({ type: "line", pts: [[o.x, o.z], [z.x, z.z]], color: "#ff8800", dash: true });
      }
    for (const e of z.elements ?? []) {
      ov.push({ type: "point", x: e.x, z: e.z, color: "#7CFC00", label: e.kind === "static" ? "st" : e.kind });
      if (e.waypoints) ov.push({ type: "line", pts: [[e.x, e.z], ...e.waypoints.map((w) => [w.x, w.z]), [e.x, e.z]], color: "#7CFC00" });
      if (e.radius) ov.push({ type: "circle", x: e.x, z: e.z, r: e.radius, color: "#7CFC00", dash: true });
    }
  });
  for (const o of m.objectives) {
    ov.push({ type: "point", x: o.x, z: o.z, color: "#ff2020", label: o.type.toUpperCase() });
    if (o.radius) ov.push({ type: "circle", x: o.x, z: o.z, r: o.radius, color: "#ff2020", dash: true });
    if (o.delivery) ov.push({ type: "line", pts: [[o.x, o.z], [o.delivery.x, o.delivery.z]], color: "#ff2020", dash: true });
  }
  for (const p of st.props) {
    const fp = p._e.fp;
    if (fp.d) ov.push({ type: "circle", x: p.x, z: p.z, r: fp.d / 2, color: "#4ade80" });
    else {
      ov.push({ type: "poly", pts: G.itemWorldCorners({ x: fp.offX ?? 0, z: fp.offZ ?? 0, w: fp.w, len: fp.len }, p.x, p.z, p.rotation), color: "#4ade80", label: p._e.label.replace(/ \(.*\)$/, "") });
      const front = offset(p, p.rotation, (fp.len ?? 2) / 2);
      const tip = offset(front, p.rotation, 4);
      ov.push({ type: "line", pts: [[front.x, front.z], [tip.x, tip.z]], color: "#4ade80" });
    }
    if (p.defense) ov.push({ type: "circle", x: p.x, z: p.z, r: 30, color: "#4ade80", dash: true });
  }
  for (const s of m.sectors)
    ov.push({ type: "poly", pts: G.itemWorldCorners({ x: 0, z: 0, w: s.length, len: s.width }, s.x, s.z, s.rotation), color: s.kind === "ao" ? "#000000" : "#ff0000" });
  for (const mk of m.markers)
    ov.push({ type: "point", x: mk.x, z: mk.z, color: "#00c8ff", label: mk.text || (mk.kind === "military" ? `${mk.faction} ${mk.type}` : mk.quad) });
  const st2 = m.aiArty.enabled && m.aiArty.stopTrigger;
  if (st2) ov.push({ type: "circle", x: st2.x, z: st2.z, r: st2.radius, color: "#22d3ee", label: "STOP ARTY", dash: true });
  for (const p of m.spawn.spawnPoints) ov.push({ type: "circle", x: p.x, z: p.z, r: 10, color: "#22ff88", label: "SP" });
  for (const c of m.spawn.crates) ov.push({ type: "poly", pts: G.itemWorldCorners({ x: 0, z: 0, w: 2, len: 2 }, c.x, c.z, c.rotation), color: "#22ff88" });
  for (const v of m.spawn.vehicles) {
    const s = SLOT[G.vehicleSizeClass(v.type)];
    ov.push({ type: "poly", pts: G.vehicleWorldOutline({ x: 0, z: 0, ...s }, v.x, v.z, v.rotation), color: "#ffb000" });
  }
  return ov;
}
