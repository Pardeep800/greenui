const Team = require("../models/Team");
const TeamUser = require("../models/TeamUser");
const User = require("../models/User");
const Organization = require("../models/Organization");
const {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
} = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");
const {
  getEventBus,
  USER_EVENTS,
  COMPANY_EVENTS,
} = require("@leed-ai/event-bus");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("team-controller");

const findTeamByIdFlexible = async (teamId) => {
  const team = await Team.findOne({ teamId: teamId }).catch(() => null);
  return team;
};

class TeamController {
  async createTeam(req, res, next) {
    try {
      const {
        name,
        description,
        teamType = "project",
        leaderId,
        teamMembers = [],
        maxMembers,
        isPublic = false,
        settings = {},
        metadata = {},
        tags = [],
      } = req.body;

      console.log("Creating team with data:", req.body);
      const requestingUser = req.user;

      if (
        !requestingUser.hasAnyRole([
          "admin",
          "company_admin",
          "project_manager",
        ]) &&
        !requestingUser.isCompanyAdmin
      ) {
        throw new UnauthorizedError("Access denied to create teams");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId: requestingUser.organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      if (!name || name.trim() === "") {
        throw new ValidationError("Team name is required");
      }

      const existingTeam = await Team.findOne({
        name: name,
        organizationId: requestingUser.organizationId,
      });
      if (existingTeam) {
        throw new ValidationError(
          "Team name already exists in this organization"
        );
      }

      const teamData = {
        name,
        description,
        teamType,
        maxMembers,
        isPublic,
        settings,
        metadata,
        tags,
        teamMembers,
        organizationId: requestingUser.organizationId,
        createdBy: requestingUser._id,
        leaderId: leaderId || requestingUser._id,
      };

      const team = new Team(teamData);
      await team.save();

      await TeamUser.create({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        organizationId: requestingUser.organizationId,
        status: "active",
        role: "admin",
        createdBy: requestingUser._id,
        invitedBy: requestingUser._id,
        joinedAt: new Date(),
      });

      await User.findByIdAndUpdate(requestingUser._id, {
        $addToSet: { teamIds: team._id },
      });

      if (teamMembers && teamMembers.length > 0) {
        const memberRecords = [];

        if (requestingUser.accountType === "consultant") {
          const totalTeamMembers = 1 + teamMembers.length;
          if (totalTeamMembers > 3) {
            throw new ValidationError(
              "Consultant users cannot create teams with more than 3 members"
            );
          }
        }

        for (const memberId of teamMembers) {
          if (
            memberId === requestingUser._id ||
            memberId === requestingUser.userId
          ) {
            continue;
          }

          let user = await User.findById(memberId).catch(() => null);
          if (!user) {
            user = await User.findOne({ userId: memberId }).catch(() => null);
          }

          if (!user) {
            logger.warn(`User not found for team member: ${memberId}`);
            continue;
          }

          const role =
            leaderId &&
            (memberId === leaderId || user._id.toString() === leaderId)
              ? "lead"
              : "member";

          memberRecords.push({
            teamId: team._id.toString(),
            userId: user._id,
            organizationId: requestingUser.organizationId,
            status: "active",
            role: role,
            createdBy: requestingUser._id,
            invitedBy: requestingUser._id,
            joinedAt: new Date(),
          });

          await User.findByIdAndUpdate(user._id, {
            $addToSet: { teamIds: team._id },
          });
        }

        if (memberRecords.length > 0) {
          await TeamUser.insertMany(memberRecords);
          logger.info(
            `Added ${memberRecords.length} members to team ${team._id}`
          );
        }
      }

      try {
        const eventBus = getEventBus();
        await eventBus.publish(COMPANY_EVENTS.COMPANY_TEAM_CREATED, {
          teamId: team._id.toString(),
          name: team.name,
          description: team.description,
          teamType: team.teamType,
          organizationId: requestingUser.organizationId,
          createdBy: requestingUser.userId || requestingUser._id,
          leaderId: team.leaderId,
          memberCount: 1,
          source: "auth-service",
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
          metadata: {
            priority: "medium",
            category: "team",
            isPublic: team.isPublic,
            maxMembers: team.maxMembers,
          },
        });
      } catch (error) {
        logger.warn("Failed to publish team creation event:", error);
      }

      res.status(201).json({
        success: true,
        data: { team },
        message: "Team created successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      let team = await findTeamByIdFlexible(teamId);

      if (!team) {
        throw new NotFoundError("Team not found");
      }

      team = await Team.findById(team._id)
        .populate("createdBy", "fullName email")
        .populate("leaderId", "fullName email avatar");

      const isMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      const teamOrganization = await Organization.findById(team.organizationId);
      const hasOrgAccess =
        teamOrganization &&
        (teamOrganization.organizationId === requestingUser.organizationId ||
          teamOrganization.organizationId === requestingUser.organizationId);

      if (
        !isMember &&
        !requestingUser.hasAnyRole(["admin", "company_admin"]) &&
        !hasOrgAccess
      ) {
        throw new UnauthorizedError("Access denied to this team");
      }

      const members = await team.getMembers();
      const memberCount = await team.getMemberCount();

      res.json({
        success: true,
        data: {
          team: {
            ...team.toObject(),
            memberCount,
          },
          members,
        },
      });
    } catch (error) {
      logger.error("Error getting team:", error);
      next(error);
    }
  }

  async updateTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const updateData = req.body;
      const { status } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamMember = await TeamUser.findOne({
        teamId: team.teamId.toString(),
        userId: requestingUser.userId || requestingUser._id,
        status: status || "active",
      });

      const canUpdate =
        requestingUser.hasAnyRole(["admin", "company_admin"]) ||
        (teamMember && teamMember.canManageTeam()) ||
        team.createdBy.toString() === requestingUser.userId.toString() ||
        team.leaderId.toString() === requestingUser.userId.toString();

      if (!canUpdate) {
        throw new UnauthorizedError("Access denied to update this team");
      }

      const allowedFields = [
        "name",
        "description",
        "teamType",
        "maxMembers",
        "isPublic",
        "tags",
        "metadata",
        "settings",
        "leaderId",
        "status",
        "teamMembers",
      ];

      const filteredUpdateData = {};
      allowedFields.forEach((field) => {
        if (updateData[field] !== undefined) {
          filteredUpdateData[field] = updateData[field];
        }
      });

      Object.assign(team, filteredUpdateData);
      team.updatedBy = requestingUser._id;

      team.updatedAt = new Date();

      await team.save();

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          COMPANY_EVENTS.COMPANY_TEAM_UPDATED,
          {
            teamId: team._id.toString(),
            name: team.name,
            updatedFields: Object.keys(filteredUpdateData),
            updatedBy: requestingUser.userId || requestingUser._id,
            organizationId: requestingUser.organizationId,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish team update event:", error);
      }

      res.json({
        success: true,
        data: { team },
        message: "Team updated successfully",
      });
    } catch (error) {
      logger.error("Error updating team:", error);
      next(error);
    }
  }

  async deleteTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const { archive = true } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      console.log("Deleting team:", team);

      const canDelete =
        requestingUser.hasAnyRole(["admin", "company_admin"]) ||
        team.createdBy.toString() === requestingUser.userId.toString();

      if (!canDelete) {
        throw new UnauthorizedError("Access denied to delete this team");
      }

      if (archive) {
        await team.archive(requestingUser.userId);
      } else {
        await TeamUser.updateMany(
          { teamId: team.teamId },
          {
            status: "removed",
            removedBy: requestingUser.userId,
            removedAt: new Date(),
          }
        );

        await User.updateMany(
          { teamIds: team.teamId },
          { $pull: { teamIds: team.teamId } }
        );

        await team.deleteOne();
      }

      try {
        const organization = await Organization.findOne({
          organizationId: team.organizationId,
        });
        if (organization) {
          await organization.incrementUsage("teamCount", -1);
        }
      } catch (error) {
        logger.warn("Failed to update organization team count:", error);
      }

      const teamOrganization = await Organization.findOne({
        organizationId: team.organizationId,
      });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          COMPANY_EVENTS.COMPANY_TEAM_DELETED,
          {
            teamId: team.teamId.toString(),
            name: team.name,
            organizationId:
              teamOrganization?.organizationId ||
              team.organizationId.toString(),
            deletedBy: requestingUser.userId || requestingUser._id,
            archived: archive,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish team deletion event:", error);
      }

      res.json({
        success: true,
        message: `Team ${archive ? "archived" : "deleted"} successfully`,
      });
    } catch (error) {
      logger.error("Error deleting team:", error);
      next(error);
    }
  }

  async deleteSelectedTeams(req, res, next) {
    try {
      const { teamIds } = req.body;
      const requestingUser = req.user;
      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to delete teams");
      }
      console.log("teamIds", teamIds);
      if (!Array.isArray(teamIds) || teamIds.length === 0) {
        throw new ValidationError("teamIds must be a non-empty array");
      }
      const teams = await Team.find({
        teamId: { $in: teamIds },
      });
      if (teams.length === 0) {
        return res.json({
          success: true,
          message: "No teams found for the provided teamIds",
        });
      }
      const teamIdsToDelete = teams.map((team) => team.teamId);
      await TeamUser.updateMany(
        { teamId: { $in: teamIdsToDelete } },
        {
          status: "removed",
          removedBy: requestingUser.userId,
          removedAt: new Date(),
        }
      );
      await User.updateMany(
        { teamIds: { $in: teamIdsToDelete } },
        { $pull: { teamIds: { $in: teamIdsToDelete } } }
      );
      await Team.deleteMany({ teamId: { $in: teamIdsToDelete } });

      const organizationIds = teams.map((team) => team.organizationId);
      const uniqueOrganizationIds = [...new Set(organizationIds)];
      await Organization.updateMany(
        { organizationId: { $in: uniqueOrganizationIds } },
        { $inc: { teamCount: -teamIdsToDelete.length } }
      );
      res.json({
        success: true,
        message: "Selected teams deleted successfully",
      });
    } catch (error) {
      logger.error("Error deleting selected teams:", error);
      next(error);
    }
  }

  async deleteAllTeamsByOrganization(req, res, next) {
    try {
      const { organizationId } = req.params;
      const requestingUser = req.user;
      if (!requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to delete teams");
      }
      const organization = await Organization.findOne({
        organizationId: organizationId,
      });
      if (!organization) {
        throw new NotFoundError("Organization not found");
      }
      const teams = await Team.find({
        organizationId: organization.organizationId,
      });
      if (teams.length === 0) {
        return res.json({
          success: true,
          message: "No teams found for this organization",
        });
      }
      const teamIds = teams.map((team) => team.teamId);
      await TeamUser.updateMany(
        { teamId: { $in: teamIds } },
        {
          status: "removed",
          removedBy: requestingUser.userId,
          removedAt: new Date(),
        }
      );
      await User.updateMany(
        { teamIds: { $in: teamIds } },
        { $pull: { teamIds: { $in: teamIds } } }
      );
      await Team.deleteMany({ organizationId: organization.organizationId });

      await organization.updateOne({ teamCount: 0 });

      res.json({
        success: true,
        message: "All teams deleted successfully",
      });
    } catch (error) {
      logger.error("Error deleting all teams by organization:", error);
      next(error);
    }
  }

  async inviteUser(req, res, next) {
    try {
      const { teamId } = req.params;
      const { email, userId, role = "member" } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      const canInvite =
        requestingUser.hasAnyRole(["admin", "company_admin"]) ||
        (teamMember && teamMember.canInviteMembers());

      if (!canInvite) {
        throw new UnauthorizedError(
          "Access denied to invite users to this team"
        );
      }

      let targetUser;

      const teamOrganization = await Organization.findById(team.organizationId);

      if (email) {
        targetUser = await User.findByEmail(email);
        if (!targetUser) {
          const invitationToken = uuidv4();
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

          const eventBus = getEventBus();
          await eventBus.publish(
            USER_EVENTS.USER_INVITATION_SENT,
            {
              invitedUserId: null,
              email,
              invitedBy: requestingUser.userId || requestingUser._id,
              organizationId:
                teamOrganization?.organizationId ||
                team.organizationId.toString(),
              teamId: team._id.toString(),
              teamName: team.name,
              role: role,
              invitationToken,
              expiresAt: expiresAt.toISOString(),
              invitationType: "team",
            },
            {
              source: "auth-service",
              correlationId: uuidv4(),
              metadata: { priority: "high", category: "invitation" },
            }
          );

          return res.status(201).json({
            success: true,
            message: "Invitation email sent to user",
          });
        }
      } else if (userId) {
        targetUser = await User.findOne({ userId });
        if (!targetUser) {
          throw new NotFoundError("User not found");
        }
      } else {
        throw new ValidationError("Either email or userId is required");
      }

      const existingMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: targetUser._id,
        status: { $in: ["active", "invited"] },
      });

      if (existingMember) {
        throw new ValidationError(
          "User is already a team member or has a pending invitation"
        );
      }

      if (requestingUser.accountType === "consultant") {
        const currentTeamMembers = await TeamUser.countDocuments({
          teamId: team._id.toString(),
          status: "active",
        });

        if (currentTeamMembers >= 3) {
          throw new ValidationError(
            "Consultant users cannot invite members to teams that already have 3 members"
          );
        }
      }

      const teamUser = await TeamUser.create({
        teamId: team._id.toString(),
        userId: targetUser._id,
        organizationId: team.organizationId,
        organizationId: team.organizationId,
        organizationId: team.organizationId,
        status: "invited",
        role: role,
        createdBy: requestingUser._id,
        invitedBy: requestingUser._id,
      });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.TEAM_MEMBER_INVITED,
          {
            teamId: team._id.toString(),
            teamName: team.name,
            userId: targetUser.userId,
            email: targetUser.email,
            role: role,
            invitedBy: requestingUser.userId || requestingUser._id,
            organizationId:
              teamOrganization?.organizationId ||
              team.organizationId.toString(),
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "high", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish team invitation event:", error);
      }

      res.status(201).json({
        success: true,
        data: { teamUser },
        message: "User invited to team successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async acceptInvitation(req, res, next) {
    try {
      const { teamId } = req.params;
      const { invitationToken } = req.body;
      const requestingUser = req.user;

      let teamUser;

      if (invitationToken) {
        teamUser = await TeamUser.findByInvitationToken(invitationToken);
      } else {
        teamUser = await TeamUser.findOne({
          teamId: teamId,
          userId: requestingUser._id,
          status: "invited",
        });
      }

      if (!teamUser) {
        throw new NotFoundError("Team invitation not found or expired");
      }

      if (teamUser.isExpired()) {
        throw new ValidationError("Invitation has expired");
      }

      await teamUser.accept(requestingUser._id);

      await User.findByIdAndUpdate(requestingUser._id, {
        $addToSet: { teamIds: teamUser.teamId },
      });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.TEAM_MEMBER_JOINED,
          {
            teamId: teamUser.teamId.toString(),
            userId: requestingUser.userId || requestingUser._id,
            role: teamUser.role,
            joinedAt: teamUser.joinedAt,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish team join event:", error);
      }

      res.json({
        success: true,
        data: { teamUser },
        message: "Team invitation accepted successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async removeMember(req, res, next) {
    try {
      const { teamId, memberId } = req.params;
      const { reason } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamUser = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: memberId,
        status: "active",
      });

      if (!teamUser) {
        throw new NotFoundError("Team member not found");
      }

      const requestingMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      const canRemove =
        requestingUser.hasAnyRole(["admin", "company_admin"]) ||
        (requestingMember && requestingMember.canManageTeam()) ||
        requestingUser._id.toString() === memberId;

      if (!canRemove) {
        throw new UnauthorizedError("Access denied to remove this team member");
      }

      await teamUser.remove(requestingUser._id, reason);

      await User.findByIdAndUpdate(memberId, {
        $pull: { teamIds: team._id },
      });

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.TEAM_MEMBER_REMOVED,
          {
            teamId: team._id.toString(),
            teamName: team.name,
            userId: memberId,
            removedBy: requestingUser.userId || requestingUser._id,
            reason: reason,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish team member removal event:", error);
      }

      res.json({
        success: true,
        message: "Team member removed successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async updateMemberRole(req, res, next) {
    try {
      const { teamId, memberId } = req.params;
      const { role } = req.body;
      const requestingUser = req.user;

      if (!role) {
        throw new ValidationError("Role is required");
      }

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamUser = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: memberId,
        status: "active",
      });

      if (!teamUser) {
        throw new NotFoundError("Team member not found");
      }

      const requestingMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      const canUpdateRole =
        requestingUser.hasAnyRole(["admin", "company_admin"]) ||
        (requestingMember && requestingMember.canManageTeam());

      if (!canUpdateRole) {
        throw new UnauthorizedError("Access denied to update member roles");
      }

      await teamUser.changeRole(role, requestingUser._id);

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          USER_EVENTS.TEAM_MEMBER_ROLE_UPDATED,
          {
            teamId: team._id.toString(),
            teamName: team.name,
            userId: memberId,
            oldRole: teamUser.role,
            newRole: role,
            updatedBy: requestingUser.userId || requestingUser._id,
          },
          {
            source: "auth-service",
            correlationId: uuidv4(),
            metadata: { priority: "medium", category: "team" },
          }
        );
      } catch (error) {
        logger.warn("Failed to publish role update event:", error);
      }

      res.json({
        success: true,
        data: { teamUser },
        message: "Member role updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeams(req, res, next) {
    try {
      const { page = 1, limit = 10, search, status, teamType } = req.query;
      const requestingUser = req.user;
      const organizationId = requestingUser.organizationId;

      console.log("getTeams - requestingUser.organizationId:", organizationId);

      if (
        !requestingUser.hasAnyRole(["admin", "company_admin"]) &&
        organizationId !== requestingUser.organizationId
      ) {
        throw new UnauthorizedError(
          "Access denied to view teams from other organizations"
        );
      }

      const filter = {
        organizationId: requestingUser.organizationId,
      };

      console.log("getTeams - filter:", JSON.stringify(filter));

      if (search) {
        filter.$text = { $search: search };
      }

      if (status) {
        filter.status = status;
      } else {
        filter.status = { $ne: "archived" };
      }

      if (teamType) {
        filter.teamType = teamType;
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),

        sort: search ? { score: { $meta: "textScore" } } : { created_at: -1 },
      };

      const result = await Team.paginate(filter, options);

      for (let team of result.docs) {
        team.memberCount = await team.getMemberCount();
      }

      res.json({
        success: true,
        data: result,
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
        throw new UnauthorizedError("Access denied to view user teams");
      }

      const targetUser = await User.findOne({ userId }).populate("teamIds");
      if (!targetUser) {
        throw new NotFoundError("User not found");
      }

      res.json({
        success: true,
        data: {
          teams: targetUser.teamIds || [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamStats(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const isMember = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      if (!isMember && !requestingUser.hasAnyRole(["admin", "company_admin"])) {
        throw new UnauthorizedError("Access denied to view team statistics");
      }

      const stats = await TeamUser.getTeamStats(teamId);

      res.json({
        success: true,
        data: {
          teamId: team._id.toString(),
          teamName: team.name,
          stats,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamMembers(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const members = await team.getMembers();

      res.json({
        success: true,
        data: {
          teamId: team._id.toString(),
          members,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamLeads(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const leads = await TeamUser.findTeamLeads(teamId);

      res.json({
        success: true,
        data: {
          teamId: team._id.toString(),
          leads,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPendingInvitations(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const pendingInvitations = await TeamUser.findPendingInvitations(teamId);

      res.json({
        success: true,
        data: {
          teamId: team._id.toString(),
          pendingInvitations,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async bulkMemberOperation(req, res, next) {
    try {
      const { teamId } = req.params;
      const { memberIds, operation, role, reason } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const results = [];

      for (const memberId of memberIds) {
        try {
          const teamUser = await TeamUser.findOne({
            teamId: team._id.toString(),
            userId: memberId,
            status: "active",
          });

          if (!teamUser) {
            results.push({
              memberId,
              success: false,
              error: "Member not found",
            });
            continue;
          }

          switch (operation) {
            case "remove":
              await teamUser.remove(requestingUser._id, reason);
              break;
            case "change_role":
              await teamUser.changeRole(role, requestingUser._id);
              break;
            case "suspend":
              await teamUser.suspend(requestingUser._id, reason);
              break;
            case "reactivate":
              await teamUser.reactivate(requestingUser._id);
              break;
          }

          results.push({ memberId, success: true });
        } catch (error) {
          results.push({ memberId, success: false, error: error.message });
        }
      }

      res.json({
        success: true,
        data: {
          operation,
          results,
          totalProcessed: memberIds.length,
          successCount: results.filter((r) => r.success).length,
          failureCount: results.filter((r) => !r.success).length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateMemberPermissions(req, res, next) {
    try {
      const { teamId, memberId } = req.params;
      const { permissions } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamUser = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: memberId,
        status: "active",
      });

      if (!teamUser) {
        throw new NotFoundError("Team member not found");
      }

      await teamUser.updatePermissions(permissions, requestingUser._id);

      res.json({
        success: true,
        data: { teamUser },
        message: "Member permissions updated successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async searchTeams(req, res, next) {
    try {
      const { q, limit = 10, organizationId, status, teamType } = req.query;
      const requestingUser = req.user;

      if (!q) {
        throw new ValidationError("Search query is required");
      }

      const orgUuid = organizationId || requestingUser.organizationId;

      const organization = await Organization.findOne({
        $or: [{ organizationId: orgUuid }, { organizationId: orgUuid }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const options = {
        limit: parseInt(limit),
        status: status || "active",
        teamType,
      };

      const teams = await Team.searchTeams(q, organization._id, options);

      res.json({
        success: true,
        data: {
          teams,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async joinTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const { message, reason } = req.body;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      if (!team.canUserJoin(requestingUser)) {
        throw new ValidationError("Cannot join this team");
      }

      await TeamUser.create({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        organizationId: team.organizationId,
        status: team.settings.requireApproval ? "invited" : "active",
        role: "member",
        createdBy: requestingUser._id,
        metadata: {
          joinReason: reason,
          notes: message,
        },
      });

      res.json({
        success: true,
        message: team.settings.requireApproval
          ? "Join request sent for approval"
          : "Successfully joined team",
      });
    } catch (error) {
      next(error);
    }
  }

  async leaveTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      const teamUser = await TeamUser.findOne({
        teamId: team._id.toString(),
        userId: requestingUser._id,
        status: "active",
      });

      if (!teamUser) {
        throw new NotFoundError("You are not a member of this team");
      }

      await teamUser.remove(requestingUser._id, "User left team");

      res.json({
        success: true,
        message: "Successfully left team",
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamActivity(req, res, next) {
    try {
      const { teamId } = req.params;

      res.json({
        success: true,
        data: {
          teamId,
          activities: [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamProjects(req, res, next) {
    try {
      const { teamId } = req.params;

      res.json({
        success: true,
        data: {
          teamId,
          projects: [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async assignTeamToProject(req, res, next) {
    try {
      const { teamId, projectId } = req.params;

      res.json({
        success: true,
        message: "Team assigned to project (placeholder)",
      });
    } catch (error) {
      next(error);
    }
  }

  async removeTeamFromProject(req, res, next) {
    try {
      const { teamId, projectId } = req.params;

      res.json({
        success: true,
        message: "Team removed from project (placeholder)",
      });
    } catch (error) {
      next(error);
    }
  }

  async cloneTeam(req, res, next) {
    try {
      const { teamId } = req.params;

      res.json({
        success: true,
        message: "Team cloning not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async getTeamTemplates(req, res, next) {
    try {
      res.json({
        success: true,
        data: {
          templates: [],
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createFromTemplate(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Create from template not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async exportTeam(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Team export not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async importTeam(req, res, next) {
    try {
      res.json({
        success: true,
        message: "Team import not yet implemented",
      });
    } catch (error) {
      next(error);
    }
  }

  async archiveTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      await team.archive(requestingUser._id);

      res.json({
        success: true,
        message: "Team archived successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  async restoreTeam(req, res, next) {
    try {
      const { teamId } = req.params;
      const requestingUser = req.user;

      const team = await findTeamByIdFlexible(teamId);
      if (!team) {
        throw new NotFoundError("Team not found");
      }

      await team.activate(requestingUser._id);

      res.json({
        success: true,
        message: "Team restored successfully",
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new TeamController();
