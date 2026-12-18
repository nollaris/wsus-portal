import assert from "node:assert/strict";
import test from "node:test";
import {
  computeCanonicalUpdateIdentity,
  computeUpdateMetadataHash,
  extractPrimaryKbNumber,
  normalizeKbArticles,
  normalizeKbNumber,
} from "@/server/services/canonical-identity";

test("normalizeKbNumber standardizes numeric and prefixed KB numbers", () => {
  assert.equal(normalizeKbNumber("5127692"), "KB5127692");
  assert.equal(normalizeKbNumber(" kb5048685 "), "KB5048685");
  assert.equal(normalizeKbNumber("KB890830"), "KB890830");
  assert.equal(normalizeKbNumber("   "), "");
});

test("normalizeKbArticles deduplicates and sorts KB arrays", () => {
  assert.deepEqual(normalizeKbArticles(["5127692", "KB5127692", "890830"]), [
    "KB5127692",
    "KB890830",
  ]);
  assert.deepEqual(normalizeKbArticles([]), []);
});

test("extractPrimaryKbNumber falls back to title KB extraction or null", () => {
  assert.equal(extractPrimaryKbNumber(["5127692"], "Title"), "KB5127692");
  assert.equal(
    extractPrimaryKbNumber([], "Cumulative Update (KB5048685) for Windows"),
    "KB5048685"
  );
  assert.equal(
    extractPrimaryKbNumber([], "Microsoft Edge-Beta Channel Version 155 Update"),
    null
  );
});

test("computeCanonicalUpdateIdentity produces identical fingerprint across servers for same GUID+revision", () => {
  const guid = "CAF81593-66BC-4C5A-9514-820DF04D3AD9";
  const srv1 = computeCanonicalUpdateIdentity({
    serverId: "server-pt1",
    localPatchId: "1001",
    updateGuid: guid,
    revisionNumber: 200,
  });
  const srv2 = computeCanonicalUpdateIdentity({
    serverId: "server-pt2",
    localPatchId: "2055",
    updateGuid: guid.toLowerCase(),
    revisionNumber: 200,
  });
  const srv2Rev100 = computeCanonicalUpdateIdentity({
    serverId: "server-pt2",
    localPatchId: "2056",
    updateGuid: guid,
    revisionNumber: 100,
  });

  assert.equal(srv1.identityStrategy, "ms_guid_rev");
  assert.equal(srv1.canonicalFingerprint, srv2.canonicalFingerprint);
  assert.notEqual(srv1.canonicalFingerprint, srv2Rev100.canonicalFingerprint);
});

test("computeCanonicalUpdateIdentity uses file_hash_rev when GUID is missing but file hashes exist", () => {
  const srv1 = computeCanonicalUpdateIdentity({
    serverId: "server-pt1",
    localPatchId: "1001",
    updateGuid: null,
    revisionNumber: 1,
    fileHashes: ["2A429E28E95EDDEEA8495A8850A11C4D6E2ECA22"],
  });
  const srv2 = computeCanonicalUpdateIdentity({
    serverId: "server-pt2",
    localPatchId: "2055",
    updateGuid: null,
    revisionNumber: 1,
    fileHashes: ["2a429e28e95eddeea8495a8850a11c4d6e2eca22"],
  });

  assert.equal(srv1.identityStrategy, "file_hash_rev");
  assert.equal(srv1.canonicalFingerprint, srv2.canonicalFingerprint);
});

test("computeCanonicalUpdateIdentity never merges unverified local-only patches across servers", () => {
  const srv1 = computeCanonicalUpdateIdentity({
    serverId: "server-pt1",
    localPatchId: "1001",
    updateGuid: null,
    revisionNumber: 1,
  });
  const srv2 = computeCanonicalUpdateIdentity({
    serverId: "server-pt2",
    localPatchId: "1001",
    updateGuid: null,
    revisionNumber: 1,
  });

  assert.equal(srv1.identityStrategy, "local_scoped");
  assert.notEqual(srv1.canonicalFingerprint, srv2.canonicalFingerprint);
});

test("computeUpdateMetadataHash is deterministic regardless of KB order", () => {
  const h1 = computeUpdateMetadataHash({
    title: "Security Update",
    description: "Fixes CVE",
    classificationId: "cls-1",
    msrcSeverity: "Critical",
    releaseDateIso: "2026-10-13T17:00:00.000Z",
    kbNumbers: ["KB5001", "KB5002"],
  });
  const h2 = computeUpdateMetadataHash({
    title: "Security Update",
    description: "Fixes CVE",
    classificationId: "cls-1",
    msrcSeverity: "Critical",
    releaseDateIso: "2026-10-13T17:00:00.000Z",
    kbNumbers: ["KB5002", "KB5001"],
  });
  assert.equal(h1, h2);
});
