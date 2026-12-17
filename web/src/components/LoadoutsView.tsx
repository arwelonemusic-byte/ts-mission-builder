"use client";

// Loadouts tab (loadout editing, stages 1–4): a full-screen editor for the
// loadouts the mission's squads use. Left = the inventory panel; right = one tab
// per distinct loadout of the seats, then the selected loadout as the game
// spawns it: the weapon slots in a row, the worn slots that carry nothing in one
// list, and one card per piece that carries things (trousers, jacket, vest,
// backpack…). A card's header IS the piece: swap or remove it there. All the
// piece's pockets and pouches share its card, one section each.
//
// The inventory panel is one list of everything the set offers: items, weapons
// and worn gear. Two ways to use it:
//  - drag a row onto the loadout: an item onto a card, a weapon or a piece of
//    clothing onto the slot it replaces. While dragging, every place that takes
//    the row is outlined, and one that does not says so under the cursor;
//  - select a TARGET on the right and click: a card (a click adds the item to
//    the first pocket or pouch of that piece it fits) or a slot (the list
//    narrows to what that slot can hold). The × next to the target's name, a
//    click on an empty part of the loadout or Esc deselects it; with nothing
//    selected the list only drags.
// Item rows in a card carry − and + so more of the same can be added without
// the list.
//
// Data = the engine harvest in /public/data/kits (lib/kits.ts); the fit rules =
// generator/kitModel.mjs. The editor can only produce contents the engine will
// accept, and it checks nothing else: whether a kit makes sense (magazines for
// the weapon it carries) is the mission maker's call. An edit belongs to the
// LOADOUT, so every seat using it gets the edited kit.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ARSENAL_POOL,
  baselineContents,
  canAdd,
  checkKit,
  CORE_ADDONS,
  CORE_ARSENAL_POOL,
  equipmentKey,
  EQUIPMENT_MODS,
  EQUIPMENT_SLOTS,
  FACTIONS,
  gearKey,
  kitEquipment,
  kitEquipmentOptions,
  kitGear,
  kitGearOptions,
  kitWeaponOptions,
  kitWeapons,
  MOD_ARSENAL_POOLS,
  MODS,
  pruneKitEdit,
  weaponKey,
  WEAPON_SLOTS,
  type KitContainerCheck,
  type KitEdit,
  type KitGearOption,
  type KitLookup,
} from "mission-gen";
import {
  buildKitView,
  carriedVolume,
  carriedWeight,
  kitEditable,
  kitItemName,
  kitLookup,
  loadKitData,
  withContainerEdit,
  withEquipmentSwap,
  withGearSwap,
  withWeaponSwap,
  type KitFile,
  type KitItem,
  type KitLine,
} from "@/lib/kits";
import { arsenalPoolByRef, factionMeta, isFixedWeaponSlot, type Mission } from "@/lib/mission";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { GhostButton, SelectInput, TextInput, Toggle } from "@/components/ui";

/** Worn-slot names as the engine reports them → UI label (translated via t()). */
const SLOT_LABELS: Record<string, string> = {
  Hat: "Headgear",
  Jacket: "Jacket",
  ArmoredVest: "Body armor",
  Pants: "Trousers",
  Boots: "Boots",
  Back: "Backpack",
  Vest: "Vest",
  HandWear: "Gloves",
};
/** Worn slots that always get a card of their own (they are where a soldier carries things), in card order.
 * Any other worn slot gets a card only while its piece has pockets or pouches (RHS body armour). */
const CARD_SLOTS = ["Pants", "Jacket", "Vest", "ArmoredVest", "Back"];
const ALWAYS_CARD = new Set(["Pants", "Jacket", "Vest", "Back"]);
/** Order of the worn slots in the list card (the rest follow in kit order). */
const LIST_ORDER = ["Hat", "ArmoredVest", "Boots", "HandWear"];
/** Weapon-slot kinds (kit model) → UI label. */
const WEAPON_LABELS: Record<string, string> = {
  primary: "Primary weapon",
  primary2: "Secondary weapon",
  sidearm: "Sidearm",
};
/** The character's own equipment slots (kit model kinds) → UI label. */
const EQUIPMENT_LABELS: Record<string, string> = { binoculars: "Binoculars", watch: "Watch" };
const humanizeSlot = (slot: string) => slot.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
const basename = (ref: string) => ref.split("/").pop()!.replace(/\.et$/, "");
const fmtKg = (n: number) => (n < 10 ? n.toFixed(2) : n.toFixed(1));
const indexIn = (order: string[], slot: string) => (order.includes(slot) ? order.indexOf(slot) : order.length);
/** The inventory list renders at most this many rows; the search narrows the rest. */
const LIST_CAP = 300;

// ---- which mod an item comes from (the "All mods" filter) ----
// Matched by GUID: a mod can re-spell a vanilla prefab's path (RHS: …_pgo7.et).
const guidOf = (ref: string) => /^\{([0-9A-Fa-f]{16})\}/.exec(ref)?.[1]?.toUpperCase() ?? ref;
const BASE_GUIDS = new Set(ARSENAL_POOL.map((i) => guidOf(i.ref)));
const CORE_GUIDS = new Set(CORE_ARSENAL_POOL.map((i) => guidOf(i.ref)));
const MOD_OF_GUID = (() => {
  const out = new Map<string, string>();
  for (const [id, pool] of Object.entries(MOD_ARSENAL_POOLS))
    for (const i of pool) {
      const g = guidOf(i.ref);
      if (!BASE_GUIDS.has(g) && !CORE_GUIDS.has(g) && !out.has(g)) out.set(g, id);
    }
  return out;
})();
/** "" = the base game, "core" = the core addons (ACE), else a mod id. A piece no pool lists comes with the
 * faction's own mod (gear its kits wear) or the base game. */
function sourceOf(ref: string, factionMod: string): string {
  const g = guidOf(ref);
  if (BASE_GUIDS.has(g)) return "";
  if (CORE_GUIDS.has(g)) return "core";
  return MOD_OF_GUID.get(g) ?? factionMod;
}

/** One row of the inventory list. item = it can go into containers; swaps = the slots it can go into
 * ("#<weapon slot>" / "@<worn slot>" / "%<equipment slot>" → the option the kit model resolves it by). */
type Entry = { ref: string; name: string; category: string; source: string; item?: KitItem; swaps: Map<string, KitGearOption> };
/** A place the dragged row is over: "ok" = it takes it, "no" = it does not. */
type Verdict = "ok" | "no" | null;
type DropZone = { verdict: Verdict; hovered: boolean; onOver: (e: React.DragEvent) => void; onLeave: (e: React.DragEvent) => void; onDrop: (e: React.DragEvent) => void };
/** Worn slots whose gear the arsenal files under vests and packs (pieces no pool lists fall back on this). */
const GEAR_CATEGORY: Record<string, string> = { Vest: "Backpacks and Vests", ArmoredVest: "Backpacks and Vests", Back: "Backpacks and Vests" };
const zoneClass = (z: DropZone | undefined) =>
  !z || !z.verdict
    ? ""
    : z.verdict === "ok"
      ? z.hovered
        ? "!ring-2 !ring-inset !ring-[#f4db50] bg-[#f4db50]/10"
        : "outline outline-1 outline-dashed outline-[#f4db50]/60 -outline-offset-1"
      : z.hovered
        ? "!ring-2 !ring-inset !ring-[#f26f63]"
        : "opacity-50";
const zoneHandlers = (z: DropZone | undefined) => (z ? { onDragOver: z.onOver, onDragLeave: z.onLeave, onDrop: z.onDrop } : {});

/** What the inventory panel acts on: a card (its pockets and pouches) or a slot. */
type SlotKind = "gear" | "weapon" | "equipment";
type Target = { kind: "card"; slot: string } | { kind: SlotKind; slot: string };
/** Marks the parts of the loadout a click selects; a click anywhere else deselects. */
const PICK = { "data-pick": "" };

