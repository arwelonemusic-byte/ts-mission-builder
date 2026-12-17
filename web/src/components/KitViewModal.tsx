"use client";

// Read-only kit view (loadout editing, stage 1): what a seat's loadout carries
// when the game spawns it — weapons, worn gear and every container with its
// contents and fill level. Data = the engine harvest in /public/data/kits
// (lib/kits.ts); nothing here is derived from the prefab text, so dead entries
// a prefab lists but the game drops never show up.
import { useEffect, useMemo, useState } from "react";
import { buildKitView, loadKitFile, type KitContainer, type KitFile, type KitLine } from "@/lib/kits";
import { useLang, useT } from "@/lib/i18n";
import { XButton } from "@/components/ui";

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

function Row({ line, caption, sub }: { line: KitLine; caption?: string; sub?: string }) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Thumb refStr={line.ref} />
      <div className="flex-1 min-w-0">
        {caption && <div className="text-[10px] uppercase tracking-[0.04em] text-white/40 leading-tight">{caption}</div>}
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
    </div>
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

function ContainerCard({ c, slotLabel }: { c: KitContainer; slotLabel: string }) {
  const t = useT();
  const cap = c.capacity;
  const pct = cap ? Math.min(100, Math.round((cap.usedVolume / cap.maxVolume) * 100)) : 0;
  const empty = c.items.length === 0 && c.attached.length === 0;
  return (
    <div className="rounded-[8px] bg-[#14181a] p-2 flex flex-col gap-2 break-inside-avoid mb-2">
      <div className="flex items-baseline gap-2 min-w-0">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-[0.04em] text-white/40 leading-tight">{slotLabel}</div>
          <div className="text-[12px] text-white truncate" title={c.item.name}>
            {c.item.name}
          </div>
        </div>
        {cap && (
          <span className="shrink-0 text-[11px] text-white/40 tabular-nums" title={t("Volume used / capacity, cm³")}>
            {Math.round(cap.usedVolume)} / {Math.round(cap.maxVolume)} {t("cm³")}
          </span>
        )}
      </div>
      {cap && (
        <div
          className="h-[4px] rounded-full bg-[#2e3439] overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={t("Volume used")}
        >
          <div className={`h-full rounded-full ${pct >= 100 ? "bg-[#f4db50]" : "bg-white/50"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {c.attached.map((l) => (
        <Row key={`a:${l.ref}`} line={l} sub={t("In its own slot")} />
      ))}
      {c.items.map((l) => (
        <Row key={`i:${l.ref}`} line={l} />
      ))}
      {empty && <div className="text-[11px] text-white/40">{t("Empty")}</div>}
    </div>
  );
}

export default function KitViewModal({
  faction,
  kitRef,
  kitName,
  onClose,
}: {
  faction: string;
  kitRef: string;
  kitName: string;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  // undefined = loading, null = this faction has no harvested data
  const [file, setFile] = useState<KitFile | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    loadKitFile(faction).then((f) => {
      if (alive) setFile(f);
    });
    return () => {
      alive = false;
    };
  }, [faction]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);

  const view = useMemo(() => (file ? buildKitView(file, kitRef, lang) : null), [file, kitRef, lang]);
  const slotLabel = (slot: string) => (SLOT_LABELS[slot] ? t(SLOT_LABELS[slot]) : humanizeSlot(slot));
  const carried = view ? view.containers.reduce((n, c) => n + [...c.items, ...c.attached].reduce((m, l) => m + l.count, 0), 0) : 0;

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
            <h2 className="font-slab text-[16px] font-medium text-white truncate">{kitName}</h2>
            {view && (
              <div className="text-[11px] text-white/40 tabular-nums">
                {t("Total weight")} {fmtKg(view.totalWeight)} {t("kg")} · {t("{n} carried items").replace("{n}", String(carried))}
              </div>
            )}
          </div>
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
                {view.weapons.length === 0 && <div className="text-[11px] text-white/40">{t("None")}</div>}
                {view.weapons.map((w, i) => (
                  <Row
                    key={`${w.item.ref}:${i}`}
                    line={w.item}
                    sub={w.attachments.map((a) => (a.count > 1 ? `${a.count} × ${a.name}` : a.name)).join(" · ") || undefined}
                  />
                ))}
              </Section>
              <Section title={t("Worn")}>
                {view.gear.map((g) => (
                  <Row key={g.slot} line={g.item} caption={slotLabel(g.slot)} />
                ))}
                {view.equipment.map((l) => (
                  <Row key={l.ref} line={l} caption={t("Equipment")} />
                ))}
              </Section>
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-2 sm:overflow-y-auto sm:pr-1">
              <h3 className="text-[12px] text-white/60 shrink-0">{t("Carried")}</h3>
              <div className="columns-1 md:columns-2 gap-2">
                {view.containers.map((c) => (
                  <ContainerCard key={c.key} c={c} slotLabel={slotLabel(c.parentSlot ?? "")} />
                ))}
              </div>
            </div>
          </div>
        )}

        {file && (
          <div className="text-[11px] text-white/40 shrink-0">
            {t("As the game spawns this loadout. Read from the engine on {date}.").replace("{date}", file.harvested)}
          </div>
        )}
      </div>
    </div>
  );
}
