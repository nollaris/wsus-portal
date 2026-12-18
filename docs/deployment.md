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
WSUS_CREDENTIAL_ENCRYPTION_KEY="<64-char-hex-master-key>"
API_KEY="<optional-legacy-fallback-key>"

WSUS_SYNC_INTERVAL_MINUTES="5"
WSUS_SYNC_CONCURRENCY="3"
WSUS_API_TIMEOUT_MS="20000"
WSUS_FULL_CATALOG_INTERVAL_HOURS="6"
```

> **Security Note:** Never commit `.env` or store `WSUS_CREDENTIAL_ENCRYPTION_KEY` in the database. Each WSUS server's API key is encrypted with AES-256-GCM (`v<ver>:<iv>:<tag>:<ciphertext>`) in `WsusServer.apiKeyEncrypted` and managed dynamically from **Settings → WSUS Data Sources**.

---

## 3. Database Setup & Migrations

1. Ensure PostgreSQL is running and `wsus_db` exists (owned by or accessible to `wsus_user`).
2. Apply all versioned Prisma migrations (does not require `CREATEDB` / shadow DB permission):
   ```bash
   pnpm prisma migrate deploy
   pnpm db:generate
   ```
3. Register the primary WSUS server (`SVPLDWSUS4WS`) and encrypt its API credential into PostgreSQL:
   ```bash
   pnpm db:seed:server
   # Or to encrypt credentials for existing servers migrated from .env:
   pnpm db:migrate:credentials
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

New WSUS servers can be added and rotated dynamically without restarting the app or editing `.env` via **Settings → WSUS Data Sources → Add WSUS Server** (or `POST /api/servers`):
- `apiBaseUrl`: e.g. `http://10.102.x.x:8530/wsusapi` (validated for SSRF hygiene)
- `apiKey`: encrypted at rest with AES-256-GCM before persisting to `WsusServer.apiKeyEncrypted`
- `monitoringEnabled = true`, `syncIntervalMinutes = 5`

Deactivating a server performs a soft delete (`deletedAt` timestamp) so all historical computers, updates, and snapshots remain intact.

No schema changes or code deployments are required to add servers; identical Microsoft patches across servers are automatically linked to the same canonical `Update` row.

---

## 6. Operations & Maintenance

- **Initial Full Catalog Sync**: First run per server performs a full catalog reconciliation (`mode=full`, ~2–3 minutes for ~4,700 updates). Subsequent 5-minute cycles run incrementally (`mode=incremental`, ~30–45s) unless `WSUS_FULL_CATALOG_INTERVAL_HOURS` (default `6`) has elapsed.
- **Database Retention**: `MonitoringSnapshot` stores ~1 small numeric row per server every 5 minutes (~288 rows/day/server). `ServerUpdateSnapshot` and `ComputerStatusSnapshot` grow only when actual state/count hashes change.
- **Health Endpoint**: `GET /api/health` verifies database connectivity and active `WSUS_DATA_SOURCE` mode.
