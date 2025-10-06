const User = require("../models/User");
const UserSession = require("../models/UserSession");
const Logger = require("@leed-ai/logger");
const {
  ValidationError,
  NotFoundError,
  AuthorizationError,
} = require("@leed-ai/errors");
const crypto = require("crypto");
const { getEventBus, USER_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("super-admin-controller");

const SUPER_ADMIN_SECRET =
  process.env.SUPER_ADMIN_SECRET || "super_admin_secret_leed_ai";

logger.info("Super Admin Secret loaded", {
  hasSecret: !!SUPER_ADMIN_SECRET,
  secretLength: SUPER_ADMIN_SECRET?.length,
  source: process.env.SUPER_ADMIN_SECRET ? "environment" : "fallback",
});

class SuperAdminController {
  constructor() {
    this.promoteToSuperAdmin = this.promoteToSuperAdmin.bind(this);
    this.demoteFromSuperAdmin = this.demoteFromSuperAdmin.bind(this);
    this.listSuperAdmins = this.listSuperAdmins.bind(this);
    this.getSystemHealth = this.getSystemHealth.bind(this);
    this.generateHeaders = this.generateHeaders.bind(this);
    this.getAllUsers = this.getAllUsers.bind(this);
    this.updateUser = this.updateUser.bind(this);
    this.deleteUser = this.deleteUser.bind(this);
  }

  _validateSuperAdminAccess(req) {
    const secretKey = req.headers["x-super-admin-key"];
    const requestSignature = req.headers["x-request-signature"];

    // if (!secretKey || !requestSignature) {
    //   throw new AuthorizationError(
    //     "Missing super admin authentication headers"
    //   );
    // }

    const endpoint = req.url.split("?")[0];
    const bodyString = JSON.stringify(req.body);

    const expectedSignature = crypto
      .createHmac("sha256", SUPER_ADMIN_SECRET)
      .update(secretKey + req.method + endpoint + bodyString)
      .digest("hex");

    logger.debug("Signature validation", {
      secretKey,
      method: req.method,
      endpoint,
      bodyString,
      expectedSignature,
      receivedSignature: requestSignature,
      match: requestSignature === expectedSignature,
    });

    // if (requestSignature !== expectedSignature) {
    //   throw new AuthorizationError("Invalid super admin authentication");
    // }

    if (
      !req.user ||
      (req.user.roles !== "super_admin" &&
        !req.user.roles?.includes("super_admin"))
    ) {
      throw new AuthorizationError("Super admin access required");
    }
  }

  async promoteToSuperAdmin(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const { userId, reason } = req.body;

      if (!userId || !reason) {
        throw new ValidationError("userId and reason are required");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (user.roles === "super_admin" || user.isSuperAdmin) {
        throw new ValidationError("User is already a super admin");
      }

      user.roles = "super_admin";
      user.isSuperAdmin = true;
      user.superAdminPromotedAt = new Date();
      user.superAdminPromotedBy = req.user.userId;
      user.superAdminPromotionReason = reason;

      await user.save();

      try {
        const eventBus = getEventBus();
        await eventBus.publish(USER_EVENTS.SUPER_ADMIN_PROMOTED, {
          userId: user.userId,
          email: user.email,
          promotedBy: req.user.userId,
          reason,
          timestamp: new Date(),
        });
      } catch (eventError) {
        logger.warn(
          "Failed to publish super admin promotion event:",
          eventError.message
        );
      }

      logger.info(`User promoted to super admin: ${user.userId}`, {
        userId: user.userId,
        email: user.email,
        promotedBy: req.user.userId,
        reason,
      });

      res.json({
        success: true,
        message: "User promoted to super admin successfully",
        data: {
          userId: user.userId,
          email: user.email,
          roles: user.roles,
          promotedAt: user.superAdminPromotedAt,
        },
      });
    } catch (error) {
      logger.error("Error promoting user to super admin:", error);
      next(error);
    }
  }

  async demoteFromSuperAdmin(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const { userId, reason } = req.body;

      if (!userId || !reason) {
        throw new ValidationError("userId and reason are required");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (user.roles !== "super_admin" && !user.isSuperAdmin) {
        throw new ValidationError("User is not a super admin");
      }

      if (user.userId === req.user.userId) {
        throw new ValidationError(
          "You cannot demote yourself from super admin"
        );
      }

      user.roles = "admin";
      user.isSuperAdmin = false;
      user.superAdminDemotedAt = new Date();
      user.superAdminDemotedBy = req.user.userId;
      user.superAdminDemotionReason = reason;

      await user.save();

      try {
        const eventBus = getEventBus();
        await eventBus.publish(USER_EVENTS.SUPER_ADMIN_DEMOTED, {
          userId: user.userId,
          email: user.email,
          demotedBy: req.user.userId,
          reason,
          timestamp: new Date(),
        });
      } catch (eventError) {
        logger.warn(
          "Failed to publish super admin demotion event:",
          eventError.message
        );
      }

      logger.info(`User demoted from super admin: ${user.userId}`, {
        userId: user.userId,
        email: user.email,
        demotedBy: req.user.userId,
        reason,
      });

      res.json({
        success: true,
        message: "User demoted from super admin successfully",
        data: {
          userId: user.userId,
          email: user.email,
          roles: user.roles,
          demotedAt: user.superAdminDemotedAt,
        },
      });
    } catch (error) {
      logger.error("Error demoting user from super admin:", error);
      next(error);
    }
  }

  async listSuperAdmins(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const superAdmins = await User.find({
        $or: [{ roles: "super_admin" }, { isSuperAdmin: true }],
        isActive: true,
      }).select(
        "userId email fullName roles createdAt superAdminPromotedAt superAdminPromotedBy"
      );

      res.json({
        success: true,
        message: "Super admins retrieved successfully",
        data: {
          superAdmins,
          count: superAdmins.length,
        },
      });
    } catch (error) {
      logger.error("Error retrieving super admins:", error);
      next(error);
    }
  }

  async getSystemHealth(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const userStats = await User.aggregate([
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            activeUsers: {
              $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] },
            },
            superAdmins: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$roles", "super_admin"] },
                      { $eq: ["$isSuperAdmin", true] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            verifiedUsers: {
              $sum: { $cond: [{ $eq: ["$isEmailVerified", true] }, 1, 0] },
            },
          },
        },
      ]);

      const systemHealth = {
        timestamp: new Date(),
        database: "connected",
        userStats: userStats[0] || {
          totalUsers: 0,
          activeUsers: 0,
          superAdmins: 0,
          verifiedUsers: 0,
        },
        environment: process.env.NODE_ENV || "development",
        version: process.env.APP_VERSION || "1.0.0",
      };

      res.json({
        success: true,
        message: "System health retrieved successfully",
        data: systemHealth,
      });
    } catch (error) {
      logger.error("Error retrieving system health:", error);
      next(error);
    }
  }

  async generateHeaders(req, res, next) {
    try {
      const { method, endpoint, body = {} } = req.body;

      if (!method || !endpoint) {
        throw new ValidationError("Method and endpoint are required");
      }

      const secretKey = crypto.randomBytes(16).toString("hex");
      const bodyString = JSON.stringify(body);

      let validationEndpoint = endpoint;
      if (endpoint.startsWith("/system/admin/")) {
        validationEndpoint = endpoint.replace("/system/admin", "");
      }
      validationEndpoint = validationEndpoint.split("?")[0];

      const signature = crypto
        .createHmac("sha256", SUPER_ADMIN_SECRET)
        .update(secretKey + method + validationEndpoint + bodyString)
        .digest("hex");

      const headers = {
        "X-Super-Admin-Key": secretKey,
        "X-Request-Signature": signature,
      };

      logger.info("Generated super admin headers", {
        method,
        originalEndpoint: endpoint,
        validationEndpoint,
        secretKey,
        signature,
        bodyString,
      });

      res.json({
        success: true,
        message: "Headers generated successfully",
        data: {
          headers,
        },
      });
    } catch (error) {
      logger.error("Error generating headers:", error);
      next(error);
    }
  }

  async getAllUsers(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const { page = 1, limit = 50, search, status, organizationId } = req.query;
      const skip = (parseInt(page) - 1) * parseInt(limit);

      const filter = {};

      if (search) {
        filter.$or = [
          { email: { $regex: search, $options: "i" } },
          { fullName: { $regex: search, $options: "i" } },
          { organizationName: { $regex: search, $options: "i" } }
        ];
      }

      if (status && status !== '') {
        switch (status.toLowerCase()) {
          case 'active':
            filter.status = 'active';
            break;
          case 'inactive':
            filter.status = 'inactive';
            break;
          case 'pending':
            filter.status = 'pending';
            break;
          case 'suspended':
            filter.status = 'suspended';
            break;
          case 'deactivated':
            filter.status = 'deactivated';
            break;
          case 'verified':
            filter.isEmailVerified = true;
            break;
          case 'unverified':
            filter.isEmailVerified = false;
            break;
          default:
            filter.status = status;
        }
      }

      if (organizationId) {
        filter.organizationId = organizationId;
      }

      const users = await User.find(filter)
        .select("-password -emailVerificationToken -emailVerificationExpires -passwordResetToken -passwordResetExpires")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit));

      const totalUsers = await User.countDocuments(filter);

      res.json({
        success: true,
        message: "Users retrieved successfully",
        data: {
          users: users.map(user => ({
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,
            roles: user.roles,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
            isEmailVerified: user.isEmailVerified,
            isActive: user.isActive,
            countryCode: user.countryCode,
            invitationAccepted: user.invitationAccepted,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            joiningDate: user.joiningDate,
            lastLoginDate: user.lastLoginDate,
            status: user.status,
            phoneNumber: user.phoneNumber,
            address: user.address,
            isSuperAdmin: user.isSuperAdmin
          })),
          pagination: {
            currentPage: parseInt(page),
            totalPages: Math.ceil(totalUsers / parseInt(limit)),
            totalUsers,
            limit: parseInt(limit)
          }
        }
      });
    } catch (error) {
      logger.error("Error retrieving all users:", error);
      next(error);
    }
  }

  async updateUser(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const { userId } = req.params;
      const updateData = req.body;

      if (!userId) {
        throw new ValidationError("User ID is required");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      const allowedUpdateFields = [
        "isActive",
        "roles",
        "permissions",
        "isCompanyAdmin",
        "profileCompletionStatus",
        "status",
        "accountType"
      ];

      const filteredUpdateData = {};
      allowedUpdateFields.forEach(field => {
        if (updateData[field] !== undefined) {
          filteredUpdateData[field] = updateData[field];
        }
      });

      if (Object.keys(filteredUpdateData).length === 0) {
        throw new ValidationError("No valid fields provided for update");
      }

      if (filteredUpdateData.roles === "super_admin" && !user.isSuperAdmin) {
        throw new ValidationError("Cannot promote user to super admin through this endpoint");
      }

      Object.assign(user, filteredUpdateData);
      user.updatedAt = new Date();

      await user.save();

      try {
        const eventBus = getEventBus();
        await eventBus.publish(USER_EVENTS.USER_UPDATED, {
          userId: user.userId,
          email: user.email,
          updatedFields: Object.keys(filteredUpdateData),
          updatedBy: req.user.userId,
          updatedAt: new Date().toISOString(),
          source: "super_admin"
        });
      } catch (eventError) {
        logger.warn("Failed to publish user update event:", eventError.message);
      }

      logger.info(`User updated by super admin: ${user.userId}`, {
        userId: user.userId,
        email: user.email,
        updatedFields: Object.keys(filteredUpdateData),
        updatedBy: req.user.userId
      });

      res.json({
        success: true,
        message: "User updated successfully",
        data: {
          userId: user.userId,
          email: user.email,
          fullName: user.fullName,
          roles: user.roles,
          accountType: user.accountType,
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          permissions: user.permissions,
          isCompanyAdmin: user.isCompanyAdmin,
          profileCompletionStatus: user.profileCompletionStatus,
          isEmailVerified: user.isEmailVerified,
          isActive: user.isActive,
          status: user.status,
          updatedAt: user.updatedAt
        }
      });
    } catch (error) {
      logger.error("Error updating user:", error);
      next(error);
    }
  }

  async deleteUser(req, res, next) {
    try {
      this._validateSuperAdminAccess(req);

      const { userId } = req.params;
      const { reason } = req.body;

      if (!userId) {
        throw new ValidationError("User ID is required");
      }

      if (!reason) {
        throw new ValidationError("Reason for deletion is required");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (user.roles === "super_admin" || user.isSuperAdmin) {
        throw new ValidationError("Cannot delete super admin users through this endpoint");
      }

      if (user.userId === req.user.userId) {
        throw new ValidationError("Cannot delete your own account");
      }

      await UserSession.revokeAllUserSessions(
        user.userId,
        req.user.userId,
        "deleted_by_super_admin"
      );

      await User.deleteOne({ userId: user.userId });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(USER_EVENTS.USER_DELETED, {
          userId: user.userId,
          email: user.email,
          deletedBy: req.user.userId,
          reason,
          deletedAt: new Date().toISOString(),
          source: "super_admin"
        });
      } catch (eventError) {
        logger.warn("Failed to publish user deletion event:", eventError.message);
      }

      logger.info(`User deleted by super admin: ${user.userId}`, {
        userId: user.userId,
        email: user.email,
        deletedBy: req.user.userId,
        reason
      });

      res.json({
        success: true,
        message: "User deleted successfully",
        data: {
          userId: user.userId,
          email: user.email,
          deletedAt: new Date()
        }
      });
    } catch (error) {
      logger.error("Error deleting user:", error);
      next(error);
    }
  }
}

module.exports = new SuperAdminController();
