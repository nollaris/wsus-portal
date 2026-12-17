import { format, parseISO } from "date-fns";
import { getWsusRepository } from "@/lib/repositories";
import type {
  ActivityLogView,
  ClientDetailData,
  ClientSummary,
  ClientUpdateDetail,
  ComplianceBreakdownItem,
  ComplianceLevel,
  ComplianceOverviewData,
  DashboardOverviewData,
  GlobalSearchResult,
  KpiMetric,
  MonitoringThresholds,
  NotificationItem,
  ReportFilter,
  ReportPayload,
  ReportType,
  ServerDetailData,
  ServerHealthSummary,
  SynchronizationOverviewData,
  SystemSettingRecord,
  UpdateDetailData,
  UpdateSummary,
  UpdateTargetClient,
  WsusDataset,
} from "@/types/wsus";

const DEFAULT_THRESHOLDS: MonitoringThresholds = {
  complianceTargetPercent: 90,
  warningThresholdPercent: 80,
  criticalThresholdPercent: 65,
  staleClientDays: 7,
  notReportingHours: 24,
  syncIntervalHours: 12,
  autoApproveSecurityUpdates: true,
  autoApproveCriticalUpdates: true,
  notifyOnSyncFailure: true,
  notifyOnComplianceDrop: true,
  notifyOnClientOffline: true,
  wsusIntegrationMode: "demo",
  wsusServiceEndpoint: "https://wsus-collector.corp.local:8443/api/v1",
  refreshIntervalSeconds: 60,
};

export function parseThresholds(settings: SystemSettingRecord[]): MonitoringThresholds {
  const map = new Map(settings.map((s) => [s.key, s.value]));
  const num = (key: string, fallback: number) => {
    const raw = map.get(key);
    if (!raw) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const bool = (key: string, fallback: boolean) => {
    const raw = map.get(key);
    if (!raw) return fallback;
    return raw === "true";
  };

  const modeRaw = map.get("wsusIntegrationMode");
  const wsusIntegrationMode =
    modeRaw === "powershell" || modeRaw === "wsus-api" || modeRaw === "dotnet-service"
      ? modeRaw
      : "demo";

  return {
    complianceTargetPercent: num("complianceTargetPercent", DEFAULT_THRESHOLDS.complianceTargetPercent),
    warningThresholdPercent: num("warningThresholdPercent", DEFAULT_THRESHOLDS.warningThresholdPercent),
    criticalThresholdPercent: num("criticalThresholdPercent", DEFAULT_THRESHOLDS.criticalThresholdPercent),
    staleClientDays: num("staleClientDays", DEFAULT_THRESHOLDS.staleClientDays),
    notReportingHours: num("notReportingHours", DEFAULT_THRESHOLDS.notReportingHours),
    syncIntervalHours: num("syncIntervalHours", DEFAULT_THRESHOLDS.syncIntervalHours),
    autoApproveSecurityUpdates: bool(
      "autoApproveSecurityUpdates",
      DEFAULT_THRESHOLDS.autoApproveSecurityUpdates
    ),
    autoApproveCriticalUpdates: bool(
      "autoApproveCriticalUpdates",
      DEFAULT_THRESHOLDS.autoApproveCriticalUpdates
    ),
    notifyOnSyncFailure: bool("notifyOnSyncFailure", DEFAULT_THRESHOLDS.notifyOnSyncFailure),
    notifyOnComplianceDrop: bool(
      "notifyOnComplianceDrop",
      DEFAULT_THRESHOLDS.notifyOnComplianceDrop
    ),
    notifyOnClientOffline: bool("notifyOnClientOffline", DEFAULT_THRESHOLDS.notifyOnClientOffline),
    wsusIntegrationMode,
    wsusServiceEndpoint:
      map.get("wsusServiceEndpoint") ?? DEFAULT_THRESHOLDS.wsusServiceEndpoint,
    refreshIntervalSeconds: num("refreshIntervalSeconds", DEFAULT_THRESHOLDS.refreshIntervalSeconds),
  };
}

export function computeComplianceLevel(
  rate: number,
  failedCount: number,
  thresholds: MonitoringThresholds
): ComplianceLevel {
  if (rate >= thresholds.complianceTargetPercent && failedCount <= 1) {
    return "compliant";
  }
  if (rate >= thresholds.warningThresholdPercent) {
    return "warning";
  }
  if (rate >= thresholds.criticalThresholdPercent) {
    return "non_compliant";
  }
  return "critical";
}

function isInstalledStatus(status: string): boolean {
  return status === "installed" || status === "installed_pending_reboot";
}

function isPendingStatus(status: string): boolean {
  return status === "needed" || status === "pending";
}

export function computeServerHealthSummaries(
  dataset: WsusDataset,
  thresholds: MonitoringThresholds
): ServerHealthSummary[] {
  return dataset.servers.map((server) => {
    const clients = dataset.computers.filter((c) => c.serverId === server.id);
    const updates = dataset.updates.filter((u) => u.serverId === server.id);
    const statuses = dataset.computerUpdateStatuses.filter((st) => st.serverId === server.id);

    const reportingClients = clients.filter((c) => c.clientStatus === "reporting").length;
    const notReportingClients = clients.length - reportingClients;
    const rebootRequiredClients = clients.filter((c) => c.rebootRequired).length;

    const failedClientIds = new Set(
      statuses.filter((st) => st.installationStatus === "failed").map((st) => st.computerId)
    );
    const failedClients = clients.filter(
      (c) => c.clientStatus === "error" || failedClientIds.has(c.id)
    ).length;

    const installedCount = statuses.filter((st) =>
      isInstalledStatus(st.installationStatus)
    ).length;
    const pendingUpdates = statuses.filter((st) =>
      isPendingStatus(st.installationStatus)
    ).length;
    const failedUpdates = statuses.filter(
      (st) => st.installationStatus === "failed"
    ).length;

    const requiredTotal = installedCount + pendingUpdates + failedUpdates;
    const complianceRate =
      requiredTotal > 0 ? Number(((installedCount / requiredTotal) * 100).toFixed(1)) : 100;

    return {
      ...server,
      totalClients: clients.length,
      reportingClients,
      notReportingClients,
      failedClients,
      rebootRequiredClients,
      totalUpdates: updates.length,
      approvedUpdates: updates.filter((u) => u.approvalStatus === "approved").length,
      installedCount,
      pendingUpdates,
      failedUpdates,
      complianceRate,
      complianceLevel: computeComplianceLevel(complianceRate, failedUpdates > 5 ? 2 : 0, thresholds),
    };
  });
}

export function computeClientSummaries(
  dataset: WsusDataset,
  thresholds: MonitoringThresholds
): ClientSummary[] {
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const groupMap = new Map(dataset.computerGroups.map((g) => [g.id, g.name]));
  const statusesByClient = new Map<string, typeof dataset.computerUpdateStatuses>();

  for (const st of dataset.computerUpdateStatuses) {
    const arr = statusesByClient.get(st.computerId);
    if (arr) arr.push(st);
    else statusesByClient.set(st.computerId, [st]);
  }

  return dataset.computers.map((comp) => {
    const list = statusesByClient.get(comp.id) ?? [];
    let installedUpdates = 0;
    let missingUpdates = 0;
    let pendingUpdates = 0;
    let failedUpdates = 0;
    let notApplicableUpdates = 0;

    for (const st of list) {
      if (isInstalledStatus(st.installationStatus)) {
        installedUpdates++;
      } else if (st.installationStatus === "needed") {
        missingUpdates++;
      } else if (st.installationStatus === "pending") {
        pendingUpdates++;
      } else if (st.installationStatus === "failed") {
        failedUpdates++;
      } else {
        notApplicableUpdates++;
      }
    }

    const totalMissingOrPending = missingUpdates + pendingUpdates;
    const requiredUpdates = installedUpdates + totalMissingOrPending + failedUpdates;
    const complianceRate =
      requiredUpdates > 0 ? Number(((installedUpdates / requiredUpdates) * 100).toFixed(1)) : 100;

    return {
      ...comp,
      serverName: serverMap.get(comp.serverId) ?? "Unknown",
      groupName: groupMap.get(comp.groupId) ?? "Unassigned",
      installedUpdates,
      missingUpdates: totalMissingOrPending,
      pendingUpdates,
      failedUpdates,
      notApplicableUpdates,
      requiredUpdates,
      complianceRate,
      complianceLevel: computeComplianceLevel(complianceRate, failedUpdates, thresholds),
    };
  });
}

export function computeUpdateSummaries(dataset: WsusDataset): UpdateSummary[] {
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));
  const statusesByUpdate = new Map<string, typeof dataset.computerUpdateStatuses>();

  for (const st of dataset.computerUpdateStatuses) {
    const arr = statusesByUpdate.get(st.updateId);
    if (arr) arr.push(st);
    else statusesByUpdate.set(st.updateId, [st]);
  }

  return dataset.updates.map((upd) => {
    const cls = clsMap.get(upd.classificationId);
    const list = statusesByUpdate.get(upd.id) ?? [];

    let installedCount = 0;
    let neededCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let notApplicableCount = 0;

    for (const st of list) {
      if (isInstalledStatus(st.installationStatus)) {
        installedCount++;
      } else if (st.installationStatus === "needed") {
        neededCount++;
      } else if (st.installationStatus === "pending") {
        pendingCount++;
      } else if (st.installationStatus === "failed") {
        failedCount++;
      } else {
        notApplicableCount++;
      }
    }

    const requiredCount = installedCount + neededCount + pendingCount + failedCount;
    const complianceRate =
      requiredCount > 0 ? Number(((installedCount / requiredCount) * 100).toFixed(1)) : 100;

    let overallInstallationStatus: UpdateSummary["overallInstallationStatus"] = "installed";
    if (requiredCount === 0) {
      overallInstallationStatus = "not_applicable";
    } else if (failedCount > 0) {
      overallInstallationStatus = "failed";
    } else if (neededCount > 0) {
      overallInstallationStatus = "needed";
    } else if (pendingCount > 0) {
      overallInstallationStatus = "pending";
    }

    return {
      ...upd,
      serverName: serverMap.get(upd.serverId) ?? "Unknown",
      classificationName: cls?.name ?? "Updates",
      classificationSlug: cls?.slug ?? "updates",
      requiredCount,
      installedCount,
      neededCount,
      pendingCount,
      failedCount,
      notApplicableCount,
      complianceRate,
      overallInstallationStatus,
    };
  });
}

