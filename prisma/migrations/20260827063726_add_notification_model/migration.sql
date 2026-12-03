-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'case_assigned';
ALTER TYPE "NotificationType" ADD VALUE 'case_member_removed';
ALTER TYPE "NotificationType" ADD VALUE 'case_document_added';
ALTER TYPE "NotificationType" ADD VALUE 'case_note_added';
ALTER TYPE "NotificationType" ADD VALUE 'task_assigned';
ALTER TYPE "NotificationType" ADD VALUE 'task_updated';
ALTER TYPE "NotificationType" ADD VALUE 'task_commented';
ALTER TYPE "NotificationType" ADD VALUE 'hearing_scheduled';
ALTER TYPE "NotificationType" ADD VALUE 'hearing_updated';
ALTER TYPE "NotificationType" ADD VALUE 'appointment_requested';
ALTER TYPE "NotificationType" ADD VALUE 'appointment_confirmed';
ALTER TYPE "NotificationType" ADD VALUE 'appointment_rescheduled';
ALTER TYPE "NotificationType" ADD VALUE 'license_assigned';
ALTER TYPE "NotificationType" ADD VALUE 'subscription_expiring';
ALTER TYPE "NotificationType" ADD VALUE 'general';

COMMIT;

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "organizationId" TEXT,
    "recipientId" TEXT NOT NULL,
    "senderId" TEXT,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'general',
    "entityType" TEXT,
    "entityId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_recipientId_isRead_idx" ON "Notification"("recipientId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_organizationId_idx" ON "Notification"("organizationId");

-- CreateIndex
CREATE INDEX "Notification_tenantId_idx" ON "Notification"("tenantId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
