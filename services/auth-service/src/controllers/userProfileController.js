const User = require("../models/User");
const Organization = require("../models/Organization");
const UserRole = require("../models/UserRole");
const Role = require("../models/Role");
const {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
} = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");
const { getEventBus } = require("@leed-ai/event-bus");
const { USER_EVENTS } = require("@leed-ai/event-bus");
const { generateTempPassword } = require("@leed-ai/utils");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const profilePhotoService = require("../services/profilePhotoService");

const logger = new Logger("user-profile-controller");

class UserProfileController {
  async createProfile(req, res, next) {
    try {
      const {
        email,
        fullName,

        accountType,

        organizationName,
        jobTitle,
        department,
        roles,
        permissions = [],
        isCompanyAdmin = false,
        createdBy,
      } = req.body;

      const organizationId = req.user.organizationId || req.body.organizationId;

      const userDatad = req.user;

      const existingUser = await User.findByEmail(email);
      if (existingUser) {
        throw new ValidationError("User with this email already exists");
      }

      const tempPassword = generateTempPassword();
      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(tempPassword, saltRounds);

      const userData = {
        email,
        fullName,

        password: hashedPassword,
        accountType: userDatad?.accountType || "freemium",
        organizationId,
        organizationName,
        jobTitle,
        department,
        roles,
        permissions,
        isCompanyAdmin,
        profileCompletionStatus: "incomplete",
      };

      const user = new User(userData);
      await user.save();

      if (organizationId) {
        try {
          const organization = await Organization.findOne({
            $or: [{ organizationId: organizationId }],
          });
          if (organization) {
            await organization.addUser(user._id);
          }
        } catch (error) {
          logger.warn("Failed to update organization user count:", error);
          throw new ValidationError("Failed to update organization user count");
        }
      } else {
        logger.warn("No organizationId provided, skipping organization update");
        throw new ValidationError(
          "No organizationId provided, skipping organization update"
        );
      }

      try {
        const eventBus = getEventBus();

        await eventBus.publish(
          USER_EVENTS.USER_CREATED,
          {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,

            accountType: user.accountType,
            organizationId: user.organizationId,
            isCompanyAdmin: user.isCompanyAdmin,
            createdBy: createdBy,
            tempPassword: tempPassword,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "high", category: "user" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish user creation event:", error);
      }

      res.status(201).json({
        success: true,
        data: {
          user: user.toPublicJSON(),
        },
        message: "User profile created successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfile(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        const targetUser = await User.findOne({ userId });
        if (
          !targetUser ||
          targetUser.organizationId !== requestingUser.organizationId
        ) {
          throw new UnauthorizedError("Access denied to this profile");
        }
      }

      const user = await User.findOne({ userId }).populate(
        "teamIds",
        "name description status"
      );

      if (!user) {
        throw new NotFoundError("User profile not found");
      }

      res.json({
        success: true,
        data: {
          user: user.toPublicJSON(),
          teams: user.teamIds || [],

          projectIds: user.projectIds || [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;
      const updateData = req.body;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied to update this profile");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User profile not found");
      }

      const allowedFields = [
        "fullName",
        "jobTitle",
        "department",
        "phoneNumber",
        "address",
        "timezone",
        "language",
        "avatar",
        "preferences",
        "country",
        "city",
        "state",
        "gender",
      ];

      if (requestingUser.hasAnyRole(["admin", "company_admin"])) {
        allowedFields.push("roles", "permissions", "isActive", "accountType");
      }

      const filteredUpdateData = {};
      allowedFields.forEach((field) => {
        if (updateData[field] !== undefined) {
          filteredUpdateData[field] = updateData[field];
        }
      });

      let profilePhotoUrl = null;
      if (req.file) {
        try {
          if (user.profilePhoto) {
            const oldFileName = profilePhotoService.extractFileNameFromUrl(
              user.profilePhoto
            );
            if (oldFileName) {
              await profilePhotoService.deleteProfilePhoto(oldFileName);
            }
          }

          const uploadResult = await profilePhotoService.uploadProfilePhoto(
            req.file,
            userId
          );
          profilePhotoUrl = uploadResult.photoUrl;
          filteredUpdateData.profilePhoto = profilePhotoUrl;

          logger.info(`Profile photo updated for user: ${userId}`, {
            userId,
            photoUrl: profilePhotoUrl,
            fileSize: uploadResult.fileSize,
          });
        } catch (error) {
          logger.error("Error uploading profile photo:", error);
          throw new ValidationError(
            "Failed to upload profile photo: " + error.message
          );
        }
      }

      Object.assign(user, filteredUpdateData);

      const requiredFields = ["fullName", "email", "jobTitle"];
      const isComplete = requiredFields.every((field) => user[field]);
      if (isComplete && user.profileCompletionStatus !== "complete") {
        user.profileCompletionStatus = "complete";
        user.onboardingCompleted = true;
      }

      await user.save();

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.USER_UPDATED,
          {
            userId: user.userId,
            updatedFields: Object.keys(filteredUpdateData),
            updatedBy: requestingUser.userId,
            profileComplete: user.profileCompletionStatus === "complete",
            profilePhotoUpdated: !!profilePhotoUrl,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "user" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish user update event:", error);
      }

      res.json({
        success: true,
        data: {
          user: user.toPublicJSON(),
        },
        message: "Profile updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteProfile(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to delete profiles");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User profile not found");
      }

      if (
        requestingUser.hasRole("company_admin") &&
        user.organizationId !== requestingUser.organizationId
      ) {
        throw new UnauthorizedError("Access denied to delete this profile");
      }

      const userData = {
        userId: user.userId,
        email: user.email,
        organizationId: user.organizationId,
        fullName: user.fullName,

        _id: user._id,
      };

      logger.info(`Starting deletion process for user: ${userData.userId}`, {
        userId: userData.userId,
        email: userData.email,
        deletedBy: requestingUser.userId,
      });

      if (userData.organizationId) {
        try {
          const organization = await Organization.findOne({
            $or: [{ organizationId: userData.organizationId }],
          });
          if (organization) {
            await organization.removeUser(userData._id);
            logger.info(
              `User removed from organization: ${userData.organizationId}`
            );
          }
        } catch (error) {
          logger.error("Failed to remove user from organization:", error);
        }
      }

      const deleteResult = await User.deleteOne({ userId: userData.userId });

      if (deleteResult.deletedCount === 0) {
        logger.error(
          `Failed to delete user: ${userData.userId} - No documents deleted`
        );
        throw new Error("Failed to delete user profile");
      }

      logger.info(`User profile permanently deleted: ${userData.userId}`, {
        userId: userData.userId,
        deletedBy: requestingUser.userId,
        deletedCount: deleteResult.deletedCount,
      });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.USER_DELETED,
          {
            userId: userData.userId,
            email: userData.email,
            organizationId: userData.organizationId,
            fullName: userData.fullName,

            deletedBy: requestingUser.userId,
            deletedAt: new Date().toISOString(),
            permanent: true,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "high", category: "user" },
          }
        );
        logger.info(`User deletion event published for: ${userData.userId}`);
      } catch (error) {
        logger.warn("Failed to publish user deletion event:", error);
      }

      res.json({
        success: true,
        message: "User profile permanently deleted successfully",
        data: {
          userId: userData.userId,
          email: userData.email,
          deletedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      logger.error("Error in deleteProfile:", error);
      next(error);
    }
  }

  async deleteSelectedUsers(req, res, next) {
    try {
      const { userIds } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "super_admin"])) {
        throw new UnauthorizedError("Access denied to delete multiple users");
      }

      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new ValidationError("userIds must be a non-empty array");
      }

      if (userIds.length > 50) {
        throw new ValidationError("Cannot delete more than 50 users at once");
      }

      // Prevent users from deleting themselves
      if (userIds.includes(requestingUser.userId)) {
        throw new ValidationError(
          "Cannot delete your own user account in bulk operation"
        );
      }

      const users = await User.find({
        userId: { $in: userIds },
      });

      if (users.length === 0) {
        return res.json({
          success: true,
          message: "No users found for the provided userIds",
        });
      }

      // Filter users based on organization access for company admins
      let usersToDelete = users;
      if (
        requestingUser.hasRole("company_admin") &&
        !requestingUser.hasRole("admin")
      ) {
        usersToDelete = users.filter(
          (user) => user.organizationId === requestingUser.organizationId
        );
      }

      const deletedUsers = [];
      const failedUsers = [];

      for (const user of usersToDelete) {
        try {
          const userData = {
            userId: user.userId,
            email: user.email,
            organizationId: user.organizationId,
            fullName: user.fullName,
            _id: user._id,
          };

          // Remove from organization
          if (userData.organizationId) {
            try {
              const organization = await Organization.findOne({
                $or: [{ organizationId: userData.organizationId }],
              });
              if (organization) {
                await organization.removeUser(userData._id);
              }
            } catch (error) {
              logger.error(
                `Failed to remove user ${userData.userId} from organization:`,
                error
              );
            }
          }

          // Delete user
          const deleteResult = await User.deleteOne({
            userId: userData.userId,
          });

          if (deleteResult.deletedCount > 0) {
            deletedUsers.push({
              userId: userData.userId,
              email: userData.email,
              deletedAt: new Date().toISOString(),
            });

            // Publish deletion event
            try {
              const eventBus = getEventBus();
              await eventBus.publish(
                USER_EVENTS.USER_DELETED,
                {
                  userId: userData.userId,
                  email: userData.email,
                  organizationId: userData.organizationId,
                  fullName: userData.fullName,
                  deletedBy: requestingUser.userId,
                  deletedAt: new Date().toISOString(),
                  permanent: true,
                },
                {
                  source: "auth-service",
                  correlationId: uuidv4(),
                  metadata: { priority: "high", category: "user" },
                }
              );
            } catch (error) {
              logger.warn(
                `Failed to publish deletion event for user ${userData.userId}:`,
                error
              );
            }

            logger.info(
              `User profile permanently deleted: ${userData.userId}`,
              {
                userId: userData.userId,
                deletedBy: requestingUser.userId,
              }
            );
          } else {
            failedUsers.push({
              userId: userData.userId,
              error: "Failed to delete user - no documents deleted",
            });
          }
        } catch (error) {
          failedUsers.push({
            userId: user.userId,
            error: error.message,
          });
          logger.error(`Failed to delete user ${user.userId}:`, error);
        }
      }

      res.json({
        success: true,
        message: `Successfully deleted ${deletedUsers.length} of ${userIds.length} users`,
        data: {
          deletedUsers,
          failedUsers,
          totalProcessed: userIds.length,
          successCount: deletedUsers.length,
          failureCount: failedUsers.length,
        },
      });
    } catch (error) {
      logger.error("Error deleting selected users:", error);
      next(error);
    }
  }

  async searchUsers(req, res, next) {
    try {
      const { q, limit = 10, organizationId, department, isActive } = req.query;
      const requestingUser = req.user;

      if (!q) {
        throw new ValidationError("Search query is required");
      }

      const searchOptions = {
        limit: parseInt(limit),
        filter: {},
      };

      if (organizationId) {
        searchOptions.filter.organizationId = organizationId;
      } else if (!requestingUser.hasRole("admin")) {
        searchOptions.filter.organizationId = requestingUser.organizationId;
      }

      if (department) {
        searchOptions.filter.department = new RegExp(department, "i");
      }

      if (isActive !== undefined) {
        searchOptions.filter.isActive = isActive === "true";
      }

      const users = await User.searchUsers(q, searchOptions);

      res.json({
        success: true,
        data: {
          users: users.map((user) => user.toPublicJSON()),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserStats(req, res, next) {
    try {
      const requestingUser = req.user;
      let matchFilter = {};

      if (!requestingUser.hasRole("admin")) {
        matchFilter.organizationId = requestingUser.organizationId;
      }

      const stats = await User.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            activeUsers: {
              $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] },
            },
            inactiveUsers: {
              $sum: { $cond: [{ $eq: ["$isActive", false] }, 1, 0] },
            },
            verifiedUsers: {
              $sum: { $cond: [{ $eq: ["$isEmailVerified", true] }, 1, 0] },
            },
            completedProfiles: {
              $sum: {
                $cond: [
                  { $eq: ["$profileCompletionStatus", "complete"] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]);

      const departmentStats = await User.aggregate([
        {
          $match: { ...matchFilter, isActive: true, department: { $ne: null } },
        },
        {
          $group: {
            _id: "$department",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]);

      const roleStats = await User.aggregate([
        { $match: { ...matchFilter, isActive: true } },
        { $unwind: "$roles" },
        {
          $group: {
            _id: "$roles",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]);

      const accountTypeStats = await User.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: "$accountType",
            count: { $sum: 1 },
          },
        },
      ]);

      res.json({
        success: true,
        data: {
          overview: stats[0] || {
            totalUsers: 0,
            activeUsers: 0,
            inactiveUsers: 0,
            verifiedUsers: 0,
            completedProfiles: 0,
          },
          departmentStats,
          roleStats,
          accountTypeStats,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUsers(req, res, next) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        department,
        role,
        accountType,
        organizationId: queryOrgId,
      } = req.query;
      const requestingUser = req.user;
      const organizationId = requestingUser.organizationId || queryOrgId;

      const filter = {};

      if (search) {
        filter.$or = [
          { fullName: new RegExp(search, "i") },
          { email: new RegExp(search, "i") },
          { jobTitle: new RegExp(search, "i") },
          { department: new RegExp(search, "i") },
        ];
      }

      if (organizationId) {
        filter.organizationId = organizationId;
      } else if (!requestingUser.hasRole("admin")) {
        filter.organizationId = requestingUser.organizationId;
      }

      filter.userId = { $ne: requestingUser.userId };

      if (department) {
        filter.department = new RegExp(department, "i");
      }

      if (role) {
        filter.roles = role;
      }

      if (accountType) {
        filter.accountType = accountType;
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        populate: [{ path: "teamIds", select: "name description status" }],
        sort: search ? { createdAt: -1 } : { createdAt: -1 },
        select: "-password -passwordResetToken -emailVerificationToken",
      };

      const result = await User.paginate(filter, options);

      const userIds = result.docs.map((user) => user.userId);
      const activeRoleAssignments = await UserRole.find({
        userId: { $in: userIds },
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: null },
          { expiresAt: { $gt: new Date() } },
        ],
      }).lean();

      const roleIds = [
        ...new Set(
          activeRoleAssignments.map((assignment) => assignment.roleId)
        ),
      ];

      const roles = await Role.find({
        roleId: { $in: roleIds },
      }).lean();

      const rolesMap = {};
      roles.forEach((role) => {
        rolesMap[role.roleId] = role;
      });

      const rolesByUser = {};
      activeRoleAssignments.forEach((assignment) => {
        if (!rolesByUser[assignment.userId]) {
          rolesByUser[assignment.userId] = [];
        }
        const roleData = rolesMap[assignment.roleId];
        rolesByUser[assignment.userId].push({
          roleId: assignment.roleId,
          roleName: roleData ? roleData.name : "Unknown Role",
          assignedAt: assignment.assignedAt,
          scope: assignment.scope,
          scopeId: assignment.scopeId,
          metadata: assignment.metadata,
        });
      });

      result.docs = result.docs.map((user) => {
        const userObj = user.toPublicJSON();

        return {
          ...userObj,
          status: user.status || "active",
          teams: user.teamIds || [],
          projectIds: user.projectIds || [],
          staticRole: userObj.roles,
          currentRoles: rolesByUser[user.userId] || [],
          roles:
            rolesByUser[user.userId]?.length > 0
              ? rolesByUser[user.userId][0].roleName
              : userObj.roles,
          lastLoginDate: user.lastLoginDate || null,
        };
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleUserStatus(req, res, next) {
    try {
      const { userId } = req.params;
      const { isActive, reason } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to change user status");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (
        requestingUser.hasRole("company_admin") &&
        user.organizationId !== requestingUser.organizationId
      ) {
        throw new UnauthorizedError("Access denied to modify this user");
      }

      if (isActive) {
        await user.activate();
      } else {
        await user.deactivate(requestingUser._id, reason);
      }

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          isActive ? USER_EVENTS.USER_ACTIVATED : USER_EVENTS.USER_DEACTIVATED,
          {
            userId: user.userId,
            email: user.email,
            isActive: isActive,
            reason: reason,
            changedBy: requestingUser.userId,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "user" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish user status change event:", error);
      }

      res.json({
        success: true,
        data: {
          user: user.toPublicJSON(),
        },
        message: `User ${isActive ? "activated" : "deactivated"} successfully`,
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfileCompletion(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      const requiredFields = [
        "fullName",
        "email",
        "jobTitle",
        "department",
        "phoneNumber",
      ];

      const completedFields = requiredFields.filter((field) => user[field]);
      const completionPercentage = Math.round(
        (completedFields.length / requiredFields.length) * 100
      );

      const missingFields = requiredFields.filter((field) => !user[field]);

      res.json({
        success: true,
        data: {
          userId: user.userId,
          profileCompletionStatus: user.profileCompletionStatus,
          completionPercentage,
          completedFields,
          missingFields,
          onboardingCompleted: user.onboardingCompleted,
          onboardingStep: user.onboardingStep,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async inviteUser(req, res, next) {
    try {
      const requestingUser = req.user;
      const {
        email,
        fullName,

        jobTitle,
        department,
        role,
        teamIds,
        message,
      } = req.body;

      if (
        !requestingUser.hasAnyRole([
          "admin",
          "company_admin",
          "project_manager",
        ])
      ) {
        throw new UnauthorizedError("Access denied to invite users");
      }

      const existingUser = await User.findByEmail(email);
      if (existingUser) {
        throw new ValidationError("User with this email already exists");
      }

      const invitationToken = uuidv4();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.USER_INVITATION_SENT,
          {
            email,
            fullName,

            jobTitle,
            department,
            role: role || "team_member",
            teamIds: teamIds || [],
            invitedBy: requestingUser.userId,
            organizationId: requestingUser.organizationId,
            invitationToken,
            expiresAt: expiresAt.toISOString(),
            message,
            invitationType: "user",
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "high", category: "invitation" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish invitation event:", error);
      }

      res.status(201).json({
        success: true,
        message: "User invitation sent successfully",
        data: {
          email,
          fullName,

          invitationToken,
          expiresAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async acceptInvitation(req, res, next) {
    try {
      const {
        token,
        password,
        fullName,

        jobTitle,
        department,
        phoneNumber,
      } = req.body;

      res.json({
        success: true,
        message: "Invitation accepted successfully",
        data: {
          token,
          fullName,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkUserOperation(req, res, next) {
    try {
      const { userIds, operation, role, teamId, reason } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to perform bulk operations");
      }

      const results = [];

      for (const userId of userIds) {
        try {
          const user = await User.findOne({ userId });
          if (!user) {
            results.push({ userId, success: false, error: "User not found" });
            continue;
          }

          switch (operation) {
            case "activate":
              await user.activate();
              break;
            case "deactivate":
              await user.deactivate(requestingUser._id, reason);
              break;
            case "assign_role":
              user.addRole(role);
              await user.save();
              break;
            case "remove_role":
              user.removeRole(role);
              await user.save();
              break;
            case "assign_team":
              user.addToTeam(teamId);
              await user.save();
              break;
            case "remove_team":
              user.removeFromTeam(teamId);
              await user.save();
              break;
          }

          results.push({ userId, success: true });
        } catch (error) {
          results.push({ userId, success: false, error: error.message });
        }
      }

      res.json({
        success: true,
        data: {
          operation,
          results,
          totalProcessed: userIds.length,
          successCount: results.filter((r) => r.success).length,
          failureCount: results.filter((r) => !r.success).length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserRoles(req, res, next) {
    try {
      const { userId } = req.params;
      const { roles } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to update user roles");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.roles = roles;
      await user.save();

      res.json({
        success: true,
        data: { user: user.toPublicJSON() },
        message: "User roles updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserPermissions(req, res, next) {
    try {
      const { userId } = req.params;
      const { permissions } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to update user permissions");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.permissions = permissions;
      await user.save();

      res.json({
        success: true,
        data: { user: user.toPublicJSON() },
        message: "User permissions updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserTeams(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId }).populate(
        "teamIds",
        "teamId name description status"
      );
      if (!user) {
        throw new NotFoundError("User not found");
      }

      const teamIds = user.teamIds
        ? user.teamIds.map((team) => team.teamId).filter(Boolean)
        : [];

      res.json({
        success: true,
        data: {
          teams: user.teamIds || [],
          teamIds: teamIds,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async assignUserToTeam(req, res, next) {
    try {
      const { userId, teamId } = req.params;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin", "team_lead"])) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.addToTeam(teamId);
      await user.save();

      res.json({
        success: true,
        message: "User assigned to team successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async removeUserFromTeam(req, res, next) {
    try {
      const { userId, teamId } = req.params;
      const requestingUser = req.user;

      if (!requestingUser.hasAnyRole(["admin", "company_admin", "team_lead"])) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.removeFromTeam(teamId);
      await user.save();

      res.json({
        success: true,
        message: "User removed from team successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserProjects(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      res.json({
        success: true,
        data: {
          projectIds: user.projectIds || [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async assignUserToProject(req, res, next) {
    try {
      const { userId, projectId } = req.params;
      const requestingUser = req.user;

      if (
        !requestingUser.hasAnyRole([
          "admin",
          "company_admin",
          "project_manager",
        ])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.addToProject(projectId);
      await user.save();

      res.json({
        success: true,
        message: "User assigned to project successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async removeUserFromProject(req, res, next) {
    try {
      const { userId, projectId } = req.params;
      const requestingUser = req.user;

      if (
        !requestingUser.hasAnyRole([
          "admin",
          "company_admin",
          "project_manager",
        ])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.removeFromProject(projectId);
      await user.save();

      res.json({
        success: true,
        message: "User removed from project successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserActivity(req, res, next) {
    try {
      const { userId } = req.params;

      res.json({
        success: true,
        data: {
          userId,
          activities: [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getLoginHistory(req, res, next) {
    try {
      const { userId } = req.params;

      res.json({
        success: true,
        data: {
          userId,
          loginHistory: [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserPreferences(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      res.json({
        success: true,
        data: {
          preferences: user.preferences || {},
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUserPreferences(req, res, next) {
    try {
      const { userId } = req.params;
      const { preferences } = req.body;
      const requestingUser = req.user;

      if (
        requestingUser.userId !== userId &&
        !requestingUser.hasAnyRole(["admin", "company_admin"])
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      user.preferences = { ...user.preferences, ...preferences };
      await user.save();

      res.json({
        success: true,
        data: {
          preferences: user.preferences,
        },
        message: "User preferences updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new UserProfileController();
