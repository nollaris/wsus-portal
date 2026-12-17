import type { ActivityEventType, MonitoringThresholds } from "@/types/wsus";

export const MONITORING_ROUTES = [
  { key: "overview", title: "Overview", href: "/" },
  { key: "clients", title: "Clients", href: "/clients" },
  { key: "updates", title: "Updates", href: "/updates" },
  { key: "compliance", title: "Compliance", href: "/compliance" },
  { key: "events", title: "Events & Sync", href: "/events" },
] as const;

export const SYSTEM_ROUTES = [
  { key: "settings", title: "Settings", href: "/settings" },
] as const;

export const ROUTE_LABELS: Record<string, string> = {
  clients: "Clients",
  updates: "Updates",
  compliance: "Compliance",
  events: "Events & Sync",
  settings: "Settings",
};

export const ACTIVITY_EVENT_TYPES: ActivityEventType[] = [
  "server_connected",
  "server_disconnected",
  "sync_started",
  "sync_completed",
  "sync_failed",
  "client_status_changed",
  "update_installation_failed",
  "configuration_changed",
];

export const DEFAULT_MONITORING_THRESHOLDS: MonitoringThresholds = {
  complianceTargetPercent: 90,
  warningThresholdPercent: 80,
  criticalThresholdPercent: 65,
  staleClientDays: 7,
  notReportingHours: 24,
  syncIntervalHours: 12,
  autoApproveSecurityUpdates: true,
  autoApproveCriticalUpdates: true,
  notifyOnSyncFailure: true,
  notifyOnComplianceDrop: true,
  notifyOnClientOffline: true,
  wsusIntegrationMode: "demo",
  wsusServiceEndpoint: "https://wsus-collector.corp.local:8443/api/v1",
  refreshIntervalSeconds: 60,
};
