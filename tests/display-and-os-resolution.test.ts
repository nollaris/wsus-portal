import assert from "node:assert/strict";
import test from "node:test";
import { getApprovalConsensusMeta } from "@/lib/formatters";
import {
  buildComputerGroupNamesMap,
  computeClientSummaries,
  computeSiteServerHealth,
  parseThresholds,
} from "@/server/services/aggregation";
import {
  parseWindowsCumulativeUpdateTitle,
  resolveComputerOperatingSystems,
} from "@/server/services/operating-system";
import type { WsusDataset } from "@/types/wsus";

function buildBaseDataset(): WsusDataset {
  const now = "2026-12-18T00:00:00.000Z";
  return {
    servers: [
      {
        id: "srv-1",
        name: "WSUS-PT1",
        hostname: "wsus-pt1.corp.local",
        ipAddress: "10.10.1.10",
        port: 8530,
        useSsl: false,
        wsusServerGuid: null,
        apiBaseUrl: "http://10.10.1.10:8530/wsusapi",
        apiKeyEnvRef: null,
        apiKeyConfigured: true,
        apiKeyVersion: 1,
        serverVersion: "10.0.20348",
        description: "",
        location: "",
        monitoringEnabled: true,
        connectionStatus: "connected",
        lastConnectedAt: now,
        lastSyncAt: now,
        lastFullCatalogSyncAt: now,
        lastSyncStatus: "succeeded",
        lastError: null,
        nextScheduledSyncAt: now,
        syncIntervalHours: 6,
        syncIntervalMinutes: 5,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "srv-2",
        name: "WSUS-PT2",
        hostname: "wsus-pt2.corp.local",
        ipAddress: "10.10.2.10",
        port: 8530,
        useSsl: false,
        wsusServerGuid: null,
        apiBaseUrl: "http://10.10.2.10:8530/wsusapi",
        apiKeyEnvRef: null,
        apiKeyConfigured: true,
        apiKeyVersion: 1,
        serverVersion: "10.0.20348",
        description: "",
        location: "Branch-2",
        monitoringEnabled: true,
        connectionStatus: "connected",
        lastConnectedAt: now,
        lastSyncAt: now,
        lastFullCatalogSyncAt: now,
        lastSyncStatus: "succeeded",
        lastError: null,
        nextScheduledSyncAt: now,
        syncIntervalHours: 6,
        syncIntervalMinutes: 5,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    computerGroups: [
      { id: "g1-all", serverId: "srv-1", name: "All Computers", description: "", createdAt: now },
      { id: "g1-pilot", serverId: "srv-1", name: "Pilot Phase 1", description: "", createdAt: now },
      { id: "g1-prod", serverId: "srv-1", name: "Production Phase 1", description: "", createdAt: now },
      { id: "g2-all", serverId: "srv-2", name: "All Computers", description: "", createdAt: now },
      { id: "g2-pilot", serverId: "srv-2", name: "Pilot Phase 2", description: "", createdAt: now },
    ],
    computerGroupMemberships: [
      { computerId: "c-1", groupId: "g1-all" },
      { computerId: "c-1", groupId: "g1-pilot" },
      { computerId: "c-2", groupId: "g1-all" },
      { computerId: "c-2", groupId: "g1-pilot" },
      { computerId: "c-2", groupId: "g1-prod" },
      // Cross-server groupId attempt must be ignored because g2-pilot belongs to srv-2
      { computerId: "c-2", groupId: "g2-pilot" },
      { computerId: "c-3", groupId: "g2-all" },
    ],
    computers: [
      {
        id: "c-1",
        serverId: "srv-1",
        groupId: "g1-pilot",
        computerName: "CLIENT-001",
        fqdn: "client-001.corp.local",
        ipAddress: "10.10.1.51",
        operatingSystem: "Windows 10 Pro",
        osVersion: "",
        osBuild: "",
        architecture: "x64",
        lastStatusReportAt: now,
        lastSyncAt: now,
        lastContactAt: now,
        clientStatus: "reporting",
        rebootRequired: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "c-2",
        serverId: "srv-1",
        groupId: "g1-prod",
        computerName: "CLIENT-002",
        fqdn: "client-002.corp.local",
        ipAddress: "10.10.1.52",
        operatingSystem: "Windows 10 Enterprise",
        osVersion: "",
        osBuild: "",
        architecture: "x64",
        lastStatusReportAt: now,
        lastSyncAt: now,
        lastContactAt: now,
        clientStatus: "reporting",
        rebootRequired: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "c-3",
        serverId: "srv-2",
        groupId: "g2-all",
        computerName: "CLIENT-003",
        fqdn: "client-003.corp.local",
        ipAddress: "10.10.2.53",
        operatingSystem: "Windows Server 2022 Standard",
        osVersion: "",
        osBuild: "",
        architecture: "x64",
        lastStatusReportAt: now,
        lastSyncAt: now,
        lastContactAt: now,
        clientStatus: "reporting",
        rebootRequired: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    classifications: [
      { id: "cls-sec", slug: "security-updates", name: "Security Updates", description: "" },
      { id: "cls-upd", slug: "updates", name: "Updates", description: "" },
    ],
    updates: [
      {
        id: "u-win11-25h2",
        serverId: "srv-1",
        classificationId: "cls-sec",
        externalUpdateId: "101",
        kbNumber: "KB5143579",
        title:
          "2026-12 Cumulative Update for Windows 11, version 25H2 for x64-based Systems (KB5143579) (26200.10251)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Critical",
        releaseDate: "2026-12-10T00:00:00.000Z",
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "u-dotnet",
        serverId: "srv-1",
        classificationId: "cls-sec",
        externalUpdateId: "102",
        kbNumber: "KB5137282",
        title:
          "2026-12 Cumulative Update for .NET Framework 3.5 and 4.8.1 for Windows 11, version 25H2 for x64 (KB5137282)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Important",
        releaseDate: "2026-12-15T00:00:00.000Z",
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "u-win11-24h2",
        serverId: "srv-1",
        classificationId: "cls-sec",
        externalUpdateId: "103",
        kbNumber: "KB5046617",
        title:
          "2025-11 Cumulative Update for Windows 11, version 24H2 for x64-based Systems (KB5046617)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Critical",
        releaseDate: "2025-11-12T00:00:00.000Z",
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
    ],
    computerUpdateStatuses: [
      // CLIENT-001 has Windows 11 25H2 Security CU installed + newer .NET CU (must ignore .NET)
      {
        id: "st-1",
        serverId: "srv-1",
        computerId: "c-1",
        updateId: "u-win11-25h2",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-2",
        serverId: "srv-1",
        computerId: "c-1",
        updateId: "u-dotnet",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      // CLIENT-002 only has .NET CU installed + Win11 25H2 CU is "needed" (not installed) + Win11 24H2 CU installed
      {
        id: "st-3",
        serverId: "srv-1",
        computerId: "c-2",
        updateId: "u-dotnet",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-4",
        serverId: "srv-1",
        computerId: "c-2",
        updateId: "u-win11-25h2",
        installationStatus: "needed",
        installedAt: null,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-5",
        serverId: "srv-1",
        computerId: "c-2",
        updateId: "u-win11-24h2",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
    ],
    syncHistories: [],
    monitoringSnapshots: [],
    activityLogs: [],
    systemSettings: [],
  };
}

test("parseWindowsCumulativeUpdateTitle ignores .NET, Defender, SSU, Edge updates", () => {
  assert.equal(
    parseWindowsCumulativeUpdateTitle(
      "2026-12 Cumulative Update for .NET Framework 3.5 and 4.8.1 for Windows 11, version 25H2 for x64 (KB5137282)"
    ),
    null
  );
  assert.equal(
    parseWindowsCumulativeUpdateTitle("Security Intelligence Update for Microsoft Defender Antivirus"),
    null
  );
  assert.equal(
    parseWindowsCumulativeUpdateTitle("Servicing Stack Update for Windows 11 Version 24H2"),
    null
  );

  const parsed = parseWindowsCumulativeUpdateTitle(
    "2026-12 Cumulative Update for Windows 11, version 25H2 for x64-based Systems (KB5143579) (26200.10251)"
  );
  assert.deepEqual(parsed, {
    family: "Windows 11",
    version: "25H2",
    build: "26200.10251",
  });
});

test("OS resolution uses each computer's own latest installed Windows Security CU and falls back to metadata", () => {
  const dataset = buildBaseDataset();
  const resolved = resolveComputerOperatingSystems({
    computers: dataset.computers,
    statuses: dataset.computerUpdateStatuses,
    updates: dataset.updates,
    securityClassificationIds: new Set(["cls-sec"]),
  });

  assert.equal(resolved.get("c-1")?.label, "Windows 11 Pro 25H2");
  assert.equal(resolved.get("c-1")?.source, "latest_security_cumulative_update");

  // CLIENT-002 has 25H2 only as "needed", so it resolves from its own installed 24H2 CU
  assert.equal(resolved.get("c-2")?.label, "Windows 11 Enterprise 24H2");
  assert.equal(resolved.get("c-2")?.source, "latest_security_cumulative_update");

  // CLIENT-003 has no security cumulative updates -> falls back to WSUS metadata
  assert.equal(resolved.get("c-3")?.label, "Windows Server 2022 Standard");
  assert.equal(resolved.get("c-3")?.source, "wsus_metadata");
});

test("Computer group mapping excludes All Computers, isolates across WSUS servers, and shows '-' when empty", () => {
  const dataset = buildBaseDataset();
  const groupMap = buildComputerGroupNamesMap(dataset);
  assert.deepEqual(groupMap.get("c-1"), ["Pilot Phase 1"]);
  // Cross-server g2-pilot must NOT be included for srv-1 computer c-2
  assert.deepEqual(groupMap.get("c-2"), ["Pilot Phase 1", "Production Phase 1"]);
  // c-3 only belongs to All Computers -> empty list
  assert.deepEqual(groupMap.get("c-3"), []);

  const summaries = computeClientSummaries(dataset, parseThresholds([]));
  const c1 = summaries.find((c) => c.id === "c-1");
  const c2 = summaries.find((c) => c.id === "c-2");
  const c3 = summaries.find((c) => c.id === "c-3");
  assert.equal(c1?.groupName, "Pilot Phase 1");
  assert.equal(c2?.groupName, "Pilot Phase 1, Production Phase 1");
  assert.equal(c3?.groupName, "-");
});

test("Server siteCode never fabricates site names from ServerName", () => {
  const dataset = buildBaseDataset();
  const health = computeSiteServerHealth(dataset, parseThresholds([]));
  const srv1 = health.find((s) => s.id === "srv-1");
  const srv2 = health.find((s) => s.id === "srv-2");
  // srv-1 has location: "" -> must remain "", never "WSUS"
  assert.equal(srv1?.siteCode, "");
  assert.equal(srv1?.name, "WSUS-PT1");
  // srv-2 has real location "Branch-2"
  assert.equal(srv2?.siteCode, "Branch-2");
});

test("Approval consensus filter label omits 'All Sites'", () => {
  assert.equal(getApprovalConsensusMeta("all_approved").label, "Approved");
  assert.equal(getApprovalConsensusMeta("declined").label, "Declined");
  assert.equal(getApprovalConsensusMeta("not_approved").label, "Not Approved");
});
