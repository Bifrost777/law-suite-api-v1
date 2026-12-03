import prisma from "../config/prismaClient.js";
import { HTTP_BAD_REQUEST, AUDIT_ACTIONS } from "../utils/constants.js";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


export const getCalendar = async (context) => {
  const { req } = context;

  const { start, end, user_id } = req.query;

  try {
    const organizationId = getOrganizationId(req.headers);
    const currentUserId = getUserId(req.headers);
    const role = getRole(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    if (!currentUserId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Unauthorized user.",
      };
    }

    if (!start || !end) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Start and end dates are required.",
      };
    }

    const startDate = new Date(start);
    const endDate = new Date(end);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Start and end must be valid dates.",
      };
    }

    if (startDate > endDate) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Start date cannot be greater than end date.",
      };
    }

    const currentUser = await prisma.user.findFirst({
      where: {
        id: currentUserId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        isClient: true,
      },
    });

    if (!currentUser) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }

    const isClient = currentUser.isClient === true;
    const isAdmin = role === "admin";

    let targetUserId = currentUserId;

    if (isAdmin && user_id) {
      const targetUser = await prisma.user.findFirst({
        where: {
          id: user_id,
          organizationId,
          deletedAt: null,
        },
        select: {
          id: true,
        },
      });

      if (!targetUser) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Requested user does not belong to this organization.",
        };
      }

      targetUserId = user_id;
    }

    if (!isAdmin && user_id) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Only admin users can filter calendar by user_id.",
      };
    }

    const hearingWhere = {
      organizationId,

      hearingDate: {
        gte: startDate,
        lte: endDate,
      },

      deletedAt: null,

      case: {
        deletedAt: null,
      },
    };

    if (isClient) {
      hearingWhere.case.clientId = currentUserId;
    } else {
      hearingWhere.case.assignedTo = targetUserId;
    }

    const hearings = await prisma.caseHearing.findMany({
      where: hearingWhere,

      orderBy: {
        hearingDate: "asc",
      },

      include: {
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
      },
    });

    const taskWhere = {
      organizationId,

      dueDate: {
        gte: startDate,
        lte: endDate,
      },

      deletedAt: null,
    };

    taskWhere.assignedToId = targetUserId;

    const tasks = await prisma.task.findMany({
      where: taskWhere,

      orderBy: {
        dueDate: "asc",
      },

      include: {
        assignedTo: {
          select: {
            id: true,
            fullName: true,
          },
        },

        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
      },
    });

    const appointmentWhere = {
      organizationId,

      appointmentDate: {
        gte: startDate,
        lte: endDate,
      },

      deletedAt: null,
    };

    /*
     * Client:
     *   Only appointments where current user is client.
     */
    if (isClient) {
      appointmentWhere.clientId = currentUserId;
    } else {
      /*
       * Admin / Staff:
       *   Show appointments for the target lawyer.
       */
      appointmentWhere.lawyerId = targetUserId;
    }

    const appointments = await prisma.appointmentRequest.findMany({
      where: appointmentWhere,

      orderBy: {
        appointmentDate: "asc",
      },

      include: {
        client: {
          select: {
            id: true,
            fullName: true,
          },
        },

        lawyer: {
          select: {
            id: true,
            fullName: true,
          },
        },

        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
      },
    });

    const formatDate = (date) => {
      if (!date) return null;

      const value = new Date(date);

      if (isNaN(value.getTime())) {
        return null;
      }

      return value.toISOString().split("T")[0];
    };

    const formatTime = (date) => {
      if (!date) return null;

      const value = new Date(date);

      if (isNaN(value.getTime())) {
        return null;
      }

      return value.toISOString().substring(11, 16);
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CALENDAR_VIEW,
      resourceType: "calendar",
      metadata: {
        startDate,
        endDate,
        hearingsCount: hearings.length,
        tasksCount: tasks.length,
        appointmentsCount: appointments.length,
      },
    });

    return {
      hearings: hearings.map((hearing) => ({
        id: hearing.id,
        title: "Case Hearing",
        type: "hearing",
        date: formatDate(hearing.hearingDate),
        startTime: formatTime(hearing.hearingTime),
        endTime: null,
        status: hearing.status,
        case: hearing.case
          ? {
              id: hearing.case.id,
              caseNumber: hearing.case.caseNumber,
              title: hearing.case.title,
            }
          : null,
        location:
          hearing.courtName || hearing.courtRoom || hearing.courtNumber || null,
        description: hearing.description || null,
      })),

      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.title,
        type: "task",
        task_type: task.parentTaskId ? "sub_task" : "primary",
        date: formatDate(task.dueDate),
        startTime: formatTime(task.startDate),
        endTime: formatTime(task.dueDate),
        status: task.status,
        priority: task.priority,
        case: task.case
          ? {
              id: task.case.id,
              caseNumber: task.case.caseNumber,
              title: task.case.title,
            }
          : null,
        assignedTo: task.assignedTo
          ? {
              id: task.assignedTo.id,
              name: task.assignedTo.fullName,
            }
          : null,
        description: task.description || null,
      })),
      appointments: appointments.map((appointment) => ({
        id: appointment.id,
        title: appointment.subject || "Appointment",
        type: "appointment",
        date: formatDate(appointment.appointmentDate),
        startTime: formatTime(appointment.startTime),
        endTime: formatTime(appointment.endTime),
        status: appointment.status,
        client: appointment.client
          ? {
              id: appointment.client.id,
              name: appointment.client.fullName,
            }
          : null,
        lawyer: appointment.lawyer
          ? {
              id: appointment.lawyer.id,
              name: appointment.lawyer.fullName,
            }
          : null,
        case: appointment.case
          ? {
              id: appointment.case.id,
              caseNumber: appointment.case.caseNumber,
              title: appointment.case.title,
            }
          : null,
        location: appointment.location || null,
        description: appointment.description || null,
      })),
    };
  } catch (error) {
    console.error("Error getting calendar events:", error);
    throw error;
  }
};
