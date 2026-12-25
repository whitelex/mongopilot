import { NextResponse } from "next/server";
import { getConfigurationStatus } from "@/lib/config";

export async function GET() {
  const cfg = getConfigurationStatus();
  return NextResponse.json({
    ok: true,
    service: "mongopilot",
    status: cfg.authConfigured && cfg.mongoConfigured ? "ready" : "setup_required",
    mcpEnabled: cfg.mcpEnabled,
    mcpReadOnly: cfg.mcpReadOnly,
  });
}
