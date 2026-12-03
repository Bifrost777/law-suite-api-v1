/*
  Warnings:

  - You are about to drop the column `completed` on the `TaskChecklist` table. All the data in the column will be lost.
  - You are about to drop the column `order` on the `TaskChecklist` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[organizationId,slug]` on the table `TaskCategory` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `createdById` to the `TaskChecklist` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `TaskChecklist` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TaskChecklist" DROP COLUMN "completed",
DROP COLUMN "order",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "createdById" TEXT NOT NULL,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "isCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE INDEX "Task_categoryId_idx" ON "Task"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskCategory_organizationId_slug_key" ON "TaskCategory"("organizationId", "slug");

-- CreateIndex
CREATE INDEX "TaskChecklist_taskId_idx" ON "TaskChecklist"("taskId");

-- AddForeignKey
ALTER TABLE "TaskChecklist" ADD CONSTRAINT "TaskChecklist_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
