const jwt = require("jsonwebtoken");
const { AuthenticationError } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("jwt-service");

class JWTService {
  constructor() {
    this.secret = process.env.JWT_SECRET;
    this.expiresIn = process.env.JWT_EXPIRES_IN;
    this.refreshExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN;

    if (!this.secret) {
      logger.warn("JWT_SECRET not properly configured, using default");
    }

    try {
      this.parseExpiry(this.expiresIn);
      this.parseExpiry(this.refreshExpiresIn);
    } catch (error) {
      logger.error("Invalid JWT expiry configuration:", error);

      this.expiresIn = "7d";
      this.refreshExpiresIn = "30d";
    }
  }

  generateTokens(user) {
    try {
      if (!user || !user.userId) {
        throw new AuthenticationError("Invalid user data for token generation");
      }

      const payload = {
        userId: user.userId,
        email: user.email,
        fullName: user.fullName,
        roles: user.roles || [],
        accountType: user.accountType,
        organizationId: user.organizationId,
        organizationName: user.organizationName,
        permissions: user.permissions || [],
        isCompanyAdmin: user.isCompanyAdmin || false,
        profileCompletionStatus: user.profileCompletionStatus,
        type: "access",
        iat: Math.floor(Date.now() / 1000),
      };

      const expiresIn = this.parseExpiry(this.expiresIn);

      const accessToken = jwt.sign(payload, this.secret, {
        expiresIn: this.expiresIn,
      });

      const refreshToken = jwt.sign(
        {
          userId: user.userId,
          organizationId: user.organizationId,
          email: user.email,
          type: "refresh",
          iat: Math.floor(Date.now() / 1000),
        },
        this.secret,
        {
          expiresIn: this.refreshExpiresIn,
        }
      );

      return {
        accessToken,
        refreshToken,
        expiresIn,
        tokenType: "Bearer",
      };
    } catch (error) {
      logger.error("Token generation failed:", error);
      throw new AuthenticationError("Failed to generate tokens");
    }
  }

