import prisma from "../config/prismaClient.js";
import {
  createOrder,
  verifySignature,
  getPublicKey,
} from "../services/razorpay.service.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import crypto from "crypto";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";
import redisService from "../services/redis.service.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  sendActivationMail,
  sendPaymentNotificationMail,
} from "../services/otpService.js";
import {
  recordTransactionRepo,
  generateInvoiceNumber,
  createInvoiceForPayment,
} from "./billingRepository.js";


export const notifyTenantAdminsOfPayment = async ({
  organizationId,
  subscriptionId,
  payment,
  status,
  invoiceNumber = null,
  failureReason = null,
  fallbackUser = null,
}) => {
  try {
    const org = organizationId
      ? await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true },
      })
      : null;

    const subId = subscriptionId || payment?.subscriptionId;
    const sub = subId
      ? await prisma.subscription.findUnique({
        where: { id: Number(subId) },
        include: { license: true },
      })
      : null;

    const planName = sub?.license?.name || "Subscription Plan";
    const orgName = org?.name || "Your Organization";
    const amount = payment?.totalAmount || payment?.amount || 0;
    const transactionId = payment?.transactionId || "N/A";
    const orderId = payment?.orderId || null;
    const date = payment?.paymentDate || payment?.updatedAt || new Date();

    let adminUsers = [];
    if (organizationId) {
      adminUsers = await prisma.user.findMany({
        where: {
          organizationId,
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
    }

    if (adminUsers.length === 0 && fallbackUser?.email) {
      adminUsers = [fallbackUser];
    } else if (adminUsers.length === 0 && organizationId) {
      adminUsers = await prisma.user.findMany({
        where: {
          organizationId,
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
        `[PaymentEmail] No recipient found for org ${organizationId}`,
      );
      return;
    }

    for (const admin of adminUsers) {
      if (!admin?.email) continue;
      await sendPaymentNotificationMail({
        to: admin.email,
        name: admin.fullName || admin.firstName || "Admin",
        orgName,
        planName,
        amount,
        transactionId,
        orderId,
        status,
        date,
        invoiceNumber: invoiceNumber || payment?.invoiceNumber || null,
        failureReason,
      });
    }
  } catch (error) {
    console.error(
      "[PaymentEmail] Error notifying tenant admins:",
      error?.message || error,
    );
  }
};

// Low-level DB helpers
export const createSubscription = async ({
  organizationId,
  licenseId,
  organizationLicenseId = null,
  period = "monthly",
  amount = null,
  taxRate = null,
  taxAmount = null,
  totalAmount = null,
}) => {
  return prisma.subscription.create({
    data: {
      organizationId,
      licenseId,
      ...(organizationLicenseId ? { organizationLicenseId } : {}),
      period,
      status: "active",
      startDate: new Date(),
      ...(amount !== null && amount !== undefined ? { amount } : {}),
      ...(taxRate !== null && taxRate !== undefined ? { taxRate } : {}),
      ...(taxAmount !== null && taxAmount !== undefined ? { taxAmount } : {}),
      ...(totalAmount !== null && totalAmount !== undefined
        ? { totalAmount }
        : {}),
    },
  });
};

export const createPayment = async ({
  subscriptionId,
  organizationId,
  amount,
  totalAmount,
  taxRate,
  taxAmount,
  paymentMethod,
  transactionId,
}) => {
  return prisma.payment.create({
    data: {
      subscriptionId,
      organizationId,
      amount,
      totalAmount,
      taxRate,
      taxAmount,
      paymentMethod,
      status: "pending",
      transactionId,
    },
  });
};

export const findPaymentByTransaction = async (transactionId) => {
  return prisma.payment.findFirst({
    where: { transactionId },
    include: {
      subscription: true,
    },
  });
};

export const updatePaymentStatus = async ({
  paymentId,
  status,
  transactionId,
}) => {
  return prisma.payment.update({
    where: { id: paymentId },
    data: {
      status,
      transactionId,
      paymentDate: new Date(),
    },
  });
};

export const addPaymentHistory = async ({ organizationId, subscriptionId, db = prisma }) => {
  const parsedSubId =
    typeof subscriptionId === "number"
      ? subscriptionId
      : parseInt(subscriptionId, 10);
  return db.paymentHistory.create({
    data: {
      organizationId,
      subscriptionId: parsedSubId,
    },
  });
};

export const calculateEndDate = (startDate, period) => {
  const endDate = new Date(startDate);
  if (period === "yearly") {
    endDate.setFullYear(endDate.getFullYear() + 1);
  } else {
    endDate.setMonth(endDate.getMonth() + 1);
  }
  return endDate;
};

export const activateSubscription = async (subscriptionId) => {
  const parsedSubId =
    typeof subscriptionId === "number"
      ? subscriptionId
      : parseInt(subscriptionId, 10);

  const subscription = await prisma.subscription.findUnique({
    where: { id: parsedSubId },
  });

  const startDate = new Date();
  const endDate = calculateEndDate(
    startDate,
    subscription?.period || "monthly",
  );

  let amountData = {};
  if (
    subscription &&
    (subscription.amount === null || subscription.amount === undefined)
  ) {
    const license = await prisma.license.findUnique({
      where: { id: subscription.licenseId },
    });
    if (license) {
      const unitCost =
        subscription.period === "yearly"
          ? Number(license.yearlyCost || 0)
          : Number(license.monthlyCost || 0);
      const tax = await prisma.tax.findFirst({
        where: { type: "GST", deletedAt: null },
        orderBy: { createdAt: "desc" },
      });
      const taxRate = tax?.rate ?? 18;
      const taxAmount = Number(((unitCost * taxRate) / 100).toFixed(2));
      const totalAmount = Number((unitCost + taxAmount).toFixed(2));
      amountData = {
        amount: unitCost,
        taxRate,
        taxAmount,
        totalAmount,
      };
    }
  }

  const updatedSub = await prisma.subscription.update({
    where: { id: parsedSubId },
    data: {
      status: "active",
      startDate,
      endDate,
      reminderSent: false,
      reminderSentAt: null,
      ...amountData,
    },
  });

  if (subscription?.organizationLicenseId) {
    await prisma.organizationLicense.update({
      where: { id: subscription.organizationLicenseId },
      data: { status: "active", startDate, endDate },
    });
  }

  return updatedSub;
};

export const cancelSubscription = async (context) => {
  const rawId = context.req?.params?.id || context.id || context;
  const id = typeof rawId === "number" ? rawId : parseInt(rawId, 10);
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { id },
    });
    if (!subscription) {
      throw { status: HTTP_NOT_FOUND, message: "Subscription not found" };
    }

    if (subscription.status === "cancelled") {
      return { subscriptionId: subscription.id, status: subscription.status };
    }

    const updated = await prisma.subscription.update({
      where: { id },
      data: {
        status: "cancelled",
        endDate: new Date(),
      },
    });

    await prisma.payment.updateMany({
      where: { subscriptionId: id, status: "pending" },
      data: { status: "failed" },
    });

    await createAuditLog(context, {
      organizationId: subscription.organizationId,
      action: AUDIT_ACTIONS.SUBSCRIPTION_CANCEL,
      resourceType: "subscription",
      resourceId: String(subscription.id),
      metadata: { status: "cancelled", license_id: subscription.licenseId },
    });

    return;
  } catch (error) {
    console.error("Error cancelling subscription:", error.message);
    throw error;
  }
};

