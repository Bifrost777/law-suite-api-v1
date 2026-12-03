-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('task_reminder', 'hearing_reminder', 'case_status_update', 'appointment_reminder', 'document_expiry');

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_subscriptionId_fkey";

-- CreateTable
CREATE TABLE "OrganizationEmailTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "OrganizationEmailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationEmailTemplate_organizationId_idx" ON "OrganizationEmailTemplate"("organizationId");

-- CreateIndex
CREATE INDEX "OrganizationEmailTemplate_type_idx" ON "OrganizationEmailTemplate"("type");

-- CreateIndex
CREATE INDEX "OrganizationEmailTemplate_organizationId_isEnabled_idx" ON "OrganizationEmailTemplate"("organizationId", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationEmailTemplate_organizationId_type_deletedAt_key" ON "OrganizationEmailTemplate"("organizationId", "type", "deletedAt");

-- AddForeignKey
ALTER TABLE "OrganizationEmailTemplate" ADD CONSTRAINT "OrganizationEmailTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationEmailTemplate" ADD CONSTRAINT "OrganizationEmailTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
