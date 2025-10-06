const USER_EVENTS = {
  USER_REGISTRATION_STARTED: "user.registration.started",
  USER_REGISTRATION_COMPLETED: "user.registration.completed",
  USER_REGISTRATION_FAILED: "user.registration.failed",

  USER_INVITED: "user.invited",
  USER_ACTIVATED: "user.activated",
  USER_DEACTIVATED: "user.deactivated",

  USER_EMAIL_VERIFICATION_REQUESTED: "user.email.verification.requested",
  USER_EMAIL_VERIFICATION_SENT: "user.email.verification.sent",
  USER_EMAIL_VERIFICATION_COMPLETED: "user.email.verification.completed",
  USER_EMAIL_VERIFICATION_FAILED: "user.email.verification.failed",
  USER_EMAIL_VERIFIED: "user.email.verified",
  USER_EMAIL_VERIFICATION_RESENT: "user.email.verification.resent",

  USER_PASSWORD_RESET_REQUESTED: "user.password.reset.requested",
  USER_PASSWORD_RESET_SENT: "user.password.reset.sent",
  USER_PASSWORD_RESET_COMPLETED: "user.password.reset.completed",
  USER_PASSWORD_CHANGED: "user.password.changed",

  USER_PROFILE_UPDATED: "user.profile.updated",
  USER_PROFILE_COMPLETED: "user.profile.completed",

  USER_CREATED: "user.created",
  USER_UPDATED: "user.updated",
  USER_DELETED: "user.deleted",

  USER_LOGIN: "user.login",
  USER_LOGOUT: "user.logout",
  USER_LOGIN_FAILED: "user.login.failed",

  USER_ACCOUNT_ACTIVATED: "user.account.activated",
  USER_ACCOUNT_DEACTIVATED: "user.account.deactivated",
  USER_ACCOUNT_DELETED: "user.account.deleted",
  USER_ACCOUNT_SUSPENDED: "user.account.suspended",

  USER_ROLE_ASSIGNED: "user.role.assigned",
  USER_ROLE_REMOVED: "user.role.removed",
  USER_PERMISSION_GRANTED: "user.permission.granted",
  USER_PERMISSION_REVOKED: "user.permission.revoked",

  USER_INVITATION_SENT: "user.invitation.sent",
  USER_INVITATION_ACCEPTED: "user.invitation.accepted",
  USER_INVITATION_DECLINED: "user.invitation.declined",
  USER_INVITATION_EXPIRED: "user.invitation.expired",

  TEAM_MEMBER_INVITED: "team.member.invited",
  TEAM_MEMBER_JOINED: "team.member.joined",
  TEAM_MEMBER_LEFT: "team.member.left",
  TEAM_MEMBER_REMOVED: "team.member.removed",
  TEAM_MEMBER_ROLE_UPDATED: "team.member.role.changed",
  TEAM_MEMBER_ACCEPTED_INVITATION: "team.member.accepted.invitation",

  SUPER_ADMIN_DEMOTED: "user.super_admin.demoted",
  SUPER_ADMIN_PROMOTED: "user.super_admin.promoted",
};

