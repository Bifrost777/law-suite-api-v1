import prisma from "../config/prismaClient.js";
import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND, AUDIT_ACTIONS } from "../utils/constants.js";
import { getOrganizationId, getUserId, getRole } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


const getDatesInRange = (startDate, endDate) => {
  const dates = [];
  const curr = new Date(startDate);
  const end = new Date(endDate);
  while (curr <= end) {
    dates.push(curr.toISOString().split("T")[0]);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

const calculateProductivityMetrics = async (organizationId, targetUserId, fromDateStr, toDateStr) => {
  const now = new Date();

  // Default dates: 1st of current month to current date if missing
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
  const defaultTo = now.toISOString().split("T")[0];

  const fromDate = fromDateStr || defaultFrom;
  const toDate = toDateStr || defaultTo;

  const startDate = new Date(`${fromDate}T00:00:00.000Z`);
  const endDate = new Date(`${toDate}T23:59:59.999Z`);

  // Fetch Users in Organization
  const userWhere = {
    organizationId,
    deletedAt: null,
    isClient: false,
    ...(targetUserId ? { id: targetUserId } : {}),
  };

  const users = await prisma.user.findMany({
    where: userWhere,
    select: { id: true, fullName: true, status: true, email: true },
  });

  const userIds = users.map((u) => u.id);

  // Parallel Data Retrieval
  const [
    tasks,
    timeEntries,
    closedCases,
    activeCasesCount,
    caseDocuments,
    documentVersions,
    appointments,
    auditLogs,
  ] = await Promise.all([
    prisma.task.findMany({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { assignedToId: { in: userIds } } : {}),
      },
      select: {
        id: true,
        assignedToId: true,
        status: true,
        dueDate: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
        caseId: true,
      },
    }),
    prisma.timeEntry.findMany({
      where: {
        organizationId,
        deletedAt: null,
        entryDate: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { userId: { in: userIds } } : {}),
      },
      select: {
        id: true,
        userId: true,
        hoursLogged: true,
        isBillable: true,
        entryDate: true,
        caseId: true,
      },
    }),
    prisma.case.findMany({
      where: {
        organizationId,
        deletedAt: null,
        status: "closed",
        updatedAt: { gte: startDate, lte: endDate },
        ...(targetUserId ? { OR: [{ assignedTo: targetUserId }, { createdById: targetUserId }, { closedById: targetUserId }] } : {}),
      },
      select: { id: true },
    }),
    prisma.case.count({
      where: {
        organizationId,
        deletedAt: null,
        status: { notIn: ["closed", "archived"] },
        ...(targetUserId ? { OR: [{ assignedTo: targetUserId }, { createdById: targetUserId }] } : {}),
      },
    }),
    prisma.caseDocument.findMany({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { uploadedById: { in: userIds } } : {}),
      },
      select: { id: true, uploadedById: true, caseId: true },
    }),
    prisma.documentVersion.findMany({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { uploadedById: { in: userIds } } : {}),
      },
      select: { id: true, uploadedById: true },
    }),
    prisma.appointmentRequest.findMany({
      where: {
        organizationId,
        deletedAt: null,
        appointmentDate: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { OR: [{ lawyerId: { in: userIds } }, { createdById: { in: userIds } }] } : {}),
      },
      select: { id: true, status: true, lawyerId: true, createdById: true, appointmentDate: true },
    }),
    prisma.auditLog.findMany({
      where: {
        organizationId,
        createdAt: { gte: startDate, lte: endDate },
        ...(userIds.length > 0 ? { userId: { in: userIds } } : {}),
      },
      select: { id: true, userId: true, createdAt: true },
    }),
  ]);

  // Aggregate Employees
  const totalEmployees = users.length;
  const activeEmployees = users.filter((u) => u.status === "active").length;

  // Aggregate Tasks
  const tasksAssigned = tasks.length;
  let todoCount = 0;
  let inProgressCount = 0;
  let reviewCount = 0;
  let blockedCount = 0;
  let tasksCompleted = 0;
  let cancelledCount = 0;
  let tasksOverdue = 0;
  let onTimeCompletedTasks = 0;

  for (const t of tasks) {
    if (t.status === "todo") todoCount++;
    else if (t.status === "in_progress") inProgressCount++;
    else if (t.status === "review") reviewCount++;
    else if (t.status === "blocked") blockedCount++;
    else if (t.status === "completed") {
      tasksCompleted++;
      if (!t.dueDate || !t.completedAt || new Date(t.completedAt) <= new Date(t.dueDate)) {
        onTimeCompletedTasks++;
      }
    } else if (t.status === "cancelled") {
      cancelledCount++;
    }

    if (t.status !== "completed" && t.status !== "cancelled" && t.dueDate && new Date(t.dueDate) < now) {
      tasksOverdue++;
    }
  }

  const taskCompletionRate = tasksAssigned > 0 ? Number(((tasksCompleted / tasksAssigned) * 100).toFixed(2)) : 0;
  const onTimeCompletionRate = tasksCompleted > 0 ? Number(((onTimeCompletedTasks / tasksCompleted) * 100).toFixed(2)) : 0;

  // Aggregate Time Entries
  let totalLoggedHours = 0;
  let billableHours = 0;
  let nonBillableHours = 0;

  for (const te of timeEntries) {
    const hrs = Number(te.hoursLogged || 0);
    totalLoggedHours += hrs;
    if (te.isBillable) {
      billableHours += hrs;
    } else {
      nonBillableHours += hrs;
    }
  }

  totalLoggedHours = Number(totalLoggedHours.toFixed(2));
  billableHours = Number(billableHours.toFixed(2));
  nonBillableHours = Number(nonBillableHours.toFixed(2));

  const billablePercentage = totalLoggedHours > 0 ? Number(((billableHours / totalLoggedHours) * 100).toFixed(2)) : 0;
  const averageHoursPerEmployee = activeEmployees > 0 ? Number((totalLoggedHours / activeEmployees).toFixed(2)) : 0;

  // Aggregate Cases
  const workedCaseIds = new Set();
  tasks.forEach((t) => t.caseId && workedCaseIds.add(t.caseId));
  timeEntries.forEach((te) => te.caseId && workedCaseIds.add(te.caseId));
  caseDocuments.forEach((cd) => cd.caseId && workedCaseIds.add(cd.caseId));

  const casesWorked = workedCaseIds.size;
  const casesClosed = closedCases.length;

  // Aggregate Documents
  const documentsUploaded = caseDocuments.length;
  const documentVersionsCreated = documentVersions.length;

  // Aggregate Appointments
  const totalAppointments = appointments.length;
  const completedAppointments = appointments.filter((a) => a.status === "completed").length;
  const cancelledAppointments = appointments.filter((a) => a.status === "cancelled").length;
  const noShowAppointments = appointments.filter((a) => a.status === "no_show").length;
  const appointmentCompletionRate = totalAppointments > 0 ? Number(((completedAppointments / totalAppointments) * 100).toFixed(2)) : 0;

  // Aggregate Activities
  const totalActivities = auditLogs.length;
  const activeUserSet = new Set(auditLogs.map((a) => a.userId).filter(Boolean));
  const activeUsersCount = activeUserSet.size;

  // Employee Metrics
  const employeeMetrics = users.map((u) => {
    const userTasks = tasks.filter((t) => t.assignedToId === u.id);
    const uAssigned = userTasks.length;
    const uCompleted = userTasks.filter((t) => t.status === "completed").length;
    const uCompRate = uAssigned > 0 ? Number(((uCompleted / uAssigned) * 100).toFixed(2)) : 0;
    const uOverdue = userTasks.filter((t) => t.status !== "completed" && t.status !== "cancelled" && t.dueDate && new Date(t.dueDate) < now).length;
    const uOnTimeCompleted = userTasks.filter((t) => t.status === "completed" && (!t.dueDate || !t.completedAt || new Date(t.completedAt) <= new Date(t.dueDate))).length;
    const uOnTimeRate = uCompleted > 0 ? Number(((uOnTimeCompleted / uCompleted) * 100).toFixed(2)) : 0;

    const userTime = timeEntries.filter((te) => te.userId === u.id);
    const uLoggedHrs = Number(userTime.reduce((sum, te) => sum + Number(te.hoursLogged || 0), 0).toFixed(2));
    const uBillableHrs = Number(userTime.filter((te) => te.isBillable).reduce((sum, te) => sum + Number(te.hoursLogged || 0), 0).toFixed(2));

    const uCaseIds = new Set();
    userTasks.forEach((t) => t.caseId && uCaseIds.add(t.caseId));
    userTime.forEach((te) => te.caseId && uCaseIds.add(te.caseId));
    const uCasesWorked = uCaseIds.size;

    const uDocsUploaded = caseDocuments.filter((d) => d.uploadedById === u.id).length;
    const uApptsCompleted = appointments.filter((a) => (a.lawyerId === u.id || a.createdById === u.id) && a.status === "completed").length;
    const uActivities = auditLogs.filter((a) => a.userId === u.id).length;

    // Productivity Score calculation: 40% completion, 30% on-time, 20% billable ratio, 10% activity ratio
    const taskScore = uCompRate * 0.40;
    const onTimeScore = uOnTimeRate * 0.30;
    const billableRatio = uLoggedHrs > 0 ? Math.min(100, (uBillableHrs / uLoggedHrs) * 100) : 0;
    const billableScore = billableRatio * 0.20;
    const activityRatio = Math.min(100, (uActivities / 50) * 100);
    const activityScore = activityRatio * 0.10;

    const productivityScore = Math.round(taskScore + onTimeScore + billableScore + activityScore);

    return {
      userId: u.id,
      name: u.fullName,
      tasksAssigned: uAssigned,
      tasksCompleted: uCompleted,
      completionRate: uCompRate,
      overdueTasks: uOverdue,
      onTimeRate: uOnTimeRate,
      totalLoggedHours: uLoggedHrs,
      billableHours: uBillableHrs,
      casesWorked: uCasesWorked,
      documentsUploaded: uDocsUploaded,
      appointmentsCompleted: uApptsCompleted,
      activities: uActivities,
      productivityScore,
    };
  });

  // Daily Trend Array
  const dateList = getDatesInRange(startDate, endDate);
  const trendMap = new Map();

  dateList.forEach((dateStr) => {
    trendMap.set(dateStr, {
      date: dateStr,
      tasksCompleted: 0,
      tasksOverdue: 0,
      hoursLogged: 0,
      billableHours: 0,
      activities: 0,
    });
  });

  // Populate Tasks in Trend
  tasks.forEach((t) => {
    if (t.status === "completed" && t.updatedAt) {
      const d = t.updatedAt.toISOString().split("T")[0];
      if (trendMap.has(d)) {
        trendMap.get(d).tasksCompleted++;
      }
    }
    if (t.status !== "completed" && t.status !== "cancelled" && t.dueDate && new Date(t.dueDate) < now) {
      const d = new Date(t.dueDate).toISOString().split("T")[0];
      if (trendMap.has(d)) {
        trendMap.get(d).tasksOverdue++;
      }
    }
  });

  // Populate Time Entries in Trend
  timeEntries.forEach((te) => {
    if (te.entryDate) {
      const d = te.entryDate.toISOString().split("T")[0];
      if (trendMap.has(d)) {
        const item = trendMap.get(d);
        const hrs = Number(te.hoursLogged || 0);
        item.hoursLogged = Number((item.hoursLogged + hrs).toFixed(2));
        if (te.isBillable) {
          item.billableHours = Number((item.billableHours + hrs).toFixed(2));
        }
      }
    }
  });

  // Populate Activities in Trend
  auditLogs.forEach((a) => {
    if (a.createdAt) {
      const d = a.createdAt.toISOString().split("T")[0];
      if (trendMap.has(d)) {
        trendMap.get(d).activities++;
      }
    }
  });

  const trend = Array.from(trendMap.values());

  return {
    period: {
      fromDate,
      toDate,
    },
    summary: {
      totalEmployees,
      activeEmployees,
      tasksAssigned,
      tasksCompleted,
      tasksOverdue,
      taskCompletionRate,
      totalLoggedHours,
      billableHours,
      nonBillableHours,
      casesWorked,
      casesClosed,
      documentsUploaded,
      appointmentsCompleted: completedAppointments,
      totalActivities,
    },
    taskMetrics: {
      total: tasksAssigned,
      todo: todoCount,
      inProgress: inProgressCount,
      review: reviewCount,
      blocked: blockedCount,
      completed: tasksCompleted,
      cancelled: cancelledCount,
      overdue: tasksOverdue,
      completionRate: taskCompletionRate,
      onTimeCompletionRate,
    },
    timeMetrics: {
      totalLoggedHours,
      billableHours,
      nonBillableHours,
      billablePercentage,
      averageHoursPerEmployee,
    },
    caseMetrics: {
      casesWorked,
      casesClosed,
      activeCases: activeCasesCount,
    },
    documentMetrics: {
      documentsUploaded,
      documentVersionsCreated,
    },
    appointmentMetrics: {
      total: totalAppointments,
      completed: completedAppointments,
      cancelled: cancelledAppointments,
      noShow: noShowAppointments,
      completionRate: appointmentCompletionRate,
    },
    activityMetrics: {
      totalActivities,
      activeUsers: activeUsersCount,
    },
    employeeMetrics,
    trend,
  };
};

