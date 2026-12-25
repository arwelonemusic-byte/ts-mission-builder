# Bundeswehr Mod harvest reference (2026-09-15)

Raw harvest results from the unpacked dumps
(`D:\VSCode_dev\arma-reforger\reference\Bundeswehr Mod`, v0.2.0, Workshop updated 2026-09-12;
`D:\VSCode_dev\arma-reforger\reference\PZG GER Vanilla Reskin`, v1.0.1). The curated cut lives
in `generator/mods/bundeswehr.mjs`; this doc keeps the superset + provenance.

> **2026-09-29 — PZG GER Vanilla Reskins RETIRED.** The reskin (`685EC277A4031C83`) is gone
> from the Workshop (page 404, absent from search; its author "cris PzGrenBtl 24" lists only
> "PZG Everon PVP"). Every BWAR mission failed to publish (`CreateAssetUpload` ValidationError
> "Referenced dependency '685EC277A4031C83' doesn't exist or isn't accessible"). The def now
> depends on the Bundeswehr Mod alone; BWAR's vehicles are the Dingo + the vanilla US vehicles
> the reskins were painted from. The `_GER` harvest below is kept for the record — its keys
> survive only as `FACTIONS.BWAR.retiredVehicles` (→ `RETIRED_VEHICLES`, remapped by `migrate()`).

