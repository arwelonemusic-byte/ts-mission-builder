"use client";

// Kit view + editor (loadout editing, stages 1–4): what a loadout carries when
// the game spawns it — weapons, worn gear and every container with its
// contents and fill level — and, for kits whose harvest carries the prefab's
// entry GUIDs, editing of the items inside the containers and swapping worn
// gear or a weapon for one another kit of the faction has in the same slot.
// A weapon swap changes the weapon only: which magazines the pouches hold is
// the mission maker's call (the editor shows engine limits, not kit sense).
//
// Data = the engine harvest in /public/data/kits (lib/kits.ts); the fit rules =
// generator/kitModel.mjs. The editor can only produce contents the engine will
// accept: the item picker lists what still fits, nothing else. An edit belongs
// to the LOADOUT, so every seat using it gets the edited kit.
import { useEffect, useMemo, useState } from "react";
import {
  baselineContents,
  canAdd,
  checkKit,
  FACTIONS,
  kitGear,
  kitGearOptions,
  kitWeaponOptions,
  kitWeapons,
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
  loadKitFile,
  loadPoolItems,
  withContainerEdit,
  withGearSwap,
  withWeaponSwap,
  type KitFile,
  type KitItem,
  type KitLine,
} from "@/lib/kits";
import { arsenalPoolByRef } from "@/lib/mission";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { GhostButton, PlusIcon, TextInput, XButton } from "@/components/ui";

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
/** Weapon-slot kinds (kit model) → UI label. */
const WEAPON_LABELS: Record<string, string> = {
  primary: "Primary weapon",
  primary2: "Second weapon",
  sidearm: "Sidearm",
  grenade: "Grenade",
  throwable: "Smoke / throwable",
};
const humanizeSlot = (slot: string) => slot.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
const basename = (ref: string) => ref.split("/").pop()!.replace(/\.et$/, "");
const fmtKg = (n: number) => (n < 10 ? n.toFixed(2) : n.toFixed(1));

function Thumb({ refStr }: { refStr: string }) {
  return (
    <span
      className="relative shrink-0 rounded-[4px] overflow-hidden bg-[#0d0f11] flex items-center justify-center"
      style={{ width: 40, height: 30 }}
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

function Row({
  line,
  caption,
  sub,
  onRemove,
  onSwap,
  changed,
}: {
  line: KitLine;
  caption?: string;
  sub?: string;
  /** removes ONE of this item; absent = read-only row */
  onRemove?: () => void;
  /** opens the gear picker for this worn slot; absent = not swappable */
  onSwap?: () => void;
  /** this slot no longer holds what the loadout ships */
  changed?: boolean;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Thumb refStr={line.ref} />
      <div className="flex-1 min-w-0">
        {caption && (
          <div className={`text-[10px] uppercase tracking-[0.04em] leading-tight ${changed ? "text-[#f4db50]" : "text-white/40"}`}>{caption}</div>
        )}
        <div className="text-[12px] text-white truncate" title={line.name}>
          {line.count > 1 && <span className="text-[#f4db50] tabular-nums">{line.count} × </span>}
          {line.name}
        </div>
        {sub && (
          <div className="text-[11px] text-white/40 truncate" title={sub}>
            {sub}
          </div>
        )}
      </div>
      <span className="shrink-0 text-[11px] text-white/40 tabular-nums">
        {fmtKg(line.weight)} {t("kg")}
      </span>
      {onSwap && <SwapButton label={`${t("Change")}: ${caption ?? line.name}`} onClick={onSwap} />}
      {onRemove && (
        <button
          type="button"
          aria-label={`${t("Remove one")}: ${line.name}`}
          title={t("Remove one")}
          onClick={onRemove}
          className="size-[24px] shrink-0 flex items-center justify-center rounded-[4px] hover:bg-[#2e3439] transition-colors"
        >
          <svg width="10" height="2" viewBox="0 0 10 2" aria-hidden>
            <path d="M0 1h10" stroke="#fafafa" strokeWidth="1.6" opacity="0.8" />
          </svg>
        </button>
      )}
    </div>
  );
}

function SwapButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="size-[24px] shrink-0 flex items-center justify-center rounded-[4px] hover:bg-[#2e3439] transition-colors"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#fafafa" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" aria-hidden>
        <path d="M2 4.5h9M8.5 2l2.5 2.5L8.5 7M12 9.5H3M5.5 7 3 9.5 5.5 12" />
      </svg>
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[12px] text-white/60">{title}</h3>
      {children}
    </section>
  );
}

