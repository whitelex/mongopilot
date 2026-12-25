"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface RoleItem {
  role: string;
  db: string;
  isBuiltin: boolean;
  roles: Array<{ role: string; db: string }>;
  privilegesCount: number;
}

export default function RolesPage() {
  const { apiFetch, refreshTick, config } = useCluster();
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [showBuiltin, setShowBuiltin] = useState(true);
  const [dbName, setDbName] = useState("admin");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [roleDb, setRoleDb] = useState("admin");
  const [privilegesJson, setPrivilegesJson] = useState(
    JSON.stringify(
      [{ resource: { db: "my_app_db", collection: "" }, actions: ["find", "listCollections"] }],
      null,
      2
    )
  );
  const [inheritedJson, setInheritedJson] = useState("[]");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [dropTarget, setDropTarget] = useState<RoleItem | null>(null);
  const [dropping, setDropping] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ roles: RoleItem[] }>(
      `/api/roles?dbName=${encodeURIComponent(dbName)}&showBuiltin=${showBuiltin ? "true" : "false"}`
    )
      .then((res) => {
        setError(null);
        setRoles(res.roles);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load roles."))
      .finally(() => setLoading(false));
  }, [apiFetch, dbName, showBuiltin]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => load());
    return () => window.cancelAnimationFrame(id);
  }, [load, refreshTick]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch("/api/roles", {
        method: "POST",
        body: JSON.stringify({
          roleName: roleName.trim(),
          dbName: roleDb.trim(),
          privileges: JSON.parse(privilegesJson),
          inheritedRoles: JSON.parse(inheritedJson),
        }),
      });
      setCreateOpen(false);
      setRoleName("");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create role.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDrop() {
    if (!dropTarget) return;
    setDropping(true);
    try {
      await apiFetch(
        `/api/roles?roleName=${encodeURIComponent(dropTarget.role)}&dbName=${encodeURIComponent(dropTarget.db)}`,
        { method: "DELETE" }
      );
      setDropTarget(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop role.");
    } finally {
      setDropping(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            Roles &amp; Access
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            Inspect MongoDB built-in roles and define custom least-privilege roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Create Custom Role
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[var(--ink-secondary)]">Database:</span>
          <input
            type="text"
            value={dbName}
            onChange={(e) => setDbName(e.target.value)}
            className="w-36 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono outline-none"
          />
          <button
            type="button"
            onClick={load}
            className="rounded-md border border-[var(--border-color)] px-2.5 py-1 font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Load
          </button>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showBuiltin}
            onChange={(e) => setShowBuiltin(e.target.checked)}
          />
          Show built-in MongoDB roles
        </label>
      </div>

      {error && (
        <div className="flex gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            <tr>
              <th className="px-5 py-3 font-semibold">Role</th>
              <th className="px-5 py-3 font-semibold">Database</th>
              <th className="px-5 py-3 font-semibold">Type</th>
              <th className="px-5 py-3 font-semibold">Privileges</th>
              <th className="px-5 py-3 font-semibold">Inherited Roles</th>
              <th className="px-5 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)]">
            {loading && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                  Loading roles...
                </td>
              </tr>
            )}
            {!loading && roles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                  No roles found for this filter.
                </td>
              </tr>
            )}
            {!loading &&
              roles.map((r) => (
                <tr key={`${r.db}.${r.role}`} className="hover:bg-[var(--bg-canvas)]">
                  <td className="px-5 py-3 font-mono font-semibold text-[var(--ink-primary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                      {r.role}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-[var(--ink-secondary)]">{r.db}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        r.isBuiltin
                          ? "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                          : "bg-[var(--accent-soft)] text-[var(--accent)]"
                      }`}
                    >
                      {r.isBuiltin ? "Built-in" : "Custom"}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono">{r.privilegesCount}</td>
                  <td className="px-5 py-3 font-mono text-[11px] text-[var(--ink-muted)]">
                    {r.roles.length > 0 ? r.roles.map((c) => `${c.role}@${c.db}`).join(", ") : "—"}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {!r.isBuiltin && config?.destructiveAllowed !== false && (
                      <button
                        type="button"
                        onClick={() => setDropTarget(r)}
                        className="inline-flex items-center rounded border border-[var(--danger)]/30 px-2 py-1 text-[11px] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Role"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Role Name
              </label>
              <input
                type="text"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="app_reader"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Database
              </label>
              <input
                type="text"
                required
                value={roleDb}
                onChange={(e) => setRoleDb(e.target.value)}
                placeholder="admin"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Privileges (JSON Array)
            </label>
            <textarea
              rows={6}
              value={privilegesJson}
              onChange={(e) => setPrivilegesJson(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3 font-mono text-xs text-[#e3fcf7] outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Inherited Roles (JSON Array)
            </label>
            <textarea
              rows={3}
              value={inheritedJson}
              onChange={(e) => setInheritedJson(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[#001e2b] p-3 font-mono text-xs text-[#e3fcf7] outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Creating..." : "Create Role"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(dropTarget)}
        onClose={() => setDropTarget(null)}
        title={`Drop Custom Role "${dropTarget?.role ?? ""}"`}
        description={`Remove custom role "${dropTarget?.role ?? ""}" from database "${dropTarget?.db ?? ""}".`}
        confirmTarget={dropTarget?.role}
        confirmLabel="Drop Role"
        busy={dropping}
        onConfirm={handleDrop}
      />
    </div>
  );
}
