# WSUS Monitoring Dashboard

Enterprise Multi-Server Windows Server Update Services (WSUS) monitoring, patch compliance, synchronization tracking, and reporting portal built with **Next.js 16**, **shadcn/ui (Base UI)**, **Tailwind CSS**, and **Prisma ORM with PostgreSQL Adapter (`@prisma/adapter-pg`)**.

## Key Features

- **Multi-Server Monitoring**: Scope all dashboards, clients, updates, compliance metrics, and reports across **All WSUS Servers** or any individual WSUS server (`PT1-WSUS01`, `PT2-WSUS01`, `PT3-WSUS01`, `PTS-WSUS01`, `PTW-WSUS01`).
- **Executive Overview (`/`)**: 8 dynamically calculated KPI cards with period deltas and sparklines, 6 Recharts visualizations (Client Reporting Trend, Update Installation Status, Overall Compliance Trend, Patch Deployment Progress, Failed Updates Trend, Server Synchronization History), and a Server Health Overview table.
- **WSUS Server Management (`/servers`, `/servers/[id]`)**: Register, edit, delete, test connectivity, toggle monitoring, trigger manual catalog synchronization, and inspect server details.
- **Client Management (`/clients`, `/clients/[id]`)**: Search and filter 160+ managed Windows clients by server, OS, computer group, reporting status (`Reporting`, `Not Reporting`, `Never Reported`, `Stale`, `Error`), compliance level, and reboot status; inspect installed, missing, failed, and historical updates per host.
- **Update Management (`/updates`, `/updates/[id]`)**: Search updates by KB number or title, filter across all 9 WSUS classifications, approval status, deployment status, and release window; approve/decline updates and inspect targeted endpoints.
- **Compliance Monitoring (`/compliance`)**: Overall, Security Update, and Critical Update compliance KPIs, trend lines, breakdowns by Server, Computer Group, OS, and Update Classification, and a full endpoint compliance table.
- **Synchronization Monitoring (`/synchronization`)**: Per-server sync cards, manual sync trigger, chronological timeline, and diagnostic error modal.
- **Reports & Analytics (`/reports`)**: 7 audit-ready reports (Client Status, Update Compliance, Missing Security Updates, Failed Updates, Non-Reporting Clients, WSUS Server Health, Patch Deployment) with Date Range, Server, and Group filters, **CSV export**, **Excel (`.xlsx`) export**, and **Print Report** layout.
- **Activity Logs (`/activity-logs`)**: Filterable audit trail covering all 8 WSUS/system event types with technical detail inspection.
- **Settings (`/settings`)**: SLA thresholds, endpoint timeout rules, notifications, future WSUS integration configuration, and one-click Demo Dataset reset.
- **Light / Dark / System Theme**: Managed cleanly via `next-themes` without hydration flicker.

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.4 (`App Router`, `cacheComponents`) |
| Language | TypeScript (strict) |
| UI Primitives | shadcn/ui on `@base-ui/react` (`base-nova`, zero Radix UI) |
| Styling | Tailwind CSS v4 |
| Icons | Lucide React |
| Database | PostgreSQL + Prisma 7 (`@prisma/adapter-pg` + `pg`) |
| Charts | Recharts via shadcn/ui `ChartContainer` |
| Forms & Validation | React Hook Form + Zod |
| Tables | TanStack Table (`@tanstack/react-table`) |
| Exports | ExcelJS (`.xlsx`) + UTF-8 CSV |
| Dates | `date-fns` |

## Project Structure

```text
app/
  (dashboard)/          # App shell + all 9 monitoring modules & detail routes
  api/                  # REST Route Handlers (servers, updates, reports, search, settings, context)
components/
  ui/                   # shadcn/ui Base UI components (@base-ui/react)
  layout/               # AppSidebar, AppHeader, ServerSelector, DashboardShell
  shared/               # DataTable, KpiCard, StatusBadge, PageHeader, Skeletons
  dashboard|servers|clients|updates|compliance|synchronization|reports|activity-logs|settings/
lib/
  db/prisma.ts          # PrismaClient instantiated with @prisma/adapter-pg
  mock/dataset.ts       # Deterministic multi-server WSUS demo dataset generator
  repositories/         # WsusRepository interface, PrismaWsusRepository, MockWsusRepository, wsus-integration.ts
  services/             # wsus-service.ts (all KPI, chart, compliance & report logic)
  validation/           # Zod schemas
  server/               # Selected server cookie resolution
prisma/
  schema.prisma         # PostgreSQL UUID schema (10 models)
  migrations/           # SQL migrations
  seed.ts               # Seeds PostgreSQL with deterministic demo dataset
types/
  wsus.ts               # Domain & DTO TypeScript definitions
```

## Getting Started

### 1. Prerequisites

- **Node.js** 20+
- **pnpm** 10+
- **PostgreSQL** 15+ (optional — if PostgreSQL is unreachable, the app automatically falls back to the in-memory Demo Mock Repository)

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and update `DATABASE_URL` if needed:

```bash
cp .env.example .env
```

`.env.example`:

```env
DATABASE_URL="postgresql://wsus_user:P%40ssw0rd@localhost:5432/wsus_db"
WSUS_DATA_SOURCE="auto" # "auto" | "prisma" | "mock"
```

- `auto` *(recommended)*: Uses PostgreSQL via `@prisma/adapter-pg` when reachable and seeded; otherwise runs seamlessly on the Demo Mock Repository.
- `prisma`: Targets PostgreSQL via `@prisma/adapter-pg` (falls back safely if the database goes offline).
- `mock`: Runs purely in-memory on Demo Mock Data without touching PostgreSQL.

### 4. Database Migration & Seed (PostgreSQL)

Ensure your PostgreSQL database exists, then apply migrations, generate the Prisma client, and seed the demo dataset:

```bash
pnpm prisma migrate deploy
pnpm db:generate
pnpm db:seed
```

### 5. Run Development Server

```bash
pnpm dev
```

Open `http://localhost:3000`.

### 6. Build & Run Production

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm start
```

## Future WSUS Integration

UI components and business logic (`lib/services/wsus-service.ts`) depend exclusively on the `WsusRepository` interface (`lib/repositories/wsus-repository.ts`). To integrate live WSUS servers in production:

1. Deploy a Windows collector service using `Microsoft.UpdateServices.Administration` (.NET) or the PowerShell `UpdateServices` module.
2. Implement `WsusExternalProvider` in `lib/repositories/wsus-integration.ts` to pull `WsusSyncPayload` from each WSUS server over WinRM / HTTPS.
3. Persist collected snapshots into PostgreSQL so all dashboard KPIs, charts, compliance tables, and exports work with zero UI changes.
