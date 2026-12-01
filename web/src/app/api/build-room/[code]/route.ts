import { NextRequest, NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import {
  buildRoomName,
  getRoomService,
  isDevMockBuildRoom,
  isLiveKitConfigured,
  normalizeBuildRoomCode,
  parseParticipantMeta,
} from "@/lib/livekitServer";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const devMock = isDevMockBuildRoom();
  if (!isLiveKitConfigured() && !devMock) {
    return NextResponse.json(
      { error: "not_configured" },
      { status: 503 },
    );
  }

  const { code: rawCode } = await params;
  const code = normalizeBuildRoomCode(rawCode);
  if (!code) {
    return NextResponse.json(
      { error: "invalid_code" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const viewer = await getViewer();

  if (devMock) {
    return NextResponse.json(
      {
        exists: true,
        active: true,
        code,
        participantCount: 2,
        memberCount: 1,
        hostNames: ["Dev Admin"],
        guestAllowed: true,
        viewer,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const roomName = buildRoomName(code);
  const roomService = getRoomService();
  const rooms = await roomService.listRooms([roomName]);
  const room = rooms[0];
  if (!room) {
    return NextResponse.json(
      {
        exists: false,
        active: false,
        error: "not_found",
        viewer,
      },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const participants = await roomService
    .listParticipants(roomName)
    .catch(() => []);
  const participantCount = participants.length;
  const memberCount = participants.filter((p) =>
    p.identity.startsWith("discord:"),
  ).length;
  const hostNames = participants
    .filter((p) => parseParticipantMeta(p.metadata).role === "host")
    .map((p) => p.name || p.identity);

  return NextResponse.json(
    {
      exists: true,
      active: participantCount > 0,
      code,
      participantCount,
      memberCount,
      hostNames,
      guestAllowed: memberCount > 0,
      viewer,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
