# Homelab Networking Guide

Because MongoDB stores persistent data on your homelab server, you must plan **how MongoPilot reaches port `27017` safely**.

> **Never expose an unauthenticated MongoDB instance directly to the public internet.** Always enable authentication (`security.authorization: enabled`), bind cleanly, use strong passwords, and require TLS for any traffic leaving a trusted private network.

---

## Option A (Simplest & Most Private): Self-Host MongoPilot Inside Your Homelab

If you prefer not to expose MongoDB to the public internet at all, run MongoPilot directly on your homelab server with Docker Compose:

```bash
cp .env.example .env
# Edit .env with strong random values and your homelab MONGODB_URI
docker compose up -d --build
```

Then access MongoPilot privately via:
- LAN reverse proxy (Caddy / Traefik / Nginx Proxy Manager) with HTTPS
- **Tailscale** / **WireGuard** private mesh network
- **Cloudflare Tunnel** (HTTP tunnel to `127.0.0.1:3000` protected by **Cloudflare Access** — MongoDB itself stays 100% private!)

---

## Option B: Deploy MongoPilot on Vercel + Reach Homelab MongoDB Safely

Vercel serverless functions run on the public internet and **cannot** connect to `192.168.x.x`, `10.x.x.x`, `172.16.x.x`, or `localhost`.

To bridge Vercel to your homelab MongoDB:

1. **Enable MongoDB Authentication (`mongod.conf`):**
   ```yaml
   security:
     authorization: enabled
   ```
2. **Create a dedicated least-privilege management user in `mongosh`:**
   ```javascript
   use admin
   db.createUser({
     user: "mongopilot_admin",
     pwd: "REPLACE_WITH_STRONG_RANDOM_PASSWORD",
     roles: [
       { role: "clusterMonitor", db: "admin" },
       { role: "readWriteAnyDatabase", db: "admin" },
       { role: "dbAdminAnyDatabase", db: "admin" },
       { role: "userAdminAnyDatabase", db: "admin" }
     ]
   })
   ```
   *(If you only want a read-only viewer on Vercel, assign only `clusterMonitor` + `readAnyDatabase` and set `MCP_READ_ONLY=true`!)*
3. **Enable TLS on MongoDB (`net.tls`):**
   Use a valid TLS certificate (e.g., Let's Encrypt DNS-01 challenge) and connect with `?authSource=admin&tls=true`.
4. **Choose a secure ingress pattern:**
   - **Cloudflare Tunnel (TCP)** or **VPS WireGuard Relay**: Forward only TLS-encrypted TCP traffic to your MongoDB instance. Note: Cloudflare Tunnel TCP requires `cloudflared` on clients, so for standard `mongodb://` drivers on Vercel, most homelab operators either use a **VPS WireGuard reverse-proxy relay with TLS + firewall**, or **self-host MongoPilot via Option A** (Cloudflare HTTP Tunnel to MongoPilot UI + `/api/mcp`)!
   - **Dedicated public hostname with TLS + strict firewall** (only if you understand firewalling, fail2ban, TLS, and rotating credentials).

---

## Recommended Setup Summary

| Goal | Best Architecture |
| --- | --- |
| Maximum privacy, zero exposed MongoDB port | **Option A**: Docker Compose inside homelab + Tailscale or Cloudflare Access HTTP tunnel |
| Hosted UI + remote MCP on Vercel | **Option B**: Managed/TLS-reachable MongoDB endpoint (or VPS WireGuard relay with TLS) + strong `MONGODB_URI` & `MCP_API_KEY` |
| AI agent read-only inspection | Dedicated MongoDB `readAnyDatabase` + `clusterMonitor` user AND `MCP_READ_ONLY=true` |
