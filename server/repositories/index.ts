import { prisma } from "@/server/db/prisma";
import { MockWsusRepository } from "@/server/data-sources/mock/mock-wsus-repository";
import { PrismaWsusRepository } from "@/server/data-sources/postgresql/prisma-wsus-repository";
import type { DataSourceInfo, DataSourceMode } from "@/types/wsus";
import type { WsusRepository } from "./wsus-repository";

const mockRepository = new MockWsusRepository();
const prismaRepository = new PrismaWsusRepository();

interface ProbeCache {
  checkedAt: number;
  connected: boolean;
  hasServers: boolean;
  error?: string;
}

const globalForProbe = globalThis as unknown as {
  wsusDbProbe?: ProbeCache;
};

const PROBE_TTL_MS = 30_000;

export function getConfiguredDataSourceMode(): DataSourceMode {
  const raw = (process.env.WSUS_DATA_SOURCE ?? "auto").toLowerCase();
  if (raw === "mock" || raw === "prisma" || raw === "auto") {
    return raw;
  }
  return "auto";
}

async function probeDatabase(force = false): Promise<ProbeCache> {
  const cached = globalForProbe.wsusDbProbe;
  if (!force && cached && Date.now() - cached.checkedAt < PROBE_TTL_MS) {
    return cached;
  }

  if (!process.env.DATABASE_URL) {
    const result: ProbeCache = {
      checkedAt: Date.now(),
      connected: false,
      hasServers: false,
      error: "DATABASE_URL is not configured",
    };
    globalForProbe.wsusDbProbe = result;
    return result;
  }

  try {
    const count = await prisma.wsusServer.count();
    const result: ProbeCache = {
      checkedAt: Date.now(),
      connected: true,
      hasServers: count > 0,
    };
    globalForProbe.wsusDbProbe = result;
    return result;
  } catch (err) {
    const result: ProbeCache = {
      checkedAt: Date.now(),
      connected: false,
      hasServers: false,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
    globalForProbe.wsusDbProbe = result;
    return result;
  }
}

export async function getDataSourceStatus(forceProbe = false): Promise<DataSourceInfo> {
  const mode = getConfiguredDataSourceMode();

  if (mode === "mock") {
    return {
      mode,
      active: "mock",
      databaseConnected: false,
      message: "Running in Demo Mock Mode (WSUS_DATA_SOURCE=mock)",
    };
  }

  const probe = await probeDatabase(forceProbe);

  if (mode === "prisma") {
    return {
      mode,
      active: probe.connected ? "prisma" : "mock",
      databaseConnected: probe.connected,
      message: probe.connected
        ? "Connected to PostgreSQL via PrismaPg adapter"
        : `PostgreSQL unavailable (${probe.error ?? "unknown error"}); falling back to Demo Mock Mode`,
    };
  }

  // auto mode: use PostgreSQL if connected and seeded, otherwise fallback seamlessly
  if (probe.connected && probe.hasServers) {
    return {
      mode,
      active: "prisma",
      databaseConnected: true,
      message: "Connected to PostgreSQL via PrismaPg adapter",
    };
  }

  return {
    mode,
    active: "mock",
    databaseConnected: probe.connected,
    message: probe.connected
      ? "PostgreSQL connected (unseeded); running with Demo Mock Dataset"
      : "PostgreSQL unavailable; running seamlessly on Demo Mock Dataset",
  };
}

export async function getWsusRepository(): Promise<WsusRepository> {
  const status = await getDataSourceStatus();
  return status.active === "prisma" ? prismaRepository : mockRepository;
}

export function invalidateDataSourceProbe(): void {
  globalForProbe.wsusDbProbe = undefined;
}
