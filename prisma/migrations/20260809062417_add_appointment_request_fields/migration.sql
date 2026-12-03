-- CreateEnum
CREATE TYPE "MeetingType" AS ENUM ('in_person', 'phone', 'video');

-- AlterEnum
ALTER TYPE "AppointmentStatus" ADD VALUE 'confirmed';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AppointmentType" ADD VALUE 'document_review';
ALTER TYPE "AppointmentType" ADD VALUE 'general';

-- AlterTable
ALTER TABLE "AppointmentRequest" ADD COLUMN     "endTime" TIMESTAMP(3),
ADD COLUMN     "location" TEXT,
ADD COLUMN     "meetingLink" TEXT,
ADD COLUMN     "meetingType" "MeetingType" NOT NULL DEFAULT 'in_person',
ADD COLUMN     "reminderAt" TIMESTAMP(3),
ADD COLUMN     "reminderSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "respondedAt" TIMESTAMP(3),
ADD COLUMN     "responseNote" TEXT,
ADD COLUMN     "startTime" TIMESTAMP(3),
ADD COLUMN     "subject" TEXT;

-- CreateIndex
CREATE INDEX "AppointmentRequest_organizationId_appointmentDate_idx" ON "AppointmentRequest"("organizationId", "appointmentDate");
