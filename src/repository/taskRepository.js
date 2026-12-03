import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_NOT_FOUND,
  HTTP_FORBIDDEN,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getUserId, getRole } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";
import { storageService } from "../services/storageService.js";
import { generateFolderPath } from "../utils/documentHelper.js";
import { generateTaskNumber, updateTaskProgress } from "../utils/taskHelper.js";
import { getOrganizationStorageConfig } from "../services/storageConfigService.js";
import { uploadFile, UPLOAD_BASE_DIRS } from "../utils/uploadHelper.js";
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
} from "../config/uploadConfig.js";
import { normalize, slugBuilder } from "../utils/commonUtils.js";
import {
  logHistory,
  logFieldChanges,
  TaskHistoryAction,
} from "../services/taskHistoryService.js";
import {
  createAndSendNotification,
  createAndSendBulkNotifications,
} from "../services/notificationService.js";


export const createTask = async (context) => {
  const { req } = context;
  const {
    title,
    description,
    case_id,
    category_id,
    parent_task_id,
    assigned_to,
    status,
    priority,
    progress,
    start_date,
    due_date,
    estimated_hours,
    actual_hours,
    billable,
    hourly_rate,
    estimated_cost,
    actual_cost,
    reminder_at,
    reminder_sent,
    recurrence_type,
    recurrence_rule,
    stage,
    sort_order,
    is_private,
    completed_at,
    labels,
    color,
  } = req.body;
  const uploadedFile = req.file;
  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    if (category_id) {
      const category = await prisma.taskCategory.findFirst({
        where: {
          id: category_id,
          organizationId,
        },
      });
      if (!category) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Task category not found.",
        };
      }
    }
    const storageConfig = await getOrganizationStorageConfig(organizationId);

    // Verify case belongs to organization
    if (case_id) {
      const caseData = await prisma.case.findFirst({
        where: {
          id: case_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!caseData) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Case not found.",
        };
      }
    }

    // Verify parent task
    if (parent_task_id) {
      const parentTask = await prisma.task.findFirst({
        where: {
          id: parent_task_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!parentTask) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Parent task not found.",
        };
      }
    }

    // Verify assigned user
    if (assigned_to) {
      const user = await prisma.user.findFirst({
        where: {
          id: assigned_to,
          organizationId,
          deletedAt: null,
        },
      });

      if (!user) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Assigned user not found in organization.",
        };
      }
    }

    const taskNumber = await generateTaskNumber(organizationId);

    const task = await prisma.task.create({
      data: {
        organizationId,
        taskNumber,
        title,
        description: description || null,
        caseId: case_id || null,
        categoryId: category_id || null,
        parentTaskId: parent_task_id || null,
        assignedToId: assigned_to || null,
        assignedById: assigned_to ? userId : null,
        createdById: userId,
        status: status || "todo",
        priority: priority || "medium",
        progress: progress ?? 0,
        startDate: start_date ? new Date(start_date) : null,
        dueDate: due_date ? new Date(due_date) : null,
        estimatedHours: estimated_hours ?? null,
        actualHours: actual_hours ?? null,
        billable: billable ?? false,
        hourlyRate: hourly_rate ?? null,
        estimatedCost: estimated_cost ?? null,
        actualCost: actual_cost ?? null,
        reminderAt: reminder_at ? new Date(reminder_at) : null,
        completedAt: completed_at ? new Date(completed_at) : null,
        reminderSent:
          reminder_sent === "true"
            ? true
            : reminder_sent === "false"
              ? false
              : Boolean(reminder_sent),
        recurrenceType: recurrence_type || null,
        recurrenceRule: recurrence_rule || null,
        stage: stage || null,
        sortOrder: sort_order ?? 0,
        isPrivate: is_private ?? false,
        labels: labels || [],
        color: color || null,
      },
    });

    if (uploadedFile) {
      const uploadResult = await uploadFile({
        file: uploadedFile,
        organizationId,
        storageConfig,
        baseDir: UPLOAD_BASE_DIRS.PRIVATE,
        finalDir: task.id,
      });

      await prisma.taskAttachment.create({
        data: {
          taskId: task.id,
          fileName: uploadResult.filename,
          originalName: uploadResult.originalName,
          url: uploadResult.url,
          mimeType: uploadResult.mimeType,
          fileSize: uploadResult.fileSize,
          uploadedById: userId,
        },
      });
    }
    const createdTask = await prisma.task.findUnique({
      where: {
        id: task.id,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        attachments: true,
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CREATE,
      resourceType: "task",
      resourceId: createdTask.id,
      metadata: {
        title: createdTask.title,
        status: createdTask.status,
        priority: createdTask.priority,
        assigned_to: createdTask.assignedToId,
        category_id: createdTask.category?.id ?? null,
        category_name: createdTask.category?.name ?? null,
        estimated_cost: createdTask.estimatedCost,
        actual_cost: createdTask.actualCost,
        actual_hours: createdTask.actualHours,
        completed_at: createdTask.completedAt,
        reminder_sent: createdTask.reminderSent,
      },
    });

    if (assigned_to) {
      createAndSendNotification({
        organizationId,
        recipientId: assigned_to,
        senderId: userId,
        title: "New Task Assigned",
        message: `You have been assigned task "${createdTask.title}"`,
        type: "task_assigned",
        entityType: "task",
        entityId: createdTask.id,
        metadata: {
          taskId: createdTask.id,
          taskNumber: createdTask.taskNumber,
        },
      });
    }

    // Task History
    await logHistory({
      taskId: createdTask.id,
      action: TaskHistoryAction.created,
      changedById: userId,
      newValue: {
        title: createdTask.title,
        status: createdTask.status,
        priority: createdTask.priority,
      },
    });
    return {
      id: createdTask.id,
      title: createdTask.title,
      description: createdTask.description,
      task_number: createdTask.taskNumber,
      status: createdTask.status,
      priority: createdTask.priority,
      progress: createdTask.progress,
      organization_id: createdTask.organizationId ?? null,
      case_id: createdTask.case?.id ?? null,
      case: createdTask.case?.title ?? null,
      category_id: createdTask.category?.id ?? null,
      category: createdTask.category?.name ?? null,
      category_slug: createdTask.category?.slug ?? null,
      parent_task_title: createdTask.parentTask?.title ?? null,
      parent_task: createdTask.parentTask?.id ?? null,
      assigned_to_name: createdTask.assignedTo?.fullName ?? null,
      assigned_to: createdTask.assignedTo?.id ?? null,
      assigned_by_name: createdTask.assignedBy?.fullName ?? null,
      assigned_by: createdTask.assignedBy?.id ?? null,
      created_by_name: createdTask.createdBy?.fullName ?? null,
      created_by: createdTask.createdBy?.id ?? null,
      start_date: createdTask.startDate,
      due_date: createdTask.dueDate,
      estimated_hours: createdTask.estimatedHours,
      actual_hours: createdTask.actualHours,
      completed_at: createdTask.completedAt,
      billable: createdTask.billable,
      hourly_rate: createdTask.hourlyRate,
      estimated_cost: createdTask.estimatedCost,
      actual_cost: createdTask.actualCost,
      reminder_sent: createdTask.reminderSent,
      reminder_at: createdTask.reminderAt,
      recurrence_type: createdTask.recurrenceType,
      recurrence_rule: createdTask.recurrenceRule,
      stage: createdTask.stage,
      sort_order: createdTask.sortOrder,
      is_private: createdTask.isPrivate,
      labels: createdTask.labels,
      color: createdTask.color,
      created_at: createdTask.createdAt,
      updated_at: createdTask.updatedAt,
      attachment: createdTask.attachments.length
        ? {
            id: createdTask.attachments[0].id,
            file_name: createdTask.attachments[0].fileName,
            original_name: createdTask.attachments[0].originalName,
            url: createdTask.attachments[0].url,
            mime_type: createdTask.attachments[0].mimeType,
            file_size: createdTask.attachments[0].fileSize,
            uploaded_by: createdTask.attachments[0].uploadedById,
            created_at: createdTask.attachments[0].createdAt,
          }
        : null,
    };
  } catch (error) {
    console.error("Error creating task:", error);
    throw error;
  }
};
export const getTask = async (context) => {
  const { req } = context;
  const { id } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const task = await prisma.task.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        attachments: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },

        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        assignedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },

        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }
    if (task.parentTaskId === null) {
      let { page, size, sort } = req.query;
      const sortFieldMap = {
        title: "title",
        task_number: "taskNumber",
        description: "description",
        status: "status",
        priority: "priority",
        progress: "progress",
        stage: "stage",
        start_date: "startDate",
        due_date: "dueDate",
        estimated_hours: "estimatedHours",
        billable: "billable",
        organization_id: "organizationId",
        case_id: "caseId",
        category_id: "categoryId",
        assigned_to: "assignedToId",
        created_at: "createdAt",
        updated_at: "updatedAt",
      };
      page = parseInt(page) || 1;
      size = parseInt(size) || 10;
      const skip = (page - 1) * size;
      let orderBy = { createdAt: "desc" };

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

      const total = await prisma.task.count({
        where: {
          parentTaskId: task.id,
          organizationId,
          deletedAt: null,
        },
      });

      const subtasks = await prisma.task.findMany({
        where: {
          parentTaskId: task.id,
          organizationId,
          deletedAt: null,
        },
        skip,
        take: size,
        orderBy,
        include: {
          attachments: true,
          category: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          assignedTo: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          assignedBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          case: {
            select: {
              id: true,
              title: true,
            },
          },
          parentTask: {
            select: {
              id: true,
              title: true,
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

        return `?${params.toString()}`;
      };

      const parent_task = {
        id: task.id,
        title: task.title,
        description: task.description,
        task_number: task.taskNumber,
        status: task.status,
        priority: task.priority,
        progress: task.progress,
        organization_id: task.organizationId,
        case_id: task.case?.id ?? null,
        case_name: task.case?.title ?? null,
        category_id: task.category?.id ?? null,
        category_name: task.category?.name ?? null,
        category_slug: task.category?.slug ?? null,
        assigned_to: task.assignedTo?.id ?? null,
        assigned_to_name: task.assignedTo?.fullName ?? null,
        assigned_by: task.assignedBy?.id ?? null,
        assigned_by_name: task.assignedBy?.fullName ?? null,
        created_by: task.createdBy?.id ?? null,
        created_by_name: task.createdBy?.fullName ?? null,
        start_date: task.startDate,
        due_date: task.dueDate,
        completed_at: task.completedAt,
        estimated_hours: task.estimatedHours,
        actual_hours: task.actualHours,
        billable: task.billable,
        hourly_rate: task.hourlyRate,
        estimated_cost: task.estimatedCost,
        actual_cost: task.actualCost,
        reminder_at: task.reminderAt,
        reminder_sent: task.reminderSent,
        recurrence_type: task.recurrenceType,
        recurrence_rule: task.recurrenceRule,
        stage: task.stage,
        sort_order: task.sortOrder,
        is_private: task.isPrivate,
        is_archived: task.isArchived,
        labels: task.labels,
        color: task.color,
        created_at: task.createdAt,
        updated_at: task.updatedAt,
        attachment:
          task.attachments?.length > 0
            ? {
                id: task.attachments[0].id,
                file_name: task.attachments[0].fileName,
                original_name: task.attachments[0].originalName,
                stored_name: task.attachments[0].storedName,
                url: task.attachments[0].url,
                mime_type: task.attachments[0].mimeType,
                file_size: task.attachments[0].fileSize,
                uploaded_by: task.attachments[0].uploadedById,
                created_at: task.attachments[0].createdAt,
              }
            : null,
      };
      const items = subtasks.map((subtask) => ({
        id: subtask.id,
        title: subtask.title,
        description: subtask.description,
        task_number: subtask.taskNumber,
        status: subtask.status,
        priority: subtask.priority,
        progress: subtask.progress,
        organization_id: subtask.organizationId,
        case_id: subtask.case?.id ?? null,
        case_name: subtask.case?.title ?? null,
        category_id: subtask.category?.id ?? null,
        category_name: subtask.category?.name ?? null,
        category_slug: subtask.category?.slug ?? null,
        parent_task: subtask.parentTask?.id ?? null,
        parent_task_name: subtask.parentTask?.title ?? null,
        assigned_to: subtask.assignedTo?.id ?? null,
        assigned_to_name: subtask.assignedTo?.fullName ?? null,
        assigned_by: subtask.assignedBy?.id ?? null,
        assigned_by_name: subtask.assignedBy?.fullName ?? null,
        created_by: subtask.createdBy?.id ?? null,
        created_by_name: subtask.createdBy?.fullName ?? null,
        start_date: subtask.startDate,
        due_date: subtask.dueDate,
        completed_at: subtask.completedAt,
        estimated_hours: subtask.estimatedHours,
        actual_hours: subtask.actualHours,
        billable: subtask.billable,
        hourly_rate: subtask.hourlyRate,
        estimated_cost: subtask.estimatedCost,
        actual_cost: subtask.actualCost,
        reminder_at: subtask.reminderAt,
        reminder_sent: subtask.reminderSent,
        recurrence_type: subtask.recurrenceType,
        recurrence_rule: subtask.recurrenceRule,
        stage: subtask.stage,
        sort_order: subtask.sortOrder,
        is_private: subtask.isPrivate,
        is_archived: subtask.isArchived,
        labels: subtask.labels,
        color: subtask.color,
        created_at: subtask.createdAt,
        updated_at: subtask.updatedAt,
        attachment:
          subtask.attachments?.length > 0
            ? {
                id: subtask.attachments[0].id,
                file_name: subtask.attachments[0].fileName,
                original_name: subtask.attachments[0].originalName,
                stored_name: subtask.attachments[0].storedName,
                url: subtask.attachments[0].url,
                mime_type: subtask.attachments[0].mimeType,
                file_size: subtask.attachments[0].fileSize,
                uploaded_by: subtask.attachments[0].uploadedById,
                created_at: subtask.attachments[0].createdAt,
              }
            : null,
      }));
      const columns = {
        id: "ID",
        title: "TITLE",
        description: "DESCRIPTION",
        task_number: "TASK NUMBER",
        status: "STATUS",
        priority: "PRIORITY",
        progress: "PROGRESS",
        organization_id: "ORGANIZATION ID",
        case_id: "CASE ID",
        case_name: "CASE NAME",
        category_id: "CATEGORY ID",
        category_name: "CATEGORY NAME",
        category_slug: "CATEGORY SLUG",
        parent_task: "PARENT TASK ID",
        parent_task_name: "PARENT TASK NAME",
        assigned_to: "ASSIGNED TO",
        assigned_to_name: "ASSIGNED TO NAME",
        assigned_by: "ASSIGNED BY",
        assigned_by_name: "ASSIGNED BY NAME",
        created_by: "CREATED BY",
        created_by_name: "CREATED BY NAME",
        start_date: "START DATE",
        due_date: "DUE DATE",
        completed_at: "COMPLETED AT",
        estimated_hours: "ESTIMATED HOURS",
        actual_hours: "ACTUAL HOURS",
        billable: "BILLABLE",
        hourly_rate: "HOURLY RATE",
        estimated_cost: "ESTIMATED COST",
        actual_cost: "ACTUAL COST",
        reminder_at: "REMINDER AT",
        reminder_sent: "REMINDER SENT",
        recurrence_type: "RECURRENCE TYPE",
        recurrence_rule: "RECURRENCE RULE",
        stage: "STAGE",
        sort_order: "SORT ORDER",
        is_private: "PRIVATE",
        is_archived: "ARCHIVED",
        labels: "LABELS",
        color: "COLOR",
        created_at: "CREATED AT",
        updated_at: "UPDATED AT",
        attachment: "ATTACHMENT",
      };
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
          next_page_url: page < lastPage ? buildQuery(page + 1) : null,
          prev_page_url: page > 1 ? buildQuery(page - 1) : null,
        },
        parent_task,
        items,
        columns,
      };
    }

    const taskData = {
      id: task.id,
      title: task.title,
      description: task.description,
      task_number: task.taskNumber,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      organization_id: task.organizationId,
      case_id: task.case?.id ?? null,
      category_id: task.category?.id ?? null,
      category: task.category?.name ?? null,
      category_slug: task.category?.slug ?? null,
      case: task.case?.title ?? null,
      parent_task: task.parentTask?.id ?? null,
      parent_task_name: task.parentTask?.title ?? null,
      assigned_to: task.assignedTo?.id ?? null,
      assigned_to_name: task.assignedTo?.fullName ?? null,
      assigned_by: task.assignedBy?.id ?? null,
      assigned_by_name: task.assignedBy?.fullName ?? null,
      created_by: task.createdBy?.id ?? null,
      created_by_name: task.createdBy?.fullName ?? null,
      start_date: task.startDate,
      due_date: task.dueDate,
      completed_at: task.completedAt,
      estimated_hours: task.estimatedHours,
      actual_hours: task.actualHours,
      billable: task.billable,
      hourly_rate: task.hourlyRate,
      estimated_cost: task.estimatedCost,
      actual_cost: task.actualCost,
      reminder_at: task.reminderAt,
      reminder_sent: task.reminderSent,
      recurrence_type: task.recurrenceType,
      recurrence_rule: task.recurrenceRule,
      stage: task.stage,
      sort_order: task.sortOrder,
      is_private: task.isPrivate,
      is_archived: task.isArchived,
      labels: task.labels,
      color: task.color,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      attachment:
        task.attachments?.length > 0
          ? {
              id: task.attachments[0].id,
              file_name: task.attachments[0].fileName,
              original_name: task.attachments[0].originalName,
              stored_name: task.attachments[0].storedName,
              url: task.attachments[0].url,
              mime_type: task.attachments[0].mimeType,
              file_size: task.attachments[0].fileSize,
              uploaded_by: task.attachments[0].uploadedById,
              created_at: task.attachments[0].createdAt,
            }
          : null,
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task",
      resourceId: task.id,
      metadata: { title: task.title, taskNumber: task.taskNumber },
    });

    return taskData;
  } catch (error) {
    console.error("Error getting task:", error);
    throw error;
  }
};

