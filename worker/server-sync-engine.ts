import { prisma } from "@/server/db/prisma";
import {
  classifyWsusConnectionError,
  createWsusClientForServer,
} from "@/server/wsus-client/factory";
import type {
  WsusComputerSummary,
  WsusUpdateDetail,
  WsusUpdateSummary,
} from "@/server/wsus-client/types";
import {
  detectUpdateArchitecture,
  mapWsusInstallationState,
  normalizeComputerArchitecture,
} from "@/server/services/architecture";
import {
  computeCanonicalUpdateIdentity,
  computeComputerStatusHash,
  computeServerUpdateContentHash,
  computeUpdateMetadataHash,
  extractPrimaryKbNumber,
  inferProductFromTitle,
  normalizeKbArticles,
  slugifyClassification,
} from "@/server/services/canonical-identity";
import { withAdvisoryLock } from "./advisory-lock";
import {
  nextVersionNumber,
  recordComputerSnapshotIfChanged,
  recordServerUpdateSnapshotIfChanged,
  upsertFiveMinuteMonitoringSnapshot,
} from "./snapshot-manager";

export type SyncMode = "incremental" | "full" | "manual";

export interface SyncServerResult {
  serverId: string;
  serverName: string;
  status: "succeeded" | "partial" | "failed" | "skipped";
  syncMode: SyncMode;
  syncRunId?: string;
  durationMs: number;
  computersSynced: number;
  updatesSynced: number;
  statusesSynced: number;
  snapshotsCreated: number;
  errorMessage?: string;
}

const FULL_CATALOG_INTERVAL_HOURS =
  Number(process.env.WSUS_FULL_CATALOG_INTERVAL_HOURS ?? "6") || 6;
const MAX_DETAIL_FETCHES_PER_RUN = 60;

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;

  async function runNext() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(items.length, 1)) },
    () => runNext()
  );
  await Promise.all(workers);
  return results;
}

function deriveClientStatus(
  c: WsusComputerSummary,
  notReportingHours: number,
  staleClientDays: number,
  nowMs: number
): string {
  if ((c.lastSyncResult ?? "").toLowerCase() === "failed") {
    return "error";
  }
  if (!c.lastReportedStatusTimeUtc) {
    return "never_reported";
  }
  const reportedMs = Date.parse(c.lastReportedStatusTimeUtc);
  if (Number.isNaN(reportedMs)) return "not_reporting";
  const ageHours = (nowMs - reportedMs) / 3_600_000;
  if (ageHours >= staleClientDays * 24) return "stale";
  if (ageHours >= notReportingHours) return "not_reporting";
  return "reporting";
}

function deriveMsrcSeverity(raw?: string | null): string {
  const val = (raw ?? "").trim();
  if (
    val === "Critical" ||
    val === "Important" ||
    val === "Moderate" ||
    val === "Low" ||
    val === "Unspecified"
  ) {
    return val;
  }
  return "Unspecified";
}

function deriveApprovalStatus(u: { isApproved: boolean; isDeclined: boolean }): string {
  if (u.isDeclined) return "declined";
  if (u.isApproved) return "approved";
  return "not_approved";
}

function mapUpstreamSyncResult(raw?: string | null): string {
  const val = (raw ?? "").toLowerCase();
  if (val.includes("succeed")) return "succeeded";
  if (val.includes("fail") || val.includes("error")) return "failed";
  if (val.includes("cancel") || val.includes("warn")) return "warning";
  return "succeeded";
}

