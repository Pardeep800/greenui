const Logger = require("@leed-ai/logger");
const {
  NotFoundError,
  ValidationError,
  ConflictError,
} = require("@leed-ai/errors");
const RBACService = require("../services/rbacService");
const UserRole = require("../models/UserRole");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");

const logger = new Logger("user-role-controller");

class UserRoleController {
  constructor() {
    this.rbacService = new RBACService();

    this.assignRole = this.assignRole.bind(this);
    this.removeRole = this.removeRole.bind(this);
    this.updateUserRole = this.updateUserRole.bind(this);
    this.getUserRoles = this.getUserRoles.bind(this);
    this.getUsersWithRole = this.getUsersWithRole.bind(this);
    this.checkUserRole = this.checkUserRole.bind(this);
    this.getUserPermissions = this.getUserPermissions.bind(this);
    this.extendRoleAssignment = this.extendRoleAssignment.bind(this);
    this.revokeRoleAssignment = this.revokeRoleAssignment.bind(this);
    this.getUserRoleHistory = this.getUserRoleHistory.bind(this);
    this.getExpiringRoleAssignments =
      this.getExpiringRoleAssignments.bind(this);
    this.bulkAssignRoles = this.bulkAssignRoles.bind(this);
    this.updateUserPermissions = this.updateUserPermissions.bind(this);
    this.removeUserPermissions = this.removeUserPermissions.bind(this);
  }

  async assignRole(req, res, next) {
    try {
      const {
        userId,
        roleId,
        scope = "global",
        scopeId = null,
        expiresAt = null,
        conditions = {},
        metadata = {},
      } = req.body;

      const options = {
        scope,
        scopeId,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        conditions,
        metadata: {
          ...metadata,
          assignedReason: metadata.reason || "Manual assignment",
        },
      };

      const role = await Role.findOne({ roleId });
      const user = await User.findOne({ userId });

      const assignment = await this.rbacService.assignRole(
        userId,
        roleId,
        req.user?.userId,
        options
      );

      if (role && user) {
        await this.updateUserPermissions(user, role, false);
      }

      logger.info(
        `Role assigned: ${roleId} to user ${userId} by ${req.user?.email || "system"}`
      );

      res.status(201).json({
        success: true,
        message: "Role assigned successfully",
        data: { assignment },
      });
    } catch (error) {
      next(error);
    }
  }

