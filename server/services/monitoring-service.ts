import {
  aggregateUpdatesByKb,
  computeClientSummaries,
  computeSiteServerHealth,
  deduplicateComputers,
  isMandatoryUpdate,
  isPendingStatus,
  parseThresholds,
} from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  GlobalSearchResult,
  NotificationItem,
  ReportFilter,
  ReportPayload,
  ReportType,
} from "@/types/wsus";

export async function getHeaderNotifications(): Promise<NotificationItem[]> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const siteHealth = computeSiteServerHealth(dataset, thresholds);
  const notifications: NotificationItem[] = [];

  for (const srv of siteHealth) {
    if (srv.connectionStatus === "disconnected" || srv.connectionStatus === "degraded") {
      notifications.push({
        id: `srv-conn-${srv.id}`,
        title: `${srv.name} ${srv.connectionStatus === "disconnected" ? "Unreachable" : "Degraded"}`,
        description: `${srv.location} — ${srv.failedInstallations} failed updates, ${srv.notReportingClients} non-reporting clients.`,
        severity: srv.connectionStatus === "disconnected" ? "error" : "warning",
        timestamp: srv.lastConnectedAt ?? srv.updatedAt,
        href: `/events?tab=sync&server=${srv.id}`,
        serverName: srv.name,
      });
    }
    if (srv.lastSyncStatus === "failed") {
      notifications.push({
        id: `srv-sync-${srv.id}`,
        title: `Sync Failed on ${srv.name}`,
        description: srv.lastSyncError ?? "Last catalog sync returned an error.",
        severity: "error",
        timestamp: srv.lastSyncAt ?? srv.updatedAt,
        href: `/events?tab=sync&server=${srv.id}`,
        serverName: srv.name,
      });
    }
    if (srv.patchDeploymentRate < thresholds.warningThresholdPercent) {
      notifications.push({
        id: `srv-comp-${srv.id}`,
        title: `Low Compliance on ${srv.name} (${srv.patchDeploymentRate}%)`,
        description: `Below ${thresholds.warningThresholdPercent}% warning threshold.`,
        severity: "warning",
        timestamp: srv.updatedAt,
        href: `/clients?server=${srv.id}&compliance=non_compliant`,
        serverName: srv.name,
      });
    }
  }

  const { canonicalComputers } = deduplicateComputers(dataset.computers);
  const rebootCount = canonicalComputers.filter((c) => c.rebootRequired).length;
  if (rebootCount > 0) {
    notifications.push({
      id: "fleet-reboot-pending",
      title: `${rebootCount} Endpoints Require Reboot`,
      description: "Patches installed and awaiting system restart to finalize compliance.",
      severity: "info",
      timestamp: new Date().toISOString(),
      href: "/clients?reboot=true",
    });
  }

  return notifications.slice(0, 10);
}

export async function globalSearch(query: string): Promise<GlobalSearchResult> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return { servers: [], clients: [], updates: [] };
  }

  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const clients = computeClientSummaries(dataset, thresholds);
  const updates = aggregateUpdatesByKb(dataset);

  return {
    servers: dataset.servers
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
      })),
    clients: clients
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
        serverName: c.serverName,
      })),
    updates: updates
      .filter(
        (u) =>
          u.kbNumber.toLowerCase().includes(q) ||
          u.title.toLowerCase().includes(q) ||
          u.product.toLowerCase().includes(q)
      )
      .slice(0, 6)
      .map((u) => ({
        canonicalUpdateId: u.canonicalUpdateId,
        kbNumber: u.kbNumber,
        title: u.title,
        architecture: u.architecture,
        classificationName: u.classificationName,
        serversCount: u.serversCount,
      })),
  };
}

