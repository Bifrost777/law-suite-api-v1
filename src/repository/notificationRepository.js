import prisma from "../config/prismaClient.js";
import { getIO } from "../config/socket.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_NOT_FOUND,
  HTTP_OK,
} from "../utils/constants.js";
import { getUserId, getOrganizationId } from "../utils/helper.js";


/**
 * Format notification object for API output
 */
export const formatNotification = (n) => ({
  id: n.id,
  tenant_id: n.tenantId,
  organization_id: n.organizationId,
  recipient_id: n.recipientId,
  sender_id: n.senderId,
  sender_name: n.sender?.fullName || null,
  sender_image: n.sender?.profileImage || null,
  title: n.title,
  message: n.message,
  type: n.type,
  entity_type: n.entityType,
  entity_id: n.entityId,
  is_read: n.isRead,
  read_at: n.readAt,
  metadata: n.metadata,
  created_at: n.createdAt,
  updated_at: n.updatedAt,
});

/**
 * Helper to emit updated unread count to Socket user room
 */
const pushUnreadCount = async (userId) => {
  try {
    const unreadCount = await prisma.notification.count({
      where: {
        recipientId: userId,
        isRead: false,
        deletedAt: null,
      },
    });

    const io = getIO();
    if (io) {
      io.to(`user:${userId}`).emit("notification:unread_count", {
        unreadCount,
      });
    }
  } catch (err) {
    console.error(
      "[NotificationRepository] Failed to push unread count:",
      err?.message || err,
    );
  }
};

/**
 * Get paginated notifications list for authenticated user
 */
export const getNotifications = async (context) => {
  try {
    const { req } = context;

    let { page, size, sort, search, isRead, type } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      type: "type",
      is_read: "isRead",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    // Auth / organization
    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = req.user?.id || (await getUserId(req.headers));

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    if (!currentUserId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Authenticated user is required.",
      };
    }

    // Sorting
    let orderBy = { createdAt: "desc" };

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

    // Where
    const where = {
      organizationId,
      recipientId: currentUserId,
      deletedAt: null,
    };

    // isRead filter
    if (isRead !== undefined) {
      if (isRead !== "true" && isRead !== "false") {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "isRead must be either true or false.",
        };
      }

      where.isRead = isRead === "true";
    }

    // Type filter
    if (type) {
      where.type = type;
    }

    // Search
    if (search?.trim()) {
      const searchValue = search.trim();

      where.OR = [
        {
          title: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          message: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
      ];
    }

    // Total
    const total = await prisma.notification.count({
      where,
    });

    // Records
    const records = await prisma.notification.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            profileImage: true,
          },
        },
      },
    });

    // Unread count
    const unreadCount = await prisma.notification.count({
      where: {
        organizationId,
        recipientId: currentUserId,
        isRead: false,
        deletedAt: null,
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    // Pagination URLs
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      if (isRead !== undefined) {
        params.set("isRead", isRead);
      }

      if (type) {
        params.set("type", type);
      }

      return `?${params.toString()}`;
    };

    // Columns
    const columns = {
      id:"ID",
      tenant_id:"TENANT ID",
      organization_id:"ORGANIZATION ID",
      recipient_id:"RECIPIENT ID",
      sender_id: "SENDER ID",
      sender_name:"SENDER NAME",
      sender_image: "SENDER IMAGE",
      title: "TITLE",
      message:"MESSAGE",
      type: "TYPE",
      entity_type: "ENTITY TYPE",
      entity_id: "ENTITY ID",
      is_read:"IS READ",
      read_at: "READ AT",
      metadata:"META DATA",
      created_at: "CREATED AT",
      updated_at:"UPDATED AT",
    };

    // Items
    const items = records.map((notification) => ({
      ...formatNotification(notification),
    }));

    // IMPORTANT:
    // Return status/message/data because your response()
    // transformer expects a status code.
    return {
      status: HTTP_OK,
      message: "Notifications retrieved successfully.",
      data: {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
          next_page_url: page < lastPage ? buildQuery(page + 1) : null,
          prev_page_url: page > 1 ? buildQuery(page - 1) : null,
          unread_count: unreadCount,
        },
        items,
        columns,
      },
    };
  } catch (error) {
    console.error("Error getting notifications:", error);
    throw error;
  }
};
/**
 * Get unread notifications count for authenticated user
 */
export const getUnreadCount = async (context) => {
  const userId = context.req.user?.id || (await getUserId(context.req.headers));
  const organizationId = await getOrganizationId(context.req.headers);

  const where = {
    recipientId: userId,
    isRead: false,
    deletedAt: null,
  };

  if (organizationId) {
    where.organizationId = organizationId;
  }

  const unreadCount = await prisma.notification.count({ where });

  return {
    status: HTTP_OK,
    message: "Unread count retrieved successfully.",
    data: { unreadCount },
  };
};

/**
 * Mark a single notification as read
 */
export const markAsReadRepo = async (context) => {
  const userId = context.req.user?.id || (await getUserId(context.req.headers));
  const organizationId = await getOrganizationId(context.req.headers);
  const notificationId = context.req.params.id;

  const where = {
    id: notificationId,
    recipientId: userId,
    deletedAt: null,
  };

  if (organizationId) {
    where.organizationId = organizationId;
  }

  const existing = await prisma.notification.findFirst({ where });

  if (!existing) {
    return {
      status: HTTP_NOT_FOUND,
      message: "Notification not found.",
      data: null,
    };
  }

  if (existing.isRead) {
    return {
      status: HTTP_OK,
      message: "Notification is already marked as read.",
      data: formatNotification(existing),
    };
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true,
      readAt: new Date(),
    },
    include: {
      sender: {
        select: {
          id: true,
          fullName: true,
          profileImage: true,
        },
      },
    },
  });

  await pushUnreadCount(userId);

  return {
    status: HTTP_OK,
    message: "Notification marked as read successfully.",
    data: formatNotification(updated),
  };
};

/**
 * Mark all unread notifications as read for authenticated user
 */
export const markAllAsReadRepo = async (context) => {
  const userId = context.req.user?.id || (await getUserId(context.req.headers));
  const organizationId = await getOrganizationId(context.req.headers);

  const where = {
    recipientId: userId,
    isRead: false,
    deletedAt: null,
  };

  if (organizationId) {
    where.organizationId = organizationId;
  }

  const result = await prisma.notification.updateMany({
    where,
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  await pushUnreadCount(userId);

  return {
    status: HTTP_OK,
    message: `${result.count} notification(s) marked as read.`,
    data: { updatedCount: result.count },
  };
};

/**
 * Soft delete a single notification
 */
export const deleteNotificationRepo = async (context) => {
  const userId = context.req.user?.id || (await getUserId(context.req.headers));
  const organizationId = await getOrganizationId(context.req.headers);
  const notificationId = context.req.params.id;

  const where = {
    id: notificationId,
    recipientId: userId,
    deletedAt: null,
  };

  if (organizationId) {
    where.organizationId = organizationId;
  }

  const existing = await prisma.notification.findFirst({ where });

  if (!existing) {
    return {
      status: HTTP_NOT_FOUND,
      message: "Notification not found.",
      data: null,
    };
  }

  await prisma.notification.update({
    where: { id: notificationId },
    data: { deletedAt: new Date() },
  });

  await pushUnreadCount(userId);

  return {
    status: HTTP_OK,
    message: "Notification deleted successfully.",
    data: null,
  };
};
