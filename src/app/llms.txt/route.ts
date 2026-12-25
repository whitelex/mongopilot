import { getSafeBaseUrl } from "@/lib/config";

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const baseUrl = getSafeBaseUrl(origin);

  const body = `# MongoPilot

> Self-hosted Atlas-style MongoDB control plane with a built-in Model Context Protocol (MCP) server for AI agents.

## Key Endpoints
- \`GET /api/health\`: Liveness and setup status (no credentials exposed).
- \`POST /api/mcp\`: Streamable HTTP MCP server endpoint (also handles \`GET\` and \`DELETE\`). Authenticate with \`Authorization: Bearer <MCP_API_KEY>\`.
- \`GET /login\`: Web admin console login.

## MCP Authentication
Set \`MCP_API_KEY\` on the server and pass:
\`\`\`
Authorization: Bearer <MCP_API_KEY>
\`\`\`
When \`MCP_READ_ONLY=true\`, only read tools are registered and exposed.

## MCP Endpoint URL
${baseUrl}/api/mcp

## Documentation
See the repository files for complete AI-agent and deployment instructions:
- \`AGENTS.md\`
- \`README.md\`
- \`docs/MCP_GUIDE.md\`
- \`docs/VERCEL_DEPLOY.md\`
- \`docs/HOMELAB_NETWORKING.md\`
- \`docs/ARCHITECTURE.md\`
`;

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
