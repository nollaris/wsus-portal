import assert from "node:assert/strict";
import test from "node:test";
import { findDuplicateKeys } from "@/lib/key-validation";
import { aggregateUpdatesByKb } from "@/server/services/aggregation";
import type { WsusDataset } from "@/types/wsus";

test("findDuplicateKeys detects repeated keys and returns empty for unique keys", () => {
  assert.deepEqual(
    findDuplicateKeys(["a", "b", "c"], (x) => x),
    []
  );
  assert.deepEqual(
    findDuplicateKeys(
      [
        { id: "ee77c534-bc36-49cd-9780-0ef1bc50dccf" },
        { id: "srv-2" },
        { id: "ee77c534-bc36-49cd-9780-0ef1bc50dccf" },
      ],
      (x) => x.id
    ),
    ["ee77c534-bc36-49cd-9780-0ef1bc50dccf"]
  );
});

test("aggregateUpdatesByKb produces one unique perServer entry per serverId even when multiple patches share a KB", () => {
  const serverId = "ee77c534-bc36-49cd-9780-0ef1bc50dccf";
  const serverId2 = "11111111-2222-3333-4444-555555555555";
  const now = "2026-12-18T08:00:00.000Z";

  const dataset: WsusDataset = {
    servers: [
      {
        id: serverId,
        name: "SVPLDWSUS4WS",
        hostname: "svpldwsus4ws.local",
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
        id: serverId2,
        name: "WSUS-PT2",
        hostname: "wsus-pt2.local",
        ipAddress: "10.102.254.33",
        port: 8530,
        useSsl: false,
        serverVersion: "10.0.20348.6016",
        description: "",
        location: "PT2",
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
      { id: "grp-1", serverId, name: "All Computers", description: "", createdAt: now },
      { id: "grp-2", serverId: serverId2, name: "All Computers", description: "", createdAt: now },
    ],
    computers: [
      {
        id: "comp-1",
        serverId,
        groupId: "grp-1",
        computerName: "PC-01",
        fqdn: "pc-01.local",
        ipAddress: "10.0.0.1",
        operatingSystem: "Windows 11",
        osVersion: "23H2",
        osBuild: "22631",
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
        id: "comp-2",
        serverId: serverId2,
        groupId: "grp-2",
        computerName: "PC-02",
        fqdn: "pc-02.local",
        ipAddress: "10.0.0.2",
        operatingSystem: "Windows 10",
        osVersion: "22H2",
        osBuild: "19045",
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
    ],
    // Same KB5127692 appears twice on serverId (e.g. Windows 10 variant and Windows 11 variant) + once on serverId2
    updates: [
      {
        id: "su-win11",
        serverId,
        classificationId: "cls-sec",
        externalUpdateId: "guid-win11",
        kbNumber: "KB5127692",
        title: "2026-10 Cumulative Update for Windows 11 (KB5127692)",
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
        id: "su-win10",
        serverId,
        classificationId: "cls-sec",
        externalUpdateId: "guid-win10",
        kbNumber: "KB5127692",
        title: "2026-10 Cumulative Update for Windows 10 (KB5127692)",
        product: "Windows 10",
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
        id: "su-pt2-win10",
        serverId: serverId2,
        classificationId: "cls-sec",
        externalUpdateId: "guid-win10",
        kbNumber: "KB5127692",
        title: "2026-10 Cumulative Update for Windows 10 (KB5127692)",
        product: "Windows 10",
        architecture: "x64",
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
      {
        id: "st-1",
        serverId,
        computerId: "comp-1",
        updateId: "su-win11",
        installationStatus: "installed",
        installedAt: now,
        lastAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-2",
        serverId,
        computerId: "comp-1",
        updateId: "su-win10",
        installationStatus: "not_applicable",
        installedAt: null,
        lastAttemptAt: null,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: "st-3",
        serverId: serverId2,
        computerId: "comp-2",
        updateId: "su-pt2-win10",
        installationStatus: "needed",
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

  const aggregated = aggregateUpdatesByKb(dataset);
  assert.equal(aggregated.length, 1);

  const kb = aggregated[0];
  assert.equal(kb.serversCount, 2);
  assert.equal(kb.perServer.length, 2);
  assert.deepEqual(
    findDuplicateKeys(kb.perServer, (ps) => ps.serverId),
    []
  );

  const sv1 = kb.perServer.find((ps) => ps.serverId === serverId);
  assert.ok(sv1);
  assert.deepEqual(sv1.updateIds, ["su-win11", "su-win10"]);
  assert.equal(sv1.installedCount, 1);
  assert.equal(sv1.notApplicableCount, 0); // comp-1's highest severity ("installed") wins over "not_applicable"
});
