import { type Document } from "mongodb";
import { isDestructiveAllowed } from "./config";
import {
  coerceDocumentId,
  detectBsonTypeLabel,
  parseEjsonArray,
  parseEjsonDocument,
  serializeEjson,
} from "./ejson";
import { getMongoClient } from "./mongodb";
import { extractMongoHosts, hasMongoCredentials, hasMongoTls, sanitizeMongoUri } from "./utils";

export const BUILTIN_ROLES = [
  { role: "read", scope: "database", description: "Read data on all non-system collections" },
  { role: "readWrite", scope: "database", description: "Read and modify data on all non-system collections" },
  { role: "dbAdmin", scope: "database", description: "Administer indexes, stats, validation, and collections" },
  { role: "userAdmin", scope: "database", description: "Create and manage users and roles on the database" },
  { role: "dbOwner", scope: "database", description: "Combines readWrite, dbAdmin, and userAdmin on the database" },
  { role: "readAnyDatabase", scope: "admin", description: "Read data across all databases except local/config" },
  { role: "readWriteAnyDatabase", scope: "admin", description: "Read and write data across all databases" },
  { role: "userAdminAnyDatabase", scope: "admin", description: "Manage users and roles across all databases" },
  { role: "dbAdminAnyDatabase", scope: "admin", description: "Administer all databases on the cluster" },
  { role: "clusterMonitor", scope: "admin", description: "Read-only access to cluster monitoring metrics" },
  { role: "clusterManager", scope: "admin", description: "Manage and monitor replica sets and sharding" },
  { role: "backup", scope: "admin", description: "Minimal privileges required for backing up data" },
  { role: "restore", scope: "admin", description: "Minimal privileges required for restoring data" },
  { role: "root", scope: "admin", description: "Full superuser access (use sparingly)" },
] as const;

export const PROTECTED_SYSTEM_DBS = new Set(["admin", "local", "config"]);

export function assertSafeDbName(dbName: string): string {
  const name = dbName.trim();
  if (!name || name.length > 63 || /[/\\. "$*<>:|?]/.test(name)) {
    throw new Error(
      "Invalid database name. Avoid spaces, slashes, dots, quotes, and special MongoDB characters."
    );
  }
  return name;
}

export function assertSafeCollectionName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 120 || trimmed.includes("\0") || trimmed.startsWith("$")) {
    throw new Error("Invalid collection name.");
  }
  return trimmed;
}

export function assertSafeUsername(username: string): string {
  const trimmed = username.trim();
  if (!trimmed || trimmed.length > 128 || /[\0\r\n]/.test(trimmed)) {
    throw new Error("Invalid username.");
  }
  return trimmed;
}

export function assertDestructiveEnabled(actionLabel: string): void {
  if (!isDestructiveAllowed()) {
    throw new Error(
      `Destructive action "${actionLabel}" is disabled (ALLOW_DESTRUCTIVE_ACTIONS=false).`
    );
  }
}

export interface RoleSpec {
  role: string;
  db: string;
}