export const getTasks = async (context) => {
  const { req } = context;
  let {
    page,
    size,
    sort,
    status,
    priority,
    assigned_to,
    case_id,
    category_id,
    stage,
    billable,
    due_date_start,
    due_date_end,
    search,
  } = req.query || {};
  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;
    const sortFieldMap = {
      title: "title",
      task_number: "taskNumber",
      description: "description",
      status: "status",
      priority: "priority",
      progress: "progress",
      stage: "stage",
      start_date: "startDate",
      due_date: "dueDate",
      estimated_hours: "estimatedHours",
      billable: "billable",
      organization_id: "organizationId",
      case_id: "caseId",
      category_id: "categoryId",
      assigned_to: "assignedToId",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    let orderBy = { createdAt: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }
    const where = {
      organizationId,
      deletedAt: null,
      parentTaskId: null,
    };

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigned_to) where.assignedToId = assigned_to;
    if (case_id) where.caseId = case_id;
    if (category_id) where.categoryId = category_id;
    if (stage) where.stage = stage;
    if (billable !== undefined) {
      where.billable = billable === "true";
    }

    if (search) {
      where.OR = [
        {
          title: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          taskNumber: {
            contains: search,
            mode: "insensitive",
          },
        },
      ];
    }

    if (due_date_start || due_date_end) {
      where.dueDate = {};

      if (due_date_start) {
        where.dueDate.gte = new Date(due_date_start);
      }

      if (due_date_end) {
        where.dueDate.lte = new Date(due_date_end);
      }
    }
    const total = await prisma.task.count({ where });
    const records = await prisma.task.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        attachments: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            color: true,
            icon: true,
          },
        },
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (status) params.set("status", status);
      if (priority) params.set("priority", priority);
      if (assigned_to) params.set("assigned_to", assigned_to);
      if (case_id) params.set("case_id", case_id);
      if (category_id) params.set("category_id", category_id);
      if (due_date_start) params.set("due_date_start", due_date_start);
      if (due_date_end) params.set("due_date_end", due_date_end);
      if (search?.trim()) params.set("search", search.trim());
      if (stage) params.set("stage", stage);
      if (billable !== undefined) params.set("billable", billable);

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      title: "TITLE",
      description: "DESCRIPTION",
      task_number: "TASK NUMBER",
      status: "STATUS",
      priority: "PRIORITY",
      progress: "PROGRESS",
      organization_id: "ORGANIZATION ID",
      case_id: "CASE ID",
      case_name: "CASE",
      category_id: "CATEGORY ID",
      category_name: "CATEGORY",
      category_slug: "CATEGORY SLUG",
      parent_task: "PARENT TASK ID",
      parent_task_name: "PARENT TASK",
      assigned_to: "ASSIGNED TO ID",
      assigned_to_name: "ASSIGNED TO",
      assigned_by: "ASSIGNED BY ID",
      assigned_by_name: "ASSIGNED BY",
      created_by: "CREATED BY ID",
      created_by_name: "CREATED BY",
      start_date: "START DATE",
      due_date: "DUE DATE",
      completed_at: "COMPLETED AT",
      estimated_hours: "ESTIMATED HOURS",
      actual_hours: "ACTUAL HOURS",
      billable: "BILLABLE",
      hourly_rate: "HOURLY RATE",
      estimated_cost: "ESTIMATED COST",
      actual_cost: "ACTUAL COST",
      reminder_at: "REMINDER AT",
      reminder_sent: "REMINDER SENT",
      recurrence_type: "RECURRENCE TYPE",
      recurrence_rule: "RECURRENCE RULE",
      stage: "STAGE",
      sort_order: "SORT ORDER",
      is_private: "PRIVATE",
      is_archived: "ARCHIVED",
      labels: "LABELS",
      color: "COLOR",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      attachment: "ATTACHMENT",
    };

    // 8. Handle empty result
    if (!records.length) {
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
    const items = records.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      task_number: task.taskNumber,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      organization_id: task.organizationId,
      case_id: task.case?.id ?? null,
      case_name: task.case?.title ?? null,
      category_id: task.category?.id ?? null,
      category_name: task.category?.name ?? null,
      category_slug: task.category?.slug ?? null,
      parent_task: task.parentTask?.id ?? null,
      parent_task_name: task.parentTask?.title ?? null,
      assigned_to: task.assignedTo?.id ?? null,
      assigned_to_name: task.assignedTo?.fullName ?? null,
      assigned_by: task.assignedBy?.id ?? null,
      assigned_by_name: task.assignedBy?.fullName ?? null,
      created_by: task.createdBy?.id ?? null,
      created_by_name: task.createdBy?.fullName ?? null,
      start_date: task.startDate,
      due_date: task.dueDate,
      completed_at: task.completedAt,
      estimated_hours: task.estimatedHours,
      actual_hours: task.actualHours ?? null,
      billable: task.billable,
      hourly_rate: task.hourlyRate,
      estimated_cost: task.estimatedCost,
      actual_cost: task.actualCost ?? null,
      reminder_at: task.reminderAt,
      reminder_sent: task.reminderSent,
      recurrence_type: task.recurrenceType,
      recurrence_rule: task.recurrenceRule,
      stage: task.stage,
      sort_order: task.sortOrder,
      is_private: task.isPrivate,
      is_archived: task.isArchived,
      labels: task.labels,
      color: task.color,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      attachment:
        task.attachments?.length > 0
          ? {
              id: task.attachments[0].id,
              file_name: task.attachments[0].fileName,
              original_name: task.attachments[0].originalName,
              stored_name: task.attachments[0].storedName,
              url: task.attachments[0].url,
              mime_type: task.attachments[0].mimeType,
              file_size: task.attachments[0].fileSize,
              uploaded_by: task.attachments[0].uploadedById,
              created_at: task.attachments[0].createdAt,
            }
          : null,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task",
      metadata: { page, size, total },
    });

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
    console.error("Error getting tasks:", error);
    throw error;
  }
};
export const updateTask = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const {
    title,
    description,
    case_id,
    category_id,
    parent_task_id,
    assigned_to,
    status,
    priority,
    progress,
    start_date,
    due_date,
    estimated_hours,
    actual_hours,
    billable,
    hourly_rate,
    estimated_cost,
    actual_cost,
    reminder_sent,
    reminder_at,
    recurrence_type,
    recurrence_rule,
    stage,
    sort_order,
    is_private,
    completed_at,
    labels,
    color,
  } = req.body || {};

  const uploadedFile = req.file;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Validate category
    if (category_id) {
      const category = await prisma.taskCategory.findFirst({
        where: {
          id: category_id,
          organizationId,
        },
      });
      if (!category) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Task category not found.",
        };
      }
    }

    const storageConfig = await getOrganizationStorageConfig(organizationId);

    const existingTask = await prisma.task.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingTask) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    // Validate case
    if (case_id) {
      const caseData = await prisma.case.findFirst({
        where: {
          id: case_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!caseData) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Case not found.",
        };
      }
    }

    // Validate parent task
    if (parent_task_id) {
      if (parent_task_id === id) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "A task cannot be its own parent.",
        };
      }

      const parentTask = await prisma.task.findFirst({
        where: {
          id: parent_task_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!parentTask) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Parent task not found.",
        };
      }
    }

    // Validate assigned user
    if (assigned_to) {
      const user = await prisma.user.findFirst({
        where: {
          id: assigned_to,
          organizationId,
          deletedAt: null,
        },
      });

      if (!user) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Assigned user not found in organization.",
        };
      }
    }

    const updateData = {};

    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description || null;
    if (case_id !== undefined) updateData.caseId = case_id || null;
    if (category_id !== undefined) updateData.categoryId = category_id || null;
    if (parent_task_id !== undefined)
      updateData.parentTaskId = parent_task_id || null;

    if (assigned_to !== undefined) {
      updateData.assignedToId = assigned_to || null;
      updateData.assignedById = assigned_to ? userId : null;
    }

    if (status !== undefined) updateData.status = status;
    if (priority !== undefined) updateData.priority = priority;
    if (progress !== undefined) updateData.progress = progress;

    if (start_date !== undefined)
      updateData.startDate = start_date ? new Date(start_date) : null;

    if (due_date !== undefined)
      updateData.dueDate = due_date ? new Date(due_date) : null;

    if (estimated_hours !== undefined)
      updateData.estimatedHours = estimated_hours;

    if (actual_hours !== undefined) updateData.actualHours = actual_hours;

    if (completed_at !== undefined)
      updateData.completedAt = completed_at ? new Date(completed_at) : null;

    if (billable !== undefined) updateData.billable = billable;

    if (hourly_rate !== undefined) updateData.hourlyRate = hourly_rate;

    if (estimated_cost !== undefined) updateData.estimatedCost = estimated_cost;

    if (actual_cost !== undefined) updateData.actualCost = actual_cost;

    if (reminder_sent !== undefined) {
      if (reminder_sent === "true") {
        updateData.reminderSent = true;
      } else if (reminder_sent === "false") {
        updateData.reminderSent = false;
      } else {
        updateData.reminderSent = reminder_sent;
      }
    }

    if (reminder_at !== undefined)
      updateData.reminderAt = reminder_at ? new Date(reminder_at) : null;

    if (recurrence_type !== undefined)
      updateData.recurrenceType = recurrence_type || null;

    if (recurrence_rule !== undefined)
      updateData.recurrenceRule = recurrence_rule || null;

    if (stage !== undefined) updateData.stage = stage || null;

    if (sort_order !== undefined) updateData.sortOrder = sort_order;

    if (is_private !== undefined) updateData.isPrivate = is_private;

    if (labels !== undefined) {
      updateData.labels = Array.isArray(labels) ? labels : [];
    }

    if (color !== undefined) updateData.color = color || null;

    const updatedTaskRaw = await prisma.task.update({
      where: { id },
      data: updateData,
      include: {
        assignedTo: { select: { id: true, fullName: true } },
      },
    });

    if (uploadedFile) {
      const uploadResult = await uploadFile({
        file: uploadedFile,
        organizationId,
        storageConfig,
        baseDir: UPLOAD_BASE_DIRS.PRIVATE,
        finalDir: id,
      });

      await prisma.taskAttachment.create({
        data: {
          taskId: id,
          fileName: uploadResult.filename,
          originalName: uploadResult.originalName,
          url: uploadResult.url,
          mimeType: uploadResult.mimeType,
          fileSize: uploadResult.fileSize,
          uploadedById: userId,
        },
      });
    }

    const task = await prisma.task.findUnique({
      where: {
        id,
      },
      include: {
        attachments: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            color: true,
            icon: true,
          },
        },
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_UPDATE,
      resourceType: "task",
      resourceId: task.id,
      metadata: {
        title: task.title,
        status: task.status,
        priority: task.priority,
        assigned_to: task.assignedToId,
        category_id: task.category?.id ?? null,
        category_name: task.category?.name ?? null,
        estimated_cost: task.estimatedCost,
        actual_cost: task.actualCost,
        actual_hours: task.actualHours,
        completed_at: task.completedAt,
        reminder_sent: task.reminderSent,
      },
    });

    if (
      assigned_to !== undefined &&
      assigned_to &&
      assigned_to !== existingTask.assignedToId
    ) {
      createAndSendNotification({
        organizationId,
        recipientId: assigned_to,
        senderId: userId,
        title: "Task Reassigned to You",
        message: `Task "${task.title}" has been assigned to you`,
        type: "task_assigned",
        entityType: "task",
        entityId: task.id,
        metadata: { taskId: task.id, taskNumber: task.taskNumber },
      });
    } else if (
      status !== undefined &&
      status !== existingTask.status &&
      task.assignedToId
    ) {
      createAndSendNotification({
        organizationId,
        recipientId: task.assignedToId,
        senderId: userId,
        title: "Task Status Updated",
        message: `Task "${task.title}" status changed to '${task.status}'`,
        type: "task_updated",
        entityType: "task",
        entityId: task.id,
        metadata: {
          taskId: task.id,
          previousStatus: existingTask.status,
          newStatus: task.status,
        },
      });
    }

    // Task History — field-level diffing
    await logFieldChanges({
      taskId: id,
      changedById: userId,
      oldTask: existingTask,
      newTask: updatedTaskRaw,
    });

    // Track attachment upload in updateTask
    if (uploadedFile) {
      await logHistory({
        taskId: id,
        action: TaskHistoryAction.attachment_added,
        changedById: userId,
        fieldName: "attachment",
        newValue: {
          file_name: uploadedFile.originalname,
        },
      });
    }

    return {
      id: task.id,
      title: task.title,
      description: task.description,
      task_number: task.taskNumber,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      organization_id: task.organizationId ?? null,
      case_id: task.case?.id ?? null,
      case: task.case?.title ?? null,
      category_id: task.category?.id ?? null,
      category_name: task.category?.name ?? null,
      category_slug: task.category?.slug ?? null,
      category_color: task.category?.color ?? null,
      category_icon: task.category?.icon ?? null,
      parent_task: task.parentTask?.id ?? null,
      parent_task_name: task.parentTask?.title ?? null,
      assigned_to: task.assignedTo?.id ?? null,
      assigned_to_name: task.assignedTo?.fullName ?? null,
      assigned_by: task.assignedBy?.id ?? null,
      assigned_by_name: task.assignedBy?.fullName ?? null,
      created_by: task.createdBy?.id ?? null,
      created_by_name: task.createdBy?.fullName ?? null,
      start_date: task.startDate,
      due_date: task.dueDate,
      estimated_hours: task.estimatedHours,
      actual_hours: task.actualHours,
      completed_at: task.completedAt,
      billable: task.billable,
      hourly_rate: task.hourlyRate,
      estimated_cost: task.estimatedCost,
      actual_cost: task.actualCost,
      reminder_sent: task.reminderSent,
      reminder_at: task.reminderAt,
      recurrence_type: task.recurrenceType,
      recurrence_rule: task.recurrenceRule,
      stage: task.stage,
      sort_order: task.sortOrder,
      is_private: task.isPrivate,
      labels: task.labels,
      color: task.color,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      attachment: task.attachments.length
        ? {
            id: task.attachments[0].id,
            file_name: task.attachments[0].fileName,
            original_name: task.attachments[0].originalName,
            url: task.attachments[0].url,
            mime_type: task.attachments[0].mimeType,
            file_size: task.attachments[0].fileSize,
            uploaded_by: task.attachments[0].uploadedById,
            created_at: task.attachments[0].createdAt,
          }
        : null,
    };
  } catch (error) {
    console.error("Error updating task:", error);
    throw error;
  }
};
export const deleteTask = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const existingTask = await prisma.task.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        createdById: true,
      },
    });

    if (!existingTask) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    // Only creator or organization admin can delete
    const role = await getRole(req.headers);
    const isAdmin = ["admin", "org-admin"].includes(role);

    if (!isAdmin && existingTask.createdById !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only delete tasks you created.",
      };
    }

    // Check for active child tasks
    const childTaskCount = await prisma.task.count({
      where: {
        parentTaskId: id,
        organizationId,
        deletedAt: null,
      },
    });

    if (childTaskCount > 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Cannot delete this task because it has active child tasks.",
      };
    }

    // Soft delete task
    await prisma.task.update({
      where: {
        id: existingTask.id,
      },
      data: {
        deletedAt: new Date(),
      },
    });

    // Soft delete attachments (only if TaskAttachment has deletedAt)
    /*
    await prisma.taskAttachment.updateMany({
      where: {
        taskId: id,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });
    */

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_DELETE,
      resourceType: "task",
      resourceId: existingTask.id,
      metadata: {
        title: existingTask.title,
      },
    });

    // Task History
    await logHistory({
      taskId: existingTask.id,
      action: TaskHistoryAction.deleted,
      changedById: userId,
      oldValue: { title: existingTask.title },
    });

    return;
  } catch (error) {
    console.error("Error deleting task:", error);
    throw error;
  }
};

