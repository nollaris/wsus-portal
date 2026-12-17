import {
  computeSiteServerHealth,
  extractSiteCode,
  parseThresholds,
} from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type { ActivityLogView, ActivitySyncOverviewData } from "@/features/events/types";

export async function getEventsSyncOverview(): Promise<ActivitySyncOverviewData> {
  const dataset = await getCachedFullDataset();
  const thresholds = parseThresholds(dataset.systemSettings);
  const siteHealth = computeSiteServerHealth(dataset, thresholds);

  const serverMap = new Map(dataset.servers.map((s) => [s.id, s.name]));
  const compMap = new Map(dataset.computers.map((c) => [c.id, c.computerName]));

  const syncHistories = [...dataset.syncHistories]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((sh) => {
      const srvName = serverMap.get(sh.serverId) ?? "Unknown";
      return {
        ...sh,
        serverName: srvName,
        siteCode: extractSiteCode(srvName),
      };
    });

  const activityLogs: ActivityLogView[] = [...dataset.activityLogs]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((l) => ({
      ...l,
      serverName: l.serverId ? serverMap.get(l.serverId) ?? null : null,
      computerName: l.computerId ? compMap.get(l.computerId) ?? null : null,
    }));

  const serverStatuses = siteHealth.map((srv) => {
    const latest = syncHistories.find((h) => h.serverId === srv.id);
    return {
      ...srv,
      lastDurationSeconds: latest?.durationSeconds ?? 0,
      lastUpdatesReceived: latest?.updatesReceived ?? 0,
      lastNewUpdates: latest?.newUpdates ?? 0,
    };
  });

  const latestSyncDates = dataset.servers
    .map((s) => s.lastSyncAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .reverse();

  return {
    summary: {
      totalServers: siteHealth.length,
      connectedServers: siteHealth.filter((s) => s.connectionStatus === "connected").length,
      failedSyncs: syncHistories.filter((h) => h.status === "failed").length,
      warningSyncs: syncHistories.filter((h) => h.status === "warning").length,
      errorEvents: activityLogs.filter((l) => l.status === "error").length,
      avgSyncDurationSeconds:
        syncHistories.length > 0
          ? Math.round(
              syncHistories.reduce((acc, h) => acc + h.durationSeconds, 0) /
                syncHistories.length
            )
          : 0,
      lastSyncAt: latestSyncDates[0] ?? null,
    },
    serverStatuses,
    syncHistories,
    activityLogs,
    servers: dataset.servers.map((s) => ({
      id: s.id,
      name: s.name,
      siteCode: extractSiteCode(s.name),
    })),
  };
}
