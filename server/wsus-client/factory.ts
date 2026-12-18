import {
  decryptApiKey,
  sanitizeConnectionError,
  validateWsusApiUrl,
} from "@/server/security/credential-crypto";
import {
  buildWsusApiBaseUrl,
  WsusApiClient,
  WsusApiError,
} from "@/server/wsus-client/client";
import type { ConnectionStatus } from "@/types/wsus";

export interface WsusServerConnectionConfig {
  id: string;
  name: string;
  hostname: string;
  ipAddress: string;
  port: number;
  useSsl: boolean;
  apiBaseUrl: string | null;
  apiKeyEncrypted: string | null;
  apiKeyEnvRef: string | null;
  monitoringEnabled: boolean;
}

export function resolveServerCredentials(server: WsusServerConnectionConfig): {
  baseUrl: string;
  apiKey: string;
  source: "database_encrypted" | "env_fallback";
} {
  const rawBaseUrl = buildWsusApiBaseUrl(server);
  const urlCheck = validateWsusApiUrl(rawBaseUrl);
  if (!urlCheck.valid) {
    throw new Error(`Invalid WSUS API URL for ${server.name}: ${urlCheck.reason}`);
  }

  if (server.apiKeyEncrypted) {
    const decrypted = decryptApiKey(server.apiKeyEncrypted);
    return {
      baseUrl: urlCheck.normalizedUrl,
      apiKey: decrypted,
      source: "database_encrypted",
    };
  }

  // Legacy transition fallback when apiKeyEncrypted has not yet been migrated
  if (server.apiKeyEnvRef) {
    const envVal = process.env[server.apiKeyEnvRef]?.trim();
    if (envVal) {
      return {
        baseUrl: urlCheck.normalizedUrl,
        apiKey: envVal,
        source: "env_fallback",
      };
    }
  }

  throw new Error(`API key is not configured for ${server.name}.`);
}

export function createWsusClientForServer(
  server: WsusServerConnectionConfig,
  options?: { timeoutMs?: number; maxRetries?: number }
): { client: WsusApiClient; baseUrl: string } {
  const { baseUrl, apiKey } = resolveServerCredentials(server);
  const client = new WsusApiClient({
    baseUrl,
    apiKey,
    timeoutMs: options?.timeoutMs,
    maxRetries: options?.maxRetries,
  });
  return { client, baseUrl };
}

export function classifyWsusConnectionError(err: unknown): {
  status: ConnectionStatus;
  message: string;
} {
  const message = sanitizeConnectionError(err);
  const lower = message.toLowerCase();

  if (err instanceof WsusApiError) {
    if (err.statusCode === 401 || err.statusCode === 403) {
      return { status: "auth_failed", message: "Authentication failed (invalid X-Api-Key)." };
    }
    if (err.statusCode === 408 || err.statusCode === 504) {
      return { status: "timeout", message: "Connection timed out waiting for WSUS API." };
    }
    if (err.statusCode === 502 || err.statusCode === 503) {
      return { status: "server_unavailable", message };
    }
    if (lower.includes("schema mismatch")) {
      return { status: "invalid_response", message };
    }
  }

  if (
    (err instanceof Error && err.name === "AbortError") ||
    lower.includes("aborted") ||
    lower.includes("timeout") ||
    lower.includes("timed out")
  ) {
    return { status: "timeout", message: "Connection timed out reaching WSUS API endpoint." };
  }

  if (
    lower.includes("econnrefused") ||
    lower.includes("ehostunreach") ||
    lower.includes("enotfound") ||
    lower.includes("enetunreach") ||
    lower.includes("fetch failed")
  ) {
    return { status: "server_unavailable", message };
  }

  if (lower.includes("json") || lower.includes("unexpected token") || lower.includes("schema")) {
    return { status: "invalid_response", message };
  }

  if (lower.includes("api key") || lower.includes("wsus_credential_encryption_key")) {
    return { status: "auth_failed", message };
  }

  return { status: "unknown_error", message };
}