> **2026-12-17 — audited 0.2.0 → 0.2.1** (`/addon-audit bundeswehr`; 0.2.1 was published
> 2026-11-05 for game 1.9, extraction rotated + re-extracted, baseline advanced). **No breaks**:
> 0 regenerated GUIDs, FactionManager member / callsigns / spawn point / all 34 characters /
> 28 groups / both Dingos unchanged (the three catalogs for characters, groups and vehicles are
> byte-identical; `check` = the accepted PzF3 line only). What changed for the Builder:
>
> - **Arsenal pool re-harvested, 218 → 231 items.** The mod's item catalog gained 17 entries and
>   lost 4. New: ESS glasses in Black / Orange / Yellow, balaclavas in Black / Flecktarn / Tan,
>   berets CIR / GER-NL Corps / KSM, "Haix Nepal Pro" boots
>   (`{253C75176D3BF9A4}…/Boots/BWAR_Haix_Sable_Base.et`, the boots every soldier already wore),
>   and vanilla Canteen, Knit Cap black / brown, Pilot Gloves, Woolen gloves. Gone:
>   `{47893449DFFB82E4}…/Boots/BWAR_Haix_Base.et` (prefab deleted — the one pool item that
>   failed to spawn in the loadout harvest) and the vanilla AN/PRC-68 from the mod's catalog
>   (the Scout kits still carry it, so it stays in the baked default set; the vanilla pool owns
>   the row). Renamed under the SAME GUID: `{11ADFB6A9601D433}` `HeadGear/Eyewear/BWAR_Eyewear_ESS.et`
>   → `HeadGear/Gefechtshelm_SK/BWAR_Eyewear_ESS_Clear.et` ("ESS Balistic Glasses Clear") and
>   `{D207FB208A6ED731}` `BWAR_Balaclava_GSK.et` → `BWAR_Balaclava_Olive_GSK.et` ("Balaclava
>   Olive"); saved arsenals follow through `sanitizeArsenal()`'s same-GUID rule and the two
>   thumbnails were renamed with them. `BWAR_Tourniquet` moved from VEST_AND_WAIST to
>   HEAL / CONSUMABLE (category Equipment). **Thumbnails missing (glyph) for 11 items**: the 10
>   new mod items above + vanilla `Canteen_US_01`.
> - **Every soldier now has a P8A1 in a pistol slot** (2 → 34 character refs) and the wristwatch
>   moved from the inventory list into the character's wristwatch slot. The Officer is therefore
>   armed (0.2.0: P8 magazines, no pistol) and the regenerated roster lists him as a static-soldier
>   role in both camos (BWAR roles 32 → 34). Helmets come from 34 new per-role variant prefabs
>   (`HeadGear/Gefechtshelm_SK/Variants/BWAR_Helmet_<character>.et`); vanilla wool / pilot gloves
>   were added to the kits. No new ammunition types, so the baked default set is unchanged.
> - **Loadout kit data**: the two Marksman kits failed the entry cross-check against the 0.2.0
>   text because 0.2.0 listed `Watch_SandY184A.et` as an inventory item. With the 0.2.1 text
>   `harvest.mjs recollect bundeswehr` reports 34 kits, 34 editable. The engine archive already
>   was a 0.2.1 run, so the kit trees are unchanged; only the two entry-GUID lists and ten item
>   names are new. `verify-build` has not covered the two Marksman kits yet, and the 11 new pool
>   items without a thumbnail are also not measured for the kit editor (both need a Workbench run).
> - Not used by the Builder: `E_SpawnPoint_BWAR.et` is now cataloged
>   (`{7B8C2AAA1EB39B37}PrefabsEditable/SpawnPoints/E_SpawnPoint_BWAR.et`, BWAR_Systems.conf —
>   catalog evidence only; the registry keeps the plain `SpawnPoint_BWAR.et`), two arsenal
>   weapon racks (`E_BWAR_WeaponRackCabinetArsenal_DE` `{68E98CA31455DB88}`,
>   `E_BWAR_WeaponRackStandArsenal_DE` `{51EF89B94C4D166B}`), NSA80 night-sight optic variants,
>   a fire-rate selector for the MG5. `BWAR.conf` friendly list is now `US` + `CIV` (CIV is
>   never a mission side; the US-vs-BWAR clearing also drops it for that mission). Removed
>   prefabs nobody referenced: `HeadGear/Balaclava/BWAR_Balaclava_Olive.et`,
>   `BWAR_Helmet_Comtac_XPI.et`, `AmmoBoxes/BWAR/BWAR_Weapon_Crate.et`.
> - Scripts 37 → 51 `.c`; new modded classes `SCR_ArsenalManagerComponent` (registers the
>   pouch storage for arsenal loadout saves), `SCR_WeaponInfo`, `SCR_2DOpticsComponent`,
>   `SCR_2DOpticsDisplay`, `SCR_2DSightsComponent`, `SCR_2DPIPSightsComponent(Class)`. None is
>   modded by the toolkit. New `Configs/Weapons/Ammo/AmmoList.conf` append (the 1.9 rule) for the
>   4.6×30 round. The Dingo got its own engine / transmission / suspension configs and sound
>   setup; its turret slot is still empty (unarmed), gproj deps are still the base game only.
> - Not Workbench-run: no registry ref changed. **The Workshop is already at 0.3.0** (published
>   2026-11-17, 3.85 GB vs 2.70 GB) — the game folder and the loadout engine archive are 0.2.1,
>   so this audit stops at 0.2.1; 0.3.0 needs its own download + audit + kit re-harvest (done the same day, next block).

> **2026-12-17 — audited 0.2.1 → 0.3.0** (`/addon-audit bundeswehr` with the download step; 0.3.0 was
> published 2026-11-17, 3.85 GB; extraction rotated + re-extracted, baseline advanced to 0.3.0, the
> loadout engine archive is now a 0.3.0 run). **No registry breaks**: 0 regenerated GUIDs, the
> FactionManager member, callsigns, spawn point, all 34 kit characters, the 28 groups, both Dingos,
> the hvt and the patrolCrew resolve unchanged; `check bundeswehr` is fully clean (the PzF3 launcher
> and its two rounds now read `OK` with the stale GUID listed as a weaker alternate). gproj deps are
> still the base game only, `BWAR.conf` is still friendly to `US` + `CIV`. What changed:
>
> - **Rank patches rebuilt, arsenal pool 231 → 241.** The 43 old rank patches
>   (`Patches/Jacket_Short/BWAR_Patch_Rank_<rank>.et` ×22, `Patches/Combatshirt/…_Combatshirt.et`
>   ×21) are deleted. New: 22 NATO-style patches `Patches/NATO/BWAR_Patch_NATO_<0..21>.et`, 22
>   old-style ones `Patches/Old/BWAR_Patch_Rank_<0..21>.et` (same mesh GUID `BFF3B2C1FB8173FC` and
>   the same per-rank `.emat` as the deleted Jacket_Short patches, so their 22 thumbnails were
>   renamed onto the new files; the 21 Combatshirt thumbnails are gone) and two unit patches
>   `BWAR_Patch_3JgKp.et` `{4C8F3D0189F01132}` / `BWAR_Patch_BWMod.et` `{9103C90C341FC394}` that
>   inherit the blank rank patch's name (NAME_OVERRIDES "Unit Patch 3JgKp" / "Patch BWMod").
>   Index 15 and 16 both resolve to "Rank Patch for Lt (OF-1)" (the OLt key repeats the Lt text,
>   author data). Saved arsenals lose the 43 old refs through `sanitizeArsenal()`. Other new items:
>   `BWAR_Box_127x99_M2_100rnd_Base` and `BWAR_Belt_40mm_GMW_32rnd_Base` (reserve belts for the new
>   FLW 200 turrets), `BWAR_EXPS3_FDE`, `BWAR_EXPS3_G33_Booster_FDE`, `BWAR_LLM_VarioRay`,
>   `BWAR_Helmet_CVC`, `BWAR_Helmet_CVC_Liner`. Skipped as VEHICLE type:
>   `SmokeLauncher_FLW200_Magazine`. **Thumbnails missing (glyph) for 42 items**: the 11 from 0.2.1
>   (Canteen_US_01, ESS Black/Orange/Yellow, Balaclava Black/5FT/Tan GSK, Haix_Sable_Base, Beret
>   CIR/DNL/KSM), the 22 NATO patches, the two unit patches and the seven items above.
> - **New content — ADDED to the registry the same day (next block); harvest facts:**
>   - Vehicles, all in `BWAR_Vehicles_EntityCatalog.conf` with shipped previews
>     (`UI/Textures/EditorPreviews/Vehicles/{Dingo2,Boxer}/`), each in Flecktarn and `_3FT`:
>     Dingo 2 A3.3 with the FLW 200 remote weapon station, M2
>     `{432B2F1634C45092}…/Dingo2/BWAR_Dingo2A3_3_M2.et` (3FT `{8EC742800BC8F97D}`) and 40 mm GMW
>     `{7487041394A1DAF8}…/BWAR_Dingo2A3_3_GMW.et` (3FT `{17FE1A5EAE3737AE}`); Dingo 2 A3.4 CG-13
>     (jammer) M2 `{E64AC21E954D6E91}…/BWAR_Dingo2A3_4_M2.et` (3FT `{B7FCF867EF0C6188}`) and GMW
>     `{8141F5C34AA3F0F8}…/BWAR_Dingo2A3_4_GMW.et` (3FT `{621E8933040E0922}`); GTK Boxer A2 APC M2
>     `{DFD336AD42442295}…/Boxer/BWAR_Boxer_APC_M2.et` (3FT `{B343C39A7A3C14AF}`) and GMW
>     `{FAC923766B58DA3E}…/BWAR_Boxer_APC_GMW.et` (3FT `{ABB42F09742531A0}`). The catalog writes the
>     four M2 Dingos without `_M2` in the path (`BWAR_Dingo2A3_3.et`); the files and the rdb carry
>     `_M2` under the same GUIDs, so use the `_M2` paths. These would be BWAR's first own ARMED
>     vehicles (patrol / QRF candidates instead of the vanilla US three); the Boxer needs the heavy
>     size class. Default occupant of the Boxer is still the vanilla US crewman.
>   - Characters: `BWAR_Character_Crewman.et` `{F75723B07DC7667B}` (cataloged, G36A3 + P8, CVC
>     helmet) and `Tropen/BWAR_Character_Crewman_3FT.et` `{380266752810E36F}` (GUID from the pak's
>     rdb only, not cataloged). The roster chain
>     picked the Flecktarn one up as a static-soldier role (BWAR roles 34 → 35); the 3FT one is
>     excluded there for lack of an extraction-side GUID.
>   - Still uncataloged: `BWAR_Group_SniperTeam.et` `{41B82FABD3F98890}` (rdb).
> - **Loadout kit data** (re-harvested in Workbench against 0.3.0): 34 kits, 34 editable, 630
>   measured items, 0 spawn failures. Kit trees are unchanged except the Rifleman's jacket
>   (`BWAR_Jacket_Short_base` → `BWAR_Jacket_Short_Fleck`). The 11 pool items left unmeasured at
>   0.2.1 are measured. 31 item records changed weight (optics got real weights, MP7 magazines
>   1.25 → 0.53 kg loaded).
> - **New storage class, kit model made stricter.** Every jacket now carries a
>   `BWAR_PatchStorageComponent` (a `SCR_EquipmentStorageComponent` subclass: sleeve / chest patch
>   slots filtered to `BWAR_PATCH_S/M/L`). Its purpose flag differs per prefab: 64 on the three
>   short jackets, 65 on `BWAR_Combatshirt_Fleck`, 1 on `BWAR_Combatshirt_3FT`. The first
>   `verify-build` run showed 7 of 136 edited prefabs differing, all the same way: a patch listed
>   for the 3FT combat shirt's pocket was worn on a sleeve slot instead (8 of 21 patches, on the
>   Grenadier, Marksman, RTO, Scout and Sergeant kits; the other 13 stayed in the pocket on
>   identical shirts, and list order does not explain which). The short jackets (purpose 64) kept
>   46 of 46 patches in the pocket. `kitModel.mjs` now refuses to ADD an item to a cargo when a
>   storage of a class it does not edit, on the same gear, answers plain deposits and its slots
>   accept that item's type (`bag.diverted`, issue kind `diverted`). Effect: rank / unit patches can
>   no longer be added to the pocket of the two combat shirts (14 of the 34 kits wear one); pants,
>   pouches, the backpack and the short jackets still take them. The rule touches no other set (no
>   other harvested kit has such a storage), so their earlier verification stands. After the change:
>   136 of 136 and, with `--fuzz 6`, 272 of 272 edited prefabs match the engine, the two Marksman
>   kits included. The patch slots themselves are not editable in the kit editor.
> - Scripts 51 → 120 `.c`. New modded classes: `SCR_MapEntity`, `SCR_MapMarkerManagerComponent`
>   (adds to `RplSave` / `RplLoad`), `SCR_MapMarkerSyncComponent`, `SCR_MapDrawingUI`, `MapLine` (a
>   BMS map screen in the vehicles), `SCR_PlayerController` ×2 (the toolkit also mods it, in
>   `Jaelise_TSWelcome.c`; both chain), `SCR_InteractionHandlerComponent`,
>   `SCR_AvailableActionContext`, `SCR_DetonatorGadgetComponent` (jammer),
>   `CharacterCamera1stPersonVehicle`, `VehicleControllerComponent`, `SCR_SightsZoomFOVInfo`,
>   `SCR_VehicleWeaponSupportStationComponent`, `SCR_2DOpticsComponentClass`. Every override calls
>   `super`. The mod's `GameMode_Base.et` override now adds an empty `BWAR_MissionSettingsComponent`
>   (one flag, optional jammers, off by default) to every game mode. New
>   `Configs/System/chimeraMenus.conf` appends one menu preset; `chimeraInputCommon.conf` grew five
>   action contexts.
> - Workbench: toolkit + ACE Medical + 0.3.0 compile together (the harvest addon depends on all
>   three). `--bw` and `--bw-enemy` were regenerated with the current generator and loaded
>   (173290 entities each, 0 errors on our resources; the mod's own noise: `PreviewModel` /
>   `m_iMaterialAnimationFrame` keywords, MG4 magazine animation GUIDs, geometry-less xobs, an
>   orphan `.edds.meta`, the stripped `.st`). One temporary junction created and removed.
> - **Playtest gates**: map markers and drawing on a dedicated server with the BMS overrides
>   loaded, an edited Bundeswehr kit on a seat, the existing ones below.

