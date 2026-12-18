# Testing & Validation Report

## 1. Automated Unit & Integration Tests

Run all tests with:
```bash
pnpm test
```

Verified suites (`tests/*.test.ts`, **13/13 passing**):
1. `tests/aggregation.test.ts` (3 tests):
   - Duplicate computer FQDN deduplication keeping latest status report.
   - Multi-server KB aggregation deduplication (`295` server update rows → `75` unique KBs across `5` servers).
   - Weighted patch compliance calculation in `computeSiteServerHealth`.
2. `tests/canonical-identity.test.ts` (7 tests):
   - `normalizeKbNumber` / `normalizeKbArticles` standardization (`"5127692"` → `"KB5127692"`).
   - `extractPrimaryKbNumber` fallback from title and `null` handling for non-KB updates (Edge).
   - Deterministic `ms_guid_rev` fingerprinting across independent servers & separation across `revisionNumber`.
   - `file_hash_rev` matching when GUID is missing.
   - `local_scoped` isolation preventing false merges for unverified local-only patches.
   - Order-independent `computeUpdateMetadataHash`.
3. `tests/snapshot-change-detection.test.ts` (3 tests):
   - `computeServerUpdateContentHash` stability vs version increment on change.
   - `computeComputerStatusHash` order-independent group membership and change detection.
   - `floorToFiveMinutes` 5-minute UTC bucket alignment.

---

## 2. Static Checks & Production Build

- `pnpm typecheck` (`tsc --noEmit`): **Passed** (0 errors)
- `pnpm lint` (`eslint`): **Passed** (0 errors)
- `pnpm build` (`next build`): Verified Next.js 16 App Router production build.

---

## 3. Live WSUS Synchronization Validation (`SVPLDWSUS4WS`)

Tested directly against live WSUS server `SVPLDWSUS4WS` (`10.102.254.32:8530`, WSUS `10.0.20348.6016`):

### Run 1 — Initial Full Catalog Ingestion (`pnpm worker:sync:once`)
- **Mode**: `full`
- **Result**: `status=succeeded`
- **Duration**: `143,530 ms` (~2m 23s)
- **Ingested Counts**:
  - `WsusServer`: `1`
  - `ComputerGroup`: `3` (`All Computers`, `Pilot`, `Unassigned Computers`)
  - `Computer`: `37` (`ComputerGroupMembership`: `74` multi-group rows)
  - `UpdateClassification`: `12`
  - `Update` (canonical): `4,724` (`UpdateKbArticle`: `822` normalized KB mappings; `UpdateMetadataVersion`: `4,724`)
  - `ServerUpdate`: `4,724`
  - `UpdateApproval`: `45`
  - `ComputerUpdateStatus`: `1,665` (45 active approved updates × 37 computers)
  - `SynchronizationHistory`: `97`
  - `ServerUpdateSnapshot`: `4,724` | `ComputerStatusSnapshot`: `37` | `MonitoringSnapshot`: `1` | `UpdateStatusHistory`: `421`

### Run 2 — Consecutive Incremental Run (`pnpm worker:sync:once`)
- **Mode**: `incremental`
- **Result**: `status=succeeded`
- **Duration**: `43,043 ms` (~43s)
- **Counts**: `computers=37`, `updates=360`, `statuses=1665`, **`snapshots=1`**
- **Idempotency Verified**:
  - Zero duplicate `Update`, `ServerUpdate`, or `Computer` rows created.
  - Zero redundant `ServerUpdateSnapshot` or `ComputerStatusSnapshot` rows inserted when hashes were unchanged (`snapshots=1` = only the 5-minute `MonitoringSnapshot` bucket).

---

## 4. PostgreSQL `EXPLAIN ANALYZE` Query Verification

Executed against live `wsus_db` after ingestion:

| Query | Plan / Index Used | Execution Time |
|---|---|---|
| 1. Active approved updates by server (`ServerUpdate` ⋈ `Update`) | `Index Scan` on `ServerUpdate_serverId_approvalStatus_isSuperseded_idx` + `Update_pkey` | **0.173 ms** |
| 2. KB Article Search (`UpdateKbArticle` ⋈ `Update`, `KB5127692`) | `Index Scan` on `UpdateKbArticle_kbNumber_idx` + `Update_pkey` | **0.028 ms** |
| 3. Server Compliance Aggregation (`GROUP BY installationStatus`) | `Index Scan` on `ServerUpdate_serverId_approvalStatus_isSuperseded_idx` + `Hash Join` + `GroupAggregate` | **0.621 ms** |
| 4. Multi-Server Patch Comparison (`Update` ⋈ `ServerUpdate` by `updateId`) | `Index Scan Backward` on `Update_releaseDate_idx` + `Index Scan` on `ServerUpdate_updateId_serverId_idx` | **0.274 ms** |
| 5. MonitoringSnapshot Time-Series by Server | `Bitmap Index Scan` on `MonitoringSnapshot_serverId_snapshotDate_key` | **0.041 ms** |
