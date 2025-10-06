const express = require("express");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");
const {
  getEventBusIntegration,
} = require("./integrations/eventBusIntegration");

const app = express();
const logger = new Logger("ocr-service");

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

app.use(express.json({ limit: process.env.EXPRESS_JSON_LIMIT || "50mb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.EXPRESS_URLENCODED_LIMIT || "50mb",
  })
);

const ocrRoutes = require("./routes/ocrRoutes");

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "ocr-service",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      mongodb: mongodb.isConnected(),
      redis: redis.isConnected(),
    },
  });
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "LEED AI OCR Service with ChatGPT Integration",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    endpoints: {
      health: "/health",
      ocr: "/api/ocr",
    },
  });
});

app.use("/", ocrRoutes);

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

    try {
      await getEventBusIntegration();
      logger.info("Event bus integration initialized");
    } catch (eventBusError) {
      logger.warn(
        "Event bus initialization failed, continuing without it:",
        eventBusError.message
      );
    }

    logger.info("Database connections initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize database connections:", error);
    throw error;
  }
}

const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  try {
    if (mongodb.isConnected()) {
      await mongodb.disconnect();
      logger.info("MongoDB disconnected");
    }

    if (redis.isConnected()) {
      await redis.disconnect();
      logger.info("Redis disconnected");
    }

    logger.info("Graceful shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

module.exports = { app, initializeConnections };
