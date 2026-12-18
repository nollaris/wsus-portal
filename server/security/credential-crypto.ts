import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const AES_ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;

const BLOCKED_HOSTNAMES = new Set([
  "0.0.0.0",
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.goog",
  "100.100.100.200",
]);

function resolveEncryptionKeyBytes(rawKey?: string): Buffer {
  const secret = (rawKey ?? process.env.WSUS_CREDENTIAL_ENCRYPTION_KEY ?? "").trim();
  if (!secret) {
    throw new Error(
      "WSUS_CREDENTIAL_ENCRYPTION_KEY is not configured. Set a 64-char hex or 32+ char key in environment."
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(secret)) {
    return Buffer.from(secret, "hex");
  }

  // Try base64-encoded 32-byte key
  if (/^[A-Za-z0-9+/=]{43,44}$/.test(secret)) {
    const decoded = Buffer.from(secret, "base64");
    if (decoded.length === 32) {
      return decoded;
    }
  }

  if (secret.length < 32) {
    throw new Error(
      "WSUS_CREDENTIAL_ENCRYPTION_KEY must be at least 32 characters (or 64 hex characters)."
    );
  }

  return createHash("sha256").update(secret).digest();
}

export function isEncryptionKeyConfigured(): boolean {
  try {
    resolveEncryptionKeyBytes();
    return true;
  } catch {
    return false;
  }
}

export function encryptApiKey(
  plainKey: string,
  keyVersion = 1,
  overrideMasterKey?: string
): string {
  const trimmed = plainKey.trim();
  if (!trimmed) {
    throw new Error("API key cannot be empty.");
  }

  const key = resolveEncryptionKeyBytes(overrideMasterKey);
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const encrypted = Buffer.concat([
    cipher.update(trimmed, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `v${keyVersion}:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptApiKey(
  encryptedPayload: string,
  overrideMasterKey?: string
): string {
  const parts = encryptedPayload.trim().split(":");
  if (parts.length !== 4 || !parts[0].startsWith("v")) {
    throw new Error("Invalid encrypted credential payload format.");
  }

  const [, ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(cipherB64, "base64");

  if (iv.length !== IV_LENGTH_BYTES || tag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error("Corrupted encrypted credential parameters.");
  }

  const key = resolveEncryptionKeyBytes(overrideMasterKey);
  const decipher = createDecipheriv(AES_ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function validateWsusApiUrl(
  rawUrl: string
): { valid: true; normalizedUrl: string } | { valid: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: "API Base URL is required." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Enter a valid HTTP or HTTPS URL." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      valid: false,
      reason: "Only http:// and https:// protocols are permitted.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      reason: "Embedded URL credentials are not allowed.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.startsWith("169.254.")) {
    return {
      valid: false,
      reason: "Target host is blocked by SSRF security policy.",
    };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  const normalizedUrl = `${parsed.protocol}//${parsed.host}${normalizedPath}`;
  return { valid: true, normalizedUrl };
}

export function sanitizeConnectionError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  return raw
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/(authorization\s*[:=]\s*)[^\s,;]+/gi, "$1[REDACTED]")
    .slice(0, 300);
}
