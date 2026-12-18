-- DropForeignKey
ALTER TABLE "Computer" DROP CONSTRAINT "Computer_groupId_fkey";

-- DropForeignKey
ALTER TABLE "Update" DROP CONSTRAINT "Update_serverId_fkey";

-- DropIndex
DROP INDEX "ComputerUpdateStatus_computerId_updateId_key";

-- DropIndex
DROP INDEX "Update_approvalStatus_idx";

-- DropIndex
DROP INDEX "Update_isSuperseded_idx";

-- DropIndex
DROP INDEX "Update_kbNumber_idx";

-- DropIndex
DROP INDEX "Update_serverId_classificationId_idx";

-- DropIndex
DROP INDEX "Update_serverId_externalUpdateId_key";

-- AlterTable
ALTER TABLE "Computer" ADD COLUMN     "clientVersion" TEXT,
ADD COLUMN     "failedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hardwareMake" TEXT,
ADD COLUMN     "hardwareModel" TEXT,
ADD COLUMN     "installedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isMissingFromSource" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastSyncResult" TEXT,
ADD COLUMN     "missingSince" TIMESTAMPTZ(3),
ADD COLUMN     "neededCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "statusHash" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "wsusComputerId" TEXT,
ALTER COLUMN "groupId" DROP NOT NULL,
ALTER COLUMN "osVersion" SET DEFAULT '',
ALTER COLUMN "osBuild" SET DEFAULT '';

-- AlterTable
ALTER TABLE "ComputerGroup" ADD COLUMN     "computerCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isBuiltIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "parentWsusGroupId" TEXT,
ADD COLUMN     "wsusGroupId" TEXT;

-- AlterTable
ALTER TABLE "ComputerUpdateStatus" ADD COLUMN     "serverUpdateId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "SynchronizationHistory" ADD COLUMN     "externalSyncId" TEXT,
ADD COLUMN     "source" TEXT;

-- AlterTable
ALTER TABLE "Update" DROP COLUMN "approvalStatus",
DROP COLUMN "externalUpdateId",
DROP COLUMN "isSuperseded",
DROP COLUMN "kbNumber",
DROP COLUMN "serverId",
ADD COLUMN     "canonicalFingerprint" TEXT NOT NULL,
ADD COLUMN     "identityStrategy" TEXT NOT NULL DEFAULT 'ms_guid_rev',
ADD COLUMN     "isWsusInfrastructure" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "metadataHash" TEXT NOT NULL,
ADD COLUMN     "metadataVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "primaryKbNumber" TEXT,
ADD COLUMN     "releaseNotesUrl" TEXT,
ADD COLUMN     "requiresLicenseAcceptance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "revisionNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "updateGuid" TEXT,
ALTER COLUMN "product" SET DEFAULT 'Windows';

-- AlterTable
ALTER TABLE "UpdateClassification" ADD COLUMN     "wsusGuid" TEXT;

-- AlterTable
ALTER TABLE "WsusServer" ADD COLUMN     "apiBaseUrl" TEXT,
ADD COLUMN     "apiKeyEnvRef" TEXT DEFAULT 'API_KEY',
ADD COLUMN     "lastFullCatalogSyncAt" TIMESTAMPTZ(3),
ADD COLUMN     "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "wsusServerGuid" TEXT;

