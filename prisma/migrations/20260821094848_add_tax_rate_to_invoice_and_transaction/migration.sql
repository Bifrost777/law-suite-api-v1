-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "taxRate" DECIMAL(65,30) DEFAULT 18.0;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "taxRate" DECIMAL(65,30) DEFAULT 18.0;
