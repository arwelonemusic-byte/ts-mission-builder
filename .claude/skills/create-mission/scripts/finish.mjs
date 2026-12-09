// Final step of /create-mission: take the builder export captured from the
// browser (files the builder wrote through the stubbed folder picker + the
// builder's own saved mission state) and write the two deliverables:
//   1. the addon      → <Workbench addons>/<Addon_Dir>/        (builder output, written in the builder's order)
//   2. builder export → generated-missions/<name-slug>-<author-slug>/mission.json + thumbnail.jpg
//      (same folder naming as the get-missions skill's ingest.mjs)
//
//   node finish.mjs <capture.json> [--force-other]
//
// capture.json = { files: {"<Dir>/<path>": {t:"text"|"b64", d}}, mission: "<localStorage mission JSON>" }
// (see SKILL.md, "Builder export"). An existing addon folder / export folder is
// overwritten only when it holds THIS mission (same addon GUID); --force-other
// overrides that guard. The capture file is deleted afterwards (~10 MB).
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { ADDONS_DIR, GENERATED_DIR } from "./kit.mjs";

const [capPath, ...flags] = process.argv.slice(2);
if (!capPath) {
  console.log("usage: node finish.mjs <capture.json> [--force-other]");
  process.exit(1);
}
const force = flags.includes("--force-other");
let cap = JSON.parse(readFileSync(capPath, "utf8"));
if (typeof cap === "string") cap = JSON.parse(cap); // browser_evaluate may double-encode
const mission = typeof cap.mission === "string" ? JSON.parse(cap.mission) : cap.mission;
const files = cap.files;
const paths = Object.keys(files);
if (!paths.length) throw new Error("capture has no files — did the export run?");
const dir = paths[0].split("/")[0];
const gprojEntry = files[`${dir}/addon.gproj`];
if (!gprojEntry) throw new Error("capture has no addon.gproj");
const guid = gprojEntry.d.match(/GUID "([0-9A-F]+)"/)[1];
if (mission.guids?.addon !== guid) throw new Error(`captured mission state (${mission.guids?.addon}) doesn't match the exported addon (${guid})`);

// ---- 1. addon ----
const target = join(ADDONS_DIR, dir);
if (existsSync(join(target, "addon.gproj"))) {
  const old = (readFileSync(join(target, "addon.gproj"), "utf8").match(/GUID "([0-9A-F]+)"/) || [])[1];
  if (old !== guid && !force) throw new Error(`${target} holds a DIFFERENT mission (GUID ${old}) — rename the mission, or pass --force-other`);
}
for (const rel of paths) {
  const { t, d } = files[rel];
  const abs = join(ADDONS_DIR, ...rel.split("/"));
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, t === "text" ? Buffer.from(d, "utf8") : Buffer.from(d, "base64"));
}
const written = new Set(paths.map((p) => p.split("/").slice(1).join("/")));
const stale = [];
const walk = (p) => {
  for (const e of readdirSync(p)) {
    const abs = join(p, e);
    if (statSync(abs).isDirectory()) walk(abs);
    else {
      const rel = relative(target, abs).split("\\").join("/");
      if (!written.has(rel) && rel !== "resourceDatabase.rdb") stale.push(rel);
    }
  }
};
walk(target);
console.log(`addon: ${paths.length} files → ${target}`);
if (stale.length) console.log(`  files in the folder that this export did NOT write (from an older export or Workbench — review, not deleted):\n  - ${stale.join("\n  - ")}`);

// ---- 2. builder export folder ----
const CYRILLIC = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const slug = (s) =>
  String(s || "").toLowerCase().replace(/[Ѐ-ӿ]/g, (c) => (c in CYRILLIC ? CYRILLIC[c] : "-")).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const out = join(GENERATED_DIR, `${slug(mission.displayName)}-${slug(mission.author) || "unknown"}`);
if (existsSync(join(out, "mission.json"))) {
  const old = JSON.parse(readFileSync(join(out, "mission.json"), "utf8"));
  if (old.guids?.addon !== guid && !force) throw new Error(`${out} holds a DIFFERENT mission — rename, or pass --force-other`);
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "mission.json"), JSON.stringify(mission, null, 2));
const thumb = typeof mission.thumbnail === "string" && mission.thumbnail.match(/^data:image\/(\w+);base64,(.+)$/s);
if (thumb) writeFileSync(join(out, `thumbnail.${thumb[1] === "jpeg" ? "jpg" : thumb[1]}`), Buffer.from(thumb[2], "base64"));
console.log(`builder export: ${out} (mission.json${thumb ? " + thumbnail.jpg" : ", no thumbnail"})`);

unlinkSync(capPath);
console.log(`removed ${capPath}`);
