const mongoose = require("mongoose");

class MongoDBConnection {
  constructor() {
    this.connection = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.keepAliveInterval = null;
  }

  async connect(uri, options = {}) {
    try {
      const defaultOptions = {
        maxPoolSize: 10,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 60000,
        socketTimeoutMS: 120000,
        connectTimeoutMS: 60000,
        bufferCommands: false,
        retryWrites: true,
        retryReads: true,
        maxIdleTimeMS: 600000,
        heartbeatFrequencyMS: 10000,
        ssl: true,
        authSource: "admin",
      };

      const connectionOptions = { ...defaultOptions, ...options };

      console.log("🔄 Attempting MongoDB connection...", {
        uri: uri.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@"),
        options: { ...connectionOptions, uri: undefined },
      });

      mongoose.connection.on("error", (err) => {
        console.error("❌ MongoDB connection error:", err.message);
        this.handleReconnection(uri, connectionOptions);
      });

      mongoose.connection.on("disconnected", () => {
        console.log("⚠️ MongoDB disconnected - attempting reconnection...");
        this.stopKeepAlive();
        this.handleReconnection(uri, connectionOptions);
      });

      mongoose.connection.on("reconnected", () => {
        console.log("✅ MongoDB reconnected");
        this.reconnectAttempts = 0;
        this.startKeepAlive();
      });

      mongoose.connection.on("connected", () => {
        console.log("✅ MongoDB connected");
        this.reconnectAttempts = 0;
        this.startKeepAlive();
      });

      mongoose.connection.on("close", () => {
        console.log("🔌 MongoDB connection closed");
        this.stopKeepAlive();
      });

      const connectPromise = mongoose.connect(uri, connectionOptions);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(
          () =>
            reject(new Error("MongoDB connection timeout after 60 seconds")),
          60000
        );
      });

      this.connection = await Promise.race([connectPromise, timeoutPromise]);

      await this.pingWithRetry();
      console.log("✅ MongoDB connected successfully and ping test passed");

      return this.connection;
    } catch (error) {
      console.error("❌ MongoDB connection failed:", {
        message: error.message,
        code: error.code,
        name: error.name,
      });

      throw error;
    }
  }

  async pingWithRetry(maxRetries = 3) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        await mongoose.connection.db.admin().ping();
        return;
      } catch (error) {
        console.log(`🏓 Ping attempt ${i + 1} failed, retrying...`);
        if (i === maxRetries - 1) throw error;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  async handleReconnection(uri, options) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error(
        "❌ Max reconnection attempts reached, will retry after 30 seconds"
      );
      setTimeout(() => {
        this.reconnectAttempts = 0;
        this.handleReconnection(uri, options);
      }, 30000);
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(
      this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      30000
    );

    console.log(
      `🔄 Reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`
    );

    setTimeout(async () => {
      try {
        if (
          mongoose.connection.readyState === 0 ||
          mongoose.connection.readyState === 3
        ) {
          await mongoose.connect(uri, options);
        }
      } catch (error) {
        console.error("❌ Reconnection failed:", error.message);
        this.handleReconnection(uri, options);
      }
    }, delay);
  }

  async disconnect() {
    this.stopKeepAlive();
    if (this.connection) {
      await mongoose.disconnect();
      console.log("📥 MongoDB disconnected");
    }
  }

  startKeepAlive() {
    this.stopKeepAlive();
    this.keepAliveInterval = setInterval(async () => {
      try {
        if (this.isConnected()) {
          await mongoose.connection.db.admin().ping();
          console.log("💓 Keep-alive ping successful");
        }
      } catch (error) {
        console.log("💔 Keep-alive ping failed:", error.message);
      }
    }, 30000);
  }

  stopKeepAlive() {
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
      this.keepAliveInterval = null;
    }
  }

  getConnection() {
    return this.connection;
  }

  isConnected() {
    return mongoose.connection.readyState === 1;
  }

  async healthCheck() {
    try {
      if (!this.isConnected()) {
        return { status: "disconnected", healthy: false };
      }
      await mongoose.connection.db.admin().ping();
      return { status: "connected", healthy: true };
    } catch (error) {
      return { status: "error", healthy: false, error: error.message };
    }
  }
}

module.exports = new MongoDBConnection();
