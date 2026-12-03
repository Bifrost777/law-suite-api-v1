import prisma from "../config/prismaClient.js";
import { HTTP_NOT_FOUND, HTTP_BAD_REQUEST } from "../utils/constants.js";
import { getOrganizationId } from "../utils/helper.js";


export const testForceExpireDocument = async (context) => {
  const { id } = context.req.params;
  try {
    const document = await prisma.caseDocument.findFirst({ where: { id } });
    if (!document) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);
    const updatedDocument = await prisma.caseDocument.update({
      where: { id },
      data: { expiresAt: pastDate },
    });
    return;
  } catch (error) {
    console.error("Error force expire document:", error.message || error);
    throw error;
  }
};

/**
 * Test Endpoint Helper: Set active subscriptions for a tenant/organization to expire in 47 hours (2 days)
 * and reset reminderSent = false so the scheduled background cron job will send reminder emails.
 */
export const testSetSubscriptionExpiring = async (context) => {
  const { req } = context;
  try {
    const body = req?.body || {};
    const query = req?.query || {};
    const headers = req?.headers || {};

    let targetOrganizationId =
      getOrganizationId(headers) ||
      body.organization_id ||
      body.organizationId ||
      query.organization_id ||
      query.organizationId ||
      headers["x-organization-id"] ||
      headers["organization-id"];

    const tenantId =
      body.tenant_id ||
      body.tenantId ||
      query.tenant_id ||
      query.tenantId ||
      headers["x-tenant-id"] ||
      headers["tenant-id"];

    if (!targetOrganizationId && tenantId) {
      const org = await prisma.organization.findFirst({
        where: { tenantId, deletedAt: null },
        select: { id: true },
      });
      if (org) {
        targetOrganizationId = org.id;
      }
    }

    if (!targetOrganizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Please provide organization_id or tenant_id in body, query, or headers.",
      };
    }

    // Set end date to 47 hours from now (within the 2-day / 48h reminder window)
    const mockEndDate = new Date(Date.now() + 47 * 60 * 60 * 1000);

    const subscriptions = await prisma.subscription.findMany({
      where: {
        organizationId: targetOrganizationId,
        deletedAt: null,
      },
    });

    if (subscriptions.length === 0) {
      throw {
        status: HTTP_NOT_FOUND,
        message: `No subscriptions found for organization ID ${targetOrganizationId}.`,
      };
    }

    const updateResult = await prisma.subscription.updateMany({
      where: {
        organizationId: targetOrganizationId,
        deletedAt: null,
      },
      data: {
        status: "active",
        endDate: mockEndDate,
        reminderSent: false,
        reminderSentAt: null,
      },
    });

    return {
      organizationId: targetOrganizationId,
      tenantId: tenantId || null,
      updatedCount: updateResult.count,
      mockEndDate,
      reminderSent: false,
      message: `Set ${updateResult.count} subscription(s) for organization ${targetOrganizationId} to expire in 47 hours. The scheduled background cron job will process reminder emails.`,
    };
  } catch (error) {
    console.error("Error setting subscription expiring:", error.message || error);
    throw error;
  }
};

/**
 * Test Endpoint Helper: Trigger hearing reminder test.
 * Sets hearingDate (if past, to +2 days), reminderAt to due now (now - 1 min),
 * resets reminderSent = false, and immediately executes processHearingReminders().
 */
export const testTriggerHearingReminder = async (context) => {
  const { req } = context;
  try {
    const params = req?.params || {};
    const body = req?.body || {};
    const query = req?.query || {};
    const headers = req?.headers || {};

    const hearingId =
      params.id ||
      body.hearing_id ||
      body.hearingId ||
      query.hearing_id ||
      query.hearingId;

    const caseId = body.case_id || body.caseId || query.case_id || query.caseId;

    let targetOrganizationId =
      getOrganizationId(headers) ||
      body.organization_id ||
      body.organizationId ||
      query.organization_id ||
      query.organizationId ||
      headers["x-organization-id"] ||
      headers["organization-id"];

    let targetHearing = null;

    if (hearingId) {
      targetHearing = await prisma.caseHearing.findFirst({
        where: { id: hearingId, deletedAt: null },
      });
    } else if (caseId) {
      targetHearing = await prisma.caseHearing.findFirst({
        where: { caseId, deletedAt: null, status: { notIn: ["cancelled"] } },
        orderBy: { hearingDate: "desc" },
      });
    } else if (targetOrganizationId) {
      targetHearing = await prisma.caseHearing.findFirst({
        where: {
          organizationId: targetOrganizationId,
          deletedAt: null,
          status: { notIn: ["cancelled"] },
        },
        orderBy: { hearingDate: "desc" },
      });
    } else {
      targetHearing = await prisma.caseHearing.findFirst({
        where: { deletedAt: null, status: { notIn: ["cancelled"] } },
        orderBy: { createdAt: "desc" },
      });
    }

    if (!targetHearing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "No scheduled hearing found to trigger reminder for.",
      };
    }

    const now = new Date();
    let mockHearingDate = targetHearing.hearingDate;
    if (!mockHearingDate || new Date(mockHearingDate) <= now) {
      mockHearingDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    }

    const mockReminderAt = new Date(now.getTime() - 60 * 1000);

    const updatedHearing = await prisma.caseHearing.update({
      where: { id: targetHearing.id },
      data: {
        hearingDate: mockHearingDate,
        reminderAt: mockReminderAt,
        reminderSent: false,
        status: "scheduled",
      },
      include: {
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
            client: { select: { email: true, fullName: true } },
            assignedToUser: { select: { email: true, fullName: true } },
          },
        },
      },
    });

    const { processHearingReminders } = await import(
      "../jobs/hearingReminderCron.js"
    );

    await processHearingReminders();

    return {
      hearingId: updatedHearing.id,
      caseNumber: updatedHearing.case?.caseNumber || null,
      caseTitle: updatedHearing.case?.title || null,
      hearingDate: updatedHearing.hearingDate,
      reminderAt: updatedHearing.reminderAt,
      clientEmail: updatedHearing.case?.client?.email || null,
      lawyerEmail: updatedHearing.case?.assignedToUser?.email || null,
      message: `Hearing #${updatedHearing.id} date/reminder set to due now. Hearing reminder pipeline process executed successfully.`,
    };
  } catch (error) {
    console.error("Error triggering hearing reminder test:", error.message || error);
    throw error;
  }
};
