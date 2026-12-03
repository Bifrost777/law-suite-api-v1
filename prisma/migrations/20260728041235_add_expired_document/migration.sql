-- CreateTable
CREATE TABLE "ExpiredDocument" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "originalName" TEXT,
    "url" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "folderPath" TEXT,
    "documentType" "DocumentType",
    "caseId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "uploadedById" TEXT,
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "isConfidential" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expiresAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purgeAfterAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ExpiredDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpiredDocument_caseId_idx" ON "ExpiredDocument"("caseId");

-- CreateIndex
CREATE INDEX "ExpiredDocument_organizationId_idx" ON "ExpiredDocument"("organizationId");

-- CreateIndex
CREATE INDEX "ExpiredDocument_expiredAt_idx" ON "ExpiredDocument"("expiredAt");

-- CreateIndex
CREATE INDEX "ExpiredDocument_purgeAfterAt_idx" ON "ExpiredDocument"("purgeAfterAt");

-- AddForeignKey
ALTER TABLE "ExpiredDocument" ADD CONSTRAINT "ExpiredDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpiredDocument" ADD CONSTRAINT "ExpiredDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpiredDocument" ADD CONSTRAINT "ExpiredDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
