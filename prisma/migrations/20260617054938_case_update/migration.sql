/*
  Warnings:

  - The `priority` column on the `Case` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `status` column on the `Case` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - You are about to drop the column `clientId` on the `CaseDocument` table. All the data in the column will be lost.
  - The `documentType` column on the `CaseDocument` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `caseType` on the `Case` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Made the column `organizationId` on table `CaseDocument` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('draft', 'open', 'investigation', 'hearing_scheduled', 'in_progress', 'judgement_reserved', 'won', 'lost', 'closed', 'archived');

-- CreateEnum
CREATE TYPE "CasePriority" AS ENUM ('low', 'medium', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "CaseType" AS ENUM ('civil', 'criminal', 'family', 'corporate', 'taxation', 'property', 'labor', 'cyber', 'consumer', 'arbitration');

-- CreateEnum
CREATE TYPE "NoteType" AS ENUM ('internal', 'client', 'hearing', 'reminder');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('petition', 'affidavit', 'evidence', 'judgement', 'notice', 'contract', 'invoice', 'identity', 'other');

-- CreateEnum
CREATE TYPE "HearingStatus" AS ENUM ('scheduled', 'completed', 'adjourned', 'cancelled');

-- CreateEnum
CREATE TYPE "CaseCategory" AS ENUM ('divorce', 'child_custody', 'maintenance', 'property_dispute', 'partition_suit', 'cheque_bounce', 'consumer_complaint', 'labor_dispute', 'cyber_fraud', 'tax_appeal');

-- DropIndex
DROP INDEX "Case_caseNumber_key";

-- DropIndex
DROP INDEX "CaseDocument_clientId_idx";

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "caseCategory" "CaseCategory",
ADD COLUMN     "closedById" TEXT,
ADD COLUMN     "closedDate" TIMESTAMP(3),
ADD COLUMN     "courtName" TEXT,
ADD COLUMN     "courtNumber" TEXT,
ADD COLUMN     "judgeName" TEXT,
ADD COLUMN     "nextHearingDate" TIMESTAMP(3),
ADD COLUMN     "remarks" TEXT,
DROP COLUMN "caseType",
ADD COLUMN     "caseType" "CaseType" NOT NULL,
DROP COLUMN "priority",
ADD COLUMN     "priority" "CasePriority" NOT NULL DEFAULT 'medium',
DROP COLUMN "status",
ADD COLUMN     "status" "CaseStatus" NOT NULL DEFAULT 'draft';

-- AlterTable
ALTER TABLE "CaseDocument" DROP COLUMN "clientId",
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "isConfidential" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ocrText" TEXT,
ADD COLUMN     "tags" TEXT[],
DROP COLUMN "documentType",
ADD COLUMN     "documentType" "DocumentType",
ALTER COLUMN "organizationId" SET NOT NULL;

-- AlterTable
ALTER TABLE "CaseHearing" ADD COLUMN     "agenda" TEXT,
ADD COLUMN     "courtRoom" TEXT,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "nextHearingDate" TIMESTAMP(3),
ADD COLUMN     "status" "HearingStatus";

-- AlterTable
ALTER TABLE "CaseNote" ADD COLUMN     "isPrivate" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "noteType" "NoteType",
ADD COLUMN     "title" TEXT;

-- CreateTable
CREATE TABLE "CaseMember" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" INTEGER,
    "assignedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseHistory" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "fieldName" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaseHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CaseMember_caseId_userId_key" ON "CaseMember"("caseId", "userId");

-- CreateIndex
CREATE INDEX "Case_status_idx" ON "Case"("status");

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMember" ADD CONSTRAINT "CaseMember_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMember" ADD CONSTRAINT "CaseMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMember" ADD CONSTRAINT "CaseMember_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMember" ADD CONSTRAINT "CaseMember_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseHearing" ADD CONSTRAINT "CaseHearing_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseDocument" ADD CONSTRAINT "CaseDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseHistory" ADD CONSTRAINT "CaseHistory_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseHistory" ADD CONSTRAINT "CaseHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
