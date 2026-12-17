import { randomUUID } from "node:crypto";
import { generateDemoDataset } from "@/server/data-sources/mock/dataset";
import type {
  ActivityLogRecord,
  ApprovalStatus,
  ComputerGroupRecord,
  ComputerRecord,
  ComputerUpdateStatusRecord,
  CreateWsusServerInput,
  MonitoringSnapshotRecord,
  SynchronizationHistoryRecord,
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

const globalForMock = globalThis as unknown as {
  wsusMockDataset?: WsusDataset;
};

function getMutableDataset(): WsusDataset {
  if (!globalForMock.wsusMockDataset) {
    globalForMock.wsusMockDataset = generateDemoDataset();
  }
  return globalForMock.wsusMockDataset;
}

export class MockWsusRepository implements WsusRepository {
  readonly kind = "mock" as const;

  async getFullDataset(serverId?: string): Promise<WsusDataset> {
    const ds = getMutableDataset();
    if (!serverId || serverId === "all") {
      return structuredClone(ds);
    }

    return {
      servers: structuredClone(ds.servers.filter((s) => s.id === serverId)),
      computerGroups: structuredClone(ds.computerGroups.filter((g) => g.serverId === serverId)),
      computers: structuredClone(ds.computers.filter((c) => c.serverId === serverId)),
      classifications: structuredClone(ds.classifications),
      updates: structuredClone(ds.updates.filter((u) => u.serverId === serverId)),
      computerUpdateStatuses: structuredClone(
        ds.computerUpdateStatuses.filter((st) => st.serverId === serverId)
      ),
      syncHistories: structuredClone(ds.syncHistories.filter((sh) => sh.serverId === serverId)),
      monitoringSnapshots: structuredClone(
        ds.monitoringSnapshots.filter((ms) => ms.serverId === serverId)
      ),
      activityLogs: structuredClone(
        ds.activityLogs.filter((log) => log.serverId === serverId || log.serverId === null)
      ),
      systemSettings: structuredClone(ds.systemSettings),
    };
  }

  async getServers(): Promise<WsusServerRecord[]> {
    return structuredClone(getMutableDataset().servers);
  }

  async getServerById(id: string): Promise<WsusServerRecord | null> {
    const server = getMutableDataset().servers.find((s) => s.id === id);
    return server ? structuredClone(server) : null;
  }

  async createServer(input: CreateWsusServerInput): Promise<WsusServerRecord> {
    const ds = getMutableDataset();
    const duplicate = ds.servers.find(
      (s) => s.name.toLowerCase() === input.name.trim().toLowerCase()
    );
    if (duplicate) {
      throw new Error(`WSUS Server "${input.name}" already exists.`);
    }

    const now = new Date().toISOString();
    const serverId = randomUUID();
    const nextSync = new Date(
      Date.now() + input.syncIntervalHours * 3_600_000
    ).toISOString();

    const newServer: WsusServerRecord = {
      id: serverId,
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
      lastSyncAt: null,
      lastSyncStatus: "never",
      nextScheduledSyncAt: nextSync,
      syncIntervalHours: input.syncIntervalHours,
      createdAt: now,
      updatedAt: now,
    };

    ds.servers.push(newServer);

    // Create default computer groups for newly registered WSUS server
    for (const groupName of ["All Computers", "Production Servers", "Workstations"]) {
      ds.computerGroups.push({
        id: randomUUID(),
        serverId,
        name: groupName,
        description: `Default WSUS group (${groupName})`,
        createdAt: now,
      });
    }

    await this.addActivityLog({
      eventType: "server_connected",
      serverId,
      description: `Registered WSUS server ${newServer.name} (${newServer.hostname}:${newServer.port})`,
      status: "success",
      details: `Location: ${newServer.location}; SSL: ${newServer.useSsl ? "Yes" : "No"}`,
    });

    return structuredClone(newServer);
  }

  async updateServer(id: string, input: UpdateWsusServerInput): Promise<WsusServerRecord | null> {
    const ds = getMutableDataset();
    const idx = ds.servers.findIndex((s) => s.id === id);
    if (idx === -1) return null;

    const current = ds.servers[idx];
    const now = new Date().toISOString();

    const updated: WsusServerRecord = {
      ...current,
      ...input,
      name: input.name !== undefined ? input.name.trim() : current.name,
      hostname: input.hostname !== undefined ? input.hostname.trim() : current.hostname,
      ipAddress: input.ipAddress !== undefined ? input.ipAddress.trim() : current.ipAddress,
      serverVersion:
        input.serverVersion !== undefined ? input.serverVersion.trim() : current.serverVersion,
      description:
        input.description !== undefined ? input.description.trim() : current.description,
      location: input.location !== undefined ? input.location.trim() : current.location,
      connectionStatus:
        input.monitoringEnabled === false
          ? "unknown"
          : input.monitoringEnabled === true && current.connectionStatus === "unknown"
            ? "connected"
            : current.connectionStatus,
      updatedAt: now,
    };

    ds.servers[idx] = updated;

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.id,
      description: `Updated configuration for WSUS server ${updated.name}`,
      status: "info",
      details: `Monitoring=${updated.monitoringEnabled ? "Enabled" : "Disabled"}, Port=${updated.port}, SSL=${updated.useSsl}`,
    });

    return structuredClone(updated);
  }

  async deleteServer(id: string): Promise<boolean> {
    const ds = getMutableDataset();
    const server = ds.servers.find((s) => s.id === id);
    if (!server) return false;

    ds.servers = ds.servers.filter((s) => s.id !== id);
    ds.computerGroups = ds.computerGroups.filter((g) => g.serverId !== id);
    ds.computers = ds.computers.filter((c) => c.serverId !== id);
    ds.updates = ds.updates.filter((u) => u.serverId !== id);
    ds.computerUpdateStatuses = ds.computerUpdateStatuses.filter((st) => st.serverId !== id);
    ds.syncHistories = ds.syncHistories.filter((sh) => sh.serverId !== id);
    ds.monitoringSnapshots = ds.monitoringSnapshots.filter((ms) => ms.serverId !== id);

    await this.addActivityLog({
      eventType: "server_disconnected",
      serverId: null,
      description: `Removed WSUS server ${server.name} from monitoring inventory`,
      status: "warning",
      details: `Hostname: ${server.hostname}`,
    });

    return true;
  }

  async testServerConnection(id: string): Promise<TestConnectionResult | null> {
    const ds = getMutableDataset();
    const idx = ds.servers.findIndex((s) => s.id === id);
    if (idx === -1) return null;

    const current = ds.servers[idx];
    const now = new Date().toISOString();

    if (!current.monitoringEnabled) {
      return {
        success: false,
        latencyMs: 0,
        serverVersion: current.serverVersion,
        message: `Monitoring is disabled on ${current.name}. Enable monitoring before testing connection.`,
        checkedAt: now,
        server: structuredClone(current),
      };
    }

    const isUnreachableHost =
      current.hostname.toLowerCase().includes("offline") ||
      current.connectionStatus === "disconnected";
    const latencyMs = isUnreachableHost ? 3000 : current.useSsl ? 28 : 42;
    const success = !isUnreachableHost;

    const updated: WsusServerRecord = {
      ...current,
      connectionStatus: success ? "connected" : "disconnected",
      lastConnectedAt: success ? now : current.lastConnectedAt,
      updatedAt: now,
    };
    ds.servers[idx] = updated;

    await this.addActivityLog({
      eventType: success ? "server_connected" : "server_disconnected",
      serverId: updated.id,
      description: success
        ? `Demo connection test succeeded for ${updated.name} (${latencyMs}ms)`
        : `Demo connection test failed for ${updated.name} (timeout)`,
      status: success ? "success" : "error",
      details: `Endpoint ${updated.useSsl ? "https" : "http"}://${updated.hostname}:${updated.port}/ApiRemoting30`,
    });

    return {
      success,
      latencyMs,
      serverVersion: updated.serverVersion,
      message: success
        ? `Connected to ${updated.hostname}:${updated.port} (${updated.useSsl ? "TLS" : "HTTP"}) in ${latencyMs}ms [Demo Mode]`
        : `Unable to reach ${updated.hostname}:${updated.port} within timeout window [Demo Mode]`,
      checkedAt: now,
      server: structuredClone(updated),
    };
  }

  async triggerServerSync(id: string): Promise<TriggerSyncResult | null> {
    const ds = getMutableDataset();
    const idx = ds.servers.findIndex((s) => s.id === id);
    if (idx === -1) return null;

    const server = ds.servers[idx];
    const startedAt = new Date();
    const durationSeconds = 94;
    const completedAt = new Date(startedAt.getTime() + durationSeconds * 1000);
    const nextSync = new Date(
      completedAt.getTime() + server.syncIntervalHours * 3_600_000
    );

    const syncRecord: SynchronizationHistoryRecord = {
      id: randomUUID(),
      serverId: server.id,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationSeconds,
      status: "succeeded",
      triggerType: "manual",
      updatesReceived: 24,
      newUpdates: 4,
      revisedUpdates: 11,
      expiredUpdates: 2,
      errorCode: null,
      errorMessage: null,
    };

    ds.syncHistories.unshift(syncRecord);

    const updatedServer: WsusServerRecord = {
      ...server,
      connectionStatus: "connected",
      lastConnectedAt: completedAt.toISOString(),
      lastSyncAt: completedAt.toISOString(),
      lastSyncStatus: "succeeded",
      nextScheduledSyncAt: nextSync.toISOString(),
      updatedAt: completedAt.toISOString(),
    };
    ds.servers[idx] = updatedServer;

    await this.addActivityLog({
      eventType: "sync_completed",
      serverId: server.id,
      description: `Manual synchronization completed on ${server.name}`,
      status: "success",
      details: `Received 24 updates (4 new, 11 revised, 2 expired) in ${durationSeconds}s.`,
    });

    return {
      syncRecord: structuredClone(syncRecord),
      server: structuredClone(updatedServer),
    };
  }

  async getComputerGroups(serverId?: string): Promise<ComputerGroupRecord[]> {
    const groups = getMutableDataset().computerGroups;
    return structuredClone(
      serverId && serverId !== "all" ? groups.filter((g) => g.serverId === serverId) : groups
    );
  }

  async getComputers(serverId?: string): Promise<ComputerRecord[]> {
    const computers = getMutableDataset().computers;
    return structuredClone(
      serverId && serverId !== "all" ? computers.filter((c) => c.serverId === serverId) : computers
    );
  }

  async getComputerById(id: string): Promise<ComputerRecord | null> {
    const comp = getMutableDataset().computers.find((c) => c.id === id);
    return comp ? structuredClone(comp) : null;
  }

  async getComputerUpdateStatuses(filters?: {
    serverId?: string;
    computerId?: string;
    updateId?: string;
  }): Promise<ComputerUpdateStatusRecord[]> {
    let items = getMutableDataset().computerUpdateStatuses;
    if (filters?.serverId && filters.serverId !== "all") {
      items = items.filter((st) => st.serverId === filters.serverId);
    }
    if (filters?.computerId) {
      items = items.filter((st) => st.computerId === filters.computerId);
    }
    if (filters?.updateId) {
      items = items.filter((st) => st.updateId === filters.updateId);
    }
    return structuredClone(items);
  }

  async getClassifications(): Promise<UpdateClassificationRecord[]> {
    return structuredClone(getMutableDataset().classifications);
  }

  async getUpdates(serverId?: string): Promise<UpdateRecord[]> {
    const updates = getMutableDataset().updates;
    return structuredClone(
      serverId && serverId !== "all" ? updates.filter((u) => u.serverId === serverId) : updates
    );
  }

  async getUpdateById(id: string): Promise<UpdateRecord | null> {
    const upd = getMutableDataset().updates.find((u) => u.id === id);
    return upd ? structuredClone(upd) : null;
  }

  async updateApprovalStatus(
    id: string,
    approvalStatus: ApprovalStatus
  ): Promise<UpdateRecord | null> {
    const ds = getMutableDataset();
    const idx = ds.updates.findIndex((u) => u.id === id);
    if (idx === -1) return null;

    const updated: UpdateRecord = {
      ...ds.updates[idx],
      approvalStatus,
      updatedAt: new Date().toISOString(),
    };
    ds.updates[idx] = updated;

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: updated.serverId,
      description: `Changed approval status of ${updated.kbNumber} to ${approvalStatus.replace("_", " ")}`,
      status: "info",
      details: updated.title,
    });

    return structuredClone(updated);
  }

  async getSyncHistories(serverId?: string): Promise<SynchronizationHistoryRecord[]> {
    const histories = getMutableDataset().syncHistories;
    const filtered =
      serverId && serverId !== "all"
        ? histories.filter((sh) => sh.serverId === serverId)
        : histories;
    return structuredClone(
      [...filtered].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    );
  }

  async getMonitoringSnapshots(serverId?: string): Promise<MonitoringSnapshotRecord[]> {
    const snaps = getMutableDataset().monitoringSnapshots;
    const filtered =
      serverId && serverId !== "all" ? snaps.filter((ms) => ms.serverId === serverId) : snaps;
    return structuredClone(
      [...filtered].sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate))
    );
  }

  async getActivityLogs(serverId?: string): Promise<ActivityLogRecord[]> {
    const logs = getMutableDataset().activityLogs;
    const filtered =
      serverId && serverId !== "all"
        ? logs.filter((l) => l.serverId === serverId || l.serverId === null)
        : logs;
    return structuredClone(
      [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    );
  }

  async addActivityLog(input: CreateActivityLogInput): Promise<ActivityLogRecord> {
    const ds = getMutableDataset();
    const record: ActivityLogRecord = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      eventType: input.eventType,
      serverId: input.serverId,
      computerId: input.computerId ?? null,
      description: input.description,
      status: input.status,
      details: input.details ?? null,
    };
    ds.activityLogs.unshift(record);
    return structuredClone(record);
  }

  async getSettings(): Promise<SystemSettingRecord[]> {
    return structuredClone(getMutableDataset().systemSettings);
  }

  async updateSettings(
    updates: Array<{ key: string; value: string }>
  ): Promise<SystemSettingRecord[]> {
    const ds = getMutableDataset();
    const now = new Date().toISOString();

    for (const item of updates) {
      const existing = ds.systemSettings.find((s) => s.key === item.key);
      if (existing) {
        existing.value = item.value;
        existing.updatedAt = now;
      } else {
        ds.systemSettings.push({
          id: randomUUID(),
          key: item.key,
          value: item.value,
          category: "general",
          description: "",
          updatedAt: now,
        });
      }
    }

    await this.addActivityLog({
      eventType: "configuration_changed",
      serverId: null,
      description: `Updated ${updates.length} monitoring configuration setting(s)`,
      status: "info",
      details: updates.map((u) => `${u.key}=${u.value}`).join(", "),
    });

    return structuredClone(ds.systemSettings);
  }

  async resetDemoData(): Promise<void> {
    globalForMock.wsusMockDataset = generateDemoDataset();
  }
}
