"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Cable,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { OpsMixChart, StorageBarChart } from "@/components/Charts";
import { formatBytes, formatNumber, formatUptime } from "@/lib/utils";

interface OverviewData {
  cluster: {
    id: string;
    label: string;
    defaultDb: string;
    sanitizedUri: string;
    hosts: string[];
    tlsEnabled: boolean;
    authConfiguredInUri: boolean;
  };
  health: { ok: boolean; pingMs: number; checkedAt: string };
  server: {
    version: string;
    host: string;
    process: string;
    uptimeSeconds: number;
    storageEngine: string;
    replicaSet: string | null;
    isWritablePrimary: boolean;
  };
  metrics: {
    totalDatabases: number;
    totalCollections: number;
    totalSizeOnDisk: number;
    connections: { current: number; available: number; totalCreated: number; active: number } | null;
    memory: { residentMb: number; virtualMb: number } | null;
    opcounters: {
      insert: number;
      query: number;
      update: number;
      delete: number;
      getmore: number;
      command: number;
    } | null;
    network: { bytesIn: number; bytesOut: number; numRequests: number } | null;
  };
  databases: Array<{
    name: string;
    sizeOnDisk: number;
    empty: boolean;
    collections: number;
    isSystem: boolean;
  }>;
  warnings: string[];
}

