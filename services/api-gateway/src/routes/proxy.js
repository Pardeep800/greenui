const { createProxyMiddleware } = require("http-proxy-middleware");
const Logger = require("@leed-ai/logger");
const { rateLimits } = require("@leed-ai/utils");
const rateLimiter = require("../middleware/rateLimiter");

const logger = new Logger("proxy-service");

console.log("testing....");

const services = {
  "/api/auth": {
    target: process.env.AUTH_SERVICE_URL || "http://auth-service:3001",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    logLevel: "debug",
    rateLimitConfig: rateLimits.basic,
  },
  "/api/projects": {
    target: process.env.PROJECT_SERVICE_URL || "http://project-service:3003",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    rateLimitConfig: rateLimits.user,
    pathRewrite: {
      "^/api": "",
    },
  },
  "/api/documents": {
    target: process.env.DOCUMENT_SERVICE_URL || "http://document-service:3004",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    rateLimitConfig: rateLimits.user,
  },
  "/api/notifications": {
    target:
      process.env.NOTIFICATION_SERVICE_URL ||
      "http://notification-service:3005",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    rateLimitConfig: rateLimits.default,
    ws: true,
  },
  "/api/leed": {
    target: process.env.LLM_SERVICE_URL || "http://localhost:5001",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000000,
    rateLimitConfig: rateLimits.realtime,
  },
  "/api/ocr": {
    target: process.env.OCR_SERVICE_URL || "http://ocr-service:3006",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000000,
    // rateLimitConfig: rateLimits.user,
    rateLimitConfig: {
      maxRequests: 1000000, // unlimited for now, can be adjusted later
      windowMs: 1 * 60 * 1000, // 1 hour
    },
    pathRewrite: {
      "^/api/ocr": "",
    },
  },
  "/api/audit": {
    target: process.env.AUDIT_SERVICE_URL || "http://audit-service:3007",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    rateLimitConfig: rateLimits.admin,
  },
  "/api/config": {
    target: process.env.CONFIG_SERVICE_URL || "http://config-service:3008",
    changeOrigin: true,
    timeout: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
    proxyTimeout: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
    rateLimitConfig: rateLimits.default,
  },
};

function setupProxyMiddleware(app) {
  logger.info("Environment variables for services:", {
    AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || "not set",
    PROJECT_SERVICE_URL: process.env.PROJECT_SERVICE_URL || "not set",
    DOCUMENT_SERVICE_URL: process.env.DOCUMENT_SERVICE_URL || "not set",
    NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL || "not set",
    AUDIT_SERVICE_URL: process.env.AUDIT_SERVICE_URL || "not set",
    CONFIG_SERVICE_URL: process.env.CONFIG_SERVICE_URL || "not set",
    LLM_SERVICE_URL: process.env.LLM_SERVICE_URL || "not set",
    OCR_SERVICE_URL: process.env.OCR_SERVICE_URL || "not set",
  });

  Object.entries(services).forEach(([path, config]) => {
    if (!config.target || typeof config.target !== "string") {
      logger.error(`Invalid target URL for ${path}:`, config.target);
      throw new Error(`Invalid target URL for ${path}: ${config.target}`);
    }

    if (
      !config.target.startsWith("http://") &&
      !config.target.startsWith("https://")
    ) {
      logger.error(`Invalid target URL format for ${path}: ${config.target}`);
      throw new Error(
        `Invalid target URL format for ${path}: ${config.target}`
      );
    }

    logger.info(`Setting up proxy for ${path} -> ${config.target}`);

    try {
      const serviceRateLimit = rateLimiter(
        `gateway-${path.replace("/api/", "")}`,
        config.rateLimitConfig.maxRequests,
        config.rateLimitConfig.windowMs
      );

      app.use(path, serviceRateLimit);

      const proxyMiddleware = createProxyMiddleware({
        target: config.target,
        changeOrigin: config.changeOrigin,
        timeout: config.timeout,
        proxyTimeout: config.proxyTimeout,
        secure: false,
        xfwd: true,
        ws: config.ws || false,
        pathRewrite:
          config.pathRewrite ||
          (path === "/api/notifications"
            ? {
                "^/api/notifications": "",
              }
            : undefined),

        on: {
          error: (err, req, res) => {
            logger.error(`Proxy error for ${path}:`, {
              error: err.message,
              stack: err.stack,
              target: config.target,
              originalUrl: req.originalUrl,
              url: req.url,
              method: req.method,
              headers: req.headers,
            });

            if (!res.headersSent) {
              res.status(503).json({
                success: false,
                error: {
                  message: "Service temporarily unavailable",
                  code: "SERVICE_UNAVAILABLE",
                  service: path.replace("/api/", ""),
                },
              });
            }
          },

          proxyReq: (proxyReq, req, res) => {
            logger.debug(
              `Proxying ${req.method} ${req.originalUrl} -> ${config.target}${req.url}`
            );

            proxyReq.setTimeout(config.timeout, () => {
              logger.error(`Proxy request timeout for ${path}`);
              proxyReq.destroy();
            });
          },

          proxyRes: (proxyRes, req, res) => {
            logger.debug(
              `Proxy response from ${config.target}: ${proxyRes.statusCode}`,
              {
                statusCode: proxyRes.statusCode,
                statusMessage: proxyRes.statusMessage,
                headers: {
                  "content-type": proxyRes.headers["content-type"],
                  "content-length": proxyRes.headers["content-length"],
                },
              }
            );
          },
        },
      });

      app.use(path, proxyMiddleware);
    } catch (error) {
      logger.error(`Failed to create proxy middleware for ${path}:`, error);
      throw new Error(
        `Failed to create proxy middleware for ${path}: ${error.message}`
      );
    }
  });
}

module.exports = {
  services,
  setupProxyMiddleware,
};
