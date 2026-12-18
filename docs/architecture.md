# System Architecture — WSUS Central Monitoring Portal

## 1. High-Level Overview

`wsus-portal` decouples **data collection (WSUS RESTful API ingestion)** from **dashboard presentation (Next.js 16 App Router)**. PostgreSQL serves as the single source of truth for multi-server WSUS inventory, canonicalized patches, compliance states, and 5-minute historical snapshots.

```mermaid
flowchart LR
    subgraph WSUS["Managed WSUS Sites (Multi-Server)"]
        W1["WSUS Server 1<br/>SVPLDWSUS4WS (:8530)"]
        W2["WSUS Server 2<br/>Site PT2 (:8530)"]
        WN["WSUS Server N<br/>Site N (:8530/8531)"]
    end

    subgraph WORKER["Background Sync Process (worker/)"]
        SCH["Scheduler Loop (Every 5 min)<br/>Global Advisory Lock"]
        ENG["Bounded Concurrent Sync Engine<br/>Per-Server Advisory Lock"]
        CAN["Canonical Identity Resolver<br/>+ Change-Detection Snapshots"]
        CLI["WSUS REST API Client<br/>(X-Api-Key, Retry, Timeout)"]
    end

    subgraph DB["PostgreSQL (wsus_db)"]
        MAST["Canonical Patch Tables<br/>Update, UpdateKbArticle, Category"]
        MAP["Server-Specific Mapping<br/>WsusServer, ServerUpdate, Computer"]
        HIST["Snapshots & History<br/>SyncRun, MonitoringSnapshot,<br/>ServerUpdateSnapshot, UpdateStatusHistory"]
    end

    subgraph WEB["Next.js 16 Web Application"]
        RSC["Server Components (app/, features/)<br/>cacheComponents + connection()"]
        API["Route Handlers (app/api/*)<br/>Zod Validation + Export"]
        REPO["PrismaWsusRepository<br/>+ Dashboard SQL Aggregations"]
        UI["Client Components<br/>TanStack Table, Recharts, shadcn/ui"]
    end

    USER["Operators / Admins"] -->|HTTPS| RSC
    USER -->|Actions / Export| API
    RSC --> REPO
    API --> REPO
    API -.->|"On-demand Test / Manual Sync"| CLI
    RSC --> UI
    REPO -->|"@prisma/adapter-pg + pg.Pool"| DB

    SCH --> ENG
    ENG --> CAN
    CAN -->|Transactional Upserts| DB
    ENG --> CLI
    CLI -->|"Read-only GET /api/v1/*"| WSUS
```

---

## 2. Architectural Boundaries

1. **No Direct Frontend-to-WSUS or Frontend-to-DB Calls**:
   - Browser clients communicate exclusively with Next.js Server Components and `/api/*` Route Handlers.
   - WSUS API keys (`API_KEY`) never leave the server/worker boundary.
2. **Background Worker Separation**:
   - The 5-minute synchronization loop runs in a dedicated process (`pnpm worker:sync`), completely independent of Next.js HTTP requests and serverless/worker scaling.
   - PostgreSQL Advisory Locks guarantee single-scheduler leadership and prevent concurrent sync overlap on the same `WsusServer`.
3. **Graceful Data Source Fallback (`WSUS_DATA_SOURCE`)**:
   - `prisma`: Strictly uses `PrismaWsusRepository` backed by PostgreSQL (production default).
   - `auto`: Uses PostgreSQL when reachable and seeded; falls back to `MockWsusRepository` for local UI development without a DB.
   - `mock`: Forces in-memory demo dataset.
4. **Canonical Deduplication Across Servers**:
   - Patch metadata (title, description, classification, KB articles, release date) is normalized once in `Update` and linked per server via `ServerUpdate`.
   - Server-local differences (local patch ID, approval status, supersedence, install counts) live on `ServerUpdate`, `UpdateApproval`, and `ComputerUpdateStatus`.

---

## 3. Component Responsibilities

| Layer | Directory / Files | Responsibility |
|---|---|---|
| **Presentation** | `app/(app)/**`, `components/**`, `features/*/components/**` | Renders Overview, Clients, Updates, Compliance, Events & Sync, Settings |
| **Feature Services** | `features/*/services/*`, `server/services/*` | Transforms repository/DB data into view models and KPI aggregations |
| **Data Access** | `server/data-sources/postgresql/prisma-wsus-repository.ts`, `server/services/dashboard-queries.ts` | Prisma 7 queries, indexed lookups, PostgreSQL aggregations |
| **WSUS Client** | `server/wsus-client/*` | Typed HTTP client (`X-Api-Key`), pagination, timeouts, exponential backoff |
| **Canonical Engine** | `server/services/canonical-identity.ts` | Deterministic patch fingerprinting, KB normalization, content/status SHA-256 hashing |
| **Sync Worker** | `worker/*` | Advisory locks, tiered 5-min sync pipeline, change-detection snapshots, graceful shutdown |
