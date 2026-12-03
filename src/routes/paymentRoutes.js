import express from "express";
import {
  createPaymentOrder,
  verifyPayment,
} from "../controllers/paymentController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.post(
  "/order",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 120,
    route: "payment-order",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many order attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  createPaymentOrder,
);

router.post(
  "/payment",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "payment-verify",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment attempts.",
  }),
   authorizeUserPermissions("create-subscription"),
  verifyPayment,
);

export default router;
