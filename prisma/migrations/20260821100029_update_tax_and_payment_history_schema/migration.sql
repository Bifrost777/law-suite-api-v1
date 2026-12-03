-- AlterTable
ALTER TABLE "PaymentHistory" ADD COLUMN     "amount" DECIMAL(65,30),
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "paymentId" TEXT,
ADD COLUMN     "taxAmount" DECIMAL(65,30),
ADD COLUMN     "taxRate" DECIMAL(65,30),
ADD COLUMN     "totalAmount" DECIMAL(65,30),
ADD COLUMN     "transactionId" TEXT;

-- AlterTable
ALTER TABLE "Tax" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "Transaction_paymentId_idx" ON "Transaction"("paymentId");
