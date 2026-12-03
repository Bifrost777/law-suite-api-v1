import { verifyAccessToken } from "./jwt.js";
import redisService from "../services/redis.service.js";

/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} User ID or null
 */
export const getUserId = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.sub || null;
  } catch (error) {
    return null;
  }
};
/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} role or null
 */
export const getRole = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.role || null;
  } catch (error) {
    return null;
  }
};
/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} name  or null
 */
export const getUserName = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.full_name || null;
  } catch (error) {
    return null;
  }
};
/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} status or null
 */
export const getUserStatus = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.status || null;
  } catch (error) {
    return null;
  }
};
/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} organization ID or null
 */
export const getOrganizationId = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.organization_id || null;
  } catch (error) {
    return null;
  }
};

/**
 * Extract the user ID from the Authorization header (if present).
 * Returns null if no valid token is found.
 *
 * @param {Object} headers - Request headers
 * @returns {string|null} jti or null
 */
export const getJti = (headers) => {
  try {
    const auth = headers?.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return null;
    }
    const token = auth.split(" ")[1];
    const decoded = verifyAccessToken(token);
    return decoded?.jti || null;
  } catch (error) {
    return null;
  }
};

/**
 * Extract the client's IP address from the request.
 * Handles proxied requests (X-Forwarded-For) and direct connections.
 *
 * @param {Object} req - Express request object
 * @returns {string} IP address
 */
export const getIpAddress = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return (
    req.connection?.remoteAddress || req.socket?.remoteAddress || "unknown"
  );
};
