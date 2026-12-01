"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { spawnElements, itemWorldCorners, rotateLocal, vehicleWorldOutline, FACTIONS, FARP_DETAIL } from "mission-gen";
import { terrainByKey } from "@/lib/terrains";
import { getSampler } from "@/lib/terrainSampler";
import { renderElevationOverlay, RAMP_CSS } from "@/lib/elevationOverlay";
import type { HeightmapSampler } from "@/lib/heightmap";
import type { MapLayers } from "@/lib/mapLayers";
import type { MissionLine, MissionMarker, MissionObjective, MissionProp, MissionSector, MissionSpawn, PlaceMode, StopTrigger, Zone, ZoneElement } from "@/lib/mission";
import { elementSpawnOutsideZone, isPatrolElement, pointOutsideZone } from "@/lib/mission";
import { propEntry, propRect } from "@/lib/props";
import { LINE_HALO, LINE_WIDTH_METERS, lineColorHex, metersToWeight, type LineWidth } from "@/lib/lines";
import {
  distanceLabel,
  ARTY_STOP_COLOR,
  artyStopBadgeHtml,
  distancePillHtml,
  markerHtml,
  deliveryBadgeHtml,
  objectiveBadgeHtml,
  OBJECTIVE_COLOR,
  originBadgeHtml,
  pingHtml,
  PROP_COLOR,
  propBadgeHtml,
  waypointDotHtml,
  ZONE_ELEMENT_COLORS,
  zoneElementBadgeHtml,
  zoneDotHtml,
  zoneTooltipHtml,
} from "@/lib/overlayHtml";
import { ELEMENT_LABELS, ORIGIN_COLORS } from "@/lib/zoneModules";
import { coordsText, elevText, scaleLabel, tr, zoneName, type Lang } from "@/lib/i18n";
import { buildPointerHtml, type BuildPointer } from "@/lib/buildRoom";
import MapViewControls from "@/components/MapViewControls";

// Coordinate mapping (same convention as ts-ops-planner): lat = world Z
// (northing), lng = world X, 1 map unit = 1 meter. For tile pyramids we use a
// custom CRS.Simple transformation (1, 0, -1, maxY) that keeps north up while
// moving pixel space into the positive quadrant (tile paths can't be negative).
// TileLayer zoomOffset bridges pyramid-z (0 = whole map) to Leaflet zoom.

export type MapSpawn = MissionSpawn;

/** Pan/zoom request: fit a square of `radius` meters around (x, z). Bump
 * `seq` to trigger — same coords twice still re-centers. */
export type MapFocus = { x: number; z: number; radius: number; seq: number };

/** Imperative surface handed to the page via onApi: placement pings, screen→
 * world conversion (marker drag-drop), and the fit-whole-map HUD button. */
export type MapApi = {
  addPing: (x: number, z: number, color: string) => void;
  screenToWorld: (clientX: number, clientY: number) => { x: number; z: number } | null;
  fitWholeMap: () => void;
  /** Current viewport as a fit-square (used to hand the view over to 3D). */
  getView?: () => { x: number; z: number; radius: number } | null;
};

export type MapProps = {
  terrainKey: string;
  lang: Lang;
  playableFaction: string;
  spawn: MapSpawn;
  zones: Zone[];
  selectedZoneId: string | null;
  objectives: MissionObjective[];
  selectedObjectiveId: string | null;
  props: MissionProp[];
  selectedPropId: string | null;
  /** Enemy-artillery Stop trigger (null when absent or artillery is off) */
  stopTrigger: StopTrigger | null;
  stopTriggerSelected: boolean;
  markers: MissionMarker[];
  selectedMarkerId: string | null;
  sectors: MissionSector[];
  selectedSectorId: string | null;
  /** Armed sector draw mode: drag on the map creates an AO/objective rectangle */
  sectorDraw: "ao" | "objective" | null;
  /** Map lines (Ops Planner line tool) — world-metre strokes */
  lines: MissionLine[];
  selectedLineId: string | null;
  /** Line being drawn (placeMode "line"): vertices so far + the template
   * look; null when the draw mode is off. 2D only. */
  lineDraft: { points: { x: number; z: number }[]; color: string; width: LineWidth } | null;
  /** Freshly placed ids ("spawn" / zone id / marker id) → entrance animation */
  fresh: Record<string, boolean>;
  placeMode: PlaceMode;
  focus: MapFocus | null;
  onMapClick: (x: number, z: number) => void;
  onZoneClick: (id: string) => void;
  onZoneMoved: (id: string, x: number, z: number) => void;
  /** QRF reinforcement origin dragged to a new position */
  onOriginMoved: (zoneId: string, moduleType: string, index: number, x: number, z: number) => void;
  /** Selected origin (two-way with the panel rows) */
  selectedOrigin: { zoneId: string; moduleType: string; index: number } | null;
  /** Origin badge clicked on the map → page selects its panel row */
  onOriginClick: (zoneId: string, moduleType: string, index: number) => void;
  /** Advanced AI placement: selected element (wp null = spawn badge) + handlers */
  selectedElement: { zoneId: string; elementId: string; wp: number | null } | null;
  onElementClick: (zoneId: string, elementId: string, wp: number | null) => void;
  onElementMoved: (zoneId: string, elementId: string, x: number, z: number) => void;
  onWaypointMoved: (zoneId: string, elementId: string, wp: number, x: number, z: number) => void;
  /** Selected spawn element key ("farp" | "sp:<id>" | "crate:<id>" |
   * "veh:<id>") — shows the rotate handle (2D, non-spawnPoint only) */
  selectedSpawnEl: string | null;
  onSpawnElementClick: (key: string) => void;
  onSpawnElementMoved: (key: string, x: number, z: number) => void;
  onSpawnElementRotated: (key: string, rotation: number) => void;
  onMarkerClick: (id: string) => void;
  onMarkerMoved: (id: string, x: number, z: number) => void;
  onObjectiveClick: (id: string) => void;
  onObjectiveMoved: (id: string, x: number, z: number) => void;
  /** deliver objective's delivery point dragged to a new position */
  onDeliveryMoved: (id: string, x: number, z: number) => void;
  onPropClick: (id: string) => void;
  onPropMoved: (id: string, x: number, z: number) => void;
  onStopTriggerClick: () => void;
  onStopTriggerMoved: (x: number, z: number) => void;
  onSectorDrawn: (kind: "ao" | "objective", x: number, z: number, length: number, width: number) => void;
  onSectorClick: (id: string) => void;
  onSectorChanged: (
    id: string,
    patch: Partial<Pick<MissionSector, "x" | "z" | "length" | "width" | "rotation">>
  ) => void;
  onLineClick: (id: string) => void;
  /** Selected line moved (outline drag) or reshaped (vertex drag) */
  onLineChanged: (id: string, points: { x: number; z: number }[]) => void;
  /** Double-click commits a line draft; right-click discards it (Ops Planner) */
  onMapDoubleClick: () => void;
  onMapContextMenu: () => void;
  onApi?: (api: MapApi) => void;
  /** 2D/3D view toggle state + handler (rendered in the HUD cluster) */
  view3D: boolean;
  onToggleView: () => void;
  /** Satellite basemap on/off (only honoured when the terrain ships one) */
  satLayer: boolean;
  onToggleSat: () => void;
  /** Elevation overlay (POC): heightmap recoloured blue→red, 2D only */
  elevLayer?: boolean;
  onToggleElev?: () => void;
  /** Map layer visibility sheet (markers / AI zones / props / objectives).
   * Hidden layers are filtered out of the arrays above by the page — the
   * map never sees them — so these only drive the HUD sheet. */
  layers?: MapLayers;
  onLayersChange?: (v: MapLayers) => void;
  /** Shift right-side HUD controls left when the Build Together voice panel is docked */
  voicePanelOpen?: boolean;
  /** Live Ctrl-held collaborator pointers */
  pointers?: BuildPointer[];
  /** Local Ctrl pointer held (crosshair cursor) */
  ctrlPointerActive?: boolean;
  /** World coordinates under cursor for Ctrl pointer broadcasting */
  onMapHover?: (pt: { x: number; z: number } | null) => void;
};