//-- task category
export const createTaskCategory = async (context) => {
  const { req } = context;
  const { name, description, color, icon } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Normalize name
    const normalizedName = normalize(name);
    // Generate slug
    const slug = slugBuilder(normalizedName);
    // Check duplicate name
    const existingName = await prisma.taskCategory.findFirst({
      where: {
        organizationId,
        name: normalizedName,
      },
    });

    if (existingName) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Task category name already exists.",
      };
    }

    // Check duplicate slug
    const existingSlug = await prisma.taskCategory.findFirst({
      where: {
        organizationId,
        slug,
      },
    });

    if (existingSlug) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Task category slug already exists.",
      };
    }

    // Create category
    const category = await prisma.taskCategory.create({
      data: {
        organizationId,
        name: normalizedName,
        slug,
        description: description || null,
        color: color || null,
        icon: icon || null,
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CATEGORY_CREATE,
      resourceType: "task_category",
      resourceId: category.id,
      metadata: {
        name: category.name,
        slug: category.slug,
      },
    });

    return {
      id: category.id,
      organization_id: category.organizationId,
      name: category.name,
      slug: category.slug,
      description: category.description,
      color: category.color,
      icon: category.icon,
      is_default: category.isDefault,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    };
  } catch (error) {
    console.error("Error creating task category:", error);
    throw error;
  }
};
export const getTaskCategories = async (context) => {
  try {
    const { req } = context;

    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      name: "name",
      slug: "slug",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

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
      organizationId,
    };

    if (search?.trim()) {
      where.OR = [
        {
          name: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          slug: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    const total = await prisma.taskCategory.count({
      where,
    });

    const categories = await prisma.taskCategory.findMany({
      where,
      skip,
      take: size,
      orderBy,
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

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      name: "NAME",
      slug: "SLUG",
      description: "DESCRIPTION",
      color: "COLOR",
      icon: "ICON",
      is_default: "DEFAULT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!categories.length) {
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

    const items = categories.map((category) => ({
      id: category.id,
      organization_id: category.organizationId,
      name: category.name,
      slug: category.slug,
      description: category.description,
      color: category.color,
      icon: category.icon,
      is_default: category.isDefault,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CATEGORY_VIEW,
      resourceType: "task-category",
      metadata: { page, size, total },
    });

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
    console.error("Error getting task categories:", error);
    throw error;
  }
};
export const getTaskCategory = async (context) => {
  const { req } = context;
  try {
    const { id } = req.params;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const category = await prisma.taskCategory.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!category) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task category not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CATEGORY_VIEW,
      resourceType: "task-category",
      resourceId: category.id,
      metadata: { name: category.name, slug: category.slug },
    });

    return {
      id: category.id,
      organization_id: category.organizationId,
      name: category.name,
      slug: category.slug,
      description: category.description,
      color: category.color,
      icon: category.icon,
      is_default: category.isDefault,
      created_at: category.createdAt,
      updated_at: category.updatedAt,
    };
  } catch (error) {
    console.error("Error getting task category:", error);
    throw error;
  }
};
export const updateTaskCategory = async (context) => {
  const { req } = context;
  const { id } = req.params;

  const { name, description, color, icon } = req.body;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const category = await prisma.taskCategory.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!category) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task category not found.",
      };
    }

    const data = {};

    if (name !== undefined) {
      const normalizedName = normalize(name);

      if (normalizedName !== category.name) {
        const slug = slugBuilder(normalizedName);

        const duplicate = await prisma.taskCategory.findFirst({
          where: {
            organizationId,
            NOT: {
              id,
            },
            OR: [
              {
                name: normalizedName,
              },
              {
                slug,
              },
            ],
          },
        });

        if (duplicate) {
          if (duplicate.name === normalizedName) {
            throw {
              status: HTTP_BAD_REQUEST,
              message: "Task category name already exists.",
            };
          }

          throw {
            status: HTTP_BAD_REQUEST,
            message: "Task category slug already exists.",
          };
        }

        data.name = normalizedName;
        data.slug = slug;
      }
    }

    if (description !== undefined) {
      data.description = description || null;
    }

    if (color !== undefined) {
      data.color = color || null;
    }

    if (icon !== undefined) {
      data.icon = icon || null;
    }

    const updatedCategory = await prisma.taskCategory.update({
      where: {
        id,
      },
      data,
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CATEGORY_UPDATE,
      resourceType: "task_category",
      resourceId: updatedCategory.id,
      metadata: {
        name: updatedCategory.name,
        slug: updatedCategory.slug,
      },
    });

    return {
      id: updatedCategory.id,
      organization_id: updatedCategory.organizationId,
      name: updatedCategory.name,
      slug: updatedCategory.slug,
      description: updatedCategory.description,
      color: updatedCategory.color,
      icon: updatedCategory.icon,
      is_default: updatedCategory.isDefault,
      created_at: updatedCategory.createdAt,
      updated_at: updatedCategory.updatedAt,
    };
  } catch (error) {
    console.error("Error updating task category:", error);
    throw error;
  }
};
export const deleteTaskCategory = async (context) => {
  const { req } = context;
  const { id } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const category = await prisma.taskCategory.findFirst({
      where: {
        id,
        organizationId,
      },
    });
    if (!category) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task category not found.",
      };
    }
    // Optional: Prevent deleting default category
    if (category.isDefault) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Default task category cannot be deleted.",
      };
    }
    await prisma.taskCategory.delete({
      where: {
        id,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CATEGORY_DELETE,
      resourceType: "task_category",
      resourceId: category.id,
      metadata: {
        name: category.name,
        slug: category.slug,
      },
    });

    return;
  } catch (error) {
    console.error("Error deleting task category:", error);
    throw error;
  }
};

