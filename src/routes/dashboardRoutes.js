import express from "express";
import { getDashboard } from "../controllers/dashboardController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// GET /api/dashboard
router.get("/", authorizeUserPermissions("view-dashboard"), getDashboard);

export default router;
