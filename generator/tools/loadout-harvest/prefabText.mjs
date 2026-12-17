// Prefab text flattening, used for ONE thing: the GUIDs of a character prefab's
// InitialInventoryItems members. The engine API hands out the effective entry
// list (targets, purposes, items) but not the members' GUIDs, and the edited-kit
// emission has to blank every inherited member by GUID.
//
// Text is not trusted on its own (extractions have no .meta, two addons can ship
// different resources at one path, an extraction can lag the installed mod), so
// harvest.mjs accepts a GUID list only when the entry list flattened here equals
// the list the engine reported for the same prefab.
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
// block identity: "Type id" members merge by id, everything else by its key
const ident = (n) => (n.head.length === 2 ? "m:" + n.head[1] : "k:" + n.head[0]);
function clone(n) { const c = mk([...n.head], n.parent, n.plus); for (const [k, v] of n.props) c.props.set(k, v); c.values = [...n.values]; c.children = n.children.map(clone); return c; }
function merge(base, delta) {
  for (const [k, v] of delta.props) base.props.set(k, v);
  for (const d of delta.children) {
    const id = ident(d); const b = base.children.find((x) => ident(x) === id);
    if (!b) { base.children.push(clone(d)); continue; }
    if (d.head.length >= 2) b.head = [...d.head];
    const listLike = d.head.length === 1 && d.children.length === 0 && d.props.size === 0 && b.children.length === 0 && b.props.size === 0;
    if (listLike) { b.values = d.plus ? [...b.values, ...d.values] : [...d.values]; continue; }
    merge(b, d);
  }
  return base;
}
const refPath = (ref) => String(ref).replace(/^\{[0-9A-Fa-f]{16}\}/, "");
const child = (n, key) => n?.children.find((c) => c.head[0] === key && c.head.length !== 2) ?? null;

/** roots: extraction folders, base game first. policy: "layered" = every root's file at a path is a
 * delta over the earlier ones (a mod OVERRIDING a vanilla prefab); "last" = only the last root's file
 * counts (a mod shipping its OWN resource at a vanilla path, e.g. the SFS loadout packs).
 * overlays: addons loaded in every mission (ACE Medical overrides the medic kits) — always deltas on top. */
export function makeFlattener(roots, policy, overlays = []) {
  const cache = new Map();
  const at = (dirs, path) => (!path || !/\.\w+$/.test(path) ? [] : dirs.map((r) => join(r, path)).filter((p) => existsSync(p)));
  const filesFor = (path) => at(roots, path);
  function resolve(ref, depth = 0) {
    const path = refPath(ref); const key = path.toLowerCase(); if (cache.has(key)) return cache.get(key);
    let files = filesFor(path); if (!files.length || depth > 25) { cache.set(key, null); return null; }
    if (policy === "last") files = files.slice(-1);
    files = [...files, ...at(overlays, path)];
    let node = null;
    for (const f of files) { const top = parse(readFileSync(f, "utf8")).children[0]; if (!top) continue; if (!node) { const base = top.parent ? resolve(top.parent, depth + 1) : null; node = base ? clone(base) : mk([...top.head], null, false); } merge(node, top); }
    cache.set(key, node); return node;
  }
  /** → [{ guid, target, purpose, items }] in member order, or null when the prefab is not in the extractions */
  return function entries(ref) {
    const n = resolve(ref); if (!n) return null;
    const walk = function* (node) { for (const c of node.children) if (c.head[0] === "components") for (const comp of c.children) { yield comp; yield* walk(comp); } };
    for (const comp of walk(n)) {
      if (comp.head[0] !== "SCR_InventoryStorageManagerComponent") continue;
      return (child(comp, "InitialInventoryItems")?.children ?? []).map((e) => ({
        guid: String(e.head[1] ?? "").replace(/[{}]/g, ""),
        target: e.props.get("TargetStorage") ?? "",
        purpose: e.props.has("TargetPurpose") ? Number(e.props.get("TargetPurpose")) : 1,
        items: child(e, "PrefabsToSpawn")?.values ?? [],
      }));
    }
    return [];
  };
}