export default function MissionMap(props: MapProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const elevLayerRef = useRef<L.ImageOverlay | null>(null);
  const [elevRange, setElevRange] = useState<[number, number] | null>(null);
  // Heightmap sampler for the elevation readout (shared cache with export/3D;
  // null until the fetch resolves, so the readout simply omits the metres).
  const samplerRef = useRef<HeightmapSampler | null>(null);
  const worldRef = useRef<[number, number]>([0, 0]); // [w, h]
  const scaleBarRef = useRef<HTMLDivElement>(null);
  const scaleLabelRef = useRef<HTMLSpanElement>(null);
  const coordsRef = useRef<HTMLSpanElement>(null);
  const elevRef = useRef<HTMLSpanElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  // Rerun the scale-bar label when the language changes (set by the creation effect)
  const updateScaleRef = useRef<(() => void) | null>(null);
  // Set after a bundle drag so the trailing map "click" doesn't re-place
  // anything while a placeMode is active.
  const suppressClickRef = useRef(false);
  // Line strokes are world-metre widths: every drawn line registers a restyle
  // callback that re-derives its px weight on zoomend (overlay + draft).
  const lineRestyleRef = useRef<(() => void)[]>([]);
  const draftRestyleRef = useRef<(() => void) | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const pointerLayerRef = useRef<L.LayerGroup | null>(null);
  const pointerMarkersRef = useRef<Map<string, { sig: string; marker: L.Marker }>>(new Map());

  // (Re)create the map when the terrain changes
  useEffect(() => {
    if (!divRef.current) return;
    const t = terrainByKey(props.terrainKey);
    const [w, h] = t.worldSize;
    const bounds: L.LatLngBoundsExpression = [
      [0, 0],
      [h, w],
    ];

    const crs = L.extend({}, L.CRS.Simple, {
      transformation: new L.Transformation(1, 0, -1, h),
    }) as L.CRS;

    const map = L.map(divRef.current, {
      crs,
      minZoom: -6,
      maxZoom: 4,
      zoomSnap: 0.25,
      attributionControl: false,
      zoomControl: false, // custom HUD buttons instead (design v2)
    });
    L.tileLayer(t.tilePattern, {
      tileSize: 256,
      minZoom: -t.tileMaxZoom,
      maxZoom: 4,
      minNativeZoom: -t.tileMaxZoom,
      maxNativeZoom: 0,
      zoomOffset: t.tileMaxZoom,
      noWrap: true,
      bounds: L.latLngBounds(bounds),
    }).addTo(map);
    map.fitBounds(bounds);
    map.setMaxBounds([
      [-h * 0.1, -w * 0.1],
      [h * 1.1, w * 1.1],
    ]);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      propsRef.current.onMapClick(e.latlng.lng, e.latlng.lat);
    });
    map.on("dblclick", () => propsRef.current.onMapDoubleClick());
    map.on("contextmenu", (e: L.LeafletMouseEvent) => {
      e.originalEvent.preventDefault();
      propsRef.current.onMapContextMenu();
    });
    map.on("zoomend", () => {
      for (const restyle of lineRestyleRef.current) restyle();
      draftRestyleRef.current?.();
    });

    // The tile pyramids are padded to power-of-two squares with a dark-navy
    // filler baked into the JPGs south/east of the map. Mask everything
    // outside the world bounds with the page background so that padding never
    // shows (donut polygon: huge outer ring, world rect as evenodd hole).
    // Added before the overlay group → renders above tiles, below vectors.
    const maskMargin = Math.max(w, h) * 4;
    L.polygon(
      [
        [
          [-maskMargin, -maskMargin],
          [h + maskMargin, -maskMargin],
          [h + maskMargin, w + maskMargin],
          [-maskMargin, w + maskMargin],
        ],
        [
          [0, 0],
          [h, 0],
          [h, w],
          [0, w],
        ],
      ],
      { stroke: false, fillColor: "#0d0f11", fillOpacity: 1, interactive: false }
    ).addTo(map);

    const overlay = L.layerGroup().addTo(map);
    // Line draft lives in its own group so each clicked vertex doesn't
    // rebuild the whole overlay (and stays above it).
    const draftLayer = L.layerGroup().addTo(map);
    const pointerLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayRef.current = overlay;
    draftLayerRef.current = draftLayer;
    pointerLayerRef.current = pointerLayer;
    worldRef.current = [w, h];

    // Leaflet only tracks WINDOW resizes; the mobile layout resizes the
    // container itself (sheet height varies per tab) — observe it directly.
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(divRef.current);

    // --- HUD: scale bar (bracket sized to a round distance) + coordinates ---
    const updateScale = () => {
      const bar = scaleBarRef.current;
      const lbl = scaleLabelRef.current;
      if (!bar || !lbl) return;
      const pxPerMeter = map.getZoomScale(map.getZoom(), 0); // CRS.Simple: 1 unit = 1 m at z0
      // Largest round distance that fits in 150px. Monotonic pick — no
      // "nothing in window" failure mode: the old [46,150] window check fell
      // through to 5000 m one zoom step past 25 m (a several-thousand-px
      // bracket). 5 m covers max zoom (2^4 = 16 px/m -> 80 px).
      const candidates = [5, 10, 25, 50, 100, 200, 500, 1000, 2000, 5000];
      let c = candidates[0];
      for (const cand of candidates) {
        if (cand * pxPerMeter <= 150) c = cand;
        else break;
      }
      bar.style.width = `${Math.round(c * pxPerMeter)}px`;
      lbl.textContent = scaleLabel(propsRef.current.lang, c);
    };
    map.on("zoomend", updateScale);
    updateScale();
    updateScaleRef.current = updateScale;

    samplerRef.current = null;
    let samplerStale = false;
    getSampler(t.key)
      .then((s) => {
        if (!samplerStale) samplerRef.current = s;
      })
      .catch(() => {});
    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      const clampedX = Math.min(w, Math.max(0, e.latlng.lng));
      const clampedZ = Math.min(h, Math.max(0, e.latlng.lat));
      propsRef.current.onMapHover?.({ x: clampedX, z: clampedZ });
      const el = coordsRef.current;
      if (!el) return;
      const cx = Math.round(clampedX);
      const cz = Math.round(clampedZ);
      el.textContent = coordsText(propsRef.current.lang, cx, cz);
      const ev = elevRef.current;
      if (ev) ev.textContent = elevText(propsRef.current.lang, samplerRef.current?.sample(e.latlng.lng, e.latlng.lat));
    });
    map.on("mouseout", () => {
      propsRef.current.onMapHover?.(null);
    });

    // --- imperative API for the page (pings, drag-drop conversion, fit) ---
    propsRef.current.onApi?.({
      addPing: (x, z, color) => {
        const ping = L.marker([z, x], {
          interactive: false,
          icon: L.divIcon({
            className: "",
            iconSize: [44, 44],
            iconAnchor: [22, 22],
            html: pingHtml(color),
          }),
        }).addTo(map);
        window.setTimeout(() => ping.remove(), 750);
      },
      screenToWorld: (clientX, clientY) => {
        const el = divRef.current;
        const m = mapRef.current;
        if (!el || !m) return null;
        const r = el.getBoundingClientRect();
        if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
        const ll = m.containerPointToLatLng(L.point(clientX - r.left, clientY - r.top));
        const [ww, hh] = worldRef.current;
        return {
          x: +Math.min(ww, Math.max(0, ll.lng)).toFixed(1),
          z: +Math.min(hh, Math.max(0, ll.lat)).toFixed(1),
        };
      },
      fitWholeMap: () => {
        const [ww, hh] = worldRef.current;
        mapRef.current?.fitBounds(
          [
            [0, 0],
            [hh, ww],
          ]
        );
      },
      getView: () => {
        const m = mapRef.current;
        if (!m) return null;
        const size = m.getSize();
        if (size.x === 0 || size.y === 0) return null; // hidden — no usable view
        const c = m.getCenter();
        const b = m.getBounds();
        const radius = Math.min(b.getEast() - b.getWest(), b.getNorth() - b.getSouth()) / 2;
        return { x: c.lng, z: c.lat, radius };
      },
    });

    return () => {
      samplerStale = true;
      samplerRef.current = null;
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
      draftLayerRef.current = null;
      pointerLayerRef.current = null;
      pointerMarkersRef.current.clear();
      updateScaleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.terrainKey]);

  // Satellite basemap: a second tile layer stacked above the topo tiles
  // (tile pane, higher zIndex) so toggling never rebuilds the map. Declared
  // after the creation effect so it always sees the current map on a terrain
  // switch. The satellite pyramid holds 2^nativeZoom px/m at its deepest
  // level, hence the zoomOffset/native-zoom arithmetic differs from the topo
  // layer's (which is 1 px = 1 m).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    satLayerRef.current?.remove();
    satLayerRef.current = null;
    const t = terrainByKey(props.terrainKey);
    if (!props.satLayer || !t.sat) return;
    const [w, h] = t.worldSize;
    const offset = t.sat.tileMaxZoom - t.sat.nativeZoom;
    satLayerRef.current = L.tileLayer(t.sat.tilePattern, {
      tileSize: 256,
      minZoom: -offset,
      maxZoom: 4,
      minNativeZoom: -offset,
      maxNativeZoom: t.sat.nativeZoom,
      zoomOffset: offset,
      noWrap: true,
      zIndex: 2,
      bounds: L.latLngBounds([
        [0, 0],
        [h, w],
      ]),
    }).addTo(map);
  }, [props.terrainKey, props.satLayer]);

  // Elevation overlay (POC): rendered client-side from the heightmap into a
  // data URL and stretched over the world rectangle above the basemaps.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    elevLayerRef.current?.remove();
    elevLayerRef.current = null;
    setElevRange(null);
    if (!props.elevLayer) return;
    const t = terrainByKey(props.terrainKey);
    let stale = false;
    getSampler(t.key)
      .then((s) => {
        if (stale) return;
        const [w, h] = t.worldSize;
        const ov = renderElevationOverlay(s, w, h);
        elevLayerRef.current = L.imageOverlay(ov.url, [[0, 0], [h, w]], {
          opacity: 0.72,
          zIndex: 3,
          interactive: false,
        }).addTo(map);
        setElevRange([ov.minM, ov.maxM]);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [props.terrainKey, props.elevLayer]);

  // Refresh the imperative scale-bar label when the language changes
  useEffect(() => {
    updateScaleRef.current?.();
  }, [props.lang]);

  // Pan/zoom to a requested focus point (Show on map, zone-card click).
  // Skip while hidden behind the 3D view (display:none → size 0): fitBounds
  // on a 0-size map lands on a garbage max-zoom view, and the request is
  // being serviced by the 3D camera anyway.
  useEffect(() => {
    const map = mapRef.current;
    const f = props.focus;
    if (!map || !f) return;
    const size = map.getSize();
    if (size.x === 0 || size.y === 0) return;
    map.fitBounds(
      [
        [f.z - f.radius, f.x - f.radius],
        [f.z + f.radius, f.x + f.radius],
      ],
      { padding: [24, 24] }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focus?.seq]);

  // Line draw mode (Ops Planner): clicked vertices + a rubber band to the
  // cursor, dashed, at the template's metric width. Double-click zoom is off
  // while armed — Leaflet would zoom on the commit gesture.
  const draftActive = !!props.lineDraft;
  const draftPoints = props.lineDraft?.points;
  const draftColor = props.lineDraft?.color;
  const draftWidth = props.lineDraft?.width;
  useEffect(() => {
    const map = mapRef.current;
    const layer = draftLayerRef.current;
    if (!map || !layer || !draftActive || !draftPoints || !draftColor || !draftWidth) return;
    map.doubleClickZoom.disable();
    const widthM = LINE_WIDTH_METERS[draftWidth];
    const fixed = draftPoints.map((p) => [p.z, p.x] as [number, number]);
    let cursor: [number, number] | null = null;
    const latlngs = () => (cursor && fixed.length ? [...fixed, cursor] : fixed);
    const poly = L.polyline(latlngs(), {
      color: lineColorHex(draftColor),
      weight: metersToWeight(widthM, map.getZoom()),
      opacity: 0.9,
      dashArray: "6 6",
      lineCap: "butt",
      lineJoin: "round",
      interactive: false,
    }).addTo(layer);
    const dots = fixed.map((ll) =>
      L.circleMarker(ll, { radius: 3, color: "#202427", weight: 1.5, fillColor: "#ffffff", fillOpacity: 1, interactive: false }).addTo(layer)
    );
    draftRestyleRef.current = () => poly.setStyle({ weight: metersToWeight(widthM, map.getZoom()) });
    const onMove = (e: L.LeafletMouseEvent) => {
      if (!fixed.length) return;
      cursor = [e.latlng.lat, e.latlng.lng];
      poly.setLatLngs(latlngs());
    };
    map.on("mousemove", onMove);
    return () => {
      map.off("mousemove", onMove);
      poly.remove();
      dots.forEach((d) => d.remove());
      draftRestyleRef.current = null;
      map.doubleClickZoom.enable();
    };
  }, [draftActive, draftPoints, draftColor, draftWidth]);

  // Sector draw mode: drag an axis-aligned rectangle on the map. Panning is
  // suspended while armed; pointer events give one code path for mouse+touch.
  useEffect(() => {
    const map = mapRef.current;
    const el = divRef.current;
    const kind = props.sectorDraw;
    if (!map || !el || !kind) return;
    map.dragging.disable();
    const prevTouchAction = el.style.touchAction;
    el.style.touchAction = "none"; // stop browser pan/scroll on touch drags

    const [w, h] = worldRef.current;
    const clampLL = (ll: L.LatLng) =>
      L.latLng(Math.min(h, Math.max(0, ll.lat)), Math.min(w, Math.max(0, ll.lng)));
    let anchor: L.LatLng | null = null;
    let preview: L.Polygon | null = null;

    const ringFor = (a: L.LatLng, b: L.LatLng): [number, number][] => [
      [a.lat, a.lng],
      [a.lat, b.lng],
      [b.lat, b.lng],
      [b.lat, a.lng],
    ];

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      anchor = clampLL(map.mouseEventToLatLng(e));
    };
    const onMove = (e: PointerEvent) => {
      if (!anchor || !e.isPrimary) return;
      const ring = ringFor(anchor, clampLL(map.mouseEventToLatLng(e)));
      if (!preview) {
        const color = kind === "ao" ? "#000000" : "#9f2828";
        preview = L.polygon(ring, {
          color,
          weight: 2,
          dashArray: "6 4",
          fillColor: color,
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(map);
      } else {
        preview.setLatLngs(ring);
      }
    };
    const finish = (e: PointerEvent, commit: boolean) => {
      if (!anchor || !e.isPrimary) return;
      const a = anchor;
      const cur = clampLL(map.mouseEventToLatLng(e));
      anchor = null;
      preview?.remove();
      preview = null;
      if (!commit) return;
      const length = Math.abs(cur.lng - a.lng); // local X extent
      const width = Math.abs(cur.lat - a.lat); // local Z extent
      if (length < 10 || width < 10) return; // too small — cancel silently
      // Swallow the trailing map click so it can't instantly deselect
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 100);
      propsRef.current.onSectorDrawn(
        kind,
        +((cur.lng + a.lng) / 2).toFixed(1),
        +((cur.lat + a.lat) / 2).toFixed(1),
        +length.toFixed(1),
        +width.toFixed(1)
      );
    };
    const onUp = (e: PointerEvent) => finish(e, true);
    const onCancel = (e: PointerEvent) => finish(e, false);

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      preview?.remove();
      map.dragging.enable();
      el.style.touchAction = prevTouchAction;
    };
  }, [props.sectorDraw]);

  // Redraw spawn footprint + zones on every relevant change
  useEffect(() => {
    const overlay = overlayRef.current;
    const map = mapRef.current;
    if (!overlay || !map) return;
    overlay.clearLayers();

    // Sectors first — their fills are non-interactive and everything else
    // (spawn bundle, zone dots, markers) must stay clickable above them.
    for (const s of props.sectors) {
      drawSector(
        map,
        overlay,
        s,
        s.id === props.selectedSectorId,
        worldRef.current,
        !!props.fresh[s.id],
        suppressClickRef,
        (id) => propsRef.current.onSectorClick(id),
        (id, patch) => propsRef.current.onSectorChanged(id, patch)
      );
    }

    // Lines above the sectors, below every badge. Click-through while any
    // placement/draw mode is armed (Ops Planner: lines stop catching clicks
    // while the line tool is active) so drawing over a line adds a vertex.
    lineRestyleRef.current = [];
    const linesInteractive = !props.placeMode && !props.sectorDraw;
    for (const ln of props.lines) {
      lineRestyleRef.current.push(
        drawLine(
          map,
          overlay,
          ln,
          ln.id === props.selectedLineId,
          linesInteractive,
          !!props.fresh[ln.id],
          suppressClickRef,
          (id) => propsRef.current.onLineClick(id),
          (id, pts) => propsRef.current.onLineChanged(id, pts)
        )
      );
    }

    if (props.spawn.placed) {
      drawSpawnElements(
        map,
        overlay,
        props.spawn,
        props.playableFaction,
        props.lang,
        !!props.fresh["spawn"],
        suppressClickRef,
        props.selectedSpawnEl,
        (key) => propsRef.current.onSpawnElementClick(key),
        (key, x, z) => propsRef.current.onSpawnElementMoved(key, x, z),
        (key, rotation) => propsRef.current.onSpawnElementRotated(key, rotation)
      );
    }

    for (const [zi, zone] of props.zones.entries()) {
      const selected = zone.id === props.selectedZoneId;
      // The circle itself is NOT interactive — clicks pass through to the map
      // so overlapping zones can be placed. Selection/drag happens on the
      // center dot marker only.
      const circle = L.circle([zone.z, zone.x], {
        radius: zone.radius,
        color: selected ? "#ffcc00" : "#9333ea",
        weight: selected ? 3 : 2,
        fillColor: "#9333ea",
        fillOpacity: 0.12,
        interactive: false,
        className: props.fresh[zone.id] ? "mb-fresh-path" : "",
      }).addTo(overlay);

      const dot = L.marker([zone.z, zone.x], {
        icon: zoneDotIcon(selected),
        draggable: true,
      })
        .bindTooltip(zoneTooltipHtml(zone, zoneName(props.lang, zi + 1, zone.name), props.lang), {
          direction: "top",
          offset: [0, -10],
          opacity: 1,
          className: "zone-tip",
        })
        .addTo(overlay);
      dot.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onZoneClick(zone.id);
      });
      dot.on("drag", () => circle.setLatLng(dot.getLatLng()));
      dot.on("dragend", () => {
        const ll = dot.getLatLng();
        propsRef.current.onZoneMoved(zone.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
      });

      // QRF reinforcement origins: colored badge + dashed line to the zone
      // center. Badges are draggable; the line follows live during drags
      // (of the origin here, of the zone via full redraw on commit). While
      // dragging, a distance pill sits at the line midpoint.
      for (const mod of zone.modules) {
        const color = ORIGIN_COLORS[mod.type];
        if (!color || !mod.origins?.length) continue;
        for (const [oi, origin] of mod.origins.entries()) {
          const so = props.selectedOrigin;
          const selOrigin =
            so?.zoneId === zone.id && so.moduleType === mod.type && so.index === oi;
          const line = L.polyline(
            [
              [origin.z, origin.x],
              [zone.z, zone.x],
            ],
            { color, weight: 2, dashArray: "6 6", opacity: 0.85, interactive: false }
          ).addTo(overlay);
          const badge = L.marker([origin.z, origin.x], {
            icon: originBadgeIcon(mod.type, color, selOrigin),
            draggable: true,
          })
            .bindTooltip(
              `${zoneName(props.lang, zi + 1, zone.name)} · ${tr(props.lang, "Origin")} ${oi + 1}`,
              { direction: "top", offset: [0, -12], opacity: 1 }
            )
            .addTo(overlay);
          badge.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            propsRef.current.onOriginClick(zone.id, mod.type, oi);
          });
          let distPill: L.Marker | null = null;
          // The hover tooltip fights the distance pill during a drag (it
          // re-opens on mouseover) — unbind it; the post-drop redraw rebinds.
          badge.on("dragstart", () => badge.unbindTooltip());
          badge.on("drag", () => {
            const ll = badge.getLatLng();
            line.setLatLngs([
              [ll.lat, ll.lng],
              [zone.z, zone.x],
            ]);
            // Distance pill at the line midpoint, live during the drag
            const dist = Math.hypot(ll.lng - zone.x, ll.lat - zone.z);
            const mid: [number, number] = [(ll.lat + zone.z) / 2, (ll.lng + zone.x) / 2];
            if (!distPill) {
              distPill = L.marker(mid, {
                icon: distancePillIcon(dist, propsRef.current.lang),
                interactive: false,
              }).addTo(overlay);
            } else {
              distPill.setLatLng(mid);
              // Update the label in place — setIcon would rebuild the DOM node
              // on every drag tick and flicker.
              const el = distPill.getElement()?.querySelector(".mb-dist-pill");
              if (el) el.textContent = distanceLabel(dist, propsRef.current.lang);
            }
          });
          badge.on("dragend", () => {
            distPill?.remove();
            distPill = null;
            const ll = badge.getLatLng();
            propsRef.current.onOriginMoved(
              zone.id,
              mod.type,
              oi,
              +ll.lng.toFixed(1),
              +ll.lat.toFixed(1)
            );
          });
        }
      }

      // Advanced AI placement: spawn badge (+ numbered waypoint dots and a
      // solid loop closing back on the spawn for patrols; dashed defend ring
      // for defense groups). Badges/dots drag with a live redraw. No facing
      // controls: the generator points a vehicle at its first waypoint.
      for (const [ei, el] of (zone.elements ?? []).entries()) {
        const sel = props.selectedElement?.zoneId === zone.id && props.selectedElement.elementId === el.id;
        const selWp = sel ? props.selectedElement!.wp : undefined;
        const color = ZONE_ELEMENT_COLORS[el.kind];
        const nodes: [number, number][] = [[el.x, el.z], ...(isPatrolElement(el) ? el.waypoints.map((w) => [w.x, w.z] as [number, number]) : [])];
        const loopLatLngs = () => (nodes.length > 1 ? [...nodes, nodes[0]].map(([x, z]) => [z, x] as [number, number]) : []);
        const line =
          nodes.length > 1
            ? L.polyline(loopLatLngs(), { color, weight: 2, opacity: 0.85, interactive: false }).addTo(overlay)
            : null;
        const ring =
          el.kind === "defense-group"
            ? L.circle([el.z, el.x], {
                radius: el.radius,
                color,
                weight: 1.5,
                dashArray: "4 4",
                fillColor: color,
                fillOpacity: 0.06,
                interactive: false,
              }).addTo(overlay)
            : null;
        const kindLabel = tr(props.lang, ELEMENT_LABELS[el.kind]);
        const ordinal = (zone.elements ?? []).filter((e) => e.kind === el.kind).indexOf(el) + 1;
        const badge = L.marker([el.z, el.x], {
          icon: zoneElementIcon(el, sel && selWp === null, !!props.fresh[el.id], elementSpawnOutsideZone(zone, el)),
          draggable: true,
        })
          .bindTooltip(`${zoneName(props.lang, zi + 1, zone.name)} · ${kindLabel} ${ordinal}`, { direction: "top", offset: [0, -12], opacity: 1 })
          .addTo(overlay);
        badge.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          propsRef.current.onElementClick(zone.id, el.id, null);
        });
        badge.on("dragstart", () => badge.unbindTooltip());
        badge.on("drag", () => {
          const ll = badge.getLatLng();
          nodes[0] = [ll.lng, ll.lat];
          line?.setLatLngs(loopLatLngs());
          ring?.setLatLng(ll);
        });
        badge.on("dragend", () => {
          const ll = badge.getLatLng();
          suppressClickRef.current = true;
          setTimeout(() => (suppressClickRef.current = false), 100);
          propsRef.current.onElementMoved(zone.id, el.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
        });
        if (isPatrolElement(el)) {
          for (const [wi, wp] of el.waypoints.entries()) {
            const dot = L.marker([wp.z, wp.x], { icon: waypointDotIcon(wi + 1, sel && selWp === wi, color, pointOutsideZone(zone, wp)), draggable: true })
              .bindTooltip(`${zoneName(props.lang, zi + 1, zone.name)} · ${kindLabel} ${ordinal} · ${tr(props.lang, "Waypoint")} ${wi + 1}`, {
                direction: "top",
                offset: [0, -10],
                opacity: 1,
              })
              .addTo(overlay);
            dot.on("click", (e) => {
              L.DomEvent.stopPropagation(e);
              propsRef.current.onElementClick(zone.id, el.id, wi);
            });
            dot.on("dragstart", () => dot.unbindTooltip());
            dot.on("drag", () => {
              const ll = dot.getLatLng();
              nodes[wi + 1] = [ll.lng, ll.lat];
              line?.setLatLngs(loopLatLngs());
            });
            dot.on("dragend", () => {
              const ll = dot.getLatLng();
              suppressClickRef.current = true;
              setTimeout(() => (suppressClickRef.current = false), 100);
              propsRef.current.onWaypointMoved(zone.id, el.id, wi, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
            });
          }
        }
        void ei;
      }
    }

    for (const mk of props.markers) {
      const marker = L.marker([mk.z, mk.x], {
        icon: markerDivIcon(mk, mk.id === props.selectedMarkerId, !!props.fresh[mk.id]),
        draggable: true,
      }).addTo(overlay);
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onMarkerClick(mk.id);
      });
      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        propsRef.current.onMarkerMoved(mk.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
      });
    }

    // Objectives: accent badge (draggable, click-selects) + non-interactive
    // trigger-radius circle for the area types (clear/reach). The circle
    // follows live during a badge drag, like the zone circle.
    for (const o of props.objectives) {
      const selected = o.id === props.selectedObjectiveId;
      const circle = o.radius
        ? L.circle([o.z, o.x], {
            radius: o.radius,
            color: selected ? "#ffcc00" : OBJECTIVE_COLOR,
            weight: selected ? 3 : 2,
            fillColor: OBJECTIVE_COLOR,
            fillOpacity: 0.1,
            dashArray: "6 6",
            interactive: false,
            className: props.fresh[o.id] ? "mb-fresh-path" : "",
          }).addTo(overlay)
        : null;
      const badge = L.marker([o.z, o.x], {
        icon: objectiveBadgeIcon(o.type, selected, !!props.fresh[o.id]),
        draggable: true,
      })
        .bindTooltip(o.taskTitle || tr(props.lang, "Objective"), {
          direction: "top",
          offset: [0, -14],
          opacity: 1,
        })
        .addTo(overlay);
      badge.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onObjectiveClick(o.id);
      });
      badge.on("dragstart", () => badge.unbindTooltip());
      badge.on("drag", () => circle?.setLatLng(badge.getLatLng()));
      badge.on("dragend", () => {
        const ll = badge.getLatLng();
        propsRef.current.onObjectiveMoved(o.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
      });

      // Deliver objective: delivery point = dashed line + flag badge +
      // trigger-radius circle, all following live during drags.
      if (o.type === "deliver" && o.delivery) {
        const d = o.delivery;
        const line = L.polyline(
          [
            [o.z, o.x],
            [d.z, d.x],
          ],
          { color: OBJECTIVE_COLOR, weight: 2, dashArray: "6 6", opacity: 0.85, interactive: false }
        ).addTo(overlay);
        badge.on("drag", () => {
          const ll = badge.getLatLng();
          line.setLatLngs([
            [ll.lat, ll.lng],
            [d.z, d.x],
          ]);
        });
        const dCircle = L.circle([d.z, d.x], {
          radius: o.deliveryRadius ?? 25,
          color: selected ? "#ffcc00" : OBJECTIVE_COLOR,
          weight: 2,
          fillColor: OBJECTIVE_COLOR,
          fillOpacity: 0.1,
          dashArray: "6 6",
          interactive: false,
        }).addTo(overlay);
        const flag = L.marker([d.z, d.x], {
          icon: deliveryBadgeIcon(selected),
          draggable: true,
        })
          .bindTooltip(tr(props.lang, "Delivery point"), { direction: "top", offset: [0, -12], opacity: 1 })
          .addTo(overlay);
        flag.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          propsRef.current.onObjectiveClick(o.id);
        });
        flag.on("dragstart", () => flag.unbindTooltip());
        flag.on("drag", () => {
          const ll = flag.getLatLng();
          dCircle.setLatLng(ll);
          line.setLatLngs([
            [o.z, o.x],
            [ll.lat, ll.lng],
          ]);
        });
        flag.on("dragend", () => {
          const ll = flag.getLatLng();
          propsRef.current.onDeliveryMoved(o.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
        });
      }
    }

    // Props: green badge (draggable, click-selects) + true-scale rotated
    // footprint outline + facing tick (prefabs face local +Z — MG nests and
    // bunkers fire toward the tick). Footprint + tick follow live on drag.
    for (const pr of props.props) {
      const selected = pr.id === props.selectedPropId;
      const entry = propEntry(pr.ref);
      const r = entry ? propRect(entry.fp) : null;
      const color = selected ? "#ffcc00" : PROP_COLOR;
      const freshCls = props.fresh[pr.id] ? "mb-fresh-path" : "";
      let fpCircle: L.Circle | null = null;
      let fpPoly: L.Polygon | null = null;
      let baseCorners: [number, number][] | null = null;
      if (r && r.disc) {
        fpCircle = L.circle([pr.z, pr.x], {
          radius: r.w / 2,
          color,
          weight: 2,
          fillColor: PROP_COLOR,
          fillOpacity: 0.08,
          dashArray: "4 4",
          interactive: false,
          className: freshCls,
        }).addTo(overlay);
      } else if (r && (r.w >= 1 || r.len >= 1)) {
        baseCorners = itemWorldCorners(
          { x: r.offX, z: r.offZ, w: r.w, len: r.len },
          pr.x,
          pr.z,
          pr.rotation
        ) as [number, number][];
        fpPoly = L.polygon(
          baseCorners.map(([cx, cz]) => [cz, cx] as [number, number]),
          {
            color,
            weight: 2,
            fillColor: PROP_COLOR,
            fillOpacity: 0.08,
            dashArray: "4 4",
            interactive: false,
            className: freshCls,
          }
        ).addTo(overlay);
      }
      // Facing tick: front-edge midpoint → 4 m outward along local +Z
      let tick: L.Polyline | null = null;
      let tickBase: [number, number][] | null = null;
      if (r) {
        const frontX = r.disc ? 0 : r.offX;
        const frontZ = (r.disc ? 0 : r.offZ) + (r.disc ? r.w : r.len) / 2;
        const [ax, az] = rotateLocal(frontX, frontZ, pr.rotation);
        const [bx, bz] = rotateLocal(frontX, frontZ + 4, pr.rotation);
        tickBase = [
          [pr.x + ax, pr.z + az],
          [pr.x + bx, pr.z + bz],
        ];
        tick = L.polyline(
          tickBase.map(([cx, cz]) => [cz, cx] as [number, number]),
          { color, weight: 3, opacity: 0.9, interactive: false }
        ).addTo(overlay);
      }
      const badge = L.marker([pr.z, pr.x], {
        icon: propBadgeIcon(selected, !!props.fresh[pr.id]),
        draggable: true,
      })
        .bindTooltip(entry ? tr(props.lang, entry.label) : tr(props.lang, "Prop"), {
          direction: "top",
          offset: [0, -12],
          opacity: 1,
        })
        .addTo(overlay);
      badge.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onPropClick(pr.id);
      });
      badge.on("dragstart", () => badge.unbindTooltip());
      badge.on("drag", () => {
        const ll = badge.getLatLng();
        const dx = ll.lng - pr.x;
        const dz = ll.lat - pr.z;
        fpCircle?.setLatLng(ll);
        if (fpPoly && baseCorners)
          fpPoly.setLatLngs(baseCorners.map(([cx, cz]) => [cz + dz, cx + dx] as [number, number]));
        if (tick && tickBase)
          tick.setLatLngs(tickBase.map(([cx, cz]) => [cz + dz, cx + dx] as [number, number]));
      });
      badge.on("dragend", () => {
        const ll = badge.getLatLng();
        propsRef.current.onPropMoved(pr.id, +ll.lng.toFixed(1), +ll.lat.toFixed(1));
      });
    }

    // Stop Artillery trigger: cyan badge (draggable, click-selects) + dashed
    // radius circle that follows the badge live (objective pattern).
    const stopTrig = props.stopTrigger;
    if (stopTrig) {
      const selected = props.stopTriggerSelected;
      const circle = L.circle([stopTrig.z, stopTrig.x], {
        radius: stopTrig.radius,
        color: selected ? "#ffcc00" : ARTY_STOP_COLOR,
        weight: selected ? 3 : 2,
        fillColor: ARTY_STOP_COLOR,
        fillOpacity: 0.1,
        dashArray: "6 6",
        interactive: false,
        className: props.fresh["arty-stop"] ? "mb-fresh-path" : "",
      }).addTo(overlay);
      const badge = L.marker([stopTrig.z, stopTrig.x], {
        icon: artyStopBadgeIcon(selected, !!props.fresh["arty-stop"]),
        draggable: true,
      })
        .bindTooltip(tr(props.lang, "Stop Artillery Trigger"), { direction: "top", offset: [0, -12], opacity: 1 })
        .addTo(overlay);
      badge.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onStopTriggerClick();
      });
      badge.on("dragstart", () => badge.unbindTooltip());
      badge.on("drag", () => circle.setLatLng(badge.getLatLng()));
      badge.on("dragend", () => {
        const ll = badge.getLatLng();
        propsRef.current.onStopTriggerMoved(+ll.lng.toFixed(1), +ll.lat.toFixed(1));
      });
    }
  }, [
    props.spawn,
    props.selectedSpawnEl,
    props.zones,
    props.selectedZoneId,
    props.selectedOrigin,
    props.selectedElement,
    props.markers,
    props.selectedMarkerId,
    props.objectives,
    props.selectedObjectiveId,
    props.props,
    props.selectedPropId,
    props.stopTrigger,
    props.stopTriggerSelected,
    props.sectors,
    props.selectedSectorId,
    props.lines,
    props.selectedLineId,
    props.placeMode,
    props.sectorDraw,
    props.playableFaction,
    props.lang,
    props.fresh,
  ]);

  // Live Ctrl-pointer overlays in a dedicated layer so ~20Hz pointer updates
  // never clear/rebuild the mission overlays.
  useEffect(() => {
    const layer = pointerLayerRef.current;
    if (!layer) return;
    const active = props.pointers ?? [];
    const seen = new Set<string>();
    const existing = pointerMarkersRef.current;
    for (const p of active) {
      seen.add(p.id);
      const sig = `${p.name ?? ""}|${p.color ?? ""}`;
      const cur = existing.get(p.id);
      if (cur && cur.sig === sig) {
        cur.marker.setLatLng([p.worldZ, p.worldX]);
      } else {
        if (cur) layer.removeLayer(cur.marker);
        const marker = L.marker([p.worldZ, p.worldX], {
          interactive: false,
          zIndexOffset: 2000,
          icon: L.divIcon({
            className: "",
            iconSize: [0, 0],
            iconAnchor: [0, 0],
            html: buildPointerHtml(p),
          }),
        }).addTo(layer);
        existing.set(p.id, { sig, marker });
      }
    }
    for (const [id, entry] of existing.entries()) {
      if (!seen.has(id)) {
        layer.removeLayer(entry.marker);
        existing.delete(id);
      }
    }
  }, [props.pointers, props.terrainKey]);

  return (
    <div className="absolute inset-0">
      <div
        ref={divRef}
        className="mission-map absolute inset-0"
        style={{ cursor: props.placeMode || props.sectorDraw || props.ctrlPointerActive ? "crosshair" : "grab" }}
      />

      {/* placement edge glow */}
      {(props.placeMode || props.sectorDraw) && (
        <div
          className="absolute inset-0 pointer-events-none z-[900]"
          style={{ boxShadow: "inset 0 0 0 2px rgba(244,219,80,0.35), inset 0 0 80px rgba(244,219,80,0.05)" }}
        />
      )}

      {/* zoom / fit / 3D controls (desktop only — mobile pinch-zooms) */}
      <MapViewControls
        lang={props.lang}
        onFit={() => {
          const [ww, hh] = worldRef.current;
          mapRef.current?.fitBounds(
            [
              [0, 0],
              [hh, ww],
            ]
          );
        }}
        view3D={props.view3D}
        onToggleView={props.onToggleView}
        satAvailable={!!terrainByKey(props.terrainKey).sat}
        layers={props.layers}
        onLayersChange={props.onLayersChange}
        satLayer={props.satLayer}
        onToggleSat={props.onToggleSat}
        elevLayer={props.elevLayer}
        onToggleElev={props.onToggleElev}
        rightOffset={props.voicePanelOpen}
      />

      {/* elevation legend (POC): per-terrain ramp, ticks in this map's metres */}
      {props.elevLayer && elevRange && (
        <div
          className={`max-md:hidden absolute bottom-[96px] z-[1000] pointer-events-none flex items-stretch gap-[8px] bg-[rgba(32,36,39,0.9)] rounded-[8px] px-[10px] py-[8px] shadow-[0px_4px_12px_0px_rgba(0,0,0,0.4)] transition-[right] duration-150 ${
            props.voicePanelOpen ? "right-[312px]" : "right-4"
          }`}
        >
          <div className="w-[10px] h-[120px] rounded-[3px]" style={{ background: RAMP_CSS }} />
          <div className="flex flex-col justify-between font-mono text-[10px] leading-none font-medium text-white/75">
            <span>{Math.round(elevRange[1])} m</span>
            <span>{Math.round((elevRange[0] + elevRange[1]) / 2)} m</span>
            <span>{Math.round(elevRange[0])} m</span>
          </div>
        </div>
      )}

      {/* scale bar + coordinate readout (desktop only) */}
      <div
        className={`max-md:hidden absolute bottom-4 z-[1000] pointer-events-none flex flex-col items-end gap-[6px] transition-[right] duration-150 ${
          props.voicePanelOpen ? "right-[312px]" : "right-4"
        }`}
      >
        <div className="flex flex-col items-start gap-[3px] bg-[rgba(32,36,39,0.9)] rounded-[8px] px-[10px] py-[6px] shadow-[0px_4px_12px_0px_rgba(0,0,0,0.4)]">
          <div
            ref={scaleBarRef}
            className="h-[5px] transition-[width] duration-150"
            style={{
              borderLeft: "1.5px solid rgba(255,255,255,0.8)",
              borderRight: "1.5px solid rgba(255,255,255,0.8)",
              borderBottom: "1.5px solid rgba(255,255,255,0.8)",
              width: 100,
            }}
          />
          <span ref={scaleLabelRef} className="font-mono text-[10px] leading-none font-medium text-white/60" />
        </div>
        <div className="flex flex-col items-end gap-[4px] bg-[rgba(32,36,39,0.9)] rounded-[8px] px-[10px] py-[6px] shadow-[0px_4px_12px_0px_rgba(0,0,0,0.4)]">
          <span ref={coordsRef} className="font-mono text-[11px] leading-none font-medium text-white/75">
            {coordsText(props.lang, "—", "—")}
          </span>
          <span ref={elevRef} className="font-mono text-[10px] leading-none font-medium text-white/50">
            {elevText(props.lang)}
          </span>
        </div>
      </div>
    </div>
  );
}

