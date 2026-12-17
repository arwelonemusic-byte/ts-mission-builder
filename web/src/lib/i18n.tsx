"use client";

// UI localization (EN → RU). Source of truth: input/localization.md (user-
// approved table). EN strings ARE the keys — components stay readable and any
// string missing from the table just renders in English. Data-driven names
// (loadouts, vehicles, enemy group sets, terrains) are intentionally not
// translated — they come from generator/catalogue.mjs.

import { createContext, useContext, useMemo } from "react";

export type Lang = "en" | "ru";

export const LANG_STORAGE_KEY = "ts-mission-builder-lang";

export function loadLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_STORAGE_KEY);
    if (v === "ru" || v === "en") return v;
  } catch {
    // storage unavailable — fall through to the system language
  }
  // First visit: follow the browser/system language (an explicit toggle
  // choice is persisted and takes precedence on later visits).
  const sys = [...(navigator.languages ?? []), navigator.language ?? ""];
  if (sys.some((l) => l?.toLowerCase().startsWith("ru"))) return "ru";
  return "en";
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // storage unavailable — language just won't persist
  }
}

const RU: Record<string, string> = {
  // App chrome
  "Mission Builder": "Конструктор миссий",
  Generate: "Создать",
  "Generating…": "Создание…",
  "More options": "Ещё",

  // Tabs
  Mission: "Миссия",
  Players: "Игроки",
  Enemy: "Противник",
  Spawn: "Спавн",
  Zones: "Зоны",
  Markers: "Маркеры",
  Brief: "Брифинг",

  // Panel titles
  "Mission setup": "Настройка миссии",
  "Players & loadouts": "Игроки и снаряжение",
  "Enemy forces": "Силы противника",
  // "Spawn" panel title shares the tab entry above
  "AI Zones": "Ботозоны",
  Briefing: "Брифинг",

  // Mission tab
  Name: "Название",
  Author: "Автор",
  Terrain: "Карта",
  "Select terrain": "Выберите карту",
  "Search terrains…": "Поиск карт…",
  "No terrains match.": "Карты не найдены.",
  // Terrain picker chips: vanilla maps vs Workshop maps
  Official: "Официальные",
  Workshop: "Мастерская",
  "Changing terrain clears placements.": "Смена карты удаляет всё размещённое.",
  Thumbnail: "Обложка",
  "Loading preview…": "Загрузка превью…",
  "Upload image": "Загрузить изображение",
  // Short forms — the two buttons sit side by side and wrap at full length
  "Replace image": "Заменить",
  "Remove image": "Удалить",
  "Your image sits under the frame; the mission name is drawn on top. 1920×1200 fits exactly.":
    "Изображение размещается под рамкой, название миссии наносится сверху. Точный размер — 1920×1200.",
  "Reset mission": "Сбросить миссию",
  "Reset the whole mission?": "Сбросить всю миссию?",
  "Mission file": "Файл миссии",
  "Save to file": "Сохранить в файл",
  "Load from file": "Загрузить из файла",
  "Works in any browser — back up a mission or hand it to someone else.":
    "Работает в любом браузере — сделайте резервную копию или передайте миссию другому.",
  "Replace the current mission with this file?": "Заменить текущую миссию этим файлом?",
  "Important!": "Важно!",
  "Make sure you have these addons and their dependencies installed and updated:":
    "Убедитесь, что эти аддоны и их зависимости установлены и обновлены:",
  "Faction mods": "Моды фракций",
  "Vehicle mods": "Моды техники",
  "Equipment mods": "Моды снаряжения",

  // Players tab
  "Player Faction": "Фракция игроков",
  "Player Subfaction": "Подфракция игроков",
  Squads: "Отряды",
  "Squad name": "Название отряда",
  "Add squad": "Добавить отряд",
  "Remove squad": "Удалить отряд",
  "Duplicate squad": "Дублировать отряд",
  "Expand squad": "Развернуть отряд",
  "Collapse squad": "Свернуть отряд",
  "{n} seats": "Мест: {n}",
  "Add slot": "Добавить слот",
  "Remove slot": "Удалить слот",
  "Slot title": "Название слота",
  "Pick a loadout": "Выберите снаряжение",
  // Kit view (read-only loadout contents)
  "View or edit kit contents": "Состав снаряжения: просмотр и правка",
  "View or edit kit contents (edited)": "Состав снаряжения: просмотр и правка (изменено)",
  "Edited": "Изменено",
  "Reset to default": "Сбросить",
  "Remove one": "Убрать один",
  "Add item": "Добавить предмет",
  "Comes with the gear": "Идёт вместе со снаряжением",
  "Pre-game lobby": "Лобби перед стартом",
  "Players pick seats, talk and kit out on the deploy screen until an admin starts the mission.": "Игроки выбирают слоты, общаются и собирают снаряжение на экране развёртывания, пока администратор не запустит миссию.",
  "Auto-start after (minutes)": "Автостарт через (минуты)",
  "0 = only an admin starts the mission.": "0 — миссию запускает только администратор.",
  "Take everything out": "Вынуть всё",
  "Nothing": "Ничего",
  "Current": "Сейчас",
  "As worn by {kit}": "Как у: {kit}",
  "As carried by {kit}": "Как у: {kit}",
  "From the arsenal": "Из арсенала",
  "Loadouts": "Снаряжение",
  "Add a squad on the Players tab first": "Сначала добавьте отряд на вкладке «Игроки»",
  "Inventory": "Инвентарь",
  "Add to": "Добавить в",
  "Add one more": "Добавить ещё один",
  "Only what fits the selected container": "Только то, что помещается в выбранное",
  "Drag it onto the loadout": "Перетащите на снаряжение",
  "won't fit here": "сюда не помещается",
  "not for this slot": "не для этого слота",
  "Show all items": "Показать все предметы",
  "Remove from the slot": "Убрать из слота",
  "Binoculars": "Бинокль",
  "Watch": "Часы",
  "This loadout can only be viewed.": "Это снаряжение доступно только для просмотра.",
  "Showing {n} of {m}. Search to narrow the list.": "Показано {n} из {m}. Уточните поиск.",
  "No loadouts yet. Add a squad on the Players tab, then edit what its seats carry here.": "Снаряжения пока нет. Добавьте отряд на вкладке «Игроки», затем настройте здесь, что несут его слоты.",
  "Open Players": "Открыть «Игроки»",
  "Edit loadout": "Изменить снаряжение",
  "Edit loadout (edited)": "Изменить снаряжение (изменено)",
  "Only the weapon changes. Magazines and rounds in the pouches stay as they are.": "Меняется только оружие. Магазины и боеприпасы в подсумках остаются прежними.",
  "Primary weapon": "Основное оружие",
  "Secondary weapon": "Второе оружие",
  "Modified": "Изменено",
  "Base game": "Базовая игра",
  "All mods": "Все моды",
  "All item types": "Все типы предметов",
  "Mod": "Мод",
  "Item type": "Тип предмета",
  "Deselect": "Снять выбор",
  "Drag items onto the loadout, or select a card to add them with a click.": "Перетаскивайте предметы на снаряжение или выберите карточку, чтобы добавлять их щелчком.",
  "Sidearm": "Пистолет",
  "Weapon": "Оружие",
  "What it held stays when it still fits. Otherwise the new piece comes packed as its owner carries it.": "Содержимое сохраняется, если помещается. Иначе вещь приходит собранной так, как её носит владелец.",
  "Nothing else fits here.": "Сюда больше ничего не помещается.",
  "No matching items": "Ничего не найдено",
  "These contents no longer fit — remove something.": "Содержимое больше не помещается — уберите что-нибудь.",
  "Changes apply to every seat with this loadout ({n}).": "Изменения применяются ко всем слотам с этим снаряжением ({n}).",
  "Total weight": "Общий вес",
  "{n} carried items": "предметов с собой: {n}",
  "No kit data for this loadout yet.": "Для этого снаряжения пока нет данных.",
  "Worn": "Надето",
  "Carried": "С собой",
  "Headgear": "Головной убор",
  "Jacket": "Куртка",
  "Body armor": "Бронежилет",
  "Trousers": "Брюки",
  "Boots": "Обувь",
  "Backpack": "Рюкзак",
  "Vest": "Разгрузка",
  "Gloves": "Перчатки",
  "In its own slot": "В отдельном креплении",
  kg: "кг",
  "cm³": "см³",
  "Loading…": "Загрузка…",
  None: "Нет",
  "Volume used": "Занятый объём",
  "Volume used / capacity, cm³": "Занято / вместимость, см³",
  "As the game spawns this loadout. Read from the engine on {date}.": "Так игра выдаёт это снаряжение. Снято с движка {date}.",
  "Nearest match — check the loadout": "Ближайший вариант — проверьте снаряжение",
  "Drag to reorder": "Перетащите, чтобы изменить порядок",
  "New squad": "Новый отряд",
  "Start fresh": "С нуля",
  "One leader seat, build the rest yourself": "Одно место командира, остальное соберите сами",
  "Opfor presets": "Шаблоны Opfor",
  "Blufor presets": "Шаблоны Blufor",
  "{n} slots": "Слотов: {n}",
  "Add at least one squad (Players tab).": "Добавьте хотя бы один отряд (вкладка Игроки).",
  "Pick a loadout for every slot (Players tab).": "Выберите снаряжение для каждого слота (вкладка Игроки).",
  All: "Все",
  Reset: "Сброс",
  "Artillery Support": "Артиллерийская поддержка",
  "HE shells": "Осколочно-фугасные",
  "Smoke shells": "Дымовые",
  "Illumination shells": "Осветительные",

  // Enemy tab
  "Enemy Faction": "Фракция противника",
  " (playable)": " (игроки)",
  " (incompatible with playable ": " (несовместимо с фракцией игроков ",
  "Enemy troops (mix any)": "Войска противника (можно несколько)",
  "Enemy Artillery Support": "Артиллерия противника",
  "Enemy AI calls in mortar strikes on players spotted by its troops.":
    "ИИ противника вызывает миномётные удары по игрокам, замеченным его войсками.",
  "Rounds available": "Боезапас (снарядов)",
  "Strike chance": "Вероятность удара",
  "Cooldown (minutes)": "Перерыв между ударами (мин)",
  "Stop Artillery Trigger": "Триггер остановки артиллерии",
  "Players entering the trigger stop the enemy artillery for the rest of the mission. Without one it fires until it runs out of rounds.":
    "Когда игроки входят в триггер, артиллерия противника прекращает огонь до конца миссии. Без триггера она стреляет, пока не кончатся снаряды.",
  "Add Stop Artillery Trigger": "Добавить триггер остановки",
  "Remove trigger": "Удалить триггер",
  "the stop-artillery trigger": "триггер остановки артиллерии",

  // Spawn tab
  "Place spawn (click map)": "Разместить спавн (клик по карте)",
  "Remove spawn": "Удалить спавн",
  "Delete all spawn elements? You'll need to build the spawn from scratch.":
    "Удалить все элементы спавна? Базу придётся построить заново.",
  "Click the map… (cancel)": "Кликните по карте… (отмена)",
  "No spawn point yet": "Точка спавна не размещена",
  "Hit the button above, then click anywhere on the map to drop the spawn point and an arsenal crate. Add vehicles, crates, spawn points and a FARP from this panel — each is placed with its own map click.":
    "Нажмите кнопку выше и кликните в любом месте карты — там появятся точка спавна и ящик снаряжения. Технику, ящики, точки спавна и FARP добавляйте из этой панели — каждый элемент размещается отдельным кликом по карте.",
  Rotation: "Поворот",
  "Drag elements on the map to move them; select one to rotate it.":
    "Перетаскивайте элементы базы на карте; выберите элемент, чтобы повернуть его.",
  "FARP composition": "FARP",
  "Add FARP (click map)": "Добавить FARP (клик по карте)",
  "Delete FARP": "Удалить FARP",
  "a spawn point": "точку спавна",
  "an arsenal crate": "ящик снаряжения",
  "the vehicle": "технику",
  "the FARP": "FARP",
  Vehicles: "Техника",
  "Add vehicle": "Добавить технику",
  "Duplicate vehicle": "Дублировать технику",
  "No vehicle catalogue for this faction yet.": "Для этой фракции пока нет каталога техники.",
  "Remove vehicle": "Убрать технику",
  "Arsenal crate": "Ящик снаряжения",
  "Spawn points": "Точки спавна",
  "Add spawn point": "Добавить точку спавна",
  "Remove spawn point": "Убрать точку спавна",
  "Untick squads that must not deploy at a point.":
    "Снимите галочки с отрядов, которым запрещён спавн в точке.",
  "Only spawn point — all squads deploy here.":
    "Единственная точка спавна — здесь спавнятся все отряды.",
  "This squad's last spawn point.": "Последняя точка спавна этого отряда.",
  "Arsenal crates": "Ящики снаряжения",
  "Add crate": "Добавить ящик",
  "Remove crate": "Убрать ящик",
  "Spawn point": "Точка спавна",

  // Arsenal Builder modal (item names come from the harvested nameRu, not
  // this table; the category labels ARE chrome — closed set from the pool)
  "Arsenal Builder": "Редактор арсенала",
  "Arsenal contents": "Содержимое арсенала",
  "· {n} items": "· предметов: {n}",
  "Search items…": "Поиск предметов…",
  "All factions": "Все фракции",
  "All categories": "Все категории",
  "All types": "Все типы",
  "Clear filters": "Сбросить фильтры",
  "Select all": "Выбрать все",
  "Remove item": "Убрать предмет",
  "Copy prefab path": "Скопировать путь к префабу",
  Copied: "Скопировано",
  "No items match the filters.": "Ничего не найдено по фильтрам.",
  "The arsenal must keep at least one item.": "В арсенале должен остаться хотя бы один предмет.",
  // Pool category labels ("Weapons"/"Other" reuse the destroy/props keys below)
  "Weapon Attachments": "Прицелы и обвесы",
  Ammunition: "Боеприпасы",
  "Throwable and Explosives": "Гранаты и взрывчатка",
  "Backpacks and Vests": "Рюкзаки и разгрузки",
  Clothing: "Одежда",
  Equipment: "Снаряжение",
  DeployableParts: "Развёртываемые части",

  // Zones tab ("+" is an svg icon on the button, not part of the label)
  "Add zone (click map)": "Добавить зону (клик по карте)",
  "No AI zones yet": "Ботозоны не добавлены",
  "AI zones spawn enemy activity — garrisons, patrols, fortifications — around a map point. Drop one near an objective.":
    "Ботозоны создают активность противника — гарнизоны, патрули, укрепления — вокруг точки на карте. Разместите зону рядом с целью.",
  Radius: "Радиус",
  "Defense Group": "Группа обороны",
  "Foot Patrols": "Пешие патрули",
  Garrison: "Гарнизон",
  "Vehicle Patrols": "Патрули на технике",
  Armed: "С вооружением",
  Unarmed: "Без вооружения",
  Fortifications: "Укрепления",
  "Large group in the center with a defend waypoint": "Большая группа в центре зоны с приказом обороняться",
  "Groups with random patrol waypoints": "Группы со случайными маршрутами патрулирования",
  "Small static groups inside buildings": "Небольшие статичные группы в зданиях",
  "Vehicles patrolling roads in the area": "Техника, патрулирующая дороги в зоне",
  "Bunkers, sandbag positions, MG nests etc.": "Бункеры, укрепы, пулемётные гнёзда и т.п.",
  "Delete zone": "Удалить зону",
  "Rename zone": "Переименовать зону",
  "Entity name in Workbench. Empty = default name": "Имя сущности в Workbench. Пусто = имя по умолчанию",
  "Latin letters, digits and _ only, not starting with a digit":
    "Только латинские буквы, цифры и _, без цифры в начале",
  "Name is too long": "Слишком длинное имя",
  "This name is reserved by the generator": "Это имя занято генератором",
  "Another zone already uses this name": "Это имя уже есть у другой зоны",
  "Foot Reinforcements": "Пешие подкрепления",
  "Vehicle Reinforcements": "Подкрепления на технике",
  "Squads move in on foot from origin points when players enter the zone":
    "Пешие группы выдвигаются из точек выдвижения, когда игроки входят в зону",
  "Reinforcements drive in from origin points and dismount at the zone":
    "Подкрепления прибывают на технике из точек выдвижения и спешиваются у зоны",
  "Add Reinforcement Origin": "Добавить точку выдвижения",
  Origin: "Точка",
  "Delete origin": "Удалить точку выдвижения",
  "a reinforcement origin": "точку выдвижения подкреплений",
  "Small groups only": "Только малые группы",
  "Small to medium groups": "Малые и средние группы",
  "Mix of all group sizes": "Группы всех размеров",
  "Medium to large groups": "Средние и крупные группы",
  "Only large groups": "Только крупные группы",
  "Estimated enemy count": "Примерная численность противника",
  hostiles: "противников",
  // Zones tab — Advanced AI placement (2026-09-21)
  Simple: "Обычный",
  Advanced: "Продвинутый",
  "Foot patrols": "Пешие патрули",
  "Mounted patrols": "Патрули на технике",
  "Defense groups": "Группы обороны",
  "Static AI soldiers": "Статичные бойцы",
  "Patrol groups with manually placed cycled waypoints.": "Группы, патрулирующие по заданному вами замкнутому маршруту.",
  "Patrol groups on vehicles with manually placed cycled waypoints.": "Группы на технике, патрулирующие по заданному вами замкнутому маршруту.",
  "AI groups defending an area with a custom radius.": "Группы, обороняющие область заданного радиуса.",
  "AI characters that don't move. They will still shoot and turn.": "Бойцы, которые не двигаются с места, но поворачиваются и стреляют.",
  "Add foot patrol": "Добавить пеший патруль",
  "Add mounted patrol": "Добавить патруль на технике",
  "Add defense group": "Добавить группу обороны",
  "Add static soldier": "Добавить статичного бойца",
  "Foot patrol": "Пеший патруль",
  "Mounted patrol": "Патруль на технике",
  "Defense group": "Группа обороны",
  "Static soldier": "Статичный боец",
  "Add waypoint": "Добавить точку маршрута",
  Waypoint: "Точка",
  "Delete waypoint": "Удалить точку маршрута",
  "Delete element": "Удалить",
  "Crew group": "Экипаж",
  Role: "Роль",
  Group: "Группа",
  "Defense radius": "Радиус обороны",
  "Needs at least one waypoint": "Нужна хотя бы одна точка маршрута",
  "Outside the zone circle — the despawn range is widened to cover it": "Вне круга зоны — радиус деспауна будет расширен",
  "Click the map to add waypoints… (finish)": "Кликайте по карте, добавляя точки… (готово)",
  "Maximum number of waypoints reached": "Достигнуто максимальное число точек",
  "Every manually placed patrol needs at least one waypoint (Zones tab, Advanced).": "У каждого вручную размещённого патруля должна быть хотя бы одна точка маршрута (вкладка Зоны, Расширенный).",

  // Objectives tab (tab label + panel title reuse the "Objectives" key below)
  "Add objective": "Добавить задачу",
  "Pick a type… (cancel)": "Выберите тип… (отмена)",
  "No objectives yet": "Задачи не добавлены",
  "Objectives give players real in-game tasks — eliminate an HVT, clear an area, reach a location — with instant completion feedback.":
    "Задачи дают игрокам реальные внутриигровые цели — ликвидировать цель, зачистить район, выйти к точке — с мгновенной обратной связью при выполнении.",
  "Eliminate HVT": "Ликвидация цели",
  "Clear Area": "Зачистка района",
  "Reach Location": "Выход к точке",
  "Spawns an enemy officer at the point. Completes when he is killed.":
    "Создаёт офицера противника в точке. Выполняется, когда он ликвидирован.",
  "Completes when players hold the area and no enemy troops remain inside.":
    "Выполняется, когда игроки удерживают район и внутри не осталось противника.",
  "Completes when a player reaches the point.": "Выполняется, когда игрок достигает точки.",
  "Task title": "Название задачи",
  "Task description": "Описание задачи",
  "Delete objective": "Удалить задачу",
  "the objective": "задачу",
  // Prefilled task texts (baked into the mission in the UI language)
  "Eliminate the HVT": "Ликвидировать цель",
  "Find and eliminate the enemy officer in the area.":
    "Найдите и ликвидируйте офицера противника в указанном районе.",
  "Clear the area": "Зачистить район",
  "Clear all enemy forces from the designated area.":
    "Зачистите указанный район от сил противника.",
  "Reach the location": "Выйти к точке",
  "Get to the designated location.": "Выйдите к указанной точке.",
  // Destroy object
  "Destroy Object": "Уничтожение объекта",
  "Spawns a destructible object or vehicle at the point. Completes when it is destroyed.":
    "Создаёт разрушаемый объект или технику в точке. Выполняется при уничтожении.",
  "Destroy the target": "Уничтожить объект",
  "Find and destroy the designated target.": "Найдите и уничтожьте указанный объект.",
  "Target object": "Целевой объект",
  "Select object…": "Выбрать объект…",
  Change: "Изменить",
  "Select target object": "Выберите целевой объект",
  // Deliver vehicle
  "Deliver Vehicle": "Доставка техники",
  "Spawns a vehicle at the point. Completes when it is driven to the delivery location.":
    "Создаёт технику в точке. Выполняется, когда её доставляют в пункт назначения.",
  "Deliver the vehicle": "Доставить технику",
  "Get the vehicle to the delivery point intact.": "Доставьте технику в пункт назначения в целости.",
  Vehicle: "Техника",
  "Select vehicle": "Выберите технику",
  "Search vehicles…": "Поиск техники…",
  "No vehicles match.": "Техника не найдена.",
  "Place delivery point (click map)": "Разместить пункт назначения (клик по карте)",
  "A delivery point is required to generate the mission.":
    "Для генерации миссии необходимо разместить пункт назначения.",
  "Delivery trigger radius": "Радиус зоны доставки",
  "the delivery point": "пункт назначения",
  "Delivery point": "Пункт назначения",
  "Place a delivery point for every Deliver Vehicle objective (Objectives tab).":
    "Разместите пункт назначения для каждой задачи «Доставка техники» (вкладка Задачи).",
  Communications: "Связь",
  Fuel: "Топливо",
  Caches: "Склады",
  Weapons: "Вооружение",
  // Destroy-object pool labels (DESTROY_OBJECTS in catalogue.mjs)
  "VOR Beacon": "Радиомаяк VOR",
  "Transmitter Tower (large)": "Радиовышка (большая)",
  "Transmitter Tower (medium)": "Радиовышка (средняя)",
  "Transmitter Tower (small)": "Радиовышка (малая)",
  "R-161 Field Antenna": "Полевая антенна Р-161",
  "RC-292 Field Antenna": "Полевая антенна RC-292",
  "R-123M Radio Set": "Радиостанция Р-123М",
  "AN/GRC-160 Radio Set": "Радиостанция AN/GRC-160",
  "RPL-5 Approach Radar": "Посадочный радар РПЛ-5",
  "TPN-19 Approach Radar": "Посадочный радар ТПН-19",
  "Fuel Bowser (Soviet)": "Топливозаправщик (СССР)",
  "Fuel Bowser (US)": "Топливозаправщик (США)",
  "Gas Tank (small)": "Газовый баллон (малый)",
  "Gas Tank (rusty)": "Газовый баллон (ржавый)",
  "Weapon Cache (Soviet)": "Склад оружия (СССР)",
  "Weapon Cache (US)": "Склад оружия (США)",
  "2B14 82mm Mortar": "Миномёт 2Б14 (82 мм)",
  "M252 81mm Mortar": "Миномёт M252 (81 мм)",

  // Props tab (tab label + panel title share the "Props" key)
  Props: "Объекты",
  "Add prop": "Добавить объект",
  "Pick a prop… (cancel)": "Выберите объект… (отмена)",
  "No props yet": "Объекты не добавлены",
  "Dress up the mission area with fortifications, obstacles, minefields, wrecks and camp compositions — and optionally garrison them with enemy troops.":
    "Обустройте район миссии фортификациями, заграждениями, минными полями, обломками и лагерями — и при желании добавьте к ним охрану противника.",
  "Delete prop": "Удалить объект",
  Prop: "Объект",
  "the prop": "объект",
  defended: "с охраной",
  "Select prop…": "Выбрать объект…",
  "Select prop": "Выберите объект",
  "This prop has no editable variant — the Game Master can't move or delete it in-game.":
    "У этого объекта нет редактируемого варианта — гейм-мастер не сможет передвинуть или удалить его в игре.",
  "0° faces north; the tick on the footprint shows the facing (MG nests and bunkers fire that way).":
    "0° — на север; чёрточка на контуре показывает направление (пулемётные гнёзда и бункеры стреляют туда).",
  "Add enemy defense group": "Добавить группу охраны противника",
  "Uneven ground": "Неровная поверхность",
  "⚠ Uneven ground: {n} m elevation change across the prop footprint. Large props may float or clip — consider moving or rotating it.":
    "⚠ Неровная поверхность: перепад высот {n} м в пределах контура объекта. Крупные объекты могут висеть в воздухе или уходить в землю — попробуйте передвинуть или повернуть.",
  // Prop categories (PROP_CATEGORIES in props.mjs)
  "Military base": "Военная база",
  // "Fortifications" reuses the zone-module key above ("Укрепления")
  "Mine Fields": "Минные поля",
  Cargo: "Грузы",
  Wrecks: "Обломки",
  Other: "Разное",
  // Prop labels (PROPS in props.mjs)
  "Helipad (US)": "Вертолётная площадка (США)",
  "Helipad (Soviet)": "Вертолётная площадка (СССР)",
  "Living Area, large (US)": "Жилая зона, большая (США)",
  "Living Area, large (Soviet)": "Жилая зона, большая (СССР)",
  "Field Hospital (FIA)": "Полевой госпиталь (FIA)",
  "Field Hospital (US)": "Полевой госпиталь (США)",
  "Field Hospital (Soviet)": "Полевой госпиталь (СССР)",
  "Antenna (FIA)": "Антенна (FIA)",
  "Antenna (US)": "Антенна (США)",
  "Antenna (Soviet)": "Антенна (СССР)",
  "Headquarters (FIA)": "Штаб (FIA)",
  "Headquarters (US)": "Штаб (США)",
  "Headquarters (Soviet)": "Штаб (СССР)",
  "Living Area, small (FIA)": "Жилая зона, малая (FIA)",
  "Living Area, small (US)": "Жилая зона, малая (США)",
  "Living Area, small (Soviet)": "Жилая зона, малая (СССР)",
  "Supply Cache 3 (FIA)": "Склад снабжения 3 (FIA)",
  "Supply Cache 3, empty (FIA)": "Склад снабжения 3, пустой (FIA)",
  "Supply Cache 4 (FIA)": "Склад снабжения 4 (FIA)",
  "Supply Cache 5 (FIA)": "Склад снабжения 5 (FIA)",
  "Supply Cache 6 (FIA)": "Склад снабжения 6 (FIA)",
  "Supply Cache (US)": "Склад снабжения (США)",
  "Supply Cache (Soviet)": "Склад снабжения (СССР)",
  "Bunker (FIA)": "Бункер (FIA)",
  "Bunker (US)": "Бункер (США)",
  "Bunker (Soviet)": "Бункер (СССР)",
  "Guard Tower (US)": "Сторожевая вышка (США)",
  "Guard Tower (Soviet)": "Сторожевая вышка (СССР)",
  "MG Nest (FIA)": "Пулемётное гнездо (FIA)",
  "MG Nest (US)": "Пулемётное гнездо (США)",
  "MG Nest, M2HB (US)": "Пулемётное гнездо M2HB (США)",
  "MG Nest, M60 (US)": "Пулемётное гнездо M60 (США)",
  "MG Nest 2 (US)": "Пулемётное гнездо 2 (США)",
  "MG Nest (Soviet)": "Пулемётное гнездо (СССР)",
  "MG Nest, PKM (Soviet)": "Пулемётное гнездо ПКМ (СССР)",
  "MG Nest 2 (Soviet)": "Пулемётное гнездо 2 (СССР)",
  "MG Nest, scoped (FIA)": "Пулемётное гнездо с оптикой (FIA)",
  "MG Nest, scoped (Soviet)": "Пулемётное гнездо с оптикой (СССР)",
  "Sandbag Position (FIA)": "Позиция из мешков (FIA)",
  "Sandbag Position 1 (US)": "Позиция из мешков 1 (США)",
  "Sandbag Position 2 (US)": "Позиция из мешков 2 (США)",
  "Sandbag Position 3 (US)": "Позиция из мешков 3 (США)",
  "Sandbag Position 4 (US)": "Позиция из мешков 4 (США)",
  "Sandbag Position 1 (Soviet)": "Позиция из мешков 1 (СССР)",
  "Sandbag Position 2 (Soviet)": "Позиция из мешков 2 (СССР)",
  "Sandbag Position 3 (Soviet)": "Позиция из мешков 3 (СССР)",
  "Sandbag Position 4 (Soviet)": "Позиция из мешков 4 (СССР)",
  "Sandbag Bunker (burlap)": "Бункер из мешков (мешковина)",
  "Sandbag Bunker (plastic)": "Бункер из мешков (пластик)",
  "Barricade, large (US)": "Баррикада, большая (США)",
  "Barricade, large (Soviet)": "Баррикада, большая (СССР)",
  "Checkpoint, large (US)": "Блокпост, большой (США)",
  "Checkpoint, large (Soviet)": "Блокпост, большой (СССР)",
  "Barricade, medium (US)": "Баррикада, средняя (США)",
  "Barricade, medium (Soviet)": "Баррикада, средняя (СССР)",
  "Checkpoint, medium (US)": "Блокпост, средний (США)",
  "Checkpoint, medium (Soviet)": "Блокпост, средний (СССР)",
  "Barricade, small (US)": "Баррикада, малая (США)",
  "Barricade, small (Soviet)": "Баррикада, малая (СССР)",
  "Checkpoint, small (US)": "Блокпост, малый (США)",
  "Checkpoint, small (Soviet)": "Блокпост, малый (СССР)",
  "AP Minefield, small (US)": "Минное поле ПП, малое (США)",
  "AP Minefield, small (Soviet)": "Минное поле ПП, малое (СССР)",
  "AP Minefield, medium (US)": "Минное поле ПП, среднее (США)",
  "AP Minefield, medium (Soviet)": "Минное поле ПП, среднее (СССР)",
  "AT Minefield, small (US)": "Минное поле ПТ, малое (США)",
  "AT Minefield, small (Soviet)": "Минное поле ПТ, малое (СССР)",
  "AT Minefield, medium (US)": "Минное поле ПТ, среднее (США)",
  "AT Minefield, medium (Soviet)": "Минное поле ПТ, среднее (СССР)",
  "AT Minefield, large (US)": "Минное поле ПТ, большое (США)",
  "AT Minefield, large (Soviet)": "Минное поле ПТ, большое (СССР)",
  "Mine Row (US)": "Ряд мин (США)",
  "Mine Row (Soviet)": "Ряд мин (СССР)",
  "Minefield Sign": "Знак «Мины»",
  "Cargo Container 10ft (US)": "Грузовой контейнер 10 футов (США)",
  "Cargo Container 10ft (Soviet)": "Грузовой контейнер 10 футов (СССР)",
  "Cargo Container 20ft (US)": "Грузовой контейнер 20 футов (США)",
  "Cargo Container 20ft (Soviet)": "Грузовой контейнер 20 футов (СССР)",
  "Crate Stack": "Штабель ящиков",
  "Ural-4320 wreck": "Остов Урал-4320",
  "BMP-1 wreck": "Остов БМП-1",
  "BRDM-2 wreck": "Остов БРДМ-2",
  "BTR-70 wreck": "Остов БТР-70",
  "LAV-25 wreck": "Остов LAV-25",
  "M113 wreck": "Остов M113",
  "M151A2 wreck": "Остов M151A2",
  "M923A1 wreck": "Остов M923A1",
  "M998 wreck": "Остов M998",
  "Mi-8MT wreck": "Остов Ми-8МТ",
  "S105 wreck": "Остов S105",
  "S1203 wreck": "Остов S1203",
  "T-62 wreck": "Остов Т-62",
  "UAZ-452 wreck": "Остов УАЗ-452",
  "UAZ-469 wreck": "Остов УАЗ-469",
  "UH-1H wreck": "Остов UH-1H",
  Excrement: "Экскременты",

  // Markers tab (sub-tabs: NATO / Vanilla / Lines / Sectors)
  NATO: "НАТО",
  Vanilla: "Стандарт",
  Faction: "Фракция",
  Type: "Тип",
  Marker: "Маркер",
  Color: "Цвет",
  Text: "Текст",
  Empty: "Пусто",
  "Drag me onto the map!": "Перетащи меня на карту!",
  "Drop anywhere on the map · click a marker to edit":
    "Отпустите в любом месте карты · клик по маркеру — редактирование",
  "Editing marker": "Редактирование маркера",
  Delete: "Удалить",
  Unknown: "Неизвестно",
  Infantry: "Пехота",
  Motorized: "Мотопехота",
  Armor: "Бронетехника",
  "Anti-Armor": "ПТО",
  Mortar: "Миномёты",
  Artillery: "Артиллерия",
  "Fixed Wing": "Авиация",
  Recon: "Разведка",
  Supply: "Снабжение",
  Maintenance: "Ремонт",
  Medical: "Медицина",
  General: "Общие",
  Tactical: "Тактические",
  Arrows: "Стрелки",

  // Markers tab — Sectors sub-tab (TS_MapOverlay rectangles). RU calls them
  // "Районы": Район операции (AO) / Район задачи (objective).
  Sectors: "Районы",
  "Add AO Sector": "Добавить район операции",
  "Add Objective Sector": "Добавить район задачи",
  "AO Sector": "Район операции",
  "Objective Sector": "Район задачи",
  Objective: "Задача",
  "Editing sector": "Редактирование района",
  Width: "Ширина",
  Length: "Длина",
  "Sectors are map-only rectangles: the AO sector outlines the playable area, objective sectors highlight target areas.":
    "Районы — прямоугольники на карте: район операции очерчивает границы миссии, районы задач выделяют цели.",
  "No sectors yet": "Районы не добавлены",
  "Drag on the map to draw": "Проведите по карте, чтобы нарисовать",
  "the AO sector": "район операции",
  "an objective sector": "район задачи",

  // Markers tab — Lines sub-tab (ts-ops-planner's line tool)
  Lines: "Линии",
  "Draw line": "Нарисовать линию",
  "Finish line": "Завершить линию",
  "Editing line": "Редактирование линии",
  Thickness: "Толщина",
  Points: "Точек",
  "No lines yet": "Линии не добавлены",
  "Lines are drawn on the in-game map: phase lines, routes, boundaries.":
    "Линии рисуются на игровой карте: рубежи, маршруты, границы.",
  "Click the map to add points": "Кликайте по карте, чтобы добавить точки",
  "· double-click to finish, Esc cancels": "· двойной клик — завершить, Esc — отмена",
  "Click a line on the map to edit it.": "Клик по линии на карте — редактирование.",
  // Draw-mode instruction card
  "Click the map to add a point": "Кликните по карте, чтобы добавить точку",
  "Double-click to finish the line": "Двойной клик — завершить линию",
  "Right-click or Esc to start over": "ПКМ или Esc — начать заново",
  // Colour names (line + marker swatch tooltips)
  Black: "Чёрный",
  "Dark Brown": "Тёмно-коричневый",
  Purple: "Фиолетовый",
  Ping: "Розовый",
  "Navy Blue": "Тёмно-синий",
  Cyan: "Голубой",
  Blue: "Синий",
  "Dark Green": "Тёмно-зелёный",
  Green: "Зелёный",
  Red: "Красный",
  "Dark Red": "Тёмно-красный",
  "Dark Orange": "Тёмно-оранжевый",
  Orange: "Оранжевый",
  White: "Белый",

  // Briefing tab
  "Start time": "Время начала",
  Hours: "Часы",
  Minutes: "Минуты",
  Date: "Дата",
  Day: "День",
  Month: "Месяц",
  Year: "Год",
  January: "Январь",
  February: "Февраль",
  March: "Март",
  April: "Апрель",
  May: "Май",
  June: "Июнь",
  July: "Июль",
  August: "Август",
  September: "Сентябрь",
  October: "Октябрь",
  November: "Ноябрь",
  December: "Декабрь",
  Situation: "Ситуация",
  Objectives: "Задачи",
  "Hostile forces": "Враждебные силы",
  "Section name (e.g. Support)": "Название раздела (напр. Поддержка)",
  "Add briefing section": "Добавить раздел",
  "Remove section": "Удалить раздел",

  // Placement banner / status
  "Click the map to place": "Кликните по карте, чтобы разместить",
  "the spawn point": "точку спавна",
  "an AI zone": "ботозону",
  "· press the button again to cancel": "· нажмите кнопку ещё раз для отмены",
  "the patrol's spawn point": "точку появления патруля",
  "a patrol waypoint": "точку маршрута",
  "the defense group": "группу обороны",
  "the static soldier": "статичного бойца",
  "· press the button again to finish": "· нажмите кнопку ещё раз, чтобы закончить",
  "Place a spawn point first (Spawn tab).": "Сначала разместите точку спавна (вкладка «Спавн»).",
  "Export failed: {error}": "Ошибка экспорта: {error}",
  "This browser can't write the addon folder — use Chrome or Edge, or save the mission to a file (Mission tab) and generate it there.":
    "Этот браузер не может записать папку аддона — используйте Chrome или Edge либо сохраните миссию в файл (вкладка «Миссия») и создайте аддон там.",
  "Import failed: {error}": "Ошибка импорта: {error}",
  "Not a mission file.": "Это не файл миссии.",
  "Mission saved as {file}": "Миссия сохранена в {file}",
  "Loaded: {name}": "Загружено: {name}",
  "Loaded: {name} — squads converted to slots (SL + Riflemen).":
    "Загружено: {name} — отряды переведены в слоты (командир + стрелки).",
  Dismiss: "Закрыть",

  // Generate overlay
  "Generating mission": "Создание миссии",
  "Validating mission": "Проверка миссии",
  "Minting addon GUIDs": "Создание GUID аддона",
  "Placing spawn bundle": "Размещение базы",
  "Populating AI zones": "Заполнение ботозон",
  "Writing briefing & markers": "Запись брифинга и маркеров",
  "MISSION READY": "МИССИЯ ГОТОВА",
  "Mission generated": "Миссия создана",
  "Open the generated project in Workbench once.": "Откройте созданный проект в Workbench.",
  "Publish to the Workshop from Workbench.": "Опубликуйте в Workshop из Workbench.",
  Cancel: "Отмена",
  Download: "Скачать",
  "Mission written to {dir}/ ({n} files).": "Миссия записана в {dir}/ (файлов: {n}).",

  // Map HUD
  "Fit whole map": "Показать всю карту",
  "3D view": "3D-вид",
  "2D view": "2D-вид",
  "Satellite imagery": "Спутниковый снимок",
  "Elevation overlay": "Карта высот",
  "Topographic map": "Топографическая карта",
  "Map layers": "Слои карты",
  "Hide layer": "Скрыть слой",
  "Show layer": "Показать слой",
  "Show only this layer": "Показать только этот слой",
  "Show all layers": "Показать все слои",
  only: "только",
  "Show all": "Показать все",
  "{n} hidden": "Скрыто: {n}",
  "Hidden on the map:": "Скрыто на карте:",

  // Build Together
  "Build together": "Совместная сборка",
  "Build Together": "Совместная сборка",
  "Copy invite link": "Скопировать ссылку-приглашение",
  "Build room link copied to clipboard": "Ссылка на совместную сборку скопирована",
  "Failed to start build room": "Не удалось создать комнату сборки",
  "Language": "Язык",
  "Hold Ctrl on map to point": "Удерживайте Ctrl на карте — указка",
  "Copy link": "Ссылка",
  "Click to enable audio": "Нажмите, чтобы включить звук",
  "Microphone unavailable — listening only": "Микрофон недоступен — только прослушивание",
  "Muted by host": "Микрофон отключён ведущим",
  "Volume": "Громкость",
  "you": "вы",
  "Host": "Ведущий",
  "Muted": "Микрофон выключен",
  "Speaking": "Говорит",
  "Mute participant": "Заглушить участника",
  "Allow participant to speak": "Разрешить говорить",
  "Mute for you": "Заглушить для себя",
  "Unmute for you": "Включить звук участника",
  "Muted for you": "Заглушён у вас",
  "Kick from room": "Исключить из комнаты",
  "Kick": "Исключить",
  "Microphone": "Микрофон",
  "Speakers": "Динамики",
  "System default": "По умолчанию",
  "Mute": "Выкл. мик.",
  "Unmute": "Вкл. мик.",
  "Deafen": "Отключить звук",
  "Undeafen": "Включить звук",
  "Deafened": "Звук отключён",
  "Audio devices": "Аудиоустройства",
  "Leave": "Выйти",
  "End": "Завершить",
  "Connecting…": "Подключение…",
  "Connected": "Подключено",
  "Close": "Закрыть",
  "Checking build room…": "Проверка комнаты…",
  "This build room has ended or does not exist.": "Комната сборки завершена или не существует.",
  "Sign in with Discord to create a Build Together room and invite others.":
    "Войдите через Discord, чтобы создать комнату совместной сборки и пригласить участников.",
  "Sign in with Discord to join, or wait until a community member is in the room.":
    "Войдите через Discord или дождитесь, пока в комнате будет хотя бы один участник сообщества.",
  "Sign in with Discord": "Войти через Discord",
  "or continue as guest": "или войдите как гость",
  "Your nickname": "Ваш позывной",
  "Enter nickname…": "Введите позывной…",
  "Host: {host}": "Ведущий: {host}",
  "Open room": "Открытая комната",
  "Room empty": "Комната пуста",
  "{count} in voice": "{count} в голосовом",
  "You were removed from this build room.": "Вы были исключены из этой комнаты сборки.",
  "Could not join the build room.": "Не удалось подключиться к комнате сборки.",
  "Joining…": "Подключение…",
  "Join Room": "Присоединиться",
  "Build room ended by host.": "Ведущий завершил комнату сборки.",
  "Disconnected from build voice.": "Соединение с голосовой комнатой потеряно.",
  "Failed to connect to build voice.": "Не удалось подключиться к голосу.",
  "All community members left the build room.": "Все участники сообщества покинули комнату сборки.",
  "End build room for everyone?": "Завершить комнату сборки для всех участников?",
  "Reset the whole mission? This will affect everyone in the room.":
    "Сбросить всю миссию? Это затронет всех участников комнаты.",
  "Replace the current mission with this file? This will affect everyone in the room.":
    "Заменить текущую миссию этим файлом? Это затронет всех участников комнаты.",
  "Changing terrain clears all placements for everyone in the room. Continue?":
    "Смена карты удалит всё размещённое у всех участников комнаты. Продолжить?",
  "{user} changed the terrain": "{user} сменил карту",
  "{user} loaded a mission": "{user} загрузил миссию",
  "{user} reset the mission": "{user} сбросил миссию",
  "{user} changed factions": "{user} сменил фракции",
  "{user} changed mods": "{user} изменил моды",
  "{user} generated the mission": "{user} сгенерировал миссию",
  "Mission was updated by a collaborator since you clicked Generate.":
    "После нажатия «Создать» миссия была изменена другим участником.",
  "Update snapshot": "Обновить",
  "Input mode": "Режим микрофона",
  "Open mic": "Свободный",
  "Push-to-Talk": "Push-to-Talk",
  "PTT key": "Клавиша PTT",
  "Press a key…": "Нажмите клавишу…",
  "Browser tab focus required": "Требуется фокус вкладки",
  "Push-to-Talk only listens while this browser tab is active. Switching to another window or tab will stop the key from activating your mic.":
    "Push-to-Talk работает только когда активна эта вкладка браузера. При переключении в другое окно или вкладку кнопка перестанет срабатывать.",
  "Got it, enable": "Понятно, включить",
  "Hold {key}": "Держите {key}",
  "Talking…": "В эфире…",
};

