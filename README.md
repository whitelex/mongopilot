# MongoPilot

**Self-hosted, Atlas-style MongoDB control plane with a built-in Model Context Protocol (MCP) server for AI agents.**

Manage databases, collections, documents, indexes, aggregations, schema profiles, users, and custom roles from a clean web console — and expose safe, Bearer-authenticated MCP tools straight to Cursor, Claude Desktop, Claude Code, VS Code, or custom agents.

- **Privacy-first:** Zero telemetry, zero hardcoded credentials, sanitized connection strings, and automated secret scanning in CI.
- **Deploy anywhere:** Ready for **Vercel** (`vercel.ts` + Fluid Compute) or **homelab Docker Compose** (`Dockerfile` + `docker-compose.yml`).
- **Agent-readable:** Ships with [`AGENTS.md`](./AGENTS.md), [`CLAUDE.md`](./CLAUDE.md), [`llms.txt`](./llms.txt), dynamic `/llms.txt`, and complete MCP specs in [`docs/MCP_GUIDE.md`](./docs/MCP_GUIDE.md).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fwhitelex%2Fmongopilot&project-name=mongopilot&repository-name=mongopilot&env=MONGODB_URI,ADMIN_USERNAME,ADMIN_PASSWORD,SESSION_SECRET,MCP_API_KEY&envDescription=Configure%20your%20MongoDB%20URI%2C%20admin%20console%20credentials%2C%20session%20signing%20secret%2C%20and%20MCP%20Bearer%20API%20key.&envLink=https%3A%2F%2Fgithub.com%2Fwhitelex%2Fmongopilot%2Fblob%2Fmain%2Fdocs%2FVERCEL_DEPLOY.md)

---

## Features

- **Atlas-Style Overview Dashboard:** Live ping latency, MongoDB version, topology, uptime, connections, resident memory, operation counters mix, database storage distribution chart, and security posture checks.
- **Database & Collection Explorer:** Create/drop databases (with initial collection), create standard / capped / time-series collections, typed-name confirmation dialogs for destructive actions.
- **Document Studio (Extended JSON):** Filter, sort, paginate, insert, edit, copy, and delete documents with full EJSON support (`$oid`, `$date`, etc.), index manager (unique, sparse, TTL), read-only aggregation runner, and `$collStats` + sampled schema analyzer.
- **Database Users & Roles:** Create, edit, rotate passwords (built-in CSPRNG password generator), assign multiple least-privilege roles across databases, copy connection URI templates, and inspect/create/drop custom roles.
- **Built-in MCP Server (`/api/mcp`):** 22 typed Zod-validated tools + 2 MCP resources over stateless Streamable HTTP, protected by `Authorization: Bearer <MCP_API_KEY>`, optional `MCP_READ_ONLY=true` mode, explicit `confirm: true` guardrails on destructive tools, in-browser playground, and copy-ready configs for popular AI clients.
- **Audit Log & Multi-Cluster Support:** Track UI and MCP mutations (with automatic secret redaction) and optionally switch between multiple named clusters via `MONGODB_CLUSTERS`.
- **Light & Dark Themes:** Deep forest Atlas sidebar paired with crisp light or dark workspaces.

---

## Quick Start (Local Development)

Requires **Node.js 22.24+** (Node 24 or 26 recommended).

```bash
git clone https://github.com/whitelex/mongopilot.git
cd mongopilot
npm ci
cp .env.example .env.local
```

Fill in `.env.local` with your own strong values (generate secrets with `openssl rand -hex 32`), then run:

```bash
npm run dev
```

