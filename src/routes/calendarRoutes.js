import { Router } from "express";
import { getCalendar } from "../controllers/calendarController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

// Org-wide calendar view — hearings + tasks in a date range
router.get("/", authorizeUserPermissions("view-calendar"), getCalendar);

export default router;
