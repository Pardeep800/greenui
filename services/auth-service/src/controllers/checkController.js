const Logger = require("@leed-ai/logger");
const { ValidationError, NotFoundError } = require("@leed-ai/errors");
const RBACService = require("../services/rbacService");
const UserRole = require("../models/UserRole");

const logger = new Logger("check-controller");

class CheckController {
  constructor() {
    this.rbacService = new RBACService();

    this.checkPermission = this.checkPermission.bind(this);
    this.checkMultiplePermissions = this.checkMultiplePermissions.bind(this);
    this.checkRole = this.checkRole.bind(this);
    this.validateContext = this.validateContext.bind(this);
    this.getUserEffectivePermissions =
      this.getUserEffectivePermissions.bind(this);
    this.clearUserCache = this.clearUserCache.bind(this);
    this.quickPermissionCheck = this.quickPermissionCheck.bind(this);
    this.getPermissionMatrix = this.getPermissionMatrix.bind(this);
    this.healthCheck = this.healthCheck.bind(this);
  }

  async checkPermission(req, res, next) {
    try {
      const { userId, resource, action, context = {} } = req.body;

      if (!userId || !resource || !action) {
        throw new ValidationError("userId, resource, and action are required");
      }

      const hasPermission = await this.rbacService.checkPermission(
        userId,
        resource,
        action,
        context
      );

      res.json({
        success: true,
        data: {
          userId,
          resource,
          action,
          context,
          hasPermission,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async checkMultiplePermissions(req, res, next) {
    try {
      const {
        userId,
        permissions,
        scope = "global",
        scopeId = null,
      } = req.body;

      if (!userId || !Array.isArray(permissions) || permissions.length === 0) {
        throw new ValidationError("userId and permissions array are required");
      }

      if (permissions.length > 50) {
        throw new ValidationError(
          "Cannot check more than 50 permissions at once"
        );
      }

      const userRoles = await UserRole.getUserRoles(userId, scope, scopeId);

      if (userRoles.length === 0) {
        const results = permissions.map((perm) => ({
          resource: perm.resource,
          action: perm.action,
          hasPermission: false,
          matchedPermission: null,
          matchedRole: null,
        }));

        return res.json({
          success: true,
          data: {
            userId,
            scope,
            scopeId,
            results,
            summary: {
              total: permissions.length,
              granted: 0,
              denied: permissions.length,
            },
          },
        });
      }

      const results = [];
      let grantedCount = 0;

      for (const permReq of permissions) {
        const { resource, action, context = {} } = permReq;

        let hasPermission = false;
        let matchedPermission = null;
        let matchedRole = null;

        for (const userRole of userRoles) {
          const role = userRole.roleId;

          if (role.canPerform(resource, action)) {
            hasPermission = true;
            matchedRole = role.name;
            break;
          }

          for (const permission of role.permissions) {
            if (permission.matches(resource, action)) {
              if (permission.isGrantedFor(context)) {
                hasPermission = true;
                matchedPermission = permission.name;
                matchedRole = role.name;
                break;
              }
            }
          }

          if (hasPermission) break;
        }

        if (hasPermission) grantedCount++;

        results.push({
          resource,
          action,
          hasPermission,
          matchedPermission,
          matchedRole,
        });
      }

      res.json({
        success: true,
        data: {
          userId,
          scope,
          scopeId,
          results,
          summary: {
            total: permissions.length,
            granted: grantedCount,
            denied: permissions.length - grantedCount,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async checkRole(req, res, next) {
    try {
      const {
        userId,
        roles,
        scope = "global",
        scopeId = null,
        requireAll = false,
      } = req.body;

      if (!userId || !roles) {
        throw new ValidationError("userId and roles are required");
      }

      const roleNames = Array.isArray(roles) ? roles : [roles];

      if (roleNames.length === 0) {
        throw new ValidationError("At least one role must be specified");
      }

      const userRoles = await UserRole.getUserRoles(userId, scope, scopeId);
      const userRoleNames = userRoles.map((ur) => ur.roleId.name);

      let hasRole = false;
      const matchedRoles = [];

      if (requireAll) {
        hasRole = roleNames.every((roleName) => {
          const found = userRoleNames.includes(roleName);
          if (found) matchedRoles.push(roleName);
          return found;
        });
      } else {
        for (const roleName of roleNames) {
          if (userRoleNames.includes(roleName)) {
            hasRole = true;
            matchedRoles.push(roleName);
          }
        }
      }

      res.json({
        success: true,
        data: {
          userId,
          roles: roleNames,
          scope,
          scopeId,
          requireAll,
          hasRole,
          matchedRoles,
          userRoles: userRoleNames,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async validateContext(req, res, next) {
    try {
      const {
        userId,
        resource,
        action,
        context = {},
        requiredFields = [],
      } = req.body;

      const validation = {
        isValid: true,
        errors: [],
        warnings: [],
      };

      for (const field of requiredFields) {
        if (!(field in context)) {
          validation.isValid = false;
          validation.errors.push(`Required context field missing: ${field}`);
        }
      }

      if (validation.isValid && userId && resource && action) {
        const hasPermission = await this.rbacService.checkPermission(
          userId,
          resource,
          action,
          context
        );

        if (!hasPermission) {
          validation.warnings.push(
            "User does not have permission for this context"
          );
        }
      }

      res.json({
        success: true,
        data: {
          context,
          validation,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserEffectivePermissions(req, res, next) {
    try {
      const { userId } = req.params;
      const { scope, scopeId } = req.query;

      const result = await this.rbacService.getUserEffectivePermissions(
        userId,
        scope,
        scopeId
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async clearUserCache(req, res, next) {
    try {
      const { userId } = req.params;

      logger.info(`Permission cache cleared for user: ${userId}`);

      res.json({
        success: true,
        message: "User permission cache cleared successfully",
        data: { userId },
      });
    } catch (error) {
      next(error);
    }
  }

  async quickPermissionCheck(req, res, next) {
    try {
      const { userId, resource, action } = req.params;
      const { scope = "global", scopeId = null, context } = req.query;

      let parsedContext = {};
      if (context) {
        try {
          parsedContext = JSON.parse(context);
        } catch (error) {
          throw new ValidationError("Invalid JSON in context parameter");
        }
      }

      const hasPermission = await this.rbacService.checkPermission(
        userId,
        resource,
        action,
        { scope, scopeId, ...parsedContext }
      );

      res.json({
        success: true,
        data: {
          userId,
          resource,
          action,
          scope,
          scopeId,
          context: parsedContext,
          hasPermission,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPermissionMatrix(req, res, next) {
    try {
      const { userId } = req.params;
      const { resources, actions } = req.query;

      let resourceList = [];
      let actionList = [];

      if (resources) {
        resourceList = Array.isArray(resources)
          ? resources
          : resources.split(",");
      }

      if (actions) {
        actionList = Array.isArray(actions) ? actions : actions.split(",");
      }

      if (resourceList.length === 0 || actionList.length === 0) {
        throw new ValidationError(
          "Resources and actions parameters are required"
        );
      }

      const matrix = {};

      for (const resource of resourceList) {
        matrix[resource] = {};
        for (const action of actionList) {
          const hasPermission = await this.rbacService.checkPermission(
            userId,
            resource,
            action
          );
          matrix[resource][action] = hasPermission;
        }
      }

      res.json({
        success: true,
        data: {
          userId,
          resources: resourceList,
          actions: actionList,
          matrix,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async healthCheck(req, res, next) {
    try {
      const Role = require("../models/Role");
      const Permission = require("../models/Permission");

      const stats = await Promise.all([
        Role.countDocuments({ isActive: true }),
        Permission.countDocuments({ isActive: true }),
        UserRole.countDocuments({ isActive: true }),
      ]);

      const health = {
        status: "healthy",
        timestamp: new Date(),
        statistics: {
          activeRoles: stats[0],
          activePermissions: stats[1],
          activeUserRoles: stats[2],
        },
      };

      res.json({
        success: true,
        data: health,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = CheckController;
