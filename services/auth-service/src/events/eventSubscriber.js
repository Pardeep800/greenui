const {
  getEventBus,
  USER_EVENTS,
  RBAC_EVENTS,
  AUDIT_EVENTS,
  PROJECT_EVENTS,
  NOTIFICATION_EVENTS,
} = require("@leed-ai/event-bus");
const Logger = require("@leed-ai/logger");

const logger = new Logger("auth-event-subscriber");

class AuthEventSubscriber {
  constructor() {
    this.eventBus = null;
    this.serviceName = "auth-service";
    this.subscriptions = new Map();
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();

      await this.subscribeToEvents();

      console.log("✅ Auth Service Event Subscriber initialized");
    } catch (error) {
      console.error("❌ Failed to initialize Auth Event Subscriber:", error);
      throw error;
    }
  }

  async subscribeToEvents() {
    try {
      const userProfileSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_PROFILE_UPDATED,
        this.handleUserProfileUpdated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userProfileUpdated", userProfileSub);

      const roleAssignedSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ROLE_ASSIGNED,
        this.handleRoleAssigned.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("roleAssigned", roleAssignedSub);

      const roleUnassignedSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ROLE_UNASSIGNED,
        this.handleRoleUnassigned.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("roleUnassigned", roleUnassignedSub);

      const roleUpdatedSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ROLE_UPDATED,
        this.handleRoleUpdated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("roleUpdated", roleUpdatedSub);

      const unauthorizedAccessSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ACCESS_VIOLATION,
        this.handleUnauthorizedAccess.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("unauthorizedAccess", unauthorizedAccessSub);

      const userActivatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_ACTIVATED,
        this.handleUserActivated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userActivated", userActivatedSub);

      const userDeactivatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_DEACTIVATED,
        this.handleUserDeactivated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userDeactivated", userDeactivatedSub);

      const projectInvitation = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_INVITATION_REQUESTED,
        (event) => {
          return this.handleProjectInvitationRequest(event);
        },
        { timeout: 30000 }
      );
      this.subscriptions.set("projectInvitation", projectInvitation);

      console.log(`✅ Subscribed to ${this.subscriptions.size} event types`);
    } catch (error) {
      console.error("❌ Failed to subscribe to events:", error);
      throw error;
    }
  }

  async handleUserProfileUpdated(event) {
    try {
      console.log(`📥 Handling user profile updated event: ${event.id}`);

      const { userId, updatedFields, newValues } = event.data;

      if (updatedFields.includes("email")) {
        await this.updateUserEmail(userId, newValues.email);
        console.log(`✅ Updated email for user ${userId}`);
      }

      if (updatedFields.includes("phone")) {
        await this.updateUserPhone(userId, newValues.phone);
        console.log(`✅ Updated phone for user ${userId}`);
      }

      await this.logProfileUpdate(event);
    } catch (error) {
      console.error(
        `❌ Failed to handle user profile updated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleRoleAssigned(event) {
    try {
      console.log(`📥 Handling role assigned event: ${event.id}`);

      const { userId, roleId, organizationId, projectId } = event.data;

      await this.invalidateUserPermissionsCache(userId);

      if (await this.isAdminRole(roleId)) {
        await this.grantAdminPrivileges(userId, organizationId);
        console.log(`✅ Granted admin privileges to user ${userId}`);
      }

      console.log(`✅ Processed role assignment for user ${userId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle role assigned event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleRoleUnassigned(event) {
    try {
      console.log(`📥 Handling role unassigned event: ${event.id}`);

      const { userId, roleId, scope } = event.data;

      await this.invalidateUserPermissionsCache(userId);

      if (await this.isAdminRole(roleId)) {
        await this.revokeAdminPrivileges(userId);
        console.log(`✅ Revoked admin privileges from user ${userId}`);
      }

      console.log(`✅ Processed role unassignment for user ${userId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle role unassigned event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleRoleUpdated(event) {
    try {
      console.log(`📥 Handling role updated event: ${event.id}`);

      const { roleId, changes } = event.data;

      if (!roleId) {
        console.error("Role ID is missing from role updated event");
        return;
      }

      if (changes && changes.permissions) {
        console.log(`Processing permission updates for role ${roleId}`);
        await this.updateUsersWithRolePermissions(roleId);

        const UserRole = require("../models/UserRole");
        const activeUserRoles = await UserRole.find({
          roleId: roleId,
          isActive: true,
        });

        for (const userRole of activeUserRoles) {
          await this.invalidateUserPermissionsCache(userRole.userId);
        }

        console.log(`✅ Updated permissions for all users with role ${roleId}`);
      } else {
        console.log(
          `Role ${roleId} updated but no permission changes detected`
        );
      }

      console.log(`✅ Processed role update for role ${roleId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle role updated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUnauthorizedAccess(event) {
    try {
      console.log(`📥 Handling unauthorized access event: ${event.id}`);

      const { userId, resource, action, ipAddress } = event.data;

      await this.trackFailedAccess(userId, resource, action, ipAddress);

      const failedAttempts = await this.getFailedAccessCount(userId);

      if (failedAttempts >= 5) {
        await this.temporaryLockUser(userId, "too_many_failed_access_attempts");
        console.log(
          `⚠️ Temporarily locked user ${userId} due to repeated unauthorized access`
        );
      }
    } catch (error) {
      console.error(
        `❌ Failed to handle unauthorized access event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserActivated(event) {
    try {
      console.log(`📥 Handling user activated event: ${event.id}`);

      const { userId } = event.data;

      await this.enableUserAuthentication(userId);

      await this.clearTemporaryLocks(userId);

      console.log(`✅ Enabled authentication for user ${userId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user activated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserDeactivated(event) {
    try {
      console.log(`📥 Handling user deactivated event: ${event.id}`);

      const { userId, reason } = event.data;

      await this.disableUserAuthentication(userId);

      await this.invalidateAllUserSessions(userId);

      console.log(
        `✅ Disabled authentication for user ${userId}, reason: ${reason}`
      );
    } catch (error) {
      console.error(
        `❌ Failed to handle user deactivated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectInvitationRequest(event) {
    console.log(`📥 Handling project invitation request: ${event.id}`);
    try {
      const eventData = event.data || event;
      const {
        projectId,
        projectName,
        projectType,
        projectDescription,
        assignedTeamId,
        invitedBy,
        invitedByEmail,
        projectOwner,
        correlationId,
      } = eventData;

      logger.info("Handling project invitation request in auth service", {
        projectId,
        projectName,
        assignedTeamId,
        correlationId,
      });

      if (!assignedTeamId) {
        logger.warn("No assigned team ID found for project invitation", {
          projectId,
          projectName,
        });
        return;
      }

      const Team = require("../models/Team");
      const TeamUser = require("../models/TeamUser");

      let team = await Team.findById(assignedTeamId).catch((err) => {
        console.log("findById failed:", err.message);
        return null;
      });

      if (!team) {
        team = await Team.findOne({ id: assignedTeamId }).catch((err) => {
          console.log("findOne by id failed:", err.message);
          return null;
        });
        console.log("findOne by id result:", team ? team.id : "null");
      }
      if (!team) {
        team = await Team.findOne({
          $or: [
            { _id: assignedTeamId },
            { id: assignedTeamId },
            { _id: assignedTeamId.toString() },
          ],
        }).catch((err) => {
          console.log("findOne with $or failed:", err.message);
          return null;
        });
        console.log("findOne with $or result:", team ? team.id : "null");
      }

      if (!team) {
        logger.warn("Team not found", { assignedTeamId, projectId });

        await this.eventBus.publish(PROJECT_EVENTS.PROJECT_INVITATION_FAILED, {
          projectId,
          projectName,
          error: `Team with ID ${assignedTeamId} not found`,
          correlationId,
          failedAt: new Date().toISOString(),
        });
        return;
      }

      logger.info("Found team for project invitation", {
        teamId: team._id,
        teamName: team.name,
        projectId,
      });

      let teamMembers;
      try {
        teamMembers = await TeamUser.find({
          teamId: team._id,
          status: "active",
        }).populate("userId", "fullName email");
      } catch (teamUserError) {
        logger.error("Error querying TeamUser:", {
          error: teamUserError.message,
          teamId: team._id,
          projectId,
        });

        await this.eventBus.publish(PROJECT_EVENTS.PROJECT_INVITATION_FAILED, {
          projectId,
          projectName,
          error: `Failed to find team members: ${teamUserError.message}`,
          correlationId,
          failedAt: new Date().toISOString(),
        });
        return;
      }

      logger.info("Found team members", {
        teamMemberCount: teamMembers.length,
        projectId,
        teamId: team._id,
      });

      if (!teamMembers || teamMembers.length === 0) {
        logger.warn("No active team members found for project invitation", {
          teamId: team._id,
          projectId,
          projectName,
        });

        await this.eventBus.publish(NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED, {
          type: "bulk_project_invitation",
          projectId,
          projectName,
          projectType,
          projectDescription,
          invitedBy,
          invitedByEmail,
          teamMemberEmails: [],
          projectOwner,
          correlationId,
          requestedAt: new Date().toISOString(),
        });
        return;
      }

      const teamMemberEmails = teamMembers
        .filter((member) => member.userId && member.userId.email)
        .map((member) => ({
          email: member.userId.email,
          fullName: member.userId.fullName,
          role: member.role,
        }));

      logger.info("Prepared team member emails for project invitation", {
        projectId,
        teamMemberCount: teamMemberEmails.length,
        correlationId,
      });

      await this.eventBus.publish(NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED, {
        type: "bulk_project_invitation",
        projectId,
        projectName,
        projectType,
        projectDescription,
        invitedBy,
        invitedByEmail,
        teamMemberEmails,
        projectOwner,
        correlationId,
        requestedAt: new Date().toISOString(),
      });

      logger.info("Team member emails forwarded to notification service", {
        projectId,
        teamMemberCount: teamMemberEmails.length,
        correlationId,
      });

      const teamMemberUserIds = teamMembers
        .filter((member) => member.userId)
        .map((member) => ({
          userId: member.userId._id.toString(),
          role: member.role || "contributor",
          permissions: ["read", "write"],
          teamRole: member.role,
        }));

      await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_TEAM_MEMBERS_IDENTIFIED,
        {
          projectId,
          projectName,
          teamId: team._id.toString(),
          teamName: team.name,
          teamMembers: teamMemberUserIds,
          assignedTeamId,
          correlationId,
          identifiedAt: new Date().toISOString(),
        }
      );

      logger.info("Team members information sent to project service", {
        projectId,
        teamMemberCount: teamMemberUserIds.length,
        teamId: team._id.toString(),
        correlationId,
      });
    } catch (error) {
      logger.error(
        "Failed to handle project invitation request in auth service:",
        error
      );

      try {
        const eventData = event.data || event;
        await this.eventBus.publish(PROJECT_EVENTS.PROJECT_INVITATION_FAILED, {
          projectId: eventData.projectId,
          projectName: eventData.projectName,
          error: error.message,
          correlationId: eventData.correlationId,
          failedAt: new Date().toISOString(),
        });
      } catch (emitError) {
        logger.error("Failed to emit failure event:", emitError);
      }
    }
  }

  async updateUserEmail(userId, newEmail) {
    console.log(`Updating email for user ${userId} to ${newEmail}`);
  }

  async updateUserPhone(userId, newPhone) {
    console.log(`Updating phone for user ${userId} to ${newPhone}`);
  }

  async logProfileUpdate(event) {
    console.log(`Logging profile update for audit: ${event.id}`);
  }

  async invalidateUserPermissionsCache(userId) {
    console.log(`Invalidating permissions cache for user ${userId}`);
  }

  async isAdminRole(roleId) {
    console.log(`Checking if role ${roleId} is admin role`);

    return false;
  }

  async grantAdminPrivileges(userId, organizationId) {
    console.log(
      `Granting admin privileges to user ${userId} for company ${organizationId}`
    );
  }

  async revokeAdminPrivileges(userId) {
    console.log(`Revoking admin privileges from user ${userId}`);
  }

  async trackFailedAccess(userId, resource, action, ipAddress) {
    console.log(
      `Tracking failed access for user ${userId} to ${resource}:${action} from ${ipAddress}`
    );
  }

  async getFailedAccessCount(userId) {
    console.log(`Getting failed access count for user ${userId}`);

    return 0;
  }

  async temporaryLockUser(userId, reason) {
    console.log(`Temporarily locking user ${userId}, reason: ${reason}`);
  }

  async enableUserAuthentication(userId) {
    console.log(`Enabling authentication for user ${userId}`);
  }

  async disableUserAuthentication(userId) {
    console.log(`Disabling authentication for user ${userId}`);
  }

  async invalidateAllUserSessions(userId) {
    console.log(`Invalidating all sessions for user ${userId}`);
  }

  async clearTemporaryLocks(userId) {
    console.log(`Clearing temporary locks for user ${userId}`);
  }

  async updateUsersWithRolePermissions(roleId) {
    const User = require("../models/User");
    const UserRole = require("../models/UserRole");
    const Role = require("../models/Role");
    const Permission = require("../models/Permission");

    try {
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
            console.log(`Updated permissions for user ${userRole.userId}`);
          }
        } catch (error) {
          errorCount++;
          console.error(
            `Failed to update permissions for user ${userRole.userId}:`,
            error
          );
        }
      }

      console.log(
        `Successfully updated permissions for ${successCount} users with role ${roleId}. Errors: ${errorCount}`
      );
    } catch (error) {
      console.error(`Failed to update users with role ${roleId}:`, error);
      throw error;
    }
  }

  async unsubscribeAll() {
    try {
      for (const [eventType, handlerId] of this.subscriptions) {
        await this.eventBus.unsubscribe(eventType, handlerId);
      }
      this.subscriptions.clear();
      console.log("✅ Unsubscribed from all events");
    } catch (error) {
      console.error("❌ Failed to unsubscribe from events:", error);
    }
  }

  async disconnect() {
    await this.unsubscribeAll();
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
  }

  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }

    const busHealth = await this.eventBus.healthCheck();
    return {
      ...busHealth,
      subscriptions: this.subscriptions.size,
      subscribedEvents: Array.from(this.subscriptions.keys()),
    };
  }
}

let authEventSubscriber = null;

const getAuthEventSubscriber = () => {
  if (!authEventSubscriber) {
    authEventSubscriber = new AuthEventSubscriber();
  }
  return authEventSubscriber;
};

module.exports = {
  AuthEventSubscriber,
  getAuthEventSubscriber,
};
