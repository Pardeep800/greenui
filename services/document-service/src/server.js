require("dotenv").config();
const { app, initializeConnections } = require("./app");
const Logger = require("@leed-ai/logger");

const logger = new Logger("document-service-server");
const PORT = process.env.PORT || 3004;

async function startServer() {
  try {
    logger.info("Starting Document Service...");

    const requiredEnvVars = ["MONGODB_URI"];
    const missingEnvVars = requiredEnvVars.filter(
      (varName) => !process.env[varName]
    );

    if (missingEnvVars.length > 0) {
      logger.warn(
        `Missing environment variables: ${missingEnvVars.join(", ")}`
      );
    }

    await initializeConnections();
    logger.info("Database connections initialized");

    const server = app.listen(PORT, () => {
      logger.info(`🚀 Document Service server running on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || "development"}`);
      logger.info(`Process ID: ${process.pid}`);
    });

    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        logger.error(`Port ${PORT} is already in use`);
      } else {
        logger.error("Server error:", error);
      }
      process.exit(1);
    });

    process.on("uncaughtException", (error) => {
      logger.error("Uncaught Exception:", error);
      process.exit(1);
    });

    process.on("unhandledRejection", (reason, promise) => {
      logger.error("Unhandled Rejection at:", promise, "reason:", reason);
      process.exit(1);
    });

    return server;
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer().catch((error) => {
  logger.error("Startup error:", error);
  process.exit(1);
});
