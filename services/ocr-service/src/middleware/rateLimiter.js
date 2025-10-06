const { redis } = require("@leed-ai/database");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("rate-limiter-middleware");

const rateLimiter = (keyPrefix, maxRequests, windowMs) => {
  return async (req, res, next) => {
    try {
      if (!redis.isConnected()) {
        logger.warn("Redis not connected, skipping rate limiting");
        return next();
      }

      const identifier = getIdentifier(req);
      const key = `ratelimit:${keyPrefix}:${identifier}`;
      const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
      const windowKey = `${key}:${windowStart}`;

      const current = await redis.incr(windowKey);

      if (current === 1) {
        await redis.expire(windowKey, Math.ceil(windowMs / 1000));
      }

      const remaining = Math.max(0, maxRequests - current);
      const resetTime = windowStart + windowMs;

      res.set({
        "X-RateLimit-Limit": maxRequests.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": Math.ceil(resetTime / 1000).toString(),
        "X-RateLimit-Window": Math.ceil(windowMs / 1000).toString(),
      });

      if (current > maxRequests) {
        logger.warn("Rate limit exceeded", {
          identifier,
          keyPrefix,
          current,
          maxRequests,
          windowMs,
        });

        const retryAfter = Math.ceil((resetTime - Date.now()) / 1000);
        res.set("Retry-After", retryAfter.toString());

        throw new CustomError(
          "Rate limit exceeded. Please try again later.",
          ErrorCodes.RATE_LIMIT_EXCEEDED,
          429,
          {
            limit: maxRequests,
            current,
            remaining: 0,
            resetTime,
            retryAfter,
          }
        );
      }

      logger.debug("Rate limit check passed", {
        identifier,
        keyPrefix,
        current,
        maxRequests,
        remaining,
      });

      next();
    } catch (error) {
      logger.error("Rate limiter error:", error);

      if (error instanceof CustomError) {
        return res.status(error.statusCode).json({
          success: false,
          error: {
            message: error.message,
            code: error.code,
            details: error.details,
          },
        });
      }

      logger.warn("Rate limiter failed, allowing request through");
      next();
    }
  };
};

function getIdentifier(req) {
  if (req.user && req.user.userId) {
    return `user:${req.user.userId}`;
  }

  const forwarded = req.headers["x-forwarded-for"];
  const ip = forwarded
    ? forwarded.split(",")[0].trim()
    : req.connection.remoteAddress;

  return `ip:${ip}`;
}

module.exports = rateLimiter;
