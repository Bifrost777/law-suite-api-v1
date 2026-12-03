import * as notificationRepository from "../repository/notificationRepository.js";
import {
  validateGetNotificationsQuery,
  validateNotificationIdParam,
} from "../models/notificationModel.js";
import { response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_INTERNAL_SERVER_ERROR } from "../utils/constants.js";

/**
 * Get paginated list of notifications for authenticated user
 */
export const getNotifications = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetNotificationsQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details.map((d) => d.message).join(", "),
        []
      );
    }

    const result = await notificationRepository.getNotifications(context);
    return response(context, result.status, result.message, result.data, result.pagination);
  } catch (error) {
    console.error("Error in getNotifications controller:", error);
    return response(
      context,
      HTTP_INTERNAL_SERVER_ERROR,
      "Failed to retrieve notifications.",
      []
    );
  }
};

/**
 * Get unread notification count
 */
export const getUnreadCount = async (req, res) => {
  const context = { req, res };
  try {
    const result = await notificationRepository.getUnreadCount(context);
    return response(context, result.status, result.message, result.data);
  } catch (error) {
    console.error("Error in getUnreadCount controller:", error);
    return response(
      context,
      HTTP_INTERNAL_SERVER_ERROR,
      "Failed to retrieve unread notification count.",
      []
    );
  }
};

/**
 * Mark a single notification as read
 */
export const markAsRead = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateNotificationIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details.map((d) => d.message).join(", "),
        []
      );
    }

    const result = await notificationRepository.markAsReadRepo(context);
    return response(context, result.status, result.message, result.data);
  } catch (error) {
    console.error("Error in markAsRead controller:", error);
    return response(
      context,
      HTTP_INTERNAL_SERVER_ERROR,
      "Failed to mark notification as read.",
      []
    );
  }
};

/**
 * Mark all unread notifications as read
 */
export const markAllAsRead = async (req, res) => {
  const context = { req, res };
  try {
    const result = await notificationRepository.markAllAsReadRepo(context);
    return response(context, result.status, result.message, result.data);
  } catch (error) {
    console.error("Error in markAllAsRead controller:", error);
    return response(
      context,
      HTTP_INTERNAL_SERVER_ERROR,
      "Failed to mark all notifications as read.",
      []
    );
  }
};

/**
 * Delete a notification
 */
export const deleteNotification = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateNotificationIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details.map((d) => d.message).join(", "),
        []
      );
    }

    const result = await notificationRepository.deleteNotificationRepo(context);
    return response(context, result.status, result.message, result.data);
  } catch (error) {
    console.error("Error in deleteNotification controller:", error);
    return response(
      context,
      HTTP_INTERNAL_SERVER_ERROR,
      "Failed to delete notification.",
      []
    );
  }
};
