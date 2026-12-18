import { z } from "zod";
import { validateWsusApiUrl } from "@/server/security/credential-crypto";

const wsusApiUrlSchema = z
  .string()
  .trim()
  .max(256)
  .refine((val) => val === "" || validateWsusApiUrl(val).valid, {
    message: "Enter a valid non-blocked HTTP or HTTPS WSUS API URL",
  });

export const wsusServerCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Server name must be at least 2 characters")
    .max(64, "Server name must be 64 characters or fewer"),
  hostname: z
    .string()
    .trim()
    .min(2, "Hostname or FQDN is required")
    .max(128),
  ipAddress: z
    .string()
    .trim()
    .regex(
      /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/,
      "Enter a valid IPv4 address"
    ),
  port: z.coerce
    .number()
    .int()
    .min(1, "Port must be between 1 and 65535")
    .max(65535, "Port must be between 1 and 65535"),
  useSsl: z.boolean(),
  apiBaseUrl: wsusApiUrlSchema.nullable().optional(),
  apiKeyEnvRef: z.string().trim().max(64).nullable().optional(),
  apiKey: z
    .string()
    .trim()
    .min(8, "API key must be at least 8 characters")
    .max(256)
    .nullable()
    .optional(),
  clearApiKey: z.boolean().optional(),
  serverVersion: z.string().trim().min(2, "Server version is required").max(48),
  description: z.string().trim().max(500),
  location: z.string().trim().min(2, "Location / Site is required").max(120),
  monitoringEnabled: z.boolean(),
  syncIntervalHours: z.coerce.number().int().min(1).max(168),
  syncIntervalMinutes: z.coerce.number().int().min(1).max(1440).optional(),
});

export const wsusServerUpdateSchema = wsusServerCreateSchema
  .omit({ apiKey: true })
  .partial()
  .extend({
    apiKey: z
      .union([
        z.literal(""),
        z.string().trim().min(8, "API key must be at least 8 characters").max(256),
      ])
      .nullable()
      .optional(),
    clearApiKey: z.boolean().optional(),
  });

export const wsusServerToggleSchema = z.object({
  enabled: z.boolean().optional(),
});

export const updateApprovalSchema = z.object({
  approvalStatus: z.enum(["approved", "not_approved", "declined"]),
});

export const systemSettingsSchema = z.object({
  complianceTargetPercent: z.coerce.number().min(50).max(100),
  warningThresholdPercent: z.coerce.number().min(30).max(99),
  criticalThresholdPercent: z.coerce.number().min(10).max(95),
  staleClientDays: z.coerce.number().int().min(1).max(90),
  notReportingHours: z.coerce.number().int().min(1).max(720),
  syncIntervalHours: z.coerce.number().int().min(1).max(168),
  autoApproveSecurityUpdates: z.boolean(),
  autoApproveCriticalUpdates: z.boolean(),
  notifyOnSyncFailure: z.boolean(),
  notifyOnComplianceDrop: z.boolean(),
  notifyOnClientOffline: z.boolean(),
  wsusIntegrationMode: z.enum(["demo", "powershell", "wsus-api", "dotnet-service"]),
  wsusServiceEndpoint: z.string().trim().max(256),
  refreshIntervalSeconds: z.coerce.number().int().min(15).max(3600),
});

export const reportQuerySchema = z.object({
  type: z.enum([
    "client-status",
    "update-compliance",
    "missing-security-updates",
    "failed-updates",
    "non-reporting-clients",
    "wsus-server-health",
    "patch-deployment",
  ]),
  serverId: z.string().optional(),
  groupId: z.string().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  format: z.enum(["csv", "xlsx"]).optional(),
});
