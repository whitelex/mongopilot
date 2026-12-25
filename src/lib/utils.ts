import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number | undefined | null): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(value >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function formatNumber(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return "0";
  }
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatUptime(seconds: number | undefined | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return "—";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${Math.floor(seconds % 60)}s`;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return iso;
  const sec = Math.floor(diffMs / 1000);
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

/**
 * Strip username and password from a MongoDB URI so credentials are never shown in UI/logs.
 */
export function sanitizeMongoUri(uri: string): string {
  try {
    const trimmed = uri.trim();
    const schemeMatch = trimmed.match(/^(mongodb(?:\+srv)?):\/\/(.+)$/i);
    if (!schemeMatch) return "mongodb://<invalid-uri>";
    const scheme = schemeMatch[1].toLowerCase();
    const rest = schemeMatch[2];
    const atIndex = rest.lastIndexOf("@");
    const hostAndPath = atIndex >= 0 ? rest.slice(atIndex + 1) : rest;
    const slashIndex = hostAndPath.indexOf("/");
    const queryIndex = hostAndPath.indexOf("?");
    const hostEnd =
      slashIndex >= 0 && queryIndex >= 0
        ? Math.min(slashIndex, queryIndex)
        : slashIndex >= 0
          ? slashIndex
          : queryIndex >= 0
            ? queryIndex
            : hostAndPath.length;
    const hosts = hostAndPath.slice(0, hostEnd);
    const tail = hostAndPath.slice(hostEnd);
    return `${scheme}://${atIndex >= 0 ? "***:***@" : ""}${hosts}${tail}`;
  } catch {
    return "mongodb://<redacted>";
  }
}

export function extractMongoHosts(uri: string): string[] {
  try {
    const trimmed = uri.trim();
    const match = trimmed.match(/^mongodb(?:\+srv)?:\/\/(?:[^@]+@)?([^/?]+)/i);
    if (!match) return [];
    return match[1].split(",").map((h) => h.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function hasMongoTls(uri: string): boolean {
  const lower = uri.toLowerCase();
  if (lower.startsWith("mongodb+srv://")) {
    return !lower.includes("tls=false") && !lower.includes("ssl=false");
  }
  return lower.includes("tls=true") || lower.includes("ssl=true");
}

export function hasMongoCredentials(uri: string): boolean {
  return /^mongodb(?:\+srv)?:\/\/[^@/]+:[^@/]+@/i.test(uri.trim());
}

export function buildConnectionUriTemplate(options: {
  username: string;
  authDb: string;
  host?: string;
  tls?: boolean;
  srv?: boolean;
  dbName?: string;
}): string {
  const scheme = options.srv ? "mongodb+srv" : "mongodb";
  const host = options.host || "mongo.example.com:27017";
  const dbPath = options.dbName ? `/${encodeURIComponent(options.dbName)}` : `/${encodeURIComponent(options.authDb || "admin")}`;
  const params = new URLSearchParams();
  params.set("authSource", options.authDb || "admin");
  if (options.tls !== false) {
    params.set("tls", "true");
  }
  return `${scheme}://${encodeURIComponent(options.username)}:<PASSWORD>@${host}${dbPath}?${params.toString()}`;
}

export function generateStrongPassword(length = 24): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}
