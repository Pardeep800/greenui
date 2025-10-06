const { v4: uuidv4 } = require("uuid");
const { AUDIT_EVENTS } = require("./eventTypes");

class UniversalAuditMiddleware {
  constructor(eventBus, options = {}) {
    this.eventBus = eventBus;
    this.serviceName = options.serviceName || "unknown-service";
    this.enabled = options.enabled !== false;
    this.maxBodySize = options.maxBodySize || 1000;
    this.sensitiveFields = options.sensitiveFields || [
      "password",
      "token",
      "secret",
      "key",
      "authorization",
      "cookie",
      "session",
    ];
    this.excludePaths = options.excludePaths || ["/health", "/metrics"];
    this.includeRequestBody = options.includeRequestBody !== false;
    this.includeResponseBody = options.includeResponseBody !== false;
  }

  createMiddleware() {
    return (req, res, next) => {
      if (!this.enabled) return next();

      const shouldSkip = this.excludePaths.some((path) =>
        req.path.includes(path)
      );
      if (shouldSkip) return next();

      const requestId = req.headers["x-request-id"] || uuidv4();
      const startTime = Date.now();

      req.auditContext = {
        requestId,
        startTime,
        timestamp: new Date(),
      };

      const originalSend = res.send;
      const originalJson = res.json;

      let responseBody = null;

      res.send = function (data) {
        responseBody = data;
        return originalSend.call(this, data);
      };

      res.json = function (data) {
        responseBody = data;
        return originalJson.call(this, data);
      };

      const self = this;
      res.on("finish", async () => {
        try {
          await self.emitAuditEvent(req, res, responseBody);
        } catch (error) {
          console.error("Audit event emission failed:", error);
        }
      });

      next();
    };
  }

