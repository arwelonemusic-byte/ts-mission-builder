// UH-60 — "UH-60" by SRGshadows (688D66CBCE3CFA42, gproj TITLE
// "Black_Hawk_S"), v1.0.65 harvested 2026-12-09. Full provenance:
// input/uh60-harvest.md.
//
// FIRST HELICOPTER VEHICLE MOD — the Dax/WCS side-agnostic pool-contributor
// pattern. Gproj deps = base game + "MFD Framework" 64EE818E08AFCF94 (the
// cockpit display screens); MFD resolves transitively, so the registry lists
// the UH-60 GUID only.
//
// Harvest source = the mod's own Configs/EntityCatalog/US/
// Vehicles_EntityCatalog_US.conf (21 entries, an append to the vanilla US
// vehicle catalog; catalog-driven rule). Every catalog GUID matches the mod's
// resourceDatabase.rdb (rdb_check: 0 WRONG_GUID/MOVED). Labels = the
// prefabs' SCR_EditableVehicleComponent m_UIInfo Names (literal strings, no
// localization keys) with two fixes: the author's "Gargo" typo reads
// "Cargo", and the grey open-door cargo prefab (no Name of its own, it
// inherits "UH-60 Gargo") gets "UH-60 Cargo Grey Open Door" after its
// black/green siblings.
//
// HELICOPTERS ARE SPAWN-PICKER ONLY (+ deliver/destroy objective pools): the
// toolkit's MountedPatrol / QRFMounted plugins drive ground vehicles along
// roads, which is why the vanilla UH-1H / Mi-8MT keys are not in any faction's
// patrolVehicleKeys either -> patrolVehicleKeys / transportVehicleKeys stay
// EMPTY and the zone multiselects never offer them. Keys start with "UH60_"
// so layout.mjs vehicleSizeClass() puts them in the 24 x 24 m heli slot
// (rotor 16.4 m, fuselage 19.8 m).
//
// Armament (chain-walked; "armed" = a weapon slot prefab enabled in the chain):
//  - UH-60_base.et: Gunner_left / Gunner_right = UH60_M60D_gunner_left/right
//    turrets carrying the mod's own M134 minigun (Prefabs/Weapons/Core/
//    M134.et, own 7.62x51 M134 magazine) -> every variant has two M134 door
//    guns unless it disables those slots. Only Medevac + Skyward do (both
//    also swap the cabin for the medevac litter seats) -> the only UNARMED keys.
//  - Gunship Black/Green/Grey: Side_mounts = Core/UH-60_Side_Mount_<livery>
//    (a pilot-fired turret: GAU-19 12.7 mm, 30 mm autocannon, Hellfire
//    carrier) on top of the door guns. UH-60_Gunship_base.et's own
//    Side_mounts ref ({A0C7A359A0CDDAF7}…/UH60_M260_Carrier_combined_HE_base.et)
//    resolves NOWHERE (not in the mod's rdb, not vanilla) but every catalog
//    child overrides it, so it never spawns.
//  - Gunship CG ("CoastGuard Mount"): Side_mounts = the plain ESSS stub wings
//    with fuel tanks (no weapons) -> door guns only.
//  - Volcano: Gunship Green whose side turret (Core/Vulcano_system.et)
//    disables the GAU-19 + Hellfire slots and swaps the 30 mm slot for the
//    Volcano AT-mine dispenser; door guns kept.
//  - Cargo (supply crates in the cabin, BH_SupplyCrate_01_Vehicle x N) /
//    Cargo Open Door (+ door seats) / Carrier (troop seats, no supplies):
//    ESSS fuel-tank stubs, door guns kept.
//  - Black/Green/Grey/CG/FireHawk: plain utility hulls with the door guns
//    (FireHawk is a red/blue firefighting livery but keeps the gunners).
// Default occupants: vanilla Character_US_HeliPilot.
const P = "Prefabs/Vehicles/Helicopters/UH60";
export const UH60 = {
  id: "uh60",
  label: "UH-60 Black Hawk",
  workshopUrl: "https://reforger.armaplatform.com/workshop/688D66CBCE3CFA42-UH-60",
  dependencies: ["688D66CBCE3CFA42"],
  vehicles: {
    UH60_Black: `{70B7A59379C0525B}${P}/UH-60_black.et`,
    UH60_Green: `{765F5217764875F2}${P}/UH-60_green.et`,
    UH60_Grey: `{E31E52DA28D0FCDE}${P}/UH-60_grey.et`,
    UH60_CG: `{AFD2392163A66D0C}${P}/UH-60_CG.et`,
    UH60_FireHawk: `{90351A6E4EEA6432}${P}/UH-60_FireHawk.et`,
    UH60_Gunship_Black: `{DDC9BBD7FB29A75C}${P}/UH-60_Gunship_Black.et`,
    UH60_Gunship_Green: `{DB214C53F4A180F5}${P}/UH-60_Gunship_green.et`,
    UH60_Gunship_Grey: `{1C29D0224A9C909E}${P}/UH-60_Gunship_grey.et`,
    UH60_Gunship_CG: `{2ADE3B3C00BA1A78}${P}/UH-60_Gunship_CG.et`,
    UH60_Volcano: `{C982BC9E8111AC63}${P}/UH-60_Gunship_green_Volcano.et`,
    UH60_Cargo_Black: `{C841EDD7FE4329D0}${P}/UH-60_Cargo_black.et`,
    UH60_Cargo_Green: `{CEA91A53F1CB0E79}${P}/UH-60_Cargo_Green.et`,
    UH60_Cargo_Grey: `{498BA3890E44DF6E}${P}/UH-60_Cargo_grey.et`,
    UH60_Cargo_OpenDoor_Black: `{C006979A69EE7D0C}${P}/UH-60_Cargo_No_door_black.et`,
    UH60_Cargo_OpenDoor_Green: `{C6EE601E66665AA5}${P}/UH-60_Cargo_No_door_green.et`,
    UH60_Cargo_OpenDoor_Grey: `{378E21D74E48CD01}${P}/UH-60_Cargo_No_door.et`,
    UH60_Carrier_Black: `{BE1B54B0A337A1EB}${P}/UH-60_Carrier_black.et`,
    UH60_Carrier_Green: `{B8F3A334ACBF8642}${P}/UH-60_Carrier_Green.et`,
    UH60_Carrier_Grey: `{568780C06561B30D}${P}/UH-60_Carrier_grey.et`,
    UH60_Medevac: `{D0920B4168ECE0B2}${P}/UH-60_Cargo_medevac.et`,
    UH60_Skyward: `{66F6FC5F03F3B007}${P}/UH-60_skyward.et`,
  },
  vehicleLabels: {
    UH60_Black: "UH-60 Black",
    UH60_Green: "UH-60 Green",
    UH60_Grey: "UH-60 Grey",
    UH60_CG: "UH-60 CoastGuard",
    UH60_FireHawk: "UH-60 FireHawk",
    UH60_Gunship_Black: "UH-60 Gunship Black",
    UH60_Gunship_Green: "UH-60 Gunship Green",
    UH60_Gunship_Grey: "UH-60 Gunship Grey",
    UH60_Gunship_CG: "UH-60 CoastGuard Mount",
    UH60_Volcano: "UH-60 Volcano",
    UH60_Cargo_Black: "UH-60 Cargo Black",
    UH60_Cargo_Green: "UH-60 Cargo Green",
    UH60_Cargo_Grey: "UH-60 Cargo Grey",
    UH60_Cargo_OpenDoor_Black: "UH-60 Cargo Black Open Door",
    UH60_Cargo_OpenDoor_Green: "UH-60 Cargo Green Open Door",
    UH60_Cargo_OpenDoor_Grey: "UH-60 Cargo Grey Open Door",
    UH60_Carrier_Black: "UH-60 Carrier Black",
    UH60_Carrier_Green: "UH-60 Carrier Green",
    UH60_Carrier_Grey: "UH-60 Carrier Grey",
    UH60_Medevac: "UH-60 Medevac",
    UH60_Skyward: "UH-60 Skyward",
  },
  // Helicopters never patrol (see header) — spawn picker + objectives only.
  patrolVehicleKeys: [],
  transportVehicleKeys: [],
  // Spawn picker Armed/Unarmed chips: everything except Medevac + Skyward.
  armedVehicleKeys: [
    "UH60_Black",
    "UH60_Green",
    "UH60_Grey",
    "UH60_CG",
    "UH60_FireHawk",
    "UH60_Gunship_Black",
    "UH60_Gunship_Green",
    "UH60_Gunship_Grey",
    "UH60_Gunship_CG",
    "UH60_Volcano",
    "UH60_Cargo_Black",
    "UH60_Cargo_Green",
    "UH60_Cargo_Grey",
    "UH60_Cargo_OpenDoor_Black",
    "UH60_Cargo_OpenDoor_Green",
    "UH60_Cargo_OpenDoor_Grey",
    "UH60_Carrier_Black",
    "UH60_Carrier_Green",
    "UH60_Carrier_Grey",
  ],
};