function aggregateSnapshotsByDate(dataset: WsusDataset) {
  const byDate = new Map<
    string,
    {
      dateIso: string;
      totalClients: number;
      reportingClients: number;
      notReportingClients: number;
      installedUpdates: number;
      pendingUpdates: number;
      failedUpdates: number;
      complianceSum: number;
      serverCount: number;
    }
  >();

  for (const snap of dataset.monitoringSnapshots) {
    const key = snap.snapshotDate.slice(0, 10);
    const existing = byDate.get(key);
    if (existing) {
      existing.totalClients += snap.totalClients;
      existing.reportingClients += snap.reportingClients;
      existing.notReportingClients += snap.notReportingClients;
      existing.installedUpdates += snap.installedUpdates;
      existing.pendingUpdates += snap.pendingUpdates;
      existing.failedUpdates += snap.failedUpdates;
      existing.complianceSum += snap.complianceRate;
      existing.serverCount += 1;
    } else {
      byDate.set(key, {
        dateIso: snap.snapshotDate,
        totalClients: snap.totalClients,
        reportingClients: snap.reportingClients,
        notReportingClients: snap.notReportingClients,
        installedUpdates: snap.installedUpdates,
        pendingUpdates: snap.pendingUpdates,
        failedUpdates: snap.failedUpdates,
        complianceSum: snap.complianceRate,
        serverCount: 1,
      });
    }
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => {
      const req = v.installedUpdates + v.pendingUpdates + v.failedUpdates;
      const complianceRate =
        req > 0
          ? Number(((v.installedUpdates / req) * 100).toFixed(1))
          : Number((v.complianceSum / Math.max(1, v.serverCount)).toFixed(1));
      return {
        date: format(parseISO(v.dateIso), "MMM d"),
        isoDate: v.dateIso.slice(0, 10),
        totalClients: v.totalClients,
        reporting: v.reportingClients,
        notReporting: v.notReportingClients,
        installedUpdates: v.installedUpdates,
        pendingUpdates: v.pendingUpdates,
        failedUpdates: v.failedUpdates,
        complianceRate,
      };
    });
}

