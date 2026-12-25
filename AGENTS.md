# AGENTS.md — MongoPilot Guide for AI Agents

MongoPilot is a self-hosted, Atlas-style MongoDB control plane built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, the official **MongoDB Node.js Driver v8**, and the official **Model Context Protocol SDK (`@modelcontextprotocol/sdk`)**.

This file is the canonical reference for AI coding agents cloning, extending, deploying, or connecting to this repository.

## Quick Architecture Map

- `src/app/login/page.tsx` — Split-screen admin authentication page.
- `src/app/(console)/layout.tsx` — Authenticated console wrapper (server-side JWT check via `jose`).
- `src/app/(console)/page.tsx` — Cluster overview dashboard (KPIs, storage chart, ops mix, security posture).
- `src/app/(console)/databases/page.tsx` — List, create, and drop databases.
- `src/app/(console)/databases/[db]/page.tsx` — List, create (standard/capped/time-series), and drop collections.
- `src/app/(console)/databases/[db]/[collection]/page.tsx` — Documents (EJSON find/CRUD), Indexes, Aggregation (read-only), and Schema analyzer (`$collStats`).
- `src/app/(console)/users/page.tsx` — MongoDB user CRUD, strong password generator, multi-role assignment, URI template copy.
- `src/app/(console)/roles/page.tsx` — Built-in & custom MongoDB role inspection/management.
- `src/app/(console)/mcp/page.tsx` — MCP client snippets, live tool registry, and in-browser JSON-RPC playground.
- `src/app/(console)/connections/page.tsx` — Sanitized cluster diagnostics and multi-cluster env configuration guide.
- `src/app/(console)/audit/page.tsx` — Redacted mutation audit log for both `ui` and `mcp` actors.
- `src/app/api/mcp/route.ts` — Stateless Streamable HTTP MCP server endpoint (`POST`, `GET`, `DELETE`).
- `src/app/api/mcp/info/route.ts` — Authenticated metadata & tool catalog for `/mcp` UI (never returns `MCP_API_KEY`).
- `src/app/api/health/route.ts` — Public liveness endpoint returning setup flags only (no secrets/URIs).
- `src/app/llms.txt/route.ts` — Dynamic machine-readable overview for LLM agents.
- `src/lib/config.ts` — Environment variable parsing and multi-cluster descriptor registry.
- `src/lib/auth.ts` — HS256 JWT sessions (`jose`), timing-safe credential & Bearer key verification, `scrypt` password hash verification, login rate limiting.
- `src/lib/mongodb.ts` — Pooled `MongoClient` cache keyed by cluster ID (safe on Vercel Fluid Compute).
- `src/lib/ejson.ts` — Extended JSON (`BSON.EJSON`) parsing, serialization, and type labeling.
- `src/lib/mongo-ops.ts` — Single shared domain layer for ALL REST API routes and MCP tools.
- `src/lib/mcp-server.ts` — `MCP_TOOL_CATALOG` and `createMongoPilotMcpServer()` using `registerTool` / `registerResource`.
- `src/lib/audit.ts` — Redacted mutation audit ring buffer + optional MongoDB persistence (`AUDIT_DB_NAME`).
- `src/proxy.ts` — Next.js 16 optimistic session-cookie redirect proxy (replaces legacy `middleware.ts`).
- `scripts/mcp-stdio.mjs` — Zero-dependency stdio-to-Streamable-HTTP bridge for stdio-only MCP clients.
- `scripts/hash-password.mjs` — Generates `scrypt$<salt>$<hash>` values for `ADMIN_PASSWORD_HASH`.
- `scripts/scan-secrets.mjs` — Pre-commit/CI scanner checking for leaked keys, tokens, personal paths, or non-placeholder MongoDB URIs.
- `vercel.ts` — Typed Vercel project configuration using `@vercel/config/v1`.
- `Dockerfile` & `docker-compose.yml` — Self-hosted homelab deployment option.

## Commands