export async function getClusterOverview(clusterId?: string | null) {
  const ctx = await getMongoClient(clusterId);
  const admin = ctx.client.db("admin").admin();

  const start = Date.now();
  await admin.ping();
  const pingMs = Date.now() - start;

  const warnings: string[] = [];
  let buildInfo: Document | null = null;
  let serverStatus: Document | null = null;
  let databases: Array<{ name: string; sizeOnDisk: number; empty: boolean }> = [];
  let totalCollections = 0;

  try {
    buildInfo = await admin.command({ buildInfo: 1 });
  } catch {
    warnings.push("buildInfo permission unavailable for current MongoDB user.");
  }

  try {
    serverStatus = await admin.command({ serverStatus: 1 });
  } catch {
    warnings.push("serverStatus permission unavailable (grant clusterMonitor for full metrics).");
  }

  try {
    const listRes = await admin.listDatabases();
    databases = (listRes.databases ?? []).map((d) => ({
      name: d.name,
      sizeOnDisk: Number(d.sizeOnDisk ?? 0),
      empty: Boolean(d.empty),
    }));
  } catch {
    warnings.push("listDatabases permission unavailable for current MongoDB user.");
  }

  // Gather collection counts in bounded parallel batches.
  const collectionStats = await Promise.all(
    databases.slice(0, 25).map(async (db) => {
      try {
        const cols = await ctx.client
          .db(db.name)
          .listCollections({}, { nameOnly: true })
          .toArray();
        return { name: db.name, collections: cols.length };
      } catch {
        return { name: db.name, collections: 0 };
      }
    })
  );
  const colMap = new Map(collectionStats.map((c) => [c.name, c.collections]));
  totalCollections = collectionStats.reduce((sum, item) => sum + item.collections, 0);

  const enrichedDatabases = databases
    .map((db) => ({
      ...db,
      collections: colMap.get(db.name) ?? 0,
      isSystem: PROTECTED_SYSTEM_DBS.has(db.name),
    }))
    .sort((a, b) => b.sizeOnDisk - a.sizeOnDisk);

  const totalSizeOnDisk = enrichedDatabases.reduce((sum, d) => sum + d.sizeOnDisk, 0);

  const opcounters = (serverStatus?.opcounters as Record<string, number> | undefined) ?? null;
  const connections = (serverStatus?.connections as Record<string, number> | undefined) ?? null;
  const mem = (serverStatus?.mem as Record<string, number> | undefined) ?? null;
  const network = (serverStatus?.network as Record<string, number> | undefined) ?? null;
  const repl = (serverStatus?.repl as Record<string, unknown> | undefined) ?? null;

  return {
    cluster: {
      id: ctx.clusterId,
      label: ctx.clusterLabel,
      defaultDb: ctx.defaultDb,
      sanitizedUri: sanitizeMongoUri(ctx.uri),
      hosts: extractMongoHosts(ctx.uri),
      tlsEnabled: hasMongoTls(ctx.uri),
      authConfiguredInUri: hasMongoCredentials(ctx.uri),
    },
    health: {
      ok: true,
      pingMs,
      checkedAt: new Date().toISOString(),
    },
    server: {
      version: String(buildInfo?.version ?? serverStatus?.version ?? "unknown"),
      host: String(serverStatus?.host ?? extractMongoHosts(ctx.uri)[0] ?? "unknown"),
      process: String(serverStatus?.process ?? "mongod"),
      uptimeSeconds: Number(serverStatus?.uptime ?? 0),
      storageEngine: String(
        (serverStatus?.storageEngine as Record<string, unknown> | undefined)?.name ?? "wiredTiger"
      ),
      replicaSet: repl?.setName ? String(repl.setName) : null,
      isWritablePrimary: repl ? Boolean(repl.isWritablePrimary ?? repl.ismaster) : true,
    },
    metrics: {
      totalDatabases: enrichedDatabases.length,
      totalCollections,
      totalSizeOnDisk,
      connections: connections
        ? {
            current: Number(connections.current ?? 0),
            available: Number(connections.available ?? 0),
            totalCreated: Number(connections.totalCreated ?? 0),
            active: Number(connections.active ?? 0),
          }
        : null,
      memory: mem
        ? {
            residentMb: Number(mem.resident ?? 0),
            virtualMb: Number(mem.virtual ?? 0),
          }
        : null,
      opcounters: opcounters
        ? {
            insert: Number(opcounters.insert ?? 0),
            query: Number(opcounters.query ?? 0),
            update: Number(opcounters.update ?? 0),
            delete: Number(opcounters.delete ?? 0),
            getmore: Number(opcounters.getmore ?? 0),
            command: Number(opcounters.command ?? 0),
          }
        : null,
      network: network
        ? {
            bytesIn: Number(network.bytesIn ?? 0),
            bytesOut: Number(network.bytesOut ?? 0),
            numRequests: Number(network.numRequests ?? 0),
          }
        : null,
    },
    databases: enrichedDatabases,
    warnings,
  };
}

