import { z } from "zod";

export const wsusBridgeHealthSchema = z.object({
  connected: z.boolean(),
  mode: z.string().nullable().optional(),
  wsusServerName: z.string().nullable().optional(),
  wsusServerVersion: z.string().nullable().optional(),
  checkedAtUtc: z.string(),
  message: z.string().nullable().optional(),
});

export const wsusHealthResponseSchema = z.object({
  status: z.string().nullable().optional(),
  apiVersion: z.string().nullable().optional(),
  contractVersion: z.string().nullable().optional(),
  bridge: wsusBridgeHealthSchema,
});

export const wsusServerStatusSchema = z.object({
  computerTargetCount: z.number().int(),
  updateCount: z.number().int(),
  approvedUpdateCount: z.number().int(),
  declinedUpdateCount: z.number().int(),
  expiredUpdateCount: z.number().int(),
  updatesNeededByComputersCount: z.number().int(),
  computersNeedingUpdatesCount: z.number().int(),
  computersWithErrorsCount: z.number().int(),
  computersUpToDateCount: z.number().int(),
  lastSyncTimeUtc: z.string().nullable().optional(),
  lastSyncResult: z.string().nullable().optional(),
});

export const wsusServerConfigSchema = z.object({
  syncFromMicrosoftUpdate: z.boolean().optional(),
  upstreamWsusServerName: z.string().nullable().optional(),
  upstreamWsusServerPortNumber: z.number().int().optional(),
  upstreamWsusServerUseSsl: z.boolean().optional(),
  isReplicaServer: z.boolean().optional(),
  targetingMode: z.string().nullable().optional(),
  serverId: z.string().nullable().optional(),
  serverVersion: z.string().nullable().optional(),
});

export const wsusClassificationSchema = z.object({
  id: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  isSubscribed: z.boolean(),
});

export interface WsusProductCategoryDto {
  id?: string | null;
  title?: string | null;
  type?: string | null;
  parentId?: string | null;
  isSubscribed: boolean;
  children?: WsusProductCategoryDto[] | null;
}

export const wsusProductCategorySchema: z.ZodType<WsusProductCategoryDto> = z.lazy(() =>
  z.object({
    id: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    parentId: z.string().nullable().optional(),
    isSubscribed: z.boolean(),
    children: z.array(wsusProductCategorySchema).nullable().optional(),
  })
);

export const wsusComputerGroupSchema = z.object({
  id: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  parentGroupId: z.string().nullable().optional(),
  isBuiltIn: z.boolean(),
  computerCount: z.number().int(),
});

export const wsusComputerSummarySchema = z.object({
  id: z.string().nullable().optional(),
  fullDomainName: z.string().nullable().optional(),
  ipAddress: z.string().nullable().optional(),
  osDescription: z.string().nullable().optional(),
  make: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  lastReportedStatusTimeUtc: z.string().nullable().optional(),
  lastSyncTimeUtc: z.string().nullable().optional(),
  lastSyncResult: z.string().nullable().optional(),
  needsReboot: z.boolean(),
  installedCount: z.number().int(),
  neededCount: z.number().int(),
  failedCount: z.number().int(),
  groupIds: z.array(z.string()).nullable().optional(),
});

export const wsusInstallSummarySchema = z.object({
  installedCount: z.number().int(),
  neededCount: z.number().int(),
  failedCount: z.number().int(),
  installedPendingRebootCount: z.number().int(),
  notApplicableCount: z.number().int(),
  unknownCount: z.number().int(),
});

export const wsusComputerDetailSchema = z.object({
  id: z.string().nullable().optional(),
  fullDomainName: z.string().nullable().optional(),
  ipAddress: z.string().nullable().optional(),
  osDescription: z.string().nullable().optional(),
  osArchitecture: z.string().nullable().optional(),
  clientVersion: z.string().nullable().optional(),
  make: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  lastReportedStatusTimeUtc: z.string().nullable().optional(),
  lastSyncTimeUtc: z.string().nullable().optional(),
  lastSyncResult: z.string().nullable().optional(),
  needsReboot: z.boolean(),
  groupIds: z.array(z.string()).nullable().optional(),
  groupNames: z.array(z.string()).nullable().optional(),
  installSummary: wsusInstallSummarySchema.optional(),
});

