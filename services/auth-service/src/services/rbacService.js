const Role = require("../models/Role");
const Permission = require("../models/Permission");
const UserRole = require("../models/UserRole");
const Logger = require("@leed-ai/logger");
const {
  NotFoundError,
  ValidationError,
  ConflictError,
  AuthorizationError,
} = require("@leed-ai/errors");
const { getEventBus, RBAC_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("rbac-service");

class RBACService {
  constructor() {
    this.eventBus = null;
    this.initializeEventBus();
  }

  async initializeEventBus() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
    } catch (error) {
      logger.error("Failed to initialize RBAC event bus:", error);
    }
  }

  async createRole(roleData) {
    try {
      const existingRole = await Role.findOne({
        name: roleData.name,
        organizationId: roleData.organizationId,
      });
      if (existingRole) {
        throw new ConflictError("Role with this name already exists");
      }

      const role = new Role(roleData);
      await role.save();

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.ROLE_CREATED, {
          roleId: role.roleId,
          roleName: role.name,
          createdBy: roleData.createdBy,
          timestamp: new Date(),
        });
      }

      logger.info(`Role created: ${role.name}`);
      return role;
    } catch (error) {
      logger.error("Failed to create role:", error);
      throw error;
    }
  }

  async updateRole(roleId, updateData) {
    try {
      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      if (
        role.isSystem &&
        Object.keys(updateData).some(
          (key) => !["description", "permissions"].includes(key)
        )
      ) {
        throw new AuthorizationError("Cannot modify system role properties");
      }

      Object.assign(role, updateData);
      await role.save();

      if (this.eventBus) {
        console.log(`🚀 Publishing ROLE_UPDATED event for role ${role.roleId}`);
        await this.eventBus.publish(RBAC_EVENTS.ROLE_UPDATED, {
          roleId: role.roleId,
          roleName: updateData.name || role.name,
          updatedBy: updateData.updatedBy,
          changes: updateData,
          timestamp: new Date(),
        });
        console.log(
          `✅ Successfully published ROLE_UPDATED event for role ${role.roleId}`
        );
      } else {
        console.log(`❌ Event bus not available for role ${role.roleId}`);
      }

      logger.info(`Role updated: ${role.name}`);
      return role;
    } catch (error) {
      logger.error("Failed to update role:", error);
      throw error;
    }
  }

  async deleteRole(roleId) {
    try {
      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      if (role.isSystem) {
        throw new AuthorizationError("Cannot delete system roles");
      }

      const assignedUsers = await UserRole.countDocuments({
        roleId,
        isActive: true,
      });

      if (assignedUsers > 0) {
        throw new ConflictError("Cannot delete role that is assigned to users");
      }

      await Role.findOneAndDelete({ roleId });

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.ROLE_DELETED, {
          roleId,
          roleName: role.name,
          timestamp: new Date(),
        });
      }

      logger.info(`Role deleted: ${role.name}`);
      return true;
    } catch (error) {
      logger.error("Failed to delete role:", error);
      throw error;
    }
  }

  async getRoles(filter = {}, options = {}) {
    try {
      const { page = 1, limit = 10, populate = "permissions" } = options;

      const query = { isActive: true, ...filter };

      const result = await Role.paginate(query, {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { level: -1, name: 1 },
      });

      // Manually populate permissions if requested
      if (populate === "permissions" && result.docs.length > 0) {
        const Permission = require("../models/Permission");

        // Collect all unique permission IDs
        const allPermissionIds = result.docs.reduce((acc, role) => {
          if (role.permissions && role.permissions.length > 0) {
            acc.push(...role.permissions);
          }
          return acc;
        }, []);

        const uniquePermissionIds = [...new Set(allPermissionIds)];

        if (uniquePermissionIds.length > 0) {
          const permissions = await Permission.find({
            permissionId: { $in: uniquePermissionIds },
            isActive: true,
          }).lean();

          // Create permission map for quick lookup
          const permissionMap = {};
          permissions.forEach((permission) => {
            permissionMap[permission.permissionId] = permission;
          });

          // Populate permissions for each role
          result.docs.forEach((role) => {
            if (role.permissions && role.permissions.length > 0) {
              role.permissions = role.permissions.map((permissionId) => {
                return permissionMap[permissionId] || permissionId;
              });
            }
          });
        }
      }

      return result;
    } catch (error) {
      logger.error("Failed to get roles:", error);
      throw error;
    }
  }

  async createPermission(permissionData) {
    try {
      const existingPermission = await Permission.findOne({
        name: permissionData.name,
      });

      if (existingPermission) {
        throw new ConflictError("Permission with this name already exists");
      }

      const permission = new Permission(permissionData);
      await permission.save();

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.PERMISSION_CREATED, {
          permissionId: permission.permissionId,
          permissionName: permission.name,
          createdBy: permissionData.createdBy,
          timestamp: new Date(),
        });
      }

      logger.info(`Permission created: ${permission.name}`);
      return permission;
    } catch (error) {
      logger.error("Failed to create permission:", error);
      throw error;
    }
  }

  async getPermissions(filter = {}, options = {}) {
    try {
      const { page = 1, limit = 10, category = null } = options;

      const query = { ...filter };
      if (category) {
        query.category = category;
      }

      const result = await Permission.paginate(query, {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { category: 1, name: 1 },
      });

      return result;
    } catch (error) {
      logger.error("Failed to get permissions:", error);
      throw error;
    }
  }

  async assignRole(userId, roleId, assignedBy, options = {}) {
    try {
      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found or inactive");
      }

      const assignment = await UserRole.assignRole(
        userId,
        roleId,
        assignedBy,
        options
      );

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.ROLE_ASSIGNED, {
          userId,
          roleId,
          roleName: role.name,
          assignedBy,
          scope: options.scope || "global",
          scopeId: options.scopeId,
          timestamp: new Date(),
        });
      }

      logger.info(`Role ${role.name} assigned to user ${userId}`);
      return assignment;
    } catch (error) {
      logger.error("Failed to assign role:", error);
      throw error;
    }
  }

  async removeRole(userId, roleId, options = {}) {
    try {
      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      const result = await UserRole.removeRole(
        userId,
        roleId,
        options.scope || "global",
        options.scopeId
      );

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.ROLE_UNASSIGNED, {
          userId,
          roleId,
          roleName: role.name,
          scope: options.scope || "global",
          scopeId: options.scopeId,
          timestamp: new Date(),
        });
      }

      logger.info(`Role ${role.name} removed from user ${userId}`);
      return result;
    } catch (error) {
      logger.error("Failed to remove role:", error);
      throw error;
    }
  }

  async checkPermission(userId, resource, action, context = {}) {
    try {
      const userRoles = await UserRole.getUserRoles(userId);

      if (!Array.isArray(userRoles) || userRoles.length === 0) {
        if (context.jwtPermissions && Array.isArray(context.jwtPermissions)) {
          // Check both permission formats: "resource_action" and "action_resource"
          const requiredPermission1 = `${resource}_${action}`;
          const requiredPermission2 = `${action}_${resource}`;

          if (
            context.jwtPermissions.includes(requiredPermission1) ||
            context.jwtPermissions.includes(requiredPermission2)
          ) {
            if (this.eventBus) {
              await this.eventBus.publish(RBAC_EVENTS.ACCESS_GRANTED, {
                userId,
                resource,
                action,
                context,
                source: "jwt_permissions",
                timestamp: new Date(),
              });
            }
            return true;
          }
        }

        if (this.eventBus) {
          await this.eventBus.publish(RBAC_EVENTS.ACCESS_DENIED, {
            userId,
            resource,
            action,
            context,
            reason: "No active roles found and no JWT permission fallback",
            timestamp: new Date(),
          });
        }
        return false;
      }

      for (const userRole of userRoles) {
        if (!userRole.roleId) {
          logger.warn(
            `Role assignment without roleId found for user ${userId}`
          );
          continue;
        }

        const role = userRole.roleId;

        if (role.canPerform && typeof role.canPerform === "function") {
          if (role.canPerform(resource, action)) {
            if (this.eventBus) {
              await this.eventBus.publish(RBAC_EVENTS.ACCESS_GRANTED, {
                userId,
                resource,
                action,
                roleName: role.name,
                context,
                timestamp: new Date(),
              });
            }
            return true;
          }
        }

        if (role.permissions && Array.isArray(role.permissions)) {
          for (const permission of role.permissions) {
            if (!permission) {
              logger.warn(`Null permission found in role ${role.name}`);
              continue;
            }

            if (
              permission.matches &&
              typeof permission.matches === "function" &&
              permission.matches(resource, action)
            ) {
              if (
                permission.isGrantedFor &&
                typeof permission.isGrantedFor === "function" &&
                permission.isGrantedFor(context)
              ) {
                logger.info(
                  `Access granted via permission ${permission.name} in role ${role.name} for user ${userId}`
                );
                if (this.eventBus) {
                  await this.eventBus.publish(RBAC_EVENTS.ACCESS_GRANTED, {
                    userId,
                    resource,
                    action,
                    permissionName: permission.name,
                    roleName: role.name,
                    context,
                    timestamp: new Date(),
                  });
                }
                return true;
              }
            }
          }
        }
      }

      logger.warn(
        `Access denied for user ${userId}: ${resource}:${action}, checking JWT permissions fallback`
      );

      if (context.jwtPermissions && Array.isArray(context.jwtPermissions)) {
        // Check both permission formats: "resource_action" and "action_resource"
        const requiredPermission1 = `${resource}_${action}`;
        const requiredPermission2 = `${action}_${resource}`;

        if (
          context.jwtPermissions.includes(requiredPermission1) ||
          context.jwtPermissions.includes(requiredPermission2)
        ) {
          logger.info(
            `Access granted via JWT permission ${requiredPermission2} for user ${userId}`
          );
          if (this.eventBus) {
            await this.eventBus.publish(RBAC_EVENTS.ACCESS_GRANTED, {
              userId,
              resource,
              action,
              context,
              source: "jwt_permissions_fallback",
              timestamp: new Date(),
            });
          }
          return true;
        }
      }

      if (this.eventBus) {
        await this.eventBus.publish(RBAC_EVENTS.ACCESS_DENIED, {
          userId,
          resource,
          action,
          context,
          timestamp: new Date(),
        });
      }

      return false;
    } catch (error) {
      logger.error("Failed to check permission:", error);
      throw error;
    }
  }

  async getUserEffectivePermissions(userId, scope = null, scopeId = null) {
    try {
      const userRoles = await UserRole.getUserRoles(userId, scope, scopeId);
      const permissionMap = new Map();
      const roleInfo = [];

      if (!Array.isArray(userRoles)) {
        return {
          userId,
          scope,
          scopeId,
          roles: [],
          permissions: [],
          summary: {
            totalRoles: 0,
            totalPermissions: 0,
            maxLevel: 0,
          },
        };
      }

      for (const userRole of userRoles) {
        if (!userRole.roleId) {
          continue;
        }

        const role = userRole.roleId;

        roleInfo.push({
          id: role.roleId,
          name: role.name,
          level: role.level || 0,
          assignedAt: userRole.assignedAt,
          expiresAt: userRole.expiresAt,
          scope: userRole.scope,
          scopeId: userRole.scopeId,
        });

        if (role.permissions && Array.isArray(role.permissions)) {
          role.permissions.forEach((permission) => {
            if (permission) {
              const key = `${permission.resource}:${permission.action}`;
              if (!permissionMap.has(key)) {
                permissionMap.set(key, {
                  resource: permission.resource,
                  action: permission.action,
                  name: permission.name,
                  description: permission.description,
                  grantedBy: [role.name],
                  conditions: permission.conditions || {},
                });
              } else {
                const existing = permissionMap.get(key);
                if (!existing.grantedBy.includes(role.name)) {
                  existing.grantedBy.push(role.name);
                }
              }
            }
          });
        }

        if (role.scopes && Array.isArray(role.scopes)) {
          role.scopes.forEach((scopeRule) => {
            if (scopeRule.actions && Array.isArray(scopeRule.actions)) {
              scopeRule.actions.forEach((action) => {
                const key = `${scopeRule.resource}:${action}`;
                if (!permissionMap.has(key)) {
                  permissionMap.set(key, {
                    resource: scopeRule.resource,
                    action: action,
                    name: `${scopeRule.resource}:${action}`,
                    description: `${action} access to ${scopeRule.resource}`,
                    grantedBy: [role.name],
                    conditions: scopeRule.conditions || {},
                    fromScope: true,
                  });
                } else {
                  const existing = permissionMap.get(key);
                  if (!existing.grantedBy.includes(role.name)) {
                    existing.grantedBy.push(role.name);
                  }
                }
              });
            }
          });
        }
      }

      const permissions = Array.from(permissionMap.values());
      const maxLevel =
        roleInfo.length > 0
          ? Math.max(...roleInfo.map((r) => r.level || 0))
          : 0;

      return {
        userId,
        scope,
        scopeId,
        roles: roleInfo,
        permissions,
        summary: {
          totalRoles: roleInfo.length,
          totalPermissions: permissions.length,
          maxLevel,
        },
      };
    } catch (error) {
      logger.error("Failed to get user effective permissions:", error);
      throw error;
    }
  }

  async cleanupExpiredRoles() {
    try {
      const expiredCount = await UserRole.cleanupExpiredRoles();
      logger.info(`Cleaned up ${expiredCount} expired role assignments`);
      return expiredCount;
    } catch (error) {
      logger.error("Failed to cleanup expired roles:", error);
      throw error;
    }
  }

  async verifyIntegrity() {
    try {
      logger.info("Verifying RBAC system integrity...");

      const orphanedAssignments = await UserRole.find({
        isActive: true,
      }).lean();

      // Manually check for valid roles
      const roleIds = [...new Set(orphanedAssignments.map((a) => a.roleId))];
      const validRoles = await Role.find({ roleId: { $in: roleIds } })
        .select("roleId")
        .lean();

      const validRoleIds = new Set(validRoles.map((r) => r.roleId));

      const invalidAssignments = orphanedAssignments.filter(
        (assignment) => !validRoleIds.has(assignment.roleId)
      );

      if (invalidAssignments.length > 0) {
        logger.warn(
          `Found ${invalidAssignments.length} orphaned role assignments`
        );

        const orphanedIds = invalidAssignments.map((a) => a._id);
        await UserRole.updateMany(
          { _id: { $in: orphanedIds } },
          { isActive: false, "metadata.orphaned": true }
        );
      }

      const roles = await Role.find({
        isActive: true,
      }).lean();
      let cleanedRoles = 0;

      for (const role of roles) {
        if (role.permissions && role.permissions.length > 0) {
          // Manually validate permissions
          const permissions = await Permission.find({
            permissionId: { $in: role.permissions },
            isActive: true,
          }).lean();

          const validPermissionIds = permissions.map((p) => p.permissionId);
          const validPermissions = role.permissions.filter((permissionId) =>
            validPermissionIds.includes(permissionId)
          );

          if (validPermissions.length !== role.permissions.length) {
            await Role.updateOne(
              { roleId: role.roleId },
              { permissions: validPermissions }
            );
            cleanedRoles++;
          }
        }
      }

      logger.info(
        `RBAC integrity verification completed: ${invalidAssignments.length} orphaned assignments, ${cleanedRoles} roles cleaned`
      );

      return {
        orphanedAssignments: invalidAssignments.length,
        cleanedRoles,
      };
    } catch (error) {
      logger.error("Failed to verify RBAC integrity:", error);
      throw error;
    }
  }
}

module.exports = RBACService;
