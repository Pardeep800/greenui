const Logger = require("@leed-ai/logger");
const Role = require("../models/Role");
const Permission = require("../models/Permission");
const UserRole = require("../models/UserRole");

const logger = new Logger("rbac-startup");

const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";

const SYSTEM_PERMISSIONS = [
  {
    name: "create_users",

    resource: "users",
    action: "create",
    category: "user_management",
  },
  {
    name: "read_users",

    resource: "users",
    action: "read",
    category: "user_management",
  },
  {
    name: "update_users",

    resource: "users",
    action: "update",
    category: "user_management",
  },
  {
    name: "delete_users",

    resource: "users",
    action: "delete",
    category: "user_management",
  },

  {
    name: "read_organizations",

    resource: "organizations",
    action: "read",
    category: "system",
  },
  {
    name: "update_organizations",

    resource: "organizations",
    action: "update",
    category: "system",
  },

  {
    name: "create_projects",

    resource: "projects",
    action: "create",
    category: "project_management",
  },
  {
    name: "read_projects",

    resource: "projects",
    action: "read",
    category: "project_management",
  },
  {
    name: "update_projects",

    resource: "projects",
    action: "update",
    category: "project_management",
  },
  {
    name: "delete_projects",

    resource: "projects",
    action: "delete",
    category: "project_management",
  },

  {
    name: "read_dashboard",

    resource: "dashboard",
    action: "read",
    category: "project_management",
  },

  {
    name: "create_teams",

    resource: "teams",
    action: "create",
    category: "system",
  },
  {
    name: "read_teams",

    resource: "teams",
    action: "read",
    category: "system",
  },
  {
    name: "update_teams",

    resource: "teams",
    action: "update",
    category: "system",
  },
  {
    name: "delete_teams",

    resource: "teams",
    action: "delete",
    category: "system",
  },

  {
    name: "create_roles",

    resource: "roles",
    action: "create",
    category: "rbac",
  },
  {
    name: "read_roles",

    resource: "roles",
    action: "read",
    category: "rbac",
  },
  {
    name: "update_roles",

    resource: "roles",
    action: "update",
    category: "rbac",
  },
];

async function initializeRBAC() {
  try {
    logger.info("🚀 Initializing RBAC System...");

    validateEnvironment();

    const permissionStats = await initializePermissions();

    logger.info("✅ RBAC System initialized successfully", {
      permissions: permissionStats,
    });

    return {
      permissions: permissionStats,
    };
  } catch (error) {
    logger.error("❌ RBAC initialization failed:", error);
    throw error;
  }
}

async function initializePermissions() {
  try {
    logger.info("📋 Initializing system permissions...");

    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const permData of SYSTEM_PERMISSIONS) {
      const existingPermission = await Permission.findOne({
        name: permData.name,
      });

      if (existingPermission) {
        let hasChanges = false;
        const updates = {};

        if (existingPermission.description !== permData.description) {
          updates.description = permData.description;
          hasChanges = true;
        }

        if (hasChanges) {
          await Permission.updateOne(
            { permissionId: existingPermission.permissionId },
            updates
          );
          updated++;
          logger.debug(`Updated permission: ${permData.name}`);
        } else {
          skipped++;
        }
      } else {
        await Permission.create({
          ...permData,
          userId: SYSTEM_USER_ID,
          isSystem: true,
        });
        created++;
        logger.debug(`Created permission: ${permData.name}`);
      }
    }

    const stats = {
      created,
      updated,
      skipped,
      total: SYSTEM_PERMISSIONS.length,
    };
    logger.info(`📋 Permissions initialization completed:`, stats);
    return stats;
  } catch (error) {
    logger.error("❌ Permission initialization failed:", error);
    throw error;
  }
}

async function initializeRBACGraceful() {
  try {
    return await initializeRBAC();
  } catch (error) {
    logger.warn(
      "RBAC initialization failed, continuing without RBAC:",
      error.message
    );
    return {
      permissions: { created: 0, updated: 0, skipped: 0, total: 0 },
      roles: { created: 0, updated: 0, skipped: 0, total: 0 },
    };
  }
}