export default function OverviewPage() {
  const { apiFetch, refreshTick, config, setConnectOpen } = useCluster();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<OverviewData>("/api/cluster/status")
      .then((res) => {
        if (!cancelled) {
          setError(null);
          setData(res);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load cluster status.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, refreshTick]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
              {data?.cluster.label || "Cluster Overview"}
            </h1>
            {data?.health.ok && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                <span className="h-2 w-2 rounded-full bg-[#00ed64]" />
                Healthy · {data.health.pingMs}ms
              </span>
            )}
            {data?.server.replicaSet && (
              <span className="rounded-full bg-[var(--info-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--info)]">
                RS: {data.server.replicaSet}
              </span>
            )}
          </div>
          <p className="font-mono text-xs text-[var(--ink-muted)]">
            {data
              ? `MongoDB ${data.server.version} · ${data.server.storageEngine} · Uptime ${formatUptime(data.server.uptimeSeconds)}`
              : loading
                ? "Connecting to cluster..."
                : "Cluster unavailable"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/databases"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Database className="h-3.5 w-3.5 text-[var(--accent)]" />
            Browse Collections
          </Link>
          <Link
            href="/users"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <Users className="h-3.5 w-3.5" />
            Manage Users
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <div className="font-semibold">Unable to reach MongoDB cluster</div>
            <p className="text-xs leading-relaxed opacity-90">{error}</p>
            <p className="text-xs opacity-80">
              Ensure <code>MONGODB_URI</code> is configured and reachable from this runtime. See{" "}
              <Link href="/connections" className="underline">
                Clusters &amp; Network
              </Link>{" "}
              for homelab tunneling guidance.
            </p>
          </div>
        </div>
      )}

      {data && data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-[var(--warn-soft)] px-4 py-3 text-xs text-[var(--warn)]">
          <strong className="font-semibold">Limited metrics:</strong> {data.warnings.join(" ")}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Databases",
            value: data ? formatNumber(data.metrics.totalDatabases) : "—",
            sub: data ? `${formatNumber(data.metrics.totalCollections)} collections` : "Waiting for cluster",
            icon: Database,
          },
          {
            label: "Storage on Disk",
            value: data ? formatBytes(data.metrics.totalSizeOnDisk) : "—",
            sub: data?.server.storageEngine || "WiredTiger",
            icon: HardDrive,
          },
          {
            label: "Connections",
            value: data?.metrics.connections
              ? formatNumber(data.metrics.connections.current)
              : "—",
            sub: data?.metrics.connections
              ? `${formatNumber(data.metrics.connections.active)} active · ${formatNumber(data.metrics.connections.available)} free`
              : "Requires clusterMonitor",
            icon: Activity,
          },
          {
            label: "Memory Resident",
            value: data?.metrics.memory
              ? `${formatNumber(data.metrics.memory.residentMb)} MB`
              : "—",
            sub: data?.metrics.memory
              ? `${formatNumber(data.metrics.memory.virtualMb)} MB virtual`
              : "Requires clusterMonitor",
            icon: Cpu,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--ink-muted)]">{kpi.label}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                {kpi.value}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)]">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Storage Distribution
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">Disk footprint by database</p>
            </div>
            <Link
              href="/databases"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              All databases <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <StorageBarChart items={data?.databases ?? []} />
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Operation Counters
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Cumulative operations since server start
            </p>
          </div>
          <OpsMixChart opcounters={data?.metrics.opcounters ?? null} />
        </div>
      </div>

      {/* Security & Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--ink-primary)]">
            Security Posture
          </h2>
          <div className="space-y-2.5 text-xs">
            {[
              {
                label: "TLS in Connection URI",
                ok: Boolean(data?.cluster.tlsEnabled),
                detail: data?.cluster.tlsEnabled ? "Enabled" : "Not detected in URI",
              },
              {
                label: "MongoDB Auth Credentials",
                ok: Boolean(data?.cluster.authConfiguredInUri),
                detail: data?.cluster.authConfiguredInUri ? "Configured" : "No credentials in URI",
              },
              {
                label: "MCP Endpoint Auth",
                ok: Boolean(config?.mcpConfigured),
                detail: config?.mcpEnabled
                  ? config?.mcpConfigured
                    ? config?.mcpReadOnly
                      ? "Bearer key · Read-only"
                      : "Bearer key · Read-write"
                    : "Missing MCP_API_KEY"
                  : "Disabled",
              },
              {
                label: "Destructive Guardrails",
                ok: true,
                detail: config?.destructiveAllowed
                  ? "Typed confirmation + MCP confirm:true"
                  : "Globally blocked",
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 font-medium text-[var(--ink-secondary)]">
                  {row.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#00a35c]" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  )}
                  <span>{row.label}</span>
                </div>
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  {row.detail}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-[var(--ink-primary)]">
            Quick Actions
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                title: "Create Database & Collection",
                desc: "Spin up a new database with an initial collection immediately.",
                href: "/databases",
                icon: Layers,
              },
              {
                title: "Add Database User",
                desc: "Issue least-privilege readWrite or custom roles with a generated password.",
                href: "/users",
                icon: Users,
              },
              {
                title: "Configure MCP Connections",
                desc: "Copy ready-to-use JSON configs for Cursor, Claude Desktop, and agents.",
                href: "/mcp",
                icon: Bot,
              },
              {
                title: "Inspect Roles & Network",
                desc: "Audit built-in roles, create custom privileges, and verify TLS.",
                href: "/roles",
                icon: ShieldCheck,
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.title}
                  href={action.href}
                  className="group flex items-start gap-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5 transition-colors hover:border-[var(--accent)]"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                      {action.title}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-muted)]">
                      {action.desc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-lg border border-dashed border-[var(--border-strong)] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
              <Cable className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="truncate font-mono text-[11px]">
                {data?.cluster.sanitizedUri || "Set MONGODB_URI in environment variables"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="ml-2 shrink-0 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Connect snippet
            </button>
          </div>
        </div>
      </div>

      {/* Databases Table */}
      {data && data.databases.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-color)] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Databases ({data.databases.length})
            </h2>
            <Link href="/databases" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              Open Explorer
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Name</th>
                  <th className="px-5 py-2.5 font-semibold">Collections</th>
                  <th className="px-5 py-2.5 font-semibold">Size on Disk</th>
                  <th className="px-5 py-2.5 font-semibold">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {data.databases.map((db) => (
                  <tr key={db.name} className="hover:bg-[var(--bg-canvas)]">
                    <td className="px-5 py-3 font-mono font-semibold text-[var(--accent)]">
                      <Link href={`/databases/${encodeURIComponent(db.name)}`} className="hover:underline">
                        {db.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 font-mono">{formatNumber(db.collections)}</td>
                    <td className="px-5 py-3 font-mono">{formatBytes(db.sizeOnDisk)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          db.isSystem
                            ? "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                            : "bg-[var(--accent-soft)] text-[var(--accent)]"
                        }`}
                      >
                        {db.isSystem ? "System" : "User DB"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
