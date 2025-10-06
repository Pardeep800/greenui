const {
  getAuthEventBusIntegration,
  createEventBusMiddleware,
  createEventIntegratedHandlers,
} = require("../integrations/eventBusIntegration");

class AuthServiceEventBusSetup {
  constructor() {
    this.integration = null;
    this.isSetup = false;
  }

  async setup() {
    try {
      console.log("🔄 Setting up Auth Service Event Bus...");

      // Initialize event bus integration
      this.integration = getAuthEventBusIntegration();
      await this.integration.initialize();

      this.isSetup = true;
      console.log("✅ Auth Service Event Bus setup completed");

      return this.integration;
    } catch (error) {
      console.error("❌ Failed to setup Auth Service Event Bus:", error);
      throw error;
    }
  }

  // Setup routes with event integration
  setupRoutes(app) {
    try {
      console.log(
        "🔄 Setting up Auth Service routes with event integration..."
      );

      // Add event bus middleware
      app.use("/api/auth", createEventBusMiddleware());

      // Get event-integrated handlers
      const handlers = createEventIntegratedHandlers();

      // Authentication routes with event integration
      app.post("/api/auth/register", handlers.register);
      app.post("/api/auth/login", handlers.login);
      app.post("/api/auth/logout", handlers.logout);
      app.post("/api/auth/invite-user", handlers.inviteUser);
      app.put("/api/auth/change-password", handlers.changePassword);

      // Health check route
      app.get("/api/auth/health", handlers.healthCheck);

      console.log(
        "✅ Auth Service routes with event integration setup completed"
      );
    } catch (error) {
      console.error("❌ Failed to setup Auth Service routes:", error);
      throw error;
    }
  }

  // Setup graceful shutdown
  setupGracefulShutdown() {
    const gracefulShutdown = async (signal) => {
      console.log(
        `📥 Received ${signal}, shutting down Auth Service gracefully...`
      );

      if (this.integration) {
        await this.integration.shutdown();
      }

      process.exit(0);
    };

    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  }

  // Health check for the entire setup
  async healthCheck() {
    if (!this.isSetup) {
      return { status: "not_setup" };
    }

    return await this.integration.getHealthStatus();
  }
}

// Factory function for easy integration
const createAuthServiceEventBusSetup = () => {
  return new AuthServiceEventBusSetup();
};

// Example usage in main app.js or server.js
const integrateWithExpressApp = async (app) => {
  try {
    // Create and setup event bus
    const eventBusSetup = createAuthServiceEventBusSetup();
    await eventBusSetup.setup();

    // Setup routes with event integration
    eventBusSetup.setupRoutes(app);

    // Setup graceful shutdown
    eventBusSetup.setupGracefulShutdown();

    console.log("✅ Auth Service fully integrated with Event Bus");
    return eventBusSetup;
  } catch (error) {
    console.error("❌ Failed to integrate Auth Service with Event Bus:", error);
    throw error;
  }
};

module.exports = {
  AuthServiceEventBusSetup,
  createAuthServiceEventBusSetup,
  integrateWithExpressApp,
};
