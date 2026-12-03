import express from "express";
import {
  getStorageConfig,
  updateStorageConfig,
} from "../controllers/storageController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// Get storage configuration
router.get("/", authorizeUserPermissions("view-storage"), getStorageConfig);

// Update storage configuration
router.put(
  "/",
  authorizeUserPermissions("manage-storage"),
  updateStorageConfig,
);

export default router;
