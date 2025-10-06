const { v4: uuidv4 } = require("uuid");
const { validateEvent } = require("./eventSchemas");
const { EVENT_PRIORITIES, EVENT_CATEGORIES } = require("./eventTypes");

const createEvent = (type, data, options = {}) => {
  const event = {
    id: options.id || uuidv4(),
    type,
    data,
    timestamp: options.timestamp || new Date().toISOString(),
    source: options.source || "unknown",
    version: options.version || "1.0",
    correlationId: options.correlationId || uuidv4(),
    metadata: {
      priority: options.priority || EVENT_PRIORITIES.MEDIUM,
      category: options.category || inferCategoryFromType(type),
      tags: options.tags || [],
      retryable: options.retryable !== false,
      maxRetries: options.maxRetries || 3,
      ...options.metadata,
    },
  };

  if (options.validate !== false) {
    try {
      validateEvent(type, event);
    } catch (error) {
      throw new Error(`Event validation failed: ${error.message}`);
    }
  }

  return event;
};

const inferCategoryFromType = (type) => {
  const typePrefix = type.split(".")[0];
  return EVENT_CATEGORIES[typePrefix.toUpperCase()] || "system";
};

const createUserRegistrationEvent = (userData, options = {}) => {
  return createEvent(
    "user.registration.started",
    {
      userId: userData.userId,
      email: userData.email,

      registrationType: userData.registrationType || "individual",
      source: userData.source || "web",
    },
    {
      source: "auth-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      ...options,
    }
  );
};

