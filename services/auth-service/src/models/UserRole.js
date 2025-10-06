const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const userRoleSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: [true, "User ID is required"],
    },
    roleId: {
      type: String,
      required: [true, "Role ID is required"],
    },
    assignedBy: {
      type: String,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["pending", "active", "inactive", "onboarding"],
      default: "pending",
    },
    expiresAt: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    scope: {
      type: String,
      enum: ["global", "project", "organization", "department"],
      default: "global",
    },
    scopeId: {
      type: String,
      sparse: true,
    },
    scopeDetails: {
      type: mongoose.Schema.Types.Mixed,
    },
    conditions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    metadata: {
      reason: String,
      notes: String,
      source: {
        type: String,
        enum: ["manual", "automatic", "imported", "inherited"],
        default: "manual",
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
  }
);

// Compound indexes
userRoleSchema.index(
  { userId: 1, roleId: 1, scope: 1, scopeId: 1 },
  { unique: true }
);
userRoleSchema.index({ userId: 1 });
userRoleSchema.index({ roleId: 1 });
userRoleSchema.index({ expiresAt: 1 });
userRoleSchema.index({ isActive: 1 });
userRoleSchema.index({ scope: 1, scopeId: 1 });

// Virtual for checking if assignment is expired
userRoleSchema.virtual("isExpired").get(function () {
  return this.expiresAt && this.expiresAt < new Date();
});

// Virtual for checking if assignment is valid
userRoleSchema.virtual("isValid").get(function () {
  return this.isActive && !this.isExpired;
});

// Methods
userRoleSchema.methods.extend = async function (expiresAt) {
  this.expiresAt = expiresAt;
  return this.save();
};

userRoleSchema.methods.activate = async function () {
  this.isActive = true;
  return this.save();
};

userRoleSchema.methods.deactivate = async function () {
  this.isActive = false;
  return this.save();
};

userRoleSchema.methods.updateScope = async function (
  scope,
  scopeId = null,
  scopeDetails = null
) {
  this.scope = scope;
  this.scopeId = scopeId;
  if (scopeDetails) {
    this.scopeDetails = scopeDetails;
  }
  return this.save();
};

// Static methods
userRoleSchema.statics.findActiveRolesByUserId = async function (userId) {
  const userRoles = await this.find({
    userId,
    isActive: true,
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: null },
      { expiresAt: { $gt: new Date() } },
    ],
  }).lean();

  // Manually populate Role data
  if (userRoles.length > 0) {
    const Role = mongoose.model("Role");
    const roleIds = [...new Set(userRoles.map((ur) => ur.roleId))];

    const roles = await Role.find({ roleId: { $in: roleIds } }).lean();

    const roleMap = {};
    roles.forEach((role) => {
      roleMap[role.roleId] = role;
    });

    userRoles.forEach((userRole) => {
      userRole.roleId = roleMap[userRole.roleId] || null;
    });
  }

  return userRoles;
};

userRoleSchema.statics.findRolesByScope = async function (
  scope,
  scopeId = null
) {
  const query = { scope, isActive: true };
  if (scopeId) {
    query.scopeId = scopeId;
  }
  const userRoles = await this.find(query).lean();

  // Manually populate Role data
  if (userRoles.length > 0) {
    const Role = mongoose.model("Role");
    const roleIds = [...new Set(userRoles.map((ur) => ur.roleId))];

    const roles = await Role.find({ roleId: { $in: roleIds } }).lean();

    const roleMap = {};
    roles.forEach((role) => {
      roleMap[role.roleId] = role;
    });

    userRoles.forEach((userRole) => {
      userRole.roleId = roleMap[userRole.roleId] || null;
    });
  }

  return userRoles;
};

userRoleSchema.statics.assignRole = async function (
  userId,
  roleId,
  assignedBy,
  options = {}
) {
  const {
    scope = "global",
    scopeId = null,
    expiresAt = null,
    metadata = {},
    conditions = {},
  } = options;

  // Check if assignment already exists
  const existingAssignment = await this.findOne({
    userId,
    roleId,
    scope,
    scopeId,
  });

  if (existingAssignment) {
    if (existingAssignment.isActive) {
      throw new Error("Role assignment already exists and is active");
    } else {
      // Reactivate existing assignment
      existingAssignment.isActive = true;
      existingAssignment.assignedBy = assignedBy;
      existingAssignment.assignedAt = new Date();
      existingAssignment.expiresAt = expiresAt;
      existingAssignment.metadata = {
        ...existingAssignment.metadata,
        ...metadata,
      };
      existingAssignment.conditions = conditions;
      return existingAssignment.save();
    }
  }

  // Create new assignment
  const assignment = new this({
    userId,
    roleId,
    assignedBy,
    scope,
    scopeId,
    expiresAt,
    metadata,
    conditions,
  });

  return assignment.save();
};

userRoleSchema.statics.revokeRole = async function (
  userId,
  roleId,
  revokedBy,
  scope = "global",
  scopeId = null
) {
  const assignment = await this.findOne({
    userId,
    roleId,
    scope,
    scopeId,
    isActive: true,
  });

  if (!assignment) {
    throw new Error("Role assignment not found or already inactive");
  }

  assignment.isActive = false;
  assignment.metadata = {
    ...assignment.metadata,
    revokedBy,
    revokedAt: new Date(),
  };

  return assignment.save();
};

userRoleSchema.statics.getUsersWithRole = function (roleId, scope = null) {
  const query = { roleId, isActive: true };
  if (scope) {
    query.scope = scope;
  }
  return this.find(query).populate("userId");
};

