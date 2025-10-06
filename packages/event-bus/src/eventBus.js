const { createClient } = require("redis");
const { v4: uuidv4 } = require("uuid");
const EventEmitter = require("events");

class EventBus extends EventEmitter {
  constructor(options = {}) {
    super();
    this.publisher = null;
    this.subscriber = null;
    this.isConnected = false;
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000;
    this.eventHandlers = new Map();
    this.eventQueue = [];
    this.processingQueue = false;
  }

  async connect(redisUri = process.env.REDIS_URI) {
    try {
      if (this.isConnected) {
        return;
      }

      console.log("🔄 Connecting to Event Bus...");

      // Create publisher client
      this.publisher = createClient({ url: redisUri });
      this.publisher.on("error", (err) => {
        console.error("❌ Publisher Redis Error:", err);
        this.emit("error", err);
      });

      // Create subscriber client
      this.subscriber = createClient({ url: redisUri });
      this.subscriber.on("error", (err) => {
        console.error("❌ Subscriber Redis Error:", err);
        this.emit("error", err);
      });

      await Promise.all([this.publisher.connect(), this.subscriber.connect()]);

      this.isConnected = true;
      console.log("✅ Event Bus connected successfully");

      // Process any queued events
      this.processEventQueue();

      this.emit("connected");
    } catch (error) {
      console.error("❌ Event Bus connection failed:", error);
      throw error;
    }
  }

  async disconnect() {
    try {
      if (this.publisher) {
        await this.publisher.quit();
      }
      if (this.subscriber) {
        await this.subscriber.quit();
      }
      this.isConnected = false;
      console.log("📥 Event Bus disconnected");
      this.emit("disconnected");
    } catch (error) {
      console.error("❌ Event Bus disconnect error:", error);
    }
  }

  async publish(eventType, data, options = {}) {
    const event = {
      id: uuidv4(),
      type: eventType,
      data,
      timestamp: new Date().toISOString(),
      source: options.source || "unknown",
      version: options.version || "1.0",
      correlationId: options.correlationId || uuidv4(),
      metadata: options.metadata || {},
    };

    if (!this.isConnected) {
      console.warn("⚠️ Event Bus not connected, queuing event:", eventType);
      this.eventQueue.push({ eventType, event, options });
      return event.id;
    }

    try {
      const eventData = JSON.stringify(event);
      await this.publisher.publish(eventType, eventData);

      console.log(`📤 Event published: ${eventType}`, {
        id: event.id,
        correlationId: event.correlationId,
        source: event.source,
      });

      // Also publish to a general events channel for monitoring
      await this.publisher.publish("events:all", eventData);

      return event.id;
    } catch (error) {
      console.error(`❌ Failed to publish event ${eventType}:`, error);

      if (options.retry !== false) {
        await this.retryPublish(eventType, event, options);
      }

      throw error;
    }
  }

  async subscribe(eventType, handler, options = {}) {
    if (!this.isConnected) {
      throw new Error("Event Bus not connected");
    }

    try {
      const handlerId = uuidv4();

      // Store handler for management
      if (!this.eventHandlers.has(eventType)) {
        this.eventHandlers.set(eventType, new Map());
      }
      this.eventHandlers.get(eventType).set(handlerId, { handler, options });

      // Subscribe to the event type
      await this.subscriber.subscribe(eventType, async (message) => {
        try {
          const event = JSON.parse(message);
          console.log(`📥 Event received: ${eventType}`, {
            id: event.id,
            correlationId: event.correlationId,
            source: event.source,
          });

          // Execute all handlers for this event type
          const handlers = this.eventHandlers.get(eventType);
          if (handlers) {
            for (const [id, { handler: h, options: opts }] of handlers) {
              try {
                await this.executeHandler(h, event, opts);
              } catch (handlerError) {
                console.error(
                  `❌ Handler ${id} failed for event ${eventType}:`,
                  handlerError
                );

                if (opts.dlq !== false) {
                  await this.sendToDeadLetterQueue(event, handlerError);
                }
              }
            }
          }
        } catch (parseError) {
          console.error(`❌ Failed to parse event ${eventType}:`, parseError);
        }
      });

      console.log(`✅ Subscribed to event: ${eventType}`);
      return handlerId;
    } catch (error) {
      console.error(`❌ Failed to subscribe to ${eventType}:`, error);
      throw error;
    }
  }