export async function getReportData(
  reportType: ReportType,
  filters: ReportFilter = {}
): Promise<ReportPayload> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);

  let clients = computeClientSummaries(dataset, thresholds);
  if (filters.serverId && filters.serverId !== "all") {
    clients = clients.filter((c) => c.serverId === filters.serverId);
  }
  if (filters.groupId && filters.groupId !== "all") {
    clients = clients.filter(
      (c) =>
        c.groupId === filters.groupId ||
        c.groupName === filters.groupId ||
        (c.groupNames ?? []).includes(filters.groupId!)
    );
  }

  const clientIds = new Set(clients.map((c) => c.id));
  const generatedAt = new Date().toISOString();
  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));
  const compMap = new Map(clients.map((c) => [c.id, c]));

  switch (reportType) {
    case "client-status": {
      const reporting = clients.filter((c) => c.clientStatus === "reporting").length;
      const rebootReq = clients.filter((c) => c.rebootRequired).length;
      return {
        type: reportType,
        title: "Client Status Report",
        description: "Centralized inventory of Windows endpoints across all WSUS sites.",
        generatedAt,
        summary: [
          { label: "Total Endpoints", value: String(clients.length) },
          { label: "Reporting", value: String(reporting) },
          { label: "Not Reporting", value: String(clients.length - reporting) },
          { label: "Reboot Pending", value: String(rebootReq) },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "siteCode", label: "Site" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "ipAddress", label: "IP Address" },
          { key: "operatingSystem", label: "Operating System" },
          { key: "computerGroup", label: "Computer Group" },
          { key: "clientStatus", label: "Client Status" },
          { key: "rebootRequired", label: "Reboot Required" },
          { key: "lastReport", label: "Last Status Report" },
        ],
        rows: clients.map((c) => ({
          computerName: c.computerName,
          siteCode: c.siteCode || "-",
          wsusServer: c.serverName,
          ipAddress: c.ipAddress,
          operatingSystem: c.operatingSystem,
          computerGroup: c.groupNames?.length ? c.groupNames.join(", ") : "-",
          clientStatus: c.clientStatus,
          rebootRequired: c.rebootRequired ? "Yes" : "No",
          lastReport: c.lastStatusReportAt
            ? c.lastStatusReportAt.slice(0, 16).replace("T", " ")
            : "Never",
        })),
        chartData: [],
        chartLabels: { primary: "Clients" },
      };
    }

    case "update-compliance": {
      const totalInstalled = clients.reduce((a, c) => a + c.installedUpdates, 0);
      const totalRequired = clients.reduce((a, c) => a + c.requiredUpdates, 0);
      const weightedRate =
        totalRequired > 0 ? ((totalInstalled / totalRequired) * 100).toFixed(1) : "100.0";
      const compliant = clients.filter((c) => c.complianceLevel === "compliant").length;
      const clientSlaRate =
        clients.length > 0 ? ((compliant / clients.length) * 100).toFixed(1) : "100.0";

      return {
        type: reportType,
        title: "Update Compliance Report",
        description: "Weighted patch compliance across all endpoints and WSUS sites.",
        generatedAt,
        summary: [
          { label: "Evaluated Clients", value: String(clients.length) },
          { label: "Weighted Patch Compliance", value: `${weightedRate}%` },
          { label: "Client SLA Compliance", value: `${clientSlaRate}%` },
          { label: "Compliant Endpoints", value: String(compliant) },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "siteCode", label: "Site" },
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
          siteCode: c.siteCode || "-",
          wsusServer: c.serverName,
          operatingSystem: c.operatingSystem,
          requiredUpdates: c.requiredUpdates,
          installedUpdates: c.installedUpdates,
          missingUpdates: c.missingUpdates,
          failedUpdates: c.failedUpdates,
          complianceRate: `${c.complianceRate.toFixed(1)}%`,
          complianceLevel: c.complianceLevel,
        })),
        chartData: [],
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
          if (!upd || !isMandatoryUpdate(upd)) return false;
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
            kbNumber: upd?.kbNumber ?? "Unknown",
            title: upd?.title ?? "Unknown",
            classification: cls?.name ?? "Security Updates",
            severity: upd?.msrcSeverity ?? "Unspecified",
            status: st.installationStatus,
            releaseDate: upd?.releaseDate.slice(0, 10) ?? "",
          };
        });

      return {
        type: reportType,
        title: "Missing Security Updates Report",
        description: "Mandatory Security and Critical patches outstanding across managed endpoints.",
        generatedAt,
        summary: [
          { label: "Missing Instances", value: String(missingRows.length) },
          {
            label: "Affected Clients",
            value: String(new Set(missingRows.map((r) => r.computerName)).size),
          },
        ],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Update Title" },
          { key: "classification", label: "Classification" },
          { key: "severity", label: "Severity" },
          { key: "status", label: "Status" },
          { key: "releaseDate", label: "Release Date" },
        ],
        rows: missingRows,
        chartData: [],
        chartLabels: { primary: "Missing" },
      };
    }

    case "failed-updates": {
      const failedRows = dataset.computerUpdateStatuses
        .filter((st) => clientIds.has(st.computerId) && st.installationStatus === "failed")
        .map((st) => {
          const comp = compMap.get(st.computerId);
          const upd = updateMap.get(st.updateId);
          return {
            computerName: comp?.computerName ?? "Unknown",
            wsusServer: comp?.serverName ?? "Unknown",
            kbNumber: upd?.kbNumber ?? "Unknown",
            title: upd?.title ?? "Unknown",
            errorCode: st.errorCode ?? "0x800F081F",
            errorMessage: st.errorMessage ?? "Installation failed",
            lastAttempt: st.lastAttemptAt
              ? st.lastAttemptAt.slice(0, 16).replace("T", " ")
              : "Unknown",
          };
        });

      return {
        type: reportType,
        title: "Failed Update Report",
        description: "Failed patch installations with Windows Update error codes.",
        generatedAt,
        summary: [{ label: "Total Failures", value: String(failedRows.length) }],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Update Title" },
          { key: "errorCode", label: "Error Code" },
          { key: "errorMessage", label: "Error Details" },
          { key: "lastAttempt", label: "Last Attempt" },
        ],
        rows: failedRows,
        chartData: [],
        chartLabels: { primary: "Failures" },
      };
    }

    case "non-reporting-clients": {
      const nonReporting = clients.filter((c) => c.clientStatus !== "reporting");
      return {
        type: reportType,
        title: "Non-Reporting Client Report",
        description: "Endpoints not reporting telemetry or in error/stale states.",
        generatedAt,
        summary: [{ label: "Non-Reporting Total", value: String(nonReporting.length) }],
        columns: [
          { key: "computerName", label: "Computer Name" },
          { key: "wsusServer", label: "WSUS Server" },
          { key: "ipAddress", label: "IP Address" },
          { key: "operatingSystem", label: "Operating System" },
          { key: "clientStatus", label: "Status" },
          { key: "lastReport", label: "Last Status Report" },
        ],
        rows: nonReporting.map((c) => ({
          computerName: c.computerName,
          wsusServer: c.serverName,
          ipAddress: c.ipAddress,
          operatingSystem: c.operatingSystem,
          clientStatus: c.clientStatus,
          lastReport: c.lastStatusReportAt
            ? c.lastStatusReportAt.slice(0, 16).replace("T", " ")
            : "Never",
        })),
        chartData: [],
        chartLabels: { primary: "Non-Reporting" },
      };
    }

    case "wsus-server-health": {
      const servers = computeSiteServerHealth(dataset, thresholds);
      const totalInst = servers.reduce((a, s) => a + s.installedCount, 0);
      const totalReq = servers.reduce(
        (a, s) => a + s.installedCount + s.pendingUpdates + s.failedInstallations,
        0
      );
      const weightedComp =
        totalReq > 0 ? ((totalInst / totalReq) * 100).toFixed(1) : "100.0";

      return {
        type: reportType,
        title: "WSUS Server Health Report",
        description: "Multi-site WSUS server health, synchronization, and weighted compliance.",
        generatedAt,
        summary: [
          { label: "Total Servers", value: String(servers.length) },
          { label: "Weighted Compliance", value: `${weightedComp}%` },
        ],
        columns: [
          { key: "siteCode", label: "Site" },
          { key: "name", label: "Server Name" },
          { key: "location", label: "Location" },
          { key: "connectionStatus", label: "Connection" },
          { key: "lastSyncStatus", label: "Last Sync" },
          { key: "totalClients", label: "Clients" },
          { key: "reportingClients", label: "Reporting" },
          { key: "missingSecurityUpdates", label: "Missing Security" },
          { key: "failedInstallations", label: "Failed" },
          { key: "patchDeploymentRate", label: "Compliance %" },
        ],
        rows: servers.map((s) => ({
          siteCode: s.location?.trim() || "-",
          name: s.name,
          location: s.location?.trim() || "-",
          connectionStatus: s.connectionStatus,
          lastSyncStatus: s.lastSyncStatus,
          totalClients: s.totalClients,
          reportingClients: s.reportingClients,
          missingSecurityUpdates: s.missingSecurityUpdates,
          failedInstallations: s.failedInstallations,
          patchDeploymentRate: `${s.patchDeploymentRate.toFixed(1)}%`,
        })),
        chartData: [],
        chartLabels: { primary: "Compliance %" },
      };
    }

    case "patch-deployment":
    default: {
      const updates = aggregateUpdatesByKb(dataset);
      return {
        type: "patch-deployment",
        title: "Patch Deployment Report",
        description: "Deduplicated fleet-wide KB rollout summary across all WSUS servers.",
        generatedAt,
        summary: [{ label: "Unique KBs", value: String(updates.length) }],
        columns: [
          { key: "kbNumber", label: "KB Number" },
          { key: "title", label: "Title" },
          { key: "classificationName", label: "Classification" },
          { key: "serversCount", label: "WSUS Servers" },
          { key: "approvalConsensus", label: "Approval" },
          { key: "requiredCount", label: "Required" },
          { key: "installedCount", label: "Installed" },
          { key: "failedCount", label: "Failed" },
          { key: "notApplicableCount", label: "N/A" },
          { key: "deploymentRate", label: "Deployment %" },
        ],
        rows: updates.map((u) => ({
          kbNumber: u.kbNumber,
          title: u.title,
          classificationName: u.classificationName,
          serversCount: u.serversCount,
          approvalConsensus: u.approvalConsensus,
          requiredCount: u.requiredCount,
          installedCount: u.installedCount,
          failedCount: u.failedCount,
          notApplicableCount: u.notApplicableCount,
          deploymentRate: `${u.deploymentRate.toFixed(1)}%`,
        })),
        chartData: [],
        chartLabels: { primary: "Deployment %" },
      };
    }
  }
}
