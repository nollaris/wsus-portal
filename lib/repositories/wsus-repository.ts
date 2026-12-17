import type {
  ActivityEventType,
  ActivityLogRecord,
  ActivityStatus,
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

export interface TestConnectionResult {
  success: boolean;
  latencyMs: number;
  serverVersion: string;
  message: string;
  checkedAt: string;
  server: WsusServerRecord;
}

export interface TriggerSyncResult {
  syncRecord: SynchronizationHistoryRecord;
  server: WsusServerRecord;
}

export interface CreateActivityLogInput {
  eventType: ActivityEventType;
  serverId: string | null;
  computerId?: string | null;
  description: string;
  status: ActivityStatus;
  details?: string | null;
}

export interface WsusRepository {
  readonly kind: "prisma" | "mock";

  // Snapshot / bulk dataset read for analytical service aggregations
  getFullDataset(serverId?: string): Promise<WsusDataset>;

  // Servers
  getServers(): Promise<WsusServerRecord[]>;
  getServerById(id: string): Promise<WsusServerRecord | null>;
  createServer(input: CreateWsusServerInput): Promise<WsusServerRecord>;
  updateServer(id: string, input: UpdateWsusServerInput): Promise<WsusServerRecord | null>;
  deleteServer(id: string): Promise<boolean>;
  testServerConnection(id: string): Promise<TestConnectionResult | null>;
  triggerServerSync(id: string): Promise<TriggerSyncResult | null>;

  // Computer groups & computers
  getComputerGroups(serverId?: string): Promise<ComputerGroupRecord[]>;
  getComputers(serverId?: string): Promise<ComputerRecord[]>;
  getComputerById(id: string): Promise<ComputerRecord | null>;
  getComputerUpdateStatuses(filters?: {
    serverId?: string;
    computerId?: string;
    updateId?: string;
  }): Promise<ComputerUpdateStatusRecord[]>;

  // Updates & classifications
  getClassifications(): Promise<UpdateClassificationRecord[]>;
  getUpdates(serverId?: string): Promise<UpdateRecord[]>;
  getUpdateById(id: string): Promise<UpdateRecord | null>;
  updateApprovalStatus(id: string, approvalStatus: ApprovalStatus): Promise<UpdateRecord | null>;

  // History, snapshots, logs, settings
  getSyncHistories(serverId?: string): Promise<SynchronizationHistoryRecord[]>;
  getMonitoringSnapshots(serverId?: string): Promise<MonitoringSnapshotRecord[]>;
  getActivityLogs(serverId?: string): Promise<ActivityLogRecord[]>;
  addActivityLog(input: CreateActivityLogInput): Promise<ActivityLogRecord>;
  getSettings(): Promise<SystemSettingRecord[]>;
  updateSettings(updates: Array<{ key: string; value: string }>): Promise<SystemSettingRecord[]>;
  resetDemoData(): Promise<void>;
}
