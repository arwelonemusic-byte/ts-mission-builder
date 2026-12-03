---
name: create-mission
description: Design and generate a complete, playable TS Mission Builder mission end to end — pick the setting, scout the terrain, lay out objectives / enemy zones / fortifications / spawn / markers, write a Russian briefing, generate a cover image with Magnific, then export it through the web builder into the Workbench addons folder plus a builder export folder in generated-missions. Use when the user says /create-mission or asks Claude to create / make / design / build a mission (optionally with requirements like terrain, player or enemy faction, number of objectives, AI count, mission name, mods).
---

# Create mission

You are the mission designer. The user may pin any mission property in the request
(terrain, player faction, enemy faction, number/type of objectives, AI density, name,
mods, vehicles, squads…). **Explicit requests are hard constraints; everything the user
didn't mention is your call** — make deliberate, reasoned choices and say what you chose.

**Deliverables** (nothing else):
1. The mission addon, exported by the builder, in `C:\Users\djdav\Documents\My Games\ArmaReforgerWorkbench\addons\<Addon_Dir>` (`<Addon_Dir>` = mission name with non-alphanumerics → `_`).
2. The builder export folder `generated-missions\<name-slug>-claude\` = `mission.json` (re-importable via Load from file) + `thumbnail.jpg`.

**No Workbench run** — builder exports are proven; the user playtests and reports problems.
All scratch work (design script, renders, cover candidates) goes in the session scratchpad.

## Tools (`.claude/skills/create-mission/scripts/`, run from the repo root)

| script | use |
|---|---|
| `node terrain.mjs [key]` | terrain list / one terrain's tile + heightmap config |
| `node catalog.mjs factions \| faction <K> \| roster <K> \| mods \| props \| destroy \| markers` | what the builder can place: subfactions + loadout names, group sets, vehicles (armed/unarmed/size class), default arsenal (demo/AT flags), roster ids for hand-placed AI, prop labels, destroy targets, marker enums |
| `python render.py <terrain> <topo\|sat> x0 z0 x1 z1 <m/px> <grid m> <out.png> [overlay.json]` | map image with a labelled world grid (+ the kit's overlay). topo = in-game map (names, roads, buildings); sat = real imagery (trees, fences, rocks). Read the PNG to see it |
| `node hm.mjs <terrain> h x,z[,r] … \| peaks x0 z0 x1 z1 [n] \| los x0,z0 x1,z1` | heights + slope, high ground with prominence, terrain line of sight |
| `python road.py <terrain> snap\|near\|column …` | road snapping off the topo raster (optional spawn column on a road; road checks) |
| `kit.mjs` (library) | builds the builder save file, validates every ref, prints the enemy estimate + design-rule warnings, writes `overlay.json` |
| `node refs.mjs [all] \| show <folder>` | community reference missions (galaxy / vonscheer with a real briefing) — inspiration only |
| `node finish.mjs <capture.json>` | writes both deliverables from the browser capture |

Worked example (the first mission, "Endgame", with the user's review corrections applied):
`.claude/skills/create-mission/examples/endgame.mjs` — read it before writing a design script.

## Defaults (when the user doesn't say)

| property | default |
|---|---|
| enemy strength | **150–200 AI** by the kit's *expected* figure (lighter/heavier on request) |
| objectives | 2–3, different types, 300 m–1.5 km apart ("different locations, not too far from one another") |
| AO sector | 2–4 km² covering all objectives and the enemy zones that matter |
| squads | `1'1` 9, `1'2` 9, `1'6` 3 (add `1'3` for a bigger op); extra elements (sniper pair, crew) only per the loadout rules |
| author | `Claude` |
| terrain / factions | your choice — vary them between missions; vanilla Everon/Arland/Kolguyev are 1989 Cold War (US vs USSR/FIA) |

## Workflow

1. **Constraints.** List what the user pinned; everything else is open. Check the name
   isn't taken: `ls` the addons dir and `generated-missions/`.
2. **Setting.** `node catalog.mjs factions` / `faction <K>`; `node terrain.mjs`. Mod
   factions/vehicles need their mod id in the mission — the kit adds it automatically;
   never use a mod marked HIDDEN. Optional: `node refs.mjs` for how the community
   structures missions and briefings (don't copy).
3. **Start the cover early** (Magnific, below) — it runs while you scout.
4. **Scout.** Whole-map topo at 8 m/px with a 1 km grid → pick the AO; candidate areas
   at 2 m/px (topo, 250 m grid) for names, roads, buildings; satellite at 0.5 m/px for
   each objective site and 0.25 m/px for the spawn. `hm.mjs peaks` over the AO for the
   high ground the enemy would hold; `hm.mjs los` to check what a position can see.
5. **Design** (rules below): objectives → enemy zones → reinforcements → fortifications
   → markers → spawn → players/support → briefing. Invent a short, coherent story that
   explains why these objectives, in this place, now.
6. **Author** `<scratchpad>/<name>/design.mjs` with the kit (import it by URL — Windows
   ESM needs `file:///D:/VSCode_dev/arma-reforger/ts-mission-builder/.claude/skills/create-mission/scripts/kit.mjs`),
   run it, and iterate until `report()` shows **no warnings** you can't justify.
   Notes (not warnings) are judgment calls — explain them in the final report if kept.