/** Where one more `ref` would go in the container: a free slot of its own first, else the cargo space. */
const placeFor = (row: KitContainerCheck, ref: string, lookup: KitLookup): "s" | "c" | null =>
  canAdd(row.container, row.contents, "s", ref, lookup, row.extraWeight)
    ? "s"
    : canAdd(row.container, row.contents, "c", ref, lookup, row.extraWeight)
      ? "c"
      : null;
/** The first pocket or pouch of a card that takes one more `ref`. */
const placeInCard = (rows: KitContainerCheck[], ref: string, lookup: KitLookup) => {
  for (const row of rows) {
    const where = placeFor(row, ref, lookup);
    if (where) return { row, where };
  }
  return null;
};
const withOne = (row: KitContainerCheck, ref: string, where: "s" | "c") => ({
  c: where === "c" ? [...row.contents.c, ref] : row.contents.c,
  s: where === "s" ? [...row.contents.s, ref] : row.contents.s,
});
const withoutOne = (refs: string[], ref: string) => {
  const i = refs.indexOf(ref);
  return i < 0 ? refs : [...refs.slice(0, i), ...refs.slice(i + 1)];
};

/** Enlarged hover preview at the thumbnails' native resolution (as in the Arsenal Builder: upscaling reads
 * blurry). One shared preview for the whole tab, fed by every Thumb through this context. */
const PREVIEW_W = 160;
const PREVIEW_H = 120;
type ThumbPreview = { refStr: string; x: number; y: number };
const ThumbHover = createContext<(p: ThumbPreview | null) => void>(() => {});

