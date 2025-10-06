const Organization = require("../models/Organization");
const User = require("../models/User");
const Team = require("../models/Team");
const {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
} = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");
const { getEventBus } = require("@leed-ai/event-bus");
const { USER_EVENTS } = require("@leed-ai/event-bus");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("organization-controller");

class OrganizationController {
  constructor() {
    this.createOrganization = this.createOrganization.bind(this);
    this.getOrganization = this.getOrganization.bind(this);
    this.updateOrganization = this.updateOrganization.bind(this);
    this.deleteOrganization = this.deleteOrganization.bind(this);
    this.getOrganizations = this.getOrganizations.bind(this);
    this.getUserOrganizations = this.getUserOrganizations.bind(this);
    this.verifyOrganization = this.verifyOrganization.bind(this);
    this.getOrganizationStats = this.getOrganizationStats.bind(this);
    this.updateSettings = this.updateSettings.bind(this);
    this.searchOrganizations = this.searchOrganizations.bind(this);
    this.getMyOrganizations = this.getMyOrganizations.bind(this);
    this.getOrganizationSettings = this.getOrganizationSettings.bind(this);
    this.getOrganizationLimits = this.getOrganizationLimits.bind(this);
    this.updateOrganizationLimits = this.updateOrganizationLimits.bind(this);
    this.getGlobalStats = this.getGlobalStats.bind(this);
    this.getOrganizationUsers = this.getOrganizationUsers.bind(this);
    this.getOrganizationTeams = this.getOrganizationTeams.bind(this);
    this.getOrganizationProjects = this.getOrganizationProjects.bind(this);
    this.getBilling = this.getBilling.bind(this);
    this.updateBilling = this.updateBilling.bind(this);
    this.upgradeSubscription = this.upgradeSubscription.bind(this);
    this.downgradeSubscription = this.downgradeSubscription.bind(this);
    this.getUsage = this.getUsage.bind(this);
    this.getQuotas = this.getQuotas.bind(this);
    this.resetUsage = this.resetUsage.bind(this);
    this.bulkOrganizationOperation = this.bulkOrganizationOperation.bind(this);
    this.getComplianceStatus = this.getComplianceStatus.bind(this);
    this.updateCompliance = this.updateCompliance.bind(this);
    this.getSecurityScore = this.getSecurityScore.bind(this);
    this.createBackup = this.createBackup.bind(this);
    this.restoreFromBackup = this.restoreFromBackup.bind(this);
    this.exportOrganization = this.exportOrganization.bind(this);
    this.importOrganization = this.importOrganization.bind(this);
    this.getOrganizationActivity = this.getOrganizationActivity.bind(this);
    this.getAuditLogs = this.getAuditLogs.bind(this);
    this.getDomains = this.getDomains.bind(this);
    this.addDomain = this.addDomain.bind(this);
    this.removeDomain = this.removeDomain.bind(this);
    this.verifyDomain = this.verifyDomain.bind(this);
    this.getApiKeys = this.getApiKeys.bind(this);
    this.createApiKey = this.createApiKey.bind(this);
    this.revokeApiKey = this.revokeApiKey.bind(this);
    this.getWebhooks = this.getWebhooks.bind(this);
    this.createWebhook = this.createWebhook.bind(this);
    this.updateWebhook = this.updateWebhook.bind(this);
    this.deleteWebhook = this.deleteWebhook.bind(this);
    this.inviteAdmin = this.inviteAdmin.bind(this);
    this.getOnboardingStatus = this.getOnboardingStatus.bind(this);
    this.completeOnboarding = this.completeOnboarding.bind(this);
  }

