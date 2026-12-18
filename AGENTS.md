<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# WSUS Central Monitoring Portal — Engineering & Agent Guidelines

This document is the primary engineering reference for AI coding agents and developers working on `wsus-portal`. All architectural decisions, file paths, versions, and conventions documented here reflect the actual repository and the live WSUS RESTful API specification.

Detailed design documents live under `docs/`:
- [System Architecture](docs/architecture.md)
- [WSUS REST API Reference](docs/wsus-api-reference.md)
- [Database Design & Canonical Identity](docs/database-design.md)
- [Data Synchronization & Snapshot Strategy](docs/data-synchronization.md)

---

## 1. Project Overview

`wsus-portal` is a centralized multi-server **Windows Server Update Services (WSUS)** monitoring dashboard. It aggregates server health, managed Windows endpoints, computer group memberships, update catalogs, approval states, installation compliance, upstream WSUS synchronization history, and 5-minute historical snapshots across multiple WSUS sites into a single PostgreSQL-backed portal.

Core principle: **One Central Dashboard, All WSUS Servers, One Unified View.**

## 2. Project Goals

1. Connect to and monitor multiple independent WSUS servers via the WSUS RESTful API (`.NET Framework 4.8` / `.NET 8` Bridge).
2. Synchronize telemetry into PostgreSQL every **5 minutes** via an isolated background worker with PostgreSQL Advisory Locks.
3. Deduplicate patches across WSUS servers using a **Hybrid Canonical Patch Identity** (`Update` + `ServerUpdate` mapping) instead of treating server-local patch IDs as global keys.
4. Track historical data changes efficiently using change-detected snapshots (`contentHash` / `statusHash` / version numbers) and 5-minute fleet metric buckets (`MonitoringSnapshot`).
5. Preserve the existing Next.js dashboard UI/UX while migrating data persistence and queries to real PostgreSQL + Prisma aggregations.

## 3. Technology Stack & Versions

Verified from `package.json`, `tsconfig.json`, and `next.config.ts`:

