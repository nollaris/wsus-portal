import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import { generateDemoDataset } from "@/server/data-sources/mock/dataset";
import {
  encryptApiKey,
  validateWsusApiUrl,
} from "@/server/security/credential-crypto";
import {
  computeCanonicalUpdateIdentity,
  computeComputerStatusHash,
  computeServerUpdateContentHash,
  computeUpdateMetadataHash,
  normalizeKbNumber,
} from "@/server/services/canonical-identity";
import { buildWsusApiBaseUrl } from "@/server/wsus-client/client";
import {
  classifyWsusConnectionError,
  createWsusClientForServer,
} from "@/server/wsus-client/factory";
import { syncSingleServer } from "@/worker/server-sync-engine";
import {
  nextVersionNumber,
  recordServerUpdateSnapshotIfChanged,
} from "@/worker/snapshot-manager";
import type {
  ActivityEventType,
  ActivityLogRecord,
  ActivityStatus,
  ApprovalStatus,
  ClientStatus,
  ComputerGroupRecord,
  ComputerRecord,
  ComputerUpdateStatusRecord,
  ConnectionStatus,
  CreateWsusServerInput,
  InstallationStatus,
  MonitoringSnapshotRecord,
  MsrcSeverity,
  ServerSyncState,
  SynchronizationHistoryRecord,
  SyncStatus,
  SystemSettingRecord,
  UpdateClassificationRecord,
  UpdateRecord,
  UpdateWsusServerInput,
  WsusDataset,
  WsusServerRecord,
} from "@/types/wsus";
import type {
  CreateActivityLogInput,
  TestConnectionResult,
  TriggerSyncResult,
  WsusRepository,
} from "@/server/repositories/wsus-repository";

function toIso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

