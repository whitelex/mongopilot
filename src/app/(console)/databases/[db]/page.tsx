"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ChevronRight, Layers, Plus, Trash2 } from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatBytes, formatNumber } from "@/lib/utils";

interface CollectionItem {
  name: string;
  type: string;
  count: number;
  size: number;
  storageSize: number;
  totalIndexSize: number;
  nindexes: number;
  avgObjSize: number;
}

export default function DatabaseDetailsPage({
  params,
}: {
  params: Promise<{ db: string }>;
}) {
  const { db } = use(params);
  const dbName = decodeURIComponent(db);
  const { apiFetch, refreshTick, config } = useCluster();

  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [colName, setColName] = useState("");
  const [mode, setMode] = useState<"standard" | "capped" | "timeseries">("standard");
  const [sizeBytes, setSizeBytes] = useState("1048576");
  const [maxDocs, setMaxDocs] = useState("");
  const [timeField, setTimeField] = useState("timestamp");
  const [metaField, setMetaField] = useState("metadata");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ collections: CollectionItem[] }>(
      `/api/databases/${encodeURIComponent(dbName)}/collections`
    )
      .then((res) => {
        setError(null);
        setCollections(res.collections);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load collections."))
      .finally(() => setLoading(false));
  }, [apiFetch, dbName]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => load());
    return () => window.cancelAnimationFrame(id);
  }, [load, refreshTick]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/databases/${encodeURIComponent(dbName)}/collections`, {
        method: "POST",
        body: JSON.stringify({
          name: colName,
          capped: mode === "capped",
          sizeBytes: mode === "capped" ? Number(sizeBytes) : undefined,
          maxDocs: mode === "capped" && maxDocs ? Number(maxDocs) : undefined,
          timeField: mode === "timeseries" ? timeField : undefined,
          metaField: mode === "timeseries" && metaField ? metaField : undefined,
        }),
      });
      setCreateOpen(false);
      setColName("");
      setMode("standard");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create collection.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDrop() {
    if (!dropTarget) return;
    setDropping(true);
    try {
      await apiFetch(
        `/api/databases/${encodeURIComponent(dbName)}/collections?name=${encodeURIComponent(dropTarget)}`,
        { method: "DELETE" }
      );
      setDropTarget(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop collection.");
    } finally {
      setDropping(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
        <Link href="/databases" className="hover:text-[var(--ink-primary)] hover:underline">
          Databases
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-mono font-semibold text-[var(--ink-primary)]">{dbName}</span>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-mono text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            {dbName}
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            {collections.length} collection(s) and view(s)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Create Collection
        </button>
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
                <th className="px-5 py-3 font-semibold">Collection</th>
                <th className="px-5 py-3 font-semibold">Type</th>
                <th className="px-5 py-3 font-semibold">Documents</th>
                <th className="px-5 py-3 font-semibold">Avg Doc Size</th>
                <th className="px-5 py-3 font-semibold">Storage Size</th>
                <th className="px-5 py-3 font-semibold">Indexes</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    Loading collections...
                  </td>
                </tr>
              )}
              {!loading && collections.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    No collections found in this database.
                  </td>
                </tr>
              )}
              {!loading &&
                collections.map((col) => (
                  <tr key={col.name} className="hover:bg-[var(--bg-canvas)]">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/databases/${encodeURIComponent(dbName)}/${encodeURIComponent(col.name)}`}
                        className="inline-flex items-center gap-2 font-mono font-semibold text-[var(--accent)] hover:underline"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        {col.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--ink-secondary)]">
                        {col.type}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono">{formatNumber(col.count)}</td>
                    <td className="px-5 py-3.5 font-mono">{formatBytes(col.avgObjSize)}</td>
                    <td className="px-5 py-3.5 font-mono">{formatBytes(col.storageSize)}</td>
                    <td className="px-5 py-3.5 font-mono">
                      {col.nindexes}{" "}
                      <span className="text-[var(--ink-muted)]">
                        ({formatBytes(col.totalIndexSize)})
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/databases/${encodeURIComponent(dbName)}/${encodeURIComponent(col.name)}`}
                          className="rounded-md border border-[var(--border-color)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          Explore
                        </Link>
                        {config?.destructiveAllowed !== false && (
                          <button
                            type="button"
                            onClick={() => setDropTarget(col.name)}
                            className="inline-flex items-center rounded-md border border-[var(--danger)]/30 px-2 py-1 text-[11px] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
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
        title={`Create Collection in "${dbName}"`}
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
              Collection Name
            </label>
            <input
              type="text"
              required
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="users"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Collection Type
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "standard" | "capped" | "timeseries")}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            >
              <option value="standard">Standard Collection</option>
              <option value="capped">Capped Collection</option>
              <option value="timeseries">Time Series Collection</option>
            </select>
          </div>
          {mode === "capped" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Max Size (bytes)
                </label>
                <input
                  type="number"
                  min={4096}
                  value={sizeBytes}
                  onChange={(e) => setSizeBytes(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Max Documents (optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxDocs}
                  onChange={(e) => setMaxDocs(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
                />
              </div>
            </div>
          )}
          {mode === "timeseries" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  timeField
                </label>
                <input
                  type="text"
                  required
                  value={timeField}
                  onChange={(e) => setTimeField(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  metaField (optional)
                </label>
                <input
                  type="text"
                  value={metaField}
                  onChange={(e) => setMetaField(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
                />
              </div>
            </div>
          )}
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
              {submitting ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(dropTarget)}
        onClose={() => setDropTarget(null)}
        title={`Drop Collection "${dropTarget ?? ""}"`}
        description="This permanently removes the collection and all of its documents and indexes."
        confirmTarget={dropTarget ?? undefined}
        confirmLabel="Drop Collection"
        busy={dropping}
        onConfirm={handleDrop}
      />
    </div>
  );
}
