# WSUS RESTful API Reference

Verified directly against OpenAPI 3.0.1 specification (`http://10.102.254.32:8530/wsusapi/swagger/v1/swagger.json`) and live read-only `GET` responses from server **`SVPLDWSUS4WS`** (WSUS `10.0.20348.6016`, `serverId: ea68714b-1897-4a18-9f03-12cf9d026f45`).

> **Scope & Safety:** Portal synchronization uses **read-only `GET` endpoints only**. Write/destructive endpoints from the Swagger spec (`POST`, `PUT`, `DELETE`) are listed only where relevant for reference and are not invoked during automated synchronization.

---

## 1. Authentication & Transport

- **Protocol**: HTTP / HTTPS (`baseUrl`, e.g., `http://10.102.254.32:8530/wsusapi`)
- **Authentication**: API Key via HTTP header `X-Api-Key: <API_KEY>` (OpenAPI SecurityScheme `ApiKey`)
- **Content-Type**: `application/json` (errors follow RFC 7807 `ProblemDetails`: `{ type, title, status, detail, instance }`)
- **Runtime**: `.NET 8.0.34` Bridge (`WsusSdk` mode, `Microsoft.UpdateServices.Administration` DLL v4.0.0.0 via GAC)

---

## 2. Dashboard-Relevant Endpoints Summary

| Domain | Method | Endpoint | Primary Identifier | Pagination / Filter | DB Target Tables |
|---|---|---|---|---|---|
| Health | `GET` | `/api/v1/health` | `bridge.wsusServerName` | None | `WsusServer`, `SyncRun` |
| Version | `GET` | `/api/v1/version` | `wsusServerVersion` | None | `WsusServer` |
| Server Status | `GET` | `/api/v1/server/status` | Server-level singleton | None | `WsusServer`, `MonitoringSnapshot` |
| Server Config | `GET` | `/api/v1/server/configuration` | `serverId` (GUID) | None | `WsusServer` |
| Classifications | `GET` | `/api/v1/classifications` | `id` (GUID) | None | `UpdateClassification` |
| Products | `GET` | `/api/v1/products` | `id` (GUID, tree) | None | `UpdateCategory` |
| Groups | `GET` | `/api/v1/groups` | `id` (GUID) | None | `ComputerGroup` |
| Computers | `GET` | `/api/v1/computers` | `id` (GUID) | `Page`, `PageSize`, filters | `Computer`, `ComputerGroupMembership`, `ComputerStatusSnapshot` |
| Computer Detail | `GET` | `/api/v1/computers/{id}` | `id` (GUID) | Path `id` | `Computer` (`osArchitecture`, `clientVersion`) |
| Updates | `GET` | `/api/v1/updates` | `updateId` + `revisionNumber` | `Page`, `PageSize<=200`, filters | `Update`, `UpdateKbArticle`, `ServerUpdate`, `ServerUpdateSnapshot` |
| Update Detail | `GET` | `/api/v1/updates/{id}` | `updateId` | Path `id` | `Update`, `UpdateCategoryMapping`, `UpdateMetadataVersion` |
| Update Approvals | `GET` | `/api/v1/updates/{id}/approvals` | `approvalId` | Path `id` | `UpdateApproval` |
| Update Install Status | `GET` | `/api/v1/updates/{id}/installation-status` | `(updateId, computerId)` | `Page`, `PageSize`, `GroupId` | `ComputerUpdateStatus`, `UpdateStatusHistory` |
| Sync History | `GET` | `/api/v1/reports/sync-history` | `id` (GUID) | `Page`, `PageSize`, `FromUtc`, `ToUtc` | `SynchronizationHistory` |
| Reports | `GET` | `/api/v1/reports/updates-summary` | Server-level | None | Cross-check / diagnostics |
| Reports | `GET` | `/api/v1/reports/computers-summary` | Server-level | None | Cross-check / diagnostics |
| Reports | `GET` | `/api/v1/reports/group-summary` | `groupId` | None | Cross-check / diagnostics |
| Downstream | `GET` | `/api/v1/downstream-servers` | `id` (GUID) | None | Optional multi-tier discovery |

---

## 3. Detailed Endpoint Contracts

