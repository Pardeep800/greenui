require("dotenv").config();
const http = require("http");
const { app, initializeConnections } = require("./app");
const { getSocketService } = require("./services/socketService");
const { getOcrEventHandler } = require("./handlers/ocrEventHandler");
const Logger = require("@leed-ai/logger");

const logger = new Logger("notification-service");
const PORT = process.env.PORT || 3005;

async function startServer() {
  try {
    logger.info("🚀 Starting Green AI Notification Service...");

    // Initialize database connections
    await initializeConnections();

    // Create HTTP server
    const server = http.createServer(app);

    // Initialize Socket.IO service
    const socketService = getSocketService();
    socketService.initialize(server);

    // Initialize OCR event handler
    const ocrEventHandler = getOcrEventHandler();
    await ocrEventHandler.initialize();

    // Start the server
    server.listen(PORT, () => {
      logger.info(`🚀 Notification Service server running on port ${PORT}`);
      logger.info(`📡 Socket.IO server ready for connections`);
      logger.info(`🔄 Event handlers initialized and listening`);
      logger.info(`Environment: ${process.env.NODE_ENV || "development"}`);
    });

    // Handle server errors
    server.on("error", (error) => {
      logger.error("Server error:", error);
      process.exit(1);
    });

    // Graceful shutdown
    process.on("SIGTERM", async () => {
      logger.info("SIGTERM received, shutting down gracefully");

      try {
        await ocrEventHandler.shutdown();
        server.close(() => {
          logger.info("✅ Server closed");
          process.exit(0);
        });
      } catch (error) {
        logger.error("❌ Error during shutdown:", error);
        process.exit(1);
      }
    });

    process.on("SIGINT", async () => {
      logger.info("SIGINT received, shutting down gracefully");

      try {
        await ocrEventHandler.shutdown();
        server.close(() => {
          logger.info("✅ Server closed");
          process.exit(0);
        });
      } catch (error) {
        logger.error("❌ Error during shutdown:", error);
        process.exit(1);
      }
    });

    return server;
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

// Start the server
startServer();
