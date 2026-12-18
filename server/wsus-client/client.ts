import { z } from "zod";
import {
  pagedResponseSchema,
  wsusClassificationSchema,
  wsusComputerDetailSchema,
  wsusComputerGroupSchema,
  wsusComputerSummarySchema,
  wsusHealthResponseSchema,
  wsusProductCategorySchema,
  wsusServerConfigSchema,
  wsusServerStatusSchema,
  wsusSyncHistoryItemSchema,
  wsusUpdateApprovalSchema,
  wsusUpdateDetailSchema,
  wsusUpdateInstallStatusSchema,
  wsusUpdateSummarySchema,
  type WsusClassification,
  type WsusComputerDetail,
  type WsusComputerGroup,
  type WsusComputerSummary,
  type WsusHealthResponse,
  type WsusProductCategoryDto,
  type WsusServerConfig,
  type WsusServerStatus,
  type WsusSyncHistoryItem,
  type WsusUpdateApproval,
  type WsusUpdateDetail,
  type WsusUpdateInstallStatus,
  type WsusUpdateSummary,
} from "./types";

export interface WsusClientConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface WsusUpdateQuery {
  approvalState?: string;
  isDeclined?: boolean;
  isSuperseded?: boolean;
  fromDateUtc?: string;
  toDateUtc?: string;
  pageSize?: number;
  sortBy?: string;
  sortDir?: "asc" | "desc";
}

export class WsusApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly url?: string
  ) {
    super(message);
    this.name = "WsusApiError";
  }
}

const DEFAULT_TIMEOUT_MS = Number(process.env.WSUS_API_TIMEOUT_MS ?? "20000") || 20_000;
const DEFAULT_MAX_RETRIES = 3;

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildWsusApiBaseUrl(server: {
  apiBaseUrl?: string | null;
  hostname: string;
  ipAddress: string;
  port: number;
  useSsl: boolean;
}): string {
  if (server.apiBaseUrl && server.apiBaseUrl.trim().length > 0) {
    return server.apiBaseUrl.trim().replace(/\/+$/, "");
  }
  const host = server.ipAddress || server.hostname;
  const scheme = server.useSsl ? "https" : "http";
  return `${scheme}://${host}:${server.port}/wsusapi`;
}