  sanitizeHeaders(headers) {
    const sanitized = { ...headers };
    for (const field of this.sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = "[REDACTED]";
      }
    }
    return sanitized;
  }

  truncateBody(body) {
    if (!body) return null;
    if (typeof body === "object") {
      body = JSON.stringify(body);
    }
    if (typeof body === "string") {
      return body.length > this.maxBodySize
        ? body.substring(0, this.maxBodySize) + "..."
        : body;
    }
  }

  removeSensitiveFields(obj) {
    if (typeof obj !== "object" || obj === null) return;

    for (const key of Object.keys(obj)) {
      if (
        this.sensitiveFields.some((field) =>
          key.toLowerCase().includes(field.toLowerCase())
        )
      ) {
        obj[key] = "[REDACTED]";
      } else if (typeof obj[key] === "object") {
        this.removeSensitiveFields(obj[key]);
      }
    }
  }

  // === ENHANCED EXTRACTION METHODS ===
  extractProjectContext(req) {
    const context = {};

    // Extract from URL params
    if (req.params && req.params.projectId) {
      context.projectId = req.params.projectId;
    }

    // Extract from request body
    if (req.body) {
      if (req.body.projectId) {
        context.projectId = req.body.projectId;
      }
      if (req.body.category) {
        context.category = req.body.category;
      }
      if (req.body.folderType) {
        context.folderType = req.body.folderType;
      }
    }

    // Extract from query params
    if (req.query && req.query.projectId) {
      context.projectId = req.query.projectId;
    }

    return context;
  }

  extractUserContext(req) {
    const context = {};

    if (req.user) {
      context.userId = req.user.userId || req.user.id;
      context.userEmail = req.user.email;
      context.organizationId = req.user.organizationId;
      context.organizationName = req.user.organizationName;
      context.roles = req.user.roles;
      context.accountType = req.user.accountType;
    }

    return context;
  }

  extractDocumentDetails(req, res) {
    const details = {};

    // For file uploads
    if (req.files && req.files.length > 0) {
      details.fileCount = req.files.length;
      details.totalSize = req.files.reduce((sum, file) => sum + file.size, 0);
      details.fileTypes = [
        ...new Set(
          req.files.map((file) =>
            file.mimetype ? file.mimetype.split("/")[1] : "unknown"
          )
        ),
      ];
      details.filenames = req.files.map((file) => file.originalname);
    } else if (req.file) {
      details.fileCount = 1;
      details.totalSize = req.file.size;
      details.fileTypes = [
        req.file.mimetype ? req.file.mimetype.split("/")[1] : "unknown",
      ];
      details.filenames = [req.file.originalname];
    }

    // Extract from request body
    if (req.body) {
      if (req.body.category) {
        details.category = req.body.category;
      }
      if (req.body.folderType) {
        details.folderType = req.body.folderType;
      }
    }

    return Object.keys(details).length > 0 ? details : null;
  }

  extractRequestContext(req) {
    return {
      userAgent: req.headers["user-agent"],
      referer: req.headers.referer,
      queryParams: Object.keys(req.query || {}).length > 0 ? req.query : null,
      requestBody:
        this.includeRequestBody && req.body
          ? this.truncateBody(req.body)
          : null,
    };
  }

  extractResponseDetails(req, res, responseBody) {
    const details = {
      contentLength: res.get("Content-Length")
        ? parseInt(res.get("Content-Length"))
        : null,
      responseTime: Date.now() - req.auditContext.startTime,
    };

    // Extract success/error counts from response
    if (responseBody && typeof responseBody === "object") {
      try {
        const parsed =
          typeof responseBody === "string"
            ? JSON.parse(responseBody)
            : responseBody;

        if (parsed.data) {
          if (parsed.data.successfulUploads !== undefined) {
            details.successCount = parsed.data.successfulUploads;
          }
          if (parsed.data.failedUploads !== undefined) {
            details.errorCount = parsed.data.failedUploads;
          }
          if (parsed.data.warnings && parsed.data.warnings.length) {
            details.warningCount = parsed.data.warnings.length;
          }
        }

        if (!parsed.success && parsed.message) {
          details.errorMessage = parsed.message;
        }
      } catch (error) {
        // Ignore JSON parse errors
      }
    }

    return details;
  }

  extractMetadata(req, res) {
    const metadata = {
      severity: "low",
    };

    // Determine operation type
    if (req.files && req.files.length > 1) {
      metadata.batchOperation = true;
      metadata.operationType = "batch";
    } else if (req.file || (req.files && req.files.length === 1)) {
      metadata.operationType = "single";
    }

    // Set severity based on status code
    if (res.statusCode >= 500) {
      metadata.severity = "critical";
    } else if (res.statusCode >= 400) {
      metadata.severity = "high";
    } else if (res.statusCode >= 300) {
      metadata.severity = "medium";
    }

    // Add tags based on API endpoint
    metadata.tags = [];
    if (req.path.includes("upload")) {
      metadata.tags.push("file-upload");
    }
    if (req.path.includes("project")) {
      metadata.tags.push("project-operation");
    }
    if (req.path.includes("multiple")) {
      metadata.tags.push("batch-operation");
    }

    return metadata;
  }

  async emitAuditEvent(req, res, responseBody) {
    try {
      const duration = Date.now() - req.auditContext.startTime;

      let eventType = AUDIT_EVENTS.DATA_ACCESSED;

      if (req.method === "POST") {
        eventType = AUDIT_EVENTS.DATA_CREATED;
      } else if (req.method === "PUT" || req.method === "PATCH") {
        eventType = AUDIT_EVENTS.DATA_UPDATED;
      } else if (req.method === "DELETE") {
        eventType = AUDIT_EVENTS.DATA_DELETED;
      }

      if (res.statusCode >= 400) {
        if (res.statusCode === 401 || res.statusCode === 403) {
          eventType = AUDIT_EVENTS.SECURITY_PERMISSION_DENIED;
        } else if (res.statusCode >= 500) {
          eventType = AUDIT_EVENTS.SYSTEM_ERROR;
        } else {
          eventType = AUDIT_EVENTS.ERROR_OCCURRED;
        }
      }

      // Extract enhanced context
      const projectContext = this.extractProjectContext(req);
      const userContext = this.extractUserContext(req);
      const documentDetails = this.extractDocumentDetails(req, res);
      const requestContext = this.extractRequestContext(req);
      const responseDetails = this.extractResponseDetails(
        req,
        res,
        responseBody
      );
      const metadata = this.extractMetadata(req, res);

      const auditEvent = {
        eventType,
        timestamp: req.auditContext.timestamp,
        requestId: req.auditContext.requestId,
        service: this.serviceName,
        request: {
          method: req.method,
          path: req.path,
          originalUrl: req.originalUrl,
          headers: this.sanitizeHeaders(req.headers),
          body: this.includeRequestBody ? this.truncateBody(req.body) : null,
          ip: req.ip || req.connection.remoteAddress,
          user: userContext,
        },
        response: {
          statusCode: res.statusCode,
          statusMessage: res.statusMessage,
          headers: this.sanitizeHeaders(res.getHeaders ? res.getHeaders() : {}),
          body: this.includeResponseBody
            ? this.truncateBody(responseBody)
            : null,
          duration,
        },
        // === ENHANCED FIELDS ===
        projectId: projectContext.projectId || null,
        organizationId: userContext.organizationId || null,
        organizationName: userContext.organizationName || null,
        documentDetails,
        requestContext,
        responseDetails,
        metadata: {
          success: res.statusCode < 400,
          errorType:
            res.statusCode >= 400 ? this.categorizeError(res.statusCode) : null,
          performance: {
            duration,
            slow: duration > 1000,
          },
          ...metadata,
        },
      };

      if (this.eventBus && this.eventBus.publish) {
        await this.eventBus.publish(
          `audit.${this.serviceName}.activity`,
          auditEvent
        );
      }
    } catch (error) {
      console.error("Audit middleware error:", error);
    }
  }

  categorizeError(statusCode) {
    if (statusCode >= 500) return "server_error";
    if (statusCode === 404) return "not_found";
    if (statusCode === 401) return "unauthorized";
    if (statusCode === 403) return "forbidden";
    if (statusCode === 400) return "bad_request";
    if (statusCode >= 400) return "client_error";
    return "unknown";
  }

  enableTracking() {
    this.enabled = true;
  }

  disableTracking() {
    this.enabled = false;
  }

  updateConfig(options) {
    Object.assign(this, options);
  }
}

const createUniversalAuditMiddleware = (eventBus, options = {}) => {
  const middleware = new UniversalAuditMiddleware(eventBus, options);
  return middleware.createMiddleware();
};

const createConfigurableAuditMiddleware = (eventBus, routeConfigs = {}) => {
  return (req, res, next) => {
    const routeKey = `${req.method}:${req.route?.path || req.path}`;
    const config = routeConfigs[routeKey] || routeConfigs.default || {};

    const middleware = new UniversalAuditMiddleware(eventBus, {
      serviceName: config.serviceName || "unknown-service",
      ...config,
    });

    return middleware.createMiddleware()(req, res, next);
  };
};

module.exports = {
  UniversalAuditMiddleware,
  createUniversalAuditMiddleware,
  createConfigurableAuditMiddleware,
};
