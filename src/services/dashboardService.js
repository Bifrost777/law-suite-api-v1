import prisma from "../config/prismaClient.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import {
  resolveDashboardDates,
  buildDateFieldFilter,
  determineUserRole,
} from "../utils/dashboardHelper.js";
import { HTTP_UNAUTHORIZED, HTTP_BAD_REQUEST } from "../utils/constants.js";


/**
 * Main service entry point for GET /api/dashboard
 * Authenticates user, identifies role, resolves date ranges, and delegates to role services.
 *
 * @param {Object} context - { req, res }
 * @returns {Promise<Object>} Formatted role-specific dashboard metrics
 */
export const getDashboardService = async (context) => {
  const { req } = context;
  const headers = req?.headers || {};

  const userId = getUserId(headers);
  if (!userId) {
    throw {
      status: HTTP_UNAUTHORIZED,
      message: "Unauthorized: Invalid or missing authorization token.",
    };
  }

  // Fetch complete user details including role associations
  const user = await prisma.user.findUnique({
    where: { id: userId, deletedAt: null },
    include: {
      roleUsers: {
        where: { deletedAt: null },
        include: {
          role: true,
        },
      },
    },
  });

  if (!user) {
    throw {
      status: HTTP_UNAUTHORIZED,
      message: "Authenticated user not found or inactive.",
    };
  }

  const roleType = determineUserRole(user);
  if (!roleType) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "User does not have a recognized dashboard role.",
    };
  }

  const dateInfo = resolveDashboardDates(req.query || {});

  switch (roleType) {
    case "SUPER_ADMIN":
      return await getSuperAdminDashboard(dateInfo);
    case "ORG_ADMIN":
      return await getOrganizationAdminDashboard({ user, dateInfo });
    case "EMPLOYEE":
      return await getEmployeeDashboard({ user, dateInfo });
    case "CLIENT":
      return await getClientDashboard({ user, dateInfo });
    default:
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid dashboard role mapping.",
      };
  }
};

/**
 * 1. SUPER ADMIN DASHBOARD SERVICE
 */