const COMPANY_EVENTS = {
  COMPANY_CREATED: "company.created",
  COMPANY_UPDATED: "company.updated",
  COMPANY_DELETED: "company.deleted",
  COMPANY_ACTIVATED: "company.activated",
  COMPANY_DEACTIVATED: "company.deactivated",
  COMPANY_SUSPENDED: "company.suspended",

  COMPANY_PROFILE_COMPLETED: "company.profile.completed",
  COMPANY_PROFILE_UPDATED: "company.profile.updated",
  COMPANY_VERIFICATION_REQUESTED: "company.verification.requested",
  COMPANY_VERIFICATION_COMPLETED: "company.verification.completed",
  COMPANY_VERIFICATION_FAILED: "company.verification.failed",

  COMPANY_SETTINGS_UPDATED: "company.settings.updated",
  COMPANY_SUBSCRIPTION_CHANGED: "company.subscription.changed",
  COMPANY_PLAN_UPGRADED: "company.plan.upgraded",
  COMPANY_PLAN_DOWNGRADED: "company.plan.downgraded",

  COMPANY_MEMBER_ADDED: "company.member.added",
  COMPANY_MEMBER_REMOVED: "company.member.removed",
  COMPANY_MEMBER_ROLE_CHANGED: "company.member.role.changed",
  COMPANY_ADMIN_ASSIGNED: "company.admin.assigned",
  COMPANY_ADMIN_REMOVED: "company.admin.removed",

  COMPANY_TEAM_CREATED: "company.team.created",
  COMPANY_TEAM_UPDATED: "company.team.updated",
  COMPANY_TEAM_DELETED: "company.team.deleted",
  COMPANY_TEAM_MEMBER_ADDED: "company.team.member.added",
  COMPANY_TEAM_MEMBER_REMOVED: "company.team.member.removed",
};

const PROJECT_EVENTS = {
  PROJECT_CREATED: "project.created",
  PROJECT_UPDATED: "project.updated",
  PROJECT_DELETED: "project.deleted",
  PROJECT_ARCHIVED: "project.archived",
  PROJECT_RESTORED: "project.restored",

  PROJECT_STATUS_CHANGED: "project.status.changed",
  PROJECT_STARTED: "project.started",
  PROJECT_COMPLETED: "project.completed",
  PROJECT_ON_HOLD: "project.on.hold",
  PROJECT_CANCELLED: "project.cancelled",

  PROJECT_MEMBER_ADDED: "project.member.added",
  PROJECT_MEMBER_REMOVED: "project.member.removed",
  PROJECT_MEMBER_ROLE_CHANGED: "project.member.role.changed",
  PROJECT_OWNER_CHANGED: "project.owner.changed",

  PROJECT_ANALYSIS_STARTED: "project.analysis.started",
  PROJECT_ANALYSIS_COMPLETED: "project.analysis.completed",
  PROJECT_ANALYSIS_FAILED: "project.analysis.failed",
  PROJECT_SCORE_UPDATED: "project.score.updated",

  PROJECT_MILESTONE_REACHED: "project.milestone.reached",
  PROJECT_DEADLINE_APPROACHING: "project.deadline.approaching",
  PROJECT_DEADLINE_MISSED: "project.deadline.missed",
  PROJECT_MILESTONE_COMPLETED: "project.milestone.completed",

  PROJECT_INVITATION_REQUESTED: "project.invitation.requested",
  PROJECT_INVITATION_SENT: "project.invitation.sent",
  PROJECT_INVITATION_FAILED: "project.invitation.failed",
  PROJECT_TEAM_MEMBERS_IDENTIFIED: "project.team.members.identified",

  RFI_CREATED: "project.rfi.created",
  RFI_UPDATED: "project.rfi.updated",
  RFI_DELETED: "project.rfi.deleted",

  MEETING_NOTE_CREATED: "project.meeting.note.created",
  MEETING_NOTE_UPDATED: "project.meeting.note.updated",
  MEETING_NOTE_DELETED: "project.meeting.note.deleted",

  LEED_TRACKER_UPDATED: "project.leed.tracker.updated",
};

const TEAM_EVENTS = {
  TEAM_MEMBERS_REQUESTED: "team.members.requested",
  TEAM_MEMBERS_RESPONSE: "team.members.response",
};

