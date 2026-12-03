import prisma from "../config/prismaClient.js";
import { HTTP_BAD_REQUEST, HTTP_FORBIDDEN } from "../utils/constants.js";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";


/**
 * Format a Date object into a period key string based on period type.
 */
const formatPeriodKey = (date, periodType = "monthly") => {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");

  switch (periodType) {
    case "daily":
      return `${year}-${month}-${day}`;
    case "quarterly": {
      const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
      return `${year}-Q${quarter}`;
    }
    case "yearly":
      return `${year}`;
    case "monthly":
    default:
      return `${year}-${month}`;
  }
};

/**
 * Generate sorted list of all period bucket keys between start and end dates.
 */
const generatePeriodBuckets = (startDate, endDate, periodType = "monthly") => {
  const buckets = [];
  const curr = new Date(startDate);
  const end = new Date(endDate);

  const seen = new Set();
  while (curr <= end) {
    const key = formatPeriodKey(curr, periodType);
    if (!seen.has(key)) {
      seen.add(key);
      buckets.push(key);
    }

    if (periodType === "daily") {
      curr.setUTCDate(curr.getUTCDate() + 1);
    } else if (periodType === "quarterly") {
      curr.setUTCMonth(curr.getUTCMonth() + 1);
    } else if (periodType === "yearly") {
      curr.setUTCFullYear(curr.getUTCFullYear() + 1);
    } else {
      // monthly
      curr.setUTCMonth(curr.getUTCMonth() + 1);
    }
  }

  const endKey = formatPeriodKey(end, periodType);
  if (!seen.has(endKey)) {
    buckets.push(endKey);
  }

  return buckets;
};

/**
 * GET /api/v1/reports/revenue
 * Retrieve revenue financial summary, period series, plan breakdowns, and subscription stats.
 */