function mapServer(row: {
  id: string;
  name: string;
  hostname: string;
  ipAddress: string;
  port: number;
  useSsl: boolean;
  wsusServerGuid: string | null;
  apiBaseUrl: string | null;
  apiKeyEnvRef: string | null;
  apiKeyEncrypted: string | null;
  apiKeyVersion: number;
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  connectionStatus: string;
  lastConnectedAt: Date | null;
  lastSyncAt: Date | null;
  lastFullCatalogSyncAt: Date | null;
  lastSyncStatus: string;
  lastError: string | null;
  nextScheduledSyncAt: Date | null;
  syncIntervalHours: number;
  syncIntervalMinutes: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): WsusServerRecord {
  return {
    id: row.id,
    name: row.name,
    hostname: row.hostname,
    ipAddress: row.ipAddress,
    port: row.port,
    useSsl: row.useSsl,
    wsusServerGuid: row.wsusServerGuid,
    apiBaseUrl: row.apiBaseUrl,
    apiKeyEnvRef: row.apiKeyEnvRef,
    apiKeyConfigured: Boolean(row.apiKeyEncrypted),
    apiKeyVersion: row.apiKeyVersion,
    serverVersion: row.serverVersion,
    description: row.description,
    location: row.location,
    monitoringEnabled: row.monitoringEnabled,
    connectionStatus: row.connectionStatus as ConnectionStatus,
    lastConnectedAt: toIso(row.lastConnectedAt),
    lastSyncAt: toIso(row.lastSyncAt),
    lastFullCatalogSyncAt: toIso(row.lastFullCatalogSyncAt),
    lastSyncStatus: row.lastSyncStatus as ServerSyncState,
    lastError: row.lastError,
    nextScheduledSyncAt: toIso(row.nextScheduledSyncAt),
    syncIntervalHours: row.syncIntervalHours,
    syncIntervalMinutes: row.syncIntervalMinutes,
    deletedAt: toIso(row.deletedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapComputer(
  row: {
    id: string;
    serverId: string;
    groupId: string | null;
    computerName: string;
    fqdn: string;
    ipAddress: string;
    operatingSystem: string;
    osVersion: string;
    osBuild: string;
    architecture: string;
    lastStatusReportAt: Date | null;
    lastSyncAt: Date | null;
    lastContactAt: Date | null;
    clientStatus: string;
    rebootRequired: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  fallbackGroupByServer?: Map<string, string>
): ComputerRecord {
  return {
    id: row.id,
    serverId: row.serverId,
    groupId: row.groupId ?? fallbackGroupByServer?.get(row.serverId) ?? "",
    computerName: row.computerName,
    fqdn: row.fqdn,
    ipAddress: row.ipAddress,
    operatingSystem: row.operatingSystem,
    osVersion: row.osVersion,
    osBuild: row.osBuild,
    architecture: row.architecture,
    lastStatusReportAt: toIso(row.lastStatusReportAt),
    lastSyncAt: toIso(row.lastSyncAt),
    lastContactAt: toIso(row.lastContactAt),
    clientStatus: row.clientStatus as ClientStatus,
    rebootRequired: row.rebootRequired,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function deriveDisplayKbKey(update: {
  id: string;
  primaryKbNumber: string | null;
  updateGuid: string | null;
}): string {
  if (update.primaryKbNumber) return update.primaryKbNumber;
  if (update.updateGuid) return `NO-KB-${update.updateGuid.slice(0, 8).toUpperCase()}`;
  return `UPD-${update.id.slice(0, 8).toUpperCase()}`;
}

function mapServerUpdate(row: {
  id: string;
  serverId: string;
  localPatchId: string;
  approvalStatus: string;
  isSuperseded: boolean;
  firstSeenAt: Date;
  updatedAt: Date;
  update: {
    id: string;
    revisionNumber: number;
    classificationId: string;
    primaryKbNumber: string | null;
    updateGuid: string | null;
    title: string;
    product: string;
    architecture: string;
    msrcSeverity: string;
    releaseDate: Date;
    description: string;
  };
}): UpdateRecord {
  return {
    id: row.id,
    canonicalUpdateId: row.update.id,
    revisionNumber: row.update.revisionNumber,
    serverId: row.serverId,
    classificationId: row.update.classificationId,
    externalUpdateId: row.localPatchId,
    kbNumber: deriveDisplayKbKey(row.update),
    title: row.update.title,
    product: row.update.product,
    architecture: row.update.architecture,
    msrcSeverity: row.update.msrcSeverity as MsrcSeverity,
    releaseDate: row.update.releaseDate.toISOString(),
    approvalStatus: row.approvalStatus as ApprovalStatus,
    isSuperseded: row.isSuperseded,
    description: row.update.description,
    createdAt: row.firstSeenAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapStatus(row: {
  id: string;
  serverId: string;
  computerId: string;
  serverUpdateId: string;
  installationStatus: string;
  installedAt: Date | null;
  lastAttemptAt: Date | null;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: Date;
}): ComputerUpdateStatusRecord {
  return {
    id: row.id,
    serverId: row.serverId,
    computerId: row.computerId,
    updateId: row.serverUpdateId,
    installationStatus: row.installationStatus as InstallationStatus,
    installedAt: toIso(row.installedAt),
    lastAttemptAt: toIso(row.lastAttemptAt),
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapSync(row: {
  id: string;
  serverId: string;
  startedAt: Date;
  completedAt: Date | null;
  durationSeconds: number;
  status: string;
  triggerType: string;
  updatesReceived: number;
  newUpdates: number;
  revisedUpdates: number;
  expiredUpdates: number;
  errorCode: string | null;
  errorMessage: string | null;
}): SynchronizationHistoryRecord {
  return {
    id: row.id,
    serverId: row.serverId,
    startedAt: row.startedAt.toISOString(),
    completedAt: toIso(row.completedAt),
    durationSeconds: row.durationSeconds,
    status: row.status as SyncStatus,
    triggerType: row.triggerType === "manual" ? "manual" : "scheduled",
    updatesReceived: row.updatesReceived,
    newUpdates: row.newUpdates,
    revisedUpdates: row.revisedUpdates,
    expiredUpdates: row.expiredUpdates,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
  };
}

function mapActivity(row: {
  id: string;
  timestamp: Date;
  eventType: string;
  serverId: string | null;
  computerId: string | null;
  description: string;
  status: string;
  details: string | null;
}): ActivityLogRecord {
  return {
    id: row.id,
    timestamp: row.timestamp.toISOString(),
    eventType: row.eventType as ActivityEventType,
    serverId: row.serverId,
    computerId: row.computerId,
    description: row.description,
    status: row.status as ActivityStatus,
    details: row.details,
  };
}

export class PrismaWsusRepository implements WsusRepository {
  readonly kind = "prisma" as const;

  async getFullDataset(serverId?: string): Promise<WsusDataset> {
    const serverFilter = serverId && serverId !== "all" ? { serverId } : undefined;

    const [
      servers,
      computerGroups,
      computerGroupMemberships,
      computers,
      classifications,
      serverUpdates,
      computerUpdateStatuses,
      syncHistories,
      monitoringSnapshots,
      activityLogs,
      systemSettings,
    ] = await Promise.all([
      prisma.wsusServer.findMany({
        where:
          serverId && serverId !== "all"
            ? { id: serverId, deletedAt: null }
            : { deletedAt: null },
        orderBy: { name: "asc" },
      }),
      prisma.computerGroup.findMany({
        where: serverFilter,
        orderBy: { name: "asc" },
        select: {
          id: true,
          serverId: true,
          name: true,
          description: true,
          createdAt: true,
        },
      }),
      prisma.computerGroupMembership.findMany({
        where: serverFilter ? { computer: serverFilter } : undefined,
        select: {
          computerId: true,
          groupId: true,
        },
      }),
      prisma.computer.findMany({
        where: { ...serverFilter, isMissingFromSource: false },
        orderBy: { computerName: "asc" },
        select: {
          id: true,
          serverId: true,
          groupId: true,
          computerName: true,
          fqdn: true,
          ipAddress: true,
          operatingSystem: true,
          osVersion: true,
          osBuild: true,
          architecture: true,
          lastStatusReportAt: true,
          lastSyncAt: true,
          lastContactAt: true,
          clientStatus: true,
          rebootRequired: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.updateClassification.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
        },
      }),
      prisma.serverUpdate.findMany({
        where: {
          ...serverFilter,
          isMissingFromSource: false,
        },
        select: {
          id: true,
          serverId: true,
          localPatchId: true,
          approvalStatus: true,
          isSuperseded: true,
          firstSeenAt: true,
          updatedAt: true,
          update: {
            select: {
              id: true,
              revisionNumber: true,
              classificationId: true,
              primaryKbNumber: true,
              updateGuid: true,
              title: true,
              product: true,
              architecture: true,
              msrcSeverity: true,
              releaseDate: true,
              description: true,
            },
          },
        },
        orderBy: { update: { releaseDate: "desc" } },
      }),
      prisma.computerUpdateStatus.findMany({
        where: serverFilter,
        select: {
          id: true,
          serverId: true,
          computerId: true,
          serverUpdateId: true,
          installationStatus: true,
          installedAt: true,
          lastAttemptAt: true,
          errorCode: true,
          errorMessage: true,
          updatedAt: true,
        },
      }),
      prisma.synchronizationHistory.findMany({
        where: serverFilter,
        orderBy: { startedAt: "desc" },
        take: 300,
      }),
      prisma.monitoringSnapshot.findMany({
        where: serverFilter,
        orderBy: { snapshotDate: "asc" },
      }),
      prisma.activityLog.findMany({
        where:
          serverId && serverId !== "all"
            ? { OR: [{ serverId }, { serverId: null }] }
            : undefined,
        orderBy: { timestamp: "desc" },
        take: 250,
      }),
      prisma.systemSetting.findMany({
        orderBy: { key: "asc" },
      }),
    ]);

    const fallbackGroupByServer = new Map<string, string>();
    for (const g of computerGroups) {
      if (!fallbackGroupByServer.has(g.serverId) || g.name === "All Computers") {
        fallbackGroupByServer.set(g.serverId, g.id);
      }
    }

    return {
      servers: servers.map(mapServer),
      computerGroups: computerGroups.map((g) => ({
        ...g,
        createdAt: g.createdAt.toISOString(),
      })),
      computerGroupMemberships,
      computers: computers.map((c) => mapComputer(c, fallbackGroupByServer)),
      classifications,
      updates: serverUpdates.map(mapServerUpdate),
      computerUpdateStatuses: computerUpdateStatuses.map(mapStatus),
      syncHistories: syncHistories.map(mapSync),
      monitoringSnapshots: monitoringSnapshots.map((ms) => ({
        ...ms,
        snapshotDate: ms.snapshotDate.toISOString(),
      })),
      activityLogs: activityLogs.map(mapActivity),
      systemSettings: systemSettings.map((s) => ({
        ...s,
        updatedAt: s.updatedAt.toISOString(),
      })),
    };
  }

  async getServers(): Promise<WsusServerRecord[]> {
    const rows = await prisma.wsusServer.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
    });
    return rows.map(mapServer);
  }

  async getServerById(id: string): Promise<WsusServerRecord | null> {
    const row = await prisma.wsusServer.findFirst({
      where: { id, deletedAt: null },
    });
    return row ? mapServer(row) : null;
  }

  async createServer(input: CreateWsusServerInput): Promise<WsusServerRecord> {
    const now = new Date();
    const intervalMinutes = input.syncIntervalMinutes ?? 5;
    const nextSync = new Date(now.getTime() + intervalMinutes * 60_000);
    const rawBaseUrl = buildWsusApiBaseUrl({
      apiBaseUrl: input.apiBaseUrl,
      hostname: input.hostname.trim(),
      ipAddress: input.ipAddress.trim(),
      port: input.port,
      useSsl: input.useSsl,
    });
    const urlCheck = validateWsusApiUrl(rawBaseUrl);
    if (!urlCheck.valid) {
      throw new Error(urlCheck.reason);
    }

    const normalizedName = input.name.trim();
    const duplicate = await prisma.wsusServer.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { name: { equals: normalizedName, mode: "insensitive" } },
          { apiBaseUrl: { equals: urlCheck.normalizedUrl, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true },
    });
    if (duplicate) {
      throw new Error(
        `A WSUS server with the same name or API Base URL already exists (${duplicate.name}).`
      );
    }

    const trimmedKey = input.apiKey?.trim();
    const apiKeyEncrypted = trimmedKey ? encryptApiKey(trimmedKey, 1) : null;

    const created = await prisma.wsusServer.create({
      data: {
        name: normalizedName,
        hostname: input.hostname.trim(),
        ipAddress: input.ipAddress.trim(),
        port: input.port,
        useSsl: input.useSsl,
        apiBaseUrl: urlCheck.normalizedUrl,
        apiKeyEnvRef: input.apiKeyEnvRef ?? null,
        apiKeyEncrypted,
        apiKeyVersion: 1,
        serverVersion: input.serverVersion.trim(),
        description: input.description.trim(),
        location: input.location.trim(),
        monitoringEnabled: input.monitoringEnabled,
        connectionStatus: input.monitoringEnabled ? "unknown" : "disabled",
        lastConnectedAt: null,
        lastSyncStatus: "never",
        nextScheduledSyncAt: nextSync,
        syncIntervalHours: input.syncIntervalHours,
        syncIntervalMinutes: intervalMinutes,
      },
    });

    await this.addActivityLog({
      eventType: "server_connected",
      serverId: created.id,
      description: `Created WSUS server ${created.name} (${urlCheck.normalizedUrl})`,
      status: "success",
      details: `Location: ${created.location}; Credentials: ${apiKeyEncrypted ? "encrypted" : "not_configured"}; Enabled: ${created.monitoringEnabled}`,
    });

    return mapServer(created);
  }

  async updateServer(id: string, input: UpdateWsusServerInput): Promise<WsusServerRecord | null> {
    const existing = await prisma.wsusServer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) return null;

    let nextApiBaseUrl = existing.apiBaseUrl;
    if (input.apiBaseUrl !== undefined || input.hostname || input.ipAddress || input.port || input.useSsl !== undefined) {
      const candidateUrl = buildWsusApiBaseUrl({
        apiBaseUrl: input.apiBaseUrl !== undefined ? input.apiBaseUrl : existing.apiBaseUrl,
        hostname: (input.hostname ?? existing.hostname).trim(),
        ipAddress: (input.ipAddress ?? existing.ipAddress).trim(),
        port: input.port ?? existing.port,
        useSsl: input.useSsl ?? existing.useSsl,
      });
      const check = validateWsusApiUrl(candidateUrl);
      if (!check.valid) {
        throw new Error(check.reason);
      }
      nextApiBaseUrl = check.normalizedUrl;
    }

    const nextName = input.name?.trim() ?? existing.name;
    const duplicate = await prisma.wsusServer.findFirst({
      where: {
        id: { not: id },
        deletedAt: null,
        OR: [
          { name: { equals: nextName, mode: "insensitive" } },
          ...(nextApiBaseUrl
            ? [{ apiBaseUrl: { equals: nextApiBaseUrl, mode: "insensitive" as const } }]
            : []),
        ],
      },
      select: { id: true, name: true },
    });
    if (duplicate) {
      throw new Error(
        `Another WSUS server already uses this name or API Base URL (${duplicate.name}).`
      );
    }

    const trimmedNewKey = input.apiKey?.trim();
    let apiKeyEncrypted = existing.apiKeyEncrypted;
    let apiKeyVersion = existing.apiKeyVersion;
    let credentialEvent: string | null = null;

    if (trimmedNewKey) {
      apiKeyVersion = existing.apiKeyVersion + 1;
      apiKeyEncrypted = encryptApiKey(trimmedNewKey, apiKeyVersion);
      credentialEvent = existing.apiKeyEncrypted
        ? `API key rotated (v${apiKeyVersion})`
        : "API key configured";
    } else if (input.clearApiKey === true) {
      apiKeyEncrypted = null;
      credentialEvent = "API key cleared";
    }

    const nextConnectionStatus =
      input.monitoringEnabled === false
        ? "disabled"
        : input.monitoringEnabled === true && existing.connectionStatus === "disabled"
          ? "unknown"
          : undefined;

    const updated = await prisma.wsusServer.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        hostname: input.hostname?.trim(),
        ipAddress: input.ipAddress?.trim(),
        port: input.port,
        useSsl: input.useSsl,
        apiBaseUrl: nextApiBaseUrl,
        apiKeyEnvRef: input.apiKeyEnvRef,
        apiKeyEncrypted,
        apiKeyVersion,
        serverVersion: input.serverVersion?.trim(),
        description: input.description?.trim(),
        location: input.location?.trim(),
        monitoringEnabled: input.monitoringEnabled,
        syncIntervalHours: input.syncIntervalHours,
        syncIntervalMinutes: input.syncIntervalMinutes,
        connectionStatus: nextConnectionStatus,
      },
    });

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.id,
      description: `Updated configuration for WSUS server ${updated.name}`,
      status: "info",
      details: [
        `Enabled=${updated.monitoringEnabled}`,
        `URL=${updated.apiBaseUrl ?? "default"}`,
        credentialEvent,
      ]
        .filter(Boolean)
        .join("; "),
    });

    return mapServer(updated);
  }

  async deleteServer(id: string): Promise<boolean> {
    const existing = await prisma.wsusServer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) return false;

    const archivedAt = new Date();
    // Soft-delete preserves all historical telemetry, computers, updates, and snapshots
    await prisma.wsusServer.update({
      where: { id },
      data: {
        deletedAt: archivedAt,
        monitoringEnabled: false,
        connectionStatus: "disabled",
        name: `${existing.name}__deleted_${existing.id.slice(0, 8)}`,
      },
    });

    await this.addActivityLog({
      eventType: "server_disconnected",
      serverId: existing.id,
      description: `Deactivated WSUS server ${existing.name} (historical data preserved)`,
      status: "warning",
      details: `Hostname: ${existing.hostname}`,
    });
    return true;
  }

  async testServerConnection(id: string): Promise<TestConnectionResult | null> {
    const existing = await prisma.wsusServer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) return null;

    const now = new Date();
    if (!existing.monitoringEnabled) {
      return {
        success: false,
        latencyMs: 0,
        serverVersion: existing.serverVersion,
        message: `Server ${existing.name} is disabled. Enable it before testing the connection.`,
        checkedAt: now.toISOString(),
        server: mapServer(existing),
      };
    }

    const started = Date.now();
    try {
      const { client, baseUrl } = createWsusClientForServer(existing, {
        timeoutMs: 8000,
        maxRetries: 1,
      });
      const health = await client.getHealth();
      const latencyMs = Math.max(1, Date.now() - started);
      const success = Boolean(health.bridge.connected);
      const nextStatus: ConnectionStatus = success ? "connected" : "degraded";
      const message =
        health.bridge.message ?? `Connected to ${baseUrl} in ${latencyMs}ms`;

      const updated = await prisma.wsusServer.update({
        where: { id },
        data: {
          connectionStatus: nextStatus,
          serverVersion: health.bridge.wsusServerVersion ?? existing.serverVersion,
          lastConnectedAt: success ? now : existing.lastConnectedAt,
          lastError: success ? null : message.slice(0, 300),
        },
      });

      await this.addActivityLog({
        eventType: success ? "server_connected" : "server_disconnected",
        serverId: updated.id,
        description: success
          ? `Connection test succeeded for ${updated.name} (${latencyMs}ms)`
          : `Connection test degraded on ${updated.name}`,
        status: success ? "success" : "warning",
        details: `${baseUrl}/api/v1/health — ${message}`,
      });

      return {
        success,
        latencyMs,
        serverVersion: updated.serverVersion,
        message,
        checkedAt: now.toISOString(),
        server: mapServer(updated),
      };
    } catch (error) {
      const latencyMs = Math.max(1, Date.now() - started);
      const classified = classifyWsusConnectionError(error);

      const updated = await prisma.wsusServer.update({
        where: { id },
        data: {
          connectionStatus: classified.status,
          lastError: classified.message,
        },
      });

      await this.addActivityLog({
        eventType: "server_disconnected",
        serverId: updated.id,
        description: `Connection test failed for ${updated.name} (${classified.status})`,
        status: "error",
        details: classified.message,
      });

      return {
        success: false,
        latencyMs,
        serverVersion: updated.serverVersion,
        message: classified.message,
        checkedAt: now.toISOString(),
        server: mapServer(updated),
      };
    }
  }

  async triggerServerSync(id: string): Promise<TriggerSyncResult | null> {
    const server = await prisma.wsusServer.findUnique({ where: { id } });
    if (!server) return null;

    const syncOutcome = await syncSingleServer(id, { mode: "manual" });
    const [latestServer, latestHistory] = await Promise.all([
      prisma.wsusServer.findUniqueOrThrow({ where: { id } }),
      prisma.synchronizationHistory.findFirst({
        where: { serverId: id },
        orderBy: { startedAt: "desc" },
      }),
    ]);

    const syncRecord: SynchronizationHistoryRecord = latestHistory
      ? mapSync(latestHistory)
      : {
          id: syncOutcome.syncRunId ?? randomUUID(),
          serverId: id,
          startedAt: new Date(Date.now() - syncOutcome.durationMs).toISOString(),
          completedAt: new Date().toISOString(),
          durationSeconds: Math.round(syncOutcome.durationMs / 1000),
          status:
            syncOutcome.status === "failed"
              ? "failed"
              : syncOutcome.status === "partial"
                ? "warning"
                : "succeeded",
          triggerType: "manual",
          updatesReceived: syncOutcome.updatesSynced,
          newUpdates: 0,
          revisedUpdates: syncOutcome.updatesSynced,
          expiredUpdates: 0,
          errorCode: null,
          errorMessage: syncOutcome.errorMessage ?? null,
        };

    return {
      syncRecord,
      server: mapServer(latestServer),
    };
  }

  async getComputerGroups(serverId?: string): Promise<ComputerGroupRecord[]> {
    const rows = await prisma.computerGroup.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { name: "asc" },
      select: {
        id: true,
        serverId: true,
        name: true,
        description: true,
        createdAt: true,
      },
    });
    return rows.map((g) => ({ ...g, createdAt: g.createdAt.toISOString() }));
  }

  async getComputers(serverId?: string): Promise<ComputerRecord[]> {
    const rows = await prisma.computer.findMany({
      where: {
        ...(serverId && serverId !== "all" ? { serverId } : {}),
        isMissingFromSource: false,
      },
      orderBy: { computerName: "asc" },
    });
    return rows.map((c) => mapComputer(c));
  }

  async getComputerById(id: string): Promise<ComputerRecord | null> {
    const row = await prisma.computer.findUnique({ where: { id } });
    return row ? mapComputer(row) : null;
  }

  async getComputerUpdateStatuses(filters?: {
    serverId?: string;
    computerId?: string;
    updateId?: string;
  }): Promise<ComputerUpdateStatusRecord[]> {
    const rows = await prisma.computerUpdateStatus.findMany({
      where: {
        serverId:
          filters?.serverId && filters.serverId !== "all"
            ? filters.serverId
            : undefined,
        computerId: filters?.computerId,
        serverUpdateId: filters?.updateId,
      },
    });
    return rows.map(mapStatus);
  }

  async getClassifications(): Promise<UpdateClassificationRecord[]> {
    return prisma.updateClassification.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
      },
    });
  }

  async getUpdates(serverId?: string): Promise<UpdateRecord[]> {
    const rows = await prisma.serverUpdate.findMany({
      where: {
        ...(serverId && serverId !== "all" ? { serverId } : {}),
        isMissingFromSource: false,
      },
      include: {
        update: {
          select: {
            id: true,
            revisionNumber: true,
            classificationId: true,
            primaryKbNumber: true,
            updateGuid: true,
            title: true,
            product: true,
            architecture: true,
            msrcSeverity: true,
            releaseDate: true,
            description: true,
          },
        },
      },
      orderBy: { update: { releaseDate: "desc" } },
    });
    return rows.map(mapServerUpdate);
  }

  async getUpdateById(id: string): Promise<UpdateRecord | null> {
    const row = await prisma.serverUpdate.findUnique({
      where: { id },
      include: {
        update: {
          select: {
            id: true,
            revisionNumber: true,
            classificationId: true,
            primaryKbNumber: true,
            updateGuid: true,
            title: true,
            product: true,
            architecture: true,
            msrcSeverity: true,
            releaseDate: true,
            description: true,
          },
        },
      },
    });
    return row ? mapServerUpdate(row) : null;
  }

  async updateApprovalStatus(
    id: string,
    approvalStatus: ApprovalStatus
  ): Promise<UpdateRecord | null> {
    const existing = await prisma.serverUpdate.findUnique({
      where: { id },
      include: { update: true },
    });
    if (!existing) return null;

    const isApproved = approvalStatus === "approved";
    const isDeclined = approvalStatus === "declined";
    const newContentHash = computeServerUpdateContentHash({
      approvalStatus,
      isDeclined,
      isSuperseded: existing.isSuperseded,
      hasStaleApprovals: existing.hasStaleApprovals,
      installedCount: existing.installedCount,
      neededCount: existing.neededCount,
      failedCount: existing.failedCount,
      pendingRebootCount: existing.pendingRebootCount,
      notApplicableCount: existing.notApplicableCount,
      unknownCount: existing.unknownCount,
    });
    const nextVer = nextVersionNumber(
      existing.version,
      existing.contentHash,
      newContentHash
    );

    const updated = await prisma.serverUpdate.update({
      where: { id },
      data: {
        approvalStatus,
        isApproved,
        isDeclined,
        contentHash: newContentHash,
        version: nextVer,
      },
      include: {
        update: {
          select: {
            id: true,
            revisionNumber: true,
            classificationId: true,
            primaryKbNumber: true,
            updateGuid: true,
            title: true,
            product: true,
            architecture: true,
            msrcSeverity: true,
            releaseDate: true,
            description: true,
          },
        },
      },
    });

    await recordServerUpdateSnapshotIfChanged({
      serverId: updated.serverId,
      serverUpdateId: updated.id,
      currentVersion: nextVer,
      previousContentHash: existing.contentHash,
      newContentHash,
      approvalStatus,
      isDeclined,
      isSuperseded: updated.isSuperseded,
      installedCount: updated.installedCount,
      neededCount: updated.neededCount,
      failedCount: updated.failedCount,
      pendingRebootCount: updated.pendingRebootCount,
      notApplicableCount: updated.notApplicableCount,
    });

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.serverId,
      description: `Changed approval status of ${deriveDisplayKbKey(updated.update)} to ${approvalStatus.replace("_", " ")}`,
      status: "info",
      details: updated.update.title,
    });

    return mapServerUpdate(updated);
  }

  async getSyncHistories(serverId?: string): Promise<SynchronizationHistoryRecord[]> {
    const rows = await prisma.synchronizationHistory.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { startedAt: "desc" },
      take: 300,
    });
    return rows.map(mapSync);
  }

  async getMonitoringSnapshots(serverId?: string): Promise<MonitoringSnapshotRecord[]> {
    const rows = await prisma.monitoringSnapshot.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { snapshotDate: "asc" },
    });
    return rows.map((ms) => ({
      ...ms,
      snapshotDate: ms.snapshotDate.toISOString(),
    }));
  }

  async getActivityLogs(serverId?: string): Promise<ActivityLogRecord[]> {
    const rows = await prisma.activityLog.findMany({
      where:
        serverId && serverId !== "all"
          ? { OR: [{ serverId }, { serverId: null }] }
          : undefined,
      orderBy: { timestamp: "desc" },
      take: 250,
    });
    return rows.map(mapActivity);
  }

  async addActivityLog(input: CreateActivityLogInput): Promise<ActivityLogRecord> {
    const created = await prisma.activityLog.create({
      data: {
        id: randomUUID(),
        eventType: input.eventType,
        serverId: input.serverId,
        computerId: input.computerId ?? null,
        description: input.description,
        status: input.status,
        details: input.details ?? null,
      },
    });
    return mapActivity(created);
  }

  async getSettings(): Promise<SystemSettingRecord[]> {
    const rows = await prisma.systemSetting.findMany({ orderBy: { key: "asc" } });
    return rows.map((s) => ({ ...s, updatedAt: s.updatedAt.toISOString() }));
  }

  async updateSettings(
    updates: Array<{ key: string; value: string }>
  ): Promise<SystemSettingRecord[]> {
    await prisma.$transaction(
      updates.map((item) =>
        prisma.systemSetting.upsert({
          where: { key: item.key },
          create: {
            key: item.key,
            value: item.value,
            category: "general",
            description: "",
          },
          update: { value: item.value },
        })
      )
    );

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: null,
      description: `Updated ${updates.length} monitoring configuration setting(s)`,
      status: "info",
      details: updates.map((u) => `${u.key}=${u.value}`).join(", "),
    });

    return this.getSettings();
  }

  async resetDemoData(): Promise<void> {
    const dataset = generateDemoDataset();
    await prisma.$transaction(async (tx) => {
      await tx.updateStatusHistory.deleteMany();
      await tx.serverUpdateSnapshot.deleteMany();
      await tx.computerStatusSnapshot.deleteMany();
      await tx.updateMetadataVersion.deleteMany();
      await tx.updateApproval.deleteMany();
      await tx.computerGroupMembership.deleteMany();
      await tx.activityLog.deleteMany();
      await tx.computerUpdateStatus.deleteMany();
      await tx.synchronizationHistory.deleteMany();
      await tx.syncRun.deleteMany();
      await tx.monitoringSnapshot.deleteMany();
      await tx.computer.deleteMany();
      await tx.serverUpdate.deleteMany();
      await tx.updateKbArticle.deleteMany();
      await tx.updateCategoryMapping.deleteMany();
      await tx.update.deleteMany();
      await tx.computerGroup.deleteMany();
      await tx.updateClassification.deleteMany();
      await tx.wsusServer.deleteMany();
      await tx.systemSetting.deleteMany();

      await tx.updateClassification.createMany({ data: dataset.classifications });
      await tx.wsusServer.createMany({
        data: dataset.servers.map((s) => ({
          id: s.id,
          name: s.name,
          hostname: s.hostname,
          ipAddress: s.ipAddress,
          port: s.port,
          useSsl: s.useSsl,
          serverVersion: s.serverVersion,
          description: s.description,
          location: s.location,
          monitoringEnabled: s.monitoringEnabled,
          connectionStatus: s.connectionStatus,
          lastConnectedAt: s.lastConnectedAt ? new Date(s.lastConnectedAt) : null,
          lastSyncAt: s.lastSyncAt ? new Date(s.lastSyncAt) : null,
          lastSyncStatus: s.lastSyncStatus,
          nextScheduledSyncAt: s.nextScheduledSyncAt
            ? new Date(s.nextScheduledSyncAt)
            : null,
          syncIntervalHours: s.syncIntervalHours,
          syncIntervalMinutes: 5,
          createdAt: new Date(s.createdAt),
          updatedAt: new Date(s.updatedAt),
        })),
      });
      await tx.computerGroup.createMany({
        data: dataset.computerGroups.map((g) => ({
          ...g,
          createdAt: new Date(g.createdAt),
        })),
      });
      await tx.computer.createMany({
        data: dataset.computers.map((c) => ({
          ...c,
          lastStatusReportAt: c.lastStatusReportAt ? new Date(c.lastStatusReportAt) : null,
          lastSyncAt: c.lastSyncAt ? new Date(c.lastSyncAt) : null,
          lastContactAt: c.lastContactAt ? new Date(c.lastContactAt) : null,
          statusHash: computeComputerStatusHash({
            clientStatus: c.clientStatus,
            rebootRequired: c.rebootRequired,
            operatingSystem: c.operatingSystem,
            ipAddress: c.ipAddress,
            installedCount: 0,
            neededCount: 0,
            failedCount: 0,
            groupIds: [c.groupId],
          }),
          createdAt: new Date(c.createdAt),
          updatedAt: new Date(c.updatedAt),
        })),
      });
      await tx.computerGroupMembership.createMany({
        data: dataset.computers.map((c) => ({
          computerId: c.id,
          groupId: c.groupId,
        })),
        skipDuplicates: true,
      });

      const canonicalByFp = new Map<string, string>();
      const serverUpdateToCanonical = new Map<string, string>();

      for (const u of dataset.updates) {
        const kb = normalizeKbNumber(u.kbNumber);
        const identity = computeCanonicalUpdateIdentity({
          serverId: u.serverId,
          localPatchId: u.externalUpdateId,
          updateGuid: u.externalUpdateId,
          revisionNumber: 1,
        });
        let canonicalId = canonicalByFp.get(identity.canonicalFingerprint);
        if (!canonicalId) {
          const metaHash = computeUpdateMetadataHash({
            title: u.title,
            description: u.description,
            classificationId: u.classificationId,
            msrcSeverity: u.msrcSeverity,
            releaseDateIso: u.releaseDate,
            kbNumbers: kb ? [kb] : [],
          });
          const created = await tx.update.create({
            data: {
              canonicalFingerprint: identity.canonicalFingerprint,
              identityStrategy: identity.identityStrategy,
              updateGuid: identity.updateGuid,
              revisionNumber: identity.revisionNumber,
              classificationId: u.classificationId,
              primaryKbNumber: kb || null,
              title: u.title,
              description: u.description,
              product: u.product,
              architecture: u.architecture,
              msrcSeverity: u.msrcSeverity,
              releaseDate: new Date(u.releaseDate),
              metadataHash: metaHash,
              metadataVersion: 1,
              createdAt: new Date(u.createdAt),
              updatedAt: new Date(u.updatedAt),
            },
          });
          canonicalId = created.id;
          canonicalByFp.set(identity.canonicalFingerprint, canonicalId);
          if (kb) {
            await tx.updateKbArticle.create({
              data: { updateId: canonicalId, kbNumber: kb },
            });
          }
        }

        const contentHash = computeServerUpdateContentHash({
          approvalStatus: u.approvalStatus,
          isDeclined: u.approvalStatus === "declined",
          isSuperseded: u.isSuperseded,
          hasStaleApprovals: false,
          installedCount: 0,
          neededCount: 0,
          failedCount: 0,
          pendingRebootCount: 0,
          notApplicableCount: 0,
          unknownCount: 0,
        });

        await tx.serverUpdate.create({
          data: {
            id: u.id,
            serverId: u.serverId,
            updateId: canonicalId,
            localPatchId: u.externalUpdateId,
            localUpdateGuid: identity.updateGuid,
            localRevisionNumber: 1,
            approvalStatus: u.approvalStatus,
            isApproved: u.approvalStatus === "approved",
            isDeclined: u.approvalStatus === "declined",
            isSuperseded: u.isSuperseded,
            contentHash,
            version: 1,
            firstSeenAt: new Date(u.createdAt),
            updatedAt: new Date(u.updatedAt),
          },
        });
        serverUpdateToCanonical.set(u.id, canonicalId);
      }

      const chunkSize = 500;
      for (let i = 0; i < dataset.computerUpdateStatuses.length; i += chunkSize) {
        const slice = dataset.computerUpdateStatuses.slice(i, i + chunkSize);
        await tx.computerUpdateStatus.createMany({
          data: slice.map((st) => ({
            id: st.id,
            serverId: st.serverId,
            computerId: st.computerId,
            serverUpdateId: st.updateId,
            updateId: serverUpdateToCanonical.get(st.updateId) ?? st.updateId,
            installationStatus: st.installationStatus,
            installedAt: st.installedAt ? new Date(st.installedAt) : null,
            lastAttemptAt: st.lastAttemptAt ? new Date(st.lastAttemptAt) : null,
            errorCode: st.errorCode,
            errorMessage: st.errorMessage,
            updatedAt: new Date(st.updatedAt),
          })),
        });
      }

      await tx.synchronizationHistory.createMany({
        data: dataset.syncHistories.map((sh) => ({
          ...sh,
          startedAt: new Date(sh.startedAt),
          completedAt: sh.completedAt ? new Date(sh.completedAt) : null,
        })),
      });
      await tx.monitoringSnapshot.createMany({
        data: dataset.monitoringSnapshots.map((ms) => ({
          ...ms,
          snapshotDate: new Date(ms.snapshotDate),
        })),
      });
      await tx.activityLog.createMany({
        data: dataset.activityLogs.map((log) => ({
          ...log,
          timestamp: new Date(log.timestamp),
        })),
      });
      await tx.systemSetting.createMany({
        data: dataset.systemSettings.map((setting) => ({
          ...setting,
          updatedAt: new Date(setting.updatedAt),
        })),
      });
    });
  }
}
