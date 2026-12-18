import assert from "node:assert/strict";
import test from "node:test";
import {
  computeComputerStatusHash,
  computeServerUpdateContentHash,
} from "@/server/services/canonical-identity";
import {
  floorToFiveMinutes,
  nextVersionNumber,
  shouldCreateSnapshot,
} from "@/worker/snapshot-manager";

test("computeServerUpdateContentHash stays identical when state does not change", () => {
  const base = {
    approvalStatus: "approved",
    isDeclined: false,
    isSuperseded: false,
    hasStaleApprovals: false,
    installedCount: 20,
    neededCount: 10,
    failedCount: 2,
    pendingRebootCount: 1,
    notApplicableCount: 4,
    unknownCount: 0,
  };

  const hash1 = computeServerUpdateContentHash(base);
  const hash2 = computeServerUpdateContentHash({ ...base });
  const hashChanged = computeServerUpdateContentHash({
    ...base,
    installedCount: 21,
    neededCount: 9,
  });

  assert.equal(hash1, hash2);
  assert.equal(shouldCreateSnapshot(hash1, hash2), false);
  assert.equal(nextVersionNumber(1, hash1, hash2), 1);

  assert.notEqual(hash1, hashChanged);
  assert.equal(shouldCreateSnapshot(hash1, hashChanged), true);
  assert.equal(nextVersionNumber(1, hash1, hashChanged), 2);
});

test("computeComputerStatusHash detects changes and ignores groupId order", () => {
  const h1 = computeComputerStatusHash({
    clientStatus: "reporting",
    rebootRequired: false,
    operatingSystem: "Windows 10 Pro",
    ipAddress: "10.102.103.48",
    installedCount: 21,
    neededCount: 80,
    failedCount: 0,
    groupIds: ["grp-b", "grp-a"],
  });
  const h2 = computeComputerStatusHash({
    clientStatus: "reporting",
    rebootRequired: false,
    operatingSystem: "Windows 10 Pro",
    ipAddress: "10.102.103.48",
    installedCount: 21,
    neededCount: 80,
    failedCount: 0,
    groupIds: ["grp-a", "grp-b"],
  });
  const hReboot = computeComputerStatusHash({
    clientStatus: "reporting",
    rebootRequired: true,
    operatingSystem: "Windows 10 Pro",
    ipAddress: "10.102.103.48",
    installedCount: 21,
    neededCount: 80,
    failedCount: 0,
    groupIds: ["grp-a", "grp-b"],
  });

  assert.equal(h1, h2);
  assert.notEqual(h1, hReboot);
});

test("floorToFiveMinutes aligns timestamps to 5-minute UTC buckets", () => {
  const d1 = new Date("2026-12-18T10:03:42.123Z");
  const d2 = new Date("2026-12-18T10:04:59.999Z");
  const d3 = new Date("2026-12-18T10:05:00.001Z");

  assert.equal(
    floorToFiveMinutes(d1).toISOString(),
    "2026-12-18T10:00:00.000Z"
  );
  assert.equal(
    floorToFiveMinutes(d2).toISOString(),
    "2026-12-18T10:00:00.000Z"
  );
  assert.equal(
    floorToFiveMinutes(d3).toISOString(),
    "2026-12-18T10:05:00.000Z"
  );
});