7. **Verify visually.** Render the overlay: the whole AO on topo (2 m/px) and every
   objective, fortification cluster and the spawn on sat (0.25–0.5 m/px). Look for
   things inside buildings/trees, props on slopes, facing ticks pointing the wrong way,
   reinforcement lines crossing the players' side, vehicles off the road/in trees.
8. **Builder export** (Playwright MCP, below) → `node finish.mjs .playwright-mcp/capture.json`.
9. **Report** (format below).

## Design rules

**Language**
- Mission name: always **English**.
- Briefing: always **Russian** (situation / objectives / threats + extra sections — the
  community uses «Союзные силы», «Поддержка», «Замечания»). Task titles and descriptions
  are in-game text too → Russian.
- Markers: **English**, unless the players are USSR or RHS Russian forces (effective key
  `USSR` or `RHS_AFRF`, aliases included) → Russian. Objective codenames follow the marker
  language and are used verbatim in markers, tasks and briefing (e.g. `BISHOP` for US
  players; «СОКОЛ» for Soviet players).
- The builder starts missions at a random time of day → keep the briefing time-neutral.
- Fictional names only (no real commanders).

**Objectives** — types `hvt | clear | reach | destroy | deliver`.
- `destroy`: pick the target with `catalog.mjs destroy` (or any vehicle prefab ref).
  Radars/towers need explosives — make sure the arsenal has demo charges (the kit warns).
- `hvt`: the officer relocates into the nearest building ≤ 75 m → place it by buildings.
- `clear`: radius covers the compound; completes when no enemy is inside.
- A zone's Defense Group spawns at the zone **centre** → keep centres ≥ 20 m off destroy
  targets and out of buildings (the kit warns).

**Enemy zones** (modules: Defense Group, Garrison (buildings needed), Foot Patrols with a
size window, Vehicle Patrols (roads inside the radius), Fortifications (road checkpoints,
roads ≥ 4 m), Foot/Vehicle Reinforcements; plus hand-placed elements: static soldiers,
defense groups, foot/mounted patrol routes).
- **Overlap freely**: one large zone with patrols over an area, smaller tactical zones
  inside it for garrisons, defense groups and statics at specific spots.
- Garrisons where there are buildings; patrols in the ground between positions; a
  mounted patrol on the roads that connect objectives; statics/defense groups where a
  real defender would sit.

**Reinforcements** (QRF origins) come from the **enemy's rear or flanks**, from outside
the AO if needed — **never from the players' side or from places players will already
have cleared**. The kit warns when an origin is < 100° off the players' approach axis or
sits in a zone nearer the spawn than its target. Origins 250–5000 m from the zone;
vehicle origins need a road within 150 m (kit checks via road.py).