/** Pure lookup — usable outside React (Leaflet HTML, event closures). */
export function tr(lang: Lang, s: string): string {
  if (lang === "ru") return RU[s] ?? s;
  return s;
}

/** Display name for AI zone N — the zone's custom name when set (it is also
 * its generated Area entity name), else "Zone 1" / "Зона 1" (generated as
 * `Area${n}`, export.ts). */
export function zoneName(lang: Lang, n: number, custom?: string): string {
  if (custom) return custom;
  if (lang === "ru") return `Зона ${n}`;
  return `Zone ${n}`;
}

/** "3 zones" / "3 зоны" with proper Russian plural forms. */
export function zonesCountLabel(lang: Lang, n: number): string {
  if (lang === "ru") {
    const mod10 = n % 10;
    const mod100 = n % 100;
    let word: string;
    if (mod10 === 1 && mod100 !== 11) word = "зона";
    else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = "зоны";
    else word = "зон";
    return `${n} ${word}`;
  }
  if (n === 1) return "1 zone";
  return `${n} zones`;
}

/** HUD scale label: "200 m" / "2 km" (RU: м / км). */
export function scaleLabel(lang: Lang, meters: number): string {
  if (meters >= 1000) {
    if (lang === "ru") return `${meters / 1000} км`;
    return `${meters / 1000} km`;
  }
  if (lang === "ru") return `${meters} м`;
  return `${meters} m`;
}

/** HUD coordinate readout: "{x} E · {z} N" (RU: В · С). */
export function coordsText(lang: Lang, x: string | number, z: string | number): string {
  if (lang === "ru") return `${x} В · ${z} С`;
  return `${x} E · ${z} N`;
}

/** Second line of the cursor badge: terrain elevation under the cursor ("▲ 123 m" / "▲ 123 м").
 * The heightmap continues below sea level (seabed); water reads as 0. */
export function elevText(lang: Lang, elev?: number): string {
  const v = elev !== undefined && Number.isFinite(elev) ? String(Math.max(0, Math.round(elev))) : "—";
  return `▲ ${v} ${lang === "ru" ? "м" : "m"}`;
}

const LangContext = createContext<Lang>("en");
export const LangProvider = LangContext.Provider;

export function useLang(): Lang {
  return useContext(LangContext);
}

/** Translator bound to the current language from context. */
export function useT(): (s: string) => string {
  const lang = useContext(LangContext);
  return useMemo(() => (s: string) => tr(lang, s), [lang]);
}
