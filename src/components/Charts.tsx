"use client";

import { formatBytes, formatNumber } from "@/lib/utils";

export function StorageBarChart({
  items,
}: {
  items: Array<{ name: string; sizeOnDisk: number; isSystem?: boolean }>;
}) {
  const max = Math.max(...items.map((i) => i.sizeOnDisk), 1);
  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
        No databases reported yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.slice(0, 7).map((item) => {
        const pct = Math.max(2, Math.round((item.sizeOnDisk / max) * 100));
        return (
          <div key={item.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-mono font-medium text-[var(--ink-primary)]">
                {item.name}
                {item.isSystem && (
                  <span className="ml-1.5 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-sans text-[10px] font-medium text-[var(--ink-muted)]">
                    system
                  </span>
                )}
              </span>
              <span className="ml-2 shrink-0 font-mono text-[var(--ink-muted)]">
                {formatBytes(item.sizeOnDisk)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background: item.isSystem
                    ? "linear-gradient(90deg, #5c6c75, #849ca3)"
                    : "linear-gradient(90deg, #00684a, #00ed64)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OpsMixChart({
  opcounters,
}: {
  opcounters: {
    insert: number;
    query: number;
    update: number;
    delete: number;
    getmore: number;
    command: number;
  } | null;
}) {
  if (!opcounters) {
    return (
      <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
        Grant <code>clusterMonitor</code> role to view live operation counters.
      </p>
    );
  }

  const rows = [
    { label: "Query", value: opcounters.query, color: "#00684a" },
    { label: "Insert", value: opcounters.insert, color: "#00a35c" },
    { label: "Update", value: opcounters.update, color: "#016bf8" },
    { label: "Delete", value: opcounters.delete, color: "#cf4a22" },
    { label: "GetMore", value: opcounters.getmore, color: "#6366f1" },
    { label: "Command", value: opcounters.command, color: "#5c6c75" },
  ];
  const total = Math.max(rows.reduce((sum, r) => sum + r.value, 0), 1);

  return (
    <div className="space-y-4">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        {rows.map((r) => {
          const pct = (r.value / total) * 100;
          if (pct <= 0.3) return null;
          return (
            <div
              key={r.label}
              title={`${r.label}: ${formatNumber(r.value)}`}
              style={{ width: `${pct}%`, backgroundColor: r.color }}
              className="h-full"
            />
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] px-3 py-2"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: r.color }}
              />
              <span>{r.label}</span>
            </div>
            <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
              {formatNumber(r.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
