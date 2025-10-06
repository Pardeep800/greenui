const { getAuthEventPublisher } = require("../events/eventPublisher");
const { getAuthEventSubscriber } = require("../events/eventSubscriber");

class AuthEventBusIntegration {
  constructor() {
    this.publisher = null;
    this.subscriber = null;
    this.isInitialized = false;
  }

  async initialize() {
    try {
      console.log("🔄 Initializing Auth Service Event Bus Integration...");

      this.publisher = getAuthEventPublisher();
      await this.publisher.initialize();

      this.subscriber = getAuthEventSubscriber();
      await this.subscriber.initialize();

      this.isInitialized = true;
      console.log(
        "✅ Auth Service Event Bus Integration initialized successfully"
      );

      return {
        publisher: this.publisher,
        subscriber: this.subscriber,
      };
    } catch (error) {
      console.error(
        "❌ Failed to initialize Auth Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }

  async handleUserRegistration(userData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishUserRegistrationStarted({
        ...userData,
        ...requestContext,
        correlationId: userData.correlationId,
      });

      await this.publisher.publishUserRegistrationCompleted({
        ...userData,
        ...requestContext,
        correlationId: userData.correlationId,
      });

      return { success: true, userId: userData.userId };
    } catch (error) {
      await this.publisher.publishUserRegistrationFailed(userData, error);
      throw error;
    }
  }

  async handleUserLogin(loginData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishUserLogin({
        ...loginData,
        ...requestContext,
        correlationId: loginData.correlationId,
      });

      return { success: true, sessionId: loginData.sessionId };
    } catch (error) {
      await this.publisher.publishUserLoginFailed(
        {
          ...loginData,
          ...this.extractRequestContext(req),
        },
        error
      );
      throw error;
    }
  }

  async handleUserLogout(logoutData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishUserLogout({
        ...logoutData,
        ...requestContext,
        correlationId: logoutData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle user logout:", error);
      throw error;
    }
  }

  async handleUserInvitation(invitationData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishUserInvited({
        ...invitationData,
        ...requestContext,
        correlationId: invitationData.correlationId,
      });

      return { success: true, invitationToken: invitationData.invitationToken };
    } catch (error) {
      console.error("❌ Failed to handle user invitation:", error);
      throw error;
    }
  }

  async handlePasswordChange(passwordData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishPasswordChanged({
        ...passwordData,
        ...requestContext,
        correlationId: passwordData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle password change:", error);
      throw error;
    }
  }

  extractRequestContext(req) {
    return {
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.get("User-Agent") || "Unknown",
      timestamp: new Date().toISOString(),
    };
  }

  async getHealthStatus() {
    if (!this.isInitialized) {
      return { status: "not_initialized" };
    }

    try {
      const publisherHealth = await this.publisher.healthCheck();
      const subscriberHealth = await this.subscriber.healthCheck();

      return {
        status: "healthy",
        publisher: publisherHealth,
        subscriber: subscriberHealth,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  async shutdown() {
    try {
      console.log("🔄 Shutting down Auth Service Event Bus Integration...");

      if (this.subscriber) {
        await this.subscriber.disconnect();
      }

      if (this.publisher) {
        await this.publisher.disconnect();
      }

      this.isInitialized = false;
      console.log(
        "✅ Auth Service Event Bus Integration shut down successfully"
      );
    } catch (error) {
      console.error(
        "❌ Failed to shutdown Auth Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }
}

let authEventBusIntegration = null;

const getAuthEventBusIntegration = () => {
  if (!authEventBusIntegration) {
    authEventBusIntegration = new AuthEventBusIntegration();
  }
  return authEventBusIntegration;
};

const createEventBusMiddleware = () => {
  return (req, res, next) => {
    const integration = getAuthEventBusIntegration();

    if (!integration.isInitialized) {
      return res.status(503).json({
        error: "Event bus not initialized",
        code: "EVENT_BUS_NOT_READY",
      });
    }

    req.eventBus = {
      publisher: integration.publisher,
      integration: integration,
    };

    next();
  };
};

const createEventIntegratedHandlers = () => {
  return {
    register: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const userData = {
          ...req.body,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleUserRegistration(userData, req);

        res.status(201).json({
          success: true,
          data: result,
          correlationId: userData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "REGISTRATION_FAILED",
        });
      }
    },

    login: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const loginData = {
          ...req.body,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleUserLogin(loginData, req);

        res.status(200).json({
          success: true,
          data: result,
          correlationId: loginData.correlationId,
        });
      } catch (error) {
        res.status(401).json({
          success: false,
          error: error.message,
          code: error.code || "LOGIN_FAILED",
        });
      }
    },

    logout: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const logoutData = {
          userId: req.user?.id,
          sessionId: req.sessionId,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        await integration.handleUserLogout(logoutData, req);

        res.status(200).json({
          success: true,
          message: "Logged out successfully",
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message,
          code: "LOGOUT_FAILED",
        });
      }
    },

    inviteUser: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const invitationData = {
          ...req.body,
          invitedBy: req.user?.id,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleUserInvitation(
          invitationData,
          req
        );

        res.status(201).json({
          success: true,
          data: result,
          correlationId: invitationData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: "INVITATION_FAILED",
        });
      }
    },

    changePassword: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const passwordData = {
          userId: req.user?.id,
          changedBy: req.user?.id,
          method: "user_initiated",
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        await integration.handlePasswordChange(passwordData, req);

        res.status(200).json({
          success: true,
          message: "Password changed successfully",
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: "PASSWORD_CHANGE_FAILED",
        });
      }
    },

    healthCheck: async (req, res) => {
      try {
        const integration = getAuthEventBusIntegration();
        const health = await integration.getHealthStatus();

        const statusCode = health.status === "healthy" ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: "error",
          error: error.message,
          timestamp: new Date().toISOString(),
        });
      }
    },
  };
};

module.exports = {
  AuthEventBusIntegration,
  getAuthEventBusIntegration,
  createEventBusMiddleware,
  createEventIntegratedHandlers,
};
