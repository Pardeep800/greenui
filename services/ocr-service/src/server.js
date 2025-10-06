require("dotenv").config();
const { app, initializeConnections } = require("./app");
const Logger = require("@leed-ai/logger");

const logger = new Logger("ocr-service");
const PORT = process.env.PORT || 3006;

async function startServer() {
  try {
    await initializeConnections();



    const server = app.listen(PORT, () => {
      logger.info(`🚀 OCR Service server running on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || "development"}`);
    });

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

startServer();
