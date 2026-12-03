import prisma from "../config/prismaClient.js";
import { getIpAddress, getOrganizationId, getUserId } from "../utils/helper.js";
import { parseUserAgent } from "../utils/userAgentHelper.js";


const SENSITIVE_KEYS = new Set([
  "password",
  "confirmPassword",
  "token",
  "refreshToken",
  "refresh_token",
  "authorization",
  "otp",
]);

const sanitizeValue = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value && typeof value === "object") {
    return Object.entries(value).reduce((acc, [key, nestedValue]) => {
      acc[key] = SENSITIVE_KEYS.has(key)
        ? "[REDACTED]"
        : sanitizeValue(nestedValue);
      return acc;
    }, {});
  }

  return value;
};

const getActorUserId = (req) => {
  if (!req) return null;
  return req.user?.sub || req.user?.id || getUserId(req.headers) || null;
};

const getActorOrganizationId = (req) => {
  if (!req) return null;
  return req.user?.organization_id || getOrganizationId(req.headers) || null;
};

const getRoutePath = (req) => {
  if (!req) return null;
  if (req.baseUrl && req.route?.path) {
    return `${req.baseUrl}${req.route.path}`;
  }

  return req.originalUrl || req.url || null;
};

export const createAuditLog = async (context, payload, options = {}) => {
  const req = context?.req || context;
  const client = options.tx || prisma;

  try {
    const deviceInfo = req ? parseUserAgent(req) : {};
    const baseMetadata = payload.metadata ? sanitizeValue(payload.metadata) : {};
    const roleSlug =
      payload.role_slug ||
      (typeof baseMetadata === "object" ? baseMetadata.role_slug : null) ||
      req?.user?.role ||
      req?.user?.role_slug ||
      req?.user?.roleSlug ||
      null;

    const enrichedMetadata = {
      ...(typeof baseMetadata === "object" ? baseMetadata : { value: baseMetadata }),
      ...(roleSlug && { role_slug: roleSlug }),
      browser: payload.browser || deviceInfo.browser || "Unknown",
      os: payload.os || deviceInfo.os || "Unknown",
      device_type: payload.device_type || deviceInfo.device_type || "Desktop",
    };

    await client.auditLog.create({
      data: {
        userId: payload.userId ?? getActorUserId(req),
        targetUserId: payload.targetUserId ?? null,
        organizationId: payload.organizationId ?? getActorOrganizationId(req),
        action: payload.action,
        resourceType: payload.resourceType,
        resourceId:
          payload.resourceId !== undefined && payload.resourceId !== null
            ? String(payload.resourceId)
            : null,
        metadata: enrichedMetadata,
        status: payload.status || "success",
        ipAddress: payload.ipAddress || (req ? getIpAddress(req) : null),
        userAgent: payload.userAgent || (req?.headers ? req.headers["user-agent"] : null),
        method: payload.method || (req ? req.method : null),
        routePath: payload.routePath || getRoutePath(req),
      },
    });
  } catch (error) {
    console.error("Audit log write failed:", error.message);
  }
};

