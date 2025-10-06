const { createClient } = require("redis");

class RedisConnection {
  constructor() {
    this.client = null;
  }

  async connect(uri, options = {}) {
    try {
      const defaultOptions = {
        connectTimeout: 10000,
        commandTimeout: 5000,
        retryDelayOnFailover: 100,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        keepAlive: 30000,
        family: 4,
        ...options,
      };

      console.log("🔄 Attempting Redis connection...", {
        uri: uri.replace(/:([^@:]+)@/, ":***@"),
        options: { ...defaultOptions, uri: undefined },
      });

      this.client = createClient({
        url: uri,
        ...defaultOptions,
      });

      this.client.on("error", (err) => {
        console.error("❌ Redis Client Error:", err.message);
      });

      this.client.on("connect", () => {
        console.log("🔄 Redis connecting...");
      });

      this.client.on("ready", () => {
        console.log("✅ Redis connected and ready");
      });

      this.client.on("disconnect", () => {
        console.log("⚠️ Redis disconnected");
      });

      this.client.on("reconnecting", () => {
        console.log("🔄 Redis reconnecting...");
      });

      const connectPromise = this.client.connect();
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(
          () => reject(new Error("Redis connection timeout after 10 seconds")),
          10000
        );
      });

      await Promise.race([connectPromise, timeoutPromise]);

      await this.client.ping();
      console.log("✅ Redis connected successfully and ping test passed");

      return this.client;
    } catch (error) {
      console.error("❌ Redis connection failed:", {
        message: error.message,
        code: error.code,
        name: error.name,
      });

      if (this.client) {
        try {
          await this.client.quit();
        } catch (cleanupError) {
          console.error("Error during Redis cleanup:", cleanupError.message);
        }
        this.client = null;
      }

      throw error;
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.quit();
      console.log("📥 Redis disconnected");
    }
  }

  getClient() {
    return this.client;
  }

  isConnected() {
    return this.client && this.client.isOpen;
  }

  async get(key) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.get(key);
  }

  async set(key, value, options = {}) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.set(key, value, options);
  }

  async setex(key, seconds, value) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.setEx(key, seconds, value);
  }

  async del(key) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.del(key);
  }

  async exists(key) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.exists(key);
  }

  async expire(key, seconds) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.expire(key, seconds);
  }

  async incr(key) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.incr(key);
  }

  async publish(channel, message) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    return await this.client.publish(channel, message);
  }

  async subscribe(channel, callback) {
    if (!this.client) {
      throw new Error("Redis client is not connected");
    }
    const subscriber = this.client.duplicate();
    await subscriber.connect();
    await subscriber.subscribe(channel, callback);
    return subscriber;
  }
}

module.exports = new RedisConnection();
