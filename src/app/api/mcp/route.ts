import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getSessionFromRequest, verifyMcpBearerToken } from "@/lib/auth";
import { getMcpApiKey, isMcpEnabled, isMcpReadOnly } from "@/lib/config";
import { createMongoPilotMcpServer } from "@/lib/mcp-server";

export const dynamic = "force-dynamic";

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
    const requestHost = forwardedHost || req.headers.get("host") || new URL(req.url).host;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

async function authorizeMcpRequest(req: Request): Promise<boolean> {
  if (verifyMcpBearerToken(req)) {
    return true;
  }

  // Allow authenticated same-origin admin UI sessions for the in-browser MCP playground
  // without exposing MCP_API_KEY to browser JavaScript.
  if (isSameOrigin(req)) {
    const session = await getSessionFromRequest(req);
    if (session) return true;
  }

  return false;
}

async function handleMcpRequest(req: Request): Promise<Response> {
  if (!isMcpEnabled()) {
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32000, message: "MCP server is disabled (MCP_ENABLED=false)." },
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const hasBearerOrHeader =
    Boolean(req.headers.get("authorization")) || Boolean(req.headers.get("x-mcp-api-key"));
  const authorized = await authorizeMcpRequest(req);

  if (!authorized) {
    if (hasBearerOrHeader && !getMcpApiKey()) {
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32001,
            message: "MCP_API_KEY is not configured on the server (minimum 16 characters).",
          },
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message: "Unauthorized. Supply Authorization: Bearer <MCP_API_KEY>.",
        },
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const url = new URL(req.url);
  const clusterId = url.searchParams.get("cluster") || req.headers.get("x-cluster-id");

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = createMongoPilotMcpServer({
    clusterId,
    readOnly: isMcpReadOnly(),
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } finally {
    // Allow response handling to finish cleanly without leaking handles.
  }
}

export async function POST(req: Request) {
  return handleMcpRequest(req);
}

export async function GET(req: Request) {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request) {
  return handleMcpRequest(req);
}
