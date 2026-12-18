# Data Synchronization & Snapshot Strategy

## 1. Synchronization Cadence & Architecture

The synchronization engine runs in an isolated Node.js/TypeScript worker process (`pnpm worker:sync`) on a **5-minute** interval (`WSUS_SYNC_INTERVAL_MINUTES=5`). It never executes inside Next.js request handlers or via `setInterval` inside the web server.

### 1.1 Distributed Locking (PostgreSQL Advisory Locks)
To prevent duplicate jobs across multiple worker containers or overlapping ticks:
1. **Scheduler Leader Lock**: Key `"scheduler:wsus-sync"` converted to a deterministic 2-int32 advisory lock (`pg_try_advisory_lock(k1, k2)`). Held on a dedicated `pg` session while running each scheduled cycle.
2. **Per-Server Lock**: Key `"server:<serverId>"` acquired via `pg_try_advisory_lock(k1, k2)` before syncing a specific server. If an earlier manual sync or slow run is still active for Server A, Server A is cleanly skipped while Servers B..N proceed.
3. **Always Released**: Locks are always released in `finally` blocks (and automatically cleaned up by PostgreSQL if the worker process terminates unexpectedly).

---

## 2. Tiered 5-Minute Sync Pipeline

Benchmarking `SVPLDWSUS4WS` showed:
- `GET /api/v1/updates` (all 4,724 updates) requires 24 pages (~55s total).
- `GET /api/v1/updates?ApprovalState=Approved&IsSuperseded=false` returns 45 active updates in **382 ms**.
- `GET /api/v1/updates/{id}/installation-status` returns 37 computers in **< 500 ms**, whereas `GET /api/v1/computers/{id}/updates` takes **~29 seconds per computer**.

Therefore, each 5-minute cycle executes a **Tiered Pipeline**:

```mermaid
flowchart TD
    A["1. Load Enabled Servers<br/>(monitoringEnabled=true & apiBaseUrl set)"] --> B["2. Acquire Per-Server Advisory Lock<br/>+ Create SyncRun (running)"]
    B --> C["3. Health, Status & Server Config<br/>(/health, /server/status, /server/configuration)"]
    C --> D["4. Classifications & Computer Groups<br/>(/classifications, /groups)"]
    D --> E["5. Computers & Group Memberships<br/>(/computers paginated + /computers/{id} for new/changed)"]
    E --> F{"6. Full Catalog Due?<br/>(first run, >6h, or full mode)"}
    F -->|Yes| F1["Paginate Full /updates (PageSize=200)<br/>+ Mark unseen updates isMissingFromSource"]
    F -->|No| F2["Fetch Active/Approved + Recent Arrival Updates"]
    F1 --> G["7. Resolve Canonical Update Identity<br/>+ Enrich /updates/{id} for new/changed<br/>+ Upsert ServerUpdate + Change-Only Snapshot"]
    F2 --> G
    G --> H["8. Approvals & Installation Status<br/>(/updates/{id}/approvals & /installation-status)<br/>+ Upsert ComputerUpdateStatus + UpdateStatusHistory"]
    H --> I["9. Upstream Sync History (/reports/sync-history)<br/>+ 5-min MonitoringSnapshot + Finalize SyncRun"]
```

---

## 3. Change Detection & Snapshot Versioning

We separate four distinct historical concepts:

| Concept | Table | Frequency | Trigger Condition |
|---|---|---|---|
| **Sync Execution Log** | `SyncRun` | Every 5 minutes per server | Created on every worker run (`succeeded` / `partial` / `failed`) |
| **Fleet Metric Bucket** | `MonitoringSnapshot` | Every 5 minutes per server | Upserted on 5-minute UTC floor bucket (`floorToFiveMinutes(now)`) |
| **Data Version & State Snapshot** | `ServerUpdateSnapshot`, `ComputerStatusSnapshot`, `UpdateMetadataVersion` | **Change-only** | Inserted **only** when `contentHash`, `statusHash`, or `metadataHash` differs from the stored hash (`version += 1`) |
| **Compliance Transition History** | `UpdateStatusHistory` | **Change-only** | Inserted **only** when `installationStatus` or `errorCode` changes for `(computerId, serverUpdateId)` |

### Hash Inputs
- **`Update.metadataHash`**: `sha256(title | description | classificationId | msrcSeverity | releaseDate | sorted(kbs))`
- **`ServerUpdate.contentHash`**: `sha256(approvalStatus | isDeclined | isSuperseded | hasStaleApprovals | installedCount | neededCount | failedCount | pendingRebootCount | notApplicableCount | unknownCount)`
- **`Computer.statusHash`**: `sha256(clientStatus | rebootRequired | operatingSystem | ipAddress | installedCount | neededCount | failedCount | sorted(groupIds))`

---

## 4. Resilience, Consistency & Missing Data Handling

1. **HTTP Timeouts & Retry**: Every WSUS API call uses `AbortController` (`WSUS_API_TIMEOUT_MS=20000`) and retries transient network errors / `429` / `5xx` up to 3 times with exponential backoff + jitter.
2. **Partial Failure Isolation**: Servers run with bounded concurrency (`WSUS_SYNC_CONCURRENCY=3`) using `Promise.allSettled`. If one WSUS server is offline, its `connectionStatus` is updated to `"disconnected"`, `SyncRun` records `"failed"`, an `ActivityLog` error is recorded, and all remaining servers finish normally.
3. **Soft-Missing Handling**: Updates or computers absent from a single incremental response are **never** deleted. Only after a complete, error-free full catalog pass (`mode="full"`) are absent `ServerUpdate` / `Computer` rows flagged `isMissingFromSource = true` and `missingSince = now()`. If they reappear in a subsequent sync, `isMissingFromSource` is reset to `false`.
4. **Idempotent Upserts & Transactions**: Upserts rely on unique keys (`canonicalFingerprint`, `(serverId, localPatchId)`, `(serverId, wsusComputerId)`, `(computerId, serverUpdateId)`). Version increments and snapshot inserts run inside `prisma.$transaction`.
5. **Graceful Shutdown**: On `SIGINT` or `SIGTERM`, the worker stops scheduling new ticks, waits for active server sync tasks to finish their current safe unit of work, releases advisory locks, and closes the PostgreSQL pool cleanly.