// Orchestrators exposed to controllers
export const makeOrder = async (context) => {
  const body = context.req ? context.req.body : context;
  const { email, no_of_license, license_id, currency = "INR" } = body;

  try {
    const formattedEmail = email.toLowerCase();
    const storedData = await redisService.get(`registration:${formattedEmail}`);
    const parsedData = storedData ? JSON.parse(storedData) : null;

    if (!parsedData || !parsedData.isVerified) {
      throw {
        status: HTTP_BAD_REQUEST,
        message:
          "Registration details not verified or session expired. Please verify OTP first.",
      };
    }
    const confirmedLicenseId = Number(license_id);
    const confirmedNoOfLicenses = Number(no_of_license);
    const targetLicense = await prisma.license.findFirst({
      where: {
        id: confirmedLicenseId,
        deletedAt: null,
      },
    });
    if (!targetLicense) {
      throw {
        status: HTTP_NOT_FOUND,
        message: `License with ID ${confirmedLicenseId} not found.`,
      };
    }
    const existingPlanItem = parsedData.plan?.find(
      (p) => (p.license_id || p.licenseId) === confirmedLicenseId,
    );
    const period = existingPlanItem?.period || "monthly";
    parsedData.plan = [
      {
        license_id: confirmedLicenseId,
        number_of_licenses: confirmedNoOfLicenses,
        period: period,
      },
    ];

    const unitPrice =
      period === "yearly"
        ? Number(targetLicense.yearlyCost || 0)
        : Number(targetLicense.monthlyCost || 0);

    const subtotal = unitPrice * confirmedNoOfLicenses;

    const tax = await prisma.tax.findFirst({
      where: {
        type: "GST",
        deletedAt: null,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Calculated plan total amount must be greater than zero",
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: parsedData.tenantName,
          status: "inactive",
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: parsedData.tenantName,
          tenantId: tenant.id,
          isDraft: true,
          status: "inactive",
          address: parsedData.address || null,
          city: parsedData.city || null,
          district: parsedData.district || null,
          state: parsedData.state || null,
          country: parsedData.country || null,
          pinCode: parsedData.pinCode || null,
          domain: parsedData.domain || null,
        },
      });

      // Create Admin Role

      let adminRole = await tx.role.findFirst({
        where: {
          slug: "admin",
          organizationId: organization.id,
          deletedAt: null,
        },
      });

      if (!adminRole) {
        adminRole = await tx.role.create({
          data: {
            name: "Admin",
            slug: "admin",
            isGlobal: false,
            organizationId: organization.id,
          },
        });
      }

      // Create Client Role

      let clientRole = await tx.role.findFirst({
        where: {
          slug: "client",
          organizationId: organization.id,
          deletedAt: null,
        },
      });

      if (!clientRole) {
        clientRole = await tx.role.create({
          data: {
            name: "Client",
            slug: "client",
            isGlobal: false,
            organizationId: organization.id,
          },
        });
      }

      // Get permissions available in purchased license

      const planPermissions = await tx.planPermission.findMany({
        where: {
          licenseId: confirmedLicenseId,
        },
        select: {
          permissionId: true,
          permission: {
            select: {
              id: true,
              slug: true,
            },
          },
        },
      });

      // Admin → All permissions available in purchased license

      const adminPermissionIds = [
        ...new Set(planPermissions.map((pp) => pp.permissionId)),
      ];

      if (adminPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: adminPermissionIds.map((permissionId) => ({
            roleId: adminRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Client → Only view permissions

      const clientPermissionIds = [
        ...new Set(
          planPermissions
            .filter(
              (pp) =>
                pp.permission?.slug && /^view[-_]/i.test(pp.permission.slug),
            )
            .map((pp) => pp.permissionId),
        ),
      ];

      if (clientPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: clientPermissionIds.map((permissionId) => ({
            roleId: clientRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Create initial organization user

      const fullName = `${parsedData.firstName} ${parsedData.lastName}`.trim();

      const user = await tx.user.create({
        data: {
          fullName,
          firstName: parsedData.firstName,
          lastName: parsedData.lastName,
          email: parsedData.email,
          userName: parsedData.userName,
          phone: parsedData.phone,
          password: parsedData.password,
          organizationId: organization.id,
          status: "inactive",
          emailVerified: true,
        },
      });

      // Initial user gets Admin role
      await tx.roleUser.create({
        data: {
          userId: user.id,
          roleId: adminRole.id,
        },
      });

      // Create Organization License FIRST
      const orgLicense = await tx.organizationLicense.create({
        data: {
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          totalLicenses: confirmedNoOfLicenses,
          availableLicenses: confirmedNoOfLicenses,
          startDate: new Date(),
          status: "active",
        },
      });

      // Create Subscription SECOND with organizationLicenseId
      const sub = await tx.subscription.create({
        data: {
          status: "inactive",
          period: period,
          startDate: new Date(),
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          organizationLicenseId: orgLicense.id,
          amount: subtotal,
          taxRate: gstPercentage,
          taxAmount: gstAmount,
          totalAmount: totalAmount,
        },
      });

      // Create License History THIRD linking both
      await tx.licenseHistory.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          subscriptionId: sub.id,
          organizationLicenseId: orgLicense.id,
        },
      });

      return {
        tenant,
        organization,
        user,
        subscription: sub,
        organizationLicense: orgLicense,
      };
    });
    const organizationId = result.organization.id;
    const primarySubscriptionId = result.subscription.id;

    parsedData.organizationId = organizationId;
    parsedData.tenantId = result.tenant.id;
    parsedData.userId = result.user.id;

    await redisService.set(
      `registration:${formattedEmail}`,
      JSON.stringify(parsedData),
      3600,
    );

    const order = await createOrder({
      amount: Math.round(totalAmount * 100),
      currency,
      receipt: `receipt_${Date.now()}`,
      notes: {
        subscriptionId: primarySubscriptionId,
        organizationId,
        email: formattedEmail,
      },
    });

    const payment = await createPayment({
      subscriptionId: primarySubscriptionId,
      organizationId,
      amount: subtotal,
      totalAmount: totalAmount,
      taxRate: gstPercentage,
      taxAmount: gstAmount,
      paymentMethod: "upi",
      transactionId: order.id,
    });

    return {
      order,
      amount: totalAmount,
      currency,
      paymentId: payment.id,
      subscriptionId: primarySubscriptionId,
      organizationId,
      numberOfLicenses: confirmedNoOfLicenses,
      razorpayKeyId: getPublicKey(),
    };
  } catch (error) {
    console.error("Error creating order:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to create order",
    };
  }
};

export const makePayment = async (context) => {
  const body = context.req ? context.req.body : context;
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    paymentMethod,
  } = body;

  try {
    const payment = await findPaymentByTransaction(razorpay_order_id);
    if (!payment) {
      throw { status: HTTP_NOT_FOUND, message: "Payment record not found" };
    }

    if (payment.status === "completed") {
      return { payment, subscription: payment.subscription };
    }

    const isValid = verifySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      await updatePaymentStatus({
        paymentId: payment.id,
        status: "failed",
        transactionId: razorpay_payment_id,
      });
      await notifyTenantAdminsOfPayment({
        organizationId: payment.organizationId,
        subscriptionId: payment.subscriptionId,
        payment: {
          ...payment,
          transactionId: razorpay_payment_id,
          orderId: razorpay_order_id,
        },
        status: "failed",
        failureReason: "Invalid Razorpay signature",
      });
      throw { status: HTTP_BAD_REQUEST, message: "Invalid Razorpay signature" };
    }

    const updatedPayment = await updatePaymentStatus({
      paymentId: payment.id,
      status: "completed",
      transactionId: razorpay_payment_id,
    });

    await recordTransactionRepo({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      amount: payment.amount,
      taxAmount: payment.taxAmount,
      totalAmount: payment.totalAmount,
      paymentMethod: paymentMethod || payment.paymentMethod,
      status: "completed",
      transactionId: razorpay_payment_id,
      orderId: razorpay_order_id,
    });

    await addPaymentHistory({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
    });

    const activationResult = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.update({
        where: { id: payment.organizationId },
        data: { status: "active", isDraft: false },
      });

      const tenant = await tx.tenant.update({
        where: { id: organization.tenantId },
        data: { status: "active" },
      });

      await tx.user.updateMany({
        where: { organizationId: payment.organizationId, status: "inactive" },
        data: { status: "active" },
      });

      const subToActivate = await tx.subscription.findUnique({
        where: { id: payment.subscriptionId },
      });

      const startDate = new Date();
      const endDate = subToActivate
        ? calculateEndDate(startDate, subToActivate.period)
        : calculateEndDate(startDate, "monthly");

      const activatedSub = await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: "active",
          startDate,
          endDate,
          reminderSent: false,
          reminderSentAt: null,
          ...(payment.amount !== null && payment.amount !== undefined
            ? { amount: payment.amount }
            : {}),
          ...(payment.taxRate !== null && payment.taxRate !== undefined
            ? { taxRate: payment.taxRate }
            : {}),
          ...(payment.taxAmount !== null && payment.taxAmount !== undefined
            ? { taxAmount: payment.taxAmount }
            : {}),
          ...(payment.totalAmount !== null && payment.totalAmount !== undefined
            ? { totalAmount: payment.totalAmount }
            : {}),
        },
        include: { license: true },
      });

      if (activatedSub.organizationLicenseId) {
        await tx.organizationLicense.update({
          where: { id: activatedSub.organizationLicenseId },
          data: { status: "active", startDate, endDate },
        });
      }

      const subscription = activatedSub;

      const adminUser = await tx.user.findFirst({
        where: { organizationId: payment.organizationId, deletedAt: null },
      });

      if (adminUser) {
        // Sync role permissions for Admin role based on purchased plan licenses
        const allSubs = await tx.subscription.findMany({
          where: { organizationId: payment.organizationId, status: "active" },
          include: { license: true },
        });

        const adminRole = await tx.role.findFirst({
          where: { slug: "admin", organizationId: payment.organizationId },
        });

        if (adminRole && allSubs.length > 0) {
          const licenseIds = allSubs.map((s) => s.licenseId);
          const planPermissions = await tx.planPermission.findMany({
            where: { licenseId: { in: licenseIds } },
          });

          if (planPermissions.length > 0) {
            const uniquePermissionIds = [
              ...new Set(planPermissions.map((pp) => pp.permissionId)),
            ];

            (await tx.roleRolePermission?.createMany?.({
              data: uniquePermissionIds.map((permissionId) => ({
                roleId: adminRole.id,
                permissionId,
              })),
              skipDuplicates: true,
            })) ||
              (await tx.rolePermission.createMany({
                data: uniquePermissionIds.map((permissionId) => ({
                  roleId: adminRole.id,
                  permissionId,
                })),
                skipDuplicates: true,
              }));
          }
        }

        // Auto-assign admin to exact newly purchased subscription
        // 1. Release single seat from previous subscription if admin had one
        if (
          adminUser.subscriptionId &&
          adminUser.subscriptionId !== subscription.id
        ) {
          const oldSub = await tx.subscription.findUnique({
            where: { id: adminUser.subscriptionId },
          });
          if (oldSub?.organizationLicenseId) {
            const oldOrgLic = await tx.organizationLicense.findUnique({
              where: { id: oldSub.organizationLicenseId },
            });
            if (
              oldOrgLic &&
              oldOrgLic.availableLicenses < oldOrgLic.totalLicenses
            ) {
              await tx.organizationLicense.update({
                where: { id: oldSub.organizationLicenseId },
                data: { availableLicenses: { increment: 1 } },
              });
            }
          }
        }

        // 2. Consume 1 seat from the newly purchased subscription (verifying capacity)
        if (subscription.organizationLicenseId) {
          const targetLic = await tx.organizationLicense.findUnique({
            where: { id: subscription.organizationLicenseId },
          });
          if (targetLic && targetLic.availableLicenses >= 1) {
            await tx.organizationLicense.update({
              where: { id: subscription.organizationLicenseId },
              data: { availableLicenses: { decrement: 1 } },
            });
          }
        }

        // 3. Move admin to the new subscription and set status active
        await tx.user.update({
          where: { id: adminUser.id },
          data: { subscriptionId: subscription.id, status: "active" },
        });
      }

      // Generate Invoice and Link to Payment
      const createdInvoice = await createInvoiceForPayment(tx, {
        payment: updatedPayment,
        subscription,
        organization,
        startDate,
        endDate,
      });

      return { tenant, organization, adminUser, subscription, createdInvoice };
    });

    const finalPayment =
      (await prisma.payment.findUnique({
        where: { id: updatedPayment.id },
        include: { invoice: true },
      })) || updatedPayment;

    if (context.req) {
      await createAuditLog(context, {
        organizationId: activationResult.organization.id,
        targetUserId: activationResult.adminUser?.id,
        action: "tenant-create",
        resourceType: "tenant",
        resourceId: activationResult.tenant.id,
        metadata: {
          tenant_name: activationResult.tenant.name,
          organization_id: activationResult.organization.id,
          payment_id: finalPayment.id,
          invoice_number:
            activationResult.createdInvoice?.invoiceNumber ||
            finalPayment.invoiceNumber,
        },
      });
    }

    if (activationResult.adminUser?.email) {
      await redisService.delete(
        `registration:${activationResult.adminUser.email.toLowerCase()}`,
      );
    }

    await notifyTenantAdminsOfPayment({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      payment: finalPayment,
      status: "completed",
      invoiceNumber:
        activationResult.createdInvoice?.invoiceNumber ||
        finalPayment.invoiceNumber,
      fallbackUser: activationResult.adminUser,
    });

    return {
      payment: finalPayment,
      invoice: activationResult.createdInvoice,
      subscription: activationResult.subscription,
      tenant: activationResult.tenant,
      organization: activationResult.organization,
      user: activationResult.adminUser,
    };
  } catch (error) {
    console.error("Error processing payment:", error.message);
    throw error;
  }
};

