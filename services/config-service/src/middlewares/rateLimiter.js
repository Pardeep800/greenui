const Redis = require("ioredis");
const Logger = require("@leed-ai/logger");

const logger = new Logger("rate-limiter");

class RateLimiter {
  constructor() {
    this.redisConnected = false;
    this.redis = new Redis(process.env.REDIS_URI || "redis://localhost:6379", {
      retryDelayOnFailover: parseInt(process.env.REDIS_RETRY_DELAY) || 100,
      maxRetriesPerRequest: parseInt(process.env.REDIS_MAX_RETRIES) || 3,
      lazyConnect: true,
    });

    this.redis.on("error", (error) => {
      logger.error("Redis connection error:", error);
      this.redisConnected = false;
    });

    this.redis.on("connect", () => {
      logger.info("Connected to Redis for rate limiting");
      this.redisConnected = true;
    });

    this.redis.on("ready", () => {
      logger.info("Redis ready for rate limiting");
      this.redisConnected = true;
    });

    this.redis.on("close", () => {
      logger.warn("Redis connection closed");
      this.redisConnected = false;
    });

    // Try to connect immediately
    this.redis.connect().catch((error) => {
      logger.error("Failed to connect to Redis:", error);
      this.redisConnected = false;
    });
  }

  create(name, maxRequests, windowMs, options = {}) {
    return async (req, res, next) => {
      try {
        // Skip rate limiting if Redis is not available
        if (!this.redis || !this.redisConnected) {
          logger.warn("Rate limiting skipped - Redis not available", {
            name,
            redisExists: !!this.redis,
            redisConnected: this.redisConnected,
          });
          return next();
        }

        const identifier = this.getIdentifier(req, options);
        const key = `rate_limit:${name}:${identifier}`;

        const current = await this.redis.get(key);
        const count = current ? parseInt(current) : 0;

        if (count >= maxRequests) {
          const ttl = await this.redis.ttl(key);
          const resetTime = Date.now() + ttl * 1000;

          logger.warn("Rate limit exceeded", {
            name,
            identifier,
            count,
            maxRequests,
            windowMs,
            resetTime,
          });

          return res.status(429).json({
            success: false,
            error: {
              message: "Too many requests",
              code: "RATE_LIMIT_EXCEEDED",
              retryAfter: ttl,
              resetTime,
            },
          });
        }

        const pipeline = this.redis.pipeline();
        pipeline.incr(key);

        if (count === 0) {
          pipeline.pexpire(key, windowMs);
        }

        await pipeline.exec();

        const remaining = Math.max(0, maxRequests - count - 1);
        const resetTime = Date.now() + windowMs;

        res.set({
          "X-RateLimit-Limit": maxRequests.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": Math.ceil(resetTime / 1000).toString(),
          "X-RateLimit-Window": Math.ceil(windowMs / 1000).toString(),
        });

        next();
      } catch (error) {
        logger.error("Rate limiter error:", error);
        // In case of error, we should still apply rate limiting for security
        // So let's not call next() here, instead return an error
        return res.status(500).json({
          success: false,
          error: {
            message: "Rate limiter error",
            code: "RATE_LIMITER_ERROR",
          },
        });
      }
    };
  }

  getIdentifier(req, options = {}) {
    if (options.keyGenerator) {
      return options.keyGenerator(req);
    }

    if (req.user?.userId) {
      return `user:${req.user.userId}`;
    }

    if (req.body?.email) {
      return `email:${req.body.email}`;
    }

    return `ip:${this.getClientIP(req)}`;
  }

  getClientIP(req) {
    return (
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.headers["x-real-ip"] ||
      req.connection.remoteAddress ||
      req.socket.remoteAddress ||
      req.ip ||
      "unknown"
    );
  }

