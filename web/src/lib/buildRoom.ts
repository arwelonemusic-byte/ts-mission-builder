import { sanitizeMission, type Mission, type MissionGroup, type MissionLine, type MissionMarker, type MissionObjective, type MissionProp, type MissionSector, type MissionSpawn, type SpawnCrate, type SpawnPointDef, type SpawnVehicle, type Zone } from "@/lib/mission";

export const BUILD_SYNC_TOPIC = "build-sync";

export const HUB_URL =
  process.env.NEXT_PUBLIC_HUB_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://hub.tacticalshift.ru"
    : "http://localhost:3010");

export const PARTICIPANT_COLORS = [
  "#f4db50", // yellow
  "#38bdf8", // sky
  "#f472b6", // pink
  "#fb923c", // orange
  "#a78bfa", // violet
  "#2dd4bf", // teal
  "#f87171", // coral
  "#a3e635", // lime
  "#60a5fa", // blue
  "#fbbf24", // amber
] as const;

export function participantColor(identity: string): string {
  let h = 2166136261;
  for (let i = 0; i < identity.length; i++) {
    h ^= identity.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % PARTICIPANT_COLORS.length;
  return PARTICIPANT_COLORS[idx];
}

export interface BuildViewer {
  discordId: string;
  displayName: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  isEventAdmin: boolean;
  canHost: boolean;
}

export interface BuildMeResponse {
  configured: boolean;
  viewer: BuildViewer | null;
}

export interface BuildRoomInfo {
  exists: boolean;
  active: boolean;
  code?: string;
  participantCount: number;
  memberCount: number;
  hostNames: string[];
  guestAllowed: boolean;
  viewer: BuildViewer | null;
}

export interface BuildSession {
  code: string;
  url: string;
  token: string;
  identity: string;
  isHost: boolean;
  isCreator?: boolean;
  hardMuted: boolean;
  mock?: boolean;
}

export interface BuildPointer {
  id: string;
  name?: string;
  color?: string;
  worldX: number;
  worldZ: number;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPointerHtml(p: BuildPointer): string {
  const color = p.color || "#f4db50";
  const label = p.name
    ? `<div class="ts-build-pointer-label" style="border:1px solid ${escapeHtml(color)}66">${escapeHtml(p.name)}</div>`
    : "";
  return `<div class="ts-build-pointer"><div class="ts-build-pointer-ring" style="border-color:${escapeHtml(color)};box-shadow:0 0 10px ${escapeHtml(color)}b3"></div><div class="ts-build-pointer-dot" style="background:${escapeHtml(color)};box-shadow:0 0 8px ${escapeHtml(color)}f2"></div>${label}</div>`;
}

export type EntityCollection =
  | "zones"
  | "objectives"
  | "props"
  | "markers"
  | "sectors"
  | "lines"
  | "groups"
  | "spawnPoints"
  | "crates"
  | "vehicles";

export type BuildReplaceReason =
  | "terrain"
  | "load"
  | "reset"
  | "factions"
  | "mods";

export interface BuildFieldPatch {
  displayName?: string;
  author?: string;
  playableSubfaction?: string;
  enemyGroupSets?: string[];
  briefing?: Partial<Mission["briefing"]>;
  time?: Mission["time"];
  arsenal?: string[];
  coreArsenalApplied?: string[];
  kitEdits?: Mission["kitEdits"];
  preGame?: Mission["preGame"];
  arty?: Mission["arty"];
  aiArty?: Mission["aiArty"];
  thumbnail?: string | null;
  guids?: Mission["guids"];
  guidsName?: string;
  spawnCore?: Pick<MissionSpawn, "placed" | "x" | "z" | "farp" | "farpPos">;
  groupsOrder?: string[];
}

export type BuildSyncPacket =
  | { type: "build-request" }
  | { type: "build-snapshot"; rev: number; mission: Mission }
  | {
      type: "build-replace";
      rev: number;
      mission: Mission;
      reason: BuildReplaceReason;
    }
  | {
      type: "entity-upsert";
      rev: number;
      collection: EntityCollection;
      item: unknown;
    }
  | {
      type: "entity-delete";
      rev: number;
      collection: EntityCollection;
      id: string;
    }
  | { type: "field-patch"; rev: number; patch: BuildFieldPatch }
  | {
      type: "build-pointer";
      pointer: { worldX: number; worldZ: number } | null;
    }
  | { type: "build-notice"; kind: "generated" };

export type BuildDiffOp =
  | {
      type: "build-replace";
      mission: Mission;
      reason: BuildReplaceReason;
    }
  | {
      type: "entity-upsert";
      collection: EntityCollection;
      item: unknown;
    }
  | {
      type: "entity-delete";
      collection: EntityCollection;
      id: string;
    }
  | { type: "field-patch"; patch: BuildFieldPatch; debouncable: boolean };

interface BuildChunkEnvelope {
  type: "build-chunk";
  transferId: string;
  index: number;
  total: number;
  data: string;
}

export interface BuildSyncSender {
  sendPacket: (
    packet: BuildSyncPacket,
    reliable: boolean,
    destinationIdentities?: string[],
  ) => void;
  requestSync: () => void;
}

const MAX_SINGLE_PACKET_BYTES = 11000;
const CHUNK_CHAR_SIZE = 7500;
const CHUNK_TTL_MS = 20000;

export function encodeBuildPacketChunks(packet: BuildSyncPacket): Uint8Array<ArrayBuffer>[] {
  const encoder = new TextEncoder();
  const json = JSON.stringify(packet);
  const rawBytes = encoder.encode(json);
  if (rawBytes.byteLength <= MAX_SINGLE_PACKET_BYTES) {
    return [rawBytes];
  }
  const transferId = Math.random().toString(36).slice(2, 10);
  const total = Math.ceil(json.length / CHUNK_CHAR_SIZE);
  const out: Uint8Array<ArrayBuffer>[] = [];
  for (let index = 0; index < total; index++) {
    const chunk: BuildChunkEnvelope = {
      type: "build-chunk",
      transferId,
      index,
      total,
      data: json.slice(index * CHUNK_CHAR_SIZE, (index + 1) * CHUNK_CHAR_SIZE),
    };
    out.push(encoder.encode(JSON.stringify(chunk)));
  }
  return out;
}

export class BuildChunkAssembler {
  private pending = new Map<
    string,
    { total: number; parts: string[]; received: number; updatedAt: number }
  >();

  accept(raw: string, senderIdentity: string): BuildSyncPacket | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.type !== "build-chunk") {
      if (typeof obj.type === "string") {
        return parsed as BuildSyncPacket;
      }
      return null;
    }

    const transferId = typeof obj.transferId === "string" ? obj.transferId : "";
    const index = typeof obj.index === "number" ? obj.index : -1;
    const total = typeof obj.total === "number" ? obj.total : 0;
    const data = typeof obj.data === "string" ? obj.data : "";
    if (!transferId || total <= 0 || total > 1024 || index < 0 || index >= total) {
      return null;
    }

    const now = Date.now();
    for (const [k, entry] of this.pending.entries()) {
      if (now - entry.updatedAt > CHUNK_TTL_MS) {
        this.pending.delete(k);
      }
    }

    const key = `${senderIdentity}:${transferId}`;
    let entry = this.pending.get(key);
    if (!entry || entry.total !== total) {
      entry = {
        total,
        parts: new Array<string>(total),
        received: 0,
        updatedAt: now,
      };
      this.pending.set(key, entry);
    }
    if (entry.parts[index] === undefined) {
      entry.received++;
    }
    entry.parts[index] = data;
    entry.updatedAt = now;

    if (entry.received < entry.total) {
      return null;
    }
    this.pending.delete(key);
    try {
      const full = entry.parts.join("");
      const inner = JSON.parse(full) as BuildSyncPacket;
      if (inner && typeof inner.type === "string") {
        return inner;
      }
    } catch {
      // ignore malformed reassembled JSON
    }
    return null;
  }

  clear() {
    this.pending.clear();
  }
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (typeof a !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function diffEntityList<T extends { id: string }>(
  collection: EntityCollection,
  prev: readonly T[],
  next: readonly T[],
): BuildDiffOp[] {
  if (prev === next) return [];
  const ops: BuildDiffOp[] = [];
  const prevById = new Map<string, T>();
  for (const item of prev) prevById.set(item.id, item);
  const nextIds = new Set<string>();
  for (const item of next) {
    nextIds.add(item.id);
    const old = prevById.get(item.id);
    if (!old || !sameJson(old, item)) {
      ops.push({ type: "entity-upsert", collection, item });
    }
  }
  for (const item of prev) {
    if (!nextIds.has(item.id)) {
      ops.push({ type: "entity-delete", collection, id: item.id });
    }
  }
  return ops;
}

/** Compute granular sync operations between two Mission states. */
export function diffMission(
  prev: Mission,
  next: Mission,
  explicitReason?: BuildReplaceReason,
): BuildDiffOp[] {
  if (prev === next && !explicitReason) return [];

  if (explicitReason) {
    return [{ type: "build-replace", mission: next, reason: explicitReason }];
  }
  if (prev.terrain !== next.terrain) {
    return [{ type: "build-replace", mission: next, reason: "terrain" }];
  }
  if (
    prev.playableFaction !== next.playableFaction ||
    prev.enemyFaction !== next.enemyFaction
  ) {
    return [{ type: "build-replace", mission: next, reason: "factions" }];
  }
  if (!sameJson(prev.mods, next.mods)) {
    return [{ type: "build-replace", mission: next, reason: "mods" }];
  }

  const ops: BuildDiffOp[] = [];

  ops.push(...diffEntityList("zones", prev.zones, next.zones));
  ops.push(...diffEntityList("objectives", prev.objectives, next.objectives));
  ops.push(...diffEntityList("props", prev.props, next.props));
  ops.push(...diffEntityList("markers", prev.markers, next.markers));
  ops.push(...diffEntityList("sectors", prev.sectors, next.sectors));
  ops.push(...diffEntityList("lines", prev.lines, next.lines));
  ops.push(...diffEntityList("groups", prev.groups, next.groups));

  ops.push(
    ...diffEntityList("spawnPoints", prev.spawn.spawnPoints, next.spawn.spawnPoints),
  );
  ops.push(...diffEntityList("crates", prev.spawn.crates, next.spawn.crates));
  ops.push(
    ...diffEntityList("vehicles", prev.spawn.vehicles, next.spawn.vehicles),
  );

  const patch: BuildFieldPatch = {};
  let hasPatch = false;
  let debouncable = true;

  if (prev.displayName !== next.displayName) {
    patch.displayName = next.displayName;
    hasPatch = true;
  }
  if (prev.author !== next.author) {
    patch.author = next.author;
    hasPatch = true;
  }
  if (prev.playableSubfaction !== next.playableSubfaction) {
    patch.playableSubfaction = next.playableSubfaction;
    hasPatch = true;
    debouncable = false;
  }
  if (!sameJson(prev.enemyGroupSets, next.enemyGroupSets)) {
    patch.enemyGroupSets = next.enemyGroupSets;
    hasPatch = true;
    debouncable = false;
  }
  if (prev.briefing !== next.briefing) {
    const bPatch: Partial<Mission["briefing"]> = {};
    let hasB = false;
    if (prev.briefing.situation !== next.briefing.situation) {
      bPatch.situation = next.briefing.situation;
      hasB = true;
    }
    if (prev.briefing.objectives !== next.briefing.objectives) {
      bPatch.objectives = next.briefing.objectives;
      hasB = true;
    }
    if (prev.briefing.threats !== next.briefing.threats) {
      bPatch.threats = next.briefing.threats;
      hasB = true;
    }
    if (!sameJson(prev.briefing.extra, next.briefing.extra)) {
      bPatch.extra = next.briefing.extra;
      hasB = true;
    }
    if (hasB) {
      patch.briefing = bPatch;
      hasPatch = true;
    }
  }
  if (!sameJson(prev.time, next.time)) {
    patch.time = next.time;
    hasPatch = true;
  }
  if (!sameJson(prev.arsenal, next.arsenal)) {
    patch.arsenal = next.arsenal;
    hasPatch = true;
    debouncable = false;
  }
  if (!sameJson(prev.coreArsenalApplied, next.coreArsenalApplied)) {
    patch.coreArsenalApplied = next.coreArsenalApplied;
    hasPatch = true;
    debouncable = false;
  }
  if (!sameJson(prev.kitEdits, next.kitEdits)) {
    patch.kitEdits = next.kitEdits;
    hasPatch = true;
    debouncable = false;
  }
  if (!sameJson(prev.preGame, next.preGame)) {
    patch.preGame = next.preGame;
    hasPatch = true;
  }
  if (!sameJson(prev.arty, next.arty)) {
    patch.arty = next.arty;
    hasPatch = true;
  }
  if (!sameJson(prev.aiArty, next.aiArty)) {
    patch.aiArty = next.aiArty;
    hasPatch = true;
  }
  if (prev.thumbnail !== next.thumbnail) {
    patch.thumbnail = next.thumbnail;
    hasPatch = true;
    debouncable = false;
  }
  if (!sameJson(prev.guids, next.guids)) {
    patch.guids = next.guids;
    hasPatch = true;
    debouncable = false;
  }
  if (prev.guidsName !== next.guidsName) {
    patch.guidsName = next.guidsName;
    hasPatch = true;
    debouncable = false;
  }
  if (
    prev.spawn.placed !== next.spawn.placed ||
    prev.spawn.x !== next.spawn.x ||
    prev.spawn.z !== next.spawn.z ||
    prev.spawn.farp !== next.spawn.farp ||
    !sameJson(prev.spawn.farpPos, next.spawn.farpPos)
  ) {
    patch.spawnCore = {
      placed: next.spawn.placed,
      x: next.spawn.x,
      z: next.spawn.z,
      farp: next.spawn.farp,
      farpPos: next.spawn.farpPos,
    };
    hasPatch = true;
    debouncable = false;
  }
  const prevOrder = prev.groups.map((g) => g.id);
  const nextOrder = next.groups.map((g) => g.id);
  if (
    prevOrder.length === nextOrder.length &&
    prevOrder.some((id, i) => id !== nextOrder[i]) &&
    sameJson([...prevOrder].sort(), [...nextOrder].sort())
  ) {
    patch.groupsOrder = nextOrder;
    hasPatch = true;
    debouncable = false;
  }

  if (hasPatch) {
    ops.push({ type: "field-patch", patch, debouncable });
  }

  return ops;
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = [...list];
  next[idx] = item;
  return next;
}

function deleteById<T extends { id: string }>(list: T[], id: string): T[] {
  if (!list.some((x) => x.id === id)) return list;
  return list.filter((x) => x.id !== id);
}

/** Apply an incoming sync packet onto the current Mission state. */
export function applyBuildPacket(
  mission: Mission,
  packet: BuildSyncPacket,
): {
  mission: Mission;
  deleted?: { collection: EntityCollection; id: string };
} {
  if (packet.type === "build-snapshot" || packet.type === "build-replace") {
    return { mission: sanitizeMission(packet.mission) };
  }

  if (packet.type === "entity-upsert") {
    const { collection, item } = packet;
    if (!item || typeof item !== "object" || typeof (item as { id?: unknown }).id !== "string") {
      return { mission };
    }
    switch (collection) {
      case "zones":
        return { mission: { ...mission, zones: upsertById(mission.zones, item as Zone) } };
      case "objectives":
        return {
          mission: {
            ...mission,
            objectives: upsertById(mission.objectives, item as MissionObjective),
          },
        };
      case "props":
        return { mission: { ...mission, props: upsertById(mission.props, item as MissionProp) } };
      case "markers":
        return {
          mission: { ...mission, markers: upsertById(mission.markers, item as MissionMarker) },
        };
      case "sectors":
        return {
          mission: { ...mission, sectors: upsertById(mission.sectors, item as MissionSector) },
        };
      case "lines":
        return { mission: { ...mission, lines: upsertById(mission.lines, item as MissionLine) } };
      case "groups":
        return {
          mission: { ...mission, groups: upsertById(mission.groups, item as MissionGroup) },
        };
      case "spawnPoints":
        return {
          mission: {
            ...mission,
            spawn: {
              ...mission.spawn,
              spawnPoints: upsertById(mission.spawn.spawnPoints, item as SpawnPointDef),
            },
          },
        };
      case "crates":
        return {
          mission: {
            ...mission,
            spawn: {
              ...mission.spawn,
              crates: upsertById(mission.spawn.crates, item as SpawnCrate),
            },
          },
        };
      case "vehicles":
        return {
          mission: {
            ...mission,
            spawn: {
              ...mission.spawn,
              vehicles: upsertById(mission.spawn.vehicles, item as SpawnVehicle),
            },
          },
        };
      default:
        return { mission };
    }
  }

  if (packet.type === "entity-delete") {
    const { collection, id } = packet;
    let next = mission;
    switch (collection) {
      case "zones":
        next = { ...mission, zones: deleteById(mission.zones, id) };
        break;
      case "objectives":
        next = { ...mission, objectives: deleteById(mission.objectives, id) };
        break;
      case "props":
        next = { ...mission, props: deleteById(mission.props, id) };
        break;
      case "markers":
        next = { ...mission, markers: deleteById(mission.markers, id) };
        break;
      case "sectors":
        next = { ...mission, sectors: deleteById(mission.sectors, id) };
        break;
      case "lines":
        next = { ...mission, lines: deleteById(mission.lines, id) };
        break;
      case "groups":
        next = { ...mission, groups: deleteById(mission.groups, id) };
        break;
      case "spawnPoints":
        next = {
          ...mission,
          spawn: {
            ...mission.spawn,
            spawnPoints: deleteById(mission.spawn.spawnPoints, id),
          },
        };
        break;
      case "crates":
        next = {
          ...mission,
          spawn: { ...mission.spawn, crates: deleteById(mission.spawn.crates, id) },
        };
        break;
      case "vehicles":
        next = {
          ...mission,
          spawn: { ...mission.spawn, vehicles: deleteById(mission.spawn.vehicles, id) },
        };
        break;
    }
    return { mission: next, deleted: { collection, id } };
  }

  if (packet.type === "field-patch") {
    const p = packet.patch;
    let groups = mission.groups;
    if (Array.isArray(p.groupsOrder) && p.groupsOrder.length === groups.length) {
      const byId = new Map(groups.map((g) => [g.id, g]));
      const reordered = p.groupsOrder
        .map((id) => byId.get(id))
        .filter((g): g is MissionGroup => Boolean(g));
      if (reordered.length === groups.length) {
        groups = reordered;
      }
    }
    return {
      mission: {
        ...mission,
        ...(p.displayName !== undefined ? { displayName: p.displayName } : {}),
        ...(p.author !== undefined ? { author: p.author } : {}),
        ...(p.playableSubfaction !== undefined
          ? { playableSubfaction: p.playableSubfaction }
          : {}),
        ...(p.enemyGroupSets !== undefined ? { enemyGroupSets: p.enemyGroupSets } : {}),
        ...(p.briefing ? { briefing: { ...mission.briefing, ...p.briefing } } : {}),
        ...(p.time !== undefined ? { time: p.time } : {}),
        ...(p.arsenal !== undefined ? { arsenal: p.arsenal } : {}),
        ...(p.coreArsenalApplied !== undefined
          ? { coreArsenalApplied: p.coreArsenalApplied }
          : {}),
        ...(p.kitEdits !== undefined ? { kitEdits: p.kitEdits } : {}),
        ...(p.preGame !== undefined ? { preGame: p.preGame } : {}),
        ...(p.arty !== undefined ? { arty: p.arty } : {}),
        ...(p.aiArty !== undefined ? { aiArty: p.aiArty } : {}),
        ...(p.thumbnail !== undefined ? { thumbnail: p.thumbnail } : {}),
        ...(p.guids !== undefined ? { guids: p.guids } : {}),
        ...(p.guidsName !== undefined ? { guidsName: p.guidsName } : {}),
        ...(p.spawnCore ? { spawn: { ...mission.spawn, ...p.spawnCore } } : {}),
        groups,
      },
    };
  }

  return { mission };
}

export async function fetchBuildMe(): Promise<BuildMeResponse> {
  try {
    const res = await fetch("/api/build-room/me", { cache: "no-store" });
    if (!res.ok) return { configured: false, viewer: null };
    return (await res.json()) as BuildMeResponse;
  } catch {
    return { configured: false, viewer: null };
  }
}

export async function createBuildRoom(): Promise<{
  status: number;
  session?: BuildSession;
  error?: string;
}> {
  const res = await fetch("/api/build-room/create", {
    method: "POST",
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return { status: res.status, error: err.error || `HTTP ${res.status}` };
  }
  return { status: res.status, session: (await res.json()) as BuildSession };
}

export async function inspectBuildRoom(code: string): Promise<{
  status: number;
  data?: BuildRoomInfo;
  error?: string;
}> {
  const res = await fetch(`/api/build-room/${encodeURIComponent(code)}`, {
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      status: res.status,
      error: body.error || `HTTP ${res.status}`,
    };
  }
  return { status: res.status, data: body as BuildRoomInfo };
}

export async function joinBuildRoom(
  code: string,
  nickname?: string,
): Promise<{
  status: number;
  session?: BuildSession;
  error?: string;
}> {
  const res = await fetch(`/api/build-room/${encodeURIComponent(code)}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nickname ? { nickname } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return { status: res.status, error: err.error || `HTTP ${res.status}` };
  }
  return { status: res.status, session: (await res.json()) as BuildSession };
}

export async function moderateBuildRoom(
  code: string,
  action: "mute" | "unmute" | "kick" | "end",
  targetIdentity?: string,
): Promise<void> {
  const res = await fetch(
    `/api/build-room/${encodeURIComponent(code)}/moderate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetIdentity }),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
}
