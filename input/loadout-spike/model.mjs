// Offline loadout model: flattens prefab chains from text and predicts where each
// InitialInventoryItems item ends up. Rules follow what the Workbench spike measured.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

function tokens(s) { const out = []; const re = /"([^"]*)"|(\S+)/g; let m; while ((m = re.exec(s))) out.push(m[1] !== undefined ? { q: true, v: m[1] } : { q: false, v: m[2] }); return out; }
const mk = (head, parent, plus) => ({ head, parent, plus, props: new Map(), children: [], values: [] });
function parse(text) {
  const root = mk([], null, false); const stack = [root];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue; const cur = stack[stack.length - 1];
    if (line === "}") { if (stack.length > 1) stack.pop(); continue; }
    if (line.endsWith("{")) {
      let h = line.slice(0, -1).trim(); let plus = false; if (h.endsWith("+")) { plus = true; h = h.slice(0, -1).trim(); }
      let parent = null; const pm = h.match(/\s:\s"([^"]+)"$/); if (pm) { parent = pm[1]; h = h.slice(0, pm.index).trim(); }
      const n = mk(tokens(h).map((t) => t.v), parent, plus); cur.children.push(n); stack.push(n); continue;
    }
    const t = tokens(line); if (t[0].q) { for (const x of t) cur.values.push(x.v); continue; }
    cur.props.set(t[0].v, line.slice(t[0].v.length).trim().replace(/^"(.*)"$/, "$1"));
  }
  return root;
}
const ident = (n) => (n.head.length === 2 ? "m:" + n.head[1] : "k:" + n.head[0]);
function clone(n) { const c = mk([...n.head], n.parent, n.plus); for (const [k, v] of n.props) c.props.set(k, v); c.values = [...n.values]; c.children = n.children.map(clone); return c; }
export const refPath = (ref) => String(ref).replace(/^\{[0-9A-Fa-f]{16}\}/, "");
const fileOf = (ref) => refPath(ref).split("/").pop();
const child = (n, key) => n?.children.find((c) => c.head[0] === key && c.head.length !== 2) ?? null;
const num = (s, d = null) => (s === undefined || s === null ? d : Number(String(s).split(/\s+/)[0]));
const vec = (s) => (s ? s.split(/\s+/).map(Number) : null);

