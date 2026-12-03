import express from "express";
import { getRoles, getRole, createRole, updateRole, deleteRole, assignPermissions, getRolePermissions, getPlanPermissionsByOrganization } from "../controllers/roleController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.get("/", authorizeUserPermissions("view-role"), getRoles);  // get all
router.get("/:id", authorizeUserPermissions("view-role"), getRole); // get by id
router.post("/", authorizeUserPermissions("create-role"), createRole);  // create 
router.put("/:id", authorizeUserPermissions("update-role"), updateRole); // update 
router.delete("/:id", authorizeUserPermissions("delete-role"), deleteRole);  // delete

router.get("/permissions-plan", authorizeUserPermissions("view-role"), getPlanPermissionsByOrganization); // get permissions
router.post("/:id/permissions", authorizeUserPermissions("update-role"), assignPermissions);  // assign permissions to role
router.get("/:id/permissions", authorizeUserPermissions("view-role"), getRolePermissions);  // get role permissions


export default router;