export async function getDashboardOverview(serverId?: string): Promise<DashboardOverviewData> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(serverId);
  const thresholds = parseThresholds(dataset.systemSettings);

  const serverHealth = computeServerHealthSummaries(dataset, thresholds);
  const updateSummaries = computeUpdateSummaries(dataset);
  const snapshotSeries = aggregateSnapshotsByDate(dataset);

  const totalServers = dataset.servers.length;
  const connectedServers = dataset.servers.filter(
    (s) => s.connectionStatus === "connected"
  ).length;
  const totalClients = dataset.computers.length;
  const reportingClients = dataset.computers.filter(
    (c) => c.clientStatus === "reporting"
  ).length;
  const notReportingClients = totalClients - reportingClients;
  const approvedUpdates = dataset.updates.filter(
    (u) => u.approvalStatus === "approved"
  ).length;

  let installedCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let notApplicableCount = 0;
  let neededCount = 0;
  let pendingRebootCount = 0;

  for (const st of dataset.computerUpdateStatuses) {
    if (st.installationStatus === "installed") {
      installedCount++;
    } else if (st.installationStatus === "installed_pending_reboot") {
      installedCount++;
      pendingRebootCount++;
    } else if (st.installationStatus === "needed") {
      neededCount++;
      pendingCount++;
    } else if (st.installationStatus === "pending") {
      pendingCount++;
    } else if (st.installationStatus === "failed") {
      failedCount++;
    } else {
      notApplicableCount++;
    }
  }

  const requiredTotal = installedCount + pendingCount + failedCount;
  const overallCompliance =
    requiredTotal > 0 ? Number(((installedCount / requiredTotal) * 100).toFixed(1)) : 100;

  const firstSnap = snapshotSeries[0];
  const prevSnap = snapshotSeries.length >= 2 ? snapshotSeries[snapshotSeries.length - 2] : firstSnap;

  const reportingDelta = prevSnap ? reportingClients - prevSnap.reporting : 0;
  const notReportingDelta = prevSnap ? notReportingClients - prevSnap.notReporting : 0;
  const pendingDelta = prevSnap ? pendingCount - prevSnap.pendingUpdates : 0;
  const failedDelta = prevSnap ? failedCount - prevSnap.failedUpdates : 0;
  const complianceDelta = prevSnap
    ? Number((overallCompliance - prevSnap.complianceRate).toFixed(1))
    : 0;

  const reportingRate =
    totalClients > 0 ? Number(((reportingClients / totalClients) * 100).toFixed(1)) : 0;

  const kpis: KpiMetric[] = [
    {
      id: "total-servers",
      label: "Total WSUS Servers",
      value: totalServers,
      displayValue: String(totalServers),
      delta: connectedServers,
      deltaLabel: `${connectedServers} healthy`,
      trendDirection: connectedServers === totalServers ? "up" : "neutral",
      isPositiveTrend: connectedServers === totalServers,
      status:
        connectedServers === totalServers
          ? "success"
          : connectedServers > 0
            ? "warning"
            : "danger",
      subtitle: `${dataset.servers.filter((s) => s.monitoringEnabled).length} actively monitored`,
      sparkline: snapshotSeries.map(() => totalServers),
    },
    {
      id: "total-clients",
      label: "Total Managed Clients",
      value: totalClients,
      displayValue: totalClients.toLocaleString(),
      delta: totalClients - (firstSnap?.totalClients ?? totalClients),
      deltaLabel: `${dataset.computerGroups.length} target groups`,
      trendDirection: "neutral",
      isPositiveTrend: true,
      status: "info",
      subtitle: `${dataset.computers.filter((c) => c.rebootRequired).length} pending reboot`,
      sparkline: snapshotSeries.map((s) => s.totalClients),
    },
    {
      id: "reporting-clients",
      label: "Reporting Clients",
      value: reportingClients,
      displayValue: reportingClients.toLocaleString(),
      delta: reportingDelta,
      deltaLabel: `${reportingRate}% of fleet`,
      trendDirection: reportingDelta > 0 ? "up" : reportingDelta < 0 ? "down" : "neutral",
      isPositiveTrend: reportingDelta >= 0,
      status: reportingRate >= 85 ? "success" : reportingRate >= 70 ? "warning" : "danger",
      subtitle: `${reportingDelta >= 0 ? "+" : ""}${reportingDelta} vs previous day`,
      sparkline: snapshotSeries.map((s) => s.reporting),
    },
    {
      id: "not-reporting-clients",
      label: "Not Reporting Clients",
      value: notReportingClients,
      displayValue: notReportingClients.toLocaleString(),
      delta: notReportingDelta,
      deltaLabel: `${(100 - reportingRate).toFixed(1)}% offline/stale`,
      trendDirection: notReportingDelta > 0 ? "up" : notReportingDelta < 0 ? "down" : "neutral",
      isPositiveTrend: notReportingDelta <= 0,
      status: notReportingClients === 0 ? "success" : notReportingClients <= 15 ? "warning" : "danger",
      subtitle: `${notReportingDelta >= 0 ? "+" : ""}${notReportingDelta} vs previous day`,
      sparkline: snapshotSeries.map((s) => s.notReporting),
    },
    {
      id: "approved-updates",
      label: "Total Approved Updates",
      value: approvedUpdates,
      displayValue: approvedUpdates.toLocaleString(),
      delta: dataset.updates.length - approvedUpdates,
      deltaLabel: `of ${dataset.updates.length} catalog items`,
      trendDirection: "up",
      isPositiveTrend: true,
      status: "info",
      subtitle: `${dataset.updates.filter((u) => u.approvalStatus === "not_approved").length} awaiting review`,
      sparkline: snapshotSeries.map((s) => Math.round(s.installedUpdates / 20)),
    },
    {
      id: "pending-updates",
      label: "Pending Updates",
      value: pendingCount,
      displayValue: pendingCount.toLocaleString(),
      delta: pendingDelta,
      deltaLabel: `${neededCount} needed / ${pendingRebootCount} reboot`,
      trendDirection: pendingDelta > 0 ? "up" : pendingDelta < 0 ? "down" : "neutral",
      isPositiveTrend: pendingDelta <= 0,
      status: pendingCount > 150 ? "warning" : "info",
      subtitle: `${pendingDelta >= 0 ? "+" : ""}${pendingDelta} vs previous day`,
      sparkline: snapshotSeries.map((s) => s.pendingUpdates),
    },
    {
      id: "failed-updates",
      label: "Failed Updates",
      value: failedCount,
      displayValue: failedCount.toLocaleString(),
      delta: failedDelta,
      deltaLabel: `${failedDelta >= 0 ? "+" : ""}${failedDelta} vs previous day`,
      trendDirection: failedDelta > 0 ? "up" : failedDelta < 0 ? "down" : "neutral",
      isPositiveTrend: failedDelta <= 0,
      status: failedCount === 0 ? "success" : failedCount <= 40 ? "warning" : "danger",
      subtitle: `${dataset.computers.filter((c) => c.clientStatus === "error").length} clients reporting errors`,
      sparkline: snapshotSeries.map((s) => s.failedUpdates),
    },
    {
      id: "overall-compliance",
      label: "Overall Compliance Rate",
      value: overallCompliance,
      displayValue: `${overallCompliance.toFixed(1)}%`,
      delta: complianceDelta,
      deltaLabel: `Target ${thresholds.complianceTargetPercent}%`,
      trendDirection: complianceDelta > 0 ? "up" : complianceDelta < 0 ? "down" : "neutral",
      isPositiveTrend: complianceDelta >= 0,
      status:
        overallCompliance >= thresholds.complianceTargetPercent
          ? "success"
          : overallCompliance >= thresholds.warningThresholdPercent
            ? "warning"
            : "danger",
      subtitle: `${complianceDelta >= 0 ? "+" : ""}${complianceDelta.toFixed(1)}% vs previous day`,
      sparkline: snapshotSeries.map((s) => s.complianceRate),
    },
  ];

  // Chart 2: Update Installation Status distribution
  const updateInstallationStatus = [
    {
      status: "Installed",
      key: "installed",
      count: installedCount - pendingRebootCount,
      fill: "var(--chart-1)",
    },
    {
      status: "Pending Reboot",
      key: "reboot",
      count: pendingRebootCount,
      fill: "var(--chart-2)",
    },
    {
      status: "Needed",
      key: "needed",
      count: neededCount,
      fill: "var(--chart-3)",
    },
    {
      status: "Pending",
      key: "pending",
      count: pendingCount - neededCount,
      fill: "var(--chart-3)",
    },
    {
      status: "Failed",
      key: "failed",
      count: failedCount,
      fill: "var(--chart-4)",
    },
    {
      status: "Not Applicable",
      key: "notApplicable",
      count: notApplicableCount,
      fill: "var(--chart-5)",
    },
  ];

  // Chart 4: Patch Deployment Progress by Classification
  const byClsMap = new Map<
    string,
    { installed: number; pending: number; failed: number }
  >();
  for (const cls of dataset.classifications) {
    byClsMap.set(cls.name, { installed: 0, pending: 0, failed: 0 });
  }
  for (const upd of updateSummaries) {
    const entry = byClsMap.get(upd.classificationName);
    if (entry) {
      entry.installed += upd.installedCount;
      entry.pending += upd.neededCount + upd.pendingCount;
      entry.failed += upd.failedCount;
    }
  }
  const patchDeploymentProgress = [...byClsMap.entries()]
    .map(([classification, counts]) => {
      const req = counts.installed + counts.pending + counts.failed;
      return {
        classification,
        installed: counts.installed,
        pending: counts.pending,
        failed: counts.failed,
        complianceRate: req > 0 ? Number(((counts.installed / req) * 100).toFixed(1)) : 100,
      };
    })
    .filter((item) => item.installed + item.pending + item.failed > 0);

  // Chart 6: Server Synchronization History grouped by day
  const syncByDate = new Map<
    string,
    { dateIso: string; succeeded: number; warning: number; failed: number }
  >();
  for (const sh of dataset.syncHistories) {
    const key = sh.startedAt.slice(0, 10);
    const existing = syncByDate.get(key) ?? {
      dateIso: sh.startedAt,
      succeeded: 0,
      warning: 0,
      failed: 0,
    };
    if (sh.status === "succeeded") existing.succeeded++;
    else if (sh.status === "warning") existing.warning++;
    else if (sh.status === "failed") existing.failed++;
    syncByDate.set(key, existing);
  }
  const serverSyncHistory = [...syncByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([, item]) => ({
      date: format(parseISO(item.dateIso), "MMM d"),
      succeeded: item.succeeded,
      warning: item.warning,
      failed: item.failed,
    }));

  const serverNameMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const compNameMap = new Map(dataset.computers.map((c) => [c.id, c.computerName]));

  const recentLogs = dataset.activityLogs.slice(0, 8).map((log) => ({
    ...log,
    serverName: log.serverId ? serverNameMap.get(log.serverId) ?? null : null,
    computerName: log.computerId ? compNameMap.get(log.computerId) ?? null : null,
  }));

  return {
    kpis,
    charts: {
      clientReportingTrend: snapshotSeries.map((s) => ({
        date: s.date,
        reporting: s.reporting,
        notReporting: s.notReporting,
      })),
      updateInstallationStatus,
      complianceTrend: snapshotSeries.map((s) => ({
        date: s.date,
        complianceRate: s.complianceRate,
        target: thresholds.complianceTargetPercent,
      })),
      patchDeploymentProgress,
      failedUpdatesTrend: snapshotSeries.map((s) => ({
        date: s.date,
        failedUpdates: s.failedUpdates,
        pendingUpdates: s.pendingUpdates,
      })),
      serverSyncHistory,
    },
    serverHealth,
    recentLogs,
    generatedAt: new Date().toISOString(),
  };
}