  async removeRole(req, res, next) {
    try {
      const { userId, roleId } = req.params;
      const { scope = "global", scopeId = null } = req.query;

      const role = await Role.findOne({ roleId });
      const user = await User.findOne({ userId });

      const result = await this.rbacService.removeRole(userId, roleId, {
        scope,
        scopeId,
      });

      if (result.modifiedCount === 0) {
        throw new NotFoundError("Role assignment not found");
      }

      if (role && user) {
        await this.removeUserPermissions(user, role);
      }

      logger.info(
        `Role removed: ${roleId} from user ${userId} by ${req.user?.email || "system"}`
      );

      res.json({
        success: true,
        message: "Role removed successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserRole(req, res, next) {
    try {
      const { roleId, fullName, roleUserId, status } = req.body;
      const organizationId = req.user?.organizationId;
      logger.info(
        `Updating user fullName: ${fullName} role: ${roleId} for user ${roleUserId} by ${req.user?.email || "system"} in organization ${organizationId}`
      );

      if (!roleUserId) {
        throw new ValidationError("Role User ID is required");
      }

      if (!roleId) {
        throw new ValidationError("Role ID is required");
      }

      if (!organizationId) {
        throw new ValidationError(
          "Organization ID not found in authentication token"
        );
      }

      if (req.user?.userId === roleUserId && req.user?.isCompanyAdmin) {
        throw new ValidationError(
          "Administrators cannot change their own role"
        );
      }

      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      const user = await User.findOne({ userId: roleUserId });
      if (!user) {
        throw new NotFoundError("User not found");
      }
      logger.info(user, "user");
      const existingAssignment = await UserRole.findOne({
        userId: roleUserId,
      });

      let assignment;
      let actionDescription;

      if (existingAssignment) {
        const updateData = {
          roleId,
          updatedAt: new Date(),
          status: status || "pending",
          metadata: {
            ...existingAssignment.metadata,
            lastModifiedBy: req.user?.userId,
            lastModifiedAt: new Date(),
            organizationId,
          },
        };

        if (fullName !== undefined) {
          updateData["metadata.fullName"] = fullName;
        }

        assignment = await UserRole.findByIdAndUpdate(
          existingAssignment._id,
          { $set: updateData },
          { new: true, runValidators: true }
        );
      } else {
        const newAssignmentData = {
          userId: roleUserId,
          roleId,
          assignedBy: req.user?.userId,
          assignedAt: new Date(),

          scope: "global",
          scopeId: null,
          status: status || "pending",
          metadata: {
            source: "manual",
            fullName: fullName || "Unknown",
            assignedBy: req.user?.userId,
            organizationId,
          },
        };

        assignment = await UserRole.create(newAssignmentData);
        actionDescription = "assigned";
      }

      if (fullName !== undefined) {
        user.fullName = fullName;
        await user.save();
        logger.info(
          `User fullName updated: ${fullName} for ${user.fullName} user ${roleUserId} ${user}`
        );
        logger.info(
          `User fullName updated: ${fullName} for user ${roleUserId} by ${req.user?.email || "system"} in organization ${organizationId}`
        );
      }

      await this.updateUserPermissions(user, role, status, fullName);

      logger.info(
        `User role ${actionDescription}: ${roleId} for user ${roleUserId} by ${req.user?.email || "system"} in organization ${organizationId}`
      );

      res.json({
        success: true,
        message: "User role updated successfully",
        data: { assignment, user },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserRoles(req, res, next) {
    try {
      const { userId } = req.params;
      const {
        scope = null,
        scopeId = null,
        includeExpired = false,
        page = 1,
        limit = 10,
      } = req.query;

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { assignedAt: -1 },
      };

      const roles = await UserRole.getUserRoles(
        userId,
        scope,
        scopeId,
        options
      );

      const filteredRoles =
        includeExpired === "true"
          ? roles.docs
          : roles.docs.filter((ur) => ur.isValid);

      res.json({
        success: true,
        data: {
          userId,
          scope,
          scopeId,
          userRoles: {
            ...roles,
            docs: filteredRoles,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUsersWithRole(req, res, next) {
    try {
      const { roleId } = req.params;
      const {
        page = 1,
        limit = 10,
        scope,
        scopeId,
        includeExpired = false,
      } = req.query;

      const role = await Role.findOne({ roleId });
      if (!role) {
        throw new NotFoundError("Role not found");
      }

      let query = { roleId, isActive: true };

      if (scope) {
        query.scope = scope;
        if (scopeId) {
          query.scopeId = scopeId;
        }
      }

      if (includeExpired !== "true") {
        query.$or = [
          { expiresAt: { $exists: false } },
          { expiresAt: null },
          { expiresAt: { $gt: new Date() } },
        ];
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        populate: [{ path: "assignedBy", select: "fullName email" }],
        sort: { assignedAt: -1 },
      };

      const assignments = await UserRole.paginate(query, options);

      res.json({
        success: true,
        data: {
          role: {
            _id: role._id,
            name: role.name,
          },
          assignments,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async checkUserRole(req, res, next) {
    try {
      const { userId, roleName } = req.params;
      const { scope = "global", scopeId = null } = req.query;

      const hasRole = await UserRole.hasRole(userId, roleName, scope, scopeId);

      res.json({
        success: true,
        data: {
          userId,
          roleName,
          scope,
          scopeId,
          hasRole,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserPermissions(req, res, next) {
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

  async extendRoleAssignment(req, res, next) {
    try {
      const { assignmentId } = req.params;
      const { expiresAt } = req.body;

      if (!expiresAt) {
        throw new ValidationError("New expiration date is required");
      }

      const assignment = await UserRole.findById(assignmentId);
      if (!assignment) {
        throw new NotFoundError("Role assignment not found");
      }

      const newExpirationDate = new Date(expiresAt);
      if (newExpirationDate <= new Date()) {
        throw new ValidationError("Expiration date must be in the future");
      }

      await assignment.extend(newExpirationDate);

      logger.info(
        `Role assignment extended: ${assignmentId} until ${newExpirationDate}`
      );

      res.json({
        success: true,
        message: "Role assignment extended successfully",
        data: { assignment },
      });
    } catch (error) {
      next(error);
    }
  }

  async revokeRoleAssignment(req, res, next) {
    try {
      const { assignmentId } = req.params;
      const { reason } = req.body;

      const assignment = await UserRole.findById(assignmentId);
      if (!assignment) {
        throw new NotFoundError("Role assignment not found");
      }

      assignment.metadata = {
        ...assignment.metadata,
        revokedReason: reason || "Manual revocation",
      };

      await assignment.revoke(req.user?.userId);

      logger.info(
        `Role assignment revoked: ${assignmentId} by ${req.user?.email || "system"}`
      );

      res.json({
        success: true,
        message: "Role assignment revoked successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkAssignRoles(req, res, next) {
    try {
      const { assignments } = req.body;

      if (!Array.isArray(assignments) || assignments.length === 0) {
        throw new ValidationError("Assignments array is required");
      }

      if (assignments.length > 50) {
        throw new ValidationError("Cannot assign more than 50 roles at once");
      }

      const results = [];
      const errors = [];

      for (let i = 0; i < assignments.length; i++) {
        try {
          const {
            userId,
            roleId,
            scope,
            scopeId,
            expiresAt,
            conditions,
            metadata,
          } = assignments[i];

          const options = {
            scope: scope || "global",
            scopeId,
            expiresAt: expiresAt ? new Date(expiresAt) : null,
            conditions: conditions || {},
            metadata: metadata || {},
          };

          const assignment = await this.rbacService.assignRole(
            userId,
            roleId,
            req.user?.userId,
            options
          );

          results.push(assignment);
        } catch (error) {
          errors.push({
            index: i,
            assignment: assignments[i],
            error: error.message,
          });
        }
      }

      logger.info(
        `Bulk role assignment: ${results.length} assigned, ${errors.length} failed`
      );

      res.json({
        success: true,
        message: "Bulk role assignment completed",
        data: {
          assigned: results,
          errors,
          summary: {
            total: assignments.length,
            assigned: results.length,
            failed: errors.length,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserRoleHistory(req, res, next) {
    try {
      const { userId } = req.params;
      const { page = 1, limit = 20, startDate, endDate } = req.query;

      let query = { userId };

      if (startDate || endDate) {
        query.assignedAt = {};
        if (startDate) {
          query.assignedAt.$gte = new Date(startDate);
        }
        if (endDate) {
          query.assignedAt.$lte = new Date(endDate);
        }
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        populate: [
          {
            path: "roleId",
            select: "name level",
          },
          {
            path: "assignedBy",
            select: "fullName email",
          },
        ],
        sort: { assignedAt: -1 },
      };

      const history = await UserRole.paginate(query, options);

      res.json({
        success: true,
        data: {
          userId,
          history,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getExpiringRoleAssignments(req, res, next) {
    try {
      const { days = 7 } = req.query;
      const expirationDate = new Date();
      expirationDate.setDate(expirationDate.getDate() + parseInt(days));

      const assignments = await UserRole.find({
        isActive: true,
        expiresAt: {
          $exists: true,
          $lte: expirationDate,
          $gt: new Date(),
        },
      })
        .sort({ expiresAt: 1 })
        .lean();

      // Manually populate Role data
      if (assignments.length > 0) {
        const roleIds = [...new Set(assignments.map((a) => a.roleId))];

        const roles = await Role.find({ roleId: { $in: roleIds } })
          .select("roleId name")
          .lean();

        const roleMap = {};
        roles.forEach((role) => {
          roleMap[role.roleId] = role;
        });

        assignments.forEach((assignment) => {
          assignment.roleId = roleMap[assignment.roleId] || null;
        });
      }

      res.json({
        success: true,
        data: {
          expiringIn: `${days} days`,
          assignments,
          count: assignments.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserPermissions(user, role, status, fullName) {
    try {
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

      const uniquePermissionIds = [...new Set(allPermissions)];

      const permissionDocs = await Permission.find({
        permissionId: { $in: uniquePermissionIds },
        isActive: true,
      });

      console.log("Updating user permissions:", {
        userId: user.userId,
        roleId: role.roleId,
        permissions: uniquePermissionIds,
        status,
      });

      const permissionNames = permissionDocs.map(
        (permission) => permission.name
      );

      const uniquePermissions = new Set([...permissionNames]);

      user.permissions = Array.from(uniquePermissions);

      user.roles = role.name;
      user.fullName = fullName;

      user.status = status || "active";
      user.isActive = true;

      await user.save();

      await User.findOne({ userId: user.userId });
    } catch (error) {
      logger.error("Failed to update user permissions:", error);
      console.error("Error details:", error);
    }
  }

  async removeUserPermissions(user, role) {
    try {
      // Manually get permissions for the role
      let rolePermissions = [];
      if (role.permissions && role.permissions.length > 0) {
        const permissions = await Permission.find({
          permissionId: { $in: role.permissions },
        }).lean();
        rolePermissions = permissions;
      }

      const permissionNames = rolePermissions.map((permission) => {
        if (typeof permission === "object" && permission.name) {
          return permission.name;
        }
        return permission;
      });

      const existingPermissions = user.permissions || [];

      const updatedPermissions = existingPermissions.filter(
        (permission) => !permissionNames.includes(permission)
      );

      user.permissions = updatedPermissions;
      await user.save();

      logger.info(
        `User permissions updated: ${permissionNames.length} permissions removed for user ${user.userId}. Permissions: ${permissionNames.join(", ")}`
      );
    } catch (error) {
      logger.error("Failed to remove user permissions:", error);
    }
  }
}

module.exports = UserRoleController;
