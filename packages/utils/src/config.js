const rateLimits = {
  default: {
    maxRequests: parseInt(process.env.RATE_LIMIT_DEFAULT_MAX) || 1000,
    windowMs: parseInt(process.env.RATE_LIMIT_DEFAULT_WINDOW) || 15 * 60 * 1000, // 15 minutes
  },
  user: {
    maxRequests: parseInt(process.env.RATE_LIMIT_USER_MAX) || 1000,
    windowMs: parseInt(process.env.RATE_LIMIT_USER_WINDOW) || 60 * 60 * 1000, // 1 hour
  },
  admin: {
    maxRequests: parseInt(process.env.RATE_LIMIT_ADMIN_MAX) || 2000,
    windowMs: parseInt(process.env.RATE_LIMIT_ADMIN_WINDOW) || 60 * 60 * 1000, // 1 hour
  },
  upload: {
    maxRequests: parseInt(process.env.RATE_LIMIT_UPLOAD_MAX) || 100,
    windowMs:
      parseInt(process.env.RATE_LIMIT_UPLOAD_WINDOW) || 24 * 60 * 60 * 1000, // 24 hours
  },
  download: {
    maxRequests: parseInt(process.env.RATE_LIMIT_DOWNLOAD_MAX) || 300,
    windowMs:
      parseInt(process.env.RATE_LIMIT_DOWNLOAD_WINDOW) || 60 * 60 * 1000, // 1 hour
  },
  basic: {
    maxRequests: parseInt(process.env.RATE_LIMIT_TEST_MAX) || 1000,
    windowMs: parseInt(process.env.RATE_LIMIT_TEST_WINDOW) || 3 * 60 * 1000, // 5 minutes
  },
  resendOtp: {
    maxRequests: parseInt(process.env.RATE_LIMIT_RESEND_OTP_MAX) || 3,
    windowMs:
      parseInt(process.env.RATE_LIMIT_RESEND_OTP_WINDOW) || 60 * 60 * 1000, // 1 hour
  },
  realtime: {
    maxRequests: parseInt(process.env.RATE_LIMIT_REALTIME_MAX) || 50,
    windowMs: parseInt(process.env.RATE_LIMIT_REALTIME_WINDOW) || 60 * 1000, // 1 minute
  },
  superAdmin: {
    maxRequests: parseInt(process.env.RATE_LIMIT_SUPER_ADMIN_MAX) || 200,
    windowMs:
      parseInt(process.env.RATE_LIMIT_SUPER_ADMIN_WINDOW) || 60 * 60 * 1000, // 1 hour
  },
};

// Timeout configurations
const timeouts = {
  request: parseInt(process.env.REQUEST_TIMEOUT) || 30000,
  apiGateway: parseInt(process.env.API_GATEWAY_TIMEOUT) || 30000,
  apiGatewayProxy: parseInt(process.env.API_GATEWAY_PROXY_TIMEOUT) || 30000,
  eventShort: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000,
  eventLong: parseInt(process.env.EVENT_TIMEOUT_LONG) || 60000,
  retryDelay: parseInt(process.env.RETRY_DELAY) || 5000,
};

// Pagination configurations
const pagination = {
  defaultPageSize: parseInt(process.env.DEFAULT_PAGE_SIZE) || 10,
  maxPageSizeProjects: parseInt(process.env.MAX_PAGE_SIZE_PROJECTS) || 100,
  maxPageSizeGeneral: parseInt(process.env.MAX_PAGE_SIZE_GENERAL) || 50,
  searchDefaultLimit: parseInt(process.env.SEARCH_DEFAULT_LIMIT) || 10,
};

// Validation configurations
const validation = {
  maxStringShort: parseInt(process.env.MAX_STRING_LENGTH_SHORT) || 50,
  maxStringMedium: parseInt(process.env.MAX_STRING_LENGTH_MEDIUM) || 100,
  maxStringLong: parseInt(process.env.MAX_STRING_LENGTH_LONG) || 500,
  maxStringDescription:
    parseInt(process.env.MAX_STRING_LENGTH_DESCRIPTION) || 1000,
  maxTags: parseInt(process.env.MAX_TAGS) || 10,
  maxSkills: parseInt(process.env.MAX_SKILLS) || 20,
  maxTeamMembers: parseInt(process.env.MAX_TEAM_MEMBERS) || 1000,
  maxProjectScore: parseInt(process.env.MAX_PROJECT_SCORE) || 100,
  defaultRadiusKm: parseInt(process.env.DEFAULT_RADIUS_KM) || 50,
};

// Express configurations
const express = {
  jsonLimit: process.env.EXPRESS_JSON_LIMIT || "10mb",
  urlencodedLimit: process.env.EXPRESS_URLENCODED_LIMIT || "10mb",
};

// Buffer configurations
const buffer = {
  auditBufferSize: parseInt(process.env.AUDIT_BUFFER_SIZE) || 100,
  auditFlushInterval: parseInt(process.env.AUDIT_FLUSH_INTERVAL) || 5000,
};

// General configurations
const general = {
  maxRetries: parseInt(process.env.MAX_RETRIES) || 5,
  cleanupIntervalHours: parseInt(process.env.CLEANUP_INTERVAL_HOURS) || 24,
  sessionExpiryHours: parseInt(process.env.SESSION_EXPIRY_HOURS) || 1,
  userSessionDefaultExpiry:
    parseInt(process.env.USER_SESSION_DEFAULT_EXPIRY) || 3600000,
};

// Redis configurations
const redis = {
  retryDelay: parseInt(process.env.REDIS_RETRY_DELAY) || 100,
  maxRetries: parseInt(process.env.REDIS_MAX_RETRIES) || 3,
};

module.exports = {
  rateLimits,
  timeouts,
  pagination,
  validation,
  express,
  buffer,
  general,
  redis,
};