userRoleSchema.statics.cleanupExpiredRoles = async function () {
  const expiredRoles = await this.updateMany(
    {
      isActive: true,
      expiresAt: { $lt: new Date() },
    },
    {
      isActive: false,
      "metadata.expiredAt": new Date(),
      "metadata.expiredBy": "system",
    }
  );

  return expiredRoles;
};

userRoleSchema.statics.getRoleAssignmentStats = function () {
  return this.aggregate([
    {
      $group: {
        _id: "$roleId",
        totalAssignments: { $sum: 1 },
        activeAssignments: {
          $sum: {
            $cond: [{ $eq: ["$isActive", true] }, 1, 0],
          },
        },
        expiredAssignments: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ["$expiresAt", null] },
                  { $lt: ["$expiresAt", new Date()] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: "roles",
        localField: "_id",
        foreignField: "_id",
        as: "role",
      },
    },
    {
      $unwind: "$role",
    },
    {
      $project: {
        roleName: "$role.name",
        totalAssignments: 1,
        activeAssignments: 1,
        expiredAssignments: 1,
      },
    },
  ]);
};

// Add pagination plugin
userRoleSchema.plugin(mongoosePaginate);

// Pre-save middleware for validation
userRoleSchema.pre("save", function (next) {
  // Ensure expiresAt is in the future if set
  if (this.expiresAt && this.expiresAt <= new Date()) {
    this.isActive = false;
  }

  next();
});

userRoleSchema.statics.getUserRoles = async function (userId, options = {}) {
  try {
    // Build query
    const query = {
      userId,
      isActive: true,
      $or: [
        { expiresAt: { $exists: false } },
        { expiresAt: null },
        { expiresAt: { $gt: new Date() } },
      ],
    };

    // If options contains pagination parameters, return paginated results
    if (options.page || options.limit) {
      const paginationOptions = {
        page: parseInt(options.page) || 1,
        limit: parseInt(options.limit) || 10,
        sort: options.sort || { assignedAt: -1 },
      };

      const result = await this.paginate(query, paginationOptions);

      // Manually populate Role data since we're using a string reference
      if (result.docs.length > 0) {
        const Role = mongoose.model("Role");
        const roleIds = [...new Set(result.docs.map((ur) => ur.roleId))];

        const roles = await Role.find({ roleId: { $in: roleIds } }).lean();

        // Manually populate permissions for each role
        if (roles.length > 0) {
          const Permission = mongoose.model("Permission");
          const allPermissionIds = roles.reduce((acc, role) => {
            if (role.permissions && role.permissions.length > 0) {
              acc.push(...role.permissions);
            }
            return acc;
          }, []);

          const uniquePermissionIds = [...new Set(allPermissionIds)];

          if (uniquePermissionIds.length > 0) {
            const permissions = await Permission.find({
              permissionId: { $in: uniquePermissionIds },
            }).lean();

            const permissionMap = {};
            permissions.forEach((permission) => {
              permissionMap[permission.permissionId] = permission;
            });

            // Populate permissions for each role
            roles.forEach((role) => {
              if (role.permissions && role.permissions.length > 0) {
                role.permissions = role.permissions.map((permissionId) => {
                  return permissionMap[permissionId] || permissionId;
                });
              }
            });
          }
        }

        const roleMap = {};
        roles.forEach((role) => {
          roleMap[role.roleId] = role;
        });

        result.docs.forEach((userRole) => {
          userRole.roleId = roleMap[userRole.roleId] || null;
        });
      }

      return result;
    }

    console.log(
      "Fetching user roles with query:",
      this.find(query)
        .populate({
          path: "roleId",
          populate: {
            path: "permissions",
          },
        })
        .populate({
          path: "assignedBy",
          select: "fullName email",
        })
        .sort({ assignedAt: -1 })
        .lean()
    );

    // Default behavior: return array for iteration (used by RBAC service)
    const userRoles = await this.find(query).sort({ assignedAt: -1 }).lean();

    // Manually populate Role data since we're using a string reference
    if (userRoles.length > 0) {
      const Role = mongoose.model("Role");
      const roleIds = [...new Set(userRoles.map((ur) => ur.roleId))];

      const roles = await Role.find({ roleId: { $in: roleIds } }).lean();

      // Manually populate permissions for each role
      if (roles.length > 0) {
        const Permission = mongoose.model("Permission");
        const allPermissionIds = roles.reduce((acc, role) => {
          if (role.permissions && role.permissions.length > 0) {
            acc.push(...role.permissions);
          }
          return acc;
        }, []);

        const uniquePermissionIds = [...new Set(allPermissionIds)];

        if (uniquePermissionIds.length > 0) {
          const permissions = await Permission.find({
            permissionId: { $in: uniquePermissionIds },
          }).lean();

          const permissionMap = {};
          permissions.forEach((permission) => {
            permissionMap[permission.permissionId] = permission;
          });

          // Populate permissions for each role
          roles.forEach((role) => {
            if (role.permissions && role.permissions.length > 0) {
              role.permissions = role.permissions.map((permissionId) => {
                return permissionMap[permissionId] || permissionId;
              });
            }
          });
        }
      }

      const roleMap = {};
      roles.forEach((role) => {
        roleMap[role.roleId] = role;
      });

      userRoles.forEach((userRole) => {
        userRole.roleId = roleMap[userRole.roleId] || null;
      });
    }

    return userRoles;
  } catch (error) {
    throw error;
  }
};

module.exports = mongoose.model("UserRole", userRoleSchema);