export const getRevenueReportRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page = 1,
      size = 10,
      sort = "-createdAt",
      search,
      fromDate,
      from_date,
      from,
      toDate,
      to_date,
      to,
      organization_id,
      organizationId: queryOrgId,
    } = req.query || {};

    const currentPage = parseInt(page) || 1;
    const perPage = parseInt(size) || 10;
    const skip = (currentPage - 1) * perPage;

    const headers = req?.headers || req || {};
    const authRole =
      getRole(headers) ||
      headers?.role ||
      headers?.["x-user-role"] ||
      headers?.["role"];
    const isSuperAdmin =
      authRole === "super-admin" ||
      authRole === "superadmin" ||
      authRole === "super_admin";

    if (!isSuperAdmin) {
      throw {
        status: HTTP_FORBIDDEN,
        message:
          "Super Admin permission is required to access revenue reports.",
      };
    }

    const targetOrgId = queryOrgId || organization_id || null;

    // Date range resolution
    const fromStr = fromDate || from_date || from;
    const toStr = toDate || to_date || to;

    let rangeStart = null;
    let rangeEnd = null;

    if (fromStr) {
      rangeStart = new Date(`${fromStr}T00:00:00.000Z`);
    }
    if (toStr) {
      rangeEnd = new Date(`${toStr}T23:59:59.999Z`);
    }

    if (
      (rangeStart && isNaN(rangeStart.getTime())) ||
      (rangeEnd && isNaN(rangeEnd.getTime()))
    ) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid date format provided for date range filter.",
      };
    }

    if (rangeStart && rangeEnd && rangeStart > rangeEnd) {
      throw {
        status: HTTP_BAD_REQUEST,
        message:
          "Start date ('fromDate') must be less than or equal to end date ('toDate').",
      };
    }

    const buildDateFilter = (field = "createdAt") => {
      if (!rangeStart && !rangeEnd) return {};
      const filter = {};
      if (rangeStart) filter.gte = rangeStart;
      if (rangeEnd) filter.lte = rangeEnd;
      return { [field]: filter };
    };

    // Construct organization query where clause
    const orgWhere = {
      deletedAt: null,
      ...(targetOrgId ? { id: targetOrgId } : {}),
      ...(search?.trim()
        ? {
            OR: [
              { name: { contains: search.trim(), mode: "insensitive" } },
              { domain: { contains: search.trim(), mode: "insensitive" } },
            ],
          }
        : {}),
    };

    // Count total matching organizations
    const totalOrganizations = await prisma.organization.count({
      where: orgWhere,
    });

    // Build orderBy for organization query if sort matches simple org fields
    let prismaOrderBy = { createdAt: "desc" };
    if (sort === "organizationName" || sort === "name") {
      prismaOrderBy = { name: "asc" };
    } else if (sort === "-organizationName" || sort === "-name") {
      prismaOrderBy = { name: "desc" };
    } else if (sort === "createdAt") {
      prismaOrderBy = { createdAt: "asc" };
    } else if (sort === "-createdAt") {
      prismaOrderBy = { createdAt: "desc" };
    }

    // Determine if custom memory sort (totalRevenue or lastPaymentDate) is needed
    const isCustomSort =
      sort === "totalRevenue" ||
      sort === "-totalRevenue" ||
      sort === "lastPaymentDate" ||
      sort === "-lastPaymentDate";

    // If custom sort is requested, fetch all matching orgs to calculate metrics & sort before slicing pagination
    // Otherwise fetch paginated orgs directly
    const orgsToFetch = isCustomSort
      ? await prisma.organization.findMany({
          where: orgWhere,
          select: { id: true, name: true, createdAt: true },
        })
      : await prisma.organization.findMany({
          where: orgWhere,
          skip,
          take: perPage,
          orderBy: prismaOrderBy,
          select: { id: true, name: true, createdAt: true },
        });

    // Helper to calculate metrics for a set of organization IDs
    const calculateOrgMetrics = async (orgIdList) => {
      if (!orgIdList || orgIdList.length === 0) return new Map();

      // Fetch Invoices, Payments, Transactions, Subscriptions, Refunds for these orgs
      const [invoices, payments, transactions, subscriptions, refunds] =
        await Promise.all([
          prisma.invoice.findMany({
            where: {
              organizationId: { in: orgIdList },
              deletedAt: null,
              ...buildDateFilter("createdAt"),
            },
            select: {
              id: true,
              organizationId: true,
              totalAmount: true,
              amount: true,
              taxAmount: true,
              status: true,
              issuedAt: true,
              createdAt: true,
            },
          }),
          prisma.payment.findMany({
            where: {
              organizationId: { in: orgIdList },
              deletedAt: null,
              ...buildDateFilter("paymentDate"),
            },
            select: {
              id: true,
              organizationId: true,
              totalAmount: true,
              amount: true,
              taxAmount: true,
              status: true,
              paymentDate: true,
              createdAt: true,
            },
            orderBy: { paymentDate: "desc" },
          }),
          prisma.transaction.findMany({
            where: {
              organizationId: { in: orgIdList },
              deletedAt: null,
              ...buildDateFilter("createdAt"),
            },
            select: {
              id: true,
              organizationId: true,
              status: true,
              createdAt: true,
            },
          }),
          prisma.subscription.findMany({
            where: {
              organizationId: { in: orgIdList },
              deletedAt: null,
              ...buildDateFilter("createdAt"),
            },
            select: {
              id: true,
              organizationId: true,
              status: true,
              createdAt: true,
            },
          }),
          prisma.refund.findMany({
            where: {
              organizationId: { in: orgIdList },
              deletedAt: null,
              ...buildDateFilter("createdAt"),
            },
            select: {
              id: true,
              organizationId: true,
              amount: true,
              status: true,
              createdAt: true,
            },
          }),
        ]);

      const metricsMap = new Map();

      for (const orgId of orgIdList) {
        metricsMap.set(orgId, {
          totalRevenue: 0,
          collectedAmount: 0,
          pendingAmount: 0,
          refundedAmount: 0,
          taxAmount: 0,

          invoiceCount: 0,
          paidInvoices: 0,
          unpaidInvoices: 0,
          overdueInvoices: 0,

          paymentCount: 0,
          completedPayments: 0,
          pendingPayments: 0,
          failedPayments: 0,

          transactionCount: 0,
          successfulTransactions: 0,
          failedTransactions: 0,

          subscriptionCount: 0,
          activeSubscriptions: 0,
          expiredSubscriptions: 0,
          cancelledSubscriptions: 0,

          lastPaymentDate: null,
        });
      }

      // Aggregate Invoices
      for (const inv of invoices) {
        const item = metricsMap.get(inv.organizationId);
        if (!item) continue;

        item.invoiceCount += 1;
        const total = Number(inv.totalAmount || inv.amount || 0);

        if (inv.status === "paid") {
          item.paidInvoices += 1;
          item.totalRevenue += total;
        } else if (
          inv.status === "unpaid" ||
          inv.status === "issued" ||
          inv.status === "draft"
        ) {
          item.unpaidInvoices += 1;
          item.pendingAmount += total;
        } else if (inv.status === "overdue") {
          item.overdueInvoices += 1;
          item.pendingAmount += total;
        }
      }

      // Aggregate Payments
      for (const pay of payments) {
        const item = metricsMap.get(pay.organizationId);
        if (!item) continue;

        item.paymentCount += 1;
        const total = Number(pay.totalAmount || pay.amount || 0);
        const tax = Number(pay.taxAmount || 0);

        item.taxAmount += tax;

        if (pay.status === "completed") {
          item.completedPayments += 1;
          item.collectedAmount += total;
          if (item.totalRevenue < item.collectedAmount) {
            item.totalRevenue = item.collectedAmount;
          }

          const payDate = pay.paymentDate || pay.createdAt;
          if (
            payDate &&
            (!item.lastPaymentDate ||
              new Date(payDate) > new Date(item.lastPaymentDate))
          ) {
            item.lastPaymentDate = payDate.toISOString();
          }
        } else if (pay.status === "pending") {
          item.pendingPayments += 1;
        } else if (pay.status === "failed") {
          item.failedPayments += 1;
        }
      }

      // Aggregate Transactions
      for (const tx of transactions) {
        const item = metricsMap.get(tx.organizationId);
        if (!item) continue;

        item.transactionCount += 1;
        if (
          tx.status === "completed" ||
          tx.status === "success" ||
          tx.status === "successful"
        ) {
          item.successfulTransactions += 1;
        } else if (tx.status === "failed") {
          item.failedTransactions += 1;
        }
      }

      // Aggregate Subscriptions
      for (const sub of subscriptions) {
        const item = metricsMap.get(sub.organizationId);
        if (!item) continue;

        item.subscriptionCount += 1;
        if (sub.status === "active") {
          item.activeSubscriptions += 1;
        } else if (sub.status === "expired") {
          item.expiredSubscriptions += 1;
        } else if (sub.status === "cancelled") {
          item.cancelledSubscriptions += 1;
        }
      }

      // Aggregate Refunds
      for (const ref of refunds) {
        const item = metricsMap.get(ref.organizationId);
        if (!item) continue;

        if (ref.status === "completed") {
          item.refundedAmount += Number(ref.amount || 0);
        }
      }

      return metricsMap;
    };

    // Calculate metrics for fetched organizations
    const targetOrgIds = orgsToFetch.map((o) => o.id);
    const orgMetricsMap = await calculateOrgMetrics(targetOrgIds);

    let itemsList = orgsToFetch.map((org) => {
      const m = orgMetricsMap.get(org.id) || {};
      return {
        organization_id: org.id,
        organization_name: org.name,
        total_revenue: Number((m.totalRevenue || 0).toFixed(2)),
        collected_amount: Number((m.collectedAmount || 0).toFixed(2)),
        pending_amount: Number((m.pendingAmount || 0).toFixed(2)),
        refunded_amount: Number((m.refundedAmount || 0).toFixed(2)),

        invoice_count: m.invoiceCount || 0,
        paid_invoices: m.paidInvoices || 0,
        unpaid_invoices: m.unpaidInvoices || 0,
        overdue_invoices: m.overdueInvoices || 0,

        payment_count: m.paymentCount || 0,
        completed_payments: m.completedPayments || 0,
        pending_payments: m.pendingPayments || 0,
        failed_payments: m.failedPayments || 0,

        transaction_count: m.transactionCount || 0,
        successful_transactions: m.successfulTransactions || 0,
        failed_transactions: m.failedTransactions || 0,

        subscription_count: m.subscriptionCount || 0,
        active_subscriptions: m.activeSubscriptions || 0,
        expired_subscriptions: m.expiredSubscriptions || 0,
        cancelled_subscriptions: m.cancelledSubscriptions || 0,

        tax_amount: Number((m.taxAmount || 0).toFixed(2)),
        last_payment_date: m.lastPaymentDate || null,
      };
    });

    // Custom memory sort if requested
    if (isCustomSort) {
      if (sort === "totalRevenue") {
        itemsList.sort((a, b) => a.totalRevenue - b.totalRevenue);
      } else if (sort === "-totalRevenue") {
        itemsList.sort((a, b) => b.totalRevenue - a.totalRevenue);
      } else if (sort === "lastPaymentDate") {
        itemsList.sort(
          (a, b) =>
            new Date(a.lastPaymentDate || 0) - new Date(b.lastPaymentDate || 0),
        );
      } else if (sort === "-lastPaymentDate") {
        itemsList.sort(
          (a, b) =>
            new Date(b.lastPaymentDate || 0) - new Date(a.lastPaymentDate || 0),
        );
      }

      // Apply pagination slice after sorting
      itemsList = itemsList.slice(skip, skip + perPage);
    }

    // Now calculate global Summary across all targeted organizations
    const targetAllOrgWhere = {
      deletedAt: null,
      ...(targetOrgId ? { organizationId: targetOrgId } : {}),
    };

    const [
      allInvoices,
      allPayments,
      allTransactions,
      allSubscriptions,
      allRefunds,
    ] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          ...targetAllOrgWhere,
          ...buildDateFilter("createdAt"),
        },
        select: {
          totalAmount: true,
          amount: true,
          taxAmount: true,
          status: true,
        },
      }),
      prisma.payment.findMany({
        where: {
          ...targetAllOrgWhere,
          ...buildDateFilter("paymentDate"),
        },
        select: {
          totalAmount: true,
          amount: true,
          taxAmount: true,
          status: true,
        },
      }),
      prisma.transaction.findMany({
        where: {
          ...targetAllOrgWhere,
          ...buildDateFilter("createdAt"),
        },
        select: { status: true },
      }),
      prisma.subscription.findMany({
        where: {
          ...targetAllOrgWhere,
          ...buildDateFilter("createdAt"),
        },
        select: { status: true },
      }),
      prisma.refund.findMany({
        where: {
          ...targetAllOrgWhere,
          ...buildDateFilter("createdAt"),
        },
        select: { amount: true, status: true },
      }),
    ]);

    // Platform-wide Summary Counters
    let totalRevenue = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let totalRefunded = 0;
    let totalTax = 0;

    let totalInvoices = allInvoices.length;
    let paidInvoices = 0;
    let unpaidInvoices = 0;
    let overdueInvoices = 0;

    for (const inv of allInvoices) {
      const tot = Number(inv.totalAmount || inv.amount || 0);
      if (inv.status === "paid") {
        paidInvoices += 1;
        totalRevenue += tot;
      } else if (
        inv.status === "unpaid" ||
        inv.status === "issued" ||
        inv.status === "draft"
      ) {
        unpaidInvoices += 1;
        totalPending += tot;
      } else if (inv.status === "overdue") {
        overdueInvoices += 1;
        totalPending += tot;
      }
    }

    let totalPayments = allPayments.length;
    let completedPayments = 0;
    let pendingPayments = 0;
    let failedPayments = 0;

    for (const pay of allPayments) {
      const tot = Number(pay.totalAmount || pay.amount || 0);
      const tax = Number(pay.taxAmount || 0);
      totalTax += tax;

      if (pay.status === "completed") {
        completedPayments += 1;
        totalCollected += tot;
        if (totalRevenue < totalCollected) {
          totalRevenue = totalCollected;
        }
      } else if (pay.status === "pending") {
        pendingPayments += 1;
      } else if (pay.status === "failed") {
        failedPayments += 1;
      }
    }

    let totalTransactions = allTransactions.length;
    let successfulTransactions = 0;
    let failedTransactions = 0;

    for (const tx of allTransactions) {
      if (
        tx.status === "completed" ||
        tx.status === "success" ||
        tx.status === "successful"
      ) {
        successfulTransactions += 1;
      } else if (tx.status === "failed") {
        failedTransactions += 1;
      }
    }

    let totalSubscriptions = allSubscriptions.length;
    let activeSubscriptions = 0;
    let expiredSubscriptions = 0;
    let cancelledSubscriptions = 0;

    for (const sub of allSubscriptions) {
      if (sub.status === "active") {
        activeSubscriptions += 1;
      } else if (sub.status === "expired") {
        expiredSubscriptions += 1;
      } else if (sub.status === "cancelled") {
        cancelledSubscriptions += 1;
      }
    }

    for (const ref of allRefunds) {
      if (ref.status === "completed") {
        totalRefunded += Number(ref.amount || 0);
      }
    }

    const summary = {
      total_revenue: Number(totalRevenue.toFixed(2)),
      total_collected: Number(totalCollected.toFixed(2)),
      total_pending: Number(totalPending.toFixed(2)),
      total_refunded: Number(totalRefunded.toFixed(2)),
      total_tax: Number(totalTax.toFixed(2)),

      total_invoices: totalInvoices,
      paid_invoices: paidInvoices,
      unpaid_invoices: unpaidInvoices,
      overdue_invoices: overdueInvoices,

      total_payments: totalPayments,
      completed_payments: completedPayments,
      pending_payments: pendingPayments,
      failed_payments: failedPayments,

      total_transactions: totalTransactions,
      successful_transactions: successfulTransactions,
      failed_transactions: failedTransactions,

      total_subscriptions: totalSubscriptions,
      active_subscriptions: activeSubscriptions,
      expired_subscriptions: expiredSubscriptions,
      cancelled_subscriptions: cancelledSubscriptions,
    };

    const lastPage = Math.ceil(totalOrganizations / perPage) || 1;
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", perPage);
      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());
      if (fromStr) params.set("fromDate", fromStr);
      if (toStr) params.set("toDate", toStr);
      if (targetOrgId) params.set("organizationId", targetOrgId);
      return `?${params.toString()}`;
    };

    const columns = {
      organization_id: "ORGANIZATION ID",
      organization_name: "ORGANIZATION NAME",
      total_revenue: "TOTAL REVENUE",
      collected_amount: "COLLECTED AMOUNT",
      pending_amount: "PENDING AMOUNT",
      refunded_amount: "REFUNDED AMOUNT",

      invoice_count: "TOTAL INVOICES",
      paid_invoices: "PAID INVOICES",
      unpaid_invoices: "UNPAID INVOICES",
      overdue_invoices: "OVERDUE INVOICES",

      payment_count: "TOTAL PAYMENTS",
      completed_payments: "COMPLETED PAYMENTS",
      pending_payments: "PENDING PAYMENTS",
      failed_payments: "FAILED PAYMENTS",

      transaction_count: "TOTAL TRANSACTIONS",
      successful_transactions: "SUCCESSFUL TRANSACTIONS",
      failed_transactions: "FAILED TRANSACTIONS",

      subscription_count: "TOTAL SUBSCRIPTIONS",
      active_subscriptions: "ACTIVE SUBSCRIPTIONS",
      expired_subscriptions: "EXPIRED SUBSCRIPTIONS",
      cancelled_subscriptions: "CANCELLED SUBSCRIPTIONS",

      tax_amount: "TAX AMOUNT",
      last_payment_date: "LAST PAYMENT DATE",
    };

    return {
      summary,
      pagination: {
        current_page: currentPage,
        per_page: perPage,
        total: totalOrganizations,
        last_page: lastPage,
        next_page_url:
          currentPage < lastPage ? buildQuery(currentPage + 1) : null,
        prev_page_url: currentPage > 1 ? buildQuery(currentPage - 1) : null,
      },
      items: itemsList,
      columns,
    };
  } catch (error) {
    console.error("Error generating revenue report:", error);
    throw error;
  }
};

