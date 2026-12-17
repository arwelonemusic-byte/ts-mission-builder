"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { FACTIONS, MOD_VEHICLES, ZONE_MODULES, type KitEdit } from "mission-gen";
import {
  DEFAULT_DELIVER_VEHICLE,
  DEFAULT_DESTROY_OBJECT,
  defaultArsenal,
  retargetSlots,
  squadIssue,
  downloadMissionJson,
  sanitizeArsenal,
  scrubVehicleMods,
  factionMeta,
  freshenGuids,
  freshLineId,
  freshSpawnElemId,
  loadMission,
  materializeSpawnAt,
  missionFileName,
  missionIds,
  newMission,
  objectiveRadius,
  parseMissionJson,
  saveMission,
  type Mission,
  type MissionLine,
  type MissionMarker,
  type MissionObjective,
  type MissionProp,
  type MissionSector,
  type ObjectiveType,
  type PlaceMode,
  type Zone,
  STOP_TRIGGER_RADIUS,
  type AiArtillery,
  type ZoneElement,
  type ZoneElementKind,
  ZONE_ELEMENT_CAPS,
  ZONE_ELEMENT_MAX_WAYPOINTS,
  isPatrolElement,
  missionHasIncompletePatrol,
  newZoneElement,
  retargetZoneElements,
  sanitizeMission,
} from "@/lib/mission";
import {
  applyBuildPacket,
  createBuildRoom,
  diffMission,
  fetchBuildMe,
  joinBuildRoom,
  participantColor,
  type BuildFieldPatch,
  type BuildPointer,
  type BuildReplaceReason,
  type BuildSession,
  type BuildSyncPacket,
  type BuildSyncSender,
  type BuildViewer,
} from "@/lib/buildRoom";
import { BuildVoicePanel } from "@/components/BuildVoicePanel";
import { BuildJoinModal } from "@/components/BuildJoinModal";
import { rangeLabel, totalEnemyRange } from "@/lib/enemyEstimate";
import { exportMission } from "@/lib/export";
import {
  ALL_LAYERS_VISIBLE,
  loadMapLayers,
  MAP_LAYER_KEYS,
  MAP_LAYER_LABELS,
  placeModeLayer,
  saveMapLayers,
  type MapLayerKey,
  type MapLayers,
} from "@/lib/mapLayers";
import { findColor, findIcon, MARKER_LABEL_OUTLINE, maskIconStyle, militaryIconUrl } from "@/lib/markers";
import { ORIGIN_COLORS } from "@/lib/zoneModules";
import { DEFAULT_LINE_COLOR, DEFAULT_LINE_WIDTH } from "@/lib/lines";
import { ARTY_STOP_COLOR, OBJECTIVE_COLOR, PROP_COLOR, ZONE_ELEMENT_COLORS } from "@/lib/overlayHtml";
import { LangProvider, loadLang, saveLang, tr, zonesCountLabel, type Lang } from "@/lib/i18n";
import AppBar, { type StepId } from "@/components/AppBar";
import GenerateOverlay, { GEN_STAGES, type GenState } from "@/components/GenerateOverlay";
import { XButton } from "@/components/ui";
import type { MapApi } from "@/components/MissionMap";
import MissionPanel from "@/components/panels/MissionPanel";
import PlayersPanel from "@/components/panels/PlayersPanel";
import LoadoutsView from "@/components/LoadoutsView";
import EnemyPanel from "@/components/panels/EnemyPanel";
import SpawnPanel from "@/components/panels/SpawnPanel";
import ZonesPanel from "@/components/panels/ZonesPanel";
import ObjectivesPanel from "@/components/panels/ObjectivesPanel";
import PropsPanel from "@/components/panels/PropsPanel";
import MarkersPanel, { type LineTemplate, type MarkerDraft, type MarkersTab } from "@/components/panels/MarkersPanel";
import BriefingPanel from "@/components/panels/BriefingPanel";

const MissionMap = dynamic(() => import("@/components/MissionMap"), { ssr: false });
const MissionMap3D = dynamic(() => import("@/components/MissionMap3D"), { ssr: false });

let idCounter = 0;
const freshId = () => `z${Date.now().toString(36)}${(idCounter++).toString(36)}`;

const STEP_TITLES: Record<StepId, string> = {
  mission: "Mission setup",
  players: "Players & loadouts",
  loadouts: "Loadouts",
  enemy: "Enemy forces",
  spawn: "Spawn",
  zones: "AI Zones",
  objectives: "Objectives",
  props: "Props",
  markers: "Markers",
  briefing: "Briefing",
};
const STEP_NUMS: Record<StepId, string> = {
  mission: "01",
  players: "02",
  loadouts: "03",
  spawn: "04",
  enemy: "05",
  zones: "06",
  objectives: "07",
  props: "08",
  markers: "09",
  briefing: "10",
};

// Mobile bottom-sheet sizing per tab: these fill the whole height (their
// panels don't need the map); the rest hug their content, capped at 50dvh.
const FILL_STEPS: ReadonlySet<StepId> = new Set(["mission", "players", "enemy", "briefing"]);

const DEFAULT_MARKER_DRAFT: MarkerDraft = {
  kind: "military",
  text: "",
  faction: "blufor",
  type: "infantry",
  quad: "circle",
  color: "WHITE",
  rotation: 0,
};

type Status = { msg: string; kind: "warn" | "info"; n: number } | null;
type Ghost = { x: number; y: number; over: boolean } | null;

/** Satellite-basemap preference (browser-local, not part of the mission) */
const SAT_STORAGE_KEY = "ts-mission-builder-sat";
// Stable empty arrays for hidden map layers (a fresh [] per render would
// retrigger the maps' redraw effects every time).
const NO_ZONES: Zone[] = [];
const NO_OBJECTIVES: MissionObjective[] = [];
const NO_PROPS: MissionProp[] = [];
const NO_MARKERS: MissionMarker[] = [];
const NO_SECTORS: MissionSector[] = [];
const NO_LINES: MissionLine[] = [];