> **2026-12-17 — 0.3.0 content added** (user go-ahead after the audit):
>
> - **Vehicles**: 12 new keys = prefab basenames, both camos: `BWAR_Dingo2A3_3_{M2,GMW}[_3FT]`,
>   `BWAR_Dingo2A3_4_{M2,GMW}[_3FT]` (A3.4 CG-13 = the jammer variant), `BWAR_Boxer_APC_{M2,GMW}[_3FT]`.
>   Labels "Dingo 2 A3.3 M2 (Flecktarn)", "GTK Boxer A2 APC GMW (Tropentarn)" etc. All carry the
>   FLW 200 remote weapon station (M2 with 100-round belts, or the 40 mm GMW with 32-round DM111
>   belts; reserve belts are pool items). Boxer: driver + commander + 7 passengers + the turret
>   seat, hull 3.0 × 7.9 m → heavy size class (`BWAR_Boxer_` in layout.mjs); the Dingos ride the
>   existing `BWAR_Dingo2` prefix (2.9 × 6.2 m hull). Zone lists (`patrolVehicleKeys`, light to
>   heavy): M151A2 M2HB, M1025 M2HB, Dingo A3.3 M2 / GMW in both camos, LAV-25, Boxer M2 / GMW in
>   both camos. The vanilla jeep stays first, so a new zone's default pick is unchanged until AI
>   gunnery on the remote station is playtested. The A3.4 CG-13 is spawn-picker only
>   (`armedVehicleKeys`, a new optional faction field for the picker's Armed chip). The Tropentarn
>   unarmed Dingo joined `transportVehicleKeys`. 14 thumbnails from the mod's own previews
>   (`UI/Textures/EditorPreviews/Vehicles/{Dingo2,Boxer}/`, 400×300 → 200×150, named by prefab
>   basename; the two A3.2B thumbnails were refreshed and the Tropentarn one no longer falls back
>   to the Flecktarn image).
> - **Path trap**: the vehicle catalog and the GMW prefabs' parent lines write the four M2 Dingos
>   as `BWAR_Dingo2A3_3.et` / `_3_3FT.et` / `_4.et` / `_4_3FT.et`; the pak ships
>   `BWAR_Dingo2A3_3_M2.et` etc. under those GUIDs (rdb_check: all 14 vehicle refs OK). The
>   registry holds the real paths, so `audit.mjs check` reports 3 MOVED for them (the fourth is
>   corroborated elsewhere). Accepted, see the skill's list.
> - **Crewman**: 18th loadout "Crewman" in both subfactions (Flecktarn `{F75723B07DC7667B}`,
>   Tropentarn `{380266752810E36F}` — rdb GUID, `check` grades it PATH_ONLY, accepted; the engine
>   spawned it by that GUID in the kit harvest). Kit: G36A3 with ZO 4×30, P8A1, CVC helmet, MOBAST
>   vest, crew belt kit. Not in the mod's own LoadoutManager. First in `patrolCrew`; the preset
>   role CREW now resolves to it (was "Rifleman*"). The Tropentarn one is not a static-soldier
>   role: the roster tooling needs an extraction-side GUID.
> - **Kit data**: 36 kits, 36 editable; `verify-build --fuzz 4`: 216 of 216 edited prefabs match.
> - **Workbench**: `--bw` (now with the Dingo A3.3 M2, the Boxer GMW and the Crewman loadout) run
>   in Play: all five spawn vehicles created, 0 errors on our resources. `--bw-enemy` (mounted
>   patrol: M1025 M2HB + Tropentarn GMW Dingo + Tropentarn M2 Boxer) loaded, 0 errors.
> - **Mod bug seen in Play (theirs, not ours)**: 0.3.0's `modded class SCR_AvailableActionContext`
>   (`Scripts/Game/Components/BWAR_AvailableActionContext.c`) does not repeat the vanilla
>   `[BaseContainerProps(), SCR_AvailableActionContextTitle()]`, so loading
>   `Configs/ControlHints/AvailableActions.conf` logs `Unknown class 'SCR_AvailableActionContext'`
>   163 times and the entries are dropped. Expect the on-screen control hints to be missing in any
>   mission that loads Bundeswehr 0.3.0 (not confirmed in game). Nothing a mission can fix.
> - **Playtest gates**: AI gunners on the FLW 200 (M2 and GMW) under MountedPatrol / QRF, Crewman
>   and mixed crews filling Dingo and Boxer seats, Boxer on a heavy spawn slot, the jammer Dingo,
>   a Boxer / Dingo deliver or destroy objective.

> **2026-12-25 — audited 0.3.0 → 0.4.0** (scheduled run; 3 paks, extraction rotated + re-extracted).
> **No registry breaks**: 0 regenerated GUIDs, FactionManager member / faction conf / spawn point /
> groups / vehicle catalog unchanged; `check bundeswehr` = the accepted 3 MOVED Dingo paths only, and
> the rdb holds every mod-owned registry and pool ref. gproj deps are still the base game only.
> **The baseline stays at 0.3.0 until the kit data ships** (last point).
>
> - **Arsenal pool re-harvested, 241 → 279 items** (+38, none removed): G29 (.338 LM, plain / Camo,
>   each also with the M5Xi scope) and its 6 magazines, G39 (7.62×35, plain / Equipped) and its 2
>   magazines, M2 DM31 AP-T and GMW DM72 HE-DP-T belts, PMII ShortDot, M5Xi ×2, ZO 4x30i with RSAS,
>   NSA80, RAPTAR S, suppressors for the G39 and G29 (×2), 120 mm DM61 / DM91 shells, Vector IV,
>   Kestrel 5700X, the two crewman belts, Balaclava Brown, 6 name tags. The two existing FLW belts were
>   renamed by the mod. The baked default set is unchanged. 36 Bundeswehr items show the glyph
>   placeholder (`node generator/tools/missing-item-thumbs.mjs`).
> - **Roster**: `BWAR_Character_Crewman_3FT.et` `{380266752810E36F}` is now cataloged, so the
>   Tropentarn Crewman became a static-soldier role (BWAR roles 35 → 36).
> - **Kits**: 32 of the 36 characters carry something different, and 12 have new inventory-entry GUIDs.
> - Scripts: `SCR_AvailableActionContext` repeats its attributes now, the 0.3.0 control-hints bug is
>   fixed at the source. New modded classes include `SCR_InventoryMenuUI` and two more
>   `SCR_PlayerController`; the toolkit mods both too, but no method overlaps except
>   `OnControlledEntityChanged`, which calls `super` in the mod. Toolkit + ACE Medical + 0.4.0
>   compile and run together in Workbench. `SCR_CharacterCommandHandlerComponent.HandleWeaponFire`
>   (bolt action for the G29) does not call `super`; the toolkit does not mod that class.
> - **Loadout kit data HELD** on the local branch `builder/hold-bundeswehr-0.4.0-kits`: harvest 36
>   kits, 36 editable, 668 measured items, 0 spawn failures; `verify-build vanilla --with bundeswehr`
>   1452 of 1452; `verify-build bundeswehr --fuzz 4` 827 of 828. The one difference: a Trizip backpack
>   (Medic 3FT, random contents) whose contents add up to exactly the 20 kg limit lost its last
>   0.02 kg morphine syrette. `checkContainer` accepts a bag at the limit (`> weight + 1e-6`), the
>   engine refused it there; the fullest bags that kept everything were at 19.99 kg. Whether the
>   engine compares strictly or a float sum crossed 20 is not settled. Proposed rule: refuse a bag
>   at the limit (small safety margin), then re-verify every set. Until then the Loadouts tab runs on
>   0.3.0 kit data.

## Addons / bundle

- **Bundeswehr Mod** `59673B087BFF710C` — 2.7 GB (data.pak + data001.pak), own `.gproj` deps =
  base game only. Version 0.2.0 = early, actively developed (created 2026-05-24): expect GUID
  churn on updates → `/addon-audit bundeswehr` after every version bump (baselines seeded
  2026-09-15).
- **PZG GER Vanilla Reskin** `685EC277A4031C83` — 97 MB, base game only. BUNDLED as a second
  dependency of the same registry def (user decision 2026-09-15: the Bundeswehr mod ships one
  unarmed vehicle; the reskin supplies the armed patrol pool). Alternatives considered and
  skipped for now: Fennek `631D7B00C9DC049E`, G-Series G300 `6996E9DDF9E5F3BF`, Marder
  `654B2E111FCED38A` (heavy dep chain).
- Both GUIDs go into `addon.gproj` whenever BWAR is a mission side (usage-derived deps).

## GUID trust rules

No `.meta` files in either dump; every character prefab shares root `ID "520EC961A090B1EE"`
(mirrors vanilla Character_Base), every group `0000000000000001`. Sources used (inline
`{GUID}path` refs only):

- Faction entry: `Prefabs/MP/Managers/Factions/FactionManager_Editor.et` (the mod's override
  of the vanilla prefab, same root ID `56B2B4776E6E4499`) → member `{69B9258ECBAB97DF}` :
  `{DED67C541C41B460}Configs/Factions/BWAR.conf`, `m_bIsPlayable 0`.
- Groups: `Configs/EntityCatalog/BWAR/BWAR_Groups_EntityCatalog.conf`.
- Characters: `Configs/EntityCatalog/BWAR/BWAR_Characters_EntityCatalog.conf` (+
  `Prefabs/MP/Managers/Loadouts/LoadoutManager_BWAR.et` for the author's playable roster).
- Vehicles: `Configs/EntityCatalog/BWAR/BWAR_Vehicles_EntityCatalog.conf`; reskins from the
  reskin pack's `Configs/EntityCatalog/US/Vehicles_EntityCatalog_US.conf` (an OVERRIDE of the
  vanilla US vehicle catalog — see below).
- Spawn point: `Worlds/Showcase_BWAR_Layers/default_DO_NOT_ADD_STUFF_HERE.layer` →
  `{3D5097F57981B0BB}Prefabs/MP/Spawning/SpawnPoint_BWAR.et`. The editable
  `PrefabsEditable/SpawnPoints/E_SpawnPoint_BWAR.et` exists but nothing references it by GUID
  (the Systems.conf registry lists only arsenal boxes) → plain spawn point used.
- Arsenal: `Configs/EntityCatalog/BWAR/BWAR_InventoryItems_EntityCatalog.conf` (243 entries,
  0 disabled) + the character prefabs for the carried set.

Stale internal paths (GUIDs resolve, files renamed): `BWAR_Character_Squadleader.et` (= SL,
referenced by the NotSpawned RifleSquad), `Mortar_MRS120.et` / `Part_MRS120_*.et` (=
`BWAR_*`), rank patches under `Combatshirt_Short/` + `Jacket_Short/Patch_*` (= `Jacket_Short/
BWAR_Patch_*`). The audit tool's ranking trips on ONE of them: the AT characters reference
`{AB479EBF284550EC}…/BWAR_Launcher_PzF3.et`, but that GUID is the `_Extended` launcher's (the
plain launcher's own parent line says so) — the plain launcher is `{9BD71AF57C0490C5}`
(catalog + showcase layer). Same for the PzF3 rounds: `{AA735CE9A40FD288}` DM32 /
`{11ED2DBDE8EECA48}` DM72A1 are the plain mags (catalog + launcher magazine wells);
`{5C9607595BC3BBFC}` / `{72D65F6D8CE38B0C}` are the `_Extended` mags. Recorded as an accepted
finding in the addon-audit SKILL.md.

## Faction

- Key `BWAR`, `#BWAR_Faction_Name` = "Bundeswehr" (UC "BUNDESWEHR"), description "Armed forces
  of the Federal Republic of Germany", `m_FactionLabel FACTION_BWAR`, BLUFOR base, radio 48000,
  encryption "Sauerkraut", **friendly to `US`** (symmetric → cleared on the BWAR member in
  US-vs-BWAR missions, UK pattern; Workbench-validated in `--bw-enemy`).
- Callsigns: inline `SCR_FactionCallsignInfo "{5DA0F2A6677ADA9E}"` parented to vanilla
  `{CB7824D572DD0D5C}Configs/Callsigns/Callsigns_US.conf`, NO squad overrides → squadBase =
  the vanilla US four (`{55CCB792D10AD8F4}` `{55CCB792D13759D8}` `{55CCB792D1218E95}`
  `{55CCB792D0C8B3CE}`). The instance GUID is byte-identical to British Forces' copy-paste.
- Identity: vanilla heads/bodies, `SoundIdentity` VoiceIDs 1/2 = vanilla US voices (English
  radio protocol, like UK). `BWAR_Character_Base.et` adds `RadioProtocol_Report_2_US.acp`.
- Home territory conf = German federal states (cosmetic).
- The mod also ships `FactionManager_BWARxUSSR.et` (a BWAR+USSR manager for its showcase),
  `LoadoutManager_BWAR.et` (18 loadouts incl. "Unarmed" base loadout), `GameMode_Base.et`
  override adding `BWAR_LicensePlateManagerComponent`, `EditorModeEdit.et` registry append,
  `EditableEntityCore.conf` label additions (FACTION_BWAR, BWAR_CAMO Flecktarn/Tropentarn) —
  all additive deltas.

## Groups (catalog order; slot roles from `m_aUnitPrefabSlots`)

Flecktarn `Prefabs/Groups/Bundeswehr/BWAR_Group_<name>.et` / Tropentarn
`…/Tropen/BWAR_Group_<name>_3FT.et` — identical role lists, all parent vanilla
`{EACD97CF4A702FAE}Prefabs/Groups/BLUFOR/Group_US_Base.et`.

| name | slots | roles | Flecktarn GUID | Tropentarn GUID | in registry |
|---|---|---|---|---|---|
| RifleSquad | 8 | SL TL MG AMG Medic Grenadier AT AT | `027F7157D1D94E05` | `6F18A6FE0BAD2DF2` | large + defense (size 8) |
| FireTeam | 4 | TL AT AT Grenadier | `84E5BBAB25EA23E6` | `0BCDD88303A75A88` | **EXCLUDED** (Flecktarn GUID collides with SFS US's Group_US_FireTeam — both = vanilla `…23E5`+1; Tropentarn dropped for symmetry) |
| FireTeam_Guard | 4 | TL AT AT Grenadier | `06B8470DE0EDDF63` | `20BB16D91E866632` | medium |
| LightFireTeam | 4 | TL Rifleman ×3 | `6E72CE24FFDDB286` | `8495CE04D59A040D` | medium |
| Team_GL | 4 | TL Rifleman Grenadier ×2 | `7026A94ADBE983D1` | `C7D4EFA10F95DAAE` | medium |
| Team_LAT | 4 | TL Rifleman AT ×2 | `CC0C75439B0B3F3A` | `15EA759FD633930A` | medium |
| Team_Suppress | 4 | TL MG AMG Grenadier | `FC0EF5D74FD1C536` | `5E92C8558C2224C6` | medium |
| PlatoonHQ | 4 | PL Sergeant RTO Medic | `1C5D152DAC6DE815` | `56ECF4EA0EFEC854` | medium |
| AmmoTeam | 4 | AMG ×2 Ammo ×2 | `5795D9156E591B85` | `03294A6AEB3DAF09` | medium |
| SentryTeam | 2 | Rifleman ×2 | `A24C8371464BA2D1` | `B82A707CA4C81F16` | small + sentry |
| MachineGunTeam | 2 | MG AMG | `99B65E40BA7687F9` | `345AA810A2AC8399` | small |
| MedicalSection | 2 | Medic ×2 | `E35465842A1598DB` | `9D684B9139759422` | small |
| ReconTeam | 2 | Scout RTO | `DC53F57F0D335847` | `185E032FAABD0DD3` | small |
| SapperTeam | 2 | Sapper ×2 | `4D87BB5D817BCA04` | `45DA513EE9020CC9` | small |
| EngineerTeam | 2 | Engineer ×2 | `48C97BE37EAE9A08` | `5DB38892E14418CF` | small |
| SniperTeam | 2 | RTO Marksman | (not cataloged) | (not cataloged) | **excluded** — prefab ships, catalog omits it (catalog-driven rule) |
| Transport | 2 | Rifleman ×2 (RETURN_FIRE, TransportUnit) | `389215E699BD064A` | `4957A91D8894C636` | excluded (Transport rule) |
| Base | 0 | — | — | — | excluded |
| AmbientPatrols/*_NotSpawned ×5 | — | `m_bSpawnImmediately 0`, delayed member spawn | `A47C6B46C1677850` `43D264DE2E6EAA55` `5B2AD9513441BACC` `EF38A26F2059997A` `0E09D04F06B61C73` | — | excluded (ambient-patrol shells) |

Registry pools per set: small 6, medium 7, large 1 (RifleSquad). Baked previews exist for 13
groups (`UI/Textures/EditorPreviews/Groups/BLUFOR/Bundeswehr/`) — unused by the web.

## Characters

`Prefabs/Characters/Factions/BLUFOR/Bundeswehr/BWAR_Character_<role>.et` (Flecktarn) and
`…/Tropen/BWAR_Character_<role>_3FT.et`. All concrete roles are ARMED in their own prefab
(G36A3 ZO4x30; SL/Grenadier G36A3 AG40; MG MG5A2 ZO4x30i; Marksman G28 PMII; AT + PzF3;
Rifleman also carries a P8A1; Officer = P8 mags only, no rifle — since 0.2.1 EVERY role has a
P8A1 in a pistol slot, the Officer included). Chain: Character_Base.et
(Rifleman/SL/TL/…/Officer) or vanilla `Character_US_BaseLoadout.et` (PL, Randomized).

| role | string-table name | Flecktarn | Tropentarn | registry |
|---|---|---|---|---|
| Rifleman | Rifleman | `9A5161184FEEEDBF` | `2B099D45A90FAF36` | loadout, riflemen, crew |
| Grenadier | Grenadier | `DA758A4FD5998CF3` | `80766458E84F87D3` | loadout |
| MG | Machine-Gunner | `D4A48867674F2C88` | `28A3366D0E910E4F` | loadout, crew |
| AMG | Machine-Gunner Assistant | `55C787F9CF964831` | `620D6CF4D17E95C3` | loadout |
| Ammo | Ammunition Bearer | `5430AA7481E96345` | `F59D4DEBBB719C0E` | loadout |
| AT | AT Riflemen | `149BDF6162AB5470` | `8A0C25A7AD676BC6` | loadout, crew |
| Marksman | Marksman | `30D1786FC6E2F847` | `4967711ACA970B61` | loadout |
| Medic | Medic | `6B2DA1277F16C6B7` | `BB74B7B3D08ED5DA` | loadout, crew |
| RTO | Combat Signaler | `03E3BE7DC3BDACB7` | `1EC2F00E8F661603` | loadout ("Radio Operator") |
| Sapper | Sapper | `9585DBF6F55C2FAF` | `366D894E0998250E` | loadout |
| Engineer | Engineer | `8F41526498108AC4` | `23581816093823A2` | loadout |
| Scout | Scout | `9193CE7A1A06009F` | `1A6F5D23E4CE2FD6` | loadout |
| TL | Team Leader | `A67CBDEE4F2052FC` | `5A0B45F504E89644` | loadout, crew |
| SL | Squad Leader (`#BWAR_Role_Squadleader`) | `9AF20C687BF04BF5` | `43C20EA294547346` | loadout |
| Sergeant | Sergeant | `F637ADD675BFB1BF` | `115C13A51F3D0ADB` | loadout |
| PL | Platoon Leader | `38A5FE263441D9AF` | `4DDC4AEAA9A37C9C` | loadout |
| Officer | Officer | `F5E2E8A6DC6017B9` | `625F272A77B8E841` | loadout, **hvt** (Flecktarn) |
| BaseLoadout | Unarmed | `789D0116CBABF5D8` | `3587937C4591C1B4` | excluded (no weapons) |
| Randomized | Random GER Soldier | `BE6CAA57A0D38F9B` | `29B493C4DB0CC896` | excluded — `SCR_EditableEntityVariantData` wrapper over the UNARMED vanilla US base loadout (individual spawns would be unarmed) |

Playable roster = 17 loadouts per camo subfaction (author's LoadoutManager minus "Unarmed").
The DE string table is real German; RU/all others are copies of EN (RU names shown = EN).

## Vehicles

- Mod's own: `{193CAE259137911B}Prefabs/Vehicles/Wheeled/Dingo2/BWAR_Dingo2A3_2B.et` (Flecktarn),
  `{F373992A38F2FEF4}…/BWAR_Dingo2A3_2B_3FT.et` (Tropentarn) — "Dingo 2 A3.2B". UNARMED:
  `BWAR_Dingo2_Base.et` registers a `Turret` slot but neither variant fills it. 7 seats
  (driver, co-driver, 5 passengers), default occupant = vanilla `Character_US_Rifleman`
  (→ patrolCrew matters, emitted as always). Hull AABB 2.88 × 4.49 × 6.17 m →
  `vehicleSizeClass` heavy (`BWAR_Dingo2` prefix). Preview shipped →
  `web/public/icons/prefabs/BWAR_Dingo2A3_2B.png` (200×150), 3FT falls back to it.
- Also shipped, not used: `BWAR_Mortar_MRS120.et` `{D5D51F54E2639F39}` (WeaponTripod catalog),
  `BWAR_MortarPlacement_S_DE_01.et` slotted composition, GER flag poles/flags.
- **PZG GER Vanilla Reskin** — 20 catalog entries (one listed twice) over 17 prefabs, all
  parented to vanilla US prefabs with German-camo `.emat`s; file names contain SPACES:

| key | GUID | prefab | vanilla parent | armed |
|---|---|---|---|---|
| M151A2_GER | `9BDDB06E8D3E3D8D` | `M151A2/M151A2 PZG GER.et` | M151A2_MERDC | no |
| M151A2_transport_GER | `A59B6CE827176166` | `M151A2/M151A2 Roof PZG GER.et` | M151A2_transport | no |
| M151A2_M2HB_GER | `B45E86F64FD17B13` | `M151A2/M151A2 armed PZG GER.et` | M151A2_M2HB | **M2HB** |
| M998_covered_GER | `F51C4A5DEFEC9E90` | `M998/M1025 light PZG GER.et` | M998_covered | no |
| M1025_GER | `61C45911C277F184` | `M998/M1025 PZG GER.et` | M1025 | no |
| M1025_armed_M2HB_GER | `29B6B56EB4ADC157` | `M998/M1025 armed PZG GER.et` | M1025_armed_M2HB | **M2HB** |
| M997_maxi_ambulance_GER | `EDEBB5E916D0D8E5` | `M998/M1025_maxi_ambulance_GER.et` | M997_maxi_ambulance | no |
| M923A1_transport_GER | `40CC95401F931557` | `M923A1/M923A1 transpo 1 PZG GER.et` | M923A1_transport | no |
| M923A1_transport_covered_GER | `2F4496DBB6BF8195` | `M923A1/M923A1 covered PZG GER.et` | M923A1_transport_covered | no |
| M923A1_tanker_GER | `7D5A6B25C6622144` | `M923A1/M923A1 tanker PZG GER.et` | M923A1_tanker | no |
| M923A1_command_GER | `1C39719492E2DF66` | `M923A1/M923A1 Command PZG GER.et` | M923A1_command | no |
| M923A1_arsenal_GER | `515237604A3896FC` | `M923A1/M923A1 Arsenal PZG GER.et` | M923A1_arsenal | no |
| M923A1_repair_GER | `4AAF0D3BC2B93ED1` | `M923A1/M923A1 repair PZG GER.et` | M923A1_repair | no |
| M923A1_engineer_GER | `E293F1978E4A4F08` | `M923A1/M923A1 Engineer PZG GER.et` | M923A1_engineer | no |
| LAV25_GER | `A431F97175AFB711` | `LAV25/LAV25 PZG GER.et` | LAV25 | **turret** |
| UH1H_GER | `19957370950822FC` | `UH1H/UH1H PZG GER.et` | UH1H | no |
| UH1H_armed_GER | `B63FCA821F1AAF27` | `UH1H/UH1H armed PZG GER.et` | UH1H_armed | door guns |
| UH1H_gunship_HEDP_GER | `62B49833125D09EA` | `UH1H/UH1H gunship PZG GER.et` | UH1H_armed_gunship_HEDP | gunship |
| UH1H_supply_GER | `71F5CD3C708CAE11` | `UH1H/UH1H Supply PZG GER.et` | UH1H_base | no |

  The reskin's catalog override also sets `m_bEnabled 0` on 30 vanilla US member entries
  (every vanilla US vehicle except the Conflict variants) — this only affects catalog
  consumers (GM placement browser, Conflict spawners, supply lists); our SF slots spawn by
  prefab ref, so a US-vs-BWAR mission still spawns vanilla US vehicles fine
  (Workbench-validated `--bw-enemy`: vanilla M151A2/M923A1 spawn slots resolved). The reskin
  ships NO previews → `THUMB_FALLBACKS` in `destroyObjects.ts` map the prefab basenames (with
  spaces) to the vanilla parents' PNGs. Its `M923A1 covered PZG GER` logs a harmless
  "BaseRadioComponent does not have any transceiver" warning; its M998 damper `.acp` ref is a
  stale GUID (the reskin's noise, not ours).
- Registry pools: armed = M151A2_M2HB_GER, M1025_armed_M2HB_GER, LAV25_GER; unarmed =
  M151A2_transport_GER, BWAR_Dingo2A3_2B, M923A1_transport_covered_GER.

## Fortifications

None shipped (only arsenal-box props + a mortar pit) → vanilla US road/roadside pools copied.

## Arsenal

- Pool: `generator/arsenal-pool-bundeswehr.mjs` (242 items after dedupe; harvester source
  `bundeswehr`, `--only bundeswehr` re-harvests it alone). The catalog's `BWAR_PATCHES`
  category/type (43 rank patches, mod-extended enum) folds into Other; 23 entries are vanilla
  prefabs (US medical kit, M14/M15 mines, M112 + M34, ANPRC-68/77, compass/map/flashlight/
  watch/binoculars/E-tool, jerrycan, repair/medical/rearming kits, mine flag, sandbag part,
  personal belongings) that dedupe against the vanilla pool in the modal. NAME_OVERRIDES: the 2
  PzF3 round prefabs carry no Name at all, and the 14 magazine pouches point at
  `#RHS-Vest_Blueforce_Pouch_Name` (an RHS key no shipped table defines).
- Thumbnails: 195 PNGs in `web/public/icons/items/BWAR_*.png` from the `--thumbs-bw` spike
  (`TS_WebSpikeThumbsBW`, the 219 pool items outside the vanilla pool, WEAPON_VARIANTS forced
  flat). First captured 2026-09-16 through the WCS Arsenal inventory UI
  (`wcs-arsenal-capture.py`), then RE-CAPTURED the same day through the **TS Capture Arsenal
  UI** addon (`7292A2E8E26226E4`, `extraDependencies` of the spike) with
  `generator/tools/ts-arsenal-capture.py`: 4 black square tiles per page, item auto-fitted to
  88 % of the tile, name top-left (thumbs keep the label — user decision) → 49 pages, one grab
  each, 195/195 tiles, every label verified against the expected order. Crate order = pool
  order minus the 24 one-cell pouches (Dump, Handgrenade, Magazine G28/G36/MP7/P8,
  Smokegrenade — both camos; pool indices 95-98, 103-120, 123-124) that the arsenal storage
  never shows in EITHER UI. Their prefabs explain it: mesh + RigidBody + worn-model cloth
  component ONLY (no storage component, no item attributes/name/size/preview) — vest
  attachment shells, not standalone items → EXCLUDED from the pool 2026-09-16
  (`EXCLUDED_REFS` in harvest-arsenal-pool.mjs, user decision; pool 242 → 218, full thumbnail
  coverage; `sanitizeArsenal()` drops them from old saves). Raw page grabs + review sheets +
  `mapping.py` + `order.tsv` under `input/thumb-shots/Bundeswehr-ts/` (gitignored; the WCS
  run's under `Bundeswehr/`). Every crate tile resolved → the 195 captured GUIDs are also
  runtime-validated (incl. the plain PzF3 launcher `{9BD71AF57C0490C5}` and both rounds).
- Baked default set (registry `arsenalItems`, 32 entries): PzF3 + Bunkerfaust launchers and
  their DM32/DM72A1 rounds; G36 (DM11/DM21), G28 (DM111/DM41/DM21A2), MG5 (4B1T/AP), P8 mags;
  DM42 40 mm HE; DM51 frag + HE; DM45/DM21/DM23/DM26 smokes; M112 + M34, M14 + M15AT; vanilla
  US medical ×4; M22 binoculars, AN/PRC-163 (mod) + AN/PRC-68 + AN/PRC-77; Trizip backpack
  (the mod's only backpack — the RTO carries the vanilla PRC-77). MP7/MG4/Gen3PM/G95 magazines
  exist in the catalog but no character issues those weapons → left to the Arsenal Builder.
  ACE epinephrine is appended by the core pool as usual.

## Scripts / overrides (risk review)

37 `.c` files, 6 modded classes (`SCR_InventoryStorageBaseUI` ×2, `SCR_InventoryStorageLBSUI`
×2, `SCR_InventoryStorageManagerComponent`, `SCR_RadioComponent`,
`SCR_CharacterCameraHandlerComponent`, `SCR_AttributesManagerEditorComponentClass`) — NVG,
license plates, tactical signs, pistol holster cosmetics, magazine pouch inventory areas,
PzF3 tandem swap. Nothing touches factions, spawning or the Scenario Framework.

## Spikes / validation (2026-09-15)

- `--bw` (`TS_WebSpikeBW`, BWAR Flecktarn vs USSR; Dingo + M1025 M2HB GER + M923A1 covered GER
  spawn slots): Workbench world load clean, both addon GUIDs in `addon.gproj`, 0 errors on our
  resources.
- `--bw-enemy` (`TS_WebSpikeBWEnemy`, US vs BWAR Tropentarn; mounted patrol M1025 M2HB GER +
  Dingo 3FT): friendly list cleared on `{69B9258ECBAB97DF}`, 26 Tropentarn refs + Officer hvt
  resolved, 0 errors on our resources (the mod's own "RigidBodyComponent on model without
  geometry" lines for helmet/pouch/holster xobs are its noise).
- `--thumbs-bw`: world loads; the arsenal conf itself can't be opened through the Workbench
  bridge (worlds only — the "Cannot open prefabs at this time" dialog), so its 219 refs were
  cross-checked offline: every path exists in the extraction, the only GUID disagreements are
  the PzF3 launcher/rounds above (resolved prefab-side in our favour).
- Temporary junctions `BundeswehrMod_59673B087BFF710C` + `PZGGERVanillaReskins_685EC277A4031C83`
  were created via `audit.mjs junction bundeswehr` and LEFT IN PLACE for the thumbnail
  capture — remove with `node .claude/skills/addon-audit/scripts/audit.mjs junction bundeswehr --remove`
  afterwards.
- Log noise owned by the mods (ignore): `Wrong GUID … Language/BWAR_localization.st` (stripped
  string-table source), 4 orphan `WeaponCase/Data/*.edds.meta`, `PreviewModel` /
  `m_iMaterialAnimationFrame` / `SlidingTrackMaterial` unknown keywords (newer-tools data),
  obsolete `SetBone` script warnings, the reskin's M998 damper `.acp` GUID.

## Playtest gates (pending)

- Bundeswehr as players: loadouts spawn armed with German kit, Dingo drives (7 seats), reskin
  HMMWV M2HB fires, arsenal crate shows the baked set (PzF3 tile present = the plain launcher
  GUID is right).
- Bundeswehr as enemy: Tropentarn groups patrol/garrison, GER crews in the reskin HMMWVs +
  Dingo (not vanilla US), pistol-only Officer as hvt hides in a building, US-vs-BWAR actually
  shoot at each other.
- Both mods in the same mission as SFS US (excluded FireTeam) never load the colliding GUID.
