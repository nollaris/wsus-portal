import type {
  ApprovalStatus,
  ComputerGroupRecord,
  ComputerRecord,
  ComputerUpdateStatusRecord,
  SynchronizationHistoryRecord,
  UpdateRecord,
  WsusServerRecord,
} from "@/types/wsus";

/**
 * Future WSUS Integration Architecture
 * ------------------------------------
 * Keeps external WSUS data collection decoupled from the Next.js UI & business logic.
 * Production deployments can swap MockWsusRepository / PrismaWsusRepository ingestion
 * with one of the external collector connectors below:
 *   1. Microsoft.UpdateServices.Administration (.NET WSUS Administration API)
 *   2. PowerShell UpdateServices Module (Get-WsusServer / Get-WsusComputer / Get-WsusUpdate)
 *   3. Dedicated .NET 8/9 Collector Microservice exposing REST/gRPC over TLS
 */

export type WsusConnectorProtocol =
  | "wsus-administration-api"
  | "powershell-module"
  | "dotnet-collector-rest";

export interface WsusConnectorConfig {
  protocol: WsusConnectorProtocol;
  endpointUrl?: string;
  useWinRm?: boolean;
  useSsl: boolean;
  timeoutMs: number;
}

export interface WsusConnectorCapabilities {
  supportsMultiServer: boolean;
  supportsRemoteApproval: boolean;
  supportsSyncTrigger: boolean;
  supportsIncrementalDelta: boolean;
}

export interface WsusSyncPayload {
  server: Pick<
    WsusServerRecord,
    "name" | "hostname" | "ipAddress" | "port" | "useSsl" | "serverVersion"
  >;
  groups: Omit<ComputerGroupRecord, "id" | "createdAt">[];
  computers: Omit<ComputerRecord, "id" | "createdAt" | "updatedAt">[];
  updates: Omit<UpdateRecord, "id" | "createdAt" | "updatedAt">[];
  computerUpdateStatuses: Omit<ComputerUpdateStatusRecord, "id" | "updatedAt">[];
  syncHistories: Omit<SynchronizationHistoryRecord, "id">[];
  collectedAt: string;
}

export interface WsusExternalProvider {
  readonly protocol: WsusConnectorProtocol;
  readonly capabilities: WsusConnectorCapabilities;
  verifyConnectivity(server: WsusServerRecord): Promise<{
    reachable: boolean;
    latencyMs: number;
    version: string;
    error?: string;
  }>;
  fetchServerSnapshot(server: WsusServerRecord): Promise<WsusSyncPayload>;
  triggerSynchronization(server: WsusServerRecord): Promise<{ started: boolean; jobId: string }>;
  setUpdateApproval(
    server: WsusServerRecord,
    externalUpdateId: string,
    status: ApprovalStatus
  ): Promise<{ applied: boolean }>;
}

/**
 * Adapter blueprint for a dedicated .NET Backend Service or PowerShell Collector API.
 * In production, configure WSUS_COLLECTOR_URL and implement HTTP fetch calls here,
 * persisting ingested WsusSyncPayload snapshots into PostgreSQL via PrismaWsusRepository.
 */
export class DotNetWsusConnectorAdapter implements WsusExternalProvider {
  readonly protocol = "dotnet-collector-rest" as const;
  readonly capabilities: WsusConnectorCapabilities = {
    supportsMultiServer: true,
    supportsRemoteApproval: true,
    supportsSyncTrigger: true,
    supportsIncrementalDelta: true,
  };

  constructor(private readonly config: WsusConnectorConfig) {}

  async verifyConnectivity(server: WsusServerRecord): Promise<{
    reachable: boolean;
    latencyMs: number;
    version: string;
    error?: string;
  }> {
    throw new Error(
      `DotNetWsusConnectorAdapter is not enabled in demo mode (target: ${server.hostname}, collector: ${this.config.endpointUrl ?? "unconfigured"}).`
    );
  }

  async fetchServerSnapshot(server: WsusServerRecord): Promise<WsusSyncPayload> {
    throw new Error(
      `Snapshot ingestion requires an active WSUS Collector service for ${server.name}.`
    );
  }

  async triggerSynchronization(
    server: WsusServerRecord
  ): Promise<{ started: boolean; jobId: string }> {
    throw new Error(
      `Remote WSUS sync requires an active WSUS Collector service for ${server.name}.`
    );
  }

  async setUpdateApproval(
    server: WsusServerRecord,
    externalUpdateId: string,
    status: ApprovalStatus
  ): Promise<{ applied: boolean }> {
    throw new Error(
      `Remote update approval (${externalUpdateId} -> ${status}) requires an active WSUS Collector service for ${server.name}.`
    );
  }
}
