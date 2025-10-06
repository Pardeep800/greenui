const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const { mongodb, redis } = require("@leed-ai/database");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { getEventBus } = require("@leed-ai/event-bus");

const locationRoutes = require("./routes/locationRoutes");
const seederRoutes = require("./routes/seederRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const leedCreditsRoutes = require("./routes/leedCreditsRoutes");

const logger = new Logger("config-service");
const app = express();

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

const corsOptions = {
  origin: (process.env.CORS_ORIGIN || "http://localhost:4001").split(","),
  credentials: process.env.CORS_CREDENTIALS === "true",
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "configorization",
    "X-Service-Token",
    "X-Correlation-ID",
    "X-Requested-With",
  ],
  exposedHeaders: ["X-Total-Count", "X-Page-Count"],
};

app.use(cors(corsOptions));

app.use(compression());

app.use((req, res, next) => {
  req.setTimeout(parseInt(process.env.REQUEST_TIMEOUT) || 30000, () => {
    logger.error("Request timeout for:", req.url);
    if (!res.headersSent) {
      res.status(408).json({
        success: false,
        error: {
          message: "Request timeout",
          code: "REQUEST_TIMEOUT",
        },
      });
    }
  });
  next();
});

app.use(
  express.json({
    limit: process.env.EXPRESS_JSON_LIMIT || "10mb",
    timeout: parseInt(process.env.REQUEST_TIMEOUT) || 30000,
    verify: (req, res, buf, encoding) => {
      if (buf && buf.length === 0) {
        logger.warn("Empty request body received");
      }
    },
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.EXPRESS_URLENCODED_LIMIT || "10mb",
    timeout: parseInt(process.env.REQUEST_TIMEOUT) || 30000,
  })
);

app.use((req, res, next) => {
  req.id = require("crypto").randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
});

if (process.env.NODE_ENV === "production") {
  app.use(
    morgan("combined", {
      stream: {
        write: (message) => logger.info(message.trim()),
      },
    })
  );
} else {
  app.use(
    morgan("dev", {
      stream: {
        write: (message) => logger.info(message.trim()),
      },
    })
  );
}

app.use((req, res, next) => {
  logger.info(`${req.method} ${req.url}`, {
    body: req.method !== "GET" ? JSON.stringify(req.body) : undefined,
    headers: req.headers,
    ip: req.ip || req.connection.remoteAddress,
    requestId: req.id,
  });
  next();
});

app.use((req, res, next) => {
  req.startTime = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - req.startTime;
    logger.info(
      `${req.method} ${req.path} - ${res.statusCode} - ${duration}ms`
    );
  });
  next();
});

app.get("/health", async (req, res) => {
  try {
    const checks = {
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      service: "config-service",
      status: "healthy",
    };

    try {
      checks.database = {
        mongodb: mongodb.isConnected(),
        redis: redis.isConnected(),
      };
    } catch (error) {
      checks.database = {
        mongodb: false,
        redis: false,
      };
      checks.status = "degraded";
    }

    const statusCode = checks.status === "healthy" ? 200 : 503;

    res.status(statusCode).json({
      success: true,
      data: checks,
    });
  } catch (error) {
    logger.error("Health check failed:", error);
    res.status(503).json({
      success: false,
      error: {
        message: "Health check failed",
        code: "HEALTH_CHECK_FAILED",
      },
    });
  }
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Green AI config Service",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.use("/", locationRoutes);
app.use("/seed", seederRoutes);
app.use("/", categoryRoutes);
app.use("/", leedCreditsRoutes);

app.use("*", (req, res) => {
  logger.warn(`Route not found: ${req.method} ${req.url}`);
  res.status(404).json({
    success: false,
    error: {
      message: "Route not found",
      code: "ROUTE_NOT_FOUND",
      path: req.originalUrl,
      method: req.method,
    },
  });
});

app.use(errorHandler);

async function initializeConnections() {
  const maxRetries = parseInt(process.env.MAX_RETRIES) || 5;
  let retries = 0;

  while (retries < maxRetries) {
    try {
      logger.info("Starting config Service initialization...");

      if (process.env.MONGODB_URI) {
        await mongodb.connect(process.env.MONGODB_URI);
        logger.info("✅ MongoDB connected successfully");
      } else {
        logger.warn("⚠️ MongoDB URI not provided");
      }

      if (process.env.REDIS_URI) {
        await redis.connect(process.env.REDIS_URI);
        logger.info("✅ Redis connected successfully");
      } else {
        logger.warn("⚠️ Redis URI not provided");
      }

      // Initialize Event Bus for audit logging
      try {
        const eventBus = getEventBus();
        await eventBus.connect();
      } catch (error) {
        logger.warn("⚠️ Event Bus connection failed:", error.message);
      }

      logger.info("🚀 config Service initialization completed successfully");
      break;
    } catch (error) {
      retries++;
      logger.error(
        `❌ Failed to initialize config Service (attempt ${retries}/${maxRetries}):`,
        error
      );

      if (retries >= maxRetries) {
        logger.error("❌ Max retries reached. Exiting...");
        throw error;
      }

      logger.info(
        `⏳ Retrying in ${parseInt(process.env.RETRY_DELAY) / 1000 || 5} seconds...`
      );
      await new Promise((resolve) =>
        setTimeout(resolve, parseInt(process.env.RETRY_DELAY) || 5000)
      );
    }
  }
}

const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received, starting graceful shutdown...`);

  try {
    await mongodb.disconnect();
    logger.info("✅ MongoDB disconnected");

    await redis.disconnect();
    logger.info("✅ Redis disconnected");

    logger.info("✅ Graceful shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("❌ Error during graceful shutdown:", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

process.on("uncaughtException", (error) => {
  logger.error("Uncaught Exception:", error);
  gracefulShutdown("UNCAUGHT_EXCEPTION");
});

process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
  gracefulShutdown("UNHANDLED_REJECTION");
});

module.exports = { app, initializeConnections };
