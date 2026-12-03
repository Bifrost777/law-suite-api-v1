/*
  Warnings:

  - Made the column `organizationLicenseId` on table `Subscription` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_organizationLicenseId_fkey";

-- AlterTable
ALTER TABLE "Subscription" ALTER COLUMN "organizationLicenseId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_organizationLicenseId_fkey" FOREIGN KEY ("organizationLicenseId") REFERENCES "OrganizationLicense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