export function makeModel(ROOTS) {
  const cache = new Map(); const missing = new Set();
  const filesFor = (path) => (!path || !/\.\w+$/.test(path) ? [] : ROOTS.map((r) => join(r, path)).filter((p) => existsSync(p)));
  function loadCt(ref) { const f = filesFor(refPath(ref)); if (!f.length) return null; return parse(readFileSync(f[0], "utf8")).children[0] ?? null; }
  function merge(base, delta) {
    for (const [k, v] of delta.props) base.props.set(k, v);
    for (const d of delta.children) {
      const id = ident(d); const b = base.children.find((x) => ident(x) === id);
      if (!b) { let c = clone(d); if (d.parent && /\.ct$/i.test(d.parent)) { const ct = loadCt(d.parent); if (ct) { const m = clone(ct); m.head = [...d.head]; merge(m, d); c = m; } } base.children.push(c); continue; }
      if (d.head.length >= 2) b.head = [...d.head];
      const listLike = d.head.length === 1 && d.children.length === 0 && d.props.size === 0 && b.children.length === 0 && b.props.size === 0;
      if (listLike) { b.values = d.plus ? [...b.values, ...d.values] : [...d.values]; continue; }
      merge(b, d);
    }
    return base;
  }
  function resolve(ref, depth = 0) {
    const path = refPath(ref); const key = path.toLowerCase(); if (cache.has(key)) return cache.get(key);
    const files = filesFor(path); if (!files.length || depth > 25) { missing.add(path); cache.set(key, null); return null; }
    let node = null;
    for (const f of files) { const top = parse(readFileSync(f, "utf8")).children[0]; if (!top) continue; if (!node) { const base = top.parent ? resolve(top.parent, depth + 1) : null; node = base ? clone(base) : mk([...top.head], null, false); } merge(node, top); }
    cache.set(key, node); return node;
  }
  function* comps(n) { for (const c of n.children) if (c.head[0] === "components") for (const comp of c.children) { yield comp; yield* comps(comp); } }
  function itemInfo(ref) {
    const n = resolve(ref); if (!n) return null;
    for (const comp of comps(n)) {
      const attrs = child(comp, "Attributes"); if (!attrs) continue; const phys = child(attrs, "ItemPhysAttributes");
      return { weight: num(phys?.props.get("Weight")), strat: phys?.props.get("SizeSetupStrategy") ?? null, dims: vec(phys?.props.get("ItemDimensions")), vol: num(phys?.props.get("ItemVolume")), common: attrs.props.get("CommonItemType") ?? null };
    }
    return { weight: null, strat: null, dims: null, vol: null, common: null };
  }
  function* compsNested(n, parentComp) { for (const c of n.children) if (c.head[0] === "components") for (const comp of c.children) { yield [comp, parentComp]; yield* compsNested(comp, comp); } }
  function storagesOf(n) {
    const out = []; const byNode = new Map();
    for (const [comp, parentComp] of compsNested(n, null)) {
      const cls = comp.head[0]; if (!/Storage\w*Component$/.test(cls) || /Manager/.test(cls)) continue; if (comp.props.get("Enabled") === "0") continue;
      const slots = (child(comp, "InitialStorageSlots")?.children ?? []).map((s) => ({ name: s.head[1], cls: s.head[0], enabled: s.props.get("Enabled") !== "0",
        allowed: child(s, "AllowedItemTypes")?.values ?? [], compat: child(s, "m_aCompatibleItemTypes")?.values ?? [], prefab: s.props.get("Prefab") ?? "" }));
      const purposeRaw = comp.props.get("StoragePurpose"); let purpose = purposeRaw ? Number(purposeRaw.split(/\s+/)[0]) : null;
      const isSlots = /EquipmentStorage/.test(cls); const isBag = /UniversalInventoryStorage|FilteredInventoryStorage/.test(cls);
      if (purpose === null) purpose = isSlots ? 0x40 : 1;
      const entry = { cls, isSlots, isBag, purpose, parent: byNode.get(parentComp) ?? null }; byNode.set(comp, entry);
      out.push(Object.assign(entry, { maxVol: num(comp.props.get("MaxCumulativeVolume")), maxDims: vec(comp.props.get("MaxItemSize")), maxW: num(comp.props.get("m_fMaxWeight")), slots }));
    }
    return out;
  }
  function clothSlots(n) {
    const m = new Map();
    for (const comp of comps(n)) {
      if (!/^(BaseLoadoutClothComponent|BaseLoadoutManagerComponent)$/.test(comp.head[0]) && !/NodeStorageComponent$/.test(comp.head[0])) continue;
      const slots = child(comp, "Slots"); if (!slots) continue;
      for (const s of slots.children) if (s.props.has("Prefab")) m.set(s.head[1].toLowerCase(), { name: s.head[1], ref: s.props.get("Prefab") });
    }
    return m;
  }
  function character(ref) {
    const n = resolve(ref); if (!n) return null; const entries = [];
    for (const comp of comps(n)) if (comp.head[0] === "SCR_InventoryStorageManagerComponent") {
      for (const e of child(comp, "InitialInventoryItems")?.children ?? []) entries.push({ guid: e.head[1], target: e.props.get("TargetStorage") ?? "", purpose: num(e.props.get("TargetPurpose")), items: child(e, "PrefabsToSpawn")?.values ?? [] });
    }
    return { slots: clothSlots(n), entries };
  }
  function allInstances(slots, target, prefix, depth, out) {
    if (depth > 5) return out;
    for (const { name, ref } of slots.values()) {
      if (!ref) continue; const node = resolve(ref); if (!node) continue; const path = prefix + name + "/" + fileOf(ref);
      if (refPath(ref).toLowerCase() === target.toLowerCase()) out.push({ node, ref, path });
      allInstances(clothSlots(node), target, path + "/", depth + 1, out);
    }
    return out;
  }
  function candidates(ch, target) {
    if (!target) return { err: "no-target" };
    if (/^(\{[0-9A-Fa-f]{16}\})?Prefabs\//i.test(target)) { const all = allInstances(ch.slots, refPath(target), "", 0, []); return all.length ? { list: all, fmt: "prefab-path" } : { err: "prefab-not-worn", fmt: "prefab-path" }; }
    const parts = target.split("/"); if (parts.length < 2 || parts.length % 2) return { err: "malformed" };
    let slots = ch.slots; let node = null; let ref = null; let path = "";
    for (let i = 0; i < parts.length; i += 2) {
      const s = slots.get(parts[i].toLowerCase()); if (!s) return { err: "no-slot" }; if (!s.ref) return { err: "empty-slot" };
      if (fileOf(s.ref).toLowerCase() !== parts[i + 1].toLowerCase()) return { err: "file-mismatch" };
      ref = s.ref; node = resolve(ref); if (!node) return { err: "unresolved" }; path += (path ? "/" : "") + s.name + "/" + fileOf(ref); slots = clothSlots(node);
    }
    return { list: [{ node, ref, path }], fmt: "slot-path" };
  }
  // opts.engineItems: Map(lower file path -> {vol, weight, dims[], common}); opts.engineCaps: Map(lower prefab path -> [{cls, maxVol, maxDims[], maxLoad}])
  function place(charRef, opts = {}) {
    const ch = character(charRef); if (!ch) return null; const state = new Map(); const out = [];
    for (const e of ch.entries) {
      if (!e.items.length) continue; const c = candidates(ch, e.target);
      for (const it of e.items) {
        const rec = { entry: e.guid, target: e.target, purpose: e.purpose, item: fileOf(it), where: null, reason: null, fmt: c.fmt ?? null, paths: (c.list ?? []).map((x) => x.path.toLowerCase()) };
        out.push(rec); if (c.err) { rec.reason = c.err; continue; }
        const eng = opts.engineItems?.get(refPath(it).toLowerCase()); const txt = itemInfo(it);
        if (!eng && !txt) { rec.reason = "item-unresolved"; continue; }
        const info = eng ?? { vol: txt.vol ?? 0, weight: txt.weight ?? 0, dims: txt.dims, common: txt.common ?? "NONE" };
        const want = e.purpose === 64 ? 0x40 : 1;
        for (const cand of c.list) {
          let sts = storagesOf(cand.node);
          const caps = opts.engineCaps?.get(refPath(cand.ref).toLowerCase());
          const bags = sts.filter((x) => x.isBag);
          const engOf = (x) => { if (!caps) return null; const nth = sts.filter((y) => y.cls === x.cls).indexOf(x); return caps.filter((y) => y.cls === x.cls)[nth] ?? null; };
          if (caps) sts = sts.map((x) => { const e2 = engOf(x); if (e2) x.purpose = e2.purpose; return x; });
          const capOf = (b) => { const cap = engOf(b); return { maxVol: cap ? cap.maxVol : b.maxVol ?? (b.maxDims ? b.maxDims[0] * b.maxDims[1] * b.maxDims[2] : 1), maxDims: cap ? cap.maxDims : b.maxDims ?? [100, 100, 100], maxW: cap ? cap.maxLoad : b.maxW ?? 0 }; };
          const fits = (b, consume, noDims) => { const { maxVol, maxDims, maxW } = capOf(b); const key = cand.path + "#bag" + bags.indexOf(b); const st = state.get(key) ?? { vol: 0, w: 0 };
            const sd = info.dims ? [...info.dims].sort((a, b2) => a - b2) : null; const md = [...maxDims].sort((a, b2) => a - b2);
            const volOk = st.vol + info.vol <= maxVol + 1e-3; const wOk = st.w + info.weight <= maxW + 1e-6; const dimOk = noDims || !sd || sd.every((d, i) => d <= md[i] + 1e-3);
            if (volOk && wOk && dimOk) { if (consume) { st.vol += info.vol; st.w += info.weight; state.set(key, st); } return null; }
            return !volOk ? "volume" : !dimOk ? "dims" : "weight"; };
          for (const s of sts) {
            if (!(s.purpose & want)) continue;
            if (s.isSlots) {
              for (const sl of s.slots) {
                const key = cand.path + "#" + s.cls + "#" + sl.name; if (state.get(key)) continue;
                if (sl.prefab && sl.enabled) continue; // pre-filled by the prefab itself
                const filt = [...new Set([...sl.allowed, ...sl.compat])]; if (filt.length && !filt.includes(info.common ?? "NONE")) continue;
                if (opts.ruleH !== false && s.parent?.isBag) { if (info.vol > capOf(s.parent).maxVol + 1e-3) { rec.reason = "parent-bag-capacity"; continue; } }
                state.set(key, true); rec.where = cand.path; rec.reason = null; break;
              }
            } else if (s.isBag) {
              const why = fits(s, true); if (!why) { rec.where = cand.path; rec.reason = null; } else rec.reason = why;
            }
            if (rec.where) break;
          }
          if (rec.where) break;
        }
        if (!rec.where && !rec.reason) rec.reason = "no-storage";
      }
    }
    return out;
  }
  return { resolve, itemInfo, storagesOf, clothSlots, character, place, missing };
}
