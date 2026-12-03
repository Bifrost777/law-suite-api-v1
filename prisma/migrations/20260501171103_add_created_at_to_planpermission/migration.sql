/*
  Warnings:

  - You are about to drop the column `description` on the `Role` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[slug,organizationId,isGlobal]` on the table `Role` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `updatedAt` to the `PlanPermission` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "Role_slug_organizationId_key";

-- AlterTable
ALTER TABLE "PlanPermission" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "Role" DROP COLUMN "description",
ADD COLUMN     "licenseId" INTEGER;

-- CreateIndex
CREATE INDEX "Role_organizationId_idx" ON "Role"("organizationId");

-- CreateIndex
CREATE INDEX "Role_licenseId_idx" ON "Role"("licenseId");

-- CreateIndex
CREATE UNIQUE INDEX "Role_slug_organizationId_isGlobal_key" ON "Role"("slug", "organizationId", "isGlobal");

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPermission" ADD CONSTRAINT "PlanPermission_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
