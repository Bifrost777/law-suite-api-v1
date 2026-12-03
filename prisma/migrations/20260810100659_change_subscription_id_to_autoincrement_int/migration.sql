/*
  Warnings:

  - The `subscriptionId` column on the `LicenseHistory` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `subscriptionId` column on the `PaymentHistory` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `Subscription` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `Subscription` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `subscriptionId` on the `Payment` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `subscriptionId` on the `RenewHistory` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- DropForeignKey
ALTER TABLE "LicenseHistory" DROP CONSTRAINT "LicenseHistory_subscriptionId_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_subscriptionId_fkey";

-- DropForeignKey
ALTER TABLE "PaymentHistory" DROP CONSTRAINT "PaymentHistory_subscriptionId_fkey";

-- DropForeignKey
ALTER TABLE "RenewHistory" DROP CONSTRAINT "RenewHistory_subscriptionId_fkey";

-- AlterTable
ALTER TABLE "LicenseHistory" DROP COLUMN "subscriptionId",
ADD COLUMN     "subscriptionId" INTEGER;

-- AlterTable
ALTER TABLE "Payment" DROP COLUMN "subscriptionId",
ADD COLUMN     "subscriptionId" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "PaymentHistory" DROP COLUMN "subscriptionId",
ADD COLUMN     "subscriptionId" INTEGER;

-- AlterTable
ALTER TABLE "RenewHistory" DROP COLUMN "subscriptionId",
ADD COLUMN     "subscriptionId" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseHistory" ADD CONSTRAINT "LicenseHistory_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentHistory" ADD CONSTRAINT "PaymentHistory_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewHistory" ADD CONSTRAINT "RenewHistory_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