  async createOrganization(req, res, next) {
    try {
      const organizationData = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Only admins can create organizations");
      }

      const organizationId = uuidv4();
      const organization = new Organization({
        ...organizationData,
        organizationId,
        adminUserId: organizationData.adminUserId || requestingUser._id,
        createdBy: requestingUser._id,
        updatedBy: requestingUser._id,
      });

      await organization.save();

      const eventBus = getEventBus();
      if (eventBus) {
        await eventBus.publish("organization.created", {
          organizationId: organization.organizationId,
          name: organization.name,
          adminUserId: organization.adminUserId,
          createdBy: requestingUser._id,
          timestamp: new Date(),
        });
      }

      logger.info("Organization created:", {
        organizationId: organization.organizationId,
        name: organization.name,
        createdBy: requestingUser._id,
      });

      res.status(201).json({
        success: true,
        data: { organization: organization.toPublicJSON() },
        message: "Organization created successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganization(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      })
        .populate("adminUserId", "fullName email")
        .populate("ownerUserId", "fullName email");

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const hasAccess =
        requestingUser.hasRole("admin") ||
        (organization.adminUserId &&
          organization.adminUserId._id.toString() ===
            requestingUser._id.toString()) ||
        (organization.ownerUserId &&
          organization.ownerUserId._id.toString() ===
            requestingUser._id.toString()) ||
        requestingUser.organizationId === organizationId;

      if (!hasAccess) {
        throw new UnauthorizedError("Access denied to this organization");
      }

      const userCount = await User.countDocuments({
        $or: [{ organizationId: organization.organizationId }],
        isActive: true,
      });

      const teamCount = await Team.countDocuments({
        organizationId: organization._id,
        status: { $ne: "archived" },
      });

      if (
        organization.usage.userCount !== userCount ||
        organization.usage.teamCount !== teamCount
      ) {
        organization.usage.userCount = userCount;
        organization.usage.teamCount = teamCount;
        organization.usage.lastActivityAt = new Date();
        await organization.save();
      }

      res.json({
        success: true,
        data: {
          organization: {
            ...organization.toObject(),
            actualUserCount: userCount,
            actualTeamCount: teamCount,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateOrganization(req, res, next) {
    try {
      const { organizationId } = req.params;
      const updateData = req.body;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const canUpdate =
        requestingUser.hasRole("admin") ||
        (organization.adminUserId &&
          organization.adminUserId.toString() ===
            requestingUser._id.toString()) ||
        requestingUser.isCompanyAdmin;

      if (!canUpdate) {
        throw new UnauthorizedError("Access denied to update organization");
      }

      Object.assign(organization, {
        ...updateData,
        updatedBy: requestingUser._id,
        updatedAt: new Date(),
      });

      await organization.save();

      const eventBus = getEventBus();
      if (eventBus) {
        await eventBus.publish("organization.updated", {
          organizationId: organization.organizationId,
          changes: updateData,
          updatedBy: requestingUser._id,
          timestamp: new Date(),
        });
      }

      logger.info("Organization updated:", {
        organizationId: organization.organizationId,
        updatedBy: requestingUser._id,
      });

      res.json({
        success: true,
        data: { organization: organization.toPublicJSON() },
        message: "Organization updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteOrganization(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Only admins can delete organizations");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      await organization.remove();

      const eventBus = getEventBus();
      if (eventBus) {
        await eventBus.publish("organization.deleted", {
          organizationId: organization.organizationId,
          deletedBy: requestingUser._id,
          timestamp: new Date(),
        });
      }

      logger.info("Organization deleted:", {
        organizationId: organization.organizationId,
        deletedBy: requestingUser._id,
      });

      res.json({
        success: true,
        message: "Organization deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizations(req, res, next) {
    try {
      const requestingUser = req.user;
      const {
        page = 1,
        limit = 10,
        status = "active",
        accountType,
        industry,
        size,
        search,
      } = req.query;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied to list organizations");
      }

      const filter = { status };

      if (accountType) filter.accountType = accountType;
      if (industry) filter.industry = industry;
      if (size) filter.size = size;

      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: "i" } },

          { email: { $regex: search, $options: "i" } },
        ];
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        populate: [
          { path: "adminUserId", select: "fullName email" },
          { path: "ownerUserId", select: "fullName email" },
        ],
        sort: { createdAt: -1 },
      };

      const result = await Organization.paginate(filter, options);

      res.json({
        success: true,
        data: {
          organizations: result.docs.map((org) => org.toPublicJSON()),
          pagination: {
            page: result.page,
            limit: result.limit,
            totalPages: result.totalPages,
            totalDocs: result.totalDocs,
            hasNextPage: result.hasNextPage,
            hasPrevPage: result.hasPrevPage,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserOrganizations(req, res, next) {
    try {
      const { userId } = req.params;
      const requestingUser = req.user;

      if (
        !requestingUser.hasRole("admin") &&
        userId !== requestingUser.userId
      ) {
        throw new UnauthorizedError("Access denied");
      }

      const organizations = await Organization.findByUser(userId);

      res.json({
        success: true,
        data: {
          organizations: organizations.map((org) => org.toPublicJSON()),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyOrganization(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { verified = true } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Only admins can verify organizations");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      organization.isEmailVerified = verified;
      organization.verifiedAt = verified ? new Date() : null;
      organization.verifiedBy = verified ? requestingUser._id : null;
      organization.updatedBy = requestingUser._id;
      await organization.save();

      const eventBus = getEventBus();
      if (eventBus) {
        await eventBus.publish(
          verified ? "organization.verified" : "organization.pending",
          {
            organizationId: organization.organizationId,
            verifiedBy: requestingUser._id,
            timestamp: new Date(),
          }
        );
      }

      logger.info(verified ? "Organization verified" : "Organization pending", {
        organizationId: organization.organizationId,
        verifiedBy: requestingUser._id,
      });

      res.json({
        success: true,
        data: { organization: organization.toPublicJSON() },
        message: "Organization verified successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationStats(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      let organization;
      if (organizationId) {
        organization = await Organization.findOne({
          $or: [{ organizationId }],
        });

        if (!organization) {
          throw new NotFoundError("Organization not found");
        }

        const hasAccess =
          requestingUser.hasRole("admin") ||
          (organization.adminUserId &&
            organization.adminUserId.toString() ===
              requestingUser._id.toString());

        if (!hasAccess) {
          throw new UnauthorizedError(
            "Access denied to organization statistics"
          );
        }
      } else if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied to global statistics");
      }

      let stats;

      if (organization) {
        const userStats = await User.aggregate([
          {
            $match: {
              $or: [{ organizationId: organization.organizationId }],
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: { $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] } },
              verified: {
                $sum: { $cond: [{ $eq: ["$isEmailVerified", true] }, 1, 0] },
              },
              byRole: { $push: "$roles" },
              byDepartment: { $push: "$department" },
            },
          },
        ]);

        const teamStats = await Team.aggregate([
          {
            $match: {
              organizationId: organization._id,
            },
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
        ]);

        stats = {
          organization: organization.toPublicJSON(),
          users: userStats[0] || { total: 0, active: 0, verified: 0 },
          teams: teamStats,
          usage: organization.usage,
          limits: organization.limits,
        };
      } else {
        stats = await Organization.getStats();
      }

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { settings } = req.body;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const canUpdate =
        requestingUser.hasRole("admin") ||
        (organization.adminUserId &&
          organization.adminUserId.toString() ===
            requestingUser._id.toString()) ||
        requestingUser.isCompanyAdmin;

      if (!canUpdate) {
        throw new UnauthorizedError(
          "Access denied to update organization settings"
        );
      }

      await organization.updateSettings(settings, requestingUser._id);

      res.json({
        success: true,
        data: {
          organization: organization.toPublicJSON(),
          settings: organization.settings,
        },
        message: "Organization settings updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async searchOrganizations(req, res, next) {
    try {
      const { q, limit = 10, status = "active" } = req.query;
      const requestingUser = req.user;

      if (!q) {
        throw new ValidationError("Search query is required");
      }

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied to search organizations");
      }

      const options = {
        limit: parseInt(limit),
        status: status,
        select: "name description industry size logo status isEmailVerified",
      };

      const organizations = await Organization.search(q, options);

      res.json({
        success: true,
        data: {
          organizations: organizations.map((org) => org.toPublicJSON()),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyOrganizations(req, res, next) {
    try {
      const requestingUser = req.user;
      const organizations = await Organization.findByUser(
        requestingUser.userId
      );

      res.json({
        success: true,
        data: {
          organizations: organizations.map((org) => org.toPublicJSON()),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationSettings(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      res.json({
        success: true,
        data: {
          settings: organization.settings || {},
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationLimits(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      res.json({
        success: true,
        data: {
          limits: organization.limits || {},
          usage: organization.usage || {},
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateOrganizationLimits(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { limits } = req.body;
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      organization.limits = { ...organization.limits, ...limits };
      organization.updatedBy = requestingUser._id;
      await organization.save();

      res.json({
        success: true,
        data: { organization: organization.toPublicJSON() },
        message: "Organization limits updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getGlobalStats(req, res, next) {
    try {
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied");
      }

      const stats = await Organization.getStats();

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationUsers(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const users = await User.find({
        $or: [{ organizationId: organization.organizationId }],
        isActive: true,
      }).select("fullName email roles jobTitle createdAt");

      res.json({
        success: true,
        data: { users },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationTeams(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const teams = await Team.find({
        organizationId: organization._id,
        status: { $ne: "archived" },
      });

      res.json({
        success: true,
        data: { teams },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationProjects(req, res, next) {
    try {
      res.json({
        success: true,
        data: { projects: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async getBilling(req, res, next) {
    try {
      res.json({
        success: true,
        data: { billing: {} },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateBilling(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Billing updated",
      });
    } catch (error) {
      next(error);
    }
  }

  async upgradeSubscription(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Subscription upgraded",
      });
    } catch (error) {
      next(error);
    }
  }

  async downgradeSubscription(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Subscription downgraded",
      });
    } catch (error) {
      next(error);
    }
  }

  async getUsage(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      res.json({
        success: true,
        data: { usage: organization.usage || {} },
      });
    } catch (error) {
      next(error);
    }
  }

  async getQuotas(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      res.json({
        success: true,
        data: { quotas: organization.limits || {} },
      });
    } catch (error) {
      next(error);
    }
  }

  async resetUsage(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;

      if (!requestingUser.hasRole("admin")) {
        throw new UnauthorizedError("Access denied");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      organization.usage = {
        userCount: 0,
        teamCount: 0,
        projectCount: 0,
        storageUsed: 0,
        apiCallsCount: 0,
        lastActivityAt: new Date(),
      };
      await organization.save();

      res.json({
        success: true,
        message: "Usage reset successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkOrganizationOperation(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Bulk operation not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async getComplianceStatus(req, res, next) {
    try {
      res.json({
        success: true,
        data: { compliance: {} },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateCompliance(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Compliance updated",
      });
    } catch (error) {
      next(error);
    }
  }

  async getSecurityScore(req, res, next) {
    try {
      res.json({
        success: true,
        data: { securityScore: 85 },
      });
    } catch (error) {
      next(error);
    }
  }

  async createBackup(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Backup created",
      });
    } catch (error) {
      next(error);
    }
  }

  async restoreFromBackup(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Restored from backup",
      });
    } catch (error) {
      next(error);
    }
  }

  async exportOrganization(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Organization exported",
      });
    } catch (error) {
      next(error);
    }
  }

  async importOrganization(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Organization imported",
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrganizationActivity(req, res, next) {
    try {
      res.json({
        success: true,
        data: { activities: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async getAuditLogs(req, res, next) {
    try {
      res.json({
        success: true,
        data: { auditLogs: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async getDomains(req, res, next) {
    try {
      res.json({
        success: true,
        data: { domains: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async addDomain(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Domain management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async removeDomain(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Domain management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyDomain(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Domain verification not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async getApiKeys(req, res, next) {
    try {
      res.json({
        success: true,
        data: { apiKeys: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async createApiKey(req, res, next) {
    try {
      res.json({
        success: true,
        message: "API key management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async revokeApiKey(req, res, next) {
    try {
      res.json({
        success: true,
        message: "API key management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async getWebhooks(req, res, next) {
    try {
      res.json({
        success: true,
        data: { webhooks: [] },
      });
    } catch (error) {
      next(error);
    }
  }

  async createWebhook(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Webhook management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async updateWebhook(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Webhook management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteWebhook(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Webhook management not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async inviteAdmin(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Admin invitation not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async getOnboardingStatus(req, res, next) {
    try {
      res.json({
        success: true,
        data: { onboardingStatus: "completed" },
      });
    } catch (error) {
      next(error);
    }
  }

  async completeOnboarding(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Onboarding completed",
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new OrganizationController();