**Fortifications (props)** — think like the enemy: *where would I put my forces to
defend this?* Hills over the approach (`hm.mjs peaks`), road chokepoints, compound
entrances. Face them at the threat (rotation = compass bearing the prop faces; front =
local +Z) and check the **field of fire** on the satellite render and with `hm.mjs los`
— a nest facing into forest is useless. `defense: true` adds an enemy group at the prop
(counted in the kit's expected total). Slope under a prop ≤ 3 m.

**Markers** — assume pre-op recon: it found large concentrations, fortified positions and
armour/vehicle patrols, but **not** every small patrol, garrison in the woods or OP.
Leave a good share of positions unmarked so players get surprised (the kit warns above
70 % of non-objective zones marked). Always mark: objectives (marker + objective sector),
the AO sector, friendly spawn, axis-of-advance arrows. Arrow sprites point **east** at
rotation 0 (north = 270). Don't reveal unmarked positions in the briefing either.

**Spawn** — preferred: vehicles in a **column on a road** roughly facing the first
objective (`python road.py <t> column <headX> <headZ> <towardX> <towardZ> <lens> --spawn-after 1`
→ `M.spawnColumn(json, types)`; lens: light 6, heavy 10). Acceptable (the user's
"nice-to-have"): open ground lined up facing the objective, **provided it's roughly flat
and obstruction-free** — kit slope check + a 0.25 m/px sat look for trees, fences, rocks,
buildings. Either way **an arsenal crate next to every vehicle** (1–8 crates), spawn
point ≥ 10 m clear of vehicles, ≥ 700 m from the nearest enemy zone and out of its sight.
Enough seats for every player slot (trucks ~12, HMMWV/UAZ ~4); armed escort in front.

**Players**
- Infantry roles only by default. **No Sniper/Spotter** unless there's a separate 2-man
  sniper squad and the mission really needs one; **Crew** only with an armoured vehicle
  at spawn; pilots only with helicopters (the kit warns).
- Faction-appropriate vehicles from `catalog.mjs faction <K>`.
- Support is optional: player mortar (`arty`), enemy AI artillery with a stop trigger at
  a logical enemy node (e.g. the command post) — mention both in the briefing.

## Cover (Magnific)

1. Load the tools: `ToolSearch("select:mcp__claude_ai_Magnific__images_generate,mcp__claude_ai_Magnific__creations_wait,mcp__claude_ai_Magnific__account_balance")`; check the balance (≈100 credits per image).
2. `images_generate` with `mode: "seedream-5-pro"`, `aspectRatio: "3:2"`, `resolution: "2k"`, `count: 3`. Prompt: cinematic photo of the **players' faction in period-correct kit** (e.g. 1989 US: woodland BDU, PASGT helmet, M16A2; 1989 Soviet: afghanka, SSh-68, AK-74; modern RHS: current camo/optics) in the mission's landscape with its key objective visible; composition: **upper-left calm sky/background (TS logo sits there), lower-left dark calm foreground (the mission name is drawn there), subject in the centre/right**; muted colours, film grain; "No text, no logos, no watermark, no flags or insignia".
3. `creations_wait` on the new identifiers (never regenerate queued ones) → `curl -s -o coverN.png "<url>"` into the scratchpad → view downscaled copies → pick the one that works best under the template (logo top-left, title bottom-left).
4. `await M.cover("<path>")` in the design script (cover-fits to 1920×1200 JPEG; the builder composites the template + name at export). Give the user the chosen creation's `webUrl`.

## Builder export (Playwright MCP)

Dev server: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000` → if not 200,
start `npm run dev` in `web/` with `run_in_background` and wait for "Ready". Screenshots may
only be written under the repo (use `.playwright-mcp/`, gitignored).

**Import** (`browser_navigate` to `http://localhost:3000`, then `browser_run_code_unsafe`):
```js
async (page) => {
  const FILE = '<scratchpad>/<name>/<Addon_Dir>.tsmission.json';
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.route('**/api/generated', r => r.fulfill({ status: 204, body: '' })); // keep the telemetry archive clean
  await page.getByRole('tab', { name: /^(Mission|Миссия)$/ }).click();           // the file input lives on the Mission tab
  page.once('dialog', d => d.accept());                                         // "Replace the current mission?"
  await page.locator('input[type="file"][accept*="json"]').first().setInputFiles(FILE);
  await page.waitForTimeout(2000);
}
```
The MCP reports the confirm dialog as "Modal state" and drops the return value — the
`once` handler still accepts it. Verify with `browser_evaluate`
`() => { const m = JSON.parse(localStorage.getItem('ts-mission-builder-v1')); return [m.displayName, m.guids.addon, m.zones.length, m.objectives.length, m.props.length, !!m.thumbnail]; }`
(only if a modal really remains: `browser_handle_dialog accept`). Optionally screenshot the
Zones tab — its header shows the builder's own enemy range (= the kit's "builder shows").