/** DivIcon wrapper for a mission marker (HTML shared with the 3D view). */
function markerDivIcon(mk: MissionMarker, selected: boolean, freshDrop = false) {
  const size = 40;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: markerHtml(mk, selected, freshDrop),
  });
}

/** Small round handle at a zone's center — the only clickable/draggable part.
 * On touch devices the 14px dot gets a transparent 32px hit box. */
function zoneDotIcon(selected: boolean) {
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const dot = zoneDotHtml(selected);
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [14, 14], iconAnchor: [7, 7], html: dot });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${dot}</div>`,
  });
}

/** Distance pill shown at the origin→zone line midpoint during a badge drag. */
function distancePillIcon(dist: number, lang: Lang) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: distancePillHtml(dist, lang),
  });
}

/** Advanced element spawn badge (24px; red "!" when the spawn is outside its zone). */
function zoneElementIcon(el: ZoneElement, selected: boolean, freshDrop: boolean, outside: boolean) {
  const html = zoneElementBadgeHtml(el.kind, selected, outside);
  return L.divIcon({
    className: freshDrop ? "mb-fresh-drop" : "",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html,
  });
}
/** Numbered patrol waypoint dot (18px). */
function waypointDotIcon(n: number, selected: boolean, color: string, outside: boolean) {
  return L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: waypointDotHtml(n, selected, color, outside) });
}

/** DivIcon wrapper for a QRF origin badge; 32px transparent hit box on touch. */
function originBadgeIcon(moduleType: string, color: string, selected: boolean) {
  const badge = originBadgeHtml(moduleType, color, selected);
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: badge });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${badge}</div>`,
  });
}