async function updateRBAC() {
  try {
    logger.info("🔄 Updating RBAC System...");

    const permissionStats = await initializePermissions();

    const updatedPermissions =
      permissionStats.created + permissionStats.updated;

    logger.info(
      `✅ RBAC update completed. Updated ${updatedPermissions} permissions`
    );
    return {
      updatedPermissions,
      stats: { permissions: permissionStats },
    };
  } catch (error) {
    logger.error("❌ RBAC update failed:", error);
    throw error;
  }
}

async function verifyRBAC() {
  try {
    logger.info("🔍 Verifying RBAC System Integrity...");

    validateEnvironment();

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
    }

    const rolesWithInvalidPermissions = await Role.find({
      isActive: true,
    }).populate({
      path: "permissions",
      foreignField: "permissionId",
      localField: "permissions",
    });
    let cleanedRoles = 0;

    for (const role of rolesWithInvalidPermissions) {
      const validPermissions = role.permissions.filter((p) => p && p.isActive);

      if (validPermissions.length !== role.permissions.length) {
        role.permissions = validPermissions.map((p) => p.permissionId);
        await role.save();
        cleanedRoles++;
      }
    }

    const verificationResult = {
      orphanedAssignments: invalidAssignments.length,
      cleanedRoles,
      totalRoles: await Role.countDocuments({ isActive: true }),
      totalPermissions: await Permission.countDocuments({ isActive: true }),
      totalUserRoles: await UserRole.countDocuments({ isActive: true }),
    };

    logger.info("✅ RBAC verification completed:", verificationResult);
    return verificationResult;
  } catch (error) {
    logger.error("❌ RBAC verification failed:", error);
    throw error;
  }
}

async function cleanupRBAC() {
  try {
    logger.info("🧹 Cleaning up RBAC System...");

    const orphanedResult = await UserRole.updateMany(
      {
        isActive: true,
        $or: [{ roleId: { $exists: false } }, { roleId: null }],
      },
      {
        isActive: false,
        "metadata.orphaned": true,
        "metadata.cleanedAt": new Date(),
      }
    );

    const expiredResult = await UserRole.updateMany(
      {
        isActive: true,
        expiresAt: { $lt: new Date() },
      },
      {
        isActive: false,
        "metadata.expired": true,
        "metadata.cleanedAt": new Date(),
      }
    );

    let cleanedRoles = 0;
    
    if (process.env.ENABLE_AUTOMATIC_PERMISSION_CLEANUP === 'true') {
      const permissionResult = await cleanupRolePermissions();
      cleanedRoles = permissionResult.cleanedRoles;
    } else {
      logger.info("⚠️ Automatic permission cleanup is disabled. Set ENABLE_AUTOMATIC_PERMISSION_CLEANUP=true to enable.");
    }

    const result = {
      orphanedAssignments: orphanedResult.modifiedCount,
      expiredAssignments: expiredResult.modifiedCount,
      cleanedRoles,
    };

    logger.info("✅ RBAC cleanup completed:", result);
    return result;
  } catch (error) {
    logger.error("❌ RBAC cleanup failed:", error);
    throw error;
  }
}

async function cleanupRolePermissions() {
  try {
    logger.info("🧹 Cleaning up Role Permissions...");

    const allRoles = await Role.find({ isActive: true }).populate({
      path: "permissions",
      foreignField: "permissionId",
      localField: "permissions",
    });
    let cleanedRoles = 0;

    for (const role of allRoles) {
      const validPermissions = role.permissions.filter((p) => p && p.isActive);

      if (validPermissions.length !== role.permissions.length) {
        role.permissions = validPermissions.map((p) => p.permissionId);
        await role.save();
        cleanedRoles++;
        logger.debug(`Cleaned permissions for role: ${role.name}`);
      }
    }

    logger.info(`✅ Role permissions cleanup completed: ${cleanedRoles} roles cleaned`);
    return { cleanedRoles };
  } catch (error) {
    logger.error("❌ Role permissions cleanup failed:", error);
    throw error;
  }
}

function validateEnvironment() {
  const requiredEnvVars = ["MONGODB_URI"];
  const missingVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(", ")}`
    );
  }
}

module.exports = {
  initializeRBAC,
  initializeRBACGraceful,
  updateRBAC,
  initializePermissions,
  verifyRBAC,
  cleanupRBAC,
  cleanupRolePermissions,
  SYSTEM_PERMISSIONS,
  SYSTEM_USER_ID,
};
