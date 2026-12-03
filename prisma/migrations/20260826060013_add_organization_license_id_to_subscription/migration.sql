-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "organizationLicenseId" INTEGER;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_organizationLicenseId_fkey" FOREIGN KEY ("organizationLicenseId") REFERENCES "OrganizationLicense"("id") ON DELETE SET NULL ON UPDATE CASCADE;
