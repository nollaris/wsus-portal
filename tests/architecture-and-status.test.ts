import assert from "node:assert/strict";
import test from "node:test";
import {
  detectUpdateArchitecture,
  mapWsusInstallationState,
  normalizeComputerArchitecture,
} from "@/server/services/architecture";
import { computeCanonicalUpdateIdentity } from "@/server/services/canonical-identity";
import { aggregateUpdatesByKb } from "@/server/services/aggregation";
import type { WsusDataset } from "@/types/wsus";

test("normalizeComputerArchitecture normalizes valid architectures and returns UNKNOWN without guessing from name", () => {
  assert.equal(normalizeComputerArchitecture("AMD64"), "x64");
  assert.equal(normalizeComputerArchitecture("x64"), "x64");
  assert.equal(normalizeComputerArchitecture("x86"), "x86");
  assert.equal(normalizeComputerArchitecture("ARM64"), "ARM64");
  assert.equal(normalizeComputerArchitecture("ARM"), "ARM");
  assert.equal(normalizeComputerArchitecture(null), "UNKNOWN");
  assert.equal(normalizeComputerArchitecture(""), "UNKNOWN");
  assert.equal(normalizeComputerArchitecture("   "), "UNKNOWN");
});

test("detectUpdateArchitecture distinguishes ARM vs ARM64, x86 vs x64, and uses NOT_SPECIFIED when absent", () => {
  assert.equal(
    detectUpdateArchitecture({
      title: "2026-12 Cumulative Update for Windows 11 for x64-based Systems (KB5137282)",
    }),
    "x64"
  );
  assert.equal(
    detectUpdateArchitecture({
      title: "2026-12 Cumulative Update for Windows 10 for x86-based Systems (KB5137282)",
    }),
    "x86"
  );
  assert.equal(
    detectUpdateArchitecture({
      title: "2026-12 Cumulative Update for Windows 11 for arm64-based Systems (KB5137282)",
    }),
    "ARM64"
  );
  assert.equal(
    detectUpdateArchitecture({
      title: "Security Update for Windows RT ARM (KB5000001)",
    }),
    "ARM"
  );
  assert.equal(
    detectUpdateArchitecture({
      title: "Windows Malicious Software Removal Tool - v5.146 (KB890830)",
    }),
    "NOT_SPECIFIED"
  );
  assert.equal(
    detectUpdateArchitecture({
      title: "Generic Update",
      fileNames: ["windows11.0-kb5137282-arm64.msu"],
    }),
    "ARM64"
  );
});

test("mapWsusInstallationState maps WSUS states strictly and never turns Unknown or NotApplicable into installed", () => {
  assert.equal(mapWsusInstallationState("Installed"), "installed");
  assert.equal(
    mapWsusInstallationState("InstalledPendingReboot"),
    "installed_pending_reboot"
  );
  assert.equal(mapWsusInstallationState("NotInstalled"), "needed");
  assert.equal(mapWsusInstallationState("Downloaded"), "pending");
  assert.equal(mapWsusInstallationState("Failed"), "failed");
  assert.equal(mapWsusInstallationState("NotApplicable"), "not_applicable");
  assert.equal(mapWsusInstallationState("Unknown"), "unknown");
  assert.equal(mapWsusInstallationState(null), "unknown");
});

