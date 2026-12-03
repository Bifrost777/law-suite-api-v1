-- AlterTable
ALTER TABLE "TrashedDocument" ADD COLUMN     "uploadedById" TEXT;

-- CreateIndex
CREATE INDEX "TrashedDocument_uploadedById_idx" ON "TrashedDocument"("uploadedById");
