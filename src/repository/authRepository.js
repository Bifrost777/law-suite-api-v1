import prisma from "../config/prismaClient.js";
import bcrypt from "bcrypt";
import redisService from "../services/redis.service.js";

import {
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_BAD_REQUEST,
  HTTP_NOT_FOUND,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_UNAUTHORIZED,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";
import { sendAuthOtp, sendOtpMail } from "../services/otpService.js";
import { generateOtp } from "../utils/otpUtils.js";
import { getJti, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


export const validateUserLoginAccess = (user) => {
  const roleUsers = user.roleUsers || [];
  const role = roleUsers[0]?.role;

  if (!role) {
    throw { status: HTTP_BAD_REQUEST, message: "No role assigned to user" };
  }

  const isSuperAdmin =
    user.isGlobal &&
    (role.name === "super-admin" || role.slug === "super-admin");

  if (!isSuperAdmin) {
    // 1. User status check
    if (user.status !== "active") {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "your account not active contact the org admin",
      };
    }

    // 2. Organization status check
    if (!user.organization || user.organization.status !== "active") {
      throw {
        status: HTTP_BAD_REQUEST,
        message:
          "Your organization account is not active. Please contact the administrator.",
      };
    }

    // 3. Organization active subscription check
    const now = new Date();
    const hasActiveOrgSubscription = (user.organization.subscriptions || []).some(
      (sub) =>
        sub.status === "active" &&
        !sub.deletedAt &&
        (!sub.endDate || new Date(sub.endDate) >= now),
    );

    if (!hasActiveOrgSubscription) {
      throw {
        status: HTTP_BAD_REQUEST,
        message:
          "Your organization subscription is inactive or expired. Please contact your administrator.",
      };
    }

    // 4. Assigned user license check for non-clients (Org Admins & Employees)
    if (!user.isClient) {
      const isUserLicenseActive =
        user.subscriptionId &&
        user.subscription &&
        user.subscription.status === "active" &&
        !user.subscription.deletedAt &&
        (!user.subscription.endDate || new Date(user.subscription.endDate) >= now);

      if (!isUserLicenseActive) {
        throw {
          status: 403,
          message:
            "No active license assigned to your account. Please contact your organization admin.",
        };
      }
    }
  }

  return { role, isSuperAdmin };
};

export const getToken = async (context) => {
  const { identifier, password } = context.req.body;

  let sessionKey;
  let refreshKey;

  try {
    const isEmail = identifier.includes("@");
    const isMobile = identifier.startsWith("+");

    const user = await prisma.user.findFirst({
      where: isEmail
        ? { email: identifier }
        : isMobile
          ? { phone: identifier }
          : { userName: identifier },
      include: {
        organization: {
          include: {
            subscriptions: true,
          },
        },
        roleUsers: { include: { role: true } },
        subscription: { include: { license: true } },
      },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "Account not found" };
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw { status: HTTP_BAD_REQUEST, message: "Invalid password" };
    }

    const { role } = validateUserLoginAccess(user);

    const { id, fullName, status, organization } = user;

    const payLoad = {
      sub: id,
      full_name: fullName,
      role: role.slug,
      status: status,
      organization_id: organization?.id,
      ...(user.subscriptionId && {
        subscription_id: user.subscriptionId,
        license_id: user.subscription?.licenseId,
      }),
    };

    const { token: accessToken, jti: accessJti } = generateAccessToken(payLoad);

    const { token: refreshToken, jti: refreshJti } =
      generateRefreshToken(payLoad);

    sessionKey = `session:${accessJti}`;
    refreshKey = `refresh:${refreshJti}`;

    if (!accessJti || !refreshJti) {
      throw {
        status: HTTP_INTERNAL_SERVER_ERROR,
        message: "Token generation failed",
      };
    }
    await redisService.set(sessionKey, id, 900);
    await redisService.set(refreshKey, id, 7 * 24 * 60 * 60);
    const userSessionsKey = `user_sessions:${id}`;
    await redisService.sadd(userSessionsKey, accessJti);

    await createAuditLog(context, {
      userId: id,
      organizationId: organization?.id || null,
      targetUserId: id,
      action: AUDIT_ACTIONS.AUTH_LOGIN,
      resourceType: "user",
      resourceId: id,
      metadata: {
        login_method: "password",
        role_slug: role.slug,
      },
    });

    return {
      token: accessToken,
      expires_in: 900,
      refresh_token: refreshToken,
      refresh_expires_in: 7 * 24 * 60 * 60,
      session_state: {
        access_jti: accessJti,
        refresh_jti: refreshJti,
      },
    };
  } catch (error) {
    if (sessionKey) {
      await redisService.delete(sessionKey);
    }
    if (refreshKey) {
      await redisService.delete(refreshKey);
    }
    console.error(error);
    if (error.message === "REDIS_DOWN") {
      throw {
        status: HTTP_SERVICE_UNAVAILABLE,
        message: "Session service unavailable",
      };
    }

    throw error;
  }
};

export const revokeToken = async (context) => {
  const req = context.req;
  const jti = await getJti(req.headers);
  const actorUserId = await getUserId(req.headers);
  try {
    if (!jti) {
      throw { status: HTTP_BAD_REQUEST, message: "Invalid token" };
    }

    const sessionUserId = await redisService.get(`session:${jti}`);
    await redisService.delete(`session:${jti}`);

    if (sessionUserId) {
      const userSessionsKey = `user_sessions:${sessionUserId}`;
      const sessions = await redisService.smembers(userSessionsKey);

      for (const sessionJti of sessions) {
        await redisService.delete(`refresh:${sessionJti}`);
      }
      await redisService.delete(userSessionsKey);
    }

    await createAuditLog(context, {
      userId: actorUserId,
      targetUserId: actorUserId,
      action: "auth-logout",
      resourceType: "session",
      resourceId: jti,
      metadata: {
        session_jti: jti,
      },
    });

    return;
  } catch (error) {
    throw error;
  }
};

export const refresh = async (context) => {
  const { refreshToken } = context.req.body;

  try {
    if (!refreshToken) {
      throw { status: HTTP_UNAUTHORIZED, message: "Refresh token missing." };
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch (e) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid or expired refresh token",
      };
    }

    const exists = await redisService.get(`refresh:${decoded.jti}`);
    if (!exists) {
      throw { status: HTTP_UNAUTHORIZED, message: "Session expired" };
    }
    await redisService.delete(`refresh:${decoded.jti}`);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        organization: {
          include: {
            subscriptions: true,
          },
        },
        roleUsers: { include: { role: true } },
        subscription: { include: { license: true } },
      },
    });

    if (!user) {
      throw { status: HTTP_UNAUTHORIZED, message: "User not found" };
    }

    const { role } = validateUserLoginAccess(user);

    const payLoad = {
      sub: user.id,
      full_name: user.fullName,
      role: role?.slug,
      status: user.status,
      ...(user.organization?.id && { organization_id: user.organization.id }),
      ...(user.subscriptionId && {
        subscription_id: user.subscriptionId,
        license_id: user.subscription?.licenseId,
      }),
    };

    const { token: newAccessToken, jti } = generateAccessToken(payLoad);
    const { token: newRefreshToken, jti: refreshJti } =
      generateRefreshToken(payLoad);

    await redisService.set(`session:${jti}`, decoded.sub, 900);
    await redisService.set(
      `refresh:${refreshJti}`,
      decoded.sub,
      7 * 24 * 60 * 60,
    );

    const userSessionsKey = `user_sessions:${decoded.sub}`;
    await redisService.sadd(userSessionsKey, jti);
    await redisService.sadd(userSessionsKey, refreshJti);

    await createAuditLog(context, {
      userId: user.id,
      organizationId: user.organization?.id || null,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.AUTH_TOKEN_REFRESH,
      resourceType: "session",
      resourceId: jti,
      metadata: {
        role_slug: role?.slug || null,
      },
    });

    return {
      token: newAccessToken,
      refreshToken: newRefreshToken,
      expires_in: 900,
      refresh_expires_in: 7 * 24 * 60 * 60,
      session_state: {
        access_jti: jti,
        refresh_jti: refreshJti,
      },
    };
  } catch (error) {
    console.log("Error refreshing token:", error.message);
    throw error;
  }
};