//--- Task Activity
export const createTaskActivity = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  const uploadedFiles = [];
  try {
    let comments = req.body.comments || [];
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }
    if (typeof comments === "string") {
      try {
        comments = JSON.parse(comments);
      } catch {
        comments = [comments];
      }
    }

    comments = comments
      .filter(Boolean)
      .map((item) => item.trim())
      .filter(Boolean);
    const files = req.files || [];

    const storageConfig =
      files.length > 0
        ? await getOrganizationStorageConfig(organizationId)
        : null;

    for (const file of files) {
      const uploadResult = await uploadFile({
        file,
        organizationId,
        storageConfig,
        baseDir: UPLOAD_BASE_DIRS.PRIVATE,
        finalDir: `tasks/${taskId}`,
      });

      uploadedFiles.push(uploadResult);
    }
    const result = await prisma.$transaction(async (tx) => {
      const createdComments = [];

      for (const commentText of comments) {
        const comment = await tx.taskComment.create({
          data: {
            taskId,
            userId,
            comment: commentText,
          },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        });

        createdComments.push(comment);
      }
      const createdAttachments = [];

      for (let i = 0; i < uploadedFiles.length; i++) {
        const upload = uploadedFiles[i];

        const file = files[i];

        const attachment = await tx.taskAttachment.create({
          data: {
            taskId,
            fileName: upload.filename,
            originalName: file.originalname,
            url: upload.url,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: userId,
          },
        });

        createdAttachments.push(attachment);
      }
      return {
        comments: createdComments,
        attachments: createdAttachments,
      };
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CREATE,
      resourceType: "task_activity",
      resourceId: taskId,
      metadata: {
        comments: result.comments.length,
        attachments: result.attachments.length,
      },
    });

    // Task History — log each comment and attachment
    for (const comment of result.comments) {
      await logHistory({
        taskId,
        action: TaskHistoryAction.comment_added,
        changedById: userId,
        fieldName: "comment",
        newValue: { id: comment.id, comment: comment.comment },
      });
    }
    for (const attachment of result.attachments) {
      await logHistory({
        taskId,
        action: TaskHistoryAction.attachment_added,
        changedById: userId,
        fieldName: "attachment",
        newValue: {
          id: attachment.id,
          file_name: attachment.originalName || attachment.fileName,
        },
      });
    }
    return {
      task_id: taskId,
      comments: result.comments.map((comment) => ({
        id: comment.id,
        comment: comment.comment,
        created_by: {
          id: comment.user.id,
          full_name: comment.user.fullName,
        },
        created_at: comment.createdAt,
      })),

      attachments: result.attachments.map((attachment) => ({
        id: attachment.id,
        file_name: attachment.fileName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        uploaded_by_id: attachment.uploadedById,
        created_at: attachment.createdAt,
      })),
    };
  } catch (error) {
    if (uploadedFiles.length) {
      try {
        const organizationId = await getOrganizationId(req.headers);
        const storageConfig =
          await getOrganizationStorageConfig(organizationId);
        for (const uploaded of uploadedFiles) {
          const filePath = uploaded.folderPath
            ? `${uploaded.folderPath}/${uploaded.filename}`
            : uploaded.url.replace(/^.*\/uploads\//, "");
          await storageService.delete(filePath, storageConfig);
        }
      } catch (cleanErr) {
        console.error(
          "Failed to clean up files after error:",
          cleanErr.message,
        );
      }
    }
    console.error("Error creating task activity:", error);
    throw error;
  }
};
export const getTaskActivity = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  try {
    let { page, size, sort, search, type } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    const sortFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
      id: "id",
    };

    let orderBy = { createdAt: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      if (!sortFieldMap[field]) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [sortFieldMap[field]]: order,
      };
    }
    const columns = {
      id: "ID",
      type: "TYPE",
      message: "COMMENT",
      file_name: "FILE NAME",
      original_name: "ORIGINAL NAME",
      created_by: "CREATED BY",
      created_at: "CREATED AT",
    };

    const activity = [];

    if (!type || type === "comment") {
      const comments = await prisma.taskComment.findMany({
        where: {
          taskId,
          ...(search && {
            comment: {
              contains: search,
              mode: "insensitive",
            },
          }),
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      comments.forEach((comment) => {
        activity.push({
          id: comment.id,
          type: "comment",
          message: comment.comment,
          created_by: comment.user
            ? {
                id: comment.user.id,
                full_name: comment.user.fullName,
              }
            : null,
          created_at: comment.createdAt,
          updated_at: comment.updatedAt,
        });
      });
    }

    if (!type || type === "attachment") {
      const attachments = await prisma.taskAttachment.findMany({
        where: {
          taskId,
          deletedAt: null,
          ...(search && {
            OR: [
              {
                fileName: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              {
                originalName: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            ],
          }),
        },
        include: {
          uploadedBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      attachments.forEach((attachment) => {
        activity.push({
          id: attachment.id,
          type: "attachment",
          file_name: attachment.fileName,
          original_name: attachment.originalName,
          url: attachment.url,
          mime_type: attachment.mimeType,
          file_size: attachment.fileSize,
          created_by: attachment.uploadedBy
            ? {
                id: attachment.uploadedBy.id,
                full_name: attachment.uploadedBy.fullName,
              }
            : null,
          created_at: attachment.createdAt,
        });
      });
    }
    activity.sort((a, b) => {
      const field = Object.keys(orderBy)[0];
      const direction = orderBy[field];

      const aValue = new Date(a.created_at).getTime();
      const bValue = new Date(b.created_at).getTime();

      return direction === "asc" ? aValue - bValue : bValue - aValue;
    });
    const total = activity.length;
    const lastPage = Math.ceil(total / size) || 1;
    const items = activity.slice(skip, skip + size);
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search) params.set("search", search);
      if (type) params.set("type", type);

      return `?${params.toString()}`;
    };
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task-activity",
      resourceId: taskId,
      metadata: { page, size, total },
    });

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
    console.error("Error getting task activity:", error);
    throw error;
  }
};
export const updateTaskActivity = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;

  let uploadedFiles = [];

  try {
    const files = req.files || [];
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    let newComments = req.body.new_comments || [];

    if (typeof newComments === "string") {
      try {
        newComments = JSON.parse(newComments);
      } catch {
        newComments = [];
      }
    }

    if (!Array.isArray(newComments)) {
      newComments = [];
    }

    let updateComments = req.body.update_comments || [];

    if (typeof updateComments === "string") {
      try {
        updateComments = JSON.parse(updateComments);
      } catch {
        updateComments = [];
      }
    }

    if (!Array.isArray(updateComments)) {
      updateComments = [];
    }

    let removeCommentIds = req.body.remove_comment_ids || [];

    if (typeof removeCommentIds === "string") {
      try {
        removeCommentIds = JSON.parse(removeCommentIds);
      } catch {
        removeCommentIds = [removeCommentIds];
      }
    }

    if (!Array.isArray(removeCommentIds)) {
      removeCommentIds = [];
    }

    let removeAttachmentIds = req.body.remove_attachment_ids || [];

    if (typeof removeAttachmentIds === "string") {
      try {
        removeAttachmentIds = JSON.parse(removeAttachmentIds);
      } catch {
        removeAttachmentIds = [removeAttachmentIds];
      }
    }

    if (!Array.isArray(removeAttachmentIds)) {
      removeAttachmentIds = [];
    }

    if (files.length) {
      const storageConfig = await getOrganizationStorageConfig(organizationId);

      for (const file of files) {
        const uploadResult = await uploadFile({
          file,
          organizationId,
          storageConfig,
          baseDir: UPLOAD_BASE_DIRS.PRIVATE,
          finalDir: `tasks/${taskId}`,
        });

        uploadedFiles.push({
          file,
          uploadResult,
        });
      }
    }

    // Fetch attachment records to remove before starting transaction
    let attachmentsToRemove = [];
    if (removeAttachmentIds.length) {
      attachmentsToRemove = await prisma.taskAttachment.findMany({
        where: {
          id: {
            in: removeAttachmentIds,
          },
          taskId,
          deletedAt: null,
        },
      });

      if (attachmentsToRemove.length !== removeAttachmentIds.length) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "One or more attachments were not found.",
        };
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      for (const comment of updateComments) {
        if (!comment.id || !comment.comment?.trim()) continue;

        const existingComment = await tx.taskComment.findFirst({
          where: {
            id: comment.id,
            taskId,
          },
        });

        if (!existingComment) {
          throw {
            status: HTTP_NOT_FOUND,
            message: `Comment ${comment.id} not found.`,
          };
        }

        await tx.taskComment.update({
          where: {
            id: comment.id,
          },
          data: {
            comment: comment.comment.trim(),
          },
        });
      }
      const commentData = newComments
        .filter(
          (item) =>
            item && typeof item.comment === "string" && item.comment.trim(),
        )
        .map((item) => ({
          taskId,
          userId,
          comment: item.comment.trim(),
        }));

      if (commentData.length) {
        await tx.taskComment.createMany({
          data: commentData,
        });
      }

      if (removeCommentIds.length) {
        const existingComments = await tx.taskComment.findMany({
          where: {
            id: {
              in: removeCommentIds,
            },
            taskId,
          },
          select: {
            id: true,
          },
        });

        if (existingComments.length !== removeCommentIds.length) {
          throw {
            status: HTTP_NOT_FOUND,
            message: "One or more comments were not found.",
          };
        }

        await tx.taskComment.deleteMany({
          where: {
            id: {
              in: removeCommentIds,
            },
            taskId,
          },
        });
      }

      for (const uploaded of uploadedFiles) {
        await tx.taskAttachment.create({
          data: {
            taskId,
            fileName: uploaded.uploadResult.filename,
            originalName: uploaded.uploadResult.originalName,
            url: uploaded.uploadResult.url,
            mimeType: uploaded.uploadResult.mimeType,
            fileSize: uploaded.uploadResult.fileSize,
            uploadedById: userId,
          },
        });
      }

      if (removeAttachmentIds.length) {
        await tx.taskAttachment.updateMany({
          where: {
            id: {
              in: removeAttachmentIds,
            },
            taskId,
            deletedAt: null,
          },
          data: {
            deletedAt: new Date(),
          },
        });
      }

      const [comments, attachments] = await Promise.all([
        tx.taskComment.findMany({
          where: {
            taskId,
          },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        }),

        tx.taskAttachment.findMany({
          where: {
            taskId,
            deletedAt: null,
          },
          include: {
            uploadedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        }),
      ]);

      return {
        comments,
        attachments,
      };
    });

    // Delete physical files after transaction succeeds
    if (attachmentsToRemove.length) {
      const storageConfig = await getOrganizationStorageConfig(organizationId);
      for (const attachment of attachmentsToRemove) {
        try {
          const filePath = attachment.url.replace(/^.*\/uploads\//, "");
          await storageService.delete(filePath, storageConfig);
        } catch (fileErr) {
          console.error(
            `Error deleting physical file for attachment ${attachment.id}:`,
            fileErr.message,
          );
        }
      }
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_UPDATE,
      resourceType: "task_activity",
      resourceId: taskId,
      metadata: {
        comments_count: result.comments.length,
        attachments_count: result.attachments.length,
      },
    });
    return {
      task_id: taskId,
      comments_count: result.comments.length,
      attachments_count: result.attachments.length,
      comments: result.comments.map((comment) => ({
        id: comment.id,
        comment: comment.comment,
        created_by: comment.user
          ? {
              id: comment.user.id,
              full_name: comment.user.fullName,
            }
          : null,
        created_at: comment.createdAt,
        updated_at: comment.updatedAt,
      })),

      attachments: result.attachments.map((attachment) => ({
        id: attachment.id,
        file_name: attachment.fileName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        uploaded_by: attachment.uploadedBy
          ? {
              id: attachment.uploadedBy.id,
              full_name: attachment.uploadedBy.fullName,
            }
          : null,
        created_at: attachment.createdAt,
      })),
    };
  } catch (error) {
    if (uploadedFiles.length) {
      try {
        const organizationId = await getOrganizationId(req.headers);
        const storageConfig =
          await getOrganizationStorageConfig(organizationId);
        for (const uploaded of uploadedFiles) {
          const filePath = uploaded.uploadResult.folderPath
            ? `${uploaded.uploadResult.folderPath}/${uploaded.uploadResult.filename}`
            : uploaded.uploadResult.url.replace(/^.*\/uploads\//, "");
          await storageService.delete(filePath, storageConfig);
        }
      } catch (cleanErr) {
        console.error(
          "Failed to clean up uploaded files after error:",
          cleanErr.message,
        );
      }
    }
    console.error("Error updating task activity:", error);
    throw error;
  }
};
export const deleteTaskActivity = async (context) => {
  const { req } = context;

  const { id: taskId } = req.params;

  const { comment_ids = [], attachment_ids = [] } = req.body;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    // Fetch attachment records before updating DB
    let attachments = [];
    if (attachment_ids.length) {
      attachments = await prisma.taskAttachment.findMany({
        where: {
          id: {
            in: attachment_ids,
          },
          taskId,
          deletedAt: null,
        },
      });

      if (attachments.length !== attachment_ids.length) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "One or more attachments were not found.",
        };
      }
    }

    await prisma.$transaction(async (tx) => {
      if (comment_ids.length) {
        const existingComments = await tx.taskComment.findMany({
          where: {
            id: {
              in: comment_ids,
            },
            taskId,
          },
          select: {
            id: true,
          },
        });

        if (existingComments.length !== comment_ids.length) {
          throw {
            status: HTTP_NOT_FOUND,
            message: "One or more comments were not found.",
          };
        }

        await tx.taskComment.deleteMany({
          where: {
            id: {
              in: comment_ids,
            },
            taskId,
          },
        });
      }

      if (attachment_ids.length) {
        await tx.taskAttachment.updateMany({
          where: {
            id: {
              in: attachment_ids,
            },
            taskId,
            deletedAt: null,
          },
          data: {
            deletedAt: new Date(),
          },
        });
      }
    });

    // Remove physical files
    if (attachments.length) {
      const storageConfig = await getOrganizationStorageConfig(organizationId);
      for (const attachment of attachments) {
        try {
          const filePath = attachment.url.replace(/^.*\/uploads\//, "");
          await storageService.delete(filePath, storageConfig);
        } catch (err) {
          console.error(
            `Failed to delete file: ${attachment.url}`,
            err.message,
          );
        }
      }
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_DELETE,
      resourceType: "task_activity",
      resourceId: taskId,
      metadata: {
        deleted_comments: comment_ids.length,
        deleted_attachments: attachment_ids.length,
      },
    });

    // Task History — log attachment removals
    for (const att of attachments) {
      await logHistory({
        taskId,
        action: TaskHistoryAction.attachment_removed,
        changedById: userId,
        fieldName: "attachment",
        oldValue: {
          id: att.id,
          file_name: att.originalName || att.fileName,
        },
      });
    }

    return {
      deleted_comments: comment_ids.length,
      deleted_attachments: attachment_ids.length,
    };
  } catch (error) {
    console.error("Error deleting task activity:", error);
    throw error;
  }
};

