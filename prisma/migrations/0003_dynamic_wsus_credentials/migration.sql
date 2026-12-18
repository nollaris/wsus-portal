-- AlterTable
ALTER TABLE "WsusServer" ADD COLUMN     "apiKeyEncrypted" TEXT,
ADD COLUMN     "apiKeyVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "deletedAt" TIMESTAMPTZ(3),
ADD COLUMN     "lastError" TEXT;

-- CreateIndex
CREATE INDEX "WsusServer_deletedAt_idx" ON "WsusServer"("deletedAt");

-- CreateIndex
CREATE INDEX "WsusServer_apiBaseUrl_idx" ON "WsusServer"("apiBaseUrl");
