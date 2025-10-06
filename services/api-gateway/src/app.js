const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");

const Logger = require("@leed-ai/logger");
const { errorHandler } = require("@leed-ai/errors");
const { mongodb, redis } = require("@leed-ai/database");
const { setupProxyMiddleware } = require("./routes/proxy");

const app = express();
const logger = new Logger("api-gateway");

// Configure trust proxy for Kubernetes deployment
// This allows Express to trust X-Forwarded-For headers from load balancers
app.set("trust proxy", true);

app.use(helmet());
app.use(compression());

app.use(
  cors({
    origin: "*",
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);

app.use(
  morgan("combined", {
    stream: {
      write: (message) => logger.http(message.trim()),
    },
  })
);

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "api-gateway",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

setupProxyMiddleware(app);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Green AI API Gateway",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      message: "Route not found for API Gateway",
      code: "ROUTE_NOT_FOUND",
    },
  });
});

app.use(errorHandler);

async function initializeConnections() {
  try {
    if (process.env.MONGODB_URI) {
      await mongodb.connect(process.env.MONGODB_URI);
    }

    if (process.env.REDIS_URI) {
      await redis.connect(process.env.REDIS_URI);
    }
  } catch (error) {
    logger.error("Failed to initialize database connections:", error);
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