export async function getServersOverview(): Promise<ServerHealthSummary[]> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  return computeServerHealthSummaries(dataset, thresholds);
}

export async function getServerDetail(id: string): Promise<ServerDetailData | null> {
  const repo = await getWsusRepository();
  const server = await repo.getServerById(id);
  if (!server) return null;

  const dataset = await repo.getFullDataset(id);
  const thresholds = parseThresholds(dataset.systemSettings);
  const [serverSummary] = computeServerHealthSummaries(dataset, thresholds);
  const clients = computeClientSummaries(dataset, thresholds);

  const groups = dataset.computerGroups.map((group) => {
    const groupClients = clients.filter((c) => c.groupId === group.id);
    const req = groupClients.reduce((acc, c) => acc + c.requiredUpdates, 0);
    const inst = groupClients.reduce((acc, c) => acc + c.installedUpdates, 0);
    return {
      ...group,
      clientCount: groupClients.length,
      complianceRate: req > 0 ? Number(((inst / req) * 100).toFixed(1)) : 100,
    };
  });

  return {
    server: serverSummary,
    groups,
    clients,
    syncHistories: dataset.syncHistories,
    activityLogs: dataset.activityLogs.slice(0, 25),
  };
}

export async function getClientsOverview(serverId?: string): Promise<{
  clients: ClientSummary[];
  servers: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string; serverId: string }>;
  operatingSystems: string[];
}> {
  const repo = await getWsusRepository();
  const [allServers, dataset] = await Promise.all([
    repo.getServers(),
    repo.getFullDataset(serverId),
  ]);
  const thresholds = parseThresholds(dataset.systemSettings);
  const clients = computeClientSummaries(dataset, thresholds);
  const operatingSystems = [...new Set(clients.map((c) => c.operatingSystem))].sort();

  return {
    clients,
    servers: allServers.map((s) => ({ id: s.id, name: s.name })),
    groups: dataset.computerGroups.map((g) => ({
      id: g.id,
      name: g.name,
      serverId: g.serverId,
    })),
    operatingSystems,
  };
}

export async function getClientDetail(id: string): Promise<ClientDetailData | null> {
  const repo = await getWsusRepository();
  const computer = await repo.getComputerById(id);
  if (!computer) return null;

  const dataset = await repo.getFullDataset(computer.serverId);
  const thresholds = parseThresholds(dataset.systemSettings);
  const clientSummary = computeClientSummaries(dataset, thresholds).find(
    (c) => c.id === id
  );
  if (!clientSummary) return null;

  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c.name]));

  const updates: ClientUpdateDetail[] = dataset.computerUpdateStatuses
    .filter((st) => st.computerId === id)
    .map((st) => {
      const upd = updateMap.get(st.updateId);
      if (!upd) return null;
      return {
        statusId: st.id,
        updateId: upd.id,
        kbNumber: upd.kbNumber,
        title: upd.title,
        classificationName: clsMap.get(upd.classificationId) ?? "Updates",
        product: upd.product,
        msrcSeverity: upd.msrcSeverity,
        releaseDate: upd.releaseDate,
        approvalStatus: upd.approvalStatus,
        isSuperseded: upd.isSuperseded,
        installationStatus: st.installationStatus,
        installedAt: st.installedAt,
        lastAttemptAt: st.lastAttemptAt,
        errorCode: st.errorCode,
        errorMessage: st.errorMessage,
      };
    })
    .filter((item): item is ClientUpdateDetail => item !== null)
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

  const recentActivity = dataset.activityLogs.filter((l) => l.computerId === id);

  return {
    client: clientSummary,
    updates,
    recentActivity,
  };
}

export async function getUpdatesOverview(serverId?: string): Promise<{
  updates: UpdateSummary[];
  classifications: Array<{ id: string; name: string; slug: string }>;
  servers: Array<{ id: string; name: string }>;
}> {
  const repo = await getWsusRepository();
  const [allServers, dataset] = await Promise.all([
    repo.getServers(),
    repo.getFullDataset(serverId),
  ]);
  const updates = computeUpdateSummaries(dataset);

  return {
    updates,
    classifications: dataset.classifications.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
    })),
    servers: allServers.map((s) => ({ id: s.id, name: s.name })),
  };
}

export async function getUpdateDetail(id: string): Promise<UpdateDetailData | null> {
  const repo = await getWsusRepository();
  const upd = await repo.getUpdateById(id);
  if (!upd) return null;

  const dataset = await repo.getFullDataset(upd.serverId);
  const updateSummary = computeUpdateSummaries(dataset).find((u) => u.id === id);
  if (!updateSummary) return null;

  const compMap = new Map(dataset.computers.map((c) => [c.id, c]));
  const groupMap = new Map(dataset.computerGroups.map((g) => [g.id, g.name]));

  const targets: UpdateTargetClient[] = dataset.computerUpdateStatuses
    .filter((st) => st.updateId === id)
    .map((st) => {
      const comp = compMap.get(st.computerId);
      if (!comp) return null;
      return {
        statusId: st.id,
        computerId: comp.id,
        computerName: comp.computerName,
        ipAddress: comp.ipAddress,
        operatingSystem: comp.operatingSystem,
        groupName: groupMap.get(comp.groupId) ?? "Unassigned",
        clientStatus: comp.clientStatus,
        rebootRequired: comp.rebootRequired,
        installationStatus: st.installationStatus,
        installedAt: st.installedAt,
        lastAttemptAt: st.lastAttemptAt,
        errorCode: st.errorCode,
        errorMessage: st.errorMessage,
      };
    })
    .filter((item): item is UpdateTargetClient => item !== null)
    .sort((a, b) => a.computerName.localeCompare(b.computerName));

  return {
    update: updateSummary,
    targets,
  };
}

