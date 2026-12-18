import { prisma } from "@/server/db/prisma";

export function floorToFiveMinutes(date: Date): Date {
  const ms = 5 * 60 * 1000;
  return new Date(Math.floor(date.getTime() / ms) * ms);
}

export interface ServerUpdateSnapshotPayload {
  serverId: string;
  serverUpdateId: string;
  currentVersion: number;
  previousContentHash: string | null;
  newContentHash: string;
  approvalStatus: string;
  isDeclined: boolean;
  isSuperseded: boolean;
  installedCount: number;
  neededCount: number;
  failedCount: number;
  pendingRebootCount: number;
  notApplicableCount: number;
}

export interface ComputerSnapshotPayload {
  serverId: string;
  computerId: string;
  currentVersion: number;
  previousStatusHash: string | null;
  newStatusHash: string;
  clientStatus: string;
  rebootRequired: boolean;
  operatingSystem: string;
  ipAddress: string;
  installedCount: number;
  neededCount: number;
  failedCount: number;
}

export function shouldCreateSnapshot(
  previousHash: string | null | undefined,
  newHash: string
): boolean {
  return !previousHash || previousHash !== newHash;
}

export function nextVersionNumber(
  currentVersion: number | null | undefined,
  previousHash: string | null | undefined,
  newHash: string
): number {
  const base = currentVersion && currentVersion > 0 ? currentVersion : 1;
  if (!previousHash) return base;
  return previousHash !== newHash ? base + 1 : base;
}

/**
 * Persists change-only ServerUpdateSnapshot when contentHash changes.
 * Returns true if a new snapshot version was recorded.
 */
export async function recordServerUpdateSnapshotIfChanged(
  payload: ServerUpdateSnapshotPayload
): Promise<boolean> {
  if (!shouldCreateSnapshot(payload.previousContentHash, payload.newContentHash)) {
    return false;
  }

  await prisma.serverUpdateSnapshot.upsert({
    where: {
      serverUpdateId_version: {
        serverUpdateId: payload.serverUpdateId,
        version: payload.currentVersion,
      },
    },
    create: {
      serverId: payload.serverId,
      serverUpdateId: payload.serverUpdateId,
      version: payload.currentVersion,
      contentHash: payload.newContentHash,
      approvalStatus: payload.approvalStatus,
      isDeclined: payload.isDeclined,
      isSuperseded: payload.isSuperseded,
      installedCount: payload.installedCount,
      neededCount: payload.neededCount,
      failedCount: payload.failedCount,
      pendingRebootCount: payload.pendingRebootCount,
      notApplicableCount: payload.notApplicableCount,
    },
    update: {},
  });

  return true;
}

/**
 * Persists change-only ComputerStatusSnapshot when statusHash changes.
 */
export async function recordComputerSnapshotIfChanged(
  payload: ComputerSnapshotPayload
): Promise<boolean> {
  if (!shouldCreateSnapshot(payload.previousStatusHash, payload.newStatusHash)) {
    return false;
  }

  await prisma.computerStatusSnapshot.upsert({
    where: {
      computerId_version: {
        computerId: payload.computerId,
        version: payload.currentVersion,
      },
    },
    create: {
      serverId: payload.serverId,
      computerId: payload.computerId,
      version: payload.currentVersion,
      statusHash: payload.newStatusHash,
      clientStatus: payload.clientStatus,
      rebootRequired: payload.rebootRequired,
      operatingSystem: payload.operatingSystem,
      ipAddress: payload.ipAddress,
      installedCount: payload.installedCount,
      neededCount: payload.neededCount,
      failedCount: payload.failedCount,
    },
    update: {},
  });

  return true;
}

/**
 * Upserts the 5-minute MonitoringSnapshot bucket for a WSUS server.
 */
export async function upsertFiveMinuteMonitoringSnapshot(
  serverId: string,
  capturedAt = new Date()
): Promise<void> {
  const bucketDate = floorToFiveMinutes(capturedAt);

  const [computers, statusCounts] = await Promise.all([
    prisma.computer.findMany({
      where: { serverId, isMissingFromSource: false },
      select: { clientStatus: true },
    }),
    prisma.computerUpdateStatus.groupBy({
      by: ["installationStatus"],
      where: {
        serverId,
        serverUpdate: {
          approvalStatus: "approved",
          isSuperseded: false,
          isMissingFromSource: false,
        },
      },
      _count: { _all: true },
    }),
  ]);

  const totalClients = computers.length;
  const reportingClients = computers.filter((c) => c.clientStatus === "reporting").length;
  const notReportingClients = totalClients - reportingClients;

  let installedUpdates = 0;
  let pendingUpdates = 0;
  let failedUpdates = 0;

  for (const row of statusCounts) {
    if (
      row.installationStatus === "installed" ||
      row.installationStatus === "installed_pending_reboot"
    ) {
      installedUpdates += row._count._all;
    } else if (
      row.installationStatus === "needed" ||
      row.installationStatus === "pending"
    ) {
      pendingUpdates += row._count._all;
    } else if (row.installationStatus === "failed") {
      failedUpdates += row._count._all;
    }
  }

  const required = installedUpdates + pendingUpdates + failedUpdates;
  const complianceRate =
    required > 0 ? Number(((installedUpdates / required) * 100).toFixed(1)) : 100;

  await prisma.monitoringSnapshot.upsert({
    where: {
      serverId_snapshotDate: {
        serverId,
        snapshotDate: bucketDate,
      },
    },
    create: {
      serverId,
      snapshotDate: bucketDate,
      totalClients,
      reportingClients,
      notReportingClients,
      installedUpdates,
      pendingUpdates,
      failedUpdates,
      complianceRate,
    },
    update: {
      totalClients,
      reportingClients,
      notReportingClients,
      installedUpdates,
      pendingUpdates,
      failedUpdates,
      complianceRate,
    },
  });
}
