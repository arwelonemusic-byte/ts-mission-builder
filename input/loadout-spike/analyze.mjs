// Parses a TSLS run file. Usage: node analyze.mjs <run.txt> <lists.json> [mode]
import { readFileSync } from "node:fs";
const [, , RUN, LISTS, MODE = "tests"] = process.argv;
const lists = JSON.parse(readFileSync(LISTS, "utf8"));
const file = (ref) => String(ref).split("/").pop();
export function parseRun(path) {
  const chars = new Map(); const items = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const f = line.split("|"); if (f[0] !== "TSLS") continue;
    if (f[1] === "A") { items.push({ idx: +f[2], ref: f[3], ownVol: +f[4], ownW: +f[5], dims: f[6], totVol: +f[7], totW: +f[8], common: f[9], fail: f[4] === "SPAWNFAIL", storages: [], slots: [] }); continue; }
    if (f[1] === "C") { const k = f[2] + "." + f[3]; chars.set(k, { idx: +f[2], pass: +f[3], ref: f[4], fail: f[5] === "SPAWNFAIL", storages: [], slots: [] }); continue; }
    if (f[1] === "S" || f[1] === "L") {
      const tag = f[2]; let owner;
      if (tag[0] === "A") owner = items.find((i) => i.idx === +tag.slice(1)); else owner = chars.get(tag.slice(1));
      if (!owner) continue;
      if (f[1] === "S") owner.storages.push({ path: f[3], cls: f[4], k: +f[5], slots: +f[6], maxVol: +f[7], occ: +f[8], maxDims: f[9], maxLoad: +f[10], purpose: +f[11], prio: +f[12] });
      else owner.slots.push({ path: f[3], k: +f[4], i: +f[5], slot: f[6], ref: f[7] ?? "", ownVol: +f[8], ownW: +f[9], dims: f[10], totVol: +f[11], totW: +f[12], common: f[13] });
    }
  }
  return { chars, items };
}
const STRUCT = /ClothNodeStorage|HelmetNodeStorage|EquipedLoadoutStorage|EquipedWeaponStorage|WeaponAttachmentsStorage|SCR_CharacterInventoryStorageComponent/;
// cargo view: items that sit in bags or equipment slots (not the structure of clothing/weapons)
export function cargo(ch) {
  const out = [];
  for (const l of ch.slots) {
    if (!l.ref) continue;
    const st = ch.storages.find((s) => s.path === l.path && s.k === l.k);
    if (!st || STRUCT.test(st.cls)) continue;
    if (/WeaponAttachments/.test(st.cls)) continue;
    out.push({ where: l.path || "(character)", cls: st.cls, slot: l.slot, item: file(l.ref) });
  }
  return out;
}
const bag = (list) => { const m = new Map(); for (const c of list) { const k = `${c.where} [${c.cls.replace(/^SCR_|Component$/g, "")}] :: ${c.item}`; m.set(k, (m.get(k) ?? 0) + 1); } return m; };
if (MODE === "tests") {
  const { chars } = parseRun(RUN);
  const base = bag(cargo(chars.get("0.1")));
  console.log("BASELINE Character_US_Rifleman cargo:"); for (const [k, v] of [...base].sort()) console.log(`   ${v} × ${k}`);
  lists.tests.forEach((ref, n) => {
    const ch = chars.get(`${n + 1}.1`); console.log(`\n=== ${file(ref)}${ch ? "" : "  (NOT DUMPED)"}`); if (!ch) return;
    const b = bag(cargo(ch)); const keys = new Set([...base.keys(), ...b.keys()]);
    for (const k of [...keys].sort()) { const d = (b.get(k) ?? 0) - (base.get(k) ?? 0); if (d) console.log(`   ${d > 0 ? "+" : ""}${d}  ${k}`); }
    const w = ch.slots.filter((l) => /Rifle_|Backpack_/.test(l.ref) && !l.path).map((l) => file(l.ref.split("|")[0]));
    if (/X1/.test(ref)) { console.log("   top-level:", ch.slots.filter((l) => !l.path && l.ref).map((l) => `${l.slot}=${file(l.ref)}`).join(", ")); console.log("   full cargo:"); for (const [k, v] of [...b].sort()) console.log(`      ${v} × ${k}`); }
  });
}
