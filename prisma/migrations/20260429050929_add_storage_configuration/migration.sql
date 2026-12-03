-- AlterTable
ALTER TABLE "CaseDocument" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "fileSize" INTEGER,
ADD COLUMN     "folderPath" TEXT,
ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "organizationId" TEXT,
ADD COLUMN     "originalName" TEXT;

-- AlterTable
ALTER TABLE "OrganizationSettings" ADD COLUMN     "s3AccessKeyId" TEXT,
ADD COLUMN     "s3BucketName" TEXT,
ADD COLUMN     "s3Endpoint" TEXT,
ADD COLUMN     "s3Region" TEXT,
ADD COLUMN     "s3SecretAccessKey" TEXT,
ADD COLUMN     "storageBackend" TEXT NOT NULL DEFAULT 'local';

-- CreateIndex
CREATE INDEX "CaseDocument_organizationId_idx" ON "CaseDocument"("organizationId");

-- CreateIndex
CREATE INDEX "CaseDocument_clientId_idx" ON "CaseDocument"("clientId");
