import express from "express";
import {
  deleteTenant,
  getTenant,
  getTenants,
  initiateRegistration,
  registerTenant,
  updateTenant,
  updateUser,
  deleteUser,
  updateUserStatus,
  resendRegistrationOtp,
  createTenantByAdmin,
  addOrganizationLicense,
  updateOrganizationDetails,
} from "../controllers/tenantController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();
//get all tenants - only for super admin and admin
router.get(
  "/",
  authorizeUserPermissions("view-tenant"),
  rateLimitMiddleware({
    limit: 100,
    windowInSeconds: 60,
    route: "/tenants",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many get tenants attempts.",
  }),
  getTenants,
);

router.post(
  "/initiate-registration",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 180,
    route: "initiate-registration",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many sign-up attempts.",
  }),
  initiateRegistration,
);
router.post("/resend-otp", resendRegistrationOtp);

router.post(
  "/register",
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 180,
    route: "register",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many register attempts.",
  }),
  registerTenant,
);

router.post(
  "/",
  authorizeUserPermissions("create-tenant"),
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 180,
    route: "create-by-admin",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many create tenant attempts.",
  }),
  createTenantByAdmin,
);

router.put(
  "/organization",
  authorizeUserPermissions("update-tenant"),
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "/tenants/organization",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many update organization attempts.",
  }),
  updateOrganizationDetails,
);

router.get(
  "/:id",
  authorizeUserPermissions("view-tenant"),
  rateLimitMiddleware({
    limit: 100,
    windowInSeconds: 60,
    route: "/tenants/:id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many get tenant attempts.",
  }),
  getTenant,
);

router.put(
  "/:id",
  authorizeUserPermissions("update-tenant"),
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "/tenants/:id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many update tenants attempts.",
  }),
  updateTenant,
);

router.delete(
  "/:id",
  authorizeUserPermissions("delete-tenant"),
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 60,
    route: "/tenants/:id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many delete tenants attempts.",
  }),
  deleteTenant,
);

router.post(
  "/users/:id/status",
  authorizeUserPermissions("update-user"),
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "/tenants/users/:id/status",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many status update attempts.",
  }),
  updateUserStatus,
);

router.put(
  "/users/:id",
  authorizeUserPermissions("update-user"),
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "/tenants/users/:id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many update user attempts.",
  }),
  updateUser,
);

router.delete(
  "/users/:id",
  authorizeUserPermissions("delete-user"),
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 60,
    route: "/tenants/users/:id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many delete user attempts.",
  }),
  deleteUser,
);
router.post(
  "/organization-license",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 120,
    route: "add-organization-license",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many add license attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  addOrganizationLicense,
);

export default router;
