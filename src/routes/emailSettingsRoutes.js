import express from "express";
import {
  getEmailSettings,
  createEmailSettings,
  updateEmailSettings,
  deleteEmailSettings,
  testEmailSettings,
} from "../controllers/emailSettingsController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// Email (SMTP) Settings routes
router.get("/", authorizeUserPermissions("view-smtp"), getEmailSettings);

router.post("/", authorizeUserPermissions("create-smtp"), createEmailSettings);

router.put("/", authorizeUserPermissions("update-smtp"), updateEmailSettings);

router.delete(
  "/",
  authorizeUserPermissions("delete-smtp"),
  deleteEmailSettings,
);

router.post(
  "/test",
  authorizeUserPermissions("update-smtp"),
  testEmailSettings,
);

export default router;
