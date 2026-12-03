---
name: advanced-slotting
description: Convert a TS mission addon from simple slotting (squads with a size, kits picked at the crate) to advanced slotting — TS Slots (seat rosters with kits and fireteam colours) on the playable faction's squads, crate role lock on, the pre-game lobby enabled and a lobby proxy prefab for every crate kit. Use when the user says /advanced-slotting, or asks to add TS slots / seats / a slot roster / the lobby or lobby proxies to an existing mission. Takes the mission (addon folder path or folder name under the Workbench addons dir) and a squad roster (screenshot, text or table: squad names with their seats).
---

# Advanced slotting

Hand-maintained missions (made in Workbench, or exported from the Builder before Simple slotting
was retired) still use simple slotting: each squad is a size, and players pick a kit at the
crate. This skill converts such a mission so it matches what the Builder now exports for a
rostered mission with the lobby on:

- **Seats**: `m_aTS_Slots { TS_SlotDef { m_sName, m_sLoadoutPrefab, m_bLeader, m_eTeam } }` on each
  roster squad's `SCR_GroupPreset` of the playable faction in the FactionManager override, with
  `m_iGroupSize` = seat count. Existing preset GUIDs are kept.
- **Role lock**: `TS_LoadoutLockComponent "{6E4C10CC00000001}" { m_bLockedOnStart 1 }` on the game
  mode, so the seats hand out kits and the crate doesn't (an admin can `/unlockroles`).
- **Lobby**: `TS_PreGameComponent "{A1768C01858DA878}" { m_bEnabled 1 … m_aLobbyKits {…} }` on the game
  mode, plus `Prefabs/TS_Lobby/<kit file>_Lobby.et` (+ `.meta`) for **every distinct
  `TS_MissionLoadouts.conf` kit**, not only the seat kits: the crate still serves the others. These
  are the same files the Builder generator (`lobbyKitPrefabs` in `generator/lib.mjs`) and the toolkit's
  Generate Lobby Proxies plugin write, with stable GUIDs derived from the kit ref.

**`TS_MissionLoadouts.conf` is the source of truth for kits** (user rule): every seat gets one of
its loadouts. Never add kits to the conf or point a seat at a prefab the conf doesn't list. If a
role has no fitting kit, ask the user.

The tool is `scripts/slots.mjs`. Run it from the repo root:

```
node .claude/skills/advanced-slotting/scripts/slots.mjs inspect <mission>
node .claude/skills/advanced-slotting/scripts/slots.mjs apply   <mission> <roster.json> [--dry-run] [--auto-start N] [--faction {GUID}] [--world Worlds/X.ent]
node .claude/skills/advanced-slotting/scripts/slots.mjs check   <mission>        # seats / crate kits / lobby kits agree, every ref resolves
node .claude/skills/advanced-slotting/scripts/slots.mjs deps    <mission>        # temporary junctions for Workbench
node .claude/skills/advanced-slotting/scripts/slots.mjs compile <mission>        # headless compile + rdb rebuild
node .claude/skills/advanced-slotting/scripts/slots.mjs deps --remove
```

`<mission>` = an addon folder path, or a folder name under
`C:\Users\djdav\Documents\My Games\ArmaReforgerWorkbench\addons`.

## Workflow

1. **Inspect** the mission. It prints the playable faction, the squads in callsign order with their
   presets (size, seats if any), the crate kits (`m_sName` → prefab, max players), the role lock and
   the lobby state. It refuses missions where it can't find exactly one FactionManager and one
   `SCR_BaseGameMode` entity in the world's layers. If several factions are playable it asks for
   `--faction {GUID}`, and if the mission has several worlds it asks for `--world`.

