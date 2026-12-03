import express from "express";
import {
  getRevenueReport,
  getClientActivityReport,
} from "../controllers/reportController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

/**
 * GET /api/v1/reports/revenue
 * Retrieve revenue financial report with period & plan breakdowns
 */
router.get(
  "/revenue",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "reports-get-revenue",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many revenue report fetch requests.",
  }),
  authorizeUserPermissions("view-revenue-report"),
  getRevenueReport,
);

/**
 * GET /api/v1/reports/client-activity
 * Retrieve comprehensive client activity report and summary metrics
 */
router.get(
  "/client-activity",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "reports-get-client-activity",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many client activity report fetch requests.",
  }),
  authorizeUserPermissions("view-client-activity"),
  getClientActivityReport,
);

export default router;
