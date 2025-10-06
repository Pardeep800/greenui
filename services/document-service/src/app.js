const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");
const FolderStructureListener = require("./events/folderStructureListener");
const StorageEventListener = require("./events/storageEventListener");

const app = express();
const logger = new Logger("document-service");

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

const documentRoutes = require("./routes/documents");
const fileRoutes = require("./routes/files");
const folderRoutes = require("./routes/folderRoutes");
const leedPromptRoutes = require("./routes/leedPrompts");
const storageRoutes = require("./routes/storageRoutes");

app.use(helmet());
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",")
      : ["http://localhost:3000"],
    credentials: true,
  })
);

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
    service: "document-service",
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
    message: "Green AI Document Service",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.use("/", documentRoutes);
app.use("/structure", folderRoutes);
app.use("/files", fileRoutes);
app.use("/leed", leedPromptRoutes);
app.use("/storage", storageRoutes);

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

    const folderStructureListener = new FolderStructureListener();
    await folderStructureListener.initialize();
    logger.info("Folder structure event listener initialized successfully");

    const storageEventListener = new StorageEventListener();
    await storageEventListener.initialize();
    logger.info("Storage event listener initialized successfully");

    logger.info("Database connections and services initialized successfully");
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
