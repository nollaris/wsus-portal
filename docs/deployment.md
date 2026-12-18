# Deployment & Operations Guide

## 1. Runtime Architecture in Production

`wsus-portal` runs as **two separate processes** sharing a single PostgreSQL database (`wsus_db`):

1. **Next.js 16 Web Server (`pnpm start`)**: Serves the dashboard UI and `/api/*` route handlers. Never runs background polling loops.
2. **WSUS Sync Worker (`pnpm worker:sync`)**: Standalone Node/TypeScript process executing the 5-minute multi-server synchronization loop with PostgreSQL Advisory Locks.

---

## 2. Environment Configuration

Copy `.env.example` to `.env` and configure:

```env
DATABASE_URL="postgresql://wsus_user:<password>@localhost:5432/wsus_db"
WSUS_DATA_SOURCE="prisma"
API_KEY="<wsus-restful-api-key>"

WSUS_SYNC_INTERVAL_MINUTES="5"
WSUS_SYNC_CONCURRENCY="3"
WSUS_API_TIMEOUT_MS="20000"
WSUS_FULL_CATALOG_INTERVAL_HOURS="6"
```

> **Security Note:** Never commit `.env`. When onboarding multiple WSUS servers with distinct API keys, set `WsusServer.apiKeyEnvRef` to the corresponding environment variable name (default `"API_KEY"`).

---

## 3. Database Setup & Migrations

1. Ensure PostgreSQL is running and `wsus_db` exists (owned by or accessible to `wsus_user`).
2. Apply all versioned Prisma migrations (does not require `CREATEDB` / shadow DB permission):
   ```bash
   pnpm prisma migrate deploy
   pnpm db:generate
   ```
3. Register the primary WSUS server (`SVPLDWSUS4WS`) and default monitoring settings:
   ```bash
   pnpm db:seed:server
   ```
   *(For local development/demo without real WSUS servers, run `pnpm db:seed` instead.)*

---

## 4. Build & Start Services

### 4.1 Web Application
```bash
pnpm build
pnpm start
```

### 4.2 Background 5-Minute Sync Worker
Run as a dedicated background daemon (e.g., via PM2, systemd, Docker, or Windows Service):

```bash
# Continuous 5-minute daemon
pnpm worker:sync

# Single sync pass (e.g., external cron or initial warm-up)
pnpm worker:sync:once
```

#### Scaling & Multi-Instance Safety
- Multiple worker replicas can safely be started: PostgreSQL session advisory locks (`"scheduler:wsus-sync"` and `"server:<serverId>"`) ensure only one scheduler runs each 5-minute tick and no server is synced concurrently by two workers.
- On `SIGINT` or `SIGTERM`, the worker finishes the active sync unit cleanly, releases all advisory locks, and closes the `pg.Pool`.

---

## 5. Adding Additional WSUS Servers

New WSUS servers can be added via the UI (**Settings → WSUS Data Sources → Add Server**), `POST /api/servers`, or SQL/Prisma insert into `WsusServer` with:
- `apiBaseUrl`: e.g. `http://10.102.x.x:8530/wsusapi`
- `apiKeyEnvRef`: environment variable holding that server's `X-Api-Key`
- `monitoringEnabled = true`, `syncIntervalMinutes = 5`

No schema changes or code deployments are required to add servers; identical Microsoft patches across servers are automatically linked to the same canonical `Update` row.

---

## 6. Operations & Maintenance

- **Initial Full Catalog Sync**: First run per server performs a full catalog reconciliation (`mode=full`, ~2–3 minutes for ~4,700 updates). Subsequent 5-minute cycles run incrementally (`mode=incremental`, ~30–45s) unless `WSUS_FULL_CATALOG_INTERVAL_HOURS` (default `6`) has elapsed.
- **Database Retention**: `MonitoringSnapshot` stores ~1 small numeric row per server every 5 minutes (~288 rows/day/server). `ServerUpdateSnapshot` and `ComputerStatusSnapshot` grow only when actual state/count hashes change.
- **Health Endpoint**: `GET /api/health` verifies database connectivity and active `WSUS_DATA_SOURCE` mode.
