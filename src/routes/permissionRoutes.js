import express from "express";
import {
  createPermission,
  getPermissions,
} from "../controllers/permissionController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.post(
  "/",
  authorizeUserPermissions("create-permissions"),
  createPermission,
);
router.get("/", authorizeUserPermissions("view-permissions"), getPermissions);

export default router;
