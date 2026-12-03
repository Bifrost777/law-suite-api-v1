import express from "express";
import {
  getFirmAuditLogs,
  getPlatformAuditLogs,
  getAccessHistory,
  getEmployeeAuditLogs,
} from "../controllers/auditLogController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// 1. Firm-level Activity Logs (Firm Admin)
router.get(
  "/firm",
  authorizeUserPermissions("view-firm-audit-logs"),
  getFirmAuditLogs,
);

// 2. Platform-wide Activity Logs (Super Admin)
router.get(
  "/platform",
  authorizeUserPermissions("view-platform-audit-logs"),
  getPlatformAuditLogs,
);

// 3. Session Timeout & Activity Logout Logs (Access History)
router.get(
  "/access-history",
  authorizeUserPermissions("view-access-history-audit-logs"),
  getAccessHistory,
);

// 4. Employee Access & Audit Logs (List all employees or specific employee)
router.get(
  "/employees",
  authorizeUserPermissions("view-employee-audit-logs"),
  getEmployeeAuditLogs,
);

router.get(
  "/employees/:employee_id",
  authorizeUserPermissions("view-employee-audit-logs"),
  getEmployeeAuditLogs,
);

export default router;
