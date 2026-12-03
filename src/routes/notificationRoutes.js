import express from "express";
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} from "../controllers/notificationController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.get("/", authorizeUserPermissions("view-notification"), getNotifications);
router.get("/unread-count", authorizeUserPermissions("view-notification"), getUnreadCount);
router.patch("/read-all", authorizeUserPermissions("update-notification"), markAllAsRead);
router.patch("/:id/read", authorizeUserPermissions("update-notification"), markAsRead);
router.delete("/:id", authorizeUserPermissions("update-notification"), deleteNotification);

export default router;