export async function syncSingleServer(
  serverId: string,
  options: { mode?: SyncMode } = {}
): Promise<SyncServerResult> {
  const startedAt = new Date();
  const requestedMode = options.mode ?? "incremental";

  const server = await prisma.wsusServer.findUnique({ where: { id: serverId } });
  if (!server || server.deletedAt) {
    return {
      serverId,
      serverName: server?.name ?? "Unknown",
      status: "failed",
      syncMode: requestedMode,
      durationMs: 0,
      computersSynced: 0,
      updatesSynced: 0,
      statusesSynced: 0,
      snapshotsCreated: 0,
      errorMessage: server?.deletedAt ? "WSUS server is deactivated" : "WSUS server not found",
    };
  }

  if (!server.monitoringEnabled) {
    return {
      serverId: server.id,
      serverName: server.name,
      status: "skipped",
      syncMode: requestedMode,
      durationMs: 0,
      computersSynced: 0,
      updatesSynced: 0,
      statusesSynced: 0,
      snapshotsCreated: 0,
      errorMessage: "WSUS server monitoring is disabled",
    };
  }

  const lockResult = await withAdvisoryLock(`server:${server.id}`, async () => {
    const isFullCatalogDue =
      requestedMode === "full" ||
      !server.lastFullCatalogSyncAt ||
      Date.now() - server.lastFullCatalogSyncAt.getTime() >=
        FULL_CATALOG_INTERVAL_HOURS * 3_600_000;

    const effectiveMode: SyncMode =
      requestedMode === "manual"
        ? isFullCatalogDue
          ? "full"
          : "manual"
        : isFullCatalogDue
          ? "full"
          : "incremental";

    const syncRun = await prisma.syncRun.create({
      data: {
        serverId: server.id,
        syncMode: effectiveMode,
        status: "running",
        startedAt,
      },
    });

    let client;
    try {
      client = createWsusClientForServer(server).client;
    } catch (credErr) {
      const classified = classifyWsusConnectionError(credErr);
      await finalizeFailedSync(
        server.id,
        syncRun.id,
        startedAt,
        classified.message,
        classified.status
      );
      return {
        serverId: server.id,
        serverName: server.name,
        status: "failed" as const,
        syncMode: effectiveMode,
        syncRunId: syncRun.id,
        durationMs: Date.now() - startedAt.getTime(),
        computersSynced: 0,
        updatesSynced: 0,
        statusesSynced: 0,
        snapshotsCreated: 0,
        errorMessage: classified.message,
      };
    }

    const warnings: string[] = [];
    let computersSynced = 0;
    let updatesSynced = 0;
    let statusesSynced = 0;
    let snapshotsCreated = 0;

    try {
      // Load monitoring thresholds for client status classification
      const settings = await prisma.systemSetting.findMany({
        where: { key: { in: ["notReportingHours", "staleClientDays"] } },
      });
      const settingMap = new Map(settings.map((s) => [s.key, Number(s.value)]));
      const notReportingHours = settingMap.get("notReportingHours") || 24;
      const staleClientDays = settingMap.get("staleClientDays") || 7;

      // Stage 1: Health & Server Configuration
      const [health, serverConfig] = await Promise.all([
        client.getHealth(),
        client.getServerConfiguration().catch(() => null),
      ]);

      await prisma.wsusServer.update({
        where: { id: server.id },
        data: {
          connectionStatus: health.bridge.connected ? "connected" : "degraded",
          serverVersion:
            health.bridge.wsusServerVersion ??
            serverConfig?.serverVersion ??
            server.serverVersion,
          wsusServerGuid: serverConfig?.serverId ?? server.wsusServerGuid,
          lastConnectedAt: new Date(),
        },
      });

      // Stage 2: Classifications & Computer Groups
      const [apiClassifications, apiGroups] = await Promise.all([
        client.getClassifications(),
        client.getGroups(),
      ]);

      const classificationByTitle = new Map<string, string>();
      for (const cls of apiClassifications) {
        const title = (cls.title ?? "").trim();
        if (!title) continue;
        const slug = slugifyClassification(title);
        const existing = await prisma.updateClassification.findFirst({
          where: {
            OR: [
              cls.id ? { wsusGuid: cls.id } : { slug },
              { slug },
              { name: title },
            ],
          },
        });
        const record = existing
          ? await prisma.updateClassification.update({
              where: { id: existing.id },
              data: {
                wsusGuid: cls.id ?? existing.wsusGuid,
                description: cls.description ?? existing.description,
              },
            })
          : await prisma.updateClassification.create({
              data: {
                wsusGuid: cls.id ?? null,
                slug,
                name: title,
                description: cls.description ?? "",
              },
            });
        classificationByTitle.set(title.toLowerCase(), record.id);
      }

      const defaultClassificationId =
        classificationByTitle.get("updates") ??
        classificationByTitle.values().next().value;
      if (!defaultClassificationId) {
        throw new Error("No update classifications available from WSUS API");
      }

      const groupByWsusId = new Map<string, { id: string; name: string; isBuiltIn: boolean }>();
      let fallbackGroupId: string | null = null;
      for (const grp of apiGroups) {
        const name = (grp.name ?? "").trim();
        if (!name) continue;
        const existing = await prisma.computerGroup.findFirst({
          where: {
            serverId: server.id,
            OR: [
              grp.id ? { wsusGroupId: grp.id } : { name },
              { name },
            ],
          },
        });
        const saved = existing
          ? await prisma.computerGroup.update({
              where: { id: existing.id },
              data: {
                wsusGroupId: grp.id ?? existing.wsusGroupId,
                parentWsusGroupId: grp.parentGroupId ?? null,
                isBuiltIn: grp.isBuiltIn,
                computerCount: grp.computerCount,
                name,
              },
            })
          : await prisma.computerGroup.create({
              data: {
                serverId: server.id,
                wsusGroupId: grp.id ?? null,
                parentWsusGroupId: grp.parentGroupId ?? null,
                name,
                description: grp.isBuiltIn ? "Built-in WSUS group" : "WSUS target group",
                isBuiltIn: grp.isBuiltIn,
                computerCount: grp.computerCount,
              },
            });
        if (grp.id) {
          groupByWsusId.set(grp.id, {
            id: saved.id,
            name: saved.name,
            isBuiltIn: saved.isBuiltIn,
          });
        }
        if (name === "All Computers" || !fallbackGroupId) {
          fallbackGroupId = saved.id;
        }
      }

      // Stage 3: Computers & Group Memberships
      const apiComputers = await client.getComputers(200);
      const existingComputers = await prisma.computer.findMany({
        where: { serverId: server.id },
      });
      const compByWsusId = new Map(
        existingComputers
          .filter((c) => c.wsusComputerId)
          .map((c) => [c.wsusComputerId as string, c])
      );
      const compByName = new Map(
        existingComputers.map((c) => [c.computerName.toLowerCase(), c])
      );

      const seenComputerIds = new Set<string>();
      const computerIdByWsusId = new Map<string, string>();
      const nowMs = Date.now();

      // Pre-fetch detail (osArchitecture & clientVersion) with bounded concurrency for computers missing metadata
      const detailByWsusCompId = new Map<string, { osArchitecture?: string | null; clientVersion?: string | null }>();
      const computersNeedingDetail = apiComputers.filter((c) => {
        const wsusCompId = (c.id ?? "").trim();
        const fqdn = (c.fullDomainName ?? "").trim();
        if (!wsusCompId || !fqdn) return false;
        const shortName = fqdn.split(".")[0].toUpperCase();
        const existing =
          compByWsusId.get(wsusCompId) ?? compByName.get(shortName.toLowerCase());
        return (
          !existing ||
          !existing.clientVersion ||
          !existing.architecture ||
          existing.architecture === "UNKNOWN"
        );
      });

      await mapWithConcurrency(computersNeedingDetail, 5, async (c) => {
        const wsusCompId = (c.id ?? "").trim();
        if (!wsusCompId) return;
        try {
          const detail = await client.getComputerDetail(wsusCompId);
          detailByWsusCompId.set(wsusCompId, {
            osArchitecture: detail.osArchitecture,
            clientVersion: detail.clientVersion,
          });
        } catch {
          // Non-fatal: computer stays UNKNOWN if WSUS API detail lookup fails
        }
      });

      for (const c of apiComputers) {
        const wsusCompId = (c.id ?? "").trim();
        const fqdn = (c.fullDomainName ?? "").trim();
        if (!wsusCompId || !fqdn) continue;
        const shortName = fqdn.split(".")[0].toUpperCase();
        const existing =
          compByWsusId.get(wsusCompId) ?? compByName.get(shortName.toLowerCase());

        const apiGroupIds = (c.groupIds ?? []).filter((gid) =>
          groupByWsusId.has(gid)
        );
        const mappedGroups = apiGroupIds
          .map((gid) => groupByWsusId.get(gid)!)
          .filter(Boolean);
        const primaryGroup =
          mappedGroups.find((g) => !g.isBuiltIn) ??
          mappedGroups.find((g) => g.name === "All Computers") ??
          mappedGroups[0];
        const primaryGroupId = primaryGroup?.id ?? fallbackGroupId;

        const clientStatus = deriveClientStatus(
          c,
          notReportingHours,
          staleClientDays,
          nowMs
        );
        const operatingSystem = (c.osDescription ?? "Windows").trim() || "Windows";
        const ipAddress = (c.ipAddress ?? "0.0.0.0").trim() || "0.0.0.0";

        const fetchedDetail = detailByWsusCompId.get(wsusCompId);
        const architecture = fetchedDetail?.osArchitecture
          ? normalizeComputerArchitecture(fetchedDetail.osArchitecture)
          : existing?.architecture
            ? normalizeComputerArchitecture(existing.architecture)
            : "UNKNOWN";
        const clientVersion =
          fetchedDetail?.clientVersion ?? existing?.clientVersion ?? null;

        const newStatusHash = computeComputerStatusHash({
          clientStatus,
          rebootRequired: c.needsReboot,
          operatingSystem,
          ipAddress,
          installedCount: c.installedCount,
          neededCount: c.neededCount,
          failedCount: c.failedCount,
          groupIds: apiGroupIds,
        });

        const nextCompVersion = nextVersionNumber(
          existing?.version,
          existing?.statusHash,
          newStatusHash
        );

        const savedComp = existing
          ? await prisma.computer.update({
              where: { id: existing.id },
              data: {
                wsusComputerId: wsusCompId,
                groupId: primaryGroupId,
                computerName: shortName,
                fqdn,
                ipAddress,
                operatingSystem,
                architecture,
                hardwareMake: c.make ?? existing.hardwareMake,
                hardwareModel: c.model ?? existing.hardwareModel,
                clientVersion,
                lastStatusReportAt: c.lastReportedStatusTimeUtc
                  ? new Date(c.lastReportedStatusTimeUtc)
                  : null,
                lastSyncAt: c.lastSyncTimeUtc ? new Date(c.lastSyncTimeUtc) : null,
                lastContactAt: c.lastReportedStatusTimeUtc
                  ? new Date(c.lastReportedStatusTimeUtc)
                  : null,
                lastSyncResult: c.lastSyncResult ?? null,
                clientStatus,
                rebootRequired: c.needsReboot,
                installedCount: c.installedCount,
                neededCount: c.neededCount,
                failedCount: c.failedCount,
                isMissingFromSource: false,
                missingSince: null,
                statusHash: newStatusHash,
                version: nextCompVersion,
              },
            })
          : await prisma.computer.create({
              data: {
                serverId: server.id,
                groupId: primaryGroupId,
                wsusComputerId: wsusCompId,
                computerName: shortName,
                fqdn,
                ipAddress,
                operatingSystem,
                architecture,
                hardwareMake: c.make ?? null,
                hardwareModel: c.model ?? null,
                clientVersion,
                lastStatusReportAt: c.lastReportedStatusTimeUtc
                  ? new Date(c.lastReportedStatusTimeUtc)
                  : null,
                lastSyncAt: c.lastSyncTimeUtc ? new Date(c.lastSyncTimeUtc) : null,
                lastContactAt: c.lastReportedStatusTimeUtc
                  ? new Date(c.lastReportedStatusTimeUtc)
                  : null,
                lastSyncResult: c.lastSyncResult ?? null,
                clientStatus,
                rebootRequired: c.needsReboot,
                installedCount: c.installedCount,
                neededCount: c.neededCount,
                failedCount: c.failedCount,
                statusHash: newStatusHash,
                version: 1,
              },
            });

        seenComputerIds.add(savedComp.id);
        computerIdByWsusId.set(wsusCompId, savedComp.id);
        computersSynced++;

        // Sync multi-group memberships
        const targetGroupIds = mappedGroups.map((g) => g.id);
        if (targetGroupIds.length > 0) {
          await prisma.computerGroupMembership.deleteMany({
            where: {
              computerId: savedComp.id,
              groupId: { notIn: targetGroupIds },
            },
          });
          await prisma.computerGroupMembership.createMany({
            data: targetGroupIds.map((gid) => ({
              computerId: savedComp.id,
              groupId: gid,
            })),
            skipDuplicates: true,
          });
        }

        const snapCreated = await recordComputerSnapshotIfChanged({
          serverId: server.id,
          computerId: savedComp.id,
          currentVersion: nextCompVersion,
          previousStatusHash: existing?.statusHash ?? null,
          newStatusHash,
          clientStatus,
          rebootRequired: c.needsReboot,
          operatingSystem,
          ipAddress,
          installedCount: c.installedCount,
          neededCount: c.neededCount,
          failedCount: c.failedCount,
        });
        if (snapCreated) snapshotsCreated++;
      }

      if (effectiveMode === "full" && seenComputerIds.size > 0) {
        await prisma.computer.updateMany({
          where: {
            serverId: server.id,
            id: { notIn: [...seenComputerIds] },
            isMissingFromSource: false,
          },
          data: {
            isMissingFromSource: true,
            missingSince: new Date(),
          },
        });
      }

      // Stage 4: Updates & Canonical Patch Identity
      let apiUpdates: WsusUpdateSummary[] = [];
      if (effectiveMode === "full") {
        apiUpdates = await client.getUpdates({ pageSize: 200 });
      } else {
        const sinceIso = server.lastSyncAt
          ? new Date(server.lastSyncAt.getTime() - 15 * 60_000).toISOString()
          : undefined;
        const [approvedUpdates, recentUpdates] = await Promise.all([
          client.getUpdates({ approvalState: "Approved", pageSize: 200 }),
          sinceIso
            ? client.getUpdates({ fromDateUtc: sinceIso, pageSize: 200 })
            : Promise.resolve([]),
        ]);
        const dedup = new Map<string, WsusUpdateSummary>();
        for (const item of [...approvedUpdates, ...recentUpdates]) {
          if (item.updateId) dedup.set(item.updateId, item);
        }
        apiUpdates = [...dedup.values()];
      }

      // Preload existing ServerUpdates and matching canonical Updates
      const existingServerUpdates = await prisma.serverUpdate.findMany({
        where: { serverId: server.id },
        include: { update: true },
      });
      const suByLocalPatchId = new Map(
        existingServerUpdates.map((su) => [su.localPatchId, su])
      );

      const candidateFingerprints = apiUpdates
        .filter((u) => u.updateId)
        .map((u) =>
          computeCanonicalUpdateIdentity({
            serverId: server.id,
            localPatchId: u.updateId!,
            updateGuid: u.updateId,
            revisionNumber: u.revisionNumber,
          }).canonicalFingerprint
        );

      const existingCanonicalUpdates = await prisma.update.findMany({
        where: { canonicalFingerprint: { in: candidateFingerprints } },
      });
      const canonicalByFp = new Map(
        existingCanonicalUpdates.map((u) => [u.canonicalFingerprint, u])
      );

      const seenServerUpdateIds = new Set<string>();
      const touchedServerUpdates: Array<{
        serverUpdateId: string;
        updateId: string;
        localPatchId: string;
        approvalStatus: string;
        isApproved: boolean;
        isDeclined: boolean;
        isSuperseded: boolean;
        hasStaleApprovals: boolean;
        previousContentHash: string | null;
        previousVersion: number;
        installedCount: number;
        neededCount: number;
        failedCount: number;
        pendingRebootCount: number;
        notApplicableCount: number;
        unknownCount: number;
      }> = [];

      let detailFetchCount = 0;

      for (const u of apiUpdates) {
        const localPatchId = (u.updateId ?? "").trim();
        if (!localPatchId) continue;

        const clsTitle = (u.classification ?? "Updates").trim();
        const classificationId =
          classificationByTitle.get(clsTitle.toLowerCase()) ??
          defaultClassificationId;

        const identity = computeCanonicalUpdateIdentity({
          serverId: server.id,
          localPatchId,
          updateGuid: u.updateId,
          revisionNumber: u.revisionNumber,
        });

        let canonical = canonicalByFp.get(identity.canonicalFingerprint);
        const existingSu = suByLocalPatchId.get(localPatchId);

        const shouldEnrichDetail =
          detailFetchCount < MAX_DETAIL_FETCHES_PER_RUN &&
          ((!canonical && u.isApproved && !u.isSuperseded) ||
            (canonical &&
              !canonical.description &&
              u.isApproved &&
              !u.isSuperseded));

        let detail: WsusUpdateDetail | null = null;
        if (shouldEnrichDetail) {
          detailFetchCount++;
          try {
            detail = await client.getUpdateDetail(localPatchId);
          } catch {
            // Non-fatal: continue with summary metadata
          }
        }

        const title = (u.title ?? "Untitled Update").trim();
        const description = (detail?.description ?? canonical?.description ?? "").trim();
        const kbArticles = normalizeKbArticles(u.knowledgebaseArticles);
        const primaryKbNumber = extractPrimaryKbNumber(kbArticles, title);
        const msrcSeverity = deriveMsrcSeverity(u.msrcSeverity);
        const releaseDate = new Date(u.creationDateUtc);
        const releaseDateIso = Number.isNaN(releaseDate.getTime())
          ? new Date().toISOString()
          : releaseDate.toISOString();

        const metadataHash = computeUpdateMetadataHash({
          title,
          description,
          classificationId,
          msrcSeverity,
          releaseDateIso,
          kbNumbers: kbArticles,
        });

        const detectedArchitecture = detectUpdateArchitecture({
          title,
          fileNames: detail?.files?.map((f) => f.fileName),
          productTitles: detail?.productTitles ?? undefined,
        });

        if (!canonical) {
          canonical = await prisma.update.upsert({
            where: { canonicalFingerprint: identity.canonicalFingerprint },
            create: {
              canonicalFingerprint: identity.canonicalFingerprint,
              identityStrategy: identity.identityStrategy,
              updateGuid: identity.updateGuid,
              revisionNumber: identity.revisionNumber,
              classificationId,
              primaryKbNumber,
              title,
              description,
              product: inferProductFromTitle(title, detail?.productTitles),
              architecture: detectedArchitecture,
              msrcSeverity,
              releaseDate: new Date(releaseDateIso),
              releaseNotesUrl: detail?.releaseNotes ?? null,
              isWsusInfrastructure: u.isWsusInfrastructureUpdate,
              requiresLicenseAcceptance: u.requiresLicenseAgreementAcceptance,
              metadataHash,
              metadataVersion: 1,
            },
            update: {
              title,
              msrcSeverity,
            },
          });
          canonicalByFp.set(identity.canonicalFingerprint, canonical);

          await prisma.updateMetadataVersion.upsert({
            where: {
              updateId_version: {
                updateId: canonical.id,
                version: canonical.metadataVersion,
              },
            },
            create: {
              updateId: canonical.id,
              version: canonical.metadataVersion,
              metadataHash,
              title,
              description,
              msrcSeverity,
            },
            update: {},
          });
        } else if (canonical.metadataHash !== metadataHash && detail !== null) {
          const nextMetaVersion = canonical.metadataVersion + 1;
          canonical = await prisma.update.update({
            where: { id: canonical.id },
            data: {
              title,
              description,
              product: inferProductFromTitle(title, detail.productTitles),
              architecture: detectedArchitecture,
              msrcSeverity,
              releaseNotesUrl: detail.releaseNotes ?? canonical.releaseNotesUrl,
              metadataHash,
              metadataVersion: nextMetaVersion,
            },
          });
          canonicalByFp.set(identity.canonicalFingerprint, canonical);

          await prisma.updateMetadataVersion.create({
            data: {
              updateId: canonical.id,
              version: nextMetaVersion,
              metadataHash,
              title,
              description,
              msrcSeverity,
            },
          });
        }

        if (kbArticles.length > 0) {
          await prisma.updateKbArticle.createMany({
            data: kbArticles.map((kbNumber) => ({
              updateId: canonical!.id,
              kbNumber,
            })),
            skipDuplicates: true,
          });
        }

        const approvalStatus = deriveApprovalStatus(u);
        const installedCount = existingSu?.installedCount ?? 0;
        const neededCount = existingSu?.neededCount ?? 0;
        const failedCount = existingSu?.failedCount ?? 0;
        const pendingRebootCount = existingSu?.pendingRebootCount ?? 0;
        const notApplicableCount = existingSu?.notApplicableCount ?? 0;
        const unknownCount = existingSu?.unknownCount ?? 0;

        const initialContentHash = computeServerUpdateContentHash({
          approvalStatus,
          isDeclined: u.isDeclined,
          isSuperseded: u.isSuperseded,
          hasStaleApprovals: u.hasStaleUpdateApprovals,
          installedCount,
          neededCount,
          failedCount,
          pendingRebootCount,
          notApplicableCount,
          unknownCount,
        });

        const savedSu = existingSu
          ? await prisma.serverUpdate.update({
              where: { id: existingSu.id },
              data: {
                updateId: canonical.id,
                localUpdateGuid: u.updateId ?? existingSu.localUpdateGuid,
                localRevisionNumber: u.revisionNumber,
                arrivalDate: u.arrivalDateUtc ? new Date(u.arrivalDateUtc) : null,
                approvalStatus,
                isApproved: u.isApproved,
                isDeclined: u.isDeclined,
                isSuperseded: u.isSuperseded,
                hasStaleApprovals: u.hasStaleUpdateApprovals,
                isMissingFromSource: false,
                missingSince: null,
                lastSeenAt: new Date(),
              },
            })
          : await prisma.serverUpdate.create({
              data: {
                serverId: server.id,
                updateId: canonical.id,
                localPatchId,
                localUpdateGuid: u.updateId ?? null,
                localRevisionNumber: u.revisionNumber,
                arrivalDate: u.arrivalDateUtc ? new Date(u.arrivalDateUtc) : null,
                approvalStatus,
                isApproved: u.isApproved,
                isDeclined: u.isDeclined,
                isSuperseded: u.isSuperseded,
                hasStaleApprovals: u.hasStaleUpdateApprovals,
                contentHash: initialContentHash,
                version: 1,
              },
            });

        seenServerUpdateIds.add(savedSu.id);
        updatesSynced++;

        touchedServerUpdates.push({
          serverUpdateId: savedSu.id,
          updateId: canonical.id,
          localPatchId,
          approvalStatus,
          isApproved: u.isApproved,
          isDeclined: u.isDeclined,
          isSuperseded: u.isSuperseded,
          hasStaleApprovals: u.hasStaleUpdateApprovals,
          previousContentHash: existingSu?.contentHash ?? null,
          previousVersion: existingSu?.version ?? 1,
          installedCount,
          neededCount,
          failedCount,
          pendingRebootCount,
          notApplicableCount,
          unknownCount,
        });
      }

      if (effectiveMode === "full" && seenServerUpdateIds.size > 0) {
        await prisma.serverUpdate.updateMany({
          where: {
            serverId: server.id,
            id: { notIn: [...seenServerUpdateIds] },
            isMissingFromSource: false,
          },
          data: {
            isMissingFromSource: true,
            missingSince: new Date(),
          },
        });
      }

      // Stage 5: Approvals & Installation Statuses for active approved non-superseded updates
      const activeUpdates = touchedServerUpdates.filter(
        (su) => su.isApproved && !su.isSuperseded
      );

      if (activeUpdates.length > 0) {
        const existingStatuses = await prisma.computerUpdateStatus.findMany({
          where: {
            serverId: server.id,
            serverUpdateId: { in: activeUpdates.map((a) => a.serverUpdateId) },
          },
          select: {
            id: true,
            computerId: true,
            serverUpdateId: true,
            installationStatus: true,
          },
        });
        const existingStatusMap = new Map(
          existingStatuses.map((s) => [`${s.computerId}:${s.serverUpdateId}`, s])
        );

        await mapWithConcurrency(activeUpdates, 4, async (su) => {
          try {
            const [approvals, installStatuses] = await Promise.all([
              client.getUpdateApprovals(su.localPatchId).catch(() => []),
              client.getUpdateInstallationStatus(su.localPatchId, 200),
            ]);

            // Upsert Approvals
            for (const app of approvals) {
              const targetGroupName = (app.targetGroupName ?? "All Computers").trim();
              const matchedGroup = app.targetGroupId
                ? groupByWsusId.get(app.targetGroupId)
                : undefined;

              await prisma.updateApproval.upsert({
                where: {
                  serverUpdateId_targetGroupName: {
                    serverUpdateId: su.serverUpdateId,
                    targetGroupName,
                  },
                },
                create: {
                  serverId: server.id,
                  serverUpdateId: su.serverUpdateId,
                  groupId: matchedGroup?.id ?? null,
                  wsusApprovalId: app.approvalId ?? null,
                  targetGroupName,
                  action: app.action ?? "Install",
                  administratorName: app.administratorName ?? null,
                  approvedAt: app.creationDateUtc ? new Date(app.creationDateUtc) : null,
                },
                update: {
                  groupId: matchedGroup?.id ?? null,
                  wsusApprovalId: app.approvalId ?? null,
                  action: app.action ?? "Install",
                  administratorName: app.administratorName ?? null,
                  approvedAt: app.creationDateUtc ? new Date(app.creationDateUtc) : null,
                },
              });
            }

            let installed = 0;
            let needed = 0;
            let failed = 0;
            let pendingReboot = 0;
            let notApplicable = 0;
            let unknown = 0;

            const toCreate: Array<{
              serverId: string;
              computerId: string;
              serverUpdateId: string;
              updateId: string;
              installationStatus: string;
              installedAt: Date | null;
              lastAttemptAt: Date | null;
            }> = [];
            const toUpdate: Array<{
              id: string;
              installationStatus: string;
              installedAt: Date | null;
              lastAttemptAt: Date | null;
            }> = [];
            const statusTransitions: Array<{
              serverId: string;
              computerId: string;
              serverUpdateId: string;
              previousStatus: string | null;
              newStatus: string;
            }> = [];

            const now = new Date();
            for (const st of installStatuses) {
              const wsusCompId = (st.computerId ?? "").trim();
              const computerId = computerIdByWsusId.get(wsusCompId);
              if (!computerId) continue;

              const mappedStatus = mapWsusInstallationState(st.installationState);
              if (mappedStatus === "installed") installed++;
              else if (mappedStatus === "installed_pending_reboot") {
                installed++;
                pendingReboot++;
              } else if (mappedStatus === "needed") needed++;
              else if (mappedStatus === "failed") failed++;
              else if (mappedStatus === "unknown") unknown++;
              else notApplicable++;

              const prev = existingStatusMap.get(`${computerId}:${su.serverUpdateId}`);
              if (!prev) {
                toCreate.push({
                  serverId: server.id,
                  computerId,
                  serverUpdateId: su.serverUpdateId,
                  updateId: su.updateId,
                  installationStatus: mappedStatus,
                  installedAt:
                    mappedStatus === "installed" ||
                    mappedStatus === "installed_pending_reboot"
                      ? now
                      : null,
                  lastAttemptAt: mappedStatus === "failed" ? now : null,
                });
                if (mappedStatus !== "not_applicable") {
                  statusTransitions.push({
                    serverId: server.id,
                    computerId,
                    serverUpdateId: su.serverUpdateId,
                    previousStatus: null,
                    newStatus: mappedStatus,
                  });
                }
              } else if (prev.installationStatus !== mappedStatus) {
                toUpdate.push({
                  id: prev.id,
                  installationStatus: mappedStatus,
                  installedAt:
                    mappedStatus === "installed" ||
                    mappedStatus === "installed_pending_reboot"
                      ? now
                      : null,
                  lastAttemptAt: mappedStatus === "failed" ? now : null,
                });
                statusTransitions.push({
                  serverId: server.id,
                  computerId,
                  serverUpdateId: su.serverUpdateId,
                  previousStatus: prev.installationStatus,
                  newStatus: mappedStatus,
                });
              }
              statusesSynced++;
            }

            if (toCreate.length > 0 || toUpdate.length > 0) {
              await prisma.$transaction(async (tx) => {
                if (toCreate.length > 0) {
                  await tx.computerUpdateStatus.createMany({
                    data: toCreate,
                    skipDuplicates: true,
                  });
                }
                for (const item of toUpdate) {
                  await tx.computerUpdateStatus.update({
                    where: { id: item.id },
                    data: {
                      installationStatus: item.installationStatus,
                      installedAt: item.installedAt,
                      lastAttemptAt: item.lastAttemptAt,
                    },
                  });
                }
                if (statusTransitions.length > 0) {
                  await tx.updateStatusHistory.createMany({
                    data: statusTransitions,
                  });
                }
              });
            }

            su.installedCount = installed;
            su.neededCount = needed;
            su.failedCount = failed;
            su.pendingRebootCount = pendingReboot;
            su.notApplicableCount = notApplicable;
            su.unknownCount = unknown;
          } catch (err) {
            warnings.push(
              `Status fetch failed for update ${su.localPatchId}: ${
                err instanceof Error ? err.message : "unknown error"
              }`
            );
          }
        });
      }

      // Compute final ServerUpdate contentHash & record change-only snapshots
      for (const su of touchedServerUpdates) {
        const newContentHash = computeServerUpdateContentHash({
          approvalStatus: su.approvalStatus,
          isDeclined: su.isDeclined,
          isSuperseded: su.isSuperseded,
          hasStaleApprovals: su.hasStaleApprovals,
          installedCount: su.installedCount,
          neededCount: su.neededCount,
          failedCount: su.failedCount,
          pendingRebootCount: su.pendingRebootCount,
          notApplicableCount: su.notApplicableCount,
          unknownCount: su.unknownCount,
        });

        const nextVer = nextVersionNumber(
          su.previousVersion,
          su.previousContentHash,
          newContentHash
        );

        if (
          !su.previousContentHash ||
          su.previousContentHash !== newContentHash
        ) {
          await prisma.serverUpdate.update({
            where: { id: su.serverUpdateId },
            data: {
              installedCount: su.installedCount,
              neededCount: su.neededCount,
              failedCount: su.failedCount,
              pendingRebootCount: su.pendingRebootCount,
              notApplicableCount: su.notApplicableCount,
              unknownCount: su.unknownCount,
              contentHash: newContentHash,
              version: nextVer,
            },
          });

          const created = await recordServerUpdateSnapshotIfChanged({
            serverId: server.id,
            serverUpdateId: su.serverUpdateId,
            currentVersion: nextVer,
            previousContentHash: su.previousContentHash,
            newContentHash,
            approvalStatus: su.approvalStatus,
            isDeclined: su.isDeclined,
            isSuperseded: su.isSuperseded,
            installedCount: su.installedCount,
            neededCount: su.neededCount,
            failedCount: su.failedCount,
            pendingRebootCount: su.pendingRebootCount,
            notApplicableCount: su.notApplicableCount,
          });
          if (created) snapshotsCreated++;
        }
      }

      // Stage 6: Upstream WSUS Sync History & 5-minute MonitoringSnapshot
      try {
        const historyItems = await client.getSyncHistory(undefined, 2);
        for (const h of historyItems) {
          if (!h.id) continue;
          const start = new Date(h.startTimeUtc);
          const end = h.endTimeUtc ? new Date(h.endTimeUtc) : null;
          const durationSeconds =
            end && !Number.isNaN(end.getTime())
              ? Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000))
              : 0;
          await prisma.synchronizationHistory.upsert({
            where: {
              serverId_externalSyncId: {
                serverId: server.id,
                externalSyncId: h.id,
              },
            },
            create: {
              serverId: server.id,
              externalSyncId: h.id,
              startedAt: start,
              completedAt: end,
              durationSeconds,
              status: mapUpstreamSyncResult(h.result),
              triggerType: "scheduled",
              source: h.source ?? null,
              updatesReceived: (h.updatesAdded ?? 0) + (h.updatesRevised ?? 0),
              newUpdates: h.updatesAdded ?? 0,
              revisedUpdates: h.updatesRevised ?? 0,
              expiredUpdates: 0,
              errorMessage: h.errorText ? h.errorText : null,
            },
            update: {
              completedAt: end,
              durationSeconds,
              status: mapUpstreamSyncResult(h.result),
              errorMessage: h.errorText ? h.errorText : null,
            },
          });
        }
      } catch (err) {
        warnings.push(
          `Sync history fetch failed: ${
            err instanceof Error ? err.message : "unknown"
          }`
        );
      }

      const completedAt = new Date();
      await upsertFiveMinuteMonitoringSnapshot(server.id, completedAt);
      snapshotsCreated++;

      const durationMs = completedAt.getTime() - startedAt.getTime();
      const finalStatus = warnings.length > 0 ? "partial" : "succeeded";
      const intervalMin = server.syncIntervalMinutes || 5;
      const nextScheduledSyncAt = new Date(
        completedAt.getTime() + intervalMin * 60_000
      );

      await prisma.$transaction([
        prisma.wsusServer.update({
          where: { id: server.id },
          data: {
            connectionStatus: "connected",
            lastConnectedAt: completedAt,
            lastSyncAt: completedAt,
            lastFullCatalogSyncAt:
              effectiveMode === "full"
                ? completedAt
                : server.lastFullCatalogSyncAt,
            lastSyncStatus: finalStatus === "partial" ? "warning" : "succeeded",
            lastError: warnings.length > 0 ? warnings[0].slice(0, 300) : null,
            nextScheduledSyncAt,
          },
        }),
        prisma.syncRun.update({
          where: { id: syncRun.id },
          data: {
            status: finalStatus,
            completedAt,
            durationMs,
            computersSynced,
            updatesSynced,
            statusesSynced,
            snapshotsCreated,
            errorMessage: warnings.length > 0 ? warnings.slice(0, 5).join("; ") : null,
          },
        }),
      ]);

      if (requestedMode === "manual" || warnings.length > 0) {
        await prisma.activityLog.create({
          data: {
            eventType: "sync_completed",
            serverId: server.id,
            description: `${
              requestedMode === "manual" ? "Manual" : "Scheduled"
            } sync ${finalStatus} on ${server.name}`,
            status: warnings.length > 0 ? "warning" : "success",
            details: `mode=${effectiveMode}, computers=${computersSynced}, updates=${updatesSynced}, statuses=${statusesSynced}, snapshots=${snapshotsCreated}, durationMs=${durationMs}`,
          },
        });
      }

      return {
        serverId: server.id,
        serverName: server.name,
        status: finalStatus as "succeeded" | "partial",
        syncMode: effectiveMode,
        syncRunId: syncRun.id,
        durationMs,
        computersSynced,
        updatesSynced,
        statusesSynced,
        snapshotsCreated,
        errorMessage: warnings.length > 0 ? warnings[0] : undefined,
      };
    } catch (error) {
      const classified = classifyWsusConnectionError(error);
      await finalizeFailedSync(
        server.id,
        syncRun.id,
        startedAt,
        classified.message,
        classified.status
      );
      return {
        serverId: server.id,
        serverName: server.name,
        status: "failed" as const,
        syncMode: effectiveMode,
        syncRunId: syncRun.id,
        durationMs: Date.now() - startedAt.getTime(),
        computersSynced,
        updatesSynced,
        statusesSynced,
        snapshotsCreated,
        errorMessage: classified.message,
      };
    }
  });

  if (!lockResult.acquired) {
    return {
      serverId: server.id,
      serverName: server.name,
      status: "skipped",
      syncMode: requestedMode,
      durationMs: Date.now() - startedAt.getTime(),
      computersSynced: 0,
      updatesSynced: 0,
      statusesSynced: 0,
      snapshotsCreated: 0,
      errorMessage: "Sync already in progress on another worker",
    };
  }

  return lockResult.result;
}

async function finalizeFailedSync(
  serverId: string,
  syncRunId: string,
  startedAt: Date,
  errorMessage: string,
  connectionStatus = "disconnected"
): Promise<void> {
  const completedAt = new Date();
  const durationMs = completedAt.getTime() - startedAt.getTime();
  await prisma
    .$transaction([
      prisma.wsusServer.update({
        where: { id: serverId },
        data: {
          connectionStatus,
          lastSyncStatus: "failed",
          lastError: errorMessage.slice(0, 300),
        },
      }),
      prisma.syncRun.update({
        where: { id: syncRunId },
        data: {
          status: "failed",
          completedAt,
          durationMs,
          errorMessage: errorMessage.slice(0, 1000),
        },
      }),
      prisma.activityLog.create({
        data: {
          eventType: "sync_failed",
          serverId,
          description: `WSUS synchronization failed`,
          status: "error",
          details: errorMessage.slice(0, 500),
        },
      }),
    ])
    .catch((err) => {
      console.error(`[worker] Failed to persist error state for ${serverId}:`, err);
    });
}
