const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Logger = require("@leed-ai/logger");

const logger = new Logger("socket-service");

class SocketService {
  constructor() {
    this.io = null;
    this.isInitialized = false;
    this.connectedClients = new Map();
    this.userSubscriptions = new Map();
  }

  initialize(server) {
    try {
      this.io = new Server(server, {
        path: "/socket.io/",
        cors: {
          origin: process.env.FRONTEND_URL || "http://localhost:3001",
          methods: ["GET", "POST"],
          credentials: true,
        },
        transports: ["websocket", "polling"],
        allowEIO3: true,
      });

      this.setupMiddleware();
      this.setupEventHandlers();

      this.isInitialized = true;
      logger.info("✅ Socket.IO service initialized successfully");

      return this.io;
    } catch (error) {
      logger.error("❌ Failed to initialize Socket.IO service:", error);
      throw error;
    }
  }

  setupMiddleware() {
    this.io.use(async (socket, next) => {
      try {
        const token =
          socket.handshake.auth.token ||
          socket.handshake.headers.authorization?.replace("Bearer ", "");

        if (!token) {
          return next(new Error("Authentication token required"));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.userId;
        socket.organizationId = decoded.organizationId;
        socket.userInfo = {
          userId: decoded.userId,
          email: decoded.email,
          fullName: decoded.fullName,
          organizationId: decoded.organizationId,
          organizationName: decoded.organizationName,
        };

        logger.info("🔌 Socket authenticated", {
          socketId: socket.id,
          userId: socket.userId,
          organizationId: socket.organizationId,
        });

        next();
      } catch (error) {
        logger.error("❌ Socket authentication failed:", error);
        next(new Error("Authentication failed"));
      }
    });
  }

  setupEventHandlers() {
    this.io.on("connection", (socket) => {
      logger.info("🔌 Client connected", {
        socketId: socket.id,
        userId: socket.userId,
        organizationId: socket.organizationId,
      });

      this.connectedClients.set(socket.id, {
        userId: socket.userId,
        organizationId: socket.organizationId,
        userInfo: socket.userInfo,
        connectedAt: new Date(),
      });

      socket.on("subscribe:ocr", (data) => {
        this.handleOcrSubscription(socket, data);
      });

      socket.on("unsubscribe:ocr", (data) => {
        this.handleOcrUnsubscription(socket, data);
      });

      socket.on("subscribe:project", (data) => {
        this.handleProjectSubscription(socket, data);
      });

      socket.on("unsubscribe:project", (data) => {
        this.handleProjectUnsubscription(socket, data);
      });

      socket.on("ping", () => {
        socket.emit("pong", { timestamp: new Date().toISOString() });
      });

      socket.on("disconnect", (reason) => {
        logger.info("🔌 Client disconnected", {
          socketId: socket.id,
          userId: socket.userId,
          reason,
        });

        this.handleClientDisconnect(socket);
      });

      socket.on("error", (error) => {
        logger.error("🔌 Socket error:", {
          socketId: socket.id,
          userId: socket.userId,
          error: error.message,
        });
      });

      socket.emit("connected", {
        message: "Successfully connected to GREEN AI notification service",
        socketId: socket.id,
        timestamp: new Date().toISOString(),
      });
    });
  }

  handleOcrSubscription(socket, data) {
    try {
      const { jobId, projectId } = data;

      if (!jobId) {
        socket.emit("error", {
          message: "jobId is required for OCR subscription",
        });
        return;
      }

      const subscriptionKey = `ocr:${jobId}`;

      if (!this.userSubscriptions.has(socket.userId)) {
        this.userSubscriptions.set(socket.userId, new Set());
      }

      this.userSubscriptions.get(socket.userId).add(subscriptionKey);
      socket.join(subscriptionKey);

      if (projectId) {
        socket.join(`project:${projectId}`);
      }

      logger.info("📻 OCR subscription added", {
        socketId: socket.id,
        userId: socket.userId,
        jobId,
        projectId,
      });

      socket.emit("subscribed:ocr", {
        jobId,
        projectId,
        message: "Successfully subscribed to OCR updates",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("❌ OCR subscription failed:", error);
      socket.emit("error", { message: "Failed to subscribe to OCR updates" });
    }
  }

  handleOcrUnsubscription(socket, data) {
    try {
      const { jobId } = data;
      const subscriptionKey = `ocr:${jobId}`;

      if (this.userSubscriptions.has(socket.userId)) {
        this.userSubscriptions.get(socket.userId).delete(subscriptionKey);
      }

      socket.leave(subscriptionKey);

      logger.info("📻 OCR unsubscription", {
        socketId: socket.id,
        userId: socket.userId,
        jobId,
      });

      socket.emit("unsubscribed:ocr", {
        jobId,
        message: "Successfully unsubscribed from OCR updates",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("❌ OCR unsubscription failed:", error);
      socket.emit("error", {
        message: "Failed to unsubscribe from OCR updates",
      });
    }
  }

  handleProjectSubscription(socket, data) {
    try {
      const { projectId } = data;

      if (!projectId) {
        socket.emit("error", {
          message: "projectId is required for project subscription",
        });
        return;
      }

      const subscriptionKey = `project:${projectId}`;

      if (!this.userSubscriptions.has(socket.userId)) {
        this.userSubscriptions.set(socket.userId, new Set());
      }

      this.userSubscriptions.get(socket.userId).add(subscriptionKey);
      socket.join(subscriptionKey);

      logger.info("📻 Project subscription added", {
        socketId: socket.id,
        userId: socket.userId,
        projectId,
      });

      socket.emit("subscribed:project", {
        projectId,
        message: "Successfully subscribed to project updates",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("❌ Project subscription failed:", error);
      socket.emit("error", {
        message: "Failed to subscribe to project updates",
      });
    }
  }

  handleProjectUnsubscription(socket, data) {
    try {
      const { projectId } = data;
      const subscriptionKey = `project:${projectId}`;

      if (this.userSubscriptions.has(socket.userId)) {
        this.userSubscriptions.get(socket.userId).delete(subscriptionKey);
      }

      socket.leave(subscriptionKey);

      logger.info("📻 Project unsubscription", {
        socketId: socket.id,
        userId: socket.userId,
        projectId,
      });

      socket.emit("unsubscribed:project", {
        projectId,
        message: "Successfully unsubscribed from project updates",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("❌ Project unsubscription failed:", error);
      socket.emit("error", {
        message: "Failed to unsubscribe from project updates",
      });
    }
  }

  handleClientDisconnect(socket) {
    this.connectedClients.delete(socket.id);

    if (this.userSubscriptions.has(socket.userId)) {
      this.userSubscriptions.delete(socket.userId);
    }
  }

  broadcastOcrUpdate(eventData) {
    try {
      const { jobId, projectId, userId, data } = eventData;

      if (!this.isInitialized || !this.io) {
        logger.warn("⚠️ Socket.IO not initialized, skipping OCR broadcast");
        return;
      }

      const ocrRoom = `ocr:${jobId}`;
      const projectRoom = projectId ? `project:${projectId}` : null;

      const updatePayload = {
        type: "ocr_update",
        jobId,
        projectId,
        data,
        timestamp: new Date().toISOString(),
      };

      this.io.to(ocrRoom).emit("ocr:update", updatePayload);

      if (projectRoom) {
        this.io.to(projectRoom).emit("project:ocr_update", updatePayload);
      }

      logger.info("📤 OCR update broadcasted", {
        jobId,
        projectId,
        rooms: [ocrRoom, projectRoom].filter(Boolean),
        eventType: data?.eventType || "unknown",
      });
    } catch (error) {
      logger.error("❌ Failed to broadcast OCR update:", error);
    }
  }

  broadcastToUser(userId, event, data) {
    try {
      if (!this.isInitialized || !this.io) {
        logger.warn("⚠️ Socket.IO not initialized, skipping user broadcast");
        return;
      }

      const userSockets = Array.from(this.connectedClients.entries())
        .filter(([socketId, client]) => client.userId === userId)
        .map(([socketId]) => socketId);

      userSockets.forEach((socketId) => {
        this.io.to(socketId).emit(event, {
          ...data,
          timestamp: new Date().toISOString(),
        });
      });

      logger.info("📤 Message broadcasted to user", {
        userId,
        event,
        socketCount: userSockets.length,
      });
    } catch (error) {
      logger.error("❌ Failed to broadcast to user:", error);
    }
  }

  broadcastToOrganization(organizationId, event, data) {
    try {
      if (!this.isInitialized || !this.io) {
        logger.warn(
          "⚠️ Socket.IO not initialized, skipping organization broadcast"
        );
        return;
      }

      const orgSockets = Array.from(this.connectedClients.entries())
        .filter(
          ([socketId, client]) => client.organizationId === organizationId
        )
        .map(([socketId]) => socketId);

      orgSockets.forEach((socketId) => {
        this.io.to(socketId).emit(event, {
          ...data,
          timestamp: new Date().toISOString(),
        });
      });

      logger.info("📤 Message broadcasted to organization", {
        organizationId,
        event,
        socketCount: orgSockets.length,
      });
    } catch (error) {
      logger.error("❌ Failed to broadcast to organization:", error);
    }
  }

  getConnectedClients() {
    return {
      total: this.connectedClients.size,
      clients: Array.from(this.connectedClients.entries()).map(
        ([socketId, client]) => ({
          socketId,
          userId: client.userId,
          organizationId: client.organizationId,
          connectedAt: client.connectedAt,
        })
      ),
    };
  }

  getUserSubscriptions(userId) {
    return Array.from(this.userSubscriptions.get(userId) || []);
  }

  getStats() {
    return {
      isInitialized: this.isInitialized,
      connectedClients: this.connectedClients.size,
      totalSubscriptions: Array.from(this.userSubscriptions.values()).reduce(
        (total, subscriptions) => total + subscriptions.size,
        0
      ),
      userSubscriptions: this.userSubscriptions.size,
    };
  }
}

let socketServiceInstance = null;

const getSocketService = () => {
  if (!socketServiceInstance) {
    socketServiceInstance = new SocketService();
  }
  return socketServiceInstance;
};

module.exports = {
  SocketService,
  getSocketService,
};
