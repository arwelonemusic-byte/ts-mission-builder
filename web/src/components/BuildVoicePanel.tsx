"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ConnectionState,
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  TrackEvent,
  type LocalAudioTrack,
  type Participant,
  type RemoteAudioTrack,
  type RemoteParticipant,
} from "livekit-client";
import { useT } from "@/lib/i18n";
import {
  BUILD_SYNC_TOPIC,
  BuildChunkAssembler,
  encodeBuildPacketChunks,
  moderateBuildRoom,
  participantColor,
  type BuildSession,
  type BuildSyncPacket,
  type BuildSyncSender,
} from "@/lib/buildRoom";

const VOL_STORAGE_KEY = "ts-mission-builder-voice-vol-v1";
const PTT_STORAGE_PREFIX = "ts-mission-builder-voice-ptt-v1:";
const DEFAULT_PTT_KEY = "KeyV";
const PTT_RELEASE_TAIL_MS = 200;
const LOCAL_VAD_INTERVAL_MS = 40;
const LOCAL_VAD_START_RMS = 0.015;
const LOCAL_VAD_STOP_RMS = 0.008;
const LOCAL_VAD_HOLD_MS = 250;

interface PttSettings {
  enabled: boolean;
  keyCode: string;
  warningSeen: boolean;
}

interface ParsedMeta {
  role: "host" | "guest";
  avatarUrl: string | null;
  hardMuted: boolean;
}

interface ParticipantView {
  identity: string;
  name: string;
  isLocal: boolean;
  isHost: boolean;
  avatarUrl: string | null;
  isSpeaking: boolean;
  isMicMuted: boolean;
  hardMuted: boolean;
  isDeafened: boolean;
}

function parseMeta(raw: string | undefined): ParsedMeta {
  if (!raw) return { role: "guest", avatarUrl: null, hardMuted: false };
  try {
    const p = JSON.parse(raw) as Partial<ParsedMeta>;
    return {
      role: p.role === "host" ? "host" : "guest",
      avatarUrl: typeof p.avatarUrl === "string" ? p.avatarUrl : null,
      hardMuted: Boolean(p.hardMuted),
    };
  } catch {
    return { role: "guest", avatarUrl: null, hardMuted: false };
  }
}

function isMicMutedFor(p: Participant): boolean {
  const pub = p.getTrackPublication(Track.Source.Microphone);
  if (!pub) return true;
  return pub.isMuted;
}

function toView(
  p: Participant,
  isDeafened: boolean,
  speakingOverride?: boolean,
): ParticipantView {
  const meta = parseMeta(p.metadata);
  const canPublish = p.permissions?.canPublish ?? true;
  const hardMuted = meta.hardMuted || !canPublish;
  const isMicMuted = isMicMutedFor(p);
  const isSpeaking =
    hardMuted || isMicMuted || isDeafened
      ? false
      : (speakingOverride ?? p.isSpeaking);
  return {
    identity: p.identity,
    name: p.name || p.identity,
    isLocal: p.isLocal,
    isHost: meta.role === "host",
    avatarUrl: meta.avatarUrl,
    isSpeaking,
    isMicMuted,
    hardMuted,
    isDeafened,
  };
}

function publishDeafenState(
  room: Room,
  deafened: boolean,
  destinationIdentities?: string[],
) {
  const payload = new TextEncoder().encode(
    JSON.stringify({ type: "deafen", deafened }),
  );
  room.localParticipant
    .publishData(payload, {
      reliable: true,
      topic: "build-state",
      ...(destinationIdentities ? { destinationIdentities } : {}),
    })
    .catch(() => {});
}

function sliderProgressStyle(
  value: number,
  min: number,
  max: number,
): CSSProperties {
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
  return {
    "--ts-slider-pct": `${Math.max(0, Math.min(100, pct))}%`,
  } as CSSProperties;
}

function loadSavedVolumes(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(VOL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && v >= 0 && v <= 1) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function saveVolumes(vols: Record<string, number>) {
  try {
    localStorage.setItem(VOL_STORAGE_KEY, JSON.stringify(vols));
  } catch {
    // ignore storage quota errors
  }
}

function supportsSinkId(): boolean {
  if (typeof document === "undefined") return false;
  return "setSinkId" in HTMLMediaElement.prototype;
}

function pttStorageKey(identity: string): string {
  return `${PTT_STORAGE_PREFIX}${identity.startsWith("discord:") ? identity : "guest"}`;
}

function loadPttSettings(identity: string): PttSettings {
  const fallback: PttSettings = {
    enabled: false,
    keyCode: DEFAULT_PTT_KEY,
    warningSeen: false,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(pttStorageKey(identity));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PttSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      keyCode:
        typeof parsed.keyCode === "string" && parsed.keyCode.length > 0
          ? parsed.keyCode
          : DEFAULT_PTT_KEY,
      warningSeen: Boolean(parsed.warningSeen),
    };
  } catch {
    return fallback;
  }
}

