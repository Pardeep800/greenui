const Logger = require("@leed-ai/logger");
const {
  NotFoundError,
  ValidationError,
  ConflictError,
  AuthorizationError,
} = require("@leed-ai/errors");
const RBACService = require("../services/rbacService");
const Role = require("../models/Role");
const Permission = require("../models/Permission");
const User = require("../models/User");
const UserRole = require("../models/UserRole");

const logger = new Logger("role-controller");

class RoleController {
  constructor() {
    this.rbacService = new RBACService();

    this.getRoles = this.getRoles.bind(this);
    this.getRoleById = this.getRoleById.bind(this);
    this.createRole = this.createRole.bind(this);
    this.updateRole = this.updateRole.bind(this);
    this.deleteRole = this.deleteRole.bind(this);
    this.deleteSelectedRoles = this.deleteSelectedRoles.bind(this);
    this.addPermission = this.addPermission.bind(this);
    this.removePermission = this.removePermission.bind(this);
    this.getRolePermissions = this.getRolePermissions.bind(this);
    this.cloneRole = this.cloneRole.bind(this);
    this.getRoleHierarchy = this.getRoleHierarchy.bind(this);
  }

  async getRoles(req, res, next) {
    try {
      const {
        page = 1,
        limit = 10,
        type,
        level,
        search,
        includeSystem = false,
      } = req.query;

      const organizationId = req.user?.organizationId;

      const filter = { isActive: true };

      if (type) {
        filter.type = type;
      }

      if (level) {
        filter.level = { $gte: parseInt(level) };
      }

      if (search) {
        filter.$or = [
          { name: new RegExp(search, "i") },
          { description: new RegExp(search, "i") },
        ];
      }

      if (organizationId) {
        filter.organizationId = organizationId;
      }

      if (includeSystem !== "true") {
        filter.isSystem = false;
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        populate: "permissions",
      };

      const result = await this.rbacService.getRoles(filter, options);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getRoleById(req, res, next) {
    try {
      const { roleId } = req.params;

      const role = await Role.findOne({ roleId });

      if (!role) {
        throw new NotFoundError("Role not found");
      }

      let populatedRole = role.toObject();

      if (role.permissions && role.permissions.length > 0) {
        const permissions = await Permission.find({
          permissionId: { $in: role.permissions },
          isActive: true,
        });
        populatedRole.permissions = permissions;
      }

      if (role.inheritFrom && role.inheritFrom.length > 0) {
        const parentRoles = await Role.find({
          roleId: { $in: role.inheritFrom },
        }).select("name roleId");
        populatedRole.inheritFrom = parentRoles;
      }

      res.json({
        success: true,
        data: { role: populatedRole },
      });
    } catch (error) {
      next(error);
    }
  }

  async createRole(req, res, next) {
    try {
      const {
        name,
        inheritFrom,
        description,
        permissions = [],
        level = 0,

        scopes = [],
      } = req.body;
      const organizationId = req.user?.organizationId;

      if (!organizationId) {
        throw new ValidationError(
          "Organization ID is required for role creation"
        );
      }

      const roleData = {
        name,
        description,
        permissions,
        level,
        organizationId,
        inheritFrom,
        scopes,
        createdBy: req.user?.userId,
      };

      if (permissions.length > 0) {
        const validPermissions = await Permission.countDocuments({
          permissionId: { $in: permissions },
          isActive: true,
        });

        if (validPermissions !== permissions.length) {
          throw new ValidationError("Some permissions are invalid or inactive");
        }
      }

      if (inheritFrom && inheritFrom.length > 0) {
        const parentRoles = await Role.find({
          roleId: { $in: inheritFrom },
          isActive: true,
          organizationId: organizationId,
        });

        if (parentRoles.length !== inheritFrom.length) {
          throw new ValidationError(
            "Some parent roles are invalid, inactive, or not found in the organization"
          );
        }

        for (const parentRole of parentRoles) {
          if (parentRole.inheritFrom.length > 0) {
            if (
              parentRole.inheritFrom.some((id) =>
                inheritFrom.includes(id.toString())
              )
            ) {
              throw new ValidationError("Circular inheritance detected");
            }
          }
        }
      }

      const role = await this.rbacService.createRole(roleData);

      logger.info(
        `Role created: ${role.name} by ${req.user?.email || "system"}`
      );

      res.status(201).json({
        success: true,
        message: "Role created successfully",
        data: { role },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateRole(req, res, next) {
    try {
      const { roleId } = req.params;
      const updateData = { ...req.body };

      updateData.updatedBy = req.user?.userId;

      if (updateData.permissions && updateData.permissions.length > 0) {
        const validPermissions = await Permission.countDocuments({
          permissionId: { $in: updateData.permissions },
          isActive: true,
        });

        if (validPermissions !== updateData.permissions.length) {
          throw new ValidationError("Some permissions are invalid or inactive");
        }
      }

      const role = await this.rbacService.updateRole(roleId, updateData);

      if (updateData.permissions) {
        await this.updateUsersWithRolePermissions(roleId);
      }

      logger.info(
        `Role updated: ${role.name} by ${req.user?.email || "system"}. Updated fields: ${Object.keys(updateData).join(", ")}`
      );

      res.json({
        success: true,
        message: "Role updated successfully",
        data: { role },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteRole(req, res, next) {
    try {
      const { roleId } = req.params;

      await this.rbacService.deleteRole(roleId);

      logger.info(`Role deleted: ${roleId} by ${req.user?.email || "system"}`);

      res.json({
        success: true,
        message: "Role deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteSelectedRoles(req, res, next) {
    try {
      const { roleIds } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "super_admin"])) {
        throw new AuthorizationError("Access denied to delete multiple roles");
      }

      if (!Array.isArray(roleIds) || roleIds.length === 0) {
        throw new ValidationError("roleIds must be a non-empty array");
      }

      if (roleIds.length > 50) {
        throw new ValidationError("Cannot delete more than 50 roles at once");
      }

      const roles = await Role.find({
        roleId: { $in: roleIds },
        isActive: true,
      });

      if (roles.length === 0) {
        return res.json({
          success: true,
          message: "No roles found for the provided roleIds",
        });
      }

      const systemRoles = roles.filter((role) => role.isSystem);
      if (systemRoles.length > 0) {
        throw new AuthorizationError(
          `Cannot delete system roles: ${systemRoles.map((r) => r.name).join(", ")}`
        );
      }

      const roleIdsToDelete = roles.map((role) => role.roleId);
      const deletedRoles = [];
      const failedRoles = [];

      for (const roleId of roleIdsToDelete) {
        try {
          await this.rbacService.deleteRole(roleId);
          deletedRoles.push(roleId);
          logger.info(
            `Role deleted: ${roleId} by ${requestingUser?.email || "system"}`
          );
        } catch (error) {
          failedRoles.push({ roleId, error: error.message });
          logger.error(`Failed to delete role ${roleId}:`, error);
        }
      }

      res.json({
        success: true,
        message: `Successfully deleted ${deletedRoles.length} of ${roleIds.length} roles`,
        data: {
          deletedRoles,
          failedRoles,
          totalProcessed: roleIds.length,
          successCount: deletedRoles.length,
          failureCount: failedRoles.length,
        },
      });
    } catch (error) {
      logger.error("Error deleting selected roles:", error);
      next(error);
    }
  }

  async addPermission(req, res, next) {
    try {
      const { roleId } = req.params;
      const { permissionId } = req.body;

      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      if (role.isSystem) {
        throw new AuthorizationError("Cannot modify system roles");
      }

      const permission = await Permission.findOne({ permissionId });
      if (!permission) {
        throw new NotFoundError("Permission not found");
      }

      if (role.hasPermission(permissionId)) {
        throw new ConflictError("Permission already assigned to role");
      }

      await role.addPermission(permissionId);

      const updatedRole = await Role.findOne({ roleId }).populate(
        "permissions"
      );

      logger.info(`Permission ${permission.name} added to role ${role.name}`);

      res.json({
        success: true,
        message: "Permission added to role successfully",
        data: { role: updatedRole },
      });
    } catch (error) {
      next(error);
    }
  }

  async removePermission(req, res, next) {
    try {
      const { roleId, permissionId } = req.params;

      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      if (role.isSystem) {
        throw new AuthorizationError("Cannot modify system roles");
      }

      if (!role.hasPermission(permissionId)) {
        throw new NotFoundError("Permission not found in role");
      }

      await role.removePermission(permissionId);

      const updatedRole = await Role.findOne({ roleId }).populate(
        "permissions"
      );

      logger.info(`Permission removed from role ${role.name}`);

      res.json({
        success: true,
        message: "Permission removed from role successfully",
        data: { role: updatedRole },
      });
    } catch (error) {
      next(error);
    }
  }

  async getRolePermissions(req, res, next) {
    try {
      const { roleId } = req.params;

      const role = await Role.findOne({ roleId });

      if (!role) {
        throw new NotFoundError("Role not found");
      }

      // Manually populate direct permissions
      let directPermissions = [];
      if (role.permissions && role.permissions.length > 0) {
        directPermissions = await Permission.find({
          permissionId: { $in: role.permissions },
          isActive: true,
        }).lean();
      }

      let inheritedPermissions = [];
      if (role.inheritFrom && role.inheritFrom.length > 0) {
        const parentRoles = await Role.find({
          roleId: { $in: role.inheritFrom },
        }).lean();

        // Collect all inherited permission IDs
        const inheritedPermissionIds = parentRoles.reduce((acc, parentRole) => {
          if (parentRole.permissions && parentRole.permissions.length > 0) {
            acc.push(...parentRole.permissions);
          }
          return acc;
        }, []);

        if (inheritedPermissionIds.length > 0) {
          inheritedPermissions = await Permission.find({
            permissionId: { $in: inheritedPermissionIds },
            isActive: true,
          }).lean();
        }
      }

      res.json({
        success: true,
        data: {
          role: {
            roleId: role.roleId,
            name: role.name,
          },
          directPermissions,
          inheritedPermissions,
          allPermissions: [
            ...directPermissions,
            ...inheritedPermissions,
          ].filter(
            (permission, index, self) =>
              index ===
              self.findIndex((p) => p.permissionId === permission.permissionId)
          ),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async cloneRole(req, res, next) {
    try {
      const { roleId } = req.params;
      const { name, description } = req.body;

      const sourceRole = await Role.findOne({ roleId });
      if (!sourceRole) {
        throw new NotFoundError("Source role not found");
      }

      // Get the permission IDs from the source role
      const permissionIds = sourceRole.permissions || [];

      const roleData = {
        name,
        description: description || `Cloned from ${sourceRole.name}`,
        permissions: permissionIds,
        level: sourceRole.level,
        scopes: sourceRole.scopes,
        inheritFrom: sourceRole.inheritFrom,
        organizationId: sourceRole.organizationId,
        createdBy: req.user?.userId,
      };

      const clonedRole = await this.rbacService.createRole(roleData);

      logger.info(`Role cloned: ${clonedRole.name} from ${sourceRole.name}`);

      res.status(201).json({
        success: true,
        message: "Role cloned successfully",
        data: { role: clonedRole },
      });
    } catch (error) {
      next(error);
    }
  }

  async getRoleHierarchy(req, res, next) {
    try {
      const { organizationId } = req.query;

      const filter = { isActive: true };
      if (organizationId) {
        filter.organizationId = organizationId;
      }

      const roles = await Role.find(filter)
        .populate("inheritFrom", "name level")
        .sort({ level: -1 });

      const hierarchy = this.buildRoleHierarchy(roles);

      res.json({
        success: true,
        data: { hierarchy },
      });
    } catch (error) {
      next(error);
    }
  }

  buildRoleHierarchy(roles) {
    const roleMap = new Map();
    const hierarchy = [];

    roles.forEach((role) => {
      roleMap.set(role._id.toString(), {
        ...role.toObject(),
        children: [],
      });
    });

    roles.forEach((role) => {
      const roleNode = roleMap.get(role._id.toString());

      if (!role.inheritFrom || role.inheritFrom.length === 0) {
        hierarchy.push(roleNode);
      } else {
        role.inheritFrom.forEach((parentId) => {
          const parent = roleMap.get(parentId.toString());
          if (parent) {
            parent.children.push(roleNode);
          }
        });
      }
    });

    return hierarchy;
  }

  async updateUsersWithRolePermissions(roleId) {
    try {
      console.log(
        `🔄 Updating users with role permissions for role: ${roleId}`
      );

      const role = await Role.findOne({ roleId });
      if (!role) {
        console.error(`Role ${roleId} not found`);
        return;
      }

      const userRoles = await UserRole.find({
        roleId: roleId,
        isActive: true,
      });

      if (userRoles.length === 0) {
        console.log(`No active users found with role ${roleId}`);
        return;
      }

      let allPermissions = [...role.permissions];

      if (role.inheritFrom && role.inheritFrom.length > 0) {
        const parentRoles = await Role.find({
          roleId: { $in: role.inheritFrom },
          isActive: true,
        });

        for (const parentRole of parentRoles) {
          allPermissions = [...allPermissions, ...parentRole.permissions];
        }
      }

      const uniquePermissions = [...new Set(allPermissions)];

      const permissionDocs = await Permission.find({
        permissionId: { $in: uniquePermissions },
        isActive: true,
      });

      const permissionNames = permissionDocs.map(
        (permission) => permission.name
      );

      let successCount = 0;
      let errorCount = 0;

      for (const userRole of userRoles) {
        try {
          const user = await User.findOne({ userId: userRole.userId });
          if (user) {
            user.permissions = permissionNames;
            await user.save();
            successCount++;
            console.log(`✅ Updated permissions for user ${userRole.userId}`);
          }
        } catch (error) {
          errorCount++;
          console.error(
            `❌ Failed to update permissions for user ${userRole.userId}:`,
            error
          );
        }
      }

      console.log(
        `🎯 Successfully updated permissions for ${successCount} users with role ${roleId}. Errors: ${errorCount}`
      );

      return { successCount, errorCount, totalUsers: userRoles.length };
    } catch (error) {
      console.error(`❌ Failed to update users with role ${roleId}:`, error);
      throw error;
    }
  }
}

module.exports = RoleController;
