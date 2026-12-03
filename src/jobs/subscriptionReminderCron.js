import prisma from "../config/prismaClient.js";
import { sendSubscriptionReminderMail } from "../services/otpService.js";


/**
 * Cron job: process subscription renewal reminders
 * Finds active subscriptions expiring within 2 days (48 hours)
 * that have not yet had a reminder sent during their current period,
 * sends email reminders to organization admins, and marks reminderSent = true.
 */
export const processSubscriptionReminders = async () => {
  try {
    const now = new Date();
    // 48 hours from now
    const reminderWindowEnd = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const expiringSubscriptions = await prisma.subscription.findMany({
      where: {
        status: "active",
        reminderSent: false,
        endDate: {
          gt: now,
          lte: reminderWindowEnd,
        },
        deletedAt: null,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            tenantId: true,
          },
        },
        license: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (expiringSubscriptions.length === 0) {
      return;
    }

    console.log(
      `[SubscriptionReminderCron] Found ${expiringSubscriptions.length} subscription(s) expiring within 2 days. Processing reminders...`,
    );

    for (const subscription of expiringSubscriptions) {
      try {
        // Find Admin user(s) for the organization
        let adminUsers = await prisma.user.findMany({
          where: {
            organizationId: subscription.organizationId,
            status: "active",
            deletedAt: null,
            roleUsers: {
              some: {
                role: {
                  slug: "admin",
                  deletedAt: null,
                },
                deletedAt: null,
              },
            },
          },
          select: {
            id: true,
            email: true,
            fullName: true,
            firstName: true,
          },
        });

        // Fallback: if no user explicitly has admin role assigned, find any active user in the organization
        if (adminUsers.length === 0) {
          adminUsers = await prisma.user.findMany({
            where: {
              organizationId: subscription.organizationId,
              status: "active",
              deletedAt: null,
            },
            select: {
              id: true,
              email: true,
              fullName: true,
              firstName: true,
            },
            take: 5,
          });
        }

        if (adminUsers.length === 0) {
          console.warn(
            `[SubscriptionReminderCron] No active users found for org ${subscription.organizationId}. Skipping email send.`,
          );
          continue;
        }

        const daysRemaining = Math.max(
          1,
          Math.ceil((new Date(subscription.endDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
        );

        let sentCount = 0;

        for (const admin of adminUsers) {
          if (!admin.email) continue;

          try {
            await sendSubscriptionReminderMail({
              to: admin.email,
              name: admin.fullName || admin.firstName || "Admin",
              orgName: subscription.organization?.name || "Your Organization",
              licenseName: subscription.license?.name || "Law Suite Plan",
              endDate: subscription.endDate,
              daysRemaining,
            });
            sentCount++;
          } catch (mailError) {
            console.error(
              `[SubscriptionReminderCron] Failed to send reminder email to ${admin.email}:`,
              mailError.message || mailError,
            );
          }
        }

        // Mark subscription as reminderSent = true if at least one email succeeded (or to avoid retry loop)
        if (sentCount > 0) {
          await prisma.subscription.update({
            where: { id: subscription.id },
            data: {
              reminderSent: true,
              reminderSentAt: new Date(),
            },
          });

          console.log(
            `[SubscriptionReminderCron] Successfully sent ${sentCount} reminder email(s) for subscription #${subscription.id} (Org: ${subscription.organization?.name}).`,
          );
        }
      } catch (subError) {
        console.error(
          `[SubscriptionReminderCron] Error processing reminder for subscription #${subscription.id}:`,
          subError.message || subError,
        );
      }
    }

    console.log("[SubscriptionReminderCron] Finished processing subscription reminders.");
  } catch (error) {
    console.error("[SubscriptionReminderCron] Error:", error.message || error);
  }
};
