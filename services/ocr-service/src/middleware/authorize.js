const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("authorize-middleware");

const authorize = (resource, action) => {
  return (req, res, next) => {
    try {
      const user = req.user;

      if (!user) {
        throw new CustomError(
          "User not authenticated",
          ErrorCodes.UNAUTHORIZED,
          401
        );
      }

      const hasPermission = checkUserPermissions(user, resource, action);

      if (!hasPermission) {
        logger.warn(`Authorization denied for user ${user.userId}`, {
          userId: user.userId,
          resource,
          action,
          userPermissions: user.permissions,
          userRoles: user.roles,
        });

        throw new CustomError(
          `Insufficient permissions to ${action} ${resource}`,
          ErrorCodes.FORBIDDEN,
          403,
          {
            resource,
            action,
            required: `${resource}:${action}`,
          }
        );
      }

      logger.info(`Authorization granted for user ${user.userId}`, {
        userId: user.userId,
        resource,
        action,
      });

      next();
    } catch (error) {
      logger.error("Authorization error:", error);

      if (error instanceof CustomError) {
        return res.status(error.statusCode).json({
          success: false,
          error: {
            message: error.message,
            code: error.code,
            details: error.details,
          },
        });
      }

      return res.status(500).json({
        success: false,
        error: {
          message: "Authorization check failed",
          code: ErrorCodes.INTERNAL_SERVER_ERROR,
        },
      });
    }
  };
};

function checkUserPermissions(user, resource, action) {
  if (!user.permissions || !Array.isArray(user.permissions)) {
    logger.warn("User has no permissions array", { userId: user.userId });
    return false;
  }

  const requiredPermission = `${resource}:${action}`;
  const genericPermission = `${resource}:*`;
  const adminPermission = "*:*";

  const hasSpecificPermission = user.permissions.includes(requiredPermission);
  const hasGenericPermission = user.permissions.includes(genericPermission);
  const hasAdminPermission = user.permissions.includes(adminPermission);

  if (hasSpecificPermission || hasGenericPermission || hasAdminPermission) {
    return true;
  }

  if (user.isCompanyAdmin) {
    logger.info("Access granted via company admin privileges", {
      userId: user.userId,
      resource,
      action,
    });
    return true;
  }

  if (user.roles === "super_admin") {
    logger.info("Access granted via super admin role", {
      userId: user.userId,
      resource,
      action,
    });
    return true;
  }

  const roleBasedPermissions = getRoleBasedPermissions(user.roles);
  if (
    roleBasedPermissions.includes(requiredPermission) ||
    roleBasedPermissions.includes(genericPermission)
  ) {
    return true;
  }

  return false;
}

function getRoleBasedPermissions(roles) {
  const rolePermissions = {
    super_admin: ["*:*"],
    admin: ["projects:*", "users:read", "organizations:read"],
    project_manager: ["projects:read", "projects:update", "documents:*"],
    analyst: ["projects:read", "documents:read", "reports:read"],
    viewer: ["projects:read", "documents:read"],
  };

  if (typeof roles === "string") {
    return rolePermissions[roles] || [];
  }

  if (Array.isArray(roles)) {
    return roles.reduce((perms, role) => {
      return [...perms, ...(rolePermissions[role] || [])];
    }, []);
  }

  return [];
}

module.exports = authorize;