```bash
npm ci                 # Install exact dependencies
npm run dev            # Start local Next.js dev server on http://localhost:3000
npm run typecheck      # Run TypeScript strict check (tsc --noEmit)
npm run lint           # Run ESLint
npm test               # Run unit tests via tsx + node:test
npm run build          # Production standalone build
npm run scan:secrets   # Scan repo for accidental secrets or personal info
npm run hash-password  # Generate ADMIN_PASSWORD_HASH using scrypt
```

## Required Environment Variables

See `.env.example` and `docs/VERCEL_DEPLOY.md`:
- `MONGODB_URI` (Secret) — Authenticated MongoDB connection string.
- `ADMIN_USERNAME` (Config) — Console login username.
- `ADMIN_PASSWORD` **or** `ADMIN_PASSWORD_HASH` (Secret) — Console login password or `scrypt$<salt>$<hash>`.
- `SESSION_SECRET` (Secret) — Random 32+ byte secret (`openssl rand -hex 32`).
- `MCP_API_KEY` (Secret) — Random 32+ byte Bearer token for `/api/mcp` (`openssl rand -hex 32`).

Optional variables: `MONGODB_CLUSTER_LABEL`, `MONGODB_DEFAULT_DB`, `MONGODB_CLUSTERS`, `MCP_ENABLED`, `MCP_READ_ONLY`, `ALLOW_DESTRUCTIVE_ACTIONS`, `AUDIT_DB_NAME`, `APP_BASE_URL`, `LOGIN_COOKIE_SECURE`.

## Conventions & Hard Security Invariants

1. **Never expose secrets to client code.** Never add `NEXT_PUBLIC_*` for credentials, URIs, or API keys. Always scrub URIs via `sanitizeMongoUri()` and `jsonError()`.
2. **Fail closed.** Missing auth env vars return `503`; missing/invalid sessions return `401`. Never add default fallback passwords.
3. **Share domain logic in `src/lib/mongo-ops.ts`.** When adding a new MongoDB operation, implement it once in `mongo-ops.ts`, then wire it into both `src/app/api/...` and `src/lib/mcp-server.ts` (plus `MCP_TOOL_CATALOG`).
4. **Destructive guardrails.** Every destructive MCP tool (`drop_*`, `delete_*`) MUST require `confirm: z.literal(true)`, refuse empty filters, block protected system DBs (`admin`, `local`, `config`), and be omitted when `MCP_READ_ONLY=true` or `ALLOW_DESTRUCTIVE_ACTIONS=false`.
5. **Next.js 16 runtime rules.** Use the default Node.js runtime (Fluid Compute). Do NOT add `export const runtime = "edge"`. Read version-matched docs under `node_modules/next/dist/docs/` before modifying Next.js APIs.
6. **MongoDB Driver v8 rules.** Do not use removed v5 helpers (`addUser`, `collStats`). Use `db.command({ createUser/updateUser/dropUser/usersInfo/rolesInfo })` and the `$collStats` aggregation stage.
7. **Always run `recordAudit()`** on mutations (with `actor: "ui"` or `actor: "mcp"`). Never pass passwords or tokens into audit metadata (redaction is also enforced automatically).
8. **No personal data.** Keep all docs, examples, tests, and fixtures strictly generic (`mongo.example.com`, `your-app.vercel.app`, `change-me-...`).

## Extending MongoPilot with a New MCP Tool

1. Add the operation function in `src/lib/mongo-ops.ts` with input validation.
2. Add an entry in `MCP_TOOL_CATALOG` in `src/lib/mcp-server.ts` with accurate `access` (`"read" | "write" | "destructive"`).
3. Register the tool in `createMongoPilotMcpServer()` inside the matching access block (`read` always, `write` inside `if (!readOnly)`, `destructive` inside `if (destructiveAllowed)` with `confirm: z.literal(true)`).
4. Add/update unit tests in `tests/core.test.ts` and document the tool in `docs/MCP_GUIDE.md`.
5. Run `npm run typecheck && npm run lint && npm test && npm run build && npm run scan:secrets`.
