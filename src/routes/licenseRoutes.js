import express from "express";
import {
  getLicenses,
  getLicense,
  createLicense,
  updateLicense,
  deleteLicense,
} from "../controllers/licenseController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

// router.get("/", authorizeUserPermissions("view-plan"), getLicenses); // get all
router.get("/", getLicenses);
router.get("/:id", authorizeUserPermissions("view-plan"), getLicense); // get by id
router.post("/", authorizeUserPermissions("create-plan"), createLicense); // create
router.put("/:id", authorizeUserPermissions("update-plan"), updateLicense); // update
router.delete("/:id", authorizeUserPermissions("delete-plan"), deleteLicense); // delete

export default router;
