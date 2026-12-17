import assert from "node:assert/strict";
import test from "node:test";
import { generateDemoDataset } from "@/server/data-sources/mock/dataset";
import {
  aggregateUpdatesByKb,
  computeSiteServerHealth,
  deduplicateComputers,
  parseThresholds,
} from "@/server/services/aggregation";
import type { ComputerRecord } from "@/types/wsus";

test("deduplicateComputers keeps latest status report for duplicate FQDN", () => {
  const base: ComputerRecord = {
    id: "id-1",
    serverId: "srv-1",
    groupId: "grp-1",
    computerName: "PT1-APP-001",
    fqdn: "pt1-app-001.corp.local",
    ipAddress: "10.10.20.15",
    operatingSystem: "Windows Server 2022 Datacenter",
    osVersion: "21H2",
    osBuild: "20348.2849",
    architecture: "x64",
    lastStatusReportAt: "2026-12-16T08:00:00.000Z",
    lastSyncAt: "2026-12-16T08:00:00.000Z",
    lastContactAt: "2026-12-16T08:00:00.000Z",
    clientStatus: "stale",
    rebootRequired: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-12-16T08:00:00.000Z",
  };

  const newerDuplicate: ComputerRecord = {
    ...base,
    id: "id-2",
    serverId: "srv-2",
    lastStatusReportAt: "2026-12-17T08:00:00.000Z",
    clientStatus: "reporting",
  };

  const result = deduplicateComputers([base, newerDuplicate]);
  assert.equal(result.canonicalComputers.length, 1);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.canonicalComputers[0].id, "id-2");
  assert.equal(result.canonicalComputers[0].clientStatus, "reporting");
});

test("aggregateUpdatesByKb deduplicates multi-server update rows into unique KBs", () => {
  const dataset = generateDemoDataset();
  const aggregated = aggregateUpdatesByKb(dataset);

  assert.equal(dataset.updates.length, 295);
  assert.equal(aggregated.length, 75);

  const kb = aggregated.find((u) => u.kbNumber === "KB5048685");
  assert.ok(kb, "Expected KB5048685 in aggregated updates");
  assert.equal(kb.serversCount, 5);
  assert.equal(kb.perServer.length, 5);
});

test("computeSiteServerHealth computes weighted patch compliance from raw counts", () => {
  const dataset = generateDemoDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const health = computeSiteServerHealth(dataset, thresholds);

  assert.equal(health.length, 5);
  for (const srv of health) {
    const req = srv.installedCount + srv.pendingUpdates + srv.failedInstallations;
    const expected = req > 0 ? Number(((srv.installedCount / req) * 100).toFixed(1)) : 100;
    assert.equal(srv.patchDeploymentRate, expected);
  }
});
