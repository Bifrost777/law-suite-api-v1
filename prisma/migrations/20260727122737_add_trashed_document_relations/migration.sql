-- AlterTable
ALTER TABLE "TrashedDocument" ALTER COLUMN "tags" SET DEFAULT ARRAY[]::TEXT[];

-- AddForeignKey
ALTER TABLE "TrashedDocument" ADD CONSTRAINT "TrashedDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