export async function listDatabasesInfo(clusterId?: string | null) {
  const ctx = await getMongoClient(clusterId);
  const res = await ctx.client.db("admin").admin().listDatabases();
  const dbs = res.databases ?? [];

  const detailed = await Promise.all(
    dbs.map(async (db) => {
      let collectionsCount = 0;
      let stats: Document | null = null;
      try {
        const cols = await ctx.client
          .db(db.name)
          .listCollections({}, { nameOnly: true })
          .toArray();
        collectionsCount = cols.length;
      } catch {
        // ignore if restricted
      }
      try {
        stats = await ctx.client.db(db.name).command({ dbStats: 1 });
      } catch {
        // ignore if restricted
      }
      return {
        name: db.name,
        sizeOnDisk: Number(db.sizeOnDisk ?? 0),
        empty: Boolean(db.empty),
        collections: Number(stats?.collections ?? collectionsCount),
        objects: Number(stats?.objects ?? 0),
        dataSize: Number(stats?.dataSize ?? 0),
        storageSize: Number(stats?.storageSize ?? db.sizeOnDisk ?? 0),
        indexSize: Number(stats?.indexSize ?? 0),
        indexes: Number(stats?.indexes ?? 0),
        isSystem: PROTECTED_SYSTEM_DBS.has(db.name),
      };
    })
  );

  return detailed.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createDatabaseWithCollection(params: {
  clusterId?: string | null;
  dbName: string;
  initialCollection: string;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const initialCollection = assertSafeCollectionName(params.initialCollection);
  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(dbName).createCollection(initialCollection);
  return { dbName, initialCollection, created: true };
}

export async function dropDatabaseByName(params: {
  clusterId?: string | null;
  dbName: string;
}) {
  assertDestructiveEnabled("dropDatabase");
  const dbName = assertSafeDbName(params.dbName);
  if (PROTECTED_SYSTEM_DBS.has(dbName)) {
    throw new Error(`Refusing to drop protected system database "${dbName}".`);
  }
  const ctx = await getMongoClient(params.clusterId);
  const dropped = await ctx.client.db(dbName).dropDatabase();
  return { dbName, dropped };
}

export async function listCollectionsInfo(params: {
  clusterId?: string | null;
  dbName: string;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const ctx = await getMongoClient(params.clusterId);
  const db = ctx.client.db(dbName);
  const collections = await db.listCollections().toArray();

  const detailed = await Promise.all(
    collections.map(async (col) => {
      const colName = col.name;
      const type = String(col.type ?? "collection");
      let count = 0;
      let size = 0;
      let storageSize = 0;
      let totalIndexSize = 0;
      let nindexes = 0;
      let avgObjSize = 0;

      if (type !== "view") {
        try {
          const statsArr = await db
            .collection(colName)
            .aggregate([{ $collStats: { storageStats: {} } }])
            .toArray();
          const st = statsArr[0]?.storageStats as Document | undefined;
          if (st) {
            count = Number(st.count ?? 0);
            size = Number(st.size ?? 0);
            storageSize = Number(st.storageSize ?? 0);
            totalIndexSize = Number(st.totalIndexSize ?? 0);
            nindexes = Number(st.nindexes ?? 0);
            avgObjSize = Number(st.avgObjSize ?? 0);
          }
        } catch {
          try {
            count = await db.collection(colName).estimatedDocumentCount();
          } catch {
            count = 0;
          }
        }
      }

      return {
        name: colName,
        type,
        options: serializeEjson("options" in col && col.options ? col.options : {}),
        count,
        size,
        storageSize,
        totalIndexSize,
        nindexes,
        avgObjSize,
      };
    })
  );

  return detailed.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCollectionInDb(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  capped?: boolean;
  sizeBytes?: number;
  maxDocs?: number;
  timeField?: string;
  metaField?: string;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const ctx = await getMongoClient(params.clusterId);

  const options: Document = {};
  if (params.timeField?.trim()) {
    options.timeseries = {
      timeField: params.timeField.trim(),
      ...(params.metaField?.trim() ? { metaField: params.metaField.trim() } : {}),
    };
  } else if (params.capped) {
    options.capped = true;
    options.size = Math.max(4096, Number(params.sizeBytes ?? 1024 * 1024));
    if (params.maxDocs && params.maxDocs > 0) {
      options.max = Math.floor(params.maxDocs);
    }
  }

  await ctx.client.db(dbName).createCollection(collectionName, options);
  return { dbName, collectionName, options, created: true };
}

export async function dropCollectionInDb(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
}) {
  assertDestructiveEnabled("dropCollection");
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const ctx = await getMongoClient(params.clusterId);
  const dropped = await ctx.client.db(dbName).collection(collectionName).drop();
  return { dbName, collectionName, dropped };
}

export async function getCollectionStatsAndSchema(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  sampleSize?: number;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const sampleSize = Math.min(Math.max(1, params.sampleSize ?? 100), 250);
  const ctx = await getMongoClient(params.clusterId);
  const col = ctx.client.db(dbName).collection(collectionName);

  let storageStats: Record<string, unknown> | null = null;
  try {
    const res = await col.aggregate([{ $collStats: { storageStats: {} } }]).toArray();
    storageStats = serializeEjson(res[0]?.storageStats ?? null) as Record<string, unknown> | null;
  } catch {
    storageStats = null;
  }

  const samples = await col.find({}).limit(sampleSize).toArray();
  const fieldMap = new Map<string, { count: number; types: Map<string, number>; examples: string[] }>();

  for (const doc of samples) {
    for (const [key, val] of Object.entries(doc)) {
      const entry = fieldMap.get(key) ?? {
        count: 0,
        types: new Map<string, number>(),
        examples: [],
      };
      entry.count += 1;
      const label = detectBsonTypeLabel(val);
      entry.types.set(label, (entry.types.get(label) ?? 0) + 1);
      if (entry.examples.length < 3) {
        const serialized = JSON.stringify(serializeEjson(val));
        if (serialized && serialized.length <= 64 && !entry.examples.includes(serialized)) {
          entry.examples.push(serialized);
        }
      }
      fieldMap.set(key, entry);
    }
  }

  const fields = Array.from(fieldMap.entries())
    .map(([name, info]) => ({
      name,
      presencePct: samples.length > 0 ? Math.round((info.count / samples.length) * 100) : 0,
      count: info.count,
      types: Array.from(info.types.entries())
        .map(([type, count]) => ({
          type,
          pct: Math.round((count / info.count) * 100),
        }))
        .sort((a, b) => b.pct - a.pct),
      examples: info.examples,
    }))
    .sort((a, b) => (a.name === "_id" ? -1 : b.name === "_id" ? 1 : b.presencePct - a.presencePct));

  return {
    dbName,
    collectionName,
    sampleCount: samples.length,
    storageStats,
    fields,
  };
}

export async function findDocumentsInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  filter?: unknown;
  projection?: unknown;
  sort?: unknown;
  skip?: number;
  limit?: number;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const filter = parseEjsonDocument(params.filter, {});
  const projection = parseEjsonDocument(params.projection, {});
  const sort = parseEjsonDocument(params.sort, {});
  const skip = Math.max(0, Math.floor(params.skip ?? 0));
  const limit = Math.min(Math.max(1, Math.floor(params.limit ?? 20)), 100);

  const ctx = await getMongoClient(params.clusterId);
  const col = ctx.client.db(dbName).collection(collectionName);

  const start = Date.now();
  let cursor = col.find(filter);
  if (Object.keys(projection).length > 0) cursor = cursor.project(projection);
  if (Object.keys(sort).length > 0) cursor = cursor.sort(sort);
  const [docs, total] = await Promise.all([
    cursor.skip(skip).limit(limit).toArray(),
    col.countDocuments(filter),
  ]);
  const durationMs = Date.now() - start;

  return {
    dbName,
    collectionName,
    documents: serializeEjson(docs) as unknown[],
    total,
    skip,
    limit,
    durationMs,
  };
}

export async function countDocumentsInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  filter?: unknown;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const filter = parseEjsonDocument(params.filter, {});
  const ctx = await getMongoClient(params.clusterId);
  const count = await ctx.client.db(dbName).collection(collectionName).countDocuments(filter);
  return { dbName, collectionName, count };
}

export async function insertDocumentInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  document: unknown;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const doc = parseEjsonDocument(params.document);
  const ctx = await getMongoClient(params.clusterId);
  const result = await ctx.client.db(dbName).collection(collectionName).insertOne(doc);
  return {
    dbName,
    collectionName,
    insertedId: serializeEjson(result.insertedId),
    acknowledged: result.acknowledged,
  };
}

