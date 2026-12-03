import { Router } from "express";
import {
  getProductivityMetrics,
  getUserProductivity,
} from "../controllers/productivityController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

// Org-wide productivity metrics (admin sees all, regular user sees own)
router.get(
  "/metrics",
  authorizeUserPermissions("view-productivity-metrics"),
  getProductivityMetrics,
);

// Per-user productivity metrics
router.get(
  "/metrics/:userId",
  authorizeUserPermissions("view-productivity-metrics"),
  getUserProductivity,
);

export default router;
