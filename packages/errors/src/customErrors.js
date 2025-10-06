class AppError extends Error {
  constructor(message, statusCode, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    this.timestamp = new Date().toISOString();

    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, "VALIDATION_ERROR");
    this.details = details;
  }
}

class AuthenticationError extends AppError {
  constructor(message = "Authentication failed") {
    super(message, 401, "AUTHENTICATION_ERROR");
  }
}

class AuthorizationError extends AppError {
  constructor(message = "Access forbidden") {
    super(message, 403, "AUTHORIZATION_ERROR");
  }
}

class NotFoundError extends AppError {
  constructor(resource = "Resource") {
    super(`${resource} not found`, 404, "NOT_FOUND_ERROR");
  }
}

class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, "CONFLICT_ERROR");
  }
}

class RateLimitError extends AppError {
  constructor(message = "Too many requests") {
    super(message, 429, "RATE_LIMIT_ERROR");
  }
}

class InternalServerError extends AppError {
  constructor(message = "Internal server error") {
    super(message, 500, "INTERNAL_SERVER_ERROR");
  }
}

class ServiceUnavailableError extends AppError {
  constructor(message = "Service temporarily unavailable") {
    super(message, 503, "SERVICE_UNAVAILABLE_ERROR");
  }
}

class CustomError extends AppError {
  constructor(message, statusCode, code = null) {
    super(message, statusCode, code);
    this.isOperational = false; // Custom errors are not operational by default
  }
}

class ExternalServiceError extends AppError {
  constructor(serviceName, message = "External service error") {
    super(`${serviceName}: ${message}`, 502, "EXTERNAL_SERVICE_ERROR");
    this.serviceName = serviceName;
  }
}

class StorageError extends AppError {
  constructor(message = "Storage operation failed") {
    super(message, 500, "STORAGE_ERROR");
  }
}

class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized access") {
    super(message, 401, "UNAUTHORIZED_ERROR");
  }
}

class ErrorCodes {
  static VALIDATION_ERROR = "VALIDATION_ERROR";
  static AUTHENTICATION_ERROR = "AUTHENTICATION_ERROR";
  static AUTHORIZATION_ERROR = "AUTHORIZATION_ERROR";
  static NOT_FOUND_ERROR = "NOT_FOUND_ERROR";
  static CONFLICT_ERROR = "CONFLICT_ERROR";
  static RATE_LIMIT_ERROR = "RATE_LIMIT_ERROR";
  static INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR";
  static SERVICE_UNAVAILABLE_ERROR = "SERVICE_UNAVAILABLE_ERROR";
  static EXTERNAL_SERVICE_ERROR = "EXTERNAL_SERVICE_ERROR";
  static STORAGE_ERROR = "STORAGE_ERROR";
  static UNAUTHORIZED_ERROR = "UNAUTHORIZED_ERROR";
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  InternalServerError,
  ServiceUnavailableError,
  CustomError,
  ExternalServiceError,
  StorageError,
  UnauthorizedError,
  ErrorCodes,
};
