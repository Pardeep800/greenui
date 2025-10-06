const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { v4: uuidv4 } = require("uuid");
const Logger = require("@leed-ai/logger");

const logger = new Logger("auth-utils");

class AuthUtils {
  static async hashPassword(password, rounds = 12) {
    try {
      return await bcrypt.hash(password, rounds);
    } catch (error) {
      logger.error("Password hashing failed:", error);
      throw new Error("Password hashing failed");
    }
  }

  static async comparePassword(password, hash) {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      logger.error("Password comparison failed:", error);
      throw new Error("Password comparison failed");
    }
  }

  static generateSecureToken(length = 32) {
    return crypto.randomBytes(length).toString("hex");
  }

  static generateUUID() {
    return uuidv4();
  }

  static validatePasswordStrength(password) {
    const result = {
      isValid: false,
      score: 0,
      feedback: [],
      requirements: {
        minLength: false,
        hasUppercase: false,
        hasLowercase: false,
        hasNumbers: false,
        hasSpecialChars: false,
      },
    };

    if (!password) {
      result.feedback.push("Password is required");
      return result;
    }

    if (password.length >= 8) {
      result.requirements.minLength = true;
      result.score += 20;
    } else {
      result.feedback.push("Password must be at least 8 characters long");
    }

    if (/[A-Z]/.test(password)) {
      result.requirements.hasUppercase = true;
      result.score += 20;
    } else {
      result.feedback.push(
        "Password must contain at least one uppercase letter"
      );
    }

    if (/[a-z]/.test(password)) {
      result.requirements.hasLowercase = true;
      result.score += 20;
    } else {
      result.feedback.push(
        "Password must contain at least one lowercase letter"
      );
    }

    if (/\d/.test(password)) {
      result.requirements.hasNumbers = true;
      result.score += 20;
    } else {
      result.feedback.push("Password must contain at least one number");
    }

    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      result.requirements.hasSpecialChars = true;
      result.score += 20;
    } else {
      result.feedback.push(
        "Password must contain at least one special character"
      );
    }

    if (password.length >= 12) {
      result.score += 10;
    }

    if (password.length >= 16) {
      result.score += 10;
    }

    const commonPatterns = [
      /123456/,
      /password/i,
      /qwerty/i,
      /admin/i,
      /letmein/i,
    ];

    if (commonPatterns.some((pattern) => pattern.test(password))) {
      result.score -= 30;
      result.feedback.push("Password contains common patterns");
    }

    result.isValid =
      result.score >= 80 &&
      Object.values(result.requirements).every((req) => req);

    return result;
  }

  static sanitizeEmail(email) {
    if (!email) return "";
    return email.toLowerCase().trim();
  }

  static isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  static generateDeviceFingerprint(req) {
    const userAgent = req.get("User-Agent") || "";
    const acceptLanguage = req.get("Accept-Language") || "";
    const acceptEncoding = req.get("Accept-Encoding") || "";
    const ip = req.ip || req.connection.remoteAddress || "";

    const fingerprint = crypto
      .createHash("sha256")
      .update(`${userAgent}${acceptLanguage}${acceptEncoding}${ip}`)
      .digest("hex");

    return fingerprint;
  }

  static getClientIP(req) {
    return (
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.headers["x-real-ip"] ||
      req.connection.remoteAddress ||
      req.socket.remoteAddress ||
      req.ip ||
      "unknown"
    );
  }

  static parseUserAgent(userAgent) {
    if (!userAgent) {
      return {
        browser: "Unknown",
        os: "Unknown",
        device: "Unknown",
        isMobile: false,
      };
    }

    const result = {
      browser: "Unknown",
      os: "Unknown",
      device: "Desktop",
      isMobile: false,
    };

    if (userAgent.includes("Chrome")) {
      result.browser = "Chrome";
    } else if (userAgent.includes("Firefox")) {
      result.browser = "Firefox";
    } else if (userAgent.includes("Safari") && !userAgent.includes("Chrome")) {
      result.browser = "Safari";
    } else if (userAgent.includes("Edge")) {
      result.browser = "Edge";
    }

    if (userAgent.includes("Windows")) {
      result.os = "Windows";
    } else if (userAgent.includes("Mac OS")) {
      result.os = "macOS";
    } else if (userAgent.includes("Linux")) {
      result.os = "Linux";
    } else if (userAgent.includes("Android")) {
      result.os = "Android";
      result.device = "Mobile";
      result.isMobile = true;
    } else if (
      userAgent.includes("iOS") ||
      userAgent.includes("iPhone") ||
      userAgent.includes("iPad")
    ) {
      result.os = "iOS";
      result.device = userAgent.includes("iPad") ? "Tablet" : "Mobile";
      result.isMobile = true;
    }

    return result;
  }

  static generateInvitationToken(invitationData) {
    const payload = {
      ...invitationData,
      timestamp: Date.now(),
      nonce: this.generateSecureToken(16),
    };

    return Buffer.from(JSON.stringify(payload)).toString("base64url");
  }

  static parseInvitationToken(token) {
    try {
      const payload = JSON.parse(Buffer.from(token, "base64url").toString());
      return payload;
    } catch (error) {
      logger.error("Failed to parse invitation token:", error);
      throw new Error("Invalid invitation token");
    }
  }

  static isInvitationExpired(invitationData, expirationHours = 168) {
    if (!invitationData.timestamp) return true;

    const expirationTime =
      invitationData.timestamp + expirationHours * 60 * 60 * 1000;
    return Date.now() > expirationTime;
  }

  static generateSessionId() {
    return this.generateUUID();
  }

  static formatUserForResponse(user) {
    const {
      password,
      passwordResetToken,
      emailVerificationToken,
      __v,
      ...safeUser
    } = user.toObject ? user.toObject() : user;

    return safeUser;
  }

  static isValidAccountType(accountType) {
    const validTypes = ["freemium", "developer", "consultant", "enterprise"];
    return validTypes.includes(accountType);
  }

  static getDefaultPermissions(accountType) {
    const permissionMap = {
      freemium: ["manage_company_profile", "manage_project"],
      developer: [
        "manage_project",
        "upload_documents",
        "view_reports",
        "api_access",
      ],
      consultant: ["manage_project", "upload_documents", "view_reports"],
      enterprise: [
        "manage_company_profile",
        "manage_company_roles",
        "manage_teams",
        "invite_users",
        "manage_company_users",
        "manage_project",
      ],
    };

    return permissionMap[accountType] || ["manage_project"];
  }

  static maskSensitiveData(data) {
    const sensitiveFields = [
      "password",
      "token",
      "accessToken",
      "refreshToken",
      "secret",
      "key",
    ];

    const masked = { ...data };

    for (const field of sensitiveFields) {
      if (masked[field]) {
        masked[field] = "***MASKED***";
      }
    }

    return masked;
  }
}

module.exports = AuthUtils;
