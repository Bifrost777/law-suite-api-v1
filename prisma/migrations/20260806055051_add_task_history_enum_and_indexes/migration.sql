-- CreateEnum
CREATE TYPE "TaskHistoryAction" AS ENUM ('created', 'updated', 'assigned', 'unassigned', 'reassigned', 'status_changed', 'priority_changed', 'progress_updated', 'due_date_changed', 'start_date_changed', 'completed', 'reopened', 'attachment_added', 'attachment_removed', 'checklist_added', 'checklist_updated', 'checklist_completed', 'checklist_reopened', 'checklist_reordered', 'checklist_deleted', 'note_added', 'comment_added', 'label_added', 'label_removed', 'deleted', 'restored');

-- AlterTable with safe PostgreSQL type cast
ALTER TABLE "TaskHistory" ALTER COLUMN "action" TYPE "TaskHistoryAction" USING "action"::"TaskHistoryAction";

-- CreateIndex
CREATE INDEX "TaskHistory_taskId_idx" ON "TaskHistory"("taskId");

-- CreateIndex
CREATE INDEX "TaskHistory_createdAt_idx" ON "TaskHistory"("createdAt");
