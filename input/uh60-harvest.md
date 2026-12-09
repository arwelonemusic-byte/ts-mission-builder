# UH-60 — harvest notes (2026-12-09, mod v1.0.65)

Workshop: https://reforger.armaplatform.com/workshop/688D66CBCE3CFA42-UH-60
(author SRGshadows, last update 2026-11-10). Addon GUID `688D66CBCE3CFA42`,
gproj `ID "BlackHawkS"`, `TITLE "Black_Hawk_S"`. Gproj deps = base game +
**MFD Framework** `64EE818E08AFCF94` (v0.5.10, base game only; the cockpit
multi-function displays `Prefabs/MFD/MFD*.et`). MFD resolves transitively →
registry `dependencies: ["688D66CBCE3CFA42"]`. Extractions:
`reference\Black_Hawk_S` (one `data.pak`, 517 MB) and `reference\MFD Framework`.
Both were already in the game's addons folder (downloaded 2026-11-25).

FIRST HELICOPTER vehicle mod. Registry: `generator/mods/uh60.mjs` (id `uh60`,
label "UH-60 Black Hawk"). Audit baseline seeded (`check uh60`: every ref OK).

## Sources

- **Vehicle list (catalog-driven rule)**: `Configs/EntityCatalog/US/
  Vehicles_EntityCatalog_US.conf` — an append to the vanilla US vehicle
  catalog, 21 `SCR_EntityCatalogEntry` members (all `VEHICLE_LARGE` spawner
  slot type, GM-placeable). All prefabs in `Prefabs/Vehicles/Helicopters/UH60/`.
- **GUIDs**: every catalog `{GUID}path` matches the mod's own
  `resourceDatabase.rdb` (`rdb_check.py`: 0 WRONG_GUID / MOVED); 3 of them are
  also corroborated prefab-side (Gunship Green = the Volcano's parent, Carrier
  Black = parent of Carrier Green/Grey, Cargo No-door = parent of the
  black/green open-door twins); the rest are catalog-only top-level leaves.
- **Labels**: `SCR_EditableVehicleComponent` → `m_UIInfo` → `Name`, literal
  strings (no string tables). Two fixes in the registry: the author writes
  "Gargo" for every cargo variant → "Cargo"; `UH-60_Cargo_No_door.et` (grey)
  has no Name of its own and inherits "UH-60 Gargo" → "UH-60 Cargo Grey Open
  Door" after its siblings.
