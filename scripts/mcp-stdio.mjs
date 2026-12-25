#!/usr/bin/env node
/**
 * Minimal stdio-to-Streamable-HTTP MCP bridge for MongoPilot.
 * Lets stdio-only MCP clients (e.g., Claude Desktop) connect to your remote
 * MongoPilot /api/mcp endpoint without putting MONGODB_URI on the client machine.
 *
 * Required env vars:
 *   MONGOPILOT_URL      Base URL or full /api/mcp URL (e.g., https://your-app.vercel.app)
 *   MONGOPILOT_API_KEY  Bearer token matching MCP_API_KEY on the MongoPilot server
 */
import readline from "node:readline";

const rawUrl = process.env.MONGOPILOT_URL?.trim();
const apiKey = process.env.MONGOPILOT_API_KEY?.trim();

if (!rawUrl || !apiKey) {
  console.error(
    "Missing required environment variables: MONGOPILOT_URL and MONGOPILOT_API_KEY"
  );
  process.exit(1);
}

const endpoint = rawUrl.endsWith("/api/mcp")
  ? rawUrl
  : `${rawUrl.replace(/\/+$/, "")}/api/mcp`;

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

async function forwardMessage(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let payload;
  try {
    payload = JSON.parse(trimmed);
  } catch {
    console.error("[mongopilot-mcp-stdio] Ignoring invalid JSON line");
    return;
  }

  const isNotification = payload.id === undefined || payload.id === null;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.status === 202 || res.status === 204) {
      return;
    }

    const contentType = res.headers.get("content-type") || "";
    const text = await res.text();

    if (!res.ok) {
      if (!isNotification) {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            error: {
              code: -32000,
              message: `Remote MCP HTTP ${res.status}: ${text.slice(0, 300)}`,
            },
          }) + "\n"
        );
      }
      return;
    }

    if (contentType.includes("text/event-stream")) {
      const lines = text.split(/\r?\n/);
      for (const sseLine of lines) {
        if (sseLine.startsWith("data:")) {
          const data = sseLine.slice(5).trim();
          if (data) {
            process.stdout.write(data + "\n");
          }
        }
      }
    } else if (text.trim()) {
      process.stdout.write(text.trim() + "\n");
    }
  } catch (err) {
    if (!isNotification) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: payload.id,
          error: {
            code: -32603,
            message: err instanceof Error ? err.message : "Network error reaching MongoPilot MCP endpoint",
          },
        }) + "\n"
      );
    }
  }
}

let queue = Promise.resolve();
rl.on("line", (line) => {
  queue = queue.then(() => forwardMessage(line));
});
rl.on("close", () => {
  queue.finally(() => process.exit(0));
});
