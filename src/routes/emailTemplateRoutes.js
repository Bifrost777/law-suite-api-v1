import express from "express";
import {
  getTemplates,
  getTemplateTypes,
  getTemplateById,
  createTemplate,
  updateTemplate,
  toggleTemplate,
  deleteTemplate,
  resetToDefaults,
  previewTemplate,
  testSendTemplate,
} from "../controllers/emailTemplateController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// List all templates & types metadata
router.get("/", authorizeUserPermissions("view-notification-templates"), getTemplates);
router.get("/types", authorizeUserPermissions("view-notification-templates"), getTemplateTypes);

// Live preview & Reset to default presets
router.post("/preview", authorizeUserPermissions("view-notification-templates"), previewTemplate);
router.post("/reset-defaults", authorizeUserPermissions("manage-notification-templates"), resetToDefaults);

// Single template CRUD & actions
router.get("/:id", authorizeUserPermissions("view-notification-templates"), getTemplateById);
router.post("/", authorizeUserPermissions("manage-notification-templates"), createTemplate);
router.put("/:id", authorizeUserPermissions("manage-notification-templates"), updateTemplate);
router.patch("/:id/toggle", authorizeUserPermissions("manage-notification-templates"), toggleTemplate);
router.delete("/:id", authorizeUserPermissions("manage-notification-templates"), deleteTemplate);
router.post("/:id/test-send", authorizeUserPermissions("manage-notification-templates"), testSendTemplate);

export default router;