- **Thumbnails**: the mod ships its own previews in `Assets/UH60_tump/` (800×600
  renders) referenced by each prefab's `m_Image` → `extract-thumbnails.mjs
  --size 200x150` on the `.edds` files, copied to `web/public/icons/prefabs/
  <prefab basename>.png`. Hand-mapped: `UH-60_CG` (no m_Image, inherits the
  base render — which IS the Coast Guard livery) and `UH-60_Cargo_No_door`
  (inherits the base render; the shipped but unreferenced
  `UH-60_Cargo_No_door.edds` shows the grey open-door variant). Verified
  visually on a contact sheet.

## Armament (chain-walked)

`UH-60_base.et` `SlotManagerComponent`:
- `Gunner_left` / `Gunner_right` = `WeapSystems/UH60_M60D_gunner_left/right.et`
  (children of vanilla `UH1H_M60D_gunner_base.et`) carrying the mod's own
  **M134** (`Prefabs/Weapons/Core/M134.et`, own M134 magazine, 6 in the hull
  storage). Every variant keeps them unless it disables the slots.
- `Side_mounts` disabled in the base; `Seat_Gunners` disabled.
- Default occupants = vanilla `Character_US_HeliPilot`.

| key | prefab | name | armament |
|---|---|---|---|
| UH60_Black / _Green / _Grey | UH-60_black/green/grey | UH-60 Black/Green/Grey | 2× M134 door guns |
| UH60_CG | UH-60_CG | UH-60 CoastGuard | 2× M134 |
| UH60_FireHawk | UH-60_FireHawk | UH-60 FireHawk | 2× M134 (firefighting livery, guns kept) |
| UH60_Gunship_Black / _Green / _Grey | UH-60_Gunship_* | UH-60 Gunship … | 2× M134 + pilot turret `Core/UH-60_Side_Mount_<livery>.et`: GAU-19 12.7 mm, 30 mm autocannon (M792 HEI-T, own 30×113 ammo conf), Hellfire carrier |
| UH60_Gunship_CG | UH-60_Gunship_CG | UH-60 CoastGuard Mount | 2× M134; side mount = plain ESSS stubs with fuel tanks |
| UH60_Volcano | UH-60_Gunship_green_Volcano | UH-60 Volcano | 2× M134 + `Core/Vulcano_system.et` (GAU-19 + Hellfire slots disabled, 30 mm slot → Volcano AT-mine dispenser) |
| UH60_Cargo_Black / _Green / _Grey | UH-60_Cargo_* | UH-60 Cargo … | 2× M134; ESSS fuel tanks; cabin = `BH_SupplyCrate_01_Vehicle` supply storage slots |
| UH60_Cargo_OpenDoor_Black / _Green / _Grey | UH-60_Cargo_No_door(_black/_green) | UH-60 Cargo … Open Door | 2× M134; + 6 passenger positions in the doors |
| UH60_Carrier_Black / _Green / _Grey | UH-60_Carrier_* | UH-60 Carrier … | 2× M134; ESSS fuel tanks; troop seats, supply slots off |
| UH60_Medevac | UH-60_Cargo_medevac | UH-60 Medevac | UNARMED (gunner slots disabled, medevac litter cabin) |
| UH60_Skyward | UH-60_skyward | UH-60 Skyward | UNARMED (civil air-ambulance livery, gunner slots disabled) |

`UH-60_Gunship_base.et` points `Side_mounts` at
`{A0C7A359A0CDDAF7}Prefabs/Vehicles/Helicopters/UH1H/VehParts/WeapSystems/
M260Carrier/UH60_M260_Carrier_combined_HE_base.et`, which exists nowhere (not
in the rdb, not vanilla) — every catalog gunship overrides the slot, so it
never spawns, but Workbench logs `Wrong GUID/name` for it (mod noise).

## Builder integration

- Vehicle mod, side-agnostic (Dax/WCS pattern). Keys `UH60_*`; layout.mjs
  `vehicleSizeClass` regex extended → `heli` (24 × 24 m slot; rotor 16.4 m,
  fuselage 19.8 m).
- **Spawn picker + deliver/destroy pools only**: `patrolVehicleKeys` and
  `transportVehicleKeys` are EMPTY, like the vanilla UH-1H / Mi-8MT (the
  toolkit's mounted-patrol / QRF plugins drive ground vehicles along roads).
  `armedVehicleKeys` = the 19 armed keys (picker chips).
- Livery rule: every catalog entry is its own key.

## Side content (benign)

- `Configs/EntityCatalog/US/InventoryItems_EntityCatalog_US.conf` appends 5
  heli munitions (Hellfire, GAU-19 / M134 / 30 mm magazines, Volcano tubes) to
  the vanilla US inventory catalog.
- Scripts: `SRG_DeletePrefabUserAction`, `SRG_magwell`,
  `SRG_SpawnFullPrefabEffectClass`, `UH60_ResupplyTurretBeltSupportStationAction`,
  `UH60_PilotSightDisplay` — new classes only, no `modded class`.
- Own ammo confs in `Configs/Weapons/Ammo/` (no AmmoList.conf append — see the
  custom-ammo note in memory if its projectiles VM-error in 1.9).

## Validation (2026-12-09)

Spike `node generator/generate.mjs --uh60` (TS_WebSpikeUH60: US vs USSR on
Arland, UH-60 Gunship Black + Carrier Green + Skyward + a vanilla UH-1H in the
FARP's heli row, UH-60 Medevac deliver target): addon.gproj lists
`688D66CBCE3CFA42` once. Workbench (temporary junctions for UH-60 + MFD,
removed afterwards): both addons mounted, world loads, all 5 vehicle slots +
the deliver vehicle slot present, 0 errors on our resources. The mod's own
log noise: orphan `BH_hull_window_3.anm.meta`, geometry-less xobs
(m134_mag, GAUV2_magazine, 30mm_auto_magazine, m134, Medevac, Medevac_seats),
the dead M260 carrier GUID, `Wrong GUID … Configs/Weapons/Ammo/Ammo_30x113.conf`
in the 30 mm autocannon's `AmmoConfig`.

**Playtest gates**: door-gunner M134s and the gunship turret (GAU-19 / 30 mm —
check the 30 mm ammo-conf GUID error doesn't break it), Volcano mine laying,
Cargo supply storage, Medevac deliver completion (helicopter landed in the
delivery radius).
