import prisma from "../config/prismaClient.js";
import { getIO } from "../config/socket.js";


/**
 * Dispatch an in-app notification to a specific recipient.
 * Persists in DB and emits real-time Socket event.
 */
export const createAndSendNotification = async ({
  tenantId = null,
  organizationId = null,
  recipientId,
  senderId = null,
  title,
  message,
  type = "general",
  entityType = null,
  entityId = null,
  metadata = null,
}) => {
  try {
    if (!recipientId || !title || !message) {
      console.warn("[NotificationService] Skipped: Missing required parameters (recipientId, title, message)");
      return null;
    }

    if (organizationId && !tenantId) {
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { tenantId: true },
      });
      if (org?.tenantId) {
        tenantId = org.tenantId;
      }
    }

    const notification = await prisma.notification.create({
      data: {
        tenantId,
        organizationId,
        recipientId,
        senderId,
        title,
        message,
        type,
        entityType,
        entityId,
        metadata: metadata ? metadata : undefined,
      },
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profileImage: true,
          },
        },
      },
    });

    const unreadCount = await prisma.notification.count({
      where: {
        recipientId,
        isRead: false,
        deletedAt: null,
      },
    });

    const io = getIO();
    if (io) {
      const userRoom = `user:${recipientId}`;
      io.to(userRoom).emit("notification:new", notification);
      io.to(userRoom).emit("notification:unread_count", { unreadCount });
      console.log(`[NotificationService] Pushed real-time notification '${type}' to room ${userRoom}`);
    }

    return notification;
  } catch (error) {
    console.error("[NotificationService] Error creating notification:", error?.message || error);
    return null;
  }
};

/**
 * Dispatch in-app notifications to multiple recipients simultaneously.
 */
export const createAndSendBulkNotifications = async ({
  tenantId = null,
  organizationId = null,
  recipientIds = [],
  senderId = null,
  title,
  message,
  type = "general",
  entityType = null,
  entityId = null,
  metadata = null,
}) => {
  try {
    const uniqueRecipients = [...new Set(recipientIds)].filter(Boolean);
    if (uniqueRecipients.length === 0) return [];

    const results = await Promise.all(
      uniqueRecipients.map((recipientId) =>
        createAndSendNotification({
          tenantId,
          organizationId,
          recipientId,
          senderId,
          title,
          message,
          type,
          entityType,
          entityId,
          metadata,
        })
      )
    );

    return results.filter(Boolean);
  } catch (error) {
    console.error("[NotificationService] Error sending bulk notifications:", error?.message || error);
    return [];
  }
};
