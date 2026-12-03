/*
  Warnings:

  - Added the required column `organizationId` to the `CaseHearing` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `CaseHearing` table without a default value. This is not possible if the table is not empty.
  - Made the column `status` on table `CaseHearing` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "HearingType" AS ENUM ('general', 'admission', 'evidence', 'arguments', 'cross_examination', 'examination', 'judgement', 'order', 'bail', 'mediation', 'settlement', 'mention', 'pre_trial', 'trial', 'appeal', 'other');

-- AlterEnum
ALTER TYPE "HearingStatus" ADD VALUE 'postponed';

-- AlterTable
ALTER TABLE "CaseHearing" ADD COLUMN     "adjournmentReason" TEXT,
ADD COLUMN     "benchName" TEXT,
ADD COLUMN     "courtNumber" TEXT,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "description" TEXT,
ADD COLUMN     "hearingTime" TIMESTAMP(3),
ADD COLUMN     "hearingType" "HearingType" NOT NULL DEFAULT 'general',
ADD COLUMN     "orderDetails" TEXT,
ADD COLUMN     "organizationId" TEXT NOT NULL,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "reminderAt" TIMESTAMP(3),
ADD COLUMN     "reminderSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "updatedById" TEXT,
ALTER COLUMN "status" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'scheduled';

-- CreateIndex
CREATE INDEX "CaseHearing_organizationId_idx" ON "CaseHearing"("organizationId");

-- CreateIndex
CREATE INDEX "CaseHearing_status_idx" ON "CaseHearing"("status");

-- CreateIndex
CREATE INDEX "CaseHearing_nextHearingDate_idx" ON "CaseHearing"("nextHearingDate");

-- CreateIndex
CREATE INDEX "CaseHearing_organizationId_hearingDate_idx" ON "CaseHearing"("organizationId", "hearingDate");

-- AddForeignKey
ALTER TABLE "CaseHearing" ADD CONSTRAINT "CaseHearing_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseHearing" ADD CONSTRAINT "CaseHearing_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
