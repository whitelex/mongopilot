"use client";

import { useState } from "react";
import { Plug, Terminal, Bot } from "lucide-react";
import { Modal } from "./Modal";
import { CopyButton } from "./CopyButton";
import { useCluster } from "./ClusterProvider";

export function ConnectModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { clusters, clusterId } = useCluster();
  const [tab, setTab] = useState<"uri" | "shell" | "mcp">("uri");

  const activeCluster = clusters.find((c) => c.id === clusterId) ?? clusters[0];
  const baseUrl =
    typeof window !== "undefined" ? window.location.origin : "https://your-app.vercel.app";
  const mcpUrl = `${baseUrl}/api/mcp`;

  const uriTemplate = `mongodb://<USERNAME>:<PASSWORD>@mongo.example.com:27017/${activeCluster?.defaultDb || "admin"}?authSource=admin&tls=true`;
  const nodeSnippet = `import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI; // ${uriTemplate}
const client = new MongoClient(uri);

await client.connect();
const db = client.db("${activeCluster?.defaultDb || "admin"}");
console.log(await db.command({ ping: 1 }));
await client.close();`;

  const mongoshSnippet = `mongosh "mongodb://mongo.example.com:27017/${activeCluster?.defaultDb || "admin"}?tls=true" \\
  --username <USERNAME> \\
  --authenticationDatabase admin`;

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        mongopilot: {
          url: mcpUrl,
          headers: {
            Authorization: "Bearer <YOUR_MCP_API_KEY>",
          },
        },
      },
    },
    null,
    2
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Connect to ${activeCluster?.label || "Cluster"}`}
      subtitle="Use placeholders below — MongoPilot never exposes stored credentials to the browser."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] p-1">
          {[
            { id: "uri" as const, label: "Drivers & URI", icon: Plug },
            { id: "shell" as const, label: "mongosh", icon: Terminal },
            { id: "mcp" as const, label: "MCP / AI Agents", icon: Bot },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === "uri" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Connection String Template
                </span>
                <CopyButton value={uriTemplate} />
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[var(--border-color)] bg-[#001e2b] p-3.5 text-xs text-[#e3fcf7]">
                {uriTemplate}
              </pre>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Node.js Driver (v6+/v8)
                </span>
                <CopyButton value={nodeSnippet} />
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[var(--border-color)] bg-[#001e2b] p-3.5 text-xs leading-relaxed text-[#d9f5ea]">
                {nodeSnippet}
              </pre>
            </div>
          </div>
        )}

        {tab === "shell" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Connect with MongoDB Shell
              </span>
              <CopyButton value={mongoshSnippet} />
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-color)] bg-[#001e2b] p-3.5 text-xs leading-relaxed text-[#d9f5ea]">
              {mongoshSnippet}
            </pre>
            <p className="text-xs text-[var(--ink-muted)]">
              Create least-privilege users in <strong>Database Users</strong> instead of connecting with your root admin credentials.
            </p>
          </div>
        )}

        {tab === "mcp" && (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Streamable HTTP MCP Config
                </span>
                <CopyButton value={mcpJson} />
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[var(--border-color)] bg-[#001e2b] p-3.5 text-xs leading-relaxed text-[#d9f5ea]">
                {mcpJson}
              </pre>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">
              Replace <code>&lt;YOUR_MCP_API_KEY&gt;</code> with your server&apos;s <code>MCP_API_KEY</code> env var. Visit the <strong>MCP Connections</strong> page for Cursor, Claude Desktop stdio bridge, and an interactive JSON-RPC playground.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
