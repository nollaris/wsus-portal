export type DataSourceMode = "auto" | "prisma" | "mock";
export type ActiveDataSource = "prisma" | "mock";

export interface DataSourceInfo {
  mode: DataSourceMode;
  active: ActiveDataSource;
  databaseConnected: boolean;
  message: string;
}

export type ConnectionStatus =
  | "connected"
  | "degraded"
  | "disconnected"
  | "auth_failed"
  | "timeout"
  | "server_unavailable"
  | "invalid_response"
  | "unknown_error"
  | "disabled"
  | "unknown";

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

export type ApprovalConsensus = "all_approved" | "partial" | "not_approved" | "declined";

export type InstallationStatus =
  | "installed"
  | "needed"
  | "failed"
  | "not_applicable"
  | "pending"
  | "installed_pending_reboot"
  | "unknown";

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
  wsusServerGuid?: string | null;
  apiBaseUrl?: string | null;
  apiKeyEnvRef?: string | null;
  apiKeyConfigured?: boolean;
  apiKeyVersion?: number;
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  connectionStatus: ConnectionStatus;
  lastConnectedAt: string | null;
  lastSyncAt: string | null;
  lastFullCatalogSyncAt?: string | null;
  lastSyncStatus: ServerSyncState;
  lastError?: string | null;
  nextScheduledSyncAt: string | null;
  syncIntervalHours: number;
  syncIntervalMinutes?: number;
  deletedAt?: string | null;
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
  canonicalUpdateId?: string;
  revisionNumber?: number;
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
  computerGroupMemberships?: Array<{ computerId: string; groupId: string }>;
  computers: ComputerRecord[];
  classifications: UpdateClassificationRecord[];
  updates: UpdateRecord[];
  computerUpdateStatuses: ComputerUpdateStatusRecord[];
  syncHistories: SynchronizationHistoryRecord[];
  monitoringSnapshots: MonitoringSnapshotRecord[];
  activityLogs: ActivityLogRecord[];
  systemSettings: SystemSettingRecord[];
}

// Centralized Monitoring Views & Metrics

export type SemanticStatus = "success" | "warning" | "danger" | "info" | "neutral";

export interface CriticalIssueItem {
  id: string;
  severity: "critical" | "warning";
  title: string;
  detail: string;
  href: string;
  actionLabel: string;
}

export interface FleetStatMetric {
  id: string;
  label: string;
  value: string;
  subValue: string;
  status: SemanticStatus;
  href?: string;
}

export interface SiteServerHealthRow extends WsusServerRecord {
  siteCode: string;
  totalClients: number;
  reportingClients: number;
  reportingRate: number;
  notReportingClients: number;
  failedClients: number;
  rebootRequiredClients: number;
  compliantClients: number;
  missingSecurityUpdates: number;
  failedInstallations: number;
  pendingUpdates: number;
  installedCount: number;
  clientComplianceRate: number;
  patchDeploymentRate: number;
  complianceLevel: ComplianceLevel;
  lastSyncError: string | null;
}

export interface ClientSummary extends ComputerRecord {
  serverName: string;
  siteCode: string;
  groupName: string;
  groupNames?: string[];
  resolvedOsSource?: "latest_security_cumulative_update" | "wsus_metadata";
  installedUpdates: number;
  missingUpdates: number;
  missingSecurityUpdates: number;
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
  canonicalUpdateId?: string;
  revisionNumber?: number;
  kbNumber: string;
  title: string;
  classificationName: string;
  product: string;
  architecture: string;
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

export interface PerServerUpdateRollout {
  serverId: string;
  serverName: string;
  siteCode: string;
  updateId: string;
  updateIds?: string[];
  approvalStatus: ApprovalStatus;
  requiredCount: number;
  installedCount: number;
  neededCount: number;
  pendingCount: number;
  failedCount: number;
  notApplicableCount: number;
  deploymentRate: number;
}

export interface AggregatedUpdateSummary {
  canonicalUpdateId?: string;
  revisionNumber?: number;
  kbNumber: string;
  title: string;
  classificationName: string;
  classificationSlug: string;
  product: string;
  architecture: string;
  msrcSeverity: MsrcSeverity;
  releaseDate: string;
  isSuperseded: boolean;
  description: string;
  serversCount: number;
  approvalConsensus: ApprovalConsensus;
  requiredCount: number;
  installedCount: number;
  neededCount: number;
  pendingCount: number;
  failedCount: number;
  notApplicableCount: number;
  deploymentRate: number;
  overallStatus: "installed" | "needed" | "failed" | "pending" | "not_applicable" | "unknown";
  perServer: PerServerUpdateRollout[];
}

export interface UpdateTargetClient {
  statusId: string;
  serverId: string;
  serverName: string;
  siteCode: string;
  computerId: string;
  computerName: string;
  ipAddress: string;
  operatingSystem: string;
  computerArchitecture?: string;
  groupName: string;
  clientStatus: ClientStatus;
  rebootRequired: boolean;
  installationStatus: InstallationStatus;
  installedAt: string | null;
  lastAttemptAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface AggregatedUpdateDetailData {
  update: AggregatedUpdateSummary;
  targets: UpdateTargetClient[];
}

export interface CentralChartsData {
  clientReportingTrend: Array<{
    date: string;
    reporting: number;
    notReporting: number;
  }>;
  complianceTrend: Array<{
    date: string;
    complianceRate: number;
    target: number;
  }>;
  updateInstallationStatus: Array<{
    status: string;
    key: string;
    count: number;
    fill: string;
  }>;
  failedUpdatesTrend: Array<{
    date: string;
    failedUpdates: number;
    pendingUpdates: number;
  }>;
}

export interface CentralOverviewData {
  criticalIssues: CriticalIssueItem[];
  stats: FleetStatMetric[];
  charts: CentralChartsData;
  siteHealth: SiteServerHealthRow[];
  duplicateClientsDetected: number;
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
    clientComplianceRate: number;
    patchDeploymentRate: number;
    securityUpdateCompliance: number;
    criticalUpdateCompliance: number;
    missingSecurityUpdates: number;
    failedInstallations: number;
    compliantClients: number;
    nonCompliantClients: number;
    totalClients: number;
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
  topNonCompliant: ClientSummary[];
}

export interface ActivityLogView extends ActivityLogRecord {
  serverName: string | null;
  computerName: string | null;
}

export interface ActivitySyncOverviewData {
  summary: {
    totalServers: number;
    connectedServers: number;
    failedSyncs: number;
    warningSyncs: number;
    errorEvents: number;
    avgSyncDurationSeconds: number;
    lastSyncAt: string | null;
  };
  serverStatuses: Array<
    SiteServerHealthRow & {
      lastDurationSeconds: number;
      lastUpdatesReceived: number;
      lastNewUpdates: number;
    }
  >;
  syncHistories: Array<SynchronizationHistoryRecord & { serverName: string; siteCode: string }>;
  activityLogs: ActivityLogView[];
  servers: Array<{ id: string; name: string; siteCode: string }>;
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
    canonicalUpdateId?: string;
    kbNumber: string;
    title: string;
    architecture?: string;
    classificationName: string;
    serversCount: number;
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
  apiBaseUrl?: string | null;
  apiKeyEnvRef?: string | null;
  apiKey?: string | null;
  clearApiKey?: boolean;
  serverVersion: string;
  description: string;
  location: string;
  monitoringEnabled: boolean;
  syncIntervalHours: number;
  syncIntervalMinutes?: number;
}

export type UpdateWsusServerInput = Partial<CreateWsusServerInput>;