Open `http://localhost:3000` and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`).

---

## Deploy to Vercel

1. Click **Deploy with Vercel** above or import the repo at [vercel.com/new](https://vercel.com/new).
2. Add the required environment variables (see full guide in [`docs/VERCEL_DEPLOY.md`](./docs/VERCEL_DEPLOY.md)):

| Variable | Required | Type | Description |
| --- | --- | --- | --- |
| `MONGODB_URI` | Yes | Secret | Authenticated MongoDB connection string (TLS recommended) |
| `ADMIN_USERNAME` | Yes | Config | Admin login username |
| `ADMIN_PASSWORD` | Yes* | Secret | Admin login password (*or use `ADMIN_PASSWORD_HASH`) |
| `SESSION_SECRET` | Yes | Secret | 32+ byte random hex string for JWT session cookies |
| `MCP_API_KEY` | Yes | Secret | 32+ byte random hex Bearer token for `/api/mcp` |
| `MONGODB_CLUSTER_LABEL` | No | Config | Display label (default: `Homelab Cluster`) |
| `MONGODB_DEFAULT_DB` | No | Config | Default DB for URI templates (default: `admin`) |
| `MONGODB_CLUSTERS` | No | Config | JSON array referencing env var names for multi-cluster mode |
| `MCP_ENABLED` | No | Config | Enable/disable `/api/mcp` (default: `true`) |
| `MCP_READ_ONLY` | No | Config | Expose only read-only MCP tools (default: `false`) |
| `ALLOW_DESTRUCTIVE_ACTIONS` | No | Config | Block drop/delete actions globally when `false` |
| `AUDIT_DB_NAME` | No | Config | Optional DB name to persist redacted audit logs |
| `APP_BASE_URL` | No | Config | Public base URL for MCP config snippets |

> **Homelab Networking Tip:** Vercel cannot reach private LAN IPs (`192.168.x.x` / `localhost`). Read [`docs/HOMELAB_NETWORKING.md`](./docs/HOMELAB_NETWORKING.md) for safe TLS tunneling or self-hosting via Docker Compose.

---

## Self-Host on a Homelab (Docker Compose)

```bash
cp .env.example .env
# Edit .env with strong random passwords and secrets
docker compose up -d --build
```

MongoPilot listens on `http://127.0.0.1:3000` so you can front it cleanly with Caddy, Traefik, Tailscale, or Cloudflare Tunnel + Access.

---

## Connecting AI Agents via MCP

Remote Streamable HTTP endpoint:

```json
{
  "mcpServers": {
    "mongopilot": {
      "url": "https://your-app.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_MCP_API_KEY>"
      }
    }
  }
}
```

For stdio-only clients (such as Claude Desktop), use the bundled bridge script [`scripts/mcp-stdio.mjs`](./scripts/mcp-stdio.mjs):

```json
{
  "mcpServers": {
    "mongopilot": {
      "command": "node",
      "args": ["/path/to/mongopilot/scripts/mcp-stdio.mjs"],
      "env": {
        "MONGOPILOT_URL": "https://your-app.vercel.app",
        "MONGOPILOT_API_KEY": "<YOUR_MCP_API_KEY>"
      }
    }
  }
}
```

Full tool reference, read-only mode details, and `curl` tests live in [`docs/MCP_GUIDE.md`](./docs/MCP_GUIDE.md).

---

## Documentation for Humans & AI Agents

- [`AGENTS.md`](./AGENTS.md) — Canonical repository map, conventions, invariants, and extension instructions for AI agents.
- [`CLAUDE.md`](./CLAUDE.md) — Direct import pointing to `@AGENTS.md`.
- [`llms.txt`](./llms.txt) — Concise machine-readable repository overview (also served live at `/llms.txt`).
- [`docs/VERCEL_DEPLOY.md`](./docs/VERCEL_DEPLOY.md) — Complete Vercel deployment & environment variable reference.
- [`docs/HOMELAB_NETWORKING.md`](./docs/HOMELAB_NETWORKING.md) — Safe connectivity patterns for homelab MongoDB instances.
- [`docs/MCP_GUIDE.md`](./docs/MCP_GUIDE.md) — MCP endpoint spec, 22-tool catalog, and client configs.
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — System diagram and security design notes.

---

## Verification & Quality Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run scan:secrets
```

## Security Policy

- Never commit `.env`, `.env.local`, certificates, or real MongoDB URIs.
- Never expose unauthenticated MongoDB port `27017` to the public internet.
- Set `MCP_READ_ONLY=true` whenever AI agents only need to inspect schemas or query data.
- Report security issues via GitHub Issues (without posting live credentials or private hostnames).

## License

MIT — see [`LICENSE`](./LICENSE).