const DOCUMENT_EVENTS = {
  DOCUMENT_UPLOADED: "document.uploaded",
  DOCUMENT_UPDATED: "document.updated",
  DOCUMENT_DELETED: "document.deleted",
  DOCUMENT_MOVED: "document.moved",
  DOCUMENT_COPIED: "document.copied",

  DOCUMENT_UPLOAD_COMPLETED: "document.upload.completed",
  DOCUMENT_VALIDATION_FAILED: "document.validation.failed",
  DOCUMENT_METADATA_UPDATED: "document.metadata.updated",

  DOCUMENT_PROCESSING_STARTED: "document.processing.started",
  DOCUMENT_PROCESSING_COMPLETED: "document.processing.completed",
  DOCUMENT_PROCESSING_FAILED: "document.processing.failed",
  DOCUMENT_AI_ANALYSIS_COMPLETED: "document.ai.analysis.completed",

  // AP Professional Comments
  AP_COMMENT_SUBMITTED: "document.ap.comment.submitted",

  DOCUMENT_SHARED: "document.shared",
  DOCUMENT_UNSHARED: "document.unshared",
  DOCUMENT_ACCESS_GRANTED: "document.access.granted",
  DOCUMENT_ACCESS_REVOKED: "document.access.revoked",

  DOCUMENT_APPROVED: "document.approved",
  DOCUMENT_REJECTED: "document.rejected",
  DOCUMENT_REVIEWED: "document.reviewed",
  DOCUMENT_ARCHIVED: "document.archived",
  DOCUMENT_RESTORED: "document.restored",

  FOLDER_CREATED: "document.folder.created",
  FOLDER_UPDATED: "document.folder.updated",
  FOLDER_DELETED: "document.folder.deleted",
  FOLDER_MOVED: "document.folder.moved",

  FOLDER_STRUCTURE_CREATION_REQUESTED:
    "document.folder.structure.creation.requested",
  FOLDER_STRUCTURE_CREATED: "document.folder.structure.created",
  FOLDER_STRUCTURE_CREATION_FAILED: "document.folder.structure.creation.failed",
  FOLDER_STRUCTURE_UPDATED: "document.folder.structure.updated",
  FOLDER_STRUCTURE_DELETED: "document.folder.structure.deleted",

  STORAGE_UPDATED: "document.storage.updated",
  STORAGE_SYNC_REQUESTED: "document.storage.sync.requested",
};

const NOTIFICATION_EVENTS = {
  EMAIL_SEND_REQUESTED: "notification.email.send.requested",
  EMAIL_SENT: "notification.email.sent",
  EMAIL_FAILED: "notification.email.failed",
  EMAIL_DELIVERED: "notification.email.delivered",
  EMAIL_OPENED: "notification.email.opened",
  EMAIL_CLICKED: "notification.email.clicked",
  EMAIL_BOUNCED: "notification.email.bounced",
  EMAIL_SPAM_REPORTED: "notification.email.spam.reported",

  PUSH_SEND_REQUESTED: "notification.push.send.requested",
  PUSH_SENT: "notification.push.sent",
  PUSH_FAILED: "notification.push.failed",
  PUSH_DELIVERED: "notification.push.delivered",
  PUSH_CLICKED: "notification.push.clicked",

  SMS_SEND_REQUESTED: "notification.sms.send.requested",
  SMS_SENT: "notification.sms.sent",
  SMS_FAILED: "notification.sms.failed",
  SMS_DELIVERED: "notification.sms.delivered",

  IN_APP_NOTIFICATION_CREATED: "notification.inapp.created",
  IN_APP_NOTIFICATION_READ: "notification.inapp.read",
  IN_APP_NOTIFICATION_DISMISSED: "notification.inapp.dismissed",
  IN_APP_NOTIFICATION_EXPIRED: "notification.inapp.expired",

  NOTIFICATION_TEMPLATE_CREATED: "notification.template.created",
  NOTIFICATION_TEMPLATE_UPDATED: "notification.template.updated",
  NOTIFICATION_TEMPLATE_DELETED: "notification.template.deleted",
};

