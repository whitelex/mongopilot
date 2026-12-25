import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { recordAudit } from "./audit";
import { isDestructiveAllowed, isMcpReadOnly } from "./config";
import {
  aggregateCollectionPipeline,
  countDocumentsInCollection,
  createCollectionInDb,
  createDatabaseWithCollection,
  createIndexInCollection,
  createMongoUser,
  deleteDocumentsInCollection,
  dropCollectionInDb,
  dropDatabaseByName,
  dropIndexInCollection,
  dropMongoUser,
  findDocumentsInCollection,
  getClusterOverview,
  getCollectionStatsAndSchema,
  insertDocumentInCollection,
  listCollectionsInfo,
  listDatabasesInfo,
  listIndexesInCollection,
  listMongoRoles,
  listMongoUsers,
  replaceOrUpdateDocument,
  updateMongoUser,
} from "./mongo-ops";

export type McpToolAccess = "read" | "write" | "destructive";

export interface McpToolMeta {
  name: string;
  category: "cluster" | "databases" | "documents" | "indexes" | "security";
  access: McpToolAccess;
  title: string;
  description: string;
  sampleArgs: Record<string, unknown>;
}

export const MCP_TOOL_CATALOG: McpToolMeta[] = [
  {
    name: "cluster_status",
    category: "cluster",
    access: "read",
    title: "Cluster Status",
    description: "Inspect MongoDB ping latency, server version, topology, connections, memory, and storage summary.",
    sampleArgs: {},
  },
  {
    name: "list_databases",
    category: "databases",
    access: "read",
    title: "List Databases",
    description: "List all databases with collection counts, object counts, and disk usage.",
    sampleArgs: {},
  },
  {
    name: "create_database",
    category: "databases",
    access: "write",
    title: "Create Database",
    description: "Create a new database along with an initial collection so MongoDB persists it immediately.",
    sampleArgs: { dbName: "app_demo", initialCollection: "items" },
  },
  {
    name: "drop_database",
    category: "databases",
    access: "destructive",
    title: "Drop Database",
    description: "Permanently drop a non-system database. Requires confirm: true.",
    sampleArgs: { dbName: "app_demo", confirm: true },
  },
  {
    name: "list_collections",
    category: "databases",
    access: "read",
    title: "List Collections",
    description: "List all collections and views in a database with document counts and storage stats.",
    sampleArgs: { dbName: "admin" },
  },
  {
    name: "create_collection",
    category: "databases",
    access: "write",
    title: "Create Collection",
    description: "Create a standard, capped, or time-series collection inside a database.",
    sampleArgs: { dbName: "app_demo", collectionName: "events" },
  },
  {
    name: "drop_collection",
    category: "databases",
    access: "destructive",
    title: "Drop Collection",
    description: "Permanently drop a collection. Requires confirm: true.",
    sampleArgs: { dbName: "app_demo", collectionName: "events", confirm: true },
  },
  {
    name: "collection_stats",
    category: "databases",
    access: "read",
    title: "Collection Stats & Schema",
    description: "Return $collStats storage metrics and inferred field types sampled from up to 100 documents.",
    sampleArgs: { dbName: "admin", collectionName: "system.version" },
  },
  {
    name: "find_documents",
    category: "documents",
    access: "read",
    title: "Find Documents",
    description: "Query documents using MongoDB filter, projection, sort, skip, and limit (max 100).",
    sampleArgs: { dbName: "app_demo", collectionName: "items", filter: {}, limit: 10 },
  },
  {
    name: "count_documents",
    category: "documents",
    access: "read",
    title: "Count Documents",
    description: "Count documents in a collection matching an optional filter.",
    sampleArgs: { dbName: "app_demo", collectionName: "items", filter: {} },
  },
  {
    name: "aggregate_collection",
    category: "documents",
    access: "read",
    title: "Aggregate Collection",
    description: "Run a read-only aggregation pipeline ($out and $merge stages are blocked).",
    sampleArgs: { dbName: "app_demo", collectionName: "items", pipeline: [{ $limit: 10 }] },
  },
  {
    name: "insert_document",
    category: "documents",
    access: "write",
    title: "Insert Document",
    description: "Insert a single JSON/EJSON document into a collection.",
    sampleArgs: { dbName: "app_demo", collectionName: "items", document: { name: "example", active: true } },
  },
  {
    name: "update_documents",
    category: "documents",
    access: "write",
    title: "Update Documents",
    description: "Update one or multiple documents matching a non-empty filter using MongoDB update operators.",
    sampleArgs: {
      dbName: "app_demo",
      collectionName: "items",
      filter: { name: "example" },
      update: { $set: { active: false } },
      many: false,
    },
  },
  {
    name: "delete_documents",
    category: "documents",
    access: "destructive",
    title: "Delete Documents",
    description: "Delete one or multiple documents matching a non-empty filter. Requires confirm: true.",
    sampleArgs: { dbName: "app_demo", collectionName: "items", filter: { name: "example" }, many: false, confirm: true },
  },
  {
    name: "list_indexes",
    category: "indexes",
    access: "read",
    title: "List Indexes",
    description: "List all indexes defined on a collection.",
    sampleArgs: { dbName: "app_demo", collectionName: "items" },
  },
  {
    name: "create_index",
    category: "indexes",
    access: "write",
    title: "Create Index",
    description: "Create an index with optional unique, sparse, name, or TTL (expireAfterSeconds).",
    sampleArgs: { dbName: "app_demo", collectionName: "items", keys: { email: 1 }, unique: true },
  },
  {
    name: "drop_index",
    category: "indexes",
    access: "destructive",
    title: "Drop Index",
    description: "Drop a non-default index from a collection. Requires confirm: true.",
    sampleArgs: { dbName: "app_demo", collectionName: "items", indexName: "email_1", confirm: true },
  },
  {
    name: "list_users",
    category: "security",
    access: "read",
    title: "List Database Users",
    description: "List MongoDB users and their roles (credentials are never returned).",
    sampleArgs: {},
  },
  {
    name: "create_user",
    category: "security",
    access: "write",
    title: "Create Database User",
    description: "Create a MongoDB user with scoped roles (password is redacted from logs).",
    sampleArgs: {
      username: "app_service",
      password: "replace-with-strong-password",
      authDb: "admin",
      roles: [{ role: "readWrite", db: "app_demo" }],
    },
  },
  {
    name: "update_user",
    category: "security",
    access: "write",
    title: "Update Database User",
    description: "Rotate a MongoDB user's password and/or update assigned roles.",
    sampleArgs: {
      username: "app_service",
      authDb: "admin",
      roles: [{ role: "read", db: "app_demo" }],
    },
  },
  {
    name: "drop_user",
    category: "security",
    access: "destructive",
    title: "Drop Database User",
    description: "Remove a MongoDB user from an authentication database. Requires confirm: true.",
    sampleArgs: { username: "app_service", authDb: "admin", confirm: true },
  },
  {
    name: "list_roles",
    category: "security",
    access: "read",
    title: "List Roles",
    description: "List built-in and custom MongoDB roles for a database.",
    sampleArgs: { dbName: "admin", showBuiltin: true },
  },
];