- **Framework**: Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`)
- **UI Runtime**: React `19.3.0`, React DOM `19.3.0`
- **Language**: TypeScript `^5` (`strict: true`, `moduleResolution: "bundler"`, `target: "ES2017"`)
- **Package Manager**: `pnpm@11.5.2`
- **Database & ORM**: PostgreSQL + Prisma `^7.10.1` (`prisma-client` generator outputting to `generated/prisma`), `@prisma/adapter-pg@^7.10.1`, `pg@^8.23.1`
- **Styling & UI Components**: Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), shadcn/ui (`base-nova` style on `@base-ui/react@^1.9.0`), `lucide-react@^1.77.0`, `sonner@^2.0.8`, `next-themes@^0.4.6`
- **Data Tables & Charts**: `@tanstack/react-table@^8.21.3`, `recharts@^3.8.0`
- **Forms & Validation**: `react-hook-form@^7.93.0`, `@hookform/resolvers@^7.0.21`, `zod@^4.6.7`
- **Export & Dates**: `exceljs@^4.4.0`, `date-fns@^4.4.0`
- **Tooling & Testing**: ESLint `^10.15.0` (`eslint-config-next@16.4.6`), Prettier `^3.10.1`, `tsx@^4.23.15` (`node:test` runner)

## 4. Repository Architecture

`wsus-portal` is a **single-package root-level repository** (not a multi-package monorepo). `pnpm-workspace.yaml` is present solely for pnpm v11 `allowBuilds` (`@prisma/engines`, `esbuild`, `prisma`). All application source code resides at the repository root (no `src/` directory).

The runtime architecture separates:
1. **Web Application (`app/`, `features/`, `components/`, `server/`)**: Next.js 16 App Router serving Server Components, Client Components, and Route Handlers backed by PostgreSQL.
2. **Background Sync Worker (`worker/`)**: Standalone Node/TypeScript process (`pnpm worker:sync`) running on a 5-minute schedule outside the Next.js request lifecycle.

## 5. Directory Structure

```text
wsus-portal/
├── app/                         # Next.js 16 App Router pages & API route handlers
│   ├── (app)/                   # Dashboard routes: /, /clients, /updates, /compliance, /events, /settings
│   └── api/                     # REST endpoints: /api/health, /api/search, /api/servers/*, /api/settings/*, /api/reports/export
├── components/
│   ├── ui/                      # shadcn/ui Base UI primitives (@base-ui/react)
│   ├── layout/                  # AppSidebar, AppHeader, DashboardShell
│   └── shared/                  # DataTable, StatStrip, ExportMenu, StatusBadge, PageHeader
├── features/                    # Feature-sliced modules (overview, clients, updates, compliance, events, settings)
│   └── <feature>/               # components/, services/, types/
├── server/
│   ├── db/                      # prisma.ts (singleton PrismaClient + pg.Pool + PrismaPg)
│   ├── repositories/            # WsusRepository interface & runtime mode selector
│   ├── services/                # aggregation.ts, canonical-identity.ts, dataset-cache.ts, monitoring-service.ts, dashboard-queries.ts
│   ├── wsus-client/             # Typed WSUS RESTful API v1 client & Zod DTO schemas
│   └── data-sources/
│       ├── mock/                # In-memory demo dataset & MockWsusRepository (fallback only)
│       ├── postgresql/          # PrismaWsusRepository
│       └── wsus/                # Legacy connector interface blueprints
├── worker/                      # Standalone 5-min sync scheduler, advisory locks, sync engine, snapshot manager
├── lib/                         # constants.ts, utils.ts, formatters/, validations/schemas.ts
├── hooks/                       # Client React hooks (e.g., use-mobile.ts)
├── providers/                   # ThemeProvider
├── types/                       # Shared domain types (types/wsus.ts)
├── prisma/                      # schema.prisma, migrations/, seed.ts, seed-real-server.ts
├── generated/prisma/            # Generated Prisma Client (do not edit manually; ignored by ESLint)
├── tests/                       # tsx --test unit & integration suites
└── docs/                        # Detailed architecture, API, DB, sync, deployment, and testing docs
```

## 6. Frontend Architecture

- **Feature Modules**: Domain pages live under `app/(app)/` and delegate UI rendering to `features/<name>/components/*` and data loading to `features/<name>/services/*`.
- **Shared Primitives**: Reusable tables (`@tanstack/react-table` in `components/shared/data-table.tsx`), status badges, stat strips, and export menus live in `components/shared/`. Base UI controls live in `components/ui/`.
- **Design System**: Preserves the existing Tailwind CSS v4 + shadcn `base-nova` tokens in `app/globals.css`. Do not alter existing UI layout, routes, or UX behavior unless explicitly requested.

## 7. Backend Architecture

- **Repository Pattern**: `server/repositories/wsus-repository.ts` defines `WsusRepository`. `server/repositories/index.ts` selects `PrismaWsusRepository` or `MockWsusRepository` based on `WSUS_DATA_SOURCE` (`auto` | `prisma` | `mock`).
- **Service Layer**: `features/*/services/*` and `server/services/*` encapsulate business logic and aggregations. Route handlers under `app/api/` handle HTTP parsing, Zod validation (`lib/validations/schemas.ts`), and delegate to repositories/services.
- **Sync Isolation**: The Next.js web server **never** runs background `setInterval` loops for WSUS polling. Only explicit manual user actions (`POST /api/servers/[id]/test`, `POST /api/servers/[id]/sync`) invoke the WSUS API client or sync engine on demand.

## 8. Database Architecture

- **Canonical Patch Deduplication**: `Update` stores global canonical patch metadata (`canonicalFingerprint` unique); `ServerUpdate` maps each `WsusServer` + `localPatchId` to a canonical `Update` and holds server-specific states (`approvalStatus`, `isDeclined`, `isSuperseded`, `installedCount`, `neededCount`, `failedCount`, `contentHash`, `version`).
- **Normalized KB & Category Mappings**: `UpdateKbArticle` and `UpdateCategoryMapping` prevent duplicating strings across servers and enable indexed KB/product lookups.
- **Multi-Group Computers**: `ComputerGroupMembership` links `Computer` and `ComputerGroup` (many-to-many), while `Computer.groupId` preserves a primary group reference for existing table views.
- **Historical & Snapshot Separation**:
  - `SyncRun`: Every worker execution per server.
  - `SynchronizationHistory`: Upstream WSUS-to-Microsoft-Update sync runs.
  - `MonitoringSnapshot`: 5-minute fleet metrics per server.
  - `ServerUpdateSnapshot`, `ComputerStatusSnapshot`, `UpdateStatusHistory`: Change-only history triggered by hash/status differences.

See [docs/database-design.md](docs/database-design.md) for the complete ER diagram, canonical identity comparison, and index strategy.

## 9. API Integration Guidelines

- Target API: WSUS RESTful API v1 (`X-Api-Key` header authentication).
- **Read-Only Safety**: Portal synchronization uses **read-only `GET` endpoints only**. Never call `POST`/`PUT`/`DELETE` mutation endpoints on production WSUS servers unless explicitly implementing an administrative feature requested by the user.
- **Pagination Limit**: `GET /api/v1/updates` caps `PageSize` at `200`. Always paginate safely.
- **Timeout & Avoidance of Slow Endpoints**: `GET /api/v1/computers/{id}/updates` can exceed 29s per computer; fetch per-update installation statuses via `GET /api/v1/updates/{id}/installation-status` for active/approved updates instead.
- **Payload Discipline**: `GET /api/v1/updates/{id}` returns large `supersedesUpdateIds` arrays (400+ GUIDs). Fetch detail payloads only for newly discovered updates or revision changes.

See [docs/wsus-api-reference.md](docs/wsus-api-reference.md).

## 10. Data Fetching Guidelines

- **Frontend → Next.js Server Only**: Client Components must NEVER query PostgreSQL directly or call WSUS APIs directly.
- **Server-side Aggregation & Select**: Prefer PostgreSQL `groupBy`, `count`, indexed `where` filters, and explicit `select` projections in `server/services/dashboard-queries.ts` and `PrismaWsusRepository` rather than loading unnecessary columns or unbounded historical tables.
- **Request Memoization**: `server/services/dataset-cache.ts` uses React `cache()` for per-request deduplication in Server Components.
- **Client Revalidation**: Use client-side fetching/SWR only where interactive client mutations or live polling require it.

## 11. Server / Client Component Guidelines

- Keep `app/(app)/**/page.tsx` as **Server Components** wrapped in `<Suspense fallback={...}>`.
- Because `next.config.ts` sets `cacheComponents: true`, dynamic Server Components and `GET` API routes reading live database state must call `await connection()` from `next/server` before querying Prisma.
- Mark interactive UI components (`"use client"`) only at the feature boundary (`features/*/components/*-client.tsx`) or shared interactive controls.

## 12. Prisma Development Guidelines

- **Prisma 7 Config**: Schema is in `prisma/schema.prisma`; datasource URL and migrations are configured in `prisma.config.ts`.
- **Client Output & Adapter**: Client generates to `generated/prisma/client.ts` (import via `@/generated/prisma/client`). Always instantiate via `@prisma/adapter-pg` + `pg.Pool` in `server/db/prisma.ts`.
- **Migrations**: Always create versioned SQL migrations (`pnpm db:migrate`). Never edit historical migration files after applying, and never generate destructive migrations that drop live data without a migration path.
- **Transactions**: Use `prisma.$transaction(...)` when updating parent records together with snapshots/history/memberships so partial writes cannot leave inconsistent state.

## 13. Database Naming Conventions

- **Prisma Models**: `PascalCase` singular (`WsusServer`, `ServerUpdate`, `UpdateKbArticle`, `SyncRun`).
- **Prisma Fields**: `camelCase` (`serverId`, `canonicalFingerprint`, `localPatchId`, `isSuperseded`).
- **Primary Keys**: UUID v4 (`@id @default(uuid()) @db.Uuid`).
- **Timestamps**: `@db.Timestamptz(3)` (`createdAt`, `updatedAt`, `capturedAt`, `startedAt`, `completedAt`).
- **Status Enums / Strings**: Lowercase `snake_case` normalized values in DB (`"not_approved"`, `"installed_pending_reboot"`, `"reporting"`, `"succeeded"`).

## 14. Coding Standards

- TypeScript `strict: true` — avoid `any`; validate external payloads with Zod (`zod@^4.6.7`).
- Keep functions small, single-purpose, with early returns and shared helpers instead of duplicated mapping logic.
- Use path aliases from `tsconfig.json` (`@/*`, `@/server/*`, `@/features/*`, `@/components/*`, `@/lib/*`, `@/types/*`).
- Format with Prettier (`.prettierrc`) and lint with ESLint (`pnpm lint`) before completing changes.

## 15. Error Handling & Logging

- **API Routes**: Return structured JSON errors (`{ error, details? }`) with appropriate HTTP status codes (`400`, `404`, `500`, `502`). Never leak raw stack traces or `API_KEY` values in responses.
- **Sync Worker**: Use structured JSON/contextual logs (`[worker] server=<name> stage=<stage> ...`). Isolate failures per server so one offline WSUS server never halts synchronization of healthy servers. Record sync outcomes in `SyncRun` and `ActivityLog`.

## 16. Security Guidelines

- **Secrets**: Never commit `.env` or hardcode `API_KEY` / `WSUS_CREDENTIAL_ENCRYPTION_KEY` / `DATABASE_URL` in source files. Per-server WSUS API keys are encrypted at rest in `WsusServer.apiKeyEncrypted` using AES-256-GCM (`server/security/credential-crypto.ts`), never returned in API responses or edit forms, and never logged.
- **Input Validation**: Validate all incoming API payloads and query parameters with Zod (`lib/validations/schemas.ts`).
- **SSRF / Endpoint Hygiene**: Validate `hostname`, `ipAddress`, `port`, and `apiBaseUrl` formats via `validateWsusApiUrl()` (only `http://` / `https://`, blocking metadata IPs and embedded credentials).

## 17. Performance Guidelines

- Avoid N+1 queries in sync loops and dashboard queries: batch lookups (`findMany` with `in`), pre-index Maps in memory per batch, and chunk bulk inserts/upserts.
- Never insert `ServerUpdateSnapshot` or `ComputerStatusSnapshot` unless `contentHash` or `statusHash` changed.
- Verify critical queries with PostgreSQL `EXPLAIN ANALYZE` (see [docs/testing.md](docs/testing.md)).

## 18. Environment Configuration

Defined in `.env.example`:
- `DATABASE_URL`: PostgreSQL connection string (`postgresql://...`).
- `WSUS_DATA_SOURCE`: `"prisma"` (production), `"auto"` (DB if reachable & seeded, else mock), or `"mock"`.
- `WSUS_CREDENTIAL_ENCRYPTION_KEY`: 64-char hex (256-bit) master key used for AES-256-GCM encryption/decryption of per-server WSUS API keys in PostgreSQL.
- `API_KEY`: Optional legacy fallback key only for servers not yet migrated to `apiKeyEncrypted`.
- `WSUS_SYNC_INTERVAL_MINUTES`: Sync worker cadence (default `5`).
- `WSUS_SYNC_CONCURRENCY`: Max concurrent WSUS servers per sync cycle (default `3`).
- `WSUS_API_TIMEOUT_MS`: Per-request HTTP timeout in ms (default `20000`).
- `WSUS_FULL_CATALOG_INTERVAL_HOURS`: Full update catalog reconciliation cadence (default `6`).

## 19. Development Commands

- `pnpm dev` — Start Next.js dev server (Turbopack)
- `pnpm build` / `pnpm start` — Build and serve production web app
- `pnpm worker:sync` — Run standalone 5-minute WSUS sync worker daemon
- `pnpm worker:sync:once` — Run a single sync cycle and exit
- `pnpm db:generate` — Generate Prisma Client into `generated/prisma`
- `pnpm db:migrate` — Create and apply Prisma migrations
- `pnpm db:seed` — Seed demo dataset (development/fallback)
- `pnpm db:seed:server` — Register real WSUS server (`SVPLDWSUS4WS`) from config/env
- `pnpm test` — Run `tsx --test` suite
- `pnpm typecheck` — Run `tsc --noEmit`
- `pnpm lint` — Run ESLint

## 20. Migration Guidelines

- Keep `server/data-sources/mock/*` intact until PostgreSQL ingestion, sync, and dashboard verification pass end-to-end.
- Do not hard-delete updates/computers missing from a single incremental response; mark `isMissingFromSource = true` and `missingSince = now()` after a full catalog reconciliation pass.
- Ensure all sync writes are idempotent (`upsert` on unique constraints + advisory locks) so retries or worker restarts never create duplicate canonical or mapping rows.