**Export** (`browser_run_code_unsafe`) — stubs the folder picker so the builder writes into memory:
```js
async (page) => {
  await page.route('**/api/generated', r => r.fulfill({ status: 204, body: '' }));
  await page.evaluate(() => {
    window.__files = {};
    const mkDir = (path) => ({
      kind: 'directory', name: path.split('/').pop(),
      async getDirectoryHandle(name) { return mkDir(path ? path + '/' + name : name); },
      async getFileHandle(name) {
        const full = path ? path + '/' + name : name;
        return { kind: 'file', name, async createWritable() {
          const chunks = [];
          return { async write(c) { chunks.push(c); }, async close() { window.__files[full] = chunks.length === 1 ? chunks[0] : chunks.join(''); } };
        } };
      },
    });
    window.showDirectoryPicker = async () => mkDir('');
  });
  await page.getByRole('button', { name: /^(Generate|Создать)$/ }).click();
  await page.getByRole('button', { name: /^(Download|Скачать)$/ }).click({ timeout: 20000 });
  let last = -1, stable = 0;
  for (let i = 0; i < 120 && stable < 3; i++) {
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => Object.keys(window.__files).length);
    stable = n > 0 && n === last ? stable + 1 : 0;
    last = n;
  }
  return await page.evaluate(() => Object.keys(window.__files).join('\n'));
}
```
Expect ~25 files incl. `Images/<Name>.png` + `.edds` when there's a cover.

**Capture** (`browser_evaluate` with `filename: ".playwright-mcp/capture.json"`):
```js
() => { const files = {}; for (const [k, v] of Object.entries(window.__files)) { if (typeof v === 'string') files[k] = { t: 'text', d: v }; else { const u = new Uint8Array(v.buffer ?? v, v.byteOffset ?? 0, v.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); files[k] = { t: 'b64', d: btoa(s) }; } } return JSON.stringify({ files, mission: localStorage.getItem('ts-mission-builder-v1') }); }
```
Then `node .claude/skills/create-mission/scripts/finish.mjs .playwright-mcp/capture.json`.
It refuses to overwrite an addon/export folder that holds a DIFFERENT mission (rename
the mission instead), lists stale files it didn't write, and deletes the capture.

## Final report to the user

Short and concrete: name + one-line story; terrain/area; sides; each objective (type,
place, what it takes); AO size; enemy strength (kit expected + the builder's range —
explain the builder's upper bound is mod-sized slack); the notable design choices
(where reinforcements come from, what's deliberately unmarked, where the fortifications
sit and why, spawn layout); support; cover link; the two output paths; anything worth
watching in the playtest. Don't claim in-game behaviour you haven't seen.

## Gotchas

- Coordinates: world x = east, z = north, metres; `render.py` grids are labelled in
  world metres; the topo raster has its own dark 100 m / 1 km grid lines — ignore them
  when reading colours.
- Rotations are compass bearings (0 = north, clockwise) for vehicles, props, crates and
  sectors; markers use CSS rotation of the sprite (arrows: 0 = east).
- Sector `length` spans local X (east-west at rotation 0), `width` spans local Z.
- The kit keeps GUIDs when you re-save the same name into the same scratch folder; a
  renamed mission gets fresh ones (a different addon).
- The kit's `expected` uses the enemy faction's real roster group sizes; vehicle
  occupants are rough (cargo is filled — a covered truck patrol is ~14 AI).
- `report()` checks roads by calling `road.py` (python + numpy); `report({checkRoads:false})` to skip.