export const initiateAuthCheck = async (context) => {
  const { identifier } = context.req.body;
  try {
    let response = {
      status: "existing",
      type: "mobile",
      identifier,
    };

    if (identifier.includes("@")) {
      response.type = "email";
    }
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
    });

    if (!user) {
      response.status = "new";
    }
    return response;
  } catch (error) {
    console.log("Error while initiate auth check:", error.message);
    throw error;
  }
};

export const initiateOtpLogin = async (context) => {
  const { identifier } = context.req.body;
  let otpKey;
  try {
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
      include: {
        organization: {
          include: {
            subscriptions: true,
          },
        },
        roleUsers: { include: { role: true } },
        subscription: { include: { license: true } },
      },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }

    validateUserLoginAccess(user);

    const otp = generateOtp();
    otpKey = `login:${identifier}`;

    const hashedOtp = await bcrypt.hash(otp, 10);
    await redisService.set(otpKey, JSON.stringify({ otp: hashedOtp }), 600);
    const fullname = user.fullName;

    if (identifier.includes("@")) {
      await sendOtpMail({ to: identifier, otp, name: fullname });

      return { type: "email", email: identifier };
    } else {
      await sendAuthOtp({ mobile: identifier, otp });

      return { type: "mobile", mobile: identifier };
    }
  } catch (error) {
    if (otpKey) {
      await redisService.delete(otpKey);
    }
    console.error(error.message);
    throw error;
  }
};

