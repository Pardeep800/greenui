const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const { mongodb, redis } = require("@leed-ai/database");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");

const { initializeRBACGraceful, cleanupRBAC } = require("./utils/rbacStartup");

const authRoutes = require("./routes/authRoute");
const roleRoutes = require("./routes/roles");
const permissionRoutes = require("./routes/permissions");
const userRoleRoutes = require("./routes/user-roles");
const checkRoutes = require("./routes/check");
const superAdminRoutes = require("./routes/superAdmin");

const userProfileRoutes = require("./routes/userProfiles");
const teamRoutes = require("./routes/teams");
const organizationRoutes = require("./routes/organizations");

const logger = new Logger("auth-service");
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
  origin: (process.env.CORS_ORIGIN || "http://localhost:4000").split(","),
  credentials: process.env.CORS_CREDENTIALS === "true",
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Service-Token",
    "X-Correlation-ID",
    "X-Requested-With",
    "X-Super-Admin-Key",
    "X-Request-Signature",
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
      service: "auth-service",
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
    message: "Green AI Auth Service",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.use("/", authRoutes);
app.use("/roles", roleRoutes);
app.use("/permissions", permissionRoutes);
app.use("/user-roles", userRoleRoutes);
app.use("/check", checkRoutes);
app.use("/system/admin", superAdminRoutes);

app.use("/users", userProfileRoutes);
app.use("/teams", teamRoutes);
app.use("/organizations", organizationRoutes);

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
  const maxRetries = 5;
  let retries = 0;

  while (retries < maxRetries) {
    try {
      logger.info("Starting Auth Service initialization...");

      if (process.env.MONGODB_URI) {
        await mongodb.connect(process.env.MONGODB_URI);

        try {
          await cleanupRBAC();
          logger.info("✅ RBAC cleanup completed successfully");
          await initializeRBACGraceful();
          logger.info("✅ RBAC system initialized successfully");
        } catch (error) {
          logger.error("❌ Failed to initialize RBAC system:", error);
          throw error;
        }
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

      try {
        const { getAuthEventSubscriber } = require("./events/eventSubscriber");
        const eventSubscriber = getAuthEventSubscriber();
        await eventSubscriber.initialize();
        logger.info("✅ Event subscriber initialized successfully");
      } catch (eventError) {
        logger.warn(
          "⚠️ Event subscriber initialization failed:",
          eventError.message
        );
      }

      logger.info("🚀 Auth Service initialization completed successfully");
      break;
    } catch (error) {
      retries++;
      logger.error(
        `❌ Failed to initialize Auth Service (attempt ${retries}/${maxRetries}):`,
        error
      );

      if (retries >= maxRetries) {
        logger.error("❌ Max retries reached. Exiting...");
        throw error;
      }

      logger.info(`⏳ Retrying in 5 seconds...`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received, starting graceful shutdown...`);

  try {
    // Disconnect event subscriber
    try {
      const { getAuthEventSubscriber } = require("./events/eventSubscriber");
      const eventSubscriber = getAuthEventSubscriber();
      await eventSubscriber.disconnect();
      logger.info("✅ Event subscriber disconnected");
    } catch (eventError) {
      logger.warn(
        "⚠️ Event subscriber disconnection failed:",
        eventError.message
      );
    }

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
