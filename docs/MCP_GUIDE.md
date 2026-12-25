# MCP Server & Client Integration Guide

MongoPilot includes a native, stateless **Model Context Protocol (MCP)** server built on `@modelcontextprotocol/sdk`'s `WebStandardStreamableHTTPServerTransport`.

- **Endpoint:** `POST /api/mcp` (also handles `GET` and `DELETE`)
- **Transport:** Streamable HTTP (stateless, JSON response mode — works on Vercel Fluid Compute & Docker)
- **Authentication:** `Authorization: Bearer <MCP_API_KEY>` (or `x-mcp-api-key: <MCP_API_KEY>`)
- **Discovery:** `GET /llms.txt` on any running MongoPilot deployment
- **Multi-cluster:** Pass `?cluster=<clusterId>` or header `x-cluster-id: <clusterId>`

---

## Safety Controls

- `MCP_ENABLED=false` — Completely disables `/api/mcp` (`503`).
- `MCP_READ_ONLY=true` — **Omits** every `write` and `destructive` tool from `tools/list` and blocks execution.
- `ALLOW_DESTRUCTIVE_ACTIONS=false` — Blocks `drop_database`, `drop_collection`, `drop_index`, `drop_user`, and `delete_documents` across both UI and MCP.
- Every destructive MCP tool requires `confirm: true` explicitly.
- `drop_database` refuses protected system databases (`admin`, `local`, `config`).
- `aggregate_collection` blocks `$out` and `$merge` write stages.
- `update_documents` and `delete_documents` refuse empty `{}` filters.
- `create_user` and `update_user` never log or return passwords in audit logs.

---

## Tool Catalog (22 Tools)

### Read Tools (always registered when MCP is enabled)
| Tool | Description |
| --- | --- |
| `cluster_status` | Ping latency, MongoDB version, topology, connections, memory, storage summary |
| `list_databases` | Databases with collection counts, object counts, and disk usage |
| `list_collections` | Collections and views in a database with storage stats |
| `collection_stats` | `$collStats` metrics + inferred schema sampled from documents |
| `find_documents` | Query documents with filter, projection, sort, skip, limit (max 100) |
| `count_documents` | Count documents matching an optional filter |
| `aggregate_collection` | Run read-only aggregation pipelines (`$out`/`$merge` blocked) |
| `list_indexes` | List all indexes on a collection |
| `list_users` | List MongoDB users and roles (credentials never returned) |
| `list_roles` | List built-in and custom MongoDB roles |

### Write Tools (omitted when `MCP_READ_ONLY=true`)
| Tool | Description |
| --- | --- |
| `create_database` | Create database + initial collection |
| `create_collection` | Create standard, capped, or time-series collection |
| `insert_document` | Insert a JSON/EJSON document |
| `update_documents` | Update one or many documents matching a non-empty filter |
| `create_index` | Create index (unique, sparse, TTL, custom name) |
| `create_user` | Create a MongoDB user with scoped roles |
| `update_user` | Rotate password and/or update roles |

### Destructive Tools (omitted when `MCP_READ_ONLY=true` or `ALLOW_DESTRUCTIVE_ACTIONS=false`)
| Tool | Guardrail |
| --- | --- |
| `drop_database` | Requires `confirm: true`; blocks `admin`/`local`/`config` |
| `drop_collection` | Requires `confirm: true` |
| `delete_documents` | Requires `confirm: true` and non-empty `filter` |
| `drop_index` | Requires `confirm: true`; blocks `_id_` |
| `drop_user` | Requires `confirm: true` |

### MCP Resources
- `mongopilot://cluster/overview` — Live JSON cluster overview
- `mongopilot://databases` — Live JSON database list

---

## Client Configuration Examples

### Cursor / Windsurf (`.cursor/mcp.json`)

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

### Claude Code CLI

```bash
claude mcp add --transport http mongopilot https://your-app.vercel.app/api/mcp \
  --header "Authorization: Bearer <YOUR_MCP_API_KEY>"
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "inputs": [
    {
      "type": "promptString",
      "id": "mongopilot-mcp-key",
      "description": "MongoPilot MCP_API_KEY",
      "password": true
    }
  ],
  "servers": {
    "mongopilot": {
      "type": "http",
      "url": "https://your-app.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer ${input:mongopilot-mcp-key}"
      }
    }
  }
}
```

### Claude Desktop (via bundled zero-dependency stdio bridge)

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

---

## Smoke Test with `curl`

```bash
curl -sS -X POST "https://your-app.vercel.app/api/mcp" \
  -H "Authorization: Bearer <YOUR_MCP_API_KEY>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```