test("aggregateUpdatesByKb isolates x64, ARM64, revisions, and merges only identical canonical updates across servers", () => {
  const srv1 = "ee77c534-bc36-49cd-9780-0ef1bc50dccf";
  const srv2 = "71af7738-d458-4861-b833-c0d3290eca9a";
  const now = "2026-12-18T08:00:00.000Z";

  // Same canonical ID across two servers even though localPatchIds differ (1001 vs 2055)
  const fpX64Rev100 = computeCanonicalUpdateIdentity({
    serverId: srv1,
    localPatchId: "1001",
    updateGuid: "e62c53df-97fd-4619-ab2b-6ad484f52fc5",
    revisionNumber: 100,
  });
  const fpX64Rev100Srv2 = computeCanonicalUpdateIdentity({
    serverId: srv2,
    localPatchId: "2055",
    updateGuid: "e62c53df-97fd-4619-ab2b-6ad484f52fc5",
    revisionNumber: 100,
  });
  assert.equal(fpX64Rev100.canonicalFingerprint, fpX64Rev100Srv2.canonicalFingerprint);

  // Distinct revision (rev 200) must produce a different canonical identity
  const fpX64Rev200 = computeCanonicalUpdateIdentity({
    serverId: srv1,
    localPatchId: "1002",
    updateGuid: "e62c53df-97fd-4619-ab2b-6ad484f52fc5",
    revisionNumber: 200,
  });
  assert.notEqual(fpX64Rev100.canonicalFingerprint, fpX64Rev200.canonicalFingerprint);

  const canonX64Rev100 = "canon-x64-rev100";
  const canonX64Rev200 = "canon-x64-rev200";
  const canonArm64Rev100 = "canon-arm64-rev100";

  const dataset: WsusDataset = {
    servers: [
      {
        id: srv1,
        name: "SVPLDWSUS4WS",
        hostname: "svpld.local",
        ipAddress: "10.102.254.32",
        port: 8530,
        useSsl: false,
        serverVersion: "10.0.20348.6016",
        description: "",
        location: "PLD",
        monitoringEnabled: true,
        connectionStatus: "connected",
        lastConnectedAt: now,
        lastSyncAt: now,
        lastSyncStatus: "succeeded",
        nextScheduledSyncAt: now,
        syncIntervalHours: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: srv2,
        name: "SVPTWWSUS4WS",
        hostname: "svptw.local",
        ipAddress: "10.60.254.32",
        port: 8530,
        useSsl: false,
        serverVersion: "10.0.20348.6016",
        description: "",
        location: "PTW",
        monitoringEnabled: true,
        connectionStatus: "connected",
        lastConnectedAt: now,
        lastSyncAt: now,
        lastSyncStatus: "succeeded",
        nextScheduledSyncAt: now,
        syncIntervalHours: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    computerGroups: [
      { id: "grp-1", serverId: srv1, name: "All Computers", description: "", createdAt: now },
      { id: "grp-2", serverId: srv2, name: "All Computers", description: "", createdAt: now },
    ],
    computers: [
      {
        id: "comp-x64-1",
        serverId: srv1,
        groupId: "grp-1",
        computerName: "PC-X64-01",
        fqdn: "pc-x64-01.local",
        ipAddress: "10.0.0.10",
        operatingSystem: "Windows 11 Pro",
        osVersion: "24H2",
        osBuild: "26100",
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
        id: "comp-arm64-1",
        serverId: srv2,
        groupId: "grp-2",
        computerName: "PC-ARM64-01",
        fqdn: "pc-arm64-01.local",
        ipAddress: "10.0.0.20",
        operatingSystem: "Windows 11 Pro",
        osVersion: "24H2",
        osBuild: "26100",
        architecture: "ARM64",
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
    ],
    updates: [
      {
        id: "su-1-x64-r100",
        canonicalUpdateId: canonX64Rev100,
        revisionNumber: 100,
        serverId: srv1,
        classificationId: "cls-sec",
        externalUpdateId: "1001",
        kbNumber: "KB5137282",
        title: "2026-12 Cumulative Update for .NET Framework for Windows 11 for x64 (KB5137282)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Critical",
        releaseDate: now,
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "su-2-x64-r100",
        canonicalUpdateId: canonX64Rev100,
        revisionNumber: 100,
        serverId: srv2,
        classificationId: "cls-sec",
        externalUpdateId: "2055",
        kbNumber: "KB5137282",
        title: "2026-12 Cumulative Update for .NET Framework for Windows 11 for x64 (KB5137282)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Critical",
        releaseDate: now,
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "su-1-x64-r200",
        canonicalUpdateId: canonX64Rev200,
        revisionNumber: 200,
        serverId: srv1,
        classificationId: "cls-sec",
        externalUpdateId: "1002",
        kbNumber: "KB5137282",
        title: "2026-12 Cumulative Update for .NET Framework for Windows 11 for x64 (KB5137282)",
        product: "Windows 11",
        architecture: "x64",
        msrcSeverity: "Critical",
        releaseDate: now,
        approvalStatus: "not_approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "su-1-arm64-r100",
        canonicalUpdateId: canonArm64Rev100,
        revisionNumber: 100,
        serverId: srv1,
        classificationId: "cls-sec",
        externalUpdateId: "1003",
        kbNumber: "KB5137282",
        title: "2026-12 Cumulative Update for .NET Framework for Windows 11 for arm64 (KB5137282)",
        product: "Windows 11",
        architecture: "ARM64",
        msrcSeverity: "Critical",
        releaseDate: now,
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "su-2-arm64-r100",
        canonicalUpdateId: canonArm64Rev100,
        revisionNumber: 100,
        serverId: srv2,
        classificationId: "cls-sec",
        externalUpdateId: "2099",
        kbNumber: "KB5137282",
        title: "2026-12 Cumulative Update for .NET Framework for Windows 11 for arm64 (KB5137282)",
        product: "Windows 11",
        architecture: "ARM64",
        msrcSeverity: "Critical",
        releaseDate: now,
        approvalStatus: "approved",
        isSuperseded: false,
        description: "",
        createdAt: now,
        updatedAt: now,
      },
    ],
    computerUpdateStatuses: [
      // x64 PC installed x64 rev 100; NotApplicable on ARM64 rev 100; Unknown on x64 rev 200
      {
        id: "st-x64-on-x64",
        serverId: srv1,
        computerId: "comp-x64-1",
        updateId: "su-1-x64-r100",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-x64-on-arm64",
        serverId: srv1,
        computerId: "comp-x64-1",
        updateId: "su-1-arm64-r100",
        installationStatus: "not_applicable",
        installedAt: null,
        lastAttemptAt: null,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-x64-on-r200",
        serverId: srv1,
        computerId: "comp-x64-1",
        updateId: "su-1-x64-r200",
        installationStatus: "unknown",
        installedAt: null,
        lastAttemptAt: null,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      // ARM64 PC on srv2 installed ARM64 rev 100 and is NotApplicable on x64 rev 100
      {
        id: "st-arm64-on-arm64",
        serverId: srv2,
        computerId: "comp-arm64-1",
        updateId: "su-2-arm64-r100",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-arm64-on-x64",
        serverId: srv2,
        computerId: "comp-arm64-1",
        updateId: "su-2-x64-r100",
        installationStatus: "not_applicable",
        installedAt: null,
        lastAttemptAt: null,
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

  const agg = aggregateUpdatesByKb(dataset);
  // Must stay 3 distinct canonical updates (x64 rev 100, x64 rev 200, ARM64 rev 100)
  assert.equal(agg.length, 3);

  const x64r100 = agg.find((u) => u.canonicalUpdateId === canonX64Rev100);
  const x64r200 = agg.find((u) => u.canonicalUpdateId === canonX64Rev200);
  const arm64r100 = agg.find((u) => u.canonicalUpdateId === canonArm64Rev100);

  assert.ok(x64r100);
  assert.ok(x64r200);
  assert.ok(arm64r100);

  assert.equal(x64r100.architecture, "x64");
  assert.equal(x64r100.serversCount, 2);
  assert.equal(x64r100.installedCount, 1);
  assert.equal(x64r100.notApplicableCount, 1);

  assert.equal(x64r200.revisionNumber, 200);
  assert.equal(x64r200.installedCount, 0);

  assert.equal(arm64r100.architecture, "ARM64");
  assert.equal(arm64r100.serversCount, 2);
  assert.equal(arm64r100.installedCount, 1); // ONLY comp-arm64-1, NEVER comp-x64-1
  assert.equal(arm64r100.notApplicableCount, 1); // comp-x64-1 is NotApplicable
});
