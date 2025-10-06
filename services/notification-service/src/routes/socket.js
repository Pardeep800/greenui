const express = require("express");
const { getSocketService } = require("../services/socketService");
const { getOcrEventHandler } = require("../handlers/ocrEventHandler");
const Logger = require("@leed-ai/logger");

const router = express.Router();
const logger = new Logger("socket-routes");

router.get("/health", (req, res) => {
  try {
    const socketService = getSocketService();
    const ocrEventHandler = getOcrEventHandler();

    const stats = {
      socketService: socketService.getStats(),
      ocrEventHandler: ocrEventHandler.getStats(),
      timestamp: new Date().toISOString(),
    };

    res.json({
      success: true,
      message: "Socket.IO service health check",
      data: stats,
    });
  } catch (error) {
    logger.error("Socket health check failed:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get socket service health",
    });
  }
});

router.get("/clients", (req, res) => {
  try {
    const socketService = getSocketService();
    const clients = socketService.getConnectedClients();

    res.json({
      success: true,
      message: "Connected clients information",
      data: clients,
    });
  } catch (error) {
    logger.error("Failed to get connected clients:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get connected clients",
    });
  }
});

router.get("/info", (req, res) => {
  try {
    const socketService = getSocketService();

    const info = {
      socketService: socketService.getStats(),
      endpoints: {
        websocket: `ws://localhost:${process.env.PORT || 3005}`,
        polling: `http://localhost:${process.env.PORT || 3005}/socket.io/`,
      },
      events: {
        client_to_server: [
          "subscribe:ocr",
          "unsubscribe:ocr",
          "subscribe:project",
          "unsubscribe:project",
          "ping",
        ],
        server_to_client: [
          "connected",
          "ocr:update",
          "project:ocr_update",
          "subscribed:ocr",
          "unsubscribed:ocr",
          "subscribed:project",
          "unsubscribed:project",
          "pong",
          "error",
        ],
      },
      auth: {
        required: true,
        method: "JWT Bearer Token",
        header: "Authorization: Bearer <token>",
        socketAuth: "socket.handshake.auth.token",
      },
    };

    res.json({
      success: true,
      message: "Socket.IO service information",
      data: info,
    });
  } catch (error) {
    logger.error("Failed to get socket info:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get socket service info",
    });
  }
});

router.post("/broadcast/test", (req, res) => {
  try {
    const { userId, organizationId, event, data } = req.body;
    const socketService = getSocketService();

    if (userId) {
      socketService.broadcastToUser(
        userId,
        event || "test:message",
        data || { message: "Test broadcast to user" }
      );
    } else if (organizationId) {
      socketService.broadcastToOrganization(
        organizationId,
        event || "test:message",
        data || { message: "Test broadcast to organization" }
      );
    } else {
      return res.status(400).json({
        success: false,
        error: "Either userId or organizationId is required",
      });
    }

    res.json({
      success: true,
      message: "Test broadcast sent",
      data: { userId, organizationId, event, data },
    });
  } catch (error) {
    logger.error("Failed to send test broadcast:", error);
    res.status(500).json({
      success: false,
      error: "Failed to send test broadcast",
    });
  }
});

router.post("/ocr/simulate", (req, res) => {
  try {
    const { jobId, projectId, userId, eventType, data } = req.body;

    if (!jobId || !eventType) {
      return res.status(400).json({
        success: false,
        error: "jobId and eventType are required",
      });
    }

    const socketService = getSocketService();

    const simulatedEventData = {
      jobId,
      projectId,
      userId,
      data: {
        eventType,
        timestamp: new Date().toISOString(),
        ...data,
      },
    };

    socketService.broadcastOcrUpdate(simulatedEventData);

    res.json({
      success: true,
      message: "OCR event simulation sent",
      data: simulatedEventData,
    });
  } catch (error) {
    logger.error("Failed to simulate OCR event:", error);
    res.status(500).json({
      success: false,
      error: "Failed to simulate OCR event",
    });
  }
});

module.exports = router;
