import type { InstallationStatus } from "@/types/wsus";

export type ComputerArchitecture = "x64" | "x86" | "ARM64" | "ARM" | "UNKNOWN";
export type UpdateArchitecture =
  | "x64"
  | "x86"
  | "ARM64"
  | "ARM"
  | "UNKNOWN"
  | "NOT_SPECIFIED";

const ARCH_ARM64_REGEX = /\b(arm64|aarch64)\b|[._-]arm64(?:[._-]|$)/i;
const ARCH_ARM32_REGEX = /\b(arm32|arm)\b|[._-]arm(?:[._-]|$)/i;
const ARCH_X64_REGEX = /\b(x64|amd64|x86_64|64-bit)\b|[._-](x64|amd64)(?:[._-]|$)/i;
const ARCH_X86_REGEX = /\b(x86|i386|i686|ia32|32-bit)\b|[._-]x86(?:[._-]|$)/i;

/**
 * Normalizes WSUS computer architecture metadata strictly without guessing from computer name
 * or defaulting unknown hosts to x64.
 */
export function normalizeComputerArchitecture(
  raw?: string | null
): ComputerArchitecture {
  const value = (raw ?? "").trim();
  if (!value) return "UNKNOWN";

  if (ARCH_ARM64_REGEX.test(value)) return "ARM64";
  if (ARCH_ARM32_REGEX.test(value)) return "ARM";
  if (ARCH_X64_REGEX.test(value)) return "x64";
  if (ARCH_X86_REGEX.test(value)) return "x86";
  return "UNKNOWN";
}

function matchArchitectureToken(text: string): UpdateArchitecture | null {
  const value = text.trim();
  if (!value) return null;

  // Check ARM64 before ARM and x64 before x86 so substrings never collide
  if (ARCH_ARM64_REGEX.test(value)) return "ARM64";
  if (ARCH_ARM32_REGEX.test(value)) return "ARM";
  if (ARCH_X64_REGEX.test(value)) return "x64";
  if (ARCH_X86_REGEX.test(value)) return "x86";
  return null;
}

/**
 * Classifies update architecture from explicit WSUS metadata, package file names,
 * product titles, and update title without defaulting unspecified packages to x64.
 */
export function detectUpdateArchitecture(metadata: {
  explicitArch?: string | null;
  fileNames?: Array<string | null | undefined>;
  productTitles?: Array<string | null | undefined>;
  title?: string | null;
}): UpdateArchitecture {
  if (metadata.explicitArch && metadata.explicitArch.trim()) {
    const matched = matchArchitectureToken(metadata.explicitArch);
    return matched ?? "UNKNOWN";
  }

  for (const fileName of metadata.fileNames ?? []) {
    if (!fileName) continue;
    const matched = matchArchitectureToken(fileName);
    if (matched) return matched;
  }

  for (const prod of metadata.productTitles ?? []) {
    if (!prod) continue;
    const matched = matchArchitectureToken(prod);
    if (matched) return matched;
  }

  if (metadata.title) {
    const matched = matchArchitectureToken(metadata.title);
    if (matched) return matched;
  }

  return "NOT_SPECIFIED";
}

/**
 * Maps WSUS API InstallationState verbatim without collapsing Unknown into Installed or N/A.
 */
export function mapWsusInstallationState(raw?: string | null): InstallationStatus {
  switch ((raw ?? "").trim()) {
    case "Installed":
      return "installed";
    case "InstalledPendingReboot":
      return "installed_pending_reboot";
    case "NotInstalled":
      return "needed";
    case "Downloaded":
      return "pending";
    case "Failed":
      return "failed";
    case "NotApplicable":
      return "not_applicable";
    case "Unknown":
    default:
      return "unknown";
  }
}
