const Joi = require("joi");

const baseSchemas = {
  userId: Joi.string().uuid().required(),
  projectId: Joi.string().uuid().required(),
  email: Joi.string().email().required(),
  timestamp: Joi.string().isoDate().required(),
  correlationId: Joi.string().uuid().optional(),
};

const userEventSchemas = {
  userRegistrationStarted: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    fullName: Joi.string().required(),

    accountType: Joi.string()
      .valid("consultant", "developer", "freemium")
      .required(),
    isCompanyAdmin: Joi.boolean().default(false),
    registrationTimestamp: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  userRegistrationCompleted: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    fullName: Joi.string().required(),

    organizationName: Joi.string().required(),
    isCompanyAdmin: Joi.boolean().required(),
    completedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  userRegistrationFailed: Joi.object({
    email: baseSchemas.email,
    reason: Joi.string().required(),
    errorCode: Joi.string().optional(),
    failedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  userEmailVerificationRequested: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    fullName: Joi.string().required(),
    verificationCode: Joi.string().length(6).required(),
    expiresAt: baseSchemas.timestamp,
    source: Joi.string()
      .valid("registration", "email_change", "manual")
      .required(),
    correlationId: baseSchemas.correlationId,
  }),

  userEmailVerified: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    verifiedAt: baseSchemas.timestamp,
    method: Joi.string().valid("otp", "link", "admin").required(),
    correlationId: baseSchemas.correlationId,
  }),

  userLogin: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    loginTimestamp: baseSchemas.timestamp,
    ipAddress: Joi.string().ip().optional(),
    userAgent: Joi.string().optional(),
    location: Joi.string().optional(),
    sessionId: Joi.string().required(),
    correlationId: baseSchemas.correlationId,
  }),

  userLogout: Joi.object({
    userId: baseSchemas.userId,
    sessionId: Joi.string().required(),
    logoutTimestamp: baseSchemas.timestamp,
    logoutType: Joi.string().valid("manual", "auto", "forced").required(),
    correlationId: baseSchemas.correlationId,
  }),

  userAccountActivated: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    activatedBy: baseSchemas.userId,
    activatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  userAccountDeactivated: Joi.object({
    userId: baseSchemas.userId,
    email: baseSchemas.email,
    deactivatedBy: baseSchemas.userId,
    reason: Joi.string().required(),
    deactivatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  userRoleAssigned: Joi.object({
    userId: baseSchemas.userId,
    roleName: Joi.string().required(),
    scope: Joi.string().valid("global", "company", "project").required(),
    scopeId: Joi.string()
      .uuid()
      .when("scope", {
        is: Joi.valid("company", "project"),
        then: Joi.required(),
        otherwise: Joi.optional(),
      }),
    assignedBy: baseSchemas.userId,
    assignedAt: baseSchemas.timestamp,
    expiresAt: Joi.string().isoDate().optional(),
    correlationId: baseSchemas.correlationId,
  }),

  userInvitationSent: Joi.object({
    inviteeEmail: baseSchemas.email,
    inviterUserId: baseSchemas.userId,

    projectId: baseSchemas.projectId.optional(),
    roleName: Joi.string().required(),
    invitationToken: Joi.string().uuid().required(),
    expiresAt: baseSchemas.timestamp,
    invitationType: Joi.string().valid("company", "project").required(),
    correlationId: baseSchemas.correlationId,
  }),
};

const companyEventSchemas = {
  companyCreated: Joi.object({
    organizationName: Joi.string().required(),
    address: Joi.string().required(),
    linkedinAddress: Joi.string().uri().optional().allow(""),
    companyDescription: Joi.string().required(),
    accountType: Joi.string()
      .valid("consultant", "developer", "freemium")
      .required(),
    createdBy: baseSchemas.userId,
    adminUserId: baseSchemas.userId,
    createdAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyUpdated: Joi.object({
    updatedFields: Joi.array().items(Joi.string()).required(),
    previousValues: Joi.object().optional(),
    newValues: Joi.object().required(),
    updatedBy: baseSchemas.userId,
    updatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyActivated: Joi.object({
    organizationName: Joi.string().required(),
    adminUserId: baseSchemas.userId,
    activatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyDeactivated: Joi.object({
    organizationName: Joi.string().required(),
    reason: Joi.string().required(),
    deactivatedBy: baseSchemas.userId,
    deactivatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyDeleted: Joi.object({
    organizationName: Joi.string().required(),
    deletedBy: baseSchemas.userId,
    deletedAt: baseSchemas.timestamp,
    reason: Joi.string().optional(),
    correlationId: baseSchemas.correlationId,
  }),

  companyProfileCompleted: Joi.object({
    completedBy: baseSchemas.userId,
    completedAt: baseSchemas.timestamp,
    profileData: Joi.object({
      organizationName: Joi.string().required(),
      address: Joi.string().required(),
      linkedinAddress: Joi.string().uri().optional().allow(""),
      companyDescription: Joi.string().required(),
      logo: Joi.string().uri().optional(),
    }).required(),
    correlationId: baseSchemas.correlationId,
  }),

  companyVerificationRequested: Joi.object({
    requestedBy: baseSchemas.userId,
    verificationType: Joi.string()
      .valid("email", "document", "manual")
      .required(),
    requestedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyVerificationCompleted: Joi.object({
    verifiedBy: baseSchemas.userId,
    verificationType: Joi.string()
      .valid("email", "document", "manual")
      .required(),
    verifiedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyMemberAdded: Joi.object({
    userId: baseSchemas.userId,
    addedBy: baseSchemas.userId,
    roleName: Joi.string().required(),
    addedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyMemberRemoved: Joi.object({
    userId: baseSchemas.userId,
    removedBy: baseSchemas.userId,
    reason: Joi.string().optional(),
    removedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyAdminAssigned: Joi.object({
    userId: baseSchemas.userId,
    assignedBy: baseSchemas.userId,
    assignedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyTeamCreated: Joi.object({
    teamId: Joi.string().uuid().required(),
    teamName: Joi.string().required(),
    description: Joi.string().optional(),
    createdBy: baseSchemas.userId,
    createdAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  companyTeamMemberAdded: Joi.object({
    teamId: Joi.string().uuid().required(),
    userId: baseSchemas.userId,
    addedBy: baseSchemas.userId,
    roleName: Joi.string().optional(),
    addedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),
};

const projectEventSchemas = {
  projectCreated: Joi.object({
    projectId: baseSchemas.projectId,
    name: Joi.string().required(),
    description: Joi.string().allow("").optional(),

    createdBy: baseSchemas.userId,
    projectType: Joi.string()
      .valid("construction", "existing_building", "renovation")
      .required(),
    leedVersion: Joi.string().required(),
    targetCertification: Joi.string()
      .valid("certified", "silver", "gold", "platinum")
      .required(),
    location: Joi.object({
      address: Joi.string().required(),
      city: Joi.string().required(),
      state: Joi.string().required(),
      country: Joi.string().required(),
      zipCode: Joi.string().required(),
    }).required(),
    timeline: Joi.object({
      startDate: Joi.string().isoDate().required(),
      targetCompletionDate: Joi.string().isoDate().required(),
    }).required(),
    createdAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  projectUpdated: Joi.object({
    projectId: baseSchemas.projectId,
    updatedBy: baseSchemas.userId,
    updatedFields: Joi.array().items(Joi.string()).required(),
    previousValues: Joi.object().optional(),
    newValues: Joi.object().required(),
    reason: Joi.string().optional(),
    updatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  projectStatusChanged: Joi.object({
    projectId: baseSchemas.projectId,
    previousStatus: Joi.string()
      .valid("draft", "active", "on_hold", "completed", "cancelled")
      .required(),
    newStatus: Joi.string()
      .valid("draft", "active", "on_hold", "completed", "cancelled")
      .required(),
    changedBy: baseSchemas.userId,
    reason: Joi.string().optional(),
    changedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  projectMemberAdded: Joi.object({
    projectId: baseSchemas.projectId,
    userId: baseSchemas.userId,
    addedBy: baseSchemas.userId,
    role: Joi.string().required(),
    permissions: Joi.array().items(Joi.string()).required(),
    accessLevel: Joi.string().valid("read", "write", "admin").required(),
    addedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  projectDeleted: Joi.object({
    projectId: baseSchemas.projectId,

    deletedBy: baseSchemas.userId,
    reason: Joi.string().optional(),
    deletedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),
};

const documentEventSchemas = {
  folderStructureCreationRequested: Joi.object({
    organizationName: Joi.string().required(),
    userId: baseSchemas.userId,
    projectId: baseSchemas.projectId.optional(),
    structureType: Joi.string()
      .valid("LEED_PROJECT_STRUCTURE", "basic", "custom")
      .required(),
    requestedBy: baseSchemas.userId,
    requestedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  folderStructureCreated: Joi.object({
    organizationName: Joi.string().required(),
    structureType: Joi.string().required(),
    createdBy: baseSchemas.userId,
    createdAt: baseSchemas.timestamp,
    success: Joi.boolean().required(),
    folderCount: Joi.number().integer().min(0).optional(),
    correlationId: baseSchemas.correlationId,
  }),

  folderStructureCreationFailed: Joi.object({
    structureType: Joi.string().required(),
    requestedBy: baseSchemas.userId,
    error: Joi.string().required(),
    errorCode: Joi.string().optional(),
    failedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  documentUploaded: Joi.object({
    documentId: Joi.string().uuid().required(),
    fileName: Joi.string().required(),
    fileSize: Joi.number().integer().min(0).required(),
    mimeType: Joi.string().required(),
    uploadedBy: baseSchemas.userId,

    projectId: baseSchemas.projectId.optional(),
    folderPath: Joi.string().required(),
    uploadedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),
};

const notificationEventSchemas = {
  emailSendRequested: Joi.object({
    to: baseSchemas.email,
    subject: Joi.string().required(),
    template: Joi.string().required(),
    data: Joi.object().required(),
    sentAt: baseSchemas.timestamp,
    service: Joi.string().required(),
    correlationId: baseSchemas.correlationId,
  }),

  emailSent: Joi.object({
    to: baseSchemas.email,
    subject: Joi.string().required(),
    template: Joi.string().required(),
    messageId: Joi.string().required(),
    provider: Joi.string().required(),
    sentAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  emailFailed: Joi.object({
    to: baseSchemas.email,
    subject: Joi.string().required(),
    template: Joi.string().required(),
    error: Joi.string().required(),
    errorCode: Joi.string().optional(),
    failedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),
};

const rbacEventSchemas = {
  roleAssigned: Joi.object({
    userId: baseSchemas.userId,
    roleName: Joi.string().required(),

    projectId: baseSchemas.projectId.optional(),
    assignedBy: baseSchemas.userId,
    assignedAt: baseSchemas.timestamp,
    scope: Joi.string().valid("global", "company", "project").required(),
    scopeId: Joi.string().uuid().optional(),
    expiresAt: Joi.string().isoDate().optional(),
    correlationId: baseSchemas.correlationId,
  }),

  roleUnassigned: Joi.object({
    userId: baseSchemas.userId,
    roleName: Joi.string().required(),

    projectId: baseSchemas.projectId.optional(),
    unassignedBy: baseSchemas.userId,
    unassignedAt: baseSchemas.timestamp,
    reason: Joi.string().optional(),
    correlationId: baseSchemas.correlationId,
  }),

  permissionGranted: Joi.object({
    userId: baseSchemas.userId,
    permission: Joi.string().required(),
    resource: Joi.string().required(),
    action: Joi.string().required(),
    scope: Joi.string().valid("global", "company", "project").required(),
    scopeId: Joi.string().uuid().optional(),
    grantedBy: baseSchemas.userId,
    grantedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),
};

const auditEventSchemas = {
  dataCreated: Joi.object({
    entityType: Joi.string().required(),
    entityId: Joi.string().required(),
    userId: baseSchemas.userId,

    projectId: baseSchemas.projectId.optional(),
    action: Joi.string().default("create"),
    details: Joi.object().optional(),
    createdAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  dataUpdated: Joi.object({
    entityType: Joi.string().required(),
    entityId: Joi.string().required(),
    userId: baseSchemas.userId,

    projectId: baseSchemas.projectId.optional(),
    action: Joi.string().default("update"),
    changes: Joi.object().required(),
    previousValues: Joi.object().optional(),
    updatedAt: baseSchemas.timestamp,
    correlationId: baseSchemas.correlationId,
  }),

  securityLoginAttempt: Joi.object({
    email: baseSchemas.email,
    success: Joi.boolean().required(),
    ipAddress: Joi.string().ip().optional(),
    userAgent: Joi.string().optional(),
    attemptedAt: baseSchemas.timestamp,
    errorReason: Joi.string().when("success", {
      is: false,
      then: Joi.required(),
      otherwise: Joi.optional(),
    }),
    correlationId: baseSchemas.correlationId,
  }),
};

const ocrEventSchemas = {
  ocrExtractRequest: Joi.object({
    jobId: Joi.string().uuid().required(),
    projectId: baseSchemas.projectId,
    userId: baseSchemas.userId,
    organizationId: Joi.string().uuid().required(),
    files: Joi.object().pattern(Joi.string(), Joi.string().uri()).required(),
    categories: Joi.array().items(Joi.string()).optional(),
    credits: Joi.array().items(Joi.string()).optional(),
    options: Joi.object({
      priority: Joi.string().valid("low", "normal", "high").default("normal"),
      enableRealTimeUpdates: Joi.boolean().default(true),
      extractionMode: Joi.string().valid("full", "incremental").default("full"),
      qualityLevel: Joi.string()
        .valid("fast", "standard", "high")
        .default("standard"),
    }).optional(),
    metadata: Joi.object().optional(),
  }),

  ocrProgressUpdate: Joi.object({
    jobId: Joi.string().uuid().required(),
    status: Joi.string()
      .valid("pending", "processing", "completed", "failed", "cancelled")
      .required(),
    progress: Joi.object({
      percentage: Joi.number().min(0).max(100).required(),
      stage: Joi.string()
        .valid(
          "initializing",
          "downloading",
          "extracting",
          "analyzing",
          "finalizing"
        )
        .optional(),
      currentFile: Joi.string().optional(),
      totalFiles: Joi.number().integer().min(0).required(),
      processedFiles: Joi.number().integer().min(0).required(),
      estimatedTimeRemaining: Joi.number().integer().min(0).optional(),
    }).required(),
    timestamp: baseSchemas.timestamp,
    metadata: Joi.object().optional(),
  }),

  ocrJobCompleted: Joi.object({
    jobId: Joi.string().uuid().required(),
    result: Joi.object().required(),
    timestamp: baseSchemas.timestamp,
    metadata: Joi.object().optional(),
  }),

  ocrJobFailed: Joi.object({
    jobId: Joi.string().uuid().required(),
    error: Joi.object({
      code: Joi.string().required(),
      message: Joi.string().required(),
      details: Joi.object().optional(),
    }).required(),
    timestamp: baseSchemas.timestamp,
    metadata: Joi.object().optional(),
  }),

  ocrCancelRequest: Joi.object({
    jobId: Joi.string().uuid().required(),
    userId: baseSchemas.userId,
    reason: Joi.string().optional(),
    timestamp: baseSchemas.timestamp,
  }),
};

module.exports = {
  userEventSchemas,
  companyEventSchemas,
  projectEventSchemas,
  documentEventSchemas,
  notificationEventSchemas,
  rbacEventSchemas,
  auditEventSchemas,
  ocrEventSchemas,
  baseSchemas,

  allSchemas: {
    ...userEventSchemas,
    ...companyEventSchemas,
    ...projectEventSchemas,
    ...documentEventSchemas,
    ...notificationEventSchemas,
    ...rbacEventSchemas,
    ...auditEventSchemas,
    ...ocrEventSchemas,
  },

  validateEvent: (eventType, eventData) => {
    const schema = module.exports.allSchemas[eventType];
    if (!schema) {
      throw new Error(`No schema found for event type: ${eventType}`);
    }
    return schema.validate(eventData);
  },
};