// --- Task Notes
// Create Task Note
export const createTaskNote = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  const { title, content } = req.body;

  try {
    const files = req.files || [];
    let comments = req.body.comments || [];

    if (!Array.isArray(comments)) {
      comments = [comments];
    }

    comments = comments
      .map((c) => (typeof c === "string" ? c.trim() : ""))
      .filter(Boolean);

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    const storageConfig =
      files.length > 0
        ? await getOrganizationStorageConfig(organizationId)
        : null;

    const result = await prisma.$transaction(async (tx) => {
      // Create note
      const note = await tx.taskNote.create({
        data: {
          taskId,
          organizationId,
          title: title || null,
          content,
          createdById: userId,
        },
      });

      // =============================
      // Attachments
      // =============================
      const attachmentResponse = [];

      for (const file of files) {
        const uploadResult = await uploadFile({
          file,
          organizationId,
          storageConfig,
          baseDir: UPLOAD_BASE_DIRS.PRIVATE,
          finalDir: `tasks/${taskId}/notes/${note.id}`,
        });

        const attachment = await tx.taskNoteAttachment.create({
          data: {
            taskNoteId: note.id,
            fileName: file.originalname,
            storedName: uploadResult.filename,
            originalName: file.originalname,
            url: uploadResult.url,
            mimeType: file.mimetype,
            fileSize: file.size,
            createdById: userId,
          },
        });

        attachmentResponse.push({
          id: attachment.id,
          task_note_id: attachment.taskNoteId,
          file_name: attachment.fileName,
          stored_name: attachment.storedName,
          original_name: attachment.originalName,
          url: attachment.url,
          mime_type: attachment.mimeType,
          file_size: attachment.fileSize,
          created_by_id: attachment.createdById,
          created_at: attachment.createdAt,
        });
      }

      // =============================
      // Comments
      // =============================
      const commentResponse = [];

      for (const commentText of comments) {
        const comment = await tx.taskNoteComment.create({
          data: {
            taskNoteId: note.id,
            organizationId,
            content: commentText,
            createdById: userId,
          },
          include: {
            createdBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        });

        commentResponse.push({
          id: comment.id,
          content: comment.content,
          created_by: comment.createdBy
            ? {
                id: comment.createdBy.id,
                full_name: comment.createdBy.fullName,
              }
            : null,
          created_at: comment.createdAt,
          updated_at: comment.updatedAt,
        });
      }

      // =============================
      // Get created note
      // =============================
      const createdNote = await tx.taskNote.findUnique({
        where: {
          id: note.id,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      return {
        note: createdNote,
        attachments: attachmentResponse,
        comments: commentResponse,
      };
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_CREATE,
      resourceType: "task_note",
      resourceId: result.note.id,
      metadata: {
        taskId,
        attachmentCount: result.attachments.length,
        commentCount: result.comments.length,
      },
    });

    // Task History
    await logHistory({
      taskId,
      action: TaskHistoryAction.note_added,
      changedById: userId,
      fieldName: "note",
      newValue: {
        id: result.note.id,
        title: result.note.title,
      },
    });

    return {
      id: result.note.id,
      task_id: result.note.taskId,
      organization_id: result.note.organizationId,
      title: result.note.title,
      content: result.note.content,

      attachments: result.attachments,
      comments: result.comments,

      created_by: result.note.createdBy
        ? {
            id: result.note.createdBy.id,
            full_name: result.note.createdBy.fullName,
          }
        : null,

      created_at: result.note.createdAt,
      updated_at: result.note.updatedAt,
    };
  } catch (error) {
    console.error("Error creating task note:", error);
    throw error;
  }
};
// Get List of Task Notes
export const getTaskNotes = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  try {
    let { page, size, sort, search } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      title: "title",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task exists
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    let orderBy = { createdAt: "desc" };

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
      taskId,
      organizationId,
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        {
          title: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          content: {
            contains: search,
            mode: "insensitive",
          },
        },
      ];
    }

    const total = await prisma.taskNote.count({
      where,
    });

    const records = await prisma.taskNote.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        attachments: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            createdAt: "asc",
          },
        },
        comments: {
          where: {
            deletedAt: null,
          },
          include: {
            createdBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      task_id: "TASK ID",
      organization_id: "ORGANIZATION ID",
      title: "TITLE",
      content: "CONTENT",
      attachments: "ATTACHMENTS",
      comments: "COMMENTS",
      created_by: "CREATED BY",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!records.length) {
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

    const items = records.map((note) => ({
      id: note.id,
      task_id: note.taskId,
      organization_id: note.organizationId,
      title: note.title,
      content: note.content,
      attachments: note.attachments.map((attachment) => ({
        id: attachment.id,
        name: attachment.name,
        stored_name: attachment.storedName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        created_by_id: attachment.createdById,
        created_at: attachment.createdAt,
      })),
      comments: note.comments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        created_by: {
          id: comment.createdBy?.id,
          full_name: comment.createdBy?.fullName,
        },
        created_at: comment.createdAt,
        updated_at: comment.updatedAt,
      })),
      attachments_count: note.attachments.length,
      comments_count: note.comments.length,
      created_by: note.createdBy
        ? {
            id: note.createdBy.id,
            full_name: note.createdBy.fullName,
          }
        : null,

      created_at: note.createdAt,
      updated_at: note.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note",
      metadata: { taskId, page, size, total },
    });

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
    console.error("Error getting task notes:", error);
    throw error;
  }
};
export const getTaskNote = async (context) => {
  const { req } = context;
  const { id: noteId } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            taskNumber: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        attachments: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            createdAt: "asc",
          },
        },
        comments: {
          where: {
            deletedAt: null,
          },
          include: {
            createdBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });
    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note",
      resourceId: note.id,
      metadata: { taskId: note.taskId, title: note.title },
    });

    return {
      id: note.id,
      task_id: note.taskId,
      organization_id: note.organizationId,
      title: note.title,
      content: note.content,
      task: note.task
        ? {
            id: note.task.id,
            title: note.task.title,
            task_number: note.task.taskNumber,
          }
        : null,
      attachments: note.attachments.map((attachment) => ({
        id: attachment.id,
        name: attachment.name,
        stored_name: attachment.storedName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        created_by_id: attachment.createdById,
        created_at: attachment.createdAt,
      })),
      comments: note.comments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        created_by: comment.createdBy
          ? {
              id: comment.createdBy.id,
              full_name: comment.createdBy.fullName,
            }
          : null,
        created_at: comment.createdAt,
        updated_at: comment.updatedAt,
      })),
      attachments_count: note.attachments.length,
      comments_count: note.comments.length,
      created_by: note.createdBy
        ? {
            id: note.createdBy.id,
            full_name: note.createdBy.fullName,
          }
        : null,
      created_at: note.createdAt,
      updated_at: note.updatedAt,
    };
  } catch (error) {
    console.error("Error getting task note:", error);
    throw error;
  }
};