const RBAC_EVENTS = {
  ROLE_CREATED: "rbac.role.created",
  ROLE_UPDATED: "rbac.role.updated",
  ROLE_DELETED: "rbac.role.deleted",
  ROLE_ACTIVATED: "rbac.role.activated",
  ROLE_DEACTIVATED: "rbac.role.deactivated",

  PERMISSION_CREATED: "rbac.permission.created",
  PERMISSION_UPDATED: "rbac.permission.updated",
  PERMISSION_DELETED: "rbac.permission.deleted",

  ROLE_ASSIGNED: "rbac.role.assigned",
  ROLE_UNASSIGNED: "rbac.role.unassigned",
  ROLE_ASSIGNMENT_EXPIRED: "rbac.role.assignment.expired",

  PERMISSION_GRANTED: "rbac.permission.granted",
  PERMISSION_REVOKED: "rbac.permission.revoked",
  PERMISSION_EXPIRED: "rbac.permission.expired",

  ACCESS_GRANTED: "rbac.access.granted",
  ACCESS_DENIED: "rbac.access.denied",
  ACCESS_VIOLATION: "rbac.access.violation",

  CONTEXT_CREATED: "rbac.context.created",
  CONTEXT_UPDATED: "rbac.context.updated",
  CONTEXT_DELETED: "rbac.context.deleted",
  SCOPE_CREATED: "rbac.scope.created",
  SCOPE_UPDATED: "rbac.scope.updated",
  SCOPE_DELETED: "rbac.scope.deleted",
};

const AI_EVENTS = {
  AI_ANALYSIS_REQUESTED: "ai.analysis.requested",
  AI_ANALYSIS_STARTED: "ai.analysis.started",
  AI_ANALYSIS_COMPLETED: "ai.analysis.completed",
  AI_ANALYSIS_FAILED: "ai.analysis.failed",
  AI_ANALYSIS_CANCELLED: "ai.analysis.cancelled",

  SCORE_CALCULATION_REQUESTED: "ai.score.calculation.requested",
  SCORE_CALCULATION_STARTED: "ai.score.calculation.started",
  SCORE_CALCULATION_COMPLETED: "ai.score.calculation.completed",
  SCORE_CALCULATION_FAILED: "ai.score.calculation.failed",

  AI_MODEL_UPDATED: "ai.model.updated",
  AI_MODEL_RETRAINED: "ai.model.retrained",
  AI_MODEL_DEPLOYED: "ai.model.deployed",
};

const AUDIT_EVENTS = {
  DATA_CREATED: "audit.data.created",
  DATA_UPDATED: "audit.data.updated",
  DATA_DELETED: "audit.data.deleted",
  DATA_ACCESSED: "audit.data.accessed",
  DATA_EXPORTED: "audit.data.exported",

  SECURITY_LOGIN_ATTEMPT: "audit.security.login.attempt",
  SECURITY_LOGIN_SUCCESS: "audit.security.login.success",
  SECURITY_LOGIN_FAILURE: "audit.security.login.failure",
  SECURITY_LOGOUT: "audit.security.logout",
  SECURITY_PERMISSION_DENIED: "audit.security.permission.denied",
  SECURITY_SUSPICIOUS_ACTIVITY: "audit.security.suspicious.activity",

  SYSTEM_ERROR: "audit.system.error",
  SYSTEM_WARNING: "audit.system.warning",
  SYSTEM_INFO: "audit.system.info",
  SYSTEM_PERFORMANCE: "audit.system.performance",

  ERROR_OCCURRED: "audit.error.occurred",
  WARNING_OCCURRED: "audit.warning.occurred",
  INFO_OCCURRED: "audit.info.occurred",
};

const INTEGRATION_EVENTS = {
  EXTERNAL_API_CALLED: "integration.external.api.called",
  EXTERNAL_API_SUCCESS: "integration.external.api.success",
  EXTERNAL_API_FAILED: "integration.external.api.failed",
  EXTERNAL_API_TIMEOUT: "integration.external.api.timeout",

  WEBHOOK_RECEIVED: "integration.webhook.received",
  WEBHOOK_PROCESSED: "integration.webhook.processed",
  WEBHOOK_FAILED: "integration.webhook.failed",

  DATA_SYNC_STARTED: "integration.data.sync.started",
  DATA_SYNC_COMPLETED: "integration.data.sync.completed",
  DATA_SYNC_FAILED: "integration.data.sync.failed",
};

