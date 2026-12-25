import { z } from "zod";

const ClusterDescriptorSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
  label: z.string().min(1).max(80),
  uriEnv: z.string().regex(/^[A-Z][A-Z0-9_]{1,64}$/),
  defaultDb: z.string().min(1).max(64).optional(),
});

export interface ClusterConfig {
  id: string;
  label: string;
  uriEnv: string;
  configured: boolean;
  defaultDb: string;
}

export function isAuthConfigured(): boolean {
  const hasUser = Boolean(process.env.ADMIN_USERNAME?.trim());
  const hasPassword = Boolean(
    process.env.ADMIN_PASSWORD?.trim() || process.env.ADMIN_PASSWORD_HASH?.trim()
  );
  const hasSecret = Boolean(
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
  );
  return hasUser && hasPassword && hasSecret;
}

export function isMongoConfigured(): boolean {
  return getClusters().some((c) => c.configured);
}

export function isMcpEnabled(): boolean {
  return process.env.MCP_ENABLED?.toLowerCase() !== "false";
}

export function isMcpReadOnly(): boolean {
  return process.env.MCP_READ_ONLY?.toLowerCase() === "true";
}

export function isDestructiveAllowed(): boolean {
  return process.env.ALLOW_DESTRUCTIVE_ACTIONS?.toLowerCase() !== "false";
}

export function getAuditDbName(): string | null {
  const raw = process.env.AUDIT_DB_NAME?.trim();
  if (!raw) return null;
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(raw)) return null;
  return raw;
}

export function getMcpApiKey(): string | null {
  const raw = process.env.MCP_API_KEY?.trim();
  return raw && raw.length >= 16 ? raw : null;
}

export function getClusters(): ClusterConfig[] {
  const raw = process.env.MONGODB_CLUSTERS?.trim();
  if (raw) {
    try {
      const parsed = z.array(ClusterDescriptorSchema).parse(JSON.parse(raw));
      if (parsed.length > 0) {
        return parsed.map((entry) => ({
          id: entry.id,
          label: entry.label,
          uriEnv: entry.uriEnv,
          configured: Boolean(process.env[entry.uriEnv]?.trim()),
          defaultDb: entry.defaultDb || process.env.MONGODB_DEFAULT_DB?.trim() || "admin",
        }));
      }
    } catch {
      // Fall back to single default cluster if JSON is invalid.
    }
  }

  return [
    {
      id: "primary",
      label: process.env.MONGODB_CLUSTER_LABEL?.trim() || "Homelab Cluster",
      uriEnv: "MONGODB_URI",
      configured: Boolean(process.env.MONGODB_URI?.trim()),
      defaultDb: process.env.MONGODB_DEFAULT_DB?.trim() || "admin",
    },
  ];
}

export function resolveClusterUri(clusterId?: string | null): {
  cluster: ClusterConfig;
  uri: string;
} {
  const clusters = getClusters();
  const target =
    (clusterId ? clusters.find((c) => c.id === clusterId) : undefined) || clusters[0];
  const uri = process.env[target.uriEnv]?.trim();
  if (!uri) {
    throw new Error(
      `Cluster "${target.label}" is not configured. Set the ${target.uriEnv} environment variable.`
    );
  }
  return { cluster: target, uri };
}

export function getSafeBaseUrl(requestOrigin?: string): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (requestOrigin) return requestOrigin.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}

export function getConfigurationStatus() {
  return {
    authConfigured: isAuthConfigured(),
    mongoConfigured: isMongoConfigured(),
    mcpEnabled: isMcpEnabled(),
    mcpConfigured: Boolean(getMcpApiKey()),
    mcpReadOnly: isMcpReadOnly(),
    destructiveAllowed: isDestructiveAllowed(),
    auditPersistence: Boolean(getAuditDbName()),
    clusters: getClusters(),
  };
}
