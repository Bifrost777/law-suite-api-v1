import prisma from "../config/prismaClient.js";
import { sendHearingReminderMail } from "../services/otpService.js";
import { checkTenantEmailReadiness } from "../repository/emailSettingsRepository.js";
import { createAndSendNotification } from "../services/notificationService.js";


/**
 * Cron job: Process hearing date email reminders (2 days prior to hearing date)
 * Queries scheduled case hearings where:
 *  - deletedAt is null
 *  - status is not "cancelled"
 *  - reminderSent is false
 *  - reminderAt <= now
 *  - hearingDate > now
 */
export const processHearingReminders = async () => {
  try {
    const now = new Date();

    const dueHearings = await prisma.caseHearing.findMany({
      where: {
        deletedAt: null,
        status: { notIn: ["cancelled"] },
        reminderSent: false,
        reminderAt: { lte: now },
        hearingDate: { gt: now },
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
            client: {
              select: {
                id: true,
                email: true,
                fullName: true,
                firstName: true,
              },
            },
            assignedToUser: {
              select: {
                id: true,
                email: true,
                fullName: true,
                firstName: true,
              },
            },
          },
        },
      },
      take: 100,
    });

    if (dueHearings.length === 0) {
      return;
    }

    console.log(
      `[HearingReminderCron] Found ${dueHearings.length} hearing(s) due for 2-day reminder alert. Processing...`
    );

    for (const hearing of dueHearings) {
      try {
        const caseData = hearing.case;
        if (!caseData) {
          continue;
        }

        const clientUser = caseData.client;
        const assignedUser = caseData.assignedToUser;

        // Recipient determination: Primary = Client, Fallback = Assigned Lawyer
        let recipientEmail = null;
        let recipientName = null;
        let recipientUserId = null;

        if (clientUser && clientUser.email) {
          recipientEmail = clientUser.email;
          recipientName = clientUser.fullName || clientUser.firstName || "Valued Client";
          recipientUserId = clientUser.id;
        } else if (assignedUser && assignedUser.email) {
          console.warn(
            `[HearingReminderCron] Hearing #${hearing.id} (Case ${caseData.caseNumber}): Client has no email. Falling back to assigned lawyer (${assignedUser.email}).`
          );
          recipientEmail = assignedUser.email;
          recipientName = assignedUser.fullName || assignedUser.firstName || "Counsel";
          recipientUserId = assignedUser.id;
        } else {
          console.warn(
            `[HearingReminderCron] Hearing #${hearing.id} (Case ${caseData.caseNumber}): Neither Client nor Assigned Lawyer has a valid email address. Skipping.`
          );
          continue;
        }

        // Check full status hierarchy: Org active, Tenant active, User active, SMTP isEnabled
        const readiness = await checkTenantEmailReadiness(
          hearing.organization?.id,
          recipientUserId,
        );

        if (!readiness.isReady) {
          console.log(
            `[HearingReminderCron] Skipping Hearing #${hearing.id} (Case ${caseData.caseNumber}): ${readiness.reason}. Leaving reminder state untouched for retry.`,
          );
          continue;
        }

        // Lock item state before dispatching email to prevent race conditions
        const lockResult = await prisma.caseHearing.updateMany({
          where: {
            id: hearing.id,
            reminderSent: false,
          },
          data: {
            reminderSent: true,
          },
        });

        if (lockResult.count === 0) {
          continue;
        }

        try {
          const mailInfo = await sendHearingReminderMail({
            to: recipientEmail,
            clientName: recipientName,
            caseTitle: caseData.title,
            caseNumber: caseData.caseNumber,
            hearingDate: hearing.hearingDate,
            hearingTime: hearing.hearingTime,
            courtName: hearing.courtName,
            courtNumber: hearing.courtNumber,
            courtRoom: hearing.courtRoom,
            judgeName: hearing.judgeName,
            benchName: hearing.benchName,
            purpose: hearing.purpose,
            agenda: hearing.agenda,
            orgName: hearing.organization?.name || "Law Suite",
            organizationId: hearing.organization?.id,
            recipientUserId,
          });

          if (!mailInfo) {
            // If email was not dispatched, revert claim so it can retry
            await prisma.caseHearing.updateMany({
              where: {
                id: hearing.id,
                reminderSent: true,
              },
              data: {
                reminderSent: false,
              },
            });
            continue;
          }

          console.log(
            `[HearingReminderCron] Successfully sent 2-day hearing reminder for Hearing #${hearing.id} (Case #${caseData.caseNumber}) to ${recipientEmail}.`
          );

          createAndSendNotification({
            organizationId: hearing.organization?.id,
            recipientId: recipientUserId,
            title: "Upcoming Hearing Reminder",
            message: `Reminder: Court hearing for case "${caseData.title || caseData.caseNumber}" at ${hearing.courtName || "Court"}.`,
            type: "hearing_reminder",
            entityType: "hearing",
            entityId: hearing.id,
            metadata: { hearingId: hearing.id, caseId: caseData.id, hearingDate: hearing.hearingDate },
          });
        } catch (mailError) {
          console.error(
            `[HearingReminderCron] Email dispatch failed for Hearing #${hearing.id}:`,
            mailError?.message || mailError
          );

          // Revert reminderSent flag if email failed so it can be retried in next interval
          await prisma.caseHearing.updateMany({
            where: {
              id: hearing.id,
              reminderSent: true,
            },
            data: {
              reminderSent: false,
            },
          });
        }
      } catch (hearingError) {
        console.error(
          `[HearingReminderCron] Error processing hearing #${hearing.id}:`,
          hearingError?.message || hearingError
        );
      }
    }

    console.log("[HearingReminderCron] Finished processing hearing reminder pipeline.");
  } catch (error) {
    console.error("[HearingReminderCron] Error in hearing reminder cron:", error?.message || error);
  }
};