### 3.1 System & Server Information

#### `GET /api/v1/health`
- **Parameters**: None
- **Response (`HealthStatusDto`)**:
  - `status`: `string | null` (e.g. `"Healthy"`)
  - `apiVersion`: `string | null` (`"1.0.0"`)
  - `contractVersion`: `string | null` (`"1.0"`)
  - `bridge`: `BridgeHealthDto`
    - `connected`: `boolean`
    - `mode`: `string | null` (`"WsusSdk"`)
    - `wsusServerName`: `string | null` (`"SVPLDWSUS4WS"`)
    - `wsusServerVersion`: `string | null` (`"10.0.20348.6016"`)
    - `checkedAtUtc`: `string (date-time)`
    - `message`: `string | null`
- **Expected Size**: < 1 KB. Used by `testServerConnection` and Stage 1 of sync.

#### `GET /api/v1/server/status`
- **Parameters**: None
- **Response (`ServerStatusDto`)**:
  - `computerTargetCount`: `int32`
  - `updateCount`: `int32`
  - `approvedUpdateCount`: `int32`
  - `declinedUpdateCount`: `int32`
  - `expiredUpdateCount`: `int32`
  - `updatesNeededByComputersCount`: `int32`
  - `computersNeedingUpdatesCount`: `int32`
  - `computersWithErrorsCount`: `int32`
  - `computersUpToDateCount`: `int32`
  - `lastSyncTimeUtc`: `string (date-time) | null`
  - `lastSyncResult`: `string | null` (e.g. `"Succeeded"`)

#### `GET /api/v1/server/configuration`
- **Parameters**: None
- **Response (`ServerConfigurationDto`)**:
  - `serverId`: `string | null` (GUID of the WSUS server, e.g. `"ea68714b-1897-4a18-9f03-12cf9d026f45"` → stored in `WsusServer.wsusServerGuid`)
  - `serverVersion`: `string | null`
  - `syncFromMicrosoftUpdate`: `boolean`
  - `upstreamWsusServerName`: `string | null`
  - `upstreamWsusServerPortNumber`: `int32`
  - `upstreamWsusServerUseSsl`: `boolean`
  - `isReplicaServer`: `boolean`
  - `targetingMode`: `string | null` (`"Server"` or `"Client"`)
  - `enabledUpdateLanguages`: `string[] | null`
  - Other proxy/BITS fields (`useProxy`, `proxyName`, `proxyServerPort`, `localContentCachePath`, etc.)

---

### 3.2 Catalog: Classifications & Products

#### `GET /api/v1/classifications`
- **Parameters**: None
- **Response (`ClassificationDto[]`)**:
  - `id`: `string | null` (GUID, e.g. `"0fa1201d-4330-4fa8-8ae9-b877473b6441"`)
  - `title`: `string | null` (`"Security Updates"`, `"Critical Updates"`, `"Updates"`, `"Update Rollups"`, `"Definition Updates"`, etc.)
  - `description`: `string | null`
  - `isSubscribed`: `boolean`
- **Expected Size**: ~10 items (~2 KB).

#### `GET /api/v1/products`
- **Parameters**: None
- **Response (`ProductCategoryDto[]`)** (recursive tree via `children`):
  - `id`: `string | null` (GUID)
  - `title`: `string | null`
  - `type`: `string | null` (`"ProductFamily"`, `"Product"`, `"Company"`)
  - `parentId`: `string | null`
  - `isSubscribed`: `boolean`
  - `children`: `ProductCategoryDto[] | null`
- **Live Benchmark (`SVPLDWSUS4WS`)**: ~4.5s for full category tree. Synced at low frequency (e.g. during full catalog pass or when empty).

---

### 3.3 Computer Groups & Computers

#### `GET /api/v1/groups`
- **Parameters**: None
- **Response (`ComputerGroupDto[]`)**:
  - `id`: `string | null` (GUID)
  - `name`: `string | null` (e.g. `"All Computers"`, `"Pilot"`, `"Unassigned Computers"`)
  - `parentGroupId`: `string | null`
  - `isBuiltIn`: `boolean`
  - `computerCount`: `int32`