-- CreateTable
CREATE TABLE "ComputerGroupMembership" (
    "id" UUID NOT NULL,
    "computerId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComputerGroupMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateCategory" (
    "id" UUID NOT NULL,
    "wsusGuid" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "categoryType" TEXT NOT NULL DEFAULT 'Product',
    "parentId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UpdateCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateKbArticle" (
    "id" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "kbNumber" TEXT NOT NULL,

    CONSTRAINT "UpdateKbArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateCategoryMapping" (
    "id" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,

    CONSTRAINT "UpdateCategoryMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateMetadataVersion" (
    "id" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "metadataHash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "msrcSeverity" TEXT NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UpdateMetadataVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServerUpdate" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "localPatchId" TEXT NOT NULL,
    "localUpdateGuid" TEXT,
    "localRevisionNumber" INTEGER NOT NULL DEFAULT 1,
    "arrivalDate" TIMESTAMPTZ(3),
    "approvalStatus" TEXT NOT NULL DEFAULT 'not_approved',
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "isDeclined" BOOLEAN NOT NULL DEFAULT false,
    "isSuperseded" BOOLEAN NOT NULL DEFAULT false,
    "hasStaleApprovals" BOOLEAN NOT NULL DEFAULT false,
    "isMissingFromSource" BOOLEAN NOT NULL DEFAULT false,
    "missingSince" TIMESTAMPTZ(3),
    "installedCount" INTEGER NOT NULL DEFAULT 0,
    "neededCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "pendingRebootCount" INTEGER NOT NULL DEFAULT 0,
    "notApplicableCount" INTEGER NOT NULL DEFAULT 0,
    "unknownCount" INTEGER NOT NULL DEFAULT 0,
    "contentHash" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ServerUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateApproval" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "serverUpdateId" UUID NOT NULL,
    "groupId" UUID,
    "wsusApprovalId" TEXT,
    "targetGroupName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "administratorName" TEXT,
    "approvedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UpdateApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "syncMode" TEXT NOT NULL DEFAULT 'incremental',
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "computersSynced" INTEGER NOT NULL DEFAULT 0,
    "updatesSynced" INTEGER NOT NULL DEFAULT 0,
    "statusesSynced" INTEGER NOT NULL DEFAULT 0,
    "snapshotsCreated" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "metadata" JSONB,

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServerUpdateSnapshot" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "serverUpdateId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "approvalStatus" TEXT NOT NULL,
    "isDeclined" BOOLEAN NOT NULL,
    "isSuperseded" BOOLEAN NOT NULL,
    "installedCount" INTEGER NOT NULL,
    "neededCount" INTEGER NOT NULL,
    "failedCount" INTEGER NOT NULL,
    "pendingRebootCount" INTEGER NOT NULL,
    "notApplicableCount" INTEGER NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServerUpdateSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComputerStatusSnapshot" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "computerId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "statusHash" TEXT NOT NULL,
    "clientStatus" TEXT NOT NULL,
    "rebootRequired" BOOLEAN NOT NULL,
    "operatingSystem" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "installedCount" INTEGER NOT NULL,
    "neededCount" INTEGER NOT NULL,
    "failedCount" INTEGER NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComputerStatusSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateStatusHistory" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "computerId" UUID NOT NULL,
    "serverUpdateId" UUID NOT NULL,
    "previousStatus" TEXT,
    "newStatus" TEXT NOT NULL,
    "errorCode" TEXT,
    "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UpdateStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComputerGroupMembership_groupId_idx" ON "ComputerGroupMembership"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "ComputerGroupMembership_computerId_groupId_key" ON "ComputerGroupMembership"("computerId", "groupId");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateCategory_wsusGuid_key" ON "UpdateCategory"("wsusGuid");

-- CreateIndex
CREATE INDEX "UpdateCategory_parentId_idx" ON "UpdateCategory"("parentId");

-- CreateIndex
CREATE INDEX "UpdateCategory_title_idx" ON "UpdateCategory"("title");

-- CreateIndex
CREATE INDEX "UpdateKbArticle_kbNumber_idx" ON "UpdateKbArticle"("kbNumber");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateKbArticle_updateId_kbNumber_key" ON "UpdateKbArticle"("updateId", "kbNumber");

-- CreateIndex
CREATE INDEX "UpdateCategoryMapping_categoryId_idx" ON "UpdateCategoryMapping"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateCategoryMapping_updateId_categoryId_key" ON "UpdateCategoryMapping"("updateId", "categoryId");

-- CreateIndex
CREATE INDEX "UpdateMetadataVersion_updateId_capturedAt_idx" ON "UpdateMetadataVersion"("updateId", "capturedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "UpdateMetadataVersion_updateId_version_key" ON "UpdateMetadataVersion"("updateId", "version");

-- CreateIndex
CREATE INDEX "ServerUpdate_serverId_approvalStatus_isSuperseded_idx" ON "ServerUpdate"("serverId", "approvalStatus", "isSuperseded");

-- CreateIndex
CREATE INDEX "ServerUpdate_updateId_serverId_idx" ON "ServerUpdate"("updateId", "serverId");

-- CreateIndex
CREATE INDEX "ServerUpdate_serverId_isMissingFromSource_idx" ON "ServerUpdate"("serverId", "isMissingFromSource");

-- CreateIndex
CREATE UNIQUE INDEX "ServerUpdate_serverId_localPatchId_key" ON "ServerUpdate"("serverId", "localPatchId");

-- CreateIndex
CREATE UNIQUE INDEX "ServerUpdate_serverId_updateId_key" ON "ServerUpdate"("serverId", "updateId");

-- CreateIndex
CREATE INDEX "UpdateApproval_serverId_serverUpdateId_idx" ON "UpdateApproval"("serverId", "serverUpdateId");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateApproval_serverUpdateId_targetGroupName_key" ON "UpdateApproval"("serverUpdateId", "targetGroupName");

-- CreateIndex
CREATE INDEX "SyncRun_serverId_startedAt_idx" ON "SyncRun"("serverId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "SyncRun_status_startedAt_idx" ON "SyncRun"("status", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "ServerUpdateSnapshot_serverId_capturedAt_idx" ON "ServerUpdateSnapshot"("serverId", "capturedAt" DESC);

-- CreateIndex
CREATE INDEX "ServerUpdateSnapshot_serverUpdateId_capturedAt_idx" ON "ServerUpdateSnapshot"("serverUpdateId", "capturedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ServerUpdateSnapshot_serverUpdateId_version_key" ON "ServerUpdateSnapshot"("serverUpdateId", "version");

-- CreateIndex
CREATE INDEX "ComputerStatusSnapshot_serverId_capturedAt_idx" ON "ComputerStatusSnapshot"("serverId", "capturedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ComputerStatusSnapshot_computerId_version_key" ON "ComputerStatusSnapshot"("computerId", "version");

-- CreateIndex
CREATE INDEX "UpdateStatusHistory_serverId_changedAt_idx" ON "UpdateStatusHistory"("serverId", "changedAt" DESC);

-- CreateIndex
CREATE INDEX "UpdateStatusHistory_computerId_changedAt_idx" ON "UpdateStatusHistory"("computerId", "changedAt" DESC);

-- CreateIndex
CREATE INDEX "UpdateStatusHistory_serverUpdateId_changedAt_idx" ON "UpdateStatusHistory"("serverUpdateId", "changedAt" DESC);

-- CreateIndex
CREATE INDEX "Computer_serverId_isMissingFromSource_idx" ON "Computer"("serverId", "isMissingFromSource");

-- CreateIndex
CREATE UNIQUE INDEX "Computer_serverId_wsusComputerId_key" ON "Computer"("serverId", "wsusComputerId");

-- CreateIndex
CREATE UNIQUE INDEX "ComputerGroup_serverId_wsusGroupId_key" ON "ComputerGroup"("serverId", "wsusGroupId");

-- CreateIndex
CREATE INDEX "ComputerUpdateStatus_serverUpdateId_installationStatus_idx" ON "ComputerUpdateStatus"("serverUpdateId", "installationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ComputerUpdateStatus_computerId_serverUpdateId_key" ON "ComputerUpdateStatus"("computerId", "serverUpdateId");

-- CreateIndex
CREATE UNIQUE INDEX "SynchronizationHistory_serverId_externalSyncId_key" ON "SynchronizationHistory"("serverId", "externalSyncId");

-- CreateIndex
CREATE UNIQUE INDEX "Update_canonicalFingerprint_key" ON "Update"("canonicalFingerprint");

-- CreateIndex
CREATE INDEX "Update_updateGuid_revisionNumber_idx" ON "Update"("updateGuid", "revisionNumber");

-- CreateIndex
CREATE INDEX "Update_classificationId_releaseDate_idx" ON "Update"("classificationId", "releaseDate");

-- CreateIndex
CREATE INDEX "Update_primaryKbNumber_idx" ON "Update"("primaryKbNumber");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateClassification_wsusGuid_key" ON "UpdateClassification"("wsusGuid");

-- CreateIndex
CREATE UNIQUE INDEX "WsusServer_wsusServerGuid_key" ON "WsusServer"("wsusServerGuid");

-- AddForeignKey
ALTER TABLE "Computer" ADD CONSTRAINT "Computer_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ComputerGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerGroupMembership" ADD CONSTRAINT "ComputerGroupMembership_computerId_fkey" FOREIGN KEY ("computerId") REFERENCES "Computer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerGroupMembership" ADD CONSTRAINT "ComputerGroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ComputerGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateCategory" ADD CONSTRAINT "UpdateCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "UpdateCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateKbArticle" ADD CONSTRAINT "UpdateKbArticle_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "Update"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateCategoryMapping" ADD CONSTRAINT "UpdateCategoryMapping_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "Update"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateCategoryMapping" ADD CONSTRAINT "UpdateCategoryMapping_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "UpdateCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateMetadataVersion" ADD CONSTRAINT "UpdateMetadataVersion_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "Update"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServerUpdate" ADD CONSTRAINT "ServerUpdate_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServerUpdate" ADD CONSTRAINT "ServerUpdate_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "Update"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateApproval" ADD CONSTRAINT "UpdateApproval_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateApproval" ADD CONSTRAINT "UpdateApproval_serverUpdateId_fkey" FOREIGN KEY ("serverUpdateId") REFERENCES "ServerUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateApproval" ADD CONSTRAINT "UpdateApproval_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ComputerGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerUpdateStatus" ADD CONSTRAINT "ComputerUpdateStatus_serverUpdateId_fkey" FOREIGN KEY ("serverUpdateId") REFERENCES "ServerUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncRun" ADD CONSTRAINT "SyncRun_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServerUpdateSnapshot" ADD CONSTRAINT "ServerUpdateSnapshot_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServerUpdateSnapshot" ADD CONSTRAINT "ServerUpdateSnapshot_serverUpdateId_fkey" FOREIGN KEY ("serverUpdateId") REFERENCES "ServerUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerStatusSnapshot" ADD CONSTRAINT "ComputerStatusSnapshot_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerStatusSnapshot" ADD CONSTRAINT "ComputerStatusSnapshot_computerId_fkey" FOREIGN KEY ("computerId") REFERENCES "Computer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateStatusHistory" ADD CONSTRAINT "UpdateStatusHistory_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateStatusHistory" ADD CONSTRAINT "UpdateStatusHistory_computerId_fkey" FOREIGN KEY ("computerId") REFERENCES "Computer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpdateStatusHistory" ADD CONSTRAINT "UpdateStatusHistory_serverUpdateId_fkey" FOREIGN KEY ("serverUpdateId") REFERENCES "ServerUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
