-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "CaseMilestone" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "milestoneNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'PENDING',
    "dueDate" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "completedById" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CaseMilestone_caseId_idx" ON "CaseMilestone"("caseId");

-- CreateIndex
CREATE INDEX "CaseMilestone_caseId_sortOrder_idx" ON "CaseMilestone"("caseId", "sortOrder");

-- CreateIndex
CREATE INDEX "CaseMilestone_status_idx" ON "CaseMilestone"("status");

-- CreateIndex
CREATE INDEX "CaseMilestone_dueDate_idx" ON "CaseMilestone"("dueDate");

-- CreateIndex
CREATE INDEX "CaseMilestone_createdById_idx" ON "CaseMilestone"("createdById");

-- CreateIndex
CREATE INDEX "CaseMilestone_completedById_idx" ON "CaseMilestone"("completedById");

-- CreateIndex
CREATE INDEX "CaseMilestone_organizationId_idx" ON "CaseMilestone"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CaseMilestone_caseId_milestoneNumber_key" ON "CaseMilestone"("caseId", "milestoneNumber");

-- AddForeignKey
ALTER TABLE "CaseMilestone" ADD CONSTRAINT "CaseMilestone_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMilestone" ADD CONSTRAINT "CaseMilestone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMilestone" ADD CONSTRAINT "CaseMilestone_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseMilestone" ADD CONSTRAINT "CaseMilestone_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
