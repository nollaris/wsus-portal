export interface CollectorRunItem {
  id: string;
  serverId: string;
  serverName: string;
  syncMode: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number;
  computersSynced: number;
  updatesSynced: number;
  statusesSynced: number;
  snapshotsCreated: number;
  errorMessage: string | null;
}

export interface CollectorStatusOverview {
  collectorStatus: "active" | "idle" | "degraded" | "disabled";
  workerMode: "standalone-worker" | "mock-fallback";
  syncIntervalMinutes: number;
  activeServersCount: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  successfulJobs: number;
  failedJobs: number;
  recentRuns: CollectorRunItem[];
}

export type {
  MonitoringThresholds,
  SiteServerHealthRow,
  SystemSettingRecord,
} from "@/types/wsus";