/** Identical prefabs collapse into "3 × …" rows, first-seen order. */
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

const withoutOne = (refs: string[], ref: string) => {
  const i = refs.indexOf(ref);
  return i < 0 ? refs : [...refs.slice(0, i), ...refs.slice(i + 1)];
};

function ContainerCard({
  row,
  slotLabel,
  lookup,
  editable,
  canAddMore,
  onContents,
  onAdd,
}: {
  row: KitContainerCheck;
  slotLabel: string;
  lookup: KitLookup;
  editable: boolean;
  canAddMore: boolean;
  onContents: (next: { c: string[]; s: string[] }) => void;
  onAdd: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const { container: c, contents } = row;
  const fixed = groupRefs([...c.slots.filter((s) => s.item && s.prefilled).map((s) => s.item!), ...(c.bag?.fixed ?? [])], lookup, lang);
  const slotted = groupRefs(contents.s, lookup, lang);
  const cargo = groupRefs(contents.c, lookup, lang);
  const empty = !fixed.length && !slotted.length && !cargo.length;
  const name = kitItemName(lookup(c.item), c.item, lang);
  return (
    <div className={`rounded-[8px] bg-[#14181a] p-2 flex flex-col gap-2 break-inside-avoid mb-2 ${row.issues.length ? "ring-1 ring-[#f26f63]/70" : ""}`}>
      <div className="flex items-baseline gap-2 min-w-0">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-[0.04em] text-white/40 leading-tight">{slotLabel}</div>
          <div className="text-[12px] text-white truncate" title={name}>
            {name}
          </div>
        </div>
        {c.bag && (
          <span className="shrink-0 text-[11px] text-white/40 tabular-nums" title={t("Volume used / capacity, cm³")}>
            {Math.round(row.usedVolume)} / {Math.round(c.bag.volume)} {t("cm³")}
          </span>
        )}
      </div>
      {c.bag && <CapacityBar used={row.usedVolume} max={c.bag.volume} />}
      {editable && contents.c.length + contents.s.length > 1 && (
        <button
          type="button"
          onClick={() => onContents({ c: [], s: [] })}
          className="self-start text-[11px] text-white/40 hover:text-white underline underline-offset-2 transition-colors"
        >
          {t("Take everything out")}
        </button>
      )}
      {row.issues.length > 0 && <div className="text-[11px] text-[#f26f63]">{t("These contents no longer fit — remove something.")}</div>}
      {fixed.map((l) => (
        <Row key={`f:${l.ref}`} line={l} sub={t("Comes with the gear")} />
      ))}
      {slotted.map((l) => (
        <Row
          key={`s:${l.ref}`}
          line={l}
          sub={t("In its own slot")}
          onRemove={editable ? () => onContents({ c: contents.c, s: withoutOne(contents.s, l.ref) }) : undefined}
        />
      ))}
      {cargo.map((l) => (
        <Row
          key={`c:${l.ref}`}
          line={l}
          onRemove={editable ? () => onContents({ c: withoutOne(contents.c, l.ref), s: contents.s }) : undefined}
        />
      ))}
      {empty && <div className="text-[11px] text-white/40">{t("Empty")}</div>}
      {editable && canAddMore && (
        <GhostButton small onClick={onAdd}>
          <PlusIcon />
          {t("Add item")}
        </GhostButton>
      )}
    </div>
  );
}

/** Lists every pool item that still fits the container; a click adds one and
 * the list re-filters. An item goes to a free fixed slot when one takes it
 * (canteen, flashlight, a typed magazine pouch), otherwise into the cargo space. */
function ItemPicker({
  row,
  pool,
  lookup,
  title,
  onAdd,
  onClose,
}: {
  row: KitContainerCheck;
  pool: KitItem[];
  lookup: KitLookup;
  title: string;
  onAdd: (ref: string, where: "c" | "s") => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);

  const fitting = useMemo(() => {
    const out: { item: KitItem; where: "c" | "s"; name: string; category: string }[] = [];
    for (const item of pool) {
      const where = canAdd(row.container, row.contents, "s", item.r, lookup, row.extraWeight)
        ? "s"
        : canAdd(row.container, row.contents, "c", item.r, lookup, row.extraWeight)
          ? "c"
          : null;
      if (!where) continue;
      const entry = arsenalPoolByRef.get(item.r) as { category?: string } | undefined;
      out.push({ item, where, name: kitItemName(item, item.r, lang), category: entry?.category ?? "Other" });
    }
    return out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }, [pool, row, lookup, lang]);
  const categories = useMemo(() => [...new Set(fitting.map((f) => f.category))], [fitting]);
  const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = fitting.filter(
    (f) =>
      (!category || f.category === category) &&
      tokens.every((tok) => f.name.toLowerCase().includes(tok) || f.item.r.toLowerCase().includes(tok)),
  );
  const bag = row.container.bag;

  return (
    <div className="fixed inset-0 z-[3100] bg-black/60 flex items-start justify-center p-4 pt-[8vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Add item")}
        className="bg-[#202427] rounded-[12px] p-4 flex flex-col gap-3 w-full max-w-[520px] max-h-[80dvh] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbFadeSlide_0.2s_ease]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="font-slab text-[16px] font-medium text-white truncate">{t("Add item")}</h2>
            <div className="text-[11px] text-white/40 truncate">{title}</div>
          </div>
          <XButton ariaLabel={t("Dismiss")} onClick={onClose} />
        </div>
        {bag && (
          <div className="shrink-0 flex flex-col gap-1">
            <div className="text-[11px] text-white/40 tabular-nums">
              {Math.round(row.usedVolume)} / {Math.round(bag.volume)} {t("cm³")}
            </div>
            <CapacityBar used={row.usedVolume} max={bag.volume} />
          </div>
        )}
        <div className="relative shrink-0">
          <TextInput
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search items…")}
            className="!h-[36px] text-[12px] w-full"
          />
        </div>
        {categories.length > 1 && (
          <div className="flex flex-wrap gap-1 shrink-0">
            {["", ...categories].map((cat) => (
              <button
                key={cat || "all"}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2 h-[24px] rounded-full text-[11px] transition-colors ${
                  category === cat ? "bg-[#f4db50] text-black" : "bg-[#14181a] text-white/70 hover:bg-[#2e3439]"
                }`}
              >
                {cat ? t(cat) : t("All")}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1 overflow-y-auto min-h-0">
          {shown.map((f) => (
            <button
              key={f.item.r}
              type="button"
              onClick={() => onAdd(f.item.r, f.where)}
              className="w-full text-left rounded-[6px] hover:bg-[#2e3439] transition-colors px-1 py-1 flex items-center gap-2 min-w-0"
            >
              <Thumb refStr={f.item.r} />
              <div className="flex-1 min-w-0">
                <div className="text-[12px] text-white truncate" title={f.name}>
                  {f.name}
                </div>
                <div className="text-[11px] text-white/40 tabular-nums">
                  {f.where === "s" ? `${t("In its own slot")} · ` : `${Math.round(carriedVolume(f.item))} ${t("cm³")} · `}
                  {fmtKg(carriedWeight(f.item))} {t("kg")}
                </div>
              </div>
              <PlusIcon />
            </button>
          ))}
          {shown.length === 0 && (
            <div className="text-[12px] text-white/40 py-4 text-center">
              {fitting.length === 0 ? t("Nothing else fits here.") : t("No matching items")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lists what the slot can hold instead: every piece another kit of the faction wears there. */
function GearPicker({
  slotName,
  current,
  options,
  lookup,
  kitNames,
  weapon,
  ownFactions,
  onPick,
  onClose,
}: {
  slotName: string;
  current: string;
  options: KitGearOption[];
  lookup: KitLookup;
  kitNames: Map<string, string>;
  /** a weapon slot: other hint, the weapon's weight with what is mounted on it */
  weapon?: boolean;
  /** faction keys whose arsenal pieces are listed before the rest of the pool */
  ownFactions?: string[];
  onPick: (option: KitGearOption) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const [search, setSearch] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);
  const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
  // "Nothing" goes last; pieces the game gives one name (a rifle and the same rifle with a scope) get the
  // part of the prefab file name that tells them apart
  // order: what kits of the faction carry, then the faction's own arsenal pieces, then the rest of the pool
  const rank = (o: KitGearOption) => {
    if (!o.ref) return 3;
    if (o.kits > 0) return 0;
    const of = (arsenalPoolByRef.get(o.ref) as { factions?: string[] } | undefined)?.factions ?? [];
    return (ownFactions ?? []).some((f) => of.includes(f)) ? 1 : 2;
  };
  const named = [0, 1, 2, 3].flatMap((n) => options.filter((o) => rank(o) === n)).map((o) => ({ o, name: o.ref ? kitItemName(lookup(o.ref), o.ref, lang) : t("Nothing") }));
  const tokensOf = (ref: string) => basename(ref).split("_").filter(Boolean);
  for (const r of named) {
    const twins = named.filter((x) => x.o.ref && x.name === r.name);
    if (!r.o.ref || twins.length < 2) continue;
    const shared = tokensOf(twins[0].o.ref).filter((tok) => twins.every((x) => tokensOf(x.o.ref).includes(tok)));
    const own = tokensOf(r.o.ref).filter((tok) => !shared.includes(tok));
    if (own.length) (r as { label?: string }).label = `${r.name} (${own.join(" ")})`;
  }
  const rows = named
    .map((r) => ({ o: r.o, name: (r as { label?: string }).label ?? r.name }))
    .filter((r) => tokens.every((tok) => r.name.toLowerCase().includes(tok) || r.o.ref.toLowerCase().includes(tok)));
  const wornBy = (o: KitGearOption) => {
    if (!o.from) return t("From the arsenal");
    const first = (o.from && (kitNames.get(o.from) ?? basename(o.from).replace(/_/g, " "))) || "";
    return t(weapon ? "As carried by {kit}" : "As worn by {kit}").replace("{kit}", o.kits > 1 ? `${first} +${o.kits - 1}` : first);
  };
  return (
    <div className="fixed inset-0 z-[3100] bg-black/60 flex items-start justify-center p-4 pt-[8vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${t("Change")}: ${slotName}`}
        className="bg-[#202427] rounded-[12px] p-4 flex flex-col gap-3 w-full max-w-[520px] max-h-[80dvh] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbFadeSlide_0.2s_ease]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="font-slab text-[16px] font-medium text-white truncate">
              {t("Change")}: {slotName}
            </h2>
            <div className="text-[11px] text-white/40">
              {weapon
                ? t("Only the weapon changes. Magazines and rounds in the pouches stay as they are.")
                : t("What it held stays when it still fits. Otherwise the new piece comes packed as its owner carries it.")}
            </div>
          </div>
          <XButton ariaLabel={t("Dismiss")} onClick={onClose} />
        </div>
        {options.length > 8 && (
          <TextInput
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search items…")}
            className="!h-[36px] text-[12px] w-full shrink-0"
          />
        )}
        <div className="flex flex-col gap-1 overflow-y-auto min-h-0">
          {rows.map(({ o, name }) => {
            const item = o.ref ? lookup(o.ref) : undefined;
            const isCurrent = o.ref === current;
            return (
              <button
                key={o.ref || "none"}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => onPick(o)}
                className={`w-full text-left rounded-[6px] transition-colors px-1 py-1 flex items-center gap-2 min-w-0 ${
                  isCurrent ? "bg-[#2e3439] ring-1 ring-[#f4db50]/60" : "hover:bg-[#2e3439]"
                }`}
              >
                {o.ref ? <Thumb refStr={o.ref} /> : <span className="shrink-0 rounded-[4px] bg-[#0d0f11]" style={{ width: 40, height: 30 }} />}
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] text-white truncate" title={name}>
                    {name}
                  </div>
                  {o.ref && (
                    <div className="text-[11px] text-white/40 truncate tabular-nums">
                      {fmtKg(weapon ? carriedWeight(item) : Math.max(0, item?.w ?? 0))} {t("kg")} · {wornBy(o)}
                    </div>
                  )}
                </div>
                {isCurrent && <span className="shrink-0 text-[11px] text-[#f4db50]">{t("Current")}</span>}
              </button>
            );
          })}
          {rows.length === 0 && <div className="text-[12px] text-white/40 py-4 text-center">{t("No matching items")}</div>}
        </div>
      </div>
    </div>
  );
}

export default function KitViewModal({
  faction,
  kitRef,
  kitName,
  seats,
  edit,
  onEdit,
  onClose,
}: {
  faction: string;
  kitRef: string;
  kitName: string;
  /** seats using this loadout — the edit applies to all of them */
  seats: number;
  edit: KitEdit | undefined;
  onEdit: (next: KitEdit | undefined) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  // undefined = loading, null = this faction has no harvested data
  const [file, setFile] = useState<KitFile | null | undefined>(undefined);
  const [pool, setPool] = useState<KitItem[] | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [gearPicker, setGearPicker] = useState<string | null>(null);
  const [weaponPicker, setWeaponPicker] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadKitFile(faction).then((f) => {
      if (!alive) return;
      setFile(f);
      if (f) loadPoolItems(f.set).then((p) => alive && setPool(p));
    });
    return () => {
      alive = false;
    };
  }, [faction]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a picker sits on top and owns Escape while it is open
      if (e.key !== "Escape" || picker !== null || gearPicker !== null || weaponPicker !== null) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose, picker, gearPicker, weaponPicker]);

  const view = useMemo(() => (file ? buildKitView(file, kitRef, lang, edit) : null), [file, kitRef, lang, edit]);
  // worn slots as they are now, and what each could hold instead
  const gear = useMemo(() => (file ? kitGear(file, kitRef, edit) : null) ?? [], [file, kitRef, edit]);
  const gearOptions = useMemo(() => new Map((file ? kitGearOptions(file, kitRef) : null)?.map((g) => [g.slot, g.options]) ?? []), [file, kitRef]);
  // weapon slots likewise
  const weapons = useMemo(() => (file ? kitWeapons(file, kitRef, edit) : null) ?? [], [file, kitRef, edit]);
  const weaponOptions = useMemo(() => new Map((file ? kitWeaponOptions(file, kitRef) : null)?.map((w) => [w.slot, w.options]) ?? []), [file, kitRef]);
  const weaponLabel = (slot: string) => (WEAPON_SLOTS[slot] ? t(WEAPON_LABELS[WEAPON_SLOTS[slot].kind]) : t("Weapon"));
  const kitNames = useMemo(() => {
    const out = new Map<string, string>();
    for (const set of Object.values(FACTIONS[faction]?.loadoutSets ?? {})) for (const l of set) if (!out.has(l.prefab)) out.set(l.prefab, l.name);
    return out;
  }, [faction]);
  const lookup = useMemo(() => (file ? kitLookup(file, pool ?? []) : () => undefined), [file, pool]);
  const check = useMemo(() => (file ? checkKit(file, kitRef, edit, lookup) : null), [file, kitRef, edit, lookup]);
  const editable = !!pool && kitEditable(file, kitRef);
  const slotLabel = (slot: string) => (SLOT_LABELS[slot] ? t(SLOT_LABELS[slot]) : humanizeSlot(slot));

  const rows = check?.containers ?? [];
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
  const pickerRow = picker ? rows.find((r) => r.container.path === picker) ?? null : null;
  // containers something from the pool still fits into (drives the Add button; a
  // container that is empty AND can never take anything — an assembled vest's
  // root — is not shown at all)
  const addable = useMemo(() => {
    const out = new Set<string>();
    if (!editable || !pool) return out;
    for (const r of rows) {
      if (pool.some((it) => canAdd(r.container, r.contents, "s", it.r, lookup, r.extraWeight) || canAdd(r.container, r.contents, "c", it.r, lookup, r.extraWeight))) out.add(r.container.path);
    }
    return out;
  }, [editable, pool, rows, lookup]);
  const hasContents = (r: KitContainerCheck) => r.contents.c.length + r.contents.s.length + r.container.slots.filter((s) => s.item && s.prefilled).length + (r.container.bag?.fixed.length ?? 0) > 0;
  const shownRows = rows.filter((r) => hasContents(r) || r.container.bag || addable.has(r.container.path));

  return (
    <div className="fixed inset-0 z-[3000] bg-black/60 flex items-start justify-center p-4 pt-[6vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={kitName}
        className="bg-[#202427] rounded-[12px] p-4 flex flex-col gap-3 w-full max-w-[860px] max-h-[85dvh] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbFadeSlide_0.25s_ease]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="font-slab text-[16px] font-medium text-white truncate">
              {kitName}
              {edited && <span className="ml-2 align-middle text-[11px] font-sans font-normal text-[#f4db50]">{t("Edited")}</span>}
            </h2>
            {view && (
              <div className="text-[11px] text-white/40 tabular-nums">
                {t("Total weight")} {fmtKg(view.totalWeight + delta)} {t("kg")} · {t("{n} carried items").replace("{n}", String(carried))}
              </div>
            )}
          </div>
          {edited && editable && (
            <GhostButton small onClick={() => onEdit(undefined)}>
              {t("Reset to default")}
            </GhostButton>
          )}
          <XButton ariaLabel={t("Dismiss")} onClick={onClose} />
        </div>

        {file === undefined && <div className="text-[12px] text-white/40 py-6 text-center">{t("Loading…")}</div>}
        {file !== undefined && !view && (
          <div className="text-[12px] text-white/60 py-6 text-center">{t("No kit data for this loadout yet.")}</div>
        )}

        {view && (
          <div className="flex flex-col sm:flex-row gap-4 min-h-0 overflow-y-auto sm:overflow-visible">
            <div className="sm:w-[300px] sm:shrink-0 flex flex-col gap-4 sm:overflow-y-auto sm:pr-1">
              <Section title={t("Weapons")}>
                {view.weapons.length === 0 && !editable && <div className="text-[11px] text-white/40">{t("None")}</div>}
                {weapons.map((w) => {
                  const held = view.weapons.find((x) => x.slot === w.slot);
                  const swappable = editable && (weaponOptions.get(w.slot)?.length ?? 0) > 1;
                  if (held) {
                    return (
                      <Row
                        key={w.slot}
                        line={held.item}
                        caption={weaponLabel(w.slot)}
                        changed={w.swapped}
                        sub={held.attachments.map((a) => (a.count > 1 ? `${a.count} × ${a.name}` : a.name)).join(" · ") || undefined}
                        onSwap={swappable ? () => setWeaponPicker(w.slot) : undefined}
                      />
                    );
                  }
                  // an empty slot is listed only when something can go there (or was taken out)
                  if (!swappable && !w.swapped) return null;
                  return (
                    <div key={w.slot} className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 rounded-[4px] bg-[#0d0f11]" style={{ width: 40, height: 30 }} />
                      <div className="flex-1 min-w-0">
                        <div className={`text-[10px] uppercase tracking-[0.04em] leading-tight ${w.swapped ? "text-[#f4db50]" : "text-white/40"}`}>
                          {weaponLabel(w.slot)}
                        </div>
                        <div className="text-[12px] text-white/40">{t("Nothing")}</div>
                      </div>
                      {swappable && <SwapButton label={`${t("Change")}: ${weaponLabel(w.slot)}`} onClick={() => setWeaponPicker(w.slot)} />}
                    </div>
                  );
                })}
              </Section>
              <Section title={t("Worn")}>
                {gear.map((g) => {
                  const worn = view.gear.find((x) => x.slot === g.slot);
                  const swappable = editable && (gearOptions.get(g.slot)?.length ?? 0) > 1;
                  if (worn) {
                    return (
                      <Row
                        key={g.slot}
                        line={worn.item}
                        caption={slotLabel(g.slot)}
                        changed={g.swapped}
                        onSwap={swappable ? () => setGearPicker(g.slot) : undefined}
                      />
                    );
                  }
                  // an empty slot is listed only when something can go there (or was taken off)
                  if (!swappable && !g.swapped) return null;
                  return (
                    <div key={g.slot} className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 rounded-[4px] bg-[#0d0f11]" style={{ width: 40, height: 30 }} />
                      <div className="flex-1 min-w-0">
                        <div className={`text-[10px] uppercase tracking-[0.04em] leading-tight ${g.swapped ? "text-[#f4db50]" : "text-white/40"}`}>
                          {slotLabel(g.slot)}
                        </div>
                        <div className="text-[12px] text-white/40">{t("Nothing")}</div>
                      </div>
                      {swappable && <SwapButton label={`${t("Change")}: ${slotLabel(g.slot)}`} onClick={() => setGearPicker(g.slot)} />}
                    </div>
                  );
                })}
                {view.equipment.map((l) => (
                  <Row key={l.ref} line={l} caption={t("Equipment")} />
                ))}
              </Section>
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-2 sm:overflow-y-auto sm:pr-1">
              <h3 className="text-[12px] text-white/60 shrink-0">{t("Carried")}</h3>
              <div className="columns-1 md:columns-2 gap-2">
                {shownRows.map((r) => (
                  <ContainerCard
                    key={r.container.path}
                    row={r}
                    slotLabel={slotLabel(r.container.wornSlot)}
                    lookup={lookup}
                    editable={editable}
                    canAddMore={addable.has(r.container.path)}
                    onContents={(next) => setContents(r, next)}
                    onAdd={() => setPicker(r.container.path)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {file && (
          <div className="text-[11px] text-white/40 shrink-0">
            {editable
              ? t("Changes apply to every seat with this loadout ({n}).").replace("{n}", String(seats))
              : t("As the game spawns this loadout. Read from the engine on {date}.").replace("{date}", file.harvested)}
          </div>
        )}
      </div>

      {gearPicker && file && (
        <div onClick={(e) => e.stopPropagation()}>
          <GearPicker
            slotName={slotLabel(gearPicker)}
            current={gear.find((g) => g.slot === gearPicker)?.ref ?? ""}
            options={gearOptions.get(gearPicker) ?? []}
            lookup={lookup}
            kitNames={kitNames}
            onPick={(option) => {
              onEdit(withGearSwap(file, kitRef, edit, gearPicker, option, lookup));
              setGearPicker(null);
            }}
            onClose={() => setGearPicker(null)}
          />
        </div>
      )}

      {weaponPicker && file && (
        <div onClick={(e) => e.stopPropagation()}>
          <GearPicker
            weapon
            ownFactions={[faction, FACTIONS[faction]?.aliasOf].filter((f): f is string => !!f)}
            slotName={weaponLabel(weaponPicker)}
            current={weapons.find((w) => w.slot === weaponPicker)?.ref ?? ""}
            options={weaponOptions.get(weaponPicker) ?? []}
            lookup={lookup}
            kitNames={kitNames}
            onPick={(option) => {
              onEdit(withWeaponSwap(file, kitRef, edit, weaponPicker, option));
              setWeaponPicker(null);
            }}
            onClose={() => setWeaponPicker(null)}
          />
        </div>
      )}

      {pickerRow && pool && (
        <div onClick={(e) => e.stopPropagation()}>
          <ItemPicker
            row={pickerRow}
            pool={pool}
            lookup={lookup}
            title={kitItemName(lookup(pickerRow.container.item), pickerRow.container.item, lang)}
            onAdd={(ref, where) =>
              setContents(pickerRow, {
                c: where === "c" ? [...pickerRow.contents.c, ref] : pickerRow.contents.c,
                s: where === "s" ? [...pickerRow.contents.s, ref] : pickerRow.contents.s,
              })
            }
            onClose={() => setPicker(null)}
          />
        </div>
      )}
    </div>
  );
}
