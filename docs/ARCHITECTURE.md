# Architecture Overview

MongoPilot separates UI rendering, authentication, MongoDB driver pooling, and MCP protocol handling into clean, shared modules so both human admins and AI agents operate under identical validation and audit rules.

```mermaid
flowchart LR
    Browser["Web Browser (Atlas-style UI)"] --> Proxy["src/proxy.ts (Session Cookie Gate)"]
    Proxy --> Console["App Router Pages & REST API (/api/*)"]
    Agent["AI Agent / IDE (Cursor, Claude, VS Code)"] -->|"Bearer MCP_API_KEY"| McpRoute["/api/mcp (Streamable HTTP)"]
    Desktop["Stdio MCP Client (Claude Desktop)"] --> Bridge["scripts/mcp-stdio.mjs"] --> McpRoute
    Console --> Auth["src/lib/auth.ts (JWT + timingSafeEqual)"]
    McpRoute --> Auth
    Console --> Ops["src/lib/mongo-ops.ts (Validation + EJSON)"]
    McpRoute --> McpServer["src/lib/mcp-server.ts (Zod + RO/Destructive Guards)"]
    McpServer --> Ops
    Ops --> Pool["src/lib/mongodb.ts (Pooled MongoClient Cache)"]
    Ops --> Audit["src/lib/audit.ts (Redacted Memory / Optional DB)"]
    Pool --> Mongo["Self-Hosted MongoDB Server"]
```

## Key Design Decisions

1. **Zero external auth database**: Admin sign-in uses server-only env vars (`ADMIN_USERNAME`, `ADMIN_PASSWORD` or `scrypt` `ADMIN_PASSWORD_HASH`, `SESSION_SECRET`) with signed HS256 JWT `HttpOnly` cookies via `jose`.
2. **Fluid Compute safe connection pooling**: `src/lib/mongodb.ts` caches `MongoClient` promises per cluster ID on `globalThis` with short serverless-friendly timeouts (`serverSelectionTimeoutMS: 5000`, `maxPoolSize: 8`).
3. **Stateless MCP transport**: `/api/mcp` instantiates `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })` per request so horizontal serverless scaling requires no sticky memory.
4. **Dual-layer privacy protection**:
   - Browser responses pass through `sanitizeMongoUri()` and `jsonError()`.
   - `MCP_API_KEY` is never returned by any endpoint or rendered in client bundles.
   - Audit records automatically redact keys matching `password`, `pwd`, `secret`, `token`, `apiKey`, `uri`, or `authorization`.
5. **EJSON fidelity**: `src/lib/ejson.ts` preserves MongoDB BSON types (`ObjectId`, `Date`, `Int64`, `Decimal128`, `UUID`, `Binary`) cleanly across web forms, REST payloads, and MCP JSON-RPC responses.
6. **In-browser MCP playground security**: Same-origin requests with a valid `HttpOnly` admin session cookie can invoke `/api/mcp` directly from `/mcp` without ever leaking `MCP_API_KEY` to JavaScript.
