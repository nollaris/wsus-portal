import { format, parseISO } from "date-fns";
import { DEFAULT_MONITORING_THRESHOLDS } from "@/lib/constants";
import { warnOnDuplicateKeysInDev } from "@/lib/key-validation";
import { resolveComputerOperatingSystems } from "@/server/services/operating-system";
import type {
  AggregatedUpdateSummary,
  ApprovalConsensus,
  ClientSummary,
  ComplianceLevel,
  ComputerRecord,
  ComputerUpdateStatusRecord,
  MonitoringThresholds,
  PerServerUpdateRollout,
  SiteServerHealthRow,
  SystemSettingRecord,
  UpdateRecord,
  WsusDataset,
} from "@/types/wsus";

const DEFAULT_THRESHOLDS: MonitoringThresholds = DEFAULT_MONITORING_THRESHOLDS;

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

export function extractSiteCode(serverName: string): string {
  const dashIdx = serverName.indexOf("-");
  if (dashIdx > 0) return serverName.slice(0, dashIdx).toUpperCase();
  return serverName.slice(0, 4).toUpperCase();
}

export function isInstalledStatus(status: string): boolean {
  return status === "installed" || status === "installed_pending_reboot";
}

export function isPendingStatus(status: string): boolean {
  return status === "needed" || status === "pending";
}

export function isMandatoryUpdate(upd: Pick<UpdateRecord, "approvalStatus" | "isSuperseded">): boolean {
  return upd.approvalStatus === "approved" && !upd.isSuperseded;
}

export function computeComplianceLevel(
  rate: number,
  failedCount: number,
  thresholds: MonitoringThresholds
): ComplianceLevel {
  if (rate >= thresholds.complianceTargetPercent && failedCount === 0) {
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

export function deduplicateComputers(computers: ComputerRecord[]): {
  canonicalComputers: ComputerRecord[];
  duplicateCount: number;
  canonicalKeyById: Map<string, string>;
} {
  const byKey = new Map<string, ComputerRecord>();
  const canonicalKeyById = new Map<string, string>();
  let duplicateCount = 0;

  for (const comp of computers) {
    const key = (comp.fqdn || comp.computerName).trim().toLowerCase();
    canonicalKeyById.set(comp.id, key);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, comp);
    } else {
      duplicateCount++;
      const existingTs = existing.lastStatusReportAt
        ? Date.parse(existing.lastStatusReportAt)
        : 0;
      const candidateTs = comp.lastStatusReportAt
        ? Date.parse(comp.lastStatusReportAt)
        : 0;
      if (candidateTs > existingTs) {
        byKey.set(key, comp);
      }
    }
  }

  return {
    canonicalComputers: [...byKey.values()],
    duplicateCount,
    canonicalKeyById,
  };
}

export function buildSecurityClassificationIds(
  classifications: WsusDataset["classifications"]
): Set<string> {
  const ids = new Set<string>();
  for (const c of classifications) {
    if (c.slug === "security-updates" || c.name.toLowerCase().includes("security")) {
      ids.add(c.id);
    }
  }
  return ids;
}

/**
 * Builds per-computer target group names scoped strictly to each computer's owning WSUS server.
 * Always excludes the built-in "All Computers" group.
 */
