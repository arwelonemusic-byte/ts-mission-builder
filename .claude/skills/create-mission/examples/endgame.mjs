// Worked example for /create-mission: "Endgame" (Everon north, US Army vs
// Soviet Army) expressed with kit.mjs, WITH the user's review corrections
// applied (2026-09-26): English markers for US players, the BTR QRF moved
// from the harbour (players' side) to the enemy rear, fewer enemy markers,
// no sniper/spotter loadouts, fortifications on the high ground, spawn column
// on the road. Run:
//   node .claude/skills/create-mission/examples/endgame.mjs <outDir> [cover.jpg|png]
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  createMission, DEF, GARRISON, PATROL, VPATROL, FORT, QRF_FOOT, QRF_VEH, STATIC, FOOT, MOUNTED, bearing,
} from "../scripts/kit.mjs";

const [outDir, cover] = process.argv.slice(2);
if (!outDir) throw new Error("usage: node endgame.mjs <outDir> [cover]");
const M = createMission({
  name: "Endgame",
  terrain: "eden",
  playable: { faction: "US", subfaction: "US_Army" },
  enemy: { faction: "USSR", sets: ["USSR_Army", "KLMK"] },
  outDir,
});

const BISHOP = { x: 5400, z: 10528 }; // military site east of Saint-Philippe (command post)
const ROOK = { x: 4840, z: 11560 }; // RPL-5 radar on the airfield infield
const KING = { x: 4930, z: 11888 }; // airfield HQ buildings, north apron

// ---- enemy: big zones for patrols, small tactical zones inside/around them ----
M.zone({
  name: "BISHOP", x: BISHOP.x, z: BISHOP.z, radius: 135,
  modules: [DEF(), GARRISON(5), PATROL(3, ["small", "medium"]), FORT(1),
    // reserves come down from Les Creux (north) and the east coast — the enemy's side
    QRF_FOOT(2, [{ x: 5270, z: 11380 }, { x: 5610, z: 10840 }])],
  elements: [STATIC(5352, 10522, "USSR/soviet-army/machine-gunner"), STATIC(5448, 10462, "USSR/soviet-army/rifleman")],
});
M.zone({ name: "CP_ETOUPE", x: 5215, z: 10330, radius: 80, modules: [FORT(1), PATROL(1, ["small"])] });
M.zone({ name: "GALLOWS", x: 4970, z: 10440, radius: 100, modules: [PATROL(1, ["small"])] });
M.zone({ name: "TOWN", x: 4470, z: 10770, radius: 270, modules: [GARRISON(8), PATROL(2, ["small", "medium"]), VPATROL(1, ["UAZ469_PKM"])] });
M.zone({ name: "INDUSTRIAL", x: 5020, z: 10900, radius: 160, modules: [GARRISON(3), PATROL(2, ["small", "medium"]), FORT(1)] });
M.zone({ name: "LES_CREUX", x: 5220, z: 11410, radius: 120, modules: [GARRISON(3), PATROL(1, ["medium"])] });
M.zone({
  name: "ROOK", x: 4860, z: 11580, radius: 170, // centre 28 m off the radar: the defense group must not spawn inside it
  modules: [DEF(), PATROL(1, ["medium"]), VPATROL(1, ["BRDM2"]),
    // BTR-70 from the airfield's north end — enemy rear, NOT the harbour the players may have passed
    QRF_VEH(1, ["BTR70"], [{ x: 4878, z: 12241 }])],
  elements: [
    STATIC(4863, 11571, "USSR/soviet-army/machine-gunner"),
    STATIC(4832, 11534, "USSR/soviet-army/rifleman"),
    FOOT(4880, 11470, "USSR/USSR_Army/FireGroup", [{ x: 4800, z: 11440 }, { x: 4795, z: 11700 }, { x: 4930, z: 11690 }]),
  ],
});
M.zone({
  name: "KING", x: 4945, z: 11905, radius: 150,
  modules: [DEF(), GARRISON(5), PATROL(2, ["small", "medium"]), FORT(1), QRF_FOOT(1, [{ x: 4420, z: 12060 }])],
  elements: [STATIC(4903, 11872, "USSR/soviet-army/automatic-rifleman"), STATIC(4955, 11852, "USSR/soviet-army/rifleman")],
});
M.zone({ name: "HARBOUR", x: 4400, z: 11200, radius: 140, modules: [GARRISON(3), PATROL(1, ["small"])] });
M.zone({
  name: "ROAD", x: 4980, z: 11000, radius: 320, modules: [],
  elements: [MOUNTED(4993, 10950, "UAZ469_PKM", "USSR/USSR_Army/FireGroup", [{ x: 4958, z: 11290 }, { x: 4972, z: 10720 }])],
});