- **Expected Size**: ~3–50 items.

#### `GET /api/v1/computers`
- **Query Parameters**:
  - `GroupId`, `Status`, `LastReportedFromUtc`, `LastReportedToUtc`, `Os`, `Ip`, `Name`, `NeedsReboot`, `FailedUpdates`
  - Pagination/Sort: `Page` (int), `PageSize` (int), `SortBy` (string), `SortDir` (`asc` | `desc`)
- **Response (`ComputerSummaryDtoPagedResponse`)**:
  - `items`: `ComputerSummaryDto[] | null`
    - `id`: `string | null` (WSUS ComputerTarget GUID)
    - `fullDomainName`: `string | null` (e.g. `"pld-qc06.paolohospital.local"`)
    - `ipAddress`: `string | null`
    - `osDescription`: `string | null` (e.g. `"Windows 10 Pro"`)
    - `make`: `string | null`
    - `model`: `string | null`
    - `lastReportedStatusTimeUtc`: `string (date-time) | null`
    - `lastSyncTimeUtc`: `string (date-time) | null`
    - `lastSyncResult`: `string | null`
    - `needsReboot`: `boolean`
    - `installedCount`: `int32`
    - `neededCount`: `int32`
    - `failedCount`: `int32`
    - `groupIds`: `string[] | null` (a computer commonly belongs to multiple groups, e.g. `["Pilot", "All Computers"]`)
  - `page`, `pageSize`, `totalCount`, `totalPages`: `int32`

#### `GET /api/v1/computers/{id}`
- **Path Parameter**: `id` (required)
- **Response (`ComputerDetailDto`)**: Adds `osArchitecture` (`"AMD64"`), `clientVersion` (`"1509.2607.1012.0"`), `groupNames` (`string[]`), and `installSummary` (`UpdateInstallSummaryDto`: `installedCount`, `neededCount`, `failedCount`, `installedPendingRebootCount`, `notApplicableCount`, `unknownCount`).
- **Expected Size**: < 1 KB. Fetched only for newly seen computers or when `statusHash` changes.

#### ⚠️ Performance Note on `GET /api/v1/computers/{id}/updates`
- Tested live on `SVPLDWSUS4WS`: `GET /api/v1/computers/{id}/updates?InstallationState=NotInstalled&Page=1&PageSize=10` took **29.18 seconds** for a single computer (and unfiltered timed out at 15s).
- **Guideline**: Do **NOT** loop `/computers/{id}/updates` across all computers in the 5-minute worker. Use `/updates/{id}/installation-status` instead.

---

### 3.4 Updates, Approvals & Installation Status

#### `GET /api/v1/updates`
- **Query Parameters**:
  - Filters: `ApprovalState` (`Approved`, `NotApproved`, `Declined`, etc.), `InstalledState`, `ClassificationId`, `CategoryId`, `Search`, `FromDateUtc`, `ToDateUtc`, `IsDeclined` (bool), `IsSuperseded` (bool), `IsWsusInfrastructure` (bool)
  - Pagination/Sort: `Page`, `PageSize` (**server-enforced max = 200** even if higher requested), `SortBy`, `SortDir`
- **Response (`UpdateSummaryDtoPagedResponse`)**:
  - `items`: `UpdateSummaryDto[] | null`
    - `updateId`: `string | null` (GUID)
    - `revisionNumber`: `int32` (e.g. `100`, `200`)
    - `title`: `string | null`
    - `classification`: `string | null` (classification title, e.g. `"Security Updates"`)
    - `knowledgebaseArticles`: `string[] | null` (**numeric strings without `"KB"` prefix**, e.g. `["5127692"]`, or `[]` for Edge/driver updates)
    - `msrcSeverity`: `string | null` (`"Critical"`, `"Important"`, `"Moderate"`, `"Low"`, `"Unspecified"`)
    - `creationDateUtc`: `string (date-time)`
    - `arrivalDateUtc`: `string (date-time)`
    - `isApproved`: `boolean`
    - `isDeclined`: `boolean`
    - `isSuperseded`: `boolean`
    - `isWsusInfrastructureUpdate`: `boolean`
    - `hasStaleUpdateApprovals`: `boolean`
    - `requiresLicenseAgreementAcceptance`: `boolean`
  - `page`, `pageSize`, `totalCount`, `totalPages`: `int32`
