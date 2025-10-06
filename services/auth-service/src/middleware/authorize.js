const Logger = require("@leed-ai/logger");
const { AuthorizationError } = require("@leed-ai/errors");
const RBACService = require("../services/rbacService");
const UserRole = require("../models/UserRole");
const logger = new Logger("auth-middleware");

function authorize(resource, action, options = {}) {
  const rbacService = new RBACService();

  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.userId) {
        throw new AuthorizationError("User not authenticated");
      }

      const {
        checkOwnership = false,
        ownershipField = "userId",
        allowSuperAdmin = true,
        allowCompanyAdmin = true,
        customContext = null,
      } = options;

      const userId = req.user.userId;

      const context = {
        userId,
        organizationId: req.user.organizationId,
        scope: req.query.scope || req.body.scope || "global",
        scopeId: req.query.scopeId || req.body.scopeId || null,
        jwtPermissions: req.user.permissions || [], // Add JWT permissions to context
        ...(customContext ? customContext(req) : {}),
      };

      if (
        allowSuperAdmin &&
        req.user.roles &&
        req.user.roles.includes("super_admin")
      ) {
        logger.debug(
          `Super admin access granted: ${userId} for ${resource}:${action}`
        );
        return next();
      }

      if (
        allowCompanyAdmin &&
        req.user.isCompanyAdmin &&
        isCompanyLevelResource(resource, action)
      ) {
        const requestCompanyId =
          req.body.organizationId ||
          req.query.organizationId ||
          req.user.organizationId;

        if (requestCompanyId === req.user.organizationId || !requestCompanyId) {
          logger.debug(
            `Organization admin access granted: ${userId} for ${resource}:${action} within company ${req.user.organizationId}`
          );
          return next();
        }
      }

      if (checkOwnership) {
        const resourceId =
          req.params.id ||
          req.params[ownershipField] ||
          req.body[ownershipField];

        if (resourceId && resourceId !== userId.toString()) {
          const hasManagePermission = await rbacService.checkPermission(
            userId,
            resource,
            "manage",
            context
          );

          if (!hasManagePermission) {
            throw new AuthorizationError(
              "Insufficient permissions to access this resource"
            );
          }
        } else {
          const hasBasicPermission = await rbacService.checkPermission(
            userId,
            resource,
            "read",
            context
          );

          if (hasBasicPermission) {
            return next();
          }
        }
      }

      const hasPermission = await rbacService.checkPermission(
        userId,
        resource,
        action,
        context
      );

      console.log("hasPermission", hasPermission);

      if (!hasPermission) {
        logger.warn(
          `Authorization failed: ${userId} attempted ${resource}:${action}`,
          {
            userId,
            resource,
            action,
            context,
            userAgent: req.get("User-Agent"),
            ip: req.ip,
          }
        );

        throw new AuthorizationError(
          `Insufficient permissions for ${resource}:${action}`
        );
      }

      logger.debug(
        `Authorization successful: ${userId} for ${resource}:${action}`
      );
      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          success: false,
          error: {
            message: error.message,
            code: "INSUFFICIENT_PERMISSIONS",
            resource,
            action,
          },
        });
      }

      logger.error("Authorization middleware error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Authorization check failed",
          code: "AUTHORIZATION_ERROR",
        },
      });
    }
  };
}

function isCompanyLevelResource(resource, action) {
  const companyLevelResources = {
    roles: ["create", "read", "update", "delete", "manage"],
    users: ["create", "read", "update", "delete", "manage", "invite"],
    teams: ["create", "read", "update", "delete", "manage"],
    projects: ["create", "read", "update", "delete", "manage"],
    permissions: ["create", "read", "update", "delete"],
    rbac: ["check", "admin"],
    organizations: ["create", "read", "update", "delete", "manage"],
  };

  return companyLevelResources[resource]?.includes(action) || false;
}

