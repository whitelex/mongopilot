"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { CopyButton } from "@/components/CopyButton";

interface ToolMeta {
  name: string;
  category: string;
  access: "read" | "write" | "destructive";
  title: string;
  description: string;
  enabled: boolean;
  sampleArgs: Record<string, unknown>;
}

interface McpInfo {
  enabled: boolean;
  configured: boolean;
  readOnly: boolean;
  destructiveAllowed: boolean;
  transport: string;
  endpointUrl: string;
  baseUrl: string;
  resources: Array<{ uri: string; title: string; description: string }>;
  tools: ToolMeta[];
}

type ClientTab = "cursor" | "claude-desktop" | "claude-code" | "vscode" | "http" | "curl";

export default function McpPage() {
  const { apiFetch, refreshTick, clusterId } = useCluster();
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clientTab, setClientTab] = useState<ClientTab>("cursor");

  // Playground state
  const [selectedTool, setSelectedTool] = useState("cluster_status");
  const [argsText, setArgsText] = useState("{}");
  const [playOutput, setPlayOutput] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    apiFetch<McpInfo>("/api/mcp/info")
      .then((res) => setInfo(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load MCP info."));
  }, [apiFetch, refreshTick]);

  const endpointUrl = useMemo(() => {
    if (info?.endpointUrl) return info.endpointUrl;
    if (typeof window !== "undefined") return `${window.location.origin}/api/mcp`;
    return "https://your-app.vercel.app/api/mcp";
  }, [info]);

  const baseUrl = useMemo(() => {
    return info?.baseUrl || endpointUrl.replace(/\/api\/mcp$/, "");
  }, [info, endpointUrl]);

  const configSnippets: Record<ClientTab, { label: string; note: string; code: string }> = {
    cursor: {
      label: "Cursor / Windsurf",
      note: "Add to .cursor/mcp.json (or global MCP settings). Keep real keys out of Git.",
      code: JSON.stringify(
        {
          mcpServers: {
            mongopilot: {
              url: endpointUrl,
              headers: {
                Authorization: "Bearer <YOUR_MCP_API_KEY>",
              },
            },
          },
        },
        null,
        2
      ),
    },
    "claude-desktop": {
      label: "Claude Desktop (stdio bridge)",
      note: "Use the included zero-dependency bridge script to connect Claude Desktop over stdio.",
      code: JSON.stringify(
        {
          mcpServers: {
            mongopilot: {
              command: "node",
              args: ["/path/to/mongopilot/scripts/mcp-stdio.mjs"],
              env: {
                MONGOPILOT_URL: baseUrl,
                MONGOPILOT_API_KEY: "<YOUR_MCP_API_KEY>",
              },
            },
          },
        },
        null,
        2
      ),
    },
    "claude-code": {
      label: "Claude Code CLI",
      note: "Register the remote Streamable HTTP endpoint directly from your terminal.",
      code: `claude mcp add --transport http mongopilot ${endpointUrl} \\
  --header "Authorization: Bearer <YOUR_MCP_API_KEY>"`,
    },
    vscode: {
      label: "VS Code (.vscode/mcp.json)",
      note: "Prompts securely for your token instead of storing secrets in the workspace file.",
      code: JSON.stringify(
        {
          inputs: [
            {
              type: "promptString",
              id: "mongopilot-mcp-key",
              description: "MongoPilot MCP_API_KEY",
              password: true,
            },
          ],
          servers: {
            mongopilot: {
              type: "http",
              url: endpointUrl,
              headers: {
                Authorization: "Bearer ${input:mongopilot-mcp-key}",
              },
            },
          },
        },
        null,
        2
      ),
    },
    http: {
      label: "Generic HTTP MCP",
      note: "Works with any Streamable HTTP MCP client supporting Bearer authentication.",
      code: JSON.stringify(
        {
          transport: "streamable-http",
          url: endpointUrl,
          headers: {
            Authorization: "Bearer <YOUR_MCP_API_KEY>",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
        },
        null,
        2
      ),
    },
    curl: {
      label: "curl Smoke Test",
      note: "Verify your deployed MCP server lists tools using standard JSON-RPC 2.0.",
      code: `curl -sS -X POST "${endpointUrl}" \\
  -H "Authorization: Bearer <YOUR_MCP_API_KEY>" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`,
    },
  };

  async function runPlaygroundTool() {
    setPlaying(true);
    setPlayOutput(null);
    setPlayError(null);
    try {
      const parsedArgs = JSON.parse(argsText || "{}");
      const res = await fetch(`/api/mcp?cluster=${encodeURIComponent(clusterId)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: {
            name: selectedTool,
            arguments: parsedArgs,
          },
        }),
      });
      const text = await res.text();
      if (!res.ok) {
        setPlayError(`HTTP ${res.status}: ${text}`);
        return;
      }
      try {
        setPlayOutput(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setPlayOutput(text);
      }
    } catch (err) {
      setPlayError(err instanceof Error ? err.message : "Playground call failed.");
    } finally {
      setPlaying(false);
    }
  }

  const enabledTools = (info?.tools ?? []).filter((t) => t.enabled);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="h-5 w-5 text-[var(--accent)]" />
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
              MCP Connections
            </h1>
            {info && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  info.enabled && info.configured
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn)]"
                }`}
              >
                {info.enabled ? (info.configured ? "Ready" : "Set MCP_API_KEY") : "Disabled"}
              </span>
            )}
            {info && (
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                {info.readOnly ? "Read-Only Mode" : "Read-Write Mode"}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Native Model Context Protocol endpoint (Streamable HTTP) with Bearer token protection and audit logging.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2">
          <code className="max-w-[260px] truncate font-mono text-xs text-[var(--ink-primary)] sm:max-w-xs">
            {endpointUrl}
          </code>
          <CopyButton value={endpointUrl} label="Copy URL" />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Status Pills */}
      {info && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Endpoint Status",
              ok: info.enabled,
              value: info.enabled ? "Enabled (/api/mcp)" : "Disabled (MCP_ENABLED=false)",
            },
            {
              label: "Bearer API Key",
              ok: info.configured,
              value: info.configured ? "Configured (hidden)" : "Not set (16+ chars required)",
            },
            {
              label: "Active Tools",
              ok: true,
              value: `${enabledTools.length} of ${info.tools.length} tools exposed`,
            },
          ].map((s) => (
            <div
              key={s.label}
              className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3.5 text-xs"
            >
              <div>
                <div className="text-[11px] text-[var(--ink-muted)]">{s.label}</div>
                <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{s.value}</div>
              </div>
              {s.ok ? (
                <CheckCircle2 className="h-4 w-4 text-[#00a35c]" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-500" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Client Snippets */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Connect an AI Client
            </h2>
          </div>
          <CopyButton value={configSnippets[clientTab].code} label="Copy snippet" />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(configSnippets) as ClientTab[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setClientTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                clientTab === key
                  ? "bg-[var(--accent)] text-white"
                  : "border border-[var(--border-color)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {configSnippets[key].label}
            </button>
          ))}
        </div>

        <p className="text-xs text-[var(--ink-muted)]">{configSnippets[clientTab].note}</p>
        <pre className="overflow-x-auto rounded-lg bg-[#001e2b] p-4 font-mono text-xs leading-relaxed text-[#e3fcf7]">
          {configSnippets[clientTab].code}
        </pre>
      </div>

      {/* Interactive Playground */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Interactive MCP Playground
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Send a live JSON-RPC <code>tools/call</code> request using your authenticated admin session (never leaks <code>MCP_API_KEY</code>).
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[260px_1fr]">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
              Tool
            </label>
            <select
              value={selectedTool}
              onChange={(e) => {
                const name = e.target.value;
                setSelectedTool(name);
                const meta = info?.tools.find((t) => t.name === name);
                setArgsText(JSON.stringify(meta?.sampleArgs ?? {}, null, 2));
              }}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs outline-none"
            >
              {enabledTools.map((tool) => (
                <option key={tool.name} value={tool.name}>
                  {tool.name} ({tool.access})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={runPlaygroundTool}
              disabled={playing || !info?.enabled}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              {playing ? "Calling..." : "Invoke MCP Tool"}
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
              Arguments (JSON)
            </label>
            <textarea
              rows={5}
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3 font-mono text-xs text-[#e3fcf7] outline-none"
            />
          </div>
        </div>

        {playError && (
          <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 font-mono text-xs text-[var(--danger)]">
            {playError}
          </div>
        )}
        {playOutput && (
          <pre className="max-h-96 overflow-auto rounded-lg border border-[var(--border-color)] bg-[#001e2b] p-4 font-mono text-xs text-[#d9f5ea]">
            {playOutput}
          </pre>
        )}
      </div>

      {/* Tool Registry */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] px-5 py-3.5">
          <Wrench className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Registered MCP Tool Registry ({info?.tools.length ?? 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Tool Name</th>
                <th className="px-5 py-2.5 font-semibold">Category</th>
                <th className="px-5 py-2.5 font-semibold">Access</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
                <th className="px-5 py-2.5 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {(info?.tools ?? []).map((tool) => (
                <tr key={tool.name} className="hover:bg-[var(--bg-canvas)]">
                  <td className="px-5 py-3 font-mono font-semibold text-[var(--ink-primary)]">
                    {tool.name}
                  </td>
                  <td className="px-5 py-3 capitalize text-[var(--ink-muted)]">{tool.category}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        tool.access === "read"
                          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                          : tool.access === "write"
                            ? "bg-[var(--info-soft)] text-[var(--info)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      <ShieldCheck className="h-2.5 w-2.5" />
                      {tool.access}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`text-[11px] font-semibold ${
                        tool.enabled ? "text-[#00a35c]" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {tool.enabled ? "Exposed" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-[var(--ink-secondary)]">{tool.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
