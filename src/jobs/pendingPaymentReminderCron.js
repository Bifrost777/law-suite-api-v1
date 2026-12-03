import prisma from "../config/prismaClient.js";
import { sendPendingPaymentReminderMail } from "../services/otpService.js";


/**
 * Cron job: process pending payment reminders
 * Finds pending payments within a 72-hour window and sends step-wise reminders:
 *  - 72h remaining (at/near order creation)
 *  - 24h remaining (at >= 48h elapsed)
 *  - 6h remaining (at >= 66h elapsed)
 *  - Past 72h: Marks payment status as "failed" (expired)
 */
export const processPendingPaymentReminders = async () => {
  try {
    const now = new Date();

    const pendingPayments = await prisma.payment.findMany({
      where: {
        status: "pending",
        deletedAt: null,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        subscription: {
          include: {
            license: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (pendingPayments.length === 0) {
      return;
    }

    console.log(
      `[PendingPaymentReminderCron] Found ${pendingPayments.length} pending payment(s). Processing...`,
    );

    for (const payment of pendingPayments) {
      try {
        const createdAt = new Date(payment.createdAt);
        const elapsedHours = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60);
        const expiryDate = new Date(createdAt.getTime() + 72 * 60 * 60 * 1000);

        // If payment exceeds 72 hours, auto-expire payment status to failed
        if (elapsedHours >= 72) {
          await prisma.payment.update({
            where: { id: payment.id },
            data: { status: "failed" },
          });
          console.log(
            `[PendingPaymentReminderCron] Payment #${payment.id} for Org ${payment.organization?.name} expired after 72h. Marked status = failed.`,
          );
          continue;
        }

        // Determine which reminder step to process
        let targetStep = null; // '72h' | '24h' | '6h'
        let hoursRemaining = 72;

        if (elapsedHours >= 66 && !payment.reminder6hSent) {
          targetStep = "6h";
          hoursRemaining = 6;
        } else if (elapsedHours >= 48 && elapsedHours < 66 && !payment.reminder24hSent) {
          targetStep = "24h";
          hoursRemaining = 24;
        } else if (elapsedHours < 48 && !payment.reminder72hSent) {
          targetStep = "72h";
          hoursRemaining = 72;
        }

        if (!targetStep) {
          continue;
        }

        // Find Admin user(s) for the organization
        let adminUsers = await prisma.user.findMany({
          where: {
            organizationId: payment.organizationId,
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

        // Fallback: search any user in organization if specific admin role user not found
        if (adminUsers.length === 0) {
          adminUsers = await prisma.user.findMany({
            where: {
              organizationId: payment.organizationId,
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
            `[PendingPaymentReminderCron] No users found for org ${payment.organizationId}. Skipping reminder.`,
          );
          continue;
        }

        const planName = payment.subscription?.license?.name || "Subscription Plan";
        const orgName = payment.organization?.name || "Your Organization";
        const amount = payment.totalAmount || payment.amount || 0;
        const orderId = payment.transactionId || payment.id;

        let sentCount = 0;
        for (const admin of adminUsers) {
          if (!admin.email) continue;
          try {
            await sendPendingPaymentReminderMail({
              to: admin.email,
              name: admin.fullName || admin.firstName || "Admin",
              orgName,
              planName,
              amount,
              orderId,
              hoursRemaining,
              expiryDate,
            });
            sentCount++;
          } catch (mailError) {
            console.error(
              `[PendingPaymentReminderCron] Failed to send reminder to ${admin.email}:`,
              mailError.message || mailError,
            );
          }
        }

        // Mark corresponding reminder flag as sent in DB
        if (sentCount > 0) {
          const updateData = {};
          if (targetStep === "72h") updateData.reminder72hSent = true;
          if (targetStep === "24h") updateData.reminder24hSent = true;
          if (targetStep === "6h") updateData.reminder6hSent = true;

          await prisma.payment.update({
            where: { id: payment.id },
            data: updateData,
          });

          console.log(
            `[PendingPaymentReminderCron] Sent ${sentCount} ${targetStep} reminder email(s) for Payment #${payment.id} (Org: ${orgName}).`,
          );
        }
      } catch (paymentError) {
        console.error(
          `[PendingPaymentReminderCron] Error processing Payment #${payment.id}:`,
          paymentError.message || paymentError,
        );
      }
    }

    console.log("[PendingPaymentReminderCron] Finished processing pending payment reminders.");
  } catch (error) {
    console.error("[PendingPaymentReminderCron] Global error:", error.message || error);
  }
};