export const getSuperAdminDashboard = async (dateInfo = {}) => {
  const { fromDate, toDate, isFiltered } = dateInfo;

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  const monthNextDay = new Date(monthEnd.getTime() + 1);

  const expiringFilter = isFiltered
    ? buildDateFieldFilter("endDate", dateInfo)
    : { endDate: { gte: monthStart, lt: monthNextDay } };

  const newTenantFilter = isFiltered
    ? buildDateFieldFilter("createdAt", dateInfo)
    : { createdAt: { gte: monthStart, lt: monthNextDay } };

  const [
    totalTenants,
    totalOrganizations,
    totalUsers,
    totalSubscriptions,
    activeSubscriptions,
    subscriptionsExpiringThisMonth,
    expiredSubscriptions,
    completedPaymentsList,
    failedPaymentsCount,
    pendingPaymentsCount,
    refundsAggregate,
    recentPayments,
    recentRenewals,
    thisMonthNewTenantCount,
  ] = await Promise.all([
    // Total tenants
    prisma.tenant.count({
      where: { deletedAt: null, ...buildDateFieldFilter("createdAt", dateInfo) },
    }),

    // Total organizations
    prisma.organization.count({
      where: { deletedAt: null, ...buildDateFieldFilter("createdAt", dateInfo) },
    }),

    // Total users
    prisma.user.count({
      where: { deletedAt: null, ...buildDateFieldFilter("createdAt", dateInfo) },
    }),

    // Total subscriptions
    prisma.subscription.count({
      where: { deletedAt: null, ...buildDateFieldFilter("createdAt", dateInfo) },
    }),

    // Active subscriptions
    prisma.subscription.count({
      where: {
        deletedAt: null,
        status: "active",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Subscriptions expiring this month (or given date range)
    prisma.subscription.count({
      where: {
        deletedAt: null,
        status: "active",
        ...expiringFilter,
      },
    }),

    // Expired subscriptions
    prisma.subscription.count({
      where: {
        deletedAt: null,
        status: "expired",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Completed payments in date range
    prisma.payment.findMany({
      where: {
        deletedAt: null,
        status: "completed",
        ...buildDateFieldFilter("paymentDate", dateInfo),
      },
      select: {
        amount: true,
        totalAmount: true,
      },
    }),

    // Failed payments count in date range
    prisma.payment.count({
      where: {
        deletedAt: null,
        status: "failed",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Pending payments count in date range
    prisma.payment.count({
      where: {
        deletedAt: null,
        status: "pending",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Completed refunds in date range for net revenue
    prisma.refund.aggregate({
      _sum: { amount: true },
      where: {
        deletedAt: null,
        status: "completed",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Recent payments (top 5)
    prisma.payment.findMany({
      where: {
        deletedAt: null,
        status: "completed",
        ...buildDateFieldFilter("paymentDate", dateInfo),
      },
      select: {
        id: true,
        amount: true,
        totalAmount: true,
        status: true,
        paymentMethod: true,
        paymentDate: true,
        createdAt: true,
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { paymentDate: "desc" },
      take: 5,
    }),

    // Recent renewals count in date range
    prisma.renewHistory.count({
      where: {
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // New tenant count in date range
    prisma.tenant.count({
      where: {
        deletedAt: null,
        ...newTenantFilter,
      },
    }),
  ]);

  // Calculate gross revenue from completed payments
  let grossRevenue = 0;
  completedPaymentsList.forEach((p) => {
    grossRevenue += Number(p.totalAmount || p.amount || 0);
  });
  grossRevenue = Number(grossRevenue.toFixed(2));

  const totalRefunds = Number(refundsAggregate._sum?.amount || 0);
  const netRevenue = Number((grossRevenue - totalRefunds).toFixed(2));

  const formattedRecentPayments = recentPayments.map((p) => ({
    id: p.id,
    amount: Number(p.totalAmount || p.amount || 0),
    status: p.status,
    paymentMethod: p.paymentMethod,
    paymentDate: p.paymentDate || p.createdAt,
    organizationName: p.organization?.name || "N/A",
  }));

  return {
    role: "SUPER_ADMIN",
    dateRange: {
      fromDate: fromDate || null,
      toDate: toDate || null,
      isFiltered: Boolean(isFiltered),
    },
    totalTenants,
    totalOrganizations,
    totalUsers,
    totalSubscriptions,
    activeSubscriptions,
    subscriptionsExpiringThisMonth,
    expiredSubscriptions,
    revenue: grossRevenue,
    completedPayments: completedPaymentsList.length,
    failedPayments: failedPaymentsCount,
    pendingPayments: pendingPaymentsCount,
    netRevenue,
    tenantCount: totalTenants,
    recentPayments: formattedRecentPayments,
    recentRenewals,
    thisMonthNewTenantCount,
  };
};

/**
 * 2. ORGANIZATION ADMIN DASHBOARD SERVICE
 */
export const getOrganizationAdminDashboard = async ({ user, dateInfo = {} }) => {
  const organizationId = user.organizationId;
  const { fromDate, toDate, isFiltered } = dateInfo;
  const now = new Date();

  const [
    totalCases,
    activeCases,
    closedCases,
    totalEmployees,
    activeEmployees,
    totalClients,
    totalTasks,
    pendingTasks,
    activeTasks,
    completedTasks,
    overdueTasks,
    totalAppointments,
    pendingAppointments,
    upcomingAppointments,
    totalCaseDocuments,
    upcomingHearings,
    recentActivities,
  ] = await Promise.all([
    // Total cases
    prisma.case.count({
      where: {
        organizationId,
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Active cases
    prisma.case.count({
      where: {
        organizationId,
        deletedAt: null,
        status: {
          in: ["open", "investigation", "hearing_scheduled", "in_progress", "judgement_reserved"],
        },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Closed cases
    prisma.case.count({
      where: {
        organizationId,
        deletedAt: null,
        status: { in: ["won", "lost", "closed"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Total employees
    prisma.user.count({
      where: {
        organizationId,
        deletedAt: null,
        isClient: false,
        isGlobal: false,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Active employees
    prisma.user.count({
      where: {
        organizationId,
        deletedAt: null,
        isClient: false,
        isGlobal: false,
        status: "active",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Total clients
    prisma.user.count({
      where: {
        organizationId,
        deletedAt: null,
        isClient: true,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Total tasks
    prisma.task.count({
      where: {
        organizationId,
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Pending tasks
    prisma.task.count({
      where: {
        organizationId,
        deletedAt: null,
        status: "todo",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Active tasks
    prisma.task.count({
      where: {
        organizationId,
        deletedAt: null,
        status: { in: ["todo", "in_progress", "review", "blocked"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Completed tasks
    prisma.task.count({
      where: {
        organizationId,
        deletedAt: null,
        status: "completed",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Overdue tasks
    prisma.task.count({
      where: {
        organizationId,
        deletedAt: null,
        dueDate: { lt: now },
        status: { notIn: ["completed", "cancelled"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Total appointments
    prisma.appointmentRequest.count({
      where: {
        organizationId,
        deletedAt: null,
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // Pending appointments
    prisma.appointmentRequest.count({
      where: {
        organizationId,
        deletedAt: null,
        status: "pending",
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // Upcoming appointments
    prisma.appointmentRequest.count({
      where: {
        organizationId,
        deletedAt: null,
        OR: [
          { status: { in: ["confirmed", "approved"] } },
          { appointmentDate: { gte: now } },
        ],
        status: { notIn: ["cancelled", "rejected"] },
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // Total case documents
    prisma.caseDocument.count({
      where: {
        organizationId,
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // Upcoming hearings
    prisma.caseHearing.count({
      where: {
        organizationId,
        deletedAt: null,
        hearingDate: { gte: now },
        status: { notIn: ["cancelled", "closed"] },
        ...buildDateFieldFilter("hearingDate", dateInfo),
      },
    }),

    // Recent activities (top 5 audit log entries)
    prisma.auditLog.findMany({
      where: {
        organizationId,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
      select: {
        id: true,
        action: true,
        resourceType: true,
        resourceId: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const formattedRecentActivities = recentActivities.map((act) => ({
    id: act.id,
    action: act.action,
    resourceType: act.resourceType,
    resourceId: act.resourceId,
    timestamp: act.createdAt,
    performedBy: act.user?.fullName || act.user?.email || "System",
  }));

  return {
    role: "ORGANIZATION_ADMIN",
    dateRange: {
      fromDate: fromDate || null,
      toDate: toDate || null,
      isFiltered: Boolean(isFiltered),
    },
    totalCases,
    activeCases,
    closedCases,
    totalEmployees,
    activeEmployees,
    totalClients,
    totalTasks,
    pendingTasks,
    activeTasks,
    completedTasks,
    overdueTasks,
    totalAppointments,
    pendingAppointments,
    upcomingAppointments,
    totalCaseDocuments,
    upcomingHearings,
    recentActivities: formattedRecentActivities,
  };
};

/**
 * 3. EMPLOYEE DASHBOARD SERVICE
 */
export const getEmployeeDashboard = async ({ user, dateInfo = {} }) => {
  const userId = user.id;
  const organizationId = user.organizationId;
  const { fromDate, toDate, isFiltered } = dateInfo;
  const now = new Date();

  // Employee case filter (assigned to OR case member)
  const employeeCaseWhere = {
    organizationId,
    deletedAt: null,
    OR: [
      { assignedTo: userId },
      { members: { some: { userId } } },
    ],
  };

  const [
    myCases,
    myActiveCases,
    myTasks,
    pendingTasks,
    activeTasks,
    completedTasks,
    overdueTasks,
    myAppointments,
    upcomingAppointments,
    myDocuments,
    upcomingHearings,
    nextHearingRecord,
    nextAppointmentRecord,
  ] = await Promise.all([
    // my cases
    prisma.case.count({
      where: {
        ...employeeCaseWhere,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // my active cases
    prisma.case.count({
      where: {
        ...employeeCaseWhere,
        status: {
          in: ["open", "investigation", "hearing_scheduled", "in_progress", "judgement_reserved"],
        },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // my tasks
    prisma.task.count({
      where: {
        organizationId,
        assignedToId: userId,
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // pending tasks
    prisma.task.count({
      where: {
        organizationId,
        assignedToId: userId,
        deletedAt: null,
        status: "todo",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // active tasks
    prisma.task.count({
      where: {
        organizationId,
        assignedToId: userId,
        deletedAt: null,
        status: { in: ["todo", "in_progress", "review", "blocked"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // completed tasks
    prisma.task.count({
      where: {
        organizationId,
        assignedToId: userId,
        deletedAt: null,
        status: "completed",
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // overdue tasks
    prisma.task.count({
      where: {
        organizationId,
        assignedToId: userId,
        deletedAt: null,
        dueDate: { lt: now },
        status: { notIn: ["completed", "cancelled"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // my appointments
    prisma.appointmentRequest.count({
      where: {
        lawyerId: userId,
        deletedAt: null,
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // upcoming appointments
    prisma.appointmentRequest.count({
      where: {
        lawyerId: userId,
        deletedAt: null,
        appointmentDate: { gte: now },
        status: { notIn: ["cancelled", "rejected"] },
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // my documents (uploaded by employee OR attached to employee's cases)
    prisma.caseDocument.count({
      where: {
        organizationId,
        deletedAt: null,
        OR: [
          { uploadedById: userId },
          {
            case: employeeCaseWhere,
          },
        ],
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // upcoming hearings for employee cases
    prisma.caseHearing.count({
      where: {
        organizationId,
        deletedAt: null,
        hearingDate: { gte: now },
        status: { notIn: ["cancelled", "closed"] },
        case: employeeCaseWhere,
        ...buildDateFieldFilter("hearingDate", dateInfo),
      },
    }),

    // next hearing
    prisma.caseHearing.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        hearingDate: { gte: now },
        status: { notIn: ["cancelled", "closed"] },
        case: employeeCaseWhere,
      },
      select: {
        id: true,
        hearingDate: true,
        courtName: true,
        purpose: true,
        status: true,
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
      },
      orderBy: { hearingDate: "asc" },
    }),

    // next appointment
    prisma.appointmentRequest.findFirst({
      where: {
        lawyerId: userId,
        deletedAt: null,
        appointmentDate: { gte: now },
        status: { notIn: ["cancelled", "rejected"] },
      },
      select: {
        id: true,
        appointmentDate: true,
        subject: true,
        meetingType: true,
        status: true,
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { appointmentDate: "asc" },
    }),
  ]);

  const formattedNextHearing = nextHearingRecord
    ? {
        id: nextHearingRecord.id,
        hearingDate: nextHearingRecord.hearingDate,
        courtName: nextHearingRecord.courtName,
        purpose: nextHearingRecord.purpose,
        status: nextHearingRecord.status,
        caseTitle: nextHearingRecord.case?.title || null,
        caseNumber: nextHearingRecord.case?.caseNumber || null,
      }
    : null;

  const formattedNextAppointment = nextAppointmentRecord
    ? {
        id: nextAppointmentRecord.id,
        appointmentDate: nextAppointmentRecord.appointmentDate,
        subject: nextAppointmentRecord.subject,
        meetingType: nextAppointmentRecord.meetingType,
        status: nextAppointmentRecord.status,
        clientName: nextAppointmentRecord.client?.fullName || null,
      }
    : null;

  return {
    role: "EMPLOYEE",
    dateRange: {
      fromDate: fromDate || null,
      toDate: toDate || null,
      isFiltered: Boolean(isFiltered),
    },
    myCases,
    myActiveCases,
    myTasks,
    pendingTasks,
    activeTasks,
    completedTasks,
    overdueTasks,
    myAppointments,
    upcomingAppointments,
    myDocuments,
    upcomingHearings,
    nextHearing: formattedNextHearing,
    nextAppointment: formattedNextAppointment,
  };
};

/**
 * 4. CLIENT DASHBOARD SERVICE
 */
export const getClientDashboard = async ({ user, dateInfo = {} }) => {
  const clientId = user.id;
  const { fromDate, toDate, isFiltered } = dateInfo;
  const now = new Date();

  const [
    totalCases,
    activeCases,
    closedCases,
    documentCount,
    upcomingHearings,
    nextHearingRecord,
    upcomingAppointments,
    nextAppointmentRecord,
  ] = await Promise.all([
    // total cases for client
    prisma.case.count({
      where: {
        clientId,
        deletedAt: null,
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // active cases for client
    prisma.case.count({
      where: {
        clientId,
        deletedAt: null,
        status: {
          in: ["open", "investigation", "hearing_scheduled", "in_progress", "judgement_reserved"],
        },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // closed cases for client
    prisma.case.count({
      where: {
        clientId,
        deletedAt: null,
        status: { in: ["won", "lost", "closed"] },
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // document count for client cases / uploaded by client
    prisma.caseDocument.count({
      where: {
        deletedAt: null,
        OR: [
          { uploadedById: clientId },
          { case: { clientId, deletedAt: null } },
        ],
        ...buildDateFieldFilter("createdAt", dateInfo),
      },
    }),

    // upcoming hearings for client cases
    prisma.caseHearing.count({
      where: {
        deletedAt: null,
        hearingDate: { gte: now },
        status: { notIn: ["cancelled", "closed"] },
        case: { clientId, deletedAt: null },
        ...buildDateFieldFilter("hearingDate", dateInfo),
      },
    }),

    // next hearing for client
    prisma.caseHearing.findFirst({
      where: {
        deletedAt: null,
        hearingDate: { gte: now },
        status: { notIn: ["cancelled", "closed"] },
        case: { clientId, deletedAt: null },
      },
      select: {
        id: true,
        hearingDate: true,
        courtName: true,
        purpose: true,
        status: true,
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
      },
      orderBy: { hearingDate: "asc" },
    }),

    // upcoming appointments for client
    prisma.appointmentRequest.count({
      where: {
        clientId,
        deletedAt: null,
        appointmentDate: { gte: now },
        status: { notIn: ["cancelled", "rejected"] },
        ...buildDateFieldFilter("appointmentDate", dateInfo),
      },
    }),

    // next appointment for client
    prisma.appointmentRequest.findFirst({
      where: {
        clientId,
        deletedAt: null,
        appointmentDate: { gte: now },
        status: { notIn: ["cancelled", "rejected"] },
      },
      select: {
        id: true,
        appointmentDate: true,
        subject: true,
        meetingType: true,
        status: true,
        lawyer: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { appointmentDate: "asc" },
    }),
  ]);

  const formattedNextHearing = nextHearingRecord
    ? {
        id: nextHearingRecord.id,
        hearingDate: nextHearingRecord.hearingDate,
        courtName: nextHearingRecord.courtName,
        purpose: nextHearingRecord.purpose,
        status: nextHearingRecord.status,
        caseTitle: nextHearingRecord.case?.title || null,
        caseNumber: nextHearingRecord.case?.caseNumber || null,
      }
    : null;

  const formattedNextAppointment = nextAppointmentRecord
    ? {
        id: nextAppointmentRecord.id,
        appointmentDate: nextAppointmentRecord.appointmentDate,
        subject: nextAppointmentRecord.subject,
        meetingType: nextAppointmentRecord.meetingType,
        status: nextAppointmentRecord.status,
        lawyerName: nextAppointmentRecord.lawyer?.fullName || null,
      }
    : null;

  return {
    role: "CLIENT",
    dateRange: {
      fromDate: fromDate || null,
      toDate: toDate || null,
      isFiltered: Boolean(isFiltered),
    },
    totalCases,
    activeCases,
    closedCases,
    documentCount,
    upcomingHearings,
    nextHearing: formattedNextHearing,
    upcomingAppointments,
    nextAppointment: formattedNextAppointment,
  };
};
