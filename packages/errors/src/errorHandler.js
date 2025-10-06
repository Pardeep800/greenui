const { AppError } = require("./customErrors");

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  console.error("Error Details:", {
    message: err.message,
    stack: err.stack,
    name: err.name,
    code: err.code,
    statusCode: err.statusCode,
    url: req.url,
    method: req.method,
  });

  if (
    err.message &&
    err.message.includes("Cannot read properties of null (reading 'split')")
  ) {
    const message = "Invalid request format - missing required headers";
    error = new AppError(message, 400, "INVALID_REQUEST_FORMAT");
  }

  if (err.name === "CastError") {
    const message = "Resource not found";
    error = new AppError(message, 404, "INVALID_ID");
  }

  if (err.code === 11000) {
    const message = "Duplicate field value entered";
    error = new AppError(message, 400, "DUPLICATE_FIELD");
  }

  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((val) => val.message);
    error = new AppError(message.join(", "), 400, "VALIDATION_ERROR");
  }

  if (err.name === "JsonWebTokenError") {
    const message = "Invalid token";
    error = new AppError(message, 401, "INVALID_TOKEN");
  }

  if (err.name === "TokenExpiredError") {
    const message = "Token expired";
    error = new AppError(message, 401, "TOKEN_EXPIRED");
  }

  const statusCode = Number(error.statusCode) || 500;

  const validStatusCode =
    statusCode >= 100 && statusCode <= 599 ? statusCode : 500;

  res.status(validStatusCode).json({
    success: false,
    error: {
      message: error.message || "Server Error",
      code: error.code || "SERVER_ERROR",
      ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
    },
  });
};

module.exports = errorHandler;
