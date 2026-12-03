import express from "express";
import { getTaxes, getTax, createTax, updateTax, deleteTax } from "../controllers/taxController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.get("/", authorizeUserPermissions("view-tax"), getTaxes); // get all
router.get("/:id", authorizeUserPermissions("view-tax"), getTax); // get by id
router.post("/", authorizeUserPermissions("create-tax"), createTax); // create
router.put("/:id", authorizeUserPermissions("update-tax"), updateTax); // update
router.delete("/:id", authorizeUserPermissions("delete-tax"), deleteTax); // delete

export default router;