  async unsubscribe(eventType, handlerId) {
    try {
      const handlers = this.eventHandlers.get(eventType);
      if (handlers && handlers.has(handlerId)) {
        handlers.delete(handlerId);

        // If no more handlers for this event type, unsubscribe from Redis
        if (handlers.size === 0) {
          await this.subscriber.unsubscribe(eventType);
          this.eventHandlers.delete(eventType);
          console.log(`📤 Unsubscribed from event: ${eventType}`);
        }
      }
    } catch (error) {
      console.error(`❌ Failed to unsubscribe from ${eventType}:`, error);
      throw error;
    }
  }

  async executeHandler(handler, event, options = {}) {
    const timeout = options.timeout || 30000; // 30 seconds default

    return Promise.race([
      handler(event),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Handler timeout")), timeout);
      }),
    ]);
  }

  async retryPublish(eventType, event, options, attempt = 1) {
    if (attempt > this.retryAttempts) {
      console.error(
        `❌ Failed to publish event ${eventType} after ${this.retryAttempts} attempts`
      );
      return;
    }

    console.log(
      `🔄 Retrying publish attempt ${attempt} for event ${eventType}`
    );

    await new Promise((resolve) =>
      setTimeout(resolve, this.retryDelay * attempt)
    );

    try {
      const eventData = JSON.stringify(event);
      await this.publisher.publish(eventType, eventData);
      console.log(`✅ Event published on retry ${attempt}: ${eventType}`);
    } catch (error) {
      await this.retryPublish(eventType, event, options, attempt + 1);
    }
  }

  async sendToDeadLetterQueue(event, error) {
    try {
      const dlqEvent = {
        ...event,
        error: {
          message: error.message,
          stack: error.stack,
          timestamp: new Date().toISOString(),
        },
        dlq: true,
      };

      await this.publisher.publish("events:dlq", JSON.stringify(dlqEvent));
      console.log(`📨 Event sent to DLQ: ${event.type} (${event.id})`);
    } catch (dlqError) {
      console.error("❌ Failed to send event to DLQ:", dlqError);
    }
  }

  async processEventQueue() {
    if (this.processingQueue || this.eventQueue.length === 0) {
      return;
    }

    this.processingQueue = true;
    console.log(`🔄 Processing ${this.eventQueue.length} queued events`);

    while (this.eventQueue.length > 0) {
      const { eventType, event, options } = this.eventQueue.shift();
      try {
        const eventData = JSON.stringify(event);
        await this.publisher.publish(eventType, eventData);
        console.log(`✅ Queued event published: ${eventType}`);
      } catch (error) {
        console.error(`❌ Failed to publish queued event ${eventType}:`, error);
      }
    }

    this.processingQueue = false;
  }

  // Health check
  async healthCheck() {
    try {
      if (!this.isConnected) {
        return { status: "disconnected", timestamp: new Date().toISOString() };
      }

      await Promise.all([this.publisher.ping(), this.subscriber.ping()]);

      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        subscribers: this.eventHandlers.size,
        queuedEvents: this.eventQueue.length,
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Get event statistics
  getStats() {
    return {
      connected: this.isConnected,
      subscribedEvents: Array.from(this.eventHandlers.keys()),
      handlerCount: Array.from(this.eventHandlers.values()).reduce(
        (sum, handlers) => sum + handlers.size,
        0
      ),
      queuedEvents: this.eventQueue.length,
    };
  }
}

// Singleton instance
let eventBusInstance = null;

const getEventBus = (options = {}) => {
  if (!eventBusInstance) {
    eventBusInstance = new EventBus(options);
  }
  return eventBusInstance;
};

module.exports = {
  EventBus,
  getEventBus,
};
