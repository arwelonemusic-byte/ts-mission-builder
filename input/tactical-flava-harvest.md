# Tactical Flava — harvest notes (2026-12-17)

Author KERNOV. The "Tactical Flava" bundle `5D550926D43F1409` (v1.6.1) is a
pure dependency list (one composition, `BaseSandbags.et`) over nine
modules with vanity GUIDs `DEADC0DE0000000N`. Each module's gproj depends on
**Tactical Flava - Core** `DEADC0DE00000000` only, and Core depends on the
base game only. The Builder integrates modules individually (user
decision): **GAZ TIGR** as a vehicle mod and **Turrets** as the first
*equipment mod* (Arsenal Builder pool only). Never list the bundle: it pulls
about 3 GB. The Arma II Factions mod already depends on it, so missions with
A2 factions carry all of TF anyway.

All ten Workshop entries were on disk at the current versions (headless
downloader: "already up to date"); extractions in
`reference\Tactical Flava - <Title>` (gproj TITLEs; the TIGR one is "Tactical
Flava - GAZ TIGR"). The 2026-10-02 extractions of Core/Turrets sit in
`reference\_prev\`. Audit baselines seeded for TIGR, Turrets and Core
(`AUDIT_SETS` audits Core alongside each module); `audit.mjs check tftigr`
and `check tfturrets` both report every ref OK.

| GUID | Module | Version | Size | Builder |
|---|---|---|---|---|
| DEADC0DE00000000 | Core | 1.6.23 (2026-12-10) | 279 MB | transitive dep of both |
| DEADC0DE00000003 | GAZ TIGR | 1.6.5 (2026-12-08) | 202 MB | vehicle mod `tftigr` (27 keys) |
| DEADC0DE00000007 | Turrets | 1.6.3 (2026-12-01) | 125 MB | equipment mod `tfturrets` (18-item pool) |
| DEADC0DE00000005 | HMMWV | 1.6.14 | 156 MB | not integrated |
| DEADC0DE00000006 | M-ATV | 1.6.2 | 194 MB | not integrated |
| DEADC0DE00000002 | BM-21 | 1.6.4 | 61 MB | not integrated |
| DEADC0DE00000008 | 2B9 Vasilek | 1.6.2 | 77 MB | not integrated |
| DEADC0DE00000001 | Weapons | 1.6.1 | 1131 MB | not integrated |
| DEADC0DE00000004 | Clothes | 1.6.1 | 844 MB | not integrated |

Examination of all nine modules, with recommendations, lives in the
side-session notes (`tactical-flava-examination.md`). Summary of the skips:
- HMMWV: Mk19, CROWS and TOW are new, but the M2HB variants silently need
  M-ATV meshes.
- M-ATV: overlaps the WCS JLTV.
- BM-21 and 2B9: player-operated artillery systems.
- Weapons and Clothes: arsenal-only, 1.1 GB / 844 MB.

## Tactical Flava Core: what every TF module drags in

Core is mandatory, so its side effects apply to any mission using TIGR or
Turrets:

1. **All TF catalogs live in Core**, and they reference every module while
   Core depends on none of them:
   - `TF_RF/*`, `TF_US/*`.
   - Clean overrides of the vanilla `USSR/InventoryItems_EntityCatalog_USSR.conf`
     (+35 items: VSS/VAL, BM-21 rockets, 2B9 mags, AGS parts...) and
     `USSR/Vehicles_EntityCatalog_USSR.conf` (BM-21, 2B9, TIGR recon).

   With only some modules loaded, those vanilla catalogs hold dangling refs
   (vanilla Soviet arsenal boxes / GM editor). The Builder's own crate is
   `TS_CustomArsenal.conf` and is unaffected.
2. **Same-path copies of vanilla files under different GUIDs** (dirty
   overrides: the later-loaded file wins at the path):
   - Core `Assets/Vehicles/Wheeled/workspaces/Player_Wheeled_UAZ.asi`
     (…5C50DC vs vanilla …5C50DB): template swapped to Core's `M1240A1.ast`.
     Vanilla `Wheeled_Base.et` and `Helicopter_Base.et` use it, so this
     touches every vanilla wheeled vehicle and helicopter.
   - TIGR `Assets/Vehicles/Wheeled/UAZ469/workspaces/UAZ_player.asi` and
     `UAZ_vehicle.asi` (GUIDs +1): same template swap, and the 1.9
     "engine start out-off" animation lines are gone. Used by vanilla
     `UAZ469_base.et`.
   - Core `Prefabs/Weapons/MachineGuns/PKM/MG_PKM_mounted.et` (E578… vs
     E6F6…): drops the vanilla hit zone, recoil aim modifier and Rpl
     parent-node setting, and adds a PKMT magazine well (250-round box). Used
     by vanilla `UAZ469_weapon_mount_6T5_PKM.et` (the default Soviet armed
     patrol car) and `Tripod_6T5_PKM.et`.
   - Core `Prefabs/Vehicles/Core/Lights/Light_HazardLeft/Right.conf`.
3. **Clean overrides adding TF components to vanilla bases:**
   - `Character_Base.et`: `TF_RadarSignalComponent` (server-side registry per
     character) + `TF_CharacterWeaponRegisterComponent`, a class NO TF script
     defines (expect an "Unknown class" log line).
   - `Vehicle_Base` / `Helicopter_Base` / `Ammo_MortarShell_Base`: radar
     signal.
   - `GameMode_Base`: `TF_BFT_SyncGamemode`.
   - `DefaultPlayerController`: `TF_RpcManager`, with an EOnPostFrame.
   - `BTR70_Base`: smoke generator + oil jerrycans.
   - `Ural4320`: tow receiver.
   - `Mortar_M252`: guided projectile controller.
   - `FactionManager_Editor`: non-playable TF_RF / TF_US members (TF_RF lists
     USSR as friendly, TF_US lists US; harmless for Builder sides).
   - `LoadoutManager_Editor`, `EditorModeEdit`, `EditableEntityCore.conf`,
     `BaseGameModeSystems.conf`, and the input confs (`chimeraInputCommon` is
     also overridden by Fennek).
4. **Modded classes shared with the toolkit**: `SCR_BaseGameMode` (TF adds
   members + a constructor) and `SCR_PlayerController` (members). No
   colliding overrides.
5. **Hidden per-player block screen.** `Scripts/Game/UserActions/TF_FlipIronSightAction.c`
   defines `TF_Notify`, started from Core's modded `SCR_BaseGameMode`
   constructor. It compares the local Bohemia identity against a hard-coded
   list (one ID today) and on a match covers the screen with "You have been
   blocked from using this mod by violating Tactical Flava terms of use",
   repeating every ~20 s. Any update can extend the list. Re-check it on
   every `/addon-audit tftigr` / `tfturrets`:
   `grep -n "case (" Scripts/Game/UserActions/TF_FlipIronSightAction.c`.

## GAZ TIGR (`generator/mods/tf-tigr.mjs`, id `tftigr`)

- **Source**: Core's `Configs/EntityCatalog/TF_RF/Vehicles_EntityCatalog_TF_RF.conf`.
  It has 28 TIGR entries (the module ships no catalogs of its own); every
  GUID matches the TIGR rdb.
- **Excluded**: `Unarmed/WithAist/GAZ_TIGR_v2_Unarmed_Recon_1L271.et`. Its
  inventory carries the 1L271 radar kit and manual from the Turrets module,
  an undeclared cross-module dependency.
- **Not catalogued**: `GAZ_TIGR_v2_Arbalet.et` (base),
  `TEST_GAZ_TIGR_v2_Arbalet_KORD_Green.et`, `Probes/GAZ_Probe.et`.
- **Keys** `TF_TIGR_<fit>_<livery>`:
  - Fits: Unarmed, PKP, PKP_1P29, KORD, KORD_SPP, AGS17, AGS17_PAG17,
    Arbalet_PKMT, Arbalet_KORD.
  - Liveries: Camo (the suffix-less prefabs), Green, Tan.
  - 27 keys, 24 armed (`armedVehicleKeys`).
  - Zone lists use one Camo key per weapon fit: patrol = PKP, KORD, AGS-17,
    Arbalet PKMT, Arbalet KORD; transport = Unarmed. Sight variants and the
    Green/Tan liveries are spawn-picker only.
- **Labels**: the author's string-table names ("GAZ ASN-233115 - Green
  (KORD)", with real RU in `tf_localization.ru_ru.conf`) reordered to "GAZ
  Tigr ASN-233115 KORD (Green)" so the picker search finds "tigr".
  AMN-233114 = unarmed hull, ASN-233115 = weapon-station hull.
- **Armament** (chain-walked, enabled weapon slots only):
  - Every TIGR: the driver auto-connects (`AutoConnectToTurret
    "TigrTurretDriver"`) to `VehParts/Turrets/Weapons/TYCHA/TIGR_Tycha_DriverTurret.et`,
    the Tucha smoke-grenade launcher. Its second weapon slot, an M260
    rocket pod inherited from the vanilla UH-1H carrier, is `Enabled 0`.
    Smoke only, so the unarmed hulls count as UNARMED.
  - Weapon stations:
    - PKP pintle: `PKP_Pintle_TIGR(_1p29)`.
    - KORD on the shielded 6U16 turret: `KORD_Tigr(_SPP)`.
    - AGS-17 pintle: `AGS17_Pintle_TIGR(_PAG17)`.
    - Arbalet-DM remote weapon station: `MG_PKMT_Arbalet-DM` or
      `HMG_KORD_Arbalet-DM`, plus an RWS smoke launcher.
  - Seats: driver, co-driver, 4 rear passengers, + gunner on the armed hulls.
  - Default occupants: vanilla `Character_USSR_Rifleman` / `_GL`.
    Irrelevant for patrols (crew rule).
- **Size**: first `.xob` AABB 2.92 × 5.95 m → `vehicleSizeClass` "light"
  (4 × 6 m slot), so no layout.mjs change.
- **Thumbnails**: the module's 15 EditorPreviews
  (`UI/Textures/EditorPreviews/Vehicles/Wheeled/GAZ_TIGR/*.edds`, the
  sight variants share their fit's render) via `extract-thumbnails.mjs
  --size 200x150`, copied per prefab basename → 27 PNGs in
  `web/public/icons/prefabs/`. Liveries checked on a contact sheet.
- **In use already**: HOG Assault (two TIGRs as advanced mounted patrols)
  and Show Must Go On (two unarmed TIGRs in Spawn) depend on
  `DEADC0DE00000003` directly.

## Turrets (`generator/mods/tf-turrets.mjs`, id `tfturrets`, EQUIPMENT_MODS)

**Pool**: `generator/arsenal-pool-tf-turrets.mjs` (harvester source
`tf-turrets`), 18 items.
- **Catalog-driven**: Core's `TF_RF` / `TF_US` / `USSR` InventoryItems
  catalogs, tagged USSR / US / USSR (TF's demo factions aren't Builder
  factions).
- **Filtered by `include()`**: Turrets-owned prefabs, plus the Core-owned
  items the turrets need (`TF_CORE_TURRET_ITEMS`). The catalogs list the
  whole bundle.

| Weapon | Parts in the pool | Ammo / sight |
|---|---|---|
| AGS-17 (6G10) | `Part_6G10_Tripod` + `Part_6G10_Gun` | 29-round VOG-17M box (Core); PAG-17 sight (Core) for the sighted variant |
| KORD (6T7) | `Part_NSV_Tripod_TF` + `Part_KORD` | 50-round box (Core) feeds the tripod; the 150-round box (Core) feeds the TIGR's Arbalet-DM; vanilla SPP sight (vanilla pool) for KORD SPP |
| 9K135 Kornet | `Part_1_9K135_Tripod` + launch container `Part_9K135_Launcher` (9M133 HEAT) / `Part_9K135TB_Launcher` (9M133F) — the container IS the round | 1PN79-1 thermal sight (`9K135_Sight_part`, attachment) |
| BGM-71 TOW | tripod + launch tube + sight + battery box (LBB) + guidance unit (FCS) | `Part_BGM-71D_Launcher` (Core) = TOW-2A RF missile tube |

- **Mechanism**: vanilla multipart deployables. Every part derives
  `DeployablePart_Main_Base.et` with `SCR_MultiPartDeployableItemComponent`
  (variant containers: main part + required parts → replacement turret
  prefab), the same as the vanilla M2/NSV/mortar parts already in the
  vanilla pool's DeployableParts category (mode SUPPORT_STATION).
- **Carrying**: parts are ordinary inventory items. The tripods weigh 16 kg
  and the AGS-17 gun 25 kg, with the vanilla "wearable back slot" hint. They
  stow in vehicle storage like the vanilla parts.
- **Excluded**:
  - The 1L271 "Aistenok" counter-battery radar kit (10 parts + manual): not
    a turret, and it needs TF's power/fuel systems.
  - Uncatalogued: `Part_6G10_Gun_Optic` and `Part_KORD_Gun_Optic` (the
    sighted gun parts are assembled in the field from gun + optic, so
    they're still reachable) and the `DeployablePreview_*` placement ghosts.
- **NAME_OVERRIDES** (harvester):
  - `Part_6G10_Tripod` "Tripod" → "6G10 Tripod (AGS-17)".
  - `Part_NSV_Tripod_TF` "6T7 Tripod", vanilla's NSV tripod name →
    "6T7 Tripod (KORD)".
  - TOW `Part_4_BGM-71D_FCS` "LBB" → "TOW Battery Box (LBB)".
  - `tow_FCS_battery` "FCS" → "TOW Guidance Unit (FCS)" (string-table
    descriptions: "ITAS external battery box" / "the guidance unit").
  - `Part_BGM-71D_Launcher` "AP" → "TOW-2A RF Missile". The resolver hit the
    nested ammo-type key `#TF-Weapon-ATGM_AP` before the literal
    ItemDisplayName "TOW-2A RF".
- **Item thumbnails**: captured 2026-12-17 with the all-missing spike (`--thumbs-missing`, see CLAUDE.md). Capture
  spike: `--thumbs-tfturrets` (18 items in one crate + TS Capture Arsenal
  UI) → `ts-arsenal-capture.py` → `tooltip-thumbs.py`.
- **Compositions**: none. Turrets ships no emplacement compositions, and
  Core ships only `TF_ArsenalBox_Modern_US*` + `E_ArsenalBox_TF_US/RF.et`
  and two spawn points. So nothing went into the Props registry (user
  request: stop there if none ship). Placing the bare statics
  (`Tripod_6G10_AGS17.et` etc., as Operation NewOp does) would need
  mod-gated props. Vanilla AI defend waypoints man nearby static turrets
  (`SCR_DefendWaypointPreset.m_bUseTurrets` defaults true), so it's a
  candidate follow-up.

## Equipment-mod machinery (new 2026-12-17)

`EQUIPMENT_MODS` in catalogue.mjs (re-exported by lib.mjs, typed in
`mission-gen.d.ts`): a registry for addons that only contribute a pool. Its
entries have the MODS shape without `factions`.
- **Pool**: `MOD_ARSENAL_POOLS[id]`.
- **Dependencies**: lib.mjs takes the dep list from `MODS[id] ??
  EQUIPMENT_MODS[id]` when the arsenal holds a pool item the vanilla pool
  doesn't own.
- **Mission tab**: a new "Equipment mods" / "Моды снаряжения" section, and
  the Important! callout lists the enabled ones.
- **`migrate()`**: drops hidden ones and RE-ENABLES an equipment mod whose
  items sit in a save's crate (vehicle-mod rescue pattern) before
  `sanitizeArsenal` runs.
- **Disabling**: setMods → sanitizeArsenal already strips its items.
- **addon-audit**: entries of kind "equipment" (pool refs checked).

## Validation

- **Offline**:
  - `--tigr` (TS_WebSpikeTIGR): TIGR KORD/Unarmed/Arbalet spawn vehicles,
    AGS-17 + Arbalet KORD TIGRs + a vanilla UAZ-469 PKM in a USSR mounted
    patrol, PKP TIGR deliver target. Lists `DEADC0DE00000003` once.
  - `--tfturrets` (US crate + all 18 items). Lists `DEADC0DE00000007` once.
  - `--thumbs-tfturrets`.
  - `mod validate` passes on all of them (only the usual toolkit-class
    warnings).
- **Browser** (2026-12-17): the Mission tab's new section with both mods;
  the callout links.
  - Spawn picker: 27 TIGR entries with thumbnails, Armed 24 / Unarmed 3;
    placing one works.
  - Arsenal Builder: the TOW kit under US, KORD/AGS parts under USSR with RU
    names; adding the AGS kit puts 3 refs in the crate.
  - A save with the items but the mod off → mod re-enabled on load;
    unticking the mod strips the items.
- **Workbench-validated 2026-12-17** with temporary junctions
  (`audit.mjs junction tftigr` / `tfturrets`, all removed afterwards).
  - **`--tigr`** (TS_WebSpikeTIGR): mounts `TF_Tigr` + `TF_Core` only
    (Turrets correctly not loaded). World loaded in 271 ms; **0 errors on
    our resources**. Noise:
    - 325 `Wrong GUID/name … m_sEntityPrefab` lines. These are Core's
      catalogs pointing at BM-21 / Weapons / Clothes / 2B9 / Turrets /
      HMMWV / M-ATV items that aren't loaded (none of them a TIGR ref).
    - `Unknown class 'TF_CharacterWeaponRegisterComponent'` (Core's
      Character_Base override).
    - Arbalet-DM RWS: `Unknown keyword/data 'TurretInitStabilization'` /
      `'TurretEnabledStabilization'`. These are TF stabilisation keys the
      1.9 engine doesn't know, so the RWS stabilisation is likely dead.
    - "Loading incompatible ammo in barrel 0–3" on
      `Weapon_TigrSmokeLauncher` / `Weapon_RwsSmokeLauncher`.
    - `Can't remap … display.xob material 'ArbaletDM_Screen'`.
    - 3 Core duplicate-GUID particle warnings.
  - **`--tfturrets`** (TS_WebSpikeTFTurrets): mounts `TF_Turrets` +
    `TF_Core` only. World loaded in 265 ms; **0 errors on our resources**.
    321 dangling-catalog lines, none of them a pool item: the 13
    Turrets-owned items that errored in the TIGR-only run now resolve, and
    the 5 Core-owned ones (AGS-17/KORD boxes, PAG-17, TOW missile) resolve
    in both runs.
  - **Vanilla UAZ-469 PKM placed in the editor**: its component list
    includes TF's `TF_RadarSignalComponent`, so the Vehicle_Base override
    is live. Which file the vanilla `MG_PKM_mounted` GUID and the UAZ
    animation sets resolve to (vanilla or TF's same-path copy) is not
    visible through the editor API (`getInfo`/`getGuid` only see project
    resources). The resource DB keys each entry to its own package (Core's
    duplicate-GUID warnings name `$TF_Core:` paths), which suggests GUID
    lookups still hit the vanilla files; confirm in Play.
- **Playtest gates**:
  - AI gunners on the TIGR pintles / Arbalet RWS (RWS stabilisation keys
    are dead under 1.9).
  - Crew fill with the driver's auto-connected smoke turret.
  - AGS-17 / KORD / Kornet / TOW assembled from crate parts, and stowing
    them in a vehicle.
  - Kornet/TOW scripted guidance in player hands.
  - Vanilla UAZ-469 with TF loaded: the gunner's PKM magazine (vanilla
    100-round box vs TF's 250-round) and the driver get-in / engine-start
    animations.
  - Nobody on the TS server is on the block list.