export class WsusApiClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(config: WsusClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
  }

  private async getJson<T>(
    path: string,
    schema: z.ZodType<T>,
    query?: Record<string, string | number | boolean | undefined>
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url.toString(), {
          method: "GET",
          headers: {
            Accept: "application/json",
            "X-Api-Key": this.apiKey,
          },
          signal: controller.signal,
          cache: "no-store",
        });

        clearTimeout(timer);

        if (!response.ok) {
          const text = await response.text().catch(() => "");
          const err = new WsusApiError(
            `WSUS API ${response.status} on ${path}: ${text.slice(0, 240)}`,
            response.status,
            url.toString()
          );
          if (isRetryableStatus(response.status) && attempt < this.maxRetries) {
            lastError = err;
            const backoff = 400 * 2 ** attempt + Math.floor(Math.random() * 250);
            await sleep(backoff);
            continue;
          }
          throw err;
        }

        const raw: unknown = await response.json();
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          throw new WsusApiError(
            `WSUS API schema mismatch on ${path}: ${parsed.error.message}`,
            response.status,
            url.toString()
          );
        }
        return parsed.data;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof WsusApiError && err.statusCode && !isRetryableStatus(err.statusCode)) {
          throw err;
        }
        lastError = err;
        if (attempt < this.maxRetries) {
          const backoff = 400 * 2 ** attempt + Math.floor(Math.random() * 250);
          await sleep(backoff);
          continue;
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new WsusApiError(`WSUS API request failed for ${path}`);
  }

  private async fetchAllPages<T>(
    path: string,
    itemSchema: z.ZodType<T>,
    query: Record<string, string | number | boolean | undefined> = {},
    pageSize = 200,
    maxPages = 200
  ): Promise<T[]> {
    const pagedSchema = pagedResponseSchema(itemSchema);
    const results: T[] = [];
    let page = 1;

    while (page <= maxPages) {
      const resp = await this.getJson(path, pagedSchema, {
        ...query,
        Page: page,
        PageSize: pageSize,
      });
      const items = resp.items ?? [];
      results.push(...items);

      if (page >= resp.totalPages || items.length === 0) {
        break;
      }
      page++;
    }

    return results;
  }

  async getHealth(): Promise<WsusHealthResponse> {
    return this.getJson("/api/v1/health", wsusHealthResponseSchema);
  }

  async getServerStatus(): Promise<WsusServerStatus> {
    return this.getJson("/api/v1/server/status", wsusServerStatusSchema);
  }

  async getServerConfiguration(): Promise<WsusServerConfig> {
    return this.getJson("/api/v1/server/configuration", wsusServerConfigSchema);
  }

  async getClassifications(): Promise<WsusClassification[]> {
    return this.getJson("/api/v1/classifications", z.array(wsusClassificationSchema));
  }

  async getProducts(): Promise<WsusProductCategoryDto[]> {
    return this.getJson("/api/v1/products", z.array(wsusProductCategorySchema));
  }

  async getGroups(): Promise<WsusComputerGroup[]> {
    return this.getJson("/api/v1/groups", z.array(wsusComputerGroupSchema));
  }

  async getComputers(pageSize = 200): Promise<WsusComputerSummary[]> {
    return this.fetchAllPages("/api/v1/computers", wsusComputerSummarySchema, {}, pageSize);
  }

  async getComputerDetail(computerId: string): Promise<WsusComputerDetail> {
    return this.getJson(`/api/v1/computers/${encodeURIComponent(computerId)}`, wsusComputerDetailSchema);
  }

  async getUpdates(query: WsusUpdateQuery = {}): Promise<WsusUpdateSummary[]> {
    const pageSize = Math.min(query.pageSize ?? 200, 200);
    return this.fetchAllPages(
      "/api/v1/updates",
      wsusUpdateSummarySchema,
      {
        ApprovalState: query.approvalState,
        IsDeclined: query.isDeclined,
        IsSuperseded: query.isSuperseded,
        FromDateUtc: query.fromDateUtc,
        ToDateUtc: query.toDateUtc,
        SortBy: query.sortBy,
        SortDir: query.sortDir,
      },
      pageSize
    );
  }

  async getUpdateDetail(updateId: string): Promise<WsusUpdateDetail> {
    return this.getJson(`/api/v1/updates/${encodeURIComponent(updateId)}`, wsusUpdateDetailSchema);
  }

  async getUpdateApprovals(updateId: string): Promise<WsusUpdateApproval[]> {
    // Live WSUS bridge returns either a single object or an array depending on approval count.
    const schema = z.union([
      z.array(wsusUpdateApprovalSchema),
      wsusUpdateApprovalSchema,
      z.null(),
    ]);
    const res = await this.getJson(`/api/v1/updates/${encodeURIComponent(updateId)}/approvals`, schema);
    if (!res) return [];
    return Array.isArray(res) ? res : [res];
  }

  async getUpdateInstallationStatus(updateId: string, pageSize = 200): Promise<WsusUpdateInstallStatus[]> {
    return this.fetchAllPages(
      `/api/v1/updates/${encodeURIComponent(updateId)}/installation-status`,
      wsusUpdateInstallStatusSchema,
      {},
      pageSize
    );
  }

  async getSyncHistory(fromUtc?: string, maxPages = 5): Promise<WsusSyncHistoryItem[]> {
    return this.fetchAllPages(
      "/api/v1/reports/sync-history",
      wsusSyncHistoryItemSchema,
      { FromUtc: fromUtc, SortDir: "desc" },
      100,
      maxPages
    );
  }
}