function requireRole(roles, options = {}) {
  const rbacService = new RBACService();

  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.userId) {
        throw new AuthorizationError("User not authenticated");
      }

      const { requireAll = false, scope = "global", scopeId = null } = options;

      const roleNames = Array.isArray(roles) ? roles : [roles];
      const userId = req.user.userId;

      const requestScope = req.query.scope || req.body.scope || scope;
      const requestScopeId = req.query.scopeId || req.body.scopeId || scopeId;

      const UserRole = require("../models/UserRole");

      const userRoles = await UserRole.getUserRoles(
        userId,
        requestScope,
        requestScopeId
      );

      const userRoleNames = Array.isArray(userRoles)
        ? userRoles.map((ur) => ur.roleId?.name).filter(Boolean)
        : [];

      let hasRole = false;

      if (requireAll) {
        hasRole = roleNames.every((roleName) =>
          userRoleNames.includes(roleName)
        );
      } else {
        hasRole = roleNames.some((roleName) =>
          userRoleNames.includes(roleName)
        );
      }

      if (!hasRole) {
        logger.warn(
          `Role authorization failed: ${userId} missing required roles`,
          {
            userId,
            requiredRoles: roleNames,
            userRoles: userRoleNames,
            requireAll,
          }
        );

        throw new AuthorizationError(
          `Missing required role(s): ${roleNames.join(", ")}`
        );
      }

      logger.debug(
        `Role authorization successful: ${userId} has required roles`
      );
      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          success: false,
          error: {
            message: error.message,
            code: "INSUFFICIENT_ROLE",
            requiredRoles: Array.isArray(roles) ? roles : [roles],
          },
        });
      }

      logger.error("Role authorization middleware error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Role authorization check failed",
          code: "ROLE_AUTHORIZATION_ERROR",
        },
      });
    }
  };
}

function requireLevel(requiredLevel, options = {}) {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.userId) {
        throw new AuthorizationError("User not authenticated");
      }

      const { scope = "global", scopeId = null } = options;

      const userId = req.user.userId;
      const requestScope = req.query.scope || req.body.scope || scope;
      const requestScopeId = req.query.scopeId || req.body.scopeId || scopeId;

      const UserRole = require("../models/UserRole");

      const userRoles = await UserRole.getUserRoles(
        userId,
        requestScope,
        requestScopeId
      );

      const roleLevels = Array.isArray(userRoles)
        ? userRoles
            .map((ur) => ur.roleId?.level || 0)
            .filter((level) => level > 0)
        : [];

      const maxLevel = roleLevels.length > 0 ? Math.max(...roleLevels) : 0;

      if (maxLevel < requiredLevel) {
        logger.warn(
          `Level authorization failed: ${userId} level ${maxLevel} < required ${requiredLevel}`
        );

        throw new AuthorizationError(
          `Insufficient access level. Required: ${requiredLevel}, Current: ${maxLevel}`
        );
      }

      logger.debug(
        `Level authorization successful: ${userId} level ${maxLevel} >= required ${requiredLevel}`
      );
      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          success: false,
          error: {
            message: error.message,
            code: "INSUFFICIENT_LEVEL",
            requiredLevel,
          },
        });
      }

      logger.error("Level authorization middleware error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Level authorization check failed",
          code: "LEVEL_AUTHORIZATION_ERROR",
        },
      });
    }
  };
}

function requireSameCompany(options = {}) {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.userId) {
        throw new AuthorizationError("User not authenticated");
      }

      const { companyField = "organizationId", allowSuperAdmin = true } =
        options;

      if (
        allowSuperAdmin &&
        req.user.roles &&
        req.user.roles.includes("super_admin")
      ) {
        return next();
      }

      const userCompanyId = req.user.organizationId;
      const resourceCompanyId =
        req.params[companyField] ||
        req.body[companyField] ||
        req.query[companyField];

      if (!userCompanyId) {
        throw new AuthorizationError("User not associated with any company");
      }

      if (resourceCompanyId && resourceCompanyId !== userCompanyId) {
        throw new AuthorizationError("Access denied: Different company");
      }

      next();
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return res.status(403).json({
          success: false,
          error: {
            message: error.message,
            code: "COMPANY_ACCESS_DENIED",
          },
        });
      }

      logger.error("Organization authorization middleware error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Organization authorization check failed",
          code: "COMPANY_AUTHORIZATION_ERROR",
        },
      });
    }
  };
}

module.exports = {
  authorize,
  requireRole,
  requireLevel,
  requireSameCompany,
  isCompanyLevelResource,
};