  async reset(name, identifier) {
    try {
      if (!this.redis || !this.redisConnected) {
        logger.warn("Cannot reset rate limit - Redis not available", {
          name,
          identifier,
        });
        return;
      }

      const key = `rate_limit:${name}:${identifier}`;
      await this.redis.del(key);
      logger.info("Rate limit reset", { name, identifier });
    } catch (error) {
      logger.error("Failed to reset rate limit:", error);
      throw error;
    }
  }

  async getStatus(name, identifier) {
    try {
      if (!this.redis || !this.redisConnected) {
        logger.warn("Cannot get rate limit status - Redis not available", {
          name,
          identifier,
        });
        return {
          current: 0,
          ttl: 0,
          resetTime: null,
        };
      }

      const key = `rate_limit:${name}:${identifier}`;
      const [current, ttl] = await Promise.all([
        this.redis.get(key),
        this.redis.ttl(key),
      ]);

      return {
        current: current ? parseInt(current) : 0,
        ttl: ttl > 0 ? ttl : 0,
        resetTime: ttl > 0 ? Date.now() + ttl * 1000 : null,
      };
    } catch (error) {
      logger.error("Failed to get rate limit status:", error);
      throw error;
    }
  }

  async cleanup() {
    try {
      const keys = await this.redis.keys("rate_limit:*");
      if (keys.length === 0) return;

      const pipeline = this.redis.pipeline();
      keys.forEach((key) => pipeline.ttl(key));

      const results = await pipeline.exec();
      const expiredKeys = keys.filter((key, index) => results[index][1] === -1);

      if (expiredKeys.length > 0) {
        await this.redis.del(...expiredKeys);
        logger.info(`Cleaned up ${expiredKeys.length} expired rate limit keys`);
      }
    } catch (error) {
      logger.error("Rate limit cleanup failed:", error);
    }
  }

  createSlidingWindow(name, maxRequests, windowMs, options = {}) {
    return async (req, res, next) => {
      try {
        // Skip rate limiting if Redis is not available
        if (!this.redis || !this.redisConnected) {
          logger.warn(
            "Sliding window rate limiting skipped - Redis not available",
            {
              name,
              redisExists: !!this.redis,
              redisConnected: this.redisConnected,
            }
          );
          return next();
        }

        const identifier = this.getIdentifier(req, options);
        const key = `sliding_rate_limit:${name}:${identifier}`;
        const now = Date.now();
        const windowStart = now - windowMs;

        const pipeline = this.redis.pipeline();

        pipeline.zremrangebyscore(key, "-inf", windowStart);

        pipeline.zcard(key);

        pipeline.zadd(key, now, `${now}-${Math.random()}`);

        pipeline.expire(key, Math.ceil(windowMs / 1000));

        const results = await pipeline.exec();
        const currentCount = results[1][1];

        if (currentCount >= maxRequests) {
          await this.redis.zrem(key, `${now}-${Math.random()}`);

          logger.warn("Sliding window rate limit exceeded", {
            name,
            identifier,
            currentCount,
            maxRequests,
            windowMs,
          });

          return res.status(429).json({
            success: false,
            error: {
              message: "Too many requests",
              code: "RATE_LIMIT_EXCEEDED",
              retryAfter: Math.ceil(windowMs / 1000),
            },
          });
        }

        const remaining = Math.max(0, maxRequests - currentCount);

        res.set({
          "X-RateLimit-Limit": maxRequests.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Window": Math.ceil(windowMs / 1000).toString(),
        });

        next();
      } catch (error) {
        logger.error("Sliding window rate limiter error:", error);
        // In case of error, we should still apply rate limiting for security
        return res.status(500).json({
          success: false,
          error: {
            message: "Rate limiter error",
            code: "RATE_LIMITER_ERROR",
          },
        });
      }
    };
  }
}

const rateLimiter = new RateLimiter();

module.exports = (name, maxRequests, windowMs, options = {}) => {
  return rateLimiter.create(name, maxRequests, windowMs, options);
};

module.exports.RateLimiter = RateLimiter;
module.exports.rateLimiter = rateLimiter;
