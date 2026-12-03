import { Router } from "express";
import {
  getTimeEntries,
  getTimeEntryById,
} from "../controllers/timeEntryController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

router.get("/", authorizeUserPermissions("view-time-entries"), getTimeEntries);
router.get("/:id", authorizeUserPermissions("view-time-entries"), getTimeEntryById);

export default router;

