const { getEventBus, AUDIT_EVENTS } = require("@leed-ai/event-bus");

const AuditLog = require("../models/AuditLog");
const Logger = require("@leed-ai/logger");

const logger = new Logger("audit-event-subscriber");

class AuditEventSubscriber {
  constructor() {
    this.eventBus = null;
    this.serviceName = "audit-service";
    this.subscriptions = new Map();
    this.eventBuffer = [];
    this.bufferFlushInterval = null;
    this.bufferSize = parseInt(process.env.AUDIT_BUFFER_SIZE) || 100;
    this.flushIntervalMs = parseInt(process.env.AUDIT_FLUSH_INTERVAL) || 5000;
    this.auditLogModel = AuditLog;
  }

  async initialize() {
    try {
      logger.info("🔄 Initializing Enhanced Audit Service Event Subscriber...");

      this.eventBus = getEventBus();
      await this.eventBus.connect();

      await this.subscribeToEvents();

      this.startBufferFlushInterval();

      logger.info("✅ Enhanced Audit Service Event Subscriber initialized");
    } catch (error) {
      logger.error("❌ Failed to initialize Audit Event Subscriber:", error);
      throw error;
    }
  }

  async subscribeToEvents() {
    try {
      logger.info("🔄 Setting up enhanced audit event subscriptions...");

      const authAuditActivitySub = await this.eventBus.subscribe(
        "audit.auth-service.activity",
        this.handleUniversalAuditEvent.bind(this),
        {
          timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 15000,
          priority: "high",
        }
      );
      this.subscriptions.set("authAuditActivity", authAuditActivitySub);

      const projectAuditActivitySub = await this.eventBus.subscribe(
        "audit.project-service.activity",
        this.handleUniversalAuditEvent.bind(this),
        {
          timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 15000,
          priority: "high",
        }
      );
      this.subscriptions.set("projectAuditActivity", projectAuditActivitySub);

      const documentAuditActivitySub = await this.eventBus.subscribe(
        "audit.document-service.activity",
        this.handleUniversalAuditEvent.bind(this),
        {
          timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 15000,
          priority: "high",
        }
      );
      this.subscriptions.set("documentAuditActivity", documentAuditActivitySub);

      const notificationAuditActivitySub = await this.eventBus.subscribe(
        "audit.notification-service.activity",
        this.handleUniversalAuditEvent.bind(this),
        {
          timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 15000,
          priority: "high",
        }
      );
      this.subscriptions.set(
        "notificationAuditActivity",
        notificationAuditActivitySub
      );

      const configAuditActivitySub = await this.eventBus.subscribe(
        "audit.config-service.activity",
        this.handleUniversalAuditEvent.bind(this),
        {
          timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 15000,
          priority: "high",
        }
      );
      this.subscriptions.set("configAuditActivity", configAuditActivitySub);
    } catch (error) {
      logger.error("❌ Failed to subscribe to events:", error);
      throw error;
    }
  }

  mapEventTypeToAction(eventType) {
    if (!eventType) return "UNKNOWN";

    const actionMap = {
      "audit.data.created": "CREATE",
      "audit.data.updated": "UPDATE",
      "audit.data.deleted": "DELETE",
      "audit.data.accessed": "READ",
      "audit.data.exported": "EXPORT",
      "audit.security.login.attempt": "LOGIN_ATTEMPT",
      "audit.security.login.success": "LOGIN_SUCCESS",
      "audit.security.login.failure": "LOGIN_FAILED",
      "audit.security.logout": "LOGOUT",
      "audit.security.permission.denied": "ACCESS_DENIED",
      "audit.security.suspicious.activity": "SECURITY_ALERT",
      "audit.system.error": "SYSTEM_ERROR",
      "audit.system.warning": "SYSTEM_WARNING",
      "audit.system.info": "SYSTEM_INFO",
      "audit.error.occurred": "ERROR",
      "audit.warning.occurred": "WARNING",
      "audit.info.occurred": "INFO",
    };

    return actionMap[eventType] || "UNKNOWN";
  }

