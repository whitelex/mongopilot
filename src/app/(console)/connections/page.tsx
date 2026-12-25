"use client";

import { useEffect, useState } from "react";
import { Cable, CheckCircle2, Cloud, Lock, Server, ShieldAlert } from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { CopyButton } from "@/components/CopyButton";

interface ClusterStatus {
  cluster: {
    id: string;
    label: string;
    sanitizedUri: string;
    hosts: string[];
    tlsEnabled: boolean;
    authConfiguredInUri: boolean;
  };
  health: { ok: boolean; pingMs: number };
  server: { version: string; process: string; storageEngine: string; replicaSet: string | null };
}

export default function ConnectionsPage() {
  const { apiFetch, refreshTick, clusters } = useCluster();
  const [status, setStatus] = useState<ClusterStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<ClusterStatus>("/api/cluster/status")
      .then((res) => {
        if (!cancelled) {
          setError(null);
          setStatus(res);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Connection failed.");
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, refreshTick]);

  const multiClusterExample = JSON.stringify(
    [
      { id: "primary", label: "Primary Homelab", uriEnv: "MONGODB_URI" },
      { id: "staging", label: "Staging Replica", uriEnv: "MONGODB_URI_STAGING" },
    ],
    null,
    2
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
          Clusters &amp; Network
        </h1>
        <p className="text-xs text-[var(--ink-muted)]">
          Credentials stay strictly in server-side environment variables and are never sent to the browser.
        </p>
      </div>

      {/* Configured Clusters */}
      <div className="grid gap-4 md:grid-cols-2">
        {clusters.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-sm font-semibold text-[var(--ink-primary)]">{c.label}</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  c.configured
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn)]"
                }`}
              >
                {c.configured ? "Env Configured" : "Missing Env"}
              </span>
            </div>
            <div className="text-xs text-[var(--ink-muted)] space-y-1 font-mono">
              <div>id: {c.id}</div>
              <div>env: {c.uriEnv}</div>
              <div>defaultDb: {c.defaultDb}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Active Connection Diagnostics */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Cable className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Active Cluster Diagnostics
          </h2>
        </div>

        {error && (
          <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        {status && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-3">
              <span className="break-all font-mono text-xs text-[var(--ink-primary)]">
                {status.cluster.sanitizedUri}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                Ping {status.health.pingMs}ms
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-3 py-2.5">
                {status.cluster.tlsEnabled ? (
                  <CheckCircle2 className="h-4 w-4 text-[#00a35c]" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                )}
                <span>TLS {status.cluster.tlsEnabled ? "Enabled" : "Not Enabled"}</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-3 py-2.5">
                {status.cluster.authConfiguredInUri ? (
                  <CheckCircle2 className="h-4 w-4 text-[#00a35c]" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                )}
                <span>Auth Credentials {status.cluster.authConfiguredInUri ? "Set" : "Missing"}</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-3 py-2.5">
                <Lock className="h-4 w-4 text-[var(--accent)]" />
                <span>MongoDB {status.server.version}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Homelab Networking Guide */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Connecting Vercel to a Homelab MongoDB
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Vercel functions run on the public cloud and cannot reach private LAN addresses (such as
            <code> 192.168.x.x</code> or <code>localhost</code>) directly. Choose one of:
          </p>
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-[var(--ink-secondary)]">
            <li>
              <strong>Self-host via Docker Compose:</strong> Run MongoPilot inside your homelab LAN or Tailnet using the bundled <code>Dockerfile</code> and <code>docker-compose.yml</code>.
            </li>
            <li>
              <strong>Cloudflare Tunnel / TLS Reverse Proxy:</strong> Expose MongoDB strictly with <code>--auth</code>, TLS certificates, and strong credentials (never expose unauthenticated port 27017).
            </li>
            <li>
              <strong>Managed Endpoint:</strong> Connect any TLS-enabled cloud or VPS MongoDB URI directly in Vercel Environment Variables.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Multi-Cluster Env Config
            </h2>
            <CopyButton value={multiClusterExample} label="Copy JSON" />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Set <code>MONGODB_CLUSTERS</code> to reference separate Secret env var names without embedding passwords inside JSON:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-[#001e2b] p-3.5 font-mono text-xs text-[#e3fcf7]">
            {multiClusterExample}
          </pre>
        </div>
      </div>
    </div>
  );
}
