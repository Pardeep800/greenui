const Logger = require("@leed-ai/logger");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");

const logger = new Logger("authorize-middleware");

const authorize = (resource, action, options = {}) => {
  return (req, res, next) => {
    try {
      const user = req.user;

      if (!user) {
        logger.warn("Authorization attempted without authentication");
        return next(
          new CustomError(
            "Authentication required",
            401,
            ErrorCodes.UNAUTHORIZED_ERROR
          )
        );
      }

      const {
        checkOwnership = false,
        ownershipField = "userId",
        allowSuperAdmin = true,
        allowCompanyAdmin = true,
      } = options;

      if (
        allowSuperAdmin &&
        (user.roles === "super_admin" ||
          user.roles === "admin" ||
          (Array.isArray(user.roles) && user.roles.includes("super_admin")) ||
          (Array.isArray(user.roles) && user.roles.includes("admin")))
      ) {
        logger.debug(
          `Admin access granted: ${user.userId} for ${resource}:${action}`
        );
        return next();
      }

      if (
        allowCompanyAdmin &&
        user.isCompanyAdmin === true &&
        isCompanyLevelResource(resource, action)
      ) {
        const requestCompanyId =
          req.body.organizationId ||
          req.query.organizationId ||
          user.organizationId;

        if (requestCompanyId === user.organizationId || !requestCompanyId) {
          logger.debug(
            `Organization admin access granted: ${user.userId} for ${resource}:${action} within company ${user.organizationId}`
          );
          return next();
        }
      }

      if (user.permissions && Array.isArray(user.permissions)) {
        const requiredPermission = `${action}_${resource}`;
        console.log("requiredPermission", requiredPermission);

        const alternativePermissions = [
          requiredPermission,
          `manage_${resource}`,
          `read_${resource}`,
          `${resource}_${action}`,
          `${action}_${resource}`,
          `${resource}_manage`,
          "manage_project",
          "api_access",
        ];

        const hasAnyPermission = alternativePermissions.some((perm) =>
          user.permissions.includes(perm)
        );

        if (hasAnyPermission) {
          logger.debug(
            `Access granted via JWT permission for user ${user.userId}`
          );
          return next();
        }
      }

      if (checkOwnership) {
        const resourceId =
          req.params.id ||
          req.params[ownershipField] ||
          req.body[ownershipField];

        if (resourceId && resourceId !== user.userId.toString()) {
          const hasManagePermission = user.permissions?.includes(
            `${action}_${resource}`
          );

          if (!hasManagePermission) {
            logger.warn(
              "User does not have required permission for resource access",
              {
                userId: user.userId,
                resource,
                action,
                requiredPermission: `${action}_${resource}`,
              }
            );

            return next(
              new CustomError(
                `Insufficient permissions for ${resource}:${action}`,
                403,
                ErrorCodes.AUTHORIZATION_ERROR
              )
            );
          }
        } else {
          const hasBasicPermission = user.permissions?.includes(
            `read_${resource}`
          );
          if (hasBasicPermission) {
            return next();
          }
        }
      }

      logger.warn("User does not have required permission", {
        userId: user.userId,
        resource,
        action,
        requiredPermission: `${action}_${resource}`,
        userPermissions: user.permissions,
      });

      return next(
        new CustomError(
          `Insufficient permissions for ${resource}:${action}`,
          403,
          ErrorCodes.AUTHORIZATION_ERROR
        )
      );
    } catch (error) {
      logger.error("Authorization middleware error:", error);
      return next(
        new CustomError(
          "Authorization check failed",
          500,
          ErrorCodes.INTERNAL_SERVER_ERROR
        )
      );
    }
  };
};

function isCompanyLevelResource(resource, action) {
  const companyLevelResources = {
    projects: ["create", "read", "update", "delete", "manage"],
    teams: ["create", "read", "update", "delete", "manage"],
    users: ["create", "read", "update", "delete", "manage"],
    dashboard: ["read"],
  };

  return companyLevelResources[resource]?.includes(action) || false;
}

module.exports = authorize;
