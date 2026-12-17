// Explains verify mismatches: node mismatch.mjs <set> — reads the newest Workbench log and the verify cases.
import { readFileSync, readdirSync } from "node:fs";
const lib = await import("../../generator/lib.mjs");
const set = process.argv[2];
const dir = "web/public/data/kits"; const idx = JSON.parse(readFileSync(dir + "/index.json", "utf8"));
const cases = JSON.parse(readFileSync(`input/loadout-harvest/verify-${set}.json`, "utf8"));
const files = new Map(Object.entries(idx.factions).filter(([, e]) => !e.aliasOf && e.set === set).map(([k, e]) => [k, JSON.parse(readFileSync(dir + "/" + e.file, "utf8"))]));
const pool = JSON.parse(readFileSync(`${dir}/items-${set}.json`, "utf8")).items; const table = new Map(pool.map((i) => [i.r, i])); for (const f of files.values()) for (const it of f.items) if (!table.has(it.r)) table.set(it.r, it);
const logs = readdirSync("C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench/logs").filter((d) => d.startsWith("logs_")).sort(); const last = logs[logs.length - 1];
const text = readFileSync(`C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench/logs/${last}/console.log`, "utf8");
const chars = new Map(); let cur = null;
for (const l of text.split(/\r?\n/)) { const at = l.indexOf("TSLS|"); if (at < 0) continue; const f = l.slice(at).split("|");
  if (f[1] === "C" && f[3] === "1") { cur = { items: new Map(), st: new Map(), occ: new Map() }; chars.set(f[4].slice(1, 17), cur); }
  else if (f[1] === "S" && cur) { cur.st.set(f[3] + "#" + f[5], f[4]); if (/(Universal|Filtered)/.test(f[4]) && +f[7] > 1) cur.occ.set(f[3], +f[8]); }
  else if (f[1] === "L" && cur && f[7]) { const cls = cur.st.get(f[3] + "#" + f[4]) || ""; if (/(Universal|Filtered)InventoryStorageComponent$/.test(cls)) { if (!cur.items.has(f[3])) cur.items.set(f[3], []); cur.items.get(f[3]).push({ ref: f[7], tot: +f[11], w: +f[12] }); } } }
const vol = (it) => Math.max(0, it.v ?? 0, it.ev ?? 0, it.tv ?? 0), wt = (it) => Math.max(0, it.tw ?? it.w);
for (const c of cases) { if (c.kind !== "fuzz") continue; const ch = chars.get(c.ref.slice(1, 17)); const file = files.get(c.faction); if (!ch) continue;
  for (const cont of lib.kitContainers(file, c.base)) { if (!cont.bag) continue; const exp = lib.effectiveContents(cont, c.edit).c; const actL = [...(ch.items.get(cont.path) || [])]; const act = actL.map((x) => x.ref);
    const flags = exp.map((r) => { const i = act.findIndex((x) => x.slice(1, 17) === r.slice(1, 17)); if (i >= 0) { act.splice(i, 1); return false; } return true; });
    if (!flags.some(Boolean)) continue;
    console.log(`${c.base.split("/").pop()} ${cont.path} cap ${cont.bag.volume} dims ${cont.bag.dims.join("x")} maxW ${cont.bag.weight} | engine occupied ${ch.occ.get(cont.path)} | baseline had ${cont.bag.items.length} items`);
    exp.forEach((r, i) => { const it = table.get(r); const e = actL.find((x) => x.ref.slice(1, 17) === r.slice(1, 17)); console.log(`   ${flags[i] ? "DROPPED " : "ok      "}${r.split("/").pop()} model vol=${vol(it)} (v=${it.v} ev=${it.ev} tv=${it.tv}) d=${it.d} cd=${it.cd} w=${wt(it)}${e ? ` | engine in place: ${e.tot} cm3, ${e.w} kg` : ""}${cont.bag.items.includes(r) ? " [baseline]" : ""}`); }); } }
