import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import {
  getMcpApiKey,
  getSafeBaseUrl,
  isDestructiveAllowed,
  isMcpEnabled,
  isMcpReadOnly,
} from "@/lib/config";
import { MCP_TOOL_CATALOG } from "@/lib/mcp-server";

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;

  const origin = new URL(req.url).origin;
  const baseUrl = getSafeBaseUrl(origin);
  const readOnly = isMcpReadOnly();
  const destructiveAllowed = !readOnly && isDestructiveAllowed();

  const tools = MCP_TOOL_CATALOG.map((tool) => ({
    ...tool,
    enabled:
      tool.access === "read"
        ? true
        : tool.access === "write"
          ? !readOnly
          : destructiveAllowed,
  }));

  return NextResponse.json({
    enabled: isMcpEnabled(),
    configured: Boolean(getMcpApiKey()),
    readOnly,
    destructiveAllowed,
    transport: "Streamable HTTP (stateless)",
    endpointUrl: `${baseUrl}/api/mcp`,
    baseUrl,
    resources: [
      {
        uri: "mongopilot://cluster/overview",
        title: "Cluster Overview",
        description: "Live server status, ping latency, metrics, and sanitized endpoint metadata.",
      },
      {
        uri: "mongopilot://databases",
        title: "Databases",
        description: "All databases with collection counts and disk usage.",
      },
    ],
    tools,
  });
}