function ThumbPreviewLayer({ preview }: { preview: ThumbPreview | null }) {
  if (!preview) return null;
  // instant, fixed so the scroll containers can't clip it, pointer-events-none so it never steals the hover
  return (
    <div
      className="fixed z-[3100] pointer-events-none rounded-[8px] overflow-hidden bg-[#0d0f11] border border-[#2e3439] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.6)]"
      style={{ left: preview.x, top: preview.y, width: PREVIEW_W, height: PREVIEW_H }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/icons/items/${basename(preview.refStr)}.png`}
        alt=""
        className="w-full h-full object-contain"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    </div>
  );
}

function Thumb({ refStr, bordered }: { refStr: string; bordered?: boolean }) {
  const onHover = useContext(ThumbHover);
  return (
    <span
      className={`relative shrink-0 rounded-[4px] overflow-hidden bg-[#0d0f11] flex items-center justify-center ${bordered ? "border border-[#2e3439]" : ""}`}
      style={{ width: 40, height: 30 }}
      onMouseEnter={(e) => {
        if (!window.matchMedia("(hover: hover)").matches) return;
        const r = e.currentTarget.getBoundingClientRect();
        // right of the thumb; flip left when it would clip the viewport
        const x = r.right + 10 + PREVIEW_W > window.innerWidth ? r.left - PREVIEW_W - 10 : r.right + 10;
        const y = Math.max(8, Math.min(window.innerHeight - PREVIEW_H - 8, r.top + r.height / 2 - PREVIEW_H / 2));
        onHover({ refStr, x, y });
      }}
      onMouseLeave={() => onHover(null)}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#3a4147" strokeWidth="1.3" style={{ position: "absolute" }} aria-hidden>
        <path d="M2.5 5.5 8 3l5.5 2.5v5L8 13l-5.5-2.5v-5Z" />
        <path d="M2.5 5.5 8 8l5.5-2.5M8 8v5" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/icons/items/${basename(refStr)}.png`}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        loading="lazy"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    </span>
  );
}

const PlusGlyph = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
    <path d="M0 6h12M6 0v12" stroke="#fff" strokeWidth="1.7" />
  </svg>
);

/** 24 px icon button (shuffle / trash / +) of a slot or card header. */
function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="size-[24px] shrink-0 flex items-center justify-center rounded-[4px] hover:bg-[#2e3439] transition-colors"
    >
      {children}
    </button>
  );
}

/** − / + on an item row: one less, one more of the same. */
function StepButton({ kind, label, disabled, onClick }: { kind: "minus" | "plus"; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`size-[24px] shrink-0 flex items-center justify-center rounded-[4px] border border-[#2e3439] transition-colors ${
        disabled ? "opacity-25 cursor-default" : "hover:bg-[#2e3439]"
      }`}
    >
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
        <path d={kind === "minus" ? "M0 5h10" : "M0 5h10M5 0v10"} stroke="#fafafa" strokeWidth="1.6" />
      </svg>
    </button>
  );
}

/** One item line of a card. Read-only by default; onRemove / onAdd turn on the − / + buttons. */
function Row({
  line,
  sub,
  onRemove,
  onAdd,
}: {
  line: KitLine;
  sub?: string;
  /** removes ONE of this item */
  onRemove?: () => void;
  /** adds one more of this item; null = shown but nothing more fits */
  onAdd?: (() => void) | null;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 min-w-0" title={`${line.name} · ${fmtKg(line.weight)} ${t("kg")}`}>
      <Thumb refStr={line.ref} />
      <div className="flex-1 min-w-0">
        <div className="text-[12px] leading-[18px] text-white truncate">{line.name}</div>
        {sub && <div className="text-[11px] leading-[16.5px] text-white/40 truncate">{sub}</div>}
      </div>
      {line.count > 1 && <span className="shrink-0 text-[11px] leading-[20px] text-[#f4db50] tabular-nums">×{line.count}</span>}
      {onRemove && <StepButton kind="minus" label={`${t("Remove one")}: ${line.name}`} onClick={onRemove} />}
      {onAdd !== undefined && <StepButton kind="plus" label={`${t("Add one more")}: ${line.name}`} disabled={onAdd === null} onClick={() => onAdd?.()} />}
    </div>
  );
}

/** A worn, weapon or equipment slot: the piece in it (or "Empty"), with swap / remove, or + when empty.
 * `bare` = a card's header (no box of its own; a click on it selects the card, not the swap). */
function SlotCard({
  caption,
  line,
  title,
  changed,
  selected,
  onSwap,
  onClear,
  zone,
  bare,
}: {
  caption: string;
  line: KitLine | null;
  title?: string;
  changed?: boolean;
  selected?: boolean;
  /** opens the slot's list; absent = nothing else can go in this slot */
  onSwap?: () => void;
  /** empties the slot; absent = it holds nothing or cannot be left empty */
  onClear?: () => void;
  /** set while a row is being dragged */
  zone?: DropZone;
  bare?: boolean;
}) {
  const t = useT();
  const refused = zone?.verdict === "no" && zone.hovered;
  const clickable = !bare && !!onSwap;
  return (
    <div
      {...(bare ? {} : PICK)}
      {...(bare ? {} : zoneHandlers(zone))}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-pressed={clickable ? !!selected : undefined}
      aria-label={clickable ? `${t("Change")}: ${caption}` : undefined}
      onClick={clickable ? onSwap : undefined}
      onKeyDown={(e) => {
        if (clickable && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSwap!();
        }
      }}
      title={title}
      className={`flex items-center gap-[10px] min-w-0 ${bare ? "" : "h-[54px] p-[12px] rounded-[8px] bg-[#14181a] transition-colors"} ${
        clickable ? "cursor-pointer hover:bg-[#1a1e21]" : ""
      } ${!bare && selected ? "ring-1 ring-inset ring-[#f4db50]" : ""} ${bare ? "" : zoneClass(zone)}`}
    >
      {line ? <Thumb refStr={line.ref} bordered /> : <span className="shrink-0 rounded-[4px] border border-dashed border-white/30" style={{ width: 40, height: 30 }} />}
      <div className="flex-1 min-w-0">
        <div className={`text-[12px] truncate ${refused ? "text-[#f26f63]" : changed ? "text-[#f4db50]" : "text-white/60"}`}>
          {caption}
          {refused && ` · ${t("not for this slot")}`}
        </div>
        <div className={`text-[14px] truncate ${line ? "text-white" : "text-white/30"}`}>{line ? line.name : t("Empty")}</div>
      </div>
      {line ? (
        <div className="flex items-center gap-1 shrink-0">
          {onSwap && (
            <IconButton label={`${t("Change")}: ${caption}`} onClick={onSwap}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/loadouts/shuffle.svg" alt="" width={16} height={16} />
            </IconButton>
          )}
          {onClear && (
            <IconButton label={`${t("Remove from the slot")}: ${line.name}`} onClick={onClear}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/zones/trash.svg" alt="" style={{ width: 16, height: 16 }} />
            </IconButton>
          )}
        </div>
      ) : (
        onSwap && (
          <IconButton label={`${t("Change")}: ${caption}`} onClick={onSwap}>
            <PlusGlyph />
          </IconButton>
        )
      )}
    </div>
  );
}

/** Identical prefabs collapse into "×3" rows, first-seen order. */
function groupRefs(refs: string[], lookup: KitLookup, lang: Lang): KitLine[] {
  const out = new Map<string, KitLine>();
  for (const ref of refs) {
    const item = lookup(ref);
    const prev = out.get(ref);
    if (prev) {
      prev.count++;
      prev.weight += carriedWeight(item);
    } else out.set(ref, { ref, name: kitItemName(item, ref, lang), count: 1, weight: carriedWeight(item) });
  }
  return [...out.values()];
}

function CapacityBar({ used, max }: { used: number; max: number }) {
  const t = useT();
  const pct = Math.min(100, Math.round((used / max) * 100));
  return (
    <div
      className="h-[4px] rounded-full bg-[#2e3439] overflow-hidden"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={t("Volume used")}
    >
      <div
        className={`h-full rounded-full ${used > max + 0.5 ? "bg-[#f26f63]" : pct >= 100 ? "bg-[#f4db50]" : "bg-white/50"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** One pocket or pouch of a card: what it holds, with − / +. */
function ContainerSection({
  row,
  heading,
  showVolume,
  lookup,
  editable,
  onContents,
}: {
  row: KitContainerCheck;
  /** absent = no heading (the piece's own pockets when they are the whole card) */
  heading?: string;
  /** this section's own fill, when the card's bar sums several */
  showVolume: boolean;
  lookup: KitLookup;
  editable: boolean;
  onContents: (next: { c: string[]; s: string[] }) => void;
}) {
  const t = useT();
  const lang = useLang();
  const { container: c, contents } = row;
  const fixed = groupRefs([...c.slots.filter((s) => s.item && s.prefilled).map((s) => s.item!), ...(c.bag?.fixed ?? [])], lookup, lang);
  const slotted = groupRefs(contents.s, lookup, lang);
  const cargo = groupRefs(contents.c, lookup, lang);
  const empty = !fixed.length && !slotted.length && !cargo.length;
  // + puts one more of the item wherever the inventory list would put it in this pouch
  const more = (ref: string) => {
    if (!editable) return undefined;
    const where = placeFor(row, ref, lookup);
    return where ? () => onContents(withOne(row, ref, where)) : null;
  };
  return (
    <div className="flex flex-col gap-2 min-w-0">
      {heading && (
        <div className="flex items-baseline gap-2 text-[11px] leading-[16.5px] text-white/40 min-w-0">
          <span className="flex-1 min-w-0 truncate">{heading}</span>
          {showVolume && c.bag && (
            <span className="shrink-0 tabular-nums" title={t("Volume used / capacity, cm³")}>
              {Math.round(row.usedVolume)} / {Math.round(c.bag.volume)} {t("cm³")}
            </span>
          )}
        </div>
      )}
      {fixed.map((l) => (
        <Row key={`f:${l.ref}`} line={l} sub={t("Comes with the gear")} />
      ))}
      {slotted.map((l) => (
        <Row
          key={`s:${l.ref}`}
          line={l}
          sub={t("In its own slot")}
          onRemove={editable ? () => onContents({ c: contents.c, s: withoutOne(contents.s, l.ref) }) : undefined}
          onAdd={more(l.ref)}
        />
      ))}
      {cargo.map((l) => (
        <Row
          key={`c:${l.ref}`}
          line={l}
          onRemove={editable ? () => onContents({ c: withoutOne(contents.c, l.ref), s: contents.s }) : undefined}
          onAdd={more(l.ref)}
        />
      ))}
      {empty && <div className="text-[11px] text-white/30">{t("Empty")}</div>}
    </div>
  );
}

/** A piece that carries things: its header (the piece, swap / remove) and every pocket and pouch on it. */
function GearCard({
  caption,
  line,
  changed,
  rows,
  lookup,
  editable,
  selected,
  selectable,
  onSelect,
  onSwap,
  onClear,
  onContents,
  onEmpty,
  zone,
}: {
  caption: string;
  line: KitLine | null;
  changed?: boolean;
  rows: KitContainerCheck[];
  lookup: KitLookup;
  editable: boolean;
  selected: boolean;
  /** something from the list still fits into one of its pouches */
  selectable: boolean;
  onSelect: () => void;
  onSwap?: () => void;
  onClear?: () => void;
  onContents: (row: KitContainerCheck, next: { c: string[]; s: string[] }) => void;
  /** takes everything out of every pocket and pouch */
  onEmpty: () => void;
  zone?: DropZone;
}) {
  const t = useT();
  const lang = useLang();
  const bags = rows.filter((r) => r.container.bag);
  const used = bags.reduce((n, r) => n + r.usedVolume, 0);
  const cap = bags.reduce((n, r) => n + r.container.bag!.volume, 0);
  const removable = rows.reduce((n, r) => n + r.contents.c.length + r.contents.s.length, 0);
  const issues = rows.some((r) => r.issues.length);
  // the piece's own pockets need no heading when they are all there is
  const isRoot = (r: KitContainerCheck) => r.container.path.split("/").length <= 2;
  const refused = zone?.verdict === "no" && zone.hovered;
  return (
    <div
      {...PICK}
      {...zoneHandlers(zone)}
      onClick={selectable ? onSelect : undefined}
      className={`rounded-[8px] bg-[#14181a] p-[12px] flex flex-col gap-[10px] break-inside-avoid mb-4 border transition-colors ${selectable ? "cursor-pointer" : ""} ${
        issues ? "border-[#f26f63]/70" : selected ? "border-[#f4db50]" : selectable ? "border-transparent hover:border-white/15" : "border-transparent"
      } ${zoneClass(zone)}`}
    >
      <SlotCard bare caption={refused ? `${caption} · ${t("won't fit here")}` : caption} line={line} changed={changed} onSwap={onSwap} onClear={onClear} />
      {cap > 0 && (
        <>
          <CapacityBar used={used} max={cap} />
          <div className="flex items-center justify-between gap-2 text-[11px] leading-[16.5px] text-white/40">
            <span className="tabular-nums" title={t("Volume used / capacity, cm³")}>
              {Math.round(used)} / {Math.round(cap)} {t("cm³")}
            </span>
            {editable && removable > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEmpty();
                }}
                className="underline underline-offset-2 hover:text-white transition-colors"
              >
                {t("Take everything out")}
              </button>
            )}
          </div>
        </>
      )}
      {issues && <div className="text-[11px] text-[#f26f63]">{t("These contents no longer fit — remove something.")}</div>}
      {rows.map((r) => (
        <ContainerSection
          key={r.container.path}
          row={r}
          heading={rows.length > 1 || !isRoot(r) ? kitItemName(lookup(r.container.item), r.container.item, lang) : undefined}
          showVolume={bags.length > 1}
          lookup={lookup}
          editable={editable}
          onContents={(next) => onContents(r, next)}
        />
      ))}
    </div>
  );
}

/** A draggable row of the inventory list. onUse = what a click does (absent = drag only). */
function ListRow({
  entry,
  name,
  sub,
  onUse,
  useLabel,
  current,
  onDragStart,
  onDragEnd,
}: {
  entry: Entry;
  name: string;
  sub: string;
  onUse?: () => void;
  useLabel?: string;
  current?: boolean;
  onDragStart: (entry: Entry) => void;
  onDragEnd: () => void;
}) {
  const t = useT();
  return (
    <div
      role={onUse ? "button" : undefined}
      tabIndex={onUse ? 0 : undefined}
      aria-label={onUse ? `${useLabel}: ${name}` : undefined}
      aria-pressed={current || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData("text/plain", name);
        onDragStart(entry);
      }}
      onDragEnd={onDragEnd}
      onClick={onUse}
      onKeyDown={(e) => {
        if (onUse && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onUse();
        }
      }}
      title={onUse ? undefined : t("Drag it onto the loadout")}
      className={`group w-full text-left rounded-[6px] transition-colors p-1 flex items-center gap-2 min-w-0 select-none cursor-grab active:cursor-grabbing ${
        current ? "bg-[#2e3439] ring-1 ring-inset ring-[#f4db50]/60" : "hover:bg-[#2e3439]"
      }`}
    >
      <Thumb refStr={entry.ref} />
      <div className="flex-1 min-w-0">
        <div className="text-[12px] leading-[18px] text-white truncate" title={name}>
          {name}
        </div>
        <div className="text-[11px] leading-[16.5px] text-white/40 truncate tabular-nums">{sub}</div>
      </div>
      {current && <span className="shrink-0 text-[11px] text-[#f4db50] mr-1">{t("Current")}</span>}
      {onUse && !current && (
        <span className="shrink-0 mr-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
          <PlusGlyph />
        </span>
      )}
    </div>
  );
}

/** The two filters above the item list: mod and item type. */
function Filters({
  sources,
  source,
  onSource,
  categories,
  category,
  onCategory,
}: {
  sources: { id: string; label: string }[];
  source: string | null;
  onSource: (id: string | null) => void;
  categories: string[];
  category: string;
  onCategory: (c: string) => void;
}) {
  const t = useT();
  return (
    <div className="flex gap-2 shrink-0">
      <SelectInput
        aria-label={t("Mod")}
        value={source ?? "*"}
        onChange={(e) => onSource(e.target.value === "*" ? null : e.target.value)}
        className="!h-[36px] min-w-0 flex-1 truncate"
      >
        <option value="*">{t("All mods")}</option>
        {sources.map((s) => (
          <option key={s.id || "base"} value={s.id}>
            {s.label}
          </option>
        ))}
      </SelectInput>
      <SelectInput aria-label={t("Item type")} value={category} onChange={(e) => onCategory(e.target.value)} className="!h-[36px] min-w-0 flex-1 truncate">
        <option value="">{t("All item types")}</option>
        {categories.map((c) => (
          <option key={c} value={c}>
            {t(c)}
          </option>
        ))}
      </SelectInput>
    </div>
  );
}

/** The global inventory list: everything the set offers. With a card selected, a click adds the row to it
 * when it fits; every row can be dragged onto the loadout either way. */
function ItemList({
  entries,
  rows,
  lookup,
  slotNames,
  sourceLabel,
  onAdd,
  onDragStart,
  onDragEnd,
}: {
  entries: Entry[];
  /** the selected card's pockets and pouches; null = nothing selected (the list only drags) */
  rows: KitContainerCheck[] | null;
  lookup: KitLookup;
  /** "#slot" / "@slot" → its label, for rows that go into a slot */
  slotNames: (key: string) => string;
  sourceLabel: (id: string) => string;
  onAdd: (row: KitContainerCheck, ref: string, where: "c" | "s") => void;
  onDragStart: (entry: Entry) => void;
  onDragEnd: () => void;
}) {
  const t = useT();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [source, setSource] = useState<string | null>(null);
  const [fitsOnly, setFitsOnly] = useState(false);

  const categories = useMemo(() => [...new Set(entries.map((n) => n.category))], [entries]);
  const sources = useMemo(() => {
    const ids = [...new Set(entries.map((n) => n.source))].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : sourceLabel(a).localeCompare(sourceLabel(b))));
    return ids.map((id) => ({ id, label: sourceLabel(id) }));
  }, [entries, sourceLabel]);
  const placed = useMemo(() => entries.map((n) => ({ entry: n, place: rows && n.item ? placeInCard(rows, n.ref, lookup) : null })), [entries, rows, lookup]);
  const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
  const hideMisfits = fitsOnly && !!rows;
  const shown = placed.filter(
    (f) =>
      (!hideMisfits || f.place) &&
      (!category || f.entry.category === category) &&
      (source === null || f.entry.source === source) &&
      tokens.every((tok) => f.entry.name.toLowerCase().includes(tok) || f.entry.ref.toLowerCase().includes(tok)),
  );
  const fitting = placed.reduce((n, f) => n + (f.place ? 1 : 0), 0);
  const subOf = (e: Entry, where: "s" | "c" | null) => {
    const kg = `${fmtKg(carriedWeight(e.item ?? lookup(e.ref)))} ${t("kg")}`;
    if (where === "s") return `${t("In its own slot")} · ${kg}`;
    // a piece that goes into a slot names the slot; one that is also loose cargo (a grenade) keeps its volume
    if (e.swaps.size) return `${[...new Set([...e.swaps.keys()].map(slotNames))].join(", ")}${e.item ? ` · ${Math.round(carriedVolume(e.item))} ${t("cm³")}` : ""} · ${kg}`;
    return `${Math.round(carriedVolume(e.item))} ${t("cm³")} · ${kg}`;
  };

  return (
    <>
      <div className="flex flex-col gap-2 shrink-0">
        <Filters sources={sources} source={source} onSource={setSource} categories={categories} category={category} onCategory={setCategory} />
        <TextInput type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search items…")} className="!h-[36px] w-full" />
        {rows && (
          <div className="flex items-center gap-2 py-2">
            <Toggle checked={fitsOnly} onChange={setFitsOnly} ariaLabel={t("Only what fits the selected container")} />
            <button type="button" onClick={() => setFitsOnly(!fitsOnly)} className="min-w-0 truncate text-[11px] leading-[16.5px] text-white text-left">
              {t("Only what fits the selected container")} <span className="text-white/40 tabular-nums">({fitting})</span>
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 overflow-y-auto min-h-0 ts-thin-scrollbar -mx-1 px-1">
        {shown.slice(0, LIST_CAP).map(({ entry, place }) => (
          <ListRow
            key={entry.ref}
            entry={entry}
            name={entry.name}
            sub={subOf(entry, place?.where ?? null)}
            useLabel={t("Add item")}
            onUse={place ? () => onAdd(place.row, entry.ref, place.where) : undefined}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
        ))}
        {shown.length > LIST_CAP && (
          <div className="text-[11px] text-white/40 py-2 text-center">{t("Showing {n} of {m}. Search to narrow the list.").replace("{n}", String(LIST_CAP)).replace("{m}", String(shown.length))}</div>
        )}
        {shown.length === 0 && (
          <div className="text-[12px] text-white/40 py-4 text-center">{hideMisfits && fitting === 0 ? t("Nothing else fits here.") : t("No matching items")}</div>
        )}
      </div>
    </>
  );
}

/** Inventory list for a worn or weapon slot: what the slot can hold instead. */
function SwapList({
  slotKey,
  current,
  entries,
  lookup,
  kitNames,
  weapon,
  ownFactions,
  allowEmpty,
  onPick,
  onDragStart,
  onDragEnd,
}: {
  /** "#slot" / "@slot" */
  slotKey: string;
  current: string;
  /** the slot can be left empty */
  allowEmpty: boolean;
  entries: Entry[];
  lookup: KitLookup;
  kitNames: Map<string, string>;
  /** a weapon slot: the weapon's weight with what is mounted on it */
  weapon: boolean;
  /** faction keys whose arsenal pieces are listed before the rest of the pool */
  ownFactions: string[];
  onPick: (option: KitGearOption) => void;
  onDragStart: (entry: Entry) => void;
  onDragEnd: () => void;
}) {
  const t = useT();
  const [search, setSearch] = useState("");
  // order: what kits of the faction carry, then the faction's own arsenal pieces, then the rest of the pool
  const rows = useMemo(() => {
    const rank = (o: KitGearOption) => {
      if (o.kits > 0) return 0;
      const of = (arsenalPoolByRef.get(o.ref) as { factions?: string[] } | undefined)?.factions ?? [];
      return ownFactions.some((f) => of.includes(f)) ? 1 : 2;
    };
    const mine = entries.flatMap((entry) => {
      const o = entry.swaps.get(slotKey);
      return o ? [{ entry, o }] : [];
    });
    return [0, 1, 2].flatMap((n) => mine.filter((r) => rank(r.o) === n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, slotKey, ownFactions.join("|")]);
  const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter((r) => tokens.every((tok) => r.entry.name.toLowerCase().includes(tok) || r.entry.ref.toLowerCase().includes(tok)));
  const source = (o: KitGearOption) => {
    if (!o.from) return t("From the arsenal");
    const first = kitNames.get(o.from) ?? basename(o.from).replace(/_/g, " ");
    return t(weapon ? "As carried by {kit}" : "As worn by {kit}").replace("{kit}", o.kits > 1 ? `${first} +${o.kits - 1}` : first);
  };
  return (
    <>
      {rows.length > 8 && (
        <TextInput type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search items…")} className="!h-[36px] w-full shrink-0" />
      )}
      <div className="flex flex-col gap-1 overflow-y-auto min-h-0 ts-thin-scrollbar -mx-1 px-1">
        {/* "Nothing" comes first: at the end of a few hundred pieces nobody finds it */}
        {allowEmpty && (tokens.length === 0 || t("Nothing").toLowerCase().includes(search.trim().toLowerCase())) && (
          <button
            type="button"
            aria-pressed={current === ""}
            onClick={() => onPick({ ref: "", kits: 0 })}
            className={`w-full text-left rounded-[6px] transition-colors p-1 flex items-center gap-2 min-w-0 ${
              current === "" ? "bg-[#2e3439] ring-1 ring-inset ring-[#f4db50]/60" : "hover:bg-[#2e3439]"
            }`}
          >
            <span className="shrink-0 rounded-[4px] border border-dashed border-white/30" style={{ width: 40, height: 30 }} />
            <span className="flex-1 min-w-0 text-[12px] text-white">{t("Nothing")}</span>
            {current === "" && <span className="shrink-0 text-[11px] text-[#f4db50] mr-1">{t("Current")}</span>}
          </button>
        )}
        {shown.slice(0, LIST_CAP).map(({ entry, o }) => {
          const item = lookup(entry.ref);
          return (
            <ListRow
              key={entry.ref}
              entry={entry}
              name={entry.name}
              sub={`${fmtKg(weapon ? carriedWeight(item) : Math.max(0, item?.w ?? 0))} ${t("kg")} · ${source(o)}`}
              current={entry.ref === current}
              useLabel={t("Change")}
              onUse={() => onPick(o)}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            />
          );
        })}
        {shown.length > LIST_CAP && (
          <div className="text-[11px] text-white/40 py-2 text-center">{t("Showing {n} of {m}. Search to narrow the list.").replace("{n}", String(LIST_CAP)).replace("{m}", String(shown.length))}</div>
        )}
        {shown.length === 0 && tokens.length > 0 && <div className="text-[12px] text-white/40 py-4 text-center">{t("No matching items")}</div>}
      </div>
    </>
  );
}

/** The left panel's heading: what the list acts on, with × to deselect it. */
function PanelHeading({ eyebrow, title, onClose, children }: { eyebrow?: string; title: string; onClose?: () => void; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="shrink-0 flex flex-col gap-1">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          {eyebrow && <div className="text-[10px] leading-[12.5px] uppercase tracking-[0.4px] text-[#f4db50]">{eyebrow}</div>}
          <h2 className="font-slab text-[16px] leading-[24px] font-medium text-white truncate">{title}</h2>
        </div>
        {onClose && (
          <button
            type="button"
            aria-label={t("Deselect")}
            title={t("Deselect")}
            onClick={onClose}
            className="size-[28px] shrink-0 -mr-1 flex items-center justify-center rounded-[4px] text-white/60 hover:text-white hover:bg-[#2e3439] transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M1 1l10 10M11 1 1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** One loadout: the inventory panel on the left, the kit on the right. Keyed by kit, so a switch starts clean. */
function LoadoutEditor({
  file,
  pool,
  faction,
  kitRef,
  kitName,
  seats,
  edit: stored,
  onEdit,
  tabs,
}: {
  file: KitFile;
  pool: KitItem[] | null;
  faction: string;
  kitRef: string;
  kitName: string;
  seats: number;
  edit: KitEdit | undefined;
  onEdit: (next: KitEdit | undefined) => void;
  /** the loadout tabs, shown at the top of the loadout panel */
  tabs: ReactNode;
}) {
  const t = useT();
  const lang = useLang();
  // nothing is selected at first: the list only drags until a card or slot is picked
  const [picked, setPicked] = useState<Target | null>(null);

  // Esc deselects
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPicked(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const lookup = useMemo(() => kitLookup(file, pool ?? []), [file, pool]);
  // what the stored edit still means with the mods enabled now: items of a mod that was switched off are
  // left out (and stay out once the loadout is edited again)
  const edit = useMemo(() => (pool ? pruneKitEdit(file, kitRef, stored, lookup) : stored), [file, kitRef, stored, lookup, pool]);
  const view = useMemo(() => buildKitView(file, kitRef, lang, edit), [file, kitRef, lang, edit]);
  // worn and weapon slots as they are now, and what each could hold instead
  const gear = useMemo(() => kitGear(file, kitRef, edit) ?? [], [file, kitRef, edit]);
  const gearOptions = useMemo(() => new Map(kitGearOptions(file, kitRef)?.map((g) => [g.slot, g.options]) ?? []), [file, kitRef]);
  // the grenade and smoke slots are left out on purpose: they are never edited here
  const weapons = useMemo(() => (kitWeapons(file, kitRef, edit) ?? []).filter((w) => !isFixedWeaponSlot(w.slot)), [file, kitRef, edit]);
  const weaponOptions = useMemo(
    () => new Map(kitWeaponOptions(file, kitRef)?.filter((w) => !isFixedWeaponSlot(w.slot)).map((w) => [w.slot, w.options]) ?? []),
    [file, kitRef],
  );
  const kitNames = useMemo(() => {
    const out = new Map<string, string>();
    for (const set of Object.values(FACTIONS[faction]?.loadoutSets ?? {})) for (const l of set) if (!out.has(l.prefab)) out.set(l.prefab, l.name);
    return out;
  }, [faction]);
  const ownFactions = useMemo(() => [faction, FACTIONS[faction]?.aliasOf].filter((f): f is string => !!f), [faction]);
  const factionMod = useMemo(() => factionMeta(faction).mod ?? (FACTIONS[faction]?.aliasOf ? (factionMeta(FACTIONS[faction].aliasOf!).mod ?? "") : ""), [faction]);
  const sourceLabel = useMemo(
    () => (id: string) => (id === "" ? t("Base game") : id === "core" ? CORE_ADDONS.map((a) => a.label).join(", ") : (MODS[id]?.label ?? EQUIPMENT_MODS[id]?.label ?? id)),
    [t],
  );
  const check = useMemo(() => checkKit(file, kitRef, edit, lookup), [file, kitRef, edit, lookup]);
  const editable = !!pool && kitEditable(file, kitRef);
  const slotLabel = (slot: string) => (SLOT_LABELS[slot] ? t(SLOT_LABELS[slot]) : humanizeSlot(slot));
  const weaponLabel = (slot: string) => t(WEAPON_LABELS[WEAPON_SLOTS[slot]?.kind ?? ""] ?? "Weapon");
  const equipmentSlots = useMemo(() => kitEquipment(file, kitRef, edit) ?? [], [file, kitRef, edit]);
  const equipmentOptions = useMemo(() => new Map(kitEquipmentOptions(file, kitRef)?.map((x) => [x.slot, x.options]) ?? []), [file, kitRef]);
  const equipmentLabel = (slot: string) => (EQUIPMENT_SLOTS[slot] ? t(EQUIPMENT_LABELS[EQUIPMENT_SLOTS[slot].kind]) : t("Equipment"));
  const slotNames = (key: string) => (key[0] === "#" ? weaponLabel(key.slice(1)) : key[0] === "%" ? equipmentLabel(key.slice(1)) : slotLabel(key.slice(1)));
  // one description per kind of slot, so the panel and the rows treat the three alike
  const families: Record<SlotKind, { key: (slot: string) => string; slots: typeof gear; options: typeof gearOptions; label: (slot: string) => string; hint: string; swap: (slot: string, option: KitGearOption) => KitEdit | undefined }> = {
    gear: { key: gearKey, slots: gear, options: gearOptions, label: slotLabel, hint: t("What it held stays when it still fits. Otherwise the new piece comes packed as its owner carries it."), swap: (slot, option) => withGearSwap(file, kitRef, edit, slot, option, lookup) },
    weapon: { key: weaponKey, slots: weapons, options: weaponOptions, label: weaponLabel, hint: t("Only the weapon changes. Magazines and rounds in the pouches stay as they are."), swap: (slot, option) => withWeaponSwap(file, kitRef, edit, slot, option) },
    equipment: { key: equipmentKey, slots: equipmentSlots, options: equipmentOptions, label: equipmentLabel, hint: "", swap: (slot, option) => withEquipmentSwap(file, kitRef, edit, slot, option) },
  };

  // The inventory list: every item of the set's pool (for containers) plus every weapon and worn piece
  // some slot of this kit can take.
  const entries = useMemo(() => {
    const byRef = new Map<string, Entry>();
    const entry = (ref: string, fallback: string) => {
      let e = byRef.get(ref);
      if (!e) {
        e = {
          ref,
          name: kitItemName(lookup(ref), ref, lang),
          category: (arsenalPoolByRef.get(ref) as { category?: string } | undefined)?.category ?? fallback,
          source: sourceOf(ref, factionMod),
          swaps: new Map(),
        };
        byRef.set(ref, e);
      }
      return e;
    };
    for (const item of pool ?? []) entry(item.r, "Other").item = item;
    for (const [slot, options] of weaponOptions) for (const o of options) if (o.ref) entry(o.ref, "Weapons").swaps.set(weaponKey(slot), o);
    for (const [slot, options] of gearOptions) for (const o of options) if (o.ref) entry(o.ref, GEAR_CATEGORY[slot] ?? "Clothing").swaps.set(gearKey(slot), o);
    for (const [slot, options] of equipmentOptions) for (const o of options) if (o.ref) entry(o.ref, "Equipment").swaps.set(equipmentKey(slot), o);
    // pieces the game gives one name (a rifle and the same rifle with a scope) get the part of the prefab
    // file name that tells them apart
    const byName = new Map<string, Entry[]>();
    for (const e of byRef.values()) if (e.swaps.size) byName.set(e.name, [...(byName.get(e.name) ?? []), e]);
    const tokensOf = (ref: string) => basename(ref).split("_").filter(Boolean);
    for (const twins of byName.values()) {
      if (twins.length < 2) continue;
      const shared = tokensOf(twins[0].ref).filter((tok) => twins.every((x) => tokensOf(x.ref).includes(tok)));
      for (const e of twins) {
        const own = tokensOf(e.ref).filter((tok) => !shared.includes(tok));
        if (own.length) e.name = `${e.name} (${own.join(" ")})`;
      }
    }
    return [...byRef.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }, [pool, weaponOptions, gearOptions, equipmentOptions, lookup, lang, factionMod]);

  // drag and drop: the row being dragged and the place under the cursor
  const [dragging, setDragging] = useState<Entry | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const endDrag = () => {
    setDragging(null);
    setHover(null);
  };
  const zoneFor = (id: string, accepts: boolean, drop: () => void): DropZone | undefined =>
    dragging
      ? {
          verdict: accepts ? "ok" : "no",
          hovered: hover === id,
          onOver: (e) => {
            // only a place that takes the row is a drop target; the others just say so
            if (accepts) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
            if (hover !== id) setHover(id);
          },
          onLeave: (e) => {
            if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setHover((h) => (h === id ? null : h));
          },
          onDrop: (e) => {
            e.preventDefault();
            if (accepts) drop();
            endDrag();
          },
        }
      : undefined;

  const rows = useMemo(() => check?.containers ?? [], [check]);
  const sumWeight = (refs: string[]) => refs.reduce((n, ref) => n + carriedWeight(lookup(ref)), 0);
  // the harvested total already counts the game's contents; swap in the edited ones
  const delta = rows.reduce((n, r) => {
    const base = baselineContents(r.container);
    return n + sumWeight([...r.contents.c, ...r.contents.s]) - sumWeight([...base.c, ...base.s]);
  }, 0);
  const carried = rows.reduce(
    (n, r) => n + r.contents.c.length + r.contents.s.length + r.container.slots.filter((s) => s.item && s.prefilled).length + (r.container.bag?.fixed.length ?? 0),
    0,
  );
  const edited = !!edit && Object.keys(edit).length > 0;
  const setContents = (row: KitContainerCheck, next: { c: string[]; s: string[] }) =>
    onEdit(withContainerEdit(edit, row.container.path, baselineContents(row.container), next));
  // containers something from the pool still fits into (a container that is empty AND can never take
  // anything — an assembled vest's root — is not shown at all)
  const addable = useMemo(() => {
    const out = new Set<string>();
    if (!editable || !pool) return out;
    for (const r of rows) if (pool.some((it) => placeFor(r, it.r, lookup))) out.add(r.container.path);
    return out;
  }, [editable, pool, rows, lookup]);
  const hasContents = (r: KitContainerCheck) => r.contents.c.length + r.contents.s.length + r.container.slots.filter((s) => s.item && s.prefilled).length + (r.container.bag?.fixed.length ?? 0) > 0;
  // every pocket and pouch of a piece goes on that piece's card
  const groups = useMemo(() => {
    const out = new Map<string, KitContainerCheck[]>();
    for (const r of rows) {
      if (!(hasContents(r) || r.container.bag || addable.has(r.container.path))) continue;
      out.set(r.container.wornSlot, [...(out.get(r.container.wornSlot) ?? []), r]);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, addable]);
  const cardSlots = useMemo(() => {
    const slots = [...new Set([...gear.map((g) => g.slot).filter((s) => ALWAYS_CARD.has(s) || groups.has(s)), ...groups.keys()])];
    return slots.sort((a, b) => indexIn(CARD_SLOTS, a) - indexIn(CARD_SLOTS, b));
  }, [gear, groups]);
  const cardTakes = (slot: string) => (groups.get(slot) ?? []).some((r) => addable.has(r.container.path));
  const emptyCard = (slot: string) => {
    let next = edit;
    for (const r of groups.get(slot) ?? []) next = withContainerEdit(next, r.container.path, baselineContents(r.container), { c: [], s: [] });
    onEdit(next);
  };

  // The target the inventory panel acts on: what the user picked while it still exists (a gear swap
  // replaces the pouches on that piece).
  const target: Target | null = (() => {
    if (!editable || !picked) return null;
    if (picked.kind === "card") return cardTakes(picked.slot) ? picked : null;
    return families[picked.kind].slots.some((x) => x.slot === picked.slot) ? picked : null;
  })();
  const targetRows = target?.kind === "card" ? (groups.get(target.slot) ?? []).filter((r) => addable.has(r.container.path)) : null;
  const isTarget = (kind: Target["kind"], slot: string) => !!target && target.kind === kind && target.slot === slot;
  // a click on an empty part of the loadout deselects
  const deselectOnBackground = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest("[data-pick], button, a, input, select")) setPicked(null);
  };

  // what one worn / weapon / equipment slot shows and does
  const slotProps = (kind: SlotKind, slot: string, held: KitLine | null) => {
    const fam = families[kind];
    const options = fam.options.get(slot) ?? [];
    const swappable = editable && options.length > 1;
    const option = dragging?.swaps.get(fam.key(slot));
    return {
      line: held,
      changed: fam.slots.find((x) => x.slot === slot)?.swapped,
      selected: isTarget(kind, slot),
      onSwap: swappable ? () => setPicked({ kind, slot }) : undefined,
      onClear: editable && held && options.some((o) => o.ref === "") ? () => onEdit(fam.swap(slot, { ref: "", kits: 0 })) : undefined,
      zone: zoneFor(fam.key(slot), !!option, () => option && onEdit(fam.swap(slot, option))),
    };
  };
  const shownSlot = (kind: SlotKind, slot: string, held: boolean) =>
    held || (editable && (families[kind].options.get(slot)?.length ?? 0) > 1) || !!families[kind].slots.find((x) => x.slot === slot)?.swapped;
  const listGear = gear
    .filter((g) => !cardSlots.includes(g.slot))
    .sort((a, b) => indexIn(LIST_ORDER, a.slot) - indexIn(LIST_ORDER, b.slot))
    .filter((g) => shownSlot("gear", g.slot, !!view?.gear.find((x) => x.slot === g.slot)));
  const listEquipment = equipmentSlots.filter((x) => shownSlot("equipment", x.slot, !!view?.equipment.find((e) => e.slot === x.slot)));
  const otherEquipment = view?.equipment.filter((e) => !EQUIPMENT_SLOTS[e.slot]) ?? [];

  return (
    <div className="flex-1 min-h-0 flex gap-4 max-md:flex-col">
      {/* ---- inventory panel ---- */}
      <aside className="w-[360px] shrink-0 max-md:w-auto max-md:order-last max-md:max-h-[45dvh] max-md:p-3 bg-[#202427] rounded-[12px] p-4 flex flex-col gap-3 min-h-0">
        {!editable && (
          <>
            <PanelHeading title={t("Inventory")} />
            <div className="text-[12px] text-white/40">{pool ? t("This loadout can only be viewed.") : t("Loading…")}</div>
          </>
        )}
        {editable && (!target || target.kind === "card") && (
          <>
            {target?.kind === "card" ? (
              <PanelHeading
                eyebrow={t("Add to")}
                title={(() => {
                  const ref = gear.find((g) => g.slot === target.slot)?.ref;
                  return ref ? kitItemName(lookup(ref), ref, lang) : slotLabel(target.slot);
                })()}
                onClose={() => setPicked(null)}
              />
            ) : (
              <PanelHeading title={t("Inventory")}>
                <div className="text-[11px] leading-[16px] text-white/40">{t("Drag items onto the loadout, or select a card to add them with a click.")}</div>
              </PanelHeading>
            )}
            <ItemList
              entries={entries}
              rows={targetRows}
              lookup={lookup}
              slotNames={slotNames}
              sourceLabel={sourceLabel}
              onAdd={(row, ref, where) => setContents(row, withOne(row, ref, where))}
              onDragStart={setDragging}
              onDragEnd={endDrag}
            />
          </>
        )}
        {editable && target && target.kind !== "card" && (
          <>
            <PanelHeading eyebrow={t("Change")} title={families[target.kind].label(target.slot)} onClose={() => setPicked(null)}>
              {families[target.kind].hint && <div className="text-[11px] leading-[16px] text-white/40">{families[target.kind].hint}</div>}
            </PanelHeading>
            <SwapList
              key={`${target.kind}:${target.slot}`}
              weapon={target.kind !== "gear"}
              slotKey={families[target.kind].key(target.slot)}
              current={families[target.kind].slots.find((x) => x.slot === target.slot)?.ref ?? ""}
              entries={entries}
              allowEmpty={(families[target.kind].options.get(target.slot) ?? []).some((o) => o.ref === "")}
              lookup={lookup}
              kitNames={kitNames}
              ownFactions={ownFactions}
              onPick={(option) => onEdit(families[target.kind].swap(target.slot, option))}
              onDragStart={setDragging}
              onDragEnd={endDrag}
            />
          </>
        )}
      </aside>

      {/* ---- the loadout ---- */}
      <section
        onClick={deselectOnBackground}
        className="flex-1 min-w-0 min-h-0 bg-[#202427] rounded-[12px] p-4 max-md:p-3 flex flex-col gap-4 overflow-y-auto ts-thin-scrollbar"
      >
        {tabs}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <p className="shrink-0 max-w-[50%] truncate text-[14px] leading-[21px] font-bold text-white">
            {kitName}
            {edited && <span className="font-normal text-[#f4db50]"> ({t("Modified")})</span>}
          </p>
          {view && <span className="shrink-0 w-px h-[14px] bg-[#2e3439]" aria-hidden />}
          <p className="flex-1 min-w-0 truncate text-[12px] text-white/60 tabular-nums">
            {view && (
              <>
                {t("Total weight")} {fmtKg(view.totalWeight + delta)} {t("kg")} · {t("{n} carried items").replace("{n}", String(carried))}
                {editable && ` · ${t("Changes apply to every seat with this loadout ({n}).").replace("{n}", String(seats))}`}
                {!editable && ` · ${t("As the game spawns this loadout. Read from the engine on {date}.").replace("{date}", file.harvested)}`}
              </>
            )}
          </p>
          {edited && editable && (
            <button type="button" onClick={() => onEdit(undefined)} className="shrink-0 text-[12px] text-white hover:text-[#f4db50] transition-colors">
              {t("Reset to default")}
            </button>
          )}
        </div>

        {!view && <div className="text-[12px] text-white/60 py-6 text-center">{t("No kit data for this loadout yet.")}</div>}

        {view && (
          <>
            {/* weapons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0">
              {weapons.map((w) => {
                const held = view.weapons.find((x) => x.slot === w.slot);
                return (
                  <SlotCard
                    key={w.slot}
                    caption={weaponLabel(w.slot)}
                    title={held?.attachments.length ? held.attachments.map((a) => (a.count > 1 ? `${a.count} × ${a.name}` : a.name)).join(" · ") : undefined}
                    {...slotProps("weapon", w.slot, held?.item ?? null)}
                  />
                );
              })}
            </div>

            <div className="flex flex-col xl:flex-row gap-4 xl:items-start">
              {/* worn slots that carry nothing, and the character's own equipment slots */}
              {(listGear.length > 0 || listEquipment.length > 0 || otherEquipment.length > 0) && (
                <div className="xl:w-[320px] xl:shrink-0 rounded-[8px] bg-[#14181a] flex flex-col">
                  {listGear.map((g) => (
                    <SlotCard key={g.slot} caption={slotLabel(g.slot)} {...slotProps("gear", g.slot, view.gear.find((x) => x.slot === g.slot)?.item ?? null)} />
                  ))}
                  {listEquipment.map((x) => (
                    <SlotCard key={x.slot} caption={equipmentLabel(x.slot)} {...slotProps("equipment", x.slot, view.equipment.find((e) => e.slot === x.slot)?.item ?? null)} />
                  ))}
                  {otherEquipment.map((e) => (
                    <SlotCard key={e.slot} caption={t("Equipment")} line={e.item} />
                  ))}
                </div>
              )}
              {/* one card per piece that carries things */}
              <div className="flex-1 min-w-0" style={{ columns: "320px 3", columnGap: 16 }}>
                {cardSlots.map((slot) => {
                  const cardRows = groups.get(slot) ?? [];
                  const held = view.gear.find((x) => x.slot === slot)?.item ?? null;
                  const p = slotProps("gear", slot, held);
                  const option = dragging?.swaps.get(gearKey(slot));
                  const place = dragging?.item && editable ? placeInCard(cardRows, dragging.ref, lookup) : null;
                  return (
                    <GearCard
                      key={slot}
                      caption={slotLabel(slot)}
                      line={held}
                      changed={p.changed}
                      rows={cardRows}
                      lookup={lookup}
                      editable={editable}
                      selected={isTarget("card", slot) || isTarget("gear", slot)}
                      selectable={editable && cardTakes(slot)}
                      onSelect={() => setPicked({ kind: "card", slot })}
                      onSwap={p.onSwap}
                      onClear={p.onClear}
                      onContents={setContents}
                      onEmpty={() => emptyCard(slot)}
                      zone={zoneFor(`card:${slot}`, !!place || !!option, () => {
                        if (place) {
                          setContents(place.row, withOne(place.row, dragging!.ref, place.where));
                          setPicked({ kind: "card", slot });
                        } else if (option) onEdit(withGearSwap(file, kitRef, edit, slot, option, lookup));
                      })}
                    />
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** The loadouts the mission's seats use, in roster order: [{ ref, seats }]. */
export function missionLoadouts(m: Mission): { ref: string; seats: number }[] {
  const out = new Map<string, number>();
  for (const g of m.groups) for (const s of g.slots ?? []) if (s.loadout) out.set(s.loadout, (out.get(s.loadout) ?? 0) + 1);
  return [...out].map(([ref, seats]) => ({ ref, seats }));
}

export default function LoadoutsView({
  mission,
  kitRef,
  onKit,
  onEdit,
  onOpenPlayers,
  dockRight,
}: {
  mission: Mission;
  /** the tab's number badge (kept for the caller; the view no longer shows a step header) */
  stepNum?: string;
  /** the loadout being edited; null or one no seat uses any more = the first */
  kitRef: string | null;
  onKit: (ref: string) => void;
  onEdit: (kitRef: string, next: KitEdit | undefined) => void;
  onOpenPlayers: () => void;
  /** leave room for the Build Together panel docked on the right (desktop) */
  dockRight?: boolean;
}) {
  const t = useT();
  const faction = mission.playableFaction;
  // undefined = loading, null = this faction has no harvested data
  const [file, setFile] = useState<KitFile | null | undefined>(undefined);
  const [pool, setPool] = useState<KitItem[] | null>(null);
  // the mods ticked on the Mission tab decide whose items the loadouts can take
  const modsKey = mission.mods.join(",");
  // the enlarged thumbnail under the cursor; a scroll, a drag or a click (− can remove the hovered row
  // without a mouseleave) moves the thumb away from it
  const [preview, setPreview] = useState<ThumbPreview | null>(null);
  useEffect(() => {
    if (!preview) return;
    const hide = () => setPreview(null);
    const events = ["scroll", "dragstart", "mousedown"] as const;
    for (const ev of events) window.addEventListener(ev, hide, true);
    return () => {
      for (const ev of events) window.removeEventListener(ev, hide, true);
    };
  }, [preview]);

  useEffect(() => {
    let alive = true;
    setFile(undefined);
    setPool(null);
    loadKitData(faction, modsKey ? modsKey.split(",") : []).then((data) => {
      if (!alive) return;
      setFile(data?.file ?? null);
      setPool(data?.pool ?? null);
    });
    return () => {
      alive = false;
    };
  }, [faction, modsKey]);

  const loadouts = useMemo(() => missionLoadouts(mission), [mission]);
  const names = useMemo(() => {
    const out = new Map<string, string>();
    for (const set of Object.values(FACTIONS[faction]?.loadoutSets ?? {})) for (const l of set) if (!out.has(l.prefab)) out.set(l.prefab, l.name);
    return out;
  }, [faction]);
  const nameOf = (ref: string) => names.get(ref) ?? basename(ref).replace(/_/g, " ");
  const current = loadouts.find((l) => l.ref === kitRef) ?? loadouts[0] ?? null;
  const isEdited = (ref: string) => Object.keys(mission.kitEdits[ref] ?? {}).length > 0;

  // one tab per loadout in use
  const tabs = loadouts.length > 0 && (
    <div role="tablist" aria-label={t("Loadouts")} className="self-start max-w-full shrink-0 flex items-center gap-1 overflow-x-auto ts-thin-scrollbar rounded-[8px] bg-[#14181a] p-1">
      {loadouts.map((l) => {
        const active = current?.ref === l.ref;
        return (
          <button
            key={l.ref}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onKit(l.ref)}
            className={`relative shrink-0 h-[32px] px-3 rounded-[6px] text-[12px] leading-[20px] font-medium flex items-center gap-[6px] whitespace-nowrap transition-colors ${
              active ? "bg-[#2e3439] text-white" : "text-white/60 hover:text-white hover:bg-white/5"
            }`}
          >
            {nameOf(l.ref)}
            <span className="text-[11px] font-normal text-white/40 tabular-nums" title={t("{n} seats").replace("{n}", String(l.seats))}>
              ×{l.seats}
            </span>
            {isEdited(l.ref) && <span className="size-[6px] rounded-full bg-[#f4db50]" title={t("Edited")} />}
          </button>
        );
      })}
    </div>
  );
  const message = (body: ReactNode) => (
    <div className="flex-1 min-h-0 bg-[#202427] rounded-[12px] p-4 flex flex-col gap-4">
      {tabs}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center">{body}</div>
    </div>
  );

  return (
    <ThumbHover.Provider value={setPreview}>
    <ThumbPreviewLayer preview={preview} />
    <div
      className={`absolute left-0 top-[56px] bottom-0 max-md:bottom-[var(--mb-tabbar-h)] z-[1640] bg-[#0d0f11] p-4 max-md:p-2 flex flex-col animate-[mbFadeIn_0.2s_ease] ${
        dockRight ? "right-0 md:right-[300px]" : "right-0"
      }`}
    >
      {!current &&
        message(
          <>
            <div className="text-[13px] text-white/70 max-w-[420px]">{t("No loadouts yet. Add a squad on the Players tab, then edit what its seats carry here.")}</div>
            <GhostButton onClick={onOpenPlayers}>{t("Open Players")}</GhostButton>
          </>,
        )}
      {current && file === undefined && message(<div className="text-[12px] text-white/40">{t("Loading…")}</div>)}
      {current && file === null && message(<div className="text-[12px] text-white/60">{t("No kit data for this loadout yet.")}</div>)}
      {current && file && (
        <LoadoutEditor
          key={current.ref}
          file={file}
          pool={pool}
          faction={faction}
          kitRef={current.ref}
          kitName={nameOf(current.ref)}
          seats={current.seats}
          edit={mission.kitEdits[current.ref]}
          onEdit={(next) => onEdit(current.ref, next)}
          tabs={tabs}
        />
      )}
    </div>
    </ThumbHover.Provider>
  );
}
