import express from "express";
import tenantRoutes from "./tenantRoutes.js";
import subscriptionRoutes from "./subscriptionRoutes.js";
import licenseRoutes from "./licenseRoutes.js";
import taxRoutes from "./taxRoutes.js";
import roleRoutes from "./roleRoutes.js";
import permissionRoutes from "./permissionRoutes.js";
import superAdminRoutes from "./superAdminRoutes.js";
import settingsRoutes from "./settingsRoutes.js";
import userRoutes from "./userRoutes.js";
import auditLogRoutes from "./auditLogRoutes.js";
import caseRoutes from "./caseRoutes.js";
import clientRoutes from "./clientRoutes.js";
import documentRoutes from "./documentRoutes.js";
import taskRoutes from "./taskRoutes.js";
import { response } from "../transformers/index.js";
import { HTTP_NOT_FOUND } from "../utils/constants.js";
import authRoutes from "./authRoutes.js";
import calendarRoutes from "./calendarRoutes.js";
import productivityRoutes from "./productivityRoutes.js";
import timeEntryRoutes from "./timeEntryRoutes.js";
import appointmentRoutes from "./appointmentRoutes.js";
import hearingRoutes from "./hearingRoutes.js";
import testRoutes from "./testRoutes.js";
import storageRoutes from "./storageRoutes.js";
import paymentRoutes from "./paymentRoutes.js";
import billingRoutes from "./billingRoutes.js";
import emailSettingsRoutes from "./emailSettingsRoutes.js";
import emailTemplateRoutes from "./emailTemplateRoutes.js";
import reportRoutes from "./reportRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import notificationRoutes from "./notificationRoutes.js";

const router = express.Router();

router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationRoutes);
router.use("/tenants", tenantRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/payments", paymentRoutes);
router.use("/billing", billingRoutes);
router.use("/reports", reportRoutes);
router.use("/plans", licenseRoutes);
router.use("/taxes", taxRoutes);
router.use("/auth", authRoutes);
router.use("/roles", roleRoutes);
router.use("/permissions", permissionRoutes);
router.use("/super-admin", superAdminRoutes);
router.use("/settings", settingsRoutes);
router.use("/settings/smtp", emailSettingsRoutes);
router.use("/settings/email-templates", emailTemplateRoutes);
router.use("/storage", storageRoutes);
router.use("/users", userRoutes);
router.use("/audit-logs", auditLogRoutes);
router.use("/cases", caseRoutes);
router.use("/clients", clientRoutes);
router.use("/documents", documentRoutes);
router.use("/tasks", taskRoutes);
router.use("/calendar", calendarRoutes);
router.use("/productivity", productivityRoutes);
router.use("/time-entries", timeEntryRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/hearings", hearingRoutes);

router.use("/tests", testRoutes);

/**
 * Handle 404 errors for undefined routes
 */
router.use((req, res) => {
  const context = { req, res };
  console.log(`Route not found: ${req.method} ${req.url}`);
  response(context, HTTP_NOT_FOUND, "Route Not Found", []);
});

export default router;