function okJson(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errText(err: unknown) {
  const msg = (err instanceof Error ? err.message : String(err)).replace(
    /mongodb(?:\+srv)?:\/\/[^@\s]+@/gi,
    "mongodb://***:***@"
  );
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: `Error: ${msg}` }],
  };
}

const RoleInputSchema = z.object({
  role: z.string().min(1).describe("MongoDB role name, e.g. read, readWrite, dbAdmin, userAdmin"),
  db: z.string().min(1).describe("Database where the role applies"),
});

export function createMongoPilotMcpServer(options?: {
  clusterId?: string | null;
  readOnly?: boolean;
}): McpServer {
  const clusterId = options?.clusterId || null;
  const auditClusterId = clusterId || "primary";
  const readOnly = options?.readOnly ?? isMcpReadOnly();
  const destructiveAllowed = !readOnly && isDestructiveAllowed();

  const server = new McpServer({
    name: "mongopilot",
    version: "1.0.0",
  });

  // --- Resources ---
  server.registerResource(
    "cluster-overview",
    "mongopilot://cluster/overview",
    {
      title: "MongoDB Cluster Overview",
      description: "Live cluster status, version, metrics, and sanitized endpoint metadata.",
      mimeType: "application/json",
    },
    async (uri) => {
      const data = await getClusterOverview(clusterId);
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.registerResource(
    "databases",
    "mongopilot://databases",
    {
      title: "MongoDB Databases",
      description: "All databases with collection counts and disk usage.",
      mimeType: "application/json",
    },
    async (uri) => {
      const data = await listDatabasesInfo(clusterId);
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  // --- Read Tools (always registered) ---
  server.registerTool(
    "cluster_status",
    {
      title: "Cluster Status",
      description: "Inspect MongoDB ping latency, server version, topology, connections, memory, and storage summary.",
      inputSchema: {
        clusterId: z.string().optional().describe("Optional configured cluster ID"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ clusterId: cid }) => {
      try {
        return okJson(await getClusterOverview(cid ?? clusterId));
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "list_databases",
    {
      title: "List Databases",
      description: "List all databases with collection counts, object counts, and disk usage.",
      inputSchema: {
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ clusterId: cid }) => {
      try {
        return okJson({ databases: await listDatabasesInfo(cid ?? clusterId) });
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "list_collections",
    {
      title: "List Collections",
      description: "List all collections and views in a database with document counts and storage stats.",
      inputSchema: {
        dbName: z.string().min(1),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ dbName, clusterId: cid }) => {
      try {
        return okJson({ collections: await listCollectionsInfo({ clusterId: cid ?? clusterId, dbName }) });
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "collection_stats",
    {
      title: "Collection Stats & Schema",
      description: "Return $collStats storage metrics and inferred field types sampled from documents.",
      inputSchema: {
        dbName: z.string().min(1),
        collectionName: z.string().min(1),
        sampleSize: z.number().int().min(1).max(250).optional(),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ dbName, collectionName, sampleSize, clusterId: cid }) => {
      try {
        return okJson(
          await getCollectionStatsAndSchema({
            clusterId: cid ?? clusterId,
            dbName,
            collectionName,
            sampleSize,
          })
        );
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "find_documents",
    {
      title: "Find Documents",
      description: "Query documents using MongoDB filter, projection, sort, skip, and limit (max 100).",
      inputSchema: {
        dbName: z.string().min(1),
        collectionName: z.string().min(1),
        filter: z.record(z.string(), z.unknown()).optional(),
        projection: z.record(z.string(), z.unknown()).optional(),
        sort: z.record(z.string(), z.unknown()).optional(),
        skip: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        return okJson(
          await findDocumentsInCollection({
            ...args,
            clusterId: args.clusterId ?? clusterId,
          })
        );
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "count_documents",
    {
      title: "Count Documents",
      description: "Count documents in a collection matching an optional filter.",
      inputSchema: {
        dbName: z.string().min(1),
        collectionName: z.string().min(1),
        filter: z.record(z.string(), z.unknown()).optional(),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        return okJson(
          await countDocumentsInCollection({
            ...args,
            clusterId: args.clusterId ?? clusterId,
          })
        );
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "aggregate_collection",
    {
      title: "Aggregate Collection",
      description: "Run a read-only aggregation pipeline ($out and $merge stages are blocked).",
      inputSchema: {
        dbName: z.string().min(1),
        collectionName: z.string().min(1),
        pipeline: z.array(z.record(z.string(), z.unknown())),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        return okJson(
          await aggregateCollectionPipeline({
            ...args,
            clusterId: args.clusterId ?? clusterId,
            allowWriteStages: false,
          })
        );
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "list_indexes",
    {
      title: "List Indexes",
      description: "List all indexes defined on a collection.",
      inputSchema: {
        dbName: z.string().min(1),
        collectionName: z.string().min(1),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        return okJson({
          indexes: await listIndexesInCollection({
            ...args,
            clusterId: args.clusterId ?? clusterId,
          }),
        });
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "list_users",
    {
      title: "List Database Users",
      description: "List MongoDB users and their roles (credentials are never returned).",
      inputSchema: {
        authDb: z.string().optional(),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ authDb, clusterId: cid }) => {
      try {
        return okJson(await listMongoUsers({ clusterId: cid ?? clusterId, authDb }));
      } catch (err) {
        return errText(err);
      }
    }
  );

  server.registerTool(
    "list_roles",
    {
      title: "List Roles",
      description: "List built-in and custom MongoDB roles for a database.",
      inputSchema: {
        dbName: z.string().optional(),
        showBuiltin: z.boolean().optional(),
        clusterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ dbName, showBuiltin, clusterId: cid }) => {
      try {
        return okJson({
          roles: await listMongoRoles({
            clusterId: cid ?? clusterId,
            dbName,
            showBuiltin,
          }),
        });
      } catch (err) {
        return errText(err);
      }
    }
  );

  // --- Write Tools (omitted when MCP_READ_ONLY=true) ---
  if (!readOnly) {
    server.registerTool(
      "create_database",
      {
        title: "Create Database",
        description: "Create a new database along with an initial collection so MongoDB persists it.",
        inputSchema: {
          dbName: z.string().min(1).max(63),
          initialCollection: z.string().min(1).max(120).default("init"),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await createDatabaseWithCollection({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "database.create",
            target: `${res.dbName}.${res.initialCollection}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP created database "${res.dbName}" with collection "${res.initialCollection}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "create_collection",
      {
        title: "Create Collection",
        description: "Create a standard, capped, or time-series collection inside a database.",
        inputSchema: {
          dbName: z.string().min(1).max(63),
          collectionName: z.string().min(1).max(120),
          capped: z.boolean().optional(),
          sizeBytes: z.number().int().positive().optional(),
          maxDocs: z.number().int().positive().optional(),
          timeField: z.string().optional(),
          metaField: z.string().optional(),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await createCollectionInDb({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "collection.create",
            target: `${res.dbName}.${res.collectionName}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP created collection "${res.dbName}.${res.collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "insert_document",
      {
        title: "Insert Document",
        description: "Insert a single JSON/EJSON document into a collection.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          document: z.record(z.string(), z.unknown()),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await insertDocumentInCollection({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "document.insert",
            target: `${res.dbName}.${res.collectionName}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP inserted document into "${res.dbName}.${res.collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "update_documents",
      {
        title: "Update Documents",
        description: "Update one or multiple documents matching a non-empty filter.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          filter: z.record(z.string(), z.unknown()),
          update: z.record(z.string(), z.unknown()),
          many: z.boolean().optional(),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await replaceOrUpdateDocument({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "document.update",
            target: `${args.dbName}.${args.collectionName}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP updated ${res.modifiedCount} document(s) in "${args.dbName}.${args.collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "create_index",
      {
        title: "Create Index",
        description: "Create an index with optional unique, sparse, name, or expireAfterSeconds.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          keys: z.record(z.string(), z.unknown()),
          name: z.string().optional(),
          unique: z.boolean().optional(),
          sparse: z.boolean().optional(),
          expireAfterSeconds: z.number().nonnegative().optional(),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await createIndexInCollection({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "index.create",
            target: `${res.dbName}.${res.collectionName}:${res.indexName}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP created index "${res.indexName}" on "${res.dbName}.${res.collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "create_user",
      {
        title: "Create Database User",
        description: "Create a MongoDB user with scoped roles (password is redacted from logs).",
        inputSchema: {
          username: z.string().min(1).max(128),
          password: z.string().min(8).max(256),
          authDb: z.string().min(1).max(63).default("admin"),
          roles: z.array(RoleInputSchema).min(1),
          description: z.string().max(240).optional(),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await createMongoUser({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "user.create",
            target: `${res.db}.${res.user}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP created database user "${res.user}" in "${res.db}".`,
            metadata: { roles: res.roles },
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "update_user",
      {
        title: "Update Database User",
        description: "Rotate a MongoDB user's password and/or update assigned roles.",
        inputSchema: {
          username: z.string().min(1).max(128),
          authDb: z.string().min(1).max(63).default("admin"),
          password: z.string().min(8).max(256).optional(),
          roles: z.array(RoleInputSchema).min(1).optional(),
          description: z.string().max(240).optional(),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => {
        const cid = args.clusterId ?? auditClusterId;
        try {
          const res = await updateMongoUser({ ...args, clusterId: cid });
          await recordAudit({
            actor: "mcp",
            action: "user.update",
            target: `${res.db}.${res.user}`,
            clusterId: cid,
            status: "ok",
            summary: `MCP updated database user "${res.user}" in "${res.db}".`,
            metadata: { passwordUpdated: res.passwordUpdated, roles: res.roles },
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );
  }

  // --- Destructive Tools (omitted when readOnly OR ALLOW_DESTRUCTIVE_ACTIONS=false) ---
  if (destructiveAllowed) {
    server.registerTool(
      "drop_database",
      {
        title: "Drop Database",
        description: "Permanently drop a non-system database. Requires confirm: true.",
        inputSchema: {
          dbName: z.string().min(1),
          confirm: z.literal(true).describe("Must be true to confirm permanent database deletion."),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ dbName, clusterId: cid }) => {
        const targetCluster = cid ?? auditClusterId;
        try {
          const res = await dropDatabaseByName({ clusterId: targetCluster, dbName });
          await recordAudit({
            actor: "mcp",
            action: "database.drop",
            target: res.dbName,
            clusterId: targetCluster,
            status: "ok",
            summary: `MCP dropped database "${res.dbName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "drop_collection",
      {
        title: "Drop Collection",
        description: "Permanently drop a collection. Requires confirm: true.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          confirm: z.literal(true),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ dbName, collectionName, clusterId: cid }) => {
        const targetCluster = cid ?? auditClusterId;
        try {
          const res = await dropCollectionInDb({
            clusterId: targetCluster,
            dbName,
            collectionName,
          });
          await recordAudit({
            actor: "mcp",
            action: "collection.drop",
            target: `${res.dbName}.${res.collectionName}`,
            clusterId: targetCluster,
            status: "ok",
            summary: `MCP dropped collection "${res.dbName}.${res.collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "delete_documents",
      {
        title: "Delete Documents",
        description: "Delete one or multiple documents matching a non-empty filter. Requires confirm: true.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          filter: z.record(z.string(), z.unknown()),
          many: z.boolean().optional(),
          confirm: z.literal(true),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ dbName, collectionName, filter, many, clusterId: cid }) => {
        const targetCluster = cid ?? auditClusterId;
        try {
          const res = await deleteDocumentsInCollection({
            clusterId: targetCluster,
            dbName,
            collectionName,
            filter,
            many,
          });
          await recordAudit({
            actor: "mcp",
            action: "document.delete",
            target: `${dbName}.${collectionName}`,
            clusterId: targetCluster,
            status: "ok",
            summary: `MCP deleted ${res.deletedCount} document(s) from "${dbName}.${collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "drop_index",
      {
        title: "Drop Index",
        description: "Drop a non-default index from a collection. Requires confirm: true.",
        inputSchema: {
          dbName: z.string().min(1),
          collectionName: z.string().min(1),
          indexName: z.string().min(1),
          confirm: z.literal(true),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ dbName, collectionName, indexName, clusterId: cid }) => {
        const targetCluster = cid ?? auditClusterId;
        try {
          const res = await dropIndexInCollection({
            clusterId: targetCluster,
            dbName,
            collectionName,
            indexName,
          });
          await recordAudit({
            actor: "mcp",
            action: "index.drop",
            target: `${dbName}.${collectionName}:${indexName}`,
            clusterId: targetCluster,
            status: "ok",
            summary: `MCP dropped index "${indexName}" from "${dbName}.${collectionName}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );

    server.registerTool(
      "drop_user",
      {
        title: "Drop Database User",
        description: "Remove a MongoDB user from an authentication database. Requires confirm: true.",
        inputSchema: {
          username: z.string().min(1),
          authDb: z.string().min(1).default("admin"),
          confirm: z.literal(true),
          clusterId: z.string().optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ username, authDb, clusterId: cid }) => {
        const targetCluster = cid ?? auditClusterId;
        try {
          const res = await dropMongoUser({ clusterId: targetCluster, username, authDb });
          await recordAudit({
            actor: "mcp",
            action: "user.drop",
            target: `${res.db}.${res.user}`,
            clusterId: targetCluster,
            status: "ok",
            summary: `MCP dropped database user "${res.user}" from "${res.db}".`,
          });
          return okJson(res);
        } catch (err) {
          return errText(err);
        }
      }
    );
  }

  return server;
}
