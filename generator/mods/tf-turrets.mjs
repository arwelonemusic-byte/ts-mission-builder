// Tactical Flava — Turrets (DEADC0DE00000007, "Tactical Flava - Turrets"),
// v1.6.3 harvested 2026-12-17 by KERNOV. Full provenance + the Tactical Flava
// Core side effects: input/tactical-flava-harvest.md.
//
// FIRST EQUIPMENT MOD: no factions, no vehicles — it only adds an Arsenal
// Builder pool (generator/arsenal-pool-tf-turrets.mjs, MOD_ARSENAL_POOLS
// "tfturrets"): the PORTABLE parts of the mod's crew-served weapons, which
// players carry from the crate, stow in vehicles and assemble in the field
// (vanilla DeployableParts mechanism — SCR_MultiPartDeployableItemComponent on
// DeployablePart_Main_Base, same as the vanilla M2 / NSV / mortar parts):
//  - AGS-17 = Part_6G10_Tripod + Part_6G10_Gun (+ PAG-17 sight for the sighted
//    variant), fed by the 29-round VOG-17M box
//  - KORD   = Part_NSV_Tripod_TF + Part_KORD (+ the vanilla SPP sight for the
//    SPP variant), fed by the 50-round box (the 150-round box feeds the
//    TIGR's Arbalet-DM station)
//  - 9K135 Kornet = Part_1_9K135_Tripod + a launch container (9M133 HEAT or
//    9M133F thermobaric — the container IS the round) + optional 1PN79-1 sight
//  - BGM-71 TOW   = tripod + launch tube + sight + battery box (LBB) +
//    guidance unit (FCS) + the TOW-2A RF missile tube (ammo)
// The AGS-17 / KORD boxes, the PAG-17 and the TOW missile ship in TF Core,
// which the Turrets addon pulls in, so the registry still lists the Turrets
// GUID only. Deps are usage-derived: lib.mjs adds it when the mission's
// arsenal holds one of the pool items.
export const TF_TURRETS = {
  id: "tfturrets",
  label: "Tactical Flava – Turrets",
  workshopUrl: "https://reforger.armaplatform.com/workshop/DEADC0DE00000007",
  dependencies: ["DEADC0DE00000007"],
};