/** DivIcon wrapper for a delivery-point flag; 32px transparent hit box on touch. */
function deliveryBadgeIcon(selected: boolean) {
  const badge = deliveryBadgeHtml(selected);
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11], html: badge });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${badge}</div>`,
  });
}

/** DivIcon wrapper for an objective badge; 32px transparent hit box on touch. */
function objectiveBadgeIcon(type: MissionObjective["type"], selected: boolean, freshDrop = false) {
  const badge = objectiveBadgeHtml(type, selected, freshDrop);
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [28, 28], iconAnchor: [14, 14], html: badge });
  }
  return L.divIcon({
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;">${badge}</div>`,
  });
}

/** DivIcon wrapper for the Stop Artillery trigger badge; 32px hit box on touch. */
function artyStopBadgeIcon(selected: boolean, freshDrop = false) {
  const badge = artyStopBadgeHtml(selected, freshDrop);
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: badge });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${badge}</div>`,
  });
}

/** DivIcon wrapper for a prop badge; 32px transparent hit box on touch. */
function propBadgeIcon(selected: boolean, freshDrop = false) {
  const badge = propBadgeHtml(selected, freshDrop);
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: badge });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${badge}</div>`,
  });
}

/** Sector (TS_MapOverlay rectangle) rendering + interactions.
 *
 * Layer stack per sector: a non-interactive fill (AO = donut darkening
 * everything OUTSIDE the rect, like the in-game m_FillOutside; objective =
 * faint red inside), a visible outline, and an invisible fat "hit" outline.
 * The hit polygon uses fill:false, so ONLY its stroke is hit-testable —
 * selection and drag-to-move work exclusively on the outline while the
 * interior stays click-through for zones/markers/map underneath.
 *
 * The selected sector gets 4 corner resize handles (center-anchored) and a
 * rotation handle offset outward from the top edge. All drags live-update the
 * layer set via one shared `update()`; commits go through onSectorChanged →
 * React state → full redraw (same pattern as the spawn bundle). */
