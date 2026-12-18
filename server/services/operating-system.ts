import type {
  ComputerRecord,
  ComputerUpdateStatusRecord,
  UpdateRecord,
} from "@/types/wsus";

export interface WindowsCumulativeUpdateInfo {
  family: string;
  version: string | null;
  build: string | null;
}

export interface ResolvedOperatingSystem {
  label: string;
  source: "latest_security_cumulative_update" | "wsus_metadata";
  basedOnUpdateId?: string;
}

const EXCLUDED_TITLE_PATTERN =
  /\.net framework|defender|servicing stack|malicious software|microsoft edge|safe os|dynamic update|setup update|driver/i;

const WINDOWS_CU_TITLE_PATTERNS: RegExp[] = [
  // "2026-12 Cumulative Update for Windows 11, version 25H2 for x64-based Systems (KB...) (26200.10251)"
  /cumulative update for (windows (?:10|11)),?\s*(?:version\s+)?([0-9]{2}h[12]|[0-9]{4})?/i,
  // "2025-10 Cumulative Update for Windows 11 Version 22H2 for x64-based Systems"
  /cumulative update for (windows server(?: [0-9]{4}(?: r2)?)?),?\s*(?:version\s+)?([0-9]{2}h[12]|[0-9]{4})?/i,
  // "Security Monthly Quality Rollup for Windows 7 / Windows 8.1 / Windows Server 2012 R2"
  /security monthly quality rollup for (windows (?:7|8\.1|server [0-9]{4}(?: r2)?))/i,
];

/**
 * Parses only Windows OS cumulative/rollup updates. Returns null for .NET, Defender, SSU,
 * Edge or any other non-OS update so they can never decide the Operating System.
 */
export function parseWindowsCumulativeUpdateTitle(
  title: string
): WindowsCumulativeUpdateInfo | null {
  if (!title || EXCLUDED_TITLE_PATTERN.test(title)) return null;

  for (const pattern of WINDOWS_CU_TITLE_PATTERNS) {
    const match = pattern.exec(title);
    if (!match) continue;
    const family = match[1].replace(/\s+/g, " ").trim();
    const rawVersion = match[2] ? match[2].toUpperCase() : null;
    // A bare 4-digit token is only a version when it is not part of the family (e.g. Server 2022)
    const version =
      rawVersion && /^[0-9]{2}H[12]$/.test(rawVersion) ? rawVersion : null;
    const buildMatch = /\((\d{5}\.\d+)\)\s*$/.exec(title.trim());
    return {
      family: normalizeWindowsFamily(family),
      version,
      build: buildMatch ? buildMatch[1] : null,
    };
  }
  return null;
}

function normalizeWindowsFamily(family: string): string {
  return family
    .split(" ")
    .map((token) => (/^r2$/i.test(token) ? "R2" : token.charAt(0).toUpperCase() + token.slice(1)))
    .join(" ");
}

/**
 * Extracts the edition (Pro, Enterprise, Datacenter...) from the WSUS computer OS description,
 * after removing the Windows family so that the family can come from the update metadata.
 */
export function extractEditionFromOsDescription(osDescription: string): string | null {
  const stripped = osDescription
    .replace(/^\s*(microsoft\s+)?windows\s+(server\s+[0-9]{4}(\s+r2)?|10|11|8\.1|7)\s*/i, "")
    .replace(/\b(version\s+)?[0-9]{2}h[12]\b/gi, "")
    .trim();
  return stripped.length > 0 ? stripped : null;
}

function versionRank(version: string | null): number {
  if (!version) return 0;
  const m = /^(\d{2})H([12])$/.exec(version);
  return m ? Number(m[1]) * 10 + Number(m[2]) : 0;
}

function formatResolvedLabel(
  info: WindowsCumulativeUpdateInfo,
  osDescription: string
): string {
  const edition = extractEditionFromOsDescription(osDescription);
  return [info.family, edition, info.version].filter(Boolean).join(" ");
}

/**
 * Resolves the Operating System of every computer from ITS OWN installed Windows
 * security cumulative updates, falling back to WSUS computer metadata.
 * Single pass over the status list (no per-computer scans / N+1).
 */
export function resolveComputerOperatingSystems(input: {
  computers: Array<Pick<ComputerRecord, "id" | "operatingSystem">>;
  statuses: Array<Pick<ComputerUpdateStatusRecord, "computerId" | "updateId" | "installationStatus">>;
  updates: Array<
    Pick<UpdateRecord, "id" | "title" | "releaseDate" | "revisionNumber" | "classificationId">
  >;
  securityClassificationIds: Set<string>;
}): Map<string, ResolvedOperatingSystem> {
  const updateById = new Map(input.updates.map((u) => [u.id, u]));
  const parsedByUpdateId = new Map<string, WindowsCumulativeUpdateInfo | null>();

  const best = new Map<
    string,
    {
      info: WindowsCumulativeUpdateInfo;
      releaseDate: string;
      rank: number;
      revision: number;
      updateId: string;
    }
  >();

  for (const st of input.statuses) {
    if (
      st.installationStatus !== "installed" &&
      st.installationStatus !== "installed_pending_reboot"
    ) {
      continue;
    }
    const upd = updateById.get(st.updateId);
    if (!upd) continue;
    if (!input.securityClassificationIds.has(upd.classificationId)) continue;

    let info = parsedByUpdateId.get(upd.id);
    if (info === undefined) {
      info = parseWindowsCumulativeUpdateTitle(upd.title);
      parsedByUpdateId.set(upd.id, info);
    }
    if (!info) continue;

    const candidate = {
      info,
      releaseDate: upd.releaseDate,
      rank: versionRank(info.version),
      revision: upd.revisionNumber ?? 0,
      updateId: upd.id,
    };
    const current = best.get(st.computerId);
    if (
      !current ||
      candidate.releaseDate > current.releaseDate ||
      (candidate.releaseDate === current.releaseDate &&
        (candidate.rank > current.rank ||
          (candidate.rank === current.rank && candidate.revision > current.revision)))
    ) {
      best.set(st.computerId, candidate);
    }
  }

  const result = new Map<string, ResolvedOperatingSystem>();
  for (const comp of input.computers) {
    const chosen = best.get(comp.id);
    if (chosen) {
      result.set(comp.id, {
        label: formatResolvedLabel(chosen.info, comp.operatingSystem),
        source: "latest_security_cumulative_update",
        basedOnUpdateId: chosen.updateId,
      });
    } else {
      result.set(comp.id, {
        label: comp.operatingSystem || "-",
        source: "wsus_metadata",
      });
    }
  }
  return result;
}
