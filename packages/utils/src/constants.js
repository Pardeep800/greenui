// HTTP Status Codes
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

// User Roles
const USER_ROLES = {
  ADMIN: "admin",
  MANAGER: "manager",
  USER: "user",
};

// Organization Sizes
const COMPANY_SIZES = {
  MICRO: "1-10",
  SMALL: "11-50",
  MEDIUM: "51-200",
  LARGE: "201-500",
  ENTERPRISE: "501-1000",
  CORPORATION: "1000+",
};

// Subscription Plans
const SUBSCRIPTION_PLANS = {
  FREE: "free",
  BASIC: "basic",
  PREMIUM: "premium",
  ENTERPRISE: "enterprise",
};

// Notification Types
const NOTIFICATION_TYPES = {
  EMAIL: "email",
  SMS: "sms",
  PUSH: "push",
  IN_APP: "in_app",
};

// Notification Priorities
const NOTIFICATION_PRIORITIES = {
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
  URGENT: "urgent",
};

// Project Statuses
const PROJECT_STATUSES = {
  DRAFT: "draft",
  ACTIVE: "active",
  ON_HOLD: "on_hold",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

// Document Types
const DOCUMENT_TYPES = {
  PDF: "pdf",
  WORD: "doc",
  EXCEL: "xlsx",
  IMAGE: "image",
  CAD: "cad",
  OTHER: "other",
};

// API Response Messages
const MESSAGES = {
  SUCCESS: "Operation completed successfully",
  CREATED: "Resource created successfully",
  UPDATED: "Resource updated successfully",
  DELETED: "Resource deleted successfully",
  NOT_FOUND: "Resource not found",
  UNAUTHORIZED: "Authentication required",
  FORBIDDEN: "Access forbidden",
  VALIDATION_ERROR: "Validation failed",
  INTERNAL_ERROR: "Internal server error",
};

// Regular Expressions
const REGEX = {
  EMAIL: /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
  PHONE: /^[\+]?[1-9][\d]{0,15}$/,
  PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{8,}$/,
  URL: /^https?:\/\/(?:[-\w.])+(?:\:[0-9]+)?(?:\/(?:[\w\/_.])*(?:\?(?:[\w&=%.])*)?(?:\#(?:[\w.])*)?)?$/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
};

// Date Formats
const DATE_FORMATS = {
  ISO: "YYYY-MM-DDTHH:mm:ss.SSSZ",
  DATE_ONLY: "YYYY-MM-DD",
  TIME_ONLY: "HH:mm:ss",
  HUMAN_READABLE: "MMMM Do YYYY, h:mm:ss a",
  SHORT_DATE: "MM/DD/YYYY",
  LONG_DATE: "dddd, MMMM Do YYYY",
};

module.exports = {
  HTTP_STATUS,
  USER_ROLES,
  COMPANY_SIZES,
  SUBSCRIPTION_PLANS,
  NOTIFICATION_TYPES,
  NOTIFICATION_PRIORITIES,
  PROJECT_STATUSES,
  DOCUMENT_TYPES,
  MESSAGES,
  REGEX,
  DATE_FORMATS,
};