- **Live Benchmark (`SVPLDWSUS4WS`)**:
  - Total catalog: `4,724` updates (24 pages at `PageSize=200`, ~2.3s/page).
  - `ApprovalState=Approved&IsSuperseded=false`: `45` updates (1 page, `382 ms`).

#### `GET /api/v1/updates/{id}`
- **Path Parameter**: `id` (update GUID)
- **Response (`UpdateDetailDto`)**:
  - Adds `description`, `productTitles` (`string[]`), `securityBulletins` (`string[]`), `isLatestRevision` (`boolean`), `releaseNotes` (`string | null`), `bundledUpdateIds` (`string[]`), `supersededByUpdateIds` (`string[]`), `supersedesUpdateIds` (`string[]`, **observed 400+ GUIDs on Edge updates**), `files` (`UpdateFileDto[]`: `fileName`, `totalBytes`, `originUri`, `hash`), `installSummary` (`UpdateInstallSummaryDto`).
- **Guideline**: Because `supersedesUpdateIds` can be large, fetch `/updates/{id}` selectively for new/updated canonical updates or active/approved updates—never all 4,724 updates on every 5-minute tick.

#### `GET /api/v1/updates/{id}/approvals`
- **Path Parameter**: `id`
- **Live Response Note**: Although the Swagger schema describes `UpdateApprovalDto`, live testing on `SVPLDWSUS4WS` returned either a single `UpdateApprovalDto` object or an array depending on approval count—the API client must normalize both single-object and array payloads safely (`Array.isArray(res) ? res : res ? [res] : []`).
- **Fields (`UpdateApprovalDto`)**: `approvalId`, `updateId`, `targetGroupId`, `targetGroupName`, `action` (`"Install"`, `"Uninstall"`, etc.), `creationDateUtc`, `deadlineUtc`, `administratorName`.

#### `GET /api/v1/updates/{id}/installation-status`
- **Path & Query Parameters**: `id` (path), `GroupId`, `Page`, `PageSize`, `SortBy`, `SortDir`
- **Response (`UpdateInstallationStatusDtoPagedResponse`)**:
  - `items`: `UpdateInstallationStatusDto[] | null`
    - `computerId`: `string | null`
    - `computerName`: `string | null` (FQDN)
    - `ipAddress`: `string | null`
    - `installationState`: `string | null` (e.g. `"Installed"`, `"NotInstalled"`, `"Failed"`, `"InstalledPendingReboot"`, `"NotApplicable"`, `"Downloaded"`, `"Unknown"`)
    - `approvalAction`: `string | null`
  - `page`, `pageSize`, `totalCount`, `totalPages`: `int32`
- **Live Benchmark (`SVPLDWSUS4WS`)**: Fast (< 500ms for 37 computers). Ideal for syncing per-computer compliance across active/approved updates every 5 minutes.

---

### 3.5 Synchronization History & Summary Reports

#### `GET /api/v1/reports/sync-history` (and `/api/v1/server/subscription/history`)
- **Query Parameters**: `FromUtc`, `ToUtc`, `Page`, `PageSize`, `SortBy`, `SortDir`
- **Response (`SyncHistoryItemDtoPagedResponse`)**:
  - `items`: `SyncHistoryItemDto[] | null`
    - `id`: `string | null`
    - `startTimeUtc`: `string (date-time)`
    - `endTimeUtc`: `string (date-time) | null`
    - `result`: `string | null` (`"Succeeded"`, `"Failed"`, `"Canceled"`, etc.)
    - `errorText`: `string | null`
    - `source`: `string | null` (`"MicrosoftUpdate"`, `"UpstreamServer"`, `"NotApplicable"`, etc.)
    - `updatesAdded`: `int32 | null`
    - `updatesRevised`: `int32 | null`

#### `GET /api/v1/reports/updates-summary` & `GET /api/v1/reports/computers-summary` & `GET /api/v1/reports/group-summary`
- Lightweight aggregate counts useful for server-side verification and monitoring snapshots.
