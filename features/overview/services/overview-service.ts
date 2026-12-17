import {
  aggregateSnapshotsByDate,
  computeClientSummaries,
  computeSiteServerHealth,
  deduplicateComputers,
  isMandatoryUpdate,
  parseThresholds,
} from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  CentralOverviewData,
  CriticalIssueItem,
  FleetStatMetric,
} from "@/features/overview/types";

export async function getCentralOverviewData(): Promise<CentralOverviewData> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const { duplicateCount } = deduplicateComputers(dataset.computers);

  const clients = computeClientSummaries(dataset, thresholds);
  const siteHealth = computeSiteServerHealth(dataset, thresholds);
  const snapshotSeries = aggregateSnapshotsByDate(dataset);

  const totalClients = clients.length;
  const reportingClients = clients.filter((c) => c.clientStatus === "reporting").length;
  const notReportingClients = totalClients - reportingClients;
  const reportingRate =
    totalClients > 0 ? Number(((reportingClients / totalClients) * 100).toFixed(1)) : 0;

  const compliantClients = clients.filter((c) => c.complianceLevel === "compliant").length;
  const nonCompliantClients = totalClients - compliantClients;
  const clientComplianceRate =
    totalClients > 0 ? Number(((compliantClients / totalClients) * 100).toFixed(1)) : 100;

  const rebootPendingClients = clients.filter((c) => c.rebootRequired).length;
  const failedHosts = clients.filter((c) => c.failedUpdates > 0).length;

  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  let installedPure = 0;
  let installedPendingReboot = 0;
  let neededCount = 0;
  let pendingCount = 0;
  let notApplicableCount = 0;

  for (const st of dataset.computerUpdateStatuses) {
    const upd = updateMap.get(st.updateId);
    if (!upd || !isMandatoryUpdate(upd)) {
      notApplicableCount++;
      continue;
    }
    if (st.installationStatus === "installed") installedPure++;
    else if (st.installationStatus === "installed_pending_reboot") installedPendingReboot++;
    else if (st.installationStatus === "needed") neededCount++;
    else if (st.installationStatus === "pending") pendingCount++;
    else if (st.installationStatus !== "failed") notApplicableCount++;
  }

  const totalInstalled = installedPure + installedPendingReboot;
  const totalFailed = clients.reduce((acc, c) => acc + c.failedUpdates, 0);
  const totalMissingSecurity = clients.reduce(
    (acc, c) => acc + c.missingSecurityUpdates,
    0
  );
  const totalRequired = totalInstalled + neededCount + pendingCount + totalFailed;
  const patchDeploymentRate =
    totalRequired > 0 ? Number(((totalInstalled / totalRequired) * 100).toFixed(1)) : 100;

  const criticalIssues: CriticalIssueItem[] = [];
  const failedSyncServers = siteHealth.filter(
    (s) =>
      s.lastSyncStatus === "failed" ||
      s.connectionStatus === "disconnected" ||
      s.connectionStatus === "degraded"
  );
  if (failedSyncServers.length > 0) {
    const names = failedSyncServers.map((s) => s.name).join(", ");
    criticalIssues.push({
      id: "issue-server-sync",
      severity: "critical",
      title: `${failedSyncServers.length} WSUS Server Issue (${names})`,
      detail:
        failedSyncServers[0].lastSyncError ??
        "Degraded connectivity or failed upstream synchronization.",
      href: `/events?tab=sync&server=${failedSyncServers[0].id}`,
      actionLabel: "Inspect Sync",
    });
  }

  if (totalFailed > 0) {
    criticalIssues.push({
      id: "issue-failed-installs",
      severity: "critical",
      title: `${totalFailed} Failed Patch Installations`,
      detail: `Affecting ${failedHosts} endpoints across ${siteHealth.filter((s) => s.failedInstallations > 0).length} sites.`,
      href: "/updates?status=failed",
      actionLabel: "View Failures",
    });
  }

  if (totalMissingSecurity > 0) {
    criticalIssues.push({
      id: "issue-missing-security",
      severity: "warning",
      title: `${totalMissingSecurity} Missing Security & Critical Patches`,
      detail: `${nonCompliantClients} endpoints currently below ${thresholds.complianceTargetPercent}% compliance SLA.`,
      href: "/clients?compliance=non_compliant",
      actionLabel: "Triage Clients",
    });
  }

  if (notReportingClients > 0) {
    criticalIssues.push({
      id: "issue-not-reporting",
      severity: "warning",
      title: `${notReportingClients} Non-Reporting Endpoints`,
      detail: `${(100 - reportingRate).toFixed(1)}% of fleet is stale, offline, or reporting errors.`,
      href: "/clients?status=not_reporting",
      actionLabel: "Review Hosts",
    });
  }

  const stats: FleetStatMetric[] = [
    {
      id: "reporting-clients",
      label: "Reporting Clients",
      value: `${reportingClients} / ${totalClients}`,
      subValue: `${reportingRate.toFixed(1)}% reporting rate across ${siteHealth.length} sites`,
      status: reportingRate >= 85 ? "success" : reportingRate >= 75 ? "warning" : "danger",
      href: "/clients?status=reporting",
    },
    {
      id: "not-reporting",
      label: "Not Reporting Clients",
      value: String(notReportingClients),
      subValue: `${clients.filter((c) => c.clientStatus === "error").length} errors · ${clients.filter((c) => c.clientStatus === "stale" || c.clientStatus === "never_reported").length} stale/never`,
      status: notReportingClients === 0 ? "success" : notReportingClients <= 20 ? "warning" : "danger",
      href: "/clients?status=not_reporting",
    },
    {
      id: "overall-compliance",
      label: "Overall Compliance",
      value: `${patchDeploymentRate.toFixed(1)}%`,
      subValue: `${compliantClients}/${totalClients} clients (${clientComplianceRate.toFixed(1)}% SLA)`,
      status:
        patchDeploymentRate >= thresholds.complianceTargetPercent
          ? "success"
          : patchDeploymentRate >= thresholds.warningThresholdPercent
            ? "warning"
            : "danger",
      href: "/compliance",
    },
    {
      id: "missing-security",
      label: "Missing Security Updates",
      value: String(totalMissingSecurity),
      subValue: "Mandatory Security & Critical patches needed",
      status: totalMissingSecurity === 0 ? "success" : totalMissingSecurity <= 50 ? "warning" : "danger",
      href: "/updates?classification=security-updates",
    },
    {
      id: "failed-installations",
      label: "Failed Installations",
      value: String(totalFailed),
      subValue: `Across ${failedHosts} endpoints (deduplicated per KB)`,
      status: totalFailed === 0 ? "success" : totalFailed <= 30 ? "warning" : "danger",
      href: "/updates?status=failed",
    },
    {
      id: "pending-reboots",
      label: "Pending Reboots",
      value: String(rebootPendingClients),
      subValue: `${installedPendingReboot} patch statuses awaiting restart`,
      status: rebootPendingClients === 0 ? "success" : "info",
      href: "/clients?reboot=true",
    },
  ];

  const updateInstallationStatus = [
    { status: "Installed", key: "installed", count: installedPure, fill: "var(--chart-1)" },
    {
      status: "Pending Reboot",
      key: "reboot",
      count: installedPendingReboot,
      fill: "var(--chart-2)",
    },
    { status: "Needed", key: "needed", count: neededCount, fill: "var(--chart-3)" },
    { status: "Pending", key: "pending", count: pendingCount, fill: "var(--chart-3)" },
    { status: "Failed", key: "failed", count: totalFailed, fill: "var(--chart-4)" },
    {
      status: "N/A / Optional",
      key: "notApplicable",
      count: notApplicableCount,
      fill: "var(--chart-5)",
    },
  ];

  return {
    criticalIssues,
    stats,
    charts: {
      clientReportingTrend: snapshotSeries.map((s) => ({
        date: s.date,
        reporting: s.reporting,
        notReporting: s.notReporting,
      })),
      complianceTrend: snapshotSeries.map((s) => ({
        date: s.date,
        complianceRate: s.complianceRate,
        target: thresholds.complianceTargetPercent,
      })),
      updateInstallationStatus,
      failedUpdatesTrend: snapshotSeries.map((s) => ({
        date: s.date,
        failedUpdates: s.failedUpdates,
        pendingUpdates: s.pendingUpdates,
      })),
    },
    siteHealth,
    duplicateClientsDetected: duplicateCount,
    generatedAt: new Date().toISOString(),
  };
}