function drawSector(
  map: L.Map,
  overlay: L.LayerGroup,
  s: MissionSector,
  selected: boolean,
  world: [number, number],
  freshPlace: boolean,
  suppressClickRef: { current: boolean },
  onSectorClick: (id: string) => void,
  onSectorChanged: (
    id: string,
    patch: Partial<Pick<MissionSector, "x" | "z" | "length" | "width" | "rotation">>
  ) => void
) {
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const baseColor = s.kind === "ao" ? "#000000" : "#9f2828";
  const lineColor = selected ? "#ffcc00" : baseColor;
  const [w, h] = world;

  type SectorRect = Pick<MissionSector, "x" | "z" | "length" | "width" | "rotation">;
  // length spans local X, width spans local Z (itemWorldCorners w/len axes)
  const cornersOf = (sec: SectorRect) =>
    itemWorldCorners({ x: 0, z: 0, w: sec.length, len: sec.width }, sec.x, sec.z, sec.rotation) as [
      number,
      number,
    ][];
  const toLatLngs = (corners: [number, number][]) =>
    corners.map(([x, z]) => [z, x] as [number, number]);

  let temp: SectorRect = { x: s.x, z: s.z, length: s.length, width: s.width, rotation: s.rotation };
  let rect = toLatLngs(cornersOf(temp));

  // World-bounds outer ring for the AO donut (Leaflet's default evenodd fill
  // rule turns the rect ring into a hole → dark fill outside the AO only).
  const worldRing: [number, number][] = [
    [0, 0],
    [0, w],
    [h, w],
    [h, 0],
  ];

  const fill =
    s.kind === "ao"
      ? L.polygon([worldRing, rect], {
          stroke: false,
          fillColor: "#000000",
          fillOpacity: 0.18,
          interactive: false,
        }).addTo(overlay)
      : L.polygon(rect, {
          stroke: false,
          fillColor: baseColor,
          fillOpacity: 0.09,
          interactive: false,
        }).addTo(overlay);

  const outline = L.polygon(rect, {
    fill: false,
    color: lineColor,
    weight: s.kind === "ao" ? 3 : 2,
    interactive: false,
    className: freshPlace ? "mb-fresh-path" : "",
  }).addTo(overlay);

  // fill:false → only the (invisible, fat) stroke is hit-tested
  const hit = L.polygon(rect, {
    fill: false,
    color: "#000000",
    opacity: 0,
    weight: coarse ? 24 : 14,
    interactive: true,
  }).addTo(overlay);

  const handles: L.Marker[] = [];
  let rotHandle: L.Marker | null = null;
  let rotStem: L.Polyline | null = null;
  // The handle being dragged is NOT repositioned by update() — Leaflet's
  // Draggable owns its position until dragend (React then redraws everything).
  let activeHandle: L.Marker | null = null;

  const topMidWorld = (sec: SectorRect): [number, number] => {
    const [dx, dz] = rotateLocal(0, sec.width / 2, sec.rotation);
    return [sec.x + dx, sec.z + dz];
  };
  const rotHandleWorld = (sec: SectorRect): [number, number] => {
    const [dx, dz] = rotateLocal(0, sec.width / 2 + Math.max(15, sec.width * 0.15), sec.rotation);
    return [sec.x + dx, sec.z + dz];
  };

  const update = () => {
    rect = toLatLngs(cornersOf(temp));
    if (s.kind === "ao") fill.setLatLngs([worldRing, rect]);
    else fill.setLatLngs(rect);
    outline.setLatLngs(rect);
    hit.setLatLngs(rect);
    if (selected) {
      const corners = cornersOf(temp);
      handles.forEach((hm, i) => {
        if (hm !== activeHandle) hm.setLatLng([corners[i][1], corners[i][0]]);
      });
      const [rx, rz] = rotHandleWorld(temp);
      if (rotHandle && rotHandle !== activeHandle) rotHandle.setLatLng([rz, rx]);
      const [tx, tz] = topMidWorld(temp);
      rotStem?.setLatLngs([
        [tz, tx],
        [rz, rx],
      ]);
    }
  };

  /* ----- outline: click to select, pointer-drag to move ----- */
  let dragMoved = false;
  hit.on("click", (e) => {
    L.DomEvent.stopPropagation(e);
    if (dragMoved) {
      dragMoved = false;
      return;
    }
    onSectorClick(s.id);
  });

  const hitEl = hit.getElement() as SVGElement | null;
  if (hitEl) {
    hitEl.style.cursor = "move";
    let start: L.LatLng | null = null;
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      e.stopPropagation();
      hitEl.setPointerCapture(e.pointerId);
      map.dragging.disable();
      start = map.mouseEventToLatLng(e);
      dragMoved = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!start || !e.isPrimary) return;
      const cur = map.mouseEventToLatLng(e);
      const dLng = cur.lng - start.lng;
      const dLat = cur.lat - start.lat;
      if (Math.abs(dLng) > 0.5 || Math.abs(dLat) > 0.5) dragMoved = true;
      temp = { ...temp, x: s.x + dLng, z: s.z + dLat };
      update();
    };
    const onUp = (e: PointerEvent) => {
      if (!start || !e.isPrimary) return;
      const cur = map.mouseEventToLatLng(e);
      const dLng = cur.lng - start.lng;
      const dLat = cur.lat - start.lat;
      start = null;
      map.dragging.enable();
      if (Math.abs(dLng) > 0.5 || Math.abs(dLat) > 0.5) {
        // Swallow the trailing map click (same trick as the spawn bundle)
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 100);
        onSectorChanged(s.id, { x: +(s.x + dLng).toFixed(1), z: +(s.z + dLat).toFixed(1) });
      }
    };
    const onCancel = () => {
      if (!start) return;
      start = null;
      map.dragging.enable();
      temp = { ...temp, x: s.x, z: s.z };
      update();
    };
    hitEl.addEventListener("pointerdown", onDown);
    hitEl.addEventListener("pointermove", onMove);
    hitEl.addEventListener("pointerup", onUp);
    hitEl.addEventListener("pointercancel", onCancel);
  }

  if (!selected) return;

  /* ----- corner resize handles (opposite corner stays fixed) ----- */
  const corners = cornersOf(temp);
  for (let ci = 0; ci < 4; ci++) {
    const hm = L.marker([corners[ci][1], corners[ci][0]], {
      icon: sectorHandleIcon(coarse),
      draggable: true,
    }).addTo(overlay);
    // World position of the diagonally opposite corner — the resize anchor
    let anchor: [number, number] = [0, 0];
    hm.on("dragstart", () => {
      activeHandle = hm;
      anchor = cornersOf(temp)[(ci + 2) % 4];
    });
    hm.on("drag", () => {
      const ll = hm.getLatLng();
      const [ax, az] = anchor;
      // Anchor→cursor span, un-rotated into the sector's local frame: the
      // dragged corner's two sides follow the cursor, the other two stay put.
      const [lx, lz] = rotateLocal(ll.lng - ax, ll.lat - az, -temp.rotation);
      const sx = lx < 0 ? -1 : 1;
      const sz = lz < 0 ? -1 : 1;
      const len = Math.min(10000, Math.max(10, Math.abs(lx)));
      const wid = Math.min(10000, Math.max(10, Math.abs(lz)));
      const [cdx, cdz] = rotateLocal((sx * len) / 2, (sz * wid) / 2, temp.rotation);
      temp = { ...temp, x: ax + cdx, z: az + cdz, length: len, width: wid };
      update();
    });
    hm.on("dragend", () => {
      activeHandle = null;
      onSectorChanged(s.id, {
        x: +temp.x.toFixed(1),
        z: +temp.z.toFixed(1),
        length: +temp.length.toFixed(1),
        width: +temp.width.toFixed(1),
      });
    });
    handles.push(hm);
  }

  /* ----- rotation handle (outward from the top-edge midpoint) ----- */
  const [rx, rz] = rotHandleWorld(temp);
  const [tx, tz] = topMidWorld(temp);
  rotStem = L.polyline(
    [
      [tz, tx],
      [rz, rx],
    ],
    { color: "#ffcc00", weight: 1.5, dashArray: "3 3", interactive: false }
  ).addTo(overlay);
  rotHandle = L.marker([rz, rx], { icon: sectorRotateIcon(coarse), draggable: true }).addTo(overlay);
  rotHandle.on("dragstart", () => (activeHandle = rotHandle));
  rotHandle.on("drag", () => {
    const ll = rotHandle!.getLatLng();
    // Compass yaw of the cursor around the center (matches rotateLocal:
    // local (0,d) → world (d·sin yaw, d·cos yaw))
    const yaw =
      (Math.round((Math.atan2(ll.lng - temp.x, ll.lat - temp.z) * 180) / Math.PI) + 360) % 360;
    temp = { ...temp, rotation: yaw };
    update();
  });
  rotHandle.on("dragend", () => {
    activeHandle = null;
    onSectorChanged(s.id, { rotation: temp.rotation });
  });
}