  // === NEW: Enhanced audit record creation ===
  createEnhancedAuditRecord(auditEvent) {
    const action = this.mapEventTypeToAction(auditEvent.eventType);

    // Base audit record
    const auditRecord = {
      eventId:
        auditEvent.requestId ||
        auditEvent.id ||
        auditEvent.correlationId ||
        `event_${Date.now()}`,
      service: auditEvent.service,
      api:
        auditEvent.request?.path ||
        auditEvent.request?.originalUrl ||
        "unknown",
      action: action,
      method: auditEvent.request?.method || "GET",
      status: auditEvent.response?.statusCode || 200,
      timestamp: new Date(auditEvent.timestamp),
      userId:
        auditEvent.request?.user?.userId ||
        auditEvent.request?.user?.id ||
        null,
      userEmail:
        auditEvent.request?.user?.userEmail ||
        auditEvent.request?.user?.email ||
        null,
      ip: auditEvent.request?.ip || null,
      success:
        auditEvent.metadata?.success !== undefined
          ? auditEvent.metadata.success
          : auditEvent.response?.statusCode >= 200 &&
            auditEvent.response?.statusCode < 400,
      duration: auditEvent.response?.duration || 0,
    };

    // === NEW: Enhanced fields ===
    if (auditEvent.projectId) {
      auditRecord.projectId = auditEvent.projectId;
    }

    if (auditEvent.organizationId) {
      auditRecord.organizationId = auditEvent.organizationId;
    }

    if (auditEvent.organizationName) {
      auditRecord.organizationName = auditEvent.organizationName;
    }

    // Document details
    if (auditEvent.documentDetails) {
      auditRecord.documentDetails = {
        category: auditEvent.documentDetails.category,
        folderType: auditEvent.documentDetails.folderType,
        fileCount: auditEvent.documentDetails.fileCount,
        totalSize: auditEvent.documentDetails.totalSize,
        fileTypes: auditEvent.documentDetails.fileTypes,
        filenames: auditEvent.documentDetails.filenames,
      };
    }

    // Request context
    if (auditEvent.requestContext) {
      auditRecord.requestContext = {
        userAgent: auditEvent.requestContext.userAgent,
        referer: auditEvent.requestContext.referer,
        queryParams: auditEvent.requestContext.queryParams,
        requestBody: auditEvent.requestContext.requestBody,
      };
    }

    // Response details
    if (auditEvent.responseDetails) {
      auditRecord.responseDetails = {
        contentLength: auditEvent.responseDetails.contentLength,
        responseTime: auditEvent.responseDetails.responseTime,
        errorMessage: auditEvent.responseDetails.errorMessage,
        warningCount: auditEvent.responseDetails.warningCount,
        successCount: auditEvent.responseDetails.successCount,
      };
    }

    // Metadata
    if (auditEvent.metadata) {
      auditRecord.metadata = {
        batchOperation: auditEvent.metadata.batchOperation || false,
        operationType: auditEvent.metadata.operationType,
        tags: auditEvent.metadata.tags || [],
        severity: auditEvent.metadata.severity || "low",
      };
    }

    return auditRecord;
  }

  async handleUniversalAuditEvent(event) {
    try {
      const auditEvent = event.data || event;

      logger.debug("📥 Processing enhanced audit event", {
        eventType: auditEvent.eventType,
        service: auditEvent.service,
        projectId: auditEvent.projectId,
        organizationId: auditEvent.organizationId,
        hasDocumentDetails: !!auditEvent.documentDetails,
      });

      const auditRecord = this.createEnhancedAuditRecord(auditEvent);

      logger.debug("📋 Created enhanced audit record:", {
        eventId: auditRecord.eventId,
        service: auditRecord.service,
        api: auditRecord.api,
        action: auditRecord.action,
        method: auditRecord.method,
        status: auditRecord.status,
        success: auditRecord.success,
        duration: auditRecord.duration,
        projectId: auditRecord.projectId,
        organizationId: auditRecord.organizationId,
        hasDocumentDetails: !!auditRecord.documentDetails,
        hasRequiredFields: {
          eventId: !!auditRecord.eventId,
          service: !!auditRecord.service,
          api: !!auditRecord.api,
          action: !!auditRecord.action,
          method: !!auditRecord.method,
          status: !isNaN(auditRecord.status),
          timestamp: auditRecord.timestamp instanceof Date,
          success: typeof auditRecord.success === "boolean",
          duration: typeof auditRecord.duration === "number",
        },
      });

      // Add to buffer for batch processing
      this.eventBuffer.push(auditRecord);

      // Immediate flush if buffer is full
      if (this.eventBuffer.length >= this.bufferSize) {
        await this.flushBuffer();
      }
    } catch (error) {
      logger.error("❌ Failed to process enhanced audit event:", {
        error: error.message,
        stack: error.stack,
        eventType: event?.data?.eventType || event?.eventType,
        service: event?.data?.service || event?.service,
      });
    }
  }

