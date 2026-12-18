import { format, formatDistanceToNow, parseISO, isValid } from "date-fns";
import type {
  ActivityEventType,
  ActivityStatus,
  ApprovalConsensus,
  ApprovalStatus,
  ClientStatus,
  ComplianceLevel,
  ConnectionStatus,
  InstallationStatus,
  ServerSyncState,
} from "@/types/wsus";

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "Never";
  const date = typeof value === "string" ? parseISO(value) : value;
  if (!isValid(date)) return "Invalid date";
  return format(date, "MMM d, yyyy HH:mm");
}

export function formatShortDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? parseISO(value) : value;
  if (!isValid(date)) return "—";
  return format(date, "MMM d");
}

export function formatRelativeTime(value: string | Date | null | undefined): string {
  if (!value) return "Never";
  const date = typeof value === "string" ? parseISO(value) : value;
  if (!isValid(date)) return "Unknown";
  return formatDistanceToNow(date, { addSuffix: true });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return `${mins}m ${secs}s`;
  return `${hrs}h ${remMins}m`;
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "0.0%";
  return `${value.toFixed(decimals)}%`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral";

export function getConnectionStatusMeta(status: ConnectionStatus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "connected":
      return { label: "Connected", tone: "success" };
    case "degraded":
      return { label: "Degraded", tone: "warning" };
    case "disconnected":
      return { label: "Disconnected", tone: "danger" };
    case "auth_failed":
      return { label: "Authentication Failed", tone: "danger" };
    case "timeout":
      return { label: "Connection Timeout", tone: "warning" };
    case "server_unavailable":
      return { label: "Server Unavailable", tone: "danger" };
    case "invalid_response":
      return { label: "Invalid API Response", tone: "danger" };
    case "unknown_error":
      return { label: "Unknown Error", tone: "danger" };
    case "disabled":
      return { label: "Disabled", tone: "neutral" };
    case "unknown":
    default:
      return { label: "Unknown", tone: "neutral" };
  }
}

export function getClientStatusMeta(status: ClientStatus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "reporting":
      return { label: "Reporting", tone: "success" };
    case "stale":
      return { label: "Stale", tone: "warning" };
    case "not_reporting":
      return { label: "Not Reporting", tone: "danger" };
    case "error":
      return { label: "Error", tone: "danger" };
    case "never_reported":
    default:
      return { label: "Never Reported", tone: "neutral" };
  }
}

export function getComplianceLevelMeta(level: ComplianceLevel): {
  label: string;
  tone: SemanticTone;
} {
  switch (level) {
    case "compliant":
      return { label: "Compliant", tone: "success" };
    case "warning":
      return { label: "Warning", tone: "warning" };
    case "non_compliant":
      return { label: "Non-Compliant", tone: "danger" };
    case "critical":
    default:
      return { label: "Critical", tone: "danger" };
  }
}

export function getApprovalStatusMeta(status: ApprovalStatus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "approved":
      return { label: "Approved", tone: "success" };
    case "not_approved":
      return { label: "Not Approved", tone: "warning" };
    case "declined":
    default:
      return { label: "Declined", tone: "neutral" };
  }
}

export function getApprovalConsensusMeta(status: ApprovalConsensus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "all_approved":
      return { label: "Approved (All Sites)", tone: "success" };
    case "partial":
      return { label: "Partial Approval", tone: "warning" };
    case "not_approved":
      return { label: "Not Approved", tone: "warning" };
    case "declined":
    default:
      return { label: "Declined", tone: "neutral" };
  }
}

export function getInstallationStatusMeta(status: InstallationStatus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "installed":
      return { label: "Installed", tone: "success" };
    case "installed_pending_reboot":
      return { label: "Pending Reboot", tone: "info" };
    case "pending":
      return { label: "Pending", tone: "warning" };
    case "needed":
      return { label: "Needed", tone: "warning" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "unknown":
      return { label: "Unknown", tone: "neutral" };
    case "not_applicable":
    default:
      return { label: "Not Applicable", tone: "neutral" };
  }
}

export function getSyncStatusMeta(status: ServerSyncState): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "succeeded":
      return { label: "Succeeded", tone: "success" };
    case "running":
      return { label: "Synchronizing", tone: "info" };
    case "warning":
      return { label: "Warning", tone: "warning" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "never":
    default:
      return { label: "Never Synced", tone: "neutral" };
  }
}

export function getActivityStatusMeta(status: ActivityStatus): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "success":
      return { label: "Success", tone: "success" };
    case "info":
      return { label: "Info", tone: "info" };
    case "warning":
      return { label: "Warning", tone: "warning" };
    case "error":
    default:
      return { label: "Error", tone: "danger" };
  }
}

export function getActivityEventLabel(eventType: ActivityEventType): string {
  switch (eventType) {
    case "server_connected":
      return "Server Connected";
    case "server_disconnected":
      return "Server Disconnected";
    case "sync_started":
      return "Synchronization Started";
    case "sync_completed":
      return "Synchronization Completed";
    case "sync_failed":
      return "Synchronization Failed";
    case "client_status_changed":
      return "Client Status Changed";
    case "update_installation_failed":
      return "Update Installation Failed";
    case "configuration_changed":
      return "Configuration Changed";
  }
}
