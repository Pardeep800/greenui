const express = require("express");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");

const notificationRoutes = require("./routes/notifications");
const bravoRoutes = require("./routes/bravo");
const socketRoutes = require("./routes/socket");
const {
  getNotificationEventBusIntegration,
} = require("./integrations/eventBusIntegration");

const app = express();
const logger = new Logger("notification-service");

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "notification-service",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      mongodb: mongodb.isConnected(),
      redis: redis.isConnected(),
    },
    brevo: {
      configured: !!process.env.BREVO_API_KEY,
    },
  });
});

app.use("/", [notificationRoutes, bravoRoutes]);
app.use("/socket", socketRoutes);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Green AI Notification Service",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    features: {
      bravo: true,
      email: true,
      templates: true,
      analytics: true,
    },
  });
});

app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      message: "Route not found",
      code: "ROUTE_NOT_FOUND",
    },
  });
});

app.use(errorHandler);

let eventBusIntegration = null;

async function initializeConnections() {
  try {
    if (process.env.MONGODB_URI) {
      await mongodb.connect(process.env.MONGODB_URI);
      logger.info("MongoDB connected successfully");
    }

    if (process.env.REDIS_URI) {
      await redis.connect(process.env.REDIS_URI);
      logger.info("Redis connected successfully");
    }

    if (process.env.SENDGRID_API_KEY) {
      logger.info("SendGrid API key found - email service ready");
    } else {
      logger.warn(
        "SendGrid API key not found - email functionality will be limited"
      );
    }

    if (process.env.BREVO_API_KEY) {
      logger.info("Brevo API key found - email service ready");
    } else {
      logger.warn(
        "Brevo API key not found - email functionality will be limited"
      );
    }

    // Initialize Event Bus Integration
    try {
      eventBusIntegration = getNotificationEventBusIntegration();
      await eventBusIntegration.initialize();
      logger.info("✅ Event Bus Integration initialized successfully");
    } catch (error) {
      logger.error("❌ Failed to initialize Event Bus Integration:", error);
      throw error;
    }

    logger.info("All database connections initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize database connections:", error);
    throw error;
  }
}

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down gracefully");

  if (eventBusIntegration) {
    await eventBusIntegration.shutdown();
  }

  await mongodb.disconnect();
  await redis.disconnect();
  process.exit(0);
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received, shutting down gracefully");

  if (eventBusIntegration) {
    await eventBusIntegration.shutdown();
  }

  await mongodb.disconnect();
  await redis.disconnect();
  process.exit(0);
});

module.exports = { app, initializeConnections };