export const getProductivityMetricsRepo = async (context) => {
  const { req } = context;
  const { fromDate, toDate, start, end, userId, user_id } = req.query;

  const organizationId = await getOrganizationId(req.headers);
  const currentUserId = await getUserId(req.headers);

  if (!organizationId) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "Organization context is required.",
    };
  }

  try {
    const role = await getRole(req.headers);
    const isAdmin = ["admin", "super-admin", "org-admin"].includes(role);

    const targetUserId = userId || user_id || (!isAdmin ? currentUserId : null);

    const fromDateStr = fromDate || start;
    const toDateStr = toDate || end;

    const data = await calculateProductivityMetrics(organizationId, targetUserId, fromDateStr, toDateStr);
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.PRODUCTIVITY_VIEW,
      resourceType: "productivity-metrics",
      metadata: { targetUserId, fromDate: fromDateStr, toDate: toDateStr },
    });
    return data;
  } catch (error) {
    console.error("Error getting productivity metrics:", error);
    throw error;
  }
};

export const getUserProductivityRepo = async (context) => {
  const { req } = context;
  const { userId } = req.params;
  const { fromDate, toDate, start, end } = req.query;

  const organizationId = await getOrganizationId(req.headers);
  const currentUserId = await getUserId(req.headers);

  if (!organizationId) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "Organization context is required.",
    };
  }

  try {
    const role = await getRole(req.headers);
    const isAdmin = ["admin", "super-admin", "org-admin"].includes(role);

    if (!isAdmin && userId !== currentUserId) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    const targetUser = await prisma.user.findFirst({
      where: { id: userId, organizationId, deletedAt: null },
      select: { id: true, fullName: true, email: true },
    });

    if (!targetUser) {
      throw { status: HTTP_NOT_FOUND, message: "User not found in organization." };
    }

    const fromDateStr = fromDate || start;
    const toDateStr = toDate || end;

    const data = await calculateProductivityMetrics(organizationId, userId, fromDateStr, toDateStr);
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.PRODUCTIVITY_VIEW,
      resourceType: "user-productivity",
      resourceId: userId,
      metadata: { fromDate: fromDateStr, toDate: toDateStr },
    });
    return data;
  } catch (error) {
    console.error("Error getting user productivity:", error);
    throw error;
  }
};
