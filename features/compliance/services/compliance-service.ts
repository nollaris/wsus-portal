import {
  aggregateSnapshotsByDate,
  computeClientSummaries,
  computeComplianceLevel,
  computeSiteServerHealth,
  isInstalledStatus,
  isMandatoryUpdate,
  isPendingStatus,
  parseThresholds,
} from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  ComplianceBreakdownItem,
  ComplianceOverviewData,
} from "@/features/compliance/types";
import type { ClientSummary } from "@/types/wsus";

export async function getComplianceOverview(): Promise<ComplianceOverviewData> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);

  const clients = computeClientSummaries(dataset, thresholds);
  const siteHealth = computeSiteServerHealth(dataset, thresholds);
  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c]));

  let secInstalled = 0;
  let secRequired = 0;
  let critInstalled = 0;
  let critRequired = 0;
  let totalInstalled = 0;
  let totalRequired = 0;

  const clsAgg = new Map<string, { inst: number; miss: number; fail: number }>();

  for (const st of dataset.computerUpdateStatuses) {
    const upd = updateMap.get(st.updateId);
    if (!upd || !isMandatoryUpdate(upd)) continue;

    const cls = clsMap.get(upd.classificationId);
    const clsName = cls?.name ?? "Updates";
    const clsSlug = cls?.slug;

    const installed = isInstalledStatus(st.installationStatus);
    const pending = isPendingStatus(st.installationStatus);
    const failed = st.installationStatus === "failed";
    if (!installed && !pending && !failed) continue;

    totalRequired++;
    if (installed) totalInstalled++;

    const cur = clsAgg.get(clsName) ?? { inst: 0, miss: 0, fail: 0 };
    if (installed) cur.inst++;
    else if (pending) cur.miss++;
    else cur.fail++;
    clsAgg.set(clsName, cur);

    if (clsSlug === "security-updates") {
      secRequired++;
      if (installed) secInstalled++;
    }
    if (clsSlug === "critical-updates") {
      critRequired++;
      if (installed) critInstalled++;
    }
  }

  const compliantClients = clients.filter((c) => c.complianceLevel === "compliant").length;
  const nonCompliantClients = clients.length - compliantClients;
  const clientComplianceRate =
    clients.length > 0
      ? Number(((compliantClients / clients.length) * 100).toFixed(1))
      : 100;
  const patchDeploymentRate =
    totalRequired > 0 ? Number(((totalInstalled / totalRequired) * 100).toFixed(1)) : 100;
  const securityUpdateCompliance =
    secRequired > 0 ? Number(((secInstalled / secRequired) * 100).toFixed(1)) : 100;
  const criticalUpdateCompliance =
    critRequired > 0 ? Number(((critInstalled / critRequired) * 100).toFixed(1)) : 100;

  const missingSecurityUpdates = clients.reduce(
    (acc, c) => acc + c.missingSecurityUpdates,
    0
  );
  const failedInstallations = clients.reduce((acc, c) => acc + c.failedUpdates, 0);
  const rebootPendingClients = clients.filter((c) => c.rebootRequired).length;

  const byServer: ComplianceBreakdownItem[] = siteHealth.map((s) => ({
    name: `${s.siteCode} (${s.name})`,
    subLabel: s.location,
    totalClients: s.totalClients,
    compliantClients: s.compliantClients,
    requiredUpdates: s.installedCount + s.pendingUpdates + s.failedInstallations,
    installedUpdates: s.installedCount,
    missingUpdates: s.pendingUpdates,
    failedUpdates: s.failedInstallations,
    complianceRate: s.patchDeploymentRate,
    level: s.complianceLevel,
  }));

  const aggregateByDimension = (getKey: (c: ClientSummary) => string): ComplianceBreakdownItem[] => {
    const map = new Map<string, ClientSummary[]>();
    for (const c of clients) {
      const k = getKey(c);
      const arr = map.get(k);
      if (arr) arr.push(c);
      else map.set(k, [c]);
    }
    return [...map.entries()]
      .map(([name, list]) => {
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
          level: computeComplianceLevel(rate, fail > 15 ? 1 : 0, thresholds),
        };
      })
      .sort((a, b) => a.complianceRate - b.complianceRate);
  };

  const byGroup = aggregateByDimension((c) => c.groupName);
  const byOs = aggregateByDimension((c) => c.operatingSystem);

  const byClassification: ComplianceBreakdownItem[] = [...clsAgg.entries()].map(
    ([name, val]) => {
      const req = val.inst + val.miss + val.fail;
      const rate = req > 0 ? Number(((val.inst / req) * 100).toFixed(1)) : 100;
      return {
        name,
        totalClients: clients.length,
        compliantClients,
        requiredUpdates: req,
        installedUpdates: val.inst,
        missingUpdates: val.miss,
        failedUpdates: val.fail,
        complianceRate: rate,
        level: computeComplianceLevel(rate, val.fail > 15 ? 1 : 0, thresholds),
      };
    }
  );

  const snapSeries = aggregateSnapshotsByDate(dataset);
  const secOffset = Number((securityUpdateCompliance - patchDeploymentRate).toFixed(1));
  const trend = snapSeries.map((s) => ({
    date: s.date,
    overall: s.complianceRate,
    security: Number(Math.max(40, Math.min(100, s.complianceRate + secOffset)).toFixed(1)),
    target: thresholds.complianceTargetPercent,
  }));

  const topNonCompliant = [...clients]
    .filter((c) => c.complianceLevel !== "compliant")
    .sort((a, b) => a.complianceRate - b.complianceRate || b.failedUpdates - a.failedUpdates)
    .slice(0, 10);

  return {
    summary: {
      clientComplianceRate,
      patchDeploymentRate,
      securityUpdateCompliance,
      criticalUpdateCompliance,
      missingSecurityUpdates,
      failedInstallations,
      compliantClients,
      nonCompliantClients,
      totalClients: clients.length,
      rebootPendingClients,
    },
    byServer,
    byGroup,
    byOs,
    byClassification,
    trend,
    topNonCompliant,
  };
}
