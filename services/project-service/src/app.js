const express = require("express");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");
const {
  getEventBusIntegration,
} = require("./integrations/eventBusIntegration");
const { getProjectEventSubscriber } = require("./events/eventSubscriber");

const app = express();
const logger = new Logger("project-service");

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

app.use(express.json({ limit: process.env.EXPRESS_JSON_LIMIT || "10mb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.EXPRESS_URLENCODED_LIMIT || "10mb",
  })
);

const projectRoutes = require("./routes/projectRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const ocrRoutes = require("./routes/ocrRoutes");
const leedTrackerRoutes = require("./routes/leedTrackerRoutes");
const meetingNoteRoutes = require("./routes/meetingNoteRoutes");
const rfiRoutes = require("./routes/rfiRoutes");

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "project-service",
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
    message: "Green AI Project Service",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    endpoints: {
      health: "/health",
      projects: "/api/projects",
      projectsMinimal: "/api/projects/minimal",
      ocr: "/api/projects/ocr",
      meetingNotes: "/api/meeting-notes",
      rfis: "/api/rfis",
    },
  });
});

app.use("/", projectRoutes);
app.use("/", dashboardRoutes);
app.use("/ocr", ocrRoutes);
app.use("/", leedTrackerRoutes);
app.use("/", meetingNoteRoutes);
app.use("/", rfiRoutes);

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

    // Initialize the Project Event Subscriber for score updates
    try {
      const projectEventSubscriber = getProjectEventSubscriber();
      await projectEventSubscriber.initialize();
      logger.info("Project Event Subscriber initialized successfully");
    } catch (subscriberError) {
      logger.warn(
        "Project Event Subscriber initialization failed:",
        subscriberError.message
      );
    }

    logger.info("Database connections initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize database connections:", error);
    throw error;
  }
}

const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received, shutting down gracefully`);
  try {
    await mongodb.disconnect();
    await redis.disconnect();
    logger.info("Database connections closed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

module.exports = { app, initializeConnections };
