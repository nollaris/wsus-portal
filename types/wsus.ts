export type DataSourceMode = "auto" | "prisma" | "mock";
export type ActiveDataSource = "prisma" | "mock";

export interface DataSourceInfo {
  mode: DataSourceMode;
  active: ActiveDataSource;
  databaseConnected: boolean;
  message: string;
}

export type ConnectionStatus = "connected" | "degraded" | "disconnected" | "unknown";

export type ClientStatus =
  | "reporting"
  | "not_reporting"
  | "never_reported"
  | "stale"
  | "error";

export type ComplianceLevel =
  | "compliant"
  | "warning"
  | "non_compliant"
  | "critical";

export type ApprovalStatus = "approved" | "not_approved" | "declined";

export type InstallationStatus =
  | "installed"
  | "needed"
  | "failed"
  | "not_applicable"
  | "pending"
  | "installed_pending_reboot";

export type SyncStatus = "succeeded" | "warning" | "failed" | "running";
export type ServerSyncState = SyncStatus | "never";

export type ActivityEventType =
  | "server_connected"
  | "server_disconnected"
  | "sync_started"
  | "sync_completed"
  | "sync_failed"
  | "client_status_changed"
  | "update_installation_failed"
  | "configuration_changed";

export type ActivityStatus = "success" | "info" | "warning" | "error";

export type MsrcSeverity = "Critical" | "Important" | "Moderate" | "Low" | "Unspecified";

export type ReportType =
  | "client-status"
  | "update-compliance"
  | "missing-security-updates"
  | "failed-updates"
  | "non-reporting-clients"
  | "wsus-server-health"
  | "patch-deployment";

