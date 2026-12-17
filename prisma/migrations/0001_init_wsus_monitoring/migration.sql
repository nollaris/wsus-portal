-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "WsusServer" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "hostname" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 8530,
    "useSsl" BOOLEAN NOT NULL DEFAULT false,
    "serverVersion" TEXT NOT NULL DEFAULT '10.0.20348.2110',
    "description" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "monitoringEnabled" BOOLEAN NOT NULL DEFAULT true,
    "connectionStatus" TEXT NOT NULL DEFAULT 'unknown',
    "lastConnectedAt" TIMESTAMPTZ(3),
    "lastSyncAt" TIMESTAMPTZ(3),
    "lastSyncStatus" TEXT NOT NULL DEFAULT 'never',
    "nextScheduledSyncAt" TIMESTAMPTZ(3),
    "syncIntervalHours" INTEGER NOT NULL DEFAULT 12,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WsusServer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComputerGroup" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComputerGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Computer" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "computerName" TEXT NOT NULL,
    "fqdn" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "operatingSystem" TEXT NOT NULL,
    "osVersion" TEXT NOT NULL,
    "osBuild" TEXT NOT NULL,
    "architecture" TEXT NOT NULL DEFAULT 'x64',
    "lastStatusReportAt" TIMESTAMPTZ(3),
    "lastSyncAt" TIMESTAMPTZ(3),
    "lastContactAt" TIMESTAMPTZ(3),
    "clientStatus" TEXT NOT NULL DEFAULT 'reporting',
    "rebootRequired" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Computer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpdateClassification" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "UpdateClassification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Update" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "classificationId" UUID NOT NULL,
    "externalUpdateId" TEXT NOT NULL,
    "kbNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "architecture" TEXT NOT NULL DEFAULT 'x64',
    "msrcSeverity" TEXT NOT NULL DEFAULT 'Unspecified',
    "releaseDate" TIMESTAMPTZ(3) NOT NULL,
    "approvalStatus" TEXT NOT NULL DEFAULT 'not_approved',
    "isSuperseded" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Update_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComputerUpdateStatus" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "computerId" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "installationStatus" TEXT NOT NULL,
    "installedAt" TIMESTAMPTZ(3),
    "lastAttemptAt" TIMESTAMPTZ(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ComputerUpdateStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SynchronizationHistory" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "triggerType" TEXT NOT NULL DEFAULT 'scheduled',
    "updatesReceived" INTEGER NOT NULL DEFAULT 0,
    "newUpdates" INTEGER NOT NULL DEFAULT 0,
    "revisedUpdates" INTEGER NOT NULL DEFAULT 0,
    "expiredUpdates" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "errorMessage" TEXT,

    CONSTRAINT "SynchronizationHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonitoringSnapshot" (
    "id" UUID NOT NULL,
    "serverId" UUID NOT NULL,
    "snapshotDate" TIMESTAMPTZ(3) NOT NULL,
    "totalClients" INTEGER NOT NULL,
    "reportingClients" INTEGER NOT NULL,
    "notReportingClients" INTEGER NOT NULL,
    "installedUpdates" INTEGER NOT NULL,
    "pendingUpdates" INTEGER NOT NULL,
    "failedUpdates" INTEGER NOT NULL,
    "complianceRate" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "MonitoringSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" UUID NOT NULL,
    "timestamp" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eventType" TEXT NOT NULL,
    "serverId" UUID,
    "computerId" UUID,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "details" TEXT,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WsusServer_name_key" ON "WsusServer"("name");

-- CreateIndex
CREATE INDEX "WsusServer_connectionStatus_idx" ON "WsusServer"("connectionStatus");

-- CreateIndex
CREATE INDEX "WsusServer_monitoringEnabled_idx" ON "WsusServer"("monitoringEnabled");

-- CreateIndex
CREATE INDEX "WsusServer_hostname_idx" ON "WsusServer"("hostname");

-- CreateIndex
CREATE INDEX "ComputerGroup_serverId_idx" ON "ComputerGroup"("serverId");

-- CreateIndex
CREATE UNIQUE INDEX "ComputerGroup_serverId_name_key" ON "ComputerGroup"("serverId", "name");

-- CreateIndex
CREATE INDEX "Computer_serverId_clientStatus_idx" ON "Computer"("serverId", "clientStatus");

-- CreateIndex
CREATE INDEX "Computer_groupId_idx" ON "Computer"("groupId");

-- CreateIndex
CREATE INDEX "Computer_operatingSystem_idx" ON "Computer"("operatingSystem");

-- CreateIndex
CREATE INDEX "Computer_computerName_idx" ON "Computer"("computerName");

-- CreateIndex
CREATE INDEX "Computer_rebootRequired_idx" ON "Computer"("rebootRequired");

-- CreateIndex
CREATE UNIQUE INDEX "Computer_serverId_computerName_key" ON "Computer"("serverId", "computerName");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateClassification_slug_key" ON "UpdateClassification"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "UpdateClassification_name_key" ON "UpdateClassification"("name");

-- CreateIndex
CREATE INDEX "Update_serverId_classificationId_idx" ON "Update"("serverId", "classificationId");

-- CreateIndex
CREATE INDEX "Update_kbNumber_idx" ON "Update"("kbNumber");

-- CreateIndex
CREATE INDEX "Update_approvalStatus_idx" ON "Update"("approvalStatus");

-- CreateIndex
CREATE INDEX "Update_releaseDate_idx" ON "Update"("releaseDate");

-- CreateIndex
CREATE INDEX "Update_isSuperseded_idx" ON "Update"("isSuperseded");

-- CreateIndex
CREATE UNIQUE INDEX "Update_serverId_externalUpdateId_key" ON "Update"("serverId", "externalUpdateId");

-- CreateIndex
CREATE INDEX "ComputerUpdateStatus_serverId_installationStatus_idx" ON "ComputerUpdateStatus"("serverId", "installationStatus");

-- CreateIndex
CREATE INDEX "ComputerUpdateStatus_computerId_installationStatus_idx" ON "ComputerUpdateStatus"("computerId", "installationStatus");

-- CreateIndex
CREATE INDEX "ComputerUpdateStatus_updateId_installationStatus_idx" ON "ComputerUpdateStatus"("updateId", "installationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ComputerUpdateStatus_computerId_updateId_key" ON "ComputerUpdateStatus"("computerId", "updateId");

-- CreateIndex
CREATE INDEX "SynchronizationHistory_serverId_startedAt_idx" ON "SynchronizationHistory"("serverId", "startedAt");

-- CreateIndex
CREATE INDEX "SynchronizationHistory_status_idx" ON "SynchronizationHistory"("status");

-- CreateIndex
CREATE INDEX "SynchronizationHistory_startedAt_idx" ON "SynchronizationHistory"("startedAt");

-- CreateIndex
CREATE INDEX "MonitoringSnapshot_serverId_snapshotDate_idx" ON "MonitoringSnapshot"("serverId", "snapshotDate");

-- CreateIndex
CREATE INDEX "MonitoringSnapshot_snapshotDate_idx" ON "MonitoringSnapshot"("snapshotDate");

-- CreateIndex
CREATE UNIQUE INDEX "MonitoringSnapshot_serverId_snapshotDate_key" ON "MonitoringSnapshot"("serverId", "snapshotDate");

-- CreateIndex
CREATE INDEX "ActivityLog_timestamp_idx" ON "ActivityLog"("timestamp");

-- CreateIndex
CREATE INDEX "ActivityLog_serverId_timestamp_idx" ON "ActivityLog"("serverId", "timestamp");

-- CreateIndex
CREATE INDEX "ActivityLog_eventType_idx" ON "ActivityLog"("eventType");

-- CreateIndex
CREATE INDEX "ActivityLog_status_idx" ON "ActivityLog"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SystemSetting_key_key" ON "SystemSetting"("key");

-- CreateIndex
CREATE INDEX "SystemSetting_category_idx" ON "SystemSetting"("category");

-- AddForeignKey
ALTER TABLE "ComputerGroup" ADD CONSTRAINT "ComputerGroup_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Computer" ADD CONSTRAINT "Computer_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Computer" ADD CONSTRAINT "Computer_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ComputerGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Update" ADD CONSTRAINT "Update_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Update" ADD CONSTRAINT "Update_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "UpdateClassification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerUpdateStatus" ADD CONSTRAINT "ComputerUpdateStatus_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerUpdateStatus" ADD CONSTRAINT "ComputerUpdateStatus_computerId_fkey" FOREIGN KEY ("computerId") REFERENCES "Computer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerUpdateStatus" ADD CONSTRAINT "ComputerUpdateStatus_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "Update"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SynchronizationHistory" ADD CONSTRAINT "SynchronizationHistory_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonitoringSnapshot" ADD CONSTRAINT "MonitoringSnapshot_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "WsusServer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_computerId_fkey" FOREIGN KEY ("computerId") REFERENCES "Computer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
