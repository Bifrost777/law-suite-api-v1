/*
  Warnings:

  - You are about to drop the column `allowedMimeTypes` on the `OrganizationSettings` table. All the data in the column will be lost.
  - You are about to drop the column `maxFileSizeBytes` on the `OrganizationSettings` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "OrganizationSettings" DROP COLUMN "allowedMimeTypes",
DROP COLUMN "maxFileSizeBytes",
ADD COLUMN     "allowedExtensions" TEXT[],
ADD COLUMN     "maxFileSizeMB" INTEGER;
