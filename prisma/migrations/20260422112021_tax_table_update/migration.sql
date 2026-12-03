/*
  Warnings:

  - You are about to drop the column `name` on the `Tax` table. All the data in the column will be lost.
  - You are about to drop the column `percentage` on the `Tax` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[type,rate,deletedAt]` on the table `Tax` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `rate` to the `Tax` table without a default value. This is not possible if the table is not empty.
  - Added the required column `type` to the `Tax` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Tax" DROP COLUMN "name",
DROP COLUMN "percentage",
ADD COLUMN     "rate" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "type" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Tax_type_rate_deletedAt_key" ON "Tax"("type", "rate", "deletedAt");