function savePttSettings(identity: string, settings: PttSettings) {
  try {
    localStorage.setItem(pttStorageKey(identity), JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

function formatKeyCode(code: string): string {
  if (code.startsWith("Key") && code.length === 4) return code.slice(3);
  if (code.startsWith("Digit") && code.length === 6) return code.slice(5);
  if (code.startsWith("Numpad") && code.length > 6) return `Num ${code.slice(6)}`;
  switch (code) {
    case "Space":
      return "Space";
    case "CapsLock":
      return "Caps Lock";
    case "Backquote":
      return "~";
    case "ControlLeft":
      return "L-Ctrl";
    case "ControlRight":
      return "R-Ctrl";
    case "AltLeft":
      return "L-Alt";
    case "AltRight":
      return "R-Alt";
    case "ShiftLeft":
      return "L-Shift";
    case "ShiftRight":
      return "R-Shift";
    case "Tab":
      return "Tab";
    default:
      return code;
  }
}

function isNonTypingKeyCode(code: string): boolean {
  return (
    code === "CapsLock" ||
    code === "AltLeft" ||
    code === "AltRight" ||
    code === "ControlLeft" ||
    code === "ControlRight" ||
    code === "ShiftLeft" ||
    code === "ShiftRight" ||
    /^F([1-9]|1[0-2])$/.test(code)
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

function buildMockParticipants(
  session: BuildSession,
  initialMicMuted: boolean,
): ParticipantView[] {
  return [
    {
      identity: session.identity,
      name: session.isCreator ? "Dev Admin" : session.identity.replace(/^(discord:|guest:)/, ""),
      isLocal: true,
      isHost: session.isHost,
      avatarUrl: null,
      isSpeaking: false,
      isMicMuted: initialMicMuted,
      hardMuted: session.hardMuted,
      isDeafened: false,
    },
  ];
}

const MOCK_INPUT_DEVICES = [
  { deviceId: "mock-mic-1", groupId: "g1", kind: "audioinput", label: "Headset Mic (Mock)", toJSON: () => ({}) },
  { deviceId: "mock-mic-2", groupId: "g2", kind: "audioinput", label: "Desktop Mic (Mock)", toJSON: () => ({}) },
] as MediaDeviceInfo[];

const MOCK_OUTPUT_DEVICES = [
  { deviceId: "mock-spk-1", groupId: "g1", kind: "audiooutput", label: "Headphones (Mock)", toJSON: () => ({}) },
  { deviceId: "mock-spk-2", groupId: "g2", kind: "audiooutput", label: "Speakers (Mock)", toJSON: () => ({}) },
] as MediaDeviceInfo[];

export function BuildVoicePanel({
  session,
  onCopyLink,
  onLeave,
  onSenderReady,
  onReceivePacket,
  onRemoteParticipantLeft,
  onParticipantsRosterChange,
}: {
  session: BuildSession;
  onCopyLink: () => void;
  onLeave: (reasonMessage?: string) => void;
  onSenderReady: (sender: BuildSyncSender | null) => void;
  onReceivePacket: (
    packet: BuildSyncPacket,
    senderIdentity: string,
    senderName: string,
  ) => void;
  onRemoteParticipantLeft: (identity: string) => void;
  onParticipantsRosterChange: (
    roster: { identity: string; isHost: boolean }[],
  ) => void;
}) {
  const t = useT();
  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const audioElsRef = useRef<
    Map<string, { identity: string; track: RemoteAudioTrack; el: HTMLAudioElement }>
  >(new Map());
  const [pttSettings, setPttSettings] = useState<PttSettings>(() =>
    loadPttSettings(session.identity),
  );
  const intentionalLeaveRef = useRef(false);
  const selfMutedRef = useRef(pttSettings.enabled);
  const remoteDeafenedRef = useRef<Set<string>>(new Set());
  const syncLocalVadRef = useRef<(() => void) | null>(null);
  const syncRemoteAudioRef = useRef<(() => void) | null>(null);
  const onLeaveRef = useRef(onLeave);
  const onSenderReadyRef = useRef(onSenderReady);
  const onReceivePacketRef = useRef(onReceivePacket);
  const onRemoteParticipantLeftRef = useRef(onRemoteParticipantLeft);
  const onParticipantsRosterChangeRef = useRef(onParticipantsRosterChange);
  useEffect(() => {
    onLeaveRef.current = onLeave;
    onSenderReadyRef.current = onSenderReady;
    onReceivePacketRef.current = onReceivePacket;
    onRemoteParticipantLeftRef.current = onRemoteParticipantLeft;
    onParticipantsRosterChangeRef.current = onParticipantsRosterChange;
  }, [
    onLeave,
    onSenderReady,
    onReceivePacket,
    onRemoteParticipantLeft,
    onParticipantsRosterChange,
  ]);

  const isMock = Boolean(session.mock || session.url === "mock://local");

  const [connState, setConnState] = useState<ConnectionState>(() =>
    isMock ? ConnectionState.Connected : ConnectionState.Connecting,
  );
  const [participants, setParticipants] = useState<ParticipantView[]>(() =>
    isMock
      ? buildMockParticipants(session, session.hardMuted || pttSettings.enabled)
      : [],
  );
  const [canPlaybackAudio, setCanPlaybackAudio] = useState(true);
  const [micMuted, setMicMuted] = useState(
    session.hardMuted || pttSettings.enabled,
  );
  const [hardMuted, setHardMuted] = useState(session.hardMuted);
  const [deafened, setDeafened] = useState(false);
  const [micError, setMicError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pttWarningPending, setPttWarningPending] = useState(false);
  const [capturingPttKey, setCapturingPttKey] = useState(false);
  const [pttActive, setPttActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [busyIdentity, setBusyIdentity] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [volumes, setVolumes] = useState<Record<string, number>>(() =>
    loadSavedVolumes(),
  );
  const [localMuted, setLocalMuted] = useState<Record<string, boolean>>({});
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>(() =>
    isMock ? MOCK_INPUT_DEVICES : [],
  );
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>(() =>
    isMock ? MOCK_OUTPUT_DEVICES : [],
  );
  const [selectedInput, setSelectedInput] = useState("");
  const [selectedOutput, setSelectedOutput] = useState("");
  const sinkSupported = useMemo(() => supportsSinkId(), []);

  const deafenedRef = useRef(deafened);
  deafenedRef.current = deafened;
  const hardMutedRef = useRef(hardMuted);
  hardMutedRef.current = hardMuted;
  const pttSettingsRef = useRef(pttSettings);
  pttSettingsRef.current = pttSettings;
  const pttActiveRef = useRef(pttActive);
  pttActiveRef.current = pttActive;
  const pttReleaseTimerRef = useRef<number | null>(null);
  const volumesRef = useRef(volumes);
  volumesRef.current = volumes;
  const localMutedRef = useRef(localMuted);
  localMutedRef.current = localMuted;
  const selectedOutputRef = useRef(selectedOutput);
  selectedOutputRef.current = selectedOutput;

  const refreshDevices = useCallback(async () => {
    if (isMock) return;
    try {
      const inputs = await Room.getLocalDevices("audioinput", false);
      setInputDevices(inputs);
      if (sinkSupported) {
        const outputs = await Room.getLocalDevices("audiooutput", false);
        setOutputDevices(outputs);
      }
    } catch {
      // ignore device enumeration failures
    }
  }, [isMock, sinkSupported]);

  // Apply volume, local mute, deafen mute/unsubscribe, and sinkId whenever those change.
  useEffect(() => {
    syncRemoteAudioRef.current?.();
  }, [volumes, localMuted, deafened, selectedOutput, sinkSupported]);

  // Mock mode cross-tab sync bridge via BroadcastChannel (for local side-by-side testing).
  useEffect(() => {
    if (!isMock || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(`ts-build-room-mock:${session.code}`);
    const tabId = Math.random().toString(36).slice(2);
    const localName = session.isCreator
      ? "Dev Admin"
      : session.identity.startsWith("guest:")
        ? session.identity.slice(6) || "Guest"
        : "Collaborator";

    const peers = new Map<
      string,
      { identity: string; name: string; isHost: boolean }
    >();
    peers.set(session.identity, {
      identity: session.identity,
      name: localName,
      isHost: session.isHost,
    });

    const syncMockParticipants = () => {
      onParticipantsRosterChangeRef.current(
        Array.from(peers.values()).map((p) => ({
          identity: p.identity,
          isHost: p.isHost,
        })),
      );
      setParticipants((prev) => {
        const prevLocal = prev.find((x) => x.isLocal);
        const mapped = Array.from(peers.values()).map((p) => {
          const isLocal = p.identity === session.identity;
          if (isLocal && prevLocal) return prevLocal;
          return {
            identity: p.identity,
            name: p.name,
            isLocal,
            isHost: p.isHost,
            avatarUrl: null,
            isSpeaking: false,
            isMicMuted: isLocal ? session.hardMuted || pttSettingsRef.current.enabled : false,
            hardMuted: isLocal ? session.hardMuted : false,
            isDeafened: false,
          };
        });
        mapped.sort((a, b) => {
          if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
        return mapped;
      });
    };

    type MockBuildWireMsg =
      | {
          tabId: string;
          kind: "build-sync";
          packet: BuildSyncPacket;
          senderIdentity: string;
          senderName: string;
        }
      | {
          tabId: string;
          kind: "hello" | "hello-ack" | "bye";
          senderIdentity: string;
          senderName: string;
          isHost: boolean;
        };

    const postBuildSync = (packet: BuildSyncPacket) => {
      const msg: MockBuildWireMsg = {
        tabId,
        kind: "build-sync",
        packet,
        senderIdentity: session.identity,
        senderName: localName,
      };
      channel.postMessage(msg);
    };

    const sender: BuildSyncSender = {
      sendPacket: (packet) => postBuildSync(packet),
      requestSync: () => postBuildSync({ type: "build-request" }),
    };

    channel.onmessage = (ev: MessageEvent<MockBuildWireMsg>) => {
      const msg = ev.data;
      if (!msg || msg.tabId === tabId) return;
      if (msg.kind === "hello" || msg.kind === "hello-ack") {
        peers.set(msg.senderIdentity, {
          identity: msg.senderIdentity,
          name: msg.senderName,
          isHost: msg.isHost,
        });
        syncMockParticipants();
        if (msg.kind === "hello") {
          channel.postMessage({
            tabId,
            kind: "hello-ack",
            senderIdentity: session.identity,
            senderName: localName,
            isHost: session.isHost,
          } satisfies MockBuildWireMsg);
        }
        return;
      }
      if (msg.kind === "bye") {
        peers.delete(msg.senderIdentity);
        syncMockParticipants();
        onRemoteParticipantLeftRef.current(msg.senderIdentity);
        return;
      }
      if (msg.kind === "build-sync" && msg.packet) {
        onReceivePacketRef.current(
          msg.packet,
          msg.senderIdentity ?? "mock",
          msg.senderName ?? "Mock",
        );
      }
    };

    syncMockParticipants();
    onSenderReadyRef.current(sender);
    channel.postMessage({
      tabId,
      kind: "hello",
      senderIdentity: session.identity,
      senderName: localName,
      isHost: session.isHost,
    } satisfies MockBuildWireMsg);
    if (!session.isCreator) {
      sender.requestSync();
    }

    const onBeforeUnload = () => {
      channel.postMessage({
        tabId,
        kind: "bye",
        senderIdentity: session.identity,
        senderName: localName,
        isHost: session.isHost,
      } satisfies MockBuildWireMsg);
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      onBeforeUnload();
      onSenderReadyRef.current(null);
      channel.close();
    };
  }, [isMock, session.code, session.identity, session.isHost, session.isCreator]);

  useEffect(() => {
    if (isMock) return;
    let cancelled = false;
    intentionalLeaveRef.current = false;
    const audioEls = audioElsRef.current;
    let guestAloneTimer: number | null = null;
    const clearGuestTimer = () => {
      if (guestAloneTimer !== null) {
        window.clearTimeout(guestAloneTimer);
        guestAloneTimer = null;
      }
    };

    const room = new Room({
      adaptiveStream: false,
      dynacast: false,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    roomRef.current = room;

    let localSpeaking = false;
    let localAnalyserActive = false;
    let observedAudioTrack: LocalAudioTrack | null = null;
    let observedMediaTrack: MediaStreamTrack | null = null;
    let audioCtx: AudioContext | null = null;
    let mediaSource: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let vadBuffer: Float32Array<ArrayBuffer> | null = null;
    let vadTimer: number | null = null;
    let lastVoiceAt = 0;
    let prevRosterKey: string | null = null;
    const assembler = new BuildChunkAssembler();

    const syncSnapshot = () => {
      if (cancelled) return;
      const localSpeakingOverride =
        localAnalyserActive && audioCtx?.state === "running"
          ? localSpeaking
          : undefined;
      const list: ParticipantView[] = [
        toView(
          room.localParticipant,
          deafenedRef.current,
          localSpeakingOverride,
        ),
        ...Array.from(room.remoteParticipants.values()).map((p) =>
          toView(p, remoteDeafenedRef.current.has(p.identity)),
        ),
      ];
      list.sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      setParticipants(list);
      const localView = list.find((p) => p.isLocal);
      if (localView) {
        setHardMuted(localView.hardMuted);
        setMicMuted(localView.isMicMuted || localView.hardMuted);
      }

      const roster = list.map((p) => ({
        identity: p.identity,
        isHost: p.isHost,
      }));
      const rosterKey = roster
        .map((r) => `${r.identity}:${r.isHost ? 1 : 0}`)
        .sort()
        .join(",");
      if (rosterKey !== prevRosterKey) {
        prevRosterKey = rosterKey;
        onParticipantsRosterChangeRef.current(roster);
      }

      // Guests can stay in voice only while at least one Discord member is present (60s grace window).
      if (
        session.identity.startsWith("guest:") &&
        room.state === ConnectionState.Connected
      ) {
        const discordMembers = Array.from(room.remoteParticipants.values()).filter(
          (p) => p.identity.startsWith("discord:"),
        ).length;
        if (discordMembers === 0) {
          if (guestAloneTimer === null) {
            guestAloneTimer = window.setTimeout(() => {
              guestAloneTimer = null;
              if (cancelled || intentionalLeaveRef.current) return;
              intentionalLeaveRef.current = true;
              room.disconnect(true).catch(() => {});
              onLeaveRef.current(t("All community members left the build room."));
            }, 60_000);
          }
        } else {
          clearGuestTimer();
        }
      } else {
        clearGuestTimer();
      }
    };

    const attachAudio = (
      track: RemoteAudioTrack,
      participant: RemoteParticipant,
    ) => {
      if (
        deafenedRef.current ||
        Boolean(localMutedRef.current[participant.identity])
      ) {
        return;
      }
      const key = `${participant.identity}:${track.sid}`;
      if (audioElsRef.current.has(key)) return;
      const el = track.attach() as HTMLAudioElement;
      el.autoplay = true;
      const vol = volumesRef.current[participant.identity] ?? 1;
      el.volume = vol;
      el.muted = vol === 0;
      if (
        selectedOutputRef.current &&
        typeof (el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId === "function"
      ) {
        (el as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
          .setSinkId(selectedOutputRef.current)
          .catch(() => {});
      }
      audioContainerRef.current?.appendChild(el);
      audioElsRef.current.set(key, {
        identity: participant.identity,
        track,
        el,
      });
    };

    const detachAllForTrack = (
      trackSid: string | undefined,
      identity: string,
    ) => {
      if (!trackSid) return;
      const key = `${identity}:${trackSid}`;
      const entry = audioElsRef.current.get(key);
      if (entry) {
        entry.track.detach(entry.el);
        entry.el.remove();
        audioElsRef.current.delete(key);
      }
    };

    const syncRemoteAudio = () => {
      if (cancelled) return;
      for (const p of room.remoteParticipants.values()) {
        const shouldMute =
          deafenedRef.current || Boolean(localMutedRef.current[p.identity]);
        for (const pub of p.audioTrackPublications.values()) {
          if (pub.kind !== Track.Kind.Audio) continue;
          const sid = pub.trackSid ?? pub.track?.sid;
          if (shouldMute) {
            detachAllForTrack(sid, p.identity);
            if (pub.isDesired) {
              pub.setSubscribed(false);
            }
          } else {
            if (!pub.isDesired) {
              pub.setSubscribed(true);
            }
            if (pub.track) {
              attachAudio(pub.track as RemoteAudioTrack, p);
            }
          }
        }
      }
      for (const [k, entry] of audioElsRef.current.entries()) {
        const shouldMute =
          deafenedRef.current || Boolean(localMutedRef.current[entry.identity]);
        if (shouldMute) {
          entry.track.detach(entry.el);
          entry.el.remove();
          audioElsRef.current.delete(k);
          continue;
        }
        const vol = volumesRef.current[entry.identity] ?? 1;
        entry.el.volume = vol;
        entry.el.muted = vol === 0;
        if (
          sinkSupported &&
          selectedOutputRef.current &&
          typeof (
            entry.el as HTMLAudioElement & {
              setSinkId?: (id: string) => Promise<void>;
            }
          ).setSinkId === "function"
        ) {
          (
            entry.el as HTMLAudioElement & {
              setSinkId: (id: string) => Promise<void>;
            }
          )
            .setSinkId(selectedOutputRef.current)
            .catch(() => {});
        }
      }
    };
    syncRemoteAudioRef.current = syncRemoteAudio;

    const handleLocalTrackRestarted = () => {
      syncLocalVad();
    };

    const teardownLocalVad = (resetSpeaking = true) => {
      if (vadTimer !== null) {
        window.clearInterval(vadTimer);
        vadTimer = null;
      }
      if (observedAudioTrack) {
        observedAudioTrack.off(TrackEvent.Restarted, handleLocalTrackRestarted);
        observedAudioTrack = null;
      }
      observedMediaTrack = null;
      try {
        mediaSource?.disconnect();
      } catch {
        // ignore disconnect errors on teardown
      }
      try {
        analyser?.disconnect();
      } catch {
        // ignore
      }
      mediaSource = null;
      analyser = null;
      vadBuffer = null;
      localAnalyserActive = false;
      if (audioCtx) {
        const ctxToClose = audioCtx;
        audioCtx = null;
        ctxToClose.close().catch(() => {});
      }
      if (resetSpeaking && localSpeaking) {
        localSpeaking = false;
      }
    };

    const pollLocalVad = () => {
      if (cancelled || !analyser || !vadBuffer || !observedMediaTrack) return;
      if (audioCtx?.state === "suspended") {
        audioCtx.resume().catch(() => {});
        return;
      }
      const pub = room.localParticipant.getTrackPublication(
        Track.Source.Microphone,
      );
      if (
        !pub ||
        pub.isMuted ||
        observedMediaTrack.readyState !== "live" ||
        deafenedRef.current
      ) {
        if (localSpeaking) {
          localSpeaking = false;
          syncSnapshot();
        }
        return;
      }
      analyser.getFloatTimeDomainData(vadBuffer);
      let sumSq = 0;
      for (let i = 0; i < vadBuffer.length; i++) {
        const sample = vadBuffer[i];
        sumSq += sample * sample;
      }
      const rms = Math.sqrt(sumSq / vadBuffer.length);
      const now = performance.now();
      let nextSpeaking = localSpeaking;
      if (rms >= LOCAL_VAD_START_RMS) {
        lastVoiceAt = now;
        nextSpeaking = true;
      } else if (localSpeaking) {
        if (rms >= LOCAL_VAD_STOP_RMS) {
          lastVoiceAt = now;
        } else if (now - lastVoiceAt >= LOCAL_VAD_HOLD_MS) {
          nextSpeaking = false;
        }
      }
      if (nextSpeaking !== localSpeaking) {
        localSpeaking = nextSpeaking;
        syncSnapshot();
      }
    };

    function syncLocalVad() {
      if (cancelled) return;
      const pub = room.localParticipant.getTrackPublication(
        Track.Source.Microphone,
      );
      const track = pub?.audioTrack as LocalAudioTrack | undefined;
      const mst = track?.mediaStreamTrack;
      if (
        !pub ||
        pub.isMuted ||
        !track ||
        !mst ||
        mst.readyState !== "live" ||
        deafenedRef.current
      ) {
        const wasSpeaking = localSpeaking;
        teardownLocalVad(true);
        if (wasSpeaking) syncSnapshot();
        return;
      }
      if (
        observedAudioTrack === track &&
        observedMediaTrack === mst &&
        analyser &&
        audioCtx
      ) {
        if (audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        return;
      }
      teardownLocalVad(true);
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(new MediaStream([mst]));
        const node = ctx.createAnalyser();
        node.fftSize = 512;
        source.connect(node);
        const buf = new Float32Array(node.fftSize);
        audioCtx = ctx;
        mediaSource = source;
        analyser = node;
        vadBuffer = buf;
        observedAudioTrack = track;
        observedMediaTrack = mst;
        localAnalyserActive = true;
        track.on(TrackEvent.Restarted, handleLocalTrackRestarted);
        vadTimer = window.setInterval(pollLocalVad, LOCAL_VAD_INTERVAL_MS);
      } catch {
        teardownLocalVad(true);
      }
    }
    syncLocalVadRef.current = syncLocalVad;

    const handleLocalAudioChange = () => {
      syncLocalVad();
      syncSnapshot();
    };

    room
      .on(RoomEvent.ConnectionStateChanged, (state) => {
        if (!cancelled) setConnState(state);
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (!cancelled) {
          setCanPlaybackAudio(room.canPlaybackAudio);
          syncLocalVad();
        }
      })
      .on(RoomEvent.ParticipantConnected, (p) => {
        if (deafenedRef.current) {
          publishDeafenState(room, true, [p.identity]);
        }
        syncSnapshot();
      })
      .on(RoomEvent.ParticipantDisconnected, (p) => {
        remoteDeafenedRef.current.delete(p.identity);
        onRemoteParticipantLeftRef.current(p.identity);
        for (const [k, entry] of audioElsRef.current.entries()) {
          if (entry.identity === p.identity) {
            entry.track.detach(entry.el);
            entry.el.remove();
            audioElsRef.current.delete(k);
          }
        }
        syncSnapshot();
      })
      .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (topic === "build-state" && participant) {
          try {
            const msg = JSON.parse(new TextDecoder().decode(payload)) as {
              type?: unknown;
              deafened?: unknown;
            };
            if (msg.type === "deafen" && typeof msg.deafened === "boolean") {
              if (msg.deafened) remoteDeafenedRef.current.add(participant.identity);
              else remoteDeafenedRef.current.delete(participant.identity);
              syncSnapshot();
            }
          } catch {
            // ignore malformed data packets
          }
          return;
        }
        if (topic === BUILD_SYNC_TOPIC && participant) {
          try {
            const raw = new TextDecoder().decode(payload);
            const packet = assembler.accept(raw, participant.identity);
            if (packet) {
              onReceivePacketRef.current(
                packet,
                participant.identity,
                participant.name || participant.identity,
              );
            }
          } catch {
            // ignore malformed build-sync packets
          }
        }
      })
      .on(RoomEvent.TrackPublished, (pub, participant) => {
        if (
          pub.kind === Track.Kind.Audio &&
          (deafenedRef.current ||
            Boolean(localMutedRef.current[participant.identity]))
        ) {
          if (pub.isDesired) pub.setSubscribed(false);
        }
      })
      .on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        if (track.kind === Track.Kind.Audio) {
          if (
            deafenedRef.current ||
            Boolean(localMutedRef.current[participant.identity])
          ) {
            detachAllForTrack(pub.trackSid ?? track.sid, participant.identity);
            if (pub.isDesired) pub.setSubscribed(false);
          } else {
            attachAudio(track as RemoteAudioTrack, participant);
          }
        }
        syncSnapshot();
      })
      .on(RoomEvent.Reconnected, () => {
        syncRemoteAudio();
        syncSnapshot();
      })
      .on(RoomEvent.TrackUnsubscribed, (track, pub, participant) => {
        if (track.kind === Track.Kind.Audio) {
          detachAllForTrack(pub.trackSid ?? track.sid, participant.identity);
        }
        syncSnapshot();
      })
      .on(RoomEvent.TrackMuted, handleLocalAudioChange)
      .on(RoomEvent.TrackUnmuted, handleLocalAudioChange)
      .on(RoomEvent.LocalTrackPublished, handleLocalAudioChange)
      .on(RoomEvent.LocalTrackUnpublished, handleLocalAudioChange)
      .on(RoomEvent.ActiveDeviceChanged, () => {
        syncLocalVad();
      })
      .on(RoomEvent.ActiveSpeakersChanged, syncSnapshot)
      .on(RoomEvent.ParticipantMetadataChanged, syncSnapshot)
      .on(RoomEvent.ParticipantPermissionsChanged, (prev, participant) => {
        if (participant.isLocal) {
          const prevCanPub = prev?.canPublish ?? true;
          const nextCanPub = participant.permissions?.canPublish ?? true;
          if (!nextCanPub) {
            room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
          } else if (
            !prevCanPub &&
            !selfMutedRef.current &&
            !deafenedRef.current &&
            !pttSettingsRef.current.enabled
          ) {
            room.localParticipant.setMicrophoneEnabled(true).catch(() => {});
          }
          syncLocalVad();
        }
        syncSnapshot();
      })
      .on(RoomEvent.Disconnected, (reason) => {
        if (cancelled || intentionalLeaveRef.current) return;
        let msg: string;
        if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
          msg = t("You were removed from this build room.");
        } else if (reason === DisconnectReason.ROOM_DELETED) {
          msg = t("Build room ended by host.");
        } else {
          msg = t("Disconnected from build voice.");
        }
        onLeaveRef.current(msg);
      });

    (async () => {
      try {
        await room.connect(session.url, session.token);
        if (cancelled) {
          await room.disconnect(true);
          return;
        }
        setConnState(room.state);
        setCanPlaybackAudio(room.canPlaybackAudio);

        const buildSender: BuildSyncSender = {
          sendPacket: (packet, reliable, destinationIdentities) => {
            const chunks = encodeBuildPacketChunks(packet);
            for (const chunk of chunks) {
              room.localParticipant
                .publishData(chunk, {
                  reliable,
                  topic: BUILD_SYNC_TOPIC,
                  ...(destinationIdentities ? { destinationIdentities } : {}),
                })
                .catch(() => {});
            }
          },
          requestSync: () => {
            const chunks = encodeBuildPacketChunks({ type: "build-request" });
            for (const chunk of chunks) {
              room.localParticipant
                .publishData(chunk, {
                  reliable: true,
                  topic: BUILD_SYNC_TOPIC,
                })
                .catch(() => {});
            }
          },
        };
        onSenderReadyRef.current(buildSender);
        if (!session.isCreator) {
          buildSender.requestSync();
        }

        await room.startAudio().catch(() => {});
        if (!cancelled) {
          setCanPlaybackAudio(room.canPlaybackAudio);
        }

        syncRemoteAudio();

        const localCanPublish =
          room.localParticipant.permissions?.canPublish !== false &&
          !session.hardMuted;
        if (localCanPublish) {
          try {
            await room.localParticipant.setMicrophoneEnabled(true);
            if (
              !cancelled &&
              pttSettingsRef.current.enabled &&
              !pttActiveRef.current
            ) {
              await room.localParticipant.setMicrophoneEnabled(false);
            }
            if (!cancelled) setMicError(false);
          } catch {
            if (!cancelled) setMicError(true);
          }
        }
        syncLocalVad();
        syncSnapshot();
        await refreshDevices();
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : t("Failed to connect to build voice.");
          onLeaveRef.current(msg);
        }
      }
    })();

    return () => {
      cancelled = true;
      clearGuestTimer();
      assembler.clear();
      syncRemoteAudioRef.current = null;
      syncLocalVadRef.current = null;
      teardownLocalVad(false);
      onSenderReadyRef.current(null);
      for (const entry of audioEls.values()) {
        entry.track.detach(entry.el);
        entry.el.remove();
      }
      audioEls.clear();
      room.removeAllListeners();
      room.disconnect(true).catch(() => {});
      if (roomRef.current === room) roomRef.current = null;
    };
    // Intentionally connect once per session token/url.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMock, session.url, session.token, session.hardMuted]);

  const startPtt = useCallback(() => {
    if (
      !pttSettingsRef.current.enabled ||
      hardMutedRef.current ||
      deafenedRef.current
    ) {
      return;
    }
    if (pttReleaseTimerRef.current !== null) {
      window.clearTimeout(pttReleaseTimerRef.current);
      pttReleaseTimerRef.current = null;
    }
    if (pttActiveRef.current) return;
    pttActiveRef.current = true;
    setPttActive(true);
    selfMutedRef.current = false;
    if (isMock) {
      setMicMuted(false);
      setParticipants((prev) =>
        prev.map((p) =>
          p.isLocal ? { ...p, isMicMuted: false, isSpeaking: true } : p,
        ),
      );
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    room.localParticipant
      .setMicrophoneEnabled(true)
      .then(() => {
        setMicMuted(false);
        setMicError(false);
        syncLocalVadRef.current?.();
      })
      .catch(() => {
        setMicError(true);
      });
  }, [isMock]);

  const stopPttImmediate = useCallback(() => {
    if (pttReleaseTimerRef.current !== null) {
      window.clearTimeout(pttReleaseTimerRef.current);
      pttReleaseTimerRef.current = null;
    }
    pttActiveRef.current = false;
    setPttActive(false);
    selfMutedRef.current = true;
    if (isMock) {
      setMicMuted(true);
      setParticipants((prev) =>
        prev.map((p) =>
          p.isLocal ? { ...p, isMicMuted: true, isSpeaking: false } : p,
        ),
      );
      return;
    }
    const room = roomRef.current;
    if (room) {
      room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    }
    setMicMuted(true);
    syncLocalVadRef.current?.();
  }, [isMock]);

  const schedulePttStop = useCallback(() => {
    if (!pttActiveRef.current) return;
    if (pttReleaseTimerRef.current !== null) {
      window.clearTimeout(pttReleaseTimerRef.current);
    }
    pttReleaseTimerRef.current = window.setTimeout(() => {
      pttReleaseTimerRef.current = null;
      stopPttImmediate();
    }, PTT_RELEASE_TAIL_MS);
  }, [stopPttImmediate]);

  useEffect(() => {
    if (!capturingPttKey) return;
    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setCapturingPttKey(false);
        return;
      }
      const next: PttSettings = {
        ...pttSettingsRef.current,
        keyCode: e.code,
      };
      pttSettingsRef.current = next;
      setPttSettings(next);
      savePttSettings(session.identity, next);
      setCapturingPttKey(false);
    };
    window.addEventListener("keydown", onCaptureKey, true);
    return () => window.removeEventListener("keydown", onCaptureKey, true);
  }, [capturingPttKey, session.identity]);

  useEffect(() => {
    if (!pttSettings.enabled || capturingPttKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== pttSettingsRef.current.keyCode || e.repeat) return;
      if (isEditableTarget(e.target) && !isNonTypingKeyCode(e.code)) return;
      if (e.code === "Space") e.preventDefault();
      startPtt();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== pttSettingsRef.current.keyCode) return;
      schedulePttStop();
    };
    const onBlur = () => {
      stopPttImmediate();
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopPttImmediate();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    pttSettings.enabled,
    capturingPttKey,
    startPtt,
    schedulePttStop,
    stopPttImmediate,
  ]);

  useEffect(() => {
    return () => {
      if (pttReleaseTimerRef.current !== null) {
        window.clearTimeout(pttReleaseTimerRef.current);
        pttReleaseTimerRef.current = null;
      }
    };
  }, []);

  async function enablePttMode() {
    const next: PttSettings = {
      ...pttSettingsRef.current,
      enabled: true,
      warningSeen: true,
    };
    pttSettingsRef.current = next;
    setPttSettings(next);
    savePttSettings(session.identity, next);
    setPttWarningPending(false);
    stopPttImmediate();
  }

  function handleSelectPttMode() {
    if (pttSettings.enabled) return;
    if (!pttSettings.warningSeen) {
      setPttWarningPending(true);
      return;
    }
    void enablePttMode();
  }

  async function handleSelectOpenMicMode() {
    setPttWarningPending(false);
    setCapturingPttKey(false);
    if (pttReleaseTimerRef.current !== null) {
      window.clearTimeout(pttReleaseTimerRef.current);
      pttReleaseTimerRef.current = null;
    }
    pttActiveRef.current = false;
    setPttActive(false);
    const next: PttSettings = {
      ...pttSettingsRef.current,
      enabled: false,
    };
    pttSettingsRef.current = next;
    setPttSettings(next);
    savePttSettings(session.identity, next);
    selfMutedRef.current = false;
    if (hardMutedRef.current || deafenedRef.current) return;
    if (isMock) {
      setMicMuted(false);
      setParticipants((prev) =>
        prev.map((p) => (p.isLocal ? { ...p, isMicMuted: false } : p)),
      );
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(true);
      setMicMuted(false);
      setMicError(false);
      syncLocalVadRef.current?.();
    } catch {
      setMicError(true);
    }
  }

  async function toggleMic() {
    if (hardMuted || pttSettingsRef.current.enabled) return;
    const nextMuted = !micMuted;
    selfMutedRef.current = nextMuted;
    if (isMock) {
      setMicMuted(nextMuted);
      const nextDeafened = deafened && !nextMuted ? false : deafened;
      if (nextDeafened !== deafened) setDeafened(nextDeafened);
      setParticipants((prev) =>
        prev.map((p) =>
          p.isLocal
            ? { ...p, isMicMuted: nextMuted, isDeafened: nextDeafened }
            : p,
        ),
      );
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    try {
      const clearingDeafen = deafened && !nextMuted;
      if (clearingDeafen) {
        deafenedRef.current = false;
        syncRemoteAudioRef.current?.();
        setDeafened(false);
        publishDeafenState(room, false);
      }
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setMicMuted(nextMuted);
      setMicError(false);
      if (clearingDeafen) {
        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isDeafened: false } : p)),
        );
      }
    } catch {
      setMicError(true);
    }
  }

  async function toggleDeafen() {
    const nextDeafened = !deafened;
    if (isMock) {
      setDeafened(nextDeafened);
      if (nextDeafened) {
        if (pttActiveRef.current) stopPttImmediate();
        if (!micMuted) setMicMuted(true);
        setParticipants((prev) =>
          prev.map((p) =>
            p.isLocal ? { ...p, isMicMuted: true, isDeafened: true, isSpeaking: false } : p,
          ),
        );
      } else {
        const nextMicMuted =
          selfMutedRef.current || hardMuted || pttSettingsRef.current.enabled;
        setMicMuted(nextMicMuted);
        setParticipants((prev) =>
          prev.map((p) =>
            p.isLocal
              ? { ...p, isMicMuted: nextMicMuted, isDeafened: false }
              : p,
          ),
        );
      }
      return;
    }
    const room = roomRef.current;
    if (!room) return;
    deafenedRef.current = nextDeafened;
    syncRemoteAudioRef.current?.();
    setDeafened(nextDeafened);
    publishDeafenState(room, nextDeafened);
    setParticipants((prev) =>
      prev.map((p) =>
        p.isLocal
          ? {
              ...p,
              isDeafened: nextDeafened,
              isSpeaking: nextDeafened ? false : p.isSpeaking,
            }
          : p,
      ),
    );
    if (nextDeafened) {
      if (pttActiveRef.current) stopPttImmediate();
      if (!micMuted) {
        await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
        setMicMuted(true);
      }
    } else {
      if (!selfMutedRef.current && !hardMuted && !pttSettingsRef.current.enabled) {
        await room.localParticipant.setMicrophoneEnabled(true).catch(() => {});
        setMicMuted(false);
      }
    }
    syncLocalVadRef.current?.();
  }

  async function handleEnableAudio() {
    const room = roomRef.current;
    if (!room) return;
    await room.startAudio().catch(() => {});
    setCanPlaybackAudio(room.canPlaybackAudio);
    syncLocalVadRef.current?.();
  }

  function handleCopy() {
    onCopyLink();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleLeave() {
    intentionalLeaveRef.current = true;
    roomRef.current?.disconnect(true).catch(() => {});
    onLeave();
  }

  async function handleEndRoom() {
    if (!session.isHost || ending) return;
    if (!confirm(t("End build room for everyone?"))) return;
    setEnding(true);
    intentionalLeaveRef.current = true;
    try {
      await moderateBuildRoom(session.code, "end");
    } catch {
      // ignore if already gone
    }
    roomRef.current?.disconnect(true).catch(() => {});
    onLeave();
  }

  async function handleModerate(
    action: "mute" | "unmute" | "kick",
    targetIdentity: string,
  ) {
    if (!session.isHost || busyIdentity) return;
    if (isMock) {
      if (action === "kick") {
        setParticipants((prev) =>
          prev.filter((p) => p.identity !== targetIdentity),
        );
      } else {
        const nextHardMuted = action === "mute";
        setParticipants((prev) =>
          prev.map((p) =>
            p.identity === targetIdentity
              ? {
                  ...p,
                  hardMuted: nextHardMuted,
                  isSpeaking: nextHardMuted ? false : p.isSpeaking,
                }
              : p,
          ),
        );
      }
      return;
    }
    setBusyIdentity(targetIdentity);
    try {
      await moderateBuildRoom(session.code, action, targetIdentity);
    } catch {
      // ignore
    } finally {
      setBusyIdentity(null);
    }
  }

  function handleVolumeChange(identity: string, value: number) {
    const clamped = Math.max(0, Math.min(1, value));
    setVolumes((prev) => {
      const next = { ...prev, [identity]: clamped };
      saveVolumes(next);
      return next;
    });
    if (clamped > 0 && localMuted[identity]) {
      setLocalMuted((prev) => ({ ...prev, [identity]: false }));
    }
  }

  function toggleLocalMute(identity: string) {
    const nextMuted = !localMuted[identity];
    setLocalMuted((prev) => ({ ...prev, [identity]: nextMuted }));
    if (!nextMuted && (volumes[identity] ?? 1) === 0) {
      setVolumes((prev) => {
        const next = { ...prev, [identity]: 1 };
        saveVolumes(next);
        return next;
      });
    }
  }

  async function handleDeviceChange(
    kind: "audioinput" | "audiooutput",
    deviceId: string,
  ) {
    if (kind === "audioinput") setSelectedInput(deviceId);
    else setSelectedOutput(deviceId);
    if (isMock) return;
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.switchActiveDevice(kind, deviceId);
    } catch {
      // ignore
    }
  }

  const statusColor =
    connState === ConnectionState.Connected
      ? "bg-[#4ade80]"
      : "bg-[#f4db50] animate-pulse";

  const panelBody = (
    <div className="flex flex-col h-full bg-[#202427] rounded-[12px] shadow-[0px_16px_32px_0px_rgba(0,0,0,0.45)] border border-[#2e3439] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#2e3439] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusColor}`} />
          <span className="font-slab text-[15px] leading-[20px] font-medium text-white truncate">
            {t("Build together")}
          </span>
          <span className="px-1.5 py-0.5 rounded-[4px] bg-[#14181a] text-[11px] font-mono text-white/60">
            {participants.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            title={t("Copy link")}
            className="h-[28px] px-2.5 rounded-[6px] bg-[#2e3439] hover:bg-[#3a4249] text-[11px] font-medium text-white/90 transition-colors"
          >
            {copied ? t("Copied") : t("Copy link")}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="md:hidden w-[28px] h-[28px] rounded-[6px] bg-[#2e3439] text-white/70 hover:text-white flex items-center justify-center text-[13px]"
            aria-label={t("Close")}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Audio playback / mic warnings */}
      {!canPlaybackAudio && (
        <div className="px-3 pt-2.5 shrink-0">
          <button
            type="button"
            onClick={handleEnableAudio}
            className="w-full h-[34px] rounded-[6px] bg-[#f4db50] text-[#202427] text-[12px] font-medium hover:bg-[#f9e278] transition-colors"
          >
            {t("Click to enable audio")}
          </button>
        </div>
      )}

      {micError && !hardMuted && (
        <div className="px-3 pt-2.5 shrink-0">
          <div className="rounded-[6px] bg-[#f4db50]/10 border border-[#f4db50]/30 px-2.5 py-1.5 text-[11px] leading-[15px] text-[#f4db50]">
            {t("Microphone unavailable — listening only")}
          </div>
        </div>
      )}

      {hardMuted && (
        <div className="px-3 pt-2.5 shrink-0">
          <div className="rounded-[6px] bg-[#f26f63]/10 border border-[#f26f63]/30 px-2.5 py-1.5 text-[11px] leading-[15px] text-[#f26f63]">
            {t("Muted by host")}
          </div>
        </div>
      )}

      {/* Participant list */}
      <div className="flex-1 min-h-0 overflow-y-auto ts-thin-scrollbar p-2 flex flex-col gap-1">
        {participants.map((p) => {
          const vol = volumes[p.identity] ?? 1;
          const isLocallyMuted = !p.isLocal && Boolean(localMuted[p.identity]);
          const displayVol = isLocallyMuted ? 0 : vol;
          const isExpanded = expandedUser === p.identity;
          const isBusy = busyIdentity === p.identity;
          const pColor = participantColor(p.identity);
          return (
            <div
              key={p.identity}
              className={`rounded-[8px] px-2.5 py-2 transition-colors ${
                p.isSpeaking
                  ? "bg-[#4ade80]/10 ring-1 ring-[#4ade80]/50"
                  : isExpanded
                    ? "bg-[#2e3439]/45"
                    : "hover:bg-[#2e3439]/50"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    !p.isLocal &&
                    setExpandedUser((cur) =>
                      cur === p.identity ? null : p.identity,
                    )
                  }
                  disabled={p.isLocal}
                  style={{
                    boxShadow: p.isSpeaking
                      ? `0 0 0 2px ${pColor}, 0 0 10px ${pColor}`
                      : `0 0 0 2px ${pColor}`,
                  }}
                  className={`relative w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold transition-shadow ${
                    p.isLocal ? "cursor-default" : "cursor-pointer"
                  }`}
                  title={!p.isLocal ? t("Volume") : undefined}
                >
                  {p.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.avatarUrl}
                      alt={p.name}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[#14181a] text-white/90 flex items-center justify-center">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    !p.isLocal &&
                    setExpandedUser((cur) =>
                      cur === p.identity ? null : p.identity,
                    )
                  }
                  disabled={p.isLocal}
                  className={`min-w-0 flex-1 text-left ${
                    p.isLocal ? "cursor-default" : "cursor-pointer"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] leading-[17px] text-white truncate">
                      {p.name}
                    </span>
                    {p.isLocal && (
                      <span className="text-[10px] text-white/40 shrink-0">
                        ({t("you")})
                      </span>
                    )}
                  </div>
                  {p.isHost && (
                    <div className="text-[10px] leading-[13px] text-[#f4db50]">
                      {t("Host")}
                    </div>
                  )}
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  {p.hardMuted ? (
                    <span
                      title={t("Muted by host")}
                      className="w-6 h-6 rounded-[4px] bg-[#f26f63]/15 text-[#f26f63] flex items-center justify-center"
                    >
                      <MicOffIcon className="w-3.5 h-3.5" />
                    </span>
                  ) : p.isMicMuted || p.isDeafened ? (
                    <span
                      title={t("Muted")}
                      className="w-6 h-6 rounded-[4px] text-white/40 flex items-center justify-center"
                    >
                      <MicOffIcon className="w-3.5 h-3.5" />
                    </span>
                  ) : p.isSpeaking ? (
                    <span
                      title={t("Speaking")}
                      className="w-6 h-6 rounded-[4px] bg-[#4ade80]/20 text-[#4ade80] flex items-center justify-center"
                    >
                      <VolumeHighIcon className="w-3.5 h-3.5" />
                    </span>
                  ) : null}
                  {p.isDeafened && (
                    <span
                      title={t("Deafened")}
                      className="w-6 h-6 rounded-[4px] text-white/40 flex items-center justify-center"
                    >
                      <HeadphonesOffIcon className="w-3.5 h-3.5" />
                    </span>
                  )}
                  {isLocallyMuted && (
                    <span
                      title={t("Muted for you")}
                      className="w-6 h-6 rounded-[4px] bg-[#f26f63]/15 text-[#f26f63] flex items-center justify-center"
                    >
                      <VolumeOffIcon className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </div>

              {!p.isLocal && isExpanded && (
                <div className="mt-2 pt-2 border-t border-[#2e3439]/70 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-white/50 shrink-0">
                      {t("Volume")}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(displayVol * 100)}
                      onChange={(e) =>
                        handleVolumeChange(
                          p.identity,
                          Number(e.target.value) / 100,
                        )
                      }
                      style={sliderProgressStyle(
                        Math.round(displayVol * 100),
                        0,
                        100,
                      )}
                      className="ts-slider flex-1 min-w-0"
                    />
                    <span className="text-[11px] font-mono text-white/60 w-8 text-right shrink-0">
                      {Math.round(displayVol * 100)}%
                    </span>
                  </div>

                  {session.isHost && !p.isHost ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleModerate(
                            p.hardMuted ? "unmute" : "mute",
                            p.identity,
                          )
                        }
                        title={
                          p.hardMuted
                            ? t("Allow participant to speak")
                            : t("Mute participant")
                        }
                        className={`flex-1 h-[28px] rounded-[6px] flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                          p.hardMuted
                            ? "bg-[#f26f63]/20 text-[#f26f63] hover:bg-[#f26f63]/30"
                            : "bg-[#2e3439] text-white/85 hover:bg-[#3a4249] hover:text-white"
                        }`}
                      >
                        <BanMicIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="leading-none translate-y-[1px]">
                          {p.hardMuted ? t("Unmute") : t("Mute")}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleModerate("kick", p.identity)}
                        title={t("Kick from room")}
                        className="flex-1 h-[28px] rounded-[6px] bg-[#f26f63]/15 text-[#f26f63] hover:bg-[#f26f63]/25 flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors disabled:opacity-40"
                      >
                        <KickIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="leading-none translate-y-[1px]">{t("Kick")}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleLocalMute(p.identity)}
                      title={
                        isLocallyMuted
                          ? t("Unmute for you")
                          : t("Mute for you")
                      }
                      className={`w-full h-[28px] rounded-[6px] flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors ${
                        isLocallyMuted
                          ? "bg-[#f26f63]/20 text-[#f26f63] hover:bg-[#f26f63]/30"
                          : "bg-[#2e3439] text-white/85 hover:bg-[#3a4249] hover:text-white"
                      }`}
                    >
                      <BanMicIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="leading-none translate-y-[1px]">
                        {isLocallyMuted ? t("Unmute") : t("Mute")}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Collapsible audio device settings */}
      {settingsOpen && (
        <div className="px-3 py-2.5 border-t border-[#2e3439] bg-[#14181a]/70 flex flex-col gap-2.5 shrink-0">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-white/50">
              {t("Input mode")}
            </label>
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[6px] bg-[#14181a] border border-[#2e3439]">
              <button
                type="button"
                onClick={() => void handleSelectOpenMicMode()}
                className={`h-[26px] rounded-[4px] text-[11px] font-medium transition-colors ${
                  !pttSettings.enabled && !pttWarningPending
                    ? "bg-[#2e3439] text-white"
                    : "text-white/55 hover:text-white/85"
                }`}
              >
                {t("Open mic")}
              </button>
              <button
                type="button"
                onClick={handleSelectPttMode}
                className={`h-[26px] rounded-[4px] text-[11px] font-medium transition-colors ${
                  pttSettings.enabled || pttWarningPending
                    ? "bg-[#f4db50] text-[#202427]"
                    : "text-white/55 hover:text-white/85"
                }`}
              >
                {t("Push-to-Talk")}
              </button>
            </div>
          </div>

          {pttWarningPending && (
            <div className="rounded-[6px] bg-[#f4db50]/10 border border-[#f4db50]/35 p-2 flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold text-[#f4db50]">
                {t("Browser tab focus required")}
              </div>
              <div className="text-[11px] leading-[15px] text-white/80">
                {t("Push-to-Talk only listens while this browser tab is active. Switching to another window or tab will stop the key from activating your mic.")}
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => void enablePttMode()}
                  className="flex-1 h-[26px] rounded-[5px] bg-[#f4db50] text-[#202427] hover:bg-[#f9e278] text-[11px] font-medium transition-colors"
                >
                  {t("Got it, enable")}
                </button>
                <button
                  type="button"
                  onClick={() => setPttWarningPending(false)}
                  className="h-[26px] px-2.5 rounded-[5px] bg-[#2e3439] text-white/80 hover:bg-[#3a4249] text-[11px] font-medium transition-colors"
                >
                  {t("Cancel")}
                </button>
              </div>
            </div>
          )}

          {pttSettings.enabled && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-white/50">
                {t("PTT key")}
              </span>
              <button
                type="button"
                onClick={() => setCapturingPttKey((cur) => !cur)}
                className={`h-[26px] px-2.5 rounded-[4px] border text-[11px] font-mono transition-colors ${
                  capturingPttKey
                    ? "bg-[#f4db50]/15 border-[#f4db50] text-[#f4db50] animate-pulse"
                    : "bg-[#14181a] border-[#2e3439] text-white hover:border-white/30"
                }`}
              >
                {capturingPttKey
                  ? t("Press a key…")
                  : formatKeyCode(pttSettings.keyCode)}
              </button>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-white/50">
              {t("Microphone")}
            </label>
            <select
              value={selectedInput}
              onChange={(e) => handleDeviceChange("audioinput", e.target.value)}
              className="h-[30px] rounded-[4px] bg-[#14181a] border border-[#2e3439] px-2 text-[12px] text-white focus:outline-none focus:border-[#f4db50]/60"
            >
              <option value="">{t("System default")}</option>
              {inputDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || d.deviceId.slice(0, 12)}
                </option>
              ))}
            </select>
          </div>
          {sinkSupported && outputDevices.length > 0 && (
            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-white/50">
                {t("Speakers")}
              </label>
              <select
                value={selectedOutput}
                onChange={(e) =>
                  handleDeviceChange("audiooutput", e.target.value)
                }
                className="h-[30px] rounded-[4px] bg-[#14181a] border border-[#2e3439] px-2 text-[12px] text-white focus:outline-none focus:border-[#f4db50]/60"
              >
                <option value="">{t("System default")}</option>
                {outputDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || d.deviceId.slice(0, 12)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Compact Ctrl-pointer hint */}
      <div className="hidden md:flex items-center gap-2 px-3 py-2 border-t border-[#2e3439] bg-[#14181a]/50 text-[11px] leading-[15px] text-white/60 shrink-0">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: participantColor(session.identity) }}
        />
        <span className="truncate">{t("Hold Ctrl on map to point")}</span>
      </div>

      {/* Footer controls */}
      <div className="p-3 border-t border-[#2e3439] flex flex-col gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {pttSettings.enabled ? (
            <button
              type="button"
              disabled={hardMuted || deafened}
              onPointerDown={(e) => {
                e.preventDefault();
                startPtt();
              }}
              onPointerUp={schedulePttStop}
              onPointerCancel={stopPttImmediate}
              onPointerLeave={() => {
                if (pttActiveRef.current) schedulePttStop();
              }}
              title={
                hardMuted
                  ? t("Muted by host")
                  : deafened
                    ? t("Deafened")
                    : t("Hold {key}").replace(
                        "{key}",
                        formatKeyCode(pttSettings.keyCode),
                      )
              }
              className={`flex-1 h-[36px] rounded-[6px] flex items-center justify-center gap-1.5 text-[12px] font-medium transition-colors select-none disabled:opacity-40 disabled:cursor-not-allowed ${
                pttActive
                  ? "bg-[#4ade80]/20 text-[#4ade80] ring-1 ring-[#4ade80]/50"
                  : "bg-[#2e3439] text-white/85 hover:bg-[#3a4249]"
              }`}
            >
              {pttActive ? (
                <MicOnIcon className="w-4 h-4 shrink-0" />
              ) : (
                <MicOffIcon className="w-4 h-4 shrink-0" />
              )}
              <span className="leading-none translate-y-[1px] truncate">
                {pttActive
                  ? t("Talking…")
                  : t("Hold {key}").replace(
                      "{key}",
                      formatKeyCode(pttSettings.keyCode),
                    )}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleMic}
              disabled={hardMuted}
              title={
                hardMuted
                  ? t("Muted by host")
                  : micMuted
                    ? t("Unmute")
                    : t("Mute")
              }
              className={`flex-1 h-[36px] rounded-[6px] flex items-center justify-center gap-1.5 text-[12px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                micMuted
                  ? "bg-[#f26f63]/20 text-[#f26f63] hover:bg-[#f26f63]/30"
                  : "bg-[#2e3439] text-white hover:bg-[#3a4249]"
              }`}
            >
              {micMuted ? (
                <MicOffIcon className="w-4 h-4 shrink-0" />
              ) : (
                <MicOnIcon className="w-4 h-4 shrink-0" />
              )}
              <span className="leading-none translate-y-[1px]">
                {micMuted ? t("Unmute") : t("Mute")}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleDeafen}
            title={deafened ? t("Undeafen") : t("Deafen")}
            className={`w-[36px] h-[36px] rounded-[6px] flex items-center justify-center transition-colors ${
              deafened
                ? "bg-[#f26f63]/20 text-[#f26f63] hover:bg-[#f26f63]/30"
                : "bg-[#2e3439] text-white/80 hover:bg-[#3a4249] hover:text-white"
            }`}
          >
            {deafened ? (
              <HeadphonesOffIcon className="w-4 h-4" />
            ) : (
              <HeadphonesIcon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !settingsOpen;
              setSettingsOpen(next);
              if (next) void refreshDevices();
            }}
            title={t("Audio devices")}
            className={`w-[36px] h-[36px] rounded-[6px] flex items-center justify-center transition-colors ${
              settingsOpen
                ? "bg-[#f4db50] text-[#202427]"
                : "bg-[#2e3439] text-white/80 hover:bg-[#3a4249] hover:text-white"
            }`}
          >
            <GearIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleLeave}
            className="flex-1 h-[34px] rounded-[6px] bg-[#2e3439] hover:bg-[#3a4249] text-white/80 hover:text-white text-[12px] font-medium transition-colors"
          >
            {t("Leave")}
          </button>
          {session.isHost && (
            <button
              type="button"
              onClick={handleEndRoom}
              disabled={ending}
              className="flex-1 h-[34px] rounded-[6px] bg-[#f26f63]/15 hover:bg-[#f26f63]/25 text-[#f26f63] text-[12px] font-medium transition-colors disabled:opacity-40"
            >
              {t("End")}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />
      {/* Mobile collapsed pill */}
      {!mobileOpen && (
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="md:hidden fixed top-[64px] right-2 z-[1650] h-[36px] px-3 rounded-[8px] bg-[#202427] border border-[#2e3439] shadow-[0px_8px_20px_rgba(0,0,0,0.45)] flex items-center gap-2 text-[12px] font-medium text-white"
        >
          <span className={`w-2 h-2 rounded-full ${statusColor}`} />
          <span>{t("Build together")}</span>
          <span className="font-mono text-white/60">{participants.length}</span>
        </button>
      )}

      {/* Desktop always-visible right panel; mobile expanded overlay */}
      <div
        className={`${
          mobileOpen ? "fixed top-[64px] right-2 w-[min(320px,calc(100vw-16px))] h-[65vh]" : "hidden"
        } md:block md:fixed md:top-[72px] md:right-4 md:bottom-4 md:w-[280px] md:h-auto z-[1650]`}
      >
        {panelBody}
      </div>
    </>
  );
}

function MicOnIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3.2 7.5a4.8 4.8 0 0 0 9.6 0M8 12.3v2.2M5.8 14.5h4.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function MicOffIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path d="M6 3.5a2 2 0 0 1 4 0v3.3M10.2 9.4a2.5 2.5 0 0 1-4.2-1.9V6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M3.2 7.5a4.8 4.8 0 0 0 7.7 3.8M12.8 7.5a4.8 4.8 0 0 1-.4 1.9M8 12.3v2.2M5.8 14.5h4.4M2.5 2.5l11 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function VolumeHighIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path d="M2.5 6.2h2.6l3.4-2.8v9.2L5.1 9.8H2.5V6.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M10.8 5.6a3.4 3.4 0 0 1 0 4.8M12.6 3.8a6 6 0 0 1 0 8.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function VolumeOffIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" />
      <line x1="22" x2="16" y1="9" y2="15" />
      <line x1="16" x2="22" y1="9" y2="15" />
    </svg>
  );
}

function BanMicIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.2 11.8 11.8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function KickIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path d="M6.5 3H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h3M10 11l3-3-3-3M13 8H6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HeadphonesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

function HeadphonesOffIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M21 14h-1.343" />
      <path d="M9.128 3.47A9 9 0 0 1 21 12v3.343" />
      <path d="m2 2 20 20" />
      <path d="M20.414 20.414A2 2 0 0 1 19 21h-1a2 2 0 0 1-2-2v-3" />
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 1.048-4.132" />
    </svg>
  );
}

function GearIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 2v1.3M8 12.7V14M2 8h1.3M12.7 8H14M3.8 3.8l.9.9M11.3 11.3l.9.9M12.2 3.8l-.9.9M4.7 11.3l-.9.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