// ---- objectives (codenames follow the marker language: English for US players) ----
M.objective({ type: "clear", ...BISHOP, radius: 110, title: "BISHOP: захватить КП", desc: "Зачистите командный пункт противника на военном объекте восточнее Сен-Филиппа. Пока КП у противника, его миномёты работают по нашим подразделениям." });
M.objective({ type: "destroy", ...ROOK, target: "RPL-5 Approach Radar", title: "ROOK: уничтожить РЛС", desc: "Уничтожьте посадочный радиолокатор РПЛ-5 на лётном поле. Стрелковое оружие его не возьмёт — нужны заряды M112 или гранатомёты." });
M.objective({ type: "hvt", ...KING, title: "KING: ликвидировать коменданта", desc: "Ликвидируйте коменданта аэродрома полковника Воронова в штабе у северной стоянки аэродрома." });

// ---- fortifications: where would the enemy dig in? high ground over the approach ----
// Gallow's Hill (hm.mjs peaks: 4970,10440, +14 m) watches the southern approach; the
// landfill mound (5310,10890, +17 m) overlooks the BISHOP → airfield route.
// Lesson from rendering this example: the hilltop's south face is forest, so a nest on
// the summit facing south has no field of fire — sit it on the open NW shoulder
// (sat render) covering the road junction the players must cross, and confirm with
// `hm.mjs los` to the approach.
M.prop("MG Nest (Soviet)", 4948, 10452, bearing({ x: 4948, z: 10452 }, { x: 4990, z: 10660 }), { defense: true, sizes: ["small"] });
M.prop("Sandbag Position 1 (Soviet)", 5310, 10885, bearing({ x: 5310, z: 10885 }, BISHOP), { defense: true, sizes: ["small"] });
M.prop("Sandbag Position 2 (Soviet)", 4838, 11530, 180);
M.prop("MG Nest (Soviet)", 4871, 11576, 150);
M.prop("Living Area, small (Soviet)", 4884, 11622, 270);
M.prop("Headquarters (Soviet)", 4878, 11886, 90);
M.prop("Helipad (Soviet)", 4882, 12025, 0);
M.prop("Mi-8MT wreck", 4852, 11800, 35);
M.prop("Supply Cache (Soviet)", 4884, 11938, 90);
M.prop("Antenna (Soviet)", 5372, 10478, 0);

// ---- markers: recon found the big stuff, not every patrol (English: US players) ----
M.markerIcon(BISHOP.x, BISHOP.z + 95, "objective-marker", "OPFOR", "BISHOP");
M.markerIcon(ROOK.x - 70, ROOK.z, "objective-marker", "OPFOR", "ROOK");
M.markerIcon(4945, 12035, "objective-marker", "OPFOR", "KING");
M.markerMil(4470, 10820, "opfor", "infantry", "Garrison");
M.markerMil(4935, 11470, "opfor", "motorized", "BRDM-2");
M.markerMil(5215, 10330, "opfor", "infantry", "Checkpoint");
M.markerMil(5500, 10620, "opfor", "mortar", "?");
M.markerIcon(5345, 9760, "direction-of-attack", "BLUFOR", "", 272); // sprite points east at 0
M.markerIcon(5160, 10985, "direction-of-attack", "BLUFOR", "", 241);

// ---- sectors ----
M.sector("ao", 4950, 11200, 1500, 1900);
M.sector("objective", 5400, 10530, 250, 160);
M.sector("objective", 4850, 11565, 120, 120);
M.sector("objective", 4940, 11920, 130, 200);

