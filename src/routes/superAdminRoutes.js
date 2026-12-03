import express from "express";
import {
  createSuperAdmin,
  deleteSuperAdmin,
  getSuperAdmin,
  getSuperAdmins,
  upDateSuperAdmin,
} from "../controllers/superAdminControllers.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.post(
  "/",
  authorizeUserPermissions("create-super-admins"),
  createSuperAdmin,
);
router.get("/", authorizeUserPermissions("view-super-admins"), getSuperAdmins);
router.get("/:id", authorizeUserPermissions("view-super-admin"), getSuperAdmin);
router.put(
  "/:id",
  authorizeUserPermissions("update-super-admins"),
  upDateSuperAdmin,
);
router.delete(
  "/:id",
  authorizeUserPermissions("delete-super-admins"),
  deleteSuperAdmin,
);

export default router;
