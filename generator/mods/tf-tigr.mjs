// Tactical Flava — GAZ TIGR (DEADC0DE00000003, "Tactical Flava - GAZ TIGR"),
// v1.6.5 harvested 2026-12-17 by KERNOV. Full provenance + the Tactical Flava
// Core side effects: input/tactical-flava-harvest.md.
//
// Side-agnostic VEHICLE MOD (Dax/WCS pattern). Gproj deps = base game +
// "Tactical Flava - Core" DEADC0DE00000000 (279 MB: every TF catalog, the
// scripts, the vanilla overrides) — Core resolves transitively, so the registry
// lists the TIGR GUID only. Never list the "Tactical Flava" bundle
// 5D550926D43F1409: it pulls all nine modules (~3 GB).
//
// Harvest source = Core's Configs/EntityCatalog/TF_RF/Vehicles_EntityCatalog_
// TF_RF.conf (TF catalogs live in Core, not in the module). 28 TIGR entries;
// every GUID matches the TIGR module's resourceDatabase.rdb. ONE entry is left
// out: GAZ_TIGR_v2_Unarmed_Recon_1L271.et carries the 1L271 radar kit from the
// Turrets module in its inventory — an undeclared cross-module dependency.
//
// Livery rule: every catalog entry is its own key (Camo = the suffix-less
// prefabs, Green, Tan). Labels = the author's string-table names
// ("GAZ ASN-233115 - Green (KORD)") reordered to "GAZ Tigr ASN-233115 KORD
// (Green)" so the spawn-picker search finds "tigr"; AMN-233114 = unarmed,
// ASN-233115 = weapon-station hull.
//
// Armament (chain-walked, enabled weapon slots only):
//  - every TIGR: driver auto-connects (AutoConnectToTurret "TigrTurretDriver")
//    to TIGR_Tycha_DriverTurret.et = the Tucha smoke-grenade launcher; its
//    inherited M260 rocket-pod slot (UH-1H carrier parent) is Enabled 0.
//    Smoke only -> the unarmed hull counts as UNARMED.
//  - PKP / PKP 1P29: PKP_Pintle_TIGR(_1p29) pintle. KORD / KORD SPP: KORD_Tigr(_SPP)
//    on the 6U16 shielded turret. AGS-17 / AGS-17 PAG-17: AGS17_Pintle_TIGR(_PAG17).
//    Arbalet-DM: remote weapon station with MG_PKMT_Arbalet-DM or
//    HMG_KORD_Arbalet-DM (+ an RWS smoke launcher).
// Seats: driver, co-driver, 4 rear passengers (+ gunner on the armed hulls).
// Hull AABB 2.92 x 5.95 m -> vehicleSizeClass "light" (4 x 6 m slot).
// Default occupants = vanilla Character_USSR_Rifleman / _GL (irrelevant for
// patrols: lib.mjs always emits the faction's m_aCrewPrefabPool).
// Thumbnails = the module's own EditorPreviews (15 renders; the sight variants
// share their base fit's image), copied per prefab basename.
const P = "Prefabs/Vehicles/Wheeled/TIGR";
export const TF_TIGR = {
  id: "tftigr",
  label: "Tactical Flava – GAZ TIGR",
  workshopUrl: "https://reforger.armaplatform.com/workshop/DEADC0DE00000003",
  dependencies: ["DEADC0DE00000003"],
  vehicles: {
    TF_TIGR_Unarmed_Camo: `{2C9B4D8196812513}${P}/Unarmed/GAZ_TIGR_v2_Unarmed.et`,
    TF_TIGR_Unarmed_Green: `{6F4D5B56F4905A62}${P}/Unarmed/GAZ_TIGR_v2_Unarmed_Green.et`,
    TF_TIGR_Unarmed_Tan: `{BF28FEE927BA80F7}${P}/Unarmed/GAZ_TIGR_v2_Unarmed_Tan.et`,
    TF_TIGR_PKP_Camo: `{7BC76F92B882889D}${P}/PKP/GAZ_TIGR_v2_PKM.et`,
    TF_TIGR_PKP_Green: `{6B7CD408BDFB94F5}${P}/PKP/GAZ_TIGR_v2_PKM_Green.et`,
    TF_TIGR_PKP_Tan: `{8D50E85934A28531}${P}/PKP/GAZ_TIGR_v2_PKM_Tan.et`,
    TF_TIGR_PKP_1P29_Camo: `{7ACFD8FA081996F6}${P}/PKP/GAZ_TIGR_v2_PKM_1P29.et`,
    TF_TIGR_PKP_1P29_Green: `{8E7F7A0368CE8805}${P}/PKP/GAZ_TIGR_v2_PKM_Green_1P29.et`,
    TF_TIGR_PKP_1P29_Tan: `{1821011D25A8AB63}${P}/PKP/GAZ_TIGR_v2_PKM_Tan_1P29.et`,
    TF_TIGR_KORD_Camo: `{AC12E5669B411D57}${P}/KORD/GAZ_TIGR_v2_KORD.et`,
    TF_TIGR_KORD_Green: `{7A16FB788DAD3992}${P}/KORD/GAZ_TIGR_v2_KORD_Green.et`,
    TF_TIGR_KORD_Tan: `{7B73B9445F145E6E}${P}/KORD/GAZ_TIGR_v2_KORD_Tan.et`,
    TF_TIGR_KORD_SPP_Camo: `{CD4737303AA14C6D}${P}/KORD/GAZ_TIGR_v2_KORD_SPP.et`,
    TF_TIGR_KORD_SPP_Green: `{7B4BBFD80FB91FF0}${P}/KORD/GAZ_TIGR_v2_KORD_SPP_Green.et`,
    TF_TIGR_KORD_SPP_Tan: `{EB1805C9B001DE8D}${P}/KORD/GAZ_TIGR_v2_KORD_SPP_Tan.et`,
    TF_TIGR_AGS17_Camo: `{1C41EF46A9A977D0}${P}/AGS/GAZ_TIGR_v2_AGS17.et`,
    TF_TIGR_AGS17_Green: `{199E549208D9782B}${P}/AGS/GAZ_TIGR_v2_AGS17_Green.et`,
    TF_TIGR_AGS17_Tan: `{19A9036206E23B23}${P}/AGS/GAZ_TIGR_v2_AGS17_Tan.et`,
    TF_TIGR_AGS17_PAG17_Camo: `{CEFC2B5C4334CADB}${P}/AGS/GAZ_TIGR_v2_AGS17_PAG17.et`,
    TF_TIGR_AGS17_PAG17_Green: `{B164A969D567542B}${P}/AGS/GAZ_TIGR_v2_AGS17_PAG17_Green.et`,
    TF_TIGR_AGS17_PAG17_Tan: `{34FC742220830895}${P}/AGS/GAZ_TIGR_v2_AGS17_PAG17_Tan.et`,
    TF_TIGR_Arbalet_PKMT_Camo: `{70BF53CF0F4D103F}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_PKM.et`,
    TF_TIGR_Arbalet_PKMT_Green: `{D21F4B92BB8228FC}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_PKM_Green.et`,
    TF_TIGR_Arbalet_PKMT_Tan: `{2BE4FD37FE3DE6E0}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_PKM_Tan.et`,
    TF_TIGR_Arbalet_KORD_Camo: `{7A21F47E09038E58}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_KORD.et`,
    TF_TIGR_Arbalet_KORD_Green: `{95A220DF8D6E2543}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_KORD_Green.et`,
    TF_TIGR_Arbalet_KORD_Tan: `{52687903BAAEC248}${P}/ArbaletDM/GAZ_TIGR_v2_Arbalet_KORD_Tan.et`,
  },
  vehicleLabels: {
    TF_TIGR_Unarmed_Camo: "GAZ Tigr AMN-233114 (Camo)",
    TF_TIGR_Unarmed_Green: "GAZ Tigr AMN-233114 (Green)",
    TF_TIGR_Unarmed_Tan: "GAZ Tigr AMN-233114 (Tan)",
    TF_TIGR_PKP_Camo: "GAZ Tigr ASN-233115 PKP (Camo)",
    TF_TIGR_PKP_Green: "GAZ Tigr ASN-233115 PKP (Green)",
    TF_TIGR_PKP_Tan: "GAZ Tigr ASN-233115 PKP (Tan)",
    TF_TIGR_PKP_1P29_Camo: "GAZ Tigr ASN-233115 PKP 1P29 (Camo)",
    TF_TIGR_PKP_1P29_Green: "GAZ Tigr ASN-233115 PKP 1P29 (Green)",
    TF_TIGR_PKP_1P29_Tan: "GAZ Tigr ASN-233115 PKP 1P29 (Tan)",
    TF_TIGR_KORD_Camo: "GAZ Tigr ASN-233115 KORD (Camo)",
    TF_TIGR_KORD_Green: "GAZ Tigr ASN-233115 KORD (Green)",
    TF_TIGR_KORD_Tan: "GAZ Tigr ASN-233115 KORD (Tan)",
    TF_TIGR_KORD_SPP_Camo: "GAZ Tigr ASN-233115 KORD SPP (Camo)",
    TF_TIGR_KORD_SPP_Green: "GAZ Tigr ASN-233115 KORD SPP (Green)",
    TF_TIGR_KORD_SPP_Tan: "GAZ Tigr ASN-233115 KORD SPP (Tan)",
    TF_TIGR_AGS17_Camo: "GAZ Tigr ASN-233115 AGS-17 (Camo)",
    TF_TIGR_AGS17_Green: "GAZ Tigr ASN-233115 AGS-17 (Green)",
    TF_TIGR_AGS17_Tan: "GAZ Tigr ASN-233115 AGS-17 (Tan)",
    TF_TIGR_AGS17_PAG17_Camo: "GAZ Tigr ASN-233115 AGS-17 PAG-17 (Camo)",
    TF_TIGR_AGS17_PAG17_Green: "GAZ Tigr ASN-233115 AGS-17 PAG-17 (Green)",
    TF_TIGR_AGS17_PAG17_Tan: "GAZ Tigr ASN-233115 AGS-17 PAG-17 (Tan)",
    TF_TIGR_Arbalet_PKMT_Camo: "GAZ Tigr ASN-233115 Arbalet-DM PKMT (Camo)",
    TF_TIGR_Arbalet_PKMT_Green: "GAZ Tigr ASN-233115 Arbalet-DM PKMT (Green)",
    TF_TIGR_Arbalet_PKMT_Tan: "GAZ Tigr ASN-233115 Arbalet-DM PKMT (Tan)",
    TF_TIGR_Arbalet_KORD_Camo: "GAZ Tigr ASN-233115 Arbalet-DM KORD (Camo)",
    TF_TIGR_Arbalet_KORD_Green: "GAZ Tigr ASN-233115 Arbalet-DM KORD (Green)",
    TF_TIGR_Arbalet_KORD_Tan: "GAZ Tigr ASN-233115 Arbalet-DM KORD (Tan)",
  },
  // Zone multiselects: one representative (Camo) key per distinct weapon fit;
  // the sight variants (1P29 / SPP / PAG-17) and the Green/Tan liveries stay
  // spawn-picker only to keep the lists short.
  patrolVehicleKeys: [
    "TF_TIGR_PKP_Camo",
    "TF_TIGR_KORD_Camo",
    "TF_TIGR_AGS17_Camo",
    "TF_TIGR_Arbalet_PKMT_Camo",
    "TF_TIGR_Arbalet_KORD_Camo",
  ],
  transportVehicleKeys: ["TF_TIGR_Unarmed_Camo"],
  // Spawn picker Armed/Unarmed chips: everything except the three unarmed hulls.
  armedVehicleKeys: [
    "TF_TIGR_PKP_Camo",
    "TF_TIGR_PKP_Green",
    "TF_TIGR_PKP_Tan",
    "TF_TIGR_PKP_1P29_Camo",
    "TF_TIGR_PKP_1P29_Green",
    "TF_TIGR_PKP_1P29_Tan",
    "TF_TIGR_KORD_Camo",
    "TF_TIGR_KORD_Green",
    "TF_TIGR_KORD_Tan",
    "TF_TIGR_KORD_SPP_Camo",
    "TF_TIGR_KORD_SPP_Green",
    "TF_TIGR_KORD_SPP_Tan",
    "TF_TIGR_AGS17_Camo",
    "TF_TIGR_AGS17_Green",
    "TF_TIGR_AGS17_Tan",
    "TF_TIGR_AGS17_PAG17_Camo",
    "TF_TIGR_AGS17_PAG17_Green",
    "TF_TIGR_AGS17_PAG17_Tan",
    "TF_TIGR_Arbalet_PKMT_Camo",
    "TF_TIGR_Arbalet_PKMT_Green",
    "TF_TIGR_Arbalet_PKMT_Tan",
    "TF_TIGR_Arbalet_KORD_Camo",
    "TF_TIGR_Arbalet_KORD_Green",
    "TF_TIGR_Arbalet_KORD_Tan",
  ],
};