  verifyToken(token) {
    try {
      if (!token) {
        throw new AuthenticationError("No token provided");
      }

      const decoded = jwt.verify(token, this.secret);

      if (decoded.type !== "access") {
        throw new AuthenticationError("Invalid token type");
      }

      return decoded;
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new AuthenticationError("Token expired");
      } else if (error.name === "JsonWebTokenError") {
        throw new AuthenticationError("Invalid token");
      } else if (error.name === "NotBeforeError") {
        throw new AuthenticationError("Token not active");
      }

      logger.error("Token verification failed:", error);
      throw new AuthenticationError("Token verification failed");
    }
  }

  verifyRefreshToken(token) {
    try {
      if (!token) {
        throw new AuthenticationError("No refresh token provided");
      }

      const decoded = jwt.verify(token, this.secret);

      if (decoded.type !== "refresh") {
        throw new AuthenticationError("Invalid refresh token type");
      }

      return decoded;
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new AuthenticationError("Refresh token expired");
      } else if (error.name === "JsonWebTokenError") {
        throw new AuthenticationError("Invalid refresh token");
      }

      logger.error("Refresh token verification failed:", error);
      throw new AuthenticationError("Refresh token verification failed");
    }
  }

  generateServiceToken(serviceName, expiresIn = "1h") {
    try {
      const payload = {
        service: serviceName,
        type: "service",
        iat: Math.floor(Date.now() / 1000),
      };

      return jwt.sign(payload, this.secret, { expiresIn });
    } catch (error) {
      logger.error("Service token generation failed:", error);
      throw new AuthenticationError("Failed to generate service token");
    }
  }

  verifyServiceToken(token) {
    try {
      const decoded = jwt.verify(token, this.secret);

      if (decoded.type !== "service") {
        throw new AuthenticationError("Invalid service token type");
      }

      return decoded;
    } catch (error) {
      logger.error("Service token verification failed:", error);
      throw new AuthenticationError("Service token verification failed");
    }
  }

  generatePasswordResetToken(user) {
    try {
      const payload = {
        userId: user.userId,
        email: user.email,
        type: "password_reset",
        iat: Math.floor(Date.now() / 1000),
      };

      return jwt.sign(payload, this.secret, { expiresIn: "1h" });
    } catch (error) {
      logger.error("Password reset token generation failed:", error);
      throw new AuthenticationError("Failed to generate password reset token");
    }
  }

  verifyPasswordResetToken(token) {
    try {
      const decoded = jwt.verify(token, this.secret);

      if (decoded.type !== "password_reset") {
        throw new AuthenticationError("Invalid password reset token type");
      }

      return decoded;
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new AuthenticationError("Password reset token expired");
      } else if (error.name === "JsonWebTokenError") {
        throw new AuthenticationError("Invalid password reset token");
      }

      logger.error("Password reset token verification failed:", error);
      throw new AuthenticationError("Password reset token verification failed");
    }
  }

  generateEmailVerificationToken(user) {
    try {
      const payload = {
        userId: user.userId,
        email: user.email,
        type: "email_verification",
        iat: Math.floor(Date.now() / 1000),
      };

      return jwt.sign(payload, this.secret, { expiresIn: "24h" });
    } catch (error) {
      logger.error("Email verification token generation failed:", error);
      throw new AuthenticationError(
        "Failed to generate email verification token"
      );
    }
  }

  verifyEmailVerificationToken(token) {
    try {
      const decoded = jwt.verify(token, this.secret);

      if (decoded.type !== "email_verification") {
        throw new AuthenticationError("Invalid email verification token type");
      }

      return decoded;
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new AuthenticationError("Email verification token expired");
      } else if (error.name === "JsonWebTokenError") {
        throw new AuthenticationError("Invalid email verification token");
      }

      logger.error("Email verification token verification failed:", error);
      throw new AuthenticationError(
        "Email verification token verification failed"
      );
    }
  }

  decodeToken(token, options = {}) {
    try {
      return jwt.decode(token, { complete: true, ...options });
    } catch (error) {
      logger.error("Token decode failed:", error);
      return null;
    }
  }

  isTokenExpired(token) {
    try {
      const decoded = jwt.decode(token);
      if (!decoded || !decoded.exp) return true;

      const currentTime = Math.floor(Date.now() / 1000);
      return decoded.exp < currentTime;
    } catch (error) {
      return true;
    }
  }

  getTokenPayload(token) {
    try {
      const decoded = this.verifyToken(token);
      return decoded;
    } catch (error) {
      return null;
    }
  }

  parseExpiry(expiryString) {
    if (!expiryString || typeof expiryString !== "string") {
      logger.error("Invalid expiry string:", expiryString);
      throw new Error(`Invalid expiry format: ${expiryString}`);
    }

    const units = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400,
      w: 604800,
      y: 31536000,
    };

    const match = expiryString.toLowerCase().match(/^(\d+)([smhdwy]?)$/);
    if (!match) {
      logger.error("Expiry string format error:", expiryString);
      throw new Error(`Invalid expiry format: ${expiryString}`);
    }

    const [, value, unit] = match;
    const numericValue = parseInt(value, 10);

    if (isNaN(numericValue) || numericValue <= 0) {
      throw new Error(`Invalid expiry value: ${value}`);
    }

    return numericValue * (units[unit] || units.s);
  }

  extractUserFromToken(token) {
    try {
      const decoded = this.verifyToken(token);
      return {
        userId: decoded.userId,
        email: decoded.email,
        fullName: decoded.fullName,
        roles: decoded.roles || [],
        accountType: decoded.accountType,
        organizationId: decoded.organizationId,
        organizationName: decoded.organizationName,
        permissions: decoded.permissions || [],
        isCompanyAdmin: decoded.isCompanyAdmin || false,
        profileCompletionStatus: decoded.profileCompletionStatus,
      };
    } catch (error) {
      logger.error("Failed to extract user from token:", error);
      throw error;
    }
  }

  validateTokenClaims(token, requiredClaims = []) {
    try {
      const decoded = this.verifyToken(token);

      for (const claim of requiredClaims) {
        if (!(claim in decoded)) {
          throw new AuthenticationError(`Missing required claim: ${claim}`);
        }
      }

      return decoded;
    } catch (error) {
      logger.error("Token claims validation failed:", error);
      throw error;
    }
  }
}

module.exports = JWTService;