2. **Transcribe the roster** into a JSON file in the session scratchpad:

   ```json
   {
     "squads": [
       { "name": "1'1", "seats": [
         { "name": "SL", "kit": "SL" },
         { "name": "RED - FTL", "kit": "FTL" },
         { "name": "RED - Rifleman AT", "kit": "Light Anti-tank" }
       ]},
       { "name": "1'6", "seats": [
         { "name": "PL", "kit": "PL" },
         { "name": "Medic", "kit": "Medic" }
       ]}
     ],
     "lobby": { "autoStartSeconds": 0 }
   }
   ```

   - **Squad `name`** matches a callsign of the playable faction: exactly, case-insensitively, or as
     a prefix ("1'1" matches "1'1 - Пехота"). Squads keep their callsign text. Renaming squads or
     adding callsigns is out of scope: ask the user, edit `m_sCallsign` by hand, then re-run. Check
     `m_aTS_DeniedGroupNames` on spawn points before renaming.
   - **Seat `name`** is the in-game seat title, copied verbatim with its team prefix ("RED - FTL").
     The roster screenshot's `@Role` tags are TS Hub sign-up roles: they aren't stored anywhere.
     The number next to a squad header is its seat count; check it against the seats you
     transcribed.
   - **`team`** is optional. By default it comes from a `RED/BLUE/GREEN/YELLOW -` prefix on the
     name, otherwise none (white). Set it explicitly (`"team": "green"`) only when the name has no
     prefix but the user wants a colour.
   - **Leader**: the first seat of each squad by default (the Builder rule). Set `"leader": true` on
     the right seat if the roster says otherwise.
   - **`kit`**: a conf loadout's `m_sName` (exact or case-insensitive), or the prefab's file name
     (`Character_NAPA_LAT`). The seat title decides the kit, not the `@tag`:
     Automatic Rifleman → the AR/RPK-type kit, Machine Gunner → the MG/PKM kit, Grenadier → GL,
     FTL → the conf's FTL / team-leader entry, SL / PL / Medic → their entries. "Rifleman AT" →
     the light/disposable AT kit (RPG-75/RPG-18/M72 class); a reusable launcher with rockets
     (RPG-7) is a dedicated AT gunner. When two kits fit equally well, or none fits, ask the user
     (one AskUserQuestion with all the open seats). Otherwise decide, and show the mapping in the
     report.
   - **`lobby.autoStartSeconds`** (or `--auto-start N`): only if the user asks. The default is no
     auto-start: an admin starts with START GAME or `/startgame`. An existing value is kept unless
     you pass a new one.
   - Squads left out of the roster stay simple. The script warns, because the role lock then also
     locks the crate for them.

3. **Dry run**: `apply <mission> <roster.json> --dry-run`. Check the seat table (seat → conf
   name → prefab → team → leader), the lobby kit list and the warnings. Fix the roster JSON and
   repeat until it's right.

