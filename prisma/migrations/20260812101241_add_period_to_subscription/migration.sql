-- CreateEnum
CREATE TYPE "BillingPeriod" AS ENUM ('monthly', 'yearly');

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "period" "BillingPeriod" NOT NULL DEFAULT 'monthly';