// ---- spawn: a column on the Tyrone road facing BISHOP, a crate by every vehicle ----
const types = ["M1025_armed_M2HB", "M1025_armed_M2HB", "M923A1_transport_covered", "M923A1_transport_covered", "M998_covered"];
const lens = types.map((t) => (/M923A1/.test(t) ? 10 : 6)).join(",");
const col = JSON.parse(execFileSync("python", [new URL("../scripts/road.py", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), "eden", "column", "5282", "9345", String(BISHOP.x), String(BISHOP.z), lens, "--spawn-after", "1"], { encoding: "utf8" }));
M.spawnColumn(col, types);
M.markerMil(5310, 9320, "blufor", "infantry", "1st Platoon");

// ---- players ----
M.players({
  groups: [{ name: "1'1", size: 9 }, { name: "1'2", size: 9 }, { name: "1'3", size: 9 }, { name: "1'6", size: 4 }],
  loadouts: ["Rifleman", "Automatic Rifleman", "Grenadier", "Machine Gunner", "Assistant Machine Gunner", "Light Anti-tank", "Medic", "Engineer", "Sapper", "FTL", "SL", "PL", "RTO"],
  arty: { he: 24, smoke: 12, illum: 0 },
});
M.aiArty({ rounds: 40, strikeChance: 50, cooldownMin: 8, stopTrigger: { x: 5405, z: 10488, radius: 50 } });

M.briefing({
  situation: [
    "Август 1989 года, остров Эверон. Советский десант удерживает северную часть острова. Аэродром Сен-Филиппа превращён в воздушный мост: транспортные самолёты и вертолёты садятся по командам посадочного радиолокатора и доставляют противнику подкрепления и боеприпасы.",
    "",
    "Наши части остановили продвижение противника у Тайрона. Пока противник не накопил силы для нового удара на юг, командование решило закрыть аэродром.",
    "",
    "Взвод выдвигается колонной от Тайрона на север. С КП противник корректирует огонь миномётной батареи — пока КП в его руках, ожидайте обстрела на всём пути наступления.",
  ],
  objectives: [
    "1. BISHOP — захватить и зачистить командный пункт на военном объекте восточнее Сен-Филиппа. Захват КП лишит миномёты противника корректировки.",
    "2. ROOK — уничтожить посадочную РЛС РПЛ-5 на лётном поле, южнее терминала. Нужны заряды M112 или гранатомёты.",
    "3. KING — ликвидировать коменданта аэродрома полковника Воронова в штабе у северной стоянки.",
    "",
    "Порядок выполнения задач — на усмотрение командира взвода.",
  ],
  threats: [
    "Мотострелки ВС СССР, до роты, усиленные разведчиками в КЛМК. Разведка вскрыла не все позиции противника.",
    "",
    "- BISHOP: гарнизон в зданиях, пулемётчики, дозоры в лесу. Блокпост на дороге от Этупа. При атаке ожидается подход пехоты с севера и с восточного побережья.",
    "- Аэродром: охранение РЛС, патрули на лётном поле, БРДМ-2 на дорогах. Штаб занят гарнизоном. Возможен подход БТР-70 с десантом с северной оконечности полуострова.",
    "- Сен-Филипп: гарнизон в застройке, УАЗ с пулемётом на улицах. Город не является целью — не ввязывайтесь в уличные бои.",
    "- Миномётная батарея противника (позиция не установлена) бьёт по обнаруженным целям, пока не взят BISHOP.",
  ],
  extra: [
    { title: "Союзные силы", text: ["1'1, 1'2, 1'3 — стрелковые отделения.", "1'6 — управление взвода.", "", "Рота «Браво» удерживает рубеж Мо — Тайрон южнее района операции."] },
    { title: "Поддержка", text: ["Транспорт: 2× M1025 с M2HB, 2× M923A1, 1× M998.", "Миномёт роты: 24 ОФ и 12 дымовых выстрелов."] },
    { title: "Замечания", text: ["- Для РЛС берите сапёров и гранатомётчиков: заряды M112 есть в ящиках.", "- Комендант, скорее всего, укроется в одном из зданий у штаба."] },
  ],
});

if (cover) await M.cover(cover);
M.report();
M.save();