export interface WsusServerRecord {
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
  connectionStatus: ConnectionStatus;
  lastConnectedAt: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: ServerSyncState;
  nextScheduledSyncAt: string | null;
  syncIntervalHours: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComputerGroupRecord {
  id: string;
  serverId: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface ComputerRecord {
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
  lastStatusReportAt: string | null;
  lastSyncAt: string | null;
  lastContactAt: string | null;
  clientStatus: ClientStatus;
  rebootRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateClassificationRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
}

export interface UpdateRecord {
  id: string;
  serverId: string;
  classificationId: string;
  externalUpdateId: string;
  kbNumber: string;
  title: string;
  product: string;
  architecture: string;
  msrcSeverity: MsrcSeverity;
  releaseDate: string;
  approvalStatus: ApprovalStatus;
  isSuperseded: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComputerUpdateStatusRecord {
  id: string;
  serverId: string;
  computerId: string;
  updateId: string;
  installationStatus: InstallationStatus;
  installedAt: string | null;
  lastAttemptAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: string;
}

export interface SynchronizationHistoryRecord {
  id: string;
  serverId: string;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  status: SyncStatus;
  triggerType: "scheduled" | "manual";
  updatesReceived: number;
  newUpdates: number;
  revisedUpdates: number;
  expiredUpdates: number;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface MonitoringSnapshotRecord {
  id: string;
  serverId: string;
  snapshotDate: string;
  totalClients: number;
  reportingClients: number;
  notReportingClients: number;
  installedUpdates: number;
  pendingUpdates: number;
  failedUpdates: number;
  complianceRate: number;
}

export interface ActivityLogRecord {
  id: string;
  timestamp: string;
  eventType: ActivityEventType;
  serverId: string | null;
  computerId: string | null;
  description: string;
  status: ActivityStatus;
  details: string | null;
}

export interface SystemSettingRecord {
  id: string;
  key: string;
  value: string;
  category: string;
  description: string;
  updatedAt: string;
}

export interface WsusDataset {
  servers: WsusServerRecord[];
  computerGroups: ComputerGroupRecord[];
  computers: ComputerRecord[];
  classifications: UpdateClassificationRecord[];
  updates: UpdateRecord[];
  computerUpdateStatuses: ComputerUpdateStatusRecord[];
  syncHistories: SynchronizationHistoryRecord[];
  monitoringSnapshots: MonitoringSnapshotRecord[];
  activityLogs: ActivityLogRecord[];
  systemSettings: SystemSettingRecord[];
}

// Derived / Computed Views

export interface KpiMetric {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  delta: number;
  deltaLabel: string;
  trendDirection: "up" | "down" | "neutral";
  isPositiveTrend: boolean;
  status: "success" | "warning" | "danger" | "info" | "neutral";
  subtitle: string;
  sparkline: number[];
}

export interface ServerHealthSummary extends WsusServerRecord {
  totalClients: number;
  reportingClients: number;
  notReportingClients: number;
  failedClients: number;
  rebootRequiredClients: number;
  totalUpdates: number;
  approvedUpdates: number;
  installedCount: number;
  pendingUpdates: number;
  failedUpdates: number;
  complianceRate: number;
  complianceLevel: ComplianceLevel;
}

export interface ClientSummary extends ComputerRecord {
  serverName: string;
  groupName: string;
  installedUpdates: number;
  missingUpdates: number;
  pendingUpdates: number;
  failedUpdates: number;
  notApplicableUpdates: number;
  requiredUpdates: number;
  complianceRate: number;
  complianceLevel: ComplianceLevel;
}

export interface ClientUpdateDetail {
  statusId: string;
  updateId: string;
  kbNumber: string;
  title: string;
  classificationName: string;
  product: string;
  msrcSeverity: MsrcSeverity;
  releaseDate: string;
  approvalStatus: ApprovalStatus;
  isSuperseded: boolean;
  installationStatus: InstallationStatus;
  installedAt: string | null;
  lastAttemptAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface ClientDetailData {
  client: ClientSummary;
  updates: ClientUpdateDetail[];
  recentActivity: ActivityLogRecord[];
}

export interface UpdateSummary extends UpdateRecord {
  serverName: string;
  classificationName: string;
  classificationSlug: string;
  requiredCount: number;
  installedCount: number;
  neededCount: number;
  pendingCount: number;
  failedCount: number;
  notApplicableCount: number;
  complianceRate: number;
  overallInstallationStatus: "installed" | "needed" | "failed" | "pending" | "not_applicable";
}

export interface UpdateTargetClient {
  statusId: string;
  computerId: string;
  computerName: string;
  ipAddress: string;
  operatingSystem: string;
  groupName: string;
  clientStatus: ClientStatus;
  rebootRequired: boolean;
  installationStatus: InstallationStatus;
  installedAt: string | null;
  lastAttemptAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface UpdateDetailData {
  update: UpdateSummary;
  targets: UpdateTargetClient[];
}

export interface ServerDetailData {
  server: ServerHealthSummary;
  groups: Array<ComputerGroupRecord & { clientCount: number; complianceRate: number }>;
  clients: ClientSummary[];
  syncHistories: SynchronizationHistoryRecord[];
  activityLogs: ActivityLogRecord[];
}

export interface DashboardChartsData {
  clientReportingTrend: Array<{
    date: string;
    reporting: number;
    notReporting: number;
  }>;
  updateInstallationStatus: Array<{
    status: string;
    key: string;
    count: number;
    fill: string;
  }>;
  complianceTrend: Array<{
    date: string;
    complianceRate: number;
    target: number;
  }>;
  patchDeploymentProgress: Array<{
    classification: string;
    installed: number;
    pending: number;
    failed: number;
    complianceRate: number;
  }>;
  failedUpdatesTrend: Array<{
    date: string;
    failedUpdates: number;
    pendingUpdates: number;
  }>;
  serverSyncHistory: Array<{
    date: string;
    succeeded: number;
    warning: number;
    failed: number;
  }>;
}

export interface DashboardOverviewData {
  kpis: KpiMetric[];
  charts: DashboardChartsData;
  serverHealth: ServerHealthSummary[];
  recentLogs: Array<ActivityLogRecord & { serverName: string | null; computerName: string | null }>;
  generatedAt: string;
}

export interface ComplianceBreakdownItem {
  name: string;
  subLabel?: string;
  totalClients: number;
  compliantClients: number;
  requiredUpdates: number;
  installedUpdates: number;
  missingUpdates: number;
  failedUpdates: number;
  complianceRate: number;
  level: ComplianceLevel;
}

export interface ComplianceOverviewData {
  summary: {
    overallComplianceRate: number;
    securityUpdateCompliance: number;
    criticalUpdateCompliance: number;
    missingSecurityUpdates: number;
    failedInstallations: number;
    nonCompliantClients: number;
    rebootPendingClients: number;
  };
  byServer: ComplianceBreakdownItem[];
  byGroup: ComplianceBreakdownItem[];
  byOs: ComplianceBreakdownItem[];
  byClassification: ComplianceBreakdownItem[];
  trend: Array<{
    date: string;
    overall: number;
    security: number;
    target: number;
  }>;
  clients: ClientSummary[];
}

export interface SynchronizationOverviewData {
  summary: {
    totalSyncs: number;
    succeededCount: number;
    warningCount: number;
    failedCount: number;
    avgDurationSeconds: number;
    totalNewUpdates: number;
    lastSyncAt: string | null;
    nextScheduledSyncAt: string | null;
  };
  servers: Array<
    WsusServerRecord & {
      lastDurationSeconds: number;
      lastUpdatesReceived: number;
      lastNewUpdates: number;
      lastErrorMessage: string | null;
    }
  >;
  histories: Array<SynchronizationHistoryRecord & { serverName: string }>;
}

export interface ActivityLogView extends ActivityLogRecord {
  serverName: string | null;
  computerName: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  severity: "warning" | "error" | "info";
  timestamp: string;
  href: string;
  serverName?: string;
}

export interface GlobalSearchResult {
  servers: Array<{ id: string; name: string; location: string; status: ConnectionStatus }>;
  clients: Array<{
    id: string;
    computerName: string;
    ipAddress: string;
    operatingSystem: string;
    serverName: string;
  }>;
  updates: Array<{
    id: string;
    kbNumber: string;
    title: string;
    classificationName: string;
    serverName: string;
  }>;
}

export interface ReportFilter {
  serverId?: string;
  groupId?: string;
  fromDate?: string;
  toDate?: string;
}

export interface ReportColumn {
  key: string;
  label: string;
}

export interface ReportPayload {
  type: ReportType;
  title: string;
  description: string;
  generatedAt: string;
  summary: Array<{ label: string; value: string }>;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number | boolean>>;
  chartData: Array<{ label: string; primary: number; secondary?: number }>;
  chartLabels: { primary: string; secondary?: string };
}

export interface MonitoringThresholds {
  complianceTargetPercent: number;
  warningThresholdPercent: number;
  criticalThresholdPercent: number;
  staleClientDays: number;
  notReportingHours: number;
  syncIntervalHours: number;
  autoApproveSecurityUpdates: boolean;
  autoApproveCriticalUpdates: boolean;
  notifyOnSyncFailure: boolean;
  notifyOnComplianceDrop: boolean;
  notifyOnClientOffline: boolean;
  wsusIntegrationMode: "demo" | "powershell" | "wsus-api" | "dotnet-service";
  wsusServiceEndpoint: string;
  refreshIntervalSeconds: number;
}

export interface CreateWsusServerInput {
  name: string;
  hostname: string;
  ipAddress: string;
  port: number;
  useSsl: boolean;
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  syncIntervalHours: number;
}

export type UpdateWsusServerInput = Partial<CreateWsusServerInput>;