/** Map line rendering + interactions (Ops Planner line tool, extended).
 *
 * Layer stack: a faint yellow halo under the selected line, the visible
 * stroke (world-metre width → px at the current zoom, 1.5 px floor), and an
 * invisible fat hit stroke (≥ 14 px, 24 on touch) so thin lines stay
 * clickable. Click selects; the SELECTED line can be dragged by its stroke
 * and reshaped by its vertex handles (Ops Planner can't — added here so a
 * misplaced point doesn't mean redrawing the line). Returns the zoomend
 * restyle callback the map registers. */
function drawLine(
  map: L.Map,
  overlay: L.LayerGroup,
  ln: MissionLine,
  selected: boolean,
  interactive: boolean,
  freshPlace: boolean,
  suppressClickRef: { current: boolean },
  onLineClick: (id: string) => void,
  onLineChanged: (id: string, points: { x: number; z: number }[]) => void
): () => void {
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const widthM = LINE_WIDTH_METERS[ln.width];
  const weight = () => metersToWeight(widthM, map.getZoom());
  const hitWeight = () => Math.max(weight(), coarse ? 24 : 14);
  let pts = ln.points.map((p) => ({ ...p }));
  const toLatLngs = () => pts.map((p) => [p.z, p.x] as [number, number]);

  const halo = selected
    ? L.polyline(toLatLngs(), {
        color: LINE_HALO,
        weight: weight() + 8,
        opacity: 0.55,
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
      }).addTo(overlay)
    : null;
  const stroke = L.polyline(toLatLngs(), {
    color: lineColorHex(ln.color),
    weight: weight(),
    opacity: 1,
    lineCap: "butt",
    lineJoin: "round",
    interactive: false,
    className: freshPlace ? "mb-fresh-path" : "",
  }).addTo(overlay);
  const hit = interactive
    ? L.polyline(toLatLngs(), {
        color: "#000000",
        opacity: 0,
        weight: hitWeight(),
        lineCap: "butt",
        lineJoin: "round",
        interactive: true,
        bubblingMouseEvents: false,
      }).addTo(overlay)
    : null;

  const restyle = () => {
    halo?.setStyle({ weight: weight() + 8 });
    stroke.setStyle({ weight: weight() });
    hit?.setStyle({ weight: hitWeight() });
  };
  const handles: L.Marker[] = [];
  let activeHandle: L.Marker | null = null;
  const update = () => {
    const ll = toLatLngs();
    halo?.setLatLngs(ll);
    stroke.setLatLngs(ll);
    hit?.setLatLngs(ll);
    handles.forEach((hm, i) => {
      if (hm !== activeHandle) hm.setLatLng(ll[i]);
    });
  };
  const commit = () =>
    onLineChanged(
      ln.id,
      pts.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1) }))
    );

  if (!hit) return restyle;

  /* ----- stroke: click selects; pointer-drag moves the selected line ----- */
  let dragMoved = false;
  hit.on("click", (e) => {
    L.DomEvent.stopPropagation(e);
    if (dragMoved) {
      dragMoved = false;
      return;
    }
    onLineClick(ln.id);
  });
  const hitEl = hit.getElement() as SVGElement | null;
  if (hitEl) {
    hitEl.style.cursor = selected ? "move" : "pointer";
    if (selected) {
      let start: L.LatLng | null = null;
      const base = ln.points;
      const onDown = (e: PointerEvent) => {
        if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        e.stopPropagation();
        hitEl.setPointerCapture(e.pointerId);
        map.dragging.disable();
        start = map.mouseEventToLatLng(e);
        dragMoved = false;
      };
      const onMove = (e: PointerEvent) => {
        if (!start || !e.isPrimary) return;
        const cur = map.mouseEventToLatLng(e);
        const dLng = cur.lng - start.lng;
        const dLat = cur.lat - start.lat;
        if (Math.abs(dLng) > 0.5 || Math.abs(dLat) > 0.5) dragMoved = true;
        pts = base.map((p) => ({ x: p.x + dLng, z: p.z + dLat }));
        update();
      };
      const onUp = (e: PointerEvent) => {
        if (!start || !e.isPrimary) return;
        start = null;
        map.dragging.enable();
        if (dragMoved) {
          // Swallow the trailing map click (same trick as the sectors)
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 100);
          commit();
        }
      };
      const onCancel = () => {
        if (!start) return;
        start = null;
        map.dragging.enable();
        pts = base.map((p) => ({ ...p }));
        update();
      };
      hitEl.addEventListener("pointerdown", onDown);
      hitEl.addEventListener("pointermove", onMove);
      hitEl.addEventListener("pointerup", onUp);
      hitEl.addEventListener("pointercancel", onCancel);
    }
  }

  if (!selected) return restyle;

  /* ----- vertex handles: drag one point, the rest stay put ----- */
  toLatLngs().forEach((ll, vi) => {
    const hm = L.marker(ll, { icon: lineVertexIcon(coarse), draggable: true }).addTo(overlay);
    hm.on("dragstart", () => (activeHandle = hm));
    hm.on("drag", () => {
      const p = hm.getLatLng();
      pts = pts.map((q, i) => (i === vi ? { x: p.lng, z: p.lat } : q));
      update();
    });
    hm.on("dragend", () => {
      activeHandle = null;
      commit();
    });
    handles.push(hm);
  });
  return restyle;
}

