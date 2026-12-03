import express from "express";
import {
  getCompanySettings,
  updateCompanySettings,
  getAllowedFileExtensions,
  getStorageConfig,
  updateAllowedFileExtensions,
  updateStorageConfig,
} from "../controllers/settingsController.js";
import {
  authorizeUserPermissions,
  authorizeAnyUserPermission,
} from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// Company / Organization Settings routes
router.get(
  "/company",
   authorizeUserPermissions("view-company-settings"),
  getCompanySettings,
);

router.get(
  "/company/:id",
   authorizeUserPermissions("view-company-settings"),
  getCompanySettings,
);//manage-company-settings

router.post(
  "/company",
   authorizeUserPermissions("manage-company-settings"),
  updateCompanySettings,
);

router.put(
  "/company",
   authorizeUserPermissions("manage-company-settings"),
  updateCompanySettings,
);
// Storage configuration routes
router.get(
  "/storage",
  authorizeUserPermissions("view-storage"),
  getStorageConfig,
);

router.put(
  "/storage",
  authorizeUserPermissions("manage-storage"),
  updateStorageConfig,
);

// Allowed File Extensions routes
router.get(
  "/allowed-file-extensions",
  authorizeUserPermissions("view-storage"),
  getAllowedFileExtensions,
);

router.put(
  "/allowed-file-extensions",
  authorizeUserPermissions("manage-storage"),
  updateAllowedFileExtensions,
);

export default router;