export function buildComputerGroupNamesMap(dataset: WsusDataset): Map<string, string[]> {
  const groupByServerAndId = new Map<string, string>();
  for (const g of dataset.computerGroups) {
    groupByServerAndId.set(`${g.serverId}:${g.id}`, g.name.trim());
  }

  const computerServerById = new Map(dataset.computers.map((c) => [c.id, c.serverId]));
  const membershipsByComputer = new Map<string, Set<string>>();
  const hasExplicitMembershipRow = new Set<string>();

  if (dataset.computerGroupMemberships) {
    for (const m of dataset.computerGroupMemberships) {
      const serverId = computerServerById.get(m.computerId);
      if (!serverId) continue;
      hasExplicitMembershipRow.add(m.computerId);
      const groupName = groupByServerAndId.get(`${serverId}:${m.groupId}`);
      if (!groupName || groupName.toLowerCase() === "all computers") continue;
      const set = membershipsByComputer.get(m.computerId) ?? new Set<string>();
      set.add(groupName);
      membershipsByComputer.set(m.computerId, set);
    }
  }

  const result = new Map<string, string[]>();
  for (const comp of dataset.computers) {
    if (!hasExplicitMembershipRow.has(comp.id) && comp.groupId) {
      const fallbackName = groupByServerAndId.get(`${comp.serverId}:${comp.groupId}`);
      if (fallbackName && fallbackName.toLowerCase() !== "all computers") {
        result.set(comp.id, [fallbackName]);
        continue;
      }
    }
    const set = membershipsByComputer.get(comp.id);
    result.set(comp.id, set ? [...set].sort((a, b) => a.localeCompare(b)) : []);
  }
  return result;
}

export function computeClientSummaries(
  dataset: WsusDataset,
  thresholds: MonitoringThresholds
): ClientSummary[] {
  const { canonicalComputers } = deduplicateComputers(dataset.computers);
  const serverById = new Map(dataset.servers.map((s) => [s.id, s]));
  const groupNamesByComputer = buildComputerGroupNamesMap(dataset);
  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));
  const securityClassificationIds = buildSecurityClassificationIds(dataset.classifications);
  const resolvedOsByComputer = resolveComputerOperatingSystems({
    computers: canonicalComputers,
    statuses: dataset.computerUpdateStatuses,
    updates: dataset.updates,
    securityClassificationIds,
  });

  const statusesByClient = new Map<string, ComputerUpdateStatusRecord[]>();
  for (const st of dataset.computerUpdateStatuses) {
    const arr = statusesByClient.get(st.computerId);
    if (arr) arr.push(st);
    else statusesByClient.set(st.computerId, [st]);
  }

  return canonicalComputers.map((comp) => {
    const srv = serverById.get(comp.serverId);
    const serverName = srv?.name ?? "Unknown";
    const siteCode = srv?.location?.trim() || "";
    const groupNames = groupNamesByComputer.get(comp.id) ?? [];
    const resolvedOs = resolvedOsByComputer.get(comp.id);
    const list = statusesByClient.get(comp.id) ?? [];

    let installedUpdates = 0;
    let missingUpdates = 0;
    let missingSecurityUpdates = 0;
    let pendingUpdates = 0;
    let failedUpdates = 0;
    let notApplicableUpdates = 0;
    const failedKbs = new Set<string>();

    for (const st of list) {
      const upd = updateMap.get(st.updateId);
      if (!upd || !isMandatoryUpdate(upd)) {
        notApplicableUpdates++;
        continue;
      }

      const cls = clsMap.get(upd.classificationId);
      const isSecurityOrCritical =
        cls?.slug === "security-updates" || cls?.slug === "critical-updates";

      if (isInstalledStatus(st.installationStatus)) {
        installedUpdates++;
      } else if (st.installationStatus === "needed") {
        missingUpdates++;
        if (isSecurityOrCritical) missingSecurityUpdates++;
      } else if (st.installationStatus === "pending") {
        pendingUpdates++;
        if (isSecurityOrCritical) missingSecurityUpdates++;
      } else if (st.installationStatus === "failed") {
        if (!failedKbs.has(upd.kbNumber)) {
          failedKbs.add(upd.kbNumber);
          failedUpdates++;
        }
      } else {
        notApplicableUpdates++;
      }
    }

    const totalMissingOrPending = missingUpdates + pendingUpdates;
    const requiredUpdates = installedUpdates + totalMissingOrPending + failedUpdates;
    const complianceRate =
      requiredUpdates > 0
        ? Number(((installedUpdates / requiredUpdates) * 100).toFixed(1))
        : 100;

    return {
      ...comp,
      operatingSystem: resolvedOs?.label ?? (comp.operatingSystem || "Unknown"),
      resolvedOsSource: resolvedOs?.source ?? "wsus_metadata",
      serverName,
      siteCode,
      groupName: groupNames.length > 0 ? groupNames.join(", ") : "-",
      groupNames,
      installedUpdates,
      missingUpdates: totalMissingOrPending,
      missingSecurityUpdates,
      pendingUpdates,
      failedUpdates,
      notApplicableUpdates,
      requiredUpdates,
      complianceRate,
      complianceLevel: computeComplianceLevel(complianceRate, failedUpdates, thresholds),
    };
  });
}

