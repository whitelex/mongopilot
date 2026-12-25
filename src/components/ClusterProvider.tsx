"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClusterConfig } from "@/lib/config";

interface ConsoleUser {
  username: string;
  role: string;
}

interface ConfigFlags {
  authConfigured: boolean;
  mongoConfigured: boolean;
  mcpEnabled: boolean;
  mcpConfigured: boolean;
  mcpReadOnly: boolean;
  destructiveAllowed: boolean;
  auditPersistence: boolean;
  clusters: ClusterConfig[];
}

interface ClusterContextValue {
  user: ConsoleUser | null;
  config: ConfigFlags | null;
  clusterId: string;
  setClusterId: (id: string) => void;
  clusters: ClusterConfig[];
  theme: "light" | "dark";
  toggleTheme: () => void;
  connectOpen: boolean;
  setConnectOpen: (open: boolean) => void;
  refreshTick: number;
  triggerRefresh: () => void;
  apiFetch: <T>(path: string, init?: RequestInit) => Promise<T>;
}

const ClusterContext = createContext<ClusterContextValue | null>(null);

export function ClusterProvider({
  initialUser,
  initialConfig,
  children,
}: {
  initialUser: ConsoleUser | null;
  initialConfig: ConfigFlags;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user] = useState<ConsoleUser | null>(initialUser);
  const [config] = useState<ConfigFlags | null>(initialConfig);
  const [clusterId, setClusterIdState] = useState<string>(
    initialConfig.clusters[0]?.id || "primary"
  );
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [connectOpen, setConnectOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const savedTheme = window.localStorage.getItem("mongopilot-theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
      const savedCluster = window.localStorage.getItem("mongopilot-cluster");
      if (savedCluster && initialConfig.clusters.some((c) => c.id === savedCluster)) {
        setClusterIdState(savedCluster);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [initialConfig.clusters]);

  const setClusterId = useCallback((id: string) => {
    setClusterIdState(id);
    window.localStorage.setItem("mongopilot-cluster", id);
    setRefreshTick((t) => t + 1);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      window.localStorage.setItem("mongopilot-theme", next);
      return next;
    });
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const apiFetch = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const sep = path.includes("?") ? "&" : "?";
      const url = path.includes("cluster=")
        ? path
        : `${path}${sep}cluster=${encodeURIComponent(clusterId)}`;
      const res = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
        }
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [clusterId, router]
  );

  return (
    <ClusterContext.Provider
      value={{
        user,
        config,
        clusterId,
        setClusterId,
        clusters: config?.clusters ?? [],
        theme,
        toggleTheme,
        connectOpen,
        setConnectOpen,
        refreshTick,
        triggerRefresh,
        apiFetch,
      }}
    >
      {children}
    </ClusterContext.Provider>
  );
}

export function useCluster() {
  const ctx = useContext(ClusterContext);
  if (!ctx) {
    throw new Error("useCluster must be used inside ClusterProvider");
  }
  return ctx;
}
