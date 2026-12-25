"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Bot, Database, Lock, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [authConfigured, setAuthConfigured] = useState<boolean | null>(null);
  const [mongoConfigured, setMongoConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated) {
          router.replace("/");
          return;
        }
        setAuthConfigured(Boolean(data.config?.authConfigured));
        setMongoConfigured(Boolean(data.config?.mongoConfigured));
      })
      .catch(() => {
        setAuthConfigured(null);
      });
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      router.replace(next && next.startsWith("/") ? next : "/");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#001e2b] p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #00ed64, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full opacity-15 blur-3xl"
          style={{ background: "radial-gradient(circle, #016bf8, transparent 70%)" }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <svg viewBox="0 0 32 32" fill="none" className="h-9 w-9">
            <rect width="32" height="32" rx="8" fill="#00ED64" fillOpacity="0.16" />
            <path
              d="M16 5C12.2 10.1 9.5 14.3 9.5 18.6C9.5 22.7 12.2 25.8 15.2 26.8V28.5H16.8V26.8C19.8 25.8 22.5 22.7 22.5 18.6C22.5 14.3 19.8 10.1 16 5Z"
              fill="#00ED64"
            />
            <path d="M16 9.5V25.5" stroke="#001E2B" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div>
            <div className="text-lg font-bold tracking-tight">MongoPilot</div>
            <div className="text-[11px] uppercase tracking-widest text-[#00ed64]/80">
              Self-Hosted MongoDB Console
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Atlas-style control for your self-hosted MongoDB.
          </h1>
          <p className="text-sm leading-relaxed text-white/70">
            Manage databases, collections, documents, indexes, and least-privilege users from a clean web console — with a built-in, Bearer-protected MCP server ready for AI agents.
          </p>
          <div className="grid gap-3 pt-2">
            {[
              { icon: Database, label: "Explore databases, indexes, aggregations & schema" },
              { icon: ShieldCheck, label: "Create & rotate scoped MongoDB users safely" },
              { icon: Bot, label: "Native Streamable HTTP MCP endpoint at /api/mcp" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center gap-3 text-xs text-white/80">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-[#00ed64]">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-white/45">
          Zero telemetry · Fail-closed auth · Read-only MCP mode available
        </div>
      </div>

      {/* Login Form */}
      <div className="flex items-center justify-center bg-[var(--bg-canvas)] p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 shadow-sm">
          <div className="space-y-1.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="pt-2 text-xl font-bold text-[var(--ink-primary)]">
              Sign in to MongoPilot
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Use your server-configured <code>ADMIN_USERNAME</code> and password.
            </p>
          </div>

          {authConfigured === false && (
            <div className="flex gap-2.5 rounded-lg border border-amber-500/30 bg-[var(--warn-soft)] p-3.5 text-xs text-[var(--warn)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">Setup required</div>
                <p className="mt-1 leading-relaxed">
                  Set <code>ADMIN_USERNAME</code>, <code>ADMIN_PASSWORD</code> (or{" "}
                  <code>ADMIN_PASSWORD_HASH</code>), and <code>SESSION_SECRET</code> in your
                  environment variables, then restart or redeploy.
                </p>
              </div>
            </div>
          )}

          {mongoConfigured === false && authConfigured !== false && (
            <div className="flex gap-2.5 rounded-lg border border-blue-500/30 bg-[var(--info-soft)] p-3.5 text-xs text-[var(--info)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <code>MONGODB_URI</code> is not set yet. You can still sign in to inspect MCP setup
                and configuration status.
              </div>
            </div>
          )}

          {error && (
            <div className="flex gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || authConfigured === false}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="text-center text-[11px] text-[var(--ink-muted)]">
            AI agents connect via <code>/api/mcp</code> using Bearer auth. See{" "}
            <a href="/llms.txt" className="underline hover:text-[var(--ink-primary)]">
              /llms.txt
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
