# WSUS Central Monitoring Dashboard

Centralized Enterprise Windows Server Update Services (WSUS) Monitoring Dashboard built with **Next.js 16**, **shadcn/ui (Base UI)**, **Tailwind CSS**, and **Prisma ORM with PostgreSQL Adapter (`@prisma/adapter-pg`)**.

> **Core Principle:** *One Central Dashboard, All WSUS Servers, One Unified View.*  
> All source code lives cleanly at the **Root Directory** (no `src/` folder) with a feature-driven architecture.

## Information Architecture (6 Core Routes)

1. **Overview (`/`)**: Critical Issues Banner, 6-metric Core Fleet Stat Strip, 4 Analytical Charts (2×2), and Read-only Site & WSUS Server Health table with diagnostic drawer.
2. **Clients (`/clients`, `/clients/[id]`)**: Unified endpoint inventory across all WSUS sites with Source Server badges, filter popover, sortable Missing/Failed/Compliance columns, row-click drill-down, and CSV/XLSX/Print export.
3. **Updates (`/updates`, `/updates/[kb]`)**: Deduplicated fleet-wide KB catalog (`75` unique KBs across 5 servers), read-only approval consensus, and `/updates/[kb]` per-server rollout + affected endpoints.
4. **Compliance (`/compliance`)**: Weighted patch & client SLA compliance, 14-day trend, breakdowns by Site/Server, Operating System, Computer Group, and Classification, plus Top Non-Compliant Endpoints queue.
5. **Events & Sync (`/events`)**: Unified operational hub combining WSUS Server Sync Health/History and Monitoring Event Logs.
6. **Settings (`/settings`)**: Isolated configuration for WSUS Data Sources (CRUD / Test Connection / Manual Sync), Database & Refresh cadence, Compliance Thresholds, Alert Rules, Collector Protocol, and Demo Reset.

## Project Structure (Root-Level, No `src/`)

```text
wsus-portal/
├── app/
│   ├── layout.tsx
│   ├── globals.css
│   ├── favicon.ico
│   ├── (monitoring)/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── clients/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── updates/
│   │   │   ├── page.tsx
│   │   │   └── [kb]/page.tsx
│   │   ├── compliance/page.tsx
│   │   ├── events/page.tsx
│   │   └── settings/page.tsx
│   └── api/
│       ├── health/route.ts
│       ├── reports/export/route.ts
│       ├── search/route.ts
│       ├── servers/
│       └── settings/
├── components/
│   ├── ui/                  # shadcn/ui Base UI components (@base-ui/react)
│   ├── layout/              # AppSidebar, AppHeader, DashboardShell
│   └── shared/              # DataTable, StatStrip, ExportMenu, StatusBadge, PageHeader
├── features/
│   ├── overview/            # components/, services/, types/
│   ├── clients/             # components/, services/, types/
│   ├── updates/             # components/, services/, types/
│   ├── compliance/          # components/, services/, types/
│   ├── events/              # components/, services/, types/
│   └── settings/            # components/, services/, types/
├── server/
│   ├── db/                  # prisma.ts (@prisma/adapter-pg)
│   ├── repositories/        # WsusRepository interface & runtime selector
│   ├── services/            # aggregation.ts, dataset-cache.ts, monitoring-service.ts
│   └── data-sources/
│       ├── mock/            # dataset.ts, mock-wsus-repository.ts
│       ├── postgresql/      # prisma-wsus-repository.ts
│       └── wsus/            # wsus-integration.ts
├── lib/
│   ├── utils.ts
│   ├── constants.ts
│   ├── validations/schemas.ts
│   └── formatters/index.ts
├── hooks/
├── providers/
├── types/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── tests/
│   └── aggregation.test.ts
├── components.json
├── prisma.config.ts
├── next.config.ts
├── tsconfig.json
├── package.json
├── eslint.config.mjs
├── .env.example
└── README.md
```

## Getting Started

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env

# 3. Run PostgreSQL migration, generate Prisma Client, and seed demo data
pnpm prisma migrate deploy
pnpm db:generate
pnpm db:seed

# 4. Verify & Run
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm start
```
