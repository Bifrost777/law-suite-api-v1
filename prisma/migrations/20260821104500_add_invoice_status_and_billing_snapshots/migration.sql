-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('draft', 'issued', 'unpaid', 'paid', 'overdue', 'cancelled', 'refunded');

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "billingAddress" TEXT,
ADD COLUMN IF NOT EXISTS "billingCity" TEXT,
ADD COLUMN IF NOT EXISTS "billingCountry" TEXT,
ADD COLUMN IF NOT EXISTS "billingName" TEXT,
ADD COLUMN IF NOT EXISTS "billingPeriodEnd" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "billingPeriodStart" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "billingPinCode" TEXT,
ADD COLUMN IF NOT EXISTS "billingState" TEXT,
ADD COLUMN IF NOT EXISTS "gstin" TEXT;

-- Convert status column to InvoiceStatus enum
ALTER TABLE "Invoice" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Invoice" ALTER COLUMN "status" TYPE "InvoiceStatus" USING (
  CASE 
    WHEN LOWER("status") = 'paid' THEN 'paid'::"InvoiceStatus"
    WHEN LOWER("status") = 'unpaid' THEN 'unpaid'::"InvoiceStatus"
    WHEN LOWER("status") = 'draft' THEN 'draft'::"InvoiceStatus"
    WHEN LOWER("status") = 'cancelled' THEN 'cancelled'::"InvoiceStatus"
    WHEN LOWER("status") = 'refunded' THEN 'refunded'::"InvoiceStatus"
    WHEN LOWER("status") = 'overdue' THEN 'overdue'::"InvoiceStatus"
    ELSE 'issued'::"InvoiceStatus"
  END
);
ALTER TABLE "Invoice" ALTER COLUMN "status" SET DEFAULT 'issued'::"InvoiceStatus";

-- AlterTable
ALTER TABLE "RenewHistory" ADD COLUMN IF NOT EXISTS "amount" DECIMAL(65,30),
ADD COLUMN IF NOT EXISTS "endDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "period" "BillingPeriod",
ADD COLUMN IF NOT EXISTS "startDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "taxAmount" DECIMAL(65,30),
ADD COLUMN IF NOT EXISTS "taxRate" DECIMAL(65,30),
ADD COLUMN IF NOT EXISTS "totalAmount" DECIMAL(65,30);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RenewHistory_subscriptionId_createdAt_idx" ON "RenewHistory"("subscriptionId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RenewHistory_paymentId_idx" ON "RenewHistory"("paymentId");
