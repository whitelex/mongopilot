"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  Cable,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plug,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useCluster } from "./ClusterProvider";
import { ConnectModal } from "./ConnectModal";
import { cn } from "@/lib/utils";

const NAV_SECTIONS = [
  {
    label: "DEPLOYMENT",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/databases", label: "Databases", icon: Database },
      { href: "/connections", label: "Clusters & Network", icon: Cable },
    ],
  },
  {
    label: "SECURITY",
    items: [
      { href: "/users", label: "Database Users", icon: Users },
      { href: "/roles", label: "Roles & Access", icon: ShieldCheck },
      { href: "/audit", label: "Audit Log", icon: ScrollText },
    ],
  },
  {
    label: "AI & AGENTS",
    items: [{ href: "/mcp", label: "MCP Connections", icon: Bot }],
  },
];

function MongoPilotMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#00ED64" fillOpacity="0.16" />
      <path
        d="M16 5C12.2 10.1 9.5 14.3 9.5 18.6C9.5 22.7 12.2 25.8 15.2 26.8V28.5H16.8V26.8C19.8 25.8 22.5 22.7 22.5 18.6C22.5 14.3 19.8 10.1 16 5Z"
        fill="#00ED64"
      />
      <path d="M16 9.5V25.5" stroke="#001E2B" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    config,
    clusters,
    clusterId,
    setClusterId,
    theme,
    toggleTheme,
    connectOpen,
    setConnectOpen,
    triggerRefresh,
  } = useCluster();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <MongoPilotMark className="h-8 w-8 shrink-0" />
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white">MongoPilot</div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#00ed64]/80">
              Control Plane
            </div>
          </div>
        </Link>
        <button
          type="button"
          className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Cluster Switcher */}
      <div className="border-b border-white/10 px-3 py-3">
        <label className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
          Active Cluster
        </label>
        <select
          value={clusterId}
          onChange={(e) => setClusterId(e.target.value)}
          className="w-full rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white outline-none focus:border-[#00ed64]"
        >
          {clusters.map((c) => (
            <option key={c.id} value={c.id} className="bg-[#001e2b] text-white">
              {c.label} {c.configured ? "" : "(unconfigured)"}
            </option>
          ))}
        </select>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-white/40">
              {section.label}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors",
                      active
                        ? "bg-[var(--bg-sidebar-active)] text-[#00ed64]"
                        : "text-white/75 hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#00ed64]" />
                    )}
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Status */}
      <div className="border-t border-white/10 p-3 text-[11px] text-white/60">
        <div className="flex items-center justify-between rounded-md bg-white/5 px-2.5 py-2">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-[#00ed64]" />
            <span>MCP Server</span>
          </div>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
              config?.mcpEnabled
                ? config?.mcpReadOnly
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-[#00ed64]/20 text-[#00ed64]"
                : "bg-red-500/20 text-red-300"
            )}
          >
            {config?.mcpEnabled ? (config?.mcpReadOnly ? "RO" : "RW") : "OFF"}
          </span>
        </div>
        {user && (
          <div className="mt-2 flex items-center justify-between px-1">
            <span className="truncate font-mono text-[11px] text-white/70">{user.username}</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="h-full w-64">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-[var(--border-color)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="hidden text-[var(--ink-muted)] sm:inline">Deployment</span>
              <span className="hidden text-[var(--border-strong)] sm:inline">/</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {clusters.find((c) => c.id === clusterId)?.label || "Cluster"}
              </span>
              {!config?.mongoConfigured && (
                <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                  Needs MONGODB_URI
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={triggerRefresh}
              title="Refresh data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-color)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-color)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              {theme === "light" ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plug className="h-3.5 w-3.5" />
              <span>Connect</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>

      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
