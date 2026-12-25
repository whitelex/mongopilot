"use client";

import { useEffect, useState } from "react";
import { Bot, ScrollText, User } from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { formatRelativeTime } from "@/lib/utils";

interface AuditEntry {
  id: string;
  timestamp: string;
  actor: "ui" | "mcp";
  action: string;
  target: string;
  clusterId: string;
  status: "ok" | "error";
  summary: string;
  metadata?: Record<string, unknown>;
}

export default function AuditPage() {
  const { apiFetch, refreshTick } = useCluster();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [source, setSource] = useState<"memory" | "mongodb">("memory");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ entries: AuditEntry[]; source: "memory" | "mongodb" }>("/api/audit")
      .then((res) => {
        if (!cancelled) {
          setEntries(res.entries);
          setSource(res.source);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, refreshTick]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            Audit Log
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            Recent mutations from the web console and MCP agents. Passwords and secrets are always redacted.
          </p>
        </div>
        <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
          Storage: {source === "mongodb" ? "MongoDB (AUDIT_DB_NAME)" : "In-memory ring buffer"}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-5 py-3 font-semibold">Time</th>
                <th className="px-5 py-3 font-semibold">Actor</th>
                <th className="px-5 py-3 font-semibold">Action</th>
                <th className="px-5 py-3 font-semibold">Target</th>
                <th className="px-5 py-3 font-semibold">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    Loading audit events...
                  </td>
                </tr>
              )}
              {!loading && entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[var(--ink-muted)]">
                    <ScrollText className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    No mutation events recorded yet. Set <code>AUDIT_DB_NAME</code> to persist logs across restarts.
                  </td>
                </tr>
              )}
              {!loading &&
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="whitespace-nowrap px-5 py-3 text-[var(--ink-muted)]" title={entry.timestamp}>
                      {formatRelativeTime(entry.timestamp)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          entry.actor === "mcp"
                            ? "bg-[var(--info-soft)] text-[var(--info)]"
                            : "bg-[var(--accent-soft)] text-[var(--accent)]"
                        }`}
                      >
                        {entry.actor === "mcp" ? (
                          <Bot className="h-2.5 w-2.5" />
                        ) : (
                          <User className="h-2.5 w-2.5" />
                        )}
                        {entry.actor}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono font-semibold text-[var(--ink-primary)]">
                      {entry.action}
                    </td>
                    <td className="px-5 py-3 font-mono text-[var(--ink-secondary)]">
                      {entry.target}
                    </td>
                    <td className="px-5 py-3 text-[var(--ink-secondary)]">{entry.summary}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
