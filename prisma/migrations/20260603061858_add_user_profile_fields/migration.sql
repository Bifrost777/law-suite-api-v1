/*
  Warnings:

  - You are about to drop the column `status` on the `Tax` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[barCouncilNumber]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "Specialization" AS ENUM ('criminal', 'civil', 'corporate', 'family', 'cyber', 'taxation', 'property', 'labor', 'immigration', 'intellectual_property', 'constitutional', 'consumer', 'arbitration', 'banking', 'insurance', 'environmental', 'international', 'human_rights', 'real_estate', 'startup');

-- DropIndex
DROP INDEX "User_phone_key";

-- AlterTable
ALTER TABLE "Tax" DROP COLUMN "status";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "aadharNumber" TEXT,
ADD COLUMN     "accountLockedUntil" TIMESTAMP(3),
ADD COLUMN     "address" TEXT,
ADD COLUMN     "barCouncilNumber" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "district" TEXT,
ADD COLUMN     "emailVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "experienceYears" INTEGER,
ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "panNumber" TEXT,
ADD COLUMN     "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pinCode" TEXT,
ADD COLUMN     "profileImage" TEXT,
ADD COLUMN     "specialization" "Specialization"[] DEFAULT ARRAY[]::"Specialization"[],
ADD COLUMN     "state" TEXT,
ADD COLUMN     "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "twoFactorSecret" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_barCouncilNumber_key" ON "User"("barCouncilNumber");

-- CreateIndex
CREATE INDEX "User_organizationId_status_idx" ON "User"("organizationId", "status");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_phone_idx" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_isClient_idx" ON "User"("isClient");
