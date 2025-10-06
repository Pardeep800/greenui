const express = require("express");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");

const { getAuditEventSubscriber } = require("./events/eventSubscriber");

const app = express();
const logger = new Logger("audit-service");

app.set("trust proxy", true);

app.use(express.json({ limit: process.env.EXPRESS_JSON_LIMIT || "10mb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.EXPRESS_URLENCODED_LIMIT || "10mb",
  })
);

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "audit-service",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      mongodb: mongodb.isConnected(),
      redis: redis.isConnected(),
    },
  });
});

const auditRoutes = require("./routes/auditRoutes");
app.use("/", auditRoutes);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Green AI Audit Service",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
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

    const eventSubscriber = getAuditEventSubscriber();
    await eventSubscriber.initialize();
    logger.info("Event subscriber initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize database connections:", error);
    throw error;
  }
}

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down gracefully");
  await mongodb.disconnect();
  await redis.disconnect();
  process.exit(0);
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received, shutting down gracefully");
  await mongodb.disconnect();
  await redis.disconnect();
  process.exit(0);
});

module.exports = { app, initializeConnections };
