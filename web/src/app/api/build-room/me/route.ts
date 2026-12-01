import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { isDevMockBuildRoom, isLiveKitConfigured } from "@/lib/livekitServer";

export async function GET() {
  const configured = isLiveKitConfigured() || isDevMockBuildRoom();
  const viewer = await getViewer();
  return NextResponse.json(
    { configured, viewer },
    { headers: { "Cache-Control": "no-store" } },
  );
}
