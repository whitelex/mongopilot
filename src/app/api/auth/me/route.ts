import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { getConfigurationStatus } from "@/lib/config";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  const config = getConfigurationStatus();
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      config,
    });
  }
  return NextResponse.json({
    authenticated: true,
    user: { username: session.sub, role: session.role },
    config,
  });
}