export async function getComplianceOverview(
  serverId?: string
): Promise<ComplianceOverviewData> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(serverId);
  const thresholds = parseThresholds(dataset.systemSettings);

  const clients = computeClientSummaries(dataset, thresholds);
  const serverHealth = computeServerHealthSummaries(dataset, thresholds);
  const updateSummaries = computeUpdateSummaries(dataset);
  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));

  let secInstalled = 0;
  let secRequired = 0;
  let missingSecurityUpdates = 0;
  let critInstalled = 0;
  let critRequired = 0;
  let totalInstalled = 0;
  let totalRequired = 0;
  let failedInstallations = 0;

  for (const st of dataset.computerUpdateStatuses) {
    const upd = updateMap.get(st.updateId);
    const clsSlug = upd ? clsMap.get(upd.classificationId)?.slug : undefined;

    const installed = isInstalledStatus(st.installationStatus);
    const pending = isPendingStatus(st.installationStatus);
    const failed = st.installationStatus === "failed";
    const required = installed || pending || failed;

    if (required) {
      totalRequired++;
      if (installed) totalInstalled++;
      if (failed) failedInstallations++;

      if (clsSlug === "security-updates") {
        secRequired++;
        if (installed) secInstalled++;
        else missingSecurityUpdates++;
      }
      if (clsSlug === "critical-updates") {
        critRequired++;
        if (installed) critInstalled++;
      }
    }
  }

  const overallComplianceRate =
    totalRequired > 0 ? Number(((totalInstalled / totalRequired) * 100).toFixed(1)) : 100;
  const securityUpdateCompliance =
    secRequired > 0 ? Number(((secInstalled / secRequired) * 100).toFixed(1)) : 100;
  const criticalUpdateCompliance =
    critRequired > 0 ? Number(((critInstalled / critRequired) * 100).toFixed(1)) : 100;

  const nonCompliantClients = clients.filter(
    (c) => c.complianceLevel === "non_compliant" || c.complianceLevel === "critical"
  ).length;
  const rebootPendingClients = clients.filter((c) => c.rebootRequired).length;

  const byServer: ComplianceBreakdownItem[] = serverHealth.map((s) => {
    const sClients = clients.filter((c) => c.serverId === s.id);
    return {
      name: s.name,
      subLabel: s.location,
      totalClients: s.totalClients,
      compliantClients: sClients.filter((c) => c.complianceLevel === "compliant").length,
      requiredUpdates: s.installedCount + s.pendingUpdates + s.failedUpdates,
      installedUpdates: s.installedCount,
      missingUpdates: s.pendingUpdates,
      failedUpdates: s.failedUpdates,
      complianceRate: s.complianceRate,
      level: s.complianceLevel,
    };
  });

  // By Computer Group (aggregate by group name across selected servers)
  const groupAgg = new Map<string, ClientSummary[]>();
  for (const c of clients) {
    const arr = groupAgg.get(c.groupName) ?? [];
    arr.push(c);
    groupAgg.set(c.groupName, arr);
  }
  const byGroup: ComplianceBreakdownItem[] = [...groupAgg.entries()].map(([name, list]) => {
    const inst = list.reduce((a, c) => a + c.installedUpdates, 0);
    const miss = list.reduce((a, c) => a + c.missingUpdates, 0);
    const fail = list.reduce((a, c) => a + c.failedUpdates, 0);
    const req = inst + miss + fail;
    const rate = req > 0 ? Number(((inst / req) * 100).toFixed(1)) : 100;
    return {
      name,
      totalClients: list.length,
      compliantClients: list.filter((c) => c.complianceLevel === "compliant").length,
      requiredUpdates: req,
      installedUpdates: inst,
      missingUpdates: miss,
      failedUpdates: fail,
      complianceRate: rate,
      level: computeComplianceLevel(rate, fail > 10 ? 2 : 0, thresholds),
    };
  });

  // By Operating System
  const osAgg = new Map<string, ClientSummary[]>();
  for (const c of clients) {
    const arr = osAgg.get(c.operatingSystem) ?? [];
    arr.push(c);
    osAgg.set(c.operatingSystem, arr);
  }
  const byOs: ComplianceBreakdownItem[] = [...osAgg.entries()].map(([name, list]) => {
    const inst = list.reduce((a, c) => a + c.installedUpdates, 0);
    const miss = list.reduce((a, c) => a + c.missingUpdates, 0);
    const fail = list.reduce((a, c) => a + c.failedUpdates, 0);
    const req = inst + miss + fail;
    const rate = req > 0 ? Number(((inst / req) * 100).toFixed(1)) : 100;
    return {
      name,
      totalClients: list.length,
      compliantClients: list.filter((c) => c.complianceLevel === "compliant").length,
      requiredUpdates: req,
      installedUpdates: inst,
      missingUpdates: miss,
      failedUpdates: fail,
      complianceRate: rate,
      level: computeComplianceLevel(rate, fail > 10 ? 2 : 0, thresholds),
    };
  });

  // By Classification
  const clsAgg = new Map<string, { inst: number; miss: number; fail: number }>();
  for (const u of updateSummaries) {
    const cur = clsAgg.get(u.classificationName) ?? { inst: 0, miss: 0, fail: 0 };
    cur.inst += u.installedCount;
    cur.miss += u.neededCount + u.pendingCount;
    cur.fail += u.failedCount;
    clsAgg.set(u.classificationName, cur);
  }
  const byClassification: ComplianceBreakdownItem[] = [...clsAgg.entries()].map(
    ([name, val]) => {
      const req = val.inst + val.miss + val.fail;
      const rate = req > 0 ? Number(((val.inst / req) * 100).toFixed(1)) : 100;
      return {
        name,
        totalClients: clients.length,
        compliantClients: clients.filter((c) => c.complianceLevel === "compliant").length,
        requiredUpdates: req,
        installedUpdates: val.inst,
        missingUpdates: val.miss,
        failedUpdates: val.fail,
        complianceRate: rate,
        level: computeComplianceLevel(rate, val.fail > 10 ? 2 : 0, thresholds),
      };
    }
  );

  const snapSeries = aggregateSnapshotsByDate(dataset);
  const secOffset = Number((securityUpdateCompliance - overallComplianceRate).toFixed(1));
  const trend = snapSeries.map((s) => ({
    date: s.date,
    overall: s.complianceRate,
    security: Number(Math.max(40, Math.min(100, s.complianceRate + secOffset)).toFixed(1)),
    target: thresholds.complianceTargetPercent,
  }));

  return {
    summary: {
      overallComplianceRate,
      securityUpdateCompliance,
      criticalUpdateCompliance,
      missingSecurityUpdates,
      failedInstallations,
      nonCompliantClients,
      rebootPendingClients,
    },
    byServer,
    byGroup,
    byOs,
    byClassification,
    trend,
    clients,
  };
}