export async function replaceOrUpdateDocument(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  id?: unknown;
  filter?: unknown;
  update: unknown;
  replace?: boolean;
  many?: boolean;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const ctx = await getMongoClient(params.clusterId);
  const col = ctx.client.db(dbName).collection(collectionName);

  const filter: Document =
    params.id !== undefined ? { _id: coerceDocumentId(params.id) } : parseEjsonDocument(params.filter);

  if (Object.keys(filter).length === 0) {
    throw new Error("Refusing to update with an empty filter. Provide an _id or specific filter.");
  }

  const updateDoc = parseEjsonDocument(params.update);

  if (params.replace) {
    const cleanDoc = { ...updateDoc };
    if (params.id !== undefined) {
      cleanDoc._id = coerceDocumentId(params.id);
    }
    const res = await col.replaceOne(filter, cleanDoc);
    return {
      matchedCount: res.matchedCount,
      modifiedCount: res.modifiedCount,
      acknowledged: res.acknowledged,
    };
  }

  const res = params.many
    ? await col.updateMany(filter, updateDoc)
    : await col.updateOne(filter, updateDoc);
  return {
    matchedCount: res.matchedCount,
    modifiedCount: res.modifiedCount,
    acknowledged: res.acknowledged,
  };
}

export async function deleteDocumentsInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  id?: unknown;
  filter?: unknown;
  many?: boolean;
}) {
  assertDestructiveEnabled("deleteDocuments");
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const filter: Document =
    params.id !== undefined ? { _id: coerceDocumentId(params.id) } : parseEjsonDocument(params.filter);

  if (Object.keys(filter).length === 0) {
    throw new Error("Refusing to delete with an empty filter. Provide an _id or explicit filter.");
  }

  const ctx = await getMongoClient(params.clusterId);
  const col = ctx.client.db(dbName).collection(collectionName);
  const res = params.many ? await col.deleteMany(filter) : await col.deleteOne(filter);
  return {
    deletedCount: res.deletedCount,
    acknowledged: res.acknowledged,
  };
}

