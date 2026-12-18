import { getPgPool, prisma } from "@/server/db/prisma";
import { runScheduledCycleWithLeaderLock } from "./scheduler";
import type { SyncMode } from "./server-sync-engine";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // .env may already be loaded via --env-file or container env
  }
}

const INTERVAL_MINUTES =
  Number(process.env.WSUS_SYNC_INTERVAL_MINUTES ?? "5") || 5;
const INTERVAL_MS = INTERVAL_MINUTES * 60_000;

let shuttingDown = false;
let timerHandle: NodeJS.Timeout | null = null;
let activeCyclePromise: Promise<unknown> | null = null;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] Received ${signal}; shutting down gracefully...`);
  if (timerHandle) {
    clearTimeout(timerHandle);
    timerHandle = null;
  }
  if (activeCyclePromise) {
    console.log("[worker] Waiting for in-flight sync cycle to finish...");
    await activeCyclePromise.catch(() => undefined);
  }
  await prisma.$disconnect();
  await getPgPool().end();
  console.log("[worker] Shutdown complete.");
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const runOnce = args.has("--once");
  const mode: SyncMode = args.has("--full") ? "full" : "incremental";

  console.log(
    `[worker] WSUS Sync Worker started (runOnce=${runOnce}, interval=${INTERVAL_MINUTES}m, mode=${mode})`
  );

  if (runOnce) {
    activeCyclePromise = runScheduledCycleWithLeaderLock(mode);
    const { results } = await (activeCyclePromise as Promise<{
      acquired: boolean;
      results: Array<{ status: string }>;
    }>);
    activeCyclePromise = null;
    const hasFailure = results.some((r) => r.status === "failed");
    await prisma.$disconnect();
    await getPgPool().end();
    process.exit(hasFailure ? 1 : 0);
  }

  const loop = async () => {
    if (shuttingDown) return;
    try {
      activeCyclePromise = runScheduledCycleWithLeaderLock(mode);
      await activeCyclePromise;
    } catch (err) {
      console.error("[worker] Unhandled error in sync cycle:", err);
    } finally {
      activeCyclePromise = null;
    }

    if (!shuttingDown) {
      console.log(`[worker] Next sync cycle scheduled in ${INTERVAL_MINUTES} minute(s).`);
      timerHandle = setTimeout(() => void loop(), INTERVAL_MS);
    }
  };

  await loop();
}

main().catch(async (err) => {
  console.error("[worker] Fatal error:", err);
  await prisma.$disconnect().catch(() => undefined);
  await getPgPool().end().catch(() => undefined);
  process.exit(1);
});
