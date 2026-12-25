"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Database, Plus, Search, Trash2, AlertCircle } from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatBytes, formatNumber } from "@/lib/utils";

interface DatabaseItem {
  name: string;
  sizeOnDisk: number;
  empty: boolean;
  collections: number;
  objects: number;
  dataSize: number;
  storageSize: number;
  indexSize: number;
  indexes: number;
  isSystem: boolean;
}

export default function DatabasesPage() {
  const { apiFetch, refreshTick, config } = useCluster();
  const [databases, setDatabases] = useState<DatabaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [dbName, setDbName] = useState("");
  const [initialCollection, setInitialCollection] = useState("items");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ databases: DatabaseItem[] }>("/api/databases")
      .then((res) => {
        setError(null);
        setDatabases(res.databases);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load databases."))
      .finally(() => setLoading(false));
  }, [apiFetch]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => load());
    return () => window.cancelAnimationFrame(id);
  }, [load, refreshTick]);

  const filtered = databases.filter((db) =>
    db.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch("/api/databases", {
        method: "POST",
        body: JSON.stringify({ dbName, initialCollection }),
      });
      setCreateOpen(false);
      setDbName("");
      setInitialCollection("items");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create database.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDrop() {
    if (!dropTarget) return;
    setDropping(true);
    try {
      await apiFetch(`/api/databases?dbName=${encodeURIComponent(dropTarget)}`, {
        method: "DELETE",
      });
      setDropTarget(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop database.");
    } finally {
      setDropping(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            Databases
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            Create databases, inspect storage metrics, and browse collections.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Create Database
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2">
        <Search className="h-4 w-4 text-[var(--ink-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter databases by name..."
          className="w-full bg-transparent text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
        />
      </div>

      {error && (
        <div className="flex gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-5 py-3 font-semibold">Database Name</th>
                <th className="px-5 py-3 font-semibold">Collections</th>
                <th className="px-5 py-3 font-semibold">Documents</th>
                <th className="px-5 py-3 font-semibold">Data Size</th>
                <th className="px-5 py-3 font-semibold">Index Size</th>
                <th className="px-5 py-3 font-semibold">Disk Size</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    Loading databases...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    No databases match your search.
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((db) => (
                  <tr key={db.name} className="hover:bg-[var(--bg-canvas)]">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/databases/${encodeURIComponent(db.name)}`}
                        className="inline-flex items-center gap-2 font-mono font-semibold text-[var(--accent)] hover:underline"
                      >
                        <Database className="h-3.5 w-3.5" />
                        {db.name}
                      </Link>
                      {db.isSystem && (
                        <span className="ml-2 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                          system
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono">{formatNumber(db.collections)}</td>
                    <td className="px-5 py-3.5 font-mono">{formatNumber(db.objects)}</td>
                    <td className="px-5 py-3.5 font-mono">{formatBytes(db.dataSize)}</td>
                    <td className="px-5 py-3.5 font-mono">
                      {formatBytes(db.indexSize)}{" "}
                      <span className="text-[var(--ink-muted)]">({db.indexes})</span>
                    </td>
                    <td className="px-5 py-3.5 font-mono">{formatBytes(db.sizeOnDisk)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/databases/${encodeURIComponent(db.name)}`}
                          className="rounded-md border border-[var(--border-color)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          Open
                        </Link>
                        {!db.isSystem && config?.destructiveAllowed !== false && (
                          <button
                            type="button"
                            onClick={() => setDropTarget(db.name)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)]/30 px-2 py-1 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                            title={`Drop ${db.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Database"
        subtitle="MongoDB creates a database when its first collection is created."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Database Name
            </label>
            <input
              type="text"
              required
              value={dbName}
              onChange={(e) => setDbName(e.target.value)}
              placeholder="my_app_db"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Initial Collection
            </label>
            <input
              type="text"
              required
              value={initialCollection}
              onChange={(e) => setInitialCollection(e.target.value)}
              placeholder="items"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Creating..." : "Create Database"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(dropTarget)}
        onClose={() => setDropTarget(null)}
        title={`Drop Database "${dropTarget ?? ""}"`}
        description="This permanently deletes all collections, indexes, and documents in this database. This action cannot be undone."
        confirmTarget={dropTarget ?? undefined}
        confirmLabel="Drop Database"
        busy={dropping}
        onConfirm={handleDrop}
      />
    </div>
  );
}
