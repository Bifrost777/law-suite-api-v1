import express from "express";
import {
  createUser,
  deleteUser,
  getUser,
  getUsers,
  updateUser,
  getUserPlans,
} from "../controllers/userController.js";
import {
  authorizeUserPermissions,
  authorizeAnyUserPermission,
} from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.get("/", authorizeUserPermissions("view-user"), getUsers);
router.get("/plans", authorizeUserPermissions("view-user-plan"), getUserPlans);
router.get(
  "/:id",
  authorizeAnyUserPermission("view-user", "view-tenant"),
  getUser,
);
router.post("/", authorizeUserPermissions("create-user"), createUser);
router.put("/:id", authorizeUserPermissions("update-user"), updateUser);
router.delete("/:id", authorizeUserPermissions("delete-user"), deleteUser);

export default router;
