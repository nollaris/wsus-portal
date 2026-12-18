import { aggregateUpdatesByKb, extractSiteCode } from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  AggregatedUpdateDetailData,
  AggregatedUpdateSummary,
  UpdateTargetClient,
} from "@/features/updates/types";

export async function getAggregatedUpdatesOverview(): Promise<{
  updates: AggregatedUpdateSummary[];
  classifications: Array<{ id: string; name: string; slug: string }>;
  servers: Array<{ id: string; name: string; siteCode: string }>;
}> {
  const dataset = await getCachedFullDataset();
  const updates = aggregateUpdatesByKb(dataset);

  return {
    updates,
    classifications: dataset.classifications.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
    })),
    servers: dataset.servers.map((s) => ({
      id: s.id,
      name: s.name,
      siteCode: extractSiteCode(s.name),
    })),
  };
}

export async function getAggregatedUpdateDetail(
  kbNumber: string
): Promise<AggregatedUpdateDetailData | null> {
  const dataset = await getCachedFullDataset();
  const normalizedKb = decodeURIComponent(kbNumber).trim().toUpperCase();
  const summary = aggregateUpdatesByKb(dataset).find(
    (u) => u.kbNumber.toUpperCase() === normalizedKb
  );
  if (!summary) return null;

  const updateIds = new Set(
    summary.perServer.flatMap((p) => p.updateIds ?? [p.updateId])
  );
  const compMap = new Map(dataset.computers.map((c) => [c.id, c]));
  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const groupMap = new Map(dataset.computerGroups.map((g) => [g.id, g.name]));

  const targets: UpdateTargetClient[] = dataset.computerUpdateStatuses
    .filter((st) => updateIds.has(st.updateId))
    .map((st) => {
      const comp = compMap.get(st.computerId);
      if (!comp) return null;
      const serverName = serverMap.get(comp.serverId) ?? "Unknown";
      return {
        statusId: st.id,
        serverId: comp.serverId,
        serverName,
        siteCode: extractSiteCode(serverName),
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
    update: summary,
    targets,
  };
}
