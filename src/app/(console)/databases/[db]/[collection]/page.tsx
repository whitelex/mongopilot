"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Code2,
  Edit3,
  FileJson,
  KeyRound,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { formatBytes, formatNumber } from "@/lib/utils";

type TabId = "documents" | "indexes" | "aggregation" | "schema";

interface DocResult {
  documents: Record<string, unknown>[];
  total: number;
  skip: number;
  limit: number;
  durationMs: number;
}

interface SchemaResult {
  sampleCount: number;
  storageStats: Record<string, unknown> | null;
  fields: Array<{
    name: string;
    presencePct: number;
    count: number;
    types: Array<{ type: string; pct: number }>;
    examples: string[];
  }>;
}

export default function CollectionExplorerPage({
  params,
}: {
  params: Promise<{ db: string; collection: string }>;
}) {
  const { db, collection } = use(params);
  const dbName = decodeURIComponent(db);
  const colName = decodeURIComponent(collection);
  const basePath = `/api/databases/${encodeURIComponent(dbName)}/collections/${encodeURIComponent(colName)}`;
  const { apiFetch, refreshTick, config } = useCluster();

  const [tab, setTab] = useState<TabId>("documents");
  const [error, setError] = useState<string | null>(null);

  // Documents tab state
  const [filterText, setFilterText] = useState("{}");
  const [sortText, setSortText] = useState("{}");
  const [skip, setSkip] = useState(0);
  const limit = 20;
  const [docs, setDocs] = useState<DocResult | null>(null);
  const [docsLoading, setDocsLoading] = useState(true);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<unknown>(null);
  const [docJson, setDocJson] = useState("{\n  \n}");
  const [docFormError, setDocFormError] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [deleteDocId, setDeleteDocId] = useState<unknown>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  // Indexes tab state
  const [indexes, setIndexes] = useState<Array<Record<string, unknown>>>([]);
  const [idxModalOpen, setIdxModalOpen] = useState(false);
  const [idxKeys, setIdxKeys] = useState('{\n  "createdAt": -1\n}');
  const [idxName, setIdxName] = useState("");
  const [idxUnique, setIdxUnique] = useState(false);
  const [idxSparse, setIdxSparse] = useState(false);
  const [idxTtl, setIdxTtl] = useState("");
  const [idxError, setIdxError] = useState<string | null>(null);

  // Aggregation tab state
  const [pipelineText, setPipelineText] = useState('[\n  { "$limit": 10 }\n]');
  const [aggResult, setAggResult] = useState<{
    documents: unknown[];
    returnedCount: number;
    truncated: boolean;
    durationMs: number;
  } | null>(null);
  const [aggLoading, setAggLoading] = useState(false);

  // Schema tab state
  const [schema, setSchema] = useState<SchemaResult | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);

  const loadDocuments = useCallback(
    (nextSkip = skip) => {
      setDocsLoading(true);
      setError(null);
      const q = new URLSearchParams({
        filter: filterText,
        sort: sortText,
        skip: String(nextSkip),
        limit: String(limit),
      });
      apiFetch<DocResult>(`${basePath}/documents?${q.toString()}`)
        .then((res) => {
          setDocs(res);
          setSkip(nextSkip);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Query failed."))
        .finally(() => setDocsLoading(false));
    },
    [apiFetch, basePath, filterText, sortText, skip]
  );

  const loadIndexes = useCallback(() => {
    setError(null);
    apiFetch<{ indexes: Array<Record<string, unknown>> }>(`${basePath}/indexes`)
      .then((res) => setIndexes(res.indexes))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load indexes."));
  }, [apiFetch, basePath]);

  const loadSchema = useCallback(() => {
    setSchemaLoading(true);
    setError(null);
    apiFetch<SchemaResult>(`${basePath}/stats`)
      .then((res) => setSchema(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to analyze schema."))
      .finally(() => setSchemaLoading(false));
  }, [apiFetch, basePath]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      if (tab === "documents") loadDocuments(0);
      if (tab === "indexes") loadIndexes();
      if (tab === "schema") loadSchema();
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, refreshTick]);

  async function handleSaveDocument(e: React.FormEvent) {
    e.preventDefault();
    setDocFormError(null);
    setSavingDoc(true);
    try {
      const parsed = JSON.parse(docJson);
      if (editingDocId !== null) {
        await apiFetch(`${basePath}/documents`, {
          method: "PATCH",
          body: JSON.stringify({ id: editingDocId, update: parsed, replace: true }),
        });
      } else {
        await apiFetch(`${basePath}/documents`, {
          method: "POST",
          body: JSON.stringify({ document: parsed }),
        });
      }
      setDocModalOpen(false);
      loadDocuments(skip);
    } catch (err) {
      setDocFormError(err instanceof Error ? err.message : "Invalid JSON document.");
    } finally {
      setSavingDoc(false);
    }
  }

  async function handleDeleteDoc() {
    if (deleteDocId === null) return;
    setDeletingDoc(true);
    try {
      await apiFetch(`${basePath}/documents`, {
        method: "DELETE",
        body: JSON.stringify({ id: deleteDocId }),
      });
      setDeleteDocId(null);
      loadDocuments(skip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingDoc(false);
    }
  }

  async function handleCreateIndex(e: React.FormEvent) {
    e.preventDefault();
    setIdxError(null);
    try {
      await apiFetch(`${basePath}/indexes`, {
        method: "POST",
        body: JSON.stringify({
          keys: JSON.parse(idxKeys),
          name: idxName || undefined,
          unique: idxUnique,
          sparse: idxSparse,
          expireAfterSeconds: idxTtl ? Number(idxTtl) : undefined,
        }),
      });
      setIdxModalOpen(false);
      setIdxName("");
      setIdxUnique(false);
      setIdxSparse(false);
      setIdxTtl("");
      loadIndexes();
    } catch (err) {
      setIdxError(err instanceof Error ? err.message : "Could not create index.");
    }
  }

  async function handleDropIndex(name: string) {
    try {
      await apiFetch(`${basePath}/indexes?name=${encodeURIComponent(name)}`, {
        method: "DELETE",
      });
      loadIndexes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop index.");
    }
  }

  async function handleRunAggregation() {
    setAggLoading(true);
    setError(null);
    try {
      const pipeline = JSON.parse(pipelineText);
      const res = await apiFetch<{
        documents: unknown[];
        returnedCount: number;
        truncated: boolean;
        durationMs: number;
      }>(`${basePath}/aggregate`, {
        method: "POST",
        body: JSON.stringify({ pipeline }),
      });
      setAggResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aggregation failed.");
    } finally {
      setAggLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
        <Link href="/databases" className="hover:text-[var(--ink-primary)] hover:underline">
          Databases
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link
          href={`/databases/${encodeURIComponent(dbName)}`}
          className="font-mono hover:text-[var(--ink-primary)] hover:underline"
        >
          {dbName}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-mono font-semibold text-[var(--ink-primary)]">{colName}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-mono text-xl font-bold text-[var(--ink-primary)]">
          {dbName}.{colName}
        </h1>
        {tab === "documents" && (
          <button
            type="button"
            onClick={() => {
              setEditingDocId(null);
              setDocJson('{\n  "name": "example",\n  "createdAt": { "$date": "2026-01-01T00:00:00Z" }\n}');
              setDocFormError(null);
              setDocModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Insert Document
          </button>
        )}
        {tab === "indexes" && (
          <button
            type="button"
            onClick={() => {
              setIdxError(null);
              setIdxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Index
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-color)]">
        {[
          { id: "documents" as TabId, label: "Find / Documents", icon: FileJson },
          { id: "indexes" as TabId, label: "Indexes", icon: KeyRound },
          { id: "aggregation" as TabId, label: "Aggregation", icon: Code2 },
          { id: "schema" as TabId, label: "Schema & Stats", icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* DOCUMENTS TAB */}
      {tab === "documents" && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadDocuments(0);
            }}
            className="grid gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 md:grid-cols-[1fr_240px_auto]"
          >
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Filter (EJSON)
              </label>
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder='{ "status": "active" }'
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Sort
              </label>
              <input
                type="text"
                value={sortText}
                onChange={(e) => setSortText(e.target.value)}
                placeholder='{ "_id": -1 }'
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="inline-flex h-[34px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] md:w-auto cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                Find
              </button>
            </div>
          </form>

          {docs && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>
                Showing{" "}
                <strong className="text-[var(--ink-primary)]">
                  {docs.total === 0 ? 0 : docs.skip + 1}–{Math.min(docs.skip + docs.documents.length, docs.total)}
                </strong>{" "}
                of <strong className="text-[var(--ink-primary)]">{formatNumber(docs.total)}</strong>{" "}
                document(s) · {docs.durationMs}ms
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={skip <= 0}
                  onClick={() => loadDocuments(Math.max(0, skip - limit))}
                  className="inline-flex items-center rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={skip + limit >= docs.total}
                  onClick={() => loadDocuments(skip + limit)}
                  className="inline-flex items-center rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {docsLoading && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
              Querying documents...
            </div>
          )}

          {!docsLoading && docs && docs.documents.length === 0 && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
              No documents match this filter.
            </div>
          )}

          {!docsLoading &&
            docs?.documents.map((doc, idx) => {
              const pretty = JSON.stringify(doc, null, 2);
              const idKey = JSON.stringify(doc._id ?? idx);
              return (
                <div
                  key={idKey}
                  className="group overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-2">
                    <span className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
                      _id: {JSON.stringify(doc._id)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <CopyButton value={pretty} label="Copy" />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDocId(doc._id);
                          setDocJson(pretty);
                          setDocFormError(null);
                          setDocModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      {config?.destructiveAllowed !== false && (
                        <button
                          type="button"
                          onClick={() => setDeleteDocId(doc._id)}
                          className="inline-flex items-center rounded-md border border-[var(--danger)]/30 bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
                    {pretty}
                  </pre>
                </div>
              );
            })}
        </div>
      )}

      {/* INDEXES TAB */}
      {tab === "indexes" && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-5 py-3 font-semibold">Name</th>
                <th className="px-5 py-3 font-semibold">Keys</th>
                <th className="px-5 py-3 font-semibold">Properties</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {indexes.map((idx) => {
                const name = String(idx.name ?? "");
                return (
                  <tr key={name}>
                    <td className="px-5 py-3 font-mono font-semibold text-[var(--ink-primary)]">
                      {name}
                    </td>
                    <td className="px-5 py-3 font-mono text-[var(--ink-secondary)]">
                      {JSON.stringify(idx.key)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {Boolean(idx.unique) && (
                          <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            UNIQUE
                          </span>
                        )}
                        {Boolean(idx.sparse) && (
                          <span className="rounded bg-[var(--info-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--info)]">
                            SPARSE
                          </span>
                        )}
                        {typeof idx.expireAfterSeconds === "number" && (
                          <span className="rounded bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                            TTL: {idx.expireAfterSeconds}s
                          </span>
                        )}
                        {!idx.unique && !idx.sparse && idx.expireAfterSeconds === undefined && (
                          <span className="text-[var(--ink-muted)]">Regular</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {name !== "_id_" && config?.destructiveAllowed !== false && (
                        <button
                          type="button"
                          onClick={() => handleDropIndex(name)}
                          className="rounded border border-[var(--danger)]/30 px-2.5 py-1 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                        >
                          Drop
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* AGGREGATION TAB */}
      {tab === "aggregation" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Pipeline Stages (JSON Array · read-only, <code>$out</code>/<code>$merge</code> blocked)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Sample 10", value: '[\n  { "$limit": 10 }\n]' },
                  {
                    label: "Group & Count",
                    value: '[\n  { "$group": { "_id": null, "count": { "$sum": 1 } } }\n]',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPipelineText(preset.value)}
                    className="rounded border border-[var(--border-color)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={8}
              value={pipelineText}
              onChange={(e) => setPipelineText(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3.5 font-mono text-xs text-[#e3fcf7] outline-none"
            />
            <button
              type="button"
              onClick={handleRunAggregation}
              disabled={aggLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              {aggLoading ? "Running..." : "Run Pipeline"}
            </button>
          </div>

          {aggResult && (
            <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs text-[var(--ink-muted)]">
                <span>
                  Returned <strong className="text-[var(--ink-primary)]">{aggResult.returnedCount}</strong>{" "}
                  result(s) in {aggResult.durationMs}ms
                  {aggResult.truncated ? " (showing first 200)" : ""}
                </span>
                <CopyButton value={JSON.stringify(aggResult.documents, null, 2)} label="Copy JSON" />
              </div>
              <pre className="max-h-[460px] overflow-auto p-4 font-mono text-xs leading-relaxed">
                {JSON.stringify(aggResult.documents, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SCHEMA TAB */}
      {tab === "schema" && (
        <div className="space-y-4">
          {schemaLoading && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
              Sampling documents &amp; computing $collStats...
            </div>
          )}
          {!schemaLoading && schema && (
            <>
              {schema.storageStats && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Documents", val: formatNumber(Number(schema.storageStats.count ?? 0)) },
                    { label: "Data Size", val: formatBytes(Number(schema.storageStats.size ?? 0)) },
                    { label: "Storage Size", val: formatBytes(Number(schema.storageStats.storageSize ?? 0)) },
                    { label: "Total Index Size", val: formatBytes(Number(schema.storageStats.totalIndexSize ?? 0)) },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4"
                    >
                      <div className="text-xs text-[var(--ink-muted)]">{s.label}</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[var(--ink-primary)]">
                        {s.val}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Inferred Schema ({schema.sampleCount} sampled doc(s))
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Top-level field presence and BSON types detected
                  </p>
                </div>
                {schema.fields.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">Collection is empty.</p>
                ) : (
                  <div className="space-y-3">
                    {schema.fields.map((field) => (
                      <div
                        key={field.name}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                            {field.name}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {field.types.map((t) => (
                              <span
                                key={t.type}
                                className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]"
                              >
                                {t.type} · {t.pct}%
                              </span>
                            ))}
                            <span className="ml-1 font-mono text-[10px] text-[var(--ink-muted)]">
                              {field.presencePct}% present
                            </span>
                          </div>
                        </div>
                        {field.examples.length > 0 && (
                          <div className="mt-2 truncate font-mono text-[11px] text-[var(--ink-muted)]">
                            e.g. {field.examples.join(" · ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Insert/Edit Document Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={editingDocId !== null ? "Edit Document (Replace)" : "Insert Document"}
        subtitle="Extended JSON syntax ($oid, $date, etc.) is supported."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveDocument} className="space-y-4">
          {docFormError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              {docFormError}
            </div>
          )}
          <textarea
            rows={14}
            value={docJson}
            onChange={(e) => setDocJson(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3.5 font-mono text-xs text-[#e3fcf7] outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDoc}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {savingDoc ? "Saving..." : editingDocId !== null ? "Save Changes" : "Insert Document"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Index Modal */}
      <Modal
        open={idxModalOpen}
        onClose={() => setIdxModalOpen(false)}
        title="Create Index"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateIndex} className="space-y-4">
          {idxError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              {idxError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Index Keys (JSON)
            </label>
            <textarea
              rows={4}
              value={idxKeys}
              onChange={(e) => setIdxKeys(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3 font-mono text-xs text-[#e3fcf7] outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Index Name (optional)
            </label>
            <input
              type="text"
              value={idxName}
              onChange={(e) => setIdxName(e.target.value)}
              placeholder="auto-generated"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={idxUnique}
                onChange={(e) => setIdxUnique(e.target.checked)}
              />
              Unique
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={idxSparse}
                onChange={(e) => setIdxSparse(e.target.checked)}
              />
              Sparse
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              TTL expireAfterSeconds (optional)
            </label>
            <input
              type="number"
              min={0}
              value={idxTtl}
              onChange={(e) => setIdxTtl(e.target.value)}
              placeholder="e.g. 86400"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIdxModalOpen(false)}
              className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Create Index
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteDocId !== null}
        onClose={() => setDeleteDocId(null)}
        title="Delete Document"
        description={`Delete document with _id ${JSON.stringify(deleteDocId)}?`}
        confirmLabel="Delete Document"
        busy={deletingDoc}
        onConfirm={handleDeleteDoc}
      />
    </div>
  );
}
