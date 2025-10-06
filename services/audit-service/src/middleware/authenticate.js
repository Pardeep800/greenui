const jwt = require("jsonwebtoken");
const Logger = require("@leed-ai/logger");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");

const logger = new Logger("authenticate-middleware");

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    console.log("Authorization header:", authHeader);

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next(
        new CustomError(
          "Access token is required",
          401,
          ErrorCodes.UNAUTHORIZED_ERROR
        )
      );
    }

    const token = authHeader.substring(7);

    if (!token) {
      return next(
        new CustomError(
          "Access token is required",
          401,
          ErrorCodes.UNAUTHORIZED_ERROR
        )
      );
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = {
        userId: decoded.userId,
        email: decoded.email,
        role: decoded.role || decoded.roles,
        organizationId: decoded.organizationId,
        permissions: decoded.permissions || [],
        fullName: decoded.fullName,
      };

      logger.debug("User authenticated successfully", {
        userId: req.user.userId,
        role: req.user.role,
        organizationId: req.user.organizationId,
      });

      next();
    } catch (jwtError) {
      logger.warn("Invalid JWT token", {
        error: jwtError.message,
        token: token.substring(0, 20) + "...",
      });

      let errorMessage = "Invalid access token";

      if (jwtError.name === "TokenExpiredError") {
        errorMessage = "Access token has expired";
      } else if (jwtError.name === "JsonWebTokenError") {
        errorMessage = "Invalid access token format";
      }

      return next(
        new CustomError(errorMessage, 401, ErrorCodes.UNAUTHORIZED_ERROR)
      );
    }
  } catch (error) {
    logger.error("Authentication error:", error);
    return next(
      new CustomError(
        "Authentication failed",
        500,
        ErrorCodes.INTERNAL_SERVER_ERROR
      )
    );
  }
};

module.exports = authenticate;
