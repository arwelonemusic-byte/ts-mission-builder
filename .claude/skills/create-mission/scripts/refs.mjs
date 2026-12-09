// Reference missions from the community archive (generated-missions/, synced by
// /get-missions). Inspiration only — don't copy. Good sources are missions by
// galaxy and vonscheer WITH a full briefing; test exports (no briefing, "test" in
// the name) are noise.
//
//   node refs.mjs                    summary of galaxy/vonscheer missions with a real briefing
//   node refs.mjs all                every mission with a real briefing (any author)
//   node refs.mjs show <folder>      one mission's briefing, objectives, zones and markers in full
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GENERATED_DIR } from "./kit.mjs";

const [cmd, arg] = process.argv.slice(2);
const load = (d) => {
  const p = join(GENERATED_DIR, d, "mission.json");
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
};
const briefLen = (m) => {
  const b = m.briefing ?? {};
  return (b.situation ?? "").length + (b.objectives ?? "").length + (b.threats ?? "").length + (b.extra ?? []).reduce((a, e) => a + e.text.length, 0);
};

if (cmd === "show") {
  const m = load(arg);
  if (!m) throw new Error(`no mission.json in ${arg}`);
  const { thumbnail, ...rest } = m;
  console.log(JSON.stringify({ name: m.displayName, author: m.author, terrain: m.terrain, briefing: m.briefing, objectives: m.objectives, markers: m.markers, sectors: m.sectors, zones: m.zones, spawn: m.spawn, groups: m.groups, props: m.props }, null, 1));
} else {
  const who = cmd === "all" ? /./ : /galaxy|vonscheer/;
  for (const d of readdirSync(GENERATED_DIR).filter((d) => who.test(d))) {
    const m = load(d);
    if (!m || briefLen(m) < 300 || /test/i.test(m.displayName)) continue;
    const mods = {};
    for (const z of m.zones ?? []) for (const md of z.modules ?? []) mods[md.type.replace("TS_ScenarioFrameworkPlugin", "")] = (mods[md.type.replace("TS_ScenarioFrameworkPlugin", "")] ?? 0) + md.budget;
    console.log(`== ${d}: "${m.displayName}" ${m.terrain} ${m.playableFaction}/${m.playableSubfaction} vs ${m.enemyFaction} [${(m.enemyGroupSets ?? []).join(",")}]`);
    console.log(`   zones ${m.zones.length} (radii ${m.zones.map((z) => z.radius).join("/")}) ${JSON.stringify(mods)} elements ${m.zones.reduce((a, z) => a + (z.elements?.length ?? 0), 0)}`);
    console.log(`   objectives ${(m.objectives ?? []).map((o) => o.type).join(",")} | sectors ${(m.sectors ?? []).map((s) => `${s.kind} ${Math.round(s.length)}x${Math.round(s.width)}`).join(", ")} | markers ${(m.markers ?? []).length} | props ${(m.props ?? []).length}`);
    console.log(`   squads ${(m.groups ?? []).map((g) => `${g.name}:${g.size}`).join(", ")} | spawn vehicles ${(m.spawn?.vehicles ?? []).map((v) => v.type).join(",") || "-"} | briefing ${briefLen(m)} chars, extra: ${(m.briefing.extra ?? []).map((e) => e.title).join(" | ")}`);
  }
}