export const wsusUpdateSummarySchema = z.object({
  updateId: z.string().nullable().optional(),
  revisionNumber: z.number().int(),
  title: z.string().nullable().optional(),
  classification: z.string().nullable().optional(),
  knowledgebaseArticles: z.array(z.string()).nullable().optional(),
  msrcSeverity: z.string().nullable().optional(),
  creationDateUtc: z.string(),
  arrivalDateUtc: z.string(),
  isApproved: z.boolean(),
  isDeclined: z.boolean(),
  isSuperseded: z.boolean(),
  isWsusInfrastructureUpdate: z.boolean(),
  hasStaleUpdateApprovals: z.boolean(),
  requiresLicenseAgreementAcceptance: z.boolean(),
});

export const wsusUpdateFileSchema = z.object({
  fileName: z.string().nullable().optional(),
  totalBytes: z.number(),
  originUri: z.string().nullable().optional(),
  hash: z.string().nullable().optional(),
});

export const wsusUpdateDetailSchema = wsusUpdateSummarySchema.extend({
  description: z.string().nullable().optional(),
  productTitles: z.array(z.string()).nullable().optional(),
  securityBulletins: z.array(z.string()).nullable().optional(),
  isLatestRevision: z.boolean().optional(),
  releaseNotes: z.string().nullable().optional(),
  bundledUpdateIds: z.array(z.string()).nullable().optional(),
  supersededByUpdateIds: z.array(z.string()).nullable().optional(),
  supersedesUpdateIds: z.array(z.string()).nullable().optional(),
  files: z.array(wsusUpdateFileSchema).nullable().optional(),
  installSummary: wsusInstallSummarySchema.optional(),
});

export const wsusUpdateApprovalSchema = z.object({
  approvalId: z.string().nullable().optional(),
  updateId: z.string().nullable().optional(),
  targetGroupId: z.string().nullable().optional(),
  targetGroupName: z.string().nullable().optional(),
  action: z.string().nullable().optional(),
  creationDateUtc: z.string(),
  deadlineUtc: z.string().nullable().optional(),
  administratorName: z.string().nullable().optional(),
});

export const wsusUpdateInstallStatusSchema = z.object({
  computerId: z.string().nullable().optional(),
  computerName: z.string().nullable().optional(),
  ipAddress: z.string().nullable().optional(),
  installationState: z.string().nullable().optional(),
  approvalAction: z.string().nullable().optional(),
});

export const wsusSyncHistoryItemSchema = z.object({
  id: z.string().nullable().optional(),
  startTimeUtc: z.string(),
  endTimeUtc: z.string().nullable().optional(),
  result: z.string().nullable().optional(),
  errorText: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  updatesAdded: z.number().int().nullable().optional(),
  updatesRevised: z.number().int().nullable().optional(),
});

export function pagedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema).nullable().optional(),
    page: z.number().int(),
    pageSize: z.number().int(),
    totalCount: z.number().int(),
    totalPages: z.number().int(),
  });
}

export type WsusHealthResponse = z.infer<typeof wsusHealthResponseSchema>;
export type WsusServerStatus = z.infer<typeof wsusServerStatusSchema>;
export type WsusServerConfig = z.infer<typeof wsusServerConfigSchema>;
export type WsusClassification = z.infer<typeof wsusClassificationSchema>;
export type WsusComputerGroup = z.infer<typeof wsusComputerGroupSchema>;
export type WsusComputerSummary = z.infer<typeof wsusComputerSummarySchema>;
export type WsusComputerDetail = z.infer<typeof wsusComputerDetailSchema>;
export type WsusUpdateSummary = z.infer<typeof wsusUpdateSummarySchema>;
export type WsusUpdateDetail = z.infer<typeof wsusUpdateDetailSchema>;
export type WsusUpdateApproval = z.infer<typeof wsusUpdateApprovalSchema>;
export type WsusUpdateInstallStatus = z.infer<typeof wsusUpdateInstallStatusSchema>;
export type WsusSyncHistoryItem = z.infer<typeof wsusSyncHistoryItemSchema>;
