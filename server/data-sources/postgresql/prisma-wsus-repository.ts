import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import { generateDemoDataset } from "@/server/data-sources/mock/dataset";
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
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  connectionStatus: string;
  lastConnectedAt: Date | null;
  lastSyncAt: Date | null;
  lastSyncStatus: string;
  nextScheduledSyncAt: Date | null;
  syncIntervalHours: number;
  createdAt: Date;
  updatedAt: Date;
}): WsusServerRecord {
  return {
    ...row,
    connectionStatus: row.connectionStatus as ConnectionStatus,
    lastConnectedAt: toIso(row.lastConnectedAt),
    lastSyncAt: toIso(row.lastSyncAt),
    lastSyncStatus: row.lastSyncStatus as ServerSyncState,
    nextScheduledSyncAt: toIso(row.nextScheduledSyncAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapComputer(row: {
  id: string;
  serverId: string;
  groupId: string;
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
}): ComputerRecord {
  return {
    ...row,
    clientStatus: row.clientStatus as ClientStatus,
    lastStatusReportAt: toIso(row.lastStatusReportAt),
    lastSyncAt: toIso(row.lastSyncAt),
    lastContactAt: toIso(row.lastContactAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapUpdate(row: {
  id: string;
  serverId: string;
  classificationId: string;
  externalUpdateId: string;
  kbNumber: string;
  title: string;
  product: string;
  architecture: string;
  msrcSeverity: string;
  releaseDate: Date;
  approvalStatus: string;
  isSuperseded: boolean;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}): UpdateRecord {
  return {
    ...row,
    msrcSeverity: row.msrcSeverity as MsrcSeverity,
    releaseDate: row.releaseDate.toISOString(),
    approvalStatus: row.approvalStatus as ApprovalStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapStatus(row: {
  id: string;
  serverId: string;
  computerId: string;
  updateId: string;
  installationStatus: string;
  installedAt: Date | null;
  lastAttemptAt: Date | null;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: Date;
}): ComputerUpdateStatusRecord {
  return {
    ...row,
    installationStatus: row.installationStatus as InstallationStatus,
    installedAt: toIso(row.installedAt),
    lastAttemptAt: toIso(row.lastAttemptAt),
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
    ...row,
    startedAt: row.startedAt.toISOString(),
    completedAt: toIso(row.completedAt),
    status: row.status as SyncStatus,
    triggerType: row.triggerType === "manual" ? "manual" : "scheduled",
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
    ...row,
    timestamp: row.timestamp.toISOString(),
    eventType: row.eventType as ActivityEventType,
    status: row.status as ActivityStatus,
  };
}

export class PrismaWsusRepository implements WsusRepository {
  readonly kind = "prisma" as const;

  async getFullDataset(serverId?: string): Promise<WsusDataset> {
    const serverFilter = serverId && serverId !== "all" ? { serverId } : undefined;

    const [
      servers,
      computerGroups,
      computers,
      classifications,
      updates,
      computerUpdateStatuses,
      syncHistories,
      monitoringSnapshots,
      activityLogs,
      systemSettings,
    ] = await Promise.all([
      prisma.wsusServer.findMany({
        where: serverId && serverId !== "all" ? { id: serverId } : undefined,
        orderBy: { name: "asc" },
      }),
      prisma.computerGroup.findMany({
        where: serverFilter,
        orderBy: { name: "asc" },
      }),
      prisma.computer.findMany({
        where: serverFilter,
        orderBy: { computerName: "asc" },
      }),
      prisma.updateClassification.findMany({
        orderBy: { name: "asc" },
      }),
      prisma.update.findMany({
        where: serverFilter,
        orderBy: { releaseDate: "desc" },
      }),
      prisma.computerUpdateStatus.findMany({
        where: serverFilter,
      }),
      prisma.synchronizationHistory.findMany({
        where: serverFilter,
        orderBy: { startedAt: "desc" },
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

    return {
      servers: servers.map(mapServer),
      computerGroups: computerGroups.map((g) => ({
        ...g,
        createdAt: g.createdAt.toISOString(),
      })),
      computers: computers.map(mapComputer),
      classifications,
      updates: updates.map(mapUpdate),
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
    const rows = await prisma.wsusServer.findMany({ orderBy: { name: "asc" } });
    return rows.map(mapServer);
  }

  async getServerById(id: string): Promise<WsusServerRecord | null> {
    const row = await prisma.wsusServer.findUnique({ where: { id } });
    return row ? mapServer(row) : null;
  }

  async createServer(input: CreateWsusServerInput): Promise<WsusServerRecord> {
    const now = new Date();
    const nextSync = new Date(now.getTime() + input.syncIntervalHours * 3_600_000);

    const created = await prisma.wsusServer.create({
      data: {
        name: input.name.trim(),
        hostname: input.hostname.trim(),
        ipAddress: input.ipAddress.trim(),
        port: input.port,
        useSsl: input.useSsl,
        serverVersion: input.serverVersion.trim(),
        description: input.description.trim(),
        location: input.location.trim(),
        monitoringEnabled: input.monitoringEnabled,
        connectionStatus: input.monitoringEnabled ? "connected" : "unknown",
        lastConnectedAt: input.monitoringEnabled ? now : null,
        lastSyncStatus: "never",
        nextScheduledSyncAt: nextSync,
        syncIntervalHours: input.syncIntervalHours,
      },
    });

    await prisma.computerGroup.createMany({
      data: ["All Computers", "Production Servers", "Workstations"].map((name) => ({
        serverId: created.id,
        name,
        description: `Default WSUS group (${name})`,
      })),
    });

    await this.addActivityLog({
      eventType: "server_connected",
      serverId: created.id,
      description: `Registered WSUS server ${created.name} (${created.hostname}:${created.port})`,
      status: "success",
      details: `Location: ${created.location}; SSL: ${created.useSsl ? "Yes" : "No"}`,
    });

    return mapServer(created);
  }

  async updateServer(id: string, input: UpdateWsusServerInput): Promise<WsusServerRecord | null> {
    const existing = await prisma.wsusServer.findUnique({ where: { id } });
    if (!existing) return null;

    const updated = await prisma.wsusServer.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        hostname: input.hostname?.trim(),
        ipAddress: input.ipAddress?.trim(),
        port: input.port,
        useSsl: input.useSsl,
        serverVersion: input.serverVersion?.trim(),
        description: input.description?.trim(),
        location: input.location?.trim(),
        monitoringEnabled: input.monitoringEnabled,
        syncIntervalHours: input.syncIntervalHours,
        connectionStatus:
          input.monitoringEnabled === false
            ? "unknown"
            : input.monitoringEnabled === true && existing.connectionStatus === "unknown"
              ? "connected"
              : undefined,
      },
    });

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.id,
      description: `Updated configuration for WSUS server ${updated.name}`,
      status: "info",
      details: `Monitoring=${updated.monitoringEnabled ? "Enabled" : "Disabled"}, Port=${updated.port}, SSL=${updated.useSsl}`,
    });

    return mapServer(updated);
  }

  async deleteServer(id: string): Promise<boolean> {
    const existing = await prisma.wsusServer.findUnique({ where: { id } });
    if (!existing) return false;

    await prisma.wsusServer.delete({ where: { id } });
    await this.addActivityLog({
      eventType: "server_disconnected",
      serverId: null,
      description: `Removed WSUS server ${existing.name} from monitoring inventory`,
      status: "warning",
      details: `Hostname: ${existing.hostname}`,
    });
    return true;
  }

  async testServerConnection(id: string): Promise<TestConnectionResult | null> {
    const existing = await prisma.wsusServer.findUnique({ where: { id } });
    if (!existing) return null;

    const now = new Date();
    if (!existing.monitoringEnabled) {
      return {
        success: false,
        latencyMs: 0,
        serverVersion: existing.serverVersion,
        message: `Monitoring is disabled on ${existing.name}. Enable monitoring before testing connection.`,
        checkedAt: now.toISOString(),
        server: mapServer(existing),
      };
    }

    const isUnreachable =
      existing.hostname.toLowerCase().includes("offline") ||
      existing.connectionStatus === "disconnected";
    const latencyMs = isUnreachable ? 3000 : existing.useSsl ? 26 : 39;
    const success = !isUnreachable;

    const updated = await prisma.wsusServer.update({
      where: { id },
      data: {
        connectionStatus: success ? "connected" : "disconnected",
        lastConnectedAt: success ? now : existing.lastConnectedAt,
      },
    });

    await this.addActivityLog({
      eventType: success ? "server_connected" : "server_disconnected",
      serverId: updated.id,
      description: success
        ? `Connection test succeeded for ${updated.name} (${latencyMs}ms)`
        : `Connection test failed for ${updated.name} (timeout)`,
      status: success ? "success" : "error",
      details: `Endpoint ${updated.useSsl ? "https" : "http"}://${updated.hostname}:${updated.port}/ApiRemoting30`,
    });

    return {
      success,
      latencyMs,
      serverVersion: updated.serverVersion,
      message: success
        ? `Connected to ${updated.hostname}:${updated.port} (${updated.useSsl ? "TLS" : "HTTP"}) in ${latencyMs}ms`
        : `Unable to reach ${updated.hostname}:${updated.port} within timeout window`,
      checkedAt: now.toISOString(),
      server: mapServer(updated),
    };
  }

  async triggerServerSync(id: string): Promise<TriggerSyncResult | null> {
    const server = await prisma.wsusServer.findUnique({ where: { id } });
    if (!server) return null;

    const startedAt = new Date();
    const durationSeconds = 94;
    const completedAt = new Date(startedAt.getTime() + durationSeconds * 1000);
    const nextSync = new Date(
      completedAt.getTime() + server.syncIntervalHours * 3_600_000
    );

    const syncRow = await prisma.synchronizationHistory.create({
      data: {
        serverId: server.id,
        startedAt,
        completedAt,
        durationSeconds,
        status: "succeeded",
        triggerType: "manual",
        updatesReceived: 24,
        newUpdates: 4,
        revisedUpdates: 11,
        expiredUpdates: 2,
      },
    });

    const updatedServer = await prisma.wsusServer.update({
      where: { id: server.id },
      data: {
        connectionStatus: "connected",
        lastConnectedAt: completedAt,
        lastSyncAt: completedAt,
        lastSyncStatus: "succeeded",
        nextScheduledSyncAt: nextSync,
      },
    });

    await this.addActivityLog({
      eventType: "sync_completed",
      serverId: server.id,
      description: `Manual synchronization completed on ${server.name}`,
      status: "success",
      details: `Received 24 updates (4 new, 11 revised, 2 expired) in ${durationSeconds}s.`,
    });

    return {
      syncRecord: mapSync(syncRow),
      server: mapServer(updatedServer),
    };
  }

  async getComputerGroups(serverId?: string): Promise<ComputerGroupRecord[]> {
    const rows = await prisma.computerGroup.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { name: "asc" },
    });
    return rows.map((g) => ({ ...g, createdAt: g.createdAt.toISOString() }));
  }

  async getComputers(serverId?: string): Promise<ComputerRecord[]> {
    const rows = await prisma.computer.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { computerName: "asc" },
    });
    return rows.map(mapComputer);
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
        serverId: filters?.serverId && filters.serverId !== "all" ? filters.serverId : undefined,
        computerId: filters?.computerId,
        updateId: filters?.updateId,
      },
    });
    return rows.map(mapStatus);
  }

  async getClassifications(): Promise<UpdateClassificationRecord[]> {
    return prisma.updateClassification.findMany({ orderBy: { name: "asc" } });
  }

  async getUpdates(serverId?: string): Promise<UpdateRecord[]> {
    const rows = await prisma.update.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { releaseDate: "desc" },
    });
    return rows.map(mapUpdate);
  }

  async getUpdateById(id: string): Promise<UpdateRecord | null> {
    const row = await prisma.update.findUnique({ where: { id } });
    return row ? mapUpdate(row) : null;
  }

  async updateApprovalStatus(
    id: string,
    approvalStatus: ApprovalStatus
  ): Promise<UpdateRecord | null> {
    const existing = await prisma.update.findUnique({ where: { id } });
    if (!existing) return null;

    const updated = await prisma.update.update({
      where: { id },
      data: { approvalStatus },
    });

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.serverId,
      description: `Changed approval status of ${updated.kbNumber} to ${approvalStatus.replace("_", " ")}`,
      status: "info",
      details: updated.title,
    });

    return mapUpdate(updated);
  }

  async getSyncHistories(serverId?: string): Promise<SynchronizationHistoryRecord[]> {
    const rows = await prisma.synchronizationHistory.findMany({
      where: serverId && serverId !== "all" ? { serverId } : undefined,
      orderBy: { startedAt: "desc" },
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
      await tx.activityLog.deleteMany();
      await tx.computerUpdateStatus.deleteMany();
      await tx.synchronizationHistory.deleteMany();
      await tx.monitoringSnapshot.deleteMany();
      await tx.computer.deleteMany();
      await tx.update.deleteMany();
      await tx.computerGroup.deleteMany();
      await tx.updateClassification.deleteMany();
      await tx.wsusServer.deleteMany();
      await tx.systemSetting.deleteMany();

      await tx.updateClassification.createMany({ data: dataset.classifications });
      await tx.wsusServer.createMany({
        data: dataset.servers.map((s) => ({
          ...s,
          lastConnectedAt: s.lastConnectedAt ? new Date(s.lastConnectedAt) : null,
          lastSyncAt: s.lastSyncAt ? new Date(s.lastSyncAt) : null,
          nextScheduledSyncAt: s.nextScheduledSyncAt ? new Date(s.nextScheduledSyncAt) : null,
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
          createdAt: new Date(c.createdAt),
          updatedAt: new Date(c.updatedAt),
        })),
      });
      await tx.update.createMany({
        data: dataset.updates.map((u) => ({
          ...u,
          releaseDate: new Date(u.releaseDate),
          createdAt: new Date(u.createdAt),
          updatedAt: new Date(u.updatedAt),
        })),
      });
      const chunkSize = 500;
      for (let i = 0; i < dataset.computerUpdateStatuses.length; i += chunkSize) {
        const slice = dataset.computerUpdateStatuses.slice(i, i + chunkSize);
        await tx.computerUpdateStatus.createMany({
          data: slice.map((st) => ({
            ...st,
            installedAt: st.installedAt ? new Date(st.installedAt) : null,
            lastAttemptAt: st.lastAttemptAt ? new Date(st.lastAttemptAt) : null,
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
