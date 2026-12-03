import { Router } from "express";
import {
  getGlobalHearings,
  getGlobalHearingById,
} from "../controllers/hearingController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

router.get("/", authorizeUserPermissions("view-hearing"), getGlobalHearings);
router.get("/:id", authorizeUserPermissions("view-hearing"), getGlobalHearingById);

export default router;