export function computeSiteServerHealth(
  dataset: WsusDataset,
  thresholds: MonitoringThresholds
): SiteServerHealthRow[] {
  const clientSummaries = computeClientSummaries(dataset, thresholds);
  const clientsByServer = new Map<string, ClientSummary[]>();
  for (const c of clientSummaries) {
    const arr = clientsByServer.get(c.serverId);
    if (arr) arr.push(c);
    else clientsByServer.set(c.serverId, [c]);
  }

  const latestSyncByServer = new Map<string, string | null>();
  const sortedSyncs = [...dataset.syncHistories].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt)
  );
  for (const sh of sortedSyncs) {
    if (!latestSyncByServer.has(sh.serverId)) {
      latestSyncByServer.set(sh.serverId, sh.errorMessage);
    }
  }

  return dataset.servers.map((server) => {
    const clients = clientsByServer.get(server.id) ?? [];
    const totalClients = clients.length;
    const reportingClients = clients.filter((c) => c.clientStatus === "reporting").length;
    const notReportingClients = totalClients - reportingClients;
    const reportingRate =
      totalClients > 0 ? Number(((reportingClients / totalClients) * 100).toFixed(1)) : 0;
    const rebootRequiredClients = clients.filter((c) => c.rebootRequired).length;
    const compliantClients = clients.filter((c) => c.complianceLevel === "compliant").length;
    const failedClients = clients.filter(
      (c) => c.clientStatus === "error" || c.failedUpdates > 0
    ).length;

    const installedCount = clients.reduce((acc, c) => acc + c.installedUpdates, 0);
    const pendingUpdates = clients.reduce((acc, c) => acc + c.missingUpdates, 0);
    const failedInstallations = clients.reduce((acc, c) => acc + c.failedUpdates, 0);
    const missingSecurityUpdates = clients.reduce(
      (acc, c) => acc + c.missingSecurityUpdates,
      0
    );

    const requiredTotal = installedCount + pendingUpdates + failedInstallations;
    const patchDeploymentRate =
      requiredTotal > 0 ? Number(((installedCount / requiredTotal) * 100).toFixed(1)) : 100;
    const clientComplianceRate =
      totalClients > 0 ? Number(((compliantClients / totalClients) * 100).toFixed(1)) : 100;

    return {
      ...server,
      siteCode: server.location?.trim() || "",
      totalClients,
      reportingClients,
      reportingRate,
      notReportingClients,
      failedClients,
      rebootRequiredClients,
      compliantClients,
      missingSecurityUpdates,
      failedInstallations,
      pendingUpdates,
      installedCount,
      clientComplianceRate,
      patchDeploymentRate,
      complianceLevel: computeComplianceLevel(
        patchDeploymentRate,
        server.lastSyncStatus === "failed" ? 2 : failedInstallations > 25 ? 1 : 0,
        thresholds
      ),
      lastSyncError: latestSyncByServer.get(server.id) ?? null,
    };
  });
}