/** Round vertex handle for the selected line (transparent 28px hit box on touch). */
function lineVertexIcon(coarse: boolean) {
  const dot = `<div style="width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid #202427;box-shadow:0 1px 3px rgba(0,0,0,0.6);cursor:move;"></div>`;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [10, 10], iconAnchor: [5, 5], html: dot });
  }
  return L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;">${dot}</div>`,
  });
}

/** Square resize handle for a sector corner (transparent 28px hit box on touch). */
function sectorHandleIcon(coarse: boolean) {
  const sq = `<div style="width:10px;height:10px;background:#fff;border:2px solid #202427;box-shadow:0 1px 3px rgba(0,0,0,0.6);cursor:nwse-resize;"></div>`;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [10, 10], iconAnchor: [5, 5], html: sq });
  }
  return L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;">${sq}</div>`,
  });
}

/** Round rotation handle with a curved-arrow glyph. */
function sectorRotateIcon(coarse: boolean) {
  const dot = `<div style="width:18px;height:18px;border-radius:50%;background:#ffcc00;border:2px solid #202427;box-shadow:0 1px 4px rgba(0,0,0,0.6);cursor:grab;display:flex;align-items:center;justify-content:center;"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#202427" stroke-width="1.6" stroke-linecap="round"><path d="M10 6a4 4 0 1 1-1.17-2.83"/><path d="M10.2 1.2v2.3H7.9"/></svg></div>`;
  if (!coarse) {
    return L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: dot });
  }
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;">${dot}</div>`,
  });
}