export const getSubscriptionsRepo = async (context) => {
  const { req } = context;

  try {
    let {
      page,
      limit,
      size,
      sort,
      status,
      payment_status,
      organization_id,
      tenant_id,
    } = req.query || {};

    page = parseInt(page) || 1;
    limit = parseInt(limit) || parseInt(size) || 10;

    if (page < 1) page = 1;
    if (limit < 1) limit = 10;

    const skip = (page - 1) * limit;
    const headerOrgId = getOrganizationId(req.headers);

    let targetOrganizationId = headerOrgId || organization_id || null;

    if (!targetOrganizationId && tenant_id) {
      const org = await prisma.organization.findFirst({
        where: { tenantId: tenant_id, deletedAt: null },
        select: { id: true },
      });
      if (org) {
        targetOrganizationId = org.id;
      }
    }

    const sortFieldMap = {
      id: "id",
      created_at: "createdAt",
      updated_at: "updatedAt",
      start_date: "startDate",
      end_date: "endDate",
      status: "status",
    };

    let orderBy = {
      createdAt: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace(/^-/, "");

      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    const where = {
      deletedAt: null,
    };

    if (targetOrganizationId) {
      where.organizationId = targetOrganizationId;
    }

    if (status) {
      where.status = status;
    }

    if (payment_status) {
      const paymentWhere = {
        deletedAt: null,
      };
      if (targetOrganizationId) {
        paymentWhere.organizationId = targetOrganizationId;
      }

      const payments = await prisma.payment.findMany({
        where: paymentWhere,
        orderBy: [
          {
            createdAt: "desc",
          },
          {
            id: "desc",
          },
        ],
        select: {
          id: true,
          subscriptionId: true,
          status: true,
          createdAt: true,
        },
      });

      /*
       * Map subscriptionId -> latest payment.
       *
       * Because payments are ordered DESC,
       * the first payment we encounter for a subscription
       * is its latest payment.
       */
      const latestPaymentMap = new Map();

      for (const payment of payments) {
        if (!latestPaymentMap.has(payment.subscriptionId)) {
          latestPaymentMap.set(payment.subscriptionId, payment);
        }
      }

      /*
       * Keep only subscriptions whose latest payment
       * has the requested status.
       */
      const matchingSubscriptionIds = [];

      for (const [subscriptionId, latestPayment] of latestPaymentMap) {
        if (latestPayment.status === payment_status) {
          matchingSubscriptionIds.push(subscriptionId);
        }
      }

      /*
       * If no subscriptions match the latest payment status,
       * force an empty result.
       */
      if (matchingSubscriptionIds.length === 0) {
        return {
          pagination: {
            current_page: page,
            per_page: limit,
            total: 0,
            last_page: 1,
            next_page_url: null,
            prev_page_url: null,
          },
          items: [],
          columns: {
            id: "ID",
            license_name: "LICENSE NAME",
            organization_name: "ORGANIZATION NAME",
            start_date: "START DATE",
            end_date: "END DATE",
            number_of_licenses: "NUMBER OF USERS",
            available_licenses: "AVAILABLE LICENSES",
            status: "STATUS",
            payment_status: "PAYMENT STATUS",
            tenant_id: "TENANT ID",
            license_id: "LICENSE ID",
          },
        };
      }

      where.id = {
        in: matchingSubscriptionIds,
      };
    }

    const total = await prisma.subscription.count({
      where,
    });
    const subscriptions = await prisma.subscription.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        license: {
          select: {
            id: true,
            name: true,
          },
        },

        organization: {
          select: {
            name: true,
            tenantId: true,
          },
        },

        /*
         * Get linked organization license via licenseHistories
         */
        licenseHistories: {
          select: {
            organizationLicense: {
              select: {
                totalLicenses: true,
                availableLicenses: true,
              },
            },
          },
          orderBy: { id: "desc" },
          take: 1,
        },

        /*
         * Get only the latest payment for displaying
         * payment_status in the response.
         */
        payments: {
          where: {
            deletedAt: null,
          },
          orderBy: [
            {
              createdAt: "desc",
            },
            {
              id: "desc",
            },
          ],
          take: 1,
          select: {
            status: true,
            createdAt: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / limit) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("limit", limit);

      if (sort) {
        params.set("sort", sort);
      }

      if (status) {
        params.set("status", status);
      }

      if (payment_status) {
        params.set("payment_status", payment_status);
      }

      if (organization_id) {
        params.set("organization_id", organization_id);
      }

      if (tenant_id) {
        params.set("tenant_id", tenant_id);
      }

      return `${req.baseUrl}${req.path}?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      license_name: "LICENSE NAME",
      organization_name: "ORGANIZATION NAME",
      start_date: "START DATE",
      end_date: "END DATE",
      number_of_licenses: "NUMBER OF USERS",
      available_licenses: "AVAILABLE LICENSES",
      status: "STATUS",
      payment_status: "PAYMENT STATUS",
      tenant_id: "TENANT ID",
      license_id: "LICENSE ID",
    };

    if (!subscriptions || subscriptions.length === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: limit,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    const licenseIds = [
      ...new Set(subscriptions.map((subscription) => subscription.licenseId)),
    ];

    const subscriptionOrgIds = [
      ...new Set(
        subscriptions.map((subscription) => subscription.organizationId),
      ),
    ];

    const orgLicenses = await prisma.organizationLicense.findMany({
      where: {
        organizationId: {
          in: subscriptionOrgIds,
        },
        licenseId: {
          in: licenseIds,
        },
        deletedAt: null,
      },
      select: {
        organizationId: true,
        licenseId: true,
        totalLicenses: true,
        availableLicenses: true,
      },
    });
    const orgLicenseMap = Object.fromEntries(
      orgLicenses.map((organizationLicense) => [
        `${organizationLicense.organizationId}_${organizationLicense.licenseId}`,
        organizationLicense,
      ]),
    );

    const items = subscriptions.map((subscription) => {
      const linkedOrgLicense =
        subscription.licenseHistories?.[0]?.organizationLicense;
      const organizationLicense =
        linkedOrgLicense ||
        orgLicenseMap[
        `${subscription.organizationId}_${subscription.licenseId}`
        ];

      const latestPayment = subscription.payments?.[0];

      return {
        id: subscription.id,
        tenant_id: subscription.organization?.tenantId || null,
        organization_name: subscription.organization?.name || null,
        license_id: subscription.licenseId,
        license_name: subscription.license?.name || null,
        period: subscription.period,
        start_date: subscription.startDate,
        end_date: subscription.endDate,
        number_of_licenses: organizationLicense?.totalLicenses ?? 0,
        available_licenses: organizationLicense?.availableLicenses ?? 0,
        status: subscription.status,
        payment_status: latestPayment?.status || "pending",
      };
    });

    await createAuditLog(context, {
      organizationId: targetOrganizationId,
      action: AUDIT_ACTIONS.SUBSCRIPTION_VIEW,
      resourceType: "subscription",
      metadata: { page, limit, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: limit,
        total,
        last_page: lastPage,

        next_page_url: page < lastPage ? buildQuery(page + 1) : null,

        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },

      items,

      columns,
    };
  } catch (error) {
    console.error("Error fetching subscriptions:", error);
    throw error;
  }
};

export const getSubscription = async (context) => {
  const { req } = context;

  try {
    const rawId = req.params?.id;

    if (!rawId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Subscription ID is required.",
      };
    }

    const id = parseInt(rawId, 10);

    if (Number.isNaN(id)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid subscription ID.",
      };
    }

    const organizationId = await getOrganizationId(req.headers);
    const role = await getRole(req.headers);

    const isSuperAdmin = role === "super-admin";
    const isOrganizationAdmin = !!organizationId;
    if (!isSuperAdmin && !isOrganizationAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context or super admin access is required.",
      };
    }

    const subscriptionWhere = {
      id,
      deletedAt: null,
    };

    if (isOrganizationAdmin && !isSuperAdmin) {
      subscriptionWhere.organizationId = organizationId;
    }

    const subscription = await prisma.subscription.findFirst({
      where: subscriptionWhere,
      select: {
        id: true,
        licenseId: true,
        organizationId: true,
        organization: {
          select: {
            id: true,
            name: true,
            tenantId: true,
          },
        },
      },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found.",
      };
    }

    const targetOrganizationId = organizationId || subscription.organizationId;

    let { page, limit, size, search } = req.query || {};
    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || parseInt(size, 10) || 10;
    if (page < 1) page = 1;
    if (limit < 1) limit = 10;
    const skip = (page - 1) * limit;

    const userWhere = {
      subscriptionId: id,
      deletedAt: null,
      isClient: false,
    };

    if (targetOrganizationId) {
      userWhere.organizationId = targetOrganizationId;
    }

    if (search) {
      const searchString = search.trim();
      userWhere.OR = [
        { fullName: { contains: searchString, mode: "insensitive" } },
        { email: { contains: searchString, mode: "insensitive" } },
        { userName: { contains: searchString, mode: "insensitive" } },
      ];
    }

    const total = await prisma.user.count({ where: userWhere });

    const users = await prisma.user.findMany({
      where: userWhere,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        userName: true,
        fullName: true,
        organizationId: true,
        subscriptionId: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        emailVerified: true,
        organization: {
          select: {
            tenantId: true,
          },
        },
        licenseHistories: {
          where: {
            subscriptionId: id,
          },
          orderBy: {
            id: "desc",
          },
          take: 1,
          include: {
            createdBy: {
              select: {
                userName: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    const lastPage = Math.ceil(total / limit) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("limit", limit);
      if (search) params.set("search", search);
      return `${req.baseUrl}${req.path}?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      userId: "USER ID",
      email: "EMAIL",
      createdAt: "CREATED AT",
      updatedAt: "UPDATED AT",
      createdBy: "CREATED BY",
    };

    const items = users.map((u) => {
      const lh = u.licenseHistories?.[0] || {};
      const cb = lh.createdBy;
      const createdByName = cb
        ? cb.userName || cb.fullName || "admin"
        : "admin";
      const orgTenantId =
        u.organization?.tenantId || subscription.organization?.tenantId || null;

      const numOrgId = Number(u.organizationId);
      const numTenantId = Number(orgTenantId);

      return {
        id: u.id,
        userId: u.id,
        email: u.email || null,
        licenseId: subscription.licenseId,
        organizationId: !Number.isNaN(numOrgId) ? numOrgId : u.organizationId,
        tenantId: orgTenantId
          ? !Number.isNaN(numTenantId)
            ? numTenantId
            : orgTenantId
          : null,
        createdAt: u.createdAt || null,
        createdBy: createdByName,
        deletedAt: u.deletedAt || null,
        updatedAt: u.updatedAt || null,
        emailVerified: u.emailVerified ?? false,
        otp: null,
        otpExpiry: null,
        subscriptionId: u.subscriptionId,
        username: u.userName || null,
      };
    });

    await createAuditLog(context, {
      organizationId: targetOrganizationId,
      action: AUDIT_ACTIONS.SUBSCRIPTION_VIEW,
      resourceType: "subscription",
      resourceId: String(id),
      metadata: { page, limit, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: limit,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error fetching users for subscription by ID:", error);
    throw error;
  }
};

export const assignLicenseRepo = async (context) => {
  const req = context.req;
  const { subscription_id, user_ids } = req.body;

  try {
    const organizationId = getOrganizationId(req.headers);
    const actorUserId = getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }
    const parsedSubId = Number(subscription_id);

    const subscription = await prisma.subscription.findFirst({
      where: {
        id: parsedSubId,
        organizationId,
        deletedAt: null,
      },
      include: {
        license: true,
      },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found for this organization.",
      };
    }

    if (subscription.status !== "active") {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `Cannot assign licenses. Subscription is ${subscription.status}.`,
      };
    }

    if (!subscription.organizationLicenseId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Subscription has no linked license pool.",
      };
    }

    const orgLicense = await prisma.organizationLicense.findUnique({
      where: {
        id: subscription.organizationLicenseId,
      },
    });

    if (!orgLicense) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization license pool not found.",
      };
    }

    const users = await prisma.user.findMany({
      where: {
        id: { in: user_ids },
        organizationId,
        deletedAt: null,
      },
    });

    if (users.length !== user_ids.length) {
      const foundIds = users.map((u) => u.id);
      const missingIds = user_ids.filter((id) => !foundIds.includes(id));
      throw {
        status: HTTP_NOT_FOUND,
        message: `User(s) not found in your organization: ${missingIds.join(", ")}`,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      let newSeatsNeeded = 0;

      for (const user of users) {
        if (user.subscriptionId === parsedSubId) {
          continue;
        }

        if (user.subscriptionId) {
          const prevSub = await tx.subscription.findUnique({
            where: { id: user.subscriptionId },
          });
          if (prevSub?.organizationLicenseId) {
            await tx.organizationLicense.update({
              where: {
                id: prevSub.organizationLicenseId,
              },
              data: {
                availableLicenses: { increment: 1 },
              },
            });
          }
        }

        newSeatsNeeded += 1;
      }

      if (newSeatsNeeded === 0) {
        return { assignedCount: 0 };
      }

      const currentOrgLicense = await tx.organizationLicense.findUnique({
        where: { id: orgLicense.id },
      });

      if (currentOrgLicense.availableLicenses < newSeatsNeeded) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Not enough available seats in subscription '${subscription.license?.name || ""}'. Requested: ${newSeatsNeeded}, Available: ${currentOrgLicense.availableLicenses}.`,
        };
      }

      await tx.organizationLicense.update({
        where: { id: orgLicense.id },
        data: {
          availableLicenses: { decrement: newSeatsNeeded },
        },
      });

      await tx.user.updateMany({
        where: { id: { in: user_ids } },
        data: { subscriptionId: parsedSubId, status: "active" },
      });

      for (const userId of user_ids) {
        await tx.licenseHistory.create({
          data: {
            userId,
            organizationId,
            licenseId: subscription.licenseId,
            subscriptionId: parsedSubId,
            organizationLicenseId: orgLicense.id,
            createdById: actorUserId,
          },
        });
      }

      return { assignedCount: newSeatsNeeded };
    });

    await createAuditLog(context, {
      organizationId,
      userId: actorUserId,
      action: "assign-license",
      resourceType: "subscription",
      resourceId: String(parsedSubId),
      metadata: {
        subscription_id: parsedSubId,
        user_ids,
        assigned_count: result.assignedCount,
      },
    });

    return {
      message: `Successfully assigned subscription license to ${user_ids.length} user(s).`,
      subscription_id: parsedSubId,
      assigned_user_ids: user_ids,
    };
  } catch (error) {
    console.error("Error assigning license:", error);
    throw error;
  }
};

export const releaseLicenseRepo = async (context) => {
  const req = context.req;
  const organizationId = getOrganizationId(req.headers);
  const actorUserId = getUserId(req.headers);
  const { user_ids } = req.body;

  if (!organizationId) {
    throw {
      status: HTTP_FORBIDDEN,
      message: "Super Admin cannot access organization-specific resources.",
    };
  }

  try {
    const actorUser = await prisma.user.findFirst({
      where: {
        id: actorUserId,
        organizationId,
        deletedAt: null,
      },
      include: {
        roleUsers: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!actorUser) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Current user not found in your organization.",
      };
    }

    const isAdmin = actorUser.roleUsers?.some(
      (ru) => ru.role?.slug === "admin",
    );

    if (isAdmin && user_ids.includes(actorUser.id)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Admin users cannot release their own license.",
      };
    }

    const users = await prisma.user.findMany({
      where: {
        id: { in: user_ids },
        organizationId,
        deletedAt: null,
      },
      include: {
        subscription: true,
      },
    });

    if (users.length !== user_ids.length) {
      const foundIds = users.map((u) => u.id);
      const missingIds = user_ids.filter((id) => !foundIds.includes(id));
      throw {
        status: HTTP_NOT_FOUND,
        message: `User(s) not found in your organization: ${missingIds.join(", ")}`,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      let releasedCount = 0;

      for (const user of users) {
        if (!user.subscriptionId) {
          continue;
        }

        const sub = user.subscription;
        if (sub?.organizationLicenseId) {
          const orgLic = await tx.organizationLicense.findUnique({
            where: { id: sub.organizationLicenseId },
          });

          if (orgLic && orgLic.availableLicenses < orgLic.totalLicenses) {
            await tx.organizationLicense.update({
              where: { id: sub.organizationLicenseId },
              data: {
                availableLicenses: { increment: 1 },
              },
            });
          }
        }

        await tx.user.update({
          where: { id: user.id },
          data: { subscriptionId: null, status: "inactive" },
        });

        releasedCount += 1;
      }

      return { releasedCount };
    });

    await createAuditLog(context, {
      organizationId,
      userId: actorUserId,
      action: "release-license",
      resourceType: "subscription",
      metadata: {
        user_ids,
        released_count: result.releasedCount,
      },
    });

    return;
  } catch (error) {
    console.error("Error releasing license:", error);
    throw error;
  }
};

export const renewOrderRepo = async (context) => {
  const { req } = context;
  const body = req.body;
  const { subscription_id, license_id, period } = body;

  try {
    const organizationId = getOrganizationId(req.headers);
    const userId = getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const parsedSubId = Number(subscription_id);

    // Find the existing subscription
    const subscription = await prisma.subscription.findFirst({
      where: {
        id: parsedSubId,
        organizationId,
        deletedAt: null,
      },
      include: {
        license: true,
      },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found for this organization.",
      };
    }

    // Determine license and period (allow changes during renewal)
    const targetLicenseId = license_id
      ? Number(license_id)
      : subscription.licenseId;
    const targetPeriod = period || subscription.period;

    // If license is changing, validate the new license
    let targetLicense = subscription.license;
    if (targetLicenseId !== subscription.licenseId) {
      targetLicense = await prisma.license.findFirst({
        where: {
          id: targetLicenseId,
          deletedAt: null,
        },
      });
      if (!targetLicense) {
        throw {
          status: HTTP_NOT_FOUND,
          message: `License with ID ${targetLicenseId} not found.`,
        };
      }
    }

    // Calculate price
    const unitPrice =
      targetPeriod === "yearly"
        ? Number(targetLicense.yearlyCost || 0)
        : Number(targetLicense.monthlyCost || 0);

    // Get the current number of licenses for this org
    const orgLicense = await prisma.organizationLicense.findFirst({
      where: {
        organizationId,
        licenseId: subscription.licenseId,
        deletedAt: null,
      },
    });

    const numberOfLicenses = orgLicense?.totalLicenses || 1;
    const subtotal = unitPrice * numberOfLicenses;

    // Apply GST
    const tax = await prisma.tax.findFirst({
      where: {
        type: "GST",
        deletedAt: null,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Calculated renewal amount must be greater than zero.",
      };
    }

    // Create Razorpay order
    const order = await createOrder({
      amount: Math.round(totalAmount * 100),
      currency: "INR",
      receipt: `renewal_${Date.now()}`,
      notes: {
        subscriptionId: parsedSubId,
        organizationId,
        type: "renewal",
        newLicenseId: targetLicenseId,
        newPeriod: targetPeriod,
      },
    });

    // Create payment record
    const payment = await createPayment({
      subscriptionId: parsedSubId,
      organizationId,
      amount: subtotal,
      totalAmount,
      taxRate: gstPercentage,
      taxAmount: gstAmount,
      paymentMethod: "upi",
      transactionId: order.id,
    });

    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.SUBSCRIPTION_RENEW,
      resourceType: "subscription",
      resourceId: String(parsedSubId),
      metadata: {
        order_id: order.id,
        payment_id: payment.id,
        new_license_id: targetLicenseId,
        new_period: targetPeriod,
        total_amount: totalAmount,
      },
    });

    return {
      order,
      amount: totalAmount,
      currency: "INR",
      paymentId: payment.id,
      subscriptionId: parsedSubId,
      organizationId,
      numberOfLicenses,
      newLicenseId: targetLicenseId,
      newPeriod: targetPeriod,
      razorpayKeyId: getPublicKey(),
    };
  } catch (error) {
    console.error("Error creating renewal order:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to create renewal order.",
    };
  }
};

export const renewPaymentRepo = async (context) => {
  const { req } = context;
  const body = req.body;
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    paymentMethod,
  } = body;

  try {
    // Find the payment by Razorpay order ID
    const payment = await findPaymentByTransaction(razorpay_order_id);
    if (!payment) {
      throw { status: HTTP_NOT_FOUND, message: "Payment record not found." };
    }

    if (payment.status === "completed") {
      return { payment, subscription: payment.subscription };
    }

    // Verify Razorpay signature
    const isValid = verifySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      await updatePaymentStatus({
        paymentId: payment.id,
        status: "failed",
        transactionId: razorpay_payment_id,
      });
      await notifyTenantAdminsOfPayment({
        organizationId: payment.organizationId,
        subscriptionId: payment.subscriptionId,
        payment: {
          ...payment,
          transactionId: razorpay_payment_id,
          orderId: razorpay_order_id,
        },
        status: "failed",
        failureReason: "Invalid Razorpay signature.",
      });
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid Razorpay signature.",
      };
    }

    // Mark payment as completed
    const updatedPayment = await updatePaymentStatus({
      paymentId: payment.id,
      status: "completed",
      transactionId: razorpay_payment_id,
    });

    // Add payment history
    await addPaymentHistory({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
    });

    // Reactivate everything in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const existingSub = await tx.subscription.findUnique({
        where: { id: payment.subscriptionId },
        include: { organization: true },
      });

      if (!existingSub) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Subscription not found.",
        };
      }

      // Check if license or period changed (from order notes or body)
      // We read from the Razorpay order notes stored during renewOrderRepo
      const newLicenseId = existingSub.licenseId;
      const newPeriod = existingSub.period;

      const startDate = new Date();
      const endDate = calculateEndDate(startDate, newPeriod);

      // 1. Reactivate subscription with new dates
      const updatedSub = await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: "active",
          startDate,
          endDate,
          reminderSent: false,
          reminderSentAt: null,
          ...(payment.amount !== null && payment.amount !== undefined
            ? { amount: payment.amount }
            : {}),
          ...(payment.taxRate !== null && payment.taxRate !== undefined
            ? { taxRate: payment.taxRate }
            : {}),
          ...(payment.taxAmount !== null && payment.taxAmount !== undefined
            ? { taxAmount: payment.taxAmount }
            : {}),
          ...(payment.totalAmount !== null && payment.totalAmount !== undefined
            ? { totalAmount: payment.totalAmount }
            : {}),
        },
        include: { license: true },
      });

      // 2. Reactivate organization
      await tx.organization.update({
        where: { id: payment.organizationId },
        data: { status: "active", isDraft: false },
      });

      // 3. Reactivate tenant
      if (existingSub.organization?.tenantId) {
        await tx.tenant.update({
          where: { id: existingSub.organization.tenantId },
          data: { status: "active" },
        });
      }

      // 4. Reactivate users in the organization
      await tx.user.updateMany({
        where: {
          organizationId: payment.organizationId,
          status: "inactive",
        },
        data: { status: "active" },
      });

      // 5. Update organization license dates and status
      if (existingSub.organizationLicenseId) {
        await tx.organizationLicense.update({
          where: { id: existingSub.organizationLicenseId },
          data: { status: "active", startDate, endDate },
        });
      }

      // 6. Create RenewHistory record
      await tx.renewHistory.create({
        data: {
          subscriptionId: payment.subscriptionId,
          paymentId: updatedPayment.id,
        },
      });

      // 7. Generate Invoice and Link to Payment
      const createdInvoice = await createInvoiceForPayment(tx, {
        payment: updatedPayment,
        subscription: updatedSub,
        organization: existingSub.organization,
        startDate,
        endDate,
      });

      return { subscription: updatedSub, createdInvoice };
    });

    const finalPayment =
      (await prisma.payment.findUnique({
        where: { id: updatedPayment.id },
        include: { invoice: true },
      })) || updatedPayment;

    // Audit log
    if (context.req) {
      await createAuditLog(context, {
        organizationId: payment.organizationId,
        action: "subscription-renew",
        resourceType: "subscription",
        resourceId: String(payment.subscriptionId),
        metadata: {
          subscription_id: payment.subscriptionId,
          payment_id: finalPayment.id,
          invoice_number:
            result.createdInvoice?.invoiceNumber || finalPayment.invoiceNumber,
        },
      });
    }

    await notifyTenantAdminsOfPayment({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      payment: finalPayment,
      status: "completed",
      invoiceNumber:
        result.createdInvoice?.invoiceNumber || finalPayment.invoiceNumber,
    });

    return {
      payment: finalPayment,
      invoice: result.createdInvoice,
      subscription: result.subscription,
    };
  } catch (error) {
    console.error("Error processing renewal payment:", error.message);
    throw error;
  }
};

export const adminMakePaymentRepo = async (context) => {
  const body = context.req ? context.req.body : context;
  const {
    razorpay_order_id,
    paymentId,
    isManual = false,
    razorpay_payment_id,
    razorpay_signature,
    paymentMethod,
    referenceNumber,
    notes,
  } = body;

  try {
    let payment = null;
    if (razorpay_order_id) {
      payment = await findPaymentByTransaction(razorpay_order_id);
    } else if (paymentId) {
      const parsedId =
        typeof paymentId === "number" ? paymentId : parseInt(paymentId, 10);
      payment = await prisma.payment.findUnique({
        where: { id: parsedId },
        include: { subscription: true },
      });
    }

    if (!payment) {
      throw { status: HTTP_NOT_FOUND, message: "Payment record not found." };
    }

    if (payment.status === "completed") {
      return {
        payment,
        subscription: payment.subscription,
        message: "Payment already completed.",
      };
    }

    let updatedPayment;

    if (isManual) {
      if (!referenceNumber) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Reference number is required for manual payment.",
        };
      }
      updatedPayment = await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "completed",
          paymentMethod: paymentMethod || "cash",
          transactionId: referenceNumber,
          paymentDate: new Date(),
        },
      });
    } else {
      const isValid = verifySignature({
        orderId: razorpay_order_id || payment.transactionId,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!isValid) {
        await updatePaymentStatus({
          paymentId: payment.id,
          status: "failed",
          transactionId: razorpay_payment_id,
        });
        await notifyTenantAdminsOfPayment({
          organizationId: payment.organizationId,
          subscriptionId: payment.subscriptionId,
          payment: {
            ...payment,
            transactionId: razorpay_payment_id,
            orderId: razorpay_order_id || payment.transactionId,
          },
          status: "failed",
          failureReason: "Invalid Razorpay signature.",
        });
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid Razorpay signature.",
        };
      }

      updatedPayment = await updatePaymentStatus({
        paymentId: payment.id,
        status: "completed",
        transactionId: razorpay_payment_id,
      });
    }

    await addPaymentHistory({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
    });

    const activationResult = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.update({
        where: { id: payment.organizationId },
        data: { status: "active", isDraft: false },
      });

      const tenant = await tx.tenant.update({
        where: { id: organization.tenantId },
        data: { status: "active" },
      });

      await tx.user.updateMany({
        where: { organizationId: payment.organizationId, status: "inactive" },
        data: { status: "active" },
      });

      const subToActivate = await tx.subscription.findUnique({
        where: { id: payment.subscriptionId },
      });

      const startDate = new Date();
      const endDate = subToActivate
        ? calculateEndDate(startDate, subToActivate.period)
        : calculateEndDate(startDate, "monthly");

      const activatedSub = await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: "active",
          startDate,
          endDate,
          reminderSent: false,
          reminderSentAt: null,
          ...(payment.amount !== null && payment.amount !== undefined
            ? { amount: payment.amount }
            : {}),
          ...(payment.taxRate !== null && payment.taxRate !== undefined
            ? { taxRate: payment.taxRate }
            : {}),
          ...(payment.taxAmount !== null && payment.taxAmount !== undefined
            ? { taxAmount: payment.taxAmount }
            : {}),
          ...(payment.totalAmount !== null && payment.totalAmount !== undefined
            ? { totalAmount: payment.totalAmount }
            : {}),
        },
        include: { license: true },
      });

      if (activatedSub.organizationLicenseId) {
        await tx.organizationLicense.update({
          where: { id: activatedSub.organizationLicenseId },
          data: { status: "active", startDate, endDate },
        });
      }

      const subscription = activatedSub;

      const adminUser = await tx.user.findFirst({
        where: { organizationId: payment.organizationId, deletedAt: null },
      });

      if (adminUser) {
        const allSubs = await tx.subscription.findMany({
          where: { organizationId: payment.organizationId, status: "active" },
          include: { license: true },
        });

        const adminRole = await tx.role.findFirst({
          where: { slug: "admin", organizationId: payment.organizationId },
        });

        if (adminRole && allSubs.length > 0) {
          const licenseIds = allSubs.map((s) => s.licenseId);
          const planPermissions = await tx.planPermission.findMany({
            where: { licenseId: { in: licenseIds } },
          });
          const adminPermissionIds = [
            ...new Set(planPermissions.map((pp) => pp.permissionId)),
          ];

          if (adminPermissionIds.length > 0) {
            await tx.rolePermission.createMany({
              data: adminPermissionIds.map((permissionId) => ({
                roleId: adminRole.id,
                permissionId,
              })),
              skipDuplicates: true,
            });
          }
        }

        // Auto-assign admin to exact newly purchased subscription
        if (
          adminUser.subscriptionId &&
          adminUser.subscriptionId !== subscription.id
        ) {
          const oldSub = await tx.subscription.findUnique({
            where: { id: adminUser.subscriptionId },
          });
          if (oldSub?.organizationLicenseId) {
            const oldOrgLic = await tx.organizationLicense.findUnique({
              where: { id: oldSub.organizationLicenseId },
            });
            if (
              oldOrgLic &&
              oldOrgLic.availableLicenses < oldOrgLic.totalLicenses
            ) {
              await tx.organizationLicense.update({
                where: { id: oldSub.organizationLicenseId },
                data: { availableLicenses: { increment: 1 } },
              });
            }
          }
        }

        if (subscription.organizationLicenseId) {
          const targetLic = await tx.organizationLicense.findUnique({
            where: { id: subscription.organizationLicenseId },
          });
          if (targetLic && targetLic.availableLicenses >= 1) {
            await tx.organizationLicense.update({
              where: { id: subscription.organizationLicenseId },
              data: { availableLicenses: { decrement: 1 } },
            });
          }
        }

        await tx.user.update({
          where: { id: adminUser.id },
          data: { subscriptionId: subscription.id, status: "active" },
        });
      }

      // Generate Invoice and Link to Payment
      const createdInvoice = await createInvoiceForPayment(tx, {
        payment: updatedPayment,
        subscription: subToActivate,
        organization,
        startDate,
        endDate,
      });

      return { organization, tenant, adminUser, createdInvoice };
    });

    const finalPayment =
      (await prisma.payment.findUnique({
        where: { id: updatedPayment.id },
        include: { invoice: true },
      })) || updatedPayment;

    if (activationResult.adminUser?.email) {
      await sendActivationMail({
        to: activationResult.adminUser.email,
        name:
          activationResult.adminUser.fullName ||
          activationResult.adminUser.firstName ||
          "Admin",
        tenantName: activationResult.tenant.name,
      });
    }

    if (context.req) {
      await createAuditLog(context, {
        organizationId: payment.organizationId,
        action: "admin-onboarding-payment-complete",
        resourceType: "payment",
        resourceId: String(finalPayment.id),
        metadata: {
          isManual,
          paymentMethod: finalPayment.paymentMethod,
          transactionId: finalPayment.transactionId,
          invoice_number:
            activationResult.createdInvoice?.invoiceNumber ||
            finalPayment.invoiceNumber,
          notes: notes || null,
        },
      });
    }

    const updatedSub = await prisma.subscription.findUnique({
      where: { id: payment.subscriptionId },
    });

    await notifyTenantAdminsOfPayment({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      payment: finalPayment,
      status: "completed",
      invoiceNumber:
        activationResult.createdInvoice?.invoiceNumber ||
        finalPayment.invoiceNumber,
      fallbackUser: activationResult.adminUser,
    });

    return {
      payment: finalPayment,
      invoice: activationResult.createdInvoice,
      subscription: updatedSub,
      tenant: activationResult.tenant,
      organization: activationResult.organization,
    };
  } catch (error) {
    console.error("Error in adminMakePaymentRepo:", error);
    throw error;
  }
};

export const adminRenewOrderRepo = async (context) => {
  const { req } = context;
  let { organizationId, tenantId, license_id, period } = req.body;

  try {
    if (!organizationId && tenantId) {
      const org = await prisma.organization.findFirst({
        where: { tenantId, deletedAt: null },
      });
      if (!org) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Organization not found for the given tenant.",
        };
      }
      organizationId = org.id;
    }

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization ID or Tenant ID is required.",
      };
    }

    const subscription = await prisma.subscription.findFirst({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found for this organization.",
      };
    }

    const targetLicenseId = license_id
      ? Number(license_id)
      : subscription.licenseId;
    const targetPeriod = period || subscription.period;

    const targetLicense = await prisma.license.findUnique({
      where: { id: targetLicenseId },
    });

    if (!targetLicense) {
      throw { status: HTTP_NOT_FOUND, message: "Target license not found." };
    }

    const unitPrice =
      targetPeriod === "yearly"
        ? Number(targetLicense.yearlyCost || 0)
        : Number(targetLicense.monthlyCost || 0);

    const orgLicense = await prisma.organizationLicense.findFirst({
      where: {
        organizationId,
        licenseId: subscription.licenseId,
        deletedAt: null,
      },
    });

    const numberOfLicenses = orgLicense?.totalLicenses || 1;
    const subtotal = unitPrice * numberOfLicenses;

    const tax = await prisma.tax.findFirst({
      where: { type: "GST", deletedAt: null },
      orderBy: { createdAt: "desc" },
    });

    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Calculated renewal amount must be greater than zero.",
      };
    }

    const order = await createOrder({
      amount: Math.round(totalAmount * 100),
      currency: "INR",
      receipt: `admin_renewal_${Date.now()}`,
      notes: {
        subscriptionId: subscription.id,
        organizationId,
        type: "admin_renewal",
        newLicenseId: targetLicenseId,
        newPeriod: targetPeriod,
      },
    });

    const payment = await createPayment({
      subscriptionId: subscription.id,
      organizationId,
      amount: subtotal,
      totalAmount,
      taxRate: gstPercentage,
      taxAmount: gstAmount,
      paymentMethod: "upi",
      transactionId: order.id,
    });

    if (req) {
      await createAuditLog(context, {
        organizationId,
        action: "admin-subscription-renew-order",
        resourceType: "subscription",
        resourceId: String(subscription.id),
        metadata: {
          order_id: order.id,
          total_amount: totalAmount,
        },
      });
    }

    return {
      order,
      amount: totalAmount,
      currency: "INR",
      paymentId: payment.id,
      subscriptionId: subscription.id,
      organizationId,
      numberOfLicenses,
      newLicenseId: targetLicenseId,
      newPeriod: targetPeriod,
      razorpayKeyId: getPublicKey(),
    };
  } catch (error) {
    console.error("Error in adminRenewOrderRepo:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to create renewal order by admin.",
    };
  }
};

export const adminRenewPaymentRepo = async (context) => {
  const { req } = context;
  const body = req.body;
  const {
    razorpay_order_id,
    paymentId,
    isManual = false,
    razorpay_payment_id,
    razorpay_signature,
    paymentMethod,
    referenceNumber,
    notes,
  } = body;

  try {
    let payment = null;
    if (razorpay_order_id) {
      payment = await findPaymentByTransaction(razorpay_order_id);
    } else if (paymentId) {
      const parsedId =
        typeof paymentId === "number" ? paymentId : parseInt(paymentId, 10);
      payment = await prisma.payment.findUnique({
        where: { id: parsedId },
        include: { subscription: true },
      });
    }

    if (!payment) {
      throw { status: HTTP_NOT_FOUND, message: "Payment record not found." };
    }

    if (payment.status === "completed") {
      return {
        payment,
        subscription: payment.subscription,
        message: "Payment already completed.",
      };
    }

    let updatedPayment;

    if (isManual) {
      if (!referenceNumber) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Reference number is required for manual payment.",
        };
      }
      updatedPayment = await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "completed",
          paymentMethod: paymentMethod || "cash",
          transactionId: referenceNumber,
          paymentDate: new Date(),
        },
      });
    } else {
      const isValid = verifySignature({
        orderId: razorpay_order_id || payment.transactionId,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!isValid) {
        await updatePaymentStatus({
          paymentId: payment.id,
          status: "failed",
          transactionId: razorpay_payment_id,
        });
        await notifyTenantAdminsOfPayment({
          organizationId: payment.organizationId,
          subscriptionId: payment.subscriptionId,
          payment: {
            ...payment,
            transactionId: razorpay_payment_id,
            orderId: razorpay_order_id || payment.transactionId,
          },
          status: "failed",
          failureReason: "Invalid Razorpay signature.",
        });
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid Razorpay signature.",
        };
      }

      updatedPayment = await updatePaymentStatus({
        paymentId: payment.id,
        status: "completed",
        transactionId: razorpay_payment_id,
      });
    }

    await addPaymentHistory({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
    });

    const result = await prisma.$transaction(async (tx) => {
      const existingSub = await tx.subscription.findUnique({
        where: { id: payment.subscriptionId },
        include: { organization: true },
      });

      if (!existingSub) {
        throw { status: HTTP_NOT_FOUND, message: "Subscription not found." };
      }

      const newLicenseId = existingSub.licenseId;
      const newPeriod = existingSub.period;

      const startDate = new Date();
      const endDate = calculateEndDate(startDate, newPeriod);

      const updatedSub = await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: "active",
          startDate,
          endDate,
          reminderSent: false,
          reminderSentAt: null,
          ...(payment.amount !== null && payment.amount !== undefined
            ? { amount: payment.amount }
            : {}),
          ...(payment.taxRate !== null && payment.taxRate !== undefined
            ? { taxRate: payment.taxRate }
            : {}),
          ...(payment.taxAmount !== null && payment.taxAmount !== undefined
            ? { taxAmount: payment.taxAmount }
            : {}),
          ...(payment.totalAmount !== null && payment.totalAmount !== undefined
            ? { totalAmount: payment.totalAmount }
            : {}),
        },
        include: { license: true },
      });

      await tx.organization.update({
        where: { id: payment.organizationId },
        data: { status: "active", isDraft: false },
      });

      if (existingSub.organization?.tenantId) {
        await tx.tenant.update({
          where: { id: existingSub.organization.tenantId },
          data: { status: "active" },
        });
      }

      await tx.user.updateMany({
        where: { organizationId: payment.organizationId, status: "inactive" },
        data: { status: "active" },
      });

      if (existingSub.organizationLicenseId) {
        await tx.organizationLicense.update({
          where: { id: existingSub.organizationLicenseId },
          data: { status: "active", startDate, endDate },
        });
      }

      await tx.renewHistory.create({
        data: {
          subscriptionId: payment.subscriptionId,
          paymentId: updatedPayment.id,
        },
      });

      const adminUser = await tx.user.findFirst({
        where: { organizationId: payment.organizationId },
      });

      const tenant = existingSub.organization?.tenantId
        ? await tx.tenant.findUnique({
          where: { id: existingSub.organization.tenantId },
        })
        : null;

      // Generate Invoice and Link to Payment
      const createdInvoice = await createInvoiceForPayment(tx, {
        payment: updatedPayment,
        subscription: updatedSub,
        organization: existingSub.organization,
        startDate,
        endDate,
      });

      return { subscription: updatedSub, adminUser, tenant, createdInvoice };
    });

    const finalPayment =
      (await prisma.payment.findUnique({
        where: { id: updatedPayment.id },
        include: { invoice: true },
      })) || updatedPayment;

    if (result.adminUser?.email && result.tenant) {
      await sendActivationMail({
        to: result.adminUser.email,
        name:
          result.adminUser.fullName || result.adminUser.firstName || "Admin",
        tenantName: result.tenant.name,
      });
    }

    if (context.req) {
      await createAuditLog(context, {
        organizationId: payment.organizationId,
        action: "admin-subscription-renew-payment-complete",
        resourceType: "subscription",
        resourceId: String(payment.subscriptionId),
        metadata: {
          isManual,
          subscription_id: payment.subscriptionId,
          payment_id: finalPayment.id,
          invoice_number:
            result.createdInvoice?.invoiceNumber || finalPayment.invoiceNumber,
          notes: notes || null,
        },
      });
    }

    await notifyTenantAdminsOfPayment({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      payment: finalPayment,
      status: "completed",
      invoiceNumber:
        result.createdInvoice?.invoiceNumber || finalPayment.invoiceNumber,
      fallbackUser: result.adminUser,
    });

    return {
      payment: finalPayment,
      invoice: result.createdInvoice,
      subscription: result.subscription,
    };
  } catch (error) {
    console.error("Error processing admin renewal payment:", error.message);
    throw error;
  }
};

// ── New Multi-Subscription Repository Functions ─────────────────────────────

/**
 * Add Organization License — creates inactive subscription + org license.
 * Cross-verifies tenant_id from payload against JWT org to prevent
 * a tenant from creating subscriptions for another organization.
 */
export const addOrganizationLicenseRepo = async (context) => {
  const { req } = context;
  const { organization_id, tenant_id, plan } = req.body;

  try {
    const headerOrgId = getOrganizationId(req.headers);
    const userId = getUserId(req.headers);

    const providedId = organization_id || tenant_id || headerOrgId;
    if (!providedId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization ID is required.",
      };
    }

    // Cross-verify & resolve target organization
    const targetOrg = await prisma.organization.findFirst({
      where: {
        OR: [{ id: providedId }, { tenantId: providedId }],
        deletedAt: null,
      },
      select: { id: true, tenantId: true },
    });

    if (!targetOrg) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found for the given ID.",
      };
    }

    if (headerOrgId && targetOrg.id !== headerOrgId) {
      throw {
        status: HTTP_FORBIDDEN,
        message:
          "You are not authorized to create subscriptions for this organization.",
      };
    }

    const organizationId = targetOrg.id;

    // Process each plan item (typically one)
    const planItem = plan[0];
    const { license_id, number_of_licenses, period } = planItem;
    const confirmedLicenseId = Number(license_id);

    // Validate license exists
    const targetLicense = await prisma.license.findFirst({
      where: { id: confirmedLicenseId, deletedAt: null },
    });

    if (!targetLicense) {
      throw {
        status: HTTP_NOT_FOUND,
        message: `License with ID ${confirmedLicenseId} not found.`,
      };
    }

    // Calculate plan pricing & taxes
    const unitPrice =
      period === "yearly"
        ? Number(targetLicense.yearlyCost || 0)
        : Number(targetLicense.monthlyCost || 0);
    const subtotal = unitPrice * Number(number_of_licenses || 1);

    const tax = await prisma.tax.findFirst({
      where: { type: "GST", deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    // Create subscription + org license in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const organizationLicense = await tx.organizationLicense.create({
        data: {
          organizationId,
          licenseId: confirmedLicenseId,
          totalLicenses: Number(number_of_licenses),
          availableLicenses: Number(number_of_licenses),
          startDate: new Date(),
          status: "inactive",
          createdById: userId || undefined,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          status: "inactive",
          period: period || "monthly",
          startDate: new Date(),
          organizationId,
          licenseId: confirmedLicenseId,
          organizationLicenseId: organizationLicense.id,
          createdById: userId || undefined,
          amount: subtotal,
          taxRate: gstPercentage,
          taxAmount: gstAmount,
          totalAmount: totalAmount,
        },
      });

      // Determine user ID for LicenseHistory
      let historyUserId = userId;
      if (!historyUserId) {
        const orgUser = await tx.user.findFirst({
          where: { organizationId, deletedAt: null },
          select: { id: true },
        });
        historyUserId = orgUser?.id;
      }
      if (!historyUserId) {
        const anyUser = await tx.user.findFirst({
          where: { deletedAt: null },
          select: { id: true },
        });
        historyUserId = anyUser?.id;
      }

      // Create license history linking subscription and organization license
      if (historyUserId) {
        await tx.licenseHistory.create({
          data: {
            userId: historyUserId,
            organizationId,
            licenseId: confirmedLicenseId,
            subscriptionId: subscription.id,
            organizationLicenseId: organizationLicense.id,
          },
        });
      }

      return { subscription, organizationLicense };
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.ORGANIZATION_LICENSE_ADD,
      resourceType: "subscription",
      resourceId: String(result.subscription.id),
      metadata: {
        license_id: confirmedLicenseId,
        number_of_licenses,
        period,
        organization_id: organizationId,
        organization_license_id: result.organizationLicense.id,
      },
    });

    return {
      subscriptionId: result.subscription.id,
      organizationLicenseId: result.organizationLicense.id,
      licenseId: confirmedLicenseId,
      totalLicenses: Number(number_of_licenses),
      availableLicenses: Number(number_of_licenses),
      period: period || "monthly",
      status: "inactive",
    };
  } catch (error) {
    console.error("Error adding organization license:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to add organization license.",
    };
  }
};

/**
 * Payment Order — creates a Razorpay order for an inactive subscription.
 */
export const paymentOrderRepo = async (context) => {
  const { req } = context;
  const { subscriptions } = req.body;

  try {
    let organizationId = getOrganizationId(req.headers);
    const userId = getUserId(req.headers);

    // Take the first subscription from the array
    const { subscription_id, no_of_license } = subscriptions[0];
    const parsedSubId = Number(subscription_id);
    const confirmedNoOfLicenses = Number(no_of_license);

    if (!organizationId) {
      const existingSub = await prisma.subscription.findUnique({
        where: { id: parsedSubId },
        select: { organizationId: true },
      });
      organizationId = existingSub?.organizationId;
    }

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Find the subscription — must belong to this org and be inactive
    const subscription = await prisma.subscription.findFirst({
      where: {
        id: parsedSubId,
        organizationId,
        deletedAt: null,
      },
      include: { license: true },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found for this organization.",
      };
    }

    if (subscription.status !== "inactive") {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `Subscription is already '${subscription.status}'. Only inactive subscriptions can be ordered.`,
      };
    }

    // Calculate pricing
    const unitPrice =
      subscription.period === "yearly"
        ? Number(subscription.license.yearlyCost || 0)
        : Number(subscription.license.monthlyCost || 0);

    const subtotal = unitPrice * confirmedNoOfLicenses;

    // Fetch GST
    const tax = await prisma.tax.findFirst({
      where: { type: "GST", deletedAt: null },
      orderBy: { createdAt: "desc" },
    });

    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Calculated total amount must be greater than zero.",
      };
    }

    // Update Subscription amounts for the target subscription
    await prisma.subscription.update({
      where: { id: parsedSubId },
      data: {
        amount: subtotal,
        taxAmount: gstAmount,
        totalAmount: totalAmount,
      },
    });

    // Update specific inactive OrganizationLicense linked directly or via LicenseHistory
    const licenseHistory = await prisma.licenseHistory.findFirst({
      where: { subscriptionId: parsedSubId },
      select: { organizationLicenseId: true },
      orderBy: { id: "desc" },
    });

    let targetOrgLicenseId =
      subscription.organizationLicenseId ||
      licenseHistory?.organizationLicenseId;

    if (!targetOrgLicenseId) {
      const fallbackOrgLicense = await prisma.organizationLicense.findFirst({
        where: {
          organizationId,
          licenseId: subscription.licenseId,
          status: "inactive",
          deletedAt: null,
        },
        orderBy: { createdAt: "desc" },
      });
      targetOrgLicenseId = fallbackOrgLicense?.id;

      if (targetOrgLicenseId) {
        let historyUserId = userId;
        if (!historyUserId) {
          const orgUser = await prisma.user.findFirst({
            where: { organizationId, deletedAt: null },
            select: { id: true },
          });
          historyUserId =
            orgUser?.id ||
            (await prisma.user.findFirst({ select: { id: true } }))?.id;
        }
        if (historyUserId) {
          await prisma.licenseHistory.create({
            data: {
              userId: historyUserId,
              organizationId,
              licenseId: subscription.licenseId,
              subscriptionId: parsedSubId,
              organizationLicenseId: targetOrgLicenseId,
            },
          });
        }
      }
    }

    if (targetOrgLicenseId) {
      await prisma.organizationLicense.update({
        where: { id: targetOrgLicenseId },
        data: {
          totalLicenses: confirmedNoOfLicenses,
          availableLicenses: confirmedNoOfLicenses,
        },
      });
    }

    // Get tenant ID for notes
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { tenantId: true },
    });

    // Create Razorpay order
    const order = await createOrder({
      amount: Math.round(totalAmount * 100),
      currency: "INR",
      receipt: `receipt_${crypto.randomBytes(10).toString("hex")}`,
      notes: {
        subscriptionIds: String(parsedSubId),
        tenantId: org?.tenantId || organizationId,
      },
    });

    // Create payment record
    const payment = await createPayment({
      subscriptionId: parsedSubId,
      organizationId,
      amount: subtotal,
      totalAmount,
      taxRate: gstPercentage,
      taxAmount: gstAmount,
      paymentMethod: "upi",
      transactionId: order.id,
    });

    // Record internal transaction log (pending)
    await recordTransactionRepo({
      organizationId,
      subscriptionId: parsedSubId,
      amount: subtotal,
      taxAmount: gstAmount,
      totalAmount,
      paymentMethod: "upi",
      status: "pending",
      orderId: order.id,
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: "create-payment-order",
      resourceType: "payment",
      resourceId: String(payment.id),
      metadata: {
        subscription_id: parsedSubId,
        order_id: order.id,
        total_amount: totalAmount,
        no_of_license: confirmedNoOfLicenses,
      },
    });

    return {
      ...order,
      amount: order.amount ? order.amount / 100 : totalAmount,
      amount_due: order.amount_due ? order.amount_due / 100 : totalAmount,
      amount_paid: order.amount_paid ? order.amount_paid / 100 : 0,
      key_id: getPublicKey(),
    };
  } catch (error) {
    console.error("Error creating payment order:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to create payment order.",
    };
  }
};

/**
 * Verify Payment — verifies Razorpay signature and activates subscription.
 */
export const verifyPaymentRepo = async (context) => {
  const { req } = context;
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    req.body;

  try {
    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Find the payment by Razorpay order ID
    const payment = await findPaymentByTransaction(razorpay_order_id);
    if (!payment) {
      throw { status: HTTP_NOT_FOUND, message: "Payment record not found." };
    }

    // Idempotency & Self-healing check
    if (payment.status === "completed") {
      const existingInvoice = payment.invoice ||
        (payment.invoiceId
          ? await prisma.invoice.findUnique({
            where: { id: payment.invoiceId },
            include: { items: true },
          })
          : await prisma.invoice.findFirst({
            where: { paymentId: payment.id },
            include: { items: true },
          }));

      const sub = payment.subscriptionId
        ? await prisma.subscription.findUnique({
          where: { id: payment.subscriptionId },
        })
        : null;

      // If invoice already exists AND subscription is active, payment verification is already complete
      if (existingInvoice && sub?.status === "active") {
        return {
          payment: {
            ...payment,
            invoice: existingInvoice,
            invoiceNumber: existingInvoice.invoiceNumber,
          },
          invoice: existingInvoice,
          subscription: sub,
        };
      }
      // Otherwise (payment was marked completed previously, but invoice creation or subscription activation failed),
      // fall through below to self-heal inside the atomic transaction!
    }

    // Verify Razorpay signature if payment is not yet completed
    if (payment.status !== "completed") {
      const isValid = verifySignature({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!isValid) {
        await updatePaymentStatus({
          paymentId: payment.id,
          status: "failed",
          transactionId: razorpay_payment_id,
        });
        await recordTransactionRepo({
          organizationId: payment.organizationId,
          subscriptionId: payment.subscriptionId,
          amount: payment.amount,
          taxAmount: payment.taxAmount,
          totalAmount: payment.totalAmount,
          paymentMethod: payment.paymentMethod,
          status: "failed",
          transactionId: razorpay_payment_id,
          orderId: razorpay_order_id,
          failureReason: "Invalid Razorpay signature.",
        });
        await notifyTenantAdminsOfPayment({
          organizationId: payment.organizationId,
          subscriptionId: payment.subscriptionId,
          payment: {
            ...payment,
            transactionId: razorpay_payment_id,
            orderId: razorpay_order_id,
          },
          status: "failed",
          failureReason: "Invalid Razorpay signature.",
        });
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid Razorpay signature.",
        };
      }
    }

    // Fully atomic payment completion, subscription activation, role sync, and invoice creation
    const verifyResult = await prisma.$transaction(async (tx) => {
      // 1. Mark payment as completed
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "completed",
          transactionId: razorpay_payment_id || payment.transactionId,
        },
      });

      // 2. Record successful transaction log inside transaction
      await recordTransactionRepo({
        db: tx,
        organizationId: payment.organizationId,
        subscriptionId: payment.subscriptionId,
        paymentId: payment.id,
        amount: payment.amount,
        taxAmount: payment.taxAmount,
        totalAmount: payment.totalAmount,
        paymentMethod: payment.paymentMethod,
        status: "completed",
        transactionId: razorpay_payment_id || payment.transactionId,
        orderId: razorpay_order_id,
      });

      // 3. Add payment history inside transaction
      await addPaymentHistory({
        db: tx,
        organizationId: payment.organizationId,
        subscriptionId: payment.subscriptionId,
      });

      // 4. Activate subscription
      const sub = await tx.subscription.findUnique({
        where: { id: payment.subscriptionId },
      });

      if (!sub) {
        throw { status: HTTP_NOT_FOUND, message: "Subscription not found." };
      }

      const startDate = sub.startDate || new Date();
      const endDate = calculateEndDate(startDate, sub.period);

      await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: "active",
          startDate,
          endDate,
          reminderSent: false,
          reminderSentAt: null,
          ...(payment.amount !== null && payment.amount !== undefined
            ? { amount: payment.amount }
            : {}),
          ...(payment.taxRate !== null && payment.taxRate !== undefined
            ? { taxRate: payment.taxRate }
            : {}),
          ...(payment.taxAmount !== null && payment.taxAmount !== undefined
            ? { taxAmount: payment.taxAmount }
            : {}),
          ...(payment.totalAmount !== null && payment.totalAmount !== undefined
            ? { totalAmount: payment.totalAmount }
            : {}),
        },
      });

      // 5. Activate target organization license pool
      const licenseHistory = await tx.licenseHistory.findFirst({
        where: { subscriptionId: payment.subscriptionId },
        select: { organizationLicenseId: true },
        orderBy: { id: "desc" },
      });

      const targetOrgLicenseId =
        sub.organizationLicenseId || licenseHistory?.organizationLicenseId;

      if (targetOrgLicenseId) {
        await tx.organizationLicense.update({
          where: { id: targetOrgLicenseId },
          data: { status: "active", startDate, endDate },
        });
      }

      // 6. Auto-assign Admin seat
      const adminUser = await tx.user.findFirst({
        where: { organizationId: payment.organizationId, deletedAt: null },
      });

      if (adminUser) {
        if (adminUser.subscriptionId && adminUser.subscriptionId !== sub.id) {
          const oldSub = await tx.subscription.findUnique({
            where: { id: adminUser.subscriptionId },
          });
          if (oldSub?.organizationLicenseId) {
            const oldOrgLic = await tx.organizationLicense.findUnique({
              where: { id: oldSub.organizationLicenseId },
            });
            if (
              oldOrgLic &&
              oldOrgLic.availableLicenses < oldOrgLic.totalLicenses
            ) {
              await tx.organizationLicense.update({
                where: { id: oldSub.organizationLicenseId },
                data: { availableLicenses: { increment: 1 } },
              });
            }
          }
        }

        if (targetOrgLicenseId) {
          const targetLic = await tx.organizationLicense.findUnique({
            where: { id: targetOrgLicenseId },
          });
          if (targetLic && targetLic.availableLicenses >= 1) {
            await tx.organizationLicense.update({
              where: { id: targetOrgLicenseId },
              data: { availableLicenses: { decrement: 1 } },
            });
          }
        }

        await tx.user.update({
          where: { id: adminUser.id },
          data: { subscriptionId: sub.id, status: "active" },
        });
      }

      // 7. Sync role permissions for the new plan
      const adminRole = await tx.role.findFirst({
        where: {
          slug: "admin",
          organizationId: payment.organizationId,
          deletedAt: null,
        },
      });

      if (adminRole) {
        const planPermissions = await tx.planPermission.findMany({
          where: { licenseId: sub.licenseId },
        });

        if (planPermissions.length > 0) {
          const permissionIds = [
            ...new Set(planPermissions.map((pp) => pp.permissionId)),
          ];

          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({
              roleId: adminRole.id,
              permissionId,
            })),
            skipDuplicates: true,
          });
        }
      }

      // 8. Generate Invoice and Link to Payment
      const createdInvoice = await createInvoiceForPayment(tx, {
        payment: updatedPayment,
        subscription: sub,
        startDate,
        endDate,
      });

      return { createdInvoice, subscription: sub, updatedPayment };
    });

    const finalPayment =
      (await prisma.payment.findUnique({
        where: { id: payment.id },
        include: { invoice: true },
      })) || verifyResult.updatedPayment;

    // Audit log
    await createAuditLog(context, {
      organizationId: payment.organizationId,
      action: "payment-verify-activate",
      resourceType: "payment",
      resourceId: String(finalPayment.id),
      metadata: {
        subscription_id: payment.subscriptionId,
        razorpay_order_id,
        razorpay_payment_id,
        invoice_number:
          verifyResult.createdInvoice?.invoiceNumber ||
          finalPayment.invoiceNumber,
      },
    });

    await notifyTenantAdminsOfPayment({
      organizationId: payment.organizationId,
      subscriptionId: payment.subscriptionId,
      payment: finalPayment,
      status: "completed",
      invoiceNumber:
        verifyResult.createdInvoice?.invoiceNumber ||
        finalPayment.invoiceNumber,
    });

    return {
      payment: finalPayment,
      invoice: verifyResult.createdInvoice,
      subscription: verifyResult.subscription,
    };
  } catch (error) {
    console.error("Error verifying payment:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to verify payment.",
    };
  }
};

/**
 * Get all non-client users without an assigned license in the organization.
 */
export const getUnassignedUsersRepo = async (context) => {
  const { req } = context;

  try {
    let { page, limit, size, search } = req.query || {};

    page = parseInt(page) || 1;
    limit = parseInt(limit) || parseInt(size) || 10;

    if (page < 1) page = 1;
    if (limit < 1) limit = 10;

    const skip = (page - 1) * limit;
    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const where = {
      organizationId,
      isClient: false,
      subscriptionId: null,
      status: {
        not: "banned",
      },
      deletedAt: null,
    };

    if (search) {
      const searchString = search.trim();
      where.OR = [
        { fullName: { contains: searchString, mode: "insensitive" } },
        { email: { contains: searchString, mode: "insensitive" } },
        { userName: { contains: searchString, mode: "insensitive" } },
      ];
    }

    const total = await prisma.user.count({ where });

    const users = await prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        email: true,
        userName: true,
        phone: true,
        status: true,
        createdAt: true,
      },
    });

    const lastPage = Math.ceil(total / limit) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("limit", limit);
      if (search) params.set("search", search);
      return `${req.baseUrl}${req.path}?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      full_name: "FULL NAME",
      email: "EMAIL",
      user_name: "USERNAME",
      phone: "PHONE",
      status: "STATUS",
      created_at: "CREATED AT",
    };

    const items = users.map((u) => ({
      id: u.id,
      full_name:
        u.fullName || `${u.firstName || ""} ${u.lastName || ""}`.trim(),
      email: u.email,
      user_name: u.userName,
      phone: u.phone,
      status: u.status,
      created_at: u.createdAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.USER_VIEW,
      resourceType: "user",
      metadata: { unassigned_users: true, page, limit, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: limit,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error fetching unassigned users:", error);
    throw error;
  }
};

export const getSubscriptionById = async (context) => {
  const { req } = context;

  try {
    const id = Number(req.params.id);
    const organizationId = await getOrganizationId(req.headers);

    if (!id) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid subscription ID.",
      };
    }

    const where = {
      id,
      deletedAt: null,
    };

    if (organizationId) {
      where.organizationId = organizationId;
    }

    const subscription = await prisma.subscription.findFirst({
      where,
      include: {
        license: {
          select: {
            id: true,
            name: true,
            monthlyCost: true,
            yearlyCost: true,
          },
        },

        organization: {
          select: {
            id: true,
            name: true,
            tenantId: true,
          },
        },

        payments: {
          where: {
            deletedAt: null,
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: {
            id: true,
            amount: true,
            status: true,
            taxAmount: true,
          },
        },

        invoices: {
          where: {
            deletedAt: null,
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: {
            id: true,
            invoiceNumber: true,
          },
        },
      },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found.",
      };
    }

    let organizationLicense = null;
    if (subscription.organizationLicenseId) {
      organizationLicense = await prisma.organizationLicense.findUnique({
        where: {
          id: subscription.organizationLicenseId,
        },
        select: {
          totalLicenses: true,
          availableLicenses: true,
        },
      });
    } else {
      organizationLicense = await prisma.organizationLicense.findFirst({
        where: {
          organizationId: subscription.organizationId,
          licenseId: subscription.licenseId,
          deletedAt: null,
        },
        select: {
          totalLicenses: true,
          availableLicenses: true,
        },
      });
    }

    const latestPayment = subscription.payments[0] || null;
    const latestInvoice = subscription.invoices?.[0] || null;
    const invoiceNumber = latestInvoice?.invoiceNumber || null;

    const tenantId = subscription.organization?.tenantId
      ? Number(subscription.organization.tenantId)
      : null;

    const unitPrice =
      subscription.period === "yearly"
        ? Number(subscription.license?.yearlyCost || 0)
        : Number(subscription.license?.monthlyCost || 0);

    const planAmount = latestPayment
      ? Number(latestPayment.amount)
      : Number(
        subscription.period === "yearly"
          ? subscription.license?.yearlyCost || 0
          : subscription.license?.monthlyCost || 0,
      );

    const gstAmount =
      latestPayment?.taxAmount != null ? Number(latestPayment.taxAmount) : 0;

    const formattedResponse = {
      id: subscription.id,
      start_date: subscription.startDate,
      end_date: subscription.endDate,
      period: subscription.period,
      organization_id: subscription.organization?.id || null,

      organization_name: subscription.organization?.name || null,

      license_id: subscription.licenseId,
      license_name: subscription.license?.name || null,

      number_of_licenses: organizationLicense?.totalLicenses ?? 0,
      available_licenses: organizationLicense?.availableLicenses ?? 0,

      status: subscription.status,

      payment_status: latestPayment?.status || "pending",
      invoice_number: invoiceNumber || null,

      plan_amount: planAmount,
      gst_amount: gstAmount,
      unit_price: unitPrice,
    };

    const auditOrgId = organizationId || subscription.organizationId;
    if (auditOrgId) {
      await createAuditLog(context, {
        organizationId: auditOrgId,
        action: AUDIT_ACTIONS.SUBSCRIPTION_VIEW,
        resourceType: "subscription",
        resourceId: String(subscription.id),
        metadata: {
          status: subscription.status,
          license_id: subscription.licenseId,
        },
      });
    }

    return formattedResponse;
  } catch (e) {
    console.log(`Error getting Subscription: ${e.message}`);
    throw e;
  }
};

/**
 * Get users assigned to the specified subscription ID within the organization.
 * aug-25 -> durga -> get user not assigned  to the subscription id within the org
 */
export const getSubscriptionUsersRepo = async (context) => {
  const { req } = context;

  try {
    const rawSubId = req.query?.subscription_id;

    if (!rawSubId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "subscription_id query parameter is required.",
      };
    }

    const subscriptionId = parseInt(rawSubId, 10);

    if (Number.isNaN(subscriptionId)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid subscription_id.",
      };
    }

    const organizationId = await getOrganizationId(req.headers);
    const role = await getRole(req.headers);

    const isSuperAdmin = role === "super-admin";
    const isOrganizationAdmin = !!organizationId;

    if (!isSuperAdmin && !isOrganizationAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context or super admin access is required.",
      };
    }

    const subscriptionWhere = {
      id: subscriptionId,
      deletedAt: null,
    };

    if (isOrganizationAdmin && !isSuperAdmin) {
      subscriptionWhere.organizationId = organizationId;
    }

    const subscription = await prisma.subscription.findFirst({
      where: subscriptionWhere,
      select: {
        id: true,
        licenseId: true,
        organizationId: true,
        organization: {
          select: {
            id: true,
            name: true,
            tenantId: true,
          },
        },
      },
    });

    if (!subscription) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Subscription not found.",
      };
    }

    const targetOrganizationId = organizationId || subscription.organizationId;

    let { page, limit, size, search } = req.query || {};
    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || parseInt(size, 10) || 10;
    if (page < 1) page = 1;
    if (limit < 1) limit = 10;
    const skip = (page - 1) * limit;

    const userWhere = {
      organizationId: targetOrganizationId,
      isClient: false,
      deletedAt: null,
      status: {
        not: "banned",
      },
      OR: [
        { subscriptionId: null },
        { subscriptionId: { not: subscriptionId } },
      ],
      AND: [],
    };

    if (search) {
      const searchString = search.trim();
      userWhere.AND.push({
        OR: [
          { fullName: { contains: searchString, mode: "insensitive" } },
          { email: { contains: searchString, mode: "insensitive" } },
          { userName: { contains: searchString, mode: "insensitive" } },
        ],
      });
    }

    const total = await prisma.user.count({ where: userWhere });

    const users = await prisma.user.findMany({
      where: userWhere,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        email: true,
        userName: true,
        phone: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        emailVerified: true,
        subscriptionId: true,
        subscription: {
          select: {
            licenseId: true,
          },
        },
        organizationId: true,
        organization: {
          select: {
            tenantId: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / limit) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("subscription_id", subscriptionId);
      params.set("page", newPage);
      params.set("limit", limit);
      if (search) params.set("search", search);
      return `${req.baseUrl}${req.path}?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      userId: "USER ID",
      email: "EMAIL",
      createdAt: "CREATED AT",
      updatedAt: "UPDATED AT",
      createdBy: "CREATED BY",
    };

    const items = users.map((u) => {
      const orgTenantId =
        u.organization?.tenantId || subscription.organization?.tenantId || null;

      const numId = Number(u.id);
      const numOrgId = Number(u.organizationId);
      const numTenantId = Number(orgTenantId);

      return {
        id: !Number.isNaN(numId) ? numId : u.id,
        userId: u.id,
        email: u.email || null,
        licenseId: u.subscription?.licenseId || null,
        organizationId: !Number.isNaN(numOrgId) ? numOrgId : u.organizationId,
        tenantId: orgTenantId
          ? !Number.isNaN(numTenantId)
            ? numTenantId
            : orgTenantId
          : null,
        createdAt: u.createdAt || null,
        createdBy: "admin",
        deletedAt: u.deletedAt || null,
        updatedAt: u.updatedAt || null,
        emailVerified: u.emailVerified ?? false,
        otp: null,
        otpExpiry: null,
        subscriptionId: u.subscriptionId || null,
        username: u.userName || u.fullName || null,
      };
    });

    await createAuditLog(context, {
      organizationId: targetOrganizationId,
      action: AUDIT_ACTIONS.USER_VIEW,
      resourceType: "user",
      metadata: { subscription_id: subscriptionId, page, limit, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: limit,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error fetching subscription users:", error);
    if (error.status) throw error;
    throw {
      status: HTTP_INTERNAL_SERVER_ERROR,
      message: "Failed to fetch subscription users.",
    };
  }
};
