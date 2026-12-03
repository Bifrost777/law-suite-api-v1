import { checkRateLimit } from "../utils/rateLimitHelper.js";
import { response } from "../transformers/index.js";
import { HTTP_TOO_MANY_REQUESTS } from "../utils/constants.js";
import { getIpAddress, getUserId } from "../utils/helper.js";

/**
 * General rate limit middleware.
 *
 * @param {Object} options
 * @param {number}   options.limit            - Max requests allowed (default: 5)
 * @param {number}   options.windowInSeconds  - Time window in seconds (default: 60)
 * @param {string}   options.route            - Route identifier for the rate limit key
 * @param {Function} options.keyResolver      - Custom function to resolve the rate limit key from req
 * @param {string}   options.customMessage    - Custom error message
 * @returns {Function} Express middleware
 */
export const rateLimitMiddleware = (options = {}) => {
  const {
    limit = 5,
    windowInSeconds = 60,
    route = "default",
    keyResolver,
    customMessage = "Too many requests.",
  } = options;

  return async (req, res, next) => {
    const context = { req, res };

    try {
      let identifier;
      if (keyResolver) {
        identifier = keyResolver(req);
      } else {
        const userId = await getUserId(req.headers);
        identifier = userId || getIpAddress(req);
      }

      const result = await checkRateLimit({
        userId: identifier,
        route,
        limit,
        windowInSeconds,
      });

      res.setHeader("X-RateLimit-Limit", limit);
      res.setHeader("X-RateLimit-Remaining", result.remaining);
      res.setHeader("X-RateLimit-Reset", result.ttl);

      const errorMsg = `${customMessage} Try again in ${result.ttl} seconds.`;

      if (!result.allowed) {
        return response(context, HTTP_TOO_MANY_REQUESTS, errorMsg, {
          message: errorMsg,
        });
      }

      next();
    } catch (err) {
      console.log("Rate limit middleware error:", err.message);
      next();
    }
  };
};
