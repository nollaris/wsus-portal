# Database Design & Canonical Patch Identity

This document specifies the PostgreSQL + Prisma 7 database architecture for multi-server WSUS monitoring, canonical patch deduplication, storage optimization, change-only historical versioning, and dashboard query indexing.

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    WsusServer ||--o{ ComputerGroup : "has"
    WsusServer ||--o{ Computer : "manages"
    WsusServer ||--o{ ServerUpdate : "tracks"
    WsusServer ||--o{ UpdateApproval : "defines"
    WsusServer ||--o{ ComputerUpdateStatus : "reports"
    WsusServer ||--o{ SynchronizationHistory : "upstream_syncs"
    WsusServer ||--o{ SyncRun : "portal_sync_runs"
    WsusServer ||--o{ MonitoringSnapshot : "metrics_5min"
    WsusServer ||--o{ ServerUpdateSnapshot : "update_snapshots"
    WsusServer ||--o{ ComputerStatusSnapshot : "computer_snapshots"
    WsusServer ||--o{ UpdateStatusHistory : "status_changes"
    WsusServer ||--o{ ActivityLog : "logs"

    UpdateClassification ||--o{ Update : "classifies"
    Update ||--o{ ServerUpdate : "mapped_on"
    Update ||--o{ UpdateKbArticle : "has_kbs"
    Update ||--o{ UpdateCategoryMapping : "belongs_to"
    Update ||--o{ UpdateMetadataVersion : "revisions"
    Update ||--o{ ComputerUpdateStatus : "canonical_status"

    UpdateCategory ||--o{ UpdateCategoryMapping : "contains"
    UpdateCategory |o--o{ UpdateCategory : "parent"

    ServerUpdate ||--o{ UpdateApproval : "approved_for"
    ServerUpdate ||--o{ ComputerUpdateStatus : "status_per_host"
    ServerUpdate ||--o{ ServerUpdateSnapshot : "state_versions"
    ServerUpdate ||--o{ UpdateStatusHistory : "update_changes"

    ComputerGroup ||--o{ Computer : "primary_group"
    ComputerGroup ||--o{ ComputerGroupMembership : "members"
    ComputerGroup ||--o{ UpdateApproval : "target_group"

    Computer ||--o{ ComputerGroupMembership : "belongs_to"
    Computer ||--o{ ComputerUpdateStatus : "install_states"
    Computer ||--o{ ComputerStatusSnapshot : "host_versions"
    Computer ||--o{ UpdateStatusHistory : "status_changes"
    Computer ||--o{ ActivityLog : "logs"
```

---

## 2. Canonical Patch Identity Strategy

### 2.1 The Problem
Different WSUS servers (or downstream/bridge instances) can assign independent local patch identifiers (`localPatchId`) to the exact same Microsoft patch, or host multiple revisions (`revisionNumber`: `100`, `200`) of the same Update GUID. Additionally, many updates (such as Microsoft Edge or driver packages) have empty `knowledgebaseArticles: []`. Using `localPatchId`, `title`, or `kbNumber` alone as a global key causes either massive cross-server duplication or dangerous false merges.

### 2.2 Strategy Comparison

| Strategy | Identity Key | Pros | Cons / Risks | Verdict |
|---|---|---|---|---|
| **Option A: KB Number + Title** | `(kbNumber, title)` | Human-readable; aligns with KB search | **Fails** when `knowledgebaseArticles` is `[]` (Edge/Drivers); 1 KB spans multiple OS/Architectures/Revisions; Titles vary | Rejected |
| **Option B: Raw Update GUID Only** | `updateId` (UUID) | Simple for standard Microsoft Catalog updates | Collapses distinct `revisionNumber` updates; fails if a server uses non-GUID local numeric IDs | Insufficient |
| **Option C: Hybrid Canonical Fingerprint** | Surrogate `Update.id` + `canonicalFingerprint` + `ServerUpdate(serverId, localPatchId)` | Deduplicates identical GUID+Revision across all WSUS servers; isolates non-GUID local patches safely; supports zero-KB updates; extensible | Requires deterministic normalization and hashing during sync | **Selected** |

### 2.3 Selected Strategy: Hybrid Canonical Fingerprint

Every ingested update computes a deterministic `canonicalFingerprint` and `identityStrategy`:

1. **Strategy 1 (`ms_guid_rev`) — Primary (Standard WSUS Updates)**:
   - When `updateGuid` is a valid RFC-4122 UUID:
     - `canonicalFingerprint = "ms-guid:" + updateGuid.toLowerCase() + ":rev:" + revisionNumber`
   - Guarantees that `caf81593-66bc-4c5a-9514-820df04d3ad9` rev `100` discovered on `WSUS-PT1`, `WSUS-PT2`, and `SVPLDWSUS4WS` resolves to **one** `Update` row, regardless of any server-local integer `localPatchId`.
2. **Strategy 2 (`file_hash_rev`) — Secondary (Non-GUID Updates with Verified Package Hash)**:
   - If `updateGuid` is absent/non-standard but `UpdateDetailDto.files` provides SHA/file hashes:
     - `canonicalFingerprint = "file-hash:" + sha256(sorted(fileHashes).join("|") + ":rev:" + revisionNumber)`
3. **Strategy 3 (`local_scoped`) — Safe Fallback (Never Auto-Merge Unverified Patches)**:
   - If neither a standard Update GUID nor a file hash exists:
     - `canonicalFingerprint = "local:" + serverId + ":" + localPatchId + ":rev:" + revisionNumber`
   - Prevents false merges between unrelated custom/local patches across servers.

---

## 3. Data Classification & Storage Optimization

### 3.1 Table Categorization

| Category | Tables | Storage Behavior |
|---|---|---|
| **Master / Canonical** | `Update`, `UpdateClassification`, `UpdateCategory`, `UpdateCategoryMapping`, `UpdateKbArticle` | Stored **once** globally across all WSUS servers; no duplicated titles/descriptions per server |
| **Metadata Revision Audit** | `UpdateMetadataVersion` | Inserted **only** when `Update.metadataHash` changes |
| **Server-Specific Mapping** | `WsusServer`, `ServerUpdate`, `UpdateApproval`, `ComputerGroup`, `Computer`, `ComputerGroupMembership` | Upserted per server; stores `localPatchId`, approval consensus, supersedence, install counts |
| **Relationship / Compliance** | `ComputerUpdateStatus` | One row per `(computerId, serverUpdateId)`; links to canonical `updateId` for fast cross-server queries |
| **5-Minute Metrics** | `MonitoringSnapshot`, `SyncRun` | One lightweight numeric row per server per 5-minute bucket (`MonitoringSnapshot`) + 1 audit row per sync (`SyncRun`) |
| **Change-Only History** | `ServerUpdateSnapshot`, `ComputerStatusSnapshot`, `UpdateStatusHistory` | Inserted **only** when `contentHash`, `statusHash`, or `installationStatus` actually changes |
| **Upstream & Portal Logs** | `SynchronizationHistory`, `ActivityLog`, `SystemSetting` | Upstream WSUS sync runs, portal operational audit events, threshold configuration |

### 3.2 Storage Growth Control
- Raw WSUS API JSON responses are **never** stored repeatedly per sync tick.
- `ServerUpdateSnapshot` and `ComputerStatusSnapshot` use SHA-256 `contentHash` / `statusHash` comparisons so an unchanged 5-minute cycle creates **0** new snapshot rows for updates or computers.
- `UpdateDetailDto.supersedesUpdateIds` (400+ GUIDs per update) is not stored redundantly as raw JSON blobs; supersedence state is captured via `isSuperseded` on `ServerUpdate`.

---

## 4. Indexing Strategy

| Table | Index / Unique Constraint | Query Pattern Supported |
|---|---|---|
| `Update` | `UNIQUE(canonicalFingerprint)` | Idempotent canonical patch lookup & deduplication |
| `Update` | `INDEX(updateGuid, revisionNumber)` | Multi-revision comparison for the same Microsoft Update GUID |
| `Update` | `INDEX(classificationId, releaseDate)` | Filtered catalog views sorted by release date |
| `Update` | `INDEX(primaryKbNumber)` | Fast KB display and single-KB lookup |
| `UpdateKbArticle` | `UNIQUE(updateId, kbNumber)`, `INDEX(kbNumber)` | Exact KB search across multi-KB patches without full table scan |
| `ServerUpdate` | `UNIQUE(serverId, localPatchId)` | Fast lookup from server-local ID during ingestion |
| `ServerUpdate` | `UNIQUE(serverId, updateId)` | Guarantees 1 mapping per canonical update per server |
| `ServerUpdate` | `INDEX(serverId, approvalStatus, isSuperseded)` | Server update lists & active/mandatory patch filtering |
| `ServerUpdate` | `INDEX(updateId, serverId)` | Multi-server patch comparison (`Updates` detail & matrix views) |
| `ServerUpdate` | `INDEX(serverId, isMissingFromSource)` | Filtering active vs missing/retired catalog entries |
| `Computer` | `UNIQUE(serverId, wsusComputerId)`, `UNIQUE(serverId, computerName)` | Idempotent host upsert & duplicate FQDN detection |
| `Computer` | `INDEX(serverId, clientStatus)`, `INDEX(rebootRequired)` | Fleet reporting/reboot KPI counts |
| `ComputerUpdateStatus` | `UNIQUE(computerId, serverUpdateId)` | Idempotent status upsert |
| `ComputerUpdateStatus` | `INDEX(serverId, installationStatus)` | Server-wide installed/needed/failed `GROUP BY` aggregations |
| `ComputerUpdateStatus` | `INDEX(updateId, installationStatus)` | Fleet-wide compliance rollups per canonical update |
| `ComputerUpdateStatus` | `INDEX(computerId, installationStatus)` | Endpoint drill-down & client compliance calculation |
| `MonitoringSnapshot` | `UNIQUE(serverId, snapshotDate)` | 5-minute time-bucket upserts & trend charts |
| `ServerUpdateSnapshot` | `UNIQUE(serverUpdateId, version)`, `INDEX(serverUpdateId, capturedAt DESC)` | Historical version timeline per server update |
| `ComputerStatusSnapshot` | `UNIQUE(computerId, version)`, `INDEX(computerId, capturedAt DESC)` | Historical state timeline per managed endpoint |
| `UpdateStatusHistory` | `INDEX(computerId, changedAt DESC)`, `INDEX(serverUpdateId, changedAt DESC)` | Audit trail of patch state transitions (`needed` → `installed`/`failed`) |