export const otpLogin = async (context) => {
  const { identifier, otp } = context.req.body;
  let sessionKey;
  let refreshKey;
  try {
    const stored = await redisService.get(`login:${identifier}`);
    if (!stored) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "OTP expired or not found.",
      };
    }
    const parsed = JSON.parse(stored);

    const isValid = await bcrypt.compare(otp, parsed.otp);
    if (!isValid) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid OTP.",
      };
    }
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },

      include: {
        organization: {
          include: {
            subscriptions: true,
          },
        },
        roleUsers: { include: { role: true } },
        subscription: { include: { license: true } },
      },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    const { role } = validateUserLoginAccess(user);
    const { id, fullName, status, organization } = user;

    const payLoad = {
      sub: id,
      full_name: fullName,
      role: role.slug,
      status: status,
      organization_id: organization?.id,
      ...(user.subscriptionId && {
        subscription_id: user.subscriptionId,
        license_id: user.subscription?.licenseId,
      }),
    };

    const { token: accessToken, jti: accessJti } = generateAccessToken(payLoad);

    const { token: refreshToken, jti: refreshJti } =
      generateRefreshToken(payLoad);

    sessionKey = `session:${accessJti}`;
    refreshKey = `refresh:${refreshJti}`;

    await redisService.set(sessionKey, id, 900);
    await redisService.set(refreshKey, id, 7 * 24 * 60 * 60);
    const userSessionsKey = `user_sessions:${id}`;
    await redisService.sadd(userSessionsKey, accessJti);

    await createAuditLog(context, {
      userId: id,
      organizationId: organization?.id || null,
      targetUserId: id,
      action: AUDIT_ACTIONS.AUTH_OTP_LOGIN,
      resourceType: "user",
      resourceId: id,
      metadata: {
        login_method: "otp",
        role_slug: role.slug,
      },
    });

    return {
      user: {
        id: id,
        full_name: fullName,
        role: role.slug,
        organization_id: user.organizationId,
      },
      token: accessToken,
      refresh_token: refreshToken,
    };
  } catch (error) {
    if (sessionKey) {
      await redisService.delete(sessionKey);
    }
    if (refreshKey) {
      await redisService.delete(refreshKey);
    }
    console.error(error);
    if (error.message === "REDIS_DOWN") {
      throw {
        status: HTTP_SERVICE_UNAVAILABLE,
        message: "Session service unavailable",
      };
    }

    throw error;
  }
};