/**
 * GET /api/v1/reports/client-activity
 * Retrieve comprehensive client activity summary, paginated client items, and display columns.
 */
export const getClientActivityReportRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page = 1,
      size = 10,
      sort = "-createdAt",
      fromDate,
      from_date,
      from,
      toDate,
      to_date,
      to,
      organization_id,
      organizationId: queryOrgId,
    } = req.query || {};

    const currentPage = parseInt(page) || 1;
    const perPage = parseInt(size) || 10;
    const skip = (currentPage - 1) * perPage;
    const take = perPage;

    const headers = req?.headers || req || {};
    const targetOrgId = getOrganizationId(headers);
    const authRole = getRole(headers);
    const userId = getUserId(headers);

    const isSuperAdmin =
      authRole === "super-admin" ||
      authRole === "superadmin" ||
      authRole === "super_admin";

    if (isSuperAdmin) {
      throw {
        status: HTTP_FORBIDDEN,
        message:
          "Super Admin is not allowed to access client activity reports.",
      };
    }

    if (!targetOrgId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    // Verify user authorization: Client users (isClient: true) are strictly forbidden from viewing this report
    if (userId) {
      const currentUser = await prisma.user.findFirst({
        where: { id: userId, organizationId: targetOrgId, deletedAt: null },
        select: { id: true, isClient: true },
      });
      if (currentUser?.isClient) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "Clients are not allowed to view client activity reports.",
        };
      }
    }

    // Date range filtering
    const fromStr = fromDate || from_date || from;
    const toStr = toDate || to_date || to;

    let rangeStart = null;
    let rangeEnd = null;

    if (fromStr) {
      rangeStart = new Date(`${fromStr}T00:00:00.000Z`);
    }
    if (toStr) {
      rangeEnd = new Date(`${toStr}T23:59:59.999Z`);
    }

    if (
      (rangeStart && isNaN(rangeStart.getTime())) ||
      (rangeEnd && isNaN(rangeEnd.getTime()))
    ) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid date format provided for date range filter.",
      };
    }

    if (rangeStart && rangeEnd && rangeStart > rangeEnd) {
      throw {
        status: HTTP_BAD_REQUEST,
        message:
          "Start date ('fromDate') must be less than or equal to end date ('toDate').",
      };
    }

    const buildDateFilter = (field = "createdAt") => {
      if (!rangeStart && !rangeEnd) return {};
      const filter = {};
      if (rangeStart) filter.gte = rangeStart;
      if (rangeEnd) filter.lte = rangeEnd;
      return { [field]: filter };
    };

    // 1. Compute Organization-Wide Summary Metrics
    const clientCountWhere = {
      organizationId: targetOrgId,
      isClient: true,
      deletedAt: null,
      ...(rangeEnd ? { createdAt: { lte: rangeEnd } } : {}),
    };

    const caseWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("createdAt"),
    };

    const appointmentWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("appointmentDate"),
    };

    const documentWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("createdAt"),
    };

    const taskWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("createdAt"),
    };

    const hearingWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("hearingDate"),
    };

    const timeEntryWhere = {
      organizationId: targetOrgId,
      deletedAt: null,
      ...buildDateFilter("entryDate"),
    };

    const now = new Date();

    const [
      totalClients,
      activeClients,
      inactiveClients,
      totalCases,
      activeCasesCount,
      closedCasesCount,
      totalAppointments,
      completedAppointments,
      totalDocuments,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      hearingsTotal,
      hearingsCompleted,
      hearingsUpcoming,
      hearingsAdjourned,
      hearingsCancelled,
      timeEntriesAgg,
    ] = await Promise.all([
      prisma.user.count({ where: clientCountWhere }),
      prisma.user.count({ where: { ...clientCountWhere, status: "active" } }),
      prisma.user.count({
        where: { ...clientCountWhere, status: { not: "active" } },
      }),
      prisma.case.count({ where: caseWhere }),
      prisma.case.count({
        where: {
          ...caseWhere,
          status: { notIn: ["closed", "won", "lost", "archived"] },
        },
      }),
      prisma.case.count({
        where: {
          ...caseWhere,
          status: { in: ["closed", "won", "lost", "archived"] },
        },
      }),
      prisma.appointmentRequest.count({ where: appointmentWhere }),
      prisma.appointmentRequest.count({
        where: { ...appointmentWhere, status: "completed" },
      }),
      prisma.caseDocument.count({ where: documentWhere }),
      prisma.task.count({ where: taskWhere }),
      prisma.task.count({
        where: { ...taskWhere, status: "completed" },
      }),
      prisma.task.count({
        where: { ...taskWhere, status: { notIn: ["completed", "cancelled"] } },
      }),
      prisma.task.count({
        where: {
          ...taskWhere,
          dueDate: { lt: now },
          status: { notIn: ["completed", "cancelled"] },
        },
      }),
      prisma.caseHearing.count({ where: hearingWhere }),
      prisma.caseHearing.count({
        where: { ...hearingWhere, status: "completed" },
      }),
      prisma.caseHearing.count({
        where: { ...hearingWhere, status: "scheduled" },
      }),
      prisma.caseHearing.count({
        where: { ...hearingWhere, status: "adjourned" },
      }),
      prisma.caseHearing.count({
        where: { ...hearingWhere, status: "cancelled" },
      }),
      prisma.timeEntry.aggregate({
        where: timeEntryWhere,
        _sum: { hoursLogged: true },
      }),
    ]);

    const totalHoursLogged = Number(
      (timeEntriesAgg._sum.hoursLogged || 0).toFixed(1),
    );

    const summary = {
      total_clients: totalClients,
      active_clients: activeClients,
      inactive_clients: inactiveClients,
      total_cases: totalCases,
      active_cases: activeCasesCount,
      closed_cases: closedCasesCount,
      total_appointments: totalAppointments,
      completed_appointments: completedAppointments,
      total_documents: totalDocuments,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      pending_tasks: pendingTasks,
      overdue_tasks: overdueTasks,
      hearings_total: hearingsTotal,
      hearings_completed: hearingsCompleted,
      hearings_upcoming: hearingsUpcoming,
      hearings_adjourned: hearingsAdjourned,
      hearings_cancelled: hearingsCancelled,
      total_hours_logged: totalHoursLogged,
    };

    // 2. Query Paginated List of Clients
    const sortFieldMap = {
      id: "id",
      full_name: "fullName",
      fullName: "fullName",
      client_name: "fullName",
      clientName: "fullName",
      email: "email",
      phone: "phone",
      status: "status",
      created_at: "createdAt",
      createdAt: "createdAt",
      updated_at: "updatedAt",
      updatedAt: "updatedAt",
    };

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      }
    }

    const clientWhere = {
      organizationId: targetOrgId,
      isClient: true,
      deletedAt: null,
    };

    const clients = await prisma.user.findMany({
      where: clientWhere,
      skip,
      take,
      orderBy,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const clientIds = clients.map((c) => c.id);

    const lastPage = Math.ceil(totalClients / perPage) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", perPage);
      if (sort) params.set("sort", sort);
      if (fromStr) params.set("fromDate", fromStr);
      if (toStr) params.set("toDate", toStr);
      return `?${params.toString()}`;
    };

    const columns = {
      client_id: "CLIENT ID",
      client_name: "CLIENT NAME",
      email: "EMAIL",
      phone: "PHONE",
      status: "STATUS",
      total_cases: "TOTAL CASES",
      active_cases: "ACTIVE CASES",
      closed_cases: "CLOSED CASES",
      won_cases: "WON CASES",
      lost_cases: "LOST CASES",
      total_appointments: "TOTAL APPOINTMENTS",
      completed_appointments: "COMPLETED APPOINTMENTS",
      upcoming_appointments: "UPCOMING APPOINTMENTS",
      cancelled_appointments: "CANCELLED APPOINTMENTS",
      no_show_appointments: "NO SHOW APPOINTMENTS",
      total_documents: "TOTAL DOCUMENTS",
      total_tasks: "TOTAL TASKS",
      completed_tasks: "COMPLETED TASKS",
      pending_tasks: "PENDING TASKS",
      overdue_tasks: "OVERDUE TASKS",
      hearings_total: "HEARINGS TOTAL",
      hearings_completed: "HEARINGS COMPLETED",
      hearings_upcoming: "HEARINGS UPCOMING",
      hearings_adjourned: "HEARINGS ADJOURNED",
      hearings_cancelled: "HEARINGS CANCELLED",
      total_hours_logged: "TOTAL HOURS LOGGED",
      billable_hours: "BILLABLE HOURS",
      last_login_at: "LAST LOGIN AT",
      last_activity: "LAST ACTIVITY",
    };

    if (clients.length === 0) {
      return {
        summary,
        pagination: {
          current_page: currentPage,
          per_page: perPage,
          total: totalClients,
          last_page: lastPage,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    // 3. Aggregate metrics for the fetched client IDs
    // Fetch cases for these clients
    const clientCases = await prisma.case.findMany({
      where: {
        organizationId: targetOrgId,
        clientId: { in: clientIds },
        deletedAt: null,
        ...buildDateFilter("createdAt"),
      },
      select: {
        id: true,
        clientId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const caseIds = clientCases.map((c) => c.id);

    // Fetch appointments for these clients
    const clientAppointments = await prisma.appointmentRequest.findMany({
      where: {
        organizationId: targetOrgId,
        clientId: { in: clientIds },
        deletedAt: null,
        ...buildDateFilter("appointmentDate"),
      },
      select: {
        id: true,
        clientId: true,
        status: true,
        appointmentDate: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Fetch documents linked to these cases
    const caseDocuments =
      caseIds.length > 0
        ? await prisma.caseDocument.findMany({
            where: {
              organizationId: targetOrgId,
              caseId: { in: caseIds },
              deletedAt: null,
              ...buildDateFilter("createdAt"),
            },
            select: {
              id: true,
              caseId: true,
              createdAt: true,
            },
          })
        : [];

    // Fetch tasks linked to these cases (or assigned to these clients)
    const clientTasks = await prisma.task.findMany({
      where: {
        organizationId: targetOrgId,
        deletedAt: null,
        OR: [
          ...(caseIds.length > 0 ? [{ caseId: { in: caseIds } }] : []),
          { assignedToId: { in: clientIds } },
        ],
        ...buildDateFilter("createdAt"),
      },
      select: {
        id: true,
        caseId: true,
        assignedToId: true,
        status: true,
        dueDate: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Fetch hearings linked to these cases
    const caseHearings =
      caseIds.length > 0
        ? await prisma.caseHearing.findMany({
            where: {
              organizationId: targetOrgId,
              caseId: { in: caseIds },
              deletedAt: null,
              ...buildDateFilter("hearingDate"),
            },
            select: {
              id: true,
              caseId: true,
              status: true,
              hearingDate: true,
              createdAt: true,
              updatedAt: true,
            },
          })
        : [];

    // Fetch time entries linked to these cases or clients
    const clientTimeEntries = await prisma.timeEntry.findMany({
      where: {
        organizationId: targetOrgId,
        deletedAt: null,
        OR: [
          ...(caseIds.length > 0 ? [{ caseId: { in: caseIds } }] : []),
          { userId: { in: clientIds } },
        ],
        ...buildDateFilter("entryDate"),
      },
      select: {
        id: true,
        caseId: true,
        userId: true,
        hoursLogged: true,
        isBillable: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Build per-client activity metrics
    const items = clients.map((client) => {
      const cId = client.id;

      // Client's cases
      const cases = clientCases.filter((c) => c.clientId === cId);
      const totalCases = cases.length;
      const activeCases = cases.filter(
        (c) => !["closed", "won", "lost", "archived"].includes(c.status),
      ).length;
      const closedCases = cases.filter((c) =>
        ["closed", "won", "lost", "archived"].includes(c.status),
      ).length;
      const wonCases = cases.filter((c) => c.status === "won").length;
      const lostCases = cases.filter((c) => c.status === "lost").length;

      // Client's appointments
      const appts = clientAppointments.filter((a) => a.clientId === cId);
      const totalAppointments = appts.length;
      const completedAppointments = appts.filter(
        (a) => a.status === "completed",
      ).length;
      const upcomingAppointments = appts.filter(
        (a) =>
          ["confirmed", "approved", "scheduled"].includes(a.status) ||
          (a.appointmentDate && a.appointmentDate >= now),
      ).length;
      const cancelledAppointments = appts.filter(
        (a) => a.status === "cancelled",
      ).length;
      const noShowAppointments = appts.filter(
        (a) => a.status === "no_show",
      ).length;

      // Client's documents (linked to client's cases)
      const myCaseIds = new Set(cases.map((c) => c.id));
      const totalDocuments = caseDocuments.filter((d) =>
        myCaseIds.has(d.caseId),
      ).length;

      // Client's tasks
      const tasks = clientTasks.filter(
        (t) => (t.caseId && myCaseIds.has(t.caseId)) || t.assignedToId === cId,
      );
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter(
        (t) => t.status === "completed",
      ).length;
      const pendingTasks = tasks.filter(
        (t) => !["completed", "cancelled"].includes(t.status),
      ).length;
      const overdueTasks = tasks.filter(
        (t) =>
          t.dueDate &&
          t.dueDate < now &&
          !["completed", "cancelled"].includes(t.status),
      ).length;

      // Client's hearings
      const hearings = caseHearings.filter((h) => myCaseIds.has(h.caseId));
      const hearingsTotal = hearings.length;
      const hearingsCompleted = hearings.filter(
        (h) => h.status === "completed",
      ).length;
      const hearingsUpcoming = hearings.filter(
        (h) => h.status === "scheduled",
      ).length;
      const hearingsAdjourned = hearings.filter(
        (h) => h.status === "adjourned",
      ).length;
      const hearingsCancelled = hearings.filter(
        (h) => h.status === "cancelled",
      ).length;

      // Client's hours logged
      const timeEntries = clientTimeEntries.filter(
        (te) => (te.caseId && myCaseIds.has(te.caseId)) || te.userId === cId,
      );

      let totalHours = 0;
      let billableHours = 0;
      for (const te of timeEntries) {
        const hrs = Number(te.hoursLogged || 0);
        totalHours += hrs;
        if (te.isBillable) {
          billableHours += hrs;
        }
      }

      // Compute lastActivity date
      const activityDates = [
        client.updatedAt,
        ...cases.map((c) => c.updatedAt),
        ...appts.map((a) => a.updatedAt || a.createdAt),
        ...tasks.map((t) => t.updatedAt),
        ...hearings.map((h) => h.updatedAt),
        ...timeEntries.map((te) => te.updatedAt),
      ].filter(Boolean);

      const latestActivityDate =
        activityDates.length > 0
          ? new Date(
              Math.max(...activityDates.map((d) => new Date(d).getTime())),
            )
          : client.updatedAt || client.createdAt;

      return {
        client_id: client.id,
        client_name: client.fullName,
        email: client.email,
        phone: client.phone,
        status: client.status,

        total_cases: totalCases,
        active_cases: activeCases,
        closed_cases: closedCases,
        won_cases: wonCases,
        lost_cases: lostCases,

        total_appointments: totalAppointments,
        completed_appointments: completedAppointments,
        upcoming_appointments: upcomingAppointments,
        cancelled_appointments: cancelledAppointments,
        no_show_appointments: noShowAppointments,

        total_documents: totalDocuments,

        total_tasks: totalTasks,
        completed_tasks: completedTasks,
        pending_tasks: pendingTasks,
        overdue_tasks: overdueTasks,

        hearings_total: hearingsTotal,
        hearings_completed: hearingsCompleted,
        hearings_upcoming: hearingsUpcoming,
        hearings_adjourned: hearingsAdjourned,
        hearings_cancelled: hearingsCancelled,

        total_hours_logged: Number(totalHours.toFixed(1)),
        billable_hours: Number(billableHours.toFixed(1)),

        last_login_at: client.lastLoginAt
          ? client.lastLoginAt.toISOString()
          : null,
        last_activity: latestActivityDate
          ? latestActivityDate.toISOString()
          : null,
      };
    });

    return {
      summary,
      pagination: {
        current_page: currentPage,
        per_page: perPage,
        total: totalClients,
        last_page: lastPage,
        next_page_url:
          currentPage < lastPage ? buildQuery(currentPage + 1) : null,
        prev_page_url: currentPage > 1 ? buildQuery(currentPage - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error generating client activity report:", error);
    throw error;
  }
};
