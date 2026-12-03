-- AlterTable
ALTER TABLE "OrganizationSettings" ADD COLUMN     "allowedMimeTypes" TEXT[],
ADD COLUMN     "maxFileSizeBytes" INTEGER;
