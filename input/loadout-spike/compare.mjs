// Compares engine truth (TSLS run) with the offline model. Usage: node compare.mjs <run.txt> <lists.json> <root1> [root2...]
import { readFileSync } from "node:fs";
import { makeModel, refPath } from "./model.mjs";

const [, , RUN, LISTS, ...ROOTS] = process.argv;
const lists = JSON.parse(readFileSync(LISTS, "utf8"));
const model = makeModel(ROOTS);
const file = (ref) => String(ref).split("/").pop();
const vecOf = (s) => (s ? s.replace(/[<>]/g, "").split(",").map(Number) : null);
const bump = (m, k, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
const show = (m, n = 15) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `    ${String(v).padStart(6)}  ${k}`).join("\n");

// ---------- parse run ----------
const chars = new Map(); const items = new Map(); const owners = new Map();
for (const line of readFileSync(RUN, "utf8").split(/\r?\n/)) {
  const f = line.split("|"); if (f[0] !== "TSLS") continue;
  if (f[1] === "A") { const o = { ref: f[3], fail: f[4] === "SPAWNFAIL", ownVol: +f[4], ownW: +f[5], dims: vecOf(f[6]), totVol: +f[7], totW: +f[8], common: f[9], storages: [], slots: [] }; items.set(+f[2], o); owners.set("A" + f[2], o); continue; }
  if (f[1] === "C") { const o = { idx: +f[2], pass: +f[3], ref: f[4], fail: f[5] === "SPAWNFAIL", storages: [], slots: [] }; if (o.pass === 1 || o.fail) chars.set(o.idx, o); owners.set("C" + f[2] + "." + f[3], o); continue; }
  if (f[1] !== "S" && f[1] !== "L") continue; const o = owners.get(f[2]); if (!o) continue;
  if (f[1] === "S") o.storages.push({ path: f[3], cls: f[4], k: +f[5], slots: +f[6], maxVol: +f[7], occ: +f[8], maxDims: vecOf(f[9]), maxLoad: +f[10], purpose: +f[11], prio: +f[12] });
  else o.slots.push({ path: f[3], k: +f[4], i: +f[5], slot: f[6], ref: f[7] ?? "", ownVol: +f[8], ownW: +f[9], dims: vecOf(f[10]), totVol: +f[11], totW: +f[12], common: f[13] });
}
// engine tables
const engineItems = new Map(); const engineCaps = new Map();
const addItem = (l) => { if (!l.ref || !(l.ownVol >= 0)) return; engineItems.set(refPath(l.ref).toLowerCase(), { vol: l.ownVol, weight: l.ownW, dims: l.dims, common: l.common || "NONE" }); };
for (const o of [...chars.values(), ...items.values()]) {
  for (const l of o.slots) {
    addItem(l); if (!l.ref) continue;
    const childPath = (l.path ? l.path + "/" : "") + l.slot + "/" + file(l.ref);
    const sts = o.storages.filter((s) => s.path === childPath); if (sts.length) engineCaps.set(refPath(l.ref).toLowerCase(), sts);
  }
}
for (const o of items.values()) { if (!o.fail) { addItem(o); const sts = o.storages.filter((s) => s.path === ""); if (sts.length) engineCaps.set(refPath(o.ref).toLowerCase(), sts); } }

// ---------- 1. item attributes: text vs engine ----------
const itemStat = { n: 0, vol: 0, weight: 0, common: 0, noVolText: 0 }; const volMiss = new Map(); const noVol = [];
for (const [path, e] of engineItems) {
  const t = model.itemInfo(path); if (!t) continue; itemStat.n++;
  if (t.vol === null) { itemStat.noVolText++; noVol.push(`${file(path)} strat=${t.strat} dims=${t.dims} → engine vol=${e.vol} dims=${e.dims}`); }
  else if (Math.abs(t.vol - e.vol) > 0.5) { itemStat.vol++; bump(volMiss, `${file(path)} text=${t.vol} engine=${e.vol} strat=${t.strat}`); }
  if (t.weight !== null && Math.abs(t.weight - e.weight) > 0.005) itemStat.weight++;
  if ((t.common ?? "NONE") !== e.common) itemStat.common++;
}
console.log(`\n== ITEM ATTRIBUTES (${itemStat.n} distinct items seen in engine) ==`);
console.log(`text has no ItemVolume: ${itemStat.noVolText}; volume mismatch: ${itemStat.vol}; weight mismatch: ${itemStat.weight}; common-type mismatch: ${itemStat.common}`);
console.log("items without ItemVolume in text (sample):\n   " + noVol.slice(0, 14).join("\n   "));
console.log("volume mismatches (sample):\n" + show(volMiss, 8));

