-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CaseStatus" ADD VALUE 'scheduled';
ALTER TYPE "CaseStatus" ADD VALUE 'completed';
ALTER TYPE "CaseStatus" ADD VALUE 'adjourned';
ALTER TYPE "CaseStatus" ADD VALUE 'cancelled';
ALTER TYPE "CaseStatus" ADD VALUE 'postponed';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "HearingStatus" ADD VALUE 'draft';
ALTER TYPE "HearingStatus" ADD VALUE 'open';
ALTER TYPE "HearingStatus" ADD VALUE 'investigation';
ALTER TYPE "HearingStatus" ADD VALUE 'hearing_scheduled';
ALTER TYPE "HearingStatus" ADD VALUE 'in_progress';
ALTER TYPE "HearingStatus" ADD VALUE 'judgement_reserved';
ALTER TYPE "HearingStatus" ADD VALUE 'won';
ALTER TYPE "HearingStatus" ADD VALUE 'lost';
ALTER TYPE "HearingStatus" ADD VALUE 'closed';
ALTER TYPE "HearingStatus" ADD VALUE 'archived';