export const initiateForgotPassword = async (context) => {
  const { identifier } = context.req.body;
  let otpKey;
  try {
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    const otp = generateOtp();
    otpKey = `forgot-password:${identifier}`;
    const hashedOtp = await bcrypt.hash(otp, 10);
    await redisService.set(otpKey, JSON.stringify({ otp: hashedOtp }), 600);
    const fullname = user.fullName;
    if (identifier.includes("@")) {
      await sendOtpMail({ to: identifier, otp, name: fullname });
    } else {
      await sendAuthOtp({ mobile: identifier, otp });
    }
  } catch (error) {
    if (otpKey) {
      await redisService.delete(otpKey);
    }
    console.error(error.message);
    throw error;
  }
};
export const resendForgotPasswordOtp = async (context) => {
  const { identifier } = context.req.body;

  try {
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
    });

    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    const hashedOtp = await bcrypt.hash(otp, 10);

    await redisService.set(
      `forgot-password:${identifier}`,
      JSON.stringify({
        otp: hashedOtp,
        otpVerified: false,
      }),
      600,
    );

    if (identifier.includes("@")) {
      await sendOtpMail({
        to: user.email,
        otp,
        name: user.fullName,
      });
    } else {
      await sendAuthOtp({
        phone: user.phone,
        otp,
      });
    }

    return;
  } catch (error) {
    console.log("Error resend forgot password OTP:", error.message);
    throw error;
  }
};

export const verifyForgotPasswordOtp = async (context) => {
  const { identifier, otp } = context.req.body;

  try {
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    const stored = await redisService.get(`forgot-password:${identifier}`);
    if (!stored) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "OTP expired or not found.",
      };
    }
    const parsed = JSON.parse(stored);
    const isValid = await bcrypt.compare(otp, parsed.otp);

    if (!isValid) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid OTP.",
      };
    }

    await redisService.set(
      `forgot-password:${identifier}`,
      JSON.stringify({ otpVerified: true }),
      600, // expires in 10 minutes
    );

    await createAuditLog(context, {
      userId: user.id,
      organizationId: user.organizationId || null,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.AUTH_FORGOT_PASSWORD_VERIFY_OTP,
      resourceType: "user",
      resourceId: String(user.id),
      metadata: { identifier },
    });

    return { verified: true, identifier };
  } catch (error) {
    console.log("Error verify forgot password otp:", error.message);
    throw error;
  }
};

