import { randomUUID } from "node:crypto";
import { getAuditDbName } from "./config";
import { getMongoClient } from "./mongodb";

export type AuditActor = "ui" | "mcp";
export type AuditStatus = "ok" | "error";

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: AuditActor;
  action: string;
  target: string;
  clusterId: string;
  status: AuditStatus;
  summary: string;
  metadata?: Record<string, unknown>;
}

const MAX_MEMORY_ENTRIES = 200;
const REDACTED_KEYS = /(password|pwd|secret|token|apikey|api_key|uri|connectionstring|authorization)/i;

const globalForAudit = globalThis as unknown as {
  __mongopilotAudit?: AuditEntry[];
};

const memoryBuffer = globalForAudit.__mongopilotAudit ?? [];
globalForAudit.__mongopilotAudit = memoryBuffer;

function redactObject(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map(redactObject);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactObject(v);
      }
    }
    return out;
  }
  return value;
}

export async function recordAudit(input: Omit<AuditEntry, "id" | "timestamp">): Promise<void> {
  const entry: AuditEntry = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    actor: input.actor,
    action: input.action,
    target: input.target,
    clusterId: input.clusterId,
    status: input.status,
    summary: input.summary,
    metadata: input.metadata ? (redactObject(input.metadata) as Record<string, unknown>) : undefined,
  };

  memoryBuffer.unshift(entry);
  if (memoryBuffer.length > MAX_MEMORY_ENTRIES) {
    memoryBuffer.length = MAX_MEMORY_ENTRIES;
  }

  const auditDb = getAuditDbName();
  if (!auditDb) return;

  try {
    const { client } = await getMongoClient(input.clusterId);
    await client.db(auditDb).collection("mongopilot_audit").insertOne({
      ...entry,
      createdAt: new Date(entry.timestamp),
    });
  } catch {
    // Audit persistence should never break the primary operation.
  }
}

export async function listAuditEntries(clusterId?: string | null, limit = 100): Promise<{
  entries: AuditEntry[];
  source: "mongodb" | "memory";
}> {
  const bounded = Math.min(Math.max(1, limit), 200);
  const auditDb = getAuditDbName();

  if (auditDb) {
    try {
      const { client } = await getMongoClient(clusterId);
      const filter = clusterId ? { clusterId } : {};
      const docs = await client
        .db(auditDb)
        .collection("mongopilot_audit")
        .find(filter)
        .sort({ timestamp: -1 })
        .limit(bounded)
        .toArray();
      return {
        source: "mongodb",
        entries: docs.map((doc) => ({
          id: String(doc.id ?? doc._id),
          timestamp: String(doc.timestamp ?? new Date().toISOString()),
          actor: doc.actor === "mcp" ? "mcp" : "ui",
          action: String(doc.action ?? "unknown"),
          target: String(doc.target ?? ""),
          clusterId: String(doc.clusterId ?? "primary"),
          status: doc.status === "error" ? "error" : "ok",
          summary: String(doc.summary ?? ""),
          metadata: doc.metadata as Record<string, unknown> | undefined,
        })),
      };
    } catch {
      // Fall back to in-memory buffer.
    }
  }

  const filtered = clusterId
    ? memoryBuffer.filter((entry) => entry.clusterId === clusterId)
    : memoryBuffer;
  return {
    source: "memory",
    entries: filtered.slice(0, bounded),
  };
}
