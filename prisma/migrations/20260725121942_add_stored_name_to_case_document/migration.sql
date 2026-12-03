/*
  Warnings:

  - Added the required column `storedName` to the `CaseDocument` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storedName` to the `DocumentVersion` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "CaseDocument" ADD COLUMN     "storedName" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "DocumentVersion" ADD COLUMN     "storedName" TEXT NOT NULL;