export async function aggregateCollectionPipeline(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  pipeline: unknown;
  allowWriteStages?: boolean;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const pipeline = parseEjsonArray(params.pipeline);

  if (!params.allowWriteStages) {
    for (const stage of pipeline) {
      if ("$out" in stage || "$merge" in stage) {
        throw new Error("Aggregation write stages ($out, $merge) are disabled in read-safe mode.");
      }
    }
  }

  const ctx = await getMongoClient(params.clusterId);
  const start = Date.now();
  const docs = await ctx.client
    .db(dbName)
    .collection(collectionName)
    .aggregate(pipeline, { maxTimeMS: 10000 })
    .toArray();
  const durationMs = Date.now() - start;

  return {
    dbName,
    collectionName,
    documents: serializeEjson(docs.slice(0, 200)) as unknown[],
    returnedCount: docs.length,
    truncated: docs.length > 200,
    durationMs,
  };
}

export async function listIndexesInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const ctx = await getMongoClient(params.clusterId);
  const indexes = await ctx.client.db(dbName).collection(collectionName).indexes();
  return serializeEjson(indexes) as Array<Record<string, unknown>>;
}

export async function createIndexInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  keys: unknown;
  name?: string;
  unique?: boolean;
  sparse?: boolean;
  expireAfterSeconds?: number;
}) {
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  const keys = parseEjsonDocument(params.keys);
  if (Object.keys(keys).length === 0) {
    throw new Error("Index keys object cannot be empty.");
  }

  const options: Document = {};
  if (params.name?.trim()) options.name = params.name.trim();
  if (params.unique) options.unique = true;
  if (params.sparse) options.sparse = true;
  if (typeof params.expireAfterSeconds === "number" && params.expireAfterSeconds >= 0) {
    options.expireAfterSeconds = Math.floor(params.expireAfterSeconds);
  }

  const ctx = await getMongoClient(params.clusterId);
  const indexName = await ctx.client
    .db(dbName)
    .collection(collectionName)
    .createIndex(keys as Record<string, 1 | -1 | "text" | "2dsphere">, options);
  return { dbName, collectionName, indexName };
}

