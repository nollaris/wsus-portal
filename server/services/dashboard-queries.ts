import { prisma } from "@/server/db/prisma";

export interface ServerPatchComparisonRow {
  updateId: string;
  canonicalFingerprint: string;
  primaryKbNumber: string | null;
  title: string;
  classificationName: string;
  msrcSeverity: string;
  releaseDate: string;
  servers: Array<{
    serverId: string;
    serverName: string;
    serverUpdateId: string;
    localPatchId: string;
    approvalStatus: string;
    isSuperseded: boolean;
    installedCount: number;
    neededCount: number;
    failedCount: number;
    version: number;
  }>;
}

export async function searchUpdatesByKbOptimized(
  kbQuery: string,
  limit = 25
) {
  const normalized = kbQuery.trim().toUpperCase();
  const numericOnly = normalized.replace(/^KB/, "");
  const kbCandidate = numericOnly ? `KB${numericOnly}` : normalized;

  return prisma.update.findMany({
    where: {
      OR: [
        { kbArticles: { some: { kbNumber: { contains: kbCandidate } } } },
        { primaryKbNumber: { contains: kbCandidate } },
        { title: { contains: kbQuery.trim(), mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      canonicalFingerprint: true,
      primaryKbNumber: true,
      title: true,
      msrcSeverity: true,
      releaseDate: true,
      classification: { select: { name: true, slug: true } },
      serverUpdates: {
        where: { isMissingFromSource: false },
        select: {
          id: true,
          serverId: true,
          approvalStatus: true,
          isSuperseded: true,
          installedCount: true,
          neededCount: true,
          failedCount: true,
          server: { select: { name: true } },
        },
      },
    },
    orderBy: { releaseDate: "desc" },
    take: limit,
  });
}

export async function getMultiServerPatchComparison(options: {
  serverIds?: string[];
  approvalStatus?: string;
  onlyDifferences?: boolean;
  take?: number;
  skip?: number;
} = {}): Promise<ServerPatchComparisonRow[]> {
  const updates = await prisma.update.findMany({
    where: {
      serverUpdates: {
        some: {
          isMissingFromSource: false,
          ...(options.serverIds && options.serverIds.length > 0
            ? { serverId: { in: options.serverIds } }
            : {}),
          ...(options.approvalStatus
            ? { approvalStatus: options.approvalStatus }
            : {}),
        },
      },
    },
    select: {
      id: true,
      canonicalFingerprint: true,
      primaryKbNumber: true,
      title: true,
      msrcSeverity: true,
      releaseDate: true,
      classification: { select: { name: true } },
      serverUpdates: {
        where: {
          isMissingFromSource: false,
          ...(options.serverIds && options.serverIds.length > 0
            ? { serverId: { in: options.serverIds } }
            : {}),
        },
        select: {
          id: true,
          serverId: true,
          localPatchId: true,
          approvalStatus: true,
          isSuperseded: true,
          installedCount: true,
          neededCount: true,
          failedCount: true,
          version: true,
          server: { select: { name: true } },
        },
      },
    },
    orderBy: { releaseDate: "desc" },
    take: options.take ?? 100,
    skip: options.skip ?? 0,
  });

  const rows: ServerPatchComparisonRow[] = updates.map((u) => ({
    updateId: u.id,
    canonicalFingerprint: u.canonicalFingerprint,
    primaryKbNumber: u.primaryKbNumber,
    title: u.title,
    classificationName: u.classification.name,
    msrcSeverity: u.msrcSeverity,
    releaseDate: u.releaseDate.toISOString(),
    servers: u.serverUpdates.map((su) => ({
      serverId: su.serverId,
      serverName: su.server.name,
      serverUpdateId: su.id,
      localPatchId: su.localPatchId,
      approvalStatus: su.approvalStatus,
      isSuperseded: su.isSuperseded,
      installedCount: su.installedCount,
      neededCount: su.neededCount,
      failedCount: su.failedCount,
      version: su.version,
    })),
  }));

  if (options.onlyDifferences) {
    return rows.filter((r) => {
      const states = new Set(r.servers.map((s) => s.approvalStatus));
      return states.size > 1;
    });
  }

  return rows;
}

export async function getServerComplianceSummaryOptimized(serverId?: string) {
  return prisma.computerUpdateStatus.groupBy({
    by: ["serverId", "installationStatus"],
    where: {
      ...(serverId && serverId !== "all" ? { serverId } : {}),
      serverUpdate: {
        approvalStatus: "approved",
        isSuperseded: false,
        isMissingFromSource: false,
      },
    },
    _count: { _all: true },
  });
}

export async function getServerUpdateHistory(
  serverUpdateId: string,
  limit = 50
) {
  return prisma.serverUpdateSnapshot.findMany({
    where: { serverUpdateId },
    orderBy: { version: "desc" },
    take: limit,
    select: {
      id: true,
      version: true,
      approvalStatus: true,
      isDeclined: true,
      isSuperseded: true,
      installedCount: true,
      neededCount: true,
      failedCount: true,
      pendingRebootCount: true,
      notApplicableCount: true,
      capturedAt: true,
    },
  });
}

export async function getRecentSyncRuns(serverId?: string, limit = 50) {
  return prisma.syncRun.findMany({
    where: serverId && serverId !== "all" ? { serverId } : undefined,
    orderBy: { startedAt: "desc" },
    take: limit,
    include: {
      server: { select: { name: true } },
    },
  });
}