// ---------- 2. storage capacities: text vs engine ----------
const capStat = { n: 0, vol: 0, dims: 0, load: 0 }; const capMiss = [];
for (const [path, sts] of engineCaps) {
  const n = model.resolve(path); if (!n) continue; const txt = model.storagesOf(n).filter((s) => s.isBag); const eng = sts.filter((s) => /UniversalInventoryStorage|FilteredInventoryStorage/.test(s.cls));
  eng.forEach((e, i) => {
    const t = txt[i]; capStat.n++; if (!t) { capMiss.push(`${file(path)} engine bag #${i} has no text twin`); return; }
    const tv = t.maxVol ?? 1; const tw = t.maxW ?? 0;
    if (Math.abs(tv - e.maxVol) > 0.5) { capStat.vol++; capMiss.push(`${file(path)} maxVol text=${t.maxVol} engine=${e.maxVol} | maxDims text=${t.maxDims} engine=${e.maxDims}`); }
    if (Math.abs(tw - e.maxLoad) > 0.005) capStat.load++;
  });
}
console.log(`\n== BAG CAPACITIES (${capStat.n} bags) == volume mismatch ${capStat.vol}, weight-limit mismatch ${capStat.load}`);
console.log("   " + capMiss.slice(0, 12).join("\n   "));

// ---------- 3. placement: model vs engine ----------
const STRUCT = /NodeStorage|EquipedLoadoutStorage|EquipedWeaponStorage|WeaponAttachmentsStorage|SCR_CharacterInventoryStorageComponent/;
function cargo(ch) {
  const out = [];
  for (const l of ch.slots) { if (!l.ref) continue; const st = ch.storages.find((s) => s.path === l.path && s.k === l.k); if (!st || STRUCT.test(st.cls)) continue; out.push({ where: l.path, item: file(l.ref) }); }
  return out;
}
for (const variant of ["text tables", "engine tables"]) {
  const tot = { chars: 0, items: 0, agreePlaced: 0, agreeDropped: 0, modelPlacedEngineNot: 0, modelDroppedEnginePlaced: 0, elsewhere: 0 }; const pat = new Map(); const reasons = new Map(); const fmtStat = new Map(); const badChars = new Set();
  for (const ch of chars.values()) {
    if (ch.fail || /Prefabs\/Spike\//.test(ch.ref)) continue;
    const pred = model.place(ch.ref, variant === "engine tables" ? { engineItems, engineCaps } : {}); if (!pred) continue; tot.chars++;
    const eng = new Map(); for (const c of cargo(ch)) bump(eng, c.where.toLowerCase() + "::" + c.item.toLowerCase());
    const engAny = new Map(); for (const c of cargo(ch)) bump(engAny, c.item.toLowerCase());
    for (const p of pred) {
      tot.items++; const itemKey = p.item.toLowerCase();
      if (p.where) {
        const k = p.where.toLowerCase() + "::" + itemKey;
        if ((eng.get(k) ?? 0) > 0) { eng.set(k, eng.get(k) - 1); engAny.set(itemKey, engAny.get(itemKey) - 1); tot.agreePlaced++; bump(fmtStat, (p.fmt ?? "?") + " placed-ok"); }
        else { tot.modelPlacedEngineNot++; badChars.add(file(ch.ref)); bump(pat, `model PLACED, engine not there | ${p.target.replace(/[A-Za-z0-9_]+\.et/g, (m) => m)} | ${p.item}`); }
      } else p.pending = true;
    }
    for (const p of pred) {
      if (!p.pending) continue; const itemKey = p.item.toLowerCase();
      // model dropped: engine truth = is an unclaimed copy of this item anywhere in cargo?
      const hit = p.paths.find((w) => (eng.get(w + "::" + itemKey) ?? 0) > 0);
      if (hit !== undefined) { eng.set(hit + "::" + itemKey, eng.get(hit + "::" + itemKey) - 1); tot.modelDroppedEnginePlaced++; badChars.add(file(ch.ref)); bump(pat, `model DROPPED (${p.reason}), engine has it | ${p.target} | ${p.item}`); }
      else { tot.agreeDropped++; bump(reasons, p.reason); }
    }
  }
  console.log(`\n== PLACEMENT, model on ${variant} (${tot.chars} shipped characters, ${tot.items} entry items) ==`);
  console.log(`agree placed ${tot.agreePlaced}, agree dropped ${tot.agreeDropped}, model placed / engine not ${tot.modelPlacedEngineNot}, model dropped / engine has it ${tot.modelDroppedEnginePlaced}`);
  console.log(`agreement ${(100 * (tot.agreePlaced + tot.agreeDropped) / tot.items).toFixed(2)} %; characters with any disagreement: ${badChars.size}`);
  console.log("engine-confirmed drops by model reason:\n" + show(reasons));
  console.log("by target format:\n" + show(fmtStat));
  console.log("disagreement patterns:\n" + show(pat, Number(process.env.NPAT ?? 14)));
}
console.log(`\nspawn failures: ${[...chars.values()].filter((c) => c.fail).length} characters, ${[...items.values()].filter((i) => i.fail).length} items; model missing prefabs: ${model.missing.size}`);