export async function dropIndexInCollection(params: {
  clusterId?: string | null;
  dbName: string;
  collectionName: string;
  indexName: string;
}) {
  assertDestructiveEnabled("dropIndex");
  const dbName = assertSafeDbName(params.dbName);
  const collectionName = assertSafeCollectionName(params.collectionName);
  if (params.indexName === "_id_") {
    throw new Error("Cannot drop the default _id_ index.");
  }
  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(dbName).collection(collectionName).dropIndex(params.indexName);
  return { dbName, collectionName, dropped: params.indexName };
}

export async function listMongoUsers(params: {
  clusterId?: string | null;
  authDb?: string | null;
}) {
  const ctx = await getMongoClient(params.clusterId);
  const warnings: string[] = [];

  try {
    const res = await ctx.client.db("admin").command({
      usersInfo: { forAllDBs: true },
      showCredentials: false,
      showPrivileges: false,
    });
    const users = ((res.users as Document[]) ?? []).map((u) => ({
      id: String(u._id ?? `${u.db}.${u.user}`),
      user: String(u.user),
      db: String(u.db),
      roles: ((u.roles as RoleSpec[]) ?? []).map((r) => ({
        role: String(r.role),
        db: String(r.db),
      })),
      mechanisms: Array.isArray(u.mechanisms) ? (u.mechanisms as string[]) : [],
      customData: u.customData ? serializeEjson(u.customData) : null,
    }));
    return {
      users: users.sort((a, b) => a.db.localeCompare(b.db) || a.user.localeCompare(b.user)),
      warnings,
      scope: "all" as const,
    };
  } catch (err) {
    warnings.push(
      `Could not list users across all databases (${err instanceof Error ? err.message : "permission denied"}). Showing users for "${params.authDb || ctx.defaultDb}" only.`
    );
    const targetDb = assertSafeDbName(params.authDb || ctx.defaultDb || "admin");
    const res = await ctx.client.db(targetDb).command({
      usersInfo: 1,
      showCredentials: false,
    });
    const users = ((res.users as Document[]) ?? []).map((u) => ({
      id: String(u._id ?? `${u.db}.${u.user}`),
      user: String(u.user),
      db: String(u.db),
      roles: ((u.roles as RoleSpec[]) ?? []).map((r) => ({
        role: String(r.role),
        db: String(r.db),
      })),
      mechanisms: Array.isArray(u.mechanisms) ? (u.mechanisms as string[]) : [],
      customData: u.customData ? serializeEjson(u.customData) : null,
    }));
    return { users, warnings, scope: "single" as const };
  }
}

export async function createMongoUser(params: {
  clusterId?: string | null;
  username: string;
  password: string;
  authDb: string;
  roles: RoleSpec[];
  description?: string;
}) {
  const username = assertSafeUsername(params.username);
  const authDb = assertSafeDbName(params.authDb || "admin");
  if (!params.password || params.password.length < 8) {
    throw new Error("Database user password must be at least 8 characters.");
  }
  if (!params.roles || params.roles.length === 0) {
    throw new Error("Assign at least one role to the user.");
  }

  const normalizedRoles = params.roles.map((r) => ({
    role: r.role.trim(),
    db: assertSafeDbName(r.db || authDb),
  }));

  const ctx = await getMongoClient(params.clusterId);
  const cmd: Document = {
    createUser: username,
    pwd: params.password,
    roles: normalizedRoles,
  };
  if (params.description?.trim()) {
    cmd.customData = { description: params.description.trim() };
  }

  await ctx.client.db(authDb).command(cmd);
  return {
    user: username,
    db: authDb,
    roles: normalizedRoles,
    created: true,
  };
}

