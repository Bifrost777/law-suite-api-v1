/*
  Warnings:

  - The `documentType` column on the `TrashedDocument` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "DocumentVersion" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "isConfidential" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tags" TEXT[];

-- AlterTable
ALTER TABLE "TrashedDocument" DROP COLUMN "documentType",
ADD COLUMN     "documentType" "DocumentType";
