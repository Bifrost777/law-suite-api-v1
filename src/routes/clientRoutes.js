import express from "express";
import {
  createClient,
  getClients,
  getClient,
  updateClient,
  updateClientStatus,
  deleteClient,
  hardDeleteClient,
} from "../controllers/clientController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.post("/", authorizeUserPermissions("create-client"), createClient);

router.get("/", authorizeUserPermissions("view-client"), getClients);

router.get("/:id", authorizeUserPermissions("view-client"), getClient);

router.put("/:id", authorizeUserPermissions("update-client"), updateClient);

router.patch(
  "/:id/status",
  authorizeUserPermissions("update-client"),
  updateClientStatus,
);

router.delete("/:id", authorizeUserPermissions("delete-client"), deleteClient);

router.delete(
  "/:id/permanent",
  authorizeUserPermissions("delete-client"),
  hardDeleteClient,
);

export default router;