export async function getSynchronizationOverview(
  serverId?: string
): Promise<SynchronizationOverviewData> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(serverId);
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));

  const histories = [...dataset.syncHistories]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((sh) => ({
      ...sh,
      serverName: serverMap.get(sh.serverId) ?? "Unknown",
    }));

  const succeededCount = histories.filter((h) => h.status === "succeeded").length;
  const warningCount = histories.filter((h) => h.status === "warning").length;
  const failedCount = histories.filter((h) => h.status === "failed").length;
  const avgDurationSeconds =
    histories.length > 0
      ? Math.round(
          histories.reduce((acc, h) => acc + h.durationSeconds, 0) / histories.length
        )
      : 0;
  const totalNewUpdates = histories.reduce((acc, h) => acc + h.newUpdates, 0);

  const latestSyncDates = dataset.servers
    .map((s) => s.lastSyncAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .reverse();
  const nextSyncDates = dataset.servers
    .map((s) => s.nextScheduledSyncAt)
    .filter((d): d is string => Boolean(d))
    .sort();

  const servers = dataset.servers.map((srv) => {
    const latest = histories.find((h) => h.serverId === srv.id);
    return {
      ...srv,
      lastDurationSeconds: latest?.durationSeconds ?? 0,
      lastUpdatesReceived: latest?.updatesReceived ?? 0,
      lastNewUpdates: latest?.newUpdates ?? 0,
      lastErrorMessage: latest?.errorMessage ?? null,
    };
  });

  return {
    summary: {
      totalSyncs: histories.length,
      succeededCount,
      warningCount,
      failedCount,
      avgDurationSeconds,
      totalNewUpdates,
      lastSyncAt: latestSyncDates[0] ?? null,
      nextScheduledSyncAt: nextSyncDates[0] ?? null,
    },
    servers,
    histories,
  };
}

export async function getActivityLogs(serverId?: string): Promise<{
  logs: ActivityLogView[];
  servers: Array<{ id: string; name: string }>;
}> {
  const repo = await getWsusRepository();
  const [allServers, dataset] = await Promise.all([
    repo.getServers(),
    repo.getFullDataset(serverId),
  ]);
  const serverMap = new Map(allServers.map((s) => [s.id, s.name]));
  const compMap = new Map(dataset.computers.map((c) => [c.id, c.computerName]));

  const logs: ActivityLogView[] = dataset.activityLogs
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((l) => ({
      ...l,
      serverName: l.serverId ? serverMap.get(l.serverId) ?? null : null,
      computerName: l.computerId ? compMap.get(l.computerId) ?? null : null,
    }));

  return {
    logs,
    servers: allServers.map((s) => ({ id: s.id, name: s.name })),
  };
}

export async function getNotifications(serverId?: string): Promise<NotificationItem[]> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(serverId);
  const thresholds = parseThresholds(dataset.systemSettings);
  const serverHealth = computeServerHealthSummaries(dataset, thresholds);
  const notifications: NotificationItem[] = [];

  for (const srv of serverHealth) {
    if (srv.connectionStatus === "disconnected" || srv.connectionStatus === "degraded") {
      notifications.push({
        id: `srv-conn-${srv.id}`,
        title: `${srv.name} ${srv.connectionStatus === "disconnected" ? "Unreachable" : "Degraded"}`,
        description: `${srv.location} — ${srv.failedUpdates} failed updates, ${srv.notReportingClients} non-reporting clients.`,
        severity: srv.connectionStatus === "disconnected" ? "error" : "warning",
        timestamp: srv.lastConnectedAt ?? srv.updatedAt,
        href: `/servers/${srv.id}`,
        serverName: srv.name,
      });
    }
    if (srv.lastSyncStatus === "failed") {
      notifications.push({
        id: `srv-sync-${srv.id}`,
        title: `Synchronization Failed on ${srv.name}`,
        description: "Last catalog sync returned an error. Review sync logs.",
        severity: "error",
        timestamp: srv.lastSyncAt ?? srv.updatedAt,
        href: "/synchronization",
        serverName: srv.name,
      });
    }
    if (srv.complianceRate < thresholds.warningThresholdPercent) {
      notifications.push({
        id: `srv-comp-${srv.id}`,
        title: `Low Compliance on ${srv.name} (${srv.complianceRate}%)`,
        description: `Below ${thresholds.warningThresholdPercent}% warning threshold.`,
        severity: "warning",
        timestamp: srv.updatedAt,
        href: "/compliance",
        serverName: srv.name,
      });
    }
  }

  const rebootCount = dataset.computers.filter((c) => c.rebootRequired).length;
  if (rebootCount > 0) {
    notifications.push({
      id: "fleet-reboot-pending",
      title: `${rebootCount} Endpoints Require Reboot`,
      description: "Patches installed and awaiting system restart to complete compliance.",
      severity: "info",
      timestamp: new Date().toISOString(),
      href: "/clients?reboot=true",
    });
  }

  return notifications.slice(0, 10);
}

export async function globalSearch(
  query: string,
  serverId?: string
): Promise<GlobalSearchResult> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return { servers: [], clients: [], updates: [] };
  }

  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(serverId);
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c.name]));

  const servers = dataset.servers
    .filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.hostname.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.ipAddress.includes(q)
    )
    .slice(0, 5)
    .map((s) => ({
      id: s.id,
      name: s.name,
      location: s.location,
      status: s.connectionStatus,
    }));

  const clients = dataset.computers
    .filter(
      (c) =>
        c.computerName.toLowerCase().includes(q) ||
        c.ipAddress.includes(q) ||
        c.operatingSystem.toLowerCase().includes(q)
    )
    .slice(0, 6)
    .map((c) => ({
      id: c.id,
      computerName: c.computerName,
      ipAddress: c.ipAddress,
      operatingSystem: c.operatingSystem,
      serverName: serverMap.get(c.serverId) ?? "Unknown",
    }));

  const updates = dataset.updates
    .filter(
      (u) =>
        u.kbNumber.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        u.product.toLowerCase().includes(q)
    )
    .slice(0, 6)
    .map((u) => ({
      id: u.id,
      kbNumber: u.kbNumber,
      title: u.title,
      classificationName: clsMap.get(u.classificationId) ?? "Updates",
      serverName: serverMap.get(u.serverId) ?? "Unknown",
    }));

  return { servers, clients, updates };
}

