-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CaseCategory" ADD VALUE 'domestic_violence';
ALTER TYPE "CaseCategory" ADD VALUE 'land_acquisition';
ALTER TYPE "CaseCategory" ADD VALUE 'recovery_suit';
ALTER TYPE "CaseCategory" ADD VALUE 'wrongful_termination';
ALTER TYPE "CaseCategory" ADD VALUE 'data_breach';
ALTER TYPE "CaseCategory" ADD VALUE 'trademark';
ALTER TYPE "CaseCategory" ADD VALUE 'copyright';
ALTER TYPE "CaseCategory" ADD VALUE 'patent';
ALTER TYPE "CaseCategory" ADD VALUE 'arbitration';
ALTER TYPE "CaseCategory" ADD VALUE 'criminal_bail';
ALTER TYPE "CaseCategory" ADD VALUE 'criminal_trial';
ALTER TYPE "CaseCategory" ADD VALUE 'criminal_appeal';
ALTER TYPE "CaseCategory" ADD VALUE 'company_law';
ALTER TYPE "CaseCategory" ADD VALUE 'insolvency';
ALTER TYPE "CaseCategory" ADD VALUE 'other';

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "caseValue" DECIMAL(65,30),
ADD COLUMN     "oppositePartyAdvocate" TEXT,
ADD COLUMN     "oppositePartyName" TEXT;

-- AlterTable
ALTER TABLE "CaseHearing" ADD COLUMN     "hearingNumber" INTEGER;
