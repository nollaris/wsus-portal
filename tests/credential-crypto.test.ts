import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptApiKey,
  encryptApiKey,
  sanitizeConnectionError,
  validateWsusApiUrl,
} from "@/server/security/credential-crypto";
import { classifyWsusConnectionError } from "@/server/wsus-client/factory";
import { WsusApiError } from "@/server/wsus-client/client";

const TEST_MASTER_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("encryptApiKey and decryptApiKey perform authenticated AES-256-GCM round-trip with random IVs", () => {
  const plain = "a47386441aa6366717382757447c6ccd56151d6cfa1ba908d4e3b0daf50140b6";
  const enc1 = encryptApiKey(plain, 1, TEST_MASTER_KEY);
  const enc2 = encryptApiKey(plain, 2, TEST_MASTER_KEY);

  assert.ok(enc1.startsWith("v1:"));
  assert.ok(enc2.startsWith("v2:"));
  assert.notEqual(enc1, enc2);
  assert.equal(decryptApiKey(enc1, TEST_MASTER_KEY), plain);
  assert.equal(decryptApiKey(enc2, TEST_MASTER_KEY), plain);
});

test("decryptApiKey rejects tampered ciphertext or wrong master key", () => {
  const enc = encryptApiKey("my-secret-wsus-api-key", 1, TEST_MASTER_KEY);
  const parts = enc.split(":");
  parts[3] = Buffer.from("tampered").toString("base64");
  const tampered = parts.join(":");

  assert.throws(() => decryptApiKey(tampered, TEST_MASTER_KEY));
  assert.throws(() =>
    decryptApiKey(
      enc,
      "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
    )
  );
});

test("validateWsusApiUrl accepts valid HTTP/HTTPS endpoints and blocks SSRF targets", () => {
  const ok = validateWsusApiUrl("http://10.102.254.32:8530/wsusapi/");
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.normalizedUrl, "http://10.102.254.32:8530/wsusapi");
  }

  assert.equal(validateWsusApiUrl("file:///etc/passwd").valid, false);
  assert.equal(validateWsusApiUrl("http://169.254.169.254/latest/meta-data").valid, false);
  assert.equal(validateWsusApiUrl("http://0.0.0.0:8530/wsusapi").valid, false);
  assert.equal(validateWsusApiUrl("https://user:pass@wsus.local:8531/wsusapi").valid, false);
});

test("sanitizeConnectionError redacts API key values and classifyWsusConnectionError maps HTTP/network errors", () => {
  const sanitized = sanitizeConnectionError(
    new Error("Request failed X-Api-Key=supersecret123 Authorization=Bearer abc")
  );
  assert.equal(sanitized.includes("supersecret123"), false);
  assert.equal(sanitized.includes("Bearer abc"), false);

  assert.equal(
    classifyWsusConnectionError(new WsusApiError("Unauthorized", 401)).status,
    "auth_failed"
  );
  assert.equal(
    classifyWsusConnectionError(new WsusApiError("Bad Gateway", 502)).status,
    "server_unavailable"
  );
  const abortErr = new Error("Aborted");
  abortErr.name = "AbortError";
  assert.equal(classifyWsusConnectionError(abortErr).status, "timeout");
});
