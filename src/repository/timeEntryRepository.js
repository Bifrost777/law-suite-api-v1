import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getUserId, getRole } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


export const getTimeEntries = async (context) => {
  const { req } = context;

  try {
    let {
      page,
      size,
      sort,
      search,
      billable,
      user_id,
      from_date,
      to_date,
      start_date,
      end_date,
      case_id,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      start_time: "startTime",
      end_time: "endTime",
      duration: "duration",
      billable: "billable",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    // Super Admin / no organization
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const userId = getUserId(req.headers);

    if (!userId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Unauthorized.",
      };
    }

    const currentUser = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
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

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to access time entries.",
      };
    }

    const role = getRole(req.headers);

    const isTenantAdmin = role === "admin";

    const isEmployee = !isTenantAdmin && !isClient;

    let orderBy = {
      createdAt: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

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
      task: {
        organizationId,
        deletedAt: null,
      },
    };

    if (case_id) {
      where.task.OR = [
        { caseId: case_id },
        { parentTask: { caseId: case_id } },
        { parentTask: { parentTask: { caseId: case_id } } },
      ];
    }

    if (isEmployee) {
      where.userId = userId;
    } else if (isTenantAdmin && user_id) {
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
          status: HTTP_NOT_FOUND,
          message: "User not found in this organization.",
        };
      }

      where.userId = user_id;
    }

    const effectiveStartDate = from_date || start_date;
    const effectiveEndDate = to_date || end_date;

    if (effectiveStartDate || effectiveEndDate) {
      where.createdAt = {};

      if (effectiveStartDate) {
        const sDate = new Date(effectiveStartDate);
        if (!isNaN(sDate.getTime())) {
          where.createdAt.gte = sDate;
        }
      }

      if (effectiveEndDate) {
        const eDate = new Date(effectiveEndDate);
        if (!isNaN(eDate.getTime())) {
          if (
            typeof effectiveEndDate === "string" &&
            effectiveEndDate.trim().length === 10
          ) {
            eDate.setUTCHours(23, 59, 59, 999);
          }
          where.createdAt.lte = eDate;
        }
      }
    }

    if (billable !== undefined) {
      where.billable = billable === "true";
    }

    if (search?.trim()) {
      const trimmedSearch = search.trim();
      where.OR = [
        {
          description: {
            contains: trimmedSearch,
            mode: "insensitive",
          },
        },
        {
          task: {
            title: {
              contains: trimmedSearch,
              mode: "insensitive",
            },
          },
        },
        {
          task: {
            taskNumber: {
              contains: trimmedSearch,
              mode: "insensitive",
            },
          },
        },
        {
          task: {
            case: {
              title: {
                contains: trimmedSearch,
                mode: "insensitive",
              },
            },
          },
        },
        {
          task: {
            case: {
              caseNumber: {
                contains: trimmedSearch,
                mode: "insensitive",
              },
            },
          },
        },
        {
          user: {
            fullName: {
              contains: trimmedSearch,
              mode: "insensitive",
            },
          },
        },
      ];
    }
    const total = await prisma.taskTimeEntry.count({
      where,
    });
    const entries = await prisma.taskTimeEntry.findMany({
      where,
      orderBy,
      skip,
      take: size,

      include: {
        task: {
          select: {
            id: true,
            title: true,
            taskNumber: true,
            caseId: true,

            case: {
              select: {
                id: true,
                caseNumber: true,
                title: true,
              },
            },
          },
        },

        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
    const lastPage = Math.ceil(total / size) || 1;
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      if (sort) {
        params.set("sort", sort);
      }
      if (search?.trim()) {
        params.set("search", search.trim());
      }
      if (billable !== undefined) {
        params.set("billable", billable);
      }
      if (from_date) {
        params.set("from_date", from_date);
      }
      if (to_date) {
        params.set("to_date", to_date);
      }
      if (start_date) {
        params.set("start_date", start_date);
      }
      if (end_date) {
        params.set("end_date", end_date);
      }
      if (case_id) {
        params.set("case_id", case_id);
      }
      // Only admin's user_id filter should be
      // included in pagination URLs.
      if (isTenantAdmin && user_id) {
        params.set("user_id", user_id);
      }

      return `?${params.toString()}`;
    };
    const columns = {
      id: "ID",
      case_id: "CASE ID",
      case_number: "CASE NUMBER",
      case_title: "CASE TITLE",
      task_id: "TASK ID",
      task_title: "TASK TITLE",
      task_number: "TASK NUMBER",
      user_id: "USER ID",
      user_name: "USER NAME",
      user_email: "USER EMAIL",
      start_time: "START TIME",
      end_time: "END TIME",
      duration: "DURATION (MINUTES)",
      description: "DESCRIPTION",
      billable: "BILLABLE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    if (!entries.length) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }
    const items = entries.map((entry) => ({
      id: entry.id,

      case_id: entry.task?.case?.id || null,
      case_number: entry.task?.case?.caseNumber || null,
      case_title: entry.task?.case?.title || null,

      task_id: entry.taskId,
      task_title: entry.task?.title || null,
      task_number: entry.task?.taskNumber || null,

      user_id: entry.userId,
      user_name: entry.user?.fullName || null,
      user_email: entry.user?.email || null,

      start_time: entry.startTime,
      end_time: entry.endTime,
      duration: entry.duration,
      description: entry.description,
      billable: entry.billable,

      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_VIEW,
      resourceType: "time-entry",
      metadata: { page, size, total },
    });

    // Final response
    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },

      items,

      columns,
    };
  } catch (error) {
    console.error("Error getting overall time entries:", error);
    throw error;
  }
};

export const getTimeEntryById = async (context) => {
  const { req } = context;

  try {
    const { id } = req.params;

    if (!id) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Time entry ID is required.",
      };
    }

    const organizationId = await getOrganizationId(req.headers);

    // Super Admin / no organization
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const userId = getUserId(req.headers);

    if (!userId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Unauthorized.",
      };
    }

    const currentUser = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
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

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to access time entries.",
      };
    }

    const role = getRole(req.headers);
    const isTenantAdmin = role === "admin";
    const isEmployee = !isTenantAdmin && !isClient;

    const where = {
      id,
      task: {
        organizationId,
        deletedAt: null,
      },
    };

    if (isEmployee) {
      where.userId = userId;
    }

    const timeEntry = await prisma.taskTimeEntry.findFirst({
      where,
      include: {
        task: {
          select: {
            id: true,
            title: true,
            taskNumber: true,
            caseId: true,

            case: {
              select: {
                id: true,
                caseNumber: true,
                title: true,
              },
            },
          },
        },

        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!timeEntry) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Time entry not found.",
      };
    }

    const item = {
      id: timeEntry.id,

      case_id: timeEntry.task?.case?.id || null,
      case_number: timeEntry.task?.case?.caseNumber || null,
      case_title: timeEntry.task?.case?.title || null,

      task_id: timeEntry.taskId,
      task_title: timeEntry.task?.title || null,
      task_number: timeEntry.task?.taskNumber || null,

      user_id: timeEntry.userId,
      user_name: timeEntry.user?.fullName || null,
      user_email: timeEntry.user?.email || null,

      start_time: timeEntry.startTime,
      end_time: timeEntry.endTime,
      duration: timeEntry.duration,
      description: timeEntry.description,
      billable: timeEntry.billable,

      created_at: timeEntry.createdAt,
      updated_at: timeEntry.updatedAt,
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_VIEW,
      resourceType: "time-entry",
      metadata: { timeEntryId: id },
    });

    return item;
  } catch (error) {
    console.error("Error getting time entry by id:", error);
    throw error;
  }
};

