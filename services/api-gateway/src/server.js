require("dotenv").config();
const http = require("http");
const { app, initializeConnections } = require("./app");
const Logger = require("@leed-ai/logger");

const logger = new Logger("api-gateway");
const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // Initialize database connections
    await initializeConnections();

    // Create HTTP server to handle both HTTP and WebSocket connections
    const server = http.createServer(app);

    // Start the server
    server.listen(PORT, () => {
      logger.info(`🚀 API Gateway server running on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || "development"}`);
      logger.info(`WebSocket proxy support enabled for /api/notifications`);
    });

    // Handle server errors
    server.on("error", (error) => {
      logger.error("Server error:", error);
      process.exit(1);
    });

    return server;
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

// Start the server
startServer();