/** True-scale spawn element footprints (per-element interaction since
 * 2026-08-18): every element — FARP, crates, spawn point, vehicles — is its
 * own rotated polygon. Click selects (rotate handle appears on everything but
 * the spawn point), pointer-drag moves the one element (touch-capable, same
 * hitEl pattern as drawSector). Whole-bundle moves go through the panel's
 * "Move spawn" button. */
function drawSpawnElements(
  map: L.Map,
  overlay: L.LayerGroup,
  spawn: MapSpawn,
  faction: string,
  lang: Lang,
  freshPlace: boolean,
  suppressClickRef: { current: boolean },
  selectedKey: string | null,
  onElementClick: (key: string) => void,
  onElementMoved: (key: string, x: number, z: number) => void,
  onElementRotated: (key: string, rotation: number) => void
) {
  const items = spawnElements(spawn);
  const labels = FACTIONS[faction]?.vehicleLabels ?? {};
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const grab = freshPlace ? "cursor-move mb-fresh-path" : "cursor-move";
  const toLatLngs = (corners: [number, number][]) =>
    corners.map(([x, z]) => [z, x] as [number, number]);

  for (const it of items) {
    const selected = it.key === selectedKey;
    const style =
      it.kind === "farp"
        ? { color: "#3fa9f5", weight: 1, fillColor: "#3fa9f5", fillOpacity: 0.15 }
        : it.kind === "crate"
          ? { color: "#50c878", weight: 1.5, fillColor: "#50c878", fillOpacity: 0.6 }
          : it.kind === "spawnPoint"
            ? { color: "#50c878", weight: 1.5, fillColor: "#50c878", fillOpacity: 0.2 }
            : it.cls === "heli"
              ? { color: "#c792ea", weight: 1.5, fillColor: "#c792ea", fillOpacity: 0.15 }
              : { color: "#f5c542", weight: 1.5, fillColor: "#f5c542", fillOpacity: 0.45 };
    if (selected) Object.assign(style, { color: "#ffcc00", weight: 2 });

    let temp = { x: it.x, z: it.z, rotation: it.rotation };
    // Vehicles draw as a pointed-nose pentagon (apex = facing); the rest as rects
    const cornersOf = () =>
      (it.kind === "vehicle"
        ? vehicleWorldOutline({ x: 0, z: 0, w: it.w, len: it.len }, temp.x, temp.z, temp.rotation)
        : itemWorldCorners({ x: 0, z: 0, w: it.w, len: it.len }, temp.x, temp.z, temp.rotation)) as [
        number,
        number,
      ][];

    // Spawn point renders as its in-game 10 m radius circle; everything else
    // is a rotated footprint polygon.
    const poly: L.Polygon | L.Circle =
      it.kind === "spawnPoint"
        ? L.circle([it.z, it.x], { radius: 10, ...style, className: grab }).addTo(overlay)
        : L.polygon(toLatLngs(cornersOf()), { ...style, className: grab }).addTo(overlay);
    const tooltip =
      it.kind === "crate"
        ? `${tr(lang, "Arsenal crate")} ${(it.index ?? 0) + 1}`
        : it.kind === "spawnPoint"
          ? `${tr(lang, "Spawn point")} ${(it.index ?? 0) + 1}`
          : it.kind === "vehicle"
            ? `${(it.index ?? 0) + 1}. ${labels[it.type ?? ""] ?? it.type}`
            : null;
    if (tooltip) poly.bindTooltip(tooltip, { direction: "top" });

    // FARP: vehicle maintenance trigger radius + interior schematic (cone
    // rows mark the drive-through lane, rects = the crate/barrel clusters)
    // so the needed rotation is readable at a glance
    let ring: L.Circle | null = null;
    let coneDots: L.Circle[] = [];
    let boxPolys: L.Polygon[] = [];
    if (it.kind === "farp") {
      ring = L.circle([it.z, it.x], {
        radius: 10,
        color: "#3fa9f5",
        weight: 1,
        dashArray: "2 4",
        fill: false,
        interactive: false,
      }).addTo(overlay);
      coneDots = FARP_DETAIL.cones.map(() =>
        L.circle([it.z, it.x], {
          radius: 0.4,
          color: "#ff6a3d",
          weight: 1,
          fillColor: "#ff6a3d",
          fillOpacity: 0.9,
          interactive: false,
        }).addTo(overlay)
      );
      boxPolys = FARP_DETAIL.boxes.map(() =>
        L.polygon([], {
          color: "#3fa9f5",
          weight: 1,
          fillColor: "#3fa9f5",
          fillOpacity: 0.35,
          interactive: false,
        }).addTo(overlay)
      );
    }

    let rotHandle: L.Marker | null = null;
    let rotStem: L.Polyline | null = null;
    let rotDragging = false;
    const rotOffset = it.len / 2 + Math.max(6, it.len * 0.25);
    const topMid = (): [number, number] => {
      const [dx, dz] = rotateLocal(0, it.len / 2, temp.rotation);
      return [temp.x + dx, temp.z + dz];
    };
    const handleWorld = (): [number, number] => {
      const [dx, dz] = rotateLocal(0, rotOffset, temp.rotation);
      return [temp.x + dx, temp.z + dz];
    };

    const update = () => {
      if (poly instanceof L.Circle) poly.setLatLng([temp.z, temp.x]);
      else poly.setLatLngs(toLatLngs(cornersOf()));
      ring?.setLatLng([temp.z, temp.x]);
      coneDots.forEach((c, i) => {
        const [lx, lz] = FARP_DETAIL.cones[i];
        const [dx, dz] = rotateLocal(lx, lz, temp.rotation);
        c.setLatLng([temp.z + dz, temp.x + dx]);
      });
      boxPolys.forEach((bp, i) => {
        const b = FARP_DETAIL.boxes[i];
        bp.setLatLngs(
          toLatLngs(itemWorldCorners(b, temp.x, temp.z, temp.rotation) as [number, number][])
        );
      });
      if (rotStem) {
        const [tx, tz] = topMid();
        const [rx, rz] = handleWorld();
        rotStem.setLatLngs([
          [tz, tx],
          [rz, rx],
        ]);
        if (rotHandle && !rotDragging) rotHandle.setLatLng([rz, rx]);
      }
    };
    update(); // position the FARP schematic (created at placeholder coords)

    /* ----- click to select, pointer-drag to move (same as drawSector) ----- */
    let dragMoved = false;
    poly.on("click", (e) => {
      L.DomEvent.stopPropagation(e);
      if (dragMoved) {
        dragMoved = false;
        return;
      }
      onElementClick(it.key);
    });

    const el = poly.getElement() as SVGElement | null;
    if (el) {
      let start: L.LatLng | null = null;
      const onDown = (e: PointerEvent) => {
        if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture(e.pointerId);
        map.dragging.disable();
        start = map.mouseEventToLatLng(e);
        dragMoved = false;
      };
      const onMove = (e: PointerEvent) => {
        if (!start || !e.isPrimary) return;
        const cur = map.mouseEventToLatLng(e);
        const dLng = cur.lng - start.lng;
        const dLat = cur.lat - start.lat;
        if (Math.abs(dLng) > 0.5 || Math.abs(dLat) > 0.5) dragMoved = true;
        temp = { ...temp, x: it.x + dLng, z: it.z + dLat };
        update();
      };
      const onUp = (e: PointerEvent) => {
        if (!start || !e.isPrimary) return;
        const cur = map.mouseEventToLatLng(e);
        const dLng = cur.lng - start.lng;
        const dLat = cur.lat - start.lat;
        start = null;
        map.dragging.enable();
        if (Math.abs(dLng) > 0.5 || Math.abs(dLat) > 0.5) {
          // Swallow the trailing map click (expire the flag so a missing
          // click can't eat the next genuine one)
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 100);
          onElementMoved(it.key, +(it.x + dLng).toFixed(1), +(it.z + dLat).toFixed(1));
        }
      };
      const onCancel = () => {
        if (!start) return;
        start = null;
        map.dragging.enable();
        temp = { x: it.x, z: it.z, rotation: it.rotation };
        update();
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onCancel);
    }

    /* ----- rotation handle (selected; spawn point is move-only) ----- */
    if (selected && it.kind !== "spawnPoint") {
      const [tx, tz] = topMid();
      const [rx, rz] = handleWorld();
      rotStem = L.polyline(
        [
          [tz, tx],
          [rz, rx],
        ],
        { color: "#ffcc00", weight: 1.5, dashArray: "3 3", interactive: false }
      ).addTo(overlay);
      rotHandle = L.marker([rz, rx], { icon: sectorRotateIcon(coarse), draggable: true }).addTo(overlay);
      rotHandle.on("dragstart", () => (rotDragging = true));
      rotHandle.on("drag", () => {
        const ll = rotHandle!.getLatLng();
        // Compass yaw of the cursor around the element center (same math as
        // the sector rotate handle)
        const yaw =
          (Math.round((Math.atan2(ll.lng - temp.x, ll.lat - temp.z) * 180) / Math.PI) + 360) % 360;
        temp = { ...temp, rotation: yaw };
        update();
      });
      rotHandle.on("dragend", () => {
        rotDragging = false;
        onElementRotated(it.key, temp.rotation);
      });
    }
  }
}
