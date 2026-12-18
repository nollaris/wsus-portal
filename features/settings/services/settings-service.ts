import { prisma } from "@/server/db/prisma";
import { getDataSourceStatus } from "@/server/repositories";
import { computeSiteServerHealth, parseThresholds } from "@/server/services/aggregation";
import { getCachedFullDataset } from "@/server/services/dataset-cache";
import type {
  CollectorStatusOverview,
  MonitoringThresholds,
  SiteServerHealthRow,
  SystemSettingRecord,
} from "@/features/settings/types";

export async function getCollectorStatusOverview(
  servers: SiteServerHealthRow[],
  isPrismaActive: boolean
): Promise<CollectorStatusOverview> {
  const intervalMin =
    Number(process.env.WSUS_SYNC_INTERVAL_MINUTES ?? "5") || 5;
  const activeServers = servers.filter((s) => s.monitoringEnabled);

  if (!isPrismaActive) {
    return {
      collectorStatus: activeServers.length > 0 ? "idle" : "disabled",
      workerMode: "mock-fallback",
      syncIntervalMinutes: intervalMin,
      activeServersCount: activeServers.length,
      lastRunAt: null,
      nextRunAt: null,
      successfulJobs: 0,
      failedJobs: 0,
      recentRuns: [],
    };
  }

  const since24h = new Date(Date.now() - 24 * 3_600_000);
  const [recentRuns, stats24h] = await Promise.all([
    prisma.syncRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 10,
      include: {
        server: { select: { name: true } },
      },
    }),
    prisma.syncRun.groupBy({
      by: ["status"],
      where: { startedAt: { gte: since24h } },
      _count: { _all: true },
    }),
  ]);

  let successfulJobs = 0;
  let failedJobs = 0;
  for (const row of stats24h) {
    if (row.status === "succeeded" || row.status === "partial") {
      successfulJobs += row._count._all;
    } else if (row.status === "failed") {
      failedJobs += row._count._all;
    }
  }

  const latestRun = recentRuns[0];
  const nextCandidates = activeServers
    .map((s) => s.nextScheduledSyncAt)
    .filter((d): d is string => Boolean(d))
    .sort();

  let collectorStatus: CollectorStatusOverview["collectorStatus"] = "idle";
  if (activeServers.length === 0) {
    collectorStatus = "disabled";
  } else if (latestRun?.status === "failed") {
    collectorStatus = "degraded";
  } else if (recentRuns.length > 0) {
    collectorStatus = "active";
  }

  return {
    collectorStatus,
    workerMode: "standalone-worker",
    syncIntervalMinutes: intervalMin,
    activeServersCount: activeServers.length,
    lastRunAt: latestRun ? latestRun.startedAt.toISOString() : null,
    nextRunAt: nextCandidates[0] ?? null,
    successfulJobs,
    failedJobs,
    recentRuns: recentRuns.map((r) => ({
      id: r.id,
      serverId: r.serverId,
      serverName: r.server.name,
      syncMode: r.syncMode,
      status: r.status,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      durationMs: r.durationMs,
      computersSynced: r.computersSynced,
      updatesSynced: r.updatesSynced,
      statusesSynced: r.statusesSynced,
      snapshotsCreated: r.snapshotsCreated,
      errorMessage: r.errorMessage,
    })),
  };
}

export async function getSettingsOverview(): Promise<{
  thresholds: MonitoringThresholds;
  settings: SystemSettingRecord[];
  servers: SiteServerHealthRow[];
  collector: CollectorStatusOverview;
}> {
  const [dataset, dataSource] = await Promise.all([
    getCachedFullDataset(),
    getDataSourceStatus(),
  ]);
  const thresholds = parseThresholds(dataset.systemSettings);
  const servers = computeSiteServerHealth(dataset, thresholds);
  const collector = await getCollectorStatusOverview(
    servers,
    dataSource.active === "prisma"
  );
  return {
    thresholds,
    settings: dataset.systemSettings,
    servers,
    collector,
  };
}
