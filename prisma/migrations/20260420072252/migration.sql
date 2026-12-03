/*
  Warnings:

  - You are about to alter the column `description` on the `Permission` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.

*/
-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('active', 'inactive');

-- AlterTable
ALTER TABLE "License" ADD COLUMN     "status" "PlanStatus" NOT NULL DEFAULT 'active';

-- AlterTable
ALTER TABLE "Permission" ALTER COLUMN "description" SET DATA TYPE VARCHAR(255);