const createEmailVerificationRequestedEvent = (
  verificationData,
  options = {}
) => {
  return createEvent(
    "user.email.verification.requested",
    {
      userId: verificationData.userId,
      email: verificationData.email,
      fullName: verificationData.fullName,
      verificationCode: verificationData.verificationCode,
      expiresAt: verificationData.expiresAt,
      source: verificationData.source || "registration",
    },
    {
      source: "auth-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        triggerNotification: true,
        notificationTemplate: "verify-email",
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createEmailVerificationSentEvent = (verificationData, options = {}) => {
  return createEvent(
    "user.email.verification.sent",
    {
      userId: verificationData.userId,
      email: verificationData.email,
      notificationId: verificationData.notificationId,
      sentAt: verificationData.sentAt,
      expiresAt: verificationData.expiresAt,
    },
    {
      source: "notification-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.MEDIUM,
      ...options,
    }
  );
};

const createEmailVerificationFailedEvent = (verificationData, options = {}) => {
  return createEvent(
    "user.email.verification.failed",
    {
      userId: verificationData.userId,
      email: verificationData.email,
      reason: verificationData.reason,
      errorCode: verificationData.errorCode || "EMAIL_SEND_FAILED",
      attemptCount: verificationData.attemptCount || 1,
    },
    {
      source: "notification-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        retryable: true,
        maxRetries: 3,
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createEmailVerificationResentEvent = (verificationData, options = {}) => {
  return createEvent(
    "user.email.verification.resent",
    {
      userId: verificationData.userId,
      email: verificationData.email,
      newVerificationCode: verificationData.newVerificationCode,
      newExpiresAt: verificationData.newExpiresAt,
      previousAttempts: verificationData.previousAttempts || 0,
      requestedBy: verificationData.requestedBy || "user",
    },
    {
      source: "auth-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        triggerNotification: true,
        notificationTemplate: "verify-email",
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createPasswordResetRequestedEvent = (resetData, options = {}) => {
  return createEvent(
    "user.password.reset.requested",
    {
      userId: resetData.userId,
      email: resetData.email,
      fullName: resetData.fullName,
      resetToken: resetData.resetToken,
      expiresAt: resetData.expiresAt,
      requestedBy: resetData.requestedBy || "user",
      ipAddress: resetData.ipAddress,
      userAgent: resetData.userAgent,
    },
    {
      source: "auth-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        triggerNotification: true,
        notificationTemplate: "password-reset",
        securityEvent: true,
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createPasswordResetSentEvent = (resetData, options = {}) => {
  return createEvent(
    "user.password.reset.sent",
    {
      userId: resetData.userId,
      email: resetData.email,
      notificationId: resetData.notificationId,
      sentAt: resetData.sentAt,
      expiresAt: resetData.expiresAt,
      resetToken: resetData.resetToken,
    },
    {
      source: "notification-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.MEDIUM,
      metadata: {
        securityEvent: true,
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createPasswordResetFailedEvent = (resetData, options = {}) => {
  return createEvent(
    "user.password.reset.failed",
    {
      userId: resetData.userId,
      email: resetData.email,
      reason: resetData.reason,
      errorCode: resetData.errorCode || "EMAIL_SEND_FAILED",
      attemptCount: resetData.attemptCount || 1,
      resetToken: resetData.resetToken,
    },
    {
      source: "notification-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        securityEvent: true,
        retryable: true,
        maxRetries: 3,
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createPasswordResetCompletedEvent = (resetData, options = {}) => {
  return createEvent(
    "user.password.reset.completed",
    {
      userId: resetData.userId,
      email: resetData.email,
      resetAt: resetData.resetAt || new Date().toISOString(),
      ipAddress: resetData.ipAddress,
      userAgent: resetData.userAgent,
      resetMethod: resetData.resetMethod || "email_link",
    },
    {
      source: "auth-service",
      category: EVENT_CATEGORIES.USER,
      priority: EVENT_PRIORITIES.HIGH,
      metadata: {
        securityEvent: true,
        triggerNotification: true,
        notificationTemplate: "password-reset-success",
        ...options.metadata,
      },
      ...options,
    }
  );
};

const createProjectCreationEvent = (projectData, options = {}) => {
  return createEvent(
    "project.created",
    {
      projectId: projectData.projectId,
      name: projectData.name,
      description: projectData.description || "",

      createdBy: projectData.createdBy,
      projectType: projectData.projectType,
      leedVersion: projectData.leedVersion,
      targetCertification: projectData.targetCertification,
      location: projectData.location,
      timeline: projectData.timeline,
    },
    {
      source: "project-service",
      category: EVENT_CATEGORIES.PROJECT,
      priority: EVENT_PRIORITIES.HIGH,
      ...options,
    }
  );
};

const createDocumentUploadEvent = (documentData, options = {}) => {
  return createEvent(
    "document.upload.completed",
    {
      documentId: documentData.documentId,
      fileName: documentData.fileName,
      fileSize: documentData.fileSize,
      fileType: documentData.fileType,
      filePath: documentData.filePath,
      checksum: documentData.checksum,
      uploadedBy: documentData.uploadedBy,
      projectId: documentData.projectId,
      uploadDuration: documentData.uploadDuration,
      storageLocation: documentData.storageLocation,
    },
    {
      source: "document-service",
      category: EVENT_CATEGORIES.DOCUMENT,
      priority: EVENT_PRIORITIES.MEDIUM,
      ...options,
    }
  );
};

const createNotificationTriggerEvent = (notificationData, options = {}) => {
  return createEvent(
    "notification.email.send.requested",
    {
      notificationId: notificationData.notificationId || uuidv4(),
      recipientId: notificationData.recipientId,
      email: notificationData.email,
      template: notificationData.template,
      templateData: notificationData.templateData,
      priority: notificationData.priority || EVENT_PRIORITIES.MEDIUM,
      category: notificationData.category,
      scheduledAt: notificationData.scheduledAt,
      tags: notificationData.tags || [],
    },
    {
      source: options.source || "notification-service",
      category: EVENT_CATEGORIES.NOTIFICATION,
      priority: notificationData.priority || EVENT_PRIORITIES.MEDIUM,
      ...options,
    }
  );
};

const createAuditEvent = (auditType, auditData, options = {}) => {
  return createEvent(`audit.${auditType}`, auditData, {
    source: "audit-service",
    category: EVENT_CATEGORIES.AUDIT,
    priority: EVENT_PRIORITIES.LOW,
    ...options,
  });
};

const createErrorEvent = (errorData, options = {}) => {
  return createEvent(
    "audit.error.occurred",
    {
      errorId: errorData.errorId || uuidv4(),
      errorType: errorData.errorType,
      errorMessage: errorData.errorMessage,
      stackTrace: errorData.stackTrace,
      userId: errorData.userId,
      requestId: errorData.requestId,
      endpoint: errorData.endpoint,
      method: errorData.method,
      statusCode: errorData.statusCode,
      severity: errorData.severity || "medium",
    },
    {
      source: options.source || "system",
      category: EVENT_CATEGORIES.AUDIT,
      priority: getPriorityFromSeverity(errorData.severity),
      ...options,
    }
  );
};

const getPriorityFromSeverity = (severity) => {
  const severityMap = {
    low: EVENT_PRIORITIES.LOW,
    medium: EVENT_PRIORITIES.MEDIUM,
    high: EVENT_PRIORITIES.HIGH,
    critical: EVENT_PRIORITIES.CRITICAL,
  };
  return severityMap[severity] || EVENT_PRIORITIES.MEDIUM;
};

const extractUserContext = (event) => {
  const { data, metadata } = event;
  return {
    userId: data.userId || data.createdBy || data.updatedBy || null,
    email: data.email || null,
    sessionId: metadata.sessionId || null,
  };
};

const extractProjectContext = (event) => {
  const { data } = event;
  return {
    projectId: data.projectId || null,
    analysisId: data.analysisId || null,
  };
};

const shouldTriggerNotification = (event) => {
  const notificationTriggers = [
    "user.registration.completed",
    "user.invitation.accepted",
    "project.created",
    "project.analysis.completed",
    "document.upload.completed",
    "document.validation.failed",
    "ai.analysis.completed",
    "audit.error.occurred",
  ];

  return (
    notificationTriggers.includes(event.type) ||
    event.metadata.priority === EVENT_PRIORITIES.CRITICAL ||
    event.metadata.triggerNotification === true
  );
};

const getNotificationTemplate = (event) => {
  const templateMap = {
    "user.registration.completed": "user-welcome",
    "user.invited": "user-invitation",
    "project.created": "project-created",
    "project.analysis.completed": "analysis-completed",
    "document.upload.completed": "document-uploaded",
    "document.validation.failed": "document-validation-failed",
    "ai.analysis.completed": "ai-analysis-completed",
    "audit.error.occurred": "error-notification",
  };

  return templateMap[event.type] || "generic-notification";
};

const createRetryOptions = (event, attempt = 1) => {
  const baseDelay = 1000;
  const maxDelay = 60000;
  const delay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);

  return {
    attempt,
    delay,
    maxAttempts: event.metadata.maxRetries || 3,
    retryable: event.metadata.retryable !== false,
    nextRetryAt: new Date(Date.now() + delay).toISOString(),
  };
};

const matchesPattern = (pattern, eventType) => {
  if (pattern === "*") return true;
  if (pattern === eventType) return true;

  if (pattern.includes("*")) {
    const regexPattern = pattern.replace(/\./g, "\\.").replace(/\*/g, ".*");
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(eventType);
  }

  return false;
};

const groupEventsByCorrelation = (events) => {
  return events.reduce((groups, event) => {
    const corrId = event.correlationId;
    if (!groups[corrId]) {
      groups[corrId] = [];
    }
    groups[corrId].push(event);
    return groups;
  }, {});
};

const calculateEventMetrics = (events) => {
  if (events.length === 0) {
    return { totalEvents: 0, avgProcessingTime: 0, errorRate: 0 };
  }

  const totalEvents = events.length;
  const errorEvents = events.filter(
    (e) => e.type.includes("failed") || e.type.includes("error")
  );
  const errorRate = (errorEvents.length / totalEvents) * 100;

  const eventsWithDuration = events.filter(
    (e) => e.metadata.processingDuration
  );
  const avgProcessingTime =
    eventsWithDuration.length > 0
      ? eventsWithDuration.reduce(
          (sum, e) => sum + e.metadata.processingDuration,
          0
        ) / eventsWithDuration.length
      : 0;

  return {
    totalEvents,
    errorEvents: errorEvents.length,
    errorRate: Math.round(errorRate * 100) / 100,
    avgProcessingTime: Math.round(avgProcessingTime * 100) / 100,
  };
};

module.exports = {
  createEvent,
  createUserRegistrationEvent,
  createEmailVerificationRequestedEvent,
  createEmailVerificationSentEvent,
  createEmailVerificationFailedEvent,
  createEmailVerificationResentEvent,
  createPasswordResetRequestedEvent,
  createPasswordResetSentEvent,
  createPasswordResetFailedEvent,
  createPasswordResetCompletedEvent,
  createProjectCreationEvent,
  createDocumentUploadEvent,
  createNotificationTriggerEvent,
  createAuditEvent,
  createErrorEvent,
  extractUserContext,
  extractProjectContext,
  shouldTriggerNotification,
  getNotificationTemplate,
  createRetryOptions,
  matchesPattern,
  groupEventsByCorrelation,
  calculateEventMetrics,
  inferCategoryFromType,
  getPriorityFromSeverity,
};
