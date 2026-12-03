import prisma from "../config/prismaClient.js";

/**
 * Cron job: find all active subscriptions whose endDate has passed
 * and mark them as expired.  Also deactivates the associated
 * organization, tenant, and users so they cannot access the system
 * until they renew.
 */
export const processExpiredSubscriptions = async () => {
  try {
    const now = new Date();

    const expiredSubscriptions = await prisma.subscription.findMany({
      where: {
        status: "active",
        endDate: { lt: now, not: null },
      },
      include: {
        organization: {
          select: { id: true, tenantId: true },
        },
      },
    });

    if (expiredSubscriptions.length === 0) {
      return;
    }

    console.log(
      `[SubscriptionExpiryCron] Found ${expiredSubscriptions.length} expired subscription(s). Processing...`,
    );

    for (const subscription of expiredSubscriptions) {
      try {
        await prisma.$transaction(async (tx) => {
          // 1. Mark subscription as expired
          await tx.subscription.update({
            where: { id: subscription.id },
            data: { status: "expired" },
          });

          // 2. Mark the matching organization license as expired
          await tx.organizationLicense.updateMany({
            where: {
              organizationId: subscription.organizationId,
              licenseId: subscription.licenseId,
              status: "active",
            },
            data: { status: "expired" },
          });

          // 3. Check if the org has any OTHER active subscriptions remaining
          const remainingActive = await tx.subscription.count({
            where: {
              organizationId: subscription.organizationId,
              status: "active",
            },
          });

          // Only deactivate org/tenant/users if there are no active subs left
          if (remainingActive === 0) {
            // 4. Deactivate organization
            await tx.organization.update({
              where: { id: subscription.organizationId },
              data: { status: "inactive" },
            });

            // 5. Deactivate tenant
            if (subscription.organization?.tenantId) {
              await tx.tenant.update({
                where: { id: subscription.organization.tenantId },
                data: { status: "inactive" },
              });
            }

            // 6. Deactivate all users in the organization
            await tx.user.updateMany({
              where: {
                organizationId: subscription.organizationId,
                status: "active",
              },
              data: { status: "inactive" },
            });

            console.log(
              `[SubscriptionExpiryCron] Subscription #${subscription.id} expired → org ${subscription.organizationId} deactivated (no remaining active subscriptions).`,
            );
          } else {
            console.log(
              `[SubscriptionExpiryCron] Subscription #${subscription.id} expired → org ${subscription.organizationId} still has ${remainingActive} active subscription(s), not deactivating.`,
            );
          }
        });
      } catch (subError) {
        // Log and continue — don't let one failure block the rest
        console.error(
          `[SubscriptionExpiryCron] Failed to expire subscription #${subscription.id}:`,
          subError.message || subError,
        );
      }
    }

    console.log("[SubscriptionExpiryCron] Finished processing expired subscriptions.");
  } catch (error) {
    console.error("[SubscriptionExpiryCron] Error:", error.message || error);
  }
};
