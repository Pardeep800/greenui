const jwt = require("jsonwebtoken");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("authenticate-middleware");

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new CustomError(
        "Authentication token is required",
        401,
        ErrorCodes.UNAUTHORIZED_ERROR
      );
    }

    const token = authHeader.substring(7);

    if (!token) {
      throw new CustomError(
        "Authentication token is required",
        401,
        ErrorCodes.UNAUTHORIZED_ERROR
      );
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new CustomError(
          "Authentication token has expired",
          401,
          ErrorCodes.UNAUTHORIZED_ERROR
        );
      } else if (error.name === "JsonWebTokenError") {
        throw new CustomError(
          "Invalid authentication token",
          401,
          ErrorCodes.UNAUTHORIZED_ERROR
        );
      } else {
        throw new CustomError(
          "Authentication failed",
          401,
          ErrorCodes.UNAUTHORIZED_ERROR
        );
      }
    }

    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      fullName: decoded.fullName,
      roles: decoded.roles,
      accountType: decoded.accountType,
      organizationId: decoded.organizationId,
      organizationName: decoded.organizationName,
      permissions: decoded.permissions || [],
      isCompanyAdmin: decoded.isCompanyAdmin || false,
      profileCompletionStatus: decoded.profileCompletionStatus,
    };

    next();
  } catch (error) {
    logger.error("Authentication error:", error);

    if (error instanceof CustomError) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          message: error.message,
          code: error.code,
        },
      });
    }

    return res.status(401).json({
      success: false,
      error: {
        message: "Authentication failed",
        code: ErrorCodes.UNAUTHORIZED_ERROR,
      },
    });
  }
};

module.exports = authenticate;
