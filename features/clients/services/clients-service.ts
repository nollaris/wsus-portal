import {
  computeClientSummaries,
  parseThresholds,
} from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  ClientDetailData,
  ClientSummary,
  ClientUpdateDetail,
} from "@/features/clients/types";

export async function getClientsOverview(): Promise<{
  clients: ClientSummary[];
  servers: Array<{ id: string; name: string; siteCode: string }>;
  groups: string[];
  operatingSystems: string[];
}> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const clients = computeClientSummaries(dataset, thresholds);
  const operatingSystems = [...new Set(clients.map((c) => c.operatingSystem))].sort();
  const groups = [
    ...new Set(
      clients
        .flatMap((c) => c.groupNames ?? [])
        .map((g) => g.trim())
        .filter((g) => g.length > 0 && g !== "-" && g.toLowerCase() !== "all computers")
    ),
  ].sort((a, b) => a.localeCompare(b));

  return {
    clients,
    servers: dataset.servers.map((s) => ({
      id: s.id,
      name: s.name,
      siteCode: s.location?.trim() || "",
    })),
    groups,
    operatingSystems,
  };
}

export async function getClientDetail(id: string): Promise<ClientDetailData | null> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const clientSummary = computeClientSummaries(dataset, thresholds).find((c) => c.id === id);
  if (!clientSummary) return null;

  const updateMap = new Map(dataset.updates.map((u) => [u.id, u]));
  const clsMap = new Map(dataset.classifications.map((c) => [c.id, c.name]));

  const updates: ClientUpdateDetail[] = dataset.computerUpdateStatuses
    .filter((st) => st.computerId === id)
    .map((st): ClientUpdateDetail | null => {
      const upd = updateMap.get(st.updateId);
      if (!upd) return null;
      return {
        statusId: st.id,
        updateId: upd.id,
        canonicalUpdateId: upd.canonicalUpdateId,
        revisionNumber: upd.revisionNumber,
        kbNumber: upd.kbNumber,
        title: upd.title,
        classificationName: clsMap.get(upd.classificationId) ?? "Updates",
        product: upd.product,
        architecture: upd.architecture,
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