export async function updateMongoUser(params: {
  clusterId?: string | null;
  username: string;
  authDb: string;
  password?: string;
  roles?: RoleSpec[];
  description?: string;
}) {
  const username = assertSafeUsername(params.username);
  const authDb = assertSafeDbName(params.authDb || "admin");
  const cmd: Document = {
    updateUser: username,
  };

  if (params.password && params.password.length > 0) {
    if (params.password.length < 8) {
      throw new Error("New password must be at least 8 characters.");
    }
    cmd.pwd = params.password;
  }

  if (params.roles) {
    if (params.roles.length === 0) {
      throw new Error("User must retain at least one role.");
    }
    cmd.roles = params.roles.map((r) => ({
      role: r.role.trim(),
      db: assertSafeDbName(r.db || authDb),
    }));
  }

  if (params.description !== undefined) {
    cmd.customData = params.description.trim()
      ? { description: params.description.trim() }
      : {};
  }

  if (Object.keys(cmd).length === 1) {
    throw new Error("No update fields supplied.");
  }

  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(authDb).command(cmd);
  return {
    user: username,
    db: authDb,
    passwordUpdated: Boolean(params.password),
    roles: cmd.roles ?? null,
    updated: true,
  };
}

export async function dropMongoUser(params: {
  clusterId?: string | null;
  username: string;
  authDb: string;
}) {
  assertDestructiveEnabled("dropUser");
  const username = assertSafeUsername(params.username);
  const authDb = assertSafeDbName(params.authDb || "admin");
  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(authDb).command({ dropUser: username });
  return {
    user: username,
    db: authDb,
    dropped: true,
  };
}

export async function listMongoRoles(params: {
  clusterId?: string | null;
  dbName?: string | null;
  showBuiltin?: boolean;
}) {
  const ctx = await getMongoClient(params.clusterId);
  const targetDb = assertSafeDbName(params.dbName || "admin");
  const res = await ctx.client.db(targetDb).command({
    rolesInfo: 1,
    showBuiltinRoles: params.showBuiltin !== false,
    showPrivileges: true,
  });

  const roles = ((res.roles as Document[]) ?? []).map((r) => ({
    role: String(r.role),
    db: String(r.db),
    isBuiltin: Boolean(r.isBuiltin),
    roles: ((r.roles as RoleSpec[]) ?? []).map((child) => ({
      role: String(child.role),
      db: String(child.db),
    })),
    privilegesCount: Array.isArray(r.privileges) ? r.privileges.length : 0,
    privileges: serializeEjson(r.privileges ?? []) as Array<Record<string, unknown>>,
  }));

  return roles.sort(
    (a, b) => Number(a.isBuiltin) - Number(b.isBuiltin) || a.role.localeCompare(b.role)
  );
}

export async function createMongoRole(params: {
  clusterId?: string | null;
  roleName: string;
  dbName: string;
  privileges: Array<{ resource: Document; actions: string[] }>;
  inheritedRoles?: RoleSpec[];
}) {
  const roleName = assertSafeUsername(params.roleName);
  const dbName = assertSafeDbName(params.dbName || "admin");
  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(dbName).command({
    createRole: roleName,
    privileges: params.privileges,
    roles: (params.inheritedRoles ?? []).map((r) => ({
      role: r.role.trim(),
      db: assertSafeDbName(r.db || dbName),
    })),
  });
  return { role: roleName, db: dbName, created: true };
}

export async function dropMongoRole(params: {
  clusterId?: string | null;
  roleName: string;
  dbName: string;
}) {
  assertDestructiveEnabled("dropRole");
  const roleName = assertSafeUsername(params.roleName);
  const dbName = assertSafeDbName(params.dbName || "admin");
  const ctx = await getMongoClient(params.clusterId);
  await ctx.client.db(dbName).command({ dropRole: roleName });
  return { role: roleName, db: dbName, dropped: true };
}