export function aggregateUpdatesByKb(dataset: WsusDataset): AggregatedUpdateSummary[] {
  const { canonicalKeyById } = deduplicateComputers(dataset.computers);
  const serverById = new Map(dataset.servers.map((s) => [s.id, s]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));

  const statusesByUpdateId = new Map<string, ComputerUpdateStatusRecord[]>();
  for (const st of dataset.computerUpdateStatuses) {
    const arr = statusesByUpdateId.get(st.updateId);
    if (arr) arr.push(st);
    else statusesByUpdateId.set(st.updateId, [st]);
  }

  const updatesByCanonicalKey = new Map<string, UpdateRecord[]>();
  for (const upd of dataset.updates) {
    // Group strictly by canonicalUpdateId when available so distinct architectures/revisions
    // sharing the same KB number are NEVER merged into one misleading row.
    const key = upd.canonicalUpdateId ?? upd.kbNumber;
    const arr = updatesByCanonicalKey.get(key);
    if (arr) arr.push(upd);
    else updatesByCanonicalKey.set(key, [upd]);
  }

  const aggregated: AggregatedUpdateSummary[] = [];

  for (const [, groupUpdates] of updatesByCanonicalKey.entries()) {
    // Representative metadata (prefer latest releaseDate & non-superseded)
    const primary = [...groupUpdates].sort((a, b) =>
      b.releaseDate.localeCompare(a.releaseDate)
    )[0];
    const kbNumber = primary.kbNumber;
    const cls = clsMap.get(primary.classificationId);

    const approvalSet = new Set(groupUpdates.map((u) => u.approvalStatus));
    let approvalConsensus: ApprovalConsensus = "not_approved";
    if (approvalSet.size === 1) {
      approvalConsensus =
        primary.approvalStatus === "approved"
          ? "all_approved"
          : primary.approvalStatus === "declined"
            ? "declined"
            : "not_approved";
    } else if (approvalSet.has("approved")) {
      approvalConsensus = "partial";
    } else if (approvalSet.has("declined")) {
      approvalConsensus = "declined";
    }

    // Group updates by serverId so each WSUS server produces exactly one rollout row per KB
    const updatesByServer = new Map<string, UpdateRecord[]>();
    for (const upd of groupUpdates) {
      const arr = updatesByServer.get(upd.serverId);
      if (arr) arr.push(upd);
      else updatesByServer.set(upd.serverId, [upd]);
    }

    const perServer: PerServerUpdateRollout[] = [];
    const seenClientForKb = new Map<string, ComputerUpdateStatusRecord["installationStatus"]>();

    for (const [serverId, serverUpdates] of updatesByServer.entries()) {
      const srv = serverById.get(serverId);
      const serverName = srv?.name ?? "Unknown";
      const siteCode = srv?.location?.trim() || "";
      const seenClientOnServer = new Map<
        string,
        ComputerUpdateStatusRecord["installationStatus"]
      >();

      for (const upd of serverUpdates) {
        const list = statusesByUpdateId.get(upd.id) ?? [];
        for (const st of list) {
          const prevServer = seenClientOnServer.get(st.computerId);
          if (
            !prevServer ||
            statusSeverityRank(st.installationStatus) > statusSeverityRank(prevServer)
          ) {
            seenClientOnServer.set(st.computerId, st.installationStatus);
          }

          const cKey = canonicalKeyById.get(st.computerId) ?? st.computerId;
          const prevFleet = seenClientForKb.get(cKey);
          // Priority if client exists on multiple servers: failed > needed > pending > installed > not_applicable
          if (
            !prevFleet ||
            statusSeverityRank(st.installationStatus) > statusSeverityRank(prevFleet)
          ) {
            seenClientForKb.set(cKey, st.installationStatus);
          }
        }
      }

      let sInstalled = 0;
      let sNeeded = 0;
      let sPending = 0;
      let sFailed = 0;
      let sNa = 0;

      for (const status of seenClientOnServer.values()) {
        if (isInstalledStatus(status)) sInstalled++;
        else if (status === "needed") sNeeded++;
        else if (status === "pending") sPending++;
        else if (status === "failed") sFailed++;
        else sNa++;
      }

      const serverApprovals = new Set(serverUpdates.map((u) => u.approvalStatus));
      const serverApprovalStatus: UpdateRecord["approvalStatus"] = serverApprovals.has("approved")
        ? "approved"
        : serverApprovals.size === 1 && serverApprovals.has("declined")
          ? "declined"
          : "not_approved";

      const sReq = sInstalled + sNeeded + sPending + sFailed;
      perServer.push({
        serverId,
        serverName,
        siteCode,
        updateId: serverUpdates[0].id,
        updateIds: serverUpdates.map((u) => u.id),
        approvalStatus: serverApprovalStatus,
        requiredCount: sReq,
        installedCount: sInstalled,
        neededCount: sNeeded,
        pendingCount: sPending,
        failedCount: sFailed,
        notApplicableCount: sNa,
        deploymentRate: sReq > 0 ? Number(((sInstalled / sReq) * 100).toFixed(1)) : 100,
      });
    }

    warnOnDuplicateKeysInDev("aggregateUpdatesByKb.perServer", perServer, (p) => p.serverId);

    let installedCount = 0;
    let neededCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let notApplicableCount = 0;

    for (const st of seenClientForKb.values()) {
      if (isInstalledStatus(st)) installedCount++;
      else if (st === "needed") neededCount++;
      else if (st === "pending") pendingCount++;
      else if (st === "failed") failedCount++;
      else notApplicableCount++;
    }

    const requiredCount = installedCount + neededCount + pendingCount + failedCount;
    const deploymentRate =
      requiredCount > 0 ? Number(((installedCount / requiredCount) * 100).toFixed(1)) : 100;

    let overallStatus: AggregatedUpdateSummary["overallStatus"] = "installed";
    if (requiredCount === 0) overallStatus = "not_applicable";
    else if (failedCount > 0) overallStatus = "failed";
    else if (neededCount > 0) overallStatus = "needed";
    else if (pendingCount > 0) overallStatus = "pending";

    aggregated.push({
      canonicalUpdateId: primary.canonicalUpdateId,
      revisionNumber: primary.revisionNumber,
      kbNumber,
      title: primary.title,
      classificationName: cls?.name ?? "Updates",
      classificationSlug: cls?.slug ?? "updates",
      product: primary.product,
      architecture: primary.architecture,
      msrcSeverity: primary.msrcSeverity,
      releaseDate: primary.releaseDate,
      isSuperseded: groupUpdates.every((u) => u.isSuperseded),
      description: primary.description,
      serversCount: new Set(groupUpdates.map((u) => u.serverId)).size,
      approvalConsensus,
      requiredCount,
      installedCount,
      neededCount,
      pendingCount,
      failedCount,
      notApplicableCount,
      deploymentRate,
      overallStatus,
      perServer: perServer.sort((a, b) => a.serverName.localeCompare(b.serverName)),
    });
  }

  warnOnDuplicateKeysInDev(
    "aggregateUpdatesByKb",
    aggregated,
    (u) => u.canonicalUpdateId ?? u.kbNumber
  );
  return aggregated.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
}

function statusSeverityRank(status: ComputerUpdateStatusRecord["installationStatus"]): number {
  switch (status) {
    case "failed":
      return 5;
    case "needed":
      return 4;
    case "pending":
      return 3;
    case "installed_pending_reboot":
    case "installed":
      return 2;
    case "not_applicable":
    default:
      return 1;
  }
}

export function aggregateSnapshotsByDate(dataset: WsusDataset) {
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
    } else {
      byDate.set(key, {
        dateIso: snap.snapshotDate,
        totalClients: snap.totalClients,
        reportingClients: snap.reportingClients,
        notReportingClients: snap.notReportingClients,
        installedUpdates: snap.installedUpdates,
        pendingUpdates: snap.pendingUpdates,
        failedUpdates: snap.failedUpdates,
      });
    }
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => {
      const req = v.installedUpdates + v.pendingUpdates + v.failedUpdates;
      const complianceRate =
        req > 0 ? Number(((v.installedUpdates / req) * 100).toFixed(1)) : 100;
      return {
        date: format(parseISO(v.dateIso), "MMM d"),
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
