const axios = require("axios");
const { AuthenticationError } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("document-service-auth");

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AuthenticationError("Access token is required");
    }

    const token = authHeader.substring(7);

    const authServiceUrl =
      process.env.AUTH_SERVICE_URL || "http://auth-service:3001";

    try {
      const response = await axios.post(
        `${authServiceUrl}/verify-token`,
        {
          token,
        },
        {
          timeout: 5000,
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.data.success) {
        throw new AuthenticationError("Token verification failed");
      }

      req.user = response.data.data.user;
      req.token = token;

      logger.debug(`User authenticated: ${req.user.email}`, {
        userId: req.user._id,
        method: req.method,
        url: req.url,
      });

      next();
    } catch (axiosError) {
      if (axiosError.response?.data?.error) {
        throw new AuthenticationError(axiosError.response.data.error.message);
      } else if (axiosError.code === "ECONNREFUSED") {
        logger.error("Auth service connection refused");
        throw new AuthenticationError("Authentication service unavailable");
      } else if (axiosError.code === "ENOTFOUND") {
        logger.error("Auth service not found");
        throw new AuthenticationError("Authentication service not found");
      } else if (axiosError.code === "ETIMEDOUT") {
        logger.error("Auth service timeout");
        throw new AuthenticationError("Authentication service timeout");
      }

      logger.error("Auth service error:", axiosError.message);
      throw new AuthenticationError("Token verification failed");
    }
  } catch (error) {
    next(error);
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next();
    }

    const token = authHeader.substring(7);
    const authServiceUrl =
      process.env.AUTH_SERVICE_URL || "http://auth-service:3001";

    try {
      const response = await axios.post(
        `${authServiceUrl}/verify-token`,
        {
          token,
        },
        {
          timeout: 5000,
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (response.data.success) {
        req.user = response.data.data.user;
        req.token = token;
        logger.debug(`Optional auth successful: ${req.user.email}`);
      }
    } catch (axiosError) {
      logger.debug(
        "Optional auth failed, continuing without user:",
        axiosError.message
      );
    }

    next();
  } catch (error) {
    logger.debug(
      "Optional auth error, continuing without user:",
      error.message
    );
    next();
  }
};

const authenticateService = async (req, res, next) => {
  try {
    const serviceHeader = req.header("X-Service-Token");
    const serviceName = req.header("X-Service-Name");

    if (!serviceHeader || !serviceName) {
      throw new AuthenticationError("Service authentication required");
    }

    const expectedToken = process.env.SERVICE_TOKEN || "leed-ai-service-token";

    if (serviceHeader !== expectedToken) {
      throw new AuthenticationError("Invalid service token");
    }

    req.service = {
      name: serviceName,
      authenticated: true,
    };

    logger.debug(`Service authenticated: ${serviceName}`);
    next();
  } catch (error) {
    next(error);
  }
};

const authenticateUserOrService = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");
    const serviceHeader = req.header("X-Service-Token");
    const serviceName = req.header("X-Service-Name");

    if (authHeader && authHeader.startsWith("Bearer ")) {
      return authenticate(req, res, next);
    } else if (serviceHeader && serviceName) {
      return authenticateService(req, res, next);
    } else {
      throw new AuthenticationError(
        "Authentication required (user or service)"
      );
    }
  } catch (error) {
    next(error);
  }
};

module.exports = {
  authenticate,
  optionalAuth,
  authenticateService,
  authenticateUserOrService,
};