export const forgotPassword = async (context) => {
  const { identifier, password } = context.req.body;
  try {
    const user = await prisma.user.findUnique({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    const stored = await redisService.get(`forgot-password:${identifier}`);
    const parsed = JSON.parse(stored);
    if (parsed.otpVerified !== true) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "OTP verification required before resetting password.",
      };
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.user.update({
      where: identifier.includes("@")
        ? { email: identifier }
        : { phone: identifier },
      data: {
        password: hashedPassword,
      },
    });
    await redisService.delete(`forgot-password:${identifier}`);

    await createAuditLog(context, {
      userId: user.id,
      organizationId: user.organizationId || null,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.AUTH_PASSWORD_RESET,
      resourceType: "user",
      resourceId: String(user.id),
      metadata: { identifier },
    });

    return { identifier };
  } catch (error) {
    console.error(error.message);
    throw error;
  }
};

export const getPermissions = async (context) => {
  const { req } = context;
  const { id } = req.params;
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        roleUsers: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
        subscription: {
          include: {
            license: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!user) {
      throw {
        status: 404,
        message: "User not found.",
      };
    }

    if (!user.roleUsers?.length) {
      throw {
        status: 404,
        message: "No role assigned to user.",
      };
    }
    const roles = user.roleUsers
      .map((ru) => ru.role)
      .filter((r) => r && !r.deletedAt);

    if (!roles.length) {
      throw { status: 404, message: "No valid roles found." };
    }

    const rolePermissions = roles.flatMap((role) =>
      (role.rolePermissions || [])
        .map((rp) => rp.permission)
        .filter((p) => p && !p.deletedAt),
    );

    const isSuperAdmin = roles.some(
      (r) => r.slug === "super-admin" || r.name === "super-admin",
    );

    const isVerified = Boolean(user.emailVerified || user.phoneVerified);
    const roleName = roles[0]?.slug || roles[0]?.name || "";
    const hasLicense =
      isSuperAdmin ||
      user.isClient ||
      Boolean(user.subscriptionId && user.subscription?.status === "active");

    let finalPermissions = [];

    if (hasLicense) {
      if (isSuperAdmin || user.isClient) {
        finalPermissions = rolePermissions;
      } else {
        const planPermissions = (user.subscription?.license?.permissions || [])
          .map((pp) => pp.permission)
          .filter((p) => p && !p.deletedAt);

        const planPermSlugs = new Set(planPermissions.map((p) => p.slug));

        finalPermissions = rolePermissions.filter((p) =>
          planPermSlugs.has(p.slug),
        );
      }
    }

    const uniquePermissions = [
      ...new Map(finalPermissions.map((p) => [p.id, p])).values(),
    ];

    return [
      {
        isVerified,
        roleName,
        permissions: uniquePermissions.map((p) => p.slug),
        license: hasLicense,
      },
    ];
  } catch (error) {
    console.error("User permissions retrieval error:", error.message);

    throw {
      status: error.status || 500,
      message: error.message || "Internal server error",
    };
  }
};

export const initiateEmailVerification = async (context) => {
  const { email } = context.req.body;
  let otpKey;
  try {
    const user = await prisma.user.findUnique({
      where: { email },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    if (user.emailVerified) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Email is already verified.",
      };
    }
    const otp = generateOtp();
    otpKey = `verify-email:${email}`;
    const hashedOtp = await bcrypt.hash(otp, 10);
    await redisService.set(otpKey, JSON.stringify({ otp: hashedOtp }), 600);
    const fullName = user.fullName;
    await sendOtpMail({ to: email, otp, name: fullName });

    await createAuditLog(context, {
      userId: user.id,
      organizationId: user.organizationId || null,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.AUTH_EMAIL_VERIFY_INITIATE,
      resourceType: "user",
      resourceId: String(user.id),
      metadata: { email },
    });

    return;
  } catch (error) {
    if (otpKey) {
      await redisService.delete(otpKey);
    }
    console.error("Error initiating email verification:", error.message);
    throw error;
  }
};

export const resendEmailVerificationOtp = async (context) => {
  const { email } = context.req.body;
  try {
    const user = await prisma.user.findUnique({
      where: { email },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }
    if (user.emailVerified) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Email is already verified.",
      };
    }
    const otp = generateOtp();
    const hashedOtp = await bcrypt.hash(otp, 10);
    await redisService.set(
      `verify-email:${email}`,
      JSON.stringify({ otp: hashedOtp }),
      600,
    );
    await sendOtpMail({ to: email, otp, name: user.fullName });

    return;
  } catch (error) {
    console.error("Error resending email verification OTP:", error.message);
    throw error;
  }
};

export const verifyEmailOtp = async (context) => {
  const { email, otp } = context.req.body;
  try {
    const user = await prisma.user.findUnique({
      where: { email },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }

    if (user.emailVerified) {
      throw {
        status: HTTP_CONFLICT,
        message: "Email is already verified.",
      };
    }

    const stored = await redisService.get(`verify-email:${email}`);
    if (!stored) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "OTP expired or not found.",
      };
    }
    const parsed = JSON.parse(stored);
    const isValid = await bcrypt.compare(otp, parsed.otp);
    if (!isValid) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid OTP.",
      };
    }

    await prisma.user.update({
      where: { email },
      data: {
        emailVerified: true,
      },
    });
    await redisService.delete(`verify-email:${email}`);

    await createAuditLog(context, {
      userId: user.id,
      organizationId: user.organizationId || null,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.AUTH_EMAIL_VERIFY,
      resourceType: "user",
      resourceId: String(user.id),
      metadata: { email },
    });

    return;
  } catch (error) {
    console.error("Error verifying email OTP:", error.message);
    throw error;
  }
};