4. **Apply** (same command without `--dry-run`). It copies every file it changes (layer(s),
   `resourceDatabase.rdb`) and the roster into
   `ArmaReforgerWorkbench\backups\<mission folder>_<date>_advanced-slotting[-N]\`, with a
   `RESTORE.md` listing the files it created. Then it writes the layer(s) and the lobby prefabs.
   - Line endings are preserved (some missions are CRLF). Braces are checked before writing.
   - **Re-runs are safe**: seat, preset and lobby-kit GUIDs are reused by position or kit, existing
     lobby prefabs are kept with their own meta GUIDs (also ones the toolkit plugin made), and
     re-applying the same roster changes nothing.
   - A lobby prefab path that exists with a different parent stops the run. That is the plugin's
     rule too; ask the user.

5. **Check** with `check <mission>`. Also run it on its own whenever the user has changed kits or
   seats later and asks whether the lobby still matches. It is read-only. It flags:
   - a seat whose kit isn't a conf loadout (matched by GUID), a squad whose `m_iGroupSize` differs
     from its seat count, a leader count other than 1;
   - the role lock not at 1 or the lobby not enabled;
   - a conf kit without an `m_aLobbyKits` entry (its players would wait on the naked proxy);
   - a lobby prefab whose file or `.meta` is missing, whose meta GUID differs from the entry, whose
     parent isn't the kit, or that lacks the suspend component / lobby VON acp;
   - any kit or lobby ref that resolves neither to a mission file (meta GUID) nor to an entry in a
     dependency's `resourceDatabase.rdb` (dependency closure: the Workbench addons dir first, then
     the game's workshop dir, then the game install).

   It notes, without failing: unused lobby prefabs, stale lobby entries for kits no longer in the
   conf, and lobby prefabs not yet in the mission's rdb. It reads the files on disk, so unsaved
   Workbench edits aren't covered. Kits edited as mission-local overrides (same path + the mod's
   GUID, which is what Workbench writes) need nothing new: the lobby prefab is a child of the kit's
   GUID and inherits the edit. A NEW kit in the conf needs `apply` again (same roster; it adds only
   the missing lobby prefab and entry) or the toolkit's Generate Lobby Proxies plugin.

6. **Verify in Workbench** (Workbench must be closed, Steam running):
   1. `deps <mission>` creates temporary junctions in the Workbench addons dir for every dependency
      that isn't there (through `addon-audit`'s `junction` command, which records them in
      `input/addon-audit/_junctions.json`). It refuses while other temporary junctions are on record.
   2. Optional but recommended, the **world-open check**: the headless compile doesn't parse layers.
      Run enfusion-mcp `wb_launch` with the mission's `addon.gproj`, then
      `wb_open_resource Worlds/<world>.ent`. On big terrains (Chernarus) the call times out on the
      client side while the world keeps loading, so poll the newest
      `ArmaReforgerWorkbench\logs\logs_*\console.log` for `Entities load`. Then scan `console.log` and
      `error.log` for `(E)`/`(W)` lines that name the mission (`$<project ID>:`, its folder name,
      `TS_SlotDef`, `TS_PreGame`, `TS_Lobby`, `Unknown class`/`Unknown keyword` with a mission
      path). The dependency mods' own noise (catalog `Unknown keyword`, orphan metas, `Wrong GUID`
      in their confs) isn't ours. Afterwards kill Workbench and run `wb_cleanup` with the mission
      folder, because `wb_launch` copies handler scripts into `Scripts/WorkbenchGame/EnfusionMCP`.
   3. `compile <mission>` runs a headless Workbench compile (game folder as working directory,
      `-wbModule ScriptEditor`), waits for `Module: Game; loaded`, kills it, and reports script
      errors, errors naming the mission, and whether `resourceDatabase.rdb` was rebuilt with the
      lobby prefabs. It refuses while handler scripts are still in the mission, and deletes the
      empty `Scripts/WorkbenchGame` folder `wb_cleanup` leaves behind. Run it after the world-open
      check so the saved rdb has no handler entries.
   4. `deps --remove`. Never leave the junctions behind.

7. **Report** to the user:
   - the seat table per squad (seat → kit → team, leader marked);
   - squads left simple and crate kits no seat uses;
   - lock and lobby state (auto-start or admin start), and the lobby kit count;
   - the backup folder and the check results;
   - what's still open: play-test the deploy screen and lobby, and republish the mission. Seats and
     the lobby only work with the published toolkit pak that has the slot roster and lobby kit-out
     (published 2026-11-26).

## Gotchas

- The crate conf must be the toolkit conf override: meta GUID `{2B1F00FB4CED5910}` at
  `Configs/Loadouts/TS_MissionLoadouts.conf`. `inspect`/`apply` warn if it isn't. A mission without
  that conf can't be converted: the seats need kits from it.
- The game mode must be a `GameModeSF.et` entity (the toolkit overrides that prefab and carries
  `TS_PreGameComponent` + `TS_LoadoutLockComponent` with the instance GUIDs written here). Anything
  else draws a warning; check the components exist before trusting the result.
- A seat's kit ignores the conf's `m_iMaxPlayers`. Limits only apply to crate picks, which the lock
  blocks anyway.
- Max 11 seats per squad is the Builder's cap (the deploy screen was tested with 9). More draws a
  warning, not an error.
- Don't run `apply` on a mission whose world is open in Workbench with unsaved changes. Workbench
  would overwrite the layer on its next save.
- Workbench launched from anywhere but the game folder pops "Can't find '58D0FB3206B6F859' game
  addon". `compile` sets the working directory itself.