  async flushBuffer() {
    if (this.eventBuffer.length === 0) return;

    const eventsToSave = [...this.eventBuffer];
    this.eventBuffer = [];

    try {
      logger.debug(
        `💾 Flushing ${eventsToSave.length} enhanced audit events to database...`
      );

      // Validate events before saving
      const validEvents = eventsToSave.filter((event) => {
        const isValid =
          event.eventId &&
          event.service &&
          event.api &&
          event.action &&
          event.method;

        if (!isValid) {
          logger.warn("⚠️ Skipping invalid enhanced audit event:", {
            eventId: event.eventId,
            service: event.service,
            api: event.api,
            action: event.action,
          });
        }

        return isValid;
      });

      if (validEvents.length > 0) {
        await this.auditLogModel.insertMany(validEvents, {
          ordered: false,
          rawResult: false,
        });

        logger.info(
          `✅ Successfully saved ${validEvents.length} enhanced audit events to database`
        );

        // Log summary of project-related events
        const projectEvents = validEvents.filter((e) => e.projectId);
        if (projectEvents.length > 0) {
          logger.info(
            `📊 Project-related events saved: ${projectEvents.length}`,
            {
              projectIds: [...new Set(projectEvents.map((e) => e.projectId))],
              organizations: [
                ...new Set(
                  projectEvents.map((e) => e.organizationId).filter(Boolean)
                ),
              ],
              services: [...new Set(projectEvents.map((e) => e.service))],
            }
          );
        }
      } else {
        logger.warn("⚠️ No valid enhanced audit events to save");
      }
    } catch (error) {
      logger.error("❌ Failed to save enhanced audit events to database:", {
        error: error.message,
        stack: error.stack,
        eventCount: this.eventBuffer.length,
      });

      // Add failed events back to buffer for retry
      this.eventBuffer.unshift(...eventsToSave);
    }
  }

  startBufferFlushInterval() {
    if (this.bufferFlushInterval) {
      clearInterval(this.bufferFlushInterval);
    }

    this.bufferFlushInterval = setInterval(async () => {
      await this.flushBuffer();
    }, this.flushIntervalMs);

    logger.info(
      `⏰ Enhanced audit buffer flush interval started: ${this.flushIntervalMs}ms`
    );
  }

  async disconnect() {
    try {
      logger.info("🔄 Disconnecting Enhanced Audit Event Subscriber...");

      // Flush remaining events
      await this.flushBuffer();

      // Clear interval
      if (this.bufferFlushInterval) {
        clearInterval(this.bufferFlushInterval);
        this.bufferFlushInterval = null;
      }

      // Unsubscribe from all events
      for (const [name, subscription] of this.subscriptions) {
        try {
          await this.eventBus.unsubscribe(subscription);
          logger.debug(`✅ Unsubscribed from ${name}`);
        } catch (error) {
          logger.error(`❌ Failed to unsubscribe from ${name}:`, error);
        }
      }
      this.subscriptions.clear();

      // Disconnect event bus
      if (this.eventBus) {
        await this.eventBus.disconnect();
        this.eventBus = null;
      }

      logger.info("✅ Enhanced Audit Event Subscriber disconnected");
    } catch (error) {
      logger.error(
        "❌ Failed to disconnect Enhanced Audit Event Subscriber:",
        error
      );
      throw error;
    }
  }
}

// Export both the class and the getter function for compatibility
const getAuditEventSubscriber = () => {
  return new AuditEventSubscriber();
};

module.exports = {
  AuditEventSubscriber,
  getAuditEventSubscriber,
};
