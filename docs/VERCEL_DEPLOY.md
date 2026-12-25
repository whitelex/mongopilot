# Deploying MongoPilot to Vercel

MongoPilot runs natively on **Vercel** using the default Node.js runtime (Fluid Compute) with zero database requirements beyond your target MongoDB server.

> **Important homelab note:** Vercel functions execute on the public cloud and cannot reach private LAN addresses (`192.168.x.x`, `10.x.x.x`, `127.0.0.1`) directly. Read [HOMELAB_NETWORKING.md](./HOMELAB_NETWORKING.md) before deploying if your MongoDB server runs on a home network.

---

## Option 1: One-Click Deploy Button

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fwhitelex%2Fmongopilot&project-name=mongopilot&repository-name=mongopilot&env=MONGODB_URI,ADMIN_USERNAME,ADMIN_PASSWORD,SESSION_SECRET,MCP_API_KEY&envDescription=Configure%20your%20MongoDB%20URI%2C%20admin%20console%20credentials%2C%20session%20signing%20secret%2C%20and%20MCP%20Bearer%20API%20key.&envLink=https%3A%2F%2Fgithub.com%2Fwhitelex%2Fmongopilot%2Fblob%2Fmain%2Fdocs%2FVERCEL_DEPLOY.md)

## Option 2: Vercel Dashboard (Manual Git Import)

1. Fork or import this repository in [vercel.com/new](https://vercel.com/new).
2. Framework Preset is auto-detected as **Next.js** (also declared in `vercel.ts`).
3. Leave Build Command (`npm run build`) and Output Directory at defaults.
4. Choose **Node.js 24.x or 26.x** (Node 22.24+ is required by `mongodb` v8).
5. Add every **Required Environment Variable** from the table below.
6. Click **Deploy**.

## Option 3: Vercel CLI

```bash
npm i -g vercel
vercel link
vercel env add MONGODB_URI production --type secret
vercel env add ADMIN_USERNAME production --type config
vercel env add ADMIN_PASSWORD production --type secret
vercel env add SESSION_SECRET production --type secret
vercel env add MCP_API_KEY production --type secret
vercel --prod
```

*(Tip: use file redirection like `vercel env add SESSION_SECRET production < ./secret.txt` so secret values never stay in shell history.)*

---

## Environment Variables Reference

### Required Variables

| Variable | Vercel Type | Example / Placeholder | Notes |
| --- | --- | --- | --- |
| `MONGODB_URI` | **Secret** | `mongodb://mongopilot_admin:strong-pass@mongo.example.com:27017/admin?authSource=admin&tls=true` | Use an authenticated TLS endpoint. Never expose unauthenticated port `27017`. |
| `ADMIN_USERNAME` | **Config** | `admin` | Username used on `/login`. |
| `ADMIN_PASSWORD` | **Secret** | *(strong 20+ char password)* | Required unless `ADMIN_PASSWORD_HASH` is set instead. |
| `ADMIN_PASSWORD_HASH` | **Secret** | `scrypt$<saltHex>$<hashHex>` | Optional safer alternative to `ADMIN_PASSWORD`. Generate with `npm run hash-password`. |
| `SESSION_SECRET` | **Secret** | *(64-char hex string)* | Signs `HttpOnly` HS256 JWT cookies. Minimum 16 chars (32+ bytes recommended). |
| `MCP_API_KEY` | **Secret** | *(64-char hex string)* | Bearer token required for `/api/mcp`. Minimum 16 chars (32+ bytes recommended). |

### Optional Variables

| Variable | Vercel Type | Default | Description |
| --- | --- | --- | --- |
| `MONGODB_CLUSTER_LABEL` | **Config** | `Homelab Cluster` | Friendly name shown in the sidebar & overview header. |
| `MONGODB_DEFAULT_DB` | **Config** | `admin` | Default database pre-selected in URI templates and fallback user listings. |
| `MONGODB_CLUSTERS` | **Config** | *(unset)* | JSON array mapping cluster IDs to env var names (never inline secrets!). Example: `[{"id":"primary","label":"Primary","uriEnv":"MONGODB_URI"},{"id":"staging","label":"Staging","uriEnv":"MONGODB_URI_STAGING"}]` |
| `MCP_ENABLED` | **Config** | `true` | Set to `false` to disable `/api/mcp` completely (`503`). |
| `MCP_READ_ONLY` | **Config** | `false` | Set to `true` to hide and block all write/destructive MCP tools. Recommended for AI exploration. |
| `ALLOW_DESTRUCTIVE_ACTIONS` | **Config** | `true` | Set to `false` to globally block dropping databases, collections, indexes, users, roles, and deleting documents. |
| `AUDIT_DB_NAME` | **Config** | *(unset)* | Optional database name where redacted mutation audit logs are persisted (`<AUDIT_DB_NAME>.mongopilot_audit`). Leave empty for zero writes to MongoDB (uses bounded in-memory ring buffer). |
| `APP_BASE_URL` | **Config** | *(auto-detected)* | Public URL used in copy-ready MCP config snippets (e.g. `https://your-app.vercel.app`). |
| `LOGIN_COOKIE_SECURE` | **Config** | *(auto)* | Set `true` for HTTPS deployments (auto-enabled on Vercel). Set `false` only for plain HTTP `localhost`. |

---

## Generating Strong Secrets

**macOS / Linux (OpenSSL):**

```bash
openssl rand -hex 32
```

**Windows (PowerShell):**

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run it twice — once for `SESSION_SECRET` and once for `MCP_API_KEY`.

**Optional `ADMIN_PASSWORD_HASH`:**

```bash
npm run hash-password
```

---

## Post-Deploy Verification

1. Check health status (should return `"status": "ready"`):
   ```bash
   curl https://your-app.vercel.app/api/health
   ```
2. Confirm `/api/mcp` rejects unauthenticated calls (`401`):
   ```bash
   curl -i -X POST https://your-app.vercel.app/api/mcp
   ```
3. Confirm `/api/mcp` lists tools with your Bearer key:
   ```bash
   curl -sS -X POST https://your-app.vercel.app/api/mcp \
     -H "Authorization: Bearer <YOUR_MCP_API_KEY>" \
     -H "Content-Type: application/json" \
     -H "Accept: application/json, text/event-stream" \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
   ```
4. Sign in at `https://your-app.vercel.app/login` and verify **Overview**, **Databases**, **Database Users**, and **MCP Connections**.

## Recommended Security Settings for Public Deployments

- Enable **Vercel Deployment Protection** (or strong `ADMIN_PASSWORD_HASH` + long `SESSION_SECRET`).
- Keep `MCP_READ_ONLY=true` unless an AI agent explicitly needs write/user-management access.
- Create a dedicated MongoDB admin user for MongoPilot rather than sharing your root superuser password everywhere.
- Never commit `.env.local` or paste real connection strings into client configs tracked by Git.
