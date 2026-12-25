"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
} from "lucide-react";
import { useCluster } from "@/components/ClusterProvider";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { buildConnectionUriTemplate, generateStrongPassword } from "@/lib/utils";

interface RoleSpec {
  role: string;
  db: string;
}

interface MongoUserItem {
  id: string;
  user: string;
  db: string;
  roles: RoleSpec[];
  mechanisms: string[];
  customData: { description?: string } | null;
}

interface BuiltinRoleMeta {
  role: string;
  scope: "database" | "admin";
  description: string;
}

export default function UsersPage() {
  const { apiFetch, refreshTick, config } = useCluster();
  const [users, setUsers] = useState<MongoUserItem[]>([]);
  const [builtinRoles, setBuiltinRoles] = useState<BuiltinRoleMeta[]>([]);
  const [databases, setDatabases] = useState<string[]>(["admin"]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MongoUserItem | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authDb, setAuthDb] = useState("admin");
  const [description, setDescription] = useState("");
  const [roles, setRoles] = useState<RoleSpec[]>([{ role: "readWrite", db: "admin" }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // URI Preview Modal
  const [uriModalUser, setUriModalUser] = useState<{ user: string; db: string; password?: string } | null>(null);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<MongoUserItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    Promise.all([
      apiFetch<{
        users: MongoUserItem[];
        warnings: string[];
        builtinRoles: BuiltinRoleMeta[];
      }>("/api/users"),
      apiFetch<{ databases: Array<{ name: string }> }>("/api/databases").catch(() => ({
        databases: [],
      })),
    ])
      .then(([userRes, dbRes]) => {
        setError(null);
        setUsers(userRes.users);
        setWarnings(userRes.warnings ?? []);
        setBuiltinRoles(userRes.builtinRoles ?? []);
        const names = dbRes.databases.map((d) => d.name);
        if (!names.includes("admin")) names.unshift("admin");
        setDatabases(names);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load users."))
      .finally(() => setLoading(false));
  }, [apiFetch]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => load());
    return () => window.cancelAnimationFrame(id);
  }, [load, refreshTick]);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.user.toLowerCase().includes(q) ||
      u.db.toLowerCase().includes(q) ||
      u.roles.some((r) => `${r.role}@${r.db}`.toLowerCase().includes(q))
    );
  });

  function openCreate() {
    setEditing(null);
    setUsername("");
    setPassword(generateStrongPassword(24));
    setAuthDb("admin");
    setDescription("");
    setRoles([{ role: "readWrite", db: databases.find((d) => !["admin", "local", "config"].includes(d)) || "admin" }]);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(u: MongoUserItem) {
    setEditing(u);
    setUsername(u.user);
    setPassword("");
    setAuthDb(u.db);
    setDescription(u.customData?.description || "");
    setRoles(u.roles.length > 0 ? u.roles.map((r) => ({ ...r })) : [{ role: "read", db: u.db }]);
    setFormError(null);
    setModalOpen(true);
  }

  function updateRoleRow(idx: number, patch: Partial<RoleSpec>) {
    setRoles((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editing) {
        await apiFetch("/api/users", {
          method: "PATCH",
          body: JSON.stringify({
            username: editing.user,
            authDb: editing.db,
            password: password.trim() ? password.trim() : undefined,
            roles,
            description,
          }),
        });
        setModalOpen(false);
        load();
      } else {
        await apiFetch("/api/users", {
          method: "POST",
          body: JSON.stringify({
            username: username.trim(),
            password: password.trim(),
            authDb: authDb.trim(),
            roles,
            description: description.trim() || undefined,
          }),
        });
        setModalOpen(false);
        setUriModalUser({ user: username.trim(), db: authDb.trim(), password: password.trim() });
        load();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save database user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(
        `/api/users?username=${encodeURIComponent(deleteTarget.user)}&authDb=${encodeURIComponent(deleteTarget.db)}`,
        { method: "DELETE" }
      );
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete user.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            Database Users
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            Create and manage MongoDB users with least-privilege database roles.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add New Database User
        </button>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-[var(--warn-soft)] px-4 py-3 text-xs text-[var(--warn)]">
          {warnings.join(" ")}
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2">
        <Search className="h-4 w-4 text-[var(--ink-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by username, auth database, or role..."
          className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--ink-muted)]"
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
                <th className="px-5 py-3 font-semibold">Username</th>
                <th className="px-5 py-3 font-semibold">Authentication DB</th>
                <th className="px-5 py-3 font-semibold">Roles</th>
                <th className="px-5 py-3 font-semibold">Auth Mechanisms</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    Loading database users...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                    No database users found.
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2 font-mono font-semibold text-[var(--ink-primary)]">
                        <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>{u.user}</span>
                      </div>
                      {u.customData?.description && (
                        <div className="mt-0.5 pl-5 text-[11px] text-[var(--ink-muted)]">
                          {u.customData.description}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[var(--ink-secondary)]">{u.db}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {u.roles.map((r, i) => (
                          <span
                            key={`${r.role}-${r.db}-${i}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]"
                          >
                            <ShieldCheck className="h-2.5 w-2.5" />
                            {r.role}@{r.db}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-[var(--ink-muted)]">
                      {u.mechanisms.join(", ") || "SCRAM"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setUriModalUser({ user: u.user, db: u.db })}
                          className="rounded-md border border-[var(--border-color)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          title="Copy URI template"
                        >
                          <KeyRound className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-color)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <UserCog className="h-3 w-3" />
                          Edit
                        </button>
                        {config?.destructiveAllowed !== false && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit User "${editing.user}"` : "Add New Database User"}
        subtitle={
          editing
            ? "Leave password blank to keep the existing password."
            : "Assign only the roles this application or user needs."
        }
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              {formError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Username
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="app_service"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Authentication Database
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                list="mongopilot-dbs"
                value={authDb}
                onChange={(e) => setAuthDb(e.target.value)}
                placeholder="admin"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm outline-none disabled:opacity-60"
              />
              <datalist id="mongopilot-dbs">
                {databases.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                {editing ? "New Password (optional)" : "Password"}
              </label>
              <button
                type="button"
                onClick={() => setPassword(generateStrongPassword(24))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Generate strong password
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                required={!editing}
                minLength={editing ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? "Leave blank to keep current password" : "Min 8 characters"}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
              {password && <CopyButton value={password} label="Copy" />}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Description / Note (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Read-only reporting service"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs outline-none"
            />
          </div>

          {/* Roles Builder */}
          <div className="space-y-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-canvas)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Assigned Roles
              </span>
              <button
                type="button"
                onClick={() => setRoles((prev) => [...prev, { role: "read", db: "admin" }])}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                + Add Role
              </button>
            </div>

            {roles.map((row, idx) => {
              const meta = builtinRoles.find((b) => b.role === row.role);
              return (
                <div key={idx} className="space-y-1">
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <select
                      value={row.role}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        const nextMeta = builtinRoles.find((b) => b.role === nextRole);
                        updateRoleRow(idx, {
                          role: nextRole,
                          db: nextMeta?.scope === "admin" ? "admin" : row.db,
                        });
                      }}
                      className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs outline-none"
                    >
                      {(builtinRoles.length > 0
                        ? builtinRoles
                        : [
                            { role: "read", scope: "database", description: "Read data" },
                            { role: "readWrite", scope: "database", description: "Read/write data" },
                            { role: "dbAdmin", scope: "database", description: "Administer DB" },
                            { role: "userAdmin", scope: "database", description: "Manage users" },
                            { role: "readWriteAnyDatabase", scope: "admin", description: "All DBs RW" },
                            { role: "clusterMonitor", scope: "admin", description: "Metrics" },
                            { role: "root", scope: "admin", description: "Superuser" },
                          ]
                      ).map((r) => (
                        <option key={r.role} value={r.role}>
                          {r.role}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      list="mongopilot-dbs"
                      required
                      value={row.db}
                      onChange={(e) => updateRoleRow(idx, { db: e.target.value })}
                      placeholder="target database"
                      className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={roles.length === 1}
                      onClick={() => setRoles((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg border border-[var(--border-color)] px-2.5 py-2 text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-35 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  {meta && (
                    <p className="text-[11px] text-[var(--ink-muted)]">{meta.description}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Create User"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Post-Create / Copy URI Modal */}
      <Modal
        open={Boolean(uriModalUser)}
        onClose={() => setUriModalUser(null)}
        title={`Connection URI for "${uriModalUser?.user ?? ""}"`}
        subtitle="MongoPilot does not store created user passwords. Save it securely right now."
        maxWidth="max-w-xl"
      >
        {uriModalUser && (() => {
          const baseUri = buildConnectionUriTemplate({
            username: uriModalUser.user,
            authDb: uriModalUser.db,
            host: "mongo.example.com:27017",
            tls: true,
          });
          const withPwd = uriModalUser.password
            ? baseUri.replace("<PASSWORD>", encodeURIComponent(uriModalUser.password))
            : baseUri;
          return (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Replace host with your MongoDB server hostname
                </span>
                <CopyButton value={withPwd} label="Copy URI" />
              </div>
              <pre className="overflow-x-auto rounded-lg bg-[#001e2b] p-3.5 font-mono text-xs text-[#e3fcf7]">
                {withPwd}
              </pre>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Drop User "${deleteTarget?.user ?? ""}"`}
        description={`Remove "${deleteTarget?.user ?? ""}" from auth database "${deleteTarget?.db ?? ""}". Any app using this credential will immediately lose access.`}
        confirmTarget={deleteTarget?.user}
        confirmLabel="Drop User"
        busy={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
