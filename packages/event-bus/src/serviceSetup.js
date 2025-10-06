const { getEventBus } = require("./index");

class EventBusServiceSetup {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.options = {
      enablePublisher: true,
      enableSubscriber: true,
      autoConnect: true,
      gracefulShutdown: true,
      healthCheckEndpoint: true,
      ...options,
    };

    this.eventBus = null;
    this.publisher = null;
    this.subscriber = null;
    this.isInitialized = false;
    this.healthCheckPath = `/api/${serviceName}/event-bus/health`;
  }

  async initialize() {
    try {
      console.log(`🔄 Initializing Event Bus for ${this.serviceName}...`);

      if (this.options.autoConnect) {
        this.eventBus = getEventBus();
        await this.eventBus.connect();
      }

      this.isInitialized = true;
      console.log(`✅ Event Bus initialized for ${this.serviceName}`);

      return this.eventBus;
    } catch (error) {
      console.error(
        `❌ Failed to initialize Event Bus for ${this.serviceName}:`,
        error
      );
      throw error;
    }
  }

  setupHealthCheckEndpoint(app) {
    if (!this.options.healthCheckEndpoint) return;

    app.get(this.healthCheckPath, async (req, res) => {
      try {
        const health = await this.getHealthStatus();
        const statusCode = health.status === "healthy" ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: "error",
          service: this.serviceName,
          error: error.message,
          timestamp: new Date().toISOString(),
        });
      }
    });

    console.log(`✅ Health check endpoint setup: ${this.healthCheckPath}`);
  }

  setupGracefulShutdown() {
    if (!this.options.gracefulShutdown) return;

    const shutdown = async (signal) => {
      console.log(
        `📥 ${this.serviceName} received ${signal}, shutting down Event Bus gracefully...`
      );
      await this.disconnect();
      process.exit(0);
    };

    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
    process.on("SIGUSR2", shutdown);

    console.log(`✅ Graceful shutdown setup for ${this.serviceName}`);
  }

  async getHealthStatus() {
    try {
      if (!this.isInitialized) {
        return {
          status: "not_initialized",
          service: this.serviceName,
          timestamp: new Date().toISOString(),
        };
      }

      const busHealth = this.eventBus
        ? await this.eventBus.healthCheck()
        : { status: "disconnected" };

      return {
        status: busHealth.status,
        service: this.serviceName,
        eventBus: busHealth,
        publisher: this.publisher ? "enabled" : "disabled",
        subscriber: this.subscriber ? "enabled" : "disabled",
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: "unhealthy",
        service: this.serviceName,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  async disconnect() {
    try {
      if (this.subscriber) {
        await this.subscriber.disconnect();
      }

      if (this.publisher) {
        await this.publisher.disconnect();
      }

      if (this.eventBus) {
        await this.eventBus.disconnect();
      }

      this.isInitialized = false;
      console.log(`✅ Event Bus disconnected for ${this.serviceName}`);
    } catch (error) {
      console.error(
        `❌ Error disconnecting Event Bus for ${this.serviceName}:`,
        error
      );
    }
  }

  createCorrelationMiddleware() {
    return (req, res, next) => {
      if (!req.headers["x-correlation-id"]) {
        req.headers["x-correlation-id"] = require("uuid").v4();
      }

      req.eventBusStatus = {
        service: this.serviceName,
        connected: this.isInitialized,
        correlationId: req.headers["x-correlation-id"],
      };

      next();
    };
  }
}

const createAuthServiceSetup = (options = {}) => {
  return new EventBusServiceSetup("auth-service", {
    enablePublisher: true,
    enableSubscriber: true,
    ...options,
  });
};

const createProjectServiceSetup = (options = {}) => {
  return new EventBusServiceSetup("project-service", {
    enablePublisher: true,
    enableSubscriber: true,
    ...options,
  });
};

const createDocumentServiceSetup = (options = {}) => {
  return new EventBusServiceSetup("document-service", {
    enablePublisher: true,
    enableSubscriber: true,
    ...options,
  });
};

const createNotificationServiceSetup = (options = {}) => {
  return new EventBusServiceSetup("notification-service", {
    enablePublisher: true,
    enableSubscriber: true,
    ...options,
  });
};

const createAuditServiceSetup = (options = {}) => {
  return new EventBusServiceSetup("audit-service", {
    enablePublisher: false,
    enableSubscriber: true,
    ...options,
  });
};

const setupEventBusForService = async (serviceName, app, options = {}) => {
  try {
    console.log(`🔄 Setting up Event Bus for ${serviceName}...`);

    const setup = new EventBusServiceSetup(serviceName, options);

    await setup.initialize();

    setup.setupHealthCheckEndpoint(app);

    setup.setupGracefulShutdown();

    app.use(setup.createCorrelationMiddleware());

    app.locals.eventBusSetup = setup;

    console.log(`✅ Event Bus setup completed for ${serviceName}`);
    return setup;
  } catch (error) {
    console.error(`❌ Failed to setup Event Bus for ${serviceName}:`, error);
    throw error;
  }
};

const setupEventBusForMultipleServices = async (serviceConfigs) => {
  const results = {};

  for (const config of serviceConfigs) {
    try {
      const setup = await setupEventBusForService(
        config.serviceName,
        config.app,
        config.options
      );
      results[config.serviceName] = { success: true, setup };
    } catch (error) {
      results[config.serviceName] = { success: false, error: error.message };
    }
  }

  return results;
};

const aggregateEventBusHealth = async (setups) => {
  const healthStatuses = {};

  for (const [serviceName, setup] of Object.entries(setups)) {
    try {
      healthStatuses[serviceName] = await setup.getHealthStatus();
    } catch (error) {
      healthStatuses[serviceName] = {
        status: "error",
        service: serviceName,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  const overallStatus = Object.values(healthStatuses).every(
    (h) => h.status === "healthy"
  )
    ? "healthy"
    : "unhealthy";

  return {
    overallStatus,
    services: healthStatuses,
    timestamp: new Date().toISOString(),
  };
};

const createEventBusMonitor = () => {
  const serviceStatuses = new Map();

  return {
    registerService: (serviceName, setup) => {
      serviceStatuses.set(serviceName, setup);
    },

    getAllStatuses: async () => {
      const statuses = {};
      for (const [serviceName, setup] of serviceStatuses) {
        statuses[serviceName] = await setup.getHealthStatus();
      }
      return statuses;
    },

    areAllServicesHealthy: async () => {
      const statuses = await this.getAllStatuses();
      return Object.values(statuses).every(
        (status) => status.status === "healthy"
      );
    },
  };
};

module.exports = {
  EventBusServiceSetup,
  createAuthServiceSetup,
  createProjectServiceSetup,
  createDocumentServiceSetup,
  createNotificationServiceSetup,
  createAuditServiceSetup,
  setupEventBusForService,
  setupEventBusForMultipleServices,
  aggregateEventBusHealth,
  createEventBusMonitor,
};
