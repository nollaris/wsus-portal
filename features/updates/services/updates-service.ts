import {
  aggregateUpdatesByKb,
  buildComputerGroupNamesMap,
  buildSecurityClassificationIds,
} from "@/server/services/aggregation";
import { resolveComputerOperatingSystems } from "@/server/services/operating-system";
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
      siteCode: s.location?.trim() || "",
    })),
  };
}

export async function getAggregatedUpdateDetail(
  kbOrCanonicalId: string
): Promise<AggregatedUpdateDetailData | null> {
  const dataset = await getCachedFullDataset();
  const identifier = decodeURIComponent(kbOrCanonicalId).trim();
  const normalizedKb = identifier.toUpperCase();
  const allAggregated = aggregateUpdatesByKb(dataset);
  const summary =
    allAggregated.find((u) => u.canonicalUpdateId === identifier) ??
    allAggregated.find((u) => u.kbNumber.toUpperCase() === normalizedKb);
  if (!summary) return null;

  const updateIds = new Set(
    summary.perServer.flatMap((p) => p.updateIds ?? [p.updateId])
  );
  const compMap = new Map(dataset.computers.map((c) => [c.id, c]));
  const serverById = new Map(dataset.servers.map((s) => [s.id, s]));
  const groupNamesByComputer = buildComputerGroupNamesMap(dataset);
  const resolvedOsByComputer = resolveComputerOperatingSystems({
    computers: dataset.computers,
    statuses: dataset.computerUpdateStatuses,
    updates: dataset.updates,
    securityClassificationIds: buildSecurityClassificationIds(dataset.classifications),
  });

  const targets: UpdateTargetClient[] = dataset.computerUpdateStatuses
    .filter((st) => updateIds.has(st.updateId))
    .map((st): UpdateTargetClient | null => {
      const comp = compMap.get(st.computerId);
      if (!comp) return null;
      const srv = serverById.get(comp.serverId);
      const serverName = srv?.name ?? "Unknown";
      const groupNames = groupNamesByComputer.get(comp.id) ?? [];
      return {
        statusId: st.id,
        serverId: comp.serverId,
        serverName,
        siteCode: srv?.location?.trim() || "",
        computerId: comp.id,
        computerName: comp.computerName,
        ipAddress: comp.ipAddress,
        operatingSystem:
          resolvedOsByComputer.get(comp.id)?.label ?? (comp.operatingSystem || "Unknown"),
        computerArchitecture: comp.architecture,
        groupName: groupNames.length > 0 ? groupNames.join(", ") : "-",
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
