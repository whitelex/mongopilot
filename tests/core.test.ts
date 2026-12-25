import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  buildConnectionUriTemplate,
  hasMongoCredentials,
  hasMongoTls,
  sanitizeMongoUri,
} from "../src/lib/utils";
import {
  assertSafeCollectionName,
  assertSafeDbName,
  assertSafeUsername,
} from "../src/lib/mongo-ops";
import { parseEjsonArray, parseEjsonDocument, serializeEjson } from "../src/lib/ejson";
import {
  createSessionToken,
  verifyPasswordAgainstHash,
  verifySessionToken,
} from "../src/lib/auth";
import { createMongoPilotMcpServer, MCP_TOOL_CATALOG } from "../src/lib/mcp-server";

describe("URI sanitization and connection helpers", () => {
  it("strips credentials from mongodb URIs", () => {
    const raw = "mongodb://alice:super-secret@mongo.example.com:27017/app?authSource=admin&tls=true";
    const clean = sanitizeMongoUri(raw);
    assert.equal(clean.includes("alice"), false);
    assert.equal(clean.includes("super-secret"), false);
    assert.equal(clean, "mongodb://***:***@mongo.example.com:27017/app?authSource=admin&tls=true");
  });

  it("handles mongodb+srv URIs and detects TLS & credentials", () => {
    const srv = "mongodb+srv://app:pass@cluster.example.net/mydb";
    assert.equal(hasMongoTls(srv), true);
    assert.equal(hasMongoCredentials(srv), true);
    assert.equal(sanitizeMongoUri(srv), "mongodb+srv://***:***@cluster.example.net/mydb");
  });

  it("builds safe placeholder URI templates", () => {
    const uri = buildConnectionUriTemplate({
      username: "svc_user",
      authDb: "admin",
      host: "mongo.example.com:27017",
      tls: true,
    });
    assert.match(uri, /svc_user:<PASSWORD>@mongo\.example\.com:27017/);
    assert.match(uri, /tls=true/);
  });
});

describe("MongoDB identifier guards", () => {
  it("accepts valid database, collection, and usernames", () => {
    assert.equal(assertSafeDbName("my_app_db"), "my_app_db");
    assert.equal(assertSafeCollectionName("events_v2"), "events_v2");
    assert.equal(assertSafeUsername("app_service"), "app_service");
  });

  it("rejects invalid database names", () => {
    assert.throws(() => assertSafeDbName("bad/name"));
    assert.throws(() => assertSafeDbName("has space"));
    assert.throws(() => assertSafeDbName("dot.name"));
    assert.throws(() => assertSafeDbName(""));
  });

  it("rejects unsafe collection names", () => {
    assert.throws(() => assertSafeCollectionName("$cmd"));
    assert.throws(() => assertSafeCollectionName(""));
  });
});

describe("EJSON helpers", () => {
  it("parses EJSON objects and aggregation arrays", () => {
    const doc = parseEjsonDocument('{"count": 42, "active": true}');
    assert.equal(doc.count, 42);
    assert.equal(doc.active, true);

    const stages = parseEjsonArray('[{"$match": {"active": true}}, {"$limit": 5}]');
    assert.equal(stages.length, 2);
  });

  it("rejects non-object EJSON documents", () => {
    assert.throws(() => parseEjsonDocument("[1,2,3]"));
    assert.throws(() => parseEjsonArray('{"not":"array"}'));
  });

  it("serializes BSON values to relaxed JSON", () => {
    const out = serializeEjson({ ok: true, n: 10 }) as { ok: boolean; n: number };
    assert.equal(out.ok, true);
    assert.equal(out.n, 10);
  });
});

describe("Auth crypto helpers", () => {
  it("verifies scrypt password hashes with timing-safe comparison", () => {
    const salt = crypto.randomBytes(16).toString("hex");
    const pwd = "correct-horse-battery-staple";
    const hash = crypto.scryptSync(pwd, salt, 64).toString("hex");
    const stored = `scrypt$${salt}$${hash}`;

    assert.equal(verifyPasswordAgainstHash(pwd, stored), true);
    assert.equal(verifyPasswordAgainstHash("wrong-password", stored), false);
    assert.equal(verifyPasswordAgainstHash(pwd, "invalid-format"), false);
  });

  it("signs and verifies JWT session tokens", async () => {
    process.env.ADMIN_USERNAME = "testadmin";
    process.env.ADMIN_PASSWORD = "test-strong-password";
    process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");

    const token = await createSessionToken("testadmin");
    const payload = await verifySessionToken(token);
    assert.ok(payload);
    assert.equal(payload.sub, "testadmin");
    assert.equal(payload.role, "admin");

    assert.equal(await verifySessionToken("tampered.token.value"), null);
  });
});

describe("MCP server tool registration & read-only guardrails", () => {
  it("catalog has unique tool names across read, write, and destructive levels", () => {
    const names = MCP_TOOL_CATALOG.map((t) => t.name);
    assert.equal(new Set(names).size, names.length);
    assert.equal(names.length, 22);
    assert.ok(MCP_TOOL_CATALOG.some((t) => t.access === "read"));
    assert.ok(MCP_TOOL_CATALOG.some((t) => t.access === "write"));
    assert.ok(MCP_TOOL_CATALOG.some((t) => t.access === "destructive"));
  });

  it("creates read-only and read-write MCP servers cleanly", () => {
    const roServer = createMongoPilotMcpServer({ readOnly: true });
    const rwServer = createMongoPilotMcpServer({ readOnly: false });

    const roTools = Object.keys(
      (roServer as unknown as { _registeredTools: Record<string, unknown> })._registeredTools
    );
    const rwTools = Object.keys(
      (rwServer as unknown as { _registeredTools: Record<string, unknown> })._registeredTools
    );

    assert.equal(roTools.includes("list_databases"), true);
    assert.equal(roTools.includes("create_user"), false);
    assert.equal(roTools.includes("drop_database"), false);
    assert.equal(roTools.length, 10);

    assert.equal(rwTools.includes("create_user"), true);
    assert.equal(rwTools.includes("drop_database"), true);
    assert.equal(rwTools.length, 22);
  });
});
