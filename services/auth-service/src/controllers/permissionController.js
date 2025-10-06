const Logger = require("@leed-ai/logger");
const {
  NotFoundError,
  ValidationError,
  AuthorizationError,
} = require("@leed-ai/errors");
const RBACService = require("../services/rbacService");
const Permission = require("../models/Permission");

const logger = new Logger("permission-controller");

class PermissionController {
  constructor() {
    this.rbacService = new RBACService();

    this.getPermissions = this.getPermissions.bind(this);
    this.getPermissionById = this.getPermissionById.bind(this);
    this.createPermission = this.createPermission.bind(this);
    this.updatePermission = this.updatePermission.bind(this);
    this.deletePermission = this.deletePermission.bind(this);
    this.getPermissionsByCategory = this.getPermissionsByCategory.bind(this);
    this.getPermissionsByResource = this.getPermissionsByResource.bind(this);
    this.getCategories = this.getCategories.bind(this);
    this.getResources = this.getResources.bind(this);
    this.searchPermissions = this.searchPermissions.bind(this);
    this.bulkCreatePermissions = this.bulkCreatePermissions.bind(this);
  }

  async getPermissions(req, res, next) {
    try {
      const {
        page = 1,
        limit = 10,
        category,
        resource,
        action,
        search,
        includeSystem = true,
      } = req.query;

      const filter = {};

      if (category) {
        filter.category = category;
      }

      if (resource) {
        filter.resource = resource;
      }

      if (action) {
        filter.action = action;
      }

      if (search) {
        filter.$or = [
          { name: new RegExp(search, "i") },

          { description: new RegExp(search, "i") },
          { resource: new RegExp(search, "i") },
          { action: new RegExp(search, "i") },
        ];
      }

      if (includeSystem !== "true") {
        filter.isSystem = false;
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        category,
      };

      const result = await this.rbacService.getPermissions(filter, options);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getPermissionsDropdown(req, res, next) {
    try {
      const permissions = await Permission.find()
        .select("name resource action category permissionId")
        .sort({ name: 1 });
      const valueLabel = permissions.map((p) => ({
        value: p.permissionId,
        label: p.name,
        action: p.action,
      }));
      res.json({
        success: true,
        data: {
          permissions: valueLabel,
          count: valueLabel.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPermissionById(req, res, next) {
    try {
      const { permissionId } = req.params;

      const permission = await Permission.findById(permissionId);
      if (!permission) {
        throw new NotFoundError("Permission not found");
      }

      res.json({
        success: true,
        data: { permission },
      });
    } catch (error) {
      next(error);
    }
  }

  async createPermission(req, res, next) {
    try {
      const {
        name,

        description,

        action,
      } = req.body;

      const permissionData = {
        name,
        description,
        action: action.toLowerCase(),
        createdBy: req.user?.userId,
      };

      const permission =
        await this.rbacService.createPermission(permissionData);

      logger.info(
        `Permission created: ${permission.name} by ${req.user?.email || "system"}`
      );

      res.status(201).json({
        success: true,
        message: "Permission created successfully",
        data: { permission },
      });
    } catch (error) {
      next(error);
    }
  }

  async updatePermission(req, res, next) {
    try {
      const { permissionId } = req.params;
      const updateData = { ...req.body };

      const permission = await Permission.findById(permissionId);
      if (!permission) {
        throw new NotFoundError("Permission not found");
      }

      if (permission.isSystem) {
        const allowedFields = ["description", "documentation"];
        updateData = Object.keys(updateData)
          .filter((key) => allowedFields.includes(key))
          .reduce((obj, key) => {
            obj[key] = updateData[key];
            return obj;
          }, {});

        if (Object.keys(updateData).length === 0) {
          throw new AuthorizationError(
            "Cannot modify system permission properties"
          );
        }
      }

      updateData.updatedBy = req.user?.userId;

      Object.assign(permission, updateData);
      await permission.save();

      logger.info(
        `Permission updated: ${permission.name} by ${req.user?.email || "system"}`
      );

      res.json({
        success: true,
        message: "Permission updated successfully",
        data: { permission },
      });
    } catch (error) {
      next(error);
    }
  }

  async deletePermission(req, res, next) {
    try {
      const { permissionId } = req.params;

      const permission = await Permission.findById(permissionId);
      if (!permission) {
        throw new NotFoundError("Permission not found");
      }

      if (permission.isSystem) {
        throw new AuthorizationError("Cannot delete system permissions");
      }

      const Role = require("../models/Role");
      const assignedRoles = await Role.countDocuments({
        permissions: permissionId,
      });

      if (assignedRoles > 0) {
        throw new ValidationError(
          "Cannot delete permission that is assigned to roles"
        );
      }

      await Permission.findByIdAndDelete(permissionId);

      logger.info(
        `Permission deleted: ${permission.name} by ${req.user?.email || "system"}`
      );

      res.json({
        success: true,
        message: "Permission deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getPermissionsByCategory(req, res, next) {
    try {
      const { category } = req.params;
      const { includeSystem = true } = req.query;

      const filter = {
        category,
      };

      if (includeSystem !== "true") {
        filter.isSystem = false;
      }

      const permissions = await Permission.find(filter).sort({ name: 1 });

      res.json({
        success: true,
        data: {
          category,
          permissions,
          count: permissions.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPermissionsByResource(req, res, next) {
    try {
      const { resource } = req.params;
      const { includeSystem = true } = req.query;

      const filter = {
        resource: resource.toLowerCase(),
      };

      if (includeSystem !== "true") {
        filter.isSystem = false;
      }

      const permissions = await Permission.find(filter).sort({ action: 1 });

      res.json({
        success: true,
        data: {
          resource,
          permissions,
          count: permissions.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getCategories(req, res, next) {
    try {
      const categories = await Permission.aggregate([
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
            permissions: {
              $push: {
                _id: "$_id",
                name: "$name",
                resource: "$resource",
                action: "$action",
              },
            },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            category: "$_id",
            count: 1,
            permissions: 1,
            _id: 0,
          },
        },
      ]);

      res.json({
        success: true,
        data: {
          categories,
          totalCategories: categories.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getResources(req, res, next) {
    try {
      const resources = await Permission.aggregate([
        {
          $group: {
            _id: "$resource",
            count: { $sum: 1 },
            actions: { $addToSet: "$action" },
            categories: { $addToSet: "$category" },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            resource: "$_id",
            count: 1,
            actions: 1,
            categories: 1,
            _id: 0,
          },
        },
      ]);

      res.json({
        success: true,
        data: {
          resources,
          totalResources: resources.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async searchPermissions(req, res, next) {
    try {
      const { q: query, limit = 20 } = req.query;

      if (!query || query.length < 2) {
        throw new ValidationError("Search query must be at least 2 characters");
      }

      const permissions = await Permission.searchPermissions(query)
        .limit(parseInt(limit))
        .select("name resource action category description");

      res.json({
        success: true,
        data: {
          query,
          permissions,
          count: permissions.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkCreatePermissions(req, res, next) {
    try {
      const { permissions } = req.body;

      if (!Array.isArray(permissions) || permissions.length === 0) {
        throw new ValidationError("Permissions array is required");
      }

      if (permissions.length > 100) {
        throw new ValidationError(
          "Cannot create more than 100 permissions at once"
        );
      }

      const results = [];
      const errors = [];

      for (let i = 0; i < permissions.length; i++) {
        try {
          const permissionData = {
            ...permissions[i],
            createdBy: req.user?.userId,
          };

          const permission =
            await this.rbacService.createPermission(permissionData);
          results.push(permission);
        } catch (error) {
          errors.push({
            index: i,
            permission: permissions[i],
            error: error.message,
          });
        }
      }

      logger.info(
        `Bulk permission creation: ${results.length} created, ${errors.length} failed`
      );

      res.json({
        success: true,
        message: `Bulk permission creation completed`,
        data: {
          created: results,
          errors,
          summary: {
            total: permissions.length,
            created: results.length,
            failed: errors.length,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // delete completely
  async deleteAllPermissions(req, res, next) {
    try {
      const result = await Permission.deleteMany();

      logger.info(
        `All permissions deleted: ${result.deletedCount} permissions`
      );

      res.json({
        success: true,
        message: "All permissions deleted successfully",
        data: { deletedCount: result.deletedCount },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PermissionController;
