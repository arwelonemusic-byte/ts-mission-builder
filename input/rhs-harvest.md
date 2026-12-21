# RHS harvest reference (2026-07-11)

Raw harvest results from the unpacked RHS dump (`D:\VSCode_dev\arma-reforger\reference\RHS`)
and `reforger-item-database`. The curated MVP cut lives in `generator/mods/rhs.mjs`;
this doc preserves the full superset + provenance for future curation passes.

## GUID trust rules (CRITICAL — validated)

The RHS dump has NO `.meta` files, and the root `ID` line inside its `.et` prefabs is
NOT the resource GUID (always `0000000000000001`). Never folder-scan RHS prefabs for
GUIDs. Consequently `reforger-item-database/data/rhs/groups.json` GUIDs are ALL broken,
and its ION character entries are smeared. Trustworthy sources (inline `{GUID}path`
references only):

- Groups USAF: `Configs/Editor/PlaceableEntities/RHS_Groups_USAF.conf`
- Groups AFRF: `Configs/Editor/PlaceableEntities/RHS_Groups_AFRF.conf`
- Groups ION: `Configs/EntityCatalog/ION/ION_Groups.conf`
- Characters: `Configs/EntityCatalog/USMC/USMC_Characters.conf`, `Configs/EntityCatalog/RHS_MSV/MSV_EMR_Characters.conf` (`ION_Characters.conf` is EMPTY)
- Vehicles: `Configs/EntityCatalog/{USMC,RHS_MSV,ION}/*_Vehicles.conf`
- Spawn points + arsenals: `Configs/Editor/PlaceableEntities/Systems/RHS_Systems.conf`
- Fortifications: `Configs/Editor/PlaceableEntities/Compositions/Compositions_FreeRoamBuilding.conf`
- Faction conf GUIDs + FactionManager member GUIDs: `Prefabs/MP/Managers/Factions/FactionManager_Editor.et` (RHS's override of the vanilla prefab)
- Arsenal items: `reforger-item-database/data/rhs/items.json` (catalog-sourced, GOOD; 2,155 items)

Unrecoverable from the dump (no inline reference anywhere): USAF FORECON Squad
(`Group_USAF_USMC_FORECON_Squad.et`, 6-man), ION URBAN CloseProtectionTeam, all plain
(non-`_Random`) ION characters. Recover from a live Workbench `.meta` if ever needed.

## Addons / factions

- Workshop GUIDs (from `C:\Users\djdav\Documents\My Games\ArmaReforger\addons` folder names):
  main `595F2BF2F44836FB` (RHS - Status Quo), CP01 `1337C0DE5DABBEEF`, CP02 `BADC0DEDABBEDA5E`.
  Workbench needs directory junctions of these into the Workbench addons dir (created).
- Faction confs: USAF `{F33C7BF22CBF3A8A}Configs/Factions/RHS_US_USMC.conf`,
  AFRF `{627A8CDE681D223D}Configs/Factions/RHS_RF_MSV.conf`,
  ION `{CB76A36EACFBDF35}Configs/Factions/RHS_ION.conf`.
- FactionManager_Editor member GUIDs (RHS overrides the vanilla prefab — override these
  members, NEVER append duplicates): USAF `{5CC8DE37E1FF0F7A}`, AFRF `{5978B9CE6585BBE8}`,
  ION `{623962205CE2B89C}`.
- Callsigns: USAF + ION share `m_CallsignInfo "{5CC8BB97E017CDBC}"` (inherits
  `{04DB0C8242F4B5B4}Configs/CallsignInfo/CallsignInfo_US.conf`; squad-name members are
  vanilla-identical: `{55CCB792D10AD8F4}` `{55CCB792D13759D8}` `{55CCB792D1218E95}`
  `{55CCB792D0C8B3CE}`). AFRF has an inline object `{5977478D568C093C}` with squad names
  `{5977478D568C092E}` `{5977478D568C092D}` `{5977478D568D935E}` `{5977478D568D935F}`.
- Friendly factions: RHS_USAF → US; RHS_AFRF → USSR (user confirmed hostility defaults
  work out of the box).
- item-db faction keys: `RHS_USAF`, `RHS_AFRF`, `ION` (=RHS_ION), `FFA` (shared pool, 147 items).

## Squad sizes (counted from m_aUnitPrefabSlots)

USMC MEF/MEF_D/MARSOC RifleSquad = 9; USMC FireTeam = 4; MachineGunTeam/SentryTeam = 2;
FORECON Squad = 6. MSV RifleSquad = 6; FireGroup = 4; **ManeuverGroup = 2 declared slots**
(bucketed medium in rhs.mjs, not large). ION QuickReactionForce = 10.

## In rhs.mjs (curated cut)

Groups (all from the registries above): USAF USMC_MEF (14), USMC_MEF_Desert (14),
MARSOC (11); AFRF MSV_Flora (10), MSV_VSR (10), MSV_VKPO_Summer (15),
MSV_VKPO_Demiseason (14); ION_COY (4 — was 5: MobileSecurityTeam
`{6DAB535A749C809B}` removed 2026-08-09, its m_aUnitPrefabSlots carry an armed
HMMWV M1025_armed_M2HB_ION as a group member, the only vehicle-in-slots group
in the whole RHS dump — foot patrols spawned a gun truck).
Vehicles: USMC 20, MSV 22 of 27, ION 6.
Characters: primary-variant role rosters per subfaction. Arsenal: ~20-item starter sets.
Fortifications: Checkpoint S/M/L + Barricade_L (road), Bunker/MG nests/SandbagPositions
(roadside); ION reuses USMC.

## Harvested but NOT in rhs.mjs (future curation material)

### Groups
- USAF/MSV `AmbientPatrols/*_NotSpawned` variants (excluded by pool rules): USMC FireTeam
  `{72CA13F8B32F5DCF}`, MachineGunTeam `{878B0C1FD7089B6B}`, RifleSquad `{99E99A4389ADC0FD}`,
  SentryTeam `{2DFBE17D9DB5E34B}`, Team_LAT `{D8BFA8F174FE39EC}`; plus MSV VKPO_S variants.
- `*_Base` templates (non-spawnable): USMC MEF Base `{EE8D60FCE6D3B856}`, FORECON Base
  `{D0208DD54E52EFD7}`, ION URBAN Base `{A5C5CE75FE31AFD8}`.
- ION URBAN_DEMI static cell: `{9F5D840D3A60B643}Prefabs/Groups/INDFOR/RHS_ION/RHS_ION_URBAN_DEMI/Group_RHS_ION_BLACK_STATIC_Static_Cell.et`.

### Vehicles (MSV variants skipped in rhs.mjs)
```
APC_K17_Berezok_tan:      {944D59BF5EC046D6}Prefabs/Vehicles/Wheeled/K17/APC_K17_Berezok_tan.et
APC_K17_Epoch_camo1:      {3918E80DF5393F8C}Prefabs/Vehicles/Wheeled/K17/APC_K17_Epoch_camo1.et
APC_K17_unarmed_camo1:    {DC6A0BC75B198106}Prefabs/Vehicles/Wheeled/K17/APC_K17_unarmed_camo1.et
APC_K17_unarmed_camoExpo: {DD20465C217BB8BF}Prefabs/Vehicles/Wheeled/K17/APC_K17_unarmed_camoExpo.et
Mi8MTT-A_Black:           {4A465E25A866520E}Prefabs/Vehicles/Helicopters/Mi8MT/Mi8MTT-A_Black.et
```
(USMC vehicle catalog also lists M1025 desert variant `M1025_armed_M2HB_USAF_D`
`{B8C827A45C1347A4}` — included; nothing else skipped. Also present in the RHS tree but
NOT in faction catalogs: BRDM2, 2S1, T14, UH1Y, F22/FA18/IL76/SU57 showcase aircraft —
no catalog GUIDs harvested.)

### Character roster notes
- Full USMC catalog ≈ 90 entries, MSV ≈ 100+ — rhs.mjs takes primary variants only;
  `_2`/`_3` cosmetic variants exist for most roles (same role, different look), e.g.
  USMC Rifleman_2 `{BA5842946E1CA1B7}`, Rifleman_3 `{5FC40E6D62F936DC}`.
- MSV also has VV/RG SOF characters (Atacs: `Character_RHS_RF_SOF_*`; SOBR Blk:
  `Character_RHS_RF_SOBR_*`) in MSV_EMR_Characters.conf — no matching group set
  harvested (no SOF groups in the registries), so no subfaction yet.
- `Unarmed` characters per subfaction exist (not loadout material).

### Spawn points / arsenals (RHS_Systems.conf)
```
SPAWN_US_USMC: {0CAE96554C7FEB3D}PrefabsEditable/SpawnPoints/E_SpawnPoint_US_USMC.et   (in rhs.mjs)
SPAWN_RF_MSV:  {E86B0E337506B044}PrefabsEditable/SpawnPoints/E_SpawnPoint_RF_MSV.et    (in rhs.mjs)
SPAWN_ION:     {F6678644B017C54D}PrefabsEditable/SpawnPoints/E_SpawnPoint_ION.et       (in rhs.mjs)
ARSENAL_USMC:  {314C0961EF3B6787}PrefabsEditable/Auto/Systems/Arsenal/ArsenalBoxes/US/E_ArsenalBox_USMC.et
ARSENAL_AFRF:  {115B814BA42CF5FA}PrefabsEditable/Auto/Systems/Arsenal/ArsenalBoxes/USSR/E_ArsenalBox_RHS.et
ARSENAL_ION:   {8662E64C0BD92112}PrefabsEditable/Auto/Systems/Arsenal/ArsenalBoxes/ION/E_ArsenalBox_RHS_ION.et
```

### Fortifications not in rhs.mjs (`PrefabsEditable/Auto/ConflictRHS/`)
Small/roadside candidates skipped from the pools:
```
USMC BarbedTapeKnifeRest: {36A84C0F1B679227}  Barricade_S: {6F10B35E26C17331}  Barricade_M: {A2A446C17D1A5074}
USMC Dragonsteeth_S: {17C5CD399557B543}  MortarPlacement_S: {1004D6553BC4D646}
USMC Sandbag walls: LongHigh {A34FAD8A5C314DD6} Long {831D0C9839E884EE} RoundHigh {C882027A1C3805A5}
     Round {50115411276EA45E} Wall {63E149557883E3F9} WallSolid {D4D7019BD3AFE708}
AFRF BarbedTapeTriple: {17D5820D45E6A57F}  Barricade_S: {2ABBD639E4186580}  Barricade_M: {E70F23A6BFC346C5}
AFRF MortarPlacement_S: {55AFB332F91DC0F7}
AFRF Sandbag walls: Long {DFA905A56CBB227A} LongHigh {AD7CF44CBCD66171} Round {6A2D77168BCE1C7A}
     RoundHigh {2573A5CA06F7DF94} Wall {ED665FAA7618BFFE} WallSolid {8DC7161152783CD0}
```
Large base compositions (both factions, prefix `E_*_USMC_01` / `E_*_AFRF_01`): AmmoStorage_S
(USMC {BABA872EAB372FC6} / AFRF {FF11E24969EE3977}), Antenna_S ({029082373AF4D837} /
{473BE750F82DCE86}), CamoNet Small/Medium/Large ({6FB51F7773AC0AB9} {474EA79B828157E9}
{DB1D272EBD1DD746} / {2A1E7A10B1751C08} {02E5C2FC40584158} {9EB642497FC4C1F7}),
FieldHospital_M ({4CFE57D0E1510B0C} / {095532B723881DBD}), FloodlightGenerator_S
({361B48D342FEA7CF} / {73B02DB48027B17E}), FuelStorage_S ({B5FAC353A85BE5D3} /
{F051A6346A82F362}), Headquarters_S ({A0603193C4219306} / {E5CB54F406F885B7}), Helipad_L
({4E61423F1EED31DB} / {0BCA2758DC34276A}), LivingArea_S/L ({28E24277E65162C9}
{71B0DC7DA57FDC3F} / {6D49271024887478} {341BB91A67A6CA8E}), PlayerHub_S
({5EAA423739485F37} / {1B012750FB914986}), VehicleMaintenance_S/M ({C4A1043FB488799F}
{0915F1A0EF535ADA} / {810A615876516F2E} {4CBE94C72D8A4C6B}).
No ION fortification set exists. AFRF has no Dragonsteeth/KnifeRest.
The RHS tree's `PrefabsEditable/Auto/Compositions/Misc/FreeRoamBuilding/` `E_*_US/USSR_*`
prefabs are RHS-authored editor wrappers around VANILLA compositions (separate from ConflictRHS).

### Arsenal
`data/rhs/items.json`: 2,155 items — RHS_AFRF 922, RHS_USAF 734, ION 352, FFA 147.
Categories: Clothing 513, Equipment 538, Weapons 347, Backpacks/Vests 272, Ammunition 226,
Attachments 196, Throwables 36, Helicopter 22. Full curation should go through
`input/arsenal-items.md` + `harvest-arsenal.mjs` (needs `## RHS_*` section support +
pointing mode lookups at `data/rhs/items.json` — not done yet).

## Audit log

- **2026-09-17 — 0.16.5150 → 0.16.5208** (`/addon-audit`, all three GUIDs re-downloaded and
  re-extracted; the `_prev` copies were the 2026-09-08 sweep's 0.16.5150 extractions). Content
  Pack 01/02: binary-only churn (anims/materials), NO CHANGE — baselines advanced. Main mod:
  `check rhs` = 0 breaks (every group/character/vehicle/spawn/fortification ref OK, all bare
  GUIDs OK). Changes that matter: (1) USAF + ION factions now reference the VANILLA
  `{CB7824D572DD0D5C}Configs/Callsigns/Callsigns_US.conf` instead of RHS's own
  `CallsignInfo_US.conf` copy (deleted) — the inline callsign instance `{5CC8BB97E017CDBC}` and
  the four vanilla squad-name GUIDs the registry overrides are unchanged, nothing to do; (2) a
  NEW FactionManager member `{607AA5C7A94496DA}` → `Configs/Factions/RHS_CIV.conf` (RHS civilians;
  left untouched like MEI's MEC member); (3) arsenal catalogs grew — vs the harvested pools:
  MSV +23 real items (AA A18 / AVS / AACPC protection-tier vest variants, Telnyashka, VKPO VDV
  field jacket; the 2 VKPO undershirts stay EXCLUDED) + 17 `Vest_6Sh117*` → `RHS_Vest_6Sh117*`
  path renames (same GUIDs) + 1 now-disabled (`Rifle_AK74M_npz_rail_camo`); USMC +5 (RHS Matech
  sight, FILBE radio backpack, LBT1961, Shaw ARC MC/OD) + 1 disabled (`Helmet_ECH_lc_cwd`); ION +3
  (LBT1961 ×2, TT MK2) → re-run `harvest-arsenal-pool.mjs --only rhs-afrf,rhs-usaf,rhs-ion` +
  thumbnails for the 31 new items + decide how `sanitizeArsenal()` treats the 17 moved-path refs
  (OPEN, carried over from the 5150 sweep); (4) 10 new M4A1 Army variants + a Matech optic are
  NOT in any arsenal catalog (catalog-driven rule → out of scope); (5) RHS now ships
  `modded class SCR_InventoryStorageLootUI` (adds cloth-node pouch contents to the loot list) —
  no method overlap with the TS Capture Arsenal UI addon's SortSlots/ShowPage override, both
  chain; (6) removed prefabs = BMPT-2/T-90M turret parts, Ataka missiles, UH-1Y cockpit bits,
  AOR2 Crye pants, a 2000-rnd PK box — none referenced by the Builder. Main-mod baseline left
  STALE until the pool re-harvest lands.
- **2026-10-06 — 0.16.5208 → 0.16.5237 (main) / 0.16.5236 (content packs)** (`/addon-audit`
  faction sweep; `_prev` = the 2026-09-17 extractions). Content Pack 01/02: binary-only churn
  (3 materials, 1 texture, 16 animations), NO CHANGE — baselines advanced. Main mod: no catalog
  conf and no FactionManager changes; `check rhs` = 0 breaks (OK 1295 / OK_CATALOG 640, all
  bare GUIDs OK) apart from the same 10 `Vest_6Sh117*` → `RHS_Vest_6Sh117*` MOVED pool refs.
  The update is 405 prefab edits (vests, weapons, optics, T-14/K-17 turrets) + an AN/PRC-152A
  touch-screen radio system (21 new scripts, a `Radio_ANPRC152A_DEV.et` dev prefab and dev
  world, none cataloged) + 1.8 fixes in `RHS_M_ArsenalManagerComponent` /
  `RHS_M_PlayerArsenalLoadout` / `RHS_M_InventoryStorageManagerComponent` (the toolkit mods none
  of those classes). `Vest_AACPC_NeckProtection_Groin_АП.et` was renamed `…_AP.et` (mojibake
  filename fixed; not cataloged, not in any pool). The pool re-harvest follow-up from 0.16.5150
  is unchanged (catalogs identical to 5208), so the main-mod baseline stays STALE.
- **2026-10-25 — pool re-harvest at 0.16.5237 (the follow-up open since 0.16.5150)**:
  `harvest-arsenal-pool.mjs --only rhs-afrf,rhs-usaf,rhs-ion` → AFRF 791 → 814, USAF 614 → 619,
  ION 474 → 477 items. The 31 new entries are the ones listed in the 2026-09-17 entry (MSV 23,
  USMC 5, ION 3; LBT-1961 Coyote is in both USMC and ION → 30 unique refs). The 17 newly
  catalogued Ratnik pouches (`Pouch_Ratnik_*_new*`, GND/Uni/Holster/Pistol/Bottle) are
  `m_bEnabled 0` and stay out. The 17 `Vest_6Sh117*` → `RHS_Vest_6Sh117*` renames keep their
  GUIDs; the 8 EMR children still name the OLD base path as their parent, so the harvester
  learned a GUID fallback for stale parent paths (they had shown humanized names). The base and
  its EMR children now read "Pouch Preset: 6Sh117 Load-Bearing Vest (SL)" etc., the 6B45 kits
  their real names ("6Sh117 (SL Kit)"). Same-name disambiguation now compares basename tokens
  case-insensitively, which drops redundant suffixes on ~10 RHS items (and fixes UK
  `Optic_SB_PM_L13A1_6x42` → "6x42mm L13A1 Telescope" via the GUID fallback); vanilla and
  Bundeswehr pools are byte-identical. Other name changes come from RHS's own string tables
  (AK-105 B19N key, RPK-74/74N, ARC V2 and CVC Russian names). Saved missions: `sanitizeArsenal()`
  maps a ref whose path changed under the same GUID onto the current pool ref, so the old vest
  refs survive load instead of being dropped. Thumbnails: the 17 vest PNGs were `git mv`'d to the
  new basenames; the 30 new refs have no thumbnail yet (glyph). Main-mod baseline advanced to
  0.16.5237.
- **2026-11-20 — 0.16.5237 (main) / 0.16.5236 (content packs) → 0.17.5281** (`/addon-audit rhs`;
  installed copy from 2026-11-05; not re-downloaded; `_prev` = the 2026-10-06 extractions).
  Verdict: **NO BREAKS** — one pool ref path refreshed, baselines advanced for all three GUIDs.
  - Content Pack 01/02: binary-only churn (CP01 +1 `.wav`; CP02 +10 `.xob`, +4 `.emat`, +2 `.edds`,
    +17 `.anm`), no catalog or FactionManager files → NO CHANGE.
  - Main mod: 66 added / 3 removed / 412 changed files, 0 regenerated GUIDs, no FactionManager
    member changes, no faction-conf (`m_aFriendlyFactionsIds`) changes, gproj deps unchanged (base
    + CP01 + CP02). `check rhs` = OK 1306 / OK_CATALOG 669, bare OK 9 / VANILLA 4, 0 breaks. A
    second pass with `rdb_check.py` against the 0.17 `resourceDatabase.rdb` over `rhs.mjs`, the
    three pools and the RHS rows of `generator/roster.mjs` (327 rows) found every RHS ref OK; the
    171 refs not in the RHS pak are exact vanilla path↔GUID pairs. (The rdb pass flags the 20
    fortification refs in `rhs.mjs` as MOVED only because the source spells them with the
    `${P_FORT}` template; they are fine.)
  - **Fixed**: the USAF pool held `{6DEFD1FC33F797A1}Prefabs/Weapons/Rifles/M4A1/base_parts/RHS_Matech.et`.
    That path is a stale entry in RHS's own `USMC_InventoryItems.conf`: the prefab has lived at
    `Prefabs/Weapons/Attachments/Optics/matech/RHS_Matech.et` since it was added in 0.16.5208. The
    engine resolves it by GUID, so missions worked. `check` graded it OK_CATALOG because the
    catalog itself was the only evidence. `rdb_check.py` caught it. Re-running
    `harvest-arsenal-pool.mjs --only rhs-afrf,rhs-usaf,rhs-ion` (with the GUID canonicalization
    added for BF 1.0.71 the same day) rewrote that one row. AFRF and ION are byte-identical, and so
    is every other USAF row: no new or removed arsenal items (the three InventoryItems catalogs did
    not change) and no name changes despite the string-table edits. Saved missions with the old
    path are remapped by `sanitizeArsenal()` (same GUID). Thumbnail key (`RHS_Matech.png`)
    unchanged.
  - Roster chain (`harvest-characters → label-roster → build-roster`) re-run against the new
    extraction: `characters-harvest`, `roster-labels` and `roster.mjs` byte-identical. The 13
    edited character prefabs (FORECON/MARSOC/MEF RTO/AFRF VV SOF) only changed kit: the MEF RTOs
    carry a FILBE radio backpack + Vector 21 instead of the PRC-77, the SOF SL lost an init-spawned
    Glock, pouch targets moved. No weapon slots were removed.
  - Catalog delta (not a break, OPEN decision): `USMC_Vehicles.conf` swapped the vanilla
    `{1FF144F8A209239D}M923A1_arsenal.et` / `{EA4819E0745DFAEA}M923A1_arsenal_MERDC.et` for RHS
    children `{26B684B3AF7F77B1}Prefabs/Vehicles/Wheeled/M923A1/M923A1_arsenal_USAF.et` /
    `{CC3421E8336901A1}…/M923A1_arsenal_MERDC_USAF.et`. They only set the editable faction and
    `SCR_VehicleFactionAffiliationComponent` to `RHS_USAF`. The RHS_USAF registry still lists the
    vanilla (US-affiliated) arsenal truck under key `M923A1_arsenal`. Swapping the ref is a one-line
    change in `rhs.mjs` + a `THUMB_FALLBACKS` entry (`M923A1_arsenal_USAF` → `M923A1_arsenal`; the mod
    ships no preview). Not applied, waiting on the user.
  - 6 GUID-stable path moves (`Ammo_127x108_APIT_BZT44`, four `Ammo_762x51_*`, `Cannon_2A46M-5` →
    `Cannon_2A46M5`), all projectile/turret internals the Builder never references. RHS now ships
    a `+{` override of `Configs/Weapons/Ammo/AmmoList.conf` (the 1.9 custom-ammo requirement).
    Removed: `Helmet_6B47_VKPO3.0.et` and two Pacejka tire confs, none referenced.
  - New in 0.17, outside the Builder's scope: the client-side **hearing system**
    (`Scripts/Game/Hearing/`: shots at 135–172 dB and blasts build an exposure dose → tinnitus +
    muffling; all thresholds are `static const` in `RHS_HearingManager`, no server, mission or
    settings toggle). 59 prefabs declare `RHS_HearingProtectionComponent` (Peltor/Sordin/Amp/
    Liberator/6M2 headsets and helmets with them, cycle-level action + HUD indicator); 54 of them
    are already in the Builder's RHS pools (AFRF 16, USAF 30, ION 8), so mission makers can hand
    them out via the Arsenal Builder. Other additions: T-90M2/Kurganets-25 active protection
    systems, DAGR/Orion GPS touch screens, FCS/stabilization components, vehicle ramps/doors, a
    ballistic-range dev world, `SCR_MagazineRepackingSystem` enabled in RHS's
    `ChimeraSystemsConfig.conf` override (magazine repacking is on whenever RHS loads), and
    `DefaultPlayerController.et` gets the hearing + weapon-device HUD displays. New `modded class`es
    (vehicle door actions, muzzle effects, item placement, attachment storage) do not overlap the
    toolkit's 20.
  - Playtest notes: the K4386 Typhoon's cargo seats now default to vanilla USSR characters. Builder
    mounted patrols still get AFRF crews because lib.mjs always emits `m_aCrewPrefabPool` from
    `patrolCrew`.
  - Spikes regenerated: `--rhs`, `--afrf-mei`, `--thumbs-rhs-afrf`, `--thumbs-rhs-usaf`,
    `--thumbs-rhs-ion`. `rdb_check.py` over every generated `.layer/.conf/.et`: 0 WRONG_GUID / MOVED
    (1789 OK). No Workbench run: no faction GUID or registry change needed one, and Workbench
    was busy with another session.
- **2026-12-19 — 0.17.5281 → 0.17.5320** (scheduled Workflow C run; installed copy from 2026-12-18,
  not re-downloaded; `_prev` = the 2026-11-20 extractions). Verdict: **NO BREAKS**; pools and
  kit data refreshed, all baselines advanced to 0.17.5320; two content decisions left OPEN.
  - Main mod: 136 added / 16 removed / 245 changed files, no FactionManager or faction-conf
    changes, gproj deps unchanged. `check rhs` = OK 1306 / OK_CATALOG 669, bare OK 9 / VANILLA 4,
    0 breaks. `rdb_check.py` against the 0.17.5320 rdb (then the CP, SFS, Arma II and dep-mod rdbs
    and the vanilla index for the rest) over the RHS/SFS registry refs, the three pools and the
    RHS/SFS/Arma II roster rows: every ref resolves. One regenerated GUID
    (`Ammo_125mm_APFSDST_3BM60.et`) and 5 GUID-stable moves (Kurganets/T-90M parts, 30 mm casing,
    125 mm spall) are vehicle internals the Builder never references.
  - Pools: `harvest-arsenal-pool.mjs --only rhs-afrf,rhs-usaf,rhs-ion` → AFRF 814 → 839, USAF
    619 → 621, ION 477 → 481. New: AKM/AKMN/AKM B10 family + SV-98 with their 7.62×39 AK55 and
    SV-98 magazines, Kord 150-rnd BZT box, 7.62 muzzle devices + PBS-1 (MSV); Defender-2 and
    TT Mk2 vests (MSV/ION), THOR covert vest (ION), GPNVG-18 (USMC; also in FFA). USMC's
    `RHS_Matech` catalog entry now names the real path (the pool already had it since 2026-11-20).
    The 30 new refs have no thumbnail yet (`missing-item-thumbs.mjs`: 36 glyph items in all).
  - Roster chain re-run: `roster.mjs` byte-identical (no character prefab changed).
  - Scripts: no new `modded class` targets; three new `SCR_PlayerController` mods
    (autoloader / smoke-launcher relays, PKPAN team markers) add uniquely prefixed methods only,
    no overlap with the toolkit's `OnControlledEntityChanged`.
  - Kit data (15 vest, 31 rifle, 4 attachment, 3 magazine, 4 equipment prefabs and
    `RHS_MagazineWell.c` / `RHS_Attachments.c` changed): re-harvested `rhs`, `arma2`, `sfs`, `sfsrf`,
    `sfsfia` in Workbench the same day (the scheduled run had found Steam closed; the user started
    it). Every kit editable, 0 spawn failures. Kit trees vs the 0.17.5281 data: 18 RHS_USAF kits
    now carry the new PCGen III dump pouch, one SFS_USSR kit's measurements moved, every other
    kit is identical. Verify, 0 differences: rhs 3600, arma2 1261, sfs 396, sfsrf 403, sfsfia 390
    and vanilla `--with rhs` 3958 edited prefabs (10,008 in all).
  - New vehicles ADDED to RHS_AFRF (user decision, same day): `RHS_Vehicles.conf` (the GM list;
    neither is in `MSV_Vehicles.conf` yet) adds the T-90M
    `{91078D8B1B44156C}Prefabs/Vehicles/Tracked/T90M2/T90M.et` (key `T90M`, "T-90M Proryv-3
    (Arena-M)", 125 mm turret + Arena-M APS; its prefab's faction affiliation is the vanilla "USSR"
    key and its default occupant a vanilla USSR rifleman, so patrols rely on `patrolCrew` as usual)
    and the K-16 APC `{6E8BECA35F367660}Prefabs/Vehicles/Wheeled/K17/APC_K16.et` (key `APC_K16`,
    "K-16 Bumerang (APC)", Kord RWS, affiliation RHS_AFRF). Both are armed and join
    `patrolVehicleKeys` (UAZ PKM, BTR-70, Typhoon, K-16, K-17 Berezok, T-90M; the default pick stays
    the UAZ). Labels from RHS's EN string table (its RU table is misaligned for these keys). Size
    class: `APC_K1[67]` and `T90M` → heavy (K17_base.xob 3.8 × 9.1 m, T90M_Base.xob 4.1 × 7.5 m);
    the K-17 entries had been on the 4 × 6 m light slot until now. Thumbnails from RHS's own
    previews (`EditorPreviews/Vehicles/K16/Vehicle_K16.edds`, and `Tracked/T90M/T90M2.edds` saved as
    `T90M.png`). Spikes: `--afrf-mei` spawns both on heavy slots, `--rhs` adds both to the AFRF
    mounted patrol. Workbench (RHS junctioned, removed after): the spike world loads, play mode shows no
    error on our resources, and both prefabs instantiate with their turret children in the editor. The
    deploy screen pauses play time, so the slot spawn itself was not observed. Kurganets-25 was rebuilt
    as `K25_57.et` / `K25_kord.et` (not cataloged), `APC_K17_Kord.et` removed; neither was ever in the
    registry.
- **2026-12-21 — 0.17.5320 → 0.17.5335** (scheduled Workflow C run; main mod only, Content Packs
  01/02 still 0.17.5320; the installed copy was already 0.17.5335, the downloader found it up to
  date; `_prev` = the 2026-12-19 extraction). Verdict: **NO-OP for the Builder**; baseline advanced.
  - 5 added / 0 removed / 33 changed files, all scripts and vehicle internals: missile registry
    (`RHS_MissileRegistry.c`, `RHS_MissileRegistrationComponent` added to the fired
    `Rocket_83mm_MK153_base.et` projectile), APS / FCS relays, APS debug flags off and the
    Kurganets-25's old `RHS_APSComponent` dropped, door info on `Turret_K16_Kord.et`, sight and
    autoloader script fixes; `RHS_M_VONEntryRadio` stops overriding `AdjustEntry` (vanilla radio
    channel cycling). No GUID/path, catalog, FactionManager, faction-conf, language or gproj-dep
    change. `check rhs` = OK 1321 / OK_CATALOG 686, bare OK 9 / VANILLA 4, 0 breaks.
  - Scripts: new `modded class` targets `SCR_PickUpItemAction` (`Init`, calls super; registers
    rocket projectiles) and two more `SCR_PlayerController` mods with RHS-prefixed relay methods
    only. The toolkit mods neither `SCR_PickUpItemAction` nor any of those methods.
  - Pools (`harvest-arsenal-pool.mjs --only rhs-afrf,rhs-usaf,rhs-ion`) and the character harvest
    re-run: byte-identical (line endings / date line only), so the roster chain was not re-run.
  - Kit data NOT re-harvested: no character, clothing, pouch, inventory item, catalog or storage
    script changed (the one ammo prefab is a projectile, never carried), so the 2026-12-19 data
    (verified at 0 differences) stands. Steam was closed, so no Workbench confirmation run.