// Update Task Note
export const updateTaskNote = async (context) => {
  const { req } = context;
  const { id: noteId } = req.params;
  const { title, content } = req.body;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify note
    const existingNote = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingNote) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    const updateData = {};

    if (title !== undefined) {
      updateData.title = title || null;
    }

    if (content !== undefined) {
      updateData.content = content;
    }

    if (Object.keys(updateData).length === 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "No fields provided to update.",
      };
    }

    const updatedNote = await prisma.taskNote.update({
      where: {
        id: noteId,
      },
      data: updateData,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_UPDATE,
      resourceType: "task_note",
      resourceId: noteId,
      metadata: {
        taskId: existingNote.taskId,
      },
    });

    return {
      id: updatedNote.id,
      task_id: updatedNote.taskId,
      organization_id: updatedNote.organizationId,
      title: updatedNote.title,
      content: updatedNote.content,
      created_by: updatedNote.createdBy?.id ?? null,
      created_by_name: updatedNote.createdBy?.fullName ?? null,
      created_at: updatedNote.createdAt,
      updated_at: updatedNote.updatedAt,
    };
  } catch (error) {
    console.error("Error updating task note:", error);
    throw error;
  }
};
// Delete Task Note
export const deleteTaskNote = async (context) => {
  const { req } = context;
  const { id: noteId } = req.params;
  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.taskNote.update({
        where: {
          id: noteId,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      await tx.taskNoteAttachment.updateMany({
        where: {
          taskNoteId: noteId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      await tx.taskNoteComment.updateMany({
        where: {
          taskNoteId: noteId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_DELETE,
      resourceType: "task_note",
      resourceId: note.id,
      metadata: {
        taskId: note.taskId,
        title: note.title,
        deletedBy: userId,
      },
    });

    // Task History
    await logHistory({
      taskId: note.taskId,
      action: TaskHistoryAction.deleted,
      changedById: userId,
      fieldName: "note",
      oldValue: { id: note.id, title: note.title },
    });

    return;
  } catch (error) {
    console.error("Error deleting task note:", error);
    throw error;
  }
};
export const getTaskNoteComments = async (context) => {
  const { req } = context;
  try {
    const { id: noteId } = req.params;

    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      content: "content",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    let orderBy = { createdAt: "asc" };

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
      taskNoteId: noteId,
      organizationId,
      deletedAt: null,
    };

    if (search?.trim()) {
      where.content = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    const total = await prisma.taskNoteComment.count({ where });

    const comments = await prisma.taskNoteComment.findMany({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy,
      skip,
      take: size,
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);

      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      content: "CONTENT",
      created_by: "CREATED BY",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note-comment",
      metadata: { noteId, page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: comments.map((comment) => ({
        id: comment.id,
        task_note_id: comment.taskNoteId,
        organization_id: comment.organizationId,
        content: comment.content,
        created_by: {
          id: comment.createdBy.id,
          full_name: comment.createdBy.fullName,
        },
        created_at: comment.createdAt,
        updated_at: comment.updatedAt,
      })),
      columns,
    };
  } catch (error) {
    console.error("Error getting task note comments:", error);
    throw error;
  }
};

export const createTaskNoteComment = async (context) => {
  const { req } = context;
  try {
    const { id: noteId } = req.params;
    const { content } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    const comment = await prisma.taskNoteComment.create({
      data: {
        taskNoteId: noteId,
        organizationId,
        content,
        createdById: userId,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_CREATE,
      resourceType: "task_note_comment",
      resourceId: comment.id,
      metadata: {
        taskNoteId: noteId,
        createdBy: userId,
      },
    });

    await logHistory({
      taskId: note.taskId,
      action: TaskHistoryAction.comment_added,
      changedById: userId,
      fieldName: "comment",
      newValue: {
        id: comment.id,
        content: comment.content,
      },
    });

    return {
      id: comment.id,
      task_note_id: comment.taskNoteId,
      organization_id: comment.organizationId,
      content: comment.content,
      created_by: comment.createdBy
        ? {
            id: comment.createdBy.id,
            full_name: comment.createdBy.fullName,
          }
        : null,
      created_at: comment.createdAt,
      updated_at: comment.updatedAt,
    };
  } catch (error) {
    console.error("Error creating task note comment:", error);
    throw error;
  }
};

export const getTaskNoteCommentById = async (context) => {
  const { req } = context;
  try {
    const { id: commentId, noteId } = req.params;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const where = {
      id: commentId,
      organizationId,
      deletedAt: null,
    };

    if (noteId) {
      where.taskNoteId = noteId;
    }

    const comment = await prisma.taskNoteComment.findFirst({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!comment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Comment not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note-comment",
      resourceId: comment.id,
      metadata: { noteId: comment.taskNoteId },
    });

    return {
      id: comment.id,
      task_note_id: comment.taskNoteId,
      organization_id: comment.organizationId,
      content: comment.content,
      created_by: comment.createdBy
        ? {
            id: comment.createdBy.id,
            full_name: comment.createdBy.fullName,
          }
        : null,
      created_at: comment.createdAt,
      updated_at: comment.updatedAt,
    };
  } catch (error) {
    console.error("Error getting task note comment by ID:", error);
    throw error;
  }
};

export const updateTaskNoteComment = async (context) => {
  const { req } = context;
  try {
    const { id: commentId, noteId } = req.params;
    const { content } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const where = {
      id: commentId,
      organizationId,
      deletedAt: null,
    };

    if (noteId) {
      where.taskNoteId = noteId;
    }

    const comment = await prisma.taskNoteComment.findFirst({
      where,
      include: {
        taskNote: {
          select: {
            taskId: true,
          },
        },
      },
    });

    if (!comment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Comment not found.",
      };
    }

    const updated = await prisma.taskNoteComment.update({
      where: {
        id: commentId,
      },
      data: {
        content,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_UPDATE,
      resourceType: "task_note_comment",
      resourceId: commentId,
      metadata: {
        taskNoteId: comment.taskNoteId,
        updatedBy: userId,
      },
    });

    if (comment.taskNote?.taskId) {
      await logHistory({
        taskId: comment.taskNote.taskId,
        action: TaskHistoryAction.updated,
        changedById: userId,
        fieldName: "comment",
        oldValue: { id: comment.id, content: comment.content },
        newValue: { id: updated.id, content: updated.content },
      });
    }

    return {
      id: updated.id,
      task_note_id: updated.taskNoteId,
      organization_id: updated.organizationId,
      content: updated.content,
      created_by: updated.createdBy
        ? {
            id: updated.createdBy.id,
            full_name: updated.createdBy.fullName,
          }
        : null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
    };
  } catch (error) {
    console.error("Error updating task note comment:", error);
    throw error;
  }
};

export const deleteTaskNoteComment = async (context) => {
  const { req } = context;
  try {
    const { id: commentId, noteId } = req.params;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const where = {
      id: commentId,
      organizationId,
      deletedAt: null,
    };

    if (noteId) {
      where.taskNoteId = noteId;
    }

    const comment = await prisma.taskNoteComment.findFirst({
      where,
      include: {
        taskNote: {
          select: {
            taskId: true,
          },
        },
      },
    });

    if (!comment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Comment not found.",
      };
    }

    await prisma.taskNoteComment.update({
      where: {
        id: commentId,
      },
      data: {
        deletedAt: new Date(),
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_DELETE,
      resourceType: "task_note_comment",
      resourceId: commentId,
      metadata: {
        taskNoteId: comment.taskNoteId,
        deletedBy: userId,
      },
    });

    if (comment.taskNote?.taskId) {
      await logHistory({
        taskId: comment.taskNote.taskId,
        action: TaskHistoryAction.deleted,
        changedById: userId,
        fieldName: "comment",
        oldValue: { id: comment.id, content: comment.content },
      });
    }

    return {
      message: "Comment deleted successfully.",
    };
  } catch (error) {
    console.error("Error deleting task note comment:", error);
    throw error;
  }
};

export const getTaskNoteAttachments = async (context) => {
  const { req } = context;
  try {
    const { id: noteId } = req.params;

    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      file_name: "fileName",
      file_size: "fileSize",
      created_at: "createdAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    let orderBy = { createdAt: "desc" };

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
      taskNoteId: noteId,
      deletedAt: null,
    };

    if (search?.trim()) {
      where.fileName = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    const total = await prisma.taskNoteAttachment.count({ where });

    const attachments = await prisma.taskNoteAttachment.findMany({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy,
      skip,
      take: size,
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);

      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      file_name: "FILE NAME",
      file_size: "FILE SIZE",
      created_by: "CREATED BY",
      created_at: "CREATED AT",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note-attachment",
      metadata: { noteId, page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: attachments.map((attachment) => ({
        id: attachment.id,
        task_note_id: attachment.taskNoteId,
        file_name: attachment.fileName,
        stored_name: attachment.storedName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        created_by: attachment.createdBy
          ? {
              id: attachment.createdBy.id,
              full_name: attachment.createdBy.fullName,
            }
          : null,
        created_at: attachment.createdAt,
      })),
      columns,
    };
  } catch (error) {
    console.error("Error getting task note attachments:", error);
    throw error;
  }
};

export const getTaskNoteAttachmentById = async (context) => {
  const { req } = context;
  try {
    const { id: attachmentId, noteId } = req.params;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const where = {
      id: attachmentId,
      deletedAt: null,
    };

    if (noteId) {
      where.taskNoteId = noteId;
    }

    const attachment = await prisma.taskNoteAttachment.findFirst({
      where,
      include: {
        taskNote: {
          select: {
            organizationId: true,
            taskId: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!attachment || attachment.taskNote?.organizationId !== organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Attachment not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "task-note-attachment",
      resourceId: attachment.id,
      metadata: {
        noteId: attachment.taskNoteId,
        fileName: attachment.fileName,
      },
    });

    return {
      id: attachment.id,
      task_note_id: attachment.taskNoteId,
      file_name: attachment.fileName,
      stored_name: attachment.storedName,
      original_name: attachment.originalName,
      url: attachment.url,
      mime_type: attachment.mimeType,
      file_size: attachment.fileSize,
      created_by: attachment.createdBy
        ? {
            id: attachment.createdBy.id,
            full_name: attachment.createdBy.fullName,
          }
        : null,
      created_at: attachment.createdAt,
    };
  } catch (error) {
    console.error("Error getting task note attachment by ID:", error);
    throw error;
  }
};

export const createTaskNoteAttachments = async (context) => {
  const { req } = context;
  try {
    const { id: noteId } = req.params;
    const files = req.files || [];

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    if (!files.length) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "No files uploaded.",
      };
    }

    const note = await prisma.taskNote.findFirst({
      where: {
        id: noteId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!note) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task note not found.",
      };
    }

    const storageConfig = await getOrganizationStorageConfig(organizationId);

    const attachmentResponse = [];

    for (const file of files) {
      const uploadResult = await uploadFile({
        file,
        organizationId,
        storageConfig,
        baseDir: UPLOAD_BASE_DIRS.PRIVATE,
        finalDir: `tasks/${note.taskId}/notes/${note.id}`,
      });

      const attachment = await prisma.taskNoteAttachment.create({
        data: {
          taskNoteId: note.id,
          fileName: file.originalname,
          storedName: uploadResult.filename,
          originalName: file.originalname,
          url: uploadResult.url,
          mimeType: file.mimetype,
          fileSize: file.size,
          createdById: userId,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      attachmentResponse.push({
        id: attachment.id,
        task_note_id: attachment.taskNoteId,
        file_name: attachment.fileName,
        stored_name: attachment.storedName,
        original_name: attachment.originalName,
        url: attachment.url,
        mime_type: attachment.mimeType,
        file_size: attachment.fileSize,
        created_by: attachment.createdBy
          ? {
              id: attachment.createdBy.id,
              full_name: attachment.createdBy.fullName,
            }
          : null,
        created_at: attachment.createdAt,
      });
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_UPDATE,
      resourceType: "task_attachment",
      resourceId: noteId,
      metadata: {
        taskNoteId: noteId,
        attachmentCount: attachmentResponse.length,
        createdBy: userId,
      },
    });

    await logHistory({
      taskId: note.taskId,
      action: TaskHistoryAction.attachment_added,
      changedById: userId,
      fieldName: "attachment",
      newValue: {
        taskNoteId: note.id,
        count: attachmentResponse.length,
      },
    });

    return attachmentResponse;
  } catch (error) {
    console.error("Error creating task note attachments:", error);
    throw error;
  }
};

export const deleteTaskNoteAttachment = async (context) => {
  const { req } = context;
  try {
    const { id: attachmentId, noteId } = req.params;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const where = {
      id: attachmentId,
      deletedAt: null,
    };

    if (noteId) {
      where.taskNoteId = noteId;
    }

    const attachment = await prisma.taskNoteAttachment.findFirst({
      where,
      include: {
        taskNote: {
          select: {
            organizationId: true,
            taskId: true,
          },
        },
      },
    });

    if (!attachment || attachment.taskNote?.organizationId !== organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Attachment not found.",
      };
    }

    // Delete physical file from storage if file URL exists
    if (attachment.url) {
      try {
        const storageConfig =
          await getOrganizationStorageConfig(organizationId);
        const filePath = attachment.url.replace(/^.*\/uploads\//, "");
        await storageService.delete(filePath, storageConfig);
      } catch (fileErr) {
        console.error(
          `Error deleting physical file for task note attachment ${attachment.id}:`,
          fileErr.message,
        );
      }
    }

    // Hard delete record from database
    await prisma.taskNoteAttachment.delete({
      where: {
        id: attachmentId,
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_UPDATE,
      resourceType: "task_attachment",
      resourceId: attachmentId,
      metadata: {
        taskNoteId: attachment.taskNoteId,
        fileName: attachment.fileName,
        deletedBy: userId,
      },
    });

    if (attachment.taskNote?.taskId) {
      await logHistory({
        taskId: attachment.taskNote.taskId,
        action: TaskHistoryAction.attachment_removed,
        changedById: userId,
        fieldName: "attachment",
        oldValue: { id: attachment.id, fileName: attachment.fileName },
      });
    }

    return {
      message: "Attachment deleted successfully.",
    };
  } catch (error) {
    console.error("Error deleting task note attachment:", error);
    throw error;
  }
};

/**
 *    Task Checklist
 */
export const createTaskChecklist = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  const { title, description, due_date } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task exists and belongs to the organization
    const task = await prisma.task.findFirst({
      where: { id: taskId, organizationId, deletedAt: null },
    });
    if (!task) {
      throw { status: HTTP_NOT_FOUND, message: "Task not found." };
    }
    // Verify user is assigned to the task
    if (task.assignedToId !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You are not assigned to this task.",
      };
    }

    // Get the current max sortOrder for this task's checklists
    const maxOrder = await prisma.taskChecklist.aggregate({
      where: { taskId },
      _max: { sortOrder: true },
    });
    const nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;

    const checklist = await prisma.taskChecklist.create({
      data: {
        taskId,
        title,
        description: description || null,
        dueDate: due_date ? new Date(due_date) : null,
        createdById: userId,
        sortOrder: nextOrder,
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    // Update task progress
    const progressInfo = await updateTaskProgress(taskId);

    // Task History
    await logHistory({
      taskId,
      action: TaskHistoryAction.checklist_added,
      changedById: userId,
      fieldName: "checklist",
      newValue: {
        id: checklist.id,
        title: checklist.title,
        description: checklist.description,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_CREATE,
      resourceType: "task_checklist",
      resourceId: checklist.id,
      metadata: {
        taskId,
        title: checklist.title,
        sortOrder: checklist.sortOrder,
      },
    });

    return {
      id: checklist.id,
      task_id: checklist.taskId,
      title: checklist.title,
      description: checklist.description,
      is_completed: checklist.isCompleted,
      due_date: checklist.dueDate,
      sort_order: checklist.sortOrder,
      created_by: checklist.createdBy?.id ?? null,
      created_by_name: checklist.createdBy?.fullName ?? null,
      created_at: checklist.createdAt,
      updated_at: checklist.updatedAt,
      progress: progressInfo,
    };
  } catch (error) {
    console.error("Error creating checklist item:", error);
    throw error;
  }
};

export const getTaskChecklists = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  try {
    let { page, size, sort, search, is_completed } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      title: "title",
      due_date: "dueDate",
      sort_order: "sortOrder",
      is_completed: "isCompleted",
      created_at: "createdAt",
      updated_at: "updatedAt",
      completed_at: "completedAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task belongs to organization
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    let orderBy = { sortOrder: "asc" };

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
      taskId,
    };

    if (is_completed !== undefined) {
      where.isCompleted = is_completed === "true";
    }

    if (search?.trim()) {
      where.OR = [
        {
          title: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    const total = await prisma.taskChecklist.count({
      where,
    });

    const checklists = await prisma.taskChecklist.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        completedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    const completed = await prisma.taskChecklist.count({
      where: {
        taskId,
        isCompleted: true,
      },
    });

    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);

      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());
      if (is_completed !== undefined) params.set("is_completed", is_completed);

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      task_id: "TASK ID",
      title: "TITLE",
      description: "DESCRIPTION",
      is_completed: "COMPLETED",
      completed_by: "COMPLETED BY",
      completed_by_name: "COMPLETED BY NAME",
      completed_at: "COMPLETED AT",
      due_date: "DUE DATE",
      sort_order: "SORT ORDER",
      created_by: "CREATED BY",
      created_by_name: "CREATED BY NAME",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    const items = checklists.map((c) => ({
      id: c.id,
      task_id: c.taskId,
      title: c.title,
      description: c.description,
      is_completed: c.isCompleted,
      completed_by: c.completedBy?.id ?? null,
      completed_by_name: c.completedBy?.fullName ?? null,
      completed_at: c.completedAt,
      due_date: c.dueDate,
      sort_order: c.sortOrder,
      created_by: c.createdBy?.id ?? null,
      created_by_name: c.createdBy?.fullName ?? null,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_VIEW,
      resourceType: "task-checklist",
      metadata: { page, size, total },
    });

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
      progress: {
        total,
        completed,
        progress,
      },

      columns,
    };
  } catch (error) {
    console.error("Error getting checklist items:", error);
    throw error;
  }
};

export const getTaskChecklistById = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const checklist = await prisma.taskChecklist.findUnique({
      where: { id },
      include: {
        task: {
          select: {
            id: true,
            organizationId: true,
            deletedAt: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        completedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (
      !checklist ||
      checklist.task.organizationId !== organizationId ||
      checklist.task.deletedAt
    ) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Checklist item not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_VIEW,
      resourceType: "task-checklist",
      resourceId: checklist.id,
      metadata: { taskId: checklist.taskId, title: checklist.title },
    });

    return {
      id: checklist.id,
      task_id: checklist.taskId,
      title: checklist.title,
      description: checklist.description,
      is_completed: checklist.isCompleted,
      completed_by: checklist.completedBy?.id ?? null,
      completed_by_name: checklist.completedBy?.fullName ?? null,
      completed_at: checklist.completedAt,
      due_date: checklist.dueDate,
      sort_order: checklist.sortOrder,
      created_by: checklist.createdBy?.id ?? null,
      created_by_name: checklist.createdBy?.fullName ?? null,
      created_at: checklist.createdAt,
      updated_at: checklist.updatedAt,
    };
  } catch (error) {
    console.error("Error getting checklist item by id:", error);
    throw error;
  }
};

export const updateTaskChecklist = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { title, description, due_date } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Find checklist and verify org ownership via task
    const existing = await prisma.taskChecklist.findUnique({
      where: { id },
      include: {
        task: { select: { id: true, organizationId: true, deletedAt: true } },
      },
    });
    if (
      !existing ||
      existing.task.organizationId !== organizationId ||
      existing.task.deletedAt
    ) {
      throw { status: HTTP_NOT_FOUND, message: "Checklist item not found." };
    }

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description || null;
    if (due_date !== undefined)
      updateData.dueDate = due_date ? new Date(due_date) : null;

    const oldValue = {
      title: existing.title,
      description: existing.description,
      due_date: existing.dueDate,
    };

    const updated = await prisma.taskChecklist.update({
      where: { id },
      data: updateData,
      include: {
        createdBy: { select: { id: true, fullName: true } },
        completedBy: { select: { id: true, fullName: true } },
      },
    });

    // Task History
    await logHistory({
      taskId: existing.taskId,
      action: TaskHistoryAction.checklist_updated,
      changedById: userId,
      fieldName: "checklist",
      oldValue,
      newValue: {
        title: updated.title,
        description: updated.description,
        due_date: updated.dueDate,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_UPDATE,
      resourceType: "task_checklist",
      resourceId: updated.id,
      metadata: {
        taskId: updated.taskId,
        title: updated.title,
        changes: Object.keys(updateData),
      },
    });

    return {
      id: updated.id,
      task_id: updated.taskId,
      title: updated.title,
      description: updated.description,
      is_completed: updated.isCompleted,
      completed_by: updated.completedBy?.id ?? null,
      completed_by_name: updated.completedBy?.fullName ?? null,
      completed_at: updated.completedAt,
      due_date: updated.dueDate,
      sort_order: updated.sortOrder,
      created_by: updated.createdBy?.id ?? null,
      created_by_name: updated.createdBy?.fullName ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
    };
  } catch (error) {
    console.error("Error updating checklist item:", error);
    throw error;
  }
};

export const completeTaskChecklist = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const existing = await prisma.taskChecklist.findUnique({
      where: { id },
      include: {
        task: { select: { id: true, organizationId: true, deletedAt: true } },
      },
    });
    if (
      !existing ||
      existing.task.organizationId !== organizationId ||
      existing.task.deletedAt
    ) {
      throw { status: HTTP_NOT_FOUND, message: "Checklist item not found." };
    }

    if (existing.isCompleted) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Checklist item is already completed.",
      };
    }

    const updated = await prisma.taskChecklist.update({
      where: { id },
      data: {
        isCompleted: true,
        completedById: userId,
        completedAt: new Date(),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        completedBy: { select: { id: true, fullName: true } },
      },
    });

    // Update task progress
    const progressInfo = await updateTaskProgress(existing.taskId);

    // Task History
    await logHistory({
      taskId: existing.taskId,
      action: TaskHistoryAction.checklist_completed,
      changedById: userId,
      fieldName: "checklist",
      oldValue: { title: existing.title, isCompleted: false },
      newValue: { title: updated.title, isCompleted: true },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_COMPLETE,
      resourceType: "task_checklist",
      resourceId: updated.id,
      metadata: {
        taskId: updated.taskId,
        title: updated.title,
      },
    });

    return {
      id: updated.id,
      task_id: updated.taskId,
      title: updated.title,
      description: updated.description,
      is_completed: updated.isCompleted,
      completed_by: updated.completedBy?.id ?? null,
      completed_by_name: updated.completedBy?.fullName ?? null,
      completed_at: updated.completedAt,
      due_date: updated.dueDate,
      sort_order: updated.sortOrder,
      created_by: updated.createdBy?.id ?? null,
      created_by_name: updated.createdBy?.fullName ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
      progress: progressInfo,
    };
  } catch (error) {
    console.error("Error completing checklist item:", error);
    throw error;
  }
};

export const reopenTaskChecklist = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const existing = await prisma.taskChecklist.findUnique({
      where: { id },
      include: {
        task: { select: { id: true, organizationId: true, deletedAt: true } },
      },
    });
    if (
      !existing ||
      existing.task.organizationId !== organizationId ||
      existing.task.deletedAt
    ) {
      throw { status: HTTP_NOT_FOUND, message: "Checklist item not found." };
    }

    if (!existing.isCompleted) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Checklist item is not completed.",
      };
    }

    const updated = await prisma.taskChecklist.update({
      where: { id },
      data: {
        isCompleted: false,
        completedAt: null,
        completedById: null,
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    // Update task progress
    const progressInfo = await updateTaskProgress(existing.taskId);

    // Task History
    await logHistory({
      taskId: existing.taskId,
      action: TaskHistoryAction.checklist_reopened,
      changedById: userId,
      fieldName: "checklist",
      oldValue: { title: existing.title, isCompleted: true },
      newValue: { title: updated.title, isCompleted: false },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_REOPEN,
      resourceType: "task_checklist",
      resourceId: updated.id,
      metadata: {
        taskId: updated.taskId,
        title: updated.title,
      },
    });

    return {
      id: updated.id,
      task_id: updated.taskId,
      title: updated.title,
      description: updated.description,
      is_completed: updated.isCompleted,
      completed_by: null,
      completed_by_name: null,
      completed_at: null,
      due_date: updated.dueDate,
      sort_order: updated.sortOrder,
      created_by: updated.createdBy?.id ?? null,
      created_by_name: updated.createdBy?.fullName ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
      progress: progressInfo,
    };
  } catch (error) {
    console.error("Error reopening checklist item:", error);
    throw error;
  }
};

export const deleteTaskChecklist = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const existing = await prisma.taskChecklist.findUnique({
      where: { id },
      include: {
        task: { select: { id: true, organizationId: true, deletedAt: true } },
      },
    });
    if (
      !existing ||
      existing.task.organizationId !== organizationId ||
      existing.task.deletedAt
    ) {
      throw { status: HTTP_NOT_FOUND, message: "Checklist item not found." };
    }

    await prisma.taskChecklist.delete({ where: { id } });

    // Update task progress
    const progressInfo = await updateTaskProgress(existing.taskId);

    // Task History
    await logHistory({
      taskId: existing.taskId,
      action: TaskHistoryAction.checklist_deleted,
      changedById: userId,
      fieldName: "checklist",
      oldValue: {
        id: existing.id,
        title: existing.title,
        isCompleted: existing.isCompleted,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_DELETE,
      resourceType: "task_checklist",
      resourceId: existing.id,
      metadata: {
        taskId: existing.taskId,
        title: existing.title,
        completed: existing.isCompleted,
      },
    });

    return {
      progress: progressInfo,
    };
  } catch (error) {
    console.error("Error deleting checklist item:", error);
    throw error;
  }
};

export const reorderTaskChecklists = async (context) => {
  const { req } = context;
  const { id: checklistId } = req.params;
  const { sort_order: requestedSortOrder } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Find existing checklist item and verify org scope via task
    const existing = await prisma.taskChecklist.findUnique({
      where: { id: checklistId },
      include: {
        task: { select: { id: true, organizationId: true, deletedAt: true } },
      },
    });

    if (
      !existing ||
      existing.task.organizationId !== organizationId ||
      existing.task.deletedAt
    ) {
      throw { status: HTTP_NOT_FOUND, message: "Checklist item not found." };
    }

    const taskId = existing.taskId;
    const oldSortOrder = existing.sortOrder;

    // Get total checklist count for this task
    const totalChecklists = await prisma.taskChecklist.count({
      where: { taskId },
    });

    // Clamp requested sortOrder between 1 and totalChecklists
    const newSortOrder = Math.max(
      1,
      Math.min(requestedSortOrder, totalChecklists),
    );

    if (oldSortOrder !== newSortOrder) {
      if (newSortOrder < oldSortOrder) {
        // Moving up: Shift items in range [newSortOrder, oldSortOrder - 1] by +1
        await prisma.taskChecklist.updateMany({
          where: {
            taskId,
            sortOrder: {
              gte: newSortOrder,
              lt: oldSortOrder,
            },
          },
          data: {
            sortOrder: {
              increment: 1,
            },
          },
        });
      } else {
        // Moving down: Shift items in range [oldSortOrder + 1, newSortOrder] by -1
        await prisma.taskChecklist.updateMany({
          where: {
            taskId,
            sortOrder: {
              gt: oldSortOrder,
              lte: newSortOrder,
            },
          },
          data: {
            sortOrder: {
              decrement: 1,
            },
          },
        });
      }

      // Update target checklist item's sortOrder
      await prisma.taskChecklist.update({
        where: { id: checklistId },
        data: { sortOrder: newSortOrder },
      });
    }

    // Task History
    await logHistory({
      taskId,
      action: TaskHistoryAction.checklist_reordered,
      changedById: userId,
      fieldName: "checklist",
      newValue: {
        id: checklistId,
        old_sort_order: oldSortOrder,
        new_sort_order: newSortOrder,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_CHECKLIST_REORDER,
      resourceType: "task_checklist",
      resourceId: checklistId,
      metadata: {
        taskId,
        oldSortOrder,
        newSortOrder,
      },
    });

    // Return updated list
    const updatedChecklists = await prisma.taskChecklist.findMany({
      where: { taskId },
      orderBy: { sortOrder: "asc" },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        completedBy: { select: { id: true, fullName: true } },
      },
    });

    return {
      items: updatedChecklists.map((c) => ({
        id: c.id,
        task_id: c.taskId,
        title: c.title,
        description: c.description,
        is_completed: c.isCompleted,
        completed_by: c.completedBy?.id ?? null,
        completed_by_name: c.completedBy?.fullName ?? null,
        completed_at: c.completedAt,
        due_date: c.dueDate,
        sort_order: c.sortOrder,
        created_by: c.createdBy?.id ?? null,
        created_by_name: c.createdBy?.fullName ?? null,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      })),
    };
  } catch (error) {
    console.error("Error reordering checklist item:", error);
    throw error;
  }
};

//Task History Timeline

export const getTaskHistory = async (context) => {
  const { req } = context;
  try {
    const { id: taskId } = req.params;

    let { page, size, sort } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      created_at: "createdAt",
      action: "action",
      field_name: "fieldName",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    let orderBy = { createdAt: "desc" };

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
      taskId,
    };

    const total = await prisma.taskHistory.count({
      where,
    });

    const histories = await prisma.taskHistory.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        changedBy: {
          select: {
            id: true,
            fullName: true,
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

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      activity: "ACTIVITY",
      field_name: "FIELD NAME",
      old_value_id: "OLD VALUE ID",
      old_value_title: "OLD VALUE TITLE",
      new_value_id: "NEW VALUE ID",
      new_value_title: "NEW VALUE TITLE",
      remarks: "REMARKS",
      changed_by: "CHANGED BY",
      changed_by_name: "CHANGED BY NAME",
      created_at: "CREATED AT",
    };

    if (!histories.length) {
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
    const items = histories.map((history) => ({
      id: history.id,
      activity: history.action,
      field_name: history.fieldName,
      old_value_id: history.oldValue?.id ?? null,
      old_value_title: history.oldValue?.title ?? null,
      new_value_id: history.newValue?.id ?? null,
      new_value_title: history.newValue?.title ?? null,
      remarks: history.remarks,
      changed_by: history.changedBy?.id ?? null,
      changed_by_name: history.changedBy?.fullName ?? null,
      created_at: history.createdAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task-history",
      metadata: { taskId, page, size, total },
    });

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
    console.error("Error getting task history:", error);
    throw error;
  }
};

export const getTaskHistoryById = async (context) => {
  const { req } = context;

  try {
    const { id } = req.params;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const history = await prisma.taskHistory.findFirst({
      where: {
        id,
        task: {
          organizationId,
          deletedAt: null,
        },
      },
      include: {
        changedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!history) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task history not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task-history",
      resourceId: history.id,
      metadata: { taskId: history.taskId, action: history.action },
    });

    return {
      id: history.id,
      task_id: history.taskId,
      action: history.action,
      field_name: history.fieldName,
      old_value_id: history.oldValue?.id ?? null,
      old_value_title: history.oldValue?.title ?? null,
      new_value_id: history.newValue?.id ?? null,
      new_value_title: history.newValue?.title ?? null,
      remarks: history.remarks,
      changed_by: history.changedBy?.id ?? null,
      changed_by_name: history.changedBy?.fullName ?? null,
      created_at: history.createdAt,
    };
  } catch (error) {
    console.error("Error getting task history:", error);
    throw error;
  }
};

/* =========================================================
   Task Time Entry Repository Functions
   ========================================================= */

export const createTaskTimeEntry = async (context) => {
  const { req } = context;
  const { id: taskId } = req.params;
  const { start_time, end_time, description, billable } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task exists and belongs to the organization
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    // Calculate duration (minutes)
    let duration = null;

    if (end_time) {
      duration = Math.floor(
        (new Date(end_time) - new Date(start_time)) / 60000,
      );

      if (duration < 0) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "End time must be greater than start time.",
        };
      }
    }

    // Create time entry
    const entry = await prisma.taskTimeEntry.create({
      data: {
        taskId,
        userId,
        startTime: new Date(start_time),
        endTime: end_time ? new Date(end_time) : null,
        duration,
        description: description || null,
        billable: billable ?? false,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_CREATE,
      resourceType: "time_entry",
      resourceId: entry.id,
      metadata: {
        taskId: entry.taskId,
        userId: entry.userId,
        duration: entry.duration,
        billable: entry.billable,
      },
    });

    return {
      id: entry.id,
      task_id: entry.taskId,
      user_id: entry.userId,
      user: entry.user
        ? {
            id: entry.user.id,
            full_name: entry.user.fullName,
            email: entry.user.email,
          }
        : null,
      start_time: entry.startTime,
      end_time: entry.endTime,
      duration: entry.duration,
      description: entry.description,
      billable: entry.billable,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    };
  } catch (error) {
    console.error("Error creating task time entry:", error);
    throw error;
  }
};
export const getTaskTimeEntries = async (context) => {
  const { req } = context;
  try {
    const { id: taskId } = req.params;

    let { page, size, sort, search, billable, user_id } = req.query;

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    // Sort field mapping
    const sortFieldMap = {
      id: "id",
      start_time: "startTime",
      end_time: "endTime",
      duration: "duration",
      billable: "billable",
      created_at: "createdAt",
    };

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify task exists
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    // Order By
    let orderBy = { createdAt: "desc" };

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

    // Filters
    const where = {
      taskId,
    };

    if (user_id) {
      where.userId = user_id;
    }

    if (billable !== undefined) {
      where.billable = billable === "true";
    }

    if (search) {
      where.description = {
        contains: search,
        mode: "insensitive",
      };
    }

    // Count
    const total = await prisma.taskTimeEntry.count({
      where,
    });

    // Fetch
    const entries = await prisma.taskTimeEntry.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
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

      if (sort) params.set("sort", sort);
      if (search) params.set("search", search);
      if (billable !== undefined) params.set("billable", billable);
      if (user_id) params.set("user_id", user_id);

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      task_id: "TASK ID",
      task_title: "TASK TITLE",
      task_number: "TASK NUMBER",
      user_id: "USER ID",
      user_name: "USER NAME",
      start_time: "START TIME",
      end_time: "END TIME",
      duration: "DURATION (MINUTES)",
      description: "DESCRIPTION",
      billable: "BILLABLE",
      created_at: "CREATED AT",
      updated_at: " UPDATED AT",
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
      task_id: entry.taskId,
      task_title: task.title,
      task_number: task.taskNumber,
      user_id: entry.userId,
      user_name: entry.user.fullName,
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
    console.error("Error getting task time entries:", error);
    throw error;
  }
};
export const getTaskTimeEntry = async (context) => {
  const { req } = context;
  const { id: timeEntryId } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Verify time entry exists and belongs to the organization
    const entry = await prisma.taskTimeEntry.findUnique({
      where: {
        id: timeEntryId,
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            taskNumber: true,
            organizationId: true,
            deletedAt: true,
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

    if (
      !entry ||
      entry.task.organizationId !== organizationId ||
      entry.task.deletedAt !== null
    ) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task time entry not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_VIEW,
      resourceType: "time-entry",
      resourceId: entry.id,
      metadata: { taskId: entry.taskId, duration: entry.duration },
    });

    return {
      id: entry.id,
      task_id: entry.taskId,
      task_title: entry.task?.title || null,
      task_number: entry.task?.taskNumber || null,
      user_id: entry.userId,
      user_name: entry.user?.fullName || null,
      start_time: entry.startTime,
      end_time: entry.endTime,
      duration: entry.duration,
      description: entry.description,
      billable: entry.billable,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    };
  } catch (error) {
    console.error("Error getting task time entry:", error);
    throw error;
  }
};
export const updateTaskTimeEntry = async (context) => {
  const { req } = context;
  const { id: timeEntryId } = req.params;
  const { start_time, end_time, duration, description, billable } = req.body;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify time entry exists and belongs to the organization
    const existingEntry = await prisma.taskTimeEntry.findUnique({
      where: {
        id: timeEntryId,
      },
      include: {
        task: true,
      },
    });

    if (
      !existingEntry ||
      existingEntry.task.organizationId !== organizationId ||
      existingEntry.task.deletedAt !== null
    ) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task time entry not found.",
      };
    }

    const updateData = {};

    if (start_time !== undefined) {
      updateData.startTime = new Date(start_time);
    }

    if (end_time !== undefined) {
      updateData.endTime = end_time ? new Date(end_time) : null;
    }

    if (description !== undefined) {
      updateData.description = description || null;
    }

    if (billable !== undefined) {
      updateData.billable = billable;
    }

    // Calculate or update duration
    if (
      start_time !== undefined ||
      end_time !== undefined ||
      duration !== undefined
    ) {
      const finalStartTime = updateData.startTime || existingEntry.startTime;

      const finalEndTime =
        updateData.endTime !== undefined
          ? updateData.endTime
          : existingEntry.endTime;

      if (finalEndTime) {
        updateData.duration = Math.floor(
          (new Date(finalEndTime) - new Date(finalStartTime)) / 60000,
        );

        if (updateData.duration < 0) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: "End time must be greater than start time.",
          };
        }
      } else if (duration !== undefined) {
        updateData.duration = duration;
      }
    }

    const entry = await prisma.taskTimeEntry.update({
      where: {
        id: timeEntryId,
      },
      data: updateData,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_UPDATE,
      resourceType: "time_entry",
      resourceId: entry.id,
      metadata: {
        taskId: entry.taskId,
        duration: entry.duration,
        billable: entry.billable,
      },
    });

    return {
      id: entry.id,
      task_id: entry.taskId,
      user_id: entry.userId,
      user: entry.user
        ? {
            id: entry.user.id,
            full_name: entry.user.fullName,
            email: entry.user.email,
          }
        : null,
      start_time: entry.startTime,
      end_time: entry.endTime,
      duration: entry.duration,
      description: entry.description,
      billable: entry.billable,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
      updated_at: entry.updatedAt,
    };
  } catch (error) {
    console.error("Error updating task time entry:", error);
    throw error;
  }
};
export const deleteTaskTimeEntry = async (context) => {
  const { req } = context;
  const { id: timeEntryId } = req.params;

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify time entry exists and belongs to the organization
    const existingEntry = await prisma.taskTimeEntry.findUnique({
      where: {
        id: timeEntryId,
      },
      include: {
        task: true,
      },
    });

    if (
      !existingEntry ||
      existingEntry.task.organizationId !== organizationId ||
      existingEntry.task.deletedAt !== null
    ) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task time entry not found.",
      };
    }

    // Delete time entry
    await prisma.taskTimeEntry.delete({
      where: {
        id: timeEntryId,
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_DELETE,
      resourceType: "time_entry",
      resourceId: existingEntry.id,
      metadata: {
        taskId: existingEntry.taskId,
        userId: existingEntry.userId,
        duration: existingEntry.duration,
        billable: existingEntry.billable,
      },
    });

    return;
  } catch (error) {
    console.error("Error deleting task time entry:", error);
    throw error;
  }
};
