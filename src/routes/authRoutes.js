import express from "express";
import {
  refresh,
  initiateAuthCheck,
  getToken,
  revokeToken,
  initiateOtpLogin,
  otpLogin,
  initiateForgotPassword,
  forgotPassword,
  verifyForgotPasswordOtp,
  getPermissions,
  resendForgotPasswordOtp,
  initiateEmailVerification,
  resendEmailVerificationOtp,
  verifyEmailOtp,
} from "../controllers/authController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";

const router = express.Router();

router.post(
  "/token",
  rateLimitMiddleware({
    limit: 10,
    windowInSeconds: 180,
    route: "token",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many login attempts.",
  }),
  getToken,
); //login
router.delete(
  "/logout",
  rateLimitMiddleware({
    limit: 20,
    windowInSeconds: 180,
    route: "logout",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many logout attempts.",
  }),
  revokeToken,
); //logout

router.post(
  "/refresh",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 180,
    route: "refresh",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many refresh attempts.",
  }),
  refresh,
); //refresh token

router.post(
  "/initiate-auth-check",
  rateLimitMiddleware({
    limit: 800,
    windowInSeconds: 30,
    route: "initiate-auth-check",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many initiate auth check attempts.",
  }),
  initiateAuthCheck,
);

router.post(
  "/initiate-otp-login",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "initiate-otp-login",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many initiate otp login attempts.",
  }),
  initiateOtpLogin,
);
// send otp

router.post(
  "/otp-login",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "otp-login",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many otp login attempts.",
  }),
  otpLogin,
); //otp login

router.post(
  "/initiate-forgot-password",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "initiate-forgot-password",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many initiate forgot password attempts.",
  }),
  initiateForgotPassword,
);
router.post(
  "/resend-forgot-password-otp",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "resend-forgot-password-otp",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many resend forgot password OTP attempts.",
  }),
  resendForgotPasswordOtp,
);
router.post(
  "/verify-forgot-password-otp",
  rateLimitMiddleware({
    limit: 100,
    windowInSeconds: 180,
    route: "verify-forgot-password-otp",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many verify forgot password otp attempts.",
  }),
  verifyForgotPasswordOtp,
);
router.post(
  "/forgot-password",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "forgot-password",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many forgot password attempts.",
  }),
  forgotPassword,
);

router.post(
  "/initiate-email-verification",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "initiate-email-verification",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many initiate email verification attempts.",
  }),
  initiateEmailVerification,
);

router.post(
  "/resend-email-verification-otp",
  rateLimitMiddleware({
    limit: 3,
    windowInSeconds: 180,
    route: "resend-email-verification-otp",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many resend email verification OTP attempts.",
  }),
  resendEmailVerificationOtp,
);

router.post(
  "/verify-email-otp",
  rateLimitMiddleware({
    limit: 100,
    windowInSeconds: 180,
    route: "verify-email-otp",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many verify email OTP attempts.",
  }),
  verifyEmailOtp,
);

// get  Permissions

router.get(
  "/permissions/:id",
  // rateLimitMiddleware({
  //   limit: 3,
  //   windowInSeconds: 180,
  //   route: "permissions/:id",
  //   keyResolver: (req) => getIpAddress(req),
  //   customMessage: "Too many get permissions attempts.",
  // }),
  getPermissions,
);

export default router;