export async function getReportData(
  reportType: ReportType,
  filters: ReportFilter = {}
): Promise<ReportPayload> {
  const repo = await getWsusRepository();
  const dataset = await repo.getFullDataset(
    filters.serverId && filters.serverId !== "all" ? filters.serverId : undefined
  );
  const thresholds = parseThresholds(dataset.systemSettings);

  let clients = computeClientSummaries(dataset, thresholds);
  if (filters.groupId && filters.groupId !== "all") {
    const selectedGroup = dataset.computerGroups.find(
      (g) => g.id === filters.groupId || g.name === filters.groupId
    );
    if (selectedGroup) {
      clients = clients.filter(
        (c) => c.groupId === selectedGroup.id || c.groupName === selectedGroup.name
      );
    }
  }

  const clientIds = new Set(clients.map((c) => c.id));
  const fromMs = filters.fromDate ? Date.parse(filters.fromDate) : null;
  const toMs = filters.toDate ? Date.parse(filters.toDate) + 86_399_999 : null;
  const withinDate = (iso: string | null) => {
    if (!iso) return true;
    const ms = Date.parse(iso);
    if (fromMs !== null && Number.isFinite(fromMs) && ms < fromMs) return false;
    if (toMs !== null && Number.isFinite(toMs) && ms > toMs) return false;
    return true;
  };

  const generatedAt = new Date().toISOString();
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const compMap = new Map(clients.map((c) => [c.id, c]));
  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));

  switch (reportType) {
    case "client-status": {
      const filtered = clients.filter((c) => withinDate(c.lastStatusReportAt));
      const reporting = filtered.filter((c) => c.clientStatus === "reporting").length;
      const rebootReq = filtered.filter((c) => c.rebootRequired).length;
      const statusCounts = new Map<string, number>();
      for (const c of filtered) {
        statusCounts.set(c.clientStatus, (statusCounts.get(c.clientStatus) ?? 0) + 1);
      }

      return {
        type: reportType,
        title: "Client Status Report",
        description: "Comprehensive inventory of Windows endpoints, reporting health, and reboot requirements.",
        generatedAt,
        summary: [
          { label: "Total Endpoints", value: String(filtered.length) },
          { label: "Reporting", value: String(reporting) },
          { label: "Non-Reporting / Stale", value: String(filtered.length - reporting) },
          { label: "Reboot Pending", value: String(rebootReq) },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "ipAddress", label: "IP Address" },
          { key: "operatingSystem", label: "Operating System" },
          { key: "computerGroup", label: "Computer Group" },
          { key: "clientStatus", label: "Client Status" },
          { key: "rebootRequired", label: "Reboot Required" },
          { key: "lastReport", label: "Last Status Report" },
        ],
        rows: filtered.map((c) => ({
          computerName: c.computerName,
          wsusServer: c.serverName,
          ipAddress: c.ipAddress,
          operatingSystem: c.operatingSystem,
          computerGroup: c.groupName,
          clientStatus: c.clientStatus,
          rebootRequired: c.rebootRequired ? "Yes" : "No",
          lastReport: c.lastStatusReportAt ? c.lastStatusReportAt.slice(0, 16).replace("T", " ") : "Never",
        })),
        chartData: [...statusCounts.entries()].map(([label, primary]) => ({
          label,
          primary,
        })),
        chartLabels: { primary: "Clients" },
      };
    }

    case "update-compliance": {
      const avg =
        clients.length > 0
          ? (clients.reduce((a, c) => a + c.complianceRate, 0) / clients.length).toFixed(1)
          : "100.0";
      const compliant = clients.filter((c) => c.complianceLevel === "compliant").length;
      const critical = clients.filter((c) => c.complianceLevel === "critical").length;

      const bySrv = computeServerHealthSummaries(dataset, thresholds);

      return {
        type: reportType,
        title: "Update Compliance Report",
        description: "Endpoint-level patch compliance scores, installed vs missing counts, and SLA status.",
        generatedAt,
        summary: [
          { label: "Evaluated Clients", value: String(clients.length) },
          { label: "Average Compliance", value: `${avg}%` },
          { label: "Compliant Endpoints", value: String(compliant) },
          { label: "Critical Endpoints", value: String(critical) },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "operatingSystem", label: "Operating System" },
          { key: "requiredUpdates", label: "Required" },
          { key: "installedUpdates", label: "Installed" },
          { key: "missingUpdates", label: "Missing" },
          { key: "failedUpdates", label: "Failed" },
          { key: "complianceRate", label: "Compliance %" },
          { key: "complianceLevel", label: "Status" },
        ],
        rows: clients.map((c) => ({
          computerName: c.computerName,
          wsusServer: c.serverName,
          operatingSystem: c.operatingSystem,
          requiredUpdates: c.requiredUpdates,
          installedUpdates: c.installedUpdates,
          missingUpdates: c.missingUpdates,
          failedUpdates: c.failedUpdates,
          complianceRate: `${c.complianceRate.toFixed(1)}%`,
          complianceLevel: c.complianceLevel,
        })),
        chartData: bySrv.map((s) => ({
          label: s.name,
          primary: s.complianceRate,
        })),
        chartLabels: { primary: "Compliance %" },
      };
    }

    case "missing-security-updates": {
      const missingRows = dataset.computerUpdateStatuses
        .filter((st) => {
          if (!clientIds.has(st.computerId)) return false;
          if (!isPendingStatus(st.installationStatus) && st.installationStatus !== "failed") {
            return false;
          }
          const upd = updateMap.get(st.updateId);
          if (!upd || !withinDate(upd.releaseDate)) return false;
          const cls = clsMap.get(upd.classificationId);
          return cls?.slug === "security-updates" || cls?.slug === "critical-updates";
        })
        .map((st) => {
          const comp = compMap.get(st.computerId);
          const upd = updateMap.get(st.updateId);
          const cls = upd ? clsMap.get(upd.classificationId) : undefined;
          return {
            computerName: comp?.computerName ?? "Unknown",
            wsusServer: comp?.serverName ?? "Unknown",
            computerGroup: comp?.groupName ?? "Unassigned",
            kbNumber: upd?.kbNumber ?? "Unknown",
            title: upd?.title ?? "Unknown",
            classification: cls?.name ?? "Security Updates",
            severity: upd?.msrcSeverity ?? "Unspecified",
            status: st.installationStatus,
            releaseDate: upd?.releaseDate.slice(0, 10) ?? "",
          };
        });

      const byKb = new Map<string, number>();
      for (const r of missingRows) {
        byKb.set(r.kbNumber, (byKb.get(r.kbNumber) ?? 0) + 1);
      }

      return {
        type: reportType,
        title: "Missing Security Updates Report",
        description: "Outstanding Security and Critical patches required across managed endpoints.",
        generatedAt,
        summary: [
          { label: "Missing Instances", value: String(missingRows.length) },
          {
            label: "Critical Severity",
            value: String(missingRows.filter((r) => r.severity === "Critical").length),
          },
          {
            label: "Unique KB Packages",
            value: String(new Set(missingRows.map((r) => r.kbNumber)).size),
          },
          {
            label: "Affected Clients",
            value: String(new Set(missingRows.map((r) => r.computerName)).size),
          },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "computerGroup", label: "Group" },
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Update Title" },
          { key: "classification", label: "Classification" },
          { key: "severity", label: "Severity" },
          { key: "status", label: "Status" },
          { key: "releaseDate", label: "Release Date" },
        ],
        rows: missingRows,
        chartData: [...byKb.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([label, primary]) => ({ label, primary })),
        chartLabels: { primary: "Affected Endpoints" },
      };
    }

    case "failed-updates": {
      const failedRows = dataset.computerUpdateStatuses
        .filter(
          (st) =>
            clientIds.has(st.computerId) &&
            st.installationStatus === "failed" &&
            withinDate(st.lastAttemptAt)
        )
        .map((st) => {
          const comp = compMap.get(st.computerId);
          const upd = updateMap.get(st.updateId);
          return {
            computerName: comp?.computerName ?? "Unknown",
            wsusServer: comp?.serverName ?? "Unknown",
            operatingSystem: comp?.operatingSystem ?? "Unknown",
            kbNumber: upd?.kbNumber ?? "Unknown",
            title: upd?.title ?? "Unknown",
            errorCode: st.errorCode ?? "0x800F081F",
            errorMessage: st.errorMessage ?? "Installation failed",
            lastAttempt: st.lastAttemptAt
              ? st.lastAttemptAt.slice(0, 16).replace("T", " ")
              : "Unknown",
          };
        });

      const byError = new Map<string, number>();
      for (const r of failedRows) {
        byError.set(r.errorCode, (byError.get(r.errorCode) ?? 0) + 1);
      }

      return {
        type: reportType,
        title: "Failed Update Report",
        description: "Detailed breakdown of failed patch installations with Windows Update HRESULT error codes.",
        generatedAt,
        summary: [
          { label: "Total Failures", value: String(failedRows.length) },
          {
            label: "Affected Endpoints",
            value: String(new Set(failedRows.map((r) => r.computerName)).size),
          },
          {
            label: "Distinct Error Codes",
            value: String(byError.size),
          },
          {
            label: "Unique KBs Failing",
            value: String(new Set(failedRows.map((r) => r.kbNumber)).size),
          },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "operatingSystem", label: "OS" },
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Update Title" },
          { key: "errorCode", label: "Error Code" },
          { key: "errorMessage", label: "Error Details" },
          { key: "lastAttempt", label: "Last Attempt" },
        ],
        rows: failedRows,
        chartData: [...byError.entries()].map(([label, primary]) => ({ label, primary })),
        chartLabels: { primary: "Failures" },
      };
    }

    case "non-reporting-clients": {
      const nonReporting = clients.filter((c) => c.clientStatus !== "reporting");
      const bySrv = new Map<string, number>();
      for (const c of nonReporting) {
        bySrv.set(c.serverName, (bySrv.get(c.serverName) ?? 0) + 1);
      }

      return {
        type: reportType,
        title: "Non-Reporting Client Report",
        description: "Endpoints that are Not Reporting, Stale, Never Reported, or in an Error state.",
        generatedAt,
        summary: [
          { label: "Non-Reporting Total", value: String(nonReporting.length) },
          {
            label: "Not Reporting",
            value: String(nonReporting.filter((c) => c.clientStatus === "not_reporting").length),
          },
          {
            label: "Stale / Never",
            value: String(
              nonReporting.filter(
                (c) => c.clientStatus === "stale" || c.clientStatus === "never_reported"
              ).length
            ),
          },
          {
            label: "Client Errors",
            value: String(nonReporting.filter((c) => c.clientStatus === "error").length),
          },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "ipAddress", label: "IP Address" },
          { key: "computerGroup", label: "Group" },
          { key: "operatingSystem", label: "Operating System" },
          { key: "clientStatus", label: "Status" },
          { key: "lastContact", label: "Last Contact" },
          { key: "lastReport", label: "Last Status Report" },
        ],
        rows: nonReporting.map((c) => ({
          computerName: c.computerName,
          wsusServer: c.serverName,
          ipAddress: c.ipAddress,
          computerGroup: c.groupName,
          operatingSystem: c.operatingSystem,
          clientStatus: c.clientStatus,
          lastContact: c.lastContactAt ? c.lastContactAt.slice(0, 16).replace("T", " ") : "Never",
          lastReport: c.lastStatusReportAt
            ? c.lastStatusReportAt.slice(0, 16).replace("T", " ")
            : "Never",
        })),
        chartData: [...bySrv.entries()].map(([label, primary]) => ({ label, primary })),
        chartLabels: { primary: "Non-Reporting Clients" },
      };
    }

    case "wsus-server-health": {
      const servers = computeServerHealthSummaries(dataset, thresholds);
      const healthy = servers.filter((s) => s.connectionStatus === "connected").length;
      const avgComp =
        servers.length > 0
          ? (servers.reduce((a, s) => a + s.complianceRate, 0) / servers.length).toFixed(1)
          : "100.0";

      return {
        type: reportType,
        title: "WSUS Server Health Report",
        description: "Multi-server WSUS infrastructure health, sync status, client load, and compliance.",
        generatedAt,
        summary: [
          { label: "Total Servers", value: String(servers.length) },
          { label: "Healthy Servers", value: String(healthy) },
          { label: "Average Compliance", value: `${avgComp}%` },
          {
            label: "Total Managed Clients",
            value: String(servers.reduce((a, s) => a + s.totalClients, 0)),
          },
        ],
        columns: [
          { key: "name", label: "Server Name" },
          { key: "location", label: "Location" },
          { key: "connectionStatus", label: "Connection" },
          { key: "lastSyncStatus", label: "Last Sync" },
          { key: "totalClients", label: "Clients" },
          { key: "reportingClients", label: "Reporting" },
          { key: "pendingUpdates", label: "Pending" },
          { key: "failedUpdates", label: "Failed" },
          { key: "complianceRate", label: "Compliance %" },
        ],
        rows: servers.map((s) => ({
          name: s.name,
          location: s.location,
          connectionStatus: s.connectionStatus,
          lastSyncStatus: s.lastSyncStatus,
          totalClients: s.totalClients,
          reportingClients: s.reportingClients,
          pendingUpdates: s.pendingUpdates,
          failedUpdates: s.failedUpdates,
          complianceRate: `${s.complianceRate.toFixed(1)}%`,
        })),
        chartData: servers.map((s) => ({
          label: s.name,
          primary: s.complianceRate,
          secondary: s.totalClients,
        })),
        chartLabels: { primary: "Compliance %", secondary: "Managed Clients" },
      };
    }

    case "patch-deployment":
    default: {
      const updates = computeUpdateSummaries(dataset).filter((u) => withinDate(u.releaseDate));
      const approved = updates.filter((u) => u.approvalStatus === "approved").length;
      const totalInstalled = updates.reduce((a, u) => a + u.installedCount, 0);
      const totalFailed = updates.reduce((a, u) => a + u.failedCount, 0);

      const byCls = new Map<string, { installed: number; pending: number }>();
      for (const u of updates) {
        const cur = byCls.get(u.classificationName) ?? { installed: 0, pending: 0 };
        cur.installed += u.installedCount;
        cur.pending += u.neededCount + u.pendingCount;
        byCls.set(u.classificationName, cur);
      }

      return {
        type: "patch-deployment",
        title: "Patch Deployment Report",
        description: "Catalog rollout progress per KB update across approvals, installations, and failures.",
        generatedAt,
        summary: [
          { label: "Total Updates", value: String(updates.length) },
          { label: "Approved Updates", value: String(approved) },
          { label: "Total Installations", value: totalInstalled.toLocaleString() },
          { label: "Total Failures", value: totalFailed.toLocaleString() },
        ],
        columns: [
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Title" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "classification", label: "Classification" },
          { key: "approvalStatus", label: "Approval" },
          { key: "installedCount", label: "Installed" },
          { key: "neededCount", label: "Needed" },
          { key: "failedCount", label: "Failed" },
          { key: "complianceRate", label: "Deployment %" },
        ],
        rows: updates.map((u) => ({
          kbNumber: u.kbNumber,
          title: u.title,
          wsusServer: serverMap.get(u.serverId) ?? u.serverName,
          classification: u.classificationName,
          approvalStatus: u.approvalStatus,
          installedCount: u.installedCount,
          neededCount: u.neededCount,
          failedCount: u.failedCount,
          complianceRate: `${u.complianceRate.toFixed(1)}%`,
        })),
        chartData: [...byCls.entries()].map(([label, v]) => ({
          label,
          primary: v.installed,
          secondary: v.pending,
        })),
        chartLabels: { primary: "Installed", secondary: "Pending" },
      };
    }
  }
}

export async function getSettingsData(): Promise<{
  thresholds: MonitoringThresholds;
  settings: SystemSettingRecord[];
}> {
  const repo = await getWsusRepository();
  const settings = await repo.getSettings();
  return {
    thresholds: parseThresholds(settings),
    settings,
  };
}
