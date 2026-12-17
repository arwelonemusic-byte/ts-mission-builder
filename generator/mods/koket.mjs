// Koket Camera (6B0A9C5285C74BA3, "Koket Camera"), the Tactical Shift film
// camera, v0.1.12 harvested 2026-12-17 from the published Workshop pak
// (extraction: reference/Koket Camera). The addon's own source lives in the
// Workbench addons dir (its own repo and CLAUDE.md).
//
// EQUIPMENT MOD: no factions, no vehicles. Its pool
// (generator/arsenal-pool-koket.mjs, MOD_ARSENAL_POOLS "koket") = the 13 items
// the mod appends to each of the four vanilla faction item catalogs: the
// photo camera (a Handgun_Base child, so it goes in the sidearm slot), six
// 135 film rolls, the Helios-44M lens, red/yellow/green 49 mm filters, the
// flash and the camera bag (a backpack). Base game only; deps are
// usage-derived (the arsenal or an edited loadout holds one of its items).
export const KOKET = {
  id: "koket",
  label: "Koket Camera",
  workshopUrl: "https://reforger.armaplatform.com/workshop/6B0A9C5285C74BA3",
  dependencies: ["6B0A9C5285C74BA3"],
};
