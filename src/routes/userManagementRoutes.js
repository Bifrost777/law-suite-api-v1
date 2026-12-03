import { Router } from "express";
import {
  createUser,
  assignRole,
  listUsers,
  getUser,
  updateUser,
  deleteUser,
  removeRole,
  updateUserStatus,
  getUserPlans,
  updatePassword,
} from "../controllers/userManagementController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

router.get("/plans", getUserPlans);

router.post(
  "/:id/assign-role",
  authorizeUserPermissions("update-user"),
  assignRole,
);
router.post(
  "/:id/remove-role",
  authorizeUserPermissions("update-user"),
  removeRole,
);

router.post("/", authorizeUserPermissions("create-user"), createUser);
router.get("/", authorizeUserPermissions("view-user"), listUsers);
router.get("/:id", authorizeUserPermissions("view-user"), getUser);
router.patch("/:id", authorizeUserPermissions("update-user"), updateUser);
router.patch(
  "/:id/password",
  authorizeUserPermissions("update-user"),
  updatePassword,
);
router.delete("/:id", authorizeUserPermissions("delete-user"), deleteUser);

export default router;
