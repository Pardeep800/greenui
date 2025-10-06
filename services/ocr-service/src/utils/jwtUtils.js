const jwt = require("jsonwebtoken");
const Logger = require("@leed-ai/logger");

const logger = new Logger("jwt-utils");

/**
 * Extract user information from JWT token
 * @param {string} token - JWT token (with or without 'Bearer ' prefix)
 * @returns {object} - Decoded token payload
 */
function extractUserFromToken(token) {
  try {
    // Remove 'Bearer ' prefix if present
    const cleanToken = token.replace(/^Bearer\s+/i, "");

    // Decode without verification for now (verification should be done by auth middleware)
    const decoded = jwt.decode(cleanToken);

    if (!decoded) {
      throw new Error("Invalid token");
    }

    return {
      userId: decoded.userId,
      organizationId: decoded.organizationId,
      organizationName: decoded.organizationName,
      email: decoded.email,
      fullName: decoded.fullName,
      roles: decoded.roles,
      accountType: decoded.accountType,
      permissions: decoded.permissions || [],
      isCompanyAdmin: decoded.isCompanyAdmin || false,
    };
  } catch (error) {
    logger.error("Error extracting user from token:", error);
    throw new Error("Failed to extract user information from token");
  }
}

/**
 * Get organization ID from JWT token
 * @param {string} token - JWT token
 * @returns {string} - Organization ID
 */
function getOrganizationIdFromToken(token) {
  const userInfo = extractUserFromToken(token);
  return userInfo.organizationId;
}

/**
 * Get user ID from JWT token
 * @param {string} token - JWT token
 * @returns {string} - User ID
 */
function getUserIdFromToken(token) {
  const userInfo = extractUserFromToken(token);
  return userInfo.userId;
}

module.exports = {
  extractUserFromToken,
  getOrganizationIdFromToken,
  getUserIdFromToken,
};
