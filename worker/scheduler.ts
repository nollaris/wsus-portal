import { prisma } from "@/server/db/prisma";
import { withAdvisoryLock } from "./advisory-lock";
import {
  syncSingleServer,
  type SyncMode,
  type SyncServerResult,
} from "./server-sync-engine";

const DEFAULT_CONCURRENCY =
  Number(process.env.WSUS_SYNC_CONCURRENCY ?? "3") || 3;

export async function runSyncCycle(options: {
  mode?: SyncMode;
  concurrency?: number;
} = {}): Promise<SyncServerResult[]> {
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const servers = await prisma.wsusServer.findMany({
    where: {
      monitoringEnabled: true,
      deletedAt: null,
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      apiBaseUrl: true,
      apiKeyEncrypted: true,
      apiKeyEnvRef: true,
      hostname: true,
      ipAddress: true,
    },
  });

  const syncableServers = servers.filter(
    (s) =>
      Boolean(s.apiBaseUrl || (!s.hostname.endsWith(".corp.local") && s.ipAddress)) &&
      Boolean(s.apiKeyEncrypted || s.apiKeyEnvRef)
  );

  if (syncableServers.length === 0) {
    console.log("[worker] No sync-enabled WSUS servers configured.");
    return [];
  }

  const results: SyncServerResult[] = [];
  let cursor = 0;

  async function runNext() {
    while (cursor < syncableServers.length) {
      const srv = syncableServers[cursor++];
      console.log(`[worker] Starting sync for ${srv.name} (${srv.id})`);
      const res = await syncSingleServer(srv.id, { mode: options.mode });
      results.push(res);
      console.log(
        `[worker] Finished ${srv.name}: status=${res.status} mode=${res.syncMode} ` +
          `computers=${res.computersSynced} updates=${res.updatesSynced} ` +
          `statuses=${res.statusesSynced} snapshots=${res.snapshotsCreated} ` +
          `durationMs=${res.durationMs}` +
          (res.errorMessage ? ` note="${res.errorMessage}"` : "")
      );
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, syncableServers.length) },
    () => runNext()
  );
  await Promise.all(workers);

  return results;
}

export async function runScheduledCycleWithLeaderLock(
  mode?: SyncMode
): Promise<{ acquired: boolean; results: SyncServerResult[] }> {
  const locked = await withAdvisoryLock("scheduler:wsus-sync", async () => {
    return runSyncCycle({ mode });
  });

  if (!locked.acquired) {
    console.log(
      "[worker] Scheduler leader lock held by another instance; skipping tick."
    );
    return { acquired: false, results: [] };
  }

  return { acquired: true, results: locked.result };
}
