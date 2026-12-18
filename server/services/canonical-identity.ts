import { createHash } from "node:crypto";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IdentityStrategy = "ms_guid_rev" | "file_hash_rev" | "local_scoped";

export interface CanonicalUpdateInput {
  serverId: string;
  localPatchId: string;
  updateGuid?: string | null;
  revisionNumber?: number | null;
  fileHashes?: Array<string | null | undefined>;
}

export interface CanonicalUpdateIdentity {
  canonicalFingerprint: string;
  identityStrategy: IdentityStrategy;
  updateGuid: string | null;
  revisionNumber: number;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeKbNumber(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("KB")) return cleaned;
  if (/^\d+$/.test(cleaned)) return `KB${cleaned}`;
  return cleaned;
}

export function normalizeKbArticles(articles: Array<string | null | undefined> | null | undefined): string[] {
  if (!articles || articles.length === 0) return [];
  const seen = new Set<string>();
  for (const raw of articles) {
    if (!raw) continue;
    const kb = normalizeKbNumber(raw);
    if (kb) seen.add(kb);
  }
  return [...seen].sort();
}

export function extractPrimaryKbNumber(
  articles: Array<string | null | undefined> | null | undefined,
  title?: string | null
): string | null {
  const normalized = normalizeKbArticles(articles);
  if (normalized.length > 0) return normalized[0];
  if (title) {
    const match = /\b(KB\d{5,9})\b/i.exec(title);
    if (match) return match[1].toUpperCase();
  }
  return null;
}

export function computeCanonicalUpdateIdentity(
  input: CanonicalUpdateInput
): CanonicalUpdateIdentity {
  const rev = Number.isFinite(input.revisionNumber) && (input.revisionNumber ?? 0) > 0
    ? Number(input.revisionNumber)
    : 1;

  const rawGuid = (input.updateGuid ?? "").trim().toLowerCase();
  if (UUID_REGEX.test(rawGuid)) {
    return {
      canonicalFingerprint: `ms-guid:${rawGuid}:rev:${rev}`,
      identityStrategy: "ms_guid_rev",
      updateGuid: rawGuid,
      revisionNumber: rev,
    };
  }

  const validHashes = (input.fileHashes ?? [])
    .map((h) => (h ?? "").trim().toUpperCase())
    .filter((h) => h.length >= 32)
    .sort();

  if (validHashes.length > 0) {
    return {
      canonicalFingerprint: `file-hash:${sha256(`${validHashes.join("|")}:rev:${rev}`)}`,
      identityStrategy: "file_hash_rev",
      updateGuid: null,
      revisionNumber: rev,
    };
  }

  return {
    canonicalFingerprint: `local:${input.serverId}:${input.localPatchId.trim()}:rev:${rev}`,
    identityStrategy: "local_scoped",
    updateGuid: null,
    revisionNumber: rev,
  };
}

export function computeUpdateMetadataHash(fields: {
  title: string;
  description: string;
  classificationId: string;
  msrcSeverity: string;
  releaseDateIso: string;
  kbNumbers: string[];
}): string {
  const payload = [
    fields.title.trim(),
    fields.description.trim(),
    fields.classificationId,
    fields.msrcSeverity.trim(),
    fields.releaseDateIso,
    [...fields.kbNumbers].sort().join(","),
  ].join("|");
  return sha256(payload);
}

export function computeServerUpdateContentHash(fields: {
  approvalStatus: string;
  isDeclined: boolean;
  isSuperseded: boolean;
  hasStaleApprovals: boolean;
  installedCount: number;
  neededCount: number;
  failedCount: number;
  pendingRebootCount: number;
  notApplicableCount: number;
  unknownCount: number;
}): string {
  return sha256(
    [
      fields.approvalStatus,
      fields.isDeclined ? "1" : "0",
      fields.isSuperseded ? "1" : "0",
      fields.hasStaleApprovals ? "1" : "0",
      fields.installedCount,
      fields.neededCount,
      fields.failedCount,
      fields.pendingRebootCount,
      fields.notApplicableCount,
      fields.unknownCount,
    ].join("|")
  );
}

export function computeComputerStatusHash(fields: {
  clientStatus: string;
  rebootRequired: boolean;
  operatingSystem: string;
  ipAddress: string;
  installedCount: number;
  neededCount: number;
  failedCount: number;
  groupIds: string[];
}): string {
  return sha256(
    [
      fields.clientStatus,
      fields.rebootRequired ? "1" : "0",
      fields.operatingSystem.trim(),
      fields.ipAddress.trim(),
      fields.installedCount,
      fields.neededCount,
      fields.failedCount,
      [...fields.groupIds].sort().join(","),
    ].join("|")
  );
}

export function inferArchitectureFromTitle(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("arm64")) return "ARM64";
  if (lower.includes("x86") || lower.includes("32-bit")) return "x86";
  if (lower.includes("x64") || lower.includes("64-bit") || lower.includes("amd64")) return "x64";
  return "x64";
}

export function inferProductFromTitle(
  title: string,
  productTitles?: string[] | null
): string {
  if (productTitles && productTitles.length > 0) {
    return productTitles[0].trim();
  }
  const lower = title.toLowerCase();
  if (lower.includes("microsoft edge")) return "Microsoft Edge";
  if (lower.includes("windows 11")) return "Windows 11";
  if (lower.includes("windows 10")) return "Windows 10";
  if (lower.includes("windows server 2025")) return "Windows Server 2025";
  if (lower.includes("windows server 2022")) return "Windows Server 2022";
  if (lower.includes("windows server 2019")) return "Windows Server 2019";
  if (lower.includes("windows server 2016")) return "Windows Server 2016";
  if (lower.includes(".net framework") || lower.includes(".net ")) return ".NET Framework";
  if (lower.includes("defender") || lower.includes("malicious software")) return "Microsoft Defender";
  if (lower.includes("sql server")) return "SQL Server";
  if (lower.includes("office") || lower.includes("microsoft 365")) return "Microsoft Office";
  return "Windows";
}

export function slugifyClassification(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "updates";
}
