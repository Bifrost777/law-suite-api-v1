/*
  Warnings:

  - The primary key for the `License` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `License` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `organizationLicenseId` column on the `LicenseHistory` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `OrganizationLicense` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `OrganizationLicense` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `Permission` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `Permission` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `PlanPermission` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `PlanPermission` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `licenseId` on the `LicenseHistory` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `licenseId` on the `OrganizationLicense` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `licenseId` on the `PlanPermission` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `permissionId` on the `PlanPermission` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `permissionId` on the `RolePermission` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `licenseId` on the `Subscription` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- DropForeignKey
ALTER TABLE "LicenseHistory" DROP CONSTRAINT "LicenseHistory_licenseId_fkey";

-- DropForeignKey
ALTER TABLE "LicenseHistory" DROP CONSTRAINT "LicenseHistory_organizationLicenseId_fkey";

-- DropForeignKey
ALTER TABLE "OrganizationLicense" DROP CONSTRAINT "OrganizationLicense_licenseId_fkey";

-- DropForeignKey
ALTER TABLE "PlanPermission" DROP CONSTRAINT "PlanPermission_licenseId_fkey";

-- DropForeignKey
ALTER TABLE "PlanPermission" DROP CONSTRAINT "PlanPermission_permissionId_fkey";

-- DropForeignKey
ALTER TABLE "RolePermission" DROP CONSTRAINT "RolePermission_permissionId_fkey";

-- DropForeignKey
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_licenseId_fkey";

-- AlterTable
ALTER TABLE "License" DROP CONSTRAINT "License_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "License_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "LicenseHistory" DROP COLUMN "licenseId",
ADD COLUMN     "licenseId" INTEGER NOT NULL,
DROP COLUMN "organizationLicenseId",
ADD COLUMN     "organizationLicenseId" INTEGER;

-- AlterTable
ALTER TABLE "OrganizationLicense" DROP CONSTRAINT "OrganizationLicense_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
DROP COLUMN "licenseId",
ADD COLUMN     "licenseId" INTEGER NOT NULL,
ADD CONSTRAINT "OrganizationLicense_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "Permission" DROP CONSTRAINT "Permission_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "Permission_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "PlanPermission" DROP CONSTRAINT "PlanPermission_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
DROP COLUMN "licenseId",
ADD COLUMN     "licenseId" INTEGER NOT NULL,
DROP COLUMN "permissionId",
ADD COLUMN     "permissionId" INTEGER NOT NULL,
ADD CONSTRAINT "PlanPermission_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "RolePermission" DROP COLUMN "permissionId",
ADD COLUMN     "permissionId" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "Subscription" DROP COLUMN "licenseId",
ADD COLUMN     "licenseId" INTEGER NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "PlanPermission_licenseId_permissionId_key" ON "PlanPermission"("licenseId", "permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");

-- AddForeignKey
ALTER TABLE "OrganizationLicense" ADD CONSTRAINT "OrganizationLicense_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPermission" ADD CONSTRAINT "PlanPermission_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPermission" ADD CONSTRAINT "PlanPermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseHistory" ADD CONSTRAINT "LicenseHistory_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseHistory" ADD CONSTRAINT "LicenseHistory_organizationLicenseId_fkey" FOREIGN KEY ("organizationLicenseId") REFERENCES "OrganizationLicense"("id") ON DELETE SET NULL ON UPDATE CASCADE;
