import { Router } from "express";
import {
  getAllDocument,
  getDocument,
  getDocumentTree,
  getClientDocuments,
  getCaseDocumentTree,
  restoreFromTrash,
  deleteFromTrash,
  clearTrash,
  updateDocument,
  deleteDocument,
  getDocumentsVersions,
  getDocumentVersion,
  viewDocument,
  downloadDocument,
  createDocumentVersion,
  deleteDocumentVersion,
  restoreDocumentVersion,
} from "../controllers/documentController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { upload } from "../config/uploadConfig.js";
import {
  deleteArchived,
  getAllArchived,
  getArchived,
  restoreArchived,
} from "../controllers/archivedController.js";
import {
  deleteExpiredDocument,
  getAllExpired,
  getExpired,
  restoreExpiredDocument,
} from "../controllers/expiredDocumentController.js";

const router = Router();
/**
 * Confirmed APIs (currently in use)
 */

router.get("/", authorizeUserPermissions("view-document"), getAllDocument);
router.get(
  "/archived",
  authorizeUserPermissions("view-archived-document"),
  getAllArchived,
);
router.get(
  "/expired",
  authorizeUserPermissions("view-expired-document"),
  getAllExpired,
);

router.get(
  "/archived/:id",
  authorizeUserPermissions("view-archived-document"),
  getArchived,
);
router.delete(
  "/archived/:id",
  authorizeUserPermissions("delete-archived-document"),
  deleteArchived,
);
router.post(
  "/archived/restore/:id",
  authorizeUserPermissions("restore-archived-document"),
  restoreArchived,
);

router.get(
  "/expired/:id",
  authorizeUserPermissions("view-expired-document"),
  getExpired,
);
router.post(
  "/expired/restore/:id",
  authorizeUserPermissions("restore-expired-document"),
  restoreExpiredDocument,
);
router.delete(
  "/expired/:id",
  authorizeUserPermissions("delete-expired-document"),
  deleteExpiredDocument,
);

// view document
router.get(
  "/:id/view",
  authorizeUserPermissions("view-document"),
  viewDocument,
);
// view document
router.get(
  "/:id/download",
  authorizeUserPermissions("view-document"),
  downloadDocument,
);
router.post(
  "/:id/versions",
  authorizeUserPermissions("create-version"),
  upload.single("file"),
  createDocumentVersion,
);
router.get(
  "/:id/versions",
  authorizeUserPermissions("view-version"),
  getDocumentsVersions,
);

router.get(
  "/:id/versions/:versionId",
  authorizeUserPermissions("view-version"),
  getDocumentVersion,
);
// Delete a specific version of a document
router.delete(
  "/:id/versions/:versionId",
  authorizeUserPermissions("delete-document"),
  deleteDocumentVersion,
);
router.post(
  "/versions/restore/:versionId",
  authorizeUserPermissions("restore-version"),
  restoreDocumentVersion,
);

//update doc meta data
router.put("/:id", authorizeUserPermissions("update-document"), updateDocument);
router.delete(
  "/:id",
  authorizeUserPermissions("delete-document"),
  deleteDocument,
);

router.get("/:id", authorizeUserPermissions("view-document"), getDocument);

/**
 * Unconfirmed APIs (subject to change or removal)
 */

// Trash system

//

// Folder structure browsing
router.get(
  "/tree",
  authorizeUserPermissions("view-document"),
  getDocumentTree,
);

router.get(
  "/by-client/:id",
  authorizeUserPermissions("view-document"),
  getClientDocuments,
);

router.get(
  "/by-case/:id",
  authorizeUserPermissions("view-document"),
  getCaseDocumentTree,
);

router.post(
  "/trash/restore/:id",
  authorizeUserPermissions("restore-archived-document"),
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 60,
    route: "trash-restore",
  }),
  restoreFromTrash,
);

router.delete(
  "/trash/:id",
  authorizeUserPermissions("delete-archived-document"),
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 60,
    route: "trash-delete",
  }),
  deleteFromTrash,
);

router.delete(
  "/trash",
  authorizeUserPermissions("delete-archived-document"),
  rateLimitMiddleware({ limit: 5, windowInSeconds: 60, route: "trash-clear" }),
  clearTrash,
);

export default router;
