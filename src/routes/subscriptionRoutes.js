import express from "express";
import {
  makeOrder,
  makePayment,
  cancelSubscription,
  getSubscriptions,
  getSubscription,
  assignLicense,
  releaseLicense,
  renewOrder,
  renewPayment,
  adminMakePayment,
  adminRenewOrder,
  adminRenewPayment,
  getUnassignedUsers,
  getSubscriptionById,
  getSubscriptionUsers,
} from "../controllers/subscriptionController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

router.post(
  "/admin/payment",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "admin-subscriptions-payment",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many admin payment attempts.",
  }),
  authorizeUserPermissions("create-tenant"),
  adminMakePayment,
);

router.post(
  "/admin/renew/order",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 120,
    route: "admin-renew-order",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many admin renewal order attempts.",
  }),
  authorizeUserPermissions("create-tenant"),
  adminRenewOrder,
);

router.post(
  "/admin/renew/payment",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "admin-renew-payment",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many admin renewal payment attempts.",
  }),
  authorizeUserPermissions("create-tenant"),
  adminRenewPayment,
);

router.post(
  "/assign-license",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "assign-license",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many assign license attempts.",
  }),
  authorizeUserPermissions("assign-license"),
  assignLicense,
);

router.post(
  "/release-license",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "release-license",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many release license attempts.",
  }),
  authorizeUserPermissions("revoke-license"),
  releaseLicense,
);

router.get(
  "/",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 60,
    route: "subscriptions-list",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many subscription list requests.",
  }),
  authorizeUserPermissions("view-subscription"),
  getSubscriptions,
);

router.get(
  "/unassigned-users",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "unassigned-users",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many unassigned users requests.",
  }),
  authorizeUserPermissions("view-user"),
  getUnassignedUsers,
);

router.get(
  "/users",
  rateLimitMiddleware({
    limit: 60,
    windowInSeconds: 60,
    route: "subscriptions-users",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many subscription users requests.",
  }),
  authorizeUserPermissions("view-user"),
  getSubscriptionUsers,
);

const optionalPermissionForOnboarding = (permission) => {
  const middleware = authorizeUserPermissions(permission);
  return (req, res, next) => {
    if (req.body?.email || req.body?.razorpay_order_id) {
      return next();
    }
    return middleware(req, res, next);
  };
};

router.post(
  "/renew/order",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 120,
    route: "renew-order",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many renewal order attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  renewOrder,
);

router.post(
  "/renew/payment",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "renew-payment",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many renewal payment attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  renewPayment,
);

router.post(
  "/order",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 120,
    route: "subscriptions-order",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many order attempts.",
  }),
  makeOrder,
);

router.post(
  "/payment",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "subscriptions-payment",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment attempts.",
  }),
  makePayment,
);

router.get(
  "/get/:id",
  rateLimitMiddleware({
    limit: 60,
    windowInSeconds: 60,
    route: "get-subscription-by-id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many subscription retrieval attempts.",
  }),
  authorizeUserPermissions("view-subscription"),
  getSubscriptionById,
);

router.put(
  "/:id/cancel",
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 120,
    route: "subscriptions-cancel",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many cancel attempts.",
  }),
  authorizeUserPermissions("cancel-subscription"),
  cancelSubscription,
);

router.get(
  "/:id",
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 120,
    route: "subscriptions ",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many cancel attempts.",
  }),
  authorizeUserPermissions("view-subscription"),
  getSubscription,
);

export default router;
