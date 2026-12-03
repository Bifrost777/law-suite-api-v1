import redisClient from "../config/redisClientConfig.js";

/**
 * Check rate limit for a given user/route combination using Redis.
 *
 * @param {Object} params
 * @param {string} params.userId    - Unique identifier (user ID or IP address)
 * @param {string} params.route     - Route identifier (e.g. "initiate-registration")
 * @param {number} params.limit     - Max requests allowed in the window
 * @param {number} params.windowInSeconds - Time window in seconds
 * @returns {Promise<{ allowed: boolean, remaining: number, ttl: number }>}
 */
export const checkRateLimit = async ({
  userId,
  route,
  limit,
  windowInSeconds,
}) => {
  const key = `ratelimit:${route}:${userId}`;

  try {
    const current = await redisClient.incr(key);

    // Set expiry only on the first request (when count becomes 1)
    if (current === 1) {
      await redisClient.expire(key, windowInSeconds);
    }

    const ttl = await redisClient.ttl(key);

    if (current > limit) {
      return {
        allowed: false,
        remaining: 0,
        ttl: ttl > 0 ? ttl : windowInSeconds,
      };
    }

    return {
      allowed: true,
      remaining: limit - current,
      ttl: ttl > 0 ? ttl : windowInSeconds,
    };
  } catch (error) {
    console.error("Rate limit check failed:", error.message);
    // Fail open — allow the request if Redis is down
    return { allowed: true, remaining: limit, ttl: 0 };
  }
};