const OCR_EVENTS = {
  // OCR Job Management
  OCR_EXTRACT_REQUEST: "ocr.extract.request",
  OCR_EXTRACT_STARTED: "ocr.extract.started",
  OCR_EXTRACT_COMPLETED: "ocr.extract.completed",
  OCR_EXTRACT_FAILED: "ocr.extract.failed",
  OCR_EXTRACT_CANCELLED: "ocr.cancel.request",

  OCR_GENERATE_DOCUMENTS_REQUEST: "ocr.generate.documents.request",
  OCR_GENERATE_DOCUMENTS_STARTED: "ocr.generate.documents.started",
  OCR_GENERATE_DOCUMENTS_PROGRESS: "ocr.generate.documents.progress",
  OCR_GENERATE_DOCUMENTS_COMPLETED: "ocr.generate.documents.completed",
  OCR_GENERATE_DOCUMENTS_FAILED: "ocr.generate.documents.failed",

  // Progress Updates
  OCR_PROGRESS_UPDATE: "ocr.progress.update",
  OCR_FILE_PROCESSING_STARTED: "ocr.file.processing.started",
  OCR_FILE_PROCESSING_COMPLETED: "ocr.file.processing.completed",
  OCR_FILE_PROCESSING_FAILED: "ocr.file.processing.failed",

  // Job Status
  OCR_JOB_QUEUED: "ocr.job.queued",
  OCR_JOB_STARTED: "ocr.job.started",
  OCR_JOB_COMPLETED: "ocr.job.completed",
  OCR_JOB_FAILED: "ocr.job.failed",
  OCR_JOB_CANCELLED: "ocr.job.cancelled",
  OCR_JOB_TIMEOUT: "ocr.job.timeout",

  // Cancel Requests
  OCR_CANCEL_REQUEST: "ocr.cancel.request",
  OCR_CANCEL_ACKNOWLEDGED: "ocr.cancel.acknowledged",

  // Health and Monitoring
  OCR_SERVICE_HEALTH_CHECK: "ocr.service.health.check",
  OCR_SERVICE_STATUS_UPDATE: "ocr.service.status.update",
  OCR_QUEUE_STATUS_UPDATE: "ocr.queue.status.update",

  // Error Handling
  OCR_SERVICE_ERROR: "ocr.service.error",
  OCR_CONNECTION_ERROR: "ocr.connection.error",
  OCR_RETRY_ATTEMPTED: "ocr.retry.attempted",
  OCR_MAX_RETRIES_EXCEEDED: "ocr.max.retries.exceeded",
};

const EVENT_PRIORITIES = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
  CRITICAL: "critical",
};

const EVENT_CATEGORIES = {
  USER: "user",
  COMPANY: "company",
  PROJECT: "project",
  DOCUMENT: "document",
  NOTIFICATION: "notification",
  RBAC: "rbac",
  AI: "ai",
  AUDIT: "audit",
  INTEGRATION: "integration",
  OCR: "ocr",
};

module.exports = {
  USER_EVENTS,
  COMPANY_EVENTS,
  PROJECT_EVENTS,
  DOCUMENT_EVENTS,
  NOTIFICATION_EVENTS,
  RBAC_EVENTS,
  AI_EVENTS,
  AUDIT_EVENTS,
  INTEGRATION_EVENTS,
  OCR_EVENTS,
  EVENT_PRIORITIES,
  EVENT_CATEGORIES,
  TEAM_EVENTS,

  ALL_EVENTS: {
    ...USER_EVENTS,
    ...COMPANY_EVENTS,
    ...PROJECT_EVENTS,
    ...DOCUMENT_EVENTS,
    ...NOTIFICATION_EVENTS,
    ...RBAC_EVENTS,
    ...AI_EVENTS,
    ...AUDIT_EVENTS,
    ...INTEGRATION_EVENTS,
    ...OCR_EVENTS,
    ...TEAM_EVENTS,
  },
};