export default function Editor() {
  const [mission, setMission] = useState<Mission | null>(null);
  const [lang, setLangState] = useState<Lang>("en");
  const [step, setStep] = useState<StepId>("mission");
  // Loadouts tab: the loadout being edited (null = the first one the seats use)
  const [loadoutKit, setLoadoutKit] = useState<string | null>(null);
  const [placeMode, setPlaceMode] = useState<PlaceMode>(null);
  // Which objective type an armed "objective" placement creates (type picker)
  const [pendingObjectiveType, setPendingObjectiveType] = useState<ObjectiveType | null>(null);
  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string | null>(null);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  // Enemy-artillery Stop trigger selection (single trigger → boolean)
  const [stopTriggerSelected, setStopTriggerSelected] = useState(false);
  // Selected spawn element (map footprint click) — shows the 2D rotate handle.
  // Keys: "farp" | "sp:<id>" | "crate:<id>" | "veh:<id>".
  const [selectedSpawnEl, setSelectedSpawnEl] = useState<string | null>(null);
  // Which prefab an armed "prop" placement creates (picked in the modal first)
  const [pendingPropRef, setPendingPropRef] = useState<string | null>(null);
  // Which vehicle type an armed "spawn-vehicle" placement creates (dropdown)
  const [pendingVehicleType, setPendingVehicleType] = useState<string | null>(null);
  // Which deliver objective an armed "delivery" placement feeds
  const [deliveryTarget, setDeliveryTarget] = useState<string | null>(null);
  // Which zone+module an armed "qrf-origin" placement feeds (QRF reinforcements)
  const [originTarget, setOriginTarget] = useState<{ zoneId: string; moduleType: string } | null>(null);
  // Selected reinforcement origin (panel row ↔ map badge, two-way)
  const [selectedOrigin, setSelectedOrigin] = useState<{
    zoneId: string;
    moduleType: string;
    index: number;
  } | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  // Advanced AI placement: zone-card view + sub-tab live here (not in the
  // panel) so a map click on an element can force the card onto them.
  const [zoneView, setZoneView] = useState<"simple" | "advanced">("simple");
  const [zoneTab, setZoneTab] = useState<ZoneElementKind>("foot-patrol");
  // Armed "zone-element" placement: elementId null = the next click creates
  // the element (spawn point); non-null = clicks append waypoints to that patrol.
  const [elementTarget, setElementTarget] = useState<{ zoneId: string; kind: ZoneElementKind; elementId: string | null } | null>(null);
  // Selected element (panel card ↔ map badge); wp = waypoint index, null = the spawn badge
  const [selectedElement, setSelectedElement] = useState<{ zoneId: string; elementId: string; wp: number | null } | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [markerDraft, setMarkerDraftState] = useState<MarkerDraft>(DEFAULT_MARKER_DRAFT);
  // Markers-panel sub-tab lives here (not in the panel) so map-side sector
  // clicks can force the panel onto the Sectors tab.
  const [markersTab, setMarkersTab] = useState<MarkersTab>("military");
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [sectorDraw, setSectorDraw] = useState<"ao" | "objective" | null>(null);
  // Lines (Ops Planner line tool): selection, the new-line template, and the
  // in-progress draft (vertices clicked so far while placeMode === "line").
  // The ref mirrors the draft synchronously — a double-click's commit runs
  // right after its two clicks, before React has re-rendered.
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [lineTemplate, setLineTemplateState] = useState<LineTemplate>({ color: DEFAULT_LINE_COLOR, width: DEFAULT_LINE_WIDTH });
  const [lineDraft, setLineDraftState] = useState<{ x: number; z: number }[]>([]);
  const lineDraftRef = useRef<{ x: number; z: number }[]>([]);
  const setLineDraft = (pts: { x: number; z: number }[]) => {
    lineDraftRef.current = pts;
    setLineDraftState(pts);
  };
  const [status, setStatus] = useState<Status>(null);
  const [focus, setFocus] = useState<{ x: number; z: number; radius: number; seq: number } | null>(null);
  const [gen, setGen] = useState<GenState>(null);
  const [genStale, setGenStale] = useState(false);
  const genSnapshotRef = useRef<Mission | null>(null);
  const [ghost, setGhost] = useState<Ghost>(null);

  // ----- Build Together (live collaborative voice + mission sync) -----
  const [buildAvailable, setBuildAvailable] = useState(false);
  const [buildViewer, setBuildViewer] = useState<BuildViewer | null>(null);
  const [buildSession, setBuildSession] = useState<BuildSession | null>(null);
  const [buildBusy, setBuildBusy] = useState(false);
  const [buildJoinModal, setBuildJoinModal] = useState<
    { code?: string; requireAuthToCreate?: boolean } | null
  >(null);
  const [buildPointers, setBuildPointers] = useState<Record<string, BuildPointer>>({});
  const [ctrlPointerActive, setCtrlPointerActive] = useState(false);

  const missionRef = useRef<Mission | null>(null);
  missionRef.current = mission;
  const lastBroadcastMissionRef = useRef<Mission | null>(null);
  const remoteApplyingRef = useRef(false);
  const pendingReplaceReasonRef = useRef<BuildReplaceReason | null>(null);
  const pendingPatchRef = useRef<BuildFieldPatch | null>(null);
  const pendingPatchTimerRef = useRef<number | null>(null);
  const suppressLocalStorageRef = useRef(false);
  const savedPersonalMissionRef = useRef<Mission | null>(null);
  const buildSessionRef = useRef<BuildSession | null>(null);
  buildSessionRef.current = buildSession;
  const buildViewerRef = useRef<BuildViewer | null>(null);
  buildViewerRef.current = buildViewer;
  const buildSenderRef = useRef<BuildSyncSender | null>(null);
  const buildRoomHasStateRef = useRef(false);
  const buildRosterRef = useRef<{ identity: string; isHost: boolean }[]>([]);
  const buildSyncRevRef = useRef(0);
  const buildLateJoinTimerRef = useRef<number | null>(null);
  const ctrlHeldRef = useRef(false);
  const lastMapPointRef = useRef<{ x: number; z: number } | null>(null);
  const lastPointerSentAtRef = useRef(0);
  const pointerTimerRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ worldX: number; worldZ: number } | null>(null);
  // Freshly placed map elements ("spawn" / zone id / marker id) — drives the
  // drop/stamp entrance animations; flags expire after 650ms (design v2).
  const [fresh, setFresh] = useState<Record<string, boolean>>({});
  // 2D/3D view toggle. Leaflet stays mounted (CSS-hidden) while 3D is up so
  // its pan/zoom survives the round-trip; the 3D view mounts on demand.
  const [view3D, setView3DState] = useState(false);
  const view3DRef = useRef(false);
  // 2D viewport captured at toggle time — the 3D camera opens on it.
  const enterViewRef = useRef<{ x: number; z: number; radius: number } | null>(null);
  // Per-view imperative APIs (a single ref would go stale across toggles).
  const mapApi2d = useRef<MapApi | null>(null);
  const mapApi3d = useRef<MapApi | null>(null);
  const mapApi = () => (view3DRef.current ? mapApi3d.current : mapApi2d.current);
  const setView3D = (v: boolean) => {
    if (v) enterViewRef.current = mapApi2d.current?.getView?.() ?? null;
    else mapApi3d.current = null;
    view3DRef.current = v;
    setView3DState(v);
  };
  // Satellite basemap preference (per browser, not part of the mission).
  const [satLayer, setSatLayer] = useState(false);
  useEffect(() => {
    try {
      setSatLayer(localStorage.getItem(SAT_STORAGE_KEY) === "1");
    } catch {}
  }, []);
  const toggleSat = () =>
    setSatLayer((v) => {
      try {
        localStorage.setItem(SAT_STORAGE_KEY, v ? "0" : "1");
      } catch {}
      return !v;
    });
  // Elevation overlay (POC, 2D only, not persisted).
  const [elevLayer, setElevLayer] = useState(false);
  const toggleElev = () => setElevLayer((v) => !v);
  // Map layer visibility (markers / AI zones / props / objectives) — a per-
  // browser view preference like SAT. Hidden layers are filtered out of the
  // map props below, so they neither render nor catch pointer events.
  const [layers, setLayersState] = useState<MapLayers>(ALL_LAYERS_VISIBLE);
  useEffect(() => {
    setLayersState(loadMapLayers());
  }, []);
  const setLayers = (next: MapLayers) => {
    saveMapLayers(next);
    setLayersState(next);
  };
  /** Placing on / selecting from a hidden layer un-hides it, so the panel and
   * the map never disagree silently. */
  const revealLayer = (key: MapLayerKey | null) => {
    if (!key) return;
    setLayersState((cur) => {
      if (cur[key]) return cur;
      const next = { ...cur, [key]: true };
      saveMapLayers(next);
      return next;
    });
  };
  // Hiding the layer that holds the current selection clears that selection
  // (its handles / edit pane would otherwise point at nothing on the map).
  useEffect(() => {
    if (!layers.markers) {
      setSelectedMarkerId(null);
      setSelectedSectorId(null);
      setSelectedLineId(null);
    }
    if (!layers.zones) {
      setSelectedZoneId(null);
      setSelectedOrigin(null);
      setSelectedElement(null);
    }
    if (!layers.props) setSelectedPropId(null);
    if (!layers.objectives) setSelectedObjectiveId(null);
  }, [layers]);
  const genRef = useRef<GenState>(null);
  genRef.current = gen;

  // Mobile: the map region ends at the sheet's top edge — publish the sheet's
  // measured height as a CSS var (see --mb-map-bottom in globals.css).
  // Dep: the column only mounts after the mission loads (early "Loading…"
  // return), so re-run when that flips.
  const columnRef = useRef<HTMLDivElement>(null);
  const missionLoaded = mission !== null;
  useEffect(() => {
    const el = columnRef.current;
    if (!el) return;
    const update = () =>
      document.documentElement.style.setProperty("--mb-sheet-h", `${el.getBoundingClientRect().height}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [missionLoaded]);

  const setMarkerDraft = (patch: Partial<MarkerDraft>) => setMarkerDraftState((d) => ({ ...d, ...patch }));
  const t = (s: string) => tr(lang, s);
  const tRef = useRef(t);
  tRef.current = t;
  const setLang = (l: Lang) => {
    setLangState(l);
    saveLang(l);
  };
  const say = useCallback(
    (msg: string, kind: "warn" | "info" = "info") =>
      setStatus((s) => ({ msg, kind, n: (s?.n ?? 0) + 1 })),
    [],
  );

  const focusOn = (x: number, z: number, radius: number) =>
    setFocus((f) => ({ x, z, radius, seq: (f?.seq ?? 0) + 1 }));

  const clearMapSelections = useCallback(() => {
    setSelectedZoneId(null);
    setSelectedMarkerId(null);
    setSelectedSectorId(null);
    setSelectedLineId(null);
    lineDraftRef.current = [];
    setLineDraftState([]);
    setSelectedOrigin(null);
    setSelectedObjectiveId(null);
    setSelectedPropId(null);
    setStopTriggerSelected(false);
    setSelectedSpawnEl(null);
    setSelectedElement(null);
    setOriginTarget(null);
    setElementTarget(null);
    setSectorDraw(null);
    setPendingObjectiveType(null);
    setPendingPropRef(null);
    setPendingVehicleType(null);
    setDeliveryTarget(null);
    setPlaceMode(null);
  }, []);

  const buildRoomUrl = useCallback((code: string) => {
    const url = new URL(window.location.href);
    url.pathname = `/build/${code}`;
    url.searchParams.delete("buildroom");
    return url.toString();
  }, []);

  const setBuildRoomPath = useCallback((session: BuildSession | null) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("buildroom");
    if (session) {
      const targetPath = `/build/${session.code}`;
      if (url.pathname !== targetPath) {
        url.pathname = targetPath;
        window.history.replaceState(null, "", url.toString());
      }
    } else if (/^\/build\/[A-Za-z0-9]{4,12}\/?$/i.test(url.pathname)) {
      url.pathname = "/";
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  const copyBuildLink = useCallback(
    (sessionOverride?: BuildSession) => {
      const s = sessionOverride ?? buildSessionRef.current;
      if (!s) return;
      const link = buildRoomUrl(s.code);
      navigator.clipboard?.writeText(link).catch(() => {});
      say(tRef.current("Build room link copied to clipboard"));
    },
    [buildRoomUrl, say],
  );

  const flushPendingPatch = useCallback(() => {
    if (pendingPatchTimerRef.current !== null) {
      window.clearTimeout(pendingPatchTimerRef.current);
      pendingPatchTimerRef.current = null;
    }
    const patch = pendingPatchRef.current;
    pendingPatchRef.current = null;
    if (
      !patch ||
      !buildSessionRef.current ||
      !buildRoomHasStateRef.current ||
      !buildSenderRef.current
    ) {
      return;
    }
    buildSyncRevRef.current += 1;
    buildSenderRef.current.sendPacket(
      { type: "field-patch", rev: buildSyncRevRef.current, patch },
      true,
    );
  }, []);

  const handleBuildLeave = useCallback(
    (reasonMessage?: string) => {
      const leaving = buildSessionRef.current;
      if (pendingPatchTimerRef.current !== null) {
        window.clearTimeout(pendingPatchTimerRef.current);
        pendingPatchTimerRef.current = null;
      }
      pendingPatchRef.current = null;
      pendingReplaceReasonRef.current = null;
      if (buildLateJoinTimerRef.current !== null) {
        window.clearTimeout(buildLateJoinTimerRef.current);
        buildLateJoinTimerRef.current = null;
      }
      if (pointerTimerRef.current !== null) {
        window.clearTimeout(pointerTimerRef.current);
        pointerTimerRef.current = null;
      }
      pendingPointerRef.current = null;

      if (leaving && !leaving.isCreator && savedPersonalMissionRef.current) {
        const backup = savedPersonalMissionRef.current;
        savedPersonalMissionRef.current = null;
        suppressLocalStorageRef.current = false;
        remoteApplyingRef.current = true;
        setMission(backup);
        clearMapSelections();
      } else {
        suppressLocalStorageRef.current = false;
        savedPersonalMissionRef.current = null;
      }

      buildSenderRef.current = null;
      buildRoomHasStateRef.current = false;
      buildRosterRef.current = [];
      buildSyncRevRef.current = 0;
      ctrlHeldRef.current = false;
      setCtrlPointerActive(false);
      setBuildPointers({});
      setBuildSession(null);
      setBuildRoomPath(null);
      if (reasonMessage) {
        say(reasonMessage, "warn");
      }
    },
    [clearMapSelections, say, setBuildRoomPath],
  );

  const handleStartBuildRoom = async () => {
    if (buildSession) {
      copyBuildLink(buildSession);
      return;
    }
    if (!buildViewer) {
      setBuildJoinModal({ requireAuthToCreate: true });
      return;
    }
    if (buildBusy) return;
    setBuildBusy(true);
    try {
      const res = await createBuildRoom();
      if (!res.session) {
        say(t("Failed to start build room"), "warn");
        return;
      }
      const session: BuildSession = { ...res.session, isCreator: true };
      suppressLocalStorageRef.current = false;
      savedPersonalMissionRef.current = null;
      buildSyncRevRef.current = 1;
      buildRoomHasStateRef.current = true;
      lastBroadcastMissionRef.current = missionRef.current;
      setBuildPointers({});
      setBuildSession(session);
      setBuildRoomPath(session);
      copyBuildLink(session);
    } catch {
      say(t("Failed to start build room"), "warn");
    } finally {
      setBuildBusy(false);
    }
  };

  const handleBuildJoined = useCallback(
    (session: BuildSession) => {
      setBuildJoinModal(null);
      setBuildPointers({});
      if (!session.isCreator) {
        if (missionRef.current) {
          savedPersonalMissionRef.current = missionRef.current;
        }
        suppressLocalStorageRef.current = true;
        buildRoomHasStateRef.current = false;
        buildSyncRevRef.current = 0;
        clearMapSelections();
      } else {
        suppressLocalStorageRef.current = false;
        savedPersonalMissionRef.current = null;
        buildRoomHasStateRef.current = true;
        buildSyncRevRef.current = Math.max(1, buildSyncRevRef.current);
      }
      setBuildSession(session);
      setBuildRoomPath(session);
    },
    [clearMapSelections, setBuildRoomPath],
  );

  const isSnapshotResponder = useCallback((requesterId: string): boolean => {
    const selfId = buildSessionRef.current?.identity;
    if (!selfId) return false;
    const candidates = buildRosterRef.current.filter(
      (p) => p.identity !== requesterId,
    );
    if (candidates.length === 0) return false;
    const hosts = candidates
      .filter((p) => p.isHost)
      .sort((a, b) => a.identity.localeCompare(b.identity));
    const pool =
      hosts.length > 0
        ? hosts
        : [...candidates].sort((a, b) => a.identity.localeCompare(b.identity));
    return pool[0]?.identity === selfId;
  }, []);

  const handleReceiveBuildPacket = useCallback(
    (packet: BuildSyncPacket, senderIdentity: string, senderName: string) => {
      const session = buildSessionRef.current;
      if (!session) return;

      if (packet.type === "build-request") {
        if (
          buildRoomHasStateRef.current &&
          missionRef.current &&
          isSnapshotResponder(senderIdentity)
        ) {
          flushPendingPatch();
          buildSenderRef.current?.sendPacket(
            {
              type: "build-snapshot",
              rev: buildSyncRevRef.current,
              mission: missionRef.current,
            },
            true,
            [senderIdentity],
          );
        }
        return;
      }

      if (senderIdentity === session.identity) return;

      if (packet.type === "build-pointer") {
        const ptr = packet.pointer;
        setBuildPointers((prev) => {
          if (!ptr) {
            if (!(senderIdentity in prev)) return prev;
            const next = { ...prev };
            delete next[senderIdentity];
            return next;
          }
          return {
            ...prev,
            [senderIdentity]: {
              id: senderIdentity,
              name: senderName,
              color: participantColor(senderIdentity),
              worldX: ptr.worldX,
              worldZ: ptr.worldZ,
            },
          };
        });
        return;
      }

      if (packet.type === "build-notice") {
        if (packet.kind === "generated") {
          say(
            tRef
              .current("{user} generated the mission")
              .replace("{user}", senderName),
          );
        }
        return;
      }

      if (packet.type === "build-snapshot") {
        if (
          !buildRoomHasStateRef.current ||
          packet.rev > buildSyncRevRef.current
        ) {
          buildSyncRevRef.current = Math.max(buildSyncRevRef.current, packet.rev);
          buildRoomHasStateRef.current = true;
          if (buildLateJoinTimerRef.current !== null) {
            window.clearTimeout(buildLateJoinTimerRef.current);
            buildLateJoinTimerRef.current = null;
          }
          remoteApplyingRef.current = true;
          setMission(sanitizeMission(packet.mission));
          clearMapSelections();
          if (genRef.current) setGenStale(true);
        }
        return;
      }

      if (packet.type === "build-replace") {
        if (pendingPatchTimerRef.current !== null) {
          window.clearTimeout(pendingPatchTimerRef.current);
          pendingPatchTimerRef.current = null;
        }
        pendingPatchRef.current = null;
        buildSyncRevRef.current = Math.max(buildSyncRevRef.current + 1, packet.rev);
        buildRoomHasStateRef.current = true;
        remoteApplyingRef.current = true;
        setMission(sanitizeMission(packet.mission));
        clearMapSelections();
        if (genRef.current) setGenStale(true);
        const reasonMsg: Record<BuildReplaceReason, string> = {
          terrain: "{user} changed the terrain",
          load: "{user} loaded a mission",
          reset: "{user} reset the mission",
          factions: "{user} changed factions",
          mods: "{user} changed mods",
        };
        say(tRef.current(reasonMsg[packet.reason]).replace("{user}", senderName));
        return;
      }

      // entity-upsert / entity-delete / field-patch
      if (packet.type === "entity-upsert" || packet.type === "entity-delete" || packet.type === "field-patch") {
        buildSyncRevRef.current = Math.max(buildSyncRevRef.current + 1, packet.rev);
        buildRoomHasStateRef.current = true;
        remoteApplyingRef.current = true;
        setMission((cur) => (cur ? applyBuildPacket(cur, packet).mission : cur));
        if (packet.type === "entity-delete") {
          const col = packet.collection;
          const delId = packet.id;
          if (col === "zones") {
            setSelectedZoneId((c) => (c === delId ? null : c));
            setSelectedOrigin((c) => (c?.zoneId === delId ? null : c));
            setSelectedElement((c) => (c?.zoneId === delId ? null : c));
            setOriginTarget((c) => (c?.zoneId === delId ? null : c));
            setElementTarget((c) => (c?.zoneId === delId ? null : c));
          } else if (col === "objectives") {
            setSelectedObjectiveId((c) => (c === delId ? null : c));
            setDeliveryTarget((c) => (c === delId ? null : c));
          } else if (col === "props") {
            setSelectedPropId((c) => (c === delId ? null : c));
          } else if (col === "markers") {
            setSelectedMarkerId((c) => (c === delId ? null : c));
          } else if (col === "sectors") {
            setSelectedSectorId((c) => (c === delId ? null : c));
          } else if (col === "lines") {
            setSelectedLineId((c) => (c === delId ? null : c));
          } else if (col === "spawnPoints") {
            setSelectedSpawnEl((c) => (c === `sp:${delId}` ? null : c));
          } else if (col === "crates") {
            setSelectedSpawnEl((c) => (c === `crate:${delId}` ? null : c));
          } else if (col === "vehicles") {
            setSelectedSpawnEl((c) => (c === `veh:${delId}` ? null : c));
          }
        }
        if (genRef.current) setGenStale(true);
      }
    },
    [clearMapSelections, flushPendingPatch, isSnapshotResponder, say],
  );

  const handleRemoteParticipantLeft = useCallback((identity: string) => {
    setBuildPointers((prev) => {
      if (!(identity in prev)) return prev;
      const next = { ...prev };
      delete next[identity];
      return next;
    });
  }, []);

  const handleParticipantsRosterChange = useCallback(
    (roster: { identity: string; isHost: boolean }[]) => {
      buildRosterRef.current = roster;
    },
    [],
  );

  const markFresh = (id: string) => {
    setFresh((f) => ({ ...f, [id]: true }));
    window.setTimeout(
      () =>
        setFresh((f) => {
          const next = { ...f };
          delete next[id];
          return next;
        }),
      650
    );
  };

  useEffect(() => {
    setMission(loadMission());
    setLangState(loadLang());

    let cancelled = false;
    fetchBuildMe().then((me) => {
      if (cancelled) return;
      setBuildAvailable(me.configured);
      setBuildViewer(me.viewer);

      if (!me.configured) return;
      const pathMatch = window.location.pathname.match(
        /^\/build\/([A-Za-z0-9]{4,12})\/?$/i,
      );
      const mockParam = new URLSearchParams(window.location.search)
        .get("buildroom")
        ?.trim()
        .toUpperCase();

      if (mockParam === "MOCK" && process.env.NODE_ENV !== "production") {
        const isGuest =
          new URLSearchParams(window.location.search).get("role") === "guest";
        if (isGuest) {
          joinBuildRoom("MOCK01", "Guest").then((res) => {
            if (!cancelled && res.session) handleBuildJoined(res.session);
          });
        } else {
          createBuildRoom().then((res) => {
            if (!cancelled && res.session) {
              handleBuildJoined({ ...res.session, isCreator: true });
            }
          });
        }
        return;
      }

      if (pathMatch) {
        setBuildJoinModal({ code: pathMatch[1].toUpperCase() });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [handleBuildJoined]);

  // Persist locally (unless suppressed for a non-creator joiner) and emit
  // granular sync diffs to Build Together peers.
  useEffect(() => {
    if (!mission) return;
    if (!suppressLocalStorageRef.current) {
      saveMission(mission);
    }
    if (
      !buildSessionRef.current ||
      !buildRoomHasStateRef.current ||
      !buildSenderRef.current
    ) {
      lastBroadcastMissionRef.current = mission;
      remoteApplyingRef.current = false;
      pendingReplaceReasonRef.current = null;
      return;
    }
    if (remoteApplyingRef.current) {
      remoteApplyingRef.current = false;
      lastBroadcastMissionRef.current = mission;
      pendingReplaceReasonRef.current = null;
      return;
    }
    const prev = lastBroadcastMissionRef.current;
    lastBroadcastMissionRef.current = mission;
    const explicitReason = pendingReplaceReasonRef.current;
    pendingReplaceReasonRef.current = null;
    if (!prev || prev === mission) return;

    const ops = diffMission(prev, mission, explicitReason ?? undefined);
    if (ops.length === 0) return;

    for (const op of ops) {
      if (op.type === "build-replace") {
        if (pendingPatchTimerRef.current !== null) {
          window.clearTimeout(pendingPatchTimerRef.current);
          pendingPatchTimerRef.current = null;
        }
        pendingPatchRef.current = null;
        buildSyncRevRef.current += 1;
        buildSenderRef.current.sendPacket(
          {
            type: "build-replace",
            rev: buildSyncRevRef.current,
            mission: op.mission,
            reason: op.reason,
          },
          true,
        );
      } else if (op.type === "entity-upsert") {
        flushPendingPatch();
        buildSyncRevRef.current += 1;
        buildSenderRef.current.sendPacket(
          {
            type: "entity-upsert",
            rev: buildSyncRevRef.current,
            collection: op.collection,
            item: op.item,
          },
          true,
        );
      } else if (op.type === "entity-delete") {
        flushPendingPatch();
        buildSyncRevRef.current += 1;
        buildSenderRef.current.sendPacket(
          {
            type: "entity-delete",
            rev: buildSyncRevRef.current,
            collection: op.collection,
            id: op.id,
          },
          true,
        );
      } else if (op.type === "field-patch") {
        if (!op.debouncable) {
          flushPendingPatch();
          buildSyncRevRef.current += 1;
          buildSenderRef.current.sendPacket(
            {
              type: "field-patch",
              rev: buildSyncRevRef.current,
              patch: op.patch,
            },
            true,
          );
        } else {
          const cur = pendingPatchRef.current ?? {};
          pendingPatchRef.current = {
            ...cur,
            ...op.patch,
            ...(cur.briefing || op.patch.briefing
              ? { briefing: { ...cur.briefing, ...op.patch.briefing } }
              : {}),
          };
          if (pendingPatchTimerRef.current !== null) {
            window.clearTimeout(pendingPatchTimerRef.current);
          }
          pendingPatchTimerRef.current = window.setTimeout(() => {
            pendingPatchTimerRef.current = null;
            flushPendingPatch();
          }, 250);
        }
      }
    }
  }, [mission, flushPendingPatch]);

  // Flush any debounced text/slider patch immediately on input blur while in a room.
  useEffect(() => {
    if (!buildSession) return;
    const onFocusOut = () => flushPendingPatch();
    window.addEventListener("focusout", onFocusOut);
    return () => window.removeEventListener("focusout", onFocusOut);
  }, [buildSession, flushPendingPatch]);

  // Track Ctrl key for live map pointer while in a Build Together room.
  useEffect(() => {
    if (!buildSession) {
      ctrlHeldRef.current = false;
      setCtrlPointerActive(false);
      setBuildPointers({});
      return;
    }
    const pushPointer = (pt: { worldX: number; worldZ: number }) => {
      const selfId = buildSessionRef.current?.identity;
      if (!selfId) return;
      const selfName =
        buildViewerRef.current?.displayName ??
        (buildSessionRef.current?.isCreator
          ? "Host"
          : selfId.startsWith("guest:")
            ? selfId.slice(6) || tRef.current("you")
            : tRef.current("you"));
      setBuildPointers((prev) => ({
        ...prev,
        [selfId]: {
          id: selfId,
          name: selfName,
          color: participantColor(selfId),
          worldX: pt.worldX,
          worldZ: pt.worldZ,
        },
      }));
      buildSenderRef.current?.sendPacket(
        { type: "build-pointer", pointer: pt },
        false,
      );
    };
    const clearPointer = () => {
      if (!ctrlHeldRef.current) return;
      ctrlHeldRef.current = false;
      setCtrlPointerActive(false);
      if (pointerTimerRef.current !== null) {
        window.clearTimeout(pointerTimerRef.current);
        pointerTimerRef.current = null;
      }
      pendingPointerRef.current = null;
      const selfId = buildSessionRef.current?.identity;
      if (selfId) {
        setBuildPointers((prev) => {
          if (!(selfId in prev)) return prev;
          const next = { ...prev };
          delete next[selfId];
          return next;
        });
      }
      buildSenderRef.current?.sendPacket(
        { type: "build-pointer", pointer: null },
        true,
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === "Control" && !ctrlHeldRef.current) {
        ctrlHeldRef.current = true;
        setCtrlPointerActive(true);
        const pt = lastMapPointRef.current;
        if (pt) {
          pushPointer({ worldX: pt.x, worldZ: pt.z });
        }
      } else if (e.key !== "Control" && ctrlHeldRef.current) {
        clearPointer();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control") clearPointer();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearPointer);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearPointer);
    };
  }, [buildSession]);

  const onMapHover = useCallback(
    (pt: { x: number; z: number } | null) => {
      lastMapPointRef.current = pt;
      if (!ctrlHeldRef.current || !buildSessionRef.current) return;
      const selfId = buildSessionRef.current.identity;
      if (!pt) {
        pendingPointerRef.current = null;
        if (pointerTimerRef.current !== null) {
          window.clearTimeout(pointerTimerRef.current);
          pointerTimerRef.current = null;
        }
        setBuildPointers((prev) => {
          if (!(selfId in prev)) return prev;
          const next = { ...prev };
          delete next[selfId];
          return next;
        });
        buildSenderRef.current?.sendPacket(
          { type: "build-pointer", pointer: null },
          true,
        );
        return;
      }
      const nextPt = { worldX: +pt.x.toFixed(1), worldZ: +pt.z.toFixed(1) };
      const selfName =
        buildViewerRef.current?.displayName ??
        (buildSessionRef.current.isCreator
          ? "Host"
          : selfId.startsWith("guest:")
            ? selfId.slice(6) || tRef.current("you")
            : tRef.current("you"));
      setBuildPointers((prev) => ({
        ...prev,
        [selfId]: {
          id: selfId,
          name: selfName,
          color: participantColor(selfId),
          worldX: nextPt.worldX,
          worldZ: nextPt.worldZ,
        },
      }));
      const now = performance.now();
      if (now - lastPointerSentAtRef.current >= 45) {
        lastPointerSentAtRef.current = now;
        pendingPointerRef.current = null;
        buildSenderRef.current?.sendPacket(
          { type: "build-pointer", pointer: nextPt },
          false,
        );
      } else {
        pendingPointerRef.current = nextPt;
        if (pointerTimerRef.current === null) {
          pointerTimerRef.current = window.setTimeout(() => {
            pointerTimerRef.current = null;
            const queued = pendingPointerRef.current;
            pendingPointerRef.current = null;
            if (queued && ctrlHeldRef.current) {
              lastPointerSentAtRef.current = performance.now();
              buildSenderRef.current?.sendPacket(
                { type: "build-pointer", pointer: queued },
                false,
              );
            }
          }, 45);
        }
      }
    },
    [],
  );

  // The 3D toggle lives in a desktop-only HUD cluster; if the window shrinks
  // to the mobile layout while 3D is up, fall back to 2D (no touch controls).
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => {
      if (mq.matches) {
        view3DRef.current = false;
        setView3DState(false);
      }
    };
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Disarm targeted placement modes cleanly if a collaborator deleted their target.
  useEffect(() => {
    if (placeMode === "qrf-origin" && !originTarget) setPlaceMode(null);
    if (placeMode === "zone-element" && !elementTarget) setPlaceMode(null);
    if (placeMode === "delivery" && !deliveryTarget) setPlaceMode(null);
  }, [placeMode, originTarget, elementTarget, deliveryTarget]);

  // Esc: cancel placement / dismiss the finished generate overlay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (genRef.current?.phase === "done") {
        genSnapshotRef.current = null;
        setGenStale(false);
        setGen(null);
      }
      else if (lineDraftRef.current.length > 0) {
        lineDraftRef.current = [];
        setLineDraftState([]);
      } else {
        setPlaceMode(null);
        setOriginTarget(null);
        setElementTarget(null);
        setSectorDraw(null);
        setPendingObjectiveType(null);
        setPendingPropRef(null);
        setPendingVehicleType(null);
        setDeliveryTarget(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);


  // Factions offered by the UI: vanilla + factions of enabled mods. Factions
  // without riflemen (e.g. RHS ION — player-character GUIDs unrecoverable)
  // are enemy-only.
  const factionKeys = Object.keys(FACTIONS).filter((k) => {
    const mod = factionMeta(k).mod;
    return !mod || (mission?.mods ?? []).includes(mod);
  });
  const playableFactionKeys = factionKeys.filter(
    (k) => Object.keys(FACTIONS[k].riflemen ?? {}).length > 0
  );
  // playableOnly marks factions with no enemy-side content (US_DESERT — a pure
  // reskin alias of US; SFS lost the flag when it gained AI groups in 2026-08)
  const enemyFactionKeys = factionKeys.filter((k) => !FACTIONS[k].playableOnly);
  // Alias factions (aliasOf) share their base faction's in-game FactionKey —
  // both sides of an alias pair in one mission would be the same faction.
  // The enemy dropdown shows conflicting options disabled (EnemyPanel).
  const aliasConflict = (a: string, b: string) =>
    a !== b && (FACTIONS[a]?.aliasOf ?? a) === (FACTIONS[b]?.aliasOf ?? b);

  const update = (patch: Partial<Mission>) => setMission((m) => (m ? { ...m, ...patch } : m));
  const updateSpawn = (patch: Partial<Mission["spawn"]>) =>
    setMission((m) => (m ? { ...m, spawn: { ...m.spawn, ...patch } } : m));
  const updateZone = (id: string, patch: Partial<Zone>) =>
    setMission((m) =>
      m ? { ...m, zones: m.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)) } : m
    );
  const removeZone = (id: string) => {
    setMission((m) => (m ? { ...m, zones: m.zones.filter((z) => z.id !== id) } : m));
    setSelectedZoneId((cur) => (cur === id ? null : cur));
    setSelectedOrigin((cur) => (cur?.zoneId === id ? null : cur));
    setSelectedElement((cur) => (cur?.zoneId === id ? null : cur));
    // Deleting the zone an origin/element placement was armed for cancels the mode
    setOriginTarget((cur) => {
      if (cur?.zoneId !== id) return cur;
      setPlaceMode((pm) => (pm === "qrf-origin" ? null : pm));
      return null;
    });
    setElementTarget((cur) => {
      if (cur?.zoneId !== id) return cur;
      setPlaceMode((pm) => (pm === "zone-element" ? null : pm));
      return null;
    });
  };
  /* ----- Advanced AI placement: zone elements ----- */
  const updateZoneElement = (zoneId: string, elementId: string, patch: Partial<ZoneElement>) =>
    setMission((m) =>
      m
        ? {
            ...m,
            zones: m.zones.map((zn) =>
              zn.id === zoneId
                ? { ...zn, elements: (zn.elements ?? []).map((el) => (el.id === elementId ? ({ ...el, ...patch } as ZoneElement) : el)) }
                : zn
            ),
          }
        : m
    );
  const removeZoneElement = (zoneId: string, elementId: string) => {
    setMission((m) =>
      m
        ? {
            ...m,
            zones: m.zones.map((zn) => {
              if (zn.id !== zoneId) return zn;
              const rest = (zn.elements ?? []).filter((el) => el.id !== elementId);
              const { elements: _drop, ...bare } = zn;
              void _drop;
              return rest.length ? { ...zn, elements: rest } : bare;
            }),
          }
        : m
    );
    setSelectedElement((cur) => (cur?.elementId === elementId ? null : cur));
    setElementTarget((cur) => {
      if (cur?.elementId !== elementId) return cur;
      setPlaceMode((pm) => (pm === "zone-element" ? null : pm));
      return null;
    });
  };
  const patchWaypoints = (zoneId: string, elementId: string, fn: (w: { x: number; z: number }[]) => { x: number; z: number }[]) =>
    setMission((m) =>
      m
        ? {
            ...m,
            zones: m.zones.map((zn) =>
              zn.id === zoneId
                ? {
                    ...zn,
                    elements: (zn.elements ?? []).map((el) =>
                      el.id === elementId && isPatrolElement(el) ? { ...el, waypoints: fn(el.waypoints) } : el
                    ),
                  }
                : zn
            ),
          }
        : m
    );
  const onWaypointMoved = (zoneId: string, elementId: string, wp: number, x: number, z: number) =>
    patchWaypoints(zoneId, elementId, (ws) => ws.map((w, i) => (i === wp ? { x, z } : w)));
  const removeZoneWaypoint = (zoneId: string, elementId: string, wp: number) => {
    patchWaypoints(zoneId, elementId, (ws) => ws.filter((_, i) => i !== wp));
    // Fix up the selection (indices shift), like onOriginRemoved
    setSelectedElement((cur) => {
      if (!cur || cur.elementId !== elementId || cur.wp === null) return cur;
      if (cur.wp === wp) return { ...cur, wp: null };
      return cur.wp > wp ? { ...cur, wp: cur.wp - 1 } : cur;
    });
  };
  /** Zone dot dragged: its elements (spawns + waypoints) travel with it. */
  const moveZone = (id: string, x: number, z: number) =>
    setMission((m) => {
      if (!m) return m;
      return {
        ...m,
        zones: m.zones.map((zn) => {
          if (zn.id !== id) return zn;
          const dx = x - zn.x;
          const dz = z - zn.z;
          const shift = (p: { x: number; z: number }) => ({ x: +(p.x + dx).toFixed(1), z: +(p.z + dz).toFixed(1) });
          return {
            ...zn,
            x,
            z,
            ...(zn.elements?.length
              ? {
                  elements: zn.elements.map((el) =>
                    isPatrolElement(el) ? { ...el, ...shift(el), waypoints: el.waypoints.map(shift) } : { ...el, ...shift(el) }
                  ),
                }
              : {}),
          };
        }),
      };
    });
  const updateObjective = (id: string, patch: Partial<MissionObjective>) =>
    setMission((m) =>
      m ? { ...m, objectives: m.objectives.map((o) => (o.id === id ? { ...o, ...patch } : o)) } : m
    );
  const removeObjective = (id: string) => {
    setMission((m) => (m ? { ...m, objectives: m.objectives.filter((o) => o.id !== id) } : m));
    setSelectedObjectiveId((cur) => (cur === id ? null : cur));
    // Deleting the objective an armed delivery placement was for cancels it
    setDeliveryTarget((cur) => {
      if (cur !== id) return cur;
      setPlaceMode((pm) => (pm === "delivery" ? null : pm));
      return null;
    });
  };
  const updateProp = (id: string, patch: Partial<MissionProp>) =>
    setMission((m) =>
      m ? { ...m, props: m.props.map((p) => (p.id === id ? { ...p, ...patch } : p)) } : m
    );
  const removeProp = (id: string) => {
    setMission((m) => (m ? { ...m, props: m.props.filter((p) => p.id !== id) } : m));
    setSelectedPropId((cur) => (cur === id ? null : cur));
  };
  const updateMarker = (id: string, patch: Partial<MissionMarker>) =>
    setMission((m) =>
      m ? { ...m, markers: m.markers.map((mk) => (mk.id === id ? { ...mk, ...patch } : mk)) } : m
    );
  const removeMarker = (id: string) => {
    setMission((m) => (m ? { ...m, markers: m.markers.filter((mk) => mk.id !== id) } : m));
    setSelectedMarkerId((cur) => (cur === id ? null : cur));
  };
  const updateSector = (id: string, patch: Partial<MissionSector>) =>
    setMission((m) =>
      m ? { ...m, sectors: m.sectors.map((s) => (s.id === id ? { ...s, ...patch } : s)) } : m
    );
  const removeSector = (id: string) => {
    setMission((m) => (m ? { ...m, sectors: m.sectors.filter((s) => s.id !== id) } : m));
    setSelectedSectorId((cur) => (cur === id ? null : cur));
  };

  const updateLine = (id: string, patch: Partial<MissionLine>) =>
    setMission((m) => (m ? { ...m, lines: m.lines.map((ln) => (ln.id === id ? { ...ln, ...patch } : ln)) } : m));
  const removeLine = (id: string) => {
    setMission((m) => (m ? { ...m, lines: m.lines.filter((ln) => ln.id !== id) } : m));
    setSelectedLineId((cur) => (cur === id ? null : cur));
  };

  /* ----- sector (TS_MapOverlay rectangle) placement + selection ----- */
  // Arming the draw mode and arming a click-place mode are mutually exclusive.
  const armSectorDraw = (kind: "ao" | "objective") => {
    setView3D(false); // rubber-band drawing is 2D-only (v1)
    setPlaceMode(null);
    setLineDraft([]);
    setOriginTarget(null);
    setSelectedSectorId(null);
    setSectorDraw((cur) => (cur === kind ? null : kind));
  };
  const armPlaceMode = (m: PlaceMode) => {
    setSectorDraw(null);
    if (m !== "line") setLineDraft([]);
    if (m !== "qrf-origin") setOriginTarget(null);
    if (m !== "zone-element") setElementTarget(null);
    if (m !== "objective") setPendingObjectiveType(null);
    if (m !== "prop") setPendingPropRef(null);
    if (m !== "spawn-vehicle") setPendingVehicleType(null);
    setPlaceMode(m);
  };
  /** Arm objective placement for a type from the panel picker (null = cancel). */
  const armObjectivePlace = (type: ObjectiveType | null) => {
    setSectorDraw(null);
    setOriginTarget(null);
    setDeliveryTarget(null);
    setPendingObjectiveType(type);
    setPlaceMode(type ? "objective" : null);
  };
  /** Arm prop placement for a prefab from the picker modal (null = cancel). */
  const armPropPlace = (ref: string | null) => {
    setSectorDraw(null);
    setOriginTarget(null);
    setDeliveryTarget(null);
    setPendingObjectiveType(null);
    setPendingPropRef(ref);
    setPlaceMode(ref ? "prop" : null);
  };
  /** Toggle delivery-point placement for a deliver objective (same id re-toggles off). */
  const armDeliveryPlace = (objectiveId: string) => {
    setSectorDraw(null);
    setOriginTarget(null);
    setPendingObjectiveType(null);
    setDeliveryTarget((cur) => {
      const same = cur === objectiveId;
      setPlaceMode(same ? null : "delivery");
      return same ? null : objectiveId;
    });
  };
  /** Toggle QRF origin placement for a zone+module (same pair re-toggles off). */
  const armOriginPlace = (zoneId: string, moduleType: string) => {
    setSectorDraw(null);
    setElementTarget(null);
    setOriginTarget((cur) => {
      const same = cur?.zoneId === zoneId && cur.moduleType === moduleType;
      setPlaceMode(same ? null : "qrf-origin");
      return same ? null : { zoneId, moduleType };
    });
  };
  /** Toggle Advanced element placement: elementId null = place a new element
   * of `kind` (next click = spawn point); an element id = append waypoints to
   * that patrol. Same target re-toggles off. */
  const armElementPlace = (zoneId: string, kind: ZoneElementKind, elementId: string | null) => {
    setSectorDraw(null);
    setOriginTarget(null);
    setZoneView("advanced");
    setZoneTab(kind);
    setElementTarget((cur) => {
      const same = cur?.zoneId === zoneId && cur.kind === kind && cur.elementId === elementId;
      setPlaceMode(same ? null : "zone-element");
      return same ? null : { zoneId, kind, elementId };
    });
  };
  /** Toggle Stop Artillery trigger placement (re-click cancels). */
  const armStopTriggerPlace = () => {
    setDeliveryTarget(null);
    armPlaceMode(placeMode === "arty-stop" ? null : "arty-stop");
  };
  const setAiArty = (patch: Partial<AiArtillery>) =>
    setMission((m) => (m ? { ...m, aiArty: { ...m.aiArty, ...patch } } : m));
  const onSectorDrawn = (kind: "ao" | "objective", x: number, z: number, length: number, width: number) => {
    const id = freshId();
    setMission((m) => (m ? { ...m, sectors: [...m.sectors, { id, kind, x, z, length, width, rotation: 0 }] } : m));
    revealLayer("markers");
    setSelectedSectorId(id);
    setSectorDraw(null);
    markFresh(id);
  };
  /* ----- lines (Ops Planner line tool) ----- */
  // Draw mode toggles from the Lines tab button (Draw line ↔ Cancel); drafting
  // is 2D-only (like the sector rubber band). Committing a line ends the mode
  // (user decision 2026-10-14 — Ops Planner keeps its Line tool armed instead).
  const armLineDraw = () => {
    setLineDraft([]);
    if (placeMode === "line") {
      setPlaceMode(null);
      return;
    }
    setView3D(false);
    setSelectedLineId(null);
    setSelectedMarkerId(null);
    armPlaceMode("line");
  };
  /** Commit the draft as a line (≥ 2 distinct points) and leave draw mode;
   * fewer points just clears the draft and keeps the mode armed. */
  const finishLine = () => {
    // A double-click lands two clicks on the same spot first — drop repeats
    const pts = lineDraftRef.current.filter(
      (p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) >= 0.5
    );
    setLineDraft([]);
    if (pts.length < 2) return;
    const line: MissionLine = { id: freshLineId(), color: lineTemplate.color, width: lineTemplate.width, points: pts };
    setMission((m) => (m ? { ...m, lines: [...m.lines, line] } : m));
    setPlaceMode(null);
    revealLayer("markers");
    markFresh(line.id);
  };
  const onLineClick = (id: string) => {
    setSelectedLineId(id);
    setSelectedMarkerId(null);
    setSelectedSectorId(null);
    setMarkersTab("lines");
    setStep("markers");
  };
  // The draw mode belongs to the Lines tab in 2D: leaving the tab/step or
  // flipping to 3D disarms it and drops the draft (map clicks on other
  // entities can switch steps without going through goStep).
  useEffect(() => {
    if (placeMode === "line" && (step !== "markers" || markersTab !== "lines" || view3D)) {
      setPlaceMode(null);
      lineDraftRef.current = [];
      setLineDraftState([]);
    }
  }, [placeMode, step, markersTab, view3D]);
  // Delete / Backspace removes the selected line (Ops Planner shortcut).
  useEffect(() => {
    if (!selectedLineId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      e.preventDefault();
      removeLine(selectedLineId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLineId]);

  // Leaving the Sectors sub-tab disarms a pending draw mode.
  const goMarkersTab = (tab: MarkersTab) => {
    if (tab !== "sectors") setSectorDraw(null);
    setMarkersTab(tab);
  };
  const onSectorClick = (id: string) => {
    setSelectedSectorId(id);
    setSelectedMarkerId(null);
    setSelectedLineId(null);
    setMarkersTab("sectors");
    setStep("markers");
  };

  /** Everything that must change together when the enemy faction changes.
   * Faction-specific patrol keys reset to the new enemy's default armed
   * candidate; MODDED vehicle keys are side-agnostic and survive the change. */
  const enemyPatch = (ef: string, zones: Zone[]): Partial<Mission> => ({
    enemyFaction: ef,
    enemyGroupSets: [FACTIONS[ef].defaultGroupSet],
    // Advanced elements: re-default roster ids / faction vehicle keys for the new enemy
    zones: retargetZoneElements(zones, ef, [FACTIONS[ef].defaultGroupSet]).map((zn) => ({
      ...zn,
      modules: zn.modules.map((mm) =>
        mm.vehicles
          ? {
              ...mm,
              vehicles: [
                ...mm.vehicles.filter((k) => !!MOD_VEHICLES[k]),
                ...FACTIONS[ef].patrolVehicleKeys.slice(0, 1),
              ],
            }
          : mm
      ),
    })),
  });

  const setPlayableFaction = (pf: string) => {
    if (!mission) return;
    pendingReplaceReasonRef.current = "factions";
    const sub = Object.keys(FACTIONS[pf].riflemen)[0];
    const patch: Partial<Mission> = {
      playableFaction: pf,
      playableSubfaction: sub,
      arsenal: defaultArsenal(pf, sub),
      groups: retargetSlots(
        mission.groups,
        { faction: mission.playableFaction, subfaction: mission.playableSubfaction },
        { faction: pf, subfaction: sub },
      ),
      // Faction vehicles reset with the faction; modded vehicles are
      // side-agnostic and keep their placement across faction changes
      spawn: { ...mission.spawn, vehicles: mission.spawn.vehicles.filter((v) => !!MOD_VEHICLES[v.type]) },
    };
    if (pf === mission.enemyFaction || aliasConflict(pf, mission.enemyFaction)) {
      const nextEnemy = enemyFactionKeys.find((f) => f !== pf && !aliasConflict(f, pf));
      if (nextEnemy) Object.assign(patch, enemyPatch(nextEnemy, mission.zones));
    }
    update(patch);
  };

  const setEnemyFaction = (ef: string) => {
    if (!mission) return;
    pendingReplaceReasonRef.current = "factions";
    update(enemyPatch(ef, mission.zones));
  };

  /** Move the playable side to `pf` keeping every pick that still resolves
   * there (subfaction, chosen loadouts, spawn vehicles; the arsenal is
   * re-sanitized by the caller). Used for alias hops (US ⇄ US_DESERT,
   * SFS_US → US): an alias inherits its base's rosters, so toggling a camo
   * pack must not wipe the user's setup. Anything that doesn't resolve falls
   * back exactly like a manual faction change. */
  const aliasHopPatch = (pf: string): Partial<Mission> => {
    if (!mission) return {};
    const F = FACTIONS[pf];
    const sub = F.riflemen[mission.playableSubfaction]
      ? mission.playableSubfaction
      : Object.keys(F.riflemen)[0];
    return {
      playableFaction: pf,
      playableSubfaction: sub,
      groups: retargetSlots(
        mission.groups,
        { faction: mission.playableFaction, subfaction: mission.playableSubfaction },
        { faction: pf, subfaction: sub },
      ),
      spawn: {
        ...mission.spawn,
        vehicles: mission.spawn.vehicles.filter((v) => !!F.vehicles?.[v.type] || !!MOD_VEHICLES[v.type]),
      },
    };
  };

  /** Toggle enabled mods; factions of a disabled mod fall back to vanilla
   * defaults (with the same cascades as a manual faction change). Enabling a
   * mod whose faction is a `defaultWhenEnabled` alias of the current playable
   * faction switches the players onto it (camo packs: US → US_DESERT). */
  const setMods = (mods: string[]) => {
    if (!mission) return;
    pendingReplaceReasonRef.current = "mods";
    const allowed = (k: string) => {
      const mod = factionMeta(k).mod;
      return !mod || mods.includes(mod);
    };
    const patch: Partial<Mission> = { mods };
    let playable = mission.playableFaction;
    if (!allowed(playable)) {
      const base = FACTIONS[playable]?.aliasOf;
      if (base && allowed(base)) {
        // Disabling an alias pack: back to its base faction, picks preserved
        playable = base;
        Object.assign(patch, aliasHopPatch(playable));
      } else {
        playable = "US";
        const sub = Object.keys(FACTIONS[playable].riflemen)[0];
        Object.assign(patch, {
          playableFaction: playable,
          playableSubfaction: sub,
          arsenal: defaultArsenal(playable, sub),
          groups: retargetSlots(
            mission.groups,
            { faction: mission.playableFaction, subfaction: mission.playableSubfaction },
            { faction: playable, subfaction: sub },
          ),
          spawn: { ...mission.spawn, vehicles: mission.spawn.vehicles.filter((v) => !!MOD_VEHICLES[v.type]) },
        });
      }
    } else {
      const justEnabled = mods.filter((id) => !mission.mods.includes(id));
      const target = Object.keys(FACTIONS).find((k) => {
        const f = FACTIONS[k];
        return !!f.defaultWhenEnabled && f.aliasOf === playable && justEnabled.includes(f.mod ?? "");
      });
      if (target) {
        playable = target;
        Object.assign(patch, aliasHopPatch(playable));
      }
    }
    if (
      !allowed(mission.enemyFaction) ||
      mission.enemyFaction === playable ||
      aliasConflict(mission.enemyFaction, playable)
    ) {
      const nextEnemy = Object.keys(FACTIONS).find(
        (f) => allowed(f) && !FACTIONS[f].playableOnly && f !== playable && !aliasConflict(f, playable)
      );
      if (nextEnemy) Object.assign(patch, enemyPatch(nextEnemy, mission.zones));
    }
    // Disabling a mod also scrubs its items from the arsenal (unless the
    // playable cascade above already reset it to the new faction's default).
    if (!patch.arsenal) {
      patch.arsenal = sanitizeArsenal(
        mission.arsenal,
        mods,
        playable,
        patch.playableSubfaction ?? mission.playableSubfaction
      );
    }
    // Disabling a VEHICLE mod scrubs its vehicles everywhere they can be
    // referenced (spawn elements, zone patrol/QRF selections, deliver/destroy
    // objective targets) — computed on the merged view so the cascades above
    // aren't clobbered.
    Object.assign(
      patch,
      scrubVehicleMods(
        {
          ...mission,
          ...patch,
          spawn: patch.spawn ?? mission.spawn,
          zones: patch.zones ?? mission.zones,
        } as Mission,
        mods
      )
    );
    update(patch);
  };

  // An edit belongs to the LOADOUT: every seat carrying that kit gets it (undefined = back to the default)
  const setKitEdit = (prefab: string, edit: KitEdit | undefined) => {
    if (!mission) return;
    const next = { ...mission.kitEdits };
    if (edit) next[prefab] = edit;
    else delete next[prefab];
    update({ kitEdits: next });
  };

  const goStep = (s: StepId) => {
    setPlaceMode(null);
    setOriginTarget(null);
    setElementTarget(null);
    setSectorDraw(null);
    setPendingObjectiveType(null);
    setPendingPropRef(null);
    setPendingVehicleType(null);
    setDeliveryTarget(null);
    setStep(s);
  };

  // Prefilled task texts for a freshly placed objective (current UI lang).
  // Completion feedback is the native ON_FINISH task notification (carries the
  // task title) — no per-objective hint texts since 2026-08-02.
  const objectiveTextDefaults = (type: ObjectiveType) =>
    type === "hvt"
      ? {
          taskTitle: t("Eliminate the HVT"),
          taskDesc: t("Find and eliminate the enemy officer in the area."),
        }
      : type === "clear"
        ? {
            taskTitle: t("Clear the area"),
            taskDesc: t("Clear all enemy forces from the designated area."),
          }
        : type === "destroy"
          ? {
              taskTitle: t("Destroy the target"),
              taskDesc: t("Find and destroy the designated target."),
            }
          : type === "deliver"
            ? {
                taskTitle: t("Deliver the vehicle"),
                taskDesc: t("Get the vehicle to the delivery point intact."),
              }
            : {
                taskTitle: t("Reach the location"),
                taskDesc: t("Get to the designated location."),
              };

  const onMapClick = (x: number, z: number) => {
    if (!mission) return;
    if (!placeMode) {
      setSelectedMarkerId(null);
      setSelectedZoneId(null);
      setSelectedSectorId(null);
      setSelectedLineId(null);
      setSelectedOrigin(null);
      setSelectedObjectiveId(null);
      setSelectedPropId(null);
      setStopTriggerSelected(false);
      setSelectedSpawnEl(null);
      setSelectedElement(null);
      return;
    }
    const xi = +x.toFixed(1);
    const zi = +z.toFixed(1);
    revealLayer(placeModeLayer(placeMode));
    if (placeMode === "line") {
      // Vertex of the line being drawn; double-click / Finish commits
      setLineDraft([...lineDraftRef.current, { x: xi, z: zi }]);
    } else if (placeMode === "spawn") {
      // First placement: spawn point at the click + one crate. Everything
      // else is added via per-element map-click placement ("spawn" mode is
      // only reachable from the un-placed state — Move spawn was removed
      // 2026-08-19; relocating means Remove spawn + rebuild).
      update({ spawn: materializeSpawnAt(xi, zi) });
      mapApi()?.addPing(xi, zi, "#3fa9f5");
      markFresh("spawn");
      setPlaceMode(null);
    } else if (placeMode === "spawn-point") {
      const id = freshSpawnElemId();
      setMission((m) =>
        m && m.spawn.spawnPoints.length < 8
          ? { ...m, spawn: { ...m.spawn, spawnPoints: [...m.spawn.spawnPoints, { id, x: xi, z: zi, denied: [] }] } }
          : m
      );
      setSelectedSpawnEl(`sp:${id}`);
      mapApi()?.addPing(xi, zi, "#50c878");
      setPlaceMode(null);
    } else if (placeMode === "spawn-crate") {
      const id = freshSpawnElemId();
      setMission((m) =>
        m && m.spawn.crates.length < 8
          ? { ...m, spawn: { ...m.spawn, crates: [...m.spawn.crates, { id, x: xi, z: zi, rotation: 0 }] } }
          : m
      );
      setSelectedSpawnEl(`crate:${id}`);
      mapApi()?.addPing(xi, zi, "#50c878");
      setPlaceMode(null);
    } else if (placeMode === "spawn-vehicle" && pendingVehicleType) {
      const id = freshSpawnElemId();
      const type = pendingVehicleType;
      // Faction switched while armed → the type no longer resolves; disarm.
      // Mod vehicles (Dax Humvees…) are side-agnostic and live in MOD_VEHICLES, not the faction dict.
      if (!FACTIONS[mission.playableFaction]?.vehicles?.[type] && !MOD_VEHICLES[type]) {
        setPlaceMode(null);
        setPendingVehicleType(null);
        return;
      }
      setMission((m) =>
        m
          ? { ...m, spawn: { ...m.spawn, vehicles: [...m.spawn.vehicles, { id, type, x: xi, z: zi, rotation: 0 }] } }
          : m
      );
      setSelectedSpawnEl(`veh:${id}`);
      mapApi()?.addPing(xi, zi, "#f5c542");
      setPlaceMode(null);
      setPendingVehicleType(null);
    } else if (placeMode === "spawn-farp") {
      updateSpawn({ farp: true, farpPos: { x: xi, z: zi, rotation: 0 } });
      setSelectedSpawnEl("farp");
      mapApi()?.addPing(xi, zi, "#3fa9f5");
      setPlaceMode(null);
    } else if (placeMode === "zone") {
      const zone: Zone = {
        id: freshId(),
        x: xi,
        z: zi,
        radius: 200,
        // clean state (user decision 2026-09-22): no module pre-ticked, the
        // mission maker picks what the zone does
        modules: [],
      };
      setMission((m) => (m ? { ...m, zones: [...m.zones, zone] } : m));
      setSelectedZoneId(zone.id);
      // A fresh zone always opens on the Simple view (the view/tab state is
      // global and would otherwise carry over from the previously edited zone)
      setZoneView("simple");
      setZoneTab("foot-patrol");
      mapApi()?.addPing(xi, zi, "#9333ea");
      markFresh(zone.id);
      setPlaceMode(null);
    } else if (placeMode === "objective" && pendingObjectiveType) {
      const type = pendingObjectiveType;
      const d = objectiveTextDefaults(type);
      const objective: MissionObjective = {
        id: freshId(),
        type,
        x: xi,
        z: zi,
        radius: objectiveRadius(type),
        objectRef:
          type === "destroy" ? DEFAULT_DESTROY_OBJECT : type === "deliver" ? DEFAULT_DELIVER_VEHICLE : undefined,
        delivery: type === "deliver" ? null : undefined,
        deliveryRadius: type === "deliver" ? 25 : undefined,
        ...d,
      };
      setMission((m) => (m ? { ...m, objectives: [...m.objectives, objective] } : m));
      setSelectedObjectiveId(objective.id);
      mapApi()?.addPing(xi, zi, OBJECTIVE_COLOR);
      markFresh(objective.id);
      setPlaceMode(null);
      setPendingObjectiveType(null);
    } else if (placeMode === "prop" && pendingPropRef) {
      // Pick-first flow: the prefab was chosen in the modal before arming
      const prop: MissionProp = { id: freshId(), ref: pendingPropRef, x: xi, z: zi, rotation: 0, defense: false };
      setMission((m) => (m ? { ...m, props: [...m.props, prop] } : m));
      setSelectedPropId(prop.id);
      mapApi()?.addPing(xi, zi, PROP_COLOR);
      markFresh(prop.id);
      setPlaceMode(null);
      setPendingPropRef(null);
    } else if (placeMode === "arty-stop") {
      // Single trigger; moving it afterwards = dragging the map badge
      setAiArty({ stopTrigger: { x: xi, z: zi, radius: STOP_TRIGGER_RADIUS.default } });
      setStopTriggerSelected(true);
      mapApi()?.addPing(xi, zi, ARTY_STOP_COLOR);
      markFresh("arty-stop");
      setPlaceMode(null);
    } else if (placeMode === "delivery" && deliveryTarget) {
      updateObjective(deliveryTarget, { delivery: { x: xi, z: zi } });
      setSelectedObjectiveId(deliveryTarget);
      mapApi()?.addPing(xi, zi, OBJECTIVE_COLOR);
      setPlaceMode(null);
      setDeliveryTarget(null);
    } else if (placeMode === "qrf-origin" && originTarget) {
      // Stays armed for multi-drop (like markers) until the module's origin
      // cap is reached; the panel button re-toggle / Esc cancels earlier.
      const zn = mission.zones.find((z) => z.id === originTarget.zoneId);
      const mm = zn?.modules.find((m2) => m2.type === originTarget.moduleType);
      const cap =
        ZONE_MODULES.find((d) => d.type === originTarget.moduleType)?.maxOrigins ?? 3;
      const cur = mm?.origins ?? [];
      if (!zn || !mm || cur.length >= cap) {
        setPlaceMode(null);
        setOriginTarget(null);
        return;
      }
      updateZone(zn.id, {
        modules: zn.modules.map((m2) =>
          m2.type === mm.type ? { ...m2, origins: [...cur, { x: xi, z: zi }] } : m2
        ),
      });
      mapApi()?.addPing(xi, zi, ORIGIN_COLORS[originTarget.moduleType] ?? "#f97316");
      if (cur.length + 1 >= cap) {
        setPlaceMode(null);
        setOriginTarget(null);
      }
    } else if (placeMode === "zone-element" && elementTarget) {
      // Advanced AI placement. Phase 1 (elementId null): the click IS the
      // element — the card appears at once with defaults; patrols then stay
      // armed to append waypoints (phase 2) until the cap, a re-toggle or Esc.
      const zn = mission.zones.find((z) => z.id === elementTarget.zoneId);
      const disarm = () => {
        setPlaceMode(null);
        setElementTarget(null);
      };
      if (!zn) return disarm();
      if (elementTarget.elementId === null) {
        const count = (zn.elements ?? []).filter((e) => e.kind === elementTarget.kind).length;
        if (count >= ZONE_ELEMENT_CAPS[elementTarget.kind]) return disarm();
        const el = newZoneElement(elementTarget.kind, xi, zi, zn, mission);
        updateZone(zn.id, { elements: [...(zn.elements ?? []), el] });
        setSelectedElement({ zoneId: zn.id, elementId: el.id, wp: null });
        mapApi()?.addPing(xi, zi, ZONE_ELEMENT_COLORS[elementTarget.kind]);
        markFresh(el.id);
        if (isPatrolElement(el)) setElementTarget({ ...elementTarget, elementId: el.id });
        else disarm();
      } else {
        const el = (zn.elements ?? []).find((e) => e.id === elementTarget.elementId);
        if (!el || !isPatrolElement(el) || el.waypoints.length >= ZONE_ELEMENT_MAX_WAYPOINTS) return disarm();
        updateZoneElement(zn.id, el.id, { waypoints: [...el.waypoints, { x: xi, z: zi }] } as Partial<ZoneElement>);
        setSelectedElement({ zoneId: zn.id, elementId: el.id, wp: el.waypoints.length });
        mapApi()?.addPing(xi, zi, ZONE_ELEMENT_COLORS[elementTarget.kind]);
        if (el.waypoints.length + 1 >= ZONE_ELEMENT_MAX_WAYPOINTS) disarm();
      }
    }
  };

  // Bumped on every map zone-click so the panel re-reveals the card even when
  // the same zone is clicked again.
  const [zoneRevealSeq, setZoneRevealSeq] = useState(0);
  const onZoneClick = (id: string) => {
    setSelectedZoneId(id);
    setZoneRevealSeq((s) => s + 1);
    setStep("zones");
  };

  const selectAndFocusZone = (id: string) => {
    revealLayer("zones");
    setSelectedZoneId(id);
    // The armed element placement lives on the expanded card — collapsing that
    // card (selecting another zone) cancels it.
    setElementTarget((cur) => {
      if (!cur || cur.zoneId === id) return cur;
      setPlaceMode((pm) => (pm === "zone-element" ? null : pm));
      return null;
    });
    const zn = mission?.zones.find((z) => z.id === id);
    if (zn) focusOn(zn.x, zn.z, zn.radius * 1.5);
  };

  /* ----- objective selection (panel card ↔ map badge, two-way) ----- */
  const [objectiveRevealSeq, setObjectiveRevealSeq] = useState(0);
  const onObjectiveClick = (id: string) => {
    setSelectedObjectiveId(id);
    setObjectiveRevealSeq((s) => s + 1);
    setStep("objectives");
  };
  const selectAndFocusObjective = (id: string) => {
    revealLayer("objectives");
    setSelectedObjectiveId(id);
    const o = mission?.objectives.find((ob) => ob.id === id);
    if (o) focusOn(o.x, o.z, Math.max(200, (o.radius ?? 0) * 1.5));
  };

  /* ----- prop selection (panel card ↔ map badge, two-way) ----- */
  const [propRevealSeq, setPropRevealSeq] = useState(0);
  const onPropClick = (id: string) => {
    setSelectedPropId(id);
    setPropRevealSeq((s) => s + 1);
    setStep("props");
  };
  const selectAndFocusProp = (id: string) => {
    revealLayer("props");
    setSelectedPropId(id);
    const p = mission?.props.find((pr) => pr.id === id);
    if (p) focusOn(p.x, p.z, 150);
  };

  /* ----- Stop Artillery trigger selection (panel card ↔ map badge) ----- */
  const [stopTriggerRevealSeq, setStopTriggerRevealSeq] = useState(0);
  const onStopTriggerClick = () => {
    setStopTriggerSelected(true);
    setStopTriggerRevealSeq((s) => s + 1);
    setStep("enemy");
  };
  const selectAndFocusStopTrigger = () => {
    setStopTriggerSelected(true);
    const st = mission?.aiArty.stopTrigger;
    if (st) focusOn(st.x, st.z, Math.max(200, st.radius * 1.5));
  };
  const removeStopTrigger = () => {
    setAiArty({ stopTrigger: null });
    setStopTriggerSelected(false);
    if (placeMode === "arty-stop") setPlaceMode(null);
  };

  /* ----- spawn element selection / move / rotate (map-side) ----- */
  const [spawnRevealSeq, setSpawnRevealSeq] = useState(0);
  const onSpawnElementClick = (key: string) => {
    setSelectedSpawnEl(key);
    setSpawnRevealSeq((s) => s + 1);
    setStep("spawn");
  };
  /** Panel row click → select the element on the map and fly to it. */
  const selectAndFocusSpawnEl = (key: string) => {
    setSelectedSpawnEl(key);
    const sp = mission?.spawn;
    if (!sp) return;
    let pos: { x: number; z: number } | undefined;
    if (key === "farp") pos = sp.farpPos;
    else if (key.startsWith("sp:")) pos = sp.spawnPoints.find((p) => p.id === key.slice(3));
    else if (key.startsWith("crate:")) pos = sp.crates.find((c) => c.id === key.slice(6));
    else if (key.startsWith("veh:")) pos = sp.vehicles.find((v) => v.id === key.slice(4));
    if (pos) focusOn(pos.x, pos.z, 150);
  };
  const patchSpawnElement = (key: string, patch: { x?: number; z?: number; rotation?: number }) =>
    setMission((m) => {
      if (!m) return m;
      const sp = m.spawn;
      if (key === "farp") return { ...m, spawn: { ...sp, farpPos: { ...sp.farpPos, ...patch } } };
      if (key.startsWith("sp:") && patch.x !== undefined && patch.z !== undefined) {
        const id = key.slice("sp:".length);
        return {
          ...m,
          spawn: {
            ...sp,
            spawnPoints: sp.spawnPoints.map((p) => (p.id === id ? { ...p, x: patch.x!, z: patch.z! } : p)),
          },
        };
      }
      if (key.startsWith("crate:")) {
        const id = key.slice("crate:".length);
        return { ...m, spawn: { ...sp, crates: sp.crates.map((c) => (c.id === id ? { ...c, ...patch } : c)) } };
      }
      if (key.startsWith("veh:")) {
        const id = key.slice("veh:".length);
        return { ...m, spawn: { ...sp, vehicles: sp.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)) } };
      }
      return m;
    });
  const onSpawnElementMoved = (key: string, x: number, z: number) => patchSpawnElement(key, { x, z });
  const onSpawnElementRotated = (key: string, rotation: number) => patchSpawnElement(key, { rotation });

  /* ----- QRF origin selection (panel row ↔ map badge, two-way) ----- */
  const selectOriginFromPanel = (zoneId: string, moduleType: string, index: number) => {
    revealLayer("zones");
    setSelectedOrigin({ zoneId, moduleType, index });
    const o = mission?.zones
      .find((z) => z.id === zoneId)
      ?.modules.find((m2) => m2.type === moduleType)?.origins?.[index];
    if (o) focusOn(o.x, o.z, 200);
  };
  const onOriginMapClick = (zoneId: string, moduleType: string, index: number) => {
    setSelectedOrigin({ zoneId, moduleType, index });
    setSelectedZoneId(zoneId);
    setZoneRevealSeq((s) => s + 1);
    setStep("zones");
  };
  /** Fix up the selection when an origin row is deleted (indices shift). */
  const onOriginRemoved = (zoneId: string, moduleType: string, index: number) =>
    setSelectedOrigin((cur) => {
      if (!cur || cur.zoneId !== zoneId || cur.moduleType !== moduleType) return cur;
      if (cur.index === index) return null;
      return cur.index > index ? { ...cur, index: cur.index - 1 } : cur;
    });

  /* ----- Advanced element selection (panel card ↔ map badge, two-way) ----- */
  const selectElementFromPanel = (zoneId: string, elementId: string, wp: number | null) => {
    revealLayer("zones");
    setSelectedElement({ zoneId, elementId, wp });
    const el = mission?.zones.find((z) => z.id === zoneId)?.elements?.find((e) => e.id === elementId);
    if (!el) return;
    if (wp !== null && isPatrolElement(el) && el.waypoints[wp]) focusOn(el.waypoints[wp].x, el.waypoints[wp].z, 120);
    else focusOn(el.x, el.z, 150);
  };
  const onElementMapClick = (zoneId: string, elementId: string, wp: number | null) => {
    const el = mission?.zones.find((z) => z.id === zoneId)?.elements?.find((e) => e.id === elementId);
    setSelectedElement({ zoneId, elementId, wp });
    setSelectedZoneId(zoneId);
    setZoneView("advanced");
    if (el) setZoneTab(el.kind);
    // no zoneRevealSeq bump: ZoneAdvanced scrolls the element card itself, and the
    // zone-card reveal would re-align the (taller-than-panel) card's top instead
    setStep("zones");
  };

  const onMarkerClick = (id: string) => {
    setSelectedMarkerId((cur) => (cur === id ? null : id));
    setSelectedSectorId(null);
    setSelectedLineId(null);
    const mk = mission?.markers.find((m2) => m2.id === id);
    if (mk) setMarkersTab(mk.kind);
    setStep("markers");
  };

  /* ----- marker drag-and-drop from the panel ----- */
  // Desktop: the 360px panel floats OVER the full-bleed map, so a clientX gate
  // (392 = 16 + panel + 16) rejects drops over the panel. Mobile (<768px): the
  // bottom panel doesn't overlap the map, so screenToWorld's rect check is enough.
  const overPanelGate = (clientX: number) =>
    !window.matchMedia("(min-width: 768px)").matches || clientX >= 392;
  const onMarkerDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      const move = (ev: PointerEvent) => {
        const over = !!mapApi()?.screenToWorld(ev.clientX, ev.clientY) && overPanelGate(ev.clientX);
        setGhost({ x: ev.clientX, y: ev.clientY, over });
      };
      const cleanup = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cancel);
        setGhost(null);
      };
      // OS-interrupted touch (incoming call, gesture takeover): drop nothing
      const cancel = () => cleanup();
      const up = (ev: PointerEvent) => {
        cleanup();
        const world = mapApi()?.screenToWorld(ev.clientX, ev.clientY);
        if (world && overPanelGate(ev.clientX)) {
          const id = freshId();
          revealLayer("markers");
          setMission((m) =>
            m ? { ...m, markers: [...m.markers, { ...markerDraft, id, x: world.x, z: world.z }] } : m
          );
          mapApi()?.addPing(world.x, world.z, "#f4db50");
          markFresh(id);
        }
      };
      setGhost({ x: e.clientX, y: e.clientY, over: false });
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
    },
    [markerDraft]
  );

  /* ----- generate flow ----- */
  // Generate = validation + the staged progress theater ending in the MISSION
  // READY state; the real folder-pick export runs from the Download button
  // (its click provides the user activation showDirectoryPicker needs).
  // When in Build Together, freeze a deep-cloned snapshot at click time and
  // sync any newly minted GUIDs so collaborators keep editing safely.
  const validateForGenerate = (m: Mission): boolean => {
    if (!m.spawn.placed) {
      say(t("Place a spawn point first (Spawn tab)."), "warn");
      goStep("spawn");
      return false;
    }
    const issue = squadIssue(m);
    if (issue === "no-groups") {
      say(t("Add at least one squad (Players tab)."), "warn");
      goStep("players");
      return false;
    }
    if (issue === "missing-loadout") {
      say(t("Pick a loadout for every slot (Players tab)."), "warn");
      goStep("players");
      return false;
    }
    if (m.objectives.some((o) => o.type === "deliver" && !o.delivery)) {
      say(t("Place a delivery point for every Deliver Vehicle objective (Objectives tab)."), "warn");
      goStep("objectives");
      return false;
    }
    if (missionHasIncompletePatrol(m)) {
      say(t("Every manually placed patrol needs at least one waypoint (Zones tab, Advanced)."), "warn");
      goStep("zones");
      return false;
    }
    return true;
  };

  const busy = gen?.phase === "run";
  const doGenerate = () => {
    if (!mission || busy) return;
    if (!validateForGenerate(mission)) return;
    const freshened = freshenGuids(mission);
    if (freshened !== mission) setMission(freshened);
    genSnapshotRef.current = structuredClone(freshened);
    setGenStale(false);
    if (buildSession && buildRoomHasStateRef.current) {
      buildSenderRef.current?.sendPacket(
        { type: "build-notice", kind: "generated" },
        true,
      );
    }
    setGen({ phase: "run", stage: 0 });
    let stage = 0;
    const ticker = window.setInterval(() => {
      stage += 1;
      if (stage >= GEN_STAGES.length) {
        window.clearInterval(ticker);
        setGen((g) => (g && g.phase === "run" ? { ...g, stage: GEN_STAGES.length } : g));
        window.setTimeout(() => setGen((g) => (g && g.phase === "run" ? { ...g, phase: "done" } : g)), 350);
      } else {
        setGen((g) => (g && g.phase === "run" ? { ...g, stage } : g));
      }
    }, 480);
  };

  const refreshGenSnapshot = () => {
    if (!mission) return;
    if (!validateForGenerate(mission)) {
      genSnapshotRef.current = null;
      setGenStale(false);
      setGen(null);
      return;
    }
    const freshened = freshenGuids(mission);
    if (freshened !== mission) setMission(freshened);
    genSnapshotRef.current = structuredClone(freshened);
    setGenStale(false);
  };

  const doDownload = async () => {
    const source = genSnapshotRef.current ?? mission;
    if (!source) return;
    // A renamed mission is a new addon — re-mint guids so two exports never
    // share resource GUIDs; setMission persists them for stable re-exports
    const m = freshenGuids(source);
    if (m !== source && mission && m.guidsName === missionIds(mission).name) {
      setMission((cur) => (cur ? { ...cur, guids: m.guids, guidsName: m.guidsName } : cur));
    }
    try {
      const { fileCount, dirName } = await exportMission(m);
      // Fire-and-forget: archive the generated mission server-side (stats +
      // recoverable copy). Export success never depends on this.
      fetch("/api/generated", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(m),
      }).catch(() => {});
      genSnapshotRef.current = null;
      setGenStale(false);
      setGen(null);
      say(
        t("Mission written to {dir}/ ({n} files).")
          .replace("{dir}", dirName)
          .replace("{n}", String(fileCount))
      );
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      if (aborted) return; // picker cancelled — stay on the ready screen
      // t() maps known error messages (e.g. the folder-export one) to RU;
      // unknown messages pass through untranslated.
      genSnapshotRef.current = null;
      setGenStale(false);
      setGen(null);
      const msg = t(err instanceof Error ? err.message : String(err));
      say(t("Export failed: {error}").replace("{error}", msg), "warn");
    }
  };

  // Everything that points INTO the old mission (ids, armed placement modes)
  // has to go when the whole mission object is swapped out.
  const clearSelections = () => {
    clearMapSelections();
    setStatus(null);
    setStep("mission");
  };

  const onTerrain = (key: string) => {
    if (!mission || key === mission.terrain) return;
    if (
      buildSession &&
      !confirm(t("Changing terrain clears all placements for everyone in the room. Continue?"))
    ) {
      return;
    }
    pendingReplaceReasonRef.current = "terrain";
    clearMapSelections();
    update({
      terrain: key,
      spawn: { ...mission.spawn, placed: false },
      zones: [],
      markers: [],
      sectors: [],
      lines: [],
      objectives: [],
      props: [],
      aiArty: { ...mission.aiArty, stopTrigger: null },
    });
  };

  const onReset = () => {
    const prompt = buildSession
      ? t("Reset the whole mission? This will affect everyone in the room.")
      : t("Reset the whole mission?");
    if (confirm(prompt)) {
      pendingReplaceReasonRef.current = "reset";
      setMission(newMission());
      clearSelections();
    }
  };

  /* ----- mission file (.json) -----
   * Browser-agnostic on purpose: the addon export needs showDirectoryPicker
   * (Chrome/Edge), this doesn't — it's how a Firefox user gets work out. */
  const onSaveFile = () => {
    if (!mission) return;
    downloadMissionJson(mission);
    say(t("Mission saved as {file}").replace("{file}", missionFileName(mission)));
  };

  const onLoadFile = async (file: File) => {
    try {
      // Parse BEFORE asking — no point confirming a file we can't read
      const { mission: loaded, convertedSimpleSquads } = parseMissionJson(await file.text());
      const prompt = buildSession
        ? t("Replace the current mission with this file? This will affect everyone in the room.")
        : t("Replace the current mission with this file?");
      if (!confirm(prompt)) return;
      pendingReplaceReasonRef.current = "load";
      setMission(loaded);
      clearSelections();
      say(
        t(
          convertedSimpleSquads
            ? "Loaded: {name} — squads converted to slots (SL + Riflemen)."
            : "Loaded: {name}"
        ).replace("{name}", loaded.displayName)
      );
    } catch (err) {
      const msg = t(err instanceof Error ? err.message : String(err));
      say(t("Import failed: {error}").replace("{error}", msg), "warn");
    }
  };

  if (!mission) {
    return <main className="grid place-items-center h-dvh bg-[#0d0f11] text-white/60">Loading…</main>;
  }

  const placeNoun =
    placeMode === "spawn"
      ? t("the spawn point")
      : placeMode === "spawn-point"
        ? t("a spawn point")
        : placeMode === "spawn-crate"
          ? t("an arsenal crate")
          : placeMode === "spawn-vehicle"
            ? t("the vehicle")
            : placeMode === "spawn-farp"
              ? t("the FARP")
      : placeMode === "qrf-origin"
        ? t("a reinforcement origin")
        : placeMode === "zone-element"
          ? elementTarget?.elementId
            ? `${t("a patrol waypoint")} ${(() => {
                const pe = (mission.zones.find((z) => z.id === elementTarget.zoneId)?.elements ?? []).find((e) => e.id === elementTarget.elementId);
                return pe && isPatrolElement(pe) ? pe.waypoints.length : 0;
              })()}/${ZONE_ELEMENT_MAX_WAYPOINTS}`
            : elementTarget?.kind === "defense-group"
              ? t("the defense group")
              : elementTarget?.kind === "static"
                ? t("the static soldier")
                : t("the patrol's spawn point")
        : placeMode === "objective"
          ? t("the objective")
          : placeMode === "delivery"
            ? t("the delivery point")
            : placeMode === "prop"
              ? t("the prop")
              : placeMode === "arty-stop"
                ? t("the stop-artillery trigger")
                : t("an AI zone");
  const sectorNoun = sectorDraw === "ao" ? t("the AO sector") : t("an objective sector");
  const hiddenLayerNames = MAP_LAYER_KEYS.filter((k) => !layers[k]).map((k) => t(MAP_LAYER_LABELS[k]));

  const pointerList = Object.values(buildPointers);

  return (
    <LangProvider value={lang}>
    <main className="relative h-dvh w-full overflow-hidden bg-[#0d0f11] select-none">
      {/* map (below the 56px app bar; on mobile it stops above the bottom panel).
          2D stays mounted (display:none) while 3D is up; 3D mounts on demand. */}
      <div className="absolute left-0 right-0 bottom-0 top-[56px] max-md:bottom-[var(--mb-map-bottom)]">
        {(() => {
          const shared = {
            terrainKey: mission.terrain,
            lang,
            satLayer,
            onToggleSat: toggleSat,
            elevLayer,
            onToggleElev: toggleElev,
            layers,
            onLayersChange: setLayers,
            voicePanelOpen: Boolean(buildSession),
            pointers: pointerList,
            ctrlPointerActive,
            onMapHover,
            playableFaction: mission.playableFaction,
            spawn: mission.spawn,
            // Hidden map layers are filtered here, at the map boundary: the
            // map never renders (or hit-tests) what it never receives.
            zones: layers.zones ? mission.zones : NO_ZONES,
            selectedZoneId,
            selectedOrigin,
            onOriginClick: onOriginMapClick,
            objectives: layers.objectives ? mission.objectives : NO_OBJECTIVES,
            selectedObjectiveId,
            onObjectiveClick,
            onObjectiveMoved: (id: string, x: number, z: number) => updateObjective(id, { x, z }),
            onDeliveryMoved: (id: string, x: number, z: number) => updateObjective(id, { delivery: { x, z } }),
            props: layers.props ? mission.props : NO_PROPS,
            selectedPropId,
            onPropClick,
            onPropMoved: (id: string, x: number, z: number) => updateProp(id, { x, z }),
            stopTrigger: mission.aiArty.enabled ? mission.aiArty.stopTrigger : null,
            stopTriggerSelected,
            onStopTriggerClick,
            onStopTriggerMoved: (x: number, z: number) =>
              setMission((m) =>
                m && m.aiArty.stopTrigger
                  ? { ...m, aiArty: { ...m.aiArty, stopTrigger: { ...m.aiArty.stopTrigger, x, z } } }
                  : m
              ),
            markers: layers.markers ? mission.markers : NO_MARKERS,
            selectedMarkerId,
            sectors: layers.markers ? mission.sectors : NO_SECTORS,
            selectedSectorId,
            sectorDraw,
            lines: layers.markers ? mission.lines : NO_LINES,
            selectedLineId,
            lineDraft:
              placeMode === "line" ? { points: lineDraft, color: lineTemplate.color, width: lineTemplate.width } : null,
            fresh,
            placeMode,
            focus,
            onMapClick,
            onZoneClick,
            onZoneMoved: moveZone,
            // Advanced AI placement
            selectedElement,
            onElementClick: onElementMapClick,
            onElementMoved: (zoneId: string, elementId: string, x: number, z: number) =>
              updateZoneElement(zoneId, elementId, { x, z } as Partial<ZoneElement>),
            onWaypointMoved,
            onOriginMoved: (zoneId: string, moduleType: string, index: number, x: number, z: number) =>
              setMission((m) =>
                m
                  ? {
                      ...m,
                      zones: m.zones.map((zn) =>
                        zn.id === zoneId
                          ? {
                              ...zn,
                              modules: zn.modules.map((mm) =>
                                mm.type === moduleType
                                  ? {
                                      ...mm,
                                      origins: (mm.origins ?? []).map((o, i) =>
                                        i === index ? { x, z } : o
                                      ),
                                    }
                                  : mm
                              ),
                            }
                          : zn
                      ),
                    }
                  : m
              ),
            selectedSpawnEl,
            onSpawnElementClick,
            onSpawnElementMoved,
            onSpawnElementRotated,
            onMarkerClick,
            onMarkerMoved: (id: string, x: number, z: number) => updateMarker(id, { x, z }),
            onSectorDrawn,
            onSectorClick,
            onSectorChanged: updateSector,
            onLineClick,
            onLineChanged: (id: string, points: { x: number; z: number }[]) => updateLine(id, { points }),
            onMapDoubleClick: () => {
              if (placeMode === "line") finishLine();
            },
            onMapContextMenu: () => {
              if (placeMode === "line") setLineDraft([]);
            },
          };
          return (
            <>
              <div className={`absolute inset-0 ${view3D ? "hidden" : ""}`}>
                <MissionMap
                  {...shared}
                  view3D={view3D}
                  onToggleView={() => setView3D(true)}
                  onApi={(api) => (mapApi2d.current = api)}
                />
              </div>
              {view3D && (
                <MissionMap3D
                  {...shared}
                  view3D
                  onToggleView={() => setView3D(false)}
                  initialView={enterViewRef.current}
                  onApi={(api) => (mapApi3d.current = api)}
                />
              )}
            </>
          );
        })()}
      </div>

      <AppBar
        step={step}
        onStep={goStep}
        onGenerate={doGenerate}
        busy={busy}
        dots={{ spawn: !mission.spawn.placed, players: squadIssue(mission) !== null }}
        disabled={{ loadouts: mission.groups.length === 0 ? t("Add a squad on the Players tab first") : undefined }}
        lang={lang}
        onLang={setLang}
        buildRoomAvailable={buildAvailable}
        buildRoomCode={buildSession?.code ?? null}
        buildRoomBusy={buildBusy}
        onBuildTogether={handleStartBuildRoom}
      />

      {/* hidden-layers pill: a persistent reminder at the bottom of the map
          that some overlays are filtered out (the yellow HUD button alone was
          too easy to forget — user feedback 2026-09-22) */}
      {/* Loadouts tab: a full-screen editor over the map (the map stays mounted underneath, so its view
          survives; the left column below keeps only its status toast) */}
      {step === "loadouts" && (
        <LoadoutsView
          mission={mission}
          stepNum={STEP_NUMS.loadouts}
          kitRef={loadoutKit}
          onKit={setLoadoutKit}
          onEdit={setKitEdit}
          onOpenPlayers={() => goStep("players")}
          dockRight={!!buildSession}
        />
      )}

      {hiddenLayerNames.length > 0 && step !== "loadouts" && (
        <div className="absolute bottom-4 max-md:bottom-[calc(var(--mb-map-bottom)+16px)] left-1/2 -translate-x-1/2 z-[1700] flex items-center gap-[10px] bg-[rgba(32,36,39,0.95)] rounded-[8px] pl-4 pr-2 py-[6px] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbFadeSlide_0.25s_ease] max-md:max-w-[calc(100vw-24px)]">
          <span className="w-2 h-2 rounded-full bg-[#f4db50] shrink-0" />
          <span className="text-[12px] leading-[1.4] text-white whitespace-nowrap max-md:whitespace-normal">
            {t("Hidden on the map:")} <span className="text-[#f4db50] font-medium">{hiddenLayerNames.join(", ")}</span>
          </span>
          <button
            type="button"
            onClick={() => setLayers(ALL_LAYERS_VISIBLE)}
            className="shrink-0 h-7 px-3 rounded-[6px] text-[12px] font-medium bg-white/10 hover:bg-white/15 text-white"
          >
            {t("Show all")}
          </button>
        </div>
      )}

      {/* placement banner */}
      {(placeMode || sectorDraw) && (
        <div className="absolute top-[72px] left-1/2 -translate-x-1/2 z-[1700] pointer-events-none flex items-center gap-[10px] bg-[rgba(32,36,39,0.95)] rounded-[8px] px-4 py-[9px] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbFadeSlide_0.25s_ease] max-md:max-w-[calc(100vw-24px)]">
          <span className="w-2 h-2 rounded-full bg-[#f4db50] animate-[mbPulseDot_1.2s_ease-in-out_infinite]" />
          <span className="text-[12px] leading-[1.4] text-white">
            {placeMode === "line" ? (
              <>
                {t("Click the map to add points")}
                <span className="text-white/45"> {t("· double-click to finish, Esc cancels")}</span>
              </>
            ) : placeMode ? (
              <>
                {t("Click the map to place")} <span className="text-[#f4db50] font-medium">{placeNoun}</span>
              </>
            ) : (
              <>
                {t("Drag on the map to draw")} <span className="text-[#f4db50] font-medium">{sectorNoun}</span>
              </>
            )}
            {placeMode !== "line" && (
              <span className="text-white/45">
                {" "}
                {placeMode === "zone-element" && elementTarget?.elementId
                  ? t("· press the button again to finish")
                  : t("· press the button again to cancel")}
              </span>
            )}
          </span>
        </div>
      )}

      {/* left column (desktop) / bottom sheet (mobile: full-height for
          map-less tabs, content-hugging capped at 50dvh for the rest) */}
      <div
        ref={columnRef}
        className={`pointer-events-none absolute left-4 top-[72px] bottom-4 w-[360px] z-[1650] flex flex-col gap-3 max-md:left-0 max-md:right-0 max-md:w-auto max-md:bottom-[var(--mb-tabbar-h)] ${
          FILL_STEPS.has(step) ? "max-md:top-[56px]" : "max-md:top-auto max-md:max-h-[50dvh]"
        }`}
      >
        {step !== "loadouts" && (
        <div
          className={`pointer-events-auto min-h-0 bg-[#202427] rounded-[12px] p-5 flex flex-col gap-4 overflow-y-auto ts-thin-scrollbar [&>*]:shrink-0 shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] max-md:grow max-md:rounded-b-none`}
        >
          <div className="flex items-center gap-[10px] shrink-0">
            <span className="font-mono text-[11px] leading-none font-semibold text-[#f4db50] bg-[rgba(244,219,80,0.12)] rounded-[4px] px-[6px] py-[5px] tracking-[0.08em]">
              {STEP_NUMS[step]}
            </span>
            <h1 className="font-slab text-[20px] leading-[24px] font-medium text-white flex-1 min-w-0">
              {t(STEP_TITLES[step])}
            </h1>
            {step === "spawn" && mission.spawn.placed && (
              <button
                type="button"
                onClick={() => {
                  if (!confirm(t("Delete all spawn elements? You'll need to build the spawn from scratch."))) return;
                  setSelectedSpawnEl(null);
                  setPendingVehicleType(null);
                  setPlaceMode(null);
                  updateSpawn({
                    placed: false,
                    x: 0,
                    z: 0,
                    farp: false,
                    farpPos: { x: 0, z: 0, rotation: 0 },
                    spawnPoints: [{ id: freshSpawnElemId(), x: 0, z: 0, denied: [] }],
                    crates: [],
                    vehicles: [],
                  });
                }}
                className="text-[12px] text-[#e8593c] hover:text-[#f07a62] transition-colors"
              >
                {t("Remove spawn")}
              </button>
            )}
            {step === "zones" && mission.zones.length > 0 && (
              <span className="text-[12px] text-white/40" title={t("Estimated enemy count")}>
                {zonesCountLabel(lang, mission.zones.length)}
                {(() => {
                  const total = rangeLabel(totalEnemyRange(mission));
                  return total ? ` · ${total} ${t("hostiles")}` : "";
                })()}
              </span>
            )}
          </div>

          <div key={step} className="flex flex-col gap-4 [&>*]:shrink-0 animate-[mbFadeSlide_0.28s_cubic-bezier(0.22,1,0.36,1)]">
            {step === "mission" && (
              <MissionPanel
                mission={mission}
                update={update}
                onTerrain={onTerrain}
                onMods={setMods}
                onReset={onReset}
                onSaveFile={onSaveFile}
                onLoadFile={onLoadFile}
              />
            )}
            {step === "players" && (
              <PlayersPanel
                mission={mission}
                update={update}
                factionKeys={playableFactionKeys}
                onPlayableFaction={setPlayableFaction}
                onEditLoadout={(prefab) => {
                  setLoadoutKit(prefab);
                  goStep("loadouts");
                }}
              />
            )}
            {step === "enemy" && (
              <EnemyPanel
                mission={mission}
                update={update}
                factionKeys={enemyFactionKeys}
                onEnemyFaction={setEnemyFaction}
                placeMode={placeMode}
                onArmStopTrigger={armStopTriggerPlace}
                stopTriggerSelected={stopTriggerSelected}
                stopTriggerRevealSeq={stopTriggerRevealSeq}
                onSelectStopTrigger={selectAndFocusStopTrigger}
                onRemoveStopTrigger={removeStopTrigger}
              />
            )}
            {step === "spawn" && (
              <SpawnPanel
                mission={mission}
                placeMode={placeMode}
                setPlaceMode={armPlaceMode}
                update={update}
                updateSpawn={updateSpawn}
                selectedSpawnEl={selectedSpawnEl}
                revealSeq={spawnRevealSeq}
                selectSpawnEl={selectAndFocusSpawnEl}
                onAddVehicle={(type) => {
                  setPendingVehicleType(type);
                  armPlaceMode("spawn-vehicle");
                }}
              />
            )}
            {step === "zones" && (
              <ZonesPanel
                mission={mission}
                placeMode={placeMode}
                setPlaceMode={armPlaceMode}
                originTarget={originTarget}
                onArmOrigin={armOriginPlace}
                selectedOrigin={selectedOrigin}
                onSelectOrigin={selectOriginFromPanel}
                onOriginRemoved={onOriginRemoved}
                selectedZoneId={selectedZoneId}
                revealSeq={zoneRevealSeq}
                onSelectZone={selectAndFocusZone}
                updateZone={updateZone}
                removeZone={removeZone}
                zoneView={zoneView}
                setZoneView={setZoneView}
                zoneTab={zoneTab}
                setZoneTab={setZoneTab}
                elementTarget={placeMode === "zone-element" ? elementTarget : null}
                onArmElement={armElementPlace}
                selectedElement={selectedElement}
                onSelectElement={selectElementFromPanel}
                updateZoneElement={updateZoneElement}
                removeZoneElement={removeZoneElement}
                removeZoneWaypoint={removeZoneWaypoint}
              />
            )}
            {step === "objectives" && (
              <ObjectivesPanel
                mission={mission}
                placing={placeMode === "objective"}
                pendingType={pendingObjectiveType}
                onArmObjective={armObjectivePlace}
                deliveryTarget={placeMode === "delivery" ? deliveryTarget : null}
                onArmDelivery={armDeliveryPlace}
                selectedObjectiveId={selectedObjectiveId}
                revealSeq={objectiveRevealSeq}
                onSelectObjective={selectAndFocusObjective}
                updateObjective={updateObjective}
                removeObjective={removeObjective}
              />
            )}
            {step === "props" && (
              <PropsPanel
                mission={mission}
                placing={placeMode === "prop"}
                pendingRef={pendingPropRef}
                onArmProp={armPropPlace}
                selectedPropId={selectedPropId}
                revealSeq={propRevealSeq}
                onSelectProp={selectAndFocusProp}
                updateProp={updateProp}
                removeProp={removeProp}
              />
            )}
            {step === "markers" && (
              <MarkersPanel
                mission={mission}
                tab={markersTab}
                setTab={goMarkersTab}
                draft={markerDraft}
                setDraft={setMarkerDraft}
                selectedMarkerId={selectedMarkerId}
                updateMarker={updateMarker}
                removeMarker={removeMarker}
                onDragStart={onMarkerDragStart}
                selectedSectorId={selectedSectorId}
                sectorDraw={sectorDraw}
                onArmSectorDraw={armSectorDraw}
                updateSector={updateSector}
                removeSector={removeSector}
                onDeselectMarker={() => setSelectedMarkerId(null)}
                selectedLineId={selectedLineId}
                lineTemplate={lineTemplate}
                setLineTemplate={(patch) => setLineTemplateState((cur) => ({ ...cur, ...patch }))}
                drawingLine={placeMode === "line"}
                lineDraftCount={lineDraft.length}
                onArmLineDraw={armLineDraw}
                onFinishLine={finishLine}
                updateLine={updateLine}
                removeLine={removeLine}
              />
            )}
            {step === "briefing" && <BriefingPanel mission={mission} update={update} />}
          </div>
        </div>
        )}

        {status && (
          <div
            key={status.n}
            className="pointer-events-auto shrink-0 bg-[#202427] rounded-[12px] px-[14px] py-3 flex items-start gap-[10px] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.4)] animate-[mbShake_0.4s_ease] max-md:order-first max-md:mx-3"
          >
            <span className={`text-[13px] leading-4 ${status.kind === "warn" ? "text-[#f4db50]" : "text-white/60"}`}>
              {status.kind === "warn" ? "⚠" : "ⓘ"}
            </span>
            <div className="flex-1 min-w-0 text-[12px] leading-4 text-white/80 whitespace-pre-wrap">{status.msg}</div>
            <XButton ariaLabel={t("Dismiss")} onClick={() => setStatus(null)} />
          </div>
        )}
      </div>

      {/* marker drag ghost */}
      {ghost && (
        <div
          className="fixed z-[2500] pointer-events-none"
          style={{
            left: ghost.x,
            top: ghost.y,
            transform: `translate(-50%,-50%) scale(${ghost.over ? 1 : 0.8})`,
            opacity: ghost.over ? 0.95 : 0.5,
            transition: "transform 0.12s ease, opacity 0.12s ease",
          }}
        >
          {ghost.over && (
            <div className="absolute -inset-2 rounded-full border border-dashed border-[#f4db50]" />
          )}
          {markerDraft.kind === "military" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={militaryIconUrl(markerDraft.faction, markerDraft.type)}
              alt=""
              style={{ width: 40, height: 40 }}
            />
          ) : (
            <div style={maskIconStyle(findIcon(markerDraft.quad), 40, findColor(markerDraft.color).hex, markerDraft.rotation)} />
          )}
          {markerDraft.text.trim() && (
            <div
              className="absolute left-[44px] top-1/2 -translate-y-1/2 whitespace-nowrap text-[12px] leading-[1.2] font-semibold text-black"
              style={{ textShadow: MARKER_LABEL_OUTLINE }}
            >
              {markerDraft.text.trim()}
            </div>
          )}
        </div>
      )}

      {buildSession && (
        <BuildVoicePanel
          session={buildSession}
          onCopyLink={() => copyBuildLink()}
          onLeave={handleBuildLeave}
          onSenderReady={(sender) => {
            buildSenderRef.current = sender;
            if (buildLateJoinTimerRef.current !== null) {
              window.clearTimeout(buildLateJoinTimerRef.current);
              buildLateJoinTimerRef.current = null;
            }
            if (
              sender &&
              buildSessionRef.current &&
              !buildSessionRef.current.isCreator &&
              !buildRoomHasStateRef.current
            ) {
              buildLateJoinTimerRef.current = window.setTimeout(() => {
                buildLateJoinTimerRef.current = null;
                if (
                  buildSessionRef.current &&
                  !buildSessionRef.current.isCreator &&
                  !buildRoomHasStateRef.current
                ) {
                  buildSenderRef.current?.requestSync();
                }
              }, 2500);
            }
          }}
          onReceivePacket={handleReceiveBuildPacket}
          onRemoteParticipantLeft={handleRemoteParticipantLeft}
          onParticipantsRosterChange={handleParticipantsRosterChange}
        />
      )}

      {buildJoinModal && (
        <BuildJoinModal
          roomCode={buildJoinModal.code}
          requireAuthToCreate={buildJoinModal.requireAuthToCreate}
          onJoined={handleBuildJoined}
          onClose={() => {
            setBuildJoinModal(null);
            setBuildRoomPath(buildSessionRef.current);
          }}
        />
      )}

      <GenerateOverlay
        gen={gen}
        stale={genStale}
        onRefresh={refreshGenSnapshot}
        onClose={() => {
          genSnapshotRef.current = null;
          setGenStale(false);
          setGen(null);
        }}
        onDownload={doDownload}
      />
    </main>
    </LangProvider>
  );
}
